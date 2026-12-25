// Растителност и ресурси: модели наблизо (InstancedMesh), импостори до хоризонта (едно рисуване), трева и цветя по области.
import * as THREE from 'three';
import { RESOURCE_NODES, NODE_TYPES, nodesNear, heightAt, heightRaw, forestAt, regionIndexAt, boundaryDist, inBounds, isSea, riverDist, roadDist, seaDist, waterAt, poiAt, POIS } from '../../shared/world.js';
import { rng, hash2, noise2, clamp } from '../../shared/noise.js';
import { WORLD_W, WORLD_D } from '../../shared/constants.js';
import { U, ATMO_GLSL } from './world-atmo.js';
import { LEAF } from './world-tex.js';
import { GB } from './world-geo.js';
import { groundAt } from './world-terrain.js';

const TAU = Math.PI * 2, TREES = ['tree_oak', 'tree_beech', 'tree_birch', 'tree_pine', 'tree_spruce', 'tree_dead'];

// ---------- листна геометрия
class Leaf {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.s = []; this.i = []; }
  v(x, y, z, nx, ny, nz, u, v, k, s) { const l = Math.hypot(nx, ny, nz) || 1; this.p.push(x, y, z); this.n.push(nx / l, ny / l, nz / l); this.u.push(u, v); const q = Array.isArray(k) ? k : [k, k, k]; this.c.push(...q); this.s.push(s); return this.s.length - 1; }
  /** Карта с текстура: център c, оси a (ширина) и b (височина), нормалата идва отвън. */
  card(cell, c, a, b, nf, k, s) { const U0 = LEAF[cell]; const f = (sa, sb, u, v) => { const x = c[0] + a[0] * sa + b[0] * sb, y = c[1] + a[1] * sa + b[1] * sb, z = c[2] + a[2] * sa + b[2] * sb, n = nf(x, y, z); return this.v(x, y, z, n[0], n[1], n[2], U0[0] + u * U0[2], U0[1] + v * U0[3], typeof k === 'function' ? k(x, y, z) : k, typeof s === 'function' ? s(x, y, z) : s); }; const i = f(-0.5, -0.5, 0, 0); f(0.5, -0.5, 1, 0); f(0.5, 0.5, 1, 1); f(-0.5, 0.5, 0, 1); this.i.push(i, i + 1, i + 2, i, i + 2, i + 3); }
  tube(pts, n = 6, cell = 'bark', tint = 1, sw = 0) { // стъбло с кора: UV в плътна част на атласа (кората се рисува с цвят по върховете)
    const b0 = this.s.length, U0 = LEAF.bark; let len = 0; pts.forEach(([x, y, z, r], j) => { if (j) len += Math.hypot(x - pts[j - 1][0], y - pts[j - 1][1], z - pts[j - 1][2]); const V = Math.abs((len * 0.32 + 1) % 2 - 1); for (let i = 0; i <= n; i++) { const a = i / n * TAU, s = Math.sin(a), c = Math.cos(a), k = Array.isArray(tint) ? tint.map((q) => q * (0.85 + 0.3 * ((i * 7 + j * 3) % 5) / 4)) : tint; this.v(x + s * r, y, z + c * r, s, 0.1, c, U0[0] + U0[2] * (0.03 + 0.94 * i / n), U0[1] + U0[3] * (0.03 + 0.94 * V), k, typeof sw === 'function' ? sw(y) : sw); } });
    for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < n; i++) { const k = b0 + j * (n + 1) + i, q = k + n + 1; this.i.push(k, k + 1, q + 1, k, q + 1, q); }
  }
  build() { const g = new THREE.BufferGeometry(), n = this.s.length, N = new Int8Array(n * 4), C = new Uint8Array(n * 4); for (let k = 0; k < n; k++) for (let q = 0; q < 3; q++) { N[k * 4 + q] = this.n[k * 3 + q] * 127; C[k * 4 + q] = clamp(Math.sqrt(Math.max(this.c[k * 3 + q], 0) * 0.5) * 255, 0, 255); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aCol', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.s, 1)); g.setIndex(this.i); g.computeBoundingBox(); return g; }
}
const BROWN = [0.95, 0.82, 0.68], GREY = [1.15, 1.15, 1.08], WHITE = [2.0, 2.0, 1.9], DARK = [0.72, 0.6, 0.48];
/** Широколистно: дънер с клони и корона от облаци листа. */
function broad(cell, H, blobs, trunkR, bark, cards, size, seed, bend = 0.5) {
  const L = new Leaf(), R = rng(seed), cy = blobs.reduce((s, b) => s + b[1], 0) / blobs.length, sw = (y) => clamp(y / H, 0, 1), bx = (R() - 0.5) * bend, bz = (R() - 0.5) * bend, y0 = blobs[0][1];
  const trunk = [[0, -0.5, 0, trunkR * 1.9], [0, 0.25, 0, trunkR * 1.25], [bx * 0.4, y0 * 0.45, bz * 0.4, trunkR * 0.95], [bx, y0 * 0.95, bz, trunkR * 0.7], [bx * 1.2, y0 + 1.6, bz * 1.2, trunkR * 0.25]]; L.tube(trunk, 7, 'bark', bark, sw);
  for (const b of blobs) { const y = y0 * (0.55 + R() * 0.25), t = y / y0; L.tube([[bx * t, y, bz * t, trunkR * 0.5], [(bx + b[0]) * 0.5, (y + b[1]) * 0.52, (bz + b[2]) * 0.5, trunkR * 0.32], [b[0] * 0.92, b[1], b[2] * 0.92, trunkR * 0.12]], 5, 'bark', bark, sw); }
  const tot = blobs.reduce((s, b) => s + b[3] ** 2, 0);
  for (const [X, Y, Z, r, ry = 0.8] of blobs) { const n = Math.round(cards * r * r / tot);
    for (let i = 0; i < n; i++) { // точки по спирала върху кълбото
      const t = (i + 0.5) / n, yy = 1 - t * 1.75, q = Math.sqrt(Math.max(0, 1 - yy * yy)), a = i * 2.39996 + R(), d = [Math.sin(a) * q, yy, Math.cos(a) * q], rr = r * (0.72 + R() * 0.3), c = [X + d[0] * rr, Y + d[1] * rr * ry, Z + d[2] * rr], S = size * (0.8 + R() * 0.5);
      // картата гледа навън, леко разбъркана
      const w = new THREE.Vector3(d[0] + (R() - 0.5) * 0.9, d[1] * 0.7 + (R() - 0.5) * 0.9, d[2] + (R() - 0.5) * 0.9).normalize(), up = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3().crossVectors(up, w).normalize(), B = new THREE.Vector3().crossVectors(w, A), g = R() * TAU, ca = Math.cos(g) * S, sa = Math.sin(g) * S;
      const ax = A.clone().multiplyScalar(ca).addScaledVector(B, sa), bb = B.multiplyScalar(ca).addScaledVector(A, -sa);
      L.card(cell, c, [ax.x, ax.y, ax.z], [bb.x, bb.y, bb.z], (x, y, z) => [(x - X) * 0.75 + x * 0.35, (y - Y) * 0.9 + (y - cy) * 0.3 + r * 0.32, (z - Z) * 0.75 + z * 0.35], (x, y, z) => { const k = clamp(0.62 + (y - (Y - r * ry)) / (2 * r * ry) * 0.62, 0.5, 1.25) * clamp(0.6 + Math.hypot(x - X, y - Y, z - Z) / r * 0.42, 0.6, 1.1); return [k * 1.04, k, k * 0.86]; }, (x, y, z) => sw(y) * 0.9 + 0.1);
    } }
  return L.build();
}
/** Иглолистно: етажи от увиснали клони. */
function conifer(cell, H, R0, tiers, per, droop, y0, trunkR, bark, seed, crown = 0) {
  const L = new Leaf(), R = rng(seed), sw = (y) => clamp(y / H, 0, 1); L.tube([[0, -0.5, 0, trunkR * 1.7], [0, 0.3, 0, trunkR * 1.15], [0, H * 0.5, 0, trunkR * 0.7], [0, H * 0.97, 0, 0.04]], 7, 'bark', bark, sw);
  for (let t = 0; t < tiers; t++) { const k = t / (tiers - 1), y = y0 + (H - y0 - 0.5) * (crown ? Math.pow(k, 0.85) : k), rad = R0 * (crown ? Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.abs(k - 0.35) / 0.68, 2))) : Math.pow(1 - k, 0.82) + 0.1), n = Math.max(3, Math.round(per * (1 - k * 0.5)));
    for (let i = 0; i < n; i++) { const a = (i + (t % 2) * 0.5 + R() * 0.35) / n * TAU, s = Math.sin(a), c = Math.cos(a), r = rad * (0.86 + R() * 0.28), dy = -r * droop * (0.8 + R() * 0.4), w = Math.max(r, 0.9) * (crown ? 1.15 : 1.25);
      // две половини на клона под ъгъл, за обем
      const o = [s * r * 0.5, y + dy * 0.5, c * r * 0.5], b = [s * r, dy, c * r];
      for (const e of [1, -1]) L.card(cell, [o[0] + c * w * 0.22 * e, o[1] - w * 0.1, o[2] - s * w * 0.22 * e], b, [c * w * 0.52, -w * 0.22 * e, -s * w * 0.52], (x, yy, z) => [x * 1.1, 0.55 * R0 + (yy - y) * 0.6, z * 1.1], (x, yy, z) => { const q = Math.hypot(x, z) / rad; const v = (0.5 + 0.62 * clamp(q, 0, 1)) * (0.8 + k * 0.4); return [v, v, v * 0.95]; }, (x, yy) => sw(yy) * 0.9 + 0.05); } }
  L.card(cell, [0, H - 0.5, 0], [0, 2.1, 0], [0.9, 0, 0], () => [0, 1, 0.2], 1.1, 1); return L.build();
}
function dead(seed) { const L = new Leaf(), R = rng(seed); const br = (x, y, z, dx, dy, dz, l, r, d) => { const e = [x + dx * l, y + dy * l, z + dz * l]; L.tube([[x, y, z, r], [x + dx * l * 0.5 + (R() - 0.5) * 0.2, y + dy * l * 0.5, z + dz * l * 0.5 + (R() - 0.5) * 0.2, r * 0.75], [...e, r * 0.45]], d ? 4 : 6, 'bark', [1.25, 1.18, 1.05], clamp(y / 7, 0, 1)); if (d < 3) for (let i = 0; i < 3 - (d > 1); i++) { const a = R() * TAU, q = 0.75, v = new THREE.Vector3(dx + Math.sin(a) * q, dy * 0.8 + 0.2, dz + Math.cos(a) * q).normalize(); br(...e, v.x, v.y, v.z, l * 0.62, r * 0.5, d + 1); } }; br(0, -0.4, 0, 0.06, 1, 0.04, 3.1, 0.3, 0); return L.build(); }
/** Кръстосани карти: храсти, билки, тръстика. */
function cross(cell, w, h, n, seed, k = 1, y = 0) { const L = new Leaf(), R = rng(seed); for (let i = 0; i < n; i++) { const a = i / n * Math.PI + R() * 0.3, s = Math.sin(a), c = Math.cos(a), o = [(R() - 0.5) * w * 0.25, (R() - 0.5) * w * 0.25]; L.card(cell, [o[0], y + h / 2, o[1]], [c * w, 0, s * w], [(R() - 0.5) * 0.1 * h, h, (R() - 0.5) * 0.1 * h], (x, yy, z) => [x * 0.8, 0.9, z * 0.8], (x, yy) => k * (0.68 + 0.42 * clamp(yy / h, 0, 1)), (x, yy) => clamp(yy / h, 0, 1) * 0.5); } return L.build(); }
function bushGeo(cell, w, h, n, seed) { const L = new Leaf(), R = rng(seed); for (let i = 0; i < n; i++) { const a = i * 2.4, q = 0.22 + R() * 0.2, s = Math.sin(a), c = Math.cos(a), t = (i % 3) * 0.35; L.card(cell, [s * w * q, h * (0.42 + (i % 2) * 0.14), c * w * q], [c * w * 0.85, 0, -s * w * 0.85], [-s * t * h * 0.6, h * 0.95, -c * t * h * 0.6], (x, y, z) => [x, 0.5 * w + (y - h * 0.3) * 0.6, z], (x, y) => 0.68 + 0.42 * clamp(y / h, 0, 1), (x, y) => clamp(y / h, 0, 1) * 0.3); } return L.build(); }
function branchGeo() { const L = new Leaf(); L.tube([[-0.95, 0.07, -0.1, 0.08], [-0.2, 0.1, 0.06, 0.075], [0.5, 0.08, -0.02, 0.055], [1.05, 0.14, 0.12, 0.02]], 5, 'bark', BROWN); L.tube([[0.1, 0.1, 0, 0.05], [0.4, 0.2, 0.32, 0.035], [0.72, 0.22, 0.62, 0.012]], 4, 'bark', BROWN); L.tube([[-0.4, 0.1, 0, 0.045], [-0.55, 0.16, -0.4, 0.015]], 4, 'bark', BROWN); L.card('ivy', [0.85, 0.2, 0.42], [0.7, 0.05, 0.1], [0, 0.12, 0.6], () => [0, 1, 0], 1, 0); L.card('ivy', [-0.55, 0.16, -0.45], [0.5, 0, 0.1], [0, 0.1, 0.5], () => [0, 1, 0], 0.9, 0); return L.build(); }
function stumpGeo() { const L = new Leaf(); L.tube([[0, -0.4, 0, 0.75], [0, 0.12, 0, 0.5], [0, 0.55, 0, 0.42]], 8, 'bark', BROWN); L.tube([[0, 0.55, 0, 0.42], [0, 0.56, 0, 0.02]], 8, 'bark', [1.95, 1.6, 1.1]); return L.build(); }
function fishGeo() { const L = new Leaf(); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, r = 0.7 + (i % 3) * 0.35, x = Math.sin(a) * r, z = Math.cos(a) * r, dx = Math.cos(a), dz = -Math.sin(a), y = -0.12 - (i % 2) * 0.1; const p = (t, q, u = 0) => L.v(x + dx * t - dz * q, y + u, z + dz * t + dx * q, 0, 1, 0, LEAF.oak[0] + LEAF.oak[2] * 0.5, LEAF.oak[1] + LEAF.oak[3] * 0.5, [2.6, 2.9, 3.6], -1); const h = p(0.36, 0), l = p(0.05, 0.1, 0.03), m = p(0.05, -0.1, 0.03), t = p(-0.3, 0), e = p(-0.46, 0.11), f = p(-0.46, -0.11); L.i.push(h, m, l, l, m, t, t, f, e); }
  // мехурчета и кръгче на повърхността: тънък пръстен вместо плътен диск
  const U = LEAF.oak[0] + LEAF.oak[2] * 0.5, V = LEAF.oak[1] + LEAF.oak[3] * 0.5; for (const [r, w, k] of [[1.5, 0.05, 1], [0.95, 0.04, 0.8]]) { let q = null; for (let i = 0; i <= 18; i++) { const a = i / 18 * TAU, s = Math.sin(a), c = Math.cos(a), o = [L.v(s * r, 0.05, c * r, 0, 1, 0, U, V, [3.4 * k, 3.8 * k, 5.6 * k], -1), L.v(s * (r + w), 0.05, c * (r + w), 0, 1, 0, U, V, [3.4 * k, 3.8 * k, 5.6 * k], -1)]; if (q) L.i.push(q[0], q[1], o[1], q[0], o[1], o[0]); q = o; } } return L.build(); }
