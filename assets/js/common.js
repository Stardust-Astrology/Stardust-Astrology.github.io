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
    return window.STARDUST_CONFIG || {
      brand: {
        orgName: 'Stardust Astrology',
        deckTitle: 'Stardust Tarot',
        deckSubtitle: 'Sovereign Luminary Edition',
        tagline: 'Complete 78-Card Digital Companion'
      },
      site: {
        stagingUrl: 'https://gcw1977.github.io/Stardust-Companion/',
        productionUrl: null,
        basePath: './'
      },
      socials: [],
      plannedModules: []
    };
  }

  async function loadStardustData() {
    if (window.STARDUST_DATA && Array.isArray(window.STARDUST_DATA.cards)) {
      return window.STARDUST_DATA;
    }
    try {
      const [cRes, sRes] = await Promise.all([
        fetch('./assets/data/cards.json'),
        fetch('./assets/data/spreads.json')
      ]);
      const cJson = await cRes.json();
      const sJson = await sRes.json();
      return { cards: cJson.cards || [], spreads: sJson.spreads || [] };
    } catch (e) {
      console.error('Failed to load Stardust data:', e);
      return { cards: [], spreads: [] };
    }
  }

  function sortJournalEntries(entries) {
    return (entries || []).slice().sort(function (a, b) {
      const da = String(a && (a.publishedAt || a.date) || '');
      const db = String(b && (b.publishedAt || b.date) || '');
      return db.localeCompare(da);
    });
  }

  async function loadJournalData() {
    if (window.STARDUST_JOURNAL && Array.isArray(window.STARDUST_JOURNAL.entries)) {
      return {
        title: window.STARDUST_JOURNAL.title || 'Written In The Stars',
        subtitle: window.STARDUST_JOURNAL.subtitle || 'Musings from Stardust Astrology',
        entries: sortJournalEntries(window.STARDUST_JOURNAL.entries)
      };
    }
    try {
      const res = await fetch('./assets/data/journal.json');
      const json = await res.json();
      return {
        title: json.title || 'Written In The Stars',
        subtitle: json.subtitle || 'Musings from Stardust Astrology',
        entries: sortJournalEntries(json.entries || [])
      };
    } catch (e) {
      console.error('Failed to load journal data:', e);
      return {
        title: 'Written In The Stars',
        subtitle: 'Musings from Stardust Astrology',
        entries: []
      };
    }
  }

  function shuffleCrypto(arr) {
    const copy = arr.slice();
    const buf = new Uint32Array(copy.length);
    if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(buf);
    } else if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.getRandomValues) {
      globalThis.crypto.getRandomValues(buf);
    } else {
      for (let i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 0xffffffff);
    }
    for (let i = copy.length - 1; i > 0; i--) {
      const j = buf[i] % (i + 1);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function randomBoolCrypto() {
    const buf = new Uint32Array(1);
    if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(buf);
      return (buf[0] & 1) === 1;
    } else if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.getRandomValues) {
      globalThis.crypto.getRandomValues(buf);
      return (buf[0] & 1) === 1;
    }
    return Math.random() < 0.5;
  }

  function dealSpread(cards, spread, allowReversals) {
    if (!Array.isArray(cards) || !spread || !Array.isArray(spread.positions)) return [];
    const deck = shuffleCrypto(cards);
    return spread.positions.map(function (pos, idx) {
      return {
        pos: pos,
        card: deck[idx] || null,
        reversed: allowReversals ? randomBoolCrypto() : false,
        revealed: false
      };
    });
  }

  function suitBadgeClass(suit) {
    const s = String(suit || '').toLowerCase();
    if (s === 'wands') return 'badge badge-wands';
    if (s === 'cups') return 'badge badge-cups';
    if (s === 'swords') return 'badge badge-swords';
    if (s === 'pentacles') return 'badge badge-pentacles';
    return 'badge';
  }

  function renderPlannedModules() {
    const el = document.getElementById('planned-modules-strip');
    if (!el) return;
    const cfg = getConfig();
    const mods = Array.isArray(cfg.plannedModules) ? cfg.plannedModules : [];
    if (!mods.length) return;
    el.innerHTML =
      '<span class="planned-label">Stardust Astrology Roadmap:</span> ' +
      mods.map(function (m) {
        return '<span class="planned-pill" aria-disabled="true" title="' + esc(m.summary) + '">' +
          esc(m.title) + ' <em>(' + esc(m.status) + ')</em></span>';
      }).join(' ');
  }

  function initNav() {
    const btn = document.getElementById('nav-toggle');
    const menu = document.getElementById('nav-links');
    if (btn && menu) {
      btn.addEventListener('click', function () {
        const open = menu.classList.toggle('open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }
    renderPlannedModules();
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', initNav);
  }

  const api = {
    esc: esc,
    getConfig: getConfig,
    loadStardustData: loadStardustData,
    loadJournalData: loadJournalData,
    sortJournalEntries: sortJournalEntries,
    shuffleCrypto: shuffleCrypto,
    randomBoolCrypto: randomBoolCrypto,
    dealSpread: dealSpread,
    suitBadgeClass: suitBadgeClass
  };

  if (typeof window !== 'undefined') {
    window.StardustCommon = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();
