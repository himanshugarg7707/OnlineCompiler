/**
 * Spaced-Repetition Mistake Tracker Service
 * Logs compiler/runtime errors and failed practice attempts per user,
 * schedules SM-2 spaced-repetition reviews, and generates targeted mini-drills.
 */

const STORAGE_PREFIX = 'fullcode_mistake_tracker_v1_';

const MINI_DRILLS = {
  'Null / Undefined Reference': {
    title: 'Guard Against Null References',
    prompt: 'Fix the NullPointerException / AttributeError when processing a nullable input.',
    java: `public class Main {\n  static int safeLength(String s) {\n    // TODO: guard against null before calling .length()\n    return s.length();\n  }\n  public static void main(String[] args) {\n    System.out.println(safeLength(null));\n  }\n}`,
    python: `def safe_upper(text):\n    # TODO: guard against None before calling .upper()\n    return text.upper()\n\nprint(safe_upper(None))`,
    javascript: `function safeLength(str) {\n  // TODO: guard against null/undefined\n  return str.length;\n}\nconsole.log(safeLength(null));`,
  },
  'Index / Bounds Error': {
    title: 'Fix Off-by-One Loop Bounds',
    prompt: 'Fix the out-of-bounds array/list access in the loop condition.',
    java: `public class Main {\n  public static void main(String[] args) {\n    int[] nums = {10, 20, 30};\n    int sum = 0;\n    for (int i = 0; i <= nums.length; i++) {\n      sum += nums[i];\n    }\n    System.out.println(sum);\n  }\n}`,
    python: `nums = [10, 20, 30]\ntotal = 0\nfor i in range(len(nums) + 1):\n    total += nums[i]\nprint(total)`,
    javascript: `const nums = [10, 20, 30];\nlet sum = 0;\nfor (let i = 0; i <= nums.length; i++) {\n  sum += nums[i].toString().length;\n}\nconsole.log(sum);`,
  },
  'Syntax & Semicolon / Indentation': {
    title: 'Repair Syntax & Delimiter Mismatch',
    prompt: 'Fix the missing delimiter / indentation syntax error so the program compiles cleanly.',
    java: `public class Main {\n  public static void main(String[] args) {\n    int x = 42\n    System.out.println("Value: " + x);\n  }\n}`,
    python: `def greet(name)\n    print("Hello", name)\n\ngreet("Developer")`,
    javascript: `function add(a, b) {\n  return a + b;\nconsole.log(add(2, 3));`,
  },
  'Type Mismatch / Conversion': {
    title: 'Fix Type Conversion Mismatch',
    prompt: 'Correct the incompatible type assignment or string-to-number conversion.',
    java: `public class Main {\n  public static void main(String[] args) {\n    String raw = "123";\n    int num = raw;\n    System.out.println(num + 1);\n  }\n}`,
    python: `age = "21"\nprint("Next year: " + (age + 1))`,
    javascript: `const raw = "42";\nconst total = raw + 8;\n// Should print 50 numerically\nconsole.log(total);`,
  },
  'Concurrency / Threads': {
    title: 'Safe Thread Join & Synchronization',
    prompt: 'Ensure the main thread waits for the worker thread to complete before printing the result.',
    java: `public class Main {\n  static int count = 0;\n  public static void main(String[] args) throws Exception {\n    Thread t = new Thread(() -> { for (int i = 0; i < 1000; i++) count++; });\n    t.start();\n    // TODO: wait for thread t to finish\n    System.out.println(count);\n  }\n}`,
    python: `import threading\nresult = []\nt = threading.Thread(target=lambda: result.append(42))\nt.start()\n# TODO: join thread\nprint(result[0])`,
    javascript: `async function run() {\n  const val = Promise.resolve(42);\n  // TODO: await the promise\n  console.log(val);\n}\nrun();`,
  },
};

export function classifyErrorTopic(errorText = '') {
  const err = String(errorText || '');
  if (/NullPointerException|NoneType|Cannot read propert|undefined is not/i.test(err)) {
    return 'Null / Undefined Reference';
  }
  if (/IndexOutOfBounds|IndexError|RangeError|out of bounds|segmentation fault/i.test(err)) {
    return 'Index / Bounds Error';
  }
  if (/SyntaxError|IndentationError|expected ';'|reached end of file|illegal start/i.test(err)) {
    return 'Syntax & Semicolon / Indentation';
  }
  if (/TypeError|incompatible types|cannot be converted|ClassCastException/i.test(err)) {
    return 'Type Mismatch / Conversion';
  }
  if (/Thread|ConcurrentModification|InterruptedException|deadlock|native thread/i.test(err)) {
    return 'Concurrency / Threads';
  }
  return 'Compilation / Runtime Debugging';
}

