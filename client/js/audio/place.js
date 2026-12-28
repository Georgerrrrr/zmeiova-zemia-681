// Коя музика подхожда на мястото: подземие, хан, град, лагер, капище, могила, езеро, после нощ и област. Чиста функция, без звук.
import { CITIES, INNS, POIS, innAt } from '../../../shared/world.js';
import { DUNGEONS, dungeonAt } from '../../../shared/dungeons.js';

const BY_ID = { camp_romei_south: 'camp_romei', camp_nestinari: 'altar', beglik_tash: 'altar', pobiti_kamani: 'altar', belogradchik: 'place_cave', rila_lakes: 'lake', srebarna: 'lake', vihren: null, vitosha: null };
const BY_KIND = { camp: 'camp', altar: 'altar', barrow: 'tomb', ruin: 'ruin' };
const IN = 28, OUT = 50; // влиза се по-близо, отколкото се излиза: по границата музиката не трепти
const PLACES = Object.values(POIS).map((p) => ({ x: p.x, z: p.z, r: p.radius, id: p.id, theme: p.id in BY_ID ? BY_ID[p.id] : BY_KIND[p.kind] })).filter((p) => p.theme);

/** at: {x, z, region, night, inTown}; was: последното върнато място (за границите) → {theme, id, delay (сек преди смяната)} */
export function placeMusic({ x, z, region, night = false, inTown = false }, was = null) {
  const q = dungeonAt(x, z); if (q) return { theme: 'dungeon_' + DUNGEONS[q.d.id].theme, id: q.d.id, delay: 0 };
  if (INNS.length && innAt(x, z)) return { theme: 'inn', id: 'inn', delay: 0.6 };
  if (inTown) { let c = null, d = Infinity; for (const k of CITIES) { const e = Math.hypot(k.x - x, k.z - z); if (e < d) { d = e; c = k; } } return { theme: 'town_' + (c?.style || 'bulgar'), id: c?.id, delay: 0.6 }; }
  let best = null, bd = Infinity; for (const p of PLACES) { const d = Math.hypot(p.x - x, p.z - z) - p.r; if (d < (was?.id === p.id ? OUT : IN) && d < bd) { bd = d; best = p; } }
  if (best) return { theme: best.theme, id: best.id, delay: 1.2 };
  return { theme: night ? 'night' : region, id: null, delay: 3 };
}
export const PLACE_THEMES = [...new Set([...PLACES.map((p) => p.theme), 'inn', ...Object.values(DUNGEONS).map((d) => 'dungeon_' + d.theme)])];
