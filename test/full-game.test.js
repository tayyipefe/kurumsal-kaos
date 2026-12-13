'use strict';
// End-to-end: a TV and four fake phones play a whole game over real WebSockets.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const P = require('../public/shared/protocol');
const { startServer, tvClient, phoneClient, sleep } = require('./helpers');

const SCALE = 0.05;

// Each bot reacts to its phone view like a (very simple) human would.
function attachBot(ph, style) {
  const done = new Set();
  const once = (key, fn) => {
    if (done.has(key)) return;
    done.add(key);
    fn();
  };
  ph.onView = (v) => {
    const r = v.roundNo;
    switch (v.screen) {
      case 'info':
        once('intro', () => ph.send({ t: 'ready' }));
        break;
      case 'roundIntro':
        once(`ri${r}`, () => {
          if (v.task && v.task.needsAccept && v.task.accepted === null) {
            ph.send({ t: 'offer', accept: style.acceptOffer });
          }
          ph.send({ t: 'ready' });
        });
        break;
      case 'results':
        once(`res${r}`, () => ph.send({ t: 'ready' }));
        break;
      case 'kahve':
        if (v.sabotage && v.sabotage.left > 0 && v.sabotage.targets.length) {
          once(`sab${r}`, () => ph.send({ t: 'splash', target: v.sabotage.targets[0].id }));
        }
        if (v.sub === 'pour' && !v.out && !v.done) {
          once(`pour${v.cup}`, async () => {
            const period = [2600, 2100, 1700][v.cup - 1] * SCALE;
            const hold = Math.round(period * style.pour);
            ph.send({ t: 'input', a: 'pourStart' });
            await sleep(hold);
            ph.send({ t: 'input', a: 'pourStop', ms: hold });
          });
        }
        break;
      case 'butce':
        if (v.sub === 'decide') {
          once(`butce-bribe${r}`, () => {
            if (style.bribeTo !== undefined && v.targets[style.bribeTo]) {
              ph.send({ t: 'input', a: 'bribe', target: v.targets[style.bribeTo].id, amount: 50, msg: 0 });
            }
          });
          once(`butce-lock${r}`, () => {
            ph.send({ t: 'input', a: 'set', value: style.ask });
            setTimeout(() => ph.send({ t: 'input', a: 'lock' }), 30);
          });
        }
        break;
      case 'muzayede':
        if (v.sub === 'bid' && v.myBid === null) {
          once(`bid${v.index}`, () => {
            const amount = style.bid && v.me.money >= style.bid ? style.bid : 0;
            ph.send({ t: 'input', a: 'bid', amount });
          });
        }
        break;
      case 'asansor':
      case 'evrak':
        // The live controller: 20-byte input frames, a stick and a press counter.
        if (v.sub === 'fight' && !v.out) {
          once(`move${r}`, () => {
            let seq = 0;
            let hits = 0;
            ph.shover = setInterval(() => {
              seq = (seq + 1) & 0xffff;
              if (seq % 4 === 0) hits = (hits + 1) & 255;
              ph.sendInput({ seq, x: style.dir * 0.8, y: style.dir * 0.3, hitCount: hits });
            }, 16);
          });
        }
        break;
      case 'final':
        if (v.sub === 'choose' && !v.chosen) {
          once(`final${v.turn}`, () => {
            const msg = { t: 'input', a: 'choose', action: style.final };
            if (style.final === 'suck' && !v.canSuck) msg.action = 'work';
            if (msg.action === 'dig') msg.target = v.targets[0].id;
            if (v.me.items.length && v.turn === 1) {
              msg.item = v.me.items[0];
              if (msg.item === 'dosya') msg.itemTarget = v.targets[0].id;
            }
            ph.send(msg);
          });
        }
        break;
      default:
    }
    if (v.gossip) {
      if (!v.gossip.bet && v.gossip.betTargets.length) {
        once(`bet${r}`, () => ph.send({ t: 'bet', target: v.gossip.betTargets[0].id }));
      }
      if (v.gossip.splashTargets.length) {
        once(`gsplash${r}`, () => ph.send({ t: 'splash', target: v.gossip.splashTargets[0].id }));
      }
    }
    if ((!['asansor', 'evrak'].includes(v.screen) || v.out) && ph.shover) {
      clearInterval(ph.shover);
      ph.shover = null;
    }
  };
}

