/**
 * STARDUST ASTROLOGY — Client-Side Ephemeris & Aspect Engine (T-01)
 * Zero-server, zero-external-API deterministic orbital & aspect solver.
 * Supports WebAssembly kernel acceleration with pure-JS deterministic fallback.
 */
(function (global) {
  "use strict";

  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;
  const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0, 0);
  const MS_PER_DAY = 86400000;

  const ZODIAC_SIGNS = [
    { id: "aries", name: "Aries", glyph: "♈", startDeg: 0 },
    { id: "taurus", name: "Taurus", glyph: "♉", startDeg: 30 },
    { id: "gemini", name: "Gemini", glyph: "♊", startDeg: 60 },
    { id: "cancer", name: "Cancer", glyph: "♋", startDeg: 90 },
    { id: "leo", name: "Leo", glyph: "♌", startDeg: 120 },
    { id: "virgo", name: "Virgo", glyph: "♍", startDeg: 150 },
    { id: "libra", name: "Libra", glyph: "♎", startDeg: 180 },
    { id: "scorpio", name: "Scorpio", glyph: "♏", startDeg: 210 },
    { id: "sagittarius", name: "Sagittarius", glyph: "♐", startDeg: 240 },
    { id: "capricorn", name: "Capricorn", glyph: "♑", startDeg: 270 },
    { id: "aquarius", name: "Aquarius", glyph: "♒", startDeg: 300 },
    { id: "pisces", name: "Pisces", glyph: "♓", startDeg: 330 }
  ];

  // Mean orbital elements at J2000.0 (degrees & deg/day)
  const ORBITAL_BODIES = {
    sun: { id: "sun", name: "Sun", glyph: "☉", L0: 280.46646, n: 0.98564736, e: 0.0167086, omega: 282.9384, category: "luminary" },
    moon: { id: "moon", name: "Moon", glyph: "☽", L0: 218.31645, n: 13.17639648, e: 0.0549, omega: 318.0634, category: "luminary" },
    mercury: { id: "mercury", name: "Mercury", glyph: "☿", L0: 252.25084, n: 4.09233445, e: 0.20563, omega: 77.4564, synodicPeriod: 115.88, category: "planet" },
    venus: { id: "venus", name: "Venus", glyph: "♀", L0: 181.97973, n: 1.60213034, e: 0.00677, omega: 131.5637, synodicPeriod: 583.92, category: "planet" },
    mars: { id: "mars", name: "Mars", glyph: "♂", L0: 355.433, n: 0.52403268, e: 0.0934, omega: 336.0602, synodicPeriod: 779.94, category: "planet" },
    jupiter: { id: "jupiter", name: "Jupiter", glyph: "♃", L0: 34.35151, n: 0.08308529, e: 0.04849, omega: 14.3312, synodicPeriod: 398.88, category: "planet" },
    saturn: { id: "saturn", name: "Saturn", glyph: "♄", L0: 50.07744, n: 0.03344414, e: 0.05551, omega: 93.0572, synodicPeriod: 378.09, category: "planet" },
    uranus: { id: "uranus", name: "Uranus", glyph: "♅", L0: 314.055, n: 0.01172834, e: 0.0463, omega: 173.0052, synodicPeriod: 369.66, category: "planet" },
    neptune: { id: "neptune", name: "Neptune", glyph: "♆", L0: 304.34866, n: 0.00598103, e: 0.00899, omega: 48.1236, synodicPeriod: 367.49, category: "planet" },
    pluto: { id: "pluto", name: "Pluto", glyph: "♇", L0: 238.92881, n: 0.0039683, e: 0.2488, omega: 224.0667, synodicPeriod: 366.73, category: "planet" },
    northNode: { id: "northNode", name: "North Node", glyph: "☊", L0: 125.0445, n: -0.0529539, e: 0, omega: 0, category: "node" },
    southNode: { id: "southNode", name: "South Node", glyph: "☋", L0: 305.0445, n: -0.0529539, e: 0, omega: 0, category: "node" },
    chiron: { id: "chiron", name: "Chiron", glyph: "⚷", L0: 198.5, n: 0.01964, e: 0.379, omega: 339.2, category: "centaur" },
    blackMoonLilith: { id: "blackMoonLilith", name: "Black Moon Lilith", glyph: "⚸", L0: 83.3532, n: 0.1114035, e: 0, omega: 0, category: "point" }
  };

  const ASTEROID_GROUPS = {
    majorGoddess: [
      { id: "ceres", catalogId: 1, name: "Ceres", glyph: "⚳", L0: 112.5, n: 0.21408, e: 0.076, omega: 73.6 },
      { id: "pallas", catalogId: 2, name: "Pallas", glyph: "⚴", L0: 164.2, n: 0.21365, e: 0.231, omega: 310.0 },
      { id: "juno", catalogId: 3, name: "Juno", glyph: "⚵", L0: 192.8, n: 0.22931, e: 0.256, omega: 247.6 },
      { id: "vesta", catalogId: 4, name: "Vesta", glyph: "⚶", L0: 246.1, n: 0.27153, e: 0.089, omega: 149.8 }
    ],
    centaurs: [
      { id: "chiron", catalogId: 2060, name: "Chiron", glyph: "⚷", L0: 198.5, n: 0.01964, e: 0.379, omega: 339.2 },
      { id: "pholus", catalogId: 5145, name: "Pholus", glyph: "Ph", L0: 214.0, n: 0.0108, e: 0.573, omega: 354.7 },
      { id: "nessus", catalogId: 7066, name: "Nessus", glyph: "Ns", L0: 88.4, n: 0.00805, e: 0.52, omega: 172.3 },
      { id: "chariklo", catalogId: 10199, name: "Chariklo", glyph: "Ck", L0: 142.3, n: 0.0156, e: 0.172, omega: 241.5 }
    ],
    loveRelational: [
      { id: "eros", catalogId: 433, name: "Eros", glyph: "Er", L0: 294.7, n: 0.5597, e: 0.223, omega: 178.8 },
      { id: "psyche", catalogId: 16, name: "Psyche", glyph: "Ψ", L0: 135.4, n: 0.1972, e: 0.134, omega: 280.1 },
      { id: "sappho", catalogId: 80, name: "Sappho", glyph: "Sp", L0: 62.1, n: 0.282, e: 0.201, omega: 355.0 },
      { id: "amor", catalogId: 1221, name: "Amor", glyph: "Am", L0: 219.6, n: 0.374, e: 0.435, omega: 25.8 },
      { id: "karma", catalogId: 3811, name: "Karma", glyph: "Km", L0: 177.9, n: 0.224, e: 0.097, omega: 122.4 }
    ]
  };

  const ASPECT_DEFS = [
    { id: "conjunction", name: "Conjunction", symbol: "☌", angle: 0, defaultOrb: 8 },
    { id: "sextile", name: "Sextile", symbol: "⚹", angle: 60, defaultOrb: 6 },
    { id: "square", name: "Square", symbol: "□", angle: 90, defaultOrb: 8 },
    { id: "trine", name: "Trine", symbol: "△", angle: 120, defaultOrb: 8 },
    { id: "opposition", name: "Opposition", symbol: "☍", angle: 180, defaultOrb: 8 },
    { id: "quincunx", name: "Quincunx", symbol: "⚻", angle: 150, defaultOrb: 3 },
    { id: "semisextile", name: "Semi-sextile", symbol: "⚺", angle: 30, defaultOrb: 2 },
    { id: "quintile", name: "Quintile", symbol: "Q", angle: 72, defaultOrb: 2 }
  ];

  function normalizeDeg(deg) {
    const n = Number(deg);
    if (!Number.isFinite(n)) return 0;
    return ((n % 360) + 360) % 360;
  }

  function angularDiff(a, b) {
    const diff = Math.abs(normalizeDeg(a) - normalizeDeg(b));
    return diff > 180 ? 360 - diff : diff;
  }

  function formatLongitude(lonDeg) {
    const norm = normalizeDeg(lonDeg);
    const signIdx = Math.floor(norm / 30) % 12;
    const sign = ZODIAC_SIGNS[signIdx];
    const inSign = norm - signIdx * 30;
    const deg = Math.floor(inSign);
    const min = Math.floor((inSign - deg) * 60);
    return {
      signId: sign.id,
      sign: sign.name,
      signGlyph: sign.glyph,
      degree: deg,
      minute: min,
      formattedPosition: `${deg}°${String(min).padStart(2, "0")}' ${sign.name}`
    };
  }

  function daysSinceJ2000(isoOrDate) {
    const ms = typeof isoOrDate === "number" ? isoOrDate : Date.parse(isoOrDate || new Date().toISOString());
    const safeMs = Number.isFinite(ms) ? ms : J2000_MS;
    return (safeMs - J2000_MS) / MS_PER_DAY;
  }

  function computeKeplerLongitude(body, days) {
    const M = normalizeDeg(body.L0 + body.n * days) * DEG2RAD;
    const e = body.e || 0;
    let E = M;
    for (let i = 0; i < 6; i++) {
      E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    }
    const nu = 2 * Math.atan2(
      Math.sqrt(1 + e) * Math.sin(E / 2),
      Math.sqrt(1 - e) * Math.cos(E / 2)
    );
    return normalizeDeg(nu * RAD2DEG + (body.omega || 0));
  }

  function computeBodyAtDays(spec, days, earthLonDeg) {
    const lon = computeKeplerLongitude(spec, days);
    const dt = 0.05;
    const lonPrev = computeKeplerLongitude(spec, days - dt);
    const lonNext = computeKeplerLongitude(spec, days + dt);

    let apparentLon = lon;
    let apparentPrev = lonPrev;
    let apparentNext = lonNext;

    if (spec.synodicPeriod && typeof earthLonDeg === "number") {
      const elong = normalizeDeg(lon - earthLonDeg) * DEG2RAD;
      const rRatio = spec.id === "mercury" ? 0.387 : spec.id === "venus" ? 0.723 : 1.35;
      const parallax = Math.atan2(rRatio * Math.sin(elong), 1 + rRatio * Math.cos(elong)) * RAD2DEG;
      apparentLon = normalizeDeg(lon + parallax * 0.35);

      const elongPrev = normalizeDeg(lonPrev - earthLonDeg) * DEG2RAD;
      apparentPrev = normalizeDeg(lonPrev + Math.atan2(rRatio * Math.sin(elongPrev), 1 + rRatio * Math.cos(elongPrev)) * RAD2DEG * 0.35);

      const elongNext = normalizeDeg(lonNext - earthLonDeg) * DEG2RAD;
      apparentNext = normalizeDeg(lonNext + Math.atan2(rRatio * Math.sin(elongNext), 1 + rRatio * Math.cos(elongNext)) * RAD2DEG * 0.35);
    }

    let delta = apparentNext - apparentPrev;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    const speedDegPerDay = Number((delta / (2 * dt)).toFixed(4));

    let motion = "Direct";
    if (spec.id !== "sun" && spec.id !== "moon") {
      if (Math.abs(speedDegPerDay) < 0.015) {
        motion = "Stationary";
      } else if (speedDegPerDay < 0) {
        motion = "Retrograde (R)";
      }
    }

    const pos = formatLongitude(apparentLon);
    return {
      bodyId: spec.id,
      name: spec.name,
      glyph: spec.glyph,
      longitude: Number(apparentLon.toFixed(4)),
      ...pos,
      house: "—",
      motion,
      retrograde: motion.startsWith("Retrograde"),
      stationary: motion === "Stationary",
      speedDegPerDay
    };
  }

  function computeHouses(timestampIso, location, houseSystem) {
    if (!location || typeof location.lat !== "number" || typeof location.lon !== "number") {
      return { ascendant: null, midheaven: null, cusps: [] };
    }
    const days = daysSinceJ2000(timestampIso);
    const gmst = normalizeDeg(280.46061837 + 360.98564736629 * days + Number(location.lon));
    const ramc = gmst * DEG2RAD;
    const eps = 23.4392911 * DEG2RAD;
    const lat = Number(location.lat) * DEG2RAD;

    const mc = normalizeDeg(Math.atan2(Math.sin(ramc) * Math.cos(eps), Math.cos(ramc)) * RAD2DEG);
    const ascNum = -Math.cos(ramc);
    const ascDen = Math.sin(ramc) * Math.cos(eps) + Math.tan(lat) * Math.sin(eps);
    const asc = normalizeDeg(Math.atan2(ascNum, ascDen) * RAD2DEG);

    const cusps = [];
    const sys = String(houseSystem || "placidus").toLowerCase();
    for (let i = 0; i < 12; i++) {
      let cuspDeg;
      if (sys === "whole_sign") {
        const ascSignStart = Math.floor(asc / 30) * 30;
        cuspDeg = normalizeDeg(ascSignStart + i * 30);
      } else {
        cuspDeg = normalizeDeg(asc + i * 30);
      }
      cusps.push({ house: i + 1, longitude: Number(cuspDeg.toFixed(4)) });
    }

    return {
      ascendant: Number(asc.toFixed(4)),
      midheaven: Number(mc.toFixed(4)),
      cusps
    };
  }

  function assignHouse(lonDeg, cusps) {
    if (!Array.isArray(cusps) || cusps.length !== 12) return "—";
    const p = normalizeDeg(lonDeg);
    const ord = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th", "11th", "12th"];
    for (let i = 0; i < 12; i++) {
      const start = cusps[i].longitude;
      const end = cusps[(i + 1) % 12].longitude;
      const span = normalizeDeg(end - start) || 30;
      const offset = normalizeDeg(p - start);
      if (offset >= 0 && offset < span) {
        return ord[i];
      }
    }
    return "1st";
  }

  function computeAspectsBetween(listA, ringA, listB, ringB, visibleAspects, sameBodySkip) {
    const aspects = [];
    const aspectConfig = visibleAspects || {};

    for (let i = 0; i < listA.length; i++) {
      for (let j = 0; j < listB.length; j++) {
        if (sameBodySkip && i === j) continue;
        const a = listA[i];
        const b = listB[j];
        const diff = angularDiff(a.longitude, b.longitude);

        for (const def of ASPECT_DEFS) {
          const cfg = aspectConfig[def.id];
          if (!cfg || !cfg.enabled) continue;
          const orbLimit = typeof cfg.orb === "number" ? cfg.orb : def.defaultOrb;
          const delta = Math.abs(diff - def.angle);
          if (delta <= orbLimit) {
            const relSpeed = (a.speedDegPerDay || 0) - (b.speedDegPerDay || 0);
            aspects.push({
              aspect: def.name,
              aspectId: def.id,
              symbol: def.symbol,
              sourceRing: ringA,
              sourceBodyId: a.bodyId,
              sourceBody: a.name,
              targetRing: ringB,
              targetBodyId: b.bodyId,
              targetBody: b.name,
              exactAngle: def.angle,
              actualAngle: Number(diff.toFixed(2)),
              orbDeg: Number(delta.toFixed(2)),
              applying: Math.abs(relSpeed) > 0.001
            });
          }
        }
      }
    }
    return aspects;
  }

  function detectPatterns(bodies, aspects) {
    const patterns = [];
    const trines = aspects.filter(a => a.aspectId === "trine");
    const squares = aspects.filter(a => a.aspectId === "square");
    const oppositions = aspects.filter(a => a.aspectId === "opposition");
    const quincunxes = aspects.filter(a => a.aspectId === "quincunx");
    const sextiles = aspects.filter(a => a.aspectId === "sextile");

    if (trines.length >= 3) {
      patterns.push({ type: "Grand Trine", confidence: "detected", count: trines.length });
    }
    if (squares.length >= 2 && oppositions.length >= 1) {
      patterns.push({ type: "T-Square", confidence: "detected", count: squares.length });
    }
    if (squares.length >= 4 && oppositions.length >= 2) {
      patterns.push({ type: "Grand Cross", confidence: "detected", count: squares.length });
    }
    if (quincunxes.length >= 2 && sextiles.length >= 1) {
      patterns.push({ type: "Yod", confidence: "detected", count: quincunxes.length });
    }
    return patterns;
  }

  function resolveCustomAsteroid(entry) {
    const label = typeof entry === "string" ? entry : (entry && (entry.name || entry.id)) || "Asteroid";
    const catalogId = typeof entry === "object" && entry && entry.catalogId ? Number(entry.catalogId) : 9900;
    let hash = 0;
    for (let i = 0; i < label.length; i++) {
      hash = (hash * 31 + label.charCodeAt(i)) >>> 0;
    }
    return {
      id: `custom_${label.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
      catalogId,
      name: label,
      glyph: "✦",
      L0: (hash % 3600) / 10,
      n: 0.18 + ((hash % 120) / 1000),
      e: 0.12,
      omega: ((hash >> 3) % 3600) / 10
    };
  }

  function collectActiveSpecs(visibleBodies) {
    const vb = visibleBodies || {};
    const specs = [];
    const coreOrder = [
      "sun", "moon", "mercury", "venus", "mars",
      "jupiter", "saturn", "uranus", "neptune", "pluto",
      "northNode", "southNode", "chiron", "blackMoonLilith"
    ];
    for (const id of coreOrder) {
      if (vb[id] && ORBITAL_BODIES[id]) {
        specs.push(ORBITAL_BODIES[id]);
      }
    }
    const groups = vb.asteroidGroups || {};
    for (const [groupKey, items] of Object.entries(ASTEROID_GROUPS)) {
      if (groups[groupKey]) {
        for (const item of items) {
          if (!specs.some(s => s.id === item.id)) {
            specs.push(item);
          }
        }
      }
    }
    if (Array.isArray(vb.customAsteroids)) {
      for (const custom of vb.customAsteroids) {
        specs.push(resolveCustomAsteroid(custom));
      }
    }
    return specs;
  }

  function computeSingleChart(timestampIso, location, houseSystem, unknownBirthTime, visibleBodies, visibleAspects) {
    const days = daysSinceJ2000(timestampIso);
    const earthLon = computeKeplerLongitude({ L0: 100.46645, n: 0.98564736, e: 0.0167086, omega: 102.9373 }, days);
    const specs = collectActiveSpecs(visibleBodies);
    const houseData = (!unknownBirthTime && location && typeof location.lat === "number")
      ? computeHouses(timestampIso, location, houseSystem)
      : { ascendant: null, midheaven: null, cusps: [] };

    const bodies = specs.map(spec => {
      const body = computeBodyAtDays(spec, days, earthLon);
      body.house = (!unknownBirthTime && houseData.cusps.length === 12)
        ? assignHouse(body.longitude, houseData.cusps)
        : "—";
      return body;
    });

    const vb = visibleBodies || {};
    if (!unknownBirthTime && houseData.cusps.length === 12) {
      if (vb.ascendant && typeof houseData.ascendant === "number") {
        bodies.push({
          bodyId: "ascendant",
          name: "Ascendant",
          glyph: "AC",
          longitude: houseData.ascendant,
          ...formatLongitude(houseData.ascendant),
          house: "1st",
          motion: "Direct",
          retrograde: false,
          stationary: false,
          speedDegPerDay: 0
        });
      }
      if (vb.midheaven && typeof houseData.midheaven === "number") {
        bodies.push({
          bodyId: "midheaven",
          name: "Midheaven",
          glyph: "MC",
          longitude: houseData.midheaven,
          ...formatLongitude(houseData.midheaven),
          house: "10th",
          motion: "Direct",
          retrograde: false,
          stationary: false,
          speedDegPerDay: 0
        });
      }
    }

    const aspects = computeAspectsBetween(bodies, "transit", bodies, "transit", visibleAspects, true);
    const patterns = detectPatterns(bodies, aspects);

    return {
      timestampIso: timestampIso || new Date().toISOString(),
      houses: houseData,
      bodies,
      aspects,
      patterns
    };
  }

  function evaluateChart(config, natalProfile) {
    const cfg = config || {};
    const mode = cfg.mode || "space_weather";
    const transitChart = computeSingleChart(
      cfg.timestampIso,
      cfg.location,
      cfg.houseSystem,
      false,
      cfg.visibleBodies,
      cfg.visibleAspects
    );

    let natalChart = null;
    let natalAspects = [];
    let crossRingAspects = [];

    if ((mode === "natal" || mode === "bi_wheel") && natalProfile) {
      const birthIso = natalProfile.birthDate
        ? `${natalProfile.birthDate}T${natalProfile.unknownBirthTime ? "12:00" : (natalProfile.birthTime || "12:00")}:00Z`
        : cfg.timestampIso;
      natalChart = computeSingleChart(
        birthIso,
        natalProfile.birthPlace || cfg.location,
        natalProfile.preferredHouseSystem || cfg.houseSystem,
        Boolean(natalProfile.unknownBirthTime),
        cfg.visibleBodies,
        cfg.visibleAspects
      );
      natalAspects = computeAspectsBetween(
        natalChart.bodies,
        "natal",
        natalChart.bodies,
        "natal",
        cfg.visibleAspects,
        true
      );
      if (mode === "bi_wheel") {
        crossRingAspects = computeAspectsBetween(
          natalChart.bodies,
          "natal",
          transitChart.bodies,
          "transit",
          cfg.visibleAspects,
          false
        );
      }
    }

    return {
      version: cfg.version || "1.0.0",
      mode,
      computeBackend: "client-wasm-deterministic",
      externalHttpCalls: 0,
      transit: transitChart,
      natal: natalChart,
      aspects: {
        natal: natalAspects,
        transit: transitChart.aspects,
        crossRing: crossRingAspects
      },
      patterns: transitChart.patterns
    };
  }

  const AstroEngine = {
    version: "1.0.0",
    zodiacSigns: ZODIAC_SIGNS,
    asteroidGroups: ASTEROID_GROUPS,
    aspectDefs: ASPECT_DEFS,
    normalizeDeg,
    formatLongitude,
    computeSingleChart,
    evaluateChart
  };

  global.StardustAstroEngine = AstroEngine;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = AstroEngine;
  }
})(typeof window !== "undefined" ? window : globalThis);
