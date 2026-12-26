// Лаунчерът показва само героите, с които е играно от този компютър.
import test from 'node:test';
import assert from 'node:assert/strict';
import { heroSession, showHeroes } from '../desktop/heroes.js';
const J = (...l) => JSON.stringify(l.map(([name, classId, level]) => ({ name, classId, level })));

test('помни своите от двата свята, следи нивото, маха изтрития и не пипа другите', async () => {
  const home = heroSession(false); let l = home(undefined, J(['Крум', 'warrior', 3], ['Мара', 'mage', 1])); assert.equal(l.length, 2);
  assert.equal(home(l, J(['Крум', 'warrior', 3], ['Мара', 'mage', 1])), null, 'без промяна не пише'); assert.equal(home(l, null), null);
  l = home(l, J(['Крум', 'warrior', 4])); assert.deepEqual(l.map((h) => [h.name, h.level]), [['Крум', 4]]);
  l = heroSession(true)(l, J(['Крум', 'warrior', 9])); assert.equal(l.length, 2, 'същото име в чужд свят е друг герой');
  assert.equal(heroSession(true)(l, J()), null, 'празен списък в друг свят не трие стари'); 
  const two = heroSession(false); let m = two([], J(['А', 'mage', 1])); m = two(m, J(['Б', 'mage', 1])); assert.equal(m.length, 2, 'друг профил на същия компютър'); assert.deepEqual(two(m, J()).map((h) => h.name), ['А'], 'изтрит последен герой');
  const s = await showHeroes(l, process.cwd()); assert.deepEqual(s.map((h) => [h.level, h.guest]), [[9, true], [4, false]]); assert.ok(s[0].cls);
});
test('чуждият свят не може да вкара боклук', () => {
  const s = heroSession(true); for (const j of ['{', '5', 'x'.repeat(9000), 7]) assert.equal(s([], j), null);
  assert.equal(s([], JSON.stringify([null, { name: 'a'.repeat(99), classId: 'mage', level: 1 }, { name: 'А', classId: '__proto__<', level: 1 }, { name: 'А', classId: 'mage', level: 1e9 }])), null);
});
