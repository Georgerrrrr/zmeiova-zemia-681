// Хора: тяло, лице, коси, бради и носия (ризи с шевици, пояси, ризници, кожуси, ямурлуци), всичко в една геометрия.
import * as THREE from 'three';
import { Geo, lin, mix, shade, smooth, lerp, rnd } from './models-geo.js';
import { L } from './models-mat.js';
import { RigDef, HB } from './models-rig.js';
import { HR, anat, headShape, torsoR, torsoZ, lodOf } from './models-anat.js';
import { hair, brows, settle } from './models-hair.js';
import { beard, earrings, markPaint } from './models-beard.js';
import { genes, applyGenes, faceCode, wrinkle as crease } from './models-face.js';
import { yoke } from './models-yoke.js';
import { dress, mark, CAPE } from './models-wear.js';
import { wearHead } from './models-wear-head.js';
import { wearAmulet } from './models-wear-arms.js';
import { bodyOf, shapeBody, raceFace, skinPaint, features, tattoos, zmeyArms, raceGear, flowers } from './models-race.js';
import { chestEpic, legsEpic, amuletEpic, capeEpic, wingsEpic } from './models-epic.js';
import { scabbards } from './models-stow.js';
import { slim, ARMR, oval, weld, SHOULDER, PART, neckFit, renorm } from './models-skin.js';
import { HANDUV } from './models-body-uv.js';
import { weaponInHand, offhandInHand, headgear, stowed } from './models-gear.js';

const ARM = 0.95; // ръцете са моделирани под ъгъл, за да не се „усукват" раменете
const Z = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
const EXTRA = ['lids', 'eyeL', 'eyeR', 'hair1', 'hair2', 'cape1', 'cape2', 'cape3', 'skF', 'skB', 'string', 'arrow', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5'];
/** Ставите на змейовата опашка в поза „моделиране“: от кръста, над полата, до върха. */
export const TAILJ = [[0, 0.93, -0.155], [0, 0.795, -0.275], [0, 0.625, -0.350], [0, 0.460, -0.425], [0, 0.335, -0.530], [0, 0.285, -0.800]];
export const humanDef = new RigDef([...HB, ...EXTRA],
  [-1, 0, 1, 2, 2, 4, 5, 6, 2, 8, 9, 10, 0, 12, 13, 14, 0, 16, 17, 18, 3, 3, 3, 3, 23, 2, 25, 26, 0, 0, 7, 7, 0, 32, 33, 34, 35],
  [[0, 0.95, 0], [0, 0.13, 0], [0, 0.19, 0], [0, 0.29, 0.010], [0.198, 0.165, -0.01], [0.285, 0, 0], [0.255, 0, 0], [0.095, -0.035, 0], [-0.198, 0.165, -0.01], [-0.285, 0, 0], [-0.255, 0, 0], [-0.095, -0.035, 0],
    [0.1, -0.03, 0], [0, -0.43, 0.01], [0, -0.40, -0.03], [0, -0.07, 0.135], [-0.1, -0.03, 0], [0, -0.43, 0.01], [0, -0.40, -0.03], [0, -0.07, 0.135],
    [0, 0.137, 0.105], [0.0312, 0.137, 0.105], [-0.0312, 0.137, 0.105], [0, 0.10, -0.115], [0, -0.22, -0.02], [0, 0.17, -0.11], [0, -0.36, -0.03], [0, -0.38, -0.03], [0, 0.0, 0.06], [0, 0.0, -0.06], [-0.106, 0, 0], [-0.106, 0, 0], ...TAILJ.slice(0, 5).map((q, i) => i ? q.map((v, j) => v - TAILJ[i - 1][j]) : [0, q[1] - 0.95, q[2]])],
  { uarmL: Z(-ARM), uarmR: Z(ARM) });
export const B = humanDef.ix;
export const P = Object.fromEntries(humanDef.names.map((n) => [n, humanDef.pos(n)]));

// ---- тегла ----
export const torsoW = (x, y) => {
  const c = smooth(1.10, 1.27, y), h = 1 - smooth(0.96, 1.12, y); const nk = smooth(1.49, 1.60, y) * 0.6;
  const w = [[B.hips, h], [B.spine, Math.max(0, 1 - c - h)], [B.chest, c * (1 - nk)], [B.head, nk]];
  const ar = smooth(0.125, 0.225, Math.abs(x)) * smooth(1.27, 1.36, y) * 0.72; if (ar > 0.01) { w[2][1] *= 1 - ar; w[0] = [x > 0 ? B.uarmL : B.uarmR, ar]; }
  return w;
};
/** Голият торс: в основата на врата върви с главата, колкото и самият врат, та да не се разминат при завъртане и при родове с по-дълъг врат. */
export const napeW = (x, y) => { const w = torsoW(x, y); if (y < 1.47) return w; const nk = smooth(1.470, 1.560, y) * 0.92, ar = smooth(0.125, 0.225, Math.abs(x)) * 0.72 * (1 - nk); return [[B.head, nk], [B.chest, (1 - nk) * (1 - ar)], [x > 0 ? B.uarmL : B.uarmR, ar * (1 - nk)], [B.spine, 0]]; };
export const skirtW = (x, y, z) => { // пола: предница/задница следят по-напредналия крак
  const d = smooth(0.96, 0.78, y); if (d <= 0) return torsoW(x, y);
  const a = Math.atan2(x, z), side = Math.abs(Math.sin(a)), f = Math.cos(a); const s = smooth(0.35, 0.95, side), kn = smooth(0.56, 0.42, y) * 0.7;
  const t = x > 0 ? [B.thighL, B.shinL] : [B.thighR, B.shinR];
  return [[B.hips, 1 - d * 0.92], [t[0], d * (0.35 + 0.55 * s) * (1 - kn)], [f > 0 ? B.skF : B.skB, d * (0.62 - 0.6 * s)], [t[1], d * (0.35 + 0.55 * s) * kn]];
};
export const legW = (s) => (x, y) => { const k = 1 - smooth(0.44, 0.55, y), a = 1 - smooth(0.08, 0.15, y), h = smooth(0.86, 0.97, y); return [[B['thigh' + s], (1 - k) * (1 - h * 0.8)], [B['shin' + s], k * (1 - a)], [B['foot' + s], k * a], [B.hips, h * 0.8]]; };

// ---- сечение на тялото (от истинска анатомия; TM/TF са резерва) ----
const TM = [[0.84, .165, .128, -.008], [0.95, .160, .118, -.004], [1.02, .148, .106, .002], [1.10, .150, .106, .004], [1.20, .170, .118, .008], [1.30, .186, .126, .008], [1.38, .188, .108, -.002], [1.43, .164, .086, -.010], [1.468, .098, .070, -.013], [1.50, .058, .060, -.010], [1.58, .054, .057, .000]];
const TF = [[0.84, .172, .134, -.010], [0.95, .164, .122, -.008], [1.02, .134, .098, .000], [1.10, .122, .092, .004], [1.20, .140, .102, .006], [1.30, .156, .108, .006], [1.38, .156, .094, -.002], [1.43, .138, .076, -.010], [1.468, .080, .060, -.013], [1.50, .046, .050, -.010], [1.58, .043, .047, .000]];
/** Женски силует: по-тънка талия и по-закръглен ханш от анатомичната основа. */
let kid = false; // дете: прав торс без талия, по-тесен
const hip = (f, y) => 1 + (f ? 0.02 : -0.045) * smooth(0.99, 0.88, y); // тазът под последното измерено сечение
const wsh = (f, y) => f ? 1 - 0.085 * Math.exp(-(((y - 1.115) / 0.085) ** 2)) + 0.055 * Math.exp(-(((y - 0.93) / 0.075) ** 2)) : 1;
export function body(f, y) {
  if (kid) { f = false; if (anat()) { const r0 = torsoR(f, y, 0), r1 = torsoR(f, y, Math.PI), q = 0.84 * (1 + 0.07 * smooth(1.26, 1.05, y)); return [torsoR(f, y, Math.PI / 2) * q, (r0 + r1) / 2 * q, torsoZ(f, y) + (r0 - r1) / 2]; } }
  if (anat()) { const q = wsh(f, y) * hip(f, y), r0 = torsoR(f, y, 0), r1 = torsoR(f, y, Math.PI); return [torsoR(f, y, Math.PI / 2) * q, (r0 + r1) / 2 * q, torsoZ(f, y) + (r0 - r1) / 2]; }
  const T = f ? TF : TM; let i = 0; while (i < T.length - 2 && T[i + 1][0] < y) i++; const a = T[i], b = T[i + 1], t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)]; }
/** Множител за сечението: от елипса към истинската форма (гърди, лопатки, гръбначна бразда). */
export const bust = (f, y) => { if (kid || !anat()) return () => 1; const [rx, rz, cz] = body(f, y), z0 = torsoZ(f, y), k = wsh(f, y) * hip(f, y); return (t) => { const x = Math.sin(t) * rx, z = Math.cos(t) * rz; const e = Math.hypot(x, z), ph = Math.atan2(x, z + cz - z0); return lerp(1, torsoR(f, y, ph) * k / e, 0.85); }; };
const wrinkle = (b, y, k) => (t) => b(t) * (1 + k * (0.020 * Math.sin(t * 7 + y * 31) * smooth(1.30, 1.08, y) + 0.030 * Math.exp(-(((y - 1.095) / 0.035) ** 2)) + 0.012 * Math.sin(t * 13 - y * 47)));
/** Горна дреха: пръстени от y0 до y1 с дебелина d. */
export function torso(G, f, y0, y1, d, o = {}) {
  const ys = [...new Set([y0, ...(o.ys || [0.88, 0.95, 1.02, 1.08, 1.14, 1.20, 1.25, 1.30, 1.35, 1.385, 1.41, 1.44, 1.468, 1.495, 1.515, 1.53]).filter((y) => y > y0 + 0.012 && y < y1 - 0.012), y1])];
  const R = ys.map((y) => { const [rx, rz, cz] = body(f, y), dd = d * (y > 1.475 ? 0.6 : 1) * (o.dk ? o.dk(y) : 1) + (o.nk && y > 1.46 ? o.nk : 0); return { c: [0, y, cz], rx: rx + dd, rz: rz + dd, m: o.wr ? wrinkle(bust(f, y), y, o.wr) : bust(f, y), t: [0, 1, 0], cf: o.cf ? (t, c) => o.cf(t, y, c) : null }; });
  G.bone(o.w || torsoW).loft(R, { n: o.n || 26, front: [0, 0, 1], uv: o.uv || [6, 1], vlen: true, cap1: o.cap1, ...(o.o || {}) });
}
/** Пола/долна част: от ханша до y1 с разширение. */
export function skirt(G, f, yTop, y1, d, flare, o = {}) {
  const n = o.k || 5, R = []; const folds = o.folds ?? 0.05, fn = o.fn || 9;
  for (let i = 0; i <= n; i++) { const y = o.ys && i < n ? (i ? o.ys[i - 1] : y1) : lerp(y1, yTop, i / n), t = (y - y1) / (yTop - y1), [rx, rz, cz] = body(f, Math.max(0.86, y)); const e = (1 - t) * flare, dd = o.d0 != null ? lerp(o.d0, d, smooth(0, 0.35, 1 - t)) : d, bs = o.d0 != null && t > 0.6 ? bust(f, Math.max(0.86, y)) : null; R.push({ c: [0, y, cz + (1 - t) * 0.01], rx: rx + dd + e, rz: rz + dd + e * 1.05, t: [0, 1, 0], m: (a) => (bs ? lerp(1, bs(a), smooth(0.6, 1, t)) : 1) * (1 + folds * (1 - t) * Math.sin(a * fn + 1)), dy: o.jag ? (a) => i ? 0 : o.jag * (G.q > 1.2 ? 0.65 * Math.sin(a * 7) + 0.45 * Math.sin(a * 11 + 2) : Math.sin(a * 11)) : null, cf: o.cf ? (a, c) => o.cf(a, t, c) : null }); }
  G.bone(o.w || skirtW).loft(R, { n: o.n || 26, front: [0, 0, 1], uv: o.uv || [6, 1], vlen: true, two: true, ...(o.o || {}) });
}
/** Ремък по торса: точки [ъгъл, височина] на разстояние d. */
export function strap(G, f, pts, d, w, o = {}) { const P2 = [], n = G.q > 0.5 ? 4 : 2; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) { const u = k / n; P2.push([lerp(pts[i][0], pts[i + 1][0], u), lerp(pts[i][1], pts[i + 1][1], u)]); } P2.push(pts[pts.length - 1]); const at = (a, y) => { const yy = Math.min(1.44, y), [rx, rz, cz] = body(f, yy), m = bust(f, yy)(a), e = y > 1.44 ? 1 - (y - 1.44) * 1.2 : 1; return [Math.sin(a) * (rx * m * e + d), y, cz + Math.cos(a) * (rz * m * e + d)]; };
  G.bone(torsoW).loft(P2.map(([a, y]) => ({ c: at(a, y), rx: w, rz: 0.006 })), { n: 6, front: [0, 0, 1], cap0: true, cap1: true, uv: [1, 6], pw: 0.6, ...o }); return at; }
/** Хоризонтална лента (бродерия, колан, кант) по тялото. */
export function band(G, f, y, h, d, uvn = 6, bulge = 0, w) {
  const at = (yy, dd) => { const [rx, rz, cz] = body(f, Math.max(0.86, yy)); return { c: [0, yy, cz], rx: rx + dd, rz: rz + dd, t: [0, 1, 0], m: bust(f, yy) }; };
  G.bone(w || (y < 0.9 ? skirtW : torsoW)).loft([{ ...at(y - h / 2, d - 0.008), v: 0 }, { ...at(y - h / 2 + 0.004, d + bulge * 0.7), v: 0.02 }, { ...at(y, d + bulge), v: 0.5 }, { ...at(y + h / 2 - 0.004, d + bulge * 0.7), v: 0.98 }, { ...at(y + h / 2, d - 0.008), v: 1 }], { n: y < 0.94 ? (G.q > 1.2 ? 40 : 26) : 22, front: [0, 0, 1], uv: [uvn, 1] });
}
/** Подгъв на пола: лента в полата на височина y1. */
export function hem(G, f, yTop, y1, d, flare, h, uvn, o = {}) {
  const folds = o.folds ?? 0.05, fn = o.fn || 9; const ring = (y, v) => { const t = (y - y1) / (yTop - y1), [rx, rz, cz] = body(f, Math.max(0.86, y)), e = (1 - t) * flare + (o.lift ?? 0.004); return { c: [0, y, cz + (1 - t) * 0.01], rx: rx + d + e, rz: rz + d + e * 1.05, t: [0, 1, 0], v, m: (a) => 1 + folds * (1 - t) * Math.sin(a * fn + 1) }; };
  G.bone(skirtW).loft([ring(y1, 0), ring(y1 + h, 1)], { n: o.n || (G.q > 1.2 ? 40 : 26), front: [0, 0, 1], uv: [uvn, 1] });
}

