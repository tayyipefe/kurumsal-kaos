'use strict';
// Step 2b: the pure Asansör Kavgası logic (public/logic), the same files the TV will run.

const test = require('node:test');
const { before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { startServer } = require('./helpers');

const load = (name) => import(pathToFileURL(path.join(__dirname, '..', 'public', 'logic', name)).href);

let L;
before(async () => {
  const [game, physics, squash, rng, bot] = await Promise.all(['asansor.js', 'physics.js', 'squash.js', 'rng.js', 'bot.js'].map(load));
  L = { ...game, ...physics, ...squash, ...rng, ...bot };
});

const run = (g, seconds) => {
  const n = Math.round(seconds / L.STEP);
  for (let i = 0; i < n; i++) g.step();
};
const fight = (players = ['a', 'b'], rules = {}) => new L.AsansorGame({ players, rules: { readyTime: 0, ...rules } });
const place = (b, x, z, facing) => {
  b.x = b.px = x;
  b.z = b.pz = z;
  if (facing !== undefined) b.facing = facing;
};
const ofType = (g, type) => g.events.filter((e) => e.type === type);
const EAST = Math.PI / 2; // facing +x
const WEST = -Math.PI / 2;

// ---------------- building blocks ----------------

test('seeded random numbers repeat for the same seed', () => {
  const a = L.makeRng(42);
  const b = L.makeRng(42);
  const xs = Array.from({ length: 50 }, () => a.next());
  assert.deepEqual(xs, Array.from({ length: 50 }, () => b.next()));
  assert.ok(xs.every((x) => x >= 0 && x < 1));
  assert.notDeepEqual(xs, Array.from({ length: 50 }, L.makeRng(43).next));
});

test('squash and stretch keeps the volume, stays in range and settles', () => {
  for (const kick of [-7, 5]) {
    const s = new L.Squash();
    s.kick(kick);
    let lo = 1;
    let hi = 1;
    for (let i = 0; i < 72; i++) {
      s.step(L.STEP);
      assert.ok(Math.abs(s.y * s.xz * s.xz - 1) < 1e-9);
      lo = Math.min(lo, s.y);
      hi = Math.max(hi, s.y);
    }
    assert.ok(lo >= L.SQUASH.min && hi <= L.SQUASH.max, `range ${lo}..${hi}`);
    assert.ok(kick < 0 ? lo < 0.8 : hi > 1.15, 'the kick is visible');
    assert.ok(s.resting, `settled after 1.2 s (s=${s.s}, v=${s.v})`);
  }
});

test('circles separate and bounce with momentum kept', () => {
  const a = { x: 0, z: 0, vx: 3, vz: 0, r: 0.45, mass: 1 };
  const b = { x: 0.5, z: 0, vx: -1, vz: 0, r: 0.45, mass: 1 };
  L.collide([a, b], 0.35);
  assert.ok(Math.abs(b.x - a.x - 0.9) < 1e-9);
  assert.ok(Math.abs(a.vx + b.vx - 2) < 1e-9, 'momentum');
  assert.ok(Math.abs(a.vx - b.vx + 0.35 * 4) < 1e-9, 'restitution');
  const c = { x: 1, z: 1, vx: 0, vz: 0, r: 0.45, mass: 1 };
  const d = { x: 1, z: 1, vx: 0, vz: 0, r: 0.45, mass: 1 };
  L.collide([c, d], 0.35);
  assert.ok([c.x, c.z, d.x, d.z].every(Number.isFinite) && Math.abs(d.x - c.x - 0.9) < 1e-9, 'bodies on the same spot');
});

// ---------------- moving ----------------

test('walking speeds up fast, stops fast and turns the body', () => {
  const g = fight();
  const a = g.body('a');
  g.setInput('a', { x: 1, y: 0 });
  run(g, 0.2);
  assert.ok(Math.abs(Math.hypot(a.vx, a.vz) - L.RULES.maxSpeed) < 1e-6);
  assert.ok(Math.abs(a.facing - EAST) < 1e-9);
  g.setInput('a', { x: 0, y: 0 });
  run(g, 0.5);
  assert.ok(Math.hypot(a.vx, a.vz) < 0.05);
  g.setInput('a', { x: 0, y: 1 });
  run(g, 0.1);
  assert.ok(a.vz < -1, 'stick forward moves away from the TV camera (-z)');
});

test('spilled coffee: the player slides much further before stopping, for a few seconds', () => {
  const stopDistance = (wet) => {
    const g = fight(['a', 'b']);
    const a = g.body('a');
    place(a, -2, 0);
    if (wet) assert.equal(g.slip('a'), true);
    g.setInput('a', { x: 1, y: 0 });
    run(g, 0.6);
    g.setInput('a', { x: 0, y: 0 });
    const x0 = a.x;
    run(g, 1.2);
    return a.x - x0;
  };
  const dry = stopDistance(false);
  const wet = stopDistance(true);
  assert.ok(dry < 0.5, `dry floor stop: ${dry.toFixed(2)} m`);
  assert.ok(wet > dry * 2.5, `wet floor stop: ${wet.toFixed(2)} m vs dry ${dry.toFixed(2)} m`);
  const g = fight(['a', 'b']);
  g.slip('a');
  assert.equal(ofType(g, 'slip').length, 1);
  run(g, L.RULES.slipTime + 0.05);
  assert.equal(g.body('a').slipT, 0, 'the floor dries');
  assert.equal(g.slip('nobody'), false);
});

test('during the countdown players walk but cannot shove or fall', () => {
  const g = new L.AsansorGame({ players: ['a', 'b'] });
  assert.equal(g.phase, 'ready');
  g.setInput('a', { x: 1, y: 0 });
  g.shove('a');
  run(g, 2.9);
  const a = g.body('a');
  assert.equal(a.state, 'stand');
  assert.ok(a.x <= g.width / 2 - a.r + 1e-9);
  assert.equal(ofType(g, 'shove').length, 0);
  run(g, 0.2);
  assert.equal(g.phase, 'fight');
  assert.equal(ofType(g, 'go').length, 1);
});

test('bad input is cleaned: no NaN, the stick is at most full tilt', () => {
  const g = fight();
  g.setInput('a', { x: NaN, y: Infinity, hitCount: 'x' });
  g.setInput('b', { x: 50, y: 50 });
  g.setInput('nobody', { x: 1 });
  run(g, 0.5);
  for (const b of g.bodies) assert.ok([b.x, b.z, b.vx, b.vz].every(Number.isFinite));
  assert.ok(Math.hypot(g.body('b').inX, g.body('b').inZ) <= 1 + 1e-9);
});

test('fixed steps: real time is turned into whole 1/60 s steps', () => {
  const g = fight();
  assert.equal(g.advance(0.2), 12);
  assert.equal(g.advance(10), 15, 'a long stall is capped at 0.25 s');
  assert.equal(g.advance(L.STEP / 2), 0);
  assert.equal(g.advance(L.STEP / 2), 1);
});

// ---------------- shoving ----------------

test('a shove knocks the rival back and stuns it', () => {
  const g = fight();
  const [a, b] = g.bodies;
  place(a, -0.6, 0, EAST);
  place(b, 0.6, 0, WEST);
  g.shove('a');
  run(g, 0.1);
  const hits = ofType(g, 'hit');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].by, 'a');
  assert.equal(hits[0].id, 'b');
  assert.ok(b.stunT > 0);
  assert.equal(b.hitBy, 'a');
  assert.ok(b.squash.v < 0 || b.squash.s < 0, 'the hit body squashes');
  run(g, 0.6);
  const slide = b.x - 0.6;
  assert.ok(slide > 1.1 && slide < 1.8, `pushed about 1.4 m (${slide.toFixed(2)} m)`);
  assert.ok(a.x < 0.5, 'the shover stops at the hit');
});

