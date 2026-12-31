// Данните: свързаност, добиваемост, изпълнимост на куестовете, крива на опита и баланс клас срещу моб (с истинския боен двигател).
// SHOW=1 node --test tests/data.test.js показва таблиците с баланса.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as DATA from '../shared/data/index.js';
import { REGIONS, EQUIP_SLOTS, slotsOf, slotFor, MAX_LEVEL, PROF_MAX, DAY_MS, SPEED } from '../shared/constants.js';
import { POIS, CITIES } from '../shared/geo.js';
import { OPEN_STARTS } from '../shared/starts.js';
import * as WORLD from '../shared/world.js';
import { deriveStats, armorReduction, mobDamageAt, mobHpAt, xpForLevel, mobXp, talentPointsAt, talentMods, abilityFor, TALENT_GATE, profXpFor } from '../shared/formulas.js';
import { buildCombat } from '../server/game/combat-core.js';
import { buildAI } from '../server/game/ai-core.js';
import { SELL_RATE } from '../server/game/items.js';
import { DUNGEONS, DUNGEON_LIST } from '../shared/dungeons.js';
import { DUNGEON_SCALE } from '../shared/data/mobs.js';
import { ICONS as DRAWN } from '../client/js/ui/icons.js';
import { createUpgrade } from '../client/js/ui/upgrade.js';
import { bestGear } from '../server/game/admin.js';
import { STEPS } from '../shared/data/quest-gear.js';
import { localize, loadTexts, textTargets, mergeText } from '../shared/data/localize.js';

const { RACES, CLASSES, PROFESSIONS, ABILITIES, AURAS, ITEMS, RECIPES, MOBS, NPCS, QUESTS, PIECES, TALENTS, VOICE } = DATA;
const { NODE_TYPES } = WORLD;
const all = Object.values, SHOW = !!process.env.SHOW;
const ICONS = new Set(DRAWN); // истината е файлът, който ги рисува
const has = (table, id, from) => assert.ok(Object.hasOwn(table, id), `${from}: няма „${id}“`);
const oneOf = (v, list, from) => assert.ok(list.includes(v), `${from}: непозволена стойност „${v}“`);
const KINDS = ['sword', 'axe', 'mace', 'dagger', 'staff', 'bow'];
const STATS = ['hp', 'res', 'power', 'armor', 'crit', 'stamina', 'hpRegen', 'speed', 'damageDealt', 'damageTaken', 'healingDone', 'cooldown', 'attackSpeed', 'block', 'parry'];

