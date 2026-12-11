/* TV / computer screen: shows the shared game, never anyone's secrets. */
(function () {
  'use strict';
  const { avatar, host, money, esc, ITEM_NAME, ACTION, COLOR, planHtml, guideHtml, newsHtml, roundLabel, icon, MOVE_ICON } = window.KK;
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');

  let ws = null;
  let refused = false; // set when the server refuses this screen as a TV; stops reconnecting
  let S = null;
  let room = null;
  let deadline = 0;
  let totalMs = 1;
  let lastDeadline = -1;
  let screenKey = '';
  let screen = null;
  const seenNews = new Set();

  const P = (id) => (S ? S.players.find((p) => p.id === id) : null);
  const nameOf = (id) => (P(id) ? P(id).name : '?');
  const charOf = (id) => (P(id) ? P(id).charId : 'stajyer');
  const h = (html) => {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  };

  // ---------------- sound ----------------
  let actx = null;
  let soundOn = false;
  function sfx(kind) {
    if (!soundOn || !actx) return;
    const t = actx.currentTime;
    const tone = (freq, start, dur, type = 'sine', vol = 0.18, endFreq) => {
      const o = actx.createOscillator();
      const g = actx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t + start);
      if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + start + dur);
      g.gain.setValueAtTime(vol, t + start);
      g.gain.exponentialRampToValueAtTime(0.001, t + start + dur);
      o.connect(g).connect(actx.destination);
      o.start(t + start);
      o.stop(t + start + dur + 0.05);
    };
    const noise = (dur, vol, freq) => {
      const buf = actx.createBuffer(1, Math.floor(actx.sampleRate * dur), actx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const src = actx.createBufferSource();
      const f = actx.createBiquadFilter();
      const g = actx.createGain();
      f.type = 'lowpass';
      f.frequency.value = freq;
      g.gain.value = vol;
      src.buffer = buf;
      src.connect(f).connect(g).connect(actx.destination);
      src.start();
    };
    if (kind === 'ding') { tone(880, 0, 0.25); tone(1320, 0.12, 0.35); }
    if (kind === 'tick') tone(1000, 0, 0.06, 'square', 0.06);
    if (kind === 'splash') noise(0.5, 0.35, 900);
    if (kind === 'boom') { noise(0.9, 0.6, 300); tone(90, 0, 0.6, 'sawtooth', 0.15, 40); }
    if (kind === 'fall') tone(700, 0, 0.7, 'triangle', 0.15, 120);
    if (kind === 'coin') { tone(988, 0, 0.1, 'square', 0.08); tone(1319, 0.08, 0.25, 'square', 0.08); }
    if (kind === 'fanfare') [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.16, 0.5, 'triangle', 0.16));
  }
  $('btnSound').onclick = () => {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    actx.resume();
    soundOn = !soundOn;
    $('btnSound').textContent = soundOn ? '🔊 Ses açık' : '🔇 Ses kapalı';
    if (soundOn) sfx('ding');
  };
  $('btnFull').onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  };

  // ---------------- connection ----------------
  function connect() {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      $('conn').classList.remove('show');
      let saved = null;
      try {
        saved = JSON.parse(sessionStorage.getItem('kk_tv') || 'null');
      } catch {
        saved = null;
      }
      ws.send(JSON.stringify({ t: 'tv', code: saved && saved.code, key: saved && saved.key }));
    };
    ws.onmessage = (ev) => {
      // Live input frames (22 bytes each) are for live mini-games; screens that use them define input().
      if (typeof ev.data !== 'string') {
        if (screen && screen.input) screen.input(new Uint8Array(ev.data));
        return;
      }
      onMsg(JSON.parse(ev.data));
    };
    ws.onclose = () => {
      $('conn').classList.add('show');
      if (!refused) setTimeout(connect, 1000);
    };
  }

  function onMsg(m) {
    if (m.t === 'error') {
      // The TV screen only opens on the computer that runs the game.
      refused = true;
      $('conn').textContent = m.msg;
      $('conn').classList.add('show');
    } else if (m.t === 'tvRoom') {
      room = m;
      sessionStorage.setItem('kk_tv', JSON.stringify({ code: m.code, key: m.key }));
      screenKey = '';
    } else if (m.t === 'state') {
      const prev = S;
      S = m.s;
      if (S.deadline !== lastDeadline) {
        lastDeadline = S.deadline;
        deadline = S.deadline ? performance.now() + m.left : 0;
        totalMs = Math.max(1, m.left);
      }
      render(prev);
    } else if (m.t === 'tick' && screen && screen.tick) {
      screen.tick(m);
    }
  }

  // ---------------- frame: top bar, timer, score bar, news ----------------
  function renderTop() {
    let title = 'Kurumsal Kaos';
    let ic = '';
    let sub = '';
    if (S.phase === 'lobby') sub = `Oda kodu: ${S.code}`;
    else if (S.phase === 'intro') sub = 'Mesai başlıyor';
    else if (S.phase === 'gameOver') title = 'Mesai bitti!';
    else if (S.round) {
      title = S.round.title;
      ic = icon(S.round.key);
      sub = roundLabel(S.round, S.plan);
    }
    $('tTitle').innerHTML = `${ic}<span>${esc(title)}</span>`;
    $('tSub').textContent = sub;
  }

  let lastSec = -1;
  function timerLoop() {
    const el = $('timer');
    if (S && deadline) {
      const left = Math.max(0, deadline - performance.now());
      const sec = Math.ceil(left / 1000);
      el.classList.remove('hidden');
      el.classList.toggle('low', sec <= 5);
      el.querySelector('i').style.transform = `scaleX(${left / totalMs})`;
      el.querySelector('.sec').textContent = sec;
      if (sec !== lastSec && sec <= 3 && sec > 0) sfx('tick');
      lastSec = sec;
    } else {
      el.classList.add('hidden');
    }
    requestAnimationFrame(timerLoop);
  }

  function renderScorebar() {
    const bar = $('scorebar');
    if (S.phase === 'lobby') {
      bar.innerHTML = '';
      return;
    }
    const readyPhase = ['intro', 'roundIntro', 'results'].includes(S.phase);
    bar.innerHTML = S.players
      .map(
        (p) =>
          `<div class="chip${p.connected ? '' : ' off'}${p.out ? ' out' : ''}" style="--c:${COLOR[p.charId] || '#18213a'}">${avatar(p.charId)}<span>${esc(p.name)}</span>` +
          `<span class="money">${money(p.money)}</span>` +
          (p.out ? '<span class="tag">🗣️ dedikoducu</span>' : '') +
          (!p.connected ? '<span class="tag">🔌 bağlantı yok</span>' : '') +
          (readyPhase && p.ready ? '<span class="ok">✔</span>' : '') +
          '</div>'
      )
      .join('');
  }

  function renderNews() {
    const box = $('news');
    const ids = new Set(S.news.map((n) => n.id));
    [...box.children].forEach((c) => {
      if (!ids.has(Number(c.dataset.id))) c.remove();
    });
    for (const n of S.news) {
      if (seenNews.has(n.id)) continue;
      seenNews.add(n.id);
      const el = h(`<div class="n" data-id="${n.id}">${esc(n.text)}</div>`);
      box.appendChild(el);
      setTimeout(() => el.remove(), 6500);
      if (n.text.includes('☕')) sfx('splash');
      else if (n.text.includes('🛗') || n.text.includes('💥')) sfx('fall');
      else if (n.text.includes('🤫')) sfx('coin');
    }
  }

  // ---------------- main render ----------------
  function keyFor(s) {
    if (s.phase === 'play') return `play:${s.game ? s.game.key : ''}:${s.round ? s.round.index : 0}`;
    if (s.phase === 'roundIntro' || s.phase === 'results') return `${s.phase}:${s.round ? s.round.index : 0}`;
    return s.phase;
  }

  function render(prev) {
    if (!S || !room) return;
    renderTop();
    renderScorebar();
    renderNews();
    const key = keyFor(S);
    if (key !== screenKey) {
      if (screen && screen.destroy) screen.destroy();
      screenKey = key;
      stage.innerHTML = '';
      screen = build(S);
      if (prev && prev.phase !== S.phase) sfx(S.phase === 'gameOver' ? 'fanfare' : 'ding');
    }
    if (screen && screen.update) screen.update(S);
  }

  function build(s) {
    switch (s.phase) {
      case 'lobby':
        return buildLobby();
      case 'intro':
        return buildIntro();
      case 'roundIntro':
        return buildRoundIntro();
      case 'play':
        return (BUILDERS[s.game && s.game.key] || buildWait)();
      case 'results':
        return buildResults();
      case 'gameOver':
        return buildGameOver();
      default:
        return buildWait();
    }
  }

  function readyRow() {
    return `<div class="ready-row">${S.players
      .map(
        (p) =>
          `<div class="rd${p.ready ? ' on' : ''}">${avatar(p.charId)}<span>${esc(p.name)}</span>` +
          `<span class="ok">${p.ready ? '✔ hazır' : '…'}</span></div>`
      )
      .join('')}</div>`;
  }

  function buildWait() {
    stage.appendChild(h('<div class="center"><h2>Bir saniye…</h2></div>'));
    return {};
  }

  // ---------------- lobby ----------------
  function buildLobby() {
    const el = h(`
      <div class="lobby">
        <div class="left">
          <div class="logo"><span class="tape">Kurumsal</span><span class="tape red">Kaos</span><small>Ofisin en kaotik mesaisi. 2-4 kişi, telefonlar kol olur.</small></div>
          <div class="host-wrap">${host()}<div class="bubble" id="lobbyTalk"></div></div>
          <div class="card join">
            <div class="qr">${room.qr}</div>
            <div class="steps">
              <div>1. Telefonla aynı Wi-Fi'ye bağlan.</div>
              <div>2. QR'ı kamerayla okut ya da tarayıcıya yaz:</div>
              <div class="url">${esc(room.joinUrl.replace(/\/\?oda=.*/, ''))}</div>
              <div style="margin-top:.6rem">3. Oda kodu:</div>
              <div class="code"><span class="tape red">${esc(room.code)}</span></div>
              ${room.altUrls && room.altUrls.length ? `<div class="alt">Açılmazsa: ${room.altUrls.map(esc).join(' · ')}</div>` : ''}
            </div>
          </div>
        </div>
        <div class="lobby-right">
          <div class="slots" id="slots"></div>
          <div class="card lobby-plan"><div class="lp-lbl">Bu akşamın programı</div>${planHtml(S.plan)}<div class="lp-note">Bölümlerde prim (₺) topla, finalde merdiveni ilk sen tırman: Genel Müdür ol!</div></div>
        </div>
      </div>`);
    stage.appendChild(el);
    return {
      update() {
        const n = S.players.length;
        const talk =
          n === 0
            ? 'Telefonunu çıkar, QR kodu okut. Seni bekliyorum!'
            : n === 1
              ? 'Bir kişi daha lazım. Tek başına kaos olmaz!'
              : S.canStart
                ? `Herkes hazır! ${esc((S.players.find((p) => p.host) || S.players[0]).name)}, telefonundan BAŞLAT'a bas.`
                : 'Herkes karakterini seçsin, sonra başlıyoruz.';
        $('lobbyTalk').innerHTML = talk;
        const box = $('slots');
        for (let i = 0; i < 4; i++) {
          const p = S.players[i];
          let html;
          if (!p) {
            html = '<div class="idcard empty">Boş masa</div>';
          } else {
            const ch = S.chars.find((c) => c.id === p.charId);
            html =
              `<div class="idcard pop" style="--c:${COLOR[p.charId] || '#8e9bb0'}">` +
              `<div class="id-band"><span>Kurumsal Kaos A.Ş.</span><span class="id-dept">${ch ? esc(ch.name) : 'Yeni çalışan'}</span></div>` +
              `<div class="id-main"><div class="id-photo">${p.charId ? avatar(p.charId) : ''}</div>` +
              `<div class="id-info"><div class="id-name">${esc(p.name)}</div>` +
              `<div class="id-desc">${ch ? esc(ch.desc) : 'Karakter seçiyor…'}</div>` +
              `<div class="id-foot"><span class="id-code"></span>${p.host ? '<span class="host-tag">Oyunu başlatır</span>' : ''}${p.connected ? '' : '<span class="off-tag">🔌 bağlantı yok</span>'}</div>` +
              '</div></div></div>';
          }
          // Replace a slot only when it changed, so the pop animation runs once.
          const old = box.children[i];
          if (old && old.dataset.html === html) continue;
          const el = h(html);
          el.dataset.html = html;
          if (old) old.replaceWith(el);
          else box.appendChild(el);
        }
      },
    };
  }

  // ---------------- intro ----------------
  function buildIntro() {
    const el = h(`
      <div class="intro2">
        <div class="host-wrap" style="align-items:center">
          <div style="margin:0 1rem 0 0">${host()}</div>
          <div class="intro-lines">${S.intro.map((l, i) => `<div class="bubble" style="animation-delay:${i * 1.8}s">${esc(l)}</div>`).join('')}</div>
        </div>
        <div class="intro-bottom">
          <div class="card intro-plan" style="animation-delay:${S.intro.length * 1.8}s">
            <h3>Bu akşamın programı</h3>
            ${planHtml(S.plan)}
            <div class="plan-note">Bölümlerde <b>prim (₺)</b> topla <span>→</span> finalde her 250₺ = <b>1 basamak</b> önden başla <span>→</span> 🪑 <b>Genel Müdür</b> ol!</div>
          </div>
          <div id="ready"></div>
        </div>
      </div>`);
    stage.appendChild(el);
    return {
      update() {
        $('ready').innerHTML = readyRow();
      },
    };
  }

  // ---------------- round intro ----------------
  function buildRoundIntro() {
    const r = S.round;
    const steps = S.final
      ? `<div class="card start-steps"><h3>Finale başlangıç basamağın</h3>${S.players
          .map((p) => `<div class="ss">${avatar(p.charId)}<span>${esc(p.name)}</span><b>${S.final.startSteps[p.id]}. basamak</b></div>`)
          .join('')}</div>`
      : '';
    const el = h(`
      <div class="round-intro">
        <div class="ri-plan">${planHtml(S.plan)}</div>
        <div class="ri-body">
          <div class="ri-left">
            ${icon(r.key, 'badge pop') || `<div class="badge pop">${r.icon}</div>`}
            <div class="num">${roundLabel(r, S.plan)}</div>
            <h2><span class="tape print">${esc(r.title)}</span></h2>
            ${r.mult > 1 ? `<div class="stamp" style="margin-top:1rem">Ödüller ×${r.mult}</div>` : ''}
            ${newsHtml(r.news)}
            ${r.hasTasks ? '<div class="postit secret-hint">🤫 Herkesin telefonuna gizli görevi geldi. Kimseye gösterme!</div>' : ''}
            ${steps}
          </div>
          <div class="ri-right">
            <div class="card memo">
              <h3>Nasıl oynanır?</h3>
              ${guideHtml(r)}
            </div>
            <div id="ready"></div>
          </div>
        </div>
      </div>`);
    stage.appendChild(el);
    return {
      update() {
        $('ready').innerHTML = readyRow();
      },
    };
  }

  // ---------------- kahve ----------------
  function buildKahve() {
    const el = h(`<div class="kahve"><div class="head" id="kHead"></div><div class="cups" id="kCups"></div><div class="desk"></div></div>`);
    stage.appendChild(el);
    const cols = new Map();
    for (const p of S.players) {
      const col = h(`
        <div class="cupcol">
          <div class="pts"></div>
          <div class="cupwrap">
            <div class="spout"></div>
            <div class="stream"></div>
            <div class="cup"><div class="liquid"></div><div class="line"></div></div>
          </div>
          <div class="who">${avatar(p.charId)}<span>${esc(p.name)}</span></div>
          <div class="total"></div>
        </div>`);
      $('kCups').appendChild(col);
      cols.set(p.id, col);
    }
    return {
      update(s) {
        const g = s.game;
        const head = $('kHead');
        head.classList.toggle('go', g.sub === 'pour');
        head.textContent =
          g.sub === 'ready'
            ? `Bardak ${g.cup}/${g.cups}: hazır ol, kırmızı çizgiye bak…`
            : g.sub === 'pour'
              ? 'ŞİMDİ! ☕ Basılı tut, çizgide bırak!'
              : `Bardak ${g.cup}: çizgiye en yakın en çok puanı alır`;
        for (const gp of g.players) {
          const col = cols.get(gp.id);
          if (!col) continue;
          const fill = Math.min(100, gp.fill);
          col.querySelector('.liquid').style.height = `${fill}%`;
          col.querySelector('.line').style.bottom = `calc(${g.target}% - .17rem)`;
          col.classList.toggle('pouring', gp.pouring);
          col.querySelector('.stream').style.height = gp.pouring ? `calc(3rem + ${(15 * (100 - fill)) / 100}rem)` : '0';
          col.classList.toggle('out', gp.out);
          let pts = '';
          if (g.sub === 'score' && gp.last) pts = gp.last.over ? '<span class="stamp">Taştı!</span>' : `+${gp.last.pts}`;
          else if (gp.out) pts = '<span class="gossip">🗣️ dedikoducu</span>';
          else if (g.sub === 'pour' && gp.done) pts = '✔';
          col.querySelector('.pts').innerHTML = pts;
          col.querySelector('.total').textContent = `Toplam: ${gp.total} puan`;
        }
      },
    };
  }

  // ---------------- bütçe ----------------
  function buildButce() {
    const el = h(`
      <div class="butce">
        <div class="head"><h2 class="h-ic">${icon('butce')}<span>Ortak bütçe: ${money(S.game.pool)}</span></h2><p id="bSub"></p></div>
        <div class="vault" id="vault"></div>
        <div class="vault-scale" id="vscale"></div>
        <div id="bBottom"></div>
      </div>`);
    stage.appendChild(el);
    let revealed = false;
    return {
      update(s) {
        const g = s.game;
        if (g.sub === 'decide') {
          $('bSub').textContent = `Herkes telefonundan gizlice ne kadar prim istediğini seçiyor. Toplam ${money(g.pool)}'yi geçerse bütçe patlar!`;
          $('vault').innerHTML = `<div class="limit" style="left:calc(90.9% - .2rem)"><span>Sınır: ${money(g.pool)}</span></div>`;
          $('vscale').innerHTML = '<span>0₺</span><span></span>';
          $('bBottom').innerHTML = `<div class="locks">${S.players
            .map((p) => {
              const locked = g.locked.includes(p.id);
              return `<div class="lk">${avatar(p.charId)}<span>${esc(p.name)}</span><span class="st">${locked ? '🔒' : '✍️'}</span></div>`;
            })
            .join('')}</div>`;
          return;
        }
        if (revealed || !g.outcome) return;
        revealed = true;
        const o = g.outcome;
        const max = Math.max(o.total, g.pool) * 1.1;
        const pct = (v) => (v / max) * 100;
        const STEP = 1.6;
        $('bSub').textContent = 'Teklifler açılıyor…';
        let acc = 0;
        const segs = o.order
          .map((e, i) => {
            const html =
              e.value > 0
                ? `<div class="seg" style="left:${pct(acc)}%;width:${pct(e.value)}%;background:${COLOR[charOf(e.id)]};animation-delay:${i * STEP}s">${avatar(charOf(e.id))}${money(e.value)}</div>`
                : '';
            acc += e.value;
            return html;
          })
          .join('');
        $('vault').innerHTML = `${segs}<div class="limit" style="left:calc(${pct(g.pool)}% - .2rem)"><span>Bütçe: ${money(g.pool)}</span></div>`;
        $('vscale').innerHTML = `<span>0₺</span><span>Toplam istek: ${money(o.total)}</span>`;
        const after = o.order.length * STEP + 0.4;
        const zeroes = o.order.filter((e) => e.value === 0).map((e) => esc(nameOf(e.id)));
        $('bBottom').innerHTML =
          `<div class="boom" style="animation:pop .5s ${after}s both">${o.exploded ? '<span class="stamp">💥 Bütçe patladı!</span>' : '<span class="stamp green">✅ Bütçe yetti!</span>'}</div>` +
          (zeroes.length ? `<p class="muted" style="text-align:center;font-weight:700">Hiçbir şey istemeyen: ${zeroes.join(', ')}</p>` : '') +
          `<div class="gains" style="animation:fadeIn .6s ${after + 1.2}s both">${S.players
            .map((p) => {
              const v = o.gains[p.id];
              return `<div class="g${v < 0 ? ' neg' : ''}">${avatar(p.charId, { mood: v < 0 ? 'sad' : '' })}${v > 0 ? '+' : ''}${money(v)}</div>`;
            })
            .join('')}</div>`;
        setTimeout(() => sfx(o.exploded ? 'boom' : 'coin'), after * 1000);
      },
    };
  }

  // ---------------- müzayede ----------------
  function buildMuzayede() {
    const el = h(`
      <div class="auction">
        <div class="card item-card" id="aItem"></div>
        <div class="side">
          <div>${icon('muzayede', 'gavel')}</div>
          <div class="count" id="aCount"></div>
          <div class="muted" style="font-size:1.4rem;font-weight:700">Herkes telefonundan gizli teklif veriyor ya da PAS diyor. En yüksek teklifi veren eşyayı alır, parası priminden düşer. Kim ne verdi, kimse görmeyecek.</div>
          <div class="card hist" id="aHist"></div>
        </div>
      </div>`);
    stage.appendChild(el);
    let lastSold = null;
    return {
      update(s) {
        const g = s.game;
        if (!g.item) return;
        const stamp =
          g.sub === 'sold'
            ? g.sold.price
              ? `<div class="stamp">Satıldı: ${money(g.sold.price)}<br><small>Alan: ???</small></div>`
              : '<div class="stamp">Satılmadı</div>'
            : '';
        $('aItem').innerHTML =
          `<div class="lot">Eşya ${g.index}/${g.total}</div><div class="icon">${icon(g.item.id) || g.item.icon}</div>` +
          `<h2>${esc(g.item.name)}</h2><p>${esc(g.item.desc)}</p>${stamp}`;
        $('aCount').textContent = g.sub === 'bid' ? `${g.bidCount}/${S.players.length} kişi teklifini verdi` : 'Çekiç indi!';
        $('aHist').innerHTML = g.history.length
          ? g.history.map((x) => `<div>${icon(x.itemId)}<span>${esc(ITEM_NAME[x.itemId])}: ${x.price ? `${money(x.price)}, alan: ???` : 'satılmadı'}</span></div>`).join('')
          : '<div>Henüz satış yok.</div>';
        const key = `${g.index}:${g.sub}`;
        if (g.sub === 'sold' && lastSold !== key) {
          lastSold = key;
          sfx(g.sold.price ? 'coin' : 'tick');
        }
      },
    };
  }

  // ---------------- asansör ----------------
  function buildAsansor() {
    const el = h(`<div class="asansor"><canvas id="aCan"></canvas><div class="overlay"><div class="count" id="aOver"></div></div><div class="a-hint" id="aHint">◀ ▶ basılı tut: yürü · 💥 OMUZ AT: yanındakini it · Kenardan düşme!</div></div>`);
    stage.appendChild(el);
    const can = $('aCan');
    const ctx = can.getContext('2d');
    const imgs = new Map();
    const loadImg = (charId, mood) => {
      const key = `${charId}:${mood || ''}`;
      if (!imgs.has(key)) {
        const img = new Image();
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(avatar(charId, { mood }))}`;
        imgs.set(key, img);
      }
      return imgs.get(key);
    };
    const g0 = S.game;
    const hw0 = g0.hw0;
    const R = g0.radius;
    let hw = g0.hw;
    const bodies = new Map();
    const apply = (ps) => {
      for (const [id, x, alive, dash, facing] of ps) {
        let b = bodies.get(id);
        if (!b) {
          b = { x, shown: x, alive: true, dash: 0, facing, fellAt: 0 };
          bodies.set(id, b);
        }
        b.x = x;
        b.dash = dash;
        b.facing = facing;
        if (b.alive && !alive) b.fellAt = performance.now();
        b.alive = !!alive;
      }
    };
    apply(g0.ps);
    let sub = g0.sub;
    let raf = 0;

    function draw() {
      const dpr = window.devicePixelRatio || 1;
      const W = can.clientWidth * dpr;
      const H = can.clientHeight * dpr;
      if (can.width !== W || can.height !== H) {
        can.width = W;
        can.height = H;
      }
      const cx = W / 2;
      const scale = (W * 0.78) / (2 * hw0);
      const floorY = H * 0.66;
      const now = performance.now();
      ctx.clearRect(0, 0, W, H);
      // shaft
      const grd = ctx.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, '#2b3142');
      grd.addColorStop(1, '#0d1018');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, W, H);
      // cabin back wall
      const wallL = cx - hw0 * scale - 30 * dpr;
      const wallR = cx + hw0 * scale + 30 * dpr;
      ctx.fillStyle = '#c9b79c';
      ctx.fillRect(wallL, H * 0.08, wallR - wallL, floorY - H * 0.08);
      ctx.fillStyle = 'rgba(0,0,0,.07)';
      for (let x = wallL; x < wallR; x += 60 * dpr) ctx.fillRect(x, H * 0.08, 3 * dpr, floorY - H * 0.08);
      // floor indicator
      ctx.fillStyle = '#1d2433';
      ctx.fillRect(cx - 90 * dpr, H * 0.1, 180 * dpr, 52 * dpr);
      ctx.fillStyle = '#ff5d5d';
      ctx.font = `900 ${30 * dpr}px Segoe UI, Arial`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const floorNo = sub === 'fight' ? 1 + Math.floor((hw0 - hw) / 30) : 1;
      ctx.fillText(`▲ KAT ${floorNo}`, cx, H * 0.1 + 26 * dpr);
      // open shaft on both sides of the floor
      const fl = cx - hw * scale;
      const fr = cx + hw * scale;
      ctx.fillStyle = '#05070b';
      ctx.fillRect(wallL, floorY, wallR - wallL, H - floorY);
      // floor with hazard edges
      const th = 26 * dpr;
      if (hw > 0) {
        ctx.fillStyle = '#8d99ae';
        ctx.fillRect(fl, floorY, fr - fl, th);
        ctx.save();
        ctx.beginPath();
        ctx.rect(fl, floorY, Math.min(40 * dpr, fr - fl), th);
        ctx.rect(Math.max(fl, fr - 40 * dpr), floorY, Math.min(40 * dpr, fr - fl), th);
        ctx.clip();
        for (let x = fl - th; x < fr + th; x += 16 * dpr) {
          ctx.fillStyle = Math.round((x - fl) / (16 * dpr)) % 2 ? '#ffd166' : '#1d2433';
          ctx.beginPath();
          ctx.moveTo(x, floorY);
          ctx.lineTo(x + 8 * dpr, floorY);
          ctx.lineTo(x + 8 * dpr + th, floorY + th);
          ctx.lineTo(x + th, floorY + th);
          ctx.fill();
        }
        ctx.restore();
      }
      // players
      const size = 2 * R * scale * 1.25;
      for (const p of S.players) {
        const b = bodies.get(p.id);
        if (!b) continue;
        b.shown += (b.x - b.shown) * 0.45;
        const px = cx + b.shown * scale;
        let py = floorY - size;
        let rot = 0;
        let alpha = 1;
        if (!b.alive) {
          const t = (now - b.fellAt) / 1000;
          if (t > 2) continue;
          py += 900 * dpr * t * t;
          rot = t * 6 * Math.sign(b.shown || 1);
          alpha = Math.max(0, 1 - t / 2);
        }
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(px, py + size / 2);
        ctx.rotate(rot);
        if (b.facing < 0) ctx.scale(-1, 1);
        if (b.dash && b.alive) {
          ctx.strokeStyle = 'rgba(255,255,255,.8)';
          ctx.lineWidth = 5 * dpr;
          for (let i = 0; i < 3; i++) {
            ctx.beginPath();
            ctx.moveTo(-size * 0.6 - i * 14 * dpr, -size * 0.25 + i * size * 0.22);
            ctx.lineTo(-size * 1.1 - i * 14 * dpr, -size * 0.25 + i * size * 0.22);
            ctx.stroke();
          }
        }
        const img = loadImg(p.charId, b.alive ? '' : 'dizzy');
        if (img.complete) ctx.drawImage(img, -size / 2, -size / 2, size, size);
        ctx.restore();
        if (b.alive) {
          ctx.fillStyle = '#fff';
          ctx.font = `800 ${18 * dpr}px Segoe UI, Arial`;
          ctx.textAlign = 'center';
          ctx.fillText(p.name, px, floorY + th + 22 * dpr);
        }
      }
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);

    return {
      tick(m) {
        hw = m.hw;
        apply(m.ps);
      },
      update(s) {
        sub = s.game.sub;
        hw = s.game.hw;
        apply(s.game.ps);
        const over = $('aOver');
        if (sub === 'countdown') {
          const left = Math.max(0, deadline - performance.now());
          over.textContent = left > 2600 ? 'Hazır!' : Math.max(1, Math.ceil(left / 1000));
          clearInterval(this._cd);
          this._cd = setInterval(() => {
            const l = Math.max(0, deadline - performance.now());
            if (sub !== 'countdown') return clearInterval(this._cd);
            over.textContent = Math.max(1, Math.ceil(l / 1000));
          }, 200);
        } else if (sub === 'fight') {
          over.textContent = '';
          $('aHint').classList.add('small');
        } else {
          const alive = S.players.filter((p) => bodies.get(p.id) && bodies.get(p.id).alive);
          over.style.fontSize = '6rem';
          over.textContent = alive.length === 1 ? `🏆 ${alive[0].name}!` : 'Asansör boşaldı!';
        }
      },
      destroy() {
        cancelAnimationFrame(raf);
        clearInterval(this._cd);
      },
    };
  }

  // ---------------- final ----------------
  function buildFinal() {
    const goal = S.game.goal;
    const n = S.players.length;
    const el = h(`
      <div class="final">
        <div class="card ladder">
          <div class="goal">${icon('koltuk')}<span>Genel Müdür koltuğu</span></div>
          <div class="rails" id="rails"></div>
        </div>
        <div class="side" id="fSide"></div>
      </div>`);
    stage.appendChild(el);
    const rails = $('rails');
    for (let i = 0; i <= goal; i++) {
      rails.appendChild(h(`<div class="rung" style="top:${(1 - i / goal) * 100}%"><span>${i}</span></div>`));
    }
    const climbers = new Map();
    S.players.forEach((p, i) => {
      const c = h(`<div class="climber" style="left:${((i + 0.5) / n) * 100}%">${avatar(p.charId)}<div class="dl"></div></div>`);
      rails.appendChild(c);
      climbers.set(p.id, c);
    });
    let lastKey = '';
    return {
      update(s) {
        const g = s.game;
        for (const p of S.players) {
          const c = climbers.get(p.id);
          c.style.top = `${(1 - g.steps[p.id] / goal) * 100}%`;
          const r = g.reveal && g.reveal.find((x) => x.id === p.id);
          const dl = c.querySelector('.dl');
          dl.textContent = r && r.delta ? `${r.delta > 0 ? '+' : ''}${r.delta}` : '';
          dl.className = `dl ${r && r.delta < 0 ? 'down' : 'up'}`;
        }
        const key = `${g.turn}:${g.sub}:${g.chosen.length}`;
        if (key === lastKey) return;
        lastKey = key;
        const side = $('fSide');
        if (g.sub === 'choose') {
          side.innerHTML =
            `<h2>Tur ${g.turn}/${g.maxTurns}</h2>` +
            '<div style="font-size:1.6rem;font-weight:700">Herkes telefonundan gizlice hamlesini seçiyor…</div>' +
            `<div class="waiting">${S.players
              .map((p) => `<div class="w${g.chosen.includes(p.id) ? ' on' : ''}">${avatar(p.charId)}${esc(p.name)}<br>${g.chosen.includes(p.id) ? '✔' : '🤔'}</div>`)
              .join('')}</div>` +
            `<div class="card memo moves-card">${(S.round && S.round.guide && S.round.guide.moves ? S.round.guide.moves : [])
              .map(([ic, n, d]) => `<div class="g-move"><span class="g-ic">${icon(MOVE_ICON[ic]) || ic}</span><b>${esc(n)}</b><span>${esc(d)}</span></div>`)
              .join('')}</div>`;
        } else {
          side.innerHTML = `<h2>Tur ${g.turn} — hamleler açıldı!</h2><div class="moves">${g.reveal
            .map((r, i) => moveHtml(r, i))
            .join('')}</div>`;
          if (g.reveal.some((r) => r.step >= g.goal)) sfx('fanfare');
          else if (g.reveal.some((r) => r.notes.includes('dug') || r.notes.includes('backfire'))) sfx('fall');
          else sfx('coin');
        }
      },
    };
  }

  function moveHtml(r, i) {
    const a = ACTION[r.action];
    let text = a.past;
    if (r.action === 'dig') text = `${esc(nameOf(r.target))} için kuyu kazdı`;
    if (r.action === 'suck') text = 'Yağcılık yaptı (−150₺)';
    if (r.auto) text += ' (süre doldu)';
    const notes = [];
    if (r.item) {
      notes.push(
        `<span class="note good">${esc(ITEM_NAME[r.item])} kullandı${r.item === 'dosya' ? ` → ${esc(nameOf(r.itemTarget))}` : ''}!</span>`
      );
    }
    if (r.notes.includes('canceled')) notes.push('<span class="note">📁 Hamlesi dosyayla iptal edildi!</span>');
    if (r.notes.includes('dug')) notes.push('<span class="note">Kuyuya düştü!</span>');
    if (r.notes.includes('backfire')) notes.push('<span class="note">Rakip savundu, kuyuya kendisi düştü!</span>');
    if (r.notes.includes('blocked')) notes.push('<span class="note">Patronun yeğenine dokunulmaz!</span>');
    const d = r.delta;
    return (
      `<div class="card move" style="animation-delay:${i * 0.5}s">${avatar(charOf(r.id))}<span class="ic">${icon(r.action) || a.icon}</span>` +
      `<span class="txt"><b>${esc(nameOf(r.id))}</b>: ${text}${notes.join('')}</span>` +
      `<span class="d ${d < 0 ? 'down' : 'up'}">${d > 0 ? '+' : ''}${d}</span></div>`
    );
  }

  const BUILDERS = {
    kahve: buildKahve,
    butce: buildButce,
    muzayede: buildMuzayede,
    asansor: buildAsansor,
    final: buildFinal,
  };

  // ---------------- results ----------------
  function nextHtml() {
    const n = S.next;
    if (!n) return '';
    const fin = n.key === 'final' ? '' : '<span class="muted"> · Primin finalde seni öne geçirir: her 250₺ = 1 basamak.</span>';
    return `<div class="next-up">Sıradaki:${icon(n.key) || n.icon}<b>${esc(n.title)}</b>${fin}</div>`;
  }

  function buildResults() {
    const res = S.results;
    if (res.kind === 'auction') {
      stage.appendChild(
        h(`
        <div class="results">
          <h2 class="h-ic">${icon('muzayede')}<span>Müzayede bitti</span></h2>
          <div class="headline">Eşyalar sahiplerine gizlice teslim edildi. Finalde sürpriz yapabilirler!</div>
          <div class="sales">${res.sales
            .map(
              (x) =>
                `<div class="card s pop"><div class="icon">${icon(x.itemId)}</div><div style="font-weight:800">${esc(ITEM_NAME[x.itemId])}</div>` +
                `<div class="p">${x.price ? money(x.price) : 'Satılmadı'}</div><div class="muted">${x.price ? 'Alan: ???' : ''}</div></div>`
            )
            .join('')}</div>
          ${nextHtml()}
          <div id="ready"></div>
        </div>`)
      );
      return { update() { $('ready').innerHTML = readyRow(); } };
    }
    const medal = (pos) => ['🥇', '🥈', '🥉'][pos - 1] || `${pos}.`;
    const rows = res.rows
      .map((r, i) => {
        const t = r.task;
        let task = '';
        if (t) {
          const label = t.offer ? "Köpüklü'nün gizli teklifi" : 'Gizli görev';
          const verdict = t.offer && t.accepted !== true
            ? '<span class="muted">Teklifi reddetti.</span>'
            : t.done
              ? `<span class="done">✔ Başardı! +${money(t.reward)}</span>`
              : '<span class="fail">✘ Başaramadı</span>';
          task = `<b>${label}</b>${esc(t.text)} ${verdict}`;
        }
        if (r.bet) task += `${task ? '<br>' : ''}<b>Dedikoducu bahsi</b>${esc(nameOf(r.bet))} kazanır dedi: ${r.betReward ? `<span class="done">✔ +${money(r.betReward)}</span>` : '<span class="fail">✘</span>'}`;
        return (
          `<div class="card row" style="animation-delay:${i * 0.35}s;--c:${COLOR[charOf(r.id)] || '#18213a'}"><div class="pos">${medal(r.pos)}</div>${avatar(charOf(r.id), { mood: r.pos === res.rows.length && res.rows.length > 1 ? 'sad' : '' })}` +
          `<div class="nm">${esc(nameOf(r.id))}</div><div class="prize${r.prize < 0 ? ' neg' : ''}">${r.prize > 0 ? '+' : ''}${money(r.prize)}</div>` +
          `<div class="task">${task}</div><div class="tot">${money(r.money)}</div></div>`
        );
      })
      .join('');
    stage.appendChild(
      h(`<div class="results"><h2>${esc(res.title)} — sonuçlar</h2>${res.headline ? `<div class="headline">${esc(res.headline)}</div>` : ''}<div class="rows">${rows}</div>${nextHtml()}<div id="ready"></div></div>`)
    );
    return { update() { $('ready').innerHTML = readyRow(); } };
  }

  // ---------------- game over ----------------
  function buildGameOver() {
    const res = S.results;
    if (!res || res.kind !== 'final') return buildWait();
    const order = [2, 1, 3, 4];
    const byPos = res.rows.slice();
    const podium = order
      .filter((pos) => pos <= byPos.length)
      .map((pos) => {
        const r = byPos[pos - 1];
        return (
          `<div class="pl p${Math.min(4, r.pos)}">${r.pos === 1 ? icon('crown', 'crown') : ''}${avatar(charOf(r.id), { mood: r.pos === 1 ? '' : r.pos === byPos.length ? 'sad' : '' })}` +
          `<div class="nm">${esc(nameOf(r.id))}</div><div class="muted" style="font-weight:700">${r.step}. basamak · ${money(r.money)}</div>` +
          `<div class="block"><span>${r.pos}</span></div></div>`
        );
      })
      .join('');
    const winners = res.rows.filter((r) => r.pos === 1).map((r) => esc(nameOf(r.id)));
    const awards = res.awards
      .map((a) => `<div class="aw"><span>🏅 ${esc(a.title)}: ${a.who.map((id) => esc(nameOf(id))).join(', ')}</span><span>${esc(a.value)}</span></div>`)
      .join('');
    const colors = ['#f2b705', '#2d7dd2', '#21a366', '#e4572e', '#9b5de5', '#d62839'];
    const conf = Array.from({ length: 60 }, (_, i) =>
      `<i style="left:${Math.random() * 100}%;background:${colors[i % colors.length]};animation-duration:${3 + Math.random() * 4}s;animation-delay:${Math.random() * 3}s"></i>`
    ).join('');
    stage.appendChild(
      h(`
      <div class="gameover">
        <div class="confetti">${conf}</div>
        <div class="podium">${podium}</div>
        <div>
          <div class="host-wrap" style="margin-bottom:1.4rem">${host()}<div class="bubble">Yeni Genel Müdürümüz: <b>${winners.join(' ve ')}</b>! Kahveler benden. ☕</div></div>
          <div class="card awards"><h3>Mesai ödülleri</h3>${awards || '<div class="aw">Bu sefer ödül yok.</div>'}</div>
          <p class="muted" style="font-size:1.2rem;font-weight:700">Yeni oyun için ilk oyuncu telefondan "Tekrar oyna"ya bassın.</p>
        </div>
      </div>`)
    );
    return {};
  }

  connect();
  requestAnimationFrame(timerLoop);
})();