test('aim help turns a shove up to about 30 degrees, not more', () => {
  for (const [deg, expectHit] of [
    [25, true],
    [60, false],
  ]) {
    const g = fight();
    const [a, b] = g.bodies;
    const rad = (deg * Math.PI) / 180;
    place(a, 0, 0, EAST);
    place(b, Math.cos(rad) * 1.3, Math.sin(rad) * 1.3);
    g.shove('a');
    run(g, 0.5);
    assert.equal(ofType(g, 'hit').length, expectHit ? 1 : 0, `${deg} degrees`);
  }
});

test('shoves have a cooldown; a press just before it ends still counts', () => {
  const g = fight();
  place(g.body('a'), -2, 0, EAST);
  place(g.body('b'), 2, 1.5);
  g.shove('a');
  run(g, 0.1);
  g.shove('a'); // too early: lost after the 0.15 s buffer
  run(g, 0.55);
  g.shove('a'); // 0.65 s: buffered until the cooldown ends at 0.75 s
  run(g, 0.35);
  const shoves = ofType(g, 'shove');
  assert.equal(shoves.length, 2);
  assert.ok(Math.abs(shoves[1].t - shoves[0].t - L.RULES.cooldown) < 0.02, `second shove at +${(shoves[1].t - shoves[0].t).toFixed(3)} s`);
});

