// Office set for the look test: a cut-away corner of an open-plan office (carpet tiles,
// windows, a desk, plants, a water cooler and the elevator the first mini-game is about).
// Browser only: some surfaces are painted on canvases.
import * as THREE from '../vendor/three/three.module.js';
import { toon, flat, solid, INK } from './toon.js';

const P = 0.022; // prop outline width
const WHITE = '#f6f7f9';
const WOOD = '#c48a55';
const WOOD_DARK = '#9c6a3f';
const STEEL = '#c3ccd6';
const NAVY = '#2c3a5a';

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, seg = 24) => new THREE.CylinderGeometry(rt, rb, h, seg);

function add(parent, geometry, material, at = {}, outline = P) {
  const m = solid(geometry, material, { outline });
  m.position.set(at.x || 0, at.y || 0, at.z || 0);
  m.rotation.set(at.rx || 0, at.ry || 0, at.rz || 0);
  if (at.s) m.scale.set(...at.s);
  parent.add(m);
  return m;
}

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

/** A flat picture hung on a wall (screen, poster, whiteboard, sign). */
function picture(parent, texture, w, h, at) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture }));
  m.position.set(at.x || 0, at.y || 0, at.z || 0);
  m.rotation.set(at.rx || 0, at.ry || 0, 0);
  parent.add(m);
  return m;
}

function carpet() {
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

function cityView() {
  return painted(256, 160, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#8ec8f0');
    sky.addColorStop(1, '#e3f3ff');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath();
    g.ellipse(60, 38, 26, 9, 0, 0, Math.PI * 2);
    g.ellipse(84, 34, 18, 8, 0, 0, Math.PI * 2);
    g.fill();
    const towers = [
      [0, 70, 34],
      [30, 50, 26],
      [52, 86, 40],
      [96, 40, 30],
      [124, 64, 36],
      [158, 30, 28],
      [184, 76, 40],
      [222, 54, 34],
    ];
    for (const [x, top, tw] of towers) {
      g.fillStyle = '#7f9cbc';
      g.fillRect(x, top, tw, h - top);
      g.fillStyle = 'rgba(255, 244, 196, 0.7)';
      for (let yy = top + 6; yy < h - 4; yy += 10) for (let xx = x + 4; xx < x + tw - 4; xx += 8) if ((xx * 7 + yy) % 3) g.fillRect(xx, yy, 4, 5);
    }
  });
}

function spreadsheet() {
  return painted(256, 160, (g, w, h) => {
    g.fillStyle = '#eef6ff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1e9e6a';
    g.fillRect(0, 0, w, 16);
    g.strokeStyle = '#b8c8da';
    g.lineWidth = 1;
    for (let x = 0; x < w; x += 32) {
      g.beginPath();
      g.moveTo(x + 0.5, 16);
      g.lineTo(x + 0.5, h);
      g.stroke();
    }
    for (let y = 16; y < h; y += 14) {
      g.beginPath();
      g.moveTo(0, y + 0.5);
      g.lineTo(w, y + 0.5);
      g.stroke();
    }
    g.strokeStyle = '#d3243a';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(40, 60);
    g.lineTo(110, 80);
    g.lineTo(150, 70);
    g.lineTo(220, 140);
    g.stroke();
  });
}

function whiteboard() {
  return painted(512, 280, (g, w, h) => {
    g.fillStyle = '#fbfcfd';
    g.fillRect(0, 0, w, h);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.fillStyle = '#1f4fae';
    g.font = 'bold 40px "Ink Free", "Segoe Print", cursive';
    g.fillText('SATIŞ HEDEFİ', 26, 56);
    const bars = [70, 110, 150, 190, 60];
    bars.forEach((bh, i) => {
      g.fillStyle = i === bars.length - 1 ? '#d3243a' : '#1e9e6a';
      g.fillRect(40 + i * 62, 250 - bh, 42, bh);
    });
    g.strokeStyle = '#18213a';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(30, 252);
    g.lineTo(350, 252);
    g.stroke();
    g.strokeStyle = '#d3243a';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(330, 70);
    g.lineTo(390, 170);
    g.lineTo(380, 140);
    g.moveTo(390, 170);
    g.lineTo(360, 160);
    g.stroke();
    g.fillStyle = '#d3243a';
    g.font = 'bold 54px "Ink Free", "Segoe Print", cursive';
    g.fillText('?!', 410, 220);
  });
}

