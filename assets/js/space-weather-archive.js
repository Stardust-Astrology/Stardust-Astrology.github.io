(function () {
  'use strict';

  const STORAGE_KEY = 'stardust_space_weather_reports_v1';

  const AUTHORED_REPORTS = [
    {
      id: 'rpt-2026-12-06-heliocentric',
      date: '2026-12-06',
      title: 'Heliocentric Transit Snapshot — December 6, 2026',
      summary: 'Sun-centered heliocentric longitudes across the 9-body heliocentric bridge.',
      body: 'Published authored snapshot for 2026-12-06. Authored notes remain preserved independently of live calculation availability.',
      publishedAt: '2026-12-06T12:00:00Z'
    }
  ];

  function loadReports() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return AUTHORED_REPORTS.slice();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : AUTHORED_REPORTS.slice();
    } catch (_err) {
      return AUTHORED_REPORTS.slice();
    }
  }

  function renderReportView(container, dateStr, report) {
    if (!container) return;
    if (!report) {
      container.innerHTML = `
        <article class="sw-report-card">
          <header>
            <span class="sw-badge">No Authored Snapshot</span>
            <h3>No Published Authored Report for ${dateStr}</h3>
            <p class="sw-meta">Selected UTC Date: ${dateStr}</p>
          </header>
          <p class="sw-unavailable">No published authored report exists for ${dateStr}. Existing authored snapshots on other dates remain unchanged.</p>
        </article>
      `;
      return;
    }

    container.innerHTML = `
      <article class="sw-report-card">
        <header>
          <span class="sw-badge">Authored Snapshot (Preserved)</span>
          <h3>${report.title}</h3>
          <p class="sw-meta">Report Date: ${report.date} · Selected Date: ${dateStr} · Recorded: ${report.publishedAt}</p>
        </header>
        <p>${report.summary}</p>
        <p>${report.body}</p>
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
