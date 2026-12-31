// Теченията на въздуха за езда на змея (docs/ЕЗДА.md): топли стълбове и въздушни реки. Чиста функция, еднаква за сървъра, клиента и рисуването.
// Местата са измислени, но следват земята: огньове, огрени скали, Дунав, брега, подножието на Хемус, дефилето на Искър.
import { POIS, RIVER_PATHS, heightAt, waterAt, boundaryDist } from './world.js';
import { OGAN } from './nachalo.js';
import { dayFraction } from './constants.js';
import { smooth, clamp } from './noise.js';

const O = POIS.ongal, P = (id, dx = 0, dz = 0) => [POIS[id].x + dx, POIS[id].z + dz], ground = (x, z) => Math.max(heightAt(x, z), waterAt(x, z), 0);
/** Топъл стълб: r полуширина, h докъде стига над земята, v най-бързо издигане м/с, day: само докато слънцето грее скалата. */
const S = (id, [x, z], r, h, v, day = false) => ({ id, x, z, r, h, v, day, y: ground(x, z), ph: (x * 0.013 + z * 0.029) % 6.283 });
export const STULBOVE = [
  // около Онгъл: от огън до огън
  S('stan', P('ongal'), 36, 165, 6.6), S('ogan', [OGAN.x, OGAN.z], 32, 150, 7), S('romei', P('romei_stan'), 36, 150, 6.5), S('pasishte', P('ongal_pasishte'), 30, 130, 5.5), S('ribari', P('ongal_ribari'), 30, 130, 5.5), S('podkova', P('ongal_podkova'), 34, 150, 6),
  S('glava', [3946, -3842], 44, 190, 7, true), S('bilo', P('ongal_gledka', 0, 26), 40, 175, 6.5, true), S('trastika', P('ongal_trastika'), 32, 140, 6),
  // градовете: дим и топли покриви
  ...['noviodunum', 'pliska', 'odesos', 'dorostol', 'prista', 'storgozia', 'bononia', 'zikideva', 'mesemvria', 'deultum', 'beroe', 'philipopol', 'serdika', 'pautalia'].map((id) => S(id, P(id), 38, 170, 6)),
  // огрени скали и върхове
  ...[['altar_madara', -30, 24], ['altar_kaliakra', 0, 20], ['altar_botev', 0, 40], ['altar_trajan', 0, 24], ['altar_musala', 0, 44], ['altar_dyavolsko', 0, 24], ['vihren', 0, 40], ['vitosha', 0, 40], ['rila_lakes', 34, 30], ['belogradchik', 0, 24], ['perperikon', 0, 24], ['beglik_tash', 0, 0], ['pobiti_kamani', 0, 0]].map(([id, x, z]) => S(id, P(id, x, z), 42, 185, 6.8, true)),
];

/** Дунав е самата граница: точката се дърпа навътре, встрани от стената от вятър в края на света (LETI.stena). */
const inward = ([x, z]) => { for (let k = 0; k < 40 && boundaryDist(x, z) < 88; k++) { const e = 12, gx = boundaryDist(x + e, z) - boundaryDist(x - e, z), gz = boundaryDist(x, z + e) - boundaryDist(x, z - e), l = Math.hypot(gx, gz); if (l < 1e-6) z += 6; else { x += gx / l * 6; z += gz / l * 6; } } return [x, z]; };
/** Същият път с точки на равни 26 м: разтегленото се допълва. */
const even = (L) => { const o = [L[0]]; let need = 26; for (let i = 1; i < L.length; i++) { const [x, z] = L[i - 1], dx = L[i][0] - x, dz = L[i][1] - z, l = Math.hypot(dx, dz); let d = need; for (; d < l; d += 26) o.push([x + dx * d / l, z + dz * d / l]); need = d - l; } o.push(L[L.length - 1]); return o; };
const bed = (id, from, to, h) => { const r = RIVER_PATHS.filter((q) => q.id === id).sort((a, b) => b.p.length - a.p.length)[0].p, near = ([x, z]) => r.reduce((b, q, i) => (Math.hypot(q[0] - x, q[1] - z) < Math.hypot(r[b][0] - x, r[b][1] - z) ? i : b), 0), a = near(from), b = near(to), n = Math.max(2, Math.round(Math.abs(b - a) / 26)); let L = Array.from({ length: n + 1 }, (_, k) => r[Math.round(a + (b - a) * k / n)].slice(0, 2));
  for (let m = 0; m < 16; m++) { L = even(L.map(inward)); L = L.map((q, i) => { const c = L[Math.max(0, i - 1)], d = L[Math.min(L.length - 1, i + 1)]; return [(c[0] + 2 * q[0] + d[0]) / 4, (c[1] + 2 * q[1] + d[1]) / 4]; }); }
  return L.map((q) => [q[0], q[1], h]); }; // завоите са заоблени: змеят не може да свие като вода
