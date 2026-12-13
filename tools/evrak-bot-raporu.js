'use strict';
// Dev helper: plays seeded Evrak Kapışması bot matches (the real rules, no screen) and prints
// the balance numbers phase 1 asks for. With --md it also writes docs/EVRAK_BOT_RAPORU.md.
// Usage: node tools/evrak-bot-raporu.js [maç sayısı her oyuncu sayısı için=20] [--md]
// Bots are not people: this checks the rules and the balance, it is not a playtest.

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const pct = (a, b) => (b ? `%${Math.round((100 * a) / b)}` : '-');
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);

async function main() {
  const args = process.argv.slice(2);
  const writeMd = args.includes('--md');
  const perCount = Number(args.find((a) => /^\d+$/.test(a))) || 20;
  const load = (rel) => import(pathToFileURL(path.join(__dirname, '..', 'public', rel)).href);
  const L = { ...(await load('logic/evrak-kapismasi.js')), ...(await load('logic/evrak-bot.js')) };

  const matches = [];
  for (const n of [2, 3, 4]) {
    for (let k = 1; k <= perCount; k++) {
      const seed = n * 1000 + k;
      const ids = Array.from({ length: n }, (_, i) => `s${i + 1}`);
      const g = new L.EvrakGame({ players: ids, seed });
      // Strategy and skill rotate over the seats from match to match, so no seat always
      // gets the strongest bot.
      const plan = ids.map((id, i) => ({ id, strategy: L.STRATEGIES[(i + k) % 4], skill: 0.4 + ((i + k) % 6) * 0.1 }));
      const bots = plan.map((p, i) => new L.EvrakBot(g, p.id, { seed: seed * 17 + i, strategy: p.strategy, skill: p.skill }));
      const ev = [];
      let guard = 0;
      while (g.phase !== 'end' && guard++ < 60 * 120) {
        for (const b of bots) g.setInput(b.id, b.update(L.STEP));
        g.step();
        ev.push(...g.drainEvents());
      }
      const rows = g.bodies.map((b) => ({ id: b.id, points: b.points, deliveries: b.deliveries, holdSteps: b.holdSteps }));
      const winners = g.ranking[0];
      const crit = ev.find((e) => e.type === 'deliver' && e.critical);
      const changed = (worth) => {
        if (!crit) return false;
        const alt = rows.map((r) => (r.id === crit.id ? { ...r, points: r.points - 5 + worth, deliveries: r.deliveries - (worth ? 0 : 1) } : r));
        const w = L.rankScores(alt)[0];
        return w.slice().sort().join() !== winners.slice().sort().join();
      };
      const firstDeliver = ev.find((e) => e.type === 'deliver');
      matches.push({
        n,
        seed,
        plan,
        rows,
        winners,
        tie: winners.length > 1,
        scoreless: rows.every((r) => r.points === 0),
        handoffs: g.handoffs,
        picks: ev.filter((e) => e.type === 'pick').length,
        windups: ev.filter((e) => e.type === 'windup').length,
        landed: ev.filter((e) => e.type === 'hit' && !e.immune).length,
        drops: ev.filter((e) => e.type === 'drop').length,
        deliveries: ev.filter((e) => e.type === 'deliver').length,
        fight: g.fightTime,
        firstDeliver: firstDeliver ? firstDeliver.t - g.rules.readyTime : null,
        critSpawned: g.criticalSpawned,
        critDelivered: !!crit,
        critChanged0: changed(0),
        critChanged1: changed(1),
        staggers: ev.filter((e) => e.type === 'stagger').length,
        nan: g.bodies.some((b) => !Number.isFinite(b.x) || !Number.isFinite(b.z)),
      });
    }
  }

  const out = [];
  const say = (s = '') => out.push(s);
  say(`# Evrak Kapışması — seeded bot raporu (Aşama 1)`);
  say();
  say(`Bu rapor botlarla üretildi, insan testi değildir. Botlar telefonla aynı girdiyi (çubuk + basış sayacı) kullanır.`);
  say(`Komut: \`node tools/evrak-bot-raporu.js ${perCount} --md\`. Tohumlar: 2 kişi 2001-${2000 + perCount}, 3 kişi 3001-${3000 + perCount}, 4 kişi 4001-${4000 + perCount}.`);
  say(`Bot tarzları: kisa (ortadaki kayan camdan), guvenli (yan koridordan), avci (taşıyanı kovalar), bekci (arşivde bekler). Tarz ve beceri (0,4-0,9) her maçta koltuklar arasında döner.`);
  say();
  say(`Toplam maç: ${matches.length}. NaN/sonsuz konum: ${matches.filter((m) => m.nan).length}.`);
  say();
  say(`| Oyuncu | Maç | Berabere 1.lik | Hiç puan yok | Teslim/maç | El değişimi/maç (min-ort-maks) | Hamle/maç | İsabet | Düşürme/maç | İlk teslim (ort sn) |`);
  say(`|---|---|---|---|---|---|---|---|---|---|`);
  for (const n of [2, 3, 4]) {
    const ms = matches.filter((m) => m.n === n);
    const hs = ms.map((m) => m.handoffs);
    const fd = ms.filter((m) => m.firstDeliver !== null).map((m) => m.firstDeliver);
    say(`| ${n} | ${ms.length} | ${pct(ms.filter((m) => m.tie).length, ms.length)} | ${pct(ms.filter((m) => m.scoreless).length, ms.length)} | ${f1(avg(ms.map((m) => m.deliveries)))} | ${Math.min(...hs)}-${f1(avg(hs))}-${Math.max(...hs)} | ${f1(avg(ms.map((m) => m.windups)))} | ${pct(ms.reduce((a, m) => a + m.landed, 0), ms.reduce((a, m) => a + m.windups, 0))} | ${f1(avg(ms.map((m) => m.drops)))} | ${fd.length ? f1(avg(fd)) : '-'} (${fd.length}/${ms.length} maçta) |`);
  }
  say();
  say(`Maç süresi: her maç sabit ${matches[0].fight.toFixed(0)} sn oyun + 3 sn geri sayım (en kısa ${Math.min(...matches.map((m) => m.fight)).toFixed(1)}, en uzun ${Math.max(...matches.map((m) => m.fight)).toFixed(1)} sn). Erken biten maç yok; süre kuralı böyle.`);
  say();
  say(`## Koltuğa göre kazanma (tek başına 1.)`);
  say();
  say(`| Oyuncu | ${[1, 2, 3, 4].map((s) => `Koltuk ${s}`).join(' | ')} | Berabere |`);
  say(`|---|---|---|---|---|---|`);
  for (const n of [2, 3, 4]) {
    const ms = matches.filter((m) => m.n === n);
    const cells = [1, 2, 3, 4].map((s) => (s <= n ? pct(ms.filter((m) => !m.tie && m.winners[0] === `s${s}`).length, ms.length) : '-'));
    say(`| ${n} | ${cells.join(' | ')} | ${pct(ms.filter((m) => m.tie).length, ms.length)} |`);
  }
  say();
  say(`## Koltuğa göre ortalama teslim puanı`);
  say();
  say(`| Oyuncu | ${[1, 2, 3, 4].map((s) => `Koltuk ${s}`).join(' | ')} |`);
  say(`|---|---|---|---|---|`);
  for (const n of [2, 3, 4]) {
    const ms = matches.filter((m) => m.n === n);
    const cells = [1, 2, 3, 4].map((s) => (s <= n ? f1(avg(ms.map((m) => m.rows[s - 1].points))) : '-'));
    say(`| ${n} | ${cells.join(' | ')} |`);
  }
  say();
  say(`## Bot tarzına göre (bilgi için)`);
  say();
  say(`| Tarz | Oyuncu-maç | Tek başına 1. | Ortalama puan |`);
  say(`|---|---|---|---|`);
  for (const st of L.STRATEGIES) {
    const seats = matches.flatMap((m) => m.plan.map((p, i) => ({ m, p, i })).filter((x) => x.p.strategy === st));
    const wins = seats.filter((x) => !x.m.tie && x.m.winners[0] === x.p.id).length;
    say(`| ${st} | ${seats.length} | ${pct(wins, seats.length)} | ${f1(avg(seats.map((x) => x.m.rows[x.i].points)))} |`);
  }
  say();
  say(`## Kritik çanta (son 15 sn, 3 + 2 = 5 puan)`);
  say();
  say(`| Oyuncu | Çıktı | Teslim edildi | Sonucu değiştirdi (0 sayılsaydı) | Sonucu değiştirdi (1 sayılsaydı) |`);
  say(`|---|---|---|---|---|`);
  for (const n of [2, 3, 4]) {
    const ms = matches.filter((m) => m.n === n);
    say(`| ${n} | ${pct(ms.filter((m) => m.critSpawned).length, ms.length)} | ${pct(ms.filter((m) => m.critDelivered).length, ms.length)} | ${pct(ms.filter((m) => m.critChanged0).length, ms.length)} | ${pct(ms.filter((m) => m.critChanged1).length, ms.length)} |`);
  }
  const all = matches.length;
  say();
  say(`Tümü: kritik çanta ${pct(matches.filter((m) => m.critSpawned).length, all)} maçta çıktı, ${pct(matches.filter((m) => m.critDelivered).length, all)} maçta teslim edildi; ${pct(matches.filter((m) => m.critChanged0).length, all)} maçta birinciyi o belirledi (teslim edilmeseydi birinci değişirdi), ${pct(matches.filter((m) => m.critChanged1).length, all)} maçta 1 puanlık olsaydı birinci değişirdi.`);
  say(`Kural: son 15 saniye başlarken (2 sn önce duyurulur) oyundaki normal çanta puansız geri alınır ve kritik çanta ortada çıkar; bu yüzden her maçta tam bir kez çıkar.`);

  const text = out.join('\n');
  console.log(text);
  if (writeMd) {
    const file = path.join(__dirname, '..', 'docs', 'EVRAK_BOT_RAPORU.md');
    fs.writeFileSync(file, `${text}\n`);
    console.log(`\nYazıldı: ${path.relative(process.cwd(), file)}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
