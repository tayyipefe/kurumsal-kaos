'use strict';
// One game room: players, phase machine, secret tasks, gossip (eliminated
// players), sabotage, scoring and the views sent to the TV and each phone.

const crypto = require('crypto');
const content = require('./content');
const P = require('../public/shared/protocol');
const { shuffle, pick, rankGroups } = require('./util');

const GAMES = {
  kahve: require('./games/kahve'),
  butce: require('./games/butce'),
  muzayede: require('./games/muzayede'),
  asansor: require('./games/asansor'),
  evrak: require('./games/evrak'),
  final: require('./games/final'),
};

// The two live 3D games (evrak, asansor) are kept apart so the phones' thumbs get a rest.
const DEFAULT_SCHEDULE = ['kahve', 'butce', 'evrak', 'muzayede', 'asansor', 'final'];
const MAX_PLAYERS = 4;
const MIN_PLAYERS = 2;
const READY_PHASES = new Set(['intro', 'roundIntro', 'results']);
const LOBBY_DROP_MS = 120000;
const INTRO_MS = 45000;

class Room {
  constructor(code, opts = {}) {
    this.code = code;
    const given = Object.fromEntries(Object.entries(opts).filter(([, v]) => v !== undefined));
    this.opts = {
      timeScale: 1,
      schedule: DEFAULT_SCHEDULE,
      rng: Math.random,
      joinUrl: '',
      // Secret tasks start in this scored round (1 = the first), so the first round only teaches the basics.
      tasksFrom: 2,
      // Live input: frames per second kept per phone; extra frames are dropped.
      maxInputHz: 240,
      // A TV with more than this many bytes waiting is slow: drop input frames to stay real-time.
      tvBacklogBytes: 64 * 1024,
      ...given,
    };
    this.rng = this.opts.rng;
    this.tvKey = crypto.randomBytes(8).toString('hex');
    this.players = [];
    this.tvConns = new Set();
    this.phase = 'lobby';
    this.phaseEndsAt = 0;
    this.phaseTimer = null;
    this.phaseOnEnd = null;
    this.roundIdx = -1;
    this.scoredNo = 0;
    this.round = null;
    this.game = null;
    this.results = null;
    this.final = null;
    this.news = [];
    this.newsId = 0;
    this.nextId = 1;
    this.flushTimer = null;
    this.lastTvJson = '';
    this.lastActivity = Date.now();
    this.disposed = false;
  }

  // ---------- helpers ----------

  ms(x) {
    return Math.max(1, Math.round(x * this.opts.timeScale));
  }

  player(id) {
    return this.players.find((p) => p.id === id) || null;
  }

  activePlayers() {
    return this.players.filter((p) => p.connected);
  }

  isEmpty() {
    return this.tvConns.size === 0 && this.activePlayers().length === 0;
  }

  pushNews(text) {
    this.news.push({ id: ++this.newsId, text, at: Date.now() });
    if (this.news.length > 5) this.news.shift();
    this.markDirty();
  }

  sendTo(pid, msg) {
    const p = this.player(pid);
    if (p && p.conn) p.conn.send(JSON.stringify(msg));
  }

  sendTv(msg) {
    const text = JSON.stringify(msg);
    for (const c of this.tvConns) c.send(text);
  }

  // ---------- connections ----------

  addTv(conn) {
    this.tvConns.add(conn);
    this.lastActivity = Date.now();
    conn.send(
      JSON.stringify({
        t: 'tvRoom',
        code: this.code,
        key: this.tvKey,
        joinUrl: this.opts.joinUrl,
        altUrls: this.opts.altUrls || [],
        qr: this.opts.qrSvg || '',
      })
    );
    this.lastTvJson = '';
    this.markDirty();
  }

  removeTv(conn) {
    const wasLead = this.leadTv() === conn;
    this.tvConns.delete(conn);
    if (wasLead && this.phase === 'play' && this.game && this.game.onLeadTvGone) this.game.onLeadTvGone();
  }

  /** The TV whose reports count in live mini-games: the first one still connected. */
  leadTv() {
    for (const c of this.tvConns) return c;
    return null;
  }

  /** A message from a TV. Live mini-games run on the TV and report what happened. */
  handleTv(conn, msg) {
    this.lastActivity = Date.now();
    if (msg.t === 'live' && this.phase === 'play' && this.game && this.game.onTv && conn === this.leadTv()) this.game.onTv(msg);
  }

