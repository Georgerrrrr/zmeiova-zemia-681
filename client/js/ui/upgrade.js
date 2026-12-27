// По-добър ли е предмет от носения? Чиста логика без DOM и без импорти (данните и формулите се подават): tests/upgrade.test.js.
// Мери се целият герой с двата предмета по истинските формули на играта, не отделни числа от картата.
const CASTER = new Set(['staff']), MARGIN = 0.002; // под 0,2% разлика е равенство

export function createUpgrade({ ITEMS, CLASSES, deriveStats, armorReduction, slotFor }) {
  const own = (o, k) => (o && k != null && Object.hasOwn(o, k) ? o[k] : null);
  /** Може ли героят да го носи сега: място, ниво, клас, вид оръжие (същите правила като на сървъра). */
  function canWear(me, id) {
    const d = own(ITEMS, id), c = own(CLASSES, me?.classId); if (!d?.slot || !c) return false;
    return (d.level || 1) <= me.level && (!d.classes || d.classes.includes(me.classId)) && !(d.slot === 'weapon' && d.weapon && !c.weapons.includes(d.weapon.kind));
  }
  /** Колко струва герой с тази екипировка: щети в секунда × издръжливост, според ролята на класа. */
  function heroScore(me, equipment) {
    const c = CLASSES[me.classId], s = deriveStats({ classId: me.classId, race: me.race, level: me.level, equipment, talents: me.talents || {} }), w = s.weapon, mana = c.resource === 'mana';
    const hit = (w.damage[0] + w.damage[1]) / 2, caster = CASTER.has(w.kind);
    const auto = (caster ? hit * 0.25 : hit + 0.16 * s.power * w.speed) / w.speed * s.attackSpeed;           // автоматичен удар
    const cast = (5 + 0.6 * s.power + (mana ? 0 : 0.7 * hit)) * 0.6 / s.cooldown;                             // средно умение
    const out = (auto + cast) * (1 + 0.5 * Math.min(1, s.crit)) * s.damageDealt * (c.role === 'healer' ? s.healingDone : 1);
    const ehp = s.maxHp / (s.damageTaken * (1 - 0.7 * armorReduction(s.armor, me.level)) * (1 - 0.7 * (s.parry + 0.5 * s.block)));
    const k = c.role === 'tank' ? 0.4 : c.role === 'healer' ? 0.6 : 0.65;
    return Math.log(out) * k + Math.log(ehp) * (1 - k) + Math.log(s.maxRes) * (mana ? 0.15 : 0.02) + Math.log(s.speed) * 0.2 + Math.log(s.maxStamina) * 0.05 + Math.log(s.hpRegen) * 0.02;
  }
  let sig = '', memo = new Map(), base = 0;
  /** true само ако героят може да го облече сега и с него става осезаемо по-силен, отколкото с носеното. */
  function isUpgrade(me, id) {
    const d = own(ITEMS, id); if (!d?.slot || !me) return false; const eq = me.equipment || {}; const at = slotFor(eq, d, ITEMS); if (!at || eq[at]?.item === id || !canWear(me, id)) return false;
    const now = [me.classId, me.race, me.level, JSON.stringify(eq), JSON.stringify(me.talents || {})].join('|');
    if (now !== sig) { sig = now; memo = new Map(); base = heroScore(me, eq); }
    if (!memo.has(id)) memo.set(id, heroScore(me, { ...eq, [at]: { item: id } }) - base > MARGIN);
    return memo.get(id);
  }
  return { canWear, isUpgrade, heroScore };
}

/** Откъде идва пасивната защита на героя: {block:{innate,race,gear,talents,blessing,total}, parry:{…}} (дялове 0..1). */
export function defenseParts(me, { deriveStats, CLASSES }) {
  const at = (o) => deriveStats({ classId: me.classId, race: null, level: me.level, ...o }), a = at({}), b = at({ race: me.race }), c = at({ race: me.race, equipment: me.equipment }), d = at({ race: me.race, equipment: me.equipment, talents: me.talents }), out = {};
  for (const k of ['block', 'parry']) { const total = me.stats?.[k] ?? d[k]; out[k] = { innate: a[k], race: b[k] - a[k], gear: c[k] - b[k], talents: d[k] - c[k], blessing: total - d[k], total }; }
  return CLASSES[me.classId] ? out : null;
}
