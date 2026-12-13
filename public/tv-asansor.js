// TV screen for the live Asansör Kavgası (3D). tv.js builds it when the round starts and
// passes it the room state, the phones' live input frames and the server's live messages.
// The match itself runs here: the rules (public/logic/asansor.js) step at a fixed rate from
// the latest frame of each phone, the scene draws them, and what happens (start, falls,
// hits, the end) goes back to the server, which keeps the score.
import * as THREE from './vendor/three/three.module.js';
import { AsansorGame, RULES, TILE } from './logic/asansor.js';
import { AsansorScene } from './3d/asansor-scene.js';
import { readQuality, applyQuality } from './3d/quality.js';
import { SHAPE_GLYPHS } from './3d/marker.js';

const P = window.BrawlProtocol;
const STALE_MS = 300; // no frame for this long: the stick is let go (phone locked, Wi-Fi gap)
const LOST_MS = 2500; // no frame for this long: the card shows that the phone is not sending

function badge(number, color) {
  const t = document.createElement('template');
  t.innerHTML = window.KK.seatBadge(number, color);
  return t.content.firstElementChild;
}

/**
 * @param {HTMLElement} root  where the screen goes (tv.js's stage)
 * @param {object} S          the room state from the server
 * @param {{ send: (msg: object) => void }} api
 */
