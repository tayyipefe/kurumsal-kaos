'use strict';
// Step 2d: Asansör Kavgası as a round of the party. The TV runs the match and reports it;
// the server's game module keeps who fell, who pushed, the gossip and the ranking. Also the
// room's part: only the lead TV is listened to, and spilled coffee goes to the TV.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const mod = require('../server/games/asansor');
const { Room } = require('../server/room');

const load = (rel) => import(pathToFileURL(path.join(__dirname, '..', 'public', rel)).href);

function makePlayer(id, slot, charId) {
  return { id, slot, name: id.toUpperCase(), charId, connected: true, stats: { pushOuts: 0, splashes: 0 } };
}

function stubRoom(players, opts = {}) {
  const room = {
    players,
    opts,
    finished: [],
    sent: [],
    tv: [],
    news: [],
    out: [],
    rng: () => 0.5,
    ms: (x) => x,
    markDirty() {},
    player: (id) => players.find((p) => p.id === id) || null,
    finishGame: (r) => room.finished.push(r),
    sendTo: (id, msg) => room.sent.push({ id, msg }),
    sendTv: (msg) => room.tv.push(msg),
    pushNews: (text) => room.news.push(text),
    eliminate: (id) => room.out.push(id),
  };
  return room;
}

const FOUR = () => [makePlayer('a', 0, 'stajyer'), makePlayer('b', 1, 'muhasebe'), makePlayer('c', 2, 'ik'), makePlayer('d', 3, 'satisci')];

test('the server module agrees with the TV rules and the 3D objects', async () => {
  const { RULES } = await load('logic/asansor.js');
  const { DESIGNS } = await load('3d/characters.js');
  assert.equal(mod.MATCH_MS, (RULES.readyTime + RULES.timeLimit) * 1000);
  assert.deepEqual(mod.SHAPES, DESIGNS.esya.names);
});

test('every seat gets its number and an object; roles without one borrow a free one', () => {
  const room = stubRoom(FOUR());
  const g = mod.create(room, {});
  assert.deepEqual(
    g.roster.map((r) => [r.id, r.number, r.shape]),
    [
      ['a', 1, 'stajyer'],
      ['b', 2, 'muhasebe'],
      ['c', 3, 'itci'], // İK borrows the monitor, the one object nobody's role uses
      ['d', 4, 'satisci'],
    ]
  );
  const two = mod.assignShapes([
    { id: 'x', charId: 'ik' },
    { id: 'y', charId: 'guvenlik' },
  ]);
  assert.deepEqual([...two.values()], ['stajyer', 'muhasebe']);
  assert.equal(g.phoneView(room.players[2]).thing, 'Monitör');
  assert.equal(g.phoneView(room.players[2]).number, 3);
  g.dispose();
});

test('TV reports: start, falls with push credit, hits buzz the phone, then the ranking', async () => {
  const room = stubRoom(FOUR());
  const g = mod.create(room, {});
  g.start();
  assert.equal(g.sub, 'ready');
  g.onTv({ a: 'go', match: 2 }); // not this match
  assert.equal(g.sub, 'ready');
  g.onTv({ a: 'go', match: 1 });
  assert.equal(g.sub, 'fight');

  g.onTv({ a: 'hit', match: 1, id: 'b' });
  assert.deepEqual(room.sent.pop(), { id: 'b', msg: { t: 'buzz', kind: 'hit' } });
  g.onTv({ a: 'fall', match: 1, id: 'b', by: 'a', step: 900 });
  g.onTv({ a: 'fall', match: 1, id: 'b', by: 'a', step: 950 }); // already out: ignored
  g.onTv({ a: 'fall', match: 1, id: 'zz', by: 'a', step: 950 }); // not a player: ignored
  g.onTv({ a: 'fall', match: 1, id: 'c', by: 'c', step: 1200 }); // walked off: no credit
  g.onTv({ a: 'fall', match: 1, id: 'd', by: null, step: 1200 }); // same step as c: shared place
  assert.deepEqual(room.out, ['b', 'c', 'd']);
  assert.deepEqual(g.stats.pushOuts, { a: 1 });
  assert.equal(room.players[0].stats.pushOuts, 1);
  assert.equal(room.news[0], '🛗 B düştü. İten: A');
  assert.equal(room.news[1], '🛗 C asansörden düştü!');
  assert.equal(g.isAlive('a'), true);
  assert.equal(g.canSplash('b'), false);
  assert.equal(g.phoneView(room.players[1]).out, true);
  assert.equal(g.phoneView(room.players[0]).aliveCount, 1);

  g.onTv({ a: 'end', match: 1 });
  assert.equal(g.sub, 'end');
  g.onTv({ a: 'fall', match: 1, id: 'a', step: 1300 }); // after the end: ignored
  await new Promise((r) => setTimeout(r, 4600)); // the winner stays on the TV for 4.5 s
  assert.equal(room.finished.length, 1);
  assert.deepEqual(room.finished[0].ranking, [['a'], ['c', 'd'], ['b']]);
  g.dispose();
});

