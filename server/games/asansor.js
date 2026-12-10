'use strict';
// Mini-game 3: "Asansör Kavgası". Real-time 1D shoving on an elevator floor
// that keeps shrinking. Whoever falls off is out and becomes a gossip.

const { rankGroups } = require('../util');

const R = 40; // body radius in floor units
const HW0 = 470; // starting half width of the floor
const HW_MIN = 70;
const ACC = 1600;
const MAXV = 300;
const FRICTION = 6;
const DASH = 720;
const DASH_T = 0.22;
const SHOVE_CD = 0.9;
const KNOCK = 520;
const RESTITUTION = 0.6;
const TICK_MS = 33;

class Asansor {
  constructor(room, round) {
    this.room = room;
    this.round = round;
    this.sub = 'countdown';
    this.endsAt = 0;
    this.timer = null;
    this.ticker = null;
    this.stats = { pushOuts: {} };
    const n = room.players.length;
    this.bodies = new Map(
      room.players.map((p, i) => {
        const x = n === 1 ? 0 : -HW0 * 0.6 + (HW0 * 1.2 * i) / (n - 1);
        return [
          p.id,
          { x, vx: 0, dir: 0, facing: x <= 0 ? 1 : -1, cd: 0, dashT: 0, alive: true, fellAt: 0, hitBy: null, hitAt: 0 },
        ];
      })
    );
    this.hw = HW0;
  }

  start() {
    this.schedule(this.room.ms(3500), () => this.go());
    this.room.markDirty();
  }

  schedule(ms, fn) {
    clearTimeout(this.timer);
    this.endsAt = Date.now() + ms;
    this.timer = setTimeout(fn, ms);
  }

  isAlive(pid) {
    const b = this.bodies.get(pid);
    return !!b && b.alive;
  }

  canSplash(pid) {
    return (this.sub === 'countdown' || this.sub === 'fight') && this.isAlive(pid);
  }

  go() {
    this.sub = 'fight';
    this.t0 = Date.now();
    this.lastStep = this.t0;
    this.shrinkMs = this.room.ms(30000);
    this.collapseMs = this.room.ms(6000);
    this.endsAt = this.t0 + this.shrinkMs + this.collapseMs;
    clearInterval(this.ticker);
    this.ticker = setInterval(() => this.step(), TICK_MS);
    this.room.markDirty();
  }

  halfWidth(now) {
    const t = now - this.t0;
    if (t <= this.shrinkMs) return HW0 - ((HW0 - HW_MIN) * t) / this.shrinkMs;
    return Math.max(0, HW_MIN * (1 - (t - this.shrinkMs) / this.collapseMs));
  }

  onInput(p, msg) {
    const b = this.bodies.get(p.id);
    if (!b || !b.alive) return;
    if (msg.a === 'move') {
      const d = Number(msg.dir);
      b.dir = d > 0 ? 1 : d < 0 ? -1 : 0;
      if (b.dir) b.facing = b.dir;
    } else if (msg.a === 'shove' && this.sub === 'fight' && b.cd <= 0) {
      b.vx += b.facing * DASH;
      b.dashT = DASH_T;
      b.cd = SHOVE_CD;
    }
  }

