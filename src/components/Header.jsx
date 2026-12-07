import LuciaLogo from './LuciaLogo';
import { useState, useRef, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import {
  Play,
  Settings,
  BookOpen,
  FolderKanban,
  AlignLeft,
  UserPlus,
  Radio,
  Palette,
  LayoutTemplate,
  GraduationCap,
  FileCheck2,
  BookOpenCheck,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Globe,
  Plus,
  Download,
  RotateCcw,
  Sparkles,
  Search,
  ExternalLink,
  Glasses,
  FlaskConical,
  Brain,
  Columns2,
  FileText,
  Bot,
  Eye,
} from 'lucide-react';
import LanguageIcon from './LanguageIcon';
import { isLocalEnvironment } from '../services/judge0Service';
import { processFileList } from '../services/importService';
import './Header.css';

export function GodNavLogo({ isMinimized = false, onClick }) {
  return (
    <div
      className={`god-navlogo ${isMinimized ? 'is-min' : ''}`}
      onClick={onClick}
      title="Full Code IDE — Return to Workspace"
    >
      <div className="god-logo-badge">
        <svg
          className="god-logo-svg"
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="godBoltGrad" x1="4" y1="2" x2="28" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#00f5ff" />
              <stop offset="45%" stopColor="#a855f7" />
              <stop offset="100%" stopColor="#ec4899" />
            </linearGradient>
            <linearGradient id="godBracketLeft" x1="2" y1="6" x2="10" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#6366f1" />
            </linearGradient>
            <linearGradient id="godBracketRight" x1="22" y1="6" x2="30" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#c084fc" />
              <stop offset="100%" stopColor="#f43f5e" />
            </linearGradient>
            <filter id="godGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="1.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* Left Code Bracket < */}
          <path
            d="M8.5 10L3.5 16L8.5 22"
            stroke="url(#godBracketLeft)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Center Electric Lightning Bolt ⚡ */}
          <path
            d="M18 3L10.5 16.5H16.5L14 29L22.5 14.5H16.5L18 3Z"
            fill="url(#godBoltGrad)"
            filter="url(#godGlow)"
          />

          {/* Right Code Bracket > */}
          <path
            d="M23.5 10L28.5 16L23.5 22"
            stroke="url(#godBracketRight)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="god-logo-pulse" />
      </div>

      <div className="god-logo-text-group">
        <span className="god-logo-title-full">Full</span>
        <span className="god-logo-title-code">Code</span>
      </div>
    </div>
  );
}

