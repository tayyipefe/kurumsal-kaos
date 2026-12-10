'use strict';
// Mini-game 1: "Kahve Krizi". Hold the button to pour coffee, release as close
// to the target line as possible. Overflowing knocks you out (you become a
// gossip who can bet and splash coffee on other phones).

const { rankGroups, clamp } = require('../util');

const CUPS = [{ period: 2600 }, { period: 2100 }, { period: 1700 }];
// How far (ms) the phone's own pour time may differ from the server's measurement.
const POUR_TRUST_MS = 200;

class Kahve {
  constructor(room, round) {
    this.room = room;
    this.round = round;
    this.cupIdx = -1;
    this.sub = 'ready';
    this.endsAt = 0;
    this.target = 0;
    this.period = 1;
    this.timer = null;
    this.ticker = null;
    this.stats = { exact: {} };
    this.state = new Map(
      room.players.map((p) => [p.id, { total: 0, cups: [], pourStart: 0, fill: 0, done: false, outCup: -1 }])
    );
  }

  start() {
    this.nextCup();
  }

  isAlive(pid) {
    return !this.round.out.has(pid);
  }

  canSplash(pid) {
    return (this.sub === 'ready' || this.sub === 'pour') && this.isAlive(pid);
  }

  alivePlayers() {
    return this.room.players.filter((p) => this.isAlive(p.id));
  }

  fillFor(ms) {
    const x = Math.max(0, ms) / this.period;
    return 100 * Math.pow(x, 1.2);
  }

  schedule(ms, fn) {
    clearTimeout(this.timer);
    this.endsAt = Date.now() + ms;
    this.timer = setTimeout(fn, ms);
  }

  nextCup() {
    this.cupIdx++;
    const alive = this.alivePlayers();
    if (this.cupIdx >= CUPS.length || alive.length === 0 || (alive.length === 1 && this.room.players.length > 1)) {
      this.finish();
      return;
    }
    this.target = Math.round(45 + this.room.rng() * 45);
    this.period = this.room.ms(CUPS[this.cupIdx].period);
    for (const s of this.state.values()) {
      s.fill = 0;
      s.done = false;
      s.pourStart = 0;
    }
    this.sub = 'ready';
    this.schedule(this.room.ms(3000), () => this.startPour());
    this.room.markDirty();
  }

  startPour() {
    this.sub = 'pour';
    this.schedule(this.room.ms(7000), () => this.endPour());
    clearInterval(this.ticker);
    this.ticker = setInterval(() => this.tick(), 60);
    this.room.markDirty();
  }

  tick() {
    const now = Date.now();
    for (const [pid, s] of this.state) {
      if (s.pourStart && now - s.pourStart > this.period + this.room.ms(250)) {
        this.stopPour(pid, now - s.pourStart);
      }
    }
    this.room.markDirty();
  }

  stopPour(pid, ms) {
    const s = this.state.get(pid);
    s.fill = this.fillFor(ms);
    s.pourStart = 0;
    s.done = true;
    this.room.markDirty();
    const waiting = this.alivePlayers().filter((p) => p.connected && !this.state.get(p.id).done);
    if (waiting.length === 0) this.schedule(this.room.ms(600), () => this.endPour());
  }

  onInput(p, msg) {
    if (this.sub !== 'pour' || !this.isAlive(p.id)) return;
    const s = this.state.get(p.id);
    if (!s || s.done) return;
    if (msg.a === 'pourStart' && !s.pourStart) {
      s.pourStart = Date.now();
      this.room.markDirty();
    } else if (msg.a === 'pourStop' && s.pourStart) {
      // The phone's own stopwatch removes Wi-Fi jitter from the pour, but it is only
      // believed close to what the server measured, so an edited page cannot pick its fill.
      const serverMs = Date.now() - s.pourStart;
      const slack = this.room.ms(POUR_TRUST_MS);
      const ms = Number.isFinite(msg.ms) ? clamp(msg.ms, Math.max(0, serverMs - slack), serverMs + slack) : serverMs;
      this.stopPour(p.id, ms);
    }
  }

