'use strict';
// The TV runs the live 3D match; the server validates deliveries, scores the round,
// and ignores reports from a previous lead-TV match.

const MATCH_MS = (3 + 60) * 1000;
const GRACE_MS = 15000;
const END_SHOW_MS = 4500;
const targetOffsetForSeed = (seed) => {
  let value = seed >>> 0;
  value ^= value >>> 16;
  value = Math.imul(value, 0x7feb352d);
  value ^= value >>> 15;
  value = Math.imul(value, 0x846ca68b);
  value ^= value >>> 16;
  return (value >>> 0) % 3;
};
const RULES = {
  readyTime: 3,
  timeLimit: 60,
  targetInterval: 14,
  criticalAt: 45,
  respawnDelay: 2,
  deliveryHold: 1,
  deliveryRadius: 0.86,
  normalPoints: 1,
  criticalPoints: 5,
};

class Evrak {
  constructor(room, round) {
    this.room = room;
    this.round = round;
    this.sub = 'ready';
    this.seed = Math.floor(room.rng() * 0x7fffffff);
    this.targetOffset = targetOffsetForSeed(this.seed);
    this.match = 1;
    this.roster = room.players.map((p) => ({ id: p.id, number: p.slot + 1, name: p.name }));
    this.points = new Map(this.roster.map(({ id }) => [id, 0]));
    this.deliveries = new Map(this.roster.map(({ id }) => [id, 0]));
    this.possessionMs = new Map(this.roster.map(({ id }) => [id, 0]));
    this.hits = new Map(this.roster.map(({ id }) => [id, 0]));
    this.drops = new Map(this.roster.map(({ id }) => [id, 0]));
    this.bagHolder = null;
    this.bagAvailableAt = 0;
    this.holdingSince = null;
    this.startedAt = null;
    this.targetIndex = 0;
    this.criticalDelivered = false;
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
    return this.points.has(String(id));
  }

  isAlive(id) {
    return this.inMatch(id);
  }

  canSplash() {
    return false;
  }

  elapsed() {
    if (this.startedAt === null) return 0;
    return Math.max(0, (Date.now() - this.startedAt) / 1000);
  }

  targetAt(elapsed = this.elapsed()) {
    return (Math.floor(Math.max(0, elapsed) / RULES.targetInterval) + this.targetOffset) % 3;
  }

  onTv(msg) {
    if (this.sub === 'end' || !msg || msg.match !== this.match) return;
    switch (msg.a) {
      case 'go':
        if (this.sub === 'ready') {
          this.sub = 'fight';
          this.startedAt = Date.now();
          this.targetIndex = this.targetAt(0);
          this.bagAvailableAt = this.startedAt;
          this.room.markDirty();
        }
        break;
      case 'target':
        this.updateTarget();
        break;
      case 'pickup':
        this.pickup(msg);
        break;
      case 'drop':
        this.drop(msg);
        break;
      case 'hit':
        this.hit(msg);
        break;
      case 'deliver':
        this.deliver(msg);
        break;
      case 'end':
        if (this.sub === 'fight' && this.elapsed() >= RULES.timeLimit - 1) this.end();
        break;
      default:
    }
  }

  updateTarget() {
    if (this.sub !== 'fight') return;
    const target = this.targetAt();
    if (target !== this.targetIndex) {
      this.targetIndex = target;
      this.room.markDirty();
    }
  }

  pickup(msg) {
    if (this.sub !== 'fight' || this.bagHolder !== null) return;
    const id = String(msg.id);
    const now = Date.now();
    if (!this.inMatch(id) || now < this.bagAvailableAt || this.elapsed() >= RULES.timeLimit) return;
    this.bagHolder = id;
    this.holdingSince = now;
    this.updateTarget();
    this.room.markDirty();
  }

  drop(msg) {
    const id = String(msg.id);
    if (this.sub !== 'fight' || this.bagHolder !== id) return;
    this.finishPossession();
    this.bagHolder = null;
    this.bagAvailableAt = Date.now() + 100;
    this.room.markDirty();
  }

  hit(msg) {
    const id = String(msg.id);
    const by = String(msg.by);
    if (this.sub !== 'fight' || !this.inMatch(id) || !this.inMatch(by) || id === by) return;
    this.hits.set(by, this.hits.get(by) + 1);
    if (this.bagHolder === id) {
      this.finishPossession();
      this.bagHolder = null;
      this.bagAvailableAt = Date.now() + 100;
      this.drops.set(by, this.drops.get(by) + 1);
    }
    this.room.sendTo(id, { t: 'buzz', kind: 'hit' });
    this.room.markDirty();
  }