  step() {
    const now = Date.now();
    const dt = Math.min(0.05, (now - this.lastStep) / 1000);
    this.lastStep = now;
    this.hw = this.halfWidth(now);
    const alive = [...this.bodies.entries()].filter(([, b]) => b.alive);

    for (const [, b] of alive) {
      if (b.dir) {
        b.vx += b.dir * ACC * dt;
        if (b.dashT <= 0) b.vx = Math.max(-MAXV, Math.min(MAXV, b.vx));
      } else {
        b.vx *= Math.exp(-FRICTION * dt);
      }
      if (b.dashT > 0) b.dashT = Math.max(0, b.dashT - dt);
      else if (Math.abs(b.vx) > MAXV) b.vx *= Math.exp(-FRICTION * 0.6 * dt);
      b.cd = Math.max(0, b.cd - dt);
      b.x += b.vx * dt;
    }

    for (let pass = 0; pass < 3; pass++) {
      alive.sort((a, b) => a[1].x - b[1].x);
      for (let i = 0; i + 1 < alive.length; i++) {
        const [ida, a] = alive[i];
        const [idb, b] = alive[i + 1];
        const d = b.x - a.x;
        if (d >= 2 * R) continue;
        const overlap = 2 * R - d;
        a.x -= overlap / 2;
        b.x += overlap / 2;
        if (a.vx > b.vx) {
          const va = a.vx;
          const vb = b.vx;
          a.vx = (va + vb) / 2 - (RESTITUTION * (va - vb)) / 2;
          b.vx = (va + vb) / 2 + (RESTITUTION * (va - vb)) / 2;
          // Net momentum tells who did the pushing.
          if (va + vb > 0) {
            b.hitBy = ida;
            b.hitAt = now;
          } else {
            a.hitBy = idb;
            a.hitAt = now;
          }
        }
        if (a.dashT > 0 && a.facing > 0) {
          b.vx += KNOCK;
          a.vx *= 0.3;
          a.dashT = 0;
          b.hitBy = ida;
          b.hitAt = now;
        }
        if (b.dashT > 0 && b.facing < 0) {
          a.vx -= KNOCK;
          b.vx *= 0.3;
          b.dashT = 0;
          a.hitBy = idb;
          a.hitAt = now;
        }
      }
    }

    for (const [id, b] of alive) {
      if (Math.abs(b.x) <= this.hw) continue;
      b.alive = false;
      b.fellAt = now;
      b.dir = 0;
      const p = this.room.player(id);
      if (b.hitBy && now - b.hitAt < 2500) {
        this.stats.pushOuts[b.hitBy] = (this.stats.pushOuts[b.hitBy] || 0) + 1;
        const pusher = this.room.player(b.hitBy);
        if (pusher) pusher.stats.pushOuts++;
      }
      this.room.eliminate(id);
      this.room.pushNews(`🛗 ${p.name} asansörden düştü!`);
    }

    this.room.sendTv({ t: 'tick', g: 'asansor', hw: Math.round(this.hw), ps: this.snapshot() });

    const left = [...this.bodies.values()].filter((b) => b.alive).length;
    if (left <= 1 || this.hw <= 0) this.end();
  }

  snapshot() {
    return this.room.players.map((p) => {
      const b = this.bodies.get(p.id);
      return [p.id, Math.round(b.x), b.alive ? 1 : 0, b.dashT > 0 ? 1 : 0, b.facing];
    });
  }

  end() {
    if (this.sub === 'end') return;
    clearInterval(this.ticker);
    this.ticker = null;
    this.sub = 'end';
    this.schedule(this.room.ms(3000), () => this.finish());
    this.room.markDirty();
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    const ranking = rankGroups(this.room.players, (p) => {
      const b = this.bodies.get(p.id);
      return [b.alive ? 1 : 0, b.alive ? 0 : b.fellAt];
    }).map((g) => g.map((p) => p.id));
    this.room.finishGame({ ranking, stats: this.stats });
  }

  tvState() {
    return {
      key: 'asansor',
      sub: this.sub,
      hw: Math.round(this.hw),
      hw0: HW0,
      radius: R,
      ps: this.snapshot(),
    };
  }

  phoneView(p) {
    const b = this.bodies.get(p.id);
    return {
      screen: 'asansor',
      sub: this.sub,
      out: !b.alive,
      aliveCount: [...this.bodies.values()].filter((x) => x.alive).length,
    };
  }

  dispose() {
    clearTimeout(this.timer);
    clearInterval(this.ticker);
  }
}

module.exports = {
  key: 'asansor',
  title: 'Asansör Kavgası',
  icon: '🛗',
  scored: true,
  gossip: true,
  aliveSabotage: false,
  mult: 1.5,
  short: 'Asansör',
  guide: {
    goal: 'Asansörde ayakta kalan son kişi ol.',
    steps: [
      ['↔️', 'Telefondaki ◀ ▶ düğmelerine basılı tutarak sağa sola yürü.'],
      ['💥', 'OMUZ AT düğmesiyle yanındaki rakibini it.'],
      ['⚠️', 'Zemin gittikçe daralır. Kenardan düşen elenir.'],
    ],
    win: 'En son ayakta kalan 1. olur. Bu bölümde ödüller 1,5 kat!',
    extra: [
      'Elenen dedikoducu olur: kazananı tahmin eder (bilirse +150₺) ve ayaktakilerin telefonuna kahve döker.',
    ],
  },
  create: (room, round) => new Asansor(room, round),
};
