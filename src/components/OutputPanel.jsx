import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../services/apiClient';
import {
  Terminal,
  Keyboard,
  BrainCircuit,
  Sparkles,
  TerminalSquare,
  Minus,
  ChevronDown,
  PanelBottom,
  PanelRight,
  FileCode,
  CheckCircle2,
  Activity,
  AlertCircle,
  Eye,
  Bug,
  Brain,
  Package,
  Radio,
} from 'lucide-react';
import ComplexityTab from './ComplexityTab';
import StepVisualizerTab from './StepVisualizerTab';
import DebuggerPanel from './DebuggerPanel';
import MistakeTrackerPanel from './MistakeTrackerPanel';
import PackageManagerPanel from './PackageManagerPanel';
import InteractiveRunnerPanel from './InteractiveRunnerPanel';
import LanguageIcon from './LanguageIcon';
import { getFriendlyLanguageName, getCompilationIdentifier } from '../services/languageDetector';
import { isLocalEnvironment } from '../services/judge0Service';
import './OutputPanel.css';

const TABS = [
  { id: 'output', label: 'Program Output', icon: Terminal },
  { id: 'interactive', label: 'Interactive Stdin', icon: Radio },
  { id: 'input', label: 'Custom Input (stdin)', icon: Keyboard },
  { id: 'terminal', label: 'Terminal / Shell', icon: TerminalSquare },
  { id: 'debugger', label: 'Debugger', icon: Bug },
  { id: 'visualizer', label: 'Step Visualizer', icon: Eye },
  { id: 'packages', label: 'Packages', icon: Package },
  { id: 'mistakes', label: 'Mistake Drills', icon: Brain },
  { id: 'problems', label: 'Problems & Errors', icon: AlertCircle },
  { id: 'complexity', label: 'Complexity Analyzer', icon: Activity },
  { id: 'explanation', label: 'AI Explanation', icon: BrainCircuit },
];

