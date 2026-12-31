// Сървърни тестове: истинската игра в паметта с управляем часовник + един истински сървър през ws.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createHash } from 'node:crypto';
import WebSocket from 'ws';
import { createGame } from '../server/game/game.js';
import { createStorage } from '../server/storage.js';
import { startServer, resolveStatic, pagePolicy } from '../server/index.js';
import { addItem, countItem, exchange, moveSlot } from '../server/game/inventory.js';
import { ITEMS, RECIPES, NPCS, QUESTS, MOBS, PROFESSIONS, TALENTS, CLASSES, ABILITIES, AURAS } from '../shared/data/index.js';
import { POIS, RESOURCE_NODES, NODE_TYPES, heightAt, isWalkable, inSafeZone, inBounds, slopeAt } from '../shared/world.js';
import * as W from '../shared/world.js';
import { INV_SIZE, SPEED, VIEW_RADIUS } from '../shared/constants.js';
import { BASE_SLOTS, BREATH_MS } from '../server/game/refs.js';
import { refundStructs } from '../server/game/migrate.js';
import { restoreQuests } from '../server/game/quests.js';

const memory = (json = null) => ({ json, load() { return this.json && JSON.parse(this.json); }, save(d) { this.json = JSON.stringify(d); }, hash: (p) => 'h:' + p, verify: (p, s) => s === 'h:' + p });

