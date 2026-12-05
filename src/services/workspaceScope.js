// A tab keeps its workspace owner until it reloads. Changing a cookie in another
// tab must never redirect edits or queued saves to the newly signed-in account.
let ownerId = null;
let legacyOwner = null;
const LEGACY_OWNER_KEY = 'fullcode_legacy_workspace_owner';

export function initializeWorkspaceScope(verifiedId, previousProfileId) {
  ownerId = verifiedId || null;
  try {
    const saved = localStorage.getItem(LEGACY_OWNER_KEY);
    if (saved !== null) {
      legacyOwner = saved;
    } else {
      legacyOwner = previousProfileId || 'guest';
      localStorage.setItem(LEGACY_OWNER_KEY, legacyOwner);
    }
  } catch {
    legacyOwner = null;
  }
}

export function getWorkspaceOwnerId() {
  return ownerId;
}

export function workspaceKey(key, owner = ownerId) {
  const scope = owner || 'guest';
  return scope === legacyOwner ? key : `${key}:owner:${scope}`;
}
