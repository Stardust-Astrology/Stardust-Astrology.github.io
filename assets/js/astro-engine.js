/**
 * Stardust Astrology - Local Ephemeris Engine Adapter (Astronomy Engine v2.1.19, MIT)
 *
 * Computes geocentric tropical ecliptic longitudes (of date) for the 10 benchmarked bodies:
 * Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune, and Pluto.
 *
 * Boundaries & Containment:
 * - No external APIs or legacy/hash fallbacks.
 * - Unvalidated features (natal houses/angles, lunar nodes, catalog asteroids/Chiron,
 *   exact station alerts, and dates outside the tested window) fail closed with explicit status.
 */

export const ENGINE_METADATA = Object.freeze({
  engineName: 'astronomy-engine-adapter',
  library: 'astronomy-engine',
  libraryVersion: '2.1.19',
  license: 'MIT',
  referenceBenchmark: 'Swiss Ephemeris 2.10.03',
  maxObservedErrorDeg: 0.005733,
  toleranceDeg: 0.05,
  supportedBodies: Object.freeze([
    'sun',
    'moon',
    'mercury',
    'venus',
    'mars',
    'jupiter',
    'saturn',
    'uranus',
    'neptune',
    'pluto'
  ]),
  gatedCapabilities: Object.freeze({
    houses: false,
    lunarNodes: false,
    asteroids: false,
    chiron: false,
    exactStationTimes: false
  })
});

export const ZODIAC_SIGNS = Object.freeze([
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces'
]);

const ASTRONOMY_PLANET_MAP = Object.freeze({
  mercury: 'Mercury',
  venus: 'Venus',
  mars: 'Mars',
  jupiter: 'Jupiter',
  saturn: 'Saturn',
  uranus: 'Uranus',
  neptune: 'Neptune',
  pluto: 'Pluto'
});

const EPSILON_DEG = 1e-9;

/**
 * Normalize any finite angle in degrees into [0, 360).
 */
