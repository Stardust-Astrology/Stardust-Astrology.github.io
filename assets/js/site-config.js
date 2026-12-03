(function () {
  'use strict';

  window.STARDUST_CONFIG = {
    brand: {
      orgName: 'Stardust Astrology',
      deckTitle: 'Stardust Tarot',
      deckSubtitle: 'Sovereign Luminary Edition',
      tagline: 'Complete 78-Card Digital Companion'
    },
    site: {
      stagingUrl: 'https://gcw1977.github.io/Stardust-Companion/',
      productionUrl: 'https://stardustastrology.net/',
      basePath: './'
    },
    nav: [
      { label: 'Home', href: './index.html', match: ['index.html', ''] },
      { label: 'Books', href: './book.html', match: ['book.html', 'book', 'companion.html', 'companion', 'stardustea.html', 'stardustea', 'voxlumina.html', 'voxlumina', 'workbook.html', 'workbook'] },
      { label: 'Card Library', href: './library.html', match: ['library.html', 'library'] },
      { label: 'Card Draw', href: './draw.html', match: ['draw.html', 'draw'] },
      { label: 'Spreads', href: './spreads.html', match: ['spreads.html', 'spreads'] },
      { label: 'Musings', href: './musings.html', match: ['musings.html', 'musings'] },
      { label: 'Socials', href: './socials.html', match: ['socials.html', 'socials'] },
      { label: 'Downloads', href: './downloads.html', match: ['downloads.html', 'downloads'] }
    ],
    socials: [
      {
        id: 'instagram',
        name: 'Instagram',
        statusText: 'Instagram — coming soon',
        description: 'Visual deck notes, celestial highlights, and announcements will be shared here once launched.',
        url: null,
        handle: null
      },
      {
        id: 'tiktok',
        name: 'TikTok',
        statusText: 'TikTok — coming soon',
        description: 'Short-form reflections and card studies will be shared here once launched.',
        url: null,
        handle: null
      }
    ],
    plannedModules: [
      {
        id: 'natal-chart',
        title: 'Natal Chart',
        status: 'Planned Standalone Module',
        summary: 'Upcoming standalone Stardust Astrology natal chart module.',
        url: null
      },
      {
        id: 'celestial-calendar',
        title: 'Celestial Calendar',
        status: 'Planned Module',
        summary: 'Upcoming lunar phases, transits, and seasonal correspondence calendar.',
        url: null
      },
      {
        id: 'library-future-decks',
        title: 'Library & Future Decks',
        status: 'Planned Expansion',
        summary: 'Future Stardust Astrology deck editions and expanded archive.',
        url: null
      }
    ]
  };
})();
