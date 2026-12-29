// Подземия: истинската игра в паметта. Влизане, копия, стени, бой до края, смърт, запис, изтичане, сила според броя.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../server/game/game.js';
import { MOBS, ITEMS, QUESTS } from '../shared/data/index.js';
import { DUNGEONS, DUNGEON_LIST, SLOTS, dungeonAt, dungeonCollider, dungeonOrigin } from '../shared/dungeons.js';
import { DUNGEON_GATES, heightAt, isWalkable } from '../shared/world.js';
import * as WORLD from '../shared/world.js';
import { addItem, countItem } from '../server/game/inventory.js';
import { DUNGEON_SCALE } from '../shared/data/mobs.js';
import { EMPTY_MS } from '../server/game/dungeon.js';
import { steer, walled } from '../server/game/dungeon-nav.js';

// докато данните ги няма: заместители със същите id
const LOOT = [{ item: Object.values(ITEMS).find((i) => i.quality === 2 && i.slot).id, chance: 1, min: 1, max: 1 }];
for (const d of DUNGEON_LIST) {
  const stub = (id, src, o) => { if (!MOBS[id]) MOBS[id] = { ...MOBS[src], id, name: id, level: d.level, count: 0, poi: undefined, offering: undefined, regions: [], dungeon: d.id, night: false, ...o }; };
  for (const k of d.packs) for (const id of k.mobs) stub(id, 'getski_mrtvets', {});
  for (const b of d.bosses) stub(b.mob, 'boss_lamya', { boss: true, abilities: [], loot: LOOT, range: 3 });
}

const memory = (json = null) => ({ json, load() { return this.json && JSON.parse(this.json); }, save(d) { this.json = JSON.stringify(d); }, hash: (p) => 'h:' + p, verify: (p, s) => s === 'h:' + p });
function setup(storage = memory()) {
  const clock = { t: 1_700_000_000_000 }, game = createGame({ storage, now: () => clock.t }), world = game.world; let n = 0;
  const run = (ms = 200, each) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; each?.(); game.tick(); } };
  const client = (name, level = 8, god = true) => {
    const c = { log: [] }, conn = game.connect((o) => c.log.push(JSON.parse(JSON.stringify(o))), { ip: 'ip' + n++, admin: true });
    c.send = (m) => { conn.receive(m); return c; }; c.close = () => conn.close();
    c.of = (t) => c.log.filter((m) => m.t === t); c.err = () => c.of('error').at(-1)?.msg; c.clear = () => { c.log.length = 0; return c; };
    c.events = (k) => c.of('ev').flatMap((m) => m.list).filter((e) => e.k === k);
    c.self = () => Object.assign({}, ...c.of('self')).dungeon;
    c.send({ t: 'auth', mode: 'register', user: 'user' + n, pass: 'tri-dumi-tuk1' });
    if (!c.of('authOk').length) c.send({ t: 'auth', mode: 'login', user: 'user' + n, pass: 'tri-dumi-tuk1' });
    if (!c.of('authOk')[0].chars.length) c.send({ t: 'createChar', name, race: 'bulgar', classId: 'warrior', look: {} });
    const id = (c.of('chars').at(-1) || c.of('authOk')[0]).chars[0].id; c.send({ t: 'enter', charId: id });
    c.p = [...world.players.values()].find((p) => p.name === name); assert.ok(c.p, c.err());
    if (c.p.level < level) { c.send({ t: 'admin', op: 'level', level }); c.send({ t: 'admin', op: 'gear' }); } c.p.god = god;
    c.at = (x, z) => { world.place(c.p, x, heightAt(x, z), z); c.p.sync = null; return c; };
    c.gate = (d) => { const g = DUNGEON_GATES.find((q) => q.id === d); return c.at(g.x + Math.sin(g.yaw) * 2, g.z + Math.cos(g.yaw) * 2); };
    c.go = (d) => { c.gate(d).send({ t: 'dungeonEnter', id: d }); c.p.sync = null; return c; };
    c.in = (x, z) => { const o = dungeonOrigin(c.p.dungeon.id, c.p.dungeon.slot); return c.at(o.x + x, o.z + z); };
    c.out = () => { const d = c.p.dungeon.d; return c.in(d.exit.x, d.exit.z).send({ t: 'dungeonLeave' }); };
    c.local = () => dungeonAt(c.p.x, c.p.z);
    return c;
  };
  const party = (a, ...rest) => { for (const b of rest) { a.send({ t: 'party', op: 'invite', name: b.p.name }); b.send({ t: 'party', op: 'accept' }); assert.ok(world.sameParty(a.p, b.p)); } };
  return { clock, game, world, run, client, party, lairs: world.ai.lairs, kill: (c, e) => world.combat.dealDamage(c.p, e, e.maxHp * 100, { crit: false }) };
}
const mobsIn = (world) => [...world.entities.values()].filter((e) => e.kind === 'mob' && e.lair).length;