// ─── Virtual Terminal Engine ─────────────────────────────────────────────
function createTerminalEngine(getFiles, getFolders, addFile, addFolder, deleteFile, deleteFolder, renameFile, selectFile) {
  let cwd = '/';
  const history = [
    { type: 'welcome', text: '🖥️  Full Code Terminal — Type "help" for available commands' },
  ];

  // Resolve a path relative to cwd
  const resolvePath = (input) => {
    if (!input || input === '.') return cwd;
    if (input === '/') return '/';
    if (input === '..') {
      if (cwd === '/') return '/';
      const parts = cwd.split('/').filter(Boolean);
      parts.pop();
      return '/' + parts.join('/');
    }
    if (input.startsWith('/')) return input;
    // Relative path
    const base = cwd === '/' ? '' : cwd;
    return base + '/' + input;
  };

  // Convert internal file name to absolute virtual path
  const fileToPath = (fileName) => {
    if (fileName.includes('/')) return '/' + fileName;
    return '/' + fileName;
  };

  // Convert absolute virtual path to internal file name
  const pathToFile = (absPath) => {
    return absPath.startsWith('/') ? absPath.slice(1) : absPath;
  };

  const getDisplayCwd = () => {
    return cwd === '/' ? '~' : '~' + cwd;
  };

  const executeCommand = (input) => {
    const trimmed = input.trim();
    if (!trimmed) return;

    history.push({ type: 'cmd', text: trimmed, cwd: getDisplayCwd() });

    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const args = parts.slice(1);

    const files = getFiles();
    const folders = getFolders();

    switch (cmd) {
      case 'help': {
        const helpLines = [
          'Available commands:',
          '  ls [path]          — List files and folders',
          '  cd <path>          — Change directory (cd .., cd /, cd folder)',
          '  pwd                — Print current directory',
          '  mkdir <name>       — Create a new folder',
          '  touch <name>       — Create a new empty file',
          '  cat <file>         — Display file contents',
          '  echo <text>        — Print text to terminal',
          '  rm <file>          — Delete a file',
          '  mv <old> <new>     — Rename a file',
          '  cp <src> <dest>    — Copy a file',
          '  tree               — Show workspace tree structure',
          '  clear              — Clear terminal history',
          '  date               — Show current date and time',
          '  whoami             — Show user info',
          '  open <file>        — Open file in editor',
          '',
          'Tip: Paths are relative to current directory.',
        ];
        helpLines.forEach((line) => history.push({ type: 'info', text: line }));
        break;
      }

      case 'clear':
        history.length = 0;
        break;

      case 'pwd':
        history.push({ type: 'output', text: cwd });
        break;

      case 'whoami':
        history.push({ type: 'output', text: 'developer@fullcode' });
        break;

      case 'date':
        history.push({ type: 'output', text: new Date().toString() });
        break;

      case 'echo':
        history.push({ type: 'output', text: args.join(' ') });
        break;

      case 'cd': {
        if (args.length === 0 || args[0] === '~') {
          cwd = '/';
          break;
        }
        const target = resolvePath(args[0]);
        if (target === '/') {
          cwd = '/';
          break;
        }
        // Check if the target is a valid folder
        const targetFolder = pathToFile(target);
        const folderExists = folders.includes(targetFolder) ||
          files.some((f) => f.name.startsWith(targetFolder + '/'));
        if (folderExists) {
          cwd = target;
        } else {
          history.push({ type: 'error', text: `cd: no such directory: ${args[0]}` });
        }
        break;
      }

      case 'ls': {
        const targetDir = args.length > 0 ? resolvePath(args[0]) : cwd;
        const prefix = targetDir === '/' ? '' : pathToFile(targetDir) + '/';

        // Find folders at this level
        const childFolders = new Set();
        const childFiles = [];

        files.forEach((f) => {
          const fpath = f.name;
          if (prefix && !fpath.startsWith(prefix)) return;
          if (!prefix && fpath.includes('/')) {
            // Root level — show top-level folders
            childFolders.add(fpath.split('/')[0]);
            return;
          }
          if (!prefix && !fpath.includes('/')) {
            childFiles.push(fpath);
            return;
          }
          // Inside prefix
          const relative = fpath.slice(prefix.length);
          if (relative.includes('/')) {
            childFolders.add(relative.split('/')[0]);
          } else {
            childFiles.push(relative);
          }
        });

        // Also include explicitly created folders
        folders.forEach((f) => {
          if (prefix) {
            if (f.startsWith(prefix)) {
              const relative = f.slice(prefix.length);
              if (!relative.includes('/')) childFolders.add(relative);
            }
          } else {
            if (!f.includes('/')) childFolders.add(f);
          }
        });

        if (childFolders.size === 0 && childFiles.length === 0) {
          history.push({ type: 'info', text: '(empty directory)' });
        } else {
          // Folders first
          Array.from(childFolders).sort().forEach((d) => {
            history.push({ type: 'dir-item', text: d, isDir: true });
          });
          childFiles.sort().forEach((f) => {
            history.push({ type: 'dir-item', text: f, isDir: false });
          });
        }
        break;
      }

      case 'mkdir': {
        if (args.length === 0) {
          history.push({ type: 'error', text: 'mkdir: missing operand' });
          break;
        }
        const folderName = cwd === '/'
          ? args[0]
          : pathToFile(cwd) + '/' + args[0];
        // Only top-level folders supported in the workspace
        const topLevel = folderName.split('/')[0];
        addFolder(topLevel);
        history.push({ type: 'info', text: `Created folder: ${args[0]}/` });
        break;
      }

      case 'touch': {
        if (args.length === 0) {
          history.push({ type: 'error', text: 'touch: missing operand' });
          break;
        }
        const fileName = cwd === '/'
          ? args[0]
          : pathToFile(cwd) + '/' + args[0];
        addFile(fileName, '');
        history.push({ type: 'info', text: `Created file: ${args[0]}` });
        break;
      }

      case 'cat': {
        if (args.length === 0) {
          history.push({ type: 'error', text: 'cat: missing operand' });
          break;
        }
        const lookupName = cwd === '/'
          ? args[0]
          : pathToFile(cwd) + '/' + args[0];
        const file = files.find((f) => f.name === lookupName || f.name === args[0]);
        if (file) {
          if (file.content) {
            file.content.split('\n').forEach((line) => {
              history.push({ type: 'output', text: line });
            });
          } else {
            history.push({ type: 'info', text: '(empty file)' });
          }
        } else {
          history.push({ type: 'error', text: `cat: ${args[0]}: No such file` });
        }
        break;
      }

      case 'open': {
        if (args.length === 0) {
          history.push({ type: 'error', text: 'open: missing operand' });
          break;
        }
        const openName = cwd === '/'
          ? args[0]
          : pathToFile(cwd) + '/' + args[0];
        const openFile = files.find((f) => f.name === openName || f.name === args[0]);
        if (openFile) {
          selectFile(openFile.id);
          history.push({ type: 'info', text: `Opened ${args[0]} in editor` });
        } else {
          history.push({ type: 'error', text: `open: ${args[0]}: No such file` });
        }
        break;
      }

      case 'rm': {
        if (args.length === 0) {
          history.push({ type: 'error', text: 'rm: missing operand' });
          break;
        }
        const rmName = cwd === '/'
          ? args[0]
          : pathToFile(cwd) + '/' + args[0];

        // Check for -r / -rf flag for folders
        if (args[0] === '-r' || args[0] === '-rf') {
          const folderTarget = args[1];
          if (!folderTarget) {
            history.push({ type: 'error', text: 'rm: missing folder name' });
            break;
          }
          const fullFolder = cwd === '/' ? folderTarget : pathToFile(cwd) + '/' + folderTarget;
          if (folders.includes(fullFolder) || folders.includes(folderTarget)) {
            deleteFolder(fullFolder.split('/')[0]);
            history.push({ type: 'info', text: `Removed folder: ${folderTarget}/` });
          } else {
            history.push({ type: 'error', text: `rm: ${folderTarget}: No such directory` });
          }
          break;
        }

        const rmFile = files.find((f) => f.name === rmName || f.name === args[0]);
        if (rmFile) {
          deleteFile(rmFile.id);
          history.push({ type: 'info', text: `Removed: ${args[0]}` });
        } else {
          history.push({ type: 'error', text: `rm: ${args[0]}: No such file` });
        }
        break;
      }

      case 'mv': {
        if (args.length < 2) {
          history.push({ type: 'error', text: 'mv: missing operand (usage: mv <old> <new>)' });
          break;
        }
        const mvOld = cwd === '/' ? args[0] : pathToFile(cwd) + '/' + args[0];
        const mvNew = cwd === '/' ? args[1] : pathToFile(cwd) + '/' + args[1];
        const mvFile = files.find((f) => f.name === mvOld || f.name === args[0]);
        if (mvFile) {
          renameFile(mvFile.id, mvNew);
          history.push({ type: 'info', text: `Renamed ${args[0]} → ${args[1]}` });
        } else {
          history.push({ type: 'error', text: `mv: ${args[0]}: No such file` });
        }
        break;
      }

      case 'cp': {
        if (args.length < 2) {
          history.push({ type: 'error', text: 'cp: missing operand (usage: cp <src> <dest>)' });
          break;
        }
        const cpSrc = cwd === '/' ? args[0] : pathToFile(cwd) + '/' + args[0];
        const srcFile = files.find((f) => f.name === cpSrc || f.name === args[0]);
        if (srcFile) {
          const destName = cwd === '/' ? args[1] : pathToFile(cwd) + '/' + args[1];
          addFile(destName, srcFile.content);
          history.push({ type: 'info', text: `Copied ${args[0]} → ${args[1]}` });
        } else {
          history.push({ type: 'error', text: `cp: ${args[0]}: No such file` });
        }
        break;
      }

      case 'tree': {
        history.push({ type: 'output', text: '.' });
        const allFolderNames = [...new Set([
          ...folders,
          ...files.filter((f) => f.name.includes('/')).map((f) => f.name.split('/')[0]),
        ])].sort();

        allFolderNames.forEach((folder, fi) => {
          const isLastFolder = fi === allFolderNames.length - 1 && files.filter((f) => !f.name.includes('/')).length === 0;
          const fPrefix = isLastFolder ? '└── ' : '├── ';
          history.push({ type: 'dir-item', text: fPrefix + '📁 ' + folder + '/', isDir: true });

          const folderFiles = files.filter((f) => f.name.startsWith(folder + '/'));
          folderFiles.forEach((f, i) => {
            const short = f.name.slice(folder.length + 1);
            const childPrefix = isLastFolder ? '    ' : '│   ';
            const connector = i === folderFiles.length - 1 ? '└── ' : '├── ';
            history.push({ type: 'dir-item', text: childPrefix + connector + short, isDir: false });
          });
        });

        // Root files
        const rootFiles = files.filter((f) => !f.name.includes('/'));
        rootFiles.forEach((f, i) => {
          const connector = i === rootFiles.length - 1 ? '└── ' : '├── ';
          history.push({ type: 'dir-item', text: connector + f.name, isDir: false });
        });

        const totalFiles = files.length;
        const totalDirs = allFolderNames.length;
        history.push({ type: 'info', text: `\n${totalDirs} directories, ${totalFiles} files` });
        break;
      }

      default:
        history.push({ type: 'error', text: `command not found: ${cmd}` });
        history.push({ type: 'info', text: 'Type "help" for available commands' });
    }

    return [...history];
  };

  return {
    history,
    getDisplayCwd,
    executeCommand,
  };
}

