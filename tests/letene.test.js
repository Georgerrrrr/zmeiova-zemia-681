// Летенето на змея: чистата стъпка. Излита, обикаля Ребрата, издига се само в топъл стълб, пикира и връща височината, каца меко, при всякакви кадри.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KRILE, LETI, letiStep, mozheKaca, namestiKaca, novo, wrap } from '../shared/letene.js';
import { boundaryDist, heightAt, waterAt } from '../shared/world.js';
import { POIS } from '../shared/geo.js';
import { REBRA } from '../shared/rebra.js';
import { ETAPI } from '../shared/data/zmeyche.js';

const FLAT = { ground: () => 0 }, WORLD = { ground: heightAt, water: waterAt, edge: boundaryDist };
const vis = (y, sp = LETI.leti, o = {}) => Object.assign(novo(0, y, 0, 0, 'air'), { sp, t: 9, ...o });
/** plan(t, s) → вход; each(s, t) след всяка стъпка. */
function fly(s, plan, sec, env = FLAT, hz = 60, each) { const n = Math.round(sec * hz); let way = 0; for (let k = 0; k < n; k++) { const x = s.x, y = s.y, z = s.z; letiStep(s, { yaw: s.yaw, pitch: 0, ...plan(k / hz, s) }, env, 1 / hz); way += Math.hypot(s.x - x, s.y - y, s.z - z); assert.ok([s.x, s.y, s.z, s.yaw, s.sp, s.pitch, s.roll, s.flap].every(Number.isFinite)); each?.(s, (k + 1) / hz, way); } return way; }

