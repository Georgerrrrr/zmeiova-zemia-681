// Разполагане на популацията: групи от 1 до 4 по области и места, детерминирано от WORLD_SEED.
import { WORLD_SEED, WORLD_W, WORLD_D, VIEW_RADIUS } from '../../shared/constants.js';
import * as WORLD from '../../shared/world.js';
import { QUESTS } from '../../shared/data/index.js';

const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const GRID = 20, FAR = 400;
export const MAX_PACK = 4;                                 // никога повече заедно
const ALONE = [0.66, 0.8];                                // каква част от всеки вид е сама: повечето врагове са по един, за да се играе и без дружина
const SIZE_W = [55, 33, 30];                               // тежест на групите от 2, 3, 4; четворки само в лагер или бърлога
/** Метри между водачите на две групи: боят с едната не събужда другата (агро 13 + блуждаене). */
export const GAP = { hostile: 27, calm: 17, camp: 22 };
const ROAD = { hostile: 24, calm: 4, camp: 9 };            // чист път: от ръба му
const CROWD = 46;                                          // най-много същества наоколо, когато се добавя нова група: снимките и рисуването да останат леки
const VIEWS = [[0, 0], [70, 0], [-70, 0], [0, 70], [0, -70]];
const DEN = 60;                                            // бърлогите са поне толкова далеч от път и места
const FIELD = 52;                                          // около място за отбрана не живее нищо: широк замах по нападателите не бива да вкарва в боя и глигани
const BATTLE = [...new Set(Object.values(QUESTS).flatMap((q) => q.objectives.filter((o) => o.kind === 'defend').map((o) => o.poi)))];
const ROAM = { hostile: 7, calm: 9, camp: 3 };           // колко се отдалечава водачът

