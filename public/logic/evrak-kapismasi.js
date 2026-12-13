// The rules for Evrak Kapismasi. The TV can draw these plain-data bodies in 3D;
// this module owns movement, the contract case, deliveries and deterministic results.
import { makeRng } from './rng.js';

export const STEP = 1 / 60;

export const RULES = {
  width: 12,
  depth: 8,
  radius: 0.34,
  readyTime: 3,
  timeLimit: 60,
  maxSpeed: 3.8,
  carrierSpeed: 2.7,
  acceleration: 22,
  stopRate: 10,
  collisionRestitution: 0.22,
  pickupRadius: 0.72,
  deliveryRadius: 0.86,
  deliveryHold: 1,
  respawnDelay: 2,
  targetInterval: 14,
  targetWarning: 2,
  criticalAt: 45,
  normalPoints: 1,
  criticalPoints: 5,
  hitCooldown: 1,
  hitSpeed: 7.5,
  hitDuration: 0.16,
  hitRange: 1.18,
  hitCone: 0.75,
  hitStun: 0.3,
  hitKnockback: 5,
};

const DEADZONE = 0.1;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const idKey = (id) => `${typeof id}:${String(id)}`;

export function targetOffsetForSeed(seed) {
  let value = seed >>> 0;
  value ^= value >>> 16;
  value = Math.imul(value, 0x7feb352d);
  value ^= value >>> 15;
  value = Math.imul(value, 0x846ca68b);
  value ^= value >>> 16;
  return (value >>> 0) % 3;
}

const DELIVERY_POINTS = [
  { x: -4.8, z: -2.7 },
  { x: 4.8, z: -2.7 },
  { x: 0, z: 3.1 },
];

const OBSTACLES = [
  { minX: -3.2, maxX: -2.4, minZ: -0.75, maxZ: 0.8 },
  { minX: 2.4, maxX: 3.2, minZ: -0.75, maxZ: 0.8 },
  { minX: -0.95, maxX: 0.95, minZ: -3.5, maxZ: -2.9 },
];

function spawnPoints(n, rng) {
  const points =
    n === 2
      ? [
          { x: -4.4, z: 0 },
          { x: 4.4, z: 0 },
        ]
      : n === 3
        ? [
            { x: -4.2, z: -2.5 },
            { x: 4.2, z: -2.5 },
            { x: 0, z: 2.7 },
          ]
        : [
            { x: -4.2, z: -2.4 },
            { x: 4.2, z: -2.4 },
            { x: -4.2, z: 2.4 },
            { x: 4.2, z: 2.4 },
          ];
  rng.shuffle(points);
  return points;
}

function steer(body, wantX, wantZ, acceleration, dt) {
  const dx = wantX - body.vx;
  const dz = wantZ - body.vz;
  const distance = Math.hypot(dx, dz);
  const change = acceleration * dt;
  if (distance <= change) {
    body.vx = wantX;
    body.vz = wantZ;
  } else if (distance > 0) {
    body.vx += (dx / distance) * change;
    body.vz += (dz / distance) * change;
  }
}

function resolveObstacle(body, box, restitution) {
  const x = clamp(body.x, box.minX, box.maxX);
  const z = clamp(body.z, box.minZ, box.maxZ);
  let dx = body.x - x;
  let dz = body.z - z;
  const d2 = dx * dx + dz * dz;
  if (d2 >= body.r * body.r) return;
  if (d2 < 1e-10) {
    const edges = [
      [Math.abs(body.x - box.minX), -1, 0],
      [Math.abs(box.maxX - body.x), 1, 0],
      [Math.abs(body.z - box.minZ), 0, -1],
      [Math.abs(box.maxZ - body.z), 0, 1],
    ].sort((a, b) => a[0] - b[0]);
    [, dx, dz] = edges[0];
    body.x += dx * body.r;
    body.z += dz * body.r;
    const vn = body.vx * dx + body.vz * dz;
    if (vn < 0) {
      body.vx -= vn * dx;
      body.vz -= vn * dz;
    }
    return;
  }
  const d = Math.sqrt(d2);
  dx /= d;
  dz /= d;
  const push = body.r - d;
  body.x += dx * push;
  body.z += dz * push;
  const vn = body.vx * dx + body.vz * dz;
  if (vn < 0) {
    body.vx -= vn * dx * (1 + restitution);
    body.vz -= vn * dz * (1 + restitution);
  }
}