  join(conn, { name, token }) {
    this.lastActivity = Date.now();
    if (token) {
      const existing = this.players.find((p) => p.token === token);
      if (existing) {
        if (existing.conn && existing.conn !== conn) existing.conn.close(4000);
        existing.conn = conn;
        existing.connected = true;
        existing.lastJson = '';
        clearTimeout(existing.dropTimer);
        conn.send(JSON.stringify({ t: 'joined', id: existing.id, slot: existing.slot, token: existing.token, code: this.code }));
        this.markDirty();
        return existing;
      }
    }
    if (this.phase !== 'lobby') {
      conn.send(JSON.stringify({ t: 'error', msg: 'Oyun başladı. Yeni oyuncu bir sonraki oyunda katılabilir.' }));
      return null;
    }
    if (this.players.length >= MAX_PLAYERS) {
      conn.send(JSON.stringify({ t: 'error', msg: 'Oda dolu (en çok 4 kişi).' }));
      return null;
    }
    let clean = String(name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12);
    if (!clean) {
      conn.send(JSON.stringify({ t: 'error', msg: 'Bir isim yaz.' }));
      return null;
    }
    const base = clean;
    for (let i = 2; this.players.some((p) => p.name.toLocaleLowerCase('tr') === clean.toLocaleLowerCase('tr')); i++) {
      clean = `${base.slice(0, 10)}${i}`;
    }
    const p = {
      id: `p${this.nextId++}`,
      // Seat number 0-3 for live input frames; kept for the whole game, freed when the player leaves.
      slot: this.freeSlot(),
      token: crypto.randomBytes(12).toString('hex'),
      name: clean,
      charId: null,
      conn,
      connected: true,
      money: 0,
      items: [],
      ready: false,
      lastJson: '',
      dropTimer: null,
      stats: newStats(),
      input: { windowStart: 0, count: 0, frames: 0, dropped: 0, bad: 0 },
    };
    this.players.push(p);
    conn.send(JSON.stringify({ t: 'joined', id: p.id, slot: p.slot, token: p.token, code: this.code }));
    this.pushNews(`${p.name} odaya katıldı.`);
    this.markDirty();
    return p;
  }

  freeSlot() {
    for (let slot = 0; ; slot++) if (!this.players.some((p) => p.slot === slot)) return slot;
  }

  /**
   * Hot path: one live input frame from a phone. No JSON and no parsing beyond a size check;
   * the frame goes to every TV untouched behind a [0x81, slot] header.
   */
  onPhoneBinary(p, bytes) {
    const st = p.input;
    if (!P.isInputFrame(bytes)) {
      st.bad++;
      return;
    }
    const now = Date.now();
    if (now - st.windowStart >= 1000) {
      st.windowStart = now;
      st.count = 0;
    }
    if (++st.count > this.opts.maxInputHz) {
      st.dropped++;
      return;
    }
    st.frames++;
    if (!this.tvConns.size) return;
    const out = Buffer.allocUnsafe(P.HOST_INPUT_SIZE);
    out[0] = P.HOST_INPUT;
    out[1] = p.slot;
    out.set(bytes, 2);
    for (const tv of this.tvConns) {
      // A slow TV must not build a queue of stale input. Presses survive drops because
      // frames carry running press counters, so only the newest frame matters.
      if (tv.bufferedBytes > this.opts.tvBacklogBytes) st.dropped++;
      else tv.sendBinary(out);
    }
  }

  disconnect(p, conn) {
    if (p.conn !== conn || this.disposed) return;
    p.conn = null;
    p.connected = false;
    if (this.phase === 'lobby') {
      p.dropTimer = setTimeout(() => {
        if (!p.connected && this.phase === 'lobby') {
          this.players = this.players.filter((x) => x !== p);
          this.markDirty();
        }
      }, LOBBY_DROP_MS);
    }
    this.markDirty();
    this.checkAllReady();
  }

  // ---------- messages from phones ----------

