import { apiFetch } from './apiClient';
import { getVerifiedUserId } from './authService';
import { getWorkspaceOwnerId, workspaceKey } from './workspaceScope';

const pending = new Map();
let timer;
let flushing = false;
let cloudStatus = { configured: true, connected: false, message: 'Not connected' };

function setCloudStatus(connected, message) {
  const changed = message !== cloudStatus.message;
  cloudStatus = { configured: true, connected, message };
  if (changed && !connected) {
    window.dispatchEvent(new CustomEvent('fullcode-workspace-sync-error', { detail: { message } }));
  }
}

export function getWorkspaceCloudStatus() {
  return { ...cloudStatus };
}

function ownerMatches(ownerId) {
  return Boolean(ownerId && ownerId === getVerifiedUserId() && ownerId === getWorkspaceOwnerId());
}

// Include the owner this tab expects. Another tab might have replaced the
// session cookie between scheduling a save and actually sending it.
function workspaceUrl(ownerId, workspaceId) {
  const path = workspaceId ? '/' + encodeURIComponent(workspaceId) : '';
  return `/api/workspaces${path}?expectedOwner=${encodeURIComponent(ownerId)}`;
}

function dirtyKey(id) {
  return workspaceKey(`fullcode_unsynced_${id}`);
}

export function hasUnsyncedWorkspace(id) {
  try { return Boolean(localStorage.getItem(dirtyKey(id))); }
  catch { return false; }
}

async function getWorkspaceData(ownerId, workspaceId) {
  const response = await apiFetch(workspaceUrl(ownerId, workspaceId), { signal: AbortSignal.timeout(20_000) });
  if (response.status === 404) return {};
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || 'Could not load cloud workspace.');
  return payload;
}

export async function listCloudWorkspaces() {
  const ownerId = getWorkspaceOwnerId();
  if (!ownerMatches(ownerId)) return [];
  const data = await getWorkspaceData(ownerId);
  return ownerMatches(ownerId) ? data.workspaces || [] : [];
}

export async function loadCloudWorkspace(workspaceId) {
  const ownerId = getWorkspaceOwnerId();
  if (!ownerMatches(ownerId)) return null;
  try {
    if (!workspaceId) {
      const list = await getWorkspaceData(ownerId);
      workspaceId = list.workspaces?.[0]?.id;
      if (!workspaceId || !ownerMatches(ownerId)) return null;
    }
    const data = await getWorkspaceData(ownerId, workspaceId);
    if (!ownerMatches(ownerId)) return null;
    setCloudStatus(true, 'Connected to PostgreSQL workspace storage.');
    return data.workspace || null;
  } catch (error) {
    setCloudStatus(false, error.message || 'Could not load the cloud workspace. Local files remain available.');
    return null;
  }
}

async function flushSaves() {
  if (flushing) return;
  flushing = true;
  try {
    while (pending.size) {
      const [id, entry] = pending.entries().next().value;
      pending.delete(id);
      if (!ownerMatches(entry.ownerId)) continue;
      try {
        const response = await apiFetch(workspaceUrl(entry.ownerId, id), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(entry.data),
          signal: AbortSignal.timeout(60_000),
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Could not save the workspace.');
        if (!ownerMatches(entry.ownerId)) continue;
        if (localStorage.getItem(dirtyKey(id)) === entry.version) localStorage.removeItem(dirtyKey(id));
        setCloudStatus(true, 'Workspace backed up to PostgreSQL.');
      } catch (error) {
        setCloudStatus(false, error.message || 'Cloud save failed. Your local files remain available.');
      }
    }
  } finally {
    flushing = false;
  }
}

export function scheduleCloudWorkspaceSave(workspaceId, data) {
  const ownerId = getWorkspaceOwnerId();
  if (data?.incognito || !ownerMatches(ownerId) || !Array.isArray(data.files)) return;
  const id = workspaceId || 'ws_default';
  const version = crypto.randomUUID();
  try { localStorage.setItem(dirtyKey(id), version); } catch {}
  pending.set(id, { ownerId, data, version });
  clearTimeout(timer);
  timer = setTimeout(flushSaves, 1_500);
}
