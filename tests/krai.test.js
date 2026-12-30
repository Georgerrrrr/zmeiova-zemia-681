// Краят на света: по суша героят опира в отвесен бряг, а не в невидима стена.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOWN_LAYOUT, heightAt } from '../shared/world.js';
import { registerHooks } from 'node:module';
registerHooks({ resolve(s, c, next) { return next(/^(\.\.\/)+shared\//.test(s) && /\/client\/js\//.test(c.parentURL || '') ? new URL('../' + s.replace(/^(\.\.\/)+/, ''), import.meta.url).href : s, c); } });
globalThis.matchMedia ??= () => ({ matches: false }); globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { step } = await import('../client/js/core/physics.js');
const W = await import('../shared/world.js');

test('по суша никой не стига до невидимата граница: спира го брегът, и при скачане', () => {
  let dry = 0; const open = [];
  for (let z = -4204; z < 4204; z += 40) for (let x = -5420; x < 5420; x += 8) {
    const b = W.boundaryDist(x, z); if (b < 31 || b > 42 || W.isSea(x, z)) continue;
    const e = 4, gx = W.boundaryDist(x + e, z) - W.boundaryDist(x - e, z), gz = W.boundaryDist(x, z + e) - W.boundaryDist(x, z - e), l = Math.hypot(gx, gz) || 1, p = { x, z, y: W.heightAt(x, z), vy: 0, grounded: true, swimming: false };
    let m = 99, wet = false; for (let i = 0; i < 160 && !wet && m > 1.2; i++) { if (i % 14 === 0 && p.grounded) { p.vy = 8; p.grounded = false; } step(p, -gx / l * 7, -gz / l * 7, 1 / 20); wet = p.swimming || W.waterAt(p.x, p.z) > p.y; m = Math.min(m, W.boundaryDist(p.x, p.z)); }
    if (wet) continue; dry++; if (m <= 1.2) open.push(`${Math.round(x)},${Math.round(z)}`);
  }
  assert.ok(dry > 300, 'малко опити: ' + dry); assert.ok(open.length <= dry * 0.01, `отворен край на ${open.length} от ${dry}: ${open.slice(0, 12).join(' ')}`);
});
