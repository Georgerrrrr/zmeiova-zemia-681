// Каменната глава отблизо: скалната кора над пещерата, гъбите, кристалите, подземното езеро и лъчът от дупката.
// Формата идва от shared/peshteri.js, същите числа ползват сървърът и движението. Светлината вътре се изчислява веднъж в малка карта, която четат всички материали (CAVE_LIGHT в world-atmo.js).
import * as THREE from 'three';
import { caveUnder, heightAt, heightFar } from '../../shared/world.js';
import { GLAVA, COVER, POOL, SKYLIGHT, caveAt } from '../../shared/peshteri.js';
import { noise2, rng, clamp, smooth } from '../../shared/noise.js';
import { GB } from './world-geo.js';
import { U, ATMO_GLSL } from './world-atmo.js';
import { tagVariants } from './hd-mats.js';
import { BUILD_LAYERS } from './world-tex.js';
import { groundAt } from './world-terrain.js';
import { isHigh, baseQuality } from '../core/quality.js';

const X0 = GLAVA.x - 100, Z0 = GLAVA.z - 64, W = 176, D = 136, SKY = 1e3, TAU = Math.PI * 2;
const ROCK = BUILD_LAYERS.indexOf('rockface');

/** Кората: извлича повърхността на твърдото от поле на разстоянията („surface nets“). */
function shellGeo(S) {
  const nx = Math.ceil(W / S) + 1, nz = Math.ceil(D / S) + 1, Y0 = -2.5, ny = Math.ceil(56 / S), N = nx * nz, F = new Float32Array(N * ny).fill(NaN);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = X0 + i * S, z = Z0 + k * S, c = caveAt(x, z); if (!c || c.d > COVER + S) continue; const d = c.d, q = k * nx + i, u = caveUnder(x, z, COVER + S), top = (u && u.top < SKY ? u.top : heightFar(x, z)) - smooth(6.1, COVER, d) * 0.9, roof = u && u.roof < SKY ? u.roof : SKY;
    
    for (let j = 0; j < ny; j++) { const y = Y0 + j * S, w = d - (0.75 + 0.55 * noise2(x / 4.6 + y / 3.7, z / 4.6 - y / 4.1) + 0.3 * noise2(x / 1.9 - y / 1.7, z / 1.9 + y / 1.5)) * smooth(0, 2.5, y - 2); F[j * N + q] = clamp(Math.min(top - y, Math.max(w, y - roof)), -2, 2); }
  }
  const id = new Int32Array(N * ny).fill(-1), P = [], E = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b]);
  const at = (i, j, k) => F[j * N + k * nx + i], v = new Float32Array(8);
  for (let j = 0; j < ny - 1; j++) for (let k = 0; k < nz - 1; k++) for (let i = 0; i < nx - 1; i++) {
    let m = 0, bad = false; for (let a = 0; a < 8; a++) { const f = v[a] = at(i + (a & 1), j + (a >> 1 & 1), k + (a >> 2)); if (f !== f) { bad = true; break; } if (f > 0) m |= 1 << a; } if (bad || !m || m === 255) continue;
    let x = 0, y = 0, z = 0, n = 0; for (const [a, b] of E) if (v[a] > 0 !== v[b] > 0) { const t = v[a] / (v[a] - v[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    id[j * N + k * nx + i] = P.length / 3; P.push(X0 + (i + x / n) * S, Y0 + (j + y / n) * S, Z0 + (k + z / n) * S);
  }
  const T = [], quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) T.push(a, c, b, a, d, c); else T.push(a, b, c, a, c, d); };
  for (let j = 1; j < ny - 1; j++) for (let k = 1; k < nz - 1; k++) for (let i = 1; i < nx - 1; i++) {
    const f = at(i, j, k); if (f !== f) continue; const s = f > 0, q = j * N + k * nx + i; let g;
    if ((g = at(i + 1, j, k)) === g && g > 0 !== s) quad(id[q - N - nx], id[q - nx], id[q], id[q - N], !s); // лице по x
    if ((g = at(i, j + 1, k)) === g && g > 0 !== s) quad(id[q - 1 - nx], id[q - 1], id[q], id[q - nx], !s);
    if ((g = at(i, j, k + 1)) === g && g > 0 !== s) quad(id[q - 1 - N], id[q - N], id[q], id[q - 1], !s);
  }
  let nT = T.length / 3; // гладки нормали, смесени с тези на стените; тревата е само по равното отгоре
  const G = new Float32Array(P.length), fn = new Float32Array(T.length);
  for (let t = 0; t < nT; t++) { const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...n) || 1; for (let q = 0; q < 3; q++) { G[a + q] += n[q]; G[b + q] += n[q]; G[c + q] += n[q]; fn[t * 3 + q] = n[q] / l; } }
  const isOut = (t) => { const [a, b, c] = [T[t * 3] * 3, T[t * 3 + 1] * 3, T[t * 3 + 2] * 3], x = (P[a] + P[b] + P[c]) / 3, y = (P[a + 1] + P[b + 1] + P[c + 1]) / 3, z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3, q = caveAt(x, z); if (!q || q.d > 1.9) return true; const w = q.d - 0.6, u = caveUnder(x, z, COVER), top = u && u.top < SKY ? u.top : heightFar(x, z); return Math.abs(Math.max(w, y - (u && u.roof < SKY ? u.roof : SKY))) > Math.abs(top - y); }; // към кое е по-близо: небето или пещерата
  const crust = crustGeo(P, T, isOut); { let o = 0; for (let t = 0; t < nT; t++) if (!isOut(t)) { for (let q = 0; q < 3; q++) { T[o * 3 + q] = T[t * 3 + q]; fn[o * 3 + q] = fn[t * 3 + q]; } o++; } nT = o; }
  const pos = new Float32Array(nT * 9), nor = new Int8Array(nT * 12), col = new Uint8Array(nT * 12), lay = new Uint8Array(nT * 12), uv = new Float32Array(nT * 6), tc = new THREE.Color(), inn = new THREE.Color('#a59b88');
  for (let t = 0, o = 0; t < nT; t++) {
    for (let e = 0; e < 3; e++, o++) {
      const a = T[t * 3 + e] * 3, l = Math.hypot(G[a], G[a + 1], G[a + 2]) || 1; for (let q = 0; q < 3; q++) { pos[o * 3 + q] = P[a + q] - [GLAVA.x, 0, GLAVA.z][q]; nor[o * 4 + q] = 127 * clamp(G[a + q] / l * 0.7 + fn[t * 3 + q] * 0.3, -1, 1); }
      const n = noise2(P[a] / 9, P[a + 2] / 9 + P[a + 1] / 4), k = 1 + n * 0.2; tc.copy(inn); const s = (v) => clamp(Math.sqrt(v * k * 0.5) * 255, 0, 255); col[o * 4] = s(tc.r); col[o * 4 + 1] = s(tc.g); col[o * 4 + 2] = s(tc.b); col[o * 4 + 3] = 255;
      lay[o * 4] = ROCK; lay[o * 4 + 3] = 27; const fx = Math.abs(fn[t * 3]), fy = Math.abs(fn[t * 3 + 1]), fz = Math.abs(fn[t * 3 + 2]); uv[o * 2] = (fx > fy && fx > fz ? P[a + 2] : P[a]) * 0.14; uv[o * 2 + 1] = (fy >= fx && fy >= fz ? P[a + 2] : P[a + 1]) * 0.14; // на ниско качество няма триизмерна текстура
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aLay', new THREE.BufferAttribute(lay, 4, false)); g.computeBoundingSphere(); g.computeBoundingBox(); return { rock: g, crust };
}
/** Горната страна: със същия материал като земята, за да няма шев. */
function crustGeo(P, T, isOut) {
  const ix = new Map(), I = []; for (let t = 0; t < T.length / 3; t++) if (isOut(t)) for (let e = 0; e < 3; e++) { const a = T[t * 3 + e]; if (!ix.has(a)) ix.set(a, ix.size); I.push(ix.get(a)); }
  const n = ix.size, pos = new Float32Array(n * 3), mor = new Float32Array(n), nor = new Int8Array(n * 4), tint = new Uint8Array(n * 4), spl = new Uint8Array(n * 4);
  for (const [a, k] of ix) { const x = P[a * 3], y = P[a * 3 + 1], z = P[a * 3 + 2], dx = (heightFar(x + 1, z) - heightFar(x - 1, z)) / 2, dz = (heightFar(x, z + 1) - heightFar(x, z - 1)) / 2, s = 127 / Math.sqrt(1 + dx * dx + dz * dz), g = groundAt(x, z, y, false); pos[k * 3] = x - GLAVA.x; pos[k * 3 + 1] = mor[k] = y; pos[k * 3 + 2] = z - GLAVA.z; nor[k * 4] = -dx * s; nor[k * 4 + 1] = s; nor[k * 4 + 2] = -dz * s; for (let q = 0; q < 3; q++) tint[k * 4 + q] = clamp(g.c[q] * 255, 0, 255); spl[k * 4] = g.dirt * 255; spl[k * 4 + 1] = g.sand * 255; spl[k * 4 + 2] = g.forest * 255; }
  const g = new THREE.BufferGeometry(); g.setIndex(I); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aMorph', new THREE.BufferAttribute(mor, 1)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aTint', new THREE.BufferAttribute(tint, 4, true)); g.setAttribute('aSplat', new THREE.BufferAttribute(spl, 4, true)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}

const HUES = [['#35f0c4', [0.24, 0.84, 0.68]], ['#5ab4ff', [0.22, 0.6, 1]], ['#c07cff', [0.66, 0.34, 1]]];
/** Каквото расте вътре. Връща и светлините: [x, z, r, g, b, сила, обхват]. */
function props(low) {
  const g = new GB(), R = rng(68117), lamps = [], spots = [], free = (x, z, r) => spots.every((s) => Math.hypot(s[0] - x, s[1] - z) > r + s[2]);
  const shroom = (x, y, z, s, hue) => { const n = low ? 4 : 7; for (let i = 0; i < n; i++) { const a = i * 2.4 + s, r = Math.sqrt(i) * 0.3 * s, h = (1.05 - i * 0.12) * s * (0.8 + R() * 0.4), c = (0.42 - i * 0.04) * s; g.push(x + Math.sin(a) * r, y - 0.1, z + Math.cos(a) * r, 0, (R() - 0.5) * 0.35, (R() - 0.5) * 0.35);
    g.mat('plaster', '#d8efe4', 0.16, 1).cyl(0.09 * s, 0.05 * s, h, 6, 0, 0, 0, { cap: false }); g.mat('plaster', hue, 0.62, 1).lathe([[c * 0.5, h - c * 0.05], [c, h - c * 0.12], [c * 0.96, h + c * 0.1], [c * 0.62, h + c * 0.42], [c * 0.2, h + c * 0.56], [0.001, h + c * 0.58]], low ? 7 : 11); g.pop(); } };
  const crystal = (x, y, z, s, hue) => { for (let i = 0; i < 6; i++) { const a = i * 1.26 + R(), h = (0.8 + R()) * s; g.push(x, y - 0.1, z, a, i ? 0.5 : 0.08); g.mat('marble', hue, 0.4, 0.5).cyl(0.14 * s, 0.17 * s, h * 0.72, 6, 0, 0, 0, { flat: true, cap: false }).cyl(0.17 * s, 0.001, h * 0.28, 6, 0, h * 0.72, 0, { flat: true }); g.pop(); } };
  const spike = (x, y, z, r, h, up) => { g.push(x, y, z, R() * TAU, up ? 0 : Math.PI); g.mat('rockface', '#9a8f7c', 0, 0.26).lathe([[r * 1.5, -0.4], [r, h * 0.1], [r * 0.66, h * 0.32], [r * 0.4, h * 0.62], [r * 0.16, h * 0.88], [0.001, h]], low ? 6 : 9); g.pop(); };
  const giant = (px, pz, s, h) => { const x = GLAVA.x + px, z = GLAVA.z + pz; shroom(x, heightAt(x, z), z, s, HUES[h][0]); glow(x, z, h, 1.5, 15); spots.push([x, z, s * 0.9]); };
  const glow = (x, z, h, k, r) => lamps.push([x, z, ...HUES[h][1], k, r]);
  for (const a of [[-10, -13, 3.6, 0], [20, 6, 4.2, 1], [-3, 13, 2.8, 0], [21, -14, 3, 0], [-39, 21, 2.7, 0], [44, 26, 3, 2], [31, 30, 2.6, 2], [-29, -26, 2.2, 0]]) giant(...a);
  for (let t = 0, n = 0; t < 9000 && n < (low ? 80 : 150); t++) {
    const x = GLAVA.x - 54 + R() * 108, z = GLAVA.z - 46 + R() * 86, c = caveAt(x, z); if (!c || c.d > -0.35 || c.d < -2.3) continue; const u = caveUnder(x, z); if (!u || u.roof > SKY - 1) continue; const roof = u.roof, y = heightAt(x, z), k = R(), px = x - GLAVA.x, pz = z - GLAVA.z;
    if (!free(x, z, 1.5)) continue; const wet = y < POOL.level, zone = px > 24 && pz > 6 ? 2 : Math.hypot(px - POOL.x, pz - POOL.z) < 26 ? 1 : 0;
    if (wet) { if (k < 0.4) { spike(x, y, z, 0.4 + R() * 0.3, 2.2 + R() * 2, true); spots.push([x, z, 1.6]); n++; } continue; }
    if (k < 0.5) { const s = 0.7 + R() * R() * 2; shroom(x, y, z, s, HUES[zone][0]); glow(x, z, zone, 0.55 + s * 0.5, 5 + s * 2.4); spots.push([x, z, 1.3]); n++; }
    else if (k < 0.62) { crystal(x, y, z, 0.8 + R() * 0.7, HUES[zone === 2 ? 2 : 1][0]); glow(x, z, zone === 2 ? 2 : 1, 0.7, 6); spots.push([x, z, 1.5]); n++; }
    else if (roof - y > 4.4) { spike(x, y, z, 0.35 + R() * 0.35, 1.2 + R() * 2.2, true); spots.push([x, z, 1]); n++; }
  }
  for (let t = 0, n = 0; t < 4000 && n < (low ? 50 : 110); t++) { const x = GLAVA.x - 60 + R() * 118, z = GLAVA.z - 46 + R() * 92, u = caveUnder(x, z); if (!u || u.roof > SKY - 1 || u.d > -0.6) continue; const roof = u.roof, y = heightAt(x, z), h = roof - Math.max(y, POOL.level); if (h < 4) continue; spike(x, roof + 0.3, z, 0.2 + R() * 0.4, Math.min(h - 3, 0.9 + R() * h * 0.34), false); n++; }
  return { geo: g.build(), lamps };
}

/** Картата на светлината: ляво цвят и колко небе се вижда, дясно таван, вътре ли е, под. */
function lightMap(lamps) {
  const w = W, h = D, n = w * h, open = new Float32Array(n), ins = new Uint8Array(n), roof = new Float32Array(n), flo = new Float32Array(n), d = new Float32Array(n), q = [], out = new Float32Array(w * 2 * h * 4);
  for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) { const x = X0 + i + 0.5, z = Z0 + k + 0.5, c = caveAt(x, z), p = k * w + i; d[p] = c ? c.d : 99; if (!c || c.d > 0) continue; ins[p] = 1; const u = caveUnder(x, z); flo[p] = c.y; if (u && u.roof < SKY) roof[p] = u.roof; else { open[p] = 1; q.push(p); } }
  const dist = new Float32Array(n).fill(1e3); for (const p of q) dist[p] = 0;
  for (let a = 0; a < q.length; a++) { const p = q[a]; for (const o of [1, -1, w, -w]) { const r = p + o; if (ins[r] && dist[r] > dist[p] + 1) { dist[r] = dist[p] + 1; q.push(r); } } }
  const see = (x0, z0, x1, z1) => { for (let t = 1; t < 8; t++) if (d[(z0 + (z1 - z0) * t / 8 | 0) * w + (x0 + (x1 - x0) * t / 8 | 0)] > 0.8) return 0.12; return 1; };
  for (let p = 0; p < n; p++) { const i = p % w, k = p / w | 0, o = (k * w * 2 + i) * 4; if (d[p] > 4.5) continue; if (ins[p]) open[p] = Math.exp(-dist[p] / 6);
    for (const [lx, lz, r, g, b, I, L] of lamps) { const x = lx - X0, z = lz - Z0, e = (x - i) ** 2 + (z - k) ** 2; if (e > L * L * 5) continue; const f = I / (1 + e / (L * 0.42) ** 2) * see(x | 0, z | 0, i, k); out[o] += r * f; out[o + 1] += g * f; out[o + 2] += b * f; } }
  for (let s = 0; s < 5; s++) { const g = [open, roof, flo].map((A) => A.slice()), I = ins.slice(); for (let p = w; p < n - w; p++) if (!I[p]) { let c = 0, a = [0, 0, 0]; for (const o of [1, -1, w, -w]) if (I[p + o]) { c++; a[0] += g[0][p + o]; a[1] = Math.max(a[1], g[1][p + o]); a[2] += g[2][p + o]; } if (c) { ins[p] = 1; open[p] = a[0] / c; roof[p] = a[1]; flo[p] = a[2] / c; } } } // стените взимат стойностите от пода пред тях
  for (let p = 0; p < n; p++) { const o = ((p / w | 0) * w * 2 + p % w) * 4, m = o + w * 4; out[o + 3] = open[p]; out[m] = roof[p] || 60; out[m + 1] = smooth(4.2, 2.2, d[p]); out[m + 2] = flo[p]; }
  const H = new Uint16Array(out.length); for (let i = 0; i < H.length; i++) H[i] = THREE.DataUtils.toHalfFloat(out[i]); const t = new THREE.DataTexture(H, w * 2, h, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { tex: t, openAt: (x, z) => { const i = Math.floor(x - X0), k = Math.floor(z - Z0); return i < 0 || k < 0 || i >= w || k >= h ? 1 : open[k * w + i]; } };
}

const WV = 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
export function createCave({ scene, noiseTex, ground }) {
  let q = 'medium', mat = null, on = null, dark = 0;
  const cx = GLAVA.x + POOL.x, cz = GLAVA.z + POOL.z, u = { ...U, uNoise: { value: noiseTex }, uC: { value: new THREE.Vector3(cx, POOL.level, cz) } };
  function build() {
    const low = baseQuality(q) === 'low', { rock: shell, crust: cg } = shellGeo(low ? 1.45 : 1.05), P = props(low), L = lightMap(P.lamps), group = new THREE.Group(); group.name = 'cave';
    const rock = new THREE.Mesh(shell, mat), stuff = new THREE.Mesh(P.geo, mat); rock.position.set(GLAVA.x, 0, GLAVA.z); rock.castShadow = rock.receiveShadow = true; for (const m of [rock, stuff]) { tagVariants(m.geometry, isHigh(q)); m.updateMatrix(); m.matrixAutoUpdate = false; }
    const crust = new THREE.Mesh(cg, ground()); crust.position.copy(rock.position); crust.castShadow = crust.receiveShadow = true;
    const water = new THREE.Mesh(new THREE.CircleGeometry(POOL.r + 3.4, 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: WV, fragmentShader: `precision highp float; varying vec3 vP; uniform sampler2D uNoise; uniform vec3 uC, uAmb, uLightCol; ${ATMO_GLSL}
      void main(){ vec2 p = vP.xz; vec3 V = normalize(cameraPosition - vP); vec2 r = texture2D(uNoise, p * 0.11 + uTime * 0.012).rg + texture2D(uNoise, p * 0.23 - uTime * 0.017).gr - 1.0; vec3 n = normalize(vec3(r.x * 0.5, 1.0, r.y * 0.5)); float f = pow(1.0 - max(dot(n, V), 0.0), 3.0), e = distance(p, uC.xz);
        float c = pow(1.0 - abs(r.x - r.y), 14.0); vec3 day = uLightCol * 0.8 + uAmb; vec3 col = vec3(0.002, 0.018, 0.024) + vec3(0.03, 0.30, 0.29) * f * 0.6 + vec3(0.02, 0.24, 0.22) * c * 0.55 + day * (0.10 + f * 0.5 + c * 0.6) * smoothstep(7.0, 1.0, e);
        gl_FragColor = vec4(col, mix(0.62, 0.95, f));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); water.position.set(cx, POOL.level, cz); water.renderOrder = 3;
    // лъчът от дупката: светъл стълб с прашинки; през деня е слънчев, нощем лунен
    const top = heightFar(cx, cz) + 1, ray = new THREE.Mesh(new THREE.CylinderGeometry(SKYLIGHT.r * 0.8, SKYLIGHT.r * 1.5, top - POOL.level, 26, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...u, uT: { value: top } }, vertexShader: 'varying vec3 vP, vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `precision highp float; varying vec3 vP, vN; uniform sampler2D uNoise; uniform vec3 uC, uAmb, uLightCol; uniform float uTime, uT; void main(){ vec3 V = normalize(cameraPosition - vP); float e = pow(abs(dot(normalize(vN.xz), normalize(V.xz + 1e-4))), 2.4), h = (vP.y - uC.y) / (uT - uC.y), a = atan(vN.z, vN.x);
        float s = 0.55 + 0.9 * texture2D(uNoise, vec2(a * 0.31 + uTime * 0.004, 0.3)).r * texture2D(uNoise, vec2(a * 0.7, h * 0.16 - uTime * 0.006)).g * 2.0; gl_FragColor = vec4((uLightCol * 0.55 + uAmb * 0.35) * e * s * smoothstep(0.0, 0.16, h) * smoothstep(1.0, 0.45, h) * 0.24, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); ray.position.set(cx, (top + POOL.level) / 2, cz); ray.renderOrder = 7;
    // светещи спори във въздуха
    const n = low ? 160 : 420, R = rng(9), sp = new Float32Array(n * 3), sc = new Float32Array(n * 3); for (let i = 0, t = 0; i < n && t < 60000; t++) { const x = GLAVA.x - 56 + R() * 112, z = GLAVA.z - 46 + R() * 90, w = caveUnder(x, z); if (!w || w.d > -0.8) continue; const y = Math.max(heightAt(x, z), POOL.level), c = HUES[x - GLAVA.x > 24 ? 2 : R() < 0.75 ? 0 : 1][1]; sp.set([x, y + 0.4 + R() * 5, z], i * 3); sc.set(c, i * 3); i++; }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); dg.setAttribute('aC', new THREE.BufferAttribute(sc, 3));
    const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u, vertexShader: 'attribute vec3 aC; uniform float uTime; varying vec4 vC; void main(){ vec3 p = position; float s = p.x * 3.7 + p.z * 1.9; p += vec3(sin(uTime * 0.31 + s), sin(uTime * 0.23 + s * 1.7) * 0.8, cos(uTime * 0.27 + s)) * 0.8; vec4 m = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = clamp(70.0 / -m.z, 1.5, 11.0); vC = vec4(aC, (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 0.9 + s * 5.0), 2.0)) * smoothstep(45.0, 20.0, -m.z)); }', fragmentShader: 'varying vec4 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC.rgb * vC.a * pow(max(1.0 - d, 0.0), 2.0), 1.0); }' })); dust.frustumCulled = false; dust.renderOrder = 7;
    group.add(rock, crust, stuff, water, ray, dust); scene.add(group); U.uCave.value = L.tex; U.uCaveB.value.set(X0, Z0, 1 / W, 1 / D);
    return { group, rock, crust, stuff, water, ray, dust, L };
  }
  function drop() { if (!on) return; scene.remove(on.group); for (const m of on.group.children) { m.geometry.dispose(); if (m !== on.crust && m.material !== mat) m.material.dispose(); } on.L.tex.dispose(); on = null; }
  return {
    setQuality(nq, m) { const re = on && baseQuality(nq) !== baseQuality(q); q = nq; mat = m; if (re) drop(); if (on) for (const o of [on.rock, on.stuff]) { o.material = m; tagVariants(o.geometry, isHigh(q)); } },
    /** Връща колко тъмно е при героя, 0..1. */
    update(cam, foc, dt, first) {
      const d = Math.hypot(foc.x - GLAVA.x, foc.z - GLAVA.z); if (!on && d < 640) on = build(); if (!on) return dark = 0; on.group.visible = d < 760; on.crust.material = ground(); U.uCaveB.value.z = d < 760 ? 1 / W : 0;
      const w = caveUnder(foc.x, foc.z), inside = !!w && foc.y < w.roof, near = Math.hypot(cam.x - GLAVA.x, cam.z - GLAVA.z) < 100; on.water.visible = on.ray.visible = on.stuff.visible = near; on.dust.visible = near && cam.y < 24;
      const t = inside ? 1 - on.L.openAt(foc.x, foc.z) : 0; dark += (t - dark) * (first ? 1 : Math.min(1, dt * 5)); U.uCaveF.value.set(foc.x, foc.y + 1.6, foc.z, inside ? 1 : 0); return dark;
    }, stats: () => on && { shell: on.rock.geometry.attributes.position.count / 3, props: on.stuff.geometry.index.count / 3 },
  };
}