// ---- ръце ----
export const armPt = (s, t, off = [0, 0, 0]) => { const a = P['uarm' + s], b = P['farm' + s], c = P['hand' + s]; const q = t < 1 ? [0, 1, 2].map((k) => lerp(a[k], b[k], t)) : [0, 1, 2].map((k) => lerp(b[k], c[k], t - 1)); return [q[0] + off[0], q[1] + off[1], q[2] + off[2]]; };
export const armW = (s, t) => { const k = smooth(0.82, 1.18, t), h = smooth(1.93, 2.06, t), sh = 1 - smooth(-0.10, 0.24, t); return [[B['uarm' + s], (1 - k) * (1 - sh)], [B['farm' + s], k * (1 - h)], [B['hand' + s], h], [B.chest, (1 - k) * sh]]; };
/** Ръкав: list [[t, r, цвят?]] t: 0 рамо, 1 лакът, 2 китка */
/** Рамо: заоблен делтоид, който влиза в торса. */
export const shoDrop = (t, f) => 0.004 * (1 - smooth(0, 0.4, t)) + (0.080 * Math.max(0, -t) + 1.6 * Math.max(0, -t - 0.2) ** 2) * (f ? 1.05 : 1.0);
export const SHO = SHOULDER;
export function sleeve(G, s, list, o = {}) {
  if (G.q > 1.2 && !o.mus && list.length > 3) list = list.flatMap((q, i) => { const n = list[i + 1]; if (!n || q.length > 2 && q[2] !== undefined || q[0] > 0.4 || n[0] - q[0] < 0.09) return [q]; const a = list[i - 1] || q, b = list[i + 2] || n, u = (n[1] + q[1]) / 2 + (n[1] - b[1] + q[1] - a[1]) / 16; return [q, [(q[0] + n[0]) / 2, u]]; }); // отблизо рамото е обло и в профил
  const f = !!cur?.f, S = (t) => Math.min(1, slim(f, t)), thick = (t, r) => Math.max(0, r * S(t) - ARMR[f ? 1 : 0](t)), rs = (t, r) => r * S(t) - 0.6 * smooth(0.02, -0.28, t) * thick(t, r), e = (t) => kid ? 0 : oval(t); // кройките са в стари мерки; тук ръката става истинска
  G.loft(list.map(([t, r, col, layer]) => ({ c: armPt(s, t, t < 0.4 ? [0, -shoDrop(t, f) - 0.8 * smooth(0.02, -0.28, t) * thick(t, r), 0] : undefined), rx: rs(t, r) * (1 - e(t)), rz: rs(t, r) * (1 + e(t)) * (o.fz || 1), m: o.mus ? (a) => o.mus(a, t) : o.wr ? (a) => 1 + o.wr * 0.045 * Math.sin(a * 3 + t * 23) * smooth(0.25, 0.6, t) : null, w: armW(s, t), col, layer })), { n: 12, front: [0, 0, 1], uv: o.uv || [2, 1], vlen: true, ...o });
}
const TATC = lin('#1c2636');
let handUV = null; // x, z и страна на всеки връх от дланта (tools/skin/body.py)
const handU = () => handUV ||= new Uint16Array(Uint8Array.from(atob(HANDUV), (c) => c.charCodeAt(0)).buffer);
function hand(G, s, skin, k, glove, grip = true) {
  const sg = s === 'L' ? 1 : -1, A = anat(), tat = cur?.race === 'thracian' && !cur.kid; G.push(humanDef.bind('hand' + s)); G.bone(B['hand' + s]).set(glove || skin, glove ? L.leather : L.skin, glove ? 0.15 : 0.12);
  if (A) { const n = A.gv, HU = handU(), o = ((f) => (f ? 2 : 0) + (grip ? 0 : 1))(k < 0.95) * n * 3, v0 = G.p.length / 3, i0 = G.i.length, T = A.gi[lodOf(G.q)], sk = lin(glove || skin), nail = mix(sk, '#f0c8b8', 0.4), kn = mix(sk, '#b05038', 0.16), kk = k < 0.95 ? 1.0 : 1.05; let mx = 0; for (let i = 0; i < T.length; i++) mx = Math.max(mx, T[i]);
    for (let i = 0; i <= mx; i++) { const x = A.gp[o + i * 3] / 12000 * kk, y = A.gp[o + i * 3 + 1] / 12000 * kk, z = A.gp[o + i * 3 + 2] / 12000 * kk; if (!glove) G.emi = PART.hand(HU[i * 3 + 2] / 65535); G.vert(sg * x, y, z, glove ? x * 9 : HU[i * 3] / 65535, glove ? z * 9 + y * 5 : HU[i * 3 + 1] / 65535, glove ? sk : tat ? mix(sk, TATC, 0.88 * Math.max(...[0.022, 0.042, 0.092].map((q) => Math.exp(-(((x - q) / 0.0055) ** 2))), Math.exp(-(((x - 0.066) / 0.010) ** 2)) * (Math.sin(z * 260) > 0 ? 1 : 0))) : mix(sk, kn, smooth(0.06, 0.10, x)), x < -0.012 ? [[B['hand' + s], 0.5], [B['farm' + s], 0.5]] : B['hand' + s]); } void nail;
    for (let i = 0; i < T.length; i += 3) sg > 0 ? G.tri(v0 + T[i], v0 + T[i + 1], v0 + T[i + 2]) : G.tri(v0 + T[i], v0 + T[i + 2], v0 + T[i + 1]); G.finish(v0, i0); G.pop(); return; }
  G.ball([0.07 * sg, -0.02, 0], [0.06 * k, 0.04 * k, 0.045 * k], { n: 8, h: 6 }); G.pop();
}
// ---- крака ----
function legs(G, s, f, st) {
  const sg = s === 'L' ? 1 : -1, x = 0.1 * sg, W = legW(s); G.bone(W); const k = f ? 0.93 : 1;
  const { kind, col, col2, wrap, cord } = st;
  const R = (y, r, zz = 0, c, l) => ({ c: [x * (y > 0.8 ? 0.92 : 1), y, zz], r: r * k, col: c, layer: l });
  if (kind === 'bare') G.set(st.skin, L.skin, 0, PART.leg).loft([R(0.07, .042, -.02), R(0.2, .05, -.02), R(0.34, .062, -.014), R(0.48, .058, .012), R(0.7, .082, .005), R(0.9, .096)], { n: 12, front: [0, 0, 1], uv: [2, 2] });
  else {
    const baggy = kind === 'poturi' ? 1 : 0.55;
    G.set(col, st.layer ?? L.wool, st.gloss || 0, 0, st.uvs || 1).loft([R(0.36, .06, -.014), R(0.42, .068 + .014 * baggy, -.004), R(0.50, .068 + .018 * baggy, .010), R(0.6, .078 + .018 * baggy, .008), R(0.74, .088 + .016 * baggy, .004), R(0.88, .098), R(0.95, .095)], { n: 14, front: [0, 0, 1], uv: [3, 4], vlen: true });
    if (st.stripe) for (const e of [1]) G.set(...st.stripe).loft([0.44, 0.6, 0.76, 0.9].map((y) => { const r = (y < 0.5 ? .084 : y < 0.7 ? .098 : .106) * k; return { c: [x + sg * e * r * 0.88, y, 0.005], rx: 0.011, rz: 0.026 }; }), { n: 6, front: [0, 0, 1], uv: [0.3, 2] });
  }
  if (st.boots) { // високи ботуши (чизми)
    const c = st.boots; G.set(c, L.suede, 0.28, 0, 1).loft([R(0.05, .052, -.022), R(0.12, .05, -.02), R(0.2, .056, -.018), R(0.32, .07, -.012), R(0.43, .074, .0), R(0.455, .08, .004), R(0.44, .07, .004)], { n: 12, front: [0, 0, 1], uv: [2, 2] });
    G.set(st.bootTrim || shade(c, 1.5), L.leather, 0.2); G.torus([x, 0.445, 0.002], .076 * k, 0.009, { n: 12, m: 5 });
    if (st.greave) G.set(...st.greave).loft([0.14, 0.24, 0.36, 0.47].map((y, i) => ({ c: [x, y, i === 3 ? 0.012 : -0.004], r: [.06, .068, .08, .076][i] * k })), { n: 8, from: -1.4, to: 1.4, front: [0, 0, 1], uv: [2, 2], two: true });
  } else if (kind !== 'bare' || wrap) { // навои с кръстосани върви
    const c = wrap || '#e6dcc6'; G.set(c, L.wool).loft([R(0.07, .046, -.022), R(0.14, .05, -.02), R(0.24, .06, -.017), R(0.34, .069, -.013), R(0.4, .068, -.004)], { n: 12, front: [0, 0, 1], uv: [2, 3], vlen: true });
    G.set(cord || '#2a1c14', L.leather, 0.1); const tw = 3; for (const dir of [1, -1]) { const pts = [], n = Math.max(10, G.seg(22)); for (let i = 0; i <= n; i++) { const t = i / n, y = 0.085 + t * 0.3, r = (lerp(0.049, 0.071, smooth(0, 0.8, t)) + 0.003) * k, a = dir * t * tw * 3.14; pts.push([x + Math.sin(a) * r, y, lerp(-0.022, -0.008, t) + Math.cos(a) * r]); } G.loft(pts.map((c2) => ({ c: c2, r: 0.0055 })), { n0: G.q > 0.6 ? 4 : 3 }); }
  }
  // стъпало
  const fW = (px, py, pz) => { const t = smooth(0.06, 0.15, pz), a = smooth(0.1, 0.16, py); return [[B['toe' + s], t * (1 - a)], [B['foot' + s], (1 - t) * (1 - a)], [B['shin' + s], a]]; }; G.bone(fW);
  const sc = st.shoe || st.boots || '#5b3a22', tz = st.boots ? 1 : 1.02; const fc = (z, y, rx, rz, c) => ({ c: [x + sg * 0.004, y, z], rx, rz, t: [0, 0, 1], col: c });
  G.set(kind === 'bare' && !wrap ? st.skin : sc, kind === 'bare' && !wrap ? L.skin : L.leather, 0.2, kind === 'bare' && !wrap ? PART.foot : 0).loft([fc(-0.092, 0.045, 0.02, 0.025), fc(-0.08, 0.045, 0.036, 0.042), fc(-0.035, 0.055, 0.042, 0.054), fc(0.02, 0.052, 0.043, 0.05), fc(0.075, 0.038, 0.048, 0.037), fc(0.125, 0.03, 0.047, 0.029), fc(0.17 * tz, 0.028, 0.036, 0.024), fc(0.197 * tz, 0.031, 0.018, 0.016), ...(st.boots ? [] : [fc(0.212, 0.044, 0.008, 0.008)])].map((r) => ({ ...r, c: [r.c[0], r.c[1] * 1, r.c[2]], rz: Math.min(r.rz, r.c[1] - 0.002) })), { n: 10, front: [0, 1, 0], pw: 0.85, cap0: true, cap1: true, uv: [2, 2] });
  if (!st.boots && kind !== 'bare') { G.set(shade(sc, 0.6), L.leather); G.tube([[x - 0.03, 0.05, 0.1], [x, 0.066, 0.085], [x + 0.03, 0.05, 0.1]], 0.005, { n: 4 }); G.tube([[x - 0.036, 0.07, 0.03], [x, 0.108, 0.034], [x + 0.036, 0.07, 0.03]], 0.0055, { n: 4 }); }
}

