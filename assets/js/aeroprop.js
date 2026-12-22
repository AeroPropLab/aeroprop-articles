// AeroPropLab Technical Notes — Progressive Enhancement (Search, TOC, Filter, Lightbox)
(function () {
  const baseUrl = (document.body.dataset.baseurl || '').replace(/\/$/, '');
  const PAGE_SIZE = 10;

  // ---------- Mobile Drawer ----------
  const menuOpen = document.getElementById('ap-menu-open');
  const menuClose = document.getElementById('ap-menu-close');
  const drawer = document.getElementById('ap-mobile-drawer');
  const drawerBg = document.getElementById('ap-mobile-backdrop');

  function setDrawer(open) {
    if (!drawer || !drawerBg) return;
    drawer.hidden = !open;
    drawerBg.hidden = !open;
    menuOpen?.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.body.style.overflow = open ? 'hidden' : '';
  }
  menuOpen?.addEventListener('click', () => setDrawer(true));
  menuClose?.addEventListener('click', () => setDrawer(false));
  drawerBg?.addEventListener('click', () => setDrawer(false));

  // ---------- Search Modal ----------
  const searchModal = document.getElementById('ap-search-modal');
  const searchOpen = document.getElementById('ap-search-open');
  const searchClose = document.getElementById('ap-search-close');
  const searchBg = document.getElementById('ap-search-backdrop');
  const searchInput = document.getElementById('ap-search-input');
  const searchResults = document.getElementById('ap-search-results');
  let searchIndex = null;

  async function ensureIndex() {
    if (searchIndex) return searchIndex;
    try {
      const res = await fetch(`${baseUrl}/search.json`);
      if (res.ok) searchIndex = await res.json();
    } catch {}
    return searchIndex || [];
  }

  function renderSearch(query) {
    if (!searchResults) return;
    const q = (query || '').trim().toLowerCase();
    const list = searchIndex || [];
    if (!q) {
      searchResults.innerHTML = '';
      if (!list.length) {
        const empty = document.createElement('div');
        empty.className = 'ap-search-empty';
        empty.textContent = 'Type a keyword to search all published technical notes.';
        searchResults.appendChild(empty);
        return;
      }
      list.slice(0, 6).forEach((item) => searchResults.appendChild(makeSearchRow(item)));
      return;
    }
    const hits = list.filter((it) =>
      `${it.title || ''} ${it.excerpt || ''} ${it.category_label || ''}`.toLowerCase().includes(q),
    );
    searchResults.innerHTML = '';
    if (!hits.length) {
      const empty = document.createElement('div');
      empty.className = 'ap-search-empty';
      empty.textContent = `No notes matched “${query}”.`;
      searchResults.appendChild(empty);
      return;
    }
    hits.slice(0, 12).forEach((item) => searchResults.appendChild(makeSearchRow(item)));
  }

  function makeSearchRow(item) {
    const a = document.createElement('a');
    a.className = 'ap-search-item';
    a.href = item.url || '#';
    const title = document.createElement('div');
    title.className = 'ap-search-item-title';
    title.textContent = item.title || 'Untitled';
    const meta = document.createElement('div');
    meta.className = 'ap-search-item-meta';
    meta.textContent = [item.category_label, item.date, item.read_time ? `~${item.read_time} min read` : ''].filter(Boolean).join(' · ');
    a.append(title, meta);
    return a;
  }

  async function openSearch() {
    if (!searchModal) return;
    searchModal.hidden = false;
    document.body.style.overflow = 'hidden';
    await ensureIndex();
    renderSearch(searchInput?.value || '');
    setTimeout(() => searchInput?.focus(), 20);
  }

  function closeSearch() {
    if (!searchModal) return;
    searchModal.hidden = true;
    document.body.style.overflow = '';
  }

  searchOpen?.addEventListener('click', () => void openSearch());
  searchClose?.addEventListener('click', closeSearch);
  searchBg?.addEventListener('click', closeSearch);
  searchInput?.addEventListener('input', () => renderSearch(searchInput.value));

  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      void openSearch();
    } else if (e.key === '/' && !typing && searchModal?.hidden) {
      e.preventDefault();
      void openSearch();
    } else if (e.key === 'Escape') {
      if (searchModal && !searchModal.hidden) closeSearch();
      if (drawer && !drawer.hidden) setDrawer(false);
      closeLightbox();
    }
  });

  // ---------- Home Category Filter + Inline Search + Pagination ----------
  const cardGrid = document.getElementById('ap-card-grid');
  if (cardGrid) {
    const cards = Array.from(cardGrid.querySelectorAll('.ap-card'));
    const pills = Array.from(document.querySelectorAll('#ap-filter-pills .ap-pill'));
    const homeSearch = document.getElementById('ap-home-search');
    const emptyEl = document.getElementById('ap-empty-filter');
    const loadWrap = document.getElementById('ap-load-more-wrap');
    const loadBtn = document.getElementById('ap-load-more-btn');

    const urlCat = new URLSearchParams(window.location.search).get('category');
    let activeCat = ['all', 'powertrains', 'thermal', 'field'].includes(urlCat) ? urlCat : 'all';
    let shownLimit = PAGE_SIZE;

    function applyFilter() {
      const q = (homeSearch?.value || '').trim().toLowerCase();
      pills.forEach((p) => {
        const hit = p.dataset.filter === activeCat;
        p.classList.toggle('is-active', hit);
        p.setAttribute('aria-selected', hit ? 'true' : 'false');
      });

      const matched = [];
      cards.forEach((c) => {
        const catOk = activeCat === 'all' || c.dataset.category === activeCat;
        const qOk = !q || (c.dataset.search || '').includes(q);
        if (catOk && qOk) matched.push(c);
        else c.hidden = true;
      });
      matched.forEach((c, idx) => { c.hidden = idx >= shownLimit; });
      if (emptyEl) emptyEl.hidden = matched.length > 0;
      if (loadWrap) loadWrap.hidden = matched.length <= shownLimit;
    }

    pills.forEach((p) => {
      p.addEventListener('click', () => {
        activeCat = p.dataset.filter || 'all';
        shownLimit = PAGE_SIZE;
        applyFilter();
      });
    });
    homeSearch?.addEventListener('input', () => {
      shownLimit = PAGE_SIZE;
      applyFilter();
    });
    loadBtn?.addEventListener('click', () => {
      shownLimit += PAGE_SIZE;
      applyFilter();
    });
    applyFilter();
  }

  // ---------- Article Enhancements ----------
  const articleBody = document.getElementById('ap-article-body');
  const lightbox = document.getElementById('ap-lightbox');
  const lightboxImg = document.getElementById('ap-lightbox-img');
  const lightboxCap = document.getElementById('ap-lightbox-caption');
  const lightboxClose = document.getElementById('ap-lightbox-close');

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.hidden = true;
    document.body.style.overflow = '';
  }
  lightboxClose?.addEventListener('click', closeLightbox);
  lightbox?.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });

  if (articleBody) {
    // 1. Hide duplicate leading "*Field Note · ...*" metadata paragraph if present
    const firstKids = Array.from(articleBody.children).slice(0, 3);
    for (const el of firstKids) {
      if (el.tagName === 'P' && el.children.length === 1 && el.children[0].tagName === 'EM') {
        const txt = (el.textContent || '').trim();
        if (/^Field Note\s*·/i.test(txt)) {
          el.classList.add('ap-dup-meta');
        }
      }
    }

    // 2. Wrap images + trailing italic "Figure N:" caption into clean <figure>
    Array.from(articleBody.querySelectorAll('img')).forEach((img) => {
      img.loading = 'lazy';
      img.decoding = 'async';
      const parent = img.parentElement;
      if (parent && parent.tagName === 'P') {
        const figure = document.createElement('figure');
        figure.className = 'ap-figure';
        const emAfter = parent.querySelector('em');
        const nextEl = parent.nextElementSibling;
        let captionText = '';
        if (emAfter && /^Figure\s+\d+/i.test((emAfter.textContent || '').trim())) {
          captionText = (emAfter.textContent || '').trim();
        } else if (nextEl && nextEl.tagName === 'P' && nextEl.children.length === 1 && nextEl.children[0].tagName === 'EM' && /^Figure\s+\d+/i.test((nextEl.textContent || '').trim())) {
          captionText = (nextEl.textContent || '').trim();
          nextEl.remove();
        }
        figure.appendChild(img);
        if (captionText) {
          const cap = document.createElement('figcaption');
          cap.className = 'ap-figcaption';
          cap.textContent = captionText;
          figure.appendChild(cap);
        }
        parent.replaceWith(figure);
      }
      img.addEventListener('click', () => {
        if (!lightbox || !lightboxImg) return;
        lightboxImg.src = img.src;
        lightboxImg.alt = img.alt || '';
        const fig = img.closest('figure');
        if (lightboxCap) lightboxCap.textContent = fig?.querySelector('figcaption')?.textContent || img.alt || '';
        lightbox.hidden = false;
        document.body.style.overflow = 'hidden';
      });
    });

    // 3. Wrap tables in horizontally scrollable container
    Array.from(articleBody.querySelectorAll('table')).forEach((tbl) => {
      if (tbl.parentElement?.classList.contains('ap-table-wrap')) return;
      const wrap = document.createElement('div');
      wrap.className = 'ap-table-wrap';
      tbl.parentNode.insertBefore(wrap, tbl);
      wrap.appendChild(tbl);
    });

    // 4. Clean inline engineering math notation ($K_v$, $R_i$, $T_j$) into crisp <var>
    const walker = document.createTreeWalker(articleBody, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (n.parentElement?.closest('pre, code')) continue;
      if (/\$[A-Za-z]_[A-Za-z0-9]+\$/.test(n.nodeValue || '')) textNodes.push(n);
    }
    textNodes.forEach((n) => {
      const frag = document.createDocumentFragment();
      const parts = (n.nodeValue || '').split(/(\$[A-Za-z]_[A-Za-z0-9]+\$)/g);
      parts.forEach((part) => {
        const m = /^\$([A-Za-z])_([A-Za-z0-9]+)\$$/.exec(part);
        if (m) {
          const v = document.createElement('var');
          v.className = 'ap-math';
          v.innerHTML = `${m[1]}<sub>${m[2]}</sub>`;
          frag.appendChild(v);
        } else {
          frag.appendChild(document.createTextNode(part));
        }
      });
      n.replaceWith(frag);
    });

    // 5. Build right-side & mobile On-This-Page TOC with ScrollSpy
    const headings = Array.from(articleBody.querySelectorAll('h2, h3')).filter((h) => (h.textContent || '').trim());
    const tocWrap = document.getElementById('ap-toc-wrap');
    const tocNav = document.getElementById('ap-toc-nav');
    const mobToc = document.getElementById('ap-mobile-toc');
    const mobTocList = document.getElementById('ap-mobile-toc-list');

    if (headings.length >= 2) {
      const usedIds = new Set();
      const tocLinks = [];
      headings.forEach((h, i) => {
        if (!h.id) {
          let slug = (h.textContent || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || `sec-${i}`;
          if (usedIds.has(slug)) slug = `${slug}-${i}`;
          h.id = slug;
        }
        usedIds.add(h.id);
        const cls = `ap-toc-link${h.tagName === 'H3' ? ' is-h3' : ''}`;
        if (tocNav) {
          const a = document.createElement('a');
          a.className = cls;
          a.href = `#${h.id}`;
          a.textContent = (h.textContent || '').trim();
          tocNav.appendChild(a);
          tocLinks.push({ id: h.id, el: a });
        }
        if (mobTocList) {
          const ma = document.createElement('a');
          ma.className = h.tagName === 'H3' ? 'is-h3' : '';
          ma.href = `#${h.id}`;
          ma.textContent = (h.textContent || '').trim();
          ma.addEventListener('click', () => { if (mobToc) mobToc.open = false; });
          mobTocList.appendChild(ma);
        }
      });
      if (tocWrap) tocWrap.hidden = false;
      if (mobToc) mobToc.hidden = false;

      if (tocLinks.length && 'IntersectionObserver' in window) {
        const obs = new IntersectionObserver((entries) => {
          const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          if (!visible.length) return;
          const activeId = visible[0].target.id;
          tocLinks.forEach((t) => t.el.classList.toggle('is-active', t.id === activeId));
        }, { rootMargin: '-76px 0px -70% 0px', threshold: 0 });
        headings.forEach((h) => obs.observe(h));
      }
    }
  }
})();
