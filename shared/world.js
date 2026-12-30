// Светът: реалният релеф на България, води, области, пътища, селища, ресурси. Собственик: world-smith.
// Без three, без DOM, без node модули. Север = -z, изток = +x, y нагоре.
import { wallLine, wallR, squareR } from './town-walls.js';
import { GRADOVE } from './gradove/ongal.js';
import { WORLD_SEED, HEIGHT_SCALE } from './constants.js';
import { GEO, BORDER, RIVERS, DEM_B64 } from './geodata.js';
import { POIS, project } from './geo.js';
import { RELIEF } from './podkova-relief.js';
import { kosa, rebraColliders, boneAt, TAYNA } from './rebra.js';
import { GLAVA, HALLS, hillAt, caveDig, caveAt, under, isPool, POOL as CAVE_POOL, COVER } from './peshteri.js';
import { OPEN_STARTS, isOpen, when } from './starts.js';
import { rng, hash2, noise2, fbm, ridged, clamp, lerp, smooth } from './noise.js';
export { POIS, CITIES, START_CITY } from './geo.js';
export { BORDER, RIVERS } from './geodata.js';
import { exitsFor, WALLS, OWN_SIZES, TOWN_PLANS } from './towns.js';
import { DUNGEON_X, DUNGEON_LIST, dungeonAt, dungeonCollider, roomAt } from './dungeons.js';

const { nx: NX, nz: NZ, cell: CELL } = GEO, N = NX * NZ;
const X0 = -GEO.width / 2, Z0 = -GEO.depth / 2;
const POI_LIST = Object.values(POIS);
const gi = (x, z) => { // най-близка клетка от 8 м решетка
  const i = clamp(Math.round((x - X0) / CELL), 0, NX - 1), j = clamp(Math.round((z - Z0) / CELL), 0, NZ - 1);
  return j * NX + i;
};
const bil = (F, x, z) => {
  const fx = clamp((x - X0) / CELL, 0, NX - 1.001), fz = clamp((z - Z0) / CELL, 0, NZ - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * NX + i;
  return (F[k] * (1 - u) + F[k + 1] * u) * (1 - v) + (F[k + NX] * (1 - u) + F[k + NX + 1] * u) * v;
};
/** Евклидово разстояние (в метри) до най-близката клетка с mask!=0. */
function edt(mask) {
  const INF = 1e12, f = new Float64Array(N), n = Math.max(NX, NZ), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n);
  for (let k = 0; k < N; k++) f[k] = mask[k] ? 0 : INF;
  const pass = (off, step, len) => {
    for (let q = 0; q < len; q++) g[q] = f[off + q * step];
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s;
      do { const p = v[k]; s = (g[q] + q * q - (g[p] + p * p)) / (2 * q - 2 * p); } while (s <= z[k] && --k > -1);
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const d = q - v[k]; f[off + q * step] = d * d + g[v[k]]; }
  };
  for (let i = 0; i < NX; i++) pass(i, NX, NZ);
  for (let j = 0; j < NZ; j++) pass(j * NX, 1, NX);
  const out = new Float32Array(N);
  for (let k = 0; k < N; k++) out[k] = Math.sqrt(Math.min(f[k], 1e9)) * CELL;
  return out;
}

// ------------------------------------------------------------------ DEM
const S = new Float32Array(N);         // игрови метри, обработена основа
const SEA = new Uint8Array(N);         // 1 = Черно море и лиманите
const LIMAN = new Uint8Array(N);       // 1 = лиман или лагуна: морско ниво, но не море; носи името на земята около него
{
  const b = atob(DEM_B64), H = new Float32Array(N);
  for (let k = 0; k < N; k++) { const v = b.charCodeAt(k * 2) | (b.charCodeAt(k * 2 + 1) << 8); H[k] = v > 32767 ? v - 65536 : v; if (H[k] === -4) SEA[k] = LIMAN[k] = 1; } // -4: лагуна или лиман, на морското ниво
  // морето: запълване от източния край
  const st = [];
  for (let j = 0; j < NZ; j++) { const k = j * NX + NX - 1; if (H[k] <= 0.5) { SEA[k] = 1; st.push(k); } }
  while (st.length) {
    const k = st.pop(), i = k % NX;
    for (const q of [i > 0 ? k - 1 : -1, i < NX - 1 ? k + 1 : -1, k - NX, k + NX]) if (q >= 0 && q < N && !SEA[q] && H[q] <= 0.5) { SEA[q] = 1; st.push(q); }
  }
  { // локвите от няколко клетки не са лиман: стават ливада
    const seen = new Uint8Array(N), q = new Int32Array(N);
    for (let k0 = 0; k0 < N; k0++) if (SEA[k0] && !seen[k0]) { let n = 0; q[n++] = k0; seen[k0] = 1; for (let h = 0; h < n; h++) { const k = q[h], i = k % NX; for (const o of [i > 0 ? k - 1 : -1, i < NX - 1 ? k + 1 : -1, k - NX, k + NX]) if (o >= 0 && o < N && SEA[o] && !seen[o]) { seen[o] = 1; q[n++] = o; } } if (n < 150) for (let h = 0; h < n; h++) { SEA[q[h]] = 0; H[q[h]] = 2; } }
  }
  const dSea = edt(SEA), dLnd = edt(SEA.map((v) => 1 - v));
  for (let k = 0; k < N; k++) {
    if (SEA[k]) { const d = dLnd[k]; S[k] = -Math.min(26, 0.35 + d * 0.052 + Math.max(0, -H[k]) * 0.004); }
    else S[k] = Math.max(H[k], Math.min(16, 7 + dSea[k] * 0.12)) * HEIGHT_SCALE;
  }
  // леко изостряне: B-сплайнът по-долу заглажда, така върховете остават на реалната си височина
  const T = S.slice();
  for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) {
    const k = j * NX + i; if (S[k] < 9) continue;
    const m = (T[k - 1] + T[k + 1] + T[k - NX] + T[k + NX]) * 0.17 + (T[k - NX - 1] + T[k - NX + 1] + T[k + NX - 1] + T[k + NX + 1]) * 0.08;
    S[k] = T[k] + clamp((T[k] - m) * 0.38, -5, 5);
  }
}
/** Кубичен B-сплайн върху DEM. */
function dem(x, z) {
  const fx = clamp((x - X0) / CELL, 1, NX - 2.001), fz = clamp((z - Z0) / CELL, 1, NZ - 2.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
  const u2 = u * u, u3 = u2 * u, a0 = (1 - 3 * u + 3 * u2 - u3) / 6, a1 = (4 - 6 * u2 + 3 * u3) / 6, a2 = (1 + 3 * u + 3 * u2 - 3 * u3) / 6, a3 = u3 / 6;
  const v2 = v * v, v3 = v2 * v, b0 = (1 - 3 * v + 3 * v2 - v3) / 6, b1 = (4 - 6 * v2 + 3 * v3) / 6, b2 = (1 + 3 * v + 3 * v2 - 3 * v3) / 6, b3 = v3 / 6;
  let k = (j - 1) * NX + i - 1;
  const r0 = S[k] * a0 + S[k + 1] * a1 + S[k + 2] * a2 + S[k + 3] * a3; k += NX;
  const r1 = S[k] * a0 + S[k + 1] * a1 + S[k + 2] * a2 + S[k + 3] * a3; k += NX;
  const r2 = S[k] * a0 + S[k + 1] * a1 + S[k + 2] * a2 + S[k + 3] * a3; k += NX;
  const r3 = S[k] * a0 + S[k + 1] * a1 + S[k + 2] * a2 + S[k + 3] * a3;
  return r0 * b0 + r1 * b1 + r2 * b2 + r3 * b3;
}
/** Основа + детайлен шум (без реки, пътища, площадки). */
/** „Подковата“ отвъд Дунав (docs/ОНГЪЛ-КЪДЕ.md): измереният релеф на долината в мащаб 1:16 (tools/geo/podkova.py), височините са ×1.7, за да личат, а малкият хълм в средата е вдигнат с още 5 м, защото при умаляването се губи. Хълмът на хана е в (−20, −20) спрямо средата. На север остава отворена към реката. */
export const PODKOVA = project(28.503, 45.188);
const RB = atob(RELIEF.data), RN = RELIEF.n, rAt = (i, j) => RB.charCodeAt(clamp(j, 0, RN - 1) * RN + clamp(i, 0, RN - 1));
/** Измерената височина в метри на играта (спрямо средата на долината), гладка между точките. */
function relief(dx, dz) {
  const u = (dx + 20) / RELIEF.step + (RN >> 1), v = (dz + 20) / RELIEF.step + (RN >> 1), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, w = (t, k) => k === 0 ? (1 - t) ** 3 / 6 : k === 1 ? (3 * t ** 3 - 6 * t * t + 4) / 6 : k === 2 ? (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6 : t ** 3 / 6; let h = 0;
  for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) h += rAt(i + p - 1, j + q - 1) * w(a, p) * w(b, q);
  return h * RELIEF.unit * 1.7;
}
function podkova(y, x, z) {
  const dx = x - PODKOVA.x, dz = z - PODKOVA.z, d = Math.hypot(dx, dz); if (d > 235) return y;
  const k = (1 - smooth(172, 232, d)) * smooth(-90, -66, dz); if (k <= 0) return y;
  const e = Math.hypot((dx + 16) / (dx < -16 ? 19 : 25), (dz + 20) / 17), h = relief(dx, dz) - 8.9 + 5 * (1 - smooth(0.25, 1, e + noise2(x / 9, z / 9) * 0.08)); return lerp(y, 1.5 + (h > 3 ? h - 1.5 : h > 0 ? h * h / 6 : 0), k);
}
/** Какво расте в „Подковата“: { wood, dry, burnt } 0..1, или null извън нея. Гората е в гънките и по дъното откъм юг, гърбовете и билото за гледане са голи. */
export function podkovaAt(x, z) {
  const dx = x - PODKOVA.x, dz = z - PODKOVA.z, d = Math.hypot(dx, dz); if (d > 215) return null;
  const n = noise2(x / 17, z / 17) * 0.5, on = 1 - smooth(165, 215, d), h = relief(dx, dz), fold = (relief(dx - 13, dz) + relief(dx + 13, dz) + relief(dx, dz - 13) + relief(dx, dz + 13)) / 4 - h; // над 0 е гънка, под 0 е гръб
  const south = smooth(-14, 6, dz + n * 12), low = 1 - smooth(25, 30, h + n * 4), hill = 1 - smooth(15, 27, Math.hypot(dx + 20, dz + 20)), look = 1 - smooth(10, 19, Math.hypot(x - POIS.ongal_gledka.x, z - POIS.ongal_gledka.z)), high = smooth(11, 15, h);
  const wood = Math.max(south * low * smooth(-92, -66, dx + n * 16) * smooth(-3.2, -1.8, fold + n * 0.6), high * smooth(0.2, 1, fold + n * 0.5) * 0.95) * (1 - hill) * (1 - look) * smooth(-70, -50, dz);
  const burnt = high * smooth(0.1, 0.7, -fold) * (1 - smooth(22, 34, Math.hypot(dx + 118, dz - 22))); // един гръб е тъмен, като опожарен
  return { on, wood: wood * on * (1 - burnt), dry: on * (1 - wood * 0.8) * (0.45 + 0.55 * smooth(-85, -40, dz)), burnt: burnt * on };
}
function natural(x, z) {
  let y = podkova(dem(x, z), x, z);
  if (y < -0.2) return y + noise2(x / 21, z / 21) * 0.25;
  const m = smooth(14, 48, y), shore = smooth(0, 3.2, y);
  y += shore * (noise2(x / 46 + 5.2, z / 46) * lerp(0.9, 2.2, m) + noise2(x / 15, z / 15 - 8.1) * lerp(0.28, 0.8, m));
  if (m > 0.01) y += m * ((ridged(x / 62, z / 62, 3) - 0.55) * 9 + noise2(x / 7.3, z / 7.3) * 0.35);
  const h = smooth(60, 130, y);
  if (h > 0.01) { // във високото: ръбести зъбери и скални прагове (отвесна стъпка, после тераса)
    y += h * (ridged(x / 31 + 3, z / 31, 2) - 0.55) * 7;
    const k = smooth(-0.05, 0.4, noise2(x / 58 + 11, z / 58)) * h * 0.62; if (k > 0.01) { const p = (y + noise2(x / 24, z / 24) * 4) / 11, f = p - Math.floor(p); y += (smooth(0.28, 0.72, f) - f) * 11 * k; }
  }
  return y;
}

// ------------------------------------------------------------------ Реки
// Всяка река: точки през ~6 м по течението, с ниво на водата w (намалява), полуширина hw и дълбочина dep.
export const RIVER_PATHS = [];
const resample = (p, step) => {
  const o = [p[0].slice(0, 2)]; let acc = 0;
  for (let i = 1; i < p.length; i++) {
    let [ax, az] = p[i - 1]; const [bx, bz] = p[i]; let L = Math.hypot(bx - ax, bz - az);
    while (acc + L >= step) { const t = (step - acc) / L; ax += (bx - ax) * t; az += (bz - az) * t; o.push([ax, az]); L = Math.hypot(bx - ax, bz - az); acc = 0; }
    acc += L;
  }
  const e = p[p.length - 1], l = o[o.length - 1]; if (Math.hypot(e[0] - l[0], e[1] - l[1]) > step * 0.4) o.push(e.slice(0, 2));
  return o;
};
const relax = (p, n) => { for (let k = 0; k < n; k++) for (let i = 1; i < p.length - 1; i++) { p[i][0] = (p[i - 1][0] + p[i][0] * 2 + p[i + 1][0]) / 4; p[i][1] = (p[i - 1][1] + p[i][1] * 2 + p[i + 1][1]) / 4; } return p; };
const smoothArr = (a, r) => a.map((_, i) => { let s = 0, n = 0; const q = Math.min(r, i, a.length - 1 - i); for (let k = -q; k <= q; k++) { s += a[i + k]; n++; } return s / n; });
{
  const pieces = RIVERS.map((r) => ({ id: r.id, name: r.name, width: r.width, p: r.points.map((q) => q.slice()) }));
  for (let ch = true; ch;) { // слепване на парчетата от една река
    ch = false;
    outer: for (const a of pieces) for (const b of pieces) if (a !== b && a.id === b.id) {
      const e = a.p[a.p.length - 1], s = b.p[0];
      if (Math.hypot(e[0] - s[0], e[1] - s[1]) < 3) { a.p = a.p.concat(b.p.slice(1)); pieces.splice(pieces.indexOf(b), 1); ch = true; break outer; }
    }
  }
  const len = (p) => p.reduce((s, q, i) => i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0, 0);
  pieces.sort((a, b) => (b.width - a.width) || (len(b.p) - len(a.p)));
  for (const r of pieces) {
    let end = null, p = r.p; const big = r.id === 'danube';
    if (!big) { // вливане: Дунав, друга река или морето
      const e = p[p.length - 1]; let bd = 95;
      for (const o of RIVER_PATHS) for (let i = 0; i < o.p.length; i++) { const d = Math.hypot(o.p[i][0] - e[0], o.p[i][1] - e[1]); if (d < bd) { bd = d; end = { x: o.p[i][0], z: o.p[i][1], w: o.w[i] }; } }
      if (!end && r.id === 'kamchiya') { let x = e[0]; while (x < -X0 - 100 && !SEA[gi(x, e[1])]) x += 8; end = { x: x + 26, z: e[1], w: 0.02 }; }
      if (end) p = p.concat([[end.x, end.z]]);
    }
    p = relax(resample(p, 6), big ? 3 : 2);
    if (!big) { let k = 0; while (p.length - k > 60 && (dem(p[k][0], p[k][1]) > 112 || (k < 90 && dem(p[k][0], p[k][1]) - dem(p[k + 6][0], p[k + 6][1]) > 14))) k++; p = p.slice(k); } // реките тръгват от подножието, не от скалите на върха
    if (!big) { // прилепване към дъното на долината
      const off = p.map((q, i) => {
        const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
        let best = 0, bv = 1e9; for (let o = -20; o <= 20; o += 4) { const v = dem(q[0] + nx * o, q[1] + nz * o) + o * o * 0.004; if (v < bv) { bv = v; best = o; } }
        return [best, nx, nz];
      });
      const o = smoothArr(off.map((q) => q[0]), 6);
      p.forEach((q, i) => { const k = Math.min(1, i / 8, (p.length - 1 - i) / 8); q[0] += off[i][1] * o[i] * k; q[1] += off[i][2] * o[i] * k; });
      p = relax(resample(p, 6), 3);
    }
    const taper = (i) => big ? 1 : lerp(0.38, 1, smooth(0, 45, i));
    for (let it = 0; it < 6; it++) { // реката заобикаля селищата
      p.forEach((q, i) => { for (const c of POI_LIST) { const need = c.radius + r.width / 2 * taper(i) + (big ? 9 : 8), dx = q[0] - c.x, dz = q[1] - c.z, d = Math.hypot(dx, dz); if (d < need) { const s = need / (d || 1); q[0] = c.x + dx * s; q[1] = c.z + dz * s; } } });
      relax(p, 1);
    }
    p = resample(p, 6);
    let w = p.map((q) => dem(q[0], q[1]) - 0.55), m = 1e9;
    w = w.map((v, i) => { m = Math.min(m, Math.max(v, big ? 0.5 : 0.02)); return m; });
    if (end) { for (let i = w.length - 1, k = 0; i >= 0 && k < 26; i--, k++) w[i] = Math.max(end.w, Math.min(w[i], end.w + k * k * 0.035)); w = w.map((v) => Math.max(v, end.w)); }
    w = smoothArr(w, 5).map((v, i, a) => v + (a.length - i) * 0.0006 - (end ? 0 : 0));
    if (!big) for (let i = w.length - 2; i >= 0; i--) w[i] = Math.min(w[i], w[i + 1] + 6 * lerp(0.42, 0.085, smooth(0, 44, i))); // пролом вместо пързалка: в подножието реката се врязва и слиза полегато
    if (end) w[w.length - 1] = Math.min(w[w.length - 1], w[w.length - 2]);
    RIVER_PATHS.push({ id: r.id, name: r.name, width: r.width, p, w, hw: p.map((_, i) => r.width / 2 * taper(i)), dep: big ? 3.6 : r.width >= 14 ? 1.9 : 1.05 });
  }
}
const DANUBE = RIVER_PATHS.find((r) => r.id === 'danube');
// Растер: най-близка отсечка от река/път за всяка 8 м клетка
function rasterize(paths, reach) {
  const seg = [], near = new Int32Array(N).fill(-1), dist = new Float32Array(N).fill(1e9);
  paths.forEach((r, ri) => { for (let i = 0; i < r.p.length - 1; i++) {
    const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], id = seg.length, R = reach + r.hw[i];
    seg.push({ ax, az, dx: bx - ax, dz: bz - az, l2: (bx - ax) ** 2 + (bz - az) ** 2 || 1e-6, w0: r.w[i], w1: r.w[i + 1], h0: r.hw[i], h1: r.hw[i + 1], dep: r.dep, r: ri, i });
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - X0) / CELL)), i1 = Math.min(NX - 1, Math.ceil((Math.max(ax, bx) + R - X0) / CELL));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - R - Z0) / CELL)), j1 = Math.min(NZ - 1, Math.ceil((Math.max(az, bz) + R - Z0) / CELL));
    const s = seg[id];
    for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) {
      const px = X0 + q * CELL - ax, pz = Z0 + j * CELL - az, t = clamp((px * s.dx + pz * s.dz) / s.l2, 0, 1), d = Math.hypot(px - s.dx * t, pz - s.dz * t) - s.h0, k = j * NX + q;
      if (d < dist[k] && d < reach + 6) { dist[k] = d; near[k] = id; }
    }
  } });
  // резултат в общ обект (без заделяне)
  const R = { d: 1e9, e: 1e9, w: 0, hw: 0, dep: 0, seg: -1, t: 0 };
  R.at = (x, z) => {
    R.seg = -1; R.e = 1e9;
    const fx = (x - X0) / CELL, fz = (z - Z0) / CELL;
    if (!(fx >= 0 && fz >= 0 && fx < NX - 1 && fz < NZ - 1)) return false;
    const k = (fz | 0) * NX + (fx | 0);
    let last = -9;
    for (let c = 0; c < 4; c++) {
      const id = near[k + (c & 1) + (c > 1 ? NX : 0)]; if (id < 0 || Math.abs(id - last) < 1) continue; last = id;
      for (let q = Math.max(0, id - 2); q <= id + 2 && q < seg.length; q++) {
        const s = seg[q], px = x - s.ax, pz = z - s.az; let t = (px * s.dx + pz * s.dz) / s.l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = px - s.dx * t, ez = pz - s.dz * t, d = Math.sqrt(ex * ex + ez * ez), hw = s.h0 + (s.h1 - s.h0) * t, e = d - hw;
        if (e < R.e) { R.e = e; R.d = d; R.hw = hw; R.w = s.w0 + (s.w1 - s.w0) * t; R.dep = s.dep; R.seg = q; R.t = t; }
      }
    }
    return R.seg >= 0;
  };
  R.segs = seg; R.near = near; R.dist = dist;
  return R;
}
const RV = rasterize(RIVER_PATHS, 64);
const fords = []; // {x,z,R?} пресичания на пътища; R = широк брод през цялата река
{ // бродът при Новиодунум (Исакча, по-късно Облучица): единственото място, където Дунав се гази
  const c = POIS.noviodunum; let b = null, bd = 1e9; DANUBE.p.forEach((q, i) => { const d = Math.hypot(q[0] - c.x, q[1] - c.z); if (d < bd) { bd = d; b = i; } });
  fords.push({ x: DANUBE.p[b][0], z: DANUBE.p[b][1], w: DANUBE.w[b], hw: DANUBE.hw[b], R: 34 });
}
const onFord = (x, z) => fords.some((f) => f.R && (x - f.x) ** 2 + (z - f.z) ** 2 < (f.R - 8) ** 2);
let DEEP = 0; // вировете за гмуркане се включват чак след разпръскването на ресурсите: така старите id не се местят
function applyRiver(y, x, z) {
  if (!RV.at(x, z)) return y;
  const { d, hw, w, e } = RV; let dep = RV.dep;
  if (d < hw) {
    let pool = 0; if (DEEP && hw > 3.4) { pool = 1; for (const f of fords) pool = Math.min(pool, smooth(f.R || 16, (f.R || 16) + 18, Math.sqrt((x - f.x) ** 2 + (z - f.z) ** 2))); pool *= dep > 3 ? 2.2 : 2.7 * smooth(0.02, 0.34, noise2(x / 44 + 9, z / 44)); const e2 = 1 - (d / hw) ** 2; pool *= e2 * e2; }
    for (const f of fords) { const q = (x - f.x) ** 2 + (z - f.z) ** 2, R = f.R || 12; if (q < R * R) dep = lerp(Math.min(dep, 0.3), dep, smooth(f.R ? R * 0.68 : 4, R, Math.sqrt(q))); }
    const q = d / hw; return w + 0.3 - (dep + 0.3) * (1 - q * q) * (1 + 0.25 * (1 - q * q)) - pool;
  }
  const bank = w + 0.3 + Math.min(e, 6) * 0.07, b = clamp(Math.abs(y - bank) * 1.35, 9, 58);
  return e >= b ? y : lerp(bank, y, smooth(0, b, e));
}

