// Evrak Kapışması on the TV: draws an EvrakGame (public/logic/evrak-kapismasi.js) in 3D.
// The scene only reads the game state and its events; it never changes the rules.
// Setting: one office floor seen from the open-plan side. Desks in front, a glass wall across
// the middle with a sliding glass panel in its gate (the short, risky route) and open side
// corridors (the long, safe route), and the executive archive behind it with three delivery
// spots (ARŞİV A, B, C). One secret contract case is in play at a time.
// Browser only: several surfaces are painted on canvases (the Node test fakes them).
import * as THREE from '../vendor/three/three.module.js';
import { toon, flat, solid, INK, setOutlineViewport } from './toon.js';
import { QUALITY } from './quality.js';
import { buildCharacter } from './characters.js';
import { Puppet } from './anim.js';
import { playerMarker } from './marker.js';
import { ZONE_NAMES } from '../logic/evrak-kapismasi.js';

const PITCH = THREE.MathUtils.degToRad(45); // a 3/4 view: faces and the floor both read; not top-down
const FOV = 32;
const GLASS_H = 1.15; // low glass wall: it splits the floor but never hides a player
const SIDE_H = 0.9;
const BACK_H = 2.2;
const SIGN_Y = 1.82;
const HOLD_Y = 0.28; // the carried case rides this far above the carrier's head

const COLORS = {
  idle: '#9fb0c8',
  next: '#ffb341',
  active: '#3fd17f',
  case: '#7a4a26',
  critical: '#ffc61a',
};

const angleTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

