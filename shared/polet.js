// Полетът на гърба на змеицата: чиста функция на времето, еднаква за сървъра и клиента.
import { POIS, heightAt, waterAt } from './world.js';
import { OGAN, KACANE } from './nachalo.js';

const V = POIS.ongal_val, R = POIS.ongal_rebra, G = POIS.ongal_glava, O = POIS.ongal, B = POIS.ongal_brod;
/** x, z и височина над земята или водата. */
const WAY = [
  [OGAN.x, OGAN.z, 0], [OGAN.x - 6, OGAN.z + 34, 16], [V.x + 34, V.z - 24, 15], [V.x - 4, V.z + 34, 17], [B.x - 20, B.z + 40, 24], [B.x + 70, B.z + 95, 15],
  [B.x + 175, B.z + 20, 24], [G.x - 40, G.z + 60, 34], [G.x + 34, G.z + 6, 40], [G.x - 6, G.z - 58, 36], [R.x + 50, R.z - 24, 30], [R.x - 40, R.z + 14, 24], [O.x + 40, O.z - 70, 30], [O.x - 46, O.z - 30, 28], [O.x - 34, O.z + 30, 20], [KACANE.x, KACANE.z, 0],
];
export const POLET = { ms: 75000, kaca: 5000, spuska: 6000 };
const cr = (a, b, c, d, u) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
const N = 480; let line = null;
/** Кривата, преброена по дължина: равна скорост, без резки спирания; височината е изгладена, за да не следва всяка гърбица. */
function path() {
  if (line) return line; const g = (i) => WAY[Math.min(WAY.length - 1, Math.max(0, i))], raw = [];
  for (let k = 0; k <= N; k++) { const s = Math.min(WAY.length - 1.0001, k / N * (WAY.length - 1)), i = Math.floor(s), u = s - i, f = (j) => cr(g(i - 1)[j], g(i)[j], g(i + 1)[j], g(i + 2)[j], u); raw.push([f(0), f(1), Math.max(0, f(2))]); }
  const ground = raw.map(([x, z]) => Math.max(heightAt(x, z), waterAt(x, z), 0)), far = 14, y = raw.map((p, k) => { let n = 0, w = 0; const r = Math.min(far, k, N - k); for (let j = -r; j <= r; j++) { const q = r + 1 - Math.abs(j); n += ground[k + j] * q; w += q; } return n / w + p[2]; });
  const len = [0]; for (let k = 1; k <= N; k++) len.push(len[k - 1] + Math.hypot(raw[k][0] - raw[k - 1][0], raw[k][1] - raw[k - 1][1]));
  return line = { x: raw.map((p) => p[0]), z: raw.map((p) => p[1]), y, len, total: len[N] };
}
const at = (L, s) => { let lo = 0, hi = N; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L.len[m] <= s) lo = m; else hi = m; } const k = Math.min(1, Math.max(0, (s - L.len[lo]) / Math.max(1e-6, L.len[hi] - L.len[lo]))), f = (a) => a[lo] + (a[hi] - a[lo]) * k; return [f(L.x), f(L.y), f(L.z)]; };
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** Къде е героят ms след началото. Първо змеицата каца до него, после лети, накрая го сваля при огъня. */
export function poletPose(ms) {
  const L = path(), T = (POLET.ms - POLET.kaca) / 1000, t = Math.min(T, Math.max(0, (ms - POLET.kaca) / 1000)), e = 6, v = L.total / (T - e);
  const s = t < e ? v * t * t / (2 * e) : t > T - e ? L.total - v * (T - t) ** 2 / (2 * e) : v * (t - e / 2), speed = t < e ? v * t / e : t > T - e ? v * (T - t) / e : v;
  const c = at(L, s), n = at(L, Math.min(L.total, s + 6)), o = at(L, Math.max(0, s - 6)), h = Math.hypot(n[0] - o[0], n[2] - o[2]), yaw = Math.atan2(n[0] - o[0], n[2] - o[2]);
  const n2 = at(L, Math.min(L.total, s + 22)), bend = s + 22 < L.total ? turn(Math.atan2(n2[0] - c[0], n2[2] - c[2]) - yaw) : 0;
  return { x: c[0], y: c[1], z: c[2], yaw, pitch: h > 0.1 ? Math.atan2(n[1] - o[1], h) : 0, bank: Math.max(-0.7, Math.min(0.7, bend)) * Math.min(1, speed / v), speed, phase: ms < POLET.kaca ? 'kaca' : ms > POLET.ms - POLET.spuska ? 'spuska' : 'leti', done: ms >= POLET.ms };
}
