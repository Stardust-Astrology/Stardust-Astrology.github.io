/**
 * Stardust Astrology - Ephemeris Containment & Bridge Gate
 * License: MIT (when backed by Astronomy Engine v2.1.19 for the 10 staged bodies)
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
  engineName: ENGINE_METADATA.engineName,
  engineVersion: ENGINE_METADATA.libraryVersion,
  ephemerisBackend: 'astronomy-engine-v2.1.19-bridge',
  allowedBodies: ENGINE_METADATA.supportedBodies,
  dateWindow: BRIDGE_DATE_WINDOW
});

export const SUPPORTED_CAPABILITIES = Object.freeze({
  sun: true,
  moon: true,
  planets: true,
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

export function isTimestampWithinBridgeWindow(timestampUtc) {
  const dt = timestampUtc instanceof Date ? timestampUtc : new Date(timestampUtc);
  if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) return false;
  const startMs = Date.parse(BRIDGE_DATE_WINDOW.startUtc);
  const endMs = Date.parse(BRIDGE_DATE_WINDOW.endUtc);
  return dt.getTime() >= startMs && dt.getTime() <= endMs;
}

/**
 * Sanitize chart/preset requests so unsupported bodies, nodes, Chiron/asteroids,
 * or houses never slip through via stale presets.
 */
export function sanitizeBridgeRequest(request = {}) {
  const safeReq = request && typeof request === 'object' ? request : {};
  const requestedBodies = Array.isArray(safeReq.bodies)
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
    timestampUtc: safeReq.timestampUtc,
    bodies: filteredBodies,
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
 * for the 10 supported bodies.
 */
export function getVerifiedChartPositions(
  {
    timestampUtc,
    bodies = ENGINE_METADATA.supportedBodies,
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
