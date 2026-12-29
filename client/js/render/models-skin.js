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

/** Радиусите на голата ръка; armSkin дава радиуса на място t. */
export const ARM = [[0.40, 0.062], [0.55, 0.058], [0.9, 0.047], [1.0, 0.046], [1.25, 0.053], [1.6, 0.043], [1.96, 0.033], [2.03, 0.031]];
export const SHOULDER = (k, d) => [[-0.42, .030 * k], [-0.30, .054 * k + d], [-0.14, .070 * k + d], [0.03, .077 * k + d], [0.17, .076 * k + d], [0.30, .071 * k + d]];
export const armSkin = (k) => { const R = denser([...SHOULDER(k, -0.006), ...ARM.map(([t, r]) => [t, r * k])], 0.045); return (t) => { let i = 0; while (i < R.length - 2 && R[i + 1][0] < t) i++; const [a, b] = [R[i], R[i + 1]]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); }; };
export const TATG = 8 / 255; // блясък-знак за татуировка: слоят е шевица, но шейдърът я рисува с мастило в кожата
/** Горният ръб на торса влиза под врата, иначе стърчи като яка. */
export function tuck(G, v0, v1, cz) { const p = G.p; for (let i = v0 * 3; i < v1 * 3; i += 3) { const s = Math.min(1, Math.max(0, (p[i + 1] - 1.500) / 0.030)); if (s > 0) { const k = 1 - 0.30 * s * s; p[i] *= k; p[i + 2] = cz + (p[i + 2] - cz) * k; p[i + 1] += 0.010 * s; } } }
/** Слива съседни части кожа: близките върхове на различни части си поделят нормала, цвят и засенчване, та да не личи шев. parts: [[от, до]...] */
export function weld(G, parts, r = 0.05) {
  const p = G.p, n = G.n, c = G.c, M = G.m, V = [], C = r, key = (x, y, z) => x * 73856093 ^ y * 19349663 ^ z * 83492791, H = new Map(); parts = parts.filter((q) => q && q[1] > q[0]); if (parts.length < 2) return;
  const cl = (i) => [0, 1, 2].map((k) => Math.floor(p[i * 3 + k] / C));
  parts.forEach(([a, b], P) => { for (let i = a; i < b; i++) if (M[i * 3] === 17) { const k = key(...cl(i)); let L = H.get(k); if (!L) H.set(k, L = []); L.push(i, P); V.push(i, P); } });
  const out = []; for (let q = 0; q < V.length; q += 2) {
    const i = V[q], P = V[q + 1], o = i * 3, [X, Y, Z] = cl(i); let w = 0, near = 0, nx = 0, ny = 0, nz = 0, cr = 0, cg = 0, cb = 0; const mix = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) { const L = H.get(key(X + a, Y + b, Z + e)); if (!L) continue; for (let j = 0; j < L.length; j += 2) { if (L[j + 1] === P) continue; const m = L[j] * 3, d = Math.hypot(p[m] - p[o], p[m + 1] - p[o + 1], p[m + 2] - p[o + 2]) / r; if (d >= 1 || n[m] * n[o] + n[m + 1] * n[o + 1] + n[m + 2] * n[o + 2] < -0.35) continue; const k = (1 - d * d) ** 2; w += k; near = Math.max(near, k); nx += n[m] * k; ny += n[m + 1] * k; nz += n[m + 2] * k; cr += c[m] * k; cg += c[m + 1] * k; cb += c[m + 2] * k; mix.push(L[j], k); } }
    if (w < 1e-3) continue; const k = 0.5 * Math.min(1, near * 1.25); out.push(o, k, nx / w, ny / w, nz / w, cr / w, cg / w, cb / w); (G.aoMix ||= []).push([i, k, w, mix]);
  }
  for (let q = 0; q < out.length; q += 8) { const o = out[q], k = out[q + 1]; let l = 0; for (let j = 0; j < 3; j++) { n[o + j] = n[o + j] * (1 - k) + out[q + 2 + j] * k; l += n[o + j] ** 2; c[o + j] = c[o + j] * (1 - k) + out[q + 5 + j] * k; } l = Math.sqrt(l) || 1; for (let j = 0; j < 3; j++) n[o + j] /= l; }
}
