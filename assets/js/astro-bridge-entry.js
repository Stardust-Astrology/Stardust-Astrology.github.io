/**
 * Stardust Astrology - Heliocentric Bridge Module Entry Point
 * Loads pinned same-origin Astronomy Engine v2.1.19 (MIT) and connects
 * `astro-engine.js` and `astro-engine-containment.js` cleanly for ES-module
 * consumers without classic-script `export` syntax errors or unverified fallbacks.
 * Preserves whether `bodies` was actually supplied vs. omitted so default requests
 * stay valid while explicit non-array body lists fail with INVALID_BODY_LIST.
 */

import './astronomy.browser.min.js';
import {
  ENGINE_METADATA,
  ZODIAC_SIGNS,
  normalizeLongitude,
  wrappedAngleDiffDeg,
  getRawHeliocentricLongitude,
  formatEclipticLongitude,
  computeMotionState,
  evaluateVerifiedPositions
} from './astro-engine.js';
import {
  BRIDGE_DATE_WINDOW,
  ASTRO_ENGINE_STATE,
  SUPPORTED_CAPABILITIES,
  isTimestampWithinBridgeWindow,
  sanitizeBridgeRequest,
  getVerifiedChartPositions
} from './astro-engine-containment.js';

export function getHeliocentricBridgeSnapshot(
  request = {},
  { allowBridge = true } = {}
) {
  const safeReq = request && typeof request === 'object' ? request : {};
  const hasBodiesProp = Object.prototype.hasOwnProperty.call(safeReq, 'bodies') && safeReq.bodies !== undefined;
  const timestampUtc = safeReq.timestampUtc || new Date().toISOString();
  const includeMotion = safeReq.includeMotion !== false;
  const houseSystem = safeReq.houseSystem ?? null;
  const includeNodes = Boolean(safeReq.includeNodes);
  const includeAsteroids = Boolean(safeReq.includeAsteroids);
  const astroLib = safeReq.astroLib !== undefined ? safeReq.astroLib : globalThis.Astronomy;

  const sanitized = sanitizeBridgeRequest({
    timestampUtc,
    ...(hasBodiesProp ? { bodies: safeReq.bodies } : {}),
    includeMotion,
    houseSystem,
    includeNodes,
    includeAsteroids
  });

  if (sanitized.ok === false) {
    return {
      ok: false,
      status: sanitized.status || 'INVALID_BODY_LIST',
      referenceFrame: 'heliocentric',
      timestampUtc,
      engine: ASTRO_ENGINE_STATE,
      bodies: {},
      houses: null
    };
  }

  const evalBodies = sanitized.hadExplicitBodyList ? sanitized.bodies : undefined;
  return getVerifiedChartPositions(
    {
      timestampUtc,
      bodies: evalBodies,
      includeMotion: sanitized.includeMotion,
      houseSystem,
      includeNodes,
      includeAsteroids,
      astroLib
    },
    { allowBridge }
  );
}

const bridgeApi = Object.freeze({
  referenceFrame: 'heliocentric',
  ENGINE_METADATA,
  BRIDGE_DATE_WINDOW,
  ASTRO_ENGINE_STATE,
  SUPPORTED_CAPABILITIES,
  getHeliocentricBridgeSnapshot,
  getVerifiedChartPositions,
  evaluateVerifiedPositions,
  sanitizeBridgeRequest,
  isTimestampWithinBridgeWindow,
  formatEclipticLongitude,
  computeMotionState
});

globalThis.StardustHelioBridge = bridgeApi;

export {
  ENGINE_METADATA,
  ZODIAC_SIGNS,
  normalizeLongitude,
  wrappedAngleDiffDeg,
  getRawHeliocentricLongitude,
  formatEclipticLongitude,
  computeMotionState,
  evaluateVerifiedPositions,
  BRIDGE_DATE_WINDOW,
  ASTRO_ENGINE_STATE,
  SUPPORTED_CAPABILITIES,
  isTimestampWithinBridgeWindow,
  sanitizeBridgeRequest,
  getVerifiedChartPositions
};
