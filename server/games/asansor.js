'use strict';
// Mini-game: "Asansör Kavgası" (3D). The TV runs the live match: the rules in
// public/logic/asansor.js and the 3D scene, driven by the phones' live input frames that
// room.onPhoneBinary relays. This side is the director's part: who is still standing, who
// pushed whom off, gossip (eliminated players), and the final ranking.
//
// Only the lead TV (the first one connected) reports. If it goes away mid-match, the match
// number goes up and the next TV starts a fresh match among the players still standing;
// reports carry the match number, so a late report from an old match is ignored.

// The match is at most readyTime + timeLimit long (RULES in public/logic/asansor.js;
// test/asansor-tv.test.js keeps the two in step). A match no TV reports ends this much later.
const MATCH_MS = (3 + 45) * 1000;
const GRACE_MS = 15000;
const END_SHOW_MS = 4500; // the winner on the TV before the results

// The office objects of the 3D characters (DESIGNS.esya in public/3d/characters.js; the
// test keeps the names in step). Roles without an object of their own yet (İK, Güvenlik)
// borrow one that no other player's role uses, in their own color.
const SHAPES = { stajyer: 'Kupa', muhasebe: 'Hesap makinesi', itci: 'Monitör', satisci: 'Telefon' };

function assignShapes(players) {
  const own = new Set(players.map((p) => p.charId).filter((id) => SHAPES[id]));
  const free = Object.keys(SHAPES).filter((id) => !own.has(id));
  return new Map(players.map((p) => [p.id, own.has(p.charId) ? p.charId : free.shift() || 'stajyer']));
}

class Asansor {
  constructor(room, round) {
    this.room = room;
    this.round = round;
    this.sub = 'ready'; // the TV's countdown, then 'fight', then 'end'
    this.seed = Math.floor(room.rng() * 0x7fffffff);
    this.match = 1;
    // Seats: the number (and its shape) on the player's floor ring and on their phone.
    const shapes = assignShapes(room.players);
    this.roster = room.players.map((p) => ({ id: p.id, number: p.slot + 1, shape: shapes.get(p.id), thing: SHAPES[shapes.get(p.id)] }));
    this.out = new Set();
    this.falls = []; // { id, match, step } in the order they happened
    this.stats = { pushOuts: {} };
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
    const wait = this.room.opts.liveMatchMs
      ? this.room.opts.liveMatchMs
      : this.room.ms(MATCH_MS + GRACE_MS);
    this.safety = setTimeout(() => this.end(), wait);
  }

  inMatch(id) {
    return this.roster.some((r) => r.id === id);
  }

  isAlive(pid) {
    return this.inMatch(pid) && !this.out.has(pid);
  }

  canSplash(pid) {
    return (this.sub === 'ready' || this.sub === 'fight') && this.isAlive(pid);
  }

  /** A report from the lead TV: { a: 'go' | 'fall' | 'hit' | 'end', match, ... }. */
  onTv(msg) {
    if (this.sub === 'end' || msg.match !== this.match) return;
    switch (msg.a) {
      case 'go':
        if (this.sub === 'ready') {
          this.sub = 'fight';
          this.room.markDirty();
        }
        break;
      case 'fall':
        this.fall(String(msg.id), msg.by === null || msg.by === undefined ? null : String(msg.by), Number(msg.step));
        break;
      case 'hit':
        // Felt, not seen: the phone buzzes (Android) when its player is shoved.
        if (this.isAlive(String(msg.id))) this.room.sendTo(String(msg.id), { t: 'buzz', kind: 'hit' });
        break;
      case 'end':
        this.end();
        break;
      default:
    }
  }

  fall(id, by, step) {
    const p = this.room.player(id);
    if (!p || !this.isAlive(id)) return;
    this.out.add(id);
    this.falls.push({ id, match: this.match, step: Number.isFinite(step) ? step : 0 });
    const pusher = by && by !== id && this.inMatch(by) ? this.room.player(by) : null;
    if (pusher) {
      this.stats.pushOuts[pusher.id] = (this.stats.pushOuts[pusher.id] || 0) + 1;
      pusher.stats.pushOuts++;
    }
    this.room.eliminate(id);
    this.room.pushNews(pusher ? `🛗 ${p.name} düştü. İten: ${pusher.name}` : `🛗 ${p.name} asansörden düştü!`);
  }

  /** The lead TV went away: the next one starts a fresh match among those still standing. */
  onLeadTvGone() {
    if (this.sub === 'end') return;
    this.match++;
    this.sub = 'ready';
    this.armSafety();
    this.room.markDirty();
  }

  /** An eliminated player's coffee lands under a standing player on the TV floor. */
  onSplash(victim) {
    this.room.sendTv({ t: 'live', a: 'splash', id: victim.id, match: this.match });
    this.room.sendTo(victim.id, { t: 'buzz', kind: 'slip' });
    this.room.pushNews(`☕ Biri ${victim.name} adlı oyuncunun ayağının altına kahve döktü!`);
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
    this.room.finishGame({ ranking: this.ranking(), stats: this.stats });
  }

  /** Groups of ids, best first: still standing, then the later fall. Same match step = tie. */
  ranking() {
    const groups = [];
    const standing = this.roster.filter((r) => !this.out.has(r.id)).map((r) => r.id);
    if (standing.length) groups.push(standing);
    const falls = this.falls.slice().sort((a, b) => b.match - a.match || b.step - a.step);
    let key = null;
    for (const f of falls) {
      const k = `${f.match}:${f.step}`;
      if (k !== key) groups.push([]);
      groups[groups.length - 1].push(f.id);
      key = k;
    }
    return groups;
  }

  tvState() {
    return {
      key: 'asansor',
      sub: this.sub,
      match: this.match,
      seed: this.seed,
      roster: this.roster,
      out: [...this.out],
    };
  }

  phoneView(p) {
    const seat = this.roster.find((r) => r.id === p.id);
    return {
      screen: 'asansor',
      sub: this.sub,
      out: !this.isAlive(p.id),
      number: seat ? seat.number : 0,
      thing: seat ? seat.thing : '',
      aliveCount: this.roster.filter((r) => !this.out.has(r.id)).length,
    };
  }

  dispose() {
    clearTimeout(this.timer);
    clearTimeout(this.safety);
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
  MATCH_MS,
  SHAPES,
  assignShapes,
  guide: {
    goal: 'Asansörde ayakta kalan son kişi ol.',
    steps: [
      ['👆', "Telefonun sol yarısında parmağını kaydır: karakterin o yöne yürür. TV'de ayağının altındaki numara senin numarandır."],
      ['💥', 'Sağ yarısına dokun: önündeki rakibe omuz atarsın. Telefona bakmana gerek yok.'],
      ['⚠️', 'Zemin kenarlardan içe doğru çöker. Düşen elenir.'],
    ],
    win: 'En son ayakta kalan 1. olur. Bu bölümde ödüller 1,5 kat!',
    extra: [
      'Elenen dedikoducu olur: kazananı tahmin eder (bilirse +150₺) ve ayaktakilerin ayağının altına kahve döker. Kahveye basan birkaç saniye kayar.',
    ],
  },
  create: (room, round) => new Asansor(room, round),
};
