import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGES } from '../cloud/priyateli-stranici.js';
import { make } from '../tools/stranici.mjs';
import fs from 'node:fs';
test('страниците за поверителност и правила са като файловете в docs (иначе: node tools/stranici.mjs)', () => {
  assert.equal(fs.readFileSync(new URL('../cloud/priyateli-stranici.js', import.meta.url), 'utf8'), make());
  for (const p of ['/privacy', '/rules']) { assert.match(PAGES[p], /id="en"/); assert.match(PAGES[p], /id="bg" lang="bg"/); assert.doesNotMatch(PAGES[p], /\*\*|\]\(/); }
});
