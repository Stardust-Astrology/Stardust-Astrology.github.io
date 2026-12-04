/**
 * STARDUST ASTROLOGY — Chart State, Presets, Exposed Bodies Table & Save-State Serializer (T-03)
 * Manages ChartConfigState, built-in & custom presets, personal default profile,
 * hiddenControlIds, fast (<50ms) Exposed Bodies Table synchronization,
 * and immutable Save State checkpoint capture/persistence in IndexedDB (stardust_reading_drafts).
 */
(function (global) {
  "use strict";

  const DB_NAME = "stardust_reading_drafts";
  const DB_VERSION = 1;
  const STORE_NAME = "checkpoints";
  const STORAGE_STATE_KEY = "stardust_chart_config_v1";
  const STORAGE_PRESETS_KEY = "stardust_chart_presets_v1";
  const STORAGE_DEFAULT_KEY = "stardust_chart_user_default_v1";

  const BUILTIN_PRESETS = {
    standard_sky: {
      id: "standard_sky",
      label: "Standard Sky",
      patch: {
        mode: "space_weather",
        visibleBodies: {
          sun: true, moon: true, mercury: true, venus: true, mars: true,
          jupiter: true, saturn: true, uranus: true, neptune: true, pluto: true,
          northNode: true, southNode: true, chiron: true,
          ascendant: false, midheaven: false, blackMoonLilith: false, partOfFortune: false,
          asteroidGroups: { majorGoddess: false, centaurs: false, loveRelational: false },
          customAsteroids: []
        },
        visibleAspects: {
          conjunction: { enabled: true, orb: 8 },
          sextile: { enabled: true, orb: 6 },
          square: { enabled: true, orb: 8 },
          trine: { enabled: true, orb: 8 },
          opposition: { enabled: true, orb: 8 },
          quincunx: { enabled: false, orb: 3 },
          semisextile: { enabled: false, orb: 2 },
          quintile: { enabled: false, orb: 2 }
        }
      }
    },
    squares_and_triangles: {
      id: "squares_and_triangles",
      label: "Squares & Triangles Only",
      patch: {
        visibleAspects: {
          conjunction: { enabled: false, orb: 8 },
          sextile: { enabled: false, orb: 6 },
          square: { enabled: true, orb: 8 },
          trine: { enabled: true, orb: 8 },
          opposition: { enabled: false, orb: 8 },
          quincunx: { enabled: false, orb: 3 },
          semisextile: { enabled: false, orb: 2 },
          quintile: { enabled: false, orb: 2 }
        }
      }
    },
    goddess_and_centaurs: {
      id: "goddess_and_centaurs",
      label: "Goddess & Centaurs",
      patch: {
        visibleBodies: {
          chiron: true,
          asteroidGroups: {
            majorGoddess: true,
            centaurs: true,
            loveRelational: false
          }
        }
      }
    },
    full_deep_dive: {
      id: "full_deep_dive",
      label: "Full Deep-Dive",
      patch: {
        visibleBodies: {
          ascendant: true,
          midheaven: true,
          blackMoonLilith: true,
          partOfFortune: true,
          asteroidGroups: {
            majorGoddess: true,
            centaurs: true,
            loveRelational: true
          }
        },
        visibleAspects: {
          conjunction: { enabled: true, orb: 8 },
          sextile: { enabled: true, orb: 6 },
          square: { enabled: true, orb: 8 },
          trine: { enabled: true, orb: 8 },
          opposition: { enabled: true, orb: 8 },
          quincunx: { enabled: true, orb: 3 },
          semisextile: { enabled: true, orb: 2 },
          quintile: { enabled: true, orb: 2 }
        },
        layers: {
          houseCusps: true,
          degreeLabels: true,
          aspectLines: true,
          crossRingAspects: true,
          patternHighlights: true
        }
      }
    }
  };

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function createDefaultConfig(nowIso) {
    return {
      version: "1.0.0",
      mode: "space_weather",
      timestampIso: nowIso || new Date().toISOString(),
      location: {
        label: "Birmingham, AL",
        lat: 33.5186,
        lon: -86.8104,
        tz: "America/Chicago"
      },
      houseSystem: "placidus",
      natalProfileId: null,
      viewport: {
        zoom: 1.0,
        panX: 0,
        panY: 0
      },
      visibleBodies: {
        sun: true,
        moon: true,
        mercury: true,
        venus: true,
        mars: true,
        jupiter: true,
        saturn: true,
        uranus: true,
        neptune: true,
        pluto: true,
        northNode: true,
        southNode: true,
        chiron: true,
        ascendant: false,
        midheaven: false,
        blackMoonLilith: false,
        partOfFortune: false,
        asteroidGroups: {
          majorGoddess: false,
          centaurs: false,
          loveRelational: false
        },
        customAsteroids: []
      },
      visibleAspects: {
        conjunction: { enabled: true, orb: 8 },
        sextile: { enabled: true, orb: 6 },
        square: { enabled: true, orb: 8 },
        trine: { enabled: true, orb: 8 },
        opposition: { enabled: true, orb: 8 },
        quincunx: { enabled: false, orb: 3 },
        semisextile: { enabled: false, orb: 2 },
        quintile: { enabled: false, orb: 2 }
      },
      layers: {
        innerNatalRing: false,
        outerTransitRing: true,
        houseCusps: false,
        degreeLabels: true,
        aspectLines: true,
        crossRingAspects: true,
        patternHighlights: true
      },
      hiddenControlIds: []
    };
  }

  function mergePatch(base, patch) {
    const out = deepClone(base);
    if (!patch || typeof patch !== "object") return out;
    for (const [k, v] of Object.entries(patch)) {
      if (Array.isArray(v)) {
        out[k] = deepClone(v);
      } else if (v && typeof v === "object") {
        out[k] = mergePatch(out[k] || {}, v);
      } else {
        out[k] = v;
      }
    }
    return out;
  }

  function serializeConfig(config) {
    return JSON.stringify(mergePatch(createDefaultConfig(), config), null, 2);
  }

  function deserializeConfig(jsonOrObj) {
    const raw = typeof jsonOrObj === "string" ? JSON.parse(jsonOrObj) : (jsonOrObj || {});
    const merged = mergePatch(createDefaultConfig(), raw);
    merged.viewport.zoom = Math.min(4.0, Math.max(0.5, Number(merged.viewport.zoom) || 1.0));
    merged.viewport.panX = Number(merged.viewport.panX) || 0;
    merged.viewport.panY = Number(merged.viewport.panY) || 0;
    if (!Array.isArray(merged.hiddenControlIds)) merged.hiddenControlIds = [];
    if (!Array.isArray(merged.visibleBodies.customAsteroids)) merged.visibleBodies.customAsteroids = [];
    return merged;
  }

  function isBodyVisible(bodyId, visibleBodies) {
    const vb = visibleBodies || {};
    if (bodyId in vb && typeof vb[bodyId] === "boolean") {
      return vb[bodyId];
    }
    const groups = vb.asteroidGroups || {};
    const engineGroups = global.StardustAstroEngine?.asteroidGroups || {};
    for (const [groupKey, enabled] of Object.entries(groups)) {
      if (!enabled) continue;
      const list = engineGroups[groupKey] || [];
      if (list.some(item => item.id === bodyId)) return true;
    }
    if (Array.isArray(vb.customAsteroids)) {
      if (vb.customAsteroids.some(item => {
        const label = typeof item === "string" ? item : (item?.name || item?.id || "");
        return `custom_${label.toLowerCase().replace(/[^a-z0-9]+/g, "_")}` === bodyId;
      })) {
        return true;
      }
    }
    return false;
  }

  function buildExposedBodiesTable(evaluation, config) {
    const cfg = mergePatch(createDefaultConfig(), config);
    const rows = [];
    const activeAspectIds = new Set(
      Object.entries(cfg.visibleAspects || {})
        .filter(([, v]) => v && v.enabled)
        .map(([k]) => k)
    );

    const pushRingRows = (ringName, chartObj, aspectList) => {
      if (!chartObj || !Array.isArray(chartObj.bodies)) return;
      const filteredAspects = (aspectList || []).filter(a => activeAspectIds.has(a.aspectId));

      for (const b of chartObj.bodies) {
        if (!isBodyVisible(b.bodyId, cfg.visibleBodies)) continue;
        const bodyAspects = filteredAspects
          .filter(a =>
            (a.sourceRing === ringName && a.sourceBodyId === b.bodyId) ||
            (a.targetRing === ringName && a.targetBodyId === b.bodyId)
          )
          .map(a => {
            const isSource = a.sourceRing === ringName && a.sourceBodyId === b.bodyId;
            return {
              aspect: a.aspect,
              symbol: a.symbol,
              targetRing: isSource ? a.targetRing : a.sourceRing,
              targetBody: isSource ? a.targetBody : a.sourceBody,
              orbDeg: a.orbDeg,
              applying: Boolean(a.applying)
            };
          });

        rows.push({
          ring: ringName,
          bodyId: b.bodyId,
          name: b.name,
          glyph: b.glyph,
          sign: b.sign,
          signGlyph: b.signGlyph,
          degree: b.degree,
          minute: b.minute,
          formattedPosition: b.formattedPosition,
          house: b.house || "—",
          motion: b.motion || "Direct",
          speedDegPerDay: b.speedDegPerDay ?? 0,
          activeAspects: bodyAspects
        });
      }
    };

    if (cfg.mode === "natal") {
      pushRingRows("natal", evaluation?.natal, evaluation?.aspects?.natal);
    } else if (cfg.mode === "bi_wheel") {
      pushRingRows("transit", evaluation?.transit, [
        ...(evaluation?.aspects?.transit || []),
        ...(evaluation?.aspects?.crossRing || [])
      ]);
      pushRingRows("natal", evaluation?.natal, [
        ...(evaluation?.aspects?.natal || []),
        ...(evaluation?.aspects?.crossRing || [])
      ]);
    } else {
      pushRingRows("transit", evaluation?.transit, evaluation?.aspects?.transit);
    }

    return rows;
  }

  function renderExposedBodiesTableHtml(rows) {
    if (!Array.isArray(rows) || rows.length === 0) {
      return `<p class="exposed-empty-note">No active celestial bodies match the current filter selection.</p>`;
    }
    const bodyHtml = rows.map(r => {
      const aspSummary = (r.activeAspects || [])
        .map(a => `${a.symbol} ${a.targetBody} (${a.orbDeg}°)`)
        .join(", ") || "—";
      return `
        <tr>
          <td><span class="body-glyph">${escapeHtml(r.glyph)}</span> ${escapeHtml(r.name)}</td>
          <td>${escapeHtml(r.formattedPosition)}</td>
          <td>${escapeHtml(r.house)}</td>
          <td>${escapeHtml(r.motion)}</td>
          <td>${escapeHtml(aspSummary)}</td>
        </tr>
      `;
    }).join("");

    return `
      <table class="stardust-exposed-table">
        <thead>
          <tr>
            <th>Body</th>
            <th>Position</th>
            <th>House</th>
            <th>Motion</th>
            <th>Aspects</th>
          </tr>
        </thead>
        <tbody>${bodyHtml}</tbody>
      </table>
    `;
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function openDraftDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        resolve(null);
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "checkpointId" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function createChartStateController(options = {}) {
    const memoryDrafts = [];
    const customPresets = new Map();

    // Load persisted user default & custom presets from localStorage if available
    let state = createDefaultConfig(options.timestampIso);
    try {
      const savedDefault = global.localStorage?.getItem(STORAGE_DEFAULT_KEY);
      if (savedDefault) {
        state = deserializeConfig(savedDefault);
      }
      const savedState = global.localStorage?.getItem(STORAGE_STATE_KEY);
      if (savedState) {
        state = deserializeConfig(savedState);
      }
      const savedPresets = global.localStorage?.getItem(STORAGE_PRESETS_KEY);
      if (savedPresets) {
        const parsed = JSON.parse(savedPresets);
        for (const [k, v] of Object.entries(parsed || {})) {
          customPresets.set(k, v);
        }
      }
    } catch (_) {
      // Ignore storage restrictions in sandboxed environments
    }

    let lastEvaluation = null;
    let lastTableRows = [];
    const listeners = new Set();

    function persistState() {
      try {
        global.localStorage?.setItem(STORAGE_STATE_KEY, serializeConfig(state));
      } catch (_) {}
    }

    function persistCustomPresets() {
      try {
        const obj = {};
        for (const [k, v] of customPresets.entries()) obj[k] = v;
        global.localStorage?.setItem(STORAGE_PRESETS_KEY, JSON.stringify(obj));
      } catch (_) {}
    }

    function recomputeAndNotify() {
      const startMs = typeof performance !== "undefined" ? performance.now() : Date.now();
      const engine = global.StardustAstroEngine;
      lastEvaluation = engine ? engine.evaluateChart(state, options.natalProfile || null) : null;
      lastTableRows = buildExposedBodiesTable(lastEvaluation, state);
      const elapsedMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - startMs;

      if (options.tableContainer) {
        options.tableContainer.innerHTML = renderExposedBodiesTableHtml(lastTableRows);
      }
      if (options.wheel) {
        options.wheel.update({
          mode: state.mode,
          chartData: lastEvaluation,
          layers: state.layers,
          viewport: state.viewport
        });
      }

      for (const fn of listeners) {
        fn({
          config: deepClone(state),
          evaluation: lastEvaluation,
          exposedBodiesTable: deepClone(lastTableRows),
          updateDurationMs: Number(elapsedMs.toFixed(2))
        });
      }
      return { evaluation: lastEvaluation, exposedBodiesTable: lastTableRows, updateDurationMs: elapsedMs };
    }

    function setState(patchOrFull) {
      state = deserializeConfig(mergePatch(state, patchOrFull));
      persistState();
      return recomputeAndNotify();
    }

    function toggleBody(bodyId, enabled) {
      const cur = typeof state.visibleBodies[bodyId] === "boolean" ? state.visibleBodies[bodyId] : false;
      const nextVal = typeof enabled === "boolean" ? enabled : !cur;
      return setState({ visibleBodies: { [bodyId]: nextVal } });
    }

    function toggleAspect(aspectId, enabled, orbOverride) {
      const existing = state.visibleAspects[aspectId] || { enabled: false, orb: 6 };
      const nextEnabled = typeof enabled === "boolean" ? enabled : !existing.enabled;
      const nextOrb = typeof orbOverride === "number" ? orbOverride : existing.orb;
      return setState({ visibleAspects: { [aspectId]: { enabled: nextEnabled, orb: nextOrb } } });
    }

    function setHiddenControls(ids) {
      const list = Array.isArray(ids) ? [...new Set(ids.map(String))] : [];
      return setState({ hiddenControlIds: list });
    }

    function toggleHiddenControl(controlId) {
      const set = new Set(state.hiddenControlIds || []);
      if (set.has(controlId)) set.delete(controlId);
      else set.add(controlId);
      return setHiddenControls([...set]);
    }

    function applyPreset(presetId) {
      const preset = BUILTIN_PRESETS[presetId] || customPresets.get(presetId);
      if (!preset) return null;
      return setState(preset.patch);
    }

    function saveCustomPreset(presetId, label) {
      const id = String(presetId || `custom_${Date.now()}`);
      const entry = {
        id,
        label: label || id,
        patch: {
          mode: state.mode,
          houseSystem: state.houseSystem,
          visibleBodies: deepClone(state.visibleBodies),
          visibleAspects: deepClone(state.visibleAspects),
          layers: deepClone(state.layers)
        }
      };
      customPresets.set(id, entry);
      persistCustomPresets();
      return deepClone(entry);
    }

    function saveAsMyDefault() {
      const snapshot = serializeConfig(state);
      try {
        global.localStorage?.setItem(STORAGE_DEFAULT_KEY, snapshot);
      } catch (_) {}
      return deserializeConfig(snapshot);
    }

    async function persistCheckpointToIdb(checkpoint) {
      const db = await openDraftDb();
      if (!db) return;
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(checkpoint);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    async function captureSaveStateCheckpoint(noteMarkdown = "", svgOverride = null) {
      if (!lastEvaluation) {
        recomputeAndNotify();
      }
      const orderIndex = memoryDrafts.length + 1;
      const now = new Date();
      const stamp = now.toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
      const checkpointId = `cp_${stamp}_${String(orderIndex).padStart(2, "0")}`;

      const wheelSvgSerialized = svgOverride || (options.wheel ? options.wheel.serializeSvg() : "<svg></svg>");
      const frozenConfig = deepClone(state);
      const frozenTable = deepClone(lastTableRows);

      const enabledBodiesCount = Object.entries(frozenConfig.visibleBodies || {})
        .filter(([k, v]) => typeof v === "boolean" && v).length;
      const enabledAspects = Object.entries(frozenConfig.visibleAspects || {})
        .filter(([, v]) => v && v.enabled)
        .map(([k]) => k);

      const checkpoint = {
        checkpointId,
        orderIndex,
        capturedAtIso: now.toISOString(),
        chartTimestampIso: frozenConfig.timestampIso,
        mode: frozenConfig.mode,
        filterSummary: `${enabledBodiesCount} Active Bodies | ${enabledAspects.length ? enabledAspects.join(", ") : "No Aspects"}`,
        configSnapshot: frozenConfig,
        wheelSvgSerialized,
        wheelPngDataUrl: null,
        exposedBodiesTable: frozenTable,
        readingNoteMarkdown: String(noteMarkdown || "")
      };

      memoryDrafts.push(checkpoint);
      try {
        await persistCheckpointToIdb(checkpoint);
      } catch (_) {}

      return deepClone(checkpoint);
    }

    function listCheckpoints() {
      return deepClone(memoryDrafts);
    }

    // Initial evaluation
    recomputeAndNotify();

    return {
      getState: () => deepClone(state),
      serializeState: () => serializeConfig(state),
      deserializeState: (jsonStr) => {
        state = deserializeConfig(jsonStr);
        persistState();
        return recomputeAndNotify();
      },
      setState,
      toggleBody,
      toggleAspect,
      setHiddenControls,
      toggleHiddenControl,
      applyPreset,
      saveCustomPreset,
      listPresets: () => ({
        builtin: deepClone(BUILTIN_PRESETS),
        custom: Object.fromEntries([...customPresets.entries()].map(([k, v]) => [k, deepClone(v)]))
      }),
      saveAsMyDefault,
      getExposedBodiesTable: () => deepClone(lastTableRows),
      captureSaveStateCheckpoint,
      listCheckpoints,
      subscribe: (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
      recompute: recomputeAndNotify
    };
  }

  const ChartState = {
    version: "1.0.0",
    dbName: DB_NAME,
    builtinPresets: BUILTIN_PRESETS,
    createDefaultConfig,
    serializeConfig,
    deserializeConfig,
    buildExposedBodiesTable,
    renderExposedBodiesTableHtml,
    createController: createChartStateController
  };

  global.StardustChartState = ChartState;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = ChartState;
  }
})(typeof window !== "undefined" ? window : globalThis);
