// site.js — page behaviour only (no content lives here):
// mobile menu, active nav link, rise-in animation, portfolio filters + pop-up.

(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  // ---- header: shadow on scroll, mobile menu ------------------------------
  const header = $('.site-header');
  const onScroll = () => header.classList.toggle('scrolled', scrollY > 10);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  $('.menu-toggle').addEventListener('click', () => header.classList.toggle('open'));
  $('.nav-links').addEventListener('click', e => { if (e.target.closest('a')) header.classList.remove('open'); });

  // ---- highlight the nav link of the section on screen --------------------
  const navLinks = $$('.nav-links a[href^="#"]');
  const spy = new IntersectionObserver(entries => {
    for (const en of entries) {
      if (en.isIntersecting) navLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === `#${en.target.id}`));
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  $$('main > section').forEach(s => spy.observe(s));

  // ---- content rises in as it scrolls into view ---------------------------
  const REVEAL = '.profile, .bio, .section-title, .section-intro, .filters, .pub, .card';
  const revealer = new IntersectionObserver(entries => {
    let n = 0;
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      en.target.style.setProperty('--reveal-delay', `${Math.min(n++ * 70, 350)}ms`);
      en.target.classList.add('in');
      revealer.unobserve(en.target);
    }
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.04 });
  $$(REVEAL).forEach(el => { el.classList.add('reveal'); revealer.observe(el); });

  // ---- portfolio: masonry columns + filters -------------------------------
  const grid = $('.grid');
  const cards = $$('.card');
  const filterButtons = $$('.filters button');
  const columnCount = () => (grid.clientWidth >= 720 ? 3 : grid.clientWidth >= 460 ? 2 : 1);
  let columns = 0;

  // deal visible cards into columns in order: 1 2 3 / 4 5 6 / …
  function layout() {
    if (!grid) return;
    columns = columnCount();
    const cols = Array.from({ length: columns }, () => Object.assign(document.createElement('div'), { className: 'grid-col' }));
    cards.filter(c => !c.hidden).forEach((c, i) => cols[i % columns].append(c));
    cards.filter(c => c.hidden).forEach(c => cols[0].append(c));
    grid.replaceChildren(...cols);
    grid.classList.add('masonry');
  }
  const applyFilter = tag => {
    cards.forEach(c => { c.hidden = !(tag === 'all' || (c.dataset.tags || '').split(/\s+/).includes(tag)); });
    filterButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filter === tag)));
    layout();
  };
  filterButtons.forEach(b => b.addEventListener('click', () => applyFilter(b.dataset.filter)));
  if (filterButtons.length) applyFilter(filterButtons[0].dataset.filter); else layout();
  addEventListener('resize', () => { if (grid && columnCount() !== columns) layout(); });

  // ---- portfolio pop-up ---------------------------------------------------
  const dialog = $('#lightbox');
  const body = $('.lb-body', dialog);

  function openCard(card) {
    const img = $(':scope > img', card);
    const title = $(':scope > h3', card);
    const summary = $(':scope > p', card);
    const details = $(':scope > template', card);
    body.replaceChildren();
    if (title) body.append(Object.assign(document.createElement('h3'), { textContent: title.textContent }));
    if (summary) body.append(Object.assign(document.createElement('p'), { className: 'lb-summary', innerHTML: summary.innerHTML }));
    if (img) {
      const big = img.cloneNode();
      if (img.dataset.full) big.src = img.dataset.full;   // larger copy on the published site
      body.append(big);
    }
    if (details) body.append(details.content.cloneNode(true));
    $$('img', body).forEach(i => { i.loading = 'lazy'; });
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  cards.filter(c => c.tagName !== 'A').forEach(card => {
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.addEventListener('click', () => openCard(card));
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCard(card); }
    });
  });
  $('.lb-close', dialog).addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
})();