function painted(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const FONT = 'Bahnschrift, "Arial Narrow", sans-serif';
const HEAVY = 'Bahnschrift, "Arial Black", sans-serif';

// ---------------- textures ----------------

function carpetTexture() {
  const t = painted(256, 256, (g) => {
    const tones = ['#8a99ae', '#808fa5'];
    for (let ty = 0; ty < 4; ty++)
      for (let tx = 0; tx < 4; tx++) {
        const x0 = tx * 64;
        const y0 = ty * 64;
        g.fillStyle = tones[(tx + ty) % 2];
        g.fillRect(x0, y0, 64, 64);
        g.strokeStyle = 'rgba(40, 52, 78, 0.12)';
        g.lineWidth = 2;
        for (let i = 4; i < 64; i += 6) {
          g.beginPath();
          if ((tx + ty) % 2) {
            g.moveTo(x0 + i, y0);
            g.lineTo(x0 + i, y0 + 64);
          } else {
            g.moveTo(x0, y0 + i);
            g.lineTo(x0 + 64, y0 + i);
          }
          g.stroke();
        }
        g.strokeStyle = 'rgba(30, 40, 62, 0.25)';
        g.strokeRect(x0 + 0.5, y0 + 0.5, 63, 63);
      }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function parquetTexture() {
  const t = painted(256, 256, (g, w, h) => {
    const tones = ['#9c6a3f', '#a8754a', '#91603a', '#a06d43'];
    for (let row = 0; row < 8; row++) {
      const y = row * 32;
      const shift = (row % 2) * 48;
      for (let x = -shift; x < w; x += 96) {
        g.fillStyle = tones[(row + Math.floor((x + shift) / 96)) % tones.length];
        g.fillRect(x, y, 96, 32);
        g.strokeStyle = 'rgba(40, 22, 10, 0.35)';
        g.lineWidth = 2;
        g.strokeRect(x + 1, y + 1, 94, 30);
      }
    }
    g.fillStyle = 'rgba(255, 255, 255, 0.05)';
    for (let i = 0; i < 30; i++) g.fillRect((i * 83) % w, (i * 37) % h, 30, 2);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function hazardTexture() {
  const t = painted(128, 32, (g, w, h) => {
    g.fillStyle = '#ffc61a';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = INK;
    g.lineWidth = 9;
    for (let d = -h; d < w + h; d += 22) {
      g.beginPath();
      g.moveTo(d, h);
      g.lineTo(d + h, 0);
      g.stroke();
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** A floor decal: a rounded label with an arrow pointing up the picture (toward the archive). */
function routeTexture(lines, fill, text) {
  return painted(256, 256, (g, w, h) => {
    g.fillStyle = fill;
    g.strokeStyle = INK;
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(w / 2, 14);
    g.lineTo(w / 2 + 58, 88);
    g.lineTo(w / 2 + 24, 88);
    g.lineTo(w / 2 + 24, 128);
    g.lineTo(w / 2 - 24, 128);
    g.lineTo(w / 2 - 24, 88);
    g.lineTo(w / 2 - 58, 88);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.roundRect(12, 140, w - 24, 102, 18);
    g.fill();
    g.stroke();
    g.fillStyle = text;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `900 44px ${HEAVY}`;
    g.fillText(lines[0], w / 2, 172);
    g.font = `700 34px ${FONT}`;
    g.fillText(lines[1], w / 2, 216);
  });
}

/** A delivery spot on the floor: a dashed ring and its name. Tinted by the material color. */
function zoneTexture(name) {
  return painted(256, 256, (g, w, h) => {
    const c = w / 2;
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.beginPath();
    g.arc(c, c, c - 10, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 14;
    g.setLineDash([26, 16]);
    g.beginPath();
    g.arc(c, c, c - 14, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    g.font = `900 46px ${HEAVY}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 10;
    g.strokeStyle = INK;
    g.strokeText(name, c, c + 70);
    g.fillStyle = '#ffffff';
    g.fillText(name, c, c + 70);
  });
}

function signTexture(name) {
  return painted(256, 96, (g, w, h) => {
    g.fillStyle = '#f6f7f9';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = INK;
    g.lineWidth = 10;
    g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = INK;
    g.font = `900 52px ${HEAVY}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(name, w / 2, h / 2 + 4);
  });
}

/** Floating tag (sprite): a dark tape with white text, like the TV's call-outs. */
function tagTexture(text, fill = '#18181d', color = '#f6f6f1') {
  return painted(512, 128, (g, w, h) => {
    g.font = `900 64px ${HEAVY}`;
    const tw = Math.min(w - 16, g.measureText(text).width + 56);
    const x0 = (w - tw) / 2;
    g.fillStyle = fill;
    g.strokeStyle = INK;
    g.lineWidth = 8;
    g.beginPath();
    g.roundRect(x0, 16, tw, h - 32, 14);
    g.fill();
    g.stroke();
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4);
  });
}

function arrowTexture() {
  return painted(128, 128, (g, w) => {
    g.fillStyle = '#ffffff';
    g.strokeStyle = INK;
    g.lineWidth = 10;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(w / 2, 118);
    g.lineTo(w - 14, 58);
    g.lineTo(w / 2 + 22, 58);
    g.lineTo(w / 2 + 22, 10);
    g.lineTo(w / 2 - 22, 10);
    g.lineTo(w / 2 - 22, 58);
    g.lineTo(14, 58);
    g.closePath();
    g.fill();
    g.stroke();
  });
}

/** The OMUZ HAMLESİ telegraph on the floor: a wedge pointing the way the move will go. */
function aimTexture() {
  return painted(128, 256, (g, w, h) => {
    g.fillStyle = '#ffffff';
    g.strokeStyle = INK;
    g.lineWidth = 9;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(w / 2, 8);
    g.lineTo(w - 10, 96);
    g.lineTo(w / 2 + 26, 96);
    g.lineTo(w / 2 + 18, h - 10);
    g.lineTo(w / 2 - 18, h - 10);
    g.lineTo(w / 2 - 26, 96);
    g.lineTo(10, 96);
    g.closePath();
    g.fill();
    g.stroke();
  });
}

function burstTexture(text, fill) {
  return painted(256, 256, (g, w) => {
    const c = w / 2;
    g.beginPath();
    for (let i = 0; i < 24; i++) {
      const r = i % 2 ? 78 : 122;
      const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
      g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r * 0.86);
    }
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.lineJoin = 'round';
    g.lineWidth = 10;
    g.strokeStyle = INK;
    g.stroke();
    g.font = `900 ${text.length > 4 ? 52 : 72}px ${HEAVY}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 12;
    g.strokeText(text, c, c + 4);
    g.fillStyle = '#ffffff';
    g.fillText(text, c, c + 4);
  });
}

function starTexture() {
  return painted(64, 64, (g) => {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 12 : 28;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
    }
    g.closePath();
    g.fillStyle = '#ffd23f';
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = INK;
    g.stroke();
  });
}

function sealTexture(critical) {
  return painted(128, 64, (g, w, h) => {
    g.fillStyle = critical ? '#d3243a' : '#f6f7f9';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = INK;
    g.lineWidth = 6;
    g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = critical ? '#ffffff' : INK;
    g.font = `900 34px ${HEAVY}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(critical ? '+5' : 'GİZLİ', w / 2, h / 2 + 2);
  });
}

// ---------------- the floor ----------------

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

function place(parent, mesh, x, y, z, ry = 0) {
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  parent.add(mesh);
  return mesh;
}

function decal(parent, texture, w, h, x, z, { y = 0.012, ry = 0, opacity = 1, color = '#ffffff' } = {}) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: texture, color, transparent: true, opacity, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = ry;
  m.position.set(x, y, z);
  m.renderOrder = 1;
  parent.add(m);
  return m;
}

function desk(parent, b) {
  const g = new THREE.Group();
  g.position.set(b.x, 0, b.z);
  parent.add(g);
  const w = b.hx * 2;
  const d = b.hz * 2;
  place(g, solid(box(w, 0.08, d), toon('#c48a55'), { outline: 0.022 }), 0, 0.74, 0);
  for (const s of [-1, 1]) place(g, solid(box(0.08, 0.7, d - 0.1), toon('#9c6a3f'), { outline: 0.02 }), s * (w / 2 - 0.08), 0.35, 0);
  place(g, solid(box(w - 0.2, 0.36, 0.04), toon('#9c6a3f'), { outline: 0.02 }), 0, 0.5, -d / 2 + 0.06);
  // Monitor faces the open office side (the camera), so the desk reads as a workplace.
  place(g, solid(box(0.7, 0.44, 0.05), toon(INK), { outline: 0.02 }), -0.25, 1.08, -0.15);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.36), flat('#7cc8f0'));
  place(g, screen, -0.25, 1.08, -0.122);
  place(g, solid(new THREE.CylinderGeometry(0.035, 0.035, 0.24, 10), toon('#5c6b7a'), { outline: 0.012 }), -0.25, 0.86, -0.18);
  for (let i = 0; i < 3; i++) place(g, solid(box(0.3, 0.015, 0.38), toon('#f6f7f9'), { outline: 0.008 }), 0.42, 0.79 + i * 0.017, 0.05, (i - 1) * 0.15);
  place(g, solid(new THREE.CylinderGeometry(0.06, 0.055, 0.13, 14), toon('#d3243a'), { outline: 0.012 }), 0.15, 0.845, 0.2);
  return g;
}

function cabinet(parent, x, z, color) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  parent.add(g);
  place(g, solid(box(0.86, 1.6, 0.6), toon(color), { outline: 0.022 }), 0, 0.8, 0);
  for (const y of [0.3, 0.8, 1.3]) {
    place(g, solid(box(0.74, 0.38, 0.03), toon('#a5b1c3'), { outline: 0.012 }), 0, y, 0.31);
    place(g, new THREE.Mesh(box(0.22, 0.05, 0.05), flat(INK)), 0, y + 0.09, 0.34);
  }
  return g;
}

function plant(parent, x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  parent.add(g);
  place(g, solid(new THREE.CylinderGeometry(0.32, 0.24, 0.58, 20), toon('#f6f7f9'), { outline: 0.02 }), 0, 0.29, 0);
  const leaf = new THREE.SphereGeometry(0.3, 14, 10);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const m = solid(leaf, toon(i % 2 ? '#1e9e6a' : '#167a52'), { outline: 0.016 });
    m.scale.set(0.42, 1, 0.16);
    m.position.set(Math.cos(a) * 0.28, 0.9 + (i % 3) * 0.22, Math.sin(a) * 0.28);
    m.rotation.set(0, -a + Math.PI / 2, 0);
    m.rotateX(0.55);
    g.add(m);
  }
  return g;
}

function buildFloor(game) {
  const A = game.arena;
  const group = new THREE.Group();
  const W = A.hw * 2;
  const D = A.hd * 2;
  const front = A.hd - A.wallZ; // open office depth
  const back = A.wallZ + A.hd; // archive depth
  const side = toon('#2c3a5a');

  // Open office: carpet. Archive: parquet. A thick slab under both, its edge in navy.
  const carpet = carpetTexture();
  carpet.repeat.set(W / 4, front / 4);
  const office = new THREE.Mesh(box(W, 0.3, front), [side, side, toon('#ffffff', { map: carpet }), side, side, side]);
  office.position.set(0, -0.15, (A.wallZ + A.hd) / 2);
  office.receiveShadow = true;
  group.add(office);
  const wood = parquetTexture();
  wood.repeat.set(W / 3, back / 3);
  const archive = new THREE.Mesh(box(W, 0.3, back), [side, side, toon('#ffffff', { map: wood }), side, side, side]);
  archive.position.set(0, -0.15, (A.wallZ - A.hd) / 2);
  archive.receiveShadow = true;
  group.add(archive);

  // Walls: a tall back wall (the archive), low side walls, nothing in front (the camera).
  const wallMat = toon('#e4e9f0');
  place(group, solid(box(W + 0.6, BACK_H, 0.3), wallMat, { outline: 0.03 }), 0, BACK_H / 2, -A.hd - 0.15);
  for (const s of [-1, 1]) place(group, solid(box(0.3, SIDE_H, D + 0.3), wallMat, { outline: 0.03 }), s * (A.hw + 0.15), SIDE_H / 2, 0.15);
  place(group, solid(box(W, 0.12, 0.06), toon('#2c3a5a'), { outline: 0 }), 0, 0.06, -A.hd + 0.03);
  // A kerb along the front edge, so the floor ends somewhere.
  place(group, solid(box(W + 0.6, 0.18, 0.2), toon('#596176'), { outline: 0.02 }), 0, 0.09, A.hd + 0.1);

  // The glass wall with its frame, and the sliding panel in the gate (drawn in update()).
  const glassMat = new THREE.MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.3, depthWrite: false });
  const frameMat = toon('#c3ccd6');
  for (const b of A.boxes.filter((x) => x.kind === 'glass')) {
    const pane = new THREE.Mesh(box(b.hx * 2, GLASS_H, 0.06), glassMat);
    pane.position.set(b.x, GLASS_H / 2, b.z);
    pane.renderOrder = 2;
    group.add(pane);
    place(group, solid(box(b.hx * 2, 0.08, b.hz * 2), frameMat, { outline: 0.018 }), b.x, GLASS_H, b.z);
    place(group, solid(box(b.hx * 2, 0.1, b.hz * 2), frameMat, { outline: 0.018 }), b.x, 0.05, b.z);
    const posts = Math.max(1, Math.round((b.hx * 2) / 1.4));
    for (let i = 0; i <= posts; i++) {
      const x = b.x - b.hx + (i / posts) * b.hx * 2;
      place(group, solid(box(0.07, GLASS_H, b.hz * 2), frameMat, { outline: 0.016 }), x, GLASS_H / 2, b.z);
    }
  }
  // The panel's track across the gate, in hazard stripes: the short route has a moving part.
  const stripes = hazardTexture();
  stripes.repeat.set((A.gapHalf * 2) / 0.6, 1);
  decal(group, stripes, A.gapHalf * 2, 0.24, 0, A.wallZ, { y: 0.013 });

  const panel = new THREE.Group();
  const panelW = A.panelHalf * 2;
  const pane = new THREE.Mesh(box(panelW, GLASS_H, 0.06), glassMat);
  pane.position.y = GLASS_H / 2;
  pane.renderOrder = 2;
  panel.add(pane);
  const hz = hazardTexture();
  hz.repeat.set(panelW / 0.5, 1);
  const edge = toon('#ffffff', { map: hz });
  place(panel, solid(box(panelW, 0.12, A.wallT * 2 + 0.02), edge, { outline: 0.02 }), 0, GLASS_H, 0);
  for (const s of [-1, 1]) place(panel, solid(box(0.09, GLASS_H, A.wallT * 2 + 0.02), toon('#ffc61a'), { outline: 0.018 }), s * (A.panelHalf - 0.045), GLASS_H / 2, 0);
  panel.position.z = A.wallZ;
  group.add(panel);

  // Route signs on the floor, read from the camera: short and risky through the middle, long
  // and safe along the side corridors.
  const risky = routeTexture(['KISA', 'RİSKLİ'], '#ffc61a', INK);
  const safe = routeTexture(['UZUN', 'GÜVENLİ'], '#3fd17f', INK);
  decal(group, risky, 1.5, 1.5, 0, A.wallZ + 1.25);
  for (const x of A.corridors) decal(group, safe, Math.min(1.5, A.corridor - 0.2), Math.min(1.5, A.corridor - 0.2), x, A.wallZ + 1.1);

  // Desks (they are part of the rules' walls) and a few props outside the walkable floor.
  for (const b of A.boxes.filter((x) => x.kind === 'desk')) desk(group, b);
  plant(group, -A.hw - 0.75, A.hd - 0.6);
  plant(group, A.hw + 0.75, A.hd - 0.6);
  plant(group, -A.hw - 0.75, -A.hd + 0.4);

  // The archive: a filing cabinet pair and a sign behind each delivery spot.
  const zones = A.zones.map((z) => {
    for (const dx of [-0.48, 0.48]) cabinet(group, z.x + dx, -A.hd + 0.32, dx < 0 ? '#8e9bb0' : '#7f8ca3');
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.52), new THREE.MeshBasicMaterial({ map: signTexture(z.name) }));
    sign.position.set(z.x, SIGN_Y, -A.hd + 0.005);
    group.add(sign);
    const mat = new THREE.MeshBasicMaterial({ map: zoneTexture(z.name), color: COLORS.idle, transparent: true, depthWrite: false });
    const r = game.rules.zoneRadius;
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), mat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(z.x, 0.015, z.z);
    disc.renderOrder = 1;
    group.add(disc);
    // The active spot: a soft column of light and a fill ring that counts the 1 s delivery.
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, 2.2, 40, 1, true),
      new THREE.MeshBasicMaterial({ color: COLORS.active, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })
    );
    beam.position.set(z.x, 1.1, z.z);
    beam.visible = false;
    beam.renderOrder = 3;
    group.add(beam);
    const fill = new THREE.Mesh(new THREE.RingGeometry(r - 0.16, r + 0.04, 64, 1, 0, 0.001), flat('#ffffff'));
    fill.rotation.x = -Math.PI / 2;
    fill.position.set(z.x, 0.02, z.z);
    fill.visible = false;
    fill.renderOrder = 2;
    group.add(fill);
    return { z, disc, mat, beam, fill, fillAt: -1, sign };
  });

  return { group, panel, zones, textures: [carpet, wood, stripes, hz, risky, safe] };
}

