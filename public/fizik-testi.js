// Physics test (developer page, /fizik-testi): the pure Asansör Kavgası logic drawn flat from
// above, with four bots. Player 1 can be taken over with the keyboard. Nothing here is game
// art; it only makes the rules visible for checking and screenshots.
import { AsansorGame, TILE, RULES, STEP } from './logic/asansor.js';
import { Bot } from './logic/bot.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const g2 = canvas.getContext('2d');
const INK = '#18213a';
// Same colors and number shapes as the 3D look test (public/3d/characters.js, marker.js).
const PLAYERS = [
  { id: 1, color: '#f2b705', glyph: '●' },
  { id: 2, color: '#2d7dd2', glyph: '■' },
  { id: 3, color: '#21a366', glyph: '▲' },
  { id: 4, color: '#e4572e', glyph: '◆' },
];
const label = (id) => `${id} ${PLAYERS[id - 1].glyph}`;

let game;
let bots;
let seed;
let meCount = 0;
let slow = false;
let paused = false;
let playMe = false;
const log = [];

function restart(newSeed = (Math.random() * 1e9) >>> 0) {
  seed = newSeed;
  game = new AsansorGame({ players: PLAYERS.map((p) => p.id), seed });
  bots = PLAYERS.map((p, i) => new Bot(game, p.id, { seed: seed + i, skill: 0.55 + i * 0.1 }));
  log.length = 0;
  meCount = 0;
  renderLog();
  $('result').classList.remove('on');
}

// ---------------- keyboard player ----------------

const held = new Set();
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === ' ' && !e.repeat) meCount = (meCount + 1) & 255;
  held.add(k);
});
addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
function keyStick() {
  const on = (...ks) => ks.some((k) => held.has(k));
  const x = (on('d', 'arrowright') ? 1 : 0) - (on('a', 'arrowleft') ? 1 : 0);
  const y = (on('w', 'arrowup') ? 1 : 0) - (on('s', 'arrowdown') ? 1 : 0);
  return { x, y, hitCount: meCount };
}

function toggle(id) {
  const b = $(id);
  const v = b.getAttribute('aria-pressed') !== 'true';
  b.setAttribute('aria-pressed', String(v));
  return v;
}
$('restart').addEventListener('click', () => restart());
$('me').addEventListener('click', () => (playMe = toggle('me')));
$('slow').addEventListener('click', () => (slow = toggle('slow')));
$('pause').addEventListener('click', () => (paused = toggle('pause')));

// ---------------- event log ----------------

function ringName(i) {
  const t = game.tiles[i];
  return t.ring === 0 ? 'Dış halka' : t.ring < RULES.rings.length ? 'İç halka' : 'Ortadan bir karo';
}
function describe(e) {
  switch (e.type) {
    case 'go':
      return 'Başla!';
    case 'hit':
      return `${label(e.id)} itildi, iten: ${label(e.by)}${e.braced ? ' (direndi)' : ''}`;
    case 'clash':
      return `${label(e.a)} ile ${label(e.b)} kafa kafaya`;
    case 'warn':
      return `${ringName(e.tiles[0])} sallanıyor`;
    case 'fall':
      return e.by ? `${label(e.id)} düştü, iten: ${label(e.by)}` : `${label(e.id)} düştü`;
    default:
      return null;
  }
}
function renderLog() {
  const ol = $('events');
  ol.replaceChildren(
    ...log.slice(-9).reverse().map(({ t, text }) => {
      const li = document.createElement('li');
      li.appendChild(document.createElement('time')).textContent = `${t.toFixed(1)} sn`;
      li.append(text);
      return li;
    })
  );
}
function showRanking(groups) {
  const ol = $('ranking');
  ol.replaceChildren(
    ...groups.map((ids) => {
      const li = document.createElement('li');
      li.textContent = ids.map(label).join(' ve ') + (ids.length > 1 ? ' (berabere)' : '');
      return li;
    })
  );
  $('result').classList.add('on');
}

// ---------------- drawing ----------------

let W = 0;
let H = 0;
function resize() {
  const pr = Math.min(devicePixelRatio, 2);
  W = innerWidth;
  H = innerHeight;
  canvas.width = W * pr;
  canvas.height = H * pr;
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  g2.setTransform(pr, 0, 0, pr, 0, 0);
}
addEventListener('resize', resize);
resize();

