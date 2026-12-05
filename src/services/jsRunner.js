import javascriptSource from './runners/javascript.worker.js?raw';
import { createIsolatedRunner } from './runners/isolatedRunner';

export async function executeJavaScriptInBrowser(code, stdin = '') {
  const runner = createIsolatedRunner(javascriptSource, 10_000);
  try {
    return await runner.run([code, stdin]);
  } finally {
    runner.reset();
  }
}
