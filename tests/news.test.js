// „Какво е ново“: подредено по версия, на двата езика, без празни точки.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, NEWS } from '../shared/news.js';
test('бележките по версии са подредени и пълни', () => {
  const n = NEWS.map((x) => +/^0\.3\.(\d+)$/.exec(x.v)[1]); assert.deepEqual(n, [...new Set(n)].sort((a, b) => b - a));
  for (const x of NEWS) { const L = KINDS.flatMap(([k]) => x[k] || []); assert.ok(L.length, x.v); assert.match(x.date, /^20\d\d-\d\d-\d\d$/); for (const k in x) assert.ok(['v', 'date', ...KINDS.map((q) => q[0])].includes(k), k);
    for (const [bg, en] of L) { assert.match(bg, /[а-я]/); assert.ok(en && !/[а-я]/i.test(en), en); for (const s of [bg, en]) assert.ok(!/[—–]|\.$/.test(s), s); } }
});
