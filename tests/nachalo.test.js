// Първите 30 минути: гръбнакът се изиграва сам и с друг, излизането никъде не заключва, името и записът са чисти, старите герои получават своето яйце.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASS, bot, make, spineRun } from './nachalo-kit.mjs';
import { QUESTS } from '../shared/data/index.js';
import { POIS, heightAt, inSafeZone, isWalkable, waterAt } from '../shared/world.js';
import { KACANE, KOPIE, LYUSPI, OGAN, OGNISHTA, PATEKA, SARTSE, TOPLO, sartse, spotOf, toplina } from '../shared/nachalo.js';
import { POLET, poletPose } from '../shared/polet.js';
import { GNEZDO, spineZ } from '../shared/rebra.js';
import { cleanZmeyche, drawTint } from '../server/game/zmeyche.js';
import { sofiaDay } from '../shared/dni.js';
import { cleanHero } from '../server/game/heroes.js';
import { shownTime } from '../client/js/core/chas.js';

const RUNS = +process.env.RUNS || 1, ONLY = process.env.CLASS?.split(',') || CLASS, LINE = ['q_n_rog', 'q_n_senkya', 'q_n_sartse', 'q_n_kopie', 'q_n_gnezdo', 'q_n_ogan', 'q_n_ime', 'q_n_polet'];
for (const c of ONLY) test(`гръбнакът сам: ${c}`, () => {
  const l = Array.from({ length: RUNS }, (_, i) => spineRun(c, i + 1)); if (process.env.SHOW) for (const r of l) console.log(c, JSON.stringify(r));
  for (const r of l) { assert.ok(r.end, 'спря на ' + r.at); assert.ok(r.hit > 0 && r.hit < 60, `първи удар ${r.hit}`); assert.ok(r.egg < 13 * 60 && r.baby < 25 * 60); assert.ok(r.level >= 3 && r.level <= 4, 'ниво ' + r.level); assert.equal(r.scenes, 4); assert.ok(r.souls >= 2 && r.souls <= 4, 'души край огъня ' + r.souls); }
  assert.ok(l.filter((r) => !r.deaths).length >= l.length * 0.9, 'смърти');
});

const put = (w, p, x, z, y = heightAt(x, z)) => { w.world.place(p, x, y, z); p.sync = null; }, fresh = (c = 'warrior', user = 'igrach1') => { const w = make(); return { w, c: w.join(user, c) }; };
const again = (w, user) => { w.game.save(); const n = make(w.store.json, w.clock); return { w: n, c: n.join(user, 'warrior', { old: true }) }; };
/** Герой, поставен направо на поръка от гръбнака. */
const at = (id, progress) => { const x = fresh(), { p } = x.c; p.quests.done = LINE.slice(0, LINE.indexOf(id)); p.quests.active = [{ id, progress, ready: false }]; x.w.run(600); return x; };

