// Squash and stretch as a damped spring around 1. A kick sets it moving: negative squashes
// (shorter, wider), positive stretches (taller, thinner). The body keeps its volume:
// y * xz * xz is always 1. Same spring as the look test puppets (public/3d/anim.js).

export const SQUASH = { stiffness: 240, damping: 11, min: 0.62, max: 1.42 };

export class Squash {
  constructor() {
    this.s = 0;
    this.v = 0;
  }

  /** Adds speed to the spring, in "scale per second". */
  kick(speed) {
    this.v += speed;
  }

  step(dt) {
    this.v += (-SQUASH.stiffness * this.s - SQUASH.damping * this.v) * dt;
    this.s += this.v * dt;
    const lo = SQUASH.min - 1;
    const hi = SQUASH.max - 1;
    if (this.s < lo) {
      this.s = lo;
      if (this.v < 0) this.v = 0;
    } else if (this.s > hi) {
      this.s = hi;
      if (this.v > 0) this.v = 0;
    }
  }

  /** Height scale. */
  get y() {
    return 1 + this.s;
  }

  /** Width and depth scale that keeps the volume. */
  get xz() {
    return 1 / Math.sqrt(1 + this.s);
  }

  get resting() {
    return Math.abs(this.s) < 0.004 && Math.abs(this.v) < 0.06;
  }
}
