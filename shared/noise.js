// Бърз детерминистичен шум (без Math.sin, за да съвпада във всички браузъри и в node). Собственик: world-smith.
import { WORLD_SEED } from './constants.js';

/** Детерминистичен генератор 0..1. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Хеш на две цели числа + сол → 0..1. */
export function hash2(i, j, s = 0) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul((s | 0) + WORLD_SEED, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h ^= h >>> 16; h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
const P = new Uint8Array(512), GX = new Float64Array(256), GZ = new Float64Array(256);
{
  const r = rng(WORLD_SEED * 7919), p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  for (let i = 0; i < 256; i++) { let x, z, l; do { x = r() * 2 - 1; z = r() * 2 - 1; l = Math.sqrt(x * x + z * z); } while (l > 1 || l < 0.1); GX[i] = x / l; GZ[i] = z / l; }
}
/** Градиентен шум, ~[-1,1]. */
export function noise2(x, z) {
  const xf = Math.floor(x), zf = Math.floor(z), X = xf & 255, Z = zf & 255, u = x - xf, v = z - zf;
  const a = P[X] + Z, b = P[X + 1] + Z, g0 = P[a], g1 = P[b], g2 = P[a + 1], g3 = P[b + 1];
  const su = u * u * u * (u * (u * 6 - 15) + 10), sv = v * v * v * (v * (v * 6 - 15) + 10);
  const n0 = GX[g0] * u + GZ[g0] * v, n1 = GX[g1] * (u - 1) + GZ[g1] * v;
  const n2 = GX[g2] * u + GZ[g2] * (v - 1), n3 = GX[g3] * (u - 1) + GZ[g3] * (v - 1);
  const p = n0 + (n1 - n0) * su, q = n2 + (n3 - n2) * su;
  return (p + (q - p) * sv) * 1.45;
}
export function fbm(x, z, oct = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise2(x, z); n += a; a *= 0.5; const t = x * 1.62 - z * 1.18 + 17.3; z = x * 1.18 + z * 1.62 - 9.1; x = t; }
  return s / n;
}
/** Хребетен шум 0..1 (1 = било). */
export function ridged(x, z, oct = 3) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { const r = 1 - Math.abs(noise2(x, z)); s += a * r * r; n += a; a *= 0.5; const t = x * 1.62 - z * 1.18 + 31.7; z = x * 1.18 + z * 1.62 + 4.9; x = t; }
  return s / n;
}
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
/** smoothstep; работи и при a > b (намаляваща). */
export const smooth = (a, b, v) => { let t = (v - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
