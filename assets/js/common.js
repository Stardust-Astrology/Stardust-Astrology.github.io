(function () {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getConfig() {
    return window.STARDUST_SITE_CONFIG || {
      brand: {
        name: 'Stardust Tarot',
        edition: 'Sovereign Luminary Edition',
        umbrella: 'Stardust Astrology'
      },
      site: {
        productionUrl: 'https://stardustastrology.net/',
        qrDestinationUrl: 'https://stardustastrology.net/downloads',
        basePath: './'
      },
      nav: [],
      socials: [],
      plannedModules: []
    };
  }

  async function loadStardustData() {
    if (window.STARDUST_DATA && Array.isArray(window.STARDUST_DATA.cards)) {
      return window.STARDUST_DATA;
    }
    try {
      const [cardsRes, spreadsRes] = await Promise.all([
        fetch('./assets/data/cards.json'),
        fetch('./assets/data/spreads.json')
      ]);
      const cardsJson = await cardsRes.json();
      const spreadsJson = await spreadsRes.json();
      return {
        cards: cardsJson.cards || [],
        spreads: spreadsJson.spreads || []
      };
    } catch (e) {
      console.error('Failed to load Stardust data:', e);
      return { cards: [], spreads: [] };
    }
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

  function dealSpread(cards, count, allowReversals) {
    const shuffled = shuffleCrypto(cards);
    return shuffled.slice(0, count).map(card => ({
      card,
      reversed: allowReversals ? randomBoolCrypto() : false
    }));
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
          '<span class="planned-pill" title="' + esc(m.description) + '">' +
          esc(m.title) + ' <small>(' + esc(m.status) + ')</small></span>'
        ).join(' ');
    });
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
    if (card.suit === 'Major') {
      const romans = [
        '0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X',
        'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'
      ];
      return romans[card.number] || String(card.number);
    }
    return card.title.split(' of ')[0];
  }

  function syncNavLinks(menu) {
    const cfg = getConfig();
    const items = Array.isArray(cfg.nav) ? cfg.nav : [];
    if (!menu || !items.length) return;
    const seg = ((typeof window !== 'undefined' && window.location && window.location.pathname) || '')
      .split('/')
      .pop()
      .toLowerCase();
    menu.innerHTML = items.map(function (item) {
      const matches = Array.isArray(item.match) ? item.match : [];
      const isCurrent = matches.indexOf(seg) !== -1;
      return '<li><a href="' + esc(item.href) + '"' + (isCurrent ? ' aria-current="page"' : '') + '>' + esc(item.label) + '</a></li>';
    }).join('');
  }

  function initNav() {
    const btn = document.getElementById('nav-toggle');
    const menu = document.getElementById('nav-links');
    if (menu) {
      syncNavLinks(menu);
    }
    if (btn && menu) {
      btn.addEventListener('click', function () {
        const open = menu.classList.toggle('open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }
    renderPlannedModules();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNav);
  } else {
    initNav();
  }

  window.StardustCommon = {
    esc: esc,
    getConfig: getConfig,
    loadStardustData: loadStardustData,
    shuffleCrypto: shuffleCrypto,
    randomBoolCrypto: randomBoolCrypto,
    dealSpread: dealSpread,
    highlightMatches: highlightMatches,
    formatNumberDisplay: formatNumberDisplay
  };
})();
