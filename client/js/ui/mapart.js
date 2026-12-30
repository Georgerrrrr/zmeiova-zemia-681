// Рисува релефната карта (DEM, море, реки) в платно, което ползват голямата карта и миникартата.
import { RIVER_PATHS, isSea, regionAt } from '../../../shared/world.js';
import { POIS } from '../../../shared/geo.js';
import * as GD from '../../shared/geodata.js';
import { store } from './dom.js';
export const { GEO, BORDER } = GD;
/** Реките, както наистина текат в света (светът ги отклонява около планините), разредени за рисуване. */
export const RIVERS = RIVER_PATHS.map((r) => { const points = []; let l = null; r.p.forEach((q, i) => { if (!l || i === r.p.length - 1 || Math.hypot(q[0] - l[0], q[1] - l[1]) > 14) points.push(l = q); }); return { id: r.id, name: r.name, width: r.width, points }; });
const { nx, nz, width: W, depth: D } = GEO;
export const SCALE = 0.25; // px на метър в основната картина
export const MW = Math.round(W * SCALE), MH = Math.round(D * SCALE);
export const toMap = (x, z) => [(x + W / 2) * SCALE, (z + D / 2) * SCALE];
let art = null, sea = null, building = null;
/** Само морето, прозрачно другаде: слага се над мъглата и земите, та брегът да ги реже. */
export const seaArt = () => sea;

