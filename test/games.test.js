'use strict';
// Unit tests for the rule logic of single mini-games, run against a stub room.

const test = require('node:test');
const assert = require('node:assert/strict');
const finalMod = require('../server/games/final');
const butceMod = require('../server/games/butce');
const kahveMod = require('../server/games/kahve');
const { Room } = require('../server/room');

function makePlayer(id, money = 0, items = []) {
  return {
    id,
    name: id.toUpperCase(),
    charId: 'stajyer',
    money,
    items: items.slice(),
    connected: true,
    stats: { bribesGiven: 0, bribeAmount: 0 },
  };
}

function stubRoom(players, extra = {}) {
  const room = {
    players,
    finished: [],
    sent: [],
    news: [],
    ms: () => 1e7, // timers never fire on their own; tests drive the steps
    markDirty() {},
    player: (id) => players.find((p) => p.id === id),
    finishGame: (r) => room.finished.push(r),
    sendTo: (id, msg) => room.sent.push({ id, msg }),
    pushNews: (text) => room.news.push(text),
    ...extra,
  };
  return room;
}

// ---------------- Final: Terfi Merdiveni ----------------

function startFinal(players, startSteps) {
  const room = stubRoom(players, { final: { startSteps } });
  const g = finalMod.create(room, {});
  g.start();
  return { room, g };
}

function stepOf(g, id) {
  return g.reveal.find((r) => r.id === id);
}

test('final: head start comes from money, capped at 6 steps', () => {
  assert.equal(finalMod.startStep(0), 0);
  assert.equal(finalMod.startStep(249), 0);
  assert.equal(finalMod.startStep(500), 2);
  assert.equal(finalMod.startStep(99999), 6);
});

test('final: a dig at the bottom shows the real (clamped) change', () => {
  const a = makePlayer('a');
  const b = makePlayer('b');
  const { g } = startFinal([a, b], { a: 1, b: 0 });
  try {
    g.onInput(a, { a: 'choose', action: 'work' });
    g.onInput(b, { a: 'choose', action: 'dig', target: 'a' });
    g.resolve();
    // a: +2 from work, -3 from the dig = -1, from 1 to 0.
    assert.equal(stepOf(g, 'a').step, 0);
    assert.equal(stepOf(g, 'a').delta, -1);
    assert.deepEqual(stepOf(g, 'a').notes, ['dug']);
    assert.equal(stepOf(g, 'b').delta, 0);
  } finally {
    g.dispose();
  }
});

test('final: digging a guard backfires on the digger', () => {
  const a = makePlayer('a');
  const b = makePlayer('b');
  const { g } = startFinal([a, b], { a: 5, b: 5 });
  try {
    g.onInput(a, { a: 'choose', action: 'guard' });
    g.onInput(b, { a: 'choose', action: 'dig', target: 'a' });
    g.resolve();
    assert.equal(stepOf(g, 'a').step, 6);
    assert.equal(stepOf(g, 'b').step, 3);
    assert.deepEqual(stepOf(g, 'b').notes, ['backfire']);
  } finally {
    g.dispose();
  }
});

test('final: suck costs money; the nephew item gives +2 and blocks digs', () => {
  const a = makePlayer('a', 0, ['yegen']);
  const b = makePlayer('b', 200);
  const { g } = startFinal([a, b], { a: 3, b: 3 });
  try {
    g.onInput(a, { a: 'choose', action: 'work', item: 'yegen' });
    g.onInput(b, { a: 'choose', action: 'suck' });
    g.resolve();
    assert.equal(stepOf(g, 'a').step, 7); // 3 + 2 work + 2 nephew
    assert.equal(stepOf(g, 'b').step, 7); // 3 + 4 suck
    assert.equal(b.money, 50);
    assert.deepEqual(a.items, [], 'used item is gone');
  } finally {
    g.dispose();
  }
  const c = makePlayer('c', 0, ['yegen']);
  const d = makePlayer('d');
  const second = startFinal([c, d], { c: 4, d: 4 });
  try {
    second.g.onInput(c, { a: 'choose', action: 'work', item: 'yegen' });
    second.g.onInput(d, { a: 'choose', action: 'dig', target: 'c' });
    second.g.resolve();
    assert.equal(stepOf(second.g, 'c').step, 8);
    assert.deepEqual(stepOf(second.g, 'd').notes, ['blocked']);
  } finally {
    second.g.dispose();
  }
});