// ---------------- the case ----------------

function buildCase(critical) {
  const g = new THREE.Group();
  const color = critical ? COLORS.critical : COLORS.case;
  const body = place(g, solid(box(0.62, 0.42, 0.18), toon(color), { outline: 0.025 }), 0, 0.21, 0);
  body.name = 'case-body';
  place(g, solid(new THREE.TorusGeometry(0.11, 0.028, 8, 20, Math.PI), toon(INK), { outline: 0.01 }), 0, 0.42, 0);
  for (const s of [-1, 1]) place(g, solid(box(0.08, 0.06, 0.2), toon(critical ? '#d3243a' : '#ffc61a'), { outline: 0.01 }), s * 0.18, 0.36, 0);
  // The seal: "GİZLİ" on the normal case, "+5" on the critical one, on both faces.
  const seal = new THREE.MeshBasicMaterial({ map: sealTexture(critical) });
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.17), seal);
    m.position.set(0, 0.2, s * 0.092);
    m.rotation.y = s > 0 ? 0 : Math.PI;
    g.add(m);
  }
  return g;
}

// ---------------- characters ----------------

class Actor {
  constructor(body, player, index) {
    this.body = body;
    this.player = player;
    this.ch = buildCharacter('esya', player.shape || player.role || 'stajyer', { color: player.color || null });
    this.puppet = new Puppet(this.ch, index);
    this.heading = body.facing;
    this.marker = playerMarker({ number: player.number, color: this.ch.role.color, radius: body.r });
    this.stars = new THREE.Group();
    const starMat = new THREE.SpriteMaterial({ map: Actor.starTex || (Actor.starTex = starTexture()), depthWrite: false });
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(starMat);
      s.scale.setScalar(0.28);
      this.stars.add(s);
    }
    this.stars.visible = false;
    // The OMUZ HAMLESİ telegraph: a wedge on the floor in the player's color.
    this.aim = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 1.1),
      new THREE.MeshBasicMaterial({ map: Actor.aimTex || (Actor.aimTex = aimTexture()), color: this.ch.role.color, transparent: true, depthWrite: false })
    );
    this.aim.rotation.order = 'YXZ';
    this.aim.visible = false;
    this.aim.renderOrder = 2;
  }

  addTo(scene) {
    scene.add(this.ch.root, this.marker, this.stars, this.aim);
  }

  update(dt, t, alpha, game) {
    const b = this.body;
    const x = b.px + (b.x - b.px) * alpha;
    const z = b.pz + (b.z - b.pz) * alpha;
    const root = this.ch.root;
    root.position.set(x, 0, z);
    this.heading = angleTo(this.heading, b.facing, 1 - Math.exp(-dt * 18));
    root.rotation.y = this.heading;
    const speed = Math.hypot(b.vx, b.vz);
    this.puppet.setWalking(speed > 0.5 && b.stunT <= 0 && b.dashT <= 0 && b.windT <= 0);
    this.puppet.setSquash(b.squash.y);
    this.puppet.dizzy += ((b.stunT > 0 ? 1 : 0) - this.puppet.dizzy) * Math.min(1, dt * 12);
    const carrying = game.case.state === 'held' && game.case.holder === b.id;
    this.marker.position.set(x, 0, z);
    this.stars.visible = b.stunT > 0;
    if (this.stars.visible) {
      const top = this.ch.height * b.squash.y + (carrying ? 0.75 : 0.2);
      this.stars.children.forEach((s, i) => {
        const a = t * 7 + (i / 3) * Math.PI * 2;
        s.position.set(x + Math.cos(a) * 0.42, top + Math.sin(a * 2) * 0.05, z + Math.sin(a) * 0.42);
      });
    }
    const aiming = b.windT > 0 || b.dashT > 0;
    this.aim.visible = aiming;
    if (aiming) {
      const ang = Math.atan2(b.dashX, b.dashZ);
      this.aim.position.set(x + b.dashX * (b.r + 0.55), 0.02, z + b.dashZ * (b.r + 0.55));
      this.aim.rotation.set(-Math.PI / 2, ang + Math.PI, 0);
      const k = b.windT > 0 ? 1 - b.windT / game.rules.windup : 1;
      this.aim.material.opacity = 0.45 + 0.5 * k;
      this.aim.scale.set(1, 0.6 + 0.4 * k, 1);
    }
    this.puppet.update(dt, t);
    // Carrying: both arms straight up under the case (the shove's own arm pose wins).
    if (carrying && this.puppet.pushT < 0) {
      for (const arm of this.ch.rig.arms) {
        arm.rotation.x = -2.7;
        arm.rotation.z = arm.userData.side * 0.22;
      }
    }
  }
}