export class EvrakGame {
  constructor({ players, seed = 1, rules = {} }) {
    this.rules = { ...RULES, ...rules };
    this.rng = makeRng(seed);
    this.seed = seed >>> 0;
    this.targetOffset = targetOffsetForSeed(this.seed);
    this.time = 0;
    this.fightTime = 0;
    this.steps = 0;
    this.acc = 0;
    this.phase = this.rules.readyTime > 0 ? 'ready' : 'fight';
    this.events = [];
    this.ranking = null;
    this.stats = { hits: {}, drops: {}, deliveries: {}, possessionSeconds: {} };
    this.targetIndex = this.targetAt(0);
    this.warnedTarget = -1;
    this.criticalSpawned = false;
    this.criticalDelivered = false;
    this.finished = false;

    const list = players.map((player, index) =>
      typeof player === 'object' ? { ...player } : { id: player, slot: index }
    );
    const spawns = spawnPoints(list.length, this.rng);
    this.bodies = list.map((player, index) => {
      const { x, z } = spawns[index];
      return {
        id: player.id,
        slot: player.slot ?? index,
        x,
        z,
        vx: 0,
        vz: 0,
        r: this.rules.radius,
        inX: 0,
        inZ: 0,
        faceX: index % 2 ? -1 : 1,
        faceZ: 0,
        lastHitCount: null,
        hitQueued: false,
        hitCooldown: 0,
        hitTime: 0,
        hitDone: false,
        stunTime: 0,
        score: 0,
        deliveries: 0,
        possessionSeconds: 0,
        deliveryProgress: 0,
      };
    });
    this.bodies.sort((a, b) => a.slot - b.slot);
    this.byId = new Map(this.bodies.map((body) => [idKey(body.id), body]));
    this.bag = {
      x: 0,
      z: 0,
      holderId: null,
      availableAt: this.rules.readyTime,
      critical: false,
    };
  }

  body(id) {
    return this.byId.get(idKey(id));
  }

  targetAt(seconds = this.fightTime) {
    return (
      Math.floor(Math.max(0, seconds) / this.rules.targetInterval) + this.targetOffset
    ) % DELIVERY_POINTS.length;
  }

  targetPosition(index = this.targetIndex) {
    const point = DELIVERY_POINTS[index];
    return { x: point.x, z: point.z };
  }

  setInput(id, input = {}) {
    if (this.finished) return;
    const body = this.body(id);
    if (!body) return;
    if (!input || typeof input !== 'object') input = {};
    const { x = 0, y = 0, hitCount } = input;
    let ix = num(x);
    let iy = num(y);
    const magnitude = Math.hypot(ix, iy);
    if (magnitude > 1) {
      ix /= magnitude;
      iy /= magnitude;
    } else if (magnitude < DEADZONE) {
      ix = 0;
      iy = 0;
    }
    body.inX = ix;
    body.inZ = iy === 0 ? 0 : -iy;
    if (magnitude >= DEADZONE) {
      body.faceX = ix;
      body.faceZ = -iy;
    }
    if (hitCount !== undefined) {
      const current = num(hitCount) & 255;
      if (body.lastHitCount !== null) {
        const difference = (current - body.lastHitCount) & 255;
        if (difference > 0 && difference < 32 && this.phase === 'fight') body.hitQueued = true;
      }
      body.lastHitCount = current;
    }
  }

  advance(seconds) {
    this.acc += Math.min(Math.max(num(seconds), 0), 0.25);
    let count = 0;
    while (this.acc >= STEP - 1e-9 && !this.finished) {
      this.step(STEP);
      this.acc -= STEP;
      count++;
    }
    return count;
  }

