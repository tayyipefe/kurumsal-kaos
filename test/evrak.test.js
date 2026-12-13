'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const gameModule = require('../server/games/evrak');
const { Room } = require('../server/room');

const loadLogic = () =>
  import(pathToFileURL(path.join(__dirname, '..', 'public', 'logic', 'evrak-kapismasi.js')).href);

function players(count) {
  return Array.from({ length: count }, (_, slot) => ({
    id: `p${slot + 1}`,
    slot,
    name: `Oyuncu${slot + 1}`,
    charId: ['stajyer', 'muhasebe', 'itci', 'satisci'][slot],
    connected: true,
    money: 0,
    stats: { pushOuts: 0, splashes: 0, tasksDone: 0, roundWins: 0 },
  }));
}

function stubRoom(roster = players(2), opts = {}) {
  return {
    players: roster,
    opts,
    rng: () => 0.5,
    sent: [],
    news: [],
    finished: [],
    dirty: 0,
    ms: (value) => value,
    markDirty() {
      this.dirty++;
    },
    player(id) {
      return roster.find((p) => p.id === id) || null;
    },
    sendTo(id, msg) {
      this.sent.push({ id, msg });
    },
    pushNews(text) {
      this.news.push(text);
    },
    finishGame(result) {
      this.finished.push(result);
    },
  };
}

test('server registry can launch Evrak by an explicit schedule without changing default games', () => {
  const roster = players(2);
  const room = new Room('EVRAK', { schedule: ['evrak'], rng: () => 0.5, timeScale: 0.001 });
  room.players = roster;
  room.nextRound();
  assert.equal(room.round.key, 'evrak');
  room.beginPlay();
  assert.equal(room.game.tvState().key, 'evrak');
  assert.equal(room.game.sub, 'ready');
  assert.equal(Object.hasOwn(room.game.tvState(), 'tasks'), false);
  const runningGame = room.game;
  runningGame.points.set(roster[0].id, 2);
  runningGame.finish();
  runningGame.finish();
  assert.equal(room.phase, 'results');
  assert.equal(room.results.key, 'evrak');
  assert.equal(room.results.rows.find((row) => row.id === roster[0].id).pos, 1);
  assert.equal(roster[0].stats.roundWins, 1);
  room.endPhase();
  assert.equal(room.phase, 'gameOver');
  room.dispose();

  const defaults = new Room('DEFAULTS');
  assert.deepEqual(defaults.opts.schedule, ['kahve', 'butce', 'muzayede', 'asansor', 'final']);
  defaults.dispose();
});

test('TV logic and server module agree on the rules and report duration', async () => {
  const { RULES } = await loadLogic();
  assert.equal(gameModule.MATCH_MS, (RULES.readyTime + RULES.timeLimit) * 1000);
  assert.equal(gameModule.RULES.criticalAt, RULES.criticalAt);
  assert.equal(gameModule.RULES.criticalPoints, RULES.criticalPoints);
  assert.equal(gameModule.gossip, false);
  assert.equal(gameModule.aliveSabotage, false);
  const game = gameModule.create(stubRoom(), {});
  const logic = new (await loadLogic()).EvrakGame({ players: ['p1', 'p2'], seed: game.seed });
  assert.equal(game.targetOffset, logic.targetOffset);
  assert.equal(game.tvState().targetOffset, game.targetOffset);
  game.dispose();
});