function rockGeo(kind, seed) {
  const g = new GB(), R = rng(seed);
  if (kind === 'flint') { g.mat('rockface', '#8d8a88', 0, 0.5); for (const [x, z, s] of [[0, 0, 0.24], [0.3, 0.12, 0.17], [-0.2, 0.24, 0.14]]) g.rock(s * 1.3, s * 0.7, s, R, { x, z, y: s * 0.4, det: 0, wob: 0.5 }); return g.build(); }
  if (kind === 'salt') { g.mat('marble', '#ffffff', 0.04, 0.5); for (let i = 0; i < 7; i++) { const a = R() * TAU, q = R() * 0.55, s = 0.14 + R() * 0.2; g.rock(s, s * 0.9, s, R, { x: Math.sin(a) * q, z: Math.cos(a) * q, y: s * 0.4, det: 0, wob: 0.2 }); } return g.build(); }
  g.mat('rockface', kind === 'obsidian_vein' ? '#6d6670' : '#cfc8bd', 0, 0.22); g.rock(1.15, 0.95, 1.0, R, { y: 0.4 }); g.rock(0.62, 0.5, 0.7, R, { x: 0.95, y: 0.2, z: 0.3 }); g.rock(0.5, 0.42, 0.45, R, { x: -0.85, y: 0.15, z: 0.5 });
  const ore = { copper_vein: ['#ff8a4a', '#3fae8e'], iron_vein: ['#c0604a', '#8d6e66'], silver_vein: ['#f2f6ff', '#c8d8f0'], obsidian_vein: ['#4a1a6a', '#ff5a2a'] }[kind];
  if (ore) for (let i = 0; i < 15; i++) { const a = R() * TAU, e = R() * 1.15 + 0.12, d = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], s = 0.13 + R() * 0.14; g.mat('marble', ore[i % 3 === 0 ? 1 : 0], kind === 'obsidian_vein' ? (i % 3 === 0 ? 0.8 : 0.12) : kind === 'silver_vein' ? 0.12 : 0.05, 0.5); g.push(d[0] * 1.02, 0.4 + d[1] * 0.82, d[2] * 0.9, a, 1.57 - e); if (kind === 'obsidian_vein') g.cyl(s * 0.8, 0.01, s * 5, 5, 0, -0.1, 0, { flat: true, cap: false }); else g.rock(s * 1.2, s, s * 1.2, R, { det: 0, wob: 0.35, ao: 0.9 }); g.pop(); }
  return g.build();
}

