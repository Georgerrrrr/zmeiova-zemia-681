// Дрехите върху играча: съблечен по основа, всеки предмет си има свой облик, а NPC остават както са описани.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';

// в браузъра /shared е до /js; тук го насочваме към корена
registerHooks({ resolve(s, c, next) { return next(/^(\.\.\/)+shared\//.test(s) && /\/client\/js\//.test(c.parentURL || '') ? new URL('../' + s.replace(/^(\.\.\/)+/, ''), import.meta.url).href : s, c); } });
const { ITEMS } = await import('../shared/data/items.js'), { RACES } = await import('../shared/data/races.js'), look = await import('../client/js/render/models-look.js'), { make } = await import('../client/js/render/models-build.js'), anat = await import('../client/js/render/models-anat.js');
{ const b = fs.readFileSync(new URL('../client/assets/models/human.bin', import.meta.url)); anat.setAnat(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); } look.setLookData(ITEMS, RACES);
const VIS = ['chest', 'legs', 'head', 'cape', 'offhand', 'weapon', 'neck', 'shoulders', 'wrist', 'hands', 'waist', 'feet'], worn = Object.values(ITEMS).filter((i) => VIS.includes(i.slot));
const hero = (equip = {}, x = {}) => look.resolveLook({ kind: 'player', player: true, race: 'romei', classId: 'warrior', look: { ...RACES.romei.look.def, sex: 'm' }, equip, ...x });
/** Отпечатък на самата форма и цветовете, а не на ключа. */
const shape = (a) => { const g = make({ a }, 0.55).build(), h = createHash('md5'); for (const k of ['position', 'color', 'aMat']) if (g.attributes[k]) h.update(Buffer.from(g.attributes[k].array.buffer)); return h.digest('hex'); };

test('всеки предмет за носене дава свой ключ и своя форма', () => {
  assert.ok(worn.length > 250, `предмети: ${worn.length}`); const keys = new Map([[hero().key, 'съблечен']]), forms = new Map([[shape(hero()), 'съблечен']]);
  for (const i of worn) { const a = hero({ [i.slot]: i.id }), f = shape(a); assert.ok(!keys.has(a.key), `${i.id} има ключа на ${keys.get(a.key)}`); assert.ok(!forms.has(f), `${i.id} изглежда като ${forms.get(f)}`); keys.set(a.key, i.id); forms.set(f, i.id); }
});

test('без предмети класът не дава нищо, а пръстените и талисманите не се виждат', () => {
  const bare = hero().key; for (const classId of ['none', 'warrior', 'mage', 'ranger', 'priest', 'rogue', 'berserker']) { const a = hero({}, { classId }); assert.deepEqual(a.wear, {}, classId); assert.ok(!a.weapon && !a.offhand && !a.head && !a.cape && !a.quiver, classId); }
  for (const i of Object.values(ITEMS).filter((i) => i.slot === 'ring' || i.slot === 'trinket')) assert.equal(hero({ [i.slot + '1']: i.id }).key, bare, i.id);
});

test('съблечен и облечен герой от всеки род се строи без счупени върхове', () => {
  const full = { chest: 'heavy_chest_5', legs: 'heavy_legs_5', head: 'heavy_head_5', shoulders: 'heavy_shoulders_5', wrist: 'heavy_wrist_5', hands: 'heavy_hands_5', waist: 'heavy_waist_5', feet: 'heavy_feet_5', neck: 'neck_5', cape: 'cape_5' };
  for (const race of Object.keys(RACES)) for (const sex of ['m', 'f']) for (const e of [{}, full]) { const l = RACES[race].look, g = make({ a: hero(e, { race, look: { ...l.def, sex, ...(sex === 'f' ? { hair: l.fem, beard: 0 } : {}) } }) }, 0.37).build(); assert.ok(g.attributes.position.array.every(Number.isFinite), `${race} ${sex}`); }
});

test('обликът на NPC и мобовете не минава през гардероба на играча', () => {
  for (const x of [{ kind: 'npc', race: 'bulgar', classId: 'warrior' }, { kind: 'npc', race: 'slav', classId: 'mage' }, { kind: 'mob', race: 'romei', classId: 'ranger', over: { cape: null } }]) { const a = look.resolveLook({ look: { sex: 'm' }, ...x }); assert.equal(a.wear, undefined); assert.ok(a.torso && a.legs && a.torso.style, 'има класова дреха'); assert.notEqual(a.key, hero({}, x).key); }
});
test('избраното лице не зависи от кожата, косата, цвета и брадата; старите герои пазят своето', async () => {
  const { resolveLook, setLookData } = await import('../client/js/render/models-look.js'), { ITEMS, RACES } = await import('../shared/data/index.js'); setLookData(ITEMS, RACES);
  const f = (look, sex = 'm') => { const a = resolveLook({ race: 'slav', classId: 'warrior', player: true, equip: {}, look: { sex, hair: 0, hairColor: '#112233', skin: '#ddbb99', beard: 1, face: 3, age: 1, ...look } }); return JSON.stringify([a.face, a.lean, a.age, a.fs, a.ribbon]); };
  for (const sex of ['m', 'f']) { for (const o of [{ skin: '#ffeedd' }, { hairColor: '#e8e8e8' }, { hair: 4 }, { beard: 3 }]) assert.equal(f(o, sex), f({}, sex), JSON.stringify(o)); assert.equal(new Set(Array.from({ length: 12 }, (_, i) => f({ face: i }, sex))).size, 12); assert.notEqual(f({ age: 2 }, sex), f({}, sex)); }
  const shape = (face, sex, race) => resolveLook({ race, classId: 'warrior', player: true, equip: {}, look: { sex, hair: 0, face, age: 0 } });
  for (const race of ['slav', 'bulgar', 'thracian', 'romei', 'zmey', 'samodiva']) for (const sex of ['m', 'f']) { const l = Array.from({ length: 12 }, (_, i) => shape(i, sex, race)); assert.equal(new Set(l.map((a) => JSON.stringify(a.face))).size, 12, race + ': дванайсет различни форми'); assert.equal(new Set(l.map((a) => JSON.stringify([a.ribbon, a.fs, a.beads]))).size, 1, 'лицето не мести накитите'); }
  assert.notEqual(f({ face: undefined, skin: '#ffeedd' }), f({ face: undefined }));
});
