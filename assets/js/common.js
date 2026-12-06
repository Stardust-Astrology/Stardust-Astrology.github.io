(function () {
  'use strict';

  const PUBLIC_NAV_ITEMS = [
    { href: './index.html', label: 'Home' },
    { href: './vbooks.html', label: 'Books' },
    { href: './library.html', label: 'Card Library' },
    { href: './draw.html', label: 'Card Draw' },
    { href: './spreads.html', label: 'Spreads' },
    { href: './stellarcartography.html', label: 'Space Weather' },
    { href: './musings.html', label: 'Musings' },
    { href: './socials.html', label: 'Socials' },
    { href: './downloads.html', label: 'Downloads' }
  ];

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getConfig() {
    const fallback = {
      brand: {
        name: 'Stardust Tarot',
        edition: 'Sovereign Luminary Edition',
        umbrella: 'Stardust Astrology'
      },
      site: {
        basePath: './'
      },
      nav: PUBLIC_NAV_ITEMS,
      socials: [],
      plannedModules: []
    };
    return window.STARDUST_SITE_CONFIG || window.StardustSiteConfig || fallback;
  }

  async function loadStardustData() {
    const bundled = window.STARDUST_DATA || window.StardustDataBundle;
    if (bundled && Array.isArray(bundled.cards) && bundled.cards.length && Array.isArray(bundled.spreads) && bundled.spreads.length) {
      return {
        cards: bundled.cards,
        spreads: bundled.spreads
      };
    }
    try {
      const [cardsRes, spreadsRes] = await Promise.all([
        fetch('./assets/data/cards.json'),
        fetch('./assets/data/spreads.json')
      ]);
      const cardsJson = await cardsRes.json();
      const spreadsJson = await spreadsRes.json();
      return {
        cards: Array.isArray(cardsJson) ? cardsJson : (cardsJson.cards || []),
        spreads: Array.isArray(spreadsJson) ? spreadsJson : (spreadsJson.spreads || [])
      };
    } catch (e) {
      console.error('Failed to load Stardust data:', e);
      return {
        cards: (bundled && bundled.cards) || [],
        spreads: (bundled && bundled.spreads) || []
      };
    }
  }

  function randomIntCrypto(max) {
    if (!max || max <= 1) return 0;
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] % max;
  }

  function shuffleCrypto(arr) {
    const copy = arr.slice();
    const buf = new Uint32Array(copy.length);
    crypto.getRandomValues(buf);
    for (let i = copy.length - 1; i > 0; i--) {
      const j = buf[i] % (i + 1);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function randomBoolCrypto() {
    const buf = new Uint8Array(1);
    crypto.getRandomValues(buf);
    return (buf[0] & 1) === 1;
  }

  function dealSpread(cards, spreadOrCount, allowReversals) {
    const shuffled = shuffleCrypto(cards);
    if (spreadOrCount && typeof spreadOrCount === 'object' && Array.isArray(spreadOrCount.positions)) {
      return spreadOrCount.positions.map((pos, idx) => ({
        pos,
        card: shuffled[idx % shuffled.length],
        reversed: allowReversals ? randomBoolCrypto() : false,
        revealed: false
      }));
    }
    const count = Number(spreadOrCount) || 1;
    return shuffled.slice(0, count).map(card => ({
      card,
      reversed: allowReversals ? randomBoolCrypto() : false
    }));
  }

  function highlightMatches(text, query) {
    const safe = esc(text);
    if (!query || !query.trim()) return safe;
    const tokens = Array.from(new Set(query.trim().split(/\s+/).filter(Boolean)))
      .map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!tokens.length) return safe;
    const re = new RegExp('(' + tokens.join('|') + ')', 'gi');
    return safe.replace(re, '<mark>$1</mark>');
  }

  function formatNumberDisplay(card) {
    if (!card) return '';
    if (card.suit === 'Major') {
      const romans = [
        '0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X',
        'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'
      ];
      return romans[card.number] || String(card.number);
    }
    return String(card.title || '').split(' of ')[0];
  }

  function normalizeRouteName(pathname) {
    const clean = (pathname || '').split('?')[0].split('#')[0];
    const last = clean.split('/').filter(Boolean).pop() || 'index.html';
    if (!last.includes('.')) {
      return `${last}.html`;
    }
    return last.toLowerCase();
  }

  function enforceConsistentNav() {
    const navList = document.getElementById('nav-links');
    if (!navList) return;
    const currentFile = normalizeRouteName(window.location.pathname);

    navList.innerHTML = PUBLIC_NAV_ITEMS.map((item) => {
      const targetFile = item.href.replace(/^\.\//, '').toLowerCase();
      const isCurrent = currentFile === targetFile;
      const ariaAttr = isCurrent ? ' aria-current="page"' : '';
      return `<li><a href="${item.href}"${ariaAttr}>${item.label}</a></li>`;
    }).join('');
  }

  function renderPlannedModules() {
    const cfg = getConfig();
    const modules = cfg.plannedModules || [];
    const containers = document.querySelectorAll('#planned-modules-strip');
    containers.forEach(el => {
      if (!modules.length) return;
      el.innerHTML =
        '<span class="planned-label">Planned Modules:</span> ' +
        modules.map(m =>
          typeof m === 'string'
            ? `<span class="planned-pill">${esc(m)}</span>`
            : `<span class="planned-pill" title="${esc(m.description || '')}">${esc(m.title || m.label || '')}${m.status ? ` <small>(${esc(m.status)})</small>` : ''}</span>`
        ).join(' ');
    });
  }

  function initShell() {
    enforceConsistentNav();
    renderPlannedModules();

    const toggle = document.getElementById('nav-toggle');
    const links = document.getElementById('nav-links');
    if (toggle && links) {
      toggle.addEventListener('click', () => {
        const expanded = toggle.getAttribute('aria-expanded') === 'true';
        toggle.setAttribute('aria-expanded', expanded ? 'false' : 'true');
        links.classList.toggle('open', !expanded);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initShell);
  } else {
    initShell();
  }

  window.StardustCommon = Object.assign({}, window.StardustCommon || {}, {
    PUBLIC_NAV_ITEMS,
    enforceConsistentNav,
    esc,
    getConfig,
    loadStardustData,
    randomIntCrypto,
    shuffleCrypto,
    randomBoolCrypto,
    dealSpread,
    highlightMatches,
    formatNumberDisplay
  });
})();