export default function Header() {
  const {
    state,
    collabRoomId,
    dispatch,
    handleRunCode,
    handleStopExecution,
    handleFormatCode,
    handleSaveActiveFile,
    handleDownloadWorkspace,
    handleUpdateConfig,
    handleToggleIncognitoMode,
    handleToggleSplitView,
    handleSetSplitPaneType,
    showToast,
  } = useApp();
  const { executionStatus, explorerOpen, activeUser, files, activeFileId, config } = state;

  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);

  const handleTriggerImportFile = () => {
    fileInputRef.current?.click();
  };

  const handleTriggerImportFolder = () => {
    folderInputRef.current?.click();
  };

  const handleFileInputChange = async (e) => {
    const rawFiles = e.target.files;
    if (!rawFiles || rawFiles.length === 0) return;
    try {
      const processed = await processFileList(rawFiles);
      if (!processed || processed.length === 0) {
        showToast('No readable code files found');
        return;
      }
      processed.forEach((f, idx) => {
        dispatch({
          type: 'ADD_FILE',
          payload: {
            name: f.path || f.name,
            content: f.content,
            shouldOpen: idx === 0,
          },
        });
      });
      showToast(`Imported ${processed.length} file(s) into workspace 📄`);
    } catch (err) {
      console.error(err);
      showToast('Error reading imported files');
    } finally {
      e.target.value = '';
    }
  };

  const handleFolderInputChange = async (e) => {
    const rawFiles = e.target.files;
    if (!rawFiles || rawFiles.length === 0) return;
    try {
      const processed = await processFileList(rawFiles);
      if (!processed || processed.length === 0) {
        showToast('No readable code files found in selected folder');
        return;
      }
      processed.forEach((f, idx) => {
        dispatch({
          type: 'ADD_FILE',
          payload: {
            name: f.path || f.name,
            content: f.content,
            shouldOpen: idx === 0,
          },
        });
      });
      showToast(`Imported folder with ${processed.length} file(s) 📁`);
    } catch (err) {
      console.error(err);
      showToast('Error reading folder contents');
    } finally {
      e.target.value = '';
    }
  };

  const isNativeApp = typeof window !== 'undefined' && Boolean(
    window.webkit?.messageHandlers?.nativeHost ||
    window.electronAPI?.isElectron ||
    window.__IS_DESKTOP_APP__
  );
  const isMacNative = isNativeApp && (
    (typeof navigator !== 'undefined' && /Mac|iPhone|iPod|iPad/.test(navigator.platform)) ||
    (typeof window !== 'undefined' && (Boolean(window.webkit?.messageHandlers?.nativeHost) || window.__IS_MACOS_NATIVE__))
  );
  const isLocalHost = isLocalEnvironment();

  const [activeMenu, setActiveMenu] = useState(null);
  const menuBarRef = useRef(null);

  const [engineMode, setEngineMode] = useState(() => {
    if (!isLocalHost) return 'cloud';
    const stored = localStorage.getItem('fullcode_engine_mode');
    return stored === 'cloud' ? 'cloud' : 'local';
  });

  useEffect(() => {
    const handleEngineChange = (e) => {
      if (e.detail?.mode) setEngineMode(e.detail.mode);
    };
    window.addEventListener('engine-mode-changed', handleEngineChange);
    return () => window.removeEventListener('engine-mode-changed', handleEngineChange);
  }, []);

  const toggleEngineMode = () => {
    const next = engineMode === 'local' ? 'cloud' : 'local';
    setEngineMode(next);
    localStorage.setItem('fullcode_engine_mode', next);
    window.dispatchEvent(new CustomEvent('engine-mode-changed', { detail: { mode: next } }));
    const osLabel = (typeof window !== 'undefined' && window.electronAPI?.platform === 'win32') ? 'Windows' : 'Native PC';
    showToast(
      next === 'local'
        ? `⚡️ Engine: Local ${osLabel} Compilers (Ultra-Fast 0.02s)`
        : '🌐 Engine: Cloud Sandbox (WebAssembly & Remote)'
    );
  };

  // Close menus when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target)) {
        setActiveMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Keyboard shortcut listener to close active menu on Escape
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && activeMenu) {
        setActiveMenu(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeMenu]);

  const handleMenuClick = (menuName) => {
    setActiveMenu((prev) => (prev === menuName ? null : menuName));
  };

  const handleMenuHover = (menuName) => {
    if (activeMenu) {
      setActiveMenu(menuName);
    }
  };

  const closeMenuAndRun = (action) => {
    setActiveMenu(null);
    if (typeof action === 'function') action();
  };

  const isRunning = executionStatus === 'compiling' || executionStatus === 'running';
  const hasSelection = Boolean(state.selectedCode && state.selectedCode.trim());
  const activeFile = files.find((f) => f.id === activeFileId) || files[0];

  const workspaceTitle = state.currentWorkspaceName || 'fullcode-project';

  const handleWindowClose = () => {
    if (window.webkit?.messageHandlers?.nativeHost) {
      window.webkit.messageHandlers.nativeHost.postMessage({ type: 'window_close' });
      return;
    }
    if (activeFile && files.length > 1) {
      dispatch({ type: 'CLOSE_FILE', payload: activeFile.id });
    }
  };

  const handleWindowMinimize = () => {
    if (window.webkit?.messageHandlers?.nativeHost) {
      window.webkit.messageHandlers.nativeHost.postMessage({ type: 'window_minimize' });
      return;
    }
    dispatch({ type: 'TOGGLE_NAVBAR_MINIMIZED' });
  };

  const handleWindowFullscreen = () => {
    if (window.webkit?.messageHandlers?.nativeHost) {
      window.webkit.messageHandlers.nativeHost.postMessage({ type: 'window_fullscreen' });
      return;
    }
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const macTrafficLights = (
    <div className="mac-traffic-lights" role="group" aria-label="Window controls">
      <button
        type="button"
        className="mac-traffic-btn mac-traffic-close"
        onClick={handleWindowClose}
        title="Close"
        aria-label="Close window"
      >
        <span className="mac-traffic-glyph">×</span>
      </button>
      <button
        type="button"
        className="mac-traffic-btn mac-traffic-minimize"
        onClick={handleWindowMinimize}
        title="Minimize"
        aria-label="Minimize window"
      >
        <span className="mac-traffic-glyph">−</span>
      </button>
      <button
        type="button"
        className="mac-traffic-btn mac-traffic-fullscreen"
        onClick={handleWindowFullscreen}
        title="Fullscreen"
        aria-label="Toggle fullscreen"
      >
        <span className="mac-traffic-glyph">⤢</span>
      </button>
      <span className="mac-traffic-divider" aria-hidden="true" />
    </div>
  );

  // Minimized Sleek Header Mode (28px height, maximum screen space for code)
  if (state.navbarMinimized) {
    return (
      <header className="header app-header header-minimized">
        <div className="header-min-left">
          {macTrafficLights}
          <GodNavLogo
            isMinimized={true}
            onClick={() => dispatch({ type: 'NAVIGATE_PAGE', payload: 'editor' })}
          />
          {activeFile && (
            <div className="min-active-file-badge" title={activeFile.name}>
              <LanguageIcon language={activeFile.language} filename={activeFile.name} size={12} />
              <span className="min-active-file-name">{activeFile.name}</span>
            </div>
          )}
        </div>

        <div className="header-min-center">
          <button
            className="btn-full-code-mode-min"
            onClick={() => dispatch({ type: 'TOGGLE_FOCUS_MODE' })}
            title="Full Page Code Mode (Alt+Z / F11)"
          >
            <Maximize2 size={12} />
            <span>Full Page Code</span>
          </button>
        </div>

        <div className="header-min-right">
          <button
            className={`btn-run-min ${isRunning ? 'running' : ''} ${hasSelection ? 'has-selection' : ''}`}
            onClick={handleRunCode}
            disabled={isRunning}
            title={hasSelection ? 'Run selection (Ctrl+Enter)' : 'Run code (Ctrl+Enter)'}
          >
            {isRunning ? (
              <div className="spinner-min" />
            ) : (
              <span className="material-symbols-outlined text-xs" style={{ fontVariationSettings: "'FILL' 1" }}>
                play_arrow
              </span>
            )}
            <span>{isRunning ? 'Running...' : 'Run'}</span>
          </button>

          <button
            className="btn-icon-min"
            onClick={() => dispatch({ type: 'NAVIGATE_PAGE', payload: 'settings' })}
            title="Settings & Hub"
          >
            <span className="material-symbols-outlined text-sm">settings</span>
          </button>

          <button
            className="btn-toggle-navbar-expand"
            onClick={() => dispatch({ type: 'TOGGLE_NAVBAR_MINIMIZED' })}
            title="Expand Full Navigation Bar (Alt+M)"
          >
            <ChevronDown size={13} />
            <span>Expand Navbar</span>
          </button>
        </div>
      </header>
    );
  }

  // Standard TopAppBar
  return (
    <header className="header app-header antigravity-top-bar" ref={menuBarRef}>
      {/* Left: Embedded Apple Traffic Lights + Brand Logo */}
      <div className="header-left">
        {macTrafficLights}
        <GodNavLogo onClick={() => dispatch({ type: 'NAVIGATE_PAGE', payload: 'editor' })} />

        {/* Website Top Menubar (File, Edit, View, Go, Run, More) — Hidden in Native macOS Desktop App */}
        {!isNativeApp && (
          <nav className="header-menubar" role="menubar">
          {/* File Menu */}
          <div className="menu-item-wrap">
            <button
              className={`menu-bar-btn ${activeMenu === 'File' ? 'active' : ''}`}
              onClick={() => handleMenuClick('File')}
              onMouseEnter={() => handleMenuHover('File')}
            >
              File
            </button>
            {activeMenu === 'File' && (
              <div className="menu-dropdown animate-fade-in">
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => window.dispatchEvent(new CustomEvent('editor-new-file')))}
                >
                  <span>New File</span>
                  <kbd>Ctrl+N</kbd>
                </button>
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => window.dispatchEvent(new CustomEvent('editor-new-folder')))}
                >
                  <span>New Folder</span>
                </button>
                <div className="dropdown-divider" />
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(handleTriggerImportFile)}
                >
                  <span>Import File...</span>
                  <kbd>Ctrl+O</kbd>
                </button>
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(handleTriggerImportFolder)}
                >
                  <span>Import Folder...</span>
                </button>
                <div className="dropdown-divider" />
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => handleSaveActiveFile())}
                >
                  <span>Save</span>
                  <kbd>Ctrl+S</kbd>
                </button>
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => dispatch({ type: 'SET_SAVE_AS_MODAL', payload: { isOpen: true, targetFile: activeFile } }))}
                >
                  <span>Save As...</span>
                  <kbd>Ctrl+Shift+S</kbd>
                </button>
                <div className="dropdown-divider" />
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => dispatch({ type: 'TOGGLE_WORKSPACES_MODAL' }))}
                >
                  <span>Workspaces Manager</span>
                  <kbd>Ctrl+Shift+W</kbd>
                </button>
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => handleDownloadWorkspace())}
                >
                  <span>Download Workspace ZIP</span>
                </button>
                <div className="dropdown-divider" />
                <button
                  className="dropdown-entry danger-entry"
                  onClick={() => closeMenuAndRun(() => {
                    if (window.confirm('Reset workspace cache and reload defaults?')) {
                      localStorage.clear();
                      window.location.reload();
                    }
                  })}
                >
                  <span>Reset Cache & Restart</span>
                </button>
              </div>
            )}
          </div>

          {/* Edit Menu */}
          <div className="menu-item-wrap">
            <button
              className={`menu-bar-btn ${activeMenu === 'Edit' ? 'active' : ''}`}
              onClick={() => handleMenuClick('Edit')}
              onMouseEnter={() => handleMenuHover('Edit')}
            >
              Edit
            </button>
            {activeMenu === 'Edit' && (
              <div className="menu-dropdown animate-fade-in">
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => handleFormatCode())}
                >
                  <span>Format Document</span>
                  <kbd>Shift+Alt+F</kbd>
                </button>
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => {
                    const active = files.find((f) => f.id === activeFileId);
                    if (active) {
                      dispatch({
                        type: 'ADD_FILE',
                        payload: {
                          name: `copy_${active.name}`,
                          content: active.content,
                          openTab: true,
                        },
                      });
                      showToast(`Created copy of ${active.name}`);
                    }
                  })}
                >
                  <span>Duplicate File</span>
                </button>
                <div className="dropdown-divider" />
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => {
                    dispatch({ type: 'CLEAR_OUTPUT' });
                    showToast('Cleared output and terminal logs');
                  })}
                >
                  <span>Clear Output & Terminal</span>
                  <kbd>Ctrl+L</kbd>
                </button>
              </div>
            )}
          </div>

          {/* View Menu */}
          <div className="menu-item-wrap">
            <button
              className={`menu-bar-btn ${activeMenu === 'View' ? 'active' : ''}`}
              onClick={() => handleMenuClick('View')}
              onMouseEnter={() => handleMenuHover('View')}
            >
              View
            </button>
            {activeMenu === 'View' && (
              <div className="menu-dropdown animate-fade-in">
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => {
                    window.dispatchEvent(new CustomEvent('fullcode-open-command-palette', { detail: { mode: 'commands' } }));
                  })}
                >
                  <span>Command Palette...</span>
                  <kbd>⌘⇧P</kbd>
                </button>
                <div className="dropdown-divider" />
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => dispatch({ type: 'TOGGLE_EXPLORER' }))}
                >
                  <span>Toggle File Explorer</span>
                  <kbd>Ctrl+B</kbd>
                </button>
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => {
                    dispatch({ type: 'SET_TERMINAL_HIDDEN', payload: !state.terminalHidden });
                  })}
                >
                  <span>Toggle Terminal / Output</span>
                  <kbd>Ctrl+`</kbd>
                </button>
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => dispatch({ type: 'TOGGLE_FOCUS_MODE' }))}
                >
                  <span>Full Page Code / Zen Mode</span>
                  <kbd>F11</kbd>
                </button>
                <button
                  className={`dropdown-entry ${state.splitViewOpen && state.splitPaneType !== 'pdf' ? 'active' : ''}`}
                  onClick={() => closeMenuAndRun(() => {
                    if (state.splitViewOpen && state.splitPaneType === 'file') {
                      handleToggleSplitView(false);
                    } else {
                      handleToggleSplitView(true);
                      handleSetSplitPaneType('file');
                    }
                  })}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Columns2 size={14} />
                    <span>Split View (2 Files / Terminals)</span>
                  </div>
                  <kbd>Alt+\</kbd>
                </button>
                <button
                  className={`dropdown-entry ${state.splitViewOpen && state.splitPaneType === 'pdf' ? 'active' : ''}`}
                  onClick={() => closeMenuAndRun(() => {
                    if (state.splitViewOpen && state.splitPaneType === 'pdf') {
                      handleToggleSplitView(false);
                    } else {
                      handleToggleSplitView(true);
                      handleSetSplitPaneType('pdf');
                    }
                  })}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <FileText size={14} />
                    <span>Open PDF in Split View</span>
                  </div>
                  <kbd>PDF</kbd>
                </button>
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => dispatch({ type: 'TOGGLE_NAVBAR_MINIMIZED' }))}
                >
                  <span>Minimize Navigation Bar</span>
                  <kbd>Alt+M</kbd>
                </button>
                <div className="dropdown-divider" />
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => {
                    window.location.hash = '#/settings?tab=themes';
                    dispatch({ type: 'NAVIGATE_PAGE', payload: 'settings' });
                  })}
                >
                  <span>Color Theme & Palette...</span>
                </button>
              </div>
            )}
          </div>

          {/* Go Menu */}
          <div className="menu-item-wrap">
            <button
              className={`menu-bar-btn ${activeMenu === 'Go' ? 'active' : ''}`}
              onClick={() => handleMenuClick('Go')}
              onMouseEnter={() => handleMenuHover('Go')}
            >
              Go
            </button>
            {activeMenu === 'Go' && (
              <div className="menu-dropdown animate-fade-in">
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => {
                    window.dispatchEvent(new CustomEvent('fullcode-open-command-palette', { detail: { mode: 'files' } }));
                  })}
                >
                  <span>Go to File...</span>
                  <kbd>⌘P</kbd>
                </button>
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => dispatch({ type: 'NAVIGATE_PAGE', payload: 'notebook-setup' }))}
                >
                  <span>Go to Subject Course Notebooks</span>
                </button>
              </div>
            )}
          </div>

          {/* Run Menu */}
          <div className="menu-item-wrap">
            <button
              className={`menu-bar-btn ${activeMenu === 'Run' ? 'active' : ''}`}
              onClick={() => handleMenuClick('Run')}
              onMouseEnter={() => handleMenuHover('Run')}
            >
              Run
            </button>
            {activeMenu === 'Run' && (
              <div className="menu-dropdown animate-fade-in">
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => handleRunCode())}
                >
                  <span>Run Document</span>
                  <kbd>Ctrl+Enter</kbd>
                </button>
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => {
                    dispatch({ type: 'SET_TERMINAL_HIDDEN', payload: false });
                    dispatch({ type: 'SET_TERMINAL_TAB', payload: 'visualizer' });
                  })}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Eye size={14} />
                    <span>Step-by-Step Visualizer</span>
                  </div>
                  <kbd>⌘⇧V</kbd>
                </button>
                <button
                  className="dropdown-entry"
                  onClick={() => closeMenuAndRun(() => toggleEngineMode())}
                >
                  <span>Switch Execution Engine</span>
                  <kbd>{engineMode === 'local' ? '⚡️ Local' : '🌐 Cloud'}</kbd>
                </button>
              </div>
            )}
          </div>

          {/* More Menu */}
          <div className="menu-item-wrap">
            <button
              className={`menu-bar-btn ${activeMenu === 'More' ? 'active' : ''}`}
              onClick={() => handleMenuClick('More')}
              onMouseEnter={() => handleMenuHover('More')}
            >
              More
            </button>
            {activeMenu === 'More' && (
              <div className="menu-dropdown more-menu-dropdown animate-fade-in">
                {/* Top: Live Room & About Full Code */}
                <button
                  className="dropdown-entry more-entry"
                  onClick={() => closeMenuAndRun(() => dispatch({ type: 'TOGGLE_COLLAB_MODAL' }))}
                >
                  <div className="more-entry-left">
                    <span className="material-symbols-outlined entry-icon text-green">groups</span>
                    <div>
                      <div className="more-entry-title">Live Room Collaboration</div>
                      <div className="more-entry-desc">Chat with teammates and share workspace updates</div>
                    </div>
                  </div>
                </button>
                <button
                  className="dropdown-entry more-entry"
                  onClick={() => closeMenuAndRun(() => dispatch({ type: 'SET_WELCOME_MODAL', payload: true }))}
                >
                  <div className="more-entry-left">
                    <span className="material-symbols-outlined entry-icon text-cyan" style={{ fontVariationSettings: "'FILL' 1" }}>
                      bolt
                    </span>
                    <div>
                      <div className="more-entry-title">About Full Code</div>
                      <div className="more-entry-desc">Version 2.4.0 Core • Universal Cloud Workspace & Engine</div>
                    </div>
                  </div>
                </button>

                <div className="dropdown-divider" />

                {/* Section: Academic & DSA Hub */}
                <div className="more-section-label">ACADEMIC & LEARNING SUITE</div>
                <button
                  className="dropdown-entry more-entry"
                  onClick={() => closeMenuAndRun(() => dispatch({ type: 'NAVIGATE_PAGE', payload: 'notebook-setup' }))}
                >
                  <div className="more-entry-left">
                    <span className="material-symbols-outlined entry-icon text-blue">menu_book</span>
                    <div>
                      <div className="more-entry-title">Subject Course Notebooks</div>
                      <div className="more-entry-desc">Interactive OpenJDK Java, Python & C++ syllabus workspaces</div>
                    </div>
                  </div>
                  <span className="more-entry-badge">Course</span>
                </button>
                <button
                  className="dropdown-entry more-entry"
                  onClick={() => closeMenuAndRun(() => dispatch({ type: 'NAVIGATE_PAGE', payload: 'practice' }))}
                >
                  <div className="more-entry-left">
                    <span className="material-symbols-outlined entry-icon text-yellow">code_blocks</span>
                    <div>
                      <div className="more-entry-title">DSA Practice Lab</div>
                      <div className="more-entry-desc">70+ curated coding challenges with automated test runners</div>
                    </div>
                  </div>
                </button>
                <button
                  className="dropdown-entry more-entry"
                  onClick={() => closeMenuAndRun(() => dispatch({ type: 'NAVIGATE_PAGE', payload: 'exam' }))}
                >
                  <div className="more-entry-left">
                    <span className="material-symbols-outlined entry-icon text-purple">timer</span>
                    <div>
                      <div className="more-entry-title">Proctored Exam & Tests</div>
                      <div className="more-entry-desc">Live timed examination suite with automated grading</div>
                    </div>
                  </div>
                </button>
                <button
                  className="dropdown-entry more-entry"
                  onClick={() => closeMenuAndRun(() => dispatch({ type: 'NAVIGATE_PAGE', payload: 'templates' }))}
                >
                  <div className="more-entry-left">
                    <span className="material-symbols-outlined entry-icon text-pink">data_object</span>
                    <div>
                      <div className="more-entry-title">Code Templates & Snippets</div>
                      <div className="more-entry-desc">Pre-built algorithms, data structures & boilerplate</div>
                    </div>
                  </div>
                </button>
                <button
                  className="dropdown-entry more-entry"
                  onClick={() => closeMenuAndRun(() => {
                    window.dispatchEvent(new CustomEvent('open-dsa-visualizer'));
                  })}
                >
                  <div className="more-entry-left">
                    <span className="material-symbols-outlined entry-icon text-cyan">psychology</span>
                    <div>
                      <div className="more-entry-title">DSA & Memory Visualizer</div>
                      <div className="more-entry-desc">Animated call stack, heap objects & recursion trees</div>
                    </div>
                  </div>
                </button>

                <div className="dropdown-divider" />

                {/* Dedicated workspaces */}
                <div className="more-section-label">WORKSPACES & TESTING</div>
                <button
                  className="dropdown-entry more-entry"
                  onClick={() => closeMenuAndRun(() => {
                    dispatch({ type: 'NAVIGATE_PAGE', payload: 'test-suite' });
                    window.location.hash = '#/test-suite';
                  })}
                >
                  <div className="more-entry-left">
                    <span className="material-symbols-outlined entry-icon text-pink">science</span>
                    <div>
                      <div className="more-entry-title">Test Case Suite & Stress Tester</div>
                      <div className="more-entry-desc">Run custom cases, compare output, and find edge cases</div>
                    </div>
                  </div>
                </button>
                <button
                  className="dropdown-entry more-entry"
                  onClick={() => closeMenuAndRun(() => {
                    dispatch({ type: 'NAVIGATE_PAGE', payload: 'sql' });
                    window.location.hash = '#/sql';
                  })}
                >
                  <div className="more-entry-left">
                    <span className="material-symbols-outlined entry-icon text-purple">database</span>
                    <div>
                      <div className="more-entry-title">Database & SQL Explorer</div>
                      <div className="more-entry-desc">In-browser SQLite relational database with visual tables</div>
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </nav>
        )}
      </div>

      {/* Right Controls: Workspace Symbol Button, Run, Settings, Profile */}
      <div className="header-right">
        {/* Workspace Symbol Button */}
        <button
          type="button"
          className="btn-icon-top btn-header-ai"
          onClick={() => dispatch({ type: 'SET_SIDEBAR', payload: !state.sidebarOpen })}
          title="Open Lucia AI chat"
          aria-label="Open Lucia AI chat"
        >
          <LuciaLogo size={25} />
          <span>{state.config?.aiAssistantName || 'Lucia'}</span>
        </button>
        <button
          type="button"
          className="btn-icon-top btn-header-workspace"
          onClick={() => dispatch({ type: 'TOGGLE_WORKSPACES_MODAL' })}
          title={`Saved Workspaces: ${workspaceTitle} (Click to switch or save workspaces)`}
        >
          <FolderKanban size={15} />
        </button>

        {/* Live Collab Indicator if active */}
        {collabRoomId && (
          <button
            className="btn-collab-active-pill"
            onClick={() => dispatch({ type: 'TOGGLE_COLLAB_MODAL' })}
            title={`Live Room ${collabRoomId}`}
          >
            <Radio size={12} className="live-spin-icon" />
            <span>{collabRoomId}</span>
          </button>
        )}

        {/* Prominent Run / Stop Controls */}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <button
            className={`btn-antigravity-run ${isRunning ? 'running' : ''} ${hasSelection ? 'has-selection' : ''}`}
            onClick={handleRunCode}
            disabled={isRunning}
            title={hasSelection ? 'Run Selected Code (Ctrl+Enter)' : 'Run Code (Ctrl+Enter)'}
          >
            {isRunning ? (
              <div className="spinner-run" />
            ) : (
              <span
                className="material-symbols-outlined"
                data-icon="play_arrow"
                style={{ fontVariationSettings: "'FILL' 1", fontSize: '16px' }}
              >
                play_arrow
              </span>
            )}
            <span>{isRunning ? 'Running...' : 'Run'}</span>
          </button>
          {isRunning && (
            <button
              type="button"
              onClick={handleStopExecution}
              title="Stop Running Process"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                borderRadius: '999px',
                border: '1px solid rgba(248, 81, 73, 0.6)',
                background: 'rgba(248, 81, 73, 0.22)',
                color: '#ffb4ab',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <span>■</span>
              <span>Stop</span>
            </button>
          )}
        </div>

        {/* Settings Button */}
        <button
          className="btn-icon-top"
          onClick={() => dispatch({ type: 'NAVIGATE_PAGE', payload: 'settings' })}
          title="Settings, Themes & Customization"
          data-icon="settings"
        >
          <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
            settings
          </span>
        </button>

        {/* User Account / Profile Button */}
        {activeUser ? (
          <div
            className="header-user-avatar"
            onClick={() => dispatch({ type: 'SET_WELCOME_MODAL', payload: true })}
            style={{ background: activeUser.avatarColor || 'var(--accent-cyan)' }}
            title={`Account: ${activeUser.username} (${activeUser.avatarInitials})`}
          >
            <span>{activeUser.avatarInitials}</span>
          </div>
        ) : (
          <button
            className="btn-icon-top"
            onClick={() => dispatch({ type: 'SET_WELCOME_MODAL', payload: true })}
            title="Account / Sign Up & Features"
            data-icon="account_circle"
          >
            <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
              account_circle
            </span>
          </button>
        )}

        {/* Minimize Navbar Button */}
        <button
          className="btn-icon-top btn-minimize-nav"
          onClick={() => dispatch({ type: 'TOGGLE_NAVBAR_MINIMIZED' })}
          title="Minimize Navigation Bar (Alt+M)"
        >
          <ChevronUp size={15} />
        </button>
      </div>

      {/* Hidden File and Folder Pickers */}
      <input
        type="file"
        ref={fileInputRef}
        multiple
        style={{ display: 'none' }}
        onChange={handleFileInputChange}
      />
      <input
        type="file"
        ref={folderInputRef}
        webkitdirectory=""
        directory=""
        multiple
        style={{ display: 'none' }}
        onChange={handleFolderInputChange}
      />
    </header>
  );
}
