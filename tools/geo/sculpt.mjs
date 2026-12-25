// Извайва игровия релеф от истинския: node tools/geo/sculpt.mjs [--preview=файл.raw]
// Чете tools/geo/dem_real.b64 (реални метри), преувеличава планините нелинейно, прокарва ерозия (долини, била), циркуси и стени,
// и записва DEM_B64 в shared/geodata.js. Равнините, брегът и местата на градовете остават същите. Единица: метри × HEIGHT_SCALE = игрови метри.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GEO, RIVERS } from '../../shared/geodata.js';
import { POIS } from '../../shared/geo.js';
import { HEIGHT_SCALE } from '../../shared/constants.js';
import { fbm, noise2, ridged, clamp, lerp, smooth } from '../../shared/noise.js';

const here = (f) => fileURLToPath(new URL(f, import.meta.url)), { nx: NX, nz: NZ, cell: C } = GEO, N = NX * NZ, X0 = -GEO.width / 2, Z0 = -GEO.depth / 2;
const b = Buffer.from(fs.readFileSync(here('./dem_real.b64'), 'utf8'), 'base64'), real = new Float64Array(N); for (let k = 0; k < N; k++) real[k] = b.readInt16LE(k * 2);
const X = (k) => X0 + (k % NX) * C, Z = (k) => Z0 + ((k / NX) | 0) * C;
/** Нелинейно преувеличение: под 20 игрови метра нищо не се мени, Мусала става ~2 пъти по-висока. */
const tall = (y) => (y <= 20 ? y : y + 0.25 * (y - 20) ** 1.3);
const blur = (A, r, n = 2) => { let a = Float64Array.from(A); for (let p = 0; p < n; p++) { const o = new Float64Array(N); for (let j = 0; j < NZ; j++) { let s = 0; for (let i = -r; i <= r; i++) s += a[j * NX + clamp(i, 0, NX - 1)]; for (let i = 0; i < NX; i++) { o[j * NX + i] = s / (2 * r + 1); s += a[j * NX + Math.min(NX - 1, i + r + 1)] - a[j * NX + Math.max(0, i - r)]; } } const q = new Float64Array(N); for (let i = 0; i < NX; i++) { let s = 0; for (let j = -r; j <= r; j++) s += o[clamp(j, 0, NZ - 1) * NX + i]; for (let j = 0; j < NZ; j++) { q[j * NX + i] = s / (2 * r + 1); s += o[Math.min(NZ - 1, j + r + 1) * NX + i] - o[Math.max(0, j - r) * NX + i]; } } a = q; } return a; };

// ---------- основа: височина и маска на планините (равнини и околности на градовете не се пипат)
const base = new Float64Array(N), M = new Float64Array(N), H = new Float64Array(N);
for (let k = 0; k < N; k++) base[k] = real[k] * HEIGHT_SCALE;
const wide = blur(base, 5);
for (let k = 0; k < N; k++) {
  let m = smooth(17, 42, Math.max(base[k], wide[k]));
  for (const p of Object.values(POIS)) if (p.kind === 'city') m *= smooth(p.radius + 6, p.radius + 80, Math.hypot(X(k) - p.x, Z(k) - p.z));
  M[k] = m;
}
// дъното на реките: монотонно надолу, около него V-образна долина
const V = new Float64Array(N).fill(1e9);
const at0 = (x, z) => base[clamp(Math.round((z - Z0) / C), 0, NZ - 1) * NX + clamp(Math.round((x - X0) / C), 0, NX - 1)];
for (const r of RIVERS) { if (r.id === 'danube') continue; let w = 1e9; const P = []; for (let i = 0; i + 1 < r.points.length; i++) { const [a, c] = [r.points[i], r.points[i + 1]], n = Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 6); for (let q = 0; q < n; q++) { const x = lerp(a[0], c[0], q / n), z = lerp(a[1], c[1], q / n); let v = 1e9; for (const [i, j] of [[0, 0], [16, 0], [-16, 0], [0, 16], [0, -16]]) v = Math.min(v, at0(x + i, z + j)); w = Math.min(w, tall(v)); P.push([x, z, w]); } }
  let u = 0; for (const [x, z, h] of P) { u += 6; const up = Math.max(0, 170 - u * 0.7), I = Math.round((x - X0) / C), J = Math.round((z - Z0) / C), R = 26; for (let j = Math.max(0, J - R); j <= Math.min(NZ - 1, J + R); j++) for (let i = Math.max(0, I - R); i <= Math.min(NX - 1, I + R); i++) { const k = j * NX + i, d = Math.hypot(X(k) - x, Z(k) - z), v = h + 1 + up + Math.max(0, d - 14) * 1.15; // при извора планината остава цяла
      if (v < V[k]) V[k] = v; } } }
