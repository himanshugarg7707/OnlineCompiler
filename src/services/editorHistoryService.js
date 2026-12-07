let focusedEditor = null;

export function trackEditorForHistory(editor) {
  if (!editor) return;
  if (!focusedEditor || editor.hasTextFocus()) focusedEditor = editor;
  editor.onDidFocusEditorText(() => {
    focusedEditor = editor;
  });
  editor.onDidDispose(() => {
    if (focusedEditor === editor) focusedEditor = null;
  });
}

export function runEditorHistoryCommand(command) {
  if (command !== 'undo' && command !== 'redo') return false;

  const active = document.activeElement;
  const textField = active?.closest?.('input, textarea, [contenteditable="true"]');
  if (textField && !active.closest('.monaco-editor')) {
    return document.execCommand(command);
  }

  if (!focusedEditor?.getModel()) return false;
  focusedEditor.trigger('fullcode-menu', command, null);
  return true;
}
