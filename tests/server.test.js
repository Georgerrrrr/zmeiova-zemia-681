// Сървърни тестове: истинската игра в паметта с управляем часовник + един истински сървър през ws.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import WebSocket from 'ws';
import { createGame } from '../server/game/game.js';
import { createStorage } from '../server/storage.js';
import { startServer, resolveStatic } from '../server/index.js';
import { addItem, countItem, exchange, moveSlot } from '../server/game/inventory.js';
import { ITEMS, RECIPES, PIECES, NPCS, QUESTS, MOBS, PROFESSIONS, TALENTS, CLASSES, ABILITIES } from '../shared/data/index.js';
import { POIS, RESOURCE_NODES, NODE_TYPES, heightAt, isWalkable, inSafeZone, inBounds, slopeAt } from '../shared/world.js';
import { INV_SIZE, VIEW_RADIUS } from '../shared/constants.js';
import { profXpFor } from '../shared/formulas.js';

const memory = (json = null) => ({ json, load() { return this.json && JSON.parse(this.json); }, save(d) { this.json = JSON.stringify(d); }, hash: (p) => 'h:' + p, verify: (p, s) => s === 'h:' + p });

function setup(storage = memory()) {
  const clock = { t: 1_700_000_000_000 };
  const game = createGame({ storage, now: () => clock.t });
  const clients = [];
  const run = (ms = 200) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; for (const p of game.world.players.values()) if (!p.dead && !p.mortal) p.hp = p.maxHp; game.tick(); } };
  const client = (ip = 'ip' + clients.length) => {
    const c = { log: [], closed: false };
    const conn = game.connect((o) => c.log.push(JSON.parse(JSON.stringify(o))), { ip, close: () => { c.closed = true; } });
    c.send = (m) => { conn.receive(m); return c; };
    c.close = () => conn.close();
    c.of = (t) => c.log.filter((m) => m.t === t);
    c.last = (t) => c.log.findLast((m) => m.t === t);
    c.err = () => c.last('error')?.msg;
    c.clear = () => { c.log.length = 0; };
    c.events = (k) => c.of('ev').flatMap((m) => m.list).filter((e) => e.k === k);
    c.enter = (user, name, classId = 'warrior', race = 'bulgar') => {
      c.send({ t: 'auth', mode: 'register', user, pass: 'tayna1' });
      c.send({ t: 'createChar', name, race, classId, look: { hair: 2, hairColor: '#112233', skin: '#aabbcc', beard: 1, sex: 'm' } });
      const id = c.last('chars').chars.find((x) => x.name === name).id;
      c.send({ t: 'enter', charId: id });
      c.p = [...game.world.players.values()].find((p) => p.name === name);
      assert.ok(c.p, c.err()); return c;
    };
    c.at = (x, z) => { game.world.place(c.p, x, heightAt(x, z), z); c.p.sync = null; return c; };
    c.give = (item, qty) => { assert.equal(addItem(c.p.inventory, item, qty), 0); return c; };
    c.empty = () => { c.p.inventory.fill(null); return c; };
    c.count = (item) => countItem(c.p.inventory, item);
    c.npc = (id) => { const e = [...game.world.entities.values()].find((x) => x.npc === id); c.at(e.x + 1, e.z); return e; };
    clients.push(c); return c;
  };
  return { game, clock, run, client, storage, world: game.world };
}
const hammer = Object.values(ITEMS).find((i) => i.tool?.kind === 'hammer').id;
const pieceBy = (fn) => Object.values(PIECES).filter((p) => p.fn === fn).sort((a, b) => a.level - b.level)[0];
/** Равно място далеч от селища. */
const wild = (() => {
  const c = POIS.pliska;
  for (let r = c.radius + 40; r < 900; r += 20) for (let a = 0; a < 6.28; a += 0.3) {
    const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r;
    if ([[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]].every(([i, j]) => isWalkable(x + i, z + j) && inBounds(x + i, z + j) && !inSafeZone(x + i, z + j) && slopeAt(x + i, z + j) < 0.25)
      && Object.values(POIS).every((p) => Math.hypot(p.x - x, p.z - z) > p.radius + 40)) return { x, z };
  }
  throw new Error('няма равно място');
})();
function build(c, piece, dx = 3, dz = 0) {
  const d = PIECES[piece], x = c.p.x + dx, z = c.p.z + dz;
  c.p.level = Math.max(c.p.level, d.level || 1); c.p.nextBuild = 0;
  if (!c.count(hammer)) c.give(hammer, 1);
  for (const k of d.cost) c.give(k.item, k.qty);
  c.send({ t: 'build', piece, x, y: heightAt(x, z), z, rot: 0 });
}
const noItem = (c) => c.p.inventory.concat(Object.values(c.p.equipment)).filter(Boolean);

test('раница: нищо не се губи и не се множи', () => {
  const id = Object.values(ITEMS).find((i) => i.stack >= 20).id, max = ITEMS[id].stack, one = Object.values(ITEMS).find((i) => i.stack === 1).id;
  const inv = new Array(4).fill(null);
  assert.equal(addItem(inv, id, max * 4 + 3), 3);
  assert.equal(exchange(inv, [{ item: id, qty: 5 }], [{ item: one, qty: 1 }]), 'space');
  assert.equal(countItem(inv, id), max * 4);
  assert.equal(exchange(inv, [{ item: id, qty: max }], [{ item: one, qty: 1 }]), null);
  assert.equal(exchange(inv, [{ item: id, qty: max * 2 }, { item: id, qty: max * 2 }], []), 'cost', 'повторен материал се брои общо');
  const a = [{ item: id, qty: 10 }, null, { item: id, qty: max - 2 }, { item: one, qty: 1 }], total = countItem(a, id);
  for (const [f, t, q] of [[0, 1, 4], [0, 2, 6], [0, 0, 1], [1, 3, 2], [0, 3, undefined], [1, 0, -5], [1, 0, 1.5], [1, 0, NaN], [1, 0, 1e9]]) { moveSlot(a, f, a, t, q); assert.equal(countItem(a, id), total); }
});

