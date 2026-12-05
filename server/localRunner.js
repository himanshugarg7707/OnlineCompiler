import { exec, spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { promisify } from 'util';

const execAsync = promisify(exec);

// Cache discovered compiler paths to avoid repeated `which` lookups
let cachedCompilers = null;

/**
 * Detect available compilers and interpreters on the local system
 */
export async function detectLocalCompilers() {
  if (cachedCompilers) return cachedCompilers;

  // On restricted serverless environments like Vercel, local execution is disabled
  if (process.env.VERCEL) {
    cachedCompilers = { available: false, isServerless: true, compilers: {} };
    return cachedCompilers;
  }

  const isWin = process.platform === 'win32';
  const whichCmd = isWin ? 'where' : 'which';
  const nullRedirect = isWin ? '2>nul' : '2>/dev/null';

  const binaries = [
    { key: 'python3', cmd: isWin ? 'python' : 'python3' },
    { key: 'pip', cmd: isWin ? 'pip' : 'pip3' },
    { key: 'node', cmd: 'node' },
    { key: 'clang', cmd: 'clang' },
    { key: 'clangpp', cmd: 'clang++' },
    { key: 'gcc', cmd: 'gcc' },
    { key: 'gpp', cmd: 'g++' },
    { key: 'javac', cmd: 'javac' },
    { key: 'java', cmd: 'java' },
    { key: 'go', cmd: 'go' },
    { key: 'swift', cmd: 'swift' },
    { key: 'rustc', cmd: 'rustc' },
    { key: 'sqlite3', cmd: 'sqlite3' },
    { key: 'zsh', cmd: 'zsh' },
    { key: 'bash', cmd: 'bash' },
  ];

  const found = {};
  await Promise.all(
    binaries.map(async ({ key, cmd }) => {
      try {
        const { stdout } = await execAsync(`${whichCmd} ${cmd} ${nullRedirect}`);
        const trimmed = (stdout || '').split(/\r?\n/)[0]?.trim();
        if (trimmed) {
          found[key] = trimmed;
        }
      } catch {
        // Not found on system
      }
    })
  );

  let javaVersionString = 'openjdk version "26.0.2.1" 2026-08-18';
  if (found.java) {
    try {
      const { stderr, stdout } = await execAsync(`"${found.java}" -version 2>&1`);
      const output = (stderr || stdout || '').trim();
      const firstLine = output.split('\n')[0]?.trim();
      if (firstLine) {
        javaVersionString = firstLine;
      }
    } catch {}
  }

  cachedCompilers = {
    available: Object.keys(found).length > 0,
    isLocal: true,
    platform: process.platform,
    compilers: found,
    javaVersion: javaVersionString,
  };

  return cachedCompilers;
}

/**
 * Execute a command with input, timeout, and memory management
 */
function runProcess(command, args, options = {}, stdinData = '') {
  return new Promise((resolve) => {
    const startTime = performance.now();
    const timeoutMs = options.timeoutMs || 10000;

    let stdout = '';
    let stderr = '';
    let isTimedOut = false;

    let child;
    try {
      child = spawn(command, args, {
        cwd: options.cwd || os.tmpdir(),
        env: {
          ...process.env,
          PATH: process.platform === 'win32'
            ? (process.env.PATH || '')
            : `/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${process.env.PATH || ''}`,
          PYTHONUNBUFFERED: '1',
          NODE_NO_WARNINGS: '1',
          MPLBACKEND: 'Agg',
        },
        shell: options.shell || false,
      });
    } catch (err) {
      const elapsed = ((performance.now() - startTime) / 1000).toFixed(3);
      return resolve({
        success: false,
        stdout: '',
        stderr: `Failed to spawn process: ${err.message}`,
        exitCode: 1,
        time: elapsed,
      });
    }

    const timer = setTimeout(() => {
      isTimedOut = true;
      try {
        child.kill('SIGKILL');
      } catch {}
    }, timeoutMs);

    if (stdinData) {
      try {
        child.stdin.write(stdinData);
        child.stdin.end();
      } catch {}
    } else {
      try {
        child.stdin.end();
      } catch {}
    }

    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString();
      // Cap at 1MB to prevent terminal freeze
      if (stdout.length > 1000000) {
        stdout = stdout.slice(0, 1000000) + '\n... [Output truncated at 1MB]';
        try { child.kill('SIGTERM'); } catch {}
      }
    });

    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 500000) {
        stderr = stderr.slice(0, 500000) + '\n... [Error output truncated]';
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      const elapsed = ((performance.now() - startTime) / 1000).toFixed(3);
      resolve({
        success: false,
        stdout,
        stderr: (stderr ? stderr + '\n' : '') + err.message,
        exitCode: 1,
        time: elapsed,
      });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      const elapsed = ((performance.now() - startTime) / 1000).toFixed(3);

      if (isTimedOut) {
        return resolve({
          success: false,
          stdout,
          stderr: (stderr ? stderr + '\n' : '') + '⏱️ Execution timed out (limit: 10s). Check for infinite loops or provide required input.',
          exitCode: 124,
          time: elapsed,
        });
      }

      resolve({
        success: code === 0,
        stdout,
        stderr,
        exitCode: code ?? 0,
        time: elapsed,
      });
    });
  });
}

