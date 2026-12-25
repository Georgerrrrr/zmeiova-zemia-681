// Хора: тяло, лице, коси, бради и носия (ризи с шевици, пояси, ризници, кожуси, ямурлуци), всичко в една геометрия.
import * as THREE from 'three';
import { Geo, lin, mix, shade, smooth, lerp, rnd } from './models-geo.js';
import { L } from './models-mat.js';
import { RigDef, HB } from './models-rig.js';
import { weaponInHand, offhandInHand, headgear, stowed } from './models-gear.js';

const ARM = 0.95; // ръцете са моделирани под ъгъл, за да не се „усукват" раменете
const Z = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
const EXTRA = ['lids', 'hair1', 'hair2', 'cape1', 'cape2', 'cape3', 'skF', 'skB'];
export const humanDef = new RigDef([...HB, ...EXTRA],
  [-1, 0, 1, 2, 2, 4, 5, 6, 2, 8, 9, 10, 0, 12, 13, 14, 0, 16, 17, 18, 3, 3, 21, 2, 23, 24, 0, 0],
  [[0, 0.95, 0], [0, 0.13, 0], [0, 0.19, 0], [0, 0.29, -0.01], [0.185, 0.165, -0.01], [0.285, 0, 0], [0.255, 0, 0], [0.095, -0.035, 0], [-0.185, 0.165, -0.01], [-0.285, 0, 0], [-0.255, 0, 0], [-0.095, -0.035, 0],
    [0.1, -0.03, 0], [0, -0.43, 0.01], [0, -0.40, -0.03], [0, -0.07, 0.135], [-0.1, -0.03, 0], [0, -0.43, 0.01], [0, -0.40, -0.03], [0, -0.07, 0.135],
    [0, 0.128, 0.074], [0, 0.10, -0.115], [0, -0.22, -0.02], [0, 0.17, -0.11], [0, -0.36, -0.03], [0, -0.38, -0.03], [0, 0.0, 0.06], [0, 0.0, -0.06]],
  { uarmL: Z(-ARM), uarmR: Z(ARM) });
export const B = humanDef.ix;
const P = Object.fromEntries(humanDef.names.map((n) => [n, humanDef.pos(n)]));

// ---- тегла ----
const torsoW = (x, y) => {
  const c = smooth(1.10, 1.27, y), h = 1 - smooth(0.96, 1.12, y); const nk = smooth(1.49, 1.55, y);
  const w = [[B.hips, h], [B.spine, Math.max(0, 1 - c - h)], [B.chest, c * (1 - nk)], [B.head, nk]];
  const ar = smooth(0.125, 0.225, Math.abs(x)) * smooth(1.27, 1.36, y) * 0.72; if (ar > 0.01) { w[2][1] *= 1 - ar; w[0] = [x > 0 ? B.uarmL : B.uarmR, ar]; }
  return w;
};
const skirtW = (x, y, z) => { // пола: предница/задница следят по-напредналия крак
  const d = smooth(0.96, 0.78, y); if (d <= 0) return torsoW(x, y);
  const a = Math.atan2(x, z), side = Math.abs(Math.sin(a)), f = Math.cos(a); const s = smooth(0.35, 0.95, side), kn = smooth(0.56, 0.42, y) * 0.7;
  const t = x > 0 ? [B.thighL, B.shinL] : [B.thighR, B.shinR];
  return [[B.hips, 1 - d * 0.92], [t[0], d * (0.35 + 0.55 * s) * (1 - kn)], [f > 0 ? B.skF : B.skB, d * (0.62 - 0.6 * s)], [t[1], d * (0.35 + 0.55 * s) * kn]];
};
const legW = (s) => (x, y) => { const k = 1 - smooth(0.44, 0.55, y), a = 1 - smooth(0.08, 0.15, y), h = smooth(0.86, 0.97, y); return [[B['thigh' + s], (1 - k) * (1 - h * 0.8)], [B['shin' + s], k * (1 - a)], [B['foot' + s], k * a], [B.hips, h * 0.8]]; };

// ---- сечение на тялото ----
const TM = [[0.84, .165, .128, -.008], [0.95, .160, .118, -.004], [1.02, .148, .106, .002], [1.10, .150, .106, .004], [1.20, .170, .118, .008], [1.30, .186, .126, .008], [1.38, .188, .108, -.002], [1.43, .164, .086, -.010], [1.468, .098, .070, -.013], [1.50, .058, .060, -.010], [1.58, .054, .057, .000]];
const TF = [[0.84, .172, .134, -.010], [0.95, .164, .122, -.008], [1.02, .134, .098, .000], [1.10, .122, .092, .004], [1.20, .140, .102, .006], [1.30, .156, .108, .006], [1.38, .156, .094, -.002], [1.43, .138, .076, -.010], [1.468, .080, .060, -.013], [1.50, .046, .050, -.010], [1.58, .043, .047, .000]];
function body(f, y) { const T = f ? TF : TM; let i = 0; while (i < T.length - 2 && T[i + 1][0] < y) i++; const a = T[i], b = T[i + 1], t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)]; }
const bust = (f, y) => (t) => { const c = Math.cos(t); if (!f) return 1 + 0.05 * Math.max(0, c) * Math.exp(-(((y - 1.31) / 0.07) ** 2)) * (1 - 0.6 * Math.exp(-((t > Math.PI ? t - 6.283 : t) ** 2) / 0.02)); const k = Math.exp(-(((y - 1.27) / 0.055) ** 2)); let s = t > Math.PI ? t - 6.283 : t; return 1 + 0.26 * k * (Math.exp(-(((s - 0.5) / 0.36) ** 2)) + Math.exp(-(((s + 0.5) / 0.36) ** 2))); };
/** Горна дреха: пръстени от y0 до y1 с дебелина d. */
function torso(G, f, y0, y1, d, o = {}) {
  const ys = [...new Set([y0, ...[0.88, 0.95, 1.02, 1.08, 1.14, 1.20, 1.25, 1.30, 1.35, 1.385, 1.43, 1.468, 1.495, 1.53].filter((y) => y > y0 + 0.012 && y < y1 - 0.012), y1])];
  const R = ys.map((y) => { const [rx, rz, cz] = body(f, y), dd = d * (y > 1.44 ? 0.6 : 1) * (o.dk ? o.dk(y) : 1); return { c: [0, y, cz], rx: rx + dd, rz: rz + dd, m: bust(f, y), t: [0, 1, 0], cf: o.cf ? (t, c) => o.cf(t, y, c) : null }; });
  G.bone(o.w || torsoW).loft(R, { n: 20, front: [0, 0, 1], uv: o.uv || [6, 1], vlen: true, cap1: o.cap1, ...(o.o || {}) });
}
/** Пола/долна част: от ханша до y1 с разширение. */
function skirt(G, f, yTop, y1, d, flare, o = {}) {
  const n = o.k || 5, R = []; const folds = o.folds ?? 0.05, fn = o.fn || 9;
  for (let i = 0; i <= n; i++) { const t = i / n, y = lerp(y1, yTop, t), [rx, rz, cz] = body(f, Math.max(0.86, y)); const e = (1 - t) * flare; R.push({ c: [0, y, cz + (1 - t) * 0.01], rx: rx + d + e, rz: rz + d + e * 1.05, t: [0, 1, 0], m: (a) => 1 + folds * (1 - t) * Math.sin(a * fn + 1), dy: o.jag ? (a) => i ? 0 : o.jag * Math.sin(a * 11) : null, cf: o.cf ? (a, c) => o.cf(a, t, c) : null }); }
  G.bone(o.w || skirtW).loft(R, { n: 26, front: [0, 0, 1], uv: o.uv || [6, 1], vlen: true, two: true, ...(o.o || {}) });
}
/** Хоризонтална лента (бродерия, колан, кант) по тялото. */
function band(G, f, y, h, d, uvn = 6, bulge = 0, w) {
  const at = (yy, dd) => { const [rx, rz, cz] = body(f, Math.max(0.86, yy)); return { c: [0, yy, cz], rx: rx + dd, rz: rz + dd, t: [0, 1, 0], m: bust(f, yy) }; };
  G.bone(w || (y < 0.9 ? skirtW : torsoW)).loft([{ ...at(y - h / 2, d - 0.008), v: 0 }, { ...at(y - h / 2 + 0.004, d + bulge * 0.7), v: 0.02 }, { ...at(y, d + bulge), v: 0.5 }, { ...at(y + h / 2 - 0.004, d + bulge * 0.7), v: 0.98 }, { ...at(y + h / 2, d - 0.008), v: 1 }], { n: 22, front: [0, 0, 1], uv: [uvn, 1] });
}
/** Подгъв на пола: лента в полата на височина y1. */
function hem(G, f, yTop, y1, d, flare, h, uvn, o = {}) {
  const folds = o.folds ?? 0.05, fn = o.fn || 9; const ring = (y, v) => { const t = (y - y1) / (yTop - y1), [rx, rz, cz] = body(f, Math.max(0.86, y)), e = (1 - t) * flare + 0.004; return { c: [0, y, cz + (1 - t) * 0.01], rx: rx + d + e, rz: rz + d + e * 1.05, t: [0, 1, 0], v, m: (a) => 1 + folds * (1 - t) * Math.sin(a * fn + 1) }; };
  G.bone(skirtW).loft([ring(y1, 0), ring(y1 + h / 2, 0.5), ring(y1 + h, 1)], { n: 26, front: [0, 0, 1], uv: [uvn, 1] });
}