test('movement is clamped, uses a fixed step and deterministically selects spawn points', async () => {
  const { EvrakGame, OBSTACLES, STEP } = await loadLogic();
  const config = { players: ['p1', 'p2', 'p3', 'p4'], seed: 8721 };
  const first = new EvrakGame(config);
  const replay = new EvrakGame(config);
  assert.deepEqual(first.snapshot().players, replay.snapshot().players);
  const simA = new EvrakGame({ players: ['a', 'b', 'c'], seed: 934 });
  const simB = new EvrakGame({ players: ['a', 'b', 'c'], seed: 934 });
  for (let tick = 0; tick < 180; tick++) {
    const x = tick % 40 < 20 ? 1 : -1;
    for (const simulation of [simA, simB]) {
      simulation.setInput('a', { x, y: 0 });
      simulation.setInput('b', { x: -x, y: 0 });
      simulation.step();
    }
  }
  assert.deepEqual(simA.snapshot(), simB.snapshot());
  for (const body of first.bodies) {
    assert.ok(
      OBSTACLES.every(
        (box) =>
          body.x + body.r <= box.minX ||
          body.x - body.r >= box.maxX ||
          body.z + body.r <= box.minZ ||
          body.z - body.r >= box.maxZ
      ),
      `spawn ${body.id} overlaps an obstacle`
    );
  }

  first.setInput('p1', { x: NaN, y: Infinity, hitCount: Infinity });
  assert.equal(first.body('p1').inX, 0);
  assert.equal(first.body('p1').inZ, 0);
  first.setInput('p1', null);
  first.setInput('p1', { x: 100, y: 100 });
  assert.equal(first.advance(0.01), 0);
  assert.equal(first.advance(STEP), 1);
  for (let i = 0; i < 600; i++) first.advance(STEP);
  const body = first.body('p1');
  assert.ok(Math.abs(body.x) <= first.rules.width / 2 - body.r);
  assert.ok(Math.abs(body.z) <= first.rules.depth / 2 - body.r);
  assert.ok(Math.hypot(body.vx, body.vz) <= first.rules.maxSpeed + 1e-8);
});

test('the critical case is one 5-point delivery and the finish order uses score and deliveries', async () => {
  const { EvrakGame } = await loadLogic();
  const game = new EvrakGame({
    players: ['p1', 'p2'],
    seed: 2,
    rules: { readyTime: 0, criticalAt: 0.1, timeLimit: 4, deliveryHold: 0.1 },
  });
  const carrier = game.body('p1');
  carrier.x = 0;
  carrier.z = 0;
  game.bag.availableAt = 0;
  game.step();
  assert.equal(game.bag.holderId, 'p1');
  carrier.x = game.targetPosition().x;
  carrier.z = game.targetPosition().z;
  for (let i = 0; i < 10; i++) game.step();
  assert.equal(carrier.score, 5);
  assert.equal(carrier.deliveries, 1);
  assert.equal(game.criticalDelivered, true);
  assert.equal(game.events.filter((event) => event.type === 'delivery' && event.critical).length, 1);

  game.body('p2').score = 4;
  game.finish();
  assert.deepEqual(game.ranking, [['p1'], ['p2']]);
  const scoreAfterFinish = carrier.score;
  game.setInput('p1', { x: -1, y: 0, hitCount: 1 });
  assert.equal(game.advance(1), 0);
  assert.equal(carrier.score, scoreAfterFinish);
});

test('a carrier moves slower; one shoulder press drops the bag without scoring and the rival can recover it', async () => {
  const { EvrakGame } = await loadLogic();
  const game = new EvrakGame({
    players: ['p1', 'p2'],
    seed: 8,
    rules: { readyTime: 0, timeLimit: 10 },
  });
  const carrier = game.body('p1');
  const attacker = game.body('p2');
  carrier.x = 0;
  carrier.z = 0;
  attacker.x = -1;
  attacker.z = 0;
  game.bag.availableAt = 0;
  game.step();
  assert.equal(game.bag.holderId, 'p1');

  game.setInput('p1', { x: 1, y: 0 });
  for (let i = 0; i < 20; i++) game.step();
  assert.ok(Math.hypot(carrier.vx, carrier.vz) <= game.rules.carrierSpeed + 1e-8);

  carrier.x = 0;
  carrier.z = 0;
  carrier.vx = 0;
  carrier.vz = 0;
  attacker.x = -1;
  attacker.z = 0;
  attacker.vx = 0;
  attacker.vz = 0;
  game.setInput('p2', { x: 1, y: 0, hitCount: 0 });
  game.setInput('p2', { x: 1, y: 0, hitCount: 1 });
  game.step();
  assert.equal(game.bag.holderId, null);
  assert.equal(carrier.score, 0);

  const droppedAt = { x: game.bag.x, z: game.bag.z };
  carrier.x = 5;
  carrier.z = 3;
  carrier.vx = 0;
  carrier.vz = 0;
  attacker.x = droppedAt.x;
  attacker.z = droppedAt.z;
  attacker.vx = 0;
  attacker.vz = 0;
  game.setInput('p1', { x: 0, y: 0 });
  game.setInput('p2', { x: 0, y: 0, hitCount: 1 });
  game.advance(0.2);
  assert.equal(game.bag.holderId, 'p2');
  assert.equal(carrier.score, 0);
});