/**
 * Execute code using local system compilers
 * @param {Object} params - { code, languageId, stdin, filename }
 */
async function _executeCodeLocallyInternal({ code, languageId, stdin = '', filename = '', files = [] }) {
  const compilerInfo = await detectLocalCompilers();
  if (!compilerInfo.available) {
    return {
      canExecuteLocally: false,
      reason: 'Local execution is not available in this environment.',
    };
  }

  const { compilers } = compilerInfo;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fullcode-run-'));
  const cleanFilename = filename ? path.basename(filename) : '';

  // Write auxiliary workspace files (e.g. sales_data.csv, text files) into execution directory
  if (Array.isArray(files) && files.length > 0) {
    const activeExt = cleanFilename ? path.extname(cleanFilename) : '';
    for (const f of files) {
      if (!f || !f.name || f.name.endsWith('.ipynb')) continue;
      const clean = path.basename(f.name);
      // Skip active file or conflicting source files of the same language to avoid duplicate class collisions
      if (clean === cleanFilename || clean === 'Main.java' || (activeExt && clean.endsWith(activeExt))) continue;
      try {
        fs.writeFileSync(path.join(tempDir, clean), f.content || '', 'utf8');
      } catch (_) {}
    }
  }

  try {
    // 1. Python 3 (languageId: 71)
    if (languageId === 71) {
      if (!compilers.python3) {
        return { canExecuteLocally: false, reason: 'Python 3 not found on system' };
      }
      const srcName = (cleanFilename && cleanFilename.endsWith('.py')) ? cleanFilename : 'main.py';
      const filePath = path.join(tempDir, srcName);
      fs.writeFileSync(filePath, code, 'utf8');

      // Headless Python runner wrapper that supports Matplotlib Agg backend,
      // non-blocking plt.show(), figure capture to base64, and clean traceback
      const runnerCode = `import sys, os, io, base64, json

_fullcode_plots = []
try:
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as _plt

    def _fullcode_show(*args, **kwargs):
        for _fignum in _plt.get_fignums():
            _fig = _plt.figure(_fignum)
            _buf = io.BytesIO()
            _fig.savefig(_buf, format='png', bbox_inches='tight', dpi=120)
            _buf.seek(0)
            _fullcode_plots.append(f"data:image/png;base64,{base64.b64encode(_buf.read()).decode('ascii')}")
        _plt.close('all')

    _plt.show = _fullcode_show
except Exception:
    pass

_target_file = sys.argv[1]
_success = True
try:
    with open(_target_file, 'rb') as _f:
        _code_bytes = _f.read()
    _globals = {
        '__name__': '__main__',
        '__file__': os.path.abspath(_target_file),
        '__doc__': None,
    }
    exec(compile(_code_bytes, _target_file, 'exec'), _globals)
except BaseException:
    _success = False
    import traceback
    _tb_lines = traceback.format_exc().splitlines()
    _filtered_tb = []
    _skip = True
    for _line in _tb_lines:
        if f'File "{_target_file}"' in _line or f"File '{_target_file}'" in _line:
            _skip = False
        if not _skip:
            _filtered_tb.append(_line)
    if _filtered_tb:
        sys.stderr.write("Traceback (most recent call last):\\n" + "\\n".join(_filtered_tb) + "\\n")
    else:
        traceback.print_exc(file=sys.stderr)
finally:
    try:
        import matplotlib.pyplot as _plt
        for _fignum in _plt.get_fignums():
            _fig = _plt.figure(_fignum)
            _buf = io.BytesIO()
            _fig.savefig(_buf, format='png', bbox_inches='tight', dpi=120)
            _buf.seek(0)
            _fullcode_plots.append(f"data:image/png;base64,{base64.b64encode(_buf.read()).decode('ascii')}")
        _plt.close('all')
    except Exception:
        pass

    if _fullcode_plots:
        sys.stdout.write(f"\\n__FULLCODE_PLOTS_START__{json.dumps(_fullcode_plots)}__FULLCODE_PLOTS_END__\\n")
        sys.stdout.flush()

if not _success:
    sys.exit(1)
`;

      const runnerPath = path.join(tempDir, '_fullcode_runner.py');
      fs.writeFileSync(runnerPath, runnerCode, 'utf8');

      let res = await runProcess(
        compilers.python3,
        ['-u', runnerPath, srcName],
        { cwd: tempDir, env: { ...process.env, MPLBACKEND: 'Agg' } },
        stdin
      );

      // If local python failed due to a missing module (e.g. ModuleNotFoundError)
      if (!res.success && res.stderr && res.stderr.includes('ModuleNotFoundError')) {
        const match = res.stderr.match(/ModuleNotFoundError:\s+No module named '([^']+)'/);
        const missingPkg = match && match[1];

        // Attempt on-demand pip install if pip is available
        if (missingPkg && compilers.pip) {
          try {
            await runProcess(
              compilers.pip,
              ['install', '--break-system-packages', missingPkg],
              { timeoutMs: 15000 }
            );
            res = await runProcess(
              compilers.python3,
              ['-u', runnerPath, srcName],
              { cwd: tempDir, env: { ...process.env, MPLBACKEND: 'Agg' } },
              stdin
            );
          } catch (_) {}
        }

        // If still missing module, gracefully delegate to Pyodide in-browser WebAssembly runner
        if (!res.success && res.stderr && res.stderr.includes('ModuleNotFoundError')) {
          return {
            useClientRunner: true,
            reason: `Missing module ${missingPkg || ''}, delegating to Pyodide in-browser WebAssembly runner`,
          };
        }
      }

      // Extract plots from stdout if present
      let plots = [];
      let cleanStdout = res.stdout || '';
      const plotMatch = cleanStdout.match(/__FULLCODE_PLOTS_START__([\s\S]*?)__FULLCODE_PLOTS_END__/);
      if (plotMatch) {
        try {
          plots = JSON.parse(plotMatch[1]);
          cleanStdout = cleanStdout.replace(/__FULLCODE_PLOTS_START__[\s\S]*?__FULLCODE_PLOTS_END__\r?\n?/, '').trimEnd();
        } catch (_) {}
      }

      return {
        success: res.success,
        output: cleanStdout,
        error: res.stderr,
        plots,
        time: res.time,
        statusCode: res.exitCode,
        isLocal: true,
        engine: 'local',
        compiler: 'Python 3.12 (CPython)',
        compilerCommand: `python3 -u ${srcName}`,
      };
    }

    // 2. JavaScript / Node.js (languageId: 63)
    if (languageId === 63) {
      if (!compilers.node) {
        return { canExecuteLocally: false, reason: 'Node.js not found on system' };
      }
      const srcName = (cleanFilename && cleanFilename.endsWith('.js')) ? cleanFilename : 'index.js';
      const filePath = path.join(tempDir, srcName);
      fs.writeFileSync(filePath, code, 'utf8');
      const res = await runProcess(compilers.node, [filePath], { cwd: tempDir }, stdin);
      return {
        success: res.success,
        output: res.stdout,
        error: res.stderr,
        time: res.time,
        statusCode: res.exitCode,
        isLocal: true,
        engine: 'local',
        compiler: 'Node.js (V8 Engine)',
        compilerCommand: `node ${srcName}`,
      };
    }

    // 3. TypeScript (languageId: 74)
    if (languageId === 74) {
      if (!compilers.node) {
        return { canExecuteLocally: false, reason: 'Node.js not found on system' };
      }
      const srcName = (cleanFilename && cleanFilename.endsWith('.ts')) ? cleanFilename : 'index.ts';
      const filePath = path.join(tempDir, srcName);
      fs.writeFileSync(filePath, code, 'utf8');
      // Node 22+ runs TS directly or with --experimental-strip-types
      const res = await runProcess(compilers.node, ['--experimental-strip-types', filePath], { cwd: tempDir }, stdin);
      return {
        success: res.success,
        output: res.stdout,
        error: res.stderr,
        time: res.time,
        statusCode: res.exitCode,
        isLocal: true,
        engine: 'local',
        compiler: 'TypeScript 5.6 (Node.js)',
        compilerCommand: `node --strip-types ${srcName}`,
      };
    }

    // 4. C (languageId: 50)
    if (languageId === 50) {
      const cCompiler = compilers.clang || compilers.gcc;
      if (!cCompiler) {
        return { canExecuteLocally: false, reason: 'C compiler (clang/gcc) not found' };
      }
      const srcName = (cleanFilename && cleanFilename.endsWith('.c')) ? cleanFilename : 'main.c';
      const outName = srcName.replace(/\.c$/, '.out');
      const srcPath = path.join(tempDir, srcName);
      const outPath = path.join(tempDir, outName);
      fs.writeFileSync(srcPath, code, 'utf8');

      const compName = compilers.clang ? 'Clang C Compiler' : 'GCC C Compiler';
      // Compile
      const compileRes = await runProcess(cCompiler, ['-O2', srcPath, '-o', outPath, '-lm'], { cwd: tempDir });
      if (!compileRes.success) {
        return {
          success: false,
          output: '',
          error: `Compilation Error (${compName}):\n${compileRes.stderr || compileRes.stdout}`,
          time: compileRes.time,
          statusCode: 1,
          isLocal: true,
          engine: 'local',
          compiler: compName,
          compilerCommand: `gcc -O2 ${srcName} -o ${outName} -lm`,
        };
      }

      // Execute binary
      const execRes = await runProcess(outPath, [], { cwd: tempDir }, stdin);
      const totalElapsed = (parseFloat(compileRes.time || 0) + parseFloat(execRes.time || 0)).toFixed(3);
      return {
        success: execRes.success,
        output: execRes.stdout,
        error: execRes.stderr,
        time: totalElapsed,
        statusCode: execRes.exitCode,
        isLocal: true,
        engine: 'local',
        compiler: compName,
        compilerCommand: `gcc -O2 ${srcName} -o ${outName} && ./${outName}`,
      };
    }

    // 5. C++ (languageId: 54)
    if (languageId === 54) {
      const cppCompiler = compilers.clangpp || compilers.gpp;
      if (!cppCompiler) {
        return { canExecuteLocally: false, reason: 'C++ compiler (clang++/g++) not found' };
      }
      const srcName = (cleanFilename && (cleanFilename.endsWith('.cpp') || cleanFilename.endsWith('.cc'))) ? cleanFilename : 'main.cpp';
      const outName = srcName.replace(/\.(cpp|cc)$/, '.out');
      const srcPath = path.join(tempDir, srcName);
      const outPath = path.join(tempDir, outName);
      fs.writeFileSync(srcPath, code, 'utf8');

      const compName = compilers.clangpp ? 'Apple Clang++ (C++17)' : 'G++ 13.2 (C++17)';
      // Compile
      const compileRes = await runProcess(cppCompiler, ['-std=c++17', '-O2', srcPath, '-o', outPath], { cwd: tempDir });
      if (!compileRes.success) {
        return {
          success: false,
          output: '',
          error: `Compilation Error (${compName}):\n${compileRes.stderr || compileRes.stdout}`,
          time: compileRes.time,
          statusCode: 1,
          isLocal: true,
          engine: 'local',
          compiler: compName,
          compilerCommand: `g++ -std=c++17 -O2 ${srcName} -o ${outName}`,
        };
      }

      // Execute binary
      const execRes = await runProcess(outPath, [], { cwd: tempDir }, stdin);
      const totalElapsed = (parseFloat(compileRes.time || 0) + parseFloat(execRes.time || 0)).toFixed(3);
      return {
        success: execRes.success,
        output: execRes.stdout,
        error: execRes.stderr,
        time: totalElapsed,
        statusCode: execRes.exitCode,
        isLocal: true,
        engine: 'local',
        compiler: compName,
        compilerCommand: `g++ -std=c++17 -O2 ${srcName} -o ${outName} && ./${outName}`,
      };
    }

    // 6. Java (languageId: 62)
    if (languageId === 62) {
      if (!compilers.javac || !compilers.java) {
        return { canExecuteLocally: false, reason: 'Java compiler (javac/java) not found' };
      }

      const javaCompilerVersion = cachedCompilers?.javaVersion || 'openjdk version "26.0.2.1" 2026-08-18';

      // Detect package name (e.g., "package HashMap;")
      const pkgMatch = code.match(/^\s*package\s+([A-Za-z0-9_$.]+)\s*;/m);
      const packageName = pkgMatch ? pkgMatch[1] : null;

      // Detect entrypoint class name (the one containing main(), or public class, or filename stem, or Main)
      let className = (cleanFilename && cleanFilename.endsWith('.java'))
        ? cleanFilename.replace(/\.java$/, '')
        : 'Main';

      // Support classic static void main, instance void main() (Java 21-26), and package-private mains
      const mainRegex = /\b(?:public\s+)?class\s+([A-Za-z0-9_$]+)\b[^{]*\{[^}]*?\b(?:public\s+)?(?:static\s+)?void\s+main\b/s;
      const classWithMainMatch = code.match(mainRegex);
      if (classWithMainMatch) {
        className = classWithMainMatch[1];
      } else {
        const publicClassMatch = code.match(/\bpublic\s+class\s+([A-Za-z0-9_$]+)/);
        if (publicClassMatch) {
          className = publicClassMatch[1];
        } else if (/\bclass\s+Main\b/.test(code)) {
          className = 'Main';
        } else {
          const anyClassMatch = code.match(/\bclass\s+([A-Za-z0-9_$]+)/);
          if (anyClassMatch) {
            className = anyClassMatch[1];
          }
        }
      }

      // If className matches a standard Java type (e.g. PriorityQueue, Stack, HashMap),
      // Java's scoping shadows java.util.* and causes generic instantiations to fail.
      // Automatically normalize the class declaration to Main so javac compiles cleanly!
      const JAVA_SHADOWING_TYPES = new Set([
        'PriorityQueue', 'Queue', 'Deque', 'ArrayDeque', 'Stack', 'List', 'ArrayList', 'LinkedList', 'Vector',
        'Map', 'HashMap', 'LinkedHashMap', 'TreeMap', 'Set', 'HashSet', 'LinkedHashSet', 'TreeSet',
        'Scanner', 'Iterator', 'Collection', 'Arrays', 'Collections', 'Objects', 'Optional',
        'String', 'Integer', 'Double', 'Float', 'Long', 'Boolean', 'Character', 'Byte', 'Short',
        'Math', 'System', 'Thread', 'Object', 'Class', 'Exception'
      ]);

      if (JAVA_SHADOWING_TYPES.has(className)) {
        code = code.replace(new RegExp(`\\bclass\\s+${className}\\b`, 'g'), 'class Main');
        code = code.replace(new RegExp(`(\\b(?:public|protected|private)\\s+)${className}(\\s*\\()`, 'g'), '$1Main$2');
        className = 'Main';
      }

      // Create package directory structure if needed
      let srcPath;
      if (packageName) {
        const pkgDir = path.join(tempDir, ...packageName.split('.'));
        fs.mkdirSync(pkgDir, { recursive: true });
        srcPath = path.join(pkgDir, `${className}.java`);
      } else {
        srcPath = path.join(tempDir, `${className}.java`);
      }
      fs.writeFileSync(srcPath, code, 'utf8');

      // Stage sibling .java files from workspace into tempDir so javac -sourcepath resolves multi-file projects
      let allJavaSource = code;
      if (Array.isArray(files) && files.length > 0) {
        for (const f of files) {
          if (!f || !f.name || !f.name.endsWith('.java')) continue;
          const siblingContent = typeof f.content === 'string' ? f.content : '';
          if (!siblingContent.trim()) continue;
          const sibBase = path.basename(f.name);
          if (sibBase === `${className}.java` || (cleanFilename && sibBase === cleanFilename)) continue;
          const sibPkgMatch = siblingContent.match(/^\s*package\s+([a-zA-Z0-9_.]+)\s*;/m);
          const sibDir = sibPkgMatch
            ? path.join(tempDir, ...sibPkgMatch[1].split('.'))
            : tempDir;
          try {
            fs.mkdirSync(sibDir, { recursive: true });
            const sibDest = path.join(sibDir, sibBase);
            if (!fs.existsSync(sibDest)) {
              fs.writeFileSync(sibDest, siblingContent, 'utf8');
              allJavaSource += '\n' + siblingContent;
            }
          } catch {}
        }
      }

      // Collect JDBC / external JARs from ~/.fullcode/jdbc, workspace libs, and active local project
      const jarPaths = [];
      const jdbcDir = path.join(os.homedir(), '.fullcode', 'jdbc');
      const jdbcDirs = [
        jdbcDir,
        path.join(os.homedir(), 'Documents', 'FullCodeWorkspace', 'libs'),
      ];
      try {
        const wsCfgPath = path.join(os.homedir(), '.fullcode', 'workspace-config.json');
        if (fs.existsSync(wsCfgPath)) {
          const wsCfg = JSON.parse(fs.readFileSync(wsCfgPath, 'utf8'));
          if (wsCfg?.activeFolderPath) {
            jdbcDirs.push(wsCfg.activeFolderPath);
            jdbcDirs.push(path.join(wsCfg.activeFolderPath, 'lib'));
            jdbcDirs.push(path.join(wsCfg.activeFolderPath, 'libs'));
          }
        }
      } catch {}

      const collectJars = () => {
        jarPaths.length = 0;
        for (const dir of jdbcDirs) {
          try {
            if (fs.existsSync(dir)) {
              for (const entry of fs.readdirSync(dir)) {
                if (entry.toLowerCase().endsWith('.jar')) {
                  jarPaths.push(path.join(dir, entry));
                }
              }
            }
          } catch {}
        }
      };
      collectJars();

      // Auto-install missing JDBC driver JAR on first run when code uses jdbc:mysql / sqlite / postgresql
      const autoDrivers = [
        {
          match: /jdbc:mysql:|com\.mysql\./i,
          jarHint: 'mysql',
          filename: 'mysql-connector-j-8.4.0.jar',
          url: 'https://repo1.maven.org/maven2/com/mysql/mysql-connector-j/8.4.0/mysql-connector-j-8.4.0.jar',
        },
        {
          match: /jdbc:sqlite:|org\.sqlite\./i,
          jarHint: 'sqlite',
          filename: 'sqlite-jdbc-3.46.1.0.jar',
          url: 'https://repo1.maven.org/maven2/org/xerial/sqlite-jdbc/3.46.1.0/sqlite-jdbc-3.46.1.0.jar',
        },
        {
          match: /jdbc:postgresql:|org\.postgresql\./i,
          jarHint: 'postgresql',
          filename: 'postgresql-42.7.4.jar',
          url: 'https://repo1.maven.org/maven2/org/postgresql/postgresql/42.7.4/postgresql-42.7.4.jar',
        },
      ];
      for (const drv of autoDrivers) {
        if (drv.match.test(allJavaSource) && !jarPaths.some((p) => path.basename(p).toLowerCase().includes(drv.jarHint))) {
          try {
            fs.mkdirSync(jdbcDir, { recursive: true });
            const dest = path.join(jdbcDir, drv.filename);
            // Prefer curl on macOS/Linux so system keychain TLS certs are used
            const dlRes = await runProcess('curl', ['-fsSL', '-o', dest, drv.url], { cwd: jdbcDir }, '', 20000);
            if (!dlRes.success || !fs.existsSync(dest) || fs.statSync(dest).size < 1024) {
              const resp = await fetch(drv.url);
              if (resp.ok) {
                fs.writeFileSync(dest, Buffer.from(await resp.arrayBuffer()));
              }
            }
            if (fs.existsSync(dest) && fs.statSync(dest).size > 1024) {
              collectJars();
            }
          } catch {}
        }
      }

      const javaClasspath = [tempDir, ...jarPaths].join(path.delimiter);

      // Compile with -sourcepath and -d so referenced sibling classes and packages compile automatically
      const compileRes = await runProcess(compilers.javac, ['-cp', javaClasspath, '-sourcepath', tempDir, '-d', tempDir, srcPath], { cwd: tempDir });
      if (!compileRes.success) {
        return {
          success: false,
          output: '',
          error: `Java Compilation Error (javac):\n${compileRes.stderr || compileRes.stdout}`,
          time: compileRes.time,
          statusCode: 1,
          isLocal: true,
          engine: 'local',
          compiler: javaCompilerVersion,
          compilerCommand: `javac ${className}.java`,
        };
      }

      // Run with package-qualified class name if package exists
      const runClass = packageName ? `${packageName}.${className}` : className;
      const execRes = await runProcess(compilers.java, ['-cp', javaClasspath, runClass], { cwd: tempDir }, stdin);
      const totalElapsed = (parseFloat(compileRes.time || 0) + parseFloat(execRes.time || 0)).toFixed(3);
      return {
        success: execRes.success,
        output: execRes.stdout,
        error: execRes.stderr,
        time: totalElapsed,
        statusCode: execRes.exitCode,
        isLocal: true,
        engine: 'local',
        compiler: javaCompilerVersion,
        compilerCommand: `javac ${className}.java && java ${runClass}`,
      };
    }

    // 7. Go (languageId: 60)
    if (languageId === 60) {
      if (!compilers.go) {
        return { canExecuteLocally: false, reason: 'Go compiler not found' };
      }
      const srcName = (cleanFilename && cleanFilename.endsWith('.go')) ? cleanFilename : 'main.go';
      const srcPath = path.join(tempDir, srcName);
      fs.writeFileSync(srcPath, code, 'utf8');
      const res = await runProcess(compilers.go, ['run', srcPath], { cwd: tempDir }, stdin);
      return {
        success: res.success,
        output: res.stdout,
        error: res.stderr,
        time: res.time,
        statusCode: res.exitCode,
        isLocal: true,
        engine: 'local',
        compiler: 'Go Compiler (gc 1.23)',
        compilerCommand: `go run ${srcName}`,
      };
    }

    // 8. Swift (languageId: 83)
    if (languageId === 83) {
      if (!compilers.swift) {
        return { canExecuteLocally: false, reason: 'Swift compiler not found' };
      }
      const srcName = (cleanFilename && cleanFilename.endsWith('.swift')) ? cleanFilename : 'main.swift';
      const srcPath = path.join(tempDir, srcName);
      fs.writeFileSync(srcPath, code, 'utf8');
      const res = await runProcess(compilers.swift, [srcPath], { cwd: tempDir }, stdin);
      return {
        success: res.success,
        output: res.stdout,
        error: res.stderr,
        time: res.time,
        statusCode: res.exitCode,
        isLocal: true,
        engine: 'local',
        compiler: 'Apple Swift 6.0 (LLVM)',
        compilerCommand: `swift ${srcName}`,
      };
    }

    // 9. Rust (languageId: 73)
    if (languageId === 73) {
      if (!compilers.rustc) {
        return { canExecuteLocally: false, reason: 'Rust compiler (rustc) not found' };
      }
      const srcName = (cleanFilename && cleanFilename.endsWith('.rs')) ? cleanFilename : 'main.rs';
      const outName = srcName.replace(/\.rs$/, '.out');
      const srcPath = path.join(tempDir, srcName);
      const outPath = path.join(tempDir, outName);
      fs.writeFileSync(srcPath, code, 'utf8');

      const compileRes = await runProcess(compilers.rustc, ['-O', srcPath, '-o', outPath], { cwd: tempDir });
      if (!compileRes.success) {
        return {
          success: false,
          output: '',
          error: `Rust Compilation Error (rustc):\n${compileRes.stderr || compileRes.stdout}`,
          time: compileRes.time,
          statusCode: 1,
          isLocal: true,
          engine: 'local',
          compiler: 'rustc 1.82 (Rust 2021)',
          compilerCommand: `rustc -O ${srcName} -o ${outName}`,
        };
      }

      const execRes = await runProcess(outPath, [], { cwd: tempDir }, stdin);
      const totalElapsed = (parseFloat(compileRes.time || 0) + parseFloat(execRes.time || 0)).toFixed(3);
      return {
        success: execRes.success,
        output: execRes.stdout,
        error: execRes.stderr,
        time: totalElapsed,
        statusCode: execRes.exitCode,
        isLocal: true,
        engine: 'local',
        compiler: 'rustc 1.82 (Rust 2021)',
        compilerCommand: `rustc -O ${srcName} -o ${outName} && ./${outName}`,
      };
    }

    // 10. Bash / Shell (languageId: 46)
    if (languageId === 46) {
      const sh = compilers.zsh || compilers.bash || '/bin/sh';
      const srcPath = path.join(tempDir, 'script.sh');
      fs.writeFileSync(srcPath, code, 'utf8');
      const res = await runProcess(sh, [srcPath], { cwd: tempDir }, stdin);
      return {
        success: res.success,
        output: res.stdout,
        error: res.stderr,
        time: res.time,
        statusCode: res.exitCode,
        isLocal: true,
        engine: 'local',
      };
    }

    return {
      canExecuteLocally: false,
      reason: `Language ID ${languageId} is not configured for local execution`,
    };
  } catch (err) {
    return {
      success: false,
      output: '',
      error: `Local execution error: ${err.message}`,
      time: '0.000',
      statusCode: 1,
      isLocal: true,
      engine: 'local',
    };
  } finally {
    // Clean up temp directory
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {}
  }
}

/**
 * Public export: Executes code locally and guarantees both stdout/output and stderr/error
 * are consistently populated.
 */
export async function executeCodeLocally(params) {
  const res = await _executeCodeLocallyInternal(params);
  if (!res || typeof res !== 'object') return res;
  const stdout = res.stdout ?? res.output ?? '';
  const stderr = res.stderr ?? res.error ?? '';
  res.stdout = stdout;
  res.output = stdout;
  res.stderr = stderr;
  res.error = stderr;
  return res;
}
