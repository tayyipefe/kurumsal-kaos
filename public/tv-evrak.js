// TV screen for the live Evrak Kapışması (3D). tv.js builds it when the round starts and
// passes it the room state, the phones' live input frames and the server's live messages.
// The match itself runs here: the rules (public/logic/evrak-kapismasi.js) step at a fixed
// rate from the latest frame of each phone, the scene draws them, and what happens (start,
// pick-ups, drops, deliveries, the end) goes back to the server, which keeps the score.
// The reports are made by toReports(), the same function the tests check.
import * as THREE from './vendor/three/three.module.js';
import { EvrakGame, ZONE_NAMES, ACTION_NAME, toReports } from './logic/evrak-kapismasi.js';
import { EvrakScene } from './3d/evrak-scene.js';
import { readQuality, applyQuality } from './3d/quality.js';

const P = window.BrawlProtocol;
const STALE_MS = 300; // no frame for this long: the stick is let go (phone locked, Wi-Fi gap)
const LOST_MS = 2500; // no frame for this long: the card shows that the phone is not sending
const SYMBOLS = ['●', '■', '▲', '◆']; // seat number, symbol and color go together

function badge(number, color) {
  const t = document.createElement('template');
  t.innerHTML = window.KK.seatBadge(number, color);
  return t.content.firstElementChild;
}

const clock = (s) => {
  const n = Math.max(0, Math.ceil(s));
  return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
};

/**
 * @param {HTMLElement} root  where the screen goes (tv.js's stage)
 * @param {object} S          the room state from the server
 * @param {{ send: (msg: object) => void, makeRenderer?: () => object }} api  makeRenderer
 *   is for the Node test, which has no WebGL; the TV never passes it.
 */
