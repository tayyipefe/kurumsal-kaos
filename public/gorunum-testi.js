// Look test (developer page, /gorunum-testi): the toon-lit office set with both character
// design proposals side by side, so the owner can pick one before any game code is written.
import * as THREE from './vendor/three/three.module.js';
import { setOutlineViewport, flat } from './3d/toon.js';
import { buildCharacter, ROLES, DESIGNS } from './3d/characters.js';
import { Puppet } from './3d/anim.js';
import { buildOffice, addLights } from './3d/office.js';

const $ = (id) => document.getElementById(id);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 250);
scene.add(buildOffice());
addLights(scene);

// ---------------- cast ----------------

const labels = $('labels');
const cast = [];
['calisan', 'esya'].forEach((design, d) => {
  ROLES.forEach((role, i) => {
    const ch = buildCharacter(design, role.id);
    const home = new THREE.Vector3((d ? 1.8 : -6.0) + i * 1.4, 0, 0.6);
    ch.root.position.copy(home);
    scene.add(ch.root);
    const ring = new THREE.Mesh(new THREE.RingGeometry(ch.radius + 0.05, ch.radius + 0.17, 48), flat(role.color));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(home.x, 0.012, home.z);
    scene.add(ring);
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.style.setProperty('--c', role.color);
    tag.appendChild(document.createElement('b')).textContent = ch.name;
    if (design === 'esya') tag.appendChild(document.createElement('small')).textContent = role.name;
    labels.appendChild(tag);
    cast.push({ ch, puppet: new Puppet(ch, d * 4 + i), home, ring, tag, heading: 0, i });
  });
});

const groupLabels = [
  { at: new THREE.Vector3(-3.9, 2.75, 0.6), text: `A: ${DESIGNS.calisan.name}` },
  { at: new THREE.Vector3(3.9, 2.75, 0.6), text: `B: ${DESIGNS.esya.name}` },
].map((g) => {
  const el = document.createElement('div');
  el.className = 'glabel tape';
  el.textContent = g.text;
  labels.appendChild(el);
  return { ...g, el };
});

// ---------------- camera ----------------

// "oyun": characters about a tenth of the screen tall, the size planned for the mini-games.
const CAMS = {
  hepsi: { target: [0, 0.9, -0.4], pos: [0, 7.4, 15.8] },
  a: { target: [-3.9, 1.0, 0.6], pos: [-3.9, 2.7, 6.9] },
  b: { target: [3.9, 0.9, 0.6], pos: [3.9, 2.7, 6.9] },
  oyun: { target: [0, 0.6, 0.6], pos: [0, 19, 14.2] },
  uzak: { target: [0, 0.6, 0.6], pos: [0, 34, 25.5] },
};
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();
const wantTarget = new THREE.Vector3();
const wantPos = new THREE.Vector3();
let camName = 'hepsi';
function setCam(name, instant = false) {
  camName = name;
  wantTarget.set(...CAMS[name].target);
  wantPos.set(...CAMS[name].pos);
  if (instant || reduceMotion) {
    camTarget.copy(wantTarget);
    camPos.copy(wantPos);
  }
  document.querySelectorAll('[data-cam]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cam === name)));
}
setCam('hepsi', true);

// ---------------- controls ----------------

let walking = false;
const jumpAll = () => cast.forEach((c) => c.puppet.jump((c.i % 4) * 0.07));
const pushAll = () => cast.forEach((c) => setTimeout(() => c.puppet.push(), (c.i % 4) * 90));
function toggle(id, on) {
  const b = $(id);
  const v = on ?? b.getAttribute('aria-pressed') !== 'true';
  b.setAttribute('aria-pressed', String(v));
  return v;
}
document.querySelectorAll('[data-cam]').forEach((b) => b.addEventListener('click', () => setCam(b.dataset.cam)));
$('jump').addEventListener('click', jumpAll);
$('push').addEventListener('click', pushAll);
$('walk').addEventListener('click', () => (walking = toggle('walk')));
$('gray').addEventListener('click', () => document.body.classList.toggle('gray', toggle('gray')));
$('names').addEventListener('click', () => document.body.classList.toggle('no-names', !toggle('names')));
$('rings').addEventListener('click', () => {
  const on = toggle('rings');
  cast.forEach((c) => (c.ring.visible = on));
});
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const cams = ['hepsi', 'a', 'b', 'oyun', 'uzak'];
  if (e.key >= '1' && e.key <= '5') setCam(cams[Number(e.key) - 1]);
  else if (e.key === ' ') {
    e.preventDefault();
    jumpAll();
  } else if (e.key === 'p' || e.key === 'P') pushAll();
  else if (e.key === 'y' || e.key === 'Y') walking = toggle('walk');
  else if (e.key === 'r' || e.key === 'R') document.body.classList.toggle('gray', toggle('gray'));
});

