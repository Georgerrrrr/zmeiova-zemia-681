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

/**
 * Производни характеристики.
 * c: { classId, race, level, equipment:{slot:{item}|null}, talents:{id:rank}, foods:[{item}], rested:boolean }
 */
export function deriveStats(c) {
  const cls = CLASSES[c.classId];
  const L = c.level - 1;
  const s = {
    maxHp: cls.base.hp + cls.perLevel.hp * L,
    maxRes: cls.base.res + (cls.perLevel.res || 0) * L,
    power: cls.base.power + cls.perLevel.power * L,
    armor: cls.base.armor + cls.perLevel.armor * L,
    crit: cls.base.crit,             // 0..1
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
    if (slot === 'weapon' && it.weapon) s.weapon = it.weapon;
  }
  for (const id in c.talents || {}) {
    const t = TALENTS[id]; if (!t) continue;
    for (let i = 0; i < c.talents[id]; i++) add(t.perRank);
  }
  for (const f of c.foods || []) { const it = ITEMS[f.item]; if (it && it.food) { s.maxHp += it.food.hp || 0; s.maxStamina += it.food.stamina || 0; s.maxRes += (cls.resource === 'mana' ? it.food.res || 0 : 0); s.hpRegen += it.food.regen || 0; } }
  if (c.rested) { s.hpRegen *= 2; }
  s.maxHp = Math.round(s.maxHp); s.maxRes = Math.round(s.maxRes); s.maxStamina = Math.round(s.maxStamina);
  s.cooldown = Math.max(0.5, s.cooldown); s.damageTaken = Math.max(0.3, s.damageTaken);
  return s;
}
/** Опит за следващо ниво на професия. */
export const profXpFor = (level) => Math.round(20 + level * 4 + level * level * 0.12);
