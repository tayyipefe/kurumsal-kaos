// Asansör Kavgası on the TV: draws an AsansorGame (public/logic/asansor.js) in 3D.
// The scene only reads the game state and its events; it never changes the rules.
// Setting: a freight lift climbing an open shaft in an office tower. The lift floor is
// made of carpet tiles that shake and drop away from the edges inward.
// Browser only: several surfaces are painted on canvases.
import * as THREE from '../vendor/three/three.module.js';
import { toon, solid, INK, setOutlineViewport } from './toon.js';
import { buildCharacter } from './characters.js';
import { Puppet } from './anim.js';
import { playerMarker } from './marker.js';
import { TILE } from '../logic/asansor.js';

const PITCH = Math.PI / 4; // camera looks 45 degrees down (owner's request after the look test)
const FOV = 32;
const FLOOR_H = 3.6; // one storey of the tower
const RISE = 0.9; // m/s the lift climbs: the shaft walls slide down
const SLAB = 0.26; // tile thickness
const SEGMENTS = 6;
const PLATE_Y = 3.05; // floor plate above a landing's slab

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

// ---------------- textures ----------------

function carpetTexture(base, line) {
  return painted(128, 128, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = line;
    g.lineWidth = 2;
    for (let i = 6; i < w; i += 9) {
      g.beginPath();
      g.moveTo(i, 4);
      g.lineTo(i, h - 4);
      g.stroke();
    }
    // Worn seam around the tile, so the grid reads from far away.
    g.strokeStyle = 'rgba(24,33,58,0.35)';
    g.lineWidth = 6;
    g.strokeRect(3, 3, w - 6, h - 6);
  });
}

function hazardTexture(bright) {
  return painted(128, 128, (g, w, h) => {
    g.fillStyle = bright ? '#ffc61a' : '#e0a400';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = INK;
    g.lineWidth = 15;
    for (let d = -w; d < w * 2; d += 38) {
      g.beginPath();
      g.moveTo(d, 0);
      g.lineTo(d + w, h);
      g.stroke();
    }
    g.lineWidth = 6;
    g.strokeRect(3, 3, w - 6, h - 6);
  });
}

