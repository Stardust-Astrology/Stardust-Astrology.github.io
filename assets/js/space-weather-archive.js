/**
 * STARDUST ASTROLOGY — Stellar Cartography Archive Calendar (T-05)
 * Renders an interactive monthly calendar inside #scArchiveHost on stellarcartography.html
 * with UTC/calendar-safe YYYY-MM-DD keys (zero timezone off-by-one bugs),
 * published report badges, report + chart snapshot loading on published dates,
 * and 12:00 UTC sky chart computation on unpublished dates.
 */
(function (global) {
  "use strict";

  const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDateKey(year, monthIndex, day) {
    const mm = String(monthIndex + 1).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    return `${year}-${mm}-${dd}`;
  }

  function parseDateKey(dateKey) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || "").trim());
    if (!match) return null;
    return {
      year: Number(match[1]),
      monthIndex: Number(match[2]) - 1,
      day: Number(match[3])
    };
  }

  function collectKnownPublishedDates() {
    const dates = new Set();
    try {
      const storage = global.localStorage;
      if (storage) {
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i);
          if (!key) continue;
          if (key.startsWith("stardust_spaceweather_day_")) {
            const dk = key.replace("stardust_spaceweather_day_", "");
            if (parseDateKey(dk)) dates.add(dk);
          } else if (key === "stardust_spaceweather_latest_v1") {
            const raw = storage.getItem(key);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (parsed && parseDateKey(parsed.dateKey)) {
                dates.add(parsed.dateKey);
              }
            }
          }
        }
      }
    } catch (_) {}
    return dates;
  }

  async function lookupDateReport(dateKey, opts) {
    if (typeof opts.fetchReportByDate === "function") {
      try {
        const rep = await opts.fetchReportByDate(dateKey);
        if (rep && (rep.title || Array.isArray(rep.checkpoints))) {
          return rep;
        }
      } catch (_) {}
    }

    try {
      const dayCached = global.localStorage?.getItem(`stardust_spaceweather_day_${dateKey}`);
      if (dayCached) {
        return JSON.parse(dayCached);
      }
      const latestCached = global.localStorage?.getItem("stardust_spaceweather_latest_v1");
      if (latestCached) {
        const parsedLatest = JSON.parse(latestCached);
        if (parsedLatest && parsedLatest.dateKey === dateKey) {
          return parsedLatest;
        }
      }
    } catch (_) {}

    return null;
  }

  function mountArchiveCalendar(container, options = {}) {
    if (!container) return null;
    const opts = options || {};

    const now = new Date();
    const state = {
      viewYear: now.getUTCFullYear(),
      viewMonth: now.getUTCMonth(),
      selectedDateKey: formatDateKey(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
      publishedDates: collectKnownPublishedDates()
    };

    container.innerHTML = `
      <div class="sc-archive-wrap">
        <div class="sc-panel sc-archive-cal-panel">
          <div class="sc-archive-header">
            <button type="button" class="wheel-ctrl-btn" data-cal-nav="prev" aria-label="Previous Month">‹ Prev</button>
            <h3 class="sc-archive-month-title" id="scArchiveMonthTitle"></h3>
            <button type="button" class="wheel-ctrl-btn" data-cal-nav="next" aria-label="Next Month">Next ›</button>
          </div>
          <div class="sc-archive-weekdays" id="scArchiveWeekdays"></div>
          <div class="sc-archive-grid" id="scArchiveGrid" role="grid"></div>
        </div>
        <div class="sc-panel sc-archive-detail-panel">
          <div class="sc-archive-status-bar" id="scArchiveStatusBar"></div>
          <div id="scArchiveReportSlot"></div>
          <div class="sc-archive-sky-box">
            <h3 class="sc-archive-sky-title" id="scArchiveSkyTitle">Computed 12:00 UTC Sky Wheel</h3>
            <div id="scArchiveWheelHost"></div>
            <div id="scArchiveTableHost" style="margin-top: 12px;"></div>
          </div>
        </div>
      </div>
    `;

    const monthTitleEl = container.querySelector("#scArchiveMonthTitle");
    const weekdaysEl = container.querySelector("#scArchiveWeekdays");
    const gridEl = container.querySelector("#scArchiveGrid");
    const statusBarEl = container.querySelector("#scArchiveStatusBar");
    const reportSlotEl = container.querySelector("#scArchiveReportSlot");
    const skyTitleEl = container.querySelector("#scArchiveSkyTitle");
    const wheelHostEl = container.querySelector("#scArchiveWheelHost");
    const tableHostEl = container.querySelector("#scArchiveTableHost");

    weekdaysEl.innerHTML = WEEKDAY_LABELS.map(d => `<div class="sc-cal-weekday">${d}</div>`).join("");

    let archiveWheel = null;
    let archiveController = null;

    if (global.StardustZodiacWheel && global.StardustChartState) {
      archiveWheel = global.StardustZodiacWheel.create(wheelHostEl, {
        mode: "space_weather",
        layers: {
          innerNatalRing: false,
          outerTransitRing: true,
          houseCusps: false,
          degreeLabels: true,
          aspectLines: true,
          crossRingAspects: false,
          patternHighlights: true
        }
      });

      archiveController = global.StardustChartState.createController({
        timestampIso: `${state.selectedDateKey}T12:00:00Z`,
        wheel: archiveWheel,
        tableContainer: tableHostEl
      });
      archiveController.setState({
        mode: "space_weather",
        natalProfileId: null,
        layers: { innerNatalRing: false, outerTransitRing: true, houseCusps: false }
      });
    }

    function renderCalendarGrid() {
      state.publishedDates = collectKnownPublishedDates();
      monthTitleEl.textContent = `${MONTH_NAMES[state.viewMonth]} ${state.viewYear}`;

      const firstDayOfMonth = new Date(Date.UTC(state.viewYear, state.viewMonth, 1));
      const startWeekday = firstDayOfMonth.getUTCDay();
      const daysInMonth = new Date(Date.UTC(state.viewYear, state.viewMonth + 1, 0)).getUTCDate();

      const cells = [];
      for (let pad = 0; pad < startWeekday; pad++) {
        cells.push(`<div class="sc-cal-cell is-empty" aria-hidden="true"></div>`);
      }

      for (let day = 1; day <= daysInMonth; day++) {
        const dk = formatDateKey(state.viewYear, state.viewMonth, day);
        const isSelected = dk === state.selectedDateKey;
        const isPublished = state.publishedDates.has(dk);
        cells.push(`
          <button
            type="button"
            class="sc-cal-day${isSelected ? " is-selected" : ""}${isPublished ? " is-published" : ""}"
            data-date-key="${dk}"
            aria-pressed="${isSelected ? "true" : "false"}"
          >
            <span class="sc-cal-day-num">${day}</span>
            ${isPublished ? `<span class="sc-cal-dot" title="Published Space Weather Report">●</span>` : ""}
          </button>
        `);
      }

      gridEl.innerHTML = cells.join("");
    }

    async function selectDate(dateKey) {
      const parsed = parseDateKey(dateKey);
      if (!parsed) return;
      state.selectedDateKey = dateKey;
      state.viewYear = parsed.year;
      state.viewMonth = parsed.monthIndex;
      renderCalendarGrid();

      const noonUtcIso = `${dateKey}T12:00:00Z`;
      if (archiveController) {
        archiveController.setState({
          timestampIso: noonUtcIso,
          mode: "space_weather",
          natalProfileId: null
        });
      }
      skyTitleEl.textContent = `Computed 12:00 UTC Sky Chart • ${dateKey}`;

      const report = await lookupDateReport(dateKey, opts);
      if (report && Array.isArray(report.checkpoints) && report.checkpoints.length > 0) {
        state.publishedDates.add(dateKey);
        renderCalendarGrid();
        statusBarEl.innerHTML = `<span class="sc-archive-badge is-pub">Published Report Found • ${escapeHtml(dateKey)}</span>`;
        if (typeof opts.renderReport === "function") {
          opts.renderReport(reportSlotEl, report);
        } else {
          reportSlotEl.innerHTML = `<div class="sc-checkpoint-card"><h4>${escapeHtml(report.title || dateKey)}</h4><p>${escapeHtml(report.summary || "")}</p></div>`;
        }
      } else {
        statusBarEl.innerHTML = `<div class="sc-archive-banner">No Space Weather report issued for this date (${escapeHtml(dateKey)}). Showing computed sky chart at 12:00 UTC.</div>`;
        reportSlotEl.innerHTML = "";
      }
    }

    container.querySelector('[data-cal-nav="prev"]').addEventListener("click", () => {
      const prev = new Date(Date.UTC(state.viewYear, state.viewMonth - 1, 1));
      state.viewYear = prev.getUTCFullYear();
      state.viewMonth = prev.getUTCMonth();
      renderCalendarGrid();
    });

    container.querySelector('[data-cal-nav="next"]').addEventListener("click", () => {
      const next = new Date(Date.UTC(state.viewYear, state.viewMonth + 1, 1));
      state.viewYear = next.getUTCFullYear();
      state.viewMonth = next.getUTCMonth();
      renderCalendarGrid();
    });

    gridEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-date-key]");
      if (!btn) return;
      selectDate(btn.dataset.dateKey);
    });

    renderCalendarGrid();
    selectDate(state.selectedDateKey);

    return {
      selectDate,
      refresh: renderCalendarGrid,
      getSelectedDate: () => state.selectedDateKey
    };
  }

  global.StardustSpaceWeatherArchive = {
    version: "1.0.0",
    formatDateKey,
    parseDateKey,
    mount: mountArchiveCalendar
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = global.StardustSpaceWeatherArchive;
  }
})(typeof window !== "undefined" ? window : globalThis);
