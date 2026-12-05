import { Router } from 'express';
import { findSessionUser, parseSessionCookie, loginAccount, registerAccount, revokeSession, sessionCookieOptions, updateOwnProfile } from '../authStore.js';

const router = Router();
const attempts = new Map();

function authError(res, error) {
  if (error.status) return res.status(error.status).json({ success: false, error: error.message });
  console.error('[Auth] Request failed', { code: error.code || error.name });
  return res.status(503).json({ success: false, error: 'Account service is temporarily unavailable. Your local workspace is still available.' });
}

function rateLimit(req, res, next) {
  const now = Date.now();
  const key = req.ip || 'unknown';
  const state = attempts.get(key) || { count: 0, until: now + 60_000 };
  if (now > state.until) {
    state.count = 0;
    state.until = now + 60_000;
  }
  state.count++;
  attempts.set(key, state);
  if (attempts.size > 10_000) {
    for (const [ip, attempt] of attempts) if (attempt.until < now) attempts.delete(ip);
  }
  if (state.count > 12) return res.status(429).json({ success: false, error: 'Too many sign-in attempts. Wait a minute and try again.' });
  next();
}

export async function requireAuth(req, res, next) {
  try {
    const user = await findSessionUser(parseSessionCookie(req));
    if (!user) return res.status(401).json({ success: false, error: 'Sign in to sync this workspace.' });
    req.authUser = user;
    return next();
  } catch (error) {
    return authError(res, error);
  }
}

router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

function accountHandler(action, isNew) {
  return async (req, res) => {
    try {
      const result = await action(req.body || {});
      const maxAge = result.rememberMe ? result.expiresAt.getTime() - Date.now() : undefined;
      res.setHeader('Set-Cookie', sessionCookieOptions(result.token, maxAge));
      return res.status(isNew ? 201 : 200).json({ success: true, user: result.user, isNew });
    } catch (error) {
      return authError(res, error);
    }
  };
}

router.post('/login', rateLimit, accountHandler(loginAccount, false));
router.post('/register', rateLimit, accountHandler(registerAccount, true));

router.get('/me', requireAuth, (req, res) => res.json({ success: true, user: req.authUser }));

router.patch('/me', requireAuth, async (req, res) => {
  try {
    if (req.body?.expectedUserId !== undefined && req.body.expectedUserId !== req.authUser.id) {
      return res.status(409).json({ success: false, error: 'Your active account changed. Reload before editing this profile.' });
    }
    const user = await updateOwnProfile(req.authUser.id, req.body || {});
    return res.json({ success: true, user });
  } catch (error) {
    return authError(res, error);
  }
});

router.post('/logout', async (req, res) => {
  try { await revokeSession(parseSessionCookie(req)); }
  catch (error) { return authError(res, error); }
  res.setHeader('Set-Cookie', sessionCookieOptions('', 0));
  return res.json({ success: true });
});

export default router;
