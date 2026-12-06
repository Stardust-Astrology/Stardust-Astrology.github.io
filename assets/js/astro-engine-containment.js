/**
 * Stardust Astrology - Ephemeris Containment & Adapter Scaffold
 * License: GNU AGPL-3.0-or-later (when paired with Swiss Ephemeris)
 *
 * Stage 1 Containment:
 * Gates unverified solver outputs, equal-house fallbacks, and hash-generated
 * custom asteroids until backed by a validated Swiss Ephemeris WASM adapter.
 */

export const ASTRO_ENGINE_STATE = Object.freeze({
  verified: false,
  engineName: 'containment-gate',
  engineVersion: '0.1.0-quarantine',
  ephemerisBackend: 'unverified-disabled',
  noticeMessage:
    'Chart calculations are temporarily paused while we upgrade to a verified Swiss Ephemeris engine. Wheel artwork, calendar navigation, Tarot library, and authored Space Weather reports remain active.'
});

/**
 * Supported features gate. Everything unverified defaults to false
 * so broken fallback math is never displayed as authoritative.
 */
export const SUPPORTED_CAPABILITIES = Object.freeze({
  sun: false,
  moon: false,
  planets: false,
  houses: {
    wholeSign: false,
    placidus: false,
    equal: false
  },
  asteroids: false
});

/**
 * Safe wrapper for UI consumers (Live View, Archive, Natal, Bi-Wheel).
 * Returns an explicit unavailable status instead of broken coordinates.
 */
export function getVerifiedChartPositions({ timestampUtc, latitude = null, longitude = null, houseSystem = 'whole-sign' } = {}) {
  if (!ASTRO_ENGINE_STATE.verified) {
    return {
      ok: false,
      status: 'CONTAINED_UNVERIFIED',
      message: ASTRO_ENGINE_STATE.noticeMessage,
      timestampUtc,
      engine: ASTRO_ENGINE_STATE,
      bodies: {},
      houses: null
    };
  }

  throw new Error('Verified ephemeris adapter not yet wired. Keep ASTRO_ENGINE_STATE.verified = false until Stage 2 benchmark passes.');
}

/**
 * Helper to mount the containment banner cleanly on stellarcartography.html
 * without breaking the SVG wheel or calendar UI.
 */
export function applyContainmentBanner(containerSelector = '#chart-status-banner') {
  if (typeof document === 'undefined') return;
  const el = document.querySelector(containerSelector);
  if (!el) return;

  if (!ASTRO_ENGINE_STATE.verified) {
    el.textContent = ASTRO_ENGINE_STATE.noticeMessage;
    el.setAttribute('data-engine-status', 'contained');
    el.hidden = false;
  } else {
    el.hidden = true;
  }
}