test('план: всичко е достъпно, вратите водят от входа до всяка стая', () => {
  for (const d of DUNGEON_LIST) for (const slot of [0, SLOTS - 1]) {
    const o = dungeonOrigin(d.id, slot);
    for (const t of [...d.packs, ...d.bosses, d.exit, d.out2]) {
      const e = { x: o.x + d.spawn.x, z: o.z + d.spawn.z }, X = o.x + t.x, Z = o.z + t.z; let steps = 0; assert.ok(isWalkable(X, Z));
      for (; steps < 1500 && Math.hypot(e.x - X, e.z - Z) > 0.5; steps++) { const g = steer(e, X, Z, steps * 300) || { x: X, z: Z }, l = Math.hypot(g.x - e.x, g.z - e.z) || 1; e.x += (g.x - e.x) / l * Math.min(l, 0.5); e.z += (g.z - e.z) / l * Math.min(l, 0.5); assert.ok(!walled(e, e), 'в стена'); }
      assert.ok(steps < 1500, `${d.id}: няма път до ${t.x},${t.z}`);
    }
  }
});

test('влизане: проверки, сам, сбъркан вход', () => {
  const { client, run, world, lairs } = setup(), a = client('Кубрат', 8);
  a.send({ t: 'dungeonEnter', id: 'grobnica' }); assert.match(a.err(), /далеч/); run(500);
  for (const id of ['__proto__', 'constructor', null, 5, {}, undefined]) a.gate('grobnica').send({ t: 'dungeonEnter', id });
  a.send({ t: 'dungeonLeave' }); assert.equal(a.p.dungeon, null); assert.equal(lairs.size, 0);
  a.p.combatUntil = world.now + 3000; a.go('grobnica'); assert.match(a.err(), /бой/); a.p.combatUntil = 0;
  const low = client('Тервел', 3); low.go('grobnica'); assert.match(low.err(), /ниво 8/); assert.equal(lairs.size, 0);
  low.clear().send({ t: 'admin', op: 'level', level: 9 }).go('grobnica'); assert.ok(low.p.dungeon); assert.ok(low.of('toast').some((t) => /нива 13–17/.test(t.text)));
  a.clear(); a.p.mounted = true; a.go('grobnica'); run(1100); assert.ok(a.p.dungeon); assert.equal(a.p.mounted, false);
  assert.ok(a.p.dungeon !== low.p.dungeon, 'двама без дружина са отделно'); assert.equal(a.p.dungeon.slot, 1);
  assert.equal(a.events('dungeonIn')[0].dungeon, 'grobnica'); assert.deepEqual(Object.keys(a.self()).sort(), ['done', 'id', 'killed', 'left', 'slot', 'total']); assert.equal(a.self().total, 2);
  assert.equal(a.p.region, 'ludogorie'); assert.ok(a.of('snap').some((s) => s.add.some((e) => e.mob)), 'враговете се виждат'); assert.ok(!a.of('snap').some((s) => s.add.some((e) => e.id === low.p.id)));
  a.clear(); a.p.inventory[0] = { item: 'saddle_horse', qty: 1 }; a.send({ t: 'mount', on: true }); assert.match(a.err(), /Конят/);
  a.out(); run(200); assert.equal(a.p.dungeon, null); assert.ok(a.p.x < 6000); assert.equal(a.self(), null); assert.equal(a.p.dead, false);
  a.go('grobnica'); assert.equal(a.p.dungeon.slot, 1, 'същото копие');
});

