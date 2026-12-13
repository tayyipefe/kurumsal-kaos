// Evrak Kapışması, test page (/evrak-testi): the real TV screen (tv-evrak.js, with its scene
// and HUD) on a made-up room, played by bots, so the game can be looked at on a PC without
// phones. Player 1 can be taken over with the keyboard. The bots' moves go in through the
// same feed() a decoded phone frame uses. Reports the TV would send to the server are only
// counted here. The FPS and draw-call figures are measured in this browser, live.
import './tv-evrak.js';
import { EvrakBot, STRATEGIES } from './logic/evrak-bot.js';
import { readQuality, saveQuality } from './3d/quality.js';

const $ = (id) => document.getElementById(id);
const CHARS = ['stajyer', 'muhasebe', 'itci', 'satisci'];
const NAMES = ['Efe', 'Ayşe', 'Mert', 'Zeynep'];
const SYMBOLS = ['●', '■', '▲', '◆'];
const THINGS = { stajyer: 'Kupa', muhasebe: 'Hesap makinesi', itci: 'Monitör', satisci: 'Telefon' };
const params = new URLSearchParams(location.search);

let count = Math.min(4, Math.max(2, Number(params.get('kisi')) || 4));
let match = 0;
let screen = null;
let bots = [];
let playMe = params.has('ben');
let meCount = 0;
let reports = 0;
const keys = new Set();

function fakeState() {
  const seed = Number(params.get('tohum')) || Math.floor(Math.random() * 1e6);
  const players = CHARS.slice(0, count).map((c, i) => ({ id: `p${i + 1}`, name: NAMES[i], charId: c, slot: i }));
  return {
    chars: CHARS.map((id) => ({ id, color: window.KK.COLOR[id] })),
    players,
    game: {
      key: 'evrak',
      sub: 'ready',
      match: ++match,
      seed,
      roster: players.map((p, i) => ({ id: p.id, number: i + 1, symbol: SYMBOLS[i], shape: p.charId, thing: THINGS[p.charId] })),
      scores: {},
    },
  };
}

function start() {
  if (screen) screen.destroy();
  reports = 0;
  const S = fakeState();
  screen = window.KK3D.evrak($('host'), S, { send: () => reports++ });
  const game = screen.debug.game;
  bots = game.bodies.map((b, i) => new EvrakBot(game, b.id, { seed: S.game.seed + i * 31, skill: 0.5 + i * 0.12, strategy: STRATEGIES[i % STRATEGIES.length] }));
  for (const btn of document.querySelectorAll('[data-n]')) btn.setAttribute('aria-pressed', String(Number(btn.dataset.n) === count));
}

// ---------------- input ----------------

function myInput() {
  const x = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
  const y = (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0);
  const m = Math.hypot(x, y) || 1;
  return { x: x / m, y: y / m, hitCount: meCount };
}

addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'r') start();
  if (k === 'h') $('dev').classList.toggle('hide');
  if (!playMe) return;
  if (k === ' ') {
    e.preventDefault();
    if (!e.repeat) meCount = (meCount + 1) & 255;
  }
  keys.add(k);
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

$('restart').onclick = start;
for (const btn of document.querySelectorAll('[data-n]')) {
  btn.onclick = () => {
    count = Number(btn.dataset.n);
    start();
  };
}
$('me').onclick = () => {
  playMe = !playMe;
  $('me').setAttribute('aria-pressed', String(playMe));
  $('keys').hidden = !playMe;
};
$('me').setAttribute('aria-pressed', String(playMe));
$('keys').hidden = !playMe;
$('hide').onclick = () => $('dev').classList.add('hide');

let quality = readQuality();
const showQuality = () => ($('quality').textContent = `Kalite: ${quality === 'dusuk' ? 'Düşük' : 'Yüksek'}`);
$('quality').onclick = () => {
  quality = quality === 'dusuk' ? 'yuksek' : 'dusuk';
  saveQuality(quality);
  showQuality();
  dispatchEvent(new Event('kk-quality'));
};
showQuality();

// ---------------- bots and the live figures ----------------

let last = performance.now();
let frames = 0;
let since = last;
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (screen) {
    bots.forEach((b, i) => screen.feed(b.id, i === 0 && playMe ? myInput() : b.update(dt)));
    frames++;
    if (now - since >= 1000) {
      const d = screen.debug.draw || {};
      $('olcum').textContent = `${Math.round((frames * 1000) / (now - since))} FPS · ${d.calls ?? '?'} çizim · ${Math.round((d.triangles || 0) / 1000)}k üçgen · ${reports} rapor`;
      frames = 0;
      since = now;
    }
  }
  requestAnimationFrame(tick);
}

start();
requestAnimationFrame(tick);