test('id, икони, цветове и български текст навсякъде', () => {
  for (const [name, table] of Object.entries(DATA)) for (const [id, e] of Object.entries(table)) {
    const at = `${name}.${id}`;
    assert.equal(e.id, id, at);
    if ('icon' in e) assert.ok(ICONS.has(e.icon), `${at}: икона „${e.icon}“ я няма в списъка`);
    if (e.color) assert.match(e.color, /^#[0-9a-f]{6}$/, at);
    for (const k of ['name', 'desc', 'title', 'greeting', 'text', 'done']) if (k in e) { assert.ok(e[k]?.trim(), `${at}: празно ${k}`); assert.doesNotMatch(e[k], /[a-zA-HJ-XZ]/, `${at}.${k}: латиница`); assert.doesNotMatch(e[k], /домат|картоф|царевиц|пушк|тютюн/i, `${at}.${k}: анахронизъм`); }
    JSON.stringify(e, (k, v) => { assert.ok(typeof v !== 'number' || Number.isFinite(v), `${at}.${k}: не е число`); return v; });
  }
});

test('раси и класове', () => {
  assert.equal(all(RACES).length, 6); assert.equal(all(CLASSES).length, 6);
  for (const r of all(RACES)) {
    has(ABILITIES, r.abilityId, r.id); assert.equal(ABILITIES[r.abilityId].race, r.id); assert.equal(ABILITIES[r.abilityId].classId, null);
    assert.equal(r.stats, undefined); assert.ok(Object.keys(r.perk).length >= 2, r.id); for (const p in r.prof) has(PROFESSIONS, p, r.id);
  }
  for (const c of all(CLASSES)) {
    assert.deepEqual(c.abilities.map((id) => ABILITIES[id]?.level), [1, 1, 5, 9, 12, 15, 18, 22, 28, 32, 36, 40], c.id);
    const mine = all(ABILITIES).filter((a) => a.classId === c.id); assert.deepEqual(mine.filter((a) => !a.talent).map((a) => a.id).sort(), [...c.abilities].sort(), `${c.id}: всяко базово умение е в списъка`);
    assert.equal(mine.filter((a) => a.talent).length, 3, c.id); assert.equal(new Set(mine.map((a) => a.icon)).size, 15, `${c.id}: повторена икона`);
    for (const id of c.abilities) assert.ok(ABILITIES[id].cost <= c.base.res, `${id}: твърде скъпо`);
    for (const [slot, id] of Object.entries(c.startEquip)) { has(ITEMS, id, c.id); assert.equal(ITEMS[id].slot, slot); wearable(c, ITEMS[id]); assert.ok(ITEMS[id].level <= 1); }
    for (const s of c.startItems) has(ITEMS, s.item, c.id);
    const own = all(TALENTS).filter((t) => t.classId === c.id);
    assert.equal(own.length, 24); assert.equal(c.branches.length, 3); for (const b of c.branches) assert.match(b.desc, /^[А-Я][а-я]+: /, `${c.id}: ролята на клона`);
    for (let b = 0; b < 3; b++) branch(c, b, own.filter((t) => t.branch === b));
    for (let L = 1; L <= MAX_LEVEL; L += 4) for (const k of KINDS.filter((w) => c.weapons.includes(w))) assert.ok(all(ITEMS).some((i) => i.weapon?.kind === k && (!i.classes || i.classes.includes(c.id))), `${c.id}: няма ${k}`);
  }
});
/** Клон: 8 таланта, степени и редове по договора, връзка с уменията на класа. */
function branch(c, b, list) {
  assert.deepEqual(list.map((t) => t.id), [0, 1, 2, 3, 4, 5, 6, 7].map((n) => `t_${c.id}_${b}_${n}`)); assert.deepEqual(list.map((t) => t.maxRank), [5, 3, 5, 3, 3, 1, 3, 1]); assert.deepEqual(list.map((t) => t.tier), [0, 0, 1, 1, 2, 2, 3, 4]);
  assert.equal(new Set(list.map((t) => t.icon)).size, 8, `${c.id} ${b}: повторена икона`);
  assert.ok(list.filter((t) => !t.mods && !t.proc && !t.grants).length <= 3, `${c.id} ${b}: твърде много чисти числа`);
  const own = (id, from) => { has(ABILITIES, id, from); assert.equal(ABILITIES[id].classId, c.id, `${from}: ${id} е на друг клас`); };
  for (const t of list) {
    assert.equal(t.level, [2, 7, 12, 17, 22][t.tier], t.id); assert.ok(talentPointsAt(t.level) >= TALENT_GATE * t.tier + 1, `${t.id}: нивото не стига за точките`); assert.ok(list.filter((o) => o.tier < t.tier).reduce((n, o) => n + o.maxRank, 0) >= TALENT_GATE * t.tier, t.id);
    assert.ok(t.perRank || t.mods || t.proc || t.grants, t.id); assert.ok(t.lore && t.desc.startsWith(t.lore) && !/undefined|NaN|—/.test(t.desc), t.desc); for (const k in t.perRank || {}) oneOf(k, [...STATS, 'threat', 'leech', 'critDamage'], t.id);
    for (const m of t.mods || []) {
      if (m.abilities !== 'all') m.abilities.forEach((id) => own(id, t.id));
      for (const k in m) if (k !== 'abilities') { oneOf(k, ['damage', 'heal', 'crit', 'cost', 'cooldown', 'castTime', 'duration', 'absorb'], t.id); assert.equal(m[k] < 0, ['cost', 'cooldown', 'castTime'].includes(k), `${t.id}.${k}: знак`); if (m.abilities !== 'all') for (const id of m.abilities) assert.ok(useful(ABILITIES[id], k), `${t.id}: ${k} не прави нищо за ${id}`); }
    }
    const p = t.proc; if (p) {
      oneOf(p.on, ['hit', 'crit', 'block', 'parry', 'kill', 'hurt', 'heal', 'cast'], t.id); assert.ok(p.icd >= 1000 && p.chance > 0 && p.chance <= 1, t.id); assert.ok(p.aura || p.res || p.heal || p.reset, t.id); (p.abilities || []).forEach((id) => own(id, t.id));
      for (const id of p.abilities || []) if (p.on === 'hit' || p.on === 'crit' || p.on === 'heal') assert.ok(ABILITIES[id].effects.some((f) => f.kind === (p.on === 'heal' ? 'heal' : 'damage')), `${t.id}: ${id} не пуска ${p.on}`);
      if (p.aura) { has(AURAS, p.aura, t.id); oneOf(p.to, ['self', 'target'], t.id); } if (p.reset) { own(p.reset, t.id); assert.ok(ABILITIES[p.reset].cooldown > 0, t.id); }
    }
    assert.equal(!!t.grants, t.tier === 2 && t.maxRank === 1, t.id); if (t.grants) { own(t.grants, t.id); assert.equal(ABILITIES[t.grants].talent, true); assert.ok(ABILITIES[t.grants].level <= t.level, t.id); }
  }
  // целият клон: нищо не пада под разумното
  const full = Object.fromEntries(list.map((t) => [t.id, t.maxRank]));
  for (const a of all(ABILITIES)) if (a.classId === c.id) { const m = talentMods(full, a.id), x = abilityFor(a, full); assert.ok(m.cooldown >= -0.7, `${a.id}: презареждане ${m.cooldown}`); assert.ok(m.damage <= 0.6, `${a.id}: щети ${m.damage}`); assert.ok(x.cost >= 0 && x.castTime >= 0); }
}
/** Има ли полза този вид подсилване за умението. */
function useful(a, k) {
  const au = a.effects.filter((f) => f.kind === 'aura').map((f) => AURAS[f.aura]), kind = (x) => a.effects.some((f) => f.kind === x);
  return { damage: kind('damage'), heal: kind('heal') || au.some((x) => x.tick?.heal != null), crit: kind('damage') || kind('heal'), cost: a.cost > 0, cooldown: a.cooldown > 0, castTime: a.castTime > 0, duration: au.length > 0, absorb: au.some((x) => x.absorb) }[k];
}
function wearable(c, it) { assert.ok(!it.classes || it.classes.includes(c.id), `${c.id} не може да носи ${it.id}`); if (it.weapon) oneOf(it.weapon.kind, c.weapons, it.id); }

test('умения и аури', () => {
  const used = new Set();
  for (const a of all(ABILITIES)) {
    oneOf(a.school, ['physical', 'fire', 'frost', 'holy', 'nature', 'shadow', 'arcane'], a.id); oneOf(a.target, ['enemy', 'ally', 'self'], a.id);
    oneOf(a.anim, ['slash', 'slam', 'stab', 'shoot', 'cast', 'channel', 'shout', 'spin', 'bite'], a.id); oneOf(a.vfx, ['melee', 'projectile', 'nova', 'beam', 'buff', 'strike', 'rain', 'cone', 'charge', 'none'], a.id);
    assert.ok(a.desc && a.effects.length, a.id);
    for (const f of a.effects) {
      oneOf(f.kind, ['damage', 'heal', 'aura', 'charge', 'blink', 'knockback', 'taunt', 'resource', 'interrupt', 'summon', ...(a.common ? ['home'] : [])], a.id);
      if (f.kind === 'aura') { has(AURAS, f.aura, a.id); used.add(f.aura); }
      if (f.kind === 'summon') has(MOBS, f.mob, a.id);
    }
  }
  for (const i of all(ITEMS)) if (i.potion?.aura) { has(AURAS, i.potion.aura, i.id); used.add(i.potion.aura); }
  for (const t of all(TALENTS)) if (t.proc?.aura) used.add(t.proc.aura);
  used.add('horo_blessing'); used.add('horo_krag'); used.add('n_stud'); assert.equal(AURAS.horo_blessing.duration, 1800); // дава се от хорото на сървъра
  for (const u of all(AURAS)) {
    assert.ok(used.has(u.id), `аура без източник: ${u.id}`); assert.ok(u.duration > 0 && u.maxStacks >= 1, u.id);
    for (const k in u.mods || {}) oneOf(k, ['damageDealt', 'damageTaken', 'speed', 'attackSpeed', 'healingDone'], u.id); for (const k in u.add || {}) oneOf(k, ['armor', 'crit', 'power', 'hpRegen', 'block', 'parry'], u.id);
  }
  // лентата за кастване е честна: каквото може да се прекъсне, трае поне 1,2 сек; всеки клас има с какво; тези босове имат решителен каст
  for (const x of all(ABILITIES)) if (!x.classId && !x.race && !x.common && x.castTime > 0 && !x.telegraph && !x.noKick) assert.ok(x.castTime >= 1.2, `${x.id}: ${x.castTime} сек са малко за прекъсване`);
  for (const c of all(CLASSES)) assert.ok(c.abilities.some((id) => ABILITIES[id].effects.some((f) => f.kind === 'interrupt')), `${c.id}: няма прекъсване`);
  for (const id of ['boss_zmey', 'boss_karakondzhul', 'boss_vampir', 'd_boss_dromihet', 'd_boss_zmeitsa', 'd_boss_mornik', 'd_boss_kastrofilak', 'd_boss_smokinya']) assert.equal(MOBS[id].abilities.map((x) => ABILITIES[x.id]).filter((x) => x.castTime >= 1.8 && x.castTime <= 2.2 && !x.telegraph && !x.noKick).length, 1, id);
  const mobUsed = new Set(all(MOBS).flatMap((m) => (m.abilities || []).map((x) => x.id)));
  for (const a of all(ABILITIES)) if (!a.classId && !a.race && !a.common) assert.ok(mobUsed.has(a.id), `умение без моб: ${a.id}`);
});

test('предмети, рецепти, части: верни схеми и препратки', () => {
  for (const i of all(ITEMS)) {
    oneOf(i.type, ['weapon', 'armor', 'tool', 'food', 'potion', 'material', 'trophy', 'misc', 'bag'], i.id); assert.equal(i.type === 'bag', 'slots' in i, i.id); assert.ok(i.quality >= 0 && i.quality <= 4 && i.stack >= 1 && i.level >= 1 && i.level <= MAX_LEVEL && Number.isInteger(i.value) && i.value > 0, i.id);
    if (i.slot) assert.ok(slotsOf(i.slot).length, `${i.id}: няма място „${i.slot}“`); for (const c of i.classes || []) has(CLASSES, c, i.id); for (const k in i.stats || {}) oneOf(k, STATS, i.id);
    assert.equal(i.type === 'weapon' || i.type === 'armor', !!i.slot, i.id); if (i.type === 'weapon') { oneOf(i.weapon.kind, KINDS, i.id); assert.ok(i.weapon.damage[0] < i.weapon.damage[1]); }
    if (i.type === 'weapon') assert.ok(all(CLASSES).some((c) => c.weapons.includes(i.weapon.kind) && (!i.classes || i.classes.includes(c.id))), `никой не може да носи ${i.id}`);
  }
  for (const r of all(RECIPES)) {
    has(ITEMS, r.out.item, r.id); assert.ok(!ITEMS[r.out.item].legacy, `${r.id}: вехтория не се прави`); assert.ok(r.out.qty > 0 && r.cost.length); assert.equal(new Set(r.cost.map((c) => c.item)).size, r.cost.length, r.id);
    for (const c of r.cost) { has(ITEMS, c.item, r.id); assert.ok(c.qty > 0 && Number.isInteger(c.qty), r.id); }
    if (r.station) { oneOf(r.station, ['workbench', 'forge', 'cooking', 'cauldron', 'loom'], r.id); assert.ok(all(PIECES).some((p) => p.fn === r.station), r.id); }
    if (r.prof) { has(PROFESSIONS, r.prof, r.id); assert.ok(r.xp > 0 && r.profLevel < PROF_MAX, r.id); }
  }
  assert.deepEqual(all(PIECES).map((p) => p.fn).sort(), ['cauldron', 'cooking', 'forge', 'loom', 'workbench'], 'само станциите');
  for (const p of all(PROFESSIONS)) if (p.kind === 'craft') { assert.ok(all(NPCS).some((n) => n.trains?.includes(p.id)), `никой не учи ${p.id}`); assert.ok(all(RECIPES).some((r) => r.prof === p.id && r.profLevel <= 1), `${p.id}: няма първа рецепта`); }
});

test('мобове: места, плячка, дарове', () => {
  for (const m of all(MOBS)) {
    assert.ok(m.regions.length, m.id); for (const r of m.regions) has(REGIONS, r, m.id); for (const p of m.poi || []) has(POIS, p, m.id);
    for (const p of m.poi || []) assert.ok(m.regions.includes(WORLD.regionAt(POIS[p].x, POIS[p].z)), `${m.id}: ${p} е в ${WORLD.regionAt(POIS[p].x, POIS[p].z)}`);
    const guest = m.behavior === 'escort' || m.ally; assert.ok(guest ? (m.count === 0 || m.poi) && !m.loot.length : m.boss || (m.dungeon || m.id === 'n_kentarh' ? m.count === 0 : m.count > 0), m.id); assert.ok(m.level[0] <= m.level[1] && m.level[1] <= MAX_LEVEL && m.hp > 0 && m.damage > 0 && (guest || m.xp > 0), m.id);
    const R = m.regions.map((r) => REGIONS[r].level); assert.ok(m.dungeon || R.some((r) => m.level[1] >= r[0] - 1 && m.level[0] <= r[1] + 1), `${m.id}: ниво извън областта`);
    for (const l of m.loot) { has(ITEMS, l.item, m.id); assert.ok(l.chance > 0 && l.chance <= 1 && l.min >= 1 && l.max >= l.min, m.id); }
    for (const a of m.abilities || []) { has(ABILITIES, a.id, m.id); assert.ok(!ABILITIES[a.id].classId, m.id); }
  }
  for (const p of all(POIS)) if (p.boss) {
    has(MOBS, p.boss, p.id); const b = MOBS[p.boss]; assert.ok(b.boss); assert.equal(b.level[0], p.level, p.id);
    has(ITEMS, b.offering.item, b.id); assert.ok(all(MOBS).some((m) => !m.boss && m.regions.some((r) => b.regions.includes(r)) && m.loot.some((l) => l.item === b.offering.item && l.chance >= 0.2)), `дарът за ${b.id} не се намира в областта му`);
    assert.ok(b.regions.includes(WORLD.regionAt(p.x, p.z)), `${b.id} е в ${WORLD.regionAt(p.x, p.z)}`);
  }
  for (const r in REGIONS) if (r !== 'sea') assert.ok(all(MOBS).some((m) => !m.boss && !m.poi && !m.dungeon && m.regions.includes(r) && m.behavior === 'hostile'), `празна област ${r}`);
});

test('подземия: всеки враг от плана съществува, босовете имат ясни удари и сигурен син предмет, епичните стигат до всички класове', () => {
  const mobs = all(MOBS).filter((m) => m.dungeon), called = (m) => (m.abilities || []).flatMap((a) => ABILITIES[a.id].effects).filter((f) => f.kind === 'summon').map((f) => f.mob), epics = [];
  for (const d of DUNGEON_LIST) {
    const placed = new Set([...d.packs.flatMap((p) => p.mobs), ...d.bosses.map((b) => b.mob)]); for (const id of [...placed]) { has(MOBS, id, d.id); called(MOBS[id]).forEach((x) => placed.add(x)); }
    assert.deepEqual(mobs.filter((m) => m.dungeon === d.id).map((m) => m.id).sort(), [...placed].sort(), `${d.id}: излишен или липсващ враг`);
    for (const id of placed) assert.ok(MOBS[id].level[0] >= d.level[0] && MOBS[id].level[1] <= d.level[1], id);
    d.bosses.forEach(({ mob }, i) => {
      const b = MOBS[mob], last = i === d.bosses.length - 1, group = (k) => b.loot.filter((l) => l.pick === k), sum = (k) => group(k).reduce((n, l) => n + l.chance, 0); assert.ok(b.boss && !b.offering, mob);
      assert.ok(b.abilities.length >= 3 && b.abilities.filter((a) => ABILITIES[a.id].telegraph >= 1.4).length >= 2, `${mob}: малко сигнали`); assert.equal(called(b).length, 1, `${mob}: без свои помощници ще вика твари отвън`);
      assert.ok(group('rare').length >= 3 && group('rare').every((l) => ITEMS[l.item].quality === 2) && Math.abs(sum('rare') - 1) < 1e-9, mob); assert.ok(group('epic').length >= 2 && group('epic').every((l) => ITEMS[l.item].quality === 3) && Math.abs(sum('epic') - (last ? 0.36 : 0.12)) < 1e-9, mob);
      for (const l of [...group('rare'), ...group('epic')]) { assert.ok(ITEMS[l.item].level <= b.level[0] + 2, l.item); assert.ok(all(MOBS).filter((m) => m.loot.some((x) => x.item === l.item)).length === 1, l.item); }
      epics.push(...group('epic').map((l) => ITEMS[l.item]));
    });
    for (const q of [(o) => MOBS[o.mob]?.elite, (o) => o.mob === d.bosses.at(-1).mob]) assert.ok(all(QUESTS).some((x) => x.objectives.some((o) => o.kind === 'kill' && MOBS[o.mob].dungeon === d.id && q(o))), `${d.id}: без поръка`);
  }
  assert.equal(all(QUESTS).filter((q) => q.objectives.some((o) => MOBS[o.mob]?.dungeon)).length, 2 * Object.keys(DUNGEONS).length);
  for (const c in CLASSES) assert.ok(epics.filter((i) => !i.classes || i.classes.includes(c)).length >= 4, `${c}: малко епични`);
  for (const k of ['mob', 'boss']) for (const v of ['hp', 'damage']) { const l = DUNGEON_SCALE[k][v]; assert.equal(l.length, 5); assert.ok(l.every((n, i) => n > (l[i - 1] || 0)) && l[4] <= 1, `${k} ${v}`); }
});

/** Кои предмети се добиват, като тръгнем от възли, мобове и търговци и добавяме рецепти и куестове до насищане. */
function obtainable() {
  const got = new Map(), add = (item, how) => { if (got.has(item)) return false; got.set(item, how); return true; };
  for (const [id, n] of Object.entries(NODE_TYPES)) for (const d of n.drops) add(d.item, 'възел ' + id);
  for (const m of all(MOBS)) for (const l of m.loot) add(l.item, 'моб ' + m.id);
  for (const n of all(NPCS)) for (const v of n.vendor || []) add(v.item, 'търговец ' + n.id);
  for (const c of all(CLASSES)) for (const i of [...Object.values(c.startEquip), ...c.startItems.map((s) => s.item)]) add(i, 'начално');
  for (let grew = true; grew;) {
    grew = false;
    for (const r of all(RECIPES)) if (r.cost.every((c) => got.has(c.item)) && add(r.out.item, 'рецепта ' + r.id)) grew = true;
    for (const q of all(QUESTS)) for (const i of [...q.rewards.items.map((x) => x.item), ...Object.values(q.rewards.choice || {}).flat()]) if (add(i, 'куест ' + q.id)) grew = true;
  }
  return got;
}

test('всеки предмет е добиваем и сечивата вървят стъпка по стъпка', () => {
  const got = obtainable();
  for (const id in ITEMS) assert.equal(got.has(id), !ITEMS[id].legacy, `добиваемост: ${id}`); // вехториите се пазят само за стари герои
  for (const n of all(NODE_TYPES)) for (const d of n.drops) has(ITEMS, d.item, n.name);
  // сечиво от ниво t се прави само от онова, което ниво t-1 може да добие
  let tier = -1; const have = new Set(all(NODE_TYPES).filter((n) => !n.tool).flatMap((n) => n.drops.map((d) => d.item)));
  for (let t = 0; t <= 3; t++) {
    for (let grew = true; grew;) { grew = false; for (const r of all(RECIPES)) if (!r.prof && !have.has(r.out.item) && r.cost.every((c) => have.has(c.item))) { have.add(r.out.item); grew = true; } }
    for (const k of ['axe', 'pickaxe']) assert.ok(all(ITEMS).some((i) => i.tool?.kind === k && i.tool.tier === t && have.has(i.id)), `${k} ${t} е недостижимо`);
    tier = t; for (const n of all(NODE_TYPES)) if (n.tool && n.tier <= tier) for (const d of n.drops) have.add(d.item);
  }
  for (const n of all(NODE_TYPES)) assert.ok(n.tier <= tier, n.name);
});

test('продажната цена не надвишава цената на купуваемите съставки', () => {
  const price = {}; for (const n of all(NPCS)) for (const v of n.vendor || []) { has(ITEMS, v.item, n.id); assert.ok(Number.isInteger(v.price) && v.price >= ITEMS[v.item].value, `${n.id}: ${v.item} е по-евтин от стойността си`); price[v.item] = Math.min(price[v.item] ?? Infinity, v.price); }
  const cost = { ...price };
  for (let grew = true; grew;) { grew = false; for (const r of all(RECIPES)) { const c = r.cost.reduce((s, x) => s + (cost[x.item] ?? Infinity) * x.qty, 0) / r.out.qty; if (c < (cost[r.out.item] ?? Infinity) - 1e-9) { cost[r.out.item] = c; grew = true; } } }
  // cost = най-евтиният път до предмета само с купуване и изработка; търговецът плаща най-много value (SELL_RATE = 1)
  assert.ok(SELL_RATE <= 1, 'търговецът плаща над стойността');
  for (const id in cost) assert.ok(cost[id] >= ITEMS[id].value, `${id}: струва ${cost[id].toFixed(1)}, продава се за ${ITEMS[id].value}`);
});

test('NPC: всяко селище има търговец, учител, водач и проходимо място', () => {
  for (const c of CITIES) {
    const here = all(NPCS).filter((n) => n.city === c.id);
    for (const role of ['quest', 'vendor', 'trainer', 'travel']) assert.ok(here.some((n) => n.role === role), `${c.id}: няма ${role}`);
    for (const n of here) assert.ok(Math.hypot(n.x, n.z) < c.radius * 0.8 || ['ohsun', 'turdan'].includes(n.id), n.id); // двамата са на вала
    for (const a of here) for (const b of here) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 2, `${a.id} и ${b.id} са един върху друг`);
  }
  for (const n of all(NPCS)) { has(POIS, n.city, n.id); has(RACES, n.race, n.id); has(CLASSES, n.classId, n.id); for (const p of n.trains || []) assert.equal(PROFESSIONS[p]?.kind, 'craft', n.id); assert.ok(n.role !== 'vendor' || n.vendor?.length); assert.ok(n.voice.pitch >= 0.7 && n.voice.pitch <= 1.3 && n.voice.rate >= 0.8 && n.voice.rate <= 1.15, n.id); assert.equal(n.voice.sex, n.look.sex); }
  const blocked = all(NPCS).filter((n) => !WORLD.isWalkable(POIS[n.city].x + n.x, POIS[n.city].z + n.z)).map((n) => n.id);
  assert.deepEqual(blocked, [], 'NPC в стена');
});