// ---- ръце ----
const armPt = (s, t, off = [0, 0, 0]) => { const a = P['uarm' + s], b = P['farm' + s], c = P['hand' + s]; const q = t < 1 ? [0, 1, 2].map((k) => lerp(a[k], b[k], t)) : [0, 1, 2].map((k) => lerp(b[k], c[k], t - 1)); return [q[0] + off[0], q[1] + off[1], q[2] + off[2]]; };
const armW = (s, t) => { const k = smooth(0.82, 1.18, t), h = smooth(1.93, 2.06, t), sh = 1 - smooth(-0.10, 0.24, t); return [[B['uarm' + s], (1 - k) * (1 - sh)], [B['farm' + s], k * (1 - h)], [B['hand' + s], h], [B.chest, (1 - k) * sh]]; };
/** Ръкав: list [[t, r, цвят?]] t: 0 рамо, 1 лакът, 2 китка */
function sleeve(G, s, list, o = {}) {
  G.loft(list.map(([t, r, col, layer]) => ({ c: armPt(s, t), rx: r, rz: r * (o.fz || 1), w: armW(s, t), col, layer })), { n: 12, front: [0, 0, 1], uv: o.uv || [2, 1], vlen: true, ...o });
}
function hand(G, s, skin, k, glove) {
  const sg = s === 'L' ? 1 : -1; const m = humanDef.bind('hand' + s); G.push(m); G.bone(B['hand' + s]).set(glove || skin, glove ? L.leather : L.skin, glove ? 0.15 : 0.05);
  const q = k; // юмрук около +z ос (дръжката)
  G.loft([{ c: [-0.012 * sg, 0, 0], rx: 0.026 * q, rz: 0.032 * q }, { c: [0.03 * sg, -0.002, 0], rx: 0.027 * q, rz: 0.043 * q }, { c: [0.075 * sg, 0.002, 0.002], rx: 0.025 * q, rz: 0.047 * q }, { c: [0.108 * sg, -0.008, 0.003], rx: 0.024 * q, rz: 0.046 * q }, { c: [0.126 * sg, -0.03, 0.003], rx: 0.02 * q, rz: 0.043 * q }], { n: 8, front: [0, 0, 1], pw: 0.75, cap0: true, cap1: true });
  for (let i = 0; i < 4; i++) { const z = (-0.034 + i * 0.0225) * q, r = (0.0125 - (i === 0 ? 0.002 : 0)) * q; G.tube([[0.105 * sg, -0.012, z], [0.13 * sg, -0.036, z], [0.118 * sg, -0.064, z], [0.088 * sg, -0.066, z], [0.075 * sg, -0.05, z]], [r, r * 1.05, r, r * 0.95, r * 0.8], { n: 6 }); }
  G.tube([[0.035 * sg, -0.012, 0.036 * q], [0.066 * sg, -0.04, 0.056 * q], [0.1 * sg, -0.066, 0.04 * q], [0.112 * sg, -0.068, 0.014 * q]], [0.016 * q, 0.0155 * q, 0.014 * q, 0.0105 * q], { n: 6 });
  G.pop();
}
// ---- крака ----
function legs(G, s, f, st) {
  const sg = s === 'L' ? 1 : -1, x = 0.1 * sg, W = legW(s); G.bone(W); const k = f ? 0.93 : 1;
  const { kind, col, col2, wrap, cord } = st;
  const R = (y, r, zz = 0, c, l) => ({ c: [x * (y > 0.8 ? 0.92 : 1), y, zz], r: r * k, col: c, layer: l });
  if (kind === 'bare') G.set(st.skin, L.skin).loft([R(0.07, .042, -.02), R(0.2, .05, -.02), R(0.34, .062, -.014), R(0.48, .058, .012), R(0.7, .082, .005), R(0.9, .096)], { n: 12, front: [0, 0, 1], uv: [2, 2] });
  else {
    const baggy = kind === 'poturi' ? 1 : 0.55;
    G.set(col, st.layer ?? L.wool, st.gloss || 0, 0, st.uvs || 1).loft([R(0.36, .06, -.014), R(0.42, .068 + .014 * baggy, -.004), R(0.50, .068 + .018 * baggy, .010), R(0.6, .078 + .018 * baggy, .008), R(0.74, .088 + .016 * baggy, .004), R(0.88, .098), R(0.95, .095)], { n: 14, front: [0, 0, 1], uv: [3, 4], vlen: true });
    if (st.stripe) for (const e of [1]) G.set(...st.stripe).loft([0.44, 0.6, 0.76, 0.9].map((y) => { const r = (y < 0.5 ? .084 : y < 0.7 ? .098 : .106) * k; return { c: [x + sg * e * r * 0.88, y, 0.005], rx: 0.011, rz: 0.026 }; }), { n: 6, front: [0, 0, 1], uv: [0.3, 2] });
  }
  if (st.boots) { // високи ботуши (чизми)
    const c = st.boots; G.set(c, L.leather, 0.28, 0, 1).loft([R(0.05, .052, -.022), R(0.12, .05, -.02), R(0.2, .056, -.018), R(0.32, .07, -.012), R(0.43, .074, .0), R(0.455, .08, .004), R(0.44, .07, .004)], { n: 12, front: [0, 0, 1], uv: [2, 2] });
    G.set(st.bootTrim || shade(c, 1.5), L.leather, 0.2); G.torus([x, 0.445, 0.002], .076 * k, 0.009, { n: 12, m: 5 });
    if (st.greave) G.set(...st.greave).loft([0.14, 0.24, 0.36, 0.47].map((y, i) => ({ c: [x, y, i === 3 ? 0.012 : -0.004], r: [.06, .068, .08, .076][i] * k })), { n: 8, from: -1.4, to: 1.4, front: [0, 0, 1], uv: [2, 2], two: true });
  } else if (kind !== 'bare' || wrap) { // навои с кръстосани върви
    const c = wrap || '#e6dcc6'; G.set(c, L.wool).loft([R(0.07, .046, -.022), R(0.14, .05, -.02), R(0.24, .06, -.017), R(0.34, .069, -.013), R(0.4, .068, -.004)], { n: 12, front: [0, 0, 1], uv: [2, 3], vlen: true });
    G.set(cord || '#2a1c14', L.leather, 0.1); const tw = 3; for (const dir of [1, -1]) { const pts = [], n = Math.max(10, G.seg(22)); for (let i = 0; i <= n; i++) { const t = i / n, y = 0.085 + t * 0.3, r = (lerp(0.049, 0.071, smooth(0, 0.8, t)) + 0.003) * k, a = dir * t * tw * 3.14; pts.push([x + Math.sin(a) * r, y, lerp(-0.022, -0.008, t) + Math.cos(a) * r]); } G.loft(pts.map((c2) => ({ c: c2, r: 0.0055 })), { n0: G.q > 0.6 ? 4 : 3 }); }
  }
  // стъпало
  const fW = (px, py, pz) => { const t = smooth(0.06, 0.15, pz), a = smooth(0.1, 0.16, py); return [[B['toe' + s], t * (1 - a)], [B['foot' + s], (1 - t) * (1 - a)], [B['shin' + s], a]]; }; G.bone(fW);
  const sc = st.shoe || st.boots || '#5b3a22', tz = st.boots ? 1 : 1.02; const fc = (z, y, rx, rz, c) => ({ c: [x + sg * 0.004, y, z], rx, rz, t: [0, 0, 1], col: c });
  G.set(kind === 'bare' && !wrap ? st.skin : sc, kind === 'bare' && !wrap ? L.skin : L.leather, 0.2).loft([fc(-0.092, 0.045, 0.02, 0.025), fc(-0.08, 0.045, 0.036, 0.042), fc(-0.035, 0.055, 0.042, 0.054), fc(0.02, 0.052, 0.043, 0.05), fc(0.075, 0.038, 0.048, 0.037), fc(0.125, 0.03, 0.047, 0.029), fc(0.17 * tz, 0.028, 0.036, 0.024), fc(0.197 * tz, 0.031, 0.018, 0.016), ...(st.boots ? [] : [fc(0.212, 0.044, 0.008, 0.008)])].map((r) => ({ ...r, c: [r.c[0], r.c[1] * 1, r.c[2]], rz: Math.min(r.rz, r.c[1] - 0.002) })), { n: 10, front: [0, 1, 0], pw: 0.85, cap0: true, cap1: true, uv: [2, 2] });
  if (!st.boots && kind !== 'bare') { G.set(shade(sc, 0.6), L.leather); G.tube([[x - 0.03, 0.05, 0.1], [x, 0.066, 0.085], [x + 0.03, 0.05, 0.1]], 0.005, { n: 4 }); G.tube([[x - 0.036, 0.07, 0.03], [x, 0.108, 0.034], [x + 0.036, 0.07, 0.03]], 0.0055, { n: 4 }); }
}

