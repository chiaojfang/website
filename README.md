# Chiao Fang — personal website

A plain HTML site with no framework. Everything you see is written directly in `index.html`, except the
publication list, which a small script builds from `publications.bib`.

Live at **https://chiaojfang.github.io/website/**. Every push to `main` publishes it via GitHub Pages
(see `.github/workflows/pages.yml`), and that step also rebuilds the publication list.

## What's where
```
index.html            all page content (edit this)
publications.bib      your papers (edit this)
coauthors.txt         co-authors' websites, used to link their names
files/CV.pdf          your CV (replace this)
publications/<paper>/ thumbnail + PDF (+ video) for each paper
portfolio/<project>/  photos for each portfolio item
images/               site-wide images: avatar, logo, favicons, section backgrounds
assets/style.css      the look (colours, fonts, nav bar sizes at the top)
assets/site.js        behaviour: filters, pop-up, scroll animations (no content)
tools/bib2html.mjs    publications.bib + coauthors.txt → publication list in index.html
```

## Making a change go live
Either way takes about a minute to appear on the site.
- **On github.com:** open the file in the repo, edit it (pencil icon) or use *Add file → Upload files*, then commit.
- **On your computer:** edit the files, then commit and push to `main` (e.g. with GitHub Desktop, or
  `git add -A && git commit -m "…" && git push`).

You can follow each publish in the repo's **Actions** tab.

## Everyday tasks

### Update the CV
Replace `files/CV.pdf` with the new file, keeping the same name.

### Add a publication
1. Paste the BibTeX into `publications.bib` (ACM DL → *Export Citation* → BibTeX works as is).
2. Make a folder `publications/<short-name>/` with a 16:9 `thumbnail.jpg` (or a `.mp4` loop) and the PDF.
3. Add the website fields to the entry:
   ```bibtex
     thumbnail = {publications/short-name/thumbnail.jpg},
     pdf       = {publications/short-name/paper.pdf},
     video     = {https://youtu.be/...},
   ```
   Optional: `talk`, `slides`, `poster`, `code`, `project`, `demo`, `award = {Best Paper Award}`,
   `hidden = {true}`. The `doi` becomes the "ACM DL" link.
   The venue line reads "full paper at UIST 2026" (from `series = {UIST '26}`). For other kinds of papers add
   `kind = {poster}` → "poster at UIST 2026", or replace the whole line with `venue = {…}`.
4. Commit and push. Publishing rebuilds the list automatically.

Papers are sorted newest year first; same-year papers keep their order in the .bib file. Numbers like [6] are
assigned automatically, and your name is bolded (set in `MY_NAMES` at the top of `tools/bib2html.mjs`).

To see the new list on your computer before pushing, run
```bash
node tools/bib2html.mjs
```
It rewrites only the part of `index.html` between `<!-- PUBLICATIONS:START -->` and `<!-- PUBLICATIONS:END -->`,
and warns you about missing thumbnail/PDF files or names in `coauthors.txt` that match no author.

### Link a co-author's name to their website
Add a line `Name = https://…` to `coauthors.txt`, with the name written as in `publications.bib`. Linked names look
like normal text in the author list (no bold, no underline).

### Edit the About text, email, links
Edit the `ABOUT` section of `index.html` (marked with a big comment).

### Add a portfolio item
In the `PORTFOLIO` section of `index.html`, copy one `<article class="card">…</article>` block and change it:
- `data-tags="woodwork selected"`: which filter buttons show it. Tags must match the buttons' `data-filter`.
- the `<img>`, `<h3>` title, and `<p>` one-line summary shown on the card.
- `<template>…</template>`: what pops up when the card is clicked (paragraphs, more `<img>`s, `<figure>` with
  `<figcaption>`). Leave it out if there's nothing more to show.
- To make a card link somewhere instead (e.g. YouTube), use `<a class="card" href="…">` like the last card.

Put the photos in `portfolio/<project>/`.

### Backgrounds and the "swipe up" effect
Each section starts with `<div class="photo" style="background-image: url(…)">`. Change the path to change the photo.
The section's `parallax` class keeps the photo still while the page slides over it; remove the class to make it
scroll normally. `--overlay: rgba(0,0,0,.3)` in that style tints the photo darker (or lighter with white).

### Colours, fonts, nav bar
At the top of `assets/style.css`. The whole site uses one font, Roboto (`--font`); links are bold + underlined in
the text colour. The nav bar is set by `--header-h`, `--logo-h` and `--nav-text-bottom`.

## Previewing on your computer
Open `index.html` in a browser, or to see it exactly as it will be served:
```bash
python3 -m http.server 8000
```
and go to http://localhost:8000.

## Later: moving to chiaofang.tw
The domain's DNS is currently managed by Netlify and also holds the iCloud email records for @chiaofang.tw
(MX, SPF, Apple verification, DKIM). When switching, change only the website records (apex A records to GitHub
Pages' IPs, `www` CNAME to `chiaojfang.github.io`) and set the custom domain in the repo's Pages settings; keep the
email records exactly as they are.
