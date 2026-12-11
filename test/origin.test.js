'use strict';
// The TV role runs the live mini-games, so it must not be reachable from a phone on the
// Wi-Fi, from other websites open on this computer (cross-site WebSocket hijacking) or
// through DNS rebinding. Browsers always send Origin, so these tests speak raw WebSocket
// over a socket to set Origin and Host freely. Ported from the Unity brawler's relay.

const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const crypto = require('node:crypto');
const http = require('node:http');
const { hostHeaderIsLoopback, originIsOwnPage } = require('../server/hub');
const { startServer } = require('./helpers');

/** Opens a WebSocket with chosen headers, asks to be a TV, resolves with the first reply. */
function tvAttempt(port, headers) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(port, '127.0.0.1');
    const timer = setTimeout(() => {
      sock.destroy();
      reject(new Error('no reply'));
    }, 3000);
    const done = (value) => {
      clearTimeout(timer);
      sock.destroy();
      resolve(value);
    };
    sock.on('error', reject);
    sock.on('connect', () => {
      const lines = [
        'GET /ws HTTP/1.1',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}`,
        'Sec-WebSocket-Version: 13',
        ...Object.entries(headers).map(([k, v]) => `${k}: ${v}`),
      ];
      sock.write(lines.join('\r\n') + '\r\n\r\n');
    });
    let buf = Buffer.alloc(0);
    let upgraded = false;
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (!upgraded) {
        const end = buf.indexOf('\r\n\r\n');
        if (end < 0) return;
        if (!/^HTTP\/1\.1 101/.test(buf.subarray(0, end).toString())) return done({ refused: true });
        buf = buf.subarray(end + 4);
        upgraded = true;
        const payload = Buffer.from(JSON.stringify({ t: 'tv' }));
        const mask = crypto.randomBytes(4);
        sock.write(Buffer.concat([Buffer.from([0x81, 0x80 | payload.length]), mask, payload.map((b, i) => b ^ mask[i & 3])]));
      }
      if (buf.length < 2) return;
      let len = buf[1] & 0x7f;
      let off = 2;
      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        len = Number(buf.readBigUInt64BE(2));
        off = 10;
      }
      if (buf.length < off + len) return;
      done(JSON.parse(buf.subarray(off, off + len).toString()));
    });
  });
}

function get(port, path, host) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path, headers: { Host: host } }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    }).on('error', reject);
  });
}

test('origin rules: only our own pages on this computer, or no Origin at all', () => {
  const ports = [3000, 3001];
  assert.equal(originIsOwnPage(undefined, ports), true, 'non-browser client');
  assert.equal(originIsOwnPage('http://127.0.0.1:3001', ports), true);
  assert.equal(originIsOwnPage('http://localhost:3000', ports), true);
  assert.equal(originIsOwnPage('https://localhost:3000', ports), true);
  assert.equal(originIsOwnPage('http://[::1]:3001', ports), true);
  assert.equal(originIsOwnPage('https://evil.example', ports), false);
  assert.equal(originIsOwnPage('http://127.0.0.1:8080', ports), false, 'another local web app');
  assert.equal(originIsOwnPage('http://192.168.1.50:3000', ports), false, 'a phone page is not a TV');
  assert.equal(originIsOwnPage('null', ports), false, 'sandboxed frame or file://');
  assert.equal(originIsOwnPage('chrome-extension://abc', ports), false);

  assert.equal(hostHeaderIsLoopback('127.0.0.1:3001'), true);
  assert.equal(hostHeaderIsLoopback('localhost:3001'), true);
  assert.equal(hostHeaderIsLoopback('[::1]:3001'), true);
  assert.equal(hostHeaderIsLoopback('evil.example:3001'), false, 'DNS rebinding');
  assert.equal(hostHeaderIsLoopback(''), false);
  assert.equal(hostHeaderIsLoopback(undefined), false);
});

test('another website cannot be the TV; our own TV page can', { timeout: 15000 }, async () => {
  const { game } = await startServer();
  try {
    const local = game.localPort;
    const own = `127.0.0.1:${local}`;

    const plain = await tvAttempt(local, { Host: own });
    assert.equal(plain.t, 'tvRoom', 'no Origin (test client) may be a TV');

    const tvPage = await tvAttempt(local, { Host: own, Origin: `http://${own}` });
    assert.equal(tvPage.t, 'tvRoom', 'our TV page may be a TV');

    const tvOnPhonePort = await tvAttempt(game.phonePort, { Host: `localhost:${game.phonePort}`, Origin: `http://localhost:${game.phonePort}` });
    assert.equal(tvOnPhonePort.t, 'tvRoom', 'the TV page opened on the phone port of this computer works too');

    const evil = await tvAttempt(local, { Host: own, Origin: 'https://evil.example' });
    assert.equal(evil.t, 'error', 'a foreign website is refused');
    assert.match(evil.msg, /yalnızca oyunun çalıştığı bilgisayarda/);

    const evilOnPhonePort = await tvAttempt(game.phonePort, { Host: `127.0.0.1:${game.phonePort}`, Origin: 'https://evil.example' });
    assert.equal(evilOnPhonePort.t, 'error', 'also refused on the phone listener');

    const phonePage = await tvAttempt(game.phonePort, { Host: `192.168.1.50:${game.phonePort}`, Origin: `http://192.168.1.50:${game.phonePort}` });
    assert.equal(phonePage.t, 'error', 'a page opened through the Wi-Fi address is not a TV');

    const rebound = await tvAttempt(local, { Host: `evil.example:${local}`, Origin: `http://evil.example:${local}` });
    assert.equal(rebound.t, 'error', 'DNS rebinding is refused');

    assert.equal(await get(local, '/tv', own), 200);
    assert.equal(await get(local, '/tv', `evil.example:${local}`), 403, 'local pages are not served under a foreign name');
    assert.equal(game.rooms.size, 3, 'only the three allowed TVs made rooms');
  } finally {
    await game.close();
  }
});