// ---- глава ----
export const HC = [P.head[0], P.head[1] + 0.128, P.head[2] + 0.012]; // център на черепа
const HR = [0.092, 0.128, 0.106];
function faceDef(f) {
  return (d) => {
    const fr = Math.max(0, d.z), ax = Math.abs(d.x); let x = 0, y = 0, z = 0; const jaw = smooth(0.05, -0.95, d.y);
    x -= d.x * HR[0] * jaw * (f ? 0.30 : 0.10); if (!f) x += Math.sign(d.x) * 0.007 * Math.exp(-(((d.y + 0.5) / 0.22) ** 2)) * smooth(0.3, 0.6, ax);
    z += 0.016 * smooth(-0.45, -0.8, d.y) * fr * (f ? 0.75 : 1.1); y += 0.012 * smooth(-0.85, -1, d.y);
    z -= 0.012 * fr * fr * smooth(0.5, 0, Math.abs(d.y)); // плоско лице
    z += (f ? 0.003 : 0.009) * Math.exp(-(((d.y - 0.20) / 0.09) ** 2)) * fr * smooth(0.75, 0.2, ax);
    z -= 0.011 * Math.exp(-(((d.y - 0.03) / 0.10) ** 2)) * Math.exp(-(((ax - 0.36) / 0.16) ** 2)) * fr;
    x += Math.sign(d.x) * 0.005 * Math.exp(-(((d.y + 0.12) / 0.14) ** 2)) * smooth(0.45, 0.7, ax) * smooth(-0.1, 0.4, d.z);
    z -= 0.01 * smooth(-0.1, -0.9, d.z) * smooth(0, -0.8, d.y); // тил
    return [x, y, z];
  };
}
/** Шапка/коса: покрива черепа до ъгъл lim(ph) (ph=0 отпред). off е дебелина. */
export function cap(G, lim, off, o = {}) {
  const [cx, cy, cz] = HC; const F = (u, v) => { const ph = -Math.PI + u * Math.PI * 2, tm = lim(ph), th = tm * (o.pow ? v ** o.pow : v); const e = typeof off === 'function' ? off(ph, th, v) : off; const s = Math.sin(th), hb = smooth(0, -0.8, Math.cos(th)) * 0.01; return [cx + s * Math.sin(ph) * (HR[0] + e), cy + Math.cos(th) * (HR[1] + (o.top ?? e)), cz + s * Math.cos(ph) * (HR[2] + e) - (Math.cos(ph) < 0 ? hb * -1 : 0)]; };
  G.bone(o.w ?? B.head).sheet(o.nu || 24, o.nv || 9, F, { uv: o.uv || [4, 1], one: o.one, back: o.back, cf: o.cf });
}
function head(G, a) {
  const { f, skin, hairC, eye, race } = a; const [cx, cy, cz] = HC; G.bone(B.head);
  const lip = mix(skin, f ? '#a8302e' : '#8c3a30', f ? 0.55 : 0.32), blush = mix(skin, '#c8402c', 0.28), sk = lin(skin);
  G.set(skin, L.skin, 0.07).ball(HC, HR, { n: 24, h: 20, def: faceDef(f), colf: (d) => { const ax = Math.abs(d.x); let c = sk; const ck = Math.exp(-(((ax - 0.55) / 0.2) ** 2) - (((d.y + 0.25) / 0.18) ** 2)) * smooth(0, 0.5, d.z); c = mix(c, blush, ck * 0.8); if (d.z > 0) c = mix(c, shade(sk, 0.62), 0.55 * Math.exp(-(((ax - 0.36) / 0.13) ** 2) - (((d.y - 0.02) / 0.08) ** 2))); if (!f && a.stubble && d.y < -0.25 && d.z > -0.2) c = mix(c, hairC, 0.22 * smooth(-0.25, -0.5, d.y)); return c; } });
  // нос
  G.loft([{ c: [0, cy + 0.030, cz + 0.092], rx: 0.009, rz: 0.008 }, { c: [0, cy + 0.008, cz + 0.104], rx: 0.0095, rz: 0.010 }, { c: [0, cy - 0.016, cz + (f ? 0.112 : 0.117)], rx: f ? 0.0115 : 0.0145, rz: 0.013 }, { c: [0, cy - 0.029, cz + 0.107], rx: f ? 0.013 : 0.018, rz: 0.012, col: mix(skin, '#c0402a', 0.12) }, { c: [0, cy - 0.036, cz + 0.098], rx: 0.010, rz: 0.008, col: shade(skin, 0.6) }], { n: 8, front: [0, 0, 1], cap0: true, cap1: true });
  // уста
  G.set(lip, L.skin, 0.25); const my = cy - 0.062, mz = cz + 0.0955; G.tube([[-0.024, my, mz - 0.010], [-0.011, my + 0.003, mz], [0, my + 0.001, mz + 0.002], [0.011, my + 0.003, mz], [0.024, my, mz - 0.010]], [0.0015, 0.0048, 0.0052, 0.0048, 0.0015], { n: 6 }); G.tube([[-0.02, my - 0.003, mz - 0.008], [0, my - 0.0075, mz + 0.001], [0.02, my - 0.003, mz - 0.008]], [0.001, 0.0062, 0.001], { n: 6 });
  // уши
  for (const s of [1, -1]) { G.set(skin, L.skin, 0.05).at(cx + s * 0.089, cy - 0.002, cz - 0.012, 0, s * 0.35, s * -0.12); G.ball([0, 0, 0], [0.011, 0.029, 0.018], { n: 8, h: 6 }); G.set(blush).ball([s * 0.005, 0.001, 0.003], [0.008, 0.019, 0.010], { n: 6, h: 5 }); if (race === 'samodiva' || race === 'zmey') G.set(skin, L.skin).loft([{ c: [0, 0.01, -0.004], rx: 0.007, rz: 0.014 }, { c: [s * 0.012, 0.036, -0.022], rx: 0.004, rz: 0.007 }, { c: [s * 0.018, 0.055, -0.034], r: 0.001 }], { n: 6 }); G.pop(); }
  if (f && race !== 'zmey') for (const s of [1, -1]) { G.set('#d8a83a', L.metal, 0.9); G.torus([cx + s * 0.093, cy - 0.042, cz - 0.006], 0.011, 0.0022, { n: 10, m: 4, ax: 'x' }); }
  // очи
  const ey = cy + 0.004, ex = 0.0345, ezz = cz + 0.0815, er = f ? 0.0185 : 0.0168; const glow = race === 'samodiva' ? 0.25 : race === 'zmey' ? 0.35 : 0;
  for (const s of [1, -1]) {
    G.at(s * ex, ey, ezz, Math.PI / 2 - 0.02, 0, 0).set('#f4f0e6', L.plain, 0.9, 0); const iris = lin(eye), dk = shade(eye, 0.35);
    G.ball([0, 0, 0], er, { n: 12, h: 12, t1: 1.7, colf: (d) => d.y > 0.955 ? [0.004, 0.004, 0.006] : d.y > 0.82 ? mix(iris, dk, smooth(0.88, 0.82, d.y)) : d.y > 0.78 ? dk : [0.86, 0.82, 0.76] }); G.pop();
    if (glow) { G.at(s * ex, ey, ezz, Math.PI / 2 - 0.02, 0, 0).set(eye, L.plain, 0.6, glow); G.ball([0, 0.0006, 0], er, { n: 10, h: 2, t0: 0.32, t1: 0.55 }); G.pop(); }
    // клепачи: горният е на кост „lids"
    G.bone(B.lids).set(shade(skin, f ? 0.62 : 0.78), L.skin, 0.05); G.at(s * ex, ey, ezz, 0, 0, s * (f ? 0.10 : -0.03)); const lr = er * 1.10; const o0 = 0.30;
    G.ball([0, 0, 0], [lr, lr, lr], { n: 10, h: 5, p0: -Math.PI / 2 - 0.1, p1: Math.PI / 2 + 0.1, t0: 0.05, t1: Math.PI / 2 - o0 }); if (f) { G.set('#1c1210', L.hair); G.tube([[-lr * 0.95, lr * 0.18, lr * 0.30], [-lr * 0.5, lr * 0.36, lr * 0.90], [0, lr * 0.40, lr * 1.01], [lr * 0.5, lr * 0.36, lr * 0.90], [lr * 0.95, lr * 0.18, lr * 0.30]], 0.0019, { n: 4 }); } G.pop();
    G.bone(B.head).set(shade(skin, 0.82), L.skin); G.at(s * ex, ey, ezz); G.ball([0, 0, 0], [lr, lr, lr], { n: 10, h: 3, p0: -Math.PI / 2, p1: Math.PI / 2, t0: Math.PI / 2 + 0.52, t1: Math.PI - 0.1 }); G.pop();
    // вежди
    const bw = f ? 0.0032 : 0.0062, by = cy + (f ? 0.033 : 0.029); G.set(shade(hairC, 0.72), L.hair); G.tube([[s * 0.013, by - (f ? 0 : 0.004), cz + 0.105], [s * 0.034, by + 0.007, cz + 0.0995], [s * 0.058, by + 0.001, cz + 0.082]], [bw, bw * 1.15, bw * 0.35], { n: 5 });
  }
  if (race === 'zmey') { // люспи по слепоочията и рогца
    const c = mix(skin, '#1f7a52', 0.65); G.set(c, L.scales, 0.5, 0, 1); for (const s of [1, -1]) for (let i = 0; i < 7; i++) { const t = i / 6, a2 = lerp(0.35, 1.25, t); G.at(cx + s * Math.sin(a2 + 0.25) * 0.092, cy + 0.055 - Math.abs(t - 0.4) * 0.09, cz + Math.cos(a2 + 0.25) * 0.104, -0.2, s * (a2 + 0.2), 0); G.ball([0, 0, 0], [0.011, 0.014, 0.004], { n: 6, h: 4 }); G.pop(); }
    if (!a.covers) for (const s of [1, -1]) { G.set('#3a2c22', L.bone, 0.4); const h = [[0.045, 0.085, 0.045], [0.062, 0.118, 0.035], [0.070, 0.148, 0.008], [0.066, 0.172, -0.028]]; G.tube(h.map(([x, y, z]) => [s * x, cy + y, cz + z]), [0.016, 0.013, 0.009, 0.001], { n: 7, cols: ['#2a1f18', '#4a382a', '#8a6a48', '#e0b870'] }); }
  }
}
function hair(G, a) {
  const { f, style: st, hairC, race } = a; const [cx, cy, cz] = HC; const c = hairC; G.set(c, L.hair, 0.28, race === 'samodiva' ? 0.10 : 0, 1);
  const line = (front, side, back) => (ph) => { const k = Math.abs(ph) / Math.PI; return k < 0.32 ? lerp(front, side, smooth(0.12, 0.32, k)) : lerp(side, back, smooth(0.32, 0.55, k)); };
  const vol = (b) => (ph, th) => b * (0.35 + 0.65 * smooth(0, 0.5, th)) + 0.004 * Math.sin(ph * 9) * smooth(0.2, 1, th);
  const covered = a.covers === 'full'; if (covered && st !== 1 && st !== 2 && st !== 3) return;
  const flow = (o) => { // дълга коса по гърба
    const n = o.n || 7; G.bone((x, y) => { const t = smooth(cy - 0.02, cy - 0.30, y), t2 = smooth(cy - 0.22, cy - 0.5, y); return [[B.head, 1 - t], [B.hair1, t * (1 - t2)], [B.hair2, t * t2]]; });
    for (let i = 0; i < n; i++) { const u = (i / (n - 1) - 0.5) * 2, an = Math.PI + u * o.sp, l = o.len * (1 - 0.22 * Math.abs(u) + 0.06 * Math.sin(i * 5)); const X = Math.sin(an), Zz = Math.cos(an); const w = o.w || 0.034; G.loft([{ c: [cx + X * 0.082, cy + 0.045, cz + Zz * 0.09], rx: w * 0.8, rz: 0.015 }, { c: [cx + X * 0.099, cy - 0.04, cz + Zz * 0.110], rx: w, rz: 0.021 }, { c: [cx + X * 0.105, cy - l * 0.45, cz + Zz * 0.118 - 0.008], rx: w * 1.05, rz: 0.022 }, { c: [cx + X * 0.100 + 0.006 * Math.sin(i * 3), cy - l * 0.8, cz + Zz * 0.112 - 0.018], rx: w * 0.85, rz: 0.018 }, { c: [cx + X * 0.085, cy - l, cz + Zz * 0.100 - 0.012], rx: 0.004, rz: 0.003 }], { n: 7, front: [X, 0, Zz], uv: [1, 1] }); }
  };
  const braid = (pts, r, w) => { const n = G.seg(9, 5); G.bone(w); const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))); for (let i = 0; i < n; i++) { const p = cv.getPoint((i + 0.5) / n), q = cv.getPoint(Math.min(1, (i + 1.5) / n)); G.at(p.x, p.y, p.z, Math.atan2(q.z - p.z, -(q.y - p.y)) * -1, 0, Math.atan2(q.x - p.x, -(q.y - p.y))); const k = r * (1 - 0.35 * i / n); G.ball([0, 0, 0], [k * 1.15, p.distanceTo(q) * 0.72, k], { n: 7, h: 5, def: (d) => 1 + 0.18 * Math.sin(d.y * 3 + (i & 1 ? 1 : -1) * d.x * 3) }); G.pop(); } const e = cv.getPoint(1); G.set('#a81c1c', L.wool).ball([e.x, e.y, e.z], [r * 0.75, r * 0.6, r * 0.75], { n: 6, h: 4 }); G.set(c, L.hair, 0.25).loft([{ c: [e.x, e.y, e.z], r: r * 0.6 }, { c: [e.x, e.y - 0.045, e.z], r: r * 0.75 }, { c: [e.x, e.y - 0.085, e.z], r: 0.002 }], { n: 6 }); };
  const backW = (x, y) => { const t = smooth(cy + 0.02, cy - 0.12, y), t2 = smooth(cy - 0.14, cy - 0.42, y); return [[B.head, 1 - t], [B.hair1, t * (1 - t2)], [B.hair2, t * t2]]; };
  const hatted = a.covers;
  if (!covered) {
    const e = hatted ? 0.004 : f ? 0.017 : 0.013;
    if (st === 0) { cap(G, line(1.02, 1.42, 2.15), vol(e), { one: true }); if (!hatted) G.bone(B.head).tufts(f ? 14 : 20, (u, i) => { const an = (i * 2.4) % 6.28, th = 0.25 + (i % 5) * 0.17, s = Math.sin(th); return { p: [cx + s * Math.sin(an) * 0.095, cy + Math.cos(th) * 0.135, cz + s * Math.cos(an) * 0.11], d: [Math.sin(an) * 0.4, 0.15, -0.55 + Math.cos(an) * 0.4], l: 0.05, r: 0.017 }; }); }
    else if (st === 1) { cap(G, line(f ? 0.98 : 1.05, f ? 1.75 : 1.6, 2.2), vol(e), { one: true }); }
    else if (st === 2) { cap(G, line(1.0, 1.62, 2.1), vol(e * 0.8), { one: true }); }
    else if (st === 3) { cap(G, line(0.96, 1.72, 2.15), vol(e * 0.9), { one: true }); }
    else if (st === 4) { G.set(mix(a.skin, hairC, 0.45), L.skin).bone(B.head); cap(G, line(1.05, 1.4, 2.1), 0.0022, { one: true }); G.set(c, L.hair, 0.25); if (!hatted) { G.bone(B.head).ball([cx, cy + 0.118, cz - 0.03], [0.045, 0.026, 0.045], { n: 9 }); } }
    else { cap(G, line(0.95, 1.7, 2.2), (ph, th) => e + 0.012 * smooth(0.2, 1, th) + 0.008 * Math.sin(ph * 7) * Math.sin(th * 6), { one: true }); if (!hatted) G.bone(B.head).tufts(34, (u, i) => { const an = 0.75 + ((i * 1.7) % 4.8), th = 0.5 + (i % 6) * 0.26, s = Math.sin(th); return { p: [cx + s * Math.sin(an) * 0.108, cy + Math.cos(th) * 0.135, cz + s * Math.cos(an) * 0.12], d: [Math.sin(an) * 0.5, -0.5, Math.cos(an) * 0.5], l: 0.055, r: 0.022 }; }); }
  }
  G.set(c, L.hair, 0.28, race === 'samodiva' ? 0.10 : 0);
  if (st === 1) flow({ len: f ? 0.44 : 0.27, sp: 1.5, n: 9 });
  else if (st === 2) braid([[cx, cy + 0.0, cz - 0.118], [cx + 0.004, cy - 0.12, cz - 0.142], [cx, cy - 0.28, cz - 0.150], [cx + 0.01, cy - (f ? 0.55 : 0.40), cz - 0.152]], 0.027, backW);
  else if (st === 3) for (const s of [1, -1]) braid([[cx + s * 0.082, cy - 0.04, cz + 0.0], [cx + s * 0.105, cy - 0.13, cz + 0.045], [cx + s * 0.098, cy - 0.27, cz + 0.105], [cx + s * 0.088, cy - (f ? 0.46 : 0.36), cz + 0.128]], 0.022, (x, y) => { const t = smooth(cy - 0.02, cy - 0.2, y); return [[B.head, 1 - t], [B.chest, t]]; });
  else if (st === 4 && !covered) braid(hatted ? [[cx, cy - 0.02, cz - 0.115], [cx, cy - 0.15, cz - 0.14], [cx, cy - 0.33, cz - 0.145]] : [[cx, cy + 0.135, cz - 0.04], [cx + 0.01, cy + 0.11, cz - 0.11], [cx + 0.004, cy - 0.04, cz - 0.150], [cx, cy - 0.30, cz - 0.150]], 0.023, backW);
}
function beard(G, a) {
  const { hairC, beard: b } = a; if (!b || a.f) return; const [cx, cy, cz] = HC; G.bone(B.head).set(shade(hairC, 0.92), L.hair, 0.15);
  for (const s of [1, -1]) G.tube([[0, cy - 0.044, cz + 0.112], [s * 0.022, cy - 0.050, cz + 0.107], [s * 0.044, cy - (b === 1 ? 0.074 : 0.070), cz + 0.088], [s * 0.056, cy - (b === 1 ? 0.108 : 0.086), cz + 0.074]], [0.008, 0.0105, 0.008, 0.001], { n: 6 });
  if (b >= 2) { const len = b === 3 ? 0.17 : 0.045; G.bone((x, y) => { const t = smooth(cy - 0.12, cy - 0.30, y) * 0.75; return [[B.head, 1 - t], [B.chest, t]]; });
    G.sheet(16, 8, (u, v) => { const ph = lerp(-1.62, 1.62, u), k = Math.cos(ph * 0.92), th0 = lerp(1.60, 2.04, smooth(1.4, 0.5, Math.abs(ph))), th = lerp(th0, 2.75, Math.min(1, v * 1.35)), s = Math.sin(th), e = 0.013 + 0.010 * Math.sin(v * 3.1) + 0.0035 * Math.sin(u * 40); const dn = Math.max(0, v - 0.55) / 0.45; const y = cy + Math.cos(th) * (HR[1] + e) - dn * len * (0.35 + 0.65 * k); return [cx + s * Math.sin(ph) * (HR[0] + e) * (1 - dn * 0.45) + Math.sin(ph) * 0.03 * dn, y, cz + s * Math.cos(ph) * (HR[2] + e) + 0.022 * smooth(0.3, 0.7, v) * k + dn * 0.02]; }, { uv: [3, 1.2] });
    if (b === 3) for (let i = 0; i < 5; i++) { const u = (i - 2) / 2; G.loft([{ c: [u * 0.042, cy - 0.12, cz + 0.085 - Math.abs(u) * 0.02], rx: 0.02, rz: 0.018 }, { c: [u * 0.034, cy - 0.20, cz + 0.105 - Math.abs(u) * 0.02], rx: 0.018, rz: 0.018 }, { c: [u * 0.02, cy - 0.30 + Math.abs(u) * 0.05, cz + 0.105], r: 0.002 }], { n: 6 }); }
  }
}