test('one press produces one shoulder action; cooldown does not repeat a held input', async () => {
  const { EvrakGame, STEP } = await loadLogic();
  const game = new EvrakGame({
    players: ['p1', 'p2'],
    seed: 12,
    rules: { readyTime: 0, timeLimit: 5 },
  });
  game.setInput('p1', { x: 1, y: 0, hitCount: 10 });
  game.step();
  game.drainEvents();
  game.setInput('p1', { x: 1, y: 0, hitCount: 11 });
  game.step();
  assert.equal(game.drainEvents().filter((event) => event.type === 'swing').length, 1);
  for (let i = 0; i < 70; i++) {
    game.setInput('p1', { x: 1, y: 0, hitCount: 11 });
    game.step(STEP);
  }
  assert.equal(game.drainEvents().filter((event) => event.type === 'swing').length, 0);
  game.setInput('p1', { x: 1, y: 0, hitCount: 12 });
  game.step();
  assert.equal(game.drainEvents().filter((event) => event.type === 'swing').length, 1);
  assert.equal(game.body('p1').score, 0);
});

test('delivery progress resets when the carrier is moved outside the active zone', async () => {
  const { EvrakGame } = await loadLogic();
  const game = new EvrakGame({
    players: ['p1', 'p2'],
    seed: 17,
    rules: { readyTime: 0, criticalAt: 10, timeLimit: 5 },
  });
  const carrier = game.body('p1');
  const target = game.targetPosition();
  carrier.x = target.x;
  carrier.z = target.z;
  game.bag.holderId = 'p1';
  for (let i = 0; i < 30; i++) game.step();
  assert.ok(carrier.deliveryProgress > 0.45 && carrier.deliveryProgress < 0.55);
  assert.equal(carrier.score, 0);

  carrier.x += 2;
  game.step();
  assert.equal(carrier.deliveryProgress, 0);
  carrier.x = target.x;
  carrier.z = target.z;
  for (let i = 0; i < 60; i++) game.step();
  assert.equal(carrier.score, 1);
  assert.equal(carrier.deliveries, 1);
});

test('2, 3 and 4 player equal finishes remain shared ties, never resolved by seat', async () => {
  const { EvrakGame } = await loadLogic();
  for (const count of [2, 3, 4]) {
    const game = new EvrakGame({ players: Array.from({ length: count }, (_, slot) => ({ id: `p${slot}`, slot })), seed: count });
    game.finish();
    assert.deepEqual(game.ranking, [Array.from({ length: count }, (_, slot) => `p${slot}`)]);
  }
});

test('seeded spawn rotation does not assign one seat the same location every match', async () => {
  const { EvrakGame } = await loadLogic();
  for (const count of [2, 3, 4]) {
    const positionCounts = Array.from({ length: count }, () => new Map());
    for (let seed = 1; seed <= 120; seed++) {
      const game = new EvrakGame({
        players: Array.from({ length: count }, (_, slot) => ({ id: `p${slot}`, slot })),
        seed,
      });
      game.bodies.forEach((body) => {
        const key = `${body.x},${body.z}`;
        positionCounts[body.slot].set(key, (positionCounts[body.slot].get(key) || 0) + 1);
      });
    }
    for (const counts of positionCounts) {
      assert.equal(counts.size, count, `${count} players: a seat must rotate through all spawn points`);
      for (const number of counts.values()) assert.ok(number >= 15 && number <= 105);
    }
  }
});

