'use strict';
// Evrak Kapışması TV scene (phase 2): the 3D scene follows whole bot matches without a
// browser (canvases are faked), keeps every player, the case and all three archive spots
// on a 16:9 screen and clear of the HUD panels, shows the case where the rules say it is,
// lights the active spot, and frees what it made. The TV page loads the module, the phone
// has a screen for the game, and the test page and its modules are served.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { startServer } = require('./helpers');

const load = (rel) => import(pathToFileURL(path.join(__dirname, '..', 'public', rel)).href);

// Just enough of a 2D canvas for the painted textures: every call is accepted and ignored.
function fakeDocument() {
  const ctx = new Proxy(
    {},
    {
      get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {}, width: 10 })),
      set: (t, k, v) => ((t[k] = v), true),
    }
  );
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
}

const ROLES = ['stajyer', 'muhasebe', 'itci', 'satisci'];
const COLORS = ['#e4572e', '#1f8f52', '#1f4fae', '#7c5ce6'];

// Screen areas the HUD covers, in NDC (-1..1 across, -1 bottom .. 1 top) on a 1920x1080 TV:
// the clock panel top left, the target panel top right (it grows by the delivery bar while
// someone delivers), the player cards along the bottom.
const HUD = [
  { name: 'saat paneli', x0: -1, x1: -0.62, y0: 0.82, y1: 1 },
  { name: 'hedef paneli', x0: 0.6, x1: 1, y0: 0.62, y1: 1 },
  { name: 'oyuncu kartları', x0: -0.62, x1: 0.62, y0: -1, y1: -0.8 },
];
const underHud = (x, y) => HUD.find((r) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1);