// The lead TV runs the live Asansör match like public/tv-asansor.js does: the rules step
// from the newest relayed frame of each seat, and what happens goes back to the server.
// Fast-forwarded: about 15 match seconds per real second.
async function runAsansorOnTv(tv) {
  const { AsansorGame, STEP } = await import(pathToFileURL(path.join(__dirname, '..', 'public', 'logic', 'asansor.js')).href);
  const s = tv.state;
  const match = s.game.match;
  const ids = s.game.roster.map((r) => r.id).filter((id) => !s.game.out.includes(id));
  const bySlot = new Map(s.game.roster.map((r) => [r.number - 1, r.id]));
  const game = new AsansorGame({ players: ids, seed: (s.game.seed + match * 7919) >>> 0 });
  const inputs = new Map();
  tv.onBinary = (bytes) => {
    const f = P.decodeHostFrame(bytes);
    if (f && bySlot.has(f.slot)) inputs.set(bySlot.get(f.slot), f);
  };
  const report = { relayed: 0, events: [] };
  await new Promise((resolve) => {
    const timer = setInterval(() => {
      for (let k = 0; k < 15; k++) {
        for (const b of game.bodies) game.setInput(b.id, inputs.get(b.id) || { x: 0, y: 0 });
        game.step(STEP);
        for (const e of game.drainEvents()) {
          report.events.push(e.type);
          if (e.type === 'go') tv.send({ t: 'live', a: 'go', match });
          else if (e.type === 'hit') tv.send({ t: 'live', a: 'hit', match, id: e.id });
          else if (e.type === 'fall') tv.send({ t: 'live', a: 'fall', match, id: e.id, by: e.by, step: game.steps });
          else if (e.type === 'end') {
            tv.send({ t: 'live', a: 'end', match, ranking: e.ranking });
            clearInterval(timer);
            resolve();
            return;
          }
        }
      }
    }, 16);
  });
  report.relayed = inputs.size;
  tv.onBinary = null;
  return report;
}

// The lead TV runs a live Evrak Kapışması match like phase 2's TV page will: the same rules
// file, stepped from the newest relayed frame of each seat; toReports gives the messages.
async function runEvrakOnTv(tv) {
  const L = await import(pathToFileURL(path.join(__dirname, '..', 'public', 'logic', 'evrak-kapismasi.js')).href);
  const s = tv.state;
  const match = s.game.match;
  const ids = s.game.roster.map((r) => r.id);
  const bySlot = new Map(s.game.roster.map((r) => [r.number - 1, r.id]));
  const game = new L.EvrakGame({ players: ids, seed: (s.game.seed + match * 7919) >>> 0 });
  const inputs = new Map();
  tv.onBinary = (bytes) => {
    const f = P.decodeHostFrame(bytes);
    if (f && bySlot.has(f.slot)) inputs.set(bySlot.get(f.slot), f);
  };
  const report = { relayed: 0, events: [], game };
  await new Promise((resolve) => {
    const timer = setInterval(() => {
      for (let k = 0; k < 15; k++) {
        for (const b of game.bodies) game.setInput(b.id, inputs.get(b.id) || { x: 0, y: 0 });
        game.step(L.STEP);
        const events = game.drainEvents();
        report.events.push(...events.map((e) => e.type));
        for (const m of L.toReports(events, match)) tv.send(m);
        if (game.phase === 'end') {
          clearInterval(timer);
          resolve();
          return;
        }
      }
    }, 16);
  });
  report.relayed = inputs.size;
  tv.onBinary = null;
  return report;
}

