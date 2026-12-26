// Снимките на героите в приложението: запис, копие, недоверен чужд свят.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { cleanPack, createHeroStore, give, peek, showHeroes } from '../desktop/heroes.js';
const uid = (n) => String(n).padStart(32, '0'), H = (n, rev, o = {}) => ({ v: 1, uid: uid(n), rev, name: 'Крум', race: 'bulgar', classId: 'warrior', level: 3, gold: 5, ...o });
const J = (heroes, gone = [], ver = 1, o = {}) => JSON.stringify({ ver, heroes, gone, ...o });
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'geroi-'));

test('пази най-новото, преживява повреден файл, изтритият не се връща', async () => {
  const d = dir(), s = createHeroStore(d), w = s.session(false);
  assert.ok(w.note(J([H(1, 5), H(2, 1, { name: 'Мара', level: 7 })]))); assert.equal(w.ver(), 1); assert.equal(w.note(J([H(1, 4, { gold: 99 }), H(1, 5, { gold: 99 })])), false);
  assert.ok(w.note(J([H(1, 6, { level: 4 })], [], 2))); assert.deepEqual(createHeroStore(d).list().map((h) => h.rev), [6, 1]);
  assert.deepEqual((await showHeroes(s.list(), process.cwd(), [{ name: 'Стар', classId: 'mage', level: 9 }])).map((h) => [h.name, h.level, !!h.cls]), [['Мара', 7, true], ['Крум', 4, true]]);
  assert.equal((await showHeroes([], process.cwd(), [{ name: 'Стар', classId: 'mage', level: 9 }]))[0].name, 'Стар', 'преди първото влизане след обновяване');
  fs.writeFileSync(s.file, '{"heroes":['); assert.deepEqual(createHeroStore(d).list().map((h) => h.rev), [5, 1], 'от копието'); assert.ok(fs.readdirSync(d).some((f) => f.includes('.broken-')));
  w.note(J([], [uid(1)], 3, { mine: [uid(1)] })); w.note(J([H(1, 9)], [], 4)); const t = createHeroStore(d); assert.deepEqual(t.list().map((h) => h.name), ['Мара']); assert.deepEqual(t.all().gone, [uid(1)]);
});
test('чуждият свят не може да вкара боклук, да смени героя или да го изтрие сам', () => {
  const s = createHeroStore(dir()), home = s.session(false), g = s.session(true); home.note(J([H(1, 5)]));
  for (const j of ['{', '5', 'null', 7, undefined, 'x'.repeat(2e6), J([null, 5, []]), JSON.stringify({ heroes: 5 })]) assert.equal(g.note(j), false);
  for (const o of [{ uid: 'x' }, { uid: [uid(3)] }, { rev: 1.5 }, { name: 'a'.repeat(99) }, { name: '<b>' }, { classId: '__proto__<' }, { level: 1e9 }, { seen: 'x'.repeat(30000) }]) assert.equal(cleanPack(H(3, 1, o)), null);
  for (const o of [{ level: 1 }, { name: 'Друг' }, { classId: 'mage' }, { rev: 1e8 }]) assert.equal(g.note(J([H(1, 9, o)])), false);
  const evil = cleanPack(JSON.parse(JSON.stringify(H(4, 1)).replace('"gold":5', '"gold":5,"__proto__":{"x":1},"quests":{"constructor":1}'))); assert.ok(!Object.hasOwn(evil, '__proto__')); assert.equal(evil.x, undefined); assert.ok(!Object.hasOwn(evil.quests, 'constructor'));
  g.note(J([], [uid(1), 'x', {}])); assert.equal(s.list().length, 1); assert.deepEqual(g.asks().map((h) => h.name), ['Крум']); g.drop([uid(1)]); assert.equal(s.list().length, 0);
});
test('подаване и четене в страницата', () => {
  const s = createHeroStore(dir()); s.session(false).note(J([H(1, 5, { home: '");alert(1)//\u2028' })])); const c = vm.createContext({}); c.window = c; vm.runInContext(give(s.all()), c);
  assert.equal(c.__heroes.heroes[0].home, '");alert(1)//\u2028'); assert.equal(vm.runInContext(peek(0), c), null);
  c.__game = { state: { heroPacks: { a: H(1, 6) }, heroGone: [], heroMine: [], heroWorld: '', heroVer: 2 } }; assert.equal(vm.runInContext(peek(2), c), null); assert.ok(s.session(false).note(vm.runInContext(peek(0), c)));
});