function concreteTexture() {
  const t = painted(256, 256, (g, w, h) => {
    g.fillStyle = '#7b8396';
    g.fillRect(0, 0, w, h);
    // Formwork panels and tie holes.
    g.strokeStyle = 'rgba(30,38,58,0.28)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, w - 2, h / 2 - 2);
    g.strokeRect(1, h / 2 + 1, w - 2, h / 2 - 2);
    g.fillStyle = 'rgba(30,38,58,0.35)';
    for (const [x, y] of [
      [40, 30],
      [216, 30],
      [40, 98],
      [216, 98],
      [40, 158],
      [216, 158],
      [40, 226],
      [216, 226],
    ]) {
      g.beginPath();
      g.arc(x, y, 4, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 40; i++) g.fillRect((i * 97) % w, (i * 53) % h, 18, 3);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function plateTexture(floor) {
  return painted(256, 128, (g, w, h) => {
    g.fillStyle = '#f6f7f9';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = INK;
    g.lineWidth = 10;
    g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = INK;
    g.font = '700 34px Bahnschrift, "Arial Narrow", sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText('KAT', 26, h / 2 + 2);
    g.font = '900 86px Bahnschrift, "Arial Black", sans-serif';
    g.textAlign = 'right';
    g.fillText(String(floor), w - 24, h / 2 + 6);
  });
}

function burstTexture(text, fill) {
  return painted(256, 256, (g, w, h) => {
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
    g.font = '900 72px Bahnschrift, "Arial Black", sans-serif';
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

// ---------------- shaft ----------------

function buildShaft(game) {
  const half = game.width / 2;
  const sx = half + 1.7; // side walls
  const bz = -game.depth / 2 - 1.5; // back wall
  const fz = game.depth / 2 + 3; // walls end here, open toward the camera
  const group = new THREE.Group();
  const concrete = concreteTexture();
  concrete.repeat.set(4, 12);
  const wallMat = toon('#ffffff', { map: concrete });
  const tall = 40;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(sx * 2, tall), wallMat);
  back.position.set(0, -tall / 2 + 10, bz);
  back.receiveShadow = true;
  group.add(back);
  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(fz - bz, tall), wallMat);
    w.position.set(side * sx, -tall / 2 + 10, (fz + bz) / 2);
    w.rotation.y = -side * Math.PI / 2;
    w.receiveShadow = true;
    group.add(w);
  }
  // Guide rails the lift runs on.
  const rail = toon('#5a6478');
  for (const side of [-1, 1]) {
    group.add(solid(new THREE.BoxGeometry(0.16, tall, 0.22), rail, { x: side * (half - 0.6), y: -tall / 2 + 10, z: bz + 0.11, outline: 0.02 }));
    group.add(solid(new THREE.BoxGeometry(0.4, tall, 0.06), rail, { x: side * (half - 0.6), y: -tall / 2 + 10, z: bz + 0.03, outline: 0.015 }));
  }

  // Storeys passing by: a slab band on all three walls, a landing door and its floor plate,
  // and a caged work lamp. Segments are reused from the bottom to the top as the lift climbs.
  const slabMat = toon('#596176');
  const doorMat = toon('#b9c2ce');
  const frameMat = toon('#3a4458');
  const lampMat = toon('#ffe7a3', { emissive: '#ffcf5a' });
  const segments = [];
  for (let i = 0; i < SEGMENTS; i++) {
    const s = new THREE.Group();
    s.add(solid(new THREE.BoxGeometry(sx * 2, 0.42, 0.18), slabMat, { y: 0, z: bz + 0.09, outline: 0.02 }));
    for (const side of [-1, 1]) {
      const band = solid(new THREE.BoxGeometry(0.18, 0.42, fz - bz), slabMat, { x: side * (sx - 0.09), z: (fz + bz) / 2, outline: 0.02 });
      s.add(band);
      s.add(solid(new THREE.BoxGeometry(0.12, 0.3, 0.3), lampMat, { x: side * (sx - 0.08), y: 1.9, z: bz + 3.2, outline: 0.02 }));
    }
    s.add(solid(new THREE.BoxGeometry(2.3, 2.5, 0.12), frameMat, { y: 1.5, z: bz + 0.06, outline: 0.02 }));
    for (const side of [-1, 1]) s.add(solid(new THREE.BoxGeometry(0.98, 2.3, 0.08), doorMat, { x: side * 0.51, y: 1.45, z: bz + 0.14, outline: 0.015 }));
    const plateMat = new THREE.MeshBasicMaterial({ map: plateTexture(i + 1) });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), plateMat);
    plate.position.set(0, PLATE_Y, bz + 0.13);
    s.add(plate);
    s.userData = { plateMat, floor: i + 1 };
    group.add(s);
    segments.push(s);
  }
  return { group, segments, concrete, sx, bz };
}

// ---------------- the lift floor ----------------

function buildFloor(game) {
  const group = new THREE.Group();
  const side = toon('#8792a8');
  const under = toon('#4a5368');
  const tops = [carpetTexture('#8c9bb3', 'rgba(40,52,78,0.13)'), carpetTexture('#7f8ea8', 'rgba(40,52,78,0.13)')].map((map) => toon('#ffffff', { map }));
  const hazard = [hazardTexture(true), hazardTexture(false)].map((map) => toon('#ffffff', { map }));
  const size = game.rules.tile - 0.035;
  const geo = new THREE.BoxGeometry(size, SLAB, size);
  const tiles = game.tiles.map((t) => {
    const base = [side, side, tops[(t.c + t.r) % 2], under, side, side];
    const mesh = solid(geo, base.slice(), { x: t.x, y: -SLAB / 2, z: t.z, outline: 0.02 });
    mesh.castShadow = false;
    group.add(mesh);
    return { t, mesh, base, vy: 0, spin: new THREE.Vector3(), dropped: false, gone: false };
  });
  return { group, tiles, hazard };
}

// ---------------- characters ----------------

class Actor {
  constructor(body, player, index) {
    this.body = body;
    this.player = player;
    // Roles without a 3D object yet borrow a free one in their own color (assignShapes).
    this.ch = buildCharacter('esya', player.shape || player.role, { color: player.color || null });
    this.puppet = new Puppet(this.ch, index);
    this.heading = body.facing;
    this.tumble = index % 2 ? 1 : -1;
    this.marker = playerMarker({ number: player.number, color: this.ch.role.color, radius: body.r });
    this.stars = new THREE.Group();
    const starMat = new THREE.SpriteMaterial({ map: Actor.starTex || (Actor.starTex = starTexture()), depthWrite: false });
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(starMat);
      s.scale.setScalar(0.28);
      this.stars.add(s);
    }
    this.stars.visible = false;
  }

  addTo(scene) {
    scene.add(this.ch.root, this.marker, this.stars);
  }

  update(dt, t, alpha) {
    const b = this.body;
    const x = b.px + (b.x - b.px) * alpha;
    const z = b.pz + (b.z - b.pz) * alpha;
    const root = this.ch.root;
    root.visible = b.state !== 'out';
    root.position.set(x, b.y, z);
    this.heading = angleTo(this.heading, b.facing, 1 - Math.exp(-dt * 18));
    root.rotation.y = this.heading;
    const speed = Math.hypot(b.vx, b.vz);
    const standing = b.state === 'stand';
    this.puppet.setWalking(standing && speed > 0.5 && b.stunT <= 0 && b.dashT <= 0);
    this.puppet.setSquash(b.squash.y);
    this.puppet.dizzy += ((b.stunT > 0 ? 1 : 0) - this.puppet.dizzy) * Math.min(1, dt * 12);
    this.puppet.flail = !standing;
    if (!standing) {
      root.rotation.x += dt * 2.2 * this.tumble;
      root.rotation.z += dt * 1.3 * this.tumble;
    } else {
      root.rotation.x = b.dashT > 0 ? 0.22 : 0;
      root.rotation.z = 0;
    }
    this.marker.visible = standing;
    this.marker.position.set(x, 0, z);
    this.stars.visible = standing && b.stunT > 0;
    if (this.stars.visible) {
      const top = this.ch.height * b.squash.y + 0.2;
      this.stars.children.forEach((s, i) => {
        const a = t * 7 + (i / 3) * Math.PI * 2;
        s.position.set(x + Math.cos(a) * 0.42, top + Math.sin(a * 2) * 0.05, z + Math.sin(a) * 0.42);
      });
    }
    this.puppet.update(dt, t);
  }
}

// ---------------- effects ----------------

class Effects {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.bursts = {
      pat: new THREE.SpriteMaterial({ map: burstTexture('PAT!', '#ffb000'), depthWrite: false, depthTest: false }),
      cat: new THREE.SpriteMaterial({ map: burstTexture('ÇAT!', '#f6f7f9'), depthWrite: false, depthTest: false }),
      sap: new THREE.SpriteMaterial({ map: burstTexture('ŞAP!', '#a0612c'), depthWrite: false, depthTest: false }),
    };
    // Spilled coffee: a puddle where it landed and drops behind the slipping player.
    this.puddleGeo = new THREE.CircleGeometry(0.8, 28);
    this.puddleMat = new THREE.MeshBasicMaterial({ color: '#6b3a1a', transparent: true, opacity: 0.85, depthWrite: false });
    this.dropGeo = new THREE.CircleGeometry(0.09, 10);
    this.dustGeo = new THREE.SphereGeometry(0.12, 10, 8);
    this.dustMat = new THREE.MeshBasicMaterial({ color: '#eef1f6', transparent: true, opacity: 0.85, depthWrite: false });
  }

  burst(x, z, kind = 'pat') {
    const s = new THREE.Sprite(this.bursts[kind]);
    s.position.set(x, 1.15, z);
    s.renderOrder = 10;
    this.scene.add(s);
    this.items.push({ obj: s, t: 0, life: kind === 'sap' ? 0.6 : 0.42, kind: 'burst', size: kind === 'pat' ? 1.0 : 1.3 });
  }

  puddle(x, z, life) {
    const m = new THREE.Mesh(this.puddleGeo, this.puddleMat.clone());
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.014, z);
    m.scale.set(1, 0.8, 1);
    this.scene.add(m);
    this.items.push({ obj: m, t: 0, life, kind: 'puddle' });
  }

  drop(x, z) {
    const m = new THREE.Mesh(this.dropGeo, this.puddleMat.clone());
    m.rotation.x = -Math.PI / 2;
    m.position.set(x + (Math.random() - 0.5) * 0.3, 0.016, z + (Math.random() - 0.5) * 0.3);
    this.scene.add(m);
    this.items.push({ obj: m, t: 0, life: 0.9, kind: 'drop' });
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
      if (it.kind === 'puddle') {
        const grow = Math.min(1, it.t / 0.25);
        it.obj.scale.set(grow, grow * 0.8, grow);
        it.obj.material.opacity = 0.85 * Math.min(1, (it.life - it.t) / 0.6);
      } else if (it.kind === 'drop') {
        it.obj.material.opacity = 0.8 * (1 - k);
      } else if (it.kind === 'burst') {
        const pop = k < 0.18 ? k / 0.18 : 1 + (k - 0.18) * 0.15;
        it.obj.scale.setScalar(it.size * pop);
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

export class AsansorScene {
  /**
   * @param {{ game: import('../logic/asansor.js').AsansorGame, players: Array<{ id: any, number: number, role: string }> }} opts
   */
  constructor({ game, players }) {
    this.game = game;
    this.scene = new THREE.Scene();
    const bg = new THREE.Color('#141a2b');
    this.scene.background = bg;
    this.scene.fog = new THREE.Fog(bg, 17, 38);
    this.camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 120);

    this.shaft = buildShaft(game);
    this.scene.add(this.shaft.group);
    this.floor = buildFloor(game);
    this.scene.add(this.floor.group);
    this.lights();

    this.actors = game.bodies.map((b, i) => {
      const p = players.find((q) => q.id === b.id) || { id: b.id, number: i + 1, role: 'stajyer' };
      const a = new Actor(b, p, i);
      a.addTo(this.scene);
      return a;
    });
    this.effects = new Effects(this.scene);

    this.time = 0;
    this.climb = 0;
    this.topFloor = SEGMENTS;
    this.shakeT = 0;
    this.shakeAmp = 0;
    this.camTarget = new THREE.Vector3(0, 0.4, 0.3);
    this.camDist = 19; // the countdown starts wide and settles in
    this.placeCamera(0);
  }

  lights() {
    this.scene.add(new THREE.HemisphereLight('#dfe6ff', '#2c3249', 1.25));
    const key = new THREE.DirectionalLight('#fff0d8', 2.3);
    key.position.set(-5, 11, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const c = key.shadow.camera;
    c.left = -7;
    c.right = 7;
    c.top = 7;
    c.bottom = -7;
    c.near = 1;
    c.far = 40;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.025;
    this.scene.add(key, key.target);
    const fill = new THREE.DirectionalLight('#8fb0ff', 0.55);
    fill.position.set(7, 4, 6);
    this.scene.add(fill);
  }

  resize(width, height, pixelRatio = 1) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    setOutlineViewport(width, height, pixelRatio);
  }

  /** One-shot effects from the game's events (drainEvents). */
  handle(events) {
    for (const e of events) {
      if (e.type === 'shove') {
        const a = this.actor(e.id);
        if (a) {
          a.puppet.push();
          this.effects.dust(a.body.x, a.body.z, a.body.dashX, a.body.dashZ);
        }
      } else if (e.type === 'hit') {
        this.effects.burst(e.x, e.z, 'pat');
        this.shake(0.12);
      } else if (e.type === 'clash') {
        this.effects.burst(e.x, e.z, 'cat');
        this.shake(0.18);
      } else if (e.type === 'slip') {
        const a = this.actor(e.id);
        if (a) {
          this.effects.burst(a.body.x, a.body.z, 'sap');
          this.effects.puddle(a.body.x, a.body.z, this.game.rules.slipTime);
        }
      } else if (e.type === 'fall') {
        this.shake(0.08);
      }
    }
  }

  actor(id) {
    return this.actors.find((a) => a.body.id === id);
  }

  /**
   * The floor the lift is at, as the plates on the shaft wall show it: the highest plate
   * at or below the lift floor. The 45-degree camera looks down the shaft, so this is the
   * plate in view right behind the players (the one above is mostly out of the picture).
   * HUDs must use this, not topFloor (the newest segment, two plates higher).
   */
  currentFloor() {
    let best = -Infinity;
    for (const s of this.shaft.segments) {
      if (s.position.y + PLATE_Y <= 0 && s.userData.floor > best) best = s.userData.floor;
    }
    return Number.isFinite(best) ? best : 1;
  }

  shake(amount) {
    this.shakeAmp = Math.max(this.shakeAmp, amount);
    this.shakeT = 0.3;
  }

  update(dt) {
    this.time += dt;
    const t = this.time;
    const g = this.game;

    // The lift climbs: walls slide down, storeys are reused from the bottom.
    this.climb += RISE * dt;
    this.shaft.concrete.offset.y = -(this.climb / (40 / 12)) % 1;
    for (const s of this.shaft.segments) {
      let y = s.userData.floor * FLOOR_H - 1.2 - this.climb - FLOOR_H * 3;
      if (y < -FLOOR_H * 3) {
        this.topFloor++;
        s.userData.floor = this.topFloor;
        s.userData.plateMat.map.dispose();
        s.userData.plateMat.map = plateTexture(this.topFloor);
        y = s.userData.floor * FLOOR_H - 1.2 - this.climb - FLOOR_H * 3;
      }
      s.position.y = y;
    }

    // Tiles follow the rules' state; shaking ones blink, dropped ones fall away.
    const blink = Math.floor(t / 0.12) % 2;
    for (const tile of this.floor.tiles) {
      if (tile.gone) continue;
      const m = tile.mesh;
      if (tile.t.state === TILE.WARN) {
        m.material[2] = this.floor.hazard[blink];
        m.position.x = tile.t.x + Math.sin(t * 47 + tile.t.i) * 0.025;
        m.position.y = -SLAB / 2 + Math.sin(t * 61 + tile.t.i * 2) * 0.012;
        m.rotation.z = Math.sin(t * 39 + tile.t.i) * 0.02;
      } else if (tile.t.state === TILE.GONE) {
        if (!tile.dropped) {
          tile.dropped = true;
          tile.vy = 0;
          tile.spin.set((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3);
          m.material[2] = this.floor.hazard[1];
        }
        tile.vy -= 20 * dt;
        m.position.y += tile.vy * dt;
        m.rotation.x += tile.spin.x * dt;
        m.rotation.y += tile.spin.y * dt;
        m.rotation.z += tile.spin.z * dt;
        if (m.position.y < -26) {
          tile.gone = true;
          m.visible = false;
        }
      }
    }

    const alpha = g.alpha;
    // Victory hops for whoever is left standing at the end.
    if (g.phase === 'end' && g.ranking) {
      for (const id of g.ranking[0]) {
        const a = this.actor(id);
        if (a && a.body.state === 'stand' && t - (a.hopAt || 0) > 0.75) {
          a.hopAt = t;
          a.puppet.jump();
        }
      }
    }
    for (const a of this.actors) {
      a.update(dt, t, alpha);
      const b = a.body;
      if (b.state === 'stand' && b.slipT > 0 && Math.hypot(b.vx, b.vz) > 1 && t - (a.dropAt || 0) > 0.07) {
        a.dropAt = t;
        this.effects.drop(b.x, b.z);
      }
    }
    this.effects.update(dt);
    this.placeCamera(dt);
  }

  /** Frames what is left of the floor and the players still standing. */
  placeCamera(dt) {
    const g = this.game;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    const grow = (x, z, r) => {
      minX = Math.min(minX, x - r);
      maxX = Math.max(maxX, x + r);
      minZ = Math.min(minZ, z - r);
      maxZ = Math.max(maxZ, z + r);
    };
    const half = g.rules.tile / 2;
    for (const t of g.tiles) if (t.state !== TILE.GONE) grow(t.x, t.z, half);
    for (const b of g.bodies) if (b.state === 'stand') grow(b.x, b.z, 0.6);
    if (minX === Infinity) grow(0, 0, 2);

    let cx = (minX + maxX) / 2;
    let cz = (minZ + maxZ) / 2;
    let dist;
    const winner = g.phase === 'end' && g.ranking && g.ranking[0].length === 1 ? g.body(g.ranking[0][0]) : null;
    if (winner && winner.state === 'stand') {
      // The winner on the left third, the result card on the right.
      cx = winner.x + 1.5;
      cz = winner.z;
      dist = 7.5;
    } else {
      // Fit the box: across the screen and up the screen (the floor is tilted 45 degrees).
      const tanV = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
      const tanH = tanV * this.camera.aspect;
      const w = (maxX - minX) / 2 + 0.8;
      const d = ((maxZ - minZ) / 2) * Math.sin(PITCH) + 1.1;
      dist = Math.max(w / (tanH * 0.92), d / (tanV * 0.78));
      dist = Math.min(14.5, Math.max(8, dist));
    }
    if (g.phase === 'ready') dist += Math.max(0, g.rules.readyTime - g.time - 0.6) * 2.2;

    const k = dt ? 1 - Math.exp(-dt * (g.phase === 'end' ? 1.6 : 2.2)) : 1;
    this.camTarget.x += (cx - this.camTarget.x) * k;
    this.camTarget.z += (cz + 0.25 - this.camTarget.z) * k;
    this.camTarget.y = 0.45;
    this.camDist += (dist - this.camDist) * k;

    const cam = this.camera;
    cam.position.set(this.camTarget.x, this.camTarget.y + this.camDist * Math.sin(PITCH), this.camTarget.z + this.camDist * Math.cos(PITCH));
    cam.lookAt(this.camTarget);
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      const a = this.shakeAmp * (this.shakeT / 0.3);
      cam.position.x += Math.sin(this.time * 71) * a;
      cam.position.y += Math.sin(this.time * 89 + 1) * a * 0.6;
      if (this.shakeT === 0) this.shakeAmp = 0;
    }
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
      if (o.isLight && o.dispose) o.dispose(); // shadow maps
      free(o.geometry);
      for (const m of [].concat(o.material || [])) freeMaterial(m);
    });
    const fx = this.effects;
    for (const m of [...this.floor.hazard, ...Object.values(fx.bursts), fx.dustMat, fx.puddleMat]) freeMaterial(m);
    for (const geo of [fx.dustGeo, fx.puddleGeo, fx.dropGeo]) free(geo);
  }

  /** Screen position of a world point, for HUD labels. */
  toScreen(x, y, z, width, height) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height, behind: v.z > 1 };
  }
}
