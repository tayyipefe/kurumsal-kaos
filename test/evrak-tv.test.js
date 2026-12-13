'use strict';
// Evrak Kapışması, phase 1: the server's game module (server/games/evrak.js) and the room's
// part. The TV runs the match and reports it; the server keeps the score, checks the reports
// and gives the ranking once.

const test = require('node:test');
const { before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const mod = require('../server/games/evrak');
const { Room, GAMES } = require('../server/room');

const load = (rel) => import(pathToFileURL(path.join(__dirname, '..', 'public', rel)).href);

let L;
before(async () => {
  const [game, bot] = await Promise.all(['logic/evrak-kapismasi.js', 'logic/evrak-bot.js'].map(load));
  L = { ...game, ...bot };
});

function makePlayer(id, slot, charId) {
  return { id, slot, name: id.toUpperCase(), charId, connected: true, stats: { pushOuts: 0, splashes: 0 } };
}

function stubRoom(players, opts = {}) {
  const room = {
    players,
    opts,
    finished: [],
    sent: [],
    news: [],
    rng: () => 0.5,
    ms: (x) => x,
    markDirty() {},
    player: (id) => players.find((p) => p.id === id) || null,
    finishGame: (r) => room.finished.push(r),
    sendTo: (id, msg) => room.sent.push({ id, msg }),
    sendTv() {},
    pushNews: (text) => room.news.push(text),
    eliminate() {
      throw new Error('nobody is knocked out of Evrak Kapışması');
    },
  };
  return room;
}

const FOUR = () => [makePlayer('a', 0, 'stajyer'), makePlayer('b', 1, 'muhasebe'), makePlayer('c', 2, 'ik'), makePlayer('d', 3, 'satisci')];
const live = (a, rest = {}) => ({ t: 'live', a, match: 1, ...rest });

test('the server module agrees with the TV rules and the seat symbols', async () => {
  assert.equal(mod.MATCH_MS, (L.RULES.readyTime + L.RULES.duration) * 1000);
  assert.equal(mod.NORMAL_POINTS, L.RULES.normalPoints);
  assert.equal(mod.CRITICAL_POINTS, L.RULES.criticalBase + L.RULES.criticalBonus);
  assert.equal(mod.CRITICAL_POINTS, 5);
  const { SHAPE_GLYPHS } = await load('3d/marker.js');
  assert.deepEqual(mod.SYMBOLS, SHAPE_GLYPHS);
  assert.equal(L.ACTION_NAME, 'OMUZ HAMLESİ');
  for (const s of mod.guide.steps) assert.ok(!/KAFA ÇARP|SÜRAT DARBESİ|ÇAĞRI|EVRAK İT/.test(s[1]));
});

test('registered as a game and played in the default party, away from the other live game', () => {
  assert.equal(GAMES.evrak, mod);
  const room = new Room('TEST', { rng: () => 0.3 });
  const s = room.opts.schedule;
  assert.ok(s.includes('evrak'));
  assert.ok(Math.abs(s.indexOf('evrak') - s.indexOf('asansor')) > 1, 'the two live games are not back to back');
  assert.equal(s[s.length - 1], 'final');
  room.dispose();
});

test('every seat gets its number, symbol and object; the phone shows its own', () => {
  const room = stubRoom(FOUR());
  const g = mod.create(room, {});
  assert.deepEqual(
    g.roster.map((r) => [r.id, r.number, r.symbol]),
    [
      ['a', 1, '●'],
      ['b', 2, '■'],
      ['c', 3, '▲'],
      ['d', 4, '◆'],
    ]
  );
  const v = g.phoneView(room.players[2]);
  assert.deepEqual([v.screen, v.number, v.symbol, v.out, v.points], ['evrak', 3, '▲', false, 0]);
  g.dispose();
});

test('TV reports: go, pick, drop, deliver score once; hits buzz the phone; then the ranking', async () => {
  const room = stubRoom(FOUR());
  const g = mod.create(room, {});
  g.start();
  g.onTv(live('go', { match: 2 })); // not this match
  assert.equal(g.sub, 'ready');
  g.onTv(live('pick', { id: 'a', step: 10 })); // before go: ignored
  g.onTv(live('go'));
  assert.equal(g.sub, 'fight');
  g.onTv(live('pick', { id: 'a', step: 200 }));
  g.onTv(live('pick', { id: 'b', step: 201 })); // someone already holds it: ignored
  // Only the carrier's phone says that it has the case.
  assert.equal(g.phoneView(room.players[0]).carrying, true);
  assert.equal(g.phoneView(room.players[1]).carrying, false);
  g.onTv(live('hit', { id: 'a' }));
  assert.deepEqual(room.sent.pop(), { id: 'a', msg: { t: 'buzz', kind: 'hit' } });
  g.onTv(live('drop', { id: 'b', by: 'a', step: 250 })); // b does not hold it: ignored
  g.onTv(live('drop', { id: 'a', by: 'b', step: 300 }));
  assert.equal(g.phoneView(room.players[0]).carrying, false, 'the case was knocked loose');
  g.onTv(live('pick', { id: 'b', step: 330 }));
  g.onTv(live('deliver', { id: 'b', points: 3, critical: false, step: 400 })); // wrong points
  g.onTv(live('deliver', { id: 'a', points: 1, critical: false, step: 400 })); // not the holder
  g.onTv(live('deliver', { id: 'b', points: 1, critical: false, step: 420 }));
  g.onTv(live('deliver', { id: 'b', points: 1, critical: false, step: 421 })); // nobody holds it now
  assert.deepEqual(g.score.get('a'), { points: 0, deliveries: 0, holdSteps: 99, steals: 0 });
  assert.deepEqual(g.score.get('b'), { points: 1, deliveries: 1, holdSteps: 90, steals: 1 });
  assert.equal(room.news.length, 1);
  assert.equal(g.phoneView(room.players[1]).points, 1);
  assert.equal(g.phoneView(room.players[1]).carrying, false, 'delivered');
  g.onTv(live('end', { step: 3780 }));
  assert.equal(g.sub, 'end');
  g.onTv(live('pick', { id: 'c', step: 3800 })); // after the end: ignored
  await new Promise((r) => setTimeout(r, 4600)); // the result stays on the TV for 4.5 s
  assert.equal(room.finished.length, 1);
  assert.deepEqual(room.finished[0].ranking, [['b'], ['a'], ['c', 'd']]);
  assert.deepEqual(room.finished[0].stats.deliveries, { a: 0, b: 1, c: 0, d: 0 });
  g.finish(); // a second call changes nothing
  assert.equal(room.finished.length, 1);
  g.dispose();
});

test('the critical case is worth exactly 5, once per match; shoving gives no points', () => {
  const room = stubRoom(FOUR());
  const g = mod.create(room, {});
  g.onTv(live('go'));
  g.onTv(live('pick', { id: 'c', step: 3000 }));
  g.onTv(live('deliver', { id: 'c', points: 6, critical: true, step: 3100 })); // wrong amount
  g.onTv(live('deliver', { id: 'c', points: 5, critical: true, step: 3100 }));
  g.onTv(live('pick', { id: 'd', step: 3300 }));
  g.onTv(live('deliver', { id: 'd', points: 5, critical: true, step: 3400 })); // a second critical
  g.onTv(live('drop', { id: 'd', by: 'a', step: 3500 }));
  assert.equal(g.score.get('c').points, 5);
  assert.equal(g.score.get('d').points, 0);
  assert.equal(g.score.get('a').points, 0);
  assert.equal(g.score.get('a').steals, 1);
  g.dispose();
});

test('a new lead TV starts a fresh match; delivered points stay; old reports are ignored', () => {
  const room = stubRoom(FOUR());
  const g = mod.create(room, {});
  g.start();
  g.onTv(live('go'));
  g.onTv(live('pick', { id: 'a', step: 100 }));
  g.onTv(live('deliver', { id: 'a', points: 1, step: 200 }));
  g.onTv(live('pick', { id: 'b', step: 300 }));
  g.onLeadTvGone();
  assert.equal(g.match, 2);
  assert.equal(g.sub, 'ready');
  assert.equal(g.holder, null);
  g.onTv(live('deliver', { id: 'b', points: 1, step: 400 })); // match 1: ignored
  g.onTv(live('go', { match: 1 }));
  assert.equal(g.sub, 'ready');
  g.onTv(live('go', { match: 2 }));
  g.onTv(live('pick', { match: 2, id: 'c', step: 50 }));
  g.onTv(live('deliver', { match: 2, id: 'c', points: 5, critical: true, step: 70 }));
  assert.equal(g.score.get('a').points, 1);
  assert.equal(g.score.get('b').points, 0);
  assert.equal(g.score.get('c').points, 5);
  g.end();
  assert.deepEqual(g.ranking(), [['c'], ['a'], ['b', 'd']]);
  g.dispose();
});

test('a match no TV reports still ends: everyone shares first place', async () => {
  const room = stubRoom(FOUR(), { liveMatchMs: 30 });
  room.ms = () => 1;
  const g = mod.create(room, {});
  g.start();
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(room.finished.length, 1);
  assert.deepEqual(room.finished[0].ranking, [['a', 'b', 'c', 'd']]);
  g.dispose();
});

test('the server ranking equals the TV rules\' ranking, fed only by the TV reports', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const n = 2 + (seed % 3);
    const players = FOUR().slice(0, n);
    const room = stubRoom(players);
    const g = mod.create(room, {});
    const ids = players.map((p) => p.id);
    const tv = new L.EvrakGame({ players: ids, seed });
    const bots = ids.map((id, i) => new L.EvrakBot(tv, id, { seed: seed * 13 + i, strategy: L.STRATEGIES[(i + seed) % 4] }));
    while (tv.phase !== 'end') {
      for (const b of bots) tv.setInput(b.id, b.update(L.STEP));
      tv.step();
      for (const m of L.toReports(tv.drainEvents(), g.match)) g.onTv(m);
    }
    assert.equal(g.sub, 'end');
    for (const b of tv.bodies) {
      const s = g.score.get(b.id);
      assert.deepEqual([s.points, s.deliveries, s.holdSteps], [b.points, b.deliveries, b.holdSteps], `seed ${seed} ${b.id}`);
    }
    assert.deepEqual(g.ranking().map((x) => x.slice().sort()), tv.ranking.map((x) => x.slice().sort()), `seed ${seed}`);
    g.dispose();
  }
});

