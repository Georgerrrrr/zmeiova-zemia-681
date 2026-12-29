// Голото тяло: мускули под кожата и сливане на шевовете, където врат, рамене, длани и торс се срещат.
import { smooth } from './models-geo.js';

const g = (v, m, s) => Math.exp(-(((v - m) / s) ** 2));
/** Релеф на мъжкия торс (метри навън) на ъгъл an (0 = отпред, ±π) и височина y. */
export function torsoRelief(an, y) {
  const a = Math.abs(an), front = smooth(1.55, 1.15, a), back = smooth(1.7, 2.2, a); let h = 0;
  const low = 1.283 + 0.020 * smooth(0.45, 1.0, a) + 0.010 * smooth(0.22, 0.06, a); // гърди: долният ръб е ясен, горният се губи към ключицата
  h += 0.0125 * smooth(low - 0.006, low + 0.030, y) * smooth(1.425, 1.335, y) * smooth(0.02, 0.20, a) * smooth(1.18, 0.72, a);
  h -= 0.0026 * g(y, low - 0.006, 0.010) * smooth(0.10, 0.22, a) * smooth(1.05, 0.75, a);
  h -= 0.0045 * g(a, 0, 0.055) * smooth(1.262, 1.30, y) * smooth(1.43, 1.39, y);
  h += 0.0055 * g(y, 1.437 + 0.016 * smooth(0.2, 1.1, a), 0.0085) * smooth(0.10, 0.22, a) * smooth(1.25, 0.8, a); h -= 0.0045 * g(y, 1.458 + 0.012 * a, 0.010) * smooth(0.25, 0.45, a) * smooth(1.2, 0.8, a); // ключица и ямката над нея
  h -= 0.0060 * g(a, 0, 0.085) * g(y, 1.447, 0.014);
  const ab = smooth(0.985, 1.03, y) * smooth(1.272, 1.245, y) * front; // коремни мускули
  h += 0.0042 * ab * smooth(0.02, 0.11, a) * smooth(0.40, 0.29, a); h -= 0.0036 * ab * g(a, 0, 0.042); h -= 0.0030 * ab * g(a, 0.43 + 0.10 * (y - 1.12), 0.065);
  for (const q of [1.226, 1.172, 1.118]) h -= 0.0034 * g(y, q + 0.010 * a, 0.0068) * smooth(0.40, 0.30, a) * smooth(0.02, 0.07, a);
  h -= 0.0080 * Math.exp(-((an / 0.060) ** 2) - (((y - 1.066) / 0.0085) ** 2));
  h += 0.0030 * smooth(0.55, 0.75, a) * smooth(1.35, 1.1, a) * Math.sin((y + 0.075 * a) * 150) * g(y, 1.225, 0.035); // зъбчатият мускул по ребрата
  h += 0.0060 * g(a, 1.0, 0.45) * g(y, 1.015, 0.035);
  if (back > 0) { h -= back * 0.0080 * g(a, Math.PI, 0.085) * smooth(0.98, 1.04, y) * smooth(1.46, 1.40, y); h += back * 0.0075 * g(a, Math.PI - 0.27, 0.15) * smooth(1.22, 1.08, y) * smooth(0.96, 1.02, y); h += back * 0.0095 * g(a, Math.PI - 0.60, 0.26) * g(y, 1.355, 0.055); h -= back * 0.0040 * g(a, Math.PI - 0.42 - (y - 1.30) * 1.4, 0.06) * g(y, 1.315, 0.06); h += back * 0.0050 * g(a, Math.PI - 0.85, 0.28) * g(y, 1.24, 0.07); }
  return h;
}
/** Цвят по торса: зърна, пъп, сянка под гърдите. Връща [тъмно, зачервено]. */
export const torsoTint = (an, y) => { const a = Math.abs(an), n = Math.hypot((a - 0.60) * 0.155, (y - 1.318) * 0.95); return [0.55 * Math.exp(-((an / 0.045) ** 2) - (((y - 1.066) / 0.007) ** 2)), smooth(0.0125, 0.0085, n) * 0.75 + 0.10 * g(y, 1.445, 0.02) * smooth(1.2, 0.5, a)]; };
export const NIPPLE = (an, y) => { const n = Math.hypot((Math.abs(an) - 0.60) * 0.155, (y - 1.318) * 0.95); return 0.0028 * smooth(0.0065, 0.002, n) + 0.0010 * smooth(0.0125, 0.009, n); };
/** Мускули по ръката: множител на радиуса; a = 0 отпред, t: 0 рамо, 1 лакът, 2 китка; k сила; s страна (1 лява). */
export const armRelief = (k, s) => (a, t) => {
  const c = Math.cos(a), out = Math.sin(a) * s; let m = 1;
  m += k * (0.11 * smooth(-0.35, 0.05, t) * smooth(0.42, 0.18, t) * (0.35 + 0.65 * smooth(-0.6, 0.8, out)) - 0.085 * g(t, 0.41, 0.075) * smooth(-0.3, 0.7, out)); // делта и вдлъбнатината под нея
  m += k * (0.16 * g(t, 0.60, 0.17) * smooth(0.0, 0.95, c) + 0.12 * g(t, 0.50, 0.20) * smooth(0.0, -0.9, c) - 0.07 * g(t, 0.62, 0.22) * smooth(0.45, 0.0, Math.abs(c))); // бицепс, трицепс и браздата между тях
  m += k * (0.13 * g(t, 1.22, 0.17) * smooth(-0.2, 0.9, out) + 0.08 * g(t, 1.26, 0.18) * smooth(0.1, -0.9, out) - 0.06 * g(t, 0.96, 0.07) * smooth(0.2, 0.9, c) + 0.05 * g(t, 1.0, 0.05) * smooth(-0.4, -0.95, c)); // предмишница, лакътна ямка и лакът
  m += k * 0.018 * Math.sin(a * 5 + t * 6) * g(t, 1.45, 0.3) + k * 0.05 * g(t, 1.90, 0.05) * smooth(0.3, 0.9, Math.abs(out));
  return m;
};
/** Гладко сгъстяване на списъка [t, r] за ръката. */
export const denser = (R, n) => { const o = []; for (let i = 0; i < R.length - 1; i++) { const p = R[Math.max(0, i - 1)], a = R[i], b = R[i + 1], c = R[Math.min(R.length - 1, i + 2)], k = Math.max(1, Math.round((b[0] - a[0]) / n)); for (let j = 0; j < k; j++) { const u = j / k, u2 = u * u, u3 = u2 * u, d = b[0] - a[0], ma = (b[1] - p[1]) / (b[0] - p[0] || 1) * d, mb = (c[1] - a[1]) / (c[0] - a[0] || 1) * d; o.push([a[0] + d * u, (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * ma + (3 * u2 - 2 * u3) * b[1] + (u3 - u2) * mb]); } } o.push(R[R.length - 1]); return o; };

/** Истинските мерки по основния модел на MakeHuman (CC0): среден радиус по ръката (t) и крака (y), мъж и жена. Кройките на дрехите ползват старите числа, а sleeve() и shapeBody() ги свеждат до тези. */
const line = (T) => (x) => { if (x <= T[0][0]) return T[0][1]; let i = 0; while (i < T.length - 2 && T[i + 1][0] < x) i++; const [a, b] = [T[i], T[i + 1]], u = Math.min(1, (x - a[0]) / (b[0] - a[0])); return a[1] + (b[1] - a[1]) * u; };
const OLDARM = line([[-0.42, 0.030], [-0.30, 0.054], [-0.14, 0.070], [0.03, 0.077], [0.17, 0.076], [0.30, 0.071], [0.40, 0.062], [0.55, 0.058], [0.9, 0.047], [1.0, 0.046], [1.25, 0.053], [1.6, 0.043], [1.96, 0.033], [2.03, 0.031]]);
export const ARMR = [line([[-0.42, 0.026], [-0.30, 0.040], [-0.14, 0.052], [0.0, 0.0580], [0.12, 0.0595], [0.22, 0.0580], [0.35, 0.0545], [0.5, 0.0515], [0.7, 0.0480], [0.9, 0.0435], [1.0, 0.0420], [1.1, 0.0425], [1.25, 0.0430], [1.4, 0.0400], [1.6, 0.0345], [1.8, 0.0305], [1.96, 0.0300], [2.03, 0.0300]]),
  line([[-0.42, 0.024], [-0.30, 0.036], [-0.14, 0.047], [0.0, 0.0520], [0.12, 0.0525], [0.22, 0.0505], [0.35, 0.0470], [0.5, 0.0440], [0.7, 0.0415], [0.9, 0.0385], [1.0, 0.0375], [1.1, 0.0375], [1.25, 0.0372], [1.4, 0.0340], [1.6, 0.0290], [1.8, 0.0250], [1.96, 0.0245], [2.03, 0.0245]])];
/** Дял от стария радиус на ръката; сплеснатост (плюс: по-дълбока, отколкото широка). */
export const slim = (f, t) => ARMR[f ? 1 : 0](t) / (OLDARM(t) * (f ? 0.80 : 1));
export const oval = (t) => 0.085 * g(t, 0.62, 0.30) + 0.10 * smooth(1.5, 1.85, t);
/** Дял от стария радиус на крака. */
export const LEGR = [line([[0.06, 0.98], [0.10, 0.94], [0.16, 0.88], [0.24, 0.85], [0.33, 0.88], [0.42, 0.96], [0.50, 0.97], [0.60, 0.92], [0.72, 0.95], [0.86, 0.96]]), line([[0.06, 0.95], [0.10, 0.90], [0.16, 0.84], [0.24, 0.85], [0.33, 0.90], [0.42, 0.97], [0.50, 0.98], [0.60, 0.98], [0.72, 1.02], [0.86, 1.03]])];
/** Седалището отзад (метри навън): an 0 = отпред, y височина. */
export const seatRelief = (f, an, y) => { const b = Math.PI - Math.abs(an); return (f ? 0.017 : 0.013) * g(y, f ? 0.880 : 0.886, 0.062) * g(b, 0.58, 0.42) - 0.007 * g(b, 0, 0.16) * smooth(0.99, 0.93, y); };

/** Радиусите на голата ръка; armSkin дава радиуса на място t. */
export const ARM = [[0.40, 0.062], [0.55, 0.058], [0.9, 0.047], [1.0, 0.046], [1.25, 0.053], [1.6, 0.043], [1.96, 0.033], [2.03, 0.031]];
export const SHOULDER = (k, d) => [[-0.42, .030 * k], [-0.30, .054 * k + d], [-0.14, .070 * k + d], [0.03, .077 * k + d], [0.17, .076 * k + d], [0.30, .071 * k + d]];
export const armSkin = (k) => { const R = denser([...SHOULDER(k, -0.006), ...ARM.map(([t, r]) => [t, r * k])], 0.045); return (t) => { let i = 0; while (i < R.length - 2 && R[i + 1][0] < t) i++; const [a, b] = [R[i], R[i + 1]]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); }; };
export const TATG = 8 / 255; // блясък-знак за татуировка: слоят е шевица, но шейдърът я рисува с мастило в кожата
/** Горният ръб на торса влиза под врата, иначе стърчи като яка. */
export function tuck(G, v0, v1, cz) { const p = G.p; for (let i = v0 * 3; i < v1 * 3; i += 3) { const s = Math.min(1, Math.max(0, (p[i + 1] - 1.500) / 0.030)); if (s > 0) { const k = 1 - 0.30 * s * s; p[i] *= k; p[i + 2] = cz + (p[i + 2] - cz) * k; p[i + 1] += 0.010 * s; } } }
/** Слива съседни части кожа: близките върхове на различни части си поделят нормала, цвят и засенчване, та да не личи шев. parts: [[от, до]...] */
export function weld(G, parts, r = 0.05, layer = 17) {
  const p = G.p, n = G.n, c = G.c, M = G.m, V = [], C = r, key = (x, y, z) => x * 73856093 ^ y * 19349663 ^ z * 83492791, H = new Map(); parts = parts.filter((q) => q && q[1] > q[0]); if (parts.length < 2) return;
  const cl = (i) => [0, 1, 2].map((k) => Math.floor(p[i * 3 + k] / C));
  parts.forEach(([a, b], P) => { for (let i = a; i < b; i++) if (M[i * 3] === layer) { const k = key(...cl(i)); let L = H.get(k); if (!L) H.set(k, L = []); (L[P] ||= []).push(i); V.push(i, P); } });
  const out = []; for (let q = 0; q < V.length; q += 2) {
    const i = V[q], P = V[q + 1], o = i * 3, [X, Y, Z] = cl(i); let w = 0, near = 0, nx = 0, ny = 0, nz = 0, cr = 0, cg = 0, cb = 0; const mix = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) { const L = H.get(key(X + a, Y + b, Z + e)); if (!L) continue; for (let R = 0; R < L.length; R++) { const Q = L[R]; if (R === P || !Q) continue; for (let j = 0; j < Q.length; j++) { const m = Q[j] * 3; if (Math.abs(p[m] - p[o]) >= r || Math.abs(p[m + 1] - p[o + 1]) >= r) continue; const d = Math.hypot(p[m] - p[o], p[m + 1] - p[o + 1], p[m + 2] - p[o + 2]) / r; if (d >= 1 || n[m] * n[o] + n[m + 1] * n[o + 1] + n[m + 2] * n[o + 2] < -0.35) continue; const k = (1 - d * d) ** 2; w += k; near = Math.max(near, k); nx += n[m] * k; ny += n[m + 1] * k; nz += n[m + 2] * k; cr += c[m] * k; cg += c[m + 1] * k; cb += c[m + 2] * k; mix.push(Q[j], k); } } }
    if (w < 1e-3) continue; const k = 0.5 * Math.min(1, near * 1.25); out.push(o, k, nx / w, ny / w, nz / w, cr / w, cg / w, cb / w); (G.aoMix ||= []).push([i, k, w, mix]);
  }
  for (let q = 0; q < out.length; q += 8) { const o = out[q], k = out[q + 1]; let l = 0; for (let j = 0; j < 3; j++) { n[o + j] = n[o + j] * (1 - k) + out[q + 2 + j] * k; l += n[o + j] ** 2; c[o + j] = c[o + j] * (1 - k) + out[q + 5 + j] * k; } l = Math.sqrt(l) || 1; for (let j = 0; j < 3; j++) n[o + j] /= l; }
}

