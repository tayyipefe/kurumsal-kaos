'use strict';
// Lobby, reconnect and raw WebSocket protocol tests.

const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const crypto = require('node:crypto');
const { startServer, tvClient, phoneClient, FakeClient, sleep } = require('./helpers');

async function lobbyWith(port, names) {
  const tv = await tvClient(port);
  const code = tv.lastMsg('tvRoom').code;
  const chars = ['stajyer', 'muhasebe', 'itci', 'satisci'];
  const phones = [];
  for (const n of names) phones.push(await phoneClient(port, code, n));
  phones.forEach((p, i) => p.send({ t: 'pickChar', charId: chars[i] }));
  await tv.waitFor((c) => c.state.players.length === names.length && c.state.players.every((p) => p.charId), 3000, 'chars');
  return { tv, code, phones };
}

test('a phone that leaves the lobby neither blocks the start nor keeps the host role', { timeout: 20000 }, async () => {
  const { game, port } = await startServer();
  const { tv, phones } = await lobbyWith(port, ['Efe', 'Ayşe', 'Mert']);
  try {
    await phones[0].close();
    await phones[1].waitFor((c) => c.view && c.view.screen === 'lobby' && c.view.me.host, 3000, 'host handoff');
    await tv.waitFor((c) => c.state.canStart && c.state.players.find((p) => p.host).name === 'Ayşe', 3000, 'tv host');

    phones[2].send({ t: 'start' }); // not the host
    await sleep(80);
    assert.equal(tv.state.phase, 'lobby');

    phones[1].send({ t: 'start' });
    await tv.waitFor((c) => c.state.phase === 'intro', 3000, 'intro');
    assert.deepEqual(
      tv.state.players.map((p) => p.name),
      ['Ayşe', 'Mert'],
      'the dropped phone is not taken into the game'
    );
  } finally {
    for (const p of phones) await p.close();
    await tv.close();
    await game.close();
  }
});

test('a phone can come back mid-game with its token; strangers cannot join', { timeout: 20000 }, async () => {
  const { game, port } = await startServer();
  const { tv, code, phones } = await lobbyWith(port, ['Efe', 'Ayşe']);
  const extra = [];
  try {
    phones[0].send({ t: 'start' });
    await tv.waitFor((c) => c.state.phase === 'intro', 3000, 'intro');
    const { id, token } = phones[1].lastMsg('joined');
    await phones[1].close();
    await tv.waitFor((c) => c.state.players.find((p) => p.id === id).connected === false, 3000, 'shown offline');

    const back = new FakeClient(port, 'Ayşe again');
    extra.push(back);
    await back.opened;
    back.send({ t: 'join', code, name: 'Ayşe', token });
    await back.waitFor((c) => c.lastMsg('joined') && c.view, 3000, 'rejoin');
    assert.equal(back.lastMsg('joined').id, id, 'same player comes back');
    assert.equal(back.view.me.charId, 'muhasebe');
    await tv.waitFor((c) => c.state.players.find((p) => p.id === id).connected, 3000, 'shown online');

    const stranger = await phoneClient(port, code, 'Yabancı');
    extra.push(stranger);
    assert.match(stranger.lastMsg('error').msg, /Oyun başladı/);

    const faker = new FakeClient(port, 'faker');
    extra.push(faker);
    await faker.opened;
    faker.send({ t: 'join', code, name: 'Ayşe', token: 'f'.repeat(24) });
    await faker.waitFor((c) => c.lastMsg('error') || c.lastMsg('joined'), 3000, 'faker reply');
    assert.ok(faker.lastMsg('error') && !faker.lastMsg('joined'), 'a wrong token is not enough after the start');
  } finally {
    for (const p of [...phones, ...extra]) await p.close();
    await tv.close();
    await game.close();
  }
});

// ---------------- raw WebSocket frames ----------------

function frame(opcode, payload, fin = true) {
  const mask = crypto.randomBytes(4);
  const data = Buffer.from(payload);
  const masked = Buffer.from(data.map((b, i) => b ^ mask[i & 3]));
  let head;
  if (data.length < 126) {
    head = Buffer.from([(fin ? 0x80 : 0) | opcode, 0x80 | data.length]);
  } else {
    head = Buffer.alloc(4);
    head[0] = (fin ? 0x80 : 0) | opcode;
    head[1] = 0x80 | 126;
    head.writeUInt16BE(data.length, 2);
  }
  return Buffer.concat([head, mask, masked]);
}

