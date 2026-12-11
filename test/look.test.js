'use strict';
// Look test (Step 2a): every character of both design proposals builds without a browser,
// has the rig the animation code needs, and stands within the planned size; the page and
// the vendored three.js are served.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { startServer } = require('./helpers');

const load = (rel) => import(pathToFileURL(path.join(__dirname, '..', 'public', rel)).href);

test('both designs build all four characters with a full rig', async () => {
  const { buildCharacter, ROLES, DESIGNS } = await load('3d/characters.js');
  assert.deepEqual(Object.keys(DESIGNS), ['calisan', 'esya']);
  assert.equal(ROLES.length, 4);
  for (const design of Object.keys(DESIGNS)) {
    const sizes = [];
    for (const role of ROLES) {
      const ch = buildCharacter(design, role.id);
      const label = `${design}/${role.id}`;
      assert.equal(ch.name, DESIGNS[design].names[role.id], label);
      assert.equal(ch.rig.arms.length, 2, `${label} arms`);
      assert.equal(ch.rig.legs.length, 2, `${label} legs`);
      assert.ok(ch.rig.eyes, `${label} eyes for blinking`);
      assert.ok(ch.height > 1.1 && ch.height < 2.2, `${label} height ${ch.height}`);
      assert.ok(ch.radius >= 0.4 && ch.radius <= 0.55, `${label} radius ${ch.radius}`);
      sizes.push(ch.size);
    }
    // Small-size readability starts with different outlines: no two characters of a design
    // may share the same bounding box.
    for (let i = 0; i < sizes.length; i++)
      for (let j = i + 1; j < sizes.length; j++) {
        const d = Math.max(Math.abs(sizes[i].x - sizes[j].x), Math.abs(sizes[i].y - sizes[j].y), Math.abs(sizes[i].z - sizes[j].z));
        assert.ok(d > 0.03, `${design}: ${ROLES[i].id} and ${ROLES[j].id} have the same outline size`);
      }
  }
});

test('every outlined mesh has unit-length outline directions', async () => {
  const { buildCharacter } = await load('3d/characters.js');
  const ch = buildCharacter('esya', 'muhasebe');
  let hulls = 0;
  ch.root.traverse((o) => {
    if (!o.userData.outline) return;
    hulls++;
    const n = o.geometry.attributes.outlineNormal;
    assert.equal(n.count, o.geometry.attributes.position.count);
    for (let i = 0; i < n.count; i += 7) assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 1e-3);
  });
  assert.ok(hulls > 10, `outlines found: ${hulls}`);
});

test('the look test page, its modules and three.js are served', async () => {
  const { game, port } = await startServer();
  try {
    const base = `http://127.0.0.1:${port}`;
    const page = await fetch(`${base}/gorunum-testi`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /gorunum-testi\.js/);
    for (const file of ['/gorunum-testi.js', '/3d/characters.js', '/3d/toon.js', '/3d/office.js', '/3d/anim.js', '/3d/marker.js', '/vendor/three/three.module.js', '/vendor/three/three.core.js']) {
      const res = await fetch(base + file);
      assert.equal(res.status, 200, file);
      assert.match(res.headers.get('content-type'), /javascript/, file);
      await res.arrayBuffer();
    }
  } finally {
    await game.close();
  }
});