// ---------- снимковата кожа на тялото (tools/skin/body.py; само „високо“ и „ултра“) ----------
/** Знакът на частта стои в канала за светене: 1 ръка, 2 торс, 3 крак, 4 стъпало; от 5 до 21 длан, все повече към вътрешната страна. На всяко качество шейдърът го маха от светенето. */
export const PART = { arm: 2 / 255, torso: 3 / 255, leg: 4 / 255, foot: 5 / 255, hand: (palm) => (6 + Math.round(palm * 15)) / 255 };
export const PARTV = /* glsl */`if ((aMat.x == 17. || aMat.x == PTAT && abs(aMat.y - 8.) < .5) && aMat.z > 1.5 && aMat.z < 21.5) { vMt.y = 0.; PSET }`;
/** Мястото върху листа идва от положението на точката спрямо тялото, еднакво за съседните части: затова няма шев. */
export const BODYG = /* glsl */`
    uniform mediump sampler2DArray tBody; uniform float uBody; varying vec2 vPart; vec3 bA, bB; vec4 bS; vec3 bN;
    void bodyAt(vec2 m, vec2 mx, vec2 my, vec4 R, vec4 U, float w) { // m мерки в парчето, R място в листа (пиксели), U обхват на мерките
      vec2 k = R.zw / (U.zw - U.xy) / vec2(2048., 1024.), uv = R.xy / vec2(2048., 1024.) + (clamp(m, U.xy + (U.zw - U.xy) * .012, U.zw - (U.zw - U.xy) * .012) - U.xy) * k; vec4 s = textureGrad(tBody, vec3(uv, vBp.w > 1.5 ? 0. : 1.), mx * k, my * k);
      vec3 T = bA * mx.x + bB * my.x, B = bA * mx.y + bB * my.y; T *= inversesqrt(max(dot(T, T), 1e-20)); B *= inversesqrt(max(dot(B, B), 1e-20)); bS += vec4(s.xy, 0., 1.) * w; bN += (T * (s.z - .5) + B * (s.w - .5)) * 1.2 * w;
    }
    vec2 dAng(vec2 q, vec2 dx, vec2 dy) { float r = 1. / max(dot(q, q), 1e-6); return vec2(q.y * dx.x - q.x * dx.y, q.y * dy.x - q.x * dy.y) * r; } // производна на atan(q.x, q.y)
    /** Връща цвета като дял от тена; наклонът на релефа остава в bN. */
    vec3 bodySkin(vec3 p, vec3 dx, vec3 dy, vec2 uv, vec2 ux, vec2 uy) {
      const float A8 = 3.39292; bS = vec4(0.); bN = vec3(0.); float s = p.x < 0. ? -1. : 1.; p.x *= s; dx.x *= s; dy.x *= s;
      if (vPart.x > 4.5) { vec2 m = uv * .4 - vec2(.1, .2), mx = ux * .4, my = uy * .4; float pw = smoothstep(.3, .7, vPart.y); if (pw < .99) bodyAt(m, mx, my, vec4(0., 748., 396., 276.), vec4(-.035, -.085, .225, .115), 1. - pw); if (pw > .01) bodyAt(m, mx, my, vec4(402., 748., 396., 276.), vec4(-.035, -.085, .225, .115), pw); }
      else if (vPart.x > 2.5) { float w = smoothstep(.125, .080, p.y);
        if (w < .99) { vec2 q = vec2(p.x - .1, p.z + .022 - .032 * smoothstep(.22, .52, p.y)), a = dAng(q, dx.xz, dy.xz); bodyAt(vec2(p.y, atan(q.x, q.y)), vec2(dx.y, a.x), vec2(dy.y, a.y), vec4(1208., 448., 840., 576.), vec4(.04, -A8, .96, A8), 1. - w); }
        if (w > .01) bodyAt(vec2(p.z, p.x - .1), vec2(dx.z, dx.x), vec2(dy.z, dy.x), vec4(804., 748., 396., 276.), vec4(-.10, -.106, .205, .106), w); }
      else { vec2 r = vec2(p.x - .198, p.y - 1.435), d = vec2(.5817, -.8134), o = vec2(.8134, .5817); float l = dot(r, d), t = l < .285 ? l / .285 : 1. + (l - .285) / .255, k = l < .285 ? 3.509 : 3.922; vec2 q = vec2(dot(r, o), p.z + .010), a = dAng(q, vec2(dot(dx.xy, o), dx.z), vec2(dot(dy.xy, o), dy.z));
        float w = smoothstep(-.12, .26, t) * (vPart.x > 1.5 ? smoothstep(-.105, -.070, q.x) : 1.);
        if (w > .01) bodyAt(vec2(t, atan(q.x, q.y)), vec2(dot(dx.xy, d) * k, a.x), vec2(dot(dy.xy, d) * k, a.y), vec4(1208., 0., 840., 440.), vec4(-.45, -A8, 2.15, A8), w);
        if (w < .99) { vec2 b = dAng(p.xz, dx.xz, dy.xz); bodyAt(vec2(atan(p.x, p.z) * s, p.y), vec2(b.x * s, dx.y), vec2(b.y * s, dy.y), vec4(0., 0., 1200., 740.), vec4(-A8, .94, A8, 1.58), 1. - w); } }
      bS /= max(bS.w, 1e-3); float rd = (bS.y - .5) * 1.5; return 2. * bS.x * bS.x * exp2(rd * vec3(.45, -.55, -.45));
    }`;
