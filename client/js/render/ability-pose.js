/**
 * Пози на уменията: няколко ключови пози → гладък клип във формата на записаните (anim.bin), изпечен при първа употреба.
 * Така движението минава през същото смесване: долната част тича, прекъсването избледнява, следата следва острието.
 * Осите са на модела: +x наляво, +y нагоре, +z напред. Ръцете и оръжието се задават спрямо гърдите, стъпалата спрямо земята.
 */
import * as THREE from 'three';
import { Pose, clips } from './models-rig.js';
import { humanDef } from './models-human.js';
import { legsTo } from './entities-gait.js';

const D = Math.PI / 180, FPS = 48, V = THREE.Vector3, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
/** Готовност: оттук тръгва и тук се връща всеки канал, който умението не задава. */
const REST = { r: [0, -0.05, 0], h: [3, -14, 0], s: [5, -4, 0], n: [0, 0, 0], R: [-0.27, -0.20, 0.22], W: [0.10, 0.80, 0.55], P: [-0.6, -0.8, -0.35], L: [0.25, -0.14, 0.24], Q: [0.6, -0.8, -0.35], V: [-0.10, 0.75, 0.6], N: [0.5, 0.25, 0.8], T: [0, 0, 0], a: [0.13, 0.24, 8, 0, 0], b: [-0.15, -0.06, -38, 0, 0], g: [0] };
/*
  r място на таза; h таз, s гръб, n глава (градуси: навеждане, завъртане, накланяне);
  R/L ръце; P/Q накъде сочат лактите; W/V посока на оръжието в дясната/лявата; N накъде гледа гърбът на лявата длан (и щитът);
  T [сила, 0, 0] лявата държи дръжката; a/b ляво/дясно стъпало: x, z, завъртане, височина, наклон; g [1] = празна дясна длан.
*/
const CH = Object.keys(REST);
/** Монотонен кубичен сплайн: минава през ключовете без люлеене след тях. */
function track(keys, k) {
  const K = keys.filter((q) => q[1][k]).map((q) => [q[0], q[1][k]]), d0 = REST[k], n = d0.length; if (!K.length) return () => d0; if (K[0][0] > 0) K.unshift([0, d0]);
  const N = K.length, M = K.map((_, i) => { const m = new Array(n).fill(0); if (i && i < N - 1) for (let j = 0; j < n; j++) { const a = (K[i][1][j] - K[i - 1][1][j]) / (K[i][0] - K[i - 1][0]), b = (K[i + 1][1][j] - K[i][1][j]) / (K[i + 1][0] - K[i][0]); m[j] = a * b <= 0 ? 0 : 3 * a * b / (a + b + (a + b > 0 ? 1 : -1) * Math.max(Math.abs(a), Math.abs(b))); } return m; });
  const out = new Array(n); return (t) => {
    if (t <= K[0][0]) return K[0][1]; if (t >= K[N - 1][0]) return K[N - 1][1]; let i = 0; while (K[i + 1][0] < t) i++; const h = K[i + 1][0] - K[i][0], u = (t - K[i][0]) / h, u2 = u * u, u3 = u2 * u, A = 2 * u3 - 3 * u2 + 1, B = (u3 - 2 * u2 + u) * h, C = 3 * u2 - 2 * u3, E = (u3 - u2) * h;
    for (let j = 0; j < n; j++) out[j] = A * K[i][1][j] + B * M[i][j] + C * K[i + 1][1][j] + E * M[i + 1][j]; return out;
  };
}
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qC = new THREE.Quaternion(), qU = new THREE.Quaternion(), qF = new THREE.Quaternion(), qH = new THREE.Quaternion(), m4 = new THREE.Matrix4(), eu = new THREE.Euler(), ax = new V(), ay = new V(), az = new V(), sh = new V(), tg = new V(), el = new V(), dir = new V(), pole = new V(), up = new V(), fo = new V(), hx = new V(), wd = new V();
const L1 = 0.285, L2 = 0.255;
const E3 = (q, a, k = 1) => q.setFromEuler(eu.set(a[0] * D * k, a[1] * D * k, a[2] * D * k, 'YXZ')), put = (P, i, q) => P.setQ(i, q.x, q.y, q.z, q.w);
const frame = (q, X, Y) => { ay.copy(Y).addScaledVector(X, -Y.dot(X)); if (ay.lengthSq() < 1e-6) ay.set(0, 0, 1).addScaledVector(X, -X.z); ay.normalize(); az.crossVectors(X, ay); return q.setFromRotationMatrix(m4.makeBasis(X, ay, az)); };
/** Ръцете не минават през гърдите, корема и главата. */
function clear(p) { const y = p.y; if (y > -0.45 && y < 0.24) { const w = y > -0.1 ? 0.205 : 0.185, d = 0.17, e = Math.hypot(p.x / w, p.z / d); if (e < 1) { if (e < 0.05) p.z = d; else { p.x /= e; p.z /= e; } } } const hy = y - 0.42, l = Math.hypot(p.x, hy, p.z - 0.03); if (l < 0.19 && l > 0.01) { const k = 0.19 / l; p.x *= k; p.y = 0.42 + hy * k; p.z = 0.03 + (p.z - 0.03) * k; } return p; }
/** Една ръка в осите на гърдите: рамо → лакът → китка; посоката на оръжието се поделя между китката и хвата. */
function arm(P, left, T, po, w, nrm, armed) {
  const i = left ? 4 : 8, s = left ? 1 : -1; sh.set(s * 0.198, 0.165, -0.01); tg.set(T[0], T[1], T[2]); clear(tg); dir.subVectors(tg, sh); let d = dir.length() || 1; dir.divideScalar(d); d = clamp(d, 0.14, (L1 + L2) * 0.992);
  pole.set(po[0], po[1], po[2]).addScaledVector(dir, -(po[0] * dir.x + po[1] * dir.y + po[2] * dir.z)).normalize(); const c = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1), k = Math.sqrt(1 - c * c) * L1;
  el.copy(dir).multiplyScalar(c * L1).addScaledVector(pole, k); up.copy(el).normalize(); fo.copy(dir).multiplyScalar(d).sub(el).normalize();
  // мишница: лакътят се сгъва около y
  ax.copy(up).multiplyScalar(s); tg.crossVectors(fo, up).multiplyScalar(s); if (tg.lengthSq() < 1e-4) tg.crossVectors(pole, up).multiplyScalar(-s); tg.normalize(); frame(qU, ax.clone(), tg);
  // китка
  if (armed) { wd.set(w[0], w[1], w[2]).normalize(); const q = clamp(fo.dot(wd), -1, 1), a = Math.asin(q), b = clamp(a, -0.75, 0.55); hx.copy(fo).addScaledVector(wd, -q); if (hx.lengthSq() < 1e-3) hx.set(0, -1, 0).addScaledVector(fo, fo.y); hx.normalize(); if (Math.abs(a) > 1e-3) { const o = Math.abs(a) - Math.abs(b), r = Math.sin(Math.abs(b)) / Math.max(1e-3, Math.sin(Math.abs(a))); void o; hx.multiplyScalar(r).addScaledVector(fo, Math.sin(Math.abs(a) - Math.abs(b)) / Math.max(1e-3, Math.sin(Math.abs(a)))); hx.normalize(); }
    ax.copy(hx).multiplyScalar(s); tg.crossVectors(wd, ax).normalize(); frame(qH, ax.clone(), tg); }
  else { hx.copy(fo); ax.copy(hx).multiplyScalar(s); frame(qH, ax.clone(), tg.set(nrm[0], nrm[1], nrm[2])); }
  // предмишница: поема въртенето на китката
  tg.set(0, 1, 0).applyQuaternion(qH); ax.copy(fo).multiplyScalar(s); frame(qF, ax.clone(), tg);
  q0.copy(qU); put(P, i, q0); q1.copy(qU).invert().multiply(qF); put(P, i + 1, q1); q2.copy(qF).invert().multiply(qH); put(P, i + 2, q2);
  if (armed) { ax.set(1, 0, 0).applyQuaternion(qH); ax.addScaledVector(wd, -ax.dot(wd)).normalize(); tg.crossVectors(wd, ax); q1.setFromRotationMatrix(m4.makeBasis(ax, tg, wd)); q2.copy(qH).invert().multiply(q1); put(P, i + 3, q2); } else P.setQ(i + 3, 0, 0, 0, 1);
}
let P = null; const G = { L: { oy: 0 }, R: { oy: 0 }, pel: 0 }, FT = [{ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }], lh = [0, 0, 0];
/** Изпича клип. grip: '1' една ръка, 's' с щит, '2' две ръце, 'd' две остриета, 'b' лък. */
export function bake(name, spec, grip) {
  P ||= new Pose(humanDef); const K = spec.k, dur = spec.d, F = Math.max(2, Math.round(dur * FPS) + 1), data = new Int16Array(F * 83), tr = {}; for (const k of CH) tr[k] = track(K, k);
  const v = {}; for (let f = 0; f < F; f++) {
    const t = f / (F - 1) * dur, at = (k, o) => tr[k](clamp(t + o, 0, dur)); // тазът води, гърдите следват, острието изостава: движението тече от краката
    P.reset(); for (const k of CH) v[k] = [...at(k, k === 'h' || k === 'r' ? 0.035 : k === 's' ? 0.012 : k === 'W' || k === 'V' ? -0.012 : k === 'n' ? -0.03 : 0)];
    P.t[0] = v.r[0]; P.t[1] = 0.95 + v.r[1]; P.t[2] = v.r[2]; put(P, 0, E3(q0, v.h)); put(P, 1, E3(q0, v.s, 0.45)); put(P, 2, E3(q0, v.s, 0.55));
    const yw = v.h[1] + v.s[1], ky = spec.spin ? 0 : 0.75, hp = clamp(-(v.h[0] + v.s[0]) * 0.55 + v.n[0], -55, 50), hy = clamp(-yw * ky, -62, 62) + v.n[1]; put(P, 3, E3(q0, [hp, hy, -(v.h[2] + v.s[2]) * 0.4 + v.n[2]]));
    arm(P, false, v.R, v.P, v.W, grip === 'b' && v.g[0] < 0.5 ? [-0.4, 0.8, 0.3] : [-v.N[0], v.N[1], v.N[2]], grip !== 'b' && v.g[0] < 0.5);
    let L = v.L, two = grip === '2' ? (spec.free ? v.T[0] : 1) : v.T[0]; if (grip === 's' && two > 0.01) { for (let j = 0; j < 3; j++) lh[j] = L[j] + ([0.36, -0.04, 0.16][j] - L[j]) * Math.min(1, two / 0.7); L = [...lh]; two = 0; } if (two > 0.01) { const l = Math.hypot(v.W[0], v.W[1], v.W[2]) || 1, o = grip === '2' && !spec.staff ? -0.24 : (v.T[1] || -0.30); for (let j = 0; j < 3; j++) lh[j] = L[j] + (v.R[j] + v.W[j] / l * o - L[j]) * two; L = lh; }
    if (grip === 'b') { arm(P, true, L, v.Q, v.V, v.N, true); } else arm(P, true, L, v.Q, grip === '2' && two > 0.5 ? v.W : v.V, v.N, grip === 'd' || grip === '2' && two > 0.5);
    for (const [i, k] of [[0, 'a'], [1, 'b']]) { const q = v[k], e = FT[i]; e.x = q[0]; e.z = q[1]; e.yaw = q[2] * D; e.y = Math.max(0, q[3]); e.pitch = q[4] * D; } G.pel = 0; P.solve(0, 1); legsTo(null, G, P, 10, 1, FT);
    const o = f * 83; for (let j = 0; j < 3; j++) data[o + j] = Math.round(P.t[j] * 8192); for (let j = 0; j < 80; j++) data[o + 3 + j] = Math.round(clamp(P.q[j], -1, 1) * 32767);
  }
  const c = { name, frames: F, dur, loop: false, speed: 0, ds: 0.6, hit: spec.hit, data, ab: true, sw: spec.sw || null, bow: spec.bow || null, spin: !!spec.spin, rel: spec.rel ?? spec.hit, cast: spec.cast || 0 }; clips[name] = c; return c;
}
export const gripOf = (a) => !a ? '1' : a.kind === 'bow' ? 'b' : a.weapon?.dual || a.kind === 'dagger' && a.offhand?.kind === 'dagger' || a.offhand && a.offhand.kind !== 'shield' && a.offhand.kind !== 'bell' && a.offhand.kind !== 'scroll' ? 'd' : a.offhand?.kind === 'shield' ? 's' : a.weapon?.big || a.kind === 'spear' && a.twoHand ? '2' : '1';
