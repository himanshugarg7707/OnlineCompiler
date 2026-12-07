// Live source estimate. Big-O describes growth with input size, not elapsed seconds.
const O1 = { n: 0, log: 0 };
const ON = { n: 1, log: 0 };
const OLOG = { n: 0, log: 1 };
const max = (a, b) => a.n > b.n || (a.n === b.n && a.log > b.log) ? a : b;
const product = (a, b) => ({ n: a.n + b.n, log: a.log + b.log });
const display = (o) => {
  if (o.n === 0) return o.log ? (o.log === 1 ? 'O(log n)' : 'O(log^' + o.log + ' n)') : 'O(1)';
  const power = o.n === 1 ? 'n' : o.n === 2 ? 'n²' : o.n === 3 ? 'n³' : 'n^' + o.n;
  return 'O(' + power + (o.log ? ' log n' : '') + ')';
};

function mask(code, python) {
  let output = '', quote = '', comment = '', escaped = false;
  for (let i = 0; i < code.length; i++) {
    const c = code[i], next = code[i + 1];
    if (c === '\n') { output += '\n'; if (comment === 'line') comment = ''; continue; }
    if (comment) {
      output += ' ';
      if (comment === 'block' && c === '*' && next === '/') { output += ' '; i++; comment = ''; }
      continue;
    }
    if (quote) {
      output += ' ';
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (code.slice(i, i + quote.length) === quote) { output += ' '.repeat(quote.length - 1); i += quote.length - 1; quote = ''; }
      continue;
    }
    if (!python && c === '/' && next === '/') { comment = 'line'; output += '  '; i++; }
    else if (!python && c === '/' && next === '*') { comment = 'block'; output += '  '; i++; }
    else if (python && c === '#') { comment = 'line'; output += ' '; }
    else if (c === '"' || c === "'" || c === '\x60') {
      quote = python && code.slice(i, i + 3) === c.repeat(3) ? c.repeat(3) : c;
      output += ' '.repeat(quote.length); i += quote.length - 1;
    } else output += c;
  }
  return output;
}

function loopOrder(header, body) {
  if (/\b(?:\w+\s*(?:\*=|\/=|>>=|<<=)\s*2|\w+\s*=\s*\w+\s*(?:\/|\*)\s*2)\b/.test(body + ' ' + header)) return OLOG;
  if (/\bwhile\s*\(?\s*(?:true|1)\s*\)?\s*[:{]?\s*$/.test(header)) return null;
  if (/\brange\s*\(\s*\d+\s*\)/.test(header) || /[<>]=?\s*\d+\b/.test(header)) return O1;
  return ON;
}

function loopsIn(lines, python) {
  const loops = [], stack = [];
  let braces = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], trimmed = line.trim();
    if (!trimmed) continue;
    const indent = line.length - line.trimStart().length;
    if (python) while (stack.length && indent <= stack.at(-1).indent) stack.pop();
    else while (stack.length && braces < stack.at(-1).brace) stack.pop();
    const hit = trimmed.match(/\b(?:for|while)\s*(?:\([^)]*\)|[^:{]+)(?=\s*[:{]|\s*$)/);
    if (hit) {
      const parent = stack.length ? stack.at(-1).loop : null;
      const loop = { line: i + 1, header: hit[0], parent, depth: parent ? parent.depth + 1 : 1 };
      loops.push(loop);
      if (python) stack.push({ loop, indent });
      else if (line.includes('{')) stack.push({ loop, brace: braces + 1 });
    }
    if (!python) braces += (line.match(/{/g) || []).length - (line.match(/}/g) || []).length;
  }
  for (const loop of loops) {
    const start = loop.line - 1;
    if (python) {
      const indent = lines[start].length - lines[start].trimStart().length;
      loop.end = lines.length;
      for (let j = start + 1; j < lines.length; j++) {
        if (lines[j].trim() && lines[j].length - lines[j].trimStart().length <= indent) { loop.end = j; break; }
      }
    } else {
      let opened = false, balance = 0;
      loop.end = Math.min(lines.length, start + 2);
      for (let j = start; j < lines.length; j++) {
        const opens = (lines[j].match(/{/g) || []).length;
        if (opens) opened = true;
        balance += opens - (lines[j].match(/}/g) || []).length;
        if (opened && balance <= 0) { loop.end = j + 1; break; }
      }
    }
    const body = lines.slice(loop.line, loop.end).join(' ');
    loop.order = loopOrder(loop.header, body);
  }
  return loops;
}