  handle(p, msg) {
    this.lastActivity = Date.now();
    switch (msg.t) {
      case 'pickChar':
        return this.pickChar(p, msg.charId);
      case 'start':
        return this.startGame(p);
      case 'ready':
        return this.setReady(p);
      case 'offer':
        return this.answerOffer(p, !!msg.accept);
      case 'bet':
        return this.placeBet(p, msg.target);
      case 'splash':
        return this.splash(p, msg.target);
      case 'restart':
        return this.restart(p);
      case 'input':
        if (this.phase === 'play' && this.game) this.game.onInput(p, msg);
        return undefined;
      default:
        return undefined;
    }
  }

  pickChar(p, charId) {
    if (this.phase !== 'lobby') return;
    if (!content.CHARACTERS.some((c) => c.id === charId)) return;
    if (this.players.some((x) => x !== p && x.charId === charId)) return;
    p.charId = charId;
    this.markDirty();
  }

  // The starter is the earliest player whose phone is still connected,
  // so a dropped first phone cannot block the room.
  hostPlayer() {
    return this.players.find((p) => p.connected) || this.players[0] || null;
  }

  // Phones that left the lobby do not block the start; they are dropped when it begins.
  canStart() {
    const here = this.players.filter((p) => p.connected);
    return here.length >= MIN_PLAYERS && here.every((p) => p.charId);
  }

  startGame(p) {
    if (this.phase !== 'lobby' || this.hostPlayer() !== p || !this.canStart()) return;
    for (const gone of this.players.filter((x) => !x.connected)) clearTimeout(gone.dropTimer);
    this.players = this.players.filter((x) => x.connected);
    for (const pl of this.players) {
      pl.money = 0;
      pl.items = [];
      pl.stats = newStats();
    }
    this.roundIdx = -1;
    this.scoredNo = 0;
    this.final = null;
    this.results = null;
    this.setPhase('intro', this.ms(INTRO_MS), () => this.nextRound());
  }

  restart(p) {
    if (this.phase !== 'gameOver' || this.hostPlayer() !== p) return;
    this.disposeGame();
    this.round = null;
    this.results = null;
    this.final = null;
    this.setPhase('lobby', 0, null);
  }

  setReady(p) {
    if (!READY_PHASES.has(this.phase) || p.ready) return;
    p.ready = true;
    this.markDirty();
    this.checkAllReady();
  }

  checkAllReady() {
    if (!READY_PHASES.has(this.phase)) return;
    const active = this.activePlayers();
    if (active.length && active.every((x) => x.ready)) {
      clearTimeout(this.phaseTimer);
      this.phaseTimer = setTimeout(() => this.endPhase(), this.ms(500));
    }
  }

  // ---------- phases ----------

  setPhase(name, duration, onEnd) {
    clearTimeout(this.phaseTimer);
    this.phase = name;
    this.phaseEndsAt = duration ? Date.now() + duration : 0;
    this.phaseOnEnd = onEnd || null;
    for (const p of this.players) p.ready = false;
    if (duration && onEnd) this.phaseTimer = setTimeout(() => this.endPhase(), duration);
    this.markDirty();
  }

  endPhase() {
    clearTimeout(this.phaseTimer);
    const fn = this.phaseOnEnd;
    this.phaseOnEnd = null;
    if (fn && !this.disposed) fn();
  }

  nextRound() {
    this.roundIdx++;
    const key = this.opts.schedule[this.roundIdx];
    if (!key) {
      this.setPhase('gameOver', 0, null);
      return;
    }
    const mod = GAMES[key];
    this.round = {
      key,
      mod,
      idx: this.roundIdx,
      tasks: new Map(),
      bets: new Map(),
      out: new Set(),
      splashAt: new Map(),
      sabotageLeft: new Map(this.players.map((p) => [p.id, mod.aliveSabotage ? 1 : 0])),
      // Balances everyone sees until the results: live ones would give away who won an
      // auction (the buyer is secret) and who bribed whom.
      moneyAtStart: new Map(this.players.map((p) => [p.id, p.money])),
    };
    if (mod.scored) {
      this.scoredNo++;
      if (this.scoredNo >= this.opts.tasksFrom) {
        this.round.firstTasks = this.scoredNo === this.opts.tasksFrom;
        this.assignTasks();
      }
    }
    if (mod.final) {
      this.final = { startSteps: Object.fromEntries(this.players.map((p) => [p.id, mod.startStep(p.money)])) };
    }
    this.setPhase('roundIntro', this.ms(mod.introMs || 30000), () => this.beginPlay());
  }

  beginPlay() {
    const mod = this.round.mod;
    this.game = mod.create(this, this.round);
    this.setPhase('play', 0, null);
    this.game.start();
  }

