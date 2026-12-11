// Top-down push physics for upright characters. Every body is a circle on the floor (x, z in
// meters), which is how a standing capsule looks from above. No ragdolls and no engine:
// plain functions on plain objects { x, z, vx, vz, r, mass }, so the TV and the Node tests
// run the same code.

/** Moves the velocity toward (wantX, wantZ), changing it by at most accel * dt. */
export function steer(b, wantX, wantZ, accel, dt) {
  const dx = wantX - b.vx;
  const dz = wantZ - b.vz;
  const d = Math.hypot(dx, dz);
  const max = accel * dt;
  if (d <= max) {
    b.vx = wantX;
    b.vz = wantZ;
  } else {
    b.vx += (dx / d) * max;
    b.vz += (dz / d) * max;
  }
}

/** Exponential slow-down: rate 1/s, frame-rate independent. */
export function damp(b, rate, dt) {
  const k = Math.exp(-rate * dt);
  b.vx *= k;
  b.vz *= k;
}

export function integrate(b, dt) {
  b.x += b.vx * dt;
  b.z += b.vz * dt;
}

/**
 * Pushes overlapping circles apart and bounces their velocities along the contact normal
 * (equal and opposite impulses, so momentum is kept).
 * onContact(a, b, nx, nz, closing) runs for each touching pair with the normal pointing from
 * a to b and the closing speed (> 0 when they move into each other). If it returns true it
 * has set the velocities itself and the bounce is skipped.
 */
export function collide(bodies, restitution, onContact) {
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      let dx = b.x - a.x;
      let dz = b.z - a.z;
      const min = a.r + b.r;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      let d = Math.sqrt(d2);
      if (d < 1e-6) {
        // Exactly on top of each other: any fixed direction will do.
        dx = 1;
        dz = 0;
        d = 0;
      }
      const nx = d ? dx / d : 1;
      const nz = d ? dz / d : 0;
      const wa = 1 / a.mass;
      const wb = 1 / b.mass;
      const w = wa + wb;
      const push = (min - d) / w;
      a.x -= nx * push * wa;
      a.z -= nz * push * wa;
      b.x += nx * push * wb;
      b.z += nz * push * wb;
      const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (onContact && onContact(a, b, nx, nz, closing)) continue;
      if (closing <= 0) continue;
      const jn = ((1 + restitution) * closing) / w;
      a.vx -= nx * jn * wa;
      a.vz -= nz * jn * wa;
      b.vx += nx * jn * wb;
      b.vz += nz * jn * wb;
    }
  }
}