// именувани върхове: [x, z, височина, ширина на масива]; надигат се преди ерозията, за да ги нареже на ребра
const T = Float64Array.from(base, tall), P = POIS, Q = (id) => [P[id].x, P[id].z], TOPS = [];
const top = (id, dx, dz, y, s) => TOPS.push([id ? P[id].x + dx : dx, id ? P[id].z + dz : dz, y, s]);
top('altar_musala', 0, 0, 252, 74); top('altar_musala', -74, -44, 214, 44); top('altar_musala', 84, 16, 218, 46); top('altar_musala', -20, 98, 206, 46); // Мусала, Иречек, Малка Мусала, Маришки чукари
top('vihren', 0, 0, 246, 66); top('vihren', -16, -78, 226, 40); top('vihren', 52, 96, 200, 44); top('vihren', -40, 132, 190, 46); top('vihren', -56, -152, 184, 44); // Вихрен, Кутело, Тодорка, Муратов връх, Синаница
top('altar_botev', 0, 0, 200, 70); top('altar_botev', -130, 6, 168, 56); top('altar_botev', 135, -4, 162, 56); top('altar_botev', 262, 2, 142, 54); top('altar_botev', -262, -6, 150, 54); top('altar_botev', 390, 6, 112, 50); // Ботев и билото
top('vitosha', 0, 0, 188, 66); top('vitosha', 44, -52, 152, 36);
for (const [x, z, y] of [[-1500, 560, 206], [-1385, 610, 200], [-1300, 640, 192], [-1180, 600, 184], [-1540, 410, 160], [-960, 790, 164], [-560, 1010, 168], [-420, 900, 152], [-250, 1020, 146], [-740, 880, 158], [600, 10, 98], [420, -20, 104], [-620, -60, 138], [-900, -120, 132], [-1220, -260, 128], [-1560, -430, 136]]) top(null, x, z, y, 50);
for (let k = 0; k < N; k++) for (const [x, z, y, s] of TOPS) { const d2 = (X(k) - x) ** 2 + (Z(k) - z) ** 2; if (d2 > s * s * 9) continue; T[k] = Math.max(T[k], lerp(T[k], y, Math.exp(-Math.sqrt(d2) / s * 1.15) * M[k])); }

// начална форма: преувеличение + хребети на две големини
for (let k = 0; k < N; k++) { const x = X(k), z = Z(k), m = M[k], q = noise2(x / 210 + 4, z / 210) * 60, t = T[k];
  H[k] = lerp(base[k], t, m) + m * smooth(20, 90, t) * ((ridged((x + q) / 175 + 9, (z - q) / 175, 3) - 0.52) * lerp(46, 58, smooth(90, 170, t)) + fbm(x / 58, z / 58 + 3, 2) * lerp(9, 24, smooth(70, 170, t))); H[k] = lerp(H[k], Math.min(H[k], V[k]), smooth(0.05, 0.4, m)); }