test('дружина: едно копие; две дружини: две; спътниците влизат; излязъл от дружината остава до излизане', () => {
  const { client, run, party, world } = setup(), a = client('Кубрат'), b = client('Тервел'), c = client('Аспарух'), d = client('Крум');
  a.go('grobnica'); party(a, b); party(c, d); b.go('grobnica'); c.go('grobnica'); d.go('grobnica');
  assert.ok(a.p.dungeon === b.p.dungeon, 'другарят идва в започнатото'); assert.ok(c.p.dungeon === d.p.dungeon); assert.ok(a.p.dungeon !== c.p.dungeon);
  const C = a.p.dungeon; b.send({ t: 'party', op: 'leave' }); run(1100); assert.ok(b.p.dungeon === C); b.out(); assert.equal(b.p.dungeon, null);
  run(3000); b.go('grobnica'); assert.ok(b.p.dungeon !== C);
  const pet = Object.keys(MOBS).find((k) => MOBS[k].behavior !== 'escort' && !MOBS[k].boss); run(3000); c.out(); run(300);
  world.ai.summonFor(c.p, pet, 1); const e = [...world.entities.values()].find((x) => x.owner === c.p.id); run(200); c.go('grobnica'); run(1000);
  assert.ok(world.entities.has(e.id)); assert.ok(Math.hypot(e.x - c.p.x, e.z - c.p.z) < 6);
  for (const m of [...c.p.dungeon.mobs]) world.combat.kill(m, c.p); c.in(11, 62); run(6000); assert.ok(world.entities.has(e.id) && !walled(e, c.p), 'спътникът намира вратите');
});

test('стена: сървърът не пуска през нея, честният ход минава', () => {
  const { client, run } = setup(), a = client('Кубрат'); a.go('grobnica'); run(1000); a.clear(); a.p.dungeon.mobs.clear();
  let z = a.p.z; const x = a.p.dungeon.o.x; a.at(x, z); run(1000); a.clear();
  for (let i = 0; i < 60; i++) { z -= 0.6; a.send({ t: 'move', x, y: 0, z, yaw: Math.PI, anim: 'run' }); run(100); }
  assert.equal(a.of('correct').length, 0); assert.ok(Math.abs(a.p.z - z) < 0.01);
  a.in(0, 78); run(1000); let far = 0; const at = a.p.x;
  for (let i = 0; i < 80; i++) { a.p.sync = null; a.send({ t: 'move', x: a.p.x + 0.5, y: 0, z: a.p.z, yaw: 0, anim: 'run' }); run(100); far = a.p.x - at; assert.ok(!dungeonCollider(a.p.x, a.p.z, 0.2)); }
  assert.ok(far < 2.6, 'през стената ' + far); assert.ok(a.of('correct').length);
  for (const [dx, dz] of [[4, 4], [-6, 0], [NaN, 0], [900, 0]]) { a.p.sync = null; a.p.budget = 9; a.send({ t: 'move', x: a.p.x + dx, y: 0, z: a.p.z + dz, yaw: 0, anim: 'sprint' }); assert.ok(a.p.dungeon && !dungeonCollider(a.p.x, a.p.z, 0.2)); }
});

test('агро: само своята група, не през стена; връщат се на място', () => {
  const { client, run, world } = setup(), a = client('Кубрат'); a.go('grobnica'); run(600); const C = a.p.dungeon;
  for (const e of C.mobs) assert.ok(isWalkable(e.x, e.z), e.mob);
  a.in(-12.5, 52); run(400); const busy = new Set([...C.mobs].filter((e) => e.state === 'chase').map((e) => e._pack));
  assert.ok(busy.size >= 1); for (const e of C.mobs) if (e.state === 'chase') assert.ok(!walled(e, a.p));
  a.in(0, 100); run(9000); const of = (n) => [...C.mobs].filter((e) => e._pack.endsWith(':' + n));
  a.in(45, -33); world.combat.dealDamage(a.p, of(7)[0], 5, { crit: false }); run(200); assert.ok(of(7).length === 2 && of(7).every((e) => e.state === 'chase'), 'групата се вика'); assert.ok(of(6).concat(of(9)).every((e) => e.state === 'idle'), 'другите спят');
  a.in(0, 100); run(20000); for (const e of C.mobs) if (!e.dead) { assert.equal(e.state, 'idle', e.mob); assert.equal(e.hp, e.maxHp); assert.ok(Math.hypot(e.x - e.spawn.x, e.z - e.spawn.z) < 6); }
});