/** Голият крак: прасец, пищял, коляно и глезени. t = 0 отпред, y височина; sg страна (1 лява). */
export const legRelief = (k, sg) => (t, y) => {
  const c = Math.cos(t), o = Math.sin(t) * sg, back = smooth(0.25, -0.75, c), front = smooth(0.35, 0.95, c), sd = Math.abs(o); let m = 1;
  m += k * (0.17 * g(y, 0.345 + 0.018 * o, 0.075) * back - 0.055 * g(y, 0.27, 0.10) * smooth(0.80, 1.0, c) + 0.05 * g(y, 0.33, 0.08) * smooth(0.5, 1, o) - 0.05 * g(y, 0.19, 0.05) * smooth(0.4, 0.9, sd)); // прасец и ръбът на пищяла
  m += (0.055 + 0.03 * k) * g(y, 0.498, 0.024) * front - 0.045 * g(y, 0.452, 0.014) * front * (0.4 + 0.6 * k) + 0.035 * g(y, 0.432, 0.012) * smooth(0.75, 1, c) - 0.045 * g(y, 0.50, 0.03) * smooth(0.35, 0.75, sd) * smooth(0.95, 0.6, sd) - 0.05 * g(y, 0.487, 0.025) * back; // капаче, ямките край него и свивката отзад
  m += 0.085 * k * g(y, 0.60, 0.075) * smooth(0.2, 0.85, c) * smooth(-0.9, 0.3, o) + 0.15 * g(y, 0.098 - 0.010 * o, 0.0125) * smooth(0.80, 0.99, sd) - 0.05 * g(y, 0.15, 0.03) * smooth(0.5, 0.9, sd); return m;
};
/** Съединява два пръстена, които лежат един върху друг (риза и пола): обща нормала, цвят и сянка, плочката продължава. a, b: [от, до]; y височината на шева. */
export function sew(G, a, b, y) {
  const p = G.p, n = G.n, c = G.c, u = G.u, near = ([v0, v1]) => { const o = []; for (let i = v0; i < v1; i++) if (Math.abs(p[i * 3 + 1] - y) < 1e-3 && n[i * 3] * p[i * 3] + n[i * 3 + 2] * p[i * 3 + 2] > 0) o.push(i); return o; }, A = near(a), D = near(b); if (!A.length || !D.length) return; let dv = null;
  const pick = D.map((i) => { let j = -1, q = 0.0004; for (const k of A) { const d = (p[k * 3] - p[i * 3]) ** 2 + (p[k * 3 + 2] - p[i * 3 + 2]) ** 2 + 1e-7 * Math.abs(u[k * 2] - u[i * 2]); if (d < q) { q = d; j = k; } } return j; });
  D.forEach((i, w) => { const j = pick[w]; if (j < 0) return; dv ??= u[j * 2 + 1] - u[i * 2 + 1];
    let l = 0; for (let k = 0; k < 3; k++) { p[j * 3 + k] = p[i * 3 + k]; const m = n[i * 3 + k] + n[j * 3 + k]; n[i * 3 + k] = n[j * 3 + k] = m; l += m * m; const h = (c[i * 3 + k] + c[j * 3 + k]) / 2; c[i * 3 + k] = c[j * 3 + k] = h; } l = Math.sqrt(l) || 1; for (let k = 0; k < 3; k++) { n[i * 3 + k] /= l; n[j * 3 + k] /= l; } (G.aoMix ||= []).push([i, 0.5, 1, [j, 1]], [j, 0.5, 1, [i, 1]]); });
  if (dv) for (let i = b[0]; i < b[1]; i++) u[i * 2 + 1] += dv;
}
/** Вратът влиза в раменете: торсът се стеснява до врата, а широката основа на врата се прибира под торса. head, bare: [от, до]; rt(y, t): точка на торса. */
export function neckFit(G, head, bare, rt, up = 0, k0 = 1) { // up, k0: колко родът вдига и мащабира главата после
  const p = G.p, ZC = 0.005, NA = 60, Y0 = 1.44, DY = 0.0075, NY = 24, A = (x, z) => (Math.atan2(x, z) / (2 * Math.PI) + 1) % 1 * NA;
  const grid = (pts) => { const S = new Float32Array(NA * NY), W = new Float32Array(NA * NY); for (const [x, y, z] of pts) { const a = A(x, z - ZC), j = (y - Y0) / DY, r = Math.hypot(x, z - ZC); for (let q = Math.max(0, Math.ceil(j - 1.3)); q <= Math.min(NY - 1, Math.floor(j + 1.3)); q++) for (let e = -2; e <= 2; e++) { const i = Math.round(a) + e, w = Math.exp(-(((i - a) / 0.8) ** 2) - (((q - j) / 0.55) ** 2)), k = q * NA + (i + NA) % NA; S[k] += r * w; W[k] += w; } }
    for (let k = 0; k < S.length; k++) S[k] = W[k] > 1e-3 ? S[k] / W[k] : 0; return (x, y, z) => { const a = A(x, z - ZC), j = Math.min(NY - 1.001, Math.max(0, (y - Y0) / DY)), i = Math.floor(a), J = Math.floor(j), u = a - i, v = j - J; let s = 0, w = 0; for (const [q, b] of [[J, 1 - v], [J + 1, v]]) for (const [e, c] of [[i, 1 - u], [i + 1, u]]) { const h = S[q * NA + e % NA]; if (h) { s += h * b * c; w += b * c; } } return w > 0.01 ? s / w : 0; }; };
  const pull = (i, r1) => { const x = p[i * 3], z = p[i * 3 + 2] - ZC, k = r1 / (Math.hypot(x, z) || 1); p[i * 3] = x * k; p[i * 3 + 2] = ZC + z * k; }, H = [], T = [], SB = G.q > 0.9 ? 5 : 2;
  for (let i = head[0]; i < head[1]; i++) { const y = p[i * 3 + 1]; if (G.m[i * 3] === 17 && y > 1.45 && y < 1.62 && Math.hypot(p[i * 3], p[i * 3 + 2]) < 0.15 && (y < 1.56 || p[i * 3 + 2] < 0.07)) H.push(i); } if (H.length < 20) return; const inH = new Set(H), S = [], I = G.i; // мрежата на врата е рядка: мери се по цели триъгълници
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2]; if (!inH.has(a) || !inH.has(b) || !inH.has(c)) continue; for (let i = 0; i <= SB; i++) for (let j = 0; j <= SB - i; j++) { const u = i / SB, v = j / SB, w = 1 - u - v; S.push([0, 1, 2].map((k) => p[a * 3 + k] * u + p[b * 3 + k] * v + p[c * 3 + k] * w)); } }
  const E = new Map(), at = (v) => `${Math.round(p[v * 3] * 1e4)},${Math.round(p[v * 3 + 1] * 1e4)},${Math.round(p[v * 3 + 2] * 1e4)}`, rim = []; // отвореният край на врата
  for (let t = 0; t < I.length; t += 3) if (I[t] >= head[0] && I[t] < head[1] && [0, 1, 2].every((k) => G.m[I[t + k] * 3] === 17 && p[I[t + k] * 3 + 1] < 1.62)) for (let k = 0; k < 3; k++) { const a = I[t + k], b = I[t + (k + 1) % 3], q = [at(a), at(b)].sort().join('|'), o = E.get(q); o ? o[2]++ : E.set(q, [a, b, 1]); }
  for (const [a, b, c] of E.values()) if (c === 1 && p[a * 3 + 1] < 1.572 && p[b * 3 + 1] < 1.572) rim.push([p[a * 3], p[a * 3 + 1], p[a * 3 + 2]]);
  const rN = grid(S);
  const top = (x, y, z, r) => { const n = rN(x, y - up * 0.8, z) * Math.min(1, k0); if (!n) return r; const q = Math.max(0, 1.568 - y) / 0.078; /* вдлъбнатата линия на трапеца: от врата полека към рамото */ return Math.min(Math.max(0.066, 0.158 - (y - 1.49) * 1.18), r + (Math.min(r, n + 0.0030 + 0.088 * q * q - 0.0070 * smooth(1.538, 1.556, y) - 0.018 * smooth(1.552, 1.566, y) * smooth(0.102, 0.088, n)) - r) * smooth(1.492, 1.506, y)); };
  if (bare) for (let i = bare[0]; i < bare[1]; i++) { const y = p[i * 3 + 1]; if (y > 1.488) { const x = p[i * 3], z = p[i * 3 + 2]; pull(i, top(x, y, z, Math.hypot(x, z - ZC))); } }
  for (let y = Y0; y < 1.60; y += SB > 2 ? 0.005 : 0.0075) for (let t = 0; t < 6.28; t += SB > 2 ? 0.08 : 0.105) { const q = rt(Math.min(1.56, y), t), r = top(q[0], y, q[1], Math.hypot(q[0], q[1] - ZC)), k = r / (Math.hypot(q[0], q[1] - ZC) || 1); T.push([q[0] * k, y, ZC + (q[1] - ZC) * k]); } const rT = grid(T);
  for (const i of H) { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], e = Math.min(9, ...rim.map((q) => Math.hypot(q[0] - x, q[1] - y, q[2] - z))), w2 = smooth(0.034, 0.010, e), r = Math.hypot(x, z - ZC), Y = y + up * 0.8, b = rT(x, Y, z), w = Math.max(smooth(1.544, 1.515, Y), w2, b ? smooth(0.004, 0.014, r - b) * smooth(1.580, 1.560, Y) * smooth(0.073, 0.081, r) * smooth(0.045, 0.015, z) : 0); if (w <= 0) continue; if (b) pull(i, r + (Math.min(r, b - 0.007) - r) * w); p[i * 3 + 1] -= 0.012 * w2; }
}
/** Нови нормали между две височини след neckFit; върховете на едно място делят една нормала. */
export function renorm(G, v0, v1, y0, y1) {
  const p = G.p, n = G.n, I = G.i, M = new Map(), key = (v) => `${Math.round(p[v * 3] * 2e4)},${Math.round(p[v * 3 + 1] * 2e4)},${Math.round(p[v * 3 + 2] * 2e4)}`, K = [], ok = (v) => v >= v0 && v < v1 && G.m[v * 3] === 17 && p[v * 3 + 1] > y0 - 0.03 && p[v * 3 + 1] < y1 + 0.03;
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2]; if (!ok(a) || !ok(b) || !ok(c)) continue; const A = a * 3, B = b * 3, C = c * 3, ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const v of [a, b, c]) { const k = K[v - v0] ||= key(v); let q = M.get(k); if (!q) M.set(k, q = [0, 0, 0]); q[0] += x; q[1] += y; q[2] += z; } }
  for (let v = v0; v < v1; v++) { const k = K[v - v0]; if (!k) continue; const y = p[v * 3 + 1], w = smooth(y0 - 0.02, y0, y) * smooth(y1 + 0.02, y1, y), q = M.get(k), l = Math.hypot(...q); if (w <= 0 || l < 1e-14) continue; let s = 0; for (let j = 0; j < 3; j++) { n[v * 3 + j] = n[v * 3 + j] * (1 - w) + q[j] / l * w; s += n[v * 3 + j] ** 2; } s = Math.sqrt(s) || 1; for (let j = 0; j < 3; j++) n[v * 3 + j] /= s; }
}
