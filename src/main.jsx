import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { getActiveUser, getVerifiedUserId, restoreAuthSession } from './services/authService'
import { initializeWorkspaceScope, workspaceKey } from './services/workspaceScope'

document.title = 'Full Code — Online Compiler & IDE';

// Show auto-hiding scrollbars briefly whenever any container scrolls
if (typeof window !== 'undefined') {
  const scrollTimers = new WeakMap();
  window.addEventListener(
    'scroll',
    (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      target.classList.add('is-scrolling');
      const prev = scrollTimers.get(target);
      if (prev) clearTimeout(prev);
      scrollTimers.set(
        target,
        setTimeout(() => target.classList.remove('is-scrolling'), 900)
      );
    },
    true
  );
}

async function openWorkspace() {
  const root = document.getElementById('root');
  const previousProfile = getActiveUser();
  if (previousProfile) {
    root.textContent = 'Opening workspace…';
    await restoreAuthSession();
  }
  initializeWorkspaceScope(getVerifiedUserId(), previousProfile?.id);
  if (getVerifiedUserId()) {
    try {
      root.textContent = 'Loading your workspace…';
      const { loadCloudWorkspace, hasUnsyncedWorkspace } = await import('./services/workspaceCloudService');
      const { getCurrentWorkspaceMeta, setCurrentWorkspaceMeta } = await import('./services/workspaceService');
      const { saveLocalWorkspaceSnapshot } = await import('./services/localWorkspaceStore');
      const meta = getCurrentWorkspaceMeta();
      const workspace = hasUnsyncedWorkspace(meta?.id || 'ws_default')
        ? null : await loadCloudWorkspace(meta?.id);
      if (workspace && Array.isArray(workspace.files)) {
        await saveLocalWorkspaceSnapshot(workspace.id, { ...workspace, workspaceName: workspace.name });
        // The application loads large file contents from IndexedDB after mounting.
        localStorage.setItem(workspaceKey('fullcode_files_v3'), JSON.stringify({
          storage: 'indexeddb', version: 1, workspaceId: workspace.id,
          files: workspace.files.map(({ id, name, language }) => ({ id, name, language })),
        }));
        localStorage.setItem(workspaceKey('fullcode_active_file_id_v3'), workspace.activeFileId || '');
        localStorage.setItem(workspaceKey('fullcode_folders_v3'), JSON.stringify(workspace.folders || []));
        localStorage.setItem(workspaceKey('fullcode_open_tabs_v3'), JSON.stringify(workspace.openFileIds || []));
        localStorage.setItem(workspaceKey('fullcode_stdin_v3'), workspace.stdin || '');
        setCurrentWorkspaceMeta({ id: workspace.id, name: workspace.name, subjectId: workspace.subjectId });
      }
    } catch (error) {
      console.warn('Could not restore the cloud workspace:', error.message);
    }
  }
  // Workspace modules read saved files during initialization.
  const { default: App } = await import('./App.jsx');
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}

openWorkspace().catch(() => {
  document.getElementById('root').textContent = 'The editor could not start. Reload the page to try again.';
});
