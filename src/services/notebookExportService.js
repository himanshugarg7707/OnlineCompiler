// ─── Notebook Export & Multi-File Split Service ──────────────────────────────
// Copies Java source files into notebook cells and restores notebook cells to files.

import JSZip from 'jszip';
import { sanitizeFilenameIdentifier } from './identifierSanitizer';

function matchJavaPublicClassToFilename(source, fileName) {
  const stem = fileName.split('/').pop().replace(/\.java$/i, '');
  const match = source.match(/\bpublic\s+(?:final\s+|abstract\s+)?class\s+([A-Za-z_$][\w$]*)/);
  if (!match || match[1] === stem) return source;
  const oldName = match[1];
  return source
    .replace(match[0], match[0].replace(oldName, stem))
    .replace(new RegExp(`\\b${oldName}\\s*\\(`, 'g'), (constructor) => constructor.replace(oldName, stem));
}

export function createJavaNotebookFromFiles(javaFiles) {
  const selected = (javaFiles || []).filter((file) => /\.java$/i.test(file.name || ''));
  if (!selected.length) throw new Error('Select at least one Java file');
  return {
    cells: selected.map((file) => ({
      cell_type: 'code',
      execution_count: null,
      metadata: { language: 'java', fullcode: { sourceFile: file.name } },
      outputs: [],
      source: file.content || '',
    })),
    metadata: {
      kernelspec: { display_name: 'Java', language: 'java', name: 'java' },
      language_info: { name: 'java', version: '17' },
      fullcode: { copiedJavaFiles: true },
    },
    nbformat: 4,
    nbformat_minor: 5,
  };
}

export function nextJavaNotebookName(files) {
  const names = new Set((files || []).map((file) => file.name));
  let index = 1;
  while (names.has(`java_${String(index).padStart(2, '0')}.ipynb`)) index++;
  return `java_${String(index).padStart(2, '0')}.ipynb`;
}

function javaExportFolder(baseFileName) {
  const stem = String(baseFileName || '').split('/').pop().replace(/\.ipynb$/i, '');
  return /^java_\d+$/i.test(stem) ? stem.toLowerCase() : 'java_01';
}

/**
 * Maps a notebook language key to its folder name and standard file extension
 */
export function getLanguageFolderAndExt(langKey = 'python') {
  const l = String(langKey || 'python').toLowerCase();
  if (l.includes('java') && !l.includes('script')) {
    return { folder: 'java', ext: 'java', name: 'Java' };
  }
  if (l.includes('cpp') || l.includes('c++')) {
    return { folder: 'cpp', ext: 'cpp', name: 'C++' };
  }
  if (l.includes('javascript') || l === 'js') {
    return { folder: 'javascript', ext: 'js', name: 'JavaScript' };
  }
  if (l.includes('typescript') || l === 'ts') {
    return { folder: 'typescript', ext: 'ts', name: 'TypeScript' };
  }
  if (l === 'c') {
    return { folder: 'c', ext: 'c', name: 'C' };
  }
  if (l.includes('sql')) {
    return { folder: 'sql', ext: 'sql', name: 'SQL' };
  }
  return { folder: 'python', ext: 'py', name: 'Python' };
}

/**
 * Normalizes cell source (string or array of strings)
 */
function getCellSource(cell) {
  if (Array.isArray(cell?.source)) {
    return cell.source.join('');
  }
  return cell?.source || '';
}

/**
 * Splits all notebook cells into structured standalone files
 * Copied Java cells keep their original source filenames.
 */
export function splitNotebookCells(notebook, langKey = 'python', baseFileName = '') {
  const language = getLanguageFolderAndExt(langKey);
  const { ext, name } = language;
  const folder = ext === 'java' ? javaExportFolder(baseFileName) : language.folder;
  const cells = notebook?.cells || [];

  const files = [];
  let codeIndex = 0;
  let mdIndex = 0;
  const usedNames = new Set();

  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const source = getCellSource(cell);
    if (!source.trim()) continue;

    if (cell.cell_type === 'code') {
      codeIndex++;
      const paddedNum = String(codeIndex).padStart(2, '0');
      const sourceFile = ext === 'java' ? cell.metadata?.fullcode?.sourceFile : null;
      const originalName = typeof sourceFile === 'string' ? sourceFile.split('/').pop() : '';
      const preferredName = /^[A-Za-z_$][\w$]*\.java$/.test(originalName)
        ? originalName : `${language.folder}_${paddedNum}.${ext}`;
      let fileName = preferredName;
      let duplicate = 1;
      while (usedNames.has(fileName.toLowerCase())) {
        const stem = preferredName.slice(0, -ext.length - 1);
        fileName = `${stem}_${duplicate++}.${ext}`;
      }
      usedNames.add(fileName.toLowerCase());

      let processedSource = source;
      // A renamed duplicate must keep its public class and filename aligned.
      if (ext === 'java' && fileName !== originalName) {
        processedSource = matchJavaPublicClassToFilename(processedSource, fileName);
      }

      files.push({
        fileName,
        folderPath: folder,
        relativePath: `${folder}/${fileName}`,
        content: processedSource,
        type: 'code',
        index: codeIndex,
        sourceFile: sourceFile || null,
      });
    } else if (cell.cell_type === 'markdown') {
      mdIndex++;
      const paddedNum = String(mdIndex).padStart(2, '0');
      const fileName = `notes_${paddedNum}.md`;
      files.push({
        fileName,
        folderPath: folder,
        relativePath: `${folder}/${fileName}`,
        content: source,
        type: 'markdown',
        index: mdIndex,
      });
    }
  }

  // If no code cells exist, provide at least one template file
  if (files.length === 0) {
    const fileName = `${folder}_01.${ext}`;
    files.push({
      fileName,
      folderPath: folder,
      relativePath: `${folder}/${fileName}`,
      content: `// ${name} File 01\n`,
      type: 'code',
      index: 1,
    });
  }

  return {
    folder,
    ext,
    languageName: name,
    files,
    codeCount: codeIndex,
    mdCount: mdIndex,
  };
}