// ---- облекло ----
/** Змейови криле на гърба: кокали и ципа, леко мърдат с костите на плаща. */
function wings(G, o) {
  const c = o.wings; for (const s of [1, -1]) { const root = [s * 0.07, 1.36, -0.13], el = [s * 0.30, 1.62, -0.26], tips = [[s * 0.86, 1.50, -0.42], [s * 0.74, 1.10, -0.40], [s * 0.48, 0.82, -0.34], [s * 0.18, 0.86, -0.24]]; const w = [[B.chest, 0.6], [B.cape1, 0.4]]; G.bone(w).set(shade(c, 0.6), L.scales, 0.3).tube([root, el], [0.032, 0.022], { n: 6 }); for (const t of tips) G.tube([el, [(el[0] + t[0]) / 2, (el[1] + t[1]) / 2 + 0.04, (el[2] + t[2]) / 2 - 0.03], t], [0.018, 0.012, 0.003], { n: 5 }); G.set('#e8d8b0', L.bone, 0.4).tube([el, [el[0] + s * 0.02, el[1] + 0.10, el[2] + 0.03]], [0.014, 0.001], { n: 5 });
    G.set(c, L.skin, 0.15); for (let i = 0; i < 3; i++) { const a = tips[i], b = tips[i + 1]; G.sheet(4, 4, (u, v) => { const e = [0, 1, 2].map((k) => lerp(a[k], b[k], u)); const sag = Math.sin(u * Math.PI) * 0.16 * v; return [0, 1, 2].map((k) => lerp(el[k], e[k], v) + (el[k] - e[k]) * sag + (k === 2 ? -0.03 * Math.sin(v * Math.PI) : 0)); }, { uv: [1, 1], two: true, back: shade(c, 0.7) }); } }
}
/** Плащ/ямурлук: тегла по костите cape1..3 */
function cape(G, o) {
  const top = 1.465, len = o.len || 1.02, hw = o.hw || 0.215; const wf = (u, v) => { const t = v * 3.2; const s = Math.abs(u - 0.5) * 2; const a = Math.max(0, 1 - Math.abs(t - 0.75)), b = Math.max(0, 1 - Math.abs(t - 1.85)), c = Math.max(0, Math.min(1, t - 1.95)); return [[B.chest, Math.max(0, 0.8 - t) + s * 0.10], [B.cape1, a], [B.cape2, b], [B.cape3, c]]; };
  const F = (u, v) => { const x = (u - 0.5) * 2, k = Math.sqrt(v); const wr = lerp(1, 0, smooth(0, 0.16, v)); const w = hw * (1 + 0.42 * v); const fold = 0.014 * Math.sin(u * 22) * v + 0.006 * Math.sin(u * 9 + v * 5) * v; const arch = Math.cos(x * 1.35); return [Math.sin(x * 1.45) * w / Math.sin(1.45), top - len * v + 0.012 * arch * (1 - v) - 0.04 * x * x * (1 - v), -0.085 - 0.058 * smooth(0, 0.2, v) - 0.055 * k * v - fold + (1 - arch) * (0.105 - 0.03 * v) * (1 + wr * 0.2)]; };
  G.set(o.col, o.layer ?? L.wool, 0.04, 0, o.uvs || 1).sheet(14, 12, F, { uv: o.uv || [4, 6], wf, back: o.back || shade(o.col, 0.45) });
  const edge = (v0, v1, layer, col, uv) => G.set(col, layer).sheet(14, 1, (u, v) => { const p = F(u, lerp(v0, v1, v)); p[2] -= 0.006; return p; }, { uv, wf: (u, v) => wf(u, lerp(v0, v1, v)), one: true });
  if (o.trim) edge(0.90, 0.985, o.trim, '#ffffff', [5, 1]); if (o.trim2) edge(0.80, 0.86, o.trim2, '#ffffff', [6, 1]);
  if (o.fur) { G.set(o.fur, L.fur).bone((x, y) => [[B.chest, 1]]); const pts = [[-0.19, 1.395, 0.045], [-0.185, 1.455, -0.035], [-0.10, 1.505, -0.085], [0, 1.518, -0.098], [0.10, 1.505, -0.085], [0.185, 1.455, -0.035], [0.19, 1.395, 0.045]]; G.tube(pts, (t) => 0.034 + 0.018 * Math.sin(t * Math.PI), { n: 8, uv: [2, 5] }); G.tufts(26, (t, i) => { const q = t * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(q)), e = q - k, p = [0, 1, 2].map((j) => lerp(pts[k][j], pts[k + 1][j], e)); const a = i * 2.4; return { p: [p[0], p[1] + 0.02 * Math.sin(a), p[2] - 0.015], d: [p[0] * 2, 0.5 * Math.sin(a) - 0.4, -0.7], l: 0.075, r: 0.02 }; }); }
  else { G.set(shade(o.col, 0.8), L.wool).bone(B.chest); G.tube([[-0.175, 1.43, 0.04], [-0.17, 1.468, -0.03], [-0.09, 1.50, -0.078], [0, 1.508, -0.09], [0.09, 1.50, -0.078], [0.17, 1.468, -0.03], [0.175, 1.43, 0.04]], 0.020, { n: 6 }); }
  if (o.hoodDown) { G.set(o.col, o.layer ?? L.wool).bone(B.chest).ball([0, 1.49, -0.135], [0.12, 0.075, 0.06], { n: 12, h: 8 }); }
  // пафта
  G.set('#c9992e', L.metal, 0.9).bone(B.chest); for (const s of [1, -1]) G.at(s * 0.155, 1.405, 0.088, 0, s * 0.5).ball([0, 0, 0], [0.024, 0.024, 0.009], { n: 10, h: 6 }).pop(); G.tube([[-0.15, 1.40, 0.093], [-0.07, 1.375, 0.125], [0, 1.368, 0.132], [0.07, 1.375, 0.125], [0.15, 1.40, 0.093]], 0.0055, { n: 5 });
}
function hood(G, col, layer = L.wool) { // качулка на ямурлука
  const line = (ph) => { const k = Math.abs(ph) / Math.PI; return lerp(0.92, 2.62, smooth(0.12, 0.40, k)); };
  G.set(col, layer).bone((x, y) => { const t = smooth(HC[1] - 0.05, HC[1] - 0.17, y); return [[B.head, 1 - t], [B.chest, t]]; });
  cap(G, line, (ph, th) => 0.030 + 0.022 * smooth(1.2, 2.6, th) + 0.02 * Math.exp(-(ph * ph) / 0.2) * smooth(0.3, 0.9, th), { top: 0.045, uv: [4, 3], back: shade(col, 0.4), nv: 12, w: G.w });
  const pts = []; for (let i = 0; i <= 14; i++) { const ph = lerp(-1.75, 1.75, i / 14), th = line(ph) - 0.02, s = Math.sin(th), e = 0.036 + 0.02 * smooth(1.2, 2.6, th); pts.push([HC[0] + s * Math.sin(ph) * (HR[0] + e), HC[1] + Math.cos(th) * (HR[1] + 0.04), HC[2] + s * Math.cos(ph) * (HR[2] + e) + 0.006]); } G.set(shade(col, 0.75), layer).tube(pts, 0.012, { n: 6 });
  G.bone(B.head).set(col, layer).loft([{ c: [0, HC[1] + 0.13, HC[2] - 0.06], r: 0.05 }, { c: [0, HC[1] + 0.12, HC[2] - 0.13], r: 0.035 }, { c: [0, HC[1] + 0.07, HC[2] - 0.19], r: 0.004 }], { n: 8 });
}
/** Хлопка (чан). */
export function bell(G, x, y, z, s, col = '#b8842c') { G.at(x, y, z, 0, 0, 0, s).set(col, L.metal, 0.85); G.loft([{ c: [0, -0.075, 0], rx: 0.045, rz: 0.034, col: shade(col, 0.5) }, { c: [0, -0.072, 0], rx: 0.048, rz: 0.037 }, { c: [0, -0.02, 0], rx: 0.04, rz: 0.031 }, { c: [0, 0.012, 0], rx: 0.024, rz: 0.02 }, { c: [0, 0.02, 0], r: 0.004 }], { n: 8, cap0: true, pw: 0.8 }); G.set('#3a2a18', L.leather); G.torus([0, 0.026, 0], 0.013, 0.005, { n: 7, m: 4, ax: 'z' }); G.pop(); }
function sash(G, f, o = {}) { const y = f ? 1.045 : 1.02; G.set(o.col || '#ffffff', o.layer ?? L.sash, 0.05); band(G, f, y, o.h || 0.105, o.d || 0.016, 7, 0.012); if (o.tail !== false) { const c = o.col || '#ffffff'; G.set(c, o.layer ?? L.sash).bone(skirtW).sheet(2, 5, (u, v) => [-0.09 + (u - 0.5) * 0.075 - v * 0.012, y - 0.02 - v * 0.26, body(f, y)[1] + (o.d || 0.016) + 0.018 + v * (o.fl || 0.045) + 0.004 * Math.sin(u * 9)], { uv: [2.6, 0.5] }); } }
function belt(G, f, col, buckle = '#c9a03a', o = {}) { const y = o.y || (f ? 1.045 : 1.01), d = o.d || 0.02; G.set(col, L.leather, 0.25); band(G, f, y, o.h || 0.052, d, 5, 0.006); const z = body(f, y)[1] + d + body(f, y)[2] + 0.008; G.bone(torsoW).set(buckle, L.metal, 0.95); if (f || o.pafti) { for (const s of [1, -1]) G.at(s * 0.034, y, z - 0.003, 0, s * 0.2).ball([0, 0, 0], [0.035, 0.042, 0.010], { n: 12, h: 6, def: (d2) => 1 + 0.12 * Math.sin(Math.atan2(d2.x, d2.y) * 6) }).pop(); } else { G.torus([0, y, z], 0.026, 0.006, { n: 10, m: 5, ax: 'z' }); G.box([0, y, z], [0.008, 0.05, 0.008], { b: 0.002 }); } for (let i = 0; i < 6; i++) { const a = 0.55 + i * 0.32; for (const s of [1, -1]) { const [rx, rz, cz] = body(f, y); G.ball([Math.sin(a * s) * (rx + d + 0.007), y, cz + Math.cos(a) * (rz + d + 0.007)], 0.008, { n: 5, h: 3 }); } } }
/** Предна бродирана пазва. */
function placket(G, f, layer, y0, y1, w, d) { G.set('#ffffff', layer).bone(torsoW).sheet(3, 8, (u, v) => { const y = lerp(y1, y0, v), [rx, rz, cz] = body(f, y), a = (u - 0.5) * 2 * w; const m = bust(f, y)(a < 0 ? a + 6.2832 : a); return [Math.sin(a) * (rx + d) * m, y, cz + Math.cos(a) * (rz + d) * m]; }, { one: true, uv: [1, 3] }); }