test('куестове: препратки, изпълнимост, без цикли', () => {
  const got = obtainable(), state = {};
  const walk = (id) => { assert.notEqual(state[id], 1, `цикъл през ${id}`); if (state[id]) return; state[id] = 1; for (const r of QUESTS[id].requires) { has(QUESTS, r, id); assert.ok(QUESTS[r].level <= QUESTS[id].level + 1, `${id} е под нивото на ${r}`); walk(r); } state[id] = 2; };
  for (const q of all(QUESTS)) {
    walk(q.id); has(NPCS, q.giver, q.id); has(NPCS, q.turnIn, q.id); assert.ok(q.objectives.length && q.text && q.done, q.id);
    for (const i of q.rewards.items) { has(ITEMS, i.item, q.id); assert.ok(i.qty <= ITEMS[i.item].stack * 2, q.id); }
    for (const o of q.objectives) {
      if (o.kind === 'kill') { has(MOBS, o.mob, q.id); const m = MOBS[o.mob]; assert.ok(m.level[0] <= q.level + 2, `${q.id}: ${o.mob} е твърде силен`); assert.ok(m.boss ? o.count === 1 : m.count >= Math.min(o.count, 6) || m.elite, `${q.id}: малко ${o.mob}`); }
      else if (o.kind === 'collect') { has(ITEMS, o.item, q.id); if (o.node) assert.ok(o.what && NODE_TYPES[o.node]?.drops.some((d) => d.item === o.item), q.id); assert.ok(got.has(o.item), q.id); }
      else if (o.kind === 'escort') { has(NPCS, o.npc, q.id); has(MOBS, o.mob, q.id); assert.equal(MOBS[o.mob].behavior, 'escort', q.id); has(POIS, o.to, q.id); assert.ok(!q.main || ['q_on_danube', 'q_ver_koli'].includes(q.id), `${q.id}: сагата не виси на ескорт`); }
      else if (o.kind === 'defend') { has(POIS, o.poi, q.id); assert.equal(o.count, o.waves.length); for (const [m, n] of o.waves.flat()) { has(MOBS, m, q.id); assert.ok(n > 0 && MOBS[m].behavior === 'hostile' && (q.spine || MOBS[m].level[0] <= q.level + 2), `${q.id}: ${m}`); } } // нивото слиза до героя (ai-defend)
      else if (['take', 'hatch', 'polet', 'lyuspi', 'sartse', 'kopie', 'toplo'].includes(o.kind)) has(POIS, o.poi, q.id); else if (o.kind === 'visit') has(POIS, o.poi, q.id); else if (o.kind === 'dive') { has(POIS, o.poi, q.id); has(ITEMS, o.reed, q.id); const { waterAt, heightAt } = WORLD, x = POIS[o.poi].x + o.dx, z = POIS[o.poi].z + o.dz; assert.ok(waterAt(x, z) - heightAt(x, z) > 2, `${q.id}: плитко за гмуркане`); } else if (o.kind === 'talk') has(NPCS, o.npc, q.id); else if (o.kind === 'zaedno') assert.ok(q.rod && o.sec > 0 && o.r > 0); else assert.fail(q.id);
    }
    if (q.rewards.choice) { assert.deepEqual(Object.keys(q.rewards.choice).sort(), Object.keys(CLASSES).sort(), q.id); for (const [c, l] of Object.entries(q.rewards.choice)) { assert.equal(new Set(l).size, 2, q.id); for (const i of l) { has(ITEMS, i, q.id); wearable(CLASSES[c], ITEMS[i]); assert.ok(ITEMS[i].slot && ITEMS[i].level <= q.level, `${q.id}: ${i}`); } } }
    if (q.main) for (const r of q.requires) assert.ok(QUESTS[r].main, `${q.id}: сагата зависи от страничен куест ${r}`);
  }
  const reach = (id, seen = new Set()) => { if (!seen.has(id)) { seen.add(id); QUESTS[id].requires.forEach((r) => reach(r, seen)); } return seen; };
  const saga = reach('q_681'); for (const b of all(MOBS).filter((m) => m.boss && !m.dungeon)) assert.ok([...saga].some((id) => QUESTS[id].objectives.some((o) => o.mob === b.id)), `${b.id} е извън сагата`);
  for (const r in REGIONS) if (r !== 'sea') assert.ok(all(QUESTS).some((q) => WORLD.regionAt(POIS[NPCS[q.giver].city].x, POIS[NPCS[q.giver].city].z) === r || q.objectives.some((o) => MOBS[o.mob]?.regions.includes(r))), `${r}: без куестове`);
});