test('the phone press counter gives one shove per press, also across 255 -> 0', () => {
  const g = fight();
  place(g.body('a'), -2.4, 0, EAST);
  place(g.body('b'), -2.4, 2);
  const shoves = () => ofType(g, 'shove').length;
  g.setInput('a', { hitCount: 5 }); // the first frame only sets the baseline
  run(g, 0.05);
  assert.equal(shoves(), 0);
  g.setInput('a', { hitCount: 6 });
  run(g, 0.05);
  assert.equal(shoves(), 1);
  g.setInput('a', { hitCount: 6 }); // same counter: no new press
  run(g, 1);
  assert.equal(shoves(), 1);
  g.setInput('a', { hitCount: 254 }); // a jump of 248 is a reset, not 248 presses
  run(g, 0.05);
  assert.equal(shoves(), 1);
  g.setInput('a', { hitCount: 255 });
  run(g, 1);
  g.setInput('a', { hitCount: 0 });
  run(g, 0.05);
  assert.equal(shoves(), 3);
});

test('two shoves head on: both bounce back, nobody is hit', () => {
  const g = fight();
  const [a, b] = g.bodies;
  place(a, -0.7, 0, EAST);
  place(b, 0.7, 0, WEST);
  g.shove('a');
  g.shove('b');
  run(g, 0.1);
  assert.equal(ofType(g, 'clash').length, 1);
  assert.equal(ofType(g, 'hit').length, 0);
  assert.ok(a.vx < 0 && b.vx > 0);
});

// ---------------- floor, falls, ranking ----------------

test('the floor crumbles ring by ring after a warning', () => {
  const g = fight();
  const count = (ring, state) => g.tiles.filter((t) => t.ring === ring && t.state === state).length;
  assert.deepEqual([0, 1, 2].map((r) => g.tiles.filter((t) => t.ring === r).length), [24, 16, 8]);
  run(g, 9.95);
  assert.equal(g.tiles.filter((t) => t.state !== L.TILE.SOLID).length, 0);
  run(g, 0.1);
  assert.equal(count(0, L.TILE.WARN), 24);
  assert.equal(count(1, L.TILE.SOLID), 16);
  run(g, 1.5);
  assert.equal(count(0, L.TILE.GONE), 24);
  run(g, 9.5);
  assert.equal(count(1, L.TILE.WARN), 16);
});

test('a warned tile still holds; when it drops the player falls with no credit', () => {
  const g = fight();
  const [a] = g.bodies;
  place(a, -2.8, 0);
  run(g, 10.5);
  assert.equal(a.state, 'stand');
  run(g, 1.1);
  assert.equal(a.state, 'fall');
  assert.deepEqual(ofType(g, 'fall').map((e) => [e.id, e.by]), [['a', null]]);
  assert.equal(g.phase, 'end');
  assert.deepEqual(g.ranking, [['b'], ['a']]);
  run(g, 1);
  assert.equal(a.state, 'out', 'gone below the floor');
});

test('pushing a rival off the edge is credited to the pusher', () => {
  const g = fight();
  const [a, b] = g.bodies;
  place(a, 1.4, 0, EAST);
  place(b, 2.6, 0);
  g.shove('a');
  run(g, 1);
  assert.deepEqual(ofType(g, 'fall').map((e) => [e.id, e.by]), [['b', 'a']]);
  assert.deepEqual(g.stats.pushOuts, { a: 1 });
  assert.deepEqual(g.ranking, [['a'], ['b']]);
});

