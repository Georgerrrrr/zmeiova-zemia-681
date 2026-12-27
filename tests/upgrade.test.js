// Зелената стрелка „по-добър от носения“: истински показатели, без лъжа при равни и за предмети, които не може да носиш.
import test from 'node:test';
import assert from 'node:assert/strict';
import { slotFor, slotsOf } from '../shared/constants.js';
import { createUpgrade, defenseParts } from '../client/js/ui/upgrade.js';
import { ITEMS, CLASSES } from '../shared/data/index.js';
import { deriveStats, armorReduction } from '../shared/formulas.js';

const { isUpgrade, canWear } = createUpgrade({ ITEMS, CLASSES, deriveStats, armorReduction, slotFor });
const eq = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v && { item: v }]));
const hero = (classId, level, equipment = {}, more) => ({ classId, race: 'bulgar', level, equipment: eq(equipment), talents: {}, ...more });
/** Уред с измислени предмети: само разликата, която ни трябва. */
const lab = (extra) => createUpgrade({ ITEMS: { ...ITEMS, ...extra }, CLASSES, armorReduction, slotFor, deriveStats: (c) => { const s = deriveStats({ ...c, equipment: {} }); for (const e of Object.values(c.equipment || {})) { const d = e && (extra[e.item] || ITEMS[e.item]); for (const k in d?.stats || {}) s[k === 'hp' ? 'maxHp' : k] += d.stats[k]; if (d?.weapon) s.weapon = d.weapon; } return s; } });

test('по-високата степен от същия вид е по-добра, обратното не е', () => {
  for (const [cls, fam] of [['warrior', 'sword'], ['berserker', 'axe'], ['ranger', 'bow'], ['mage', 'staff'], ['rogue', 'dagger']]) for (let t = 1; t < 5; t++) {
    const lo = `${fam}_${t}`, hi = `${fam}_${t + 1}`; if (!ITEMS[lo] || !ITEMS[hi]) continue;
    assert.equal(isUpgrade(hero(cls, 40, { weapon: lo }), hi), true, `${hi} > ${lo}`); assert.equal(isUpgrade(hero(cls, 40, { weapon: hi }), lo), false, `${lo} < ${hi}`);
  }
  assert.equal(isUpgrade(hero('warrior', 40, { chest: 'heavy_chest_2' }), 'heavy_chest_5'), true);
  assert.equal(isUpgrade(hero('warrior', 40, { chest: 'heavy_chest_5' }), 'heavy_chest_2'), false);
});
test('същият и равен предмет не получават стрелка', () => {
  assert.equal(isUpgrade(hero('warrior', 20, { weapon: 'sword_3' }), 'sword_3'), false);
  const a = { id: 'a', slot: 'head', level: 1, stats: { hp: 10, armor: 5 } }, L = lab({ a, b: { ...a, id: 'b', quality: 3 }, c: { ...a, id: 'c', stats: { hp: 11, armor: 5, power: 1 } } });
  assert.equal(L.isUpgrade(hero('mage', 10, { head: 'a' }), 'b'), false, 'по-рядък, но със същите числа');
  assert.equal(L.isUpgrade(hero('mage', 10, { head: 'a' }), 'c'), true);
  assert.equal(L.isUpgrade(hero('mage', 10, { head: 'c' }), 'a'), false);
});
test('две неща никога не са едновременно по-добри едно от друго', () => {
  const by = {}; for (const i of Object.values(ITEMS)) if (i.slot) (by[i.slot] ||= []).push(i.id);
  const top = (list) => list.reduce((x, y) => (ITEMS[y].level + ITEMS[y].quality * 3 > ITEMS[x].level + ITEMS[x].quality * 3 ? y : x));
  for (const cls of Object.keys(CLASSES)) for (const slot in by) {
    const me = hero(cls, 20), ids = by[slot].filter((id) => canWear(me, id)), [at, twin] = slotsOf(slot); if (!ids.length) continue;
    const best = twin && top(ids), worn = (id) => hero(cls, 40, twin ? { [at]: id, [twin]: best } : { [at]: id }); // при пръстени и талисмани второто място е заето от най-силния
    for (const a of ids) for (const b of ids) if (a < b && a !== best && b !== best) assert.ok(!(isUpgrade(worn(a), b) && isUpgrade(worn(b), a)), `${cls}: ${a} / ${b}`);
  }
});
test('оръжие: щетите и бързината се броят, не само показателите', () => {
  const w = (id, damage, speed) => ({ id, slot: 'weapon', level: 1, stats: { power: 5 }, weapon: { kind: 'sword', damage, speed, range: 3.2 } }), L = lab({ slow: w('slow', [10, 14], 2.4), hard: w('hard', [20, 28], 2.4), fast: w('fast', [10, 14], 1.8) });
  assert.equal(L.isUpgrade(hero('warrior', 10, { weapon: 'slow' }), 'hard'), true); assert.equal(L.isUpgrade(hero('warrior', 10, { weapon: 'slow' }), 'fast'), true); assert.equal(L.isUpgrade(hero('warrior', 10, { weapon: 'hard' }), 'slow'), false);
});
test('чужд клас, непосилно ниво, чуждо оръжие и неща без място: без стрелка', () => {
  assert.equal(isUpgrade(hero('mage', 20), 'heavy_chest_5'), false); assert.equal(isUpgrade(hero('warrior', 5), 'heavy_chest_5'), false);
  assert.equal(isUpgrade(hero('warrior', 20, { weapon: 'start_sword' }), 'bow_5'), false);
  for (const id of ['bread', 'potion_heal_1', 'няма ме', '__proto__', null]) assert.equal(isUpgrade(hero('warrior', 20), id), false, String(id));
  assert.equal(isUpgrade(null, 'sword_3'), false);
});
test('празно място: всичко полезно е по-добро', () => {
  assert.equal(isUpgrade(hero('warrior', 5), 'heavy_head_1'), true);
  assert.equal(lab({ nil: { id: 'nil', slot: 'cape', level: 1 } }).isUpgrade(hero('warrior', 5), 'nil'), false, 'без никаква полза');
});
test('смяна на носеното или на нивото сменя отговора', () => {
  const m = hero('warrior', ITEMS.sword_3.level - 1, { weapon: 'sword_1' }); assert.equal(isUpgrade(m, 'sword_3'), false); m.level = ITEMS.sword_3.level; assert.equal(isUpgrade(m, 'sword_3'), true); m.equipment = eq({ weapon: 'sword_4' }); assert.equal(isUpgrade(m, 'sword_3'), false);
});
test('пасивна защита: частите се събират до истинския процент', () => {
  const m = hero('warrior', 20, { weapon: 'sword_3', offhand: 'shield_4' }, { talents: { t_warrior_0_2: 2 } }); m.stats = deriveStats(m);
  const p = defenseParts(m, { deriveStats, CLASSES }); for (const k of ['block', 'parry']) assert.ok(Math.abs(p[k].innate + p[k].race + p[k].gear + p[k].talents + p[k].blessing - m.stats[k]) < 1e-9);
  assert.ok(p.block.gear > 0 && p.block.talents > 0 && p.block.innate > 0 && p.parry.gear > 0);
});