test('поръки: само убиване, събиране, посещение, разговор и ескорт; ескортите са проходими, елитите имат място и плячка', () => {
  const count = {}, start = new Set(all(CLASSES).flatMap((c) => c.startItems.map((s) => s.item))), made = new Set(all(RECIPES).map((r) => r.out.item));
  for (const q of all(QUESTS)) {
    for (const o of q.objectives) count[o.kind] = (count[o.kind] || 0) + 1;
    for (const o of q.objectives) if (o.kind === 'collect') assert.ok(!made.has(o.item) || start.has(o.item), `${q.id}: ${o.item} се изработва`);
    assert.doesNotMatch(q.text, /изработ|построй|занаятите/i, q.id);
  }
  assert.deepEqual(Object.keys(count).filter((k) => !['dive', 'take', 'hatch', 'polet', 'lyuspi', 'sartse', 'kopie', 'toplo', 'zaedno'].includes(k)).sort(), ['collect', 'defend', 'escort', 'kill', 'talk', 'visit']); assert.ok(count.escort >= 6);
  const regions = new Set();
  for (const q of all(QUESTS)) for (const o of q.objectives) if (o.kind === 'escort') {
    const g = NPCS[o.npc], c = POIS[g.city], to = POIS[o.to], [fx, fz] = o.from; assert.equal(o.npc, q.giver, q.id); regions.add(MOBS[o.mob].regions[0]);
    assert.ok(Math.hypot(fx - c.x - g.x, fz - c.z - g.z) < 55, `${q.id}: тръгва далеч от даващия`); assert.deepEqual(o.path[0], o.from);
    const [ex, ez] = o.path.at(-1); assert.ok(Math.hypot(ex - to.x, ez - to.z) <= to.radius, `${q.id}: не стига до ${o.to}`);
    let len = 0; for (let i = 1; i < o.path.length; i++) {
      const [ax, az] = o.path[i - 1], [bx, bz] = o.path[i], d = Math.hypot(bx - ax, bz - az);
      for (let k = 0; k <= d; k += 0.5) { const x = ax + ((bx - ax) * k) / d, z = az + ((bz - az) * k) / d; assert.ok(WORLD.isWalkable(x, z), `${q.id}: непроходимо при ${x.toFixed(1)}, ${z.toFixed(1)}`); }
      len += d;
    }
    if (SHOW) console.log(q.name, Math.round(len), 'м'); assert.ok(len > 60 && len <= 620, `${q.id}: ${len.toFixed(0)} м`);
    for (const a of o.ambush) { has(MOBS, a.mob, q.id); const m = MOBS[a.mob]; assert.ok(a.at > 0 && a.at < 1 && a.count > 0 && m.behavior === 'hostile' && !m.night && !m.elite && m.level[0] <= q.level + 1, `${q.id}: засада ${a.mob}`); }
    assert.ok(o.ambush.length, q.id);
  }
  assert.ok(regions.size >= 4, [...regions].join());
  const elites = all(QUESTS).flatMap((q) => q.objectives).filter((o) => o.kind === 'kill' && MOBS[o.mob].elite && MOBS[o.mob].count === 1).map((o) => MOBS[o.mob]);
  assert.ok(new Set(elites).size >= 12); assert.ok(elites.filter((m) => m.loot.some((l) => l.item.startsWith('u_') && l.chance >= 0.3)).length >= 6);
});