// ------------------------------------------------------------------ Граница и море
const BND = new Float32Array(N);       // > 0 вътре
const EAST_BANK = (28.24 - GEO.lon0) * GEO.kx; // оттам на изток земята е и от двете страни на Дунав
const D_SEA = edt(SEA);                // разстояние от сушата до морето
let D_COAST;                           // разстояние от морето до българския бряг
{
  // Дунавската граница следва средата на реката
  const D = DANUBE.p, dd = (q) => { let b = 1e9, bi = 0; for (let i = 0; i < D.length; i++) { const d = (D[i][0] - q[0]) ** 2 + (D[i][1] - q[1]) ** 2; if (d < b) { b = d; bi = i; } } return [Math.sqrt(b), bi]; };
  const n = BORDER.length, on = BORDER.map((q) => { const [d, i] = dd(q); return d < 50 && q[0] < EAST_BANK ? i : -1; });
  let lo = -1, hi = -1, loI = 1e9, hiI = -1;
  on.forEach((i, k) => { if (i < 0) return; if (i < loI) { loI = i; lo = k; } if (i > hiI) { hiI = i; hi = k; } });
  // махаме участъка lo..hi, който минава по реката
  const count = (a, b) => { let c = 0, t = 0; for (let k = a; k !== b; k = (k + 1) % n) { t++; if (on[k] >= 0) c++; } return c / (t || 1); };
  const fwd = count(lo, hi) > count(hi, lo), mid = D.slice(loI, hiI + 1), poly = [];
  if (fwd) { for (let k = hi; k !== lo; k = (k + 1) % n) poly.push(BORDER[k]); poly.push(...mid); } else { for (let k = lo; k !== hi; k = (k + 1) % n) poly.push(BORDER[k]); poly.push(...mid.reverse()); }
  const ins = new Uint8Array(N), m = poly.length;
  for (let j = 0; j < NZ; j++) {
    const z = Z0 + j * CELL + 0.01, xs = [];
    for (let k = 0; k < m; k++) { const a = poly[k], b = poly[(k + 1) % m]; if ((a[1] > z) !== (b[1] > z)) xs.push(a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
    xs.sort((a, b) => a - b);
    for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.ceil((xs[q] - X0) / CELL)); i <= Math.min(NX - 1, (xs[q + 1] - X0) / CELL); i++) ins[j * NX + i] = 1;
  }
  const dIn = edt(ins), dOut = edt(ins.map((v) => 1 - v)), dm = new Uint8Array(N);
  for (const q of mid) dm[gi(q[0], q[1])] = 1;
  const dDan = edt(dm);
  D_COAST = edt(ins.map((v, k) => (v && !SEA[k] ? 1 : 0)));
  for (let k = 0; k < N; k++) {
    let v = (ins[k] ? dOut[k] - CELL / 2 : -dIn[k] + CELL / 2) + 40 * smooth(24, 90, dDan[k]);
    if (SEA[k]) v = Math.max(v, 350 - D_COAST[k]);
    const i = k % NX, j = (k / NX) | 0; v = Math.min(v, (Math.min(i, j, NX - 1 - i, NZ - 1 - j) - 5) * CELL);
    BND[k] = v;
  }
}
/** Метри до границата на играемия свят (отрицателно = извън). Рендерът рисува мъглата по нея. */
export const boundaryDist = (x, z) => (x > DUNGEON_X ? 200 : x < X0 || z < Z0 || x > -X0 || z > -Z0 ? -999 : bil(BND, x, z));
export const inBounds = (x, z) => boundaryDist(x, z) > 0;
/** Метри от брега (по сушата); над морето ~0. */
export const seaDist = (x, z) => x > DUNGEON_X ? 999 : bil(D_SEA, x, z);
export const isSea = (x, z) => x > DUNGEON_X ? false : x > -X0 || SEA[gi(x, z)] === 1;

// ------------------------------------------------------------------ Области
const KEYS = ['ludogorie', 'coast', 'danube', 'balkan', 'thrace', 'strandzha', 'rhodope', 'rila', 'sea', 'ongal'];
const REG = new Uint8Array(N);
const poly1 = (p, v) => { if (v <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (v <= p[i][0]) return lerp(p[i - 1][1], p[i][1], (v - p[i - 1][0]) / (p[i][0] - p[i - 1][0])); return p[p.length - 1][1]; };
{
  // билото на Стара планина: дължина → ширина на северния и южния ръб
  const north = [[22.4, 43.62], [22.9, 43.45], [23.3, 43.27], [23.8, 43.10], [24.3, 42.97], [25, 42.95], [25.6, 42.98], [26.2, 42.98], [26.8, 43.0], [27.3, 42.96], [27.9, 42.86]];
  const south = [[22.4, 43.35], [22.9, 43.05], [23.3, 42.88], [23.8, 42.74], [24.3, 42.68], [25, 42.665], [25.6, 42.68], [26.2, 42.70], [26.8, 42.73], [27.3, 42.74], [27.9, 42.72]];
  const rho = [[23.55, 42.02], [23.95, 42.10], [24.4, 42.05], [24.9, 41.98], [25.4, 41.95], [25.9, 41.82], [26.3, 41.62], [26.6, 41.3]];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = j * NX + i, x0 = X0 + i * CELL, z0 = Z0 + j * CELL;
    if (SEA[k]) REG[k] = 8; if (SEA[k] && !LIMAN[k]) continue;
    const x = x0 + noise2(x0 / 90, z0 / 90) * 26, z = z0 + noise2(x0 / 90 + 40, z0 / 90) * 26, lon = GEO.lon0 + x / GEO.kx, lat = GEO.lat0 - z / GEO.kz;
    let r;
    if (lon > 27.95 && lat > 45.02) r = 9;
    else if (lon > 26.75 && lat < 42.49) r = 5;
    else if (D_SEA[k] < 500 + noise2(x0 / 60, z0 / 60) * 30 && lat > 42.4) r = 1;
    else if (lat > poly1(north, lon)) r = lon < 26.2 ? 2 : 0;
    else if (lat > poly1(south, lon)) r = 3;
    else if (lon < 23.84 && lat > poly1(rho, lon) || lon < 23.72) r = 7;
    else if (lat < poly1(rho, lon)) r = 6;
    else r = 4;
    if (LIMAN[k]) LIMAN[k] = r + 1; if (!SEA[k]) REG[k] = r;
  }
}
// Малки начални области около селищата на родовете (STARTS.zone): име, нива и врагове са техни, а земята, гората и музиката остават на областта, в която лежат.
const ZONED = OPEN_STARTS.filter((s) => s.zone), ZONE = ZONED.length ? new Uint8Array(N) : null;
ZONED.forEach((s, n) => { const p = POIS[s.id]; for (let k = 0; k < N; k++) { const x = X0 + k % NX * CELL, z = Z0 + ((k / NX) | 0) * CELL; if (REG[k] !== 8 && Math.hypot(x - p.x, z - p.z) < s.zone + noise2(x / 60, z / 60) * 14) ZONE[k] = n + 1; } });
const nameOf = (x, z) => { const k = gi(x, z); return ZONE?.[k] ? ZONED[ZONE[k] - 1].id : KEYS[REG[k] === 8 && LIMAN[k] ? LIMAN[k] - 1 : REG[k]]; };
/** Областта на играта: име, нива и врагове. */
export const regionAt = (x, z) => { const q = x > DUNGEON_X && dungeonAt(x, z); if (q) { const p = POIS[q.d.at]; return nameOf(p.x, p.z); } return nameOf(x, z); };
/** Голямата област по вид: мъгла, звуци и музика. Различава се от regionAt само в малките начални области. */
export const landscapeAt = (x, z) => { const q = x > DUNGEON_X && dungeonAt(x, z), p = q ? POIS[q.d.at] : { x, z }; return KEYS[REG[gi(p.x, p.z)]]; };
export const regionIndexAt = (x, z) => REG[gi(x, z)];
export const REGION_KEYS = KEYS;

// ------------------------------------------------------------------ Площадки на местата
/** Места, вдигнати на високо. h: височина; bank: ширина на стръмния бряг; ways: [dx, dz, дължина, височина в края] на полегатите пътища нагоре (по портите), 8 м от двете страни. Станът на Онгъла е крепост от природата: плато между две езера (docs/ОНГЪЛ-КЪДЕ.md). */
const RISE = { ongal: { h: 11, bank: 7, ways: [[0.02, 1, 17, 4], [-0.8, -0.6, 42], [0.7, -0.714, 42]] }, ongal_val: { h: 4 }, ongal_gledka: { h: 27 } };
function riseAt(q, y, dx, dz, e) {
  let len = q.bank; for (const [x, z, l, end] of q.ways) if (dx * x + dz * z > 0) { const k = 1 - smooth(8, 16, Math.abs(dx * z - dz * x)); len = Math.max(len, lerp(q.bank, l, k)); if (end != null && e < l) y = lerp(y, end, k); }
  return e >= len ? y : lerp(q.h, y, e / len);
}
const PAD_CELL = 64, PNX = Math.ceil(GEO.width / PAD_CELL) + 1, PNZ = Math.ceil(GEO.depth / PAD_CELL) + 1;
const PADS = Array.from({ length: PNX * PNZ }, () => null);
for (const p of POI_LIST) {
  let s = 0; const R = p.radius;
  if (p.kind === 'altar' || p.id === 'vihren' || p.id === 'vitosha') s = Math.max(dem(p.x, p.z), dem(p.x + 6, p.z), dem(p.x - 6, p.z), dem(p.x, p.z + 6), dem(p.x, p.z - 6));
  else { let n = 0; for (let a = 0; a < 8; a++) for (const q of [0.25, 0.55, 0.85]) { const c = [1, 0.7071, 0, -0.7071, -1, -0.7071, 0, 0.7071]; s += Math.max(0.5, dem(p.x + c[a] * R * q, p.z + c[(a + 6) % 8] * R * q)); n++; } s /= n; }
  p.pad = Math.max(s, p.kind === 'city' ? 1.9 : 1.4);
  if (RV.at(p.x, p.z) && RV.e < R + 30) p.pad = Math.max(p.pad, RV.w + 1.2);
  if (p.style === 'port') p.pad = Math.min(p.pad, 3.2);
  if (RISE[p.id]) p.pad = RISE[p.id].h;
  p.y = p.pad;
  const reach = R + 74;
  for (let j = Math.max(0, Math.floor((p.z - reach - Z0) / PAD_CELL)); j <= Math.min(PNZ - 1, Math.floor((p.z + reach - Z0) / PAD_CELL)); j++)
    for (let i = Math.max(0, Math.floor((p.x - reach - X0) / PAD_CELL)); i <= Math.min(PNX - 1, Math.floor((p.x + reach - X0) / PAD_CELL)); i++) (PADS[j * PNX + i] ??= []).push(p);
}
/** Радиус на равното: острите върхове и езерният циркус не са площади. */
const FLAT = { vihren: 8, vitosha: 10, rila_lakes: 9 }, flatR = (p) => (FLAT[p.id] ?? p.radius) + 2;
const padsAt = (x, z) => { const i = Math.floor((x - X0) / PAD_CELL), j = Math.floor((z - Z0) / PAD_CELL); return i < 0 || j < 0 || i >= PNX || j >= PNZ ? null : PADS[j * PNX + i]; };
function applyPads(y, x, z) {
  const L = padsAt(x, z); if (!L) return y;
  for (let k = 0; k < L.length; k++) {
    const p = L[k]; if (p.bare) continue; const dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz, R = flatR(p); if (d2 > (R + 72) * (R + 72)) continue;
    const e = Math.sqrt(d2) - R; if (e > 0 && RISE[p.id]?.ways) { y = riseAt(RISE[p.id], y, dx, dz, e); continue; } const b = p.pad > 150 ? clamp(Math.abs(y - p.pad) * 0.9, 5, 26) : clamp(Math.abs(y - p.pad) * 1.5, 12, 70); // върховете остават остри
    if (e < b) y = e <= 0 ? p.pad + noise2(x / 9, z / 9) * 0.06 : lerp(p.pad, y, smooth(0, b, e));
  }
  return y;
}

// ------------------------------------------------------------------ Езера
const at = (id, dx, dz) => ({ x: POIS[id].x + dx, z: POIS[id].z + dz });
export const LAKES = [
  { id: 'srebarna', name: 'Сребърна', ...at('srebarna', 8, 34), rx: 30, rz: 19, dep: 2.2 },
  // Седемте рилски езера, стъпало над стъпало: от Сълзата (най-горе, под стената) до Долното. lobes: дялове [dx, dz, r] в дялове от rx/rz
  { id: 'rila1', name: 'Сълзата', ...at('rila_lakes', -16, 69), rx: 8, rz: 7, dep: 1.8, b: 9 },
  { id: 'rila2', name: 'Окото', ...at('rila_lakes', 9, 47), rx: 13, rz: 10, dep: 3.4, b: 10 },
  { id: 'rila3', name: 'Бъбрека', ...at('rila_lakes', 25, 23), rx: 15, rz: 11, dep: 2.6, b: 10, lobes: [[-0.62, 0.22, 0.52], [0, -0.22, 0.5], [0.62, 0.22, 0.52]] },
  { id: 'rila4', name: 'Близнака', ...at('rila_lakes', 26, -12), rx: 9, rz: 15, dep: 2.3, b: 10, lobes: [[0.05, -0.55, 0.62], [-0.05, 0.55, 0.6], [0, 0, 0.36]] },
  { id: 'rila5', name: 'Трилистника', ...at('rila_lakes', -10, -35), rx: 12, rz: 11, dep: 1.8, b: 10, lobes: [[0, -0.55, 0.52], [-0.52, 0.36, 0.52], [0.52, 0.36, 0.52]] },
  { id: 'rila6', name: 'Рибното', ...at('rila_lakes', -22, -66), rx: 13, rz: 9, dep: 1.7, b: 11 },
  { id: 'rila7', name: 'Долното', ...at('rila_lakes', 10, -94), rx: 10, rz: 13, dep: 2.1, b: 12 },
  { id: 'varna', name: 'Езерото при Одесос', ...at('odesos', -104, 26), rx: 40, rz: 15, dep: 2.6 },
  { id: 'burgas', name: 'Вая', ...at('deultum', -84, -30), rx: 27, rz: 20, dep: 1.9 },
];
for (const l of LAKES) l.level = applyPads(applyRiver(natural(l.x, l.z), l.x, l.z), l.x, l.z) - 0.35;
/** Допълнителна дълбочина в средата, за гмуркане; брегът остава същият. */
const POOL = { srebarna: 3.6, rila1: 2.2, rila2: 5.4, rila3: 3.4, rila4: 2.8, rila5: 2.8, rila6: 2.4, rila7: 3, varna: 4.2, burgas: 3.6 };
const LAKE_BOX = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
/** Нормирано разстояние до езеро: под 1 е вода. */
export const lakeAt = (l, x, z) => { const dx = (x - l.x) / l.rx, dz = (z - l.z) / l.rz; let q = Math.sqrt(dx * dx + dz * dz); if (l.lobes && q < 4) { let m = 9; for (const c of l.lobes) { const v = Math.sqrt((dx - c[0]) ** 2 + (dz - c[1]) ** 2) / c[2]; m = Math.min(m, 1 + (v - 1) * c[2] * 1.4); } q = Math.max(0, m); } return q > 4 ? q : q * (1 + 0.13 * noise2(x / 9 + l.rx, z / 9)); };
const LAKE_HASH = new Map();
for (const l of LAKES) for (let j = Math.floor((l.z - l.rz - 45) / 64); j <= Math.floor((l.z + l.rz + 45) / 64); j++) for (let i = Math.floor((l.x - l.rx - 45) / 64); i <= Math.floor((l.x + l.rx + 45) / 64); i++) { const k = i * 1000 + j; if (!LAKE_HASH.has(k)) LAKE_HASH.set(k, []); LAKE_HASH.get(k).push(l); }
const lakesNear = (x, z) => LAKE_HASH.get(Math.floor(x / 64) * 1000 + Math.floor(z / 64));
function applyLakes(y, x, z) {
  const L = lakesNear(x, z); if (!L) return y;
  let inside = null; for (const l of L) if (lakeAt(l, x, z) < 1) { inside = l; break; }
  for (const l of L) {
    if (inside && l !== inside) continue; // съседното езеро не бива да дърпа дъното на това
    const q = lakeAt(l, x, z), r = Math.min(l.rx, l.rz);
    if (q < 1) y = l.level + 0.3 - (l.dep + 0.3) * (1 - q * q) * 1.15 - DEEP * POOL[l.id] * (1 - q * q) ** 2;
    else { const e = (q - 1) * r, b = clamp(Math.abs(y - l.level) * 1.4, 4, l.b ?? 40); if (e < b) y = lerp(l.level + 0.3, y, smooth(0, b, e)); if (l.b) y = Math.max(y, l.level + 0.32 - Math.max(0, e - 2.6) * 0.9); }
  }
  return y;
}

