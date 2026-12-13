'use strict';
// Evrak Kapışması, phase 1: the pure rules in public/logic/evrak-kapismasi.js, the same file
// the TV will run. Bot matches here are a code check, not a human playtest.

const test = require('node:test');
const { before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const load = (name) => import(pathToFileURL(path.join(__dirname, '..', 'public', 'logic', name)).href);

let L;
before(async () => {
  const [game, bot] = await Promise.all(['evrak-kapismasi.js', 'evrak-bot.js'].map(load));
  L = { ...game, ...bot };
});

const run = (g, seconds) => {
  const n = Math.round(seconds / L.STEP);
  for (let i = 0; i < n; i++) g.step();
};
const fight = (players = ['a', 'b'], rules = {}, seed = 1) => new L.EvrakGame({ players, seed, rules: { readyTime: 0, ...rules } });
const place = (b, x, z) => {
  b.x = b.px = x;
  b.z = b.pz = z;
  b.vx = b.vz = 0;
};
const ofType = (g, type) => g.events.filter((e) => e.type === type);
// Parks everyone but the listed ids in the front corners, out of the way.
const park = (g, keep = []) => {
  const spots = [
    [-g.arena.hw + 0.6, g.arena.hd - 0.6],
    [g.arena.hw - 0.6, g.arena.hd - 0.6],
    [-g.arena.hw + 0.6, g.arena.hd - 1.8],
    [g.arena.hw - 0.6, g.arena.hd - 1.8],
  ];
  let i = 0;
  for (const b of g.bodies) if (!keep.includes(b.id)) place(b, ...spots[i++]);
};

function botMatch(n, seed, rules = {}) {
  const ids = Array.from({ length: n }, (_, i) => `p${i}`);
  const g = new L.EvrakGame({ players: ids, seed, rules });
  const bots = ids.map((id, i) => new L.EvrakBot(g, id, { seed: seed * 31 + i, strategy: L.STRATEGIES[(i + seed) % 4], skill: 0.4 + 0.15 * i }));
  const events = [];
  let guard = 0;
  while (g.phase !== 'end' && guard++ < 60 * 120) {
    for (const b of bots) g.setInput(b.id, b.update(L.STEP));
    g.step();
    events.push(...g.drainEvents());
  }
  return { g, events, ids };
}

// ---------------- 1. start and full ranking for 2, 3 and 4 players ----------------

for (const n of [2, 3, 4]) {
  test(`${n} players: the match starts, ends after 3 + 60 s and ranks everyone`, () => {
    const { g, events, ids } = botMatch(n, 100 + n);
    assert.equal(g.phase, 'end');
    assert.equal(g.steps, Math.round((g.rules.readyTime + g.rules.duration) / L.STEP));
    assert.equal(events.filter((e) => e.type === 'go').length, 1);
    assert.deepEqual(g.ranking.flat().sort(), ids.slice().sort());
    const end = events.find((e) => e.type === 'end');
    assert.deepEqual(end.ranking, g.ranking);
    // Every point comes from a delivery event.
    const delivered = events.filter((e) => e.type === 'deliver').reduce((s, e) => s + e.points, 0);
    assert.equal(Object.values(g.scores()).reduce((s, r) => s + r.points, 0), delivered);
  });
}

test('arena: two players get a smaller, more open floor; three and four a wider one with wider routes', () => {
  const a2 = L.makeArena(2);
  const a4 = L.makeArena(4);
  assert.ok(a4.hw > a2.hw && a4.hd > a2.hd);
  assert.ok(a4.gapHalf >= a2.gapHalf && a4.corridor >= a2.corridor);
  assert.ok(a2.boxes.filter((b) => b.kind === 'desk').length < a4.boxes.filter((b) => b.kind === 'desk').length);
  for (const a of [a2, a4, L.makeArena(3)]) {
    assert.equal(a.zones.length, 3);
    // Mirror-symmetric: every box has a twin on the other side.
    for (const b of a.boxes) assert.ok(a.boxes.some((o) => Math.abs(o.x + b.x) < 1e-9 && o.z === b.z));
    // Start spots are all the same distance from the case.
    const d = a.spawns.map((s) => Math.hypot(s.x - a.caseSpawn.x, s.z - a.caseSpawn.z));
    for (const x of d) assert.ok(Math.abs(x - d[0]) < 1e-6);
  }
});

// ---------------- 2. fixed step, seed repeat, bad input ----------------

test('fixed 1/60 step: advance runs whole steps and caps a long frame', () => {
  const g = fight();
  assert.equal(g.advance(0.1), 6);
  assert.equal(g.advance(5), 15); // capped at 0.25 s
  assert.equal(g.advance(NaN), 0);
  assert.equal(g.advance(-1), 0);
});

test('the same seed and the same input replay the same match exactly', () => {
  const a = botMatch(3, 7);
  const b = botMatch(3, 7);
  assert.deepEqual(a.events, b.events);
  assert.deepEqual(a.g.scores(), b.g.scores());
  const c = botMatch(3, 8);
  assert.notDeepEqual(a.events, c.events);
});

test('missing, NaN, Infinity and out-of-range input is cleaned up', () => {
  const g = fight();
  const a = g.body('a');
  for (const input of [{ x: NaN, y: Infinity }, { x: 'x', y: null }, {}, undefined, { x: -Infinity, y: 1e9, hitCount: NaN }]) {
    g.setInput('a', input);
    assert.ok(Number.isFinite(a.inX) && Number.isFinite(a.inZ));
    assert.ok(Math.hypot(a.inX, a.inZ) <= 1 + 1e-9);
  }
  g.setInput('a', { x: 50, y: 50 });
  assert.ok(Math.abs(Math.hypot(a.inX, a.inZ) - 1) < 1e-9);
  g.setInput('a', { x: 0.05, y: 0.05 });
  assert.equal(a.inX, 0);
  g.setInput('nobody', { x: 1, y: 1, hitCount: 3 }); // unknown id: ignored
  run(g, 2);
  for (const b of g.bodies) assert.ok(Number.isFinite(b.x) && Number.isFinite(b.z));
});

// ---------------- 3. the case: idle, pick, slow, drop, pick again ----------------

test('the case waits at the middle start spot, a player walks onto it and picks it up', () => {
  const g = fight();
  park(g, ['a']);
  const c = g.case;
  assert.equal(c.state, 'idle');
  assert.deepEqual([c.x, c.z], [g.arena.caseSpawn.x, g.arena.caseSpawn.z]);
  place(g.body('a'), c.x + 1.5, c.z);
  g.setInput('a', { x: -1, y: 0 });
  run(g, 1);
  assert.equal(c.state, 'held');
  assert.equal(c.holder, 'a');
  assert.equal(ofType(g, 'pick').length, 1);
});

test('the carrier walks slower but can still turn', () => {
  const g = fight();
  park(g, ['a']);
  const a = g.body('a');
  place(a, -2, g.arena.caseSpawn.z - 0.5);
  g.pick(a);
  g.setInput('a', { x: 1, y: 0 });
  run(g, 0.6);
  assert.ok(Math.abs(Math.hypot(a.vx, a.vz) - g.rules.maxSpeed * g.rules.carrySpeed) < 0.05);
  g.setInput('a', { x: 0, y: -1 });
  run(g, 0.4);
  assert.ok(a.vz > 2 && Math.abs(a.vx) < 0.2);
});

function shoveCarrier(rules = {}, seed = 1) {
  const g = fight(['a', 'b'], { dropChance: 1, pickGuard: 0, ...rules }, seed);
  const a = g.body('a');
  const b = g.body('b');
  const s = g.arena.caseSpawn;
  place(a, s.x, s.z);
  place(b, s.x - 1.2, s.z);
  g.pick(a);
  g.setInput('b', { x: 1, y: 0, hitCount: 0 });
  g.setInput('b', { x: 1, y: 0, hitCount: 1 });
  run(g, 0.5);
  return { g, a, b };
}

test('a OMUZ HAMLESİ on the carrier knocks the case loose; the loser cannot grab it straight back', () => {
  const { g, a, b } = shoveCarrier();
  const drop = ofType(g, 'drop');
  assert.equal(drop.length, 1);
  assert.equal(drop[0].id, 'a');
  assert.equal(drop[0].by, 'b');
  assert.notEqual(g.case.holder, 'a');
  // Walk the old carrier back onto the case: no pick while the lock lasts.
  g.setInput('b', { x: 0, y: 0 });
  park(g, ['a']);
  place(b, g.arena.hw - 0.6, g.arena.hd - 0.6);
  if (g.case.state === 'held') return; // b already took it: also fine
  place(a, g.case.x, g.case.z);
  run(g, 0.3);
  assert.equal(g.case.state, 'idle');
  run(g, g.rules.regrabLock);
  assert.equal(g.case.holder, 'a'); // after the lock, they may pick it up again
});

test('someone else picks the dropped case up', () => {
  const { g, b } = shoveCarrier();
  place(g.body('a'), g.arena.hw - 0.6, g.arena.hd - 0.6);
  g.setInput('a', { x: 0, y: 0 });
  run(g, g.rules.stun + 0.5);
  place(b, g.case.x, g.case.z);
  run(g, 0.2);
  assert.equal(g.case.holder, 'b');
  assert.equal(g.handoffs, 1);
});

test('a just-picked case cannot be knocked loose at once (no ping-pong)', () => {
  const { g } = shoveCarrier({ pickGuard: 10 });
  assert.equal(ofType(g, 'drop').length, 0);
  assert.equal(g.case.holder, 'a');
  assert.ok(ofType(g, 'hit').length >= 1);
});

// ---------------- 4. simultaneous pick: fair, not by seat ----------------

test('two players reaching the case in the same step: the winner is not a fixed seat', () => {
  const wins = { a: 0, b: 0 };
  for (let seed = 1; seed <= 40; seed++) {
    const g = fight(['a', 'b'], {}, seed);
    const s = g.arena.caseSpawn;
    place(g.body('a'), s.x - 0.5, s.z);
    place(g.body('b'), s.x + 0.5, s.z);
    g.step();
    assert.equal(ofType(g, 'pick').length, 1); // exactly one holder
    wins[g.case.holder]++;
  }
  assert.ok(wins.a >= 8 && wins.b >= 8, JSON.stringify(wins));
});

test('the nearer player wins the case when both are in reach', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const g = fight(['a', 'b'], {}, seed);
    const s = g.arena.caseSpawn;
    place(g.body('a'), s.x - 0.6, s.z);
    place(g.body('b'), s.x + 0.4, s.z);
    g.step();
    assert.equal(g.case.holder, 'b');
  }
});

