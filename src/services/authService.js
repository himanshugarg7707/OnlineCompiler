import { apiFetch } from './apiClient';

const USERS_DB_KEY = 'fullcode_users_db_v1';
const PROFILE_KEY = 'fullcode_active_account_profile_v2';
const LEGACY_ACTIVE_KEY = 'fullcode_active_user_id_v1';

export function generateFirstLastInitials(username = '') {
  const clean = username.trim();
  if (!clean) return 'FC';
  if (clean.length === 1) return clean.toUpperCase();
  return `${clean[0]}${clean.at(-1)}`.toUpperCase();
}

function safeProfile(user) {
  if (!user || typeof user.id !== 'string' || typeof user.username !== 'string') return null;
  return {
    id: user.id,
    username: user.username,
    avatarInitials: String(user.avatarInitials || generateFirstLastInitials(user.username)).slice(0, 3),
    avatarColor: /^#[0-9a-f]{6}$/i.test(user.avatarColor || '') ? user.avatarColor : '#00d4ff',
    avatarEmoji: '',
    canAuthorAssessments: user.canAuthorAssessments === true,
    createdAt: Number(user.createdAt) || Date.now(),
  };
}

let verifiedUserId = null;
let authRevision = 0;

function beginAuthChange() {
  verifiedUserId = null;
  return ++authRevision;
}

export function getVerifiedUserId() {
  return verifiedUserId;
}

function cacheProfile(user) {
  const profile = safeProfile(user);
  if (!profile) return null;
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    localStorage.setItem(LEGACY_ACTIVE_KEY, profile.id);
  } catch {}
  return profile;
}

function clearCachedProfile() {
  try {
    localStorage.removeItem(PROFILE_KEY);
    localStorage.removeItem(LEGACY_ACTIVE_KEY);
  } catch {}
}

export function getAllUsers() {
  let users = {};
  try {
    const stored = JSON.parse(localStorage.getItem(USERS_DB_KEY) || '{}');
    const profiles = Object.values(stored || {}).map(safeProfile).filter(Boolean);
    users = Object.fromEntries(profiles.map((profile) => [profile.id, profile]));
  } catch {}
  const active = getActiveUser();
  if (active) users[active.id] = active;
  return users;
}

export function getActiveUser() {
  try {
    const cached = localStorage.getItem(PROFILE_KEY);
    if (cached) return safeProfile(JSON.parse(cached));
    return null;
  } catch {
    return null;
  }
}

// The profile cache names workspaces on this device. Only /me can confirm the
// HttpOnly session cookie, including when the browser blocks cross-site cookies.
export async function restoreAuthSession() {
  const revision = beginAuthChange();
  try {
    const response = await apiFetch('/api/auth/me', { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
    const payload = await response.json();
    if (revision !== authRevision) return { authenticated: false, unavailable: true };
    if (response.status === 401) {
      clearCachedProfile();
      return { authenticated: false, unavailable: false };
    }
    if (response.ok && payload.success && safeProfile(payload.user)) {
      const user = cacheProfile(payload.user);
      verifiedUserId = user.id;
      return { authenticated: true, user, unavailable: false };
    }
  } catch {}
  return { authenticated: false, unavailable: true };
}

export async function authenticateAccount(mode, username, password, rememberMe = true) {
  const isNew = mode === 'signup';
  if (!isNew && mode !== 'signin') return { success: false, error: 'Choose Sign In or Register.' };
  const cleanUsername = username.trim();
  if (!/^[\p{L}\p{N}_.-]{3,32}$/u.test(cleanUsername)) {
    return { success: false, error: 'Username must be 3–32 letters, numbers, dots, dashes, or underscores.' };
  }
  if (typeof password !== 'string' || password.length < 10 || password.length > 256) {
    return { success: false, error: 'Password must be 10–256 characters.' };
  }

  const revision = beginAuthChange();
  try {
    const response = await apiFetch(isNew ? '/api/auth/register' : '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: cleanUsername, password, rememberMe }),
      signal: AbortSignal.timeout(60_000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.success || !safeProfile(payload.user)) {
      return { success: false, error: payload.error || 'Account service is unavailable. Your local files are still available.' };
    }
    if (revision !== authRevision) return { success: false, error: 'The session changed. Please sign in again.' };
    const session = await restoreAuthSession();
    if (session.user?.id !== payload.user.id) {
      const action = isNew ? 'Account created.' : 'Sign-in could not finish.';
      return { success: false, error: action + ' The browser could not confirm your session. Please sign in again.' };
    }
    try {
      localStorage.setItem(USERS_DB_KEY, JSON.stringify(getAllUsers()));
    } catch {}
    return { success: true, user: session.user, isNew };
  } catch {
    return { success: false, error: 'Could not reach the account server. Your local files are still available.' };
  }
}

export async function updateUserProfile(userId, updates = {}) {
  if (!verifiedUserId || userId !== verifiedUserId) return null;
  const revision = authRevision;
  try {
    const response = await apiFetch('/api/auth/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ avatarInitials: updates.avatarInitials, avatarColor: updates.avatarColor, expectedUserId: userId }),
      signal: AbortSignal.timeout(15_000),
    });
    const payload = await response.json();
    if (revision === authRevision && response.ok && payload.user?.id === userId) return cacheProfile(payload.user);
  } catch {}
  return null;
}

export async function logoutUser() {
  const revision = beginAuthChange();
  const response = await apiFetch('/api/auth/logout', { method: 'POST', signal: AbortSignal.timeout(15_000) });
  if (!response.ok || !(await response.json()).success) throw new Error('Could not sign out. Please try again.');
  if (revision === authRevision) clearCachedProfile();
}

export function getUserWorkspaceKey(userId) {
  return userId ? `fullcode_workspace_${userId}` : 'fullcode_workspace_guest';
}

export function saveUserWorkspace(userId, workspaceData) {
  try {
    const key = getUserWorkspaceKey(userId);
    localStorage.setItem(key, JSON.stringify(workspaceData));
  } catch (e) {
    console.warn('Failed saving user workspace:', e);
  }
}

export function loadUserWorkspace(userId) {
  try {
    const raw = localStorage.getItem(getUserWorkspaceKey(userId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
