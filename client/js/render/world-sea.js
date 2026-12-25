// Дъното: водорасли, морска трева, камъни с миди, морски звезди, рибки на пасажи, слънчеви лъчи и планктон. Строи се само около героя и само край вода.
import * as THREE from 'three';
import { heightAt, waterAt, poiAt } from '../../shared/world.js';
import { rng, hash2, noise2 } from '../../shared/noise.js';
import { U, ATMO_GLSL } from './world-atmo.js';
import { GB } from './world-geo.js';

const TAU = Math.PI * 2, CELL = 8;
const LIT = /* glsl */`uniform vec3 uLightDir, uLightCol, uAmb;`;
const END = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/** Растение: n ленти от по s дяла; широчината и огъването са в шейдъра. position = (страна -1..1, височина 0..1, лента 0..1). */
function ribbons(n, s) {
  const p = [], ix = []; for (let k = 0; k < n; k++) for (let j = 0; j <= s; j++) { const b = p.length / 3; p.push(-1, j / s, k / n, 1, j / s, k / n); if (j < s) ix.push(b, b + 1, b + 3, b, b + 3, b + 2); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
}
const WEED_V = /* glsl */`attribute vec4 iP, iK; uniform float uTime; varying vec3 vW, vN, vC; varying float vH;
void main(){ float k = position.z, h = position.y, r1 = fract(k * 7.13 + iK.y * 3.7), r2 = fract(k * 3.37 + iK.y * 9.1), a = (k + r1 * 0.12) * 6.2832 + iK.y * 6.2832; vec2 o = vec2(sin(a), cos(a)); float H = iP.w * (0.62 + 0.38 * r2), kelp = iK.x;
  float lean = mix(0.34, 0.16, kelp) * h * h * H; vec2 sway = vec2(sin(uTime * 0.9 + iP.x * 0.35 + h * 2.6 + r1 * 2.0), cos(uTime * 0.7 + iP.z * 0.31 + h * 2.2 + r2 * 2.0)) * h * h * H * mix(0.10, 0.17, kelp);
  float w = mix(0.022, 0.085, kelp) * (0.75 + 0.5 * r1) * sin(min(h * 1.06 + 0.10, 1.0) * 3.0) * (1.0 + kelp * 0.35 * sin(h * 26.0 + r1 * 6.0)); vec2 side = vec2(o.y, -o.x); float tw = h * 2.4 * (r1 - 0.5) + r2 * 6.28 * kelp; side = mat2(cos(tw), sin(tw), -sin(tw), cos(tw)) * side;
  vec3 p = iP.xyz + vec3(o.x * (mix(0.10, 0.07, kelp) * iK.z + lean) + sway.x + side.x * position.x * w, h * H - 0.05, o.y * (mix(0.10, 0.07, kelp) * iK.z + lean) + sway.y + side.y * position.x * w);
  vN = normalize(vec3(o.x * 0.5, 1.0, o.y * 0.5)); vH = h; vC = mix(mix(vec3(0.10, 0.20, 0.07), vec3(0.17, 0.15, 0.045), iK.w), vec3(0.20, 0.10, 0.07), step(0.86, iK.w)) * (0.8 + 0.5 * r1); vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
const WEED_F = /* glsl */`precision highp float; varying vec3 vW, vN, vC; varying float vH; ${LIT} ${ATMO_GLSL}
void main(){ vec3 c = vC * mix(0.45, 1.9, vH); vec3 l = uLightCol * (0.30 + 0.70 * max(dot(vN, uLightDir), 0.0) + 0.5 * pow(max(dot(normalize(vW - cameraPosition), uLightDir), 0.0), 3.0)) + uAmb * (0.5 + 0.5 * vH); gl_FragColor = vec4(atmoFog(c * l, vW, cameraPosition), 1.0);${END}`;
/** Рибка: тяло от седем обръча, опашка и перки; носът гледа към +z, дължина 1. */
function fishGeo() {
  const p = [], c = [], ix = [], R = [[0.5, 0.015, 0], [0.42, 0.085, 0.045], [0.24, 0.155, 0.08], [0.02, 0.165, 0.085], [-0.18, 0.10, 0.05], [-0.33, 0.04, 0.018]], n = 6;
  for (const [z, h, w] of R) for (let i = 0; i < n; i++) { const a = i / n * TAU; p.push(Math.sin(a) * Math.max(w, 0.004), Math.cos(a) * h, z); c.push(Math.cos(a)); }
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; ix.push(a, a + n, b, b, a + n, b + n); }
  const fin = (...v) => { const b = p.length / 3; for (const q of v) { p.push(...q); c.push(2); } for (let i = 1; i < v.length - 1; i++) ix.push(b, b + i, b + i + 1); };
  fin([0, 0, -0.3], [0, 0.17, -0.52], [0, 0.02, -0.44]); fin([0, 0, -0.3], [0, 0.02, -0.44], [0, -0.17, -0.52]); fin([0, 0.14, 0.12], [0, 0.24, -0.06], [0, 0.10, -0.14]); fin([0, -0.13, 0.05], [0, -0.21, -0.1], [0, -0.09, -0.14]);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(c, 1)); g.setIndex(ix); return g;
}
const FISH_V = /* glsl */`attribute vec4 iP, iK; attribute float aT; uniform float uTime; varying vec3 vW, vN, vC; varying float vT;
void main(){ float sp = 0.55 / iP.w * (0.8 + 0.4 * iK.y), ph = iK.x * 6.2832, a = uTime * sp * (iK.z > 0.5 ? 1.0 : -1.0) + ph * 0.16 + floor(iK.x * 3.0) * 0.3, r = iP.w * (0.72 + 0.28 * sin(ph * 3.0 + uTime * 0.21)), d = iK.z > 0.5 ? 1.0 : -1.0;
  vec3 c = iP.xyz + vec3(cos(a) * r, sin(uTime * 0.6 + ph) * 0.16 + (fract(iK.x * 5.3) - 0.5) * 0.55, sin(a) * r) + vec3(fract(iK.x * 9.7) - 0.5, 0.0, fract(iK.x * 13.1) - 0.5) * 0.6; vec2 f = vec2(-sin(a), cos(a)) * d; float L = iK.w;
  vec3 q = position * L; float w = sin(uTime * 9.0 + ph * 5.0 - position.z * 5.0) * 0.10 * L * smoothstep(0.35, -0.5, position.z); q.x += w; vec3 s = vec3(f.y, 0.0, -f.x), F = vec3(f.x, 0.0, f.y);
  vW = c + s * q.x + vec3(0.0, q.y, 0.0) + F * q.z; vN = normalize(s * sign(position.x) * 0.8 + vec3(0.0, aT > 1.5 ? 0.3 : aT, 0.0)); vT = aT; float k = fract(iK.y * 7.7); vC = k < 0.45 ? vec3(0.34, 0.42, 0.46) : k < 0.75 ? vec3(0.52, 0.36, 0.10) : vec3(0.40, 0.16, 0.10); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`;
const FISH_F = /* glsl */`precision highp float; varying vec3 vW, vN, vC; varying float vT; ${LIT} ${ATMO_GLSL}
void main(){ vec3 n = normalize(vN), V = normalize(cameraPosition - vW); vec3 c = vT > 1.5 ? vC * 0.8 : mix(vec3(0.62, 0.66, 0.64), vC * 0.55, smoothstep(-0.35, 0.75, vT)); c = mix(c, c * 1.5, smoothstep(0.12, 0.0, abs(vT - 0.15))); float sp = pow(max(dot(n, normalize(V + uLightDir)), 0.0), 24.0);
  gl_FragColor = vec4(atmoFog(c * (uLightCol * (0.35 + 0.65 * max(n.y, 0.0)) + uAmb) + uLightCol * sp * 0.5, vW, cameraPosition), 1.0);${END}`;
/** Лъчи: ленти от повърхността надолу по посока на светлината, неподвижни в света. */
const RAY_V = /* glsl */`attribute float aI; uniform float uTime; uniform vec3 uCam, uLightDir; uniform vec4 uSea; varying vec2 vU; varying float vA;
void main(){ vec2 h = fract(vec2(aI * 0.7549, aI * 0.5698) + 0.13), B = vec2(26.0); vec2 o = uCam.xz + mod(h * B - uCam.xz, B) - B * 0.5; vec3 L = normalize(vec3(uLightDir.x, max(uLightDir.y, 0.55) * 1.3, uLightDir.z)); vec3 top = vec3(o.x, uSea.y, o.y); float len = 13.0; vec3 p = top - L * (len * (1.0 - position.y));
  vec3 s = normalize(cross(L, uCam - p)); float w = mix(0.75, 0.32, position.y) * (0.7 + fract(aI * 3.3)); p += s * position.x * w; vU = position.xy; float d = distance(o, uCam.xz); vA = (0.45 + 0.55 * sin(uTime * (0.35 + fract(aI * 1.7) * 0.4) + aI * 2.4)) * smoothstep(13.0, 8.0, d) * smoothstep(0.6, 3.0, d); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
const RAY_F = `precision highp float; varying vec2 vU; varying float vA; uniform vec3 uSeaCol, uLightCol; uniform float uGain; void main(){ float a = (1.0 - vU.x * vU.x); a = a * a * smoothstep(0.0, 0.75, vU.y) * smoothstep(1.0, 0.93, vU.y) * max(vA, 0.0); gl_FragColor = vec4((uSeaCol * 0.8 + uLightCol * vec3(0.05, 0.11, 0.10)) * a * uGain, 1.0);${END}`;

export function createSeabed({ scene, noiseTex }) {
  const uni = { ...U, uNoise: { value: noiseTex } }, group = [], batch = (geo, v, f, cap, name, o = {}) => {
    for (const a of ['iP', 'iK']) { const b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(a, b); } geo.instanceCount = 0;
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms: uni, side: THREE.DoubleSide, ...o })); m.frustumCulled = false; m.visible = false; m.name = 'x_sea_' + name; scene.add(m); group.push(m); return m;
  };
  const weed = batch(ribbons(9, 6), WEED_V, WEED_F, 420, 'weed'), fish = batch(fishGeo(), FISH_V, FISH_F, 110, 'fish');
  // лъчи и планктон
  const rp = [], ri = [], ra = []; for (let i = 0; i < 26; i++) { const b = i * 4; rp.push(-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0); ra.push(i, i, i, i); ri.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('aI', new THREE.Float32BufferAttribute(ra, 1)); rg.setIndex(ri);
  const rays = new THREE.Mesh(rg, new THREE.ShaderMaterial({ vertexShader: RAY_V, fragmentShader: RAY_F, uniforms: { ...uni, uGain: { value: 0.45 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); rays.frustumCulled = false; rays.renderOrder = 6; rays.visible = false; rays.name = 'x_sea_rays'; scene.add(rays);
  const R0 = rng(41), dp = new Float32Array(260 * 3); for (let i = 0; i < dp.length; i++) dp[i] = R0(); const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: uni, vertexShader: 'uniform float uTime; uniform vec3 uCam; uniform vec4 uSea; varying float vA; void main(){ vec3 B = vec3(16.0, 9.0, 16.0), q = position * B; q += vec3(sin(uTime * 0.21 + position.y * 40.0), sin(uTime * 0.3 + position.x * 50.0) * 0.5 + uTime * 0.05, cos(uTime * 0.17 + position.z * 45.0)) * 0.7; vec3 w = uCam + mod(q - uCam, B) - B * 0.5; vec4 p = viewMatrix * vec4(w, 1.0); vA = smoothstep(8.0, 4.0, -p.z) * smoothstep(0.3, 1.2, -p.z) * step(w.y, uSea.y) * (0.35 + 0.65 * fract(position.x * 77.0)); gl_Position = projectionMatrix * p; gl_PointSize = clamp((10.0 + 12.0 * fract(position.z * 31.0)) / -p.z, 1.0, 9.0); }',
    fragmentShader: `precision highp float; varying float vA; uniform vec3 uSeaCol; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.15, d) * vA * 0.42; if (a < 0.01) discard; gl_FragColor = vec4(uSeaCol * 2.4 + 0.03, a);${END}` })); dust.frustumCulled = false; dust.renderOrder = 7; dust.visible = false; dust.name = 'x_sea_dust'; scene.add(dust);

  // камъни с миди и водорасли; миди и морски звезди
  let rock = null, bits = null, mat = null; const CAPR = 140, CAPB = 170;
  const star = (g, x, z, s, col, a0) => { g.push(x, 0.03, z, a0, 0, 0, s); g.mat('plaster', col, 0.05, 1); const b = g.vert(0, 0.16, 0, 0, 1, 0, 0, 0, 1.15); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, r = i & 1 ? 0.34 : 1; g.vert(Math.sin(a) * r, i & 1 ? 0.03 : 0.02, Math.cos(a) * r, Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5, r, a, i & 1 ? 0.7 : 0.95); } for (let i = 0; i < 10; i++) g.i.push(b, b + 1 + i, b + 1 + (i + 1) % 10); g.pop(); };
  const shell = (g, x, z, s, col, ry) => { g.push(x, 0.02, z, ry, -0.35, 0, s); const n = 8; for (const [k, c] of [[1, col], [0.72, '#fff2e0']]) { g.mat('plaster', c, 0.03, 1); const y = k < 1 ? 0.07 : 0, b = g.vert(0, y + 0.1, -0.4, 0, 1, 0, 0, 0, 0.8); for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * 2.5; g.vert(Math.sin(a) * k, y + (i & 1 ? 0.24 : 0.15), Math.cos(a) * k - 0.4 + (1 - k) * 0.2, Math.sin(a) * 0.4, 1, 0.3, 0, 0, i & 1 ? 1.1 : 0.72); } for (let i = 0; i < n; i++) g.i.push(b, b + 1 + i, b + 2 + i); } g.pop(); };
  function build() {
    for (const m of [rock, bits]) if (m) { scene.remove(m); m.geometry.dispose(); m.dispose(); } const R = rng(5), mk = (g, cap, name) => { const o = g.build(); o.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(cap * 2).map((_, i) => (i & 1 ? 0.4 + (i * 0.309) % 0.5 : -99)), 2)); const m = new THREE.InstancedMesh(o, mat, cap); m.frustumCulled = false; m.count = 0; m.visible = false; m.receiveShadow = true; m.name = 'x_sea_' + name; scene.add(m); return m; };
    { const g = new GB(); g.mat('rockface', '#a8b0a4', 0, 0.35).rock(0.8, 0.55, 0.66, R, { y: 0.2, det: 1, wob: 0.34, ao: 0.6 }).rock(0.45, 0.32, 0.4, R, { x: 0.78, z: 0.25, y: 0.1, det: 1, wob: 0.34, ao: 0.6 }).rock(0.26, 0.18, 0.3, R, { x: -0.72, z: 0.42, y: 0.06, det: 0, ao: 0.6 }); g.mat('turf', '#8fb070', 0, 0.5).rock(0.6, 0.16, 0.5, R, { y: 0.6, x: -0.06, det: 1, wob: 0.4, ao: 0.8 });
      for (let i = 0; i < 16; i++) { const a = 0.4 + R() * 2.4, r = 0.66 + R() * 0.1; g.push(Math.sin(a) * r, 0.18 + R() * 0.28, Math.cos(a) * r * 0.86, a, 0.6 + R() * 0.6); g.mat('marble', i % 3 ? '#26303e' : '#3a4454', 0, 1).box(0.055, 0.12, 0.05, 0, 0, 0, { t: 0.45 }); g.pop(); } rock = mk(g, CAPR, 'rock'); }
    { const g = new GB(); star(g, 0, 0, 0.17, '#e8703a', 0.3); shell(g, 0.42, 0.2, 0.1, '#e8b090', 0.7); shell(g, 0.55, -0.12, 0.075, '#c8d0d8', 2.4); shell(g, -0.4, 0.3, 0.085, '#f0d8a8', 4); for (let i = 0; i < 7; i++) { const a = R() * TAU, r = 0.3 + R() * 0.55, s = 0.03 + R() * 0.05; g.mat('rockface', ['#d8d0c0', '#a8a49c', '#887c70'][i % 3], 0, 0.8).rock(s * 1.4, s, s, R, { x: Math.sin(a) * r, z: Math.cos(a) * r, y: s * 0.4, det: 0 }); } bits = mk(g, CAPB, 'bits'); }
  }
  // ---- подреждане по клетки от 8 м
  const cells = new Map(); let rad = 30, dens = 1, cx = 1e9, cz = 1e9, any = false, rank = 1;
  function cell(i, j) {
    const key = i * 65536 + j; let o = cells.get(key); if (o !== undefined) return o; if (cells.size > 1500) cells.clear();
    const x0 = i * CELL, z0 = j * CELL, mx = x0 + CELL / 2, mz = z0 + CELL / 2; let wet = false; for (const [a, b] of [[4, 4], [1, 1], [7, 1], [1, 7], [7, 7]]) if (waterAt(x0 + a, z0 + b) > -1e3) { wet = true; break; }
    if (!wet) { cells.set(key, null); return null; } o = { weed: [], rock: [], bits: [], fish: [] }; cells.set(key, o); const R = rng((hash2(i, j, 57) * 4294967296) >>> 0), patch = noise2(mx / 19, mz / 19) * 0.5 + 0.5, stony = noise2(mx / 27 + 40, mz / 27) * 0.5 + 0.5, town = !!poiAt(mx, mz);
    const at = () => { const x = x0 + R() * CELL, z = z0 + R() * CELL, w = waterAt(x, z); if (w < -1e3) return null; const y = heightAt(x, z), d = w - y; return d > 0.55 ? { x, y, z, d, w } : null; };
    const nW = Math.round(1 + patch * patch * 9); for (let n = 0; n < nW; n++) { const p = at(), u = R(), v = R(), t = R(); if (!p) continue; const kelp = p.d > 2.2 && u < 0.38 + patch * 0.35 ? 1 : 0; o.weed.push([p.x, p.y, p.z, kelp ? Math.min(p.d - 0.5, 1.1 + v * 2.4) : Math.min(p.d * 0.6, 0.35 + v * 0.5), kelp, t, kelp ? 1 : 1.5, R()]); }
    const nR = Math.round(stony * stony * 4.2); for (let n = 0; n < nR; n++) { const p = at(), u = R(), v = R(); if (p) { const s = Math.min(0.4 + u * u * 1.5, p.d * 0.55); o.rock.push([p.x, p.y - 0.06 * s, p.z, s, v * TAU]); } }
    for (let n = 0; n < 2; n++) { const p = at(), u = R(), v = R(); if (p && u < 0.72) o.bits.push([p.x, p.y, p.z, 0.85 + u * 0.7, v * TAU]); }
    if (R() < 0.34 && !town) { const p = at(), r = 1.3 + R() * 1.9, n = 5 + Math.floor(R() * 7), k = R(), dir = R(), L = 0.16 + R() * 0.16; if (p && p.d > 1.7) { let fl = -1e9, wl = p.w; for (let q = 0; q < 6; q++) { const X = p.x + Math.sin(q * 1.047) * (r + 0.7), Z = p.z + Math.cos(q * 1.047) * (r + 0.7), w = waterAt(X, Z); wl = Math.min(wl, w); fl = Math.max(fl, heightAt(X, Z)); } if (wl > -1e3 && wl - fl > 1.35) { const y = fl + 0.6 + R() * Math.max(0, wl - fl - 1.35); for (let q = 0; q < n; q++) o.fish.push([p.x, y, p.z, r, (q + R() * 0.6) / n, k, dir, L * (0.8 + R() * 0.4)]); } } }
    return o;
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Q2 = new THREE.Quaternion(), list = [];
  function refill(x, z) {
    cx = x; cz = z; const n = Math.ceil(rad / CELL), ci = Math.floor(x / CELL), cj = Math.floor(z / CELL); list.length = 0; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = Math.hypot((ci + i + 0.5) * CELL - x, (cj + j + 0.5) * CELL - z); if (d < rad + 4) { const o = cell(ci + i, cj + j); if (o) list.push([d, o]); } }
    any = list.length > 0; if (!any) return; list.sort((a, b) => a[0] - b[0]);
    for (const [m, k] of [[weed, 'weed'], [fish, 'fish']]) { const A = m.geometry.attributes, cap = A.iP.count; let c = 0; for (const [, o] of list) { const L = o[k], e = Math.ceil(L.length * dens); for (let i = 0; i < e && c < cap; i++, c++) for (let q = 0; q < 4; q++) { A.iP.array[c * 4 + q] = L[i][q]; A.iK.array[c * 4 + q] = L[i][4 + q]; } } m.geometry.instanceCount = c; A.iP.needsUpdate = A.iK.needsUpdate = true; }
    for (const [m, k, cap, tilt] of [[rock, 'rock', CAPR, 0], [bits, 'bits', CAPB, 1]]) { let c = 0; for (const [, o] of list) for (const v of o[k]) { if (c >= cap) break; Q.setFromAxisAngle(Y, v[4]); if (tilt) { N.set(heightAt(v[0] - 0.5, v[2]) - heightAt(v[0] + 0.5, v[2]), 1, heightAt(v[0], v[2] - 0.5) - heightAt(v[0], v[2] + 0.5)).normalize(); Q.premultiply(Q2.setFromUnitVectors(Y, N)); } m.setMatrixAt(c++, M.compose(P.set(v[0], v[1], v[2]), Q, S.setScalar(v[3]))); } m.count = c; m.instanceMatrix.needsUpdate = true; }
  }
  return {
    setQuality(q, mats) { rank = { low: 0, medium: 1, high: 2 }[q]; rays.material.uniforms.uGain.value = rank > 1 ? 0.45 : 0.13; rad = [22, 34, 44][rank]; dens = [0.5, 0.85, 1][rank]; mat = mats.rock; build(); cx = 1e9; },
    update(camera, focus, first) {
      const under = U.uSea.value.x > 0.5; if (Math.hypot(focus.x - cx, focus.z - cz) > 5 || first) refill(focus.x, focus.z);
      const on = any && (under || rank > 0); // отгоре, през плиткото, дъното се рисува от „Средно" нагоре
      weed.visible = on && weed.geometry.instanceCount > 0; fish.visible = on && fish.geometry.instanceCount > 0; rock.visible = on && rock.count > 0; bits.visible = under && bits.count > 0; dust.visible = under; rays.visible = under && rank > 0 && U.uLightDir.value.y > 0.05;
    },
    stats: () => ({ weed: weed.geometry.instanceCount, fish: fish.geometry.instanceCount, rock: rock.count, bits: bits.count }),
  };
}
