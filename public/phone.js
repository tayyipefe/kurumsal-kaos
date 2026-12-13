/* Phone controller: join, pick a character, play. Shows only this player's
   secrets (task, bribes, bids, items). */
(function () {
  'use strict';
  const { avatar, host, money, esc, ITEM_ICON, ITEM_NAME, ACTION, planHtml, guideHtml, newsHtml, roundLabel, icon, COLOR, seatBadge } = window.KK;
  const $ = (id) => document.getElementById(id);
  const main = $('main');
  const params = new URLSearchParams(location.search);

  let ws = null;
  let V = null;
  let joined = false;
  let wantJoin = null;
  let joinErr = '';
  let joinShown = false;
  let code = (params.get('oda') || localStorage.getItem('kk_code') || '').toUpperCase().slice(0, 4);
  let deadline = 0;
  let totalMs = 1;
  let lastDeadline = -1;
  let lastMsgAt = Date.now();
  let key = '';
  let scr = null;
  const uiStore = {};

  const tokenKey = (c) => `kk_tok_${c}`;
  const send = (o) => {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(o));
  };
  const input = (o) => send({ t: 'input', ...o });
  const vibrate = (p) => {
    try {
      if (navigator.vibrate) navigator.vibrate(p);
    } catch {
      /* not supported */
    }
  };
  const medal = (pos) => ['🥇', '🥈', '🥉'][pos - 1] || `${pos}.`;

  function toast(text) {
    const el = document.createElement('div');
    el.textContent = text;
    $('toast').appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }

  // ---------------- connection ----------------
  function connect() {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => {
      lastMsgAt = Date.now();
      $('conn').classList.remove('show');
      if (wantJoin) send({ t: 'join', ...wantJoin });
    };
    ws.onmessage = (ev) => {
      lastMsgAt = Date.now();
      onMsg(JSON.parse(ev.data));
    };
    ws.onclose = () => {
      ws = null;
      if (joined) $('conn').classList.add('show');
      setTimeout(connect, 1200);
    };
  }

  setInterval(() => {
    if (!ws || ws.readyState !== 1) return;
    send({ t: 'ping' });
    if (Date.now() - lastMsgAt > 16000) ws.close();
  }, 5000);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ws && ws.readyState === 1) send({ t: 'ping' });
  });

  function onMsg(m) {
    if (m.t === 'joined') {
      joined = true;
      joinShown = false;
      code = m.code;
      wantJoin = { code: m.code, name: wantJoin ? wantJoin.name : '', token: m.token };
      localStorage.setItem(tokenKey(m.code), m.token);
      localStorage.setItem('kk_code', m.code);
    } else if (m.t === 'error') {
      const wasAuto = !!(wantJoin && wantJoin.token);
      if (m.badCode && code) localStorage.removeItem(tokenKey(code));
      joined = false;
      wantJoin = null;
      V = null;
      joinErr = m.badCode && wasAuto ? "Bu oyun kapanmış. TV'deki kodla yeniden katıl." : m.msg;
      $('conn').classList.remove('show');
      render();
    } else if (m.t === 'view') {
      V = m.v;
      if (V.deadline !== lastDeadline) {
        lastDeadline = V.deadline;
        deadline = V.deadline ? performance.now() + m.left : 0;
        totalMs = Math.max(1, m.left);
      }
      render();
    } else if (m.t === 'splash') {
      showSplash(m.blobs || 6);
    } else if (m.t === 'buzz') {
      if (m.kind === 'out') vibrate([200, 100, 200]);
      if (m.kind === 'bribe') {
        vibrate([60, 40, 60]);
        toast('🤫 Biri sana gizlice rüşvet gönderdi!');
      }
      if (m.kind === 'won') vibrate(120);
      if (m.kind === 'hit') vibrate(70); // shoved in a live game (Android only)
      if (m.kind === 'slip') vibrate([30, 40, 30, 40, 30]); // coffee under your feet
    }
  }

  // ---------------- timer ----------------
  function timerLoop() {
    const t = $('timer');
    if (deadline && joined) {
      const left = Math.max(0, deadline - performance.now());
      t.firstElementChild.style.transform = `scaleX(${left / totalMs})`;
      t.classList.toggle('low', left < 5000);
    } else {
      t.firstElementChild.style.transform = 'scaleX(0)';
    }
    requestAnimationFrame(timerLoop);
  }

  // ---------------- render ----------------
  function keyOf(v) {
    switch (v.screen) {
      case 'roundIntro':
        return `ri:${v.roundNo}`;
      case 'kahve':
        return `kahve:${v.roundNo}`;
      case 'asansor':
        return `asansor:${v.roundNo}`;
      case 'evrak':
        return `evrak:${v.roundNo}`;
      case 'butce':
        return `butce:${v.roundNo}:${v.sub}`;
      case 'muzayede':
        return `muz:${v.index}:${v.sub}`;
      case 'final':
        return `final:${v.turn}:${v.sub}`;
      case 'results':
        return `res:${v.roundNo}`;
      default:
        return v.screen;
    }
  }

  function render() {
    if (!joined || !V) {
      renderJoin();
      return;
    }
    renderHeader();
    const k = keyOf(V);
    const ui = (uiStore[k] = uiStore[k] || {});
    if (k !== key || !scr || !scr.update) {
      if (scr && scr.destroy) scr.destroy();
      key = k;
      main.innerHTML = '';
      window.scrollTo(0, 0);
      scr = (SCREENS[V.screen] || SCREENS.wait)(V, ui) || {};
    } else {
      scr.update(V);
    }
  }

  function rerender() {
    if (scr && scr.destroy) scr.destroy();
    main.innerHTML = '';
    scr = (SCREENS[V.screen] || SCREENS.wait)(V, uiStore[key]) || {};
  }

  function renderHeader() {
    const me = V.me;
    const bag = me.items.length ? `<span class="bag">${me.items.map((i) => icon(i) || ITEM_ICON[i]).join('')}</span>` : '';
    $('hdr').style.setProperty('--c', (me.charId && COLOR[me.charId]) || '#2c3a5a');
    $('hdr').innerHTML =
      `${me.charId ? avatar(me.charId) : '<span style="font-size:30px">❔</span>'}<span class="nm">${esc(me.name)}</span>` +
      `<span class="grow"></span>${bag}<span class="money">${money(me.money)}</span>` +
      '<button class="helpbtn" id="helpBtn" type="button" aria-label="Kurallar">?</button>';
    $('helpBtn').onclick = openHelp;
  }

  // ---------------- rules overlay (❓) ----------------
  const OVERVIEW = {
    guide: {
      goal: 'Bölümlerde prim (₺) topla, finalde Genel Müdür ol!',
      steps: [
        ['🧑‍💼', "Karakterini seç. İlk katılan kişi OYUNU BAŞLAT'a basar."],
        ['📖', "Her bölümden önce kurallar TV'de ve burada yazar. Okuyunca HAZIRIM'a bas."],
        ['📱', "Telefonun kumandandır: burada oynarsın, olanları TV'den izlersin."],
        ['🪜', 'Finalde primin seni merdivende önden başlatır. Tepeye ilk çıkan kazanır.'],
      ],
    },
  };

  function openHelp() {
    const box = $('help');
    const r = V && V.help;
    box.innerHTML = `<div class="help-in">
        <h2>${r ? esc(r.title) : 'Nasıl oynanır?'}</h2>
        ${guideHtml(r || OVERVIEW)}
        ${V && V.plan ? `<h3>Bu akşamın programı</h3>${planHtml(V.plan)}` : ''}
        <p class="muted" style="font-weight:700">Bölümlerde kazandığın prim finalde işe yarar: her 250₺ = merdivende 1 basamak önden başlama.</p>
        <button class="primary go" id="helpClose" type="button">ANLADIM ✔</button>
      </div>`;
    box.classList.add('show');
    box.scrollTop = 0;
    $('helpClose').onclick = () => box.classList.remove('show');
  }

  function add(html) {
    main.insertAdjacentHTML('beforeend', html);
  }
  function on(id, ev, fn) {
    const el = $(id);
    if (el) el.addEventListener(ev, fn);
    return el;
  }
  function onAll(sel, fn) {
    main.querySelectorAll(sel).forEach((el) => el.addEventListener('click', () => fn(el)));
  }
  function readyBtn(v, label = 'HAZIRIM ✔') {
    add(
      v.ready
        ? '<button class="primary" disabled style="width:100%">Diğerleri bekleniyor…</button>'
        : `<button class="primary go sticky" id="rdy" style="width:100%">${label}</button>`
    );
    on('rdy', 'click', () => send({ t: 'ready' }));
  }
  function taskNote(v) {
    if (!v.task) return '';
    if (v.task.needsAccept && v.task.accepted !== true) return '';
    return `<div class="postit"><div class="lbl">🤫 Gizli görevin</div><div style="font-weight:800">${esc(v.task.text)} <span class="rw">(+${money(v.task.reward)})</span></div></div>`;
  }

  // ---------------- join ----------------
  function renderJoin() {
    $('hdr').innerHTML = '';
    if (joinShown) {
      $('jErr').textContent = joinErr;
      return;
    }
    joinShown = true;
    key = '';
    scr = null;
    main.innerHTML = `
      <div class="logo"><span class="tape">Kurumsal</span><span class="tape red">Kaos</span></div>
      <p class="center muted" style="font-weight:700">Ofisin en kaotik mesaisi</p>
      <div class="card">
        <label for="jCode">Oda kodu (TV'de yazıyor)</label>
        <input id="jCode" class="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(code)}">
        <label for="jName" style="margin-top:14px">Adın</label>
        <input id="jName" maxlength="12" autocomplete="off" spellcheck="false" value="${esc(localStorage.getItem('kk_name') || '')}">
        <div class="err" id="jErr">${esc(joinErr)}</div>
        <button class="primary" id="jGo" style="width:100%">KATIL</button>
      </div>
      <p class="center muted">Telefon ve bilgisayar aynı Wi-Fi'de olmalı.</p>`;
    const go = () => {
      const c = $('jCode').value.trim().toUpperCase();
      const n = $('jName').value.trim();
      if (c.length !== 4) {
        $('jErr').textContent = "Oda kodu 4 harf. TV'ye bak.";
        return;
      }
      if (!n) {
        $('jErr').textContent = 'Adını yaz.';
        return;
      }
      localStorage.setItem('kk_name', n);
      code = c;
      joinErr = '';
      $('jErr').textContent = 'Bağlanıyor…';
      wantJoin = { code: c, name: n, token: localStorage.getItem(tokenKey(c)) || undefined };
      send({ t: 'join', ...wantJoin });
    };
    on('jGo', 'click', go);
    on('jName', 'keydown', (e) => {
      if (e.key === 'Enter') go();
    });
  }

  // ---------------- screens ----------------
  const SCREENS = {};

  SCREENS.wait = () => {
    add('<div class="bigicon" style="margin-top:40px">⏳</div><h2 class="center">Bekle…</h2>');
  };

  SCREENS.lobby = (v) => {
    const hostP = v.players.find((p) => p.host);
    add(`<h2>Karakterini seç</h2>
      <div class="chars">${v.chars
        .map((c) => {
          const taken = c.takenBy && !c.mine;
          return `<button class="charbtn${c.mine ? ' sel' : ''}${taken ? ' taken' : ''}" style="--c:${COLOR[c.id]}" data-c="${c.id}" ${taken ? 'disabled' : ''}>${avatar(c.id)}<span>${esc(c.name)}</span><small>${taken ? `${esc(c.takenBy)} aldı` : esc(c.desc)}</small></button>`;
        })
        .join('')}</div>
      <h3>Odadakiler (${v.players.length}/4)</h3>
      <div class="plist">${v.players
        .map((p) => `<span class="pchip">${p.charId ? avatar(p.charId) : '❔'}${esc(p.name)}${p.connected ? '' : ' 🔌'}</span>`)
        .join('')}</div>`);
    onAll('.charbtn', (el) => {
      send({ t: 'pickChar', charId: el.dataset.c });
      vibrate(20);
    });
    if (v.me.host) {
      add(`<button class="primary go" id="start" ${v.canStart ? '' : 'disabled'}>OYUNU BAŞLAT ▶</button>
        <p class="center muted">${
          v.canStart
            ? v.players.some((p) => !p.connected)
              ? 'Başlatabilirsin. Bağlantısı kopanlar (🔌) oyuna alınmaz.'
              : 'Herkes hazır, başlatabilirsin!'
            : `En az ${v.minPlayers} kişi olmalı ve herkes karakter seçmeli.`
        }</p>`);
      on('start', 'click', () => send({ t: 'start' }));
    } else {
      add(`<p class="center muted" style="font-weight:700">Oyunu <b>${esc(hostP ? hostP.name : '')}</b> başlatacak.</p>`);
    }
    add('<p class="center muted">Kuralları merak edersen sağ üstteki <b>?</b> düğmesine bas.</p>');
  };

  SCREENS.info = (v) => {
    add(`<div class="center" style="width:110px;margin:0 auto">${host()}</div>
      <h2 class="center">${esc(v.title)}</h2>
      <div class="card"><ol class="rules">${v.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ol></div>
      <div class="card"><h3 style="margin-bottom:8px">Bu akşamın programı</h3>${planHtml(v.plan)}</div>`);
    readyBtn(v, 'ANLADIM, HAZIRIM ✔');
  };

  SCREENS.roundIntro = (v) => {
    const r = v.round;
    add(`<div class="bigicon">${icon(r.key) || r.icon}</div>
      <div class="center muted" style="font-weight:800">${roundLabel(r, v.plan)}</div>
      <h2 class="round-title"><span class="tape">${esc(r.title)}</span></h2>`);
    if (r.news && r.news.length) add(newsHtml(r.news));
    const t = v.task;
    if (t && t.needsAccept) {
      add(`<div class="postit"><div class="lbl">🤫 Köpüklü'den gizli teklif</div><div class="txt">${esc(t.text)}</div>
        ${t.accepted === null ? '<p style="font-weight:700;margin-bottom:8px">Kabul edersen bu bölümde bilerek kötü oyna. Son olursan para senin. Reddedersen normal oyna.</p><div class="row"><button class="go" id="acc">KABUL ET</button><button class="danger" id="rej">REDDET</button></div>' : `<div class="rw">${t.accepted ? 'Kabul ettin. Kimseye söyleme! 🤐' : 'Reddettin. Dürüst çalışan!'}</div>`}</div>`);
      on('acc', 'click', () => send({ t: 'offer', accept: true }));
      on('rej', 'click', () => send({ t: 'offer', accept: false }));
    } else if (t) {
      add(`<div class="postit"><div class="lbl">🤫 Gizli görev — kimseye gösterme!</div><div class="txt">${esc(t.text)}</div><div class="rw">Başarırsan +${money(t.reward)}</div></div>`);
    }
    if (v.startStep !== null && v.startStep !== undefined) {
      add(`<div class="card center"><b>Finale ${v.startStep}. basamaktan başlıyorsun.</b><br><span class="muted">${v.me.items.length ? `Çantanda: ${v.me.items.map((i) => `${ITEM_ICON[i]} ${ITEM_NAME[i]}`).join(', ')}` : 'Çantan boş.'}</span></div>`);
    }
    add(`<div class="card"><h3 style="margin-bottom:8px">Nasıl oynanır?</h3>${guideHtml(r)}</div>`);
    readyBtn(v, 'OKUDUM, HAZIRIM ✔');
  };

  function gossipPanel(g, ui) {
    const cooling = ui.splashUntil && performance.now() < ui.splashUntil;
    let html = '<div class="card panel gossip"><h3>🗣️ Elendin, artık dedikoducusun!</h3><p>Oyun bitmedi: bahse gir, ayaktakilerin ekranına kahve dök.</p>';
    if (!g.bet) {
      html += `<p style="margin:10px 0 6px;font-weight:800">🎲 Kim kazanır? Bilirsen +150₺</p><div class="wrap">${g.betTargets
        .map((t) => `<button class="small tgt" data-bet="${t.id}" data-name="${esc(t.name)}">${avatar(t.charId)}${esc(t.name)}</button>`)
        .join('')}</div>`;
    } else {
      html += `<p style="margin-top:10px;font-weight:800">🎲 Bahsin: ${esc(ui.betName || 'yapıldı')} ✔</p>`;
    }
    if (g.splashTargets.length) {
      html += `<p style="margin:10px 0 6px;font-weight:800">☕ Kahve dök${cooling ? ' (kahve doluyor…)' : ''}</p><div class="wrap">${g.splashTargets
        .map((t) => `<button class="small tgt" data-splash="${t.id}" ${cooling ? 'disabled' : ''}>${avatar(t.charId)}${esc(t.name)}</button>`)
        .join('')}</div>`;
    }
    return `${html}</div>`;
  }

  function sabotagePanel(s) {
    if (s.left <= 0) return '<p class="center muted" style="font-weight:700">Sabotaj hakkını kullandın. 😈</p>';
    if (!s.targets.length) return '';
    return `<div class="card panel"><h3>☕ Sabotaj hakkın: ${s.left}</h3><p class="muted">Bir rakibinin ekranına kahve dök!</p><div class="wrap" style="margin-top:8px">${s.targets
      .map((t) => `<button class="small tgt" data-splash="${t.id}">${avatar(t.charId)}${esc(t.name)}</button>`)
      .join('')}</div></div>`;
  }

  function bindPanel(box, ui, refresh) {
    box.querySelectorAll('[data-bet]').forEach((b) =>
      b.addEventListener('click', () => {
        ui.betName = b.dataset.name;
        send({ t: 'bet', target: b.dataset.bet });
        vibrate(20);
      })
    );
    box.querySelectorAll('[data-splash]').forEach((b) =>
      b.addEventListener('click', () => {
        send({ t: 'splash', target: b.dataset.splash });
        ui.splashUntil = performance.now() + 6000;
        vibrate(40);
        toast('☕ Kahve döküldü!');
        refresh();
        setTimeout(refresh, 6100);
      })
    );
  }

  // Kahve: the hold button must survive view updates, so only parts change.
  SCREENS.kahve = (v0, ui) => {
    add(`<div class="status" id="kStatus"></div><div id="kTask"></div>
      <div class="holdzone" id="kZone"><button class="hold" id="pour">BASILI<br>TUT</button></div>
      <p class="center muted hint">Kahve TV'deki bardağına akar. Parmağını çekince durur.</p>
      <div id="kPanel"></div>`);
    const pour = $('pour');
    let holding = false;
    let t0 = 0;
    let cur = v0;
    pour.addEventListener('pointerdown', (e) => {
      if (pour.disabled) return;
      e.preventDefault();
      try {
        pour.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      holding = true;
      t0 = performance.now();
      pour.classList.add('holding');
      input({ a: 'pourStart' });
      vibrate(15);
    });
    const release = () => {
      if (!holding) return;
      holding = false;
      pour.classList.remove('holding');
      input({ a: 'pourStop', ms: Math.round(performance.now() - t0) });
    };
    pour.addEventListener('pointerup', release);
    pour.addEventListener('pointercancel', release);
    pour.addEventListener('contextmenu', (e) => e.preventDefault());

    const panel = () => {
      const box = $('kPanel');
      if (!box) return;
      box.innerHTML = cur.gossip ? gossipPanel(cur.gossip, ui) : cur.sabotage ? sabotagePanel(cur.sabotage) : '';
      bindPanel(box, ui, panel);
    };
    const update = (v) => {
      cur = v;
      let status = '';
      if (v.out) status = 'Taşırdın! Elendin. 💥';
      else if (v.sub === 'ready') status = `Bardak ${v.cup}/${v.cups} geliyor… TV'deki kırmızı çizgiye bak!`;
      else if (v.sub === 'pour') status = v.done ? "Döktün! Puanın TV'de. 👀" : 'ŞİMDİ! Basılı tut, çizgiye gelince bırak!';
      else if (v.sub === 'score') status = v.last ? (v.last.over ? 'Taştı! 💥' : `+${v.last.pts} puan`) : '…';
      $('kStatus').textContent = status;
      $('kTask').innerHTML = v.out ? '' : taskNote(v);
      const can = v.sub === 'pour' && !v.done && !v.out;
      pour.disabled = !can;
      if (!can && holding) {
        holding = false;
        pour.classList.remove('holding');
      }
      $('kZone').style.display = v.out ? 'none' : '';
      panel();
    };
    update(v0);
    return { update };
  };

  // Asansör (live, 3D on the TV): a controller for thumbs, not eyes. The left half is a stick
  // that starts wherever the thumb lands; a touch on the right half is a shove. While the
  // player stands, the phone sends a 20-byte live input frame 60 times a second
  // (public/shared/protocol.js); the server passes it straight to the TV.
  SCREENS.asansor = (v0, ui) => {
    const P = window.BrawlProtocol;
    const R = 56; // px of thumb travel for full speed
    const color = (V.me.charId && COLOR[V.me.charId]) || '#2d7dd2';
    add(`<div class="status" id="aStatus"></div><div id="aPanel"></div>
      <div class="ctl" id="ctl" style="--c:${color}">
        <div class="ctl-top"><span id="ctlBadge"></span><div class="who"><b id="ctlName"></b><span id="ctlThing"></span></div><div class="st" id="ctlSt"></div></div>
        <div class="ctl-zones">
          <div class="zone move"><span class="zl">YÜRÜ<small>parmağını koy, kaydır</small></span></div>
          <div class="zone hit" id="zHit"><span class="zl">OMUZ AT<small>dokun</small></span></div>
        </div>
        <div class="ring" id="ring"><i id="knob"></i></div>
      </div>`);
    const ctl = $('ctl');
    const ring = $('ring');
    const knob = $('knob');
    const zHit = $('zHit');
    let cur = v0;
    let seq = 0;
    let hitCount = 0;
    let stick = null; // { id, ox, oy }: the pointer that steers and where it landed
    let sx = 0;
    let sy = 0;
    const hits = new Set();

    const release = () => {
      stick = null;
      sx = 0;
      sy = 0;
      hits.clear();
      ring.classList.remove('on');
      zHit.classList.remove('on');
    };
    const steer = (e) => {
      let dx = e.clientX - stick.ox;
      let dy = e.clientY - stick.oy;
      const d = Math.hypot(dx, dy);
      if (d > R) {
        // The center follows the thumb, so turning around never needs a long way back.
        stick.ox = e.clientX - (dx / d) * R;
        stick.oy = e.clientY - (dy / d) * R;
        dx = (dx / d) * R;
        dy = (dy / d) * R;
      }
      sx = dx / R;
      sy = -dy / R; // up the screen = forward
      ring.style.transform = `translate(${stick.ox}px, ${stick.oy}px)`;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    const down = (e) => {
      e.preventDefault();
      if (e.clientX < innerWidth / 2) {
        if (stick) return;
        stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY };
        try {
          ctl.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        ring.classList.add('on');
        steer(e);
      } else {
        // A press is a counter step, so even a tap shorter than one frame is never lost.
        hitCount = (hitCount + 1) & 255;
        hits.add(e.pointerId);
        zHit.classList.add('on');
        vibrate(18);
      }
    };
    const move = (e) => {
      if (stick && e.pointerId === stick.id) steer(e);
    };
    const up = (e) => {
      if (stick && e.pointerId === stick.id) {
        stick = null;
        sx = 0;
        sy = 0;
        ring.classList.remove('on');
      }
      if (hits.delete(e.pointerId) && !hits.size) zHit.classList.remove('on');
    };
    ctl.addEventListener('pointerdown', down);
    ctl.addEventListener('pointermove', move);
    ctl.addEventListener('pointerup', up);
    ctl.addEventListener('pointercancel', up);
    ctl.addEventListener('contextmenu', (e) => e.preventDefault());
    const onHide = () => {
      if (document.visibilityState === 'hidden') release();
    };
    document.addEventListener('visibilitychange', onHide);

    const sendFrame = () => {
      if (!P || !ws || ws.readyState !== 1 || cur.out || cur.sub === 'end') return;
      if (ws.bufferedAmount > 2048) return; // a slow network: newer frames carry everything
      seq = (seq + 1) & 0xffff;
      ws.send(P.encodeInput({ seq, time: performance.now(), x: sx, y: sy, buttons: hits.size ? P.BTN_HIT : 0, hitCount }));
    };
    const timer = setInterval(sendFrame, 16);

    const panel = () => {
      const box = $('aPanel');
      if (!box) return;
      box.innerHTML = cur.gossip ? gossipPanel(cur.gossip, ui) : '';
      bindPanel(box, ui, panel);
    };
    const update = (v) => {
      cur = v;
      const playing = !v.out;
      document.body.classList.toggle('ctl-on', playing);
      ctl.hidden = !playing;
      if (!playing) release();
      $('ctlBadge').innerHTML = v.number ? seatBadge(v.number, color) : '';
      $('ctlName').textContent = V.me.name;
      $('ctlThing').textContent = v.number ? `TV'de ${v.number} numara, ${v.thing}` : v.thing || '';
      $('ctlSt').textContent = v.sub === 'ready' ? 'Hazır ol!' : v.sub === 'fight' ? `Ayakta: ${v.aliveCount}` : 'Bitti!';
      $('aStatus').textContent = v.out ? 'Düştün! 🫠' : '';
      panel();
    };
    update(v0);
    return {
      update,
      destroy() {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', onHide);
        document.body.classList.remove('ctl-on');
      },
    };
  };

  // Evrak Kapışması (live, 3D on the TV): the same thumb controller as Asansör, its own
  // copy so the two can change apart. Left half: a stick that starts where the thumb lands.
  // Right half: one tap is one OMUZ HAMLESİ. The phone only shows big colors, the seat
  // number and symbol, and whether this player has the case; the game is on the TV.
  SCREENS.evrak = (v0) => {
    const P = window.BrawlProtocol;
    const R = 56; // px of thumb travel for full speed
    const COOLDOWN_MS = 1000; // RULES.cooldown in public/logic/evrak-kapismasi.js
    const color = (V.me.charId && COLOR[V.me.charId]) || '#2d7dd2';
    add(`<div class="ctl ev-ctl" id="ctl" style="--c:${color}">
        <div class="ctl-top"><span id="ctlBadge"></span><div class="who"><b id="ctlSym"></b><span id="ctlName"></span></div><div class="st" id="ctlSt"></div></div>
        <div class="ctl-zones">
          <div class="zone move"><span class="zl">SOL BAŞPARMAK<small>HAREKET</small></span></div>
          <div class="zone hit ready" id="zHit"><span class="zl">OMUZ HAMLESİ<small>dokun</small></span></div>
        </div>
        <div class="ring" id="ring"><i id="knob"></i></div>
      </div>`);
    const ctl = $('ctl');
    const ring = $('ring');
    const knob = $('knob');
    const zHit = $('zHit');
    let cur = v0;
    let seq = 0;
    let hitCount = 0;
    let stick = null; // { id, ox, oy }: the pointer that steers and where it landed
    let sx = 0;
    let sy = 0;
    let coolTimer = null;
    const hits = new Set();

    const release = () => {
      stick = null;
      sx = 0;
      sy = 0;
      hits.clear();
      ring.classList.remove('on');
      zHit.classList.remove('on');
    };
    const steer = (e) => {
      let dx = e.clientX - stick.ox;
      let dy = e.clientY - stick.oy;
      const d = Math.hypot(dx, dy);
      if (d > R) {
        stick.ox = e.clientX - (dx / d) * R;
        stick.oy = e.clientY - (dy / d) * R;
        dx = (dx / d) * R;
        dy = (dy / d) * R;
      }
      sx = dx / R;
      sy = -dy / R; // up the screen = forward
      ring.style.transform = `translate(${stick.ox}px, ${stick.oy}px)`;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    // The button dims after a tap and lights up again once the move can be used again. The
    // TV keeps the real cooldown; this is the same length, counted on the phone.
    const cool = () => {
      zHit.classList.remove('ready');
      clearTimeout(coolTimer);
      coolTimer = setTimeout(() => zHit.classList.add('ready'), COOLDOWN_MS);
    };
    const down = (e) => {
      e.preventDefault();
      if (e.clientX < innerWidth / 2) {
        if (stick) return;
        stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY };
        try {
          ctl.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        ring.classList.add('on');
        steer(e);
      } else {
        // A press is a counter step, so even a tap shorter than one frame is never lost.
        hitCount = (hitCount + 1) & 255;
        hits.add(e.pointerId);
        zHit.classList.add('on');
        if (zHit.classList.contains('ready')) cool();
        vibrate(18);
      }
    };
    const move = (e) => {
      if (stick && e.pointerId === stick.id) steer(e);
    };
    const up = (e) => {
      if (stick && e.pointerId === stick.id) {
        stick = null;
        sx = 0;
        sy = 0;
        ring.classList.remove('on');
      }
      if (hits.delete(e.pointerId) && !hits.size) zHit.classList.remove('on');
    };
    ctl.addEventListener('pointerdown', down);
    ctl.addEventListener('pointermove', move);
    ctl.addEventListener('pointerup', up);
    ctl.addEventListener('pointercancel', up);
    ctl.addEventListener('contextmenu', (e) => e.preventDefault());
    const onHide = () => {
      if (document.visibilityState === 'hidden') release();
    };
    document.addEventListener('visibilitychange', onHide);

    const sendFrame = () => {
      if (!P || !ws || ws.readyState !== 1 || cur.sub === 'end') return;
      if (ws.bufferedAmount > 2048) return; // a slow network: newer frames carry everything
      seq = (seq + 1) & 0xffff;
      ws.send(P.encodeInput({ seq, time: performance.now(), x: sx, y: sy, buttons: hits.size ? P.BTN_HIT : 0, hitCount }));
    };
    const timer = setInterval(sendFrame, 16);

    const status = () => {
      const linked = ws && ws.readyState === 1;
      if (!linked) return 'BAĞLANTI YOK';
      if (cur.sub === 'end') return 'BİTTİ';
      if (cur.sub === 'ready') return 'BAĞLI · HAZIR OL';
      return cur.carrying ? 'BAĞLI · ÇANTA TAŞIYOR' : 'BAĞLI';
    };
    const update = (v) => {
      cur = v;
      document.body.classList.add('ctl-on');
      if (v.sub === 'end') release();
      $('ctlBadge').innerHTML = v.number ? seatBadge(v.number, color) : '';
      $('ctlSym').textContent = v.number ? `${v.number} ${v.symbol || ''}` : '';
      $('ctlName').textContent = V.me.name;
      $('ctlSt').textContent = status();
      ctl.classList.toggle('carry', !!v.carrying && v.sub === 'fight');
    };
    update(v0);
    const linkTimer = setInterval(() => {
      const el = $('ctlSt');
      if (el) el.textContent = status();
    }, 500);
    return {
      update,
      destroy() {
        clearInterval(timer);
        clearInterval(linkTimer);
        clearTimeout(coolTimer);
        document.removeEventListener('visibilitychange', onHide);
        document.body.classList.remove('ctl-on');
      },
    };
  };

  SCREENS.butce = (v, ui) => {
    if (v.sub === 'reveal') {
      add("<div class=\"bigicon\" style=\"margin-top:30px\">👀</div><h2 class=\"center\">Teklifler TV'de açılıyor!</h2><p class=\"center muted\">Sonucu TV'den izle.</p>");
      return;
    }
    const val = ui.value !== undefined ? ui.value : v.value;
    add(`<h2 class="h-ic">${icon('butce')}<span>Ortak bütçe: ${money(v.pool)}</span></h2>
      <p class="center" style="font-weight:700">Herkesin isteği toplam ${money(v.pool)}'yi geçerse bütçe patlar ve en çok isteyen 100₺ ceza öder.</p>`);
    if (v.locked) {
      add(`<div class="card center"><div class="bigicon">🔒</div><b>İsteğin kilitlendi: ${money(v.value)}</b><p class="muted">Sonuç TV'de açılacak.</p></div>`);
    } else {
      add(`<div class="card">
        <p class="center muted" style="font-weight:700">Ne kadar istiyorsun? (0-${money(v.max)})</p>
        <div class="amount">${money(val)}</div>
        <div class="row"><button id="minus">−${v.step}</button><button id="plus">+${v.step}</button></div>
        <div class="wrap" style="margin-top:8px">${[0, 100, 250, 500].map((x) => `<button class="small" data-pre="${x}">${money(x)}</button>`).join('')}</div>
        <button class="primary" id="lock" style="width:100%;margin-top:12px">🔒 GİZLİCE GÖNDER</button>
      </div>`);
      const set = (x) => {
        ui.value = Math.max(0, Math.min(v.max, x));
        input({ a: 'set', value: ui.value });
        rerender();
      };
      on('minus', 'click', () => set(val - v.step));
      on('plus', 'click', () => set(val + v.step));
      onAll('[data-pre]', (el) => set(Number(el.dataset.pre)));
      on('lock', 'click', () => {
        input({ a: 'lock', value: val });
        vibrate(30);
      });
    }
    add(taskNote(v));
    if (v.bribesLeft > 0 && v.targets.length) {
      const okAmt = ui.amt && v.me.money >= ui.amt;
      add(`<div class="card"><h3>🤫 Gizli rüşvet (kalan ${v.bribesLeft})</h3>
        <p class="muted">Para hemen geçer. TV kimin verdiğini göstermez, ama alan kişi görür.</p>
        <div class="wrap" style="margin-top:8px">${v.targets.map((t) => `<button class="small tgt${ui.bt === t.id ? ' sel' : ''}" data-bt="${t.id}">${avatar(t.charId)}${esc(t.name)}</button>`).join('')}</div>
        <div class="wrap" style="margin-top:8px">${v.bribeAmounts.map((a) => `<button class="small${ui.amt === a ? ' sel' : ''}" data-amt="${a}" ${v.me.money < a ? 'disabled' : ''}>${money(a)}</button>`).join('')}</div>
        <div class="wrap" style="margin-top:8px">${v.bribeMessages.map((m, i) => `<button class="small${ui.bm === i ? ' sel' : ''}" data-bm="${i}">${esc(m)}</button>`).join('')}</div>
        <button class="primary" id="bribe" style="width:100%;margin-top:10px" ${ui.bt && okAmt && ui.bm !== undefined ? '' : 'disabled'}>💰 RÜŞVET GÖNDER</button>
      </div>`);
      onAll('[data-bt]', (el) => {
        ui.bt = el.dataset.bt;
        rerender();
      });
      onAll('[data-amt]', (el) => {
        ui.amt = Number(el.dataset.amt);
        rerender();
      });
      onAll('[data-bm]', (el) => {
        ui.bm = Number(el.dataset.bm);
        rerender();
      });
      on('bribe', 'click', () => {
        input({ a: 'bribe', target: ui.bt, amount: ui.amt, msg: ui.bm });
        toast('🤫 Rüşvet gönderildi!');
        vibrate(30);
        ui.bt = undefined;
      });
    }
    if (v.inbox.length) {
      add(`<div class="card inbox"><h3>📨 Gelen rüşvetler</h3>${v.inbox
        .map((x) => `<div>💰 ${esc(x.from)} sana ${money(x.amount)} verdi: “${esc(x.text)}”</div>`)
        .join('')}</div>`);
    }
  };

  SCREENS.muzayede = (v, ui) => {
    const it = v.item;
    add(`<div class="card center"><div class="muted" style="font-weight:800">Eşya ${v.index}/${v.total}</div>
      <div class="bigicon">${it ? icon(it.id) || it.icon : '📦'}</div><h2>${esc(it ? it.name : '')}</h2><p style="font-weight:600;margin-top:6px">${esc(it ? it.desc : '')}</p></div>`);
    if (v.sub === 'sold') {
      if (v.won) add(`<div class="postit"><div class="lbl">🎉 Kazandın!</div><div class="txt">${esc(it.name)} artık senin.</div><div class="rw">Kimse bilmiyor 🤫 Finalde kullan!</div></div>`);
      else add(`<p class="center" style="font-weight:800">${v.price ? 'Bu eşyayı başkası aldı. Kim? Sır! 🤫' : 'Kimse almadı.'}</p>`);
      return;
    }
    if (v.myBid !== null) {
      add(`<p class="center" style="font-weight:800;font-size:20px">${v.myBid > 0 ? `Teklifin: ${money(v.myBid)} 🤫` : 'Pas geçtin.'}</p><p class="center muted">Diğerleri bekleniyor…</p>`);
      return;
    }
    const maxBid = Math.floor(v.me.money / 50) * 50;
    if (maxBid < v.minBid) {
      add('<p class="center" style="font-weight:800">Paran yetmiyor 😅</p><button class="primary" id="pass">PAS</button>');
      on('pass', 'click', () => input({ a: 'bid', amount: 0 }));
      return;
    }
    const amt = Math.min(maxBid, Math.max(v.minBid, ui.amt || v.minBid));
    add(`<p class="center" style="font-weight:800">Bu eşyayı istiyor musun? Gizli teklif ver ya da PAS de.</p>
      <p class="center muted">Harcadığın para finalde seni biraz geriden başlatır.</p>
      <div class="card"><div class="amount">${money(amt)}</div>
      <div class="row"><button id="minus">−50</button><button id="plus">+50</button></div>
      <div class="row" style="margin-top:10px"><button class="small" id="max">Hepsini koy (${money(maxBid)})</button></div>
      <button class="primary" id="bid" style="width:100%;margin-top:12px">🤫 GİZLİ TEKLİF VER</button>
      <button id="pass" style="width:100%;margin-top:10px">PAS</button></div>`);
    const set = (x) => {
      ui.amt = Math.max(v.minBid, Math.min(maxBid, x));
      rerender();
    };
    on('minus', 'click', () => set(amt - 50));
    on('plus', 'click', () => set(amt + 50));
    on('max', 'click', () => set(maxBid));
    on('bid', 'click', () => {
      input({ a: 'bid', amount: amt });
      vibrate(30);
    });
    on('pass', 'click', () => input({ a: 'bid', amount: 0 }));
  };

  SCREENS.final = (v, ui) => {
    add(`<div class="card center"><div class="muted" style="font-weight:800">Tur ${v.turn}/${v.maxTurns}</div><div class="stepbig">${v.step} / ${v.goal}. basamak</div></div>`);
    if (v.sub === 'reveal') {
      const r = v.result;
      if (r) {
        const notes = [];
        if (r.notes.includes('dug')) notes.push('Biri sana kuyu kazdı! 😱');
        if (r.notes.includes('backfire')) notes.push('Rakip savundu, kuyuya sen düştün!');
        if (r.notes.includes('blocked')) notes.push('Patronun yeğenine dokunamadın!');
        if (r.notes.includes('canceled')) notes.push('Biri hamleni Dedikodu Dosyası ile iptal etti!');
        add(`<div class="card center"><div class="stepbig ${r.delta < 0 ? 'bad' : 'good'}">${r.delta > 0 ? '+' : ''}${r.delta}</div>${notes.map((n) => `<p style="font-weight:800">${n}</p>`).join('')}</div>`);
      }
      add("<p class=\"center muted\" style=\"font-weight:700\">Hamleler TV'de. 👀</p>");
      return;
    }
    if (v.chosen) {
      const a = ACTION[v.chosen.action];
      add(`<div class="card center"><div class="bigicon">${icon(v.chosen.action) || a.icon}</div><h3>Seçimin: ${a.name}${v.chosen.item ? ` + ${ITEM_ICON[v.chosen.item]}` : ''}</h3><p class="muted">Diğerleri bekleniyor…</p></div>`);
      return;
    }
    add('<p class="center" style="font-weight:800">Bu tur ne yapacaksın? Birini seç, ONAYLA\'ya bas.</p>');
    const acts = [
      ['work', 'Çalış', '+2 basamak', true],
      ['suck', 'Yağcılık', `${money(v.suckCost)} öde, +4`, v.canSuck],
      ['dig', 'Kuyu Kaz', 'Rakibe −3 (savunursa sana −2)', true],
      ['guard', 'Savun', '+1, kuyulara karşı kalkan', true],
    ];
    add(`<div class="acts">${acts
      .map(([id, n, d, ok]) => `<button class="act${ui.act === id ? ' sel' : ''}" data-act="${id}" ${ok ? '' : 'disabled'}><span class="ic">${icon(id) || ACTION[id].icon}</span>${n}<small>${d}</small></button>`)
      .join('')}</div>`);
    onAll('[data-act]', (el) => {
      ui.act = el.dataset.act;
      rerender();
    });
    if (ui.act === 'dig') {
      add(`<div class="card"><h3>Kime kuyu kazacaksın?</h3><div class="wrap" style="margin-top:8px">${v.targets
        .map((t) => `<button class="small tgt${ui.tgt === t.id ? ' sel' : ''}" data-tgt="${t.id}">${avatar(t.charId)}${esc(t.name)} (${t.step})</button>`)
        .join('')}</div></div>`);
      onAll('[data-tgt]', (el) => {
        ui.tgt = el.dataset.tgt;
        rerender();
      });
    }
    if (v.me.items.length) {
      add(`<div class="card"><h3>🎒 Gizli eşyan (bir kez kullanılır)</h3><div class="wrap" style="margin-top:8px">${[...new Set(v.me.items)]
        .map((i) => `<button class="small${ui.item === i ? ' sel' : ''}" data-item="${i}">${ITEM_ICON[i]} ${ITEM_NAME[i]}</button>`)
        .join('')}</div>
        ${ui.item === 'dosya' ? `<p style="margin:8px 0 4px;font-weight:800">Kimin hamlesini iptal edeyim?</p><div class="wrap">${v.targets.map((t) => `<button class="small tgt${ui.itgt === t.id ? ' sel' : ''}" data-itgt="${t.id}">${avatar(t.charId)}${esc(t.name)}</button>`).join('')}</div>` : ''}</div>`);
      onAll('[data-item]', (el) => {
        ui.item = ui.item === el.dataset.item ? undefined : el.dataset.item;
        rerender();
      });
      onAll('[data-itgt]', (el) => {
        ui.itgt = el.dataset.itgt;
        rerender();
      });
    }
    const ok = ui.act && (ui.act !== 'dig' || ui.tgt) && (ui.item !== 'dosya' || ui.itgt) && (ui.act !== 'suck' || v.canSuck);
    add(`<button class="primary go" id="confirm" ${ok ? '' : 'disabled'}>✔ ONAYLA</button>`);
    on('confirm', 'click', () => {
      const msg = { a: 'choose', action: ui.act };
      if (ui.act === 'dig') msg.target = ui.tgt;
      if (ui.item) {
        msg.item = ui.item;
        if (ui.item === 'dosya') msg.itemTarget = ui.itgt;
      }
      input(msg);
      vibrate(30);
    });
  };

  SCREENS.results = (v) => {
    const res = v.results;
    if (res && res.kind === 'auction') {
      add(`<div class="bigicon">${icon('muzayede')}</div><h2 class="center">Müzayede bitti</h2>`);
    } else if (v.mine) {
      const m = v.mine;
      const t = m.task;
      let task = '';
      if (t) {
        if (t.offer && t.accepted !== true) task = '<div class="kv"><span>Gizli teklif</span><b>reddettin</b></div>';
        else task = `<div class="kv"><span>${t.offer ? 'Gizli teklif' : 'Gizli görev'}</span><b class="${t.done ? 'good' : 'bad'}">${t.done ? `✔ +${money(t.reward)}` : '✘'}</b></div>`;
      }
      add(`<div class="medal">${medal(m.pos)}</div><h2 class="center">${esc(res.title)}: ${m.pos}. oldun</h2>
        <div class="card">
          <div class="kv"><span>Sıralama ödülü</span><b class="${m.prize < 0 ? 'bad' : ''}">${m.prize > 0 ? '+' : ''}${money(m.prize)}</b></div>
          ${task}
          ${m.bet ? `<div class="kv"><span>Dedikoducu bahsi</span><b class="${m.betReward ? 'good' : 'bad'}">${m.betReward ? `✔ +${money(m.betReward)}` : '✘'}</b></div>` : ''}
          <div class="kv"><span>Toplam primin</span><b>${money(m.money)}</b></div>
        </div>`);
    }
    if (v.myItems.length) {
      add(`<div class="postit"><div class="lbl">🎒 Çantan (gizli)</div>${v.myItems.map((i) => `<div class="itemline">${icon(i)}<span>${ITEM_NAME[i]}</span></div>`).join('')}</div>`);
    }
    if (v.finalPreview) {
      const f = v.finalPreview;
      const line = f.step > 0 ? `Bu primle finale ${f.step}. basamaktan başlarsın.` : 'Şu an finale en alttan başlarsın.';
      add(`<div class="card center"><b>${line}</b><div class="muted">Finalde her ${money(f.perStep)} prim = 1 basamak önden başlamak (en çok ${f.maxStart}).</div></div>`);
    }
    if (v.next) add(`<p class="next-line">Sıradaki:${icon(v.next.key) ? `<span style="width:28px;height:28px">${icon(v.next.key)}</span>` : v.next.icon}${esc(v.next.title)}</p>`);
    readyBtn(v, 'DEVAM ▶');
  };

  SCREENS.gameOver = (v) => {
    const res = v.results;
    if (!res || !res.rows) {
      SCREENS.wait();
      return;
    }
    const mine = res.rows.find((r) => r.id === v.me.id);
    const nameOf = (id) => (v.players.find((p) => p.id === id) || {}).name || '?';
    const winners = res.rows.filter((r) => r.pos === 1).map((r) => esc(nameOf(r.id)));
    const myAwards = res.awards.filter((a) => a.who.includes(v.me.id));
    add(`<div class="medal">${mine.pos === 1 ? '👑' : medal(mine.pos)}</div>
      <h2 class="center">${mine.pos === 1 ? 'Yeni Genel Müdür sensin!' : `${mine.pos}. oldun`}</h2>
      <p class="center" style="font-weight:700">Kazanan: ${winners.join(' ve ')}</p>
      <div class="card"><div class="kv"><span>Basamak</span><b>${mine.step}</b></div><div class="kv"><span>Prim</span><b>${money(mine.money)}</b></div>
      ${myAwards.map((a) => `<div class="kv"><span>🏅 ${esc(a.title)}</span><b>${esc(a.value)}</b></div>`).join('')}</div>`);
    if (v.me.host) {
      add('<button class="primary go" id="again">🔁 TEKRAR OYNA</button>');
      on('again', 'click', () => send({ t: 'restart' }));
    } else {
      add(`<p class="center muted">Yeni oyunu ${esc(nameOf(v.players.find((p) => p.host).id))} başlatabilir.</p>`);
    }
  };

  // ---------------- coffee splash overlay ----------------
  let splashTimer = 0;
  const motionOk =
    window.isSecureContext && 'DeviceMotionEvent' in window && typeof DeviceMotionEvent.requestPermission !== 'function';
  let lastShake = 0;
  if (motionOk) {
    window.addEventListener('devicemotion', (e) => {
      const a = e.accelerationIncludingGravity;
      if (!a) return;
      const mag = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
      const now = performance.now();
      if (mag > 24 && now - lastShake > 250) {
        lastShake = now;
        const blob = document.querySelector('#splash .blob');
        if (blob) {
          blob.remove();
          checkClean();
        }
      }
    });
  }

  function checkClean() {
    const box = $('splash');
    if (!box.querySelector('.blob')) {
      box.innerHTML = '';
      clearTimeout(splashTimer);
    }
  }

  function showSplash(n) {
    const box = $('splash');
    vibrate([80, 40, 120]);
    if (!box.querySelector('.msg')) {
      box.insertAdjacentHTML('beforeend', `<div class="msg">☕ Biri ekranına kahve döktü! ${motionOk ? 'Ovala ya da salla!' : 'Parmağınla ovala!'}</div>`);
    }
    for (let i = 0; i < n; i++) {
      const b = document.createElement('div');
      b.className = 'blob';
      const size = 34 + Math.random() * 24;
      b.style.width = `${size}vw`;
      b.style.height = `${size}vw`;
      b.style.left = `${Math.random() * (100 - size)}vw`;
      b.style.top = `${16 + Math.random() * 60}vh`;
      let dirt = 1;
      let last = null;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        last = { x: e.clientX, y: e.clientY };
      });
      b.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse' && !e.buttons) return;
        if (!last) {
          last = { x: e.clientX, y: e.clientY };
          return;
        }
        const d = Math.hypot(e.clientX - last.x, e.clientY - last.y);
        last = { x: e.clientX, y: e.clientY };
        dirt -= d / (window.innerWidth * 1.1);
        b.style.opacity = Math.max(0, dirt).toFixed(2);
        if (dirt <= 0.08) {
          b.remove();
          vibrate(10);
          checkClean();
        }
      });
      b.addEventListener('pointerup', () => {
        last = null;
      });
      box.appendChild(b);
    }
    clearTimeout(splashTimer);
    splashTimer = setTimeout(() => {
      box.innerHTML = '';
    }, 9000);
  }

  // ---------------- boot ----------------
  const savedToken = code ? localStorage.getItem(tokenKey(code)) : null;
  const savedName = localStorage.getItem('kk_name');
  if (code && savedToken && savedName) wantJoin = { code, name: savedName, token: savedToken };
  render();
  connect();
  requestAnimationFrame(timerLoop);
})();
