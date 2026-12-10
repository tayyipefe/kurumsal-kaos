'use strict';
// Final: "Terfi Merdiveni". Simultaneous secret moves on a 15-step ladder.
// Money from the earlier rounds gives a head start and pays for big moves.

const { rankGroups, clamp } = require('../util');

const GOAL = 15;
const MAX_TURNS = 8;
const SUCK_COST = 150;
const MONEY_PER_STEP = 250;
const MAX_START = 6;
const ACTIONS = ['work', 'suck', 'dig', 'guard'];

class Final {
  constructor(room) {
    this.room = room;
    this.sub = 'choose';
    this.endsAt = 0;
    this.timer = null;
    this.turn = 0;
    this.choices = new Map();
    this.reveal = null;
    this.steps = new Map(room.players.map((p) => [p.id, room.final.startSteps[p.id] || 0]));
  }

  start() {
    this.nextTurn();
  }

  isAlive() {
    return true;
  }

  schedule(ms, fn) {
    clearTimeout(this.timer);
    this.endsAt = Date.now() + ms;
    this.timer = setTimeout(fn, ms);
  }

  validTarget(p, id) {
    return typeof id === 'string' && id !== p.id && !!this.room.player(id);
  }

  nextTurn() {
    this.turn++;
    this.choices = new Map();
    this.reveal = null;
    this.sub = 'choose';
    this.schedule(this.room.ms(25000), () => this.resolve());
    this.room.markDirty();
  }

  onInput(p, msg) {
    if (msg.a !== 'choose' || this.sub !== 'choose' || this.choices.has(p.id)) return;
    const action = msg.action;
    if (!ACTIONS.includes(action)) return;
    if (action === 'suck' && p.money < SUCK_COST) return;
    if (action === 'dig' && !this.validTarget(p, msg.target)) return;
    let item = null;
    let itemTarget = null;
    if (msg.item) {
      if (!p.items.includes(msg.item)) return;
      item = msg.item;
      if (item === 'dosya') {
        if (!this.validTarget(p, msg.itemTarget)) return;
        itemTarget = msg.itemTarget;
      }
    }
    this.choices.set(p.id, { action, target: action === 'dig' ? msg.target : null, item, itemTarget });
    this.room.markDirty();
    const open = this.room.players.filter((x) => x.connected && !this.choices.has(x.id));
    if (open.length === 0) this.schedule(this.room.ms(900), () => this.resolve());
  }

  resolve() {
    if (this.sub !== 'choose') return;
    this.sub = 'reveal';
    const players = this.room.players;
    const ch = new Map(
      players.map((p) => [
        p.id,
        this.choices.get(p.id) || { action: 'work', target: null, item: null, itemTarget: null, auto: true },
      ])
    );
    for (const [pid, c] of ch) {
      if (!c.item) continue;
      const p = this.room.player(pid);
      const i = p.items.indexOf(c.item);
      if (i >= 0) p.items.splice(i, 1);
      else c.item = null;
    }
    const canceled = new Set();
    const immune = new Set();
    for (const [pid, c] of ch) {
      if (c.item === 'dosya') canceled.add(c.itemTarget);
      if (c.item === 'yegen') immune.add(pid);
    }
    const act = (pid) => (canceled.has(pid) ? 'none' : ch.get(pid).action);
    const delta = new Map(players.map((p) => [p.id, 0]));
    const notes = new Map(players.map((p) => [p.id, []]));
    const add = (pid, d) => delta.set(pid, delta.get(pid) + d);

    for (const p of players) {
      const a = act(p.id);
      if (a === 'work') add(p.id, 2);
      else if (a === 'guard') add(p.id, 1);
      else if (a === 'suck') {
        if (p.money >= SUCK_COST) {
          p.money -= SUCK_COST;
          add(p.id, 4);
        } else {
          add(p.id, 2);
        }
      }
      const item = ch.get(p.id).item;
      if (item === 'yegen') add(p.id, 2);
      if (item === 'mesai') add(p.id, 3);
      if (canceled.has(p.id)) notes.get(p.id).push('canceled');
    }
    for (const p of players) {
      if (act(p.id) !== 'dig') continue;
      const t = ch.get(p.id).target;
      if (act(t) === 'guard') {
        add(p.id, -2);
        notes.get(p.id).push('backfire');
      } else if (immune.has(t)) {
        notes.get(p.id).push('blocked');
      } else {
        add(t, -3);
        notes.get(t).push('dug');
      }
    }
    for (const p of players) {
      const before = this.steps.get(p.id);
      const after = clamp(before + delta.get(p.id), 0, GOAL);
      this.steps.set(p.id, after);
      delta.set(p.id, after - before); // show the real change after clamping
    }
    this.reveal = players.map((p) => {
      const c = ch.get(p.id);
      return {
        id: p.id,
        action: c.action,
        auto: !!c.auto,
        target: c.target,
        item: c.item,
        itemTarget: c.itemTarget,
        delta: delta.get(p.id),
        step: this.steps.get(p.id),
        notes: notes.get(p.id),
      };
    });
    const done = players.some((p) => this.steps.get(p.id) >= GOAL) || this.turn >= MAX_TURNS;
    this.schedule(this.room.ms(8000), () => (done ? this.finish() : this.nextTurn()));
    this.room.markDirty();
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    const ranking = rankGroups(this.room.players, (p) => [this.steps.get(p.id), p.money]).map((g) =>
      g.map((p) => p.id)
    );
    this.room.finishGame({ ranking, steps: Object.fromEntries(this.steps) });
  }