test('етапът е този, който може да се язди', () => { assert.deepEqual(Object.values(ETAPI).filter((e) => e.can.includes('ezda')).map((e) => e.stage), [LETI.etap]); assert.equal(KRILE.length, 4); });
test('излитане: кратко Space е подскок, задържано е излитане; X не е нужен', () => {
  const a = novo(0, 0, 0); let top = 0; fly(a, (t) => ({ up: t < 0.12 }), 2, FLAT, 60, (s) => { top = Math.max(top, s.y); }); assert.equal(a.mode, 'ground'); assert.ok(top > 0.6 && top < 1.5, 'подскок ' + top);
  const b = novo(0, 0, 0); fly(b, () => ({ up: 1 }), 2); assert.equal(b.mode, 'air'); assert.ok(b.y > 7, 'височина ' + b.y);
  const c = novo(0, 0, 0); fly(c, () => ({ f: 1 }), 3); assert.ok(Math.abs(c.sp - LETI.tich) < 0.3); fly(c, () => ({ f: 1, dive: 1 }), 3); assert.ok(Math.abs(c.sp - LETI.galop) < 0.3); assert.equal(c.y, 0);
});
test('реене: 14 м/с и около 0,6 м/с надолу, хоризонтът се изправя; при земята каца сам и меко', () => {
  const s = vis(60, 14, { roll: 0.8, yr: 1 }); fly(s, () => ({}), 2); const y = s.y; fly(s, () => ({}), 10); assert.ok(Math.abs(s.sp - LETI.ree) < 1.2, 'скорост ' + s.sp); assert.ok((y - s.y) / 10 > 0.4 && (y - s.y) / 10 < 0.8, 'потъва ' + (y - s.y) / 10); assert.ok(Math.abs(s.roll) < 0.02);
  const l = vis(4, 14); let hit = 0; fly(l, () => ({}), 16, FLAT, 60, (q) => { if (q.mode !== 'air' && !hit) hit = 1; if (q.y < 0.3) assert.ok(q.vy > -2.5, 'удар ' + q.vy); assert.ok(q.y >= -0.01); }); assert.equal(l.mode, 'ground', 'на ' + l.y);
});
test('пикиране до 38 м/с и поне 70% от височината обратно; засилката не свършва веднага', () => {
  const s = vis(200, 20); let fast = 0; fly(s, () => ({ f: 1, dive: 1, pitch: -0.5 }), 3.6, FLAT, 60, (q) => { fast = Math.max(fast, q.sp); }); assert.ok(fast > 34 && fast <= LETI.pik + 0.5, 'бързо ' + fast);
  let low = 1e9, high = 0; fly(s, () => ({ f: 1, pitch: 0.7 }), 6, FLAT, 60, (q) => { low = Math.min(low, q.y); if (q.sp > 14) high = Math.max(high, q.y); }); assert.ok((high - low) / (200 - low) > 0.7, `върнато ${(high - low).toFixed(0)} от ${(200 - low).toFixed(0)}`);
  const k = vis(200, 37); fly(k, () => ({ f: 1 }), 3); assert.ok(k.sp > 32, 'след 3 сек ' + k.sp);
});
test('S дърпа обратно на погледа: гледаш надолу и се издигаш; Ctrl слиза и каца', () => {
  const s = vis(30); fly(s, () => ({ b: 1, pitch: -0.7 }), 7); assert.ok(s.y > 40, 'издигна се до ' + s.y); assert.ok(s.sp < -5);
  const d = vis(30); fly(d, () => ({ down: 1 }), 8, FLAT, 60, (q) => assert.ok(q.vy > -LETI.spusk - 1)); assert.equal(d.mode, 'ground');
});
test('Space: равни махове издигат, точният ритъм малко повече, задържаният също лети добре', () => {
  const up = (hold) => { const s = vis(20, 14); fly(s, (t) => ({ up: hold ? 1 : t % LETI.mah < 0.1 }), 10); return s; }, a = up(true), b = up(false); assert.ok(a.y - 20 > 45, 'задържан ' + a.y); assert.ok(b.takt > 10 && b.y > a.y * 1.05 && b.y < a.y * 1.5, `ритъм ${b.y} и ${a.y}`);
});
test('100 м само с реене в кръг в топъл стълб', () => {
  const env = { ground: () => 0, wind: (x, y, z) => ({ x: 0, y: 7 * Math.max(0, 1 - (Math.hypot(x - 14, z) / 45) ** 2), z: 0 }) }, s = vis(20, 14); let t = 0; fly(s, (q) => { t = q; return s.y < 120 ? { l: 0.7 } : {}; }, 40, env); assert.ok(s.y >= 119, 'стигна ' + s.y);
});
test('кадрите не менят пътя: 20, 60 и 120 к/с под 3%', () => {
  const plan = (t) => ({ f: t < 14 ? 1 : 0, yaw: Math.sin(t * 0.5) * 1.6, pitch: Math.sin(t * 0.7) * 0.5, dive: t > 6 && t < 8 ? 1 : 0, up: t > 9 && t < 12 ? 1 : 0, r: t > 15 ? 0.6 : 0 }), go = (hz) => { const s = vis(150); return { s, way: fly(s, plan, 20, FLAT, hz) }; }, m = go(60);
  for (const hz of [20, 30, 120]) { const q = go(hz); assert.ok(Math.abs(q.way - m.way) / m.way < 0.03, hz + ' път'); assert.ok(Math.hypot(q.s.x - m.s.x, q.s.y - m.s.y, q.s.z - m.s.z) / m.way < 0.03, hz + ' място'); }
  const j = vis(100); for (const dt of [0, NaN, -1, 5, 0.1, 1e-9]) { letiStep(j, { yaw: 0, pitch: NaN, f: 1 }, FLAT, dt); assert.ok(Number.isFinite(j.x + j.y + j.z + j.sp)); }
});
test('плавно: никъде няма рязък тласък, преобръщане или завой над 50°', () => {
  const s = vis(120); let v = null; fly(s, (t) => ({ f: 1, yaw: t % 6 < 3 ? 2 : -2, pitch: t % 8 < 4 ? 0.9 : -0.9 }), 30, FLAT, 60, (q) => { if (v) assert.ok(Math.hypot(q.vx - v[0], q.vy - v[1], q.vz - v[2]) * 60 < 85, 'тласък ' + Math.hypot(q.vx - v[0], q.vy - v[1], q.vz - v[2]) * 60); v = [q.vx, q.vy, q.vz]; assert.ok(Math.abs(q.roll) <= LETI.naklon + 0.01 && Math.abs(q.pitch) < 1.4); });
});
test('таванът и краят на света са меки; никъде не се влиза в земята', () => {
  const s = vis(150); fly(s, () => ({ f: 1, pitch: 1.1, up: 1 }), 60, FLAT, 30, (q) => assert.ok(q.y < LETI.tavan + 6)); assert.ok(s.y > LETI.tavan - 25);
  const O = POIS.ongal, e = Object.assign(vis(0), { x: O.x, z: O.z, y: heightAt(O.x, O.z) + 60 }), yaw = Math.atan2(O.x, O.z); let near = 1e9; fly(e, () => ({ f: 1, yaw, pitch: 0.1 }), 150, WORLD, 20, (q) => { near = Math.min(near, boundaryDist(q.x, q.z)); assert.ok(q.y > Math.max(heightAt(q.x, q.z), waterAt(q.x, q.z)) - 2.6); }); assert.ok(near < LETI.stena && near > 3, 'край ' + near);
});
test('Ребрата: излита, обикаля ги ниско и каца на суха и равна земя', () => {
  const x = REBRA.x - 95, z = REBRA.z, s = novo(x, heightAt(x, z), z, 0); fly(s, (t) => ({ up: t < 1.5 }), 2, WORLD); assert.equal(s.mode, 'air'); let turn = 0, a = Math.atan2(s.x - REBRA.x, s.z - REBRA.z), low = 1e9;
  fly(s, () => { const k = Math.atan2(s.x - REBRA.x, s.z - REBRA.z) + 0.35; return { f: 1, yaw: Math.atan2(REBRA.x + Math.sin(k) * 95 - s.x, REBRA.z + Math.cos(k) * 95 - s.z), pitch: 0.02 }; }, 45, WORLD, 30, (q) => { const b = Math.atan2(q.x - REBRA.x, q.z - REBRA.z); turn += wrap(b - a); a = b; low = Math.min(low, q.y - Math.max(heightAt(q.x, q.z), waterAt(q.x, q.z))); }); assert.ok(turn > 2 * Math.PI, 'обиколка ' + turn); assert.ok(low > 1, 'най-ниско ' + low);
  const at = namestiKaca(WORLD, s.x, s.z); assert.ok(at && mozheKaca(WORLD, at.x, at.z)); fly(s, () => (s.mode === 'ground' ? {} : { kam: at }), 17, WORLD, 30); assert.equal(s.mode, 'ground', JSON.stringify(s)); assert.ok(mozheKaca(WORLD, s.x, s.z)); assert.ok(Math.abs(s.y - heightAt(s.x, s.z)) < 0.05); assert.ok(Math.hypot(s.x - at.x, s.z - at.z) < 25);
});
test('покрив и кула: не каца върху тях и не увисва във въздуха, а се плъзва и каца долу', () => {
  const roof = (x, z) => (Math.abs(z - 40) < 9 && Math.abs(x) < 12 ? 8 : 0), env = { ground: roof, kaca: (x, z) => !roof(x, z) }, s = vis(9.6, 14, { z: 20 }); let hang = 0; fly(s, () => ({}), 25, env, 60, (q) => { if (q.mode === 'land' && q.y - roof(q.x, q.z) > 3.2) hang++; }); assert.equal(s.mode, 'ground'); assert.equal(s.y, 0); assert.ok(hang < 3, 'виси ' + hang);
});
test('над вода не каца, а се плъзга ниско; принудителното кацане стига земята навреме', () => {
  const sea = { ground: () => -9, water: () => 0 }, s = vis(3, 14); fly(s, () => ({}), 20, sea); assert.equal(s.mode, 'air'); assert.ok(s.y > 0.5 && s.y < 3, 'на ' + s.y); assert.equal(namestiKaca(sea, 0, 0), null);
  const k = vis(70); let at = 0; fly(k, (t) => ({ f: 1, up: 1, pitch: 1, land: Math.max(0.1, 6 - t) }), 9, FLAT, 60, (q, t) => { if (q.mode === 'ground' && !at) at = t; }); assert.ok(at > 2 && at < 7.5, 'кацна след ' + at);
});

