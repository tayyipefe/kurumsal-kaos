// Asansör Kavgası 3D, test page (/asansor-testi): the real rules (public/logic) drawn by the
// TV scene (public/3d/asansor-scene.js), played by four bots. Player 1 can be taken over
// with the keyboard. Phones are wired in Step 2d; sounds come in Step 2e.
import * as THREE from './vendor/three/three.module.js';
import { AsansorGame, RULES, STEP, TILE } from './logic/asansor.js';
import { Bot } from './logic/bot.js';
import { AsansorScene } from './3d/asansor-scene.js';
import { QUALITY, readQuality, saveQuality, applyQuality } from './3d/quality.js';
import { ROLES, DESIGNS } from './3d/characters.js';
import { SHAPE_GLYPHS } from './3d/marker.js';

const $ = (id) => document.getElementById(id);
const INK = '#18213a';
const PLAYERS = ROLES.slice(0, 4).map((role, i) => ({
  id: i + 1,
  number: i + 1,
  role: role.id,
  color: role.color,
  name: DESIGNS.esya.names[role.id],
  roleName: role.name,
}));
const label = (id) => `${id} ${SHAPE_GLYPHS[id - 1]}`;
const fullName = (id) => `${label(id)} ${PLAYERS[id - 1].name}`;

const renderer = new THREE.WebGLRenderer({ antialias: true });
let quality = readQuality(); // ?kalite=dusuk, or the "Kalite" button below
applyQuality(renderer, null, quality);
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('stage').appendChild(renderer.domElement);

let game;
let view;
let bots;
let seed;
let slow = false;
let paused = false;
let playMe = new URLSearchParams(location.search).has('ben');
let meCount = 0;
let lastCall = '';

// ---------------- HUD ----------------

const SVG = 'http://www.w3.org/2000/svg';
function badge(p) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('class', 'badge');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(SVG, ['circle', 'rect', 'polygon', 'polygon'][p.number - 1]);
  if (p.number === 1) Object.entries({ cx: 24, cy: 24, r: 19 }).forEach(([k, v]) => shape.setAttribute(k, v));
  else if (p.number === 2) Object.entries({ x: 6, y: 6, width: 36, height: 36, rx: 6 }).forEach(([k, v]) => shape.setAttribute(k, v));
  else shape.setAttribute('points', p.number === 3 ? '24,4 45,41 3,41' : '24,3 45,24 24,45 3,24');
  shape.setAttribute('fill', p.color);
  shape.setAttribute('stroke', INK);
  shape.setAttribute('stroke-width', '4');
  shape.setAttribute('stroke-linejoin', 'round');
  const text = document.createElementNS(SVG, 'text');
  Object.entries({ x: 24, y: p.number === 3 ? 34 : 31, 'text-anchor': 'middle', 'font-size': 20, 'font-weight': 900, fill: '#fff', stroke: INK, 'stroke-width': 4, 'paint-order': 'stroke', 'font-family': 'Bahnschrift, Arial Black, sans-serif' }).forEach(([k, v]) => text.setAttribute(k, v));
  text.textContent = String(p.number);
  svg.append(shape, text);
  return svg;
}

const cards = PLAYERS.map((p) => {
  const el = document.createElement('div');
  el.className = 'pc card';
  el.style.setProperty('--c', p.color);
  const b = document.createElement('b');
  b.textContent = p.name;
  const s = document.createElement('span');
  el.append(badge(p), b, s);
  $('players').appendChild(el);
  return { el, status: s, last: '' };
});

function call(text, warn = false) {
  const el = $('callText');
  el.textContent = text;
  el.className = `tape${warn ? ' warn' : ''}`;
  void el.offsetWidth; // restart the animation
  el.classList.add('on');
}

function toast(text) {
  const el = document.createElement('div');
  el.className = 'toast card';
  el.textContent = text;
  $('toasts').prepend(el);
  setTimeout(() => el.remove(), 2700);
  while ($('toasts').children.length > 4) $('toasts').lastChild.remove();
}

function ringName(i) {
  const t = game.tiles[i];
  if (t.ring === 0) return 'Dış halka çöküyor!';
  if (t.ring < RULES.rings.length) return 'İç halka çöküyor!';
  return null;
}

function onEvents(events) {
  for (const e of events) {
    if (e.type === 'go') call('BAŞLA!');
    else if (e.type === 'warn') {
      const text = ringName(e.tiles[0]);
      if (text) call(text, true);
      else if (!game.tiles.some((t) => t.ring >= RULES.rings.length && t.state !== TILE.SOLID && t.i !== e.tiles[0])) call('Son karolar!', true);
    } else if (e.type === 'fall') toast(e.by ? `${fullName(e.id)} düştü. İten: ${label(e.by)}` : `${fullName(e.id)} düştü`);
    else if (e.type === 'end') showEnd(e.ranking);
  }
}

function showEnd(ranking) {
  const first = ranking[0];
  $('winner').textContent = first.map(fullName).join(' ve ') + (first.length > 1 ? ' (berabere)' : '');
  let place = 1;
  $('ranking').replaceChildren(
    ...ranking.map((ids) => {
      const li = document.createElement('li');
      li.value = place;
      li.textContent = ids.map(fullName).join(', ');
      place += ids.length;
      return li;
    })
  );
  $('end').classList.add('on');
}

