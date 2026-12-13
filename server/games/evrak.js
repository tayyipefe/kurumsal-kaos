'use strict';
// Mini-game: "Evrak Kapışması" (3D: the scene is public/3d/evrak-scene.js, the TV screen
// public/tv-evrak.js, the phone controller SCREENS.evrak in public/phone.js).
// The TV runs the live match: the rules in public/logic/evrak-kapismasi.js, driven by the
// phones' live input frames that room.onPhoneBinary relays. This side is the director's
// part: it keeps the score from the lead TV's reports, checks them, and gives the ranking.
//
// Only the lead TV (the first one connected) reports. If it goes away mid-match, the match
// number goes up and the next TV starts a fresh match; points already delivered are kept.
// Reports carry the match number, so a late report from an old match is ignored.

const { rankGroups } = require('../util');
const { SHAPES, assignShapes } = require('./asansor');

// readyTime + duration (RULES in public/logic/evrak-kapismasi.js; test/evrak-tv.test.js keeps
// the two in step). A match no TV reports ends this much later.
const MATCH_MS = (3 + 60) * 1000;
const GRACE_MS = 15000;
const END_SHOW_MS = 4500;
const NORMAL_POINTS = 1;
const CRITICAL_POINTS = 5; // 3 + 2, and nothing on top
// Seat number, symbol and color go together (SHAPE_GLYPHS in public/3d/marker.js).
const SYMBOLS = ['●', '■', '▲', '◆'];

class Evrak {
  constructor(room, round) {
    this.room = room;
    this.round = round;
    this.sub = 'ready';
    this.seed = Math.floor(room.rng() * 0x7fffffff);
    this.match = 1;
    const shapes = assignShapes(room.players);
    this.roster = room.players.map((p) => ({
      id: p.id,
      number: p.slot + 1,
      symbol: SYMBOLS[p.slot % SYMBOLS.length],
      shape: shapes.get(p.id),
      thing: SHAPES[shapes.get(p.id)],
    }));
    this.score = new Map(this.roster.map((r) => [r.id, { points: 0, deliveries: 0, holdSteps: 0, steals: 0 }]));
    this.holder = null; // { id, since } in the current match
    this.criticalDone = false; // in the current match
    this.timer = null;
    this.safety = null;
    this.finished = false;
  }

  start() {
    this.armSafety();
    this.room.markDirty();
  }

  armSafety() {
    clearTimeout(this.safety);
    this.safety = setTimeout(() => this.end(), this.room.opts.liveMatchMs || MATCH_MS + GRACE_MS);
  }

  inMatch(id) {
    return this.roster.some((r) => r.id === id);
  }

  isAlive(pid) {
    return this.inMatch(pid); // nobody is knocked out of this game
  }

  canSplash() {
    return false; // no coffee here: nobody is out, and nobody looks at their phone
  }

  /** A report from the lead TV: { a: 'go'|'pick'|'drop'|'withdraw'|'deliver'|'hit'|'end', match, ... }. */
  onTv(msg) {
    if (this.sub === 'end' || !msg || msg.match !== this.match) return;
    const id = msg.id === undefined || msg.id === null ? null : String(msg.id);
    const step = Number(msg.step);
    switch (msg.a) {
      case 'go':
        if (this.sub === 'ready') {
          this.sub = 'fight';
          this.room.markDirty();
        }
        break;
      case 'pick':
        if (this.sub !== 'fight' || !this.inMatch(id) || this.holder || !Number.isFinite(step)) return;
        this.holder = { id, since: step };
        this.room.markDirty(); // the carrier's phone shows that it has the case
        break;
      case 'drop': {
        if (!this.holder || this.holder.id !== id || !Number.isFinite(step)) return;
        // The hit lands before the case moves in that step, so the last step held is step - 1.
        this.release(step - 1);
        const by = msg.by === undefined || msg.by === null ? null : String(msg.by);
        if (by && by !== id && this.inMatch(by)) this.score.get(by).steals++;
        this.room.markDirty();
        break;
      }
      case 'withdraw':
        // With 15 s left the normal case is taken back for the critical one; no points.
        if (!this.holder || this.holder.id !== id || !Number.isFinite(step)) return;
        this.release(step - 1);
        this.room.markDirty();
        break;
      case 'deliver': {
        if (!this.holder || this.holder.id !== id || !Number.isFinite(step)) return;
        const critical = msg.critical === true;
        const points = Number(msg.points);
        if (critical ? points !== CRITICAL_POINTS || this.criticalDone : points !== NORMAL_POINTS) return;
        if (critical) this.criticalDone = true;
        this.release(step);
        const s = this.score.get(id);
        s.points += points;
        s.deliveries++;
        const p = this.room.player(id);
        if (p) this.room.pushNews(critical ? `📁 ${p.name} kritik evrakı teslim etti! +${points}` : `📁 ${p.name} evrakı teslim etti.`);
        this.room.markDirty();
        break;
      }
      case 'hit':
        // Felt, not seen: the phone buzzes (Android) when its player is shoved.
        if (this.inMatch(id)) this.room.sendTo(id, { t: 'buzz', kind: 'hit' });
        break;
      case 'end':
        if (this.holder && Number.isFinite(step)) this.release(step);
        this.end();
        break;
      default:
    }
  }

