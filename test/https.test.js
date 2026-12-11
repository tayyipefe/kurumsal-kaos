'use strict';
// Encrypted mode: phones use https + wss with a self-signed certificate (needed for tilt),
// the TV stays on the plain loopback listener. Ported from the Unity brawler's relay. The test trusts exactly the generated
// certificate (no verification is switched off), which also proves its names are right.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tls = require('node:tls');
const https = require('node:https');
const crypto = require('node:crypto');
const { makeCert, findOpenSsl } = require('../tools/make-cert');
const { FakeClient, startServer, P } = require('./helpers');

function httpsGet(url, ca) {
  return new Promise((resolve, reject) => {
    https.get(url, { ca }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    }).on('error', reject);
  });
}

// Tiny WebSocket client over a verified TLS socket.
function wssClient(port, ca) {
  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host: '127.0.0.1', port, ca, servername: 'localhost' }, () => {
      const key = crypto.randomBytes(16).toString('base64');
      sock.write(
        `GET /ws HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
          `Sec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`
      );
    });
    sock.on('error', reject);
    let buf = Buffer.alloc(0);
    let upgraded = false;
    const texts = [];
    const waiters = [];
    const frame = (opcode, payload) => {
      const data = Buffer.from(payload);
      const mask = crypto.randomBytes(4);
      const head = Buffer.from([0x80 | opcode, 0x80 | data.length]);
      return Buffer.concat([head, mask, Buffer.from(data.map((b, i) => b ^ mask[i & 3]))]);
    };
    const client = {
      sendText: (o) => sock.write(frame(0x1, JSON.stringify(o))),
      sendBytes: (b) => sock.write(frame(0x2, b)),
      waitText: (pred) =>
        new Promise((res) => {
          const hit = texts.find(pred);
          if (hit) res(hit);
          else waiters.push({ pred, res });
        }),
      close: () => sock.destroy(),
      authorized: () => sock.authorized,
    };
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (!upgraded) {
        const end = buf.indexOf('\r\n\r\n');
        if (end < 0) return;
        if (!/^HTTP\/1\.1 101/.test(buf.subarray(0, end).toString())) return reject(new Error('no upgrade'));
        buf = buf.subarray(end + 4);
        upgraded = true;
        resolve(client);
      }
      for (;;) {
        if (buf.length < 2) break;
        let len = buf[1] & 0x7f;
        let off = 2;
        if (len === 126) {
          if (buf.length < 4) break;
          len = buf.readUInt16BE(2);
          off = 4;
        }
        if (buf.length < off + len) break;
        if ((buf[0] & 0x0f) === 0x1) {
          const msg = JSON.parse(buf.subarray(off, off + len).toString());
          texts.push(msg);
          for (const w of waiters.splice(0)) (w.pred(msg) ? w.res(msg) : waiters.push(w));
        }
        buf = buf.subarray(off + len);
      }
    });
  });
}

test('https + wss: phones join and send input over a verified TLS connection', { skip: !findOpenSsl() && 'OpenSSL not found' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kaos-cert-'));
  const { ips } = makeCert(dir);
  assert.ok(ips.includes('127.0.0.1'));
  const certPem = fs.readFileSync(path.join(dir, 'cert.pem'));
  const cert = new crypto.X509Certificate(certPem);
  assert.match(cert.subjectAltName, /IP Address:127\.0\.0\.1/);
  assert.match(cert.subjectAltName, /DNS:localhost/);
  const days = (new Date(cert.validTo) - new Date(cert.validFrom)) / 86400000;
  assert.ok(days <= 825, 'iOS accepts at most 825 days');

  const { game: server } = await startServer({ tls: { key: fs.readFileSync(path.join(dir, 'key.pem')), cert: certPem } });
  let host = null;
  let phone = null;
  try {
    // The TV opens on the plain local listener, so it never sees a certificate warning.
    host = new FakeClient(server.localPort, 'tv');
    await host.opened;
    host.send({ t: 'tv' });
    await host.waitFor((c) => c.lastMsg('tvRoom'), 3000, 'tvRoom');
    const hosted = host.lastMsg('tvRoom');
    assert.ok(hosted.joinUrl.startsWith(`https://192.168.1.50:${server.phonePort}/`));

    assert.equal(await httpsGet(`https://127.0.0.1:${server.phonePort}/`, certPem), 200);
    await assert.rejects(httpsGet(`https://127.0.0.1:${server.phonePort}/`, undefined), 'untrusted without the certificate');

    phone = await wssClient(server.phonePort, certPem);
    assert.equal(phone.authorized(), true, 'certificate verified for 127.0.0.1');
    phone.sendText({ t: 'join', code: hosted.code, name: 'Şifreli' });
    const joined = await phone.waitText((m) => m.t === 'joined');
    assert.equal(joined.slot, 0);
    phone.sendBytes(P.encodeInput({ seq: 7, x: -0.5, beta: 12 }));
    await host.waitFor((c) => c.binary.length === 1, 3000, 'input over wss');
    const f = P.decodeHostFrame(host.binary[0]);
    assert.equal(f.seq, 7);
    assert.equal(f.beta, 12);

    // Plain http on the phone port is not served when TLS is on.
    await assert.rejects(fetch(`http://127.0.0.1:${server.phonePort}/health`));
  } finally {
    if (phone) phone.close();
    if (host) await host.close();
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
