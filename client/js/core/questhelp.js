// Помощник за поръките: къде на картата е всяка неизпълнена цел. Ползват го картата, миникартата и списъкът на екрана.
import { state, bus } from './state.js';
import { net } from './net.js';
import { POIS } from '../../../shared/geo.js';
import { spotOf } from '../../../shared/nachalo.js';
import { T } from '../i18n/index.js';
import { DUNGEON_LIST, dungeonAt } from '../../../shared/dungeons.js';
import { ITEMS, MOBS, NPCS, QUESTS, RECIPES } from '../../../shared/data/index.js';

const areas = {};            // моб → [[x, z, радиус]]: сървърът знае къде живеят
const asked = new Set();
const nodes = {};            // предмет → [[x, z, радиус]]: ресурсите са част от света
let world = null, ver = 0, key = '', cache = [], ox = 1e9, oz = 0;
import('../../../shared/world.js').then((w) => { world = w; ver++; }).catch(() => {});
bus.on('msg:mobAreas', (m) => { Object.assign(areas, m.areas); ver++; bus.emit('self', ['quests']); });
bus.on('phase', (p) => { if (p !== 'game') { asked.clear(); key = ''; } });

/** Близките точки стават една област. */
export function cluster(points, join = 55, pad = 14, max = 60) {
  const out = [];
  for (const [x, z] of points) {
    let c = null, best = join; for (const o of out) { const d = Math.hypot(o.x - x, o.z - z); if (d < best) { best = d; c = o; } }
    if (c) { c.x += (x - c.x) / ++c.n; c.z += (z - c.z) / c.n; c.p.push([x, z]); } else out.push({ x, z, n: 1, p: [[x, z]] });
  }
  return out.map((c) => [Math.round(c.x), Math.round(c.z), Math.round(Math.min(max, pad + Math.max(...c.p.map(([x, z]) => Math.hypot(x - c.x, z - c.z)))))]);
}
/** Може ли героят да добие този ресурс сега: има сечиво и умение. */
function canTake(t) {
  if (t.tool && !(state.me?.inventory || []).some((s) => { const k = s && ITEMS[s.item]?.tool; return k?.kind === t.tool && k.tier >= t.tier; })) return false;
  return !(t.prof && t.profLevel > 1 && (state.me?.profs?.[t.prof]?.level ?? 0) < t.profLevel);
}
function nodeAreas(item) {
  if (!world) return [];
  const all = Object.keys(world.NODE_TYPES).filter((t) => world.NODE_TYPES[t].drops.some((d) => d.item === item && d.chance >= 0.5)), can = all.filter((t) => canTake(world.NODE_TYPES[t])), list = can.length ? can : all, k = item + list;
  return nodes[k] ||= areasOf(new Set(list));
}
function areasOf(types) {
  // ресурсите са хиляди: стигат квадрати от 64 м, от които после се взимат най-близките
  const cell = new Map(); if (types.size) for (const n of world.RESOURCE_NODES) if (types.has(n.type)) { const k = Math.floor(n.x / 64) + ',' + Math.floor(n.z / 64), c = cell.get(k); if (c) { c[0] += n.x; c[1] += n.z; c[2]++; } else cell.set(k, [n.x, n.z, 1]); }
  return [...cell.values()].filter((c) => c[2] > 1 || cell.size < 12).map(([x, z, n]) => [Math.round(x / n), Math.round(z / n), 32, n]);
}
const npcSpot = (id) => { const n = NPCS[id], c = POIS[n?.city]; return c ? { x: c.x + (n.x || 0), z: c.z + (n.z || 0), r: 0 } : null; };
const droppers = {}; const dropsOf = (item) => (droppers[item] ||= Object.values(MOBS).filter((m) => !m.boss && m.loot?.some((l) => l.item === item && l.chance >= 0.3)).map((m) => m.id));
function mobSpots(ids) {
  const need = ids.filter((id) => !areas[id] && !asked.has(id)); if (need.length) { need.forEach((i) => asked.add(i)); net.send({ t: 'mobAreas', mobs: need }); }
  return ids.flatMap((id) => areas[id] || []);
}
const recipeOf = (item) => Object.values(RECIPES).find((r) => r.out.item === item);
function spotsOf(o, qid, n = 0) {
  if (['visit', 'defend', 'take', 'hatch', 'polet', 'lyuspi', 'sartse', 'kopie', 'toplo'].includes(o.kind)) { const p = spotOf(o, POIS, n); return p ? [{ x: p.x, z: p.z, r: p.radius || 0 }] : []; }
  if (o.kind === 'dive') { const p = POIS[o.poi]; return p ? [{ x: p.x + o.dx, z: p.z + o.dz, r: o.r }] : []; }
  if (o.kind === 'escort') { const on = [...state.ents.values()].some((e) => e.escort === qid && e.owner === state.me.id), p = on ? POIS[o.to] : npcSpot(QUESTS[qid].giver); return p ? [{ x: p.x, z: p.z, r: 0 }] : []; }
  if (o.kind === 'talk') { const p = npcSpot(o.npc); return p ? [p] : []; }
  { const id = MOBS[o.mob]?.dungeon || (o.kind === 'kill' && DUNGEON_LIST.find((d) => d.bosses.some((b) => b.mob === o.mob) || d.packs.some((p) => p.mobs.includes(o.mob)))?.id), g = id && world?.DUNGEON_GATES.find((q) => q.id === id); if (g) { const q = dungeonAt(state.pos.x, state.pos.z), b = q?.d.id === id && q.d.bosses.find((e) => e.mob === o.mob); return b ? [{ x: state.pos.x - q.x + b.x, z: state.pos.z - q.z + b.z, r: 0 }] : q?.d.id === id ? [] : [{ x: g.x, z: g.z, r: 0 }]; } }
  if (o.kind === 'kill' && MOBS[o.mob]?.boss) return Object.values(POIS).filter((p) => p.boss === o.mob).map((p) => ({ x: p.x, z: p.z, r: p.radius || 0 }));
  let l = [];
  if (o.kind === 'kill') l = mobSpots([o.mob]);
  else if (o.kind === 'collect') {
    if (o.node && world) return (nodes[o.node] ||= areasOf(new Set([o.node]))).map(([x, z, r, n]) => ({ x, z, r, n }));
    l = [...nodeAreas(o.item), ...mobSpots(dropsOf(o.item))];
    const raw = recipeOf(o.item)?.cost.map((c) => c.item).find((i) => nodeAreas(i).length || dropsOf(i).length);
    if (raw) return [...nodeAreas(raw), ...mobSpots(dropsOf(raw))].map(([x, z, r, n]) => ({ x, z, r, n, raw })); // изработва се: води към суровината
    if (!l.length) return Object.values(NPCS).filter((n) => n.vendor?.some?.((v) => (v.item || v) === o.item)).map((n) => npcSpot(n.id)).filter(Boolean);
  }
  return l.map(([x, z, r, n]) => ({ x, z, r, n }));
}
/** Колко си струва мястото: много животни или находки, но не на другия край на света. Който вече е вътре, остава там. */
const worth = (s) => (s.n || 1) / (1 + Math.max(0, s.d - s.r) / 220) ** 1.6;
/** Едно място, не пет кръга: най-гъстото наблизо, слято със съседните му, ако са малки. */
function oneArea(l, join = 95, max = 95) {
  if (!l[0]?.r) return l.slice(0, 1); let a = l[0]; for (const s of l) if (s.r && worth(s) > worth(a)) a = s; if (a.r > 48) return [a]; let { x, z } = a; const g = l.filter((s) => s.r && s.raw === a.raw && Math.hypot(s.x - a.x, s.z - a.z) < join);
  x = g.reduce((n, s) => n + s.x, 0) / g.length; z = g.reduce((n, s) => n + s.z, 0) / g.length; return [{ ...a, x, z, d: Math.hypot(x - state.pos.x, z - state.pos.z), r: Math.min(max, Math.max(...g.map((s) => Math.hypot(s.x - x, s.z - z) + s.r))) }];
}
const near = (l, x, z) => l.map((s) => ({ ...s, d: Math.hypot(s.x - x, s.z - z) })).sort((a, b) => a.d - b.d);