test('новият герой: при вала, с приета поръка и сцена; отказът не го оставя без история', () => {
  const { w, c } = fresh(), { p } = c; assert.deepEqual(p.quests.active.map((a) => a.id), ['q_n_rog']); assert.ok(Math.hypot(p.x - POIS.ongal_val.x, p.z - POIS.ongal_val.z) < 16 && isWalkable(p.x, p.z)); assert.deepEqual(c.scenes(), ['n_nachalo']);
  const you = c.last('welcome').you; assert.deepEqual([you.zmeyche, you.yaytse, you.polet, you.ride], [null, null, null, null]);
  p.quests.active[0].progress = [1]; c.send({ t: 'quest', op: 'abandon', id: 'q_n_rog' }); assert.deepEqual(p.quests.active.map((a) => [a.id, a.progress]), [['q_n_rog', [0]]]);
  c.send({ t: 'quest', op: 'complete', id: 'q_n_rog', pick: 0 }); assert.ok(!p.quests.done.length);
});
test('бавна машина: враговете чакат първото движение, най-много 25 секунди', () => {
  const { w, c } = fresh(); w.run(20000); assert.equal(w.world.ai.defending.size, 0); c.send({ t: 'move', x: c.p.x, y: c.p.y, z: c.p.z, yaw: 0, anim: 'idle' }); w.run(1000); assert.equal(w.world.ai.defending.size, 1);
  const b = fresh(); b.w.run(27000); assert.equal(b.w.world.ai.defending.size, 1);
});
test('местата: крайният огън е вън от сигурната зона, полетът никъде не минава през земята и каца при Тамира', () => {
  for (const o of [OGAN, PATEKA, KACANE]) assert.ok(isWalkable(o.x, o.z)); assert.ok(!inSafeZone(OGAN.x, OGAN.z) && !inSafeZone(PATEKA.x, PATEKA.z));
  for (let t = 9000, o = poletPose(8950); t <= POLET.ms; t += 50) { const q = poletPose(t); if (t < 69000) assert.ok(q.y - Math.max(heightAt(q.x, q.z), waterAt(q.x, q.z)) > 6, 'ниско на ' + t); assert.ok(Math.hypot(q.x - o.x, q.y - o.y, q.z - o.z) < 2.5, 'скок на ' + t); o = q; }
  const e = poletPose(POLET.ms); assert.ok(e.done && Math.hypot(e.x - KACANE.x, e.z - KACANE.z) < 0.5); for (const t of [NaN, -1e9, 1e12]) { const q = poletPose(t); if (t === t) assert.ok(Number.isFinite(q.x + q.y + q.z + q.yaw)); }
});
test('излизане по средата на всяка стъпка: поръката е там, където беше, и се довършва', () => {
  for (const [id, pr] of [['q_n_rog', [1]], ['q_n_senkya', [2, 0]], ['q_n_senkya', [3, 0]], ['q_n_senkya', [1, 1]], ['q_n_sartse', [0]], ['q_n_sartse', [3]], ['q_n_kopie', [0]], ['q_n_gnezdo', [0]], ['q_n_ogan', [0, 0]], ['q_n_ogan', [1, 0]], ['q_n_ogan', [2, 2]], ['q_n_ime', [0]], ['q_n_polet', [0]]]) {
    const { w } = at(id, pr), b = again(w, 'igrach1'); assert.deepEqual(b.c.p.quests.active.map((a) => [a.id, a.progress]), [[id, pr]], id);
  }
  const { w, c } = at('q_n_senkya', [2, 1]); c.p.quests.active = []; const b = again(w, 'igrach1'); assert.ok(b.c.p.quests.active.length === 0); // от Охсун се взима наново
  const e = [...b.w.world.entities.values()].find((x) => x.npc === 'ohsun'); put(b.w, b.c.p, e.x + 1, e.z); b.c.send({ t: 'interact', id: e.id }); assert.deepEqual(b.c.last('npc').offers, ['q_n_senkya']);
  const g = at('q_n_ogan', [0, 0]); g.c.p.quests.done.push('q_n_ogan'); g.c.p.quests.active = []; assert.deepEqual(again(g.w, 'igrach1').c.p.quests.active.map((a) => a.id), ['q_n_ime'], 'запис между две поръки');
});
test('пътеката (доклад 20261231-153449): боят чака последната люспа и е при нея, а двама конници идват преди врага', () => {
  assert.ok(Math.hypot(PATEKA.x - LYUSPI[2].x, PATEKA.z - LYUSPI[2].z) < 5, 'никой не се връща назад'); const { w, c } = at('q_n_senkya', [1, 0]), { p } = c;
  put(w, p, LYUSPI[1].x, LYUSPI[1].z); w.run(6000); assert.equal(prog(p), 'q_n_senkya:2,0'); assert.equal(w.world.ai.defending.size, 0, 'преди третата няма засада');
  put(w, p, LYUSPI[2].x, LYUSPI[2].z); until(w, () => w.world.ai.defending.size); const own = () => [...w.world.entities.values()].filter((e) => e.owner === p.id && e.noReward && !e.dead); assert.equal(own().length, 2); assert.ok(![...w.world.entities.values()].some((e) => e.siege), 'врагът още го няма');
  until(w, () => !prog(p).startsWith('q_n_senkya'), 60000); assert.equal(p.dead, false, 'и без да удари, героят остава жив'); assert.ok(p.hp > p.maxHp * 0.4, `живот ${p.hp}/${p.maxHp}`); assert.equal(own().length, 2, 'конниците вървят с него');
  put(w, p, SARTSE.stops[0].x, SARTSE.stops[0].z); w.run(15000); assert.ok(own().every((e) => Math.hypot(e.x - p.x, e.z - p.z) < 15), 'стигат до ребрата'); w.run(120e3); assert.equal(own().length, 0, 'после си тръгват');
});
const evs2 = (c) => c.log.filter((m) => m.t === 'ev').flatMap((m) => m.list);
test('първият бой (доклад 20270101-102941): Турдан и двама конници помагат, дори да не удариш, не умираш; Турдан се връща на поста', () => {
  const { w, c } = fresh('mage'), { p } = c, T = [...w.world.entities.values()].find((e) => e.npc === 'turdan'), h = { x: T.x, z: T.z, yaw: T.yaw }; let far = 0, hits = 0;
  for (let i = 0; i < 4000 && p.quests.active.some((a) => a.id === 'q_n_rog' && !a.ready); i++) { w.run(50); assert.equal(p.dead, false); far = Math.max(far, Math.hypot(T.x - h.x, T.z - h.z)); } hits = evs2(c).filter((e) => e.k === 'swing' && e.src === T.id).length;
  assert.ok(!p.quests.active.some((a) => a.id === 'q_n_rog' && !a.ready), 'боят свършва'); assert.ok(hits >= 1, `удари на Турдан: ${hits}`); assert.ok(far > 1 && far < 40); w.run(15000); assert.ok(Math.hypot(T.x - h.x, T.z - h.z) < 0.1); assert.equal(T.yaw, h.yaw); assert.equal(T.anim, 'idle');
});
test('пълна чанта, смърт с яйцето и двама на гнездото', () => {
  const { w, c } = at('q_n_gnezdo', [0]), d = w.join('igrach2', 'mage'); d.p.quests.done = LINE.slice(0, 4); d.p.quests.active = [{ id: 'q_n_gnezdo', progress: [0], ready: false }];
  for (const x of [c, d]) { x.p.inventory.fill({ item: 'bread', qty: 1 }); put(w, x.p, GNEZDO.x, GNEZDO.z, GNEZDO.y); } w.run(1500); assert.equal(c.p.yaytse, null, 'иска миг горе'); w.run(3000);
  for (const x of [c, d]) { assert.equal(x.p.yaytse, 'nosi'); assert.deepEqual(x.p.quests.active.map((a) => a.id), ['q_n_ogan']); }
  w.world.combat.kill(c.p, [...w.world.entities.values()].find((e) => e.kind === 'mob')); w.run(2500); c.send({ t: 'respawn' }); w.run(1000); assert.equal(c.p.dead, false); assert.equal(c.p.yaytse, 'nosi', 'яйцето не се губи');
  const low = at('q_n_gnezdo', [0]); put(low.w, low.c.p, GNEZDO.x, GNEZDO.z, waterAt(GNEZDO.x, GNEZDO.z) - 1); low.w.run(4000); assert.equal(low.c.p.yaytse, null, 'отдолу не се взима');
});
test('големият огън (доклад 20270101-110213): стигнеш ли направо до него с яйцето, то се стопля и битката почва', () => {
  const { w, c } = at('q_n_ogan', [0, 0]); put(w, c.p, OGAN.x + 12, OGAN.z); w.run(1500); assert.equal(prog(c.p), 'q_n_ogan:0,0', 'отдалеч не брои'); put(w, c.p, OGAN.x + 4, OGAN.z); w.run(1500); assert.equal(prog(c.p), 'q_n_ogan:2,0'); w.run(3000); assert.equal(w.world.ai.defending.size, 1);
});
test('знакът на екрана: пред погледа стои на място, встрани и зад гърба застава на ръба', async () => {
  const { onScreen } = await import('../shared/sochi.js'), W = 1600, H = 900, mid = onScreen([0, 0, 10], W, H); assert.deepEqual([mid.x, mid.y, mid.off], [800, 450, false]);
  for (const p of [[50, 0, 10], [-50, 3, 10], [0, 90, 10], [0, -90, 10], [3, 2, -10], [0, 0, -5], [-4, 0, -1], [0, 0, 0], [1e-9, 0, 1e-9]]) { const q = onScreen(p, W, H); assert.ok(q.x >= 50 && q.x <= W - 50 && q.y >= 50 && q.y <= H - 50, JSON.stringify([p, q])); assert.ok(Number.isFinite(q.a)); }
  assert.ok(onScreen([50, 0, 10], W, H).x > 1400 && onScreen([-50, 0, 10], W, H).x < 200); assert.ok(onScreen([0, 0, -5], W, H).y > 600, 'зад гърба: долу');
});
test('двама нови на огъня: който още носи яйцето, не получава чужда победа и не остава заключен', () => {
  const { w, c } = at('q_n_ogan', [2, 0]), d = w.join('igrach2', 'mage'); d.p.quests = { done: LINE.slice(0, 5), active: [{ id: 'q_n_ogan', progress: [1, 0], ready: false }] }; const quiet = () => { for (const p of [c.p, d.p]) { p.hp = p.maxHp; p.combatUntil = 0; } };
  put(w, c.p, OGAN.x, OGAN.z); put(w, d.p, OGAN.x + 1, OGAN.z); const kill = (n) => { for (let i = 0; i < n; i++) { quiet(); w.run(1000); for (const e of [...w.world.entities.values()]) if (e.kind === 'mob' && !e.dead && !e.noReward && Math.hypot(e.x - OGAN.x, e.z - OGAN.z) < 70 && w.world.combat.canAttack(c.p, e)) w.world.combat.dealDamage(c.p, e, 1e6, {}); } };
  for (let i = 0; i < 90 && prog(c.p).startsWith('q_n_ogan'); i++) { d.p.quests.active[0].progress[0] = Math.min(1, d.p.quests.active[0].progress[0]); kill(1); } assert.ok(!prog(c.p).startsWith('q_n_ogan'), prog(c.p)); assert.equal(d.p.quests.active[0].progress[1], 0, 'вълните не са негови');
  d.p.quests.active[0].progress = [2, 0]; put(w, d.p, OGAN.x, OGAN.z); for (let i = 0; i < 90 && prog(d.p).startsWith('q_n_ogan'); i++) kill(1); assert.ok(!prog(d.p).startsWith('q_n_ogan'), prog(d.p));
});
test('полетът е един: свършената поръка не се отказва, за да почне отначало', () => {
  const { w, c } = at('q_n_polet', [0]), { p } = c; p.zmeyche = cleanZmeyche({ tint: 1, born: w.clock.t, name: 'Искра' }, w.clock.t); put(w, p, OGAN.x, OGAN.z); let fl = 0, was = false, no = 0;
  for (let i = 0; i < 1200; i++) { w.run(200); if (p.ride && !was) fl++; was = !!p.ride; if (i % 6 === 0) { c.send({ t: 'quest', op: 'abandon', id: 'q_n_polet' }); no++; } } assert.ok(no > 100); assert.equal(fl, 1); assert.ok(p.quests.done.includes('q_n_polet'));
  const r = at('q_n_polet', [0]); r.c.p.quests.active[0] = { id: 'q_n_polet', progress: [1], ready: true }; r.c.send({ t: 'quest', op: 'abandon', id: 'q_n_polet' }); assert.ok(prog(r.c.p) !== 'q_n_polet:0');
});
test('излюпване, име и полет; прекъсната връзка в полета го брои', () => {
  const { w, c } = at('q_n_ime', [0]), { p } = c; c.send({ t: 'zmeyche', op: 'name', name: 'Искра' }); assert.equal(c.last('error').code, 'zmeyche'); assert.equal(p.zmeyche, null);
  put(w, p, OGAN.x, OGAN.z); w.run(4500); assert.ok(p.zmeyche); assert.ok(c.scenes().includes('n_izlyupvane')); const z = c.last('self').zmeyche || c.log.findLast((m) => m.zmeyche)?.zmeyche; assert.deepEqual(Object.keys(z).sort(), ['born', 'cared', 'days', 'hide', 'hrana', 'nakit', 'nakiti', 'name', 'next', 'nrav', 'spomeni', 'stage', 'tint']); assert.equal(z.name, null);
  for (const bad of ['', 'а', 'Искra', '<b>', 'x'.repeat(17), 'Две думи', 7, null, {}, ['Искра'], '__proto__', undefined, 'ш'.repeat(5000)]) { c.send({ t: 'zmeyche', op: 'name', name: bad }); assert.equal(p.zmeyche.name, null, String(bad).slice(0, 20)); }
  for (const op of ['constructor', '__proto__', 5, null, {}]) c.send({ t: 'zmeyche', op });
  w.run(20000); assert.ok(!p.ride, 'чака името'); c.send({ t: 'zmeyche', op: 'name', name: ' искра ' }); assert.equal(p.zmeyche.name, 'Искра'); c.send({ t: 'zmeyche', op: 'name', name: 'Друга' }); assert.equal(p.zmeyche.name, 'Искра', 'веднъж на ден');
  w.run(1500); assert.ok(p.ride?.polet); assert.ok(c.scenes().includes('n_polet')); w.run(20000); assert.ok(p.y > heightAt(p.x, p.z) + 6); const mob = [...w.world.entities.values()].find((e) => e.kind === 'mob'); assert.ok(!w.world.combat.canAttack(mob, p));
  const x = p.x; c.send({ t: 'move', x: 0, y: 0, z: 0, yaw: 0, anim: 'run' }); assert.equal(p.x, x); c.send({ t: 'attack', on: true }); assert.ok(!p.attacking);
  c.conn.close(); const b = again(w, 'igrach1'), h = b.c.p; assert.ok(Math.hypot(h.x - KACANE.x, h.z - KACANE.z) < 2 && !h.ride); b.w.run(1000); assert.ok(h.quests.done.includes('q_n_polet')); assert.equal(h.zmeyche.name, 'Искра');
  b.w.clock.t += 24 * 3600e3; b.c.send({ t: 'zmeyche', op: 'name', name: 'Друга' }); assert.equal(h.zmeyche.name, 'Друга'); b.c.send({ t: 'zmeyche', op: 'hide' }); assert.equal(h.zmeyche.hide, true);
  const l = at('q_n_ime', [0]); put(l.w, l.c.p, OGAN.x, OGAN.z); l.w.run(6000); l.c.send({ t: 'zmeyche', op: 'later' }); l.w.run(16000); assert.ok(l.c.p.ride?.polet, '„После“ не спира полета');
});
test('другите виждат змейчето и яйцето; координатата z си остава число', () => {
  const { w, c } = at('q_n_ime', [0]), d = w.join('igrach2', 'mage'); put(w, c.p, OGAN.x, OGAN.z); put(w, d.p, OGAN.x + 4, OGAN.z); w.run(5000); c.send({ t: 'zmeyche', op: 'name', name: 'Искра' }); w.run(500);
  const seen = {}; for (const m of d.log) if (m.t === 'snap') for (const e of [...m.add, ...m.upd]) if (e.id === c.p.id) Object.assign(seen, e); assert.deepEqual(seen.zm, { n: 'Искра', c: c.p.zmeyche.tint, s: 0, r: null, o: null }); assert.equal(typeof seen.z, 'number'); assert.equal(seen.nosi, false);
  c.send({ t: 'zmeyche', op: 'hide' }); w.run(500); for (const m of d.log) if (m.t === 'snap') for (const e of m.upd) if (e.id === c.p.id) Object.assign(seen, e); assert.equal(seen.zm, null); assert.ok(!d.scenes().includes('n_izlyupvane'), 'сцената е само за единия');
});
test('двама заедно минават гръбнака и никой не остава назад', () => {
  const w = make(), a = w.join('igrach1', 'warrior'), b = w.join('igrach2', 'priest'), A = bot(w, a, 'warrior'), B = bot(w, b, 'priest'); for (let i = 0; i < 24000 && !(A.done && B.done); i++) w.run(50, () => { A.step(); B.step(); }); assert.ok(A.done && B.done, [a, b].map((x) => x.p.quests.active.map((q) => q.id + q.progress)).join(' | '));
});
test('стар герой: историята му не спира, Тамира му дава яйцето веднъж', () => {
  const { w } = fresh(); w.game.save(); const j = JSON.parse(w.store.json); Object.assign(j.chars[0], { level: 12, x: POIS.ongal.x, z: POIS.ongal.z, y: null, told: ['ongal10'], quests: { active: [], done: ['q_on_hands'] } }); delete j.chars[0].zmeyche;
  const n = make(JSON.stringify(j), w.clock), c = n.join('igrach1', 'warrior', { old: true }), { p } = c; assert.equal(p.zmeyche, null); assert.deepEqual(c.scenes(), []); const T = [...n.world.entities.values()].find((e) => e.npc === 'tamira'); n.run(12000); assert.ok(c.log.some((m) => /нещо живо/.test(m.text || '')));
  put(n, p, T.x + 1, T.z); c.send({ t: 'interact', id: T.id }); const { offers } = c.last('npc'); assert.ok(offers.includes('q_n_dar') && offers.includes('q_on_wall') && !offers.some((q) => QUESTS[q].spine)); c.send({ t: 'quest', op: 'accept', id: 'q_n_rog' }); c.send({ t: 'quest', op: 'accept', id: 'q_n_dar' }); assert.deepEqual(p.quests.active.map((a) => a.id), ['q_n_dar']);
  put(n, p, GNEZDO.x, GNEZDO.z, GNEZDO.y); n.run(2000); assert.deepEqual([p.put.k, p.put.n, p.yaytse], ['kopie', 1, null]); n.run(5500); assert.equal(p.yaytse, 'nosi'); assert.equal(p.put, null, 'без огнища'); n.run(TOPLO.cold + 2000); assert.ok(!p.auras.length); put(n, p, OGAN.x, OGAN.z); n.run(5000); assert.ok(p.zmeyche && p.quests.done.includes('q_n_dar') && !p.quests.active.length); assert.equal(p.level, 12);
  put(n, p, T.x + 1, T.z); c.send({ t: 'interact', id: T.id }); assert.ok(!c.last('npc').offers.includes('q_n_dar'));
});
test('записаното и донесеното змейче е чисто', () => {
  const now = 1.7e12; for (const bad of [null, 7, 'x', [], {}, { tint: 6 }, { tint: -1 }, { tint: 1.5 }, { tint: '1' }]) assert.equal(cleanZmeyche(bad, now), null);
  const z = cleanZmeyche({ tint: 3, name: '<b>', born: 9e99, stage: 50, days: NaN, lastDay: 'x', at: Infinity, hide: 1, power: 9 }, now); assert.deepEqual([z.name, z.tint, z.born, z.stage, z.days, z.lastDay, z.at, z.hide, z.power], [null, 3, now, 0, 1, sofiaDay(now), 0, false, undefined]); assert.equal(sofiaDay(Date.UTC(2026, 11, 30, 22, 30)), '2026-12-31');
  assert.equal(cleanHero({ v: 2, uid: 'a'.repeat(32), rev: 1, name: 'Крум', race: 'bulgar', classId: 'warrior', level: 51, zmeyche: { tint: 2, name: 'Искра', born: 5 } }, now).zmeyche.name, 'Искра');
});
test('часът на екрана: нощ за поръката, после плавно към истинския', () => { const D = 1200e3, noon = D * 10.5, f = (ms) => (ms / D) % 1; assert.ok(Math.abs(f(shownTime(noon, D, 0.93, 1)) - 0.93) < 0.001); let v, o = 0.93; for (let t = 1.05; t < 30; t += 0.05) { v = f(shownTime(noon, D, null, t)); assert.ok(Math.abs(((v - o + 1.5) % 1) - 0.5) < 0.03); o = v; } assert.ok(Math.abs(v - 0.5) < 0.01); });
test('родовите поръки идват след излюпването, а „Нови ръце“ след полета', () => {
  for (const [n, kin, hands] of [[6, false, false], [7, true, false], [8, true, true]]) { const { w, c } = fresh(), { p } = c; p.quests.done = LINE.slice(0, n); p.quests.active = []; p.zmeyche = cleanZmeyche({ tint: 1, born: w.clock.t }, w.clock.t); for (const [id, q, want] of [['velislava', 'q_rod_dar', kin], ['tamira', 'q_on_hands', hands]]) { const e = [...w.world.entities.values()].find((x) => x.npc === id); put(w, p, e.x + 1, e.z); c.send({ t: 'interact', id: e.id }); assert.equal(c.last('npc').offers.includes(q), want, `${q} след ${n}`); assert.ok(!c.last('npc').offers.includes('q_n_dar')); } }
});
test('цветът: 0–4 по 19%, снегът 5%; тегли се веднъж, на диска е преди сцената и дотогава не излиза от сървъра', () => {
  const n = [0, 0, 0, 0, 0, 0], N = 100000; for (let i = 0; i < N; i++) n[drawTint((i + 0.5) / N)]++; for (let i = 0; i < 6; i++) assert.ok(Math.abs(n[i] / N - (i < 5 ? 0.19 : 0.05)) < 0.0005, `${i}: ${n[i]}`); assert.deepEqual([drawTint(0), drawTint(0.9499999), drawTint(0.95), drawTint(0.9999999)], [0, 4, 5, 5]);
  let draws = 0; const { w } = at('q_n_ime', [0]); w.game.save(); const start = w.store.json;
  const open = (json, r) => { const x = make(json, w.clock, { chance: () => { draws++; return r; } }), c = x.join('igrach1', 'warrior', { old: true }); return { w: x, c }; };
  const a = open(start, 0.99); put(a.w, a.c.p, OGAN.x, OGAN.z); a.w.run(1500); draws = 0; assert.ok(!a.c.log.some((m) => JSON.stringify(m).includes('"tint"'))); let onDisk = null; const orig = a.c.p.session.send; a.c.p.session.send = (m) => { if (m.t === 'ev' && m.list.some((e) => e.id === 'n_izlyupvane')) onDisk = JSON.parse(a.w.store.json).chars[0].zmeyche; orig(m); };
  a.w.run(3000); assert.equal(a.c.p.zmeyche.tint, 5); assert.equal(onDisk?.tint, 5, 'записано преди сцената'); assert.equal(draws, 1);
  // срив веднага след това, после излизане и пак начало на поръката: цветът е същият
  const b = open(a.w.store.json, 0); assert.equal(b.c.p.zmeyche.tint, 5); b.c.p.quests.done = LINE.slice(0, 6); b.c.p.quests.active = [{ id: 'q_n_ime', progress: [0], ready: false }]; put(b.w, b.c.p, OGAN.x, OGAN.z); b.w.run(5000); assert.ok(b.c.p.quests.done.includes('q_n_ime')); assert.equal(b.c.p.zmeyche.tint, 5);
  b.c.send({ t: 'zmeyche', op: 'name', name: 'Искра', tint: 1 }); assert.equal(b.c.p.zmeyche.tint, 5); b.c.send({ t: 'leave' }); assert.equal(open(b.w.store.json, 0).c.p.zmeyche.tint, 5);
});

