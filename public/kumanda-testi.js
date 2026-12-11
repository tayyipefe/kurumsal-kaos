/* Input test screen (developer page, /kumanda-testi). It opens a room like the TV does, shows
 * the join code, decodes every live input frame and moves one dot per player, so the whole
 * phone -> server -> TV input path can be felt and measured without a mini-game.
 * Ported from the Unity brawler's debug host. */
(() => {
  'use strict';
  const P = window.BrawlProtocol;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const SAVE = 'kk_input_test';
  const COLORS = ['#ff5a5f', '#3fa7f5', '#ffc93c', '#5fd068'];

  const seats = new Map(); // slot -> state
  let ws = null;
  let hosted = null;

  function seatState(slot, name, color) {
    let s = seats.get(slot);
    if (!s) {
      s = {
        slot,
        name,
        color,
        connected: true,
        last: null,
        arrivals: [],
        gaps: [],
        seqLost: 0,
        lastSeq: null,
        x: 200 + slot * 220,
        y: 210,
        hitFlash: 0,
        jumpT: 0,
        lastHit: null,
        lastJump: null,
      };
      seats.set(slot, s);
    }
    if (name) s.name = name;
    if (color) s.color = color;
    return s;
  }

  function connect() {
    const sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    sock.binaryType = 'arraybuffer';
    ws = sock;
    sock.onopen = () => {
      const saved = JSON.parse(sessionStorage.getItem(SAVE) || 'null');
      sock.send(JSON.stringify({ t: 'tv', ...(saved || {}) }));
      $('status').textContent = 'Bağlı';
    };
    sock.onmessage = (ev) => {
      if (typeof ev.data === 'string') onText(JSON.parse(ev.data));
      else onBinary(new Uint8Array(ev.data));
    };
    sock.onclose = () => {
      $('status').textContent = 'Bağlantı koptu, yeniden deneniyor…';
      setTimeout(connect, 800);
    };
  }

  let seatKey = '';
  function onText(m) {
    switch (m.t) {
      case 'tvRoom':
        hosted = m;
        sessionStorage.setItem(SAVE, JSON.stringify({ code: m.code, key: m.key }));
        $('code').textContent = m.code;
        $('qr').innerHTML = m.qr;
        $('url').textContent = m.joinUrl;
        break;
      case 'state': {
        // The room's player list: keep one seat card per player, keyed by seat number.
        const players = m.s.players || [];
        const live = new Set(players.map((p) => p.slot));
        for (const slot of [...seats.keys()]) if (!live.has(slot)) seats.delete(slot);
        for (const p of players) seatState(p.slot, p.name, COLORS[p.slot % COLORS.length]).connected = p.connected;
        const key = players.map((p) => `${p.slot}:${p.name}:${p.connected}`).join('|');
        if (key !== seatKey) {
          seatKey = key;
          renderSeats();
        }
        break;
      }
      case 'error':
        $('status').textContent = m.msg;
        break;
      default:
    }
  }

  function onBinary(bytes) {
    const f = P.decodeHostFrame(bytes);
    if (!f) return;
    const s = seatState(f.slot);
    const now = performance.now();
    if (s.lastSeq !== null) {
      const expected = (s.lastSeq + 1) & 0xffff;
      if (f.seq !== expected) s.seqLost += (f.seq - expected) & 0xffff;
      s.gaps.push(now - s.arrivals[s.arrivals.length - 1]);
      if (s.gaps.length > 120) s.gaps.shift();
    }
    s.lastSeq = f.seq;
    s.arrivals.push(now);
    while (s.arrivals.length && now - s.arrivals[0] > 1000) s.arrivals.shift();
    if (s.lastHit !== null && f.hitCount !== s.lastHit) s.hitFlash = 1;
    if (s.lastJump !== null && f.jumpCount !== s.lastJump) s.jumpT = 1;
    s.lastHit = f.hitCount;
    s.lastJump = f.jumpCount;
    s.last = f;
  }

  // ---------------- seat cards ----------------
  function renderSeats() {
    const box = $('seats');
    box.innerHTML = [...seats.values()]
      .sort((a, b) => a.slot - b.slot)
      .map(
        (s) => `<div class="seat ${s.connected ? '' : 'off'}" style="--c:${s.color}" data-slot="${s.slot}">
          <h3>${s.slot + 1}. ${esc(s.name || '')} ${s.connected ? '' : '🔌'}</h3>
          <div class="live"></div>
        </div>`
      )
      .join('');
  }

  const stats = (gaps) => {
    if (!gaps.length) return { mean: 0, jitter: 0 };
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const v = gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length;
    return { mean, jitter: Math.sqrt(v) };
  };

  function updateCards() {
    for (const el of document.querySelectorAll('.seat')) {
      const s = seats.get(Number(el.dataset.slot));
      if (!s) continue;
      const f = s.last;
      const st = stats(s.gaps);
      const pill = (on, t) => `<span class="pill ${on ? 'on' : ''}">${t}</span>`;
      el.querySelector('.live').innerHTML = f
        ? `<div class="btns">${pill(f.grab, 'TUT')}${pill(f.hit, 'VUR')}${pill(f.jump, 'ZIPLA')}${pill(
            f.flags & P.FLAG_TILT,
            'EĞME'
          )}</div>
          <div class="row">Çubuk <b>${f.x.toFixed(2)}, ${f.y.toFixed(2)}</b></div>
          <div class="row">α β γ <b>${f.alpha.toFixed(0)}° ${f.beta.toFixed(0)}° ${f.gamma.toFixed(0)}°</b></div>
          <div class="row">Paket/sn <b>${s.arrivals.length}</b></div>
          <div class="row">Ara / oynama <b>${st.mean.toFixed(1)} / ±${st.jitter.toFixed(1)} ms</b></div>
          <div class="row">Kayıp sıra no <b>${s.seqLost}</b></div>
          <div class="row">Basış sayacı V/Z/T <b>${f.hitCount} / ${f.jumpCount} / ${f.grabCount}</b></div>`
        : '<div class="row">Veri bekleniyor…</div>';
    }
  }
  setInterval(updateCards, 200);

  // ---------------- arena ----------------
  const cv = $('arena');
  const ctx = cv.getContext('2d');
  let lastT = performance.now();
  function draw(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000);
    lastT = t;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.strokeStyle = '#262c3d';
    for (let x = 0; x < cv.width; x += 60) ctx.strokeRect(x, 0, 60, cv.height);
    for (const s of seats.values()) {
      const f = s.last;
      if (f && s.connected) {
        s.x = Math.max(30, Math.min(cv.width - 30, s.x + f.x * 320 * dt));
        s.y = Math.max(30, Math.min(cv.height - 30, s.y - f.y * 320 * dt));
      }
      const r = 22 + s.jumpT * 10;
      s.jumpT = Math.max(0, s.jumpT - dt * 4);
      ctx.globalAlpha = s.connected ? 1 : 0.35;
      ctx.fillStyle = s.color || '#888';
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();
      if (f && f.grab) {
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#5fd068';
        ctx.stroke();
      }
      if (s.hitFlash > 0) {
        ctx.lineWidth = 4;
        ctx.strokeStyle = `rgba(255,90,95,${s.hitFlash})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, r + 18 * (1 - s.hitFlash) + 6, 0, Math.PI * 2);
        ctx.stroke();
        s.hitFlash = Math.max(0, s.hitFlash - dt * 3);
      }
      if (f) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x + f.x * 40, s.y - f.y * 40);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 16px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(s.name || '', s.x, s.y - r - 8);
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);

  connect();
})();