// ---------------- the room's part ----------------

function fakeConn() {
  return { sent: [], send(m) { this.sent.push(m); }, close() {}, bufferedBytes: 0, sendBinary() {} };
}

function roomInPlay() {
  const room = new Room('TEST', { rng: () => 0.3 });
  const conns = ['Efe', 'Ayşe', 'Mert'].map(() => fakeConn());
  const players = conns.map((c, i) => room.join(c, { name: ['Efe', 'Ayşe', 'Mert'][i] }));
  players.forEach((p, i) => (p.charId = ['stajyer', 'muhasebe', 'itci'][i]));
  room.phase = 'play';
  room.round = { key: 'evrak', mod, out: new Set(), splashAt: new Map(), sabotageLeft: new Map(), bets: new Map(), tasks: new Map() };
  room.round.tasks.set(players[0].id, { id: 'gizli', text: 'GIZLI-GOREV-METNI', reward: 100, needsAccept: false, accepted: true });
  room.game = mod.create(room, room.round);
  room.game.start();
  return { room, players, conns };
}

test('room: only the lead TV is listened to; losing it starts a new match', () => {
  const { room, players } = roomInPlay();
  const tv1 = fakeConn();
  const tv2 = fakeConn();
  room.addTv(tv1);
  room.addTv(tv2);
  room.handleTv(tv2, live('go'));
  assert.equal(room.game.sub, 'ready', 'a second TV is not heard');
  room.handleTv(tv1, live('go'));
  room.handleTv(tv1, live('pick', { id: players[1].id, step: 100 }));
  room.handleTv(tv2, live('deliver', { id: players[1].id, points: 1, step: 200 }));
  assert.equal(room.game.score.get(players[1].id).points, 0);
  room.handleTv(tv1, live('deliver', { id: players[1].id, points: 1, step: 200 }));
  assert.equal(room.game.score.get(players[1].id).points, 1);
  room.removeTv(tv2);
  assert.equal(room.game.match, 1, 'a non-lead TV leaving changes nothing');
  room.removeTv(tv1);
  assert.equal(room.game.match, 2);
  room.dispose();
});