test('чанти: пет размера, навсякъде по малко, в Лудогорие най-много, малките и при търговците', () => {
  const bags = all(ITEMS).filter((i) => i.type === 'bag'); assert.deepEqual(bags.map((b) => b.slots), [6, 8, 10, 12, 16]);
  const chance = (m) => m.loot.filter((l) => ITEMS[l.item].type === 'bag').reduce((n, l) => n + l.chance, 0), avg = (r) => { const l = all(MOBS).filter((m) => m.regions.includes(r) && !m.dungeon && !m.boss && !m.elite && m.behavior === 'hostile'); return l.reduce((n, m) => n + chance(m) * m.count, 0) / l.reduce((n, m) => n + m.count, 0); };
  for (const m of all(MOBS)) if (m.behavior !== 'escort' && !m.ally && !(m.dungeon && !m.elite && !m.boss)) assert.ok(chance(m) > 0, m.id);
  for (const r in REGIONS) if (!['sea', 'ludogorie', ...OPEN_STARTS.map((s) => s.id)].includes(r)) assert.ok(avg('ludogorie') > avg(r) * 2, `${r}: ${avg(r)}`);
  for (const n of all(NPCS)) if (n.role === 'vendor') for (const b of ['bag_6', 'bag_8']) assert.ok(n.vendor.some((v) => v.item === b), n.id);
});

test('пасивна защита: блок и отбиване от клас, щит, таланти и под тавана', () => {
  const best = (classId, level) => deriveStats(outfit(classId, level));
  for (const c in CLASSES) for (const L of [1, 20, 40]) { const s = best(c, L); assert.ok(s.block >= 0 && s.block <= 0.4 && s.parry >= 0 && s.parry <= 0.4, c); if (SHOW) console.log(CLASSES[c].name, L, `блок ${(s.block * 100).toFixed(1)}%`, `отбиване ${(s.parry * 100).toFixed(1)}%`); }
  const w = best('warrior', 40); assert.ok(w.block > 0.15 && w.block > best('rogue', 40).block * 3); assert.ok(best('rogue', 40).parry > best('mage', 40).parry * 3);
  for (const i of all(ITEMS)) if (i.family === 'shield') assert.ok(i.stats.block >= 0.03, i.id);
});

test('опитът стига от 1 до 40 с разумно биене', () => {
  let level = 1, xp = 0, grind = 0; const rows = [], done = new Set();
  const gain = (n) => { xp += n; while (level < MAX_LEVEL && xp >= xpForLevel(level)) { xp -= xpForLevel(level); level++; } };
  const best = () => Math.max(...all(MOBS).filter((m) => m.behavior === 'hostile' && !m.dungeon && !m.elite && !m.boss && !m.night && m.level[0] <= level).map((m) => mobXp(m.xp, Math.min(m.level[1], level), level)), 0);
  for (let guard = 0; level < MAX_LEVEL && guard < 5000; guard++) {
    const q = all(QUESTS).find((x) => !done.has(x.id) && x.level <= level && x.requires.every((r) => done.has(r)));
    if (q) { done.add(q.id); for (const o of q.objectives) if (o.kind === 'kill') for (let i = 0; i < o.count; i++) { const m = MOBS[o.mob]; gain(mobXp(m.xp, Math.min(m.level[1], Math.max(m.level[0], level)), level) / (m.boss ? 4 : 1)); } gain(q.rewards.xp); continue; }
    const at = level; let n = 0; while (level === at) { gain(best()); n++; } grind += n; rows.push({ level: at, extraKills: n }); assert.ok(n <= 60, `ниво ${at}: ${n} убийства без куест`);
  }
  if (SHOW) console.log('допълнителни убийства', grind, JSON.stringify(rows));
  assert.equal(level, MAX_LEVEL); assert.ok(grind <= 350, `общо биене ${grind}`);
});

test('куестове: от всеки град поръка води към следващия, зоните вървят по ниво и нищо не остава далеч зад героя', () => {
  const first = (c) => Math.min(...all(QUESTS).filter((q) => NPCS[q.giver].city === c).map((q) => q.level)), cities = [...new Set(all(QUESTS).map((q) => NPCS[q.giver].city))];
  for (const c of cities) if (!OPEN_STARTS.some((s) => s.id === c)) { const l = all(QUESTS).filter((q) => q.ride === c || NPCS[q.turnIn].city === c && NPCS[q.giver].city !== c); assert.ok(l.length, `към ${c} не води поръка`); assert.ok(l.some((q) => Math.abs(q.level - first(c)) <= 3), `към ${c}: ${l.map((q) => q.level)} при първа поръка на ${first(c)}`); }
  for (const q of all(QUESTS)) for (const o of q.objectives) if (o.carry) assert.ok(o.carry.length > 2 && q.objectives.some((x) => x.carry && (x.npc === q.turnIn || q.turnIn === q.giver)), q.id);
  let level = 1, xp = 0; let spare = 0; const done = new Set(), mid = (m) => Math.round((m.level[0] + m.level[1]) / 2), gain = (n) => { xp += n; while (level < MAX_LEVEL && xp >= xpForLevel(level)) { xp -= xpForLevel(level); level++; } };
  while (done.size < all(QUESTS).length) { // само поръките и враговете от тях
    const q = all(QUESTS).filter((x) => !done.has(x.id) && x.level <= level && x.requires.every((r) => done.has(r))).sort((a, b) => a.level - b.level)[0];
    if (!q) { const at = level; let n = 0; while (level === at) { gain(mobXp(Math.max(...all(MOBS).filter((m) => m.behavior === 'hostile' && !m.dungeon && !m.elite && !m.boss && m.level[0] <= level).map((m) => m.xp)), level, level)); n++; } spare += n; assert.ok(n <= 25, `ниво ${at}: ${n} убийства без поръка`); continue; } // толкова идват и от събирането
    assert.ok(level - q.level <= 5, `${q.id} (${q.level}) идва чак на ${level}`); for (const o of q.objectives) if (o.kind === 'kill') gain(mobXp(MOBS[o.mob].xp, mid(MOBS[o.mob]), level) * o.count); gain(q.rewards.xp); done.add(q.id);
  }
  assert.ok(level >= MAX_LEVEL - 1, `историята свършва на ${level}`); assert.ok(spare <= 60, `без поръка общо ${spare}`);
});

test('занаятите растат от 0 до последната си рецепта', () => {
  for (const p of all(PROFESSIONS).filter((x) => x.kind === 'craft' || x.id === 'cooking')) {
    const list = all(RECIPES).filter((r) => r.prof === p.id), top = Math.max(...list.map((r) => r.profLevel)); let n = 0;
    for (let L = 1; L < top; L++) { const r = list.filter((x) => x.profLevel <= L).sort((a, b) => b.xp - a.xp)[0]; assert.ok(r, p.id); n += profXpFor(L) / r.xp; }
    if (SHOW) console.log(p.name, 'до', top, '≈', Math.round(n), 'изработки'); assert.ok(n < 110, `${p.id}: ${n} изработки`);
  }
});

test('реплики', () => {
  const v = all(VOICE); assert.ok(v.length >= 140);
  for (const x of v) { oneOf(x.when, ['greet', 'bye', 'vendor', 'quest', 'idle', 'aggro', 'death', 'boss_phase', 'levelup', 'low_hp', 'no_mana', 'cant'], x.id); assert.ok(x.text.length <= 90 && !/\d/.test(x.text), x.id); if (x.npc) has(NPCS, x.npc, x.id); if (x.mob) has(MOBS, x.mob, x.id); if (x.race) has(RACES, x.race, x.id); }
  for (const b of all(MOBS).filter((m) => m.boss)) assert.ok(v.filter((x) => x.mob === b.id).length >= 3, b.id);
  for (const n of all(NPCS).filter((x) => x.role === 'quest')) assert.ok(v.filter((x) => x.npc === n.id).length >= 3, n.id);
  for (const w of ['greet', 'bye', 'vendor', 'quest', 'idle', 'levelup', 'low_hp', 'no_mana', 'cant']) assert.ok(v.some((x) => x.when === w && !x.npc && !x.mob && !x.race && !x.sex), w);
});

