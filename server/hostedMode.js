const truthyEnvironmentValue = (value) => ['1', 'true'].includes(String(value || '').toLowerCase());

// Native tools are opt-in and only available on a loopback listener.
// Platform markers take priority even if a desktop setting is copied by mistake.
export function isHostedEnvironment() {
  if (truthyEnvironmentValue(process.env.RENDER) || truthyEnvironmentValue(process.env.VERCEL)) return true;
  if (process.env.FULLCODE_RUNTIME === 'desktop') return false;
  return process.env.NODE_ENV === 'production' || !process.argv.slice(2).includes('--local');
}

export function localMachineOnly(req, res, next) {
  if (isHostedEnvironment()) {
    return res.status(403).json({
      success: false,
      error: 'This local-machine feature is unavailable on the hosted service.',
    });
  }
  return next();
}
