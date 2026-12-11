'use strict';
// Test helpers: a fake phone / TV client built on Node's global WebSocket.

const { createGameServer } = require('../server/hub');
const P = require('../public/shared/protocol');

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class FakeClient {
  constructor(port, label) {
    this.label = label;
    this.raw = [];
    this.msgs = [];
    this.view = null;
    this.state = null;
    this.waiters = [];
    this.onView = null;
    this.binary = [];
    this.onBinary = null;
    this.ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    this.ws.binaryType = 'arraybuffer';
    this.opened = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      if (typeof ev.data !== 'string') {
        const bytes = new Uint8Array(ev.data);
        this.binary.push(bytes);
        if (this.onBinary) this.onBinary(bytes);
        this.check();
        return;
      }
      const text = ev.data;
      const msg = JSON.parse(text);
      const phase = msg.t === 'state' ? msg.s.phase : this.state ? this.state.phase : '';
      this.raw.push({ phase, text });
      this.msgs.push(msg);
      if (msg.t === 'view') {
        this.view = msg.v;
        if (this.onView) this.onView(msg.v);
      }
      if (msg.t === 'state') this.state = msg.s;
      this.check();
    });
    this.closed = new Promise((resolve) => this.ws.addEventListener('close', resolve, { once: true }));
  }

  send(obj) {
    if (this.ws.readyState === 1) this.ws.send(JSON.stringify(obj));
  }

  sendBytes(bytes) {
    if (this.ws.readyState === 1) this.ws.send(bytes);
  }

  /** One live input frame, as the phone sends it during a mini-game. */
  sendInput(o) {
    this.sendBytes(P.encodeInput(o));
  }

  check() {
    this.waiters = this.waiters.filter((w) => {
      let ok = false;
      try {
        ok = w.pred(this);
      } catch {
        ok = false;
      }
      if (ok) {
        clearTimeout(w.timer);
        w.resolve(this);
      }
      return !ok;
    });
  }

  waitFor(pred, timeout = 8000, what = 'condition') {
    return new Promise((resolve, reject) => {
      if (pred(this)) {
        resolve(this);
        return;
      }
      const w = { pred, resolve };
      w.timer = setTimeout(() => {
        this.waiters = this.waiters.filter((x) => x !== w);
        reject(new Error(`${this.label}: timed out waiting for ${what}`));
      }, timeout);
      this.waiters.push(w);
    });
  }

  lastMsg(t) {
    for (let i = this.msgs.length - 1; i >= 0; i--) if (this.msgs[i].t === t) return this.msgs[i];
    return null;
  }

  close() {
    this.ws.close();
    return this.closed;
  }
}

async function startServer(opts = {}) {
  const game = createGameServer({ timeScale: 0.05, rng: mulberry32(42), host: '192.168.1.50', ...opts });
  const port = await game.listen(0, '127.0.0.1');
  return { game, port };
}

async function tvClient(port) {
  const tv = new FakeClient(port, 'tv');
  await tv.opened;
  tv.send({ t: 'tv' });
  await tv.waitFor((c) => c.lastMsg('tvRoom') && c.state, 3000, 'tvRoom');
  return tv;
}

async function phoneClient(port, code, name, label = name) {
  const ph = new FakeClient(port, label);
  await ph.opened;
  ph.send({ t: 'join', code, name });
  await ph.waitFor((c) => c.lastMsg('joined') || c.lastMsg('error'), 3000, 'join reply');
  return ph;
}

module.exports = { FakeClient, startServer, tvClient, phoneClient, sleep, mulberry32, P };
