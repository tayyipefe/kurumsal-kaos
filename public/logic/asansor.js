// Asansör Kavgası 3D, the rules. Pure logic: no three.js, no DOM, no clock of its own.
// The TV calls advance(realSeconds) every frame and draws what it finds in bodies and tiles;
// the Node tests drive the very same code.
//
// One-line rule: the elevator floor crumbles from the edges inward; shoulder your rivals off
// it and do not fall yourself.
//
// World: meters, floor centered on (0, 0), x to the right of the TV, z toward the TV camera.
// Phone stick: x right, y forward (away from the player, into the screen), so world z = -y.

import { steer, damp, integrate, collide } from './physics.js';
import { Squash } from './squash.js';
import { makeRng } from './rng.js';

export const STEP = 1 / 60;
export const TILE = { SOLID: 0, WARN: 1, GONE: 2 };

export const RULES = {
  // Floor: 8 x 6 tiles of 0.9 m = 7.2 x 5.4 m. Rings count from the edge: 0 outer, 1, 2 center.
  // Shove strength and floor size were tuned together on 200 bot matches (2b report):
  // a clean shove slides a rival about 1.4 m, so one hit is deadly only near an edge.
  tile: 0.9,
  cols: 8,
  rows: 6,
  radius: 0.45, // the same for every character, so no one is easier to hit
  readyTime: 3, // countdown: players may walk (to find themselves) but cannot shove or fall
  maxSpeed: 4.2,
  accel: 34,
  stopRate: 12,
  slideRate: 4.5, // how fast a pushed body slows down
  restitution: 0.35,
  dashSpeed: 10,
  dashTime: 0.16,
  cooldown: 0.75,
  buffer: 0.15, // a press slightly early still shoves when the cooldown ends
  knock: 7,
  brace: 0.35, // holding the stick against a shove takes up to this much off the knock
  stun: 0.42,
  clashKnock: 6,
  clashStun: 0.25,
  aimCone: 0.55, // radians either side: the shove turns to a rival inside this cone
  aimRange: 2.2,
  creditTime: 3, // a fall within this long after a hit counts for the hitter
  slipTime: 3, // coffee spilled under a player (by an eliminated one): this long on a wet floor
  slipGrip: 0.3, // on the wet floor, speeding up and stopping take this much of the usual grip
  warnTime: 1.5, // tiles shake this long before they drop
  rings: [10, 21], // fight seconds when ring 0, then ring 1, start to crumble
  centerAt: 31, // then the center tiles go one by one, in a seeded random order
  centerEvery: 1.1,
  gravity: 24,
  outDepth: 4,
  timeLimit: 45,
};

const DEADZONE = 0.1;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Start spots: middles of second-ring tiles (never on a seam), everyone facing the middle. */
function spawnPoints(n, R) {
  const x = (c) => (c + 0.5 - R.cols / 2) * R.tile;
  const z = (r) => (r + 0.5 - R.rows / 2) * R.tile;
  if (n === 1) return [[0, 0]];
  if (n === 2) return [[x(1), 0], [x(R.cols - 2), 0]];
  if (n <= 4)
    return [
      [x(1), z(1)],
      [x(R.cols - 2), z(1)],
      [x(1), z(R.rows - 2)],
      [x(R.cols - 2), z(R.rows - 2)],
    ].slice(0, n);
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [Math.cos(a) * x(R.cols - 2), Math.sin(a) * z(R.rows - 2)];
  });
}

export class AsansorGame {
  /**
   * @param {{ players: Array<string|number|{id: string|number, radius?: number}>, seed?: number, rules?: object }} opts
   */
  constructor({ players, seed = 1, rules = {} }) {
    const R = (this.rules = { ...RULES, ...rules });
    this.rng = makeRng(seed);
    this.width = R.cols * R.tile;
    this.depth = R.rows * R.tile;
    this.time = 0;
    this.fightTime = 0;
    this.steps = 0;
    this.acc = 0;
    this.phase = R.readyTime > 0 ? 'ready' : 'fight';
    this.events = [];
    this.ranking = null;
    this.stats = { pushOuts: {} };

    this.tiles = [];
    for (let r = 0; r < R.rows; r++)
      for (let c = 0; c < R.cols; c++)
        this.tiles.push({
          i: this.tiles.length,
          c,
          r,
          ring: Math.min(c, r, R.cols - 1 - c, R.rows - 1 - r),
          x: -this.width / 2 + (c + 0.5) * R.tile,
          z: -this.depth / 2 + (r + 0.5) * R.tile,
          state: TILE.SOLID,
          warnAt: Infinity,
          fallAt: Infinity,
        });
    const center = [];
    for (const t of this.tiles) {
      if (t.ring < R.rings.length) t.warnAt = R.rings[t.ring];
      else center.push(t);
    }
    this.rng.shuffle(center).forEach((t, i) => (t.warnAt = R.centerAt + i * R.centerEvery));
    for (const t of this.tiles) t.fallAt = t.warnAt + R.warnTime;

    const list = players.map((p) => (typeof p === 'object' ? p : { id: p }));
    const spots = spawnPoints(list.length, R);
    this.bodies = list.map((p, i) => {
      const [x, z] = spots[i];
      return {
        id: p.id,
        x,
        z,
        px: x,
        pz: z,
        vx: 0,
        vz: 0,
        r: p.radius ?? R.radius,
        mass: 1,
        facing: Math.atan2(-x, -z),
        inX: 0,
        inZ: 0,
        lastCount: null,
        buffer: 0,
        cooldown: 0,
        dashT: 0,
        dashX: 0,
        dashZ: 0,
        dashHit: false,
        stunT: 0,
        slipT: 0,
        state: 'stand', // 'stand' | 'fall' | 'out'
        y: 0,
        vy: 0,
        fellAt: null,
        fallStep: null,
        hitBy: null,
        hitAt: -Infinity,
        squash: new Squash(),
      };
    });
    this.byId = new Map(this.bodies.map((b) => [b.id, b]));
  }

