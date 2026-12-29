import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inBounds } from '../shared/world.js';

test('далечните планини са отвъд картата, не минават през нея', () => {
  const src = readFileSync(new URL('../client/js/render/world-range.js', import.meta.url), 'utf8'), m = src.match(/export const RANGES = (\[[\s\S]*?\]);\n/);
  assert.ok(m, 'няма таблица RANGES'); const bad = [];
  for (const [P, w] of JSON.parse(m[1])) for (let i = 0; i < P.length - 1; i++) for (let k = 0; k <= 20; k++) {
    const [a, b] = [P[i], P[i + 1]], x = a[0] + (b[0] - a[0]) * k / 20, z = a[1] + (b[1] - a[1]) * k / 20, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let t = -1; t <= 1; t += 0.25) { const X = x - (b[1] - a[1]) / l * t * w / 2, Z = z + (b[0] - a[0]) / l * t * w / 2; if (inBounds(X, Z)) bad.push([Math.round(X), Math.round(Z)]); }
  }
  assert.deepEqual(bad, []);
});
