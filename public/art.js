/* Shared drawings for the TV and the phones: office characters and Köpüklü,
   the talking coffee machine host. Everything is inline SVG, no image files. */
(function () {
  'use strict';

  const INK = '#18213a';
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

  // Darken (amt < 0) or lighten (amt > 0) a #rrggbb colour.
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const f = (c) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
    const r = f(n >> 16);
    const g = f((n >> 8) & 255);
    const b = f(n & 255);
    return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
  }

  const S2 = `stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"`;
  const S16 = `stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"`;

  const face = (mood) => {
    let eyes;
    let brows;
    let mouth;
    if (mood === 'dizzy') {
      eyes = `<path d="M38.5 40.5l6 6M44.5 40.5l-6 6M55.5 40.5l6 6M61.5 40.5l-6 6" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`;
      brows = '';
      mouth = `<path d="M42 56q2.5-3 5 0t5 0 5 0" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`;
    } else {
      eyes =
        `<ellipse cx="42" cy="44" rx="2.9" ry="3.7" fill="${INK}"/><ellipse cx="58" cy="44" rx="2.9" ry="3.7" fill="${INK}"/>` +
        '<circle cx="43" cy="42.6" r="1.1" fill="#fff"/><circle cx="59" cy="42.6" r="1.1" fill="#fff"/>';
      brows =
        mood === 'sad'
          ? `<path d="M37 35.5q5 .5 9.5 3M53.5 38.5q4.5-2.5 9.5-3" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`
          : `<path d="M37 37q5-3.2 9.5-.8M53.5 36.2q4.5-2.4 9.5.8" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`;
      mouth =
        mood === 'sad'
          ? `<path d="M43.5 57.5q6.5-5.5 13 0" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`
          : `<path d="M43 52q7 7.5 14 0z" fill="#8a2c1f" ${S2}/><path d="M46.6 55.4q3.4-2.2 6.8 0q-3.4 2-6.8 0z" fill="#e2736a"/>`;
    }
    return eyes + brows + mouth + '<circle cx="35.5" cy="51" r="3.4" fill="#f0857a" opacity=".45"/><circle cx="64.5" cy="51" r="3.4" fill="#f0857a" opacity=".45"/>';
  };

  // Each character: what sits behind the head, on the torso and on the head.
  const ACCESSORY = {
    stajyer: {
      back: '',
      body: (c) =>
        `<path d="M40.5 68.5l9.5 7.5 9.5-7.5-2.5-2.5h-14z" fill="#fff" ${S16}/>` +
        '<path d="M42 70l6.5 13M58 70l-6.5 13" stroke="#2d7dd2" stroke-width="2.6" stroke-linecap="round"/>' +
        `<rect x="42.5" y="81" width="15" height="14" rx="2" fill="#fff" ${S16}/><rect x="42.5" y="81" width="15" height="4.5" rx="1.5" fill="#d3243a"/>` +
        `<path d="M45.5 89h9M45.5 92h6" stroke="${INK}" stroke-width="1.2"/>` +
        `<path d="M14 100q1-14 9-22" fill="none" stroke="${shade(c, -0.25)}" stroke-width="1.6" opacity=".6"/>`,
      head:
        '<path d="M27.5 41q-1.5 6 2 9l2.5-8z" fill="#7a4a24"/><path d="M72.5 41q1.5 6-2 9l-2.5-8z" fill="#7a4a24"/>' +
        `<path d="M27 37q0-20 23-20t23 20z" fill="#2e6bd8" ${S2}/>` +
        '<path d="M50 17.5v19" stroke="#1f4fae" stroke-width="1.6"/>' +
        `<path d="M46 35.5h36q3.5.3 2 3.3-1.2 2.2-5 2.2H46z" fill="#1f4fae" ${S2}/>` +
        `<circle cx="50" cy="17.5" r="2.6" fill="#ffd23f" ${S16}/>`,
    },
    muhasebe: {
      back: '',
      body: (c) =>
        `<path d="M40 68l10 10.5 10-10.5z" fill="#fff" ${S16}/>` +
        `<path d="M50 75.5l-3.6 4 3.6 16.5 3.6-16.5z" fill="#1c2f5e" ${S16}/><path d="M47.4 72.5h5.2l-1 3.6h-3.2z" fill="#1c2f5e" ${S16}/>` +
        `<rect x="61" y="81" width="10" height="9" rx="1.2" fill="${shade(c, -0.22)}" ${S16}/>` +
        '<path d="M63.5 81v-4.5M67.2 81v-5.5" stroke="#d3243a" stroke-width="2" stroke-linecap="round"/>',
      head:
        `<path d="M27 41q-1.5-23 23-24 23 0 24.5 22-6-8.5-18.5-9.5-4.5 4-14.5 4-9 0-14.5 7.5z" fill="#4a3426" ${S2}/>` +
        '<path d="M56 21q8 2 12 8" fill="none" stroke="#fff" stroke-width="1.5" opacity=".35" stroke-linecap="round"/>' +
        `<g fill="#fff" fill-opacity=".22" stroke="${INK}" stroke-width="2.2"><circle cx="42" cy="44" r="7"/><circle cx="58" cy="44" r="7"/></g>` +
        `<path d="M49 44h2M35 43l-7.5-2M65 43l7.5-2" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`,
    },
    itci: {
      back: '',
      body: (c) =>
        `<path d="M32.5 71q17.5 14 35 0-3-5.5-9.5-6.5-8 6.5-16 0-6.5 1-9.5 6.5z" fill="${shade(c, -0.15)}" ${S16}/>` +
        '<path d="M45 77v10M55 77v10" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>' +
        `<path d="M36 89h28l-2.5 11h-23z" fill="${shade(c, -0.15)}" ${S16}/>`,
      head:
        `<path d="M26 43q-3.5-25 22-27 4.5-4.5 10.5 0 18 2.5 17 25-4-7.5-9-8.5 2 5-2 8.5-3-8.5-12-9.5-6 6.5-14 4.5-6.5 2-12.5 7z" fill="#2a1f1a" ${S2}/>` +
        '<path d="M23.5 47q0-31 26.5-31t26.5 31" fill="none" stroke="#3b4252" stroke-width="4.2"/>' +
        `<rect x="19.5" y="39.5" width="9.5" height="15" rx="3.6" fill="#3b4252" ${S16}/><rect x="71" y="39.5" width="9.5" height="15" rx="3.6" fill="#3b4252" ${S16}/>` +
        '<path d="M25 54q2 10 15 10" fill="none" stroke="#3b4252" stroke-width="2.5" stroke-linecap="round"/>' +
        `<circle cx="41" cy="64" r="2.9" fill="#d3243a" stroke="${INK}" stroke-width="1.2"/>`,
    },
    satisci: {
      back: '',
      body: (c) =>
        `<path d="M41 68l9 11 9-11z" fill="#fff" ${S16}/>` +
        `<path d="M50 74l-3.2 3.6 3.2 17.4 3.2-17.4z" fill="#ffd23f" ${S16}/>` +
        `<path d="M41 68l9 11-8 15-9.5-21zM59 68l-9 11 8 15 9.5-21z" fill="${shade(c, -0.22)}" ${S16}/>` +
        `<path d="M63.5 83.5l3-4.2 3 4.2z" fill="#fff" stroke="${INK}" stroke-width="1.2"/>`,
      head:
        `<path d="M26 41q-1-25 25.5-25 18.5 0 23.5 15.5-8.5-6.5-20.5-5.5-14 1-28.5 15z" fill="#151515" ${S2}/>` +
        '<path d="M56 19.5q9 2 13.5 9.5" fill="none" stroke="#fff" stroke-width="1.8" opacity=".5" stroke-linecap="round"/>',
      grin: `<path d="M41.5 51.5q8.5 10 17 0z" fill="#fff" ${S2}/><path d="M44.5 53.8h11" stroke="${INK}" stroke-width="1" opacity=".5"/>`,
    },
    ik: {
      back: `<circle cx="50" cy="16.5" r="9.5" fill="#6b3e26" ${S2}/>`,
      body: () =>
        '<path d="M40.5 69.5q9.5 8 19 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M42.5 71q7.5 7.5 15 0" fill="none" stroke="#ffd23f" stroke-width="1.6"/>' +
        `<rect x="57" y="76" width="17" height="21" rx="2" fill="#c8945c" ${S16}/><rect x="59.5" y="79" width="12" height="16" fill="#fff"/>` +
        `<rect x="62" y="74" width="7" height="4" rx="1" fill="#9aa3b2" stroke="${INK}" stroke-width="1.2"/>` +
        '<path d="M61.5 83h8M61.5 86.5h8M61.5 90h5" stroke="#9aa3b2" stroke-width="1.3"/>',
      head:
        `<path d="M26 47q-4-30 24-30t24 30q-3-10-10-14-8 5.5-24 3.5-9 2-14 10.5z" fill="#6b3e26" ${S2}/>` +
        '<path d="M41.5 22q-4 1-6.5 4" fill="none" stroke="#fff" stroke-width="1.5" opacity=".35" stroke-linecap="round"/>' +
        `<circle cx="27" cy="53" r="2.3" fill="#ffd23f" stroke="${INK}" stroke-width="1"/><circle cx="73" cy="53" r="2.3" fill="#ffd23f" stroke="${INK}" stroke-width="1"/>`,
    },
    guvenlik: {
      back: '',
      body: () =>
        `<path d="M41 68l9 9 9-9z" fill="#e6eaf0" ${S16}/><path d="M50 74.5l-3 3.5 3 15.5 3-15.5z" fill="#1b1d2e" ${S16}/>` +
        `<path d="M32.5 79h10.5v6.5q0 5-5.2 7.2-5.3-2.2-5.3-7.2z" fill="#ffd166" ${S16}/>` +
        `<rect x="61.5" y="75" width="7.5" height="11.5" rx="1.6" fill="#2b2d42" stroke="${INK}" stroke-width="1.4"/><path d="M67 75v-4.5" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`,
      head:
        `<path d="M25 36q2-19 25-19t25 19z" fill="#2b2d42" ${S2}/>` +
        `<rect x="22" y="32.5" width="56" height="7" rx="3" fill="#1b1d2e" ${S2}/>` +
        `<path d="M44.5 21h11l-1.8 7.5h-7.4z" fill="#ffd166" stroke="${INK}" stroke-width="1.4"/>` +
        `<path d="M37.5 53.5q6.5-5 12.5-1 6-4 12.5 1-5.5 4.2-12.5 1.2-7 3-12.5-1.2z" fill="#3b2418" stroke="${INK}" stroke-width="1.3"/>`,
    },
  };

  function avatar(charId, opts) {
    const o = opts || {};
    const acc = ACCESSORY[charId] || ACCESSORY.stajyer;
    const color = COLOR[charId] || '#888888';
    const skin = SKIN[charId] || '#f1c27d';
    const flip = o.flip ? ' transform="translate(100 0) scale(-1 1)"' : '';
    return (
      `<svg class="avatar" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"${o.title ? ` aria-label="${o.title}"` : ''}><g${flip}>` +
      acc.back +
      `<path d="M43 60h14v11q-7 5-14 0z" fill="${shade(skin, -0.12)}" ${S2}/>` +
      `<path d="M13 100q1-30 37-31 36 1 37 31z" fill="${color}" ${S2}/>` +
      `<path d="M61 70.5q23.5 5.5 25.5 29.5H71q-2-17-10-29.5z" fill="${shade(color, -0.2)}" opacity=".75"/>` +
      acc.body(color) +
      `<circle cx="27.5" cy="46" r="5" fill="${skin}" ${S2}/><circle cx="72.5" cy="46" r="5" fill="${skin}" ${S2}/>` +
      `<circle cx="50" cy="43" r="23" fill="${skin}" ${S2}/>` +
      '<path d="M59 21.8A23 23 0 0 1 59 64.2 26 26 0 0 0 59 21.8z" fill="#000" opacity=".07"/>' +
      face(o.mood) +
      (acc.grin && !o.mood ? acc.grin : '') +
      acc.head +
      '</g></svg>'
    );
  }

  // Köpüklü, the coffee machine that hosts the evening.
  function host(mood) {
    const glow = '#8ff0c0';
    const eyes =
      mood === 'shock'
        ? `<g class="eyes"><circle cx="38.5" cy="49" r="6" fill="${glow}"/><circle cx="61.5" cy="49" r="6" fill="${glow}"/><circle cx="38.5" cy="49" r="2.4" fill="#0f1a2e"/><circle cx="61.5" cy="49" r="2.4" fill="#0f1a2e"/></g>`
        : `<g class="eyes"><rect x="33" y="44.5" width="11" height="9" rx="4.5" fill="${glow}"/><rect x="56" y="44.5" width="11" height="9" rx="4.5" fill="${glow}"/></g>`;
    const mouth =
      mood === 'shock'
        ? `<ellipse class="mouth" cx="50" cy="62" rx="4.5" ry="4" fill="${glow}"/>`
        : `<path class="mouth" d="M41 59q9 7.5 18 0" fill="none" stroke="${glow}" stroke-width="3" stroke-linecap="round"/>`;
    return (
      '<svg class="host" viewBox="0 0 100 130" xmlns="http://www.w3.org/2000/svg">' +
      '<g class="steam" fill="none" stroke="#b9c3cf" stroke-width="3" stroke-linecap="round">' +
      '<path d="M40 4q-5 5 0 9t0 9"/><path d="M52 1q-5 5 0 9t0 9"/><path d="M64 4q-5 5 0 9t0 9"/></g>' +
      `<rect x="20" y="112" width="13" height="8" rx="2" fill="${INK}"/><rect x="67" y="112" width="13" height="8" rx="2" fill="${INK}"/>` +
      `<rect x="12" y="22" width="76" height="94" rx="14" fill="#6a4130" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M12.2 35q.8-13 13.8-13h48q13 0 13.8 13z" fill="#4e2e21" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      '<rect x="16.5" y="38" width="4.5" height="70" rx="2.2" fill="#fff" opacity=".13"/>' +
      `<rect x="21" y="35" width="58" height="38" rx="9" fill="#0f1a2e" stroke="${INK}" stroke-width="2.5"/>` +
      '<rect x="24.5" y="38.5" width="51" height="31" rx="6.5" fill="#16264a"/>' +
      '<path d="M27 41.5h20" stroke="#fff" stroke-width="1.6" opacity=".12" stroke-linecap="round"/>' +
      eyes +
      mouth +
      `<rect x="21" y="77" width="58" height="9" rx="4.5" fill="#8a5a3c" stroke="${INK}" stroke-width="2"/>` +
      `<circle cx="29" cy="81.5" r="2.6" fill="#ffd23f" stroke="${INK}" stroke-width="1.2"/><circle cx="37" cy="81.5" r="2.6" fill="#d3243a" stroke="${INK}" stroke-width="1.2"/>` +
      `<circle cx="69" cy="81.5" r="3" fill="#cfd6df" stroke="${INK}" stroke-width="1.2"/><path d="M69 79.6v1.9" stroke="${INK}" stroke-width="1.2"/>` +
      `<path d="M44 86h12v5.5h-3v3h-6v-3h-3z" fill="#2a1a12" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>` +
      `<rect x="22" y="106" width="56" height="6" rx="2" fill="#2a1a12" stroke="${INK}" stroke-width="2"/>` +
      `<path d="M38 95h24l-2.6 11H40.6z" fill="#fff" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>` +
      '<path d="M39.6 97.6h20.8" stroke="#6a4130" stroke-width="2.6"/>' +
      `<path d="M62 97.8q7.5 0 5.4 5.2-1.6 3.2-6.4 3" fill="none" stroke="${INK}" stroke-width="2.2"/>` +
      '</svg>'
    );
  }

  // Drawn icons for the rounds, the auction items and the final moves.
  const S3 = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
  const ladderRungs = () => {
    let out = '';
    for (const y of [17, 27, 37, 47, 57]) {
      const l = 18 + ((60 - y) * 6) / 52;
      const r = 46 - ((60 - y) * 6) / 52;
      out += `<path d="M${l.toFixed(1)} ${y}H${r.toFixed(1)}" stroke="${INK}" stroke-width="6.5" stroke-linecap="round"/><path d="M${(l + 1).toFixed(1)} ${y}H${(r - 1).toFixed(1)}" stroke="#e8b984" stroke-width="3" stroke-linecap="round"/>`;
    }
    return out;
  };
  const ICONS = {
    kahve:
      '<g fill="none" stroke="#9aa6b8" stroke-width="2.6" stroke-linecap="round"><path d="M24 4q-3 4 0 8t0 8"/><path d="M33 2q-3 4 0 8t0 8"/><path d="M42 4q-3 4 0 8t0 8"/></g>' +
      `<path d="M52 30h3q7 0 7 7.5T55 45h-3" fill="none" ${S3}/>` +
      `<path d="M12 24h40v22q0 12-12 12H24q-12 0-12-12z" fill="#fff" ${S3}/>` +
      '<rect x="15" y="26" width="34" height="4" rx="2" fill="#6a4130"/>' +
      '<path d="M12.5 39h39" stroke="#d3243a" stroke-width="4.5"/>' +
      '<path d="M44 31v15q0 8.5-7 9.5h3q12 0 12-12V31z" fill="#000" opacity=".07"/>',
    butce:
      `<path d="M28 37V16A21 21 0 1 0 49 37z" fill="#3fbf7f" ${S3}/>` +
      `<path d="M34 31V10a21 21 0 0 1 21 21z" fill="#d3243a" ${S3}/>` +
      '<text x="24" y="47" font-size="16" font-weight="900" text-anchor="middle" fill="#14633e" font-family="Arial, sans-serif">₺</text>',
    muzayede:
      `<rect x="28" y="50" width="30" height="8" rx="2" fill="#7a4a26" ${S3}/>` +
      `<g transform="rotate(-38 30 30)"><rect x="28.5" y="24" width="5" height="32" rx="2.5" fill="#c48a55" ${S3}/>` +
      `<rect x="17" y="9" width="28" height="15" rx="3" fill="#a0673b" ${S3}/>` +
      '<path d="M22.5 10.5v12M39.5 10.5v12" stroke="#ffd23f" stroke-width="3"/></g>',
    asansor:
      `<rect x="9" y="7" width="44" height="52" rx="3" fill="#5b6b80" ${S3}/>` +
      `<rect x="14" y="19" width="34" height="38" fill="#d7dde5" ${S3}/>` +
      `<path d="M31 19v38" ${S3}/><path d="M22 27v22M40 27v22" stroke="#fff" stroke-width="2" opacity=".7"/>` +
      '<rect x="23" y="10" width="16" height="6.5" rx="1.5" fill="#18213a"/><path d="M28 15l3-3.4 3 3.4z" fill="#ff5d5d"/>' +
      `<circle cx="58" cy="31" r="2.8" fill="#ffd23f" ${S3.replace('3"', '2"')}/><circle cx="58" cy="40" r="2.8" fill="#fff" ${S3.replace('3"', '2"')}/>`,
    evrak:
      `<rect x="22" y="9" width="20" height="10" rx="3" fill="none" ${S3}/>` +
      `<rect x="7" y="17" width="50" height="38" rx="4" fill="#7a4a26" ${S3}/>` +
      '<path d="M7.5 31h49" stroke="#18213a" stroke-width="3"/>' +
      `<rect x="25" y="27" width="14" height="9" rx="1.5" fill="#ffc61a" ${S3.replace('3"', '2"')}/>` +
      '<rect x="12" y="40" width="22" height="9" fill="#f6f7f9"/><path d="M14 43h18M14 46h12" stroke="#d3243a" stroke-width="1.6"/>',
    final:
      `<path d="M18 60L24 9M46 60L40 9" stroke="${INK}" stroke-width="7.5" stroke-linecap="round"/>` +
      '<path d="M18 60L24 9M46 60L40 9" stroke="#c48a55" stroke-width="3.8" stroke-linecap="round"/>' +
      ladderRungs() +
      `<path d="M32 .5l2.7 5.4 6 .9-4.3 4.2 1 5.9-5.4-2.8-5.4 2.8 1-5.9-4.3-4.2 6-.9z" fill="#ffd23f" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
    yegen:
      `<path d="M29 14h6l7.5 33.5L32 58 21.5 47.5z" fill="#7c5ce6" ${S3}/>` +
      '<path d="M27.6 23.5l9.8-3.6M25.8 32.5l13.6-5M24.2 41.5l16.8-6" stroke="#ffd23f" stroke-width="2.6"/>' +
      `<path d="M26.5 6h11l-2.5 8.5h-6z" fill="#6b4fd8" ${S3}/>`,
    mesai:
      `<path d="M17 18h30l-4 40H21z" fill="#fff" ${S3}/>` +
      `<path d="M14 12h36v7H14z" fill="#d7dde5" ${S3}/><rect x="21" y="7" width="22" height="5.5" rx="2" fill="#d7dde5" ${S3}/>` +
      `<path d="M19.6 28h24.8l-1.5 15.5H21.1z" fill="#a0673b" ${S3}/>` +
      '<path d="M32 31.5l3.2 4.2-3.2 4.2-3.2-4.2z" fill="#ffd23f"/>',
    dosya:
      `<path d="M6 16h18l5 5h29v33H6z" fill="#cda352" ${S3}/>` +
      `<path d="M6 26h52v28H6z" fill="#e7c67c" ${S3}/>` +
      '<g transform="rotate(-8 32 39)"><rect x="15" y="33" width="34" height="11" rx="2" fill="none" stroke="#d3243a" stroke-width="2.6"/>' +
      '<text x="32" y="41.6" font-size="8.5" font-weight="900" text-anchor="middle" fill="#d3243a" font-family="Arial, sans-serif">GİZLİ</text></g>',
    work:
      `<path d="M24 21v-6q0-3.5 3.5-3.5h9Q40 11.5 40 15v6" fill="none" ${S3}/>` +
      `<rect x="7" y="21" width="50" height="34" rx="5" fill="#8a5a3c" ${S3}/>` +
      `<path d="M7 34h50" ${S3}/>` +
      `<rect x="28" y="30" width="8" height="8" rx="1.5" fill="#ffd23f" stroke="${INK}" stroke-width="2.2"/>`,
    suck:
      `<path d="M7 35L55 22v27H7z" fill="#f7e1b5" ${S3}/>` +
      `<path d="M7 35L55 22v8L7 42z" fill="#ff8fb1" ${S3}/>` +
      '<path d="M9 46h44" stroke="#ff8fb1" stroke-width="3.5"/>' +
      '<path d="M41 15q2.5-7 8-8" fill="none" stroke="#1e9e6a" stroke-width="2.4" stroke-linecap="round"/>' +
      `<circle cx="41" cy="20" r="5.2" fill="#d3243a" stroke="${INK}" stroke-width="2.4"/>`,
    dig:
      `<ellipse cx="27" cy="47" rx="22" ry="9.5" fill="#6a4130" ${S3}/>` +
      '<ellipse cx="27" cy="46" rx="15.5" ry="5.5" fill="#120b07"/>' +
      `<path d="M47 6L42.5 33" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M47 6L42.5 33" stroke="#c48a55" stroke-width="2.6" stroke-linecap="round"/>` +
      `<path d="M41.5 3.5h11" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>` +
      `<path d="M36 31.5h13l-1.2 10.5q-5.5 5.5-11 0z" fill="#cfd6df" ${S3}/>`,
    guard:
      `<path d="M32 5l22 7.5v15q0 20.5-22 30.5Q10 48 10 27.5v-15z" fill="#2d7dd2" ${S3}/>` +
      '<path d="M32 11.5l16 5.4v11q0 14.5-16 22.6z" fill="#fff" opacity=".18"/>' +
      '<path d="M21.5 31.5l7 7L43 24" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
  };
  ICONS.koltuk =
    `<path d="M10 24v10M54 24v10" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>` +
    `<rect x="17" y="4" width="30" height="31" rx="9" fill="#9b2335" ${S3}/>` +
    '<path d="M24 13h16M24 21h16" stroke="#6e1624" stroke-width="2.4" stroke-linecap="round"/>' +
    '<path d="M21 8q4-2 9-2" fill="none" stroke="#fff" stroke-width="2" opacity=".35" stroke-linecap="round"/>' +
    `<rect x="9" y="32" width="46" height="9" rx="4.5" fill="#b02a3f" ${S3}/>` +
    `<path d="M32 41v10M17 59l15-8 15 8" fill="none" ${S3}/>` +
    `<circle cx="17" cy="59" r="2.6" fill="${INK}"/><circle cx="47" cy="59" r="2.6" fill="${INK}"/><circle cx="32" cy="58" r="2.6" fill="${INK}"/>`;
  ICONS.crown =
    `<path d="M7 46L11 16l12 14 9-20 9 20 12-14 4 30z" fill="#ffd23f" ${S3}/>` +
    `<rect x="7" y="45" width="50" height="10" rx="2.5" fill="#f2b705" ${S3}/>` +
    `<circle cx="32" cy="50" r="3" fill="#d3243a" stroke="${INK}" stroke-width="1.6"/><circle cx="19" cy="50" r="2.4" fill="#2d7dd2" stroke="${INK}" stroke-width="1.6"/><circle cx="45" cy="50" r="2.4" fill="#21a366" stroke="${INK}" stroke-width="1.6"/>`;

  function icon(key, cls) {
    const body = ICONS[key];
    if (!body) return '';
    return `<svg class="ic${cls ? ` ${cls}` : ''}" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`;
  }
  // Emoji the server sends for final moves, mapped to the drawn icons.
  const MOVE_ICON = { '💼': 'work', '🍰': 'suck', '🕳️': 'dig', '🛡️': 'guard' };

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
          `<span class="pl-ic">${icon(s.key) || s.icon}</span><span class="pl-t">${esc(s.title)}</span>${s.state === 'done' ? '<span class="pl-ok">✔</span>' : ''}</span>`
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
        .map(([ic, n, d]) => `<div class="g-move"><span class="g-ic">${icon(MOVE_ICON[ic]) || ic}</span><b>${esc(n)}</b><span>${esc(d)}</span></div>`)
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

  // Seat badge of live mini-games: the number inside its shape (1 circle, 2 square,
  // 3 triangle, 4 diamond), the same as on the player's ring on the TV floor.
  function seatBadge(number, color) {
    const n = ((number - 1) % 4) + 1;
    const shape = [
      '<circle cx="24" cy="24" r="19"',
      '<rect x="6" y="6" width="36" height="36" rx="6"',
      '<polygon points="24,4 45,41 3,41"',
      '<polygon points="24,3 45,24 24,45 3,24"',
    ][n - 1];
    return (
      `<svg class="badge" viewBox="0 0 48 48" aria-hidden="true">${shape} fill="${esc(color)}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` +
      `<text x="24" y="${n === 3 ? 34 : 31}" text-anchor="middle" font-size="20" font-weight="900" fill="#fff" stroke="${INK}" stroke-width="4" paint-order="stroke" font-family="Bahnschrift, Arial Black, sans-serif">${number}</text></svg>`
    );
  }

  window.KK = { avatar, host, icon, MOVE_ICON, INK, COLOR, NAME, ITEM_ICON, ITEM_NAME, ACTION, money, esc, planHtml, guideHtml, newsHtml, roundLabel, seatBadge };
})();