function poster() {
  return painted(200, 280, (g, w, h) => {
    g.fillStyle = '#1f4fae';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#f7c948';
    g.beginPath();
    g.arc(140, 70, 24, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e8edf1';
    g.beginPath();
    g.moveTo(10, 200);
    g.lineTo(80, 90);
    g.lineTo(120, 150);
    g.lineTo(150, 120);
    g.lineTo(190, 200);
    g.fill();
    g.fillStyle = '#d3243a';
    g.fillRect(79, 70, 4, 26);
    g.fillRect(83, 70, 18, 12);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.font = 'bold 30px Bahnschrift, "Arial Narrow", sans-serif';
    g.fillText('TAKIM RUHU', w / 2, 238);
    g.font = '15px Bahnschrift, "Arial Narrow", sans-serif';
    g.fillText('Mesai bitince başlar', w / 2, 262);
  });
}

function floorSign() {
  return painted(200, 72, (g, w, h) => {
    g.fillStyle = '#10141f';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffb341';
    g.font = 'bold 50px Bahnschrift, "Arial Narrow", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('▲ 7', w / 2, h / 2 + 3);
  });
}

function plant(parent, x, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);
  parent.add(g);
  add(g, cyl(0.34, 0.26, 0.62), toon(WHITE), { y: 0.31 });
  add(g, new THREE.TorusGeometry(0.33, 0.035, 8, 32), toon(WHITE), { y: 0.62, rx: Math.PI / 2 });
  add(g, cyl(0.31, 0.31, 0.02), flat('#3b2a20'), { y: 0.6 }, 0);
  const leaf = new THREE.SphereGeometry(0.3, 16, 12);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + (i % 2) * 0.3;
    const lift = 0.95 + (i % 3) * 0.28;
    const m = add(g, leaf, toon(i % 2 ? '#1e9e6a' : '#167a52'), { x: Math.cos(a) * 0.3, y: lift, z: Math.sin(a) * 0.3, s: [0.42, 1, 0.16] }, 0.018);
    m.rotation.set(0, -a + Math.PI / 2, 0);
    m.rotateX(0.55);
  }
  return g;
}

