'use strict';
// The binary input frame format, shared by the phone page, the server and the TV page.

const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../public/shared/protocol');

// These bytes were also checked by the C# tests of the archived Unity brawler; the format must not drift.
const GOLDEN_INPUT = {
  flags: P.FLAG_TILT | P.FLAG_SENSORS,
  seq: 65535,
  time: 70000, // wraps to 4464
  x: 0.5,
  y: -1,
  alpha: 359.99,
  beta: -45.5,
  gamma: 89.25,
  buttons: P.BTN_GRAB | P.BTN_JUMP,
  hitCount: 255,
  jumpCount: 7,
  grabCount: 300, // wraps to 44
};
const GOLDEN_HEX = '0103ffff7011004001809f8c3aeedd2205ff072c';

test('encode matches the golden frame (format must not drift)', () => {
  const bytes = P.encodeInput(GOLDEN_INPUT);
  assert.equal(bytes.length, P.INPUT_SIZE);
  assert.equal(Buffer.from(bytes).toString('hex'), GOLDEN_HEX);
});

test('decode gives back the input, quantized', () => {
  const f = P.decodeInput(P.encodeInput(GOLDEN_INPUT));
  assert.equal(f.seq, 65535);
  assert.equal(f.time, 70000 & 0xffff);
  assert.ok(Math.abs(f.x - 0.5) < 1e-4);
  assert.equal(f.y, -1);
  assert.ok(Math.abs(f.alpha - 359.99) < 0.011);
  assert.equal(f.beta, -45.5);
  assert.equal(f.gamma, 89.25);
  assert.equal(f.grab, true);
  assert.equal(f.hit, false);
  assert.equal(f.jump, true);
  assert.equal(f.hitCount, 255);
  assert.equal(f.grabCount, 44);
});

test('out-of-range and missing values are clamped, never NaN', () => {
  const f = P.decodeInput(P.encodeInput({ x: 7, y: -Infinity, alpha: -90, beta: 500, gamma: NaN }));
  assert.equal(f.x, 1);
  assert.equal(f.y, 0); // -Infinity is not a finite number -> 0
  assert.equal(f.alpha, 270);
  assert.equal(f.beta, 180);
  assert.equal(f.gamma, 0);
  assert.equal(f.seq, 0);
});

test('TV frames carry the slot in front of the phone frame', () => {
  const inner = P.encodeInput(GOLDEN_INPUT);
  const host = new Uint8Array(P.HOST_INPUT_SIZE);
  host[0] = P.HOST_INPUT;
  host[1] = 3;
  host.set(inner, 2);
  assert.equal(Buffer.from(host).toString('hex'), `8103${GOLDEN_HEX}`);
  const f = P.decodeHostFrame(host);
  assert.equal(f.slot, 3);
  assert.equal(f.seq, 65535);
  assert.equal(P.decodeHostFrame(inner), null, 'a phone frame is not a host frame');
  assert.equal(P.isInputFrame(host), false);
});

test('sequence comparison survives the 16-bit wrap', () => {
  assert.equal(P.seqNewer(1, 0), true);
  assert.equal(P.seqNewer(0, 65535), true);
  assert.equal(P.seqNewer(65535, 0), false);
  assert.equal(P.seqNewer(5, 5), false);
  assert.equal(P.seqNewer(100, 40000), true); // 100 is 25636 after 40000 -> newer
  assert.equal(P.seqNewer(40000, 100), false);
});