// ---------------- effects ----------------

class Effects {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    const sprite = (text, fill) => new THREE.SpriteMaterial({ map: burstTexture(text, fill), depthWrite: false, depthTest: false });
    this.bursts = {
      pat: sprite('PAT!', '#ffb000'),
      cat: sprite('ÇAT!', '#f6f7f9'),
      hop: sprite('HOP!', '#7cc8f0'),
      kapti: sprite('KAPTI!', '#e4572e'),
      plus1: sprite('+1', '#3fd17f'),
      plus5: sprite('+5', '#ffc61a'),
    };
    this.dustGeo = new THREE.SphereGeometry(0.12, 10, 8);
    this.dustMat = new THREE.MeshBasicMaterial({ color: '#eef1f6', transparent: true, opacity: 0.85, depthWrite: false });
  }

  burst(x, z, kind = 'pat', y = 1.15) {
    const s = new THREE.Sprite(this.bursts[kind]);
    s.position.set(x, y, z);
    s.renderOrder = 10;
    this.scene.add(s);
    const big = kind === 'plus5' || kind === 'kapti';
    this.items.push({ obj: s, t: 0, life: big ? 0.9 : 0.45, kind: 'burst', size: big ? 1.5 : kind === 'pat' ? 1.0 : 1.2, rise: kind.startsWith('plus') ? 1.2 : 0 });
  }

  dust(x, z, dirX, dirZ, n = 4) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.dustGeo, this.dustMat.clone());
      const a = (i / n) * Math.PI * 2;
      m.position.set(x - dirX * 0.35 + Math.cos(a) * 0.12, 0.1, z - dirZ * 0.35 + Math.sin(a) * 0.12);
      this.scene.add(m);
      this.items.push({ obj: m, t: 0, life: 0.45 + i * 0.04, kind: 'dust', vx: -dirX * 0.8 + Math.cos(a) * 0.6, vz: -dirZ * 0.8 + Math.sin(a) * 0.6 });
    }
  }

  update(dt) {
    this.items = this.items.filter((it) => {
      it.t += dt;
      const k = it.t / it.life;
      if (k >= 1) {
        this.scene.remove(it.obj);
        if (it.kind !== 'burst') it.obj.material.dispose();
        return false;
      }
      if (it.kind === 'burst') {
        const pop = k < 0.18 ? k / 0.18 : 1 + (k - 0.18) * 0.15;
        it.obj.scale.setScalar(it.size * pop);
        it.obj.position.y += it.rise * dt;
        it.obj.material.opacity = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      } else {
        it.obj.position.x += it.vx * dt;
        it.obj.position.z += it.vz * dt;
        it.obj.position.y += dt * 0.5;
        it.obj.scale.setScalar(0.6 + k * 1.6);
        it.obj.material.opacity = 0.85 * (1 - k);
      }
      return true;
    });
  }
}