test('дървета, стени и кули: не се минава през тях, не се спира и не се върти', async () => {
  const { prechki, doKraya } = await import('../shared/prechki.js'), W = await import('../shared/world.js'), n = { x: 0, z: 0 };
  const env = { ground: W.heightAt, water: W.waterAt, edge: W.boundaryDist, prechki: (x, z, r, y) => prechki(x, z, r, y) }, pick = (l, m) => Array.from({ length: m }, (_, i) => l[Math.floor(i * l.length / m)]);
  const trees = pick(W.RESOURCE_NODES.filter((q) => q.type.startsWith('tree_') && W.boundaryDist(q.x, q.z) > 200), 60), walls = pick(W.townColliders().filter((c) => c.h > 4 && W.boundaryDist(c.x, c.z) > 150), 60);
  for (const [name, list, h] of [['дървета', trees, 5], ['селища', walls, 6]]) {
    let deep = 0, stop = 0, all = 0; list.forEach((q, k) => {
      const a = k * 2.4, x = q.x + Math.sin(a) * 45, z = q.z + Math.cos(a) * 45, s = novo(x, Math.max(W.heightAt(x, z), W.waterAt(x, z)) + h, z, a + Math.PI, 'air'); s.sp = 18; s.t = 9; const yaw = s.yaw; let turn = 0, ly = yaw;
      for (let i = 0; i < 160; i++) { letiStep(s, { yaw, pitch: 0, f: 1 }, env, 0.05); all++; const d = Math.abs(s.yaw - ly); turn += d > 3 ? 0 : d; ly = s.yaw; if (Math.hypot(s.vx, s.vy, s.vz) < 3) stop++; if (prechki(s.x, s.z, 6, s.y).some((o) => s.y > o.y0 + 0.4 && s.y < o.y1 - 0.8 && doKraya(o, s.x, s.y, s.z, n) < -(o.tree ? 1.2 : 0.1))) deep++; }
      assert.ok(turn < 8, name + ' върти се ' + k);
    }); assert.ok(deep / all < 0.004, `${name}: вътре ${deep}/${all}`); assert.ok(stop / all < 0.004, `${name}: спрял ${stop}/${all}`);
  }
});
