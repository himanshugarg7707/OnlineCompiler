// AI Service
// Lucia uses Gemini when configured; local heuristic responses remain available without a key.

import { getConfig } from './configService';
import { apiUrl } from './apiClient';

function getAssistantPrompt(config = getConfig()) {
  const name = String(config.aiAssistantName || 'Lucia').trim().slice(0, 40) || 'Lucia';
  const tone = ({ friendly: 'friendly', professional: 'professional', direct: 'direct' })[config.aiTone] || 'friendly';
  const detail = ({ concise: 'concise', balanced: 'balanced', detailed: 'detailed' })[config.aiDetailLevel] || 'balanced';
  const custom = String(config.aiCustomInstructions || '').trim().slice(0, 1200);
  return `You are ${name}, a lively and thoughtful assistant inspired by the user's game character. Speak naturally about everyday topics, creativity, and programming. Use a ${tone} tone with ${detail} detail. Code and compiler context are optional; only use them when relevant. Never claim to run code unless compiler output shows it. ${custom ? `User preferences: ${custom}` : ''}`;
}
const FILE_EDIT_RULES = 'If the user asks you to modify, fix, update, refactor, or implement code in a file (the active file or any named workspace file), return the ENTIRE replacement file in exactly one fenced code block (and optionally specify the target filename on the first line inside the block or in `FILE: filename`), preserving its language, valid syntax, and indentation. Briefly describe the change outside the block. Do not use ellipses or omit unchanged sections.';
export function extractFileEditProposal(reply, workspaceFiles = [], fallbackFile = null) {
  const text = toPlainText(reply);
  if (text.includes('reached Gemini’s response limit')) return null;
  const blocks = [...text.matchAll(/```[^\n]*\n([\s\S]*?)\n?```/g)];
  if (blocks.length === 0) return null;
  // Prefer single full-file block, or the largest code block if Lucia included a small snippet alongside
  const rawBlock = (blocks.length === 1 ? blocks[0][1] : blocks.sort((a, b) => b[1].length - a[1].length)[0][1]).replace(/\n$/, '');
  if (!rawBlock.trim()) return null;

  // Check if reply explicitly mentions a workspace file name
  let target = fallbackFile;
  if (Array.isArray(workspaceFiles) && workspaceFiles.length > 0) {
    const mentioned = workspaceFiles.find((f) => {
      const base = String(f.name || '').split('/').pop();
      return base && text.includes(base);
    });
    if (mentioned) target = mentioned;
  }

  if (!target) return null;
  return {
    fileId: target.id,
    fileName: target.name,
    previousContent: target.content,
    content: rawBlock,
  };
}
const CODE_FIRST_CHAT_RULES = 'For programming requests, give useful code and clear explanations. For general conversation, respond naturally and follow the user’s lead.';
const BRIEF_CHAT_RULES = 'Answer directly, adapting length and style to the user’s request. General conversation is welcome.';

const GEMINI_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
  'gemini-2.5-pro',
  'gemini-1.5-pro',
];

let activeGeminiModel = 'gemini-2.5-flash';
let cachedSupportedModels = null;
let lastModelFetchKey = '';

export function getActiveGeminiModel() {
  return activeGeminiModel;
}

/**
 * Returns supported Gemini models immediately (0ms) and refreshes
 * cache in the background to avoid blocking AI queries.
 */