  step(dt = STEP) {
    if (this.finished) return;
    const before = this.fightTime;
    this.time += dt;
    this.steps++;
    this.fightTime = Math.max(0, this.time - this.rules.readyTime);

    if (this.phase === 'ready' && this.time + dt * 1e-8 >= this.rules.readyTime) {
      this.phase = 'fight';
      this.targetIndex = this.targetAt(0);
      this.events.push({ type: 'go', step: this.steps });
      this.events.push({ type: 'target', index: this.targetIndex, step: this.steps });
    }

    if (this.phase === 'fight') {
      this.updateTarget(before);
      this.updateCritical();
    }

    for (const body of this.bodies) this.updateBody(body, dt);
    this.resolveBodies();
    this.updateBagAndDeliveries(dt);

    if (this.phase === 'fight' && this.fightTime + dt * 1e-8 >= this.rules.timeLimit) {
      this.fightTime = this.rules.timeLimit;
      this.finish();
    }
  }

  updateTarget(previousFightTime) {
    const target = this.targetAt();
    if (target !== this.targetIndex) {
      this.targetIndex = target;
      this.events.push({ type: 'target', index: target, step: this.steps });
    }
    const intervalProgress = this.fightTime % this.rules.targetInterval;
    const intervalStart = this.fightTime - intervalProgress;
    const warningAt = this.rules.targetInterval - this.rules.targetWarning;
    if (
      this.fightTime >= intervalStart + warningAt &&
      previousFightTime < intervalStart + warningAt &&
      this.fightTime < this.rules.timeLimit
    ) {
      this.warnedTarget = this.targetAt(intervalStart + this.rules.targetInterval);
      this.events.push({ type: 'targetWarning', index: this.warnedTarget, step: this.steps });
    }
  }

  updateCritical() {
    if (!this.criticalSpawned && this.fightTime >= this.rules.criticalAt) {
      this.criticalSpawned = true;
      this.bag.critical = true;
      this.events.push({ type: 'critical', holderId: this.bag.holderId, step: this.steps });
    }
  }

  updateBody(body, dt) {
    body.hitCooldown = Math.max(0, body.hitCooldown - dt);
    body.stunTime = Math.max(0, body.stunTime - dt);
    body.hitTime = Math.max(0, body.hitTime - dt);

    if (this.phase === 'fight' && body.hitQueued && body.hitCooldown <= 0 && body.stunTime <= 0) {
      body.hitQueued = false;
      body.hitCooldown = this.rules.hitCooldown;
      body.hitTime = this.rules.hitDuration;
      body.hitDone = false;
      body.vx += body.faceX * this.rules.hitSpeed;
      body.vz += body.faceZ * this.rules.hitSpeed;
      this.events.push({ type: 'swing', id: body.id, step: this.steps });
    }

    const holding = this.bag.holderId === body.id;
    const maxSpeed = holding ? this.rules.carrierSpeed : this.rules.maxSpeed;
    const desiredX = body.stunTime > 0 ? 0 : body.inX * maxSpeed;
    const desiredZ = body.stunTime > 0 ? 0 : body.inZ * maxSpeed;
    if (body.stunTime > 0) {
      const damping = Math.exp(-this.rules.stopRate * dt);
      body.vx *= damping;
      body.vz *= damping;
    } else if (body.inX || body.inZ) {
      steer(body, desiredX, desiredZ, this.rules.acceleration, dt);
    } else {
      const damping = Math.exp(-this.rules.stopRate * dt);
      body.vx *= damping;
      body.vz *= damping;
    }

    const maxVelocity = body.hitTime > 0 ? this.rules.hitSpeed : maxSpeed;
    const velocity = Math.hypot(body.vx, body.vz);
    if (velocity > maxVelocity && velocity > 0) {
      body.vx = (body.vx / velocity) * maxVelocity;
      body.vz = (body.vz / velocity) * maxVelocity;
    }
    body.x += body.vx * dt;
    body.z += body.vz * dt;

    const halfW = this.rules.width / 2 - body.r;
    const halfD = this.rules.depth / 2 - body.r;
    if (body.x < -halfW || body.x > halfW) {
      body.x = clamp(body.x, -halfW, halfW);
      body.vx *= -0.25;
    }
    if (body.z < -halfD || body.z > halfD) {
      body.z = clamp(body.z, -halfD, halfD);
      body.vz *= -0.25;
    }
    for (const obstacle of OBSTACLES) resolveObstacle(body, obstacle, this.rules.collisionRestitution);
  }

