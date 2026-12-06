(function () {
  'use strict';

  const STORAGE_KEY = 'stardust_space_weather_reports_v1';

  const SAMPLE_REPORTS = [
    {
      id: 'rpt-2026-12-06-heliocentric',
      date: '2026-12-06',
      title: 'Heliocentric Transit Snapshot — December 6, 2026',
      summary: 'Sun-centered heliocentric longitudes across the inner/outer planets and Pluto.',
      body: 'Published heliocentric reference snapshot for 2026-12-06. Authored notes remain preserved even if live calculations are unavailable.',
      publishedAt: '2026-12-06T12:00:00Z'
    }
  ];

  function loadReports() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return SAMPLE_REPORTS.slice();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : SAMPLE_REPORTS.slice();
    } catch (_err) {
      return SAMPLE_REPORTS.slice();
    }
  }

  function renderReportView(container, dateStr, report) {
    if (!container) return;
    const title = (report && report.title) || `Authored Report • ${dateStr}`;
    const summary = (report && report.summary) || 'Published snapshot record.';
    const body = (report && report.body) || 'Authored report content is preserved independently of live calculation availability.';
    const publishedAt = (report && report.publishedAt) || `${dateStr}T12:00:00Z`;

    container.innerHTML = `
      <article class="sw-report-card">
        <header>
          <span class="sw-badge">Authored Snapshot (Preserved)</span>
          <h3>${title}</h3>
          <p class="sw-meta">Date: ${dateStr} · Recorded: ${publishedAt}</p>
        </header>
        <p>${summary}</p>
        <p>${body}</p>
      </article>
    `;
  }

  window.StardustSpaceWeatherReports = {
    STORAGE_KEY,
    loadReports,
    getReportForDate(dateStr) {
      return loadReports().find((r) => r.date === dateStr) || null;
    },
    renderReportView
  };
})();
