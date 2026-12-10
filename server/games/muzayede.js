'use strict';
// Event round: "Sessiz Müzayede". Three secret items for the final are sold
// one by one with sealed bids. The TV shows only the price, never the buyer.

const { ITEMS } = require('../content');
const { shuffle } = require('../util');

const MIN_BID = 50;

class Muzayede {
  constructor(room, round) {
    this.room = room;
    this.round = round;
    this.items = shuffle(ITEMS, room.rng);
    this.idx = -1;
    this.sub = 'bid';
    this.endsAt = 0;
    this.timer = null;
    this.bids = new Map();
    this.sales = [];
  }

  start() {
    this.nextItem();
  }

  isAlive() {
    return true;
  }

  schedule(ms, fn) {
    clearTimeout(this.timer);
    this.endsAt = Date.now() + ms;
    this.timer = setTimeout(fn, ms);
  }

  item() {
    return this.items[this.idx];
  }

  nextItem() {
    this.idx++;
    if (this.idx >= this.items.length) {
      this.finish();
      return;
    }
    this.bids = new Map();
    this.sub = 'bid';
    this.schedule(this.room.ms(20000), () => this.sell());
    this.room.markDirty();
  }

  onInput(p, msg) {
    if (msg.a !== 'bid' || this.sub !== 'bid' || this.bids.has(p.id)) return;
    const amount = Math.floor(Number(msg.amount));
    if (amount === 0) {
      this.bids.set(p.id, { amount: 0, at: Date.now() });
    } else if (Number.isFinite(amount) && amount >= MIN_BID && amount <= p.money) {
      this.bids.set(p.id, { amount, at: Date.now() });
    } else {
      return;
    }
    this.room.markDirty();
    const open = this.room.players.filter((x) => x.connected && !this.bids.has(x.id));
    if (open.length === 0) this.schedule(this.room.ms(800), () => this.sell());
  }

  sell() {
    if (this.sub !== 'bid') return;
    let best = null;
    for (const [pid, b] of this.bids) {
      if (b.amount <= 0) continue;
      if (!best || b.amount > best.amount || (b.amount === best.amount && b.at < best.at)) {
        best = { pid, ...b };
      }
    }
    const item = this.item();
    const sale = { itemId: item.id, price: best ? best.amount : null, winnerId: best ? best.pid : null };
    if (best) {
      const w = this.room.player(best.pid);
      w.money -= best.amount;
      w.items.push(item.id);
      this.room.sendTo(w.id, { t: 'buzz', kind: 'won' });
    }
    this.sales.push(sale);
    this.sub = 'sold';
    this.schedule(this.room.ms(6000), () => this.nextItem());
    this.room.markDirty();
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    this.room.finishGame({ sales: this.sales.map((s) => ({ itemId: s.itemId, price: s.price })) });
  }

  publicItem() {
    const it = this.item();
    return it ? { id: it.id, name: it.name, icon: it.icon, desc: it.desc } : null;
  }

  tvState() {
    const last = this.sub === 'sold' ? this.sales[this.sales.length - 1] : null;
    return {
      key: 'muzayede',
      sub: this.sub,
      item: this.publicItem(),
      index: this.idx + 1,
      total: this.items.length,
      bidCount: this.bids.size,
      sold: last ? { price: last.price } : null,
      history: this.sales.map((s) => ({ itemId: s.itemId, price: s.price })),
    };
  }

  phoneView(p) {
    const mine = this.bids.get(p.id);
    const last = this.sub === 'sold' ? this.sales[this.sales.length - 1] : null;
    return {
      screen: 'muzayede',
      sub: this.sub,
      item: this.publicItem(),
      index: this.idx + 1,
      total: this.items.length,
      minBid: MIN_BID,
      myBid: mine ? mine.amount : null,
      won: !!last && last.winnerId === p.id,
      price: last ? last.price : null,
    };
  }

  dispose() {
    clearTimeout(this.timer);
  }
}

module.exports = {
  key: 'muzayede',
  title: 'Sessiz Müzayede',
  icon: '🔨',
  scored: false,
  gossip: false,
  aliveSabotage: false,
  introMs: 25000,
  short: 'Müzayede',
  guide: {
    goal: 'Finalde işine yarayacak gizli eşyaları satın al.',
    steps: [
      ['👀', "TV'de bir eşya çıkar. Ne işe yaradığını oku."],
      ['🤫', 'İstiyorsan telefondan gizli teklif ver. İstemiyorsan PAS de.'],
      ['🔨', 'En yüksek teklifi veren eşyayı alır ve parasını öder. Kimin aldığı gizli kalır.'],
    ],
    win: 'Bu bölümde sıralama yok. 3 eşya satılır, her biri finalde bir kez kullanılır.',
    extra: [
      'Dikkat: harcadığın para finalde daha geriden başlaman demek.',
      'Eşitlikte ilk teklif veren kazanır.',
    ],
  },
  create: (room, round) => new Muzayede(room, round),
};