function recursionIn(lines, python) {
  const source = lines.join('\n');
  const pattern = python ? /\bdef\s+(\w+)\s*\(/g :
    /\b(?:function\s+|(?:public|private|protected|static|final|void|int|long|double|boolean|String)\s+)(\w+)\s*\([^;]*\)\s*[{:]?/g;
  for (const hit of source.matchAll(pattern)) {
    const name = hit[1];
    const start = source.slice(0, hit.index).split('\n').length - 1;
    const indent = lines[start].length - lines[start].trimStart().length;
    let end = lines.length, depth = 0;
    for (let i = start + 1; i < lines.length; i++) {
      if (python) {
        if (lines[i].trim() && lines[i].length - lines[i].trimStart().length <= indent) { end = i; break; }
      } else {
        depth += (lines[i].match(/{/g) || []).length - (lines[i].match(/}/g) || []).length;
        if (depth < 0) { end = i; break; }
      }
    }
    const body = lines.slice(start + 1, end).join('\n');
    const calls = [...body.matchAll(new RegExp('\\b' + name + '\\s*\\(', 'g'))].length;
    if (calls) return { line: start + 1, calls, memo: /@(?:lru_cache|cache)|\b(?:memo|cache|dp)\s*\[/.test(source) };
  }
  return null;
}

function collectionTypes(source) {
  const types = new Map();
  const declarations = /\b(ArrayList|LinkedList|List|HashSet|LinkedHashSet|TreeSet|Set|HashMap|LinkedHashMap|TreeMap|Map)\s*(?:<[^;=]*>)?\s+(\w+)\s*(?:=\s*new\s+(ArrayList|LinkedList|HashSet|LinkedHashSet|TreeSet|HashMap|LinkedHashMap|TreeMap)\b)?/g;
  for (const match of source.matchAll(declarations)) {
    types.set(match[2], match[3] || match[1]);
  }
  return types;
}

function enclosingLoopCost(loops, lines, lineNumber, offset, python) {
  let cost = O1;
  for (const loop of loops) {
    if (loop.line > lineNumber || lineNumber > loop.end) continue;
    if (loop.line === lineNumber && offset <= lines[lineNumber - 1].indexOf(loop.header)) continue;
    if (python && loop.line < lineNumber &&
        lines[lineNumber - 1].length - lines[lineNumber - 1].trimStart().length <=
        lines[loop.line - 1].length - lines[loop.line - 1].trimStart().length) continue;
    cost = product(cost, loop.order || O1);
  }
  return cost;
}

export function analyzeComplexity(code, language) {
  const empty = { time: '—', space: '—', breakdown: [], tips: [], confidence: 'none' };
  if (!code?.trim()) return empty;
  const lang = String(typeof language === 'object' ? language?.name || '' : language || '').toLowerCase();
  if (lang && !/python|java|javascript|typescript|c\+\+|\bc\b|c#|go|rust|swift|kotlin/.test(lang)) return empty;
  const python = lang.includes('python');
  const cleaned = mask(code, python), lines = cleaned.split('\n');
  const loops = loopsIn(lines, python);
  const collections = collectionTypes(cleaned);
  const breakdown = [], tips = [];
  let time = O1, space = O1, unknown = false, uncertain = false;
  for (const loop of loops) {
    if (!loop.order) {
      unknown = true;
      breakdown.push({ icon: '❔', text: 'Loop bound depends on its exit condition', line: loop.line });
      continue;
    }
    let cost = loop.order;
    for (let p = loop.parent; p; p = p.parent) cost = product(cost, p.order || O1);
    time = max(time, cost);
    breakdown.push({ icon: '🔄', text: (loop.depth > 1 ? 'Nested loop' : 'Loop') + ': ' + display(cost) + ' estimated for this path', line: loop.line });
  }

  const operations = [
    { re: /\b(?:sorted|Arrays\.sort|Collections\.sort|std::sort)\s*\(|\.sort\s*\(/, order: { n: 1, log: 1 }, name: 'Sorting' },
    { re: /\b(?:sum|min|max|any|all|join)\s*\(|\.split\s*\(|\.filter\s*\(|\.map\s*\(|\.reduce\s*\(/, order: ON, name: 'Collection scan or string split' },
    { re: /\b(?:binarySearch|bisect_left|bisect_right|lower_bound|upper_bound)\s*\(/, order: OLOG, name: 'Binary search' },
  ];
  for (let i = 0; i < lines.length; i++) {
    // Java List.contains scans elements, whereas HashSet.contains is average
    // constant time and TreeSet.contains follows its balanced tree height.
    for (const lookup of lines[i].matchAll(/\b(\w+)\s*\.\s*(contains|containsValue|indexOf|lastIndexOf)\s*\(/g)) {
      const kind = collections.get(lookup[1]);
      const listLookup = /^(?:ArrayList|LinkedList|List)$/.test(kind) && lookup[2] !== 'containsValue';
      const hashLookup = /^(?:HashSet|LinkedHashSet)$/.test(kind) && lookup[2] === 'contains';
      const treeLookup = kind === 'TreeSet' && lookup[2] === 'contains';
      const mapValueLookup = /Map$/.test(kind || '') && lookup[2] === 'containsValue';
      if (!listLookup && !hashLookup && !treeLookup && !mapValueLookup) continue;
      let cost = treeLookup ? OLOG : hashLookup ? O1 : ON;
      const enclosing = loops.filter((loop) => loop.line <= i + 1 && i + 1 <= loop.end &&
        (loop.line === i + 1 ? lines[i].indexOf(lookup[0]) > lines[i].indexOf(loop.header) :
          python ? lines[i].length - lines[i].trimStart().length > lines[loop.line - 1].length - lines[loop.line - 1].trimStart().length : true));
      for (const loop of enclosing) cost = product(cost, loop.order || O1);
      time = max(time, cost);
      breakdown.push({ icon: '🔎', text: kind + '.' + lookup[2] + '() on ' + lookup[1] + ': ' + display(cost) +
        (hashLookup ? ' average' : '') + (enclosing.length ? ' including the enclosing loop' : ''), line: i + 1 });
      if (listLookup && enclosing.length && !tips.includes('Use a HashSet for repeated membership checks if ordering and duplicates permit it.')) {
        tips.push('Use a HashSet for repeated membership checks if ordering and duplicates permit it.');
      }
    }
    for (const op of operations) {
      if (!op.re.test(lines[i])) continue;
      let cost = op.order;
      // A built-in operation in a loop is repeated for every iteration.
      const enclosing = loops.filter((loop) => loop.line <= i + 1 && i + 1 <= loop.end &&
        (loop.line === i + 1 ? lines[i].search(op.re) > lines[i].indexOf(loop.header) :
          python ? lines[i].length - lines[i].trimStart().length > lines[loop.line - 1].length - lines[loop.line - 1].trimStart().length : true));
      for (const loop of enclosing) cost = product(cost, loop.order || O1);
      time = max(time, cost);
      breakdown.push({ icon: '⚙️', text: op.name + ': ' + display(cost), line: i + 1 });
      if (/\bsorted\s*\(/.test(lines[i])) space = max(space, ON);
      break;
    }
  }

  // Collection constructors and bulk methods hide iteration inside the JDK.
  // Match across line breaks so new ArrayList<>(Arrays.asList(...)) is visible.
  const copyPattern = /\bnew\s+(ArrayList|LinkedList|HashSet|LinkedHashSet|TreeSet)\s*(?:<[^>]*>)?\s*\(\s*(?:(Arrays\s*\.\s*asList|List\s*\.\s*of)\s*\(|([a-zA-Z_]\w*)\s*\))/g;
  for (const match of cleaned.matchAll(copyPattern)) {
    const sourceName = match[3];
    if (sourceName && !collections.has(sourceName)) continue;
    const line = cleaned.slice(0, match.index).split('\n').length;
    const offset = match.index - cleaned.lastIndexOf('\n', match.index - 1) - 1;
    const cost = product(ON, enclosingLoopCost(loops, lines, line, offset, python));
    time = max(time, cost);
    space = max(space, ON);
    breakdown.push({ icon: '📋', text: match[1] + ' constructor copies ' +
      (sourceName || 'the supplied elements') + ': ' + display(cost) + ' time, O(n) space', line });
  }

  for (const match of cleaned.matchAll(/\b([a-zA-Z_]\w*)\s*\.\s*addAll\s*\(\s*([a-zA-Z_]\w*)\s*\)/g)) {
    const targetKind = collections.get(match[1]);
    if (!targetKind || !collections.has(match[2])) continue;
    const line = cleaned.slice(0, match.index).split('\n').length;
    const offset = match.index - cleaned.lastIndexOf('\n', match.index - 1) - 1;
    const perCall = targetKind === 'TreeSet' ? { n: 1, log: 1 } : ON;
    const cost = product(perCall, enclosingLoopCost(loops, lines, line, offset, python));
    time = max(time, cost);
    space = max(space, ON);
    breakdown.push({ icon: '📥', text: targetKind + '.addAll(' + match[2] + ') visits the source elements: ' +
      display(cost) + ' time' + (targetKind === 'TreeSet' ? '' : ' on average'), line });
  }

  const recursion = recursionIn(lines, python);
  if (recursion) {
    if (recursion.calls > 1 && !recursion.memo) time = { exponential: true };
    else time = max(time, ON);
    space = max(space, ON);
    uncertain = true;
    breakdown.push({ icon: '🌳', text: (recursion.calls > 1 ? 'Branching' : 'Single-call') + ' recursion; stack grows with depth', line: recursion.line });
    if (recursion.calls > 1 && !recursion.memo) tips.push('Check whether memoization avoids repeated recursive calls.');
  }

  const matrix = /\bnew\s+\w+\s*\[\s*[a-zA-Z_]\w*\s*\]\s*\[\s*[a-zA-Z_]\w*\s*\]/;
  const vector = /\bnew\s+\w+\s*\[\s*[a-zA-Z_]\w*\s*\]|\[\s*0\s*\]\s*\*\s*[a-zA-Z_]\w*|\b(?:list|set|dict)\s*\(\s*(?:range|map|filter)/;
  for (let i = 0; i < lines.length; i++) {
    const allocation = matrix.test(lines[i]) ? { n: 2, log: 0 } : vector.test(lines[i]) ? ON : null;
    if (allocation) {
      space = max(space, allocation);
      breakdown.push({ icon: '📦', text: 'Input-sized allocation: ' + display(allocation) + ' auxiliary space', line: i + 1 });
    }
  }
  if (/\b(?:split|readlines)\s*\(|\.split\s*\(/.test(cleaned)) {
    space = max(space, ON);
    breakdown.push({ icon: '📦', text: 'Splitting input allocates a collection proportional to its size' });
  }
  if (loops.some((loop) => loop.order?.n > 0 &&
      /\.(?:append|add|push|put|offer|emplace_back|push_back|insert|set)\s*\(/.test(lines.slice(loop.line, loop.end).join(' ')))) {
    space = max(space, ON);
    uncertain = true;
    breakdown.push({ icon: '🗂️', text: 'Collection may grow during input-sized iteration' });
  }
  if (!breakdown.length) breakdown.push({ icon: '⚡', text: 'No input-sized work or allocation recognized' });
  if (uncertain || unknown) tips.push('Source estimate only: check bounds, called functions, and input sizes.');
  return {
    time: unknown ? 'Unknown' : time.exponential ? 'O(2ⁿ)' : display(time),
    space: display(space), breakdown, tips,
    confidence: unknown || uncertain ? 'low' : 'medium',
  };
}
