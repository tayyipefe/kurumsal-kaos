// Toon look shared by every 3D scene: stepped light, a thin rim on characters, and ink
// outlines that keep a minimum width on screen so small characters stay readable.
import * as THREE from '../vendor/three/three.module.js';

export const INK = '#18213a';

let gradientMap = null;
/** Four light bands: shadow, core, lit, highlight. */
function gradient() {
  if (gradientMap) return gradientMap;
  const levels = [118, 178, 228, 255];
  const data = new Uint8Array(levels.length * 4);
  levels.forEach((v, i) => data.set([v, v, v, 255], i * 4));
  gradientMap = new THREE.DataTexture(data, levels.length, 1, THREE.RGBAFormat);
  gradientMap.minFilter = THREE.NearestFilter;
  gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.generateMipmaps = false;
  gradientMap.needsUpdate = true;
  return gradientMap;
}

const toonCache = new Map();
/**
 * Stepped-light material. `rim` adds a light edge where the surface turns away from the
 * camera; characters use it so they pop off the floor. Same arguments give the same material.
 */
export function toon(color, { rim = 0, emissive = null, map = null } = {}) {
  const key = `${new THREE.Color(color).getHexString()}|${rim}|${emissive || ''}|${map ? map.uuid : ''}`;
  let m = toonCache.get(key);
  if (m) return m;
  m = new THREE.MeshToonMaterial({ color, gradientMap: gradient(), map });
  if (emissive) m.emissive = new THREE.Color(emissive);
  if (rim > 0) {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.kkRim = { value: rim };
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform float kkRim;\nvoid main() {').replace(
        '#include <opaque_fragment>',
        `float kkEdge = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        outgoingLight += vec3(kkRim) * smoothstep(0.72, 0.76, kkEdge);
        #include <opaque_fragment>`
      );
    };
    m.customProgramCacheKey = () => 'kk-rim';
  }
  toonCache.set(key, m);
  return m;
}

const flatCache = new Map();
/** Unlit color: eyes, screens, glowing displays. */
export function flat(color) {
  let m = flatCache.get(color);
  if (!m) flatCache.set(color, (m = new THREE.MeshBasicMaterial({ color })));
  return m;
}

// ---------------- outlines ----------------

const RES = { value: new THREE.Vector2(1920, 1080) };
const MIN_PX = { value: 1.5 };

/** Call on resize: outline widths are kept in screen pixels at the low end. */
export function setOutlineViewport(width, height, pixelRatio = 1) {
  RES.value.set(width * pixelRatio, height * pixelRatio);
  MIN_PX.value = 1.35 * pixelRatio;
}

const OUTLINE_VERT = /* glsl */ `
uniform float uThick;
uniform float uMinPx;
uniform vec2 uRes;
attribute vec3 outlineNormal;
void main() {
  vec4 p0 = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec4 p1 = projectionMatrix * modelViewMatrix * vec4(position + outlineNormal * uThick, 1.0);
  vec2 d = (p1.xy / p1.w - p0.xy / p0.w) * uRes * 0.5;
  float len = length(d);
  vec2 dir = len > 1e-4 ? d / len : vec2(0.0);
  gl_Position = p0;
  gl_Position.xy += dir * max(len, uMinPx) / (uRes * 0.5) * p0.w;
}`;
const OUTLINE_FRAG = /* glsl */ `
uniform vec3 uColor;
void main() {
  gl_FragColor = vec4(uColor, 1.0);
  #include <colorspace_fragment>
}`;

const outlineCache = new Map();
function outlineMaterial(thick, color) {
  const key = `${thick}|${color}`;
  let m = outlineCache.get(key);
  if (m) return m;
  m = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uThick: { value: thick }, uRes: RES, uMinPx: MIN_PX },
    vertexShader: OUTLINE_VERT,
    fragmentShader: OUTLINE_FRAG,
    side: THREE.BackSide,
  });
  outlineCache.set(key, m);
  return m;
}

/**
 * Outline directions: the normals of all vertices at the same spot averaged, so hard
 * edges (boxes, cylinder caps) get one closed outline instead of gaps at the corners.
 */
export function ensureOutlineNormals(geometry) {
  if (geometry.attributes.outlineNormal) return geometry;
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  const sums = new Map();
  const keyAt = (i) => `${pos.getX(i).toFixed(4)}|${pos.getY(i).toFixed(4)}|${pos.getZ(i).toFixed(4)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = keyAt(i);
    const s = sums.get(k) || [0, 0, 0];
    s[0] += nor.getX(i);
    s[1] += nor.getY(i);
    s[2] += nor.getZ(i);
    sums.set(k, s);
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const s = sums.get(keyAt(i));
    const l = Math.hypot(s[0], s[1], s[2]) || 1;
    out.set([s[0] / l, s[1] / l, s[2] / l], i * 3);
  }
  geometry.setAttribute('outlineNormal', new THREE.Float32BufferAttribute(out, 3));
  return geometry;
}

/** Adds an ink hull around a mesh. `thick` is in world units before the minimum-pixel rule. */
export function addOutline(mesh, thick = 0.035, color = INK) {
  ensureOutlineNormals(mesh.geometry);
  const hull = new THREE.Mesh(mesh.geometry, outlineMaterial(thick, color));
  hull.name = 'outline';
  hull.userData.outline = true;
  hull.castShadow = false;
  hull.receiveShadow = false;
  hull.raycast = () => {};
  mesh.add(hull);
  return hull;
}

/** Mesh with shadows and an outline in one call. */
export function solid(geometry, material, { x = 0, y = 0, z = 0, outline = 0.035, shadow = true } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  if (outline) addOutline(m, outline);
  return m;
}