function updateHud() {
  // Countdown numbers.
  if (game.phase === 'ready') {
    const n = String(Math.ceil(game.rules.readyTime - game.time));
    if (n !== lastCall && Number(n) > 0) {
      lastCall = n;
      call(n);
    }
  }
  // Player cards.
  const places = new Map();
  if (game.ranking) {
    let place = 1;
    for (const ids of game.ranking) {
      ids.forEach((id) => places.set(id, place));
      place += ids.length;
    }
  }
  game.bodies.forEach((b, i) => {
    const c = cards[i];
    const pushes = game.stats.pushOuts[b.id] || 0;
    const standing = b.state === 'stand';
    let text = standing ? 'Ayakta' : 'Düştü';
    if (places.has(b.id)) text = `${places.get(b.id)}. oldu`;
    if (pushes) text += `, ${pushes} kişiyi düşürdü`;
    if (text !== c.last) {
      c.status.textContent = text;
      c.last = text;
    }
    c.el.classList.toggle('out', !standing);
    c.el.classList.toggle('win', places.get(b.id) === 1);
  });
  $('floorNo').textContent = `Kat ${view.currentFloor()}`;
  // "SEN" over the keyboard player.
  const you = $('you');
  const me = game.body(1);
  if (playMe && me.state === 'stand') {
    const s = view.toScreen(me.x, view.actors[0].ch.height + 0.55, me.z, innerWidth, innerHeight);
    you.style.display = 'block';
    you.style.transform = `translate(${s.x.toFixed(0)}px, ${s.y.toFixed(0)}px) translate(-50%, -100%)`;
  } else you.style.display = 'none';
}

// ---------------- game ----------------

function restart(newSeed = (Math.random() * 1e9) >>> 0) {
  seed = newSeed >>> 0;
  game = new AsansorGame({ players: PLAYERS.map((p) => p.id), seed });
  bots = PLAYERS.map((p, i) => new Bot(game, p.id, { seed: seed + i, skill: 0.55 + i * 0.1 }));
  if (view) view.dispose();
  view = new AsansorScene({ game, players: PLAYERS, quality });
  view.resize(innerWidth, innerHeight, renderer.getPixelRatio());
  lastCall = '';
  meCount = 0;
  $('end').classList.remove('on');
  $('toasts').replaceChildren();
}

const held = new Set();
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === ' ' && !e.repeat) meCount = (meCount + 1) & 255;
  if (k === 'r' && !e.repeat) restart();
  held.add(k);
});
addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
addEventListener('blur', () => held.clear());
function keyStick() {
  const on = (...ks) => ks.some((k) => held.has(k));
  const x = (on('d', 'arrowright') ? 1 : 0) - (on('a', 'arrowleft') ? 1 : 0);
  const y = (on('w', 'arrowup') ? 1 : 0) - (on('s', 'arrowdown') ? 1 : 0);
  return { x, y, hitCount: meCount };
}

function toggle(id, v) {
  const b = $(id);
  const on = v ?? b.getAttribute('aria-pressed') !== 'true';
  b.setAttribute('aria-pressed', String(on));
  return on;
}
$('restart').addEventListener('click', () => restart());
$('me').addEventListener('click', () => {
  playMe = toggle('me');
  $('keys').hidden = !playMe;
});
$('slow').addEventListener('click', () => (slow = toggle('slow')));
$('pause').addEventListener('click', () => (paused = toggle('pause')));
function showQuality() {
  $('quality').textContent = `Kalite: ${QUALITY[quality].name}`;
}
$('quality').addEventListener('click', () => {
  quality = quality === 'dusuk' ? 'yuksek' : 'dusuk';
  saveQuality(quality);
  applyQuality(renderer, view, quality);
  resize();
  showQuality();
});
showQuality();
toggle('me', playMe);
$('keys').hidden = !playMe;

function tick(dt) {
  for (const bot of bots) game.setInput(bot.id, playMe && bot.id === 1 ? keyStick() : bot.update(dt));
  game.advance(dt);
  const events = game.drainEvents();
  view.handle(events);
  onEvents(events);
  view.update(dt);
}

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  view.resize(innerWidth, innerHeight, renderer.getPixelRatio());
}
addEventListener('resize', resize);

let last = performance.now();
let frames = 0;
let fpsT = 0;
let fps = 0;
function frame(now) {
  const real = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused) tick(real * (slow ? 0.25 : 1));
  renderer.render(view.scene, view.camera);
  updateHud();
  frames++;
  fpsT += real;
  if (fpsT >= 0.5) {
    fps = Math.round(frames / fpsT);
    // Draw calls of the last frame (main pass + shadow pass), to compare the two qualities.
    $('fps').textContent = `${fps} FPS · ${renderer.info.render.calls} çizim`;
    frames = 0;
    fpsT = 0;
  }
}

const q = new URLSearchParams(location.search);
restart(q.has('tohum') ? Number(q.get('tohum')) : undefined);
resize();
renderer.setAnimationLoop(frame);

// For checks from the browser console.
window.elevatorTest = {
  get game() {
    return game;
  },
  get view() {
    return view;
  },
  get fps() {
    return fps;
  },
  renderer,
  restart,
  /** Plays forward fast with the same fixed steps, inputs and events. */
  skip(seconds) {
    for (let i = 0; i < Math.round(seconds / STEP); i++) tick(STEP);
  },
  pause(on = true) {
    paused = toggle('pause', on);
  },
};
