// Каменната глава: скала на изток от Онгъла, отвъд езерото, и пещерата под нея. Мястото и легендата са измислени.
// Пещерата е част от света: теренът се изкопава до пода ѝ (caveDig), а таванът и скалата отгоре са модел (render/world-cave.js). Влиза се пеша.
// Координатите са спрямо средата на скалата: x расте на изток, z на юг. d е разстояние до стената, минус е вътре.
import { noise2 } from './noise.js';
import { POIS } from './geo.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;
export const GLAVA = { x: POIS.ongal.x + 430, z: POIS.ongal.z, r: 92, h: 40 };
/** Накъде гледа отвесната страна (и входът): югозапад, към Онгъла. */
const FACE = [-0.86, 0.51];

/** Зали: x, z, радиус, под, височина на тавана в средата. */
export const HALLS = {
  predverie: { x: -34, z: 17, r: 9, y: 2.6, h: 8 }, // преддверие с гъбите
  ezero: { x: 4, z: -4, r: 20, y: 1.6, h: 17 },     // голямата зала с езерото и дупката в тавана
  gnezdo: { x: -24, z: -22, r: 8.5, y: 3.6, h: 7 }, // прилепите
  legovishte: { x: 36, z: 22, r: 12, y: 2.2, h: 11 }, // главатарят
  skrivnost: { x: 22, z: -36, r: 5, y: 3.4, h: 5 }, // съкровището зад тесния ход
};
/** Ходове: точки [x, z, полуширина, под, височина]. Първият почва пред скалата. */
const WAYS = [
  [[-88, 50, 6, 2, 10], [-66, 36, 6, 2.2, 10], [-52, 28, 4.6, 2.4, 8], [-34, 17, 3.6, 2.6, 6]],
  [[-34, 17, 3.2, 2.6, 5], [-20, 15, 2.6, 2.2, 4.4], [-10, 6, 3.2, 1.8, 6]],
  [[-34, 17, 2.8, 2.6, 5], [-37, -2, 2.2, 3.2, 4], [-24, -22, 2.8, 3.6, 5]],
  [[-24, -22, 2.4, 3.6, 4], [-10, -20, 2.1, 2.8, 4], [-6, -13, 2.8, 1.8, 6]],
  [[14, 6, 3.2, 1.8, 6], [24, 12, 2.5, 2, 4.6], [36, 22, 3.4, 2.2, 6]],
  [[10, -18, 2, 2, 4.4], [13, -28, 1.5, 2.8, 3.4], [22, -36, 1.8, 3.4, 4]],
];
/** Езерото в голямата зала. */
export const POOL = { x: 9, z: -7, r: 9.5, level: 1.05, bed: -1.5 };
/** Дупката в тавана над езерото: оттам пада светлина. */
export const SKYLIGHT = { x: 9, z: -7, r: 3.4 };
export const COVER = 7.6; // докъде отвъд стената стига скалната кора
const RIM = 4.6;          // изкопът е толкова по-широк от стената, та скатът на терена да остане зад нея

