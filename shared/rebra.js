// Змейските ребра: кости над лимана на изток от Онгъла, пряк път от стана до Каменната глава. Мястото и легендата са измислени.
// Гръбнакът е тясна пясъчна коса в терена (kosa), по нея се ходи. Ребрата са модел (render/world-rebra.js), твърди са само петите им; по падналото ребро се качваш до гнездото (COLL, deck).
// Координатите са спрямо стана: x расте на изток, z на юг. Числата тук ползват сървърът, движението и рисуването.
import { noise2 } from './noise.js';
import { POIS } from './geo.js';

const O = POIS.ongal, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;
const X0 = 148, X1 = 258, HALF = 2.3;
export const REBRA = { x: O.x + 205, z: O.z - 12, r: 75 };
/** Извивката на гръбнака: z при даден x (в света). */
export const spineZ = (x) => { const t = (x - O.x - X0) / (X1 - X0); return O.z - 12 + Math.sin(t * Math.PI * 1.5 + 0.4) * 4.2; };
/** Два прешлена са пропаднали: там се гази до коляно. */
const DIPS = [181.5, 236.5];
export const inRebra = (x, z, m = 0) => x > O.x + X0 - 8 - m && x < O.x + X1 + 8 + m && Math.abs(z - O.z + 12) < 14 + m;
/** Пясъчната коса върху дъното. y е земята под нея. */
export function kosa(y, x, z) {
  if (!inRebra(x, z)) return y; const u = x - O.x; let top = 1.05 + noise2(x / 7, z / 7) * 0.25; for (const d of DIPS) top = lerp(-0.45, top, smooth(1.5, 5.5, Math.abs(u - d)));
  const d = Math.abs(z - spineZ(x)) - HALF - noise2(x / 9 + 5, 3) * 0.5, k = smooth(6.5, 0, d) * smooth(X0 - 8, X0 + 4, u) * smooth(X1 + 8, X1 - 4, u); return y >= top ? y : lerp(y, top, k);
}
/** Ребрата: x, страна (-1 север, 1 юг), височина h, размах w, пета z0. Липсват две; едно лежи (FALLEN), едно е счупено на две трети (cut). */
export const RIBS = [];
for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
  if (i === 5 && s < 0 || i === 2 && s > 0 || i === 7 && s > 0) continue; const h = 5.4 + 9.6 * Math.sin(Math.PI * (i + 0.7) / 9.4), x = O.x + 160 + i * 11 + s * 0.5;
  RIBS.push({ i, s, x, z0: spineZ(x) + s * (HALF + 0.7), h: h * (1 + noise2(i * 3.7, s * 5) * 0.08), w: 2.6 + h * 0.36, r: 0.34 + h * 0.021, lean: noise2(i * 2.3 + 9, s) * 0.12 - 0.05, cut: i === 6 && s > 0 ? 0.62 : 1 });
}
/** Точка от реброто при t от 0 (петата) до 1 (върха): [x, y над петата, z]. */
export const ribAt = (b, t) => [b.x + b.lean * b.h * t, b.h * (1 - (1 - t) ** 1.75), b.z0 + b.s * b.w * (Math.sin(t * 2.75) - t * 0.12)];
/** Падналото ребро: от косата на север нагоре до гнездото. */
export const FALLEN = (() => { const x = O.x + 215, z = spineZ(x) - 1.4; return { x, z, x1: x + 3.4, z1: z - 17, y0: 0.7, y1: 5.6, w: 1.7 }; })();
export const GNEZDO = { x: FALLEN.x1 + 0.4, z: FALLEN.z1 - 1.9, y: FALLEN.y1 + 0.1, r: 2.5 };
/** Торбичката под петия прешлен: откъм водата, на южната страна. */
export const TAYNA = { x: O.x + 204.5, z: spineZ(O.x + 204.5) + HALF + 1.5 };
/** Борд от клони около гнездото, отворен към падналото ребро: спира, който тича, а който скочи, минава. low: под него се плува свободно. */
const BORD = (() => { const F = FALLEN, a = Math.atan2(F.x - F.x1, F.z - F.z1), r = 2.95, n = 12, gap = 0.43, s = (Math.PI * 2 - gap * 2) / n; return Array.from({ length: n }, (_, i) => { const q = a + gap + (i + 0.5) * s; return { x: GNEZDO.x + Math.sin(q) * r, z: GNEZDO.z + Math.cos(q) * r, w: 2 * (r + 0.25) * Math.tan(s / 2), d: 0.5, rot: q, base: GNEZDO.y - 0.4, h: 1.55, low: GNEZDO.y - 0.6 }; }); })();
/** Клинът под падналото ребро, където няма място за човек: заобикаля се, вместо да се опреш в ръба отдолу; кръгове, за да се плъзгаш покрай тях. */
const KLIN = (ground) => [0.15, 0.18, 0.21, 0.24].map((t) => { const F = FALLEN, x = lerp(F.x, F.x1, t), z = lerp(F.z, F.z1, t), base = ground(x, z) - 0.5; return { x, z, r: 0.72, base, h: lerp(F.y0, F.y1, t) - 0.15 - base }; });
/** Твърдото: петите на ребрата, бордът на гнездото и клинът под падналото ребро. */
export const rebraColliders = (ground) => [...RIBS.map((b) => ({ x: b.x, z: b.z0, r: b.r + 0.12, h: b.h * 0.8, base: ground(b.x, b.z0) - 0.4 })), ...BORD, ...KLIN(ground)];
/** Височината на падналото ребро и на гнездото в точка, или -Infinity. Под тях се плува свободно. */
export function boneAt(x, z) {
  if (Math.abs(x - GNEZDO.x) > 8 || z < GNEZDO.z - 4 || z > FALLEN.z + 2) return -Infinity; const g = Math.hypot(x - GNEZDO.x, z - GNEZDO.z); if (g < GNEZDO.r) return GNEZDO.y - 0.27 * smooth(2.05, 2.5, g); /* ръбът слиза до реброто: иначе е стъпало, което бавната крачка не качва */
  const F = FALLEN, dx = F.x1 - F.x, dz = F.z1 - F.z, t = ((x - F.x) * dx + (z - F.z) * dz) / (dx * dx + dz * dz), e = Math.hypot(x - F.x - dx * t, z - F.z - dz * t); const o = e - F.w / 2, y = lerp(F.y0, F.y1, Math.min(1, t));
  return t < 0 || t > 1.05 || o > (t < 0.135 ? 0.6 : 0) ? -Infinity : o > 0 ? y - o * 1.1 - Math.max(0, t - 0.09) * 18 : y; // ниско долу ръбът е скосен, за да се качваш и отстрани
}
