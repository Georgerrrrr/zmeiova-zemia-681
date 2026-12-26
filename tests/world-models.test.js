// Моделите на селищата: покривите са затворени тела и под всеки пламък има видима стойка.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

// в браузъра /shared е до /js; тук го насочваме към корена
registerHooks({ resolve(s, c, next) { return next(/^(\.\.\/)+shared\//.test(s) && /\/client\/js\//.test(c.parentURL || '') ? new URL('../' + s.replace(/^(\.\.\/)+/, ''), import.meta.url).href : s, c); } });
globalThis.fetch = async (u) => ({ json: async () => JSON.parse(fs.readFileSync(new URL(u))) });
const THREE = await import('three'), { POIS } = await import('../shared/world.js'), { GB } = await import('../client/js/render/world-geo.js'), { createTowns } = await import('../client/js/render/world-towns.js');

/** Сборът на площите като вектори е нула само при затворено тяло: липсваща страна го нарушава. */
function leak(g) { const n = [0, 0, 0], P = (i) => g.p.slice(i * 3, i * 3 + 3); for (let t = 0; t < g.i.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => P(g.i[t + k])), u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]); n[0] += u[1] * w[2] - u[2] * w[1]; n[1] += u[2] * w[0] - u[0] * w[2]; n[2] += u[0] * w[1] - u[1] * w[0]; } return Math.hypot(...n); }

test('покриви, навеси и вдигнати кутии са затворени и отдолу', () => {
  for (const [w, d] of [[5, 5], [4, 9], [9, 4]]) assert.ok(leak(new GB().hip(w, 2, d, 3)) < 1e-3, `hip ${w}x${d}`);
  assert.ok(leak(new GB().box(3, 1, 2, 0, 2, 0)) < 1e-3, 'кутия'); assert.ok(leak(new GB().sheet([0, 2, 2], [3, 2, 2], [3, 3, 0], [0, 3, 0])) < 1e-3, 'навес');
});

test('под всеки пламък в селищата има стойка, която се рисува заедно с него', async () => {
  for (let i = 0; i < 100; i++) await new Promise((r) => setTimeout(r, 5)); // реквизитът се зарежда
  const scene = new THREE.Scene(), towns = createTowns({ scene, atlas: null, noiseTex: null, quality: 'low' }), fg = scene.children.find((o) => o.name === 'fires').geometry; let n = 0; const bad = [], v = new THREE.Vector3(), tri = new THREE.Triangle(), q = new THREE.Vector3(), I = [0, 1, 2].map(() => new THREE.Vector3());
  for (const c of Object.values(POIS)) for (const far of [0, 200]) { // отблизо и отдалече, когато дребните неща вече са скрити
    const at = { x: c.x + far, y: 0, z: c.z }; towns.update(at, at, true); const F = fg.attributes.iP.array, K = fg.attributes.iK.array, L = [];
    for (let i = 0; i < fg.instanceCount; i++) if (K[i * 2] < 0.5 && Math.hypot(F[i * 4] - c.x, F[i * 4 + 2] - c.z) < c.radius + 15) L.push([F[i * 4], F[i * 4 + 1], F[i * 4 + 2], 9]);
    for (const m of scene.children) { if (!m.name.startsWith(`town:${c.id}`) || !m.visible) continue; const P = m.geometry.attributes.position, X = m.geometry.index;
      for (let t = 0; t < X.count; t += 3) { for (let k = 0; k < 3; k++) I[k].fromBufferAttribute(P, X.getX(t + k)).add(m.position); for (const f of L) { if (Math.abs(I[0].x - f[0]) > 3 || Math.abs(I[0].z - f[2]) > 3 || f[3] < 0.2) continue; tri.set(...I).closestPointToPoint(v.set(f[0], f[1], f[2]), q); if (q.y < f[1] + 0.12) f[3] = Math.min(f[3], q.distanceTo(v)); } } }
    n += L.length; for (const f of L) if (f[3] > 0.3) bad.push(`${c.id}${far ? ' отдалече' : ''} ${f.map((k) => k.toFixed(1)).join(' ')}`); }
  assert.ok(n > 300, `пламъци: ${n}`); assert.deepEqual(bad, []);
});