test('the TV scene follows bot matches for 2, 3 and 4 players and keeps everything on screen', async () => {
  fakeDocument();
  const THREE = await load('vendor/three/three.module.js');
  const { EvrakScene } = await load('3d/evrak-scene.js');
  const { EvrakGame, STEP } = await load('logic/evrak-kapismasi.js');
  const { EvrakBot, STRATEGIES } = await load('logic/evrak-bot.js');
  const v = new THREE.Vector3();
  const report = [];
  for (const n of [2, 3, 4]) {
    for (const seed of [5, 17]) {
      const players = ROLES.slice(0, n).map((role, i) => ({ id: `p${i + 1}`, number: i + 1, shape: role, color: COLORS[i] }));
      const game = new EvrakGame({ players: players.map((p) => p.id), seed });
      const bots = players.map((p, i) => new EvrakBot(game, p.id, { seed: seed * 13 + i, skill: 0.5 + i * 0.12, strategy: STRATEGIES[i % STRATEGIES.length] }));
      const view = new EvrakScene({ game, players });
      view.resize(1920, 1080);
      let side = 0;
      let low = 0;
      let high = -1;
      let hidden = null;
      let caseChecks = 0;
      let zoneChecks = 0;
      let after = 0;
      while (after < 2 / STEP) {
        for (const b of bots) game.setInput(b.id, b.update(STEP));
        game.advance(STEP);
        view.handle(game.drainEvents());
        view.update(STEP);
        if (game.phase === 'end') after++;
        if (game.phase !== 'fight' || game.fightTime < 0.5) continue;
        view.camera.updateMatrixWorld();
        const look = (x, y, z, what) => {
          v.set(x, y, z).project(view.camera);
          side = Math.max(side, Math.abs(v.x));
          low = Math.min(low, v.y);
          high = Math.max(high, v.y);
          const h = underHud(v.x, v.y);
          if (h && !hidden) hidden = `${what} ${h.name} altında (${v.x.toFixed(2)}, ${v.y.toFixed(2)}), t=${game.fightTime.toFixed(1)}`;
        };
        for (const b of game.bodies) {
          const a = view.actor(b.id);
          look(b.x, 0, b.z, `oyuncu ${b.id} ayağı`);
          look(b.x, a.ch.height, b.z, `oyuncu ${b.id} başı`);
        }
        const c = game.case;
        const kind = c.state === 'none' ? null : c.critical ? 'critical' : 'normal';
        assert.equal(view.cases.normal.visible, kind === 'normal', `${n} oyuncu, seed ${seed}: normal çanta görünürlüğü`);
        assert.equal(view.cases.critical.visible, kind === 'critical', `${n} oyuncu, seed ${seed}: kritik çanta görünürlüğü`);
        if (kind) {
          const m = view.cases[kind];
          look(m.position.x, m.position.y + 0.45, m.position.z, 'çanta');
          if (c.state === 'held') {
            const h = game.body(c.holder);
            const hx = h.px + (h.x - h.px) * game.alpha;
            const hz = h.pz + (h.z - h.pz) * game.alpha;
            assert.ok(Math.hypot(m.position.x - hx, m.position.z - hz) < 1e-6, `${n} oyuncu, seed ${seed}: taşınan çanta taşıyanın üstünde değil`);
            assert.ok(m.position.y > view.actor(c.holder).ch.height * 0.6, `${n} oyuncu, seed ${seed}: taşınan çanta başın üstünde değil`);
          } else assert.ok(Math.hypot(m.position.x - c.x, m.position.z - c.z) < 1e-6, `${n} oyuncu, seed ${seed}: yerdeki çanta yerinde değil`);
          caseChecks++;
        }
        for (const zv of view.floor.zones) {
          assert.equal(zv.beam.visible, zv.z.i === game.zone, `${n} oyuncu, seed ${seed}: ${zv.z.name} ışığı`);
          look(zv.z.x, 0, zv.z.z, zv.z.name);
          zv.sign.getWorldPosition(v);
          look(v.x, v.y + 0.26, v.z, `${zv.z.name} tabelası`);
        }
        zoneChecks++;
        assert.ok(Math.abs(view.floor.panel.position.x - game.panel.x) < 1e-9, 'sürgülü panel kuralların yerinde');
      }
      assert.ok(caseChecks > 500 && zoneChecks > 1000, `${n} oyuncu, seed ${seed}: maç yeterince uzun izlenmedi`);
      assert.ok(view.effects.items.length < 40, `${n} oyuncu, seed ${seed}: ${view.effects.items.length} efekt kaldı`);
      assert.equal(hidden, null, `${n} oyuncu, seed ${seed}: ${hidden}`);
      assert.ok(side < 0.96, `${n} oyuncu, seed ${seed}: yanda ${side.toFixed(2)}`);
      assert.ok(low > -0.96 && high < 0.96, `${n} oyuncu, seed ${seed}: dikeyde ${low.toFixed(2)}..${high.toFixed(2)}`);
      // The winner stays on screen in the end shot.
      view.camera.updateMatrixWorld();
      for (const id of game.ranking[0]) {
        const b = game.body(id);
        v.set(b.x, 1, b.z).project(view.camera);
        assert.ok(Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95, `${n} oyuncu, seed ${seed}: kazanan bitiş çekiminde yok`);
      }
      report.push(`${n}p/s${seed}: yan ${side.toFixed(2)}, alt ${low.toFixed(2)}, üst ${high.toFixed(2)}`);
      view.dispose();
    }
  }
  console.log(`  evrak sahne: ${report.join(' · ')}`);
});

