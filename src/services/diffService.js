/**
 * Line-based LCS Diff & Hunk Patching Service for Monaco Inline Diff Apply
 */

export function computeLineDiff(oldText = '', newText = '') {
  const oldLines = String(oldText).replace(/\r\n/g, '\n').split('\n');
  const newLines = String(newText).replace(/\r\n/g, '\n').split('\n');
  const m = oldLines.length;
  const n = newLines.length;

  // For very large files, fall back to a bounded single hunk if DP table would be huge
  if (m * n > 250000) {
    return [
      ...oldLines.map((line, i) => ({ type: 'remove', line, oldLineNum: i + 1, newLineNum: null })),
      ...newLines.map((line, j) => ({ type: 'add', line, oldLineNum: null, newLineNum: j + 1 })),
    ];
  }

  const dp = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (oldLines[i] === newLines[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const ops = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (oldLines[i] === newLines[j]) {
      ops.push({ type: 'equal', line: oldLines[i], oldLineNum: i + 1, newLineNum: j + 1 });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: 'remove', line: oldLines[i], oldLineNum: i + 1, newLineNum: null });
      i++;
    } else {
      ops.push({ type: 'add', line: newLines[j], oldLineNum: null, newLineNum: j + 1 });
      j++;
    }
  }
  while (i < m) {
    ops.push({ type: 'remove', line: oldLines[i], oldLineNum: i + 1, newLineNum: null });
    i++;
  }
  while (j < n) {
    ops.push({ type: 'add', line: newLines[j], oldLineNum: null, newLineNum: j + 1 });
    j++;
  }

  return ops;
}

export function computeDiffHunks(oldText = '', newText = '') {
  const ops = computeLineDiff(oldText, newText);
  const hunks = [];
  let current = null;
  let lastOldLine = 0;

  for (const op of ops) {
    if (op.type === 'equal') {
      lastOldLine = op.oldLineNum;
      if (current) {
        hunks.push(current);
        current = null;
      }
      continue;
    }

    if (!current) {
      current = {
        id: `hunk_${hunks.length + 1}`,
        anchorLine: Math.max(1, lastOldLine + (op.type === 'remove' ? 1 : 0)),
        startLine: op.oldLineNum || Math.max(1, lastOldLine),
        endLine: op.oldLineNum || Math.max(1, lastOldLine),
        removedLines: [],
        addedLines: [],
        insertAfter: op.type === 'add' && lastOldLine >= 0,
      };
    }

    if (op.type === 'remove') {
      if (current.removedLines.length === 0) {
        current.startLine = op.oldLineNum;
        current.insertAfter = false;
      }
      current.endLine = op.oldLineNum;
      current.removedLines.push(op.line);
      lastOldLine = op.oldLineNum;
    } else if (op.type === 'add') {
      current.addedLines.push(op.line);
    }
  }

  if (current) hunks.push(current);
  return hunks;
}

export function applyHunkToText(currentText = '', hunk) {
  if (!hunk) return currentText;
  const lines = String(currentText).replace(/\r\n/g, '\n').split('\n');

  if (hunk.removedLines.length === 0) {
    // Pure insertion after anchorLine (or at line 1 if anchor is 0)
    const insertIdx = Math.min(lines.length, Math.max(0, hunk.startLine));
    lines.splice(insertIdx, 0, ...hunk.addedLines);
    return lines.join('\n');
  }

  const startIdx = Math.max(0, hunk.startLine - 1);
  const deleteCount = Math.min(lines.length - startIdx, hunk.removedLines.length);
  lines.splice(startIdx, deleteCount, ...hunk.addedLines);
  return lines.join('\n');
}