test('a new lead TV restarts the match among those still standing; old reports are ignored', () => {
  const room = stubRoom(FOUR());
  const g = mod.create(room, {});
  g.start();
  g.onTv({ a: 'go', match: 1 });
  g.onTv({ a: 'fall', match: 1, id: 'a', step: 2000 });
  g.onLeadTvGone();
  assert.equal(g.match, 2);
  assert.equal(g.sub, 'ready');
  assert.deepEqual(g.tvState().out, ['a']);
  g.onTv({ a: 'fall', match: 1, id: 'b', step: 2100 }); // from the old match
  assert.equal(g.isAlive('b'), true);
  g.onTv({ a: 'go', match: 2 });
  g.onTv({ a: 'fall', match: 2, id: 'b', step: 100 }); // early in the new match, still later than a
  g.end();
  assert.deepEqual(g.ranking(), [['c', 'd'], ['b'], ['a']]);
  g.dispose();
});

test('a match no TV reports still ends: everyone standing shares first place', async () => {
  const room = stubRoom(FOUR(), { liveMatchMs: 30 });
  room.ms = () => 1;
  const g = mod.create(room, {});
  g.start();
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(room.finished.length, 1);
  assert.deepEqual(room.finished[0].ranking, [['a', 'b', 'c', 'd']]);
  g.dispose();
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
  room.round = { key: 'asansor', mod, out: new Set(), splashAt: new Map(), sabotageLeft: new Map(), bets: new Map(), tasks: new Map() };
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
  assert.equal(room.leadTv(), tv1);
  room.handleTv(tv2, { t: 'live', a: 'end', match: 1 });
  assert.equal(room.game.sub, 'ready', 'a second TV cannot end the match');
  room.handleTv(tv1, { t: 'live', a: 'go', match: 1 });
  room.handleTv(tv1, { t: 'live', a: 'fall', match: 1, id: players[2].id, by: players[0].id, step: 600 });
  assert.equal(room.round.out.has(players[2].id), true, 'the fall eliminates the player');
  room.removeTv(tv2);
  assert.equal(room.game.match, 1, 'a non-lead TV leaving changes nothing');
  room.removeTv(tv1);
  assert.equal(room.game.match, 2);
  assert.equal(room.leadTv(), null);
  room.dispose();
});

test('room: an eliminated player\'s coffee goes to the TV floor, not to the victim\'s screen', () => {
  const { room, players, conns } = roomInPlay();
  const tv = fakeConn();
  room.addTv(tv);
  room.handleTv(tv, { t: 'live', a: 'go', match: 1 });
  room.handleTv(tv, { t: 'live', a: 'fall', match: 1, id: players[2].id, step: 300 });
  const before = conns[0].sent.length;
  room.splash(players[2], players[0].id);
  const toTv = tv.sent.map((m) => JSON.parse(m)).filter((m) => m.t === 'live');
  assert.deepEqual(toTv, [{ t: 'live', a: 'splash', id: players[0].id, match: 1 }]);
  const toVictim = conns[0].sent.slice(before).map((m) => JSON.parse(m));
  assert.ok(!toVictim.some((m) => m.t === 'splash'), 'no coffee blobs on the controller');
  assert.ok(toVictim.some((m) => m.t === 'buzz' && m.kind === 'slip'), 'the victim feels it');
  room.splash(players[2], players[1].id); // the coffee machine needs 6 s to refill
  assert.equal(tv.sent.map((m) => JSON.parse(m)).filter((m) => m.t === 'live').length, 1);
  room.dispose();
});
