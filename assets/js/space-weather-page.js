(function () {
  'use strict';

  const SIGN_NAMES = [
    'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
    'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'
  ];

  function buildBodyRows(chartData) {
    const entries = Object.entries(chartData.bodies || {});
    return entries.map(([id, item]) => {
      const sign = item.sign || SIGN_NAMES[Math.floor((Number(item.longitudeDeg) % 360 + 360) % 360 / 30)];
      const degInSign = Number.isFinite(Number(item.degreeInSign))
        ? Number(item.degreeInSign)
        : Math.floor((((Number(item.longitudeDeg) % 360) + 360) % 360) % 30);
      const arcminute = Number.isFinite(Number(item.arcminute))
        ? Number(item.arcminute)
        : Math.floor(((((Number(item.longitudeDeg) % 360) + 360) % 360) % 1) * 60);
      return {
        id,
        body: item.body || item.name || id,
        name: item.name || item.body || id,
        symbol: item.symbol || item.glyph || '✦',
        longitudeDeg: Number(item.longitudeDeg),
        degreeInSign: degInSign,
        arcminute: arcminute,
        sign,
        motionLabel: item.motionLabel || (item.retrograde ? 'Retrograde (R)' : 'Direct (D)'),
        retrograde: Boolean(item.retrograde)
      };
    });
  }

  function buildBodyTable(tbody, chartData) {
    if (!tbody) return;
    tbody.innerHTML = '';
    const rows = buildBodyRows(chartData);
    for (const item of rows) {
      const tr = document.createElement('tr');
      const degStr = `${item.degreeInSign}°${String(item.arcminute).padStart(2, '0')}′`;
      const motionText = item.motionLabel || 'Direct (D)';
      tr.innerHTML = `
        <td>${item.name || item.body}</td>
        <td>${degStr}</td>
        <td>${item.sign}</td>
        <td>${motionText}</td>
      `;
      tbody.appendChild(tr);
    }
  }

  function toWheelChartData(chartData) {
    const rows = buildBodyRows(chartData);
    const bodies = rows.map((item) => ({
      bodyId: item.id,
      name: item.name || item.body,
      glyph: item.symbol || '✦',
      longitude: Number(item.longitudeDeg),
      degree: Number.isFinite(Number(item.degreeInSign)) ? Number(item.degreeInSign) : 0,
      retrograde: Boolean(item.retrograde),
      formattedPosition: `${item.degreeInSign}°${String(item.arcminute ?? 0).padStart(2, '0')}′ ${item.sign}`
    }));

    return {
      ...chartData,
      transit: { bodies },
      aspects: { transit: Array.isArray(chartData.aspects) ? chartData.aspects : [] }
    };
  }

  function renderHeliocentricWheelFallback(mount, chartData) {
    const rows = buildBodyRows(chartData);
    if (!rows.length) {
      mount.innerHTML = '<p>No heliocentric bodies plotted.</p>';
      return;
    }

    const size = 320;
    const cx = size / 2;
    const cy = size / 2;
    const rOuter = 136;
    const rPlot = 104;

    let svg = `<svg viewBox="0 0 ${size} ${size}" width="100%" style="max-width:340px;display:block;margin:0 auto;" role="img" aria-label="Heliocentric zodiac wheel">`;
    svg += `<circle cx="${cx}" cy="${cy}" r="${rOuter}" fill="#121726" stroke="#e5c562" stroke-width="1.5" />`;
    svg += `<circle cx="${cx}" cy="${cy}" r="${rPlot}" fill="none" stroke="rgba(229,197,98,0.35)" stroke-width="1" />`;

    for (let i = 0; i < 12; i++) {
      const deg = i * 30;
      const rad = ((deg - 90) * Math.PI) / 180;
      const x2 = cx + rOuter * Math.cos(rad);
      const y2 = cy + rOuter * Math.sin(rad);
      svg += `<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="rgba(244,239,230,0.18)" stroke-width="1" />`;
    }

    rows.forEach((item, idx) => {
      const lon = Number(item.longitudeDeg) || 0;
      const rad = ((lon - 90) * Math.PI) / 180;
      const ringRadius = rPlot - ((idx % 2) * 12);
      const px = cx + ringRadius * Math.cos(rad);
      const py = cy + ringRadius * Math.sin(rad);
      const label = item.name || item.body || `Body ${idx + 1}`;
      svg += `<circle cx="${px.toFixed(2)}" cy="${py.toFixed(2)}" r="4.5" fill="#e5c562"><title>${label}: ${lon.toFixed(2)}°</title></circle>`;
      svg += `<text x="${(px + 6).toFixed(2)}" y="${(py + 3).toFixed(2)}" fill="#f4efe6" font-size="9">${label.slice(0, 3)}</text>`;
    });

    svg += `<circle cx="${cx}" cy="${cy}" r="6" fill="#ffd166" />`;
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
    let archiveYear = 2026;
    let archiveMonth = 11;

    const statusBanner = document.getElementById('sw-status-banner');
    const bodyTogglesEl = document.getElementById('sw-body-toggles');
    const tbodyEl = document.getElementById('sw-bodies-tbody');
    const viewLiveBtn = document.getElementById('sw-tab-live');
    const viewArchiveBtn = document.getElementById('sw-tab-archive');
    const viewReportBtn = document.getElementById('sw-tab-report');
    const refreshBtn = document.getElementById('sw-refresh-live');
    const panelLive = document.getElementById('sw-panel-live');
    const panelArchive = document.getElementById('sw-panel-archive');
    const panelReport = document.getElementById('sw-panel-report');
    const archiveCalEl = document.getElementById('sw-archive-calendar');
    const archiveDetailEl = document.getElementById('sw-archive-detail');
    const reportContainerEl = document.getElementById('sw-report-container');
    const wheelMount = document.getElementById('sw-wheel-mount');

    let wheelInstance = null;
    const wheelLayers = {
      innerNatalRing: false,
      outerTransitRing: true,
      houseCusps: false,
      degreeLabels: true,
      aspectLines: true,
      crossRingAspects: false,
      patternHighlights: true
    };

    if (wheelMount && window.StardustZodiacWheel && typeof window.StardustZodiacWheel.create === 'function') {
      wheelInstance = window.StardustZodiacWheel.create(wheelMount, {
        mode: 'space_weather',
        layers: wheelLayers
      });
    }

    let currentTab = 'live';
    let selectedArchiveDate = '2026-12-06';

    function setActiveTab(tabName) {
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
        .map((b) => `${b.name || b.body}: ${b.degreeInSign}°${String(b.arcminute).padStart(2, '0')}′ ${b.sign}`)
        .join(' · ');

      archiveDetailEl.innerHTML = `
        <p><strong>${normalizedDate} (12:00 UTC)</strong> · Status: ${snap.status}</p>
        <p>${bodySummary}</p>
      `;
    }

    function renderLive() {
      const nowIso = new Date().toISOString();
      const chartData = window.StardustChartState.computeChartData(state, nowIso);

      if (statusBanner) {
        if (chartData.ok) {
          statusBanner.textContent = `Heliocentric (Sun-Centered) · Active UTC: ${chartData.timestampUtc} · Status: ${chartData.status} · Major Aspects Locked`;
          statusBanner.className = 'sw-status-banner is-ok';
        } else {
          statusBanner.textContent = `Heliocentric Live Calculation Unavailable (${chartData.status}) — ${chartData.error || 'Fail-closed gate active.'}`;
          statusBanner.className = 'sw-status-banner is-unavailable';
        }
      }

      if (wheelMount) {
        if (wheelInstance && typeof wheelInstance.update === 'function') {
          wheelInstance.update({
            mode: 'space_weather',
            chartData: toWheelChartData(chartData),
            layers: wheelLayers
          });
        } else {
          renderHeliocentricWheelFallback(wheelMount, chartData);
        }
      }

      buildBodyTable(tbodyEl, chartData);
    }

    function renderBodyToggles() {
      if (!bodyTogglesEl) return;
      bodyTogglesEl.innerHTML = '';
      for (const body of window.StardustChartState.DEFAULT_BODIES) {
        const isOn = Boolean(state.visibleBodies && state.visibleBodies[body.id]);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sw-pill' + (isOn ? ' is-active' : '');
        btn.setAttribute('aria-pressed', String(isOn));
        btn.textContent = `${body.symbol} ${body.name}`;
        btn.addEventListener('click', () => {
          state.visibleBodies[body.id] = !isOn;
          window.StardustChartState.saveState(state);
          renderBodyToggles();
          renderLive();
        });
        bodyTogglesEl.appendChild(btn);
      }
    }

    if (viewLiveBtn) viewLiveBtn.addEventListener('click', () => setActiveTab('live'));
    if (viewArchiveBtn) viewArchiveBtn.addEventListener('click', () => setActiveTab('archive'));
    if (viewReportBtn) viewReportBtn.addEventListener('click', () => setActiveTab('report'));

    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => {
        renderLive();
        if (currentTab === 'archive') renderArchive(selectedArchiveDate, archiveYear, archiveMonth);
      });
    }

    renderBodyToggles();
    renderLive();
    setActiveTab('live');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSpaceWeatherPage);
  } else {
    initSpaceWeatherPage();
  }
})();