  body(id) {
    return this.byId.get(id);
  }

  // ---------------- input ----------------

  /**
   * Phone stick and press counter. x, y in -1..1 (y forward). hitCount is the controller's
   * press counter (wraps at 256): each change is one shove, so a short tap is never lost.
   */
  setInput(id, { x = 0, y = 0, hitCount } = {}) {
    const b = this.byId.get(id);
    if (!b) return;
    let ix = num(x);
    let iy = num(y);
    const m = Math.hypot(ix, iy);
    if (m > 1) {
      ix /= m;
      iy /= m;
    } else if (m < DEADZONE) {
      ix = 0;
      iy = 0;
    }
    b.inX = ix;
    b.inZ = -iy;
    if (hitCount !== undefined) {
      const c = num(hitCount) & 255;
      if (b.lastCount !== null) {
        const d = (c - b.lastCount) & 255;
        if (d > 0 && d < 32) this.shove(id);
      }
      b.lastCount = c;
    }
  }

  shove(id) {
    const b = this.byId.get(id);
    if (b && b.state === 'stand') b.buffer = this.rules.buffer;
  }

  // ---------------- time ----------------

  /** Runs whole fixed steps for the real time passed; returns how many ran. */
  advance(seconds) {
    this.acc += Math.min(Math.max(num(seconds), 0), 0.25);
    let n = 0;
    while (this.acc >= STEP - 1e-9) {
      this.step(STEP);
      this.acc -= STEP;
      n++;
    }
    return n;
  }

  /** How far the picture is between the last step and the next (0..1), for smooth drawing. */
  get alpha() {
    return Math.min(1, this.acc / STEP);
  }

  step(dt = STEP) {
    const R = this.rules;
    this.time += dt;
    this.steps++;
    for (const b of this.bodies) {
      b.px = b.x;
      b.pz = b.z;
    }
    if (this.phase === 'ready' && this.time >= R.readyTime) {
      this.phase = 'fight';
      this.emit({ type: 'go' });
    } else if (this.phase === 'fight') {
      this.fightTime += dt;
      this.updateTiles();
    }

    const standing = this.bodies.filter((b) => b.state === 'stand');
    for (const b of standing) this.moveBody(b, dt);
    collide(standing, R.restitution, (a, b, nx, nz, closing) => this.contact(a, b, nx, nz, closing));
    collide(standing, R.restitution);
    for (const b of standing) {
      if (this.phase === 'ready') this.keepOnFloor(b);
      else if (!this.solidAt(b.x, b.z)) this.startFall(b);
    }
    for (const b of this.bodies) {
      if (b.state === 'fall') {
        b.vy -= R.gravity * dt;
        b.y += b.vy * dt;
        damp(b, 1.5, dt);
        integrate(b, dt);
        if (b.y < -R.outDepth) b.state = 'out';
      }
      b.squash.step(dt);
    }
    if (this.phase === 'fight') this.checkEnd();
  }

  // ---------------- floor ----------------

  tileAt(x, z) {
    const R = this.rules;
    const c = Math.floor((x + this.width / 2) / R.tile);
    const r = Math.floor((z + this.depth / 2) / R.tile);
    if (c < 0 || r < 0 || c >= R.cols || r >= R.rows) return null;
    return this.tiles[r * R.cols + c];
  }

  /** Something to stand on (shaking tiles still hold). */
  solidAt(x, z) {
    const t = this.tileAt(x, z);
    return !!t && t.state !== TILE.GONE;
  }

