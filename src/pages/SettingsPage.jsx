import { useState, useRef, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import {
  ArrowLeft,
  Archive,
  Download,
  Upload,
  Share2,
  Volume2,
  VolumeX,
  Zap,
  Award,
  Palette,
  Code2,
  Bot,
  Shield,
  Trash2,
  Check,
  Copy,
  HardDrive,
  Sparkles,
  Eye,
  Paintbrush,
  RotateCcw,
  History as HistoryIcon,
  Clock,
  CheckCircle2,
  GitCompare,
  Search,
  FileCode,
  FolderInput,
  FolderUp,
  FileUp,
  ArrowRight,
  Folder,
  FolderPlus,
  Lock,
  Unlock,
  KeyRound,
  ShieldCheck,
  GraduationCap,
  FolderGit2,
  EyeOff,
  ExternalLink,
  AlertCircle,
  Glasses,
  Ghost,
  BookOpen,
  Send,
  BrainCircuit,
  History,
  MessageSquarePlus,
  Database,
} from 'lucide-react';
import { apiFetch } from '../services/apiClient';
import MemoryLearningLab from '../components/MemoryLearningLab';
import MarkdownWithCopy from '../components/MarkdownWithCopy';
import LuciaChatHistoryPanel from '../components/LuciaChatHistoryPanel';
import {
  getGitHubConfig,
  saveGitHubConfig,
  testGitHubRepo,
} from '../services/githubRemoteService';
import {
  getSecurityLocks,
  lockFile,
  removeFileLock,
  lockFolder,
  removeFolderLock,
  lockNotebook,
  removeNotebookLock,
} from '../services/securityService';
import { getSavedNotebooks } from '../services/notebooksService';
import { getSavedWorkspaces } from '../services/workspaceService';
import { applyCustomPalette, clearCustomPaletteOverrides } from '../services/themeService';
import { getHistorySnapshots, deleteSnapshot, clearAllHistory } from '../services/historyService';
import {
  getStorageEstimate,
  requestPersistentStorage,
  downloadBackupFile,
  hasPersistedDataInLocalStorage,
} from '../services/storageService';
import { generateShareUrl } from '../services/shareService';
import { getWorkspaceScaleValue } from '../services/configService';
import {
  processFileList,
  processDataTransferItems,
  unpackZipFile,
} from '../services/importService';
import { convertJavaFilesToNotebook } from '../services/languageDetector';
import { testGeminiConnection } from '../services/aiService';
import { toPlainText } from '../services/aiService';
import './SettingsPage.css';


const SETTINGS_SEARCH_ITEMS = [
  { tab: 'editor', title: 'Workspace UI Scale', detail: 'Small, medium, or zoomed explorer and terminal', keywords: 'ui size density panel zoom explorer terminal' },
  { tab: 'editor', title: 'Terminal Position', detail: 'Dock the terminal at the bottom or right', keywords: 'layout dock position panel' },
  { tab: 'editor', title: 'Suggestions While Typing', detail: 'Code completion in the editor', keywords: 'autocomplete completion suggestions' },
  { tab: 'editor', title: 'Font Size & Family', detail: 'Editor typography and tab size', keywords: 'text font code editor' },
  { tab: 'editor', title: 'Minimap & Word Wrap', detail: 'Editor display options', keywords: 'overview wrap lines' },
  { tab: 'themes', title: 'Themes & Colors', detail: 'Choose a theme or custom colors', keywords: 'appearance palette background accent' },
  { tab: 'ai', title: 'AI & Diagnostics', detail: 'Gemini key and compiler AI actions', keywords: 'provider gemini api key lucia lint errors explanation' },
  { tab: 'ai-chat', title: 'Customize AI', detail: 'Name, conversation mode, and custom instructions for all AI tools', keywords: 'customize assistant name personality prompt general code' },
  { tab: 'security', title: 'Security & Storage', detail: 'File locks, cookies, and storage', keywords: 'privacy password quota backup' },
  { tab: 'git', title: 'Git & GitHub', detail: 'Repository connection and sync', keywords: 'source control remote branch' },
  { tab: 'database', title: 'Database & JDBC', detail: 'Connect local MySQL & install Java JDBC drivers', keywords: 'mysql sqlite postgres jdbc sql database driver jar connect' },
  { tab: 'import', title: 'Import Files & Folders', detail: 'Bring files and projects into the workspace', keywords: 'upload zip folder' },
  { tab: 'zip', title: 'Export & ZIP Archive', detail: 'Download or share the workspace', keywords: 'download archive project backup' },
  { tab: 'history', title: 'Version History', detail: 'Browse snapshots and restore changes', keywords: 'snapshot diff rollback restore' },
  { tab: 'learning', title: 'Memory & DSA Lab', detail: 'Learning tools and visualizers', keywords: 'stack heap queue pointers algorithm' },
  { tab: 'incognito', title: 'Incognito Mode', detail: 'Temporary workspace privacy settings', keywords: 'ephemeral vanish private' },
];


const QUICK_PALETTES = [
  { name: 'Neon Matrix', bg: '#05130b', primary: '#00ff88', secondary: '#00e5ff', icon: '🟢' },
  { name: 'Sunset Synth', bg: '#180828', primary: '#ff007f', secondary: '#f59e0b', icon: '🌅' },
  { name: 'Electric Violet', bg: '#0f0728', primary: '#a855f7', secondary: '#06b6d4', icon: '⚡' },
  { name: 'Deep Abyss', bg: '#060b19', primary: '#38bdf8', secondary: '#818cf8', icon: '🌌' },
  { name: 'Emerald Code', bg: '#0a1913', primary: '#10b981', secondary: '#34d399', icon: '🍃' },
  { name: 'Blood Moon', bg: '#1a0808', primary: '#ef4444', secondary: '#f97316', icon: '🩸' },
  { name: 'Cyber Rose', bg: '#1a0818', primary: '#f43f5e', secondary: '#ec4899', icon: '🌸' },
  { name: 'Amber Gold', bg: '#140f05', primary: '#f59e0b', secondary: '#fbbf24', icon: '👑' },
];

const THEMES = [
  {
    id: 'liquid-glass',
    name: 'Apple Liquid Glass',
    icon: '🫧',
    description: 'Apple-style rounded floating glass sidebars with live-shifting aurora colors',
    bgPreview: 'linear-gradient(135deg, #0b162c 0%, #1d1438 100%)',
    accentPreview: '#38bdf8',
    secondaryPreview: '#c084fc',
    badge: 'Liquid UI',
    isSpecialLiquid: true,
  },
  {
    id: 'antigravity-google',
    name: 'Antigravity (Google Official)',
    icon: '🪐',
    description: 'Google Antigravity obsidian Material 3 with Google electric blue & emerald accents',
    bgPreview: '#0b1326',
    accentPreview: '#adc6ff',
    secondaryPreview: '#4cd7f6',
    badge: 'Official',
  },
  {
    id: 'custom',
    name: 'Custom 3-Color Engine',
    icon: '🎨',
    description: 'Dynamic user-defined 3-color palette',
    badge: '3-Color',
    isCustom: true,
  },
  {
    id: 'dark',
    name: 'Full Code Dark',
    icon: '🌌',
    description: 'Obsidian dark with cyan & purple glow',
    bgPreview: '#0d1117',
    accentPreview: '#00d4ff',
    secondaryPreview: '#b480ff',
  },
  {
    id: 'baby-pink',
    name: 'Baby Pink (Light)',
    icon: '🌸',
    description: 'Cute sakura pastel with rose accents',
    bgPreview: '#fff0f5',
    accentPreview: '#ec4899',
    secondaryPreview: '#f472b6',
    badge: 'Light',
  },
  {
    id: 'baby-pink-dark',
    name: 'Baby Pink (Dark)',
    icon: '🌺',
    description: 'Deep obsidian rose with glowing neon pink',
    bgPreview: '#12070f',
    accentPreview: '#f472b6',
    secondaryPreview: '#e879f9',
    badge: 'Popular',
  },
  {
    id: 'cyberpunk',
    name: 'Cyberpunk Neon',
    icon: '⚡',
    description: 'Deep violet with electric neon cyan',
    bgPreview: '#0a0518',
    accentPreview: '#00f0ff',
    secondaryPreview: '#ff007f',
  },
  {
    id: 'monokai',
    name: 'Monokai Pro',
    icon: '🎨',
    description: 'Warm charcoal with vivid syntax colors',
    bgPreview: '#272822',
    accentPreview: '#a6e22e',
    secondaryPreview: '#f92672',
  },
  {
    id: 'light',
    name: 'Clean Light',
    icon: '☀️',
    description: 'Crisp modern white & slate styling',
    bgPreview: '#ffffff',
    accentPreview: '#0284c7',
    secondaryPreview: '#7c3aed',
  },
  {
    id: 'nord',
    name: 'Nord Frost',
    icon: '❄️',
    description: 'Arctic blue & ice frost palette',
    bgPreview: '#2e3440',
    accentPreview: '#88c0d0',
    secondaryPreview: '#b48ead',
  },
];

export default function SettingsPage() {
  const {
    state,
    dispatch,
    handleDownloadWorkspace,
    handleImportZip,
    handleUpdateConfig,
    handleSendMessage,
    handleCodeChange,
    handleAddFile,
    handleImportFiles,
    handleToggleIncognitoMode,
    handleVanishIncognitoData,
    handleRestoreSavedWorkspace,
    showToast,
  } = useApp();

  const { config, files, folders, incognitoMode } = state;
  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash || '';
      if (hash.includes('tab=learning') || hash.includes('tab=dsa')) return 'learning';
      if (hash.includes('tab=incognito')) return 'incognito';
      if (hash.includes('tab=import')) return 'import';
      if (hash.includes('tab=history')) return 'history';
      if (hash.includes('tab=zip')) return 'zip';
      if (hash.includes('tab=editor')) return 'editor';
      if (hash.includes('tab=ai')) return 'ai';
      if (hash.includes('tab=security')) return 'security';
      if (hash.includes('tab=git') || hash.includes('tab=source-control')) return 'git';
      if (hash.includes('tab=themes')) return 'themes';
    }
    return 'themes'; // Default to themes & custom color palette
  });
  const [settingsSearch, setSettingsSearch] = useState('');
  const [apiKeyVisible, setApiKeyVisible] = useState(false);
  const [geminiConnectionStatus, setGeminiConnectionStatus] = useState('');
  const [compilerChatDraft, setCompilerChatDraft] = useState('');
  const [aiHistoryOpen, setAiHistoryOpen] = useState(false);
  const compilerChatEndRef = useRef(null);
  const [localConfig, setLocalConfig] = useState(config);
  const [storageInfo, setStorageInfo] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const matchingSettings = useMemo(() => {
    const query = settingsSearch.trim().toLowerCase();
    if (!query) return [];
    return SETTINGS_SEARCH_ITEMS.filter((item) =>
      `${item.title} ${item.detail} ${item.keywords}`.toLowerCase().includes(query)
    );
  }, [settingsSearch]);
  useEffect(() => {
    if (activeTab === 'ai-chat') compilerChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeTab, state.chatMessages, state.chatTyping]);

  // Git & GitHub Remote State
  const [gitConfig, setGitConfig] = useState(() => getGitHubConfig());
  const [gitTokenVisible, setGitTokenVisible] = useState(false);
  const [gitTesting, setGitTesting] = useState(false);
  const [gitStatus, setGitStatus] = useState(null);
  const [gitSaved, setGitSaved] = useState(false);

  // Local Database & JDBC State
  const [localDbForm, setLocalDbForm] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('fullcode_local_db_config') || 'null');
      if (saved) return saved;
    } catch {}
    return { host: '127.0.0.1', port: '3306', user: 'root', password: '', database: 'hr' };
  });
  const [localDbStatus, setLocalDbStatus] = useState({ message: '', jars: [], busy: false });

  useEffect(() => {
    if (activeTab !== 'database') return;
    apiFetch('/api/db/jdbc-status')
      .then((r) => r.json())
      .then((d) => { if (d.success) setLocalDbStatus((p) => ({ ...p, jars: d.jars || [] })); })
      .catch(() => {});
  }, [activeTab]);

  const handleConnectLocalDbSettings = async (e) => {
    e.preventDefault();
    try { localStorage.setItem('fullcode_local_db_config', JSON.stringify(localDbForm)); } catch {}
    setLocalDbStatus((p) => ({ ...p, busy: true, message: 'Testing connection to local MySQL…' }));
    try {
      const res = await apiFetch('/api/db/connect-external', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'mysql', ...localDbForm }),
      });
      const data = await res.json();
      if (data.success) {
        try { localStorage.setItem('fullcode_sql_dialect', 'mysql'); } catch {}
      }
      setLocalDbStatus((p) => ({
        ...p,
        busy: false,
        message: data.success ? `✅ Connected! JDBC URL: ${data.jdbcUrl}` : `❌ ${data.error || 'Connection failed'}`,
      }));
    } catch (err) {
      setLocalDbStatus((p) => ({ ...p, busy: false, message: `❌ ${err.message}` }));
    }
  };

  const handleInstallJdbcFromSettings = async (driver) => {
    setLocalDbStatus((p) => ({ ...p, busy: true, message: `Downloading ${driver} JDBC driver JAR…` }));
    try {
      const res = await apiFetch('/api/db/install-jdbc-driver', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driver }),
      });
      const data = await res.json();
      if (data.success) {
        const listRes = await apiFetch('/api/db/jdbc-status').then((r) => r.json()).catch(() => ({}));
        setLocalDbStatus((p) => ({
          ...p,
          busy: false,
          jars: listRes.jars || p.jars,
          message: `✅ Installed ${data.filename} into Java classpath!`,
        }));
      } else {
        setLocalDbStatus((p) => ({ ...p, busy: false, message: `❌ ${data.error}` }));
      }
    } catch (err) {
      setLocalDbStatus((p) => ({ ...p, busy: false, message: `❌ ${err.message}` }));
    }
  };

  const handleSaveGit = () => {
    saveGitHubConfig(gitConfig);
    setGitSaved(true);
    setTimeout(() => setGitSaved(false), 2500);
  };

  const handleTestGit = async () => {
    setGitTesting(true);
    setGitStatus(null);
    try {
      const res = await testGitHubRepo(gitConfig);
      setGitStatus({
        ok: true,
        msg: `Connected successfully as ${res.user ? res.user.login : 'authorized user'} (${res.isEmpty ? 'Empty repository ready' : 'Existing repository'})`,
      });
    } catch (err) {
      setGitStatus({ ok: false, msg: err.message });
    } finally {
      setGitTesting(false);
    }
  };

  // Version History State
  const [snapshots, setSnapshots] = useState([]);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState(null);
  const [historySearch, setHistorySearch] = useState('');
  const [historyFilterFile, setHistoryFilterFile] = useState('all');
  const [historyViewMode, setHistoryViewMode] = useState('preview'); // 'preview' | 'diff'

  const refreshSnapshots = () => {
    const list = getHistorySnapshots();
    setSnapshots(list);
    if (list.length > 0 && !selectedSnapshotId) {
      setSelectedSnapshotId(list[0].id);
    }
  };

  useEffect(() => {
    refreshSnapshots();
  }, []);
  

  const filteredSnapshots = useMemo(() => {
    return snapshots.filter((s) => {
      const matchesSearch = s.fileName.toLowerCase().includes(historySearch.toLowerCase().trim());
      if (historyFilterFile !== 'all') {
        return matchesSearch && s.fileName === historyFilterFile;
      }
      return matchesSearch;
    });
  }, [snapshots, historySearch, historyFilterFile]);

  const selectedSnapshot = snapshots.find((s) => s.id === selectedSnapshotId) || filteredSnapshots[0];
  const targetCurrentFile = files.find((f) => f.name === selectedSnapshot?.fileName);

  const diffLines = useMemo(() => {
    if (!selectedSnapshot || !targetCurrentFile) return [];
    const snapLines = (selectedSnapshot.content || '').split('\n');
    const currLines = (targetCurrentFile.content || '').split('\n');
    const maxLines = Math.max(snapLines.length, currLines.length);
    const result = [];
    for (let i = 0; i < maxLines; i++) {
      const snapLine = snapLines[i];
      const currLine = currLines[i];
      if (snapLine === currLine) {
        result.push({ type: 'same', text: snapLine ?? '', lineNum: i + 1 });
      } else if (snapLine !== undefined && currLine !== undefined) {
        result.push({ type: 'modified-old', text: snapLine, lineNum: i + 1 });
        result.push({ type: 'modified-new', text: currLine, lineNum: i + 1 });
      } else if (snapLine !== undefined) {
        result.push({ type: 'removed', text: snapLine, lineNum: i + 1 });
      } else if (currLine !== undefined) {
        result.push({ type: 'added', text: currLine, lineNum: i + 1 });
      }
    }
    return result;
  }, [selectedSnapshot, targetCurrentFile]);

  const handleRestoreSnapshot = (snapshot) => {
    if (!snapshot) return;
    const target = files.find((f) => f.name === snapshot.fileName);
    if (target) {
      handleCodeChange(snapshot.content, target.id);
      showToast(`Restored ${snapshot.fileName} to version (${new Date(snapshot.timestamp).toLocaleTimeString()}) ⏳`);
    } else {
      handleAddFile(snapshot.fileName, snapshot.content);
      showToast(`Re-created and restored ${snapshot.fileName} from history! ⏳`);
    }
  };

  const handleDeleteSnapshot = (e, id) => {
    e.stopPropagation();
    const updated = deleteSnapshot(id);
    setSnapshots(updated);
    if (selectedSnapshotId === id) {
      setSelectedSnapshotId(updated[0]?.id || null);
    }
    showToast('Snapshot removed from local history');
  };

  const handleClearAllHistory = () => {
    if (window.confirm('Clear all version history snapshots? This cannot be undone.')) {
      clearAllHistory();
      setSnapshots([]);
      setSelectedSnapshotId(null);
      showToast('All local version history cleared');
    }
  };

  // Custom 3-Color Theme Engine State
  const [customBg, setCustomBg] = useState(config?.customPalette?.bg || '#0f172a');
  const [customPrimary, setCustomPrimary] = useState(config?.customPalette?.primary || '#00d4ff');
  const [customSecondary, setCustomSecondary] = useState(config?.customPalette?.secondary || '#8b5cf6');

  const zipInputRef = useRef(null);

  // Import Files & Folders State
  const [stagedFiles, setStagedFiles] = useState([]);
  const [importMode, setImportMode] = useState('append'); // 'append' | 'replace'
  const [javaImportFormat, setJavaImportFormat] = useState('files'); // 'files' | 'notebook'
  const [isDragging, setIsDragging] = useState(false);
  const [importSuccessCount, setImportSuccessCount] = useState(null);
  const [isProcessingImport, setIsProcessingImport] = useState(false);

  const folderInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const importZipInputRef = useRef(null);
  // Security Vault & Password Locking State
  const [securityLocks, setSecurityLocks] = useState(getSecurityLocks);
  const [lockSubTab, setLockSubTab] = useState('files'); // 'files' | 'folders' | 'notebooks'
  const [lockModal, setLockModal] = useState(null); // { type, item, mode: 'lock' | 'unlock' }
  const [lockPassword, setLockPassword] = useState('');
  const [lockConfirmPassword, setLockConfirmPassword] = useState('');
  const [lockError, setLockError] = useState('');

  const savedNotebooks = useMemo(() => {
    try {
      const rawNotebooks = getSavedNotebooks() || [];
      const rawWorkspaces = getSavedWorkspaces() || [];

      const items = [];
      const seenIds = new Set();
      const seenNames = new Set();

      // Process subject notebooks first
      rawNotebooks.forEach((nb) => {
        const wsMatch = rawWorkspaces.find(
          (w) => w.id === nb.workspaceId || (w.name && nb.name && w.name.toLowerCase() === nb.name.toLowerCase())
        );
        const resolvedName = nb.name || nb.title || wsMatch?.name || 'Notebook';
        const id = nb.id || wsMatch?.id || `nb_${resolvedName}`;
        seenIds.add(id);
        if (wsMatch?.id) seenIds.add(wsMatch.id);
        seenNames.add(resolvedName.toLowerCase());

        items.push({
          id,
          workspaceId: nb.workspaceId || wsMatch?.id,
          name: resolvedName,
          title: resolvedName,
          type: 'notebook',
          badge: nb.languageName || nb.shortCode || 'Notebook',
          filesCount: nb.filesCount || nb.files?.length || wsMatch?.files?.length || wsMatch?.fileCount || 0,
          updatedAt: nb.updatedAt || wsMatch?.updatedAt,
        });
      });

      // Add user-named workspaces that are not in the notebooks list
      rawWorkspaces.forEach((ws) => {
        if (!seenIds.has(ws.id) && !seenNames.has((ws.name || '').toLowerCase())) {
          items.push({
            id: ws.id,
            workspaceId: ws.id,
            name: ws.name || 'Workspace',
            title: ws.name || 'Workspace',
            type: 'workspace',
            badge: ws.language || 'Workspace',
            filesCount: ws.files?.length || ws.fileCount || 0,
            updatedAt: ws.updatedAt,
          });
        }
      });

      return items;
    } catch {
      return [];
    }
  }, [activeTab]);

  const handleOpenLockModal = (type, item, mode) => {
    setLockModal({ type, item, mode });
    setLockPassword('');
    setLockConfirmPassword('');
    setLockError('');
  };

  const handleConfirmLockAction = async () => {
    if (!lockModal) return;
    const { type, item, mode } = lockModal;

    if (!lockPassword.trim()) {
      setLockError('Password cannot be empty');
      return;
    }

    if (mode === 'lock' && lockPassword !== lockConfirmPassword) {
      setLockError('Passwords do not match');
      return;
    }

    try {
      if (mode === 'lock') {
        if (type === 'file') {
          const updatedFile = await lockFile(item, lockPassword);
          const newFiles = (files || []).map((f) => (f.id === item.id ? updatedFile : f));
          dispatch({ type: 'SET_FILES', payload: newFiles });
        } else if (type === 'folder') {
          await lockFolder(item.id, item.name, lockPassword);
        } else if (type === 'notebook') {
          await lockNotebook(item.id, item.title, lockPassword);
        }
        const itemName = item?.name || item?.title || (typeof item === 'string' ? item : 'Item');
        showToast(`🔒 "${itemName}" is now password-protected & encrypted!`);
      } else {
        // Unlock / Remove lock
        if (type === 'file') {
          const restoredFile = await removeFileLock(item, lockPassword);
          const newFiles = (files || []).map((f) => (f.id === item.id ? restoredFile : f));
          dispatch({ type: 'SET_FILES', payload: newFiles });
        } else if (type === 'folder') {
          await removeFolderLock(item.id, lockPassword);
        } else if (type === 'notebook') {
          await removeNotebookLock(item.id, lockPassword);
        }
        const itemName = item?.name || item?.title || (typeof item === 'string' ? item : 'Item');
        showToast(`🔓 Lock removed from "${itemName}"!`);
      }
      setSecurityLocks(getSecurityLocks());
      setLockModal(null);
    } catch (err) {
      setLockError(err.message || 'Action failed. Please check password.');
    }
  };

  useEffect(() => {
    getStorageEstimate().then(setStorageInfo);
  }, []);


  const handleConfigChange = (key, value) => {
    const updated = { ...localConfig, [key]: value };
    // Preserve the selected provider while editing/clearing the key. This lets
    // Lucia show a useful missing-key error instead of silently switching to heuristics.
    if (key === 'geminiApiKey' && value.trim()) updated.aiProvider = 'gemini';
    setLocalConfig(updated);
    handleUpdateConfig(updated);

    if (key === 'theme') {
      if (value !== 'custom') {
        clearCustomPaletteOverrides();
      } else {
        const palette = localConfig.customPalette || {
          bg: customBg,
          primary: customPrimary,
          secondary: customSecondary,
        };
        applyCustomPalette(palette);
      }
      showToast(`Theme changed to ${value === 'custom' ? 'Custom 3-Color' : value} 🎨`);
    }
  };

  const handleTestGeminiConnection = async () => {
    setGeminiConnectionStatus('Checking Gemini key…');
    try {
      const msg = await testGeminiConnection(localConfig.geminiApiKey);
      const text = typeof msg === 'string' ? msg : 'Connected. Lucia is ready to use Gemini.';
      setGeminiConnectionStatus(text);
      showToast(text);
    } catch (error) {
      setGeminiConnectionStatus(error.message || 'Could not connect to Gemini.');
      showToast(error.message || 'Could not connect to Gemini.');
    }
  };

  const handleCompilerChatSubmit = (event) => {
    event.preventDefault();
    const message = compilerChatDraft.trim();
    if (!message || state.chatTyping) return;
    setCompilerChatDraft('');
    handleSendMessage(message);
  };

  const handleLiveColorChange = (key, value) => {
    let newBg = customBg;
    let newPrimary = customPrimary;
    let newSecondary = customSecondary;

    if (key === 'bg') {
      newBg = value;
      setCustomBg(value);
    } else if (key === 'primary') {
      newPrimary = value;
      setCustomPrimary(value);
    } else if (key === 'secondary') {
      newSecondary = value;
      setCustomSecondary(value);
    }

    if (/^#[0-9a-fA-F]{3,8}$/.test(value)) {
      const palette = { bg: newBg, primary: newPrimary, secondary: newSecondary };
      const updated = {
        ...localConfig,
        theme: 'custom',
        customPalette: palette,
      };
      setLocalConfig(updated);
      handleUpdateConfig({ theme: 'custom', customPalette: palette });
      applyCustomPalette(palette);
    }
  };

  const handleApplyCustomPalette = () => {
    const palette = {
      bg: customBg,
      primary: customPrimary,
      secondary: customSecondary,
    };
    const updated = {
      ...localConfig,
      theme: 'custom',
      customPalette: palette,
    };
    setLocalConfig(updated);
    handleUpdateConfig({ theme: 'custom', customPalette: palette });
    applyCustomPalette(palette);
    showToast('Custom 3-color theme applied live! 🎨');
  };

  const handleApplyPresetPalette = (bg, primary, secondary, name) => {
    setCustomBg(bg);
    setCustomPrimary(primary);
    setCustomSecondary(secondary);
    const palette = { bg, primary, secondary };
    const updated = {
      ...localConfig,
      theme: 'custom',
      customPalette: palette,
    };
    setLocalConfig(updated);
    handleUpdateConfig({ theme: 'custom', customPalette: palette });
    applyCustomPalette(palette);
    showToast(`Applied ${name} palette! 🎨`);
  };

  const handleResetToDefaultTheme = () => {
    clearCustomPaletteOverrides();
    handleConfigChange('theme', 'dark');
    showToast('Reverted to Full Code Dark theme');
  };


  const handleExportZip = () => {
    handleDownloadWorkspace();
  };

  const handleZipFileSelected = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    handleImportZip(file);
    e.target.value = '';
  };

  const handleCopyShareUrl = () => {
    try {
      const url = generateShareUrl(files, state.activeFileId, state.stdin);
      navigator.clipboard.writeText(url);
      setCopiedLink(true);
      showToast('Copied shareable project link to clipboard! 📋');
      setTimeout(() => setCopiedLink(false), 2500);
    } catch (err) {
      showToast('Error generating share link');
    }
  };

  const formatFileSize = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const handleFolderInputChanged = async (e) => {
    const rawFiles = e.target.files;
    if (!rawFiles || rawFiles.length === 0) return;
    setIsProcessingImport(true);
    try {
      const processed = await processFileList(rawFiles);
      if (processed.length === 0) {
        showToast('No readable code files found in selected folder');
      } else {
        setStagedFiles((prev) => {
          const existingPaths = new Set(prev.map((f) => f.path));
          const newItems = processed.filter((f) => !existingPaths.has(f.path));
          return [...prev, ...newItems];
        });
        showToast(`Staged ${processed.length} file(s) from folder 📁`);
        setImportSuccessCount(null);
      }
    } catch (err) {
      console.error(err);
      showToast('Error reading folder contents');
    } finally {
      setIsProcessingImport(false);
      e.target.value = '';
    }
  };

  const handleMultiFileInputChanged = async (e) => {
    const rawFiles = e.target.files;
    if (!rawFiles || rawFiles.length === 0) return;
    setIsProcessingImport(true);
    try {
      const processed = await processFileList(rawFiles);
      if (processed.length === 0) {
        showToast('No readable code files found');
      } else {
        setStagedFiles((prev) => {
          const existingPaths = new Set(prev.map((f) => f.path));
          const newItems = processed.filter((f) => !existingPaths.has(f.path));
          return [...prev, ...newItems];
        });
        showToast(`Staged ${processed.length} file(s) 📄`);
        setImportSuccessCount(null);
      }
    } catch (err) {
      console.error(err);
      showToast('Error reading files');
    } finally {
      setIsProcessingImport(false);
      e.target.value = '';
    }
  };

  const handleImportZipChanged = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessingImport(true);
    try {
      const processed = await unpackZipFile(file);
      if (processed.length === 0) {
        showToast('No valid files found inside ZIP');
      } else {
        setStagedFiles((prev) => {
          const existingPaths = new Set(prev.map((f) => f.path));
          const newItems = processed.filter((f) => !existingPaths.has(f.path));
          return [...prev, ...newItems];
        });
        showToast(`Extracted & staged ${processed.length} file(s) from ZIP 📦`);
        setImportSuccessCount(null);
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to unpack ZIP archive');
    } finally {
      setIsProcessingImport(false);
      e.target.value = '';
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setIsDragging(false);
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const items = e.dataTransfer.items;
    const rawFiles = e.dataTransfer.files;

    if (!items && !rawFiles) return;
    setIsProcessingImport(true);

    try {
      let processed = [];
      const zipFile = Array.from(rawFiles || []).find((f) => f.name.endsWith('.zip'));
      if (zipFile) {
        processed = await unpackZipFile(zipFile);
      } else if (items && items.length > 0) {
        processed = await processDataTransferItems(items);
      } else if (rawFiles && rawFiles.length > 0) {
        processed = await processFileList(rawFiles);
      }

      if (processed.length === 0) {
        showToast('No readable code files detected in drop');
      } else {
        setStagedFiles((prev) => {
          const existingPaths = new Set(prev.map((f) => f.path));
          const newItems = processed.filter((f) => !existingPaths.has(f.path));
          return [...prev, ...newItems];
        });
        showToast(`Staged ${processed.length} dropped file(s) 🎯`);
        setImportSuccessCount(null);
      }
    } catch (err) {
      console.error(err);
      showToast('Error processing dropped files/folders');
    } finally {
      setIsProcessingImport(false);
    }
  };

  const handleRemoveStagedFile = (id) => {
    setStagedFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleClearStaged = () => {
    setStagedFiles([]);
    setImportSuccessCount(null);
  };

  const handleCommitImport = () => {
    if (stagedFiles.length === 0) return;

    const stagedJavaFiles = stagedFiles.filter(
      (f) => f.path?.endsWith('.java') || f.name?.endsWith('.java')
    );
    const isConvertingToJavaNotebook =
      javaImportFormat === 'notebook' && stagedJavaFiles.length >= 2;

    let filesToCommit = stagedFiles;
    if (isConvertingToJavaNotebook) {
      const javaNotebook = convertJavaFilesToNotebook(stagedJavaFiles, 'Java_Notebook.ipynb');
      const nonJavaFiles = stagedFiles.filter(
        (f) => !f.path?.endsWith('.java') && !f.name?.endsWith('.java')
      );
      filesToCommit = [javaNotebook, ...nonJavaFiles];
    }

    const extractFoldersFromPaths = (filePaths) => {
      const folderSet = new Set();
      filePaths.forEach((path) => {
        if (path.includes('/')) {
          const parts = path.split('/');
          parts.pop();
          let acc = '';
          parts.forEach((p) => {
            acc = acc ? `${acc}/${p}` : p;
            folderSet.add(acc);
          });
        }
      });
      return Array.from(folderSet);
    };

    if (importMode === 'replace') {
      const newFiles = filesToCommit.map((sf) => ({
        id: sf.id,
        name: sf.path || sf.name,
        content: sf.content,
        language: sf.language,
      }));
      const newFolders = extractFoldersFromPaths(newFiles.map((f) => f.name));
      handleImportFiles(newFiles, { mode: 'replace', folders: newFolders, stdin: state.stdin });
      setImportSuccessCount(newFiles.length);
      setStagedFiles([]);
      if (isConvertingToJavaNotebook) {
        showToast(`Converted ${stagedJavaFiles.length} Java files into Java_Notebook.ipynb! 📓`);
      } else {
        showToast(`Loaded ${newFiles.length} file(s) into workspace (Replaced) 🚀`);
      }
    } else {
      const existingNames = new Set(state.files.map((f) => f.name));
      const existingFolders = new Set(state.folders);

      const addedFiles = [];
      filesToCommit.forEach((sf) => {
        let uniqueName = sf.path || sf.name;
        let counter = 1;
        while (existingNames.has(uniqueName)) {
          const dotIdx = uniqueName.lastIndexOf('.');
          if (dotIdx !== -1) {
            uniqueName = `${uniqueName.substring(0, dotIdx)}_${counter}${uniqueName.substring(dotIdx)}`;
          } else {
            uniqueName = `${uniqueName}_${counter}`;
          }
          counter++;
        }
        existingNames.add(uniqueName);

        addedFiles.push({
          id: sf.id,
          name: uniqueName,
          content: sf.content,
          language: sf.language,
        });
      });

      const extractedFolders = extractFoldersFromPaths(addedFiles.map((f) => f.name));
      extractedFolders.forEach((fld) => existingFolders.add(fld));

      const combinedFolders = Array.from(existingFolders);

      handleImportFiles(addedFiles, { mode: 'append', folders: combinedFolders, stdin: state.stdin });

      setImportSuccessCount(addedFiles.length);
      setStagedFiles([]);
      if (isConvertingToJavaNotebook) {
        showToast(`Converted ${stagedJavaFiles.length} Java files into Java_Notebook.ipynb! 📓`);
      } else {
        showToast(`Imported & appended ${addedFiles.length} file(s) to workspace! 🚀`);
      }
    }
  };

  const handleReturnToEditor = () => {
    dispatch({ type: 'NAVIGATE_PAGE', payload: 'editor' });
  };

  return (
    <div className="settings-page-wrapper">
      {/* Top Application Header */}
      <header className="settings-page-header">
        <div className="settings-header-left">
          <button
            className="btn-back-to-ide"
            onClick={handleReturnToEditor}
            title="Return to Online Compiler Workspace"
          >
            <ArrowLeft size={16} />
            <span>Back to IDE</span>
          </button>
          <div className="settings-breadcrumbs">
            <span className="crumb-root">Workspace</span>
            <span className="crumb-sep">/</span>
            <span className="crumb-current">Settings & Export Hub</span>
          </div>
        </div>

        <div className="settings-header-right">
          <div className="settings-badge-files">
            <span>{files.length} Files</span>
            <span className="dot-divider">•</span>
            <span>{folders.length} Folders</span>
          </div>
          <button className="btn-done-primary" onClick={handleReturnToEditor}>
            Done
          </button>
        </div>
      </header>

      {/* Main Settings Suite Content */}
      <div className="settings-page-body">
        {/* Navigation Sidebar */}
        <aside className="settings-sidebar">
          <div className="settings-search-wrap" role="search">
            <Search size={15} className="settings-search-icon" />
            <input
              type="search"
              value={settingsSearch}
              onChange={(event) => setSettingsSearch(event.target.value)}
              placeholder="Search settings…"
              aria-label="Search settings"
            />
            {settingsSearch && (
              <button type="button" onClick={() => setSettingsSearch('')} aria-label="Clear settings search">×</button>
            )}
          </div>

          {settingsSearch.trim() ? (
            <div className="settings-search-results" role="region" aria-label="Matching settings">
              <div className="settings-search-count">
                {matchingSettings.length ? `${matchingSettings.length} matching settings` : 'No matching settings'}
              </div>
              {matchingSettings.map((item) => (
                <button
                  type="button"
                  className={`settings-search-result ${activeTab === item.tab ? 'active' : ''}`}
                  key={item.title}
                  onClick={() => {
                    setActiveTab(item.tab);
                    setSettingsSearch('');
                    if (item.tab === 'history') refreshSnapshots();
                  }}
                >
                  <span>{item.title}</span>
                  <small>{item.detail}</small>
                </button>
              ))}
            </div>
          ) : (
          <>
          <div className="sidebar-group-title">PROJECT & WORKSPACE</div>
          <button
            className={`settings-nav-item ${activeTab === 'import' ? 'active' : ''}`}
            onClick={() => setActiveTab('import')}
          >
            <FolderInput size={16} className="nav-icon" />
            <div className="nav-text">
              <span className="nav-title">Import Files & Folders</span>
              <span className="nav-sub">Upload folders, files or ZIPs</span>
            </div>
            {stagedFiles.length > 0 ? (
              <span className="nav-pill highlight">{stagedFiles.length}</span>
            ) : (
              <span className="nav-pill">NEW</span>
            )}
          </button>

          <button
            className={`settings-nav-item ${activeTab === 'zip' ? 'active' : ''}`}
            onClick={() => setActiveTab('zip')}
          >
            <Archive size={16} className="nav-icon" />
            <div className="nav-text">
              <span className="nav-title">Export & ZIP Archive</span>
              <span className="nav-sub">Download ZIP & share project</span>
            </div>
            <span className="nav-pill highlight">ZIP</span>
          </button>

          <button
            className={`settings-nav-item ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('history');
              refreshSnapshots();
            }}
          >
            <History size={16} className="nav-icon" />
            <div className="nav-text">
              <span className="nav-title">Version History</span>
              <span className="nav-sub">Snapshots, diffs & rollbacks</span>
            </div>
            {snapshots.length > 0 && (
              <span className="nav-pill">{snapshots.length}</span>
            )}
          </button>

          <div className="sidebar-group-title">PREFERENCES</div>
          <button
            className={`settings-nav-item ${activeTab === 'themes' ? 'active' : ''}`}
            onClick={() => setActiveTab('themes')}
          >
            <Palette size={16} className="nav-icon" />
            <div className="nav-text">
              <span className="nav-title">Themes & Colors</span>
              <span className="nav-sub">Cyberpunk, Monokai, Nord</span>
            </div>
          </button>

          <button
            className={`settings-nav-item ${activeTab === 'editor' ? 'active' : ''}`}
            onClick={() => setActiveTab('editor')}
          >
            <Code2 size={16} className="nav-icon" />
            <div className="nav-text">
              <span className="nav-title">Editor Core</span>
              <span className="nav-sub">Fonts, minimap, formatting</span>
            </div>
          </button>

          <button
            className={`settings-nav-item ${activeTab === 'ai' ? 'active' : ''}`}
            onClick={() => setActiveTab('ai')}
          >
            <Bot size={16} className="nav-icon" />
            <div className="nav-text">
              <span className="nav-title">AI & Diagnostics</span>
              <span className="nav-sub">Real-time linting & hover tags</span>
            </div>
          </button>

          <button
            className={`settings-nav-item ${activeTab === 'ai-chat' ? 'active' : ''}`}
            onClick={() => setActiveTab('ai-chat')}
          >
            <BrainCircuit size={16} className="nav-icon" />
            <div className="nav-text">
              <span className="nav-title">Customize AI</span>
              <span className="nav-sub">Chat about code and programming</span>
            </div>
          </button>

          <button
            className={`settings-nav-item ${activeTab === 'security' ? 'active' : ''}`}
            onClick={() => setActiveTab('security')}
          >
            <Shield size={16} className="nav-icon" />
            <div className="nav-text">
              <span className="nav-title">Security & Storage</span>
              <span className="nav-sub">File PIN lock & quota</span>
            </div>
          </button>

          <button
            className={`settings-nav-item ${activeTab === 'git' ? 'active' : ''}`}
            onClick={() => setActiveTab('git')}
          >
            <FolderGit2 size={16} className="nav-icon" />
            <div className="nav-text">
              <span className="nav-title">Git & GitHub</span>
              <span className="nav-sub">Remote repository & sync</span>
            </div>
          </button>

          <button
            className={`settings-nav-item ${activeTab === 'database' ? 'active' : ''}`}
            onClick={() => setActiveTab('database')}
          >
            <Database size={16} className="nav-icon" style={{ color: '#38bdf8' }} />
            <div className="nav-text">
              <span className="nav-title">Database & JDBC</span>
              <span className="nav-sub">Local MySQL & Java JDBC drivers</span>
            </div>
          </button>

          <div className="sidebar-group-title">LEARNING & ALGORITHMS</div>
          <button
            className={`settings-nav-item ${activeTab === 'learning' ? 'active' : ''}`}
            onClick={() => setActiveTab('learning')}
          >
            <BookOpen size={16} className="nav-icon" style={{ color: '#c084fc' }} />
            <div className="nav-text">
              <span className="nav-title">Memory & DSA Lab</span>
              <span className="nav-sub">Stack, Heap, Queue & Pointers</span>
            </div>
            <span className="nav-pill highlight" style={{ background: 'rgba(192, 132, 252, 0.25)', color: '#e9d5ff' }}>
              Lab
            </span>
          </button>

          <div className="sidebar-group-title">PRIVACY & EPHEMERAL</div>
          <button
            className={`settings-nav-item incognito-sidebar-item ${activeTab === 'incognito' ? 'active' : ''}`}
            onClick={() => setActiveTab('incognito')}
          >
            <Glasses size={16} className="nav-icon incognito-nav-icon" />
            <div className="nav-text">
              <span className="nav-title">Incognito Mode</span>
              <span className="nav-sub">Vanish on refresh, no disk save</span>
            </div>
            {incognitoMode ? (
              <span className="nav-pill highlight" style={{ background: '#c084fc', color: '#000', fontWeight: 'bold' }}>
                ON
              </span>
            ) : (
              <span className="nav-pill">OFF</span>
            )}
          </button>
          </>
          )}
        </aside>

        {/* Right Tab Content View */}
        <main className="settings-main-panel">
          {/* TAB: IMPORT FILES & FOLDERS */}
          {activeTab === 'import' && (
            <div className="settings-section animate-fade-in">
              <div className="section-hero">
                <div className="hero-icon-box import-hero-box">
                  <FolderInput size={28} className="hero-icon" />
                </div>
                <div>
                  <h2>Import Files, Folders & Projects</h2>
                  <p>
                    Load complete local directory trees with nested folders preserved, select single or batch code files, or unpack compressed ZIP archives straight into your workspace.
                  </p>
                </div>
              </div>

              {/* Hidden file input elements */}
              <input
                type="file"
                ref={folderInputRef}
                webkitdirectory=""
                directory=""
                multiple
                style={{ display: 'none' }}
                onChange={handleFolderInputChanged}
              />
              <input
                type="file"
                ref={fileInputRef}
                multiple
                style={{ display: 'none' }}
                onChange={handleMultiFileInputChanged}
              />
              <input
                type="file"
                ref={importZipInputRef}
                accept=".zip,application/zip"
                style={{ display: 'none' }}
                onChange={handleImportZipChanged}
              />

              {/* Success Notification Banner */}
              {importSuccessCount !== null && (
                <div className="import-success-banner">
                  <div className="banner-left">
                    <CheckCircle2 size={22} className="banner-icon-success" />
                    <div>
                      <h4>Successfully Imported {importSuccessCount} File{importSuccessCount === 1 ? '' : 's'}!</h4>
                      <p>All files, folders, and syntax mappings have been synchronized to your active workspace.</p>
                    </div>
                  </div>
                  <button className="btn-banner-action" onClick={handleReturnToEditor}>
                    <span>Open in Editor</span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              )}

              {/* 3 Import Cards */}
              <div className="settings-cards-grid">
                {/* Folder Upload Card */}
                <div className="feature-card highlight-card">
                  <div className="card-top">
                    <div className="card-icon-wrap folder-gradient">
                      <FolderUp size={22} />
                    </div>
                    <div>
                      <h3>Import Entire Folder</h3>
                      <p>Select any local project folder. All subdirectories, package hierarchies, and source files will be staged intact.</p>
                    </div>
                  </div>
                  <div className="card-action-bar">
                    <button
                      className="btn-cyber-primary"
                      onClick={() => folderInputRef.current?.click()}
                      disabled={isProcessingImport}
                    >
                      <FolderUp size={16} />
                      <span>{isProcessingImport ? 'Reading Folder...' : 'Select Local Folder'}</span>
                    </button>
                    <span className="card-stats-text">Preserves folder trees & subpaths</span>
                  </div>
                </div>

                {/* Individual Files Card */}
                <div className="feature-card">
                  <div className="card-top">
                    <div className="card-icon-wrap upload-gradient">
                      <FileUp size={22} />
                    </div>
                    <div>
                      <h3>Import Code Files</h3>
                      <p>Select one or multiple code files (.java, .py, .cpp, .js, .html, etc.) to stage and add to your active workspace.</p>
                    </div>
                  </div>
                  <div className="card-action-bar">
                    <button
                      className="btn-cyber-secondary"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isProcessingImport}
                    >
                      <FileUp size={16} />
                      <span>Select Code Files</span>
                    </button>
                    <span className="card-stats-text">Multi-file selection enabled</span>
                  </div>
                </div>

                {/* ZIP Archive Card */}
                <div className="feature-card">
                  <div className="card-top">
                    <div className="card-icon-wrap zip-gradient">
                      <Archive size={22} />
                    </div>
                    <div>
                      <h3>Unpack ZIP Archive</h3>
                      <p>Extract zipped repositories or archives in real-time. Unpacks client-side with zero upload latency or leaks.</p>
                    </div>
                  </div>
                  <div className="card-action-bar">
                    <button
                      className="btn-cyber-secondary"
                      onClick={() => importZipInputRef.current?.click()}
                      disabled={isProcessingImport}
                    >
                      <Archive size={16} />
                      <span>Select ZIP Archive</span>
                    </button>
                    <span className="card-stats-text">Auto-filters .git & build caches</span>
                  </div>
                </div>
              </div>

              {/* Drag and Drop Zone */}
              <div
                className={`import-dropzone ${isDragging ? 'is-dragging' : ''}`}
                onDragOver={handleDragOver}
                onDragEnter={handleDragEnter}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <div className="dropzone-inner">
                  <div className="dropzone-icon-pulse">
                    <FolderPlus size={32} />
                  </div>
                  <h3>Drag & Drop Folders or Files Here</h3>
                  <p>Drop whole project directories, individual code files, or ZIP archives directly from your computer file explorer.</p>
                  <div className="dropzone-badges">
                    <span className="drop-badge">Directories Supported</span>
                    <span className="drop-badge">Multi-File Batch</span>
                    <span className="drop-badge">ZIP Archives</span>
                  </div>
                </div>
              </div>

              {/* Staging Area / Preview */}
              {stagedFiles.length > 0 && (
                <div className="staged-import-panel animate-fade-in">
                  <div className="staged-panel-header">
                    <div className="staged-summary">
                      <h3>Staged Files Ready for Workspace</h3>
                      <div className="staged-pills">
                        <span className="staged-pill highlight">
                          {stagedFiles.length} file{stagedFiles.length === 1 ? '' : 's'}
                        </span>
                        <span className="staged-pill">
                          Total: {formatFileSize(stagedFiles.reduce((acc, f) => acc + (f.size || 0), 0))}
                        </span>
                        <span className="staged-pill">
                          {new Set(stagedFiles.filter(f => f.path.includes('/')).map(f => f.path.split('/')[0])).size} folder(s)
                        </span>
                      </div>
                    </div>

                    <div className="staged-controls">
                      {/* Destination Mode */}
                      <div className="import-mode-selector" title="Choose destination behavior">
                        <button
                          type="button"
                          className={`mode-btn ${importMode === 'append' ? 'active' : ''}`}
                          onClick={() => setImportMode('append')}
                        >
                          Append to Current Workspace
                        </button>
                        <button
                          type="button"
                          className={`mode-btn ${importMode === 'replace' ? 'active' : ''}`}
                          onClick={() => setImportMode('replace')}
                        >
                          Replace Workspace
                        </button>
                      </div>

                      <button
                        type="button"
                        className="btn-clear-staged"
                        onClick={handleClearStaged}
                        title="Clear all staged files"
                      >
                        <Trash2 size={14} />
                        <span>Clear</span>
                      </button>

                      <button
                        type="button"
                        className="btn-commit-import"
                        onClick={handleCommitImport}
                      >
                        <ArrowRight size={16} />
                        <span>
                          {javaImportFormat === 'notebook' && stagedFiles.filter((f) => f.path?.endsWith('.java') || f.name?.endsWith('.java')).length >= 2
                            ? `Commit as Java Notebook (${stagedFiles.length})`
                            : `Commit & Import (${stagedFiles.length})`}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Multiple Java Files Detection Option */}
                  {stagedFiles.filter((f) => f.path?.endsWith('.java') || f.name?.endsWith('.java')).length >= 2 && (
                    <div className="java-import-prompt-banner animate-slide-up">
                      <div className="java-prompt-left">
                        <span className="java-prompt-icon">☕</span>
                        <div>
                          <strong>Multiple Java Files Detected ({stagedFiles.filter((f) => f.path?.endsWith('.java') || f.name?.endsWith('.java')).length} files)</strong>
                          <p>Would you like to combine them into an interactive Java Notebook or import as individual files?</p>
                        </div>
                      </div>
                      <div className="import-mode-selector">
                        <button
                          type="button"
                          className={`mode-btn ${javaImportFormat === 'files' ? 'active' : ''}`}
                          onClick={() => setJavaImportFormat('files')}
                        >
                          📄 Individual Files (.java)
                        </button>
                        <button
                          type="button"
                          className={`mode-btn ${javaImportFormat === 'notebook' ? 'active' : ''}`}
                          onClick={() => setJavaImportFormat('notebook')}
                        >
                          📓 Convert to Java Notebook (.ipynb)
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Staged Files List */}
                  <div className="staged-files-list">
                    <div className="staged-table-head">
                      <span>File Path</span>
                      <span>Language</span>
                      <span>Size</span>
                      <span style={{ textAlign: 'right' }}>Remove</span>
                    </div>
                    <div className="staged-table-body">
                      {stagedFiles.map((file) => (
                        <div key={file.id} className="staged-file-row">
                          <div className="staged-file-name-col">
                            {file.path.includes('/') ? (
                              <Folder size={15} className="staged-icon folder" />
                            ) : (
                              <FileCode size={15} className="staged-icon file" />
                            )}
                            <span className="staged-path-text" title={file.path}>
                              {file.path}
                            </span>
                          </div>
                          <div className="staged-file-lang-col">
                            <span className="lang-tag">{(typeof file.language === 'object' ? file.language?.name : file.language) || 'Text'}</span>
                          </div>
                          <div className="staged-file-size-col">
                            {formatFileSize(file.size)}
                          </div>
                          <div className="staged-file-action-col">
                            <button
                              type="button"
                              className="btn-remove-staged"
                              onClick={() => handleRemoveStagedFile(file.id)}
                              title="Remove from staging"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 1: ZIP & PROJECT EXPORT */}
          {activeTab === 'zip' && (
            <div className="settings-section animate-fade-in">
              <div className="section-hero">
                <div className="hero-icon-box">
                  <Archive size={28} className="hero-icon" />
                </div>
                <div>
                  <h2>Export & Project Archiving</h2>
                  <p>Download your entire project with all folders as a ZIP, or unpack external ZIP archives directly into your workspace.</p>
                </div>
              </div>

              <div className="settings-cards-grid">
                {/* Notebook Multi-File Split Export Card */}
                <div className="feature-card highlight-card">
                  <div className="card-top">
                    <div className="card-icon-wrap" style={{ background: 'linear-gradient(135deg, #f59e0b, #ec4899)' }}>
                      <Archive size={20} />
                    </div>
                    <div>
                      <div className="card-badge-row" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                        <h3 style={{ margin: 0 }}>Notebook Multi-File Split Export</h3>
                        <span style={{ fontSize: '10px', fontWeight: '700', padding: '2px 6px', background: 'rgba(245, 158, 11, 0.2)', color: '#fbbf24', borderRadius: '4px', textTransform: 'uppercase' }}>New Feature</span>
                      </div>
                      <p>
                        When exporting interactive notebooks (Java, Python, C++, JS), automatically split each cell into indexed files (e.g. <code>java/java_01.java</code>, <code>java_02.java</code>) packaged inside a clean language folder.
                      </p>
                    </div>
                  </div>
                  <div className="card-action-bar" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      className={`btn-cyber-primary ${localConfig.notebookExportMode !== 'ipynb' ? 'active-select' : ''}`}
                      style={{
                        background: localConfig.notebookExportMode !== 'ipynb' ? 'rgba(0, 212, 255, 0.2)' : 'transparent',
                        borderColor: localConfig.notebookExportMode !== 'ipynb' ? 'var(--accent-cyan)' : 'var(--border-primary)',
                      }}
                      onClick={() => {
                        const updated = { ...localConfig, notebookExportMode: 'split' };
                        setLocalConfig(updated);
                        handleUpdateConfig(updated);
                        showToast('Notebook export set to Split Files (.zip) 📦');
                      }}
                    >
                      <Archive size={14} />
                      <span>Split into Language Folder (.zip)</span>
                    </button>

                    <button
                      className={`btn-cyber-secondary ${localConfig.notebookExportMode === 'ipynb' ? 'active-select' : ''}`}
                      style={{
                        background: localConfig.notebookExportMode === 'ipynb' ? 'rgba(0, 212, 255, 0.2)' : 'transparent',
                        borderColor: localConfig.notebookExportMode === 'ipynb' ? 'var(--accent-cyan)' : 'var(--border-primary)',
                      }}
                      onClick={() => {
                        const updated = { ...localConfig, notebookExportMode: 'ipynb' };
                        setLocalConfig(updated);
                        handleUpdateConfig(updated);
                        showToast('Notebook export set to Single File (.ipynb) 🪐');
                      }}
                    >
                      <FileCode size={14} />
                      <span>Single File (.ipynb)</span>
                    </button>
                  </div>
                </div>

                {/* Export Entire Workspace as ZIP Card */}
                <div className="feature-card highlight-card">
                  <div className="card-top">
                    <div className="card-icon-wrap zip-gradient">
                      <Download size={20} />
                    </div>
                    <div>
                      <h3>Download Entire Workspace as ZIP</h3>
                      <p>Packages all {files.length} files and {folders.length} folder structures into a single portable <code>fullcode-project.zip</code> archive.</p>
                    </div>
                  </div>
                  <div className="card-action-bar">
                    <button className="btn-cyber-primary" onClick={handleExportZip}>
                      <Download size={15} />
                      <span>Export Project ZIP</span>
                    </button>
                    <span className="card-stats-text">Zero dependencies • Instant download</span>
                  </div>
                </div>

                {/* Import External ZIP Card */}
                <div className="feature-card">
                  <div className="card-top">
                    <div className="card-icon-wrap upload-gradient">
                      <Upload size={20} />
                    </div>
                    <div>
                      <h3>Import Workspace from ZIP</h3>
                      <p>Upload a <code>.zip</code> file to extract its files and subdirectories directly into your browser workspace.</p>
                    </div>
                  </div>
                  <div className="card-action-bar">
                    <input
                      type="file"
                      ref={zipInputRef}
                      accept=".zip,application/zip"
                      style={{ display: 'none' }}
                      onChange={handleZipFileSelected}
                    />
                    <button className="btn-cyber-secondary" onClick={() => zipInputRef.current?.click()}>
                      <Upload size={15} />
                      <span>Select ZIP Archive</span>
                    </button>
                    <span className="card-stats-text">Preserves folder trees & code files</span>
                  </div>
                </div>

                {/* Share Workspace Link Card */}
                <div className="feature-card">
                  <div className="card-top">
                    <div className="card-icon-wrap share-gradient">
                      <Share2 size={20} />
                    </div>
                    <div>
                      <h3>Shareable Project Link</h3>
                      <p>Compresses the complete multi-file project into a lightweight URL hash. Anyone with the link can preview and clone your workspace.</p>
                    </div>
                  </div>
                  <div className="card-action-bar">
                    <button className="btn-cyber-secondary" onClick={handleCopyShareUrl}>
                      {copiedLink ? <Check size={15} className="text-success" /> : <Copy size={15} />}
                      <span>{copiedLink ? 'Link Copied!' : 'Copy Share URL'}</span>
                    </button>
                    <span className="card-stats-text">Includes multi-file tabs & locks</span>
                  </div>
                </div>

                {/* Portable JSON Backup Card */}
                <div className="feature-card">
                  <div className="card-top">
                    <div className="card-icon-wrap json-gradient">
                      <Code2 size={20} />
                    </div>
                    <div>
                      <h3>JSON Workspace Backup</h3>
                      <p>Export a JSON snapshot containing raw file tokens, metadata, folders, and environment config.</p>
                    </div>
                  </div>
                  <div className="card-action-bar">
                    <button className="btn-cyber-secondary" onClick={downloadBackupFile}>
                      <Download size={15} />
                      <span>Download JSON Backup</span>
                    </button>
                    <span className="card-stats-text">Best for versioning & data migration</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: VERSION HISTORY & SNAPSHOTS */}
          {activeTab === 'history' && (
            <div className="settings-section animate-fade-in">
              <div className="section-hero">
                <div className="hero-icon-box history-box">
                  <History size={28} className="hero-icon" />
                </div>
                <div>
                  <h2>Version History & Snapshots</h2>
                  <p>Automatic local snapshots captured on every run and save. Browse past code revisions, inspect side-by-side diffs, and restore with one click.</p>
                </div>
              </div>

              {/* Filter & Action Toolbar */}
              <div className="history-toolbar-strip">
                <div className="history-search-wrap">
                  <Search size={14} className="history-search-icon" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Search snapshots by filename..."
                    className="history-search-input"
                  />
                </div>

                <div className="history-file-filter-wrap">
                  <label>Filter File:</label>
                  <select
                    value={historyFilterFile}
                    onChange={(e) => setHistoryFilterFile(e.target.value)}
                    className="history-filter-select"
                  >
                    <option value="all">All Files ({snapshots.length})</option>
                    {files.map((f) => (
                      <option key={f.id} value={f.name}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>

                {snapshots.length > 0 && (
                  <button
                    className="btn-danger-compact"
                    onClick={handleClearAllHistory}
                    title="Clear all saved snapshots"
                  >
                    <Trash2 size={13} />
                    <span>Clear All History</span>
                  </button>
                )}
              </div>

              {/* Dual-Pane Workbench Layout */}
              {snapshots.length === 0 ? (
                <div className="history-empty-state">
                  <div className="empty-icon-wrap">
                    <History size={36} />
                  </div>
                  <h3>No Version Snapshots Recorded Yet</h3>
                  <p>Snapshots are automatically created each time you run your code or save your workspace. Run code in the editor to start building revision history.</p>
                </div>
              ) : (
                <div className="history-workbench-layout">
                  {/* Left Column: Revisions Timeline */}
                  <div className="history-timeline-column">
                    <div className="timeline-column-header">
                      <span>Snapshots ({filteredSnapshots.length})</span>
                      <span className="timeline-hint">Latest at top</span>
                    </div>

                    <div className="timeline-snapshots-list">
                      {filteredSnapshots.map((snap) => {
                        const isSelected = selectedSnapshot?.id === snap.id;
                        const dateObj = new Date(snap.timestamp);
                        const timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                        const dateStr = dateObj.toLocaleDateString([], { month: 'short', day: 'numeric' });

                        return (
                          <div
                            key={snap.id}
                            className={`history-snapshot-card ${isSelected ? 'selected' : ''}`}
                            onClick={() => setSelectedSnapshotId(snap.id)}
                          >
                            <div className="snapshot-card-top">
                              <div className="snapshot-card-file">
                                <FileCode size={14} className="snapshot-file-icon" />
                                <span className="snapshot-file-title">{snap.fileName}</span>
                              </div>
                              <button
                                className="btn-delete-snap"
                                onClick={(e) => handleDeleteSnapshot(e, snap.id)}
                                title="Delete this snapshot"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>

                            <div className="snapshot-card-meta">
                              <span className="meta-time">
                                <Clock size={11} />
                                {timeStr} • {dateStr}
                              </span>
                              <span className="meta-length">{snap.content?.length || 0} chars</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right Column: Code & Diff Viewer */}
                  <div className="history-inspector-column">
                    {selectedSnapshot ? (
                      <div className="inspector-inner">
                        <div className="inspector-top-bar">
                          <div className="inspector-file-info">
                            <strong className="inspector-filename">{selectedSnapshot.fileName}</strong>
                            <span className="inspector-timestamp">
                              Captured {new Date(selectedSnapshot.timestamp).toLocaleString()}
                            </span>
                          </div>

                          <div className="inspector-actions">
                            <div className="view-mode-toggle-group">
                              <button
                                className={`btn-view-toggle ${historyViewMode === 'preview' ? 'active' : ''}`}
                                onClick={() => setHistoryViewMode('preview')}
                              >
                                <Code2 size={13} />
                                <span>Code Preview</span>
                              </button>
                              <button
                                className={`btn-view-toggle ${historyViewMode === 'diff' ? 'active' : ''}`}
                                onClick={() => setHistoryViewMode('diff')}
                              >
                                <GitCompare size={13} />
                                <span>Diff vs Current</span>
                              </button>
                            </div>

                            <button
                              className="btn-restore-snapshot-primary"
                              onClick={() => handleRestoreSnapshot(selectedSnapshot)}
                              title={`Roll back ${selectedSnapshot.fileName} to this snapshot version`}
                            >
                              <RotateCcw size={14} />
                              <span>Restore Snapshot</span>
                            </button>
                          </div>
                        </div>

                        {/* Inspector Body */}
                        <div className="inspector-code-pane">
                          {historyViewMode === 'preview' ? (
                            <pre className="history-preview-code">
                              <code>{selectedSnapshot.content}</code>
                            </pre>
                          ) : (
                            <div className="history-diff-view">
                              {diffLines.length === 0 ? (
                                <div className="diff-identical-notice">
                                  <CheckCircle2 size={18} className="text-success" />
                                  <span>Snapshot code is identical to the current editor version</span>
                                </div>
                              ) : (
                                <div className="diff-lines-wrapper">
                                  {diffLines.map((line, idx) => (
                                    <div key={idx} className={`diff-line ${line.type}`}>
                                      <span className="diff-line-num">{line.lineNum}</span>
                                      <span className="diff-sign">
                                        {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : line.type === 'modified-new' ? '+' : line.type === 'modified-old' ? '-' : ' '}
                                      </span>
                                      <span className="diff-text">{line.text}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="inspector-empty">
                        <span>Select a snapshot from the left list to inspect code and diff</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: THEMES & PALETTES */}
          {activeTab === 'themes' && (
            <div className="settings-section animate-fade-in">
              <div className="section-hero">
                <div className="hero-icon-box palette-box">
                  <Palette size={28} className="hero-icon" />
                </div>
                <div>
                  <h2>Themes & Custom Palette Engine</h2>
                  <p>Select from curated presets (including Baby Pink Dark) or design your own custom 3-color theme live.</p>
                </div>
              </div>

              {/* ─── CUSTOM 3-COLOR THEME BUILDER ─── */}
              <div className="custom-theme-builder-card">
                <div className="custom-theme-builder-header">
                  <div className="card-icon-wrap custom-palette-icon-wrap" style={{ background: 'linear-gradient(135deg, rgba(0, 212, 255, 0.2), rgba(180, 128, 255, 0.2))', border: '1px solid rgba(0, 212, 255, 0.4)' }}>
                    <Paintbrush size={22} style={{ color: customPrimary }} />
                  </div>
                  <div className="builder-header-text">
                    <div className="builder-title-row">
                      <h3>Custom 3-Color Theme Engine</h3>
                      <span className="live-engine-badge">
                        <Sparkles size={11} />
                        <span>Live CSS Engine</span>
                      </span>
                      {localConfig.theme === 'custom' && (
                        <span className="active-custom-badge">✓ Active Theme</span>
                      )}
                    </div>
                    <p>
                      Pick any 3 colors: <strong>Background</strong>, <strong>Primary Accent</strong>, and <strong>Secondary Highlight</strong>. The engine dynamically computes all shades, luminous borders, frosted glass, and editor syntax variables across the entire compiler.
                    </p>
                  </div>
                </div>

                {/* Quick 1-Click Designer Palettes */}
                <div className="quick-palettes-section">
                  <span className="quick-palettes-label">Quick 1-Click Designer Combos:</span>
                  <div className="quick-palettes-chips">
                    {QUICK_PALETTES.map((qp) => (
                      <button
                        key={qp.name}
                        className="quick-palette-chip"
                        onClick={() => handleApplyPresetPalette(qp.bg, qp.primary, qp.secondary, qp.name)}
                        title={`Apply ${qp.name} (${qp.bg}, ${qp.primary}, ${qp.secondary})`}
                      >
                        <span className="quick-chip-icon">{qp.icon}</span>
                        <span className="quick-chip-name">{qp.name}</span>
                        <div className="quick-chip-dots">
                          <span className="mini-dot" style={{ background: qp.bg }} />
                          <span className="mini-dot" style={{ background: qp.primary }} />
                          <span className="mini-dot" style={{ background: qp.secondary }} />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3 Interactive Color Pickers */}
                <div className="custom-colors-grid">
                  <div className="custom-color-control-box">
                    <div className="color-control-header">
                      <span className="color-step-num">1</span>
                      <label className="color-control-label">Background Color</label>
                    </div>
                    <p className="color-control-hint">Main window & editor background</p>
                    <div className="color-picker-input-group">
                      <div className="color-swatch-wrapper" style={{ background: customBg }}>
                        <input
                          type="color"
                          value={customBg}
                          onChange={(e) => handleLiveColorChange('bg', e.target.value)}
                          className="native-color-picker"
                          title="Pick background color"
                        />
                      </div>
                      <input
                        type="text"
                        value={customBg}
                        onChange={(e) => handleLiveColorChange('bg', e.target.value)}
                        className="hex-text-input"
                        placeholder="#0f172a"
                      />
                    </div>
                  </div>

                  <div className="custom-color-control-box">
                    <div className="color-control-header">
                      <span className="color-step-num" style={{ background: 'color-mix(in srgb, var(--accent-cyan) 20%, transparent)', color: 'var(--accent-cyan)' }}>2</span>
                      <label className="color-control-label">Primary Accent</label>
                    </div>
                    <p className="color-control-hint">Buttons, tabs, active borders & glow</p>
                    <div className="color-picker-input-group">
                      <div className="color-swatch-wrapper" style={{ background: customPrimary }}>
                        <input
                          type="color"
                          value={customPrimary}
                          onChange={(e) => handleLiveColorChange('primary', e.target.value)}
                          className="native-color-picker"
                          title="Pick primary accent color"
                        />
                      </div>
                      <input
                        type="text"
                        value={customPrimary}
                        onChange={(e) => handleLiveColorChange('primary', e.target.value)}
                        className="hex-text-input"
                        placeholder="#00d4ff"
                      />
                    </div>
                  </div>

                  <div className="custom-color-control-box">
                    <div className="color-control-header">
                      <span className="color-step-num" style={{ background: 'rgba(180, 128, 255, 0.2)', color: '#b480ff' }}>3</span>
                      <label className="color-control-label">Secondary Highlight</label>
                    </div>
                    <p className="color-control-hint">Syntax keywords, badges & gradients</p>
                    <div className="color-picker-input-group">
                      <div className="color-swatch-wrapper" style={{ background: customSecondary }}>
                        <input
                          type="color"
                          value={customSecondary}
                          onChange={(e) => handleLiveColorChange('secondary', e.target.value)}
                          className="native-color-picker"
                          title="Pick secondary highlight color"
                        />
                      </div>
                      <input
                        type="text"
                        value={customSecondary}
                        onChange={(e) => handleLiveColorChange('secondary', e.target.value)}
                        className="hex-text-input"
                        placeholder="#8b5cf6"
                      />
                    </div>
                  </div>
                </div>

                {/* Real-Time Live Preview Mockup */}
                <div className="custom-live-preview-box">
                  <div className="preview-box-header">
                    <Eye size={14} className="text-cyan" />
                    <span>Real-Time Theme Preview</span>
                  </div>
                  <div
                    className="mock-ide-window"
                    style={{
                      backgroundColor: customBg,
                      borderColor: `${customPrimary}55`,
                      boxShadow: `0 8px 30px rgba(0,0,0,0.6), 0 0 20px ${customPrimary}25`,
                    }}
                  >
                    {/* Mock Header */}
                    <div
                      className="mock-header"
                      style={{
                        borderBottom: `1px solid ${customPrimary}33`,
                        background: 'rgba(0,0,0,0.25)',
                      }}
                    >
                      <div className="mock-logo">
                        <span className="mock-dot" style={{ background: customPrimary }} />
                        <span style={{ color: '#fff', fontWeight: 700, fontSize: '11px' }}>Full Code</span>
                        <span
                          className="mock-pill"
                          style={{
                            background: `${customPrimary}22`,
                            color: customPrimary,
                            border: `1px solid ${customPrimary}44`,
                          }}
                        >
                          Java
                        </span>
                      </div>
                      <div
                        className="mock-run-btn"
                        style={{
                          background: `linear-gradient(135deg, ${customPrimary}, ${customSecondary})`,
                          color: '#fff',
                        }}
                      >
                        ▶ Run Code
                      </div>
                    </div>

                    {/* Mock Tabs */}
                    <div
                      className="mock-tabs"
                      style={{
                        borderBottom: `1px solid ${customPrimary}25`,
                        background: 'rgba(0,0,0,0.15)',
                      }}
                    >
                      <div
                        className="mock-tab active"
                        style={{
                          background: customBg,
                          borderTop: `2px solid ${customPrimary}`,
                          color: '#fff',
                        }}
                      >
                        Main.java
                      </div>
                      <div className="mock-tab" style={{ color: '#94a3b8' }}>
                        utils.java
                      </div>
                    </div>

                    {/* Mock Code */}
                    <div className="mock-code-area" style={{ fontFamily: 'monospace', fontSize: '11px' }}>
                      <div>
                        <span style={{ color: customSecondary, fontWeight: 600 }}>public class</span>{' '}
                        <span style={{ color: customPrimary, fontWeight: 700 }}>Main</span> &#123;
                      </div>
                      <div style={{ paddingLeft: '16px' }}>
                        <span style={{ color: customSecondary, fontWeight: 600 }}>public static void</span>{' '}
                        <span style={{ color: '#f8fafc' }}>main(String[] args) &#123;</span>
                      </div>
                      <div style={{ paddingLeft: '32px' }}>
                        <span style={{ color: customPrimary }}>System</span>.out.println(
                        <span style={{ color: '#34d399' }}>"Hello from Custom Palette!"</span>);
                      </div>
                      <div style={{ paddingLeft: '16px' }}>&#125;</div>
                      <div>&#125;</div>
                    </div>
                  </div>
                </div>

                {/* Builder Actions Footer */}
                <div className="custom-theme-actions-footer">
                  <div className="footer-left-info">
                    <span className="current-palette-summary">
                      Active Colors: <code style={{ color: customBg }}>{customBg}</code> •{' '}
                      <code style={{ color: customPrimary }}>{customPrimary}</code> •{' '}
                      <code style={{ color: customSecondary }}>{customSecondary}</code>
                    </span>
                  </div>
                  <div className="footer-right-buttons">
                    <button
                      className="btn-cyber-secondary"
                      onClick={handleResetToDefaultTheme}
                      title="Reset theme back to Full Code Dark default"
                    >
                      <RotateCcw size={14} />
                      <span>Reset to Default</span>
                    </button>
                    {localConfig.theme !== 'custom' && (
                      <button
                        className="btn-cyber-secondary reobtain-btn"
                        onClick={handleApplyCustomPalette}
                        title="Reobtain and reactivate your saved 3-color custom theme"
                        style={{
                          borderColor: `${customPrimary}99`,
                          color: 'var(--text-primary)',
                        }}
                      >
                        <Sparkles size={14} style={{ color: customPrimary }} />
                        <span>Reobtain 3-Color Theme</span>
                      </button>
                    )}
                    <button
                      className="btn-cyber-primary apply-custom-btn"
                      onClick={handleApplyCustomPalette}
                      style={{
                        background: `linear-gradient(135deg, ${customPrimary}, ${customSecondary})`,
                        boxShadow: `0 0 16px ${customPrimary}50`,
                      }}
                    >
                      <Sparkles size={15} />
                      <span>{localConfig.theme === 'custom' ? 'Re-Apply 3-Color Theme' : 'Apply 3-Color Theme Live'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* ─── PRESET THEMES GRID ─── */}
              <div className="presets-section-heading">
                <h3>Curated Preset Themes</h3>
                <p>Choose from our hand-crafted, high-contrast theme catalog or select your Custom 3-Color engine:</p>
              </div>

              <div className="themes-selection-grid">
                {THEMES.map((theme) => {
                  const isSelected = localConfig.theme === theme.id;
                  const bg = theme.isCustom ? customBg : theme.bgPreview;
                  const primary = theme.isCustom ? customPrimary : theme.accentPreview;
                  const secondary = theme.isCustom ? customSecondary : theme.secondaryPreview;

                  return (
                    <div
                      key={theme.id}
                      className={`theme-card-option ${isSelected ? 'selected' : ''}`}
                      onClick={() => {
                        if (theme.isCustom) {
                          handleApplyCustomPalette();
                        } else if (theme.isSpecialLiquid) {
                          handleConfigChange('theme', 'liquid-glass');
                          handleConfigChange('liquidGlass', {
                            ...(localConfig.liquidGlass || {
                              liveColorCycle: true,
                              cycleSpeed: 'medium',
                              tintColor: '#38bdf8',
                              secondaryColor: '#a855f7',
                              blurStrength: 28,
                              cornerRadius: 18,
                            }),
                            enabled: true,
                          });
                        } else {
                          handleConfigChange('theme', theme.id);
                          if (localConfig.liquidGlass?.enabled) {
                            handleConfigChange('liquidGlass', { ...localConfig.liquidGlass, enabled: false });
                          }
                        }
                      }}
                    >
                      <div className="theme-card-preview" style={{ background: bg }}>
                        <div className="preview-accent-dot" style={{ background: primary }} />
                        <div className="preview-secondary-dot" style={{ background: secondary }} />
                        {theme.badge && <span className="theme-preview-badge">{theme.badge}</span>}
                      </div>
                      <div className="theme-card-info">
                        <div className="theme-card-title-row">
                          <span className="theme-card-name">{theme.icon} {theme.name}</span>
                          {isSelected && <Check size={14} className="theme-check-icon" />}
                        </div>
                        <p className="theme-card-desc">{theme.description}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* ─── APPLE LIQUID GLASS LIVE STUDIO (Revealed when Apple Liquid Glass is selected or enabled) ─── */}
              {(localConfig.theme === 'liquid-glass' || localConfig.liquidGlass?.enabled) && (
                <div
                  className="custom-theme-builder-card animate-fade-in"
                  style={{
                    marginTop: '18px',
                    border: '1px solid rgba(125, 211, 252, 0.45)',
                    background: 'linear-gradient(135deg, rgba(16, 26, 48, 0.72), rgba(28, 18, 52, 0.68))',
                    backdropFilter: 'blur(24px) saturate(180%)',
                    borderRadius: '18px',
                  }}
                >
                  <div className="custom-theme-builder-header">
                    <div className="card-icon-wrap" style={{ background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.25), rgba(168, 85, 247, 0.25))', border: '1px solid rgba(125, 211, 252, 0.45)', borderRadius: '14px' }}>
                      <Sparkles size={22} style={{ color: '#7dd3fc' }} />
                    </div>
                    <div className="builder-header-text">
                      <div className="builder-title-row">
                        <h3>Apple Liquid Glass Studio</h3>
                        <span className="live-engine-badge">
                          <Sparkles size={11} />
                          <span>Live Color Spectrum</span>
                        </span>
                      </div>
                      <p>
                        Floating rounded Apple-style sidebars, frosted glass panels, and real-time shifting iridescent colors.
                      </p>
                    </div>
                  </div>

                  <div className="settings-form-group" style={{ marginTop: '12px' }}>
                    <div className="form-row">
                      <div className="form-label-col">
                        <span className="setting-title">Live Changing Aurora Colors</span>
                        <span className="setting-desc">Continuously morph glass highlights and ambient mesh colors in real time</span>
                      </div>
                      <div className="form-input-col">
                        <button
                          type="button"
                          className={`btn-toggle-switch ${localConfig.liquidGlass?.liveColorCycle !== false ? 'on' : 'off'}`}
                          onClick={() =>
                            handleConfigChange('liquidGlass', {
                              ...(localConfig.liquidGlass || {}),
                              enabled: true,
                              liveColorCycle: localConfig.liquidGlass?.liveColorCycle === false,
                            })
                          }
                        >
                          <span className="toggle-knob" />
                        </button>
                      </div>
                    </div>

                    {localConfig.liquidGlass?.liveColorCycle !== false && (
                      <div className="form-row">
                        <div className="form-label-col">
                          <span className="setting-title">Color Shift Speed</span>
                          <span className="setting-desc">How smoothly the liquid spectrum transitions</span>
                        </div>
                        <div className="form-input-col" style={{ display: 'flex', gap: '6px' }}>
                          {['slow', 'medium', 'fast'].map((spd) => (
                            <button
                              key={spd}
                              type="button"
                              className="quick-palette-chip"
                              style={{
                                borderColor: (localConfig.liquidGlass?.cycleSpeed || 'medium') === spd ? 'var(--accent-cyan)' : undefined,
                                textTransform: 'capitalize',
                              }}
                              onClick={() =>
                                handleConfigChange('liquidGlass', {
                                  ...(localConfig.liquidGlass || {}),
                                  enabled: true,
                                  cycleSpeed: spd,
                                })
                              }
                            >
                              {spd}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="form-row">
                      <div className="form-label-col">
                        <span className="setting-title">Apple Glass Presets</span>
                        <span className="setting-desc">Instant curated iOS / macOS Liquid Glass color moods</span>
                      </div>
                      <div className="form-input-col" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {[
                          { name: 'iOS 26 Aurora', c1: '#38bdf8', c2: '#a855f7' },
                          { name: 'macOS Tahoe Prism', c1: '#22d3ee', c2: '#f472b6' },
                          { name: 'Aqua Crystal', c1: '#0ea5e9', c2: '#34d399' },
                          { name: 'Sunset Glass', c1: '#fb7185', c2: '#fbbf24' },
                        ].map((p) => (
                          <button
                            key={p.name}
                            type="button"
                            className="quick-palette-chip"
                            onClick={() =>
                              handleConfigChange('liquidGlass', {
                                ...(localConfig.liquidGlass || {}),
                                enabled: true,
                                tintColor: p.c1,
                                secondaryColor: p.c2,
                              })
                            }
                          >
                            <span className="mini-dot" style={{ background: p.c1 }} />
                            <span className="mini-dot" style={{ background: p.c2 }} />
                            <span>{p.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-label-col">
                        <span className="setting-title">Glass Tint Colors</span>
                        <span className="setting-desc">Primary & secondary refraction colors (used directly when Live Shift is off)</span>
                      </div>
                      <div className="form-input-col" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <input
                          type="color"
                          value={localConfig.liquidGlass?.tintColor || '#38bdf8'}
                          onChange={(e) =>
                            handleConfigChange('liquidGlass', {
                              ...(localConfig.liquidGlass || {}),
                              enabled: true,
                              liveColorCycle: false,
                              tintColor: e.target.value,
                            })
                          }
                          title="Primary Liquid Tint"
                        />
                        <input
                          type="color"
                          value={localConfig.liquidGlass?.secondaryColor || '#a855f7'}
                          onChange={(e) =>
                            handleConfigChange('liquidGlass', {
                              ...(localConfig.liquidGlass || {}),
                              enabled: true,
                              liveColorCycle: false,
                              secondaryColor: e.target.value,
                            })
                          }
                          title="Secondary Aurora Tint"
                        />
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-label-col">
                        <span className="setting-title">Frosted Blur Strength ({localConfig.liquidGlass?.blurStrength || 28}px)</span>
                        <span className="setting-desc">Controls backdrop translucency depth across sidebars & panels</span>
                      </div>
                      <div className="form-input-col">
                        <input
                          type="range"
                          min="12"
                          max="42"
                          value={localConfig.liquidGlass?.blurStrength || 28}
                          onChange={(e) =>
                            handleConfigChange('liquidGlass', {
                              ...(localConfig.liquidGlass || {}),
                              enabled: true,
                              blurStrength: Number(e.target.value),
                            })
                          }
                          className="workspace-scale-slider"
                        />
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-label-col">
                        <span className="setting-title">Rounded Sidebar Radius ({localConfig.liquidGlass?.cornerRadius || 18}px)</span>
                        <span className="setting-desc">Apple-style floating corner roundness for sidebars, editor & panels</span>
                      </div>
                      <div className="form-input-col">
                        <input
                          type="range"
                          min="10"
                          max="26"
                          value={localConfig.liquidGlass?.cornerRadius || 18}
                          onChange={(e) =>
                            handleConfigChange('liquidGlass', {
                              ...(localConfig.liquidGlass || {}),
                              enabled: true,
                              cornerRadius: Number(e.target.value),
                            })
                          }
                          className="workspace-scale-slider"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: EDITOR CORE */}
          {activeTab === 'editor' && (
            <div className="settings-section animate-fade-in">
              <div className="section-hero">
                <div className="hero-icon-box">
                  <Code2 size={28} className="hero-icon" />
                </div>
                <div>
                  <h2>Editor Typography & Core Engine</h2>
                  <p>Fine-tune Monaco editor options, font scaling, bracket matching, and layout guides.</p>
                </div>
              </div>

              <div className="settings-form-group">
                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">Global Workspace UI Scale</span>
                    <span className="setting-desc">Zoom and scale the entire IDE interface (editor, panels, sidebars, toolbars)</span>
                  </div>
                  <div className="form-input-col">
                    <div className="workspace-scale-control" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '8px', width: '100%' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', width: 'min(360px, 100%)' }}>
                        <input
                          type="range"
                          min="0.75"
                          max="1.35"
                          step="0.01"
                          value={getWorkspaceScaleValue(localConfig.workspaceUiScale)}
                          onChange={(event) => handleConfigChange('workspaceUiScale', Number(event.target.value))}
                          aria-label="Global Workspace UI scale"
                          aria-valuetext={`${Math.round(getWorkspaceScaleValue(localConfig.workspaceUiScale) * 100)} percent`}
                          className="workspace-scale-slider"
                        />
                        <span className="workspace-scale-value" style={{ fontWeight: 700, minWidth: '48px' }}>
                          {Math.round(getWorkspaceScaleValue(localConfig.workspaceUiScale) * 100)}%
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {[
                          { label: '85% Compact', val: 0.85 },
                          { label: '100% Default', val: 1.0 },
                          { label: '112% Comfortable', val: 1.12 },
                          { label: '125% Large', val: 1.25 },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            className="btn-theme-badge"
                            style={{
                              background: Math.abs(getWorkspaceScaleValue(localConfig.workspaceUiScale) - preset.val) < 0.02
                                ? 'rgba(77, 142, 255, 0.3)'
                                : 'rgba(255, 255, 255, 0.05)',
                              borderColor: Math.abs(getWorkspaceScaleValue(localConfig.workspaceUiScale) - preset.val) < 0.02
                                ? 'var(--accent-cyan)'
                                : 'rgba(255, 255, 255, 0.1)',
                              color: Math.abs(getWorkspaceScaleValue(localConfig.workspaceUiScale) - preset.val) < 0.02
                                ? 'var(--accent-cyan)'
                                : 'var(--text-secondary)',
                              fontSize: '11px',
                              padding: '3px 9px',
                              borderRadius: '4px',
                              cursor: 'pointer',
                            }}
                            onClick={() => handleConfigChange('workspaceUiScale', preset.val)}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">Compiler Font Size</span>
                    <span className="setting-desc">Editor and terminal font size in pixels (12px to 32px)</span>
                  </div>
                  <div className="form-input-col">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          type="button"
                          className="btn-font-step"
                          style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '6px',
                            border: '1px solid var(--border-primary)',
                            background: 'var(--bg-secondary)',
                            color: 'var(--text-primary)',
                            cursor: 'pointer',
                            fontWeight: 700,
                          }}
                          onClick={() => handleConfigChange('fontSize', Math.max(12, (Number(localConfig.fontSize) || 16) - 1))}
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min="12"
                          max="32"
                          value={Number(localConfig.fontSize) || 16}
                          onChange={(e) => handleConfigChange('fontSize', parseInt(e.target.value, 10) || 16)}
                          className="settings-number-input"
                          style={{ width: '70px', textAlign: 'center', fontWeight: 600 }}
                        />
                        <button
                          type="button"
                          className="btn-font-step"
                          style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '6px',
                            border: '1px solid var(--border-primary)',
                            background: 'var(--bg-secondary)',
                            color: 'var(--text-primary)',
                            cursor: 'pointer',
                            fontWeight: 700,
                          }}
                          onClick={() => handleConfigChange('fontSize', Math.min(32, (Number(localConfig.fontSize) || 16) + 1))}
                        >
                          +
                        </button>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>px</span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {[13, 15, 16, 18, 20].map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            className="btn-theme-badge"
                            style={{
                              background: (Number(localConfig.fontSize) || 16) === sz
                                ? 'rgba(77, 142, 255, 0.3)'
                                : 'rgba(255, 255, 255, 0.05)',
                              borderColor: (Number(localConfig.fontSize) || 16) === sz
                                ? 'var(--accent-cyan)'
                                : 'rgba(255, 255, 255, 0.1)',
                              color: (Number(localConfig.fontSize) || 16) === sz
                                ? 'var(--accent-cyan)'
                                : 'var(--text-secondary)',
                              fontSize: '11px',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              cursor: 'pointer',
                            }}
                            onClick={() => handleConfigChange('fontSize', sz)}
                          >
                            {sz}px {sz === 16 ? '(Default)' : ''}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">Compiler Font Family</span>
                    <span className="setting-desc">Coding monospaced font used across editor, terminal, and execution panels</span>
                  </div>
                  <div className="form-input-col">
                    <select
                      value={localConfig.fontFamily || "'JetBrains Mono', monospace"}
                      onChange={(e) => handleConfigChange('fontFamily', e.target.value)}
                      className="settings-select"
                      style={{ minWidth: '260px' }}
                    >
                      <option value="'JetBrains Mono', monospace">JetBrains Mono (Default)</option>
                      <option value="'Fira Code', monospace">Fira Code (Modern Ligatures)</option>
                      <option value="'Source Code Pro', monospace">Source Code Pro (Adobe)</option>
                      <option value="'Roboto Mono', monospace">Roboto Mono (Google)</option>
                      <option value="Menlo, Monaco, monospace">Menlo / Apple Silicon</option>
                      <option value="Consolas, monospace">Consolas (Windows)</option>
                      <option value="'Courier New', monospace">Courier New (Classic)</option>
                      <option value="monospace">System Monospace</option>
                    </select>
                  </div>
                </div>

                {/* Live Typography & Scale Preview Box */}
                <div className="form-row" style={{ marginTop: '4px', marginBottom: '8px' }}>
                  <div className="form-label-col">
                    <span className="setting-title" style={{ color: 'var(--accent-cyan)' }}>Live Code Preview</span>
                    <span className="setting-desc">Real-time test of your font size and family selection</span>
                  </div>
                  <div className="form-input-col" style={{ width: '100%' }}>
                    <div
                      style={{
                        padding: '14px 18px',
                        background: 'var(--bg-primary, #0b1326)',
                        border: '1px solid var(--border-accent, rgba(173, 198, 255, 0.35))',
                        borderRadius: '8px',
                        fontFamily: localConfig.fontFamily || "'JetBrains Mono', monospace",
                        fontSize: `${Number(localConfig.fontSize) || 16}px`,
                        lineHeight: 1.6,
                        color: 'var(--text-primary, #dae2fd)',
                        overflowX: 'auto',
                        boxShadow: 'inset 0 2px 8px rgba(0, 0, 0, 0.4)',
                      }}
                    >
                      <div style={{ color: '#8c909f', fontStyle: 'italic', marginBottom: '4px' }}>
                        {'// Font: ' + (localConfig.fontFamily || 'JetBrains Mono') + ' • Size: ' + (localConfig.fontSize || 16) + 'px'}
                      </div>
                      <div>
                        <span style={{ color: 'var(--accent-cyan, #4cd7f6)', fontWeight: 'bold' }}>public class</span>{' '}
                        <span style={{ color: 'var(--accent-green, #4edea3)', fontWeight: 'bold' }}>FullCodeApp</span> {'{'}
                      </div>
                      <div style={{ paddingLeft: '20px' }}>
                        <span style={{ color: 'var(--accent-purple, #adc6ff)', fontWeight: 'bold' }}>System</span>.out.println(
                        <span style={{ color: 'var(--accent-green, #4edea3)' }}>&quot;⚡ Compiler Typography Active!&quot;</span>
                        );
                      </div>
                      <div>{'}'}</div>
                    </div>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">Tab Size</span>
                    <span className="setting-desc">Indentation width for tabs and spaces</span>
                  </div>
                  <div className="form-input-col">
                    <select
                      value={localConfig.tabSize}
                      onChange={(e) => handleConfigChange('tabSize', parseInt(e.target.value, 10))}
                      className="settings-select"
                    >
                      <option value="2">2 Spaces</option>
                      <option value="4">4 Spaces</option>
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">Suggestions While Typing</span>
                    <span className="setting-desc">Show code completion suggestions as you type</span>
                  </div>
                  <div className="form-input-col">
                    <button
                      type="button"
                      aria-label="Suggestions While Typing"
                      aria-pressed={localConfig.suggestionsWhileTyping !== false}
                      className={`btn-toggle-switch ${localConfig.suggestionsWhileTyping !== false ? 'on' : 'off'}`}
                      onClick={() => handleConfigChange('suggestionsWhileTyping', localConfig.suggestionsWhileTyping === false)}
                    >
                      <span className="switch-thumb" />
                    </button>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">Inline AI Autocomplete (Copilot Ghost Text)</span>
                    <span className="setting-desc">Predictive gray text suggestions as you code. Press Tab to accept.</span>
                  </div>
                  <div className="form-input-col">
                    <button
                      type="button"
                      aria-label="Inline AI Autocomplete"
                      aria-pressed={localConfig.inlineAiAutocomplete !== false}
                      className={`btn-toggle-switch ${localConfig.inlineAiAutocomplete !== false ? 'on' : 'off'}`}
                      onClick={() => handleConfigChange('inlineAiAutocomplete', localConfig.inlineAiAutocomplete === false)}
                    >
                      <span className="switch-thumb" />
                    </button>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">🐾 Coding Pet Companion</span>
                    <span className="setting-desc">Animated pet that moves while you type, rests still when you pause, reacts to clicks, and stores code snippets</span>
                  </div>
                  <div className="form-input-col">
                    <button
                      type="button"
                      aria-label="Coding Pet Companion"
                      aria-pressed={localConfig.codingPet?.enabled !== false}
                      className={`btn-toggle-switch ${localConfig.codingPet?.enabled !== false ? 'on' : 'off'}`}
                      onClick={() =>
                        handleConfigChange('codingPet', {
                          ...(localConfig.codingPet || { petType: 'cat', name: 'Byte' }),
                          enabled: localConfig.codingPet?.enabled === false,
                        })
                      }
                    >
                      <span className="switch-thumb" />
                    </button>
                  </div>
                </div>

                {localConfig.codingPet?.enabled !== false && (
                  <>
                    <div className="form-row">
                      <div className="form-label-col">
                        <span className="setting-title">Pet Companion Character</span>
                        <span className="setting-desc">Choose your coding buddy & animation style</span>
                      </div>
                      <div className="form-input-col" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {[
                          { id: 'cat', label: '🐱 Pixel Cat' },
                          { id: 'fox', label: '🦊 Cyber Fox' },
                          { id: 'dog', label: '🐶 Shiba Dog' },
                          { id: 'duck', label: '🦆 Astro Duck' },
                          { id: 'bot', label: '🤖 Mini Bot' },
                        ].map((pet) => (
                          <button
                            key={pet.id}
                            type="button"
                            className="btn-theme-badge"
                            style={{
                              background:
                                (localConfig.codingPet?.petType || 'cat') === pet.id
                                  ? 'rgba(77, 142, 255, 0.3)'
                                  : undefined,
                              borderColor:
                                (localConfig.codingPet?.petType || 'cat') === pet.id
                                  ? '#adc6ff'
                                  : undefined,
                            }}
                            onClick={() =>
                              handleConfigChange('codingPet', {
                                ...(localConfig.codingPet || { enabled: true, name: 'Byte' }),
                                petType: pet.id,
                              })
                            }
                          >
                            {pet.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-label-col">
                        <span className="setting-title">Pet Name</span>
                        <span className="setting-desc">Displayed in your pet's snippet pocket</span>
                      </div>
                      <div className="form-input-col">
                        <input
                          type="text"
                          className="settings-input"
                          maxLength={18}
                          value={localConfig.codingPet?.name ?? 'Byte'}
                          onChange={(e) =>
                            handleConfigChange('codingPet', {
                              ...(localConfig.codingPet || { enabled: true, petType: 'cat' }),
                              name: e.target.value,
                            })
                          }
                          placeholder="Byte"
                          style={{ maxWidth: '180px' }}
                        />
                      </div>
                    </div>
                  </>
                )}

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">Minimap</span>
                    <span className="setting-desc">Display code overview on the right side</span>
                  </div>
                  <div className="form-input-col">
                    <button
                      className={`btn-toggle-switch ${localConfig.minimap ? 'on' : 'off'}`}
                      onClick={() => handleConfigChange('minimap', !localConfig.minimap)}
                    >
                      <span className="switch-thumb" />
                    </button>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">Word Wrap</span>
                    <span className="setting-desc">Wrap long code lines inside the viewport</span>
                  </div>
                  <div className="form-input-col">
                    <button
                      className={`btn-toggle-switch ${localConfig.wordWrap ? 'on' : 'off'}`}
                      onClick={() => handleConfigChange('wordWrap', !localConfig.wordWrap)}
                    >
                      <span className="switch-thumb" />
                    </button>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">Move Terminal Position</span>
                    <span className="setting-desc">Choose whether the compiler terminal docks at the bottom of the editor or on the right side</span>
                  </div>
                  <div className="form-input-col">
                    <select
                      value={localConfig.terminalPosition || 'bottom'}
                      onChange={(e) => handleConfigChange('terminalPosition', e.target.value)}
                      className="settings-select"
                    >
                      <option value="bottom">Bottom Dock (Default)</option>
                      <option value="right">Right Side Dock</option>
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">Test Suite & Stress Tester</span>
                    <span className="setting-desc">Batch I/O runner, character diff comparisons, and edge-case generator</span>
                  </div>
                  <div className="form-input-col">
                    <button
                      type="button"
                      className="settings-action-btn"
                      onClick={() => {
                        dispatch({ type: 'NAVIGATE_PAGE', payload: 'test-suite' });
                        window.location.hash = '#/test-suite';
                      }}
                      style={{
                        padding: '6px 14px',
                        fontSize: '12px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        background: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-primary)',
                        cursor: 'pointer',
                      }}
                    >
                      Open Stress Tester 🧪
                    </button>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">Interactive DSA Visualizer</span>
                    <span className="setting-desc">Visual execution tree, call stack frames, and dynamic memory allocations</span>
                  </div>
                  <div className="form-input-col">
                    <button
                      type="button"
                      className="settings-action-btn"
                      onClick={() => {
                        dispatch({ type: 'NAVIGATE_PAGE', payload: 'editor' });
                        window.dispatchEvent(new CustomEvent('open-dsa-visualizer'));
                      }}
                      style={{
                        padding: '6px 14px',
                        fontSize: '12px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        background: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-primary)',
                        cursor: 'pointer',
                      }}
                    >
                      Launch Visualizer 🧠
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: AI & DIAGNOSTICS */}
          {activeTab === 'ai' && (
            <div className="settings-section animate-fade-in">
              <div className="section-hero">
                <div className="hero-icon-box bot-box">
                  <Bot size={28} className="hero-icon" />
                </div>
                <div>
                  <h2>AI Code Intelligence & Real-time Diagnostics</h2>
                  <p>Configure automated syntax error squiggles, heuristic file concept tags, and AI dry-run models.</p>
                </div>
              </div>

              <div className="settings-form-group">
                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">AI Provider</span>
                    <span className="setting-desc">Choose the built-in assistant or live Gemini-powered Lucia</span>
                  </div>
                  <div className="form-input-col">
                    <select
                      value={localConfig.aiProvider || 'gemini'}
                      onChange={(e) => handleConfigChange('aiProvider', e.target.value)}
                      className="settings-select"
                    >
                      <option value="gemini">Lucia AI (Gemini Flash with High-Demand Auto-Failover)</option>
                      <option value="mock">Built-in Lucia (offline / no API key)</option>
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">Gemini API Key</span>
                    <span className="setting-desc">Optional personal key for this browser. For shared access across devices, configure GEMINI_API_KEY on the backend server.</span>
                  </div>
                  <div className="form-input-col lucia-field-control lucia-key-control">
                    <input
                      type={apiKeyVisible ? 'text' : 'password'}
                      className="settings-text-input"
                      value={localConfig.geminiApiKey || ''}
                      onChange={(event) => handleConfigChange('geminiApiKey', event.target.value)}
                      placeholder="Paste your Gemini API key"
                      autoComplete="new-password"
                      aria-label="Gemini API key"
                    />
                    <button type="button" className="lucia-key-visibility" onClick={() => setApiKeyVisible((visible) => !visible)} aria-label={apiKeyVisible ? 'Hide Gemini API key' : 'Show Gemini API key'}>
                      {apiKeyVisible ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <div className="lucia-connection-message">
                  Gemini API usage may have a free tier and rate limits; availability depends on Google’s current account and model quotas. The key is stored in browser local storage, so use a restricted key and rotate it if it was shared publicly.
                </div>

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">Gemini Connection</span>
                  <span className="setting-desc">Check the personal key or the shared backend Gemini key</span>
                  </div>
                  <div className="form-input-col lucia-field-control">
                  <button type="button" className="settings-action-btn lucia-test-btn" onClick={handleTestGeminiConnection}>
                      Test Gemini Connection
                    </button>
                  </div>
                </div>
                {geminiConnectionStatus && (
                  <div className="lucia-connection-message" role="status">{geminiConnectionStatus}</div>
                )}

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">Lucia Response Style</span>
                    <span className="setting-desc">Prefer short answers and code-first replies for code requests</span>
                  </div>
                  <div className="form-input-col">
                    <select
                      value={localConfig.luciaResponseStyle || 'code-first'}
                      onChange={(event) => handleConfigChange('luciaResponseStyle', event.target.value)}
                      className="settings-select"
                      aria-label="Lucia response style"
                    >
                      <option value="code-first">Concise · code first</option>
                      <option value="balanced">Brief · balanced</option>
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">AI Explanation Style</span>
                    <span className="setting-desc">Controls format for code breakdown</span>
                  </div>
                  <div className="form-input-col">
                    <select
                      value={localConfig.explanationStyle || 'execution_trace'}
                      onChange={(e) => handleConfigChange('explanationStyle', e.target.value)}
                      className="settings-select"
                    >
                      <option value="execution_trace">Execution Trace & Memory Mechanics (Practical)</option>
                      <option value="summary">High-Level Architectural Overview</option>
                      <option value="beginner">Beginner Walkthrough with Gotchas</option>
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">Real-Time Monaco Error Squiggles</span>
                    <span className="setting-desc">Draws red wavy underlines & gutter indicators while typing</span>
                  </div>
                  <div className="form-input-col">
                    <span className="status-badge-active">Always Active ⚡</span>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">AI File Hover Glance Tags</span>
                    <span className="setting-desc">Detects concepts (OOP, Recursion, DP) and reveals hover cards</span>
                  </div>
                  <div className="form-input-col">
                    <span className="status-badge-active">Always Active ⚡</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* AI customization */}
          {activeTab === 'ai-chat' && (
            <div className="settings-section animate-fade-in">
              <div className="section-hero">
                <div className="hero-icon-box bot-box"><BrainCircuit size={28} className="hero-icon" /></div>
                <div><h2>Customize AI</h2><p>Personalize the assistant used across chat, code help, debugging, and hints.</p></div>
              </div>
              <div className="form-row">
                <div className="form-label-col"><span className="setting-title">Assistant name</span><span className="setting-desc">Choose the name shown in Lucia chat.</span></div>
                <div className="form-input-col"><input className="settings-text-input" maxLength={40} value={localConfig.aiAssistantName || 'Lucia'} onChange={(e) => handleConfigChange('aiAssistantName', e.target.value)} placeholder="Lucia" /></div>
              </div>
              <div className="form-row">
                <div className="form-label-col"><span className="setting-title">Conversation mode</span><span className="setting-desc">Set the default focus for all AI actions.</span></div>
                <div className="form-input-col"><select className="settings-select" value={localConfig.aiConversationMode || 'code'} onChange={(e) => handleConfigChange('aiConversationMode', e.target.value)}><option value="code">Code focused</option><option value="general">General conversation</option></select></div>
              </div>
              <div className="form-row">
                <div className="form-label-col"><span className="setting-title">Tone</span><span className="setting-desc">Choose how the assistant speaks.</span></div>
                <div className="form-input-col"><select className="settings-select" value={localConfig.aiTone || 'friendly'} onChange={(e) => handleConfigChange('aiTone', e.target.value)}><option value="friendly">Friendly</option><option value="professional">Professional</option><option value="direct">Direct</option></select></div>
              </div>
              <div className="form-row">
                <div className="form-label-col"><span className="setting-title">Answer detail</span><span className="setting-desc">Set the usual depth of AI answers.</span></div>
                <div className="form-input-col"><select className="settings-select" value={localConfig.aiDetailLevel || 'balanced'} onChange={(e) => handleConfigChange('aiDetailLevel', e.target.value)}><option value="concise">Concise</option><option value="balanced">Balanced</option><option value="detailed">Detailed</option></select></div>
              </div>
              <div className="form-row">
                <div className="form-label-col"><span className="setting-title">Teaching level</span><span className="setting-desc">Choose the assumed programming experience.</span></div>
                <div className="form-input-col"><select className="settings-select" value={localConfig.aiTeachingLevel || 'adaptive'} onChange={(e) => handleConfigChange('aiTeachingLevel', e.target.value)}><option value="adaptive">Adapt to the question</option><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></div>
              </div>
              <div className="form-row">
                <div className="form-label-col"><span className="setting-title">Response format</span><span className="setting-desc">Choose Markdown formatting or plain text.</span></div>
                <div className="form-input-col"><select className="settings-select" value={localConfig.aiResponseFormat || 'markdown'} onChange={(e) => handleConfigChange('aiResponseFormat', e.target.value)}><option value="markdown">Markdown</option><option value="plain">Plain text</option></select></div>
              </div>
              <div className="form-row">
                <div className="form-label-col"><span className="setting-title">Custom instructions</span><span className="setting-desc">Preferences followed by AI responses. Maximum 1,200 characters.</span></div>
                <div className="form-input-col"><textarea className="settings-text-input" maxLength={1200} rows={6} value={localConfig.aiCustomInstructions || ''} onChange={(e) => handleConfigChange('aiCustomInstructions', e.target.value)} placeholder="For example: explain concepts for a beginner, use Java examples, and keep answers concise." /><small>{(localConfig.aiCustomInstructions || '').length}/1200</small></div>
              </div>
              <div className="lucia-connection-message">These preferences are saved automatically and used by AI-powered chat, explanations, error help, input generation, and hints.</div>
            </div>
          )}

          {/* TAB 6: SECURITY & STORAGE */}
          {activeTab === 'security' && (
            <div className="settings-section animate-fade-in">
              <div className="section-hero">
                <div className="hero-icon-box shield-box">
                  <Shield size={28} className="hero-icon" />
                </div>
                <div>
                  <h2>Security, Data & Browser Quota</h2>
                  <p>Manage file lock pins, multi-user workspace isolation, and local storage limits.</p>
                </div>
              </div>

              <div className="vault-security-card animate-scale-in">
                <div className="vault-card-header">
                  <div className="vault-header-title">
                    <div className="card-icon-wrap vault-icon-wrap">
                      <KeyRound size={22} />
                    </div>
                    <div>
                      <h3>Item Password Protection & Encryption Vault</h3>
                      <p className="vault-subtitle">
                        Lock individual files, folders, or subject notebooks with a secret password. Contents are encrypted using AES-GCM and remain protected even during live room broadcasts and workspace sharing.
                      </p>
                    </div>
                  </div>

                  <div className="vault-subtabs">
                    <button
                      className={`vault-tab-btn ${lockSubTab === 'files' ? 'active' : ''}`}
                      onClick={() => setLockSubTab('files')}
                    >
                      <FileCode size={14} />
                      <span>Files ({files.length})</span>
                    </button>
                    <button
                      className={`vault-tab-btn ${lockSubTab === 'folders' ? 'active' : ''}`}
                      onClick={() => setLockSubTab('folders')}
                    >
                      <Folder size={14} />
                      <span>Folders ({folders?.length || 0})</span>
                    </button>
                    <button
                      className={`vault-tab-btn ${lockSubTab === 'notebooks' ? 'active' : ''}`}
                      onClick={() => setLockSubTab('notebooks')}
                    >
                      <GraduationCap size={14} />
                      <span>Workspaces & Notebooks ({savedNotebooks.length})</span>
                    </button>
                  </div>
                </div>

                <div className="vault-items-list">
                  {lockSubTab === 'files' && (
                    <div className="vault-table">
                      {files.map((file) => {
                        const isLocked = Boolean(file.isLocked || securityLocks?.files?.[file.id]?.locked);
                        const fileLang = (typeof file.language === 'object' ? file.language?.name : file.language) || 'Plain text';
                        return (
                          <div key={file.id} className="vault-row">
                            <div className="vault-row-left">
                              <FileCode size={16} className={isLocked ? 'vault-icon-locked' : 'vault-icon-normal'} />
                              <div className="vault-row-meta">
                                <span className="vault-item-name">{file.name}</span>
                                <span className="vault-item-sub">
                                  {fileLang} • {(file.content?.length || 0)} chars
                                </span>
                              </div>
                            </div>

                            <div className="vault-row-right">
                              {isLocked ? (
                                <span className="badge-locked">
                                  <Lock size={12} />
                                  <span>AES-GCM Encrypted</span>
                                </span>
                              ) : (
                                <span className="badge-unlocked">
                                  <Unlock size={12} />
                                  <span>Unlocked</span>
                                </span>
                              )}

                              {isLocked ? (
                                <button
                                  className="btn-vault-action unlock"
                                  onClick={() => handleOpenLockModal('file', file, 'unlock')}
                                >
                                  <Unlock size={13} />
                                  <span>Unlock / Decrypt</span>
                                </button>
                              ) : (
                                <button
                                  className="btn-vault-action lock"
                                  onClick={() => handleOpenLockModal('file', file, 'lock')}
                                >
                                  <Lock size={13} />
                                  <span>Lock with Password</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {lockSubTab === 'folders' && (
                    <div className="vault-table">
                      {(folders || []).length === 0 ? (
                        <div className="vault-empty-text">No folders created in the current workspace.</div>
                      ) : (
                        (folders || []).map((folder, fIdx) => {
                          const fName = typeof folder === 'string' ? folder : (folder?.name || `folder_${fIdx}`);
                          const fId = typeof folder === 'string' ? folder : (folder?.id || fName);
                          const isLocked = Boolean(securityLocks?.folders?.[fId]?.locked);
                          const folderObj = typeof folder === 'string' ? { id: fId, name: fName } : folder;
                          return (
                            <div key={fId} className="vault-row">
                              <div className="vault-row-left">
                                <Folder size={16} className={isLocked ? 'vault-icon-locked' : 'vault-icon-normal'} />
                                <div className="vault-row-meta">
                                  <span className="vault-item-name">{fName}</span>
                                  <span className="vault-item-sub">Folder: {fName}</span>
                                </div>
                              </div>

                              <div className="vault-row-right">
                                {isLocked ? (
                                  <span className="badge-locked">
                                    <Lock size={12} />
                                    <span>Folder Locked</span>
                                  </span>
                                ) : (
                                  <span className="badge-unlocked">
                                    <Unlock size={12} />
                                    <span>Unlocked</span>
                                  </span>
                                )}

                                {isLocked ? (
                                  <button
                                    className="btn-vault-action unlock"
                                    onClick={() => handleOpenLockModal('folder', folderObj, 'unlock')}
                                  >
                                    <Unlock size={13} />
                                    <span>Unlock Folder</span>
                                  </button>
                                ) : (
                                  <button
                                    className="btn-vault-action lock"
                                    onClick={() => handleOpenLockModal('folder', folderObj, 'lock')}
                                  >
                                    <Lock size={13} />
                                    <span>Lock with Password</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {lockSubTab === 'notebooks' && (
                    <div className="vault-table">
                      {savedNotebooks.length === 0 ? (
                        <div className="vault-empty-text">No saved workspaces or subject notebooks found.</div>
                      ) : (
                        savedNotebooks.map((nb) => {
                          const isLocked = Boolean(
                            securityLocks?.notebooks?.[nb.id]?.locked ||
                            securityLocks?.notebooks?.[nb.title]?.locked ||
                            securityLocks?.notebooks?.[nb.name]?.locked ||
                            (nb.workspaceId && securityLocks?.notebooks?.[nb.workspaceId]?.locked)
                          );
                          const displayName = nb.name || nb.title || 'Workspace';
                          const fileCount = nb.filesCount ?? nb.files?.length ?? 0;
                          const badgeText = nb.badge || (nb.type === 'workspace' ? 'Workspace' : 'Notebook');

                          return (
                            <div key={nb.id} className="vault-row">
                              <div className="vault-row-left">
                                <GraduationCap size={16} className={isLocked ? 'vault-icon-locked' : 'vault-icon-normal'} />
                                <div className="vault-row-meta">
                                  <span className="vault-item-name">{displayName}</span>
                                  <span className="vault-item-sub">
                                    {badgeText} • {fileCount} {fileCount === 1 ? 'file' : 'files'}
                                  </span>
                                </div>
                              </div>

                              <div className="vault-row-right">
                                {isLocked ? (
                                  <span className="badge-locked">
                                    <Lock size={12} />
                                    <span>Locked</span>
                                  </span>
                                ) : (
                                  <span className="badge-unlocked">
                                    <Unlock size={12} />
                                    <span>Unlocked</span>
                                  </span>
                                )}

                                {isLocked ? (
                                  <button
                                    className="btn-vault-action unlock"
                                    onClick={() => handleOpenLockModal('notebook', nb, 'unlock')}
                                  >
                                    <Unlock size={13} />
                                    <span>Unlock</span>
                                  </button>
                                ) : (
                                  <button
                                    className="btn-vault-action lock"
                                    onClick={() => handleOpenLockModal('notebook', nb, 'lock')}
                                  >
                                    <Lock size={13} />
                                    <span>Lock with Password</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="settings-cards-grid">
                <div className="feature-card">
                  <div className="card-top">
                    <div className="card-icon-wrap">
                      <HardDrive size={20} />
                    </div>
                    <div>
                      <h3>Browser Storage Quota</h3>
                      <p>
                        {storageInfo
                          ? `${storageInfo.usageFormatted || '0 KB'} used of ${storageInfo.quotaFormatted || 'Unlimited'} quota`
                          : 'Checking quota...'}
                      </p>
                    </div>
                  </div>
                  <div className="card-action-bar">
                    <button className="btn-cyber-secondary" onClick={() => requestPersistentStorage()}>
                      Request Persistent Storage
                    </button>
                    <span className="card-stats-text">Prevents browser cache evictions</span>
                  </div>
                </div>

                <div className="feature-card danger-card">
                  <div className="card-top">
                    <div className="card-icon-wrap danger-wrap">
                      <Trash2 size={20} />
                    </div>
                    <div>
                      <h3>Factory Reset Workspace</h3>
                      <p>Wipes all files, folders, and local storage keys, restoring default starter templates.</p>
                    </div>
                  </div>
                  <div className="card-action-bar">
                    <button
                      className="btn-danger"
                      onClick={() => {
                        if (window.confirm('Reset all files and preferences? This cannot be undone!')) {
                          localStorage.clear();
                          window.location.reload();
                        }
                      }}
                    >
                      Clear & Reset Everything
                    </button>
                  </div>
                </div>
              </div>

              {/* Password Encryption / Decryption Modal */}
              {lockModal && (
                <div className="modal-overlay" onClick={() => setLockModal(null)}>
                  <div className="vault-modal-content animate-scale-in" onClick={(e) => e.stopPropagation()}>
                    <div className="vault-modal-header">
                      <div className="vault-modal-icon">
                        {lockModal.mode === 'lock' ? <Lock size={20} /> : <Unlock size={20} />}
                      </div>
                      <div>
                        <h3>
                          {lockModal.mode === 'lock' ? 'Lock & Encrypt Item' : 'Unlock & Decrypt Item'}
                        </h3>
                        <p className="vault-modal-sub">
                          {lockModal.item?.name || lockModal.item?.title || (typeof lockModal.item === 'string' ? lockModal.item : 'Item')}
                        </p>
                      </div>
                    </div>

                    <div className="vault-modal-body">
                      {lockModal.mode === 'lock' && (
                        <div className="vault-security-notice">
                          <ShieldCheck size={16} className="notice-icon" />
                          <span>
                            This item will be encrypted using AES-GCM. You will need this password to view or edit the contents.
                          </span>
                        </div>
                      )}

                      <div className="vault-input-group">
                        <label>Secret Password / PIN</label>
                        <input
                          type="password"
                          className="vault-password-input"
                          placeholder="Enter secret password..."
                          value={lockPassword}
                          onChange={(e) => setLockPassword(e.target.value)}
                          autoFocus
                        />
                      </div>

                      {lockModal.mode === 'lock' && (
                        <div className="vault-input-group">
                          <label>Confirm Password</label>
                          <input
                            type="password"
                            className="vault-password-input"
                            placeholder="Confirm secret password..."
                            value={lockConfirmPassword}
                            onChange={(e) => setLockConfirmPassword(e.target.value)}
                          />
                        </div>
                      )}

                      {lockError && <div className="vault-error-msg">{lockError}</div>}
                    </div>

                    <div className="vault-modal-actions">
                      <button
                        className="btn-cyber-secondary"
                        onClick={() => setLockModal(null)}
                      >
                        Cancel
                      </button>
                      <button
                        className="btn-vault-confirm"
                        onClick={handleConfirmLockAction}
                      >
                        {lockModal.mode === 'lock' ? 'Lock & Encrypt' : 'Verify & Unlock'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB: DATABASE & JDBC */}
          {activeTab === 'database' && (
            <div className="settings-section animate-fade-in">
              <div className="section-hero">
                <div className="hero-icon-box">
                  <Database size={28} className="hero-icon" />
                </div>
                <div>
                  <h2>Local Database & Java JDBC Settings</h2>
                  <p>Connect your existing local MySQL database and manage JDBC driver JARs for running Java JDBC projects on the macOS app.</p>
                </div>
              </div>

              <div className="settings-form-group">
                <form onSubmit={handleConnectLocalDbSettings}>
                  <div className="form-row">
                    <div className="form-label-col">
                      <span className="setting-title">MySQL Host & Port</span>
                      <span className="setting-desc">Address of your local or network MySQL server</span>
                    </div>
                    <div className="form-input-col" style={{ display: 'flex', gap: '8px' }}>
                      <input
                        className="settings-text-input"
                        value={localDbForm.host}
                        onChange={(e) => setLocalDbForm({ ...localDbForm, host: e.target.value })}
                        placeholder="127.0.0.1"
                      />
                      <input
                        className="settings-number-input"
                        style={{ width: '90px' }}
                        value={localDbForm.port}
                        onChange={(e) => setLocalDbForm({ ...localDbForm, port: e.target.value })}
                        placeholder="3306"
                      />
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="form-label-col">
                      <span className="setting-title">Username & Password</span>
                      <span className="setting-desc">Credentials for connecting to your local MySQL server</span>
                    </div>
                    <div className="form-input-col" style={{ display: 'flex', gap: '8px' }}>
                      <input
                        className="settings-text-input"
                        value={localDbForm.user}
                        onChange={(e) => setLocalDbForm({ ...localDbForm, user: e.target.value })}
                        placeholder="root"
                      />
                      <input
                        type="password"
                        className="settings-text-input"
                        value={localDbForm.password}
                        onChange={(e) => setLocalDbForm({ ...localDbForm, password: e.target.value })}
                        placeholder="Password"
                      />
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="form-label-col">
                      <span className="setting-title">Database Name</span>
                      <span className="setting-desc">Existing schema/database name (e.g. hr, ecommerce, college)</span>
                    </div>
                    <div className="form-input-col" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <input
                        className="settings-text-input"
                        value={localDbForm.database}
                        onChange={(e) => setLocalDbForm({ ...localDbForm, database: e.target.value })}
                        placeholder="hr"
                      />
                      <button
                        type="submit"
                        disabled={localDbStatus.busy}
                        className="btn-done-primary"
                        style={{ whiteSpace: 'nowrap' }}
                      >
                        {localDbStatus.busy ? 'Connecting…' : 'Connect & Test'}
                      </button>
                    </div>
                  </div>
                </form>

                <div className="form-row">
                  <div className="form-label-col">
                    <span className="setting-title">Java JDBC Driver JARs</span>
                    <span className="setting-desc">Auto-included on javac/java classpath when running Java projects on macOS</span>
                  </div>
                  <div className="form-input-col" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {['mysql', 'sqlite', 'postgres'].map((drv) => (
                        <button
                          key={drv}
                          type="button"
                          disabled={localDbStatus.busy}
                          className="btn-cyber-secondary"
                          onClick={() => handleInstallJdbcFromSettings(drv)}
                          style={{ textTransform: 'uppercase', fontSize: '11.5px', padding: '6px 12px' }}
                        >
                          + Install {drv} JDBC JAR
                        </button>
                      ))}
                      <button
                        type="button"
                        className="btn-cyber-secondary"
                        onClick={() => {
                          const javaCode = `import java.sql.*;\n\npublic class JdbcDemo {\n  public static void main(String[] args) {\n    String url = "jdbc:mysql://${localDbForm.host}:${localDbForm.port}/${localDbForm.database}";\n    String user = "${localDbForm.user}";\n    String password = "${localDbForm.password}";\n\n    try (Connection conn = DriverManager.getConnection(url, user, password);\n         Statement stmt = conn.createStatement();\n         ResultSet rs = stmt.executeQuery("SHOW TABLES")) {\n      System.out.println("Connected to MySQL via JDBC!");\n      while (rs.next()) {\n        System.out.println("Table: " + rs.getString(1));\n      }\n    } catch (SQLException e) {\n      e.printStackTrace();\n    }\n  }\n}\n`;
                          handleAddFile('JdbcDemo.java', javaCode);
                          dispatch({ type: 'NAVIGATE_PAGE', payload: 'editor' });
                        }}
                        style={{ fontSize: '11.5px', padding: '6px 12px', color: '#4edea3', borderColor: 'rgba(78,222,163,0.4)' }}
                      >
                        Create JdbcDemo.java
                      </button>
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                      Installed JARs: {localDbStatus.jars.length > 0 ? localDbStatus.jars.join(', ') : 'None yet (click Install above)'}
                    </div>
                    {localDbStatus.message && (
                      <div style={{ fontSize: '12px', padding: '8px 10px', borderRadius: '6px', background: 'rgba(255,255,255,0.05)' }}>
                        {localDbStatus.message}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: GIT & GITHUB */}
          {activeTab === 'git' && (
            <div className="settings-section animate-fade-in">
              <div className="section-hero">
                <h2>Git & Remote Repository</h2>
                <p>Configure credentials and repository links for pulling and pushing your workspace directly to GitHub.</p>
              </div>

              <div className="settings-cards-grid">
                {/* Full Git Studio Quick Card */}
                <div className="feature-card highlight-card">
                  <div className="card-top">
                    <div className="card-icon-wrap" style={{ background: 'color-mix(in srgb, #f43f5e 12%, transparent)', color: '#f43f5e' }}>
                      <FolderGit2 size={22} />
                    </div>
                    <div className="card-info">
                      <h3>Dedicated Git Studio</h3>
                      <p>
                        A complete Source Control page is available with file staging, branch switching, commit logs, and 1-click Push & Pull for both empty and existing repositories.
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                    <button
                      type="button"
                      className="btn-done-primary"
                      onClick={() => dispatch({ type: 'NAVIGATE_PAGE', payload: 'git' })}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                    >
                      <FolderGit2 size={15} />
                      Open Full Git Studio
                    </button>
                  </div>
                </div>

                {/* Git Credentials & Repo Config */}
                <div className="feature-card">
                  <div className="card-top">
                    <div className="card-icon-wrap" style={{ background: 'color-mix(in srgb, var(--accent-cyan) 12%, transparent)', color: 'var(--accent-cyan)' }}>
                      <KeyRound size={22} />
                    </div>
                    <div className="card-info">
                      <h3>Repository & Authentication</h3>
                      <p>Settings saved here are automatically synced with the Git Studio and stored securely in local browser storage.</p>
                    </div>
                  </div>

                  <div className="settings-git-form">
                    <div className="settings-git-field">
                      <label>GitHub Repository URL</label>
                      <input
                        type="text"
                        className="settings-git-input"
                        placeholder="https://github.com/username/repository.git"
                        value={gitConfig.repoUrl}
                        onChange={(e) => setGitConfig({ ...gitConfig, repoUrl: e.target.value })}
                      />
                      <span className="settings-git-hint">Works with brand-new empty repositories or existing repositories.</span>
                    </div>

                    <div className="settings-git-field">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <label>Personal Access Token (Classic or Fine-Grained)</label>
                        <a
                          href="https://github.com/settings/tokens/new?scopes=repo"
                          target="_blank"
                          rel="noreferrer"
                          className="settings-git-link"
                        >
                          Generate token on GitHub <ExternalLink size={12} style={{ display: 'inline', verticalAlign: 'middle', marginLeft: '3px' }} />
                        </a>
                      </div>
                      <div className="settings-git-input-wrap">
                        <input
                          type={gitTokenVisible ? 'text' : 'password'}
                          className="settings-git-input"
                          placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                          value={gitConfig.token}
                          onChange={(e) => setGitConfig({ ...gitConfig, token: e.target.value })}
                        />
                        <button
                          type="button"
                          className="settings-git-toggle-btn"
                          onClick={() => setGitTokenVisible(!gitTokenVisible)}
                          title={gitTokenVisible ? 'Hide token' : 'Show token'}
                        >
                          {gitTokenVisible ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                      <span className="settings-git-hint">Requires <code>repo</code> scope to push code and create commits.</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                      <div className="settings-git-field">
                        <label>Target Branch</label>
                        <input
                          type="text"
                          className="settings-git-input"
                          placeholder="main"
                          value={gitConfig.branch}
                          onChange={(e) => setGitConfig({ ...gitConfig, branch: e.target.value })}
                        />
                      </div>

                      <div className="settings-git-field">
                        <label>Author / Committer Name</label>
                        <input
                          type="text"
                          className="settings-git-input"
                          placeholder="Your Name"
                          value={gitConfig.authorName}
                          onChange={(e) => setGitConfig({ ...gitConfig, authorName: e.target.value })}
                        />
                      </div>

                      <div className="settings-git-field">
                        <label>Author / Committer Email</label>
                        <input
                          type="text"
                          className="settings-git-input"
                          placeholder="you@example.com"
                          value={gitConfig.authorEmail}
                          onChange={(e) => setGitConfig({ ...gitConfig, authorEmail: e.target.value })}
                        />
                      </div>
                    </div>

                    {gitStatus && (
                      <div className={`settings-git-status-banner ${gitStatus.ok ? 'success' : 'error'}`}>
                        {gitStatus.ok ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                        <span>{gitStatus.msg}</span>
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginTop: '8px' }}>
                      <button
                        type="button"
                        className="btn-done-primary"
                        onClick={handleSaveGit}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        {gitSaved ? <Check size={15} /> : null}
                        {gitSaved ? 'Saved!' : 'Save Credentials'}
                      </button>

                      <button
                        type="button"
                        className="btn-cyber-secondary"
                        onClick={handleTestGit}
                        disabled={gitTesting}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        {gitTesting ? 'Testing...' : 'Test Connection'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: INCOGNITO EPHEMERAL MODE */}
          {activeTab === 'incognito' && (
            <div className="settings-section animate-fade-in">
              <div className="section-hero">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <Glasses size={28} style={{ color: '#c084fc' }} />
                  <div>
                    <h2>Incognito Mode (Ephemeral Workspace)</h2>
                    <p>Work privately without leaving traces. Data is never saved to disk and vanishes automatically on refresh.</p>
                  </div>
                </div>
              </div>

              <div className="settings-cards-grid">
                {/* Main Toggle Banner Card */}
                <div className={`feature-card ${incognitoMode ? 'highlight-card' : ''}`} style={incognitoMode ? { borderColor: 'rgba(192, 132, 252, 0.5)', background: 'linear-gradient(145deg, rgba(24, 18, 43, 0.9) 0%, rgba(13, 17, 23, 0.95) 100%)' } : {}}>
                  <div className="card-top">
                    <div className="card-icon-wrap" style={{ background: 'rgba(192, 132, 252, 0.18)', color: '#c084fc' }}>
                      {incognitoMode ? <Ghost size={24} /> : <Glasses size={24} />}
                    </div>
                    <div className="card-info" style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                        <h3 style={{ margin: 0 }}>
                          {incognitoMode ? 'Incognito Mode is Currently ACTIVE' : 'Enable Incognito Ephemeral Mode'}
                        </h3>
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 'bold',
                            padding: '2px 8px',
                            borderRadius: '12px',
                            background: incognitoMode ? 'rgba(192, 132, 252, 0.25)' : 'rgba(255, 255, 255, 0.08)',
                            color: incognitoMode ? '#e9d5ff' : 'var(--text-muted)',
                            border: '1px solid rgba(192, 132, 252, 0.35)',
                          }}
                        >
                          {incognitoMode ? '🕶️ Vanish on Refresh' : '○ Disabled'}
                        </span>
                      </div>
                      <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '13px', lineHeight: 1.5 }}>
                        {incognitoMode
                          ? 'Zero data is written to disk. Any code edits, added files, and terminal logs will vanish completely the moment you refresh the page or close your browser.'
                          : 'Standard auto-save is currently enabled. All code files, history snapshots, and configurations are preserved in local browser storage.'}
                      </p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginTop: '16px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-done-primary"
                      onClick={() => handleToggleIncognitoMode()}
                      style={{
                        background: incognitoMode ? '#c084fc' : 'var(--accent-cyan)',
                        color: '#000',
                        fontWeight: 'bold',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <Glasses size={16} />
                      {incognitoMode ? 'Turn OFF Incognito Mode' : 'Turn ON Incognito Mode'}
                    </button>

                    {incognitoMode && (
                      <button
                        type="button"
                        className="btn-cyber-secondary"
                        onClick={handleVanishIncognitoData}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#f87171', borderColor: 'rgba(239, 68, 68, 0.4)' }}
                        title="Reset workspace in memory right now without reloading"
                      >
                        <Sparkles size={14} />
                        Vanish Data & Reset Now
                      </button>
                    )}

                    {hasPersistedDataInLocalStorage() && (
                      <button
                        type="button"
                        className="btn-cyber-secondary"
                        onClick={handleRestoreSavedWorkspace}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                        title="Reload previously saved persistent workspace from disk"
                      >
                        <RotateCcw size={14} />
                        Restore Saved Files from Disk
                      </button>
                    )}
                  </div>
                </div>

                {/* 3 Pillars of Incognito Mode */}
                <div className="feature-card">
                  <div className="card-top">
                    <div className="card-icon-wrap" style={{ background: 'rgba(234, 179, 8, 0.15)', color: '#facc15' }}>
                      <Zap size={20} />
                    </div>
                    <div className="card-info">
                      <h3>Vanish on Refresh Guaranteed</h3>
                      <p>
                        Refreshing the page (<kbd>Cmd/Ctrl+R</kbd>) or pressing the browser reload button immediately discards all code, created files, and terminals without leaving anything behind.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="feature-card">
                  <div className="card-top">
                    <div className="card-icon-wrap" style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa' }}>
                      <Shield size={20} />
                    </div>
                    <div className="card-info">
                      <h3>Strict Zero Disk Footprint</h3>
                      <p>
                        All <code>localStorage</code> writes are strictly intercepted and blocked. No version history, no session tokens, and no cache files are written to your computer.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="feature-card">
                  <div className="card-top">
                    <div className="card-icon-wrap" style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#4ade80' }}>
                      <Code2 size={20} />
                    </div>
                    <div className="card-info">
                      <h3>100% Same Compiler Features</h3>
                      <p>
                        Run code across 40+ programming languages, open dual terminals, view PDFs side-by-side, sketch ink annotations, and use AI hints with identical speed and power in temporary RAM.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: INTERACTIVE LEARNING & MEMORY LAB */}
          {activeTab === 'learning' && (
            <div className="settings-section animate-fade-in" style={{ height: 'calc(100vh - 120px)', minHeight: '600px' }}>
              <MemoryLearningLab />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
