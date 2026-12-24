// Обща математика за боя и поведението на мобовете.
export const dist2d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const angDiff = (a, b) => { const d = (a - b) % (Math.PI * 2); return Math.abs(d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d); };
export const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
/** Радиус на тялото: големите същества се удрят и удрят от по-далеч. */
export const bodyRadius = (e) => (e.kind === 'mob' ? clamp(0.45 * (e.def?.model?.scale ?? 1), 0.3, 2.6) : 0.4);

// Форми, които спират движението. [половин ширина, половин дълбочина]
const SOLID = new Set(['wall', 'halfwall', 'window', 'fence', 'gate', 'doorway', 'pillar', 'chest', 'forge', 'workbench', 'loom', 'cauldron', 'ward', 'table']);
/** Структурата, която запречва точката (x,z) за тяло с радиус r, или null. */
export function structureAt(world, PIECES, x, y, z, r = 0.35) {
  if (!world.structures?.size || !world.structuresNear) return null;
  for (const s of world.structuresNear(x, z, 3)) {
    const p = PIECES?.[s.piece];
    if (!p || !SOLID.has(p.shape) || s.open) continue;
    const [w, h, d] = p.size || [2, 2, 0.2];
    if (s.y > y + 1.5 || s.y + h < y + 0.4) continue;
    const c = Math.cos(s.rot || 0), n = Math.sin(s.rot || 0), dx = x - s.x, dz = z - s.z;
    if (Math.abs(dx * c - dz * n) < w / 2 + r && Math.abs(dx * n + dz * c) < d / 2 + r) return s;
  }
  return null;
}