// ---------------- frame ----------------

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  setOutlineViewport(innerWidth, innerHeight, renderer.getPixelRatio());
}
addEventListener('resize', resize);
resize();

const v = new THREE.Vector3();
function toScreen(p) {
  v.copy(p).project(camera);
  return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, hidden: v.z > 1 };
}
function place(el, p, hide = false) {
  const s = toScreen(p);
  el.style.display = s.hidden || hide ? 'none' : '';
  el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, 0)`;
}

const angleTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const clock = new THREE.Timer();
let fpsFrames = 0;
let fpsTime = 0;
let sizeTime = 0;

/** Height of the first worker on a 1080-pixel-high picture, from the current camera. */
function characterPixels() {
  const c = cast[0];
  const p = c.ch.root.position;
  const top = toScreen(new THREE.Vector3(p.x, c.ch.height, p.z));
  const bottom = toScreen(new THREE.Vector3(p.x, 0, p.z));
  return Math.round((Math.abs(bottom.y - top.y) / innerHeight) * 1080);
}

function frame(now) {
  clock.update(now);
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.getElapsed();
  const k = 1 - Math.exp(-dt * 4);
  camTarget.lerp(wantTarget, k);
  camPos.lerp(wantPos, k);
  camera.position.copy(camPos);
  camera.lookAt(camTarget);

  for (const c of cast) {
    const pos = c.ch.root.position;
    if (walking) {
      const s = t * 0.8 + c.i * 1.3 + (c.home.x > 0 ? 2 : 0);
      const nx = c.home.x + Math.sin(s) * 0.28;
      const nz = c.home.z + Math.sin(s * 2) * 0.35;
      const dx = nx - pos.x;
      const dz = nz - pos.z;
      pos.set(nx, 0, nz);
      if (dx * dx + dz * dz > 1e-8) c.heading = angleTo(c.heading, Math.atan2(dx, dz), Math.min(1, dt * 10));
    } else {
      pos.lerp(c.home, k);
      c.heading = angleTo(c.heading, 0, k);
    }
    c.ch.root.rotation.y = c.heading;
    c.ring.position.set(pos.x, 0.012, pos.z);
    c.puppet.setWalking(walking);
    c.puppet.update(dt, t);
  }

  renderer.render(scene, camera);

  const far = camName === 'oyun' || camName === 'uzak';
  for (const c of cast) {
    const p = c.ch.root.position;
    place(c.tag, new THREE.Vector3(p.x, 0, p.z + c.ch.radius + 0.2), far);
  }
  for (const g of groupLabels) {
    const s = toScreen(g.at);
    g.el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%) rotate(-1.5deg)`;
  }

  fpsFrames++;
  fpsTime += dt;
  if (fpsTime >= 0.5) {
    $('fps').textContent = `${Math.round(fpsFrames / fpsTime)} FPS`;
    fpsFrames = 0;
    fpsTime = 0;
  }
  sizeTime += dt;
  if (sizeTime > 0.25) {
    sizeTime = 0;
    $('sizeNote').textContent = `1080p ekranda bir karakterin boyu: yaklaşık ${characterPixels()} piksel`;
  }
}
renderer.setAnimationLoop(frame);

// For checks from the browser console.
window.lookTest = { cast, setCam, renderer, scene, camera, characterPixels, jumpAll, pushAll };