function setup(storage = memory(), more = {}) {
  const clock = { t: 1_700_000_000_000 };
  const game = createGame({ spine: false, storage, now: () => clock.t, chance: () => 0.5, ...more });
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
      c.send({ t: 'auth', mode: 'register', user, pass: 'tri-dumi-tuk1' });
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
const hammer = 'axe_flint'; // неделим предмет
const WALL = Object.fromEntries(refundStructs([{ piece: 'wood_wall', owner: 'x' }]).get('x').map((c) => [c.item, c.qty])).wood;
const material = Object.values(ITEMS).find((i) => i.type === 'material' && i.stack >= 20).id;
/** Равно място далеч от селища и от враждебни твари. */
const wild = (() => {
  const foes = createGame({ storage: { load: () => null, save() {}, hash: (p) => p, verify: () => false }, now: () => 1.7e12 }).world.ai.slots.filter((s) => s.def.behavior === 'hostile');
  const c = POIS.pliska;
  for (let r = c.radius + 40; r < 900; r += 20) for (let a = 0; a < 6.28; a += 0.3) {
    const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r;
    if ([[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]].every(([i, j]) => isWalkable(x + i, z + j) && inBounds(x + i, z + j) && !inSafeZone(x + i, z + j) && slopeAt(x + i, z + j) < 0.25)
      && foes.every((s) => Math.hypot(s.x - x, s.z - z) > 45) && Object.values(POIS).every((p) => Math.hypot(p.x - x, p.z - z) > p.radius + 40)) return { x, z };
  }
  throw new Error('няма равно място');
})();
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
  a.send({ t: 'auth', mode: 'register', user: 'ab', pass: 'tri-dumi-tuk1' }); assert.equal(a.last('authOk'), undefined);
  a.send({ t: 'auth', mode: 'register', user: '__proto__', pass: 'tri-dumi-tuk1' }); assert.ok(a.last('authOk'), 'странно, но безобидно име');
  const b = client(); b.send({ t: 'auth', mode: 'register', user: 'Крум', pass: 'tri-dumi-tuk1' });
  const tk = b.last('authOk').token; assert.deepEqual(b.last('authOk').chars, []);
  for (const bad of [{ name: 'X' }, { name: 'Иван4' }, { name: 'Иvan' }, { name: 5 }, { name: 'Иван', race: '__proto__' }, { name: 'Иван', race: 'bulgar', classId: 'constructor' }]) { b.send({ t: 'createChar', race: 'bulgar', classId: 'mage', ...bad }); assert.equal(b.last('chars'), undefined); }
  b.send({ t: 'createChar', name: 'иСПЕР', race: 'bulgar', classId: 'mage', look: { hair: 99, hairColor: 'javascript:x', skin: null, sex: 'x' } });
  const ch = b.last('chars').chars[0]; assert.equal(ch.name, 'Испер'); assert.equal(ch.look.hair, 0); assert.match(ch.look.hairColor, /^#[0-9a-f]{6}$/i);
  const c = client(); c.send({ t: 'auth', mode: 'login', user: 'крум', pass: 'други-думи-там1' }); assert.match(c.err(), /Грешно/);
  c.send({ t: 'enter', charId: ch.id }); assert.equal(world.players.size, 0);
  b.send({ t: 'enter', charId: ch.id }); assert.equal(world.players.size, 1);
  const w = b.last('welcome'); assert.equal(w.you.inventory.length, BASE_SLOTS); assert.deepEqual(w.you.bags, [null, null, null, null, null]); assert.equal(w.you.bar.length, 20); assert.ok(w.you.bar[0]); assert.ok(w.you.stats.power > 0); assert.ok(inSafeZone(w.you.x, w.you.z));
  assert.ok(!JSON.stringify(b.log).includes('h:tri-dumi-tuk1'));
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

test('в града се виждат всичките му хора, и от единия край до другия', async () => {
  const { CITIES } = await import('../shared/world.js'), { client, run, world } = setup(), a = client().enter('grad681', 'Радан');
  for (const c of CITIES) {
    const all = [...world.entities.values()].filter((e) => e.kind === 'npc' && e.def.city === c.id).map((e) => e.id); assert.ok(all.length > 3, c.id);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { a.at(c.x + dx * (c.radius - 2), c.z + dz * (c.radius - 2)); run(300); assert.deepEqual(all.filter((id) => !a.p.known.has(id)), [], `${c.id}: липсват хора`); }
  }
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
  run(900); assert.equal(a.events('nodeDown').length, 0, 'брането трае'); assert.equal(a.p.pick?.node.id, hand.id);
  a.send({ t: 'move', x: a.p.x + 1.2, y: a.p.y, z: a.p.z, yaw: 0, anim: 'run' }); run(1500); assert.equal(a.events('nodeDown').length, 0, 'тръгнеш ли, спира'); assert.ok(!a.p.pick);
  a.at(hand.x, hand.z); for (let i = 0; i < 5; i++) a.send({ t: 'gather', node: hand.id });
  run(1700); assert.equal(a.events('nodeDown').length, 1, 'един път, не пет'); assert.ok(a.p.inventory.some(Boolean));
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
  assert.equal(world.structures.size, 0); const st = (W.STATIONS || []).find((x) => x.fn === s.station); assert.ok(st, 'няма станция ' + s.station); a.at(st.x, st.z);
  for (const c of s.cost) a.give(c.item, c.qty);
  a.send({ t: 'craft', recipe: s.id, qty: 1 }); assert.equal(a.count(s.out.item), s.out.qty, a.err());
});

test('смърт и прераждане: вещите остават, картата помни мястото', () => {
  const { client, run, world } = setup(), a = client().enter('igrach1', 'Кубрат'), b = client().enter('igrach2', 'Тервел'); a.at(wild.x, wild.z).empty().give(hammer, 1); b.at(wild.x, wild.z);
  const mat = Object.values(ITEMS).find((i) => i.type === 'material').id; a.give(mat, 9); run(300);
  world.combat.addAura(a.p, a.p, 'gift_lamya'); assert.ok(a.p.stats.armor >= 60);
  world.combat.kill(a.p, a.p); a.clear(); run(100); assert.equal(a.count(mat), 9, 'нищо не пада'); assert.equal(a.count(hammer), 1);
  assert.ok(![...world.entities.values()].some((e) => e.kind === 'grave')); const fell = [Math.round(a.p.x), Math.round(a.p.z)]; assert.deepEqual(a.of('self').findLast((m) => m.graves).graves, [fell]);
  a.send({ t: 'respawn' }); assert.ok(a.p.dead, 'не веднага'); run(2500); a.send({ t: 'respawn' }); assert.ok(!a.p.dead); assert.ok(a.p.auras.some((x) => x.aura === 'gift_lamya'), 'дарът от бос остава'); a.send({ t: 'leave' }); a.send({ t: 'enter', charId: a.p.charId }); a.p = [...world.players.values()].find((p) => p.name === 'Кубрат'); assert.ok(a.p.auras.some((x) => x.aura === 'gift_lamya')); assert.ok(a.last('welcome').you.stats.armor >= 60); assert.ok(inSafeZone(a.p.x, a.p.z)); assert.equal(a.count(mat), 9);
  assert.deepEqual(a.last('welcome').you.graves, [fell], 'и след ново влизане'); a.clear(); a.at(...fell); run(1500); assert.deepEqual(a.of('self').findLast((m) => m.graves).graves, [], 'стигнеш ли, знакът се маха');
});

test('куест: приемане, напредък, награда веднъж', () => {
  const { client, run, world } = setup(), a = client().enter('igrach1', 'Кубрат');
  const q = Object.values(QUESTS).find((x) => !x.spine && !x.rod && x.fresh !== false && !(x.requires || []).some((r) => !QUESTS[r].spine) && !x.kin && x.level <= 1); a.empty();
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
  }
  a.npc(q.turnIn || q.giver); run(600); const gold = a.p.gold;
  const two = q.rewards.choice.warrior; a.send({ t: 'quest', op: 'complete', id: q.id }); assert.match(a.err(), /избери/); assert.deepEqual(a.p.quests.done, []); for (const pick of [2, -1, '0', 0.5, null]) a.send({ t: 'quest', op: 'complete', id: q.id, pick }); assert.deepEqual(a.p.quests.done, []);
  { const bag = a.p.inventory.slice(), keep = a.p.inventory.findIndex((x) => !x); a.p.inventory.forEach((x, i) => { if (!x) a.p.inventory[i] = { item: 'saddle_horse', qty: 1 }; }); a.clear(); // пълна раница: отказва се, но поръката се връща в прозореца
    a.send({ t: 'quest', op: 'complete', id: q.id, pick: 1 }); assert.ok(keep >= 0); assert.match(a.err(), /място/); assert.ok(a.last('npc').turnins.includes(q.id)); assert.equal(a.p.quests.active.length, 1); assert.deepEqual(a.p.quests.done, []); a.p.inventory.splice(0, bag.length, ...bag); }
  a.send({ t: 'quest', op: 'complete', id: q.id, pick: 1 }).send({ t: 'quest', op: 'complete', id: q.id, pick: 0 }); assert.equal(a.count(two[1]), 1); assert.equal(a.count(two[0]), 0);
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
  const { client, run, world } = setup(), a = client().enter('igrach1', 'Кубрат', 'warrior', 'thracian'); a.empty(); a.p.gold = 0;
  const v = Object.values(NPCS).find((n) => n.vendor?.length), e = a.npc(v.id), it = v.vendor[0];
  a.send({ t: 'vendor', npc: e.id, op: 'buy', item: it.item, qty: 1 }); assert.match(a.err(), /злато/);
  a.p.gold = 1000 + it.price * 3; for (const q of [-5, 0, 0.5, NaN, '1', 1e9]) a.send({ t: 'vendor', npc: e.id, op: 'buy', item: it.item, qty: q }); assert.equal(a.count(it.item), 0); assert.equal(a.p.gold, 1000 + it.price * 3);
  a.send({ t: 'vendor', npc: e.id, op: 'buy', item: it.item, qty: 1 }); assert.equal(a.p.gold, 1000 + it.price * 2); assert.equal(a.count(it.item), 1);
  const g = a.p.gold; a.send({ t: 'vendor', npc: e.id, op: 'sell', inv: 0, qty: 5 }); assert.equal(a.p.gold, g); a.send({ t: 'vendor', npc: e.id, op: 'sell', inv: 0, qty: 1 }).send({ t: 'vendor', npc: e.id, op: 'sell', inv: 0, qty: 1 }); assert.ok(a.p.gold - g < it.price, 'препродажбата не печели');
  for (const n of Object.values(NPCS)) for (const x of n.vendor || []) assert.ok(ITEMS[x.item], `${n.id} продава непознато ${x.item}`);

  const tr = Object.values(NPCS).find((n) => n.role === 'travel' && n.city === 'pliska') || Object.values(NPCS).find((n) => n.role === 'travel'), te = a.npc(tr.id), to = tr.city === 'odesos' ? 'serdika' : 'odesos';
  a.p.gold = 5000; a.send({ t: 'travel', npc: te.id, to }); assert.match(a.err(), /извърви/); a.at(POIS[to].x, POIS[to].z); run(1100); assert.equal(a.last('discover').poi, to); assert.ok(a.p.visited.includes(to));
  a.npc(tr.id); a.send({ t: 'interact', id: te.id }); const cost = a.last('npc').travel.find((x) => x.to === to).cost; a.send({ t: 'travel', npc: te.id, to }); assert.equal(a.p.gold, 5000 - cost + 0, a.err()); assert.ok(a.p.ride); for (let i = 0; i < 200 && a.p.ride; i++) run(1000); assert.ok(Math.hypot(a.p.x - POIS[to].x, a.p.z - POIS[to].z) < POIS[to].radius);

  const crafts = Object.values(PROFESSIONS).filter((p) => p.kind === 'craft'), learn = (p) => { const n = Object.values(NPCS).find((x) => x.trains?.includes(p.id)); assert.ok(n, 'няма учител за ' + p.id); a.send({ t: 'learnProf', npc: a.npc(n.id).id, prof: p.id }); };
  crafts.slice(0, 3).forEach(learn); assert.equal(crafts.filter((p) => a.p.profs[p.id]).length, 2); a.send({ t: 'forgetProf', prof: crafts[0].id }); learn(crafts[2]); assert.ok(a.p.profs[crafts[2].id]);

  a.p.level = 20; const ts = Object.values(TALENTS).filter((t) => t.classId === 'warrior'); a.send({ t: 'talent', id: ts.find((t) => t.tier === 3).id }); assert.deepEqual(a.p.talents, {});
  const t0 = ts.find((t) => t.tier === 0); for (let i = 0; i < 20; i++) a.send({ t: 'talent', id: t0.id }); assert.equal(a.p.talents[t0.id], t0.maxRank); a.send({ t: 'resetTalents' }); assert.deepEqual(a.p.talents, {});
  a.send({ t: 'talent', ids: [t0.id, t0.id] }); assert.equal(a.p.talents[t0.id], 2); a.send({ t: 'talent', ids: [t0.id, ts.find((t) => t.tier === 4).id] }); assert.deepEqual(a.p.talents, { [t0.id]: 2 }, 'или целият избор, или нищо'); a.send({ t: 'talent', ids: [] }); a.send({ t: 'resetTalents' }); assert.deepEqual(a.p.talents, {});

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
  assert.ok(m.dead, a.err()); assert.ok(a.events('dmg').length); assert.ok(a.events('death').some((e) => e.id === m.id)); assert.ok(a.of('loot').some((l) => l.xp > 0));
  a.p.level = 1; a.clear(); const late = Object.values(ABILITIES).find((x) => x.classId === 'warrior' && x.level > 5); a.send({ t: 'cast', ability: late.id }).send({ t: 'cast', ability: 'constructor' }); assert.match(a.err(), /владееш/);
});

test('запис и зареждане', () => {
  const s1 = setup(), a = s1.client().enter('igrach1', 'Кубрат'); a.at(wild.x, wild.z).empty(); const mat = material; a.give(mat, 7); a.p.gold = 777; a.p.level = 7;
  s1.game.save();
  const s2 = setup(s1.storage), b = s2.client(); b.send({ t: 'auth', mode: 'login', user: 'IGRACH1', pass: 'tri-dumi-tuk1' }); const c = b.last('authOk').chars[0]; assert.equal(c.level, 7);
  b.send({ t: 'enter', charId: c.id }); const w = b.last('welcome'); assert.equal(w.you.gold, 777); assert.equal(w.you.inventory[0].qty, 7); assert.ok(Math.abs(w.you.x - wild.x) < 0.1); assert.deepEqual(w.structs, []); assert.equal(w.you.inventory.length, BASE_SLOTS);
  const j = JSON.parse(s2.storage.json); j.chars[0].inventory[1] = { item: 'nyama_takova', qty: 5 }; j.chars[0].inventory[2] = { item: mat, qty: -5 }; j.chars[0].x = null; j.chars[0].bar = null; delete j.chars[0].foods; // повреден запис
  const s3 = setup(memory(JSON.stringify(j))), d = s3.client(); d.send({ t: 'auth', mode: 'login', user: 'igrach1', pass: 'tri-dumi-tuk1' }).send({ t: 'enter', charId: c.id }); assert.equal(d.last('welcome').you.inventory[1], null); assert.equal(d.last('welcome').you.inventory[2], null); assert.ok(Number.isFinite(d.last('welcome').you.x));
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
  a.at(wild.x, wild.z); b.at(wild.x + 3, wild.z); world.combat.kill(a.p, a.p); run(200);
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
  const honest = go(() => 'sprint', SPEED.sprint); assert.equal(honest.stop, 0); assert.ok(honest.max - honest.left > 80 && honest.max - honest.left < 105, `честният спринт струва ${honest.max - honest.left}`);
  const r = go(() => 'run', SPEED.run); assert.equal(r.stop, 0); assert.equal(r.left, r.max, 'тичането е безплатно');
  const fall = go(() => 'jump', SPEED.run); assert.equal(fall.stop, 0); assert.ok(fall.max - fall.min <= 8.01, 'дълго падане при тичане = един скок');
  for (const [name, anim, extra] of [['постоянен скок', () => 'jump'], ['скок през едно', (i) => (i % 2 ? 'jump' : 'run')], ['скрит спринт', () => 'sprint', 'run'], ['скок, после покой', () => 'jump', 'idle']]) {
    const c = go(anim, SPEED.sprint, extra); assert.ok(c.max - c.min > 75 || c.path < (SPEED.run * 1.2 + 0.1) * c.k * 10, `${name}: изхарчено ${c.max - c.min}, път ${c.path}`);
  }
  const { client, run } = setup(), a = client().enter('igrach2', 'Тервел'); a.at(wild.x, wild.z); run(500); let far = 0;
  for (let i = 0; i < 100; i++) { a.p.stamina = Math.min(a.p.stamina, 0.5); const x = a.p.x + (i % 20 < 10 ? 1 : -1) * SPEED.sprint / 10, at = a.p.x; a.send({ t: 'move', x, y: heightAt(x, wild.z), z: wild.z, yaw: 0, anim: 'jump' }); a.p.sync = null; far += Math.abs(a.p.x - at); run(100); }
  assert.ok(far < (SPEED.run * 1.2 + 0.4) * a.p.stats.speed * 10 + 3, 'без дъх няма спринт: ' + far);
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
  fight(); a.close(); run(2000); assert.ok(world.entities.has(p.id)); const c = client(); c.send({ t: 'auth', mode: 'login', user: 'igrach1', pass: 'tri-dumi-tuk1' }).send({ t: 'enter', charId: id }); assert.equal(c.last('welcome').id, p.id); assert.equal(world.players.size, 2);
  // смърт, докато играчът го няма
  const mat = Object.values(ITEMS).find((i) => i.type === 'material').id; p.inventory.fill(null); addItem(p.inventory, mat, 5); p.mortal = true;
  fight(); c.close(); run(1000); const foe = [...world.entities.values()].find((e) => e.kind === 'mob'); world.combat.dealDamage(foe, p, 1e6); assert.ok(p.dead); assert.equal([...world.entities.values()].filter((e) => e.kind === 'grave').length, 0);
  run(8000); assert.ok(!world.entities.has(p.id)); assert.equal(world.players.size, 1); assert.match(b.last('chat').text, /Кубрат напусна/);
  const d = client(); d.send({ t: 'auth', mode: 'login', user: 'igrach1', pass: 'tri-dumi-tuk1' }).send({ t: 'enter', charId: id }); const w = d.last('welcome').you; assert.equal(w.dead, false); assert.ok(inSafeZone(w.x, w.z)); assert.equal(w.inventory.filter(Boolean).length, 1, 'вещите остават при героя'); assert.equal(w.graves.length, 1);
  // извън бой излизането е веднага
  d.send({ t: 'leave' }); assert.equal(world.players.size, 1);
});

test('произволен боклук не чупи нищо', () => {
  const { client, run, game, world } = setup(), a = client().enter('igrach1', 'Кубрат'), other = client().enter('igrach2', 'Тервел'); const errs = [], old = console.error; console.error = (...x) => errs.push(x.join(' '));
  const types = 'auth createChar deleteChar enter leave move target attack cast cancelCast dodge block gather interact equip unequip use moveItem dropItem craft build demolish useStruct chest equipBag unequipBag lootOpen lootTake trade altar quest vendor travel mount learnProf forgetProf talent resetTalents setBar respawn chat emote party pvp ping __proto__ toString'.split(' ').filter((t) => t !== 'leave');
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
    const home = await get('/'), csp = home.h['content-security-policy'], inline = [...home.body.toString('utf8').matchAll(/<(script|style)(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/\1>/g)]; assert.equal(inline.length, 3);
    for (const [, , code] of inline) assert.ok(csp.includes(`'sha256-${createHash('sha256').update(code).digest('base64')}'`), 'вграденото в страницата е позволено по отпечатък');
    assert.doesNotMatch(csp, /unsafe|\*|https?:|wss?:/); assert.match(csp, /default-src 'none'.*frame-ancestors 'none'/); assert.equal(pagePolicy('<script>a</script>').split("'sha256-").length, 2);
    assert.equal(home.h['referrer-policy'], 'no-referrer'); assert.equal(home.h['x-frame-options'], 'DENY'); assert.equal((await get('/', { 'if-none-match': home.h.etag })).h['content-security-policy'], csp); assert.equal(js.h['content-security-policy'], pagePolicy()); assert.equal(js.h['x-content-type-options'], 'nosniff');
    await assert.rejects(startServer({ port: srv.port, saveDir: dir, host: '127.0.0.1' }), { code: 'EADDRINUSE' });
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`, { origin: 'app://runheim' }), got = [], wait = (t) => new Promise((ok, no) => { const at = Date.now(), i = setInterval(() => { const m = got.find((x) => x.t === t); if (m) { clearInterval(i); ok(m); } else if (Date.now() - at > 5000) { clearInterval(i); no(new Error('няма ' + t)); } }, 10); });
    ws.on('message', (d) => got.push(JSON.parse(d))); await new Promise((ok) => ws.on('open', ok)); const send = (m) => ws.send(JSON.stringify(m)); ws.send('{лошо'); ws.send(Buffer.from([1, 2]));
    send({ t: 'auth', mode: 'register', user: 'mreja', pass: 'tri-dumi-tuk1' }); await wait('authOk'); send({ t: 'createChar', name: 'Аспарух', race: 'bulgar', classId: 'ranger' }); send({ t: 'enter', charId: (await wait('chars')).chars[0].id }); await wait('welcome'); await wait('snap');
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
    fs.writeFileSync(bin, `#!/bin/sh\n[ "$1" = --config ] && [ -f "$2" ] || exit 1; if [ ! -f "${mark}" ]; then touch "${mark}"; exit 1; fi\nprintf "https://a-b-c.trycl" >&2; sleep 0.2; echo "oudflare.com" >&2; echo "Registered tunnel connection" >&2; exec sleep 30\n`, { mode: 0o755 });
    let t, asked = 0; const url = await new Promise((ok, no) => { t = openTunnel({ bin, port: 1, waitMs: 1200, exists: async () => { if (asked++ < 3) throw new Error('ENOTFOUND'); return true; } /* първият адрес не се появява: иска нов */, check: async () => true, onState: (s) => { if (s.state === 'ready') ok(s.url); if (s.state === 'failed') no(new Error('failed')); } }); }); assert.equal(url, 'https://a-b-c.trycloudflare.com'); t.stop();
  }
  if (process.platform !== 'win32') { // Cloudflare отказва заради много нови линкове: без бързи повторения
    const no = path.join(dir, 'cf429'), n = path.join(dir, 'broi'); fs.writeFileSync(no, `#!/bin/sh\necho x >> "${n}"; echo "quick tunnel provisioning failed with status 429" >&2; exit 1\n`, { mode: 0o755 });
    const s = await new Promise((ok) => openTunnel({ bin: no, port: 1, onState: (q) => q.state !== 'starting' && ok(q) })); assert.deepEqual(s, { state: 'failed', busy: true }); assert.equal(fs.readFileSync(n, 'utf8').trim().split('\n').length, 1);
  }
  const none = await new Promise((ok) => openTunnel({ bin: path.join(dir, 'nyama'), port: 1, onState: (s) => s.state !== 'starting' && ok(s.state) })); assert.equal(none, 'failed'); fs.rmSync(dir, { recursive: true, force: true });
});

test('помощник на картата: всяка цел за лов има област, в която зверовете наистина живеят', () => {
  const { game, client } = setup(), a = client(); a.enter('karta1', 'Картограф');
  const mobs = [...new Set(Object.values(QUESTS).flatMap((q) => q.objectives).filter((o) => o.kind === 'kill' && !MOBS[o.mob].boss && !MOBS[o.mob].dungeon).map((o) => o.mob))], areas = {};
  for (let i = 0; i < mobs.length; i += 24) { a.send({ t: 'mobAreas', mobs: mobs.slice(i, i + 24) }); Object.assign(areas, a.last('mobAreas').areas); }
  for (const id of mobs) {
    assert.ok(areas[id]?.length, 'няма област за ' + id); const slots = game.world.ai.slots.filter((s) => s.def.id === id);
    for (const [x, z, r] of areas[id]) assert.ok(slots.some((s) => Math.hypot(s.x - x, s.z - z) <= r), `${id}: празна област`);
    assert.ok(slots.filter((s) => areas[id].some(([x, z, r]) => Math.hypot(s.x - x, s.z - z) <= r + 12)).length >= slots.length * 0.9, `${id}: областите пропускат зверове`);
  }
  for (const boss of new Set(Object.values(QUESTS).flatMap((q) => q.objectives).filter((o) => o.kind === 'kill' && MOBS[o.mob].boss && !MOBS[o.mob].dungeon).map((o) => o.mob))) assert.ok(Object.values(POIS).some((p) => p.boss === boss), boss);
  a.clear(); a.send({ t: 'mobAreas', mobs: ['nyama', 5, '__proto__'] }); assert.deepEqual(a.last('mobAreas').areas, {}); a.send({ t: 'mobAreas' });
});

test('неутрална глутница не се намесва вкупом, а мястото на смъртта се вижда на картата', () => {
  const { game, client } = setup(), a = client(); const p = a.enter('nov1', 'Новачко').p; const w = game.world;
  const packs = new Map(); for (const s of w.ai.slots) if (s.def.id === 'gligan') packs.set(s.pack, [...(packs.get(s.pack) || []), s]);
  const two = [...packs.values()].find((l) => l.length === 2); a.at(two[0].x + 9, two[0].z); game.tick(); for (let i = 0; i < 40; i++) game.tick();
  const [x, y] = two.map((s) => s.e || w.entities.get(s.id)); assert.ok(x && y, 'двата глигана са живи наблизо');
  w.combat.dealDamage(p, x, 1, {}); assert.equal(x.state, 'chase'); assert.notEqual(y.state, 'chase', 'другият не се намесва');
  a.clear(); addItem(p.inventory, 'wood', 3); w.combat.kill(p, x); game.tick(); game.tick();
  assert.deepEqual(a.of('self').findLast((m) => m.graves)?.graves, [[Math.round(p.x), Math.round(p.z)]]);
});

test('админ: само домакинът, максимален герой за всеки клас, телепорти и безсмъртие', async () => {
  const { isHost } = await import('../server/index.js'); const req = (h, a = '127.0.0.1') => ({ headers: h, url: h.url || '/ws', socket: { remoteAddress: a } });
  assert.ok(isHost(req({ host: '127.0.0.1:8080' }))); assert.ok(isHost(req({ host: 'localhost:8080', origin: 'http://localhost:8080' }, '::1')));
  for (const r of [req({ host: 'x.trycloudflare.com', 'cf-connecting-ip': '1.2.3.4' }), req({ host: '127.0.0.1:8080', 'x-forwarded-for': '1.2.3.4' }), req({ host: '192.168.1.5:8080' }, '192.168.1.9'), req({ host: 'localhost:8080', origin: 'https://evil.example' }), req({ host: 'evil.example:8080' })]) assert.ok(!isHost(r), JSON.stringify(r.headers));
  process.env.ADMIN_KEY = 'k1'; assert.ok(!isHost(req({ host: '127.0.0.1:8080' }))); assert.ok(isHost(req({ host: '127.0.0.1:8080', url: '/ws?k=k1' }))); delete process.env.ADMIN_KEY;
  const { game, client } = setup(), g = client(); g.enter('gost1', 'Гостенин'); g.send({ t: 'admin', op: 'max' }); assert.match(g.err(), /домакина/); assert.equal(g.p.level, 1);
  for (const [i, classId] of Object.keys(CLASSES).entries()) {
    const log = []; const c = game.connect((o) => log.push(JSON.parse(JSON.stringify(o))), { ip: 'adm' + i, admin: true }), nm = 'Майстор' + 'абвгде'[i];
    c.receive({ t: 'auth', mode: 'register', user: 'adm' + i + 'x', pass: 'tri-dumi-tuk1' }); c.receive({ t: 'createChar', name: nm, race: 'bulgar', classId, look: { hair: 1, hairColor: '#112233', skin: '#aabbcc', beard: 1, sex: 'm' } });
    c.receive({ t: 'enter', charId: log.findLast((m) => m.t === 'chars').chars[0].id }); const p = [...game.world.players.values()].find((q) => q.name === nm); assert.equal(log.find((m) => m.t === 'welcome').admin, true);
    c.receive({ t: 'admin', op: 'max' }); assert.equal(p.level, 40); assert.ok(p.profs.smithing.level === 100);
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

const bagOf = (n) => Object.values(ITEMS).find((i) => i.type === 'bag' && i.slots === n)?.id;
/** Всичко, което съществува в света: раници, екипировка, чанти, гробове. */
const census = (world, id) => { let n = 0; for (const e of world.entities.values()) { if (e.kind === 'player') n += countItem(e.inventory, id) + Object.values(e.equipment).concat(e.bags).filter((x) => x?.item === id).length; if (e.kind === 'grave') n += countItem(e.items, id); if (e.loot) for (const l of e.loot.values()) n += countItem(l.items, id); } return n; };
const goldOf = (world) => [...world.players.values()].reduce((n, p) => n + p.gold, 0);

test('стар запис: постройки и сандъци се връщат точно веднъж, раницата остава 40 места', () => {
  const s1 = setup(), a = s1.client().enter('igrach1', 'Кубрат'); s1.client().enter('igrach2', 'Тервел'); a.at(wild.x, wild.z).empty(); a.p.gold = 55; s1.game.save();
  const j = JSON.parse(s1.storage.json), c = j.chars.find((x) => x.name === 'Кубрат'), piece = { id: 'wood_wall' }, cost = { item: 'wood', qty: WALL }, max = ITEMS[material].stack;
  j.version = 1; delete j.refunds; delete c.baseSlots; delete c.bags; c.bind = { x: wild.x, y: 0, z: wild.z }; c.buildDebt = 5; c.inventory = new Array(40).fill(null); c.inventory[39] = { item: material, qty: 3 };
  const st = (id, owner, items) => ({ id, piece: piece.id, x: wild.x, y: 0, z: wild.z, rot: 0, hp: 5, owner, ownerName: 'x', ...(items ? { items } : {}) });
  j.structs = [st('s1', c.id), st('s2', c.id, [{ item: hammer, qty: 1 }, null, ...new Array(20).fill({ item: material, qty: max }), { item: 'nyama', qty: 3 }]), st('s3', 'nyama'), null, { piece: '__proto__', owner: c.id }];
  let store = memory(JSON.stringify(j)); const sum = () => cost.item === material ? cost.qty * 2 : 0;
  { const s = setup(store); s.game.save(); const k = JSON.parse(store.json); assert.equal(k.structs, undefined); assert.equal(k.refunds.length, 1, 'запис преди да е влязъл'); }
  for (let round = 0; round < 3; round++) { // влиза, записва, пуска наново
    const s = setup(store), b = s.client(); b.send({ t: 'auth', mode: 'login', user: 'igrach1', pass: 'tri-dumi-tuk1' }).send({ t: 'enter', charId: c.id }); b.p = [...s.world.players.values()][0];
    const w = b.last('welcome').you; assert.equal(w.inventory.length, INV_SIZE); assert.equal(w.inventory[39].qty, 3); assert.equal(w.gold, 55); assert.equal(w.bind.city, 'ongal'); assert.equal(s.world.structures.size, 0);
    assert.equal(census(s.world, material), 3 + 20 * max + sum(), 'кръг ' + round); assert.equal(census(s.world, hammer), 1 + (cost.item === hammer ? 2 * cost.qty : 0)); if (cost.item !== material) assert.equal(census(s.world, cost.item), cost.qty * 2);
    const g = [...s.world.entities.values()].filter((e) => e.kind === 'grave'); assert.equal(g.length, 1); assert.equal(g[0].owner, c.id);
    b.send({ t: 'leave' }).send({ t: 'enter', charId: c.id }); assert.equal(census(s.world, material), 3 + 20 * max + sum(), 'второ влизане');
    if (round === 2) { b.p = [...s.world.players.values()][0]; b.at(g[0].x, g[0].z).send({ t: 'interact', id: g[0].id }).send({ t: 'interact', id: g[0].id }); assert.equal(census(s.world, material), 3 + 20 * max + sum()); assert.equal(b.count(hammer) >= 1, true); }
    s.game.save(); store = memory(store.json);
  }
});

test('стари поръки: махнати цели, сменени цели и непозната поръка не чупят героя', () => {
  const two = Object.values(QUESTS).find((q) => q.objectives.filter((o) => o.kind === 'kill').length === 2 && q.objectives.length === 2), [x, y] = two.objectives;
  const back = restoreQuests([{ id: two.id, progress: [1, 1, 2], keys: ['b:wood_wall', 'k:' + y.mob, 'k:' + x.mob] }, { id: 'nyama_takava', progress: [3] }, null, { id: two.id, progress: [] }]);
  assert.equal(back.length, 1); assert.deepEqual(back[0].progress, [Math.min(2, x.count), 1], 'напредъкът следва целта, не мястото ѝ');
  assert.deepEqual(restoreQuests([{ id: two.id, progress: [1e5, -4], keys: ['k:' + x.mob, 'k:' + y.mob] }])[0].progress, [x.count, 0]); assert.deepEqual(restoreQuests('x'), []);
  const s1 = setup(), a = s1.client().enter('igrach1', 'Кубрат'); s1.game.save(); const j = JSON.parse(s1.storage.json); j.chars[0].quests = { active: [{ id: 'q_nyama', progress: [1] }, { id: two.id, progress: [1] }], done: ['q_iztrita', two.id === 'q_gligani' ? 'q_khan' : 'q_gligani'] };
  const st = memory(JSON.stringify(j)), s2 = setup(st), b = s2.client(); b.send({ t: 'auth', mode: 'login', user: 'igrach1', pass: 'tri-dumi-tuk1' }).send({ t: 'enter', charId: a.p.charId }); assert.equal(b.last('welcome').you.quests.active.length, 1); s2.run(300); s2.game.save(); assert.ok(JSON.parse(st.json).chars[0].quests.done.includes('q_iztrita'));
});

test('чанти: сваляне, смяна и препълване не губят и не множат', () => {
  const small = bagOf(6), big = bagOf(16); assert.ok(small && big, 'content: трябват чанти (type bag, slots 6 и 16)');
  const { client, world, storage, game } = setup(), a = client().enter('igrach1', 'Кубрат'), max = ITEMS[material].stack; a.empty().p.level = 20; a.give(small, 1).give(big, 1);
  a.send({ t: 'equipBag', inv: 0 }); assert.equal(a.p.inventory.length, BASE_SLOTS + 6, a.err()); assert.equal(a.p.bags[0].item, small); assert.equal(a.count(small), 0); a.send({ t: 'equipBag', inv: 0 }); assert.equal(a.count(small), 0);
  for (const m of [{ slot: 5 }, { slot: -1 }, { slot: '0' }, { slot: 1.5 }, { inv: 999 }, { inv: '__proto__' }]) a.send({ t: 'equipBag', inv: 1, ...m }); assert.equal(census(world, big), 1); assert.equal(a.count(big), 1);
  // пълна раница: чантата не се сваля, нищо не мърда
  a.p.inventory.fill(null, 2); a.p.inventory.forEach((x, i) => { if (!x) a.p.inventory[i] = { item: material, qty: max }; }); const full = a.count(material);
  a.send({ t: 'unequipBag', slot: 0 }); assert.match(a.err(), /поберат/); assert.equal(a.p.inventory.length, BASE_SLOTS + 6); assert.equal(census(world, small), 1); assert.equal(a.count(material), full);
  a.send({ t: 'equipBag', inv: 1, slot: 0 }); assert.equal(a.p.inventory.length, BASE_SLOTS + 16, a.err()); assert.equal(a.p.bags[0].item, big); assert.equal(a.count(small), 1); assert.equal(a.count(material), full);
  a.send({ t: 'equipBag', inv: a.p.inventory.findIndex((x) => x?.item === small), slot: 1 }); assert.equal(a.p.inventory.length, BASE_SLOTS + 22);
  const last = a.p.inventory.length - 1; a.p.inventory[last] = { item: hammer, qty: 1 }; // в шестместната; маха се голямата преди нея
  a.send({ t: 'unequipBag', slot: 0 }); assert.match(a.err(), /поберат/); a.p.inventory.fill(null, 3, last); const keep = a.count(material); a.p.inventory[BASE_SLOTS + 2] = { item: material, qty: 5 };
  a.send({ t: 'unequipBag', slot: 0 }).send({ t: 'unequipBag', slot: 0 }); assert.equal(a.p.inventory.length, BASE_SLOTS + 6); assert.equal(a.count(material), keep + 5); assert.equal(a.count(big), 1); assert.equal(a.p.inventory.at(-1).item, hammer);
  for (const bad of ['constructor', null, 9, 1.2]) a.send({ t: 'unequipBag', slot: bad }); assert.equal(census(world, small), 1);
  a.send({ t: 'moveItem', from: a.p.inventory.length - 1, to: a.p.inventory.length }); assert.equal(a.count(hammer), 1);
  game.save(); const s2 = setup(storage), b = s2.client(); b.send({ t: 'auth', mode: 'login', user: 'igrach1', pass: 'tri-dumi-tuk1' }).send({ t: 'enter', charId: a.p.charId }); const w = b.last('welcome').you; assert.deepEqual(w.inventory, a.p.inventory); assert.deepEqual(w.bags, a.p.bags);
  // чантата е изчезнала от данните: съдържанието ѝ идва във вързоп
  const j = JSON.parse(storage.json); j.chars[0].bags[1] = { item: 'nyama_chanta' }; const s3 = setup(memory(JSON.stringify(j))), c = s3.client(); c.send({ t: 'auth', mode: 'login', user: 'igrach1', pass: 'tri-dumi-tuk1' }).send({ t: 'enter', charId: a.p.charId }); assert.equal(census(s3.world, hammer), 1);
});

test('плячка от трупа: лична, веднъж, пълната раница я оставя', () => {
  const { client, run, world } = setup(), a = client().enter('igrach1', 'Кубрат'), b = client().enter('igrach2', 'Тервел'), c = client().enter('igrach3', 'Омуртаг');
  a.send({ t: 'party', op: 'invite', name: 'Тервел' }); b.send({ t: 'party', op: 'accept' });
  const mob = [...world.entities.values()].filter((e) => e.kind === 'mob' && !e.def.boss).sort((p, q) => p.level - q.level)[0], old = mob.def, max = ITEMS[material].stack; mob.def = { ...old, gold: [10, 10], loot: [{ item: material, chance: 1, min: 4, max: 4 }, { item: hammer, chance: 1, min: 1, max: 1 }] };
  for (const q of [a, b, c]) q.empty().at(mob.x + 1, mob.z); a.p.gold = b.p.gold = 0; a.clear(); b.clear(); c.clear();
  a.send({ t: 'lootOpen', id: mob.id }); assert.equal(a.of('lootList').length, 0, 'живият не се обира'); world.combat.dealDamage(a.p, mob, mob.maxHp * 9, {}); assert.ok(mob.dead); run(200);
  assert.ok(a.last('loot').xp > 0); assert.equal(a.count(material), 0, 'първо в трупа');
  const flag = (q) => q.of('snap').flatMap((m) => [...m.add, ...m.upd]).findLast((e) => e.id === mob.id && 'loot' in e)?.loot; assert.equal(flag(a), true); assert.equal(flag(b), true); assert.equal(flag(c), undefined);
  c.send({ t: 'lootOpen', id: mob.id }).send({ t: 'lootTake', id: mob.id, i: 'all' }); assert.equal(c.of('lootList').length, 0); assert.equal(noItem(c).filter((x) => x.item === material).length, 0);
  a.send({ t: 'lootOpen', id: mob.id }); const l = a.last('lootList'); assert.deepEqual(l.items.map((x) => [x.i, x.item, x.qty]), [[0, material, 4], [1, hammer, 1]]); assert.equal(l.gold, 5);
  for (const i of [-1, 2, '0', NaN, null, 1.5, '__proto__', undefined]) a.send({ t: 'lootTake', id: mob.id, i }); assert.equal(a.count(material), 0);
  a.send({ t: 'lootTake', id: mob.id, i: 0 }).send({ t: 'lootTake', id: mob.id, i: 0 }); assert.equal(a.count(material), 4); a.send({ t: 'lootTake', id: mob.id, i: 'gold' }).send({ t: 'lootTake', id: mob.id, i: 'gold' }); assert.equal(a.p.gold, 5);
  a.p.inventory.forEach((x, i) => { if (!x) a.p.inventory[i] = { item: material, qty: max }; }); a.send({ t: 'lootTake', id: mob.id, i: 'all' }); assert.match(a.err(), /пълна/); assert.equal(a.count(hammer), 0); a.p.inventory[3] = null;
  const at = [a.p.x, a.p.z]; a.at(mob.x + 30, mob.z).send({ t: 'lootTake', id: mob.id, i: 'all' }); assert.match(a.err(), /далеч/); a.at(...at); run(30000); assert.ok(world.entities.has(mob.id), 'трупът чака');
  a.send({ t: 'lootTake', id: mob.id, i: 'all' }).send({ t: 'lootTake', id: mob.id, i: 'all' }); assert.equal(a.count(hammer), 1); assert.equal(a.last('lootClose').id, mob.id); run(200); assert.equal(flag(a), false);
  b.send({ t: 'lootTake', id: mob.id, i: 'all' }); assert.equal(b.p.gold, 5); assert.equal(b.count(material), 4); run(6000); assert.ok(!world.entities.has(mob.id), 'обраният труп изчезва');
});

/** Двама в дружина, един до друг, с отворена размяна. */
function traders() {
  const s = setup(), a = s.client().enter('igrach1', 'Кубрат'), b = s.client().enter('igrach2', 'Тервел'); a.send({ t: 'party', op: 'invite', name: 'Тервел' }); b.send({ t: 'party', op: 'accept' });
  a.at(wild.x, wild.z).empty(); b.at(wild.x + 2, wild.z).empty(); a.give(material, 10).give(hammer, 1); b.give('saddle_horse', 1); a.p.gold = 100; b.p.gold = 50;
  const T = (c, op, m = {}) => c.send({ t: 'trade', op, ...m }), open = () => { s.run(8000); T(a, 'ask', { id: b.p.id }); T(b, 'yes'); assert.ok(a.p.trade && a.p.trade === b.p.trade, a.err() + ' ' + b.err()); };
  const intact = (why) => { assert.equal(census(s.world, material), 10, why); assert.equal(census(s.world, hammer), 1, why); assert.equal(census(s.world, 'saddle_horse'), 1, why); assert.equal(goldOf(s.world), 150, why); };
  return { ...s, a, b, T, open, intact };
}
test('размяна: атомарна, веднъж и само с потвърждение на видяното', () => {
  const { a, b, T, open, intact, run, client } = traders(), c = client().enter('igrach3', 'Омуртаг'); c.empty().at(wild.x + 1, wild.z).p.gold = 0;
  T(a, 'ask', { id: c.p.id }); assert.match(a.err(), /дружина/); for (const id of [a.p.id, 'x', null, '__proto__']) T(a, 'ask', { id }); T(b, 'yes'); assert.ok(!b.p.trade);
  T(a, 'ask', { id: b.p.id }); assert.deepEqual([b.last('tradeAsk').from, b.last('tradeAsk').id], ['Кубрат', a.p.id]); T(b, 'no'); T(b, 'yes'); assert.ok(!b.p.trade); open();
  for (const m of [{ slot: 8, inv: 0 }, { slot: 0, inv: 5 }, { slot: 0, inv: 0, qty: 11 }, { slot: 0, inv: 0, qty: -1 }, { slot: 0, inv: 0, qty: 1.5 }, { slot: '0', inv: 0 }, { slot: 0, inv: 'x' }]) T(a, 'put', m); assert.ok(a.p.trade.side.get(a.p).items.every((x) => !x));
  for (const g of [-5, 101, 1.5, NaN, '5']) T(a, 'gold', { gold: g }); assert.equal(a.p.trade.side.get(a.p).gold, 0);
  T(a, 'put', { slot: 0, inv: 0, qty: 7 }); T(a, 'put', { slot: 1, inv: 0, qty: 7 }); assert.deepEqual(a.last('trade').mine.items.filter(Boolean), [{ inv: 0, item: material, qty: 7 }], 'една клетка не се предлага два пъти'); T(a, 'gold', { gold: 30 });
  assert.deepEqual(b.last('trade').theirs.items.filter(Boolean), [{ item: material, qty: 7 }]); T(b, 'ok'); assert.match(b.err(), /промени/); assert.equal(b.last('trade').mine.ok, false);
  run(1000); T(b, 'ok'); assert.equal(a.last('trade').theirs.ok, true); T(a, 'put', { slot: 2, inv: 1 }); assert.equal(b.last('trade').mine.ok, false, 'промяна сваля потвържденията'); T(a, 'ok'); assert.ok(a.p.trade); T(b, 'put', { slot: 0, inv: 0 }); run(1000);
  intact('преди края'); T(a, 'ok'); T(b, 'ok'); T(a, 'ok'); T(b, 'ok'); assert.equal(a.last('tradeEnd').done, true); assert.equal(b.last('tradeEnd').done, true); intact('след края');
  assert.equal(b.count(material), 7); assert.equal(b.count(hammer), 1); assert.equal(a.count('saddle_horse'), 1); assert.equal(a.count(material), 3); assert.deepEqual([a.p.gold, b.p.gold], [70, 80]); assert.ok(!a.p.trade && !b.p.trade);
});
test('размяна: прекъсване, смърт, продажба, местене, раздяла и пълна раница не множат', () => {
  const cases = {
    връзка: ({ a }) => a.close(), изход: ({ b }) => b.send({ t: 'leave' }), отказ: ({ b, T }) => T(b, 'cancel'), телепорт: ({ b }) => b.at(wild.x + 40, wild.z),
    смърт: ({ a, world }) => world.combat.kill(a.p, a.p), бой: ({ a, clock }) => { a.p.combatUntil = clock.t + 5000; }, раздяла: ({ b }) => b.send({ t: 'party', op: 'leave' }),
  };
  for (const [why, fn] of Object.entries(cases)) {
    const s = traders(), { a, b, T, open, intact, run } = s; open(); T(a, 'put', { slot: 0, inv: 0 }); T(a, 'put', { slot: 1, inv: 1 }); T(a, 'gold', { gold: 100 }); T(b, 'put', { slot: 0, inv: 0 }); run(1000); T(a, 'ok'); fn(s); T(b, 'ok');
    const left = [a.p, b.p].filter((p) => s.world.players.has(p.id)); if (left.length === 2) intact(why); run(1000); T(b, 'ok'); T(a, 'ok'); assert.ok(!a.p.trade && !b.p.trade, why); if (left.length === 2) intact(why); else { assert.equal(b.p.inventory.concat(a.p.inventory).filter((x) => x?.item === material).reduce((n, x) => n + x.qty, 0), 10); assert.equal(a.p.gold + b.p.gold, 150); }
  }
  // предложеното се мести, хвърля, харчи
  const s = traders(), { a, b, T, open, intact, run } = s; open(); T(a, 'put', { slot: 0, inv: 0 }); T(b, 'put', { slot: 0, inv: 0 }); run(1000); T(b, 'ok');
  a.send({ t: 'moveItem', from: 0, to: 9 }); assert.equal(a.last('trade').mine.items[0], null); assert.equal(b.last('trade').mine.ok, false); T(a, 'put', { slot: 0, inv: 9, qty: 10 }); run(1000); T(b, 'ok');
  a.send({ t: 'moveItem', from: 9, to: 2, qty: 4 }); assert.equal(a.last('trade').mine.items[0], null); T(a, 'gold', { gold: 100 }); a.p.gold = 60; b.p.gold = 90; run(1500); assert.equal(a.last('trade').mine.gold, 60); intact('местене');
  a.send({ t: 'moveItem', from: 0, to: 0 }); T(a, 'put', { slot: 0, inv: 9 }); T(a, 'put', { slot: 1, inv: 2 }); run(1000); T(b, 'ok'); a.send({ t: 'dropItem', inv: 2, qty: 4 }); T(a, 'ok'); assert.ok(b.p.trade, 'не се изпълнява'); assert.equal(b.count(material), 0); a.p.inventory[2] = { item: material, qty: 4 };
  // продажба на предложеното
  const v = Object.values(NPCS).find((n) => n.vendor?.length), e = a.npc(v.id); b.at(e.x + 2, e.z); open(); const sold = a.p.inventory.findIndex((x) => x?.item === material); T(a, 'put', { slot: 0, inv: sold }); const n = a.p.inventory[sold].qty; run(1000); T(b, 'ok'); a.send({ t: 'vendor', npc: e.id, op: 'sell', inv: sold, qty: 1 }); T(a, 'ok'); assert.equal(b.count(material), 0); assert.equal(census(s.world, material), 9); assert.ok(n >= 1); T(a, 'cancel');
  // пълна раница при другия
  a.at(wild.x, wild.z); b.at(wild.x + 2, wild.z); open(); b.p.inventory.forEach((x, i) => { if (!x) b.p.inventory[i] = { item: hammer, qty: 1 }; }); const h = census(s.world, hammer), m = census(s.world, material); T(a, 'put', { slot: 0, inv: a.p.inventory.findIndex((x) => x?.item === material) }); T(a, 'gold', { gold: 10 }); run(1000); const g = [a.p.gold, b.p.gold]; T(b, 'ok'); T(a, 'ok');
  assert.match(a.last('toast').text, /няма място/); assert.deepEqual([a.p.gold, b.p.gold], g); assert.equal(b.count(material), 0); assert.equal(census(s.world, material), m); assert.equal(census(s.world, hammer), h);
});

test('поръка за съпровождане: напредък за близката дружина, нов опит от даващия', () => {
  const { client, world } = setup(), a = client().enter('igrach1', 'Кубрат'), b = client().enter('igrach2', 'Тервел'), c = client().enter('igrach3', 'Омуртаг'), calls = [], base = Object.values(QUESTS).find((q) => !q.spine && !q.rod && q.fresh !== false && !(q.requires || []).some((r) => !QUESTS[r].spine) && !q.kin && q.level <= 1);
  a.send({ t: 'party', op: 'invite', name: 'Тервел' }); b.send({ t: 'party', op: 'accept' }); const old = base.objectives, start = world.ai.startEscort; base.objectives = [{ kind: 'escort', npc: base.giver, mob: 'gligan', from: 'pliska', to: 'altar_madara', ambush: [] }];
  try {
    world.ai.startEscort = (p, id, o) => { calls.push([p.name, id, o.kind]); world.add({ id: world.newId(), kind: 'mob', mob: 'gligan', def: MOBS.gligan, name: 'x', x: p.x, y: p.y, z: p.z, yaw: 0, hp: 5, maxHp: 5, level: 1, auras: [], dead: false, escort: id, owner: p.id }); };
    for (const q of [c, b, a]) { q.npc(base.giver); q.send({ t: 'quest', op: 'accept', id: base.id }); } assert.equal(calls.length, 3); a.send({ t: 'quest', op: 'escort', id: base.id }); assert.equal(calls.length, 3); assert.match(a.err(), /вече върви/);
    for (const e of [...world.entities.values()]) if (e.escort && e.owner === a.p.id) world.remove(e.id); world.escortDone(a.p, base.id, false); assert.equal(a.p.quests.active[0].progress[0], 0); assert.match(a.last('toast').text, /не стигна/); a.send({ t: 'quest', op: 'escort', id: base.id }); assert.equal(calls.length, 4);
    a.at(wild.x, wild.z).send({ t: 'quest', op: 'escort', id: base.id }); b.at(wild.x + 5, wild.z); c.at(wild.x + 5, wild.z); world.escortDone(a.p, base.id, true); assert.ok(a.p.quests.active[0].ready); assert.ok(b.p.quests.active[0].ready); assert.equal(c.p.quests.active[0].ready, false, 'чужд не получава');
    for (const id of [null, 'x', '__proto__']) { world.escortDone(a.p, id, true); a.send({ t: 'quest', op: 'escort', id }); }
  } finally { base.objectives = old; world.ai.startEscort = start; }
});

test('изиграно докрай хоро дава сила на участниците, и без дружина; трае през смърт и рестарт', () => {
  assert.ok(AURAS.horo_blessing, 'content: липсва аурата horo_blessing');
  const { run, client, game, storage, world } = setup(), a = client().enter('igrach1', 'Кубрат').at(wild.x, wild.z), b = client().enter('igrach2', 'Тервел').at(wild.x + 3, wild.z), has = (p) => p.auras.find((x) => x.aura === 'horo_blessing'), dance = (...l) => l.forEach((q) => q.send({ t: 'emote', id: 'dance' })); const hp = a.p.maxHp, pw = a.p.stats.power; a.p.discovered.add('pliska'); // да не вдигне ниво от откриването, когато се съживи там
  dance(a); run(61500); assert.ok(!a.p.horo && has(a.p), 'и сам получава сила'); world.combat.removeAura(a.p, 'horo_blessing'); dance(a); run(5000); dance(b); run(20000); b.send({ t: 'emote', id: 'wave' }); run(37000); assert.ok(!a.p.horo && has(a.p) && !has(b.p), 'който го прекъсне, няма; останалият сам има'); world.combat.removeAura(a.p, 'horo_blessing');
  dance(a); run(4000); dance(b); run(53000); assert.ok(!has(a.p) && !has(b.p), 'преди края няма'); run(4500); assert.ok(has(a.p) && !has(b.p)); run(4000); assert.ok(has(b.p) && !b.p.horo);
  assert.equal(a.p.maxHp, Math.round(hp * 1.1)); assert.ok(Math.abs(a.p.stats.power - pw * 1.1) < 0.01); assert.ok(has(a.p).until - world.now > 29 * 60e3); a.send({ t: 'emote', id: 'wave' });
  run(300e3); world.combat.kill(a.p, a.p); run(2500); a.send({ t: 'respawn' }); assert.ok(has(a.p)); assert.equal(a.p.maxHp, Math.round(hp * 1.1)); game.save();
  const s2 = setup(storage), c = s2.client(); c.send({ t: 'auth', mode: 'login', user: 'igrach1', pass: 'tri-dumi-tuk1' }).send({ t: 'enter', charId: a.p.charId }); const w = c.last('welcome'), left = w.you.auras.find((x) => x.aura === 'horo_blessing').until - w.time; assert.ok(left > 20 * 60e3 && left < 26 * 60e3); assert.equal(w.you.maxHp, Math.round(hp * 1.1));
  s2.run(left + 1500); assert.equal([...s2.world.players.values()][0].maxHp, hp, 'и свършва');
});

test('гмуркане: до дъното, с дъх, без телепорт до повърхността', () => {
  const { client, run, world } = setup(), a = client().enter('igrach1', 'Кубрат'); let sea = null;
  for (let r = 0; !sea && r < 340; r += 10) for (let k = 0; !sea && k < 6.28; k += 0.2) { const x = POIS.odesos.x + Math.sin(k) * r, z = POIS.odesos.z + Math.cos(k) * r; if (inBounds(x, z) && W.waterAt(x, z) - heightAt(x, z) > 5) sea = { x, z }; } assert.ok(sea);
  const top = W.waterAt(sea.x, sea.z) - 1.25, bottom = heightAt(sea.x, sea.z), go = (y, anim = 'dive') => { a.send({ t: 'move', x: sea.x, y, z: sea.z, yaw: 0, anim }); }; world.place(a.p, sea.x, top, sea.z); run(300); a.clear(); let y = top;
  while (y > bottom + 0.2) { y = Math.max(bottom + 0.1, y - 0.3); go(y); run(100); } assert.equal(a.last('correct'), undefined, 'честното гмуркане минава'); assert.equal(a.p.anim, 'dive'); assert.ok(Math.abs(a.p.y - y) < 0.01); go(bottom - 1); assert.ok(a.p.y >= bottom);
  go(bottom + 0.1); run(1000); go(top, 'swim'); assert.ok(a.last('correct')); assert.ok(a.p.y < top - 1, 'от дъното не се диша'); go(a.p.y); a.clear();
  a.p.mortal = true; const until = BREATH_MS; run(until); assert.equal(a.of('self').findLast((m) => 'breath' in m).breath, 0); const hp = a.p.hp; run(2000); assert.ok(hp - a.p.hp > a.p.maxHp * 0.07 && hp - a.p.hp < a.p.maxHp * 0.14, 'дави се ' + (hp - a.p.hp));
  y = a.p.y; a.clear(); while (y < top) { y = Math.min(top, y + 0.3); go(y, y < top ? 'dive' : 'swim'); run(100); } assert.equal(a.last('correct'), undefined); run(6000); assert.equal(a.of('self').findLast((m) => 'breath' in m).breath, 1); go(top, 'dive'); assert.equal(a.p.anim, 'swim');
});

test('двубой: в дружина, отброяване, 1 живот вместо смърт, предаване и бягство', () => {
  const { a, b, run, world } = traders(), D = (c, op, m = {}) => c.send({ t: 'duel', op, ...m }), start = () => { run(8000); D(a, 'ask', { id: b.p.id }); D(b, 'yes'); assert.ok(a.p.duel && a.p.duel === b.p.duel, a.err() + ' ' + b.err()); };
  for (const id of [a.p.id, 'x', null, '__proto__']) D(a, 'ask', { id }); D(b, 'yes'); assert.ok(!b.p.duel);
  assert.equal(world.combat.canAttack(a.p, b.p), false); start(); assert.equal(b.last('duel').with.id, a.p.id);
  assert.equal(world.combat.canAttack(a.p, b.p), false, 'преди началото'); run(3200); assert.ok(world.combat.canAttack(a.p, b.p) && world.combat.canAttack(b.p, a.p)); assert.equal(world.combat.canHelp(a.p, b.p), false);
  const gold = b.p.gold; world.combat.dealDamage(a.p, b.p, 1e6, { crit: false, noMods: true }); assert.ok(!b.p.dead && b.p.hp >= 1); run(700);
  assert.ok(!a.p.duel && !b.p.duel); assert.equal(a.last('duelEnd').won, true); assert.equal(b.last('duelEnd').won, false); assert.equal(b.p.gold, gold); assert.equal(world.combat.canAttack(a.p, b.p), false); assert.ok(a.p.combatUntil <= world.now);
  start(); run(3200); D(b, 'stop'); assert.equal(a.last('duelEnd').won, true);
  start(); D(b, 'stop'); assert.equal(a.last('duelEnd').won, null, 'преди началото няма победител');
  start(); run(3200); b.at(wild.x + 80, wild.z); run(7000); assert.equal(b.last('duelEnd').won, false, 'избяга'); b.at(wild.x + 2, wild.z);
  start(); run(3200); b.p.god = false; world.combat.dealDamage(null, b.p, 1e6, { noMods: true }); run(700); assert.equal(a.p.duel, null);
});

test('странноприемници: стопанинът прави дом, „Път към дома“ връща вътре, пази се в записа', async () => {
  const { INNS, innAt, POIS, CITIES } = await import('../shared/world.js'); assert.equal(INNS.length, CITIES.length);
  const { run, client, game, storage, world } = setup(), a = client().enter('gost1', 'Гостян'); assert.equal(a.p.bar[9], 'home'); assert.equal(a.p.home, 'ongal');
  const inn = INNS.find((n) => n.city === 'odesos'), keeper = [...world.entities.values()].find((e) => e.kind === 'npc' && e.def.role === 'inn' && e.def.city === 'odesos'); assert.equal(innAt(keeper.x, keeper.z), inn);
  a.send({ t: 'bind', npc: keeper.id }); assert.equal(a.p.home, 'ongal', 'отдалеч не става'); a.at(inn.spot.x, inn.spot.z); a.send({ t: 'bind', npc: keeper.id }); assert.equal(a.p.home, 'odesos');
  a.send({ t: 'seen', d: 'AbC123_-' }); a.send({ t: 'seen', d: '<script>' }); a.send({ t: 'seen', d: 'A'.repeat(5000) }); // разкритото от картата се пази в героя
  a.at(wild.x, wild.z); a.send({ t: 'cast', ability: 'home' }); assert.ok(a.p.cast); run(3000); a.p.x += 2; run(500); assert.equal(a.p.cast, null, 'движението прекъсва'); assert.ok(!(a.p.cooldowns.home > world.now));
  a.send({ t: 'cast', ability: 'home' }); run(6500); assert.equal(innAt(a.p.x, a.p.z), inn); assert.ok(a.p.cooldowns.home > world.now + 500e3);
  game.save(); const c = setup(storage).client(); c.send({ t: 'auth', mode: 'login', user: 'gost1', pass: 'tri-dumi-tuk1' }).send({ t: 'enter', charId: a.p.charId }); assert.equal(c.last('welcome').you.bind.city, 'odesos'); assert.equal(c.last('welcome').you.seen, 'AbC123_-');
  const city = (n) => POIS[n.city]; for (const n of INNS) assert.ok(Math.hypot(n.x - city(n).x, n.z - city(n).z) < city(n).radius);
});

test('конска поща: вози по пътя между всички градове, никой не я закача, слиза в града', async () => {
  const { CITIES, heightAt, isSea } = await import('../shared/world.js'), { rideRoute, ridePose, RIDE_SPEED } = await import('../shared/ride.js'); assert.equal(RIDE_SPEED, SPEED.mount * 3);
  for (const x of CITIES) for (const y of CITIES) if (x !== y) { const R = rideRoute({ from: x.id, to: y.id, x: x.x + 10, z: x.z, t0: 0 }); assert.ok(R && R.total > 300 && R.ms < 480e3, `${x.id} → ${y.id}`); }
  { const R = rideRoute({ from: 'pliska', to: 'serdika', x: POIS.pliska.x + 10, z: POIS.pliska.z, t0: 0 }); let o = ridePose(R, 0); for (let t = 50; t <= R.ms; t += 50) { const q = ridePose(R, t), d = Math.hypot(q.x - o.x, q.z - o.z); assert.ok(d < 2.9, 'без скокове'); assert.ok(Math.abs(q.y - o.y) < 3, 'без пропадане'); o = q; } }
  const { run, client, game, storage, world } = setup(), a = client().enter('pytnik1', 'Пътник'); a.p.visited.push('odesos'); a.p.gold = 500;
  const g = [...world.entities.values()].find((e) => e.kind === 'npc' && e.def.role === 'travel' && e.def.city === 'pliska'); a.at(g.x + 1, g.z); a.send({ t: 'travel', npc: g.id, to: 'odesos' }); assert.ok(a.p.ride && a.p.mounted);
  const x0 = a.p.x, z0 = a.p.z; run(9000); assert.ok(Math.hypot(a.p.x - x0, a.p.z - z0) > 80); a.send({ t: 'attack', on: true }); a.send({ t: 'mount', on: false }); a.send({ t: 'move', x: x0, y: 0, z: z0, yaw: 0, anim: 'run' }); assert.ok(a.p.ride && Math.hypot(a.p.x - x0, a.p.z - z0) > 80);
  const mob = { kind: 'mob', id: 'x', def: {} }; assert.equal(world.combat.canAttack(mob, a.p), false);
  game.save(); const saved = [...setup(storage).game.world.entities.values()].length; assert.ok(saved); run(150e3); assert.equal(a.p.ride, null); assert.equal(a.p.mounted, false); const o = CITIES.find((c) => c.id === 'odesos'); assert.ok(Math.hypot(a.p.x - o.x, a.p.z - o.z) < o.radius * 0.5);
});

test('разбойници: един на десет платени пътя, взимат десета част от златото, коляската спира и пак тръгва', async () => {
  const { ridePose, ROB } = await import('../shared/ride.js'); assert.equal(ROB.chance, 0.1); assert.equal(ROB.share, 0.1);
  const go = (chance, gold) => { const s = setup(memory(), { chance: () => chance }), a = s.client().enter('pytnik1', 'Пътник'); a.p.visited.push('odesos'); a.p.gold = gold;
    const g = [...s.world.entities.values()].find((e) => e.kind === 'npc' && e.def.role === 'travel' && e.def.city === 'pliska'); a.at(g.x + 1, g.z); a.send({ t: 'travel', npc: g.id, to: 'odesos' }); return { s, a, left: a.p.gold }; };
  assert.ok(!go(0.1, 5000).a.p.ride.rob, 'на границата вече няма');
  const { s, a, left } = go(0.05, 5000), R = a.p.rideR; assert.ok(a.p.ride.rob > 0); const q = ridePose(R, R.rob + ROB.brake + 100); assert.ok(!inSafeZone(q.x, q.z)); assert.equal(q.speed, 0);
  let o = ridePose(R, 0); for (let t = 50; t <= R.ms; t += 50) { const n = ridePose(R, t); assert.ok(Math.hypot(n.x - o.x, n.z - o.z) < 2.9, 'без скокове'); o = n; } assert.ok(o.done || ridePose(R, R.ms).done);
  s.run(400 + R.rob + ROB.brake + 1000); assert.equal(a.p.gold, left); assert.ok(JSON.stringify(a.log).includes('"robbers"'), 'клиентът вижда разбойниците');
  s.run(ROB.take); assert.equal(a.p.gold, left - Math.floor(left / 10)); s.run(R.ms); assert.equal(a.p.ride, null); assert.equal(a.p.gold, left - Math.floor(left / 10), 'само веднъж');
});

test('хора: първият избира, другите играят неговото; всеки път е различно', async () => {
  const { HOROS, horoBeat, beatSec } = await import('../shared/horo.js'), { run, client } = setup(), a = client(), b = client(); a.enter('horo1', 'Първан').at(wild.x, wild.z); b.enter('horo2', 'Вторан').at(wild.x + 3, wild.z);
  const seen = new Set(), leave = (c) => { if (c.p.horo) c.send({ t: 'move', x: c.p.x, y: c.p.y, z: c.p.z, yaw: 0, anim: 'run' }); }; let last = -1;
  for (let i = 0; i < 60; i++) { a.send({ t: 'emote', id: 'dance' }); b.send({ t: 'emote', id: 'dance' }); const k = a.p.horo.kind; assert.notEqual(k, last); assert.equal(b.p.horo.kind, k); assert.equal(b.p.horo.t0, a.p.horo.t0); last = k; seen.add(k); run(600); leave(a); leave(b); assert.equal(a.p.horo, null); run(1000); }
  assert.equal(seen.size, HOROS.length);
  for (const [kind, H] of HOROS.entries()) { assert.equal(H.steps.length % H.bar.length, 0); for (let t = 0.25; t < H.steps.length * 3; t++) { const q = horoBeat({ kind, t0: 0 }, beatSec(H, t) * 1000); assert.ok(Math.abs(q.phrase * H.steps.length + q.beat + q.k - t) < 1e-6); } }
});

test('дружината не дели опита, а дава отгоре', async () => {
  const { partyXp, mobXp } = await import('../shared/formulas.js'); assert.deepEqual([1, 2, 5].map((n) => +partyXp(n).toFixed(2)), [1, 1.1, 1.4]);
  const { client, run, world } = setup(), a = client(), b = client(), c = client(); a.enter('igrach1', 'Аспар'); b.enter('igrach2', 'Бояр'); c.enter('igrach3', 'Цвета');
  const def = MOBS.ongal_gligan, mob = { mob: 'ongal_gligan', def, level: 1, x: a.p.x, y: a.p.y, z: a.p.z }, full = mobXp(def.xp, 1, 1), got = (q) => { const x = q.p.xp; return () => q.p.xp - x; };
  let g = [a, b, c].map(got); world.onMobKilled({ ...mob, id: 'm1' }, [a.p, b.p]); assert.deepEqual(g.map((f) => f()), [full, full, 0], 'непознати: всеки своето');
  a.send({ t: 'party', op: 'invite', name: b.p.name }); run(100); b.send({ t: 'party', op: 'accept' }); run(100); assert.ok(world.sameParty(a.p, b.p));
  g = [a, b, c].map(got); world.onMobKilled({ ...mob, id: 'm2' }, [a.p, b.p, c.p]); const up = Math.round(full * 1.1); assert.deepEqual(g.map((f) => f()), [up, up, full]);
});

test('Z прибира оръжието: вижда се от другите, боят го вади', () => {
  const { run, client, world } = setup(), a = client().enter('nozh1', 'Ножан'), b = client().enter('nozh2', 'Видьо'); b.at(a.p.x + 2, a.p.z); run(500);
  if (!a.p.equipment.weapon) a.p.equipment.weapon = { item: Object.values(ITEMS).find((i) => i.slot === 'weapon').id, qty: 1 };
  a.p.combatUntil = 0; b.clear(); a.send({ t: 'sheathe', on: true }); run(300); assert.equal(a.p.sheathed, true);
  assert.ok(b.of('snap').some((s) => s.upd.some((e) => e.id === a.p.id && e.sheathed === true)), 'другият го вижда');
  a.p.combatUntil = world.now + 3000; run(200); assert.equal(a.p.sheathed, false); a.send({ t: 'sheathe', on: true }); assert.equal(a.p.sheathed, false, 'в бой не се прибира');
  a.p.combatUntil = 0; a.p.equipment.weapon = null; a.send({ t: 'sheathe', on: true }); assert.ok(!a.p.sheathed, 'без оръжие няма какво');
});

test('моделите за фоновата нишка идват с пълен адрес на three и не внасят света', async () => {
  const { startServer } = await import('../server/index.js'), fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'z681-w-')), srv = await startServer({ port: 0, host: '127.0.0.1', saveDir: dir });
  try {
    const seen = new Set(), todo = ['/js/render/models-worker.js'];
    while (todo.length) {
      const u = todo.pop(); if (seen.has(u)) continue; seen.add(u); if (u.startsWith('/vendor/')) continue;
      assert.match(u, /^\/js\/render\/models-|^\/shared\//); assert.notEqual(u, '/shared/world.js');
      const r = await fetch(`http://127.0.0.1:${srv.port}${u}`); assert.equal(r.status, 200, u); const s = await r.text();
      for (const [, f] of s.matchAll(/^import[^'"]*['"]([^'"]+)['"]/gm)) { assert.match(f, /^[./]/, `${u}: ${f} не се намира в Worker`); todo.push(new URL(f, 'http://x' + u).pathname); }
    }
    assert.ok([...seen].some((u) => u.startsWith('/vendor/three/')));
  } finally { await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('най-много три поръки наведнъж от един град, а умрелият се събужда в най-близкия град', () => {
  const { client, run, world, game } = setup(), a = client().enter('nov681', 'Радан'); const G = game.G || game;
  if (G.offersOf) for (const city of new Set(Object.values(NPCS).map((n) => n.city))) { let n = 0; for (const x of Object.values(NPCS)) if (x.city === city) n += G.offersOf(a.p, x.id).length; assert.ok(n <= 3, `${city}: ${n}`); }
  const c = Object.values(POIS).find((p) => p.kind === 'city' && !a.p.visited.includes(p.id)); a.at(c.x + c.radius + 60, c.z); world.combat.dealDamage(a.p, a.p, 1e9, { noMods: true }); run(2300); assert.ok(a.p.dead); a.send({ t: 'respawn' }); run(300);
  assert.ok(!a.p.dead && Math.hypot(a.p.x - c.x, a.p.z - c.z) < c.radius, c.id);
});

test('летене: само админ, с граница на скоростта, без падане; изключването сваля на земята', () => {
  const { game, client, clock } = setup(), g = client(); g.enter('gost2', 'Пешачка'); g.send({ t: 'admin', op: 'fly', on: true }); assert.ok(!g.p.fly, 'гост не лети');
  const log = [], c = game.connect((o) => log.push(JSON.parse(JSON.stringify(o))), { ip: 'fly', admin: true }); c.receive({ t: 'auth', mode: 'register', user: 'letach', pass: 'tri-dumi-tuk1' }); c.receive({ t: 'createChar', name: 'Летец', race: 'bulgar', classId: 'warrior', look: {} });
  c.receive({ t: 'enter', charId: log.findLast((m) => m.t === 'chars').chars[0].id }); const p = [...game.world.players.values()].find((q) => q.name === 'Летец'), hp = p.hp;
  const go = (dx, y) => { game.tick(); c.receive({ t: 'move', x: p.x + dx, y, z: p.z, yaw: 0, anim: 'idle' }); };
  go(0, p.y); c.receive({ t: 'admin', op: 'fly', on: true }); assert.equal(p.fly, true); const x0 = p.x; go(1, 300); assert.equal(p.y, 300, 'качва се'); assert.ok(Math.abs(p.x - x0 - 1) < 0.01);
  const x1 = p.x; go(900, 300); assert.equal(p.x, x1, 'не прескача картата'); go(0, 5000); assert.ok(p.y <= 900);
  c.receive({ t: 'admin', op: 'fly', on: false }); assert.equal(p.fly, false); assert.ok(p.y < 200, 'на земята е'); assert.equal(p.hp, hp, 'без щета от падане');
});

test('пробни играчи: само админ, влизат един по един, вървят и не остават в записа', () => {
  const st = memory(), tests = [], { game, client, run, clock } = setup(st, { onTest: (o) => tests.push(o) }), g = client(); g.enter('gost3', 'Зрителка'); g.send({ t: 'admin', op: 'bots', n: 7 }); run(3000); assert.equal(game.bots(), 0, 'гост не може');
  const log = [], c = game.connect((o) => log.push(JSON.parse(JSON.stringify(o))), { ip: 'botadm', admin: true }); c.receive({ t: 'auth', mode: 'register', user: 'domakinya', pass: 'tri-dumi-tuk1' }); c.receive({ t: 'createChar', name: 'Домакиня', race: 'bulgar', classId: 'warrior', look: {} });
  c.receive({ t: 'enter', charId: log.findLast((m) => m.t === 'chars').chars[0].id }); c.receive({ t: 'admin', op: 'bots', n: 51 }); run(2000); assert.equal(game.bots(), 0);
  c.receive({ t: 'admin', op: 'bots', n: 7 }); run(1500); assert.ok(game.bots() >= 1 && game.bots() < 4, 'един по един'); run(9000); assert.equal(game.bots(), 7);
  const bots = () => [...game.world.players.values()].filter((p) => p.bot), was = bots().map((p) => [p.x, p.z]); assert.equal(new Set(bots().map((p) => p.name)).size, 7);
  run(8000); assert.ok(bots().filter((p, i) => Math.hypot(p.x - was[i][0], p.z - was[i][1]) > 1).length >= 4, 'вървят'); assert.ok(log.some((m) => m.t === 'snap' && m.add.some((e) => bots().some((b) => b.id === e.id))), 'виждат се');
  game.save(); const d = JSON.parse(st.json); assert.deepEqual(d.chars.map((x) => x.name).sort(), ['Домакиня', 'Зрителка']); assert.equal(d.accounts.length, 2); assert.ok(!/"bot/.test(st.json), 'няма ги в записа'); assert.ok(![...game.world.entities.values()].some((e) => e.kind === 'grave' && String(e.owner).startsWith('bot')));
  c.receive({ t: 'admin', op: 'bots', n: 0 }); assert.equal(game.bots(), 0); assert.equal(game.world.players.size, 2);
  c.receive({ t: 'admin', op: 'bots', n: 7 }); run(10000); assert.equal(game.bots(), 7); clock.t += 15 * 60e3; run(500); assert.equal(game.bots(), 0, 'отиват си сами'); assert.equal(tests.length, 14); assert.ok(tests[0].meters > 5 && tests[0].seconds > 5); assert.equal(tests.reduce((q, t) => q + t.back, 0), 0, 'сървърът не ги връща'); game.save(); assert.ok(!/"bot/.test(st.json));
});

test('живият кръг: общият такт пази всички наблизо, и в бой; без такт няма сила', async () => {
  const { hitAt, nearHit, kragCap, HOROS } = await import('../shared/horo.js'), { run, client, clock, world } = setup(), L = ['Първан', 'Вторан', 'Третан'].map((n, i) => client().enter('krag' + i, n).at(wild.x + i, wild.z)), out = client().enter('krag9', 'Гледан').at(wild.x + 6, wild.z), far = client().enter('krag8', 'Далечко').at(wild.x + 60, wild.z);
  for (const H of HOROS) for (const b of H.hit) assert.match(H.steps[b].act, /stamp|kick|jump/);
  const krag = (c) => c.p.auras.find((a) => a.aura === 'horo_krag')?.stacks || 0, mods = (c) => world.combat.modsOf(c.p).damageTaken, sent = new Set();
  const beat = (ms, who, off = 0) => { for (let t = 0; t < ms; t += 50) { run(50); const R = L[0].p.horo; if (!R) continue; const q = nearHit(R, clock.t - off); if (q.off >= 0 && q.off < 50 && !sent.has(R.t0 + '/' + q.i)) { sent.add(R.t0 + '/' + q.i); for (const c of who) c.send({ t: 'horoHit', at: clock.t }); } } };
  for (const c of L) c.send({ t: 'emote', id: 'dance' }); assert.equal(L[2].p.ring, L[0].p.ring); beat(20000, []); assert.equal(krag(out), 0, 'само стоене в кръга не дава сила');
  beat(30000, L.slice(0, 2)); assert.equal(krag(out), kragCap(2), 'двама пазят такта, третият не пречи'); beat(30000, L); assert.equal(krag(out), kragCap(3)); assert.equal(krag(L[0]), kragCap(3)); assert.equal(krag(far), 0); assert.ok(Math.abs(mods(out) - 0.98 ** kragCap(3)) < 1e-9);
  L[0].p.combatUntil = clock.t + 8000; beat(6000, L); assert.ok(L[0].p.horo, 'който пази такта, не изпада от боя'); out.p.combatUntil = clock.t + 5000; out.send({ t: 'emote', id: 'dance' }); assert.equal(out.p.ring, L[0].p.ring, 'и в бой се хващаш в жив кръг'); far.p.combatUntil = clock.t + 5000; far.send({ t: 'emote', id: 'dance' }); assert.ok(!far.p.horo);
  L[1].send({ t: 'attack', on: true }); assert.equal(L[1].p.horo, null, 'който удря, пуска ръцете'); L[0].send({ t: 'horoHit', at: clock.t + 5000 }).send({ t: 'horoHit', at: 'x' }).send({ t: 'horoHit' });
  beat(25000, L, 400); assert.equal(krag(L[0]), 0, 'извън такта силата угасва');
});

test('нарушител: само админ спира чата му и сменя обидно име; спреният чат остава в записа, а дружината се чува', () => {
  const store = memory(), { game, client, world } = setup(store), a = client().enter('igrach1', 'Кубрат'), b = client().enter('igrach2', 'Тервел');
  b.send({ t: 'admin', op: 'quiet', id: a.p.id }); assert.match(b.err(), /домакина/); assert.ok(!a.p.session.account.quiet);
  b.p.session.admin = true; b.send({ t: 'admin', op: 'quiet', id: b.p.id }); assert.ok(!b.p.session.account.quiet, 'не себе си'); b.send({ t: 'admin', op: 'quiet', id: 'няма' }); assert.match(b.err(), /Няма такъв/);
  b.send({ t: 'admin', op: 'quiet', id: a.p.id }); a.send({ t: 'chat', ch: 'world', text: 'чува ли се' }); assert.match(a.err(), /спрян/); assert.ok(!b.of('chat').some((m) => m.text === 'чува ли се'));
  assert.equal(a.p.session.account.quiet, true); game.save(); assert.ok(store.load().accounts.some((x) => x.quiet === true));
  b.send({ t: 'admin', op: 'quiet', id: a.p.id }); a.send({ t: 'chat', ch: 'world', text: 'пак' }); assert.ok(b.of('chat').some((m) => m.text === 'пак'));
  b.send({ t: 'admin', op: 'rename', id: a.p.id }); assert.notEqual(a.p.name, 'Кубрат'); assert.ok(world.players.has(a.p.id)); const c = client().enter('igrach3', 'Кубрат'); assert.equal(c.p.name, 'Кубрат', 'старото име е свободно');
  b.send({ t: 'admin', op: 'ban', id: c.p.id }); const d = client(); d.send({ t: 'auth', mode: 'login', user: 'igrach3', pass: 'tri-dumi-tuk1' }); assert.match(d.err(), /спрян/);
  b.send({ t: 'admin', op: 'unban', name: 'igrach3' }); assert.ok(!JSON.stringify((game.save(), store.load().accounts)).includes('banned'));
});