// ------------------------------------------------------------------ Пътища (A* по релефа; пренасят и проходимостта до върховете)
const LINKS = [['ongal', 'noviodunum'], ['noviodunum', 'dorostol'], ['pliska', 'altar_madara'], ['altar_madara', 'pobiti_kamani'], ['pobiti_kamani', 'odesos'], ['pliska', 'camp_razboinici'], ['pliska', 'dorostol'], ['pliska', 'barrow_sveshtari'], ['barrow_sveshtari', 'prista'], ['dorostol', 'srebarna'],
  ['odesos', 'camp_pirati'], ['camp_pirati', 'altar_kaliakra'], ['odesos', 'mesemvria'], ['mesemvria', 'deultum'], ['deultum', 'beglik_tash'], ['beglik_tash', 'camp_nestinari'], ['deultum', 'camp_romei_south'], ['camp_romei_south', 'beroe'],
  ['camp_razboinici', 'zikideva'], ['zikideva', 'prista'], ['zikideva', 'storgozia'], ['zikideva', 'barrow_kazanlak'], ['barrow_kazanlak', 'beroe'], ['barrow_kazanlak', 'altar_botev'], ['beroe', 'philipopol'], ['philipopol', 'altar_trajan'], ['altar_trajan', 'serdika'],
  ['storgozia', 'camp_avar'], ['camp_avar', 'bononia'], ['bononia', 'belogradchik'], ['storgozia', 'serdika'], ['serdika', 'vitosha'], ['serdika', 'pautalia'], ['pautalia', 'rila_lakes'], ['rila_lakes', 'altar_musala'], ['pautalia', 'vihren'], ['philipopol', 'altar_dyavolsko'], ['philipopol', 'perperikon'],
  ['ongal', 'ongal_pasishte'], ['ongal_pasishte', 'ongal_mogila'], ['ongal', 'ongal_ribari'], ['ongal_val', 'ongal_vishka'], ...when('veregava', [['veregava', 'pliska'], ['veregava', 'ver_garlo'], ['veregava', 'ver_ogan']])];
export const ROADS = [];
{
  const C = 16, W = Math.floor(GEO.width / C) + 1, H = Math.floor(GEO.depth / C) + 1, n = W * H, hh = new Float32Array(n), pen = new Float32Array(n), road = new Uint8Array(n);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = X0 + i * C, z = Z0 + j * C, k = j * W + i, b = gi(x, z);
    hh[k] = natural(x, z); pen[k] = BND[b] < 14 || SEA[b] ? 1e6 : D_SEA[b] < 14 ? 3 : 0;
    const e = RV.dist[b]; if (e < 3) pen[k] += RV.near[b] >= 0 && RV.segs[RV.near[b]].r === RIVER_PATHS.indexOf(DANUBE) && !onFord(x, z) ? 1e6 : 5; else if (e < 14) pen[k] += 0.7;
    const L = lakesNear(x, z); if (L) for (const l of L) if (lakeAt(l, x, z) < 1.35) pen[k] += 30;
  }
  const g = new Float32Array(n), from = new Int32Array(n), stamp = new Int32Array(n), done = new Int32Array(n);
  let hk = new Float64Array(1 << 17), hv = new Int32Array(1 << 17), hn = 0, run = 0;
  const push = (k, v) => { let i = hn++; while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
  const pop = () => { const r = hv[0], k = hk[--hn], v = hv[hn]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = v; return r; };
  const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1];
  for (const [a, b] of LINKS) {
    const A = POIS[a], B = POIS[b], cell = (p) => Math.round((p.z - Z0) / C) * W + Math.round((p.x - X0) / C), s = cell(A), t = cell(B), ti = t % W, tj = (t / W) | 0;
    run++; hn = 0; g[s] = 0; stamp[s] = run; from[s] = -1; push(0, s);
    while (hn) {
      const k = pop(); if (done[k] === run) continue; done[k] = run; if (k === t) break;
      const i = k % W, j = (k / W) | 0;
      for (let q = 0; q < 8; q++) {
        const ni = i + DI[q], nj = j + DJ[q]; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        const m = nj * W + ni, L = q > 3 ? 1.4142 : 1, sl = Math.abs(hh[m] - hh[k]) / (C * L), c = g[k] + L * ((road[m] ? 0.45 : 1) + sl * 3 + sl * sl * 26 + pen[m]);
        if (stamp[m] !== run || c < g[m]) { g[m] = c; stamp[m] = run; from[m] = k; const ax = Math.abs(ni - ti), az = Math.abs(nj - tj); push(c + 0.45 * (Math.max(ax, az) + 0.4142 * Math.min(ax, az)), m); }
      }
    }
    let p = []; for (let k = t; k >= 0; k = from[k]) { p.push([X0 + (k % W) * C, Z0 + ((k / W) | 0) * C]); road[k] = 1; if (k === s) break; }
    p.reverse(); p[0] = [A.x, A.z]; p[p.length - 1] = [B.x, B.z];
    p = relax(resample(relax(resample(p, 8), 3), 5), 2);
    let into = null; if (ZONED.some((s) => s.id === a)) { // пътят от включено начало се влива в стар път към същия град: улиците, портите и къщите там не мърдат
      let cut = null; for (let i = 0; i < p.length && !cut; i++) for (const r of ROADS) if (r.from === b || r.to === b) { const j = r.p.findIndex((q) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1]) < 5); if (j >= 0) { cut = [...p.slice(0, i), ...(r.to === b ? r.p.slice(j) : r.p.slice(0, j + 1).reverse())]; into = { road: r, j, n: i }; break; } }
      if (cut) p = cut;
    }
    ROADS.push({ from: a, to: b, p, ...(into && { into }) }); // into: от точка n нататък това е старият път
  }
  for (const r of ROADS) {
    let h = r.p.map((q) => applyRiver(natural(q[0], q[1]), q[0], q[1])); h = smoothArr(h, 7); h = smoothArr(h, 5);
    { // проходим наклон: изкоп и насип, докато никъде не е по-стръмно от ~27°; краищата стъпват на площадките
      const n = h.length, pa = POIS[r.from].pad, pb = POIS[r.to].pad, L = r.p.map((q, i) => (i ? Math.hypot(q[0] - r.p[i - 1][0], q[1] - r.p[i - 1][1]) : 0)), G = 0.5;
      for (let i = 0; i < n; i++) { const a = Math.hypot(r.p[i][0] - POIS[r.from].x, r.p[i][1] - POIS[r.from].z) - flatR(POIS[r.from]), b = Math.hypot(r.p[i][0] - POIS[r.to].x, r.p[i][1] - POIS[r.to].z) - flatR(POIS[r.to]); if (a < 0) h[i] = pa; if (b < 0) h[i] = pb; }
      const D = [0]; for (let i = 1; i < n; i++) D.push(D[i - 1] + L[i]); const all = D[n - 1], S = Math.max(G, Math.abs(pa - pb) / Math.max(1, all - flatR(POIS[r.from]) - flatR(POIS[r.to]) - 8) * 1.04);
      const lo = h.slice(), up = h.slice(); // средно между най-ниската и най-високата линия с допустим наклон, стегната към двата края
      for (let i = 1; i < n; i++) { lo[i] = Math.min(lo[i], lo[i - 1] + L[i] * S); up[i] = Math.max(up[i], up[i - 1] - L[i] * S); } for (let i = n - 2; i >= 0; i--) { lo[i] = Math.min(lo[i], lo[i + 1] + L[i + 1] * S); up[i] = Math.max(up[i], up[i + 1] - L[i + 1] * S); }
      const ea = flatR(POIS[r.from]) + 4, eb = flatR(POIS[r.to]) + 4; h = h.map((_, i) => { const a = Math.max(0, D[i] - ea) * S, b = Math.max(0, all - D[i] - eb) * S; return clamp(clamp((lo[i] + up[i]) / 2, pa - a, pa + a), pb - b, pb + b); });
    }
    const city = POIS[r.from].kind === 'city' && POIS[r.to].kind === 'city';
    if (r.into) { const d = r.into.road.w[r.into.j] - h[r.into.n]; h = h.map((v, i) => v + d * smooth(r.into.n - 24, r.into.n, i)); } // двата пътя се срещат на една височина
    r.w = h; r.hw = r.p.map(() => (city ? 2.4 : 1.7)); r.dep = 0;
    let inside = false; (r.into ? r.p.slice(0, r.into.n) : r.p).forEach((q) => { const c = RV.at(q[0], q[1]) && RV.e < 0; if (c && !inside && RV.dep < 3) { const s = RV.segs[RV.seg]; fords.push({ x: s.ax + s.dx * RV.t, z: s.az + s.dz * RV.t, w: RV.w, hw: RV.hw }); } inside = c; });
  }
}
export const FORDS = fords;
const RD = rasterize(ROADS.map((r) => (r.into ? { ...r, p: r.p.slice(0, r.into.n + 1) } : r)), 26);
/** Метри до ръба на най-близкия път (отрицателно = върху пътя); 99 ако е далеч. */
export const roadDist = (x, z) => { if (x >= DUNGEON_X) return 99; const e = RD.at(x, z) ? RD.e : 99; return byPath(x, z) ? Math.min(e, PATH.e) : e; };
function applyRoad(y, x, z) {
  if (y < 0.4) return y;
  let e = RD.at(x, z) ? RD.e : 1e9, w = RD.w; if (byPath(x, z) && PATH.e < e) { e = PATH.e; w = PATH.w; } if (e > 1e8) return y;
  const b = clamp(Math.abs(y - w) * 1.5, 4, 24);
  return e <= 0 ? w : e >= b ? y : lerp(w, y, smooth(0, b, e));
}
/** Краят на света по суша е от природата: висок отвесен бряг (по Долния Дунав е льосов), а не невидима стена. Полегата пета, после скат от около 70 градуса, който не се изкачва; горе е равно и крие далечното. Реки, езера и море минават през него. */
const EDGE = 30;
const edgeW = (x, z, b) => b + noise2(x / 17, z / 17) * 3.4 + noise2(x / 5.3 + 7, z / 5.3) * 0.9; // неравната линия на брега
/** Има ли тук бряг: 0 в реки, езера и до морето, 1 на сушата. */
function edgeK(x, z) {
  let k = smooth(4, 26, seaDist(x, z)); if (k <= 0) return 0;
  if (RV.at(x, z)) k *= smooth(3, 14, RV.e); const L = lakesNear(x, z); if (L) for (const l of L) k *= smooth(1.04, 1.3, lakeAt(l, x, z)); return k;
}
function applyEdge(y, x, z) {
  const b = boundaryDist(x, z); if (b > EDGE || b < -900) return y; const k = edgeK(x, z); if (k <= 0) return y; const w = edgeW(x, z, b);
  return y + k * (smooth(27, 13, w) * 2.4 + smooth(14.5, 6, w) * (15 + noise2(x / 70 + 3, z / 70) * 5) + smooth(5, -14, w) * 2);
}
/** Скатът на крайния бряг: героят опира в него и не се катери нито косо, нито със скокове. */
export function edgeWall(x, z) { const b = boundaryDist(x, z); return b < 18 && b > -900 && edgeW(x, z, b) < 12.2 && edgeK(x, z) > 0.3; }