  resolveBodies() {
    for (let i = 0; i < this.bodies.length; i++) {
      const a = this.bodies[i];
      for (let j = i + 1; j < this.bodies.length; j++) {
        const b = this.bodies[j];
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        const minDistance = a.r + b.r;
        let distance = Math.hypot(dx, dz);
        if (distance >= minDistance) continue;
        if (distance < 1e-8) {
          const angle = this.rng.next() * Math.PI * 2;
          dx = Math.cos(angle);
          dz = Math.sin(angle);
          distance = 1;
        } else {
          dx /= distance;
          dz /= distance;
        }
        const overlap = minDistance - distance;
        a.x -= dx * overlap * 0.5;
        a.z -= dz * overlap * 0.5;
        b.x += dx * overlap * 0.5;
        b.z += dz * overlap * 0.5;
        const closing = (a.vx - b.vx) * dx + (a.vz - b.vz) * dz;
        if (closing > 0) {
          const impulse = closing * (1 + this.rules.collisionRestitution) * 0.5;
          a.vx -= dx * impulse;
          a.vz -= dz * impulse;
          b.vx += dx * impulse;
          b.vz += dz * impulse;
        }
      }
    }
    if (this.phase !== 'fight') return;
    for (const attacker of this.bodies) {
      if (attacker.hitTime <= 0 || attacker.hitDone) continue;
      const targets = this.bodies
        .filter((target) => target !== attacker)
        .map((target) => {
          const dx = target.x - attacker.x;
          const dz = target.z - attacker.z;
          const distance = Math.hypot(dx, dz);
          const dot = distance > 0 ? (dx * attacker.faceX + dz * attacker.faceZ) / distance : 1;
          return { target, dx, dz, distance, dot };
        })
        .filter(({ distance, dot }) => distance <= this.rules.hitRange && dot >= this.rules.hitCone)
        .sort((a, b) => a.distance - b.distance);
      const nearest = targets[0]?.distance;
      const tied = targets.filter(({ distance }) => Math.abs(distance - nearest) < 1e-7);
      const contact = tied.length > 1 ? this.rng.shuffle(tied)[0] : tied[0];
      if (!contact) continue;
      attacker.hitDone = true;
      contact.target.stunTime = this.rules.hitStun;
      const len = contact.distance || 1;
      contact.target.vx += (contact.dx / len) * this.rules.hitKnockback;
      contact.target.vz += (contact.dz / len) * this.rules.hitKnockback;
      this.stats.hits[attacker.id] = (this.stats.hits[attacker.id] || 0) + 1;
      this.events.push({ type: 'hit', id: contact.target.id, by: attacker.id, step: this.steps });
      if (this.bag.holderId === contact.target.id) {
        this.dropBag(contact.target, 'hit');
        this.stats.drops[attacker.id] = (this.stats.drops[attacker.id] || 0) + 1;
      }
    }
  }

