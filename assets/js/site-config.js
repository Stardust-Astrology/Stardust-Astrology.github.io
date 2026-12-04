(function () {
  'use strict';

  window.STARDUST_SITE_CONFIG = {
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
    nav: [
      { label: 'Home', href: './index.html', match: ['index.html', ''] },
      { label: 'Books', href: './vbooks.html', match: ['vbooks.html', 'vbooks', 'companion.html', 'companion', 'stardustea.html', 'stardustea', 'voxlumina.html', 'voxlumina', 'workbook.html', 'workbook'] },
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
        url: null
      },
      {
        id: 'tiktok',
        name: 'TikTok',
        statusText: 'TikTok — coming soon',
        url: null
      }
    ],
    plannedModules: [
      {
        id: 'natal-chart',
        title: 'Natal Chart',
        status: 'Planned Standalone Module',
        description: 'Interactive birth chart and planetary placement explorer under the Stardust Astrology umbrella.'
      },
      {
        id: 'celestial-calendar',
        title: 'Celestial Calendar',
        status: 'Planned Module',
        description: 'Lunar phases, eclipses, and seasonal astrological transits mapped alongside reflective spreads.'
      },
      {
        id: 'library-future-decks',
        title: 'Library & Future Decks',
        status: 'Planned Module',
        description: 'Multi-deck archive and study library for future Stardust Astrology editions.'
      }
    ]
  };
})();
