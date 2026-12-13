'use strict';
// "Düşük kalite" (owner's 2c note, item 4): the choice comes from ?kalite= or the browser's
// storage, "düşük" turns the sun's shadows off and draws the picture at 3/4 size, and the
// TV and the test page both offer the button.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const pub = (rel) => path.join(__dirname, '..', 'public', rel);
const load = (rel) => import(pathToFileURL(pub(rel)).href);

function fakeDocument() {
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {}, width: 10 })), set: (t, k, v) => ((t[k] = v), true) });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
}

test('the quality comes from the address, then the browser, then defaults to high', async () => {
  const { readQuality, saveQuality, pixelRatioFor } = await load('3d/quality.js');
  const kept = new Map();
  globalThis.localStorage = { getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, String(v)) };
  try {
    assert.equal(readQuality(''), 'yuksek');
    saveQuality('dusuk');
    assert.equal(readQuality(''), 'dusuk');
    assert.equal(readQuality('?kalite=yuksek'), 'yuksek');
    assert.equal(readQuality('?kalite=saçma'), 'dusuk');
    assert.equal(pixelRatioFor('yuksek', 1), 1);
    assert.equal(pixelRatioFor('yuksek', 3), 2);
    assert.equal(pixelRatioFor('dusuk', 1), 0.75);
  } finally {
    delete globalThis.localStorage;
  }
});

test('"düşük" turns the shadows off in the renderer and the scene, and back on', async () => {
  fakeDocument();
  const { AsansorScene } = await load('3d/asansor-scene.js');
  const { AsansorGame } = await load('logic/asansor.js');
  const { applyQuality } = await load('3d/quality.js');
  const players = ['stajyer', 'muhasebe'].map((role, i) => ({ id: i + 1, number: i + 1, role }));
  const game = new AsansorGame({ players: [1, 2], seed: 5 });
  const view = new AsansorScene({ game, players, quality: 'dusuk' });
  assert.equal(view.key.castShadow, false);
  const renderer = { shadowMap: { enabled: true }, ratio: 0, setPixelRatio(r) { this.ratio = r; } };
  applyQuality(renderer, view, 'yuksek', 1);
  assert.deepEqual([renderer.shadowMap.enabled, renderer.ratio, view.key.castShadow], [true, 1, true]);
  applyQuality(renderer, view, 'dusuk', 1);
  assert.deepEqual([renderer.shadowMap.enabled, renderer.ratio, view.key.castShadow], [false, 0.75, false]);
  view.dispose();
});

test('the TV and the test page have the quality button', () => {
  assert.match(fs.readFileSync(pub('tv.html'), 'utf8'), /id="btnQuality"/);
  assert.match(fs.readFileSync(pub('tv.js'), 'utf8'), /kk-quality/);
  assert.match(fs.readFileSync(pub('tv-asansor.js'), 'utf8'), /addEventListener\('kk-quality'/);
  assert.match(fs.readFileSync(pub('asansor-testi.html'), 'utf8'), /id="quality"/);
});
