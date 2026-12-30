// Земите, границата на героя и редът на поръките по история.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkLands } from './check-lands.js';
import * as DATA from '../shared/data/index.js';
import en from '../shared/data/en/lands.js';
import { POIS, BORDER, project } from '../shared/geo.js';
import { MAX_LEVEL } from '../shared/scale.js';
import { landAt, landOfQuest, landsWon, restoreLands, cleanLands, nextLand, eraOf, isRisky, outerEdges, questOrder, sourceOf, OPEN_LANDS } from '../shared/lands.js';
import { createGame } from '../server/game/game.js';
import { cleanHero } from '../server/game/heroes.js';

const { LANDS, QUESTS } = DATA, real = () => ({ ...DATA, en, POIS, BORDER, project, MAX_LEVEL, LANDS: structuredClone(LANDS), QUESTS: structuredClone(QUESTS), HISTORY: { ...DATA.HISTORY } });
test('данните за земи, поръки и нива са верни', () => { assert.deepEqual(checkLands(real()), []); });
test('проверката казва ясно какво е сбъркано', () => {
  const broken = (fn, re) => { const d = real(); fn(d); const bad = checkLands(d); assert.ok(bad.some((m) => re.test(m)), `${re}\n${bad.join('\n') || 'няма грешка'}`); };
  broken((d) => { delete d.LANDS.pliska.year; }, /земя „pliska“: липсва year/);
  broken((d) => { d.LANDS.zagore.win = ['q_nyama']; }, /земя „zagore“: win сочи поръка „q_nyama“, която я няма/);
  broken((d) => { d.LANDS.zagore.win = []; }, /земя „zagore“: липсва win/);
  broken((d) => { d.LANDS.tribes.levels = [20, 12]; }, /земя „tribes“: levels трябва/);
  broken((d) => { d.LANDS.tribes.outline.pop(); }, /очертания: .*(нямат общи върхове|дупка)/);
  broken((d) => { delete d.LANDS.sredets.late; }, /земя „sredets“: печели се на ниво 40, след по-късната/);
  broken((d) => { d.LANDS.ongal.year = 900; }, /„veregava“: годината 680 е преди/);
  broken((d) => { d.LANDS.ongal.rulr = 'x'; }, /непознато поле „rulr“/);
  broken((d) => { d.LANDS.nova = { id: 'nova', name: 'Нова', year: 930, ruler: 'Петър', planned: true, history: 'x' }; }, /земя „nova“: липсва английски/);
  broken((d) => { d.QUESTS.q_gligani.level = 30; }, /поръка „q_gligani“: ниво 30 е извън нивата на „pliska“/);
  broken((d) => { d.QUESTS.q_fire.land = 'luna'; }, /поръка „q_fire“: няма земя „luna“/);
  broken((d) => { d.QUESTS.q_gligani.requires = ['q_vampires']; }, /поръка „q_gligani“: иска „q_vampires“ от по-късната земя/);
  broken((d) => { d.HISTORY.q_x = { id: 'q_x', text: 'x' }; }, /история „q_x“: няма такава поръка/);
});
test('всяко място е в земята си, поръките вървят по историята', () => {
  const at = (id) => landAt(POIS[id].x, POIS[id].z).id;
  assert.deepEqual(['ongal', 'pliska', 'odesos', 'prista', 'zikideva', 'beroe', 'serdika', 'mesemvria', 'deultum', 'philipopol'].map(at), ['ongal', 'pliska', 'pliska', 'tribes', 'tribes', 'zagore', 'sredets', 'mesemvria', 'mesemvria', 'plovdiv']);
  assert.ok(questOrder.q_n_rog === 0 && questOrder.q_n_polet < questOrder.q_on_hands && questOrder.q_on_danube < questOrder.q_gligani && questOrder.q_kk_boss < questOrder.q_severi && questOrder.q_kentarh < questOrder.q_nestinari);
  assert.equal(new Set(Object.values(questOrder)).size, Object.keys(QUESTS).length);
  assert.ok(sourceOf('q_on_ships')); assert.equal(sourceOf('q_gligani'), ''); assert.equal(landOfQuest(QUESTS.q_treaty).id, 'zagore');
});
test('границата расте с поръките; пропусната земя не пречи на следващата', () => {
  assert.deepEqual(landsWon([]), []); assert.equal(nextLand([]).id, 'ongal'); assert.equal(eraOf([]), null);
  assert.deepEqual(landsWon(['q_kk_boss', 'q_on_danube']), ['ongal', 'pliska']); assert.deepEqual(landsWon(['q_on_danube', 'q_nestinari']), ['ongal', 'mesemvria']);
  assert.equal(nextLand(['ongal', 'mesemvria']).id, 'pliska'); assert.equal(eraOf(['ongal', 'mesemvria']).year, 812); assert.equal(nextLand(OPEN_LANDS.map((l) => l.id)), null);
  assert.ok(isRisky(LANDS.sredets, ['ongal'], 5)); assert.ok(!isRisky(LANDS.sredets, ['sredets'], 5)); assert.ok(!isRisky(LANDS.pliska, [], 10)); assert.ok(!isRisky(null, [], 1));
  const joint = outerEdges(['ongal', 'pliska']).length; assert.equal(joint, outerEdges(['ongal']).length + outerEdges(['pliska']).length - 2, 'общата страна не се чертае');
});
test('стари герои: границата се смята от поръките, а Онгъл е зад тях', () => {
  assert.deepEqual(restoreLands(undefined, []), []); assert.deepEqual(restoreLands(undefined, ['q_on_hands']), []);
  assert.deepEqual(restoreLands(undefined, ['q_gligani']), ['ongal']); assert.deepEqual(restoreLands(undefined, ['q_kk_boss', 'q_tribes', 'q_zmey']), ['ongal', 'pliska', 'tribes', 'sredets']);
  assert.deepEqual(restoreLands([], ['q_gligani']), [], 'нов герой, прескочил Онгъл, още не го е спечелил');
  assert.deepEqual(restoreLands(['ongal', 'zagore', 'nyama', 7], []), ['ongal', 'zagore'], 'спечеленото остава и след промяна в таблицата');
});
test('донесен герой не може сам да си напише земи', () => {
  assert.deepEqual(cleanLands(['ongal', 'pliska', 'sredets'], []), []); assert.deepEqual(cleanLands(['ongal', 'sredets'], ['q_gligani']), ['ongal']); assert.deepEqual(cleanLands([], ['q_gligani']), []);
  const h = cleanHero({ v: 2, uid: 'a'.repeat(32), rev: 1, name: 'Крум', race: 'bulgar', classId: 'warrior', level: 53, quests: { active: [], done: ['q_on_danube'] }, lands: ['sredets', 'ongal', {}] }, 1); assert.deepEqual(h.lands, ['ongal']);
});

