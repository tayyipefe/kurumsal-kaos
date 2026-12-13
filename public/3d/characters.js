// Player characters. Two design proposals for the look test:
//   'calisan'  office workers: big heads, role-colored clothes, a head prop that says who they are
//   'esya'     living office objects (mug, calculator, CRT monitor, desk phone) on rubber-hose legs
// Every character is built from simple shapes, faces +Z, stands on y = 0 and has a rig the
// animation code moves: squash (scales from the feet), body (leans), arms, legs, eyes.
import * as THREE from '../vendor/three/three.module.js';
import { toon, flat, solid, INK } from './toon.js';

export const ROLES = [
  { id: 'stajyer', name: 'Stajyer', color: '#f2b705' },
  { id: 'muhasebe', name: 'Muhasebeci', color: '#2d7dd2' },
  { id: 'itci', name: "IT'ci", color: '#21a366' },
  { id: 'satisci', name: 'Satışçı', color: '#e4572e' },
];

export const DESIGNS = {
  calisan: { name: 'Çalışanlar', names: { stajyer: 'Stajyer', muhasebe: 'Muhasebeci', itci: "IT'ci", satisci: 'Satışçı' } },
  esya: { name: 'Ofis eşyaları', names: { stajyer: 'Kupa', muhasebe: 'Hesap makinesi', itci: 'Monitör', satisci: 'Telefon' } },
};

const RIM = { rim: 0.13 };
const WHITE = '#f6f7f9';

// ---------------- shape helpers ----------------

