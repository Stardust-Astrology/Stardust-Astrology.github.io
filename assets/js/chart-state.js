(function () {
  'use strict';

  const DEFAULT_BODIES = [
    { id: 'mercury', name: 'Mercury', symbol: '☿', color: '#E5C562', group: 'planets', defaultOn: true },
    { id: 'venus', name: 'Venus', symbol: '♀', color: '#E8A87C', group: 'planets', defaultOn: true },
    { id: 'earth', name: 'Earth', symbol: '⊕', color: '#6EC6FF', group: 'planets', defaultOn: true },
    { id: 'mars', name: 'Mars', symbol: '♂', color: '#FF7B54', group: 'planets', defaultOn: true },
    { id: 'jupiter', name: 'Jupiter', symbol: '♃', color: '#F4A261', group: 'planets', defaultOn: true },
    { id: 'saturn', name: 'Saturn', symbol: '♄', color: '#E9C46A', group: 'planets', defaultOn: true },
    { id: 'uranus', name: 'Uranus', symbol: '♅', color: '#80ED99', group: 'planets', defaultOn: true },
    { id: 'neptune', name: 'Neptune', symbol: '♆', color: '#72EFDD', group: 'planets', defaultOn: true },
    { id: 'pluto', name: 'Pluto', symbol: '♇', color: '#C77DFF', group: 'dwarf', defaultOn: true }
  ];

  const LOCKED_MAJOR_ASPECTS = Object.freeze({
    conjunction: { enabled: true, angle: 0, orb: 6 },
    sextile:     { enabled: true, angle: 60, orb: 4 },
    square:      { enabled: true, angle: 90, orb: 5 },
    trine:       { enabled: true, angle: 120, orb: 6 },
    opposition:  { enabled: true, angle: 180, orb: 6 }
  });

  const STORAGE_KEY = 'stardust_space_weather_state_v1';

  function createLockedAspects() {
    const out = {};
    for (const [id, cfg] of Object.entries(LOCKED_MAJOR_ASPECTS)) {
      out[id] = { enabled: true, orb: cfg.orb };
    }
    return out;
  }

  function createDefaultState() {
    const visibleBodies = {};
    for (const body of DEFAULT_BODIES) {
      visibleBodies[body.id] = Boolean(body.defaultOn);
    }
    return {
      version: '1.0.0',
      mode: 'space_weather',
      referenceFrame: 'heliocentric',
      timestampUtc: new Date().toISOString(),
      location: { label: 'Heliocentric (Sun-Centered)', lat: 0, lon: 0, tz: 'UTC' },
      houseSystem: 'none',
      viewport: { zoom: 1.0, panX: 0, panY: 0 },
      visibleBodies,
      visibleAspects: createLockedAspects(),
      layers: {
        innerNatalRing: false,
        outerTransitRing: true,
        houseCusps: false,
        degreeLabels: true,
        aspectLines: true,
        crossRingAspects: false,
        patternHighlights: true
      },
      ui: {
        showAspectLines: true,
        showAspectTable: true,
        showBodiesTable: true,
        showControlsDrawer: true,
        showLegend: true,
        compactTable: false
      }
    };
  }

  function formatMotionLabel(motion) {
    if (!motion || typeof motion !== 'object') return '';
    if (motion.motion === 'retrograde') return 'Retrograde (R)';
    if (motion.motion === 'stationary') return 'Slow / Near-Stationary';
    return 'Direct (D)';
  }

  function computeLockedTransitAspects(bodiesMap) {
    const list = Object.values(bodiesMap || {}).filter(
      (b) => b && typeof b.longitudeDeg === 'number' && Number.isFinite(b.longitudeDeg)
    );
    const aspects = [];

    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const rawDiff = Math.abs((((a.longitudeDeg - b.longitudeDeg) % 360) + 360) % 360);
        const sep = rawDiff > 180 ? 360 - rawDiff : rawDiff;

        for (const [aspectId, cfg] of Object.entries(LOCKED_MAJOR_ASPECTS)) {
          const orbDeg = Number(Math.abs(sep - cfg.angle).toFixed(2));
          if (orbDeg <= cfg.orb) {
            aspects.push({
              sourceBodyId: a.id || a.body,
              targetBodyId: b.id || b.body,
              aspectId,
              orbDeg
            });
            break;
          }
        }
      }
    }
    return aspects;
  }

  function normalizeHelioSnapshot(raw, timestampUtc, requestedBodyIds) {
    if (!raw || !raw.ok || !raw.bodies || typeof raw.bodies !== 'object') {
      return {
        ok: false,
        status: (raw && raw.status) || 'HELIOCENTRIC_UNAVAILABLE',
        error: (raw && raw.error) || 'Heliocentric calculation unavailable.',
        referenceFrame: 'heliocentric',
        timestampUtc,
        bodies: {},
        aspects: []
      };
    }

    const activeIds = Array.isArray(requestedBodyIds)
      ? requestedBodyIds
      : DEFAULT_BODIES.map((b) => b.id);

    const bodies = {};
    for (const meta of DEFAULT_BODIES) {
      if (!activeIds.includes(meta.id)) continue;
      const item = raw.bodies[meta.id];
      if (!item || typeof item.longitudeDeg !== 'number' || !Number.isFinite(item.longitudeDeg)) continue;
      bodies[meta.id] = {
        ...item,
        id: meta.id,
        name: meta.name,
        symbol: meta.symbol,
        color: meta.color,
        referenceFrame: 'heliocentric',
        motionLabel: formatMotionLabel(item.motion),
        retrograde: item.motion ? item.motion.motion === 'retrograde' : false
      };
    }

    return {
      ok: true,
      status: raw.status || 'VERIFIED_HELIOCENTRIC_BRIDGE',
      referenceFrame: 'heliocentric',
      timestampUtc: raw.timestampUtc || timestampUtc,
      bodies,
      aspects: computeLockedTransitAspects(bodies)
    };
  }

  function computeChartData(state, customTimestampUtc) {
    const ts = customTimestampUtc || state.timestampUtc || new Date().toISOString();
    const activeBodyIds = DEFAULT_BODIES
      .filter((b) => state.visibleBodies && state.visibleBodies[b.id] !== false)
      .map((b) => b.id);

    const bridge = globalThis.StardustHelioBridge;
    if (!bridge || typeof bridge.getHeliocentricBridgeSnapshot !== 'function') {
      return {
        ok: false,
        status: 'BRIDGE_NOT_LOADED',
        error: 'Heliocentric bridge module is not loaded.',
        referenceFrame: 'heliocentric',
        timestampUtc: ts,
        bodies: {},
        aspects: []
      };
    }

    const raw = bridge.getHeliocentricBridgeSnapshot(
      {
        timestampUtc: ts,
        bodies: activeBodyIds,
        includeMotion: true,
        houseSystem: 'none',
        includeNodes: false,
        includeAsteroids: false
      },
      { allowBridge: true }
    );

    return normalizeHelioSnapshot(raw, ts, activeBodyIds);
  }

  function cloneState(s) {
    return JSON.parse(JSON.stringify(s));
  }

  window.StardustChartState = {
    STORAGE_KEY,
    DEFAULT_BODIES,
    LOCKED_MAJOR_ASPECTS,
    createDefaultState,
    cloneState,
    computeChartData,
    saveState(state) {
      try {
        const sanitized = {
          ...state,
          referenceFrame: 'heliocentric',
          houseSystem: 'none',
          visibleAspects: createLockedAspects(),
          layers: {
            innerNatalRing: false,
            outerTransitRing: true,
            houseCusps: false,
            degreeLabels: true,
            aspectLines: true,
            crossRingAspects: false,
            patternHighlights: true
          }
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
      } catch (_err) {
        // ignore storage quota errors
      }
    },
    loadState() {
      const base = createDefaultState();
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return base;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return base;
        return {
          ...base,
          ...parsed,
          referenceFrame: 'heliocentric',
          houseSystem: 'none',
          visibleBodies: {
            ...base.visibleBodies,
            ...(parsed.visibleBodies || {})
          },
          visibleAspects: createLockedAspects(),
          layers: {
            ...base.layers,
            ...(parsed.layers || {}),
            innerNatalRing: false,
            outerTransitRing: true,
            houseCusps: false,
            aspectLines: true,
            crossRingAspects: false
          },
          ui: {
            ...base.ui,
            ...(parsed.ui || {}),
            showAspectLines: true
          }
        };
      } catch (_err) {
        return base;
      }
    }
  };
})();
