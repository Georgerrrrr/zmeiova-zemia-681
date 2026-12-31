// Колизии и движение на локалния играч: терен, вода, ресурси, селища, постройки.
import { heightAt, waterAt, inBounds, boundaryDist, edgeWall, footAt, rockStops, caveUnder, nodesNear, NODE_TYPES, townColliders } from '../../shared/world.js';
import { PIECES } from '../../shared/data/pieces.js';
import { PLAYER_RADIUS as R, GRAVITY, SPEED } from '../../shared/constants.js';
import { state } from './state.js';

const CELL = 16, grid = new Map(), key = (x, z) => Math.floor(x / CELL) * 100003 + Math.floor(z / CELL);
for (const c of townColliders()) {
  const e = c.r ?? Math.hypot(c.w, c.d) / 2;
  c.base ??= heightAt(c.x, c.z); c.cos = Math.cos(c.rot || 0); c.sin = Math.sin(c.rot || 0);
  for (let x = Math.floor((c.x - e - 1) / CELL); x <= Math.floor((c.x + e + 1) / CELL); x++)
    for (let z = Math.floor((c.z - e - 1) / CELL); z <= Math.floor((c.z + e + 1) / CELL); z++) {
      const k = x * 100003 + z; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c);
    }
}
const NONE = [];
export const townNear = (x, z) => grid.get(key(x, z)) || NONE;

const l = { x: 0, z: 0 };
/** Световни → локални координати на постройка с ъгъл rot (three.js rotation.y). */
export function toLocal(px, pz, s, out = l) {
  const c = Math.cos(s.rot), n = Math.sin(s.rot), dx = px - s.x, dz = pz - s.z;
  out.x = dx * c - dz * n; out.z = dx * n + dz * c; return out;
}
export function toWorld(lx, lz, s) {
  const c = Math.cos(s.rot), n = Math.sin(s.rot);
  return { x: s.x + lx * c + lz * n, z: s.z - lx * n + lz * c };
}
const WALLS = new Set(['wall', 'halfwall', 'window', 'fence']), DOORS = new Set(['doorway', 'gate']);
const FLOORS = new Set(['floor', 'roof', 'stairs']), GHOSTLY = new Set(['campfire', 'torch', 'banner', 'bed']);

/** Височината на горната повърхност на постройка в локална точка, или -Infinity. */
function topOf(s, p, lx, lz) {
  const [w, h, d] = p.size;
  if (Math.abs(lx) > w / 2 + 0.15 || Math.abs(lz) > d / 2 + 0.15) return -Infinity;
  const k = Math.min(1, Math.max(0, 0.5 - lz / d));
  if (p.shape === 'stairs' || p.shape === 'roof') return s.y + h * k;   // ниско при +z, високо при -z
  return s.y + h;
}
let near = []; let nearT = 0, nx = 1e9, nz = 1e9;
export function structsNear(x, z) {
  const t = performance.now();
  if (t - nearT > 300 || Math.hypot(x - nx, z - nz) > 2) {
    near = []; nearT = t; nx = x; nz = z;
    for (const s of state.structs.values()) if (Math.abs(s.x - x) < 9 && Math.abs(s.z - z) < 9) near.push(s);
  }
  return near;
}
/** Горната повърхност на скала или жила над точка (x, z): ниска заоблена гърбица; -Infinity извън нея. */
export function rockTop(n, x, z) { const s = n.scale || 1, d = Math.hypot(x - n.x, z - n.z) / (1.15 * s); return d >= 1 ? -Infinity : n.y + s * (0.22 + 0.95 * Math.sqrt(1 - d * d)); }
const isRock = (n) => NODE_TYPES[n.type].tool === 'pickaxe' && NODE_TYPES[n.type].radius && !state.nodesDown.has(n.id);
/** Най-високата опора под краката (терен, под, покрив, ниска стена), не по-висока от y+step. */
export function groundAt(x, z, y = Infinity, step = 0.55) {
  let g = footAt(x, z, y);
  for (const s of structsNear(x, z)) {
    const p = PIECES[s.piece]; if (!p || GHOSTLY.has(p.shape) || DOORS.has(p.shape)) continue;
    toLocal(x, z, s); const t = topOf(s, p, l.x, l.z);
    if (t > g && t <= y + step) g = t;
  }
  for (const n of nodesNear(x, z, 2.6)) if (isRock(n)) { const t = rockTop(n, x, z); if (t > g && t <= y + step) g = t; }
  for (const c of townNear(x, z)) {
    if (!c.h || c.base + c.h > y + step) continue;
    if (inTown(c, x, z, 0)) g = Math.max(g, c.base + c.h);
  }
  return g;
}
function inTown(c, x, z, r) {
  const dx = x - c.x, dz = z - c.z;
  if (c.r != null) return dx * dx + dz * dz < (c.r + r) ** 2;
  const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
  return Math.abs(lx) < c.w / 2 + r && Math.abs(lz) < c.d / 2 + r;
}
const pushCircle = (p, x, z, r) => {
  const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), m = r + R;
  if (d < m && d > 1e-5) { p.x = x + dx / d * m; p.z = z + dz / d * m; }
};
/** Изтласква от правоъгълник (център в локални cx, половини hw/hd). */
function pushBox(p, s, cx, hw, hd) {
  toLocal(p.x, p.z, s); const lx = l.x - cx, lz = l.z;
  const ox = hw + R - Math.abs(lx), oz = hd + R - Math.abs(lz);
  if (ox <= 0 || oz <= 0) return;
  const nlx = ox < oz ? cx + Math.sign(lx || 1) * (hw + R) : l.x, nlz = ox < oz ? l.z : Math.sign(lz || 1) * (hd + R);
  const w = toWorld(nlx, nlz, s); p.x = w.x; p.z = w.z;
}
const box = { x: 0, z: 0, rot: 0 };
function collide(p) {
  for (const n of nodesNear(p.x, p.z, 4)) {
    const t = NODE_TYPES[n.type]; if (!t.radius || state.nodesDown.has(n.id)) continue;
    if (t.tool === 'pickaxe') { const r = t.radius * (n.scale || 1), d = Math.hypot(p.x - n.x, p.z - n.z) || 1, k = Math.min(1, r / d); if (p.y >= rockTop(n, n.x + (p.x - n.x) * k, n.z + (p.z - n.z) * k) - 0.55) continue; }
    if (p.y < n.y + 3) pushCircle(p, n.x, n.z, t.radius * (n.scale || 1));
  }
  for (const c of townNear(p.x, p.z)) {
    if (c.h && p.y >= c.base + c.h - 0.55 || p.y + 1.7 <= c.low) continue;
    if (c.r != null) pushCircle(p, c.x, c.z, c.r);
    else { box.x = c.x; box.z = c.z; box.rot = c.rot || 0; pushBox(p, box, 0, c.w / 2, c.d / 2); }
  }
  for (const s of structsNear(p.x, p.z)) {
    const d = PIECES[s.piece]; if (!d || GHOSTLY.has(d.shape) || FLOORS.has(d.shape)) {
      // под над главата не пречи; дебелината на пода се изкачва със step
      continue;
    }
    const [w, h, dep] = d.size;
    if (p.y >= s.y + h - 0.5 || p.y + 1.7 <= s.y) continue;
    if (DOORS.has(d.shape)) {
      const gap = Math.min(0.62, w * 0.36);
      if (d.fn === 'door' && !s.open) pushBox(p, s, 0, w / 2, Math.max(dep / 2, 0.1));
      else { const hw = (w / 2 - gap) / 2; pushBox(p, s, -(gap + hw), hw, 0.1); pushBox(p, s, gap + hw, hw, 0.1); }
    } else pushBox(p, s, 0, w / 2, dep / 2);
  }
}