function createEvrakScreen(root, S, api) {
  const el = document.createElement('div');
  el.className = 'live3d-screen evrak-screen';
  el.innerHTML = `
    <div class="l3-stage"></div>
    <section class="ev-top card">
      <div class="ev-name tape">Evrak Kapışması</div>
      <div class="ev-clock" aria-label="Kalan süre">01:00</div>
    </section>
    <section class="ev-goal card">
      <div class="ev-target">HEDEF → <b></b></div>
      <div class="ev-next"></div>
      <div class="ev-carrier">TAŞIYAN: <b>—</b></div>
      <div class="ev-hold" hidden>
        <div class="ev-hold-text">TESLİM <b>0.0</b>/1.0 sn · HAMLE İLE KESİLEBİLİR</div>
        <div class="ev-hold-bar"><i></i></div>
      </div>
    </section>
    <div class="l3-call"><span class="tape"></span></div>
    <div class="l3-hint card">Telefonda: <b>sol yarıda kaydır</b> yürü, <b>sağ yarıya dokun</b> ${ACTION_NAME.toLowerCase()}. Gizli sözleşmeyi aktif arşive götür, 1 sn bekle.</div>
    <div class="l3-players"></div>
    <section class="l3-end card" aria-live="polite"><h2 class="tape">Kazanan</h2><div class="who"></div><ol></ol></section>
    <div class="l3-error card" hidden></div>`;
  root.appendChild(el);
  const $ = (sel) => el.querySelector(sel);

  let renderer;
  try {
    renderer = api.makeRenderer ? api.makeRenderer() : new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    const box = $('.l3-error');
    box.hidden = false;
    box.textContent = '3B ekran açılamadı: bu tarayıcıda WebGL kapalı. Chrome ile açıp donanım hızlandırmayı aç.';
    return { update() {}, input() {}, live() {}, destroy: () => el.remove() };
  }
  let quality = readQuality(); // the "Kalite" button (tv.js) changes it
  applyQuality(renderer, null, quality);
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  $('.l3-stage').appendChild(renderer.domElement);

  let state = S;
  let match = 0;
  let game = null;
  let view = null;
  let players = []; // { id, slot, number, symbol, name, shape, color, card }
  let base = new Map(); // id -> points the server already has from earlier matches
  let lastCall = '';
  let reportedEnd = false;
  let hud = {}; // last texts written, so the DOM is only touched on change
  const inputs = new Map(); // player id -> { x, y, hitCount, at }
  const bySlot = new Map(); // seat -> player id

  // ---------------- one match ----------------

  function seatPlayers(s) {
    const color = (charId) => ((s.chars || []).find((c) => c.id === charId) || {}).color || '#888';
    return s.game.roster
      .map((r) => {
        const p = s.players.find((q) => q.id === r.id) || { id: r.id, name: '?', charId: null, slot: r.number - 1 };
        return {
          id: r.id,
          slot: p.slot,
          number: r.number,
          symbol: r.symbol || SYMBOLS[(r.number - 1) % 4],
          name: p.name,
          color: color(p.charId),
          shape: r.shape,
          role: r.shape,
          thing: r.thing,
        };
      })
      .sort((a, b) => a.number - b.number);
  }

  function startMatch(s) {
    match = s.game.match;
    reportedEnd = false;
    lastCall = '';
    hud = {};
    players = seatPlayers(s);
    const scores = s.game.scores || {};
    base = new Map(players.map((p) => [p.id, (scores[p.id] && scores[p.id].points) || 0]));
    bySlot.clear();
    for (const p of players) bySlot.set(p.slot, p.id);
    game = new EvrakGame({ players: players.map((p) => p.id), seed: (s.game.seed + match * 7919) >>> 0 });
    if (view) view.dispose();
    view = new EvrakScene({ game, players, quality });
    resize();
    buildCards();
    $('.l3-end').classList.remove('on');
    $('.l3-hint').classList.remove('gone');
    $('.ev-hold').hidden = true;
  }

  // ---------------- HUD ----------------

  function buildCards() {
    const box = $('.l3-players');
    box.replaceChildren();
    for (const p of players) {
      const c = document.createElement('div');
      c.className = 'pc card';
      c.style.setProperty('--c', p.color);
      const b = document.createElement('b');
      b.textContent = `${p.symbol} ${p.name}`;
      const pts = document.createElement('em');
      pts.className = 'ev-pts';
      const s = document.createElement('span');
      c.append(badge(p.number, p.color), b, pts, s);
      box.appendChild(c);
      p.card = { el: c, status: s, pts, last: '', lastPts: '' };
    }
  }

  const who = (id) => players.find((q) => q.id === id);
  const label = (id) => {
    const p = who(id);
    return p ? `${p.number} ${p.symbol} ${p.name}` : '?';
  };
  const points = (id) => (base.get(id) || 0) + ((game.body(id) || {}).points || 0);

  function call(text, warn = false) {
    const t = $('.l3-call .tape');
    t.textContent = text;
    t.className = `tape${warn ? ' warn' : ''}`;
    void t.offsetWidth; // restart the animation
    t.classList.add('on');
  }

  function showEnd(ranking) {
    const first = ranking[0] || [];
    $('.l3-end .who').textContent = first.map(label).join(' ve ') + (first.length > 1 ? ' (berabere)' : '');
    let place = 1;
    $('.l3-end ol').replaceChildren(
      ...ranking.map((ids) => {
        const li = document.createElement('li');
        li.value = place;
        li.textContent = ids.map((id) => `${label(id)}: ${points(id)} puan`).join(', ');
        place += ids.length;
        return li;
      })
    );
    $('.l3-end').classList.add('on');
  }

  function text(sel, value) {
    if (hud[sel] === value) return;
    hud[sel] = value;
    $(sel).textContent = value;
  }

  function updateHud(now) {
    if (game.phase === 'ready') {
      const n = Math.ceil(game.rules.readyTime - game.time);
      if (n > 0 && String(n) !== lastCall) {
        lastCall = String(n);
        call(lastCall);
      }
    }
    if (game.phase === 'fight' && game.fightTime > 8) $('.l3-hint').classList.add('gone');

    text('.ev-clock', clock(game.phase === 'ready' ? game.rules.duration : game.phase === 'end' ? 0 : game.timeLeft));
    $('.ev-clock').classList.toggle('low', game.phase === 'fight' && game.timeLeft <= 10);
    text('.ev-target b', game.zone >= 0 ? ZONE_NAMES[game.zone] : '—');
    text('.ev-next', game.nextZone >= 0 ? `Sırada: ${ZONE_NAMES[game.nextZone]}` : '');
    const c = game.case;
    const carrier = c.state === 'held' ? who(c.holder) : null;
    text('.ev-carrier b', carrier ? `${carrier.number} ${carrier.symbol} ${carrier.name}` : c.state === 'idle' ? 'yerde, kap!' : '—');
    const goal = $('.ev-goal');
    goal.classList.toggle('critical', c.state !== 'none' && c.critical);
    goal.style.setProperty('--c', carrier ? carrier.color : 'transparent');

    const holding = c.state === 'held' && c.hold > 0 && game.phase === 'fight';
    const hold = $('.ev-hold');
    if (hold.hidden === holding) hold.hidden = !holding;
    if (holding) {
      const k = Math.min(1, c.hold / game.rules.holdTime);
      text('.ev-hold-text b', (Math.floor(c.hold * 10) / 10).toFixed(1));
      $('.ev-hold-bar i').style.width = `${(k * 100).toFixed(1)}%`;
    }

    const places = new Map();
    if (game.ranking) {
      let place = 1;
      for (const ids of game.ranking) {
        ids.forEach((id) => places.set(id, place));
        place += ids.length;
      }
    }
    for (const p of players) {
      const b = game.body(p.id);
      const inp = inputs.get(p.id);
      let status = p.thing;
      if (c.state === 'held' && c.holder === p.id) status = c.critical ? 'KRİTİK ÇANTA SENDE' : 'ÇANTA SENDE';
      else if (b && b.stunT > 0) status = 'sersemledi';
      if (places.has(p.id)) status = `${places.get(p.id)}. oldu`;
      if (!places.has(p.id) && (!inp || now - inp.at > LOST_MS)) status = 'telefon bağlı değil';
      if (status !== p.card.last) {
        p.card.status.textContent = status;
        p.card.last = status;
      }
      const pts = `${points(p.id)} puan`;
      if (pts !== p.card.lastPts) {
        p.card.pts.textContent = pts;
        p.card.lastPts = pts;
      }
      p.card.el.classList.toggle('carry', c.state === 'held' && c.holder === p.id);
      p.card.el.classList.toggle('win', places.get(p.id) === 1);
      p.card.el.classList.toggle('lost', !places.has(p.id) && (!inp || now - inp.at > LOST_MS));
    }
  }

  // ---------------- reports to the server ----------------

  function onEvents(events) {
    for (const e of events) {
      if (e.type === 'go') call('BAŞLA!');
      else if (e.type === 'zoneSoon') call(`Arşiv değişiyor: ${ZONE_NAMES[e.zone]}`, true);
      else if (e.type === 'zone' && game.fightTime > 1) call(`Hedef: ${ZONE_NAMES[e.zone]}`, true);
      else if (e.type === 'criticalSoon') call('KRİTİK ÇANTA GELİYOR! +5', true);
      else if (e.type === 'spawn' && e.critical) call('KRİTİK ÇANTA SAHADA', true);
      else if (e.type === 'deliver') call(`${label(e.id)} +${e.points}`, true);
      else if (e.type === 'end' && !reportedEnd) showEnd(e.ranking);
    }
    for (const msg of toReports(events, match)) {
      if (msg.a === 'end') {
        if (reportedEnd) continue;
        reportedEnd = true;
      }
      api.send(msg);
    }
  }

  // ---------------- loop ----------------

  function resize() {
    const w = el.clientWidth || innerWidth;
    const h = el.clientHeight || innerHeight;
    renderer.setSize(w, h);
    if (view) view.resize(w, h, renderer.getPixelRatio());
  }
  addEventListener('resize', resize);
  function onQuality() {
    quality = readQuality(''); // the button wins over ?kalite=
    applyQuality(renderer, view, quality);
    resize();
  }
  addEventListener('kk-quality', onQuality);

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    for (const b of game.bodies) {
      const inp = inputs.get(b.id);
      if (!inp) game.setInput(b.id, { x: 0, y: 0 });
      else if (now - inp.at > STALE_MS) game.setInput(b.id, { x: 0, y: 0, hitCount: inp.hitCount });
      else game.setInput(b.id, inp);
    }
    game.advance(dt);
    const events = game.drainEvents();
    view.handle(events);
    onEvents(events);
    view.update(dt);
    renderer.render(view.scene, view.camera);
    updateHud(now);
  }

  startMatch(S);
  renderer.setAnimationLoop(frame);

  function feed(id, inp) {
    inputs.set(id, { x: inp.x || 0, y: inp.y || 0, hitCount: inp.hitCount, at: performance.now() });
  }

  return {
    update(s) {
      state = s;
      if (s.game && s.game.key === 'evrak' && s.game.match !== match) startMatch(s);
    },
    /** One relayed live input frame: [0x81, seat, ...20 bytes]. */
    input(bytes) {
      const f = P && P.decodeHostFrame(bytes);
      if (!f) return;
      const id = bySlot.get(f.slot);
      if (id === undefined) return;
      feed(id, f);
    },
    /** Live messages from the server: none for this game yet. */
    live() {},
    destroy() {
      renderer.setAnimationLoop(null);
      removeEventListener('resize', resize);
      removeEventListener('kk-quality', onQuality);
      if (view) view.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      el.remove();
    },
    /** For the bot playground (/evrak-testi): the same path a phone frame takes after decoding. */
    feed,
    /** For checks from the browser console. */
    get debug() {
      return { game, view, renderer, players, state, draw: drawInfo() };
    },
  };

  function drawInfo() {
    return renderer.info ? { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles } : null;
  }
}

window.KK3D = { ...(window.KK3D || {}), evrak: createEvrakScreen };
window.dispatchEvent(new Event('kk3d-ready'));
