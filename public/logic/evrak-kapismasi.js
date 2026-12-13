// Evrak Kapışması, the rules. Pure logic: no three.js, no DOM, no WebSocket, no clock of its
// own. The TV will call advance(realSeconds) every frame and draw what it finds in bodies,
// bag and arena; the Node tests and the bot report drive the very same code.
//
// One-line rule: grab the secret contract case, carry it to the active archive and keep it
// there for one second; rivals can knock it loose with a OMUZ HAMLESİ (shoulder move).
//
// World: meters, x to the right of the TV, z toward the TV camera. The open office is the
// front (z > wall), the executive archive with the three delivery spots is the back.
// Phone stick: x right, y forward (into the screen), so world z = -y.

import { steer, damp, integrate, collide } from './physics.js';
import { Squash } from './squash.js';
import { makeRng } from './rng.js';

export const STEP = 1 / 60;
export const ACTION_NAME = 'OMUZ HAMLESİ';
export const ZONE_NAMES = ['ARŞİV A', 'ARŞİV B', 'ARŞİV C'];

export const RULES = {
  readyTime: 3, // countdown: players may walk, nobody can shove, no case yet
  duration: 60, // seconds of play after the countdown
  radius: 0.45, // the same circle for every character
  maxSpeed: 4.0,
  carrySpeed: 0.8, // the carrier walks at this share of full speed
  accel: 30,
  stopRate: 12,
  slideRate: 5, // how fast a knocked body slows down
  restitution: 0.3,

  // OMUZ HAMLESİ: a short visible wind-up, then a short dash in the direction locked at the
  // start of the wind-up, so the target can see it coming and step aside.
  windup: 0.22,
  windupSpeed: 0.35, // share of the normal speed while winding up
  dashSpeed: 9,
  dashTime: 0.16,
  carryDash: 0.6, // the carrier's move is shorter: a sidestep, not a charge
  cooldown: 1.0, // from the start of one move to the next
  buffer: 0.12, // a press slightly before the cooldown ends still counts, once
  knock: 5.5,
  stun: 0.35,
  guard: 0.5, // after a stun ends, this long before a new hit can stun again (no stun lock)
  clashKnock: 4.5,
  clashStun: 0.2,
  aimCone: 0.5, // radians either side: the move turns toward a rival inside this cone
  aimRange: 2.0,
  dropChance: 0.6, // a stunning hit on the carrier knocks the case loose this often (seeded)

  // The case
  pickRange: 0.35, // beyond the body radius
  caseRadius: 0.25,
  dropSpeed: 3.2,
  landTime: 0.3, // a knocked-loose case cannot be picked up while it flies
  regrabLock: 1.0, // the player who lost it cannot take it back for this long
  pickGuard: 0.5, // a fresh carrier cannot have it knocked loose for this long (no ping-pong)
  caseDamp: 4,

  // Delivery
  zoneRadius: 1.3,
  holdTime: 1.0, // stay inside the active zone this long with the case
  zoneEvery: [12, 15], // the active zone changes after a seeded time in this range
  zoneWarn: 2, // the next zone is shown this long before the change
  respawn: { 2: 2.0, 3: 1.5, 4: 1.5 }, // seconds until a delivered case reappears
  normalPoints: 1,
  criticalBase: 3,
  criticalBonus: 2, // critical case = 3 + 2 = 5 points in total, nothing else on top
  criticalWindow: 15, // with 15 s left the case in play is withdrawn and the critical one appears
  criticalWarn: 2, // ...announced this long before

  // Walls
  wallStagger: 0.25, // knocked into a wall hard: a short stagger, never out of the game
  wallStaggerSpeed: 4.5,
};

const DEADZONE = 0.12;
const EPS = 1e-9;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// ---------------- arena ----------------

/**
 * The office floor for n players. Two players get a smaller, more open floor (fewer desks);
 * three or four get a wider floor with wider gates and corridors. Mirror-symmetric in x.
 * Boxes are axis-aligned { x, z, hx, hz } (center and half sizes).
 */
