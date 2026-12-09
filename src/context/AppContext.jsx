import { getWorkspaceOwnerId, workspaceKey } from '../services/workspaceScope';
import { createContext, useContext, useReducer, useCallback, useEffect, useRef } from 'react';
import JSZip from 'jszip';
import {
  getStarterTemplate,
  getLanguageById,
  getLanguageFromFilename,
  getDefaultFilename,
  getNextSequentialFilename,
  getSequentialFileStarterContent,
  createDefaultNotebookJson,
  getFileMimeType,
} from '../services/languageDetector';
import { sanitizeFilenameIdentifier, syncJavaClassWithFilename } from '../services/identifierSanitizer';
import { splitNotebookCells } from '../services/notebookExportService';
import { executeCode, isLocalEnvironment } from '../services/judge0Service';
import { recordMistake } from '../services/mistakeTrackerService';
import { explainError, explainCode, generateInputs, getLogicHint, chatWithAI, extractFileEditProposal } from '../services/aiService';
import { getConfig, updateConfig } from '../services/configService';
import { decodeSharedWorkspace, clearShareHash } from '../services/shareService';
import { recordSnapshot } from '../services/historyService';
import { formatCode } from '../services/formatterService';
import {
  getActiveUser,
  getVerifiedUserId,
  restoreAuthSession,
  logoutUser,
  saveUserWorkspace,
  loadUserWorkspace,
} from '../services/authService';
import {
  getCurrentWorkspaceMeta,
  setCurrentWorkspaceMeta,
  saveActiveWorkspace,
} from '../services/workspaceService';
import {
  estimateWorkspaceBytes,
  isIndexedWorkspaceManifest,
  loadLocalWorkspaceSnapshot,
  saveLocalWorkspaceSnapshot,
  shouldUseIndexedDb,
} from '../services/localWorkspaceStore';
import { loadCloudWorkspace, scheduleCloudWorkspaceSave } from '../services/workspaceCloudService';
import { loadChatHistory, persistChatHistory } from '../services/chatHistoryService';
import {
  isLocalDiskStorageActive,
  fetchLocalDiskWorkspace,
  autoSaveWorkspaceToLocalDisk,
  createFileOnLocalDisk,
  deleteFileFromLocalDisk,
  renameFileOnLocalDisk,
  getActiveLocalFolderPath,
  setActiveLocalFolderPath,
} from '../services/localDiskWorkspaceService';
import {
  ensureGitBaselines,
  getCurrentBranch,
  getSyncStatus,
  pushToRemote,
  pullFromRemote,
  syncWithRemote,
} from '../services/gitService';
import {
  applyCustomPalette,
  clearCustomPaletteOverrides,
  applyLiquidGlassTheme,
  stopLiquidGlassTheme,
} from '../services/themeService';
import {
  isIncognitoActive,
  setIncognitoActive,
  hasPersistedDataInLocalStorage,
} from '../services/storageService';
import {
  joinCollabRoom,
  leaveCollabRoom,
  sendRoomChatMessage,
  sendRoomTyping,
  CLIENT_ID,
  getRoomFromUrl,
  getLatestRoomSnapshot,
  isValidRoomId,
  normalizeRoomId,
} from '../services/liveShareService';

const AppContext = createContext(null);

const defaultLang = getLanguageById(71); // Python 3

export function resolveLanguage(fileOrLang, filename = '') {
  if (fileOrLang && typeof fileOrLang === 'object' && fileOrLang.name && fileOrLang.monacoLanguage) {
    return fileOrLang;
  }
  if (typeof fileOrLang === 'string') {
    const fromIdOrName = getLanguageById(fileOrLang) || getLanguageFromFilename(fileOrLang) || (filename ? getLanguageFromFilename(filename) : null);
    if (fromIdOrName) return fromIdOrName;
  }
  if (fileOrLang && (typeof fileOrLang.id === 'number' || typeof fileOrLang.id === 'string')) {
    const fromId = getLanguageById(fileOrLang.id);
    if (fromId) return fromId;
  }
  if (filename) {
    const fromName = getLanguageFromFilename(filename);
    if (fromName) return fromName;
  }
  return defaultLang;
}

const STORAGE_FILES_KEY = workspaceKey('fullcode_files_v3');
const STORAGE_ACTIVE_KEY = workspaceKey('fullcode_active_file_id_v3');
const STORAGE_STDIN_KEY = workspaceKey('fullcode_stdin_v3');
const STORAGE_FOLDERS_KEY = workspaceKey('fullcode_folders_v3');
const STORAGE_OPEN_TABS_KEY = workspaceKey('fullcode_open_tabs_v3');
const STORAGE_LAST_PAGE_KEY = workspaceKey('fullcode_last_active_page_v2');

function getInitialPage() {
  if (isIncognitoActive()) {
    return 'editor';
  }
  try {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash || '';
      if (hash.startsWith('#room=')) return 'editor';
      if (hash.includes('test-suite')) return 'test-suite';
      if (hash.includes('/sql')) return 'sql';
      if (hash === '#/pets') return 'pets';
      if (hash === '#/settings?tab=ai' || hash === '#/settings?tab=ai-chat') return 'settings';
      // If user had settings in hash, clear it on refresh so they don't get trapped in settings
      if (hash.includes('settings')) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      } else if (hash.includes('notebooks') || hash.includes('setup')) {
        return 'notebook-setup';
      } else if (hash.includes('exam') || hash.includes('test')) {
        return 'exam';
      } else if (hash.includes('templates')) {
        return 'templates';
      } else if (hash.includes('practice')) {
        return 'practice';
      }
    }

    // Check last used page from memory
    const savedLastPage = localStorage.getItem(STORAGE_LAST_PAGE_KEY);
    const validPages = ['editor', 'notebook-setup', 'exam', 'templates', 'practice', 'sql', 'test-suite'];
    if (savedLastPage && validPages.includes(savedLastPage) && savedLastPage !== 'settings') {
      return savedLastPage;
    }

    // For users who don't have that memory (new user / clean state):
    // Show the new workspace option page ('notebook-setup' with subjects & starter projects)
    const hasSavedFiles = Boolean(localStorage.getItem(STORAGE_FILES_KEY));
    if (!hasSavedFiles) {
      return 'notebook-setup';
    }

    return 'editor';
  } catch {
    return 'editor';
  }
}

function normalizeLoadedFiles(files) {
  if (!Array.isArray(files)) return files;
  const hasJava = files.some(
    (f) =>
      !f.name?.endsWith('.csv') &&
      !f.name?.endsWith('.tsv') &&
      !f.name?.endsWith('.py') &&
      !f.name?.endsWith('.ipynb') &&
      (f.name?.endsWith('.java') || f.name?.includes('Main.java') || f.language?.id === 62 || f.language?.monacoLanguage === 'java')
  );
  const hasCpp = files.some(
    (f) => f.name?.endsWith('.cpp') || f.name?.endsWith('.cc') || f.language?.id === 54 || f.language?.monacoLanguage === 'cpp'
  );
  const hasJs = files.some(
    (f) => (f.name?.endsWith('.js') && !f.name?.endsWith('.ipynb')) || f.language?.id === 63 || f.language?.monacoLanguage === 'javascript'
  );

  return files.map((f) => {
    // 1. Data files (.csv, .tsv)
    if (f.name?.endsWith('.csv') || f.name?.endsWith('.tsv')) {
      return {
        ...f,
        language: {
          id: 712,
          name: 'CSV / Data',
          monacoLanguage: 'plaintext',
          extension: 'csv',
          icon: '📊',
        },
        content: f.content,
      };
    }

    const safeLang = resolveLanguage(f.language, f.name);
    const content = f.content;

    const isIpynb = f.name?.endsWith('.ipynb') || f.language?.id === 710 || f.language?.monacoLanguage === 'ipynb';
    if (!isIpynb) {
      return {
        ...f,
        content,
        language: safeLang,
      };
    }

    const lower = (f.name || '').toLowerCase();
    let targetLang = 'python';
    if (lower.includes('python') || lower.includes('py_')) targetLang = 'python';
    else if (lower.includes('java')) targetLang = 'java';
    else if (lower.includes('cpp') || lower.includes('c++')) targetLang = 'cpp';
    else if (lower.includes('js') || lower.includes('javascript')) targetLang = 'javascript';
    else if (hasJava) targetLang = 'java';
    else if (hasCpp) targetLang = 'cpp';
    else if (hasJs) targetLang = 'javascript';

    if (targetLang === 'java') {
      return {
        ...f,
        content,
        language: {
          ...safeLang,
          id: 710,
          name: 'Java Notebook',
          notebookLanguage: 'java',
          kernel: 'java',
          monacoLanguage: 'ipynb',
          extension: 'ipynb',
          icon: '☕',
        },
      };
    } else if (targetLang === 'cpp') {
      return {
        ...f,
        content,
        language: {
          ...safeLang,
          id: 710,
          name: 'C++ Notebook',
          notebookLanguage: 'cpp',
          kernel: 'cpp',
          monacoLanguage: 'ipynb',
          extension: 'ipynb',
          icon: '⚡',
        },
      };
    } else if (targetLang === 'javascript') {
      return {
        ...f,
        content,
        language: {
          ...safeLang,
          id: 710,
          name: 'JavaScript Notebook',
          notebookLanguage: 'javascript',
          kernel: 'javascript',
          monacoLanguage: 'ipynb',
          extension: 'ipynb',
          icon: '🟨',
        },
      };
    }
    return {
      ...f,
      content,
      language: safeLang,
    };
  });
}

function loadSavedFiles() {
  if (isIncognitoActive()) {
    return [
      {
        id: 'file-1',
        name: 'main.py',
        content: getStarterTemplate(71),
        language: defaultLang,
      },
    ];
  }
  // When running on localhost (Mac app or browser), files are stored directly on local computer storage
  // and will be hydrated from disk by useEffect. Do not use frontend localStorage for file storage.
  if (isLocalDiskStorageActive()) {
    return [
      {
        id: 'file-1',
        name: 'main.py',
        content: '# Loading from local computer storage...\n',
        language: defaultLang,
      },
    ];
  }
  try {
    const raw = localStorage.getItem(STORAGE_FILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return normalizeLoadedFiles(parsed);
      }
    }
  } catch (e) {
    console.warn('Failed to load saved files:', e);
  }
  return [
    {
      id: 'file-1',
      name: 'main.py',
      content: getStarterTemplate(71),
      language: defaultLang,
    },
  ];
}

function loadSavedFolders() {
  if (isIncognitoActive() || isLocalDiskStorageActive()) return [];
  try {
    const raw = localStorage.getItem(STORAGE_FOLDERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.warn('Failed to load saved folders:', e);
  }
  return [];
}

function loadSavedActiveId(files) {
  if (isIncognitoActive()) return files[0]?.id || 'file-1';
  try {
    const saved = localStorage.getItem(STORAGE_ACTIVE_KEY);
    if (saved && files.some((f) => f.id === saved)) {
      return saved;
    }
  } catch (e) {
    console.warn('Failed to load active file id:', e);
  }
  return files[0]?.id || 'file-1';
}

function loadSavedOpenTabs(files, activeId) {
  if (isIncognitoActive()) return [activeId || files[0]?.id || 'file-1'];
  try {
    const saved = localStorage.getItem(STORAGE_OPEN_TABS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        const validIds = parsed.filter((id) => files.some((f) => f.id === id));
        if (validIds.length > 0) {
          if (activeId && !validIds.includes(activeId)) {
            validIds.push(activeId);
          }
          return validIds;
        }
      }
    }
  } catch (e) {
    console.warn('Failed to load open tabs:', e);
  }
  return activeId ? [activeId] : (files[0] ? [files[0].id] : []);
}

function loadSavedStdin() {
  try {
    return localStorage.getItem(STORAGE_STDIN_KEY) || '';
  } catch {
    return '';
  }
}

const savedFiles = loadSavedFiles();
const savedFolders = loadSavedFolders();
const savedActiveId = loadSavedActiveId(savedFiles);
const savedOpenTabs = loadSavedOpenTabs(savedFiles, savedActiveId);

// Check if a shared workspace is in URL hash
const sharedPayload = decodeSharedWorkspace();
let initialFiles = savedFiles;
let initialFolders = savedFolders;
let initialActiveId = savedActiveId;
let initialOpenTabs = savedOpenTabs;
let initialStdin = loadSavedStdin();
let initialSharedNotice = false;

if (sharedPayload && Array.isArray(sharedPayload.files) && sharedPayload.files.length > 0) {
  initialFiles = sharedPayload.files.map((sf, idx) => ({
    id: `shared-${Date.now()}-${idx}`,
    name: sf.name,
    content: sf.content,
    language: getLanguageById(sf.langId) || getLanguageFromFilename(sf.name),
  }));
  initialActiveId = initialFiles[0]?.id;
  // Open ALL shared files into tabs so the recipient sees all files immediately!
  initialOpenTabs = initialFiles.map((f) => f.id);
  if (sharedPayload.stdin) initialStdin = sharedPayload.stdin;
  initialSharedNotice = true;
  clearShareHash();
}

const initialActiveFile = initialFiles.find((f) => f.id === initialActiveId) || initialFiles[0];
const initialConfig = getConfig();
const initialUser = getWorkspaceOwnerId() ? getActiveUser() : null;

// Check if user should be shown the optional login landing on arrival
const shouldShowWelcomeOnArrival = (() => {
  try {
    if (sharedPayload || getRoomFromUrl()) return false;
    // Default page is optional login when user is not authenticated
    return !initialUser;
  } catch {
    return false;
  }
})();

ensureGitBaselines(initialFiles);

const initialWsMeta = getCurrentWorkspaceMeta();
const defaultWsId = initialWsMeta?.id || 'ws_default';
const defaultWsName = initialWsMeta?.name || 'Default Workspace';
if (!initialWsMeta && !isIncognitoActive()) {
  setCurrentWorkspaceMeta({ id: defaultWsId, name: defaultWsName, subjectId: null });
}

const initialChatHistory = loadChatHistory();
const initialChat = initialChatHistory.chats.find((chat) => chat.id === initialChatHistory.activeChatId);

const initialState = {
  activeUser: initialUser,
  currentWorkspaceId: initialWsMeta?.id || defaultWsId,
  currentWorkspaceName: initialWsMeta?.name || defaultWsName,
  subjectId: initialWsMeta?.subjectId || null,
  authModalOpen: false,
  welcomeModalOpen: shouldShowWelcomeOnArrival,
  workspacesModalOpen: false,
  sharedNotice: initialSharedNotice,
  files: initialFiles,
  folders: initialFolders,
  openFileIds: initialOpenTabs,
  activeFileId: initialActiveId,
  recentlyClosedFileIds: [],
  activeDiffFile: null, // { file, baselineContent }
  code: initialActiveFile ? initialActiveFile.content : getStarterTemplate(71),
  detectedLanguage: resolveLanguage(initialActiveFile?.language, initialActiveFile?.name),
  output: '',
  stderr: '',
  compileOutput: '',
  plots: [],
  htmlOutput: '',
  executionStatus: 'idle', // idle | compiling | running | success | error
  executionTime: null,
  executionMemory: null,
  lastRunSource: null,
  lastRunFileId: null,
  executionMemoryMeasured: false,
  errorLine: null,
  stdin: initialStdin,
  inputDescription: '',
  aiExplanation: '',
  chatMessages: initialChat?.messages || [],
  chatHistories: initialChatHistory.chats,
  activeChatId: initialChat?.id || null,
  sidebarOpen: false,
  explorerOpen: initialConfig.explorerOpen ?? true,
  explorerWidth: initialConfig.explorerWidth ?? 240,
  hintModalOpen: false,
  settingsModalOpen: false,
  templatesModalOpen: false,
  shareModalOpen: false,
  historyModalOpen: false,
  saveAsModalOpen: false,
  saveAsTargetFile: null,
  collabModalOpen: false,
  incomingModalOpen: false,
  incomingUpdate: null,
  collabRoomId: null,
  roomConnection: 'disconnected',
  collabPeers: [],
  roomChatMessages: [],
  roomTypingUsers: [],
  roomAutoSync: false,
  roomChatDrawerOpen: false,
  unreadRoomChatCount: 0,
  currentHint: null,
  hintLevel: 1,
  config: initialConfig,
  cursorPosition: { line: 1, column: 1 },
  selectedCode: null,
  selectionRange: null,
  selectionLine: null,
  toast: null,
  practiceOpen: false,
  focusMode: false,
  navbarMinimized: (() => {
    try {
      return localStorage.getItem('fullcode_navbar_minimized') === 'true';
    } catch {
      return false;
    }
  })(),
  terminalHidden: false,
  activeTerminalTab: 'output',
  webPreviewOpen: false,
  currentPage: getInitialPage(),
  fileErrors: {},
  gitBranch: getCurrentBranch(),
  gitAhead: getSyncStatus().ahead,
  gitBehind: getSyncStatus().behind,
  gitSyncing: false,
  branchModalOpen: false,
  compilerInfo: null,
  compilerCommand: null,
  clipboardFile: null, // { file, fileObj, copiedAt }
  splitViewOpen: false,
  splitPaneType: 'file', // 'file' | 'pdf'
  splitActiveFileId: null,
  splitPdfData: null, // { name, url, size }
  splitRatio: 50,
  splitExecution: {
    output: '',
    stderr: '',
    compileOutput: '',
    executionStatus: 'idle',
    executionTime: null,
    executionMemory: null,
    stdin: '',
  },
  incognitoMode: isIncognitoActive(),
  folderPath: getActiveLocalFolderPath() || null,
};

