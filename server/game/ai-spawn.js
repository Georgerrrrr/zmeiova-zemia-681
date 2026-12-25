// Разполагане на популацията: глутници по области и места, детерминирано от WORLD_SEED.
import { WORLD_SEED, WORLD_W, WORLD_D } from '../../shared/constants.js';

const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const GRID = 20;

/** → [{def, level, x, z, pack, leader}] */
export function planSpawns({ MOBS, POIS, regionAt, isWalkable, inSafeZone }) {
  const rnd = mulberry(WORLD_SEED ^ 0x681);
  const pois = Object.values(POIS), cities = pois.filter((p) => p.kind === 'city');
  const start = cities.find((c) => c.start) || cities[0] || { x: 0, z: 0, radius: 60 };
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  // проходими клетки по области
  const cells = {};
  for (let x = -WORLD_W / 2 + GRID / 2; x < WORLD_W / 2; x += GRID) for (let z = -WORLD_D / 2 + GRID / 2; z < WORLD_D / 2; z += GRID) {
    if (!isWalkable(x, z) || inSafeZone(x, z)) continue;
    if (cities.some((c) => Math.hypot(c.x - x, c.z - z) < c.radius + 22)) continue;
    if (pois.some((p) => p.kind === 'altar' && Math.hypot(p.x - x, p.z - z) < p.radius + 25)) continue;
    (cells[regionAt(x, z)] ||= []).push({ x, z, d: Math.hypot(x - start.x, z - start.z) });
  }
  const out = [], centers = [];
  let pack = 0;
  const near = (x, z, r, region) => {
    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * r, nx = x + Math.sin(a) * d, nz = z + Math.cos(a) * d;
      if (isWalkable(nx, nz) && !inSafeZone(nx, nz) && (!region || regionAt(nx, nz) === region)) return { x: nx, z: nz };
    }
    return null;
  };
  for (const def of Object.values(MOBS)) {
    if (def.boss || def.behavior === 'escort' || !(def.count > 0)) continue;
    const at = (def.poi || []).map((id) => POIS[id]).filter(Boolean);
    const regions = (def.regions || []).filter((r) => cells[r]?.length);
    if (!at.length && !regions.length) continue;
    let left = def.count, turn = 0, tries = 0;
    while (left > 0 && tries++ < def.count * 4) {
      const [pa, pb] = def.pack || [1, 1], n = Math.min(left, Math.max(1, int(pa, pb)));
      let region = null;
      let level = int(def.level[0], def.level[1]), c = null, spread = 3 + n * 1.3;
      if (at.length) { const p = at[turn++ % at.length]; c = near(p.x, p.z, p.radius * 0.9); }
      else {
        region = regions[turn++ % regions.length];
        const list = cells[region], novice = def.level[0] <= 5 && start.start;
        let best = -Infinity;
        for (let k = 0; k < 10; k++) {
          const q = list[Math.floor(rnd() * list.length)];
          let free = 130;
          for (const o of centers) { const d = Math.hypot(o.x - q.x, o.z - q.z); if (d < free) free = d; }
          // край столицата са най-слабите същества
          const score = free - (novice ? Math.min(400, Math.abs(q.d - (start.radius + 40 + (level - 1) * 95))) * 0.6 : q.d < start.radius + 170 ? 300 : 0);
          if (score > best) { best = score; c = q; }
        }
        c = near(c.x, c.z, GRID / 2, region) || c;
      }
      if (!c) continue;
      centers.push(c); pack++;
      for (let i = 0; i < n; i++) {
        const q = i ? near(c.x, c.z, spread, region) || c : c;
        out.push({ def, level: Math.min(def.level[1], Math.max(def.level[0], level + (i ? int(-1, 0) : 0))), x: q.x, z: q.z, pack, leader: i === 0 });
      }
      left -= n;
    }
  }
  return out;
}