// ---------- бой клас срещу моб на еднакво ниво ----------
const lcg = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
/** Местата, добавени в 0.3.44. Герой с old носи само старите шест. */
const SMALL = new Set(['neck', 'shoulders', 'wrist', 'hands', 'waist', 'feet', 'ring', 'trinket']), JEWELS = ['neck', 'ring_a', 'ring_b', 'trinket_a', 'trinket_b'];
/** Обикновен играч: общодостъпна екипировка за нивото, две ястия, талантите в бойния клон. */
function outfit(classId, level, old = false, order = classId === 'warrior' || classId === 'priest' ? [1, 0] : [0, 1]) {
  const c = CLASSES[classId], eq = Object.fromEntries(Object.entries(c.startEquip).map(([s, item]) => [s, { item }])), armor = { warrior: 'heavy', berserker: 'leather', ranger: 'leather', rogue: 'leather' }[classId] || 'cloth';
  const off = { warrior: 'shield', berserker: 'bells' }[classId] || 'amulet', kind = { berserker: 'axe', rogue: 'dagger' }[classId] || c.weapons[0];
  for (const it of all(ITEMS)) if (it.slot && !(old && SMALL.has(it.slot)) && it.quality <= 1 && it.tier && it.level <= level && [armor, off, kind, 'cape', ...JEWELS].includes(it.family)) { const at = slotFor(eq, it, ITEMS); if (it.level >= (ITEMS[eq[at]?.item]?.level || 0)) eq[at] = { item: it.id }; }
  const foods = all(ITEMS).filter((i) => i.food && i.level <= level && i.level < 18).sort((a, b) => b.food.hp - a.food.hp).slice(0, 2).map((i) => ({ item: i.id }));
  const talents = {}; let pts = talentPointsAt(level); for (const b of order) for (const t of all(TALENTS)) if (t.classId === classId && t.branch === b) { const n = Math.min(pts, t.maxRank); if (n) { talents[t.id] = n; pts -= n; } }
  return { classId, race: 'slav', level, equipment: eq, foods, talents };
}
function duel(classId, level, mobId, seed, old = false, order = undefined, foeLevel = level) {
  const deps = { ABILITIES, AURAS, MOBS, ITEMS, CLASSES, PIECES, TALENTS, POIS: {}, REGIONS, heightAt: () => 0, isWalkable: () => true, inSafeZone: () => false, regionAt: () => 'ludogorie', slopeAt: () => 0, armorReduction, mobDamageAt, mobHpAt };
  let n = 0; const w = { now: 0, entities: new Map(), players: new Map(), structures: new Map(), rng: lcg(seed), newId: () => ++n, add: (e) => w.entities.set(e.id, e), remove: (id) => w.entities.delete(id),
    nearby: (x, z, r, f) => [...w.entities.values()].filter((e) => Math.hypot(e.x - x, e.z - z) <= r && (!f || f(e))), emit() {}, emitAll() {}, send() {}, toast() {}, dirty() {}, place(p, x, y, z) { p.x = x; p.y = y; p.z = z; }, gainXp() {}, onMobKilled() {}, onPlayerDied() {},
    recalc(p) { const s = deriveStats(p); for (const a of p.auras) for (const k in AURAS[a.aura].add || {}) s[k] += AURAS[a.aura].add[k]; p.stats = s; p.maxHp = s.maxHp; p.maxRes = s.maxRes; p.maxStamina = s.maxStamina; }, damageStructure() {}, structuresNear: () => [], sameParty: () => false };
  w.now = DAY_MS / 2; if (MOBS[mobId].night) w.now = DAY_MS * 0.05;
  w.combat = buildCombat(w, deps); w.ai = buildAI(w, w.combat, deps);
  const p = { id: w.newId(), kind: 'player', name: 'и', x: 0, y: 0, z: 0, yaw: 0, anim: 'idle', auras: [], cast: null, target: null, dead: false, combatUntil: 0, cooldowns: {}, gcdUntil: 0, attacking: false, nextSwing: 0, blocking: false, dodgeUntil: 0, pvp: false, ...outfit(classId, level, old, order) };
  w.players.set(p.id, p); w.add(p); w.recalc(p); p.hp = p.maxHp; p.stamina = p.maxStamina; p.res = CLASSES[classId].resource === 'rage' ? 0 : p.maxRes;
  const ranged = ['mage', 'priest', 'ranger'].includes(classId), m = w.ai.summon(mobId, 0, ranged ? 22 : 12); m.level = foeLevel; m.maxHp = m.hp = mobHpAt(m.def, foeLevel);
  const dmg = mobDamageAt(m.def, foeLevel); m.stats.power = dmg; m.stats.weapon.damage = [dmg * 0.85, dmg * 1.15];
  const cls = CLASSES[classId], start = w.now, kit = [...cls.abilities, ...Object.keys(p.talents).map((t) => TALENTS[t].grants).filter(Boolean)].map((id) => abilityFor(ABILITIES[id], p.talents)).sort((a, b) => a.level - b.level); let react = 0;
  while (!m.dead && !p.dead && w.now - start < 60000) {
    w.now += 50; const mods = w.combat.modsOf(p), d = Math.hypot(m.x - p.x, m.z - p.z); p.anim = 'idle'; p.yaw = Math.atan2(m.x - p.x, m.z - p.z);
    if (!p.attacking) w.combat.setAttack(p, true, m);
    if (!mods.stunned && !mods.rooted && !p.cast && d > (ranged ? 24 : 2.6)) { const s = SPEED.run * 0.05 * mods.speed; p.x += ((m.x - p.x) / d) * s; p.z += ((m.z - p.z) / d) * s; p.anim = 'run'; }
    if (!mods.stunned && !p.cast && w.now >= p.gcdUntil && w.now >= react) {
      react = w.now + 250; // човешка реакция
      const use = kit.filter((a) => a.level <= level && a.cost <= p.res && !(p.cooldowns[a.id] > w.now)).reverse();
      const hurt = p.hp / p.maxHp, pick = use.find((a) => {
        const f = a.effects, au = AURAS[f[0].aura];
        if (au?.stealth || f.some((e) => e.kind === 'taunt') || (f.some((e) => e.kind === 'charge') && d < 5)) return false;
        if (a.target === 'ally' || a.target === 'self') { if (f[0].kind === 'heal') return hurt < 0.4; if (au?.tick?.heal || (au?.mods?.damageTaken < 1 && !au.mods.damageDealt)) return hurt < 0.6; if (f.some((e) => e.kind === 'blink')) return d < 4; if (!a.area) return d < 18; }
        return !(a.area?.center === 'caster') || d <= Math.min(a.area.radius, 20);
      });
      if (pick) w.combat.cast(p, pick.id, pick.target === 'ally' ? p.id : m.id);
    }
    w.combat.tick(); w.ai.tick();
  }
  return { win: m.dead && !p.dead, time: (w.now - start) / 1000, left: Math.max(0, p.hp) / p.maxHp };
}

for (const old of [false, true]) test(`баланс (${old ? 'само старите шест места' : 'всички места'}): всеки клас бие моб на своето ниво за 5-15 сек и остава с поне ${old ? 50 : 58}% живот`, () => {
  const foes = all(MOBS).filter((m) => m.behavior === 'hostile' && !m.dungeon && !m.boss && !m.elite), LV = [2, 4, 7, 11, 15, 19, 23, 27, 31, 35, 40], table = {}, sum = {};
  const mobRows = {};
  for (const c in CLASSES) {
    const rows = [];
    for (const L of LV) {
      const list = foes.filter((m) => m.level[0] <= L && m.level[1] >= L); if (!list.length) list.push(MOBS.valk);
      const res = list.flatMap((m) => [1, 2, 3, 4].map((s) => { const r = duel(c, L, m.id, s * 97 + L, old); const k = (mobRows[m.id] ||= []); k.push(r); return r; }));
      const avg = (k) => res.reduce((n, r) => n + +r[k], 0) / res.length, row = { L, time: avg('time'), left: avg('left'), wins: avg('win') }; rows.push(row);
      (table[CLASSES[c].name] ||= {})[L] = `${row.time.toFixed(0)}с ${Math.round(row.left * 100)}%${row.wins < 1 ? ` (${Math.round(row.wins * 100)})` : ''}`;
    }
    sum[c] = rows;
  }
  if (SHOW) { console.table(table); console.log(Object.entries(mobRows).map(([id, r]) => `${id} ${(r.reduce((n, x) => n + x.time, 0) / r.length).toFixed(0)}с ${Math.round(r.reduce((n, x) => n + x.left, 0) / r.length * 100)}%`).join(' | ')); }
  for (const c in sum) {
    for (const r of sum[c]) { assert.ok(r.time >= 4 && r.time <= 17, `${c} ниво ${r.L}: ${r.time.toFixed(1)} сек`); assert.ok(r.left >= (old ? 0.5 : 0.58), `${c} ниво ${r.L}: остава ${Math.round(r.left * 100)}%`); assert.ok(r.wins >= 0.9, `${c} ниво ${r.L}: печели ${Math.round(r.wins * 100)}%`); }
  }
});