/** Крайният бряг спира само навън: който вече е горе, може да слезе. */
const blocked = (b, x, z) => edgeWall(x, z) && boundaryDist(x, z) < boundaryDist(b.x, b.z) || rockStops(x, z, b.y) && !rockStops(b.x, b.z, b.y); // и стените на пещерата
const probe = { x: 0, y: 0, z: 0 };
/**
 * Една стъпка. b: {x,y,z,vy,grounded,swimming}; vx,vz желана скорост (м/с).
 */
export function step(b, vx, vz, dt) {
  const len = Math.hypot(vx, vz) * dt, n = Math.max(1, Math.ceil(len / 0.35)), sx = vx * dt / n, sz = vz * dt / n;
  for (let i = 0; i < n; i++) {
    probe.x = b.x + sx; probe.y = b.y; probe.z = b.z + sz;
    collide(probe); collide(probe);
    if (!inBounds(probe.x, probe.z)) break;
    if (blocked(b, probe.x, probe.z)) { if (!blocked(b, probe.x, b.z)) probe.z = b.z; else if (!blocked(b, b.x, probe.z)) probe.x = b.x; else break; } // край отвесния бряг се върви покрай него
    const moved = Math.hypot(probe.x - b.x, probe.z - b.z);
    if (b.grounded && moved > 1e-4) {
      const rise = groundAt(probe.x, probe.z, b.y) - b.y;
      if (rise > 0.02 && rise / moved > 1.45 && footAt(probe.x, probe.z, b.y) > b.y + 0.02 && rise < 0.5 + moved * 3 && rise > 0.3 * moved) {
        // твърде стръмно: плъзга се покрай склона
        const t = groundAt(probe.x, b.z, b.y) - b.y < rise * 0.6 ? 'x' : groundAt(b.x, probe.z, b.y) - b.y < rise * 0.6 ? 'z' : null;
        if (t === 'x') probe.z = b.z; else if (t === 'z') probe.x = b.x; else break;
      }
    }
    b.x = probe.x; b.z = probe.z;
    if (b.grounded) b.y = Math.max(groundAt(b.x, b.z, b.y), b.y - 0.5);
  }
  const g = groundAt(b.x, b.z, b.y), w = waterAt(b.x, b.z);
  const swimY = w - 1.25;
  if (w > -1e6 && swimY > g && b.y <= swimY + 0.1) {
    b.swimming = true; b.grounded = false; b.vy = 0;
    const low = Math.min(g + 0.35, swimY);
    if (b.lift || b.under) b.y = Math.max(low, Math.min(swimY, b.y + (b.lift || 0) * SPEED.swim * dt)); else b.y += (swimY - b.y) * Math.min(1, dt * 8);
    b.under = b.y < swimY - (b.under ? 0.12 : 0.3) || (b.lift < 0 && b.y < swimY - 0.02);
    return;
  }
  b.under = false;
  b.swimming = false;
  if (b.grounded && b.vy <= 0 && b.y - g < 0.5) { b.y = g; b.vy = 0; return; }
  b.vy -= GRAVITY * dt; b.y += b.vy * dt; b.grounded = false; if (b.vy > 0) { const c = caveUnder(b.x, b.z); if (c && b.y < c.roof && b.y > c.roof - 1.9) { b.y = Math.max(g, c.roof - 1.9); b.vy = 0; } } // главата опира в тавана
  if (b.y <= g) { b.y = g; b.vy = 0; b.grounded = true; }
}