// ---------- ерозия: оттичане по най-стръмния съсед (с преливане на ямите) и врязване по силата на водата
const start = Float64Array.from(H), DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1], DL = [1, 1, 1, 1, 1.4142, 1.4142, 1.4142, 1.4142], fixed = new Uint8Array(N);
for (let k = 0; k < N; k++) { const i = k % NX, j = (k / NX) | 0; if (M[k] < 0.04 || !i || !j || i === NX - 1 || j === NZ - 1) fixed[k] = 1; }
const hk = new Float64Array(N + 8), hv = new Int32Array(N + 8); let hn = 0;
const push = (k, v) => { let i = hn++; while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
const pop = () => { const r = hv[0], k = hk[--hn], v = hv[hn]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = v; return r; };
const rcv = new Int32Array(N), len = new Float64Array(N), order = new Int32Array(N), area = new Float64Array(N), seen = new Uint8Array(N);
function erode(K) {
  seen.fill(0); hn = 0; let n = 0; for (let k = 0; k < N; k++) if (fixed[k]) { seen[k] = 1; rcv[k] = -1; push(H[k], k); }
  while (hn) { const k = pop(); order[n++] = k; const i = k % NX, j = (k / NX) | 0; for (let q = 0; q < 8; q++) { const a = i + DI[q], c = j + DJ[q]; if (a < 0 || c < 0 || a >= NX || c >= NZ) continue; const m = c * NX + a; if (seen[m]) continue; seen[m] = 1; rcv[m] = k; len[m] = DL[q]; push(Math.max(H[m], H[k] + 0.01), m); } }
  area.fill(1); for (let q = n - 1; q >= 0; q--) { const k = order[q]; if (rcv[k] >= 0) area[rcv[k]] += area[k]; }
  for (let q = 0; q < n; q++) { const k = order[q], r = rcv[k]; if (r < 0) continue; const F = K * M[k] * Math.sqrt(area[k]) / len[k]; if (H[k] > H[r]) H[k] = (H[k] + F * H[r]) / (1 + F); }
}
/** Свличане: наклон над tan се изглажда надолу. */
function slump(tan, k0 = 0.5) { for (let k = NX; k < N - NX; k++) { if (fixed[k]) continue; for (let q = 0; q < 8; q++) { const m = k + DI[q] + DJ[q] * NX, d = H[k] - H[m] - tan(k) * C * DL[q]; if (d > 0) { const v = d * k0 * 0.5; H[k] -= v; if (!fixed[m]) H[m] += v; } } } }
const rocky = Float64Array.from({ length: N }, (_, k) => smooth(-0.1, 0.35, fbm(X(k) / 120 - 5, Z(k) / 120 + 8, 2)));
const talus = (k) => lerp(0.95, 1.9, rocky[k] * smooth(55, 120, H[k]));
for (let it = 0; it < 46; it++) { erode(0.06); if (it % 2) slump(talus); }
{ // едрата форма се връща: ерозията само дълбае, не снижава цялата планина
  const d = blur(start.map((v, k) => v - H[k]), 6); for (let k = 0; k < N; k++) H[k] += d[k] * 0.92 * smooth(0, 0.3, M[k]); }

// ---------- именувани върхове, циркуси и стени
const J = (x, z, R, f) => { for (let j = Math.max(0, Math.floor((z - R - Z0) / C)); j <= Math.min(NZ - 1, (z + R - Z0) / C); j++) for (let i = Math.max(0, Math.floor((x - R - X0) / C)); i <= Math.min(NX - 1, (x + R - X0) / C); i++) { const k = j * NX + i, d = Math.hypot(X(k) - x, Z(k) - z); if (d <= R) f(k, d, X(k) - x, Z(k) - z); } };
/** Самият връх: пирамида с ребра, плавно вляна в масива; стръмна към (ax,az). */
const peak = (x, z, y, R, flat, ribs, ph, ax = 0, az = 0) => J(x, z, R, (k, d, dx, dz) => { const a = Math.atan2(dz, dx), e = Math.max(0, d - flat), f = d > 1 ? Math.max(0, (dx * ax + dz * az) / d) : 0, rib = 1 - 0.32 * Math.cos(a * ribs + ph + d * 0.03) * smooth(0, 20, e), h = y - e * rib * (0.95 + f * 0.9); H[k] = lerp(Math.max(H[k], h), H[k], smooth(R * 0.35, R, d)); });
/** Циркус: чаша с отвесна задна стена. */
const cirque = (x, z, y, R, depth) => J(x, z, R * 1.25, (k, d) => { H[k] = Math.min(H[k], y + depth * (d / R) ** 3.2); });
for (const [x, z, y] of TOPS) if (y < 240) peak(x, z, y, 46, 3, 3, x * 0.07, 0, -0.5);
{ const [x, z] = Q('altar_musala'); peak(x, z, 252, 84, 24, 4, 0.6, 0, -1); cirque(x + 24, z - 70, 180, 32, 56); cirque(x + 64, z + 66, 170, 32, 52); cirque(x - 66, z + 36, 178, 28, 46); }
{ const [x, z] = Q('vihren'); peak(x, z, 246, 90, 10, 4, 0.2, 0.3, -1); cirque(x + 36, z - 44, 172, 30, 60); cirque(x + 46, z + 46, 162, 32, 50); }
{ const [x, z] = Q('altar_botev'); peak(x, z, 200, 86, 22, 3, 0.9, 0, -1.2); cirque(x + 16, z - 74, 112, 38, 70); cirque(x - 80, z - 62, 104, 34, 56); }
{ const [x, z] = Q('vitosha'); peak(x, z, 188, 80, 14, 5, 0.4, 0.2, -0.7); }

{ // Седемте рилски езера: стъпаловиден циркус, отворен на север; задна стена на юг и ребра от двете страни
  const [x, z] = Q('rila_lakes'), F = [[-150, -34], [-110, -20], [-80, -9], [-52, -4], [-30, 0], [-8, 4], [8, 4], [20, 9], [34, 12], [48, 21], [60, 27], [72, 34], [90, 38]], y0 = 138;
  const floor = (v) => { if (v <= F[0][0]) return F[0][1]; for (let i = 1; i < F.length; i++) if (v <= F[i][0]) return lerp(F[i - 1][1], F[i][1], smooth(F[i - 1][0], F[i][0], v)); return F[F.length - 1][1]; };
  J(x, z, 190, (k, d, dx, dz) => { const side = Math.max(0, Math.abs(dx - noise2(dz / 40, 3) * 8) - (46 - 8 * smooth(0, 80, dz))), back = Math.max(0, dz - 78), wall = Math.min(62, 1.35 * Math.hypot(side, back) ** 1.04), low = dx > 0 && dz < 6 && dz > -46 ? 0.55 : 1; // седловина на изток към Мусала
    const crag = (ridged((x + dx) / 44, (z + dz) / 44, 2) - 0.5) * 14 * smooth(6, 40, wall), h = y0 + floor(dz) + wall * low + crag; H[k] = lerp(h, H[k], smooth(70, 122, Math.max(Math.abs(dx) * 1.05, dz > 0 ? dz * 0.86 : -dz * 0.9))); }); }
slump((k) => 2.3, 0.5); slump((k) => 2.3, 0.5);
const keep = (k) => { let v = 1; for (const [x, z, y] of TOPS) if (y > 180) v = Math.min(v, smooth(40, 110, Math.hypot(X(k) - x, Z(k) - z))); return v; };
for (let k = 0; k < N; k++) { H[k] = lerp(H[k], Math.min(H[k], V[k] + 2), smooth(0.05, 0.4, M[k]) * 0.85 * keep(k)); if (M[k] <= 0) H[k] = base[k]; else H[k] = lerp(base[k], H[k], smooth(0, 0.12, M[k])); }

{ // подножията: заоблени, накъдрени ридове с долчинки вместо голи конуси
  const S2 = blur(H, 2), S4 = blur(H, 4); for (let k = 0; k < N; k++) { const w = smooth(0.02, 0.3, M[k]) * (1 - smooth(50, 88, S2[k])); if (w <= 0) continue; const x = X(k), z = Z(k);
    const s = lerp(S4[k], S2[k], smooth(28, 60, S2[k])) + (ridged(x / 88 + 5, z / 88, 2) - 0.5) * 9 * smooth(16, 40, S2[k]) + noise2(x / 34, z / 34 + 6) * 3 * smooth(16, 34, S2[k]); H[k] = lerp(H[k], Math.min(s, V[k] + 2), w * 0.8); } }
const out = Buffer.alloc(N * 2); let hi = 0; for (let k = 0; k < N; k++) { const v = M[k] <= 0 ? real[k] : Math.max(1, Math.round(H[k] / HEIGHT_SCALE)); hi = Math.max(hi, v); out.writeInt16LE(clamp(v, -32768, 32767), k * 2); }
const file = here('../../shared/geodata.js'), s = fs.readFileSync(file, 'utf8'); fs.writeFileSync(file, s.replace(/DEM_B64 = '[^']*'/, () => `DEM_B64 = '${out.toString('base64')}'`));
const pv = process.argv.find((a) => a.startsWith('--preview='))?.slice(10); if (pv) fs.writeFileSync(pv, out);
console.log('най-висока точка', (hi * HEIGHT_SCALE).toFixed(0), 'м; клетки променени', M.reduce((n, v) => n + (v > 0), 0));
