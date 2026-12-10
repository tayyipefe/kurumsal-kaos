'use strict';
// Mini-game 2: "Bütçe Kesintisi". Everyone secretly asks for a slice of a
// shared budget. If the total stays under the budget everyone gets what they
// asked for; if it goes over, the greediest gets nothing and a fine. Players can
// send each other secret bribes while deciding.

const { BRIBE_MESSAGES } = require('../content');
const { rankGroups, clamp } = require('../util');

const STEP = 50;
const MAX_REQUEST = 500;
const FINE = 100;
const BRIBE_AMOUNTS = [50, 100];
const MAX_BRIBES = 3;
const POOL_PER_PLAYER = 250;

class Butce {
  constructor(room, round) {
    this.room = room;
    this.round = round;
    this.sub = 'decide';
    this.endsAt = 0;
    this.timer = null;
    this.pool = POOL_PER_PLAYER * room.players.length;
    this.req = new Map(room.players.map((p) => [p.id, { value: 0, locked: false }]));
    this.inbox = new Map(room.players.map((p) => [p.id, []]));
    this.bribesLeft = new Map(room.players.map((p) => [p.id, MAX_BRIBES]));
    this.stats = { bribesGiven: {}, exploded: false };
    this.outcome = null;
  }

  start() {
    this.schedule(this.room.ms(40000), () => this.reveal());
    this.room.markDirty();
  }

  isAlive() {
    return true;
  }

  schedule(ms, fn) {
    clearTimeout(this.timer);
    this.endsAt = Date.now() + ms;
    this.timer = setTimeout(fn, ms);
  }

  onInput(p, msg) {
    if (this.sub !== 'decide') return;
    const r = this.req.get(p.id);
    if (msg.a === 'set' && !r.locked) {
      r.value = clamp(Math.round(Number(msg.value) / STEP) * STEP || 0, 0, MAX_REQUEST);
      this.room.markDirty();
    } else if (msg.a === 'lock' && !r.locked) {
      if (msg.value !== undefined) r.value = clamp(Math.round(Number(msg.value) / STEP) * STEP || 0, 0, MAX_REQUEST);
      r.locked = true;
      this.room.markDirty();
      const open = this.room.players.filter((x) => x.connected && !this.req.get(x.id).locked);
      if (open.length === 0) this.schedule(this.room.ms(1200), () => this.reveal());
    } else if (msg.a === 'bribe') {
      this.bribe(p, msg);
    }
  }

  bribe(p, msg) {
    const target = this.room.player(msg.target);
    const amount = Number(msg.amount);
    const text = BRIBE_MESSAGES[Number(msg.msg)] || BRIBE_MESSAGES[0];
    if (!target || target === p || !BRIBE_AMOUNTS.includes(amount)) return;
    if (this.bribesLeft.get(p.id) <= 0 || p.money < amount) return;
    p.money -= amount;
    target.money += amount;
    this.bribesLeft.set(p.id, this.bribesLeft.get(p.id) - 1);
    this.stats.bribesGiven[p.id] = (this.stats.bribesGiven[p.id] || 0) + 1;
    p.stats.bribesGiven++;
    p.stats.bribeAmount += amount;
    this.inbox.get(target.id).push({ from: p.name, fromChar: p.charId, amount, text });
    this.room.sendTo(target.id, { t: 'buzz', kind: 'bribe' });
    this.room.pushNews('🤫 Biri birine gizlice rüşvet verdi!');
  }

  reveal() {
    if (this.sub !== 'decide') return;
    this.sub = 'reveal';
    const entries = this.room.players.map((p) => ({ id: p.id, value: this.req.get(p.id).value }));
    const total = entries.reduce((a, e) => a + e.value, 0);
    const exploded = total > this.pool;
    const maxV = Math.max(...entries.map((e) => e.value));
    const gains = {};
    for (const e of entries) {
      if (!exploded) gains[e.id] = e.value;
      else if (e.value === maxV) gains[e.id] = -FINE;
      else gains[e.id] = Math.floor(e.value / 2 / 10) * 10;
    }
    this.stats.exploded = exploded;
    this.outcome = {
      order: entries.slice().sort((a, b) => a.value - b.value),
      total,
      exploded,
      greedy: exploded ? entries.filter((e) => e.value === maxV).map((e) => e.id) : [],
      gains,
    };
    const n = this.room.players.length;
    this.schedule(this.room.ms(3000 + 1600 * n + 5000), () => this.finish());
    this.room.markDirty();
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    const g = this.outcome.gains;
    const ranking = rankGroups(this.room.players, (p) => [g[p.id]]).map((grp) => grp.map((p) => p.id));
    this.room.finishGame({
      ranking,
      gains: g,
      stats: this.stats,
      headline: this.outcome.exploded ? 'Bütçe patladı!' : 'Bütçe yetti!',
    });
  }

  tvState() {
    return {
      key: 'butce',
      sub: this.sub,
      pool: this.pool,
      locked: this.room.players.filter((p) => this.req.get(p.id).locked).map((p) => p.id),
      outcome: this.sub === 'reveal' ? this.outcome : null,
    };
  }

  phoneView(p) {
    const r = this.req.get(p.id);
    return {
      screen: 'butce',
      sub: this.sub,
      pool: this.pool,
      value: r.value,
      locked: r.locked,
      step: STEP,
      max: MAX_REQUEST,
      bribesLeft: this.bribesLeft.get(p.id),
      bribeAmounts: BRIBE_AMOUNTS,
      bribeMessages: BRIBE_MESSAGES,
      targets: this.room.players
        .filter((x) => x !== p)
        .map((x) => ({ id: x.id, name: x.name, charId: x.charId })),
      inbox: this.inbox.get(p.id).slice(),
      gain: this.outcome ? this.outcome.gains[p.id] : null,
      exploded: this.outcome ? this.outcome.exploded : null,
    };
  }

  dispose() {
    clearTimeout(this.timer);
  }
}

module.exports = {
  key: 'butce',
  title: 'Bütçe Kesintisi',
  icon: '💸',
  scored: true,
  gossip: false,
  aliveSabotage: false,
  mult: 1,
  short: 'Bütçe',
  // Prizes come from the requests, not from the ranking.
  ownGains: true,
  guide: (room) => {
    const pool = (POOL_PER_PLAYER * room.players.length).toLocaleString('tr-TR');
    return {
      goal: 'Ortak bütçeden prim kap, ama bütçeyi patlatma.',
      steps: [
        ['✍️', `Telefondan ne kadar prim istediğini seç (0–${MAX_REQUEST}₺) ve GİZLİCE GÖNDER'e bas.`],
        ['✅', `İstekler toplanır. Toplam ${pool}₺'yi geçmezse herkes istediğini alır.`],
        ['💥', `Toplam ${pool}₺'yi geçerse bütçe patlar: en çok isteyen 100₺ ceza öder, diğerleri isteğinin yarısını alır.`],
      ],
      win: 'Bu bölümde sıralama ödülü yok: bütçeden ne alırsan primine o eklenir.',
      extra: [
        'İstersen bir rakibine gizlice 50₺ ya da 100₺ rüşvet gönderirsin ("Az iste!" gibi bir notla). TV kimin verdiğini göstermez.',
        'Konuşmak, pazarlık etmek, yalan söylemek serbest. 😏',
      ],
    };
  },
  create: (room, round) => new Butce(room, round),
};
