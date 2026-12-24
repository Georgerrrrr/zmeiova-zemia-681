// Светът: реалният релеф на България, води, области, пътища, селища, ресурси. Собственик: world-smith.
// Без three, без DOM, без node модули. Север = -z, изток = +x, y нагоре.
import { WORLD_SEED, HEIGHT_SCALE } from './constants.js';
import { GEO, BORDER, RIVERS, DEM_B64 } from './geodata.js';
import { POIS } from './geo.js';
import { rng, hash2, noise2, fbm, ridged, clamp, lerp, smooth } from './noise.js';
export { POIS, CITIES, START_CITY } from './geo.js';
export { BORDER, RIVERS } from './geodata.js';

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
const SEA = new Uint8Array(N);         // 1 = Черно море
{
  const b = atob(DEM_B64), H = new Float32Array(N);
  for (let k = 0; k < N; k++) { const v = b.charCodeAt(k * 2) | (b.charCodeAt(k * 2 + 1) << 8); H[k] = v > 32767 ? v - 65536 : v; }
  // морето: запълване от източния край
  const st = [];
  for (let j = 0; j < NZ; j++) { const k = j * NX + NX - 1; if (H[k] <= 0.5) { SEA[k] = 1; st.push(k); } }
  while (st.length) {
    const k = st.pop(), i = k % NX;
    for (const q of [i > 0 ? k - 1 : -1, i < NX - 1 ? k + 1 : -1, k - NX, k + NX]) if (q >= 0 && q < N && !SEA[q] && H[q] <= 0.5) { SEA[q] = 1; st.push(q); }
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
    S[k] = T[k] + clamp((T[k] - m) * 0.55, -7, 7);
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
function natural(x, z) {
  let y = dem(x, z);
  if (y < -0.2) return y + noise2(x / 21, z / 21) * 0.25;
  const m = smooth(14, 48, y), shore = smooth(0, 3.2, y);
  y += shore * (noise2(x / 46 + 5.2, z / 46) * lerp(0.9, 2.2, m) + noise2(x / 15, z / 15 - 8.1) * lerp(0.28, 0.8, m));
  if (m > 0.01) y += m * ((ridged(x / 62, z / 62, 3) - 0.55) * 9 + noise2(x / 7.3, z / 7.3) * 0.35);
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
      if (!end && r.id === 'kamchiya') { let x = e[0]; while (x < 2300 && !SEA[gi(x, e[1])]) x += 8; end = { x: x + 26, z: e[1], w: 0.02 }; }
      if (end) p = p.concat([[end.x, end.z]]);
    }
    p = relax(resample(p, 6), big ? 3 : 2);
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
const fords = []; // {x,z} пресичания на пътища
function applyRiver(y, x, z) {
  if (!RV.at(x, z)) return y;
  const { d, hw, w, e } = RV; let dep = RV.dep;
  if (d < hw) {
    for (const f of fords) { const q = (x - f.x) ** 2 + (z - f.z) ** 2; if (q < 144) dep = lerp(Math.min(dep, 0.3), dep, smooth(4, 12, Math.sqrt(q))); }
    const q = d / hw; return w + 0.3 - (dep + 0.3) * (1 - q * q) * (1 + 0.25 * (1 - q * q));
  }
  const bank = w + 0.3 + Math.min(e, 6) * 0.07, b = clamp(Math.abs(y - bank) * 1.35, 9, 58);
  return e >= b ? y : lerp(bank, y, smooth(0, b, e));
}

// ------------------------------------------------------------------ Граница и море
const BND = new Float32Array(N);       // > 0 вътре
const D_SEA = edt(SEA);                // разстояние от сушата до морето
let D_COAST;                           // разстояние от морето до българския бряг
{
  // Дунавската граница следва средата на реката
  const D = DANUBE.p, dd = (q) => { let b = 1e9, bi = 0; for (let i = 0; i < D.length; i++) { const d = (D[i][0] - q[0]) ** 2 + (D[i][1] - q[1]) ** 2; if (d < b) { b = d; bi = i; } } return [Math.sqrt(b), bi]; };
  const n = BORDER.length, on = BORDER.map((q) => { const [d, i] = dd(q); return d < 50 && q[0] < 1300 ? i : -1; });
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
export const boundaryDist = (x, z) => (x < X0 || z < Z0 || x > -X0 || z > -Z0 ? -999 : bil(BND, x, z));
export const inBounds = (x, z) => boundaryDist(x, z) > 0;
/** Метри от брега (по сушата); над морето ~0. */
export const seaDist = (x, z) => bil(D_SEA, x, z);
export const isSea = (x, z) => x > -X0 || SEA[gi(x, z)] === 1;

// ------------------------------------------------------------------ Области
const KEYS = ['ludogorie', 'coast', 'danube', 'balkan', 'thrace', 'strandzha', 'rhodope', 'rila', 'sea'];
const REG = new Uint8Array(N);
const poly1 = (p, v) => { if (v <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (v <= p[i][0]) return lerp(p[i - 1][1], p[i][1], (v - p[i - 1][0]) / (p[i][0] - p[i - 1][0])); return p[p.length - 1][1]; };
{
  // билото на Стара планина: дължина → ширина на северния и южния ръб
  const north = [[22.4, 43.62], [22.9, 43.45], [23.3, 43.27], [23.8, 43.10], [24.3, 42.97], [25, 42.95], [25.6, 42.98], [26.2, 42.98], [26.8, 43.0], [27.3, 42.96], [27.9, 42.86]];
  const south = [[22.4, 43.35], [22.9, 43.05], [23.3, 42.88], [23.8, 42.74], [24.3, 42.68], [25, 42.665], [25.6, 42.68], [26.2, 42.70], [26.8, 42.73], [27.3, 42.74], [27.9, 42.72]];
  const rho = [[23.55, 42.02], [23.95, 42.10], [24.4, 42.05], [24.9, 41.98], [25.4, 41.95], [25.9, 41.82], [26.3, 41.62], [26.6, 41.3]];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = j * NX + i, x0 = X0 + i * CELL, z0 = Z0 + j * CELL;
    if (SEA[k]) { REG[k] = 8; continue; }
    const x = x0 + noise2(x0 / 90, z0 / 90) * 26, z = z0 + noise2(x0 / 90 + 40, z0 / 90) * 26, lon = GEO.lon0 + x / GEO.kx, lat = GEO.lat0 - z / GEO.kz;
    let r;
    if (lon > 26.75 && lat < 42.49) r = 5;
    else if (D_SEA[k] < 250 + noise2(x0 / 60, z0 / 60) * 30 && lat > 42.4) r = 1;
    else if (lat > poly1(north, lon)) r = lon < 26.2 ? 2 : 0;
    else if (lat > poly1(south, lon)) r = 3;
    else if (lon < 23.84 && lat > poly1(rho, lon) || lon < 23.72) r = 7;
    else if (lat < poly1(rho, lon)) r = 6;
    else r = 4;
    REG[k] = r;
  }
}
export const regionAt = (x, z) => KEYS[REG[gi(x, z)]];
export const regionIndexAt = (x, z) => REG[gi(x, z)];
export const REGION_KEYS = KEYS;

// ------------------------------------------------------------------ Площадки на местата
const PAD_CELL = 64, PNX = Math.ceil(GEO.width / PAD_CELL) + 1, PNZ = Math.ceil(GEO.depth / PAD_CELL) + 1;
const PADS = Array.from({ length: PNX * PNZ }, () => null);
for (const p of POI_LIST) {
  let s = 0; const R = p.radius;
  if (p.kind === 'altar' || p.id === 'vihren' || p.id === 'vitosha') s = Math.max(dem(p.x, p.z), dem(p.x + 6, p.z), dem(p.x - 6, p.z), dem(p.x, p.z + 6), dem(p.x, p.z - 6));
  else { let n = 0; for (let a = 0; a < 8; a++) for (const q of [0.25, 0.55, 0.85]) { const c = [1, 0.7071, 0, -0.7071, -1, -0.7071, 0, 0.7071]; s += Math.max(0.5, dem(p.x + c[a] * R * q, p.z + c[(a + 6) % 8] * R * q)); n++; } s /= n; }
  p.pad = Math.max(s, p.kind === 'city' ? 1.9 : 1.4);
  if (RV.at(p.x, p.z) && RV.e < R + 30) p.pad = Math.max(p.pad, RV.w + 1.2);
  if (p.style === 'port') p.pad = Math.min(p.pad, 3.2);
  p.y = p.pad;
  const reach = R + 74;
  for (let j = Math.max(0, Math.floor((p.z - reach - Z0) / PAD_CELL)); j <= Math.min(PNZ - 1, Math.floor((p.z + reach - Z0) / PAD_CELL)); j++)
    for (let i = Math.max(0, Math.floor((p.x - reach - X0) / PAD_CELL)); i <= Math.min(PNX - 1, Math.floor((p.x + reach - X0) / PAD_CELL)); i++) (PADS[j * PNX + i] ??= []).push(p);
}
const padsAt = (x, z) => { const i = Math.floor((x - X0) / PAD_CELL), j = Math.floor((z - Z0) / PAD_CELL); return i < 0 || j < 0 || i >= PNX || j >= PNZ ? null : PADS[j * PNX + i]; };
function applyPads(y, x, z) {
  const L = padsAt(x, z); if (!L) return y;
  for (let k = 0; k < L.length; k++) {
    const p = L[k], dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz, R = p.radius + 2; if (d2 > (R + 72) * (R + 72)) continue;
    const e = Math.sqrt(d2) - R, b = clamp(Math.abs(y - p.pad) * 1.5, 12, 70);
    if (e < b) y = e <= 0 ? p.pad + noise2(x / 9, z / 9) * 0.06 : lerp(p.pad, y, smooth(0, b, e));
  }
  return y;
}

// ------------------------------------------------------------------ Езера
const at = (id, dx, dz) => ({ x: POIS[id].x + dx, z: POIS[id].z + dz });
export const LAKES = [
  { id: 'srebarna', name: 'Сребърна', ...at('srebarna', 8, 34), rx: 30, rz: 19, dep: 2.2 },
  // Седемте рилски езера, от Сълзата (най-горе) до Долното
  { id: 'rila1', name: 'Сълзата', ...at('rila_lakes', -30, 32), rx: 8, rz: 7, dep: 1.8 },
  { id: 'rila2', name: 'Окото', ...at('rila_lakes', -8, 26), rx: 10, rz: 9, dep: 3 },
  { id: 'rila3', name: 'Бъбрека', ...at('rila_lakes', 17, 20), rx: 13, rz: 8, dep: 2.4 },
  { id: 'rila4', name: 'Близнака', ...at('rila_lakes', 24, -4), rx: 9, rz: 12, dep: 2.2 },
  { id: 'rila5', name: 'Трилистника', ...at('rila_lakes', 10, -22), rx: 9, rz: 7, dep: 1.6 },
  { id: 'rila6', name: 'Рибното', ...at('rila_lakes', -11, -27), rx: 10, rz: 7, dep: 1.6 },
  { id: 'rila7', name: 'Долното', ...at('rila_lakes', -30, -14), rx: 8, rz: 10, dep: 2 },
  { id: 'varna', name: 'Езерото при Одесос', ...at('odesos', -104, 26), rx: 40, rz: 15, dep: 2.6 },
  { id: 'burgas', name: 'Вая', ...at('deultum', -84, -30), rx: 27, rz: 20, dep: 1.9 },
];
for (const l of LAKES) l.level = applyPads(applyRiver(natural(l.x, l.z), l.x, l.z), l.x, l.z) - 0.35;
const LAKE_BOX = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
const lakeAt = (l, x, z) => { const dx = (x - l.x) / l.rx, dz = (z - l.z) / l.rz, q = Math.sqrt(dx * dx + dz * dz); return q > 4 ? q : q * (1 + 0.13 * noise2(x / 9 + l.rx, z / 9)); };
const LAKE_HASH = new Map();
for (const l of LAKES) for (let j = Math.floor((l.z - l.rz - 45) / 64); j <= Math.floor((l.z + l.rz + 45) / 64); j++) for (let i = Math.floor((l.x - l.rx - 45) / 64); i <= Math.floor((l.x + l.rx + 45) / 64); i++) { const k = i * 1000 + j; if (!LAKE_HASH.has(k)) LAKE_HASH.set(k, []); LAKE_HASH.get(k).push(l); }
const lakesNear = (x, z) => LAKE_HASH.get(Math.floor(x / 64) * 1000 + Math.floor(z / 64));
function applyLakes(y, x, z) {
  const L = lakesNear(x, z); if (!L) return y;
  for (const l of L) {
    const q = lakeAt(l, x, z), r = Math.min(l.rx, l.rz);
    if (q < 1) y = l.level + 0.3 - (l.dep + 0.3) * (1 - q * q) * 1.15;
    else { const e = (q - 1) * r, b = clamp(Math.abs(y - l.level) * 1.4, 4, 40); if (e < b) y = lerp(l.level + 0.3, y, smooth(0, b, e)); }
  }
  return y;
}

// ------------------------------------------------------------------ Пътища (A* по релефа; пренасят и проходимостта до върховете)
const LINKS = [['pliska', 'altar_madara'], ['altar_madara', 'pobiti_kamani'], ['pobiti_kamani', 'odesos'], ['pliska', 'camp_razboinici'], ['pliska', 'dorostol'], ['pliska', 'barrow_sveshtari'], ['barrow_sveshtari', 'prista'], ['dorostol', 'srebarna'],
  ['odesos', 'camp_pirati'], ['camp_pirati', 'altar_kaliakra'], ['odesos', 'mesemvria'], ['mesemvria', 'deultum'], ['deultum', 'beglik_tash'], ['beglik_tash', 'camp_nestinari'], ['deultum', 'camp_romei_south'], ['camp_romei_south', 'beroe'],
  ['camp_razboinici', 'zikideva'], ['zikideva', 'prista'], ['zikideva', 'storgozia'], ['zikideva', 'barrow_kazanlak'], ['barrow_kazanlak', 'beroe'], ['barrow_kazanlak', 'altar_botev'], ['beroe', 'philipopol'], ['philipopol', 'altar_trajan'], ['altar_trajan', 'serdika'],
  ['storgozia', 'camp_avar'], ['camp_avar', 'bononia'], ['bononia', 'belogradchik'], ['storgozia', 'serdika'], ['serdika', 'vitosha'], ['serdika', 'pautalia'], ['pautalia', 'rila_lakes'], ['rila_lakes', 'altar_musala'], ['pautalia', 'vihren'], ['philipopol', 'altar_dyavolsko'], ['philipopol', 'perperikon']];
export const ROADS = [];
{
  const C = 16, W = Math.floor(GEO.width / C) + 1, H = Math.floor(GEO.depth / C) + 1, n = W * H, hh = new Float32Array(n), pen = new Float32Array(n), road = new Uint8Array(n);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = X0 + i * C, z = Z0 + j * C, k = j * W + i, b = gi(x, z);
    hh[k] = dem(x, z); pen[k] = BND[b] < 14 || SEA[b] ? 1e6 : D_SEA[b] < 14 ? 3 : 0;
    const e = RV.dist[b]; if (e < 3) pen[k] += RV.near[b] >= 0 && RV.segs[RV.near[b]].r === RIVER_PATHS.indexOf(DANUBE) ? 1e6 : 5; else if (e < 14) pen[k] += 0.7;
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
    ROADS.push({ from: a, to: b, p });
  }
  for (const r of ROADS) {
    let h = r.p.map((q) => applyRiver(natural(q[0], q[1]), q[0], q[1])); h = smoothArr(h, 7); h = smoothArr(h, 5);
    const city = POIS[r.from].kind === 'city' && POIS[r.to].kind === 'city';
    r.w = h; r.hw = r.p.map(() => (city ? 2.4 : 1.7)); r.dep = 0;
    let inside = false; r.p.forEach((q) => { const c = RV.at(q[0], q[1]) && RV.e < 0; if (c && !inside && RV.dep < 3) { const s = RV.segs[RV.seg]; fords.push({ x: s.ax + s.dx * RV.t, z: s.az + s.dz * RV.t, w: RV.w, hw: RV.hw }); } inside = c; });
  }
}
export const FORDS = fords;
const RD = rasterize(ROADS, 26);
/** Метри до ръба на най-близкия път (отрицателно = върху пътя); 99 ако е далеч. */
export const roadDist = (x, z) => (RD.at(x, z) ? RD.e : 99);
function applyRoad(y, x, z) {
  if (y < 0.4 || !RD.at(x, z)) return y;
  const e = RD.e, b = clamp(Math.abs(y - RD.w) * 1.5, 4, 24);
  return e <= 0 ? RD.w : e >= b ? y : lerp(RD.w, y, smooth(0, b, e));
}
/** Точната (небакната) височина. */
const raw = (x, z) => applyLakes(applyPads(applyRiver(applyRoad(natural(x, z), x, z), x, z), x, z), x, z);

// ------------------------------------------------------------------ heightAt: 2 м решетка, бакната на плочки при нужда.
// Мрежата на терена в рендера ползва същата решетка и същия диагонал: краката стъпват точно по нея.
export const HCELL = 2, HTILE = 32;
const TS = HCELL * HTILE, TW = GEO.width / TS, TH = Math.ceil(GEO.depth / TS), TV = HTILE + 1;
const TILES = new Array(TW * TH).fill(null);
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
  const gx = (x - X0) / TS, gz = (z - Z0) / TS;
  if (!(gx >= 0 && gz >= 0 && gx < TW && gz < TH)) return isSea(x, z) ? -26 : 8;
  const i = gx | 0, j = gz | 0, t = TILES[j * TW + i] || heightTile(i, j), fx = (gx - i) * HTILE, fz = (gz - j) * HTILE;
  let a = fx | 0, b = fz | 0; if (a >= HTILE) a = HTILE - 1; if (b >= HTILE) b = HTILE - 1;
  const q = b * TV + a; return tri(t[q], t[q + 1], t[q + TV], t[q + TV + 1], fx - a, fz - b);
}
/** Същото без бакване на цялата плочка (за масово генериране). */
export function heightOnce(x, z) {
  const fx = (x - X0) / HCELL, fz = (z - Z0) / HCELL, i = Math.floor(fx), j = Math.floor(fz), x0 = X0 + i * HCELL, z0 = Z0 + j * HCELL;
  return tri(raw(x0, z0), raw(x0 + HCELL, z0), raw(x0, z0 + HCELL), raw(x0 + HCELL, z0 + HCELL), fx - i, fz - j);
}
/** Груба височина за далечен терен. */
export const heightRaw = raw;
export function waterAt(x, z) {
  if (RV.at(x, z) && RV.e < 0) return RV.w;
  const L = lakesNear(x, z); if (L) for (const l of L) if (lakeAt(l, x, z) < 1) return l.level;
  if (x > 900 && (x > -X0 || SEA[gi(x, z)] || D_SEA[gi(x, z)] < 24) && heightAt(x, z) < 0.02) return 0;
  return -Infinity;
}
/** Посока на течението при (x,z) или null. */
export function flowAt(x, z) { if (!RV.at(x, z) || RV.e > 0) return null; const s = RV.segs[RV.seg], l = Math.sqrt(s.l2); return { x: s.dx / l, z: s.dz / l }; }
/** Метри до ръба на най-близката река (отрицателно = във водата), 99 ако няма. */
export const riverDist = (x, z) => (RV.at(x, z) ? RV.e : 99);
/** 0 = равно, 1 = отвесно (1 - y на нормалата): 45° ≈ 0.29, 60° = 0.5. */
export function slopeAt(x, z) {
  const dx = (heightAt(x + 1.2, z) - heightAt(x - 1.2, z)) / 2.4, dz = (heightAt(x, z + 1.2) - heightAt(x, z - 1.2)) / 2.4;
  return 1 - 1 / Math.sqrt(1 + dx * dx + dz * dz);
}
export const MAX_WALK_SLOPE = 0.44;    // ~56°
for (const p of POI_LIST) p.y = heightAt(p.x, p.z);

// ------------------------------------------------------------------ Селища и места: парчета, рисувани от render/world-towns.js
// Парче: {t:тип, x, z, rot, w, d, h, s?, v(вариант 0..1), poi}. rot е като rotation.y в three: локалното +z гледа към (sin rot, cos rot).
//@@LAYOUT@@

//@@NODES@@
