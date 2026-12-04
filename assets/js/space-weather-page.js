/**
 * STARDUST ASTROLOGY — Stellar Cartography Live & Report Views Controller (T-04)
 * Drives stellarcartography.html across three modes:
 *   - Live View: Current timestamp mundane Space Weather chart (zero auth required).
 *   - Report View: Latest published Space Weather report (spaceweather:latest / spaceweather:day:YYYY-MM-DD)
 *     with multi-checkpoint wheel snapshots, exposed bodies tables, and reading notes + clean fallback.
 *   - Archive Tab: Mounts StardustSpaceWeatherArchive when loaded (T-05).
 */
(function (global) {
  "use strict";

  const BODY_TOGGLES = [
    ["sun", "Sun ☉"],
    ["moon", "Moon ☽"],
    ["mercury", "Mercury ☿"],
    ["venus", "Venus ♀"],
    ["mars", "Mars ♂"],
    ["jupiter", "Jupiter ♃"],
    ["saturn", "Saturn ♄"],
    ["uranus", "Uranus ♅"],
    ["neptune", "Neptune ♆"],
    ["pluto", "Pluto ♇"],
    ["northNode", "North Node ☊"],
    ["southNode", "South Node ☋"],
    ["chiron", "Chiron ⚷"]
  ];

  const ASPECT_TOGGLES = [
    ["conjunction", "Conjunction ☌"],
    ["sextile", "Sextile ⚹"],
    ["square", "Square □"],
    ["trine", "Trine △"],
    ["opposition", "Opposition ☍"],
    ["quincunx", "Quincunx ⚻"]
  ];

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function todayKeyUtc() {
    return new Date().toISOString().slice(0, 10);
  }

  async function fetchPublishedReport(dateKey) {
    const endpoints = dateKey
      ? [`/api/spaceweather/day/${encodeURIComponent(dateKey)}`, `/api/spaceweather/latest`]
      : [`/api/spaceweather/latest`, `/api/spaceweather/day/${encodeURIComponent(todayKeyUtc())}`];

    for (const url of endpoints) {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (data && (data.title || Array.isArray(data.checkpoints))) {
            return data;
          }
        }
      } catch (_) {
        // Offline / static / unpopulated KV fallback
      }
    }

    // Check local published cache if available
    try {
      const cached = global.localStorage?.getItem("stardust_spaceweather_latest_v1");
      if (cached) {
        return JSON.parse(cached);
      }
    } catch (_) {}

    return null;
  }

  function renderReportView(container, report) {
    if (!container) return;
    if (!report || !Array.isArray(report.checkpoints) || report.checkpoints.length === 0) {
      container.innerHTML = `
        <div class="sc-report-empty">
          <div class="sc-empty-glyph">✦</div>
          <h3>No Published Space Weather Report Yet</h3>
          <p>Live transit ephemeris remains active on the <strong>Live View</strong> tab. Published multi-checkpoint Space Weather dispatches from Stardust Astrology will appear here automatically once issued.</p>
        </div>
      `;
      return;
    }

    const checkpointsHtml = report.checkpoints.map((cp, idx) => {
      const svgMarkup = cp.wheelSvgSerialized || "";
      const tableHtml = global.StardustChartState?.renderExposedBodiesTableHtml
        ? global.StardustChartState.renderExposedBodiesTableHtml(cp.exposedBodiesTable || [])
        : "";
      const noteBody = cp.readingNoteHtml
        ? cp.readingNoteHtml
        : `<p>${escapeHtml(cp.readingNoteMarkdown || "")}</p>`;

      return `
        <article class="sc-checkpoint-card">
          <header class="sc-cp-header">
            <span class="sc-cp-badge">Checkpoint ${idx + 1}</span>
            <span class="sc-cp-filter">${escapeHtml(cp.filterSummary || "")}</span>
          </header>
          <div class="sc-cp-grid">
            <div class="sc-cp-wheel">${svgMarkup}</div>
            <div class="sc-cp-analysis">
              <div class="sc-cp-note">${noteBody}</div>
              <div class="sc-cp-table-wrap">${tableHtml}</div>
            </div>
          </div>
        </article>
      `;
    }).join("");

    container.innerHTML = `
      <div class="sc-report-doc">
        <div class="sc-report-banner">
          <p class="sc-report-kicker">Published Space Weather Dispatch • ${escapeHtml(report.dateKey || "")}</p>
          <h2 class="sc-report-title">${escapeHtml(report.title || "Daily Space Weather")}</h2>
          <p class="sc-report-meta">By <strong>${escapeHtml(report.author || "Janie Kaminski")}</strong> • ${escapeHtml(report.publishedAtIso || "")}</p>
          ${report.summary ? `<p class="sc-report-summary">${escapeHtml(report.summary)}</p>` : ""}
        </div>
        <div class="sc-checkpoint-list">${checkpointsHtml}</div>
      </div>
    `;
  }

  function initStellarCartography() {
    const wheelHost = document.getElementById("scWheelHost");
    const tableHost = document.getElementById("scExposedTableHost");
    const bodyTogglesHost = document.getElementById("scBodyToggles");
    const aspectTogglesHost = document.getElementById("scAspectToggles");
    const reportHost = document.getElementById("scReportHost");
    const archiveHost = document.getElementById("scArchiveHost");
    const timestampLabel = document.getElementById("scTimestampLabel");
    const nowBtn = document.getElementById("scRefreshNowBtn");

    if (!wheelHost || !global.StardustAstroEngine || !global.StardustZodiacWheel || !global.StardustChartState) {
      return;
    }

    const wheel = global.StardustZodiacWheel.create(wheelHost, {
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

    const controller = global.StardustChartState.createController({
      timestampIso: new Date().toISOString(),
      wheel,
      tableContainer: tableHost
    });

    // Enforce mundane space_weather mode with zero birth data requirement
    controller.setState({
      mode: "space_weather",
      natalProfileId: null,
      layers: { innerNatalRing: false, outerTransitRing: true, houseCusps: false }
    });

    function updateTimestampReadout() {
      const ts = controller.getState().timestampIso;
      if (timestampLabel) {
        const dt = new Date(ts);
        timestampLabel.textContent = `Live Sky • ${dt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })} (${ts})`;
      }
    }
    updateTimestampReadout();

    if (nowBtn) {
      nowBtn.addEventListener("click", () => {
        controller.setState({ timestampIso: new Date().toISOString() });
        updateTimestampReadout();
      });
    }

    if (bodyTogglesHost) {
      bodyTogglesHost.innerHTML = BODY_TOGGLES.map(([id, label]) => {
        const checked = Boolean(controller.getState().visibleBodies[id]);
        return `<label class="sc-toggle-chip"><input type="checkbox" data-sc-body="${id}" ${checked ? "checked" : ""} /> <span>${escapeHtml(label)}</span></label>`;
      }).join("");

      bodyTogglesHost.addEventListener("change", (e) => {
        const input = e.target.closest("[data-sc-body]");
        if (!input) return;
        controller.toggleBody(input.dataset.scBody, input.checked);
      });
    }

    if (aspectTogglesHost) {
      aspectTogglesHost.innerHTML = ASPECT_TOGGLES.map(([id, label]) => {
        const checked = Boolean(controller.getState().visibleAspects[id]?.enabled);
        return `<label class="sc-toggle-chip"><input type="checkbox" data-sc-aspect="${id}" ${checked ? "checked" : ""} /> <span>${escapeHtml(label)}</span></label>`;
      }).join("");

      aspectTogglesHost.addEventListener("change", (e) => {
        const input = e.target.closest("[data-sc-aspect]");
        if (!input) return;
        controller.toggleAspect(input.dataset.scAspect, input.checked);
      });
    }

    // Tab switching: live | report | archive
    const tabButtons = [...document.querySelectorAll("[data-sc-tab]")];
    const panels = {
      live: document.getElementById("scPanelLive"),
      report: document.getElementById("scPanelReport"),
      archive: document.getElementById("scPanelArchive")
    };

    let reportLoadedOnce = false;
    let archiveMounted = false;

    async function switchTab(tabName) {
      const target = panels[tabName] ? tabName : "live";
      for (const btn of tabButtons) {
        const active = btn.dataset.scTab === target;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", active ? "true" : "false");
      }
      for (const [key, el] of Object.entries(panels)) {
        if (el) el.hidden = key !== target;
      }

      if (target === "report" && !reportLoadedOnce) {
        reportLoadedOnce = true;
        const latest = await fetchPublishedReport();
        renderReportView(reportHost, latest);
      }

      if (target === "archive" && !archiveMounted && archiveHost) {
        archiveMounted = true;
        if (global.StardustSpaceWeatherArchive?.mount) {
          global.StardustSpaceWeatherArchive.mount(archiveHost, {
            fetchReportByDate: (dateKey) => fetchPublishedReport(dateKey),
            renderReport: renderReportView
          });
        } else {
          archiveHost.innerHTML = `<p class="sc-archive-placeholder">Archive calendar module loading (T-05).</p>`;
        }
      }
    }

    for (const btn of tabButtons) {
      btn.addEventListener("click", () => switchTab(btn.dataset.scTab));
    }
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initStellarCartography);
    } else {
      initStellarCartography();
    }
  }

  global.StardustSpaceWeatherPage = {
    init: initStellarCartography,
    fetchPublishedReport,
    renderReportView
  };
})(typeof window !== "undefined" ? window : globalThis);