  /** Something that will still be there for a while. */
  safeAt(x, z) {
    const t = this.tileAt(x, z);
    return !!t && t.state === TILE.SOLID;
  }

  /** Middle of the floor that is left, the safest place to head for. */
  safeCenter() {
    for (const want of [TILE.SOLID, TILE.WARN]) {
      let x = 0;
      let z = 0;
      let n = 0;
      for (const t of this.tiles)
        if (t.state === want) {
          x += t.x;
          z += t.z;
          n++;
        }
      if (n) return { x: x / n, z: z / n };
    }
    return { x: 0, z: 0 };
  }

  updateTiles() {
    const ft = this.fightTime;
    const warned = [];
    const fell = [];
    for (const t of this.tiles) {
      if (t.state === TILE.SOLID && ft >= t.warnAt) {
        t.state = TILE.WARN;
        warned.push(t.i);
      }
      if (t.state === TILE.WARN && ft >= t.fallAt) {
        t.state = TILE.GONE;
        fell.push(t.i);
      }
    }
    if (warned.length) this.emit({ type: 'warn', tiles: warned });
    if (fell.length) this.emit({ type: 'drop', tiles: fell });
  }

  keepOnFloor(b) {
    const hx = this.width / 2 - b.r;
    const hz = this.depth / 2 - b.r;
    b.x = Math.max(-hx, Math.min(hx, b.x));
    b.z = Math.max(-hz, Math.min(hz, b.z));
  }

  // ---------------- bodies ----------------

  moveBody(b, dt) {
    const R = this.rules;
    b.cooldown = Math.max(0, b.cooldown - dt);
    b.stunT = Math.max(0, b.stunT - dt);
    b.slipT = Math.max(0, b.slipT - dt);
    const grip = b.slipT > 0 ? R.slipGrip : 1;
    if (b.buffer > 0 && this.phase === 'fight' && b.cooldown <= 0 && b.stunT <= 0 && b.dashT <= 0) this.startDash(b);
    b.buffer = Math.max(0, b.buffer - dt);
    const live = this.phase !== 'end';
    const inX = live ? b.inX : 0;
    const inZ = live ? b.inZ : 0;

    if (b.dashT > 0) {
      b.vx = b.dashX * R.dashSpeed;
      b.vz = b.dashZ * R.dashSpeed;
      b.dashT -= dt;
      if (b.dashT <= 0) {
        b.dashT = 0;
        b.vx *= 0.45;
        b.vz *= 0.45;
      }
    } else if (b.stunT > 0) {
      damp(b, R.slideRate, dt);
    } else {
      const sliding = Math.hypot(b.vx, b.vz) > R.maxSpeed * 1.05;
      if (sliding) damp(b, R.slideRate, dt);
      if (inX || inZ) {
        steer(b, inX * R.maxSpeed, inZ * R.maxSpeed, (sliding ? R.accel * 0.3 : R.accel) * grip, dt);
        b.facing = Math.atan2(inX, inZ);
      } else if (!sliding) {
        damp(b, R.stopRate * grip, dt);
      }
    }
    integrate(b, dt);
  }

  /** Coffee on the floor under a standing player: a few seconds of poor grip. */
  slip(id) {
    const b = this.byId.get(id);
    if (!b || b.state !== 'stand' || this.phase === 'end') return false;
    b.slipT = this.rules.slipTime;
    this.emit({ type: 'slip', id });
    return true;
  }

  startDash(b) {
    const R = this.rules;
    const m = Math.hypot(b.inX, b.inZ);
    let dx = m > 0.2 ? b.inX / m : Math.sin(b.facing);
    let dz = m > 0.2 ? b.inZ / m : Math.cos(b.facing);
    // Aim help: players watch the TV, not the phone, so a shove roughly toward a rival
    // turns to meet the nearest one inside the cone.
    let best = null;
    let bestD = Infinity;
    const minCos = Math.cos(R.aimCone);
    for (const o of this.bodies) {
      if (o === b || o.state !== 'stand') continue;
      const ox = o.x - b.x;
      const oz = o.z - b.z;
      const d = Math.hypot(ox, oz);
      if (d < 1e-6 || d > R.aimRange) continue;
      if ((ox * dx + oz * dz) / d < minCos) continue;
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    }
    if (best) {
      dx = (best.x - b.x) / bestD;
      dz = (best.z - b.z) / bestD;
    }
    b.dashX = dx;
    b.dashZ = dz;
    b.facing = Math.atan2(dx, dz);
    b.dashT = R.dashTime;
    b.dashHit = false;
    b.cooldown = R.cooldown;
    b.buffer = 0;
    b.squash.kick(5);
    this.emit({ type: 'shove', id: b.id, aimedAt: best ? best.id : null });
  }

