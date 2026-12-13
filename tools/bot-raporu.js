'use strict';
// Dev helper: plays Asansör Kavgası bot matches (the real rules, no screen) and prints how
// long they last. Usage: node tools/bot-raporu.js [tohum sayısı=20] [oyuncu=4]
// Bots are the same as in test/asansor-mantik.test.js (skill 0.4 .. 0.9 spread by seed).

const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function main() {
  const [countArg, playersArg] = process.argv.slice(2);
  const count = Number(countArg) || 20;
  const n = Math.min(4, Math.max(2, Number(playersArg) || 4));
  const load = (rel) => import(pathToFileURL(path.join(__dirname, '..', 'public', rel)).href);
  const { AsansorGame, STEP, RULES } = await load('logic/asansor.js');
  const { Bot } = await load('logic/bot.js');

  const rows = [];
  for (let seed = 1; seed <= count; seed++) {
    const ids = Array.from({ length: n }, (_, i) => i + 1);
    const g = new AsansorGame({ players: ids, seed });
    const bots = ids.map((id, i) => new Bot(g, id, { seed: seed * 10 + i, skill: 0.4 + ((seed + i) % 6) * 0.1 }));
    let guard = 0;
    while (g.phase !== 'end' && guard++ < 60 * 70) {
      for (const b of bots) g.setInput(b.id, b.update(STEP));
      g.step();
    }
    const fell = g.bodies.filter((b) => b.state !== 'stand').map((b) => b.fellAt).sort((a, b) => a - b);
    const pushOuts = Object.values(g.stats.pushOuts).reduce((s, k) => s + k, 0);
    rows.push({ seed, fight: g.fightTime, first: fell.length ? fell[0] : null, falls: fell.length, pushOuts, timeUp: g.fightTime >= RULES.timeLimit - 0.01, winner: g.ranking[0].join('+') });
  }

  const s = (x) => `${x.toFixed(1)} sn`;
  const stats = (xs) => ({ min: Math.min(...xs), avg: xs.reduce((a, b) => a + b, 0) / xs.length, max: Math.max(...xs) });
  console.log(`Asansör Kavgası, ${count} tohum, ${n} bot (kavga süresi; öncesinde ${RULES.readyTime} sn geri sayım var)\n`);
  console.log('tohum  kavga    ilk düşüş  düşüş  itilerek  süre doldu  kazanan');
  for (const r of rows) {
    console.log(`${String(r.seed).padStart(5)}  ${s(r.fight).padStart(7)}  ${(r.first === null ? '-' : s(r.first)).padStart(9)}  ${String(r.falls).padStart(5)}  ${String(r.pushOuts).padStart(8)}  ${(r.timeUp ? 'evet' : '').padStart(10)}  ${r.winner}`);
  }
  const f = stats(rows.map((r) => r.fight));
  const firsts = rows.filter((r) => r.first !== null).map((r) => r.first);
  const e = stats(firsts);
  const falls = rows.reduce((a, r) => a + r.falls, 0);
  const pushed = rows.reduce((a, r) => a + r.pushOuts, 0);
  console.log(`\nKavga süresi: en kısa ${s(f.min)}, ortalama ${s(f.avg)}, en uzun ${s(f.max)}`);
  console.log(`İlk düşüş: en erken ${s(e.min)}, ortalama ${s(e.avg)}, en geç ${s(e.max)} (${firsts.length}/${rows.length} maçta)`);
  console.log(`Süre dolan maç: ${rows.filter((r) => r.timeUp).length}/${rows.length}; ${falls} düşüşün ${pushed} tanesi itilerek`);
  console.log(`Maç başına ekranda (geri sayım + kavga): ortalama ${s(f.avg + RULES.readyTime)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