export function makeArena(n) {
  const big = n >= 3;
  const hw = big ? 8.5 : 7;
  const hd = big ? 5.5 : 4.5;
  const wallZ = -hd + 3; // the glass wall between the open office (front) and the archive
  const wallT = 0.15;
  const corridor = big ? 2.0 : 1.8; // side corridors: the long, safe route
  const gapHalf = big ? 2.2 : 2.0; // the gate in the middle: the short route...
  const panelHalf = 0.8; // ...with a sliding glass panel in it, which makes it risky
  const segment = (x0, x1) => ({ x: (x0 + x1) / 2, z: wallZ, hx: (x1 - x0) / 2, hz: wallT, kind: 'glass' });
  const desk = (x, z) => ({ x, z, hx: 0.8, hz: 0.45, kind: 'desk' });
  const boxes = [segment(-hw + corridor, -gapHalf), segment(gapHalf, hw - corridor)];
  if (big) boxes.push(desk(-5.6, 0.2), desk(5.6, 0.2), desk(-4.2, 3.9), desk(4.2, 3.9));
  else boxes.push(desk(-4.6, 3.3), desk(4.6, 3.3));
  const backZ = -hd + 1.4;
  const caseSpawn = { x: 0, z: (wallZ + hd) / 2 };
  // Start spots on a circle around the case, so everyone starts as far from it.
  const spawnR = 3;
  const spawns = Array.from({ length: n }, (_, i) => {
    const a = n === 2 ? Math.PI / 2 + i * Math.PI : n === 4 ? Math.PI / 4 + (i * Math.PI) / 2 : (i * 2 * Math.PI) / n;
    return { x: Math.round(spawnR * Math.sin(a) * 1e6) / 1e6, z: Math.round((caseSpawn.z + spawnR * Math.cos(a)) * 1e6) / 1e6 };
  });
  return {
    hw,
    hd,
    wallZ,
    wallT,
    corridor,
    gapHalf,
    panelHalf,
    panelAmp: gapHalf - panelHalf,
    panelPeriod: 6,
    boxes,
    zones: [-hw * 0.5, 0, hw * 0.5].map((x, i) => ({ i, name: ZONE_NAMES[i], x, z: backZ })),
    caseSpawn,
    spawns,
    // Waypoints in the wall line, for bots and for the TV's route arrows.
    corridors: [-hw + corridor / 2, hw - corridor / 2],
  };
}

/** The sliding panel's box at a fight time t (it rests in the middle during the countdown). */
export function panelBox(arena, t) {
  const x = arena.panelAmp * Math.sin((2 * Math.PI * Math.max(0, t)) / arena.panelPeriod);
  return { x, z: arena.wallZ, hx: arena.panelHalf, hz: arena.wallT, kind: 'panel' };
}

/** Pushes a circle out of a box; returns the push normal or null. Slides the velocity. */
function pushOut(b, r, box) {
  const x0 = box.x - box.hx;
  const x1 = box.x + box.hx;
  const z0 = box.z - box.hz;
  const z1 = box.z + box.hz;
  const cx = clamp(b.x, x0, x1);
  const cz = clamp(b.z, z0, z1);
  let dx = b.x - cx;
  let dz = b.z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return null;
  let nx;
  let nz;
  let pen;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    nx = dx / d;
    nz = dz / d;
    pen = r - d;
  } else {
    // The center is inside the box: leave by the nearest side (fixed order on ties).
    const sides = [
      [b.x - x0, -1, 0],
      [x1 - b.x, 1, 0],
      [b.z - z0, 0, -1],
      [z1 - b.z, 0, 1],
    ];
    let best = sides[0];
    for (const s of sides) if (s[0] < best[0] - EPS) best = s;
    nx = best[1];
    nz = best[2];
    pen = best[0] + r;
  }
  b.x += nx * pen;
  b.z += nz * pen;
  const vn = (b.vx || 0) * nx + (b.vz || 0) * nz;
  if (vn < 0 && b.vx !== undefined) {
    b.vx -= vn * nx;
    b.vz -= vn * nz;
  }
  return { nx, nz, vn };
}

function overlaps(b, r, box) {
  const cx = clamp(b.x, box.x - box.hx, box.x + box.hx);
  const cz = clamp(b.z, box.z - box.hz, box.z + box.hz);
  const dx = b.x - cx;
  const dz = b.z - cz;
  return dx * dx + dz * dz < (r - 0.02) * (r - 0.02);
}

// ---------------- the game ----------------