test('simultaneous pickup is seeded and does not consistently favor one player id', async () => {
  const { EvrakGame } = await loadLogic();
  let firstWins = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const game = new EvrakGame({
      players: ['p1', 'p2'],
      seed,
      rules: { readyTime: 0 },
    });
    for (const body of game.bodies) {
      body.x = 0;
      body.z = 0;
    }
    game.bag.availableAt = 0;
    game.step();
    const winner = game.bag.holderId;
    const replay = new EvrakGame({
      players: ['p1', 'p2'],
      seed,
      rules: { readyTime: 0 },
    });
    for (const body of replay.bodies) {
      body.x = 0;
      body.z = 0;
    }
    replay.bag.availableAt = 0;
    replay.step();
    assert.equal(replay.bag.holderId, winner);
    if (winner === 'p1') firstWins++;
  }
  assert.ok(firstWins >= 20 && firstWins <= 60);
});

test('server rejects stale, early, duplicate and wrong-target reports; score is server assigned', () => {
  const room = stubRoom();
  const game = gameModule.create(room, {});
  game.start();
  game.onTv({ a: 'go', match: 0 });
  assert.equal(game.sub, 'ready');
  game.onTv({ a: 'go', match: 1 });
  assert.equal(game.sub, 'fight');

  game.startedAt = Date.now() - 20000;
  game.bagAvailableAt = 0;
  game.onTv({ a: 'pickup', match: 1, id: 'unknown' });
  assert.equal(game.bagHolder, null);
  game.onTv({ a: 'pickup', match: 1, id: 'p1' });
  assert.equal(game.bagHolder, 'p1');
  game.onTv({ a: 'deliver', match: 1, id: 'p1', targetIndex: (game.targetAt() + 1) % 3, distance: 0, heldFor: 1, points: 999 });
  assert.equal(game.points.get('p1'), 0);
  game.onTv({ a: 'deliver', match: 1, id: 'p1', targetIndex: game.targetAt(), points: 999 });
  assert.equal(game.points.get('p1'), 0);
  game.onTv({ a: 'deliver', match: 1, id: 'p1', targetIndex: game.targetAt(), distance: 0, heldFor: 1, points: 999 });
  assert.equal(game.points.get('p1'), 1);
  assert.equal(game.deliveries.get('p1'), 1);
  game.onTv({ a: 'deliver', match: 1, id: 'p1', targetIndex: game.targetAt(), distance: 0, heldFor: 1, points: 999 });
  assert.equal(game.points.get('p1'), 1);

  game.bagAvailableAt = 0;
  game.onTv({ a: 'pickup', match: 1, id: 'p2' });
  game.startedAt = Date.now() - 46000;
  game.onTv({ a: 'deliver', match: 1, id: 'p2', targetIndex: game.targetAt(), distance: 0, heldFor: 1 });
  assert.equal(game.points.get('p2'), 5);
  assert.equal(game.criticalDelivered, true);
  assert.equal(game.ranking()[0][0], 'p2');
  game.dispose();
});