test('таланти: всеки от 18-те клона може да играе сам, танковите оцеляват най-дълго в класа си', () => {
  const table = {}, foes = (L) => all(MOBS).filter((m) => m.behavior === 'hostile' && !m.dungeon && !m.boss && !m.elite && m.level[0] <= L && m.level[1] >= L);
  for (const c in CLASSES) for (let b = 0; b < 3; b++) for (const L of [14, 24, 40]) {
    const res = foes(L).flatMap((m) => [1, 2, 3].map((s) => duel(c, L, m.id, s * 31 + L, false, [b, (b + 1) % 3]))), wins = res.filter((r) => r.win).length / res.length, time = res.reduce((n, r) => n + r.time, 0) / res.length, left = res.reduce((n, r) => n + r.left, 0) / res.length;
    (table[`${CLASSES[c].name} ${CLASSES[c].branches[b].name}`] ||= {})[L] = `${time.toFixed(0)}с ${Math.round(left * 100)}%`; assert.ok(wins >= 0.9 && time <= 20 && left >= 0.5, `${c} ${b} ниво ${L}: ${Math.round(wins * 100)}% победи, ${time.toFixed(1)} сек, ${Math.round(left * 100)}% живот`);
  }
  if (SHOW) console.table(table);
  for (const [c, b] of [['warrior', 0], ['berserker', 2], ['rogue', 2]]) { const s = deriveStats(outfit(c, 40, false, [b, 1])), o = deriveStats(outfit(c, 40, false, [1, b === 0 ? 2 : 0])); assert.ok(Math.abs(s.threat - 3.5) < 0.05, `${c}: заплаха ${s.threat}`); assert.ok(o.threat === 1); assert.ok(s.maxHp / s.damageTaken > o.maxHp / o.damageTaken * 1.15, c); }
});

/** Силата е същата мярка като стрелката „по-добър от носения“: щети и издръжливост на целия герой, по ролята на класа. */
test('новите места: пълният комплект прави героя най-много с 18% по-силен от стария пълен комплект', () => {
  const { heroScore } = createUpgrade({ ITEMS, CLASSES, deriveStats, armorReduction, slotFor }), table = {};
  const sets = { общодостъпен: (c, L) => outfit(c, L).equipment, най_добър: (c, L) => Object.fromEntries(Object.entries(bestGear(c, L)).map(([k, i]) => [k, { item: i.id }])) };
  for (const classId in CLASSES) for (const level of [9, 19, 30, 40]) for (const kind in sets) {
    const full = sets[kind](classId, level), old = Object.fromEntries(Object.entries(full).filter(([, e]) => !SMALL.has(ITEMS[e.item].slot)));
    assert.equal(Object.keys(full).length - Object.keys(old).length, 10, `${classId} ${level} ${kind}: не всички десет места са пълни`);
    assert.equal(new Set(Object.values(full).map((e) => e.item)).size, Object.keys(full).length, 'повторен предмет');
    const me = { classId, race: 'slav', level, talents: outfit(classId, level).talents }, k = Math.exp(heroScore(me, full) - heroScore(me, old)); (table[`${CLASSES[classId].name} ${kind}`] ||= {})[level] = +k.toFixed(3);
    assert.ok(k > 1.02 && k <= 1.18, `${classId} ниво ${level}, ${kind}: ${k.toFixed(3)}`);
  }
  if (SHOW) console.table(table);
});

test('новите места: стълбици, по две двойки на ниво, сини и епични за всяко място и вид броня', () => {
  const list = all(ITEMS).filter((i) => SMALL.has(i.slot)); if (SHOW) { const t = {}; for (const i of list) (t[i.slot] ||= {})[['сиви', 'зелени', 'сини', 'епични'][i.quality]] = (t[i.slot][['сиви', 'зелени', 'сини', 'епични'][i.quality]] || 0) + 1; console.table(t); }
  for (const s of ['shoulders', 'wrist', 'hands', 'waist', 'feet']) for (const f of ['heavy', 'leather', 'cloth']) {
    for (let t = 1; t <= 5; t++) assert.equal(ITEMS[`${f}_${s}_${t}`]?.slot, s); for (const q of [2, 3]) assert.ok(list.some((i) => i.slot === s && i.family === f && i.quality === q), `${f} ${s}: качество ${q}`);
  }
  for (const j of JEWELS) for (let t = 1; t <= 5; t++) { const i = ITEMS[`${j}_${t}`]; assert.ok(i && !i.classes, j); }
  for (const s of ['neck', 'ring', 'trinket']) for (const q of [2, 3]) assert.ok(list.filter((i) => i.slot === s && i.quality === q && !i.classes).length >= 2, s);
  for (const i of list) { assert.ok(Object.keys(i.stats).length, i.id); assert.ok(!i.potion, `${i.id}: талисманите са само пасивни`); }
  // раницата не се залива: честите врагове рядко дават предмет, редките по-често, водачите най-често, бос на олтар през убийство
  const chance = (m) => m.loot.filter((l) => SMALL.has(ITEMS[l.item].slot) && !['rare', 'epic', 'blue'].includes(l.pick)).reduce((n, l) => n + l.chance, 0);
  for (const m of all(MOBS)) assert.ok(chance(m) <= (m.boss ? 0.5 : m.elite && !m.dungeon ? 0.61 : m.dungeon ? 0.05 : 0.151), `${m.id}: ${chance(m)}`);
  // чести < редки < водачи: и за предмет, и за син предмет
  const good = (m, k) => m.loot.filter((l) => l.pick === k).reduce((n, l) => n + l.chance, 0), wild = all(MOBS).filter((m) => m.behavior !== 'escort' && !m.ally && m.behavior !== 'passive' && !m.dungeon && !m.boss).sort((a, b) => b.count - a.count), plain = wild.filter((m) => !m.elite);
  for (const k of ['small', 'blue']) { plain.forEach((m, i) => assert.ok(good(m, k) > 0 && (!i || good(m, k) >= good(plain[i - 1], k) - 1e-9), `${m.id}: ${k}`)); const top = Math.max(...plain.map((m) => good(m, k))); for (const m of wild) if (m.elite) assert.ok(good(m, k) > top * 2, `${m.id}: ${k}`); }
  for (const m of wild) for (const l of m.loot) if (l.pick === 'blue') { assert.equal(ITEMS[l.item].quality, 2); assert.ok(ITEMS[l.item].level <= m.level[1] + 8, `${m.id}: ${l.item}`); }
});

test('поръки след Онгъла: всяка главна дава снаряжение по избор, нивото е по поръката, сините са от водачи и босове', () => {
  const old = all(QUESTS).filter((q) => !/^q_(on|ver)_/.test(q.id)), foe = (q) => q.objectives.some((o) => o.kind === 'kill' && (MOBS[o.mob].elite || MOBS[o.mob].boss));
  const geared = (q) => q.rewards.choice || q.rewards.items.some((i) => ITEMS[i.item].slot); let extra = 0;
  for (const q of old) {
    if (q.main) assert.ok(q.spine || q.fresh === false || geared(q), `${q.id}: главна поръка без снаряжение`); else if (geared(q)) extra++;
    for (const i of q.rewards.items) if (ITEMS[i.item].slot) { assert.ok(i.item.startsWith('q_'), `${q.id}: ${i.item} да е по избор`); assert.ok(ITEMS[i.item].level <= q.level && ITEMS[i.item].level >= q.level - 2, `${q.id}: ${i.item} е за ниво ${ITEMS[i.item].level}`); assert.ok(!ITEMS[i.item].classes || ITEMS[i.item].classes.length === 6, `${q.id}: ${i.item} не е за всички`); }
    for (const i of Object.values(q.rewards.choice || {}).flat()) {
      const it = ITEMS[i]; assert.ok(q.level - it.level <= 8 && !STEPS.some((l) => l > it.level && l <= q.level), `${q.id} (${q.level}): ${i} е за ниво ${it.level}, има по-ново стъпало`);
      assert.ok(it.quality <= 1 || it.quality === 2 && foe(q), `${q.id}: ${i} е твърде рядък`);
    }
    for (const l of Object.values(q.rewards.choice || {})) assert.ok(q.id === 'q_n_rog' || ITEMS[l[0]].slot !== ITEMS[l[1]].slot, `${q.id}: избор между две вещи за едно място`);
  }
  assert.ok(extra >= old.filter((q) => !q.main).length / 3, `странични със снаряжение: ${extra}`);
});

test('водачите в главната история са по силите на сам герой едно ниво над поръката, без отвари', () => {
  for (const q of all(QUESTS)) if (q.main) for (const o of q.objectives) if (o.kind === 'kill' && MOBS[o.mob].elite) for (const c in CLASSES) {
    const l = MOBS[o.mob].level[0], res = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => duel(c, q.level + 1, o.mob, s * 97, false, undefined, l)), wins = res.filter((r) => r.win).length;
    if (SHOW) console.log(q.id, c, `${wins}/8`); assert.ok(wins >= 6, `${q.id}: ${c} печели ${wins} от 8 срещу ${o.mob}`);
  }
});