// ─── Terminal Tab Component (Hybrid: Real Local Shell & Virtual Workspace) ─────
function TerminalTab() {
  const {
    state,
    handleAddFile,
    handleAddFolder,
    handleCloseFile,
    handleDeleteFolder,
    handleRenameFile,
    handleSelectFile,
    showToast,
  } = useApp();

  const { files, folders } = state;

  const [terminalMode, setTerminalMode] = useState(() => {
    return isLocalEnvironment() && localStorage.getItem('fullcode_terminal_mode') === 'local' ? 'local' : 'virtual';
  });
  const [isLocalAvailable, setIsLocalAvailable] = useState(false);
  const [localCwd, setLocalCwd] = useState('');
  const [localUser, setLocalUser] = useState('developer');
  const [isExecutingCmd, setIsExecutingCmd] = useState(false);

  const [terminalHistory, setTerminalHistory] = useState([
    {
      type: 'welcome',
      text: isLocalEnvironment()
        ? '🖥️  FullCode Terminal — Real Local macOS zsh & Polyglot Environment'
        : '🖥️  FullCode Terminal — Web Workspace Shell & Command Runner',
    },
  ]);
  const [cmdInput, setCmdInput] = useState('');
  const [cmdHistoryIdx, setCmdHistoryIdx] = useState(-1);
  const [cmdHistoryList, setCmdHistoryList] = useState([]);

  const historyEndRef = useRef(null);
  const inputRef = useRef(null);
  const engineRef = useRef(null);

  // Check local terminal backend availability on mount (only in local environments)
  useEffect(() => {
    if (!isLocalEnvironment()) {
      setIsLocalAvailable(false);
      setTerminalMode('virtual');
      return;
    }

    apiFetch('/api/terminal/info')
      .then((r) => r.json())
      .then((data) => {
        if (data.isLocal) {
          setIsLocalAvailable(true);
          setLocalCwd(data.defaultCwd || '');
          setLocalUser(data.username || 'developer');
          if (localStorage.getItem('fullcode_terminal_mode') === 'local') {
            setTerminalMode('local');
          }
        } else {
          setIsLocalAvailable(false);
          setTerminalMode('virtual');
        }
      })
      .catch(() => {
        setIsLocalAvailable(false);
        setTerminalMode('virtual');
      });
  }, []);

  // Listen for clear terminal custom event from native app menu
  useEffect(() => {
    const handleClearEvent = () => {
      setTerminalHistory([]);
      if (engineRef.current) engineRef.current.history.length = 0;
    };
    window.addEventListener('clear-terminal-history', handleClearEvent);
    return () => window.removeEventListener('clear-terminal-history', handleClearEvent);
  }, []);

  // Initialize virtual engine fallback
  if (!engineRef.current) {
    engineRef.current = createTerminalEngine(
      () => files,
      () => folders,
      handleAddFile,
      handleAddFolder,
      handleCloseFile,
      handleDeleteFolder,
      handleRenameFile,
      handleSelectFile,
    );
  }

  // Keep engine refs up to date with latest files/folders
  useEffect(() => {
    if (engineRef.current) {
      engineRef.current = createTerminalEngine(
        () => files,
        () => folders,
        handleAddFile,
        handleAddFolder,
        handleCloseFile,
        handleDeleteFolder,
        handleRenameFile,
        handleSelectFile,
      );
    }
  }, [files, folders, handleAddFile, handleAddFolder, handleCloseFile, handleDeleteFolder, handleRenameFile, handleSelectFile]);

  // Auto scroll
  useEffect(() => {
    historyEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [terminalHistory]);

  // Focus input
  useEffect(() => {
    inputRef.current?.focus();
  }, [terminalMode]);

  const switchMode = (mode) => {
    setTerminalMode(mode);
    localStorage.setItem('fullcode_terminal_mode', mode);
    showToast(mode === 'local' ? '⚡️ Switched to Real macOS Shell (zsh)' : '🌐 Switched to Web Workspace Shell');
  };

  const handleOpenNativeTerminal = () => {
    if (window.webkit?.messageHandlers?.nativeHost) {
      window.webkit.messageHandlers.nativeHost.postMessage({ type: 'open_terminal' });
    } else {
      showToast('Open macOS Terminal is active inside the FullCode macOS App 🖥️');
    }
  };

  const handleClear = () => {
    setTerminalHistory([]);
    if (engineRef.current) {
      engineRef.current.history.length = 0;
    }
  };

  const formatDisplayPath = (fullPath) => {
    if (!fullPath) return '~';
    const parts = fullPath.split('/').filter(Boolean);
    if (parts.length <= 2) return fullPath;
    return '~/' + parts.slice(-2).join('/');
  };

  const handleSubmit = useCallback(async () => {
    const trimmed = cmdInput.trim();
    if (!trimmed) return;

    setCmdHistoryList((prev) => [...prev, trimmed]);
    setCmdHistoryIdx(-1);
    setCmdInput('');

    // Clear command
    if (trimmed === 'clear') {
      handleClear();
      return;
    }

    // 1. Real Local Terminal Mode
    if (terminalMode === 'local' && isLocalAvailable) {
      const activeDisplayCwd = formatDisplayPath(localCwd);
      setTerminalHistory((prev) => [
        ...prev,
        { type: 'cmd', text: trimmed, cwd: activeDisplayCwd, user: localUser },
      ]);

      setIsExecutingCmd(true);
      const startTime = performance.now();

      try {
        const response = await apiFetch('/api/terminal/exec', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ command: trimmed, cwd: localCwd }),
        });

        const data = await response.json();
        if (data.cwd) {
          setLocalCwd(data.cwd);
        }

        const elapsed = data.time || ((performance.now() - startTime) / 1000).toFixed(3);
        const newItems = [];

        if (data.stdout) {
          newItems.push({ type: 'output', text: data.stdout, time: elapsed });
        }
        if (data.stderr) {
          newItems.push({ type: 'error', text: data.stderr, time: elapsed });
        }
        if (!data.stdout && !data.stderr && data.exitCode !== 0) {
          newItems.push({ type: 'error', text: `Process exited with code ${data.exitCode}`, time: elapsed });
        }

        setTerminalHistory((prev) => [...prev, ...newItems]);
      } catch (err) {
        setTerminalHistory((prev) => [
          ...prev,
          { type: 'error', text: `Failed to execute: ${err.message}` },
        ]);
      } finally {
        setIsExecutingCmd(false);
      }
      return;
    }

    // 2. Virtual Workspace Terminal Mode
    const engine = engineRef.current;
    const newHistory = engine.executeCommand(trimmed);
    setTerminalHistory([...newHistory]);
  }, [cmdInput, terminalMode, isLocalAvailable, localCwd, localUser]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (cmdHistoryList.length > 0) {
        const newIdx = cmdHistoryIdx === -1
          ? cmdHistoryList.length - 1
          : Math.max(0, cmdHistoryIdx - 1);
        setCmdHistoryIdx(newIdx);
        setCmdInput(cmdHistoryList[newIdx]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (cmdHistoryIdx >= 0) {
        const newIdx = cmdHistoryIdx + 1;
        if (newIdx >= cmdHistoryList.length) {
          setCmdHistoryIdx(-1);
          setCmdInput('');
        } else {
          setCmdHistoryIdx(newIdx);
          setCmdInput(cmdHistoryList[newIdx]);
        }
      }
    } else if (e.key === 'l' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleClear();
    }
  };

  const displayPromptCwd = terminalMode === 'local' && isLocalAvailable
    ? formatDisplayPath(localCwd)
    : (engineRef.current?.getDisplayCwd() || '~');

  return (
    <div className="terminal-section" onClick={() => inputRef.current?.focus()}>
      {/* Terminal Mode Switcher & Tool Header */}
      <div className="terminal-controls-header">
        <div className="terminal-mode-switcher">
          {isLocalAvailable ? (
            <>
              <button
                className={`terminal-mode-btn ${terminalMode === 'local' ? 'active' : ''}`}
                onClick={(e) => { e.stopPropagation(); switchMode('local'); }}
                title="Real local macOS shell running native compilers & processes (zsh)"
              >
                <span>⚡️ Local zsh</span>
              </button>
              <button
                className={`terminal-mode-btn ${terminalMode === 'virtual' ? 'active' : ''}`}
                onClick={(e) => { e.stopPropagation(); switchMode('virtual'); }}
                title="In-browser virtual workspace file manager (works everywhere)"
              >
                <span>🌐 Workspace Shell</span>
              </button>
            </>
          ) : (
            <span className="terminal-mode-label" style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
              🌐 Web Terminal
            </span>
          )}
        </div>

        <div className="terminal-header-actions">
          {window.webkit?.messageHandlers?.nativeHost && (
            <button
              className="terminal-action-btn"
              onClick={(e) => { e.stopPropagation(); handleOpenNativeTerminal(); }}
              title="Launch external macOS Terminal.app at workspace directory (⌥⌘T)"
            >
              💻 <span>Open macOS Terminal</span>
            </button>
          )}

          <button
            className="terminal-action-btn"
            onClick={(e) => { e.stopPropagation(); handleClear(); }}
            title="Clear terminal history (Ctrl+L)"
          >
            🧹 <span>Clear</span>
          </button>
        </div>
      </div>

      <div className="terminal-history">
        {terminalHistory.map((entry, idx) => {
          if (entry.type === 'welcome') {
            return (
              <div key={idx} className="terminal-line welcome">
                {entry.text}
              </div>
            );
          }
          if (entry.type === 'cmd') {
            return (
              <div key={idx} className="terminal-line cmd">
                <span className="terminal-prompt">
                  {entry.user ? `${entry.user}@antigravity:` : 'antigravity@core:'}{entry.cwd || '~'} $
                </span>
                {entry.text}
              </div>
            );
          }
          if (entry.type === 'dir-item') {
            return (
              <div key={idx} className="terminal-line dir-item">
                {entry.isDir ? (
                  <><span className="dir-icon">📁</span>{entry.text}</>
                ) : (
                  <><span className="file-icon-term">📄</span>{entry.text}</>
                )}
              </div>
            );
          }
          return (
            <div key={idx} className={`terminal-line ${entry.type}`}>
              {entry.text}
              {entry.time && <span className="terminal-time-tag">({entry.time}s)</span>}
            </div>
          );
        })}
        {isExecutingCmd && (
          <div className="terminal-line info">
            <span className="spinner-min" style={{ display: 'inline-block', marginRight: '6px' }} />
            <span>Executing command...</span>
          </div>
        )}
        <div ref={historyEndRef} />
      </div>

      <div className="terminal-input-line">
        <span className="terminal-input-cwd">
          {terminalMode === 'local' && isLocalAvailable ? `${localUser}@antigravity:${displayPromptCwd}` : `antigravity@core:${displayPromptCwd}`}
        </span>
        <span className="terminal-input-prompt">$</span>
        <input
          ref={inputRef}
          type="text"
          className="terminal-cmd-input"
          value={cmdInput}
          onChange={(e) => setCmdInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={terminalMode === 'local' ? "Run any macOS command (e.g. python3, node, ls -la, git status)..." : "Type a command (help, ls, cat, touch)..."}
          spellCheck={false}
          autoComplete="off"
          disabled={isExecutingCmd}
        />
        <button className="terminal-clear-btn" onClick={handleClear} title="Clear terminal (Ctrl+L)">
          clear
        </button>
      </div>
    </div>
  );
}