function saveStateToStorage(files, activeFileId, stdin, folders, openFileIds, currentWorkspaceId, currentWorkspaceName, subjectId) {
  if (isIncognitoActive()) {
    // In incognito mode, nothing is saved to persistent disk
    return;
  }

  // ── 0. LOCAL COMPUTER STORAGE (100% Local PC Disk Storage) ─────────────────
  // When running on localhost (Mac app or local browser):
  // Never use frontend localStorage/IndexedDB for storing files/workspaces.
  // Frontend localStorage is strictly reserved for user login/auth details.
  // All file saving is automatically live to the local computer's disk.
  if (isLocalDiskStorageActive()) {
    try {
      localStorage.removeItem(STORAGE_FILES_KEY);
      localStorage.removeItem(STORAGE_FOLDERS_KEY);
      if (activeFileId) localStorage.setItem(STORAGE_ACTIVE_KEY, activeFileId);
      if (stdin !== undefined) localStorage.setItem(STORAGE_STDIN_KEY, stdin);
      if (openFileIds) localStorage.setItem(STORAGE_OPEN_TABS_KEY, JSON.stringify(openFileIds));
    } catch (_) {}

    autoSaveWorkspaceToLocalDisk(files, folders, activeFileId);
    return;
  }

  try {
    const wsId = currentWorkspaceId || getCurrentWorkspaceMeta()?.id || 'ws_default';
    const wsName = currentWorkspaceName || getCurrentWorkspaceMeta()?.name || 'Default Workspace';
    const subId = subjectId !== undefined ? subjectId : (getCurrentWorkspaceMeta()?.subjectId || null);
    scheduleCloudWorkspaceSave(wsId, {
      name: wsName,
      files,
      folders: folders || [],
      activeFileId: activeFileId || files?.[0]?.id || null,
      openFileIds: openFileIds || [],
      stdin: stdin || '',
      subjectId: subId,
      incognito: false,
    });

    if (files && shouldUseIndexedDb(files)) {
      const snapshot = {
        files,
        folders: folders || [],
        activeFileId: activeFileId || files[0]?.id || null,
        openFileIds: openFileIds || [],
        stdin: stdin || '',
        workspaceName: wsName,
        subjectId: subId,
      };
      saveLocalWorkspaceSnapshot(wsId, snapshot).then(() => {
        localStorage.setItem(STORAGE_FILES_KEY, JSON.stringify({ storage: 'indexeddb', version: 1, count: files.length, bytes: estimateWorkspaceBytes(files) }));
        if (activeFileId) localStorage.setItem(STORAGE_ACTIVE_KEY, activeFileId);
        if (stdin !== undefined) localStorage.setItem(STORAGE_STDIN_KEY, stdin);
        if (folders) localStorage.setItem(STORAGE_FOLDERS_KEY, JSON.stringify(folders));
        if (openFileIds) localStorage.setItem(STORAGE_OPEN_TABS_KEY, JSON.stringify(openFileIds));
        setCurrentWorkspaceMeta({ id: wsId, name: wsName, subjectId: subId });
      }).catch((error) => {
        console.warn('IndexedDB workspace persistence failed; keeping the previous local copy:', error);
      });
      return;
    }

    if (files) localStorage.setItem(STORAGE_FILES_KEY, JSON.stringify(files));
    if (activeFileId) localStorage.setItem(STORAGE_ACTIVE_KEY, activeFileId);
    if (stdin !== undefined) localStorage.setItem(STORAGE_STDIN_KEY, stdin);
    if (folders) localStorage.setItem(STORAGE_FOLDERS_KEY, JSON.stringify(folders));
    if (openFileIds) localStorage.setItem(STORAGE_OPEN_TABS_KEY, JSON.stringify(openFileIds));

    // Auto-sync active workspace so switching workspaces or refreshing never loses data
    if (wsId && files && files.length > 0) {
      saveActiveWorkspace(wsId, wsName, files, folders, activeFileId, stdin, null, subId);
    }
  } catch (e) {
    console.warn('Failed to persist state:', e);
  }
}

let saveStorageTimeout = null;
function debouncedSaveStateToStorage(files, activeFileId, stdin, folders, openFileIds, currentWorkspaceId, currentWorkspaceName, subjectId) {
  if (saveStorageTimeout) clearTimeout(saveStorageTimeout);
  saveStorageTimeout = setTimeout(() => {
    saveStateToStorage(files, activeFileId, stdin, folders, openFileIds, currentWorkspaceId, currentWorkspaceName, subjectId);
  }, 250);
}

