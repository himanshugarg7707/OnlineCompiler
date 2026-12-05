import express from 'express';
import cors from 'cors';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';

const app = express();
const PORT = Number(process.env.PORT) || 7070;
const TIMEOUT_MS = Number(process.env.RUNNER_TIMEOUT_MS) || 15000;

app.use(cors());
app.use(express.json({ limit: '5mb' }));

function runProc(cmd, args, cwd, stdin = '') {
  return new Promise((resolve) => {
    const start = performance.now();
    const proc = spawn(cmd, args, { cwd });
    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      proc.kill('SIGKILL');
      resolve({ success: false, stdout, stderr: stderr + '\nExecution timed out.', exitCode: 124, time: ((performance.now() - start) / 1000).toFixed(3) });
    }, TIMEOUT_MS);

    if (stdin) proc.stdin.write(stdin);
    proc.stdin.end();

    proc.stdout.on('data', (d) => { if (stdout.length < 256000) stdout += d.toString(); });
    proc.stderr.on('data', (d) => { if (stderr.length < 256000) stderr += d.toString(); });

    proc.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ success: code === 0, stdout, stderr, exitCode: code ?? 1, time: ((performance.now() - start) / 1000).toFixed(3) });
    });
  });
}

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'FullCode Self-Hosted Runner' }));

app.post('/execute', async (req, res) => {
  const { code = '', languageId, stdin = '', files = [], filename = '' } = req.body || {};
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-worker-'));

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

    if (languageId === 62) {
      const classMatch = code.match(/\b(?:public\s+)?class\s+([A-Za-z0-9_$]+)/);
      const className = classMatch?.[1] || (filename?.replace(/\.java$/, '') || 'Main');
      const srcPath = path.join(tempDir, `${className}.java`);
      fs.writeFileSync(srcPath, code, 'utf8');
      const comp = await runProc('javac', ['-d', tempDir, srcPath], tempDir);
      if (!comp.success) return res.json({ success: false, output: '', error: comp.stderr || comp.stdout, time: comp.time, statusCode: 1 });
      const run = await runProc('java', ['-cp', tempDir, className], tempDir, stdin);
      return res.json({ success: run.success, output: run.stdout, error: run.stderr || null, time: run.time, statusCode: run.exitCode });
    }

    if (languageId === 54 || languageId === 50) {
      const isCpp = languageId === 54;
      const src = path.join(tempDir, isCpp ? 'main.cpp' : 'main.c');
      const bin = path.join(tempDir, 'a.out');
      fs.writeFileSync(src, code, 'utf8');
      const comp = await runProc(isCpp ? 'g++' : 'gcc', ['-O2', src, '-o', bin], tempDir);
      if (!comp.success) return res.json({ success: false, output: '', error: comp.stderr || comp.stdout, time: comp.time, statusCode: 1 });
      const run = await runProc(bin, [], tempDir, stdin);
      return res.json({ success: run.success, output: run.stdout, error: run.stderr || null, time: run.time, statusCode: run.exitCode });
    }

    if (languageId === 71) {
      const src = path.join(tempDir, 'main.py');
      fs.writeFileSync(src, code, 'utf8');
      const run = await runProc('python3', ['-u', src], tempDir, stdin);
      return res.json({ success: run.success, output: run.stdout, error: run.stderr || null, time: run.time, statusCode: run.exitCode });
    }

    if (languageId === 63) {
      const src = path.join(tempDir, 'main.js');
      fs.writeFileSync(src, code, 'utf8');
      const run = await runProc('node', [src], tempDir, stdin);
      return res.json({ success: run.success, output: run.stdout, error: run.stderr || null, time: run.time, statusCode: run.exitCode });
    }

    if (languageId === 60) {
      const src = path.join(tempDir, 'main.go');
      fs.writeFileSync(src, code, 'utf8');
      const run = await runProc('go', ['run', src], tempDir, stdin);
      return res.json({ success: run.success, output: run.stdout, error: run.stderr || null, time: run.time, statusCode: run.exitCode });
    }

    return res.status(400).json({ success: false, error: `Unsupported languageId ${languageId}` });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

app.listen(PORT, () => console.log(`FullCode runner worker listening on :${PORT}`));