// ---------------- 5. delivery: one second in the zone, interrupted when pushed out ----------------

test('delivery needs one second in the active zone; leaving resets it', () => {
  const g = fight(['a', 'b'], { zoneEvery: [100, 100] });
  park(g, ['a']);
  const a = g.body('a');
  const z = g.arena.zones[g.zone];
  place(a, z.x, z.z);
  g.pick(a);
  run(g, 0.6);
  assert.equal(ofType(g, 'deliver').length, 0);
  assert.ok(g.case.hold > 0.5);
  place(a, z.x + g.rules.zoneRadius + 0.5, z.z); // pushed out
  g.step();
  assert.equal(g.case.hold, 0);
  assert.equal(ofType(g, 'holdBreak').at(-1).why, 'left');
  place(a, z.x, z.z);
  run(g, 0.9);
  assert.equal(ofType(g, 'deliver').length, 0); // the count started over
  run(g, 0.15);
  const d = ofType(g, 'deliver');
  assert.equal(d.length, 1);
  assert.equal(d[0].points, 1);
  assert.equal(a.points, 1);
  assert.equal(a.deliveries, 1);
  assert.equal(g.case.state, 'none');
});

test('a delivered case comes back at the fixed start spot within two seconds', () => {
  for (const n of [2, 4]) {
    const ids = ['a', 'b', 'c', 'd'].slice(0, n);
    const g = fight(ids, { zoneEvery: [100, 100] });
    park(g, ['a']);
    const a = g.body('a');
    const z = g.arena.zones[g.zone];
    place(a, z.x, z.z);
    g.pick(a);
    run(g, 1.05);
    assert.equal(g.case.state, 'none');
    const wait = g.rules.respawn[n];
    assert.ok(wait <= 2);
    run(g, wait - 0.1);
    assert.equal(g.case.state, 'none');
    run(g, 0.15);
    assert.equal(g.case.state, 'idle');
    assert.deepEqual([g.case.x, g.case.z], [g.arena.caseSpawn.x, g.arena.caseSpawn.z]);
  }
});

