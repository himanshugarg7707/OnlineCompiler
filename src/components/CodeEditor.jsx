import { useRef, useCallback, useEffect, useState } from 'react';
import Editor from '@monaco-editor/react';
import { useApp } from '../context/AppContext';
import { registerSnippets, recordVariablesFromCode } from '../services/snippets';
import { validateCodeSyntax } from '../services/syntaxValidatorService';
import { getInlineCompletion } from '../services/aiService';
import { computeDiffHunks, applyHunkToText } from '../services/diffService';
import { registerCrossFileProviders, updateIntelliSenseWorkspace } from '../services/crossFileIntelliSense';
import { trackEditorForHistory } from '../services/editorHistoryService';
import { AlertCircle, Plus, Folder, FolderOpen, RotateCcw, Check, X, GitCompare, ChevronUp, ChevronDown } from 'lucide-react';
import LanguageIcon from './LanguageIcon';
import FileTabs from './FileTabs';
import JupyterNotebookEditor from './JupyterNotebookEditor';
import GitDiffViewer from './GitDiffViewer';
import './CodeEditor.css';

let snippetsRegistered = false;
let inlineCompletionsRegistered = false;

// Theme mapping from config theme to Monaco theme name
const MONACO_THEMES = {
  'antigravity-google': 'fullcode-antigravity-google',
  'liquid-glass': 'fullcode-liquid-glass',
  'dark': 'fullcode-antigravity-google',
  'baby-pink': 'fullcode-baby-pink',
  'baby-pink-dark': 'fullcode-baby-pink-dark',
  'cyberpunk': 'fullcode-cyberpunk',
  'monokai': 'fullcode-monokai',
  'light': 'fullcode-light',
  'nord': 'fullcode-nord',
  'custom': 'fullcode-custom',
};