/** Въздушна река: точки [x, z, височина над земята], r полуширина, v скорост. loop: затворен кръг. */
const LINES = [
  { id: 'rebra', r: 21, v: 11, loop: true, p: [[O.x - 76, O.z - 44, 62], [O.x - 66, O.z + 16, 62], [O.x - 4, O.z + 40, 58], [O.x + 70, O.z + 18, 46], [O.x + 148, O.z - 12, 20], [O.x + 205, O.z - 12, 14], [O.x + 262, O.z - 8, 22], [3872, -3835, 52], [3950, -3796, 72], [4046, -3834, 80], [4062, -3930, 80], [3972, -3990, 72], [3850, -4014, 62], [3724, -4014, 56], [3590, -4000, 60]] },
  { id: 'liman', r: 24, v: 11, p: [[O.x + 20, O.z + 40, 56], [3560, -3770, 40], [3590, -3680, 46], [3690, -3600, 52], [3740, -3480, 60], [3660, -3380, 66], [3540, -3350, 60]] },
  // голямата обиколка: брегът на юг, Хемус на запад, Искър на север, Дунав обратно до Онгъл
  { id: 'bryag', r: 34, v: 13, p: [[3690, -3560, 60], [3860, -3200, 66], [3990, -2800, 66], [3970, -2400, 62], [3890, -2000, 62], [3780, -1500, 62], [3715, -1000, 62], [3610, -680, 64], [3560, -500, 66], [3400, -300, 74], [3130, -260, 68], [2920, -110, 62], [2750, 150, 58], [2715, 480, 56], [2660, 820, 58], [2480, 1130, 60], [2290, 1380, 60], [2040, 1535, 66]] },
  { id: 'hemus', r: 36, v: 13, p: [[2450, 1130, 66], [2080, 1040, 70], [1500, 960, 76], [900, 1080, 80], [300, 1150, 80], [-300, 1180, 80], [-800, 1240, 80], [-1300, 1200, 84], [-1900, 1190, 84], [-2560, 1010, 80], [-3140, 1010, 76], [-3440, 1120, 70]] },
  { id: 'iskar', r: 28, v: 13, p: bed('iskar', [-3390, 1300], [-1960, -700], 46) },
  { id: 'dunav', r: 34, v: 13, p: [...bed('danube', [-4113, -998], [3170, -3808], 50), [3340, -3835, 54], [O.x - 40, O.z + 60, 62]] },
  { id: 'trakiya', r: 34, v: 13, p: [[-3440, 1190, 70], [-3060, 1480, 80], [-2623, 1770, 80], [-2080, 2040, 66], [-1533, 2150, 60], [-900, 1960, 60], [-333, 1670, 62], [260, 1540, 60], [851, 1575, 60], [1460, 1640, 60], [1990, 1610, 60]] },
];
/** Готовите реки: точките са през 20–25 м, с височина в света и посока. p: [x, y, z, tx, ty, tz, сила 0..1]. */
export const REKI = LINES.map(({ id, r, v, loop, p }) => {
  const n = p.length, at = (i) => p[loop ? (i + n) % n : clamp(i, 0, n - 1)], L = [], cr = (a, b, c, d, u) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
  for (let i = 0; i < (loop ? n : n - 1); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), m = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 22)); for (let k = 0; k < m; k++) { const u = k / m, f = (q) => cr(a[q], b[q], c[q], d[q], u); L.push([f(0), 0, f(1), 0, 0, 0, 1, f(2)]); } }
  if (!loop) L.push([p[n - 1][0], 0, p[n - 1][1], 0, 0, 0, 1, p[n - 1][2]]);
  const N = L.length, G = L.map((q) => ground(q[0], q[2])), id_ = (i) => (loop ? (i + N) % N : clamp(i, 0, N - 1)), w = 7; // земята под тях е изгладена: реката не следва всяка гърбица
  L.forEach((q, i) => { let s = 0, k = 0, hi = 0; for (let j = -w; j <= w; j++) { const g = G[id_(i + j)], f = w + 1 - Math.abs(j); s += g * f; k += f; if (Math.abs(j) < 3) hi = Math.max(hi, g); } q[1] = Math.max(s / k, (s / k + hi) / 2) + q[7]; });
  L.forEach((q, i) => { const a = L[id_(i - 1)], b = L[id_(i + 1)], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l = Math.hypot(x, y, z) || 1; q[3] = x / l; q[4] = y / l; q[5] = z / l; q[6] = loop ? 1 : smooth(0, 6, Math.min(i, N - 1 - i)); q.length = 7; });
  return { id, r, v, loop: !!loop, p: L };
});