// ------------------------------------------------------------------ Изходи: порта има там, където път пресича стената; ако не стигат за големината, се отваря още една и от нея тръгва пътека до най-близкия път
/** Пътеки от портите и улички в градовете: {city, p, w, hw}. Отделно са от ROADS, за да не местят ресурсите и конската поща. */
export const PATHS = [];
const PATH = { e: 99, w: 0 }, PATH_HASH = new Map();
const byPath = (x, z) => {
  const L = PATH_HASH.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)); if (!L) return false; PATH.e = 1e9;
  for (const s of L) { const dx = s[2] - s[0], dz = s[3] - s[1], t = clamp(((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1e-6), 0, 1), e = Math.sqrt((x - s[0] - dx * t) ** 2 + (z - s[1] - dz * t) ** 2) - s[6]; if (e < PATH.e) { PATH.e = e; PATH.w = s[4] + (s[5] - s[4]) * t; } }
  return PATH.e < 26;
};
function addPath(city, p, w, hw) {
  PATHS.push({ city, p, w, hw });
  for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], s = [a[0], a[1], b[0], b[1], w[i - 1], w[i], hw], R = 26 + hw; for (let u = Math.floor((Math.min(a[0], b[0]) - R) / 32); u <= Math.floor((Math.max(a[0], b[0]) + R) / 32); u++) for (let v = Math.floor((Math.min(a[1], b[1]) - R) / 32); v <= Math.floor((Math.max(a[1], b[1]) + R) / 32); v++) { const k = u * 4096 + v; if (!PATH_HASH.has(k)) PATH_HASH.set(k, []); PATH_HASH.get(k).push(s); } }
}
const turn = (a, b) => Math.abs(((a - b + Math.PI * 5) % (2 * Math.PI)) - Math.PI); // ъгъл между две посоки
/** Пътеките излизат от всички изходи наведнъж: вълна от пътищата наоколо по суха и полегата земя. → (x, z) → {len, p} или null. */
function pathsAround(c, keep) {
  const C = 4, n = Math.ceil((c.radius + 175) / C), S = 2 * n + 1, cost = new Float32Array(S * S).fill(Infinity), from = new Int32Array(S * S).fill(-1), h = new Float32Array(S * S), bad = new Uint8Array(S * S), done = new Uint8Array(S * S), open = new Set();
  const at = (k) => [c.x + (k % S - n) * C, c.z + (((k / S) | 0) - n) * C];
  for (let k = 0; k < S * S; k++) {
    const [x, z] = at(k), d = Math.hypot(x - c.x, z - c.z), L = lakesNear(x, z); h[k] = applyPads(applyRiver(applyRoad(natural(x, z), x, z), x, z), x, z);
    if (d < keep || !inBounds(x, z) || isSea(x, z) || seaDist(x, z) < 8 || h[k] < 0.6 || RV.at(x, z) && RV.e < 4 || L?.some((l) => lakeAt(l, x, z) < 1.2)) bad[k] = 1;
    for (const q of padsAt(x, z) || []) if (q !== c && Math.hypot(x - q.x, z - q.z) < q.radius) bad[k] = 1;
    if (!bad[k] && RD.at(x, z) && RD.e < 0) { cost[k] = 0; open.add(k); }
  }
  while (open.size) {
    let k = -1, m = Infinity; for (const o of open) if (cost[o] < m) { m = cost[o]; k = o; } open.delete(k); done[k] = 1; const i = k % S, j = (k / S) | 0;
    for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { if (!u && !v || i + u < 0 || i + u >= S || j + v < 0 || j + v >= S) continue; const q = k + v * S + u; if (bad[q] || done[q]) continue; const l = C * Math.hypot(u, v), s = Math.abs(h[q] - h[k]) / l; if (s > 0.42) continue; const g = m + l * (1 + s * 8); if (g < cost[q]) { cost[q] = g; from[q] = k; open.add(q); } }
  }
  return (x, z) => { let k = (Math.round((z - c.z) / C) + n) * S + Math.round((x - c.x) / C) + n; if (cost[k] === Infinity) return null; const len = cost[k], p = []; for (; k >= 0; k = from[k]) p.push(at(k)); return { len, p }; };
}
for (const c of POI_LIST) if (c.kind === 'city') {
  const Rw = c.radius - 5, own = TOWN_PLANS[c.id], gates = [], off = (x, z) => Math.hypot(x, z) - wallR(c, Math.atan2(x, z)); // разстояние до стената, + е навън
  for (const r of ROADS) for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i], da = off(a[0] - c.x, a[1] - c.z), db = off(b[0] - c.x, b[1] - c.z); if (da * db < 0) { let t = da / (da - db), g = 0; for (let k = 0; k < 4; k++) { const x = a[0] + (b[0] - a[0]) * t - c.x, z = a[1] + (b[1] - a[1]) * t - c.z, L = Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) || 1; t = clamp(t - (Math.sqrt(x * x + z * z) - wallR(c, Math.atan2(x, z))) / L * (db > da ? 1 : -1), 0, 1); g = Math.atan2(x, z); } const m = gates.findIndex((q) => turn(q, g) < 11 / Rw); if (m < 0) gates.push(g); else if (!ZONED.some((q) => q.id === r.from)) /* пътят от включено начало не мести портите */ gates[m] = Math.atan2(Math.sin(gates[m]) + Math.sin(g), Math.cos(gates[m]) + Math.cos(g)); } }
  // посока към морето
  let sea = null; if (c.style === 'port') { let sx = 0, sz = 0; for (let a = 0; a < 72; a++) for (const e of [15, 35, 55, 80]) { const x = Math.sin(a * Math.PI / 36), z = Math.cos(a * Math.PI / 36); if (isSea(c.x + x * (c.radius + e), c.z + z * (c.radius + e))) { sx += x; sz += z; } } sea = Math.atan2(sx, sz); }
  const want = GRADOVE[c.id] ? 2 : exitsFor(c.radius); // начертаният на ръка град си има свои изходи
  if (gates.length < want) {
    const way = pathsAround(c, c.radius + 5), wish = (own?.exits || []).map((d) => d * Math.PI / 180);
    while (gates.length < want) { // далеч от другите порти и от морето, с къса пътека; пожеланата посока печели
      let best = null, bv = -Infinity;
      for (let i = 0; i < 72; i++) {
        const a = i * Math.PI / 36, gap = Math.min(3, ...gates.map((q) => turn(q, a))); if (gap < 0.66 || sea !== null && turn(a, sea) < 1.05) continue;
        const o = [c.x + Math.sin(a) * (c.radius + 9), c.z + Math.cos(a) * (c.radius + 9)], f = way(...o); if (!f) continue;
        const v = Math.min(gap, 1.9) * 60 - f.len * 0.45 + (wish.some((w) => turn(w, a) < 0.05) ? 500 : 0); if (v > bv) { bv = v; best = { a, f }; }
      }
      if (!best) break; const { a, f } = best, ray = (r) => [c.x + Math.sin(a) * r, c.z + Math.cos(a) * r]; gates.push(a);
      const p = relax(resample([ray(0), ray(c.radius * 0.5), ray(c.radius), ray(c.radius + 7), ...f.p.slice(1)], 5), 2), join = p[p.length - 1]; RD.at(join[0], join[1]); const jw = RD.w; // в края стъпва точно върху пътя
      let w = smoothArr(p.map((q) => applyPads(applyRiver(applyRoad(natural(q[0], q[1]), q[0], q[1]), q[0], q[1]), q[0], q[1])), 3); const D = [0]; for (let i = 1; i < p.length; i++) D.push(D[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      w = w.map((y, i) => { const e = Math.hypot(p[i][0] - c.x, p[i][1] - c.z) - c.radius - 2, b = D[D.length - 1] - D[i]; return e <= 0 ? c.pad : clamp(clamp(y, c.pad - e * 0.42, c.pad + e * 0.42), jw - b * 0.42, jw + b * 0.42); });
      addPath(c.id, p, w, 1.7);
    }
  }
  for (const l of own?.lanes || []) addPath(c.id, l.map(([x, z]) => [c.x + x, c.z + z]), l.map(() => c.pad), 1.1);
  gates.sort((a, b) => a - b); c.gates = gates; c.seaDir = sea;
}
/** Валът на Онгъла: g = голямата порта на пътя, x = малката порта на изток, далеч от мястото на щурма. */
const VAL = { g: POIS.ongal_val.x, x: 0 };
{ const p = POIS.ongal_val; let bd = 1e9; for (let x = p.x - 40; x < p.x + 40; x += 0.5) { const d = RD.at(x, p.z) ? RD.e : 99; if (d < bd) { bd = d; VAL.g = x; } } VAL.x = VAL.g + 9.2 + 9 * 7;
  const X = VAL.x, r = ROADS.find((q) => q.from === 'ongal_val').p, near = r.reduce((a, q) => (q[1] > p.z + 16 && Math.hypot(q[0] - X, q[1] - p.z - 16) < Math.hypot(a[0] - X, a[1] - p.z - 16) ? q : a), r[r.length - 1]); // отвън до пътя за стражницата, отвътре до пътя за стана
  const line = relax(resample([[VAL.g, p.z - 34], [VAL.g + 30, p.z - 26], [X - 12, p.z - 20], [X, p.z - 12], [X, p.z + 12], near], 4), 2); addPath('ongal_val', line, smoothArr(line.map((q) => applyPads(applyRiver(applyRoad(natural(q[0], q[1]), q[0], q[1]), q[0], q[1]), q[0], q[1])), 4), 1.4); }
/** Точната (небакната) височина. */
const land = (x, z) => applyEdge(applyLakes(applyPads(applyRiver(applyRoad(natural(x, z), x, z), x, z), x, z), x, z), x, z); // без скалите с пещери
const raw = (x, z) => { const y = kosa(caveDig(hillAt(land(x, z), x, z), x, z), x, z); return MOLES.length ? applyMoles(y, x, z) : y; };
/** Релефът отдалеч: скалата е цяла, изкопът на пещерата не личи. */
export const heightFar = (x, z) => { const y = kosa(hillAt(land(x, z), x, z), x, z); return MOLES.length ? applyMoles(y, x, z) : y; };
/** Скалата над пещерата: { d, y, roof, top } или null. grow = колко отвъд стената. */
export const caveUnder = (x, z, grow = 0) => (x > DUNGEON_X ? null : under(x, z, land, grow));
/** Вътре в пещерата ли е точката с височина y. */
export const inCave = (x, z, y = -1e9) => { const c = caveUnder(x, z, 0.4); return !!c && y < c.roof + 0.5; };
/** Скална стена за този, който е долу: 0,45 м от нея вече не се минава. */
export const caveWall = (x, z) => { const c = caveUnder(x, z, COVER); return !!c && c.d > -0.45; };
/** Горе на скалата, както се вижда отвън: за тревата и храстите. null = там няма какво да расте. */
export const skinAt = (x, z) => { const c = caveUnder(x, z, COVER); if (c) return c.top < 1e3 ? c.top : null; const o = x < DUNGEON_X && caveAt(x, z); return o && o.d < 1.5 ? null : heightAt(x, z); };
/** Земята под краката: върху скалата над пещерата се стои на нея, а отдолу на пода. */
const STAND = (c) => (c.d < 5 ? 0.9 : 2.4); // до ръба земята под кората е по-груба
export function footAt(x, z, y) { const b = boneAt(x, z); if (y > b - 0.6 && b > heightAt(x, z)) return b; const c = caveUnder(x, z, COVER); return c && c.top < 1e3 && y > c.top - STAND(c) ? c.top : heightAt(x, z); }
/** Спира ли скалата тяло на височина y (не го спира, ако е горе върху нея). deep: колко навътре в нея. */
export const rockStops = (x, z, y, deep = -0.45) => { const c = caveUnder(x, z, COVER); return !!c && c.d > deep && c.top < 1e3 && y <= c.top - STAND(c); };

// ------------------------------------------------------------------ heightAt: 2 м решетка, бакната на плочки при нужда.
// Мрежата на терена в рендера ползва същата решетка и същия диагонал: краката стъпват точно по нея.
export const HCELL = 2, HTILE = 32;
const TS = HCELL * HTILE, TW = GEO.width / TS, TH = Math.ceil(GEO.depth / TS), TV = HTILE + 1;
const TILES = new Array(TW * TH).fill(null); let lean = false;
/** Плочка (HTILE+1)² височини, ред по z. */
export function heightTile(i, j) {
  const k = j * TW + i; let t = TILES[k]; if (t) return t;
  t = TILES[k] = new Float32Array(TV * TV);
  const x0 = X0 + i * TS, z0 = Z0 + j * TS;
  for (let b = 0, q = 0; b < TV; b++) for (let a = 0; a < TV; a++, q++) t[q] = raw(x0 + a * HCELL, z0 + b * HCELL);
  return t;
}
const tri = (a, b, c, d, u, v) => (u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v)); // a=00 b=10 c=01 d=11
export function heightAt(x, z) {
  if (x > DUNGEON_X) return 0; // подземията са равни, на кота 0
  const gx = (x - X0) / TS, gz = (z - Z0) / TS;
  if (!(gx >= 0 && gz >= 0 && gx < TW && gz < TH)) return isSea(x, z) ? -26 : 8;
  const i = gx | 0, j = gz | 0; let t = TILES[j * TW + i]; if (!t) { if (lean) return heightOnce(x, z); t = heightTile(i, j); } const fx = (gx - i) * HTILE, fz = (gz - j) * HTILE;
  let a = fx | 0, b = fz | 0; if (a >= HTILE) a = HTILE - 1; if (b >= HTILE) b = HTILE - 1;
  const q = b * TV + a; return tri(t[q], t[q + 1], t[q + TV], t[q + TV + 1], fx - a, fz - b);
}
/** Същото без бакване на цялата плочка (за масово генериране). */
export function heightOnce(x, z) {
  const fx = (x - X0) / HCELL, fz = (z - Z0) / HCELL, i = Math.floor(fx), j = Math.floor(fz), x0 = X0 + i * HCELL, z0 = Z0 + j * HCELL;
  return tri(raw(x0, z0), raw(x0 + HCELL, z0), raw(x0, z0 + HCELL), raw(x0 + HCELL, z0 + HCELL), fx - i, fz - j);
}
/** Докато върви fn, heightAt не бака нови плочки: за редки точки по целия свят (разполагане на зверовете). Височините са същите. */
export function sparsely(fn) { const was = lean; lean = true; try { return fn(); } finally { lean = was; } }
/** Груба височина за далечен терен. */
export const heightRaw = raw;
export function waterAt(x, z) {
  if (x > DUNGEON_X) return -Infinity;
  if (RV.at(x, z) && RV.e < 0) return RV.w;
  if (isPool(x, z)) return caveUnder(x, z) && heightAt(x, z) < CAVE_POOL.level ? CAVE_POOL.level : -Infinity;
  const L = lakesNear(x, z); if (L) for (const l of L) if (lakeAt(l, x, z) < 1) return l.level;
  if ((x > -X0 || SEA[gi(x, z)] || D_SEA[gi(x, z)] < 24) && heightAt(x, z) < 0.02) return 0;
  return -Infinity;
}
/** Посока на течението при (x,z) или null. */
export function flowAt(x, z) { if (x > DUNGEON_X || !RV.at(x, z) || RV.e > 0) return null; const s = RV.segs[RV.seg], l = Math.sqrt(s.l2); return { x: s.dx / l, z: s.dz / l }; }
/** Метри до ръба на най-близката река (отрицателно = във водата), 99 ако няма. */
export const riverDist = (x, z) => (x < DUNGEON_X && RV.at(x, z) ? RV.e : 99);
/** 0 = равно, 1 = отвесно (1 - y на нормалата): 45° ≈ 0.29, 60° = 0.5. */
export function slopeAt(x, z) {
  const dx = (heightAt(x + 1.2, z) - heightAt(x - 1.2, z)) / 2.4, dz = (heightAt(x, z + 1.2) - heightAt(x, z - 1.2)) / 2.4;
  return 1 - 1 / Math.sqrt(1 + dx * dx + dz * dz);
}
export const MAX_WALK_SLOPE = 0.44;    // ~56°