// ---------- пътят на яйцето
const evs = (c, w) => c.log.filter((m) => m.t === 'ev').flatMap((m) => m.list).filter((e) => e.k === 'put' && (!w || e.w === w)), until = (w, f, max = 20000) => { for (let i = 0; i < max && !f(); i += 50) w.run(50); assert.ok(f(), 'не дочака'); }, prog = (p) => p.quests.active.map((a) => a.id + ':' + a.progress).join();
test('пътят на яйцето: точките са на суха и проходима земя, заслоните са с една светлина разстояние, ритъмът е чиста функция', () => {
  for (const c of [...LYUSPI, ...OGNISHTA, ...SARTSE.stops]) { assert.ok(isWalkable(c.x, c.z) && !inSafeZone(c.x, c.z)); assert.ok(waterAt(c.x, c.z) - heightAt(c.x, c.z) < 0.6, 'дълбоко'); }
  for (let i = 1; i < SARTSE.stops.length; i++) { const a = SARTSE.stops[i - 1], b = SARTSE.stops[i], d = Math.hypot(b.x - a.x, b.z - a.z); assert.ok((d - b.r) / 5 * 1000 + 700 < SARTSE.lit, 'стига се на бегом'); assert.ok(d > a.r + b.r); }
  assert.ok(sartse(0).lit && !sartse(SARTSE.lit).lit && sartse(SARTSE.period).lit); for (const t of [-1, 1e15, 12345.6]) { const u = sartse(t); assert.ok(u.k >= 0 && u.k <= 1 && u.left > 0 && u.left <= SARTSE.lit); }
  assert.deepEqual([toplina(0, 0), toplina(0, TOPLO.cold), toplina(0, 9e9), toplina(9, 0)], [1, 0, 0, 1]); assert.equal(spotOf({ kind: 'lyuspi', poi: 'ongal' }, POIS, 99).x, LYUSPI[2].x);
});
test('люспите се вдигат една след друга, само своите; чужда поръка на същото място не пречи', () => {
  const { w, c } = at('q_n_senkya', [0, 1]), d = w.join('igrach2', 'mage'); assert.deepEqual(c.p.put, { k: 'lyuspi', n: 0, t: null, h: null }); assert.equal(d.p.put, null);
  put(w, c.p, LYUSPI[1].x, LYUSPI[1].z); put(w, d.p, LYUSPI[0].x, LYUSPI[0].z); w.run(1500); assert.equal(prog(c.p), 'q_n_senkya:0,1', 'втората не свети преди първата'); assert.equal(prog(d.p), 'q_n_rog:0');
  for (const l of LYUSPI) { put(w, c.p, l.x, l.z); w.run(700); } assert.deepEqual(evs(c, 'lyuspa').map((e) => e.n), [0, 1, 2]); assert.equal(evs(d).length, 0); assert.equal(prog(c.p), 'q_n_sartse:0'); assert.ok(c.log.some((m) => m.t === 'self' && m.put?.n === 2));
});
test('сърцето: на тъмно вятърът връща в заслона без щета и без загубен удар; не се прескача', () => {
  const { w, c } = at('q_n_sartse', [0]), { p } = c, S = SARTSE.stops, hp = p.hp, dark = () => !sartse(w.clock.t).lit && sartse(w.clock.t).k > 0.3 && sartse(w.clock.t).k < 0.4;
  put(w, p, S[3].x, S[3].z); until(w, dark); w.run(500); assert.equal(prog(p), 'q_n_sartse:0'); assert.ok(Math.hypot(p.x - S[0].x, p.z - S[0].z) < 0.1); assert.ok(evs(c, 'vyatar').length === 1 && p.hp === hp);
  put(w, p, S[1].x, S[1].z); w.run(600); assert.equal(prog(p), 'q_n_sartse:1'); w.run(7000); assert.ok(Math.hypot(p.x - S[1].x, p.z - S[1].z) < 0.1, 'в заслона е тихо');
  until(w, () => sartse(w.clock.t).lit && sartse(w.clock.t).k < 0.1); put(w, p, S[1].x + 5, S[1].z); w.run(2500); assert.ok(p.x > S[1].x + 4, 'на светло не духа'); w.run(2500); assert.ok(Math.abs(p.x - S[1].x) < 0.1); assert.equal(prog(p), 'q_n_sartse:1');
  for (const i of [2, 3, 4]) { put(w, p, S[i].x, S[i].z); w.run(600); } assert.equal(prog(p), 'q_n_kopie:0'); assert.deepEqual(evs(c, 'udar').map((e) => e.n), [1, 2, 3, 4]);
});
test('сърцето: и с метър и половина в секунда се минава (слаб компютър)', () => {
  const { w, c } = at('q_n_sartse', [0]), { p } = c, S = SARTSE.stops; put(w, p, S[0].x, S[0].z); let ms = 0; for (; ms < 180e3 && prog(p) !== 'q_n_kopie:0'; ms += 50) w.run(50, () => { const x = p.x + 0.075; put(w, p, x, spineZ(x)); }); assert.equal(prog(p), 'q_n_kopie:0'); assert.ok(ms < 150e3, String(ms));
});
test('майката: тичането я плаши, бавното не; копието иска 3 секунди на място; двама вадят своето', () => {
  const { w, c } = at('q_n_kopie', [0]), { p } = c, hp = p.hp, B = KOPIE.back, go = (v, ms) => { const d = Math.hypot(KOPIE.x - p.x, KOPIE.z - p.z); w.run(ms, () => { const l = Math.hypot(KOPIE.x - p.x, KOPIE.z - p.z); if (l < 0.3) return; const s = v * 0.05; p.x += (KOPIE.x - p.x) / l * s; p.z += (KOPIE.z - p.z) / l * s; p.y = GNEZDO.y; }); return d; };
  put(w, p, B.x, B.z, 3); go(5, 1600); assert.ok(evs(c, 'plashi').length >= 1, 'тичане'); assert.equal(prog(p), 'q_n_kopie:0'); assert.equal(p.hp, hp); assert.ok(Math.hypot(p.x - B.x, p.z - B.z) < 6 && isFinite(p.y) && p.y > 1.9);
  const was = evs(c, 'plashi').length; put(w, p, B.x, B.z, 3); w.run(600); go(2.4, 7000); assert.equal(evs(c, 'plashi').length, was, 'ходене'); assert.equal(p.put.k, 'kopie'); until(w, () => prog(p) === 'q_n_gnezdo:0', 6000); assert.equal(evs(c, 'kopie').length, 1); assert.equal(p.put.k, 'take');
  until(w, () => p.yaytse === 'nosi', 5000); assert.equal(evs(c, 'otlita').length, 1); assert.equal(p.put.k, 'toplo'); assert.ok(p.put.t > w.clock.t - 2000);
  const d = w.join('igrach2', 'mage'); d.p.quests.done = LINE.slice(0, 3); d.p.quests.active = [{ id: 'q_n_kopie', progress: [0], ready: false }]; put(w, d.p, GNEZDO.x, GNEZDO.z, GNEZDO.y); w.run(2000); assert.equal(prog(d.p), 'q_n_kopie:0'); w.run(2500); assert.equal(prog(d.p), 'q_n_gnezdo:0');
});
test('топлината: студеното яйце само забавя, огнището го стопля, спира се по 2 секунди', () => {
  const { w, c } = at('q_n_ogan', [0, 0]), { p } = c, has = () => p.auras.some((a) => a.aura === 'n_stud'); put(w, p, POIS.ongal.x + 90, POIS.ongal.z - 40); assert.equal(p.yaytse, 'nosi'); w.run(TOPLO.cold - 2000); assert.ok(!has()); w.run(3000); assert.ok(has()); assert.equal(w.world.combat.modsOf(p).speed, 0.75); w.run(60000); assert.ok(has() && !p.dead && p.hp === p.maxHp && p.yaytse === 'nosi');
  put(w, p, OGNISHTA[1].x, OGNISHTA[1].z); w.run(3000); assert.equal(prog(p), 'q_n_ogan:0,0', 'едно след друго'); put(w, p, OGNISHTA[0].x, OGNISHTA[0].z); w.run(1000); assert.equal(prog(p), 'q_n_ogan:0,0'); assert.ok(p.put.h); w.run(2000); assert.equal(prog(p), 'q_n_ogan:1,0'); assert.ok(!has());
  put(w, p, OGNISHTA[1].x, OGNISHTA[1].z); w.run(3000); assert.equal(prog(p), 'q_n_ogan:2,0'); assert.equal(p.put.n, 2); put(w, p, OGAN.x, OGAN.z); w.run(1000); assert.equal(p.yaytse, 'ogan'); assert.equal(p.put, null); assert.deepEqual(evs(c, 'ognishte').map((e) => e.n), [0, 1]);
});
test('записи отпреди пътя на яйцето: никой не се връща и никой не остава заключен', () => {
  const old = (done, id, progress, keys) => { const { w } = fresh(); w.game.save(); const j = JSON.parse(w.store.json); j.chars[0].quests = { active: id ? [{ id, progress, keys }] : [], done }; const n = make(JSON.stringify(j), w.clock); return n.join('igrach1', 'warrior', { old: true }).p; };
  assert.equal(prog(old(['q_n_rog'], 'q_n_senkya', [1, 0], ['d:ongal', 'v:ongal_rebra'])), 'q_n_senkya:0,1');
  const g = old(['q_n_rog', 'q_n_senkya'], 'q_n_gnezdo', [0], ['y:rebra_gnezdo']); assert.equal(prog(g), 'q_n_gnezdo:0'); assert.ok(g.quests.done.includes('q_n_kopie'));
  assert.equal(prog(old(LINE.slice(0, 2).concat('q_n_gnezdo'), 'q_n_ogan', [1, 0], ['t:tamira', 'd:ongal'])), 'q_n_ogan:0,0'); assert.equal(prog(old(LINE.slice(0, 2).concat('q_n_gnezdo'), 'q_n_ogan', [1, 2], ['t:tamira', 'd:ongal'])), 'q_n_ogan:2,2');
  assert.equal(prog(old(['q_n_rog', 'q_n_senkya'])), 'q_n_sartse:0'); assert.equal(prog(old(['q_n_rog', 'q_n_senkya', 'q_n_gnezdo', 'q_n_ogan', 'q_n_ime', 'q_n_polet'])), '');
  assert.equal(prog(old(['q_on_hands'], 'q_n_dar', [1, 0], ['y:rebra_gnezdo', 'h:ongal'])), 'q_n_dar:1,1,0');
});