test('бос: не напуска стаята си, лекува се, когато излязат', () => {
  const { client, run, world } = setup(), a = client('Кубрат'); a.go('grobnica'); run(300); const C = a.p.dungeon;
  for (const e of [...C.mobs]) if (!e.boss) world.combat.kill(e, a.p);
  const boss = [...C.mobs].find((e) => e.mob === 'd_boss_carica'), R = boss._room, o = C.o;
  a.in(0, 13); world.combat.dealDamage(a.p, boss, boss.maxHp * 0.3, { crit: false }); run(2500, () => assert.ok(Math.abs(boss.x - o.x - R.x) <= R.w / 2 && Math.abs(boss.z - o.z - R.z) <= R.d / 2)); assert.equal(boss.state, 'chase');
  a.in(0, 34); run(8000, () => assert.ok(boss.z - o.z <= R.z + R.d / 2 + 0.01)); assert.equal(boss.state, 'idle'); assert.equal(boss.hp, boss.maxHp);
});

test('всичко до края: убиване, плячка, задни врата, поръка, изтичане и ново население', () => {
  const { client, run, world, party, lairs, kill } = setup(), base = mobsIn(world); assert.equal(base, 0);
  for (const d of DUNGEON_LIST) {
    const a = client(['Кубрат', 'Тервел', 'Аспарух'][d.index], d.level[1]), b = client(['Омуртаг', 'Крум', 'Испор'][d.index], d.level[1]); party(a, b);
    a.go(d.id); b.go(d.id); run(300); const C = a.p.dungeon, count = d.packs.reduce((n, k) => n + k.mobs.length, 0) + d.bosses.length; assert.equal(C.mobs.size, count); assert.equal(C.left, count);
    const q = Object.values(QUESTS)[0], mob = d.packs[0].mobs[0], kills = []; const real = q.objectives; q.objectives = [{ kind: 'kill', mob, count: 2 }]; a.p.quests.active = [{ id: q.id, progress: [0], ready: false }];
    for (const e of [...C.mobs]) {
      assert.equal(C.done, false); a.in(d.out2.x, d.out2.z).send({ t: 'dungeonLeave' }); assert.ok(a.p.dungeon, 'задният изход е затворен');
      a.at(e.x, e.z); b.at(e.x, e.z); kill(a, e); kills.push(e);
      if (e.boss) { assert.ok(a.p.charId && e.loot.has(a.p.charId) && e.loot.has(b.p.charId), 'всеки има своя плячка'); { const n = (k) => e.loot.get(a.p.charId).items.filter((i) => i.item.startsWith(k)).length; if (MOBS[e.mob].loot !== LOOT) assert.ok(n('u_') === 1 && n('e_') <= 1, 'син предмет от ' + e.mob); } }
    }
    run(200); assert.ok(a.p.quests.active[0].progress[0] >= 1, 'поръката брои'); q.objectives = real; a.p.quests.active = [];
    assert.equal(C.done, true); assert.equal(C.left, 0); assert.deepEqual([...a.self().killed].sort(), d.bosses.map((k) => k.mob).sort()); assert.equal(a.self().done, true);
    assert.equal(a.events('dungeonDone')[0].id, d.id);
    const last = kills.at(-1); a.clear(); a.at(last.x, last.z).send({ t: 'lootTake', id: last.id, i: 'all' }); assert.ok(a.of('loot').length);
    a.in(d.out2.x, d.out2.z).send({ t: 'dungeonLeave' }); assert.equal(a.p.dungeon, null); b.out(); assert.equal(b.p.dungeon, null);
    run(3000); b.go(d.id); assert.ok(b.p.dungeon === C, 'още е същото, прочистено'); b.out();
    world.lastTick = null; const t = world.now; run(1000); assert.ok(world.now > t); C.emptyAt -= EMPTY_MS; run(1100); assert.ok(!lairs.has(C)); assert.equal(mobsIn(world), 0);
    a.p.combatUntil = 0; a.go(d.id); assert.ok(a.p.dungeon, d.id + ': ' + a.err()); assert.equal(a.p.dungeon.left, count, 'пак е пълно'); const N = a.p.dungeon; a.out(); N.emptyAt -= EMPTY_MS; run(1100); a.close(); b.close();
  }
  assert.equal(lairs.size, 0); assert.ok(world.ai.awake.every((e) => !e.lair));
});

