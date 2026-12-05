import pythonSource from './runners/python.worker.js?raw';
import { createIsolatedRunner } from './runners/isolatedRunner';

const kernel = createIsolatedRunner(pythonSource, 120_000);

export async function restartPythonRuntime() {
  kernel.reset();
}

export function executePythonInBrowser(code, stdin = '', files = []) {
  let extraPackages = [];
  try {
    const raw = localStorage.getItem('fullcode_pyodide_packages');
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) extraPackages = parsed;
  } catch {}
  return kernel.run([code, stdin, files.map(({ name, content }) => ({ name, content })), extraPackages]);
}
