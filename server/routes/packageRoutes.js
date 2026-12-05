import { Router } from 'express';
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import path from 'path';

const execFileAsync = promisify(execFile);
const router = Router();

const SAFE_PKG_NAME = /^[a-zA-Z0-9_@./-]+(?:==|>=|<=|~=|@)?[a-zA-Z0-9_.-]*$/;

router.get('/local-npm', async (_req, res) => {
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    return res.json({
      success: true,
      dependencies: pkg.dependencies || {},
      devDependencies: pkg.devDependencies || {},
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/install', async (req, res) => {
  const { manager, packageName } = req.body || {};
  const clean = String(packageName || '').trim();
  if (!clean || !SAFE_PKG_NAME.test(clean)) {
    return res.status(400).json({ success: false, error: 'Invalid package name.' });
  }

  try {
    if (manager === 'pip') {
      const pyBin = process.platform === 'win32' ? 'python' : 'python3';
      const { stdout, stderr } = await execFileAsync(pyBin, ['-m', 'pip', 'install', clean], { timeout: 60_000 });
      return res.json({ success: true, output: stdout || stderr || `Installed ${clean} via pip.` });
    }
    if (manager === 'npm') {
      const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
      const { stdout, stderr } = await execFileAsync(npmBin, ['install', clean, '--no-audit', '--no-fund'], { timeout: 60_000 });
      return res.json({ success: true, output: stdout || stderr || `Installed ${clean} via npm.` });
    }
    return res.status(400).json({ success: false, error: 'Unsupported package manager. Use pip or npm.' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.stderr || err.message || 'Package installation failed.' });
  }
});

export default router;