// ---------- импостори: всяко дърво се снима веднъж в атлас и до хоризонта е само плоскост
function impostorAtlas(renderer, geos, atlas) {
  const C = 256, rt = new THREE.WebGLRenderTarget(C * 4, C * 2, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), scene = new THREE.Scene();
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: atlas } }, vertexShader: 'attribute vec4 aCol; varying vec2 vU; varying vec3 vC; varying vec3 vN; void main(){ vU = uv; vC = aCol.rgb * aCol.rgb * 2.0; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vU; varying vec3 vC; varying vec3 vN; void main(){ vec4 t = texture2D(map, vU); if (t.a < 0.35) discard; vec3 n = normalize(vN); vec3 c = t.rgb * vC * (0.72 + 0.34 * n.y + 0.12 * n.z); gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), 1.0); }' });
  const mesh = new THREE.Mesh(geos[0], m); mesh.frustumCulled = false; scene.add(mesh); const cam = new THREE.OrthographicCamera(), old = renderer.getRenderTarget(), ac = renderer.autoClear, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), sh = renderer.shadowMap.enabled, size = [];
  const bg = ['#5f7a33', '#5d8038', '#88a044', '#4f7038', '#38583a', '#8f7a62'], tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = false;
  renderer.setRenderTarget(rt); renderer.autoClear = false; rt.scissorTest = true;
  geos.forEach((g, i) => { const b = g.boundingBox, h = b.max.y * 1.02, w = Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) * 2.05, s = Math.max(w, h); size.push([s, s]); mesh.geometry = g; cam.left = -s / 2; cam.right = s / 2; cam.bottom = -0.1; cam.top = s - 0.1; cam.near = 0.1; cam.far = 200; cam.position.set(0, s * 0.22, 60); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); rt.viewport.set((i % 4) * C, (i >> 2) * C, C, C); rt.scissor.copy(rt.viewport); renderer.setRenderTarget(rt); const c = new THREE.Color().setStyle(bg[i], THREE.LinearSRGBColorSpace); renderer.setClearColor(c, 0); renderer.clear(); renderer.render(scene, cam); });
  renderer.setRenderTarget(old); renderer.autoClear = ac; renderer.setClearColor(cc, ca); renderer.toneMapping = tm; renderer.shadowMap.enabled = sh; m.dispose(); return { tex: rt.texture, size };
}
const IMP_V = /* glsl */`attribute vec4 iP; attribute vec4 iD; uniform vec4 uNear; uniform vec2 uSz[6]; varying vec2 vU; varying vec3 vW; varying vec3 vTi; varying vec3 vR; uniform float uTime;
void main(){ vec3 b = iP.xyz; float d = distance(b.xz, uNear.xz); int ty = int(iD.x + 0.5); vec2 sz = uSz[ty] * iP.w; vec2 to = normalize(cameraPosition.xz - b.xz); vec3 r = vec3(to.y, 0.0, -to.x); vR = vec3(to.x, 0.0, to.y);
  float keep = step(uNear.w, d) * step(0.5, iD.z); vec2 q = position.xy; vec3 w = b + (r * q.x * sz.x * (iD.w > 0.5 ? -1.0 : 1.0) + vec3(0.0, (q.y - 0.02) * sz.y, 0.0)) * keep; vU = (vec2(q.x + 0.5, q.y) * 0.985 + 0.0075 + vec2(mod(iD.x, 4.0), floor(iD.x / 4.0 + 0.01))) / vec2(4.0, 2.0);
  vW = w; vTi = vec3(0.84 + 0.34 * iD.y, 0.88 + 0.24 * iD.y, 0.9); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`;