test('смърт: нищо не пада, събуждаш се при входа на копието', () => {
  const { client, run, world } = setup(), a = client('Кубрат', 8, false); a.go('grobnica'); run(300); const C = a.p.dungeon, mat = Object.values(ITEMS).find((i) => i.type === 'material' && i.stack >= 10).id;
  addItem(a.p.inventory, mat, 5); const had = countItem(a.p.inventory, mat); a.in(0, 60); run(300); world.combat.kill(a.p, [...C.mobs][1]); run(2500); assert.ok(a.p.dead);
  a.send({ t: 'respawn' }); run(200); assert.ok(!a.p.dead); assert.ok(a.p.dungeon === C); assert.equal(a.local().z > 88, true); assert.equal(countItem(a.p.inventory, mat), had); assert.equal([...world.entities.values()].filter((e) => e.kind === 'grave').length, 0);
  a.p.sync = null; a.p.combatUntil = 0; world.goHome(a.p); assert.equal(a.p.dungeon, null); assert.ok(a.p.x < 6000); assert.equal(C.members.size, 0);
});

test('запис вътре: излизаш пред портала горе; торбите също', () => {
  const storage = memory(), S = setup(storage), a = S.client('Кубрат'), g = DUNGEON_GATES.find((q) => q.id === 'peshtera'); a.send({ t: 'admin', op: 'level', level: 26 }).go('peshtera'); S.run(300); assert.ok(a.p.dungeon);
  a.p.inventory.fill({ item: 'axe_flint', qty: 1 }); a.in(-36, 54).send({ t: 'admin', op: 'gear' }); S.run(200);
  const bag = [...S.world.entities.values()].find((e) => e.kind === 'grave'); assert.ok(bag, 'торба под земята'); assert.ok(bag.x > 8000);
  S.game.save(); let d = JSON.parse(storage.json); assert.ok(Math.hypot(d.chars[0].x - g.x, d.chars[0].z - g.z) < 5); assert.ok(d.graves.every((k) => k.x < 6000));
  const C = a.p.dungeon; a.p.combatUntil = S.world.now + 5000; a.close(); assert.equal(C.members.size, 1, 'в бой остава'); S.run(9000); assert.equal(C.members.size, 0); assert.ok(S.game);
  C.emptyAt -= EMPTY_MS; S.run(1100); assert.ok(bag.x < 6000, 'торбата чака горе');
  S.game.save(); d = JSON.parse(storage.json); d.chars[0].x = 9000; d.chars[0].z = 0; storage.json = JSON.stringify(d);   // повреден запис
  const T = setup(storage), b = T.client('Кубрат'); assert.ok(b.p.x < 6000);
});

const HP_K = DUNGEON_SCALE.mob.hp.map((v) => v / DUNGEON_SCALE.mob.hp[0]), DMG_K = DUNGEON_SCALE.mob.damage.map((v) => v / DUNGEON_SCALE.mob.damage[0]);
test('сила според броя: нагоре веднага, надолу само извън бой', () => {
  const { client, run, party, world } = setup(), L = ['Кубрат', 'Тервел', 'Аспарух', 'Крум', 'Омуртаг'].map((n) => client(n)); party(...L);
  L[0].go('grobnica'); run(200); const C = L[0].p.dungeon, e = [...C.mobs][3], hp = e.maxHp, dmg = e.stats.power, boss = [...C.mobs].find((x) => x.boss), bhp = boss.maxHp;
  world.combat.dealDamage(L[0].p, e, hp / 2, { crit: false }); const part = e.hp / e.maxHp;
  L.slice(1).forEach((c, i) => { c.go('grobnica'); assert.ok(Math.abs(e.maxHp - hp * HP_K[i + 1]) <= 3); assert.ok(Math.abs(e.stats.power - dmg * DMG_K[i + 1]) < 1e-6); assert.ok(Math.abs(e.hp / e.maxHp - part) < 0.02); });
  assert.ok(Math.abs(boss.maxHp - MOBS[boss.mob].hp * DUNGEON_SCALE.boss.hp[4]) <= 1);
  for (const c of L.slice(1)) c.out(); assert.equal(boss.maxHp, bhp); assert.ok(Math.abs(boss.stats.power - boss._raw.power * DUNGEON_SCALE.boss.damage[0]) < 1e-6);
  L[0].in(0, 100); run(20000); assert.equal(e.state, 'idle'); assert.equal(e.maxHp, hp); assert.equal(e.hp, hp);
});