// ------------------------------------------------------------------ Селища и места: парчета, рисувани от render/world-towns.js
// Парче: {t:тип, x, z, rot, w, d, h, s?, v(вариант 0..1), poi}. rot е като rotation.y в three: локалното +z гледа към (sin rot, cos rot).
export const TOWN_LAYOUT = [], MOLES = [];
/** Станциите за занаяти по селищата: {id, fn, city, x, y, z, rot}. Лицето (+z) гледа към площада. */
export const STATIONS = [];
/** Хановете, по един на град: {city, x, z, y, rot, w, d, h, wallH, keeper:{x,z,yaw}, spot:{x,z,yaw} (където се появяваш), door:{x,z}}. Вратата е на местно +z. */
export const INNS = [];
const COLLIDERS = [];
/** Скали от няколко къса: [местно x, z, радиус, дял от височината] за всеки; съвпада с модела във world-towns.js. */
const LUMPS = {
  spike: (w) => [[0, 0, w * 0.6, 1], [w * 0.42, w * 0.16, w * 0.4, 0.6], [-w * 0.36, w * 0.3, w * 0.36, 0.4]],
  crag: (w) => [[0, 0, w * 0.46, 1], [w * 0.4, 0.8, w * 0.32, 0.6]],
  redrock: (w, v) => { const r = w * 0.52, L = [[0, 0, r * 1.06, 1]]; if (v > 0.35) L.push([r * 0.95, r * 0.4, r * 0.66, 0.55]); if (v > 0.6) L.push([-r * 0.6, r * 0.85, r * 0.6, 0.36]); return L; },
};
{
  const PI = Math.PI, add = (poi, t, x, z, rot, w, d, h, o = {}) => {
    const p = { t, x, z, rot, w, d, h, poi: poi.id, ...o }; TOWN_LAYOUT.push(p);
    if (o.solid === 0) return p;
    if (o.boxes) for (const [lx, lz, bw, bd] of o.boxes) { const c = Math.cos(rot), s = Math.sin(rot); COLLIDERS.push({ x: x + lx * c + lz * s, z: z - lx * s + lz * c, w: bw, d: bd, rot, h }); }
    else if (LUMPS[t]) { const c = Math.cos(rot), s = Math.sin(rot); for (const [lx, lz, lr, lh] of LUMPS[t](w, o.v ?? 0.5)) COLLIDERS.push({ x: x + lx * c + lz * s, z: z - lx * s + lz * c, r: lr, h: h * lh }); }
    else if (o.round) COLLIDERS.push({ x, z, r: o.r ?? w / 2, h }); else COLLIDERS.push({ x, z, w, d, rot, h });
    return p;
  };
  const near = (a, b) => Math.abs(((a - b + PI * 5) % (2 * PI)) - PI);
  // {име: [w, d, h, кръгло?]} размери на сградите
  const B = {
    palace: [22, 13, 11], temple: [13, 13, 9], yurt: [8, 8, 4.6, 1], yurt_big: [11, 11, 6, 1], longhouse: [8, 14, 6.5], forge: [8, 7, 5], stable: [13, 7, 5],
    zemlyanka: [6.5, 8.5, 4], granary: [4.5, 4.5, 5.5], loghouse: [7.5, 9.5, 6],
    basilica: [13, 21, 12], baths: [18, 13, 8], domus: [11, 10, 5.5], insula: [8, 10, 8.5], warehouse: [9, 15, 6.5], fisher: [6, 7.5, 4.5],
    stall: [3.6, 2.6, 3], well: [2.4, 2.4, 3, 1], haystack: [3, 3, 2.8, 1], cart: [2.2, 3.6, 1.6], crates: [2.4, 2, 1.8], barrels: [2, 2, 1.4, 1], woodpile: [3, 1.6, 1.5], drying: [3.4, 0.8, 2.2],
  };
  const PLAN = {
    bulgar: { wall: 'palisade', big: ['palace', 'temple', 'forge', 'stable', 'longhouse', 'yurt_big', 'yurt_big'], homes: ['yurt', 'yurt', 'yurt', 'longhouse', 'yurt'], n: 24, props: ['haystack', 'cart', 'woodpile', 'barrels', 'drying'], np: 26, plaza: 17 },
    slav: { wall: 'wattle', big: ['longhouse', 'forge', 'loghouse', 'granary', 'granary'], homes: ['zemlyanka', 'loghouse', 'zemlyanka'], n: 13, props: ['haystack', 'woodpile', 'cart', 'drying', 'barrels'], np: 16, plaza: 12 },
    roman: { wall: 'stone', big: ['basilica', 'baths', 'forge', 'insula'], homes: ['domus', 'insula', 'insula', 'domus'], n: 13, props: ['crates', 'barrels', 'cart', 'woodpile'], np: 13, plaza: 13 },
    port: { wall: 'stone', big: ['basilica', 'warehouse', 'forge', 'warehouse'], homes: ['insula', 'fisher', 'domus', 'fisher'], n: 13, props: ['crates', 'barrels', 'crates', 'drying', 'cart'], np: 18, plaza: 13 },
  };
  /** Град със собствен план: всяко нещо стои на мястото си, ако е свободно, иначе най-близо до него; каквото не се побира, отпада. */
  function ownTown(c, own, { R, plaza, D, sea }) {
    const G = PI / 180, laid = [], inside = (q, x, z, m) => { if (q.round) return (x - q.x) ** 2 + (z - q.z) ** 2 < (q.w / 2 + m) ** 2; const co = Math.cos(q.rot), si = Math.sin(q.rot), dx = x - q.x, dz = z - q.z; return Math.abs(dx * co - dz * si) < q.w / 2 + m && Math.abs(dx * si + dz * co) < q.d / 2 + m; };
    for (const p of TOWN_LAYOUT) if (p.poi === c.id) laid.push(p);
    /** Стъпката на сградата през метър: суха, вън от пътя и уличките, между площада и стената, и не върху друга. */
    const clear = (x, z, rot, w, d, round, gap) => {
      const co = Math.cos(rot), si = Math.sin(rot), nx = Math.ceil(w / 1.2), nz = Math.ceil(d / 1.2);
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const u = (i / nx - 0.5) * w, v = (j / nz - 0.5) * d; if (round && u * u + v * v > w * w / 4 + 0.1) continue; const X = x + u * co + v * si, Z = z - u * si + v * co, r = Math.hypot(X - c.x, Z - c.z); if (r < (squareR(c, Math.atan2(X - c.x, Z - c.z)) ?? plaza) || r > wallR(c, Math.atan2(X - c.x, Z - c.z)) - D / 2 - 0.4 || roadDist(X, Z) < 0.35 || heightOnce(X, Z) < 0.7 || laid.some((q) => inside(q, X, Z, gap))) return false; }
      return !laid.some((q) => Math.hypot(q.x - x, q.z - z) < 0.8);
    };
    const set = (t, x, z, rot, o) => { const [w, d, h, round] = o.w ? [o.w, o.d, o.h, o.round] : B[t] || OWN_SIZES[t], { force, ...q } = o; const p = add(c, t, x, z, rot, w, d, h, { v: R(), ...(round ? { round, r: w / 2 * 0.95 } : {}), ...q }); laid.push(p); return p; };
    const k = { plaza, edge: (a) => squareR(c, a * G) ?? plaza, sea: sea === null ? null : sea / G, at: (a, r) => [Math.sin(a * G) * r, Math.cos(a * G) * r],
      putAt(t, x, z, rot, o = {}) { x += c.x; z += c.z; const [w, d, , round] = o.w ? [o.w, o.d, 0, o.round] : B[t] || OWN_SIZES[t]; return clear(x, z, rot * G, w, d, round, 0.3) ? set(t, x, z, rot * G, o) : null; },
      put(t, a, r, { rot, gap, ...o } = {}) {
        const [w, d, h, round] = o.w ? [o.w, o.d, o.h, o.round] : B[t] || OWN_SIZES[t]; gap ??= h > 3 ? 1.5 : 0.8;
        for (let n = 0; n < 40; n++) { const s = (n + 1) >> 1, e = a + (n & 1 ? s : -s) * 0.8, q = r + (n > 20 ? (n % 3 - 1) * 1.5 : 0), x = c.x + Math.sin(e * G) * q, z = c.z + Math.cos(e * G) * q, ro = rot === undefined ? Math.atan2(c.x - x, c.z - z) : (rot + e - a) * G; if (o.force || clear(x, z, ro, w, d, round, gap)) return set(t, x, z, ro, o); }
        // няма място наблизо (път, порта): голямата сграда отива на най-близкото свободно в целия пръстен
        if (own.fill && h > 3) for (let e = 4; e <= 180; e += 4) for (const s of [1, -1]) for (const q of [r, plaza + d / 2 + 1.5, r + 3, r - 3]) { const g = (a + s * e) * G, x = c.x + Math.sin(g) * q, z = c.z + Math.cos(g) * q, ro = rot === undefined ? Math.atan2(c.x - x, c.z - z) : (rot + s * e) * G; if (clear(x, z, ro, w, d, round, Math.min(gap, 0.9))) return set(t, x, z, ro, o); }
        return null;
      },
      /** Къщи с гръб към стената, която и да е линията ѝ: from..to са градуси, step е през колко метра. */
      along(t, from, to, step, o = {}) { const [w, d] = B[t] || OWN_SIZES[t]; for (let a = from; a <= to;) { const g = a * G, r = wallR(c, g), p = [Math.sin(g) * r, Math.cos(g) * r], n = wallR(c, g + 0.03), rot = Math.atan2(-(Math.cos(g + 0.03) * n - p[1]), Math.sin(g + 0.03) * n - p[0]), q = D / 2 + d / 2 + 0.9; this.putAt(t, p[0] - Math.sin(rot) * q, p[1] - Math.cos(rot) * q, rot / G + 180, { v: Math.abs(a * 0.137) % 1, ...o }); a += (step ?? w + 0.8) / r / G; } },
      /** Къщи от двете страни на уличка с лице към нея: line е като в lanes, sides кои страни, set докъде е назад от средата. */
      street(t, line, step, { sides = [1, -1], back = 2, ...o } = {}) { const [, d] = B[t] || OWN_SIZES[t]; for (const s of sides) for (let i = 1, rest = step / 2; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (b[0] - a[0]) / l, z = (b[1] - a[1]) / l; for (; rest < l; rest += step) this.putAt(t, a[0] + x * rest - z * s * (back + d / 2), a[1] + z * rest + x * s * (back + d / 2), Math.atan2(z * s, -x * s) / G, { v: Math.abs(rest * 0.23 + i * 0.41 + s * 0.17) % 1, ...o }); rest -= l; } },
      mark(t, a, r, w, h, o) { for (let i = 0; i < 24; i++) { const g = (a + i * 15 * (i & 1 ? 1 : -1)) * G, x = c.x + Math.sin(g) * r, z = c.z + Math.cos(g) * r; if (roadDist(x, z) > w / 2 + 0.4 && heightOnce(x, z) > 0.7 && !laid.some((q) => inside(q, x, z, w / 2))) return set(t, x, z, g + PI, { w, d: w, h, round: 1, r: w / 2, ...o }); } } };
    own.build(k);
  }
  for (const c of POI_LIST) if (c.kind === 'city') {
    const own = TOWN_PLANS[c.id], R = rng(hash2(Math.round(c.x), Math.round(c.z), 77) * 1e9), plan = { ...PLAN[c.style], plaza: c.radius * 0.265 + 4 }, Rw = c.radius - 5, taken = [], { gates, seaDir: sea } = c;
    if (own?.wall) plan.wall = own.wall;
    // крепостен пръстен
    const [L, H, D, gw, door] = WALLS[plan.wall];
    const gx = (a, r = wallR(c, a)) => [c.x + Math.sin(a) * r, c.z + Math.cos(a) * r];
    const seg = (a0, a1) => {
      const n = Math.max(1, Math.round((a1 - a0) * Rw / L));
      for (let i = 0; i < n; i++) {
        const u = a0 + (a1 - a0) * i / n, v = a0 + (a1 - a0) * (i + 1) / n, p = gx(u), q = gx(v), mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
        const o = own?.open, open = o ? (((u + v) / 2 * 180 / PI - o[0]) % 360 + 360) % 360 < o[1] - o[0] : sea !== null && near((u + v) / 2, sea) < 0.85;
        if (!open) add(c, plan.wall, mx, mz, Math.atan2(-(q[1] - p[1]), q[0] - p[0]), Math.hypot(q[0] - p[0], q[1] - p[1]) + 0.3, D, H, { v: R() });
        if (plan.wall === 'stone' && !open && (i > 0) && (n < 4 || i % 2 === 0)) add(c, 'tower', p[0], p[1], u, 5, 5, 9.5, { round: 1, r: 2.6, v: R() });
        if ((plan.wall === 'palisade' && i % 5 === 0 || plan.wall === 'rampart' && (i === 1 || i === n - 1)) && !open && i > 0) add(c, 'watchtower', ...gx(u, Rw - (plan.wall === 'rampart' ? 5 : 3.4)), u, 3.6, 3.6, 9, { v: R() });
      }
    };
    const line = wallLine(c.id), T = 2 * PI;
    /** Стена по начертана линия: прави парчета от ъгъл до ъгъл, кула на видимите ъгли, изнесена навън, за да останат места за къщи отвътре. Краищата стъпват точно до стълбовете на портите. */
    const segLine = (g, h) => {
      const post = (a, s) => { const p = gx(a); return [p[0] + Math.cos(a) * s * (gw + 0.3), p[1] - Math.sin(a) * s * (gw + 0.3)]; }, P = [post(g, 1)], end = post(h, -1);
      const mid = line.flatMap((q) => [q, { ...q, a: q.a + T }, { ...q, a: q.a - T }]).filter((q) => q.a > g && q.a < h).sort((a, b) => a.a - b.a).map((q) => [c.x + q.x, c.z + q.z]);
      for (const q of mid) if (Math.hypot(q[0] - P[P.length - 1][0], q[1] - P[P.length - 1][1]) > 4 && Math.hypot(q[0] - end[0], q[1] - end[1]) > 4) P.push(q); P.push(end); let last = P[0];
      for (let i = 1; i < P.length; i++) {
        const [a, b] = [P[i - 1], P[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / L)), rot = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
        if (i > 1 && plan.wall === 'stone') { const o = P[i - 2], bend = turn(rot, Math.atan2(-(a[1] - o[1]), a[0] - o[0])), u = Math.atan2(a[0] - c.x, a[1] - c.z), op = own?.open, open = op ? ((u * 180 / PI - op[0]) % 360 + 360) % 360 < op[1] - op[0] : sea !== null && near(u, sea) < 0.85; if (!open && bend > 0.2 && Math.hypot(a[0] - last[0], a[1] - last[1]) > 13 && Math.hypot(a[0] - end[0], a[1] - end[1]) > 9) { last = a; add(c, 'tower', a[0] + Math.sin(u) * 1.5, a[1] + Math.cos(u) * 1.5, u, 5, 5, 9.5, { round: 1, r: 2.6, v: R() }); } }
        for (let j = 0; j < n; j++) {
          const f = (j + 0.5) / n, x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f, u = Math.atan2(x - c.x, z - c.z), o = own?.open, open = o ? ((u * 180 / PI - o[0]) % 360 + 360) % 360 < o[1] - o[0] : sea !== null && near(u, sea) < 0.85; if (open) continue;
          add(c, plan.wall, x, z, rot, l / n + 0.3, D, H, { v: R() });
        }
      }
    };
    gates.forEach((g, i) => { const nx = i + 1 < gates.length ? gates[i + 1] : gates[0] + 2 * PI, e = (gw + 0.3) / Rw; if (line) segLine(g, nx); else seg(g + e, nx - e); add(c, 'gate_' + door, ...gx(g), g, gw * 2, Math.min(D, 2.2) + 1.2, WALLS[door][1] + 3.4, { boxes: [[-gw + 0.2, 0, 2.6, 3], [gw - 0.2, 0, 2.6, 3]], v: R() }); });
    const drawn = GRADOVE[c.id]; // начертан на ръка град (shared/gradove): нищо не се разполага случайно
    if (drawn) { for (const [t, x, z, rot, w, d, h, o] of drawn.props) add(c, t, c.x + x, c.z + z, rot, w, d, h, { v: 0.5, ...o }); continue; }
    if (own) ownTown(c, own, { R, plaza: plan.plaza, D, sea });
    // сгради
    const fits = (x, z, r, gap = 1.6) => { const d = Math.hypot(x - c.x, z - c.z); if (d + r > Rw - 2.2 || d - r < plan.plaza) return false; if (roadDist(x, z) < r + 0.6) return false; for (const t of taken) if (Math.hypot(x - t.x, z - t.z) < r + t.r + gap) return false; return !(heightOnce(x, z) < 0.7); };
    const place = (t, tries, prefer) => {
      const [w, d, h, round] = B[t], r = round ? w / 2 : Math.hypot(w, d) / 2 * 0.86;
      for (let k = 0; k < tries; k++) {
        const a = prefer !== undefined && k < tries / 2 ? prefer + (R() - 0.5) * 1.6 : R() * 2 * PI, q = plan.plaza + r + (prefer !== undefined && k < tries / 2 ? R() * 4 : Math.sqrt(R()) * (Rw - plan.plaza - r - 2)), x = c.x + Math.sin(a) * q, z = c.z + Math.cos(a) * q;
        if (!fits(x, z, r, h < 3.1 ? 0.7 : 1.6)) continue;
        let rot = Math.atan2(c.x - x, c.z - z); if (plan.wall === 'stone' && h > 3.1) rot = Math.round((rot - 0.2) / (PI / 2)) * PI / 2 + 0.2; else rot += (R() - 0.5) * 0.4;
        taken.push({ x, z, r }); return add(c, t, x, z, rot, w, d, h, { v: R(), ...(round ? { round, r: w / 2 * 0.95 } : {}) });
      }
    };
    if (!own) {
      plan.big.forEach((t, i) => place(t, 160, t === 'warehouse' && sea !== null ? sea : i === 0 ? PI : undefined));
      for (let i = 0; i < 4; i++) place('stall', 60, i * 1.6);
      place('well', 60, 1);
      for (let i = 0; i < plan.n; i++) place(plan.homes[i % plan.homes.length], 60);
      for (let i = 0; i < plan.np; i++) place(plan.props[(R() * plan.props.length) | 0], 24);
      // площадът: огън/свещен камък/знамена (извън центъра, където се появяват героите)
      const mark = (t, a, r, w, h, o) => { for (let k = 0; k < 24; k++) { const g = a + k * 0.26 * (k & 1 ? 1 : -1), x = c.x + Math.sin(g) * r, z = c.z + Math.cos(g) * r; if (roadDist(x, z) > w / 2 + 0.4 && heightOnce(x, z) > 0.7 && !taken.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + w / 2)) { taken.push({ x, z, r: w / 2 }); return add(c, t, x, z, g + PI, w, w, h, { round: 1, r: w / 2, v: R(), ...o }); } } };
      if (c.style === 'bulgar') { mark('campfire', 0.6, 7, 2, 1.2); mark('runestone', PI, 9, 2.2, 5); for (let i = 0; i < 8; i++) mark('horsetail', i * PI / 4 + 0.35, plan.plaza - 1.5, 0.5, 6); }
      else if (c.style === 'slav') { mark('campfire', 0.6, 5.5, 2, 1.2); mark('idol', PI, 6, 1.4, 5); mark('horsetail', 1.8, plan.plaza - 1, 0.5, 6); }
      else { mark('statue', PI, 6, 2.4, 6); for (let i = 0; i < 14; i++) mark('column', i * PI / 7 + 0.2, plan.plaza - 0.8, 1, 5.4); for (const g of gates) mark('horsetail', g + 0.35, plan.plaza - 1.6, 0.5, 6); }
      for (let i = 0; i < 6; i++) mark('brazier', i * PI / 3 + 0.1, plan.plaza - 1.2, 0.8, 1.6);
    }
    // пристан: каменен вълнолом (вдигнат терен) + дървен кей, кораби, фар
    if (sea !== null) {
      const ux = Math.sin(sea), uz = Math.cos(sea); let s = c.radius * 0.6; while (s < 260 && raw(c.x + ux * s, c.z + uz * s) > 0.25) s += 1;
      const s0 = s - 9, len = 52; MOLES.push({ x0: c.x + ux * s0, z0: c.z + uz * s0, ux, uz, len, hw: 3, y: 1.15 });
      const pt = (al, ac) => [c.x + ux * (s0 + al) + uz * ac, c.z + uz * (s0 + al) - ux * ac];
      add(c, 'pier', ...pt(len / 2, 0), sea, 6.4, len, 1.2, { solid: 0 }); if (own?.mole === 'beacon') add(c, 'brazier', ...pt(len + 1.2, 0), sea, 0.8, 0.8, 1.6, { round: 1, r: 0.4, v: 0.5 }); else add(c, 'lighthouse', ...pt(len + 1.2, 0), sea, 4.6, 4.6, 13, { round: 1, r: 2.3 });
      add(c, 'ship', ...pt(27, 8.6), sea, 5, 17, 9, { v: 0.2, boxes: [[0, 0, 4.4, 15]] }); add(c, 'ship', ...pt(38, -8.8), sea + PI, 5, 17, 9, { v: 0.7, boxes: [[0, 0, 4.4, 15]] }); add(c, 'boat', ...pt(16, -5.2), sea + 0.2, 2, 5, 1, { v: 0.5 }); add(c, 'boat', ...pt(13, 5.4), sea - 0.3, 2, 5, 1, { v: 0.1 });
      add(c, 'crates', ...pt(12, -2), sea, 1.8, 1.6, 1.6, { v: 0.4 }); add(c, 'barrels', ...pt(30, 2.1), sea, 1.6, 1.6, 1.4, { round: 1, v: 0.6 });
    }
  }
  // ------ станции: в свободната южна дъга на площада (NPC стоят по останалите 270°), без случайни числа, за да не местят нищо друго
  const ST = { forge: [2.9, 1.7, 1.5], workbench: [2.3, 1.1, 1.6], cooking: [1.7, 1.7, 1.5, 1], cauldron: [1.6, 1.6, 1.7, 1], loom: [1.9, 1, 1.9] };
  for (const c of POI_LIST) if (c.kind === 'city') {
    const rn = Math.min(16, c.radius * 0.26), near2 = COLLIDERS.filter((q) => (q.x - c.x) ** 2 + (q.z - c.z) ** 2 < 2500), done = [], fns = c.start || c.id === 'pliska' ? ['workbench', 'loom', 'forge', 'cauldron', 'cooking'] : ['workbench', 'forge', 'cooking'];
    const hits = (x, z, r) => near2.some((q) => { if (q.r !== undefined) return Math.hypot(x - q.x, z - q.z) < q.r + r; const co = Math.cos(q.rot), si = Math.sin(q.rot), dx = x - q.x, dz = z - q.z; return Math.abs(dx * co - dz * si) < q.w / 2 + r && Math.abs(dx * si + dz * co) < q.d / 2 + r; });
    const own = GRADOVE[c.id]?.stations; fns.forEach((fn, i) => {
      const [w, d, h, round] = ST[fn], rs = Math.hypot(w, d) / 2 * (round ? 0.71 : 0.92), want = (i / (fns.length - 1) - 0.5) * 0.98; let best = null, bv = 1e9;
      for (let k = 0; k < 120; k++) for (let r = rn - 3.5; r <= rn + 6; r += 0.5) {
        const a = (k - 60) / 60 * PI, x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, ab = Math.abs(a);
        if (ab > 0.54 && Math.abs(r - rn) < rs + 2.2) continue; // пръстенът на NPC
        const v = Math.abs(a - want) * 9 + Math.abs(r - rn) * 0.9 + (ab > 0.54 ? 8 : 0); if (v >= bv) continue;
        if (roadDist(x, z) < rs + 0.5 || done.some((q) => Math.hypot(q.x - x, q.z - z) < q.rs + rs + 1.7) || hits(x, z, rs + 0.7)) continue;
        let ok = true; for (let q = rs + 0.7; q < r - 4 && ok; q += 0.6) ok = !hits(x - Math.sin(a) * q, z - Math.cos(a) * q, 0.55); if (!ok) continue; // права пътека до средата на площада
        bv = v; best = { x, z, a };
      }
      if (own) best = { x: c.x + own[fn][0], z: c.z + own[fn][1], a: own[fn][2] - PI }; if (!best) return; const { x, z, a } = best, rot = a + PI; done.push({ x, z, rs });
      add(c, 'st_' + fn, x, z, rot, w, d, h, { st: fn, v: 0.5, ...(round ? { round, r: w / 2 } : {}) }); STATIONS.push({ id: `${c.id}_${fn}`, fn, city: c.id, x, y: 0, z, rot });
    });
  }
  // ------ ханове: една съществуваща къща на град става куха, с отворена врата (местно +z) и мебели; нищо друго не се мести
  const wantInn = { bulgar: ['longhouse'], slav: ['longhouse', 'loghouse'], roman: ['domus', 'insula'], port: ['domus', 'insula', 'warehouse'] };
  for (const c of POI_LIST) if (c.kind === 'city') {
    const homes = TOWN_LAYOUT.filter((p) => p.poi === c.id && wantInn[c.style].includes(p.t)), solid = COLLIDERS.filter((q) => (q.x - c.x) ** 2 + (q.z - c.z) ** 2 < (c.radius + 12) ** 2);
    const hit = (x, z, r, not) => solid.some((q) => { if (q === not) return false; if (q.r !== undefined) return (x - q.x) ** 2 + (z - q.z) ** 2 < (q.r + r) ** 2; const co = Math.cos(q.rot), si = Math.sin(q.rot), dx = x - q.x, dz = z - q.z; return Math.abs(dx * co - dz * si) < q.w / 2 + r && Math.abs(dx * si + dz * co) < q.d / 2 + r; });
    // вълна от площада по свободните места: до коя врата се стига най-бързо
    const S = 1, n = Math.ceil(c.radius / S), D = new Map(), key = (i, j) => (i + 200) * 1000 + j + 200, line = [[0, 0]]; D.set(key(0, 0), 0);
    for (let h = 0; h < line.length; h++) { const [i, j] = line[h], v = D.get(key(i, j)); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + a, J = j + b, k = key(I, J); if (D.has(k) || I * I + J * J > n * n) continue; const ok = !hit(c.x + I * S, c.z + J * S, 0.6); D.set(k, ok ? v + 1 : 1e9); if (ok) line.push([I, J]); } }
    let best = null, bv = 1e9;
    for (const p of homes) for (let q = 0; q < 4; q++) {
      const side = q & 1, w = side ? p.d : p.w, d = side ? p.w : p.d, rot = p.rot + q * PI / 2; if (w < 7.4 || d < 8 || (side && p.t === 'longhouse')) continue;
      const own = solid.find((o) => o.x === p.x && o.z === p.z), at = (x, z) => [p.x + x * Math.cos(rot) + z * Math.sin(rot), p.z - x * Math.sin(rot) + z * Math.cos(rot)];
      let free = true; for (let e = 0.6; e < 3.4 && free; e += 0.7) for (const x of [-1, 0, 1]) if (hit(...at(x, d / 2 + e), 0.5, own)) { free = false; break; } if (!free) continue;
      const [fx, fz] = at(0, d / 2 + 2), walk = D.get(key(Math.round(fx - c.x), Math.round(fz - c.z))) ?? 1e9, v = walk + wantInn[c.style].indexOf(p.t) * 14; if (v < bv) { bv = v; best = { p, w, d, rot, own }; }
    }
    if (!best) continue; const { p, w, d, rot, own } = best, co = Math.cos(rot), si = Math.sin(rot), at = (x, z) => ({ x: p.x + x * co + z * si, z: p.z - x * si + z * co });
    COLLIDERS.splice(COLLIDERS.indexOf(own), 1); Object.assign(p, { t: 'inn', style: c.style, w, d, rot, h: Math.min(p.h, 6.5), wallH: 3.2 });
    const T = 0.35, gap = 1.9, sw = (w - gap) / 2, box = (x, z, bw, bd, h, o) => COLLIDERS.push({ ...at(x, z), w: bw, d: bd, rot, h, ...o });
    for (const s of [1, -1]) { box(s * (w - T) / 2, 0, T, d, p.h); box(s * (gap + sw) / 2, (d - T) / 2, sw, T, p.h); } box(0, -(d - T) / 2, w, T, p.h);
    // мебели: k е видът, координатите са местни, рисува ги render/world-inn.js
    p.furn = [{ k: 'counter', x: 0, z: -d / 2 + 2.5, w: 2.8, d: 0.7, h: 1.1 }, { k: 'hearth', x: -w / 2 + 0.8, z: 0.3, w: 0.9, d: 1.9, h: 2.6 }, { k: 'bed', x: w / 2 - 0.95, z: -d / 2 + 1.45, w: 1.1, d: 2.1, h: 0.7 }, { k: 'barrels', x: -w / 2 + 0.95, z: -d / 2 + 0.95, w: 1.1, d: 1.1, h: 1.3 }, { k: 'table', x: w / 2 - 1.25, z: d / 2 - 2.2, w: 1.1, d: 1.7, h: 0.85 }];
    if (d > 9.5) p.furn.push({ k: 'table', x: -w / 2 + 1.25, z: d / 2 - 1.9, w: 1.1, d: 1.7, h: 0.85 }); if (d > 12) p.furn.push({ k: 'bed', x: w / 2 - 0.95, z: -d / 2 + 4.3, w: 1.1, d: 2.1, h: 0.7 });
    for (const f of p.furn) box(f.x, f.z, f.w, f.d, f.h, { low: 1 });
    INNS.push({ city: c.id, x: p.x, z: p.z, y: 0, rot, w, d, h: p.h, wallH: p.wallH, keeper: { ...at(0, -d / 2 + 1.35), yaw: rot }, spot: { ...at(0, Math.min(0.9, d / 2 - 3.4)), yaw: rot + PI }, door: at(0, d / 2 + 1.6) });
  }
  // ------ олтари, лагери, могили, забележителности
  const ring = (p, t, n, r, w, d, h, o = {}, a0 = 0) => { for (let i = 0; i < n; i++) { const a = a0 + i / n * 2 * PI, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (roadDist(x, z) < w / 2 + 0.3 && !o.force) continue; add(p, t, x, z, a + PI, w, d, h * (0.8 + 0.4 * hash2(i, n, Math.round(r))), { v: hash2(i, Math.round(p.x), 3), ...o }); } };
  const off = (p, t, dx, dz, rot, w, d, h, o = {}) => add(p, t, p.x + dx, p.z + dz, rot, w, d, h, { v: hash2(Math.round(dx * 7), Math.round(dz * 7), 9), ...o });
  const RND = { round: 1 };
  for (const p of POI_LIST) {
    if (p.kind === 'altar') off(p, 'altar', 0, -5, 0, 3, 2, 1.5, { boss: p.boss });
    switch (p.id) {
      case 'ongal_val': { // палисада през целия провлак между двете езера; портата е на пътя
        const g = VAL.g, gate = (x) => add(p, 'gate_palisade', x, p.z, 0, 8.8, 2.1, 7.6, { boxes: [[-4.2, 0, 2.6, 3], [4.2, 0, 2.6, 3]], v: 0.4 });
        for (const s of [-1, 1]) for (let k = 0, x = g + s * 9.2; k < 30; k++, x += s * 9) {
          if (isSea(x + s * 4, p.z) && isSea(x - s * 4, p.z)) break;
          if (Math.abs(x - VAL.x) < 1) { gate(x); continue; } // малката порта: валът също има два изхода
          add(p, 'palisade', x, p.z, 0, 9.3, 0.9, 4.4, { v: hash2(k, s + 2, 5) }); add(p, 'stakes', x, p.z + 6.5, 0, 7, 1, 1.8);
          if (k % 4 === 1) add(p, 'watchtower', x, p.z - 3.6, 0, 3.6, 3.6, 9, { v: hash2(k, s + 2, 6) });
        }
        gate(g);
        off(p, 'woodpile', g - p.x - 11, -9, 0.2, 3, 1.6, 1.5); off(p, 'cart', g - p.x + 11, -10, 0.7, 2.2, 3.6, 1.6); off(p, 'campfire', g - p.x - 9, -15, 0, 2, 2, 1.2, RND);
        for (const s of [-1, 1]) off(p, 'horsetail', g - p.x + s * 6.5, -3, 0, 0.5, 0.5, 7, RND); break;
      }
      case 'ongal_pasishte': ring(p, 'yurt', 4, 17, 7, 7, 4.2, RND, 0.4); off(p, 'campfire', 0, 0, 0, 2, 2, 1.2, RND); off(p, 'horsetail', 5, -5, 0, 0.5, 0.5, 7, RND); off(p, 'haystack', -9, 3, 0, 3, 3, 2.6, RND); off(p, 'haystack', -10, -4, 0, 3, 3, 2.6, RND); ring(p, 'stakes', 9, 25, 6, 1, 1.8, {}, 0.1); break;
      case 'ongal_mogila': off(p, 'barrow', 0, -9, 0, 16, 16, 4.4, { round: 1, r: 6.7, plain: 1 }); // степен насип: само пръст и трева, без зид и знаци
        for (const [x, z, w] of [[-7.6, -2, 0.9], [7.2, -1.5, 0.8], [-1.6, -0.4, 0.7]]) off(p, 'boulder', x, z, x, w, w, w * 0.8, RND); off(p, 'horsetail', 4, 3, 0, 0.5, 0.5, 6, RND); break;
      case 'ongal_ribari': ring(p, 'zemlyanka', 4, 17, 6.5, 8.5, 4, {}, 0.8); off(p, 'campfire', 0, 0, 0, 2, 2, 1.2, RND); off(p, 'drying', -7, -6, 0.3, 3.4, 0.8, 2.2); off(p, 'drying', 7, -7, -0.4, 3.4, 0.8, 2.2); off(p, 'boat', 21, -4, 0.3, 2, 5, 1); off(p, 'boat', 20, 6, -0.5, 2, 5, 1); off(p, 'barrels', -8, 4, 0, 2, 2, 1.4, RND); break;
      case 'ongal_trastika': for (const [x, z] of [[-8, 5], [7, -6]]) off(p, 'campfire', x, z, 0, 2.4, 2.4, 1.2, RND); off(p, 'campfire', 0, 0, 0, 2, 2, 1.2, RND); off(p, 'cart', 10, 8, 0.6, 2.2, 3.6, 1.6); off(p, 'barrels', -9, -7, 0, 2, 2, 1.4, RND); break;
      case 'ongal_zasada': ring(p, 'tent', 3, 12, 4.5, 4.5, 3, {}, 0.5); off(p, 'campfire', 0, 0, 0, 2, 2, 1.2, RND); off(p, 'woodpile', 6, 5, 0.7, 3, 1.6, 1.5); break;
      case 'ongal_brod': for (const [i, x, z] of [[0, -9, 9], [1, -3, 12], [2, 5, 12]]) off(p, 'boat', x, z, 0.3 + i * 0.4, 2, 5, 1); off(p, 'woodpile', 9, -5, 0.2, 3, 1.6, 1.5); off(p, 'crates', -8, -6, 0.4, 2.4, 2, 1.8); off(p, 'campfire', 0, 0, 0, 2, 2, 1.2, RND); break;
      case 'ongal_oboz': for (const [x, z, r] of [[-9, -5, 0.4], [8, -8, 1.3], [-4, 10, 2.2], [13, 6, 0.1], [-15, 6, 1.7]]) off(p, 'cart', x, z, r, 2.2, 3.6, 1.6); ring(p, 'tent_red', 3, 17, 5, 5, 3.4, {}, 0.6); off(p, 'crates', 4, 3, 0.5, 2.4, 2, 1.8); off(p, 'barrels', -6, 1, 0, 2, 2, 1.4, RND); off(p, 'campfire', 1, -3, 0, 2, 2, 1.2, RND); break;
      case 'ongal_koli': // храната на ромейската войска: коли в кръг, до всяка чували (NODE_TYPES.supply)
        for (let i = 0; i < 5; i++) { const a = i * PI * 2 / 5 + 0.35; off(p, 'cart', Math.sin(a) * 9, Math.cos(a) * 9, a + PI / 2, 2.2, 3.6, 1.6); }
        off(p, 'tent_red', -3, -15, 0, 5, 5, 3.4); off(p, 'campfire', 0, 0, 0, 2, 2, 1.2, RND); off(p, 'crates', 2.6, 2.4, 0.5, 2.4, 2, 1.8); off(p, 'barrels', -3, 1.6, 0, 2, 2, 1.4, RND); break;
      case 'ongal_podkova': { // лагерът на хана: юрти и стада в долината; валът затваря северния отвор, на изток засека от повалени дървета
        ring(p, 'yurt', 4, 13.5, 6.4, 6.4, 4, RND, 0.35); off(p, 'campfire', 0, 0, 0, 2, 2, 1.2, RND); off(p, 'haystack', 16, 13, 0, 3, 3, 2.6, RND); off(p, 'woodpile', -8, 1, 0.4, 3, 1.6, 1.5);
        add(p, 'horsetail', PODKOVA.x - 20, PODKOVA.z - 20, 0, 0.5, 0.5, 9, { ...RND, v: 0.3 }); // знамето на хана на хълма
        break;
      }
      case 'ongal_porta': { // дървената стена през северния отвор: порта, наблюдателници, колове отпред и засека на изток
        const X = PODKOVA.x, Z = PODKOVA.z - 82, gx = X - 14;
        for (const s of [-1, 1]) for (let k = 0, x = gx + s * 9.2; s < 0 ? x > X - 112 : x < X + 62; k++, x += s * 9) { add(p, 'palisade', x, Z, 0, 9.3, 0.9, 4.2, { v: hash2(k, s + 2, 15) }); if (k > 1) add(p, 'stakes', x, Z - 6.5, PI, 7, 1, 1.8); if (k % 5 === 1) add(p, 'watchtower', x, Z + 3.8, PI, 3.6, 3.6, 9, { v: hash2(k, s + 2, 16) }); }
        add(p, 'gate_palisade', gx, Z, 0, 8.8, 2.1, 7.6, { boxes: [[-4.2, 0, 2.6, 3], [4.2, 0, 2.6, 3]], v: 0.4 });
        for (const [i, x, z] of [[0, 71, -78], [1, 77, -70], [2, 70, -66], [3, 79, -61]]) { add(p, 'woodpile', X + x, PODKOVA.z + z, 0.7 + i * 0.9, 3, 1.6, 1.5); add(p, 'stakes', X + x + 4, PODKOVA.z + z - 3, PI - 0.5, 5, 1, 1.8); }
        break;
      }
      case 'ongal_dol': // тук бягащите са хвърлили всичко тежко
        for (const [x, z, r] of [[-7, -4, 0.8], [8, 5, 2.4]]) off(p, 'cart', x, z, r, 2.2, 3.6, 1.6); off(p, 'crates', 3, -8, 0.5, 2.4, 1.6, 1.6); off(p, 'barrels', -10, 6, 0, 2, 1.6, 1.3); off(p, 'campfire', 0, 1, 0, 2, 2, 1.2, RND); off(p, 'tent_red', -3, 12, 2.6, 5, 5, 3.4); break;
      case 'ongal_gledka': off(p, 'campfire', 3, 5, 0, 2, 2, 1.2, RND); off(p, 'horsetail', -4, -4, 0, 0.5, 0.5, 6, RND); break;
      // Верегава
      case 'ver_ogan': off(p, 'campfire', 0, 0, 0, 2.6, 2.6, 1.2, RND); off(p, 'woodpile', 5, 3, 0.6, 3, 1.6, 1.5); off(p, 'woodpile', -5, 4, -0.4, 3, 1.6, 1.5); off(p, 'watchtower', -3, -7, 0.4, 3.6, 3.6, 9); break;
      case 'ver_koliba': off(p, 'zemlyanka', 0, -4, 0, 6.5, 8.5, 4, { v: 0.3 }); off(p, 'woodpile', 6, -2, 1.5, 3, 1.6, 1.5); off(p, 'st_workbench', -5, 3, 0.7, 2.3, 1.1, 1); off(p, 'campfire', 2, 6, 0, 2, 2, 1.2, RND); break;
      case 'ver_skala': off(p, 'horsetail', 0, -4, 0, 0.5, 0.5, 6, RND); break;
      case 'ver_saban': ring(p, 'yurt', 5, 18, 7, 7, 4.2, RND, 0.9); off(p, 'campfire', 0, 0, 0, 2, 2, 1.2, RND); off(p, 'horsetail', 5, -4, 0, 0.5, 0.5, 7, RND); off(p, 'horsetail', -5, -4, 0, 0.5, 0.5, 7, RND); off(p, 'stable', 0, 10, Math.PI, 13, 7, 5); off(p, 'cart', -9, 6, 0.6, 2.2, 3.6, 1.6); off(p, 'haystack', 10, 7, 0, 3, 3, 2.6, RND); break;
      case 'ver_pateka': ring(p, 'tent', 3, 14, 4.5, 4.5, 3, {}, 0.4); off(p, 'campfire', 0, 0, 0, 2, 2, 1.2, RND); off(p, 'bones', 5, -6, 0, 2, 2, 0.4, { ...RND, solid: 0 }); off(p, 'crates', -5, 4, 0.5, 2.4, 2, 1.8); break;
      case 'ver_salove': ring(p, 'tent', 3, 15, 4.5, 4.5, 3, {}, 0.2); off(p, 'campfire', 0, 0, 0, 2, 2, 1.2, RND); off(p, 'crates', 5, 3, 0.5, 2.4, 2, 1.8); off(p, 'barrels', -5, 2, 0, 2, 2, 1.4, RND); ring(p, 'stakes', 5, 20, 6, 1, 1.8, {}, 0.7); off(p, 'boat', -18, 38.5, 1.4, 2, 5, 1); off(p, 'boat', -4, 37.5, 1.7, 2, 5, 1); break;
      case 'ver_vir': off(p, 'idol', 0, -4, 0, 1.2, 1.2, 4, RND); break;
      case 'ver_garlo': for (const x of [-14, -7, 7, 14]) off(p, 'stakes', x, 9, 0, 6, 1, 1.8); off(p, 'campfire', 6, -8, 0, 2, 2, 1.2, RND); off(p, 'cart', -8, -8, 0.7, 2.2, 3.6, 1.6); for (const s of [-1, 1]) off(p, 'horsetail', s * 5, 2, 0, 0.5, 0.5, 7, RND); break;
      case 'ver_kolnik': off(p, 'cart', 5, 3, 0.9, 2.2, 3.6, 1.6); off(p, 'cart', -6, 2, -0.3, 2.2, 3.6, 1.6); off(p, 'campfire', 0, -5, 0, 2, 2, 1.2, RND); break;
      case 'ongal_vishka': off(p, 'watchtower', 4, 6, 0, 3.6, 3.6, 9); off(p, 'campfire', -4, 2, 0, 2, 2, 1.2, RND); off(p, 'boat', 9, -7, 0.8, 2, 5, 1); ring(p, 'stakes', 5, 14, 6, 1, 1.8, {}, 0.6); break;
      case 'romei_stan': {
        ring(p, 'tent_red', 7, 13, 5, 5, 3.4, {}, 0.2); ring(p, 'tent_red', 9, 24, 5, 5, 3.4, {}, 0.5); off(p, 'eagle_standard', 0, -3, 0, 0.6, 0.6, 6, RND); off(p, 'campfire', 4, 4, 0, 2, 2, 1.2, RND); off(p, 'crates', -5, 5, 0.4, 2.4, 2, 1.8); ring(p, 'stakes', 18, 36, 7, 1, 1.8, {}, 0.1);
        const D = RIVER_PATHS.find((r) => r.id === 'danube'), at = D.p.reduce((b, q, i) => (Math.hypot(q[0] - p.x, q[1] - p.z) < Math.hypot(D.p[b][0] - p.x, D.p[b][1] - p.z) ? i : b), 0); // флотът стои на котва по течението
        for (const [k, side] of [[-9, 5], [-5, -5], [-1, 6], [3, -4], [7, 5], [11, -5], [15, 4]]) { const a = D.p[at + k], b = D.p[at + k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; add(p, 'ship', a[0] - uz * side, a[1] + ux * side, Math.atan2(ux, uz) + (k % 4 ? 0 : PI), 5, 17, 9, { v: hash2(k + 20, 1, 1), boxes: [[0, 0, 4.4, 15]] }); }
        break;
      }
      case 'noviodunum': ring(p, 'ruin_wall', 9, 23, 9, 1.4, 4.6, {}, 0.2); ring(p, 'column', 6, 11, 1, 1, 5, RND, 0.4); off(p, 'arch', 0, -16, 0, 12, 3, 9, { boxes: [[-4.3, 0, 3.4, 3], [4.3, 0, 3.4, 3]] }); break;
      case 'altar_madara': off(p, 'madara_cliff', -21, 0, PI / 2, 56, 12, 26, { boxes: [[0, -3, 61, 10], [1, 5.2, 54, 6.8]] }); ring(p, 'menhir', 9, 12, 1.4, 1, 3, RND, 0.35); off(p, 'horsetail', -11, -6, 0, 0.5, 0.5, 7, RND); off(p, 'horsetail', -11, 6, 0, 0.5, 0.5, 7, RND); off(p, 'campfire', 0, 3, 0, 2, 2, 1.2, RND); break;
      case 'altar_kaliakra': ring(p, 'ruin_wall', 7, 15, 6, 1.2, 4, {}, 0.3); ring(p, 'column', 6, 9.5, 1, 1, 4.5, RND, 0.2); off(p, 'bones', 7, 4, 0.6, 5, 3, 1.6, { solid: 0 }); break;
      case 'altar_botev': ring(p, 'menhir', 8, 11.5, 1.5, 1.1, 5, RND, 0.2); off(p, 'cairn', 9, 8, 0, 3, 3, 3, RND); off(p, 'horsetail', -7, 5, 0, 0.5, 0.5, 7, RND); break;
      case 'altar_trajan': off(p, 'arch', 0, -14, 0, 14, 4, 13, { boxes: [[-5, 0, 4, 4], [5, 0, 4, 4]] }); ring(p, 'column', 8, 12.5, 1, 1, 5.4, RND, 0.4); ring(p, 'ruin_wall', 5, 17, 7, 1.2, 3.4, {}, 0.9); off(p, 'tent_red', 10, 6, -2, 5, 5, 3.4); break;
      case 'altar_dyavolsko': off(p, 'cave', 0, 19, PI, 30, 14, 17); ring(p, 'spike', 10, 13, 1.8, 1.8, 5, RND, 0.3); off(p, 'bones', 6, 3, 1, 4, 3, 1.4, { solid: 0 }); break;
      case 'altar_musala': off(p, 'nest', 0, -11, 0, 9, 9, 3, RND); ring(p, 'spike', 11, 16.5, 2.4, 2.4, 8, RND, 0.28); off(p, 'bones', 8, 3, 2, 5, 3, 1.6, { solid: 0 }); off(p, 'bones', -8, 4, 0.5, 4, 3, 1.4, { solid: 0 }); break;
      case 'barrow_sveshtari': case 'barrow_kazanlak': { // могилите се завъртат около центъра, докато пътят остане свободен
        const M = [[0, -14, 20], [-19, 3, 12], [18, 5, 13]]; let ba = 0, bs = -1e9; const turn = ([dx, dz], a) => [dx * Math.cos(a) + dz * Math.sin(a), dz * Math.cos(a) - dx * Math.sin(a)];
        for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * PI; let m = 1e9; for (const q of M) { const [x, z] = turn(q, a); m = Math.min(m, roadDist(p.x + x, p.z + z) - q[2] * 0.5); } if (m > bs + 0.05) { bs = m; ba = a; } }
        for (const q of M) { const [dx, dz] = turn(q, ba), w = q[2]; const rot = Math.atan2(-dx, -dz); off(p, 'barrow', dx, dz, rot, w, w, w * 0.36, { round: 1, r: w * 0.42 }); } } ring(p, 'menhir', 7, 8, 1.1, 0.9, 2.4, RND, 0.2); off(p, 'horsetail', 4, -2, 0, 0.5, 0.5, 6, RND); break;
      case 'camp_avar': ring(p, 'yurt', 6, 15, 7, 7, 4.2, RND, 0.3); off(p, 'campfire', 0, 0, 0, 2, 2, 1.2, RND); ring(p, 'horsetail', 4, 7, 0.5, 0.5, 6, RND, 0.7); ring(p, 'stakes', 12, 25, 6, 1, 1.8, {}, 0.1); break;
      case 'camp_romei_south': ring(p, 'tent_red', 8, 14, 5, 5, 3.4, {}, 0.2); ring(p, 'tent_red', 6, 21, 5, 5, 3.4, {}, 0.7); off(p, 'eagle_standard', 0, -4, 0, 0.6, 0.6, 6, RND); off(p, 'campfire', 3, 3, 0, 2, 2, 1.2, RND); ring(p, 'stakes', 16, 27, 7, 1, 1.8, {}, 0.1); break;
      case 'camp_razboinici': ring(p, 'tent', 5, 11, 4.5, 4.5, 3, {}, 0.5); off(p, 'campfire', 0, 0, 0, 2, 2, 1.2, RND); off(p, 'crates', 5, -4, 0.5, 2.4, 2, 1.8); off(p, 'cart', -6, 3, 1, 2.2, 3.6, 1.6); ring(p, 'stakes', 10, 20, 6, 1, 1.8, {}, 0.25); break;
      case 'camp_pirati': ring(p, 'tent', 5, 11, 4.5, 4.5, 3, {}, 0.2); off(p, 'wreck', 0, -17, 1.4, 6, 17, 7, { boxes: [[0, 0, 5, 15]] }); off(p, 'campfire', 0, 0, 0, 2, 2, 1.2, RND); off(p, 'crates', 6, 3, 0.2, 2.4, 2, 1.8); off(p, 'barrels', -5, -5, 0, 2, 2, 1.4, RND); break;
      case 'camp_nestinari': off(p, 'embers', 0, 0, 0, 9, 9, 0.2, { solid: 0 }); off(p, 'chapel', 0, -16, 0, 6, 7, 5); ring(p, 'zemlyanka', 4, 17, 6.5, 8.5, 4, {}, 0.9); ring(p, 'horsetail', 6, 8, 0.5, 0.5, 5, RND, 0.3); break;
      case 'perperikon': ring(p, 'ruin_wall', 10, 23, 9, 1.6, 5, {}, 0.1); off(p, 'throne', 0, -12, 0, 6, 4, 6); ring(p, 'column', 10, 10, 1, 1, 5, RND, 0.3); ring(p, 'crag', 5, 29, 7, 6, 7, { round: 1, r: 3 }, 0.6); break;
      case 'belogradchik': for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 9 + Math.sqrt(i) * 7.2; const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, w = 4 + hash2(i, 5) * 4; if (roadDist(x, z) < w / 2 + 1) continue; add(p, 'redrock', x, z, a, w, w, 8 + hash2(i, 6) * 16, { round: 1, r: w * 0.46, v: hash2(i, 7) }); } break;
      case 'pobiti_kamani': for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 5 + Math.sqrt(i) * 3.6, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, w = 1.2 + hash2(i, 5) * 1.3; if (roadDist(x, z) < w / 2 + 0.6) continue; add(p, 'stonepillar', x, z, a, w, w, 2 + hash2(i, 6) * 5, { round: 1, v: hash2(i, 7) }); } break;
      case 'beglik_tash': off(p, 'dolmen', 0, -9, 0, 7, 5, 4); ring(p, 'menhir', 12, 13, 1.7, 1.3, 3.2, RND, 0.2); off(p, 'boulder', 8, -2, 0.3, 4, 3.4, 2.4, RND); off(p, 'boulder', -8, 3, 1.3, 5, 4, 3, RND); off(p, 'bed_stone', 5, 5, 0.4, 3.6, 2.6, 0.9); break;
      case 'vihren': case 'vitosha': off(p, 'cairn', 0, -5, 0, 4, 4, 4, RND); ring(p, 'spike', 7, 17, 2.4, 2.4, 4, RND, 0.4); off(p, 'horsetail', 3, -4, 0, 0.5, 0.5, 6, RND); break;
      case 'rila_lakes': ring(p, 'menhir', 6, 5, 0.7, 0.6, 1.7, RND, 0.2); off(p, 'samodiva_tree', 0, -4, 0, 1.6, 1.6, 8, RND); break;
      case 'srebarna': off(p, 'fisher', -14, -14, 0.8, 6, 7.5, 4.5); off(p, 'drying', -7, -16, 0.2, 3.4, 0.8, 2.2); off(p, 'boat', 4, 17, 0.4, 2, 5, 1); break;
    }
  }
}
function applyMoles(y, x, z) {
  for (let i = 0; i < MOLES.length; i++) {
    const m = MOLES[i], dx = x - m.x0, dz = z - m.z0, a = dx * m.ux + dz * m.uz; if (a < -8 || a > m.len + 5) continue;
    const c = Math.abs(dx * m.uz - dz * m.ux), end = a > m.len - 6 ? 1.6 : 0, e = Math.max(c - m.hw - end, a - m.len - 3); if (e > 4) continue;
    const t = smooth(-7, 1, a); y = e <= 0 ? Math.max(y, lerp(y, m.y, t)) : Math.max(y, lerp(m.y, y, e / 4) * t + y * (1 - t));
  }
  return y;
}
for (const p of POI_LIST) p.y = heightAt(p.x, p.z);
for (const s of STATIONS) s.y = heightAt(s.x, s.z);
for (const s of INNS) s.y = heightAt(s.x, s.z);
/** Ханът, в който е точката (между стените), или null. */
/** Таванът над (x,z): странноприемница или подземие; Infinity под открито небе. */
export function ceilingAt(x, z) { if (x > DUNGEON_X) { const q = dungeonAt(x, z), o = q && roomAt(q.d, q.x, q.z); return o ? o.h : 4; } const n = innAt(x, z); if (n) return n.y + n.wallH; const c = caveUnder(x, z); return c && c.roof < 1e3 ? c.roof : Infinity; }
export function innAt(x, z, r = 0) { for (const n of INNS) { const dx = x - n.x, dz = z - n.z; if (dx * dx + dz * dz > 150) continue; const c = Math.cos(n.rot), s = Math.sin(n.rot); if (Math.abs(dx * c - dz * s) < n.w / 2 - r && Math.abs(dx * s + dz * c) < n.d / 2 - r) return n; } return null; }

