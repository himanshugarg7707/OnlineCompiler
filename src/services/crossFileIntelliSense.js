/**
 * Cross-File Workspace IntelliSense Service
 * Provides Jump-to-Definition (F12 / Cmd+Click), Symbol Rename (F2),
 * and cross-file autocomplete across all files in the user's workspace.
 */

const SUPPORTED_LANGUAGES = ['java', 'python', 'javascript', 'typescript', 'cpp', 'c'];

let workspaceFilesRef = [];
let activeFileRef = null;
let providersRegistered = false;

export function updateIntelliSenseWorkspace(files = [], activeFile = null) {
  workspaceFilesRef = Array.isArray(files) ? files : [];
  activeFileRef = activeFile || null;
}

export function indexWorkspaceSymbols(files = []) {
  const symbols = [];
  for (const file of files) {
    if (!file || !file.content || file.name?.endsWith('.ipynb')) continue;
    const lines = String(file.content).split('\n');
    lines.forEach((lineText, idx) => {
      const lineNum = idx + 1;
      const patterns = [
        { regex: /\b(?:public|private|protected)?\s*(?:class|interface|enum|record|struct)\s+([A-Za-z_][A-Za-z0-9_]*)/g, kind: 'Class' },
        { regex: /\b(?:def|function)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/g, kind: 'Function' },
        { regex: /\b(?:const|let|var)\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_]\w*)\s*=>/g, kind: 'Function' },
        { regex: /^\s*(?:public|private|protected|static|\s)+[A-Za-z0-9_<>\[\]]+\s+([A-Za-z_][A-Za-z0-9_]*)\s*\([^;]*\)\s*\{?/g, kind: 'Method' },
      ];
      for (const { regex, kind } of patterns) {
        let match;
        while ((match = regex.exec(lineText)) !== null) {
          const name = match[1];
          if (!name || ['if', 'for', 'while', 'switch', 'catch', 'return'].includes(name)) continue;
          const col = match.index + match[0].indexOf(name) + 1;
          symbols.push({
            name,
            kind,
            fileId: file.id,
            fileName: file.name,
            line: lineNum,
            column: col,
            detail: `${kind} in ${file.name}`,
          });
        }
      }
    });
  }
  return symbols;
}

export function registerCrossFileProviders(monaco) {
  if (!monaco || providersRegistered) return;
  providersRegistered = true;

  for (const langId of SUPPORTED_LANGUAGES) {
    // 1. Cross-File Go to Definition (F12 / Cmd+Click)
    monaco.languages.registerDefinitionProvider(langId, {
      provideDefinition(model, position) {
        const word = model.getWordAtPosition(position);
        if (!word?.word) return null;
        const symbols = indexWorkspaceSymbols(workspaceFilesRef);
        const match = symbols.find((s) => s.name === word.word);
        if (!match) return null;

        // If symbol is in another file, trigger tab switch + reveal line
        if (activeFileRef && match.fileId !== activeFileRef.id) {
          window.dispatchEvent(
            new CustomEvent('fullcode-open-file-at-line', {
              detail: { fileId: match.fileId, line: match.line, column: match.column },
            })
          );
          return null;
        }

        return {
          uri: model.uri,
          range: new monaco.Range(match.line, match.column, match.line, match.column + match.name.length),
        };
      },
    });

    // 2. Rename Symbol (F2)
    monaco.languages.registerRenameProvider(langId, {
      provideRenameEdits(model, position, newName) {
        const word = model.getWordAtPosition(position);
        if (!word?.word || !newName) return { edits: [] };
        const oldName = word.word;
        const edits = [];
        const lines = model.getValue().split('\n');
        const regex = new RegExp(`\\b${oldName}\\b`, 'g');
        lines.forEach((lineText, idx) => {
          let m;
          while ((m = regex.exec(lineText)) !== null) {
            edits.push({
              resource: model.uri,
              textEdit: {
                range: new monaco.Range(idx + 1, m.index + 1, idx + 1, m.index + 1 + oldName.length),
                text: newName,
              },
            });
          }
        });
        return { edits };
      },
    });

    // 3. Cross-File Symbol Autocomplete
    monaco.languages.registerCompletionItemProvider(langId, {
      provideCompletionItems(model, position) {
        const word = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        };
        const symbols = indexWorkspaceSymbols(workspaceFilesRef);
        const seen = new Set();
        const suggestions = [];

        for (const sym of symbols) {
          if (seen.has(sym.name)) continue;
          seen.add(sym.name);
          suggestions.push({
            label: sym.name,
            kind:
              sym.kind === 'Class'
                ? monaco.languages.CompletionItemKind.Class
                : sym.kind === 'Method'
                ? monaco.languages.CompletionItemKind.Method
                : monaco.languages.CompletionItemKind.Function,
            insertText: sym.name,
            detail: sym.detail,
            range,
          });
        }
        return { suggestions };
      },
    });
  }
}
