(function () {
  'use strict';

  function buildBodyTable(chartData) {
    const tbody = document.getElementById('sw-bodies-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const entries = Object.values(chartData.bodies || {});
    if (!entries.length) {
      tbody.innerHTML = '<tr><td colspan="4">No heliocentric bodies active or available for this timestamp.</td></tr>';
      return;
    }

    for (const item of entries) {
      const tr = document.createElement('tr');
      const degStr = `${item.degreeInSign}°${String(item.arcminute).padStart(2, '0')}′`;
      const motionText = item.motionLabel || 'Direct (D)';
      tr.innerHTML = `
        <td>${item.body}</td>
        <td>${degStr}</td>
        <td>${item.sign}</td>
        <td>${motionText}</td>
      `;
      tbody.appendChild(tr);
    }
  }

  function buildBodyToggles(state, onToggleBody) {
    const wrap = document.getElementById('sw-body-toggles');
    if (!wrap || !window.StardustChartState) return;
    wrap.innerHTML = '';

    for (const body of window.StardustChartState.DEFAULT_BODIES) {
      const checked = state.visibleBodies ? state.visibleBodies[body.id] !== false : true;
      const label = document.createElement('label');
      label.className = 'sw-toggle-pill';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = checked;
      input.addEventListener('change', () => {
        onToggleBody(body.id, input.checked);
      });
      label.appendChild(input);
      label.appendChild(document.createTextNode(` ${body.name}`));
      wrap.appendChild(label);
    }
  }

  function initSpaceWeatherPage() {
    if (!window.StardustChartState) return;

    const state = window.StardustChartState.loadState();
    const statusBanner = document.getElementById('sw-status-banner');
    const viewLiveBtn = document.getElementById('sw-tab-live');
    const viewArchiveBtn = document.getElementById('sw-tab-archive');
    const viewReportBtn = document.getElementById('sw-tab-report');
    const panelLive = document.getElementById('sw-panel-live');
    const panelArchive = document.getElementById('sw-panel-archive');
    const panelReport = document.getElementById('sw-panel-report');
    const archiveCalEl = document.getElementById('sw-archive-calendar');
    const archiveDetailEl = document.getElementById('sw-archive-detail');
    const reportContainerEl = document.getElementById('sw-report-container');

    let currentTab = 'live';
    let selectedArchiveDate = window.StardustSpaceWeatherArchive
      ? window.StardustSpaceWeatherArchive.toUtcDateKey(new Date())
      : '2026-12-06';
    let archiveYear = 2026;
    let archiveMonth = 11;

    function setTab(tabName) {
      currentTab = tabName;
      if (panelLive) panelLive.hidden = tabName !== 'live';
      if (panelArchive) panelArchive.hidden = tabName !== 'archive';
      if (panelReport) panelReport.hidden = tabName !== 'report';

      if (viewLiveBtn) viewLiveBtn.setAttribute('aria-selected', String(tabName === 'live'));
      if (viewArchiveBtn) viewArchiveBtn.setAttribute('aria-selected', String(tabName === 'archive'));
      if (viewReportBtn) viewReportBtn.setAttribute('aria-selected', String(tabName === 'report'));

      if (tabName === 'archive') {
        renderArchive(selectedArchiveDate);
      } else if (tabName === 'report') {
        renderReportTab(selectedArchiveDate);
      }
    }

    function renderReportTab(dateStr) {
      if (!reportContainerEl || !window.StardustSpaceWeatherReports) return;
      const report = window.StardustSpaceWeatherReports.getReportForDate(dateStr)
        || window.StardustSpaceWeatherReports.loadReports()[0];
      window.StardustSpaceWeatherReports.renderReportView(reportContainerEl, dateStr, report);
    }

    function renderArchive(dateStr) {
      selectedArchiveDate = dateStr;
      if (window.StardustSpaceWeatherArchive && archiveCalEl) {
        window.StardustSpaceWeatherArchive.renderMonthCalendar({
          container: archiveCalEl,
          year: archiveYear,
          monthIndex: archiveMonth,
          selectedDate: selectedArchiveDate,
          onSelectDate: (pickedDate) => {
            selectedArchiveDate = pickedDate;
            renderArchive(pickedDate);
          }
        });
      }

      if (!archiveDetailEl) return;
      const authoredReport = window.StardustSpaceWeatherReports
        ? window.StardustSpaceWeatherReports.getReportForDate(dateStr)
        : null;

      if (authoredReport) {
        archiveDetailEl.innerHTML = `<p><strong>${authoredReport.title}</strong> (${authoredReport.publishedAt}) — ${authoredReport.summary}</p>`;
        return;
      }

      const noonUtc = `${dateStr}T12:00:00Z`;
      const snap = window.StardustChartState.computeChartData(state, noonUtc);
      if (!snap.ok) {
        archiveDetailEl.innerHTML = `<p class="sw-unavailable">Heliocentric archive calculation unavailable for ${noonUtc} (${snap.status}).</p>`;
        return;
      }

      const bodySummary = Object.values(snap.bodies)
        .map((b) => `${b.body}: ${b.degreeInSign}°${String(b.arcminute).padStart(2, '0')}′ ${b.sign}`)
        .join(' · ');

      archiveDetailEl.innerHTML = `
        <p><strong>12:00 UTC Heliocentric Fallback Snapshot</strong> (${noonUtc})</p>
        <p>${bodySummary || 'No active bodies.'}</p>
      `;
    }

    function renderLive() {
      const nowIso = new Date().toISOString();
      state.timestampUtc = nowIso;
      const chartData = window.StardustChartState.computeChartData(state, nowIso);

      if (statusBanner) {
        if (chartData.ok) {
          statusBanner.textContent = `Heliocentric (Sun-Centered) · Active UTC: ${chartData.timestampUtc} · Status: ${chartData.status}`;
          statusBanner.className = 'sw-status-banner is-ok';
        } else {
          statusBanner.textContent = `Heliocentric Live Calculation Unavailable (${chartData.status}) — ${chartData.error || 'Fail-closed gate active.'}`;
          statusBanner.className = 'sw-status-banner is-unavailable';
        }
      }

      const wheelMount = document.getElementById('sw-wheel-mount');
      if (wheelMount) {
        if (window.StardustZodiacWheel && typeof window.StardustZodiacWheel.renderWheel === 'function') {
          window.StardustZodiacWheel.renderWheel(wheelMount, chartData, state);
        } else {
          const rows = Object.values(chartData.bodies || {});
          wheelMount.innerHTML = rows.length
            ? `<svg viewBox="0 0 240 240" width="240" height="240" role="img" aria-label="Heliocentric Zodiac Wheel"><circle cx="120" cy="120" r="105" fill="none" stroke="#e5c562" stroke-width="2"/><text x="120" y="124" text-anchor="middle" fill="#f4efe6" font-size="11">Heliocentric (${rows.length} bodies)</text></svg>`
            : '<p class="sw-unavailable">Heliocentric chart unavailable (fail-closed).</p>';
        }
      }

      buildBodyTable(chartData);
    }

    buildBodyToggles(state, (bodyId, isChecked) => {
      state.visibleBodies[bodyId] = isChecked;
      window.StardustChartState.saveState(state);
      renderLive();
    });

    if (viewLiveBtn) viewLiveBtn.addEventListener('click', () => setTab('live'));
    if (viewArchiveBtn) viewArchiveBtn.addEventListener('click', () => setTab('archive'));
    if (viewReportBtn) viewReportBtn.addEventListener('click', () => setTab('report'));

    const refreshBtn = document.getElementById('sw-refresh-live');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => {
        renderLive();
        if (currentTab === 'archive') renderArchive(selectedArchiveDate);
      });
    }

    renderLive();
    renderReportTab(selectedArchiveDate);
    setTab('live');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSpaceWeatherPage);
  } else {
    initSpaceWeatherPage();
  }
})();