  contact(a, b, nx, nz, closing) {
    if (this.phase !== 'fight') return false;
    const aHits = a.dashT > 0 && !a.dashHit && a.dashX * nx + a.dashZ * nz > 0.2;
    const bHits = b.dashT > 0 && !b.dashHit && -(b.dashX * nx + b.dashZ * nz) > 0.2;
    if (aHits && bHits) {
      this.clash(a, b, nx, nz);
      return true;
    }
    if (aHits) {
      this.hit(a, b, nx, nz);
      return true;
    }
    if (bHits) {
      this.hit(b, a, -nx, -nz);
      return true;
    }
    if (closing > 1.5) {
      // An ordinary bump. Whoever moved into the other gets the credit if it ends in a fall.
      const va = a.vx * nx + a.vz * nz;
      const vb = -(b.vx * nx + b.vz * nz);
      const pushed = va >= vb ? b : a;
      pushed.hitBy = (va >= vb ? a : b).id;
      pushed.hitAt = this.fightTime;
      const k = Math.min(4, closing);
      a.squash.kick(-k);
      b.squash.kick(-k);
      this.emit({ type: 'bump', a: a.id, b: b.id, speed: closing });
    }
    return false;
  }

  /** a shoves b; (nx, nz) points from a to b. */
  hit(a, b, nx, nz) {
    const R = this.rules;
    // The knock goes mostly where the shove was aimed, so a player can predict it.
    let kx = nx * 0.6 + a.dashX * 0.4;
    let kz = nz * 0.6 + a.dashZ * 0.4;
    const k = Math.hypot(kx, kz) || 1;
    kx /= k;
    kz /= k;
    a.dashHit = true;
    a.dashT = 0;
    a.vx *= 0.2;
    a.vz *= 0.2;
    b.dashT = 0;
    b.buffer = 0;
    const resist = Math.min(1, Math.max(0, -(b.inX * kx + b.inZ * kz)));
    const power = R.knock * (1 - R.brace * resist);
    b.vx = b.vx * 0.25 + kx * power;
    b.vz = b.vz * 0.25 + kz * power;
    b.stunT = R.stun;
    b.hitBy = a.id;
    b.hitAt = this.fightTime;
    b.squash.kick(-7);
    a.squash.kick(-2.5);
    this.emit({ type: 'hit', by: a.id, id: b.id, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, braced: resist > 0.5 });
  }

  /** Two shoves meet head on: both bounce back, nobody wins the exchange. */
  clash(a, b, nx, nz) {
    const R = this.rules;
    for (const [p, s] of [
      [a, -1],
      [b, 1],
    ]) {
      p.dashT = 0;
      p.dashHit = true;
      p.vx = nx * s * R.clashKnock;
      p.vz = nz * s * R.clashKnock;
      p.stunT = R.clashStun;
      p.squash.kick(-5);
    }
    a.hitBy = b.id;
    b.hitBy = a.id;
    a.hitAt = b.hitAt = this.fightTime;
    this.emit({ type: 'clash', a: a.id, b: b.id, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
  }

  startFall(b) {
    const R = this.rules;
    b.state = 'fall';
    b.vy = 0;
    b.dashT = 0;
    b.stunT = 0;
    b.buffer = 0;
    b.fellAt = this.fightTime;
    b.fallStep = this.steps;
    let by = null;
    if (b.hitBy !== null && b.hitBy !== b.id && this.fightTime - b.hitAt <= R.creditTime) by = b.hitBy;
    if (by !== null && this.phase === 'fight') this.stats.pushOuts[by] = (this.stats.pushOuts[by] || 0) + 1;
    this.emit({ type: 'fall', id: b.id, by });
  }

  checkEnd() {
    const standing = this.bodies.filter((b) => b.state === 'stand').length;
    const need = this.bodies.length > 1 ? 1 : 0;
    if (standing <= need || this.fightTime >= this.rules.timeLimit) {
      this.phase = 'end';
      this.ranking = this.rank();
      this.emit({ type: 'end', ranking: this.ranking });
    }
  }

  /** Groups of ids, best first: whoever still stands, then whoever fell later. Same step = tie. */
  rank() {
    const groups = [];
    const standing = this.bodies.filter((b) => b.state === 'stand').map((b) => b.id);
    if (standing.length) groups.push(standing);
    const fallen = this.bodies.filter((b) => b.state !== 'stand').sort((a, b) => b.fallStep - a.fallStep);
    let last = null;
    for (const b of fallen) {
      if (b.fallStep !== last) groups.push([]);
      groups[groups.length - 1].push(b.id);
      last = b.fallStep;
    }
    return groups;
  }

  // ---------------- output ----------------

  emit(e) {
    e.t = this.time;
    this.events.push(e);
  }

  /** Events since the last call (for sounds, phone buzz, camera shake, the news line). */
  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }
}