test('four phones play a whole game end to end', { timeout: 90000 }, async () => {
  const { game, port } = await startServer({ timeScale: SCALE });
  const tv = await tvClient(port);
  try {
    const room = tv.lastMsg('tvRoom');
    assert.match(room.code, /^[A-Z]{4}$/);
    assert.equal(room.joinUrl, `http://192.168.1.50:${port}/?oda=${room.code}`);
    assert.ok(room.qr.startsWith('<svg'), 'TV gets a QR code');

    // Wrong code is refused.
    const lost = await phoneClient(port, 'ZZZZ', 'Kayıp');
    assert.equal(lost.lastMsg('error').badCode, true);
    await lost.close();

    const names = ['Efe', 'Ayşe', 'Mert', 'Zeynep'];
    const phones = [];
    for (const n of names) phones.push(await phoneClient(port, room.code.toLowerCase(), n));
    phones.forEach((p) => assert.ok(p.lastMsg('joined'), `${p.label} joined`));
    const ids = phones.map((p) => p.lastMsg('joined').id);
    assert.equal(new Set(ids).size, 4);

    const fifth = await phoneClient(port, room.code, 'Fazla');
    assert.match(fifth.lastMsg('error').msg, /dolu/);
    await fifth.close();

    // Character pick; a taken character cannot be stolen.
    const chars = ['stajyer', 'muhasebe', 'itci', 'satisci'];
    phones.forEach((p, i) => p.send({ t: 'pickChar', charId: chars[i] }));
    await tv.waitFor((c) => c.state.players.every((p) => p.charId), 3000, 'all chars');
    phones[1].send({ t: 'pickChar', charId: 'stajyer' });
    await sleep(80);
    assert.equal(tv.state.players[1].charId, 'muhasebe');
    assert.equal(tv.state.canStart, true);

    // Only the host (first player) can start.
    phones[2].send({ t: 'start' });
    await sleep(80);
    assert.equal(tv.state.phase, 'lobby');

    const styles = [
      { pour: 0.8, ask: 100, bribeTo: 0, bid: 50, dir: 1, final: 'work', acceptOffer: true },
      { pour: 3.0, ask: 400, bid: 0, dir: -1, final: 'suck', acceptOffer: true },
      { pour: 0.7, ask: 250, bid: 100, dir: 1, final: 'guard', acceptOffer: false },
      { pour: 0.9, ask: 500, bribeTo: 1, bid: 50, dir: -1, final: 'dig', acceptOffer: true },
    ];
    phones.forEach((p, i) => attachBot(p, styles[i]));
    phones[0].send({ t: 'start' });
    await tv.waitFor((c) => c.state.phase === 'intro', 3000, 'intro');

    assert.equal(tv.state.intro.length, 5, 'the intro explains the evening');
    assert.ok(tv.state.plan.every((s) => s.state === 'next'));

    // Bölüm 1 only teaches the basics: a how-to card and the prizes, no secret tasks yet.
    await tv.waitFor((c) => c.state.phase === 'roundIntro' && c.state.round.key === 'kahve', 5000, 'kahve intro');
    const kahveInfo = tv.state.round;
    assert.equal(kahveInfo.guide.steps.length, 3);
    assert.deepEqual(kahveInfo.prizes, [300, 200, 100, 50]);
    assert.equal(kahveInfo.hasTasks, false);
    assert.deepEqual(kahveInfo.news, []);
    assert.deepEqual(tv.state.plan.map((s) => s.state), ['now', 'next', 'next', 'next', 'next', 'next']);
    await Promise.all(phones.map((p) => p.waitFor((c) => c.view.screen === 'roundIntro', 3000, 'kahve intro on phone')));
    assert.ok(phones.every((p) => !p.view.task), 'no secret task in the first round');
    assert.ok(phones.every((p) => p.view.help && p.view.help.guide.goal), 'the help button has the rules');

    // Kahve: bot 2 pours far too long and must overflow and turn gossip.
    await tv.waitFor((c) => c.state.phase === 'play' && c.state.game && c.state.game.key === 'kahve', 5000, 'kahve play');
    await phones[1].waitFor((c) => c.view.screen === 'kahve' && c.view.out && c.view.gossip, 8000, 'overflow gossip');
    await tv.waitFor((c) => c.state.phase === 'results' && c.state.results.key === 'kahve', 15000, 'kahve results');
    const kahveRows = tv.state.results.rows;
    assert.equal(kahveRows.find((r) => r.id === ids[1]).pos, 4, 'overflowing player is last');
    assert.ok(kahveRows.every((r) => r.task === null), 'no tasks in the first round');
    assert.ok(phones.some((p) => p.lastMsg('splash')), 'someone got coffee splashed');
    assert.equal(tv.state.next.key, 'butce', 'the results say what comes next');
    const isKahveRes = (m) => m.t === 'view' && m.v.screen === 'results' && m.v.roundNo === 1;
    await phones[0].waitFor((c) => c.msgs.some(isKahveRes), 3000, 'kahve results on phone');
    const kahveRes = phones[0].msgs.find(isKahveRes).v;
    assert.ok(kahveRes.finalPreview && kahveRes.next.key === 'butce', 'each phone sees what comes next and what its money is worth');

    // Bölüm 2 brings secret tasks, announced once on the TV; each task reaches only its owner.
    await tv.waitFor((c) => c.state.phase === 'roundIntro' && c.state.round.key === 'butce', 20000, 'butce intro');
    assert.equal(tv.state.round.news.length, 2, 'the new twist is announced');
    assert.equal(tv.state.round.prizes, null, 'bütçe pays the requests, not the places');
    assert.match(tv.state.round.guide.steps[1][1], /1\.000₺/);
    await Promise.all(phones.map((p) => p.waitFor((c) => c.view.screen === 'roundIntro' && c.view.task, 3000, 'task')));
    const taskTexts = phones.map((p) => p.view.task.text);
    const roomObj = game.rooms.get(room.code);
    phones.forEach((p, i) => assert.equal(roomObj.round.tasks.get(ids[i]).text, taskTexts[i]));

    // Bütçe: total 1250 > 1000 so it explodes and the greediest is fined.
    await tv.waitFor((c) => c.state.phase === 'results' && c.state.results.key === 'butce', 20000, 'butce results');
    const butce = tv.state.results;
    assert.ok(butce.rows.every((r) => r.task && typeof r.task.done === 'boolean'), 'tasks revealed at results');

    // Nothing secret leaked to the TV before the results.
    const tvBeforeResults = tv.raw.filter((m) => m.phase === 'roundIntro' || m.phase === 'play').map((m) => m.text);
    for (const t of taskTexts) assert.ok(!tvBeforeResults.some((x) => x.includes(t)), `task leaked to TV: ${t}`);
    assert.equal(butce.headline, 'Bütçe patladı!');
    assert.equal(butce.rows.find((r) => r.id === ids[3]).prize, -100);
    assert.equal(butce.rows.find((r) => r.id === ids[0]).prize, 50);
    const inboxes = phones.map((p) => p.msgs.filter((m) => m.t === 'view' && m.v.screen === 'butce').flatMap((m) => m.v.inbox));
    assert.ok(inboxes[1].some((x) => x.from === 'Efe' && x.amount === 50), 'Ayşe got the bribe');
    assert.ok(inboxes[2].length === 0, 'Mert saw no bribe');

    // Evrak Kapışması: the TV runs the live match from the phones' input frames and reports it;
    // the server's places follow the TV's ranking.
    assert.equal(tv.state.next.key, 'evrak', 'the bütçe results say Evrak comes next');
    await tv.waitFor((c) => c.state.phase === 'play' && c.state.game && c.state.game.key === 'evrak', 20000, 'evrak play');
    const evrak = await runEvrakOnTv(tv);
    assert.equal(evrak.relayed, 4, "every phone's live frames reached the TV");
    await tv.waitFor((c) => c.state.phase === 'results' && c.state.results.key === 'evrak', 20000, 'evrak results');
    for (const r of tv.state.results.rows) {
      const place = evrak.game.ranking.findIndex((g) => g.includes(r.id)) + 1;
      const before = evrak.game.ranking.slice(0, place - 1).reduce((n, g) => n + g.length, 0);
      assert.equal(r.pos, before + 1, `${r.id} place in Evrak`);
    }
    await Promise.all(phones.map((p) => p.waitFor((c) => !p.shover, 3000, 'evrak controllers stop')));

    // Müzayede: TV never learns who bought what.
    await tv.waitFor((c) => c.state.phase === 'results' && c.state.results.kind === 'auction', 20000, 'auction results');
    assert.ok(!tv.raw.some((m) => m.text.includes('winnerId')), 'auction winner hidden from TV');
    const ownedItems = phones.map((p) => p.view.me.items.length).reduce((a, b) => a + b, 0);
    const sold = tv.state.results.sales.filter((s) => s.price).length;
    assert.equal(ownedItems, sold, 'every sold item belongs to someone');

    // Asansör: the TV runs the live match from the phones' input frames and reports it.
    await tv.waitFor((c) => c.state.phase === 'play' && c.state.game && c.state.game.key === 'asansor', 15000, 'asansor play');
    const live = await runAsansorOnTv(tv);
    assert.equal(live.relayed, 4, "every phone's live frames reached the TV");
    assert.ok(live.events.includes('fall'), 'somebody fell');
    await tv.waitFor((c) => c.state.phase === 'results' && c.state.results.key === 'asansor', 20000, 'asansor results');
    assert.equal(tv.state.results.rows.length, 4);
    assert.ok(phones.every((p) => !p.shover), 'controllers stop sending after the match');

    // Final and game over.
    await tv.waitFor((c) => c.state.phase === 'roundIntro' && c.state.round.key === 'final', 10000, 'final intro');
    assert.ok(tv.state.final.startSteps, 'start steps shown');
    await tv.waitFor((c) => c.state.phase === 'gameOver', 40000, 'game over');
    const fin = tv.state.results;
    assert.equal(fin.kind, 'final');
    assert.equal(fin.rows.length, 4);
    assert.equal(fin.rows[0].pos, 1);
    assert.ok(Array.isArray(fin.awards));
    await Promise.all(phones.map((p) => p.waitFor((c) => c.view.screen === 'gameOver', 3000, 'phone game over')));

    // Host can return everyone to the lobby for another game.
    phones[0].send({ t: 'restart' });
    await tv.waitFor((c) => c.state.phase === 'lobby', 3000, 'back to lobby');
    assert.equal(tv.state.players.length, 4);
  } finally {
    await game.close();
  }
});

