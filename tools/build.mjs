#!/usr/bin/env node
// build.mjs — builds the generated parts of index.html:
//   • the publication list  from publications.bib   (+ coauthors.txt: author names become links)
//   • the portfolio cards    from portfolio.bib      (+ portfolio/<item>/details.md: richer pop-ups)
//
//   Run from the website folder:   node tools/build.mjs
//
// It rewrites only what is between the <!-- …:START --> / <!-- …:END --> comments in index.html.
// GitHub Pages runs it on every push, so pushing edited files is enough; run it yourself to preview.
// No packages to install; any Node.js 18+ works.

import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseBibTeX, latexToUnicode, splitAuthors, nameKey, monthNumber } from './bibtex.mjs';
import { renderMarkdown } from './markdown.mjs';

// ── settings ────────────────────────────────────────────────────────────────
const MY_NAMES = ['Chiao Fang'];   // shown in bold in author lists
const DEFAULT_KIND = 'full paper'; // venue line reads "full paper at UIST 2026"; per paper: kind = {poster}

// Link buttons under each paper, in this order: [bib field, label, Font Awesome icon]
const LINKS = [
  ['pdf', 'Paper', 'fa-regular fa-file-pdf'],
  ['video', 'Video', 'fa-regular fa-circle-play'],
  ['talk', 'Talk', 'fa-solid fa-tv'],
  ['slides', 'Slides', 'fa-regular fa-file-powerpoint'],
  ['poster', 'Poster', 'fa-regular fa-image'],
  ['code', 'Code', 'fa-brands fa-github'],
  ['project', 'Project', 'fa-solid fa-globe'],
  ['demo', 'Demo', 'fa-solid fa-wand-magic-sparkles'],
];
// ────────────────────────────────────────────────────────────────────────────

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HTML_FILE = 'index.html';
const PUBS_FILE = 'publications.bib';
const COAUTHORS_FILE = 'coauthors.txt';
const PORTFOLIO_FILE = 'portfolio.bib';
const PORTFOLIO_DIR = 'portfolio';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const opensNewTab = url => /^https?:\/\//.test(url) || /\.(pdf|mp4|mov|webm)$/i.test(url);
const href = url => `href="${esc(url)}"${opensNewTab(url) ? ' target="_blank" rel="noopener"' : ''}`;
const isLocal = url => url && !/^[a-z]+:/i.test(url) && !url.startsWith('#') && !url.startsWith('//');
const isHidden = e => /^(true|yes|1)$/i.test(e.fields.hidden || '');
const read = file => readFileSync(join(ROOT, file), 'utf8');

const warnings = [];

function readBib(file) {
  try { return parseBibTeX(read(file)); }
  catch (err) { console.error(`✗ ${file}: ${err.message}\n  index.html was not changed.`); process.exit(1); }
}

// ═════════════════════════════════════════════════════════════ publications

const me = new Set(MY_NAMES.map(nameKey));

// coauthors.txt: "Name = URL" per line, # starts a comment line
function readCoauthors() {
  const map = new Map();
  if (!existsSync(join(ROOT, COAUTHORS_FILE))) return map;
  read(COAUTHORS_FILE).split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const eq = line.indexOf('=');
    const name = eq < 0 ? '' : line.slice(0, eq).trim();
    const url = eq < 0 ? '' : line.slice(eq + 1).trim();
    if (!name || !/^https?:\/\//.test(url)) {
      warnings.push(`${COAUTHORS_FILE} line ${i + 1}: expected "Name = https://…", got "${line}"`);
      return;
    }
    map.set(nameKey(name), { name, url, used: false });
  });
  return map;
}
const coauthors = readCoauthors();