const SH = { bulgar: L.shev1, slav: L.shev2, thracian: L.shev3, romei: L.shev3, zmey: L.shev1, samodiva: L.shev2 };
/** Изгражда цялата фигура. a: резултат от resolveLook(). */
export function buildHuman(a, q = 1) {
  const G = new Geo(q), { f } = a; const sh = SH[a.race] ?? L.shev1, T = a.torso, LG = a.legs; const skin = a.skin;
  head(G, a);
  G.set(skin, L.skin, 0.05); torso(G, f, 1.36, 1.575, 0, { uv: [2, 1] });
  // --- риза отдолу (винаги бяла, с шевици) ---
  const linen = a.linen || '#efe6d2', hemY = T.hem ?? (f ? 0.60 : 0.70);
  const shirt = (o = {}) => {
    G.set(linen, L.wool, 0, 0, 1); torso(G, f, 0.94, 1.485, 0.010, { uv: [6, 8] });
    if (!o.noSkirt) { skirt(G, f, 0.955, hemY, 0.012, o.flare ?? 0.055, { uv: [6, 8] }); G.set('#ffffff', sh); hem(G, f, 0.955, hemY, 0.012, o.flare ?? 0.055, 0.075, 7); }
    placket(G, f, sh, 1.14, 1.47, 0.34, 0.016); G.set('#ffffff', sh).bone(torsoW); band(G, f, 1.487, 0.034, 0.012, 3, 0.002);
  };
  const sleeves = (o = {}) => { for (const s of ['L', 'R']) { const w = o.w ?? 1, k = f ? 0.86 : 1; G.set(o.col || linen, o.layer ?? L.wool, 0, 0, 1); sleeve(G, s, [[-0.10, .050 * k], [0.02, .074 * k], [0.25, .073 * k], [0.6, .064 * k], [0.95, .058 * k], [1.3, .057 * k * w], [1.7, .058 * k * w], [1.94, .060 * k * w]], { uv: [3, 8] }); G.set('#ffffff', o.trim ?? sh); sleeve(G, s, [[1.66, .0625 * k * w, null], [1.80, .0635 * k * w], [1.95, .0645 * k * w], [1.955, .045 * k * w]], { uv: [2, 5.0], n: 14, vlen: false }); G.set('#ffffff', o.trim ?? sh); if (!o.noUpper) sleeve(G, s, [[0.30, .0755 * k], [0.42, .0725 * k], [0.52, .0695 * k]], { uv: [2, 1], vlen: false }); } };
  const bare = () => { for (const s of ['L', 'R']) { const k = f ? 0.80 : 1; G.set(skin, L.skin, 0.06); sleeve(G, s, [[-0.08, .045 * k], [0.03, .070 * k], [0.22, .070 * k], [0.5, .061 * k], [0.9, .047 * k], [1.0, .046 * k], [1.25, .053 * k], [1.6, .043 * k], [1.96, .033 * k], [2.03, .031 * k]], { uv: [2, 2] }); } };
  const bracers = (c, metal) => { for (const s of ['L', 'R']) { const k = f ? 0.86 : 1; G.set(c, metal ? L.metal : L.leather, metal ? 0.75 : 0.25); sleeve(G, s, [[1.18, .060 * k], [1.2, .066 * k], [1.55, .060 * k], [1.92, .050 * k], [1.94, .044 * k]], { uv: [2, 2] }); G.set(metal ? '#c9a03a' : shade(c, 0.5), metal ? L.metal : L.leather, 0.5); for (const t of [1.28, 1.8]) sleeve(G, s, [[t - 0.03, .056 * k], [t, (t < 1.5 ? .069 : .056) * k], [t + 0.03, .050 * k]], { uv: [2, 1] }); } };
  const pauldrons = (c, layer, gl, n = 3) => { for (const s of ['L', 'R']) { const sg = s === 'L' ? 1 : -1; for (let i = 0; i < n; i++) { const t = 0.02 + i * 0.17, c0 = armPt(s, t); G.set(shade(c, 1 - i * 0.08), layer, gl).bone([[B['uarm' + s], 0.8], [B.chest, 0.2 * (n - i) / n]]); G.at(c0[0] + sg * 0.004, c0[1] + 0.008, c0[2], 0, 0, sg * (-ARM + 0.45)); G.ball([0, 0, 0], [(0.112 - i * 0.009) * (f ? 0.86 : 1), 0.075, (0.104 - i * 0.008) * (f ? 0.86 : 1)], { n: 12, h: 5, t1: 1.45, uv: [3, 0.6] }); G.pop(); } } };

  switch (T.style) {
    case 'robe': { // дълга бяла/тъмна риза-мантия
      const c = T.col; G.set(c, L.wool, 0.02); torso(G, f, 0.94, 1.485, 0.018, { uv: [6, 8] }); skirt(G, f, 0.955, 0.15, 0.020, 0.115, { k: 8, uv: [6, 8], folds: 0.07 }); G.set('#ffffff', T.trim ?? sh); hem(G, f, 0.955, 0.15, 0.020, 0.115, 0.115, 8, { folds: 0.07 });
      placket(G, f, T.trim ?? sh, 1.10, 1.475, 0.40, 0.024); G.set('#ffffff', T.trim ?? sh).bone(torsoW); band(G, f, 1.487, 0.040, 0.018, 3, 0.004);
      if (T.stole) { G.set('#ffffff', T.stole).bone(skirtW); for (const s of [1, -1]) G.sheet(2, 9, (u, v) => { const y = lerp(0.98, 0.34, v), [, rz, cz] = body(f, Math.max(0.86, y)); return [s * 0.055 + (u - 0.5) * 0.072, y, cz + rz + 0.034 + (0.955 - Math.min(0.955, y)) * 0.150]; }, { uv: [1, 5], one: true }); }
      sleeves({ col: c, trim: T.trim, w: 1.25 }); break; }
    case 'mail': case 'lamellar': {
      const lam = T.style === 'lamellar'; shirt({ flare: 0.05 }); const Ly = lam ? L.lamellar : L.mail, u = lam ? [4, 7] : [5, 7];
      G.set(T.col, Ly, 0.85); torso(G, f, 0.94, lam ? 1.40 : 1.47, 0.026, { uv: u }); skirt(G, f, 0.955, lam ? 0.74 : 0.72, 0.028, 0.060, { uv: u, folds: 0.03, jag: lam ? 0 : 0.012 }); if (lam) { G.set(shade(T.col, 0.92), Ly, 0.85); band(G, f, 0.80, 0.03, 0.06, 6, 0); }
      G.set(T.accent || '#a81c1c', L.leather, 0.2); hem(G, f, 0.955, lam ? 0.732 : 0.715, 0.028, 0.060, 0.022, 8, { folds: 0.03 });
      sleeves(); G.set(T.col, Ly, 0.85); for (const s of ['L', 'R']) { const k = f ? 0.87 : 1; sleeve(G, s, [[-0.08, .070 * k], [0.03, .087 * k], [0.3, .086 * k], [0.62, .082 * k], [0.66, .074 * k]], { uv: [3, 8] }); }
      if (lam) { pauldrons(T.col, L.lamellar, 0.9); G.set('#c9a03a', L.metal, 0.95).bone(torsoW).at(0, 1.29, body(f, 1.29)[1] + 0.04).ball([0, 0, 0], [0.047, 0.047, 0.012], { n: 14, h: 6 }); G.set('#8c1616', L.metal, 0.9).ball([0, 0, 0.008], [0.018, 0.018, 0.011], { n: 8, h: 5 }).pop(); for (const s of [1, -1]) { G.set('#5b2418', L.leather, 0.2).bone(torsoW).tube([[s * 0.10, 1.40, 0.098], [s * 0.115, 1.45, 0.035], [s * 0.112, 1.455, -0.04], [s * 0.10, 1.40, -0.112]], 0.016, { n: 6 }); } }
      else { G.set(T.accent || '#7d1a1a', L.leather, 0.2).bone(torsoW); band(G, f, 1.475, 0.026, 0.028, 4, 0.004); pauldrons(T.accent || '#6b2a1c', L.leather, 0.25, 1); }
      bracers(lam ? T.col : '#5a3a24', lam); sash(G, f, { d: 0.034, layer: L.wool, col: T.accent || '#a81c1c', h: 0.075, fl: 0.05 }); belt(G, f, '#3a2416', '#d2a83c', { d: 0.050, h: 0.034 }); break; }
    case 'leather': {
      shirt(); sleeves(); G.set(T.col, L.leather, 0.22); torso(G, f, 0.94, 1.42, 0.022, { uv: [4, 5], o: { from: 0.20, to: 6.083, two: true } }); G.set(shade(T.col, 0.92), L.leather, 0.2); skirt(G, f, 0.955, 0.79, 0.024, 0.045, { uv: [4, 4], folds: 0.02, o: { from: 0.28, to: 6.0, two: true } });
      G.set(T.accent || '#2c1c12', L.leather).bone(torsoW); for (let i = 0; i < 5; i++) { const y = 1.12 + i * 0.055, [, rz, cz] = body(f, y), z = cz + rz + 0.026; G.tube([[-0.034, y, z - 0.004], [0, y + 0.012, z + 0.004], [0.034, y + 0.024, z - 0.004]], 0.004, { n: 4 }); G.tube([[0.034, y, z - 0.004], [0, y + 0.012, z + 0.004], [-0.034, y + 0.024, z - 0.004]], 0.004, { n: 4 }); }
      if (T.fur) { G.set(T.fur, L.fur); furCollar(G); } bracers(shade(T.col, 0.8)); sash(G, f); belt(G, f, '#2c1c12', '#c9a03a', { d: 0.034, h: 0.034 }); if (T.pads) pauldrons(T.col, L.leather, 0.25, 2); break; }
    case 'fur': { // кожух: с козина навътре, обшит отпред и по ръба
      shirt(); sleeves(); const c = T.col, w = T.fur || '#e8ddc6'; G.set(c, L.leather, 0.1); torso(G, f, 0.94, 1.45, 0.030, { uv: [4, 5], o: { from: 0.30, to: 5.98, two: true } }); skirt(G, f, 0.955, 0.66, 0.032, 0.075, { uv: [4, 4], folds: 0.03, o: { from: 0.34, to: 5.94, two: true } });
      G.set(w, L.fur); for (const s of [1, -1]) { G.bone(skirtW).tube([[s * 0.05, 1.44, 0.075], [s * 0.056, 1.36, 0.128], [s * 0.054, 1.22, 0.156], [s * 0.05, 1.06, 0.142], [s * 0.058, 0.92, 0.158], [s * 0.075, 0.78, 0.196], [s * 0.085, 0.665, 0.218]], 0.024, { n: 7, uv: [2, 5] }); } G.set(w, L.fur); hem(G, f, 0.955, 0.645, 0.040, 0.080, 0.045, 7, { folds: 0.03 }); furCollar(G);
      G.set('#ffffff', L.shev2); hem(G, f, 0.955, 0.70, 0.034, 0.068, 0.05, 8, { folds: 0.03 }); for (const s of ['L', 'R']) { G.set(c, L.leather, 0.1); sleeve(G, s, [[-0.08, .072], [0.03, .088], [0.3, .086], [0.7, .078], [1.05, .074]].map(([t, r]) => [t, r * (f ? 0.87 : 1)])); G.set(w, L.fur); sleeve(G, s, [[1.0, .072], [1.04, .088], [1.12, .088], [1.16, .066]].map(([t, r]) => [t, r * (f ? 0.87 : 1)]), { uv: [3, 2] }); } bracers('#5a3a24'); sash(G, f, { d: 0.036 }); break; }
    case 'kuker': { // рунтав костюм от кози кожи и чанове на пояса
      const c = T.col, c2 = T.accent || shade(c, 0.45); G.set(c, L.fur, 0, 0, 1); torso(G, f, 0.94, 1.485, 0.034, { uv: [4, 4] }); skirt(G, f, 0.955, 0.50, 0.038, 0.10, { uv: [4, 4], folds: 0.04, jag: 0.02 }); for (const s of ['L', 'R']) { G.set(c, L.fur); sleeve(G, s, [[-0.08, .075], [0.03, .095], [0.4, .092], [0.9, .080], [1.4, .080], [1.85, .076], [1.9, .05]], { uv: [3, 5] }); }
      const R = rnd(7); const fc = () => { const v = R(); return v < 0.24 ? c2 : v < 0.6 ? c : shade(c, 1.35); };
      G.bone(torsoW).tufts(84, () => { const y = 1.03 + R() * 0.42, an = R() * 6.283, [rx, rz, cz] = body(f, y); return { p: [Math.sin(an) * (rx + 0.028), y, cz + Math.cos(an) * (rz + 0.028)], d: [Math.sin(an) * 0.45, -0.95, Math.cos(an) * 0.45], l: 0.12 + R() * 0.05, r: 0.026, col: fc() }; });
      G.bone(skirtW).tufts(76, () => { const y = 0.54 + R() * 0.36, an = R() * 6.283, [rx, rz, cz] = body(f, 0.87), e = 0.035 + (0.955 - y) * 0.22; return { p: [Math.sin(an) * (rx + e), y, cz + Math.cos(an) * (rz + e)], d: [Math.sin(an) * 0.35, -0.95, Math.cos(an) * 0.35], l: 0.15 + R() * 0.05, r: 0.029, col: fc() }; });
      for (const s of ['L', 'R']) G.tufts(36, () => { const t = R() * 1.8, an = R() * 6.283, p = armPt(s, t); return { p: [p[0], p[1] + Math.cos(an) * 0.03, p[2] + Math.sin(an) * 0.066], d: [Math.cos(an) * 0.55 * (s === 'L' ? 1 : -1), -0.8, Math.sin(an) * 0.6], l: 0.10, r: 0.022, col: fc(), w: armW(s, t) }; });
      G.set('#3a2416', L.leather, 0.2); band(G, f, 1.0, 0.09, 0.062, 5, 0.012); G.set('#ffffff', L.sash); band(G, f, 1.075, 0.035, 0.055, 7, 0.006); const [rx, rz, cz] = body(f, 0.98); for (let i = 0; i < 9; i++) { const an = -2.0 + i * 0.5; G.bone(skirtW); bell(G, Math.sin(an) * (rx + 0.105), 0.935 - (i % 2) * 0.03, cz + Math.cos(an) * (rz + 0.105), i % 2 ? 1.35 : 1.0, i % 2 ? '#b8842c' : '#8a6a3a'); }
      G.set('#ffffff', L.sash).bone(torsoW).tube([[-0.16, 1.46, 0.03], [-0.10, 1.34, 0.165], [0.02, 1.22, 0.182], [0.14, 1.08, 0.150]], 0.022, { n: 6, uv: [1, 3] }); G.bone(torsoW); bell(G, -0.055, 1.27, 0.200, 0.72); bell(G, 0.055, 1.175, 0.198, 0.72); break; }
    case 'bare': { bare(); G.set(skin, L.skin, 0.06); torso(G, f, 0.94, 1.485, 0.004, { uv: [2, 2] }); sash(G, f, { d: 0.02 }); bracers('#5a3a24'); break; }
    case 'tunic': { // ромейска туника с клавуси
      const c = T.col; hemTunic(G, f, c, T, sh, linen); sleeves({ col: c, trim: L.shev3 }); belt(G, f, '#5a3a24', '#c9a03a', { d: 0.02 }); break; }
    default: shirt(); if (T.vest) { G.set(T.vest, L.wool, 0.02); torso(G, f, 1.0, 1.43, 0.020, { uv: [5, 6], o: { from: 0.42, to: 5.863, two: true } }); G.set('#c9992e', L.wool); for (const s of [1, -1]) G.bone(torsoW).tube([[s * 0.075, 1.43, 0.066], [s * 0.083, 1.33, 0.132], [s * 0.078, 1.2, 0.142], [s * 0.07, 1.04, 0.128]], 0.007, { n: 5 }); } sleeves(); sash(G, f); if (f) { G.set('#ffffff', L.rug).bone(skirtW).sheet(5, 8, (u, v) => { const a2 = (u - 0.5) * 1.25, y = lerp(0.99, hemY + 0.06, v), [rx, rz, cz] = body(f, Math.max(0.86, y)), e = 0.026 + (0.955 - Math.min(0.955, y)) * 0.23; return [Math.sin(a2) * (rx + e), y, cz + Math.cos(a2) * (rz + e)]; }, { uv: [1, 1], one: true }); belt(G, f, '#6a1a1a', '#d6a83a', { d: 0.032, h: 0.05, pafti: true }); }
  }
  for (const s of ['L', 'R']) hand(G, s, skin, f ? 0.88 : 1.04, T.gloves);
  for (const s of ['L', 'R']) legs(G, s, f, { skin, ...LG });
  // огърлица / амулет
  if (a.amulet) { G.set('#3a2416', L.leather).bone(torsoW); const zf = 0.028; G.tube([[-0.085, 1.455, 0.05], [-0.055, 1.38, 0.125 + zf], [0, 1.325, 0.142 + zf], [0.055, 1.38, 0.125 + zf], [0.085, 1.455, 0.05]], 0.005, { n: 5 }); G.at(0, 1.30, 0.150 + zf); G.set('#d6a83a', L.metal, 0.95, a.amulet === 'sun' ? 0.25 : 0).ball([0, 0, 0], [0.034, 0.034, 0.010], { n: 14, h: 5 }); G.set('#7a1414', L.metal, 0.6); G.box([0, 0, 0.011], [0.007, 0.034, 0.006], { b: 0.001 }); for (const s of [1, -1]) { G.box([s * 0.014, 0, 0.010], [0.0055, 0.030, 0.006], { b: 0.001 }); } G.tube([[-0.007, 0.016, 0.012], [0, 0.002, 0.014]], 0.003, { n: 4 }); G.tube([[0.007, 0.016, 0.012], [0, 0.002, 0.014]], 0.003, { n: 4 }); G.pop(); }
  if (a.beads) { const cs = ['#b5201c', '#e8e0cc', '#d6a83a']; for (let i = 0; i < 15; i++) { const an = lerp(-1.5, 1.5, i / 14), k = Math.cos(an); G.set(cs[i % 3], L.plain, 0.6).bone(torsoW).ball([Math.sin(an) * 0.082, 1.47 - k * 0.055, 0.03 + k * 0.072], 0.0105, { n: 6, h: 4 }); } }
  if (a.marten) for (const s of ['L']) { G.set('#ffffff', L.wool); sleeve(G, s, [[1.95, .036], [1.965, .046], [1.98, .046], [1.995, .036]], { uv: [1, 1] }); G.set('#c01818', L.wool); sleeve(G, s, [[1.99, .036], [2.0, .043], [2.015, .036]], { uv: [1, 1] }); }
  hair(G, a); beard(G, a);
  if (a.cape && a.cape.wings) wings(G, a.cape); else if (a.cape) cape(G, a.cape); if (a.hood) hood(G, a.hood);
  if (a.head) headgear(G, a.head, a, { HC, HR, cap, B, bell });
  if (a.race === 'samodiva' && !a.covers) { const cs = ['#e8506a', '#ffffff', '#f0c030', '#7a4ab8']; for (let i = 0; i < 16; i++) { const an = i / 16 * 6.283, y = HC[1] + 0.062 + 0.012 * Math.cos(an + 3.1); G.bone(B.head).set('#3d7a34', L.plain).at(HC[0] + Math.sin(an) * 0.106, y, HC[2] + Math.cos(an) * 0.118, 0, an); G.ball([0.012, -0.004, 0], [0.02, 0.009, 0.008], { n: 5, h: 3 }); if (i % 2 === 0) { G.set(cs[(i >> 1) % 4], L.plain, 0.1, 0.12).ball([0, 0.004, 0.008], [0.017, 0.017, 0.010], { n: 7, h: 4, def: (d) => 1 + 0.25 * Math.sin(Math.atan2(d.x, d.y) * 5) }); G.set('#f0c030', L.plain).ball([0, 0.004, 0.017], 0.005, { n: 4, h: 3 }); } G.pop(); } }
  if (a.headband) { G.set('#ffffff', a.headband).bone(B.head); const y = HC[1] + 0.05; G.loft([[-0.016, 0.016], [0, 0.0175], [0.016, 0.0145]].map(([dy, e], i) => ({ c: [0, y + dy, HC[2]], rx: HR[0] + e - 0.008, rz: HR[2] + e - 0.006, t: [0, 1, 0], v: i / 2 })), { n: 20, front: [0, 0, 1], uv: [5, 1] }); }
  if (a.quiver) stowed(G, 'quiver', B, a); if (a.weapon) weaponInHand(G, a.weapon, B, humanDef); if (a.offhand) offhandInHand(G, a.offhand, B, humanDef);
  return G;
}
function furCollar(G) { const pts = [[-0.095, 1.405, 0.105], [-0.135, 1.455, 0.02], [-0.095, 1.495, -0.06], [0, 1.51, -0.086], [0.095, 1.495, -0.06], [0.135, 1.455, 0.02], [0.095, 1.405, 0.105]]; G.bone(torsoW).tube(pts, 0.032, { n: 8, uv: [2, 6] }); G.tufts(20, (t, i) => { const q = t * 6, k = Math.min(5, Math.floor(q)), e = q - k, p = [0, 1, 2].map((j) => lerp(pts[k][j], pts[k + 1][j], e)); return { p, d: [p[0] * 4, 0.2 * Math.sin(i * 2), p[2] * 4 + 0.1], l: 0.06, r: 0.017 }; }); }
function hemTunic(G, f, c, T, sh, linen) { void linen; void sh; G.set(c, L.wool); torso(G, f, 0.94, 1.485, 0.012, { uv: [6, 8] }); skirt(G, f, 0.955, 0.58, 0.014, 0.075, { uv: [6, 8] }); G.set('#ffffff', L.shev3); hem(G, f, 0.955, 0.58, 0.014, 0.075, 0.06, 8); G.set(T.accent || '#5a1f5a', L.wool).bone(torsoW); for (const s of [1, -1]) G.sheet(1, 8, (u, v) => { const y = lerp(1.46, 1.05, v), [rx, rz, cz] = body(f, y), a = s * 0.42 + (u - 0.5) * 0.17; return [Math.sin(a) * (rx + 0.018), y, cz + Math.cos(a) * (rz + 0.018)]; }, { one: true }); G.set('#ffffff', L.shev3); band(G, f, 1.487, 0.03, 0.014, 3, 0.002); }
