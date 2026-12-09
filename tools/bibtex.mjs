// bibtex.mjs — a small, dependency-free BibTeX reader (used by build.mjs).
// You should not need to edit this file.

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

export class BibError extends Error {
  constructor(message, line) {
    super(line ? `line ${line}: ${message}` : message);
    this.line = line;
  }
}

const lineOf = (src, index) => src.slice(0, index).split('\n').length;

/** Parse a .bib file into [{ type, key, fields: { name: value }, line }]. */
export function parseBibTeX(src) {
  const strings = Object.fromEntries(Object.keys(MONTHS).map(m => [m, m]));
  const entries = [];
  let pos = 0;
  for (;;) {
    const at = src.indexOf('@', pos);
    if (at < 0) break;
    const head = /^@\s*([A-Za-z]+)\s*([{(])/.exec(src.slice(at, at + 80));
    if (!head) { pos = at + 1; continue; }
    const type = head[1].toLowerCase();
    const start = at + head[0].length;
    const end = findClose(src, start, head[2]);
    if (end < 0) throw new BibError(`entry is never closed — check for a missing "}"`, lineOf(src, at));
    const body = src.slice(start, end);
    pos = end + 1;
    if (type === 'comment' || type === 'preamble') continue;
    try {
      if (type === 'string') { Object.assign(strings, lowerKeys(parseFields(body, strings))); continue; }
      const comma = body.indexOf(',');
      const key = (comma < 0 ? body : body.slice(0, comma)).trim();
      const fields = comma < 0 ? {} : parseFields(body.slice(comma + 1), strings);
      entries.push({ type, key, fields, line: lineOf(src, at) });
    } catch (e) {
      throw new BibError(e.message, lineOf(src, at));
    }
  }
  return entries;
}

function lowerKeys(o) { return Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toLowerCase(), v])); }

function findClose(s, i, open) {
  let depth = 0;
  for (; i < s.length; i++) {
    const c = s[i];
    if (c === '{') depth++;
    else if (c === '}') { if (depth === 0 && open === '{') return i; depth--; }
    else if (c === ')' && open === '(' && depth === 0) return i;
  }
  return -1;
}

function matchBrace(s, i) {
  let depth = 0;
  for (; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}' && --depth === 0) return i;
  }
  throw new Error('a "{" is never closed');
}

function matchQuote(s, i) {
  let depth = 0;
  for (i++; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}') depth--;
    else if (s[i] === '"' && depth === 0) return i;
  }
  throw new Error('a quote (") is never closed');
}