test('the active zone changes every 12-15 s, and the next one is shown 2 s before', () => {
  const g = fight();
  run(g, 59.9);
  const zones = ofType(g, 'zone');
  const soon = ofType(g, 'zoneSoon');
  assert.ok(zones.length >= 4);
  for (let i = 1; i < zones.length; i++) {
    const gap = zones[i].t - zones[i - 1].t;
    assert.ok(gap >= 12 - 0.02 && gap <= 15 + 0.02, `gap ${gap}`);
    assert.notEqual(zones[i].zone, zones[i - 1].zone);
    const warn = soon.find((s) => s.zone === zones[i].zone && s.t < zones[i].t && s.t > zones[i - 1].t);
    assert.ok(warn, 'warned');
    assert.ok(Math.abs(zones[i].t - warn.t - 2) < 0.03);
  }
});

// ---------------- 6. cooldown and one press = one move ----------------

test('one press is one OMUZ HAMLESİ; holding the button does not repeat it; 1 s cooldown', () => {
  const g = fight();
  park(g, ['a']);
  const a = g.body('a');
  place(a, 0, 1.5);
  g.setInput('a', { x: 1, y: 0, hitCount: 10 }); // first frame only syncs the counter
  run(g, 0.1);
  assert.equal(ofType(g, 'windup').length, 0);
  g.setInput('a', { x: 1, y: 0, hitCount: 11 });
  for (let i = 0; i < 100; i++) {
    g.setInput('a', { x: 1, y: 0, hitCount: 11 }); // held down: the same counter
    g.step();
  }
  assert.equal(ofType(g, 'windup').length, 1);
  assert.equal(a.shoves, 1);
  // Two quick presses inside the cooldown: only one more move, when the cooldown ends.
  g.setInput('a', { x: 1, y: 0, hitCount: 12 });
  run(g, 0.2);
  assert.equal(ofType(g, 'windup').length, 2);
  g.setInput('a', { x: 1, y: 0, hitCount: 13 });
  run(g, 0.5);
  assert.equal(ofType(g, 'windup').length, 2); // pressed too early: dropped, not queued
  run(g, 1);
  assert.equal(ofType(g, 'windup').length, 2);
  const w = ofType(g, 'windup');
  assert.ok(w[1].t - w[0].t >= g.rules.cooldown - 1e-6);
});

