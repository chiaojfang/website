# Chiao Fang — personal website

A plain HTML site with no framework. Everything you see is written directly in `index.html`, except the
publication list and the portfolio cards, which a small script builds from `publications.bib` and `portfolio.bib`.

Live at **https://www.chiaofang.tw/**. Every push to `main` publishes it via GitHub Pages
(see `.github/workflows/pages.yml`), and that step also rebuilds the publication list and portfolio cards.

## What's where
```
index.html            all page content (edit this)
publications.bib      your papers (edit this)
portfolio.bib         your portfolio items (edit this)
coauthors.txt         co-authors' websites, used to link their names
files/CV.pdf          your CV (replace this)
publications/<paper>/ thumbnail + PDF (+ video) for each paper
portfolio/<project>/  featured.jpg + photos (+ optional details.md) for each portfolio item
images/               site-wide images: avatar, logo, favicons, section backgrounds
assets/style.css      the look (colours, fonts, nav bar sizes at the top)
assets/site.js        behaviour: filters, pop-up, scroll animations (no content)
tools/build.mjs       builds the publication list and portfolio cards into index.html
tools/optimize-images.mjs  makes web-sized image copies when publishing (no need to run it yourself)
```

## Making a change go live
Either way takes about a minute to appear on the site.
- **On github.com:** open the file in the repo, edit it (pencil icon) or use *Add file → Upload files*, then commit.
- **On your computer:** edit the files, then commit and push to `main` (e.g. with GitHub Desktop, or
  `git add -A && git commit -m "…" && git push`).

You can follow each publish in the repo's **Actions** tab. If one ever fails, start a fresh one there with
**Run workflow** (on "Publish site"); don't use *Re-run*, which can't recover a failed deploy.

**Photos:** upload full-size originals. When publishing, `tools/optimize-images.mjs` makes web-sized copies
(about 800px for cards and thumbnails, 1800px for pop-up photos) and the published page uses those, so the site
stays fast. The repo keeps your originals, and previewing on your computer shows the originals.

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
   Optional: `talk`, `slides`, `poster`, `code`, `project`, `demo`, `hidden = {true}`, and
   `award = {Best Demo at UIST 2022}` for a chip after the venue line (several awards: separate with `;`). The `doi` becomes the "ACM DL" link.
   The venue line reads "full paper at UIST 2026" (from `series = {UIST '26}`). For other kinds of papers add
   `kind = {poster}` → "poster at UIST 2026", or replace the whole line with `venue = {…}`.
4. Commit and push. Publishing rebuilds the list automatically.

Papers are sorted newest year first; same-year papers keep their order in the .bib file. Numbers like [6] are
assigned automatically, and your name is bolded (set in `MY_NAMES` at the top of `tools/build.mjs`).

To see the result on your computer before pushing, run
```bash
node tools/build.mjs
```
It rewrites only the generated parts of `index.html` (between the `…:START` / `…:END` comments) and warns you
about missing files, names in `coauthors.txt` that match no author, or portfolio folders without an entry.

### Link a co-author's name to their website
Add a line `Name = https://…` to `coauthors.txt`, with the name written as in `publications.bib`. Linked names look
like normal text in the author list (no bold, no underline).

### Edit the About text, email, links
Edit the `ABOUT` section of `index.html` (marked with a big comment).

### Add a portfolio item
1. Make a folder `portfolio/<key>/` with `featured.jpg` (the card photo) and any other photos.
2. Add an entry to `portfolio.bib` (items appear in the file's order):
   ```bibtex
   @project{<key>,
     title   = {wooden steamer},
     summary = {traditional Taiwanese Hakka-style wooden steamer with joinery},
     tags    = {woodwork, selected},
     details = {First paragraph of the pop-up.

                Second paragraph.},
   }
   ```
   - `tags` decide which filter buttons show it (`selected`, `lighting`, `design`, `woodwork`, `other`).
   - The pop-up shows `details`, then every photo in the folder except `featured.*`, by file name.
     `photos = {b.jpg, a.jpg}` picks and orders them.
   - `link = {https://…}` makes the card open a link instead (like the YouTube cards).
   - `hidden = {true}` keeps the entry but hides it.
3. Commit and push.

**Fancier pop-ups:** add `portfolio/<key>/details.md`. It replaces `details`/`photos` and lets you mix text and
photos in any order:
```markdown
![](mold.jpg)

The fluorescent acrylic gives the tulip a glow when light shines through.

![The first prototype to test the form.](prototype.jpg)
```
A photo line with text in the `[ ]` gets that text as a caption. Also supported: `# headings`, `- lists`,
`**bold**`, `*italic*`, `[links](https://…)`, `.mp4` videos, and raw HTML such as a YouTube `<iframe>`.

The filter buttons themselves are plain HTML in the `PORTFOLIO` section of `index.html`.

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