/**
 * Exports notebook as a structured ZIP archive containing the language folder
 * Java notebooks download as a simple numbered folder of source files.
 */
export async function exportNotebookAsSplitZip(notebook, baseFileName = 'notebook', langKey = 'python') {
  const { folder, ext, files, languageName, codeCount, mdCount } = splitNotebookCells(notebook, langKey, baseFileName);
  const zip = new JSZip();

  // Create language folder inside the ZIP
  const langFolder = zip.folder(folder);

  // Add all split cell files
  files.filter((file) => ext !== 'java' || file.type === 'code').forEach((file) => {
    langFolder.file(file.fileName, file.content);
  });

  // Keep Java exports as a simple folder of source files.
  if (folder === 'java' || /^java_\d+$/.test(folder)) {
    const blob = await zip.generateAsync({ type: 'blob' });
    const zipFileName = `${folder}.zip`;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = zipFileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    return { zipFileName, fileCount: files.filter((file) => file.type === 'code').length };
  }

  // Create an informative README.md
  const readmeContent = `# ${languageName} Workspace Split Export
Generated by FullCode Online Compiler & Interactive Notebooks.

## Export Summary
- **Language**: ${languageName}
- **Folder**: \`${folder}/\`
- **Total Code Files**: ${codeCount}
- **Documentation / Markdown Files**: ${mdCount}

## Included Files:
${files.map((f) => `- \`${f.relativePath}\` (${f.type === 'code' ? 'Code File' : 'Documentation'})`).join('\n')}

---
*Created on ${new Date().toLocaleString()}*
`;

  langFolder.file('README.md', readmeContent);

  // Also include the original .ipynb for complete portability
  const rawJson = JSON.stringify(notebook, null, 2);
  zip.file(`${folder}_notebook.ipynb`, rawJson);

  // Generate ZIP blob and trigger browser download
  const blob = await zip.generateAsync({ type: 'blob' });
  const cleanBase = baseFileName.replace(/\.ipynb$/i, '');
  const zipFileName = `${cleanBase}_${folder}_export.zip`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = zipFileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return { zipFileName, fileCount: files.length };
}

/**
 * Restores notebook cells to the workspace. Desktop Java files are flat.
 */
export function extractNotebookToWorkspace(notebook, langKey, handleAddFile, showToast, options = {}) {
  const { folder, files } = splitNotebookCells(notebook, langKey, options.baseFileName);
  const flat = Boolean(options.flat);
  const existing = new Set((options.existingFiles || []).map((file) => file.name.toLowerCase()));

  let addedCount = 0;
  const addedFiles = [];
  files.forEach((file) => {
    if (flat && file.type !== 'code') return;
    const originalName = flat ? sanitizeFilenameIdentifier(file.fileName).sanitizedPath : file.relativePath;
    const dot = originalName.lastIndexOf('.');
    let name = originalName;
    let index = 1;
    while (existing.has(name.toLowerCase())) {
      name = `${originalName.slice(0, dot)}_copy${index > 1 ? index : ''}${originalName.slice(dot)}`;
      index++;
    }
    existing.add(name.toLowerCase());
    const content = flat && name !== file.fileName && /\.java$/i.test(name)
      ? matchJavaPublicClassToFilename(file.content, name) : file.content;
    handleAddFile?.(name, content, null, false);
    addedFiles.push({ name, content });
    addedCount++;
  });

  showToast?.(flat ? `Saved ${addedCount} Java files to the workspace` : `Extracted ${addedCount} files into "${folder}/"`);
  return { folder, addedCount, addedFiles };
}
