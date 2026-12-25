// Рисува релефната карта на България (DEM, реки, граница) в платно, което ползват голямата карта и миникартата.
import { RIVER_PATHS } from '../../../shared/world.js';
import * as GD from '../../shared/geodata.js';
import { store } from './dom.js';
export const { GEO, BORDER } = GD;
/** Реките, както наистина текат в света (светът ги отклонява около планините), разредени за рисуване. */
export const RIVERS = RIVER_PATHS.map((r) => { const points = []; let l = null; r.p.forEach((q, i) => { if (!l || i === r.p.length - 1 || Math.hypot(q[0] - l[0], q[1] - l[1]) > 14) points.push(l = q); }); return { id: r.id, name: r.name, width: r.width, points }; });
const { nx, nz, width: W, depth: D } = GEO;
export const SCALE = 0.25; // px на метър в основната картина
export const MW = Math.round(W * SCALE), MH = Math.round(D * SCALE);
export const toMap = (x, z) => [(x + W / 2) * SCALE, (z + D / 2) * SCALE];
let art = null, building = null;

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
    const img = g.getImageData(0, 0, MW, MH), px = img.data, o = [0, 0, 0], kx = (nx - 1) / (MW - 1), kz = (nz - 1) / (MH - 1);
    const at = (fx, fz) => { const x = Math.min(nx - 2, fx | 0), z = Math.min(nz - 2, fz | 0), a = fx - x, b = fz - z, i = z * nx + x; return (dem[i] * (1 - a) + dem[i + 1] * a) * (1 - b) + (dem[i + nx] * (1 - a) + dem[i + nx + 1] * a) * b; };
    let t = performance.now();
    for (let y = 0; y < MH; y++) {
      for (let x = 0; x < MW; x++) {
        const i = (y * MW + x) * 4, fx = x * kx, fz = y * kz, e = at(fx, fz), inside = px[i] / 255, east = x > MW * 0.72;
        const gr = ((x * 7919 + y * 104729 + x * y * 31) % 17 - 8) * 0.5;
        if (e <= 0 && east && inside < 0.5) { // море: хоризонтални щрихи и плитчини край брега
          const d = Math.max(-1, e / 80), w = Math.sin(y * 0.55 + Math.sin(x * 0.05) * 1.6) > 0.93 ? 9 : 0;
          px[i] = 74 + d * 30 + w + gr; px[i + 1] = 118 + d * 34 + w + gr; px[i + 2] = 132 + d * 30 + w + gr;
        } else {
          const dx = at(Math.min(nx - 1, fx + 0.7), fz) - at(Math.max(0, fx - 0.7), fz), dz = at(fx, Math.min(nz - 1, fz + 0.7)) - at(fx, Math.max(0, fz - 0.7));
          const s = Math.max(0.5, Math.min(1.45, 1 - (dx * 0.8 + dz) * 0.0011)); ramp(e, o);
          const l = (o[0] + o[1] + o[2]) / 3 * 0.35 + 118, out = 1 - inside; // чуждите земи избледняват в пергамент
          px[i] = (o[0] * inside + (l * 1.02) * out) * s + gr; px[i + 1] = (o[1] * inside + (l * 0.88) * out) * s + gr; px[i + 2] = (o[2] * inside + (l * 0.66) * out) * s + gr;
        }
        px[i + 3] = 255;
      }
      if (performance.now() - t > 9) { await new Promise((r) => setTimeout(r)); t = performance.now(); }
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = '#4d86a0'; riverPaths(g, toMap, SCALE, 1.1);
    return art = c;
  })();
}

// ---------- проучени места (мъгла) ----------
const CELL = 80, CX = Math.ceil(W / CELL), CZ = Math.ceil(D / CELL);
let seen = null, seenKey = '', fog = null, fogDirty = true, lastSave = 0;
export function loadSeen(charId) { seenKey = 'seen.' + charId; const s = store.get(seenKey, ''); seen = new Uint8Array(CX * CZ); for (let i = 0; i < s.length && i < seen.length; i++) seen[i] = s.charCodeAt(i) === 49 ? 1 : 0; fogDirty = true; }
export function reveal(x, z, r = 170) {
  if (!seen) return; let ch = false;
  for (let j = Math.max(0, Math.floor((z - r + D / 2) / CELL)); j <= Math.min(CZ - 1, (z + r + D / 2) / CELL); j++) for (let i = Math.max(0, Math.floor((x - r + W / 2) / CELL)); i <= Math.min(CX - 1, (x + r + W / 2) / CELL); i++) {
    const k = j * CX + i; if (!seen[k] && Math.hypot((i + 0.5) * CELL - W / 2 - x, (j + 0.5) * CELL - D / 2 - z) < r) { seen[k] = 1; ch = true; }
  }
  if (ch) { fogDirty = true; const t = performance.now(); if (t - lastSave > 5000) { lastSave = t; store.set(seenKey, [...seen].join('')); } }
}
export const isSeen = (x, z) => !!seen?.[Math.floor((z + D / 2) / CELL) * CX + Math.floor((x + W / 2) / CELL)];
export function fogArt() {
  if (!fog) { fog = document.createElement('canvas'); fog.width = CX * 6; fog.height = CZ * 6; fogDirty = true; }
  if (fogDirty && seen) {
    fogDirty = false; const g = fog.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, fog.width, fog.height); g.fillStyle = 'rgba(84,62,36,.46)'; g.fillRect(0, 0, fog.width, fog.height);
    g.globalCompositeOperation = 'destination-out';
    for (let j = 0; j < CZ; j++) for (let i = 0; i < CX; i++) if (seen[j * CX + i]) { const x = i * 6 + 3, y = j * 6 + 3, r = g.createRadialGradient(x, y, 1, x, y, 11); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(x - 11, y - 11, 22, 22); }
  }
  return fog;
}
