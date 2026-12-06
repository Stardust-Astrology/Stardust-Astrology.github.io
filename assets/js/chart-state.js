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

  const STORAGE_KEY = 'stardust_space_weather_state_v1';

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
      visibleAspects: {
        conjunction: { enabled: true, orb: 6 },
        sextile: { enabled: true, orb: 4 },
        square: { enabled: true, orb: 5 },
        trine: { enabled: true, orb: 6 },
        opposition: { enabled: true, orb: 6 }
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
    for (const id of activeIds) {
      const item = raw.bodies[id];
      if (!item || typeof item.longitudeDeg !== 'number' || !Number.isFinite(item.longitudeDeg)) continue;
      bodies[id] = {
        ...item,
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
      aspects: []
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
    createDefaultState,
    cloneState,
    computeChartData,
    saveState(state) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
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
          visibleAspects: {
            ...base.visibleAspects,
            ...(parsed.visibleAspects || {})
          },
          ui: {
            ...base.ui,
            ...(parsed.ui || {})
          }
        };
      } catch (_err) {
        return base;
      }
    }
  };
})();