  endPour() {
    if (this.sub !== 'pour') return;
    clearInterval(this.ticker);
    this.ticker = null;
    const now = Date.now();
    for (const p of this.alivePlayers()) {
      const s = this.state.get(p.id);
      if (s.pourStart) {
        s.fill = this.fillFor(now - s.pourStart);
        s.pourStart = 0;
        s.done = true;
      }
      const over = s.fill > 100;
      const diff = Math.abs(s.fill - this.target);
      const pts = over ? 0 : Math.max(0, Math.round(100 - 3 * diff));
      if (!over && s.done && diff <= 3) this.stats.exact[p.id] = (this.stats.exact[p.id] || 0) + 1;
      s.cups.push({ fill: Math.round(s.fill), pts, over });
      s.total += pts;
      if (over) {
        s.outCup = this.cupIdx;
        this.room.eliminate(p.id);
        this.room.pushNews(`💥 ${p.name} bardağı taşırdı ve elendi!`);
      }
    }
    this.sub = 'score';
    this.schedule(this.room.ms(4000), () => this.nextCup());
    this.room.markDirty();
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    const alive = this.alivePlayers();
    const out = this.room.players.filter((p) => !this.isAlive(p.id));
    const ranking = [
      ...rankGroups(alive, (p) => [this.state.get(p.id).total]),
      ...rankGroups(out, (p) => [this.state.get(p.id).outCup, this.state.get(p.id).total]),
    ].map((g) => g.map((p) => p.id));
    this.room.finishGame({ ranking, stats: this.stats });
  }

  tvState() {
    const now = Date.now();
    return {
      key: 'kahve',
      sub: this.sub,
      cup: this.cupIdx + 1,
      cups: CUPS.length,
      target: this.target,
      players: this.room.players.map((p) => {
        const s = this.state.get(p.id);
        const live = s.pourStart ? Math.min(110, this.fillFor(now - s.pourStart)) : s.fill;
        const last = s.cups.length === this.cupIdx + 1 ? s.cups[this.cupIdx] : null;
        return {
          id: p.id,
          fill: Math.round(live * 10) / 10,
          pouring: !!s.pourStart,
          done: s.done,
          total: s.total,
          last,
          out: !this.isAlive(p.id),
        };
      }),
    };
  }

  phoneView(p) {
    const s = this.state.get(p.id);
    const last = s.cups.length === this.cupIdx + 1 ? s.cups[this.cupIdx] : null;
    return {
      screen: 'kahve',
      sub: this.sub,
      cup: this.cupIdx + 1,
      cups: CUPS.length,
      out: !this.isAlive(p.id),
      done: s.done,
      total: s.total,
      last,
    };
  }

  dispose() {
    clearTimeout(this.timer);
    clearInterval(this.ticker);
  }
}

module.exports = {
  key: 'kahve',
  title: 'Kahve Krizi',
  icon: '☕',
  scored: true,
  gossip: true,
  aliveSabotage: true,
  mult: 1,
  short: 'Kahve Krizi',
  // How-to card shown on the TV and the phones before the round (and behind the phone's ❓ button).
  guide: {
    goal: 'Bardağını kırmızı çizgiye kadar doldur. Taşırma!',
    steps: [
      ['👆', "Telefondaki büyük düğmeye BASILI TUT: TV'deki bardağına kahve akar."],
      ['✋', 'Kahve kırmızı çizgiye gelince parmağını ÇEK.'],
      ['💥', 'Çizgiyi geçip bardağı taşıran elenir.'],
    ],
    win: 'Çizgiye en yakın duran en çok puanı alır. 3 bardak var, puanı en yüksek olan 1. olur.',
    extra: [
      'Herkesin 1 sabotaj hakkı var: bir rakibinin telefonuna kahve dökersin, o da parmağıyla silmek zorunda kalır.',
      'Elenen oyundan çıkmaz, dedikoducu olur: kimin kazanacağını tahmin eder (bilirse +150₺) ve rakiplere kahve döker.',
    ],
  },
  create: (room, round) => new Kahve(room, round),
};