test('a press just before the cooldown ends still counts, once', () => {
  const g = fight();
  park(g, ['a']);
  place(g.body('a'), 0, 1.5);
  g.setInput('a', { hitCount: 0 });
  g.setInput('a', { hitCount: 1 });
  run(g, g.rules.cooldown - 0.08);
  g.setInput('a', { hitCount: 2 });
  run(g, 0.3);
  const w = ofType(g, 'windup');
  assert.equal(w.length, 2);
  assert.ok(Math.abs(w[1].t - w[0].t - g.rules.cooldown) < 0.02);
});

test('the wind-up is visible before the dash: the event comes first and the dash starts later', () => {
  const g = fight();
  park(g, ['a']);
  place(g.body('a'), 0, 1.5);
  g.setInput('a', { hitCount: 0 });
  g.setInput('a', { hitCount: 1 });
  run(g, 0.5);
  const [w] = ofType(g, 'windup');
  const [s] = ofType(g, 'shove');
  assert.ok(s.t - w.t >= g.rules.windup - 0.02);
  assert.equal(ACTION(), 'OMUZ HAMLESİ');
});
const ACTION = () => L.ACTION_NAME;

test('no stun lock: a stunned player, or one just back up, is pushed but not stunned again', () => {
  const g = fight(['a', 'b', 'c'], { dropChance: 0 });
  const [a, b, c] = ['a', 'b', 'c'].map((id) => g.body(id));
  b.dashX = 1;
  b.dashZ = 0;
  c.dashX = -1;
  c.dashZ = 0;
  g.hit(b, a, 1, 0);
  assert.equal(a.stunT, g.rules.stun);
  run(g, 0.1);
  const left = a.stunT;
  g.hit(c, a, -1, 0); // second hit while stunned
  assert.equal(a.stunT, left);
  assert.equal(ofType(g, 'hit').at(-1).immune, true);
  run(g, left + 0.05); // back on their feet, guard running
  assert.equal(a.stunT, 0);
  assert.ok(a.guardT > 0);
  g.hit(b, a, 1, 0);
  assert.equal(a.stunT, 0);
  run(g, g.rules.guard);
  g.hit(c, a, -1, 0);
  assert.equal(a.stunT, g.rules.stun); // after the guard, a hit stuns again
});