  disposeGame() {
    if (this.game) this.game.dispose();
    this.game = null;
  }

  // Called by a mini-game when it is over.
  finishGame(result) {
    if (!this.game) return;
    this.disposeGame();
    const mod = this.round.mod;
    if (mod.final) {
      this.finishFinal(result);
      return;
    }
    this.results = mod.scored ? this.scoreRound(result) : { kind: 'auction', sales: result.sales };
    this.setPhase('results', this.ms(mod.scored ? 20000 : 10000), () => this.nextRound());
  }

  finishFinal(result) {
    const posOf = positions(result.ranking);
    const awards = this.awards();
    this.results = {
      kind: 'final',
      ranking: result.ranking.map((g) => g.slice()),
      rows: this.players
        .map((p) => ({ id: p.id, pos: posOf.get(p.id), step: result.steps[p.id], money: p.money }))
        .sort((a, b) => a.pos - b.pos),
      awards,
    };
    this.setPhase('gameOver', 0, null);
  }

  // ---------- secret tasks ----------

  assignTasks() {
    const key = this.round.key;
    const n = this.players.length;
    const pool = content.TASKS.filter(
      (t) => (!t.games || t.games.includes(key)) && (!t.min || n >= t.min)
    );
    const maxMoney = Math.max(...this.players.map((p) => p.money));
    const offerTo = pick(
      this.players.filter((p) => p.money === maxMoney),
      this.rng
    );
    const used = new Set();
    for (const p of shuffle(this.players, this.rng)) {
      if (p === offerTo && n >= 2) {
        this.round.tasks.set(p.id, {
          id: content.OFFER.id,
          text: content.OFFER.text.replace('{reward}', content.OFFER.reward),
          reward: content.OFFER.reward,
          needsAccept: true,
          accepted: null,
        });
        continue;
      }
      const fresh = pool.filter((t) => !used.has(t.id));
      const tpl = pick(fresh.length ? fresh : pool, this.rng);
      used.add(tpl.id);
      const task = { id: tpl.id, text: tpl.text, reward: tpl.reward, needsAccept: false, accepted: true };
      if (tpl.rival) {
        const rival = pick(this.players.filter((x) => x !== p), this.rng);
        task.rival = rival.id;
        task.text = tpl.text.replace('{rival}', rival.name);
      }
      this.round.tasks.set(p.id, task);
    }
  }

  answerOffer(p, accept) {
    if (!this.round || !['roundIntro', 'play'].includes(this.phase)) return;
    const task = this.round.tasks.get(p.id);
    if (!task || !task.needsAccept || task.accepted !== null) return;
    task.accepted = accept;
    this.markDirty();
  }

  checkTask(task, pid, ctx) {
    const pos = (id) => ctx.posOf.get(id);
    const s = ctx.stats || {};
    switch (task.id) {
      case 'second':
        return pos(pid) === 2;
      case 'beat':
        return pos(pid) < pos(task.rival);
      case 'sink':
        return pos(task.rival) === ctx.lastPos;
      case 'top2':
        return pos(pid) <= 2;
      case 'notlast':
        return pos(pid) !== ctx.lastPos;
      case 'exact':
        return (s.exact && s.exact[pid] > 0) || false;
      case 'boom':
        return !!s.exploded;
      case 'briber':
        return (s.bribesGiven && s.bribesGiven[pid] > 0) || false;
      case 'pusher':
        return (s.pushOuts && s.pushOuts[pid] > 0) || false;
      case content.OFFER.id:
        return task.accepted === true && pos(pid) === ctx.lastPos;
      default:
        return false;
    }
  }

  // ---------- gossip & sabotage ----------

  eliminate(pid) {
    if (!this.round || this.round.out.has(pid)) return;
    this.round.out.add(pid);
    this.sendTo(pid, { t: 'buzz', kind: 'out' });
    this.markDirty();
  }

  placeBet(p, target) {
    const r = this.round;
    if (this.phase !== 'play' || !this.game || !r || !r.mod.gossip) return;
    if (!r.out.has(p.id) || r.bets.has(p.id)) return;
    if (target === p.id || !this.player(target) || !this.game.isAlive(target)) return;
    r.bets.set(p.id, target);
    this.pushNews('🎲 Bir dedikoducu gizlice bahse girdi!');
  }