// ---------------- the whole scene ----------------

export class EvrakScene {
  /**
   * @param {{ game: import('../logic/evrak-kapismasi.js').EvrakGame, players: Array<{ id: any, number: number, shape?: string, color?: string }>, quality?: 'yuksek'|'dusuk' }} opts
   */
  constructor({ game, players, quality = 'yuksek' }) {
    this.game = game;
    this.scene = new THREE.Scene();
    const bg = new THREE.Color('#141a2b');
    this.scene.background = bg;
    this.scene.fog = new THREE.Fog(bg, 24, 46);
    this.camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 120);

    this.floor = buildFloor(game);
    this.scene.add(this.floor.group);
    this.lights();
    this.setQuality(quality);

    this.cases = { normal: buildCase(false), critical: buildCase(true) };
    for (const c of Object.values(this.cases)) {
      c.visible = false;
      this.scene.add(c);
    }
    // The case's floor beacon (a ring) and the critical case's floating tag.
    this.beacon = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false }));
    this.beacon.rotation.x = -Math.PI / 2;
    this.beacon.renderOrder = 2;
    this.beacon.visible = false;
    this.scene.add(this.beacon);
    this.tags = {
      secret: new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTexture('GİZLİ SÖZLEŞME'), depthWrite: false, depthTest: false })),
      critical: new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTexture('KRİTİK +5', '#ffc61a', INK), depthWrite: false, depthTest: false })),
      next: new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTexture('SONRAKİ', '#ffb341', INK), depthWrite: false, depthTest: false })),
      active: new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTexture('TESLİM ET', '#3fd17f', INK), depthWrite: false, depthTest: false })),
    };
    for (const s of Object.values(this.tags)) {
      s.scale.set(1.9, 0.475, 1);
      s.renderOrder = 9;
      s.visible = false;
      this.scene.add(s);
    }
    this.arrow = new THREE.Sprite(new THREE.SpriteMaterial({ map: arrowTexture(), color: COLORS.active, depthWrite: false, depthTest: false }));
    this.arrow.scale.setScalar(0.7);
    this.arrow.renderOrder = 9;
    this.scene.add(this.arrow);

    this.actors = game.bodies.map((b, i) => {
      const p = players.find((q) => q.id === b.id) || { id: b.id, number: i + 1, shape: 'stajyer' };
      const a = new Actor(b, p, i);
      a.addTo(this.scene);
      return a;
    });
    this.effects = new Effects(this.scene);

    this.time = 0;
    this.caseKind = null;
    this.casePop = 1; // grows 0 -> 1 when a case appears
    this.caseFly = 0; // a knocked-loose case arcs up while it lands
    this.caseSpin = 0;
    this.camTarget = new THREE.Vector3(0, 0.3, 0.3);
    this.camDist = 30; // the countdown starts wide and settles in
    this.placeCamera(0);
  }

  lights() {
    this.scene.add(new THREE.HemisphereLight('#eaf2ff', '#8c7a6b', 1.3));
    const key = new THREE.DirectionalLight('#fff2dc', 2.1);
    key.position.set(-7, 13, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const c = key.shadow.camera;
    const A = this.game.arena;
    c.left = -A.hw - 2;
    c.right = A.hw + 2;
    c.top = A.hd + 3;
    c.bottom = -A.hd - 3;
    c.near = 1;
    c.far = 45;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.025;
    this.scene.add(key, key.target);
    this.key = key;
    const fill = new THREE.DirectionalLight('#cfe0ff', 0.45);
    fill.position.set(10, 5, 9);
    this.scene.add(fill);
  }

  /** 'yuksek' or 'dusuk' (see quality.js): on "düşük" the sun casts no shadows. */
  setQuality(q) {
    const preset = QUALITY[q] || QUALITY.yuksek;
    this.quality = QUALITY[q] ? q : 'yuksek';
    if (this.key.castShadow === preset.shadows) return;
    this.key.castShadow = preset.shadows;
    if (!preset.shadows && this.key.shadow.map) {
      this.key.shadow.map.dispose();
      this.key.shadow.map = null;
    }
    this.scene.traverse((o) => {
      for (const m of [].concat(o.material || [])) m.needsUpdate = true;
    });
  }

  resize(width, height, pixelRatio = 1) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    setOutlineViewport(width, height, pixelRatio);
  }

  actor(id) {
    return this.actors.find((a) => a.body.id === id);
  }

  /** One-shot effects from the game's events (drainEvents). */
  handle(events) {
    for (const e of events) {
      const a = e.id !== undefined ? this.actor(e.id) : null;
      if (e.type === 'shove' && a) {
        a.puppet.push();
        this.effects.dust(a.body.x, a.body.z, a.body.dashX, a.body.dashZ);
      } else if (e.type === 'hit' && !e.immune) {
        this.effects.burst(e.x, e.z, 'pat');
      } else if (e.type === 'clash') {
        this.effects.burst(e.x, e.z, 'cat');
      } else if (e.type === 'stagger' && a) {
        this.effects.burst(a.body.x, a.body.z, 'hop', 1.4);
      } else if (e.type === 'drop' && a) {
        this.effects.burst(a.body.x, a.body.z, 'kapti', 1.9);
        this.caseFly = 1;
      } else if (e.type === 'pick' && a) {
        a.puppet.jump();
      } else if (e.type === 'spawn') {
        this.casePop = 0;
      } else if (e.type === 'deliver') {
        const z = this.game.arena.zones[e.zone];
        if (z) this.effects.burst(z.x, z.z, e.critical ? 'plus5' : 'plus1', 1.6);
        if (a) a.puppet.jump();
      }
    }
  }

  update(dt) {
    this.time += dt;
    const t = this.time;
    const g = this.game;
    const alpha = g.alpha;

    // The sliding panel follows the rules' box.
    this.floor.panel.position.x = g.panel.x;

    // Delivery spots: active (green, light column, fill ring), next (orange, blinking), idle.
    const blink = Math.floor(t / 0.25) % 2 === 0;
    const c = g.case;
    for (const zv of this.floor.zones) {
      const i = zv.z.i;
      const active = g.phase !== 'ready' && i === g.zone;
      const next = i === g.nextZone;
      zv.mat.color.set(active ? COLORS.active : next && blink ? COLORS.next : COLORS.idle);
      zv.mat.opacity = active || next ? 1 : 0.7;
      zv.beam.visible = active && g.phase === 'fight';
      if (zv.beam.visible) zv.beam.material.opacity = 0.12 + 0.06 * Math.sin(t * 4);
      const hold = active && c.state === 'held' && c.hold > 0 ? Math.min(1, c.hold / g.rules.holdTime) : 0;
      zv.fill.visible = hold > 0;
      if (hold > 0 && Math.abs(hold - zv.fillAt) > 0.015) {
        zv.fillAt = hold;
        const r = g.rules.zoneRadius;
        zv.fill.geometry.dispose();
        zv.fill.geometry = new THREE.RingGeometry(r - 0.16, r + 0.04, 64, 1, Math.PI / 2, hold * Math.PI * 2);
      } else if (hold === 0) zv.fillAt = -1;
    }
    const az = g.phase === 'fight' && g.zone >= 0 ? g.arena.zones[g.zone] : null;
    this.arrow.visible = !!az;
    this.tags.active.visible = !!az;
    if (az) {
      this.arrow.position.set(az.x, 2.7 + Math.abs(Math.sin(t * 3)) * 0.25, az.z);
      this.tags.active.position.set(az.x, 3.35, az.z);
    }
    const nz = g.nextZone >= 0 ? g.arena.zones[g.nextZone] : null;
    this.tags.next.visible = !!nz;
    if (nz) this.tags.next.position.set(nz.x, 2.5, nz.z);

    // The case.
    const kind = c.state === 'none' ? null : c.critical ? 'critical' : 'normal';
    if (kind !== this.caseKind) {
      this.caseKind = kind;
      this.cases.normal.visible = kind === 'normal';
      this.cases.critical.visible = kind === 'critical';
    }
    this.casePop = Math.min(1, this.casePop + dt * 4);
    this.beacon.visible = false;
    this.tags.secret.visible = false;
    this.tags.critical.visible = false;
    if (kind) {
      const m = this.cases[kind];
      const pop = this.casePop < 1 ? 0.2 + 0.8 * Math.sin((this.casePop * Math.PI) / 2) * (1 + 0.25 * Math.sin(this.casePop * Math.PI)) : 1;
      m.scale.setScalar(pop * (kind === 'critical' ? 1.15 : 1));
      let tagY;
      if (c.state === 'held') {
        const a = this.actor(c.holder);
        const b = a.body;
        const x = b.px + (b.x - b.px) * alpha;
        const z = b.pz + (b.z - b.pz) * alpha;
        const y = a.ch.height * b.squash.y + HOLD_Y + Math.sin(t * 9) * 0.03;
        m.position.set(x, y, z);
        m.rotation.set(0, a.heading, 0);
        tagY = y + 0.95;
        this.caseFly = 0;
      } else {
        // On the floor: lying flat, slowly turning, with a beacon ring so it reads from afar.
        this.caseSpin += dt * 1.2;
        this.caseFly = Math.max(0, this.caseFly - dt / Math.max(0.05, g.rules.landTime));
        const fly = Math.sin(this.caseFly * Math.PI) * 0.6;
        m.position.set(c.x, 0.1 + fly, c.z);
        m.rotation.set(-Math.PI / 2 + this.caseFly * 3, this.caseSpin, 0);
        this.beacon.visible = true;
        this.beacon.position.set(c.x, 0.018, c.z);
        this.beacon.material.color.set(kind === 'critical' ? COLORS.critical : '#ffffff');
        this.beacon.material.opacity = 0.55 + 0.35 * Math.sin(t * 6);
        this.beacon.scale.setScalar(1 + 0.12 * Math.sin(t * 6));
        tagY = 1.2;
      }
      const tag = kind === 'critical' ? this.tags.critical : this.tags.secret;
      tag.visible = true;
      tag.position.set(m.position.x, tagY, m.position.z);
    }

    // Victory hops for the winners at the end.
    if (g.phase === 'end' && g.ranking) {
      for (const id of g.ranking[0]) {
        const a = this.actor(id);
        if (a && t - (a.hopAt || 0) > 0.75) {
          a.hopAt = t;
          a.puppet.jump();
        }
      }
    }
    for (const a of this.actors) a.update(dt, t, alpha, g);
    this.effects.update(dt);
    this.placeCamera(dt);
  }

  /**
   * Where the camera looks from so the whole floor, the back wall's signs and a case held
   * over any head fit in the part of a 16:9 screen the HUD leaves free: the panels take the
   * top strip, the player cards the bottom one. Found by projecting those points, once per
   * screen shape.
   */
  fitFrame() {
    const aspect = this.camera.aspect;
    if (this.frame && this.frame.aspect === aspect) return this.frame;
    const A = this.game.arena;
    const reach = 2.4; // a head with a case on it
    // [x, y, z, lowest y on screen, highest y on screen] in NDC (-1 bottom .. 1 top).
    // The player cards cover the bottom middle, the panels the top corners; the floor's front
    // corners may go lower (no card there) and the archive signs higher (no panel there).
    const pts = [];
    for (const sx of [-1, 1]) {
      pts.push([sx * (A.hw + 0.3), 0, A.hd + 0.2, -0.95, 1]);
      pts.push([sx * A.hw * 0.6, 0, A.hd + 0.2, -0.76, 1]);
      pts.push([sx * (A.hw - 0.4), reach, A.hd - 0.4, -1, 0.56]);
      pts.push([sx * (A.hw - 0.4), reach, A.wallZ, -1, 0.56]);
      pts.push([sx * (A.hw - 0.4), reach, -A.hd + 0.5, -1, 0.56]);
    }
    pts.push([0, 0, A.hd + 0.2, -0.76, 1]);
    for (const z of A.zones) pts.push([z.x, SIGN_Y + 0.3, -A.hd, -1, 0.8], [z.x, reach, z.z, -1, 0.8]);
    const cam = new THREE.PerspectiveCamera(FOV, aspect, 0.1, 200);
    const v = new THREE.Vector3();
    const measure = (dist, tz) => {
      cam.position.set(0, 0.3 + dist * Math.sin(PITCH), tz + dist * Math.cos(PITCH));
      cam.lookAt(0, 0.3, tz);
      cam.updateMatrixWorld();
      let x = 0;
      let low = Infinity; // how far each point stays above its floor line (worst one)
      let high = Infinity; // ...and below its ceiling line
      for (const p of pts) {
        v.set(p[0], p[1], p[2]).project(cam);
        x = Math.max(x, Math.abs(v.x));
        low = Math.min(low, v.y - p[3]);
        high = Math.min(high, p[4] - v.y);
      }
      return { x, low, high };
    };
    // For a distance, slide the look point back until a bottom line is touched (the picture
    // sits as low as it may), then see whether the top lines and the sides still hold.
    const place = (dist) => {
      let a = -25; // content low
      let b = 25; // content high
      for (let k = 0; k < 40; k++) {
        const m = (a + b) / 2;
        if (measure(dist, m).low >= 0) b = m;
        else a = m;
      }
      return { tz: b, m: measure(dist, b) };
    };
    let lo = 6;
    let hi = 90;
    for (let k = 0; k < 40; k++) {
      const dist = (lo + hi) / 2;
      const { m } = place(dist);
      if (m.high >= 0 && m.x <= 0.94) hi = dist;
      else lo = dist;
    }
    this.frame = { aspect, dist: hi, z: place(hi).tz };
    return this.frame;
  }

  /**
   * Keeps that framing all match long (every player stays in view), with a slight lean
   * toward the case. Starts wide in the countdown; no shaking.
   */
  placeCamera(dt) {
    const g = this.game;
    const f = this.fitFrame();
    let dist = f.dist;
    let cx = 0;
    let cz = f.z;
    const winner = g.phase === 'end' && g.ranking && g.ranking[0].length === 1 ? g.body(g.ranking[0][0]) : null;
    if (winner) {
      // The winner a little left of the middle, the result card on the right.
      cx = winner.x * 0.5 + 2.2;
      cz = winner.z * 0.5 + f.z * 0.5;
      dist *= 0.72;
    } else if (g.phase === 'fight' && g.case.state !== 'none') {
      cx = g.case.x * 0.04;
      cz += g.case.z * 0.02;
    }
    if (g.phase === 'ready') dist += Math.max(0, g.rules.readyTime - g.time - 0.6) * 3;

    const k = dt ? 1 - Math.exp(-dt * (g.phase === 'end' ? 1.4 : 2.0)) : 1;
    this.camTarget.x += (cx - this.camTarget.x) * k;
    this.camTarget.z += (cz - this.camTarget.z) * k;
    this.camTarget.y = 0.3;
    this.camDist += (dist - this.camDist) * k;
    const cam = this.camera;
    cam.position.set(this.camTarget.x, this.camTarget.y + this.camDist * Math.sin(PITCH), this.camTarget.z + this.camDist * Math.cos(PITCH));
    cam.lookAt(this.camTarget);
  }

  /** Frees the GPU copies of everything this scene made; call before building the next round. */
  dispose() {
    const seen = new Set();
    const free = (thing) => {
      if (thing && !seen.has(thing)) {
        seen.add(thing);
        thing.dispose();
      }
    };
    const freeMaterial = (m) => {
      for (const v of Object.values(m)) if (v && v.isTexture) free(v);
      free(m);
    };
    this.scene.traverse((o) => {
      if (o.isLight && o.dispose) o.dispose();
      free(o.geometry);
      for (const m of [].concat(o.material || [])) freeMaterial(m);
    });
    for (const m of [...Object.values(this.effects.bursts), this.effects.dustMat]) freeMaterial(m);
    free(this.effects.dustGeo);
    for (const t of this.floor.textures) free(t);
  }

  /** Screen position of a world point, for HUD labels. */
  toScreen(x, y, z, width, height) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height, behind: v.z > 1 };
  }
}

export { ZONE_NAMES };
