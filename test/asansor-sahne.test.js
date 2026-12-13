'use strict';
// Asansör Kavgası TV scene (Step 2c): the 3D scene follows whole bot matches without a
// browser (canvases are faked), keeps every standing player on screen, lets dropped tiles
// and fallen players go, and frees what it made. The test page and its modules are served.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { startServer } = require('./helpers');

const load = (rel) => import(pathToFileURL(path.join(__dirname, '..', 'public', rel)).href);

// Just enough of a 2D canvas for the painted textures: every call is accepted and ignored.
function fakeDocument() {
  const ctx = new Proxy(
    {},
    {
      get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {}, width: 10 })),
      set: (t, k, v) => ((t[k] = v), true),
    }
  );
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
}

const PLAYERS = ['stajyer', 'muhasebe', 'itci', 'satisci'].map((role, i) => ({ id: i + 1, number: i + 1, role }));

test('the TV scene follows whole bot matches and keeps standing players on screen', async () => {
  fakeDocument();
  const THREE = await load('vendor/three/three.module.js');
  const { AsansorScene } = await load('3d/asansor-scene.js');
  const { AsansorGame, STEP, TILE } = await load('logic/asansor.js');
  const { Bot } = await load('logic/bot.js');
  const v = new THREE.Vector3();
  let worstSide = 0;
  let lowestFeet = 0;
  let highestHead = 0;
  const dists = [];
  for (const seed of [3, 7, 12, 21]) {
    const game = new AsansorGame({ players: PLAYERS.map((p) => p.id), seed });
    const bots = PLAYERS.map((p, i) => new Bot(game, p.id, { seed: seed + i, skill: 0.55 + i * 0.1 }));
    const view = new AsansorScene({ game, players: PLAYERS });
    view.resize(1920, 1080);
    let after = 0;
    while (after < 3 / STEP) {
      for (const b of bots) game.setInput(b.id, b.update(STEP));
      game.advance(STEP);
      view.handle(game.drainEvents());
      view.update(STEP);
      if (game.phase === 'end') after++;
      // Measure once the intro move has settled, while the fight is on.
      if (game.phase !== 'fight' || game.fightTime < 1) continue;
      view.camera.updateMatrixWorld();
      dists.push(view.camDist);
      for (const b of game.bodies) {
        if (b.state !== 'stand') continue;
        const a = view.actor(b.id);
        v.set(b.x, 0, b.z).project(view.camera);
        worstSide = Math.max(worstSide, Math.abs(v.x));
        lowestFeet = Math.min(lowestFeet, v.y);
        v.set(b.x, a.ch.height, b.z).project(view.camera);
        worstSide = Math.max(worstSide, Math.abs(v.x));
        highestHead = Math.max(highestHead, v.y);
      }
    }
    // Dropped tiles have fallen away, fallen players are hidden, the winner still shows.
    for (const tile of view.floor.tiles) {
      if (tile.t.state === TILE.GONE && game.time - tile.t.fallAt > 2) assert.ok(tile.mesh.position.y < -20 || !tile.mesh.visible, `seed ${seed}: tile ${tile.t.i} is still up`);
      if (tile.t.state === TILE.SOLID) assert.equal(tile.mesh.position.y, -0.13, `seed ${seed}: solid tile ${tile.t.i} moved`);
      if (tile.t.state === TILE.WARN) assert.ok(Math.abs(tile.mesh.position.y + 0.13) < 0.02, `seed ${seed}: shaking tile ${tile.t.i} left its place`);
    }
    // The tiles draw as copies in a few instanced meshes: one copy per tile still on screen,
    // each where its own transform says, and the storeys as one copy per shaft segment.
    const L = view.floor.layers;
    const layers = [...L.solid, L.warn, L.fall];
    const copies = layers.reduce((n, m) => n + m.count, 0);
    assert.equal(copies, view.floor.tiles.filter((x) => !x.gone).length, `seed ${seed}: tile copies`);
    const mat = new THREE.Matrix4();
    const shaking = view.floor.tiles.filter((x) => x.t.state === TILE.WARN);
    shaking.forEach((x, k) => {
      L.warn.getMatrixAt(k, mat);
      assert.ok(mat.elements.every((e, j) => Math.abs(e - x.mesh.matrix.elements[j]) < 1e-5), `seed ${seed}: shaking tile ${x.t.i} drawn elsewhere`);
    });
    for (const m of layers) assert.equal(m.children[0].count, m.count, `seed ${seed}: ink hull copies`);
    assert.equal(view.shaft.storeys.count, view.shaft.segments.length, `seed ${seed}: storey copies`);
    for (const a of view.actors) assert.equal(a.ch.root.visible, a.body.state !== 'out', `seed ${seed}: player ${a.body.id}`);
    // The floor number the HUD shows is the plate the winner shot shows (owner's 2c note:
    // the HUD said "Kat 10" over a "KAT 9" plate).
    view.camera.updateMatrixWorld();
    const shown = view.currentFloor();
    const seg = view.shaft.segments.find((x) => x.userData.floor === shown);
    assert.ok(seg, `seed ${seed}: no plate for floor ${shown}`);
    seg.updateMatrixWorld(true);
    const plate = seg.children.find((c) => c.geometry && c.geometry.type === 'PlaneGeometry');
    plate.getWorldPosition(v);
    assert.ok(v.y <= 0, `seed ${seed}: floor ${shown} plate is above the lift floor`);
    v.project(view.camera);
    assert.ok(Math.abs(v.x) < 1 && Math.abs(v.y) < 1, `seed ${seed}: plate ${shown} is not in the winner shot (${v.x.toFixed(2)}, ${v.y.toFixed(2)})`);
    assert.ok(shown >= 3, `seed ${seed}: the lift starts at floor 3 and only climbs`);
    assert.ok(view.effects.items.length < 40, `seed ${seed}: ${view.effects.items.length} effects left over`);
    view.dispose();
  }
  // NDC: -1..1 across, -1 (bottom) .. 1 (top). The player cards cover the bottom ~11%
  // of the TV (below -0.78), the title card only the top-left corner.
  assert.ok(worstSide < 0.95, `a standing player reached x ${worstSide.toFixed(2)}`);
  assert.ok(lowestFeet > -0.78, `a standing player's feet went down to y ${lowestFeet.toFixed(2)}, under the player cards`);
  assert.ok(highestHead < 0.95, `a standing player's head reached y ${highestHead.toFixed(2)}`);
  assert.ok(Math.min(...dists) >= 8 && Math.max(...dists) <= 14.6, `camera distance ${Math.min(...dists).toFixed(1)}..${Math.max(...dists).toFixed(1)}`);
  console.log(`  sahne: en yan ${worstSide.toFixed(2)}, en alt ayak ${lowestFeet.toFixed(2)}, en üst kafa ${highestHead.toFixed(2)}, kamera ${Math.min(...dists).toFixed(1)}-${Math.max(...dists).toFixed(1)} m`);
});

test('the elevator test page and its modules are served', async () => {
  const { game, port } = await startServer();
  try {
    const base = `http://127.0.0.1:${port}`;
    const page = await fetch(`${base}/asansor-testi`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /asansor-testi\.js/);
    for (const file of ['/asansor-testi.js', '/3d/asansor-scene.js', '/3d/anim.js', '/3d/marker.js', '/3d/quality.js', '/logic/asansor.js', '/logic/bot.js']) {
      const res = await fetch(base + file);
      assert.equal(res.status, 200, file);
      assert.match(res.headers.get('content-type'), /javascript/, file);
      await res.arrayBuffer();
    }
  } finally {
    await game.close();
  }
});
