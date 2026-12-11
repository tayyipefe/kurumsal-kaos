// Floor marker under a player: a ring in the player's color and a badge with the player
// number in its own shape (1 circle, 2 square, 3 triangle, 4 diamond), so players can be told
// apart without relying on color (red and green look alike to many color-blind people).
// Browser only: the badge is painted on a canvas.
import * as THREE from '../vendor/three/three.module.js';
import { flat, INK } from './toon.js';

export const SHAPES = ['daire', 'kare', 'üçgen', 'karo'];
export const SHAPE_GLYPHS = ['●', '■', '▲', '◆'];

function shapePath(g, shape, c, s) {
  g.beginPath();
  if (shape === 0) g.arc(c, c, s, 0, Math.PI * 2);
  else if (shape === 1) g.roundRect(c - s * 0.9, c - s * 0.9, s * 1.8, s * 1.8, s * 0.28);
  else if (shape === 2) {
    g.moveTo(c, c - s * 1.05);
    g.lineTo(c + s * 1.08, c + s * 0.8);
    g.lineTo(c - s * 1.08, c + s * 0.8);
    g.closePath();
  } else {
    g.moveTo(c, c - s * 1.1);
    g.lineTo(c + s * 1.1, c);
    g.lineTo(c, c + s * 1.1);
    g.lineTo(c - s * 1.1, c);
    g.closePath();
  }
}

const badgeCache = new Map();
function badgeTexture(number, color) {
  const key = `${number}|${color}`;
  if (badgeCache.has(key)) return badgeCache.get(key);
  const size = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  const c = size / 2;
  const shape = (number - 1) % 4;
  shapePath(g, shape, c, size * 0.4);
  g.fillStyle = INK;
  g.lineJoin = 'round';
  g.lineWidth = 34;
  g.strokeStyle = INK;
  g.stroke();
  g.fillStyle = color;
  g.fill();
  g.lineWidth = 10;
  g.strokeStyle = '#ffffff';
  g.stroke();
  g.font = `900 ${size * 0.5}px Bahnschrift, "Arial Black", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 16;
  g.strokeStyle = INK;
  const ty = c + size * (shape === 2 ? 0.07 : 0.02);
  g.strokeText(String(number), c, ty);
  g.fillStyle = '#ffffff';
  g.fillText(String(number), c, ty);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  badgeCache.set(key, t);
  return t;
}

/**
 * Ring and number badge lying on the floor. The badge sits on the camera side of the ring;
 * move the group with the player, but do not turn it, so the number always reads upright.
 */
export function playerMarker({ number, color, radius }) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius + 0.05, radius + 0.17, 48), flat(color));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.012;
  g.add(ring);
  const edge = new THREE.Mesh(new THREE.RingGeometry(radius + 0.17, radius + 0.2, 48), flat(INK));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.011;
  g.add(edge);
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), new THREE.MeshBasicMaterial({ map: badgeTexture(number, color), transparent: true }));
  badge.rotation.x = -Math.PI / 2;
  badge.position.set(0, 0.016, radius + 0.2);
  g.add(badge);
  g.userData.badge = badge;
  return g;
}