export class EvrakGame {
  /**
   * @param {{ players: Array<string|number|{id: string|number}>, seed?: number, rules?: object }} opts
   * players: 2 to 4. Their order gives no advantage: start spots and the order in which
   * same-step contacts are resolved come from the seed, not from the list.
   */
  constructor({ players, seed = 1, rules = {} }) {
    const R = (this.rules = { ...RULES, ...rules });
    const list = players.map((p) => (typeof p === 'object' && p !== null ? p : { id: p }));
    if (list.length < 1 || list.length > 4) throw new Error('Evrak Kapışması: 1-4 oyuncu');
    this.rng = makeRng(seed);
    this.arena = makeArena(Math.max(2, list.length));
    this.time = 0;
    this.fightTime = 0;
    this.steps = 0;
    this.acc = 0;
    this.phase = R.readyTime > 0 ? 'ready' : 'fight';
    this.events = [];
    this.ranking = null;
    this.zone = -1;
    this.nextZone = -1;
    this.zoneAt = Infinity;
    this.criticalSpawned = false;
    this.criticalWarned = false;
    this.criticalDelivered = false;
    this.handoffs = 0;
    this.case = { state: 'none', x: 0, z: 0, vx: 0, vz: 0, holder: null, lastHolder: null, lockT: 0, landT: 0, guardT: 0, critical: false, hold: 0, respawnAt: 0 };

    const spots = this.rng.shuffle(this.arena.spawns.slice());
    const c = this.arena.caseSpawn;
    this.bodies = list.map((p, i) => {
      const { x, z } = spots[i];
      return {
        id: p.id,
        x,
        z,
        px: x,
        pz: z,
        vx: 0,
        vz: 0,
        r: R.radius,
        mass: 1,
        facing: Math.atan2(c.x - x, c.z - z),
        inX: 0,
        inZ: 0,
        lastCount: null,
        buffer: 0,
        cooldown: 0,
        windT: 0,
        dashT: 0,
        dashX: 0,
        dashZ: 0,
        dashHit: false,
        aimedAt: null,
        stunT: 0,
        guardT: 0,
        squash: new Squash(),
        points: 0,
        deliveries: 0,
        holdSteps: 0,
        shoves: 0,
        hits: 0,
        steals: 0,
      };
    });
    this.byId = new Map(this.bodies.map((b) => [b.id, b]));
    if (this.phase === 'fight') this.begin();
  }

  body(id) {
    return this.byId.get(id);
  }

  get panel() {
    return panelBox(this.arena, this.phase === 'ready' ? 0 : this.fightTime);
  }

  get timeLeft() {
    return this.phase === 'ready' ? this.rules.duration : Math.max(0, this.rules.duration - this.fightTime);
  }

  // ---------------- input ----------------

  /**
   * Phone stick and press counter. x, y in -1..1 (y forward). hitCount is the controller's
   * press counter (wraps at 256): each change is one OMUZ HAMLESİ request, and holding the
   * button down sends the same counter, so a hold is one move, never a stream.
   */
  setInput(id, { x = 0, y = 0, hitCount } = {}) {
    const b = this.byId.get(id);
    if (!b || this.phase === 'end') return;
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
    if (hitCount !== undefined && hitCount !== null) {
      const c = num(hitCount) & 255;
      if (b.lastCount !== null && this.phase === 'fight') {
        const d = (c - b.lastCount) & 255;
        // One step of the counter (or a few, if frames were lost) is one request. A big jump
        // is a phone that started over (reconnect): only re-sync.
        if (d > 0 && d < 32) this.shove(id);
      }
      b.lastCount = c;
    }
  }

  /** The phone stopped sending (locked, Wi-Fi gap): let go of the stick, re-sync the counter. */
  release(id) {
    const b = this.byId.get(id);
    if (!b) return;
    b.inX = 0;
    b.inZ = 0;
    b.lastCount = null;
  }

  shove(id) {
    const b = this.byId.get(id);
    if (b && this.phase === 'fight') b.buffer = this.rules.buffer;
  }

  // ---------------- time ----------------