const IMP_F = /* glsl */`precision highp float; uniform sampler2D map; uniform vec3 uLightDir, uLightCol, uAmb; varying vec2 vU; varying vec3 vW; varying vec3 vTi; varying vec3 vR; ${ATMO_GLSL}
void main(){ vec4 t = texture2D(map, vU); float dist = distance(vW, cameraPosition); if (t.a * (1.0 + dist * 0.0016) < 0.45) discard; vec3 e = t.rgb / max(t.a, 0.2); vec3 c = e * e * vTi;
  vec2 f = fract(vU * vec2(4.0, 2.0)); vec3 n = normalize(vR * 0.55 + vec3(vR.z, 0.0, -vR.x) * (f.x - 0.5) * 1.7 + vec3(0.0, f.y * 0.95 - 0.1, 0.0));
  vec3 l = uLightCol * (max(dot(n, uLightDir) * 0.8 + 0.2, 0.0) + 0.55 * pow(max(dot(normalize(vW - cameraPosition), uLightDir), 0.0), 4.0)) + uAmb * (0.62 + 0.38 * f.y);
  gl_FragColor = vec4(atmoFog(c * l, vW, cameraPosition), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- трева и цветя
const GT = 12; // м на плочка
const FLOW = [ // по област: [вид, тежест, мин. размер, макс.]; 'grass'/'tall' се оцветяват като земята
  [['grass', 8, 0.5, 0.85], ['tall', 2, 0.7, 1.1], ['daisy', 0.7, 0.4, 0.55], ['poppy', 0.5, 0.5, 0.65], ['yellow', 0.6, 0.4, 0.55], ['blue', 0.4, 0.45, 0.6]],
  [['grass', 6, 0.45, 0.75], ['tall', 4, 0.7, 1.1], ['yellow', 0.6, 0.4, 0.5], ['heather', 0.3, 0.4, 0.5]],
  [['grass', 5, 0.5, 0.85], ['tall', 5, 0.8, 1.25], ['poppy', 1.2, 0.5, 0.7], ['blue', 0.4, 0.45, 0.6], ['yellow', 0.4, 0.45, 0.6]],
  [['grass', 8, 0.5, 0.85], ['fern', 1.2, 0.7, 1.2], ['blue', 0.5, 0.4, 0.55], ['daisy', 0.6, 0.4, 0.5]],
  [['grass', 5, 0.45, 0.8], ['tall', 4, 0.7, 1.15], ['poppy', 0.7, 0.5, 0.65], ['sage', 0.7, 0.45, 0.6], ['lavender', 0.35, 0.5, 0.7]],
  [['grass', 6, 0.5, 0.85], ['fern', 2.6, 0.8, 1.4], ['heather', 0.6, 0.45, 0.6]], [['grass', 7, 0.5, 0.8], ['fern', 1.4, 0.7, 1.2], ['heather', 0.8, 0.45, 0.6], ['blue', 0.4, 0.4, 0.5]], [['grass', 8, 0.4, 0.7], ['heather', 0.8, 0.4, 0.55], ['yellow', 0.6, 0.4, 0.5], ['daisy', 0.6, 0.35, 0.5]], [['grass', 1, 0.4, 0.6]]];
const FIELD = { 1: 'wheat', 3: 'lavender', 4: 'poppy', 5: 'rose' };

export function createFlora({ scene, renderer, atlas, leafMat, grassMat, rockMat, quality }) {
  const rad = { tree: 80, small: 60, grass: 40 };
  const G = {
    tree_oak: broad('oak', 9.5, [[0, 6.3, 0, 2.9, 0.78], [2.2, 5.4, 0.7, 2.1], [-1.9, 5.6, 1.1, 2.1], [0.2, 5.2, -2.1, 2.1], [0.3, 8.0, 0.2, 1.9]], 0.42, BROWN, 92, 2.3, 3),
    tree_beech: broad('beech', 12, [[0, 7.6, 0, 2.5, 1.05], [1.4, 6.1, 1.0, 1.9], [-1.5, 6.4, -0.6, 1.9], [0.1, 10.2, 0, 1.9, 1.1]], 0.36, GREY, 84, 2.2, 7, 0.25),
    tree_birch: broad('birch', 10, [[0, 6.6, 0, 1.55, 1.35], [0.8, 5.2, 0.4, 1.2, 1.1], [-0.7, 5.6, -0.5, 1.2, 1.1], [0, 8.6, 0, 1.15, 1.2]], 0.2, WHITE, 64, 1.75, 12, 0.5),
    tree_pine: conifer('pine', 12.5, 3.1, 9, 8, 0.1, 5.2, 0.34, [1.35, 0.85, 0.55], 21, 1), tree_spruce: conifer('spruce', 14.5, 3.7, 15, 9, 0.5, 1.3, 0.34, DARK, 33), tree_dead: dead(9),
    branch: branchGeo(), bush_berry: bushGeo('berry', 1.7, 1.35, 7, 5), herb_rose: bushGeo('rose', 1.5, 1.2, 6, 8), mushroom: cross('mushroom', 0.55, 0.5, 3, 2), herb_sage: cross('sage', 0.75, 0.75, 4, 3), herb_edelweiss: cross('edelweiss', 0.6, 0.55, 4, 4), reed: cross('reed', 1.9, 2.5, 4, 6), fish_spot: fishGeo(), stump: stumpGeo(),
    rock: rockGeo('rock', 4), flint: rockGeo('flint', 5), salt: rockGeo('salt', 6), copper_vein: rockGeo('copper_vein', 7), iron_vein: rockGeo('iron_vein', 8), silver_vein: rockGeo('silver_vein', 9), obsidian_vein: rockGeo('obsidian_vein', 10),
  };
  const isRock = new Set(['rock', 'flint', 'salt', 'copper_vein', 'iron_vein', 'silver_vein', 'obsidian_vein']), M = {};
  const mk = (t, cap) => { const g = G[t], m = new THREE.InstancedMesh(g, isRock.has(t) ? rockMat : leafMat, cap), a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); g.setAttribute('aInst', a); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = t.startsWith('tree') || isRock.has(t) || t.includes('bush') || t === 'herb_rose'; m.name = t; if (M[t]) { scene.remove(M[t]); M[t].dispose(); } scene.add(m); return M[t] = m; };
  for (const t in G) mk(t, t.startsWith('tree') ? 96 : 32);

  // ---- декоративни дървета там, където не се стига: извън границата и по урвите
  const decor = [], DC = 32, dgrid = new Map();
  { const R = rng(77), kinds = [0, 0, 0, 1, 0, 0, 3, 4];
    for (let z = -WORLD_D / 2 + 20; z < WORLD_D / 2 - 20; z += 13) for (let x = -WORLD_W / 2 + 20; x < WORLD_W / 2 - 20; x += 13) {
      const px = x + R() * 11, pz = z + R() * 11, u = R(), v = R(), s = R(); if (isSea(px, pz)) continue; const b = boundaryDist(px, pz); if (b < -520 || b > 0 && b < 4) continue;
      const f = forestAt(px, pz); if (u > f * 0.5 + (b < 0 ? 0.02 : 0)) continue; const y = heightRaw(px, pz); if (y > 88) continue;
      if (b >= 0) { const dx = (heightRaw(px + 3, pz) - heightRaw(px - 3, pz)) / 6, dz = (heightRaw(px, pz + 3) - heightRaw(px, pz - 3)) / 6, g = dx * dx + dz * dz; if (g < 1.5 || g > 4 || riverDist(px, pz) < 2 || roadDist(px, pz) < 3 || poiAt(px, pz)) continue; } else if (riverDist(px, pz) < 2) continue;
      const r = regionIndexAt(px, pz), t = y > 55 ? 4 : v < 0.65 ? kinds[r] : v < 0.85 ? (r === 7 ? 3 : r === 6 ? 4 : 2) : 1, n = { id: -1, type: TREES[t], x: px, y, z: pz, rot: s * TAU, scale: 0.8 + s * 0.5 }; decor.push(n); const k = Math.floor(px / DC) * 4096 + Math.floor(pz / DC); let c = dgrid.get(k); if (!c) dgrid.set(k, c = []); c.push(n);
    } }
  const decorNear = (x, z, r, out) => { for (let i = Math.floor((x - r) / DC); i <= Math.floor((x + r) / DC); i++) for (let j = Math.floor((z - r) / DC); j <= Math.floor((z + r) / DC); j++) { const c = dgrid.get(i * 4096 + j); if (c) for (const n of c) if ((n.x - x) ** 2 + (n.z - z) ** 2 < r * r) out.push(n); } return out; };

  // ---- импостори
  const imp = impostorAtlas(renderer, TREES.map((t) => G[t]), atlas), slot = new Map(), all = RESOURCE_NODES.filter((n) => n.type.startsWith('tree_')).concat(decor);
  const iP = new Float32Array(all.length * 4), iD = new Float32Array(all.length * 4); all.forEach((n, i) => { iP.set([n.x, n.y - 0.15, n.z, n.scale], i * 4); iD.set([TREES.indexOf(n.type), hash2(i, 3), 1, n.rot > Math.PI ? 1 : 0], i * 4); if (n.id >= 0) slot.set(n.id, i); });
  const ig = new THREE.InstancedBufferGeometry(); ig.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); ig.setIndex([0, 1, 2, 0, 2, 3]); ig.setAttribute('iP', new THREE.InstancedBufferAttribute(iP, 4)); const dAttr = new THREE.InstancedBufferAttribute(iD, 4); ig.setAttribute('iD', dAttr); ig.instanceCount = all.length;
  const im = new THREE.ShaderMaterial({ vertexShader: IMP_V, fragmentShader: IMP_F, side: THREE.DoubleSide, uniforms: { ...U, map: { value: imp.tex }, uNear: { value: new THREE.Vector4(0, 0, 0, 0) }, uSz: { value: imp.size.map((s) => new THREE.Vector2(...s)) } } }), iMesh = new THREE.Mesh(ig, im); iMesh.frustumCulled = false; iMesh.name = 'impostors'; scene.add(iMesh);

  // ---- близки модели
  const dead_ = new Set(), shakes = new Map(), falls = new Map(), mat = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), ax = new THREE.Vector3(); let cx = 1e9, cz = 1e9, dirty = true; const bins = {};
  function refill(x, z) {
    for (const t in M) (bins[t] ??= []).length = 0; const R = rad.tree, r2 = rad.small ** 2, L = decorNear(x, z, R, nodesNear(x, z, R));
    for (const n of L) { const tree = n.type.startsWith('tree_'); if (n.id >= 0 && dead_.has(n.id)) { if (tree) { bins.stump.push(n); if (falls.has(n.id)) bins[n.type].push(n); } continue; } if (!tree && (n.x - x) ** 2 + (n.z - z) ** 2 > r2) continue; bins[n.type].push(n); }
    for (const t in bins) { let m = M[t]; const b = bins[t]; if (b.length > m.instanceMatrix.count) m = mk(t, Math.ceil(b.length * 1.4)); const inst = m.geometry.attributes.aInst;
      for (let i = 0; i < b.length; i++) { const n = b[i], f = t !== 'stump' && falls.get(n.id); q.setFromAxisAngle(Y, n.rot); if (f) { const k = Math.min(1, (U.uTime.value - f.t) / 1.5); ax.set(Math.cos(f.a), 0, -Math.sin(f.a)); q.premultiply(q2.setFromAxisAngle(ax, k * k * 1.5)); }
        const sc = n.scale; p.set(n.x, n.y - (f ? Math.max(0, U.uTime.value - f.t - 2) * 1.5 : 0) - (isRock.has(t) ? 0.12 * sc : 0), n.z); s.set(sc, sc * (0.92 + 0.16 * hash2(n.x * 10 | 0, n.z * 10 | 0, 2)), sc); m.setMatrixAt(i, mat.compose(p, q, s)); inst.array[i * 2] = shakes.get(n.id) ?? -99; inst.array[i * 2 + 1] = hash2(n.x * 10 | 0, n.z * 10 | 0, 1); }
      m.count = b.length; m.visible = b.length > 0; m.instanceMatrix.needsUpdate = true; inst.needsUpdate = true; }
    im.uniforms.uNear.value.set(x, 0, z, R); cx = x; cz = z; dirty = false;
  }

  // ---- трева
  let grass = null; const tiles = new Map(), free = []; let per = 0;
  const cellId = Object.fromEntries(Object.keys(LEAF).map((k) => [k, LEAF[k]]));
  function mkGrass() {
    if (grass) { scene.remove(grass); grass.geometry.dispose(); grass = null; } tiles.clear(); free.length = 0; if (!per) return;
    const n = Math.ceil(Math.PI * (rad.grass + GT * 1.3) ** 2 / (GT * GT)) + 8, cap = n * per, g = new THREE.InstancedBufferGeometry(), P = [], N = [], T = [], I = [];
    for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2 + 0.3, c = Math.cos(a) * 0.62, s_ = Math.sin(a) * 0.62, b = P.length / 3; P.push(-c, -0.06, -s_, c, -0.06, s_, c * 1.1, 0.95, s_ * 1.1, -c * 1.1, 0.95, -s_ * 1.1); T.push(0, 0, 1, 0, 1, 1, 0, 1); N.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0); I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I);
    for (const a of ['iPos', 'iCol', 'iCell']) { const b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(a, b); } g.instanceCount = cap; for (let i = n - 1; i >= 0; i--) free.push(i);
    grass = new THREE.Mesh(g, grassMat); grass.frustumCulled = false; grass.receiveShadow = true; grass.name = 'grass'; scene.add(grass); grassMat.userData.rad ??= { value: new THREE.Vector2() }; grassMat.userData.rad.value.set(rad.grass * 0.72, rad.grass);
  }
  function fillTile(ti, tj, sl) {
    const A = grass.geometry.attributes, P = A.iPos.array, C = A.iCol.array, D = A.iCell.array, b = sl * per, x0 = ti * GT, z0 = tj * GT, R = rng((hash2(ti, tj, 4) * 4294967296) >>> 0); let n = 0;
    for (let i = 0; i < per; i++) {
      const x = x0 + R() * GT, z = z0 + R() * GT, u = R(), v = R(), w = R(); if (!inBounds(x, z)) continue; const y = heightAt(x, z); if (y < 0.5 || y > 84 + u * 11 || waterAt(x, z) > y - 0.1) continue;
      const g = groundAt(x, z, y); if (g.dirt > 0.3 + u * 0.3 || g.sand > 0.35 + u * 0.4) continue;
      const e = 1.1, dx = heightAt(x + e, z) - y, dz = heightAt(x, z + e) - y; if (dx * dx + dz * dz > 0.85) continue;
      let kind, lo = 0.8, hi = 1.1; const r = regionIndexAt(x, z);
      if (g.f === 2) continue; if (g.f && (g.f !== 4 || u < 0.6)) { kind = FIELD[g.f]; if (g.f === 3 || g.f === 5) { if (Math.abs(((x * 0.39 + z * 0.92) / 1.5) % 1) > 0.45) continue; lo = 0.7; hi = 0.95; } }
      else { const patch = noise2(x / 13, z / 13); if (patch < -0.55 + v * 0.2) continue; const F = FLOW[r]; let t = 0; for (const f of F) t += f[1] * (f[0] === 'grass' || f[0] === 'tall' ? 1 : Math.max(0, noise2(x / 17 + f[1] * 91, z / 17)) * 2.4); let k = v * t; for (const f of F) { k -= f[1] * (f[0] === 'grass' || f[0] === 'tall' ? 1 : Math.max(0, noise2(x / 17 + f[1] * 91, z / 17)) * 2.4); kind = f[0]; lo = f[2]; hi = f[3]; if (k <= 0) break; } if (g.forest > 0.5 && kind !== 'fern' && u < g.forest * 0.55) continue; }
      const c = cellId[kind], tint = kind === 'grass' || kind === 'tall', k = (b + n) * 4; P[k] = x; P[k + 1] = y; P[k + 2] = z; P[k + 3] = (lo + (hi - lo) * w) * (y > 70 ? 0.75 : 1);
      const j = 0.92 + u * 0.16; C[k] = g.c[0] * j; C[k + 1] = g.c[1] * j; C[k + 2] = g.c[2]; C[k + 3] = tint ? 0 : 1; D[k] = c[0]; D[k + 1] = c[1]; D[k + 2] = c[2]; D[k + 3] = c[3]; n++;
    }
    for (let k = (b + n) * 4; k < (b + per) * 4; k += 4) P[k + 3] = 0;
    for (const a of ['iPos', 'iCol', 'iCell']) { A[a].addUpdateRange(b * 4, per * 4); A[a].needsUpdate = true; }
  }
  const want = [];
  function updGrass(x, z, all_) {
    if (!grass) return; for (const a of ['iPos', 'iCol', 'iCell']) if (!grass.geometry.attributes[a].needsUpdate) grass.geometry.attributes[a].clearUpdateRanges?.();
    const ci = Math.floor(x / GT), cj = Math.floor(z / GT), n = Math.ceil(rad.grass / GT) + 1, lim = rad.grass + GT * 0.72;
    for (const [k, t] of tiles) if (Math.hypot((t.i + 0.5) * GT - x, (t.j + 0.5) * GT - z) > lim + GT * 0.35) { free.push(t.s); tiles.delete(k); const P = grass.geometry.attributes.iPos; for (let i = 0; i < per; i++) P.array[(t.s * per + i) * 4 + 3] = 0; P.addUpdateRange(t.s * per * 4, per * 4); P.needsUpdate = true; }
    want.length = 0; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = Math.hypot((ci + i + 0.5) * GT - x, (cj + j + 0.5) * GT - z); if (d < lim && !tiles.has((ci + i) * 65536 + cj + j)) want.push([d, ci + i, cj + j]); }
    if (!want.length) return; want.sort((a, b) => a[0] - b[0]); const t0 = performance.now(); for (const [, i, j] of want) { if (!free.length) break; const sl = free.pop(); tiles.set(i * 65536 + j, { i, j, s: sl }); fillTile(i, j, sl); if (!all_ && performance.now() - t0 > 2.5) break; }
  }

  const sph = new THREE.Sphere(), hit = new THREE.Vector3();
  function setQuality(qq) { Object.assign(rad, { low: { tree: 46, small: 40, grass: 0 }, medium: { tree: 72, small: 60, grass: 40 }, high: { tree: 112, small: 85, grass: 60 } }[qq]); per = { low: 0, medium: 150, high: 230 }[qq]; mkGrass(); dirty = true; }
  setQuality(quality);
  return {
    setQuality,
    update(cam, focus, first) {
      const t = U.uTime.value; for (const [id, f] of falls) { dirty = true; if (t - f.t > 3.4 || t < f.t) falls.delete(id); } for (const [id, h] of shakes) if (t - h > 2) shakes.delete(id);
      const mv = Math.hypot(focus.x - cx, focus.z - cz); if (mv > 5 || dirty) refill(focus.x, focus.z); updGrass(focus.x, focus.z, first || mv > 60);
    },
    setAlive(id, alive) { const n = RESOURCE_NODES[id]; if (!n) return; if (alive) { dead_.delete(id); falls.delete(id); } else if (!dead_.has(id)) { dead_.add(id); if (n.type.startsWith('tree_') && Math.hypot(n.x - cx, n.z - cz) < rad.tree) falls.set(id, { t: U.uTime.value, a: Math.atan2(n.x - U.uFocus.value.x, n.z - U.uFocus.value.z) + 0.3 }); } const i = slot.get(id); if (i !== undefined) { iD[i * 4 + 2] = alive ? 1 : 0; dAttr.needsUpdate = true; } dirty = true; },
    hit(id) { shakes.set(id, U.uTime.value); dirty = true; },
    pick(ray, max) { // груба сфера/капсула около всеки възел
      const o = ray.ray.origin, d = ray.ray.direction; let best = null, bd = max; for (const n of nodesNear(o.x + d.x * max * 0.5, o.z + d.z * max * 0.5, max * 0.6 + 2)) { if (dead_.has(n.id)) continue; const T = NODE_TYPES[n.type], tree = n.type.startsWith('tree_'), h = tree ? 5 * n.scale : T.radius ? 1.6 * n.scale : 0.8; for (let y = 0.4; y <= h; y += 1.1) { sph.center.set(n.x, n.y + y, n.z); sph.radius = tree ? 0.75 : Math.max(0.6, T.radius * n.scale * 1.05); if (ray.ray.intersectSphere(sph, hit)) { const q_ = hit.distanceTo(o); if (q_ < bd) { bd = q_; best = n; } break; } } } return best;
    },
    stats: () => ({ impostors: all.length, decor: decor.length, tris: Object.fromEntries(TREES.map((t) => [t, G[t].index.count / 3])) }),
  };
}