function getStorageKey(userId = 'guest') {
  return `${STORAGE_PREFIX}${userId || 'guest'}`;
}

export function getMistakes(userId = 'guest') {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveMistakes(userId, list) {
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(list.slice(0, 100)));
    window.dispatchEvent(new CustomEvent('fullcode-mistakes-updated', { detail: { count: list.length } }));
  } catch {}
}

export function recordMistake({ userId = 'guest', language = 'Java', errorText = '', codeSnippet = '', source = 'compiler' }) {
  const cleanErr = String(errorText || '').trim();
  if (!cleanErr) return null;

  const topic = classifyErrorTopic(cleanErr);
  const list = getMistakes(userId);
  const now = Date.now();
  const existingIdx = list.findIndex((m) => m.topic === topic && m.language === language && !m.mastered);

  if (existingIdx >= 0) {
    const item = list[existingIdx];
    item.count = (item.count || 1) + 1;
    item.lastSeenAt = now;
    item.errorSummary = cleanErr.split('\n').slice(0, 3).join('\n');
    item.codeSnippet = String(codeSnippet || '').slice(0, 400);
    item.nextReviewAt = now; // Due immediately again after a new mistake
    list.splice(existingIdx, 1);
    list.unshift(item);
    saveMistakes(userId, list);
    return item;
  }

  const entry = {
    id: `mistake_${now}_${Math.random().toString(36).slice(2, 7)}`,
    topic,
    language,
    source,
    errorSummary: cleanErr.split('\n').slice(0, 3).join('\n'),
    codeSnippet: String(codeSnippet || '').slice(0, 400),
    count: 1,
    easeFactor: 2.5,
    intervalDays: 0,
    repetitions: 0,
    nextReviewAt: now,
    lastSeenAt: now,
    mastered: false,
  };
  list.unshift(entry);
  saveMistakes(userId, list);
  return entry;
}

/**
 * SM-2 Spaced Repetition review update (quality: 1 = Hard/Again, 3 = Good, 5 = Easy/Mastered)
 */
export function reviewMistake(userId = 'guest', mistakeId, quality = 3) {
  const list = getMistakes(userId);
  const idx = list.findIndex((m) => m.id === mistakeId);
  if (idx < 0) return list;

  const item = { ...list[idx] };
  const q = Math.max(0, Math.min(5, Number(quality)));
  if (q < 3) {
    item.repetitions = 0;
    item.intervalDays = 0;
    item.nextReviewAt = Date.now() + 10 * 60 * 1000; // 10 minutes
    item.mastered = false;
  } else {
    if (item.repetitions === 0) item.intervalDays = 1;
    else if (item.repetitions === 1) item.intervalDays = 3;
    else item.intervalDays = Math.round(item.intervalDays * item.easeFactor);
    item.repetitions += 1;
    item.easeFactor = Math.max(1.3, item.easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
    item.nextReviewAt = Date.now() + item.intervalDays * 24 * 60 * 60 * 1000;
    if (q >= 5 && item.repetitions >= 2) item.mastered = true;
  }

  list[idx] = item;
  saveMistakes(userId, list);
  return list;
}

export function deleteMistake(userId = 'guest', mistakeId) {
  const next = getMistakes(userId).filter((m) => m.id !== mistakeId);
  saveMistakes(userId, next);
  return next;
}

export function getMiniDrillForMistake(mistake) {
  const template = MINI_DRILLS[mistake?.topic] || MINI_DRILLS['Syntax & Semicolon / Indentation'];
  const langKey = /python/i.test(mistake?.language)
    ? 'python'
    : /javascript|typescript|node/i.test(mistake?.language)
    ? 'javascript'
    : 'java';
  return {
    title: template.title,
    prompt: template.prompt,
    language: langKey,
    code: template[langKey] || template.java,
    filename: langKey === 'python' ? 'drill_fix.py' : langKey === 'javascript' ? 'drill_fix.js' : 'DrillFix.java',
  };
}
