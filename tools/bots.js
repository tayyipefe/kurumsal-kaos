'use strict';
// Dev helper: adds bot players to a running room so you can try the game alone.
// Usage: node tools/bots.js <ROOM CODE> [count=2] [port=3000] [--kumanda]
//   --kumanda  each bot also streams live input frames at 60 Hz (stick in circles, taps),
//              to watch on the /kumanda-testi page.

const P = require('../public/shared/protocol');
const argv = process.argv.slice(2);
const streamInput = argv.includes('--kumanda');
const [code, countArg, portArg] = argv.filter((a) => !a.startsWith('--'));
if (!code) {
  console.log('Kullanım: node tools/bots.js ODAKODU [bot sayısı] [port] [--kumanda]');
  process.exit(1);
}
const count = Number(countArg) || 2;
const port = Number(portArg) || 3000;
const NAMES = ['Bot Bülent', 'Bot Nur', 'Bot Cem'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);

/** Live input stream like a phone's controller: 60 frames a second, presses as running counters. */
function startStream(ws, slot) {
  let seq = 0;
  let hits = 0;
  let jumps = 0;
  const t0 = Date.now();
  const timer = setInterval(() => {
    if (ws.readyState !== 1) return clearInterval(timer);
    const t = (Date.now() - t0) / 1000 + slot * 1.7;
    seq++;
    if (seq % 45 === 0) hits++;
    if (seq % 80 === 0) jumps++;
    const holdHit = seq % 45 < 4;
    ws.send(
      P.encodeInput({
        seq,
        time: Date.now(),
        x: Math.cos(t * 1.3),
        y: Math.sin(t * 1.3),
        buttons: holdHit ? P.BTN_HIT : 0,
        hitCount: hits,
        jumpCount: jumps,
      })
    );
  }, 1000 / 60);
}

/**
 * Asansör Kavgası: a bot thumb on the phone controller. It cannot see the TV, so it takes
 * short walks in random directions (never far from where it started) and taps shove often.
 */
function playElevator(ws) {
  let seq = 0;
  let hits = 0;
  let x = 0;
  let y = 0;
  let travelX = 0;
  let travelY = 0;
  let next = 0;
  const timer = setInterval(() => {
    if (ws.readyState !== 1) return clearInterval(timer);
    seq++;
    if (--next <= 0) {
      // A new short walk; leaning back toward the start keeps it on the floor a while.
      const a = Math.random() * Math.PI * 2;
      x = Math.cos(a) * 0.6 - travelX * 0.25;
      y = Math.sin(a) * 0.6 - travelY * 0.25;
      next = Math.round(rnd(12, 40));
      if (Math.random() < 0.35) [x, y] = [0, 0];
    }
    travelX += x / 60;
    travelY += y / 60;
    if (Math.random() < 0.025) hits++;
    ws.send(P.encodeInput({ seq, time: Date.now(), x, y, hitCount: hits }));
  }, 1000 / 60);
  return () => clearInterval(timer);
}

function bot(name) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const send = (o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
  const input = (o) => send({ t: 'input', ...o });
  const done = new Set();
  let splashing = null;
  let elevator = null;
  const once = (k, fn) => {
    if (!done.has(k)) {
      done.add(k);
      fn();
    }
  };
  ws.addEventListener('open', () => send({ t: 'join', code, name }));
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.t === 'error') console.log(name, 'hata:', m.msg);
    if (m.t === 'joined' && streamInput) startStream(ws, m.slot);
    if (m.t !== 'view') return;
    const v = m.v;
    const r = v.roundNo;
    if (v.screen !== 'asansor' && elevator) {
      elevator();
      elevator = null;
    }
    switch (v.screen) {
      case 'lobby': {
        if (!v.me.charId) {
          const free = v.chars.filter((c) => !c.takenBy);
          if (free.length) once(`pick${free.length}`, () => send({ t: 'pickChar', charId: free[free.length - 1].id }));
        }
        break;
      }
      case 'info':
      case 'roundIntro':
      case 'results':
        if (!v.ready) {
          once(`ready:${v.screen}:${r}`, async () => {
            if (v.task && v.task.needsAccept && v.task.accepted === null) send({ t: 'offer', accept: Math.random() < 0.5 });
            await sleep(rnd(1500, 4000));
            send({ t: 'ready' });
          });
        }
        break;
      case 'kahve':
        if (v.sub === 'pour' && !v.out && !v.done) {
          once(`pour${v.cup}`, async () => {
            await sleep(rnd(200, 900));
            const hold = [2600, 2100, 1700][v.cup - 1] * rnd(0.6, 1.02);
            input({ a: 'pourStart' });
            await sleep(hold);
            input({ a: 'pourStop', ms: Math.round(hold) });
          });
        }
        if (v.sabotage && v.sabotage.left && v.sabotage.targets.length) {
          once(`sab${r}`, () => {
            const t = v.sabotage.targets[Math.floor(rnd(0, v.sabotage.targets.length))].id;
            setTimeout(() => send({ t: 'splash', target: t }), rnd(500, 2500));
          });
        }
        break;
      case 'butce':
        if (v.sub === 'decide') {
          once(`butce${r}`, async () => {
            await sleep(rnd(2000, 6000));
            if (v.targets.length && v.me.money >= 50 && Math.random() < 0.6) {
              input({ a: 'bribe', target: v.targets[0].id, amount: 50, msg: Math.floor(rnd(0, 4)) });
            }
            input({ a: 'lock', value: Math.round(rnd(0, 10)) * 50 });
          });
        }
        break;
      case 'muzayede':
        if (v.sub === 'bid' && v.myBid === null) {
          once(`bid${v.index}`, async () => {
            await sleep(rnd(1500, 5000));
            const max = Math.floor(v.me.money / 50) * 50;
            input({ a: 'bid', amount: max >= 50 && Math.random() < 0.6 ? 50 * Math.ceil(rnd(1, max / 50)) : 0 });
          });
        }
        break;
      case 'asansor':
        if (!v.out && !elevator) elevator = playElevator(ws);
        if (v.out && elevator) {
          elevator();
          elevator = null;
        }
        break;
      case 'final':
        if (v.sub === 'choose' && !v.chosen) {
          once(`final${v.turn}`, async () => {
            await sleep(rnd(1500, 5000));
            const acts = ['work', 'guard', 'dig'].concat(v.canSuck ? ['suck'] : []);
            const action = acts[Math.floor(rnd(0, acts.length))];
            const msg = { a: 'choose', action };
            if (action === 'dig') msg.target = v.targets[Math.floor(rnd(0, v.targets.length))].id;
            if (v.me.items.length && Math.random() < 0.5) {
              msg.item = v.me.items[0];
              if (msg.item === 'dosya') msg.itemTarget = v.targets[0].id;
            }
            input(msg);
          });
        }
        break;
      default:
    }
    if (v.gossip) {
      if (!v.gossip.bet && v.gossip.betTargets.length) {
        once(`bet${r}`, () => send({ t: 'bet', target: v.gossip.betTargets[0].id }));
      }
      if (v.gossip.splashTargets.length && !splashing) {
        splashing = setInterval(() => {
          if (ws.readyState !== 1) return clearInterval(splashing);
          send({ t: 'splash', target: v.gossip.splashTargets[0].id });
        }, 6500);
        setTimeout(() => {
          clearInterval(splashing);
          splashing = null;
        }, 30000);
      }
    }
  });
  ws.addEventListener('close', () => console.log(name, 'ayrıldı'));
}

for (let i = 0; i < count; i++) bot(NAMES[i % NAMES.length]);
console.log(`${count} bot ${code} odasına katılıyor…`);
