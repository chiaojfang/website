#!/usr/bin/env node
// optimize-images.mjs — makes web-sized copies of the images used by index.html and points
// the page at them. Runs only in the publish workflow (.github/workflows/pages.yml), on the
// copy of the site that gets published: the repo keeps your full-size originals, and local
// previews keep using them.
//
// Needs the "sharp" package, which the workflow installs. Copies are written next to the
// originals as  <name>.w<width>.jpg  (or .webp when the image has transparency).

import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Longest side used for each kind of image (about 2× its largest size on screen)
const WIDTH = {
  card: 800,         // portfolio card photo
  popup: 1800,       // photos in a portfolio pop-up (and the card photo shown there)
  thumb: 800,        // paper thumbnail
  avatar: 500,
  logo: 480,
  background: 1920,  // section background photos
};
const JPEG = { quality: 80, mozjpeg: true };
const WEBP = { quality: 82, alphaQuality: 90 };

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HTML_FILE = join(ROOT, 'index.html');
const IMAGE = /\.(jpe?g|png|webp|gif|avif)$/i;

const done = new Map();   // "src|width" -> new src
let before = 0, after = 0, count = 0;

async function webCopy(src, width) {
  if (!IMAGE.test(src) || /^[a-z]+:|^\/\//i.test(src) || /\.w\d+\.\w+$/.test(src)) return src;
  const key = `${src}|${width}`;
  if (done.has(key)) return done.get(key);
  const file = join(ROOT, decodeURI(src));
  if (!existsSync(file)) { console.warn(`  ⚠ missing: ${src}`); done.set(key, src); return src; }

  const image = sharp(file, { failOn: 'none' }).rotate();            // apply camera orientation
  const opaque = (await image.clone().stats()).isOpaque;
  const ext = opaque ? 'jpg' : 'webp';
  const outSrc = `${src.slice(0, -extname(src).length)}.w${width}.${ext}`;
  const outFile = join(ROOT, decodeURI(outSrc));
  const resized = image.resize({ width, height: width, fit: 'inside', withoutEnlargement: true });
  await (opaque ? resized.flatten({ background: '#fff' }).jpeg(JPEG) : resized.webp(WEBP)).toFile(outFile);

  const a = statSync(file).size, b = statSync(outFile).size;
  const result = b < a ? outSrc : src;    // never publish a copy that came out bigger
  before += a; after += Math.min(a, b); count++;
  done.set(key, result);
  return result;
}

// replace every match of re (whose group `g` is the image path) using an async function
async function replaceAsync(str, re, fn) {
  const parts = [];
  let last = 0;
  for (const m of str.matchAll(re)) {
    parts.push(str.slice(last, m.index), await fn(...m));
    last = m.index + m[0].length;
  }
  return parts.join('') + str.slice(last);
}

let html = readFileSync(HTML_FILE, 'utf8');

// 1. photos inside portfolio pop-ups (<template> … </template>)
html = await replaceAsync(html, /<template>[\s\S]*?<\/template>/g, tpl =>
  replaceAsync(tpl, /(<img[^>]*?\ssrc=")([^"]+)(")/g, async (_, a, src, b) => a + await webCopy(src, WIDTH.popup) + b));

// 2. portfolio card photos: small copy on the card, large copy for the pop-up (data-full)
html = await replaceAsync(html, /(<(?:article|a) class="card"[^>]*>\s*<img )src="([^"]+)"/g, async (_, pre, src) =>
  `${pre}src="${await webCopy(src, WIDTH.card)}" data-full="${await webCopy(src, WIDTH.popup)}"`);

// 3. paper thumbnails, avatar, logo
html = await replaceAsync(html, /(<img class="pub-thumb" src=")([^"]+)(")/g, async (_, a, src, b) => a + await webCopy(src, WIDTH.thumb) + b);
html = await replaceAsync(html, /(<img class="avatar" src=")([^"]+)(")/g, async (_, a, src, b) => a + await webCopy(src, WIDTH.avatar) + b);
html = await replaceAsync(html, /(<a class="brand"[^>]*><img src=")([^"]+)(")/g, async (_, a, src, b) => a + await webCopy(src, WIDTH.logo) + b);

// 4. section background photos: style="background-image: url(…)"
html = await replaceAsync(html, /(background-image:\s*url\(\s*["']?)([^"')]+)(["']?\s*\))/g, async (_, a, src, b) => a + await webCopy(src, WIDTH.background) + b);

writeFileSync(HTML_FILE, html);
const mb = n => (n / 1048576).toFixed(1);
console.log(`✓ Web-sized ${count} images: ${mb(before)} MB → ${mb(after)} MB`);
