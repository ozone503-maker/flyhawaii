// Desktop cockpit "bubble dome" view (pure math, easy to test).
// On a wide non-touch window the cockpit camera keeps the phone framing in the middle
// (a portrait strip) and the extra width becomes side windows: the same world, just wider.
// The console lights under the strip react to the fight.

export const PHONE_RATIO = 9 / 19.5;   // width / height of the phone strip
export const DOME_BASE_VFOV = 76;      // vertical FOV of the phone cockpit view (degrees)
export const DOME_MAX_HFOV = 120;      // never stretch the side windows past this (degrees)
export const NEAR_RANGE = 25;          // world units (100 m each): mantis craft this close light the console
export const HURT_SECS = 0.9;          // how long a hit flashes the console
export const PIP_COUNT = 7;

const DEG = Math.PI / 180;

/** Dome layout is for wide, non-touch windows. */
export function domeLayout(width, height, touch = false) {
  if (touch || !(width > 0) || !(height > 0)) return false;
  return width >= 900 && width / height >= 1.3;
}

/** Width in pixels of the phone-shaped center strip. */
export function stripWidth(width, height) {
  return Math.min(width, Math.round(height * PHONE_RATIO));
}

/** Horizontal FOV in degrees for a vertical FOV and aspect ratio. */
export function horizontalFov(vfov, aspect) {
  return 2 * Math.atan(Math.tan(vfov * DEG / 2) * aspect) / DEG;
}

/**
 * Vertical FOV for the dome camera. The center strip keeps the phone's vertical framing,
 * so the strip looks like the phone game. Very wide windows get a slightly smaller
 * vertical FOV so the side windows do not stretch past DOME_MAX_HFOV.
 */
export function domeVerticalFov(aspect, base = DOME_BASE_VFOV, maxH = DOME_MAX_HFOV) {
  if (!(aspect > 0)) return base;
  if (horizontalFov(base, aspect) <= maxH) return base;
  return 2 * Math.atan(Math.tan(maxH * DEG / 2) / aspect) / DEG;
}

/** 0 when far, 1 when on top of you. */
export function threatLevel(dist, range = NEAR_RANGE) {
  if (!Number.isFinite(dist) || dist >= range) return 0;
  return 1 - Math.max(0, dist) / range;
}

/** 1 right after a hit, fading to 0 over HURT_SECS. `age` is seconds since the hit. */
export function hurtGlow(age, secs = HURT_SECS) {
  if (!Number.isFinite(age) || age < 0 || age >= secs) return 0;
  return 1 - age / secs;
}

/**
 * Console light strip. Returns { tone, levels } where levels[i] is 0..1 for each pip.
 * A hit flashes every pip in the hurt tone. Otherwise a nearby mantis lights the pips
 * from the middle outward in the near tone. With nothing going on the pips idle dim.
 * `steady` turns the hit flash into a fixed level (for reduced motion).
 */
export function lightPips(threat = 0, hurt = 0, count = PIP_COUNT, steady = false) {
  const levels = new Array(count).fill(0);
  if (hurt > 0) {
    const lv = steady ? 0.6 : Math.min(1, hurt);
    return { tone: 'hurt', levels: levels.fill(lv) };
  }
  if (threat > 0) {
    const mid = (count - 1) / 2;
    const lit = Math.max(1, Math.round(threat * count));
    const order = [...levels.keys()].sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b);
    for (let k = 0; k < lit && k < count; k++) levels[order[k]] = 1;
    return { tone: 'near', levels };
  }
  return { tone: 'idle', levels };
}
