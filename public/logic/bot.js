// A simple bot for Asansör Kavgası. It plays through the same input as a phone (stick and
// press counter), so a bot match tests exactly what players will use.
// Plan: stay off shaking tiles and edges, get between a rival and the middle, shove outward.

import { makeRng } from './rng.js';

export class Bot {
  /** skill 0..1: reaction time, aim and how often it dares to shove. */
  constructor(game, id, { seed = 1, skill = 0.6 } = {}) {
    this.game = game;
    this.id = id;
    this.rng = makeRng(seed);
    this.skill = skill;
    this.count = 0;
    this.wait = 0;
    this.wander = this.rng.range(-1, 1);
    this.out = { x: 0, y: 0, hitCount: 0 };
    const me = game.body(id);
    this.home = me ? { x: me.x, z: me.z } : { x: 0, z: 0 };
  }

  /** Returns the stick and counter to feed to game.setInput. */
  update(dt) {
    this.wait -= dt;
    if (this.wait > 0) return this.out;
    const { game: g, rng, skill } = this;
    this.wait = 0.08 + (1 - skill) * 0.22 * rng.next();
    const me = g.body(this.id);
    if (!me || me.state !== 'stand') return (this.out = { x: 0, y: 0, hitCount: this.count });

    const mid = g.safeCenter();
    const toward = (x, z) => [x - me.x, z - me.z];
    const ahead = (dx, dz, dist) => {
      const l = Math.hypot(dx, dz) || 1;
      return g.safeAt(me.x + (dx / l) * dist, me.z + (dz / l) * dist);
    };

    if (g.phase === 'ready') {
      // Countdown: shuffle about near the start spot, like a player finding their character.
      this.wander += rng.range(-0.8, 0.8);
      const far = Math.hypot(me.x - this.home.x, me.z - this.home.z) > 0.45;
      const [hx, hz] = toward(this.home.x, this.home.z);
      const a = far ? Math.atan2(hx, hz) : this.wander * 2;
      return (this.out = { x: Math.sin(a) * 0.4, y: -Math.cos(a) * 0.4, hitCount: this.count });
    }

    let [wx, wz] = [0, 0];
    let target = null;
    let best = Infinity;
    for (const o of g.bodies) {
      if (o === me || o.state !== 'stand') continue;
      const d = Math.hypot(o.x - me.x, o.z - me.z);
      if (d < best) {
        best = d;
        target = o;
      }
    }

    if (!g.safeAt(me.x, me.z) || !ahead(me.vx, me.vz, 0.75)) {
      [wx, wz] = toward(mid.x, mid.z);
    } else if (target) {
      // Stand between the rival and the middle, then shove it outward.
      const ox = target.x - mid.x;
      const oz = target.z - mid.z;
      const ol = Math.hypot(ox, oz) || 1;
      const ax = target.x - (ox / ol) * 0.95;
      const az = target.z - (oz / ol) * 0.95;
      if (g.phase === 'fight' && best < 1.7 && me.cooldown <= 0 && rng.next() < 0.3 + 0.5 * skill) {
        const miss = (1 - skill) * 0.5 * rng.range(-1, 1);
        const a = Math.atan2(target.x - me.x, target.z - me.z) + miss;
        [wx, wz] = [Math.sin(a), Math.cos(a)];
        this.count = (this.count + 1) & 255;
      } else {
        [wx, wz] = toward(ax, az);
        if (!ahead(wx, wz, 0.75)) [wx, wz] = toward(mid.x, mid.z);
      }
    } else {
      [wx, wz] = toward(mid.x, mid.z);
    }

    // A little wobble so bots do not move like rails.
    this.wander += rng.range(-0.4, 0.4);
    this.wander = Math.max(-1, Math.min(1, this.wander));
    const l = Math.hypot(wx, wz);
    if (l > 1e-6) {
      const a = Math.atan2(wx, wz) + this.wander * (1 - skill) * 0.5;
      const speed = Math.min(1, l * 2);
      wx = Math.sin(a) * speed;
      wz = Math.cos(a) * speed;
    }
    return (this.out = { x: wx, y: -wz, hitCount: this.count });
  }
}