const geoCache = new Map();
const geo = (key, make) => {
  let g = geoCache.get(key);
  if (!g) geoCache.set(key, (g = make()));
  return g;
};
const sphere = (r) => geo(`s${r}`, () => new THREE.SphereGeometry(r, 28, 18));
const dome = (r, theta) => geo(`d${r},${theta}`, () => new THREE.SphereGeometry(r, 28, 12, 0, Math.PI * 2, 0, theta));
const bowl = (r) => geo(`w${r}`, () => new THREE.SphereGeometry(r, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2));
const capsule = (r, len) => geo(`c${r},${len}`, () => new THREE.CapsuleGeometry(r, len, 8, 20));
const box = (w, h, d) => geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (rt, rb, h, seg = 28) => geo(`y${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
const torus = (r, t, arc = Math.PI * 2) => geo(`t${r},${t},${arc}`, () => new THREE.TorusGeometry(r, t, 10, 36, arc));

function put(parent, obj, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
  obj.position.set(x, y, z);
  obj.rotation.set(rx, ry, rz);
  obj.scale.set(sx, sy, sz);
  parent.add(obj);
  return obj;
}

/** A cylinder between two points (straps, cords, a microphone boom). */
function rod(parent, a, b, r, material, outline = 0.012) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const m = solid(cyl(r, r, A.distanceTo(B), 10), material, { outline });
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
  parent.add(m);
  return m;
}

function addEyes(parent, { y, z, gap, r, x = 0 }) {
  const eyes = new THREE.Group();
  eyes.position.set(x, y, z);
  parent.add(eyes);
  for (const side of [-1, 1]) {
    put(eyes, solid(sphere(r), flat('#ffffff'), { outline: 0.018, shadow: false }), { x: side * gap, sy: 1.15, sz: 0.55 });
    put(eyes, new THREE.Mesh(sphere(r * 0.56), flat(INK)), { x: side * gap + side * r * 0.08, y: -r * 0.05, z: r * 0.3, sy: 1.12, sz: 0.5 });
    put(eyes, new THREE.Mesh(sphere(r * 0.2), flat('#ffffff')), { x: side * gap + r * 0.2, y: r * 0.28, z: r * 0.58 });
  }
  return eyes;
}

function addSmile(parent, { y, z, r = 0.085, t = 0.018, color = INK }) {
  return put(parent, new THREE.Mesh(torus(r, t, Math.PI * 0.8), flat(color)), { y, z, rz: Math.PI * 1.1 });
}

/** Wide toothy grin: a half disc with a line between the teeth rows. */
function addGrin(parent, { y, z, w, h }) {
  put(parent, solid(bowl(w), flat(WHITE), { outline: 0.018, shadow: false }), { y, z, sy: h / w, sz: 0.3 });
  put(parent, new THREE.Mesh(box(w * 1.5, 0.014, 0.01), flat(INK)), { y: y - h * 0.38, z: z + w * 0.25 });
}

function addBrows(parent, { y, z, gap, angle = 0.15, w = 0.1 }) {
  for (const side of [-1, 1]) put(parent, new THREE.Mesh(box(w, 0.024, 0.02), flat(INK)), { x: side * gap, y, z, rz: side * angle });
}

/**
 * Root -> squash (scales from the feet) -> body (pivots at the hips) + legs.
 * Arms hang from shoulders on the body.
 */
function makeRig(o) {
  const root = new THREE.Group();
  const squash = new THREE.Group();
  const body = new THREE.Group();
  root.add(squash);
  body.position.y = o.hipY;
  squash.add(body);
  const legLen = Math.max(0.02, o.hipY - 2 * o.legR - o.shoe[1] * 0.9);
  const legs = [-1, 1].map((side) => {
    const hip = new THREE.Group();
    hip.position.set(side * o.hipX, o.hipY, 0);
    squash.add(hip);
    put(hip, solid(capsule(o.legR, legLen), toon(o.legColor, RIM), { outline: 0.03 }), { y: -(legLen / 2 + o.legR) });
    put(hip, solid(sphere(o.shoe[2]), toon(o.shoeColor, RIM), { outline: 0.03 }), {
      y: -(o.hipY - o.shoe[1]),
      z: o.shoe[2] * 0.35,
      sx: o.shoe[0] / o.shoe[2],
      sy: o.shoe[1] / o.shoe[2],
    });
    return hip;
  });
  const arms = [-1, 1].map((side) => {
    const sh = new THREE.Group();
    sh.position.set(side * o.shoulder[0], o.shoulder[1] - o.hipY, o.shoulder[2] || 0);
    sh.rotation.z = side * 0.32;
    sh.userData.side = side;
    body.add(sh);
    put(sh, solid(capsule(o.armR, o.armLen), toon(o.armColor, RIM), { outline: 0.03 }), { y: -(o.armLen / 2 + o.armR) * 0.92 });
    put(sh, solid(sphere(o.handR), toon(o.handColor, RIM), { outline: 0.03 }), { y: -(o.armLen + 2 * o.armR) * 0.92 - o.handR * 0.35 });
    return sh;
  });
  return { root, squash, body, legs, arms, at: (y) => y - o.hipY };
}

function finish(role, design, r, extra) {
  const bounds = new THREE.Box3().setFromObject(r.root);
  const size = bounds.getSize(new THREE.Vector3());
  r.root.name = `${design}:${role.id}`;
  return {
    root: r.root,
    role,
    design,
    name: DESIGNS[design].names[role.id],
    radius: extra.radius,
    height: size.y,
    size,
    rig: {
      squash: r.squash,
      body: r.body,
      arms: r.arms,
      legs: r.legs,
      eyes: extra.eyes,
      spin: extra.spin || [],
      steam: extra.steam || [],
      glow: extra.glow || [],
    },
  };
}

// ---------------- design A: office workers ----------------

const SKIN = { light: '#f6cfa8', medium: '#e3aa7a', tan: '#c88a58', dark: '#8a5638' };
// Each worker has its own build so the four read apart even without color:
// the intern is thin and tall, the accountant round, the IT person average, the salesperson broad.
const WORKER = {
  stajyer: { skin: SKIN.light, pants: '#3b4f7a', hair: '#7a4a24', torso: { r: 0.28, len: 0.4, wide: 1 } },
  muhasebe: { skin: SKIN.medium, pants: '#5c6b7a', hair: '#4a2c1d', torso: { r: 0.38, len: 0.08, wide: 1.06 } },
  itci: { skin: SKIN.tan, pants: '#2c3a5a', hair: '#22252b', torso: { r: 0.34, len: 0.24, wide: 1 } },
  satisci: { skin: SKIN.dark, pants: '#1f2a44', hair: '#24160d', torso: { r: 0.34, len: 0.26, wide: 1.24 } },
};
const TORSO_Y = 0.74;

function worker(role) {
  const c = role.color;
  const w = WORKER[role.id];
  const tr = w.torso;
  const top = TORSO_Y + tr.len / 2 + tr.r; // top of the torso
  const capY = TORSO_Y + tr.len / 2; // center of its rounded top
  /** Depth of the torso surface at a height (front of the chest). */
  const chestZ = (y) => (y <= capY ? tr.r : Math.sqrt(Math.max(0, tr.r * tr.r - (y - capY) ** 2)));
  const r = makeRig({
    hipY: 0.36,
    hipX: 0.15,
    legR: 0.09,
    legColor: w.pants,
    shoe: [0.12, 0.075, 0.17],
    shoeColor: INK,
    shoulder: [tr.r * tr.wide - 0.01, top - 0.2, 0],
    armR: 0.085,
    armLen: 0.2,
    armColor: c,
    handR: 0.1,
    handColor: w.skin,
  });
  const B = r.body;
  const at = r.at;
  put(B, solid(capsule(tr.r, tr.len), toon(c, RIM)), { y: at(TORSO_Y), sx: tr.wide });

  const head = new THREE.Group();
  head.position.y = at(top + 0.25);
  B.add(head);
  const skin = toon(w.skin, RIM);
  put(head, solid(sphere(0.35), skin), {});
  for (const side of [-1, 1]) put(head, solid(sphere(0.075), skin, { outline: 0.025 }), { x: side * 0.34, y: -0.03 });
  put(head, solid(sphere(0.055), toon(new THREE.Color(w.skin).multiplyScalar(0.88)), { outline: 0.018 }), { y: -0.05, z: 0.34 });
  const eyes = addEyes(head, { y: 0.05, z: 0.3, gap: 0.125, r: 0.085 });
  const spin = [];

  if (role.id === 'stajyer') {
    // Propeller beanie and a visitor badge on a lanyard.
    put(head, solid(dome(0.37, Math.PI * 0.4), toon(c, RIM)), { y: 0.07, rx: -0.2 });
    put(head, solid(torus(0.356, 0.042), toon('#d3243a', RIM), { outline: 0.02 }), { y: 0.182, z: -0.023, rx: Math.PI / 2 - 0.2 });
    put(head, solid(cyl(0.022, 0.022, 0.14, 10), toon(INK), { outline: 0.012 }), { y: 0.42, z: -0.04 });
    const prop = put(head, new THREE.Group(), { y: 0.49, z: -0.04 });
    put(prop, solid(sphere(0.045), toon('#d3243a', RIM), { outline: 0.012 }), {});
    put(prop, solid(capsule(0.05, 0.2), toon('#d3243a', RIM), { outline: 0.014 }), { x: 0.16, rz: Math.PI / 2, sx: 0.35 });
    put(prop, solid(capsule(0.05, 0.2), toon('#1f4fae', RIM), { outline: 0.014 }), { x: -0.16, rz: Math.PI / 2, sx: 0.35 });
    spin.push({ obj: prop, speed: 9 });
    for (const x of [-0.27, 0.27]) put(head, solid(sphere(0.08), toon(w.hair, RIM), { outline: 0.02 }), { x, y: 0.16, z: 0.08 });
    const strap = toon('#d3243a');
    const by = top - 0.32;
    rod(B, [-0.12, at(top - 0.06), chestZ(top - 0.06) - 0.02], [-0.05, at(by + 0.1), chestZ(by + 0.1) + 0.01], 0.016, strap);
    rod(B, [0.12, at(top - 0.06), chestZ(top - 0.06) - 0.02], [0.05, at(by + 0.1), chestZ(by + 0.1) + 0.01], 0.016, strap);
    put(B, solid(box(0.18, 0.22, 0.03), toon(WHITE), { outline: 0.016 }), { y: at(by), z: chestZ(by) + 0.02, rx: -0.05 });
    put(B, new THREE.Mesh(box(0.08, 0.08, 0.01), flat('#2d7dd2')), { y: at(by + 0.03), z: chestZ(by) + 0.04, x: -0.03, rx: -0.05 });
    addSmile(head, { y: -0.13, z: 0.322 });
  } else if (role.id === 'muhasebe') {
    // Neat hair with a bun, a pencil stuck through it, round glasses, a shirt collar.
    const hair = toon(w.hair, RIM);
    put(head, solid(dome(0.37, Math.PI * 0.42), hair), { y: 0.0, z: -0.02, rx: -0.38 });
    put(head, solid(sphere(0.155), hair), { y: 0.38, z: -0.12 });
    const pencil = put(head, new THREE.Group(), { y: 0.4, z: -0.12, rz: 1.0, rx: 0.2 });
    put(pencil, solid(cyl(0.024, 0.024, 0.4, 10), toon('#f2b705', RIM), { outline: 0.012 }), {});
    put(pencil, solid(cyl(0.026, 0.026, 0.05, 10), toon('#f08aa8'), { outline: 0.012 }), { y: 0.22 });
    put(pencil, solid(cyl(0.0, 0.024, 0.07, 10), toon('#e7c67c'), { outline: 0.012 }), { y: -0.235 });
    const frame = flat(INK);
    for (const side of [-1, 1]) put(head, new THREE.Mesh(torus(0.095, 0.017), frame), { x: side * 0.125, y: 0.05, z: 0.345 });
    put(head, new THREE.Mesh(box(0.07, 0.018, 0.018), frame), { y: 0.07, z: 0.36 });
    for (const side of [-1, 1]) put(B, solid(box(0.15, 0.09, 0.04), toon(WHITE), { outline: 0.014 }), { x: side * 0.08, y: at(top - 0.08), z: chestZ(top - 0.08) + 0.01, rz: side * 0.55, rx: -0.4 });
    addSmile(head, { y: -0.14, z: 0.322, r: 0.07 });
  } else if (role.id === 'itci') {
    // Messy hair, big headphones with a microphone, hoodie.
    const hair = toon(w.hair, RIM);
    for (const [x, y, z, s] of [
      [-0.16, 0.26, 0.06, 0.13],
      [0.0, 0.31, 0.02, 0.14],
      [0.16, 0.26, 0.04, 0.13],
      [-0.06, 0.28, -0.15, 0.14],
      [0.12, 0.24, -0.16, 0.13],
      [-0.2, 0.17, -0.1, 0.12],
      [0.06, 0.24, 0.2, 0.1],
    ])
      put(head, solid(sphere(s), hair, { outline: 0.025 }), { x, y, z });
    put(head, solid(torus(0.4, 0.035, Math.PI), toon(INK)), { y: 0.02, z: -0.02 });
    for (const side of [-1, 1]) {
      put(head, solid(cyl(0.14, 0.14, 0.11), toon(c, RIM)), { x: side * 0.39, y: 0.0, rz: Math.PI / 2 });
      put(head, solid(cyl(0.09, 0.09, 0.02), toon(INK), { outline: 0 }), { x: side * 0.45, y: 0.0, rz: Math.PI / 2 });
    }
    rod(head, [-0.41, -0.06, 0.06], [-0.15, -0.17, 0.3], 0.017, toon(INK));
    put(head, solid(sphere(0.045), toon(INK), { outline: 0.012 }), { x: -0.14, y: -0.175, z: 0.31 });
    put(B, solid(torus(0.22, 0.08), toon(new THREE.Color(c).multiplyScalar(0.82), RIM)), { y: at(1.14), z: -0.08, rx: Math.PI / 2 + 0.3 });
    rod(B, [-0.07, at(1.1), 0.3], [-0.08, at(0.9), 0.35], 0.014, toon(WHITE));
    rod(B, [0.07, at(1.1), 0.3], [0.08, at(0.9), 0.35], 0.014, toon(WHITE));
    addSmile(head, { y: -0.14, z: 0.322, r: 0.075 });
  } else {
    // Satışçı: slick pompadour, white shirt and navy tie under a blazer, a big toothy grin.
    const hair = toon(w.hair, RIM);
    put(head, solid(dome(0.37, Math.PI * 0.4), hair), { y: 0.0, z: -0.02, rx: -0.32 });
    put(head, solid(sphere(0.22), hair), { y: 0.33, z: 0.13, rx: -0.35, sx: 1.45, sy: 0.6 });
    put(head, solid(sphere(0.12), hair), { x: 0.12, y: 0.36, z: 0.3, sx: 1.2, sy: 0.7 });
    put(B, solid(box(0.22, 0.26, 0.04), toon(WHITE), { outline: 0.014 }), { y: at(1.0), z: 0.31, rx: -0.3 });
    put(B, solid(box(0.08, 0.24, 0.04), toon('#1f2a44'), { outline: 0.012 }), { y: at(0.95), z: 0.34, rx: -0.2 });
    put(B, solid(sphere(0.05), toon('#1f2a44'), { outline: 0.012 }), { y: at(1.08), z: 0.33 });
    addGrin(head, { y: -0.1, z: 0.29, w: 0.13, h: 0.09 });
    addBrows(head, { y: 0.17, z: 0.315, gap: 0.13, angle: -0.2 });
  }
  if (role.id !== 'satisci') addBrows(head, { y: 0.17, z: 0.315, gap: 0.125, angle: 0.12, w: 0.09 });
  return finish(role, 'calisan', r, { eyes, spin, radius: 0.42 });
}

// ---------------- design B: office objects ----------------

function objectRig(role, shoulder) {
  return makeRig({
    hipY: 0.34,
    hipX: 0.17,
    legR: 0.055,
    legColor: INK,
    shoe: [0.12, 0.075, 0.17],
    shoeColor: WHITE,
    shoulder,
    armR: 0.05,
    armLen: 0.26,
    armColor: INK,
    handR: 0.1,
    handColor: WHITE,
  });
}

function mug(role) {
  const c = role.color;
  const r = objectRig(role, [0.43, 0.74, 0]);
  const B = r.body;
  const at = r.at;
  const cup = put(B, new THREE.Group(), { y: at(0.32) });
  const profile = [
    [0, 0],
    [0.36, 0],
    [0.41, 0.03],
    [0.43, 0.12],
    [0.45, 0.8],
    [0.45, 0.86],
    [0.42, 0.88],
    [0.4, 0.85],
    [0.4, 0.76],
    [0, 0.76],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  put(cup, solid(geo('mug', () => new THREE.LatheGeometry(profile, 40)), toon(c, RIM)), {});
  put(cup, new THREE.Mesh(cyl(0.395, 0.395, 0.02), toon('#6a4130')), { y: 0.775 });
  put(cup, solid(torus(0.21, 0.065, Math.PI * 1.2), toon(c, RIM)), { x: 0.42, y: 0.46, rz: -Math.PI * 0.6 });
  put(cup, solid(cyl(0.452, 0.452, 0.1, 40), toon(WHITE), { outline: 0.012 }), { y: 0.2 });
  const eyes = addEyes(cup, { y: 0.56, z: 0.405, gap: 0.14, r: 0.092 });
  addSmile(cup, { y: 0.4, z: 0.445, r: 0.08 });
  const steam = [0, 1, 2].map((i) => put(cup, solid(sphere(0.09), toon(WHITE), { outline: 0.014, shadow: false }), { x: -0.12 + i * 0.12, y: 1.0 + i * 0.12 }));
  return finish(role, 'esya', r, { eyes, steam, radius: 0.46 });
}

function calculator(role) {
  const c = role.color;
  const r = objectRig(role, [0.42, 0.78, 0]);
  const B = r.body;
  // A chunky desk calculator, leaning back like one on its stand, so its face shows from above.
  const D = 0.5;
  const f = D / 2;
  const slab = put(B, new THREE.Group(), { y: r.at(0.84), rx: -0.16 });
  put(slab, solid(box(0.8, 1.04, D), toon(c, RIM)), {});
  put(slab, solid(box(0.66, 0.32, 0.04), toon('#1f2a44'), { outline: 0.014 }), { y: 0.3, z: f });
  put(slab, new THREE.Mesh(box(0.58, 0.24, 0.03), flat('#bfe08f')), { y: 0.3, z: f + 0.02 });
  const eyes = put(slab, new THREE.Group(), { y: 0.33, z: f + 0.038 });
  for (const side of [-1, 1]) put(eyes, new THREE.Mesh(box(0.075, 0.11, 0.008), flat('#26361a')), { x: side * 0.13 });
  for (const [x, y, w] of [
    [0, 0.225, 0.14],
    [-0.085, 0.245, 0.03],
    [0.085, 0.245, 0.03],
  ])
    put(slab, new THREE.Mesh(box(w, 0.028, 0.008), flat('#26361a')), { x, y, z: f + 0.038 });
  const key = cyl(0.058, 0.058, 0.05, 18);
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 3; col++) {
      const red = row === 3 && col === 2;
      put(slab, solid(key, toon(red ? '#d3243a' : WHITE), { outline: 0.012 }), { x: (col - 1) * 0.22, y: 0.02 - row * 0.15, z: f + 0.01, rx: Math.PI / 2 });
    }
  return finish(role, 'esya', r, { eyes, radius: 0.44 });
}

function monitor(role) {
  const c = role.color;
  const r = objectRig(role, [0.5, 0.78, 0.05]);
  const B = r.body;
  const at = r.at;
  put(B, solid(cyl(0.2, 0.26, 0.12), toon('#5c6b7a', RIM)), { y: at(0.4) });
  const cas = put(B, new THREE.Group(), { y: at(0.88) });
  put(cas, solid(box(1.02, 0.8, 0.56), toon(c, RIM)), {});
  put(cas, solid(box(0.74, 0.58, 0.42), toon(new THREE.Color(c).multiplyScalar(0.8), RIM)), { z: -0.44 });
  put(cas, solid(box(0.86, 0.64, 0.04), toon('#2c3a5a'), { outline: 0.014 }), { z: 0.285 });
  put(cas, new THREE.Mesh(box(0.76, 0.54, 0.03), flat('#0f2a22')), { z: 0.3 });
  const glow = flat('#8dffc0');
  const eyes = put(cas, new THREE.Group(), { y: 0.07, z: 0.318 });
  for (const side of [-1, 1]) put(eyes, new THREE.Mesh(capsule(0.045, 0.08), glow), { x: side * 0.15, sz: 0.2 });
  put(cas, new THREE.Mesh(torus(0.1, 0.02, Math.PI * 0.8), glow), { y: -0.08, z: 0.318, rz: Math.PI * 1.1, sz: 0.3 });
  put(cas, new THREE.Mesh(sphere(0.025), flat('#ff5a5f')), { x: 0.4, y: -0.33, z: 0.29 });
  const cord = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.1, 0.0, -0.62),
    new THREE.Vector3(0.22, -0.25, -0.75),
    new THREE.Vector3(0.18, -0.6, -0.68),
    new THREE.Vector3(0.3, -0.86, -0.55),
  ]);
  put(cas, solid(geo('mon-cord', () => new THREE.TubeGeometry(cord, 40, 0.035, 8)), toon(INK), { outline: 0.012 }), {});
  return finish(role, 'esya', r, { eyes, glow: [glow], radius: 0.52 });
}

function phone(role) {
  const c = role.color;
  const r = objectRig(role, [0.5, 0.66, 0.05]);
  const B = r.body;
  const at = r.at;
  const shell = put(B, new THREE.Group(), { y: at(0.34) });
  const bodyGeo = geo('phone', () => {
    // Side profile, front (+z) lower than the back, extruded across the width.
    const s = new THREE.Shape();
    s.moveTo(-0.38, 0.04);
    s.lineTo(0.38, 0.04);
    s.lineTo(0.38, 0.6);
    s.lineTo(-0.38, 0.5);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3, curveSegments: 4 });
    g.rotateY(Math.PI / 2);
    g.translate(-0.45, 0, 0);
    return g;
  });
  put(shell, solid(bodyGeo, toon(c, RIM)), {});
  const eyes = addEyes(shell, { y: 0.36, z: 0.42, gap: 0.16, r: 0.095 });
  addGrin(shell, { y: 0.24, z: 0.42, w: 0.17, h: 0.12 });
  for (let i = 0; i < 6; i++)
    put(shell, solid(box(0.09, 0.03, 0.09), toon(WHITE), { outline: 0.01 }), { x: -0.3 + (i % 3) * 0.13, y: 0.6 + Math.floor(i / 3) * 0.02, z: 0.2 - Math.floor(i / 3) * 0.13, rx: -0.12 });
  for (const side of [-1, 1]) put(shell, solid(box(0.08, 0.14, 0.18), toon(INK), { outline: 0.012 }), { x: side * 0.3, y: 0.68, z: -0.12 });
  const handset = put(shell, new THREE.Group(), { y: 0.82, z: -0.12 });
  put(handset, solid(capsule(0.085, 0.56), toon(c, RIM)), { rz: Math.PI / 2 });
  for (const side of [-1, 1]) put(handset, solid(sphere(0.15), toon(c, RIM)), { x: side * 0.36, y: -0.03, sy: 0.75 });
  const pts = [];
  for (let i = 0; i <= 120; i++) {
    const t = i / 120;
    const a = t * Math.PI * 2 * 7;
    pts.push(new THREE.Vector3(-0.6 + Math.cos(a) * 0.05, 0.72 - t * 0.5, -0.12 + Math.sin(a) * 0.05));
  }
  pts.unshift(new THREE.Vector3(-0.5, 0.8, -0.12));
  pts.push(new THREE.Vector3(-0.52, 0.18, -0.08));
  const coil = new THREE.CatmullRomCurve3(pts);
  put(shell, solid(geo('coil', () => new THREE.TubeGeometry(coil, 240, 0.016, 6)), toon(c), { outline: 0.008 }), {});
  return finish(role, 'esya', r, { eyes, radius: 0.5 });
}

const OBJECTS = { stajyer: mug, muhasebe: calculator, itci: monitor, satisci: phone };

/**
 * Builds one character of a design for a role id. `as` builds another role's shape (roles
 * without a 3D character yet borrow a free one), `color` repaints it in the player's color.
 */
export function buildCharacter(design, roleId, { as = roleId, color = null } = {}) {
  const base = ROLES.find((r) => r.id === as);
  if (!base) throw new Error(`unknown role ${as}`);
  const role = color ? { ...base, color } : base;
  if (design === 'calisan') return worker(role);
  if (design === 'esya') return OBJECTS[base.id](role);
  throw new Error(`unknown design ${design}`);
}

