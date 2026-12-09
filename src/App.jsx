import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { AppProvider, useApp } from './context/AppContext';
import Header from './components/Header';
import ChatSidebar from './components/ChatSidebar';
import CodeEditor from './components/CodeEditor';
import OutputPanel from './components/OutputPanel';
import FileExplorer from './components/FileExplorer';
import SettingsModal from './components/SettingsModal';
import PracticePanel from './components/PracticePanel';
import ShareModal from './components/ShareModal';
import HistoryModal from './components/HistoryModal';
import SaveAsModal from './components/SaveAsModal';
import AuthModal from './components/AuthModal';
import LiveShareModal from './components/LiveShareModal';
import IncomingChangesModal from './components/IncomingChangesModal';
import CookieConsentBanner from './components/CookieConsentBanner';
import LiveRoomChatDrawer from './components/LiveRoomChatDrawer';
import StatusBar from './components/StatusBar';
import CodingPet from './components/CodingPet';
import WorkspacesModal from './components/WorkspacesModal';
import BranchSwitcherModal from './components/BranchSwitcherModal';
import WelcomeLandingModal from './components/WelcomeLandingModal';
import TemplatesModal from './components/TemplatesModal';
import DsaVisualizerModal from './components/DsaVisualizerModal';
import CommandPaletteModal from './components/CommandPaletteModal';
import SharedWorkspaceBanner from './components/SharedWorkspaceBanner';
import SettingsPage from './pages/SettingsPage';
import PetsPage from './pages/PetsPage';
import NotebookSetupPage from './pages/NotebookSetupPage';
import ExamTestPage from './pages/ExamTestPage';
import TemplatesPage from './pages/TemplatesPage';
import PracticePage from './pages/PracticePage';
import GitPage from './pages/GitPage';
import SqlWorkspacePage from './pages/SqlWorkspacePage';
import TestSuiteWorkspacePage from './pages/TestSuiteWorkspacePage';
import SplitPaneContainer from './components/SplitPaneContainer';
import WebPreviewPanel from './components/WebPreviewPanel';
import { getLanguageFromFilename } from './services/languageDetector';
import { setActiveLocalFolderPath } from './services/localDiskWorkspaceService';
import { getWorkspaceGitStatus } from './services/gitService';
import { getWorkspaceScaleValue } from './services/configService';
import { runEditorHistoryCommand } from './services/editorHistoryService';
import {
  ChevronLeft,
  ChevronRight,
  Minimize2,
  Check,
  BookOpen,
  Code2,
  Timer,
  BrainCircuit,
  Database,
  Users,
  Info,
  FlaskConical,
  Files,
  Sparkles,
  CircleUser,
  Settings,
  Columns2,
} from 'lucide-react';
import './App.css';

const SPLIT_STORAGE_KEY = 'fullcode_split_percent';
const EXPLORER_WIDTH_KEY = 'fullcode_explorer_width';
const PRACTICE_WIDTH_KEY = 'fullcode_practice_width';