const near = (x, z) => Math.abs(x - GLAVA.x) < GLAVA.r + 12 && Math.abs(z - GLAVA.z) < GLAVA.r + 12;
/** Скалата без пещерата. y е земята под нея. */
export function hillAt(y, x, z) {
  const dx = x - GLAVA.x, dz = z - GLAVA.z; if (!near(x, z)) return y;
  const d = Math.hypot(dx, dz), e = d / GLAVA.r + noise2(x / 34 + 9, z / 34) * 0.09; if (e >= 1) return y;
  const k = d > 0.01 ? (dx * FACE[0] + dz * FACE[1]) / d : 0, c = smooth(0.05, 0.55, k) * smooth(0.12, 0.4, e);
  const soft = 1 - smooth(0.1, 1, e), hard = (1 - 0.34 * smooth(0.1, 0.62, e)) * (1 - smooth(0.62, 0.735, e + noise2(x / 9, z / 9) * 0.03));
  let h = GLAVA.h * lerp(soft, hard, c); const t = smooth(3, 16, h);
  // пластове: стъпала в отвесната страна, а горе челото на Главата
  h += t * (noise2(x / 13, z / 13) * 2.2 + noise2(x / 5.5, z / 5.5 + 4) * 0.7); const p = h / 6.5, f = p - Math.floor(p); h += c * t * (smooth(0.3, 0.75, f) - f) * 4.2;
  h += 6 * (1 - smooth(5, 15, Math.hypot(dx + 17, dz - 9))); return y + Math.max(0, h);
}
const C = { d: 99, y: 2, h: 5 };
/** Пещерата в точка: C.d до стената, C.y под, C.h височина. null, ако е далеч. */
export function caveAt(x, z) {
  if (!near(x, z)) return null; const px = x - GLAVA.x, pz = z - GLAVA.z; let d = 99, wy = 0, wh = 0, w = 0;
  const mix = (q, y, h) => { if (q < d) d = q; const k = Math.exp(-clamp(q, -4, 30) * 1.1); w += k; wy += y * k; wh += h * k; };
  for (const id in HALLS) { const o = HALLS[id]; mix(Math.hypot(px - o.x, pz - o.z) - o.r, o.y, o.h); }
  for (const W of WAYS) for (let i = 1; i < W.length; i++) { const a = W[i - 1], b = W[i], ex = b[0] - a[0], ez = b[1] - a[1], t = clamp(((px - a[0]) * ex + (pz - a[1]) * ez) / (ex * ex + ez * ez), 0, 1); mix(Math.hypot(px - a[0] - ex * t, pz - a[1] - ez * t) - lerp(a[2], b[2], t), lerp(a[3], b[3], t), lerp(a[4], b[4], t)); }
  if (d > 12) return null; C.d = d + noise2(x / 5, z / 5) * 0.55 + noise2(x / 2.1, z / 2.1) * 0.18; C.y = wy / w; C.h = wh / w; return C;
}
/** Таванът (без дупката): купол, който при стената е нисък. */
const roofOf = (c, x, z) => c.y + Math.max(3, c.h * (0.5 + 0.5 * smooth(0, 7, -c.d))) + noise2(x / 3.1, z / 3.1) * 0.4;
/** Изкопава пода. y е скалата отгоре (hillAt). */
export function caveDig(y, x, z) {
  const c = caveAt(x, z); if (!c || c.d > RIM) return y; let f = c.y + noise2(x / 6, z / 6) * 0.16; const q = Math.hypot(x - GLAVA.x - POOL.x, z - GLAVA.z - POOL.z); if (q < POOL.r + 3) f = lerp(POOL.bed, f, smooth(POOL.r * 0.35, POOL.r + 2.2, q)); return Math.min(y, f);
}
/** Под скалата ли е точката: { d, y, roof, top } или null под открито небе. top е повърхността горе (1e4 = дупката към небето); ground(x, z) е земята без скалата. */
const U = { d: 0, y: 0, roof: 0, top: 0 };
export function under(x, z, ground, grow = 0) {
  const c = caveAt(x, z); if (!c || c.d > grow) return null; U.d = c.d; U.y = c.y;
  if (Math.hypot(x - GLAVA.x - SKYLIGHT.x, z - GLAVA.z - SKYLIGHT.z) < SKYLIGHT.r + noise2(x / 2, z / 2) * 0.9) { U.roof = U.top = 1e4; return U; } // дупката: горе е само небе
  const top = hillAt(ground(x, z), x, z), roof = roofOf(c, x, z); if (c.d <= 0 ? top < roof + 0.9 : top < c.y + 0.8) return null; U.roof = roof; U.top = top; return U;
}
export const isPool = (x, z) => near(x, z) && Math.hypot(x - GLAVA.x - POOL.x, z - GLAVA.z - POOL.z) < POOL.r + 2.5;
