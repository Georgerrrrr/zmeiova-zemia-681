// Къде започва всеки род (shared/data/starts.js): никой не остава без работа, старите герои не мърдат, а изключеното начало го няма никъде.
// Включеното се проверява отделно, в процес с обърнат превключвател: tests/starts-slav.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { world, enterHero, hero } from './starts-kit.mjs';
import { RACES, NPCS, QUESTS, MOBS, LANDS, CLASSES } from '../shared/data/index.js';
import { KIN_START, STARTS } from '../shared/data/starts.js';
import { DEFAULT_START, OPEN_STARTS, isOpen, startForRace, startOf, cleanStart, giftRide, giverFor } from '../shared/starts.js';
import { POIS } from '../shared/geo.js';
import { REGIONS } from '../shared/constants.js';
import { landAt, landOfQuest, nextLand, litLands, OPEN_LANDS } from '../shared/lands.js';
import { INNS } from '../shared/world.js';
import { cleanHero } from '../server/game/heroes.js';

test('таблицата: ред за всеки род, а включеното начало е цяло', () => {
  assert.deepEqual(Object.keys(KIN_START).sort(), Object.keys(RACES).sort());
  for (const [race, k] of Object.entries(KIN_START)) if (k.ready) assert.ok(k.start && Object.hasOwn(STARTS, k.start), `${race}: няма такова начало`);
  for (const s of OPEN_STARTS) {
    const c = POIS[s.id]; assert.ok(c?.kind === 'city' && c.start && c.level === 1, `${s.id}: няма начално селище`); assert.ok(INNS.some((i) => i.city === s.home), `${s.id}: няма хан`); assert.equal(NPCS[s.giver]?.city, s.id);
    assert.equal(landAt(c.x, c.z)?.id, s.land); assert.equal(LANDS[s.land].levels[0], 1);
    const q = QUESTS[s.end]; assert.ok(q, `${s.id}: още няма последна поръка (end)`); assert.equal(landOfQuest(q).id, s.land); assert.ok(LANDS[s.land].win.includes(q.id), `${s.id}: краят на историята не печели земята`);
    assert.equal(POIS[s.gift]?.kind, 'city'); if (q.ride) assert.equal(q.ride, s.gift);
  }
});
test('никой род не остава без работа: новият герой има поръка при първия човек, а историята стига до края', () => {
  const w = world();
  for (const race in RACES) {
    const p = enterHero(w, race), s = STARTS[startForRace(race)], c = POIS[s.id];
    assert.equal(p.start, s.id); assert.equal(p.home, s.home); assert.deepEqual([p.visited, [...p.discovered], p.lands], [[s.id], [s.id], []]); assert.ok(Math.hypot(p.x - c.x, p.z - c.z) < c.radius, race);
    const g = [...w.game.world.entities.values()].find((e) => e.npc === giverFor(race)); assert.ok(Math.abs(Math.sin((Math.atan2(g.x - p.x, g.z - p.z) - p.yaw) / 2)) < 0.02, 'гледа към човека с работа');
    w.send({ t: 'interact', id: w.npc(giverFor(race)).id }); assert.ok(w.last('npc').offers.length, `${race}: ${giverFor(race)} няма поръка за него`);
    const done = new Set(); for (let n = -1; n < done.size;) { n = done.size; for (const q of Object.values(QUESTS)) if ((!q.start || q.start === s.id) && (!q.kin || q.kin === race) && q.requires.every((r) => done.has(r))) done.add(q.id); } assert.ok(done.has(s.end), `${race}: последната поръка е недостижима`);
    w.send({ t: 'leave' });
  }
});
test('четирите човешки рода: по три свои поръки, чуждите не се дават, а водачът е в кътчето си', () => {
  for (const race of ['bulgar', 'slav', 'thracian', 'romei']) {
    assert.equal(startForRace(race), 'ongal'); const mine = Object.values(QUESTS).filter((q) => q.kin === race); assert.equal(mine.length, 3, race); assert.ok(mine.every((q) => q.giver === giverFor(race) && !q.main), race);
    const w = world(), p = enterHero(w, race); for (const other of ['zvinitsa', 'velislava', 'mukatral', 'yuliana']) { w.send({ t: 'interact', id: w.npc(other).id }); assert.equal(w.last('npc').offers.length > 0, other === giverFor(race), `${race} при ${other}`); }
    const alien = Object.values(QUESTS).find((q) => q.kin && q.kin !== race && q.requires.every((r) => QUESTS[r].spine)); w.npc(alien.giver); w.send({ t: 'quest', op: 'accept', id: alien.id }); assert.equal(p.quests.active.length, 0, race);
  }
});
test('изключеното начало го няма никъде', () => {
  for (const s of Object.values(STARTS)) if (!isOpen(s.id)) {
    assert.ok(!Object.hasOwn(POIS, s.id) && !Object.hasOwn(REGIONS, s.id) && !OPEN_LANDS.some((l) => l.id === s.land), s.id);
    assert.ok(!Object.values(NPCS).some((n) => n.city === s.id) && !Object.values(MOBS).some((m) => m.regions.includes(s.id)), s.id);
    for (const [race, k] of Object.entries(KIN_START)) if (k.start === s.id) assert.equal(startForRace(race), DEFAULT_START);
  }
});
test('старите герои: място, дом, поръки и земи остават, началото им е Онгъл', () => {
  const w = world(); enterHero(w, 'slav'); w.game.save();
  const rec = JSON.parse(w.json()); Object.assign(rec.chars[0], { level: 14, home: 'odesos', visited: ['pliska', 'odesos'], lands: ['ongal'], x: POIS.odesos.x + 6, z: POIS.odesos.z + 6, y: null, quests: { active: [], done: ['q_gligani', 'q_khan'] } }); delete rec.chars[0].start;
  const b = world(JSON.stringify(rec)); b.login('igrach', rec.chars[0].id); const p = b.me();
  assert.ok(Math.hypot(p.x - POIS.odesos.x, p.z - POIS.odesos.z) < 12); assert.deepEqual([p.home, p.start, p.lands, p.quests.done], ['odesos', DEFAULT_START, ['ongal'], ['q_gligani', 'q_khan']]); assert.equal(b.last('welcome').you.start, DEFAULT_START);
  b.game.save(); assert.equal(JSON.parse(b.json()).chars[0].home, 'odesos');
  // без дом и без място: и двете идват от началото му
  Object.assign(rec.chars[0], { home: 'nyama', x: null, z: null }); const e = world(JSON.stringify(rec)); e.login('igrach', rec.chars[0].id); assert.equal(e.me().home, STARTS[DEFAULT_START].home); assert.ok(Math.hypot(e.me().x - POIS.ongal.x, e.me().z - POIS.ongal.z) < 70);
});
test('на написаното начало не се вярва', () => {
  for (const bad of [undefined, null, 7, {}, [], '', '__proto__', 'constructor', 'pliska', 'nyama', { toString: () => 'veregava' }]) { assert.equal(cleanStart(bad, 'slav'), DEFAULT_START); assert.equal(cleanHero(hero({ race: 'bulgar', start: bad }), 1).start, DEFAULT_START); }
  assert.equal(cleanStart('veregava', 'bulgar'), DEFAULT_START, 'чуждо начало'); for (const r of ['__proto__', 'constructor', undefined, 5]) assert.equal(startForRace(r), DEFAULT_START);
  assert.equal(startOf(null).id, DEFAULT_START); assert.equal(startOf({ start: '__proto__' }).id, DEFAULT_START);
});
test('подарената конска поща: веднъж, от началното селище, след края на началната история', () => {
  const w = world(), p = enterHero(w, 'thracian'), s = STARTS[p.start], horse = Object.values(NPCS).find((n) => n.city === s.id && n.role === 'travel'), ask = () => { const e = w.npc(horse.id); w.send({ t: 'interact', id: e.id }); return e; };
  p.gold = 0; let e = ask(); assert.deepEqual(w.last('npc').travel, []); w.send({ t: 'travel', npc: e.id, to: s.gift }); assert.ok(!p.ride, 'преди края няма подарък');
  p.quests.done.push(s.end); e = ask(); assert.deepEqual(w.last('npc').travel, [{ to: s.gift, cost: 0 }]); w.send({ t: 'travel', npc: e.id, to: s.gift }); assert.equal(p.ride?.to, s.gift); assert.equal(p.gold, 0);
  for (let i = 0; i < 400 && (p.ride || !p.visited.includes(s.gift)); i++) w.run(500); assert.ok(p.visited.includes(s.gift)); assert.equal(giftRide(p, p.quests.done, p.visited), null);
  ask(); assert.ok(w.last('npc').travel.every((t) => t.cost > 0), 'втория път се плаща');
});
test('поръка само за едно начало не се дава на другите', () => {
  const q = QUESTS.q_on_hands; q.start = 'veregava';
  try { const w = world(), p = enterHero(w, 'slav'); assert.equal(p.start, DEFAULT_START); const e = w.npc(q.giver); w.send({ t: 'interact', id: e.id }); assert.ok(!w.last('npc').offers.includes(q.id)); w.send({ t: 'quest', op: 'accept', id: q.id }); assert.equal(p.quests.active.length, 0); } finally { delete q.start; }
});
test('земите: всеки вижда първо своята, чуждите начала не са стъпка по пътя', () => {
  for (const s of OPEN_STARTS) { assert.deepEqual(litLands([], s.id), [s.land]); assert.equal(nextLand([], s.id).id, s.land); assert.equal(nextLand([s.land], s.id).id, 'pliska'); }
  assert.deepEqual(litLands(['ongal', 'pliska'], 'ongal').filter((id) => !OPEN_STARTS.some((s) => s.land === id)), ['pliska']);
});
for (const file of ['starts-slav', 'starts-veregava', 'veregava-dah']) test('включено начало на славяните: ' + file, () => {
  const r = spawnSync(process.execPath, ['--import', './tests/starts-on.mjs', `tests/${file}.mjs`], { cwd: new URL('..', import.meta.url), encoding: 'utf8', env: { ...process.env, START_ON: 'slav', NODE_TEST_CONTEXT: '' } });
  assert.equal(r.status, 0, (r.stdout + r.stderr).slice(-3000)); assert.match(r.stdout, /готово: \d+/);
});
