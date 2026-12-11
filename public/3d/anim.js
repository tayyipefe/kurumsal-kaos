// Cartoon motion for a character rig: squash and stretch on a spring, jump, push, waddle walk,
// blinking and small idle extras (propellers, steam, screen glow). Visual only: game rules
// and physics live in their own module and never read anything from here.

const SPRING_K = 240;
const SPRING_DAMP = 11;
const GRAVITY = 17;

export class Puppet {
  constructor(character, seed = 0) {
    this.ch = character;
    this.seed = seed;
    this.s = 1; // squash: 1 rest, < 1 squashed, > 1 stretched
    this.sv = 0;
    this.y = 0;
    this.vy = 0;
    this.air = false;
    this.crouch = 0;
    this.pushT = -1;
    this.walk = 0; // 0..1 blend
    this.walking = false;
    this.phase = seed * 1.7;
    this.blinkIn = 1.5 + (seed % 4) * 0.7;
    this.blinkT = 0;
    this.extSquash = 1; // squash from the game rules (public/logic/squash.js), multiplied in
    this.flail = false; // arms up, as when falling
    this.dizzy = 0; // 0..1 wobble while stunned
  }

  setSquash(y) {
    this.extSquash = y;
  }

  /** Short crouch, then a hop with stretch in the air and a squash on landing. */
  jump(delay = 0) {
    if (this.air || this.crouch > 0) return;
    this.crouch = 0.12 + delay;
  }

  /** A shove: arms thrust forward, body leans in, a quick squash. */
  push() {
    this.pushT = 0;
    this.sv -= 2.5;
  }

  setWalking(on) {
    this.walking = on;
  }

  update(dt, t) {
    const rig = this.ch.rig;
    let target = 1 + 0.022 * Math.sin(t * 2.4 + this.seed);

    if (this.crouch > 0) {
      this.crouch -= dt;
      if (this.crouch < 0.12) target = 0.74;
      if (this.crouch <= 0) {
        this.air = true;
        this.vy = 5.4;
        this.sv += 7;
      }
    }
    if (this.air) {
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      target = this.vy > 0 ? 1.14 : 1.02;
      if (this.y <= 0) {
        this.y = 0;
        this.air = false;
        this.sv -= 7.5;
      }
    }

    this.sv += (SPRING_K * (target - this.s) - SPRING_DAMP * this.sv) * dt;
    this.s = Math.min(1.45, Math.max(0.6, this.s + this.sv * dt));
    const total = Math.min(1.5, Math.max(0.55, this.s * this.extSquash));
    const side = 1 / Math.sqrt(total);

    this.walk += ((this.walking ? 1 : 0) - this.walk) * Math.min(1, dt * 6);
    this.phase += dt * 10 * this.walk;
    const step = Math.sin(this.phase);
    const bob = this.air ? 0 : Math.abs(step) * 0.07 * this.walk;

    rig.squash.scale.set(side, total, side);
    rig.squash.position.y = this.y + bob;

    let push = 0;
    if (this.pushT >= 0) {
      this.pushT += dt;
      const p = this.pushT;
      push = p < 0.07 ? p / 0.07 : p < 0.2 ? 1 : Math.max(0, 1 - (p - 0.2) / 0.25);
      if (p > 0.45) this.pushT = -1;
    }

    rig.body.rotation.x = push * 0.3 + (this.air ? -0.08 : 0.06 * this.walk);
    rig.body.rotation.z = step * 0.08 * this.walk + Math.sin(t * 13 + this.seed) * 0.16 * this.dizzy;
    const up = this.air || this.flail;
    for (const arm of rig.arms) {
      const s = arm.userData.side;
      const swing = -step * s * 0.6 * this.walk;
      const flail = up ? -0.9 + (this.flail ? Math.sin(t * 18 + s) * 0.5 : 0) : 0;
      arm.rotation.x = swing * (1 - push) - push * 1.5 + flail * 0.4;
      arm.rotation.z = s * (0.32 + (up ? 0.7 : 0) + 0.05 * Math.sin(t * 2 + this.seed + s)) * (1 - push * 0.7);
    }
    rig.legs.forEach((leg, i) => {
      leg.rotation.x = (i ? 1 : -1) * step * 0.7 * this.walk + (this.air ? (i ? 0.35 : -0.2) : 0);
    });

    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blinkT = 0.13;
      this.blinkIn = 2.2 + ((this.seed * 7.3 + t) % 3);
    }
    if (rig.eyes) {
      this.blinkT -= dt;
      rig.eyes.scale.y = this.blinkT > 0 ? 0.12 : 1;
    }

    for (const sp of rig.spin) sp.obj.rotation.y += sp.speed * (1 + this.walk * 1.5 + (this.air ? 2 : 0)) * dt;
    rig.steam.forEach((puff, i) => {
      const k = (t * 0.5 + i / rig.steam.length + this.seed * 0.1) % 1;
      puff.position.y = 0.95 + k * 0.55;
      puff.position.x = -0.12 + i * 0.12 + Math.sin(t * 2 + i) * 0.05;
      const sc = Math.sin(k * Math.PI) * 1.1;
      puff.scale.setScalar(Math.max(0.01, sc));
    });
  }
}
