// Формули, общи за сървъра и интерфейса. Собственик: lead.
import { STAMINA } from './constants.js';
import { CLASSES } from './data/classes.js';
import { ITEMS } from './data/items.js';
import { RACES } from './data/races.js';
import { TALENTS } from './data/talents.js';

/** XP нужен, за да се мине от level на level+1. */
export const xpForLevel = (level) => Math.round(90 * Math.pow(level, 1.65) + 60 * level);
/** Колко XP дава моб спрямо нивото на играча. */
export const mobXp = (mobXpBase, mobLevel, playerLevel) => {
  const d = mobLevel - playerLevel;
  const k = d <= -6 ? 0.05 : d < 0 ? 1 + d * 0.15 : 1 + Math.min(d, 5) * 0.08;
  return Math.max(1, Math.round(mobXpBase * Math.max(0.05, k)));
};
/** Част от физическите щети, която бронята спира (0..0.7). */
export const armorReduction = (armor, attackerLevel) => Math.min(0.7, armor / (armor + 60 + 22 * attackerLevel));
export const talentPointsAt = (level) => Math.max(0, level - 1);
export const mobHpAt = (def, level) => Math.round(def.hp * (1 + 0.12 * (level - def.level[0])));
export const mobDamageAt = (def, level) => def.damage * (1 + 0.09 * (level - def.level[0]));

// ---------- пасивна защита ----------
export const DEFENSE_CAP = 0.4;          // таван на шанса за блок и за отбиване
export const RANGED_MIN = 28;            // лък и жезъл стрелят поне от толкова метра
/** По клас, ако данните нямат base.block/parry. Без щит се блокира с оръжието, затова е рядко. */
const CLASS_DEFENSE = { warrior: { block: 0.06, parry: 0.06 }, berserker: { block: 0.03, parry: 0.06 }, rogue: { block: 0, parry: 0.09 }, ranger: { block: 0, parry: 0.07 }, priest: { block: 0.03, parry: 0.01 }, mage: { block: 0, parry: 0.01 } };
/** Дял от вродената защита: четвърт на ниво 1, цялата на ниво 20; в началото расте бавно. */
export const defenseGrowth = (level) => Math.min(1, 0.25 + 0.75 * Math.pow(Math.max(0, level - 1) / 19, 1.5));
export const isShield = (it) => !!it && it.slot === 'offhand' && (it.family === 'shield' || it.shield === true);
export const capDefense = (v) => Math.min(DEFENSE_CAP, Math.max(0, v || 0));
export const isRangedWeapon = (w) => !!w && (w.kind === 'bow' || w.kind === 'staff');

/** „Сила от хорото": всички показатели ×1.10. Множителите за щети и лечение остават, защото силата вече ги вдига. */
export const HORO_BLESSING = 'horo_blessing', HORO_MULT = 1.1;
const HORO_KEYS = ['maxHp', 'maxRes', 'maxStamina', 'power', 'armor', 'crit', 'hpRegen', 'speed', 'attackSpeed', 'block', 'parry'];

/**
 * Производни характеристики.
 * c: { classId, race, level, equipment:{slot:{item}|null}, talents:{id:rank}, foods:[{item}], rested:boolean, auras?:[{aura}] }
 */
export function deriveStats(c) {
  const cls = CLASSES[c.classId];
  const L = c.level - 1, innate = (k) => ((cls.base[k] ?? CLASS_DEFENSE[c.classId]?.[k] ?? 0) + (cls.perLevel[k] || 0) * L) * defenseGrowth(c.level);
  const s = {
    maxHp: cls.base.hp + cls.perLevel.hp * L,
    maxRes: cls.base.res + (cls.perLevel.res || 0) * L,
    power: cls.base.power + cls.perLevel.power * L,
    armor: cls.base.armor + cls.perLevel.armor * L,
    crit: cls.base.crit,             // 0..1
    block: innate('block'), parry: innate('parry'),   // 0..0.4, пасивен шанс срещу физически удар отпред
    maxStamina: STAMINA.base,
    hpRegen: 1 + 0.25 * L,           // за секунда извън бой
    speed: 1, damageDealt: 1, damageTaken: 1, healingDone: 1, cooldown: 1, attackSpeed: 1,
    weapon: { damage: [2, 4], speed: 2, range: 3.2, kind: 'unarmed' },
  };
  const add = (st) => { for (const k in st || {}) {
    if (k === 'hp') s.maxHp += st[k]; else if (k === 'res') s.maxRes += st[k]; else if (k === 'stamina') s.maxStamina += st[k];
    else if (k in s && k !== 'weapon') s[k] += st[k];
  } };
  add(RACES[c.race]?.stats);
  for (const slot in c.equipment || {}) {
    const it = c.equipment[slot] && ITEMS[c.equipment[slot].item];
    if (!it) continue;
    add(it.stats);
    if (slot === 'weapon' && it.weapon) s.weapon = isRangedWeapon(it.weapon) && !(it.weapon.range >= RANGED_MIN) ? { ...it.weapon, range: RANGED_MIN } : it.weapon;
    if (slot === 'offhand' && isShield(it) && it.stats?.block == null) s.block += 0.03 + 0.006 * Math.min(20, it.level || 1);
  }
  for (const id in c.talents || {}) {
    const t = TALENTS[id]; if (!t) continue;
    for (let i = 0; i < c.talents[id]; i++) add(t.perRank);
  }
  for (const f of c.foods || []) { const it = ITEMS[f.item]; if (it && it.food) { s.maxHp += it.food.hp || 0; s.maxStamina += it.food.stamina || 0; s.maxRes += (cls.resource === 'mana' ? it.food.res || 0 : 0); s.hpRegen += it.food.regen || 0; } }
  if (c.rested) { s.hpRegen *= 2; }
  if ((c.auras || []).some((a) => a.aura === HORO_BLESSING)) for (const k of HORO_KEYS) s[k] *= HORO_MULT;
  s.block = capDefense(s.block); s.parry = capDefense(s.parry);
  s.maxHp = Math.round(s.maxHp); s.maxRes = Math.round(s.maxRes); s.maxStamina = Math.round(s.maxStamina);
  s.cooldown = Math.max(0.5, s.cooldown); s.damageTaken = Math.max(0.3, s.damageTaken);
  return s;
}
/** Опит за следващо ниво на професия. */
export const profXpFor = (level) => Math.round(20 + level * 4 + level * level * 0.12);

/** Опит в дружина: всеки получава пълния и по 10% отгоре за всеки друг от нея, който е участвал в боя. n: колко са с него самия. */
export const PARTY_XP = 0.1;
export const partyXp = (n) => 1 + PARTY_XP * Math.max(0, n - 1);