function parseFields(text, strings) {
  const out = {};
  const n = text.length;
  let i = 0;
  const skipSpace = () => { while (i < n && /\s/.test(text[i])) i++; };
  for (;;) {
    while (i < n && /[\s,]/.test(text[i])) i++;
    if (i >= n) break;
    const m = /^([A-Za-z0-9_:.+\-]+)\s*=\s*/.exec(text.slice(i));
    if (!m) throw new Error(`can't read the field starting at "${text.slice(i, i + 30).trim()}…" (missing comma or "="?)`);
    const name = m[1].toLowerCase();
    i += m[0].length;
    let value = '';
    for (;;) {
      skipSpace();
      const c = text[i];
      if (c === '{') { const e = matchBrace(text, i); value += text.slice(i + 1, e); i = e + 1; }
      else if (c === '"') { const e = matchQuote(text, i); value += text.slice(i + 1, e); i = e + 1; }
      else {
        const w = /^[^\s,#{}"]+/.exec(text.slice(i));
        if (!w) break;
        i += w[0].length;
        value += /^\d+$/.test(w[0]) ? w[0] : (strings[w[0].toLowerCase()] ?? w[0]);
      }
      skipSpace();
      if (text[i] === '#') { i++; continue; }
      break;
    }
    // collapse whitespace, but keep blank lines as paragraph breaks ("\n\n")
    out[name] = value.split(/\n[ \t]*\n/).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n\n');
  }
  return out;
}

// ---------------------------------------------------------------- LaTeX → Unicode

const ACCENTS = {
  '"': '̈', "'": '́', '`': '̀', '^': '̂', '~': '̃', '=': '̄', '.': '̇',
  u: '̆', v: '̌', H: '̋', c: '̧', r: '̊', k: '̨', d: '̣', b: '̱',
};
const SPECIAL = {
  aa: 'å', AA: 'Å', o: 'ø', O: 'Ø', ss: 'ß', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ',
  l: 'ł', L: 'Ł', i: 'ı', j: 'ȷ', dh: 'ð', DH: 'Ð', th: 'þ', TH: 'Þ',
};
const base = x => (x === '\\i' ? 'i' : x === '\\j' ? 'j' : x);

/** Turn LaTeX-isms ({\"o}, \AA, --, ~, {Braces}) into plain Unicode text. */
export function latexToUnicode(s) {
  if (!s) return '';
  return s
    .replace(/\\\{/g, '').replace(/\\\}/g, '')
    .replace(/\\(["'`^~=.])\s*(?:\{\s*(\\[ij]|[A-Za-z])\s*\}|(\\[ij]|[A-Za-z]))/g, (_, a, b, c) => base(b || c) + ACCENTS[a])
    .replace(/\\([uvHcrkdb])(?:\s*\{\s*(\\[ij]|[A-Za-z])\s*\}|\s+([A-Za-z]))/g, (_, a, b, c) => base(b || c) + ACCENTS[a])
    .replace(/\\(aa|AA|ss|ae|AE|oe|OE|dh|DH|th|TH|o|O|l|L|i|j)(?![A-Za-z])(?:\{\}|\s)?/g, (_, k) => SPECIAL[k])
    .replace(/\\(?:emph|textit|textbf|textsc|textrm|texttt|mbox|text)\s*/g, '')
    .replace(/\\([&%$#_])/g, '$1')
    .replace(/---/g, '—').replace(/--/g, '–')
    .replace(/``/g, '“').replace(/''/g, '”')
    .replace(/~/g, ' ')
    .replace(/[{}]/g, '')
    .replace(//g, '{').replace(//g, '}')
    .normalize('NFC');
}

// ---------------------------------------------------------------- Authors

/** "Fang, Chiao and Cheng, Lung-Pan" → ["Chiao Fang", "Lung-Pan Cheng"] */
export function splitAuthors(s) {
  if (!s) return [];
  const parts = [];
  let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (depth === 0 && /\s/.test(c)) {
      const m = /^\s+and\s+/i.exec(s.slice(i));
      if (m) { parts.push(s.slice(start, i)); i += m[0].length - 1; start = i + 1; }
    }
  }
  parts.push(s.slice(start));
  return parts.map(p => p.trim()).filter(Boolean).map(name => {
    if (name.toLowerCase() === 'others') return 'et al.';
    const pieces = splitTopLevelCommas(name);
    if (pieces.length === 2) name = `${pieces[1]} ${pieces[0]}`;              // Last, First
    else if (pieces.length === 3) name = `${pieces[2]} ${pieces[0]}, ${pieces[1]}`; // Last, Jr, First
    return latexToUnicode(name).replace(/\s+/g, ' ').trim();
  });
}

function splitTopLevelCommas(s) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}') depth--;
    else if (s[i] === ',' && depth === 0) { out.push(s.slice(start, i).trim()); start = i + 1; }
  }
  out.push(s.slice(start).trim());
  return out;
}

/** Loose comparison key for names: ignores accents, hyphens, case and spacing. */
export const nameKey = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z]/g, '').toLowerCase();

export function monthNumber(m) {
  if (!m) return 0;
  const n = parseInt(m, 10);
  if (!Number.isNaN(n)) return n;
  return MONTHS[String(m).slice(0, 3).toLowerCase()] || 0;
}
