/**
 * Stardust Astrology - Heliocentric Ephemeris Containment & Bridge Gate
 * License: MIT (when backed by Astronomy Engine v2.1.19 for heliocentric bodies)
 *
 * Keeps unverified solver outputs, natal houses/angles, lunar nodes, catalog
 * asteroids/Chiron, and out-of-window dates strictly fail-closed until verified.
 */

import { ENGINE_METADATA, evaluateVerifiedPositions } from './astro-engine.js';

export const BRIDGE_DATE_WINDOW = Object.freeze({
  startUtc: '2025-01-01T00:00:00Z',
  endUtc: '2028-12-31T23:59:59Z',
  label: '2025-2028'
});

export const ASTRO_ENGINE_STATE = Object.freeze({
  verified: false,
  referenceFrame: 'heliocentric',
  engineName: ENGINE_METADATA.engineName,
  engineVersion: ENGINE_METADATA.libraryVersion,
  ephemerisBackend: 'astronomy-engine-v2.1.19-heliocentric-bridge',
  allowedBodies: ENGINE_METADATA.supportedBodies,
  dateWindow: BRIDGE_DATE_WINDOW
});

export const SUPPORTED_CAPABILITIES = Object.freeze({
  referenceFrame: 'heliocentric',
  planetsAndEarth: true,
  pluto: true,
  houses: {
    wholeSign: false,
    placidus: false,
    equal: false
  },
  lunarNodes: false,
  asteroids: false,
  chiron: false
});

function parseStrictUtcMs(timestampUtc) {
  if (typeof timestampUtc !== 'string') return NaN;
  const trimmed = timestampUtc.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/.exec(trimmed);
  if (!match) return NaN;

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
    return NaN;
  }
  return dt.getTime();
}

export function isTimestampWithinBridgeWindow(timestampUtc) {
  const tsMs = parseStrictUtcMs(timestampUtc);
  if (!Number.isFinite(tsMs)) return false;
  const startMs = Date.parse(BRIDGE_DATE_WINDOW.startUtc);
  const endMs = Date.parse(BRIDGE_DATE_WINDOW.endUtc);
  return tsMs >= startMs && tsMs <= endMs;
}

/**
 * Sanitize chart/preset requests so unsupported bodies, nodes, Chiron/asteroids,
 * or houses never slip through via stale presets. Rejects malformed non-array
 * body lists and preserves explicit empty arrays.
 */
export function sanitizeBridgeRequest(request = {}) {
  const safeReq = request && typeof request === 'object' ? request : {};
  const hasBodiesField = Object.prototype.hasOwnProperty.call(safeReq, 'bodies');
  const isExplicitArray = Array.isArray(safeReq.bodies);

  if (hasBodiesField && !isExplicitArray) {
    return {
      ok: false,
      status: 'INVALID_BODY_LIST',
      timestampUtc: safeReq.timestampUtc,
      bodies: [],
      hadExplicitBodyList: true,
      rejectedBodies: [String(safeReq.bodies)],
      includeMotion: safeReq.includeMotion !== false,
      houseSystem: 'none',
      includeNodes: false,
      includeAsteroids: false
    };
  }

  const requestedBodies = isExplicitArray
    ? safeReq.bodies
    : ENGINE_METADATA.supportedBodies;

  const allowedSet = new Set(ENGINE_METADATA.supportedBodies);
  const filteredBodies = [];
  const rejectedBodies = [];

  for (const rawBody of requestedBodies) {
    if (typeof rawBody !== 'string') {
      rejectedBodies.push(String(rawBody));
      continue;
    }
    const key = rawBody.toLowerCase();
    if (allowedSet.has(key)) {
      filteredBodies.push(key);
    } else {
      rejectedBodies.push(key);
    }
  }

  return {
    ok: true,
    status: 'SANITIZED',
    timestampUtc: safeReq.timestampUtc,
    bodies: isExplicitArray ? filteredBodies : ENGINE_METADATA.supportedBodies.slice(),
    hadExplicitBodyList: isExplicitArray,
    rejectedBodies,
    includeMotion: safeReq.includeMotion !== false,
    houseSystem: 'none',
    includeNodes: false,
    includeAsteroids: false
  };
}

/**
 * Safe wrapper for UI consumers (Live View, Archive, Natal, Bi-Wheel).
 * Fails closed unless enabled and within the verified 2025-2028 bridge window
 * for the supported heliocentric bodies.
 */
export function getVerifiedChartPositions(
  {
    timestampUtc,
    bodies,
    includeMotion = true,
    houseSystem = null,
    includeNodes = false,
    includeAsteroids = false,
    astroLib = globalThis.Astronomy
  } = {},
  { allowBridge = false } = {}
) {
  if (!ASTRO_ENGINE_STATE.verified && !allowBridge) {
    return {
      ok: false,
      status: 'CONTAINED_UNVERIFIED',
      timestampUtc,
      engine: ASTRO_ENGINE_STATE,
      bodies: {},
      houses: null
    };
  }

  if (!isTimestampWithinBridgeWindow(timestampUtc)) {
    return {
      ok: false,
      status: 'OUT_OF_BRIDGE_WINDOW',
      error: `Timestamp outside verified ${BRIDGE_DATE_WINDOW.label} bridge window.`,
      timestampUtc,
      engine: ASTRO_ENGINE_STATE,
      bodies: {},
      houses: null
    };
  }

  return evaluateVerifiedPositions({
    timestampUtc,
    bodies,
    includeMotion,
    houseSystem,
    includeNodes,
    includeAsteroids,
    astroLib
  });
}