function rawSocket(port) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(port, '127.0.0.1');
    const key = crypto.randomBytes(16).toString('base64');
    let buf = Buffer.alloc(0);
    let upgraded = false;
    const frames = [];
    const waiters = [];
    const flush = () => {
      for (const w of waiters.splice(0)) {
        const f = frames.find(w.pred);
        if (f) w.resolve(f);
        else waiters.push(w);
      }
    };
    sock.on('error', reject);
    sock.on('close', () => {
      sock.closedFlag = true;
      for (const w of waiters.splice(0)) w.resolve(null);
    });
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (!upgraded) {
        const end = buf.indexOf('\r\n\r\n');
        if (end < 0) return;
        const head = buf.subarray(0, end).toString();
        buf = buf.subarray(end + 4);
        upgraded = true;
        const accept = crypto
          .createHash('sha1')
          .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
          .digest('base64');
        assert.match(head, /^HTTP\/1\.1 101/);
        assert.ok(head.includes(`Sec-WebSocket-Accept: ${accept}`), 'correct accept key');
        resolve({
          sock,
          send: (b) => sock.write(b),
          next: (pred) =>
            new Promise((res) => {
              waiters.push({ pred, resolve: res });
              flush();
            }),
        });
      }
      // Server frames are never masked and stay small in these tests.
      while (buf.length >= 2) {
        let len = buf[1] & 0x7f;
        let off = 2;
        if (len === 126) {
          if (buf.length < 4) break;
          len = buf.readUInt16BE(2);
          off = 4;
        }
        if (buf.length < off + len) break;
        frames.push({ opcode: buf[0] & 0x0f, data: buf.subarray(off, off + len).toString() });
        buf = buf.subarray(off + len);
      }
      flush();
    });
    sock.write(
      'GET /ws HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
        `Sec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`
    );
  });
}

test('websocket server: fragments, ping/pong, and oversized frames', { timeout: 10000 }, async () => {
  const { game, port } = await startServer();
  try {
    const ws = await rawSocket(port);
    // A text message split in two fragments arrives as one message.
    ws.send(frame(0x1, '{"t":"pi', false));
    ws.send(frame(0x0, 'ng"}', true));
    const pong = await ws.next((f) => f.opcode === 0x1 && f.data.includes('pong'));
    assert.equal(pong.data, '{"t":"pong"}');
    // A control ping is echoed as a pong frame.
    ws.send(frame(0x9, 'hey'));
    const ctl = await ws.next((f) => f.opcode === 0xa);
    assert.equal(ctl.data, 'hey');
    ws.sock.destroy();

    // A frame that claims to be larger than 64 KB closes the connection.
    const big = await rawSocket(port);
    const head = Buffer.alloc(10);
    head[0] = 0x81;
    head[1] = 0x80 | 127;
    head.writeUInt32BE(0, 2);
    head.writeUInt32BE(70000, 6);
    big.send(head);
    const closeFrame = await big.next((f) => f.opcode === 0x8);
    assert.ok(closeFrame, 'server sends a close frame');
    big.sock.destroy();

    // Unmasked client frames are a protocol error.
    const bad = await rawSocket(port);
    bad.send(Buffer.from([0x81, 0x02, 0x7b, 0x7d]));
    assert.ok(await bad.next((f) => f.opcode === 0x8), 'unmasked frame is refused');
    bad.sock.destroy();
  } finally {
    await game.close();
  }
});

test('http: pages are served and paths cannot escape the public folder', { timeout: 10000 }, async () => {
  const { game, port } = await startServer();
  try {
    const base = `http://127.0.0.1:${port}`;
    const phone = await fetch(`${base}/?oda=ABCD`);
    assert.equal(phone.status, 200);
    assert.match(await phone.text(), /Kurumsal Kaos/);
    const tv = await fetch(`${base}/tv`);
    assert.equal(tv.status, 200);
    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);
    for (const p of ['/..%2fpackage.json', '/%2e%2e/server/room.js', '/../package.json']) {
      const r = await fetch(base + p);
      assert.notEqual(r.status, 200, `${p} must not be served`);
    }
  } finally {
    await game.close();
  }
});