test('Evrak Kapışması plays as a round of the party: tasks hidden, results, next game, lobby', { timeout: 90000 }, async () => {
  const { game, port } = await startServer({ timeScale: SCALE, schedule: ['kahve', 'evrak', 'butce'] });
  const tv = await tvClient(port);
  try {
    const code = tv.lastMsg('tvRoom').code;
    const names = ['Efe', 'Ayşe', 'Mert', 'Zeynep'];
    const phones = [];
    for (const n of names) phones.push(await phoneClient(port, code, n));
    const styles = [
      { pour: 0.8, ask: 100, dir: 1, acceptOffer: true },
      { pour: 0.9, ask: 200, dir: -1, acceptOffer: true },
      { pour: 0.7, ask: 250, dir: 1, acceptOffer: false },
      { pour: 0.9, ask: 300, dir: -1, acceptOffer: true },
    ];
    const chars = ['stajyer', 'muhasebe', 'itci', 'satisci'];
    phones.forEach((p, i) => p.send({ t: 'pickChar', charId: chars[i] }));
    await tv.waitFor((c) => c.state.players.every((p) => p.charId), 3000, 'all chars');
    phones.forEach((p, i) => attachBot(p, styles[i]));
    await sleep(80);
    phones[0].send({ t: 'start' });
    await tv.waitFor((c) => c.state.phase === 'intro', 3000, 'intro');

    await tv.waitFor((c) => c.state.phase === 'roundIntro' && c.state.round.key === 'evrak', 30000, 'evrak intro');
    assert.match(tv.state.round.guide.steps[1][1], /OMUZ HAMLESİ/);
    await Promise.all(phones.map((p) => p.waitFor((c) => c.view.screen === 'roundIntro' && c.view.task, 3000, 'task')));
    const taskTexts = phones.map((p) => p.view.task.text);

    await tv.waitFor((c) => c.state.phase === 'play' && c.state.game && c.state.game.key === 'evrak', 15000, 'evrak play');
    assert.deepEqual(tv.state.game.roster.map((r) => r.symbol), ['●', '■', '▲', '◆']);
    const live = await runEvrakOnTv(tv);
    assert.equal(live.relayed, 4, "every phone's live frames reached the TV");
    assert.ok(live.events.includes('windup'), 'the phones\' presses became moves');
    await tv.waitFor((c) => c.state.phase === 'results' && c.state.results.key === 'evrak', 20000, 'evrak results');
    const rows = tv.state.results.rows;
    assert.equal(rows.length, 4);
    // The server's places agree with the TV's ranking.
    for (const r of rows) {
      const place = live.game.ranking.findIndex((g) => g.includes(r.id)) + 1;
      const before = live.game.ranking.slice(0, place - 1).reduce((n, g) => n + g.length, 0);
      assert.equal(r.pos, before + 1, `${r.id} place`);
    }
    assert.ok(rows.every((r) => r.task && typeof r.task.done === 'boolean'), 'tasks revealed at results');
    const tvBeforeResults = tv.raw.filter((m) => m.phase === 'roundIntro' || m.phase === 'play').map((m) => m.text);
    for (const t of taskTexts) assert.ok(!tvBeforeResults.some((x) => x.includes(t)), `task leaked to TV: ${t}`);
    await Promise.all(phones.map((p) => p.waitFor((c) => c.view.screen === 'results', 3000, 'evrak results on phone')));
    assert.ok(phones.every((p) => !p.shover), 'controllers stop sending after the match');
    assert.equal(tv.state.next.key, 'butce');

    await tv.waitFor((c) => c.state.phase === 'results' && c.state.results.key === 'butce', 30000, 'butce results');
    await tv.waitFor((c) => c.state.phase === 'gameOver', 30000, 'game over');
    phones[0].send({ t: 'restart' });
    await tv.waitFor((c) => c.state.phase === 'lobby', 3000, 'back to lobby');
    assert.equal(tv.state.players.length, 4);
  } finally {
    await game.close();
  }
});