test('the TV page loads the Evrak screen and the phone has a controller for it', () => {
  const pub = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
  assert.match(pub('tv.html'), /<script type="module" src="\/tv-evrak\.js"><\/script>/);
  assert.match(pub('tv.js'), /evrak: \(\) => buildLive\('evrak'\)/);
  const tv = pub('tv-evrak.js');
  assert.match(tv, /toReports\(events, match\)/, 'the TV reports with the tested function');
  assert.match(tv, /KK3D = \{ \.\.\.\(window\.KK3D \|\| \{\}\), evrak:/);
  const phone = pub('phone.js');
  assert.match(phone, /SCREENS\.evrak = /);
  assert.match(phone, /case 'evrak':/);
  assert.match(phone, /OMUZ HAMLESİ/);
  // The action has one name: the old working names must not come back.
  for (const f of ['tv-evrak.js', '3d/evrak-scene.js', 'phone.js', 'evrak-testi.js']) assert.doesNotMatch(pub(f), /KAFA ÇARP|SÜRAT DARBESİ|ÇAĞRI/i, f);
});

test('the Evrak test page and its modules are served', async () => {
  const { game, port } = await startServer();
  try {
    const base = `http://127.0.0.1:${port}`;
    const page = await fetch(`${base}/evrak-testi`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /evrak-testi\.js/);
    for (const file of ['/evrak-testi.js', '/tv-evrak.js', '/3d/evrak-scene.js', '/logic/evrak-kapismasi.js', '/logic/evrak-bot.js']) {
      const res = await fetch(base + file);
      assert.equal(res.status, 200, file);
      assert.match(res.headers.get('content-type'), /javascript/, file);
      await res.arrayBuffer();
    }
  } finally {
    await game.close();
  }
});

// ---------------- the whole TV screen, without a browser ----------------

// A tiny stand-in for the DOM: every element remembers its text, classes and children, and
// querySelector hands back one element per selector, so the test can read what the HUD shows.
class FakeEl {
  constructor() {
    this.children = [];
    this.found = new Map();
    this.textContent = '';
    this.hidden = false;
    this.className = '';
    this.style = { setProperty() {} };
    this.dataset = {};
    this.clientWidth = 1920;
    this.clientHeight = 1080;
    this.offsetWidth = 0;
    const set = new Set();
    this.classList = {
      add: (...c) => c.forEach((x) => set.add(x)),
      remove: (...c) => c.forEach((x) => set.delete(x)),
      toggle: (c, on) => ((on === undefined ? !set.has(c) : on) ? set.add(c) : set.delete(c)),
      contains: (c) => set.has(c),
    };
    this.content = { firstElementChild: null };
  }
  set innerHTML(v) {
    this.content.firstElementChild = new FakeEl();
  }
  querySelector(sel) {
    if (!this.found.has(sel)) this.found.set(sel, new FakeEl());
    return this.found.get(sel);
  }
  appendChild(c) {
    this.children.push(c);
    return c;
  }
  append(...c) {
    this.children.push(...c);
  }
  replaceChildren(...c) {
    this.children = c;
  }
  remove() {
    this.removed = true;
  }
  getContext() {
    return new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {}, width: 10 })), set: (t, k, v) => ((t[k] = v), true) });
  }
}

