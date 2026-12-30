// Каменната глава: до залите се влиза пеша, стените не се минават, таванът е над главата, горе се стои върху скалата.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as W from '../shared/world.js'; import { GLAVA, HALLS, COVER, POOL, caveAt } from '../shared/peshteri.js'; import { POIS } from '../shared/geo.js'; import { MOBS } from '../shared/data/index.js'; import { planSpawns } from '../server/game/ai-spawn.js';
import { registerHooks } from 'node:module';
registerHooks({ resolve(s, c, next) { return next(/^(\.\.\/)+shared\//.test(s) && /\/client\/js\//.test(c.parentURL || '') ? new URL('../' + s.replace(/^(\.\.\/)+/, ''), import.meta.url).href : s, c); } });
globalThis.matchMedia ??= () => ({ matches: false }); globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { step, groundAt } = await import('../client/js/core/physics.js');
const at = (dx, dz) => [GLAVA.x + dx, GLAVA.z + dz];
const walk = (b, pts, seconds = 60) => { let i = 0; for (let t = 0; t < seconds * 20 && i < pts.length; t++) { const [x, z] = at(...pts[i]), dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); if (d < 1) { i++; continue; } step(b, dx / d * 6, dz / d * 6, 0.05); } return i === pts.length; };
const body = (dx, dz) => { const [x, z] = at(dx, dz); return { x, z, y: W.heightAt(x, z), vy: 0, grounded: true, swimming: false }; };

test('от полето се влиза пеша до всяка зала и се излиза', () => {
  const ways = { gnezdo: [[-62, 34], [-34, 17], [-37, -2], [-24, -22]], legovishte: [[-62, 34], [-34, 17], [-20, 15], [-8, 8], [14, 7], [24, 12], [36, 22]], skrivnost: [[-62, 34], [-34, 17], [-20, 15], [-8, 8], [-8, -12], [-1, -18], [10, -18.5], [13, -28], [22, -36]] };
  for (const [id, w] of Object.entries(ways)) { const b = body(-90, 51); assert.ok(walk(b, w), `${id}: спря на ${(b.x - GLAVA.x).toFixed(1)}, ${(b.z - GLAVA.z).toFixed(1)}`); assert.ok(W.inCave(b.x, b.z, b.y), id); assert.ok(b.y < 6); assert.ok(walk(b, [...w].reverse().concat([[-90, 51]])), `${id}: не излиза`); }
});
test('отвътре през скалата не се минава, и със скок', () => {
  for (const id in HALLS) for (let i = 0; i < 24; i++) { const h = HALLS[id], b = body(h.x + (id === 'ezero' ? -12 : 0), h.z), a = i / 24 * 6.2832; for (let t = 0; t < 300; t++) { if (b.grounded && t % 12 === 0) { b.vy = 7; b.grounded = false; } step(b, Math.sin(a) * 9, Math.cos(a) * 9, 0.05); const c = caveAt(b.x, b.z); assert.ok(!c || c.d < 0.3 || !W.caveUnder(b.x, b.z, COVER) || b.y > W.caveUnder(b.x, b.z, COVER).top - 0.05, `${id}: излезе през стената при ${(b.x - GLAVA.x).toFixed(1)}, ${(b.z - GLAVA.z).toFixed(1)}, y ${b.y.toFixed(1)}, горе ${W.caveUnder(b.x, b.z, COVER)?.top.toFixed(1)}, d ${c?.d.toFixed(1)}`); const u = W.caveUnder(b.x, b.z); assert.ok(!u || b.y < u.roof || b.y > u.top - 0.05, `${id}: над тавана`); } }
});
test('таванът е над главата навсякъде, водата е само в езерото', () => {
  for (let x = -60; x < 60; x += 0.7) for (let z = -46; z < 52; z += 0.7) { const p = at(x, z), u = W.caveUnder(...p); if (!u) continue; assert.ok(u.roof - W.heightAt(...p) > 2.4, `${x} ${z}`); if (Math.hypot(x - POOL.x, z - POOL.z) > POOL.r + 3) assert.ok(W.waterAt(...p) < 0); }
});
test('горе се качва пеша и се върви по скалата над пещерата', () => {
  const b = body(118, -20); assert.ok(walk(b, [[60, -20], [30, -12], [-6, 10], [-17, 9]], 90), `спря на ${(b.x - GLAVA.x).toFixed(1)}, ${(b.z - GLAVA.z).toFixed(1)}`); assert.ok(b.y > 36, 'височина ' + b.y);
  const [x, z] = at(-2, 14); if (W.caveUnder(x, z)) assert.ok(Math.abs(groundAt(x, z, 45) - W.caveUnder(x, z).top) < 0.01);
});
test('през дупката се пада в езерото', () => { const [x, z] = at(9, -7), b = { x, z, y: 44, vy: 0, grounded: false, swimming: false }; for (let t = 0; t < 200; t++) step(b, 0, 0, 0.05); assert.ok(b.swimming && b.y < 2, 'на ' + b.y); });
test('обитателите са вътре, главатарят е сам', () => {
  const L = planSpawns({ MOBS, POIS, ...W }).filter((s) => s.def.id.startsWith('glava_')); assert.equal(L.filter((s) => s.def.id === 'glava_pazach').length, 1); assert.ok(L.filter((s) => s.def.id === 'glava_prilep').length >= 5);
  for (const s of L) assert.ok(W.inCave(s.x, s.z, W.heightAt(s.x, s.z)), s.def.id);
  assert.equal(W.RESOURCE_NODES.filter((n) => n.type === 'kovcheg').length, 1);
  for (const n of W.RESOURCE_NODES) { const c = caveAt(n.x, n.z); if (c && c.d < 1) assert.ok(['kovcheg', 'mushroom'].includes(n.type), n.type); }
});