// ------------------------------------------------------------------ Ресурси
const T = (name, tool, tier, hp, radius, respawn, drops, xp, prof, profLevel = 0) => ({ name, tool, tier, hp, radius, respawn, drops: drops.map(([item, min, max, chance = 1]) => ({ item, min, max, chance })), xp, prof, profLevel });
export const NODE_TYPES = {
  tree_oak: T('Дъб', 'axe', 0, 60, 0.55, 600, [['wood', 3, 5], ['finewood', 1, 1, 0.15]], 8, 'woodcutting'),
  tree_beech: T('Бук', 'axe', 1, 90, 0.5, 700, [['wood', 3, 6], ['finewood', 1, 3]], 14, 'woodcutting', 15),
  tree_pine: T('Бор', 'axe', 0, 60, 0.45, 600, [['wood', 3, 5], ['resin', 1, 2, 0.7]], 9, 'woodcutting'),
  tree_spruce: T('Смърч', 'axe', 1, 90, 0.5, 700, [['wood', 4, 6], ['resin', 1, 3, 0.8]], 14, 'woodcutting', 20),
  tree_birch: T('Бреза', 'axe', 0, 40, 0.35, 500, [['wood', 2, 3], ['finewood', 1, 2, 0.6]], 8, 'woodcutting'),
  tree_dead: T('Изсъхнало дърво', 'axe', 0, 30, 0.35, 500, [['wood', 2, 3], ['resin', 1, 1, 0.3]], 5, 'woodcutting'),
  rock: T('Скала', 'pickaxe', 0, 60, 1.0, 600, [['stone', 3, 6], ['flint', 1, 1, 0.25]], 8, 'mining'),
  flint: T('Кремък', null, 0, 1, 0, 300, [['flint', 1, 2]], 2, null),
  branch: T('Паднал клон', null, 0, 1, 0, 240, [['wood', 1, 2]], 1, null),
  copper_vein: T('Медна жила', 'pickaxe', 0, 80, 0.9, 900, [['copper_ore', 2, 4], ['stone', 1, 2, 0.6]], 14, 'mining', 5),
  iron_vein: T('Желязна жила', 'pickaxe', 1, 120, 0.9, 1100, [['iron_ore', 2, 4], ['stone', 1, 2, 0.6]], 22, 'mining', 25),
  silver_vein: T('Сребърна жила', 'pickaxe', 2, 150, 0.9, 1400, [['silver_ore', 1, 3], ['stone', 1, 2, 0.6]], 32, 'mining', 50),
  obsidian_vein: T('Змейово стъкло', 'pickaxe', 3, 190, 0.9, 1800, [['dragonglass', 1, 3]], 45, 'mining', 70),
  bush_berry: T('Малинов храст', null, 0, 1, 0, 420, [['raspberry', 2, 4]], 4, 'herbalism'),
  mushroom: T('Манатарка', null, 0, 1, 0, 420, [['mushroom', 1, 2]], 4, 'herbalism'),
  herb_sage: T('Чубрица', null, 0, 1, 0, 420, [['sage', 1, 2]], 6, 'herbalism'),
  herb_edelweiss: T('Еделвайс', null, 0, 1, 0, 900, [['edelweiss', 1, 2]], 20, 'herbalism', 45),
  herb_rose: T('Дива роза', null, 0, 1, 0, 600, [['rose', 1, 2]], 12, 'herbalism', 20),
  reed: T('Тръстика', null, 0, 1, 0, 420, [['reed', 1, 3]], 4, 'herbalism'),
  salt: T('Морска сол', null, 0, 1, 0, 600, [['salt', 1, 3]], 6, 'mining'),
  supply: T('Чували с жито', null, 0, 1, 0, 75, [['grain', 1, 2]], 2, null),
  torbichka: T('Торбичка под прешлена', null, 0, 1, 0, 2400, [['copper_ingot', 1, 2], ['honey', 1, 2], ['navi_dust', 1, 1, 0.5], ['bag_8', 1, 1, 0.3]], 20, null),
  kovcheg: T('Стар ковчег', null, 0, 1, 0, 2400, [['copper_ingot', 2, 4], ['potion_heal_1', 2, 3], ['navi_dust', 1, 2, 0.5], ['bag_8', 1, 1, 0.5], ['bag_10', 1, 1, 0.12]], 20, null),
  fish_spot: T('Рибен пасаж', null, 0, 1, 0, 300, [['fish', 1, 2]], 10, 'fishing'),
};
export const RESOURCE_NODES = [];
const COAST0 = (27.18 - GEO.lon0) * GEO.kx, COASTW = -X0 - 50 - COAST0; // ивицата с морския бряг
const NC = 32, NW = Math.ceil(GEO.width / NC), NODE_GRID = Array.from({ length: NW * Math.ceil(GEO.depth / NC) }, () => null);
const nodeCell = (x, z) => clamp(Math.floor((z - Z0) / NC), 0, Math.ceil(GEO.depth / NC) - 1) * NW + clamp(Math.floor((x - X0) / NC), 0, NW - 1);
const demSlope = (x, z) => { const f = dem(x, z) > 24 ? natural : dem, dx = (f(x + 2.5, z) - f(x - 2.5, z)) / 5, dz = (f(x, z + 2.5) - f(x, z - 2.5)) / 5; return 1 - 1 / Math.sqrt(1 + dx * dx + dz * dz); };
/** Гъстота на гората 0..1: ползват я дърветата, шубракът и цветът на терена. */
const FOREST_BASE = [0.04, -0.12, -0.24, 0.17, -0.27, 0.22, 0.2, 0.13, -9, -0.2];
export function forestAt(x, z) {
  const r = REG[gi(x, z)]; if (r === 8) return 0;
  const n = fbm(x / 130 + 3, z / 130 - 7, 3) + noise2(x / 34, z / 34) * 0.22, y = dem(x, z);
  let v = smooth(-0.02, 0.3, n + FOREST_BASE[r] + (r === 3 || r === 6 || r === 7 ? 0.27 * smooth(26, 62, y) : r === 4 || r === 5 ? 0.42 * smooth(19, 36, y) : 0.14 * smooth(24, 44, y))); // по планинските склонове гората е почти сплошна
  v *= 1 - smooth(128, 152, y + n * 14);
  v *= smooth(4, 16, D_SEA[gi(x, z)]); const q = podkovaAt(x, z); return q ? lerp(v, q.wood, q.on) : v;
}
{
  const R = rng(WORLD_SEED * 31 + 5);
  const free = (x, z, m = 0) => {
    if (caveAt(x, z) || Math.abs(hillAt(0, x + 1, z) - hillAt(0, x - 1, z)) + Math.abs(hillAt(0, x, z + 1) - hillAt(0, x, z - 1)) > 1.3) return false; // пещерата и отвесното на Каменната глава
    if (BND[gi(x, z)] < 3 || boundaryDist(x, z) < 1) return false;
    const L = padsAt(x, z); if (L) for (const p of L) { if (p.bare) continue; const q = p.kind === 'city' ? p.radius + 7 + m : p.radius * 0.95 + 2; if ((x - p.x) ** 2 + (z - p.z) ** 2 < q * q) return false; }
    const k = lakesNear(x, z); if (k) for (const l of k) if (lakeAt(l, x, z) < 1.12) return false;
    return !(RV.at(x, z) && RV.e < 1.2 + m) && !(RD.at(x, z) && RD.e < 1 + m) && SEA[gi(x, z)] === 0;
  };
  const add = (type, x, z, scale, y) => {
    y ??= heightOnce(x, z); const id = RESOURCE_NODES.length, n = { id, type, x, y, z, rot: R() * 6.283, scale };
    RESOURCE_NODES.push(n); (NODE_GRID[nodeCell(x, z)] ??= []).push(n);
  };
  const crowded = (x, z, r) => { for (const n of nodesNear(x, z, r)) return true; return false; };
  // вид дърво според областта и височината
  const TREES = [
    [['tree_oak', 5], ['tree_beech', 2], ['tree_birch', 2.5]], [['tree_oak', 4], ['tree_pine', 3], ['tree_birch', 1]], [['tree_oak', 4], ['tree_birch', 4], ['tree_dead', 0.5]],
    [['tree_beech', 7], ['tree_birch', 1], ['tree_spruce', 1]], [['tree_oak', 6], ['tree_birch', 1], ['tree_dead', 0.6]], [['tree_oak', 8], ['tree_beech', 2], ['tree_dead', 0.4]],
    [['tree_pine', 6], ['tree_spruce', 3], ['tree_beech', 1]], [['tree_spruce', 6], ['tree_pine', 3], ['tree_beech', 0.6]], [], [['tree_oak', 3], ['tree_birch', 5], ['tree_dead', 0.5]]];
  const pickTree = (r, x, z, y) => {
    const L = TREES[r]; if ((r === 3 || r === 6 || r === 7) && y > 88) return R() < 0.9 ? 'tree_spruce' : R() < 0.5 ? 'tree_pine' : 'tree_dead';
    if (r === 7 && y < 32) return R() < 0.5 ? 'tree_beech' : R() < 0.6 ? 'tree_oak' : 'tree_birch';
    let s = 0; const w = L.map(([, q], i) => { const v = q * (0.35 + 1.3 * smooth(-0.3, 0.3, noise2(x / 70 + i * 19, z / 70))); s += v; return v; });
    let v = R() * s; for (let i = 0; i < L.length; i++) if ((v -= w[i]) <= 0) return L[i][0]; return L[0][0];
  };
  const G = 8.6;
  for (let z = Z0 + 40; z < -Z0 - 40; z += G) for (let x = X0 + 40; x < -X0 - 40; x += G) {
    const u = R(), a = R(), b = R(), px = x + (a - 0.5) * G * 0.86, pz = z + (b - 0.5) * G * 0.86, k = gi(px, pz);
    if (BND[k] < 3 || SEA[k]) continue;
    const f = forestAt(px, pz); if (u > 0.012 + f * 0.338) continue;
    const y = dem(px, pz), s = demSlope(px, pz); if (s > 0.4 || y > 152 || !free(px, pz, 1.5)) continue;
    add(pickTree(REG[k], px, pz, y), px, pz, (0.78 + R() * 0.5) * (podkovaAt(px, pz) ? 0.5 : 1)); // в „Подковата“ гората е ниска: гледа се над нея
  }
  const NT = RESOURCE_NODES.length;
  /** Разпръсква до count възли; test връща вероятност 0..1. */
  const scatter = (type, count, test, sMin = 0.8, sMax = 1.25, gap = 5) => {
    let n = 0; for (let t = 0; t < count * 60 && n < count; t++) {
      const x = X0 + 40 + R() * (GEO.width - 80), z = Z0 + 40 + R() * (GEO.depth - 80), k = gi(x, z), q = R(), s = sMin + R() * (sMax - sMin);
      if (BND[k] < 4 || SEA[k] || !(q < test(REG[k], x, z, k)) || !free(x, z) || demSlope(x, z) > 0.33 || crowded(x, z, gap)) continue;
      add(type, x, z, s); n++;
    }
  };
  const by = (o) => (r) => o[r] || 0;               // 0 лудогорие 1 море 2 дунав 3 балкан 4 тракия 5 странджа 6 родопи 7 рила
  scatter('rock', 620, (r, x, z) => 0.25 + smooth(10, 50, dem(x, z)) * 0.7, 0.7, 1.7);
  scatter('flint', 330, by([1, 0.7, 0.6, 0.4, 0.5, 0.4, 0.3, 0.2]));
  scatter('branch', 560, (r, x, z) => 0.1 + forestAt(x, z) * (r === 0 ? 1 : 0.6), 0.8, 1.3, 3);
  scatter('copper_vein', 230, by([0.6, 0.5, 0.5, 0.25, 0.4, 0.9]), 0.9, 1.3, 8);
  scatter('iron_vein', 230, by([0, 0, 0.25, 1, 0.6, 0.4, 0.4, 0.2]), 0.9, 1.3, 8);
  scatter('silver_vein', 150, by([0, 0, 0, 0.08, 0, 0, 1, 0.6]), 0.9, 1.3, 8);
  scatter('obsidian_vein', 90, (r, x, z) => (r === 7 ? smooth(45, 130, dem(x, z)) : r === 6 ? 0.06 : 0), 0.9, 1.4, 8);
  scatter('bush_berry', 330, by([1, 0.6, 0.6, 0.8, 0.3, 0.6, 0.5, 0.5]));
  scatter('mushroom', 330, (r, x, z) => forestAt(x, z));
  scatter('herb_sage', 330, (r, x, z) => (1 - forestAt(x, z)) * ([0.9, 0.8, 1, 0.3, 0.8, 0.4, 0.3, 0.1][r] || 0));
  scatter('herb_edelweiss', 130, (r, x, z) => smooth(100, 145, dem(x, z)));
  scatter('herb_rose', 260, (r, x, z) => (r === 4 ? 0.12 + 0.88 * (1 - smooth(120, 330, Math.sqrt((x - POIS.barrow_kazanlak.x) ** 2 + (z - POIS.barrow_kazanlak.z) ** 2))) : 0), 0.8, 1.2, 3);
  scatter('salt', 150, (r, x, z, k) => (D_SEA[k] < 26 && r !== 8 ? 1 : 0), 0.8, 1.3, 4);
  // тръстика по бавните води и езерата
  for (let n = 0, t = 0; n < 300 && t < 9000; t++) {
    const lake = R() < 0.3; let x, z;
    if (lake) { const l = LAKES[[0, 0, 8, 9][(R() * 4) | 0]], ex = R() * 2 - 1, ez = R() * 2 - 1, q = Math.sqrt(ex * ex + ez * ez) || 1; x = l.x + ex / q * l.rx * 0.95; z = l.z + ez / q * l.rz * 0.95; if (lakeAt(l, x, z) > 1.05) continue; }
    else { const s = RV.segs[(R() * RV.segs.length) | 0], l = Math.sqrt(s.l2), side = R() < 0.5 ? 1 : -1; if (s.w0 > 26) continue; x = s.ax - s.dz / l * s.h0 * 0.95 * side; z = s.az + s.dx / l * s.h0 * 0.95 * side; }
    if (boundaryDist(x, z) < 1 || crowded(x, z, 3.5) || roadDist(x, z) < 2) continue; add('reed', x, z, 0.8 + R() * 0.5); n++;
  }
  // риба: море, реки, езера
  for (let n = 0, t = 0; n < 260 && t < 20000; t++) {
    let x, z; const q = R();
    if (q < 0.45) { x = COAST0 + R() * COASTW; z = Z0 + 60 + R() * (GEO.depth - 120); const k = gi(x, z); if (!SEA[k] || D_COAST[k] < 9 || D_COAST[k] > 80) continue; }
    else if (q < 0.9) { const s = RV.segs[(R() * RV.segs.length) | 0]; if (s.h0 < 3.4) continue; x = s.ax; z = s.az; if (s.dep > 3) { const p = s.r === RIVER_PATHS.indexOf(DANUBE) ? 7 : 0, l = Math.sqrt(s.l2); x -= s.dz / l * p; z += s.dx / l * p; } }
    else { const l = LAKES[(R() * LAKES.length) | 0]; x = l.x + (R() - 0.5) * l.rx; z = l.z + (R() - 0.5) * l.rz; }
    if (boundaryDist(x, z) < 1 || crowded(x, z, 14)) continue; const w = waterAt(x, z); if (w < -1e3 || w - heightOnce(x, z) < 0.35) continue;
    add('fish_spot', x, z, 0.8 + R() * 0.5, w); n++;
  }
  // първите минути около Плиска и Онгъла: достатъчно клони, кремък, камък, мед и плодове
  const FIRST = [['branch', 34, 80, 190], ['flint', 20, 80, 200], ['rock', 16, 90, 240], ['copper_vein', 9, 130, 280], ['bush_berry', 16, 80, 220], ['mushroom', 10, 90, 230], ['herb_sage', 12, 80, 220], ['tree_oak', 30, 84, 170], ['tree_birch', 24, 84, 180]];
  const V0 = POIS.ongal_val, O0 = POIS.ongal, near = (P0, list) => { for (const [type, cnt, r0, r1] of list)
    for (let n = 0, t = 0; n < cnt && t < 900; t++) { const a = R() * 2 - 1, b = R() * 2 - 1, q = Math.sqrt(a * a + b * b); if (q > 1 || q * r1 < r0) continue; const x = P0.x + a * r1, z = P0.z + b * r1; if (!free(x, z) || demSlope(x, z) > 0.3 || crowded(x, z, 3.5)) continue; add(type, x, z, 0.85 + R() * 0.4); n++; } };
  near(POIS.pliska, FIRST); near(O0, FIRST); near(V0, [['branch', 22, 12, 85]]);
  // Вировете се отварят чак сега; находките по дъното са последни, за да не местят старите id.
  DEEP = 1; TILES.fill(null);
  for (const [type, cnt] of [['flint', 34], ['salt', 40], ['reed', 46]]) for (let n = 0, t = 0; n < cnt && t < 9000; t++) {
    let x, z; const u = R(), a = R(), b = R();
    if (u < 0.5 || type === 'salt') { x = COAST0 + a * COASTW; z = Z0 + 60 + b * (GEO.depth - 120); const k = gi(x, z); if (!SEA[k] || D_COAST[k] < 24 || D_COAST[k] > 120) continue; }
    else if (u < 0.8) { const s = RV.segs[(a * RV.segs.length) | 0]; if (s.h0 < 3.4) continue; x = s.ax + (b - 0.5) * s.h0; z = s.az + (b - 0.5) * s.h0; if (RV.at(x, z) && s.dep > 3) { const l = Math.sqrt(s.l2), p = 6 * b; x -= s.dz / l * p; z += s.dx / l * p; } }
    else { const l = LAKES[(a * LAKES.length) | 0]; x = l.x + (b - 0.5) * l.rx; z = l.z + (R() - 0.5) * l.rz; }
    if (boundaryDist(x, z) < 4 || crowded(x, z, 6)) continue; const w = waterAt(x, z), d = w - heightOnce(x, z); if (!(w > -1e3 && d > 2.4 && d < 9)) continue;
    add(type, x, z, 0.9 + R() * 0.5); n++;
  }
  // Онгъл: каквото искат поръките, расте до хората, които го искат
  near(POIS.ongal_ribari, [['reed', 14, 24, 85], ['herb_sage', 9, 26, 90], ['mushroom', 5, 30, 90]]); near(POIS.ongal_mogila, [['branch', 9, 14, 60]]); near(POIS.ongal_pasishte, [['bush_berry', 6, 26, 80], ['herb_sage', 4, 28, 90]]); near(POIS.ongal_zasada, [['tree_oak', 16, 19, 46], ['tree_birch', 12, 19, 50]]); near(POIS.ongal_brod, [['reed', 12, 16, 70], ['branch', 6, 18, 70]]); near(POIS.ongal_podkova, [['branch', 12, 20, 75], ['herb_sage', 5, 24, 90]]);
  if (isOpen('veregava')) near(POIS.veregava, [...FIRST, ['reed', 14, 60, 240], ['mushroom', 8, 60, 160]]); if (isOpen('veregava')) { near(POIS.ver_salove, [['reed', 14, 20, 70]]); near(POIS.ver_vir, [['reed', 8, 10, 50], ['bush_berry', 6, 14, 70]]); near(POIS.ver_saban, [['branch', 8, 32, 80]]); }
  // „Подковата“: гъста смесена гора по гънките и дъното
  for (let n = 0, t = 0; n < 1000 && t < 30000; t++) { const x = PODKOVA.x + (R() * 2 - 1) * 200, z = PODKOVA.z + (R() * 2 - 1) * 130, u = R(), v = R(), s = 0.34 + R() * 0.24; if (u > (podkovaAt(x, z)?.wood || 0) - 0.03 || !free(x, z, 1) || crowded(x, z, 2.5)) continue; add(v < 0.52 ? 'tree_oak' : v < 0.76 ? 'tree_beech' : v < 0.95 ? 'tree_birch' : 'tree_dead', x, z, s); n++; }
  for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5 + 0.35, p = POIS.ongal_koli; for (const k of [-1, 1]) add('supply', p.x + Math.sin(a) * 11.3 + Math.cos(a) * k * 0.9, p.z + Math.cos(a) * 11.3 - Math.sin(a) * k * 0.9, 1); } // до колите с храната
  { const h = HALLS.skrivnost; add('kovcheg', GLAVA.x + h.x + 1.5, GLAVA.z + h.z - 2.2, 1); } // съкровището зад тесния ход
  add('torbichka', TAYNA.x, TAYNA.z, 1); // под петия прешлен на Змейските ребра
  for (const [x, z] of [[-39, 11], [-30, 22], [-29, 12], [-18, -26], [-29, -17], [-6, 8], [16, 8], [-7, -14]]) add('mushroom', GLAVA.x + x, GLAVA.z + z, 1.1);
  // каквото е паднало върху пътека от порта, отстъпва встрани; номерата остават същите
  for (const n of RESOURCE_NODES) if (byPath(n.x, n.z) && PATH.e < 1.2) for (let k = 0; k < 96; k++) {
    const a = k * 2.4, r = 2 + k * 0.12, x = n.x + Math.sin(a) * r, z = n.z + Math.cos(a) * r; if (!free(x, z) || roadDist(x, z) < 1.4 || crowded(x, z, 2)) continue;
    const o = NODE_GRID[nodeCell(n.x, n.z)]; o.splice(o.indexOf(n), 1); n.x = x; n.z = z; n.y = heightOnce(x, z); (NODE_GRID[nodeCell(x, z)] ??= []).push(n); break;
  }
}
export function nodesNear(x, z, r) {
  const o = [], r2 = r * r, i0 = Math.max(0, Math.floor((x - r - X0) / NC)), i1 = Math.min(NW - 1, Math.floor((x + r - X0) / NC)), j0 = Math.max(0, Math.floor((z - r - Z0) / NC)), j1 = Math.min(Math.ceil(GEO.depth / NC) - 1, Math.floor((z + r - Z0) / NC));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = NODE_GRID[j * NW + i]; if (c) for (let q = 0; q < c.length; q++) { const n = c[q], dx = n.x - x, dz = n.z - z; if (dx * dx + dz * dz <= r2) o.push(n); } }
  return o;
}

