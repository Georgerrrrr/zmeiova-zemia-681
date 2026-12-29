// Верандите на аула и храма: качваш се по стъпалата, минаваш между стълбовете, стената спира.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOWN_LAYOUT, heightAt } from '../shared/world.js';
import { registerHooks } from 'node:module';
registerHooks({ resolve(s, c, next) { return next(/^(\.\.\/)+shared\//.test(s) && /\/client\/js\//.test(c.parentURL || '') ? new URL('../' + s.replace(/^(\.\.\/)+/, ''), import.meta.url).href : s, c); } });
globalThis.matchMedia ??= () => ({ matches: false }); globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { step } = await import('../client/js/core/physics.js');

const walk = (p, from, to, secs = 6) => {
  const co = Math.cos(p.rot), si = Math.sin(p.rot), W = ([x, z]) => ({ x: p.x + x * co + z * si, z: p.z - x * si + z * co }), a = W(from), b = W(to), body = { ...a, y: heightAt(a.x, a.z), vy: 0, grounded: true };
  for (let t = 0; t < secs * 60; t++) { const dx = b.x - body.x, dz = b.z - body.z, d = Math.hypot(dx, dz); if (d < 0.1) break; step(body, dx / d * 5, dz / d * 5, 1 / 60); }
  const dx = body.x - p.x, dz = body.z - p.z; return { x: dx * co - dz * si, z: dx * si + dz * co, up: body.y - heightAt(p.x, p.z) };
};
test('верандата на храма: от всяка страна, между стълбовете, без минаване през стената', () => {
  for (const p of TOWN_LAYOUT.filter((q) => q.t === 'temple')) {
    const w = p.w; for (const [x, z] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { const e = walk(p, [x * (w / 2 + 2), z * (w / 2 + 2)], [x * w * 0.33, z * w * 0.33]); assert.ok(Math.abs(e.up - 1.08) < 0.1, `${p.poi} страна ${x},${z}: височина ${e.up.toFixed(2)}`); }
    const e = walk(p, [0, w / 2 + 2], [0, 0]); assert.ok(e.z > w * 0.25, 'стената спира');
    const c = walk(p, [w * 0.6, w * 0.32], [-w * 0.6, w * 0.32]); assert.ok(c.x < -w * 0.5, 'обикаля се по верандата');
  }
});
test('верандата на аула: качване по предните стъпала и разходка зад колоните', () => {
  for (const p of TOWN_LAYOUT.filter((q) => q.t === 'palace')) { const e = walk(p, [1.5, p.d / 2 + 4], [1.5, p.d / 2 - 1.3]); assert.ok(Math.abs(e.up - 0.8) < 0.1, `${p.poi}: ${e.up.toFixed(2)}`); assert.ok(walk(p, [1.5, p.d / 2 + 4], [1.5, 0]).z > p.d / 2 - 2.5, 'стената спира'); }
});
test('колонадите във всички градове: стъпваш под тях, стената спира, ковачницата е отворена', () => {
  const top = { domus: 0.25, baths: 0.35, basilica: 0.4 }, seen = {};
  for (const p of TOWN_LAYOUT.filter((q) => top[q.t])) { // понякога пред фасадата има друга сграда, затова броим
    const s = seen[p.t] ??= [0, 0], x = p.w * 0.2 + (p.t === 'baths' ? p.w * 0.1 : 0); s[1]++; const e = walk(p, [x, p.d / 2 + 2.2], [x, p.d / 2 - 1.2]); if (Math.abs(e.up - top[p.t]) < 0.12) s[0]++;
    assert.ok(walk(p, [x, p.d / 2 + 2.2], [x, 0]).z > p.d / 2 - 2.2, p.poi + ' ' + p.t + ': стената спира');
  }
  for (const k in seen) assert.ok(seen[k][0] / seen[k][1] > 0.7, `${k}: ${seen[k]}`);
  const f = TOWN_LAYOUT.filter((q) => q.t === 'forge'), ok = f.filter((p) => { const e = walk(p, [0.4, p.d / 2 + 1.5], [-0.4, 0.9]); return Math.abs(e.z - 0.9) < 0.3; }).length; assert.ok(ok / f.length > 0.7, `ковачници ${ok}/${f.length}`);
});
