import { Router } from 'express';
import { spawn, execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { executeSqlQuery } from '../dbManager.js';
import { executeLocalMySqlScript, isLocalMySqlConfigured } from '../mysqlService.js';
import { detectLocalCompilers, executeCodeLocally } from '../localRunner.js';
import { isHostedEnvironment } from '../hostedMode.js';

const execFileAsync = promisify(execFile);
const router = Router();
const interactiveSessions = new Map();

// GET /api/execute/status - Check local compiler availability and system environment
router.get(['/status', '/local-status'], async (req, res) => {
  if (isHostedEnvironment()) {
    return res.json({ success: true, available: false, message: 'Native compilers are available only in the local desktop or development server.' });
  }
  try {
    const info = await detectLocalCompilers();
    res.json({
      success: true,
      ...info,
    });
  } catch (err) {
    res.json({
      success: false,
      available: false,
      error: err.message,
    });
  }
});

// POST /api/execute - Fast backend execution endpoint (Local Native Compilers + SQL)
router.post('/', async (req, res) => {
  if (isHostedEnvironment()) return res.json({ useClientRunner: true });
  const startTime = performance.now();
  const { code, languageId, stdin = '', database = 'main_db', preferLocal = true, filename = '', files = [] } = req.body || {};

  if (!code) {
    return res.json({
      success: true,
      output: '',
      error: null,
      time: '0.000',
    });
  }

  // 1. SQL Execution via connected local MySQL (including procedural SQL) or native SQLite backend
  if (languageId === 82) {
    try {
      const isProceduralSql = /\b(?:DELIMITER|CREATE\s+(?:OR\s+REPLACE\s+)?(?:PROCEDURE|FUNCTION|TRIGGER)|CALL\s+\w+\s*\(|DECLARE\b[\s\S]*\bCURSOR\b)/i.test(code);
      const useMySql = isLocalMySqlConfigured() && (req.body?.dialect === 'mysql' || isProceduralSql);

      if (useMySql) {
        const myRes = await executeLocalMySqlScript(code);
        const elapsed = ((performance.now() - startTime) / 1000).toFixed(3);
        const formattedTables = [];
        for (const r of myRes.results || []) {
          if (r.type === 'rows' && r.columns?.length > 0) {
            const cols = r.columns;
            const widths = Object.fromEntries(
              cols.map((c) => [c, Math.max(c.length, ...r.rows.map((row) => String(row[c] ?? 'NULL').length))])
            );
            const header = cols.map((c) => c.padEnd(widths[c])).join(' | ');
            const sep = cols.map((c) => '-'.repeat(widths[c])).join('-+-');
            const body = r.rows.map((row) => cols.map((c) => String(row[c] ?? 'NULL').padEnd(widths[c])).join(' | ')).join('\n');
            formattedTables.push(`${header}\n${sep}\n${body}\n(${r.rowCount} row(s))`);
          } else if (r.type === 'command') {
            formattedTables.push(`✅ Statement executed (${r.affectedRows} row(s) affected)`);
          }
        }
        return res.json({
          success: true,
          output: formattedTables.join('\n\n') || myRes.output || '✅ MySQL script executed.',
          sqlData: myRes.sqlData,
          error: null,
          time: elapsed,
          memory: 1024,
          statusCode: 0,
          isLocal: true,
          engine: 'mysql',
        });
      }

      const sqlResult = await executeSqlQuery(database, code);
      const elapsed = ((performance.now() - startTime) / 1000).toFixed(3);

      if (!sqlResult.success) {
        return res.json({
          success: false,
          output: '',
          error: `SQL Error: ${sqlResult.error}`,
          time: elapsed,
          memory: 1024,
          statusCode: 1,
        });
      }

      // Format table as visual ascii table for output terminal
      let asciiOutput = '';
      if (sqlResult.logs && sqlResult.logs.length > 0) {
        asciiOutput += sqlResult.logs.join('\n') + '\n\n';
      }

      if (sqlResult.rows && sqlResult.rows.length > 0) {
        const cols = sqlResult.columns;
        const colWidths = {};
        cols.forEach((col) => {
          colWidths[col] = Math.max(
            col.length,
            ...sqlResult.rows.map((r) => String(r[col] ?? '').length)
          );
        });

        const headerLine = cols.map((c) => c.padEnd(colWidths[c])).join(' | ');
        const sepLine = cols.map((c) => '-'.repeat(colWidths[c])).join('-+-');

        const rowLines = sqlResult.rows
          .map((r) => cols.map((c) => String(r[c] ?? 'NULL').padEnd(colWidths[c])).join(' | '))
          .join('\n');

        const previewNote = sqlResult.previewTable ? ` [Previewing '${sqlResult.previewTable}']` : '';
        asciiOutput += `${headerLine}\n${sepLine}\n${rowLines}\n\n(${sqlResult.rowCount} rows returned in ${sqlResult.executionTimeMs}ms${previewNote})\n`;
      } else {
        asciiOutput += `✅ Query executed successfully. (0 rows returned in ${sqlResult.executionTimeMs}ms)\n`;
      }

      const responsePayload = {
        success: true,
        output: asciiOutput,
        sqlData: sqlResult,
        error: null,
        time: elapsed,
        memory: 1024,
        statusCode: 0,
        isLocal: true,
        engine: 'sqlite',
      };

      return res.json(responsePayload);
    } catch (err) {
      const elapsed = ((performance.now() - startTime) / 1000).toFixed(3);
      return res.json({
        success: false,
        output: '',
        error: `SQL Server Error: ${err.message}`,
        time: elapsed,
        memory: 0,
        statusCode: 1,
      });
    }
  }

  // 2. Local Native Compiler & Interpreter Execution (Python, C, C++, Java, JS, TS, Go, Swift, Shell)
  if (preferLocal && !process.env.VERCEL) {
    try {
      const localResult = await executeCodeLocally({ code, languageId, stdin, filename, files });
      if (localResult && localResult.canExecuteLocally !== false) {
        const totalServerElapsed = ((performance.now() - startTime) / 1000).toFixed(3);
        if (!localResult.time || parseFloat(totalServerElapsed) > parseFloat(localResult.time)) {
          localResult.time = totalServerElapsed;
        }
        return res.json(localResult);
      }
    } catch (err) {
      console.warn('Local runner failed, falling back to client/cloud runner:', err.message);
    }
  }

  // For other languages or when local execution is unavailable, signal client to use optimal runner (Pyodide / Judge0 / Wandbox)
  return res.json({
    useClientRunner: true,
  });
});

// ─── Interactive Live Stdin Execution (Streaming SSE + Stdin Pipe) ───────────
router.post('/interactive/start', async (req, res) => {
  if (isHostedEnvironment()) {
    return res.status(403).json({ success: false, error: 'Live interactive PTY/stdin streaming requires local/desktop runtime or a custom runner worker.' });
  }
  const { code = '', languageId, files = [], filename = '' } = req.body || {};
  const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-pty-'));

  try {
    if (Array.isArray(files)) {
      for (const f of files) {
        if (!f?.name) continue;
        const clean = String(f.name).replace(/^\/+/, '').replace(/\.\./g, '_');
        const dest = path.join(tempDir, clean);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, f.content || '', 'utf8');
      }
    }

    let cmd = '';
    let args = [];
    if (languageId === 71) {
      const src = path.join(tempDir, 'main.py');
      fs.writeFileSync(src, code, 'utf8');
      cmd = process.platform === 'win32' ? 'python' : 'python3';
      args = ['-u', src];
    } else if (languageId === 63) {
      const src = path.join(tempDir, 'main.js');
      fs.writeFileSync(src, code, 'utf8');
      cmd = 'node';
      args = [src];
    } else if (languageId === 62) {
      const pkgMatch = code.match(/^\s*package\s+([a-zA-Z0-9_.]+)\s*;/m);
      const packageName = pkgMatch ? pkgMatch[1] : null;
      const mainClassMatch = code.match(/\b(?:public\s+)?class\s+([A-Za-z0-9_$]+)\b[^{]*\{[^}]*?\b(?:public\s+)?(?:static\s+)?void\s+main\b/s);
      const publicClassMatch = code.match(/\bpublic\s+class\s+([A-Za-z0-9_$]+)/);
      const className =
        mainClassMatch?.[1] ||
        publicClassMatch?.[1] ||
        (/\bclass\s+Main\b/.test(code) ? 'Main' : (filename ? path.basename(filename).replace(/\.java$/, '') : 'Main'));
      const srcDir = packageName ? path.join(tempDir, ...packageName.split('.')) : tempDir;
      fs.mkdirSync(srcDir, { recursive: true });
      const srcPath = path.join(srcDir, `${className}.java`);
      fs.writeFileSync(srcPath, code, 'utf8');

      // Stage sibling .java files respecting package directories for -sourcepath
      if (Array.isArray(files)) {
        for (const f of files) {
          if (!f?.name?.endsWith('.java')) continue;
          const sibContent = typeof f.content === 'string' ? f.content : '';
          if (!sibContent.trim()) continue;
          const sibBase = path.basename(f.name);
          if (sibBase === `${className}.java`) continue;
          const sibPkg = sibContent.match(/^\s*package\s+([a-zA-Z0-9_.]+)\s*;/m)?.[1];
          const sibDir = sibPkg ? path.join(tempDir, ...sibPkg.split('.')) : tempDir;
          fs.mkdirSync(sibDir, { recursive: true });
          const sibDest = path.join(sibDir, sibBase);
          if (!fs.existsSync(sibDest)) fs.writeFileSync(sibDest, sibContent, 'utf8');
        }
      }

      const jarPaths = [];
      const jdbcDir = path.join(os.homedir(), '.fullcode', 'jdbc');
      if (fs.existsSync(jdbcDir)) {
        for (const entry of fs.readdirSync(jdbcDir)) {
          if (entry.toLowerCase().endsWith('.jar')) jarPaths.push(path.join(jdbcDir, entry));
        }
      }
      const javaCp = [tempDir, ...jarPaths].join(path.delimiter);
      await execFileAsync('javac', ['-cp', javaCp, '-sourcepath', tempDir, '-d', tempDir, srcPath], { cwd: tempDir, timeout: 15000 });
      const fqcn = packageName ? `${packageName}.${className}` : className;
      cmd = 'java';
      args = ['-cp', javaCp, fqcn];
    } else if (languageId === 54 || languageId === 50) {
      const isCpp = languageId === 54;
      const src = path.join(tempDir, isCpp ? 'main.cpp' : 'main.c');
      const bin = path.join(tempDir, process.platform === 'win32' ? 'a.exe' : 'a.out');
      fs.writeFileSync(src, code, 'utf8');
      await execFileAsync(isCpp ? 'g++' : 'gcc', [src, '-o', bin], { cwd: tempDir, timeout: 15000 });
      cmd = bin;
      args = [];
    } else {
      fs.rmSync(tempDir, { recursive: true, force: true });
      return res.status(400).json({ success: false, error: 'Interactive mode supports Python, Java, C, C++, and JavaScript.' });
    }

    const proc = spawn(cmd, args, { cwd: tempDir });
    const session = { proc, tempDir, listeners: new Set(), buffer: [], closed: false };
    interactiveSessions.set(sessionId, session);

    const emit = (type, data) => {
      const payload = `data: ${JSON.stringify({ type, data })}\n\n`;
      session.buffer.push(payload);
      for (const client of session.listeners) {
        client.write(payload);
      }
    };

    proc.stdout.on('data', (chunk) => emit('stdout', chunk.toString()));
    proc.stderr.on('data', (chunk) => emit('stderr', chunk.toString()));
    proc.on('close', (exitCode) => {
      session.closed = true;
      emit('exit', `Process exited with code ${exitCode ?? 0}`);
      for (const client of session.listeners) client.end();
      setTimeout(() => {
        interactiveSessions.delete(sessionId);
        try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
      }, 30_000);
    });

    return res.json({ success: true, sessionId });
  } catch (err) {
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
    return res.status(400).json({ success: false, error: err.stderr || err.message || 'Failed to start interactive session.' });
  }
});

router.get('/interactive/stream/:sessionId', (req, res) => {
  const session = interactiveSessions.get(req.params.sessionId);
  if (!session) return res.status(404).end();
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  for (const msg of session.buffer) res.write(msg);
  if (session.closed) return res.end();
  session.listeners.add(res);
  req.on('close', () => session.listeners.delete(res));
});

router.post('/interactive/input/:sessionId', (req, res) => {
  const session = interactiveSessions.get(req.params.sessionId);
  if (!session || session.closed) return res.status(404).json({ success: false, error: 'Session ended.' });
  const input = String(req.body?.input ?? '');
  session.proc.stdin.write(input + '\n');
  return res.json({ success: true });
});

router.post('/interactive/stop/:sessionId', (req, res) => {
  const session = interactiveSessions.get(req.params.sessionId);
  if (session && !session.closed) {
    session.proc.kill('SIGKILL');
  }
  return res.json({ success: true });
});

export default router;