export function buildOffice() {
  const g = new THREE.Group();

  const carpetMat = toon('#ffffff', { map: carpet() });
  carpetMat.map.repeat.set(16.4 / 4, 9 / 4);
  const side = toon(NAVY);
  const floor = add(g, box(16.4, 0.35, 9), [side, side, carpetMat, side, side, side], { y: -0.175 }, 0.03);
  floor.castShadow = false;

  const wall = toon('#e4e9f0');
  add(g, box(16.7, 3.35, 0.3), wall, { x: -0.15, y: 1.325, z: -4.65 }, 0.03);
  add(g, box(0.3, 3.35, 9.3), wall, { x: -8.35, y: 1.325, z: -0.15 }, 0.03);
  add(g, box(16.4, 0.16, 0.06), toon(NAVY), { y: 0.08, z: -4.48 });
  add(g, box(0.06, 0.16, 9), toon(NAVY), { x: -8.18, y: 0.08 });
  add(g, box(16.7, 0.08, 0.36), toon('#aeb8c7'), { x: -0.15, y: 3.04, z: -4.65 });
  add(g, box(0.36, 0.08, 9.3), toon('#aeb8c7'), { x: -8.35, y: 3.04, z: -0.15 });

  // Windows on the left wall: the sun comes in from here.
  const view = cityView();
  for (const z of [-2.4, 1.4]) {
    add(g, box(0.12, 1.66, 2.36), toon(NAVY), { x: -8.16, y: 1.8, z });
    picture(g, view, 2.16, 1.46, { x: -8.09, y: 1.8, z, ry: Math.PI / 2 });
    add(g, box(0.05, 1.46, 0.06), toon(NAVY), { x: -8.08, y: 1.8, z });
    add(g, box(0.05, 0.06, 2.16), toon(NAVY), { x: -8.08, y: 1.8, z });
    add(g, box(0.3, 0.06, 2.4), toon(WHITE), { x: -8.05, y: 0.96, z });
  }
  const pst = poster();
  add(g, box(0.05, 1.5, 1.08), toon(INK), { x: -8.18, y: 1.75, z: 3.55 });
  picture(g, pst, 1.0, 1.4, { x: -8.15, y: 1.75, z: 3.55, ry: Math.PI / 2 });

  // The elevator.
  add(g, box(2.5, 2.7, 0.14), toon('#5c6b7a'), { y: 1.35, z: -4.45 });
  for (const s of [-1, 1]) {
    add(g, box(1.02, 2.46, 0.06), toon(STEEL), { x: s * 0.52, y: 1.23, z: -4.36 }, 0.016);
    add(g, box(0.08, 2.46, 0.065), toon('#e2e8ee'), { x: s * 0.78, y: 1.23, z: -4.36 }, 0);
  }
  add(g, box(1.02, 0.38, 0.06), toon(INK), { y: 2.86, z: -4.44 });
  picture(g, floorSign(), 0.92, 0.32, { y: 2.86, z: -4.405 });
  add(g, box(0.24, 0.44, 0.05), toon(STEEL), { x: 1.55, y: 1.2, z: -4.47 }, 0.016);
  for (const y of [1.29, 1.11]) add(g, new THREE.SphereGeometry(0.05, 14, 10), flat('#ffb341'), { x: 1.55, y, z: -4.43 }, 0.012);

  // Wall clock.
  add(g, cyl(0.3, 0.3, 0.05, 32), toon(WHITE), { x: -2.6, y: 2.4, z: -4.47, rx: Math.PI / 2 });
  add(g, new THREE.TorusGeometry(0.3, 0.035, 8, 32), toon(INK), { x: -2.6, y: 2.4, z: -4.46 }, 0);
  add(g, box(0.03, 0.2, 0.01), flat(INK), { x: -2.6, y: 2.48, z: -4.43 }, 0);
  add(g, box(0.15, 0.03, 0.01), flat(INK), { x: -2.54, y: 2.4, z: -4.43 }, 0);

  // Whiteboard.
  add(g, box(2.5, 1.4, 0.06), toon('#aeb8c7'), { x: 5.1, y: 1.85, z: -4.47 });
  picture(g, whiteboard(), 2.36, 1.28, { x: 5.1, y: 1.85, z: -4.435 });
  add(g, box(1.4, 0.05, 0.12), toon('#aeb8c7'), { x: 5.1, y: 1.12, z: -4.42 });

  // Desk with a monitor, a chair, papers and a mug.
  const desk = new THREE.Group();
  desk.position.set(-5.1, 0, -3.55);
  g.add(desk);
  add(desk, box(2.5, 0.08, 1.0), toon(WOOD), { y: 0.76 });
  for (const s of [-1, 1]) add(desk, box(0.08, 0.72, 0.9), toon(WOOD_DARK), { x: s * 1.15, y: 0.36 });
  add(desk, box(2.2, 0.42, 0.04), toon(WOOD_DARK), { y: 0.5, z: -0.42 });
  add(desk, box(0.96, 0.6, 0.06), toon(INK), { x: -0.2, y: 1.24, z: -0.22 });
  picture(desk, spreadsheet(), 0.86, 0.5, { x: -0.2, y: 1.25, z: -0.185 });
  add(desk, cyl(0.04, 0.04, 0.28, 10), toon('#5c6b7a'), { x: -0.2, y: 0.9, z: -0.26 });
  add(desk, box(0.36, 0.03, 0.24), toon('#5c6b7a'), { x: -0.2, y: 0.81, z: -0.26 });
  add(desk, box(0.62, 0.03, 0.2), toon('#d5dde6'), { x: -0.2, y: 0.815, z: 0.18 }, 0.012);
  add(desk, cyl(0.065, 0.058, 0.14, 16), toon('#d3243a'), { x: 0.58, y: 0.87, z: 0.12 }, 0.014);
  for (let i = 0; i < 4; i++) add(desk, box(0.3, 0.015, 0.4), toon(WHITE), { x: 0.75, y: 0.81 + i * 0.016, z: -0.12, ry: (i - 1.5) * 0.12 }, 0.008);
  for (const [x, y] of [
    [-0.64, 1.45],
    [-0.64, 1.31],
    [0.25, 1.48],
  ])
    add(desk, box(0.11, 0.11, 0.01), toon('#ffe14d'), { x, y, z: -0.185, rz: (x + y) * 0.3 }, 0.008);

  const chair = new THREE.Group();
  chair.position.set(-4.8, 0, -2.45);
  chair.rotation.y = 0.35;
  g.add(chair);
  add(chair, box(0.64, 0.1, 0.6), toon(NAVY), { y: 0.5 });
  add(chair, box(0.6, 0.72, 0.1), toon(NAVY), { y: 0.93, z: 0.3, rx: -0.12 });
  add(chair, cyl(0.04, 0.04, 0.38, 10), toon('#5c6b7a'), { y: 0.27 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    add(chair, box(0.36, 0.04, 0.06), toon('#5c6b7a'), { x: Math.cos(a) * 0.17, y: 0.08, z: Math.sin(a) * 0.17, ry: -a }, 0.012);
    add(chair, new THREE.SphereGeometry(0.045, 10, 8), toon(INK), { x: Math.cos(a) * 0.34, y: 0.045, z: Math.sin(a) * 0.34 }, 0);
  }

  plant(g, -7.5, -3.85);
  plant(g, 7.55, 3.6, 0.85);

  // Water cooler.
  const wc = new THREE.Group();
  wc.position.set(2.7, 0, -3.95);
  g.add(wc);
  add(wc, box(0.56, 0.98, 0.5), toon(WHITE), { y: 0.49 });
  add(wc, box(0.08, 0.08, 0.08), toon('#d3243a'), { x: -0.1, y: 0.78, z: 0.27 }, 0.012);
  add(wc, box(0.08, 0.08, 0.08), toon('#2d7dd2'), { x: 0.1, y: 0.78, z: 0.27 }, 0.012);
  add(wc, cyl(0.25, 0.25, 0.62, 28), toon('#7cc8f0'), { y: 1.36 });
  add(wc, cyl(0.1, 0.13, 0.14, 20), toon('#7cc8f0'), { y: 1.0 });
  add(wc, cyl(0.06, 0.06, 0.3, 12), toon(WHITE), { x: 0.36, y: 0.72 }, 0.012);

  // Filing cabinet with a printer.
  const fc = new THREE.Group();
  fc.position.set(6.9, 0, -3.95);
  g.add(fc);
  add(fc, box(0.86, 1.32, 0.7), toon('#8e9bb0'), { y: 0.66 });
  for (const y of [0.26, 0.66, 1.06]) {
    add(fc, box(0.76, 0.34, 0.03), toon('#a5b1c3'), { y, z: 0.36 }, 0.012);
    add(fc, box(0.24, 0.045, 0.045), toon(INK), { y: y + 0.08, z: 0.39 }, 0);
  }
  add(fc, box(0.74, 0.26, 0.52), toon(WHITE), { y: 1.45 });
  add(fc, box(0.5, 0.012, 0.3), toon(WHITE), { y: 1.6, z: 0.05, rx: -0.2 }, 0.008);
  add(fc, box(0.5, 0.03, 0.03), flat(INK), { y: 1.44, z: 0.27 }, 0);

  return g;
}

/** Sun through the windows, soft sky fill, and a cool bounce from the right. */
export function addLights(scene) {
  scene.add(new THREE.HemisphereLight('#eaf2ff', '#8c7a6b', 1.35));
  const sun = new THREE.DirectionalLight('#fff2dc', 2.1);
  sun.position.set(-9, 12, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const c = sun.shadow.camera;
  c.left = -11;
  c.right = 11;
  c.top = 9;
  c.bottom = -9;
  c.near = 1;
  c.far = 40;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.025;
  scene.add(sun);
  scene.add(sun.target);
  const fill = new THREE.DirectionalLight('#cfe0ff', 0.45);
  fill.position.set(10, 5, 8);
  scene.add(fill);
  return { sun, fill };
}
