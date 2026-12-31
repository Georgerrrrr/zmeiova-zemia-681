// Змейските ребра: през лимана се минава пеша, по падналото ребро се стига до гнездото и сървърът не сваля оттам.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as W from '../shared/world.js'; import { spineZ, FALLEN, GNEZDO, TAYNA, RIBS } from '../shared/rebra.js'; import { POIS } from '../shared/geo.js'; import { MOBS } from '../shared/data/index.js'; import { planSpawns } from '../server/game/ai-spawn.js';
import { registerHooks } from 'node:module';
registerHooks({ resolve(s, c, next) { return next(/^(\.\.\/)+shared\//.test(s) && /\/client\/js\//.test(c.parentURL || '') ? new URL('../' + s.replace(/^(\.\.\/)+/, ''), import.meta.url).href : s, c); } });
globalThis.matchMedia ??= () => ({ matches: false }); globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { step } = await import('../client/js/core/physics.js'), O = W.POIS.ongal;
const body = (x, z) => ({ x, z, y: W.heightAt(x, z), vy: 0, grounded: true, swimming: false });
const walk = (b, pts, seconds = 60, each = () => {}) => { let i = 0; for (let t = 0; t < seconds * 20 && i < pts.length; t++) { const [x, z] = pts[i], dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); if (d < 0.8) { i++; continue; } step(b, dx / d * 6, dz / d * 6, 0.05); each(b); } return i === pts.length; };
const spine = (a, b) => { const L = []; for (let u = a; u <= b; u += 5) L.push([O.x + u, spineZ(O.x + u)]); return L; };
test('по гръбнака се минава от стана до другия бряг без плуване', () => { const L = spine(142, 264), b = body(...L[0]); let swam = false; assert.ok(walk(b, L, 60, (b) => { swam ||= b.swimming; }), `спря на ${(b.x - O.x).toFixed(1)}`); assert.equal(swam, false); });
test('по падналото ребро се стига до гнездото; там сървърът признава опората', () => {
  const b = body(FALLEN.x, FALLEN.z + 1.4); assert.ok(walk(b, [[FALLEN.x, FALLEN.z], [FALLEN.x1, FALLEN.z1], [GNEZDO.x, GNEZDO.z]], 30, (b) => assert.ok(b.y - Math.max(W.footAt(b.x, b.z, b.y), W.waterAt(b.x, b.z) - 1.6) < 2.6)), `спря на ${b.x - FALLEN.x}, ${b.z - FALLEN.z}`);
  assert.ok(Math.abs(b.y - GNEZDO.y) < 0.1, 'височина ' + b.y); assert.ok(Math.hypot(b.x - POIS.rebra_gnezdo.x, b.z - POIS.rebra_gnezdo.z) < POIS.rebra_gnezdo.radius && b.y > POIS.rebra_gnezdo.up);
  assert.equal(W.footAt(GNEZDO.x, GNEZDO.z, 0), W.heightAt(GNEZDO.x, GNEZDO.z), 'отдолу се плува');
});
test('обитатели, тайна и ребра са на място', () => {
  const L = planSpawns({ MOBS, POIS, ...W }).filter((s) => s.def.id === 'rebra_rak'); assert.equal(L.length, MOBS.rebra_rak.count); for (const s of L) assert.ok(W.isWalkable(s.x, s.z));
  assert.equal(W.RESOURCE_NODES.filter((n) => n.type === 'torbichka').length, 1); assert.ok(W.waterAt(TAYNA.x, TAYNA.z) - W.heightAt(TAYNA.x, TAYNA.z) < 1); assert.equal(RIBS.length, 15);
});
test('под падналото ребро никой не се запъва, а бордът на гнездото спира тичащия, но не входа и плуващия отдолу', () => {
  const G = GNEZDO, F = FALLEN; for (const dt of [1 / 60, 0.05, 0.2]) {
    const run = (b, a, v, sec) => { for (let i = 0; i < sec / dt; i++) step(b, Math.sin(a) * v, Math.cos(a) * v, dt); return b; };
    for (let x = F.x - 1; x <= F.x + 1.6; x += 0.2) { const z = -3909.2, b = run({ x, z, y: W.heightAt(x, z), vy: 0, grounded: true, swimming: false }, 0, 5, 1.5); assert.ok(b.z > z + 1.5, `запъва се при ${x.toFixed(1)}, dt ${dt.toFixed(3)}: ${b.z.toFixed(2)}`); }
    const door = Math.atan2(F.x - F.x1, F.z - F.z1); for (let k = 0; k < 48; k++) { const a = k / 48 * Math.PI * 2, off = Math.abs(Math.atan2(Math.sin(a - door), Math.cos(a - door))); if (off < 0.5) continue; const b = run({ x: G.x, z: G.z, y: G.y, vy: 0, grounded: true, swimming: false }, a, 8.5, 0.6); assert.ok(b.y > G.y - 0.4, `пада към ${a.toFixed(2)}, dt ${dt.toFixed(3)}`); }
    const s = run({ x: G.x - 6, z: G.z, y: W.waterAt(G.x, G.z) - 1.25, vy: 0, grounded: false, swimming: true }, Math.PI / 2, 3, 4); assert.ok(s.x > G.x + 4, 'отдолу се плува');
    const c = body(F.x, F.z + 1.4); let i = 0; const P = [[F.x, F.z], [F.x1, F.z1], [G.x, G.z]]; for (let t = 0; t < 20 / dt && i < 3; t++) { const dx = P[i][0] - c.x, dz = P[i][1] - c.z, d = Math.hypot(dx, dz); if (d < 0.9) { i++; continue; } step(c, dx / d * 6, dz / d * 6, dt); } assert.equal(i, 3, 'качването, dt ' + dt.toFixed(3));
  }
});