  deliver(msg) {
    const id = String(msg.id);
    if (this.sub !== 'fight' || this.bagHolder !== id || !this.inMatch(id)) return;
    const elapsed = this.elapsed();
    if (elapsed >= RULES.timeLimit || elapsed < RULES.deliveryHold) return;
    const targetIndex = this.targetAt(elapsed);
    const distance = Number(msg.distance);
    const heldFor = Number(msg.heldFor);
    if (
      Number(msg.targetIndex) !== targetIndex ||
      !Number.isFinite(distance) ||
      distance < 0 ||
      distance > RULES.deliveryRadius ||
      !Number.isFinite(heldFor) ||
      heldFor < RULES.deliveryHold ||
      heldFor > elapsed + 0.1
    ) {
      return;
    }

    this.updateTarget();
    this.finishPossession();
    const critical = elapsed >= RULES.criticalAt && !this.criticalDelivered;
    const points = critical ? RULES.criticalPoints : RULES.normalPoints;
    this.points.set(id, this.points.get(id) + points);
    this.deliveries.set(id, this.deliveries.get(id) + 1);
    if (critical) this.criticalDelivered = true;
    this.bagHolder = null;
    this.bagAvailableAt = Date.now() + RULES.respawnDelay * 1000;
    this.room.pushNews(
      critical
        ? `📄 ${this.playerName(id)} teslim ettiği kritik sözleşmeden ${points} puan aldı!`
        : `📄 ${this.playerName(id)} evrakı teslim etti.`
    );
    this.room.markDirty();
  }

  playerName(id) {
    return this.room.player(id)?.name || id;
  }

  finishPossession() {
    if (this.bagHolder !== null && this.holdingSince !== null) {
      this.possessionMs.set(
        this.bagHolder,
        this.possessionMs.get(this.bagHolder) + Math.max(0, Date.now() - this.holdingSince)
      );
    }
    this.holdingSince = null;
  }

  onLeadTvGone() {
    if (this.sub === 'end') return;
    this.finishPossession();
    this.match++;
    // Physics lives on the TV; ending avoids granting a fresh clock with preserved scores.
    this.end();
  }

  onInput() {
    // Live controller frames are relayed directly to the TV by Room.
  }

  ranking() {
    const sorted = this.roster.slice().sort((a, b) => {
      const scoreDiff = this.points.get(b.id) - this.points.get(a.id);
      if (scoreDiff) return scoreDiff;
      const deliveryDiff = this.deliveries.get(b.id) - this.deliveries.get(a.id);
      if (deliveryDiff) return deliveryDiff;
      return this.possessionMs.get(b.id) - this.possessionMs.get(a.id);
    });
    const groups = [];
    for (const player of sorted) {
      const last = groups[groups.length - 1];
      if (
        last &&
        this.points.get(last[0]) === this.points.get(player.id) &&
        this.deliveries.get(last[0]) === this.deliveries.get(player.id) &&
        Math.abs(this.possessionMs.get(last[0]) - this.possessionMs.get(player.id)) < 10
      ) {
        last.push(player.id);
      } else {
        groups.push([player.id]);
      }
    }
    return groups;
  }

  end() {
    if (this.sub === 'end') return;
    this.sub = 'end';
    this.finishPossession();
    this.bagHolder = null;
    clearTimeout(this.safety);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.finish(), this.room.ms(END_SHOW_MS));
    this.room.markDirty();
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    this.room.finishGame({
      ranking: this.ranking(),
      stats: {
        points: Object.fromEntries(this.points),
        deliveries: Object.fromEntries(this.deliveries),
        possessionMs: Object.fromEntries(this.possessionMs),
        hits: Object.fromEntries(this.hits),
        drops: Object.fromEntries(this.drops),
      },
    });
  }

  tvState() {
    this.updateTarget();
    return {
      key: 'evrak',
      sub: this.sub,
      match: this.match,
      seed: this.seed,
      targetOffset: this.targetOffset,
      roster: this.roster,
      scores: Object.fromEntries(this.points),
      deliveries: Object.fromEntries(this.deliveries),
      targetIndex: this.targetIndex,
      criticalDelivered: this.criticalDelivered,
      bagHolder: this.bagHolder,
      bagAvailableAt: this.bagAvailableAt,
    };
  }

  phoneView(player) {
    return {
      screen: 'evrak',
      sub: this.sub,
      number: this.roster.find((r) => r.id === player.id)?.number || 0,
      score: this.points.get(player.id) || 0,
      holding: this.bagHolder === player.id,
      hitReady: this.sub === 'fight',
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
  icon: '📄',
  scored: true,
  gossip: false,
  aliveSabotage: false,
  mult: 1,
  short: 'Evrak',
  MATCH_MS,
  RULES,
  guide: {
    goal: 'Tek kritik sözleşme çantasını kap, o an açık olan teslim alanına taşı ve rakiplerden önce puan topla.',
    steps: [
      ['🕹️', 'Telefonun sol tarafında kaydır: karakterin 3B ofis arenasında o yöne yürür.'],
      ['💥', 'Sağ tarafa dokun: karakterin baktığı yönde OMUZ HAMLESİ yapar; taşıyan rakip çantayı düşürür.'],
      ['📍', 'Açık teslim alanı değişmeden önce orada 1 saniye kal. Normal evrak 1 puan, son 15 saniyedeki kritik sözleşme 5 puan.'],
    ],
    win: 'Puan, teslim sayısı, sonra toplam çanta taşıma süresi sıralamayı belirler. Bu turda ödüller normal.',
    extra: ['Çanta yere düşerse kapılabilir; teslimden sonra 2 saniyede yeniden belirir.'],
  },
  create: (room, round) => new Evrak(room, round),
};
