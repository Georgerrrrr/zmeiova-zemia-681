// Какво стърчи от земята по пътя на змея: корони и дънери на дърветата, къщи, стени, кули, ребра. Само за летенето; пеша важат обикновените колизии.
import { NODE_TYPES, heightAt, nodesNear, townColliders } from './world.js';

/** Полуширина на короната, височина и дали се стеснява нагоре (иглолистните), при мащаб 1; следват моделите в client/js/render/world-flora.js. */
const TREE = { tree_oak: [4.1, 9.5, 0], tree_beech: [3.6, 12, 0], tree_birch: [2.2, 10, 0], tree_pine: [2.9, 12.5, 1], tree_spruce: [3.3, 14.5, 1], tree_dead: [0.8, 7, 0] };
const C = 24, grid = new Map(), key = (x, z) => Math.floor(x / C) * 4096 + Math.floor(z / C); let ready = false;
function build() {
  ready = true; for (const c of townColliders()) {
    if (c.h < 1.6) continue; const base = c.base ?? heightAt(c.x, c.z), e = (c.r ?? Math.hypot(c.w, c.d) / 2) + 1, o = { x: c.x, z: c.z, r: c.r, w: (c.w || 0) / 2, d: (c.d || 0) / 2, c: Math.cos(c.rot || 0), s: Math.sin(c.rot || 0), y0: c.low ?? -1e9, y1: base + c.h, tree: false, kon: 0 };
    for (let i = Math.floor((c.x - e) / C); i <= Math.floor((c.x + e) / C); i++) for (let j = Math.floor((c.z - e) / C); j <= Math.floor((c.z + e) / C); j++) { const k = i * 4096 + j; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(o); }
  }
}
const cache = new Map();
/** Препятствията в кръг r, които стигат поне до височина y. down: отсечените дървета (Map или Set по id). */
export function prechki(x, z, r, y = -1e9, down = null) {
  if (!ready) build(); const out = [], seen = new Set();
  for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) for (const o of grid.get(i * 4096 + j) || []) if (o.y1 > y && !seen.has(o)) { seen.add(o); out.push(o); }
  for (const n of nodesNear(x, z, r + 4)) {
    const T = TREE[n.type]; if (!T || n.y + T[1] * n.scale <= y || down?.has(n.id)) continue; let p = cache.get(n.id);
    if (!p) { const h = T[1] * n.scale, y0 = n.y + h * 0.32; if (cache.size > 6000) cache.clear(); cache.set(n.id, p = [{ x: n.x, z: n.z, r: T[0] * n.scale, y0, y1: n.y + h, tree: true, kon: T[2] }, { x: n.x, z: n.z, r: NODE_TYPES[n.type].radius * n.scale, y0: -1e9, y1: y0, tree: false, stvol: true, kon: 0 }]); }
    out.push(p[0]); if (p[1].y1 > y) out.push(p[1]);
  }
  return out;
}
/** Разстояние от точка до препятствието на тази височина (под 0 е вътре); посоката навън се пише в n. */
export function doKraya(o, x, y, z, n) {
  if (o.r !== undefined) {
    const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), u = Math.min(1, Math.max(0, (y - o.y0) / (o.y1 - o.y0))), r = !o.tree ? o.r : o.kon ? o.r * (1 - 0.8 * u) : o.r * Math.sqrt(Math.max(0.12, 1 - Math.max(0, 2 * u - 1) ** 2));
    if (d > 1e-4) { n.x = dx / d; n.z = dz / d; } else { n.x = 1; n.z = 0; } return d - r;
  }
  const dx = x - o.x, dz = z - o.z, lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c, ax = Math.abs(lx) - o.w, az = Math.abs(lz) - o.d; let nx, nz, k;
  if (ax > 0 && az > 0) { k = Math.hypot(ax, az); nx = Math.sign(lx) * ax / k; nz = Math.sign(lz) * az / k; } else if (ax > az) { k = ax; nx = Math.sign(lx) || 1; nz = 0; } else { k = az; nx = 0; nz = Math.sign(lz) || 1; }
  n.x = nx * o.c + nz * o.s; n.z = -nx * o.s + nz * o.c; return k;
}
