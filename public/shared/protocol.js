/* Binary input protocol for live mini-games, shared by the phone page, the server and the TV page.
 *
 * Phone -> server, 20 bytes, little-endian:
 *   0  u8   type        0x01
 *   1  u8   flags       bit0 tilt mode on, bit1 motion sensors available
 *   2  u16  seq         increments per frame, wraps at 65536
 *   4  u16  time        phone clock in ms (low 16 bits), for jitter / velocity estimation
 *   6  i16  stickX      -1..1 scaled to +-32767 (right is +)
 *   8  i16  stickY      -1..1 scaled to +-32767 (forward is +)
 *  10  u16  alpha       0..360 deg  x100
 *  12  i16  beta        -180..180 deg x100
 *  14  i16  gamma       -90..90 deg x100
 *  16  u8   buttons     bit0 grab held, bit1 hit held, bit2 jump held
 *  17  u8   hitCount    press counters, wrap at 256: a tap shorter than one frame
 *  18  u8   jumpCount   is never lost, and a dropped frame loses no presses
 *  19  u8   grabCount
 *
 * Server -> TV: [0x81, slot, ...the same 20 bytes] = 22 bytes.
 * The format comes from the archived Unity brawler; test/protocol.test.js pins it with a golden frame.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BrawlProtocol = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const INPUT = 0x01;
  const INPUT_SIZE = 20;
  const HOST_INPUT = 0x81;
  const HOST_INPUT_SIZE = INPUT_SIZE + 2;
  const BTN_GRAB = 1;
  const BTN_HIT = 2;
  const BTN_JUMP = 4;
  const FLAG_TILT = 1;
  const FLAG_SENSORS = 2;

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const axis = (v) => Math.round(clamp(num(v), -1, 1) * 32767);

  function writeInput(view, o, offset) {
    const alpha = ((num(o.alpha) % 360) + 360) % 360;
    view.setUint8(offset, INPUT);
    view.setUint8(offset + 1, num(o.flags) & 0xff);
    view.setUint16(offset + 2, num(o.seq) & 0xffff, true);
    view.setUint16(offset + 4, Math.floor(num(o.time)) & 0xffff, true);
    view.setInt16(offset + 6, axis(o.x), true);
    view.setInt16(offset + 8, axis(o.y), true);
    view.setUint16(offset + 10, Math.round(alpha * 100) % 36000, true);
    view.setInt16(offset + 12, Math.round(clamp(num(o.beta), -180, 180) * 100), true);
    view.setInt16(offset + 14, Math.round(clamp(num(o.gamma), -90, 90) * 100), true);
    view.setUint8(offset + 16, num(o.buttons) & 0xff);
    view.setUint8(offset + 17, num(o.hitCount) & 0xff);
    view.setUint8(offset + 18, num(o.jumpCount) & 0xff);
    view.setUint8(offset + 19, num(o.grabCount) & 0xff);
  }

  function encodeInput(o) {
    const bytes = new Uint8Array(INPUT_SIZE);
    writeInput(new DataView(bytes.buffer), o, 0);
    return bytes;
  }

  function decodeInput(bytes, offset) {
    const off = offset || 0;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const buttons = view.getUint8(off + 16);
    return {
      flags: view.getUint8(off + 1),
      seq: view.getUint16(off + 2, true),
      time: view.getUint16(off + 4, true),
      x: view.getInt16(off + 6, true) / 32767,
      y: view.getInt16(off + 8, true) / 32767,
      alpha: view.getUint16(off + 10, true) / 100,
      beta: view.getInt16(off + 12, true) / 100,
      gamma: view.getInt16(off + 14, true) / 100,
      buttons,
      grab: (buttons & BTN_GRAB) !== 0,
      hit: (buttons & BTN_HIT) !== 0,
      jump: (buttons & BTN_JUMP) !== 0,
      hitCount: view.getUint8(off + 17),
      jumpCount: view.getUint8(off + 18),
      grabCount: view.getUint8(off + 19),
    };
  }

  function isInputFrame(bytes) {
    return !!bytes && bytes.length === INPUT_SIZE && bytes[0] === INPUT;
  }

  function decodeHostFrame(bytes) {
    if (!bytes || bytes.length !== HOST_INPUT_SIZE || bytes[0] !== HOST_INPUT) return null;
    const frame = decodeInput(bytes, 2);
    frame.slot = bytes[1];
    return frame;
  }

  // Wrap-safe "a is newer than b" for 16-bit sequence numbers.
  function seqNewer(a, b) {
    const d = (a - b) & 0xffff;
    return d !== 0 && d < 0x8000;
  }

  return {
    INPUT,
    INPUT_SIZE,
    HOST_INPUT,
    HOST_INPUT_SIZE,
    BTN_GRAB,
    BTN_HIT,
    BTN_JUMP,
    FLAG_TILT,
    FLAG_SENSORS,
    writeInput,
    encodeInput,
    decodeInput,
    decodeHostFrame,
    isInputFrame,
    seqNewer,
  };
});