export function getSupportedGeminiModels(apiKey) {
  const trimmed = apiKey?.trim() || '';
  if (!trimmed) return GEMINI_MODELS;
  if (cachedSupportedModels && lastModelFetchKey === trimmed) {
    return cachedSupportedModels;
  }

  // Non-blocking background discovery
  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(trimmed)}`;
  fetch(url, { signal: AbortSignal.timeout(3000) })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      const models = (data?.models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => m.name.replace(/^models\//, ''))
        .filter((name) => !name.includes('embedding') && !name.includes('aqa') && !name.includes('imagen'));

      if (models.length > 0) {
        models.sort((a, b) => {
          const aWeight = a.includes('2.5-flash') ? 5 : a.includes('2.0-flash') ? 4 : a.includes('1.5-flash') ? 3 : 1;
          const bWeight = b.includes('2.5-flash') ? 5 : b.includes('2.0-flash') ? 4 : b.includes('1.5-flash') ? 3 : 1;
          return bWeight - aWeight;
        });
        cachedSupportedModels = models;
        lastModelFetchKey = trimmed;
      }
    })
    .catch(() => {});

  return cachedSupportedModels || GEMINI_MODELS;
}

function shouldCascadeModel(status, errMsg) {
  const normalized = (errMsg || '').toLowerCase();
  // Don't cascade if the user's API key itself is permanently invalid
  if (
    normalized.includes('api key not valid') ||
    normalized.includes('api_key_invalid') ||
    normalized.includes('bad api key') ||
    normalized.includes('key has expired')
  ) {
    return false;
  }
  // Always cascade on server unavailable, high demand, rate limit, capacity, not found, overload
  if ([404, 429, 500, 502, 503, 504].includes(status)) {
    return true;
  }
  if (
    normalized.includes('high demand') ||
    normalized.includes('spikes in demand') ||
    normalized.includes('overloaded') ||
    normalized.includes('capacity') ||
    normalized.includes('unavailable') ||
    normalized.includes('resource_exhausted') ||
    normalized.includes('rate limit') ||
    normalized.includes('quota') ||
    normalized.includes('not found') ||
    normalized.includes('not supported') ||
    normalized.includes('try again') ||
    normalized.includes('temporary')
  ) {
    return true;
  }
  return false;
}

function usesGemini(config = getConfig()) {
  if (config.aiProvider === 'mock') return false;
  return config.aiProvider === 'gemini' || Boolean(config.geminiApiKey?.trim());
}

function extractGeminiText(payload, isChat = false) {
  const candidate = payload?.candidates?.[0];
  const parts = candidate?.content?.parts || [];
  const visibleParts = parts.filter((part) => !part?.thought);
  const selectedParts = visibleParts.length > 0 ? visibleParts : parts;
  let text = selectedParts
    .map((part) => (typeof part?.text === 'string' ? part.text : ''))
    .filter(Boolean)
    .join('')
    .trim();

  if (!text) {
    const finishReason = candidate?.finishReason;
    if (finishReason && finishReason !== 'STOP') {
      throw new Error(`Lucia received finish status "${finishReason}" from Gemini.`);
    }
    throw new Error('Lucia received an empty response from Gemini. Check your API key and try again.');
  }

  // Only append conversational continuation guidance in interactive Lucia chat
  // NEVER inject conversational markdown into code completion or code generation
  if (isChat && candidate?.finishReason === 'MAX_TOKENS') {
    text += '\n\n*This reply reached Gemini’s response limit. Ask “continue” for the rest.*';
  }

  return text;
}

async function requestGemini(systemPrompt, prompt, apiKey, options = {}) {
  const trimmedKey = apiKey?.trim() || '';
  const candidateModels = await getSupportedGeminiModels(trimmedKey);
  const modelsToTry = [
    activeGeminiModel,
    ...candidateModels.filter((m) => m !== activeGeminiModel),
  ];

  let lastError = null;

  const isDesktopOrLocal = typeof window !== 'undefined' && (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    Boolean(window.webkit?.messageHandlers?.nativeHost) ||
    Boolean(window.__IS_DESKTOP_APP__)
  );

  for (const model of modelsToTry) {
    try {
      if (trimmedKey) {
        const reqBody = {
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: options.temperature ?? 0.35,
            maxOutputTokens: options.maxOutputTokens ?? 8192,
          },
        };

        let response = null;

        // On desktop/local apps, route directly through the local backend proxy to eliminate browser CORS/TLS stalls
        if (isDesktopOrLocal) {
          try {
            response = await fetch(apiUrl('/api/ai/generate'), {
              method: 'POST',
              credentials: 'omit',
              signal: options.signal,
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': trimmedKey,
              },
              body: JSON.stringify({
                ...reqBody,
                apiKey: trimmedKey,
                model,
              }),
            });
          } catch (proxyErr) {
            if (proxyErr.name === 'AbortError') throw proxyErr;
          }
        }

        // On web or if local proxy unavailable, try direct Google API call with fast 4.5s timeout
        if (!response) {
          const directUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(trimmedKey)}`;
          try {
            const timeoutSignal = AbortSignal.timeout(4500);
            const combinedSignal = options.signal
              ? (AbortSignal.any ? AbortSignal.any([options.signal, timeoutSignal]) : options.signal)
              : timeoutSignal;

            response = await fetch(directUrl, {
              method: 'POST',
              credentials: 'omit',
              signal: combinedSignal,
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': trimmedKey,
              },
              body: JSON.stringify(reqBody),
            });
          } catch (fetchErr) {
            if (fetchErr.name === 'AbortError' && options.signal?.aborted) throw fetchErr;
          }
        }

        // Final fallback to proxy endpoint if direct fetch stalled
        if (!response) {
          response = await fetch(apiUrl('/api/ai/generate'), {
            method: 'POST',
            credentials: 'omit',
            signal: options.signal,
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': trimmedKey,
            },
            body: JSON.stringify({
              ...reqBody,
              apiKey: trimmedKey,
              model,
            }),
          });
        }

        const payload = await response.json().catch(() => ({}));

        if (!response.ok) {
          const errMsg = payload?.error?.message || `HTTP ${response.status}`;
          // If model is experiencing high demand, capacity issues, 404, 429, 503, cascade to next candidate model
          if (shouldCascadeModel(response.status, errMsg)) {
            lastError = new Error(`Model ${model} unavailable: ${errMsg}`);
            continue;
          }
          throw new Error(`Lucia could not reach Gemini: ${errMsg}`);
        }

        activeGeminiModel = payload?._usedModel || model;
        return extractGeminiText(payload, Boolean(options.isChat));
      } else {
        // Query backend proxy route
        const response = await fetch(apiUrl('/api/ai/generate'), {
          method: 'POST',
          credentials: 'include',
          signal: options.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            system_instruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: options.temperature ?? 0.35,
              maxOutputTokens: options.maxOutputTokens ?? 8192,
            },
          }),
        });

        const payload = await response.json().catch(() => ({}));

        if (!response.ok) {
          const errMsg = payload?.error?.message || `HTTP ${response.status}`;
          if (response.status === 503 && errMsg.toLowerCase().includes('server key is not configured')) {
            const err = new Error(errMsg);
            err.code = 'NO_KEY_CONFIGURED';
            throw err;
          }
          if (shouldCascadeModel(response.status, errMsg)) {
            lastError = new Error(`Model ${model} unavailable: ${errMsg}`);
            continue;
          }
          throw new Error(`Lucia could not reach Gemini: ${errMsg}`);
        }

        activeGeminiModel = payload?._usedModel || model;
        return extractGeminiText(payload, Boolean(options.isChat));
      }
    } catch (err) {
      if (err.code === 'NO_KEY_CONFIGURED') throw err;
      if (err.message?.includes('API_KEY_INVALID') || err.message?.includes('PERMISSION_DENIED')) throw err;
      lastError = err;
    }
  }

  if (lastError) {
    const msg = (lastError.message || '').toLowerCase();
    if (msg.includes('high demand') || msg.includes('503') || msg.includes('capacity')) {
      throw new Error('Google Gemini is currently experiencing a temporary demand spike across flash models. Please wait a moment and try again.');
    }
  }

  throw lastError || new Error('Lucia could not connect to Gemini with any supported model.');
}

function codeContext(code, language, extra = '') {
  return `Language: ${typeof language === 'object' ? language?.name : language || 'unknown'}\nSource code:\n${String(code || '(empty)').slice(0, 16000)}${extra ? `\n\n${extra}` : ''}`;
}

function parseJsonResponse(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(cleaned); } catch { return null; }
}

export async function testGeminiConnection(apiKey) {
  await requestGemini(getAssistantPrompt(), 'Reply with exactly: Connected.', apiKey, { maxOutputTokens: 32 });
  return `Connected via ${activeGeminiModel} ✓`;
}

// ─── Error Explanation ──────────────────────────────────────────────────────

export async function explainError(code, error, language) {
  const config = getConfig();

  if (usesGemini(config)) {
    try {
      return await requestGemini(
        `${getAssistantPrompt(config)} Explain compiler/runtime errors in plain language, identify likely source locations, and give a concrete fix.`,
        `${codeContext(code, language, `Compiler/runtime error:\n${error || '(no error text)'}`)}\n\nExplain the error and suggest a fix.`,
        config.geminiApiKey
      );
    } catch (err) {
      if (err.code === 'NO_KEY_CONFIGURED') {
        const fallback = await mockExplainError(code, error, language);
        return `> 💡 **Lucia Note:** To enable live **Gemini**, enter your Google Gemini API key in **Settings → AI Assistant**.\n\n${fallback}`;
      }
      throw err;
    }
  }

  return mockExplainError(code, error, language);
}

