// Началото на славяните при прохода Верегава, с обърнат превключвател: START_ON=slav node --import ./tests/starts-on.mjs tests/starts-slav.mjs
// Вика го starts.test.js. Поръките още ги няма, затова тук се пробва всичко без тях.
import assert from 'node:assert/strict';
import { world, enterHero, hero } from './starts-kit.mjs';
import * as DATA from '../shared/data/index.js';
import en from '../shared/data/en/lands.js';
import * as WORLD from '../shared/world.js';
import { BORDER, project } from '../shared/geo.js';
import { MAX_LEVEL } from '../shared/scale.js';
import { STARTS } from '../shared/data/starts.js';
import { startForRace, startOf } from '../shared/starts.js';
import { landAt, nextLand, litLands, isRisky } from '../shared/lands.js';
import { rideRoute, ridePose } from '../shared/ride.js';
import { cleanHero, packOf } from '../server/game/heroes.js';
import { planSpawns } from '../server/game/ai-spawn.js';
import { checkLands } from './check-lands.js';

const { POIS } = WORLD, V = POIS.veregava, { NPCS, QUESTS, MOBS } = DATA, near = (p, c, r) => Math.hypot(p.x - c.x, p.z - c.z) < r;
let n = 0; const ok = (what, fn) => { try { fn(); n++; } catch (e) { e.message = what + ': ' + e.message; throw e; } };