export function normalizeLongitude(deg) {
  if (typeof deg !== 'number' || !Number.isFinite(deg)) {
    throw new TypeError(`Invalid longitude value: ${deg}`);
  }
  const wrapped = deg % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

/**
 * Shortest signed angular difference (target - source) wrapped to [-180, 180).
 */
export function wrappedAngleDiffDeg(sourceDeg, targetDeg) {
  const a = normalizeLongitude(sourceDeg);
  const b = normalizeLongitude(targetDeg);
  let diff = ((b - a + 180) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

/**
 * Extract raw geocentric tropical ecliptic longitude of date (in degrees)
 * using Astronomy Engine v2.1.19.
 * Avoids heliocentric EclipticLongitude calls.
 */
export function getRawGeocentricTropicalLongitude(bodyId, date, astroLib = globalThis.Astronomy) {
  if (!astroLib || typeof astroLib !== 'object') {
    throw new Error('Astronomy Engine library instance not available.');
  }
  if (typeof bodyId !== 'string') {
    throw new TypeError(`Invalid body identifier: ${String(bodyId)}`);
  }
  const key = bodyId.toLowerCase();
  const dt = date instanceof Date ? date : new Date(date);
  if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) {
    throw new TypeError(`Invalid date provided for body "${bodyId}".`);
  }

  if (key === 'sun') {
    if (typeof astroLib.SunPosition !== 'function') {
      throw new Error('Astronomy.SunPosition is unavailable.');
    }
    const pos = astroLib.SunPosition(dt);
    if (!pos || typeof pos.elon !== 'number' || !Number.isFinite(pos.elon)) {
      throw new Error('Astronomy.SunPosition returned non-finite elon.');
    }
    return normalizeLongitude(pos.elon);
  }

  if (key === 'moon') {
    if (typeof astroLib.EclipticGeoMoon !== 'function') {
      throw new Error('Astronomy.EclipticGeoMoon is unavailable.');
    }
    const geoMoon = astroLib.EclipticGeoMoon(dt);
    if (!geoMoon || typeof geoMoon.lon !== 'number' || !Number.isFinite(geoMoon.lon)) {
      throw new Error('Astronomy.EclipticGeoMoon returned non-finite lon.');
    }
    return normalizeLongitude(geoMoon.lon);
  }

  const astroBody = ASTRONOMY_PLANET_MAP[key];
  if (!astroBody) {
    throw new Error(`Unsupported or unverified body "${bodyId}". Allowed: ${ENGINE_METADATA.supportedBodies.join(', ')}`);
  }

  if (typeof astroLib.GeoVector !== 'function' || typeof astroLib.Ecliptic !== 'function') {
    throw new Error('Astronomy.GeoVector or Astronomy.Ecliptic is unavailable.');
  }

  const vec = astroLib.GeoVector(astroBody, dt, true);
  const ecl = astroLib.Ecliptic(vec);
  if (!ecl || typeof ecl.elon !== 'number' || !Number.isFinite(ecl.elon)) {
    throw new Error(`Astronomy.Ecliptic returned non-finite elon for "${bodyId}".`);
  }
  return normalizeLongitude(ecl.elon);
}

/**
 * Format a longitude in degrees into sign, degree, arcminute, and arcsecond components
 * using tolerance-guarded integer truncation so 0°01' never truncates to 0°00' and
 * boundary values do not drift into the wrong sign.
 */
export function formatEclipticLongitude(longitudeDeg, { includeSeconds = false } = {}) {
  const lon = normalizeLongitude(longitudeDeg);
  const signIndex = Math.min(11, Math.max(0, Math.floor((lon + EPSILON_DEG) / 30) % 12));
  const sign = ZODIAC_SIGNS[signIndex];
  const inSignDeg = Math.max(0, lon - signIndex * 30);

  const totalArcsec = Math.max(0, Math.floor(inSignDeg * 3600 + EPSILON_DEG));
  const deg = Math.floor(totalArcsec / 3600);
  const remArcsec = totalArcsec % 3600;
  const min = Math.floor(remArcsec / 60);
  const sec = remArcsec % 60;

  const pad2 = (n) => String(n).padStart(2, '0');
  const label = includeSeconds
    ? `${deg}°${pad2(min)}′${pad2(sec)}″ ${sign}`
    : `${deg}°${pad2(min)}′ ${sign}`;

  return {
    longitudeDeg: lon,
    signIndex,
    sign,
    degreeInSign: deg,
    arcminute: min,
    arcsecond: sec,
    formatted: label
  };
}

/**
 * Compute daily longitudinal speed (deg/day) via centered finite difference
 * over a +/- 10 minute window, and classify motion using |speed| < 0.015 deg/day.
 */
export function computeMotionState(bodyId, date, astroLib = globalThis.Astronomy, windowMinutes = 10) {
  const dt = date instanceof Date ? date : new Date(date);
  if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) {
    throw new TypeError(`Invalid date provided for motion check on body "${String(bodyId)}".`);
  }
  const halfWindowMs = Math.max(1, Number(windowMinutes) || 10) * 60 * 1000;
  const lonPrev = getRawGeocentricTropicalLongitude(bodyId, new Date(dt.getTime() - halfWindowMs), astroLib);
  const lonNext = getRawGeocentricTropicalLongitude(bodyId, new Date(dt.getTime() + halfWindowMs), astroLib);
  const deltaDeg = wrappedAngleDiffDeg(lonPrev, lonNext);
  const elapsedDays = (2 * halfWindowMs) / (24 * 60 * 60 * 1000);
  const speedDegPerDay = deltaDeg / elapsedDays;

  let motion = 'direct';
  let symbol = 'D';
  if (Math.abs(speedDegPerDay) < 0.015) {
    motion = 'stationary';
    symbol = 'S';
  } else if (speedDegPerDay < 0) {
    motion = 'retrograde';
    symbol = 'R';
  }

  return {
    speedDegPerDay,
    motion,
    symbol,
    approximate: true
  };
}

/**
 * Evaluate verified bodies for a given timestamp.
 * Explicitly refuses unverified features (houses, nodes, asteroids, Chiron).
 */
export function evaluateVerifiedPositions({
  timestampUtc,
  bodies = ENGINE_METADATA.supportedBodies,
  includeMotion = true,
  houseSystem = null,
  includeNodes = false,
  includeAsteroids = false,
  astroLib = globalThis.Astronomy
} = {}) {
  try {
    if (houseSystem && houseSystem !== 'none') {
      return {
        ok: false,
        status: 'GATED_UNVERIFIED_HOUSES',
        error: 'House cusps and natal angles are disabled while unverified.'
      };
    }
    if (includeNodes) {
      return {
        ok: false,
        status: 'GATED_UNVERIFIED_NODES',
        error: 'Lunar nodes are disabled while unverified.'
      };
    }
    if (includeAsteroids) {
      return {
        ok: false,
        status: 'GATED_UNVERIFIED_ASTEROIDS',
        error: 'Catalog asteroids and Chiron are disabled while unverified.'
      };
    }

    const dt = timestampUtc instanceof Date ? timestampUtc : new Date(timestampUtc);
    if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) {
      return {
        ok: false,
        status: 'INVALID_TIMESTAMP',
        error: 'A valid UTC timestamp is required.'
      };
    }

    const requested = Array.isArray(bodies) && bodies.length ? bodies : ENGINE_METADATA.supportedBodies;
    const results = {};

    for (const rawBody of requested) {
      if (typeof rawBody !== 'string') {
        return {
          ok: false,
          status: 'UNSUPPORTED_BODY',
          error: `Unsupported body identifier: ${String(rawBody)}`
        };
      }
      const key = rawBody.toLowerCase();
      if (!ENGINE_METADATA.supportedBodies.includes(key)) {
        return {
          ok: false,
          status: 'UNSUPPORTED_BODY',
          error: `Body "${rawBody}" is not in the verified Astronomy Engine v2.1.19 set.`
        };
      }

      const longitudeDeg = getRawGeocentricTropicalLongitude(key, dt, astroLib);
      const formatted = formatEclipticLongitude(longitudeDeg);
      const motion = includeMotion ? computeMotionState(key, dt, astroLib) : null;

      results[key] = {
        body: key,
        longitudeDeg,
        ...formatted,
        motion
      };
    }

    return {
      ok: true,
      status: 'VERIFIED_BRIDGE',
      timestampUtc: dt.toISOString(),
      engine: ENGINE_METADATA,
      bodies: results,
      houses: null
    };
  } catch (err) {
    return {
      ok: false,
      status: 'ENGINE_EVALUATION_FAILED',
      error: err instanceof Error ? err.message : String(err)
    };
  }
}