test('room: the TV gets no secret task, the phone gets its own; nobody can spill coffee', () => {
  const { room, players, conns } = roomInPlay();
  const tv = fakeConn();
  room.addTv(tv);
  room.flush();
  assert.ok(!JSON.stringify(room.tvState()).includes('GIZLI-GOREV-METNI'));
  assert.ok(!tv.sent.some((m) => m.includes('GIZLI-GOREV-METNI')));
  assert.ok(!/task/i.test(JSON.stringify(room.game.tvState())));
  const view = room.phoneView(players[0]);
  assert.equal(view.screen, 'evrak');
  assert.ok(JSON.stringify(view).includes('GIZLI-GOREV-METNI'));
  assert.ok(!JSON.stringify(room.phoneView(players[1])).includes('GIZLI-GOREV-METNI'));
  const before = conns[0].sent.length;
  room.splash(players[1], players[0].id);
  assert.ok(!conns[0].sent.slice(before).some((m) => /splash/.test(m)));
  room.dispose();
});

test('room: a phone that comes back with its token keeps its seat number and its points', () => {
  const { room, players } = roomInPlay();
  const tv = fakeConn();
  room.addTv(tv);
  room.handleTv(tv, live('go'));
  room.handleTv(tv, live('pick', { id: players[2].id, step: 10 }));
  room.handleTv(tv, live('deliver', { id: players[2].id, points: 1, step: 80 }));
  const again = fakeConn();
  const back = room.join(again, { token: players[2].token });
  assert.equal(back, players[2]);
  const joined = JSON.parse(again.sent[0]);
  assert.equal(joined.slot, players[2].slot);
  const seat = room.game.roster.find((r) => r.id === players[2].id);
  assert.equal(seat.number, players[2].slot + 1);
  assert.equal(room.game.phoneView(back).points, 1);
  assert.equal(room.game.phoneView(back).number, seat.number);
  room.dispose();
});