  splash(p, target) {
    const r = this.round;
    if (this.phase !== 'play' || !this.game || !r || !this.game.canSplash) return;
    const victim = this.player(target);
    if (!victim || victim === p || !this.game.canSplash(target)) return;
    const now = Date.now();
    if (r.out.has(p.id) && r.mod.gossip) {
      if ((r.splashAt.get(p.id) || 0) > now) return;
      r.splashAt.set(p.id, now + this.ms(6000));
    } else if (!r.out.has(p.id) && (r.sabotageLeft.get(p.id) || 0) > 0) {
      r.sabotageLeft.set(p.id, r.sabotageLeft.get(p.id) - 1);
    } else {
      return;
    }
    p.stats.splashes++;
    if (this.game.onSplash) {
      // Live games show the coffee on the TV: nobody looks at their phone there.
      this.game.onSplash(victim);
      return;
    }
    this.sendTo(victim.id, { t: 'splash', blobs: 6 });
    this.pushNews(`☕ Biri ${victim.name} adlı oyuncunun ekranına kahve döktü!`);
  }

  // ---------- scoring ----------

  scoreRound(result) {
    const n = this.players.length;
    const prizes = content.PRIZES[n] || content.PRIZES[4];
    const mult = result.mult || this.round.mod.mult || 1;
    const ranking = result.ranking.map((g) => g.slice());
    const ranked = new Set(ranking.flat());
    const missing = this.players.filter((p) => !ranked.has(p.id)).map((p) => p.id);
    if (missing.length) ranking.push(missing);
    const posOf = positions(ranking);
    const lastPos = Math.max(...posOf.values());
    const ctx = { posOf, lastPos, stats: result.stats };
    const rows = this.players.map((p) => {
      const pos = posOf.get(p.id);
      const prize = result.gains
        ? result.gains[p.id] || 0
        : Math.round(((prizes[pos - 1] || 0) * mult) / 10) * 10;
      const task = this.round.tasks.get(p.id) || null;
      const taskDone = !!task && this.checkTask(task, p.id, ctx);
      const taskReward = taskDone ? task.reward : 0;
      const bet = this.round.bets.get(p.id) || null;
      const betWon = !!bet && posOf.get(bet) === 1;
      const betReward = betWon ? content.BET_REWARD : 0;
      const before = p.money;
      p.money = Math.max(0, p.money + prize + taskReward + betReward);
      if (taskDone) p.stats.tasksDone++;
      if (pos === 1) p.stats.roundWins++;
      return {
        id: p.id,
        pos,
        prize,
        task: task
          ? {
              text: task.text,
              reward: task.reward,
              offer: task.needsAccept,
              accepted: task.accepted,
              done: taskDone,
            }
          : null,
        bet,
        betReward,
        delta: p.money - before,
        money: p.money,
      };
    });
    rows.sort((a, b) => a.pos - b.pos);
    return { kind: 'round', key: this.round.key, title: this.round.mod.title, rows, headline: result.headline || '' };
  }

  awards() {
    const list = [];
    const best = (fn, title, unit) => {
      const top = Math.max(...this.players.map(fn));
      if (top <= 0) return;
      const who = this.players.filter((p) => fn(p) === top).map((p) => p.id);
      list.push({ title, who, value: `${top}${unit}` });
    };
    best((p) => p.stats.bribeAmount, 'Rüşvet Kralı', '₺ rüşvet');
    best((p) => p.stats.splashes, 'Kahve Dökme Şampiyonu', ' kez döktü');
    best((p) => p.stats.pushOuts, 'Asansör Fedaisi', ' kişiyi itti');
    best((p) => p.stats.tasksDone, 'Gizli Ajan', ' gizli görev');
    best((p) => p.money, 'En Zengin Çalışan', '₺');
    return list;
  }

  // ---------- views ----------

  deadline() {
    if (this.phase === 'play' && this.game) return this.game.endsAt || 0;
    return this.phaseEndsAt || 0;
  }

  publicPlayers() {
    const r = this.round;
    const hideLive = !!(r && r.moneyAtStart && (this.phase === 'roundIntro' || this.phase === 'play'));
    return this.players.map((p) => ({
      id: p.id,
      slot: p.slot,
      name: p.name,
      charId: p.charId,
      money: hideLive && r.moneyAtStart.has(p.id) ? r.moneyAtStart.get(p.id) : p.money,
      connected: p.connected,
      ready: p.ready,
      out: !!(r && this.phase === 'play' && r.out.has(p.id)),
      host: this.hostPlayer() === p,
    }));
  }