test('hits, bag drops and old match reports are guarded', () => {
  const room = stubRoom();
  const game = gameModule.create(room, {});
  game.start();
  game.onTv({ a: 'go', match: 1 });
  game.startedAt = Date.now() - 5000;
  game.bagAvailableAt = 0;
  game.onTv({ a: 'pickup', match: 1, id: 'p1' });
  game.onTv({ a: 'hit', match: 1, id: 'p1', by: 'p2' });
  assert.equal(game.bagHolder, null);
  assert.equal(game.hits.get('p2'), 1);
  assert.equal(game.drops.get('p2'), 1);
  assert.deepEqual(room.sent.at(-1), { id: 'p1', msg: { t: 'buzz', kind: 'hit' } });

  game.onLeadTvGone();
  assert.equal(game.match, 2);
  game.onTv({ a: 'go', match: 1 });
  assert.equal(game.sub, 'end');
  game.onTv({ a: 'go', match: 2 });
  assert.equal(game.sub, 'end');
  game.dispose();
});

test('Room accepts live reports only from its lead TV', () => {
  const roster = players(2);
  const room = new Room('LEAD');
  room.players = roster;
  room.phase = 'play';
  room.round = {
    key: 'evrak',
    mod: gameModule,
    out: new Set(),
    splashAt: new Map(),
    sabotageLeft: new Map(),
    bets: new Map(),
    tasks: new Map(),
  };
  room.game = gameModule.create(room, room.round);
  room.game.start();
  const tv1 = { send() {}, bufferedBytes: 0 };
  const tv2 = { send() {}, bufferedBytes: 0 };
  room.addTv(tv1);
  room.addTv(tv2);
  room.handleTv(tv2, { t: 'live', a: 'go', match: 1 });
  assert.equal(room.game.sub, 'ready');
  room.handleTv(tv1, { t: 'live', a: 'go', match: 1 });
  assert.equal(room.game.sub, 'fight');
  room.dispose();
});