test('the TV screen runs a match from relayed phone frames: HUD, reports, end card', async () => {
  const realPerformance = globalThis.performance;
  const win = new EventTarget();
  globalThis.window = win;
  globalThis.document = { createElement: () => new FakeEl() };
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  globalThis.innerWidth = 1920;
  globalThis.innerHeight = 1080;
  win.BrawlProtocol = require('../public/shared/protocol.js');
  win.KK = { seatBadge: () => '<svg></svg>' };
  const P = win.BrawlProtocol;
  await import(pathToFileURL(path.join(__dirname, '..', 'public', 'tv-evrak.js')).href);
  assert.equal(typeof win.KK3D.evrak, 'function');
  const { EvrakBot, STRATEGIES } = await load('logic/evrak-bot.js');
  const { ZONE_NAMES } = await load('logic/evrak-kapismasi.js');

  let loop = null;
  let draws = 0;
  const renderer = {
    shadowMap: {},
    domElement: new FakeEl(),
    info: { render: { calls: 0, triangles: 0 } },
    setPixelRatio() {},
    getPixelRatio: () => 1,
    setSize() {},
    render: () => draws++,
    setAnimationLoop: (fn) => (loop = fn),
    dispose() {},
    forceContextLoss() {},
  };
  const sent = [];
  const S = {
    chars: ROLES.map((id, i) => ({ id, color: COLORS[i] })),
    players: ROLES.map((c, i) => ({ id: `p${i + 1}`, name: ['Efe', 'Ayşe', 'Mert', 'Zeynep'][i], charId: c, slot: i })),
    game: {
      key: 'evrak',
      sub: 'ready',
      match: 1,
      seed: 4242,
      roster: ROLES.map((c, i) => ({ id: `p${i + 1}`, number: i + 1, symbol: ['●', '■', '▲', '◆'][i], shape: c, thing: 'x' })),
      scores: { p2: { points: 3, deliveries: 1 } }, // delivered in an earlier match
    },
  };
  const root = new FakeEl();
  const screen = win.KK3D.evrak(root, S, { send: (m) => sent.push(m), makeRenderer: () => renderer });
  const el = root.children[0];
  const hud = (sel) => el.querySelector(sel);
  const game = screen.debug.game;
  const bots = game.bodies.map((b, i) => new EvrakBot(game, b.id, { seed: 99 + i, skill: 0.5 + i * 0.1, strategy: STRATEGIES[i] }));
  const seqs = [0, 0, 0, 0];
  let now = 0;
  let sawCarrier = false;
  let sawHold = false;
  let sawTarget = false;
  for (let f = 0; f < 70 * 60 && !hud('.l3-end').classList.contains('on'); f++) {
    now += 1000 / 60;
    Object.defineProperty(globalThis, 'performance', { value: { now: () => now }, writable: true, configurable: true });
    // Each bot's move goes through the same path a phone's does: a 20-byte frame, the
    // server's [0x81, seat] header, decodeHostFrame on the TV.
    bots.forEach((b, i) => {
      const o = b.update(1 / 60);
      seqs[i] = (seqs[i] + 1) & 0xffff;
      const frame = P.encodeInput({ seq: seqs[i], time: now, x: o.x, y: o.y, buttons: 0, hitCount: o.hitCount });
      screen.input(Uint8Array.from([0x81, i, ...frame]));
    });
    loop(now);
    if (game.phase === 'fight') {
      if (game.zone >= 0 && hud('.ev-target b').textContent === ZONE_NAMES[game.zone]) sawTarget = true;
      const c = game.case;
      if (c.state === 'held') {
        const p = screen.debug.players.find((q) => q.id === c.holder);
        assert.equal(hud('.ev-carrier b').textContent, `${p.number} ${p.symbol} ${p.name}`);
        assert.ok(p.card.el.classList.contains('carry'));
        assert.match(p.card.status.textContent, /ÇANTA SENDE/);
        sawCarrier = true;
        if (c.hold > 0) {
          assert.equal(hud('.ev-hold').hidden, false, 'the delivery bar shows while delivering');
          sawHold = true;
        }
      }
    }
  }
  assert.ok(hud('.l3-end').classList.contains('on'), 'the end card shows');
  assert.equal(hud('.ev-clock').textContent, '00:00');
  assert.ok(sawTarget && sawCarrier && sawHold, `HUD: hedef ${sawTarget}, taşıyan ${sawCarrier}, teslim ${sawHold}`);
  assert.equal(draws > 3000, true, `${draws} frames drawn`);
  // Reports: one go, one end, every delivery once, all for this match.
  const kinds = sent.map((m) => m.a);
  assert.equal(kinds.filter((a) => a === 'go').length, 1);
  assert.equal(kinds.filter((a) => a === 'end').length, 1);
  assert.ok(sent.every((m) => m.t === 'live' && m.match === 1));
  const delivered = game.bodies.reduce((n, b) => n + b.deliveries, 0);
  assert.equal(kinds.filter((a) => a === 'deliver').length, delivered);
  assert.ok(delivered > 0, `the bots delivered something: ${JSON.stringify(kinds.reduce((o, k) => ((o[k] = (o[k] || 0) + 1), o), {}))} t=${game.time} ${JSON.stringify(game.bodies.map((b) => [b.points, b.deliveries]))}`);
  // Points on the cards: the server's earlier points plus this match's.
  const p2 = screen.debug.players.find((p) => p.id === 'p2');
  assert.equal(p2.card.pts.textContent, `${3 + game.body('p2').points} puan`);
  // A phone that stops sending: its player lets go and its card says so.
  const quiet = now;
  for (let f = 0; f < 200; f++) {
    now += 1000 / 60;
    loop(now);
  }
  assert.ok(now - quiet > 2500);
  assert.match(screen.debug.players[0].card.status.textContent, /oldu|telefon bağlı değil/);
  // A new match number (the lead TV changed) starts a fresh match on this screen.
  screen.update({ ...S, game: { ...S.game, match: 2 } });
  assert.notEqual(screen.debug.game, game);
  assert.equal(screen.debug.game.phase, 'ready');
  screen.destroy();
  assert.ok(el.removed);
  delete globalThis.window;
  Object.defineProperty(globalThis, 'performance', { value: realPerformance, writable: true, configurable: true });
});
