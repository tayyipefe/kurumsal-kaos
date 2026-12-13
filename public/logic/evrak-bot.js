// Bots for Evrak Kapışması. They play through the same input as a phone (stick and press
// counter), so a bot match tests exactly what players will use. Used by the tests and by
// tools/evrak-bot-raporu.js; bot results are not a human playtest.
//
// Strategies (so the report does not measure one play style against itself):
//   kisa    : takes the short route through the middle gate with the sliding panel
//   guvenli : takes the long, safe side corridor
//   avci    : hunts whoever carries the case and tries to knock it loose
//   bekci   : waits at the active archive and shoves carriers who come in

import { makeRng } from './rng.js';

export const STRATEGIES = ['kisa', 'guvenli', 'avci', 'bekci'];

export class EvrakBot {
  constructor(game, id, { seed = 1, skill = 0.6, strategy = 'kisa' } = {}) {
    this.game = game;
    this.id = id;
    this.rng = makeRng(seed);
    this.skill = skill;
    this.strategy = strategy;
    this.count = 0;
    this.wait = 0;
    this.out = { x: 0, y: 0, hitCount: 0 };
    this.stuckT = 0;
    this.sideT = 0;
    this.sideDir = 1;
    this.lastX = 0;
    this.lastZ = 0;
    this.checkT = 0;
  }

  update(dt) {
    this.wait -= dt;
    this.sideT = Math.max(0, this.sideT - dt);
    if (this.wait > 0) return this.out;
    const { game: g, rng, skill } = this;
    const step = 0.06 + (1 - skill) * 0.2 * rng.next();
    this.wait = step;
    const me = g.body(this.id);
    if (!me || g.phase === 'end') return (this.out = { x: 0, y: 0, hitCount: this.count });
    if (g.phase === 'ready') return this.stick(0, 0);

    // Stuck against a desk or the glass: step sideways for a moment.
    this.checkT += step;
    if (this.checkT >= 0.5) {
      const moved = Math.hypot(me.x - this.lastX, me.z - this.lastZ);
      if (moved < 0.12 && (this.out.x || this.out.y) && me.stunT <= 0) {
        this.sideT = 0.45;
        this.sideDir = rng.next() < 0.5 ? -1 : 1;
      }
      this.lastX = me.x;
      this.lastZ = me.z;
      this.checkT = 0;
    }

    const c = g.case;
    const mine = c.state === 'held' && c.holder === this.id;
    const holder = c.state === 'held' ? g.body(c.holder) : null;
    const zone = g.arena.zones[g.zone];
    const nextZone = g.nextZone >= 0 ? g.arena.zones[g.nextZone] : null;

    // Shove: a carrier within reach, or (for the hunters) anyone in the way near the case.
    if (!mine && me.cooldown <= 0 && me.stunT <= 0) {
      let target = null;
      if (holder && Math.hypot(holder.x - me.x, holder.z - me.z) < 1.5) target = holder;
      else if (this.strategy === 'avci' && c.state === 'idle') {
        for (const o of g.bodies) {
          if (o === me) continue;
          const d = Math.hypot(o.x - me.x, o.z - me.z);
          if (d < 1.1 && Math.hypot(o.x - c.x, o.z - c.z) < Math.hypot(me.x - c.x, me.z - c.z)) target = o;
        }
      }
      if (target && rng.next() < 0.35 + 0.5 * skill) {
        const miss = (1 - skill) * 0.6 * rng.range(-1, 1);
        const a = Math.atan2(target.x - me.x, target.z - me.z) + miss;
        this.count = (this.count + 1) & 255;
        return this.stick(Math.sin(a), Math.cos(a));
      }
    }

    // A rival winding up a move toward me: step aside (better players see it more often).
    for (const o of g.bodies) {
      if (o === me || o.windT <= 0 || o.aimedAt !== this.id) continue;
      if (rng.next() < skill * 0.7) {
        const s = rng.next() < 0.5 ? -1 : 1;
        return this.stick(-o.dashZ * s, o.dashX * s);
      }
    }

    let tx;
    let tz;
    if (mine) {
      // Carry to the active archive; if the next one is already announced and closer, go there.
      const goal = nextZone && Math.hypot(nextZone.x - me.x, nextZone.z - me.z) < Math.hypot(zone.x - me.x, zone.z - me.z) * 0.7 ? nextZone : zone;
      [tx, tz] = this.route(me, goal.x, goal.z);
    } else if (c.state === 'idle') {
      [tx, tz] = this.route(me, c.x, c.z);
    } else if (holder) {
      if (this.strategy === 'bekci' || (this.strategy !== 'avci' && Math.hypot(holder.x - me.x, holder.z - me.z) > 4)) {
        // Wait between the carrier and the archive.
        const gx = zone.x + (holder.x - zone.x) * 0.25;
        const gz = zone.z + (holder.z - zone.z) * 0.25;
        [tx, tz] = this.route(me, gx, gz);
      } else {
        [tx, tz] = this.route(me, holder.x, holder.z);
      }
    } else {
      const s = g.arena.caseSpawn;
      [tx, tz] = this.route(me, s.x, s.z);
    }
    let wx = tx - me.x;
    let wz = tz - me.z;
    const l = Math.hypot(wx, wz);
    if (l < 0.15) return this.stick(0, 0);
    wx /= l;
    wz /= l;
    if (this.sideT > 0) {
      const sx = -wz * this.sideDir;
      const sz = wx * this.sideDir;
      wx = sx * 0.8 + wx * 0.2;
      wz = sz * 0.8 + wz * 0.2;
    }
    const wobble = (1 - skill) * 0.25 * rng.range(-1, 1);
    const a = Math.atan2(wx, wz) + wobble;
    return this.stick(Math.sin(a), Math.cos(a));
  }

  /** The next point to walk to on the way to (tx, tz), crossing the glass wall by a route. */
  route(me, tx, tz) {
    const A = this.game.arena;
    const front = (z) => z > A.wallZ;
    if (front(me.z) === front(tz)) return [tx, tz];
    const side = front(me.z) ? 1 : -1;
    let cx;
    const panel = this.game.panel;
    const gateX = panel.x > 0 ? (-A.gapHalf + panel.x - A.panelHalf) / 2 : (A.gapHalf + panel.x + A.panelHalf) / 2;
    const corrX = me.x + tx < 0 ? A.corridors[0] : A.corridors[1];
    if (this.strategy === 'kisa') cx = gateX;
    else if (this.strategy === 'guvenli') cx = corrX;
    else cx = Math.abs(me.x - gateX) + Math.abs(tx - gateX) <= Math.abs(me.x - corrX) + Math.abs(tx - corrX) + 2 ? gateX : corrX;
    const approachZ = A.wallZ + side * 0.9;
    if (Math.abs(me.x - cx) > 0.35 && Math.abs(me.z - A.wallZ) > 0.5) return [cx, approachZ];
    return [cx, A.wallZ - side * 1.0];
  }

  /** World direction to phone stick: x right, y forward (= -z). */
  stick(wx, wz) {
    return (this.out = { x: wx, y: -wz, hitCount: this.count });
  }
}