test('50 seeded bot matches exercise 2, 3 and 4 player balance and report delivery outcomes', async () => {
  const { EvrakGame, OBSTACLES, STEP } = await loadLogic();
  const { makeRng } = await import(
    pathToFileURL(path.join(__dirname, '..', 'public', 'logic', 'rng.js')).href
  );
  const seedRng = makeRng(202503);
  const report = {
    matches: 0,
    players: { 2: 0, 3: 0, 4: 0 },
    durationTotal: 0,
    shortestDuration: Infinity,
    longestDuration: 0,
    deliveries: 0,
    deliveriesByPlayerCount: { 2: [0, 0], 3: [0, 0, 0], 4: [0, 0, 0, 0] },
    pointsByPlayerCount: { 2: [0, 0], 3: [0, 0, 0], 4: [0, 0, 0, 0] },
    bagTurnovers: 0,
    hitAttempts: 0,
    criticalDeliveries: 0,
    hits: 0,
    winsBySeat: [0, 0, 0, 0],
    winsBySeatAndPlayerCount: { 2: [0, 0], 3: [0, 0, 0], 4: [0, 0, 0, 0] },
    criticalLeaderChanges: 0,
    criticalFinalChanges: 0,
    tiedMatches: 0,
  };

  const segmentHitsBox = (from, to, box) => {
    let low = 0;
    let high = 1;
    for (const [start, end, min, max] of [
      [from.x, to.x, box.minX, box.maxX],
      [from.z, to.z, box.minZ, box.maxZ],
    ]) {
      const direction = end - start;
      if (Math.abs(direction) < 1e-8) {
        if (start < min || start > max) return false;
        continue;
      }
      const a = (min - start) / direction;
      const b = (max - start) / direction;
      low = Math.max(low, Math.min(a, b));
      high = Math.min(high, Math.max(a, b));
      if (low > high) return false;
    }
    return high >= 0 && low <= 1;
  };
  const botWaypoint = (body, goal, style, match) => {
    const clearance = body.r + 0.2;
    const boxes = OBSTACLES.map((box) => ({
      minX: box.minX - clearance,
      maxX: box.maxX + clearance,
      minZ: box.minZ - clearance,
      maxZ: box.maxZ + clearance,
    }));
    const nodes = [
      { x: body.x, z: body.z },
      goal,
      ...boxes.flatMap((box) => [
        { x: box.minX - 0.1, z: box.minZ - 0.1 },
        { x: box.minX - 0.1, z: box.maxZ + 0.1 },
        { x: box.maxX + 0.1, z: box.minZ - 0.1 },
        { x: box.maxX + 0.1, z: box.maxZ + 0.1 },
      ]),
    ];
    const distances = nodes.map(() => Infinity);
    const previous = nodes.map(() => -1);
    const visited = new Set();
    distances[0] = 0;
    while (visited.size < nodes.length) {
      let current = -1;
      for (let index = 0; index < nodes.length; index++) {
        if (!visited.has(index) && (current < 0 || distances[index] < distances[current])) current = index;
      }
      if (current < 0 || !Number.isFinite(distances[current])) break;
      if (current === 1) break;
      visited.add(current);
      for (let next = 1; next < nodes.length; next++) {
        if (visited.has(next) || boxes.some((box) => segmentHitsBox(nodes[current], nodes[next], box))) continue;
        const length = Math.hypot(nodes[next].x - nodes[current].x, nodes[next].z - nodes[current].z);
        const styleCost =
          style === 'flanker' && next > 1 && (nodes[next].z > 0) !== (match % 2 === 0) ? 0.2 : 0;
        const candidate = distances[current] + length + styleCost;
        if (candidate < distances[next]) {
          distances[next] = candidate;
          previous[next] = current;
        }
      }
    }
    if (!Number.isFinite(distances[1])) return goal;
    let first = 1;
    while (previous[first] > 0) first = previous[first];
    return nodes[first];
  };

  for (let match = 0; match < 50; match++) {
    const count = 2 + (match % 3);
    const game = new EvrakGame({
      players: Array.from({ length: count }, (_, slot) => ({ id: `p${slot}`, slot })),
      seed: Math.floor(seedRng.next() * 0xffffffff),
    });
    const hitCounts = new Map(game.bodies.map((body) => [body.id, 0]));
    const lastHitAt = new Map(game.bodies.map((body) => [body.id, -1000]));
    const styles = ['runner', 'flanker', 'guard', 'interceptor'];
    const styleById = new Map(
      game.bodies.map((body) => [body.id, styles[(body.slot + match) % styles.length]])
    );
    let scoresBeforeCriticalDelivery = null;
    let leadersBeforeCriticalDelivery = null;
    let ticks = 0;

    while (!game.finished) {
      if (ticks % 6 === 0) {
        for (const body of game.bodies) {
          let goalX = game.bag.x;
          let goalZ = game.bag.z;
          const holder = game.body(game.bag.holderId);
          if (holder === body) {
            const goal = game.targetPosition();
            goalX = goal.x;
            goalZ = goal.z;
          } else if (holder) {
            if (styleById.get(body.id) === 'guard') {
              const goal = game.targetPosition();
              goalX = (holder.x + goal.x) / 2;
              goalZ = (holder.z + goal.z) / 2;
            } else {
              goalX = holder.x;
              goalZ = holder.z;
            }
          }
          if (holder === body && styleById.get(body.id) === 'flanker') {
            const goal = game.targetPosition();
            if (Math.hypot(goal.x - body.x, goal.z - body.z) > 2.2) {
              goalX += match % 2 ? 0.8 : -0.8;
              goalZ += 0.55;
            }
          }
          const enemy = game.bodies
            .filter((other) => other !== body)
            .map((other) => ({ other, distance: Math.hypot(other.x - body.x, other.z - body.z) }))
            .sort((a, b) => a.distance - b.distance)[0];
          const style = styleById.get(body.id);
          const defendingAtGoal =
            holder === enemy?.other &&
            style === 'guard' &&
            Math.hypot(enemy.other.x - game.targetPosition().x, enemy.other.z - game.targetPosition().z) < 1.5;
          const canAttack = enemy && holder === enemy.other && (style === 'interceptor' || defendingAtGoal);
          if (canAttack && enemy.distance < 1.15 && ticks - lastHitAt.get(body.id) >= 180) {
            hitCounts.set(body.id, (hitCounts.get(body.id) + 1) & 255);
            lastHitAt.set(body.id, ticks);
            report.hitAttempts++;
            goalX = enemy.other.x;
            goalZ = enemy.other.z;
          }
          const waypoint = botWaypoint(body, { x: goalX, z: goalZ }, styleById.get(body.id), match);
          const dx = waypoint.x - body.x;
          const dz = waypoint.z - body.z;
          const distance = Math.hypot(dx, dz) || 1;
          game.setInput(body.id, {
            x: dx / distance,
            y: -dz / distance,
            hitCount: hitCounts.get(body.id),
          });
        }
      }

      const currentScores = Object.fromEntries(game.bodies.map((body) => [body.id, body.score]));
      game.step(STEP);
      const events = game.drainEvents();
      report.bagTurnovers += events.filter((event) => event.type === 'drop').length;
      const criticalDelivery = events.find((event) => event.type === 'delivery' && event.critical);
      if (criticalDelivery) {
        scoresBeforeCriticalDelivery = currentScores;
        const previousLeaders = Object.keys(currentScores).filter(
          (id) => currentScores[id] === Math.max(...Object.values(currentScores))
        );
        leadersBeforeCriticalDelivery = previousLeaders;
        const nextLeader = game.rank()[0];
        if (previousLeaders.every((id) => !nextLeader.includes(id))) report.criticalLeaderChanges++;
        report.criticalDeliveries++;
      }
      report.hits += events.filter((event) => event.type === 'hit').length;
      const deliveries = events.filter((event) => event.type === 'delivery');
      report.deliveries += deliveries.length;
      for (const delivery of deliveries) {
        const seat = game.body(delivery.id).slot;
        report.deliveriesByPlayerCount[count][seat]++;
        report.pointsByPlayerCount[count][seat] += delivery.points;
      }
      ticks++;
    }

    report.matches++;
    report.players[count]++;
    report.durationTotal += game.time;
    report.shortestDuration = Math.min(report.shortestDuration, game.time);
    report.longestDuration = Math.max(report.longestDuration, game.time);
    const winners = game.ranking[0];
    if (game.ranking.some((group) => group.length > 1)) report.tiedMatches++;
    for (const id of winners) {
      const seat = game.body(id).slot;
      report.winsBySeat[seat]++;
      report.winsBySeatAndPlayerCount[count][seat]++;
    }
    if (scoresBeforeCriticalDelivery) {
      assert.ok(game.criticalDelivered);
      if (leadersBeforeCriticalDelivery.every((id) => !winners.includes(id))) report.criticalFinalChanges++;
    }
  }

  const averageDuration = report.durationTotal / report.matches;
  assert.equal(report.matches, 50);
  assert.deepEqual(report.players, { 2: 17, 3: 17, 4: 16 });
  assert.ok(Math.abs(averageDuration - 63) < 0.001);
  assert.ok(report.deliveries > 0);
  assert.ok(report.criticalDeliveries > 0);
  assert.ok(report.hits > 0);
  console.log(
    `EVRAK_BOT_REPORT ${JSON.stringify({
      ...report,
      durationTotal: undefined,
      averageDuration: Number(averageDuration.toFixed(2)),
      deliveriesPerMatch: Number((report.deliveries / report.matches).toFixed(2)),
      turnoversPerMatch: Number((report.bagTurnovers / report.matches).toFixed(2)),
      hitSuccessRate: Number((report.hits / report.hitAttempts).toFixed(2)),
      criticalDeliveryRate: Number((report.criticalDeliveries / report.matches).toFixed(2)),
      criticalFinalChangeRate: Number(
        (report.criticalFinalChanges / Math.max(report.criticalDeliveries, 1)).toFixed(2)
      ),
      tieRate: Number((report.tiedMatches / report.matches).toFixed(2)),
    })}`
  );
});