function shapePath(shape, x, y, s) {
  g2.beginPath();
  if (shape === 0) g2.arc(x, y, s, 0, Math.PI * 2);
  else if (shape === 1) g2.rect(x - s * 0.85, y - s * 0.85, s * 1.7, s * 1.7);
  else if (shape === 2) {
    g2.moveTo(x, y - s);
    g2.lineTo(x + s, y + s * 0.75);
    g2.lineTo(x - s, y + s * 0.75);
    g2.closePath();
  } else {
    g2.moveTo(x, y - s);
    g2.lineTo(x + s, y);
    g2.lineTo(x, y + s);
    g2.lineTo(x - s, y);
    g2.closePath();
  }
}

function draw(now) {
  g2.clearRect(0, 0, W, H);
  const side = Math.min(240, H * 0.22);
  const k = Math.min((W * 0.5) / game.width, ((H - side - 150) * 0.92) / game.depth);
  const ox = W / 2;
  const oy = 70 + ((H - side - 150) * 0.92) / 2 + 20;
  const sx = (x) => ox + x * k;
  const sy = (z) => oy + z * k;
  const tile = game.rules.tile * k;

  // The shaft under the floor, then the tiles left.
  g2.fillStyle = INK;
  g2.fillRect(sx(-game.width / 2) - 6, sy(-game.depth / 2) - 6, game.width * k + 12, game.depth * k + 12);
  const blink = Math.floor(now / 110) % 2;
  for (const t of game.tiles) {
    if (t.state === TILE.GONE) continue;
    const warn = t.state === TILE.WARN;
    const shake = warn ? Math.sin(now / 23 + t.i * 1.7) * 2 : 0;
    const x = sx(t.x) - tile / 2 + shake;
    const y = sy(t.z) - tile / 2;
    g2.fillStyle = warn ? (blink ? '#f2b705' : '#f7d66b') : t.ring === 0 ? '#c3ccd9' : t.ring === 1 ? '#d2d9e3' : '#e1e6ed';
    g2.fillRect(x + 1.5, y + 1.5, tile - 3, tile - 3);
    if (warn) {
      // Hazard stripes: about to drop.
      g2.save();
      g2.beginPath();
      g2.rect(x + 1.5, y + 1.5, tile - 3, tile - 3);
      g2.clip();
      g2.strokeStyle = 'rgba(24,33,58,0.55)';
      g2.lineWidth = tile * 0.09;
      g2.beginPath();
      for (let d = -tile; d < tile * 2; d += tile * 0.3) {
        g2.moveTo(x + d, y);
        g2.lineTo(x + d + tile, y + tile);
      }
      g2.stroke();
      g2.restore();
    }
  }

  // Players from above. Falling ones shrink into the shaft.
  const a = game.alpha;
  const order = [...game.bodies].sort((p, q) => q.y - p.y);
  for (const b of order) {
    if (b.state === 'out') continue;
    const p = PLAYERS[b.id - 1];
    const x = sx(b.px + (b.x - b.px) * a);
    const y = sy(b.pz + (b.z - b.pz) * a);
    const depth = b.state === 'fall' ? Math.max(0.15, 1 + b.y / 3) : 1;
    const r = b.r * k * b.squash.xz * depth;
    g2.globalAlpha = depth;
    if (b.dashT > 0) {
      for (let i = 3; i >= 1; i--) {
        g2.fillStyle = p.color;
        g2.globalAlpha = 0.18 * (4 - i);
        g2.beginPath();
        g2.arc(x - b.dashX * i * r * 0.55, y - b.dashZ * i * r * 0.55, r, 0, Math.PI * 2);
        g2.fill();
      }
      g2.globalAlpha = depth;
    }
    g2.fillStyle = p.color;
    g2.strokeStyle = INK;
    g2.lineWidth = 3;
    g2.beginPath();
    g2.arc(x, y, r, 0, Math.PI * 2);
    g2.fill();
    g2.stroke();
    // Nose: where the body faces.
    const fx = Math.sin(b.facing);
    const fz = Math.cos(b.facing);
    g2.fillStyle = INK;
    g2.beginPath();
    g2.moveTo(x + fx * r * 1.38, y + fz * r * 1.38);
    g2.lineTo(x + fx * r * 0.82 - fz * r * 0.36, y + fz * r * 0.82 + fx * r * 0.36);
    g2.lineTo(x + fx * r * 0.82 + fz * r * 0.36, y + fz * r * 0.82 - fx * r * 0.36);
    g2.closePath();
    g2.fill();
    // Number in its shape.
    shapePath(b.id - 1, x, y, r * 0.5);
    g2.fillStyle = '#fff';
    g2.fill();
    g2.lineWidth = 2;
    g2.stroke();
    g2.fillStyle = INK;
    g2.font = `800 ${Math.round(r * 0.62)}px Bahnschrift, "Arial Black", sans-serif`;
    g2.textAlign = 'center';
    g2.textBaseline = 'middle';
    g2.fillText(String(b.id), x, y + (b.id === 3 ? r * 0.08 : 0));
    // Cooldown arc and stun ring.
    if (b.cooldown > 0 && b.state === 'stand') {
      g2.strokeStyle = INK;
      g2.lineWidth = 3;
      g2.beginPath();
      g2.arc(x, y, r + 6, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * b.cooldown) / game.rules.cooldown);
      g2.stroke();
    }
    if (b.stunT > 0) {
      g2.setLineDash([5, 5]);
      g2.strokeStyle = '#d3243a';
      g2.lineWidth = 3;
      g2.beginPath();
      g2.arc(x, y, r + 12, 0, Math.PI * 2);
      g2.stroke();
      g2.setLineDash([]);
    }
    g2.globalAlpha = 1;
  }

  // Side view strip: the squash and stretch the 3D bodies will show.
  const baseY = H - 130;
  const gap = Math.min(170, W / 6);
  g2.fillStyle = 'rgba(24,33,58,0.08)';
  g2.fillRect(ox - gap * 2.3, baseY - side + 10, gap * 4.6, side);
  g2.fillStyle = INK;
  g2.fillRect(ox - gap * 2.3, baseY, gap * 4.6, 3);
  g2.font = '600 14px "Segoe UI", system-ui, sans-serif';
  g2.textAlign = 'left';
  g2.fillText('Yandan görünüş', ox - gap * 2.3 + 10, baseY - side + 30);
  const unit = (side - 50) / 2.1;
  g2.save();
  g2.beginPath();
  g2.rect(ox - gap * 2.3, baseY - side + 10, gap * 4.6, side - 10);
  g2.clip();
  game.bodies.forEach((b, i) => {
    const p = PLAYERS[b.id - 1];
    const cx = ox + (i - 1.5) * gap;
    const w = 0.9 * unit * b.squash.xz;
    const h = 1.8 * unit * b.squash.y;
    const lift = b.state === 'stand' ? 0 : Math.min(side, -b.y * unit);
    g2.globalAlpha = b.state === 'stand' ? 1 : 0.35;
    g2.fillStyle = p.color;
    g2.strokeStyle = INK;
    g2.lineWidth = 3;
    g2.beginPath();
    g2.roundRect(cx - w / 2, baseY - h + lift, w, h, w / 2);
    g2.fill();
    g2.stroke();
    g2.globalAlpha = 1;
  });
  g2.restore();
  game.bodies.forEach((b, i) => {
    g2.globalAlpha = b.state === 'stand' ? 1 : 0.35;
    g2.fillStyle = INK;
    g2.textAlign = 'center';
    g2.font = '800 18px Bahnschrift, "Arial Black", sans-serif';
    g2.fillText(label(b.id), ox + (i - 1.5) * gap, baseY + 22);
    g2.globalAlpha = 1;
  });
}

