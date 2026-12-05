(function () {
  'use strict';

  const PUBLIC_NAV_ITEMS = [
    { href: './index.html', label: 'Home' },
    { href: './vbooks.html', label: 'Books' },
    { href: './library.html', label: 'Card Library' },
    { href: './draw.html', label: 'Card Draw' },
    { href: './spreads.html', label: 'Spreads' },
    { href: './stellarcartography.html', label: 'Space Weather' },
    { href: './natal.html', label: 'Natal Intake' },
    { href: './consultation.html', label: 'Consultation' },
    { href: './musings.html', label: 'Musings' },
    { href: './socials.html', label: 'Socials' },
    { href: './downloads.html', label: 'Downloads' }
  ];

  function normalizeRouteName(pathname) {
    const clean = (pathname || '').split('?')[0].split('#')[0];
    const last = clean.split('/').filter(Boolean).pop() || 'index.html';
    if (!last.includes('.')) {
      return `${last}.html`;
    }
    return last;
  }

  function enforceConsistentNav() {
    const navList = document.getElementById('nav-links');
    if (!navList) return;
    const currentFile = normalizeRouteName(window.location.pathname);

    navList.innerHTML = PUBLIC_NAV_ITEMS.map((item) => {
      const targetFile = item.href.replace(/^\.\//, '');
      const isCurrent = currentFile === targetFile;
      const ariaAttr = isCurrent ? ' aria-current="page"' : '';
      return `<li><a href="${item.href}"${ariaAttr}>${item.label}</a></li>`;
    }).join('');
  }

  enforceConsistentNav();

  const toggle = document.getElementById('nav-toggle');
  const links = document.getElementById('nav-links');
  if (toggle && links) {
    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', expanded ? 'false' : 'true');
      links.classList.toggle('open', !expanded);
    });
  }

  const strip = document.getElementById('planned-modules-strip');
  const cfg = window.StardustSiteConfig;
  if (strip && cfg && Array.isArray(cfg.plannedModules)) {
    strip.innerHTML = cfg.plannedModules
      .map(m => `<span class="planned-pill">${typeof m === 'string' ? m : (m.label || m.name || '')}</span>`)
      .filter(Boolean)
      .join('');
  }

  window.StardustCommon = Object.assign({}, window.StardustCommon || {}, {
    PUBLIC_NAV_ITEMS,
    enforceConsistentNav
  });
})();
