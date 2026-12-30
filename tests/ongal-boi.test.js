// Онгъл: истински бой на щурма при вала и на „Който не побягна“, сам герой само с предмети от поръките, без храна от занаят и без чужда помощ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../server/game/game.js';
import { addItem } from '../server/game/inventory.js';
import { slotsOf } from '../server/game/refs.js';
import { abilityFor, talentPointsAt } from '../shared/formulas.js';
import { ABILITIES, AURAS, CLASSES, ITEMS, NPCS, QUESTS, TALENTS } from '../shared/data/index.js';
import { POIS, heightAt, isWalkable } from '../shared/world.js';

const RANGED = new Set(['mage', 'priest', 'ranger']), CLASS = ['warrior', 'ranger', 'priest', 'mage', 'rogue', 'berserker'], ONGAL = Object.values(QUESTS).filter((q) => q.id.startsWith('q_on_'));
/** Свят с един герой: нивото е на поръката, всичко преди нея е направено, облечен е с наградите оттам. */
function hero(classId, quest, seed) {
  let r = seed * 7919 + 1; const rnd = Math.random; Math.random = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
  const clock = { t: 1_700_000_000_000 }, log = [], store = { load: () => null, save() {}, hash: (p) => p, verify: () => true }, game = createGame({ storage: store, now: () => clock.t }), { world } = game;
  const c = game.connect((o) => log.push(o), { ip: 'x', close() {} }), q = QUESTS[quest], before = ONGAL.slice(0, ONGAL.indexOf(q));
  c.receive({ t: 'auth', mode: 'register', user: 'boets1', pass: 'tri-dumi-tuk1' }); c.receive({ t: 'createChar', name: 'Кубрат', race: 'slav', classId, look: { hair: 1, hairColor: '#112233', skin: '#aabbcc', beard: 1, sex: 'm' } }); c.receive({ t: 'enter', charId: log.findLast((m) => m.t === 'chars').chars[0].id });
  const p = [...world.players.values()][0]; p.level = q.level; p.quests.done.push(...before.map((x) => x.id));
  for (const x of before) { // от двете предложени неща взима това за по-бедното място
    const pool = x.rewards.choice?.[classId] || (Array.isArray(x.rewards.choice) ? x.rewards.choice : []), at = (id) => slotsOf(ITEMS[id].slot).map((s) => [s, ITEMS[p.equipment[s]?.item]?.level || 0]).sort((a, b) => a[1] - b[1])[0];
    const best = pool.map((o) => o.item || o).filter((id) => ITEMS[id].level <= p.level).map((id) => [id, ...at(id)]).filter(([id, , l]) => ITEMS[id].level >= l).sort((a, b) => a[2] - b[2])[0]; if (best) p.equipment[best[1]] = { item: best[0] };
    for (const it of x.rewards.items || []) addItem(p.inventory, it.item, it.qty);
  }
  let pts = talentPointsAt(p.level); for (const b of classId === 'warrior' || classId === 'priest' ? [1, 0] : [0, 1]) for (const t of Object.values(TALENTS)) if (t.classId === classId && t.branch === b) { const n = Math.min(pts, t.maxRank); if (n) { p.talents[t.id] = n; pts -= n; } }
  world.recalc(p); p.hp = p.maxHp; if (CLASSES[classId].resource !== 'rage') p.res = p.maxRes; p.quests.active.push({ id: quest, progress: q.objectives.map(() => 0), ready: false });
  const far = RANGED.has(classId), kit = [...CLASSES[classId].abilities, ...Object.keys(p.talents).map((t) => TALENTS[t].grants).filter(Boolean)].map((id) => abilityFor(ABILITIES[id], p.talents)).filter((a) => a.level <= p.level).sort((a, b) => b.level - a.level);
  let side = 1; const go = (x, z, k = 1) => { const d = Math.hypot(x - p.x, z - p.z); if (d < 0.5) return true; const s = Math.min(d, 6 * 0.05 * k * world.combat.modsOf(p).speed), a0 = Math.atan2(x - p.x, z - p.z); for (const k of [0, 0.7, 1.4, 2.1, -0.7, -1.4]) { const nx = p.x + Math.sin(a0 + k * side) * s, nz = p.z + Math.cos(a0 + k * side) * s; if (!isWalkable(nx, nz)) continue; if (k < 0) side = -side; p.x = nx; p.z = nz; p.y = heightAt(nx, nz); p.anim = 'run'; break; } return false; };
  const put = (x, z) => { world.place(p, x, heightAt(x, z), z); p.sync = null; }, step = () => { clock.t += 50; world.now = clock.t; game.tick(); };
  const foes = (n) => [...world.entities.values()].filter((e) => e.kind === 'mob' && !e.dead && !e.escort && Math.hypot(e.x - p.x, e.z - p.z) < n);
  const eat = (type) => { const i = p.inventory.findIndex((s) => s && (type === 'food' ? ITEMS[s.item].food : s.item.startsWith('potion_heal')) && (ITEMS[s.item].level || 1) <= p.level); if (i >= 0) c.receive({ t: 'use', inv: i }); return i >= 0; };
  let react = 0, low = 1, drank = 0;
  /** Едно решение на човек с обикновени ръце: приближава, удря, лекува се навреме, пие отвара, отскача от знака на земята. */
  const fight = (m, dodge = true) => {
    const t = world.now, mods = world.combat.modsOf(p), d = Math.hypot(m.x - p.x, m.z - p.z); p.yaw = Math.atan2(m.x - p.x, m.z - p.z); p.anim = 'idle'; low = Math.min(low, p.hp / p.maxHp);
    if (!p.attacking) world.combat.setAttack(p, true, m); else p.target = m.id;
    if (dodge && m.cast && ABILITIES[m.cast.ability]?.area && d < 7 && !p.cast) { go(p.x - (m.x - p.x), p.z - (m.z - p.z)); return; }
    if (!mods.stunned && !mods.rooted && !p.cast && d > (far ? 22 : 2.4)) go(m.x, m.z);
    if (p.hp < p.maxHp * 0.35 && t > drank + 1500) { drank = t; eat('potion'); }
    if (mods.stunned || p.cast || t < p.gcdUntil || t < react) return; react = t + 250; const hurt = p.hp / p.maxHp;
    const a = kit.find((a) => {
      if (a.cost > p.res || p.cooldowns[a.id] > t) return false; const f = a.effects, au = AURAS[f[0].aura]; if (au?.stealth || f.some((e) => e.kind === 'taunt') || f.some((e) => e.kind === 'charge') && d < 5) return false;
      if (a.target === 'ally' || a.target === 'self') { if (f[0].kind === 'heal') return hurt < 0.45; if (au?.tick?.heal || au?.mods?.damageTaken < 1 && !au.mods.damageDealt) return hurt < 0.65; if (f.some((e) => e.kind === 'blink')) return d < 4; if (!a.area) return d < 18; }
      return !(a.area?.center === 'caster') || d <= Math.min(a.area.radius, 20);
    }); if (a) world.combat.cast(p, a.id, a.target === 'ally' ? p.id : m.id);
  };
  let ate = 0; const snack = () => { if (p.hp < p.maxHp * 0.85 && p.combatUntil <= world.now && world.now > ate) { ate = world.now + 20000; eat('food'); } };
  const rest = (n) => { let fed = 0; for (let i = 0; i < n * 20 && !p.dead && (p.hp < p.maxHp * 0.95 || CLASSES[classId].resource === 'mana' && p.res < p.maxRes * 0.9); i++) { if (p.combatUntil <= world.now && world.now > fed) { fed = world.now + 20000; eat('food'); } step(); if (foes(40).some((m) => m.target === p.id)) break; } };
  return { p, world, go, put, step, foes, fight, rest, snack, done: () => { Math.random = rnd; }, low: () => low, worn: () => Object.values(p.equipment).filter(Boolean).length };
}
const nearest = (h) => (a, b) => (b.target === h.p.id) - (a.target === h.p.id) || Math.hypot(a.x - h.p.x, a.z - h.p.z) - Math.hypot(b.x - h.p.x, b.z - h.p.z);