// ---- глава ----
export const HC = [P.head[0], P.head[1] + 0.128, P.head[2] + 0.012]; // център на черепа
const skullR = (a, ph, th) => a.hs ? a.hs.r(ph, th) : 1 / Math.hypot(Math.sin(th) * Math.sin(ph) / HR[0], Math.cos(th) / HR[1], Math.sin(th) * Math.cos(ph) / HR[2]);
/** Точка върху главата: ph 0 = отпред, th 0 = теме; e отстояние. */
export const onHead = (a, ph, th, e = 0) => { const r = skullR(a, ph, th) + e, s = Math.sin(th); return [HC[0] + s * Math.sin(ph) * r, HC[1] + Math.cos(th) * r, HC[2] + s * Math.cos(ph) * r]; };
const dirH = (ph, th) => [Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph)];
let cur = null; // главата, която се строи в момента
/** Шапка/коса: следва истинския череп до ъгъл lim(ph) (ph=0 отпред). off е дебелина. */
export function cap(G, lim, off, o = {}) {
  const a = cur || {}; const F = (u, v) => { const ph = -Math.PI + u * Math.PI * 2, tm = lim(ph), th = tm * (o.pow ? v ** o.pow : v); const e = typeof off === 'function' ? off(ph, th, v) : off; return onHead(a, ph, th, lerp(o.top ?? e, e, smooth(0, 0.7, th))); };
  G.bone(o.w ?? B.head).sheet(o.nu || 24, o.nv || 9, F, { uv: o.uv || [4, 1], one: o.one, back: o.back, cf: o.cf });
}
/** Кичур: извита лента с прозрачни краища. p корен, d посока, n навън, l дължина, w ширина, b извивка навън. */
export function lock(G, p, d, n, l, w, b = 0, o = {}) {
  const K = o.k || (G.q > 0.6 ? 3 : 2), sx = d[1] * n[2] - d[2] * n[1], sy = d[2] * n[0] - d[0] * n[2], sz = d[0] * n[1] - d[1] * n[0], sl = Math.hypot(sx, sy, sz) || 1, X = [sx / sl * w / 2, sy / sl * w / 2, sz / sl * w / 2]; const v0 = G.p.length / 3, c = o.col ? lin(o.col) : G.col, u0 = o.u0 ?? 0, us = o.us ?? 1, g = o.g ?? 0.35, uv = G.uvs; G.uvs = 1;
  for (let k = 0; k <= K; k++) { const t = k / K, bb = b * Math.sin(t * Math.PI * 0.9), dr = g * t * t * l * 0.5, tw = 1 + (o.fl ?? 0) * t; for (const s of [-1, 1]) { const q = [p[0] + d[0] * l * t + n[0] * bb + X[0] * s * tw, p[1] + d[1] * l * t + n[1] * bb + X[1] * s * tw - dr, p[2] + d[2] * l * t + n[2] * bb + X[2] * s * tw]; const v = G.vert(q[0], q[1], q[2], u0 + (s + 1) / 2 * us, 0.02 + t * 0.96, c, o.w ?? G.w); const m = G.nrm(n[0] + X[0] * s * 0.8 / w, n[1] + X[1] * s * 0.8 / w + 0.15, n[2] + X[2] * s * 0.8 / w); G.n[v * 3] = m[0]; G.n[v * 3 + 1] = m[1]; G.n[v * 3 + 2] = m[2]; } }
  for (let k = 0; k < K; k++) { const a = v0 + k * 2; G.quad(a, a + 1, a + 3, a + 2); } G.uvs = uv;
}
/** Женско лице: по-тясна челюст, малък нос, плътни устни, големи очи; всеки род има своя черта. */
const FACE = { bulgar: { cheek: 0.7, jaw: 0.7, eye: 1.04, slant: 1, nose: 0.9 }, slav: { cheek: 0.7, jaw: 0.75, eye: 1.10, round: 1, nose: 1.2 }, romei: { cheek: 0.4, jaw: 1.1, eye: 1.07, nose: 0.5, long: 1 }, thracian: { cheek: 0.9, jaw: 0.9, eye: 1.08, nose: 0.7, long: 0.4, slant: 0.4 }, zmey: { cheek: 1.6, jaw: 1.3, eye: 1.08, slant: 1.4, nose: 0.9 }, samodiva: { cheek: 1.2, jaw: 1.5, eye: 1.14, slant: 0.7, nose: 1.3 } };
function feminine(a) {
  const m = FACE[a.race] || FACE.slav, p = a.hs.p, E = a.hs.eye, y0 = 1 - 0.6 * a.age, g = (v, c, s) => Math.exp(-(((v - c) / s) ** 2)), [ex, ey, ez] = E;
  for (let i = 0; i < p.length; i += 3) {
    let x = p[i], y = p[i + 1], z = p[i + 2]; const ax = Math.abs(x), sg = Math.sign(x), fr = smooth(0.02, 0.075, z), face = smooth(-0.02, 0.05, z);
    const jw = smooth(-0.030, -0.085, y) * smooth(-0.135, -0.105, y) * face; x *= 1 - (0.095 * m.jaw + 0.03) * jw * y0; z -= 0.0035 * jw * smooth(0.03, 0.0, ax) * (y < -0.085 ? 1 : 0.3) * y0; if (m.long) y -= 0.003 * m.long * jw;
    if (m.round) x *= 1 + 0.025 * g(y, -0.045, 0.022) * face * y0;
    const ck = g(ax, 0.052, 0.018) * g(y, -0.024, 0.016) * fr; x += sg * 0.0006 * m.cheek * ck; z += 0.0022 * m.cheek * ck; const hol = (0.25 + a.age) * g(ax, 0.050, 0.014) * g(y, -0.060, 0.016) * fr; z -= 0.0018 * m.cheek * hol * (m.round ? 0 : 1);
    const ns = g(ax, 0, 0.017) * g(y, -0.028, 0.020) * smooth(0.088, 0.106, z); x *= 1 - 0.16 * ns * m.nose; z -= 0.0042 * m.nose * ns; y += 0.0022 * m.nose * g(y, -0.036, 0.010) * ns; z -= 0.0026 * g(ax, 0, 0.03) * g(y, 0.034, 0.014) * fr;
    const lp = g(ax, 0, 0.020) * fr, up = g(y, -0.0565, 0.0048) * lp, dn = g(y, -0.0690, 0.0055) * lp; z += 0.0024 * up + 0.0030 * dn; y += 0.0010 * dn; x *= 1 - 0.05 * g(y, -0.0625, 0.008) * fr;
    y += 0.0026 * g(ax, 0.026, 0.010) * g(y, -0.0625, 0.009) * fr;
    const dx = ax - ex, dy = y - ey, w = Math.exp(-((dx / 0.021) ** 2) - ((dy / 0.015) ** 2)) * fr, k = (m.eye - 1) * w; x += sg * dx * k; y += dy * k * 1.5 + (m.slant || 0) * 0.0016 * w * dx / 0.014;
    const nk = smooth(-0.098, -0.125, y) * smooth(-0.185, -0.15, y); x *= 1 - 0.07 * nk; z = z - (z + 0.005) * 0.05 * nk;
    p[i] = x; p[i + 1] = y; p[i + 2] = z;
  }
  a.hs.er *= 1 + (m.eye - 1) * 0.55; a.hs.eye = [ex, ey, ez - a.hs.er * (m.eye - 1) * 0.35];
}
/** Детско лице: големи очи, малък нос, къса челюст, пълни бузи, тънък врат. */
function childish(a) {
  const p = a.hs.p, [ex, ey, ez] = a.hs.eye, g = (v, c, s) => Math.exp(-(((v - c) / s) ** 2)); const up = (y) => 0.17 * Math.max(0, -0.018 - y) * smooth(-0.175, -0.115, y);
  for (let i = 0; i < p.length; i += 3) {
    let x = p[i], y = p[i + 1], z = p[i + 2]; const ax = Math.abs(x), sg = Math.sign(x), fr = smooth(0.02, 0.075, z), ns = g(ax, 0, 0.018) * g(y, -0.030, 0.022) * smooth(0.086, 0.104, z);
    x *= 1 - 0.14 * ns; z -= 0.0062 * ns + 0.0022 * g(y, 0.030, 0.016) * fr; y += 0.0028 * ns; const ck = g(ax, 0.045, 0.020) * g(y, -0.050, 0.022) * fr; x += sg * 0.0042 * ck; z += 0.0034 * ck;
    const nk = smooth(-0.098, -0.125, y); x *= 1 - 0.14 * nk; z -= (z + 0.005) * 0.12 * nk; const dx = Math.abs(x) - ex, dy = y - ey, w = Math.exp(-((dx / 0.022) ** 2) - ((dy / 0.017) ** 2)) * fr; x += sg * dx * 0.12 * w; y += dy * 0.24 * w; p[i] = x; p[i + 1] = y + up(y); p[i + 2] = z;
  }
  a.hs.er *= 1.09; a.hs.eye = [ex, ey, ez - a.hs.er * 0.05];
}
/** Ултра: всяка страна на лицето на четири, новите върхове изгладени по нормалите. */
let finerTop = null;
function finer(A, hs) {
  const T = A.hi[0], p = hs.p, n = p.length / 3; if (!finerTop) { const M = new Map(), E = [], I = []; const mid = (a, b) => { const k = a < b ? a * 65536 + b : b * 65536 + a; let v = M.get(k); if (v === undefined) { v = n + E.length; E.push([a, b]); M.set(k, v); } return v; }; for (let i = 0; i < T.length; i += 3) { const a = T[i], b = T[i + 1], c = T[i + 2], x = mid(a, b), y = mid(b, c), z = mid(c, a); I.push(a, x, z, x, b, y, z, y, c, x, y, z); } finerTop = { E, I }; }
  const { E, I } = finerTop, N = new Float32Array(n * 3), q = new Float32Array((n + E.length) * 3), lip = new Uint8Array(n + E.length), lid = new Uint8Array(n + E.length); q.set(p.subarray(0, n * 3)); const q0 = hs.p0 && new Float32Array((n + E.length) * 3); q0?.set(hs.p0.subarray(0, n * 3)); lip.set(A.lip.subarray(0, n)); lid.set(A.lid.subarray(0, n));
  for (let i = 0; i < T.length; i += 3) { const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, c]) { N[k] += x; N[k + 1] += y; N[k + 2] += z; } }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  E.forEach(([a, b], j) => { const o = (n + j) * 3; a *= 3; b *= 3; const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], da = dx * N[a] + dy * N[a + 1] + dz * N[a + 2], db = dx * N[b] + dy * N[b + 1] + dz * N[b + 2], L1 = Math.hypot(dx, dy, dz), s = N[a] * N[b] + N[a + 1] * N[b + 1] + N[a + 2] * N[b + 2] > 0.3 && Math.abs(da) + Math.abs(db) < L1 ? 0.125 : 0; for (let k = 0; k < 3; k++) q[o + k] = (p[a + k] + p[b + k]) / 2 + s * (db * N[b + k] - da * N[a + k]); if (q0) for (let k = 0; k < 3; k++) q0[o + k] = (hs.p0[a + k] + hs.p0[b + k]) / 2; lip[n + j] = (lip[a / 3] + lip[b / 3]) >> 1; lid[n + j] = (lid[a / 3] + lid[b / 3]) >> 1; });
  return { hi: [I], p: q, p0: q0, lip, lid, uv: faceUV(E, n) };
}
function lashes(G, a, eyP, er, rim) { // мигли: извити косъмчета, които растат от самия ръб на горния клепач и се движат с него
  const near = G.q > 1.2, R = rnd(9), K = near ? 6 : 2, age = 1 - 0.3 * (a.age || 0), c1 = lin(a.f ? '#1c120d' : '#1a120e'); for (const s of [1, -1]) for (const up of near ? [1, 0] : [1]) {
    const P = rim.filter((q) => q[0] * s > 0).map(([x, y, z, l]) => [x * s, y, z, l]).sort((q, w) => q[0] - w[0]); if (P.length < 6) continue; const A = P[0], Z = P[P.length - 1], U = P.filter((q) => q === A || q === Z || (q[1] - lerp(A[1], Z[1], (q[0] - A[0]) / (Z[0] - A[0]))) * (up ? 1 : -1) > 0.0006);
    const cl = up ? (near ? (a.f ? 40 : 36) : 14) : 15, per = near ? (up ? 3 : 2) : 2, ln = (a.f ? 0.80 : 0.66) * age * (up ? 1 : 0.42); for (let i = 0; i < cl; i++) { // снопчета: корените са разредени, върховете се събират; навън са по-дълги и по-гъсти
      const t0 = ((i + 0.5 + (R() - 0.5) * 0.7) / cl) ** 0.86, tip = 0.35 + 0.4 * R(), len = 0.72 + 0.42 * R(), lean = (R() - 0.5) * 0.35; for (let h = 0; h < per; h++) {
        const o = (h - (per - 1) / 2) / per, t = Math.min(0.985, Math.max(0.09, t0 + o * 0.9 / cl)), X = lerp(A[0], Z[0], t); let j = 1; while (j < U.length - 1 && U[j][0] < X) j++; const u = (X - U[j - 1][0]) / (U[j][0] - U[j - 1][0] || 1), r0 = [0, 1, 2, 3].map((k) => lerp(U[j - 1][k], U[j][k], u));
        const L1 = ln * (0.0040 + 0.0046 * smooth(0.10, 0.80, t)) * smooth(-0.02, 0.22, t) * len * (0.78 + 0.3 * R()), w0 = near ? (up ? (a.f ? 0.000088 : 0.000105) : 0.00007) : 0.0003, fan = lerp(-0.42, 0.85, t) + lean - o * tip * 1.1, d = up ? 1 : -1, v0 = G.p.length / 3, W = [[B.lids, up ? r0[3] : 0], [B.head, up ? 1 - r0[3] : 1]];
        for (let k = 0; k <= K; k++) { const e = k / K, w = w0 * (1 - 0.9 * e * e), x = r0[0] + L1 * fan * e, y = r0[1] - (up && !a.f ? 0.0002 : 0) + d * L1 * (up ? (a.f ? -0.50 * e + 1.22 * e * e : -0.30 * e + 0.92 * e * e) : 0.45 * e + 0.15 * e * e), z = r0[2] + (a.f ? 0 : 0.0005) + L1 * (up ? (a.f ? 1.12 * e - 0.52 * e * e : 1.0 * e - 0.30 * e * e) : 0.75 * e - 0.25 * e * e); for (const q of [-1, 1]) { const v = G.vert(HC[0] + s * (x + q * w), HC[1] + y, HC[2] + z, 0, 0, c1, W); G.n[v * 3 + 1] = 0.6; G.n[v * 3 + 2] = 0.8; } }
        for (let k = 0; k < K; k++) { const q = v0 + k * 2; G.quad(q, q + 1, q + 3, q + 2); G.quad(q, q + 2, q + 3, q + 1); } } } } // видими и отдолу
}
/** Ръбът на клепачите стои малко пред окото: иначе бялото пробива на зъбци. */
function lidFit(p, e, er, A, dn = 0, E = []) { // dn: колко над зеницата стои горният клепач при спокоен поглед; ирисът допира долния, а горният го покрива малко
  const near = (up) => { let q = up ? -9 : 9; for (const i of E) { if (p[i * 3] < 0 || Math.abs(p[i * 3] - e[0]) > 0.0045) continue; q = up ? Math.max(q, p[i * 3 + 1]) : Math.min(q, p[i * 3 + 1]); } return q; };
  if (A && dn && E.length) { const lo = near(false); e[1] = Math.max(e[1] - 0.0030, Math.min(e[1] + 0.001, lo + er * 0.350)); const top = near(true) - e[1], LD = lidWt(A, A.uv || faceUV()), an = Math.max(-0.05, Math.min(0.34, (top - dn * er / 0.0158) / er)); for (let i = 0; i < p.length; i += 3) { const w = LD[i / 3] / 255; if (w < 0.02 || p[i + 2] < 0.05) continue; const c = Math.cos(an * w), s = Math.sin(an * w), y = p[i + 1] - e[1], z = p[i + 2] - e[2]; p[i + 1] = e[1] + y * c - z * s; p[i + 2] = e[2] + z * c + y * s; } }
  const R = er * 1.07, m = er * er * 0.95; for (let i = 0; i < p.length; i += 3) { const x = Math.abs(p[i]) - e[0], y = p[i + 1] - e[1], z = p[i + 2] - e[2], q = x * x + y * y; if (z > 0 && q < m) p[i + 2] = e[2] + Math.max(z, Math.sqrt(R * R - q)); } return p; }
