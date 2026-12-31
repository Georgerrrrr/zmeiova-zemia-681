// Езда на змея през сървъра: кой може, полет и кацане, измама, удар във въздуха, излизане по време на полет, поръки, двама се виждат.
import test from 'node:test';
import assert from 'node:assert/strict';
import { make } from './nachalo-kit.mjs';
import { LETI, letiStep, novo } from '../shared/letene.js';
import { boundaryDist, heightAt, isWalkable, waterAt } from '../shared/world.js';
import { POIS } from '../shared/geo.js';
import { vyatar } from '../shared/vyatar.js';
import { cleanZmeyche } from '../server/game/zmeyche.js';
import { QUESTS } from '../shared/data/index.js';

const O = POIS.ongal, HOME = { x: O.x + 4, z: O.z + 40 };
const at = (w, p, x, z) => { w.world.place(p, x, heightAt(x, z), z); p.sync = null; };
function rider(w, user = 'yazdach', cls = 'warrior', days = 21) {
  const c = w.join(user, cls), { p } = c; p.quests = { active: [], done: Object.values(QUESTS).filter((q) => q.spine).map((q) => q.id) }; p.zmeyche = cleanZmeyche({ tint: 2, born: w.clock.t - 30 * 864e5, days, name: 'Искра' }, w.clock.t); p.zmeyche.stage = days >= 21 ? 6 : 5; at(w, p, HOME.x, HOME.z); w.run(600); return c;
}
/** Клиентът: същата стъпка, съобщение на 100 ms. */
function pilot(w, c) {
  const { p } = c, s = novo(p.x, p.y, p.z, p.yaw), env = { ground: heightAt, water: waterAt, edge: boundaryDist, wind: (x, y, z) => vyatar(x, y, z, w.clock.t) }; let n = 0; const out = { s, back: 0, fly(ms, plan) { w.run(ms, () => {
    letiStep(s, { yaw: s.yaw, pitch: 0, ...(p.yz ? plan(s) : {}), ...(p.kaca ? { land: Math.max(0.1, (p.kaca - w.clock.t) / 1000) } : {}) }, env, 0.05); if (++n % 2) return; const k = c.log.length; if (p.yz) c.send({ t: 'move', x: s.x, y: s.y, z: s.z, yaw: s.yaw, anim: 'ride', yz: s.mode === 'ground' ? 1 : 2, nk: [s.pitch, s.roll, s.kr] });
    const m = c.log.slice(k).find((q) => q.t === 'correct'); if (m) { out.back++; Object.assign(s, { x: m.x, y: m.y, z: m.z }); } }); } }; return out;
}
const up = (w, c) => { c.send({ t: 'yazdi', op: 'kachi' }); assert.equal(c.p.yz, 1, c.last('error')?.msg); const q = pilot(w, c); q.fly(3000, () => ({ up: 1 })); assert.equal(c.p.yz, 2); return q; };

