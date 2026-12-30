// Градовете: никога един изход, пътеките от портите са проходими, а собственият град е разпознаваем (shared/towns.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { TOWN_LAYOUT, POIS, PATHS, INNS, isWalkable, roadDist, heightAt } from '../shared/world.js';
import { TOWN_PLANS, OWN_SIZES, exitsFor } from '../shared/towns.js';
import { GRADOVE } from '../shared/gradove/ongal.js';

const cities = Object.values(POIS).filter((p) => p.kind === 'city'), of = (id) => TOWN_LAYOUT.filter((p) => p.poi === id);
test('всеки град има от 2 до 4 изхода и през всяка порта се минава', () => {
  for (const c of cities) {
    assert.ok(c.gates.length >= 2 && c.gates.length <= 4, `${c.id}: ${c.gates.length} изхода`); if (GRADOVE[c.id] || c.style === 'port') continue;
    assert.ok(c.gates.length >= 2 && c.gates.length <= Math.max(4, exitsFor(c.radius)), c.id);
    for (const g of c.gates) for (let r = c.radius * 0.6; r < c.radius + 6; r++) { const s = Math.sin(g), k = Math.cos(g); let ok = false; for (let o = -3; o <= 3; o += 0.5) ok ||= isWalkable(c.x + s * r + k * o, c.z + k * r - s * o); assert.ok(ok, `${c.id}: портата на ${Math.round(g * 57.3)}° е запушена на ${Math.round(r)} м`); }
  }
});
test('пътеките от портите: сухи, полегати и свършват на път', () => {
  for (const q of PATHS) {
    if (!cities.some((c) => c.id === q.city) || Math.hypot(q.p[0][0] - POIS[q.city].x, q.p[0][1] - POIS[q.city].z) > 3) continue; // уличките са вътре
    q.p.forEach(([x, z], i) => { assert.ok(heightAt(x, z) > 0.4, q.city); if (i && i < q.p.length - 1) assert.ok(isWalkable(x, z), `${q.city}: пътеката е запушена на ${i}`); });
    const e = q.p[q.p.length - 1]; assert.ok(roadDist(...e) < 1, `${q.city}: пътеката не стига до път`);
  }
});
test('собственият град: сградите му са там, не се застъпват и хан има', () => {
  for (const [id, plan] of Object.entries(TOWN_PLANS)) {
    const own = of(id).filter((p) => Object.hasOwn(OWN_SIZES, p.t)); assert.ok(new Set(own.map((p) => p.t)).size >= 3, id); assert.ok(INNS.some((i) => i.city === id), id); if (plan.wall) assert.ok(of(id).some((p) => p.t === plan.wall));
    const big = of(id).filter((p) => p.w > 5 && p.h > 3 && !/gate|tower|stone$|rampart|patched|pier|ship|lighthouse/.test(p.t)); for (const a of big) for (const b of big) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > Math.min(a.w, a.d, b.w, b.d) * 0.8, `${id}: ${a.t} и ${b.t}`);
  }
});