/** Ръбът на клепачите е крива, а не многоъгълник: точките се изглаждат по самия ръб, ъглите на окото остават. */
function rimSmooth(p, E) {
  const N = new Map(); for (let i = 0; i < E.length; i += 2) for (const [a, b] of [[E[i], E[i + 1]], [E[i + 1], E[i]]]) { const l = N.get(a); l ? l.push(b) : N.set(a, [b]); } for (let it = 0; it < 6; it++) { const o = []; for (const [i, l] of N) if (l.length === 2) { const x = Math.abs(p[i * 3]), u = Math.abs(p[l[0] * 3]), v = Math.abs(p[l[1] * 3]); if (x <= Math.min(u, v) || x >= Math.max(u, v)) continue; o.push([i, ...[0, 1, 2].map((k) => p[i * 3 + k] * 0.4 + (p[l[0] * 3 + k] + p[l[1] * 3 + k]) * 0.3)]); } for (const [i, x, y, z] of o) { p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; } } return p;
}
/** Отворените ръбове на устата, за да се затвори отвътре. */
const mouthC = new WeakMap();
function mouth(T, p) {
  let r = mouthC.get(T); if (r) return r; const M = new Set(); for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) M.add(T[i + k] * 65536 + T[i + (k + 1) % 3]);
  r = []; for (const e of M) { const a = Math.floor(e / 65536), b = e % 65536; if (M.has(b * 65536 + a)) continue; if ([a, b].every((v) => Math.abs(p[v * 3]) < 0.045 && p[v * 3 + 1] < -0.045 && p[v * 3 + 1] > -0.085 && p[v * 3 + 2] > 0.05)) r.push(a, b); } mouthC.set(T, r); return r;
}
/** Разгъвка по лицето преди чертите: шейдърът чете от нея къде са ноздрите, устните и клепачите (models-mat.js). */
// Разгъвката е от основната глава, обща за всички: картите на кожата (tools/skin/bake.py) лягат еднакво на всяко лице.
let uvC = null, uvF = null;
function faceUV(E, n) { const A = anat(), q = A.hp; if (!uvC) { uvC = new Float32Array(A.hv * 3); for (let i = 0; i < uvC.length; i++) uvC[i] = q[i] / 12000; } if (!E) return uvC; if (!uvF) { uvF = new Float32Array((n + E.length) * 3); uvF.set(uvC.subarray(0, n * 3)); E.forEach(([a, b], j) => { for (let k = 0; k < 3; k++) uvF[(n + j) * 3 + k] = (uvC[a * 3 + k] + uvC[b * 3 + k]) / 2; }); } return uvF; }
const faceU = (x, z) => 0.55 * (Math.atan(x / 0.1) + Math.sign(x) * Math.max(0, 0.05 - z) * 8);
const lidC = new WeakMap(), lidM = new WeakMap();
/** Тежести на горния клепач: двата реда по ръба му се движат заедно, иначе ръбът се начупва на стъпала. */
function lidWt(A, q) {
  let r = lidM.get(q); if (r) return r; r = Uint8Array.from(A.lid.subarray(0, q.length / 3)); for (let i = 0; i < r.length; i++) { const x = Math.abs(q[i * 3]) - 0.0338, y = q[i * 3 + 1], d = Math.hypot(x + 0.0025, y - 0.0098, q[i * 3 + 2] - 0.0953); if (d < 0.0186 && y > 0.0072 && y < 0.0125 && q[i * 3 + 2] > 0.09) r[i] = Math.max(r[i], 255 * smooth(1.05, 0.45, Math.abs(x) / 0.0125)); }
  { // без клинче в ъгъла: тежестта слиза плавно към съседите над окото
    const T = A.hi[0], n = r.length, on = (i) => { const x = Math.abs(q[i * 3]), y = q[i * 3 + 1]; return q[i * 3 + 2] > 0.08 && x > 0.0225 && x < 0.0480 && y > 0.0088 && y < 0.0225; }; for (let it = 0; it < 4; it++) { const S = new Float32Array(n), C = new Uint16Array(n); for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = T[t + e], b = T[t + (e + 1) % 3]; if (a >= n || b >= n) continue; S[a] += r[b]; C[a]++; S[b] += r[a]; C[b]++; } for (let i = 0; i < n; i++) if (C[i] && r[i] < 250 && on(i)) r[i] = Math.max(r[i] * 0.94, S[i] / C[i]); }
  }
  lidM.set(q, r); return r;
}
/** Отворените ръбове около очите (по основната глава): от тях клепачът получава дебелина и влажен ръб. */
function lidRim(T, q) {
  let r = lidC.get(T); if (r) return r; const M = new Set(); for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) M.add(T[i + k] * 65536 + T[i + (k + 1) % 3]);
  r = []; for (const e of M) { const a = Math.floor(e / 65536), b = e % 65536; if (!M.has(b * 65536 + a) && [a, b].every((v) => Math.hypot((Math.abs(q[v * 3]) - 0.0313) * 0.8, q[v * 3 + 1] - 0.0098) < 0.017 && q[v * 3 + 2] > 0.04)) r.push(a, b); } lidC.set(T, r); return r;
}
function head(G, a) {
  const { f, skin, hairC, eye, race } = a; const [cx, cy, cz] = HC, hs = a.hs; G.bone(B.head); const sk = lin(skin), lip = mix(skin, f ? '#a82a34' : '#8c4038', f ? 0.62 - 0.35 * (a.age || 0) : 0.34), blush = f ? mix(skin, '#e0705c', 0.26) : mix(skin, '#c23a28', 0.30), dk = shade(sk, 0.62), hc = G.q > 0.9 && !/zmey|samodiva/.test(race) ? mix(shade(hairC, 0.75), '#3a302a', 0.55) : lin(hairC); const old = a.age || 0;
  const eyP = hs ? hs.eye.slice() : [0.0312, 0.008, 0.086], er = hs ? hs.er : 0.0155; const ew = (s) => B[s > 0 ? 'eyeL' : 'eyeR'];
  if (hs) {
    const A0 = anat(), A = G.q > 1.2 ? finer(A0, hs) : A0, T = A.hi[lodOf(G.q)], E0 = lidRim(T, A.uv || faceUV()), p = lidFit(rimSmooth(A.p || hs.p, E0), eyP, er, a.kid ? null : A, (f ? 0.0035 : 0.0027) + (race === 'bulgar' ? 0.0009 : 0), E0), U = A.p0 || hs.p0 || p, Q = A.uv || faceUV(), v0 = G.p.length / 3, i0 = G.i.length, LD = lidWt(A, Q), slim = kid ? 0 : Math.max(0, Math.min(1, (0.034 - (bodyOf(a)?.sh ?? 0.034)) / 0.04)); /* тесни рамене: основата на врата се прибира под тях */ let mx = 0; for (let i = 0; i < T.length; i++) mx = Math.max(mx, T[i]); G.set(skin, L.skin, 0.5 + 0.5 * old, faceCode(a, G.q > 0.75, race === 'thracian' && G.q > 0.9 && !a.mark)); /* светенето носи татуировките и веждите (faceCode); блясък над 0.48: лице, остатъкът е възрастта (models-mat.js) */ const bald = a.style === 4 && !a.covers, ph = a.photo = G.q > 0.9; // ph: отблизо цветът на бузи, устни и бръчки идва от снимката (tools/lica/skin.py)
    for (let i = 0; i <= mx; i++) {
      const rim = 0.30 * smooth(-0.105, -0.150, p[i * 3 + 1]) * smooth(0.060, 0.105, Math.abs(p[i * 3])), nk = 1 - 0.13 * smooth(-0.203, -0.224, p[i * 3 + 1]) - slim * rim, x = p[i * 3] * nk, y = p[i * 3 + 1] - (1 - nk) * 0.05, z = p[i * 3 + 2] * nk, ax = Math.abs(x), lp = A.lip[i] / 255, ld = LD[i] / 255, fr = smooth(0.0, 0.06, z); let c = sk;
      const ck = Math.exp(-(((ax - 0.042) / 0.018) ** 2) - (((y + 0.030) / 0.020) ** 2)) * fr, ns = Math.exp(-((ax / 0.016) ** 2) - (((y + 0.034) / 0.014) ** 2)) * smooth(0.10, 0.12, z), ear = smooth(0.072, 0.082, ax) * smooth(0.05, 0.02, Math.abs(y)); c = mix(c, blush, Math.min(1, ck * (f ? 0.34 : 0.30) + ns * (f ? 0.2 : 0.4) + ear * 0.5) * (ph ? 0.22 : 1));
      const sock = Math.exp(-(((ax - eyP[0]) / 0.020) ** 2) - (((y - eyP[1]) / 0.013) ** 2)) * fr; c = mix(c, dk, sock * (ph ? 0 : f || a.kid ? 0.05 + 0.3 * old : 0.24)); if (ld > 0.3 && !ph) c = mix(c, shade(sk, 0.42), smooth(0.55, 0.95, ld) * (f ? 0.12 : 0.28));
      if (!f && !a.kid && y < -0.02 && z > -0.02) { const j = smooth(-0.022, -0.055, y + (ax - 0.05) * 0.5) * smooth(-0.155, -0.12, y) * (1 - lp) * (1 - smooth(-0.056, -0.048, y) * smooth(0.036, 0.024, ax)); /* носът не е обрасъл */ c = mix(c, hc, j * (a.beard >= 2 ? 0.72 : a.stubble ? 0.24 : ph ? 0.05 : 0.12)); }
      if (lp > 0.45) { const m = smooth(0.45, 0.85, lp) * smooth(0.034, 0.024, ax) * smooth(0.016, 0.010, Math.abs(y + 0.0625)); c = mix(c, lip, m * (ph ? 0.18 : 1)); }
      const hl = 0.066 - smooth(0.03, 0.075, ax) * 0.045 + smooth(0.05, -0.05, z) * -0.11, sc = smooth(hl - 0.004, hl + 0.014, y) * smooth(0.105, 0.085, z + (y - 0.07) * 0.2); if (y > -0.09 && sc > 0) c = mix(c, hc, sc * (bald ? 0.30 : a.style === 3 && !a.covers && z < 0 ? 0.94 : ph && !a.covers ? 0.55 : a.covers === 'full' ? 0.5 : 0.82 - 0.9 * Math.min(0.6, hc[1])));
      if (!a.mark) c = skinPaint(a, c, x, y, z, ax); else { if (/zmey|samodiva/.test(race)) c = skinPaint(a, c, x, y, z, ax); c = markPaint(a.mark, c, U[i * 3], U[i * 3 + 1], z, Math.abs(U[i * 3]), eyP); } const wr = crease(old, x, y, z, eyP) * (ph ? 0.6 : 1); if (wr > 0.02) c = mix(c, dk, wr * (ph ? 0.12 : 0.75)); const w = ld > 0.02 && z > 0.05 ? [[B.lids, ld], [B.head, 1 - ld]] : y < -0.10 ? torsoWN(x, cy + y) : B.head; const vl = cy + y; G.vert(cx + x, vl, cz + z - wr * 0.0011, faceU(Q[i * 3], Q[i * 3 + 2]), Q[i * 3 + 1] * 5, c, w);
    }
    for (let i = 0; i < T.length; i += 3) G.tri(v0 + T[i], v0 + T[i + 1], v0 + T[i + 2]); G.finish(v0, i0);
    if (G.q > 0.6) { // слепоочията: мрежата е рядка и нормалите ѝ правят светли ивици
      const N = G.n, S = new Float32Array((mx + 1) * 4), wt = (i) => { const ax = Math.abs(p[i * 3]), y = p[i * 3 + 1], z = p[i * 3 + 2]; return smooth(0.072, 0.058, z) * smooth(-0.085, -0.055, z) * smooth(0.040, 0.055, ax) * (1 - smooth(0.0765, 0.083, ax) * smooth(0.05, 0.03, Math.abs(y + 0.012))); };
      for (let it = 0; it < 8; it++) { S.fill(0); for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) { const a = T[i + k] * 4, b = (v0 + T[i + (k + 1) % 3]) * 3; S[a] += N[b]; S[a + 1] += N[b + 1]; S[a + 2] += N[b + 2]; S[a + 3]++; } for (let i = 0; i <= mx; i++) { const w = S[i * 4 + 3] ? wt(i) * 0.8 : 0; if (w < 0.01) continue; const o = (v0 + i) * 3, l = Math.hypot(S[i * 4], S[i * 4 + 1], S[i * 4 + 2]) || 1; let q = 0; for (let k = 0; k < 3; k++) { N[o + k] = lerp(N[o + k], S[i * 4 + k] / l, w); q += N[o + k] ** 2; } q = Math.sqrt(q) || 1; for (let k = 0; k < 3; k++) N[o + k] /= q; } }
    }
    if (G.q > 0.6) { // дебелина на клепача: тясна розова ивица навътре, до под окото
      const E = lidRim(T, Q); a.rim = [...new Set(E)].map((i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2], LD[i] / 255]); const M = new Map(), v1 = G.p.length / 3, i1 = G.i.length, wet = mix(sk, '#b8504a', 0.42), dp = mix(sk, '#5a1c18', 0.75); G.set(skin, L.skin, 0.2);
      const V3 = (s, q) => [cx + s * (eyP[0] + q[0]), cy + eyP[1] + q[1], cz + eyP[2] + q[2]], rel = (i) => [Math.abs(p[i * 3]) - eyP[0], p[i * 3 + 1] - eyP[1], p[i * 3 + 2] - eyP[2]], tk = (d, u) => { const k = er * d / Math.hypot(...u); return u.map((v) => v * k); }, mixP = (u, w, t, o = 0) => { const q = u.map((v, k) => lerp(v, w[k], t)), l = Math.hypot(...q); return q.map((v) => v * (1 + o / l)); };
      const lash = lin('#1c0f0b'), rose = mix(sk, '#c4685c', 0.45), at = (i) => { let v = M.get(i); if (v !== undefined) return v; const s = Math.sign(p[i * 3]) || 1, u = rel(i), c = tk(1.006, u), ld = LD[i] / 255, w = ld > 0.02 ? [[B.lids, ld], [B.head, 1 - ld]] : B.head, dk1 = f ? 0.62 * ld : 0.52 * ld; v = G.p.length / 3; M.set(i, v); // от кожата през заобления ръб до самото око
        for (const [q, col] of [[u, mix(sk, lash, dk1 * 0.45)], [mixP(u, c, 0.22, 0.0004), mix(mix(sk, rose, 0.45), lash, dk1)], [mixP(u, c, 0.62, 0.0003), mix(rose, lash, dk1 * 0.6)], [mixP(u, c, 0.96), mix(rose, ld > 0.5 ? '#5c2c24' : '#8c3a34', 0.35 + 0.4 * ld)], [tk(0.95, u), dp]]) G.vert(...V3(s, q), i * 0.13, 0, col, w); return v; };
      for (let i = 0; i < E.length; i += 2) { const u = at(E[i]), w = at(E[i + 1]); for (const k of [0, 1, 2, 3]) G.quad(w + k, u + k, u + k + 1, w + k + 1); } G.finish(v1, i1);
      { // около какво се върти клепачът на точно това лице и колко му трябва, за да се затвори (entities.js)
        let hi3 = -9, lo3 = 9; for (const j of E) { const u = rel(j); if (Math.abs(u[0]) > 0.0045) continue; const g = Math.atan2(u[1], u[2]); hi3 = Math.max(hi3, g); lo3 = Math.min(lo3, g); } const W0 = humanDef.bindW, o = B.eyeL * 16; if (hi3 > lo3) G.lidP = [cx + eyP[0] - W0[o + 12], cy + eyP[1] - W0[o + 13], cz + eyP[2] - W0[o + 14], Math.min(0.9, hi3 - lo3 + 0.02)]; }
      { // влажната линия по долния клепач и слъзното месце; разстоянието до клепачите отива при окото
        const v2 = G.p.length / 3, i2 = G.i.length; G.set(mix([0.50, 0.38, 0.34], rose, 0.55), L.plain, 0.85); for (let i = 0; i < E.length; i += 2) { const ab = [E[i], E[i + 1]]; if (ab.some((j) => LD[j] > 12 || rel(j)[1] > -0.0012)) continue; const s = Math.sign(p[ab[0] * 3]) || 1, q = []; for (const j of ab) { const u = rel(j), c = tk(1.006, u); for (const [t, up, o] of [[0.93, 0, 0.00006], [1, 0.00008, 0.00014], [1, 0.00030, -0.00004]]) { const m = mixP(u, c, t, o); m[1] += up; q.push(G.vert(...V3(s, m), 0, 0, G.col, B.head)); } } for (const k of [0, 1]) G.quad(q[3 + k], q[k], q[k + 1], q[4 + k]); } G.finish(v2, i2);
        for (const s of [1, -1]) { let n = -1; for (const j of E) if (p[j * 3] * s > 0 && (n < 0 || p[j * 3] * s < p[n * 3] * s)) n = j; if (n < 0) continue; const u = rel(n); G.bone(B.head).set(mix(rose, '#b8584c', 0.35), L.plain, 0.45).ball(V3(s, [u[0] + 0.0014, u[1] - 0.0002, u[2] - 0.0024]), [0.0032, 0.0017, 0.0022], { n: 14, h: 10, def: (d) => 1 - 0.22 * d.x * s + 0.05 * Math.sin(d.y * 9 + d.x * 5) }); }
        const side = (up) => { const q = E.filter((j) => p[j * 3] > 0).map(rel), l = q.reduce((m, v) => v[0] < m[0] ? v : m), r = q.reduce((m, v) => v[0] > m[0] ? v : m); return [l, ...q.filter((v) => { const y = lerp(l[1], r[1], (v[0] - l[0]) / (r[0] - l[0])); return v !== l && v !== r && (up ? v[1] > y : v[1] < y); }), r].sort((m, v) => m[0] - v[0]); }, hi2 = side(true), lo2 = side(false), yat = (P, x) => { if (x <= P[0][0]) return P[0][1]; for (let j = 1; j < P.length; j++) if (x < P[j][0]) return lerp(P[j - 1][1], P[j][1], (x - P[j - 1][0]) / (P[j][0] - P[j - 1][0] || 1)); return P[P.length - 1][1]; };
        a.lidD = (x, y) => { const m = (v) => Math.max(0, Math.min(15, Math.round(v * 2000))); return m(yat(hi2, x) - y) * 16 + m(y - yat(lo2, x)); };
      }
    }
    if (f || a.kid) for (let i = 0; i <= mx; i++) { // омекотени сенки: нормалите клонят към гладката форма на главата
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], o = (v0 + i) * 3, l = Math.hypot(x, y * 0.7 + 0.012, z + 0.01) || 1, ax = Math.abs(x), w = smooth(0.0, 0.05, z) * smooth(-0.12, -0.09, y) * (1 - 0.6 * old) * Math.min(0.8, 0.34 + 0.55 * Math.exp(-(((ax - eyP[0]) / 0.024) ** 2) - (((y - eyP[1] - 0.012) / 0.013) ** 2)));
      const a1 = lerp(G.n[o], x / l, w), b1 = lerp(G.n[o + 1], (y * 0.7 + 0.012) / l, w), c1 = lerp(G.n[o + 2], (z + 0.01) / l, w), q = Math.hypot(a1, b1, c1) || 1; G.n[o] = a1 / q; G.n[o + 1] = b1 / q; G.n[o + 2] = c1 / q;
    }
    { const E = mouth(T, p), cc = f ? shade(lip, 0.34) : lin('#34100e'), zc = hs.front(0, -0.0625) - 0.011; if (E.length) { const m = G.vert(cx, cy - 0.0625, cz + zc, 0, 0, cc, B.head); G.n[m * 3] = 0; G.n[m * 3 + 1] = 0; G.n[m * 3 + 2] = 1; const hole = [[], []]; for (let i = 0; i < E.length; i += 2) { const u = E[i] * 3, w = E[i + 1] * 3, X = (p[u] + p[w]) / 2, Y = (p[u + 1] + p[w + 1]) / 2; if (Math.abs(X) > 0.016 && Y < -0.0655) hole[X > 0 ? 1 : 0].push(E[i], E[i + 1]); else G.tri(v0 + E[i + 1], v0 + E[i], m); }
      for (const H of hole) if (H.length) { let x = 0, y = 0, z = 0; for (const v of H) { x += p[v * 3]; y += p[v * 3 + 1]; z += p[v * 3 + 2]; } const k = H.length, c = G.vert(cx + x / k, cy + y / k, cz + z / k, 0, 0, mix(sk, lip, 0.35), B.head), q = v0 + H[0]; for (let j = 0; j < 3; j++) G.n[c * 3 + j] = G.n[q * 3 + j]; for (let i = 0; i < k; i += 2) G.tri(v0 + H[i + 1], v0 + H[i], c); } } }
  } else { G.set(skin, L.skin, 0.1).ball(HC, HR, { n: 20, h: 16 }); G.loft([{ c: [0, cy + 0.03, cz + 0.092], r: 0.008 }, { c: [0, cy - 0.028, cz + 0.108], r: 0.015 }, { c: [0, cy - 0.036, cz + 0.095], r: 0.006 }], { n: 7 }); G.bone(torsoW).loft([{ c: [0, 1.46, 0.0], r: 0.06 }, { c: [0, 1.62, 0.015], r: 0.055 }], { n: 12 }); }
  // очи: бяло с жилки в ъглите, тъмен пръстен около ириса; въртят се със свои кости
  const glow = race === 'samodiva' ? 0.40 : race === 'zmey' ? 0.55 : a.glowEye ? 0.8 : 0, iris = lin(eye), id = shade(eye, 0.28), wh = [0.50, 0.45, 0.41], e0 = iris[0] * 0.3 + iris[1] * 0.55 + iris[2] * 0.15, ei = glow ? iris : iris.map((v) => (e0 + (v - e0) * 0.34) * Math.max(0.045, Math.min(0.16, e0 * 0.75)) / Math.max(0.01, e0)), ed = ei.map((v) => v * 0.25); // цветът на окото за ниските качества; отблизо го рисува шейдърът
  for (const s of [1, -1]) {
    G.bone(ew(s)); const lo = G.q < 0.45, eb = iris.map((v) => Math.round(Math.sqrt(Math.min(1, v)) * 15)), kind = race === 'zmey' ? 1 : race === 'samodiva' ? 2 : glow ? 3 : 0, u0 = G.p.length / 3; // окото носи цвета и вида си в двата байта на материала; рисува го шейдърът
    G.at(cx + s * eyP[0], cy + eyP[1], cz + eyP[2], Math.PI / 2 - 0.02, 0, 0).set('#f4f0e6', lo ? L.plain : L.eye, lo ? 1 : (eb[0] * 16 + eb[1]) / 255, lo ? 0 : (eb[2] * 16 + kind) / 255);
    const ux = G.q > 1.2, fib = (d, r) => ux ? 1 + 0.30 * Math.sin(Math.atan2(d.x, d.z) * 13 + r * 6) * Math.sin(Math.atan2(d.x, d.z) * 7 + 1) + 0.35 * smooth(0.27, 0.20, r) : 1;
    G.ball([0, 0, 0], er, { n: lo ? 7 : ux ? 34 : 14, h: lo ? 5 : ux ? 30 : 14, t1: 1.62, colf: (d) => { const r = Math.acos(Math.min(1, d.y)); const sd = d.z > 0 ? 0.55 + 0.45 * smooth(0.36, 0.05, d.z) : 1, z = (q) => q.map((v) => v * sd); if (ux && r >= 0.14 && r < 0.38) return z(shade(mix(ei, ed, smooth(0.27, 0.38, r)), fib(d, r))); return r < (race === 'zmey' ? 0.05 : 0.14) ? [0.003, 0.003, 0.004] : r < 0.38 ? z(mix(ei, ed, smooth(0.27, 0.38, r))) : r < 0.42 ? z(ed) : mix(z(wh), [0.42, 0.22, 0.18], smooth(0.7, 1.2, r)); } });
    if (!lo) { for (let k = u0; k < G.p.length / 3; k++) { const X = G.p[k * 3] - cx - s * eyP[0], Y = G.p[k * 3 + 1] - cy - eyP[1], Z = G.p[k * 3 + 2] - cz - eyP[2], l = Math.hypot(X, Y) || 1, t = Math.atan2(l, Z) / l; G.u[k * 2] = X * t; G.u[k * 2 + 1] = Y * t; if (a.lidD) (G.lidB ||= []).push([k, a.lidD(X * s, Y)]); } G.set('#ffffff', L.eyefx, 0, 0.55).ball([0.0034, er * 0.955, -0.0040], [0.0017, 0.0011, 0.0017], { n: 6, h: 3 }); }
    if (glow) { G.set(eye, lo ? L.plain : L.eyefx, 0.6, glow); G.ball([0, 0.0005, 0], er, { n: 10, h: 2, t0: race === 'zmey' ? 0.04 : 0.18, t1: 0.42 }); } if (race === 'zmey') G.set('#050302', lo ? L.plain : L.eyefx, 0.4).ball([0, er * 0.965, 0], [er * 0.075, er * 0.085, er * 0.40], { n: 6, h: 5 }); G.pop();
  }
  if (hs && (f ? G.q > 0.6 : G.q > 0.9)) { G.set('#0d0908', L.plain, 0.05); if (a.rim) lashes(G, a, eyP, er, a.rim); }
  // вежди: косъмчета върху костта
  brows(G, a, eyP, (x, y) => hs ? hs.front(x, y) : 0.09, { B, HC });
  features(G, a);
}
const torsoWN = (x, y) => { const nk = smooth(1.470, 1.585, y); return [[B.head, nk], [B.chest, 1 - nk]]; };