ok('само славянинът тръгва оттук', () => { assert.equal(startForRace('slav'), 'veregava'); for (const r in DATA.RACES) if (r !== 'slav') assert.equal(startForRace(r), 'ongal'); });
const w = world(), p = enterHero(w, 'slav');
ok('новият славянин', () => {
  assert.ok(near(p, V, V.radius)); assert.deepEqual([p.start, p.home, p.visited, p.lands], ['veregava', 'veregava', ['veregava'], []]); assert.equal(p.region, 'veregava'); assert.ok(WORLD.inSafeZone(p.x, p.z)); assert.equal(w.last('welcome').you.bind.city, 'veregava');
  const g = [...w.game.world.entities.values()].find((e) => e.npc === 'ratimir_mlad'); assert.ok(Math.abs(Math.sin((Math.atan2(g.x - p.x, g.z - p.z) - p.yaw) / 2)) < 0.02);
});
ok('смърт, дом и запис', () => {
  w.at(V.x + 150, V.z + 90); w.run(200); w.game.world.combat.kill(p, p); w.run(3000); w.send({ t: 'respawn' }); assert.ok(!p.dead && near(p, V, V.radius), 'връща се в своето селище');
  w.at(POIS.pliska.x + 5, POIS.pliska.z); w.game.world.goHome(p); assert.equal(WORLD.innAt(p.x, p.z)?.city, 'veregava');
  w.game.save(); const rec = JSON.parse(w.json()).chars[0]; assert.equal(rec.start, 'veregava'); const b = world(w.json()); b.login('igrach', rec.id); assert.equal(b.me().start, 'veregava');
  const back = cleanHero(JSON.parse(JSON.stringify(packOf(rec))), 1); assert.deepEqual([back.start, back.home], ['veregava', 'veregava']);
  assert.equal(cleanHero(hero({ race: 'bulgar', start: 'veregava', home: 'nyama' }), 1).home, 'ongal'); assert.equal(cleanHero(hero({ race: 'slav', start: 'veregava', home: 'nyama' }), 1).home, 'veregava');
});
ok('старият славянин остава в Онгъла', () => {
  w.game.save(); const d = JSON.parse(w.json()); delete d.chars[0].start; Object.assign(d.chars[0], { home: 'ongal', x: POIS.ongal.x + 5, z: POIS.ongal.z + 5, y: null, visited: ['ongal'], quests: { active: [], done: ['q_on_hands'] } });
  const b = world(JSON.stringify(d)); b.login('igrach', d.chars[0].id); const o = b.me(); assert.deepEqual([o.start, o.home, o.quests.done], ['ongal', 'ongal', ['q_on_hands']]); assert.ok(near(o, POIS.ongal, 70)); const e = b.npc('tamira'); b.send({ t: 'interact', id: e.id }); assert.ok(b.last('npc').offers.length);
});
ok('пробните играчи', () => { const b = world(), a = enterHero(b, 'slav'); b.game.bots?.(a, 1); assert.equal(startOf(a).id, 'veregava'); });
ok('подарената поща', () => {
  STARTS.veregava.end = 'q_on_danube'; p.quests.done.push('q_on_danube'); p.gold = 0; const e = w.npc('stoimir'); w.send({ t: 'interact', id: e.id }); assert.deepEqual(w.last('npc').travel.find((t) => t.to === 'pliska'), { to: 'pliska', cost: 0 });
  w.send({ t: 'travel', npc: e.id, to: 'pliska' }); assert.equal(p.ride?.to, 'pliska'); for (let i = 0; i < 200 && p.ride; i++) w.run(500); assert.ok(near(p, POIS.pliska, 70));
  const R = rideRoute({ from: 'veregava', to: 'pliska', x: V.x + 4, z: V.z, t0: 0 }); let was = null; for (let ms = 0; ms <= R.ms; ms += 250) { const q = ridePose(R, ms); if (was) assert.ok(Math.abs(q.y - was.y) < 6, `скок по пътя при ${Math.round(q.x)}, ${Math.round(q.z)}`); was = q; }
});
ok('земите', () => {
  assert.equal(landAt(V.x, V.z).id, 'veregava'); assert.deepEqual(litLands([], 'veregava'), ['veregava']); assert.equal(nextLand([], 'veregava').id, 'veregava'); assert.equal(nextLand(['veregava'], 'veregava').id, 'pliska'); assert.equal(nextLand(['veregava', 'pliska'], 'veregava').id, 'tribes');
  assert.equal(nextLand(['ongal'], 'ongal').id, 'pliska'); assert.deepEqual(litLands(['ongal'], 'ongal'), ['ongal']); assert.deepEqual(litLands(['ongal', 'pliska'], 'ongal'), ['ongal', 'veregava', 'pliska'], 'при Плиска пътищата се сливат'); assert.ok(!isRisky(landAt(POIS.ongal.x, POIS.ongal.z), [], 1));
  const q = { ...QUESTS.q_on_danube, id: 'q_proba', giver: 'ratimir_mlad', turnIn: 'ratimir_mlad', requires: [] }, LANDS = structuredClone(DATA.LANDS); LANDS.veregava.win = [q.id]; delete LANDS.veregava.planned;
  assert.deepEqual(checkLands({ ...DATA, en, POIS, BORDER, project, MAX_LEVEL, LANDS, QUESTS: { ...QUESTS, q_proba: q } }), [], 'очертанието пасва на съседите');
});
ok('враговете: слаби до селото, 1–10 в областта, силните са навън', () => {
  const plan = planSpawns({ ...WORLD, MOBS }), d = (s) => Math.hypot(s.x - V.x, s.z - V.z), mine = plan.filter((s) => s.def.regions.includes('veregava')); assert.ok(mine.length >= 70, 'малко врагове: ' + mine.length);
  for (const s of plan) { if (d(s) < 300) assert.ok(s.level <= 10 && s.def.regions.includes('veregava'), `${s.def.id} ${s.level} на ${Math.round(d(s))} м`); if (d(s) < 110) assert.ok(s.level <= 4, `${s.def.id} ${s.level} до селото`); }
  for (const id of new Set(mine.map((s) => s.def.id))) assert.ok(mine.filter((s) => s.def.id === id).length >= 6, id);
  const l = mine.map((s) => s.level); assert.ok(Math.min(...l) === 1 && Math.max(...l) >= 9);
});
ok('хората са на достъпни места', () => { for (const role of ['quest', 'vendor', 'trainer', 'travel', 'inn']) assert.ok(Object.values(NPCS).some((x) => x.city === 'veregava' && x.role === role), role); for (const x of Object.values(NPCS)) if (x.city === 'veregava') assert.ok(WORLD.isWalkable(V.x + x.x, V.z + x.z), x.id); });
console.log('готово: ' + n);