function AppContent() {
  const {
    state,
    dispatch,
    handleRunCode,
    handleSaveActiveFile,
    handleCreateSequentialFile,
    handleAcceptIncomingChanges,
    handleDeclineIncomingChanges,
    handleToggleTerminal,
    handleFormatCode,
    handleCloseTab,
    handleCloseOtherTabs,
    handleCloseTabsToRight,
    handleCloseAllTabs,
    handleReopenClosedTab,
    handleCloseFile,
    handleDownloadWorkspace,
    handleToggleSplitView,
    handleUploadSplitPdf,
    handleUpdateConfig,
    handleGitPush,
    showToast,
  } = useApp();
  const { explorerOpen, practiceOpen, toast, terminalHidden } = state;
  const [webPreviewWidth, setWebPreviewWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem('fullcode_web_preview_width'));
      return Number.isFinite(saved) ? Math.max(25, Math.min(75, saved)) : 45;
    } catch { return 45; }
  });
  const [isWebPreviewResizing, setIsWebPreviewResizing] = useState(false);
  const webPreviewDrag = useRef(null);

  const activeFile = state.files.find((f) => f.id === state.activeFileId) || state.files[0];
  const isHtmlActive = Boolean(activeFile && (/\.(html?|xhtml)$/i.test(activeFile.name) || activeFile.language?.monacoLanguage === 'html'));

  useEffect(() => {
    if (!isWebPreviewResizing) return undefined;
    const onPointerMove = (event) => {
      if (!webPreviewDrag.current) return;
      const drag = webPreviewDrag.current;
      const deltaPercent = ((event.clientX - drag.x) / drag.containerWidth) * 100;
      setWebPreviewWidth(Math.max(25, Math.min(75, drag.width - deltaPercent)));
    };
    const onPointerUp = () => {
      webPreviewDrag.current = null;
      setIsWebPreviewResizing(false);
      try { localStorage.setItem('fullcode_web_preview_width', String(webPreviewWidth)); } catch {}
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [isWebPreviewResizing, webPreviewWidth]);

  const isNotebookActive = Boolean(
    activeFile?.name?.endsWith('.ipynb') ||
    state.detectedLanguage?.monacoLanguage === 'ipynb' ||
    state.detectedLanguage?.id === 710
  );

  // Rule: In notebooks, the terminal is completely hidden (inline cell execution only).
  // In regular code files, respect terminalHidden state.
  const effectiveTerminalHidden = isNotebookActive ? true : terminalHidden;

  // Workspace Git status for activity bar badges
  const gitStatus = useMemo(() => getWorkspaceGitStatus(state.files || [], []), [state.files]);

  // Interactive DSA & Execution Visualizer Modal State
  const [dsaVisualizerOpen, setDsaVisualizerOpen] = useState(false);

  // Command Palette & Quick File Open Modal State
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [commandPaletteMode, setCommandPaletteMode] = useState('commands');

  useEffect(() => {
    const handleOpenDsa = () => setDsaVisualizerOpen(true);
    window.addEventListener('open-dsa-visualizer', handleOpenDsa);

    const handleOpenPalette = (e) => {
      setCommandPaletteMode(e.detail?.mode || 'commands');
      setCommandPaletteOpen(true);
    };
    window.addEventListener('fullcode-open-command-palette', handleOpenPalette);

    return () => {
      window.removeEventListener('open-dsa-visualizer', handleOpenDsa);
      window.removeEventListener('fullcode-open-command-palette', handleOpenPalette);
    };
  }, []);

  // Vertical Editor/Terminal Split
  const [splitPercent, setSplitPercent] = useState(() => {
    try {
      const saved = localStorage.getItem(SPLIT_STORAGE_KEY);
      if (saved) {
        const val = parseFloat(saved);
        if (!isNaN(val) && val >= 20 && val <= 75) return val;
      }
    } catch {}
    return 56;
  });

  const effectiveSplitPercent = (!isNotebookActive && splitPercent >= 75) ? 56 : splitPercent;

  // Horizontal Left Explorer Split (width in px)
  const [explorerWidth, setExplorerWidth] = useState(() => {
    try {
      const saved = localStorage.getItem(EXPLORER_WIDTH_KEY);
      if (saved) {
        const val = parseInt(saved, 10);
        if (!isNaN(val) && val >= 160 && val <= 450) return val;
      }
    } catch {}
    return 240;
  });

  // Horizontal Right Practice Panel Split (width in px)
  const [practiceWidth, setPracticeWidth] = useState(() => {
    try {
      const saved = localStorage.getItem(PRACTICE_WIDTH_KEY);
      if (saved) {
        const val = parseInt(saved, 10);
        if (!isNaN(val) && val >= 240 && val <= 650) return val;
      }
    } catch {}
    return 360;
  });

  const [isVerticalDragging, setIsVerticalDragging] = useState(false);
  const [isHorizontalDragging, setIsHorizontalDragging] = useState(false);
  const [isPracticeDragging, setIsPracticeDragging] = useState(false);

  const mainContentRef = useRef(null);
  const appBodyRef = useRef(null);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Cmd+Shift+P or Ctrl+Shift+P: Command Palette
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        e.stopPropagation();
        setCommandPaletteMode('commands');
        setCommandPaletteOpen(true);
        return;
      }
      // Cmd+P or Ctrl+P: Quick File Switcher
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        e.stopPropagation();
        setCommandPaletteMode('files');
        setCommandPaletteOpen(true);
        return;
      }
      // Ctrl+Enter or Cmd+Enter to Run Code
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        if (isNotebookActive) {
          // In notebooks, execute active notebook cell inline without opening terminal
          window.dispatchEvent(new CustomEvent('jupyter-run-active-cell'));
          return;
        }
        handleRunCode();
      }
      // Ctrl+S or Cmd+S to Save
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === 's') {
        e.preventDefault();
        handleSaveActiveFile();
      }
      // Ctrl+W or Cmd+W to Close Active Tab
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'w' || e.key === 'W')) {
        e.preventDefault();
        e.stopPropagation();
        handleCloseTab();
      }
      // Ctrl+Shift+T or Cmd+Shift+T to Reopen Closed Tab
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 't' || e.key === 'T')) {
        e.preventDefault();
        e.stopPropagation();
        handleReopenClosedTab();
      }
      // Ctrl+N or Cmd+N to create sequential file
      if ((e.ctrlKey || e.metaKey) && (e.key === 'n' || e.key === 'N')) {
        e.preventDefault();
        handleCreateSequentialFile();
      }
      // Ctrl+Shift+E to toggle Explorer
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'e' || e.key === 'E')) {
        e.preventDefault();
        dispatch({ type: 'TOGGLE_EXPLORER' });
      }
      // Ctrl+` to toggle Terminal
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === '`') {
        e.preventDefault();
        handleToggleTerminal();
      }
      // F11 or Alt+Z to toggle Full Page Code Mode
      if (e.key === 'F11' || (e.altKey && (e.key === 'z' || e.key === 'Z'))) {
        e.preventDefault();
        dispatch({ type: 'TOGGLE_FOCUS_MODE' });
      }
      // Alt+\ or Ctrl+\ to toggle Split View
      if ((e.altKey && (e.key === '\\' || e.key === '|')) || ((e.ctrlKey || e.metaKey) && (e.key === '\\' || e.key === '|'))) {
        e.preventDefault();
        dispatch({ type: 'TOGGLE_SPLIT_VIEW' });
      }
      // Alt+M to toggle Navbar Minimized
      if (e.altKey && (e.key === 'm' || e.key === 'M')) {
        e.preventDefault();
        dispatch({ type: 'TOGGLE_NAVBAR_MINIMIZED' });
      }
      // Cmd+= or Cmd++ to Zoom In
      if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
        // Allow native browser full-page zoom to work naturally by NOT blocking default
        window.webkit?.messageHandlers?.nativeHost?.postMessage({ type: 'zoom_in' });
      }
      // Cmd+- or Cmd+_ to Zoom Out
      if ((e.ctrlKey || e.metaKey) && (e.key === '-' || e.key === '_')) {
        // Allow native browser full-page zoom to work naturally by NOT blocking default
        window.webkit?.messageHandlers?.nativeHost?.postMessage({ type: 'zoom_out' });
      }
      // Cmd+0 to Reset Zoom
      if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        // Allow native browser reset zoom to work naturally
        window.webkit?.messageHandlers?.nativeHost?.postMessage({ type: 'zoom_reset' });
      }
      // Escape to exit Full Screen Terminal or Full Page Code Mode
      if (e.key === 'Escape') {
        if (state.terminalMaximized) {
          dispatch({ type: 'SET_TERMINAL_MAXIMIZED', payload: false });
          return;
        }
        if (state.focusMode) {
          dispatch({ type: 'SET_FOCUS_MODE', payload: false });
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [handleRunCode, handleSaveActiveFile, handleCloseTab, handleReopenClosedTab, handleCreateSequentialFile, handleToggleTerminal, dispatch, state.focusMode, state.files, state.activeFileId, state.code, state.stderr, state.compileOutput, state.stdout, state.detectedLanguage, isNotebookActive, state.config, handleUpdateConfig]);

  // ── macOS Native Taskbar & Menu Bar Integration ──
  useEffect(() => {
    if (typeof window !== 'undefined' && window.webkit?.messageHandlers?.nativeHost) {
      window.webkit.messageHandlers.nativeHost.postMessage({
        type: 'status_update',
        status: state.executionStatus,
        filename: activeFile?.name || '',
        language: state.detectedLanguage?.name || 'Code',
        activeId: state.activeFileId,
        files: state.files.map((f) => ({ id: f.id, name: f.name })),
        executionTime: state.executionTime ? String(state.executionTime) : null,
        error: state.stderr || state.compileOutput || null,
      });
    }
  }, [state.executionStatus, activeFile?.name, state.detectedLanguage?.name, state.activeFileId, state.files, state.executionTime, state.stderr, state.compileOutput]);

  // Expose active code getter for native macOS host (Save As... dialog)
  useEffect(() => {
    window.__FULLCODE_GET_ACTIVE_CODE = () => state.code || activeFile?.content || '';
    return () => {
      delete window.__FULLCODE_GET_ACTIVE_CODE;
    };
  }, [state.code, activeFile]);

  useEffect(() => {
    const handleNativeAction = (e) => {
      const action = e.detail;
      if (!action) return;

      switch (action.type) {
        case 'undo':
        case 'redo':
          runEditorHistoryCommand(action.type);
          break;
        case 'run':
          handleRunCode();
          break;
        case 'new-file':
          window.dispatchEvent(new CustomEvent('editor-new-file'));
          break;
        case 'new-folder':
          window.dispatchEvent(new CustomEvent('editor-new-folder'));
          break;
        case 'open-settings':
          dispatch({ type: 'NAVIGATE_PAGE', payload: 'settings' });
          break;
        case 'save':
          handleSaveActiveFile();
          break;
        case 'find':
          window.dispatchEvent(new CustomEvent('editor-find'));
          break;
        case 'replace':
          window.dispatchEvent(new CustomEvent('editor-replace'));
          break;
        case 'comment-line':
          window.dispatchEvent(new CustomEvent('editor-comment-line'));
          break;
        case 'expand-selection':
          window.dispatchEvent(new CustomEvent('editor-expand-selection'));
          break;
        case 'toggle-theme':
          dispatch({ type: 'TOGGLE_THEME' });
          break;
        case 'clear-output':
          dispatch({ type: 'CLEAR_OUTPUT' });
          showToast('Console output cleared 🧹');
          break;
        case 'switch-file':
          if (action.fileId) {
            dispatch({ type: 'SELECT_FILE', payload: action.fileId });
          }
          break;
        case 'zoom-change':
          if (action.percent) {
            showToast(`Zoom: ${action.percent}% 🔍`);
          }
          break;
        case 'copy-code': {
          const currentCode = state.code || activeFile?.content || '';
          if (navigator.clipboard) {
            navigator.clipboard.writeText(currentCode).catch(() => {});
          }
          if (window.webkit?.messageHandlers?.nativeHost) {
            window.webkit.messageHandlers.nativeHost.postMessage({
              type: 'copy_clipboard',
              text: currentCode,
            });
          }
          showToast('Code copied to clipboard 📋');
          break;
        }
        case 'load-local-folder': {
          if (action.files && Array.isArray(action.files) && action.files.length > 0) {
            const newFiles = action.files.map((f, idx) => ({
              id: `local-${Date.now()}-${idx}`,
              name: f.name,
              content: f.content,
              localPath: action.folderPath ? `${action.folderPath}/${f.name}` : undefined,
              language: getLanguageFromFilename(f.name),
            }));
            const detectedFolders = [...new Set(
              newFiles
                .filter((f) => f.name.includes('/'))
                .map((f) => f.name.substring(0, f.name.lastIndexOf('/')))
            )];
            dispatch({
              type: 'LOAD_WORKSPACE_STATE',
              payload: {
                files: newFiles,
                folders: detectedFolders,
                activeFileId: newFiles[0].id,
                workspaceName: action.folderName || 'Local Project',
                folderPath: action.folderPath || null,
              },
            });
            if (action.folderPath) {
              setActiveLocalFolderPath(action.folderPath);
            }
            showToast(`Opened project folder "${action.folderName || 'Project'}" (${newFiles.length} files) 📂`);
          }
          break;
        }
        case 'load-local-file': {
          if (action.name && action.content !== undefined) {
            dispatch({
              type: 'ADD_FILE',
              payload: {
                name: action.name,
                content: action.content,
                folder: null,
                openTab: true,
              },
            });
            showToast(`Opened file ${action.name} 📄`);
          }
          break;
        }
        case 'load-local-pdf': {
          if (typeof action.base64 === 'string') {
            try {
              const binary = atob(action.base64);
              const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
              handleUploadSplitPdf(new Blob([bytes], { type: 'application/pdf' }), action.name || 'document.pdf');
            } catch {
              showToast('Could not import the selected PDF');
            }
          }
          break;
        }
        case 'toggle-engine': {
          const curMode = localStorage.getItem('fullcode_engine_mode') || 'local';
          const nextMode = curMode === 'local' ? 'cloud' : 'local';
          localStorage.setItem('fullcode_engine_mode', nextMode);
          window.dispatchEvent(new CustomEvent('engine-mode-changed', { detail: { mode: nextMode } }));
          const osLabel = (typeof window !== 'undefined' && window.electronAPI?.platform === 'win32') ? 'Windows' : 'Native PC';
          showToast(
            nextMode === 'local'
              ? `⚡️ Engine: Local ${osLabel} Compilers (Ultra-Fast 0.02s)`
              : '🌐 Engine: Cloud Sandbox (WebAssembly & Remote)'
          );
          break;
        }
        case 'toggle-terminal':
          handleToggleTerminal();
          break;
        case 'clear-terminal':
          window.dispatchEvent(new CustomEvent('clear-terminal-history'));
          showToast('Terminal cleared 🧹');
          break;
        case 'toggle-web-preview':
          if (isHtmlActive && !state.splitViewOpen) {
            dispatch({ type: 'SET_WEB_PREVIEW_OPEN', payload: !state.webPreviewOpen });
          } else {
            showToast('Open an HTML file to use the Web Sandbox preview.');
          }
          break;
        case 'toggle-explorer':
          dispatch({ type: 'TOGGLE_EXPLORER' });
          break;
        case 'toggle-split':
          if (handleToggleSplitView) {
            handleToggleSplitView();
          } else {
            dispatch({ type: 'TOGGLE_SPLIT_VIEW' });
          }
          break;
        case 'toggle-zen':
          dispatch({ type: 'TOGGLE_FOCUS_MODE' });
          break;
        case 'format-code':
          handleFormatCode();
          break;
        case 'export-zip':
          handleDownloadWorkspace();
          break;
        case 'close-tab':
          handleCloseTab();
          break;
        case 'close-all-tabs':
          handleCloseAllTabs();
          break;
        case 'close-folder-mac':
          if (window.webkit?.messageHandlers?.nativeHost) {
            dispatch({ type: 'CLOSE_MAC_FOLDER' });
            showToast('Folder closed — open or create a new folder/file 📁');
          }
          break;
        case 'reopen-tab':
          handleReopenClosedTab();
          break;
        case 'go-to-file':
          if (!state.explorerOpen) dispatch({ type: 'TOGGLE_EXPLORER' });
          setTimeout(() => {
            const input = document.querySelector('.explorer-search-input');
            input?.focus();
          }, 60);
          break;
        case 'go-to-line':
          window.dispatchEvent(new CustomEvent('editor-goto-line'));
          break;
        case 'next-tab': {
          const openIds = state.openFileIds || [];
          if (openIds.length > 1) {
            const curIdx = openIds.indexOf(state.activeFileId);
            const nextIdx = (curIdx + 1) % openIds.length;
            dispatch({ type: 'SELECT_FILE', payload: openIds[nextIdx] });
          }
          break;
        }
        case 'prev-tab': {
          const openIds = state.openFileIds || [];
          if (openIds.length > 1) {
            const curIdx = openIds.indexOf(state.activeFileId);
            const prevIdx = (curIdx - 1 + openIds.length) % openIds.length;
            dispatch({ type: 'SELECT_FILE', payload: openIds[prevIdx] });
          }
          break;
        }
        case 'open-copilot':
          dispatch({ type: 'SET_TERMINAL_HIDDEN', payload: false });
          dispatch({ type: 'SET_TERMINAL_TAB', payload: 'explanation' });
          break;
        case 'open-complexity':
          dispatch({ type: 'SET_TERMINAL_HIDDEN', payload: false });
          dispatch({ type: 'SET_TERMINAL_TAB', payload: 'complexity' });
          break;
        case 'open-visualizer':
          window.dispatchEvent(new CustomEvent('open-dsa-visualizer'));
          break;
        case 'open-testsuite':
          dispatch({ type: 'NAVIGATE_PAGE', payload: 'test-suite' });
          window.location.hash = '#/test-suite';
          break;
        case 'open-database':
          dispatch({ type: 'NAVIGATE_PAGE', payload: 'sql' });
          window.location.hash = '#/sql';
          break;
        case 'open-collab':
          dispatch({ type: 'TOGGLE_COLLAB_MODAL' });
          break;
        case 'open-notebooks':
          dispatch({ type: 'NAVIGATE_PAGE', payload: 'notebook-setup' });
          break;
        case 'open-dsa':
          dispatch({ type: 'NAVIGATE_PAGE', payload: 'practice' });
          break;
        case 'open-exam':
          dispatch({ type: 'NAVIGATE_PAGE', payload: 'exam' });
          break;
        case 'open-snippets':
          dispatch({ type: 'NAVIGATE_PAGE', payload: 'templates' });
          break;
        case 'open-help':
          dispatch({ type: 'SET_WELCOME_MODAL', payload: true });
          break;
        case 'toast':
          if (action.message) {
            showToast(action.message);
          }
          break;
        case 'new-file-lang': {
          const lang = action.language;
          const extMap = {
            python: 'py',
            cpp: 'cpp',
            c: 'c',
            java: 'java',
            javascript: 'js',
            typescript: 'ts',
            rust: 'rs',
            go: 'go',
            swift: 'swift',
            sql: 'sql',
            html: 'html',
          };
          const ext = extMap[lang] || 'txt';
          let count = 1;
          while (state.files.some((f) => f.name === `scratch_${count}.${ext}`)) {
            count++;
          }
          const fileName = `scratch_${count}.${ext}`;
          dispatch({
            type: 'ADD_FILE',
            payload: {
              name: fileName,
              content: `// Scratchpad (${lang.toUpperCase()})\n`,
              folder: null,
              openTab: true,
            },
          });
          showToast(`Created ${fileName} (${lang.toUpperCase()}) 📄`);
          break;
        }
        default:
          break;
      }
    };

    window.addEventListener('onlinecompiler-native-action', handleNativeAction);
    return () => window.removeEventListener('onlinecompiler-native-action', handleNativeAction);
  }, [handleRunCode, handleCreateSequentialFile, handleSaveActiveFile, handleToggleTerminal, handleFormatCode, handleDownloadWorkspace, handleCloseFile, handleUploadSplitPdf, dispatch, state.code, activeFile, state.files, showToast]);


  // Handle Vertical Dragging (Editor vs Output)
  const handleVerticalMouseDown = useCallback((e) => {
    e.preventDefault();
    setIsVerticalDragging(true);
    document.body.classList.add('resizing-vertical');
  }, []);

  const handleVerticalTouchStart = useCallback(() => {
    setIsVerticalDragging(true);
    document.body.classList.add('resizing-vertical');
  }, []);

  useEffect(() => {
    if (!isVerticalDragging) return;

    const handleMouseMove = (e) => {
      if (!mainContentRef.current) return;
      const rect = mainContentRef.current.getBoundingClientRect();
      const isRightDock = state.config?.terminalPosition === 'right' && !state.splitViewOpen;

      if (isRightDock) {
        const clientX = e.clientX ?? e.touches?.[0]?.clientX;
        if (clientX === undefined) return;
        const offsetLeft = clientX - rect.left;
        const totalWidth = rect.width;
        const percent = (offsetLeft / totalWidth) * 100;
        const clamped = Math.min(Math.max(percent, 20), 80);
        setSplitPercent(clamped);
      } else {
        const clientY = e.clientY ?? e.touches?.[0]?.clientY;
        if (clientY === undefined) return;
        const offsetTop = clientY - rect.top;
        const totalHeight = rect.height;
        const percent = (offsetTop / totalHeight) * 100;
        const clamped = Math.min(Math.max(percent, 20), 75);
        setSplitPercent(clamped);
      }
    };

    const handleMouseUp = () => {
      setIsVerticalDragging(false);
      document.body.classList.remove('resizing-vertical');
      try {
        localStorage.setItem(SPLIT_STORAGE_KEY, String(splitPercent));
      } catch {}
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('touchmove', handleMouseMove, { passive: true });
    window.addEventListener('touchend', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleMouseMove);
      window.removeEventListener('touchend', handleMouseUp);
      document.body.classList.remove('resizing-vertical');
    };
  }, [isVerticalDragging, splitPercent]);

  // Explorer Open ref for horizontal dragging without stale closures
  const explorerOpenRef = useRef(explorerOpen);
  useEffect(() => {
    explorerOpenRef.current = explorerOpen;
  }, [explorerOpen]);

  // Handle Horizontal Dragging (File Explorer width)
  const handleHorizontalMouseDown = useCallback((e) => {
    e.preventDefault();
    setIsHorizontalDragging(true);
    document.body.classList.add('resizing-horizontal');
  }, []);

  const handleHorizontalTouchStart = useCallback(() => {
    setIsHorizontalDragging(true);
    document.body.classList.add('resizing-horizontal');
  }, []);

  const handleExplorerResizerDoubleClick = useCallback(() => {
    setExplorerWidth((prev) => {
      const target = prev <= 240 ? 340 : 240;
      try {
        localStorage.setItem(EXPLORER_WIDTH_KEY, String(target));
      } catch {}
      return target;
    });
  }, []);

  // Handlers for reverse slider in collapsed sidebar rail
  const handleReverseExpandClick = useCallback((e) => {
    e.stopPropagation();
    if (explorerWidth < 160) {
      setExplorerWidth(240);
      try {
        localStorage.setItem(EXPLORER_WIDTH_KEY, '240');
      } catch {}
    }
    dispatch({ type: 'SET_EXPLORER', payload: true });
  }, [dispatch, explorerWidth]);

  const handleCollapsedSliderDoubleClick = useCallback((e) => {
    e.stopPropagation();
    setExplorerWidth(240);
    try {
      localStorage.setItem(EXPLORER_WIDTH_KEY, '240');
    } catch {}
    dispatch({ type: 'SET_EXPLORER', payload: true });
  }, [dispatch]);

  const handleCollapsedSliderMouseDown = useCallback((e) => {
    e.preventDefault();
    setIsHorizontalDragging(true);
    document.body.classList.add('resizing-horizontal');
  }, []);

  const handleCollapsedSliderTouchStart = useCallback(() => {
    setIsHorizontalDragging(true);
    document.body.classList.add('resizing-horizontal');
  }, []);

  useEffect(() => {
    if (!isHorizontalDragging) return;

    const handleMouseMove = (e) => {
      if (!appBodyRef.current) return;
      const rect = appBodyRef.current.getBoundingClientRect();
      const clientX = e.clientX ?? e.touches?.[0]?.clientX;
      if (clientX === undefined) return;

      const offsetLeft = clientX - rect.left;

      // Auto-collapse if dragged very small (under 70px)
      if (offsetLeft < 70) {
        if (explorerOpenRef.current) {
          dispatch({ type: 'SET_EXPLORER', payload: false });
        }
        return;
      }

      // If dragged >= 70px, ensure explorer is dynamically opened
      if (!explorerOpenRef.current) {
        dispatch({ type: 'SET_EXPLORER', payload: true });
      }

      // Responsive clamp based on viewport width: min 140px, max 55% of screen width or 550px
      const maxAllowed = Math.min(550, Math.floor(window.innerWidth * 0.55));
      const minAllowed = 140;
      const clamped = Math.min(Math.max(offsetLeft, minAllowed), maxAllowed);
      setExplorerWidth(clamped);
      try {
        localStorage.setItem(EXPLORER_WIDTH_KEY, String(clamped));
      } catch {}
    };

    const handleMouseUp = () => {
      setIsHorizontalDragging(false);
      document.body.classList.remove('resizing-horizontal');
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('touchmove', handleMouseMove, { passive: true });
    window.addEventListener('touchend', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleMouseMove);
      window.removeEventListener('touchend', handleMouseUp);
      document.body.classList.remove('resizing-horizontal');
    };
  }, [isHorizontalDragging, dispatch]);

  // Handle Practice Panel Horizontal Dragging
  const handlePracticeMouseDown = useCallback((e) => {
    e.preventDefault();
    setIsPracticeDragging(true);
    document.body.classList.add('resizing-horizontal');
  }, []);

  const handlePracticeTouchStart = useCallback(() => {
    setIsPracticeDragging(true);
    document.body.classList.add('resizing-horizontal');
  }, []);

  useEffect(() => {
    if (!isPracticeDragging) return;

    const handleMouseMove = (e) => {
      if (!appBodyRef.current) return;
      const rect = appBodyRef.current.getBoundingClientRect();
      const clientX = e.clientX ?? e.touches?.[0]?.clientX;
      if (clientX === undefined) return;

      const offsetRight = rect.right - clientX;
      // Clamp between 240px and 650px
      const clamped = Math.min(Math.max(offsetRight, 240), 650);
      setPracticeWidth(clamped);
    };

    const handleMouseUp = () => {
      setIsPracticeDragging(false);
      document.body.classList.remove('resizing-horizontal');
      try {
        localStorage.setItem(PRACTICE_WIDTH_KEY, String(practiceWidth));
      } catch {}
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('touchmove', handleMouseMove, { passive: true });
    window.addEventListener('touchend', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleMouseMove);
      window.removeEventListener('touchend', handleMouseUp);
      document.body.classList.remove('resizing-horizontal');
    };
  }, [isPracticeDragging, practiceWidth]);

  return (
    <div
      className={`app-container workspace-scale-${state.config?.workspaceUiScale || 'medium'} ${state.focusMode ? 'focus-mode-active' : ''} ${
        state.navbarMinimized ? 'navbar-is-minimized' : ''
      } ${isNotebookActive ? 'notebook-active' : 'simple-file-active'}`}
      style={{
        '--workspace-ui-scale': String(getWorkspaceScaleValue(state.config?.workspaceUiScale)),
      }}
    >
      <Header />
      <SharedWorkspaceBanner />

      {/* Floating Discreet Exit Button for Pure Full Screen Mode (Single View only; Split View has its own header exit button) */}
      {state.focusMode && !state.splitViewOpen && (
        <div className="floating-zen-bar animate-fade-in" title="Pure Full Screen: Zero toolbars, pure code. Press Esc or click to exit.">
          <button
            type="button"
            className="zen-btn-exit"
            onClick={() => dispatch({ type: 'SET_FOCUS_MODE', payload: false })}
            title="Exit Full Screen Mode (Esc / F11)"
          >
            <Minimize2 size={11} />
            <span>Exit Full Screen</span>
            <kbd>Esc</kbd>
          </button>

          <button
            type="button"
            className={`zen-btn-split ${state.splitViewOpen ? 'active' : ''}`}
            onClick={() => dispatch({ type: 'TOGGLE_SPLIT_VIEW' })}
            title="Toggle Split View (2 Files & 2 Terminals or PDF) (Alt+\)"
          >
            <Columns2 size={11} />
            <span>{state.splitViewOpen ? 'Single View' : 'Split View (2 Terminals)'}</span>
            <kbd>Alt+\</kbd>
          </button>
        </div>
      )}

      <div className="app-body" ref={appBodyRef}>
        {/* Left File Explorer Sidebar (Collapsed Activity Bar) */}
        {!explorerOpen && (
          <>
            <aside
            className="explorer-collapsed-rail"
            aria-label="Activity Bar"
          >
            {/* Top Icon Group */}
            <div className="rail-top-group">
              <button
                type="button"
                className="rail-item-btn"
                title="Explorer (Ctrl+Shift+E)"
                aria-label="Explorer"
                onClick={() => dispatch({ type: 'TOGGLE_EXPLORER' })}
              >
                <Files size={20} strokeWidth={1.75} />
              </button>

              <button
                type="button"
                className="rail-item-btn"
                title="Subject Course Notebooks"
                aria-label="Subject Course Notebooks"
                onClick={() => dispatch({ type: 'NAVIGATE_PAGE', payload: 'notebook-setup' })}
              >
                <BookOpen size={20} strokeWidth={1.75} />
              </button>

              <button
                type="button"
                className="rail-item-btn"
                title="DSA Practice Lab"
                aria-label="DSA Practice Lab"
                onClick={() => dispatch({ type: 'NAVIGATE_PAGE', payload: 'practice' })}
              >
                <Code2 size={20} strokeWidth={1.75} />
              </button>

              <button
                type="button"
                className="rail-item-btn"
                title="Proctored Exam & Tests"
                aria-label="Proctored Exam & Tests"
                onClick={() => dispatch({ type: 'NAVIGATE_PAGE', payload: 'exam' })}
              >
                <Timer size={20} strokeWidth={1.75} />
              </button>

              <button
                type="button"
                className="rail-item-btn"
                title="DSA & Memory Visualizer (⌘⇧V)"
                aria-label="DSA & Memory Visualizer"
                onClick={() => {
                  dispatch({ type: 'SET_TERMINAL_HIDDEN', payload: false });
                  dispatch({ type: 'SET_TERMINAL_TAB', payload: 'visualizer' });
                }}
              >
                <BrainCircuit size={20} strokeWidth={1.75} />
              </button>

              <button
                type="button"
                className="rail-item-btn"
                title="Database & SQL Explorer"
                aria-label="Database & SQL Explorer"
                onClick={() => {
                  dispatch({ type: 'NAVIGATE_PAGE', payload: 'sql' });
                  window.location.hash = '#/sql';
                }}
              >
                <Database size={20} strokeWidth={1.75} />
              </button>

              <button
                type="button"
                className="rail-item-btn"
                title="Test Case Suite & Stress Tester"
                aria-label="Testing"
                onClick={() => {
                  dispatch({ type: 'NAVIGATE_PAGE', payload: 'test-suite' });
                  window.location.hash = '#/test-suite';
                }}
              >
                <FlaskConical size={20} strokeWidth={1.75} />
              </button>

              <button
                type="button"
                className="rail-item-btn"
                title="Lucia AI Assistant (Chat & Code Explanations)"
                aria-label="Lucia AI"
                onClick={() => dispatch({ type: 'TOGGLE_SIDEBAR' })}
              >
                <Sparkles size={20} strokeWidth={1.75} />
              </button>

              <button
                type="button"
                className="rail-item-btn"
                title="Live Room Collaboration"
                aria-label="Live Room Collaboration"
                onClick={() => dispatch({ type: 'TOGGLE_COLLAB_MODAL' })}
              >
                <Users size={20} strokeWidth={1.75} />
              </button>

              <button
                type="button"
                className="rail-item-btn"
                title="About Full Code"
                aria-label="About Full Code"
                onClick={() => dispatch({ type: 'SET_WELCOME_MODAL', payload: true })}
              >
                <Info size={20} strokeWidth={1.75} />
              </button>
            </div>

            {/* Bottom Icon Group */}
            <div className="rail-bottom-group">
              <button
                type="button"
                className="rail-item-btn"
                title="Accounts & Profile"
                aria-label="Accounts"
                onClick={() => dispatch({ type: 'TOGGLE_AUTH_MODAL' })}
              >
                <CircleUser size={20} strokeWidth={1.75} />
              </button>

              <button
                type="button"
                className="rail-item-btn"
                title="Settings (⌘,)"
                aria-label="Settings"
                onClick={() => dispatch({ type: 'TOGGLE_SETTINGS' })}
              >
                <Settings size={20} strokeWidth={1.75} />
              </button>
            </div>
          </aside>

          {/* Draggable Horizontal Resizer with Reverse Sliding Option in Collapse */}
          <div
            className={`horizontal-resizer collapsed-rail-slider ${isHorizontalDragging ? 'dragging' : ''}`}
            onMouseDown={handleCollapsedSliderMouseDown}
            onTouchStart={handleCollapsedSliderTouchStart}
            onDoubleClick={handleCollapsedSliderDoubleClick}
            title="Drag right to slide open file explorer • Click reverse button to expand"
            role="separator"
            aria-orientation="vertical"
            aria-label="Reverse slide explorer open"
          >
            <div className="horizontal-resizer-handle" title="Drag to slide explorer width">
              <div className="resizer-dots-grip">
                <span />
                <span />
                <span />
              </div>
            </div>

            <button
              type="button"
              className="btn-quick-collapse-slider is-collapsed-reverse"
              onClick={handleReverseExpandClick}
              title="Expand File Explorer (Reverse Slide)"
              aria-label="Expand File Explorer"
            >
              <ChevronRight size={10} />
            </button>
          </div>
        </>
      )}

      {explorerOpen && (
        <>
          <div
            className="explorer-mobile-backdrop"
            onClick={() => dispatch({ type: 'TOGGLE_EXPLORER' })}
            title="Close File Explorer"
          />
          <div
            className="explorer-container"
            style={{ width: `${explorerWidth}px`, flex: 'none' }}
          >
            <FileExplorer />
          </div>

          <div
            className={`horizontal-resizer ${isHorizontalDragging ? 'dragging' : ''}`}
            onMouseDown={handleHorizontalMouseDown}
            onTouchStart={handleHorizontalTouchStart}
            onDoubleClick={handleExplorerResizerDoubleClick}
            title="Drag to resize file explorer • Double-click to toggle width"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize or collapse file explorer"
          >
            <div className="horizontal-resizer-handle" title="Drag to slide explorer width">
              <div className="resizer-dots-grip">
                <span />
                <span />
                <span />
              </div>
            </div>

            <button
              type="button"
              className="btn-quick-collapse-slider"
              onClick={(e) => {
                e.stopPropagation();
                dispatch({ type: 'SET_EXPLORER', payload: false });
              }}
              title="Collapse File Explorer"
              aria-label="Collapse File Explorer"
            >
              <ChevronLeft size={10} />
            </button>
          </div>
        </>
      )}

        {/* Main Editor & Output Split Panel */}
        <div
          className={`main-content ${state.config?.terminalPosition === 'right' && !state.splitViewOpen ? 'terminal-dock-right' : ''}`}
          ref={mainContentRef}
        >
          {state.splitViewOpen ? (
            <div className="editor-section" style={{ height: '100%', flex: '1 1 auto' }}>
              <SplitPaneContainer />
            </div>
          ) : (
            <>
              <div
                className="editor-section"
                style={
                  state.config?.terminalPosition === 'right'
                    ? {
                        width: effectiveTerminalHidden ? '100%' : `${effectiveSplitPercent}%`,
                        height: '100%',
                        flex: 'none',
                      }
                    : {
                        height: effectiveTerminalHidden ? '100%' : `${effectiveSplitPercent}%`,
                        width: '100%',
                        flex: 'none',
                      }
                }
              >
                <div className={`editor-preview-layout ${isWebPreviewResizing ? 'resizing' : ''}`} style={{ '--web-preview-width': `${webPreviewWidth}%` }}>
                  <div className="editor-preview-code"><CodeEditor /></div>
                  {isHtmlActive && state.webPreviewOpen && (
                    <>
                      <div
                        className="web-preview-resizer"
                        role="separator"
                        aria-label="Resize HTML preview"
                        aria-orientation="vertical"
                        aria-valuemin={25}
                        aria-valuemax={75}
                        aria-valuenow={Math.round(webPreviewWidth)}
                        tabIndex={0}
                        onPointerDown={(event) => {
                          event.preventDefault();
                          const bounds = event.currentTarget.parentElement.getBoundingClientRect();
                          webPreviewDrag.current = { x: event.clientX, width: webPreviewWidth, containerWidth: bounds.width };
                          setIsWebPreviewResizing(true);
                        }}
                        onKeyDown={(event) => {
                          if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
                          event.preventDefault();
                          setWebPreviewWidth((width) => {
                            const next = Math.max(25, Math.min(75, width + (event.key === 'ArrowLeft' ? 3 : -3)));
                            try { localStorage.setItem('fullcode_web_preview_width', String(next)); } catch {}
                            return next;
                          });
                        }}
                      />
                      <div className="editor-preview-side"><WebPreviewPanel onClose={() => dispatch({ type: 'SET_WEB_PREVIEW_OPEN', payload: false })} /></div>
                    </>
                  )}
                </div>
              </div>

              {!effectiveTerminalHidden && (
                <>
                  <div
                    className={`${state.config?.terminalPosition === 'right' ? 'horizontal-resizer' : 'split-resizer'} ${isVerticalDragging ? 'dragging' : ''}`}
                    onMouseDown={handleVerticalMouseDown}
                    onTouchStart={handleVerticalTouchStart}
                    title="Drag to resize editor and terminal"
                  >
                    <div className={state.config?.terminalPosition === 'right' ? 'horizontal-resizer-handle' : 'resizer-handle'} />
                  </div>

                  <div
                    className="output-section"
                    style={
                      state.config?.terminalPosition === 'right'
                        ? {
                            width: `${100 - effectiveSplitPercent}%`,
                            height: '100%',
                            flex: 'none',
                          }
                        : {
                            height: `${100 - effectiveSplitPercent}%`,
                            width: '100%',
                            flex: 'none',
                          }
                    }
                  >
                    <OutputPanel />
                  </div>
                </>
              )}
            </>
          )}
        </div>
        <ChatSidebar />

        {/* Right Adjustable Practice Sidebar */}
        {practiceOpen && (
          <>
            <div
              className={`horizontal-resizer practice-resizer ${isPracticeDragging ? 'dragging' : ''}`}
              onMouseDown={handlePracticeMouseDown}
              onTouchStart={handlePracticeTouchStart}
              title="Drag to resize practice panel"
            >
              <div className="horizontal-resizer-handle" />
            </div>

            <div
              className="practice-container"
              style={{ width: `${practiceWidth}px`, flex: 'none' }}
            >
              <PracticePanel />
            </div>
          </>
        )}
      </div>

      {createPortal(<CodingPet />, document.body)}
      <StatusBar />

      {/* Floating Toast Notification (Compact Right-Bottom Green Tick Circle) */}
      {toast && createPortal(
        <div
          className="toast-notification"
          title={typeof toast === 'string' ? toast : 'Success'}
          aria-label={typeof toast === 'string' ? toast : 'Success'}
        >
          <Check size={11} strokeWidth={3.5} className="toast-tick-icon" />
        </div>,
        document.body
      )}

      {/* Modals */}
      <SettingsModal />
      <ShareModal
        isOpen={state.shareModalOpen}
        onClose={() => dispatch({ type: 'SET_SHARE_MODAL', payload: false })}
      />
      <HistoryModal
        isOpen={state.historyModalOpen}
        onClose={() => dispatch({ type: 'SET_HISTORY_MODAL', payload: false })}
      />
      <SaveAsModal
        isOpen={state.saveAsModalOpen}
        targetFile={state.saveAsTargetFile}
        onClose={() => dispatch({ type: 'SET_SAVE_AS_MODAL', payload: { isOpen: false } })}
      />
      <AuthModal
        isOpen={state.authModalOpen}
        onClose={() => dispatch({ type: 'SET_AUTH_MODAL', payload: false })}
      />
      <LiveShareModal
        isOpen={state.collabModalOpen}
        onClose={() => dispatch({ type: 'SET_COLLAB_MODAL', payload: false })}
      />
      <IncomingChangesModal
        isOpen={state.incomingModalOpen}
        updateData={state.incomingUpdate}
        onAccept={handleAcceptIncomingChanges}
        onDecline={handleDeclineIncomingChanges}
      />
      <CookieConsentBanner />
      <LiveRoomChatDrawer />

      <WorkspacesModal
        isOpen={state.workspacesModalOpen}
        onClose={() => dispatch({ type: 'SET_WORKSPACES_MODAL', payload: false })}
      />
      <BranchSwitcherModal
        isOpen={state.branchModalOpen}
        onClose={() => dispatch({ type: 'SET_BRANCH_MODAL_OPEN', payload: false })}
        files={state.files}
        onFilesUpdated={(newFiles) => dispatch({ type: 'SET_FILES', payload: newFiles })}
        showToast={showToast}
      />
      <WelcomeLandingModal
        isOpen={state.welcomeModalOpen}
        onClose={() => dispatch({ type: 'SET_WELCOME_MODAL', payload: false })}
      />
      <TemplatesModal
        isOpen={state.templatesModalOpen}
        onClose={() => dispatch({ type: 'SET_TEMPLATES_MODAL', payload: false })}
      />
      <DsaVisualizerModal
        isOpen={dsaVisualizerOpen}
        onClose={() => setDsaVisualizerOpen(false)}
      />
      <CommandPaletteModal
        isOpen={commandPaletteOpen}
        initialMode={commandPaletteMode}
        onClose={() => setCommandPaletteOpen(false)}
        onRunCode={handleRunCode}
        onSaveFile={handleSaveActiveFile}
        onCloseTab={handleCloseTab}
        onCloseAllTabs={handleCloseAllTabs}
        onReopenTab={handleReopenClosedTab}
        onToggleTerminal={handleToggleTerminal}
        onToggleExplorer={() => dispatch({ type: 'TOGGLE_EXPLORER' })}
        onToggleSplit={() => dispatch({ type: 'TOGGLE_SPLIT_VIEW' })}
        onToggleFocus={() => dispatch({ type: 'TOGGLE_FOCUS_MODE' })}
        onFormatCode={() => window.dispatchEvent(new CustomEvent('fullcode-format-active-file'))}
        onGitPush={handleGitPush}
        onOpenSettings={() => dispatch({ type: 'TOGGLE_SETTINGS' })}
        onOpenVisualizer={() => setDsaVisualizerOpen(true)}
      />
    </div>
  );
}

function AppRouter() {
  const { state, dispatch } = useApp();
  if (state.currentPage === 'pets') return <PetsPage />;
  if (state.currentPage === 'settings') {
    return <SettingsPage />;
  }
  if (state.currentPage === 'notebook-setup') {
    return <NotebookSetupPage />;
  }
  if (state.currentPage === 'exam' || state.currentPage === 'exam-test') {
    return <>
      <ExamTestPage />
      <AuthModal stayOnPage isOpen={state.authModalOpen} onClose={() => dispatch({ type: 'SET_AUTH_MODAL', payload: false })} />
    </>;
  }
  if (state.currentPage === 'templates') {
    return <TemplatesPage />;
  }
  if (state.currentPage === 'practice') {
    return <PracticePage />;
  }
  if (state.currentPage === 'git' || state.currentPage === 'source-control') {
    return <GitPage />;
  }
  if (state.currentPage === 'sql') return <SqlWorkspacePage />;
  if (state.currentPage === 'test-suite') return <TestSuiteWorkspacePage />;
  return <AppContent />;
}

function App() {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}

export default App;