test('final: the file item cancels the target move, and a canceled suck is free', () => {
  const a = makePlayer('a', 0, ['dosya']);
  const b = makePlayer('b', 300);
  const { g } = startFinal([a, b], { a: 2, b: 2 });
  try {
    g.onInput(a, { a: 'choose', action: 'work', item: 'dosya', itemTarget: 'b' });
    g.onInput(b, { a: 'choose', action: 'suck' });
    g.resolve();
    assert.equal(stepOf(g, 'b').step, 2);
    assert.deepEqual(stepOf(g, 'b').notes, ['canceled']);
    assert.equal(b.money, 300);
  } finally {
    g.dispose();
  }
});

test('final: invalid moves are ignored and a silent player just works', () => {
  const a = makePlayer('a', 100);
  const b = makePlayer('b');
  const { g } = startFinal([a, b], { a: 0, b: 0 });
  try {
    g.onInput(a, { a: 'choose', action: 'suck' }); // not enough money
    g.onInput(a, { a: 'choose', action: 'dig', target: 'a' }); // cannot dig yourself
    g.onInput(a, { a: 'choose', action: 'work', item: 'mesai' }); // item not owned
    g.onInput(a, { a: 'choose', action: 'fly' });
    assert.equal(g.choices.size, 0);
    g.resolve();
    assert.equal(stepOf(g, 'a').auto, true);
    assert.equal(stepOf(g, 'a').step, 2);
  } finally {
    g.dispose();
  }
});

test('final: ranking is by steps, then by money', () => {
  const a = makePlayer('a', 10);
  const b = makePlayer('b', 90);
  const c = makePlayer('c', 0);
  const { room, g } = startFinal([a, b, c], { a: 14, b: 14, c: 0 });
  try {
    for (const p of [a, b, c]) g.onInput(p, { a: 'choose', action: 'work' });
    g.resolve();
    g.finish();
    assert.equal(room.finished.length, 1);
    assert.deepEqual(room.finished[0].ranking, [['b'], ['a'], ['c']]);
    assert.equal(room.finished[0].steps.a, 15);
  } finally {
    g.dispose();
  }
});

// ---------------- Bütçe Kesintisi ----------------

function startButce(players) {
  const room = stubRoom(players);
  const g = butceMod.create(room, {});
  g.start();
  return { room, g };
}

test('butce: requests are rounded to 50 and kept between 0 and 500', () => {
  const a = makePlayer('a');
  const { g } = startButce([a, makePlayer('b')]);
  try {
    g.onInput(a, { a: 'set', value: 333 });
    assert.equal(g.req.get('a').value, 350);
    g.onInput(a, { a: 'set', value: 9999 });
    assert.equal(g.req.get('a').value, 500);
    g.onInput(a, { a: 'set', value: -40 });
    assert.equal(g.req.get('a').value, 0);
    g.onInput(a, { a: 'set', value: 'abc' });
    assert.equal(g.req.get('a').value, 0);
    g.onInput(a, { a: 'lock', value: 150 });
    g.onInput(a, { a: 'set', value: 450 });
    assert.equal(g.req.get('a').value, 150, 'a locked request cannot change');
  } finally {
    g.dispose();
  }
});

test('butce: everyone gets what they asked when the pool holds', () => {
  const ps = ['a', 'b', 'c'].map((id) => makePlayer(id));
  const { room, g } = startButce(ps);
  try {
    [200, 250, 300].forEach((v, i) => g.onInput(ps[i], { a: 'lock', value: v }));
    g.reveal();
    assert.equal(g.outcome.total, 750);
    assert.equal(g.outcome.exploded, false);
    g.finish();
    assert.deepEqual(room.finished[0].gains, { a: 200, b: 250, c: 300 });
    assert.equal(room.finished[0].headline, 'Bütçe yetti!');
    assert.deepEqual(room.finished[0].ranking, [['c'], ['b'], ['a']]);
  } finally {
    g.dispose();
  }
});

