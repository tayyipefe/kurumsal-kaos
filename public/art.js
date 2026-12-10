/* Shared drawings for the TV and the phones: office characters and Köpüklü,
   the talking coffee machine host. Everything is inline SVG, no image files. */
(function () {
  'use strict';

  const SKIN = {
    stajyer: '#f6cf9f',
    muhasebe: '#e8b98a',
    itci: '#c98e5f',
    satisci: '#f2c49b',
    ik: '#d9a473',
    guvenlik: '#b77b4f',
  };
  const COLOR = {
    stajyer: '#f2b705',
    muhasebe: '#2d7dd2',
    itci: '#21a366',
    satisci: '#e4572e',
    ik: '#9b5de5',
    guvenlik: '#5c6b7a',
  };
  const NAME = {
    stajyer: 'Stajyer',
    muhasebe: 'Muhasebeci',
    itci: "IT'ci",
    satisci: 'Satışçı',
    ik: 'İK Uzmanı',
    guvenlik: 'Güvenlik',
  };

  const face = (mood) => {
    const eyes =
      mood === 'dizzy'
        ? '<path d="M38 38l6 6M44 38l-6 6M56 38l6 6M62 38l-6 6" stroke="#222" stroke-width="2.6" stroke-linecap="round"/>'
        : '<circle cx="41" cy="42" r="3.4" fill="#222"/><circle cx="59" cy="42" r="3.4" fill="#222"/>' +
          '<circle cx="42.2" cy="40.8" r="1.1" fill="#fff"/><circle cx="60.2" cy="40.8" r="1.1" fill="#fff"/>';
    const mouth =
      mood === 'sad' || mood === 'dizzy'
        ? '<path d="M42 57q8-6 16 0" fill="none" stroke="#5a2c1d" stroke-width="2.6" stroke-linecap="round"/>'
        : '<path d="M41 52q9 9 18 0" fill="#7a2e1f" stroke="#5a2c1d" stroke-width="2" stroke-linejoin="round"/>';
    return eyes + mouth + '<circle cx="35" cy="50" r="3.2" fill="#f08a7a" opacity=".45"/><circle cx="65" cy="50" r="3.2" fill="#f08a7a" opacity=".45"/>';
  };

  const ACCESSORY = {
    stajyer: {
      back: '',
      body: '<rect x="44" y="72" width="12" height="15" rx="2" fill="#fff" stroke="#333" stroke-width="1.2"/><text x="50" y="82" font-size="5" text-anchor="middle" font-family="Arial" font-weight="700" fill="#333">STAJ</text><path d="M41 67l9 6 9-6" fill="none" stroke="#2d7dd2" stroke-width="2"/>',
      head: '<path d="M26 36q0-18 24-18t24 18z" fill="#f2b705" stroke="#b58700" stroke-width="1.5"/><path d="M48 34h34q2 4-4 5H48z" fill="#e0a800" stroke="#b58700" stroke-width="1.5"/><circle cx="50" cy="19" r="2.5" fill="#b58700"/>',
    },
    muhasebe: {
      back: '',
      body: '<path d="M50 68l-5 6 5 22 5-22z" fill="#1d3557"/>',
      head: '<path d="M26 38q2-20 24-20 20 0 24 18-10-8-30-6-10 1-18 8z" fill="#4a3426"/>' +
        '<g fill="none" stroke="#222" stroke-width="2.2"><circle cx="41" cy="42" r="7"/><circle cx="59" cy="42" r="7"/><path d="M48 42h4M34 41l-7-2M66 41l7-2"/></g>',
    },
    itci: {
      back: '',
      body: '<rect x="35" y="76" width="30" height="16" rx="2" fill="#2b2d42"/><circle cx="50" cy="84" r="3" fill="#8d99ae"/>',
      head: '<path d="M25 36q-2-20 25-21 27 1 25 21-4-9-10-9-5-6-15-4-8-3-14 4-7 1-11 9z" fill="#2a1f1a"/>' +
        '<path d="M24 44q0-28 26-28t26 28" fill="none" stroke="#333" stroke-width="3.5"/>' +
        '<rect x="20" y="38" width="8" height="14" rx="3" fill="#333"/><rect x="72" y="38" width="8" height="14" rx="3" fill="#333"/>' +
        '<path d="M26 52q2 10 14 10" fill="none" stroke="#333" stroke-width="2.5"/><circle cx="41" cy="62" r="2.8" fill="#e4572e"/>',
    },
    satisci: {
      back: '',
      body: '<path d="M50 68l-6 5 6 4 6-4z" fill="#fff"/><path d="M50 72l-5 5 5 19 5-19z" fill="#b5172f"/>',
      head: '<path d="M25 38q0-22 26-22 22 0 25 20-6-10-24-11-16 0-27 13z" fill="#111"/><path d="M60 18q12 2 16 14" fill="none" stroke="#fff" stroke-width="1.6" opacity=".55"/>' +
        '<path d="M40 52q10 10 20 0" fill="#fff" stroke="#5a2c1d" stroke-width="1.6"/>',
    },
    ik: {
      back: '<circle cx="50" cy="15" r="10" fill="#6b3e26"/>',
      body: '<rect x="56" y="74" width="16" height="20" rx="2" fill="#d4a373" stroke="#7f5539" stroke-width="1.2"/><rect x="60" y="72" width="8" height="4" rx="1" fill="#888"/><path d="M59 81h10M59 85h10M59 89h7" stroke="#7f5539" stroke-width="1.2"/>',
      head: '<path d="M25 46q-3-28 25-28t25 28q-5-14-25-16-20 2-25 16z" fill="#6b3e26"/><circle cx="26" cy="50" r="2.4" fill="#ffd166"/><circle cx="74" cy="50" r="2.4" fill="#ffd166"/>',
    },
    guvenlik: {
      back: '',
      body: '<path d="M38 74h10v10H38z" fill="#ffd166" stroke="#a37f00" stroke-width="1.2"/><path d="M43 76l1.5 3 3 .4-2.2 2 .6 3-2.9-1.5-2.9 1.5.6-3-2.2-2 3-.4z" fill="#a37f00"/>',
      head: '<path d="M24 34q2-16 26-16t26 16z" fill="#2b2d42"/><rect x="20" y="31" width="60" height="7" rx="3" fill="#1b1d2e"/><circle cx="50" cy="26" r="4" fill="#ffd166"/>' +
        '<path d="M36 53q7-6 14-1 7-5 14 1-7 4-14 1-7 3-14-1z" fill="#3b2418"/>',
    },
  };

  function avatar(charId, opts) {
    const o = opts || {};
    const acc = ACCESSORY[charId] || ACCESSORY.stajyer;
    const color = COLOR[charId] || '#888';
    const skin = SKIN[charId] || '#f1c27d';
    const flip = o.flip ? ' transform="translate(100 0) scale(-1 1)"' : '';
    return (
      `<svg class="avatar" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"${o.title ? ` aria-label="${o.title}"` : ''}><g${flip}>` +
      acc.back +
      `<path d="M14 100q0-34 36-34t36 34z" fill="${color}" stroke="rgba(0,0,0,.25)" stroke-width="1.5"/>` +
      acc.body +
      `<circle cx="50" cy="44" r="24" fill="${skin}" stroke="rgba(0,0,0,.2)" stroke-width="1.5"/>` +
      `<circle cx="26" cy="46" r="4.5" fill="${skin}"/><circle cx="74" cy="46" r="4.5" fill="${skin}"/>` +
      face(o.mood) +
      acc.head +
      '</g></svg>'
    );
  }

  function host(mood) {
    const eyes =
      mood === 'shock'
        ? '<circle cx="40" cy="40" r="6" fill="#fff"/><circle cx="60" cy="40" r="6" fill="#fff"/><circle cx="40" cy="40" r="2.5" fill="#1d2433"/><circle cx="60" cy="40" r="2.5" fill="#1d2433"/>'
        : '<rect x="34" y="36" width="11" height="8" rx="4" fill="#9ff3c4"/><rect x="55" y="36" width="11" height="8" rx="4" fill="#9ff3c4"/>';
    const mouth =
      mood === 'shock'
        ? '<ellipse cx="50" cy="55" rx="5" ry="6" fill="#9ff3c4"/>'
        : '<path d="M40 52q10 9 20 0" fill="none" stroke="#9ff3c4" stroke-width="3" stroke-linecap="round"/>';
    return (
      '<svg class="host" viewBox="0 0 100 130" xmlns="http://www.w3.org/2000/svg">' +
      '<g class="steam" fill="none" stroke="#c9c2b8" stroke-width="3" stroke-linecap="round" opacity=".8">' +
      '<path d="M40 6q-5 5 0 10t0 10"/><path d="M52 2q-5 5 0 10t0 10"/><path d="M64 6q-5 5 0 10t0 10"/></g>' +
      '<rect x="14" y="24" width="72" height="92" rx="12" fill="#5b3a29" stroke="#2e1d14" stroke-width="3"/>' +
      '<rect x="22" y="28" width="56" height="40" rx="8" fill="#1d2433"/>' +
      eyes +
      mouth +
      '<rect x="22" y="74" width="56" height="10" rx="4" fill="#8a5a3c"/>' +
      '<circle cx="30" cy="79" r="2.5" fill="#ffd166"/><circle cx="38" cy="79" r="2.5" fill="#ef476f"/>' +
      '<rect x="44" y="84" width="12" height="8" rx="2" fill="#2e1d14"/>' +
      '<path d="M36 98h28l-3 16H39z" fill="#fff" stroke="#2e1d14" stroke-width="2.5"/>' +
      '<path d="M64 101q8 1 5 8-2 3-6 3" fill="none" stroke="#2e1d14" stroke-width="2.5"/>' +
      '</svg>'
    );
  }

  const ITEM_ICON = { yegen: '👔', mesai: '☕', dosya: '📁' };
  const ITEM_NAME = { yegen: 'Patronun Yeğeni Kartı', mesai: 'Fazla Mesai Kahvesi', dosya: 'Dedikodu Dosyası' };
  const ACTION = {
    work: { icon: '💼', name: 'Çalış', past: 'Çalıştı' },
    suck: { icon: '🍰', name: 'Yağcılık', past: 'Yağcılık yaptı' },
    dig: { icon: '🕳️', name: 'Kuyu Kaz', past: 'Kuyu kazdı' },
    guard: { icon: '🛡️', name: 'Savun', past: 'Savundu' },
  };

  function money(n) {
    return `${Math.round(n).toLocaleString('tr-TR')}₺`;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }

  // The evening's stops: ☕ → 💸 → 🔨 → 🛗 → 🪜, with the current one highlighted.
  function planHtml(plan) {
    if (!plan || !plan.length) return '';
    return `<div class="plan">${plan
      .map(
        (s, i) =>
          `${i ? '<span class="pl-arrow">→</span>' : ''}<span class="pl-stop ${s.state}">` +
          `<span class="pl-ic">${s.state === 'done' ? '✔' : s.icon}</span><span class="pl-t">${esc(s.title)}</span></span>`
      )
      .join('')}</div>`;
  }

  // How-to card of a round: goal, numbered steps, final moves, how to win, prizes, side notes.
  function guideHtml(r) {
    const g = (r && r.guide) || {};
    let html = '<div class="guide">';
    if (g.goal) html += `<div class="g-goal"><span>🎯</span><span>${esc(g.goal)}</span></div>`;
    if (g.steps && g.steps.length) {
      html += `<ol class="g-steps">${g.steps
        .map(([ic, t], i) => `<li><span class="g-no">${i + 1}</span><span class="g-ic">${ic}</span><span>${esc(t)}</span></li>`)
        .join('')}</ol>`;
    }
    if (g.moves) {
      html += `<div class="g-moves">${g.moves
        .map(([ic, n, d]) => `<div class="g-move"><span class="g-ic">${ic}</span><b>${esc(n)}</b><span>${esc(d)}</span></div>`)
        .join('')}</div>`;
    }
    if (g.win) html += `<div class="g-win"><span>🏆</span><span>${esc(g.win)}</span></div>`;
    if (r && r.prizes) {
      const medal = ['🥇', '🥈', '🥉', '4.'];
      html += `<div class="g-prizes"><span class="g-lbl">Sıra ödülü:</span>${r.prizes
        .map((p, i) => `<span class="g-prize">${medal[i]} ${money(p)}</span>`)
        .join('')}</div>`;
    }
    if (g.extra && g.extra.length) html += `<ul class="g-extra">${g.extra.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    return `${html}</div>`;
  }

  // "Bölüm 2/4" (the final is not counted, it is announced on its own) or "Büyük final".
  function roundLabel(r, plan) {
    if (!r) return '';
    if (r.key === 'final') return 'Büyük final';
    const games = (plan || []).filter((s) => s.key !== 'final').length || r.total;
    return `Bölüm ${r.index}/${games}`;
  }

  // Cards for a twist that appears for the first time this round.
  function newsHtml(news) {
    return (news || [])
      .map((n) => `<div class="newcard"><div class="nc-t">${n.icon} ${esc(n.title)}</div><div class="nc-x">${esc(n.text)}</div></div>`)
      .join('');
  }

  window.KK = { avatar, host, COLOR, NAME, ITEM_ICON, ITEM_NAME, ACTION, money, esc, planHtml, guideHtml, newsHtml, roundLabel };
})();