function mockExplainError(code, error, language) {
  return new Promise((resolve) => {
    setTimeout(() => {
      const langName = typeof language === 'object' ? (language?.name || 'this language') : (language || 'this language');
      const errStr = String(error || '');

      // Try to extract line number from error
      const lineMatch = errStr.match(/line\s+(\d+)/i) || errStr.match(/:(\d+):/);
      const errorLine = lineMatch ? parseInt(lineMatch[1]) : null;

      let explanation = '';

      if (errStr.toLowerCase().includes('syntaxerror') || errStr.toLowerCase().includes('syntax')) {
        explanation = `## 🔍 Syntax Error Detected

**What went wrong:** Your code has a syntax mistake — think of it like a grammatical error in English. The computer can't understand what you meant because the structure doesn't follow the rules of ${langName}.

**Where:** ${errorLine ? `Line ${errorLine}` : 'See error output for details'}

**The Problem:**
${errStr.includes('print') ? "You used `print` without parentheses. In Python 3, `print` is a function and needs `()` around what you want to display." : "The compiler found something unexpected in your code structure. Check for missing brackets, semicolons, or colons."}

**How to Fix:**
${errStr.includes('print') ? "Change `print \"hello\"` to `print(\"hello\")`" : "Review the syntax near the line mentioned. Common fixes:\n- Add a missing `;` at the end of the statement\n- Add a missing `:` after `if`, `for`, `def`, or `class`\n- Check for unmatched brackets `()`, `[]`, `{}`"}

**💡 Tip:** Most syntax errors are just small typos. Read the line carefully character by character!`;
      } else if (errStr.toLowerCase().includes('nameerror') || errStr.toLowerCase().includes('undefined') || errStr.toLowerCase().includes('cannot find symbol')) {
        explanation = `## 🔍 Identifier Not Found Error

**What went wrong:** You're trying to use a variable, class, or method that doesn't exist yet or isn't imported.

**Where:** ${errorLine ? `Line ${errorLine}` : 'See error output for details'}

**Common Causes:**
1. **Typo in identifier** — Check spelling and casing (Java & Python are case-sensitive!)
2. **Variable used before declaration** — You need to declare/initialize a variable before using it
3. **Missing Import** — If using classes like \`Scanner\` or \`HashMap\`, make sure to include \`import java.util.*;\` at the top
4. **Scope issue** — The variable might be declared inside a loop or function block but accessed outside

**How to Fix:** Make sure the variable or class is imported and declared before the line where you use it.`;
      } else if (errStr.toLowerCase().includes('error:') && (errStr.includes('expected') || errStr.includes(';'))) {
        explanation = `## 🔍 Compilation Error

**What went wrong:** The compiler expected something that wasn't there. This is like forgetting punctuation at the end of a statement.

**Where:** ${errorLine ? `Line ${errorLine}` : 'See error output for details'}

**The Problem:** Most likely a missing semicolon \`;\`, bracket, or closing brace.

**How to Fix:**
- Check the line mentioned in the error
- Look for missing \`;\` at the end of statements
- Verify all opening brackets \`{\`, \`(\`, \`[\` have matching closing brackets
- Check the line *before* the error line as well!`;
      } else {
        explanation = `## 🔍 Runtime Error Analysis

**What went wrong:** Your code compiled, but encountered an error while executing.

**Where:** ${errorLine ? `Line ${errorLine}` : 'See error output for details'}

**Common Causes:**
- **NoSuchElementException / EOFError** — Your code called for input (e.g. \`sc.nextLine()\` or \`input()\`), but no input was provided in the Input tab. Click **"Auto-Generate Input & Run"** to supply sample inputs!
- **NullPointerException** — Trying to access an object or call a method on a variable that is \`null\`.
- **ArrayIndexOutOfBoundsException** — Accessing an index outside the range of the array or collection.
- **ArithmeticException** — Division by zero (\`/ 0\`).

**How to Fix:** Review the stack trace above to pinpoint the exact line, check bounds, or provide standard input if input was expected.`;
      }

      const fullMarkdown = `${explanation}\n\n### 💡 Suggested Fixes:\n` +
        [
          'Verify variable names and casing match exactly',
          'Make sure all needed libraries (like `java.util.*`) are imported',
          'Switch to the Input tab or click "Auto-Generate Input & Run" if your code reads input',
          'Review the error line number mentioned above',
        ].map((s) => `- ${s}`).join('\n');

      resolve(fullMarkdown);
    }, 200);
  });
}

const EXPLANATION_STYLES = {
  execution_trace: 'Walk through the order of execution and show how the important variables change.',
  summary: 'Summarize how the main parts fit together.',
  beginner: 'Walk a beginner through the code using plain language and point out common mistakes.',
};

export async function explainCode(code, language) {
  const config = getConfig();

  if (usesGemini(config)) {
    try {
      return await requestGemini(
        `${getAssistantPrompt(config)} Explain the code's purpose and likely edge cases. ${EXPLANATION_STYLES[config.explanationStyle] || EXPLANATION_STYLES.execution_trace}`,
        `${codeContext(code, language)}\n\nExplain this code clearly, including a short walkthrough.`,
        config.geminiApiKey
      );
    } catch (err) {
      if (err.code === 'NO_KEY_CONFIGURED') {
        const fallback = await mockExplainCode(code, language);
        return `> 💡 **Lucia Note:** To enable live **Gemini**, enter your Google Gemini API key in **Settings → AI Assistant**.\n\n${fallback}`;
      }
      throw err;
    }
  }

  return mockExplainCode(code, language);
}