// ---------------- loop ----------------

function tick(dt) {
  for (const bot of bots) {
    const input = playMe && bot.id === 1 ? keyStick() : bot.update(dt);
    game.setInput(bot.id, input);
  }
  game.advance(dt);
  let changed = false;
  for (const e of game.drainEvents()) {
    const text = describe(e);
    if (text) {
      log.push({ t: game.phase === 'ready' ? 0 : game.fightTime, text });
      changed = true;
    }
    if (e.type === 'end') showRanking(e.ranking);
  }
  if (changed) renderLog();
}

/** Plays the match forward fast (same steps, inputs and events), for checks. */
function skip(seconds) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) tick(STEP);
}

let last = performance.now();
function frame(now) {
  const real = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused) tick(real * (slow ? 0.25 : 1));
  const status =
    game.phase === 'ready'
      ? `Hazır: ${Math.max(0, game.rules.readyTime - game.time).toFixed(1)}`
      : game.phase === 'fight'
        ? `Kavga: ${game.fightTime.toFixed(1)} sn`
        : `Bitti: ${game.fightTime.toFixed(1)} sn`;
  $('status').textContent = `${status}  (tohum ${seed})`;
  draw(now);
  requestAnimationFrame(frame);
}

const q = new URLSearchParams(location.search);
restart(q.has('tohum') ? Number(q.get('tohum')) >>> 0 : undefined);
requestAnimationFrame(frame);

// For checks from the browser console.
window.physTest = {
  get game() {
    return game;
  },
  restart,
  skip,
  pause(on = true) {
    paused = on;
    $('pause').setAttribute('aria-pressed', String(on));
  },
};