test('регистрация, вход, герои', () => {
  const { client, world, run } = setup(), a = client();
  a.send({ t: 'createChar', name: 'Борис' }); assert.match(a.err(), /влез/i);
  a.send({ t: 'auth', mode: 'register', user: 'ab', pass: 'tayna1' }); assert.equal(a.last('authOk'), undefined);
  a.send({ t: 'auth', mode: 'register', user: '__proto__', pass: 'tayna1' }); assert.ok(a.last('authOk'), 'странно, но безобидно име');
  const b = client(); b.send({ t: 'auth', mode: 'register', user: 'Крум', pass: 'tayna1' });
  const tk = b.last('authOk').token; assert.deepEqual(b.last('authOk').chars, []);
  for (const bad of [{ name: 'X' }, { name: 'Иван4' }, { name: 'Иvan' }, { name: 5 }, { name: 'Иван', race: '__proto__' }, { name: 'Иван', race: 'bulgar', classId: 'constructor' }]) { b.send({ t: 'createChar', race: 'bulgar', classId: 'mage', ...bad }); assert.equal(b.last('chars'), undefined); }
  b.send({ t: 'createChar', name: 'иСПЕР', race: 'bulgar', classId: 'mage', look: { hair: 99, hairColor: 'javascript:x', skin: null, sex: 'x' } });
  const ch = b.last('chars').chars[0]; assert.equal(ch.name, 'Испер'); assert.equal(ch.look.hair, 0); assert.match(ch.look.hairColor, /^#[0-9a-f]{6}$/i);
  const c = client(); c.send({ t: 'auth', mode: 'login', user: 'крум', pass: 'друга1' }); assert.match(c.err(), /Грешно/);
  c.send({ t: 'enter', charId: ch.id }); assert.equal(world.players.size, 0);
  b.send({ t: 'enter', charId: ch.id }); assert.equal(world.players.size, 1);
  const w = b.last('welcome'); assert.equal(w.you.inventory.length, INV_SIZE); assert.equal(w.you.bar.length, 10); assert.ok(w.you.bar[0]); assert.ok(w.you.stats.power > 0); assert.ok(inSafeZone(w.you.x, w.you.z));
  assert.ok(!JSON.stringify(b.log).includes('h:tayna1'));
  // вход от друго място изхвърля първия: един герой не може да е в света два пъти
  c.send({ t: 'auth', mode: 'token', token: tk }); assert.ok(b.closed); assert.equal(world.players.size, 0);
  c.send({ t: 'enter', charId: ch.id }); run(); assert.equal(world.players.size, 1);
  const d = client(); d.send({ t: 'auth', mode: 'token', token: tk }); assert.equal(d.last('authOk'), undefined, 'билетът е еднократен');
  c.send({ t: 'deleteChar', charId: ch.id }); c.send({ t: 'leave' }); c.send({ t: 'deleteChar', charId: ch.id }); assert.deepEqual(c.last('chars').chars, []);
  const e = client('same'); for (let i = 0; i < 40; i++) e.send({ t: 'auth', mode: 'login', user: 'крум', pass: 'x' + i + 'yyy' }); assert.equal(e.last('error').code, 'rate');
});

test('движение: честното минава, измамата се връща', () => {
  const { client, run, world, clock } = setup(), a = client().enter('igrach1', 'Кубрат'); a.at(wild.x, wild.z); run(1000); a.clear();
  let x = wild.x;
  for (let i = 0; i < 20; i++) { x += 0.6; a.send({ t: 'move', x, y: heightAt(x, wild.z), z: wild.z, yaw: 9, anim: 'run' }); run(100); }
  assert.equal(a.last('correct'), undefined); assert.ok(Math.abs(a.p.x - x) < 0.01); assert.ok(Math.abs(a.p.yaw) <= Math.PI);
  a.send({ t: 'move', x: x + 60, y: 0, z: wild.z, yaw: 0, anim: 'run' }); assert.ok(a.last('correct')); assert.ok(Math.abs(a.p.x - x) < 0.01);
  a.send({ t: 'move', x, y: heightAt(x, wild.z), z: wild.z, yaw: 0, anim: 'run' }); a.clear(); run(1000);
  for (const bad of [NaN, Infinity, null, '5', {}, 1e300]) a.send({ t: 'move', x: bad, y: 0, z: 0, yaw: 0, anim: 'run' });
  assert.ok(Math.abs(a.p.x - x) < 0.01);
  for (let i = 0; i < 40; i++) { a.send({ t: 'move', x, y: heightAt(x, wild.z) + 20, z: wild.z, yaw: 0, anim: 'jump' }); clock.t += 60; run(50); }
  assert.ok(a.last('correct'), 'летене');
  let far = 0; a.clear(); a.send({ t: 'move', x: a.p.x, y: a.p.y, z: a.p.z, yaw: 0, anim: 'run' }); const x0 = a.p.x;
  for (let i = 0; i < 100; i++) { a.send({ t: 'move', x: a.p.x + 1.2, y: heightAt(a.p.x + 1.2, a.p.z), z: a.p.z, yaw: 0, anim: 'run' }); run(100); far = a.p.x - x0; } // 12 м/с пеша
  assert.ok(far < 85, 'бързане ' + far); assert.ok(world);
});

test('снимки: добавяне, разлики, излизане от обсег', () => {
  const { client, run } = setup(), a = client().enter('igrach1', 'Кубрат'), b = client().enter('igrach2', 'Тервел', 'mage');
  a.at(wild.x, wild.z); b.at(wild.x + 5, wild.z); a.clear(); run(300);
  const add = a.of('snap').flatMap((s) => s.add).find((e) => e.id === b.p.id);
  assert.equal(add.name, 'Тервел'); assert.equal(add.kind, 'player'); assert.ok(add.equip.weapon); assert.equal(add.inventory, undefined); assert.equal(add.gold, undefined);
  assert.ok(!a.of('snap').some((s) => s.add.some((e) => e.id === a.p.id)), 'без самия играч');
  a.clear(); b.send({ t: 'move', x: wild.x + 5.5, y: b.p.y, z: wild.z, yaw: 1, anim: 'walk' }); run(300);
  const u = a.of('snap').flatMap((s) => s.upd).find((e) => e.id === b.p.id); assert.equal(u.anim, 'walk'); assert.equal(u.maxHp, undefined, 'само промененото');
  a.clear(); b.at(wild.x + VIEW_RADIUS + 60, wild.z); run(300); assert.ok(a.of('snap').some((s) => s.del.includes(b.p.id)));
});

test('събиране и крафт', () => {
  const { client, run, world } = setup(), a = client().enter('igrach1', 'Кубрат'); a.empty();
  const hand = RESOURCE_NODES.find((n) => !NODE_TYPES[n.type].tool && n.type !== 'fish_spot' && (NODE_TYPES[n.type].profLevel || 0) <= 1 && NODE_TYPES[n.type].drops.some((d) => d.chance >= 1)), tree = RESOURCE_NODES.find((n) => NODE_TYPES[n.type].tool === 'axe' && NODE_TYPES[n.type].tier <= 1);
  a.send({ t: 'gather', node: hand.id }); assert.match(a.err(), /далеч/);
  a.at(hand.x, hand.z); for (let i = 0; i < 5; i++) a.send({ t: 'gather', node: hand.id });
  run(100); assert.equal(a.events('nodeDown').length, 1, 'един път, не пет'); assert.ok(a.p.inventory.some(Boolean));
  a.at(tree.x + 1, tree.z); run(1000); a.send({ t: 'gather', node: tree.id }); assert.match(a.err(), /брадва/);
  const axe = Object.values(ITEMS).filter((i) => i.tool?.kind === 'axe').sort((p, q) => q.tool.tier - p.tool.tier)[0]; a.give(axe.id, 1);
  for (let i = 0; i < 80 && !a.events('nodeDown').some((e) => e.node === tree.id); i++) { a.send({ t: 'gather', node: tree.id }); run(700); }
  assert.ok(a.events('nodeDown').some((e) => e.node === tree.id)); assert.ok(a.events('nodeHit').length >= 1);
  a.clear(); run((NODE_TYPES[tree.type].respawn + 62) * 1000); assert.ok(a.events('nodeUp').some((e) => e.node === tree.id));
  for (const n of [-1, 1.5, '3', 1e9, null]) a.send({ t: 'gather', node: n });

  const r = Object.values(RECIPES).find((x) => !x.prof && !x.station); a.empty(); a.p.level = Math.max(1, r.level || 1);
  a.send({ t: 'craft', recipe: r.id, qty: 1 }); assert.match(a.err(), /материали/);
  for (const c of r.cost) a.give(c.item, c.qty * 2);
  for (const q of [0, -1, 1.5, 1e9, '2', NaN]) a.send({ t: 'craft', recipe: r.id, qty: q });
  assert.equal(a.count(r.out.item), 0);
  a.send({ t: 'craft', recipe: r.id, qty: 2 }); assert.equal(a.count(r.out.item), r.out.qty * 2); for (const c of r.cost) assert.equal(a.count(c.item), 0);
  a.send({ t: 'craft', recipe: '__proto__', qty: 1 }); assert.match(a.err(), /рецепта/);

  const s = Object.values(RECIPES).filter((x) => x.prof && PROFESSIONS[x.prof].kind === 'craft' && x.station).sort((p, q) => p.profLevel - q.profLevel)[0];
  a.at(wild.x, wild.z).empty(); a.p.level = 20; a.send({ t: 'craft', recipe: s.id, qty: 1 }); assert.match(a.err(), /учиш/);
  a.p.profs[s.prof] = { level: Math.max(1, s.profLevel), xp: 0 }; run(500); a.send({ t: 'craft', recipe: s.id, qty: 1 }); assert.match(a.err(), /наблизо/);
  build(a, pieceBy(s.station).id); assert.equal(world.structures.size, 1, a.err());
  for (const c of s.cost) a.give(c.item, c.qty);
  a.send({ t: 'craft', recipe: s.id, qty: 1 }); assert.equal(a.count(s.out.item), s.out.qty, a.err());
});

test('строеж, сандък, врата, легло, събаряне', () => {
  const { client, run, world } = setup(), a = client().enter('igrach1', 'Кубрат'), b = client().enter('igrach2', 'Тервел'); a.at(wild.x, wild.z).empty(); b.at(wild.x, wild.z).empty(); run(500); a.clear(); b.clear();
  const chest = pieceBy('chest'), door = pieceBy('door'), bed = pieceBy('bed');
  build(a, chest.id); run(100); assert.equal(world.structures.size, 1, a.err()); for (const c of chest.cost) assert.equal(a.count(c.item), 0);
  const st = b.events('structAdd')[0].s; assert.equal(st.owner, a.p.charId); assert.equal(st.items, undefined, 'съдържанието не се издава');
  build(a, chest.id); assert.match(a.err(), /вече има/); run(500);
  const mat = chest.cost[0].item; a.empty().give(hammer, 1).give(mat, 10); const slot = a.p.inventory.findIndex((s) => s?.item === mat);
  a.send({ t: 'useStruct', id: st.id }); assert.equal(a.last('chestOpen').items.length, 24);
  for (const q of [0, -3, 11, 2.5, '4', NaN]) a.send({ t: 'chest', id: st.id, op: 'put', slot, qty: q === NaN ? 0 : q });
  assert.equal(a.count(mat), 10);
  a.send({ t: 'chest', id: st.id, op: 'put', slot, qty: 7 }); assert.equal(a.count(mat), 3); assert.equal(a.last('chestOpen').items[0].qty, 7);
  a.send({ t: 'demolish', id: st.id }); assert.match(a.err(), /изпразни/);
  b.send({ t: 'chest', id: st.id, op: 'take', slot: 0, qty: 7 }); assert.match(b.err(), /заключен/); b.send({ t: 'demolish', id: st.id }); assert.match(b.err(), /твое/);
  a.send({ t: 'chest', id: st.id, op: 'take', slot: 0, qty: 7 }).send({ t: 'chest', id: st.id, op: 'take', slot: 0, qty: 7 }); assert.equal(a.count(mat), 10);
  a.empty().give(hammer, 1).send({ t: 'demolish', id: st.id }).send({ t: 'demolish', id: st.id }); for (const c of chest.cost) assert.equal(a.count(c.item), c.qty, 'пълно връщане веднъж');
  a.empty(); build(a, door.id); run(100); const d = [...world.structures.values()][0]; a.send({ t: 'useStruct', id: d.id }); run(100); assert.equal(b.events('structOpen')[0].open, true);
  build(a, bed.id, -3); a.send({ t: 'useStruct', id: [...world.structures.values()].find((s) => s.piece === bed.id).id }); assert.ok(a.p.bind, a.err());
  world.damageStructure(d.id, 1e9); assert.equal(world.structures.has(d.id), false);
  const n = world.structures.size; for (const c of door.cost) a.give(c.item, c.qty); a.p.nextBuild = 0;
  for (const m of [{ x: NaN }, { x: a.p.x + 90 }, { y: 1e4 }, { rot: 'x' }, { piece: 'toString' }, { y: a.p.y + 9 }]) a.send({ t: 'build', piece: door.id, x: a.p.x, y: a.p.y, z: a.p.z + 4, rot: 0, ...m });
  a.at(POIS.pliska.x, POIS.pliska.z); a.send({ t: 'build', piece: door.id, x: a.p.x, y: a.p.y, z: a.p.z, rot: 0 }); assert.match(a.err(), /не може да се строи/); assert.equal(world.structures.size, n);
});

test('смърт, гроб и прераждане', () => {
  const { client, run, world } = setup(), a = client().enter('igrach1', 'Кубрат'), b = client().enter('igrach2', 'Тервел'); a.at(wild.x, wild.z).empty().give(hammer, 1); b.at(wild.x, wild.z);
  const mat = Object.values(ITEMS).find((i) => i.type === 'material').id; a.give(mat, 9); run(300);
  world.combat.addAura(a.p, a.p, 'gift_lamya'); assert.ok(a.p.stats.armor >= 60);
  world.combat.kill(a.p, a.p); run(100); assert.equal(a.count(mat), 0); assert.equal(a.count(hammer), 1, 'сечивата остават');
  const g = [...world.entities.values()].find((e) => e.kind === 'grave'); assert.equal(g.owner, a.p.charId);
  a.send({ t: 'interact', id: g.id }); a.send({ t: 'respawn' }); assert.ok(a.p.dead, 'не веднага'); run(2500); a.send({ t: 'respawn' }); assert.ok(!a.p.dead); assert.ok(a.p.auras.some((x) => x.aura === 'gift_lamya'), 'дарът от бос остава'); a.send({ t: 'leave' }); a.send({ t: 'enter', charId: a.p.charId }); a.p = [...world.players.values()].find((p) => p.name === 'Кубрат'); assert.ok(a.p.auras.some((x) => x.aura === 'gift_lamya')); assert.ok(a.last('welcome').you.stats.armor >= 60); assert.ok(inSafeZone(a.p.x, a.p.z)); assert.equal(a.count(mat), 0);
  b.send({ t: 'interact', id: g.id }); assert.equal(b.count(mat), 0); a.at(g.x, g.z).send({ t: 'interact', id: g.id }).send({ t: 'interact', id: g.id }); assert.equal(a.count(mat), 9); assert.ok(!world.entities.has(g.id));
});

test('куест: приемане, напредък, награда веднъж', () => {
  const { client, run, world } = setup(), a = client().enter('igrach1', 'Кубрат');
  const q = Object.values(QUESTS).find((x) => !(x.requires || []).length && x.level <= 1); a.empty();
  a.at(wild.x, wild.z).send({ t: 'quest', op: 'accept', id: q.id }); assert.match(a.err(), /далеч/);
  const npc = a.npc(q.giver); a.clear(); run(300); assert.equal(a.of('snap').flatMap((s) => s.add).find((e) => e.id === npc.id).quest, '!');
  a.send({ t: 'interact', id: npc.id }); assert.ok(a.last('npc').offers.includes(q.id));
  a.send({ t: 'quest', op: 'accept', id: q.id }).send({ t: 'quest', op: 'accept', id: q.id }); assert.equal(a.p.quests.active.length, 1);
  a.send({ t: 'quest', op: 'complete', id: q.id });
  for (const o of q.objectives) {
    if (o.kind === 'collect') a.give(o.item, o.count);
    if (o.kind === 'talk') { const e = a.npc(o.npc); a.send({ t: 'interact', id: e.id }); }
    if (o.kind === 'kill') for (let i = 0; i < o.count; i++) world.onMobKilled({ mob: o.mob, def: MOBS[o.mob], level: 1, x: a.p.x, z: a.p.z }, [a.p]);
    if (o.kind === 'visit') { a.at(POIS[o.poi].x, POIS[o.poi].z); run(1100); }
    if (o.kind === 'craft' || o.kind === 'build') a.p.quests.active[0].progress[q.objectives.indexOf(o)] = o.count;
  }
  a.npc(q.turnIn || q.giver); run(600); const gold = a.p.gold;
  a.send({ t: 'quest', op: 'complete', id: q.id }).send({ t: 'quest', op: 'complete', id: q.id });
  assert.deepEqual(a.p.quests.done, [q.id], a.err()); assert.equal(a.p.gold, gold + (q.rewards.gold || 0)); for (const r of q.rewards.items || []) assert.ok(a.count(r.item) >= r.qty);
  a.npc(q.giver); a.send({ t: 'quest', op: 'accept', id: q.id }); assert.equal(a.p.quests.active.length, 0, 'не се повтаря');
});

test('групи и чат', () => {
  const { client, run, world } = setup(), a = client().enter('igrach1', 'Кубрат'), b = client().enter('igrach2', 'Тервел'), c = client().enter('igrach3', 'Омуртаг'); c.at(wild.x, wild.z);
  a.send({ t: 'party', op: 'invite', name: 'тервел' }); assert.equal(b.last('partyInvite').from, 'Кубрат'); c.send({ t: 'party', op: 'accept' }); assert.match(c.err(), /изтекла/);
  b.send({ t: 'party', op: 'accept' }); assert.equal(a.last('party').members.length, 2); assert.ok(world.sameParty(a.p, b.p)); assert.ok(!world.sameParty(a.p, c.p));
  a.send({ t: 'chat', ch: 'party', text: ' Напред\u202e, братя!\n' }); assert.match(b.last('chat').text, /^Напред , братя!$/); assert.ok(!c.of('chat').some((m) => m.ch === 'party'));
  a.send({ t: 'chat', ch: 'say', text: 'тук' }); assert.ok(!c.of('chat').some((m) => m.ch === 'say')); a.send({ t: 'chat', ch: 'whisper', to: 'Омуртаг', text: 'тайна' }); assert.equal(c.last('chat').ch, 'whisper'); assert.notEqual(b.last('chat').ch, 'whisper');
  for (let i = 0; i < 20; i++) a.send({ t: 'chat', ch: 'world', text: 'спам ' + i }); assert.ok(c.of('chat').filter((m) => m.ch === 'world').length <= 6);
  // общ опит и лично злато от моб
  const def = Object.values(MOBS).find((m) => m.xp > 0 && !m.boss), xa = a.p.xp, xb = b.p.xp; world.onMobKilled({ mob: def.id, def, level: 1, x: a.p.x, z: a.p.z }, [a.p, b.p]); assert.ok(a.p.xp > xa || a.p.level > 1); assert.ok(b.p.xp > xb || b.p.level > 1);
  b.send({ t: 'party', op: 'kick', name: 'Кубрат' }); assert.match(b.err(), /водач/); a.close(); run(1100); assert.equal(world.players.size, 2);
  const m = b.last('party').members; assert.equal(m.find((x) => x.name === 'Кубрат').online, false); assert.equal(m.find((x) => x.name === 'Тервел').leader, true);
  b.send({ t: 'party', op: 'leave' }); assert.equal(b.last('party').members, null);
});

test('търговия, пътуване, занаяти, таланти, кон, храна', () => {
  const { client, run, world } = setup(), a = client().enter('igrach1', 'Кубрат'); a.empty(); a.p.gold = 0;
  const v = Object.values(NPCS).find((n) => n.vendor?.length), e = a.npc(v.id), it = v.vendor[0];
  a.send({ t: 'vendor', npc: e.id, op: 'buy', item: it.item, qty: 1 }); assert.match(a.err(), /злато/);
  a.p.gold = 1000 + it.price * 3; for (const q of [-5, 0, 0.5, NaN, '1', 1e9]) a.send({ t: 'vendor', npc: e.id, op: 'buy', item: it.item, qty: q }); assert.equal(a.count(it.item), 0); assert.equal(a.p.gold, 1000 + it.price * 3);
  a.send({ t: 'vendor', npc: e.id, op: 'buy', item: it.item, qty: 1 }); assert.equal(a.p.gold, 1000 + it.price * 2); assert.equal(a.count(it.item), 1);
  const g = a.p.gold; a.send({ t: 'vendor', npc: e.id, op: 'sell', inv: 0, qty: 5 }); assert.equal(a.p.gold, g); a.send({ t: 'vendor', npc: e.id, op: 'sell', inv: 0, qty: 1 }).send({ t: 'vendor', npc: e.id, op: 'sell', inv: 0, qty: 1 }); assert.ok(a.p.gold - g < it.price, 'препродажбата не печели');
  for (const n of Object.values(NPCS)) for (const x of n.vendor || []) assert.ok(ITEMS[x.item], `${n.id} продава непознато ${x.item}`);

  const tr = Object.values(NPCS).find((n) => n.role === 'travel' && n.city === 'pliska') || Object.values(NPCS).find((n) => n.role === 'travel'), te = a.npc(tr.id), to = tr.city === 'odesos' ? 'serdika' : 'odesos';
  a.p.gold = 5000; a.send({ t: 'travel', npc: te.id, to }); assert.match(a.err(), /извърви/); a.at(POIS[to].x, POIS[to].z); run(1100); assert.equal(a.last('discover').poi, to); assert.ok(a.p.visited.includes(to));
  a.npc(tr.id); a.send({ t: 'interact', id: te.id }); const cost = a.last('npc').travel.find((x) => x.to === to).cost; a.send({ t: 'travel', npc: te.id, to }); assert.equal(a.p.gold, 5000 - cost + 0, a.err()); assert.ok(Math.hypot(a.p.x - POIS[to].x, a.p.z - POIS[to].z) < POIS[to].radius);

  const crafts = Object.values(PROFESSIONS).filter((p) => p.kind === 'craft'), learn = (p) => { const n = Object.values(NPCS).find((x) => x.trains?.includes(p.id)); assert.ok(n, 'няма учител за ' + p.id); a.send({ t: 'learnProf', npc: a.npc(n.id).id, prof: p.id }); };
  crafts.slice(0, 3).forEach(learn); assert.equal(crafts.filter((p) => a.p.profs[p.id]).length, 2); a.send({ t: 'forgetProf', prof: crafts[0].id }); learn(crafts[2]); assert.ok(a.p.profs[crafts[2].id]);

  a.p.level = 20; const ts = Object.values(TALENTS).filter((t) => t.classId === 'warrior'); a.send({ t: 'talent', id: ts.find((t) => t.tier === 3).id }); assert.deepEqual(a.p.talents, {});
  const t0 = ts.find((t) => t.tier === 0); for (let i = 0; i < 20; i++) a.send({ t: 'talent', id: t0.id }); assert.equal(a.p.talents[t0.id], t0.maxRank); a.send({ t: 'resetTalents' }); assert.deepEqual(a.p.talents, {});

  a.at(wild.x, wild.z).empty(); a.send({ t: 'mount', on: true }); assert.match(a.err(), /кон/); a.give('saddle_horse', 1); a.p.combatUntil = 0; a.send({ t: 'mount', on: true }); run(500); assert.ok(!a.p.mounted); run(1500); assert.ok(a.p.mounted); a.p.combatUntil = world.now + 3000; run(100); assert.ok(!a.p.mounted);

  a.empty(); const food = Object.values(ITEMS).find((i) => i.food?.hp > 0); a.give(food.id, 2); const hp = a.p.maxHp; a.send({ t: 'use', inv: 0 }).send({ t: 'use', inv: 0 }); assert.equal(a.count(food.id), 1); assert.ok(a.p.maxHp > hp); run(food.food.duration * 1000 + 1000); assert.equal(a.p.foods.length, 0);
  a.empty(); const w = Object.values(ITEMS).find((i) => i.weapon && i.slot === 'weapon' && !CLASSES.warrior.weapons.includes(i.weapon.kind)); a.give(w.id, 1).send({ t: 'equip', inv: 0 }); assert.equal(a.count(w.id), 1);
  const had = noItem(a).length; a.empty().send({ t: 'unequip', slot: 'weapon' }).send({ t: 'unequip', slot: 'weapon' }).send({ t: 'unequip', slot: '__proto__' }); assert.equal(noItem(a).length, had - 1); a.send({ t: 'equip', inv: 0 }); assert.ok(a.p.equipment.weapon); assert.equal(a.p.inventory[0], null);
});

test('олтар: дарът се взима само ако босът дойде', () => {
  const { client, run, world } = setup(), a = client().enter('igrach1', 'Кубрат'), poi = Object.values(POIS).find((p) => p.boss), o = MOBS[poi.boss].offering; a.empty();
  a.send({ t: 'altar', poi: poi.id }); assert.match(a.err(), /далеч/); a.at(poi.x, poi.z); run(500); a.send({ t: 'altar', poi: poi.id }); assert.match(a.err(), /дар/);
  a.give(o.item, o.qty * 2).send({ t: 'altar', poi: poi.id }).send({ t: 'altar', poi: poi.id }); assert.equal(a.count(o.item), o.qty); run(100); assert.equal(a.events('boss')[0].mob, poi.boss); assert.equal([...world.entities.values()].filter((e) => e.mob === poi.boss).length, 1);
});

test('бой: истински удар по моб дава опит', () => {
  const { client, run, world } = setup(), a = client().enter('igrach1', 'Кубрат'), m = [...world.entities.values()].filter((e) => e.kind === 'mob' && !e.def.boss && !e.def.elite).sort((x, y) => x.level - y.level)[0];
  a.p.level = 15; world.recalc(a.p); a.p.level = 15;
  for (let i = 0; i < 400 && !m.dead; i++) { if (Math.hypot(a.p.x - m.x, a.p.z - m.z) > 2) a.at(m.x + 1, m.z); a.send({ t: 'target', id: m.id }).send({ t: 'attack', on: true }); if (i % 5 === 0) a.send({ t: 'cast', ability: CLASSES.warrior.abilities[0], tgt: m.id }); run(200); }
  assert.ok(m.dead, a.err()); assert.ok(a.events('dmg').length); assert.ok(a.events('death').some((e) => e.id === m.id)); assert.ok(a.of('loot').length);
  a.p.level = 1; a.clear(); const late = Object.values(ABILITIES).find((x) => x.classId === 'warrior' && x.level > 5); a.send({ t: 'cast', ability: late.id }).send({ t: 'cast', ability: 'constructor' }); assert.match(a.err(), /владееш/);
});

test('запис и зареждане', () => {
  const s1 = setup(), a = s1.client().enter('igrach1', 'Кубрат'); a.at(wild.x, wild.z).empty(); const chest = pieceBy('chest'); s1.run(500); build(a, chest.id); a.empty(); const mat = chest.cost[0].item; a.give(mat, 12); a.p.gold = 777; a.p.level = 7;
  const st = [...s1.world.structures.values()][0]; a.send({ t: 'chest', id: st.id, op: 'put', slot: 0, qty: 5 }); s1.game.save();
  const s2 = setup(s1.storage), b = s2.client(); b.send({ t: 'auth', mode: 'login', user: 'IGRACH1', pass: 'tayna1' }); const c = b.last('authOk').chars[0]; assert.equal(c.level, 7);
  b.send({ t: 'enter', charId: c.id }); const w = b.last('welcome'); assert.equal(w.you.gold, 777); assert.equal(w.you.inventory[0].qty, 7); assert.ok(Math.abs(w.you.x - wild.x) < 0.1); assert.equal(w.structs.length, 1); assert.equal(s2.world.structures.get(st.id).items[0].qty, 5);
  const j = JSON.parse(s2.storage.json); j.chars[0].inventory[1] = { item: 'nyama_takova', qty: 5 }; j.chars[0].inventory[2] = { item: mat, qty: -5 }; j.chars[0].x = null; j.chars[0].bar = null; delete j.chars[0].foods; // повреден запис
  const s3 = setup(memory(JSON.stringify(j))), d = s3.client(); d.send({ t: 'auth', mode: 'login', user: 'igrach1', pass: 'tayna1' }).send({ t: 'enter', charId: c.id }); assert.equal(d.last('welcome').you.inventory[1], null); assert.equal(d.last('welcome').you.inventory[2], null); assert.ok(Number.isFinite(d.last('welcome').you.x));
});

test('хранилище: атомарен запис, повреда, пароли', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'z681-')), s = createStorage(dir); assert.equal(s.load(), null);
  s.save({ a: 1 }); await s.saveAsync({ a: 2 }); assert.deepEqual(createStorage(dir).load(), { a: 2 });
  const p = s.saveAsync({ a: 'старо' }); s.save({ a: 'ново' }); await p; assert.equal(s.load().a, 'ново', 'закъснял фонов запис не връща времето');
  fs.writeFileSync(s.file, '{"a":'); assert.ok(createStorage(dir).load()); assert.ok(fs.readdirSync(dir).some((f) => f.includes('broken')));
  const h = s.hash('тайна'); assert.ok(!h.includes('тайна')); assert.notEqual(h, s.hash('тайна')); assert.ok(s.verify('тайна', h)); assert.ok(!s.verify('друга', h)); assert.ok(!s.verify('x', 'боклук')); fs.rmSync(dir, { recursive: true });
});