function createAsansorScreen(root, S, api) {
  const el = document.createElement('div');
  el.className = 'live3d-screen';
  el.innerHTML = `
    <div class="l3-stage"></div>
    <section class="l3-title card"><h1 class="tape">Asansör Kavgası</h1><p>Zemin kenarlardan çöküyor. Rakiplerini omuzla aşağı it, sen düşme.</p></section>
    <div class="l3-call"><span class="tape"></span></div>
    <div class="l3-hint card">Telefonda: <b>sol yarıda kaydır</b> yürü, <b>sağ yarıya dokun</b> omuz at</div>
    <div class="l3-players"></div>
    <section class="l3-end card" aria-live="polite"><h2 class="tape">Kazanan</h2><div class="who"></div><ol></ol></section>
    <div class="l3-error card" hidden></div>`;
  root.appendChild(el);
  const $ = (sel) => el.querySelector(sel);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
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
  let players = []; // { id, slot, number, name, shape, color, card }
  let lastCall = '';
  let reportedEnd = false;
  const inputs = new Map(); // player id -> { x, y, hitCount, at }
  const bySlot = new Map(); // seat -> player id

  // ---------------- one match ----------------

  function seatPlayers(s) {
    const color = (charId) => ((s.chars || []).find((c) => c.id === charId) || {}).color || '#888';
    const seated = s.game.roster
      .map((r) => {
        const p = s.players.find((q) => q.id === r.id) || { id: r.id, name: '?', charId: null, slot: r.number - 1 };
        return { id: r.id, slot: p.slot, number: r.number, name: p.name, color: color(p.charId), shape: r.shape, role: r.shape, thing: r.thing };
      })
      .sort((a, b) => a.number - b.number);
    return seated;
  }

  function startMatch(s) {
    match = s.game.match;
    reportedEnd = false;
    lastCall = '';
    players = seatPlayers(s);
    bySlot.clear();
    for (const p of players) bySlot.set(p.slot, p.id);
    // A second match (the lead TV changed) goes on among those still standing.
    const ids = players.filter((p) => !s.game.out.includes(p.id)).map((p) => p.id);
    game = new AsansorGame({ players: ids, seed: (s.game.seed + match * 7919) >>> 0 });
    if (view) view.dispose();
    view = new AsansorScene({ game, players: players.filter((p) => ids.includes(p.id)), quality });
    resize();
    buildCards();
    $('.l3-end').classList.remove('on');
    $('.l3-hint').classList.remove('gone');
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
      b.textContent = p.name;
      const s = document.createElement('span');
      c.append(badge(p.number, p.color), b, s);
      box.appendChild(c);
      p.card = { el: c, status: s, last: '' };
    }
  }

  const label = (id) => {
    const p = players.find((q) => q.id === id);
    return p ? `${p.number} ${SHAPE_GLYPHS[(p.number - 1) % 4]} ${p.name}` : '?';
  };

  function call(text, warn = false) {
    const t = $('.l3-call .tape');
    t.textContent = text;
    t.className = `tape${warn ? ' warn' : ''}`;
    void t.offsetWidth; // restart the animation
    t.classList.add('on');
  }

  function showEnd(ranking) {
    const first = ranking[0] || [];
    $('.l3-end .who').textContent = first.length ? first.map(label).join(' ve ') + (first.length > 1 ? ' (berabere)' : '') : 'Kimse kalmadı!';
    let place = 1;
    $('.l3-end ol').replaceChildren(
      ...ranking.map((ids) => {
        const li = document.createElement('li');
        li.value = place;
        li.textContent = ids.map(label).join(', ');
        place += ids.length;
        return li;
      })
    );
    $('.l3-end').classList.add('on');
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
      const standing = b ? b.state === 'stand' : false;
      const pushes = game.stats.pushOuts[p.id] || 0;
      const inp = inputs.get(p.id);
      let text = `${p.thing}, ${standing ? 'ayakta' : 'düştü'}`;
      if (places.has(p.id)) text = `${p.thing}, ${places.get(p.id)}. oldu`;
      if (pushes) text += `, ${pushes} kişiyi düşürdü`;
      if (standing && (!inp || now - inp.at > LOST_MS)) text = `${p.thing}, telefon bağlı değil`;
      if (text !== p.card.last) {
        p.card.status.textContent = text;
        p.card.last = text;
      }
      p.card.el.classList.toggle('out', !standing);
      p.card.el.classList.toggle('win', places.get(p.id) === 1);
    }
  }

  // ---------------- reports to the server ----------------

  function onEvents(events) {
    for (const e of events) {
      if (e.type === 'go') {
        call('BAŞLA!');
        api.send({ t: 'live', a: 'go', match });
      } else if (e.type === 'warn') {
        const t = game.tiles[e.tiles[0]];
        if (t.ring === 0) call('Dış halka çöküyor!', true);
        else if (t.ring < RULES.rings.length) call('İç halka çöküyor!', true);
        else if (!game.tiles.some((x) => x.ring >= RULES.rings.length && x.state !== TILE.SOLID && x.i !== t.i)) call('Son karolar!', true);
      } else if (e.type === 'hit') {
        api.send({ t: 'live', a: 'hit', match, id: e.id });
      } else if (e.type === 'fall') {
        api.send({ t: 'live', a: 'fall', match, id: e.id, by: e.by, step: game.steps });
      } else if (e.type === 'end' && !reportedEnd) {
        reportedEnd = true;
        showEnd(e.ranking);
        api.send({ t: 'live', a: 'end', match, ranking: e.ranking });
      }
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

  return {
    update(s) {
      state = s;
      if (s.game && s.game.key === 'asansor' && s.game.match !== match) startMatch(s);
    },
    /** One relayed live input frame: [0x81, seat, ...20 bytes]. */
    input(bytes) {
      const f = P && P.decodeHostFrame(bytes);
      if (!f) return;
      const id = bySlot.get(f.slot);
      if (id === undefined) return;
      inputs.set(id, { x: f.x, y: f.y, hitCount: f.hitCount, at: performance.now() });
    },
    /** Live messages from the server (coffee spilled under a player). */
    live(m) {
      if (m.match !== match || !game) return;
      if (m.a === 'splash') game.slip(m.id);
    },
    destroy() {
      renderer.setAnimationLoop(null);
      removeEventListener('resize', resize);
      removeEventListener('kk-quality', onQuality);
      if (view) view.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      el.remove();
    },
    /** For checks from the browser console. */
    get debug() {
      return { game, view, renderer, players, state };
    },
  };
}

window.KK3D = { ...(window.KK3D || {}), asansor: createAsansorScreen };
window.dispatchEvent(new Event('kk3d-ready'));