test('всички места заети: учтив отказ, празните се освобождават; празно копие не думка в тика', () => {
  const { client, run, world, lairs } = setup(), L = []; for (let i = 0; i <= SLOTS; i++) L.push(client('Юнак' + 'абвгдежзийклмн'[i], 16));
  for (let i = 0; i < SLOTS; i++) L[i].go('krepost'); assert.equal(lairs.size, 0, 'твърде ниски нива');
  for (let i = 0; i < SLOTS; i++) L[i].go('grobnica'); assert.equal(lairs.size, SLOTS); assert.equal(new Set(L.slice(0, SLOTS).map((c) => c.p.dungeon.slot)).size, SLOTS);
  L[SLOTS].go('grobnica'); assert.match(L[SLOTS].err(), /пълно/); assert.ok(!L[SLOTS].p.dungeon);
  run(500); L[3].out(); run(500); assert.ok(world.ai.awake.every((e) => !e.lair || e.lair.members.size)); run(61000); L[SLOTS].go('grobnica'); assert.equal(L[SLOTS].p.dungeon.slot, 3); assert.equal(lairs.size, SLOTS);
});

test('админ: до портала, вътре и пред всеки бос', () => {
  const { client, run } = setup(), a = client('Кубрат', 1);
  for (const d of DUNGEON_LIST) {
    a.send({ t: 'admin', op: 'tpDungeon', id: d.id }); const g = DUNGEON_GATES[d.index]; assert.ok(Math.hypot(a.p.x - g.x, a.p.z - g.z) < 4);
    d.bosses.forEach((b, i) => { a.send({ t: 'admin', op: 'tpDungeon', id: d.id, boss: i }); assert.equal(a.p.dungeon.id, d.id); assert.ok(isWalkable(a.p.x, a.p.z), d.id + i); assert.ok(Math.hypot(a.local().x - b.x, a.local().z - b.z) < 45); });
  }
  a.send({ t: 'admin', op: 'tpDungeon', id: '__proto__', in: true }); a.send({ t: 'admin', op: 'tpDungeon', id: 'krepost', in: true, boss: 1e9 }); run(300);
  assert.ok(DUNGEONS.krepost && a.p.dungeon.id === 'krepost'); a.send({ t: 'admin', op: 'tp', poi: 'pliska' }); assert.equal(a.p.dungeon, null);
});

test('порталите: стъпиш ли в тях, влизаш; пред тях и при събуждане вътре още не', () => {
  for (const g of DUNGEON_GATES) { const at = (l) => WORLD.portalAt(g.x + Math.sin(g.yaw) * l, g.z + Math.cos(g.yaw) * l); assert.equal(at(-0.95), 'in:' + g.id); assert.equal(at(3), null, 'където те изкарва'); assert.equal(at(0.5), null); }
  for (const d of DUNGEON_LIST) { const o = dungeonOrigin(d.id, 2); for (const k of ['exit', 'out2']) assert.equal(WORLD.portalAt(o.x + d[k].x, o.z + d[k].z), k); for (let a = 0; a < 6.3; a += 0.3) assert.equal(WORLD.portalAt(o.x + d.spawn.x + Math.sin(a) * 1.5, o.z + d.spawn.z + Math.cos(a) * 1.5), null, d.id); }
});