test('butce: an exploded pool fines every greediest player and halves the rest', () => {
  const ps = ['a', 'b', 'c'].map((id) => makePlayer(id));
  const { room, g } = startButce(ps);
  try {
    [300, 300, 250].forEach((v, i) => g.onInput(ps[i], { a: 'lock', value: v }));
    g.reveal();
    assert.equal(g.outcome.exploded, true);
    assert.deepEqual(g.outcome.greedy, ['a', 'b']);
    g.finish();
    assert.deepEqual(room.finished[0].gains, { a: -100, b: -100, c: 120 });
    assert.equal(room.finished[0].headline, 'Bütçe patladı!');
  } finally {
    g.dispose();
  }
});

test('butce: bribes move money at once, reach only the target, at most 3', () => {
  const a = makePlayer('a', 400);
  const b = makePlayer('b', 0);
  const { room, g } = startButce([a, b]);
  try {
    g.onInput(a, { a: 'bribe', target: 'a', amount: 50, msg: 0 }); // not yourself
    g.onInput(a, { a: 'bribe', target: 'b', amount: 70, msg: 0 }); // not a valid amount
    g.onInput(b, { a: 'bribe', target: 'a', amount: 50, msg: 0 }); // b has no money
    assert.equal(a.money, 400);
    for (let i = 0; i < 4; i++) g.onInput(a, { a: 'bribe', target: 'b', amount: 100, msg: 3 });
    assert.equal(a.money, 100, 'only three bribes go through');
    assert.equal(b.money, 300);
    assert.equal(g.inbox.get('b').length, 3);
    assert.equal(g.inbox.get('a').length, 0);
    assert.equal(g.inbox.get('b')[0].from, 'A');
    assert.ok(room.sent.every((s) => s.id === 'b' && s.msg.kind === 'bribe'));
    assert.ok(room.news.every((t) => !t.includes('A')), 'the TV news never names the briber');
  } finally {
    g.dispose();
  }
});

// ---------------- Integrity ----------------

test('kahve: the phone pour time is only trusted within 200 ms of the server time', () => {
  const a = makePlayer('a');
  const room = stubRoom([a], { ms: (x) => x });
  const g = kahveMod.create(room, { out: new Set() });
  const stops = [];
  g.stopPour = (id, ms) => stops.push(ms);
  g.sub = 'pour';
  g.isAlive = () => true;
  const pourFor = (serverMs, claimed) => {
    g.state.get('a').pourStart = Date.now() - serverMs;
    g.onInput(a, { a: 'pourStop', ms: claimed });
  };
  pourFor(1000, 5000);
  pourFor(1000, 0);
  pourFor(1000, 1080);
  pourFor(1000, 'x');
  assert.ok(stops[0] >= 1000 && stops[0] <= 1210, `a claimed long pour is capped (${stops[0]})`);
  assert.ok(stops[1] >= 790 && stops[1] <= 810, `a claimed instant stop is floored (${stops[1]})`);
  assert.equal(stops[2], 1080, 'honest jitter correction is kept');
  assert.ok(stops[3] >= 1000 && stops[3] < 1050, 'no phone time: the server time is used');
});

test('room: during a round the shared screen shows balances from its start', () => {
  const room = new Room('TEST', {});
  const a = makePlayer('a', 300);
  const b = makePlayer('b', 300);
  room.players = [a, b];
  room.round = { out: new Set(), moneyAtStart: new Map([['a', 300], ['b', 300]]) };
  room.phase = 'play';
  a.money -= 120; // won the secret auction
  b.money += 50; // got a secret bribe
  const during = Object.fromEntries(room.publicPlayers().map((p) => [p.id, p.money]));
  assert.deepEqual(during, { a: 300, b: 300 }, 'nothing moves while the round is on');
  room.phase = 'results';
  const after = Object.fromEntries(room.publicPlayers().map((p) => [p.id, p.money]));
  assert.deepEqual(after, { a: 180, b: 350 }, 'the results show the real balances');
});