// ---- облекло ----
/** Змейови криле на гърба: кокали и ципа, леко мърдат с костите на плаща. */
function wings(G, o) {
  const c = o.wings; for (const s of [1, -1]) { const root = [s * 0.07, 1.36, -0.13], el = [s * 0.30, 1.62, -0.26], tips = [[s * 0.86, 1.50, -0.42], [s * 0.74, 1.10, -0.40], [s * 0.48, 0.82, -0.34], [s * 0.18, 0.86, -0.24]]; const w = [[B.chest, 0.6], [B.cape1, 0.4]]; G.bone(w).set(shade(c, 0.6), L.scales, 0.3).tube([root, el], [0.032, 0.022], { n: 6 }); for (const t of tips) G.tube([el, [(el[0] + t[0]) / 2, (el[1] + t[1]) / 2 + 0.04, (el[2] + t[2]) / 2 - 0.03], t], [0.018, 0.012, 0.003], { n: 5 }); G.set('#e8d8b0', L.bone, 0.4).tube([el, [el[0] + s * 0.02, el[1] + 0.10, el[2] + 0.03]], [0.014, 0.001], { n: 5 });
    G.set(c, L.skin, 0.15); for (let i = 0; i < 3; i++) { const a = tips[i], b = tips[i + 1]; G.sheet(4, 4, (u, v) => { const e = [0, 1, 2].map((k) => lerp(a[k], b[k], u)); const sag = Math.sin(u * Math.PI) * 0.16 * v; return [0, 1, 2].map((k) => lerp(el[k], e[k], v) + (el[k] - e[k]) * sag + (k === 2 ? -0.03 * Math.sin(v * Math.PI) : 0)); }, { uv: [1, 1], two: true, back: shade(c, 0.7) }); } }
}
/** Плащ/ямурлук: тегла по костите cape1..3 */
function cape(G, o) {
  const top = 1.465, len = o.len || 1.02, hw = o.hw || 0.215; const wf = (u, v) => { const t = v * 3.2; const s = Math.abs(u - 0.5) * 2; const a = Math.max(0, 1 - Math.abs(t - 0.75)), b = Math.max(0, 1 - Math.abs(t - 1.85)), c = Math.max(0, Math.min(1, t - 1.95)); return [[B.chest, Math.max(0, 0.8 - t) + s * 0.10], [B.cape1, a], [B.cape2, b], [B.cape3, c]]; };
  const tb = (x, y) => o.tail ? 0.250 * Math.exp(-x * x * 7) * smooth(1.06, 0.62, y) : 0; /* място за змейовата опашка отдолу */ const F = (u, v) => { const x = (u - 0.5) * 2, k = Math.sqrt(v); const wr = lerp(1, 0, smooth(0, 0.16, v)); const w = hw * (1 + 0.42 * v); const fold = 0.014 * Math.sin(u * 22) * v + 0.006 * Math.sin(u * 9 + v * 5) * v; const arch = Math.cos(x * 1.35); return [Math.sin(x * 1.45) * w / Math.sin(1.45), top - len * v - (o.jag || 0) * v * v * v * Math.abs(Math.sin(u * 15.7)) + 0.012 * arch * (1 - v) - 0.04 * x * x * (1 - v), -0.085 - (o.oz || 0) * smooth(0.0, 0.07, v) - 0.058 * smooth(0, 0.2, v) - 0.055 * k * v - fold - tb(x, top - len * v) + (1 - arch) * (0.105 - 0.03 * v) * (1 + wr * 0.2)]; };
  G.set(o.col, o.layer ?? L.boucle, 0.04, 0, o.uvs || 1).sheet(14, 12, F, { uv: o.uv || [4, 6], wf, back: o.back || shade(o.col, 0.45), cf: o.cf });
  const edge = (v0, v1, layer, col, uv) => G.set(col, layer).sheet(14, 1, (u, v) => { const p = F(u, lerp(v0, v1, v)); p[2] -= 0.006; return p; }, { uv, wf: (u, v) => wf(u, lerp(v0, v1, v)), one: true });
  if (o.x && G.q > 0.45) o.x(G, F, wf); if (o.trim) edge(0.90, 0.985, o.trim, '#ffffff', [5, 1]); if (o.trim2) edge(0.80, 0.86, o.trim2, '#ffffff', [6, 1]);
  if (o.fur) { G.set(o.fur, L.fur).bone((x, y) => [[B.chest, 1]]); const pts = [[-0.19, 1.395, 0.045], [-0.185, 1.455, -0.035], [-0.10, 1.505, -0.085], [0, 1.518, -0.098], [0.10, 1.505, -0.085], [0.185, 1.455, -0.035], [0.19, 1.395, 0.045]]; G.tube(pts, (t) => 0.034 + 0.018 * Math.sin(t * Math.PI), { n: 8, uv: [2, 5] }); G.tufts(26, (t, i) => { const q = t * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(q)), e = q - k, p = [0, 1, 2].map((j) => lerp(pts[k][j], pts[k + 1][j], e)); const a = i * 2.4; return { p: [p[0], p[1] + 0.02 * Math.sin(a), p[2] - 0.015], d: [p[0] * 2, 0.5 * Math.sin(a) - 0.4, -0.7], l: 0.075, r: 0.02 }; }); }
  else { G.set(shade(o.col, 0.8), L.wool).bone(B.chest); G.tube([[-0.175, 1.43, 0.04], [-0.17, 1.468, -0.03], [-0.09, 1.50, -0.078], [0, 1.508, -0.09], [0.09, 1.50, -0.078], [0.17, 1.468, -0.03], [0.175, 1.43, 0.04]], 0.020, { n: 6 }); }
  if (o.ep) capeEpic(G, o, F, wf);
  if (o.hoodDown) { G.set(o.col, o.layer ?? L.wool).bone(B.chest).ball([0, 1.49, -0.135], [0.12, 0.075, 0.06], { n: 12, h: 8 }); }
  // пафта
  G.set('#c9992e', L.metal, 0.9).bone(B.chest); for (const s of [1, -1]) G.at(s * 0.155, 1.405, 0.088, 0, s * 0.5).ball([0, 0, 0], [0.024, 0.024, 0.009], { n: 10, h: 6 }).pop(); G.tube([[-0.15, 1.40, 0.093], [-0.07, 1.375, 0.125], [0, 1.368, 0.132], [0.07, 1.375, 0.125], [0.15, 1.40, 0.093]], 0.0055, { n: 5 });
}
function hood(G, col, layer = L.boucle) { // качулка на ямурлука
  const line = (ph) => { const k = Math.abs(ph) / Math.PI; return lerp(0.92, 2.62, smooth(0.12, 0.40, k)); };
  G.set(col, layer).bone((x, y) => { const t = smooth(HC[1] - 0.05, HC[1] - 0.17, y); return [[B.head, 1 - t], [B.chest, t]]; });
  cap(G, line, (ph, th) => 0.030 + 0.022 * smooth(1.2, 2.6, th) + 0.02 * Math.exp(-(ph * ph) / 0.2) * smooth(0.3, 0.9, th), { top: 0.045, uv: [4, 3], back: shade(col, 0.4), nv: 12, w: G.w });
  const pts = []; for (let i = 0; i <= 14; i++) { const ph = lerp(-1.75, 1.75, i / 14), th = line(ph) - 0.02, s = Math.sin(th), e = 0.036 + 0.02 * smooth(1.2, 2.6, th); pts.push([HC[0] + s * Math.sin(ph) * (HR[0] + e), HC[1] + Math.cos(th) * (HR[1] + 0.04), HC[2] + s * Math.cos(ph) * (HR[2] + e) + 0.006]); } G.set(shade(col, 0.75), layer).tube(pts, 0.012, { n: 6 });
  G.bone(B.head).set(col, layer).loft([{ c: [0, HC[1] + 0.13, HC[2] - 0.06], r: 0.05 }, { c: [0, HC[1] + 0.12, HC[2] - 0.13], r: 0.035 }, { c: [0, HC[1] + 0.07, HC[2] - 0.19], r: 0.004 }], { n: 8 });
}
/** Хлопка (чан). */
export function bell(G, x, y, z, s, col = '#b8842c') { G.at(x, y, z, 0, 0, 0, s).set(col, L.metal, 0.85); G.loft([{ c: [0, -0.075, 0], rx: 0.045, rz: 0.034, col: shade(col, 0.5) }, { c: [0, -0.072, 0], rx: 0.048, rz: 0.037 }, { c: [0, -0.02, 0], rx: 0.04, rz: 0.031 }, { c: [0, 0.012, 0], rx: 0.024, rz: 0.02 }, { c: [0, 0.02, 0], r: 0.004 }], { n: 8, cap0: true, pw: 0.8 }); G.set('#3a2a18', L.leather); G.torus([0, 0.026, 0], 0.013, 0.005, { n: 7, m: 4, ax: 'z' }); G.pop(); }
function sash(G, f, o = {}) { const y = f ? 1.045 : 1.02; G.set(o.col || '#ffffff', o.layer ?? L.sash, 0.05); band(G, f, y, o.h || 0.105, o.d || 0.016, 7, 0.012); if (o.tail !== false && cur?.race !== 'slav') { const c = o.col || '#ffffff'; G.set(o.layer ? c : '#8e1f1a', L.wool, 0, 0, 1).bone(skirtW).sheet(2, 5, (u, v) => [-0.09 + (u - 0.5) * 0.075 - v * 0.012, y - 0.02 - v * 0.26, body(f, y)[1] + body(f, y)[2] + (o.d || 0.016) + 0.026 + v * (o.fl || 0.095) + 0.004 * Math.sin(u * 9)], { uv: [2.6, 0.5] }); } }
function belt(G, f, col, buckle = '#c9a03a', o = {}) { const y = o.y || (f ? 1.045 : 1.01), d = o.d || 0.02; G.set(col, L.leather, 0.25); band(G, f, y, o.h || 0.052, d, 5, 0.006); const z = body(f, y)[1] + d + body(f, y)[2] + 0.008; G.bone(torsoW).set(buckle, L.metal, 0.95); if (f || o.pafti) { for (const s of [1, -1]) G.at(s * 0.034, y, z - 0.003, 0, s * 0.2).ball([0, 0, 0], [0.035, 0.042, 0.010], { n: 12, h: 6, def: (d2) => 1 + 0.12 * Math.sin(Math.atan2(d2.x, d2.y) * 6) }).pop(); } else { G.torus([0, y, z], 0.026, 0.006, { n: 10, m: 5, ax: 'z' }); G.box([0, y, z], [0.008, 0.05, 0.008], { b: 0.002 }); } if (G.q > (f ? 0.7 : 0.45)) for (let i = 0; i < 6; i++) { const a = 0.55 + i * 0.32; for (const s of [1, -1]) { const [rx, rz, cz] = body(f, y); G.ball([Math.sin(a * s) * (rx + d + 0.007), y, cz + Math.cos(a) * (rz + d + 0.007)], 0.008, { n: 5, h: 3 }); } } }
/** Предна бродирана пазва. */
function placket(G, f, layer, y0, y1, w, d) { G.set('#ffffff', layer).bone(torsoW).sheet(3, 8, (u, v) => { const y = lerp(y1, y0, v), [rx, rz, cz] = body(f, y), a = (u - 0.5) * 2 * w; const m = bust(f, y)(a < 0 ? a + 6.2832 : a); return [Math.sin(a) * (rx + d) * m, y, cz + Math.cos(a) * (rz + d) * m]; }, { one: true, uv: [1, 3] }); }