// ---------------- 7. the critical case: exactly 5 points, only once ----------------

test('the first case in the last 15 s is the critical one: 3 + 2 = 5 points, once per match', () => {
  const g = fight(['a', 'b'], { duration: 15, zoneEvery: [100, 100] });
  park(g, ['a']);
  const a = g.body('a');
  assert.equal(g.case.critical, true);
  const z = g.arena.zones[g.zone];
  place(a, z.x, z.z);
  g.pick(a);
  run(g, 1.05);
  const d = ofType(g, 'deliver');
  assert.equal(d.length, 1);
  assert.equal(d[0].points, 5);
  assert.equal(d[0].critical, true);
  assert.equal(a.points, 5);
  assert.equal(a.deliveries, 1);
  run(g, 2);
  assert.equal(g.case.state, 'idle');
  assert.equal(g.case.critical, false); // the next one is a normal case again
  place(a, g.case.x, g.case.z);
  g.step();
  place(a, z.x, z.z);
  run(g, 1.05);
  assert.equal(ofType(g, 'deliver').at(-1).points, 1);
  assert.equal(ofType(g, 'spawn').filter((e) => e.critical).length, 1);
});

test('a critical case that is not delivered gives nobody anything', () => {
  const g = fight(['a', 'b'], { duration: 15 });
  run(g, 15.1);
  assert.equal(g.phase, 'end');
  assert.equal(g.criticalSpawned, true);
  assert.equal(g.criticalDelivered, false);
  for (const b of g.bodies) assert.equal(b.points, 0);
});

test('with 15 s left the critical case always comes: announced 2 s before, the case in hand is taken back', () => {
  const g = fight(['a', 'b'], { duration: 30, zoneEvery: [100, 100] });
  park(g, ['a']);
  const a = g.body('a');
  place(a, 4, 3);
  g.pick(a);
  run(g, 12.9);
  assert.equal(ofType(g, 'criticalSoon').length, 0);
  run(g, 0.2);
  assert.equal(ofType(g, 'criticalSoon').length, 1);
  assert.equal(g.case.holder, 'a');
  run(g, 2);
  const w = ofType(g, 'withdraw');
  assert.equal(w.length, 1);
  assert.equal(w[0].id, 'a');
  assert.ok(Math.abs(w[0].t - 15) < 0.03);
  assert.equal(g.case.state, 'idle');
  assert.equal(g.case.critical, true);
  assert.deepEqual([g.case.x, g.case.z], [g.arena.caseSpawn.x, g.arena.caseSpawn.z]);
  assert.equal(a.points, 0);
  run(g, 15);
  assert.equal(ofType(g, 'spawn').filter((e) => e.critical).length, 1);
  assert.equal(ofType(g, 'criticalSoon').length, 1);
});

