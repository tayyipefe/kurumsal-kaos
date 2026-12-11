'use strict';
// Live input: phones send 20-byte frames during a mini-game, the server forwards each one to
// the room's TV untouched behind a [0x81, slot] header. Ported from the Unity brawler's relay.

const test = require('node:test');
const assert = require('node:assert/strict');
const { FakeClient, startServer, tvClient, phoneClient, sleep, P } = require('./helpers');

async function withRoom(opts, fn) {
  const { game, port } = await startServer(opts);
  const clients = [];
  const track = (c) => (clients.push(c), c);
  try {
    const tv = track(await tvClient(port));
    const code = tv.lastMsg('tvRoom').code;
    await fn({ game, port, tv, code, room: game.rooms.get(code), track });
  } finally {
    for (const c of clients) await c.close();
    await game.close();
  }
}

test('players get a seat number; it reaches the TV and survives a rejoin', async () => {
  await withRoom({}, async ({ port, tv, code, track }) => {
    const a = track(await phoneClient(port, code, 'Ayşe'));
    const b = track(await phoneClient(port, code, 'Bora'));
    assert.equal(a.lastMsg('joined').slot, 0);
    assert.equal(b.lastMsg('joined').slot, 1);
    await tv.waitFor((c) => c.state && c.state.players.length === 2, 3000, 'two players on TV');
    assert.deepEqual(
      tv.state.players.map((p) => [p.name, p.slot]),
      [
        ['Ayşe', 0],
        ['Bora', 1],
      ]
    );
    const token = a.lastMsg('joined').token;
    await a.close();
    const again = track(new FakeClient(port, 'Ayşe again'));
    await again.opened;
    again.send({ t: 'join', code, token });
    await again.waitFor((c) => c.lastMsg('joined'), 3000, 'rejoin');
    assert.equal(again.lastMsg('joined').slot, 0, 'same seat after coming back');
  });
});

test('input frames reach the TV tagged with the seat, untouched and in order', async () => {
  await withRoom({}, async ({ port, tv, code, room, track }) => {
    const a = track(await phoneClient(port, code, 'A'));
    const b = track(await phoneClient(port, code, 'B'));
    for (let i = 1; i <= 50; i++) {
      a.sendInput({ seq: i, x: 0.25, y: 1, buttons: P.BTN_GRAB, hitCount: i });
      b.sendInput({ seq: i, x: -1, y: 0, beta: 30, gamma: -12.5 });
    }
    await tv.waitFor((c) => c.binary.length === 100, 3000, '100 frames');
    const frames = tv.binary.map((bytes) => P.decodeHostFrame(bytes));
    assert.ok(frames.every(Boolean), 'every frame is a valid TV frame');
    const fromA = frames.filter((f) => f.slot === 0);
    const fromB = frames.filter((f) => f.slot === 1);
    assert.deepEqual(
      fromA.map((f) => f.seq),
      Array.from({ length: 50 }, (_, i) => i + 1)
    );
    assert.equal(fromA[49].hitCount, 50);
    assert.equal(fromA[0].grab, true);
    assert.equal(fromB[0].x, -1);
    assert.equal(fromB[0].gamma, -12.5);

    // Garbage is dropped, the stream goes on, and the game itself is not disturbed.
    a.sendBytes(new Uint8Array([1, 2, 3]));
    a.sendBytes(new Uint8Array(20).fill(9));
    a.send({ t: 'nonsense' });
    a.sendInput({ seq: 51 });
    await tv.waitFor((c) => c.binary.length === 101, 2000, 'frame after garbage');
    assert.equal(P.decodeHostFrame(tv.binary[100]).seq, 51);
    assert.equal(room.players[0].input.bad, 2);
    assert.equal(a.binary.length + b.binary.length, 0, 'phones never get input frames');
  });
});

test('phones over the rate limit are throttled', async () => {
  await withRoom({ input: { maxInputHz: 30 } }, async ({ port, tv, code, room, track }) => {
    const a = track(await phoneClient(port, code, 'A'));
    for (let i = 0; i < 100; i++) a.sendInput({ seq: i });
    await sleep(300);
    assert.equal(tv.binary.length, 30);
    assert.equal(room.players[0].input.dropped, 70);
  });
});

test('every TV of the room gets the frames', async () => {
  await withRoom({}, async ({ port, tv, code, track }) => {
    const second = track(new FakeClient(port, 'tv2'));
    await second.opened;
    second.send({ t: 'tv', code, key: tv.lastMsg('tvRoom').key });
    await second.waitFor((c) => c.lastMsg('tvRoom'), 3000, 'second TV joined');
    assert.equal(second.lastMsg('tvRoom').code, code);
    const a = track(await phoneClient(port, code, 'A'));
    a.sendInput({ seq: 9 });
    await tv.waitFor((c) => c.binary.length === 1, 2000, 'first TV');
    await second.waitFor((c) => c.binary.length === 1, 2000, 'second TV');
    assert.equal(P.decodeHostFrame(tv.binary[0]).seq, 9);
    assert.equal(P.decodeHostFrame(second.binary[0]).seq, 9);
  });
});

const withTimeout = (p, ms) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`frame lost (no arrival in ${ms} ms)`)), ms).unref())]);
const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];

test('latency: phone -> TV one-way on loopback', { timeout: 30000 }, async (t) => {
  await withRoom({ input: { maxInputHz: 1e6 } }, async ({ port, tv, code, track }) => {
    const phone = track(await phoneClient(port, code, 'Ölçüm'));
    const samples = [];
    let pending = null;
    tv.onBinary = () => pending && pending();
    for (let i = 0; i < 600; i++) {
      const arrived = new Promise((r) => (pending = r));
      const t0 = performance.now();
      phone.sendInput({ seq: i, x: Math.sin(i / 10) });
      await withTimeout(arrived, 2000);
      if (i >= 100) samples.push(performance.now() - t0); // skip warm-up (JIT, socket buffers)
    }
    samples.sort((a, b) => a - b);
    const p50 = pct(samples, 50);
    const p99 = pct(samples, 99);
    t.diagnostic(`one-way latency over loopback: p50 ${p50.toFixed(3)} ms, p99 ${p99.toFixed(3)} ms, max ${samples[samples.length - 1].toFixed(3)} ms`);
    assert.ok(p50 < 5, `p50 ${p50} ms`);
    assert.ok(p99 < 25, `p99 ${p99} ms`);
  });
});

test('4 phones at 120 Hz: nothing dropped, order kept per phone', { timeout: 30000 }, async () => {
  await withRoom({}, async ({ port, tv, code, track }) => {
    const phones = [];
    for (let i = 0; i < 4; i++) phones.push(track(await phoneClient(port, code, `P${i}`)));
    const PER_PHONE = 120;
    await Promise.all(
      phones.map(async (ph) => {
        for (let s = 1; s <= PER_PHONE; s++) {
          ph.sendInput({ seq: s, x: (s % 20) / 20 - 0.5, buttons: s % 2 ? P.BTN_HIT : 0, hitCount: s });
          await sleep(8);
        }
      })
    );
    await tv.waitFor((c) => c.binary.length === PER_PHONE * 4, 5000, 'all frames');
    const bySlot = new Map();
    for (const bytes of tv.binary) {
      const f = P.decodeHostFrame(bytes);
      if (!bySlot.has(f.slot)) bySlot.set(f.slot, []);
      bySlot.get(f.slot).push(f.seq);
    }
    assert.equal(bySlot.size, 4);
    for (const seqs of bySlot.values()) {
      assert.deepEqual(seqs, Array.from({ length: PER_PHONE }, (_, i) => i + 1));
    }
  });
});
