#!/usr/bin/env node
// bib2html.mjs — turns publications.bib into the publication list inside index.html.
//
//   Run from the website folder:   node tools/bib2html.mjs
//
// It rewrites only what is between <!-- PUBLICATIONS:START --> and
// <!-- PUBLICATIONS:END --> in index.html. Everything else is left alone.
// Author names listed in coauthors.txt become links to their websites.
// No packages to install; any Node.js 18+ works.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseBibTeX, latexToUnicode, splitAuthors, nameKey, monthNumber } from './bibtex.mjs';

// ── settings ────────────────────────────────────────────────────────────────
const MY_NAMES = ['Chiao Fang'];   // shown in bold in author lists
const DEFAULT_KIND = 'full paper'; // venue line reads "full paper at UIST 2026"; per paper: kind = {poster}

// Link buttons under each paper, in this order: [bib field, label, icon]
const LINKS = [
  ['talk', 'Talk', 'fa-solid fa-person-chalkboard'],
  ['pdf', 'Paper', 'fa-regular fa-file-pdf'],
  ['video', 'Video', 'fa-regular fa-circle-play'],
  ['slides', 'Slides', 'fa-regular fa-file-powerpoint'],
  ['poster', 'Poster', 'fa-regular fa-image'],
  ['code', 'Code', 'fa-brands fa-github'],
  ['project', 'Project', 'fa-solid fa-globe'],
  ['demo', 'Demo', 'fa-solid fa-wand-magic-sparkles'],
];
// ────────────────────────────────────────────────────────────────────────────

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BIB_FILE = 'publications.bib';
const HTML_FILE = 'index.html';
const COAUTHORS_FILE = 'coauthors.txt';
const START = '<!-- PUBLICATIONS:START -->';
const END = '<!-- PUBLICATIONS:END -->';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const opensNewTab = url => /^https?:\/\//.test(url) || /\.(pdf|mp4|mov|webm)$/i.test(url);
const href = url => `href="${esc(url)}"${opensNewTab(url) ? ' target="_blank" rel="noopener"' : ''}`;
const isLocal = url => url && !/^[a-z]+:/i.test(url) && !url.startsWith('#') && !url.startsWith('//');

const warnings = [];
const me = new Set(MY_NAMES.map(nameKey));

// coauthors.txt: "Name = URL" per line, # starts a comment line
function readCoauthors() {
  const map = new Map();
  const path = join(ROOT, COAUTHORS_FILE);
  if (!existsSync(path)) return map;
  readFileSync(path, 'utf8').split('\n').forEach((raw, i) => {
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
      warnings.push(`${e.key}: ${field} file "${f[field]}" does not exist (yet)`);
    }
  }
  if (!f.author) warnings.push(`${e.key}: no author field`);
  if (!f.year) warnings.push(`${e.key}: no year field (it will be listed last)`);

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
  const award = f.award ? ` <span class="award"><i class="fa-solid fa-award"></i> ${esc(latexToUnicode(f.award))}</span>` : '';

  return [
    `<article class="pub" id="${esc(e.key)}">`,
    primary ? `  <a class="pub-thumb-link" ${href(primary)} tabindex="-1">${thumb}</a>` : `  ${thumb}`,
    `  <div class="pub-body">`,
    `    <h3 class="pub-title">[${number}] ${esc(title)}</h3>`,
    `    <div class="pub-authors">${authorsHTML(f)}.</div>`,
    `    <div class="pub-venue"><span title="${esc(longVenue)}">${esc(venueOf(f))}</span>${award}</div>`,
    `    <div class="pub-links">`,
    ...links.map(l => `      ${l}`),
    `    </div>`,
    `  </div>`,
    `</article>`,
  ].join('\n');
}

// ── main ────────────────────────────────────────────────────────────────────

let entries;
try {
  entries = parseBibTeX(readFileSync(join(ROOT, BIB_FILE), 'utf8'));
} catch (err) {
  console.error(`✗ ${BIB_FILE}: ${err.message}\n  index.html was not changed.`);
  process.exit(1);
}

entries = entries
  .filter(e => !/^(true|yes|1)$/i.test(e.fields.hidden || ''))
  .map((e, order) => ({ ...e, order }))
  .sort((a, b) =>
    (parseInt(b.fields.year, 10) || 0) - (parseInt(a.fields.year, 10) || 0) ||
    monthNumber(b.fields.month) - monthNumber(a.fields.month) ||
    a.order - b.order);   // same year: keep the order of the .bib file

const html = readFileSync(join(ROOT, HTML_FILE), 'utf8');
const startAt = html.indexOf(START);
const endAt = html.indexOf(END);
if (startAt < 0 || endAt < startAt) {
  console.error(`✗ ${HTML_FILE} must contain ${START} and ${END} (in that order).`);
  process.exit(1);
}
const indent = html.slice(html.lastIndexOf('\n', startAt) + 1, startAt).match(/^\s*/)[0];
const list = entries.map((e, i) => pubHTML(e, entries.length - i)).join('\n\n');
const block = `${START}\n${list.replace(/^(?=.)/gm, indent)}\n${indent}${END}`;
const out = html.slice(0, startAt) + block + html.slice(endAt + END.length);

for (const p of coauthors.values()) {
  if (!p.used) warnings.push(`${COAUTHORS_FILE}: "${p.name}" doesn't match any author in ${BIB_FILE} (check the spelling)`);
}

if (out === html) console.log(`✓ ${HTML_FILE} already up to date (${entries.length} publications).`);
else { writeFileSync(join(ROOT, HTML_FILE), out); console.log(`✓ Wrote ${entries.length} publications into ${HTML_FILE}.`); }
for (const w of warnings) console.warn(`  ⚠ ${w}`);