function reducer(state, action) {
  switch (action.type) {
    case 'APPLY_AI_FILE_EDIT': {
      const { fileId, previousContent, content } = action.payload;
      const target = state.files.find((file) => file.id === fileId);
      if (!target || target.content !== previousContent) return state;
      const files = state.files.map((file) => file.id === fileId ? { ...file, content } : file);
      debouncedSaveStateToStorage(files, state.activeFileId, state.stdin, state.folders, state.openFileIds, state.currentWorkspaceId, state.currentWorkspaceName, state.subjectId);
      return { ...state, files, code: state.activeFileId === fileId ? content : state.code, errorLine: null };
    }
    case 'SET_CODE': {
      const newCode = action.payload;
      const updatedFiles = state.files.map((file) => {
        if (file.id === state.activeFileId) {
          return {
            ...file,
            content: newCode,
          };
        }
        return file;
      });

      debouncedSaveStateToStorage(
        updatedFiles,
        state.activeFileId,
        state.stdin,
        state.folders,
        state.openFileIds,
        state.currentWorkspaceId,
        state.currentWorkspaceName,
        state.subjectId
      );

      return {
        ...state,
        code: newCode,
        files: updatedFiles,
        errorLine: null,
      };
    }

    case 'SET_LANGUAGE': {
      const newLang = action.payload.language;
      const loadTemplate = action.payload.loadTemplate;

      const updatedFiles = state.files.map((file) => {
        if (file.id === state.activeFileId) {
          const newName = file.name.includes('.')
            ? file.name.split('.')[0] + getDefaultFilename(newLang.id).slice(getDefaultFilename(newLang.id).lastIndexOf('.'))
            : getDefaultFilename(newLang.id);

          return {
            ...file,
            name: newName,
            language: newLang,
            content: loadTemplate ? getStarterTemplate(newLang.id) : file.content,
          };
        }
        return file;
      });

      const currentActive = updatedFiles.find((f) => f.id === state.activeFileId);
      saveStateToStorage(updatedFiles, state.activeFileId, state.stdin, state.folders, state.openFileIds);

      return {
        ...state,
        detectedLanguage: resolveLanguage(newLang),
        code: currentActive ? currentActive.content : state.code,
        files: updatedFiles,
        errorLine: null,
      };
    }

    case 'UPDATE_FILE_LANGUAGE': {
      const { fileId, language } = action.payload;
      const updatedFiles = state.files.map((file) => {
        if (file.id === fileId) {
          return { ...file, language: resolveLanguage(language, file.name) };
        }
        return file;
      });
      saveStateToStorage(updatedFiles, state.activeFileId, state.stdin, state.folders, state.openFileIds);
      const activeFile = updatedFiles.find((f) => f.id === state.activeFileId);
      return {
        ...state,
        files: updatedFiles,
        detectedLanguage: state.activeFileId === fileId ? resolveLanguage(language, activeFile?.name) : (state.detectedLanguage || defaultLang),
      };
    }

    case 'ADD_FILE': {
      const { name: inputName, content: inputContent, folder, openTab } = typeof action.payload === 'string'
        ? { name: action.payload, content: undefined, folder: undefined, openTab: true }
        : action.payload;

      const shouldOpen = openTab !== false;

      let rawName = inputName || getDefaultFilename(state.detectedLanguage?.id || 71);
      // Auto-sanitize invalid filename identifiers (e.g. "01java.java" -> "java_01.java")
      const { sanitizedPath: sanitizedRawName } = sanitizeFilenameIdentifier(rawName);
      let targetName = folder ? `${folder}/${sanitizedRawName}` : sanitizedRawName;

      // Ensure unique filename
      let uniqueName = targetName;
      let counter = 1;
      while (state.files.some((f) => f.name === uniqueName)) {
        const dotIdx = targetName.lastIndexOf('.');
        if (dotIdx !== -1) {
          uniqueName = `${targetName.substring(0, dotIdx)}_${counter}${targetName.substring(dotIdx)}`;
        } else {
          uniqueName = `${targetName}_${counter}`;
        }
        counter++;
      }

      const langFromExt = getLanguageFromFilename(uniqueName);
      let fileLang = langFromExt || state.detectedLanguage;
      let fileContent = inputContent !== undefined ? inputContent : getStarterTemplate(fileLang?.id || 71, uniqueName);

      // If notebook (.ipynb), generate differentiated template matching language context
      const isIpynbFile = fileLang?.id === 710 || uniqueName.endsWith('.ipynb');
      if (isIpynbFile) {
        let nbLang = 'python';
        const lowerName = uniqueName.toLowerCase();
        if (lowerName.includes('py') || lowerName.includes('python')) {
          nbLang = 'python';
        } else if (lowerName.includes('java')) {
          nbLang = 'java';
        } else if (lowerName.includes('cpp') || lowerName.includes('c++')) {
          nbLang = 'cpp';
        } else if (lowerName.includes('js') || lowerName.includes('javascript')) {
          nbLang = 'javascript';
        } else {
          // Detect from workspace files
          const wsFiles = state.files || [];
          const hasJava = wsFiles.some(
            (f) =>
              !f.name?.endsWith('.csv') &&
              !f.name?.endsWith('.tsv') &&
              !f.name?.endsWith('.py') &&
              (f.name?.endsWith('.java') || f.language?.id === 62 || f.language?.monacoLanguage === 'java')
          );
          const hasCpp = wsFiles.some(
            (f) => f.name?.endsWith('.cpp') || f.name?.endsWith('.cc') || f.language?.id === 54
          );
          const hasJs = wsFiles.some(
            (f) => f.name?.endsWith('.js') || f.name?.endsWith('.ts') || f.language?.id === 63
          );

          if (hasJava || state.detectedLanguage?.id === 62 || state.detectedLanguage?.monacoLanguage === 'java') {
            nbLang = 'java';
          } else if (hasCpp || state.detectedLanguage?.id === 54 || state.detectedLanguage?.monacoLanguage === 'cpp') {
            nbLang = 'cpp';
          } else if (hasJs || state.detectedLanguage?.id === 63 || state.detectedLanguage?.monacoLanguage === 'javascript') {
            nbLang = 'javascript';
          } else {
            nbLang = 'python';
          }
        }

        const isDefaultPythonBoilerplate =
          !inputContent ||
          inputContent.includes('Jupyter Notebook (Python 3)') ||
          inputContent.includes('Pyodide WebAssembly') ||
          (inputContent.includes('import numpy as np') && inputContent.includes('DataFrame'));

        if (inputContent === undefined || (isDefaultPythonBoilerplate && nbLang !== 'python')) {
          fileContent = createDefaultNotebookJson(nbLang);
        }

        fileLang = {
          id: 710,
          name: nbLang === 'java' ? 'Java Notebook' : nbLang === 'cpp' ? 'C++ Notebook' : nbLang === 'javascript' ? 'JavaScript Notebook' : 'Python Notebook',
          notebookLanguage: nbLang,
          kernel: nbLang,
          monacoLanguage: 'ipynb',
          extension: 'ipynb',
          icon: nbLang === 'java' ? '☕' : nbLang === 'cpp' ? '⚡' : nbLang === 'javascript' ? '🟨' : '🪐',
        };
      }

      // If Java file, sync the class name to match sanitized filename (only for newly generated starter templates)
      if (fileLang?.id === 62 && inputContent === undefined) {
        fileContent = syncJavaClassWithFilename(fileContent, uniqueName);
      }

      const newFile = {
        id: `file-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        name: uniqueName,
        content: fileContent,
        language: fileLang,
        localPath: state.folderPath ? `${state.folderPath}/${uniqueName}` : undefined,
      };

      if (isLocalDiskStorageActive()) {
        createFileOnLocalDisk(uniqueName, fileContent, state.folderPath || getActiveLocalFolderPath());
      }

      const updatedFiles = [...state.files, newFile];
      const updatedOpenIds = shouldOpen
        ? state.openFileIds.includes(newFile.id)
          ? state.openFileIds
          : [...state.openFileIds, newFile.id]
        : state.openFileIds;

      const nextActiveId = shouldOpen ? newFile.id : state.activeFileId;
      const nextActiveFile = updatedFiles.find((f) => f.id === nextActiveId) || newFile;

      // If new file introduces folder prefix, auto register folder
      let updatedFolders = state.folders;
      if (uniqueName.includes('/')) {
        const folderPart = uniqueName.substring(0, uniqueName.lastIndexOf('/'));
        if (!updatedFolders.includes(folderPart)) {
          updatedFolders = [...updatedFolders, folderPart];
        }
      }

      saveStateToStorage(updatedFiles, nextActiveId, state.stdin, updatedFolders, updatedOpenIds);

      return {
        ...state,
        files: updatedFiles,
        folders: updatedFolders,
        openFileIds: updatedOpenIds,
        activeFileId: nextActiveId,
        code: nextActiveFile.content,
        detectedLanguage: resolveLanguage(nextActiveFile?.language, nextActiveFile?.name),
        errorLine: null,
      };
    }

    case 'SELECT_FILE': {
      const fileId = action.payload;
      const targetFile = state.files.find((f) => f.id === fileId);
      if (!targetFile) return state;

      const updatedOpenIds = state.openFileIds.includes(fileId)
        ? state.openFileIds
        : [...state.openFileIds, fileId];

      const isTargetNotebook = Boolean(
        targetFile.name?.endsWith('.ipynb') ||
        targetFile.language?.monacoLanguage === 'ipynb' ||
        targetFile.language?.id === 710
      );

      let activeLang = targetFile.language;
      let updatedFiles = state.files;

      if (isTargetNotebook) {
        const wsHasJava = state.files.some(
          (f) => f.name?.endsWith('.java') || f.name?.includes('Main.java') || f.language?.id === 62 || f.language?.monacoLanguage === 'java'
        );
        const lowerName = (targetFile.name || '').toLowerCase();

        // Check if content has Java markers
        const contentHasJava =
          targetFile.content &&
          (/System\.(out|err|in)\b|(?:public|private|protected)?\s*(?:class|interface|enum|record)\s+\w+|public\s+static\s+void\s+main|Scanner\s+\w+|import\s+java\.|List<\w+>|ArrayList<\w+>|Map<\w+|HashMap<\w+|Set<\w+|\/\/.*(?:Java|JShell)/i.test(
            targetFile.content
          ));

        if ((wsHasJava || contentHasJava) && !lowerName.includes('python') && !lowerName.includes('py_')) {
          activeLang = {
            ...targetFile.language,
            id: 710,
            name: 'Java Notebook',
            notebookLanguage: 'java',
            kernel: 'java',
            monacoLanguage: 'ipynb',
            extension: 'ipynb',
            icon: '☕',
          };
          updatedFiles = state.files.map((f) =>
            f.id === fileId ? { ...f, language: activeLang } : f
          );
        }
      }

      saveStateToStorage(updatedFiles, fileId, state.stdin, state.folders, updatedOpenIds);

      return {
        ...state,
        files: updatedFiles,
        activeFileId: fileId,
        activeDiffFile: null,
        openFileIds: updatedOpenIds,
        code: targetFile.content,
        detectedLanguage: resolveLanguage(activeLang, targetFile?.name),
        terminalHidden: state.terminalHidden,
        errorLine: null,
      };
    }

    case 'IMPORT_FILES_BATCH': {
      const { files: incomingFiles = [], mode = 'append', folders: incomingFolders = [], stdin } = action.payload || {};
      if (!Array.isArray(incomingFiles) || incomingFiles.length === 0) return state;

      const replace = mode === 'replace';
      const existingFiles = replace ? [] : state.files;
      const existingNames = new Set(existingFiles.map((file) => file.name));
      const importedFiles = incomingFiles.map((file, index) => {
        const initialName = file.path || file.name || `imported_${index + 1}.txt`;
        const { sanitizedPath } = sanitizeFilenameIdentifier(initialName);
        let name = sanitizedPath;
        let suffix = 1;
        while (existingNames.has(name)) {
          const dotIndex = sanitizedPath.lastIndexOf('.');
          name = dotIndex > 0
            ? `${sanitizedPath.slice(0, dotIndex)}_${suffix}${sanitizedPath.slice(dotIndex)}`
            : `${sanitizedPath}_${suffix}`;
          suffix += 1;
        }
        existingNames.add(name);
        return {
          ...file,
          id: file.id || `import_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 7)}`,
          name,
          content: typeof file.content === 'string' ? file.content : String(file.content ?? ''),
          language: resolveLanguage(file.language, name),
        };
      });

      const nextFiles = replace ? importedFiles : [...existingFiles, ...importedFiles];
      const folderSet = new Set(replace ? [] : state.folders);
      [...incomingFolders, ...nextFiles.map((file) => file.name)].forEach((filePath) => {
        if (!String(filePath).includes('/')) return;
        const parts = String(filePath).split('/');
        parts.pop();
        let folderPath = '';
        parts.forEach((part) => {
          folderPath = folderPath ? `${folderPath}/${part}` : part;
          folderSet.add(folderPath);
        });
      });
      const nextFolders = Array.from(folderSet);
      const nextActiveId = importedFiles[0].id;
      const nextOpenIds = replace
        ? [nextActiveId]
        : [...new Set([...(state.openFileIds || []), nextActiveId])];
      const nextStdin = stdin !== undefined ? stdin : state.stdin;

      saveStateToStorage(
        nextFiles,
        nextActiveId,
        nextStdin,
        nextFolders,
        nextOpenIds,
        state.currentWorkspaceId,
        state.currentWorkspaceName,
        state.subjectId
      );

      return {
        ...state,
        files: nextFiles,
        folders: nextFolders,
        activeFileId: nextActiveId,
        openFileIds: nextOpenIds,
        code: importedFiles[0].content,
        detectedLanguage: resolveLanguage(importedFiles[0].language, importedFiles[0].name),
        stdin: nextStdin,
      };
    }

    case 'CLOSE_TAB': {
      const fileIdToClose = action.payload || state.activeFileId;
      if (!fileIdToClose) return state;

      const currentOpen = state.openFileIds || [];
      const closeIndex = currentOpen.indexOf(fileIdToClose);
      if (closeIndex === -1) return state;

      const filteredOpenIds = currentOpen.filter((id) => id !== fileIdToClose);
      const recentlyClosed = [
        fileIdToClose,
        ...(state.recentlyClosedFileIds || []).filter((id) => id !== fileIdToClose),
      ].slice(0, 20);

      let newActiveId = state.activeFileId;
      if (state.activeFileId === fileIdToClose) {
        if (filteredOpenIds.length === 0) {
          newActiveId = null;
        } else if (closeIndex < filteredOpenIds.length) {
          // Switch to adjacent tab to the right
          newActiveId = filteredOpenIds[closeIndex];
        } else {
          // Switch to adjacent tab to the left
          newActiveId = filteredOpenIds[closeIndex - 1] || filteredOpenIds[0];
        }
      }

      const newActiveFile = newActiveId ? state.files.find((f) => f.id === newActiveId) : null;
      saveStateToStorage(state.files, newActiveId, state.stdin, state.folders, filteredOpenIds);

      return {
        ...state,
        openFileIds: filteredOpenIds,
        activeFileId: newActiveId,
        recentlyClosedFileIds: recentlyClosed,
        code: newActiveFile ? newActiveFile.content : '',
        detectedLanguage: newActiveFile ? resolveLanguage(newActiveFile?.language, newActiveFile?.name) : state.detectedLanguage,
        terminalHidden: state.terminalHidden,
        errorLine: null,
      };
    }

    case 'CLOSE_OTHER_TABS': {
      const targetId = action.payload || state.activeFileId;
      if (!targetId) return state;

      const currentOpen = state.openFileIds || [];
      const closed = currentOpen.filter((id) => id !== targetId);
      const recentlyClosed = [
        ...closed,
        ...(state.recentlyClosedFileIds || []).filter((id) => !closed.includes(id)),
      ].slice(0, 20);

      const nextOpenIds = state.files.some((f) => f.id === targetId) ? [targetId] : [];
      const activeFile = nextOpenIds.length > 0 ? state.files.find((f) => f.id === targetId) : null;

      saveStateToStorage(state.files, targetId, state.stdin, state.folders, nextOpenIds);

      return {
        ...state,
        openFileIds: nextOpenIds,
        activeFileId: nextOpenIds.length > 0 ? targetId : null,
        recentlyClosedFileIds: recentlyClosed,
        code: activeFile ? activeFile.content : '',
        detectedLanguage: activeFile ? resolveLanguage(activeFile?.language, activeFile?.name) : state.detectedLanguage,
        errorLine: null,
      };
    }

    case 'CLOSE_TABS_TO_RIGHT': {
      const targetId = action.payload || state.activeFileId;
      if (!targetId) return state;

      const currentOpen = state.openFileIds || [];
      const idx = currentOpen.indexOf(targetId);
      if (idx === -1) return state;

      const remainingOpenIds = currentOpen.slice(0, idx + 1);
      const closed = currentOpen.slice(idx + 1);
      const recentlyClosed = [
        ...closed,
        ...(state.recentlyClosedFileIds || []).filter((id) => !closed.includes(id)),
      ].slice(0, 20);

      const newActiveId = remainingOpenIds.includes(state.activeFileId)
        ? state.activeFileId
        : targetId;
      const activeFile = state.files.find((f) => f.id === newActiveId);

      saveStateToStorage(state.files, newActiveId, state.stdin, state.folders, remainingOpenIds);

      return {
        ...state,
        openFileIds: remainingOpenIds,
        activeFileId: newActiveId,
        recentlyClosedFileIds: recentlyClosed,
        code: activeFile ? activeFile.content : '',
        detectedLanguage: activeFile ? resolveLanguage(activeFile?.language, activeFile?.name) : state.detectedLanguage,
        errorLine: null,
      };
    }

    case 'CLOSE_ALL_TABS': {
      const currentOpen = state.openFileIds || [];
      const recentlyClosed = [
        ...currentOpen,
        ...(state.recentlyClosedFileIds || []).filter((id) => !currentOpen.includes(id)),
      ].slice(0, 20);

      saveStateToStorage(state.files, null, state.stdin, state.folders, []);

      return {
        ...state,
        openFileIds: [],
        activeFileId: null,
        recentlyClosedFileIds: recentlyClosed,
        code: '',
        errorLine: null,
      };
    }

    case 'CLOSE_MAC_FOLDER': {
      setActiveLocalFolderPath(null);
      saveStateToStorage([], null, '', [], []);
      return {
        ...state,
        folderPath: null,
        currentWorkspaceName: 'No Folder Opened',
        files: [],
        folders: [],
        openFileIds: [],
        activeFileId: null,
        recentlyClosedFileIds: [],
        code: '',
        errorLine: null,
      };
    }

    case 'REOPEN_CLOSED_TAB': {
      const recentlyClosed = state.recentlyClosedFileIds || [];
      const currentOpen = state.openFileIds || [];
      const fileToReopenId = recentlyClosed.find(
        (id) => state.files.some((f) => f.id === id) && !currentOpen.includes(id)
      );

      if (!fileToReopenId) return state;

      const targetFile = state.files.find((f) => f.id === fileToReopenId);
      if (!targetFile) return state;

      const nextOpenIds = [...currentOpen, fileToReopenId];
      const remainingClosed = recentlyClosed.filter((id) => id !== fileToReopenId);

      saveStateToStorage(state.files, fileToReopenId, state.stdin, state.folders, nextOpenIds);

      return {
        ...state,
        openFileIds: nextOpenIds,
        activeFileId: fileToReopenId,
        recentlyClosedFileIds: remainingClosed,
        code: targetFile.content,
        detectedLanguage: resolveLanguage(targetFile?.language, targetFile?.name),
        errorLine: null,
      };
    }

    case 'CLOSE_FILE': {
      const fileIdToClose = action.payload;
      const fileToDelete = state.files.find((f) => f.id === fileIdToClose);
      if (isLocalDiskStorageActive() && fileToDelete) {
        deleteFileFromLocalDisk(fileToDelete, state.folderPath || getActiveLocalFolderPath());
      }
      const filteredFiles = state.files.filter((f) => f.id !== fileIdToClose);
      const filteredOpenIds = state.openFileIds.filter((id) => id !== fileIdToClose);

      if (filteredFiles.length === 0) {
        const defaultFile = {
          id: `file-${Date.now()}`,
          name: 'main.py',
          content: getStarterTemplate(71),
          language: defaultLang,
        };
        const resetFiles = [defaultFile];
        const resetOpen = [defaultFile.id];
        saveStateToStorage(resetFiles, defaultFile.id, state.stdin, state.folders, resetOpen);

        return {
          ...state,
          files: resetFiles,
          openFileIds: resetOpen,
          activeFileId: defaultFile.id,
          code: defaultFile.content,
          detectedLanguage: resolveLanguage(defaultFile.language, defaultFile.name),
          terminalHidden: state.terminalHidden,
          errorLine: null,
        };
      }

      let newActiveId = state.activeFileId;
      if (state.activeFileId === fileIdToClose) {
        newActiveId = filteredOpenIds[filteredOpenIds.length - 1] || filteredFiles[0].id;
      }

      const newActiveFile = filteredFiles.find((f) => f.id === newActiveId) || filteredFiles[0];
      const isNewNb = Boolean(
        newActiveFile?.name?.endsWith('.ipynb') ||
        newActiveFile?.language?.monacoLanguage === 'ipynb' ||
        newActiveFile?.language?.id === 710
      );
      const finalOpenIds = filteredOpenIds.includes(newActiveFile.id)
        ? filteredOpenIds
        : [...filteredOpenIds, newActiveFile.id];

      saveStateToStorage(filteredFiles, newActiveId, state.stdin, state.folders, finalOpenIds);

      return {
        ...state,
        files: filteredFiles,
        openFileIds: finalOpenIds,
        activeFileId: newActiveId,
        code: newActiveFile.content,
        detectedLanguage: resolveLanguage(newActiveFile?.language, newActiveFile?.name),
        terminalHidden: state.terminalHidden,
        errorLine: null,
      };
    }

    case 'RENAME_FILE': {
      const { id, newName } = action.payload;
      const trimmed = newName.trim();
      if (!trimmed) return state;

      const fileToRename = state.files.find((f) => f.id === id);
      if (isLocalDiskStorageActive() && fileToRename) {
        renameFileOnLocalDisk(fileToRename, trimmed, state.folderPath || getActiveLocalFolderPath());
      }

      // Auto-sanitize invalid filename identifiers (e.g. "01java.java" -> "java_01.java")
      const { sanitizedPath: sanitizedNewName } = sanitizeFilenameIdentifier(trimmed);
      const langFromExt = getLanguageFromFilename(sanitizedNewName);

      const updatedFiles = state.files.map((file) => {
        if (file.id === id) {
          let content = file.content;
          const newLang = langFromExt || file.language;
          if (newLang?.id === 62) {
            content = syncJavaClassWithFilename(content, sanitizedNewName);
          }
          return {
            ...file,
            name: sanitizedNewName,
            content,
            language: newLang,
          };
        }
        return file;
      });

      let updatedFolders = state.folders;
      if (trimmed.includes('/')) {
        const folderPart = trimmed.substring(0, trimmed.lastIndexOf('/'));
        if (!updatedFolders.includes(folderPart)) {
          updatedFolders = [...updatedFolders, folderPart];
        }
      }

      const currentActive = updatedFiles.find((f) => f.id === state.activeFileId);
      saveStateToStorage(updatedFiles, state.activeFileId, state.stdin, updatedFolders, state.openFileIds);

      return {
        ...state,
        files: updatedFiles,
        folders: updatedFolders,
        detectedLanguage: resolveLanguage(currentActive?.language, currentActive?.name),
      };
    }

    case 'ADD_FOLDER': {
      const folderName = action.payload.trim().replace(/\/+$/, '');
      if (!folderName || state.folders.includes(folderName)) return state;

      const updatedFolders = [...state.folders, folderName];
      saveStateToStorage(state.files, state.activeFileId, state.stdin, updatedFolders, state.openFileIds);

      return {
        ...state,
        folders: updatedFolders,
      };
    }

    case 'RENAME_FOLDER': {
      const { oldName, newName } = action.payload;
      const cleanNew = newName.trim().replace(/\/+$/, '');
      if (!cleanNew || cleanNew === oldName) return state;

      const updatedFolders = state.folders.map((f) =>
        f === oldName ? cleanNew : f.startsWith(`${oldName}/`) ? `${cleanNew}/${f.slice(oldName.length + 1)}` : f
      );
      const updatedFiles = state.files.map((file) => {
        if (file.name.startsWith(`${oldName}/`)) {
          return {
            ...file,
            name: `${cleanNew}/${file.name.slice(oldName.length + 1)}`,
          };
        }
        return file;
      });

      saveStateToStorage(updatedFiles, state.activeFileId, state.stdin, updatedFolders, state.openFileIds);

      return {
        ...state,
        folders: updatedFolders,
        files: updatedFiles,
      };
    }

    case 'DELETE_FOLDER': {
      const folderToDelete = action.payload;
      const updatedFolders = state.folders.filter(
        (f) => f !== folderToDelete && !f.startsWith(`${folderToDelete}/`)
      );
      let updatedFiles = state.files.filter((f) => !f.name.startsWith(`${folderToDelete}/`));

      if (updatedFiles.length === 0) {
        const defaultFile = {
          id: `file-${Date.now()}`,
          name: 'main.py',
          content: getStarterTemplate(71),
          language: defaultLang,
        };
        updatedFiles = [defaultFile];
      }

      let newActiveId = state.activeFileId;
      if (!updatedFiles.some((f) => f.id === newActiveId)) {
        newActiveId = updatedFiles[0].id;
      }
      const newActiveFile = updatedFiles.find((f) => f.id === newActiveId) || updatedFiles[0];

      saveStateToStorage(updatedFiles, newActiveId, state.stdin, updatedFolders);

      return {
        ...state,
        folders: updatedFolders,
        files: updatedFiles,
        activeFileId: newActiveId,
        code: newActiveFile.content,
        detectedLanguage: resolveLanguage(newActiveFile?.language, newActiveFile?.name),
      };
    }

    case 'SET_EXECUTION_STATUS':
      return { ...state, executionStatus: action.payload };

    case 'SET_EXECUTION_RESULT':
      return {
        ...state,
        output: action.payload.output ?? action.payload.stdout ?? '',
        stderr: action.payload.error ?? action.payload.stderr ?? '',
        compileOutput: action.payload.compilerWarnings ?? action.payload.compile_output ?? '',
        plots: action.payload.plots || [],
        htmlOutput: action.payload.html || '',
        executionTime: action.payload.time,
        executionMemory: action.payload.memory,
        executionMemoryMeasured: action.payload.memoryMeasured === true,
        lastRunSource: action.payload.runSource ?? null,
        lastRunFileId: action.payload.runFileId ?? null,
        errorLine: action.payload.errorLine,
        sqlData: action.payload.sqlData || null,
        executionStatus: action.payload.success ? 'success' : 'error',
        compilerInfo: action.payload.compilerInfo || null,
        compilerCommand:
          typeof action.payload.compilerCommand === 'string'
            ? action.payload.compilerCommand
            : typeof action.payload.compilerInfo?.command === 'string'
            ? action.payload.compilerInfo.command
            : null,
      };

    case 'SET_STDIN': {
      saveStateToStorage(state.files, state.activeFileId, action.payload, state.folders, state.openFileIds);
      return { ...state, stdin: action.payload };
    }
    case 'SET_INPUT_DESCRIPTION':
      return { ...state, inputDescription: action.payload };
    case 'SET_AI_EXPLANATION':
      return { ...state, aiExplanation: action.payload };
    case 'ADD_CHAT_MESSAGE':
      {
        const activeChatId = state.activeChatId || `lucia-${Date.now()}`;
        const chatMessages = [...state.chatMessages, action.payload];
        const existing = state.chatHistories.find((chat) => chat.id === activeChatId);
        const firstUserMessage = chatMessages.find((message) => message.role === 'user');
        const generatedTitle = String(firstUserMessage?.content || 'New Lucia chat').replace(/\s+/g, ' ').trim().slice(0, 54);
        const updatedChat = {
          id: activeChatId,
          title: existing?.title || generatedTitle || 'New Lucia chat',
          messages: chatMessages,
          updatedAt: Date.now(),
        };
        const chatHistories = [updatedChat, ...state.chatHistories.filter((chat) => chat.id !== activeChatId)].slice(0, 40);
        return { ...state, chatMessages, chatHistories, activeChatId };
      }
    case 'NEW_LUCIA_CHAT':
      return { ...state, activeChatId: null, chatMessages: [], chatTyping: false };
    case 'OPEN_LUCIA_CHAT': {
      const chat = state.chatHistories.find((item) => item.id === action.payload);
      return chat ? { ...state, activeChatId: chat.id, chatMessages: chat.messages, chatTyping: false } : state;
    }
    case 'DELETE_LUCIA_CHAT': {
      const chatHistories = state.chatHistories.filter((chat) => chat.id !== action.payload);
      const isActive = state.activeChatId === action.payload;
      return { ...state, chatHistories, activeChatId: isActive ? null : state.activeChatId, chatMessages: isActive ? [] : state.chatMessages };
    }
    case 'RENAME_LUCIA_CHAT':
      return {
        ...state,
        chatHistories: state.chatHistories.map((chat) => chat.id === action.payload.id
          ? { ...chat, title: String(action.payload.title || '').trim().slice(0, 54) || chat.title }
          : chat),
      };
    case 'SET_CHAT_TYPING':
      return { ...state, chatTyping: action.payload };
    case 'TOGGLE_SIDEBAR':
      return { ...state, sidebarOpen: !state.sidebarOpen };
    case 'SET_SIDEBAR':
      return { ...state, sidebarOpen: action.payload };
    case 'TOGGLE_EXPLORER':
      return { ...state, explorerOpen: !state.explorerOpen };
    case 'SET_EXPLORER':
      return { ...state, explorerOpen: action.payload };
    case 'SET_EXPLORER_WIDTH':
      return { ...state, explorerWidth: action.payload };
    case 'TOGGLE_HINT_MODAL':
      return { ...state, hintModalOpen: !state.hintModalOpen, hintLevel: 1, currentHint: null };
    case 'SET_HINT':
      return { ...state, currentHint: action.payload, hintLevel: action.payload.level };
    case 'SET_HINT_LEVEL':
      return { ...state, hintLevel: action.payload };
    case 'SET_SELECTION':
      return {
        ...state,
        selectedCode: action.payload,
        selectionRange: action.range || null,
        selectionLine: action.line !== undefined ? action.line : null,
      };
    case 'TOGGLE_PRACTICE':
      return { ...state, practiceOpen: !state.practiceOpen };
    case 'TOGGLE_SHARE_MODAL':
      return { ...state, shareModalOpen: !state.shareModalOpen };
    case 'SET_SHARE_MODAL':
      return { ...state, shareModalOpen: action.payload };
    case 'TOGGLE_HISTORY_MODAL':
      return { ...state, historyModalOpen: !state.historyModalOpen };
    case 'SET_HISTORY_MODAL':
      return { ...state, historyModalOpen: action.payload };
    case 'SET_WORKSPACES_MODAL':
      return { ...state, workspacesModalOpen: action.payload };
    case 'TOGGLE_WORKSPACES_MODAL':
      return { ...state, workspacesModalOpen: !state.workspacesModalOpen };
    case 'TOGGLE_TEMPLATES_MODAL':
      return { ...state, templatesModalOpen: !state.templatesModalOpen };
    case 'SET_TEMPLATES_MODAL':
      return { ...state, templatesModalOpen: action.payload };
    case 'SET_TERMINAL_TAB':
      return { ...state, activeTerminalTab: action.payload, terminalHidden: false };
    case 'SET_WEB_PREVIEW_OPEN':
      return { ...state, webPreviewOpen: Boolean(action.payload) };
    case 'SET_WELCOME_MODAL':
      return { ...state, welcomeModalOpen: action.payload };
    case 'SET_CURRENT_WORKSPACE_META': {
      const { id, name, subjectId } = action.payload || {};
      setCurrentWorkspaceMeta({ id, name, subjectId: subjectId || null });
      return {
        ...state,
        currentWorkspaceId: id,
        currentWorkspaceName: name,
        subjectId: subjectId || state.subjectId || null,
      };
    }
    case 'LOAD_WORKSPACE_STATE': {
      const { files, folders, activeFileId, stdin, id, name, currentWorkspaceId, currentWorkspaceName, subjectId } = action.payload;
      if (action.payload.folderPath) {
        setActiveLocalFolderPath(action.payload.folderPath);
      }
      const validFiles = Array.isArray(files) && files.length > 0 ? normalizeLoadedFiles(files) : state.files;
      const nextActiveId = activeFileId || validFiles[0]?.id;
      const nextActiveFile = validFiles.find((f) => f.id === nextActiveId) || validFiles[0];
      const requestedOpenIds = Array.isArray(action.payload.openFileIds)
        ? action.payload.openFileIds.filter((fileId) => validFiles.some((file) => file.id === fileId))
        : null;
      const openIds = requestedOpenIds?.length ? requestedOpenIds : validFiles.map((f) => f.id);
      const nextWsId = currentWorkspaceId || id || state.currentWorkspaceId;
      const nextWsName = currentWorkspaceName || name || state.currentWorkspaceName;
      const nextSubjectId = subjectId !== undefined ? subjectId : (action.payload.subjectId || state.subjectId || null);
      saveStateToStorage(validFiles, nextActiveId, stdin ?? state.stdin, folders || [], openIds, nextWsId, nextWsName, nextSubjectId);
      return {
        ...state,
        currentWorkspaceId: nextWsId,
        currentWorkspaceName: nextWsName,
        subjectId: nextSubjectId,
        folderPath: action.payload.folderPath || state.folderPath || null,
        files: validFiles,
        folders: folders || [],
        openFileIds: openIds,
        activeFileId: nextActiveId,
        code: nextActiveFile ? nextActiveFile.content : state.code,
        detectedLanguage: resolveLanguage(nextActiveFile?.language, nextActiveFile?.name),
        stdin: stdin !== undefined ? stdin : state.stdin,
      };
    }
    case 'SET_FILES': {
      const updatedFiles = normalizeLoadedFiles(action.payload);
      const curActiveFile = updatedFiles.find((f) => f.id === state.activeFileId) || updatedFiles[0];
      saveStateToStorage(updatedFiles, state.activeFileId, state.stdin, state.folders, state.openFileIds);
      return {
        ...state,
        files: updatedFiles,
        code: curActiveFile ? curActiveFile.content : state.code,
        detectedLanguage: resolveLanguage(curActiveFile?.language, curActiveFile?.name),
      };
    }
    case 'SET_SAVE_AS_MODAL':
      return {
        ...state,
        saveAsModalOpen: action.payload.isOpen,
        saveAsTargetFile: action.payload.targetFile || null,
      };
    case 'SET_AUTH_MODAL':
      return { ...state, authModalOpen: action.payload };
    case 'SET_GIT_BRANCH':
      return { ...state, gitBranch: action.payload };
    case 'SET_GIT_SYNC_STATUS':
      return {
        ...state,
        gitAhead: action.payload.ahead !== undefined ? action.payload.ahead : state.gitAhead,
        gitBehind: action.payload.behind !== undefined ? action.payload.behind : state.gitBehind,
      };
    case 'SET_GIT_SYNCING':
      return { ...state, gitSyncing: action.payload };
    case 'SET_BRANCH_MODAL_OPEN':
      return { ...state, branchModalOpen: action.payload };
    case 'TOGGLE_COLLAB_MODAL':
      return { ...state, collabModalOpen: !state.collabModalOpen };
    case 'SET_COLLAB_MODAL':
      return { ...state, collabModalOpen: action.payload };
    case 'SET_INCOMING_MODAL':
      return {
        ...state,
        incomingModalOpen: action.payload.isOpen,
        incomingUpdate: action.payload.updateData || null,
      };
    case 'SET_COLLAB_ROOM':
      return {
        ...state,
        collabRoomId: action.payload,
        collabPeers: [],
        roomChatMessages: [],
        roomTypingUsers: [],
        unreadRoomChatCount: 0,
        incomingModalOpen: false,
        incomingUpdate: null,
      };
    case 'SET_ROOM_CONNECTION':
      return { ...state, roomConnection: action.payload };
    case 'SET_COLLAB_PEERS':
      return { ...state, collabPeers: action.payload };
    case 'ADD_ROOM_CHAT_MSG':
      if (state.roomChatMessages.some(({ id, senderClientId }) =>
        id === action.payload.id && senderClientId === action.payload.senderClientId)) return state;
      return {
        ...state,
        roomChatMessages: [...state.roomChatMessages, action.payload].sort((a, b) => a.seq - b.seq).slice(-100),
        unreadRoomChatCount:
          state.roomChatDrawerOpen || action.initial || action.payload.senderClientId === CLIENT_ID
            ? state.unreadRoomChatCount
            : state.unreadRoomChatCount + 1,
      };
    case 'SET_ROOM_TYPING':
      return { ...state, roomTypingUsers: action.payload };
    case 'TOGGLE_ROOM_CHAT_DRAWER':
      return {
        ...state,
        roomChatDrawerOpen: !state.roomChatDrawerOpen,
        unreadRoomChatCount: !state.roomChatDrawerOpen ? 0 : state.unreadRoomChatCount,
      };
    case 'SET_ROOM_CHAT_DRAWER':
      return {
        ...state,
        roomChatDrawerOpen: action.payload,
        unreadRoomChatCount: action.payload ? 0 : state.unreadRoomChatCount,
      };
    case 'SET_ROOM_AUTO_SYNC':
      return { ...state, roomAutoSync: action.payload };
    case 'CLEAR_UNREAD_ROOM_CHAT':
      return { ...state, unreadRoomChatCount: 0 };
    case 'SET_CLIPBOARD_FILE':
      return { ...state, clipboardFile: action.payload };
    case 'TOGGLE_SPLIT_VIEW': {
      const willOpen = !state.splitViewOpen;
      let newSplitFileId = state.splitActiveFileId;
      if (willOpen && !newSplitFileId) {
        const otherFile = state.files.find((f) => f.id !== state.activeFileId) || state.files[0];
        newSplitFileId = otherFile ? otherFile.id : null;
      }
      return {
        ...state,
        splitViewOpen: willOpen,
        splitActiveFileId: newSplitFileId,
      };
    }
    case 'SET_SPLIT_VIEW': {
      let newSplitFileId = state.splitActiveFileId;
      if (action.payload && !newSplitFileId) {
        const otherFile = state.files.find((f) => f.id !== state.activeFileId) || state.files[0];
        newSplitFileId = otherFile ? otherFile.id : null;
      }
      return {
        ...state,
        splitViewOpen: Boolean(action.payload),
        splitActiveFileId: newSplitFileId,
      };
    }
    case 'SET_SPLIT_PANE_TYPE':
      return { ...state, splitPaneType: action.payload };
    case 'SET_SPLIT_ACTIVE_FILE':
      return { ...state, splitActiveFileId: action.payload };
    case 'SET_SPLIT_PDF':
      return { ...state, splitPdfData: action.payload };
    case 'SET_SPLIT_RATIO':
      return { ...state, splitRatio: action.payload };
    case 'SET_SPLIT_CODE': {
      const { fileId, content } = action.payload;
      return {
        ...state,
        files: state.files.map((f) => (f.id === fileId ? { ...f, content } : f)),
      };
    }
    case 'SET_SPLIT_STDIN':
      return {
        ...state,
        splitExecution: { ...state.splitExecution, stdin: action.payload },
      };
    case 'SET_SPLIT_EXECUTION_STATUS':
      return {
        ...state,
        splitExecution: { ...state.splitExecution, executionStatus: action.payload },
      };
    case 'SET_SPLIT_EXECUTION_RESULT':
      return {
        ...state,
        splitExecution: {
          ...state.splitExecution,
          output: action.payload.output ?? '',
          stderr: action.payload.error ?? action.payload.stderr ?? '',
          compileOutput: action.payload.compileOutput ?? '',
          executionStatus: action.payload.status ?? (action.payload.success ? 'success' : 'error'),
          executionTime: action.payload.time ?? null,
          executionMemory: action.payload.memory ?? null,
        },
      };
    case 'SET_ACTIVE_USER':
      return { ...state, activeUser: action.payload };
    case 'TOGGLE_FOCUS_MODE':
      return { ...state, focusMode: !state.focusMode };
    case 'SET_FOCUS_MODE':
      return { ...state, focusMode: Boolean(action.payload) };

    case 'TOGGLE_NAVBAR_MINIMIZED': {
      const next = !state.navbarMinimized;
      try {
        localStorage.setItem('fullcode_navbar_minimized', String(next));
      } catch {}
      return { ...state, navbarMinimized: next };
    }
    case 'SET_NAVBAR_MINIMIZED': {
      try {
        localStorage.setItem('fullcode_navbar_minimized', String(action.payload));
      } catch {}
      return { ...state, navbarMinimized: Boolean(action.payload) };
    }
    case 'TOGGLE_TERMINAL': {
      return { ...state, terminalHidden: !state.terminalHidden };
    }
    case 'SET_TERMINAL_HIDDEN': {
      return { ...state, terminalHidden: Boolean(action.payload) };
    }
    case 'REORDER_TABS': {
      const { sourceId, targetId } = action.payload;
      if (!sourceId || !targetId || sourceId === targetId) return state;
      const currentTabs = [...state.openFileIds];
      const sourceIndex = currentTabs.indexOf(sourceId);
      const targetIndex = currentTabs.indexOf(targetId);
      if (sourceIndex === -1 || targetIndex === -1) return state;
      currentTabs.splice(sourceIndex, 1);
      currentTabs.splice(targetIndex, 0, sourceId);
      saveStateToStorage(state.files, state.activeFileId, state.stdin, state.folders, currentTabs);
      return {
        ...state,
        openFileIds: currentTabs,
      };
    }
    case 'HYDRATE_USER_WORKSPACE': {
      const payload = action.payload;
      const safeFiles = normalizeLoadedFiles(payload.files || []);
      const curFile = safeFiles.find((f) => f.id === payload.activeFileId) || safeFiles[0];
      return {
        ...state,
        activeUser: payload.activeUser,
        files: safeFiles,
        folders: payload.folders || [],
        activeFileId: payload.activeFileId,
        openFileIds: payload.openFileIds || [payload.activeFileId],
        stdin: payload.stdin || '',
        code: curFile ? curFile.content : '',
        detectedLanguage: resolveLanguage(curFile?.language, curFile?.name),
        config: payload.config || state.config,
        output: '',
        stderr: '',
        compileOutput: '',
        errorLine: null,
      };
    }
    case 'TOGGLE_SETTINGS':
      return { ...state, settingsModalOpen: !state.settingsModalOpen };
    case 'SET_INCOGNITO_MODE': {
      const active = Boolean(action.payload);
      setIncognitoActive(active);
      return { ...state, incognitoMode: active };
    }
    case 'RESET_WORKSPACE_EPHEMERAL': {
      const resetFiles = action.payload.files;
      const activeId = action.payload.activeFileId;
      const targetFile = resetFiles.find((f) => f.id === activeId) || resetFiles[0];
      const lang = resolveLanguage(targetFile?.language, targetFile?.name);
      return {
        ...state,
        files: resetFiles,
        activeFileId: activeId,
        code: targetFile ? targetFile.content : '',
        detectedLanguage: lang,
        folders: [],
        openFileIds: action.payload.openFileIds || [activeId],
        stdin: '',
        output: '',
        stderr: '',
        compileOutput: '',
        executionTime: null,
        executionMemory: null,
        errorLine: null,
      };
    }
    case 'UPDATE_CONFIG':
      return { ...state, config: { ...state.config, ...action.payload } };
    case 'SET_CURSOR':
      return { ...state, cursorPosition: action.payload };
    case 'SHOW_TOAST':
      return { ...state, toast: action.payload };
    case 'CLEAR_TOAST':
      return { ...state, toast: null };
    case 'CLEAR_OUTPUT':
      return {
        ...state,
        output: '',
        stderr: '',
        compileOutput: '',
        executionStatus: 'idle',
        executionTime: null,
        executionMemory: null,
        errorLine: null,
        aiExplanation: '',
      };
    case 'NAVIGATE_PAGE': {
      const page = action.payload;
      try {
        if (page && page !== 'settings' && page !== 'pets') {
          localStorage.setItem(STORAGE_LAST_PAGE_KEY, page);
        }
      } catch {}
      return { ...state, currentPage: page };
    }
    case 'SET_FILE_ERRORS': {
      return {
        ...state,
        fileErrors: {
          ...state.fileErrors,
          [action.payload.fileId]: action.payload.errors,
        },
      };
    }
    case 'OPEN_GIT_DIFF': {
      return {
        ...state,
        activeDiffFile: action.payload,
      };
    }
    case 'CLOSE_GIT_DIFF': {
      return {
        ...state,
        activeDiffFile: null,
      };
    }
    default:
      return state;
  }
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  useEffect(() => {
    if (isIncognitoActive()) return;
    persistChatHistory(state.chatHistories, state.activeChatId);
  }, [state.chatHistories, state.activeChatId]);

  useEffect(() => {
    if (isIncognitoActive()) return;
    try {
      const raw = localStorage.getItem(STORAGE_FILES_KEY);
      const manifest = raw ? JSON.parse(raw) : null;
      if (!isIndexedWorkspaceManifest(manifest)) return;
      const workspaceId = getCurrentWorkspaceMeta()?.id || 'ws_default';
      loadLocalWorkspaceSnapshot(workspaceId).then((snapshot) => {
        if (!snapshot || !Array.isArray(snapshot.files) || snapshot.files.length === 0) return;
        dispatch({
          type: 'LOAD_WORKSPACE_STATE',
          payload: {
            files: snapshot.files,
            folders: snapshot.folders || [],
            activeFileId: snapshot.activeFileId,
            openFileIds: snapshot.openFileIds,
            stdin: snapshot.stdin || '',
            currentWorkspaceId: workspaceId,
            currentWorkspaceName: snapshot.workspaceName,
            subjectId: snapshot.subjectId,
          },
        });
      }).catch((error) => {
        console.warn('Could not restore the IndexedDB workspace snapshot:', error);
      });
    } catch (error) {
      console.warn('Could not read the IndexedDB workspace pointer:', error);
    }
  }, []);

  useEffect(() => {
    if (isIncognitoActive() || sharedPayload) return;
    if (localStorage.getItem(STORAGE_FILES_KEY)) return;
    const workspaceId = getCurrentWorkspaceMeta()?.id || 'ws_default';
    loadCloudWorkspace(workspaceId).then((workspace) => {
      if (!workspace || !Array.isArray(workspace.files) || workspace.files.length === 0) return;
      dispatch({
        type: 'LOAD_WORKSPACE_STATE',
        payload: {
          files: workspace.files,
          folders: workspace.folders || [],
          activeFileId: workspace.activeFileId,
          openFileIds: workspace.openFileIds,
          stdin: workspace.stdin || '',
          id: workspace.id,
          name: workspace.name,
          subjectId: workspace.subjectId,
        },
      });
    });
  }, []);

  // Synchronize CSS data-theme and custom 3-color palette
  useEffect(() => {
    const theme = state.config?.theme || 'antigravity-google';
    document.documentElement.setAttribute('data-theme', theme);
    document.body.setAttribute('data-theme', theme);
    if (theme === 'baby-pink' || theme === 'light') {
      document.documentElement.classList.remove('dark');
      document.body.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
      document.body.classList.add('dark');
    }
    if (theme === 'custom' && state.config?.customPalette) {
      applyCustomPalette(state.config.customPalette);
    } else {
      clearCustomPaletteOverrides();
    }
    if (theme === 'liquid-glass' || state.config?.liquidGlass?.enabled) {
      applyLiquidGlassTheme(state.config?.liquidGlass || {});
    } else {
      stopLiquidGlassTheme(theme === 'custom');
    }
    window.dispatchEvent(new CustomEvent('fullcode-theme-changed', { detail: { theme } }));
  }, [state.config?.theme, state.config?.customPalette, state.config?.liquidGlass]);

  // Synchronize URL hash with multi-page router state
  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash;
      let page = 'editor';
      if (hash === '#/pets') page = 'pets';
      else if (hash.includes('settings')) page = 'settings';
      else if (hash.includes('test-suite')) page = 'test-suite';
      else if (hash.includes('/sql')) page = 'sql';
      else if (hash.includes('notebooks') || hash.includes('setup')) page = 'notebook-setup';
      else if (hash.includes('exam') || hash.includes('test')) page = 'exam';
      else if (hash.includes('templates')) page = 'templates';
      else if (hash.includes('practice')) page = 'practice';
      else if (hash.includes('git') || hash.includes('source-control')) page = 'git';
      else if (hash.includes('login') || hash.includes('auth') || hash.includes('welcome') || hash.includes('signup')) {
        dispatch({ type: 'SET_WELCOME_MODAL', payload: true });
        page = 'editor';
      }
      dispatch({ type: 'NAVIGATE_PAGE', payload: page });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Listen for individual Jupyter notebook cell outputs to synchronize with Terminal / OutputPanel
  useEffect(() => {
    const handleJupyterCellOutput = (e) => {
      const detail = e?.detail;
      if (!detail) return;
      dispatch({
        type: 'SET_EXECUTION_RESULT',
        payload: {
          success: detail.success !== false && !detail.error,
          output: detail.output || '',
          error: detail.error || null,
          time: detail.time || '0.000',
          memory: detail.memory || 0,
          statusCode: detail.error ? 1 : 0,
        },
      });
      dispatch({ type: 'SET_EXECUTION_STATUS', payload: 'idle' });
    };

    window.addEventListener('jupyter-cell-output', handleJupyterCellOutput);
    return () => window.removeEventListener('jupyter-cell-output', handleJupyterCellOutput);
  }, []);

  const toastTimeoutRef = useRef(null);
  const showToast = useCallback((message, duration = 2500) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    dispatch({ type: 'SHOW_TOAST', payload: message });
    toastTimeoutRef.current = setTimeout(() => {
      dispatch({ type: 'CLEAR_TOAST' });
    }, duration);
  }, []);

  const handleSelectLanguage = useCallback((langObj, loadTemplate = false) => {
    dispatch({
      type: 'SET_LANGUAGE',
      payload: { language: langObj, loadTemplate },
    });
  }, []);

  const handleAddFile = useCallback((name, content, folder, openTab = true) => {
    dispatch({
      type: 'ADD_FILE',
      payload: { name, content, folder, openTab },
    });
  }, []);

  const handleImportFiles = useCallback((files, options = {}) => {
    dispatch({ type: 'IMPORT_FILES_BATCH', payload: { files, ...options } });
  }, []);

  // Create sequential file (e.g. file_01.java, file_02.java) via Ctrl+N / Cmd+N
  const handleCreateSequentialFile = useCallback(() => {
    const { fullName, baseName, ext } = getNextSequentialFilename(
      state.files,
      state.activeFileId,
      state.detectedLanguage
    );

    const initialContent = getSequentialFileStarterContent(baseName, ext);

    dispatch({
      type: 'ADD_FILE',
      payload: {
        name: fullName,
        content: initialContent,
        folder: null,
        openTab: true,
      },
    });

    showToast(`Created ${fullName} 📄`);
  }, [state.files, state.activeFileId, state.detectedLanguage, showToast]);

  const handleSelectFile = useCallback((id) => {
    dispatch({ type: 'SELECT_FILE', payload: id });
  }, []);

  const handleCloseTab = useCallback((id) => {
    dispatch({ type: 'CLOSE_TAB', payload: id });
  }, []);

  const handleCloseOtherTabs = useCallback((id) => {
    dispatch({ type: 'CLOSE_OTHER_TABS', payload: id });
  }, []);

  const handleCloseTabsToRight = useCallback((id) => {
    dispatch({ type: 'CLOSE_TABS_TO_RIGHT', payload: id });
  }, []);

  const handleCloseAllTabs = useCallback(() => {
    dispatch({ type: 'CLOSE_ALL_TABS' });
  }, []);

  const handleReopenClosedTab = useCallback(() => {
    dispatch({ type: 'REOPEN_CLOSED_TAB' });
  }, []);

  const handleCloseFile = useCallback((id) => {
    dispatch({ type: 'CLOSE_FILE', payload: id });
  }, []);

  const handleRenameFile = useCallback((id, newName) => {
    dispatch({ type: 'RENAME_FILE', payload: { id, newName } });
    showToast(`Renamed file to ${newName} ✏️`);
  }, [showToast]);

  const handleAddFolder = useCallback((folderName) => {
    dispatch({ type: 'ADD_FOLDER', payload: folderName });
    showToast(`Created folder ${folderName}/ 📁`);
  }, [showToast]);

  const handleRenameFolder = useCallback((oldName, newName) => {
    dispatch({ type: 'RENAME_FOLDER', payload: { oldName, newName } });
    showToast(`Renamed folder to ${newName}/ ✏️`);
  }, [showToast]);

  const handleDeleteFolder = useCallback((folderName) => {
    dispatch({ type: 'DELETE_FOLDER', payload: folderName });
    showToast(`Deleted folder ${folderName}/ 🗑️`);
  }, [showToast]);

  // Duplicate file: creates a cloned copy in the workspace
  const handleDuplicateFile = useCallback((fileOrId) => {
    const file = typeof fileOrId === 'object' && fileOrId !== null
      ? fileOrId
      : state.files.find((f) => f.id === fileOrId);
    if (!file) return;

    const originalName = file.name;
    const lastSlash = originalName.lastIndexOf('/');
    const folderPart = lastSlash !== -1 ? originalName.substring(0, lastSlash) : null;
    const baseNameWithExt = lastSlash !== -1 ? originalName.substring(lastSlash + 1) : originalName;

    const dotIdx = baseNameWithExt.lastIndexOf('.');
    let base = baseNameWithExt;
    let ext = '';
    if (dotIdx !== -1) {
      base = baseNameWithExt.substring(0, dotIdx);
      ext = baseNameWithExt.substring(dotIdx);
    }

    const duplicateBaseName = `${base}_copy${ext}`;
    const duplicateFullName = folderPart ? `${folderPart}/${duplicateBaseName}` : duplicateBaseName;

    let contentToCopy = file.content || '';
    if (file.language?.id === 62 || duplicateFullName.endsWith('.java')) {
      contentToCopy = syncJavaClassWithFilename(contentToCopy, duplicateFullName);
    }

    dispatch({
      type: 'ADD_FILE',
      payload: {
        name: duplicateFullName,
        content: contentToCopy,
        folder: folderPart,
        openTab: true,
      },
    });

    showToast(`Duplicated "${baseNameWithExt}" as copy 📋`);
  }, [state.files, showToast]);

  // Copy file content directly to clipboard
  const handleCopyFileContent = useCallback((fileOrId) => {
    const file = typeof fileOrId === 'object' && fileOrId !== null
      ? fileOrId
      : state.files.find((f) => f.id === fileOrId);
    if (!file) return;

    const text = file.content || '';
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => showToast(`Copied code of "${file.name}" to clipboard! 📄`))
        .catch(() => showToast(`Copied code of "${file.name}" to clipboard! 📄`));
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(`Copied code of "${file.name}" to clipboard! 📄`);
    }
  }, [state.files, showToast]);

  // Copy file path to clipboard
  const handleCopyFilePath = useCallback((fileOrId) => {
    const file = typeof fileOrId === 'object' && fileOrId !== null
      ? fileOrId
      : state.files.find((f) => f.id === fileOrId);
    if (!file) return;

    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(file.name)
        .then(() => showToast(`Copied path "${file.name}"! 🔗`))
        .catch(() => showToast(`Copied path "${file.name}"! 🔗`));
    }
  }, [state.files, showToast]);

  // Copy file as a real File object to system clipboard + in-app clipboard
  const handleCopyFileAsFile = useCallback(async (fileOrId) => {
    const file = typeof fileOrId === 'object' && fileOrId !== null
      ? fileOrId
      : state.files.find((f) => f.id === fileOrId);
    if (!file) return;

    const baseName = file.name.split('/').pop() || 'file.txt';
    const content = file.content || '';
    const mime = getFileMimeType(baseName) || 'text/plain';

    // 1. Create genuine Web File instance
    const fileBlob = new Blob([content], { type: mime });
    const fileObj = new File([fileBlob], baseName, {
      type: mime,
      lastModified: Date.now(),
    });

    let systemClipboardWritten = false;

    // 2. Write to system clipboard as File via ClipboardItem
    if (typeof ClipboardItem !== 'undefined' && navigator?.clipboard?.write) {
      try {
        const itemRecord = {};

        // Browsers require a supported MIME type. We check ClipboardItem.supports
        if (typeof ClipboardItem.supports === 'function' && ClipboardItem.supports(mime)) {
          itemRecord[mime] = fileObj;
        } else {
          itemRecord['text/plain'] = fileObj;
        }

        // Attach custom web format if supported for lossless file metadata transfer
        try {
          if (typeof ClipboardItem.supports === 'function' && ClipboardItem.supports('web application/vnd.compiler.file+json')) {
            itemRecord['web application/vnd.compiler.file+json'] = new Blob(
              [JSON.stringify({
                name: baseName,
                path: file.name,
                content,
                language: file.language,
                size: content.length,
                isFile: true,
              })],
              { type: 'application/json' }
            );
          }
        } catch {}

        const item = new ClipboardItem(itemRecord);
        await navigator.clipboard.write([item]);
        systemClipboardWritten = true;
      } catch (err) {
        console.warn('Writing File to system clipboard failed, trying text/plain fallback:', err);
        try {
          const fallbackItem = new ClipboardItem({ 'text/plain': fileObj });
          await navigator.clipboard.write([fallbackItem]);
          systemClipboardWritten = true;
        } catch {}
      }
    }

    if (!systemClipboardWritten && navigator?.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(content);
      } catch {}
    }

    // 3. Set clipboard file in App state & window for fast, reliable in-app file operations
    dispatch({
      type: 'SET_CLIPBOARD_FILE',
      payload: {
        file: { ...file },
        fileObj,
        name: baseName,
        copiedAt: Date.now(),
      },
    });

    try {
      window.__compilerClipboardFile = {
        name: baseName,
        path: file.name,
        content,
        language: file.language,
        timestamp: Date.now(),
      };
      sessionStorage.setItem('compiler_clipboard_file', JSON.stringify(window.__compilerClipboardFile));
    } catch {}

    showToast(`Copied file "${baseName}" to clipboard! 📁`);
  }, [state.files, showToast]);

  // Paste copied file into a target folder (or root workspace)
  const handlePasteFile = useCallback((targetFolder = '') => {
    let sourceFile = state.clipboardFile?.file;
    if (!sourceFile) {
      try {
        const stored = sessionStorage.getItem('compiler_clipboard_file');
        if (stored) sourceFile = JSON.parse(stored);
      } catch {}
    }
    if (!sourceFile) {
      showToast('Clipboard is empty. Copy a file first! 📋');
      return;
    }

    const baseNameWithExt = sourceFile.name.split('/').pop();
    const targetPath = targetFolder ? `${targetFolder}/${baseNameWithExt}` : baseNameWithExt;

    // Resolve naming collisions gracefully (e.g. Main (1).java)
    let finalPath = targetPath;
    let counter = 1;
    const dotIdx = baseNameWithExt.lastIndexOf('.');
    const base = dotIdx !== -1 ? baseNameWithExt.substring(0, dotIdx) : baseNameWithExt;
    const ext = dotIdx !== -1 ? baseNameWithExt.substring(dotIdx) : '';

    while (state.files.some((f) => f.name === finalPath)) {
      const copyName = `${base} (${counter})${ext}`;
      finalPath = targetFolder ? `${targetFolder}/${copyName}` : copyName;
      counter++;
    }

    let finalContent = sourceFile.content || '';
    if (finalPath.endsWith('.java')) {
      finalContent = syncJavaClassWithFilename(finalContent, finalPath);
    }

    dispatch({
      type: 'ADD_FILE',
      payload: {
        name: finalPath,
        content: finalContent,
        folder: targetFolder || null,
        openTab: true,
      },
    });

    showToast(`Pasted "${finalPath.split('/').pop()}"! 📋`);
  }, [state.clipboardFile, state.files, showToast]);

  // Toggle or force split view
  const handleToggleSplitView = useCallback((forcedState = null) => {
    if (forcedState !== null) {
      dispatch({ type: 'SET_SPLIT_VIEW', payload: forcedState });
    } else {
      dispatch({ type: 'TOGGLE_SPLIT_VIEW' });
    }
  }, []);

  // Set the active file displayed in the second/split pane
  const handleSetSplitActiveFile = useCallback((fileId) => {
    dispatch({ type: 'SET_SPLIT_ACTIVE_FILE', payload: fileId });
    dispatch({ type: 'SET_SPLIT_PANE_TYPE', payload: 'file' });
  }, []);

  // Switch right pane type: 'file' | 'pdf'
  const handleSetSplitPaneType = useCallback((type) => {
    dispatch({ type: 'SET_SPLIT_PANE_TYPE', payload: type });
  }, []);

  // Upload or set a PDF for the split pane
  const handleUploadSplitPdf = useCallback((fileOrBlob, fileName = 'document.pdf') => {
    if (!fileOrBlob) return;
    try {
      const url = URL.createObjectURL(fileOrBlob);
      const name = fileOrBlob.name || fileName;
      const size = fileOrBlob.size || 0;
      dispatch({
        type: 'SET_SPLIT_PDF',
        payload: { name, url, size },
      });
      dispatch({ type: 'SET_SPLIT_PANE_TYPE', payload: 'pdf' });
      dispatch({ type: 'SET_SPLIT_VIEW', payload: true });
      showToast(`Loaded "${name}" in Split PDF Viewer 📄`);
    } catch (err) {
      showToast(`Failed to load PDF: ${err.message}`);
    }
  }, [showToast]);

  // Close active split PDF
  const handleCloseSplitPdf = useCallback(() => {
    if (state.splitPdfData?.url) {
      try { URL.revokeObjectURL(state.splitPdfData.url); } catch {}
    }
    dispatch({ type: 'SET_SPLIT_PDF', payload: null });
    dispatch({ type: 'SET_SPLIT_PANE_TYPE', payload: 'file' });
  }, [state.splitPdfData]);

  // Update code content inside split pane
  const handleSplitCodeChange = useCallback((fileId, newContent) => {
    dispatch({
      type: 'SET_SPLIT_CODE',
      payload: { fileId, content: newContent },
    });
  }, []);

  // Execute the code in Pane 2 independently
  const handleRunSplitCode = useCallback(async () => {
    const splitFile = state.files.find((f) => f.id === state.splitActiveFileId) || state.files[1] || state.files[0];
    if (!splitFile) {
      showToast('No file to run in split pane ⚠️');
      return;
    }

    dispatch({ type: 'SET_SPLIT_EXECUTION_STATUS', payload: 'running' });

    try {
      const codeToRun = splitFile.content || '';
      const lang = resolveLanguage(splitFile.language, splitFile.name);
      const effectiveStdin = state.splitExecution?.stdin || '';

      const result = await executeCode(codeToRun, lang.id, effectiveStdin, state.files, splitFile.name);

      dispatch({
        type: 'SET_SPLIT_EXECUTION_RESULT',
        payload: {
          output: result.output || '',
          stderr: result.error || result.stderr || '',
          compileOutput: result.compileOutput || '',
          success: result.success,
          time: result.time,
          memory: result.memory,
        },
      });
      showToast(`Finished running ${splitFile.name} in Terminal 2 🚀`);
    } catch (err) {
      dispatch({
        type: 'SET_SPLIT_EXECUTION_RESULT',
        payload: {
          output: '',
          stderr: err.message || 'Execution failed',
          success: false,
        },
      });
    }
  }, [state.files, state.splitActiveFileId, state.splitExecution?.stdin, showToast]);

  // Save single active file: Opens "Save As" modal for custom name & target selection
  const handleSaveActiveFile = useCallback((targetFile = null) => {
    const fileToSave = targetFile || state.files.find((f) => f.id === state.activeFileId) || state.files[0];
    if (!fileToSave) return;
    dispatch({
      type: 'SET_SAVE_AS_MODAL',
      payload: { isOpen: true, targetFile: fileToSave },
    });
  }, [state.files, state.activeFileId]);

  // Download entire workspace folder or specific folder as a ZIP archive
  const handleDownloadWorkspace = useCallback(async (targetFolder = null) => {
    try {
      const zip = new JSZip();
      const filesToInclude = targetFolder
        ? state.files.filter((f) => f.name.startsWith(`${targetFolder}/`))
        : state.files;

      if (filesToInclude.length === 0) {
        showToast('No files to package 📁');
        return;
      }

      showToast('Packaging ZIP archive... 📦');

      const reservedJavaFolders = new Set(filesToInclude.flatMap((file) => {
        const match = file.name.split('/').pop().match(/^(java_\d+)\.ipynb$/i);
        return match ? [match[1].toLowerCase()] : [];
      }));
      const usedJavaFolders = new Set();
      let exportedCount = 0;
      filesToInclude.forEach((file) => {
        const filePath = targetFolder && file.name.startsWith(`${targetFolder}/`)
          ? file.name.slice(targetFolder.length + 1)
          : file.name;
        if (/\.ipynb$/i.test(filePath) && (
          file.language?.notebookLanguage === 'java' || /java/i.test(filePath.split('/').pop())
        )) {
          try {
            const notebook = JSON.parse(file.content);
            if (Array.isArray(notebook.cells) &&
                (notebook.metadata?.kernelspec?.language === 'java' || file.language?.notebookLanguage === 'java')) {
              const numberedNotebook = filePath.split('/').pop().match(/^(java_\d+)\.ipynb$/i);
              const preferredFolder = numberedNotebook?.[1].toLowerCase() || null;
              let number = Number(numberedNotebook?.[1].match(/\d+$/)?.[0]) || 1;
              let folder = `java_${String(number).padStart(2, '0')}`;
              while (usedJavaFolders.has(folder) || (reservedJavaFolders.has(folder) && folder !== preferredFolder)) {
                number++;
                folder = `java_${String(number).padStart(2, '0')}`;
              }
              usedJavaFolders.add(folder);
              const split = splitNotebookCells(notebook, 'java', `${folder}.ipynb`);
              split.files.filter((part) => part.type === 'code').forEach((part) => {
                zip.file(`${folder}/${part.fileName}`, part.content);
                exportedCount++;
              });
              return;
            }
          } catch (error) {
            console.warn('Keeping invalid notebook in workspace export:', filePath, error);
          }
        }
        zip.file(filePath, file.content);
        exportedCount++;
      });

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const anchor = document.createElement('a');
      anchor.href = url;
      const zipFileName = targetFolder ? `${targetFolder}.zip` : 'fullcode-project.zip';
      anchor.download = zipFileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);

      showToast(`Downloaded ${zipFileName} (${exportedCount} files) 📦`);
    } catch (err) {
      console.error('Failed to generate ZIP:', err);
      showToast(`Error generating ZIP: ${err.message}`);
    }
  }, [state.files, showToast]);

  // Switch Active User & Hydrate Isolated Workspace
  const handleSwitchUser = useCallback(async (newUser) => {
    if (!newUser) return;

    // Save previous user's workspace
    const currentUserId = state.activeUser?.id || null;
    saveUserWorkspace(currentUserId, {
      files: state.files,
      folders: state.folders,
      activeFileId: state.activeFileId,
      openFileIds: state.openFileIds,
      stdin: state.stdin,
      config: state.config,
    });

    if (getWorkspaceOwnerId() !== newUser.id) {
      window.location.reload();
      return;
    }

    // Load target user's workspace
    const targetWorkspace = await loadCloudWorkspace(state.currentWorkspaceId || 'ws_default') || loadUserWorkspace(newUser.id);
    let newFiles, newFolders, newActiveId, newOpenIds, newStdin, newConfig;

    if (targetWorkspace && Array.isArray(targetWorkspace.files) && targetWorkspace.files.length > 0) {
      newFiles = targetWorkspace.files;
      newFolders = targetWorkspace.folders || [];
      newActiveId = targetWorkspace.activeFileId || newFiles[0].id;
      newOpenIds = targetWorkspace.openFileIds || [newActiveId];
      newStdin = targetWorkspace.stdin || '';
      newConfig = targetWorkspace.config || state.config;
    } else if ((!state.activeUser || state.activeUser.username?.toLocaleLowerCase() === newUser.username?.toLocaleLowerCase()) && Array.isArray(state.files) && state.files.length > 0) {
      // First sign-in adopts the current guest workspace into this account.
      newFiles = state.files;
      newFolders = state.folders;
      newActiveId = state.activeFileId;
      newOpenIds = state.openFileIds;
      newStdin = state.stdin;
      newConfig = state.config;
    } else {
      const defaultStarter = {
        id: `file-${Date.now()}`,
        name: 'main.py',
        content: getStarterTemplate(71),
        language: getLanguageById(71),
      };
      newFiles = [defaultStarter];
      newFolders = [];
      newActiveId = defaultStarter.id;
      newOpenIds = [defaultStarter.id];
      newStdin = '';
      newConfig = state.config;
    }

    dispatch({
      type: 'HYDRATE_USER_WORKSPACE',
      payload: {
        activeUser: newUser,
        files: newFiles,
        folders: newFolders,
        activeFileId: newActiveId,
        openFileIds: newOpenIds,
        stdin: newStdin,
        config: newConfig,
      },
    });

    saveStateToStorage(newFiles, newActiveId, newStdin, newFolders, newOpenIds);
  }, [state.activeUser, state.files, state.folders, state.activeFileId, state.openFileIds, state.stdin, state.config, state.currentWorkspaceId]);

  // Logout User & Return to Guest Workspace
  const handleLogoutUser = useCallback(async () => {
    if (state.activeUser) {
      saveUserWorkspace(state.activeUser.id, {
        files: state.files,
        folders: state.folders,
        activeFileId: state.activeFileId,
        openFileIds: state.openFileIds,
        stdin: state.stdin,
        config: state.config,
      });
    }
    await logoutUser();
    window.location.reload();
    return true;

  }, [state.activeUser, state.files, state.folders, state.activeFileId, state.openFileIds, state.stdin, state.config, showToast]);

  const switchUserRef = useRef(handleSwitchUser);
  useEffect(() => { switchUserRef.current = handleSwitchUser; }, [handleSwitchUser]);
  useEffect(() => {
    if (getVerifiedUserId()) return;
    let cancelled = false;
    restoreAuthSession().then(async (result) => {
      if (!cancelled && result.authenticated && result.user) await switchUserRef.current(result.user);
    }).catch((error) => console.warn('[Auth] Could not restore session:', error));
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const onSyncError = (event) => showToast(`Cloud sync issue: ${event.detail?.message || 'Local files remain available.'}`);
    window.addEventListener('fullcode-workspace-sync-error', onSyncError);
    return () => window.removeEventListener('fullcode-workspace-sync-error', onSyncError);
  }, [showToast]);

  const executionRunIdRef = useRef(0);

  const handleStopExecution = useCallback(() => {
    executionRunIdRef.current += 1;
    window.dispatchEvent(new CustomEvent('fullcode-stop-execution'));
    dispatch({
      type: 'SET_EXECUTION_RESULT',
      payload: {
        success: false,
        output: state.stdout || '',
        error: 'Execution stopped by user.',
        time: '0.000',
        statusCode: 130,
      },
    });
    showToast('Execution stopped ⏹️');
  }, [state.stdout, showToast]);

  const handleRunCode = useCallback(async () => {
    const activeFile = state.files.find((f) => f.id === state.activeFileId) || state.files[0];
    const isNotebook = Boolean(
      activeFile?.name?.endsWith('.ipynb') ||
      state.detectedLanguage?.id === 710 ||
      state.detectedLanguage?.monacoLanguage === 'ipynb' ||
      activeFile?.language?.id === 710
    );

    // If active file is a Jupyter Notebook, trigger cell execution in notebook UI ONLY.
    // Do NOT open terminal, do NOT set status to running in terminal, do NOT execute raw file in Judge0.
    if (isNotebook) {
      window.dispatchEvent(new CustomEvent('jupyter-run-active-cell'));
      return;
    }

    dispatch({ type: 'SET_EXECUTION_STATUS', payload: 'running' });
    dispatch({ type: 'SET_TERMINAL_HIDDEN', payload: false });

    try {
      const hasSelection = Boolean(state.selectedCode && state.selectedCode.trim());
      const codeToRun = hasSelection ? state.selectedCode.trim() : (activeFile?.content || '');

      // Auto-record snapshot in version history
      if (activeFile) {
        recordSnapshot(activeFile.name, codeToRun, state.detectedLanguage?.name, 'Code Run');
      }

      let effectiveStdin = state.stdin;

      // Auto Input Detection on Run (only when code actually calls an input-reading function, ignoring comments & strings)
      const activeLangId = state.detectedLanguage?.id || activeFile?.language?.id || 71;
      const sanitizedCode = codeToRun
        .replace(/\/\/.*$/gm, '')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/#.*$/gm, '')
        .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');

      const expectsInput = (() => {
        if (activeLangId === 62) {
          // Java: only if Scanner/System.in or BufferedReader/Console actually reads input (avoid Iterator.next() false positives)
          const hasScanner = /\bScanner\b/.test(sanitizedCode) && /\bSystem\.in\b/.test(sanitizedCode);
          const hasBufferedReader = /\bBufferedReader\b/.test(sanitizedCode) && /\bSystem\.in\b/.test(sanitizedCode);
          return (
            (hasScanner && /\.\s*(?:next|nextLine|nextInt|nextDouble|nextFloat|nextLong|nextShort|nextByte|nextBoolean|hasNext\w*)\s*\(/.test(sanitizedCode)) ||
            (hasBufferedReader && /\.\s*readLine\s*\(/.test(sanitizedCode)) ||
            /\bSystem\.in\.read\s*\(/.test(sanitizedCode) ||
            /\bSystem\.console\s*\(\s*\)\s*\.\s*read(?:Line|Password)\s*\(/.test(sanitizedCode)
          );
        }
        if (activeLangId === 71) {
          return /\binput\s*\(|\bsys\.stdin\.(?:read|readline|readlines)\b/.test(sanitizedCode);
        }
        if (activeLangId === 50 || activeLangId === 54) {
          return /\b(?:std::)?cin\s*>>|\b(?:std::)?getline\s*\(\s*(?:std::)?cin\b|\b(?:scanf|getchar|gets)\s*\(|\bfgets\s*\([^,]+,[^,]+,\s*stdin\s*\)/.test(sanitizedCode);
        }
        if (activeLangId === 63 || activeLangId === 74) {
          return /\bprompt\s*\(|\breadlineSync\.|\bcreateInterface\s*\(|\bfs\.readFileSync\s*\(\s*0\b/.test(sanitizedCode);
        }
        if (activeLangId === 60) {
          return /\bfmt\.Scan(?:f|ln)?\s*\(|\bbufio\.New(?:Reader|Scanner)\s*\(\s*os\.Stdin\s*\)/.test(sanitizedCode);
        }
        if (activeLangId === 73) {
          return /\.\s*read_line\s*\(|\bio::stdin\s*\(/.test(sanitizedCode);
        }
        if (activeLangId === 51) {
          return /\bConsole\.Read(?:Line|Key)?\s*\(/.test(sanitizedCode);
        }
        if (activeLangId === 78) {
          return /\breadln(?:OrNull)?\s*\(|\breadLine\s*\(|\.\s*(?:next|nextLine|nextInt|nextDouble|nextLong)\s*\(/.test(sanitizedCode);
        }
        if (activeLangId === 83) {
          return /\breadLine\s*\(/.test(sanitizedCode);
        }
        if (activeLangId === 72) {
          return /\bgets\b|\bSTDIN\.read\b/.test(sanitizedCode);
        }
        if (activeLangId === 68) {
          return /\bfgets\s*\(\s*STDIN\b|\breadline\s*\(/.test(sanitizedCode);
        }
        return false;
      })();

      if (expectsInput && (!effectiveStdin || !effectiveStdin.trim())) {
        if (state.config?.autoGenerateInput === false) {
          if (isLocalEnvironment()) {
            window.__fullcodePendingInteractiveRun = true;
            dispatch({ type: 'SET_TERMINAL_HIDDEN', payload: false });
            dispatch({ type: 'SET_TERMINAL_TAB', payload: 'interactive' });
            showToast('Live Terminal active — type your input directly in the terminal ⌨️');
            setTimeout(() => {
              window.dispatchEvent(new CustomEvent('fullcode-start-interactive-run'));
            }, 40);
            return;
          }
          dispatch({ type: 'SET_TERMINAL_HIDDEN', payload: false });
          dispatch({ type: 'SET_TERMINAL_TAB', payload: 'input' });
          dispatch({ type: 'SET_EXECUTION_STATUS', payload: 'idle' });
          showToast('Auto-Generate Input is OFF — enter stdin below or run on macOS app for live terminal input.');
          return;
        }

        const hasMatrix =
          /matrix|grid|2d|2D|\[\s*\]\s*\[/.test(codeToRun) ||
          (/for.*for/.test(codeToRun) && /input|scanf|cin|scan|read|nextInt/.test(codeToRun));
        const hasArray =
          /array|arr|list|vector/.test(codeToRun) ||
          (/for/.test(codeToRun) && /input|scanf|cin|scan|read|nextInt/.test(codeToRun));

        if (hasMatrix) {
          effectiveStdin = '3 3\n1 2 3\n4 5 6\n7 8 9';
        } else if (hasArray) {
          effectiveStdin = '5\n10 20 30 40 50';
        } else {
          effectiveStdin = '42\nHello World';
        }

        dispatch({ type: 'SET_STDIN', payload: effectiveStdin });
        showToast('Auto-generated input for code execution 💡');
      }

      // Always switch back to normal Output tab for standard execution so user isn't stuck on Interactive tab
      if (state.terminalTab === 'interactive' || state.terminalTab === 'input') {
        dispatch({ type: 'SET_TERMINAL_TAB', payload: 'output' });
      }

      const runId = ++executionRunIdRef.current;
      const result = await executeCode(
        codeToRun,
        state.detectedLanguage?.id || 71,
        effectiveStdin,
        state.files,
        activeFile?.name || ''
      );

      if (runId !== executionRunIdRef.current) return;

      dispatch({ type: 'SET_EXECUTION_RESULT', payload: { ...result, runSource: codeToRun, runFileId: activeFile?.id } });

      if (result.error) {
        recordMistake({
          userId: state.activeUser?.id || getVerifiedUserId() || 'guest',
          language: state.detectedLanguage?.name || activeFile?.language?.name || 'Code',
          errorText: result.error,
          codeSnippet: codeToRun,
          source: 'compiler',
        });
        explainError(codeToRun, result.error, state.detectedLanguage?.name)
          .then((res) => {
            const explanationText = typeof res === 'string' ? res : (res?.content || res?.markdown || res?.explanation || '');
            if (explanationText) {
              dispatch({ type: 'SET_AI_EXPLANATION', payload: explanationText });
            }
          })
          .catch(() => {});
      }
    } catch (err) {
      dispatch({
        type: 'SET_EXECUTION_RESULT',
        payload: {
          success: false,
          output: '',
          error: err.message || 'Execution failed',
          time: null,
          memory: null,
        },
      });
    }
  }, [state.files, state.activeFileId, state.selectedCode, state.stdin, state.detectedLanguage, state.config?.autoGenerateInput, showToast]);

  const handleExplainCode = useCallback(async (forcedMode = null) => {
    const activeFile = state.files.find((f) => f.id === state.activeFileId) || state.files[0];
    if (!activeFile) return;
    const hasSelection = Boolean(state.selectedCode && state.selectedCode.trim());
    const codeToExplain = hasSelection ? state.selectedCode.trim() : (activeFile.content || '');

    try {
      showToast('Generating AI explanation... 🧠');
      dispatch({ type: 'SET_AI_EXPLANATION', payload: '⏳ **Analyzing code structure and logic...**' });

      const hasError = Boolean(state.stderr || state.compileOutput);
      const shouldExplainError = forcedMode === 'error' || (forcedMode !== 'code' && hasError);

      if (shouldExplainError) {
        const err = state.stderr || state.compileOutput;
        const res = await explainError(codeToExplain, err, state.detectedLanguage?.name || activeFile.language?.name);
        const text = typeof res === 'string' ? res : (res?.content || res?.markdown || res?.explanation || '');
        dispatch({ type: 'SET_AI_EXPLANATION', payload: text });
      } else {
        const res = await explainCode(codeToExplain, state.detectedLanguage?.name || activeFile.language?.name);
        const text = typeof res === 'string' ? res : (res?.content || res?.markdown || res?.explanation || String(res || ''));
        dispatch({ type: 'SET_AI_EXPLANATION', payload: text });
      }
      showToast('AI Explanation ready! ✨');
    } catch (err) {
      showToast(`AI Explanation error: ${err.message}`);
      dispatch({ type: 'SET_AI_EXPLANATION', payload: `❌ **Failed to generate explanation:** ${err.message}` });
    }
  }, [state.files, state.activeFileId, state.selectedCode, state.stderr, state.compileOutput, state.detectedLanguage, showToast]);

  const handleFormatCode = useCallback(() => {
    const activeFile = state.files.find((f) => f.id === state.activeFileId) || state.files[0];
    if (!activeFile) return;

    try {
      const formatted = formatCode(activeFile.content, activeFile.language?.id || 71);
      if (formatted !== activeFile.content) {
        dispatch({ type: 'SET_CODE', payload: formatted });
        recordSnapshot(activeFile.name, formatted, activeFile.language?.name, 'Auto Format');
        showToast('Code formatted cleanly ✨');
      } else {
        showToast('Code is already cleanly formatted 👍');
      }
    } catch (err) {
      showToast(`Format failed: ${err.message}`);
    }
  }, [state.files, state.activeFileId, showToast]);

  const handleGenerateInputs = useCallback(async () => {
    const activeFile = state.files.find((f) => f.id === state.activeFileId) || state.files[0];
    try {
      showToast('Generating smart inputs with AI...');
      const genResult = await generateInputs(activeFile.content, state.detectedLanguage?.name);
      const newInput = typeof genResult === 'string' ? genResult : (genResult?.input || '');
      const newDesc = genResult?.description || '';

      dispatch({ type: 'SET_STDIN', payload: newInput });
      if (newDesc) {
        dispatch({ type: 'SET_INPUT_DESCRIPTION', payload: newDesc });
      }

      showToast('New input generated! Running code... ✨');

      // Immediately run code with fresh input so the output changes live
      dispatch({ type: 'SET_EXECUTION_STATUS', payload: 'running' });
      const hasSelection = Boolean(state.selectedCode && state.selectedCode.trim());
      const codeToRun = hasSelection ? state.selectedCode.trim() : activeFile.content;

      const result = await executeCode(
        codeToRun,
        state.detectedLanguage?.id,
        newInput,
        state.files,
        activeFile?.name || ''
      );

      dispatch({ type: 'SET_EXECUTION_RESULT', payload: result });
    } catch (err) {
      showToast(`Error: ${err.message}`);
    }
  }, [state.files, state.activeFileId, state.detectedLanguage, state.selectedCode, showToast]);

  const handleGetHint = useCallback(async () => {
    const activeFile = state.files.find((f) => f.id === state.activeFileId) || state.files[0];
    try {
      const hint = await getLogicHint(
        activeFile.content,
        state.detectedLanguage?.name || 'Python 3',
        state.hintLevel
      );
      dispatch({ type: 'SET_HINT', payload: { ...hint, level: state.hintLevel } });
    } catch (err) {
      showToast(`Error fetching hint: ${err.message}`);
    }
  }, [state.files, state.activeFileId, state.detectedLanguage, state.hintLevel, showToast]);

  const chatRequestPending = useRef(false);
  const handleSendMessage = useCallback(
    async (userMessage, explanationMode = null) => {
      if (chatRequestPending.current || !String(userMessage || '').trim()) return;
      chatRequestPending.current = true;
      dispatch({
        type: 'ADD_CHAT_MESSAGE',
        payload: { role: 'user', content: userMessage, timestamp: Date.now() },
      });

      dispatch({ type: 'SET_CHAT_TYPING', payload: true });

      try {
        const activeFile = state.files.find((f) => f.id === state.activeFileId) || state.files[0];
        const mentionedFile = state.files.find((f) => {
          const base = String(f.name || '').split('/').pop();
          return base && userMessage.toLowerCase().includes(base.toLowerCase());
        });
        const targetFile = explanationMode ? activeFile : (mentionedFile || activeFile);
        const editFile = !explanationMode && /\b(edit|modify|update|change|fix|refactor|rewrite|implement|add|remove|delete|write|insert|convert|optimize)\b/i.test(userMessage);
        const language = targetFile?.language?.name || state.detectedLanguage?.name || 'Python 3';
        const content = targetFile?.content || '';
        let reply;
        if (explanationMode === 'error') {
          reply = await explainError(state.lastRunSource || content, state.stderr || state.compileOutput, language);
        } else if (explanationMode === 'code') {
          reply = await explainCode(state.selectedCode?.trim() || content, language);
        } else {
          reply = await chatWithAI(userMessage, content, language, state.output, state.stderr, state.chatMessages, editFile, state.files, targetFile?.name || '');
        }

        const editProposal =
          editFile && targetFile
            ? extractFileEditProposal(reply, state.files, targetFile)
            : null;

        if (editProposal) {
          dispatch({ type: 'APPLY_AI_FILE_EDIT', payload: editProposal });
          showToast(`Lucia updated ${editProposal.fileName} ✨`);
        }

        dispatch({
          type: 'ADD_CHAT_MESSAGE',
          payload: { role: 'assistant', content: reply, timestamp: Date.now(), editProposal },
        });
      } catch (err) {
        dispatch({
          type: 'ADD_CHAT_MESSAGE',
          payload: {
            role: 'assistant',
            content: `I encountered an error: ${err.message}`,
            timestamp: Date.now(),
          },
        });
      } finally {
        chatRequestPending.current = false;
        dispatch({ type: 'SET_CHAT_TYPING', payload: false });
      }
    },
    [state.files, state.activeFileId, state.detectedLanguage, state.output, state.stderr, state.compileOutput, state.selectedCode, state.lastRunSource, state.chatMessages, showToast]
  );

  const activeUserRef = useRef(state.activeUser);
  useEffect(() => { activeUserRef.current = state.activeUser; }, [state.activeUser]);

  const handleJoinCollabRoom = useCallback((roomId, create = false) =>
    joinCollabRoom(roomId, activeUserRef.current, {
      onJoined: (joinedId) => {
        dispatch({ type: 'SET_COLLAB_ROOM', payload: joinedId });
        dispatch({ type: 'SET_COLLAB_MODAL', payload: false });
        dispatch({ type: 'SET_WELCOME_MODAL', payload: false });
        dispatch({ type: 'SET_ROOM_CHAT_DRAWER', payload: true });
        history.replaceState(null, '', `#room=${joinedId}`);
      },
      onStatus: (status) => dispatch({ type: 'SET_ROOM_CONNECTION', payload: status }),
      onPeers: (peers) => dispatch({ type: 'SET_COLLAB_PEERS', payload: peers }),
      onTyping: (peers) => dispatch({ type: 'SET_ROOM_TYPING', payload: peers }),
      onMessage: (message, initial) => {
        if (message.type === 'CHAT_MESSAGE') {
          dispatch({ type: 'ADD_ROOM_CHAT_MSG', payload: message, initial });
        } else if (message.type === 'PUSH_WORKSPACE' && !initial) {
          dispatch({ type: 'SET_INCOMING_MODAL', payload: { isOpen: true, updateData: message } });
        }
      },
    }, create), []);

  const handlePullRoomChanges = useCallback(() => {
    const snapshot = getLatestRoomSnapshot(state.collabRoomId);
    if (snapshot) {
      dispatch({ type: 'SET_INCOMING_MODAL', payload: { isOpen: true, updateData: snapshot } });
    } else {
      showToast('No workspace has been shared in this room yet.');
    }
  }, [state.collabRoomId, showToast]);

  const handleLeaveCollabRoom = useCallback(() => {
    leaveCollabRoom();
    dispatch({ type: 'SET_COLLAB_ROOM', payload: null });
    dispatch({ type: 'SET_ROOM_CONNECTION', payload: 'disconnected' });
    dispatch({ type: 'SET_ROOM_CHAT_DRAWER', payload: false });
  }, []);

  const handleSendRoomChatMessage = useCallback(async (text, codeSnippet = null) => {
    const message = await sendRoomChatMessage(text, codeSnippet);
    dispatch({ type: 'ADD_ROOM_CHAT_MSG', payload: message });
  }, []);

  const handleSendRoomTyping = useCallback((isTyping) => sendRoomTyping(isTyping), []);

  const handleAcceptIncomingChanges = useCallback(() => {
    const updateData = state.incomingUpdate;
    if (!updateData || !Array.isArray(updateData.files)) return;

    // Merge incoming files
    const incomingFiles = updateData.files;
    const incomingFolders = updateData.folders || [];

    const existingFileNames = new Set(incomingFiles.map((f) => f.name));
    const retainedFiles = state.files.filter((f) => !existingFileNames.has(f.name));

    const mergedFiles = [
      ...incomingFiles.map((f) => ({
        id: f.id || `file-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        name: f.name,
        content: f.content,
        language: f.language || getLanguageFromFilename(f.name),
        isLocked: Boolean(f.isLocked),
      })),
      ...retainedFiles,
    ];

    const mergedFolders = Array.from(new Set([...state.folders, ...incomingFolders]));
    const nextActiveId = mergedFiles[0]?.id || state.activeFileId;

    saveStateToStorage(mergedFiles, nextActiveId, state.stdin, mergedFolders, [nextActiveId]);

    dispatch({
      type: 'HYDRATE_USER_WORKSPACE',
      payload: {
        activeUser: state.activeUser,
        files: mergedFiles,
        folders: mergedFolders,
        activeFileId: nextActiveId,
        openFileIds: [nextActiveId],
        stdin: state.stdin,
        config: state.config,
      },
    });

    dispatch({
      type: 'SET_INCOMING_MODAL',
      payload: { isOpen: false, updateData: null },
    });

    showToast(`Applied ${incomingFiles.length} workspace file(s) from ${updateData.sender?.username || 'room'}! 🚀`);
  }, [state.incomingUpdate, state.files, state.folders, state.activeFileId, state.stdin, state.activeUser, state.config, showToast]);

  const handleDeclineIncomingChanges = useCallback(() => {
    dispatch({
      type: 'SET_INCOMING_MODAL',
      payload: { isOpen: false, updateData: null },
    });
    showToast('Declined workspace update ❌');
  }, [showToast]);

  // Invite links open the room on arrival, including links opened in an existing tab.
  useEffect(() => {
    const joinFromLink = () => {
      const code = getRoomFromUrl();
      if (!code || !isValidRoomId(code)) return;
      handleJoinCollabRoom(normalizeRoomId(code)).catch((error) => {
        showToast(error.message);
        dispatch({ type: 'SET_COLLAB_MODAL', payload: true });
      });
    };
    joinFromLink();
    window.addEventListener('hashchange', joinFromLink);
    return () => window.removeEventListener('hashchange', joinFromLink);
  }, [handleJoinCollabRoom, showToast]);

  const handleUpdateConfig = useCallback((updates) => {
    const merged = updateConfig(updates);
    dispatch({ type: 'UPDATE_CONFIG', payload: merged });
  }, []);

  const handleReorderTabs = useCallback((sourceId, targetId) => {
    dispatch({ type: 'REORDER_TABS', payload: { sourceId, targetId } });
  }, []);

  // Real Git & Branch Management Handlers
  const handleGitPush = useCallback(() => {
    try {
      dispatch({ type: 'SET_GIT_SYNCING', payload: true });
      const res = pushToRemote('origin');
      const sync = getSyncStatus();
      dispatch({ type: 'SET_GIT_SYNC_STATUS', payload: sync });
      showToast(`Pushed ${res.pushedCount} commit(s) to origin/${res.branch} 🚀`);
    } catch (err) {
      showToast(`Push failed: ${err.message}`);
    } finally {
      dispatch({ type: 'SET_GIT_SYNCING', payload: false });
    }
  }, [showToast]);

  const handleGitPull = useCallback(() => {
    try {
      dispatch({ type: 'SET_GIT_SYNCING', payload: true });
      const res = pullFromRemote('origin');
      const sync = getSyncStatus();
      dispatch({ type: 'SET_GIT_SYNC_STATUS', payload: sync });
      if (res.upToDate) {
        showToast(`Already up to date with origin/${res.branch} 🌿`);
      } else {
        showToast(`Pulled ${res.pulledCount} commit(s) from origin/${res.branch} 📥`);
      }
    } catch (err) {
      showToast(`Pull failed: ${err.message}`);
    } finally {
      dispatch({ type: 'SET_GIT_SYNCING', payload: false });
    }
  }, [showToast]);

  const handleGitSync = useCallback(() => {
    try {
      dispatch({ type: 'SET_GIT_SYNCING', payload: true });
      const res = syncWithRemote('origin');
      const sync = getSyncStatus();
      dispatch({ type: 'SET_GIT_SYNC_STATUS', payload: sync });
      showToast(`Synced with origin/${res.branch} (↓${res.pulled} ↑${res.pushed}) 🔄`);
    } catch (err) {
      showToast(`Sync failed: ${err.message}`);
    } finally {
      dispatch({ type: 'SET_GIT_SYNCING', payload: false });
    }
  }, [showToast]);

  // Keep git state updated across app actions
  useEffect(() => {
    const handleGitUpdate = () => {
      const curr = getCurrentBranch();
      const sync = getSyncStatus();
      dispatch({ type: 'SET_GIT_BRANCH', payload: curr });
      dispatch({ type: 'SET_GIT_SYNC_STATUS', payload: sync });
    };
    window.addEventListener('fullcode-git-updated', handleGitUpdate);
    return () => window.removeEventListener('fullcode-git-updated', handleGitUpdate);
  }, []);

  const handleToggleFocusMode = useCallback(() => {
    dispatch({ type: 'TOGGLE_FOCUS_MODE' });
  }, []);

  const handleToggleTerminal = useCallback(() => {
    dispatch({ type: 'TOGGLE_TERMINAL' });
  }, []);

  const handleToggleIncognitoMode = useCallback((enabled) => {
    const next = enabled !== undefined ? enabled : !isIncognitoActive();
    setIncognitoActive(next);
    dispatch({ type: 'SET_INCOGNITO_MODE', payload: next });
    if (next) {
      showToast('🕶️ Incognito Mode Activated: Edits will vanish completely on refresh!');
    } else {
      saveStateToStorage(state.files, state.activeFileId, state.stdin, state.folders, state.openFileIds);
      showToast('Standard Mode Restored: Files are now auto-saved to disk 💾');
    }
  }, [state.files, state.activeFileId, state.stdin, state.folders, state.openFileIds, showToast]);

  const handleVanishIncognitoData = useCallback(() => {
    const freshFile = {
      id: `file-${Date.now()}`,
      name: 'main.py',
      content: getStarterTemplate(71),
      language: defaultLang,
    };
    dispatch({
      type: 'RESET_WORKSPACE_EPHEMERAL',
      payload: {
        files: [freshFile],
        activeFileId: freshFile.id,
        openFileIds: [freshFile.id],
      },
    });
    showToast('✨ Incognito Session Vanished! Workspace reset to clean slate.');
  }, [showToast]);

  const handleRestoreSavedWorkspace = useCallback(async () => {
    try {
      const rawFiles = localStorage.getItem(STORAGE_FILES_KEY);
      if (!rawFiles) {
        showToast('No previously saved workspace found in disk memory.');
        return;
      }
      const storedFiles = JSON.parse(rawFiles);
      const storedSnapshot = isIndexedWorkspaceManifest(storedFiles)
        ? await loadLocalWorkspaceSnapshot(getCurrentWorkspaceMeta()?.id || 'ws_default')
        : null;
      if (isIndexedWorkspaceManifest(storedFiles) && !storedSnapshot) {
        showToast('The large workspace snapshot could not be found in browser storage.');
        return;
      }
      const parsedFiles = normalizeLoadedFiles(storedSnapshot?.files || storedFiles);
      const rawFolders = localStorage.getItem(STORAGE_FOLDERS_KEY);
      const parsedFolders = storedSnapshot?.folders || (rawFolders ? JSON.parse(rawFolders) : []);
      const savedActive = storedSnapshot?.activeFileId || localStorage.getItem(STORAGE_ACTIVE_KEY) || parsedFiles[0]?.id;
      const rawTabs = localStorage.getItem(STORAGE_OPEN_TABS_KEY);
      const parsedTabs = storedSnapshot?.openFileIds || (rawTabs ? JSON.parse(rawTabs) : [savedActive]);
      const savedStdin = storedSnapshot?.stdin || localStorage.getItem(STORAGE_STDIN_KEY) || '';

      dispatch({
        type: 'LOAD_WORKSPACE_STATE',
        payload: {
          files: parsedFiles,
          folders: parsedFolders,
          activeFileId: savedActive,
          stdin: savedStdin,
          openFileIds: parsedTabs,
        },
      });
      showToast('Restored your previously saved persistent workspace! 💾');
    } catch (err) {
      console.warn('Failed to restore saved workspace:', err);
      showToast('Could not restore saved workspace.');
    }
  }, [showToast]);

  useEffect(() => {
    if (isIncognitoActive()) {
      showToast('🕶️ Incognito Active: Fresh session. Data vanishes on refresh.');
      return;
    }

    if (isLocalDiskStorageActive()) {
      // Clear legacy workspace files from localStorage so browser storage is strictly for auth/login details
      try {
        localStorage.removeItem(STORAGE_FILES_KEY);
        localStorage.removeItem(STORAGE_FOLDERS_KEY);
      } catch (_) {}

      fetchLocalDiskWorkspace().then((localWs) => {
        if (localWs && Array.isArray(localWs.files) && localWs.files.length > 0) {
          const parsedFiles = normalizeLoadedFiles(
            localWs.files.map((f, idx) => ({
              id: f.id || `local-${idx + 1}`,
              name: f.name,
              content: f.content,
              localPath: f.localPath,
              language: resolveLanguage(getLanguageFromFilename(f.name), f.name),
            }))
          );

          dispatch({
            type: 'LOAD_WORKSPACE_STATE',
            payload: {
              files: parsedFiles,
              folders: localWs.folders || [],
              activeFileId: parsedFiles[0]?.id,
              openFileIds: [parsedFiles[0]?.id],
              workspaceName: localWs.folderName || 'Local Workspace',
              folderPath: localWs.folderPath,
            },
          });
          showToast(`💾 Local Computer Storage: ${localWs.folderName || 'FullCodeWorkspace'}`);
        }
      }).catch((err) => {
        console.warn('Could not load local disk workspace on startup:', err);
      });
    }
  }, [showToast]);

  const handleLoadWorkspaceState = useCallback((workspace) => {
    if (!workspace) return;

    if (saveStorageTimeout) {
      clearTimeout(saveStorageTimeout);
      saveStorageTimeout = null;
    }

    // 1. Auto-save outgoing workspace before switching (guarantees previous files/ipynb are never lost)
    const prevWsId = state.currentWorkspaceId || getCurrentWorkspaceMeta()?.id || `ws_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const prevWsName = state.currentWorkspaceName || getCurrentWorkspaceMeta()?.name || 'Workspace';
    const prevSubjectId = state.subjectId || getCurrentWorkspaceMeta()?.subjectId || null;
    if (state.files && state.files.length > 0) {
      saveActiveWorkspace(
        prevWsId,
        prevWsName,
        state.files,
        state.folders,
        state.activeFileId,
        state.stdin,
        state.detectedLanguage,
        prevSubjectId
      );
    }

    // 2. Set newly active workspace meta
    const targetWsId = workspace.id || workspace.currentWorkspaceId || `ws_${Date.now()}`;
    const targetWsName = workspace.name || workspace.currentWorkspaceName || 'Workspace';
    const targetSubjectId = workspace.subjectId || null;
    setCurrentWorkspaceMeta({ id: targetWsId, name: targetWsName, subjectId: targetSubjectId });

    // 3. Load target workspace state
    dispatch({
      type: 'LOAD_WORKSPACE_STATE',
      payload: {
        ...workspace,
        id: targetWsId,
        name: targetWsName,
        currentWorkspaceId: targetWsId,
        currentWorkspaceName: targetWsName,
        subjectId: targetSubjectId,
      },
    });
  }, [state.currentWorkspaceId, state.currentWorkspaceName, state.subjectId, state.files, state.folders, state.activeFileId, state.stdin, state.detectedLanguage]);

  const value = {
    state,
    collabRoomId: state.collabRoomId,
    collabPeers: state.collabPeers,
    dispatch,
    handleToggleIncognitoMode,
    handleVanishIncognitoData,
    handleRestoreSavedWorkspace,
    isIncognitoActive: Boolean(state.incognitoMode),
    handleGitPush,
    handleGitPull,
    handleGitSync,
    handleSelectLanguage,
    handleAddFile,
    handleImportFiles,
    handleCreateSequentialFile,
    handleSelectFile,
    handleCloseTab,
    handleCloseOtherTabs,
    handleCloseTabsToRight,
    handleCloseAllTabs,
    handleReopenClosedTab,
    handleCloseFile,
    handleRenameFile,
    handleAddFolder,
    handleRenameFolder,
    handleDeleteFolder,
    handleSaveActiveFile,
    handleDuplicateFile,
    handleCopyFileContent,
    handleCopyFilePath,
    handleCopyFileAsFile,
    handlePasteFile,
    handleToggleSplitView,
    handleSetSplitActiveFile,
    handleSetSplitPaneType,
    handleUploadSplitPdf,
    handleCloseSplitPdf,
    handleSplitCodeChange,
    handleRunSplitCode,
    handleDownloadWorkspace,
    handleLoadWorkspaceState,
    handleRunCode,
    handleStopExecution,
    handleFormatCode,
    handleGenerateInputs,
    handleGenerateInput: handleGenerateInputs,
    handleExplainCode,
    handleGetHint,
    handleSendMessage,
    handleUpdateConfig,
    handleSwitchUser,
    handleLogoutUser,
    handleJoinCollabRoom,
    handleLeaveCollabRoom,
    handlePullRoomChanges,
    handleSendRoomChatMessage,
    handleSendRoomTyping,
    handleAcceptIncomingChanges,
    handleDeclineIncomingChanges,
    handleReorderTabs,
    handleToggleFocusMode,
    handleToggleTerminal,
    handleImportZip: async (fileBlobOrBuffer) => {
      try {
        showToast('Unpacking ZIP archive... 📦');
        const zip = new JSZip();
        const loadedZip = await zip.loadAsync(fileBlobOrBuffer);

        const incomingFiles = [];
        const entries = Object.keys(loadedZip.files);

        for (const relativePath of entries) {
          const zipEntry = loadedZip.files[relativePath];
          if (!zipEntry.dir) {
            const text = await zipEntry.async('text');
            const lang = getLanguageFromFilename(relativePath) || defaultLang;
            incomingFiles.push({
              id: `file_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
              name: relativePath,
              content: text,
              language: lang,
            });
          }
        }

        if (incomingFiles.length === 0) {
          showToast('ZIP archive contains no readable code files');
          return;
        }

        incomingFiles.forEach((f) => {
          dispatch({
            type: 'ADD_FILE',
            payload: { name: f.name, content: f.content, folder: null, openTab: true },
          });
        });

        showToast(`Imported ${incomingFiles.length} files from ZIP! 🚀`);
      } catch (err) {
        console.error('Failed to import ZIP:', err);
        showToast(`Error unpacking ZIP: ${err.message}`);
      }
    },
    navigateToPage: (page, tab) => {
      if (typeof window !== 'undefined') {
        const hashMap = {
          'settings': tab ? `#/settings?tab=${encodeURIComponent(tab)}` : '#/settings',
          'pets': '#/pets',
          'notebook-setup': '#/notebooks',
          'exam': '#/exam',
          'exam-test': '#/exam',
          'templates': '#/templates',
          'practice': '#/practice',
          'git': '#/git',
          'sql': '#/sql',
          'test-suite': '#/test-suite',
          'source-control': '#/git',
          'editor': '#/',
        };
        const targetHash = hashMap[page] || '#/';
        const currentHash = window.location.hash || '';
        const isAlreadyOnPage =
          (page === 'editor' && (!currentHash || currentHash === '#/' || currentHash === '#')) ||
          (page !== 'editor' && currentHash === targetHash);

        if (!isAlreadyOnPage) {
          window.location.hash = targetHash;
        }
      }
      dispatch({ type: 'NAVIGATE_PAGE', payload: page });
    },
    setFileErrors: (fileId, errors) => dispatch({ type: 'SET_FILE_ERRORS', payload: { fileId, errors } }),
    showToast,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within an AppProvider');
  return ctx;
}