test('walking off alone is nobody else\'s point', () => {
  const g = fight();
  g.setInput('a', { x: -1, y: 0 });
  run(g, 1.5);
  assert.deepEqual(ofType(g, 'fall').map((e) => [e.id, e.by]), [['a', null]]);
  assert.deepEqual(g.stats.pushOuts, {});
});

test('players who fall in the same step share a place', () => {
  const g = fight(['a', 'b', 'c', 'd']);
  run(g, 23); // nobody moves: all four stand on ring 1, which drops at 22.5 s
  assert.equal(g.phase, 'end');
  assert.deepEqual(g.ranking, [['a', 'b', 'c', 'd']]);
  assert.ok(Math.abs(g.fightTime - 22.5) < 0.05);
});

test('the last center tile drops before the time limit', () => {
  const g = fight(['a', 'b']);
  const last = Math.max(...g.tiles.map((t) => t.fallAt));
  assert.ok(last < L.RULES.timeLimit, `last tile at ${last}`);
  const center = g.tiles.filter((t) => t.ring === 2).map((t) => t.warnAt);
  assert.equal(new Set(center).size, 8, 'center tiles go one by one');
});

// ---------------- whole matches ----------------

function botMatch(seed) {
  const ids = [1, 2, 3, 4];
  const g = new L.AsansorGame({ players: ids, seed });
  const bots = ids.map((id, i) => new L.Bot(g, id, { seed: seed * 10 + i, skill: 0.4 + ((seed + i) % 6) * 0.1 }));
  let guard = 0;
  while (g.phase !== 'end' && guard++ < 60 * 70) {
    bots.forEach((b) => g.setInput(b.id, b.update(L.STEP)));
    g.step();
    for (const b of g.bodies) if (![b.x, b.z, b.vx, b.vz, b.y].every(Number.isFinite)) throw new Error(`NaN in seed ${seed}`);
  }
  return g;
}

test('40 bot matches end with a full ranking, push-outs and different winners', (t) => {
  const t0 = performance.now();
  const games = Array.from({ length: 40 }, (_, i) => botMatch(i + 1));
  const ms = performance.now() - t0;
  const winners = new Set();
  let pushOuts = 0;
  let falls = 0;
  let total = 0;
  for (const g of games) {
    assert.equal(g.phase, 'end');
    assert.ok(g.fightTime <= L.RULES.timeLimit + 0.02);
    assert.deepEqual(g.ranking.flat().sort(), [1, 2, 3, 4]);
    if (g.ranking[0].length === 1) winners.add(g.ranking[0][0]);
    pushOuts += Object.values(g.stats.pushOuts).reduce((s, n) => s + n, 0);
    falls += g.bodies.filter((b) => b.state !== 'stand').length;
    total += g.fightTime;
  }
  assert.ok(pushOuts > 20, `push-outs: ${pushOuts}`);
  assert.ok(winners.size >= 3, `winners: ${[...winners]}`);
  assert.ok(ms < 3000, `${ms.toFixed(0)} ms`);
  t.diagnostic(`40 maç: ortalama ${(total / 40).toFixed(1)} sn, ${falls} düşüşün ${pushOuts} tanesi itilerek, kazananlar ${[...winners].sort()}, ${ms.toFixed(0)} ms`);
});

test('the same seed plays the same match', () => {
  const a = botMatch(7);
  const b = botMatch(7);
  assert.deepEqual(a.ranking, b.ranking);
  assert.equal(a.steps, b.steps);
  assert.deepEqual(
    a.bodies.map((x) => [x.x, x.z]),
    b.bodies.map((x) => [x.x, x.z])
  );
});

test('the physics test page and the logic files are served', async () => {
  const { game, port } = await startServer();
  try {
    const base = `http://127.0.0.1:${port}`;
    const page = await fetch(`${base}/fizik-testi`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /fizik-testi\.js/);
    for (const file of ['/fizik-testi.js', '/logic/asansor.js', '/logic/physics.js', '/logic/squash.js', '/logic/rng.js', '/logic/bot.js']) {
      const res = await fetch(base + file);
      assert.equal(res.status, 200, file);
      assert.match(res.headers.get('content-type'), /javascript/, file);
      await res.arrayBuffer();
    }
  } finally {
    await game.close();
  }
});