const SH = { bulgar: L.shev1, slav: L.shev2, thracian: L.shev3, romei: L.shev3, zmey: L.shev1, samodiva: L.shev2 };
/** Изгражда цялата фигура. a: резултат от resolveLook(). */
export function buildHuman(a, q = 1) {
  const G = new Geo(q), { f } = a, bd = bodyOf(a); G.cloth = f || a.kid ? 1 : 2; const sh = SH[a.race] ?? L.shev1, LG = a.legs; let T = a.torso; if (f && /^(robe|shirt|tunic)$/.test(T.style)) T = { ...T, long: T.style === 'robe', style: 'sukman', col: T.style === 'robe' ? T.col : T.vest || T.col || '#5a2a2a' }; const skin = a.skin;
  a.age = a.age ?? 0; a.hs = headShape(f, a.age, a.lean || 0); cur = a; kid = !!a.kid; if ((f || kid) && a.hs) feminine(a); if (kid && a.hs) childish(a); if (a.hs) { raceFace(a); G.hr = 1; if (a.gn) applyGenes(a.hs, genes({ ...a.gn, f, race: a.race, age: a.age, amt: kid ? 0.35 : 1 }), f); }
  const hd = [G.p.length / 3, 0]; head(G, a); hd[1] = G.p.length / 3; // кожата на главата и врата
  if (!a.hs) { G.set(skin, L.skin, 0.05); torso(G, f, 1.36, 1.575, 0, { uv: [2, 1] }); }
  // --- риза отдолу (винаги бяла, с шевици) ---
  const linen = a.linen || '#efe6d2', hemY = T.hem ?? (f ? 0.46 : { bulgar: 0.55, slav: 0.60, samodiva: 0.50 }[a.race] ?? 0.70), fl0 = f ? 0.095 : 0.055;
  const shirt = (o = {}) => {
    G.set(linen, L.linen, 0, 0, 0.55); torso(G, f, 0.94, 1.53, 0.010, { uv: [6, 8], wr: 1 });
    if (!o.noSkirt) { skirt(G, f, 0.955, hemY, 0.012, f ? fl0 : o.flare ?? 0.055, { uv: [6, 8] }); G.set('#ffffff', sh); hem(G, f, 0.955, hemY, 0.012, f ? fl0 : o.flare ?? 0.055, 0.075, 7); }
    placket(G, f, sh, o.y0 ?? 1.14, 1.515, 0.34, 0.016); G.set('#ffffff', sh).bone(torsoW); band(G, f, 1.533, 0.034, 0.012, 3, 0.002);
  };
  const sleeves = (o = {}) => { if (kid) return sleeves0(o); const k = f ? 0.86 : 1; switch (a.race) {
    case 'thracian': bare(); tattoos(G, a, f ? 0.80 : 1); for (const s of ['L', 'R']) { G.set(o.col || linen, o.layer ?? L.linen, 0, 0, 0.6); sleeve(G, s, [...SHO(k * (o.sh ?? 1), 0), [0.36, .073 * k]], { uv: [3, 8], wr: 1 }); G.set('#ffffff', o.trim ?? sh); sleeve(G, s, [[0.22, .0765 * k], [0.36, .0755 * k], [0.365, .058 * k]], { uv: [2, 1], vlen: false }); } return;
    case 'zmey': zmeyArms(G, a, f ? 0.86 : 1.02); for (const s of ['L', 'R']) { G.set(o.col || linen, o.layer ?? L.linen, 0, 0, 0.6); sleeve(G, s, [...SHO(k * (o.sh ?? 1), 0), [0.45, .071 * k], [0.62, .068 * k], [0.80, .070 * k], [0.94, .072 * k], [0.95, .050 * k]], { uv: [3, 8], wr: 1 }); G.set('#ffffff', o.trim ?? sh); sleeve(G, s, [[0.78, .0725 * k], [0.94, .0745 * k]], { uv: [2, 1], vlen: false }); } return;
    case 'samodiva': for (const s of ['L', 'R']) { const c = o.col || linen; G.set(c, L.linen, 0.2, 0.05, 0.6); sleeve(G, s, [...SHO(k * (o.sh ?? 1), 0), [0.45, .068 * k], [0.80, .066 * k], [1.0, .068 * k], [1.2, .072 * k], [1.4, .084], [1.6, .102], [1.78, .122], [1.90, .134]], { uv: [3, 8], wr: 0.7, two: true }); G.set('#ffffff', L.shev2, 0, 0.05); sleeve(G, s, [[1.77, .123], [1.90, .1365]], { uv: [4, 1], n: 14, vlen: false }); bareHand(s); } return;
    default: return sleeves0(o); } };
  const bareHand = (s) => { G.set(skin, L.skin, 0.06, PART.arm); const k = f ? 0.80 : 0.94; sleeve(G, s, [[1.1, .050 * k], [1.4, .049 * k], [1.7, .041 * k], [1.96, .034 * k], [2.03, .032 * k]], { uv: [2, 2] }); };
  const sleeves0 = (o = {}) => { for (const s of ['L', 'R']) { const w = o.w ?? 1, k = f ? 0.86 : 1; G.set(o.col || linen, o.layer ?? L.linen, 0, 0, 0.6); sleeve(G, s, [...SHO(k * (o.sh ?? 1), 0), [0.45, .070 * k], [0.62, .066 * k], [0.80, .067 * k], [0.90, .060 * k], [1.0, .066 * k], [1.10, .059 * k * w], [1.3, .063 * k * w], [1.5, .058 * k * w], [1.7, .062 * k * w], [1.84, .056 * k * w], [1.94, .060 * k * w]], { uv: [3, 8], wr: 1 }); G.set('#ffffff', o.trim ?? sh); sleeve(G, s, [[1.66, .0625 * k * w, null], [1.80, .0635 * k * w], [1.95, .0645 * k * w], [1.955, .045 * k * w]], { uv: [2, 1], n: 14, vlen: false }); G.set('#ffffff', o.trim ?? sh); if (!o.noUpper) sleeve(G, s, [[0.30, .0755 * k], [0.42, .0725 * k], [0.52, .0695 * k]], { uv: [2, 1], vlen: false }); } };
  const bare = () => { for (const s of ['L', 'R']) { const k = f ? 0.80 : 1; G.set(skin, L.skin, 0.06, PART.arm); sleeve(G, s, [...SHO(k, -0.012), [0.40, .062 * k], [0.55, .058 * k], [0.9, .047 * k], [1.0, .046 * k], [1.25, .053 * k], [1.6, .043 * k], [1.96, .033 * k], [2.03, .031 * k]], { uv: [2, 2] }); } };
  const bracers = (c, metal) => { if (!kid && (a.race === 'zmey' || a.race === 'samodiva')) return; if (!kid && a.race === 'thracian') { for (const s of ['L', 'R']) { const k = f ? 0.80 : 1; G.set('#b87a36', L.metal, 0.9); sleeve(G, s, [[1.66, .040 * k], [1.67, .054 * k], [1.76, .050 * k], [1.90, .046 * k], [1.92, .034 * k]], { uv: [2, 1] }); } return; } for (const s of ['L', 'R']) { const k = f ? 0.86 : 1; G.set(c, metal ? L.metal : L.leather, metal ? 0.75 : 0.25); sleeve(G, s, [[1.18, .060 * k], [1.2, .073 * k], [1.4, .070 * k], [1.62, .068 * k], [1.90, .066 * k], [1.92, .056 * k]], { uv: [2, 2] }); G.set(metal ? '#c9a03a' : shade(c, 0.5), metal ? L.metal : L.leather, 0.5); for (const t of [1.28, 1.8]) sleeve(G, s, [[t - 0.03, .064 * k], [t, .0745 * k], [t + 0.03, .064 * k]], { uv: [2, 1] }); } };
  const pauldrons = (c, layer, gl, n = 3) => { for (const s of ['L', 'R']) { const k = f ? 0.87 : 1, d = 0.021; G.set(c, layer, gl); sleeve(G, s, [[-0.31, .050 * k + d], [-0.22, .062 * k + d], [-0.10, .073 * k + d], [0.04, .078 * k + d], [0.16, .079 * k + d], [0.23, .081 * k + d], [0.235, .068 * k + d]], { uv: [2, 2] }); for (let i = 1; i < n; i++) { const t = 0.06 + i * 0.13; G.set(shade(c, 1 - i * 0.07), layer, gl); sleeve(G, s, [[t, .074 * k + d], [t + 0.08, .078 * k + d - i * 0.001], [t + 0.17, .083 * k + d - i * 0.002], [t + 0.175, .066 * k + d]], { uv: [2, 0.8] }); } } };

  /** Престилка: извезано платно отпред, следва полата. */
  const apron = (yb, d, fl, y1, wd, lay, col = '#ffffff') => { const e = (y) => d + (1 - (Math.min(0.955, y) - y1) / (0.955 - y1)) * (fl + (G.q > 0.95 ? 0.012 : 0.034)) + 0.012; const pt = (an, y, x = 0) => { const [rx, rz, cz] = body(f, Math.max(0.86, y)), t = 1 - (Math.min(0.955, y) - y1) / (0.955 - y1), m = 1 + 0.075 * t * Math.sin(an * 12 + 1) + 0.012 * t; return [Math.sin(an) * (rx + e(y) + x) * m, y, cz + t * 0.01 + Math.cos(an) * (rz + e(y) * 1.03 + x) * m]; };
    const nu = 2 * Math.max(3, Math.round(8 * Math.min(1.3, G.q))) / G.q; G.set(col, lay).bone(skirtW).sheet(nu, 9, (u, v) => { const y = lerp(0.995, yb, v); return pt((u - 0.5) * 2 * wd * lerp(0.80, 1, v), y); }, { uv: [2, 2.4], one: true }); G.set('#ffffff', sh).sheet(nu, 1, (u, v) => pt((u - 0.5) * 2 * wd, lerp(yb + 0.075, yb, v), 0.003), { uv: [2.4, 1], one: true });
    G.set('#a81c1c', L.wool); for (const s of [1, -1]) G.tube(Array.from({ length: 6 }, (_, i) => { const v = i / 5, y = lerp(0.99, yb, v); return pt(s * wd * lerp(0.80, 1, v), y, 0.001); }), 0.006, { n: 5 }); };
  const W = a.wear, N = () => G.p.length / 3, own = (w, fn) => { const v0 = N(); fn(); if (w) mark(G, w, v0); }; let K = null; if (W) K = dress(G, a); // играч: облечен само в това, което носи
  else switch (T.style) {
    case 'sukman': { // женска премяна: бяла риза, сукман с дълбоко деколте, престилка, тъкан колан с пафти
      const c = T.col, y1 = a.kid ? 0.42 : T.long ? 0.20 : 0.30, d = a.kid ? 0.028 : 0.020, fl = a.kid || T.long ? 0.150 : 0.135; const lo = G.q < 0.95; G.set(linen, L.linen, 0, 0, 0.55); torso(G, f, 1.20, 1.53, lo ? 0.008 : 0.014, { uv: [6, 8], wr: 0.4 }); if (G.q > 0.7) skirt(G, f, 0.60, y1 - 0.075, 0.010, fl * 0.62, { uv: [6, 4], k: 2 }); G.set('#ffffff', sh); hem(G, f, 0.955, y1 - 0.08, 0.010, fl * 0.96, 0.078, 8, { folds: 0.05 });
      placket(G, f, sh, 1.18, 1.515, 0.44, G.q > 0.7 ? 0.019 : 0.027); G.set('#ffffff', sh).bone(torsoW); band(G, f, 1.533, 0.034, 0.012, 3, 0.002);
      G.set(c, L.wool, 0.02, 0, 0.8); torso(G, f, 0.94, 1.27, d, { uv: [6, 8], wr: 1 }); G.bone(torsoW); const yk = (an) => { const k = Math.abs(Math.sin(an / 2)); return lerp(1.25, 1.445, smooth(0.18, 0.44, k)); }; const nu = G.seg(30, 14); G.sheet(nu / G.q, 3, (u, v) => { const an = u * 6.28318, y = lerp(yk(an), 1.262, v), [rx, rz, cz] = body(f, y), m = bust(f, y)(an), dd = (lo ? d + 0.007 : d) * (y > 1.43 ? 0.8 : 1); return [Math.sin(an) * (rx + dd) * m, y, cz + Math.cos(an) * (rz + dd) * m]; }, { uv: [6, 1.5], one: true });
      G.set('#ffffff', T.trim ?? sh); { const P2 = []; for (let i = 0; i <= 28; i++) { const an = i / 28 * 6.28318, y = yk(an), [rx, rz, cz] = body(f, y), m = bust(f, y)(an); P2.push([Math.sin(an) * (rx + d + (lo ? 0.009 : 0.002)) * m, y, cz + Math.cos(an) * (rz + d + (lo ? 0.009 : 0.002)) * m]); } G.tube(P2, 0.0095, { n: 5, uv: [1, 10] }); }
      G.set(c, L.wool, 0.02, 0, 0.8); skirt(G, f, 0.955, y1, d, fl, { k: lo ? 5 : 8, ys: lo ? [y1 + 0.085, 0.63, 0.78, 0.875] : [y1 + 0.085, 0.5, 0.6, 0.7, 0.78, 0.84, 0.9], uv: [6, 8], folds: 0.075, fn: 12, n: G.q > 0.7 ? 40 : 26 }); G.set('#ffffff', T.trim ?? sh); hem(G, f, 0.955, y1, d, fl, 0.085, 9, { lift: lo ? 0.012 : 0.007, k: 1, folds: 0.075, fn: 12, n: G.q > 0.7 ? 40 : 26 });
      if (T.long) sleeves({ col: linen, w: 1.35, sh: 0.90 }); else sleeves({ w: 1.10, sh: 0.90 }); apron(y1 + 0.13, d, fl, y1, 0.62, T.stole ?? [L.rug, L.sash, L.shev3][(a.fs || 0) % 3], T.stole ? '#ffffff' : '#ffffff');
      G.set('#ffffff', L.sash); band(G, f, 1.052, 0.085, 0.030, 5, 0.006); belt(G, f, '#4a1a16', '#d8a83c', { d: 0.040, h: 0.036, pafti: true, y: 1.052 }); break; }
    case 'robe': { // дълга бяла/тъмна риза-мантия
      const c = T.col; G.set(c, a.race === 'romei' && !a.mob ? L.brocade : L.wool, 0.02, 0, 0.7); torso(G, f, 0.94, 1.53, 0.018, { uv: [6, 8], wr: 1.2 }); skirt(G, f, 0.955, 0.15, 0.020, 0.115, { k: 8, uv: [6, 8], folds: 0.085, fn: 11 }); G.set('#ffffff', T.trim ?? sh); hem(G, f, 0.955, 0.15, 0.020, 0.115, 0.115, 8, { folds: 0.085, fn: 11 });
      placket(G, f, T.trim ?? sh, 1.10, 1.515, 0.40, 0.024); G.set('#ffffff', T.trim ?? sh).bone(torsoW); band(G, f, 1.533, 0.040, 0.018, 3, 0.004);
      if (T.stole) { G.set('#ffffff', T.stole).bone(skirtW); for (const s of [1, -1]) G.sheet(2, 9, (u, v) => { const y = lerp(0.98, 0.34, v), [, rz, cz] = body(f, Math.max(0.86, y)); return [s * 0.055 + (u - 0.5) * 0.072, y, cz + rz + 0.034 + (0.955 - Math.min(0.955, y)) * 0.150]; }, { uv: [1, 5], one: true }); }
      G.set(T.belt || (T.col === '#f2ead8' ? '#8e1f1a' : '#c9b48a'), L.wool, 0, 0, 1.4); band(G, f, 1.03, 0.052, 0.034, 9, 0.010); G.bone(skirtW); for (const q of [0.10, 0.145]) G.sheet(1, 5, (u, v) => [q + (u - 0.5) * 0.034 + 0.01 * v, 1.02 - v * (q > 0.12 ? 0.34 : 0.42), body(f, 0.97)[1] + body(f, 0.97)[2] + 0.046 + v * 0.055 - q * 0.12], { uv: [0.6, 4] }); sleeves({ col: c, trim: T.trim, w: 1.25 }); break; }
    case 'mail': case 'lamellar': {
      const lam = T.style === 'lamellar'; shirt({ flare: 0.05, y0: lam ? 1.39 : 1.48 }); const Ly = T.ly ?? (lam ? L.lamellar : L.mail), u = lam ? [4, 7] : [5, 7];
      G.set(T.col, Ly, 0.85); torso(G, f, 0.94, lam ? 1.42 : 1.51, 0.026, { uv: u }); skirt(G, f, 0.955, lam ? 0.74 : 0.72, 0.028, 0.060, { uv: u, folds: 0.03, jag: lam ? 0 : 0.012 }); if (lam) { G.set(shade(T.col, 0.92), Ly, 0.85); band(G, f, 0.80, 0.03, 0.06, 6, 0); }
      G.set(T.accent || '#a81c1c', L.leather, 0.2); hem(G, f, 0.955, lam ? 0.732 : 0.715, 0.028, 0.060, 0.022, 8, { folds: 0.03 });
      sleeves(); G.set(T.col, Ly, 0.85); for (const s of ['L', 'R']) { const k = f ? 0.87 : 1; sleeve(G, s, [...SHO(k, 0.012), [0.45, .084 * k], [0.62, .083 * k], [0.66, .074 * k]], { uv: [3, 8] }); }
      if (lam) { pauldrons(T.col, L.lamellar, 0.9); G.set('#c9a03a', L.metal, 0.95).bone(torsoW).at(0, 1.29, body(f, 1.29)[1] + 0.04).ball([0, 0, 0], [0.047, 0.047, 0.012], { n: 14, h: 6 }); G.set('#8c1616', L.metal, 0.9).ball([0, 0, 0.008], [0.018, 0.018, 0.011], { n: 8, h: 5 }).pop(); for (const s of [1, -1]) { G.set('#5b2418', L.leather, 0.2).bone(torsoW).tube([[s * 0.10, 1.40, 0.098], [s * 0.115, 1.45, 0.035], [s * 0.112, 1.455, -0.04], [s * 0.10, 1.40, -0.112]], 0.016, { n: 6 }); } }
      else { G.set(T.accent || '#7d1a1a', L.leather, 0.2).bone(torsoW); band(G, f, 1.515, 0.026, 0.028, 4, 0.004); pauldrons(mix(T.accent || '#6b2a1c', '#4a2c1c', 0.6), L.leather, 0.22, 1); }
      bracers(lam ? T.col : '#5a3a24', lam); sash(G, f, { d: 0.034, layer: L.wool, col: T.accent || '#a81c1c', h: 0.075, fl: 0.05, tail: a.race !== 'slav' || kid }); belt(G, f, '#3a2416', '#d2a83c', { d: 0.050, h: 0.034 }); break; }
    case 'leather': {
      shirt(); sleeves(); G.set(T.col, L.suede, 0.22); torso(G, f, 0.94, 1.42, 0.022, { uv: [4, 5], o: { from: 0.20, to: 6.083, two: true } }); G.set(shade(T.col, 0.92), L.suede, 0.2); skirt(G, f, 0.955, 0.79, 0.024, 0.045, { uv: [4, 4], folds: 0.02, o: { from: 0.28, to: 6.0, two: true } });
      G.set(T.accent || '#2c1c12', L.leather).bone(torsoW); for (let i = 0; i < 5; i++) { const y = 1.12 + i * 0.055, [, rz, cz] = body(f, y), z = cz + rz + 0.026; G.tube([[-0.034, y, z - 0.004], [0, y + 0.012, z + 0.004], [0.034, y + 0.024, z - 0.004]], 0.004, { n: 4 }); G.tube([[0.034, y, z - 0.004], [0, y + 0.012, z + 0.004], [-0.034, y + 0.024, z - 0.004]], 0.004, { n: 4 }); }
      if (T.fur) { G.set(T.fur, L.fur); furCollar(G); } bracers(shade(T.col, 0.8)); sash(G, f); belt(G, f, '#2c1c12', '#c9a03a', { d: 0.034, h: 0.034 }); if (T.pads) pauldrons(T.col, L.leather, 0.25, 2); break; }
    case 'fur': { // кожух: с козина навътре, обшит отпред и по ръба
      shirt(); sleeves(); const c = T.col, w = T.fur || '#e8ddc6'; G.set(c, L.suede, 0.1); torso(G, f, 0.94, 1.45, 0.030, { uv: [4, 5], o: { from: 0.30, to: 5.98, two: true } }); skirt(G, f, 0.955, 0.66, 0.032, 0.075, { uv: [4, 4], folds: 0.03, o: { from: 0.34, to: 5.94, two: true } });
      G.set(w, L.fur); for (const s of [1, -1]) { G.bone(skirtW).tube([[s * 0.05, 1.44, 0.075], [s * 0.056, 1.36, 0.128], [s * 0.054, 1.22, 0.156], [s * 0.05, 1.06, 0.142], [s * 0.058, 0.92, 0.158], [s * 0.075, 0.78, 0.196], [s * 0.085, 0.665, 0.218]], 0.024, { n: 7, uv: [2, 5] }); } G.set(w, L.fur); hem(G, f, 0.955, 0.645, 0.040, 0.080, 0.045, 7, { folds: 0.03 }); furCollar(G);
      G.set('#ffffff', L.shev2); hem(G, f, 0.955, 0.70, 0.034, 0.068, 0.05, 8, { folds: 0.03 }); for (const s of ['L', 'R']) { G.set(c, L.leather, 0.1); sleeve(G, s, [...SHO(f ? 0.87 : 1, 0.012), ...[[0.45, .086], [0.7, .080], [0.9, .082], [1.05, .074]].map(([t, r]) => [t, r * (f ? 0.87 : 1)])], { wr: 0.6 }); G.set(w, L.fur); sleeve(G, s, [[1.0, .072], [1.04, .088], [1.12, .088], [1.16, .066]].map(([t, r]) => [t, r * (f ? 0.87 : 1)]), { uv: [3, 2] }); } bracers('#5a3a24'); sash(G, f, { d: 0.036 }); break; }
    case 'kuker': { // рунтав костюм от кози кожи и чанове на пояса
      const c = T.col, c2 = T.accent || shade(c, 0.45); G.set(c, L.fur, 0, 0, 1); torso(G, f, 0.94, 1.53, 0.034, { uv: [4, 4] }); skirt(G, f, 0.955, 0.50, 0.038, 0.10, { uv: [4, 4], folds: 0.04, jag: 0.02 }); for (const s of ['L', 'R']) { G.set(c, L.fur); sleeve(G, s, [...SHO(1, 0.016), [0.45, .090], [0.9, .080], [1.4, .080], [1.85, .076], [1.9, .05]], { uv: [3, 5] }); }
      const R = rnd(7); const fc = () => { const v = R(); return v < 0.24 ? c2 : v < 0.6 ? c : shade(c, 1.35); };
      G.bone(torsoW).tufts(84, () => { const y = 1.03 + R() * 0.42, an = R() * 6.283, [rx, rz, cz] = body(f, y); return { p: [Math.sin(an) * (rx + 0.028), y, cz + Math.cos(an) * (rz + 0.028)], d: [Math.sin(an) * 0.45, -0.95, Math.cos(an) * 0.45], l: 0.12 + R() * 0.05, r: 0.026, col: fc() }; });
      G.bone(skirtW).tufts(76, () => { const y = 0.54 + R() * 0.36, an = R() * 6.283, [rx, rz, cz] = body(f, 0.87), e = 0.035 + (0.955 - y) * 0.22; return { p: [Math.sin(an) * (rx + e), y, cz + Math.cos(an) * (rz + e)], d: [Math.sin(an) * 0.35, -0.95, Math.cos(an) * 0.35], l: 0.15 + R() * 0.05, r: 0.029, col: fc() }; });
      for (const s of ['L', 'R']) G.tufts(36, () => { const t = R() * 1.8, an = R() * 6.283, p = armPt(s, t); return { p: [p[0], p[1] + Math.cos(an) * 0.03, p[2] + Math.sin(an) * 0.066], d: [Math.cos(an) * 0.55 * (s === 'L' ? 1 : -1), -0.8, Math.sin(an) * 0.6], l: 0.10, r: 0.022, col: fc(), w: armW(s, t) }; });
      G.set('#3a2416', L.leather, 0.2); band(G, f, 1.0, 0.09, 0.078, 5, 0.012); G.set('#ffffff', L.sash); band(G, f, 1.075, 0.035, 0.072, 7, 0.006); const [rx, rz, cz] = body(f, 0.98); for (let i = 0; i < 9; i++) { const an = -2.0 + i * 0.5; G.bone(skirtW); bell(G, Math.sin(an) * (rx + 0.105), 0.935 - (i % 2) * 0.03, cz + Math.cos(an) * (rz + 0.105), i % 2 ? 1.35 : 1.0, i % 2 ? '#b8842c' : '#8a6a3a'); }
      G.set('#ffffff', L.sash); { const q = strap(G, f, [[-1.5, 1.455], [-0.75, 1.36], [-0.1, 1.24], [0.65, 1.10]], 0.062, 0.028); G.bone(torsoW); for (const [an, y] of [[-0.45, 1.29], [0.12, 1.20]]) { const p = q(an, y); bell(G, p[0] * 1.08, p[1] - 0.012, p[2] + 0.024, 0.72); } } break; }
    case 'bare': { bare(); G.set(skin, L.skin, 0.06, PART.torso); torso(G, f, 0.94, 1.53, 0.004, { uv: [2, 2] }); sash(G, f, { d: 0.02 }); bracers('#5a3a24'); break; }
    case 'tunic': { // ромейска туника с клавуси
      const c = T.col; hemTunic(G, f, c, T, sh, linen); sleeves({ col: c, trim: L.shev3 }); belt(G, f, '#5a3a24', '#c9a03a', { d: 0.02 }); break; }
    default: shirt(); if (T.vest) { G.set(T.vest, L.wool, 0.02); torso(G, f, 1.0, 1.43, 0.020, { uv: [5, 6], o: { from: 0.42, to: 5.863, two: true } }); G.set('#c9992e', L.wool); for (const s of [1, -1]) G.bone(torsoW).tube([[s * 0.075, 1.43, 0.066], [s * 0.083, 1.33, 0.132], [s * 0.078, 1.2, 0.142], [s * 0.07, 1.04, 0.128]], 0.007, { n: 5 }); } sleeves(); sash(G, f); 
  }
  { const wl = a.offhand || a.weapon && (a.weapon.dual || a.weapon.big || a.weapon.kind === 'bow'), wr = a.weapon && a.weapon.kind !== 'bow'; const hc = a.race === 'zmey' && !kid ? mix(skin, a.scaleC, 0.6) : skin; if (K) { const h0 = N(); own(W.hands, () => { hand(G, 'L', hc, f ? 0.88 : 1.04, K.E.glove, !!wl); hand(G, 'R', hc, f ? 0.88 : 1.04, K.E.glove, !!wr); }); (K.bare ||= []).push([h0, N()]); } else hand(G, 'L', hc, f ? 0.88 : 1.04, T.gloves, !!wl), hand(G, 'R', hc, f ? 0.88 : 1.04, T.gloves, !!wr); }
  const lr = [N(), 0]; if (K) { lr.own = K.own; own(W.offhand, () => { if (/^ep/.test(a.amulet || '')) amuletEpic(G, a.amulet); else if (a.amulet && (G.q > 0.45 || W.offhand.q >= 3)) { const q = G.q; G.q = q * 0.7; wearAmulet(G, a.amulet, Math.max(0.004, K.E.th)); G.q = q; } }); if (/zmey|thracian/.test(a.race)) raceGear(G, { ...a, cape: a.cape || 1, torso: { style: W.shoulders || a.f && !W.chest ? 'kuker' : 'shirt', accent: W.chest ? '#4a3a2c' : '#c8b898' } }); }
  else { for (const s of ['L', 'R']) legs(G, s, f, { skin, ...LG }); lr[1] = G.p.length / 3; if (T.ep) chestEpic(G, a, T.ep); if (LG.ep) legsEpic(G, a); if (/^ep/.test(a.amulet || '')) amuletEpic(G, a.amulet); if (!kid) raceGear(G, { ...a, torso: T }); }
  // огърлица / амулет
  if (!K && a.amulet && !/^ep/.test(a.amulet)) { G.set('#3a2416', L.leather).bone(torsoW); const zf = 0.028; G.tube([[-0.085, 1.455, 0.05], [-0.055, 1.38, 0.125 + zf], [0, 1.325, 0.142 + zf], [0.055, 1.38, 0.125 + zf], [0.085, 1.455, 0.05]], 0.005, { n: 5 }); G.at(0, 1.30, 0.150 + zf); G.set('#d6a83a', L.metal, 0.95, a.amulet === 'sun' ? 0.25 : 0).ball([0, 0, 0], [0.034, 0.034, 0.010], { n: 14, h: 5 }); G.set('#7a1414', L.metal, 0.6); G.box([0, 0, 0.011], [0.007, 0.034, 0.006], { b: 0.001 }); for (const s of [1, -1]) { G.box([s * 0.014, 0, 0.010], [0.0055, 0.030, 0.006], { b: 0.001 }); } G.tube([[-0.007, 0.016, 0.012], [0, 0.002, 0.014]], 0.003, { n: 4 }); G.tube([[0.007, 0.016, 0.012], [0, 0.002, 0.014]], 0.003, { n: 4 }); G.pop(); }
  if (a.beads) { const cs = ['#b5201c', '#e8e0cc', '#d6a83a']; for (let i = 0; i < 15; i++) { const an = lerp(-1.5, 1.5, i / 14), k = Math.cos(an); G.set(cs[i % 3], L.plain, 0.6).bone(torsoW).ball([Math.sin(an) * 0.082, 1.47 - k * 0.055, 0.03 + k * 0.072], 0.0105, { n: 6, h: 4 }); } }
  if (a.pendari) { // наниз от жълтици: два реда на гърдите
    const n0 = G.q > 0.7 ? 13 : 8; for (let r = 0; r < 2; r++) { const n = n0 - r * 2; for (let i = 0; i < n; i++) { const an = lerp(-0.95 + r * 0.2, 0.95 - r * 0.2, i / (n - 1)), k = Math.cos(an * 1.25), y = 1.468 - r * 0.052 - k * (0.040 + r * 0.030), [rx, rz, cz] = body(f, Math.min(1.44, y)), m = bust(f, Math.min(1.44, y))(an), e = y > 1.44 ? 0.012 - (y - 1.44) * 1.1 : 0.030; G.set(i % 2 ? '#e8b844' : '#d8a030', L.metal, 0.98).bone(torsoW).at(Math.sin(an) * (rx + e) * m * 0.88, y, cz + Math.cos(an) * (rz + e) * m, -0.15, an).coin([0, 0, 0], 0.0125 + r * 0.002); if (r && i === (n >> 1)) G.coin([0, -0.024, 0.001], 0.020); G.pop(); } } }
  if (a.marten) for (const s of ['L']) { G.set('#ffffff', L.wool); sleeve(G, s, [[1.95, .036], [1.965, .046], [1.98, .046], [1.995, .036]], { uv: [1, 1] }); G.set('#c01818', L.wool); sleeve(G, s, [[1.99, .036], [2.0, .043], [2.015, .036]], { uv: [1, 1] }); }
  hair(G, a, { B, HC, onHead, lock }); beard(G, a, { B, HC, onHead }); earrings(G, a, { B, HC });
  own(W?.cape, () => { if (a.cape && a.cape.ep === 'e_zmey_wings') wingsEpic(G); else if (a.cape && a.cape.wings) wings(G, a.cape); else if (a.cape) cape(G, { ...(CAPE[a.cape.id] || a.cape), tail: a.race === 'zmey', oz: K ? Math.max(0.012, K.E.th) : { lamellar: 0.034, mail: 0.030, fur: 0.036, kuker: 0.062 }[T.style] || 0.012 }); }); if (a.hood && !W) hood(G, a.hood);
  if (a.head) own(W?.head, () => { if (!W || !wearHead(G, a, W.head)) headgear(G, a.head, a, { HC, HR: HR.map((v) => v + 0.006), cap, B, bell }); });
  if (a.coins && !a.covers) { const n = G.q > 0.7 ? 15 : 9; for (let i = 0; i < n; i++) { const an = lerp(-1.15, 1.15, i / (n - 1)), th = 1.02 + 0.10 * Math.cos(an * 1.2) - 0.02, q = onHead(a, an, th, 0.0125); G.set(i % 2 ? '#e8b844' : '#dca838', L.metal, 0.98).bone(B.head).at(q[0], q[1], q[2], 0.25, an).coin([0, 0, 0], 0.0095).pop(); } G.set('#8e1f1a', L.wool); G.tube(Array.from({ length: 17 }, (_, i) => { const an = lerp(-Math.PI, Math.PI, i / 16); return onHead(a, an, lerp(0.98, 1.35, smooth(1.2, 2.6, Math.abs(an))), 0.0165); }), 0.0045, { n: 5 }); }
  if (a.temple && G.q > 0.45 && a.covers !== 'full') for (const s of [1, -1]) { G.set('#e0b040', L.metal, 0.95).bone(B.head); const q = [HC[0] + s * 0.087, HC[1] - 0.050, HC[2] + 0.012]; for (let i = 0; i < (G.q > 0.7 ? 3 : 1); i++) { G.torus([q[0], q[1] - i * 0.024, q[2]], 0.012 - i * 0.001, 0.0016, { n: 10, m: 4, ax: 'x' }); G.ball([q[0], q[1] - 0.012 - i * 0.024, q[2]], 0.0035, { n: 5, h: 4 }); } }
  if ((a.race === 'samodiva' || a.wreath) && !a.covers && !a.head?.wear) { const cs = ['#e8506a', '#ffffff', '#f0c030', '#7a4ab8']; for (let i = 0; i < 16; i++) { const an = i / 16 * 6.283, y = HC[1] + 0.062 + 0.012 * Math.cos(an + 3.1); G.bone(B.head).set('#3d7a34', L.plain).at(HC[0] + Math.sin(an) * 0.106, y, HC[2] + Math.cos(an) * 0.118, 0, an); if (G.q < 0.7) { G.coin([0.014, 0, 0], 0.013, 0.002, 4); if (i % 2 === 0) G.set(cs[(i >> 1) % 4], L.plain, 0.1, 0.1).coin([0, 0.004, 0.006], 0.019, 0.004, 10, 0.55); G.pop(); continue; } for (const e of [1, -1]) { G.at(e * 0.010, -0.002 + e * 0.004, 0.002, 0.3, 0.3 * e, e * 0.5); G.ball([0, 0, 0], [0.015, 0.0065, 0.0025], { n: 6, h: 3 }); G.pop(); } if (i % 2 === 0) { G.set(cs[(i >> 1) % 4], L.plain, 0.1, 0.12).loft([[0.001, 0.003], [0.55, 0.005], [1, 0.010], [0.9, 0.012]].map(([r, z]) => ({ c: [0, 0.004, z], rx: 0.0165 * r, rz: 0.0165 * r, t: [0, 0, 1], m: (an) => 1 + 0.30 * r * Math.cos(an * 5 + i), col: shade(cs[(i >> 1) % 4], 0.62 + 0.42 * r) })), { n: 20, front: [0, 1, 0], two: true }); G.set('#e8b020', L.plain).ball([0, 0.004, 0.011], [0.0052, 0.0052, 0.0035], { n: 6, h: 4 }); } G.pop(); } }
  if (a.race === 'samodiva' && a.covers === 'full' && !a.hood && !/mask/.test(a.head?.kind)) flowers(G, Array.from({ length: q > 0.6 ? 9 : 5 }, (_, i, A) => { const an = lerp(-1.9, 1.9, i / ((q > 0.6 ? 9 : 5) - 1)); return [HC[0] + Math.sin(an) * 0.114, HC[1] + 0.058, HC[2] + Math.cos(an) * 0.132]; }), 0.019, B.head);
  if (a.fillet) { G.bone(B.head).set('#d8a83a', L.metal, 1); const n = q > 0.9 ? 25 : q > 0.6 ? 13 : 9, ring = (e, dy) => Array.from({ length: n }, (_, i) => { const an = lerp(-Math.PI, Math.PI, i / (n - 1)), p = onHead(a, an, lerp(1.06, 1.30, smooth(1.0, 2.6, Math.abs(an))), e); p[1] += dy; return p; }); G.loft(ring(0.0150, 0).map((c) => ({ c, rx: 0.0045, rz: 0.0125 })), { n: q > 0.6 ? 6 : 4, front: [0, 1, 0] }); G.set('#f4ecdc', L.plain, 0.9, 0.08); if (q > 0.6) for (const dy of q > 0.9 ? [0.0145, -0.0145] : [0.0145]) for (const p of ring(0.0165, dy)) G.ball(p, 0.0042, { n: 5, h: 3 }); G.set('#7a1f6a', L.plain, 1, 0.25).ball(onHead(a, 0, 1.06, 0.019), [0.0105, 0.012, 0.006], { n: 8, h: 5 }); }
  if (a.headband) { G.set('#ffffff', a.headband).bone(B.head); const y = HC[1] + 0.05; const N = G.seg(26, 12), v0 = G.p.length / 3, i0 = G.i.length, rr = (ph, dy) => { let th = 1.15; for (let k = 0; k < 4; k++) th = Math.acos(Math.max(-1, Math.min(1, (0.05 + dy) / skullR(a, ph, th)))); return skullR(a, ph, th) * Math.sin(th); }; const ex = a.covers ? 0.010 : 0.019; [[-0.017, -0.006], [-0.014, 0], [0.014, 0], [0.017, -0.006]].forEach(([dy, e], k) => { for (let j = 0; j <= N; j++) { const ph = j / N * Math.PI * 2, r = rr(ph, dy * 0.5) + ex + e; G.vert(HC[0] + Math.sin(ph) * r, y + dy, HC[2] + Math.cos(ph) * r, j / N * 5, [0, 0.03, 0.97, 1][k]); } }); for (let k = 0; k < 3; k++) for (let j = 0; j < N; j++) { const v = v0 + k * (N + 1) + j; G.quad(v, v + 1, v + N + 2, v + N + 1); } G.finish(v0, i0); }
  if (a.yoke) yoke(G, B); if (a.quiver) stowed(G, 'quiver', B, a); own(W?.weapon, () => { if (a.weapon) weaponInHand(G, a.weapon, B, humanDef); }); own(W?.offhand, () => { if (a.offhand) offhandInHand(G, a.offhand, B, humanDef); });
  if (kid) { // детето е по-тясно от кройките: кожата под яката и гащите под ризата се прибират навътре
    const [bx, bz, bc] = body(f, 0.955), pull = (v0, v1, y0, y1, lim) => { for (let i = v0 * 3; i < v1 * 3; i += 3) { const y = G.p[i + 1]; if (y < y0 || y > y1) continue; const [rx, rz, cz] = lim(y), x = G.p[i], z = G.p[i + 2] - cz, e = Math.hypot(x / rx, z / rz); if (e > 1) { G.p[i] = x / e; G.p[i + 2] = cz + z / e; } } };
    pull(...hd, 1.20, 1.54, (y) => { const [rx, rz, cz] = body(f, y); return [rx - 0.004, rz - 0.004, cz]; }); if (lr[1] > lr[0]) pull(...lr, 0.60, 1.05, (y) => { const q = y > 0.955 ? 0 : 0.10 * (0.955 - y) / 0.5; if (y > 0.955) { const [rx, rz, cz] = body(f, y); return [rx - 0.002, rz - 0.002, cz]; } return [bx + q, bz + q, bc]; });
  }
  if (K && a.hs && !kid) { neckFit(G, hd, K.top, (y, t) => { const [rx, rz, cz] = body(f, y), m = bust(f, y)(t), e = (y > 1.475 ? 0.6 : 1) * 0.003; return [Math.sin(t) * (rx + e) * m, cz + Math.cos(t) * (rz + e) * m]; }, 0, bd?.head); if (K.top) renorm(G, ...K.top, 1.46, 1.60); renorm(G, ...hd, 1.40, 1.545); } // основата на врата
  if (q > 0.7 && K?.bare) weld(G, [hd, ...K.bare]); // после: кожата на врата, раменете и торса се слива
  if (bd) shapeBody(G, bd, lr, f); settle(G, hd); scabbards(G, a, B, humanDef); /* след телосложението: иначе ножницата се изкривява спрямо острието */ a.hs = null; cur = null; kid = false; return G;
}
function furCollar(G) { const pts = [[-0.085, 1.385, 0.125], [-0.135, 1.44, 0.075], [-0.150, 1.485, 0.0], [-0.095, 1.515, -0.075], [0, 1.525, -0.100], [0.095, 1.515, -0.075], [0.150, 1.485, 0.0], [0.135, 1.44, 0.075], [0.085, 1.385, 0.125]]; const N = pts.length - 1; G.bone(torsoW).tube(pts, 0.034, { n: 8, uv: [2, 6] }); G.tufts(44, (t, i) => { const q = t * N, k = Math.min(N - 1, Math.floor(q)), e = q - k, p = [0, 1, 2].map((j) => lerp(pts[k][j], pts[k + 1][j], e)), l = Math.hypot(p[0], p[2]) || 1, n = [p[0] / l, 0.35, p[2] / l]; return { p: [p[0] + n[0] * 0.018, p[1] + 0.02 - (i % 3) * 0.014, p[2] + n[2] * 0.018], d: [n[0] * 0.45, -0.75, n[2] * 0.45], n, l: 0.07, r: 0.022 }; }); }
function hemTunic(G, f, c, T, sh, linen) { void linen; void sh; G.set(c, L.wool); torso(G, f, 0.94, 1.53, 0.012, { uv: [6, 8] }); skirt(G, f, 0.955, 0.58, 0.014, 0.075, { uv: [6, 8] }); G.set('#ffffff', L.shev3); hem(G, f, 0.955, 0.58, 0.014, 0.075, 0.06, 8); G.set(T.accent || '#5a1f5a', L.wool).bone(torsoW); for (const s of [1, -1]) G.sheet(1, 8, (u, v) => { const y = lerp(1.46, 1.05, v), [rx, rz, cz] = body(f, y), a = s * 0.42 + (u - 0.5) * 0.17; return [Math.sin(a) * (rx + 0.027), y, cz + Math.cos(a) * (rz + 0.027)]; }, { one: true }); G.set('#ffffff', L.shev3); band(G, f, 1.533, 0.03, 0.014, 3, 0.002); }