// ---------- истински свят ----------
const PASS = 'tri-dumi-tuk1';
function rig(saved) {
  let t = 1e6, data = saved || null; const storage = { hash: (x) => 'h' + x, verify: (x, h) => h === 'h' + x, load: () => data && structuredClone(data), save: (d) => { data = structuredClone(d); } }, g = createGame({ storage, now: () => t });
  return { g, data: () => data, step(n = 1) { for (let i = 0; i < n; i++) { t += 50; g.tick(); } },
    async join(name, mode) {
      const log = [], c = g.connect((m) => log.push(m)), last = (k) => log.findLast((m) => m.t === k), say = (o) => { t += 60; c.receive(o); };
      say({ t: 'auth', mode, user: name, pass: PASS }); for (let i = 0; i < 200 && !last('authOk'); i++) await new Promise((r) => setTimeout(r, 10)); return { log, c, last, say, enter: (id) => { say({ t: 'enter', charId: id }); return last('welcome'); } };
    } };
}
const player = (w) => [...w.g.world.players.values()][0];
const finish = (w, u, id) => { // предава поръка, както го прави играчът: при човека, който я приема
  const p = player(w), q = QUESTS[id], npc = [...w.g.world.entities.values()].find((e) => e.npc === q.turnIn);
  p.level = Math.max(p.level, q.level); p.quests.active.push({ id, progress: q.objectives.map((o) => (o.kind === 'collect' ? 0 : o.count || 1)), ready: true }); p.x = npc.x + 1; p.z = npc.z; p.y = npc.y; w.g.world.moved(p);
  u.say({ t: 'quest', op: 'complete', id, pick: 0 }); w.step(4);
};
test('в света: предадена поръка мести границата, тя е в записа и се връща при влизане', async () => {
  const w = rig(), u = await w.join('Zemya', 'register');
  u.say({ t: 'createChar', name: 'Борис', race: 'bulgar', classId: 'warrior' }); w.g.save(); const id = w.data().chars[0].id;
  assert.deepEqual(u.enter(id).you.lands, []);
  u.say({ t: 'lands', lands: ['sredets'] }); assert.deepEqual(player(w).lands, [], 'клиентът не може да я смени');
  finish(w, u, 'q_on_danube'); assert.deepEqual(player(w).lands, ['ongal']); assert.deepEqual(u.log.findLast((m) => m.t === 'self' && m.lands).lands, ['ongal']);
  assert.equal(u.log.filter((m) => m.t === 'toast' && m.v?.land).length, 1); assert.deepEqual(u.log.find((m) => m.t === 'toast' && m.v?.land).v, { year: 680, land: ['LANDS', 'ongal'] });
  w.g.save(); const c = w.data().chars[0]; assert.deepEqual(c.lands, ['ongal']);

  // същият запис като от стара версия: без граница, с поръки отпреди Онгъла
  const old = structuredClone(w.data()); delete old.chars[0].lands; Object.assign(old.chars[0], { level: 9, gold: 77, quests: { active: [{ id: 'q_odesos', progress: [0], keys: ['t:kapitan_diza'] }], done: ['q_gligani', 'q_kk_boss', 'q_mahnata'] }, visited: ['pliska', 'odesos'] });
  const w2 = rig(old), u2 = await w2.join('Zemya', 'login');
  const you = u2.enter(id).you; assert.deepEqual(you.lands, ['ongal', 'pliska']);
  assert.deepEqual([you.level, you.gold, you.visited, you.quests.done, you.quests.active.map((q) => q.id)], [9, 77, ['pliska', 'odesos'], ['q_gligani', 'q_kk_boss'], ['q_odesos']], 'нищо друго не се губи');
  assert.deepEqual(you.equipment, u.last('welcome').you.equipment); w2.g.save(); assert.deepEqual(w2.data().chars[0].lands, ['ongal', 'pliska']); assert.ok(w2.data().chars[0].quests.done.includes('q_mahnata'));
});
