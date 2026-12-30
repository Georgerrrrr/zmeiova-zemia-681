// Верегава: отбраната и Лупин за сам герой. Пуска се с включено начало: START_ON=slav node --import ./tests/starts-on.mjs tests/veregava-boi.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASS, siege, marian } from './boi-kit.mjs';

const RUNS = +process.env.RUNS || 5, ONLY = process.env.CLASS?.split(',') || CLASS;
for (const [name, f] of [['стената от щитове', (c, n) => siege(c, n, 'q_ver_stena')], ['Лупин', (c, n) => marian(c, n, 'q_ver_lupin', 'ver_lupin', 'ver_salove', 14)]]) for (const c of ONLY) test(`${name}: ${c}, сам, с предмети от поръките`, () => {
  const l = Array.from({ length: RUNS }, (_, i) => f(c, i + 1)); if (process.env.SHOW) for (const r of l) console.log(c, JSON.stringify(r, (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));
  assert.ok(l.filter((r) => r.win).length >= l.length * 0.6);
});