function venueOf(f) {
  if (f.venue) return latexToUnicode(f.venue);   // venue = {...} replaces the whole line
  // ACM exports have series = {UIST '25}; show that as "UIST 2025"
  const series = latexToUnicode(f.series || '').replace(/\s*['’](\d{2})$/, (_, yy) => ` 20${yy}`);
  const where = series || [latexToUnicode(f.booktitle || f.journal || f.publisher || ''), f.year].filter(Boolean).join(', ');
  const kind = latexToUnicode(f.kind ?? DEFAULT_KIND);
  return kind ? `${kind} at ${where}` : where;
}

function authorHTML(name) {
  const key = nameKey(name);
  if (me.has(key)) return `<strong>${esc(name)}</strong>`;
  const person = coauthors.get(key);
  if (!person) return esc(name);
  person.used = true;
  return `<a ${href(person.url)}>${esc(name)}</a>`;
}

function authorsHTML(f) {
  const names = splitAuthors(f.author).map(authorHTML);
  if (names.length <= 2) return names.join(' and ');
  return `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`;
}

function thumbHTML(src, alt) {
  if (!src) return '<div class="pub-thumb placeholder"></div>';
  if (/\.(mp4|webm|mov)$/i.test(src)) {
    return `<video class="pub-thumb" src="${esc(src)}" autoplay muted loop playsinline></video>`;
  }
  return `<img class="pub-thumb" src="${esc(src)}" alt="${esc(alt)}" loading="lazy">`;
}

function pubHTML(e, number) {
  const f = e.fields;
  const title = latexToUnicode(f.title || '(untitled)');

  for (const field of ['thumbnail', ...LINKS.map(l => l[0])]) {
    if (isLocal(f[field]) && !existsSync(join(ROOT, f[field]))) {
      warnings.push(`${PUBS_FILE} ${e.key}: ${field} file "${f[field]}" does not exist (yet)`);
    }
  }
  if (!f.author) warnings.push(`${PUBS_FILE} ${e.key}: no author field`);
  if (!f.year) warnings.push(`${PUBS_FILE} ${e.key}: no year field (it will be listed last)`);

  const links = LINKS.filter(([k]) => f[k]).map(([k, label, icon]) => `<a ${href(f[k])}><i class="${icon}"></i>${label}</a>`);
  if (f.doi) {
    const acm = f.doi.startsWith('10.1145/');
    links.push(`<a ${href(`https://doi.org/${f.doi}`)}><i class="ai ${acm ? 'ai-acmdl' : 'ai-doi'}"></i>${acm ? 'ACM DL' : 'DOI'}</a>`);
  } else if (f.url) {
    links.push(`<a ${href(f.url)}><i class="fa-solid fa-link"></i>Link</a>`);
  }

  const primary = f.pdf || f.project || (f.doi ? `https://doi.org/${f.doi}` : f.url);
  const thumb = thumbHTML(f.thumbnail, title);
  const longVenue = latexToUnicode(f.booktitle || f.journal || '');
  // award = {Best Demo at UIST 2022}  → a chip after the venue; several awards: separate with ;
  // (one award sits on the venue line; several start on a new line below it)
  const awards = (f.award || '').split(';').map(a => latexToUnicode(a).trim()).filter(Boolean);
  const award = awards.map(a => `<span class="award"><i class="fa-solid fa-award"></i>${esc(a)}</span>`).join('');
  const venueClass = awards.length > 1 ? 'pub-venue many-awards' : 'pub-venue';

  return [
    `<article class="pub" id="${esc(e.key)}">`,
    primary ? `  <a class="pub-thumb-link" ${href(primary)} tabindex="-1">${thumb}</a>` : `  ${thumb}`,
    `  <div class="pub-body">`,
    `    <h3 class="pub-title">[${number}] ${esc(title)}</h3>`,
    `    <div class="pub-authors">${authorsHTML(f)}.</div>`,
    `    <div class="${venueClass}"><span title="${esc(longVenue)}">${esc(venueOf(f))}</span>${award}</div>`,
    `    <div class="pub-links">`,
    ...links.map(l => `      ${l}`),
    `    </div>`,
    `  </div>`,
    `</article>`,
  ].join('\n');
}

function buildPublications() {
  const entries = readBib(PUBS_FILE)
    .filter(e => !isHidden(e))
    .map((e, order) => ({ ...e, order }))
    .sort((a, b) =>
      (parseInt(b.fields.year, 10) || 0) - (parseInt(a.fields.year, 10) || 0) ||
      monthNumber(b.fields.month) - monthNumber(a.fields.month) ||
      a.order - b.order);   // same year: keep the order of the .bib file
  const html = entries.map((e, i) => pubHTML(e, entries.length - i)).join('\n\n');
  for (const p of coauthors.values()) {
    if (!p.used) warnings.push(`${COAUTHORS_FILE}: "${p.name}" doesn't match any author in ${PUBS_FILE} (check the spelling)`);
  }
  return { html, count: entries.length };
}

// ═════════════════════════════════════════════════════════════ portfolio

const IMAGE = /\.(jpe?g|png|gif|webp|avif)$/i;
const VIDEO = /\.(mp4|webm|mov)$/i;
const url = path => esc(encodeURI(path));   // file names may contain spaces

function mediaHTML(path) {
  return VIDEO.test(path)
    ? `<video src="${url(path)}" controls playsinline></video>`
    : `<img src="${url(path)}" alt="" loading="lazy">`;
}

function projectHTML(e) {
  const f = e.fields;
  const dir = `${PORTFOLIO_DIR}/${e.key}`;
  const files = existsSync(join(ROOT, dir)) ? readdirSync(join(ROOT, dir)) : [];
  const where = `${PORTFOLIO_FILE} ${e.key}`;

  const featuredFile = files.find(n => /^featured\./i.test(n) && IMAGE.test(n));
  const cardImage = f.image || (featuredFile && `${dir}/${featuredFile}`);
  if (!cardImage) warnings.push(`${where}: no card photo — add ${dir}/featured.jpg (or an image = {…} field)`);
  else if (isLocal(cardImage) && !existsSync(join(ROOT, cardImage))) warnings.push(`${where}: image "${cardImage}" does not exist`);

  const tags = (f.tags || '').split(/[\s,]+/).filter(Boolean).map(t => t.toLowerCase());
  if (!tags.length) warnings.push(`${where}: no tags, so it only shows under "all"`);

  // pop-up content: details.md if present, otherwise details text + photos
  const popup = [];
  const mdFile = `${dir}/details.md`;
  if (f.link) {
    if (f.details || f.photos || files.includes('details.md')) warnings.push(`${where}: has a link, so its pop-up content is not used`);
  } else if (files.includes('details.md')) {
    if (f.details || f.photos) warnings.push(`${where}: ${mdFile} is used for the pop-up; its details/photos fields are ignored`);
    const resolve = u => (/^([a-z]+:|\/|#)/i.test(u) ? u : `${dir}/${u}`);
    popup.push(...renderMarkdown(read(mdFile), { resolve }).split('\n'));
  } else {
    if (f.details) popup.push(...f.details.split('\n\n').map(p => `<p>${esc(latexToUnicode(p))}</p>`));
    let photos;
    if (f.photos) {
      photos = f.photos.split(',').map(s => s.trim()).filter(Boolean);
      for (const p of photos) if (!files.includes(p)) warnings.push(`${where}: photo "${p}" is not in ${dir}/`);
    } else {
      photos = files.filter(n => (IMAGE.test(n) || VIDEO.test(n)) && n !== featuredFile)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    }
    popup.push(...photos.map(p => mediaHTML(`${dir}/${p}`)));
  }

  const tag = f.link ? 'a' : 'article';
  return [
    `<${tag} class="card" data-tags="${esc(tags.join(' '))}"${f.link ? ` ${href(f.link)}` : ''}>`,
    cardImage && `  <img src="${url(cardImage)}" alt="" loading="lazy">`,
    `  <h3>${esc(latexToUnicode(f.title || e.key))}</h3>`,
    f.summary && `  <p>${esc(latexToUnicode(f.summary))}</p>`,
    ...(popup.length ? ['  <template>', ...popup.map(l => `    ${l}`), '  </template>'] : []),
    `</${tag}>`,
  ].filter(Boolean).join('\n');
}

function buildPortfolio() {
  const all = readBib(PORTFOLIO_FILE);
  const entries = all.filter(e => !isHidden(e));
  // folders without an entry are probably new items someone forgot to add
  const keys = new Set(all.map(e => e.key));
  if (existsSync(join(ROOT, PORTFOLIO_DIR))) {
    for (const d of readdirSync(join(ROOT, PORTFOLIO_DIR))) {
      if (statSync(join(ROOT, PORTFOLIO_DIR, d)).isDirectory() && !keys.has(d)) {
        warnings.push(`${PORTFOLIO_DIR}/${d}/ has no entry in ${PORTFOLIO_FILE}, so it is not shown`);
      }
    }
  }
  return { html: entries.map(projectHTML).join('\n\n'), count: entries.length };
}

// ═════════════════════════════════════════════════════════════ write index.html

function replaceBetween(html, name, content) {
  const START = `<!-- ${name}:START -->`;
  const END = `<!-- ${name}:END -->`;
  const startAt = html.indexOf(START);
  const endAt = html.indexOf(END);
  if (startAt < 0 || endAt < startAt) {
    console.error(`✗ ${HTML_FILE} must contain ${START} and ${END} (in that order). Nothing was changed.`);
    process.exit(1);
  }
  const indent = html.slice(html.lastIndexOf('\n', startAt) + 1, startAt).match(/^\s*/)[0];
  const block = `${START}\n${content.replace(/^(?=.)/gm, indent)}\n${indent}${END}`;
  return html.slice(0, startAt) + block + html.slice(endAt + END.length);
}

const pubs = buildPublications();
const portfolio = buildPortfolio();
const before = read(HTML_FILE);
let after = replaceBetween(before, 'PUBLICATIONS', pubs.html);
after = replaceBetween(after, 'PORTFOLIO', portfolio.html);

const summary = `${pubs.count} publications, ${portfolio.count} portfolio items`;
if (after === before) console.log(`✓ ${HTML_FILE} already up to date (${summary}).`);
else { writeFileSync(join(ROOT, HTML_FILE), after); console.log(`✓ Wrote ${summary} into ${HTML_FILE}.`); }
for (const w of warnings) console.warn(`  ⚠ ${w}`);
