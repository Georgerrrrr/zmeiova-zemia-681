// Цветовете на уменията: всяко умение на играч има плочка, а в един клас никои две не си приличат.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ABILITIES, CLASSES } from '../shared/data/index.js';
const src = fs.readFileSync(new URL('../client/js/ui/spellart.js', import.meta.url), 'utf8'), ART = Object.fromEntries([...src.matchAll(/(\w+): \['(#[0-9a-f]{6})', '(#[0-9a-f]{6})'\]/g)].map((m) => [m[1], [m[2], m[3]]]));
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), Y = (c) => { const [r, g, b] = rgb(c).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const lab = (c) => { const [r, g, b] = rgb(c).map(lin), f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
test('плочките на уменията са пълни, различими и четливи', () => {
  for (const cls of Object.keys(CLASSES)) { const L = Object.values(ABILITIES).filter((a) => a.classId === cls); assert.ok(L.length >= 8, cls);
    for (const a of L) assert.ok(ART[a.id], a.id);
    for (let i = 0; i < L.length; i++) for (let j = 0; j < i; j++) { const p = lab(ART[L[i].id][0]), q = lab(ART[L[j].id][0]), d = Math.hypot(...p.map((v, k) => v - q[k])); assert.ok(d >= 24, `${L[i].id} и ${L[j].id}: ${d.toFixed(0)}`); assert.notEqual(L[i].icon, L[j].icon); } }
  for (const [id, [bg, fg]] of Object.entries(ART)) { assert.ok(ABILITIES[id], id); const k = (Y(fg) + 0.05) / (Y(bg) + 0.05); assert.ok(k >= 1.9, `${id}: ${k.toFixed(1)}`); }
});