test('само собственият горд змей: малкият, боят, водата, размяната и подземието не пускат', () => {
  const w = make(), c = rider(w, 'igrach1', 'warrior', 14), no = (re) => { c.send({ t: 'yazdi', op: 'kachi' }); assert.equal(c.p.yz, 0); assert.match(c.last('error').msg, re); w.run(500); };
  no(/още расте/); const z = c.p.zmeyche; c.p.zmeyche = null; no(/нямаш/); c.p.zmeyche = z; z.stage = 6; c.p.combatUntil = w.world.now + 3000; no(/бой/); w.run(1000); c.p.combatUntil = 0; no(/бой/); w.run(8000); c.p.anim = 'swim'; no(/водата/); c.p.anim = 'idle'; c.p.dungeon = { id: 'x' }; no(/място/); c.p.dungeon = null; c.p.yaytse = 'nosi'; no(/яйцето/); c.p.yaytse = null;
  for (const op of [null, 5, {}, '__proto__', 'slez']) c.send({ t: 'yazdi', op }); assert.equal(c.p.yz, 0); c.send({ t: 'yazdi', op: 'kachi' }); assert.equal(c.p.yz, 1); assert.deepEqual(c.scenes().filter((s) => s === 'yazda_parva'), ['yazda_parva']); c.send({ t: 'yazdi', op: 'slez' }); assert.equal(c.p.yz, 0); c.send({ t: 'yazdi', op: 'kachi' }); assert.equal(c.scenes().filter((s) => s === 'yazda_parva').length, 1, 'сцената е веднъж'); w.run(400); assert.equal(c.log.findLast((m) => 'yz' in m && m.t === 'self').yz, 1);
});
test('две минути честен полет: махове, пикиране, река, стълб; сървърът никъде не дърпа', () => {
  const w = make(), c = rider(w), q = up(w, c); let k = 0; q.fly(120e3, () => { k++; const t = k * 0.05; return { f: t % 20 < 15 ? 1 : 0, yaw: Math.atan2(O.x + Math.sin(t / 9) * 180 - q.s.x, O.z + Math.cos(t / 9) * 180 - q.s.z), pitch: Math.sin(t / 3) * 0.8, dive: t % 17 > 13 ? 1 : 0, up: t % 11 > 8 ? 1 : 0 }; });
  assert.equal(q.back, 0, 'връщания'); assert.ok(Math.hypot(c.p.x - q.s.x, c.p.z - q.s.z) < 5); assert.equal(c.p.discovered.size, c.p.discovered.size);
  for (let i = 0; i < 300 && c.p.yz === 2; i++) q.fly(200, () => ({ down: 1 })); assert.equal(c.p.yz, 1, 'кацна'); c.send({ t: 'yazdi', op: 'slez' }); assert.equal(c.p.yz, 0); assert.ok(Math.abs(c.p.y - heightAt(c.p.x, c.p.z)) < 0.5); assert.equal(c.p.hp, c.p.maxHp, 'без щета от падане');
});
test('измама: пренасяне, бързина, изкачване, край на света, боклук; тежко съобщение не чупи нищо', () => {
  const w = make(), c = rider(w); up(w, c); const { p } = c, x0 = p.x, mv = (o) => c.send({ t: 'move', x: p.x, y: p.y, z: p.z, yaw: 0, yz: 2, nk: [0, 0, 0], ...o });
  w.run(1000); mv({ x: p.x + 400 }); assert.equal(p.x, x0); assert.ok(c.last('correct')); p.sync = null;
  let far = 0; for (let i = 0; i < 200; i++) { w.run(100); const x = p.x; mv({ x: p.x + 8 }); far += Math.max(0, p.x - x); p.sync = null; } assert.ok(far / 20 < (LETI.leti + LETI.vyatar + 6) * 1.08 + 9, 'средно ' + far / 20); at(w, p, HOME.x, HOME.z); p.yz = 2;
  const y0 = p.y; for (let i = 0; i < 300; i++) { w.run(50); mv({ y: p.y + 3 }); p.sync = null; } assert.ok(p.y <= heightAt(p.x, p.z) + LETI.tavan + 26 && p.y - y0 > 0);
  for (const nk of [null, 5, [NaN, 1e9, 'x'], [{}, [], 7], 'abc', { length: 3 }]) { w.run(100); mv({ nk }); assert.ok(p.nk.length === 3 && p.nk.every(Number.isFinite) && Math.abs(p.nk[1]) <= 1); } for (const y of [NaN, Infinity, '5', null]) mv({ y }); assert.ok(Number.isFinite(p.y)); mv({ x: -5790 }); mv({ x: 9000 }); assert.ok(p.x < 8000 && p.x > -5700);
  w.run(200); mv({ y: heightAt(p.x, p.z) - 50 }); assert.ok(p.y >= heightAt(p.x, p.z) - 0.31, 'не под земята'); p.yz = 0; const x = p.x; w.run(100); mv({ x: x + 30 }); assert.ok(Math.abs(p.x - x) < 1, 'без змей важат обикновените правила');
});
test('от въздуха: без удари, говорене, плячка и поръки; на земята първият удар те сваля', () => {
  const w = make(), c = rider(w), q = up(w, c), { p } = c; for (const m of [{ t: 'attack', on: true }, { t: 'cast', ability: 'hit', tgt: null }, { t: 'interact', id: 'x' }, { t: 'gather', node: 'x' }, { t: 'lootOpen', id: 'x' }, { t: 'mount', on: true }, { t: 'dodge', dx: 1, dz: 0 }]) { w.run(450); c.log.length = 0; c.send(m); assert.equal(c.last('error')?.msg, 'Първо кацни.', m.t); } assert.ok(!p.attacking && p.yz === 2);
  const mob = [...w.world.entities.values()].find((e) => e.kind === 'mob'); assert.ok(!w.world.combat.canAttack(p, mob)); mob.x = p.x; mob.z = p.z; mob.y = p.y - 60; assert.ok(!w.world.combat.canAttack(mob, p), 'не стига');
  const V = Object.values(QUESTS).find((k) => k.objectives.length === 1 && k.objectives[0].kind === 'visit' && POIS[k.objectives[0].poi]), P = POIS[V.objectives[0].poi]; p.quests.active = [{ id: V.id, progress: [0], ready: false }]; p.discovered.delete(P.id); p.poi = null; w.world.place(p, P.x, heightAt(P.x, P.z) + 40, P.z); p.sync = null; p.yz = 2; w.run(1500); assert.equal(p.quests.active[0].progress[0], 0); assert.ok(!p.discovered.has(P.id));
  c.send({ t: 'yazdi', op: 'slez' }); assert.equal(p.yz, 2, 'високо: първо каца'); assert.ok(p.kaca > w.world.now); Object.assign(q.s, { x: p.x, y: p.y, z: p.z }); w.run(30e3); assert.equal(p.yz, 0, 'срокът го сваля и без помощ от клиента'); w.run(1500); assert.equal(p.quests.active[0]?.progress[0] ?? 1, 1, 'пеш се отчита');
  at(w, p, HOME.x, HOME.z); w.run(9000); p.combatUntil = 0; c.send({ t: 'yazdi', op: 'kachi' }); assert.equal(p.yz, 1); c.send({ t: 'attack', on: true }); assert.equal(p.yz, 0);
});
test('удар във въздуха: каца за до 6 секунди и слиза; осем секунди не се качва', () => {
  const w = make(), c = rider(w), q = up(w, c), { p } = c; const h0 = p.y - heightAt(p.x, p.z), foe = [...w.world.entities.values()].find((e) => e.kind === 'mob' && !e.escort && e.owner == null); assert.ok(h0 > 10); Object.assign(foe, { x: p.x, y: p.y, z: p.z }); w.world.combat.dealDamage(foe, p, 5, {}); let t = 0; while (p.yz && t < 9000) { q.fly(100, () => ({ f: 1, up: 1, pitch: 1 })); t += 100; } assert.ok(t <= 7000, 'за ' + t); assert.ok(p.y - heightAt(p.x, p.z) < 1); assert.equal(p.dead, false); c.send({ t: 'yazdi', op: 'kachi' }); assert.equal(p.yz, 0); w.run(500); assert.equal(c.log.findLast((m) => m.t === 'self' && 'kaca' in m).kaca, 0);
  const d = rider(w, 'igrach2', 'mage'), r = up(w, d); r.fly(1500, () => ({ f: 1 })); w.world.combat.dealDamage(foe, d.p, 1e7, { noMods: true, dot: true }); assert.ok(d.p.dead); assert.equal(d.p.yz, 0); w.run(200); assert.ok(Math.abs(d.p.y - Math.max(heightAt(d.p.x, d.p.z), waterAt(d.p.x, d.p.z) - 1.25)) < 1, 'не виси мъртъв'); w.run(12000); d.send({ t: 'respawn' }); assert.ok(!d.p.dead);
});
test('излизане по време на полет: героят остава на земята, и след рестарт', () => {
  const w = make(), c = rider(w), q = up(w, c); q.fly(3000, () => ({ f: 1 })); assert.ok(c.p.y > heightAt(c.p.x, c.p.z) + 10); w.game.save(); const mid = JSON.parse(w.store.json).chars[0]; assert.ok(mid.y <= Math.max(heightAt(mid.x, mid.z), waterAt(mid.x, mid.z)) + 0.1, 'срив по време на полет'); assert.equal(mid.yz, undefined); assert.equal(mid.zmeyche.ezda, true);
  c.conn.close(); w.game.save(); const ch = JSON.parse(w.store.json).chars[0]; assert.ok(isWalkable(ch.x, ch.z) || waterAt(ch.x, ch.z) > heightAt(ch.x, ch.z)); const n = make(w.store.json, w.clock), b = n.join('yazdach', 'warrior', { old: true }); assert.ok(Math.abs(b.p.y - Math.max(heightAt(b.p.x, b.p.z), waterAt(b.p.x, b.p.z) - 1.25)) < 1); assert.equal(b.p.yz, 0); assert.equal(b.last('welcome').you.yz, 0);
});
test('двама се виждат: скрито змейче се показва, докато носи; наклонът върви със снимките', () => {
  const w = make(), a = rider(w, 'igrach1'), b = rider(w, 'igrach2', 'mage'); a.p.zmeyche.hide = true; w.run(500); const seen = (k) => b.log.filter((m) => m.t === 'snap').flatMap((m) => [...(m.add || []), ...(m.upd || [])]).filter((e) => e.id === a.p.id && k in e).at(-1)?.[k]; assert.equal(seen('yz'), 0); assert.equal(seen('zm'), null);
  const q = up(w, a); q.fly(1500, () => ({ f: 1, r: 1 })); w.run(300); assert.equal(seen('yz'), 2); assert.equal(seen('zm').s, 6); assert.ok(seen('nk')[1] < -0.3, 'наклон надясно'); assert.equal(seen('mounted'), false); assert.equal(seen('anim'), 'ride'); q.fly(40e3, () => ({ down: 1 })); a.send({ t: 'yazdi', op: 'slez' }); w.run(300); assert.equal(a.p.yz, 0);
});
test('след кацане от полет: 3 секунди враговете не нападат първи; удариш ли, спокойствието свършва', () => {
  const run = (hit) => {
    const w = make(), c = rider(w), q = up(w, c), { p } = c; for (let i = 0; i < 300 && p.yz === 2; i++) q.fly(200, () => ({ down: 1 })); c.send({ t: 'yazdi', op: 'slez' }); assert.equal(p.yz, 0); assert.ok(p.mir > w.world.now + 2500);
    const foe = [...w.world.entities.values()].find((e) => e.kind === 'mob' && e.def.behavior === 'hostile' && e.def.aggro > 0 && !e.escort && e.owner == null && !e.lair && !e.dead); at(w, p, foe.x + 2, foe.z); p.mir = w.world.now + 3000; const t0 = w.world.now, hp = p.hp;
    if (hit) { w.world.combat.dealDamage(p, foe, 1, { noMods: true }); assert.equal(p.mir, 0); return; }
    w.run(2700); assert.ok(p.hp >= hp); assert.ok(!(p.combatUntil > w.world.now), 'още е спокойно'); for (let i = 0; i < 40 && !(p.combatUntil > w.world.now); i++) { p.x = foe.x + 1.5; p.z = foe.z; p.y = foe.y; w.run(200); } assert.ok(p.combatUntil > w.world.now, 'после пак е враг'); assert.ok(w.world.now - t0 >= 3000);
  }; run(false); run(true);
});
