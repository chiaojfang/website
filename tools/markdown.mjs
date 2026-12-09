// markdown.mjs — a small Markdown renderer for portfolio pop-ups (portfolio/<item>/details.md).
//
// Supported:
//   blank line             new paragraph
//   # Heading / ## …       headings
//   - item  /  1. item     lists
//   **bold**  *italic*  `code`  [link text](https://…)
//   ![caption](photo.jpg)  on its own line: a photo (or .mp4 video), with the caption under it
//                          (leave the caption empty for none). Paths are relative to the item's folder.
//   <html>                 a block starting with "<" is copied as is (e.g. a YouTube <iframe>)

const IMG_LINE = /^\s*!\[([^\]]*)\]\(\s*([^)]+?)\s*\)\s*$/;
const escAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export function renderMarkdown(src, { resolve = u => u } = {}) {
  const blocks = [];
  let cur = [];
  for (const line of src.replace(/\r\n?/g, '\n').split('\n')) {
    if (line.trim() === '') { if (cur.length) { blocks.push(cur); cur = []; } }
    else cur.push(line);
  }
  if (cur.length) blocks.push(cur);
  return blocks.map(lines => block(lines, resolve)).join('\n');
}

function block(lines, resolve) {
  if (/^\s*</.test(lines[0])) return lines.join('\n');                     // raw HTML
  const h = /^(#{1,3})\s+(.+)$/.exec(lines[0]);
  if (h && lines.length === 1) {
    const level = h[1].length + 3;                                          // the pop-up title is <h3>
    return `<h${level}>${inline(h[2], resolve)}</h${level}>`;
  }
  if (lines.every(l => IMG_LINE.test(l))) return lines.map(l => media(l, resolve)).join('\n');
  if (lines.every(l => /^\s*[-*+]\s+/.test(l))) {
    return `<ul>${lines.map(l => `<li>${inline(l.replace(/^\s*[-*+]\s+/, ''), resolve)}</li>`).join('')}</ul>`;
  }
  if (lines.every(l => /^\s*\d+[.)]\s+/.test(l))) {
    return `<ol>${lines.map(l => `<li>${inline(l.replace(/^\s*\d+[.)]\s+/, ''), resolve)}</li>`).join('')}</ol>`;
  }
  const text = lines.join('\n').replace(/ {2,}\n/g, '<br>').replace(/\n/g, ' ');  // two trailing spaces = line break
  return `<p>${inline(text, resolve)}</p>`;
}

function media(line, resolve) {
  const [, caption, path] = IMG_LINE.exec(line);
  const src = escAttr(encodeURI(resolve(path)));
  const el = /\.(mp4|webm|mov)$/i.test(path)
    ? `<video src="${src}" controls playsinline></video>`
    : `<img src="${src}" alt="${escAttr(caption)}" loading="lazy">`;
  return caption ? `<figure>${el}<figcaption>${inline(caption, resolve)}</figcaption></figure>` : el;
}

function inline(s, resolve) {
  const code = [];
  return s
    .replace(/`([^`]+)`/g, (_, c) => `\u0000${code.push(c.replace(/</g, '&lt;')) - 1}\u0000`)
    .replace(/!\[([^\]]*)\]\(\s*([^)]+?)\s*\)/g, (_, alt, u) => `<img src="${escAttr(encodeURI(resolve(u)))}" alt="${escAttr(alt)}" loading="lazy">`)
    .replace(/\[([^\]]+)\]\(\s*([^)]+?)\s*\)/g, (_, t, u) =>
      `<a href="${escAttr(u)}"${/^https?:/.test(u) ? ' target="_blank" rel="noopener"' : ''}>${t}</a>`)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?!\s)([^*]+?)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${code[i]}</code>`);
}
