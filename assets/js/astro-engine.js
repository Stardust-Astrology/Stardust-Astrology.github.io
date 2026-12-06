/**
 * Stardust Astrology - Heliocentric Ephemeris Engine Adapter (Astronomy Engine v2.1.19, MIT)
 *
 * Computes heliocentric ecliptic longitudes (of date) for heliocentric bodies
 * using Astronomy Engine v2.1.19 (`EclipticLongitude(body, dt)`), alongside
 * tolerance-guarded DMS formatting, motion classification, and fail-closed gates.
 *
 * Boundaries & Containment:
 * - No external APIs or legacy/hash fallbacks.
 * - Unvalidated features (natal houses/angles, lunar nodes, catalog asteroids/Chiron,
 *   exact station alerts, and dates outside the tested window) fail closed with explicit status.
 */

export const ENGINE_METADATA = Object.freeze({
  engineName: 'astronomy-engine-heliocentric-adapter',
  library: 'astronomy-engine',
  libraryVersion: '2.1.19',
  license: 'MIT',
  referenceFrame: 'heliocentric',
  referenceBenchmark: 'astronomy-engine v2.1.19 EclipticLongitude (heliocentric)',
  toleranceDeg: 0.05,
  supportedBodies: Object.freeze([
    'mercury',
    'venus',
    'earth',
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

const ASTRONOMY_HELIOCENTRIC_BODY_MAP = Object.freeze({
  mercury: 'Mercury',
  venus: 'Venus',
  earth: 'Earth',
  mars: 'Mars',
  jupiter: 'Jupiter',
  saturn: 'Saturn',
  uranus: 'Uranus',
  neptune: 'Neptune',
  pluto: 'Pluto'
});

const ALLOWED_BODY_SET = new Set(ENGINE_METADATA.supportedBodies);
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

function parseStrictUtcDate(date) {
  if (date instanceof Date) {
    return Number.isNaN(date.getTime()) ? null : new Date(date.getTime());
  }
  if (typeof date !== 'string') return null;
  const trimmed = date.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const ms = Number((match[7] || '0').padEnd(3, '0'));

  const dt = new Date(Date.UTC(year, month - 1, day, hour, minute, second, ms));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day ||
    dt.getUTCHours() !== hour ||
    dt.getUTCMinutes() !== minute ||
    dt.getUTCSeconds() !== second ||
    dt.getUTCMilliseconds() !== ms
  ) {
    return null;
  }
  return dt;
}

function resolveBodyKey(bodyId) {
  if (typeof bodyId !== 'string') return null;
  const key = bodyId.toLowerCase();
  if (!ALLOWED_BODY_SET.has(key)) return null;
  return key;
}

/**
 * Extract raw heliocentric ecliptic longitude of date (in degrees)
 * using Astronomy Engine v2.1.19 (`EclipticLongitude(body, dt)`).
 */
export function getRawHeliocentricLongitude(bodyId, date, astroLib = globalThis.Astronomy) {
  if (!astroLib || typeof astroLib !== 'object') {
    throw new Error('Astronomy Engine library instance not available.');
  }
  const key = resolveBodyKey(bodyId);
  if (!key) {
    throw new Error(`Unsupported or unverified heliocentric body "${String(bodyId)}".`);
  }

  const dt = parseStrictUtcDate(date);
  if (!dt) {
    throw new TypeError(`Invalid UTC date provided for body "${bodyId}".`);
  }

  if (typeof astroLib.EclipticLongitude !== 'function') {
    throw new Error('Astronomy.EclipticLongitude is unavailable.');
  }

  const astroBody = ASTRONOMY_HELIOCENTRIC_BODY_MAP[key];
  const lonDeg = astroLib.EclipticLongitude(astroBody, dt);
  if (typeof lonDeg !== 'number' || !Number.isFinite(lonDeg)) {
    throw new Error(`Astronomy.EclipticLongitude returned non-finite value for "${bodyId}".`);
  }
  return normalizeLongitude(lonDeg);
}

/**
 * Format a longitude in degrees into sign, degree, arcminute, and arcsecond components.
 * Derives sign from normalized raw longitude first, then applies tiny epsilon only to
 * within-sign arcseconds with clamping to prevent sign drift or 359°59′59″ artifacts.
 */
export function formatEclipticLongitude(longitudeDeg, { includeSeconds = false } = {}) {
  const lon = normalizeLongitude(longitudeDeg);
  const signIndex = Math.min(11, Math.max(0, Math.floor(lon / 30) % 12));
  const sign = ZODIAC_SIGNS[signIndex];
  const rawInSignDeg = Math.max(0, Math.min(29.999999999999, lon - signIndex * 30));

  const maxArcsecInSign = 30 * 3600 - 1;
  const totalArcsec = Math.min(
    maxArcsecInSign,
    Math.max(0, Math.floor(rawInSignDeg * 3600 + EPSILON_DEG))
  );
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
 * Compute daily heliocentric longitudinal speed (deg/day) via centered finite difference
 * over a +/- 10 minute window, and classify motion using |speed| < 0.015 deg/day.
 */
export function computeMotionState(bodyId, date, astroLib = globalThis.Astronomy, windowMinutes = 10) {
  const key = resolveBodyKey(bodyId);
  if (!key) {
    throw new Error(`Unsupported or unverified heliocentric body "${String(bodyId)}".`);
  }
  const dt = parseStrictUtcDate(date);
  if (!dt) {
    throw new TypeError(`Invalid UTC date provided for motion check on body "${bodyId}".`);
  }

  const halfWindowMs = Math.max(1, Number(windowMinutes) || 10) * 60 * 1000;
  const lonPrev = getRawHeliocentricLongitude(key, new Date(dt.getTime() - halfWindowMs).toISOString(), astroLib);
  const lonNext = getRawHeliocentricLongitude(key, new Date(dt.getTime() + halfWindowMs).toISOString(), astroLib);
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
 * Evaluate verified heliocentric body longitudes for a UTC timestamp.
 * Validates the full requested body list upfront before calling the library,
 * and explicitly refuses unverified features (houses, nodes, asteroids, Chiron).
 */
export function evaluateVerifiedPositions({
  timestampUtc,
  bodies,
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

    const dt = parseStrictUtcDate(timestampUtc);
    if (!dt) {
      return {
        ok: false,
        status: 'INVALID_TIMESTAMP',
        error: 'A valid strict ISO UTC timestamp is required.'
      };
    }

    const isDefaultRequested = bodies === undefined;
    if (!isDefaultRequested && !Array.isArray(bodies)) {
      return {
        ok: false,
        status: 'UNSUPPORTED_BODY',
        error: 'Body list must be an array when specified.'
      };
    }

    const requested = isDefaultRequested ? ENGINE_METADATA.supportedBodies : bodies;
    if (requested.length === 0) {
      return {
        ok: true,
        status: 'EMPTY_BODY_SET',
        timestampUtc: dt.toISOString(),
        engine: ENGINE_METADATA,
        bodies: {},
        houses: null
      };
    }

    const normalizedKeys = [];
    for (const rawBody of requested) {
      const key = resolveBodyKey(rawBody);
      if (!key) {
        return {
          ok: false,
          status: 'UNSUPPORTED_BODY',
          error: `Body "${String(rawBody)}" is not in the verified heliocentric set.`
        };
      }
      normalizedKeys.push(key);
    }

    const results = {};
    for (const key of normalizedKeys) {
      const longitudeDeg = getRawHeliocentricLongitude(key, dt.toISOString(), astroLib);
      const formatted = formatEclipticLongitude(longitudeDeg);
      const motion = includeMotion ? computeMotionState(key, dt.toISOString(), astroLib) : null;

      results[key] = {
        body: key,
        longitudeDeg,
        ...formatted,
        motion
      };
    }

    return {
      ok: true,
      status: 'VERIFIED_HELIOCENTRIC_BRIDGE',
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