/** Скала или рудна жила, до която се опира кръг с радиус r, или null. down: изкопаните (Map/Set по id). */
const BG = new Map();
for (const n of RESOURCE_NODES) if (NODE_TYPES[n.type].tool === 'pickaxe') { const r = NODE_TYPES[n.type].radius * n.scale, o = { id: n.id, x: n.x, y: n.y, z: n.z, scale: n.scale, r }; for (let i = Math.floor((n.x - 3) / 8); i <= Math.floor((n.x + 3) / 8); i++) for (let j = Math.floor((n.z - 3) / 8); j <= Math.floor((n.z + 3) / 8); j++) { const k = i * 4096 + j; if (!BG.has(k)) BG.set(k, []); BG.get(k).push(o); } }
export function boulderAt(x, z, r = 0, down = null) { const a = BG.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)); if (a) for (const o of a) if ((x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + r) ** 2 && !down?.has(o.id)) return o; return null; }

// ------------------------------------------------------------------ Проходимост
export function inSafeZone(x, z) { if (x > DUNGEON_X) return false; const L = padsAt(x, z); if (L) for (const p of L) if (p.kind === 'city' && (x - p.x) ** 2 + (z - p.z) ** 2 <= p.radius * p.radius) return true; return false; }
/** Най-близкото място до (x,z) в радиуса му, или null. */
export function poiAt(x, z) { if (x > DUNGEON_X) return null; const L = padsAt(x, z); if (L) for (const p of L) if ((x - p.x) ** 2 + (z - p.z) ** 2 <= p.radius * p.radius) return p; return null; }
/** Сгради с веранда, колонада, навес или подиум навсякъде по света: твърди са само стените и стълбовете, а по каменния под и стъпалата се ходи (deck). Местни координати [x, z, w, d, h] или [x, z, r, 0, h] за стълб; твърдото е преди пода, за да пази видимостта. */
const hut = (w, d, h) => [[0, 0, w, d, h], [1.5, d / 2 + 1.6, 0.12, 0, 2.6], [-1.5, d / 2 + 1.6, 0.12, 0, 2.6], [0, d / 2 + 0.95, 3.4, 1.7, 0.22, 1]], row = (xs, w, z, r, h) => xs.map((k) => [k * w, z, r, 0, h]);
const PORCH = {
  domus: (w, d, h) => [[0, -1, w, d - 2, h], ...row([-0.45, -0.15, 0.15, 0.45], w, d / 2 - 0.45, 0.22, h * 0.56), [0, 0, w + 0.4, d + 0.4, 0.25, 1]],
  baths: (w, d, h) => [[0, -1, w, d - 2, h], ...row([-0.42, -0.21, 0, 0.21, 0.42], w, d / 2 - 0.4, 0.24, h * 0.42), [0, 0, w + 0.8, d + 0.8, 0.35, 1]],
  basilica: (w, d, h) => [[0, -0.5, w, d - 3, h], [0, -d / 2 + 0.9, w * 0.21, 0, h * 0.5], ...row([-0.46, -0.28, -0.1, 0.1, 0.28, 0.46], w, d / 2 + 0.1, 0.28, h * 0.36), [0, 0, w + 1, d + 1, 0.4, 1]],
  forge: (w, d, h) => [[0, -d * 0.4, w * 0.88, 0.4, h * 0.6], [-w * 0.22, -d * 0.22, 2.2, 1.9, h], ...[-0.45, 0.45].flatMap((x) => [-0.42, 0.42].map((z) => [x * w, z * d, 0.2, 0, h * 0.6])), [w * 0.14, 0.5, 0.45, 0, 1.1], [w * 0.3, -d * 0.3, 1.5, 0.6, 1.6], [w * 0.38, d * 0.1, 0.42, 0, 1], [w * 0.36, d * 0.35, 0.45, 0, 0.8], [0, 0, w + 0.3, d + 0.3, 0.22, 1]],
  loghouse: (w, d, h, v) => (v < 0.5 ? hut(w, d, h) : [[0, 0, w, d, h]]), fisher: hut,
  altar: () => [[0, 0, 2.8, 1.8, 1.5], [2.7, 0.6, 0.42, 0, 1], [-2.7, 0.6, 0.42, 0, 1], [0, 0, 3.5, 2.5, 0.55, 1], [0, 0, 4.2, 3.2, 0.25, 1]],
  throne: (w, d, h) => [[0, -d / 2 + 0.2, w * 0.6, 1, h], [1.5, 0, 0.7, 2, 2.7], [-1.5, 0, 0.7, 2, 2.7], [0, -0.3, w * 0.6, d, 1.6, 1], [0, 0, w, d + 2, 0.8, 1]],
  palace: (w, d, h) => [[0, -1.2, w, d - 2.4, h], ...[-0.5, -0.25, 0, 0.25, 0.5].map((k) => [k * w, d / 2 - 0.25, 0.28, 0, h * 0.5]), [0, 0, w + 1, d + 1, 0.8, 1], ...[0.6, 0.4, 0.2].map((y, i) => [0, d / 2 + 0.72 + i * 0.45, 5, 0.5, y, 1])],
  temple: (w, d, h) => [[0, 0, w * 0.5, w * 0.5, h], ...[0, 1, 2, 3].flatMap((i) => [-0.39, -0.13, 0.13].map((t) => { const c = [1, 0, -1, 0][i], s = [0, 1, 0, -1][i]; return [t * w * c + 0.39 * w * s, -t * w * s + 0.39 * w * c, 0.28, 0, 4.2]; })), [0, 0, w * 0.86, w * 0.86, 1.06, 1], [0, 0, w, w, 0.53, 1], [0, w * 0.43 + 0.22, 3.4, 0.5, 0.81, 1], [0, w / 2 + 0.22, 3.4, 0.5, 0.27, 1]],
};
for (const p of TOWN_LAYOUT) if (PORCH[p.t]) {
  const i = COLLIDERS.findIndex((c) => c.x === p.x && c.z === p.z && c.w === p.w && c.d === p.d); if (i < 0) continue;
  const co = Math.cos(p.rot), si = Math.sin(p.rot), base = heightAt(p.x, p.z);
  COLLIDERS.splice(i, 1, ...PORCH[p.t](p.w, p.d, p.h, p.v).map(([lx, lz, a, b, h, deck]) => ({ x: p.x + lx * co + lz * si, z: p.z - lx * si + lz * co, ...(b ? { w: a, d: b, rot: p.rot } : { r: a }), h, base, ...(deck ? { deck: 1 } : {}) })));
}
COLLIDERS.push(...rebraColliders(heightAt)); // Змейските ребра
const CG = new Map(), CC = 16;
for (const c of COLLIDERS) {
  const r = c.r ?? Math.sqrt(c.w * c.w + c.d * c.d) / 2;
  for (let j = Math.floor((c.z - r) / CC); j <= Math.floor((c.z + r) / CC); j++) for (let i = Math.floor((c.x - r) / CC); i <= Math.floor((c.x + r) / CC); i++) { const k = i * 4096 + j; let a = CG.get(k); if (!a) CG.set(k, a = []); a.push(c); }
}
/** Колайдер, в който попада кръг с радиус r, или null. */
export function colliderAt(x, z, r = 0.4) {
  if (x > DUNGEON_X) return dungeonCollider(x, z, r);
  for (let j = Math.floor((z - r) / CC); j <= Math.floor((z + r) / CC); j++) for (let i = Math.floor((x - r) / CC); i <= Math.floor((x + r) / CC); i++) {
    const a = CG.get(i * 4096 + j); if (!a) continue;
    for (let q = 0; q < a.length; q++) {
      const c = a[q], dx = x - c.x, dz = z - c.z;
      if (c.r !== undefined) { if (dx * dx + dz * dz < (c.r + r) * (c.r + r)) return c; continue; }
      const co = Math.cos(c.rot), si = Math.sin(c.rot), lx = Math.abs(dx * co - dz * si) - c.w / 2, lz = Math.abs(dx * si + dz * co) - c.d / 2;
      if (lx < r && lz < r) return c;
    }
  }
  return null;
}
export const townColliders = () => COLLIDERS;
export function isWalkable(x, z) {
  if (x > DUNGEON_X) return !dungeonCollider(x, z, 0.45);
  if (!inBounds(x, z)) return false;
  const y = heightAt(x, z); if (waterAt(x, z) - y > 1.1) return false;
  return !caveWall(x, z) && slopeAt(x, z) <= MAX_WALK_SLOPE && !colliderAt(x, z, 0.45);
}

