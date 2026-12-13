// Graphics quality for the 3D screens: "yüksek" (shadows, sharp picture) or "düşük" (no
// shadows, the picture drawn at 3/4 size and stretched). The choice is kept in the browser
// (localStorage 'kk.kalite'); ?kalite=dusuk or ?kalite=yuksek in the address overrides it.
// The TV's "Kalite" button (tv.js) and the test page's button both change it.

export const KEY = 'kk.kalite';
export const QUALITY = {
  yuksek: { name: 'Yüksek', shadows: true, scale: 1 },
  dusuk: { name: 'Düşük', shadows: false, scale: 0.75 },
};

export function readQuality(search = globalThis.location ? location.search : '') {
  const asked = new URLSearchParams(search).get('kalite');
  if (asked in QUALITY) return asked;
  try {
    const kept = globalThis.localStorage && localStorage.getItem(KEY);
    if (kept in QUALITY) return kept;
  } catch {
    // storage blocked: use the default
  }
  return 'yuksek';
}

export function saveQuality(q) {
  try {
    localStorage.setItem(KEY, q);
  } catch {
    // storage blocked: the choice lasts until the page closes
  }
}

/** Pixel ratio for a quality: at most 2, and 3/4 of the screen's on "düşük". */
export function pixelRatioFor(q, devicePixelRatio = 1) {
  return Math.min(devicePixelRatio, 2) * QUALITY[q].scale;
}

/** Applies a quality to a renderer and (if there is one) the scene it draws. */
export function applyQuality(renderer, view, q, devicePixelRatio = globalThis.devicePixelRatio || 1) {
  const preset = QUALITY[q];
  renderer.shadowMap.enabled = preset.shadows;
  renderer.setPixelRatio(pixelRatioFor(q, devicePixelRatio));
  if (view) view.setQuality(q);
}
