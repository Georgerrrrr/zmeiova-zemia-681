// Случайните имена на нов герой: достатъчно, различни и такива, каквито сървърът приема.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomName, BAD } from '../shared/names.js';

test('всеки род и пол има стотици имена, приети от правилото за име', () => {
  for (const race of ['bulgar', 'slav', 'thracian', 'romei', 'zmey', 'samodiva']) for (const sex of ['m', 'f']) for (const lang of ['bg', 'en']) {
    const all = new Set(); let last = '';
    for (let i = 0; i < 4000; i++) { const n = randomName(race, sex, lang); assert.match(n, lang === 'bg' ? /^[А-Я][а-я]{1,15}$/ : /^[A-Z][a-z]{1,15}$/); assert.notEqual(n, last); if (lang === 'bg') assert.doesNotMatch(n.toLowerCase(), BAD); all.add(last = n); }
    assert.ok(all.size >= 100, `${race} ${sex} ${lang}: само ${all.size}`);
  }
});
