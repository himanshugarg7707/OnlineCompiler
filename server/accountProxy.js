import https from 'node:https';

// The browser talks to localhost, which relays account data to the shared API.
// Keeping the cookie on the local origin also works with third-party cookies disabled.
export function createAccountProxy(origin) {
  const target = new URL(origin);
  if (target.protocol !== 'https:' || target.username || target.password || target.pathname !== '/') {
    throw new Error('ACCOUNT_API_URL must be an HTTPS origin.');
  }
  return (req, res) => {
    const headers = { accept: 'application/json' };
    for (const name of ['content-type', 'content-length']) {
      if (req.headers[name]) headers[name] = req.headers[name];
    }
    const cookie = String(req.headers.cookie || '').split(';')
      .find((part) => part.trim().startsWith('fullcode_session='));
    if (cookie) headers.cookie = cookie.trim();

    const upstream = https.request({
      hostname: target.hostname,
      port: target.port || 443,
      method: req.method,
      path: req.originalUrl,
      headers,
    }, (response) => {
      res.status(response.statusCode);
      res.setHeader('Cache-Control', 'private, no-store');
      if (response.headers['content-type']) res.setHeader('Content-Type', response.headers['content-type']);
      const cookies = (response.headers['set-cookie'] || [])
        .filter((value) => value.startsWith('fullcode_session='))
        .map((value) => value.replace(/;\s*(?:Secure|Domain=[^;]*|SameSite=[^;]*)/gi, '') + '; SameSite=Lax');
      if (cookies.length) res.setHeader('Set-Cookie', cookies);
      response.on('error', () => res.destroy());
      response.pipe(res);
    });
    upstream.setTimeout(65_000, () => upstream.destroy(new Error('Account service timed out.')));
    upstream.on('error', () => {
      if (!res.headersSent) res.status(502).json({
        success: false, error: 'Could not reach the account service. Please try again.',
      });
      else res.destroy();
    });
    res.on('close', () => upstream.destroy());
    req.pipe(upstream);
  };
}