  release(lastStep) {
    const h = this.holder;
    this.holder = null;
    if (h && Number.isFinite(lastStep) && lastStep > h.since) this.score.get(h.id).holdSteps += lastStep - h.since;
  }

  /** The lead TV went away: the next one starts a fresh match. Delivered points stay. */
  onLeadTvGone() {
    if (this.sub === 'end') return;
    this.match++;
    this.sub = 'ready';
    this.holder = null; // the time with the case in the lost match is not known: not counted
    this.criticalDone = false;
    this.armSafety();
    this.room.markDirty();
  }

  onInput() {
    // Moves come as live input frames straight to the TV, not as JSON.
  }

  end() {
    if (this.sub === 'end') return;
    this.sub = 'end';
    clearTimeout(this.safety);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.finish(), this.room.ms(END_SHOW_MS));
    this.room.markDirty();
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    const deliveries = {};
    const steals = {};
    for (const [id, s] of this.score) {
      deliveries[id] = s.deliveries;
      steals[id] = s.steals;
    }
    this.room.finishGame({ ranking: this.ranking(), stats: { deliveries, steals } });
  }

  /** Groups of ids, best first: points, deliveries, time with the case; else a shared place. */
  ranking() {
    return rankGroups(this.roster, (r) => {
      const s = this.score.get(r.id);
      return [s.points, s.deliveries, s.holdSteps];
    }).map((g) => g.map((r) => r.id));
  }

  tvState() {
    return {
      key: 'evrak',
      sub: this.sub,
      match: this.match,
      seed: this.seed,
      roster: this.roster,
      scores: Object.fromEntries([...this.score].map(([id, s]) => [id, { points: s.points, deliveries: s.deliveries }])),
    };
  }

  phoneView(p) {
    const seat = this.roster.find((r) => r.id === p.id);
    const s = this.score.get(p.id);
    return {
      screen: 'evrak',
      sub: this.sub,
      out: false,
      number: seat ? seat.number : 0,
      symbol: seat ? seat.symbol : '',
      thing: seat ? seat.thing : '',
      points: s ? s.points : 0,
      carrying: !!(this.holder && this.holder.id === p.id && this.sub === 'fight'),
    };
  }

  dispose() {
    clearTimeout(this.timer);
    clearTimeout(this.safety);
  }
}

module.exports = {
  key: 'evrak',
  title: 'Evrak Kapışması',
  icon: '📁',
  scored: true,
  gossip: false,
  aliveSabotage: false,
  mult: 1,
  short: 'Evrak',
  MATCH_MS,
  SYMBOLS,
  NORMAL_POINTS,
  CRITICAL_POINTS,
  guide: {
    goal: 'Gizli sözleşme çantasını kap, aktif arşive götür ve 1 saniye orada tut.',
    steps: [
      ['👆', "Telefonun sol yarısında parmağını kaydır: karakterin o yöne yürür. TV'de ayağının altındaki numara ve işaret senin."],
      ['💥', 'Sağ yarısına dokun: OMUZ HAMLESİ. Çantayı taşıyana çarparsan çanta düşebilir. Puan getirmez.'],
      ['📁', 'Aktif arşiv 12-15 saniyede bir değişir; yenisi 2 saniye önce gösterilir. Kısa yol ortadaki kayan camdan, güvenli yol yandaki koridordan.'],
    ],
    win: 'Her teslim 1 puan. Son 15 saniyedeki kritik çanta 5 puan. En çok puan 1. olur.',
    extra: ['Kimse elenmez. Duvara sert çarpan kısa bir an sendeler.'],
  },
  create: (room, round) => new Evrak(room, round),
};