  // The intro speech, counting the rounds of this schedule.
  introLines() {
    const keys = this.opts.schedule;
    const games = keys.filter((k) => !GAMES[k].final).length;
    const lines = [
      'Merhaba! Ben Köpüklü, şirketin kahve makinesi. Bu akşam sunucunuzum.',
      'Genel Müdür emekli oldu. Koltuğuna bu akşam biriniz oturacak.',
      `Önce ${games} bölüm oynayacağız. İyi iş çıkaran prim (₺) kazanır.`,
    ];
    if (keys.some((k) => GAMES[k].final)) {
      lines.push('Sonra Final: Terfi Merdiveni. Primin ne kadar çoksa merdivene o kadar yukarıdan başlarsın.');
    }
    lines.push('Her bölümden önce kurallar ekranda ve telefonunda. Herkes HAZIRIM deyince başlarız.');
    return lines;
  }

  // The evening's stops for the progress strip: done, now or next.
  plan() {
    return this.opts.schedule.map((key, i) => {
      let state = 'next';
      if (this.phase === 'gameOver') state = 'done';
      else if (this.phase !== 'lobby' && this.phase !== 'intro') {
        if (i < this.roundIdx) state = 'done';
        else if (i === this.roundIdx) state = this.phase === 'results' ? 'done' : 'now';
      }
      return { key, icon: GAMES[key].icon, title: GAMES[key].short || GAMES[key].title, state };
    });
  }

  nextUp() {
    const key = this.opts.schedule[this.roundIdx + 1];
    return key ? { key, icon: GAMES[key].icon, title: GAMES[key].title } : null;
  }

  roundInfo() {
    if (!this.round) return null;
    const m = this.round.mod;
    const mult = m.mult || 1;
    const table = content.PRIZES[this.players.length] || content.PRIZES[4];
    return {
      key: this.round.key,
      title: m.title,
      icon: m.icon,
      guide: typeof m.guide === 'function' ? m.guide(this) : m.guide,
      // Placement prizes, so everyone sees what a place is worth before playing.
      prizes: m.scored && !m.ownGains ? table.map((x) => Math.round((x * mult) / 10) * 10) : null,
      news: this.round.firstTasks ? content.NEW_TASK_CARDS : [],
      hasTasks: this.round.tasks.size > 0,
      index: this.round.idx + 1,
      total: this.opts.schedule.length,
      mult,
      scored: !!m.scored,
    };
  }

  // What the current money is worth in the final, while the final is still ahead.
  finalPreview(p) {
    const ahead = this.opts.schedule.slice(this.roundIdx + 1).find((k) => GAMES[k].final);
    if (!ahead) return null;
    const fin = GAMES[ahead];
    return { step: fin.startStep(p.money), perStep: fin.moneyPerStep, maxStart: fin.maxStart };
  }

  tvState() {
    const now = Date.now();
    return {
      phase: this.phase,
      code: this.code,
      deadline: this.deadline(),
      players: this.publicPlayers(),
      chars: content.CHARACTERS,
      canStart: this.canStart(),
      intro: this.phase === 'intro' ? this.introLines() : null,
      plan: this.plan(),
      next: ['results', 'intro'].includes(this.phase) ? this.nextUp() : null,
      round: this.roundInfo(),
      final: this.final,
      game: this.phase === 'play' && this.game ? this.game.tvState() : null,
      results: ['results', 'gameOver'].includes(this.phase) ? this.results : null,
      news: this.news.filter((n) => now - n.at < 7000),
      items: content.ITEMS.map(({ id, name, icon, desc }) => ({ id, name, icon, desc })),
    };
  }