function getLuminance(hex) {
  const clean = hex.replace('#', '');
  const bigint = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function defineCustomMonacoTheme(monaco, palette) {
  if (!palette || !palette.bg) return;
  const isDark = getLuminance(palette.bg) < 140;
  const cleanHex = (h) => (h ? String(h).replace('#', '') : '');

  monaco.editor.defineTheme('fullcode-custom', {
    base: isDark ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [
      { token: 'comment', foreground: isDark ? '64748b' : '94a3b8', fontStyle: 'italic' },
      { token: 'keyword', foreground: cleanHex(palette.primary) || '00d4ff', fontStyle: 'bold' },
      { token: 'string', foreground: isDark ? '34d399' : '16a34a' },
      { token: 'number', foreground: isDark ? 'fb923c' : 'ea580c' },
      { token: 'type', foreground: cleanHex(palette.secondary) || '8b5cf6' },
      { token: 'function', foreground: cleanHex(palette.primary) || '00d4ff' },
      { token: 'variable', foreground: isDark ? 'f8fafc' : '0f172a' },
      { token: 'operator', foreground: cleanHex(palette.primary) || '00d4ff' },
    ],
    colors: {
      'editor.background': palette.bg,
      'editor.foreground': isDark ? '#f8fafc' : '#0f172a',
      'editor.lineHighlightBackground': isDark ? '#ffffff0f' : '#00000008',
      'editor.selectionBackground': `${palette.primary}35`,
      'editorCursor.foreground': palette.primary || '#00d4ff',
      'editorLineNumber.foreground': isDark ? '#64748b' : '#94a3b8',
      'editorLineNumber.activeForeground': isDark ? '#f8fafc' : '#0f172a',
      'minimap.background': palette.bg,
      'editorGutter.background': palette.bg,
    },
  });
}

export default function CodeEditor() {
  const {
    state,
    handleCodeChange,
    handleSaveActiveFile,
    handleCreateSequentialFile,
    setFileErrors,
    handleSelectFile,
    handleReopenClosedTab,
    dispatch,
  } = useApp();
  const { code, detectedLanguage, errorLine, config } = state;
  const hasOpenTabs = Boolean(state.openFileIds && state.openFileIds.length > 0);
  const activeFile = hasOpenTabs ? (state.files?.find((f) => f.id === state.activeFileId) || state.files?.[0]) : null;
  const editorModelPath = activeFile
    ? `file:///fullcode/${encodeURIComponent(String(state.currentWorkspaceId || 'default'))}/${encodeURIComponent(String(activeFile.id))}`
    : undefined;
  const isNotebook = Boolean(
    activeFile?.name?.endsWith('.ipynb') ||
    detectedLanguage?.monacoLanguage === 'ipynb' ||
    detectedLanguage?.id === 710
  );
  const [liveErrors, setLiveErrors] = useState([]);
  const [diffHunks, setDiffHunks] = useState([]);
  const [activeHunkIdx, setActiveHunkIdx] = useState(0);
  const [diffSource, setDiffSource] = useState('Lucia AI');
  const [proposedFullCode, setProposedFullCode] = useState('');
  const [breakpoints, setBreakpoints] = useState(() => new Set());
  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const decorationsRef = useRef([]);
  const visualizerDecorationsRef = useRef([]);
  const diffDecorationsRef = useRef([]);
  const diffViewZonesRef = useRef([]);
  const breakpointDecorationsRef = useRef([]);
  const debugLineDecorationsRef = useRef([]);
  const isInternalChangeRef = useRef(false);
  const configRef = useRef(config);
  configRef.current = config;
  const lastActiveFileIdRef = useRef(state.activeFileId);
  const handleCreateSeqFileRef = useRef(handleCreateSequentialFile);
  handleCreateSeqFileRef.current = handleCreateSequentialFile;
  const handleSaveActiveFileRef = useRef(handleSaveActiveFile);
  handleSaveActiveFileRef.current = handleSaveActiveFile;

  const activeMonacoTheme = MONACO_THEMES[config?.theme] || 'fullcode-dark';

  const registerCustomThemes = useCallback((monaco) => {
    // 0. Antigravity (Google Official Theme)
    monaco.editor.defineTheme('fullcode-antigravity-google', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '8c909f', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'adc6ff', fontStyle: 'bold' },
        { token: 'string', foreground: '4edea3' },
        { token: 'number', foreground: '4cd7f6' },
        { token: 'type', foreground: 'adc6ff' },
        { token: 'function', foreground: '4cd7f6' },
        { token: 'variable', foreground: 'dae2fd' },
        { token: 'operator', foreground: 'adc6ff' },
        { token: 'delimiter', foreground: 'c2c6d6' },
      ],
      colors: {
        'editor.background': '#0b1326',
        'editor.foreground': '#dae2fd',
        'editor.lineHighlightBackground': '#131b2e80',
        'editor.selectionBackground': '#4d8eff40',
        'editorCursor.foreground': '#adc6ff',
        'editorLineNumber.foreground': '#5c6375',
        'editorLineNumber.activeForeground': '#dae2fd',
        'editor.selectionHighlightBackground': '#4d8eff25',
        'editorBracketMatch.background': '#4d8eff30',
        'editorBracketMatch.border': '#adc6ff',
        'editorIndentGuide.background': '#1f283d',
        'editorIndentGuide.activeBackground': '#3a4663',
        'scrollbarSlider.background': '#adc6ff20',
        'scrollbarSlider.hoverBackground': '#adc6ff40',
        'scrollbarSlider.activeBackground': '#adc6ff60',
        'minimap.background': '#0b1326',
        'editorGutter.background': '#0b1326',
      },
    });

    // 0b. Apple Liquid Glass
    monaco.editor.defineTheme('fullcode-liquid-glass', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '94a3b8', fontStyle: 'italic' },
        { token: 'keyword', foreground: '7dd3fc', fontStyle: 'bold' },
        { token: 'string', foreground: '6ee7b7' },
        { token: 'number', foreground: 'f9a8d4' },
        { token: 'type', foreground: 'c4b5fd' },
        { token: 'function', foreground: '38bdf8' },
        { token: 'variable', foreground: 'f1f5f9' },
        { token: 'operator', foreground: 'a5b4fc' },
      ],
      colors: {
        'editor.background': '#0b101e',
        'editor.foreground': '#f1f5f9',
        'editor.lineHighlightBackground': '#ffffff0a',
        'editor.selectionBackground': '#38bdf835',
        'editorCursor.foreground': '#7dd3fc',
        'editorLineNumber.foreground': '#64748b',
        'editorLineNumber.activeForeground': '#e2e8f0',
        'minimap.background': '#0b101e',
        'editorGutter.background': '#0b101e',
      },
    });

    // 1. Full Code Dark
    monaco.editor.defineTheme('fullcode-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '636d76', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'ff7b72' },
        { token: 'string', foreground: 'a5d6ff' },
        { token: 'number', foreground: '79c0ff' },
        { token: 'type', foreground: 'ffa657' },
        { token: 'function', foreground: 'd2a8ff' },
        { token: 'variable', foreground: 'ffa657' },
        { token: 'operator', foreground: 'ff7b72' },
      ],
      colors: {
        'editor.background': '#0d1117',
        'editor.foreground': '#e6edf3',
        'editor.lineHighlightBackground': '#161b2280',
        'editor.selectionBackground': '#264f7840',
        'editorCursor.foreground': '#00d4ff',
        'editorLineNumber.foreground': '#484f5880',
        'editorLineNumber.activeForeground': '#e6edf3',
        'editor.selectionHighlightBackground': '#264f7830',
        'editorBracketMatch.background': '#264f7830',
        'editorBracketMatch.border': '#264f7850',
        'editorIndentGuide.background': '#21262d',
        'editorIndentGuide.activeBackground': '#30363d',
        'scrollbarSlider.background': '#484f5840',
        'scrollbarSlider.hoverBackground': '#484f5860',
        'scrollbarSlider.activeBackground': '#484f5880',
        'minimap.background': '#0d1117',
        'editorGutter.background': '#0d1117',
      },
    });

    // 2. Baby Pink Theme (Sakura Blossom Light)
    monaco.editor.defineTheme('fullcode-baby-pink', {
      base: 'vs',
      inherit: true,
      rules: [
        { token: 'comment', foreground: 'a87285', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'db2777', fontStyle: 'bold' },
        { token: 'string', foreground: '059669' },
        { token: 'number', foreground: 'd97706' },
        { token: 'type', foreground: '7c3aed' },
        { token: 'function', foreground: 'e11d48' },
        { token: 'variable', foreground: '831843' },
        { token: 'operator', foreground: 'ec4899' },
      ],
      colors: {
        'editor.background': '#fff0f5',
        'editor.foreground': '#4a1525',
        'editor.lineHighlightBackground': '#fce7f380',
        'editor.selectionBackground': '#fbcfe890',
        'editorCursor.foreground': '#db2777',
        'editorLineNumber.foreground': '#d48c9f',
        'editorLineNumber.activeForeground': '#831843',
        'editor.selectionHighlightBackground': '#fbcfe850',
        'editorBracketMatch.background': '#fbcfe870',
        'editorBracketMatch.border': '#f472b6',
        'editorIndentGuide.background': '#fbcfe850',
        'editorIndentGuide.activeBackground': '#f472b680',
        'scrollbarSlider.background': '#f472b630',
        'scrollbarSlider.hoverBackground': '#f472b660',
        'scrollbarSlider.activeBackground': '#db277780',
        'minimap.background': '#fff0f5',
        'editorGutter.background': '#fff0f5',
      },
    });

    // 3. Baby Pink Dark Theme (Obsidian Rose)
    monaco.editor.defineTheme('fullcode-baby-pink-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: 'be185d', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'f472b6', fontStyle: 'bold' },
        { token: 'string', foreground: '34d399' },
        { token: 'number', foreground: 'fb923c' },
        { token: 'type', foreground: 'e879f9' },
        { token: 'function', foreground: 'ec4899' },
        { token: 'variable', foreground: 'fdf2f8' },
        { token: 'operator', foreground: 'f472b6' },
      ],
      colors: {
        'editor.background': '#12070f',
        'editor.foreground': '#fdf2f8',
        'editor.lineHighlightBackground': '#250f2080',
        'editor.selectionBackground': '#ec489940',
        'editorCursor.foreground': '#f472b6',
        'editorLineNumber.foreground': '#be185d',
        'editorLineNumber.activeForeground': '#fdf2f8',
        'editor.selectionHighlightBackground': '#ec489930',
        'editorBracketMatch.background': '#ec489930',
        'editorBracketMatch.border': '#f472b6',
        'editorIndentGuide.background': '#250f20',
        'editorIndentGuide.activeBackground': '#33152c',
        'scrollbarSlider.background': '#ec489930',
        'scrollbarSlider.hoverBackground': '#ec489960',
        'scrollbarSlider.activeBackground': '#f472b680',
        'minimap.background': '#12070f',
        'editorGutter.background': '#12070f',
      },
    });

    // 4. Cyberpunk Neon
    monaco.editor.defineTheme('fullcode-cyberpunk', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '715c99', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'ff007f', fontStyle: 'bold' },
        { token: 'string', foreground: '00ff88' },
        { token: 'number', foreground: 'ff7700' },
        { token: 'type', foreground: '00f0ff' },
        { token: 'function', foreground: 'b400ff' },
        { token: 'variable', foreground: 'f5f0ff' },
        { token: 'operator', foreground: '00f0ff' },
      ],
      colors: {
        'editor.background': '#0a0518',
        'editor.foreground': '#f5f0ff',
        'editor.lineHighlightBackground': '#1d0f3f60',
        'editor.selectionBackground': '#b400ff40',
        'editorCursor.foreground': '#00f0ff',
        'editorLineNumber.foreground': '#5c4585',
        'editorLineNumber.activeForeground': '#00f0ff',
        'scrollbarSlider.background': '#9d00ff40',
        'scrollbarSlider.hoverBackground': '#9d00ff70',
        'minimap.background': '#0a0518',
        'editorGutter.background': '#0a0518',
      },
    });

    // 5. Monokai Pro
    monaco.editor.defineTheme('fullcode-monokai', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '75715e', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'f92672' },
        { token: 'string', foreground: 'e6db74' },
        { token: 'number', foreground: 'ae81ff' },
        { token: 'type', foreground: '66d9ef', fontStyle: 'italic' },
        { token: 'function', foreground: 'a6e22e' },
        { token: 'variable', foreground: 'f8f8f2' },
        { token: 'operator', foreground: 'f92672' },
      ],
      colors: {
        'editor.background': '#272822',
        'editor.foreground': '#f8f8f2',
        'editor.lineHighlightBackground': '#3e3d3280',
        'editor.selectionBackground': '#49483e',
        'editorCursor.foreground': '#f8f8f0',
        'editorLineNumber.foreground': '#75715e',
        'editorLineNumber.activeForeground': '#f8f8f2',
        'minimap.background': '#272822',
        'editorGutter.background': '#272822',
      },
    });

    // 6. Clean Light
    monaco.editor.defineTheme('fullcode-light', {
      base: 'vs',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '94a3b8', fontStyle: 'italic' },
        { token: 'keyword', foreground: '0284c7', fontStyle: 'bold' },
        { token: 'string', foreground: '16a34a' },
        { token: 'number', foreground: 'ea580c' },
        { token: 'type', foreground: '7c3aed' },
        { token: 'function', foreground: '2563eb' },
        { token: 'variable', foreground: '0f172a' },
        { token: 'operator', foreground: '0284c7' },
      ],
      colors: {
        'editor.background': '#ffffff',
        'editor.foreground': '#0f172a',
        'editor.lineHighlightBackground': '#f1f5f9',
        'editor.selectionBackground': '#bae6fd60',
        'editorCursor.foreground': '#0284c7',
        'editorLineNumber.foreground': '#94a3b8',
        'editorLineNumber.activeForeground': '#0f172a',
        'minimap.background': '#ffffff',
        'editorGutter.background': '#ffffff',
      },
    });

    // 7. Nord Frost
    monaco.editor.defineTheme('fullcode-nord', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '616e88', fontStyle: 'italic' },
        { token: 'keyword', foreground: '81a1c1' },
        { token: 'string', foreground: 'a3be8c' },
        { token: 'number', foreground: 'b48ead' },
        { token: 'type', foreground: '8fbcbb' },
        { token: 'function', foreground: '88c0d0' },
        { token: 'variable', foreground: 'eceff4' },
        { token: 'operator', foreground: '81a1c1' },
      ],
      colors: {
        'editor.background': '#2e3440',
        'editor.foreground': '#eceff4',
        'editor.lineHighlightBackground': '#3b425280',
        'editor.selectionBackground': '#434c5e',
        'editorCursor.foreground': '#88c0d0',
        'editorLineNumber.foreground': '#4c566a',
        'editorLineNumber.activeForeground': '#d8dee9',
        'minimap.background': '#2e3440',
        'editorGutter.background': '#2e3440',
      },
    });

    // 8. Dynamic Custom Theme if active
    if (config?.theme === 'custom' && config?.customPalette) {
      defineCustomMonacoTheme(monaco, config.customPalette);
    }
  }, [config?.theme, config?.customPalette]);

  const handleEditorDidMount = useCallback((editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    window.monaco = monaco;
    trackEditorForHistory(editor);

    const model = editor.getModel();
    if (model && model.getValue() !== (code || '')) {
      editor.pushUndoStop();
      editor.executeEdits('fullcode-external', [{
        range: model.getFullModelRange(),
        text: code || '',
        forceMoveMarkers: true,
      }]);
      editor.pushUndoStop();
    }

    // Register autocomplete snippets once
    if (!snippetsRegistered) {
      registerSnippets(monaco);
      snippetsRegistered = true;
    }

    // Register cross-file Jump-to-Definition, Rename Symbol & workspace autocomplete
    registerCrossFileProviders(monaco);

    // Register all custom themes
    registerCustomThemes(monaco);

    // Apply active theme
    if (config?.theme === 'custom' && config?.customPalette) {
      defineCustomMonacoTheme(monaco, config.customPalette);
      monaco.editor.setTheme('fullcode-custom');
    } else {
      const themeName = MONACO_THEMES[config?.theme] || 'fullcode-dark';
      monaco.editor.setTheme(themeName);
    }

    // Force typography on mount
    const fs = Number(config?.fontSize) || 16;
    const ff = config?.fontFamily || "'JetBrains Mono', monospace";
    editor.updateOptions({ fontSize: fs, fontFamily: ff, glyphMargin: true });
    editor.layout();
    if (monaco.editor?.remeasureFonts) {
      monaco.editor.remeasureFonts();
    }

    // Toggle breakpoints when clicking the gutter / glyph margin
    editor.onMouseDown((e) => {
      if (
        e.target.type === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN ||
        e.target.type === monaco.editor.MouseTargetType.GUTTER_LINE_NUMBERS
      ) {
        const line = e.target.position?.lineNumber;
        if (!line) return;
        setBreakpoints((prev) => {
          const next = new Set(prev);
          if (next.has(line)) next.delete(line);
          else next.add(line);
          window.dispatchEvent(
            new CustomEvent('fullcode-breakpoints-changed', {
              detail: { fileId: lastActiveFileIdRef.current, lines: Array.from(next).sort((a, b) => a - b) },
            })
          );
          return next;
        });
      }
    });

    // Keybindings: Cmd+Enter or Ctrl+Enter to Run
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      document.dispatchEvent(new CustomEvent('fullcode-run'));
    });

    // Keybindings: Cmd+S or Ctrl+S to Save file to disk
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      handleSaveActiveFileRef.current?.();
    });

    // Keybindings: Cmd+N or Ctrl+N to create sequential file (e.g. file_01.java, file_02.java)
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyN, () => {
      handleCreateSeqFileRef.current?.();
    });

    // Keybindings: Cmd+Shift+P / Ctrl+Shift+P for Command Palette
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyP, () => {
      window.dispatchEvent(new CustomEvent('fullcode-open-command-palette', { detail: { mode: 'commands' } }));
    });

    // Keybindings: Cmd+P / Ctrl+P for Quick File Open
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyP, () => {
      window.dispatchEvent(new CustomEvent('fullcode-open-command-palette', { detail: { mode: 'files' } }));
    });

    // Tab accepts Lucia AI inline Ghost Text when visible
    editor.addCommand(monaco.KeyCode.Tab, () => {
      const commitAction = editor.getAction('editor.action.inlineSuggest.commit');
      if (commitAction) {
        commitAction.run();
      } else {
        editor.trigger('keyboard', 'editor.action.inlineSuggest.commit', {});
      }
    }, 'inlineSuggestionVisible');

    // When pressing Enter after a "lucia ..." line or comment prompt, trigger Lucia Ghost Text immediately
    editor.onKeyUp((e) => {
      if (e.keyCode === monaco.KeyCode.Enter) {
        const pos = editor.getPosition();
        const model = editor.getModel();
        if (pos && model && pos.lineNumber > 1) {
          const prevLineText = model.getLineContent(pos.lineNumber - 1).trim();
          if (/\blucia\b/i.test(prevLineText) || /^(?:\/\/|#|--|\/\*)\s*.{6,}/.test(prevLineText)) {
            setTimeout(() => {
              editor.getAction('editor.action.inlineSuggest.trigger')?.run();
            }, 30);
          }
        }
      }
    });

    // Make Tab indent instead of accepting normal autocomplete when no inline AI Ghost Text is active
    editor.addCommand(monaco.KeyCode.Tab, () => {
      editor.trigger('keyboard', 'tab', {});
    }, 'suggestWidgetVisible && !inlineSuggestionVisible');

    // Register Inline AI Completion Provider (Copilot Ghost Text)
    if (!inlineCompletionsRegistered && monaco.languages.registerInlineCompletionsProvider) {
      inlineCompletionsRegistered = true;
      try {
        monaco.languages.registerInlineCompletionsProvider('*', {
          provideInlineCompletions: async (model, position, context, token) => {
            if (configRef.current?.inlineAiAutocomplete === false) {
              return { items: [] };
            }

            if (token.isCancellationRequested) return { items: [] };

            const lineContent = model.getLineContent(position.lineNumber);
            const prefixInLine = lineContent.substring(0, position.column - 1);
            const suffixInLine = lineContent.substring(position.column - 1);

            // Don't autocomplete in the middle of a word unless space/symbol follows
            if (/^[a-zA-Z0-9_]/.test(suffixInLine)) {
              return { items: [] };
            }

            // Debounce 280ms
            await new Promise((resolve) => setTimeout(resolve, 280));
            if (token.isCancellationRequested) return { items: [] };

            const startLine = Math.max(1, position.lineNumber - 35);
            const textBefore = model.getValueInRange({
              startLineNumber: startLine,
              startColumn: 1,
              endLineNumber: position.lineNumber,
              endColumn: position.column,
            });

            const endLine = Math.min(model.getLineCount(), position.lineNumber + 20);
            const textAfter = model.getValueInRange({
              startLineNumber: position.lineNumber,
              startColumn: position.column,
              endLineNumber: endLine,
              endColumn: model.getLineMaxColumn(endLine),
            });

            const lang = model.getLanguageId();
            const abortController = new AbortController();
            const onCancel = token.onCancellationRequested(() => {
              abortController.abort();
            });

            try {
              const completion = await getInlineCompletion(
                textBefore,
                textAfter,
                lang,
                abortController.signal
              );

              if (token.isCancellationRequested || !completion) {
                return { items: [] };
              }

              return {
                items: [
                  {
                    insertText: completion,
                    range: new monaco.Range(
                      position.lineNumber,
                      position.column,
                      position.lineNumber,
                      position.column
                    ),
                  },
                ],
              };
            } catch (err) {
              return { items: [] };
            } finally {
              onCancel?.dispose?.();
            }
          },
          freeInlineCompletions: () => {},
          disposeInlineCompletions: () => {},
        });
      } catch (providerErr) {
        console.warn('Inline completion registration failed:', providerErr);
      }
    }

    // Track cursor position
    editor.onDidChangeCursorPosition((e) => {
      dispatch({
        type: 'SET_CURSOR',
        payload: { line: e.position.lineNumber, column: e.position.column },
      });
    });

    // Track text selection (for Run Selection on SQL/queries)
    editor.onDidChangeCursorSelection((e) => {
      const selection = editor.getSelection();
      const model = editor.getModel();
      if (selection && model && !selection.isEmpty()) {
        const selectedText = model.getValueInRange(selection);
        const startOffset = model.getOffsetAt(selection.getStartPosition());
        const endOffset = model.getOffsetAt(selection.getEndPosition());
        const startLine = selection.startLineNumber;
        dispatch({
          type: 'SET_SELECTION',
          payload: selectedText.trim() ? selectedText : null,
          range: { location: startOffset, length: Math.max(0, endOffset - startOffset) },
          line: startLine,
        });
      } else {
        dispatch({
          type: 'SET_SELECTION',
          payload: null,
          range: null,
          line: null,
        });
      }
    });

    // Focus editor
    editor.focus();
  }, [dispatch, config?.theme, config?.customPalette, registerCustomThemes, handleSaveActiveFile, code]);

  // Sync theme when config.theme or customPalette changes
  useEffect(() => {
    const applyTheme = (targetTheme = config?.theme) => {
      const monaco = monacoRef.current || window.monaco;
      if (monaco) {
        registerCustomThemes(monaco);
        if (targetTheme === 'custom' && config?.customPalette) {
          defineCustomMonacoTheme(monaco, config.customPalette);
          monaco.editor.setTheme('fullcode-custom');
        } else {
          const themeName = MONACO_THEMES[targetTheme] || 'fullcode-antigravity-google';
          monaco.editor.setTheme(themeName);
        }
      }
    };

    applyTheme();

    const handleThemeEvent = (e) => {
      if (e.detail?.theme) {
        applyTheme(e.detail.theme);
      }
    };
    window.addEventListener('fullcode-theme-changed', handleThemeEvent);
    return () => window.removeEventListener('fullcode-theme-changed', handleThemeEvent);
  }, [config?.theme, config?.customPalette, registerCustomThemes]);

  // Update language when detection changes
  useEffect(() => {
    if (editorRef.current) {
      const model = editorRef.current.getModel();
      if (model && (monacoRef.current || window.monaco)) {
        const monaco = monacoRef.current || window.monaco;
        const targetLang = detectedLanguage?.monacoLanguage || activeFile?.language?.monacoLanguage || 'plaintext';
        monaco.editor.setModelLanguage(model, targetLang);
      }
    }
  }, [detectedLanguage?.monacoLanguage, activeFile?.language?.monacoLanguage]);

  // Each file keeps its own Monaco model and undo stack, including across tab switches.
  // Apply external replacements as edits so formatting, templates and AI changes remain undoable.
  useEffect(() => {
    if (!editorRef.current) return;
    const model = editorRef.current.getModel();
    if (!model) return;

    const fileChanged = state.activeFileId !== lastActiveFileIdRef.current;
    lastActiveFileIdRef.current = state.activeFileId;

    if (fileChanged) {
      isInternalChangeRef.current = false;
    } else if (isInternalChangeRef.current) {
      // Change originated from user typing inside editor — do not overwrite model or reset cursor!
      isInternalChangeRef.current = false;
      return;
    }

    // External change (e.g. format code, load template/question, undo/redo from outside)
    const currentModelValue = model.getValue();
    if (code !== currentModelValue) {
      const position = editorRef.current.getPosition();
      editorRef.current.pushUndoStop();
      editorRef.current.executeEdits('fullcode-external', [{
        range: model.getFullModelRange(),
        text: code || '',
        forceMoveMarkers: true,
      }]);
      editorRef.current.pushUndoStop();
      if (position && position.lineNumber <= model.getLineCount()) {
        editorRef.current.setPosition(position);
      }
    }
  }, [code, state.activeFileId]);

  // Real-time syntax diagnostics & Monaco error squiggles
  useEffect(() => {
    const timer = setTimeout(() => {
      const monaco = monacoRef.current || window.monaco;
      if (!editorRef.current || !monaco) return;
      const model = editorRef.current.getModel();
      if (!model) return;

      const langName = detectedLanguage?.name || detectedLanguage?.id || '';
      const errors = validateCodeSyntax(code || '', langName);
      setLiveErrors(errors);

      // Set Monaco Model Markers for red squiggles & tooltips
      monaco.editor.setModelMarkers(model, 'syntax-validator', errors);

      // Update in AppContext
      if (state.activeFileId) {
        setFileErrors?.(state.activeFileId, errors);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [code, detectedLanguage, state.activeFileId, setFileErrors]);

  // Update error decorations
  useEffect(() => {
    const monaco = monacoRef.current || window.monaco;
    if (editorRef.current && monaco) {
      if (errorLine) {
        decorationsRef.current = editorRef.current.deltaDecorations(
          decorationsRef.current,
          [
            {
              range: new monaco.Range(errorLine, 1, errorLine, 1),
              options: {
                isWholeLine: true,
                className: 'error-line-decoration',
                glyphMarginClassName: 'error-glyph-margin',
                overviewRuler: {
                  color: '#f85149',
                  position: monaco.editor.OverviewRulerLane.Full,
                },
              },
            },
          ]
        );
      } else {
        decorationsRef.current = editorRef.current.deltaDecorations(
          decorationsRef.current,
          []
        );
      }
    }
  }, [errorLine]);

  // Editor options
  const editorOptions = {
    fontSize: Number(config.fontSize) || 16,
    tabSize: Number(config.tabSize) || 4,
    wordWrap: config.wordWrap ? 'on' : 'off',
    minimap: { enabled: config.minimap },
    lineNumbers: config.lineNumbers !== false ? 'on' : 'off',
    fontFamily: config.fontFamily || "'JetBrains Mono', monospace",
    fontLigatures: true,
    cursorBlinking: 'smooth',
    cursorSmoothCaretAnimation: 'on',
    smoothScrolling: true,
    scrollbar: {
      vertical: 'hidden',
      horizontal: 'hidden',
      verticalScrollbarSize: 0,
      horizontalScrollbarSize: 0,
      useShadows: false,
    },
    automaticLayout: true,
    padding: { top: 12, bottom: 12 },
    scrollBeyondLastLine: false,
    renderLineHighlight: 'all',
    bracketPairColorization: { enabled: true },
    guides: {
      bracketPairs: true,
      indentation: true,
    },
    // ── Autocomplete: Enter applies suggestions ──
    // Keep suggest widget inside editor coordinates so backdrop-filter glass containers never offset it
    fixedOverflowWidgets: false,
    suggestOnTriggerCharacters: config.suggestionsWhileTyping !== false,
    // Enter applies suggestions instead of Tab
    acceptSuggestionOnEnter: 'on',
    // Tab does not accept suggestions
    tabCompletion: 'off',
    acceptSuggestionOnCommitCharacter: true,
    // Instant autocomplete without artificial delays
    quickSuggestions: config.suggestionsWhileTyping === false ? false : {
      other: true,
      comments: false,
      strings: false,
    },
    quickSuggestionsDelay: 10,
    snippetSuggestions: 'inline',
    suggest: {
      showKeywords: true,
      showSnippets: true,
      showVariables: true,
      showFunctions: true,
      preview: false,
      showInlineDetails: true,
      maxVisibleSuggestions: 7,
      // Filter out low-confidence suggestions
      filterGraceful: true,
      // Require typed text to match beginning of suggestion
      matchOnWordStartOnly: true,
      // Don't auto-select first item — user must actively choose
      selectionMode: 'whenQuickSuggestion',
      localityBonus: true,
    },
    // Require at least 2 chars before showing word-based suggestions
    wordBasedSuggestionsMode: 'currentDocument',
    inlineSuggest: {
      enabled: config.inlineAiAutocomplete !== false,
      mode: 'prefix',
    },
  };

  // Forcefully update live Monaco editor options, layout, and font metrics cache
  useEffect(() => {
    if (!editorRef.current) return;
    const fs = Number(config.fontSize) || 16;
    const ff = config.fontFamily || "'JetBrains Mono', monospace";
    const ts = Number(config.tabSize) || 4;

    editorRef.current.updateOptions({
      fontSize: fs,
      fontFamily: ff,
      tabSize: ts,
      inlineSuggest: {
        enabled: config.inlineAiAutocomplete !== false,
      },
    });
    editorRef.current.layout();

    const monaco = monacoRef.current || window.monaco;
    if (monaco?.editor?.remeasureFonts) {
      monaco.editor.remeasureFonts();
    }
  }, [config.fontSize, config.fontFamily, config.tabSize, config.inlineAiAutocomplete, config.workspaceUiScale]);

  // Global event listener for instant font & scale updates
  useEffect(() => {
    const handleForcedConfig = (e) => {
      if (!editorRef.current) return;
      const detail = e.detail || {};
      const fs = Number(detail.fontSize) || Number(config.fontSize) || 16;
      const ff = detail.fontFamily || config.fontFamily || "'JetBrains Mono', monospace";
      editorRef.current.updateOptions({
        fontSize: fs,
        fontFamily: ff,
      });
      editorRef.current.layout();
      const monaco = monacoRef.current || window.monaco;
      if (monaco?.editor?.remeasureFonts) {
        monaco.editor.remeasureFonts();
      }
    };

    window.addEventListener('fullcode-config-applied', handleForcedConfig);
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        editorRef.current?.layout();
        if (window.monaco?.editor?.remeasureFonts) {
          window.monaco.editor.remeasureFonts();
        }
      });
    }
    return () => window.removeEventListener('fullcode-config-applied', handleForcedConfig);
  }, [config.fontSize, config.fontFamily]);

  // Handle active line highlighting when stepping through Step Visualizer
  useEffect(() => {
    const handleVisualizerStep = (e) => {
      const line = Number(e.detail?.line);
      const monaco = monacoRef.current || window.monaco;
      if (!editorRef.current || !monaco) return;

      if (line && line > 0) {
        visualizerDecorationsRef.current = editorRef.current.deltaDecorations(
          visualizerDecorationsRef.current,
          [
            {
              range: new monaco.Range(line, 1, line, 1),
              options: {
                isWholeLine: true,
                className: 'visualizer-step-line-decoration',
                glyphMarginClassName: 'visualizer-step-glyph-margin',
                overviewRuler: {
                  color: '#38bdf8',
                  position: monaco.editor.OverviewRulerLane.Full,
                },
              },
            },
          ]
        );
        editorRef.current.revealLineInCenter(line);
      } else {
        visualizerDecorationsRef.current = editorRef.current.deltaDecorations(
          visualizerDecorationsRef.current,
          []
        );
      }
    };

    window.addEventListener('fullcode-visualizer-step', handleVisualizerStep);
    return () => window.removeEventListener('fullcode-visualizer-step', handleVisualizerStep);
  }, []);

  // Render Breakpoint glyph decorations whenever breakpoints change
  useEffect(() => {
    const monaco = monacoRef.current || window.monaco;
    if (!editorRef.current || !monaco) return;
    const decs = Array.from(breakpoints).map((line) => ({
      range: new monaco.Range(line, 1, line, 1),
      options: {
        isWholeLine: false,
        glyphMarginClassName: 'editor-breakpoint-glyph',
        glyphMarginHoverMessage: { value: `Breakpoint at line ${line} (click to remove)` },
      },
    }));
    breakpointDecorationsRef.current = editorRef.current.deltaDecorations(
      breakpointDecorationsRef.current,
      decs
    );
  }, [breakpoints, state.activeFileId]);

  // Highlight paused debugger line
  useEffect(() => {
    const handleDebugLine = (e) => {
      const line = Number(e.detail?.line);
      const monaco = monacoRef.current || window.monaco;
      if (!editorRef.current || !monaco) return;
      if (line > 0) {
        debugLineDecorationsRef.current = editorRef.current.deltaDecorations(
          debugLineDecorationsRef.current,
          [
            {
              range: new monaco.Range(line, 1, line, 1),
              options: {
                isWholeLine: true,
                className: 'editor-debug-paused-line',
                overviewRuler: { color: '#eab308', position: monaco.editor.OverviewRulerLane.Full },
              },
            },
          ]
        );
        editorRef.current.revealLineInCenter(line);
      } else {
        debugLineDecorationsRef.current = editorRef.current.deltaDecorations(
          debugLineDecorationsRef.current,
          []
        );
      }
    };
    window.addEventListener('fullcode-debug-paused-line', handleDebugLine);
    return () => window.removeEventListener('fullcode-debug-paused-line', handleDebugLine);
  }, []);

  // Keep cross-file IntelliSense index synced & handle Jump-to-Definition across files
  useEffect(() => {
    updateIntelliSenseWorkspace(state.files, activeFile);
  }, [state.files, activeFile]);

  useEffect(() => {
    const handleOpenAtLine = (e) => {
      const { fileId, line, column } = e.detail || {};
      if (fileId) {
        handleSelectFile?.(fileId);
        setTimeout(() => {
          if (editorRef.current && line) {
            editorRef.current.revealLineInCenter(Number(line));
            editorRef.current.setPosition({ lineNumber: Number(line), column: Number(column) || 1 });
            editorRef.current.focus();
          }
        }, 80);
      }
    };
    window.addEventListener('fullcode-open-file-at-line', handleOpenAtLine);
    return () => window.removeEventListener('fullcode-open-file-at-line', handleOpenAtLine);
  }, [handleSelectFile]);

  // Inline Diff Apply ("Accept / Reject" Hunks) listener and renderer
  const clearInlineDiffOverlay = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    diffDecorationsRef.current = editor.deltaDecorations(diffDecorationsRef.current, []);
    if (diffViewZonesRef.current.length > 0) {
      editor.changeViewZones((accessor) => {
        for (const zid of diffViewZonesRef.current) accessor.removeZone(zid);
      });
      diffViewZonesRef.current = [];
    }
  }, []);

  useEffect(() => {
    const handleProposeDiff = (e) => {
      const proposed = String(e.detail?.code || '');
      if (!proposed.trim() || !editorRef.current) return;
      const current = editorRef.current.getValue();
      const hunks = computeDiffHunks(current, proposed);
      if (hunks.length === 0) return;
      setDiffSource(e.detail?.source || 'Lucia AI');
      setProposedFullCode(proposed);
      setDiffHunks(hunks);
      setActiveHunkIdx(0);
      editorRef.current.revealLineInCenter(hunks[0].startLine || 1);
    };
    window.addEventListener('fullcode-propose-diff', handleProposeDiff);
    return () => window.removeEventListener('fullcode-propose-diff', handleProposeDiff);
  }, []);

  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current || window.monaco;
    if (!editor || !monaco) return;

    clearInlineDiffOverlay();
    if (diffHunks.length === 0) return;

    const decs = [];
    const zoneSpecs = [];

    diffHunks.forEach((hunk) => {
      if (hunk.removedLines.length > 0) {
        decs.push({
          range: new monaco.Range(hunk.startLine, 1, hunk.endLine, 1),
          options: {
            isWholeLine: true,
            className: 'inline-diff-remove-line',
            overviewRuler: { color: '#f85149', position: monaco.editor.OverviewRulerLane.Left },
          },
        });
      } else {
        decs.push({
          range: new monaco.Range(Math.max(1, hunk.startLine), 1, Math.max(1, hunk.startLine), 1),
          options: {
            isWholeLine: true,
            className: 'inline-diff-add-anchor',
            overviewRuler: { color: '#3fb950', position: monaco.editor.OverviewRulerLane.Left },
          },
        });
      }

      if (hunk.addedLines.length > 0) {
        zoneSpecs.push({
          afterLineNumber: hunk.removedLines.length > 0 ? hunk.endLine : Math.max(0, hunk.startLine),
          lines: hunk.addedLines,
        });
      }
    });

    diffDecorationsRef.current = editor.deltaDecorations([], decs);

    if (zoneSpecs.length > 0) {
      editor.changeViewZones((accessor) => {
        const createdIds = [];
        for (const spec of zoneSpecs) {
          const domNode = document.createElement('div');
          domNode.className = 'inline-diff-view-zone';
          domNode.textContent = spec.lines.map((l) => `+ ${l}`).join('\n');
          const id = accessor.addZone({
            afterLineNumber: spec.afterLineNumber,
            heightInLines: spec.lines.length,
            domNode,
          });
          createdIds.push(id);
        }
        diffViewZonesRef.current = createdIds;
      });
    }

    return () => clearInlineDiffOverlay();
  }, [diffHunks, clearInlineDiffOverlay]);

  const applyCodeUpdateFromDiff = useCallback(
    (nextCode) => {
      if (!editorRef.current) return;
      const model = editorRef.current.getModel();
      if (!model || model.getValue() === nextCode) return;
      editorRef.current.pushUndoStop();
      editorRef.current.executeEdits('fullcode-diff', [{
        range: model.getFullModelRange(),
        text: nextCode,
        forceMoveMarkers: true,
      }]);
      editorRef.current.pushUndoStop();
    },
    []
  );

  const handleAcceptHunk = (idx) => {
    const hunk = diffHunks[idx];
    if (!hunk || !editorRef.current) return;
    const current = editorRef.current.getValue();
    const updated = applyHunkToText(current, hunk);
    applyCodeUpdateFromDiff(updated);
    const remaining = computeDiffHunks(updated, proposedFullCode);
    setDiffHunks(remaining);
    setActiveHunkIdx((prev) => Math.min(prev, Math.max(0, remaining.length - 1)));
  };

  const handleRejectHunk = (idx) => {
    const remaining = diffHunks.filter((_, i) => i !== idx);
    setDiffHunks(remaining);
    setActiveHunkIdx((prev) => Math.min(prev, Math.max(0, remaining.length - 1)));
  };

  const handleAcceptAllHunks = () => {
    if (!proposedFullCode) return;
    applyCodeUpdateFromDiff(proposedFullCode);
    setDiffHunks([]);
    setProposedFullCode('');
  };

  const handleRejectAllHunks = () => {
    setDiffHunks([]);
    setProposedFullCode('');
  };

  const handleEditorChange = (value) => {
    const newCode = value || '';
    isInternalChangeRef.current = true;
    dispatch({ type: 'SET_CODE', payload: newCode });
    handleCodeChange?.(newCode);

    // Notify Coding Pet of typing activity
    window.dispatchEvent(new CustomEvent('fullcode-typing-activity'));

    // Record dynamic user variable identifiers for instant autocomplete
    recordVariablesFromCode(newCode, detectedLanguage?.name || 'Code');
  };

  useEffect(() => {
    const handleJump = (e) => {
      const line = Number(e.detail?.line);
      if (line && editorRef.current) {
        editorRef.current.revealLineInCenter(line);
        editorRef.current.setPosition({ lineNumber: line, column: 1 });
        editorRef.current.focus();
      }
    };
    const handleFind = () => {
      if (editorRef.current) {
        editorRef.current.focus();
        editorRef.current.getAction('actions.find')?.run();
      }
    };
    const handleReplace = () => {
      if (editorRef.current) {
        editorRef.current.focus();
        editorRef.current.getAction('editor.action.startFindReplaceAction')?.run();
      }
    };
    const handleComment = () => {
      if (editorRef.current) {
        editorRef.current.focus();
        editorRef.current.getAction('editor.action.commentLine')?.run();
      }
    };
    const handleExpandSelection = () => {
      if (editorRef.current) {
        editorRef.current.focus();
        editorRef.current.getAction('editor.action.smartSelect.expand')?.run();
      }
    };
    const handleCopyLineDown = () => {
      if (editorRef.current) {
        editorRef.current.focus();
        editorRef.current.getAction('editor.action.copyLinesDownAction')?.run();
      }
    };
    const handleGoToLine = () => {
      if (editorRef.current) {
        editorRef.current.focus();
        editorRef.current.getAction('editor.action.gotoLine')?.run();
      }
    };

    const handleInsertSnippet = (e) => {
      const detail = e.detail;
      const editor = editorRef.current;
      if (!detail?.code || detail.inserted || !editor || editor.getRawOptions().readOnly) return;

      const selection = editor.getSelection();
      if (!selection) return;
      detail.inserted = editor.executeEdits('coding-pet-snippet', [
        { range: selection, text: detail.code, forceMoveMarkers: true },
      ]);
      if (detail.inserted) editor.focus();
    };

    window.addEventListener('editor-jump-to-line', handleJump);
    window.addEventListener('editor-find', handleFind);
    window.addEventListener('editor-replace', handleReplace);
    window.addEventListener('editor-comment-line', handleComment);
    window.addEventListener('editor-expand-selection', handleExpandSelection);
    window.addEventListener('editor-copy-line-down', handleCopyLineDown);
    window.addEventListener('editor-goto-line', handleGoToLine);
    window.addEventListener('fullcode-insert-snippet', handleInsertSnippet);

    return () => {
      window.removeEventListener('editor-jump-to-line', handleJump);
      window.removeEventListener('editor-find', handleFind);
      window.removeEventListener('editor-replace', handleReplace);
      window.removeEventListener('editor-comment-line', handleComment);
      window.removeEventListener('editor-expand-selection', handleExpandSelection);
      window.removeEventListener('editor-copy-line-down', handleCopyLineDown);
      window.removeEventListener('editor-goto-line', handleGoToLine);
      window.removeEventListener('fullcode-insert-snippet', handleInsertSnippet);
    };
  }, []);

  return (
    <div className="code-editor-container">
      {/* File Tabs Navigation Bar */}
      <FileTabs />

      {/* Monaco Code Editor, Interactive Jupyter Notebook, or Git Diff Viewer */}
      <div className="editor-wrapper">
        {state.activeDiffFile ? (
          <GitDiffViewer
            file={state.activeDiffFile.file}
            baselineContent={state.activeDiffFile.baselineContent}
            onClose={() => dispatch({ type: 'CLOSE_GIT_DIFF' })}
            onOpenInEditor={(f) => {
              dispatch({ type: 'CLOSE_GIT_DIFF' });
              if (f?.id) handleSelectFile?.(f.id);
            }}
          />
        ) : isNotebook ? (
          <JupyterNotebookEditor
            key={activeFile?.id}
            file={activeFile}
            onContentChange={handleEditorChange}
          />
        ) : !activeFile ? (
          <div className="empty-workspace-state">
            <div className="empty-state-content">
              <div className="empty-state-badge">
                <span className="material-symbols-outlined text-4xl text-primary animate-pulse">terminal</span>
              </div>
              <h2 className="empty-state-title">No Open Editors</h2>
              <p className="empty-state-desc">
                Select a file from the explorer on the left, or use the shortcuts below.
              </p>

              <div className="empty-state-shortcuts">
                <button
                  type="button"
                  className="empty-shortcut-btn"
                  onClick={() => {
                    if (window.webkit?.messageHandlers?.nativeHost) {
                      window.webkit.messageHandlers.nativeHost.postMessage({ type: 'open_local_folder' });
                    } else {
                      dispatch({ type: 'TOGGLE_WORKSPACES_MODAL' });
                    }
                  }}
                >
                  <span className="shortcut-icon"><FolderOpen size={14} /></span>
                  <span className="shortcut-label">Open Folder</span>
                  <kbd className="shortcut-kbd">⌘O</kbd>
                </button>

                <button
                  type="button"
                  className="empty-shortcut-btn"
                  onClick={() => {
                    if (!state.explorerOpen) dispatch({ type: 'TOGGLE_EXPLORER' });
                    setTimeout(() => window.dispatchEvent(new CustomEvent('editor-new-folder')), 50);
                  }}
                >
                  <span className="shortcut-icon"><Folder size={14} /></span>
                  <span className="shortcut-label">New Folder</span>
                  <kbd className="shortcut-kbd">⇧⌘N</kbd>
                </button>

                <button
                  type="button"
                  className="empty-shortcut-btn"
                  onClick={() => handleCreateSequentialFile?.()}
                >
                  <span className="shortcut-icon"><Plus size={14} /></span>
                  <span className="shortcut-label">New File</span>
                  <kbd className="shortcut-kbd">⌘N</kbd>
                </button>

                <button
                  type="button"
                  className="empty-shortcut-btn"
                  onClick={() => dispatch({ type: 'TOGGLE_EXPLORER' })}
                >
                  <span className="shortcut-icon"><Folder size={14} /></span>
                  <span className="shortcut-label">Toggle Explorer</span>
                  <kbd className="shortcut-kbd">⇧⌘E</kbd>
                </button>

                {state.recentlyClosedFileIds?.length > 0 && (
                  <button
                    type="button"
                    className="empty-shortcut-btn"
                    onClick={() => handleReopenClosedTab?.()}
                  >
                    <span className="shortcut-icon"><RotateCcw size={14} /></span>
                    <span className="shortcut-label">Reopen Closed Editor</span>
                    <kbd className="shortcut-kbd">⇧⌘T</kbd>
                  </button>
                )}
              </div>

              {state.files?.length > 0 && (
                <div className="empty-recent-files">
                  <span className="empty-recent-title">Files in Workspace</span>
                  <div className="empty-recent-chips">
                    {state.files.slice(0, 10).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className="empty-file-chip"
                        onClick={() => handleSelectFile?.(f.id)}
                      >
                        <LanguageIcon language={f.language} filename={f.name} size={13} />
                        <span>{f.name.split('/').pop()}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            <Editor
              height="100%"
              language={detectedLanguage?.monacoLanguage || activeFile?.language?.monacoLanguage || 'plaintext'}
              defaultValue={code}
              path={editorModelPath}
              keepCurrentModel
              theme={activeMonacoTheme}
              options={editorOptions}
              onChange={handleEditorChange}
              onMount={handleEditorDidMount}
              loading={
                <div className="editor-loading">
                  <div className="spinner" />
                  <span>Loading Full Code Editor...</span>
                </div>
              }
            />

            {/* Inline Diff Accept/Reject Hunks Bar */}
            {diffHunks.length > 0 && (
              <div className="inline-diff-toolbar" role="region" aria-label="Inline diff controls">
                <GitCompare size={14} color="#4cd7f6" />
                <span className="inline-diff-badge">
                  {diffSource} Diff ({activeHunkIdx + 1}/{diffHunks.length})
                </span>
                <button
                  type="button"
                  className="inline-diff-btn"
                  onClick={() => {
                    const nextIdx = (activeHunkIdx - 1 + diffHunks.length) % diffHunks.length;
                    setActiveHunkIdx(nextIdx);
                    editorRef.current?.revealLineInCenter(diffHunks[nextIdx].startLine || 1);
                  }}
                  title="Previous hunk"
                >
                  <ChevronUp size={13} />
                </button>
                <button
                  type="button"
                  className="inline-diff-btn"
                  onClick={() => {
                    const nextIdx = (activeHunkIdx + 1) % diffHunks.length;
                    setActiveHunkIdx(nextIdx);
                    editorRef.current?.revealLineInCenter(diffHunks[nextIdx].startLine || 1);
                  }}
                  title="Next hunk"
                >
                  <ChevronDown size={13} />
                </button>
                <button
                  type="button"
                  className="inline-diff-btn accept"
                  onClick={() => handleAcceptHunk(activeHunkIdx)}
                >
                  <Check size={13} />
                  <span>Accept Hunk</span>
                </button>
                <button
                  type="button"
                  className="inline-diff-btn reject"
                  onClick={() => handleRejectHunk(activeHunkIdx)}
                >
                  <X size={13} />
                  <span>Reject Hunk</span>
                </button>
                <button type="button" className="inline-diff-btn accept" onClick={handleAcceptAllHunks}>
                  Accept All
                </button>
                <button type="button" className="inline-diff-btn reject" onClick={handleRejectAllHunks}>
                  Reject All
                </button>
              </div>
            )}

            {/* Floating Problems & Error Jumper Pill */}
            {liveErrors.length > 0 && (
              <button
                className="editor-problems-pill animate-slide-up"
                onClick={() => {
                  const first = liveErrors[0];
                  if (first && editorRef.current) {
                    editorRef.current.revealLineInCenter(first.startLineNumber);
                    editorRef.current.setPosition({ lineNumber: first.startLineNumber, column: first.startColumn });
                    editorRef.current.focus();
                  }
                }}
                title="Click to jump to first syntax error"
              >
                <AlertCircle size={13} className="problems-icon" />
                <span className="problems-count">{liveErrors.length} {liveErrors.length === 1 ? 'Error' : 'Errors'}</span>
                <span className="problems-detail">L{liveErrors[0].startLineNumber}: {liveErrors[0].message}</span>
              </button>
            )}
          </>
        )}


      </div>
    </div>
  );
}
