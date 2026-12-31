// Змейските ребра отблизо: костите над лимана, прешлените по косата, гнездото и нощната светлина, която тича по гръбнака към Каменната глава.
// Местата и размерите идват от shared/rebra.js. Един общ модел и един материал с градовете, за да е евтино и на „ниско“.
import * as THREE from 'three';
import { heightAt } from '../../shared/world.js';
import { REBRA, RIBS, FALLEN, GNEZDO, ribAt, spineZ } from '../../shared/rebra.js';
import { POIS } from '../../shared/geo.js';
import { noise2, rng } from '../../shared/noise.js';
import { GB } from './world-geo.js';
import { U } from './world-atmo.js';
import { UDAR } from './world-udar.js';
import { tagVariants } from './hd-mats.js';
import { isHigh, baseQuality } from '../core/quality.js';

const TAU = Math.PI * 2, IVORY = '#fff3d6', OLD = '#e6d3a8', X = REBRA.x, Z = REBRA.z;
/** Кост по точки [x, y, z, r]: сплесната тръба с напречник n. flat = колко е плоска настрани (по оста a). */
function bone(g, pts, n, flat = 0.72) {
  const T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), side = new THREE.Vector3(1, 0, 0), N = new THREE.Vector3(), rows = []; let len = 0;
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); A.copy(side).addScaledVector(T, -side.dot(T)).normalize(); B.crossVectors(T, A); if (i) len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]);
    const row = []; for (let k = 0; k <= n; k++) { const w = k / n * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), r = p[3] * (1 + noise2(p[0] + i * 0.7, k % n * 1.7) * 0.1); N.copy(A).multiplyScalar(c * flat).addScaledVector(B, s).normalize(); row.push(g.vert(p[0] + (A.x * c + B.x * s * flat) * r, p[1] + (A.y * c + B.y * s * flat) * r, p[2] + (A.z * c + B.z * s * flat) * r, N.x, N.y, N.z, k / n * 2, len * 0.3, p[4] ?? 1)); } rows.push(row);
  });
  for (let i = 1; i < rows.length; i++) for (let k = 0; k < n; k++) { const a = rows[i - 1][k], b = rows[i - 1][k + 1], c = rows[i][k + 1], d = rows[i][k]; g.i.push(a, b, c, a, c, d); }
}
/** Гнездото: чаша топла пепел, оплетена от обгорели клони и кости. Подът стига до яйцата (render/entities-yaytse.js) и е там, където се стъпва. */
function nest(g, low, n) {
  const G = GNEZDO, R = rng(6816), x = G.x - X, z = G.z - Z; g.push(x, G.y, z);
  { const K = [0, 0.35, 0.7, 1.05, 1.4, 1.75, 2.1, 2.4, 2.62, 2.3, 1.2], hs = [-0.05, -0.05, -0.035, -0.01, -0.02, 0, 0.05, 0.16, 0.05, -0.75, -1.25], m = low ? 20 : 64, rows = K.map((r, j) => { const row = []; for (let i = 0; i <= m; i++) { const a = i / m * TAU, px = Math.sin(a) * r, pz = Math.cos(a) * r, q = noise2(px * 1.7 + 3, pz * 1.7), e = noise2(px * 5, pz * 5 + 8), top = j < 7, hot = top && j > 1 ? Math.max(0, e - 0.25) * 0.5 : 0;
    g.mat(top ? 'marble' : 'dirt', top ? (j < 3 ? '#c4c4c6' : j > 6 ? '#4b4038' : q > 0 ? '#94949a' : '#686870') : '#2c2421', hot, 0.9); const up = top ? 0.4 : 1; row.push(g.vert(px, hs[j] + (top && j ? q * 0.035 + e * 0.02 : 0), pz, Math.sin(a) * (up === 1 ? 0.8 : 0), j > 8 ? -0.6 : 1, Math.cos(a) * (up === 1 ? 0.8 : 0), px * 0.7, pz * 0.7)); } return row; });
    for (let j = 1; j < rows.length; j++) for (let i = 0; i < m; i++) g.i.push(rows[j - 1][i], rows[j][i], rows[j][i + 1], rows[j - 1][i], rows[j][i + 1], rows[j - 1][i + 1]); }
  // плетът: дъги по ръба, които минават една зад друга; откъм падналото ребро са ниски, за да се влиза
  const gap = (a) => Math.max(0, Math.cos(a - 0.1)) ** 6; for (let i = 0, c = low ? 46 : 120; i < c; i++) { const a0 = R() * TAU, arc = 0.45 + R() * 0.85, lay = R(), r0 = 2.36 + R() * 0.42 - lay * 0.05, y0 = -0.7 + lay * 1.15, ph = R() * 6, th = 0.045 + R() * 0.06, bo = R() < 0.16, pts = [], S = low ? 5 : 8;
    for (let k = 0; k <= S; k++) { const t = k / S, a = a0 + (t - 0.5) * arc, end = Math.abs(t - 0.5) * 2, r = r0 + 0.13 * Math.sin(ph + t * 7) + end ** 3 * 0.3, y = Math.min(y0 + 0.1 * Math.sin(ph * 2 + t * 6) + end ** 3 * 0.12 * (ph > 3 ? 1 : -1), 0.5 - 0.42 * gap(a)); pts.push([Math.sin(a) * r, y, Math.cos(a) * r, th * (1.1 - 0.6 * end) * (bo ? 1.25 : 1)]); }
    g.mat(bo ? 'marble' : 'bark', bo ? (R() < 0.5 ? IVORY : OLD) : ['#4a3a30', '#2a2220', '#6b513e', '#362b27'][(R() * 4) | 0], 0, 0.8); bone(g, pts, low ? 4 : 6, 0.95); }
  for (let i = 0; i < (low ? 14 : 34); i++) { const a = R() * TAU, r = 2.45 + R() * 0.2, l = 0.5 + R() * 0.8; if (gap(a) > 0.3) continue; const w = a + (R() - 0.5) * 1.6; g.mat('bark', R() < 0.5 ? '#2a2220' : '#54402f', 0, 0.8); bone(g, [[Math.sin(a) * r, -0.1, Math.cos(a) * r, 0.05], [Math.sin(a) * r + Math.sin(w) * l * 0.5, 0.25 + R() * 0.2, Math.cos(a) * r + Math.cos(w) * l * 0.5, 0.035], [Math.sin(a) * r + Math.sin(w) * l, 0.35 + R() * 0.45, Math.cos(a) * r + Math.cos(w) * l, 0.012]], 4, 1); }
  // извити кости около гнездото, като свита длан; личат отдалеч
  for (const [a, h] of [[1.25, 1.5], [1.95, 2.3], [2.65, 2.9], [3.35, 3.2], [4.05, 2.6], [4.75, 2.0], [5.3, 1.3]]) { const s = Math.sin(a), c = Math.cos(a), pts = [], w = (R() - 0.5) * 0.5; for (let k = 0; k <= (low ? 5 : 9); k++) { const t = k / (low ? 5 : 9), r = 2.55 + 0.62 * Math.sin(t * 2.3) - t * t * 1.0; pts.push([s * r + c * w * t, -0.9 + h * 1.15 * t, c * r - s * w * t, 0.17 * (1 - t * 0.86) * (0.8 + h * 0.13), 0.55 + 0.45 * t]); } g.mat('marble', R() < 0.4 ? OLD : IVORY, 0.05, 0.6); bone(g, pts, low ? 5 : 8, 0.8); }
  // люспи: едри, тъмночервени, по пепелта
  for (let i = 0; i < (low ? 18 : 46); i++) { const a = R() * TAU, r = 0.75 + R() * 1.6, k = 0.07 + R() * 0.1; g.push(Math.sin(a) * r, 0.045 + R() * 0.03, Math.cos(a) * r, R() * 6, (R() - 0.5) * 0.7, (R() - 0.5) * 0.7).mat('marble', ['#a8341e', '#6e1d18', '#c4682a'][(R() * 3) | 0], 0.08, 2); const P = [[0, 0.02, 1.3 * k], [0.72 * k, 0.012, 0.35 * k], [0.55 * k, 0, -0.7 * k], [0, 0.01, -0.95 * k], [-0.55 * k, 0, -0.7 * k], [-0.72 * k, 0.012, 0.35 * k]], M = [0, 0.045, 0]; for (let j = 0; j < 6; j++) g.tri(M, P[(j + 1) % 6], P[j], [1.25, 0.8, 0.8]).tri(M, P[j], P[(j + 1) % 6], [0.7, 0.6, 0.6]); g.pop(); }
  // черупки от предишни яйца: счупени чаши и парчета, отвътре светли
  const cup = (px, pz, yaw, tilt, k, col, a1) => { const m = low ? 7 : 12, prof = [[0.02, -0.2], [0.1, -0.17], [0.15, -0.08], [0.165, 0.02]], rows = [0, 1].map((side) => prof.map(([r, y], j) => { const row = []; g.mat('marble', side ? '#f3e7cc' : col, 0, 2); for (let i = 0; i <= m; i++) { const a = i / m * a1, q = side ? 0.9 : 1, jag = j === 3 ? 0.055 * (i % 2 ? 1 : -0.4) + 0.03 * Math.sin(i * 2.7) : 0; row.push(g.vert(Math.sin(a) * r * q, y * q + jag, Math.cos(a) * r * q, Math.sin(a) * (side ? -1 : 1), side ? 0.5 : -0.4, Math.cos(a) * (side ? -1 : 1), i / m, j / 3)); } return row; })); for (const side of [0, 1]) for (let j = 1; j < 4; j++) for (let i = 0; i < m; i++) { const [A, B, C, D] = [rows[side][j - 1][i], rows[side][j - 1][i + 1], rows[side][j][i + 1], rows[side][j][i]]; side ? g.i.push(A, C, B, A, D, C) : g.i.push(A, B, C, A, C, D); } };
  for (const [px, pz, yaw, tilt, k, col, a1] of [[-1.15, -1.0, 0.4, 0.5, 1.7, '#8f3a2a', TAU], [1.25, 0.85, 2.0, 1.2, 1.45, '#3e6a4c', TAU], [1.45, -0.75, 4.1, 2.2, 1.3, '#8f3a2a', 3.4], [-1.55, 0.5, 5.0, 2.6, 1.2, '#54708a', 2.6], [0.15, -1.55, 1.0, 1.9, 1.35, '#3e6a4c', 3.0], [-0.95, 1.25, 3.0, 2.4, 0.9, '#8f3a2a', 2.2]]) { g.push(px, 0.14 * k, pz, yaw, tilt, 0, k); cup(px, pz, yaw, tilt, k, col, a1); g.pop(); }
  // жарава под пепелта, най-гъста между яйцата и ръба
  for (let i = 0; i < (low ? 24 : 90); i++) { const c = i % 5, a = c * 1.31 + 0.7 + (R() - 0.5) * 0.75, r = 1.2 + c % 3 * 0.3 + (R() - 0.5) * 0.6, k = 0.018 + R() * 0.03, hot = R() < 0.62; g.mat('rockface', hot ? '#ff7a30' : '#2e2623', hot ? 0.85 : 0, 1).rock(k * 1.3, k, k, R, { x: Math.sin(a) * r, z: Math.cos(a) * r, y: 0.02, det: 0 }); }
  g.mat('marble', '#c89a3c', 0.05, 2).push(-1.35, 0.06, -0.25, 0.4, 0.25).cyl(0.085, 0.085, 0.02, 10, 0, 0, 0).cyl(0.045, 0.045, 0.03, 8, 0, 0.005, 0).pop(); g.pop(); // катарамата
}
/** Следи от нокти по падналото ребро: по три бразди, все по-дълбоки към гнездото. */
function clawMarks(g, F, dx, dz) {
  const R = rng(6817), L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L; g.mat('dirt', '#6b5a48', 0, 1); for (let i = 0; i < 9; i++) { const t = 0.12 + i * 0.098, s = i % 2 ? 0.34 : -0.34, l = 0.55 + t * 0.7; for (let k = -1; k <= 1; k++) { const p = (e, w) => { const q = t + (e * l + Math.abs(k) * -0.09) / L, o = s + k * (0.17 + e * 0.03) + w + Math.sin(e * 2 + i) * 0.04, r = F.w * 0.56 * (1 - q * 0.12); return [F.x + dx * q - uz * o - X, F.y0 + (F.y1 - F.y0) * q - r * 0.9 + r * Math.sqrt(Math.max(0, 1 - (o / r) ** 2)) * 1.03 + 0.012, F.z + dz * q + ux * o - Z]; }, w = 0.028 + 0.02 * t + R() * 0.008; for (let e = 0; e < 4; e++) { const a = e / 4, b = (e + 1) / 4, wa = w * Math.sin(a * 2.6 + 0.35), wb = w * Math.sin(b * 2.6 + 0.35), Q = [p(a, -wa), p(a, wa), p(b, wb), p(b, -wb)]; g.quad(...Q); g.quad(Q[1], Q[0], Q[3], Q[2]); } } }
}
function geo(low) {
  const g = new GB(), R = rng(6810), n = low ? 6 : 10, m = low ? 9 : 18;
  for (const b of RIBS) {
    const y0 = heightAt(b.x, b.z0) - 0.7; g.mat('marble', b.i % 3 ? IVORY : OLD, 0.05, 0.4);
    const pts = []; for (let i = 0; i <= m; i++) { const t = i / m * b.cut, [x, y, z] = ribAt(b, t); pts.push([x - X, y0 + y * (1 + 0.7 / b.h), z - Z, b.r * (i ? 1 : 1.7) * (1 - t * 0.68) * (i === 1 ? 1.2 : 1), 0.62 + 0.38 * Math.min(1, y / 2.5)]); }
    if (b.cut === 1) pts.push([pts[m][0], pts[m][1] - 0.08, pts[m][2] - b.s * 0.35, 0.02]); bone(g, pts, n);
    if (b.cut < 1) { const e = pts[m]; g.mat('marble', '#8f8466', 0, 0.6).cyl(b.r * 0.55, b.r * 0.28, 0.35, n, e[0], e[1] - 0.12, e[2], { flat: true }); } // счупеното
  }
  // прешлените: ниски, за да се върви по тях; настрани излизат израстъци
  const x0 = POIS.ongal.x;
  for (let u = 153; u < 256; u += 5.5) {
    const x = x0 + u, z = spineZ(x), y = heightAt(x, z), k = 0.7 + 0.5 * Math.sin((u - 150) / 108 * Math.PI), yaw = Math.atan2(spineZ(x + 1) - z, 1); g.push(x - X, y, z - Z, -yaw, 0, (R() - 0.5) * 0.08); g.mat('marble', R() < 0.4 ? OLD : IVORY, 0, 0.5);
    g.push(0, -0.62, 0, 0, 0, 0, 1.5 * k, 0.8, 1.55 * k).lathe([[1, 0], [1.06, 0.5], [0.92, 0.82], [0.62, 0.95], [0.001, 0.98]], low ? 8 : 14).pop();
    for (const s of [-1, 1]) bone(g, [[0, 0, s * 1.1 * k, 0.42 * k], [0.15, 0.06, s * 1.9 * k, 0.3 * k], [0.4, -0.1, s * 2.7 * k, 0.24 * k], [0.5, -0.5, s * 3.1 * k, 0.12 * k]], low ? 5 : 7); g.pop();
  }
  { // падналото ребро: горната му страна е там, където се стъпва
    const F = FALLEN, dx = F.x1 - F.x, dz = F.z1 - F.z, pts = []; g.mat('marble', IVORY, 0.05, 0.4); for (let i = -2; i <= m; i++) { const t = i / m, r = F.w * 0.56 * (1 - Math.max(0, t) * 0.12); pts.push([F.x + dx * t - X, F.y0 + (F.y1 - F.y0) * t - r * 0.9, F.z + dz * t - Z, r]); } bone(g, pts, n, 0.95);
    g.mat('marble', OLD, 0, 0.4); const e = [F.x1 - X, F.y1, F.z1 - Z]; for (const s of [-1, 1]) bone(g, [[e[0] + s * 2.6, -3, e[2] - 2.6, 0.75], [e[0] + s * 1.4, 1, e[2] - 1.7, 0.55], [e[0] + s * 0.4, F.y1 - 0.7, e[2] - 0.9, 0.42]], n); // стои на две кости от дъното
    clawMarks(g, F, dx, dz); nest(g, low, n);
  }
  return g.build();
}
/** Нощем прешлените светват един след друг към Главата, а по ребрата тръгват жилки: колкото по-близо до гнездото, толкова по-силни и по-топли. */
function trail() {
  const p = [], q = [], ix = [], nr = []; for (let u = 153; u < 256; u += 5.5) { const x = POIS.ongal.x + u, z = spineZ(x), y = heightAt(x, z) + 0.36, b = p.length / 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(x + i * 2.4, Math.max(y, 0.12), z - j * 2.4); q.push(i, j, (u - 153) / 103); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const near = (x) => 0.3 + 0.7 * Math.exp(-(((x - GNEZDO.x) / 34) ** 2)), vein = (at, m, k, ph) => { for (let i = 0; i <= m; i++) { const [c, r, T] = at(i / m), w = (0.055 + 0.05 * r) * (1 - i / m * 0.5), o = Math.sin(i * 0.9 + ph) * r * 0.42 + Math.sin(i * 2.3 + ph * 2) * r * 0.16, L = Math.hypot(T[1], T[2]) || 1, by = -T[2] / L, bz = T[1] / L; for (const e of [-1, 1]) for (const sd of [k]) { p.push(c[0] + sd * r * 0.8 * Math.sqrt(1 - (o / r) ** 2) + sd * 0.02, c[1] + by * (o + e * w), c[2] + bz * (o + e * w)); q.push(0, e, 2 + i / m); nr.push(near(c[0])); } if (i) { const b = p.length / 3; ix.push(b - 4, b - 3, b - 1, b - 4, b - 1, b - 2); } } };
  for (const v of p.keys()) if (v % 3 === 0) nr.push(0);
  for (const b of RIBS) { const y0 = heightAt(b.x, b.z0) - 0.7, P = (t) => { const [x, y, z] = ribAt(b, t); return [x, y0 + y * (1 + 0.7 / b.h), z]; }; for (const k of [-1, 1]) for (const ph of [b.i, b.i + 3.3]) vein((t) => { t = 0.05 + t * 0.85 * b.cut; const a = P(t - 0.02), c = P(t), d = P(t + 0.02); return [c, b.r * (1 - t * 0.68) * 1.04, [d[0] - a[0], d[1] - a[1], d[2] - a[2]]]; }, 16, k, ph); }
  { const F = FALLEN; for (const k of [-1, 1]) vein((t) => { const r = F.w * 0.56 * (1 - t * 0.12); return [[F.x + (F.x1 - F.x) * t, F.y0 + (F.y1 - F.y0) * t - r * 0.9, F.z + (F.z1 - F.z) * t], r * 1.18, [F.x1 - F.x, F.y1 - F.y0, F.z1 - F.z]]; }, 20, k, 1.7); }
  const g = new THREE.BufferGeometry(); g.setAttribute('aN', new THREE.Float32BufferAttribute(nr, 1)); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 3)); g.setIndex(ix);
  return new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: 'attribute vec3 aQ; attribute float aN; varying vec3 vQ; varying float vN, vP; uniform float uNight; ' + UDAR + 'void main(){ vP = udar(position.x); vQ = aQ; vN = aN; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); gl_Position.z -= 0.0006 * gl_Position.w; }',
    fragmentShader: `precision highp float; varying vec3 vQ; varying float vN, vP; uniform float uTime, uNight; uniform vec4 uPat; void main(){ float night = max(uNight, uPat.x * 0.85); if (vQ.z > 1.5) { float t = vQ.z - 2.0, e = 1.0 - abs(vQ.y), b = 0.55 + 0.45 * sin(uTime * 1.3 - t * 7.0), a = (e * e * 0.55 + smoothstep(0.55, 0.95, e) * 0.9) * (0.25 + 0.75 * b * b) * smoothstep(1.0, 0.7, t) * night; a *= mix(vN, 0.03 + 2.1 * vP, uPat.x); if (a < 0.004) discard;
      gl_FragColor = vec4(mix(vec3(0.10, 0.75, 0.62), vec3(1.0, 0.50, 0.16), smoothstep(0.55, 0.95, vN) * (1.0 - t * 0.6)) * a * 1.25, 1.0); } else { float r = length(vQ.xy), w = fract(uTime * 0.11 - vQ.z * 0.8), k = 0.1 + 0.6 * exp(-w * 5.0) * smoothstep(0.0, 0.04, w); k = mix(k, 0.03 + 1.1 * vP, uPat.x); float a = exp(-r * r * 4.5) * smoothstep(1.0, 0.7, r) * k * night; if (a < 0.004) discard; gl_FragColor = vec4(vec3(0.16, 0.78, 0.68) * a * 0.75, 1.0); }
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
}
export function createRebra({ scene }) {
  let q = 'medium', mat = null, on = null;
  const drop = () => { if (!on) return; scene.remove(on.group); on.bones.geometry.dispose(); on.glow.geometry.dispose(); on.glow.material.dispose(); on = null; };
  function build() {
    const group = new THREE.Group(), bones = new THREE.Mesh(geo(baseQuality(q) === 'low'), mat), glow = trail(); group.name = 'rebra'; bones.position.set(X, 0, Z); bones.castShadow = bones.receiveShadow = true; tagVariants(bones.geometry, isHigh(q)); glow.renderOrder = 6;
    for (const o of [bones, glow]) { o.updateMatrix(); o.matrixAutoUpdate = false; } group.add(bones, glow); scene.add(group); return { group, bones, glow };
  }
  return {
    setQuality(nq, m) { const re = on && baseQuality(nq) !== baseQuality(q); q = nq; mat = m; if (re) drop(); if (on) { on.bones.material = m; tagVariants(on.bones.geometry, isHigh(q)); } },
    update(foc) { const d = Math.hypot(foc.x - X, foc.z - Z); if (!on && d < 700) on = build(); if (!on) return; on.group.visible = d < 820; on.glow.visible = d < 420 && (U.uNight.value > 0.02 || U.uPat.value.x > 0.01); },
  };
}