export function borderPath(ctx, f = toMap) { ctx.beginPath(); for (let i = 0; i < BORDER.length; i++) { const [x, y] = f(BORDER[i][0], BORDER[i][1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.closePath(); }
export function riverPaths(ctx, f, k, min = 1) { ctx.lineJoin = ctx.lineCap = 'round'; for (const r of RIVERS) { ctx.lineWidth = Math.max(min, r.width * k); ctx.beginPath(); r.points.forEach((p, i) => { const [x, y] = f(p[0], p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke(); } }

// Цветове по височина в релефа на играта (планините са преувеличени, виж tools/geo/sculpt.mjs): равнина, хълм, гора, било, сняг
const RAMP = [[0, 142, 152, 88], [120, 156, 160, 92], [260, 178, 168, 98], [490, 150, 146, 82], [1000, 104, 122, 66], [1750, 86, 104, 62], [2700, 104, 108, 72], [3400, 146, 134, 110], [4300, 214, 210, 202], [5500, 250, 250, 250]];
function ramp(e, o) { let i = 1; while (i < RAMP.length - 1 && e > RAMP[i][0]) i++; const a = RAMP[i - 1], b = RAMP[i], k = Math.max(0, Math.min(1, (e - a[0]) / (b[0] - a[0]))); o[0] = a[1] + (b[1] - a[1]) * k; o[1] = a[2] + (b[2] - a[2]) * k; o[2] = a[3] + (b[3] - a[3]) * k; }

/** Строи картината на порции, за да не засича кадърът. → Promise<canvas> */
export function mapArt() {
  if (art) return Promise.resolve(art);
  return building ||= (async () => {
    const raw = atob(GD.DEM_B64), n = nx * nz, dem = new Float32Array(n);
    for (let i = 0; i < n; i++) { let v = raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8); if (v > 32767) v -= 65536; dem[i] = v; }
    const c = document.createElement('canvas'); c.width = MW; c.height = MH; const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.fillRect(0, 0, MW, MH); g.filter = 'blur(1.2px)'; g.fillStyle = '#f00'; borderPath(g); g.fill(); g.filter = 'none';
    // Очертанието BORDER служи само за сметка къде е брегът. Днешни граници на картата няма: релефът е еднакъв навсякъде.
    const img = g.getImageData(0, 0, MW, MH), px = img.data, wet = new ImageData(MW, MH), wp = wet.data, o = [0, 0, 0], kx = (nx - 1) / (MW - 1), kz = (nz - 1) / (MH - 1);
    const at = (fx, fz) => { const x = Math.min(nx - 2, fx | 0), z = Math.min(nz - 2, fz | 0), a = fx - x, b = fz - z, i = z * nx + x; return (dem[i] * (1 - a) + dem[i + 1] * a) * (1 - b) + (dem[i + nx] * (1 - a) + dem[i + nx + 1] * a) * b; };
    const rim = toMap(Math.max(...BORDER.map((p) => p[0])), 0)[0] - 4; // източно от последната суша е само море
    let t = performance.now(), slice = 9; // на бавен компютър кадърът е дълъг: порцията расте с него, иначе картата се чака с десетки секунди
    for (let y = 0; y < MH; y++) {
      for (let x = 0; x < MW; x++) {
        const i = (y * MW + x) * 4, fx = x * kx, fz = y * kz, e = at(fx, fz), inside = px[i] / 255, east = x > MW * 0.72;
        const gr = ((x * 7919 + y * 104729 + x * y * 31) % 17 - 8) * 0.5;
        if (east && inside < 0.5 && (e <= 0 || x > rim)) { // море: спокойно, с плитчини край брега
          const d = Math.max(-1, e > 0 ? -1 : e / 80); px[i] = 58 + d * 22; px[i + 1] = 92 + d * 27; px[i + 2] = 104 + d * 25; wp[i] = px[i]; wp[i + 1] = px[i + 1]; wp[i + 2] = px[i + 2]; wp[i + 3] = 255;
        } else {
          const dx = at(Math.min(nx - 1, fx + 0.7), fz) - at(Math.max(0, fx - 0.7), fz), dz = at(fx, Math.min(nz - 1, fz + 0.7)) - at(fx, Math.max(0, fz - 0.7));
          const s = Math.max(0.5, Math.min(1.45, 1 - (dx * 0.8 + dz) * 0.0011)); ramp(e, o);
          px[i] = o[0] * s + gr; px[i + 1] = o[1] * s + gr; px[i + 2] = o[2] * s + gr;
        }
        px[i + 3] = 255;
      }
      if (performance.now() - t > slice) { const w = performance.now(); await new Promise((r) => setTimeout(r)); t = performance.now(); slice = Math.min(120, Math.max(9, (t - w) * 0.7)); }
    }
    g.putImageData(img, 0, 0);
    { const [x, y] = toMap(POIS.rila_lakes.x, POIS.rila_lakes.z), r = 46, c2 = document.createElement('canvas'); c2.width = c2.height = r * 2; const q = c2.getContext('2d'); q.filter = 'blur(12px)'; q.drawImage(c, x - r, y - r, r * 2, r * 2, 0, 0, r * 2, r * 2); q.filter = 'none'; q.globalCompositeOperation = 'destination-in'; const m = q.createRadialGradient(r, r, r * 0.6, r, r, r); m.addColorStop(0, '#000'); m.addColorStop(1, '#0000'); q.fillStyle = m; q.fillRect(0, 0, r * 2, r * 2); g.drawImage(c2, x - r, y - r); } // изравненото около езерата да не личи като кутия
    g.strokeStyle = '#5a8a9a'; riverPaths(g, toMap, SCALE, 1.1);
    sea = document.createElement('canvas'); sea.width = MW; sea.height = MH; sea.getContext('2d').putImageData(wet, 0, 0);
    return art = c;
  })();
}

// ---------- мъгла на войната: земите се разкриват на парчета ----------
// Всяка област е разделена на 3–8 парчета с неправилни граници. Пази се битова карта на клетките (80 м), а не номера на парчета: така промяна в деленето не губи видяното.
const CELL = 80, CX = Math.ceil(W / CELL), CZ = Math.ceil(D / CELL), N = CX * CZ, NEAR = 85;
const cellX = (i) => (i % CX + 0.5) * CELL - W / 2, cellZ = (i) => ((i / CX | 0) + 0.5) * CELL - D / 2;
const inside = (x, z) => { let c = false; for (let i = 0, j = BORDER.length - 1; i < BORDER.length; j = i++) { const [ax, az] = BORDER[i], [bx, bz] = BORDER[j]; if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c; } return c; };
let parts = null, seen = null, shown = null, seenKey = '', onChange = null, from = null, to = null, fog = null, fogK = -1;
/** → { of: клетка → парче, list: [{ region, cells }] }; еднакво за всички играчи. */
function build() {
  if (parts) return parts;
  const land = new Uint8Array(N), by = {}, of = new Int16Array(N).fill(-1), list = [];
  for (let i = 0; i < N; i++) if (inside(cellX(i), cellZ(i))) { if (isSea(cellX(i), cellZ(i))) continue; const r = regionAt(cellX(i), cellZ(i)); land[i] = 1; (by[r] ||= []).push(i); }
  for (const region of Object.keys(by).sort()) {
    const C = by[region], n = Math.min(8, Math.max(3, Math.round(C.length / 26))), d2 = (a, b) => (cellX(a) - b[0]) ** 2 + (cellZ(a) - b[1]) ** 2;
    let S = [[cellX(C[0]), cellZ(C[0])]]; while (S.length < n) { let best = C[0], bd = -1; for (const c of C) { const d = Math.min(...S.map((s) => d2(c, s))); if (d > bd) { bd = d; best = c; } } S.push([cellX(best), cellZ(best)]); }
    let G = []; for (let k = 0; k < 6; k++) { G = S.map(() => []); for (const c of C) { let b = 0; for (let i = 1; i < S.length; i++) if (d2(c, S[i]) < d2(c, S[b])) b = i; G[b].push(c); } S = G.map((g, i) => (g.length ? [g.reduce((a, c) => a + cellX(c), 0) / g.length, g.reduce((a, c) => a + cellZ(c), 0) / g.length] : S[i])); }
    for (const g of G) if (g.length) { for (const c of g) of[c] = list.length; list.push({ region, cells: g }); }
  }
  // откъснатите клетки се вливат в съседите: без самотни петънца
  const move = (i, b) => { const a = list[of[i]].cells; a.splice(a.indexOf(i), 1); list[b].cells.push(i); of[i] = b; };
  for (let k = 0; k < 4; k++) for (let i = 0; i < N; i++) if (of[i] >= 0) { const c = {}; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const x = i % CX + dx, z = (i / CX | 0) + dz, o = x < 0 || z < 0 || x >= CX || z >= CZ ? -1 : of[z * CX + x]; if (o >= 0) c[o] = (c[o] || 0) + 1; } const b = Object.keys(c).sort((p, q) => c[q] - c[p])[0]; if (b != null && +b !== of[i] && (c[of[i]] || 0) < 3 && list[of[i]].cells.length > 1) move(i, +b); }
  // брегът и ивицата край границата следват най-близкото парче
  const own = of.slice(); for (let i = 0; i < N; i++) if (own[i] < 0) { let b = -1, bd = 9; for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const x = i % CX + dx, z = (i / CX | 0) + dz; if (x < 0 || z < 0 || x >= CX || z >= CZ) continue; const o = own[z * CX + x], d = dx * dx + dz * dz; if (o >= 0 && d < bd) { bd = d; b = o; } } of[i] = b; if (b >= 0) list[b].cells.push(i); }
  return parts = { of, list };
}
const pack = (a) => { let s = ''; for (let i = 0; i < N; i += 8) { let b = 0; for (let k = 0; k < 8; k++) if (a[i + k]) b |= 1 << k; s += String.fromCharCode(b); } return btoa(s); };
/** Чете битовия низ, както и стария запис от нули и единици. */
function unpack(str) {
  const a = new Uint8Array(N); if (typeof str !== 'string' || !str) return a;
  if (str.length === N && /^[01]+$/.test(str)) { for (let i = 0; i < N; i++) a[i] = +str[i]; for (const p of build().list) if (p.cells.filter((c) => a[c]).length >= p.cells.length * 0.25) for (const c of p.cells) a[c] = 1; return a; }
  try { const s = atob(str); for (let i = 0; i < N; i++) a[i] = (s.charCodeAt(i >> 3) >> (i & 7)) & 1; } catch { /* развален запис: започва се отначало */ } return a;
}
const changed = () => { if (seenKey) store.set('seen.' + seenKey, pack(seen)); onChange?.(pack(seen)); };
const merge = (b) => { let ch = false; for (let i = 0; i < N; i++) if (b[i] && !seen[i]) { seen[i] = 1; ch = true; } return ch; };
/** Вика се с низа за запис при всяко ново парче. */
export const onSeenChange = (fn) => { onChange = fn; };
export const exportSeen = () => (seen ? pack(seen) : '');
/** Обединява записа с вече видяното. → true, ако има нещо ново. */
export function importSeen(str) { if (!seen) return false; const ch = merge(unpack(str)); if (ch) changed(); return ch; }
export function loadSeen(charId, saved) {
  seenKey = charId; const mine = store.get('seen.' + charId, ''), was = store.get('shown.' + charId, null); seen = unpack(mine); merge(unpack(saved));
  shown = was != null ? unpack(was) : mine || saved ? seen.slice() : new Uint8Array(N); from = to = null; fogK = -1; changed();
}
/** Героят стъпи на (x, z). → null или { region, n, of }: новото парче и колко от областта вече са открити. */
export function reveal(x, z) {
  if (!seen || Math.abs(x) > W / 2 || Math.abs(z) > D / 2) return null; const P = build(); let hit = null;
  for (const [dx, dz] of [[NEAR, 0], [-NEAR, 0], [0, NEAR], [0, -NEAR], [0, 0]]) { const i = Math.floor((z + dz + D / 2) / CELL) * CX + Math.floor((x + dx + W / 2) / CELL), p = P.list[P.of[i]]; if (p && p.cells.some((c) => !seen[c])) { for (const c of p.cells) seen[c] = 1; hit = p; } }
  if (!hit) return null; changed(); const all = P.list.filter((p) => p.region === hit.region); return { region: hit.region, n: all.filter((p) => p.cells.every((c) => seen[c])).length, of: all.length };
}
export function revealAll() { if (seen && seen.some((v) => !v)) { seen.fill(1); changed(); } }
export const isSeen = (x, z) => !!seen?.[Math.floor((z + D / 2) / CELL) * CX + Math.floor((x + W / 2) / CELL)];

// Рисуване: клетките се огъват с шум, та ръбът да е като облак, а не като решетка.
const FW = 400, FH = Math.round(FW * D / W); let warp = null, tone = null, puff = null, img = null;
const hash = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1 + 3) * 0.29 + noise(x * 4.3 + 1, y * 4.3 + 9) * 0.16;
// Отвъд света мъглата се отдръпва на неравно разстояние от видяното, та ръбът ѝ да не чертае край или граница.
let beyond = null;
function wide(a) {
  if (!beyond) { const { of } = build(); beyond = new Int32Array(N).fill(-1); for (let i = 0; i < N; i++) if (of[i] < 0) { const x0 = i % CX, z0 = i / CX | 0, m = 2 + noise(x0 * 0.16 + 9, z0 * 0.16 + 4) * 9; let bd = m * m; for (let z = Math.max(0, z0 - 11); z <= Math.min(CZ - 1, z0 + 11); z++) for (let x = Math.max(0, x0 - 11); x <= Math.min(CX - 1, x0 + 11); x++) { const d = (x - x0) ** 2 + (z - z0) ** 2; if (d < bd && of[z * CX + x] >= 0) { bd = d; beyond[i] = z * CX + x; } } } }
  return a.map((v, i) => (beyond[i] < 0 ? v : a[beyond[i]]));
}
function field(q) { const a = wide(q), o = new Float32Array(FW * FH), at = (x, z) => a[Math.max(0, Math.min(CZ - 1, z)) * CX + Math.max(0, Math.min(CX - 1, x))]; for (let i = 0; i < o.length; i++) { const u = warp[i * 2], v = warp[i * 2 + 1], x = Math.floor(u), z = Math.floor(v), p = u - x, q = v - z; o[i] = (at(x, z) * (1 - p) + at(x + 1, z) * p) * (1 - q) + (at(x, z + 1) * (1 - p) + at(x + 1, z + 1) * p) * q; } return o; }
/** Има ли нови земи, които картата още не е показала; маркира ги като показани. */
export function takeFresh() { if (!seen) return false; const ch = seen.some((v, i) => v && !shown[i]), old = shown; shown = seen.slice(); if (seenKey) store.set('shown.' + seenKey, pack(shown)); prep(); from = ch ? field(old) : null; to = field(seen); fogK = -1; return ch; }
function prep() {
  if (warp) return; warp = new Float32Array(FW * FH * 2); tone = new Float32Array(FW * FH); puff = new Float32Array(FW * FH); const kx = W / CELL / FW, kz = D / CELL / FH;
  for (let y = 0, i = 0; y < FH; y++) for (let x = 0; x < FW; x++, i++) { warp[i * 2] = x * kx - 0.5 + (fbm(x * 0.05, y * 0.05) - 0.5) * 4.6; warp[i * 2 + 1] = y * kz - 0.5 + (fbm(x * 0.05 + 40, y * 0.05 + 17) - 0.5) * 4.6; const q = fbm(x * 0.018 + 5, y * 0.03 + 60), b = (s, o) => 1 - Math.abs(noise(x * s + q * 3 + o, y * s * 1.5 + q * 3) * 2 - 1); tone[i] = b(0.035, 2) * 0.5 + b(0.08, 30) * 0.3 + b(0.17, 70) * 0.2; puff[i] = noise(x * 0.09 + 3, y * 0.09 + 80); }
}
/** Облаците над неоткритото. k: 0..1 = колко се е разсеяла мъглата над новото. */
export function fogArt(k = 1) {
  if (!to) takeFresh(); if (!fog) { fog = document.createElement('canvas'); fog.width = FW; fog.height = FH; img = fog.getContext('2d').createImageData(FW, FH); } if (!to || k === fogK) return fog; fogK = k; const px = img.data;
  for (let i = 0; i < to.length; i++) {
    let v = to[i]; if (from && k < 1) { const q = Math.max(0, Math.min(1, k * 1.9 - puff[i] * 0.9)); v = from[i] + (v - from[i]) * q * q * (3 - 2 * q); }
    const a = Math.max(0, Math.min(1, (v - 0.3) / 0.4)), al = 1 - a * a * (3 - 2 * a), rim = al * (1 - al) * 4, l = 0.68 + tone[i] * 0.52 + rim * 0.2, j = i * 4;
    px[j] = 132 * l; px[j + 1] = 119 * l; px[j + 2] = 95 * l; px[j + 3] = al * 236;
  }
  fog.getContext('2d').putImageData(img, 0, 0); return fog;
}