  updateBagAndDeliveries(dt) {
    if (this.phase !== 'fight') return;
    if (this.bag.holderId === null && this.time >= this.bag.availableAt) {
      const contenders = this.bodies
        .map((body) => ({ body, distance: Math.hypot(body.x - this.bag.x, body.z - this.bag.z) }))
        .filter(({ distance }) => distance <= this.rules.pickupRadius)
        .sort((a, b) => a.distance - b.distance);
      if (contenders.length) {
        const nearest = contenders[0].distance;
        const tied = contenders.filter(({ distance }) => Math.abs(distance - nearest) < 1e-7).map(({ body }) => body);
        const holder = tied.length > 1 ? this.rng.shuffle(tied)[0] : contenders[0].body;
        this.bag.holderId = holder.id;
        holder.deliveryProgress = 0;
        this.events.push({ type: 'pickup', id: holder.id, critical: this.bag.critical, step: this.steps });
      }
    }

    const holder = this.bag.holderId === null ? null : this.body(this.bag.holderId);
    if (!holder) return;
    holder.possessionSeconds += dt;
    this.stats.possessionSeconds[holder.id] = (this.stats.possessionSeconds[holder.id] || 0) + dt;
    const target = this.targetPosition();
    const distance = Math.hypot(holder.x - target.x, holder.z - target.z);
    if (distance <= this.rules.deliveryRadius) holder.deliveryProgress += dt;
    else holder.deliveryProgress = 0;
    if (holder.deliveryProgress < this.rules.deliveryHold) return;

    const critical = this.bag.critical;
    const points = critical ? this.rules.criticalPoints : this.rules.normalPoints;
    holder.score += points;
    holder.deliveries++;
    this.stats.deliveries[holder.id] = (this.stats.deliveries[holder.id] || 0) + 1;
    this.events.push({
      type: 'delivery',
      id: holder.id,
      targetIndex: this.targetIndex,
      targetOffset: this.targetOffset,
      points,
      critical,
      step: this.steps,
    });
    if (critical) this.criticalDelivered = true;
    this.bag.holderId = null;
    this.bag.x = target.x;
    this.bag.z = target.z;
    this.bag.availableAt = this.time + this.rules.respawnDelay;
    this.bag.critical = false;
    for (const body of this.bodies) body.deliveryProgress = 0;
  }

  dropBag(holder, reason) {
    if (!holder || this.bag.holderId !== holder.id) return;
    this.bag.holderId = null;
    this.bag.x = holder.x;
    this.bag.z = holder.z;
    this.bag.availableAt = this.time + 0.1;
    holder.deliveryProgress = 0;
    this.events.push({ type: 'drop', id: holder.id, reason, step: this.steps });
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    this.phase = 'end';
    this.ranking = this.rank();
    this.events.push({ type: 'end', ranking: this.ranking.map((group) => group.slice()), step: this.steps });
  }

  rank() {
    const sorted = this.bodies.slice().sort(
      (a, b) =>
        b.score - a.score ||
        b.deliveries - a.deliveries ||
        b.possessionSeconds - a.possessionSeconds ||
        idKey(a.id).localeCompare(idKey(b.id))
    );
    const groups = [];
    for (const body of sorted) {
      const previous = groups[groups.length - 1];
      const equal =
        previous &&
        previous.score === body.score &&
        previous.deliveries === body.deliveries &&
        Math.abs(previous.possessionSeconds - body.possessionSeconds) < STEP / 2;
      if (equal) previous.ids.push(body.id);
      else groups.push({ score: body.score, deliveries: body.deliveries, possessionSeconds: body.possessionSeconds, ids: [body.id] });
    }
    return groups.map((group) => group.ids);
  }

  drainEvents() {
    const events = this.events;
    this.events = [];
    return events;
  }

  snapshot() {
    return {
      key: 'evrak',
      phase: this.phase,
      time: this.time,
      fightTime: this.fightTime,
      steps: this.steps,
      targetIndex: this.targetIndex,
      target: this.targetPosition(),
      criticalSpawned: this.criticalSpawned,
      criticalDelivered: this.criticalDelivered,
      bag: { ...this.bag },
      players: this.bodies.map((body) => ({
        id: body.id,
        slot: body.slot,
        x: body.x,
        z: body.z,
        vx: body.vx,
        vz: body.vz,
        facingX: body.faceX,
        facingZ: body.faceZ,
        holding: body.id === this.bag.holderId,
        score: body.score,
        deliveries: body.deliveries,
        possessionSeconds: body.possessionSeconds,
        hitCooldown: body.hitCooldown,
        stunTime: body.stunTime,
        deliveryProgress: body.deliveryProgress,
      })),
      ranking: this.ranking ? this.ranking.map((group) => group.slice()) : null,
    };
  }
}

export { DELIVERY_POINTS, OBSTACLES };