  /** Runs whole fixed steps for the real time passed; returns how many ran. */
  advance(seconds) {
    this.acc += Math.min(Math.max(num(seconds), 0), 0.25);
    let n = 0;
    while (this.acc >= STEP - EPS) {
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
    if (this.phase === 'end') {
      for (const b of this.bodies) b.squash.step(dt);
      return;
    }
    const R = this.rules;
    this.time += dt;
    this.steps++;
    for (const b of this.bodies) {
      b.px = b.x;
      b.pz = b.z;
    }
    if (this.phase === 'ready' && this.time >= R.readyTime - EPS) {
      this.phase = 'fight';
      this.begin();
    } else if (this.phase === 'fight') {
      this.fightTime += dt;
    }

    // Same-step contacts are resolved in a seeded order, new every step: no seat and no id
    // is always first.
    const order = this.rng.shuffle(this.bodies.slice());
    for (const b of order) this.moveBody(b, dt);
    collide(order, R.restitution, (a, b, nx, nz, closing) => this.contact(a, b, nx, nz, closing));
    collide(order, R.restitution);
    for (const b of order) this.keepInArena(b);

    if (this.phase === 'fight') {
      this.updateCritical();
      this.updateCase(order, dt);
      this.updateZone();
      this.updateDelivery(dt);
      if (this.fightTime >= R.duration - EPS) this.finish();
    }
    for (const b of this.bodies) b.squash.step(dt);
  }

  begin() {
    const R = this.rules;
    this.emit({ type: 'go' });
    this.zone = Math.floor(this.rng.next() * 3);
    this.zoneAt = this.rng.range(R.zoneEvery[0], R.zoneEvery[1]);
    this.emit({ type: 'zone', zone: this.zone });
    this.spawnCase();
  }

  // ---------------- bodies ----------------

  moveBody(b, dt) {
    const R = this.rules;
    b.cooldown = Math.max(0, b.cooldown - dt);
    b.guardT = Math.max(0, b.guardT - dt);
    if (b.stunT > 0) {
      b.stunT = Math.max(0, b.stunT - dt);
      if (b.stunT === 0) b.guardT = R.guard;
    }
    if (b.buffer > 0 && this.phase === 'fight' && b.cooldown <= 0 && b.stunT <= 0 && b.windT <= 0 && b.dashT <= 0) this.startWindup(b);
    b.buffer = Math.max(0, b.buffer - dt);
    const carrying = this.case.state === 'held' && this.case.holder === b.id;
    const speed = R.maxSpeed * (carrying ? R.carrySpeed : 1);

    if (b.windT > 0) {
      steer(b, b.dashX * speed * R.windupSpeed, b.dashZ * speed * R.windupSpeed, R.accel, dt);
      b.windT -= dt;
      if (b.windT <= EPS) {
        b.windT = 0;
        b.dashT = R.dashTime * (carrying ? R.carryDash : 1);
        b.dashHit = false;
        b.squash.kick(5);
        this.emit({ type: 'shove', id: b.id, aimedAt: b.aimedAt });
      }
    } else if (b.dashT > 0) {
      b.vx = b.dashX * R.dashSpeed;
      b.vz = b.dashZ * R.dashSpeed;
      b.dashT -= dt;
      if (b.dashT <= EPS) {
        b.dashT = 0;
        b.vx *= 0.45;
        b.vz *= 0.45;
      }
    } else if (b.stunT > 0) {
      damp(b, R.slideRate, dt);
    } else {
      const sliding = Math.hypot(b.vx, b.vz) > speed * 1.05;
      if (sliding) damp(b, R.slideRate, dt);
      if (b.inX || b.inZ) {
        steer(b, b.inX * speed, b.inZ * speed, sliding ? R.accel * 0.3 : R.accel, dt);
        b.facing = Math.atan2(b.inX, b.inZ);
      } else if (!sliding) {
        damp(b, R.stopRate, dt);
      }
    }
    integrate(b, dt);
  }

  startWindup(b) {
    const R = this.rules;
    const m = Math.hypot(b.inX, b.inZ);
    let dx = m > 0.2 ? b.inX / m : Math.sin(b.facing);
    let dz = m > 0.2 ? b.inZ / m : Math.cos(b.facing);
    // Aim help (eyes on the TV, not the phone): a move roughly toward a rival turns to the
    // nearest one inside the cone. Locked now, at the start of the wind-up.
    let best = null;
    let bestD = Infinity;
    const minCos = Math.cos(R.aimCone);
    for (const o of this.bodies) {
      if (o === b) continue;
      const ox = o.x - b.x;
      const oz = o.z - b.z;
      const d = Math.hypot(ox, oz);
      if (d < 1e-6 || d > R.aimRange) continue;
      if ((ox * dx + oz * dz) / d < minCos) continue;
      if (d < bestD - EPS) {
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
    b.aimedAt = best ? best.id : null;
    b.windT = R.windup;
    b.cooldown = R.cooldown;
    b.buffer = 0;
    b.shoves++;
    b.squash.kick(-3);
    this.emit({ type: 'windup', id: b.id, aimedAt: b.aimedAt });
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
      const k = Math.min(4, closing);
      a.squash.kick(-k);
      b.squash.kick(-k);
      this.emit({ type: 'bump', a: a.id, b: b.id, speed: closing });
    }
    return false;
  }

  /** a's OMUZ HAMLESİ lands on b; (nx, nz) points from a to b. Never gives points. */
  hit(a, b, nx, nz) {
    const R = this.rules;
    let kx = nx * 0.6 + a.dashX * 0.4;
    let kz = nz * 0.6 + a.dashZ * 0.4;
    const k = Math.hypot(kx, kz) || 1;
    kx /= k;
    kz /= k;
    a.dashHit = true;
    a.dashT = 0;
    a.vx *= 0.2;
    a.vz *= 0.2;
    a.squash.kick(-2.5);
    // A player still stunned, or just back on their feet, is shoved but not stunned again
    // and does not lose the case: no stun lock, no case ping-pong.
    const immune = b.stunT > 0 || b.guardT > 0;
    const power = R.knock * (immune ? 0.5 : 1);
    b.vx = b.vx * 0.25 + kx * power;
    b.vz = b.vz * 0.25 + kz * power;
    b.squash.kick(immune ? -3 : -7);
    this.emit({ type: 'hit', by: a.id, id: b.id, immune, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
    if (immune) return;
    a.hits++;
    b.windT = 0;
    b.dashT = 0;
    b.buffer = 0;
    b.stunT = R.stun;
    const c = this.case;
    if (c.state === 'held' && c.holder === b.id) {
      // Being shoved does not reset the delivery count by itself: being pushed out of the
      // zone does (updateDelivery), and so does losing the case.
      if (c.guardT <= 0 && this.rng.next() < R.dropChance) {
        a.steals++;
        this.dropCase(b, kx, kz, a.id);
      }
    }
  }

  /** Two moves meet head on: both bounce back, nobody wins the exchange, the case stays. */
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
      if (p.stunT <= 0 && p.guardT <= 0) p.stunT = R.clashStun;
      p.squash.kick(-5);
    }
    this.emit({ type: 'clash', a: a.id, b: b.id, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
  }

  /** Walls, desks, the glass wall and its sliding panel. Nobody ever leaves the floor. */
  keepInArena(b) {
    const R = this.rules;
    const A = this.arena;
    const boxes = [...A.boxes, this.panel];
    let hard = false;
    for (const box of boxes) {
      const n = pushOut(b, b.r, box);
      if (n && n.vn < -R.wallStaggerSpeed) hard = true;
    }
    const hx = A.hw - b.r;
    const hz = A.hd - b.r;
    if (b.x < -hx || b.x > hx) {
      if (Math.abs(b.vx) > R.wallStaggerSpeed) hard = true;
      b.x = clamp(b.x, -hx, hx);
      b.vx = 0;
    }
    if (b.z < -hz || b.z > hz) {
      if (Math.abs(b.vz) > R.wallStaggerSpeed) hard = true;
      b.z = clamp(b.z, -hz, hz);
      b.vz = 0;
    }
    // Squeezed between the sliding panel and the end of the glass wall: step out to the
    // nearer side of the wall line instead of being stuck.
    if (boxes.some((box) => overlaps(b, b.r, box))) {
      const side = b.z >= A.wallZ ? 1 : -1;
      b.z = A.wallZ + side * (A.wallT + b.r + 0.02);
      b.vz = side * 1;
      hard = true;
    }
    if (hard && this.phase === 'fight' && b.stunT <= 0 && b.guardT <= 0) {
      b.stunT = R.wallStagger;
      b.windT = 0;
      b.dashT = 0;
      b.squash.kick(-4);
      this.emit({ type: 'stagger', id: b.id });
    }
  }

  // ---------------- the case ----------------

  spawnCase() {
    const R = this.rules;
    const c = this.case;
    const s = this.arena.caseSpawn;
    const critical = !this.criticalSpawned && R.duration - this.fightTime <= R.criticalWindow + EPS;
    if (critical) this.criticalSpawned = true;
    Object.assign(c, { state: 'idle', x: s.x, z: s.z, vx: 0, vz: 0, holder: null, lastHolder: null, lockT: 0, landT: 0, critical, hold: 0 });
    this.emit({ type: 'spawn', critical, x: s.x, z: s.z });
  }

  /**
   * The last 15 s always get exactly one critical case: it is announced 2 s before, then the
   * normal case still in play (in someone's hands or on the floor) is taken back, with no
   * points, and the critical case appears at the middle start spot for everyone.
   */
  updateCritical() {
    const R = this.rules;
    if (this.criticalSpawned) return;
    const left = R.duration - this.fightTime;
    if (!this.criticalWarned && left <= R.criticalWindow + R.criticalWarn + EPS) {
      this.criticalWarned = true;
      this.emit({ type: 'criticalSoon', at: R.duration - R.criticalWindow });
    }
    if (left > R.criticalWindow + EPS) return;
    const c = this.case;
    if (c.state === 'held' || c.state === 'idle') {
      if (c.hold > 0) this.breakHold('critical');
      this.emit({ type: 'withdraw', id: c.state === 'held' ? c.holder : null });
    }
    this.spawnCase();
  }

  dropCase(b, kx, kz, by) {
    const R = this.rules;
    const c = this.case;
    c.state = 'idle';
    c.holder = null;
    c.lastHolder = b.id;
    c.lockT = R.regrabLock;
    c.landT = R.landTime;
    c.x = b.x;
    c.z = b.z;
    c.vx = kx * R.dropSpeed;
    c.vz = kz * R.dropSpeed;
    if (c.hold > 0) this.breakHold('drop');
    c.hold = 0;
    this.emit({ type: 'drop', id: b.id, by, critical: c.critical });
  }

  updateCase(order, dt) {
    const R = this.rules;
    const c = this.case;
    if (c.state === 'none') {
      if (this.fightTime >= c.respawnAt - EPS && this.fightTime < R.duration - EPS) this.spawnCase();
      return;
    }
    if (c.state === 'held') {
      c.guardT = Math.max(0, c.guardT - dt);
      const h = this.byId.get(c.holder);
      c.x = h.x;
      c.z = h.z;
      h.holdSteps++;
      return;
    }
    // Lying on the floor (or sliding after a knock).
    c.lockT = Math.max(0, c.lockT - dt);
    c.landT = Math.max(0, c.landT - dt);
    damp(c, R.caseDamp, dt);
    integrate(c, dt);
    for (const box of [...this.arena.boxes, this.panel]) pushOut(c, R.caseRadius, box);
    if (this.arena.boxes.concat(this.panel).some((box) => overlaps(c, R.caseRadius, box))) {
      const side = c.z >= this.arena.wallZ ? 1 : -1;
      c.z = this.arena.wallZ + side * (this.arena.wallT + R.caseRadius + 0.02);
    }
    c.x = clamp(c.x, -this.arena.hw + R.caseRadius, this.arena.hw - R.caseRadius);
    c.z = clamp(c.z, -this.arena.hd + R.caseRadius, this.arena.hd - R.caseRadius);
    if (c.landT > 0) return;
    // Nearest eligible player takes it. Exact ties go to whoever comes first in this step's
    // seeded order, never to a fixed seat.
    let best = null;
    let bestD = Infinity;
    for (const b of order) {
      if (b.stunT > 0) continue;
      if (b.id === c.lastHolder && c.lockT > 0) continue;
      const d = Math.hypot(b.x - c.x, b.z - c.z);
      if (d > b.r + R.pickRange) continue;
      if (d < bestD - EPS) {
        bestD = d;
        best = b;
      }
    }
    if (best) this.pick(best);
  }

  pick(b) {
    const c = this.case;
    if (c.lastHolder !== null && c.lastHolder !== b.id) this.handoffs++;
    c.state = 'held';
    c.holder = b.id;
    c.hold = 0;
    c.guardT = this.rules.pickGuard;
    c.x = b.x;
    c.z = b.z;
    c.vx = 0;
    c.vz = 0;
    this.emit({ type: 'pick', id: b.id, critical: c.critical });
  }

  // ---------------- zones and delivery ----------------

  updateZone() {
    const R = this.rules;
    if (this.zoneAt >= R.duration) return;
    if (this.nextZone < 0 && this.fightTime >= this.zoneAt - R.zoneWarn - EPS) {
      const others = [0, 1, 2].filter((z) => z !== this.zone);
      this.nextZone = others[Math.floor(this.rng.next() * others.length)];
      this.emit({ type: 'zoneSoon', zone: this.nextZone, at: this.zoneAt });
    }
    if (this.fightTime >= this.zoneAt - EPS) {
      this.zone = this.nextZone;
      this.nextZone = -1;
      this.zoneAt += this.rng.range(R.zoneEvery[0], R.zoneEvery[1]);
      if (this.case.hold > 0) this.breakHold('zone');
      this.emit({ type: 'zone', zone: this.zone });
    }
  }

  inZone(b, zone = this.zone) {
    const z = this.arena.zones[zone];
    return !!z && Math.hypot(b.x - z.x, b.z - z.z) <= this.rules.zoneRadius + EPS;
  }

  breakHold(why) {
    this.case.hold = 0;
    this.emit({ type: 'holdBreak', id: this.case.holder, why });
  }

  updateDelivery(dt) {
    const R = this.rules;
    const c = this.case;
    if (c.state !== 'held') return;
    const h = this.byId.get(c.holder);
    if (!this.inZone(h)) {
      if (c.hold > 0) this.breakHold('left');
      return;
    }
    if (c.hold === 0) this.emit({ type: 'holdStart', id: h.id, zone: this.zone });
    c.hold += dt;
    if (c.hold < R.holdTime - EPS) return;
    const points = c.critical ? R.criticalBase + R.criticalBonus : R.normalPoints;
    h.points += points;
    h.deliveries++;
    if (c.critical) this.criticalDelivered = true;
    this.emit({ type: 'deliver', id: h.id, points, critical: c.critical, zone: this.zone });
    Object.assign(c, { state: 'none', holder: null, lastHolder: null, hold: 0, respawnAt: this.fightTime + (R.respawn[this.bodies.length] ?? 1.5) });
  }

  // ---------------- end ----------------

  finish() {
    this.phase = 'end';
    for (const b of this.bodies) {
      b.inX = b.inZ = 0;
      b.buffer = b.windT = b.dashT = 0;
    }
    this.ranking = this.rank();
    this.emit({ type: 'end', ranking: this.ranking, scores: this.scores() });
  }

  scores() {
    return Object.fromEntries(this.bodies.map((b) => [b.id, { points: b.points, deliveries: b.deliveries, holdSteps: b.holdSteps }]));
  }

  /** Groups of ids, best first: points, then deliveries, then time with the case. Else a tie. */
  rank() {
    return rankScores(this.bodies.map((b) => ({ id: b.id, points: b.points, deliveries: b.deliveries, holdSteps: b.holdSteps })));
  }

  // ---------------- output ----------------

  emit(e) {
    e.t = this.time;
    e.step = this.steps;
    this.events.push(e);
  }

  /** Events since the last call (for the scene, sounds, phone buzz and the server reports). */
  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }
}

/**
 * The ranking rule, shared with the server (server/games/evrak.js keeps a copy that the
 * tests hold equal). rows: { id, points, deliveries, holdSteps }. No seat or name order:
 * rows that are equal on all three share a place.
 */
export function rankScores(rows) {
  const key = (r) => [r.points, r.deliveries, r.holdSteps];
  const cmp = (a, b) => {
    const ka = key(a);
    const kb = key(b);
    for (let i = 0; i < 3; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i];
    return 0;
  };
  const sorted = rows.slice().sort(cmp);
  const groups = [];
  let prev = null;
  for (const r of sorted) {
    if (!prev || cmp(prev, r) !== 0) groups.push([]);
    groups[groups.length - 1].push(r.id);
    prev = r;
  }
  return groups;
}

/**
 * What the lead TV tells the server, for a batch of events. The TV page and the tests use
 * this one function, so the reports the tests check are the ones the TV sends.
 */
export function toReports(events, match) {
  const out = [];
  for (const e of events) {
    if (e.type === 'go') out.push({ t: 'live', a: 'go', match });
    else if (e.type === 'pick') out.push({ t: 'live', a: 'pick', match, id: e.id, step: e.step });
    else if (e.type === 'withdraw' && e.id !== null) out.push({ t: 'live', a: 'withdraw', match, id: e.id, step: e.step });
    else if (e.type === 'drop') out.push({ t: 'live', a: 'drop', match, id: e.id, by: e.by, step: e.step });
    else if (e.type === 'deliver') out.push({ t: 'live', a: 'deliver', match, id: e.id, points: e.points, critical: e.critical, step: e.step });
    else if (e.type === 'hit' && !e.immune) out.push({ t: 'live', a: 'hit', match, id: e.id });
    else if (e.type === 'end') out.push({ t: 'live', a: 'end', match, step: e.step, ranking: e.ranking });
  }
  return out;
}
