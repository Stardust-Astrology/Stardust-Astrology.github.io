/**
 * Stardust Astrology - Heliocentric Bridge Module Entry Point
 * Loads pinned same-origin Astronomy Engine v2.1.19 (MIT) and connects
 * `astro-engine.js` and `astro-engine-containment.js` cleanly for ES-module
 * consumers without classic-script `export` syntax errors or unverified fallbacks.
 * Also bridges a clean heliocentric adapter API onto `globalThis.StardustHelioBridge`
 * so `space-weather-page.js` and `space-weather-archive.js` can consume it cleanly.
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
  {
    timestampUtc = new Date().toISOString(),
    bodies,
    includeMotion = true,
    houseSystem = null,
    includeNodes = false,
    includeAsteroids = false,
    astroLib = globalThis.Astronomy
  } = {},
  { allowBridge = true } = {}
) {
  const sanitized = sanitizeBridgeRequest({
    timestampUtc,
    bodies,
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