function mockExplainCode(code, language) {
  return new Promise((resolve) => {
    setTimeout(() => {
      const langName = typeof language === 'object' ? (language?.name || 'Code') : (language || 'Code');
      const safeCode = code || '';
      const lines = safeCode.split('\n');

      // Extract Java or general class/function details
      const classMatch = safeCode.match(/(?:public\s+)?class\s+([A-Za-z0-9_]+)/);
      const className = classMatch ? classMatch[1] : null;

      const hasHashMap = /HashMap|unordered_map|dict|\bMap\b/i.test(safeCode);
      const hasGetOrDefault = /getOrDefault/i.test(safeCode);
      const hasArrayList = /ArrayList|vector|\blist\b/i.test(safeCode);
      const hasHashSet = /HashSet|unordered_set|\bSet\b/i.test(safeCode);
      const hasQueue = /Queue|LinkedList|ArrayDeque/i.test(safeCode);
      const hasStack = /Stack|pop\(\)|push\(\)/i.test(safeCode);
      const hasLoop = /for\s*\(|while\s*\(|for\s+\w+\s+in|\.forEach/i.test(safeCode);
      const hasRecursion = /def\s+(\w+).*?\1\(|(\w+)\s*\([^)]*\)\s*\{[^}]*?\2\(/s.test(safeCode);
      const hasScanner = /Scanner|cin|input\(|readline/i.test(safeCode);
      const hasCondition = /if\s*\(|if\s+/i.test(safeCode);
      const hasArray = /\[\]|vector|ArrayList|list\(/i.test(safeCode);
      const hasPrint = /System\.out\.print|print\(|console\.log|printf|cout/i.test(safeCode);

      // Extract user variable names
      const varMatches = [...safeCode.matchAll(/(?:int|String|char|double|long|boolean|Map<[^>]+>|HashMap<[^>]+>|List<[^>]+>|ArrayList<[^>]+>|auto|let|var|const)\s+([a-zA-Z_]\w*)/g)]
        .map((m) => m[1])
        .filter((v) => !['class', 'public', 'static', 'void', 'main'].includes(v));
      const uniqueVars = [...new Set(varMatches)].slice(0, 6);

      // Identify specific lines of interest
      const keyLines = [];
      lines.forEach((lineText, idx) => {
        const lineNum = idx + 1;
        const trimmed = lineText.trim();
        if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('/*')) return;

        if (/class\s+\w+/.test(trimmed)) {
          keyLines.push({ num: lineNum, text: trimmed, role: 'Class entry definition' });
        } else if (/main\s*\(/.test(trimmed)) {
          keyLines.push({ num: lineNum, text: trimmed, role: 'Program execution entry point' });
        } else if (/Scanner|BufferedReader|cin|input\(/.test(trimmed)) {
          keyLines.push({ num: lineNum, text: trimmed, role: 'Input reader initialization' });
        } else if (/new\s+(?:HashMap|ArrayList|HashSet|PriorityQueue|ArrayDeque)/.test(trimmed)) {
          keyLines.push({ num: lineNum, text: trimmed, role: 'Data structure allocation' });
        } else if (/for\s*\(|while\s*\(/.test(trimmed)) {
          keyLines.push({ num: lineNum, text: trimmed, role: 'Loop traversal & control flow' });
        } else if (/if\s*\(/.test(trimmed)) {
          keyLines.push({ num: lineNum, text: trimmed, role: 'Conditional validation / decision branch' });
        } else if (/System\.out\.print|console\.log|printf|cout/.test(trimmed)) {
          keyLines.push({ num: lineNum, text: trimmed, role: 'Standard output generation' });
        } else if (/return\b/.test(trimmed)) {
          keyLines.push({ num: lineNum, text: trimmed, role: 'Method termination & return value' });
        }
      });

      let summary = '';
      if (hasHashMap && hasGetOrDefault) {
        summary = `This program executes a **Frequency Counter / Hash Map algorithm** using \`getOrDefault()\`. It aggregates items into a hash table in $O(1)$ amortized time per insertion without needing separate existence checks.`;
      } else if (hasHashMap && hasLoop) {
        summary = `This program processes structured data with an in-memory **Hash Map**, allowing near-instantaneous key-based indexing and relationships.`;
      } else if (hasRecursion) {
        summary = `This program solves the problem via **Recursion**, breaking the task into self-similar sub-problems with an active call stack until terminating at a base case.`;
      } else if (hasLoop && hasArray) {
        summary = `This program performs **Sequential Iteration** over a list or array buffer, applying transformations or aggregations element by element.`;
      } else {
        summary = `This is a **${langName}** program${className ? ` inside class \`${className}\`` : ''} designed for structured data manipulation and execution.`;
      }

      let markdown = `## 🧠 Deep Code Walkthrough (${langName})

### 🎯 Purpose & What It Achieves
${summary}

---

### 🔍 Line-by-Line Execution Breakdown
`;

      if (keyLines.length > 0) {
        keyLines.slice(0, 8).forEach((k) => {
          markdown += `- **Line ${k.num}:** \`${k.text}\`  \n  ↳ *Action:* ${k.role}\n`;
        });
      } else {
        markdown += `- **Lines 1–${lines.length}:** Sequentially executes commands in the standard top-to-bottom procedural flow.\n`;
      }

      markdown += `\n---\n\n### 🧪 Dry Run Simulation Table
Here is an execution trace showing what happens step-by-step with sample input:

| Step | Line | Executing Statement | State of Variables | Standard Output |
|:---:|:---:|:---|:---|:---:|
`;

      let simStep = 1;
      if (hasScanner) {
        markdown += `| ${simStep++} | Init | \`Scanner sc = ...\` | Reads next token into memory | *(waiting for input)* |\n`;
      }
      if (uniqueVars.length > 0) {
        const firstVar = uniqueVars[0];
        markdown += `| ${simStep++} | Setup | \`${firstVar} = ...\` | \`${firstVar}\` initialized | *(none)* |\n`;
      }
      if (hasLoop) {
        markdown += `| ${simStep++} | Loop | Iteration #1 | Counter \`i = 0\`, processes first element | *(in progress)* |\n`;
        markdown += `| ${simStep++} | Loop | Iteration #2 | Counter \`i = 1\`, evaluates condition | *(in progress)* |\n`;
      }
      if (hasGetOrDefault) {
        markdown += `| ${simStep++} | Map | \`map.getOrDefault(key, 0) + 1\` | Key count updated in table | *(stored)* |\n`;
      }
      if (hasPrint) {
        markdown += `| ${simStep++} | Output | \`print(...) / sout\` | Final computed value flushed | **Sample Output** |\n`;
      }

      markdown += `\n---\n\n### ⚠️ Potential Edge Cases & Gotchas
`;

      if (hasScanner) {
        markdown += `- 🔴 **NoSuchElementException / Input Exhaustion**: If user does not provide standard input in the Input tab, \`sc.next()\` or \`sc.nextInt()\` will crash. *(Click "Auto-Generate Input & Run" to prevent this!)*\n`;
      }
      if (hasArray || hasArrayList) {
        markdown += `- 🟡 **IndexOutOfBoundsException**: Verify boundary checks. In 0-indexed arrays, accessing index \`length\` throws an error. Always loop with \`< length\`, not \`<= length\`.\n`;
      }
      if (hasLoop) {
        markdown += `- 🟡 **Infinite Loop Trap**: Ensure your loop variables are modified on every iteration so termination criteria is eventually satisfied.\n`;
      }
      if (hasHashMap) {
        markdown += `- 🟢 **Null Key/Value Handling**: When querying maps, accessing non-existent keys returns \`null\` unless using \`getOrDefault()\` or null-safe checks.\n`;
      }
      markdown += `- 🔵 **Type Capacity**: If calculating factorials, power, or large sums, regular 32-bit \`int\` (up to $2 \\times 10^9$) will overflow. Use 64-bit \`long\` for large calculations.\n`;

      markdown += `\n---\n\n### ⏱️ Time & Space Complexity
- **Time Complexity:** ${hasHashMap && hasLoop ? '⏱️ **$O(N)$** — Single linear scan with $O(1)$ amortized map operations.' : hasLoop ? '⏱️ **$O(N)$** — Proportional to input size.' : '⏱️ **$O(1)$** — Constant time.'}
- **Space Complexity:** ${hasHashMap || hasArrayList ? '💾 **$O(N)$** — Additional memory allocated for storage collection.' : '💾 **$O(1)$** — Minimal auxiliary variables.'}

---

### 💡 Clean Code & Practical Advice
${hasGetOrDefault ? '- **Idiomatic Map Usage**: `map.getOrDefault(key, 0) + 1` is clean and prevents redundant hash lookups.' : '- **Refactoring Tip**: Break down large monolithic methods into modular, testable subroutines with clear descriptive names.'}
- **Scanner Hygiene**: When using Scanner with mixed \`nextInt()\` and \`nextLine()\`, remember to consume the leftover newline character.
`;

      resolve(markdown.trim());
    }, 150);
  });
}

// ─── Auto Input Generation ──────────────────────────────────────────────────

export async function generateInputs(code, language) {
  const config = getConfig();

  if (usesGemini(config)) {
    try {
      const response = await requestGemini(
        `${getAssistantPrompt(config)} Create valid standard input for the supplied program. Return only JSON with string fields "input" and "description".`,
        `${codeContext(code, language)}\n\nGenerate a realistic sample input that matches this program.`,
        config.geminiApiKey,
        { temperature: 0.2 }
      );
      const parsed = parseJsonResponse(response);
      return parsed?.input !== undefined
        ? { input: String(parsed.input), description: String(parsed.description || 'Generated by Lucia AI (Gemini)') }
        : { input: response, description: 'Generated by Lucia AI (Gemini)' };
    } catch (err) {
      if (err.code === 'NO_KEY_CONFIGURED') {
        return mockGenerateInputs(code, language);
      }
      throw err;
    }
  }

  return mockGenerateInputs(code, language);
}

function mockGenerateInputs(code, language) {
  return new Promise((resolve) => {
    setTimeout(() => {
      let input = '';
      let description = '';

      // Sample pools for variety on every click
      const sampleStrings = [
        'programming',
        'swiss',
        'racecar',
        'datastructures',
        'algorithm',
        'developer',
        'fullcode',
        'character',
        'antigravity',
        'engineering',
        'leetcode',
        'onlinecompiler',
        'hello world',
        'madam',
        'recursion',
      ];

      // Analyze code for input patterns
      const hasMatrix =
        /matrix|grid|2d|2D|\[\s*\]\s*\[/.test(code) ||
        (/for.*for/.test(code) && /input|scanf|cin|scan|read|nextInt/.test(code));
      const hasArray =
        /array|arr|list|vector/.test(code) ||
        (/for/.test(code) && /input|scanf|cin|scan|read|nextInt/.test(code));
      const hasString =
        /String\s+\w+\s*=\s*(sc|scanner)\.next|nextLine|input\(\)|getline|gets|char|String/i.test(code) &&
        !hasArray &&
        !hasMatrix;
      const hasMultipleInputs =
        (code.match(/input\(\)|scanf|cin\s*>>|scan\.|nextInt|nextLine|read_line/g) || []).length > 2;
      const hasSingleInput =
        (code.match(/input\(\)|scanf|cin\s*>>|scan\.|nextInt|read_line/g) || []).length === 1;

      if (hasMatrix) {
        const n = Math.random() > 0.5 ? 3 : 4;
        input = `${n}\n`;
        for (let i = 0; i < n; i++) {
          const row = [];
          for (let j = 0; j < n; j++) {
            row.push(Math.floor(Math.random() * 30) + 1);
          }
          input += row.join(' ') + '\n';
        }
        description = `🤖 **Auto-detected:** Matrix input!\n\nGenerated fresh **${n}×${n} matrix** with random values (1-30).`;
      } else if (hasString) {
        const randomStr = sampleStrings[Math.floor(Math.random() * sampleStrings.length)];
        input = `${randomStr}\n`;
        description = `🤖 **Auto-detected:** String input!\n\nGenerated new sample string: **"${randomStr}"**`;
      } else if (hasArray) {
        const n = Math.floor(Math.random() * 5) + 5; // 5 to 9 elements
        const arr = [];
        for (let i = 0; i < n; i++) {
          arr.push(Math.floor(Math.random() * 50) + 1);
        }
        input = `${n}\n${arr.join(' ')}\n`;
        description = `🤖 **Auto-detected:** Array input!\n\nGenerated array with **${n} elements**: \`[${arr.join(', ')}]\``;
      } else if (hasMultipleInputs) {
        const count = Math.floor(Math.random() * 3) + 2;
        const nums = [];
        for (let i = 0; i < count; i++) {
          nums.push(Math.floor(Math.random() * 100) + 1);
        }
        input = nums.join('\n') + '\n';
        description = `🤖 **Auto-detected:** Multiple numeric inputs!\n\nGenerated test values: ${nums.join(', ')}`;
      } else if (hasSingleInput) {
        const val = Math.floor(Math.random() * 90) + 10;
        input = `${val}\n`;
        description = `🤖 **Auto-detected:** Single input value!\n\nGenerated test value: **${val}**`;
      } else {
        const randomChoice = Math.random();
        if (randomChoice < 0.4) {
          const s = sampleStrings[Math.floor(Math.random() * sampleStrings.length)];
          input = `${s}\n`;
          description = `🤖 **Auto-generated:** Test string **"${s}"**`;
        } else {
          const n = 5;
          const arr = Array.from({ length: n }, () => Math.floor(Math.random() * 20) + 1);
          input = `${n}\n${arr.join(' ')}\n`;
          description = `🤖 **Auto-generated:** Test sequence: \`${arr.join(' ')}\``;
        }
      }

      resolve({
        input: input.trim(),
        description,
      });
    }, 200);
  });
}

// ─── Logic Hints ────────────────────────────────────────────────────────────

export async function getLogicHint(code, language, hintLevel = 1) {
  const config = getConfig();

  if (usesGemini(config)) {
    try {
      const response = await requestGemini(
        `${getAssistantPrompt(config)} Give one useful programming hint at the requested level. Avoid giving a complete solution unless the student asks. Return JSON with string fields "title" and "content".`,
        `${codeContext(code, language)}\n\nGive hint level ${hintLevel} for understanding or improving this code.`,
        config.geminiApiKey,
        { temperature: 0.4 }
      );
      const parsed = parseJsonResponse(response);
      return {
        level: hintLevel,
        title: String(parsed?.title || `Lucia Hint ${hintLevel}`),
        content: String(parsed?.content || response),
        totalHints: 3,
        hasNext: hintLevel < 3,
      };
    } catch (err) {
      if (err.code === 'NO_KEY_CONFIGURED') {
        return mockGetHint(code, language, hintLevel);
      }
      throw err;
    }
  }

  return mockGetHint(code, language, hintLevel);
}

function mockGetHint(code, language, hintLevel) {
  return new Promise((resolve) => {
    setTimeout(() => {
      const hasSort = /sort|bubble|quick|merge|insertion|selection/i.test(code);
      const hasSearch = /search|find|binary|linear|lookup/i.test(code);
      const hasMatrix = /matrix|grid|2d|2D/i.test(code);
      const hasRecursion = /recursion|recursive|factorial|fibonacci|fib/i.test(code);
      const hasDP = /dp|dynamic|memoiz|tabulation/i.test(code);

      let hints;

      if (hasSort) {
        hints = [
          {
            level: 1,
            title: '💭 Think About It...',
            content:
              "Sorting is about putting elements in order. Think about how you'd sort a hand of playing cards — you compare cards and swap them around. What's the simplest way to repeatedly find the right position for each element?",
          },
          {
            level: 2,
            title: '🧩 Approach Direction',
            content:
              "**Comparison-based sorting:** Consider these strategies:\n- **Bubble Sort**: Repeatedly swap adjacent elements if they're in wrong order. Simple but O(n²).\n- **Merge Sort**: Divide array in half, sort each half, merge them. O(n log n).\n- **Quick Sort**: Pick a pivot, partition around it, recurse on both sides.\n\nThink about which one matches your current code structure.",
          },
          {
            level: 3,
            title: '🎯 Detailed Strategy',
            content:
              "**Step-by-step approach:**\n1. Use a nested loop (outer: passes, inner: comparisons)\n2. In each pass, compare `arr[j]` with `arr[j+1]`\n3. If out of order, swap them\n4. After each pass, the largest unsorted element \"bubbles\" to its correct position\n5. Optimization: if no swaps in a pass, array is sorted — break early!\n\n**Key insight:** After `k` passes, the last `k` elements are in their final positions.",
          },
        ];
      } else if (hasSearch) {
        hints = [
          {
            level: 1,
            title: '💭 Think About It...',
            content:
              "Finding something in a collection — think about how you'd look up a word in a dictionary. Do you start from page 1 every time, or do you jump to roughly the right spot first?",
          },
          {
            level: 2,
            title: '🧩 Approach Direction',
            content:
              "**Two main approaches:**\n- **Linear Search**: Check every element one by one. Works on unsorted data. O(n).\n- **Binary Search**: Only works on **sorted** data. Jump to the middle, decide which half to search. O(log n).\n\nIs your data sorted? That determines your best approach.",
          },
          {
            level: 3,
            title: '🎯 Detailed Strategy',
            content:
              "**Binary Search step-by-step:**\n1. Set `low = 0`, `high = n-1`\n2. While `low <= high`:\n   - Calculate `mid = (low + high) / 2`\n   - If `arr[mid] == target`: found it! Return `mid`\n   - If `arr[mid] < target`: search right half → `low = mid + 1`\n   - If `arr[mid] > target`: search left half → `high = mid - 1`\n3. If loop ends: element not found\n\n**Watch out for:** integer overflow in `mid` calculation. Use `low + (high - low) / 2`",
          },
        ];
      } else if (hasRecursion || hasDP) {
        hints = [
          {
            level: 1,
            title: '💭 Think About It...',
            content:
              "Recursion is about breaking a big problem into smaller versions of the same problem. What's the simplest case (base case) where you know the answer immediately? Start there.",
          },
          {
            level: 2,
            title: '🧩 Approach Direction',
            content:
              "**Key questions to ask:**\n1. What's the **base case**? (smallest input where answer is obvious)\n2. How does solving `f(n-1)` help solve `f(n)`?\n3. Are you recalculating the same subproblems? → Use **memoization** (store results in a dictionary/array)\n\nThis transforms exponential time to polynomial time!",
          },
          {
            level: 3,
            title: '🎯 Detailed Strategy',
            content:
              "**Dynamic Programming approach:**\n1. Define state: What does `dp[i]` represent?\n2. Find recurrence: `dp[i] = f(dp[i-1], dp[i-2], ...)`\n3. Set base cases: `dp[0] = ?, dp[1] = ?`\n4. Fill table bottom-up (iteration) or top-down (recursion + memo)\n5. Return `dp[n]`\n\n**Pro tip:** Draw the recursion tree first to visualize overlapping subproblems.",
          },
        ];
      } else {
        hints = [
          {
            level: 1,
            title: '💭 Think About It...',
            content:
              "Before coding, break the problem into steps you'd explain to a friend. What are the inputs? What output do you need? What's the simplest approach that could work? Don't optimize yet — just get it working first.",
          },
          {
            level: 2,
            title: '🧩 Approach Direction',
            content:
              "**General problem-solving framework:**\n1. **Understand**: What exactly is the input and expected output?\n2. **Example**: Work through a small example by hand\n3. **Pattern**: Do you see any pattern? Does this remind you of a known algorithm?\n4. **Algorithm**: Write pseudocode for your approach\n5. **Code**: Translate pseudocode to real code\n6. **Test**: Try edge cases (empty input, single element, very large input)",
          },
          {
            level: 3,
            title: '🎯 Detailed Strategy',
            content:
              "**Common algorithm patterns to consider:**\n- **Iteration**: Simple loops for processing sequences\n- **Two pointers**: For sorted arrays or finding pairs\n- **Sliding window**: For contiguous subarray problems\n- **Hash map**: For O(1) lookups, counting frequencies\n- **Stack/Queue**: For nested structures, BFS/DFS\n- **Recursion + Memoization**: For overlapping subproblems\n\nStart with the brute force approach, then optimize!",
          },
        ];
      }

      const hint = hints.find((h) => h.level === hintLevel) || hints[0];
      resolve({
        ...hint,
        totalHints: hints.length,
        hasNext: hintLevel < hints.length,
      });
    }, 600 + Math.random() * 800);
  });
}

// ─── Chat ───────────────────────────────────────────────────────────────────

export async function chatWithAI(messages, code, language, output = '', error = '', history = [], editFile = false, workspaceFiles = [], targetFileName = '') {
  const config = getConfig();

  if (usesGemini(config)) {
    try {
      const question = typeof messages === 'string' ? messages : messages?.at(-1)?.content || '';
      const turns = history.slice(-10).map((turn) => `${turn.role === 'assistant' ? 'Lucia' : 'User'}: ${toPlainText(turn.content)}`).join('\n\n');
      const fileInventory = Array.isArray(workspaceFiles) && workspaceFiles.length > 0
        ? `Workspace files: ${workspaceFiles.map((f) => f.name).join(', ')}${targetFileName ? `\nTarget file to edit: ${targetFileName}` : ''}`
        : '';
      const context = [
        fileInventory,
        (editFile || config.aiConversationMode !== 'general' ? codeContext(code, language, [output ? `Latest output:\n${String(output).slice(0, 4000)}` : '', error ? `Latest error:\n${String(error).slice(0, 4000)}` : ''].filter(Boolean).join('\n\n')) : ''),
        turns ? `Recent conversation:\n${turns}` : '',
        `User question:\n${question}`,
      ].filter(Boolean).join('\n\n');
      const responseRules = editFile ? FILE_EDIT_RULES : (config.luciaResponseStyle === 'balanced' ? BRIEF_CHAT_RULES : CODE_FIRST_CHAT_RULES);
      return await requestGemini(`${getAssistantPrompt(config)} ${responseRules}`, context, config.geminiApiKey, { maxOutputTokens: editFile ? 8192 : 3072, temperature: 0.35, isChat: true });
    } catch (err) {
      if (err.code === 'NO_KEY_CONFIGURED' && !editFile) {
        const fallback = await mockChat(messages, code, language);
        return `> 💡 **Lucia Note:** Add a Google Gemini API key in **Settings → AI Assistant** to chat with live **Gemini**.\n\n${fallback}`;
      }
      throw err;
    }
  }

  return mockChat(messages, code, language);
}

export function toPlainText(value) {
  if (typeof value === 'string') return value;
  if (value == null) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(toPlainText).filter(Boolean).join('\n');
  if (typeof value === 'object') {
    for (const key of ['text', 'content', 'markdown', 'message', 'explanation']) {
      if (value[key] != null) return toPlainText(value[key]);
    }
    return JSON.stringify(value, null, 2);
  }
  return String(value);
}

function mockChat(messages, code, language) {
  const chatMessages = Array.isArray(messages) ? messages : [{ content: String(messages || '') }];
  const codeText = String(code || '');
  const languageName = typeof language === 'object' ? (language?.name || 'Code') : (language || 'Code');
  return new Promise((resolve) => {
    setTimeout(() => {
      const lastMessage = chatMessages.at(-1)?.content?.toLowerCase() || '';

      let response = '';

      if (lastMessage.includes('explain') || lastMessage.includes('what does')) {
        response = `## Code Explanation 📖

I can see you're writing **${languageName}** code. Here's what your code does at a high level:

1. **Input Phase**: Your code reads input data (likely from stdin)
2. **Processing**: It performs some computation on the data
3. **Output**: Results are printed to stdout

**Key observations:**
- You have ${codeText.split('\n').length} lines of code
- The code uses ${languageName} standard patterns
- ${/for|while/.test(codeText) ? "There are **loops** for iteration" : "No loops detected — consider if you need iteration"}

Would you like me to explain a specific part in more detail? 🤔`;
      } else if (lastMessage.includes('bug') || lastMessage.includes('fix') || lastMessage.includes('error') || lastMessage.includes('wrong')) {
        response = `## Bug Analysis 🐛

Let me analyze your ${languageName} code for potential issues:

**Possible issues I noticed:**
${/for.*for/.test(codeText) ? "- ⚠️ **Nested loops detected** — make sure loop variables don't shadow each other" : ""}
${!/return/.test(codeText) && languageName !== 'Python 3' ? "- ⚠️ **No return statement** — make sure your function returns the expected value" : ""}
- 🔍 Check boundary conditions (array limits, edge cases like 0 or negative numbers)
- 🔍 Verify variable initialization before use

**Quick debugging tips:**
1. Add print statements at key points to trace execution
2. Test with the smallest possible input first
3. Check if your loops run the correct number of times

Want me to look at a specific line or section? 🎯`;
      } else if (lastMessage.includes('hint') || lastMessage.includes('approach') || lastMessage.includes('how to') || lastMessage.includes('idea')) {
        response = `## 💡 Approach Hint

Without giving away the full solution, here's how I'd think about this:

**Step 1 — Understand the input/output:**
Read the problem carefully. What exactly is given? What do you need to produce?

**Step 2 — Think small first:**
Try solving it for the smallest possible input by hand. What steps did you take?

**Step 3 — Pattern recognition:**
${/sort/.test(codeText) ? "This looks like a sorting problem. Consider: what comparison determines the order?" : ""}
${/matrix|grid/.test(codeText) ? "This involves a 2D structure. Think about row-by-row or column-by-column processing." : ""}
${!/sort|matrix|grid/.test(codeText) ? "Think about what data structure naturally fits this problem. Array? Map? Stack?" : ""}

**Step 4 — Code it up:**
Start with the brute force. Get it working. Then optimize.

Need a more specific hint? Tell me what part you're stuck on! 🚀`;
      } else if (lastMessage.includes('optimize') || lastMessage.includes('faster') || lastMessage.includes('time complexity') || lastMessage.includes('complexity')) {
        response = `## ⚡ Optimization Analysis

**Current complexity estimate:**
${/for.*for/.test(codeText) ? "- **Time:** O(n²) — you have nested loops" : /for|while/.test(codeText) ? "- **Time:** O(n) — single loop detected" : "- **Time:** O(1) — no loops detected"}
- **Space:** ${/vector|list|array|arr|dict|map|hash/.test(codeText) ? "O(n) — using additional data structures" : "O(1) — constant space"}

**Optimization ideas:**
${/for.*for/.test(codeText) ? "1. Can you replace the inner loop with a **hash map lookup** (O(1) instead of O(n))?\n2. If data is sorted, consider **binary search** for the inner operation\n3. Could a **two-pointer technique** eliminate the nested loop?" : ""}
${!/for.*for/.test(codeText) ? "1. Your code looks fairly efficient already!\n2. Consider if you can reduce the number of operations inside the loop\n3. Can you precompute any values before the main processing?" : ""}

**Remember:** Optimize for readability first, speed second — unless performance is critical! 📊`;
      } else if (lastMessage.includes('hello') || lastMessage.includes('hi') || lastMessage.includes('hey')) {
        response = `## Hey there! 👋

I'm **Lucia**, your coding assistant! I'm here to help you with your ${languageName} code.

**What I can do:**
- 📖 **Explain** your code or concepts
- 🐛 **Find bugs** and suggest fixes
- 💡 **Give hints** for problem-solving approaches
- ⚡ **Optimize** your code for better performance
- 🎓 **Teach** concepts and best practices

Just ask me anything about your code! You can also use the quick action buttons below. 🚀`;
      } else {
        response = `## 🤖 Here's my analysis

Looking at your ${languageName} code (${codeText.split('\n').length} lines):

${codeText.trim().length > 0 ? `Your code appears to be working with ${/input|scanf|cin|scan|read/.test(codeText) ? "user input" : "static data"} and ${/print|cout|printf|fmt|println|console/.test(codeText) ? "producing output" : "processing silently"}.` : "It looks like you haven't written any code yet. Start typing and I'll be here to help!"}

**I can help you with:**
- Understanding errors (just paste the error message)
- Debugging logic issues
- Improving code quality
- Learning new concepts

What would you like to know? 💬`;
      }

      resolve(response);
    }, 800 + Math.random() * 1200);
  });
}

// ─── Inline Copilot-Style Autocomplete (Ghost Text) ─────────────────────────

export function getLocalHeuristicCompletion(prefix = '', suffix = '', language = '') {
  const lang = (language || '').toLowerCase();
  const trimmedPrefix = prefix.trimEnd();
  const lastLine = prefix.split('\n').pop() || '';
  const trimmedLastLine = lastLine.trim();

  // Java heuristics
  if (lang.includes('java')) {
    if (lastLine.endsWith('System.out.')) return 'println("");';
    if (lastLine.endsWith('Scanner sc = new ') || lastLine.endsWith('Scanner scan = new ')) return 'Scanner(System.in);';
    if (trimmedLastLine === 'public static void main') return '(String[] args) {\n        \n    }';
    if (lastLine.endsWith('for (int i = 0;') || lastLine.endsWith('for(int i = 0;')) return ' i < n; i++) {\n        \n    }';
    if (lastLine.endsWith('PriorityQueue<')) return 'Integer> pq = new PriorityQueue<>();';
    if (lastLine.endsWith('HashMap<')) return 'Integer, Integer> map = new HashMap<>();';
    if (lastLine.endsWith('ArrayList<')) return 'Integer> list = new ArrayList<>();';
    if (lastLine.endsWith('int[] arr = ') || lastLine.endsWith('int arr[] = ')) return 'new int[n];';
    if (lastLine.endsWith('while (!') || lastLine.endsWith('while(!')) return 'q.isEmpty()) {\n        \n    }';
    if (lastLine.endsWith('import java.util.')) return '*;';
    if (trimmedLastLine === 'class Solution {') return '\n    public static void main(String[] args) {\n        \n    }\n}';
  }

  // Python heuristics
  if (lang.includes('python') || lang.includes('py')) {
    if (trimmedLastLine === 'if __name__ ==') return " '__main__':\n    main()";
    if (trimmedLastLine === 'def') return ' solve():\n    pass';
    if (lastLine.endsWith('for i in range(')) return 'n):\n    ';
    if (lastLine.endsWith('print(')) return 'f"Result: {ans}")';
    if (trimmedLastLine === 'import sys') return '\nfrom collections import defaultdict, deque\nimport heapq';
  }

  // JavaScript / TypeScript heuristics
  if (lang.includes('javascript') || lang.includes('typescript') || lang.includes('js') || lang.includes('ts')) {
    if (lastLine.endsWith('console.')) return 'log();';
    if (lastLine.endsWith('const [state, setState] = ')) return 'useState(null);';
    if (lastLine.endsWith('.addEventListener(')) return "'click', (e) => {\n  \n});";
    if (trimmedLastLine === 'useEffect(() => {') return '\n  return () => {};\n}, []);';
    if (lastLine.endsWith('document.querySelector(')) return "'#app');";
    if (trimmedLastLine === 'export default') return ' function App() {\n  return (\n    <div>\n    </div>\n  );\n}';
  }

  // C / C++ heuristics
  if (lang.includes('cpp') || lang.includes('c++') || lang === 'c') {
    if (lastLine.endsWith('std::')) return 'cout << "\\n";';
    if (lastLine.endsWith('#include <')) return 'iostream>\nusing namespace std;';
    if (trimmedLastLine === 'int main()') return ' {\n    ios_base::sync_with_stdio(false);\n    cin.tie(NULL);\n    return 0;\n}';
    if (lastLine.endsWith('vector<')) return 'int> vec;';
  }

  // Common bracket/quote continuations
  if (trimmedLastLine.endsWith('{') && !suffix.trim().startsWith('}')) {
    return '\n    \n}';
  }

  return '';
}

/**
 * Fetch fast inline AI code completion for Monaco Ghost Text
 * @param {string} prefix - Code before the cursor
 * @param {string} suffix - Code after the cursor
 * @param {string} language - Active Monaco language
 * @param {AbortSignal} [signal] - Optional cancellation signal
 * @returns {Promise<string>} Completion string or empty
 */
export async function getInlineCompletion(prefix, suffix, language, signal) {
  const config = getConfig();
  if (config.inlineAiAutocomplete === false) return '';

  // 1. Try Gemini when enabled
  if (usesGemini(config)) {
    try {
      const apiKey = config.geminiApiKey?.trim();
      const codeBefore = prefix.slice(-1600);
      const codeAfter = suffix.slice(0, 400);

      // Detect if user wrote a direct "lucia ..." request OR a question/task in a comment
      const prefixLines = prefix.split('\n');
      const currentLine = (prefixLines[prefixLines.length - 1] || '').trim();
      const prevLine = (prefixLines[prefixLines.length - 2] || '').trim();
      const luciaRegex = /^(?:\/\/|#|--|\/\*|\s)*\blucia\b[:\s,-]*(.+?)(?:\*\/)?$/i;
      const commentRegex = /^(?:\/\/|#|--|\/\*)\s*(.+?)(?:\*\/)?$/;

      const onLuciaLine = luciaRegex.test(currentLine);
      const afterLuciaLine = !currentLine && luciaRegex.test(prevLine);
      const isLuciaRequest = onLuciaLine || afterLuciaLine;
      const luciaTask = onLuciaLine
        ? currentLine.match(luciaRegex)?.[1]
        : afterLuciaLine
        ? prevLine.match(luciaRegex)?.[1]
        : '';

      const onCommentLine = !isLuciaRequest && commentRegex.test(currentLine) && currentLine.length > 6;
      const afterCommentLine = !isLuciaRequest && !currentLine && commentRegex.test(prevLine) && prevLine.length > 6;
      const isCommentPrompt = isLuciaRequest || onCommentLine || afterCommentLine;
      const commentTask = isLuciaRequest
        ? luciaTask
        : onCommentLine
        ? currentLine.match(commentRegex)?.[1]
        : afterCommentLine
        ? prevLine.match(commentRegex)?.[1]
        : '';

      const systemPrompt = isCommentPrompt
        ? `You are Lucia, an expert ${language || 'programming'} AI coding assistant inside the editor.
The developer wrote a direct request in their code: "${commentTask}".
Task: Output ONLY the clean, complete, runnable ${language || 'code'} that fulfills this request.
Rules:
1. Output RAW CODE ONLY. Never wrap in markdown, backticks (\`\`\`), or conversational prose.
2. ${(onLuciaLine || onCommentLine) ? 'Start your output with a newline (\\n) so the code appears cleanly below the request line.' : 'Output the code directly at the current indentation.'}
3. Never repeat existing prefix/suffix code.`
        : `You are an ultra-fast, high-precision code completion engine like GitHub Copilot.
The developer is coding in ${language || 'programming language'}.
Task: Output ONLY the immediate code continuation that should be inserted directly at the cursor.
Rules:
1. Output RAW CODE ONLY. Never wrap in markdown, backticks (\`\`\`), or quotes.
2. Never repeat any text already written in the prefix or suffix.
3. Keep suggestions concise: 1 statement, 1 expression, or a short block (max 4 lines).
4. If the code is already complete or no high-confidence continuation exists, output absolutely nothing.`;

      const prompt = `Code before cursor:\n${codeBefore}\n\n[CURSOR]\n\nCode after cursor:\n${codeAfter}\n\n${isCommentPrompt ? 'Code fulfilling the request:' : 'Immediate raw code continuation:'}`;

      const result = await requestGemini(
        systemPrompt,
        prompt,
        apiKey,
        {
          temperature: isCommentPrompt ? 0.2 : 0.1,
          maxOutputTokens: isLuciaRequest ? 800 : isCommentPrompt ? 600 : 160,
          signal,
          isChat: false,
        }
      );

      if (signal?.aborted) return '';

      let text = String(result || '').trim();
      // Remove any backticks if AI accidentally included them
      if (text.startsWith('```')) {
        text = text.replace(/^```[\w]*\n?/, '').replace(/\n?```$/, '').trim();
      }

      // Sanitize: never allow conversational text, response limit disclaimers, or model meta text in code completions
      if (text.includes('response limit') || text.includes('Ask “continue”') || text.includes('Gemini') || text.includes('Lucia')) {
        text = text.replace(/\*?[^\n]*(response limit|Gemini|Lucia|Ask “continue”)[^\n]*\*/gi, '')
                   .replace(/\n\n\*[^*]+\*/g, '')
                   .trim();
      }

      // Check if result merely echoes the last few characters of prefix
      const lastLine = prefix.split('\n').pop() || '';
      if (lastLine && text.startsWith(lastLine.trim())) {
        text = text.slice(lastLine.trim().length);
      }

      if (text) return text;
    } catch (err) {
      if (signal?.aborted || err?.name === 'AbortError') return '';
      // On Gemini failure, seamlessly fallback to local heuristic
    }
  }

  // 2. Fast local heuristic fallback (instant, zero delay, works offline)
  return getLocalHeuristicCompletion(prefix, suffix, language);
}