  tvState() {
    return {
      key: 'final',
      sub: this.sub,
      turn: this.turn,
      maxTurns: MAX_TURNS,
      goal: GOAL,
      steps: Object.fromEntries(this.steps),
      chosen: [...this.choices.keys()],
      reveal: this.reveal,
    };
  }

  phoneView(p) {
    const mine = this.choices.get(p.id) || null;
    return {
      screen: 'final',
      sub: this.sub,
      turn: this.turn,
      maxTurns: MAX_TURNS,
      goal: GOAL,
      step: this.steps.get(p.id),
      chosen: mine,
      canSuck: p.money >= SUCK_COST,
      suckCost: SUCK_COST,
      targets: this.room.players
        .filter((x) => x !== p)
        .map((x) => ({ id: x.id, name: x.name, charId: x.charId, step: this.steps.get(x.id) })),
      result: this.reveal ? this.reveal.find((r) => r.id === p.id) : null,
    };
  }

  dispose() {
    clearTimeout(this.timer);
  }
}

module.exports = {
  key: 'final',
  title: 'Final: Terfi Merdiveni',
  icon: '🪜',
  scored: false,
  final: true,
  gossip: false,
  aliveSabotage: false,
  introMs: 40000,
  goal: GOAL,
  startStep: (money) => Math.min(MAX_START, Math.floor(money / MONEY_PER_STEP)),
  short: 'Final',
  moneyPerStep: MONEY_PER_STEP,
  maxStart: MAX_START,
  guide: {
    goal: `${GOAL}. basamağa ilk sen çık, Genel Müdür ol.`,
    steps: [
      ['🤫', 'Her tur telefondan gizlice 1 hamle seç ve ONAYLA.'],
      ['👀', "Herkes seçince hamleler TV'de aynı anda açılır."],
    ],
    moves: [
      ['💼', 'Çalış', '+2 basamak'],
      ['🍰', 'Yağcılık', `${SUCK_COST}₺ öde, +4 basamak`],
      ['🕳️', 'Kuyu Kaz', 'Seçtiğin rakip 3 basamak iner. Ama o Savun derse sen 2 inersin.'],
      ['🛡️', 'Savun', '+1 basamak, kuyudan korunursun'],
    ],
    win: `${GOAL}. basamağa ilk çıkan kazanır. ${MAX_TURNS} tur biterse en yukarıdaki kazanır.`,
    extra: [
      `Primin seni önden başlatır: her ${MONEY_PER_STEP}₺ = 1 basamak (en çok ${MAX_START}).`,
      'Müzayededen eşya aldıysan bir turda hamlenle birlikte kullanabilirsin.',
    ],
  },
  create: (room, round) => new Final(room, round),
};