// ------------------------------------------------------------------ Входове на подземия: {id, x, z, y, yaw} – порталът гледа към центъра на мястото, пред него е равно и свободно
export const DUNGEON_GATES = DUNGEON_LIST.map((d) => {
  const p = POIS[d.at]; let best = null, bs = -Infinity;
  for (let k = 0; k < 48; k++) for (const q of [0.45, 0.6, 0.75, 0.9]) {
    const a = k * Math.PI / 24, x = p.x + Math.sin(a) * p.radius * q, z = p.z + Math.cos(a) * p.radius * q, y = heightAt(x, z); let ok = waterAt(x, z) < y - 1.5, dev = 0;
    for (let i = -4; i <= 4 && ok; i += 2) for (let j = -4; j <= 4; j += 2) { if (!isWalkable(x + i, z + j)) { ok = false; break; } dev = Math.max(dev, Math.abs(heightAt(x + i, z + j) - y)); }
    if (ok && -dev - q > bs) { bs = -dev - q; best = { id: d.id, x, z, y, yaw: Math.atan2(p.x - x, p.z - z) }; }
  }
  return best || { id: d.id, x: p.x, z: p.z, y: heightAt(p.x, p.z), yaw: 0 };
});
/** Стъпил ли е някой в самия портал: 'in:<id>' горе, 'exit' или 'out2' под земята, иначе null. Влиза се с крачка, без клавиш. */
export function portalAt(x, z) {
  const inside = (px, pz, yaw, back) => { const s = Math.sin(yaw), c = Math.cos(yaw), front = px * s + pz * c + back; return Math.abs(px * c - pz * s) < 1.75 && front < 0.55 && front > -1.4; };
  const q = dungeonAt(x, z);
  if (!q) { for (const g of DUNGEON_GATES) if (Math.abs(g.x - x) < 5 && Math.abs(g.z - z) < 5 && inside(x - g.x, z - g.z, g.yaw, 0.95)) return 'in:' + g.id; return null; }
  for (const k of ['exit', 'out2']) { const p = q.d[k], t = k === 'exit' ? q.d.spawn : roomAt(q.d, p.x, p.z) || q.d.spawn, yaw = Math.round(Math.atan2(t.x - p.x, t.z - p.z) / (Math.PI / 2)) * Math.PI / 2; if (inside(q.x - p.x, q.z - p.z, yaw, 0)) return k; }
  return null;
}
/** Къде по картата е това място: в подземие → входът му горе. */
export function surfaceAt(x, z) { const q = dungeonAt(x, z); if (!q) return { x, z }; const g = DUNGEON_GATES.find((o) => o.id === q.d.id); return { x: g.x, z: g.z }; }