export function siege(classId, seed) {
  const h = hero(classId, 'q_on_siege', seed), { p, world } = h, a = p.quests.active[0], t0 = world.now, at = POIS.ongal_val; h.put(at.x, at.z + 4);
  while (!p.dead && !(a.progress[0] >= 4) && world.now - t0 < 300000) { const m = h.foes(60).filter((e) => e.siege).sort(nearest(h))[0]; if (m && Math.hypot(m.x - p.x, m.z - p.z) < (RANGED.has(classId) ? 30 : 14)) h.fight(m); else if (!m) { h.go(at.x, at.z + 4); h.snack(); } h.step(); }
  h.done(); return { win: a.progress[0] >= 4, wave: a.progress[0], time: (world.now - t0) / 1000, low: h.low(), worn: h.worn() };
}
export function marian(classId, seed) {
  const h = hero(classId, 'q_on_marian', seed), { p, world } = h, a = p.quests.active[0], t0 = world.now, boss = [...world.entities.values()].find((e) => e.mob === 'ongal_kentarh'), camp = POIS.romei_stan, d0 = Math.hypot(boss.x - camp.x, boss.z - camp.z) || 1; let duel = 0, low = 1;
  let ang = Math.atan2(boss.x - camp.x, boss.z - camp.z); for (let i = 0; i < 40; i++) { const x = boss.x + Math.sin(ang) * 45, z = boss.z + Math.cos(ang) * 45; if (isWalkable(x, z)) { h.put(x, z); break; } ang += 0.35; }
  while (!p.dead && !a.ready && !(a.progress[0] >= 1) && world.now - t0 < 600000) { // първо стражата около него, един по един и с почивка, после самият той
    const on = h.foes(45).filter((e) => e.target === p.id).sort(nearest(h))[0], guard = [...world.entities.values()].filter((e) => e.kind === 'mob' && !e.dead && e.def.behavior === 'hostile' && e !== boss && Math.hypot(e.x - boss.x, e.z - boss.z) < 15).sort(nearest(h))[0];
    if (!on && (p.hp < p.maxHp * 0.95 || CLASSES[classId].resource === 'mana' && p.res < p.maxRes * 0.85)) { h.rest(40); if (!h.foes(45).some((e) => e.target === p.id) && p.combatUntil > world.now) h.step(); }
    const m = on || guard || boss; if (m === boss && !duel) duel = world.now; h.fight(m); if (m === boss) low = Math.min(low, p.hp / p.maxHp); h.step();
  }
  h.done(); return { win: boss.dead && !p.dead, time: (world.now - t0) / 1000, duel: (world.now - duel) / 1000, low };
}
const RUNS = +process.env.RUNS || 5, ONLY = process.env.CLASS?.split(',') || CLASS;
for (const [name, f] of [['щурмът при вала', siege], ['Който не побягна', marian]]) for (const c of ONLY) test(`${name}: ${c}, сам, с предмети от поръките`, () => {
  const l = Array.from({ length: RUNS }, (_, i) => f(c, i + 1)); if (process.env.SHOW) for (const r of l) console.log(c, JSON.stringify(r, (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));
  assert.ok(l.filter((r) => r.win).length >= l.length * 0.6);
});
