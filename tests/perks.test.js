// Дарби на родовете, износване, падане и брой герои.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../server/game/game.js';
import { NPCS, RACES, ITEMS } from '../shared/data/index.js';
import { perk, buyCost } from '../shared/data/races.js';
import { deriveStats, fallHurt, repairCost } from '../shared/formulas.js';
import { MAX_CHARS, MOUNT_CAST_MS, slotFor, slotsOf } from '../shared/constants.js';
import { heightAt, waterAt } from '../shared/world.js';
import { cleanHero, packOf } from '../server/game/heroes.js';

const memory = () => ({ load: () => null, save() {}, hash: (p) => 'h:' + p, verify: (p, s) => s === 'h:' + p });
function world(race, classId = 'warrior') {
  const clock = { t: 1_700_000_000_000 }, game = createGame({ storage: memory(), now: () => clock.t }), log = [];
  const conn = game.connect((o) => log.push(JSON.parse(JSON.stringify(o))), { ip: 'a', close() {} }), send = (m) => conn.receive(m);
  const make = (name) => send({ t: 'createChar', name, race, classId, look: {} });
  send({ t: 'auth', mode: 'register', user: 'igrach', pass: 'tri-dumi-tuk1' }); make('Кубрат');
  const last = (t) => log.findLast((m) => m.t === t);
  send({ t: 'enter', charId: last('chars').chars[0].id }); const p = [...game.world.players.values()][0];
  const run = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; game.tick(); } };
  const npc = (f) => { const e = [...game.world.entities.values()].find((x) => x.npc && f(NPCS[x.npc])); game.world.place(p, e.x + 1, heightAt(e.x + 1, e.z), e.z); p.sync = null; return e; };
  return { game, clock, send, make, last, log, p, run, npc, world: game.world };
}
/** Пада от h метра; връща изгубения дял от живота. */
function drop(race, h) {
  const w = world(race), { p } = w; w.npc((n) => n.vendor); p.hp = p.maxHp; const g = Math.max(heightAt(p.x, p.z), waterAt(p.x, p.z) - 1.6), hp = p.hp;
  for (let t = 0, y = g + h; ; t += 0.05) { y = g + h - 10 * t * t; w.clock.t += 50; w.send({ t: 'move', x: p.x, y: Math.max(g, y), z: p.z, yaw: 0, anim: 'jump' }); if (y <= g) break; }
  return (hp - p.hp) / hp;
}