/** Всички шаблони tx('…') от кода на сървъра. */
const GAME_DIR = new URL('../server/game/', import.meta.url);
const sources = fs.readdirSync(GAME_DIR).filter((f) => f.endsWith('.js')).map((f) => [f, fs.readFileSync(new URL(f, GAME_DIR), 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '')]);
const templates = new Set(sources.flatMap(([, s]) => [...s.matchAll(/\btx\('([^'\n]+)'/g)].map((m) => m[1])));

test('всеки видим текст носи шаблон и променливи', () => {
  assert.ok(templates.size > 80);
  for (const [f, s] of sources) for (const l of s.split('\n')) if (/s\.error\(|world\.(toast|system)\(|\bfail\(|name: '/.test(l)) assert.ok(!/['"`][^'"`]*[А-Яа-я]/.test(l.replace(/\btx\('[^']+'/g, '').replace(/\/\/.*$/, '').replace(/warn\(`[^`]*`/, '')), `${f}: текст без tx: ${l.trim()}`);
  for (const [f, s] of sources) assert.ok(!/\btx\((?!'|String\(g\.name\))/.test(s.replace(/export const tx.*/, '')), f + ': шаблонът трябва да е прост низ');
  const { client, run, world } = setup(), a = client().enter('igrach1', 'Кубрат'), b = client().enter('igrach2', 'Тервел');
  const check = (m, f = 'msg') => { assert.ok(templates.has(m.k), m.k); assert.equal(m.k.replace(/\{(\w+)\}/g, (_, n) => { const v = m.v[n]; assert.notEqual(v, undefined, m.k); return Array.isArray(v) ? { ITEMS, MOBS, NPCS, QUESTS, POIS, ABILITIES, PROFESSIONS }[v[0]][v[1]].name : v; }), m[f]); return m; };
  assert.deepEqual(check(a.last('chat'), 'text').v, { name: 'Тервел' });
  const poi = Object.values(POIS).find((p) => p.boss), o = MOBS[poi.boss].offering; a.empty().at(poi.x, poi.z); a.send({ t: 'altar', poi: poi.id });
  assert.deepEqual(check(a.last('error')).v, { item: ['ITEMS', o.item], qty: o.qty });
  a.give(o.item, o.qty).send({ t: 'altar', poi: poi.id }); assert.deepEqual(check(b.last('toast'), 'text').v.mob, ['MOBS', poi.boss]);
  a.p.stamina = 0; run(1000); a.p.stamina = 0; a.send({ t: 'dodge', dx: 1, dz: 0 }); assert.equal(check(a.last('error')).code, 'stamina');
  world.gainXp(a.p, 5000); check(a.last('toast'), 'text');
  a.at(wild.x, wild.z).give(Object.values(ITEMS).find((i) => i.type === 'material').id, 1); b.at(wild.x + 3, wild.z); world.combat.kill(a.p, a.p); run(200);
  const g = b.of('snap').flatMap((m) => m.add).find((e) => e.kind === 'grave'); assert.equal(g.name, 'Гробът на Кубрат'); assert.deepEqual([g.k, g.v], ['Гробът на {name}', { name: 'Кубрат' }]);
  for (const c of [a, b]) for (const m of c.log) { if (m.t === 'error') check(m); if (m.t === 'toast' || (m.t === 'chat' && m.ch === 'system')) check(m, 'text'); }
});

test('издръжливост: никой вид движение не спринтира безплатно', () => {
  // 10 сек право напред; anim(i) е какво твърди клиентът; extra: още едно съобщение от място
  const go = (anim, speed, extra) => {
    const { client, run } = setup(), a = client().enter('igrach1', 'Кубрат'), k = a.p.stats.speed; let min = 1e9, stop = 0, dir = 1, path = 0;
    a.at(wild.x - 10, wild.z); run(1000); a.p.stamina = a.p.maxStamina; a.clear();
    for (let i = 0; i < 100; i++) {
      if (a.p.x > wild.x + 10) dir = -1; if (a.p.x < wild.x - 10) dir = 1;
      const x = a.p.x + dir * speed * k * 0.1, at = a.p.x; a.send({ t: 'move', x, y: heightAt(x, wild.z), z: wild.z, yaw: 0, anim: anim(i) });
      if (a.p.sync) { stop++; a.p.sync = null; } path += Math.abs(a.p.x - at);
      if (extra) a.send({ t: 'move', x: a.p.x, y: a.p.y, z: a.p.z, yaw: 0, anim: extra });
      run(100); min = Math.min(min, a.p.stamina);
    }
    return { left: a.p.stamina, max: a.p.maxStamina, min, stop, path, k };
  };
  const honest = go(() => 'sprint', 9); assert.equal(honest.stop, 0); assert.ok(honest.max - honest.left > 80 && honest.max - honest.left < 105, `честният спринт струва ${honest.max - honest.left}`);
  const r = go(() => 'run', 6); assert.equal(r.stop, 0); assert.equal(r.left, r.max, 'тичането е безплатно');
  const fall = go(() => 'jump', 6); assert.equal(fall.stop, 0); assert.ok(fall.max - fall.min <= 8.01, 'дълго падане при тичане = един скок');
  for (const [name, anim, extra] of [['постоянен скок', () => 'jump'], ['скок през едно', (i) => (i % 2 ? 'jump' : 'run')], ['скрит спринт', () => 'sprint', 'run'], ['скок, после покой', () => 'jump', 'idle']]) {
    const c = go(anim, 9, extra); assert.ok(c.max - c.min > 75 || c.path < 7.3 * c.k * 10, `${name}: изхарчено ${c.max - c.min}, път ${c.path}`);
  }
  const { client, run } = setup(), a = client().enter('igrach2', 'Тервел'); a.at(wild.x, wild.z); run(500); let far = 0;
  for (let i = 0; i < 100; i++) { a.p.stamina = Math.min(a.p.stamina, 0.5); const x = a.p.x + (i % 20 < 10 ? 0.9 : -0.9), at = a.p.x; a.send({ t: 'move', x, y: heightAt(x, wild.z), z: wild.z, yaw: 0, anim: 'jump' }); a.p.sync = null; far += Math.abs(a.p.x - at); run(100); }
  assert.ok(far < 7.6 * a.p.stats.speed * 10 + 3, 'без дъх няма спринт: ' + far);
});

test('строеж и събаряне с пълно връщане не дават опит до безкрай', () => {
  const { client, run, world, storage, game } = setup(), a = client().enter('igrach1', 'Кубрат'); a.at(wild.x, wild.z).empty(); run(500);
  const door = pieceBy('door').id, total = () => { let n = a.p.profs.building.xp; for (let l = 1; l < a.p.profs.building.level; l++) n += profXpFor(l); return n; };
  const cycle = () => { a.empty(); build(a, door); const st = [...world.structures.values()].at(-1); assert.ok(st, a.err()); a.send({ t: 'demolish', id: st.id }); run(200); };
  cycle(); const once = total(); assert.ok(once > 0); for (let i = 0; i < 30; i++) cycle(); assert.equal(total(), once); assert.equal(world.structures.size, 0);
  game.save(); assert.ok(JSON.parse(storage.json).chars[0].buildDebt > 0, 'и след ново влизане');
  a.empty(); build(a, door); assert.equal(total(), once, 'същите материали'); run(200); a.empty(); build(a, door, -3); assert.equal(total(), once * 2, 'новите материали учат');
  const st = [...world.structures.values()].at(-1); run(121e3); a.empty().give(hammer, 1).send({ t: 'demolish', id: st.id }); a.empty(); build(a, door, -3); assert.equal(total(), once * 3, 'след половинчато връщане опитът се полага');
});

test('бягство от бой: героят остава 8 сек, може да умре и се поема отново', () => {
  const { client, run, world, clock } = setup(), a = client().enter('igrach1', 'Кубрат'), b = client().enter('igrach2', 'Тервел'); a.at(wild.x, wild.z); b.at(wild.x + 4, wild.z); run(300);
  const p = a.p, id = p.charId, fight = () => { p.combatUntil = clock.t + 5000; };
  fight(); a.send({ t: 'leave' }); assert.ok(world.entities.has(p.id)); assert.ok(a.last('chars')); assert.equal(a.last('toast').v.n, 8);
  a.send({ t: 'deleteChar', charId: id }); assert.match(a.err(), /още е в света/); a.clear(); run(3000); assert.equal(a.of('snap').length, 0, 'на излезлия не се праща светът');
  p.hp = 50; a.send({ t: 'enter', charId: id }); assert.equal(a.last('welcome').id, p.id, 'същият герой'); assert.equal(a.last('welcome').you.hp, 50); assert.equal(world.players.size, 2);
  run(9000); assert.ok(world.entities.has(p.id), 'поетият не изчезва'); assert.ok(a.of('snap').some((m) => m.add.some((e) => e.id === b.p.id)));
  a.send({ t: 'move', x: p.x + 0.3, y: p.y, z: p.z, yaw: 0, anim: 'walk' }); assert.equal(p.anim, 'walk');
  // прекъсване и връщане с нова връзка
  fight(); a.close(); run(2000); assert.ok(world.entities.has(p.id)); const c = client(); c.send({ t: 'auth', mode: 'login', user: 'igrach1', pass: 'tayna1' }).send({ t: 'enter', charId: id }); assert.equal(c.last('welcome').id, p.id); assert.equal(world.players.size, 2);
  // смърт, докато играчът го няма
  const mat = Object.values(ITEMS).find((i) => i.type === 'material').id; p.inventory.fill(null); addItem(p.inventory, mat, 5); p.mortal = true;
  fight(); c.close(); run(1000); const foe = [...world.entities.values()].find((e) => e.kind === 'mob'); world.combat.dealDamage(foe, p, 1e6); assert.ok(p.dead); assert.equal([...world.entities.values()].filter((e) => e.kind === 'grave').length, 1);
  run(8000); assert.ok(!world.entities.has(p.id)); assert.equal(world.players.size, 1); assert.match(b.last('chat').text, /Кубрат напусна/);
  const d = client(); d.send({ t: 'auth', mode: 'login', user: 'igrach1', pass: 'tayna1' }).send({ t: 'enter', charId: id }); const w = d.last('welcome').you; assert.equal(w.dead, false); assert.ok(inSafeZone(w.x, w.z)); assert.equal(w.inventory.filter(Boolean).length, 0, 'предметите са в гроба, не и на двете места');
  // извън бой излизането е веднага
  d.send({ t: 'leave' }); assert.equal(world.players.size, 1);
});

test('произволен боклук не чупи нищо', () => {
  const { client, run, game, world } = setup(), a = client().enter('igrach1', 'Кубрат'), other = client().enter('igrach2', 'Тервел'); const errs = [], old = console.error; console.error = (...x) => errs.push(x.join(' '));
  const types = 'auth createChar deleteChar enter leave move target attack cast cancelCast dodge block gather interact equip unequip use moveItem dropItem craft build demolish useStruct chest altar quest vendor travel mount learnProf forgetProf talent resetTalents setBar respawn chat emote party pvp ping __proto__ toString'.split(' ').filter((t) => t !== 'leave');
  const keys = 'x y z yaw anim id on ability tgt dx dz node inv slot from to qty item recipe piece rot op poi npc prof bar ch text name mode user pass race classId look charId c'.split(' ');
  const vals = [null, undefined, NaN, Infinity, -1, 0, 1, 39, 40, 1.5, 1e308, '', 'x', '__proto__', 'constructor', 'accept', 'buy', 'sell', 'put', 'take', 'invite', 'say', {}, [], [null], true, { toString: null }, 'item:__proto__', a.p.id, 'weapon', 's1', hammer, new Array(10).fill('__proto__')];
  let seed = 7; const rnd = (n) => (seed = (seed * 16807) % 2147483647) % n;
  try { for (let i = 0; i < 20000; i++) { const m = { t: types[rnd(types.length)] }; for (let k = 0; k < 7; k++) m[keys[rnd(keys.length)]] = vals[rnd(vals.length)]; a.send(m); if (i % 10 === 0) run(200); } for (const m of [null, 5, 'x', [], {}, { t: 5 }, { t: {} }]) a.send(m); } finally { console.error = old; }
  assert.deepEqual(errs, []); assert.equal({}.x, undefined); assert.ok(world.players.has(other.p.id)); game.save();
  for (const p of world.players.values()) { assert.ok([p.x, p.y, p.z, p.hp, p.gold, p.yaw, p.stamina].every(Number.isFinite)); assert.ok(p.gold >= 0); for (const s of p.inventory) assert.ok(s === null || (ITEMS[s.item] && Number.isInteger(s.qty) && s.qty > 0)); }
  const f = client().enter('igrach4', 'Маламир'); for (let i = 0; i < 1300; i++) f.send({ t: 'ping', c: i }); assert.ok(f.closed, 'наводнение'); assert.ok(f.of('pong').length <= 160);
});

test('истински сървър: статика, ws, записване при спиране', async () => {
  assert.equal(resolveStatic('/%2e%2e/package.json'), null); assert.equal(resolveStatic('/../server/index.js'), null); assert.equal(resolveStatic('/..%2f..%2fetc/passwd'), null); assert.equal(resolveStatic('/%'), null); assert.equal(resolveStatic('/a\\..\\b'), null); assert.equal(resolveStatic('/%00'), null); assert.equal(resolveStatic('/server/index.js')?.includes('/client/'), true);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'z681-')), srv = await startServer({ port: 0, saveDir: dir, host: '127.0.0.1' });
  const get = (p, headers = {}) => new Promise((ok, no) => http.get({ port: srv.port, path: p, headers }, (r) => { const b = []; r.on('data', (d) => b.push(d)); r.on('end', () => ok({ code: r.statusCode, h: r.headers, body: Buffer.concat(b) })); }).on('error', no));
  try {
    const js = await get('/shared/constants.js', { 'accept-encoding': 'gzip' }); assert.equal(js.code, 200); assert.match(js.h['content-type'], /javascript/); assert.equal(js.h['content-encoding'], 'gzip'); assert.equal(js.h['access-control-allow-origin'], '*');
    assert.equal((await get('/shared/constants.js', { 'if-none-match': js.h.etag })).code, 304); assert.equal((await get('/vendor/three/build/three.module.js')).code, 200); assert.equal((await get('/../package.json')).code, 404); assert.equal((await get('/save/world.json')).code, 404); assert.equal((await get('/shared')).code, 404);
    await assert.rejects(startServer({ port: srv.port, saveDir: dir, host: '127.0.0.1' }), { code: 'EADDRINUSE' });
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`, { origin: 'app://runheim' }), got = [], wait = (t) => new Promise((ok, no) => { const at = Date.now(), i = setInterval(() => { const m = got.find((x) => x.t === t); if (m) { clearInterval(i); ok(m); } else if (Date.now() - at > 5000) { clearInterval(i); no(new Error('няма ' + t)); } }, 10); });
    ws.on('message', (d) => got.push(JSON.parse(d))); await new Promise((ok) => ws.on('open', ok)); const send = (m) => ws.send(JSON.stringify(m)); ws.send('{лошо'); ws.send(Buffer.from([1, 2]));
    send({ t: 'auth', mode: 'register', user: 'mreja', pass: 'tayna1' }); await wait('authOk'); send({ t: 'createChar', name: 'Аспарух', race: 'bulgar', classId: 'ranger' }); send({ t: 'enter', charId: (await wait('chars')).chars[0].id }); await wait('welcome'); await wait('snap');
    const closed = new Promise((ok) => ws.on('close', ok)); await srv.close(); await closed; assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'world.json'), 'utf8')).chars[0].name, 'Аспарух');
  } finally { await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('линк за приятели: адресът се разпознава и падналият тунел тръгва наново', async () => {
  const { parseTunnel, openTunnel } = await import('../desktop/tunnel.js'), { serverOrigin } = await import('../desktop/net-util.js'), { clientIp } = await import('../server/index.js');
  const st = parseTunnel({ url: null, up: false }, 'INF |  https://red-fox-jumps-high.trycloudflare.com  |'); assert.equal(st.url, 'https://red-fox-jumps-high.trycloudflare.com'); assert.equal(st.up, false);
  assert.equal(parseTunnel(st, 'INF Registered tunnel connection connIndex=0').up, true); assert.equal(parseTunnel({}, 'https://api.trycloudflare.com/tunnel').url, undefined);
  assert.equal(parseTunnel({}, '|  https://allen-popular-beans-weather.z1.trycloudflare.com   |').url, 'https://allen-popular-beans-weather.z1.trycloudflare.com');
  assert.equal(serverOrigin(st.url + '/'), st.url);
  const req = (remoteAddress, h) => ({ socket: { remoteAddress }, headers: h ? { 'cf-connecting-ip': h } : {} });
  assert.equal(clientIp(req('::ffff:127.0.0.1', '5.6.7.8')), '5.6.7.8'); assert.equal(clientIp(req('9.9.9.9', '5.6.7.8')), '9.9.9.9', 'чужда връзка не може да се представи за друга');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tun-')), mark = path.join(dir, 'n'), bin = path.join(dir, 'cf');
  if (process.platform !== 'win32') { // първото пускане пада, второто дава линк
    fs.writeFileSync(bin, `#!/bin/sh\nif [ ! -f "${mark}" ]; then touch "${mark}"; exit 1; fi\nprintf "https://a-b-c.trycl" >&2; sleep 0.2; echo "oudflare.com" >&2; echo "Registered tunnel connection" >&2; exec sleep 30\n`, { mode: 0o755 });
    let t, asked = 0; const url = await new Promise((ok, no) => { t = openTunnel({ bin, port: 1, waitMs: 1200, exists: async () => { if (asked++ < 3) throw new Error('ENOTFOUND'); return true; } /* първият адрес не се появява: иска нов */, check: async () => true, onState: (s) => { if (s.state === 'ready') ok(s.url); if (s.state === 'failed') no(new Error('failed')); } }); }); assert.equal(url, 'https://a-b-c.trycloudflare.com'); t.stop();
  }
  const none = await new Promise((ok) => openTunnel({ bin: path.join(dir, 'nyama'), port: 1, onState: (s) => s.state !== 'starting' && ok(s.state) })); assert.equal(none, 'failed'); fs.rmSync(dir, { recursive: true, force: true });
});

test('помощник на картата: всяка цел за лов има област, в която зверовете наистина живеят', () => {
  const { game, client } = setup(), a = client(); a.enter('karta1', 'Картограф');
  const mobs = [...new Set(Object.values(QUESTS).flatMap((q) => q.objectives).filter((o) => o.kind === 'kill' && !MOBS[o.mob].boss).map((o) => o.mob))], areas = {};
  for (let i = 0; i < mobs.length; i += 24) { a.send({ t: 'mobAreas', mobs: mobs.slice(i, i + 24) }); Object.assign(areas, a.last('mobAreas').areas); }
  for (const id of mobs) {
    assert.ok(areas[id]?.length, 'няма област за ' + id); const slots = game.world.ai.slots.filter((s) => s.def.id === id);
    for (const [x, z, r] of areas[id]) assert.ok(slots.some((s) => Math.hypot(s.x - x, s.z - z) <= r), `${id}: празна област`);
    assert.ok(slots.filter((s) => areas[id].some(([x, z, r]) => Math.hypot(s.x - x, s.z - z) <= r + 12)).length >= slots.length * 0.9, `${id}: областите пропускат зверове`);
  }
  for (const boss of new Set(Object.values(QUESTS).flatMap((q) => q.objectives).filter((o) => o.kind === 'kill' && MOBS[o.mob].boss).map((o) => o.mob))) assert.ok(Object.values(POIS).some((p) => p.boss === boss), boss);
  a.clear(); a.send({ t: 'mobAreas', mobs: ['nyama', 5, '__proto__'] }); assert.deepEqual(a.last('mobAreas').areas, {}); a.send({ t: 'mobAreas' });
});

test('неутрална глутница не се намесва вкупом, а гробът се вижда на картата, докато не се отвори', () => {
  const { game, client } = setup(), a = client(); const p = a.enter('nov1', 'Новачко').p; const w = game.world;
  const packs = new Map(); for (const s of w.ai.slots) if (s.def.id === 'gligan') packs.set(s.pack, [...(packs.get(s.pack) || []), s]);
  const two = [...packs.values()].find((l) => l.length === 2); a.at(two[0].x + 9, two[0].z); game.tick(); for (let i = 0; i < 40; i++) game.tick();
  const [x, y] = two.map((s) => s.e || w.entities.get(s.id)); assert.ok(x && y, 'двата глигана са живи наблизо');
  w.combat.dealDamage(p, x, 1, {}); assert.equal(x.state, 'chase'); assert.notEqual(y.state, 'chase', 'другият не се намесва');
  a.clear(); addItem(p.inventory, 'wood', 3); w.combat.kill(p, x); game.tick(); game.tick();
  const g = [...w.entities.values()].find((e) => e.kind === 'grave' && e.owner === p.charId);
  if (g) assert.deepEqual(a.of('self').findLast((m) => m.graves)?.graves, [[Math.round(g.x), Math.round(g.z)]]);
  else assert.fail('няма гроб');
});

test('админ: само домакинът, максимален герой за всеки клас, телепорти и безсмъртие', async () => {
  const { isHost } = await import('../server/index.js'); const req = (h, a = '127.0.0.1') => ({ headers: h, url: h.url || '/ws', socket: { remoteAddress: a } });
  assert.ok(isHost(req({ host: '127.0.0.1:8080' }))); assert.ok(isHost(req({ host: 'localhost:8080', origin: 'http://localhost:8080' }, '::1')));
  for (const r of [req({ host: 'x.trycloudflare.com', 'cf-connecting-ip': '1.2.3.4' }), req({ host: '127.0.0.1:8080', 'x-forwarded-for': '1.2.3.4' }), req({ host: '192.168.1.5:8080' }, '192.168.1.9'), req({ host: 'localhost:8080', origin: 'https://evil.example' }), req({ host: 'evil.example:8080' })]) assert.ok(!isHost(r), JSON.stringify(r.headers));
  process.env.ADMIN_KEY = 'k1'; assert.ok(!isHost(req({ host: '127.0.0.1:8080' }))); assert.ok(isHost(req({ host: '127.0.0.1:8080', url: '/ws?k=k1' }))); delete process.env.ADMIN_KEY;
  const { game, client } = setup(), g = client(); g.enter('gost1', 'Гостенин'); g.send({ t: 'admin', op: 'max' }); assert.match(g.err(), /домакина/); assert.equal(g.p.level, 1);
  for (const [i, classId] of Object.keys(CLASSES).entries()) {
    const log = []; const c = game.connect((o) => log.push(JSON.parse(JSON.stringify(o))), { ip: 'adm' + i, admin: true }), nm = 'Майстор' + 'абвгде'[i];
    c.receive({ t: 'auth', mode: 'register', user: 'adm' + i + 'x', pass: 'tayna1' }); c.receive({ t: 'createChar', name: nm, race: 'bulgar', classId, look: { hair: 1, hairColor: '#112233', skin: '#aabbcc', beard: 1, sex: 'm' } });
    c.receive({ t: 'enter', charId: log.findLast((m) => m.t === 'chars').chars[0].id }); const p = [...game.world.players.values()].find((q) => q.name === nm); assert.equal(log.find((m) => m.t === 'welcome').admin, true);
    c.receive({ t: 'admin', op: 'max' }); assert.equal(p.level, 20); assert.ok(p.profs.smithing.level === 100);
    for (const k of ['weapon', 'offhand', 'head', 'chest', 'legs', 'cape']) { const it = ITEMS[p.equipment[k]?.item]; assert.ok(it?.level >= 14, `${classId} ${k}: ${it?.id}`); assert.ok(!it.classes || it.classes.includes(classId)); }
    for (const o of Object.values(POIS).filter((q) => q.kind === 'city' || q.boss)) { c.receive({ t: 'admin', op: 'tp', poi: o.id }); assert.ok(Math.hypot(p.x - o.x, p.z - o.z) < 62 && isWalkable(p.x, p.z), o.id); }
    c.receive({ t: 'admin', op: 'god', on: true }); const hp = p.hp; game.world.combat.dealDamage(null, p, 1e6, {}); assert.equal(p.hp, hp); assert.ok(!p.dead);
    c.receive({ t: 'admin', op: 'level', level: 3 }); assert.equal(p.level, 3); for (const e of Object.values(p.equipment)) assert.ok(!e || (ITEMS[e.item].level || 1) <= 3);
    for (const bad of ['constructor', '__proto__', 5, null]) c.receive({ t: 'admin', op: bad }); c.close();
  }
});

test('хоро: минута, хващане в общ кръг, излизане при тръгване', async () => {
  const { horoPose, HORO_MS, SPACING } = await import('../shared/horo.js'); const { run, client, clock } = setup(), a = client(), b = client(), c = client();
  a.enter('horo1', 'Първан').at(wild.x, wild.z); b.enter('horo2', 'Вторан').at(wild.x + 3, wild.z); c.enter('horo3', 'Далечко').at(wild.x + 300, wild.z);
  a.send({ t: 'emote', id: 'dance' }); assert.equal(a.p.horo.slot, 0); assert.equal(a.p.horo.still, false); run(1000); b.send({ t: 'emote', id: 'dance' }); assert.equal(b.p.ring, a.p.ring); assert.equal(b.p.horo.slot, 1); assert.equal(a.p.horo.n, 2);
  assert.ok(b.of('snap').some((s) => JSON.stringify(s).includes('"horo":{')), 'съседът вижда кръга');
  const resets = () => a.of('correct').length + b.of('correct').length; run(1500); const r0 = resets();
  for (let i = 0; i < 300; i++) { for (const q of [a, b]) { const g = horoPose(q.p.horo, clock.t), dx = g.x - q.p.x, dz = g.z - q.p.z, d = Math.hypot(dx, dz), k = Math.min(1, 0.3 / (d || 1)), x = q.p.x + dx * k, z = q.p.z + dz * k; q.send({ t: 'move', x, y: heightAt(x, z), z, yaw: g.yaw, anim: 'dance' }); } run(100); }
  assert.equal(resets(), r0, 'стъпките не се връщат от сървъра'); assert.equal(a.p.anim, 'dance'); const gap = Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z); assert.ok(Math.abs(gap - SPACING) < 0.15, 'на една ръка: ' + gap);
  b.send({ t: 'move', x: b.p.x, y: b.p.y, z: b.p.z, yaw: 0, anim: 'run' }); assert.equal(b.p.horo, null); assert.equal(a.p.horo.n, 1);
  run(HORO_MS - 32600 - 1000); assert.ok(a.p.horo, 'до минутата играе'); run(2500); assert.equal(a.p.horo, null, 'след минута спира');
  a.send({ t: 'emote', id: 'dance' }); b.send({ t: 'emote', id: 'dance' }); assert.ok(a.p.horo && b.p.horo); b.at(wild.x + 200, wild.z); assert.equal(b.p.horo, null, 'пътуване вади от хорото'); assert.equal(a.p.horo.n, 1);
  run(1000); a.p.x += 20; a.send({ t: 'move', x: a.p.x, y: heightAt(a.p.x, a.p.z), z: a.p.z, yaw: 0, anim: 'dance' }); assert.equal(a.p.horo, null, 'далеч от кръга не се танцува');
  a.p.dead = true; a.send({ t: 'emote', id: 'dance' }); assert.equal(a.p.horo, null);
});