// ---------- бързо търсене: квадрати от 96 м, в тях само близките отсечки и стълбове
const C = 96, GRID = new Map(), key = (x, z) => Math.floor(x / C) * 4096 + Math.floor(z / C), cell = (k) => { let c = GRID.get(k); if (!c) GRID.set(k, c = { s: [], r: [] }); return c; };
const spread = (x0, z0, x1, z1, f) => { for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) f(cell(i * 4096 + j)); };
for (const s of STULBOVE) spread(s.x - s.r - 6, s.z - s.r - 6, s.x + s.r + 6, s.z + s.r + 6, (c) => c.s.push(s));
for (const R of REKI) for (let i = 0; i < R.p.length - (R.loop ? 0 : 1); i++) {
  const a = R.p[i], b = R.p[(i + 1) % R.p.length], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], g = { a, b, x, y, z, l2: x * x + y * y + z * z };
  spread(Math.min(a[0], b[0]) - R.r, Math.min(a[2], b[2]) - R.r, Math.max(a[0], b[0]) + R.r, Math.max(a[2], b[2]) + R.r, (c) => { let e = c.r.find((q) => q.R === R); if (!e) c.r.push(e = { R, g: [] }); e.g.push(g); });
}
const sm = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u)), NONE = Object.freeze({ x: 0, y: 0, z: 0, kind: null });
/** Колко топли скалата в миг t (мс по часа на света): от утрото до залеза. */
export const sluntse = (t) => { const f = dayFraction(t); return sm((f - 0.27) / 0.09) * sm((0.79 - f) / 0.09); };
/** Къде е сега средата на стълба: полюшва се леко. */
export const sreda = (s, t) => [s.x + Math.sin(t / 9000 + s.ph) * 4, s.z + Math.cos(t / 11000 + s.ph) * 4];
/** Вятърът в точка (м/с) в миг t (мс по часа на света). kind: 'stulb', 'reka' или null, което носи по-силно. */
export function vyatar(x, y, z, t) {
  const c = GRID.get(key(x, z)); if (!c) return NONE; let wx = 0, wy = 0, wz = 0, ks = 0, kr = 0;
  for (const s of c.s) {
    const px = s.x + Math.sin(t / 9000 + s.ph) * 4 - x, pz = s.z + Math.cos(t / 11000 + s.ph) * 4 - z, d2 = px * px + pz * pz; if (d2 >= s.r * s.r) continue; const h = y - s.y; if (h <= -2 || h >= s.h) continue;
    const d = Math.sqrt(d2) / s.r, w = sm((1 - d) / 0.5) * sm((h + 2) / 10) * sm((s.h - h) / 45) * (s.day ? sluntse(t) : 1), v = w * s.v; if (w <= 0) continue; wy += v; wx += px / s.r * w * 2.2; wz += pz / s.r * w * 2.2; ks += v; // лекото дърпане навътре помага да се кръжи
  }
  for (const { R, g } of c.r) {
    let bd = 1e18, bx = 0, by = 0, bz = 0, B = null, u = 0; for (const q of g) { const a = q.a, ex = x - a[0], ey = y - a[1], ez = z - a[2]; let k = (ex * q.x + ey * q.y + ez * q.z) / q.l2; k = k < 0 ? 0 : k > 1 ? 1 : k; const dx = q.x * k - ex, dy = q.y * k - ey, dz = q.z * k - ez, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; bx = dx; by = dy; bz = dz; B = q; u = k; } }
    if (!B || bd >= R.r * R.r) continue; const q = Math.sqrt(bd) / R.r, a = B.a, b = B.b, w = sm((1 - q) / 0.55) * (a[6] + (b[6] - a[6]) * u); if (w <= 0) continue; const v = R.v * w, p = 3.4 * w / R.r;
    wx += (a[3] + (b[3] - a[3]) * u) * v + bx * p; wy += (a[4] + (b[4] - a[4]) * u) * v + by * p + 0.9 * w; wz += (a[5] + (b[5] - a[5]) * u) * v + bz * p; kr += v; // държи те в средата и малко те носи
  }
  if (ks + kr <= 0) return NONE;
  const l = Math.sqrt(wx * wx + wy * wy + wz * wz); if (l > 9) { const e = l - 9, m = (9 + 3 * e / (e + 3)) / l; wx *= m; wy *= m; wz *= m; } // никога над 12 м/с (LETI.vyatar), и там, където теченията се пресичат
  return { x: wx, y: wy, z: wz, kind: kr * 0.5 > ks ? 'reka' : 'stulb' };
}
