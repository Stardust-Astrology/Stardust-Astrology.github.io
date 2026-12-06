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

  function renderHeliocentricWheelFallback(mount, chartData) {
    const rows = Object.values(chartData.bodies || {});
    if (!rows.length) {
      mount.innerHTML = '<p class="sw-unavailable">Heliocentric chart unavailable (fail-closed).</p>';
      return;
    }

    const cx = 140;
    const cy = 140;
    const rOuter = 116;
    const rInner = 84;
    const rPlot = 64;

    let svg = `<svg viewBox="0 0 280 280" width="280" height="280" role="img" aria-label="Heliocentric Zodiac Wheel">`;
    svg += `<circle cx="${cx}" cy="${cy}" r="${rOuter}" fill="#0b0e17" stroke="#e5c562" stroke-width="2"/>`;
    svg += `<circle cx="${cx}" cy="${cy}" r="${rInner}" fill="none" stroke="rgba(229, 197, 98, 0.45)" stroke-width="1"/>`;

    for (let i = 0; i < 12; i++) {
      const rad = ((i * 30 - 180) * Math.PI) / 180;
      const x1 = cx + rInner * Math.cos(rad);
      const y1 = cy + rInner * Math.sin(rad);
      const x2 = cx + rOuter * Math.cos(rad);
      const y2 = cy + rOuter * Math.sin(rad);
      svg += `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="rgba(244, 239, 230, 0.25)" stroke-width="1"/>`;
    }

    rows.forEach((item, idx) => {
      const lon = Number(item.longitudeDeg);
      if (!Number.isFinite(lon)) return;
      const rad = ((lon - 180) * Math.PI) / 180;
      const ringRadius = rPlot - ((idx % 2) * 12);
      const px = cx + ringRadius * Math.cos(rad);
      const py = cy + ringRadius * Math.sin(rad);
      const label = item.body || `Body ${idx + 1}`;
      svg += `<circle cx="${px.toFixed(2)}" cy="${py.toFixed(2)}" r="4.5" fill="#e5c562"><title>${label}: ${lon.toFixed(2)}°</title></circle>`;
      svg += `<text x="${(px + 6).toFixed(2)}" y="${(py + 3).toFixed(2)}" fill="#f4efe6" font-size="9">${label.slice(0, 3)}</text>`;
    });

    svg += `<text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="#e5c562" font-size="10">SUN (HELIO)</text>`;
    svg += `</svg>`;
    mount.innerHTML = svg;
  }

  function normalizeYearMonth(year, monthIndex) {
    let y = Number(year);
    let m = Number(monthIndex);
    if (!Number.isFinite(y)) y = 2026;
    if (!Number.isFinite(m)) m = 11;

    while (m < 0) {
      m += 12;
      y -= 1;
    }
    while (m > 11) {
      m -= 12;
      y += 1;
    }

    if (y < 2025) return { year: 2025, monthIndex: 0 };
    if (y > 2028) return { year: 2028, monthIndex: 11 };
    return { year: y, monthIndex: m };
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
    let selectedArchiveDate = '2026-12-06';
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
        renderArchive(selectedArchiveDate, archiveYear, archiveMonth);
      } else if (tabName === 'report') {
        renderReportTab(selectedArchiveDate);
      }
    }

    function renderReportTab(dateStr) {
      if (!reportContainerEl || !window.StardustSpaceWeatherReports) return;
      const report = window.StardustSpaceWeatherReports.getReportForDate(dateStr);
      window.StardustSpaceWeatherReports.renderReportView(reportContainerEl, dateStr, report);
    }

    function renderArchive(dateStr, targetYear = archiveYear, targetMonth = archiveMonth) {
      const normalizedYm = normalizeYearMonth(targetYear, targetMonth);
      archiveYear = normalizedYm.year;
      archiveMonth = normalizedYm.monthIndex;

      const parsedMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
      const rawDay = parsedMatch ? Number(parsedMatch[3]) : 1;
      const maxDay = new Date(Date.UTC(archiveYear, archiveMonth + 1, 0)).getUTCDate();
      const safeDay = Math.min(Math.max(rawDay || 1, 1), maxDay);
      const normalizedDate = `${archiveYear}-${String(archiveMonth + 1).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
      selectedArchiveDate = normalizedDate;

      if (window.StardustSpaceWeatherArchive && archiveCalEl) {
        window.StardustSpaceWeatherArchive.renderMonthCalendar({
          container: archiveCalEl,
          year: archiveYear,
          monthIndex: archiveMonth,
          selectedDate: selectedArchiveDate,
          onSelectDate: (pickedDate) => {
            const pMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(pickedDate || '');
            const nextYm = pMatch
              ? normalizeYearMonth(Number(pMatch[1]), Number(pMatch[2]) - 1)
              : { year: archiveYear, monthIndex: archiveMonth };
            renderArchive(pickedDate, nextYm.year, nextYm.monthIndex);
          },
          onChangeMonth: (nextYear, nextMonthIndex) => {
            const nextYm = normalizeYearMonth(nextYear, nextMonthIndex);
            const targetMaxDay = new Date(Date.UTC(nextYm.year, nextYm.monthIndex + 1, 0)).getUTCDate();
            const targetDay = Math.min(safeDay, targetMaxDay);
            const nextDate = `${nextYm.year}-${String(nextYm.monthIndex + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
            renderArchive(nextDate, nextYm.year, nextYm.monthIndex);
          }
        });
      }

      if (!archiveDetailEl) return;
      const authoredReport = window.StardustSpaceWeatherReports
        ? window.StardustSpaceWeatherReports.getReportForDate(normalizedDate)
        : null;

      if (authoredReport) {
        archiveDetailEl.innerHTML = `<p><strong>${authoredReport.title}</strong> (${authoredReport.publishedAt}) — ${authoredReport.summary}</p>`;
        return;
      }

      const noonUtc = `${normalizedDate}T12:00:00Z`;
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
        renderHeliocentricWheelFallback(wheelMount, chartData);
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
        if (currentTab === 'archive') renderArchive(selectedArchiveDate, archiveYear, archiveMonth);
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