test('падане: скок не боли, високото боли, самодивата пада по-леко', () => {
  assert.equal(fallHurt(8), 0); assert.equal(fallHurt(100), 0.9);
  assert.equal(drop('slav', 3), 0); const a = drop('slav', 16), b = drop('samodiva', 16); assert.ok(a > 0.3 && a < 0.45, String(a)); assert.ok(Math.abs(b - a / 2) < 0.03, `${a} ${b}`);
});
test('износване: пада от удари, пази се в записа и се поправя', () => {
  const w = world('slav'), { p } = w; assert.equal(p.gear, 100); w.world.wear(p, 40); assert.equal(p.gear, 60);
  const r = world('romei'); r.world.wear(r.p, 40); assert.equal(r.p.gear, 72);
  const whole = p.stats.power; w.world.wear(p, 100); assert.equal(p.gear, 0); assert.ok(p.stats.power <= whole && p.stats.weapon.damage[1] < ITEMS[p.equipment.weapon.item].weapon.damage[1]);
  assert.equal(w.game.world.players.size, 1); const saved = cleanHero(packOf({ uid: p.uid, rev: 1, name: p.name, race: p.race, classId: p.classId, level: 1, gear: 0 }), w.clock.t); assert.equal(saved.gear, 0);
  assert.equal(cleanHero(packOf({ uid: p.uid, rev: 1, name: p.name, race: p.race, classId: p.classId, level: 1 }), w.clock.t).gear, 100);
  const e = w.npc((n) => n.vendor); p.gold = 0; w.send({ t: 'vendor', npc: e.id, op: 'repair' }); assert.equal(p.gear, 0);
  p.gold = 100; w.send({ t: 'vendor', npc: e.id, op: 'repair' }); assert.equal(p.gear, 100); assert.equal(p.gold, 100 - repairCost(0, 1)); assert.equal(p.stats.power, whole);
  w.send({ t: 'vendor', npc: e.id, op: 'repair' }); assert.equal(p.gold, 100 - repairCost(0, 1));
});
test('родовете: цена, дъх, огън, кон; никой не е по-силен', () => {
  const w = world('romei'), e = w.npc((n) => n.vendor), v = NPCS[e.npc].vendor.find((x) => x.price >= 1 && x.price < 200); w.p.gold = 5000;
  w.send({ t: 'vendor', npc: e.id, op: 'buy', item: v.item, qty: 5 }); assert.equal(w.p.gold, 5000 - buyCost('romei', v.price, 5)); assert.ok(buyCost('romei', 100) === 95 && buyCost('slav', 100) === 100);
  assert.equal(world('zmey').p.breathLeft, 2 * w.p.breathLeft);
  const burn = (race) => { const z = world(race); return z.world.combat.dealDamage(null, z.p, 40, { school: 'fire', dot: true, noMods: true }).amount; }; assert.equal(burn('slav'), 40); assert.equal(burn('zmey'), 38);
  const horse = (race) => { const z = world(race); z.p.level = 20; z.p.inventory[5] = { item: 'saddle_horse', qty: 1 }; z.send({ t: 'mount', on: true }); assert.ok(z.p.mountAt, z.last('error')?.msg); z.run(MOUNT_CAST_MS * 0.6); return z.p.mounted; }; assert.equal(horse('bulgar'), true); assert.equal(horse('slav'), false);
  const s = Object.keys(RACES).map((race) => JSON.stringify(deriveStats({ classId: 'warrior', race, level: 10 }))); assert.equal(new Set(s).size, 1); assert.equal(perk('няма', 'price'), 1);
});
test('до десет героя', () => {
  const w = world('slav'); w.send({ t: 'leave' }); const g = world('slav'); assert.equal(MAX_CHARS, 10);
  const h = createGame({ storage: memory(), now: () => 1_700_000_000_000 }), log = [], c = h.connect((o) => log.push(o), { ip: 'b', close() {} }); c.receive({ t: 'auth', mode: 'register', user: 'drug', pass: 'tri-dumi-tuk1' });
  for (const x of 'абвгдежзиклм') c.receive({ t: 'createChar', name: 'Герой' + x, race: 'slav', classId: 'mage', look: {} });
  assert.equal(log.findLast((m) => m.t === 'chars').chars.length, 10); assert.ok(g);
});
test('пръстени и талисмани: две места, без повторения', () => {
  const I = { a: { id: 'a', slot: 'ring', level: 3 }, b: { id: 'b', slot: 'ring', level: 9 }, c: { id: 'c', slot: 'ring', level: 5 }, h: { id: 'h', slot: 'head' } };
  assert.deepEqual(slotsOf('ring1'), []); assert.deepEqual(slotsOf('constructor'), []); assert.equal(slotFor({}, I.h, I), 'head'); assert.equal(slotFor({}, I.a, I), 'ring1');
  assert.equal(slotFor({ ring1: { item: 'a' } }, I.b, I), 'ring2'); assert.equal(slotFor({ ring1: { item: 'b' }, ring2: { item: 'a' } }, I.c, I), 'ring2'); assert.equal(slotFor({ ring1: { item: 'b' }, ring2: { item: 'a' } }, I.c, I, 'ring1'), 'ring1');
  assert.equal(slotFor({ ring1: { item: 'b' } }, I.b, I, 'ring2'), 'ring1');
});