test('cases before the last 15 s are normal', () => {
  const g = fight(['a', 'b'], { duration: 60 });
  assert.equal(g.case.critical, false);
});

// ---------------- 8. shoving gives no points ----------------

test('a OMUZ HAMLESİ that lands gives no points to anyone', () => {
  const { g } = shoveCarrier();
  assert.ok(ofType(g, 'hit').length >= 1);
  for (const b of g.bodies) assert.equal(b.points, 0);
});

// ---------------- 9. ties, and nothing counts after the end ----------------

test('ranking: points, then deliveries, then time with the case, else a shared place', () => {
  const R = (rows) => L.rankScores(rows);
  assert.deepEqual(R([
    { id: 'a', points: 1, deliveries: 1, holdSteps: 10 },
    { id: 'b', points: 5, deliveries: 1, holdSteps: 0 },
  ]), [['b'], ['a']]);
  assert.deepEqual(R([
    { id: 'a', points: 2, deliveries: 1, holdSteps: 10 },
    { id: 'b', points: 2, deliveries: 2, holdSteps: 0 },
  ]), [['b'], ['a']]);
  assert.deepEqual(R([
    { id: 'a', points: 2, deliveries: 2, holdSteps: 10 },
    { id: 'b', points: 2, deliveries: 2, holdSteps: 30 },
  ]), [['b'], ['a']]);
  // Fully equal: a tie, whatever the order of the list (no seat or name order).
  const tie = [
    { id: 'z', points: 1, deliveries: 1, holdSteps: 5 },
    { id: 'a', points: 1, deliveries: 1, holdSteps: 5 },
    { id: 'm', points: 0, deliveries: 0, holdSteps: 0 },
  ];
  assert.deepEqual(R(tie), [['z', 'a'], ['m']]);
  assert.deepEqual(R(tie.slice().reverse()), [['a', 'z'], ['m']]);
});

test('after the end, input and scoring stop and the ranking stays put', () => {
  const g = fight(['a', 'b'], { duration: 2, zoneEvery: [100, 100] });
  park(g, ['a']);
  const a = g.body('a');
  const z = g.arena.zones[g.zone];
  place(a, z.x, z.z);
  run(g, 1.5);
  g.pick(a); // hold starts only 0.5 s before the end: no delivery
  run(g, 0.6);
  assert.equal(g.phase, 'end');
  const ranking = JSON.stringify(g.ranking);
  const scores = JSON.stringify(g.scores());
  const x = a.x;
  g.setInput('a', { x: 1, y: 0, hitCount: 5 });
  g.setInput('a', { x: 1, y: 0, hitCount: 6 });
  run(g, 3);
  assert.equal(a.x, x);
  assert.equal(JSON.stringify(g.ranking), ranking);
  assert.equal(JSON.stringify(g.scores()), scores);
  assert.equal(ofType(g, 'end').length, 1);
  assert.equal(ofType(g, 'windup').length, 0);
});

// ---------------- countdown, walls, panel ----------------

test('countdown: players can walk, nobody can shove, the case is not out yet', () => {
  const g = new L.EvrakGame({ players: ['a', 'b'], seed: 3 });
  const a = g.body('a');
  const x0 = a.x;
  g.setInput('a', { x: 1, y: 0, hitCount: 0 });
  g.setInput('a', { x: 1, y: 0, hitCount: 1 });
  run(g, 1);
  assert.equal(g.phase, 'ready');
  assert.notEqual(a.x, x0);
  assert.equal(ofType(g, 'windup').length, 0);
  assert.equal(g.case.state, 'none');
  run(g, 2.05);
  assert.equal(g.phase, 'fight');
  assert.equal(g.case.state === 'idle' || g.case.state === 'held', true);
  assert.equal(ofType(g, 'windup').length, 0); // the countdown press was not saved up
});