// ─── Main OutputPanel ────────────────────────────────────────────────────
export default function OutputPanel({
  isSplitTerminal = false,
  overrideFile = null,
  overrideState = null,
  terminalTitle = '',
  onToggleHide = null,
} = {}) {
  const {
    state,
    dispatch,
    handleGenerateInput,
    handleGenerateInputs,
    handleExplainCode,
    handleToggleTerminal,
    handleUpdateConfig,
    handleSelectFile,
  } = useApp();

  const handleHide = onToggleHide || handleToggleTerminal;

  const activeTab = state.activeTerminalTab === 'web' ? 'output' : (state.activeTerminalTab || 'output');
  const setActiveTab = (tabId) => dispatch({ type: 'SET_TERMINAL_TAB', payload: tabId });
  const generateInputFn = handleGenerateInput || handleGenerateInputs;

  const handleAutoGenerateInputAndRun = async () => {
    setActiveTab('output');
    if (generateInputFn) {
      await generateInputFn();
    }
  };

  const handleTriggerExplanation = async (mode = null) => {
    setActiveTab('explanation');
    if (handleExplainCode) {
      await handleExplainCode(mode);
    }
  };

  const effectiveState = isSplitTerminal && overrideState ? overrideState : state;

  const {
    inputDescription,
    aiExplanation,
    sqlData,
    plots,
    htmlOutput,
    detectedLanguage,
    files,
    activeFileId,
  } = state;

  const output = effectiveState.output ?? state.output;
  const stderr = effectiveState.stderr ?? state.stderr;
  const compileOutput = effectiveState.compileOutput ?? state.compileOutput;
  const executionStatus = effectiveState.executionStatus ?? state.executionStatus;
  const executionTime = effectiveState.executionTime ?? state.executionTime;
  const executionMemory = effectiveState.executionMemory ?? state.executionMemory;
  const executionMemoryMeasured = isSplitTerminal ? false : state.executionMemoryMeasured;
  const stdin = effectiveState.stdin ?? state.stdin;

  const activeFile = isSplitTerminal && overrideFile ? overrideFile : (files.find((f) => f.id === activeFileId) || files[0]);
  const isNotebook = Boolean(
    activeFile?.name?.endsWith('.ipynb') ||
    detectedLanguage?.monacoLanguage === 'ipynb' ||
    detectedLanguage?.id === 710
  );
  const hasError = stderr || compileOutput;
  const isRunning = executionStatus === 'compiling' || executionStatus === 'running';

  const fileCompilationInfo = useMemo(() => {
    return getCompilationIdentifier(activeFile?.language || detectedLanguage?.monacoLanguage, activeFile?.name);
  }, [activeFile?.language, activeFile?.name, detectedLanguage?.monacoLanguage]);

  const activeCompilerInfo = state.compilerInfo || fileCompilationInfo;
  const activeCompilerCommand = useMemo(() => {
    const raw = (isSplitTerminal && overrideState?.compilerCommand) || state.compilerCommand || activeCompilerInfo?.command;
    if (typeof raw === 'function') {
      const fileName = activeFile?.name || 'Main.java';
      const className = fileName.replace(/\.[^.]+$/, '');
      try {
        return raw(fileName, className);
      } catch {
        return activeCompilerInfo?.compilerName || 'javac Main.java';
      }
    }
    if (typeof raw === 'string') return raw;
    return activeCompilerInfo?.compilerName || 'javac Main.java';
  }, [isSplitTerminal, overrideState?.compilerCommand, state.compilerCommand, activeCompilerInfo, activeFile?.name]);

  // SQL tools live in SQL Studio; keep normal program output behavior here.
  useEffect(() => {
    if (detectedLanguage?.id === 82 && activeTab === 'input') {
      setActiveTab('output');
    }
  }, [detectedLanguage, activeTab]);

  return (
    <div className={`output-panel ${isSplitTerminal ? 'is-split-terminal' : ''}`}>
      {/* Tab Bar */}
      <div className="output-tabs">
        <div className="tab-list">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const hasNotification =
              (tab.id === 'explanation' && aiExplanation) ||
              (tab.id === 'output' && (output || hasError)) ||
              (tab.id === 'database' && detectedLanguage?.id === 82);
            return (
              <button
                key={tab.id}
                className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id === 'explanation' && (!aiExplanation || aiExplanation.includes('❌'))) {
                    handleExplainCode(hasError ? 'error' : 'code');
                  }
                }}
                title={tab.label}
                data-tooltip={tab.label}
                aria-label={tab.label}
              >
                <Icon size={14} />
                {tab.id === 'problems' && hasError && (
                  <span className="tab-problems-badge" />
                )}
                {hasNotification && tab.id !== 'problems' && <span className="tab-dot" />}
              </button>
            );
          })}
        </div>

        {/* Terminal Options / Status Area */}
        <div className="terminal-options-area">
          {/* Active File Name with Status Dot */}
          <div className="terminal-navbar-filename" title={`Active file: ${activeFile?.name || 'File'}`}>
            <span
              className={`in-use-dot ${isSplitTerminal ? 'split-terminal-dot' : ''}`}
              title={isSplitTerminal ? 'Terminal 2 Active' : 'Terminal Active'}
            />
            <strong className="unified-filename">{activeFile?.name || 'File'}</strong>
          </div>

          {/* Status indicator & Controls */}
          <div className="execution-status">
            {isRunning && (
              <div className="status-running">
                <div className="spinner" />
                <span className="status-text">
                  {executionStatus === 'compiling' ? 'Compiling...' : 'Running...'}
                </span>
              </div>
            )}
            {executionStatus === 'success' && (
              <div className="status-success">
                <span className="status-dot green" />
                <span className="status-text">Done</span>
                {executionTime && <span className="status-time">{executionTime}s</span>}
                {executionMemoryMeasured && executionMemory > 0 && (
                  <span className="status-memory">
                    {(executionMemory / 1024).toFixed(1)}MB
                  </span>
                )}
              </div>
            )}
            {executionStatus === 'error' && (
              <div className="status-error">
                <span className="status-dot red" />
                <span className="status-text">Error</span>
              </div>
            )}

            {/* Maximize / Restore Terminal Button — removed */}

            {!isSplitTerminal && (
              <button
                type="button"
                className="btn-terminal-dock-toggle"
                onClick={() => handleUpdateConfig({ terminalPosition: state.config?.terminalPosition === 'right' ? 'bottom' : 'right' })}
                title={`Move terminal to the ${state.config?.terminalPosition === 'right' ? 'bottom' : 'right'}`}
                aria-label={`Move terminal to the ${state.config?.terminalPosition === 'right' ? 'bottom' : 'right'}`}
              >
                {state.config?.terminalPosition === 'right' ? <PanelBottom size={14} /> : <PanelRight size={14} />}
              </button>
            )}

            {/* Hide / Collapse Terminal Button */}
            <button
              className="btn-hide-terminal"
              onClick={handleHide}
              title="Collapse / Hide Terminal (Ctrl+`)"
              data-tooltip="Hide Terminal"
              aria-label="Hide Terminal"
            >
              <ChevronDown size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Tab Content */}
      <div className="output-content">
        {/* Problems Tab */}
        {activeTab === 'problems' && (
          <div className="problems-tab-container animate-fade-in">
            {hasError ? (
              <div className="problem-alert-box">
                <div className="problem-alert-header">
                  <span className="material-symbols-outlined text-xs text-error">error</span>
                  <span className="problem-alert-type">{compileOutput ? 'Compilation Error' : 'Runtime Error'}</span>
                </div>
                <pre className="problem-alert-details">{compileOutput || stderr}</pre>
              </div>
            ) : (
              <div className="no-problems-state">
                <span className="material-symbols-outlined text-base text-tertiary">check_circle</span>
                <span>No problems have been detected in the current workspace.</span>
              </div>
            )}
          </div>
        )}

        {/* Output Tab */}
        {activeTab === 'output' && (
          <div className="output-view">
            {isRunning ? (
              <div className="output-placeholder running">
                <div className="loading-animation">
                  <div className="loading-bar" />
                  <div className="loading-bar" />
                  <div className="loading-bar" />
                </div>
                <span>
                  {executionStatus === 'compiling'
                    ? '⚙️ Compiling your code...'
                    : '🚀 Executing...'}
                </span>
              </div>
            ) : output || hasError || (plots && plots.length > 0) || htmlOutput ? (
              <div className="output-results-wrapper">
                {/* If SQL table data returned, show visual table grid */}
                {sqlData && sqlData.rows && sqlData.rows.length > 0 && (
                  <div className="sql-table-preview animate-slide-up">
                    <div className="sql-table-header">
                      <span>📊 Result Set ({sqlData.rowCount} rows in {sqlData.executionTimeMs}ms)</span>
                    </div>
                    <div className="sql-table-scroll">
                      <table className="db-data-table">
                        <thead>
                          <tr>
                            {sqlData.columns.map((col) => (
                              <th key={col}>{col}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {sqlData.rows.map((row, idx) => (
                            <tr key={idx}>
                              {sqlData.columns.map((col) => (
                                <td key={col}>
                                  {row[col] === null ? (
                                    <span className="cell-null">NULL</span>
                                  ) : (
                                    String(row[col])
                                  )}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <pre className={`output-text ${hasError ? 'error' : 'success'}`}>
                  {hasError && output && output !== '(Program finished with no output)' && (
                    <div className="partial-stdout-before-error">{output}</div>
                  )}
                  {hasError && (
                    <div className="error-output">
                      {((stderr || compileOutput).includes('Exception') ||
                        (stderr || compileOutput).includes('Traceback') ||
                        (stderr || compileOutput).includes('Error:')) && (
                        <div className="exception-header-badge">
                          ⚠️ Runtime Exception / Stacktrace
                        </div>
                      )}
                      {compileOutput || stderr}
                      <div style={{ marginTop: '12px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {((stderr || compileOutput).includes('expects input') ||
                          (stderr || compileOutput).includes('NoSuchElementException') ||
                          (stderr || compileOutput).includes('EOFError')) && (
                          <button
                            className="btn-auto-input"
                            onClick={handleAutoGenerateInputAndRun}
                            style={{ display: 'inline-flex', padding: '6px 14px', fontSize: '13px' }}
                          >
                            <Sparkles size={14} />
                            <span>Auto-Generate Input & Run</span>
                          </button>
                        )}
                        <button
                          className="btn-auto-input"
                          onClick={() => handleTriggerExplanation('error')}
                          style={{ display: 'inline-flex', padding: '6px 14px', fontSize: '13px' }}
                        >
                          <BrainCircuit size={14} />
                          <span>Explain Error with AI</span>
                        </button>
                      </div>
                    </div>
                  )}
                  {!hasError && output && (
                    <div className="success-output">
                      <div>{output}</div>
                      <div style={{ marginTop: '14px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          className="btn-auto-input"
                          onClick={() => handleTriggerExplanation('code')}
                          style={{ display: 'inline-flex', padding: '6px 14px', fontSize: '13px' }}
                        >
                          <BrainCircuit size={14} />
                          <span>Explain Code with AI</span>
                        </button>
                        <button
                          className="btn-auto-input"
                          onClick={handleAutoGenerateInputAndRun}
                          style={{ display: 'inline-flex', padding: '6px 14px', fontSize: '13px' }}
                        >
                          <Sparkles size={14} />
                          <span>Generate New Input & Run</span>
                        </button>
                      </div>
                    </div>
                  )}
                </pre>

                {/* Render Matplotlib Figures / Visualizations */}
                {plots && plots.length > 0 && (
                  <div className="output-plots-gallery animate-fade-in" style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--color-primary, #38bdf8)' }}>
                      <span>📈 Visual Output ({plots.length} {plots.length === 1 ? 'figure' : 'figures'})</span>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                      {plots.map((plotSrc, idx) => (
                        <div key={idx} style={{ background: '#090d16', padding: '10px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)' }}>
                          <img src={plotSrc} alt={`Plot ${idx + 1}`} style={{ maxWidth: '100%', maxHeight: '420px', borderRadius: '6px', display: 'block' }} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Render Interactive Folium Map or HTML Visualization */}
                {htmlOutput && (
                  <div className="output-html-preview animate-fade-in" style={{ marginTop: '14px', borderRadius: '8px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)' }}>
                    <div style={{ padding: '8px 12px', background: '#1e293b', fontSize: '12px', fontWeight: '600', color: '#38bdf8' }}>
                      🗺️ Interactive Map / HTML Preview
                    </div>
                    <iframe
                      srcDoc={htmlOutput}
                      title="Map Visualization"
                      style={{ width: '100%', height: '360px', border: 'none', background: '#ffffff' }}
                      sandbox="allow-scripts"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="output-placeholder">
                <Terminal size={40} strokeWidth={1} />
                <span>Click <strong>Run</strong> to see output here</span>
                <span className="placeholder-hint">or press Ctrl+Enter</span>
              </div>
            )}
          </div>
        )}
        {/* Test Suite & Stress Tester Tab */}

        {/* Visualizer Tab */}
        {activeTab === 'visualizer' && <StepVisualizerTab />}

        {/* Interactive Debugger Tab */}
        {activeTab === 'debugger' && <DebuggerPanel />}

        {/* Live Interactive Stdin Runner Tab */}
        {activeTab === 'interactive' && <InteractiveRunnerPanel />}

        {/* Package & Dependency Manager Tab */}
        {activeTab === 'packages' && <PackageManagerPanel />}

        {/* Spaced-Repetition Mistake Tracker Tab */}
        {activeTab === 'mistakes' && <MistakeTrackerPanel />}

        {/* Complexity Tab */}
        {activeTab === 'complexity' && <ComplexityTab />}

        {/* Terminal Tab */}
        {activeTab === 'terminal' && <TerminalTab />}

        {/* Web Sandbox Live Preview Tab */}


        {/* Input Tab */}
        {activeTab === 'input' && (
          <div className="input-view">
            <div className="input-header">
              <span className="input-label">Standard Input (stdin)</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <label
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', color: 'var(--text-secondary)', cursor: 'pointer' }}
                  title="When OFF, running code that reads stdin opens the Live Interactive Stdin Terminal instead of auto-generating fake input"
                >
                  <input
                    type="checkbox"
                    checked={state.config?.autoGenerateInput !== false}
                    onChange={(e) => {
                      const nextVal = e.target.checked;
                      dispatch({ type: 'UPDATE_CONFIG', payload: { autoGenerateInput: nextVal } });
                      try {
                        const raw = JSON.parse(localStorage.getItem('codeforge_config') || '{}');
                        localStorage.setItem('codeforge_config', JSON.stringify({ ...raw, autoGenerateInput: nextVal }));
                      } catch {}
                    }}
                  />
                  <span>Auto-Generate Input</span>
                </label>
                <button
                  className="btn-auto-input"
                  onClick={handleAutoGenerateInputAndRun}
                  title="Generate smart inputs and run code live"
                >
                  <Sparkles size={14} />
                  <span>Auto-Generate Input & Run</span>
                </button>
              </div>
            </div>
            <textarea
              className="stdin-textarea"
              value={stdin}
              onChange={(e) =>
                dispatch({ type: 'SET_STDIN', payload: e.target.value })
              }
              placeholder={"Enter input values here...\nEach line is a separate input."}
              spellCheck={false}
            />
            {inputDescription && (
              <div className="input-description md-content animate-slide-up">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {inputDescription}
                </ReactMarkdown>
              </div>
            )}
          </div>
        )}

        {/* AI Explanation Tab */}
        {activeTab === 'explanation' && (
          <div className="explanation-view">
            <div className="explanation-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <BrainCircuit size={18} style={{ color: 'var(--accent-cyan)' }} />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-primary)' }}>AI Code & Error Explanation</span>
                    <span className="terminal-file-tag-pill">{activeFile?.name}</span>
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Logic breakdown • Time/Space complexity • Diagnostics</span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {hasError && (
                  <button
                    className="btn-auto-input"
                    onClick={() => handleExplainCode('error')}
                    style={{ background: 'rgba(239, 68, 68, 0.15)', borderColor: 'rgba(239, 68, 68, 0.4)', color: '#fca5a5' }}
                    title="Explain compiler or runtime error"
                  >
                    <Sparkles size={14} />
                    <span>Explain Error</span>
                  </button>
                )}
                <button
                  className="btn-auto-input"
                  onClick={() => handleExplainCode('code')}
                  title="Explain code logic, complexity, and variables"
                >
                  <Sparkles size={14} />
                  <span>{aiExplanation && !aiExplanation.includes('⏳') ? 'Re-Analyze Code' : 'Explain My Code'}</span>
                </button>
              </div>
            </div>

            {aiExplanation && aiExplanation.includes('⏳') ? (
              <div className="output-placeholder running animate-slide-up" style={{ padding: '36px 16px' }}>
                <div className="loading-animation">
                  <div className="loading-bar" />
                  <div className="loading-bar" />
                  <div className="loading-bar" />
                </div>
                <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--accent-cyan)' }}>
                  🧠 AI Tutor is analyzing {activeFile?.name}...
                </span>
                <span className="placeholder-hint">
                  Parsing control flow, loop invariants, complexity bounds, and data structures
                </span>
              </div>
            ) : aiExplanation ? (
              <div className="md-content animate-slide-up">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {aiExplanation}
                </ReactMarkdown>
              </div>
            ) : (
              <div className="output-placeholder">
                <BrainCircuit size={44} strokeWidth={1.2} />
                <span>AI will explain your code and errors in plain English</span>
                <span className="placeholder-hint">
                  Click below to get a step-by-step logic, complexity, and error analysis for <strong>{activeFile?.name}</strong>
                </span>
                <button
                  className="btn-auto-input"
                  onClick={() => handleExplainCode('code')}
                  style={{ marginTop: '14px', padding: '10px 20px', fontSize: '14px' }}
                >
                  <Sparkles size={16} />
                  <span>Explain My Code with AI</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