/** → [{ id, n (номер), ready, spots:[{ x, z, r, i (коя цел), main, night }] }], най-близкото място на всяка поръка е първо. */
export function questHelp() {
  const act = state.me?.quests?.active || [], { x, z } = state.pos, k = ver + JSON.stringify(act) + JSON.stringify(state.me?.profs || 0) + (state.me?.inventory || []).map((s) => (s && ITEMS[s.item]?.tool ? s.item : '')).join('');
  if (k === key && Math.hypot(x - ox, z - oz) < 12) return cache;
  key = k; ox = x; oz = z;
  cache = act.map((a, n) => {
    const q = QUESTS[a.id]; if (!q) return null; let spots = [];
    if (a.ready) { const p = npcSpot(q.turnIn); if (p) spots = near([p], x, z); }
    else q.objectives.forEach((o, i) => {
      if ((a.progress?.[i] || 0) >= (o.count || 1) || o.after && q.objectives.slice(0, i).some((x, j) => (a.progress?.[j] || 0) < (x.count || 1))) return;
      spots.push(...oneArea(near(spotsOf(o, a.id, a.progress?.[i] || 0), x, z)).map((s) => ({ ...s, i, main: true, what: o.kind === 'kill' ? MOBS[o.mob]?.name : o.what || ITEMS[o.item]?.name || '', night: o.kind === 'kill' && !!MOBS[o.mob]?.night })));
    });
    spots.sort((p, r) => p.d - r.d); return { id: a.id, n: n + 1, ready: !!a.ready, spots };
  }).filter(Boolean);
  return cache;
}
const DIR = [T('на юг'), T('на югоизток'), T('на изток'), T('на североизток'), T('на север'), T('на северозапад'), T('на запад'), T('на югозапад')];
/** Мястото с думи: „край Плиска“ или „на изток от Плиска, на 400 м“. Север е към по-малкото z. */
export function placeText(x, z) {
  let b = null, bd = 1e9; for (const id in POIS) { const p = POIS[id], d = Math.max(0, Math.hypot(p.x - x, p.z - z) - (p.radius || 0)) * (p.kind === 'city' ? 0.75 : 1); if (d < bd) { bd = d; b = p; } } if (!b) return ''; const name = b.kind === 'city' ? (b.id === 'ongal' ? T('Онгъла') : b.name) : `„${b.name}“`; // извън градовете имената са с член: в кавички не се огъват
  const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); if (d < (b.radius || 20) + 40) return T('край {name}', { name });
  return T('{dir} от {name}, на около {n} м', { dir: DIR[Math.round(Math.atan2(dx, dz) / (Math.PI / 4) + 8) % 8], name, n: Math.round(d / 50) * 50 });
}
/** Къде се среща или събира целта, най-близкото място до героя; '' ако не е ясно или си личи от самата цел. */
export function whereText(o, qid) {
  if (!state.me || o.kind !== 'kill' && o.kind !== 'collect' && o.kind !== 'talk') return ''; const s = near(spotsOf(o, qid), state.pos.x, state.pos.z)[0]; if (!s) return ''; const p = placeText(s.x, s.z); if (!p) return '';
  if (o.kind === 'talk') return T('Ще го намериш {place}.', { place: p });
  return o.kind === 'kill' ? T('Среща се {place}.', { place: p }) : s.raw ? T('Изработва се. Суровината е {place}.', { place: p }) : T('Търси {place}.', { place: p });
}
/** Кои текущи цели се движат от този враг или това място: [{ name, text, k, n }]. */
export function progressOf({ mob, node }) {
  const out = []; for (const a of state.me?.quests?.active || []) if (!a.ready) QUESTS[a.id]?.objectives.forEach((o, i) => {
    const n = o.count || 1, k = a.progress?.[i] || 0; if (k >= n) return;
    const hit = mob ? o.kind === 'kill' ? o.mob === mob : o.kind === 'collect' && !o.node && !!ITEMS[o.item] && dropsOf(o.item).includes(mob) : o.kind === 'collect' && (o.node ? o.node === node : !!world?.NODE_TYPES[node]?.drops.some((d) => d.item === o.item));
    if (hit) out.push({ name: QUESTS[a.id].name, o, k, n });
  }); return out;
}
/** Мобовете, които някоя поръка търси сега (за миникартата). */
export function wantedMobs() { const s = new Set(); for (const a of state.me?.quests?.active || []) if (!a.ready) QUESTS[a.id]?.objectives.forEach((o, i) => { if ((a.progress?.[i] || 0) >= (o.count || 1)) return; if (o.kind === 'kill') s.add(o.mob); else if (o.kind === 'collect' && ITEMS[o.item]) for (const m of dropsOf(o.item)) s.add(m); }); return s; }
/** Видовете места за събиране, които някоя поръка търси сега: светът ги кара да светят. */
let wn = new Set(), wnKey = '';
export function wantedNodes() {
  if (!world) return wn; const items = new Set(), only = new Set();
  for (const a of state.me?.quests?.active || []) if (!a.ready) QUESTS[a.id]?.objectives.forEach((o, i) => { if (o.kind === 'collect' && (a.progress?.[i] || 0) < (o.count || 1)) { if (o.node) only.add(o.node); else items.add(o.item); } });
  const k = [...items].join() + '|' + [...only].join(); if (k === wnKey) return wn; wnKey = k;
  return wn = new Set(Object.keys(world.NODE_TYPES).filter((t) => only.has(t) || world.NODE_TYPES[t].drops.some((d) => items.has(d.item) && d.chance >= 0.2)));
}