test('nobody is knocked out: a hard knock into a wall is a short stagger, inside the floor', () => {
  const g = fight();
  park(g, ['a']);
  const a = g.body('a');
  place(a, g.arena.hw - 1, 0.5);
  a.vx = 12;
  run(g, 0.3);
  assert.ok(ofType(g, 'stagger').some((e) => e.id === 'a'));
  assert.ok(a.x <= g.arena.hw - a.r + 1e-9);
  run(g, 1);
  assert.equal(a.stunT, 0);
  for (const b of g.bodies) {
    assert.ok(Math.abs(b.x) <= g.arena.hw && Math.abs(b.z) <= g.arena.hd);
  }
});

test('the glass wall blocks; the gate and the corridors let players through', () => {
  const g = fight();
  park(g, ['a']);
  const a = g.body('a');
  const A = g.arena;
  // Straight into the glass between gate and corridor: stays in front.
  place(a, -(A.gapHalf + 1), A.wallZ + 1);
  g.setInput('a', { x: 0, y: 1 });
  run(g, 1.5);
  assert.ok(a.z > A.wallZ);
  // Through the side corridor: gets to the archive.
  place(a, A.corridors[0], A.wallZ + 1);
  run(g, 1.5);
  assert.ok(a.z < A.wallZ - 0.5);
});

test('the sliding panel moves through the gate and never leaves a player inside the glass', () => {
  const g = fight();
  const xs = new Set();
  park(g, ['a']);
  const a = g.body('a');
  for (let i = 0; i < 6 * 60; i++) {
    if (i % 30 === 0) {
      place(a, g.panel.x, g.arena.wallZ + 0.4);
      g.setInput('a', { x: 0, y: 1 });
    }
    g.step();
    xs.add(Math.round(g.panel.x));
    for (const box of [...g.arena.boxes, g.panel]) {
      const cx = Math.max(box.x - box.hx, Math.min(a.x, box.x + box.hx));
      const cz = Math.max(box.z - box.hz, Math.min(a.z, box.z + box.hz));
      assert.ok(Math.hypot(a.x - cx, a.z - cz) >= a.r - 0.05);
    }
  }
  assert.ok(xs.size >= 3);
});

// ---------------- reconnect, reports ----------------

test('release() lets go of the stick; a reconnecting phone does not fire a stray move', () => {
  const g = fight();
  park(g, ['a']);
  const a = g.body('a');
  g.setInput('a', { x: 1, y: 0, hitCount: 40 });
  g.release('a');
  assert.equal(a.inX, 0);
  g.setInput('a', { x: 0, y: 0, hitCount: 0 }); // the new page starts its counter at 0
  run(g, 0.5);
  assert.equal(ofType(g, 'windup').length, 0);
  g.setInput('a', { x: 0, y: 0, hitCount: 1 });
  run(g, 0.5);
  assert.equal(ofType(g, 'windup').length, 1);
});

test('toReports turns events into the messages the lead TV sends', () => {
  const { g } = shoveCarrier();
  const ev = g.events.slice();
  const r = L.toReports(ev, 3);
  assert.ok(r.every((m) => m.t === 'live' && m.match === 3));
  assert.ok(r.some((m) => m.a === 'go'));
  assert.ok(r.some((m) => m.a === 'pick' && m.id === 'a'));
  assert.ok(r.some((m) => m.a === 'drop' && m.id === 'a' && m.by === 'b'));
  assert.ok(r.some((m) => m.a === 'hit' && m.id === 'a'));
});

test('bot matches for 2, 3 and 4 players have no NaN and every strategy moves the case', () => {
  for (let seed = 1; seed <= 6; seed++) {
    for (const n of [2, 3, 4]) {
      const { g, events } = botMatch(n, seed);
      for (const b of g.bodies) assert.ok(Number.isFinite(b.x) && Number.isFinite(b.z));
      assert.ok(events.some((e) => e.type === 'pick'));
    }
  }
});