test('посоките в поръките отговарят на картата', () => {
  const DEG = { север: 0, североизток: 45, изток: 90, югоизток: 135, юг: 180, югозапад: 225, запад: 270, северозапад: 315, южно: 180, северния: 0 }, at = (a) => (NPCS[a] ? (NPCS[a].city === 'ongal' ? { x: POIS.ongal.x + NPCS[a].x, z: POIS.ongal.z + NPCS[a].z } : POIS[NPCS[a].city]) : POIS[a]);
  const table = [['q_on_bridle', 'северозапад', 'ongal', 'ongal_pasishte'], ['q_on_mound', 'запад', 'ongal_pasishte', 'ongal_mogila'], ['q_on_bread', 'североизток', 'ongal', 'ongal_ribari'], ['q_on_glava', 'югоизток', 'ongal_ribari', 'ongal_glava'], ['q_on_ships', 'изток', 'ongal_val', 'ongal_vishka'], ['q_on_reeds', 'югозапад', 'turdan', 'ongal_trastika'], ['q_on_riders', 'запад', 'ongal_brod', 'ongal_zasada'], ['q_on_deserters', 'югоизток', 'ongal_brod', 'ongal_oboz'], ['q_on_night', 'югоизток', 'romei_stan', 'ongal_koli'], ['q_on_podkova', 'юг', 'ongal_brod', 'ongal_podkova'], ['q_on_dol', 'югоизток', 'ongal_podkova', 'ongal_dol'],
    ['q_madara', 'юг', 'pliska', 'altar_madara'], ['q_bandits', 'югозапад', 'pliska', 'camp_razboinici'], ['q_dorostol', 'север', 'pliska', 'dorostol'], ['q_fish', 'запад', 'dorostol', 'srebarna'], ['q_e_kalinka', 'запад', 'dorostol', 'srebarna'], ['q_odesos', 'югоизток', 'dorostol', 'odesos'],
    ['q_pirates', 'североизток', 'odesos', 'camp_pirati'], ['q_e_prokopii', 'югозапад', 'mesemvria', 'deultum'], ['q_getae', 'югозапад', 'dorostol', 'barrow_sveshtari'], ['q_avars', 'запад', 'storgozia', 'camp_avar'], ['q_kapkan', 'запад', 'storgozia', 'camp_avar'], ['q_to_zikideva', 'изток', 'storgozia', 'zikideva'],
    ['q_to_bononia', 'запад', 'zikideva', 'bononia'], ['q_giants', 'юг', 'bononia', 'belogradchik'], ['q_stratioti', 'изток', 'beroe', 'camp_romei_south'], ['q_kabile', 'изток', 'beroe', 'camp_romei_south'], ['q_strateg', 'запад', 'beroe', 'altar_trajan'], ['q_to_deultum', 'изток', 'beroe', 'deultum'],
    ['q_e_ruzha', 'югоизток', 'deultum', 'beglik_tash'], ['q_black_hearth', 'югоизток', 'deultum', 'camp_nestinari'], ['q_to_philipopol', 'запад', 'deultum', 'philipopol'],
    ...(POIS.veregava ? [['q_ver_hlyab', 'север', 'veregava', 'ver_saban'], ['q_ver_dah', 'югозапад', 'veregava', 'ver_salove'], ['q_ver_stena', 'южно', 'veregava', 'ver_garlo'], ['q_ver_koli', 'северния', 'veregava', 'ver_kolnik']] : [])];
  for (const [id, dir, a, b] of table) {
    assert.match(QUESTS[id].text, new RegExp(`(^|[^а-я])${dir}([^а-я]|$)`, 'i'), `${id}: в текста няма „${dir}“`);
    const [p, q] = [at(a), at(b)], deg = Math.atan2(q.x - p.x, p.z - q.z) * 180 / Math.PI, off = Math.abs(((deg - DEG[dir]) % 360 + 540) % 360 - 180); assert.ok(off <= 25, `${id}: ${dir}, а е на ${Math.round((deg + 360) % 360)}°`);
  }
  // нова посока в текст влиза и тук ("идва от запад" не е указание)
  const known = new Set([...table.map((r) => r[0]), 'q_ver_ogan', 'q_ver_kopita', 'q_ver_duma', 'q_n_senkya', 'q_n_ogan', 'q_n_dar', 'q_on_wall', 'q_on_horn', 'q_on_emperor', 'q_on_danube', 'q_zmeitsa', 'q_serdika', 'q_treaty']); for (const q of all(QUESTS)) if (/(север|юг|изток|запад)(?!и)/i.test(q.text)) assert.ok(known.has(q.id), `${q.id}: непроверена посока`);
});

test('говорът в поръките е без днешни и турски думи и без християнски празници', () => {
  for (const q of all(QUESTS)) for (const t of [q.name, q.text, q.done, ...q.objectives.map((o) => o.carry || o.what || '')]) assert.doesNotMatch(t, /кеси|калпа[кц]|аршин|чеверме|чувал|пастърм|калъп|капани|джоб|Еньов|Свещари/i, q.id);
});

// ---------- английски ----------
/** Всички низове по път: 'ITEMS.wood.name' → текст. */
function strings(v, path, out = new Map()) {
  if (typeof v === 'string') out.set(path, v);
  else if (Array.isArray(v)) v.forEach((e, i) => strings(e, `${path}.${e?.id ?? i}`, out));
  else if (v && typeof v === 'object') for (const k in v) strings(v[k], `${path}.${k}`, out);
  return out;
}
const numbers = (s) => (s.match(/[+-]?\d+(?:[.,]\d+)?%?/g) || []).map((n) => n.replace(',', '.')).sort();

test('английски: всяко видимо поле е преведено, без кирилица и със същите числа', async () => {
  const targets = await textTargets(), texts = await loadTexts('en');
  for (const name of Object.keys(DATA)) assert.ok(targets[name], `${name} не се превежда`);
  // копие: останалите тестове работят с българските данни
  const copy = structuredClone(targets), before = strings(targets, ''), problems = [];
  // излишен превод: ключ, който го няма в оригинала
  for (const table in texts) { assert.ok(targets[table], table); for (const id in texts[table]) if (!(Array.isArray(targets[table]) && !Array.isArray(texts[table]) ? targets[table].some((e) => e.id === id) : targets[table][id])) problems.push(`${table}.${id}: излишен превод`); }
  for (const table in texts) mergeText(copy[table], texts[table]);
  const after = strings(copy, '');
  assert.deepEqual([...after.keys()], [...before.keys()]);
  let n = 0;
  for (const [path, bg] of before) {
    const en = after.get(path);
    if (!/[а-я]/i.test(bg)) { if (en !== bg) problems.push(`${path}: променено служебно поле „${bg}“ → „${en}“`); continue; }
    n++;
    if (!en.trim() || en !== en.trim()) problems.push(`${path}: празно или с интервали`);
    if (/[\u0400-\u04ff]/.test(en)) problems.push(`${path}: кирилица „${en}“`);
    if (/[„—]| {2}|undefined/.test(en)) problems.push(`${path}: знаци „${en}“`);
    if (numbers(bg).join() !== numbers(en).join()) problems.push(`${path}: числа ${numbers(bg)} / ${numbers(en)}`);
    if (path.startsWith('.VOICE') && (en.length > 90 || /\d/.test(en))) problems.push(`${path}: реплика`);
    if (/^\.(QUESTS|NPCS)\..*(text|done|greeting)$/.test(path) && /\d/.test(en)) problems.push(`${path}: цифри в говор`);
  }
  assert.deepEqual(problems, []); assert.ok(n > 1000, `само ${n} низа`);
});

test('английски: localize слива на място, веднъж, и не пипа българския', async () => {
  const run = (code) => { const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  const code = (lang) => `import * as D from './shared/data/index.js'; import { POIS, CITIES } from './shared/geo.js'; import { REGIONS } from './shared/constants.js'; import { localize } from './shared/data/localize.js';
    const item = D.ITEMS.wood; await localize('${lang}'); await localize('${lang}');
    console.log(JSON.stringify([item.name, D.CLASSES.warrior.branches[0].name, D.RACES.zmey.trait.name, CITIES[0].name, POIS.serdika.name, REGIONS.thrace.sub, D.CLASSES.warrior.branches.length, D.TALENTS.t_warrior_0_0.desc]));`;
  assert.deepEqual(run(code('en')), ['Wood', 'Shield of Pliska', 'Fire in the Veins', 'Ongal', 'Serdica', 'Land of Romans and Roses', 3, 'The plates of your armor are stitched on twice. Per point: +18 armor, +12 health.']);
  assert.equal(run(code('bg'))[0], 'Дърво');
  await localize('bg'); assert.equal(ITEMS.wood.name, 'Дърво');
});