  phoneView(p) {
    const me = {
      id: p.id,
      name: p.name,
      charId: p.charId,
      money: p.money,
      items: p.items.slice(),
      host: this.hostPlayer() === p,
    };
    const base = {
      me,
      deadline: this.deadline(),
      code: this.code,
      roundNo: this.round ? this.round.idx + 1 : 0,
      plan: this.plan(),
      // Behind the phone's ❓ button.
      help: this.phase === 'lobby' || this.phase === 'gameOver' ? null : this.roundInfo(),
    };
    const r = this.round;
    switch (this.phase) {
      case 'lobby':
        return {
          ...base,
          screen: 'lobby',
          chars: content.CHARACTERS.map((c) => {
            const owner = this.players.find((x) => x.charId === c.id);
            return { ...c, takenBy: owner ? owner.name : null, mine: owner === p };
          }),
          players: this.publicPlayers(),
          canStart: this.canStart(),
          minPlayers: MIN_PLAYERS,
        };
      case 'intro':
        return { ...base, screen: 'info', title: 'Kurumsal Kaos başlıyor!', lines: this.introLines(), ready: p.ready };
      case 'roundIntro': {
        const task = r.tasks.get(p.id);
        return {
          ...base,
          screen: 'roundIntro',
          round: this.roundInfo(),
          task: task
            ? { text: task.text, reward: task.reward, needsAccept: task.needsAccept, accepted: task.accepted }
            : null,
          startStep: this.final ? this.final.startSteps[p.id] : null,
          ready: p.ready,
        };
      }
      case 'play': {
        if (!this.game) return { ...base, screen: 'wait' };
        const view = { ...base, ...this.game.phoneView(p) };
        const task = r.tasks.get(p.id);
        if (task) {
          view.task = { text: task.text, reward: task.reward, needsAccept: task.needsAccept, accepted: task.accepted };
        }
        const splashable = (id) => this.game.canSplash && this.game.canSplash(id);
        const targets = this.players
          .filter((x) => x !== p && splashable(x.id))
          .map((x) => ({ id: x.id, name: x.name, charId: x.charId }));
        if (r.mod.gossip && r.out.has(p.id)) {
          view.gossip = {
            bet: r.bets.get(p.id) || null,
            betTargets: this.players
              .filter((x) => x !== p && this.game.isAlive(x.id))
              .map((x) => ({ id: x.id, name: x.name, charId: x.charId })),
            splashTargets: targets,
            splashReadyAt: r.splashAt.get(p.id) || 0,
          };
        } else if (r.mod.aliveSabotage && !r.out.has(p.id)) {
          view.sabotage = { left: r.sabotageLeft.get(p.id) || 0, targets };
        }
        return view;
      }
      case 'results':
        return {
          ...base,
          screen: 'results',
          results: this.results,
          mine: this.results && this.results.rows ? this.results.rows.find((x) => x.id === p.id) : null,
          myItems: p.items.slice(),
          next: this.nextUp(),
          finalPreview: this.finalPreview(p),
          ready: p.ready,
        };
      case 'gameOver':
        return {
          ...base,
          screen: 'gameOver',
          results: this.results,
          players: this.publicPlayers(),
        };
      default:
        return { ...base, screen: 'wait' };
    }
  }

  markDirty() {
    if (this.flushTimer || this.disposed) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flush();
    }, 20);
  }

  flush() {
    if (this.disposed) return;
    const now = Date.now();
    const deadline = this.deadline();
    const left = deadline ? Math.max(0, deadline - now) : 0;
    const tv = this.tvState();
    const tvJson = JSON.stringify(tv);
    if (tvJson !== this.lastTvJson) {
      this.lastTvJson = tvJson;
      const msg = `{"t":"state","left":${left},"s":${tvJson}}`;
      for (const c of this.tvConns) c.send(msg);
    }
    for (const p of this.players) {
      if (!p.conn) continue;
      const json = JSON.stringify(this.phoneView(p));
      if (json === p.lastJson) continue;
      p.lastJson = json;
      p.conn.send(`{"t":"view","left":${left},"v":${json}}`);
    }
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this.phaseTimer);
    clearTimeout(this.flushTimer);
    for (const p of this.players) clearTimeout(p.dropTimer);
    if (this.game) this.game.dispose();
    this.game = null;
  }
}

function newStats() {
  return { bribeAmount: 0, bribesGiven: 0, splashes: 0, pushOuts: 0, tasksDone: 0, roundWins: 0 };
}

function positions(ranking) {
  const posOf = new Map();
  let pos = 1;
  for (const group of ranking) {
    for (const id of group) posOf.set(id, pos);
    pos += group.length;
  }
  return posOf;
}

module.exports = { Room, GAMES, MAX_PLAYERS, MIN_PLAYERS, rankGroups };