/** → [{def, level, x, z, pack, leader, roam, camp, den}] */
const USED = ['MOBS', 'POIS', 'regionAt', 'isWalkable', 'inSafeZone', 'roadDist', 'heightAt', 'waterAt', 'forestAt']; let last = null;
/** Разполагането зависи само от света и семето: за същия свят се смята веднъж. Всеки получава свои копия на местата. */
export function planSpawns(deps) {
  if (!last || USED.some((k) => last.deps[k] !== deps[k])) last = { deps: Object.fromEntries(USED.map((k) => [k, deps[k]])), plan: WORLD.sparsely(() => plan(deps)) };
  return last.plan.map((s) => ({ ...s }));
}
function plan(deps) {
  const { MOBS, POIS, regionAt, isWalkable, inSafeZone } = deps, real = isWalkable === WORLD.isWalkable;   // в изкуствените светове на тестовете няма гори, води и пътища
  const roadDist = deps.roadDist || (() => 99), heightAt = deps.heightAt || (() => 0);
  const waterAt = deps.waterAt || (real ? WORLD.waterAt : () => -1e3), forestAt = deps.forestAt || (real ? WORLD.forestAt : () => 0.5);
  const rnd = mulberry(WORLD_SEED ^ 0x681), int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pois = Object.values(POIS), cities = pois.filter((p) => p.kind === 'city'), altars = pois.filter((p) => p.kind === 'altar');
  const marked = cities.filter((c) => c.start), starts = marked.length ? marked : [cities[0] || { x: 0, z: 0, radius: 60 }];
  const cradles = new Set(starts.map((s) => regionAt(s.x, s.z))), NEAR = 1.5;
  /** Метри от стената на най-близкото начално селище. */
  const fromStart = (x, z) => Math.min(...starts.map((s) => Math.hypot(x - s.x, z - s.z) - s.radius));
  const battle = real ? BATTLE.map((id) => POIS[id]).filter(Boolean) : [], calmField = (x, z) => !battle.some((c) => Math.hypot(c.x - x, c.z - z) < FIELD);
  const dry = (x, z) => calmField(x, z) && isWalkable(x, z) && !inSafeZone(x, z) && waterAt(x, z) - heightAt(x, z) < 0.25;
  const cityGap = (x, z) => { let d = 1e9; for (const c of cities) d = Math.min(d, Math.hypot(c.x - x, c.z - z) - c.radius); return d; };
  /** Ниво на мястото: идва от близките места; до началните селища е 1 и расте навън, за да започне новият герой с най-слабите. */
  const levelOf = (x, z) => {
    let s = 0, w = 0; for (const p of pois) if (p.level) { const k = 1 / (1 + ((p.x - x) ** 2 + (p.z - z) ** 2) / 1e4) ** 1.5; s += p.level * k; w += k; } const near = 1 + Math.max(0, fromStart(x, z) - 40) / 30; return Math.min(near, w ? s / w : 1);
  };

  // ---------- клетки ----------
  const W = Math.ceil(WORLD_W / GRID), H = Math.ceil(WORLD_D / GRID), px = (i) => -WORLD_W / 2 + (i + 0.5) * GRID, pz = (j) => -WORLD_D / 2 + (j + 0.5) * GRID;
  /** Далечина в метри от всяка клетка до най-близкото семе (две обхождания). */
  const field = (seed) => {
    const f = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) f[j * W + i] = seed(px(i), pz(j));
    const at = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 1e9 : f[j * W + i]), A = GRID, B = GRID * 1.414;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) f[j * W + i] = Math.min(at(i, j), at(i - 1, j) + A, at(i, j - 1) + A, at(i - 1, j - 1) + B, at(i + 1, j - 1) + B);
    for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) f[j * W + i] = Math.min(at(i, j), at(i + 1, j) + A, at(i, j + 1) + A, at(i + 1, j + 1) + B, at(i - 1, j + 1) + B);
    return f;
  };
  const human = field((x, z) => { let d = roadDist(x, z); if (d > 90) d = 1e9; for (const p of pois) d = Math.min(d, Math.max(0, Math.hypot(p.x - x, p.z - z) - p.radius)); return Math.max(0, d); });
  const water = field((x, z) => (real && (WORLD.seaDist(x, z) < 6 || WORLD.riverDist(x, z) < 4 || WORLD.LAKES.some((l) => WORLD.lakeAt(l, x, z) < 1.1)) ? 0 : 1e9));
  const camps = new Set(Object.values(MOBS).flatMap((m) => (m.count > 0 && m.behavior !== 'escort' && m.poi) || []));
  const cells = {};
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = px(i), z = pz(j); if (real ? !WORLD.inBounds(x, z) : !dry(x, z)) continue;   // стръмното и заетото се отсяват при самото място, тук би струвало секунди
    const out = cityGap(x, z); if (out < 24) continue;
    if (pois.some((p) => Math.hypot(p.x - x, p.z - z) < (p.kind === 'altar' ? p.radius + 28 : camps.has(p.id) ? p.radius + 30 : p.hub ? p.radius + 34 : 0))) continue;
    const y = heightAt(x, z); if (real && waterAt(x, z) - y >= 0.25) continue;
    const region = regionAt(x, z), d = human[j * W + i], home = fromStart(x, z);
    // гъсто край пътища, градове и места за поръки; рядко в дивото и по голите върхове
    const dens = clamp(1.1 - (d - 60) / 280, 0.35, 1) * (d < 60 ? 2.4 : 1) * (y > 130 ? 0.6 : 1) * (home < 330 ? 1.6 : 1);
    (cells[region] ||= []).push({ x, z, region, y, d, out, road: roadDist(x, z), wet: water[j * W + i], wood: forestAt(x, z), dens: Math.sqrt(dens), lvl: levelOf(x, z) });
  }
  for (const l of Object.values(cells)) { const s = l.map((c) => c.y).sort((a, b) => a - b); for (const c of l) { let a = 0, b = s.length; while (a < b) { const m = (a + b) >> 1; if (s[m] < c.y) a = m + 1; else b = m; } c.high = a / s.length; } }
  /** Колко вида си обича мястото, 0..1. */
  const HOME = { forest: (c) => 0.2 + 0.8 * c.wood, open: (c) => 1 - 0.8 * c.wood, high: (c) => clamp(c.high * 1.5 - 0.1, 0.3, 1), water: (c) => clamp(1.3 - c.wet / 90, 0.2, 1) };
  const likes = (def, c) => (HOME[def.habitat]?.(c) ?? 0.7) * Math.max(0.1, 1 - Math.abs(c.lvl - clamp(c.lvl, def.level[0] - 1.2, def.level[1] + 0.6)) * 0.2);

  // ---------- групи ----------
  const out = [], centers = new Map(), CC = 40; let pack = 0;
  const kindOf = (def, camp) => (camp ? 'camp' : def.behavior === 'hostile' ? 'hostile' : 'calm');
  /** Свободните метри наоколо (до FAR), или -1, ако мястото е твърде близо до друга група. */
  function room(x, z, kind, far = FAR) {
    let best = far; const a = Math.floor(x / CC), b = Math.floor(z / CC);
    for (let r = 0; r * CC - CC < best; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j += Math.abs(i) === r ? 1 : 2 * r || 1) for (const o of centers.get((a + i) * 4096 + b + j) || []) {
      const d = Math.hypot(o.x - x, o.z - z), need = o.kind === kind ? GAP[kind] : kind === 'calm' || o.kind === 'calm' ? GAP.calm : GAP.hostile;
      if (d < need) return -1; if (d < best) best = d;
    }
    return best;
  }
  /** Колко същества ще вижда играч, застанал тук. */
  function crowd(x, z) {
    let n = 0; const a = Math.floor(x / CC), b = Math.floor(z / CC);
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (const o of centers.get((a + i) * 4096 + b + j) || []) if (Math.hypot(o.x - x, o.z - z) < VIEW_RADIUS) n += o.n;
    return n;
  }
  function settle(def, n, x, z, o) {
    const kind = kindOf(def, o.camp), key = Math.floor(x / CC) * 4096 + Math.floor(z / CC), list = [{ x, z }], gap = 1.7 + (def.model?.scale || 1) * 0.5; pack++;
    if (centers.has(key)) centers.get(key).push({ x, z, kind, n }); else centers.set(key, [{ x, z, kind, n }]);
    for (let i = 1; i < n; i++) {                          // разпилени край водача, без шарка и без да се застъпват
      let q = null;
      for (let k = 0; k < 40 && !q; k++) { const a = rnd() * Math.PI * 2, d = gap + rnd() * (2 + k * 0.04), nx = x + Math.sin(a) * d, nz = z + Math.cos(a) * d; if (dry(nx, nz) && cityGap(nx, nz) > 18 && (!o.region || regionAt(nx, nz) === o.region) && list.every((p) => Math.hypot(p.x - nx, p.z - nz) >= gap * (k < 30 ? 1 : 0.6))) q = { x: nx, z: nz }; }
      list.push(q || { x, z });
    }
    list.forEach((q, i) => out.push({ def, level: clamp(Math.round(o.level) - (i && rnd() < 0.5 ? 1 : 0), def.level[0], def.level[1]), x: q.x, z: q.z, pack, leader: i === 0, roam: ROAM[kind], camp: !!o.camp, den: !!o.den }));
  }
  /** Разделя броя на вида: първо самотните, остатъкът на случайни групи; накрая всичко се разбърква. → [{n, den}] */
  const split = (def, camp) => {
    const top = Math.min(MAX_PACK, def.pack?.[1] || 1), list = []; let left = def.count;
    if (def.behavior === 'escort') { for (; left > 0; left -= 4) list.push({ n: Math.min(4, left) }); return list; } // домашното стадо върви заедно
    if (top > 1) { for (let k = Math.ceil(left * (ALONE[0] + rnd() * (ALONE[1] - ALONE[0]))); k > 0; k--, left--) list.push({ n: 1 }); }
    while (left > 0) {
      const den = !camp && top > 3 && left > 3 && rnd() < 0.17, max = Math.min(top, left, camp ? 4 : 3); let n = den ? 4 : 1;
      if (!den && max > 1) { let r = rnd() * SIZE_W.slice(0, max - 1).reduce((a, b) => a + b, 0); for (n = 2; n < max && (r -= SIZE_W[n - 2]) >= 0; n++); }
      list.push({ n, den }); left -= n;
    }
    for (let i = list.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [list[i], list[k]] = [list[k], list[i]]; }
    return list;
  };

  // лагери, гробници, езера: изпълват се отвътре навън
  const all = Object.values(MOBS).filter((d) => !d.boss && d.count > 0), live = all.filter((d) => d.behavior !== 'escort'), atOf = (def) => (def.poi || []).map((id) => POIS[id]).filter(Boolean);
  const camp = (list) => { for (const def of list.filter((d) => atOf(d).length).sort((a, b) => !!b.elite - !!a.elite)) {
    const at = atOf(def), todo = split(def, true); let turn = 0;
    for (let guard = 0; todo.length && guard < def.count * 3; guard++) {
      const p = at[turn++ % at.length], { n } = todo[0], altar = altars.includes(p);
      for (let k = 0; k < 400; k++) {
        const a = rnd() * Math.PI * 2, r = altar ? p.radius + 8 + rnd() * (14 + k * 0.1) : Math.sqrt(rnd()) * p.radius * (0.8 + k * 0.005), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
        if (!dry(x, z) || cityGap(x, z) < 40 || roadDist(x, z) < (k < 250 ? ROAD.camp : 5) || !def.regions.includes(regionAt(x, z)) || room(x, z, 'camp', 60) < 0) continue;
        settle(def, n, x, z, { camp: true, level: int(def.level[0], def.level[1]) }); todo.shift(); break;
      }
    }
  } };
  camp(live);
  // дивото: групите на всички видове в разбъркан ред (хостилните по-рано: искат място далеч от пътя), всяка в най-празното от няколко подходящи места; нощните запълват накрая
  const wild = [];
  for (const def of live.filter((d) => !atOf(d).length)) {
    for (const { n, den } of split(def, false)) wild.push({ def, n, den, order: (def.elite ? 0 : def.night ? 2 : 1) + (def.behavior === 'hostile' ? rnd() * 0.6 : 0.2 + rnd() * 0.79) });
  }
  const pools = new Map(), young = cities.filter((c) => c.level === 1);
  for (const { def, n, den } of wild.sort((a, b) => a.order - b.order)) {
    const key = def.regions.join(); let pool = pools.get(key); if (!pool) pools.set(key, (pool = def.regions.flatMap((r) => cells[r] || []))); if (!pool.length) continue;
    const kind = kindOf(def), shore = real && def.habitat === 'water' && pool.some((c) => c.wet < 30) ? (def.model.shape === 'crab' ? 22 : 45) : 0; const strong = def.level[0] > 5; let best = null, bs = 0; // силните не се заселват край първите градове; водните създания не се отдалечават от водата
    for (let k = 0, seen = 0; k < 900 && (seen < 36 || !best); k++) {
      const c = pool[Math.floor(rnd() * pool.length)]; if (den && c.d < DEN || shore && c.wet > shore) continue;
      if (real && cradles.has(c.region) && c.lvl !== clamp(c.lvl, def.level[0] - NEAR, def.level[1] + NEAR)) continue; // в началната земя новият герой не среща силни врагове до дома си
      if (kind === 'hostile' ? c.road < ROAD.hostile || c.out < 42 : c.road < ROAD.calm) continue;
      const x = c.x + (rnd() - 0.5) * GRID, z = c.z + (rnd() - 0.5) * GRID;
      if (roadDist(x, z) < ROAD[kind] || cityGap(x, z) < 20 || strong && young.some((p) => Math.hypot(p.x - x, p.z - z) < 260) || regionAt(x, z) !== c.region) continue;
      const free = room(x, z, kind); if (free < 0) continue; seen++;
      const s = free * c.dens * likes(def, c) ** 0.6; if (s > bs && dry(x, z) && VIEWS.every(([a, b]) => crowd(x + a, z + b) + n <= CROWD)) { bs = s; best = { x, z, c }; }
    }
    if (best) settle(def, n, best.x, best.z, { den, region: best.c.region, level: best.c.lvl + rnd() * 2.4 - 1.2 });
  }
  camp(all.filter((d) => d.behavior === 'escort')); // домашните стада накрая: не разместват дивото
  return out;
}
