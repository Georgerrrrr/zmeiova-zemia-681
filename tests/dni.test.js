// Змейчето всеки ден: етапите, пропуснатите дни, часовникът, приключението, нравът, украсите и вечерният час.
import test from 'node:test';
import assert from 'node:assert/strict';
import { make } from './nachalo-kit.mjs';
import { DNI, ETAPI, NRAVI, VECHER } from '../shared/data/index.js';
import en from '../shared/data/en/zmeyche.js';
import { dayNo, nextVecher, sofiaAt, sofiaDay } from '../shared/dni.js';
import { POIS, footAt } from '../shared/world.js';
import { cleanZmeyche } from '../server/game/zmeyche.js';
import { dailyOf, nextOf, stageOf } from '../server/game/dni.js';

const DAY = 86400e3, T0 = Date.UTC(2027, 0, 10, 9), PAST = ['q_n_rog', 'q_n_senkya', 'q_n_sartse', 'q_n_kopie', 'q_n_gnezdo', 'q_n_ogan', 'q_n_ime', 'q_n_polet'];
const start = (z = {}, t = T0, level = 5) => { const w = make(null, { t }), c = w.join('igrach1', 'warrior'), { p } = c; p.level = level; p.quests = { active: [], done: [...PAST] }; w.world.recalc(p); p.zmeyche = cleanZmeyche({ tint: 2, name: 'Искра', born: t, ...z }, t); const o = POIS.ongal; put(w, p, o.x + 5, o.z + 5); return { w, c, p }; };
const put = (w, p, x, z) => { w.world.place(p, x, footAt(x, z, 99), z); p.sync = null; }, care = (c, how = 'gali') => { c.p.careAt = 0; c.send({ t: 'zmeyche', op: 'grizha', how }); }, evs = (c, k) => c.log.filter((m) => m.t === 'ev').flatMap((m) => m.list).filter((e) => e.k === k);
const did = (w, p, what) => w.world.zmeyDid(p, what);
const setDaily = (w, p, id, places = []) => { p.zmeyche.den = { day: sofiaDay(w.clock.t), id, places, n: 0, done: false }; };

test('етапите са на 1, 2, 3, 5, 7, 14 и 21 дни с грижа; данните имат английски', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 13, 14, 20, 21, 400].map(stageOf), [0, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]); assert.deepEqual([nextOf(1), nextOf(7), nextOf(21)], [{ stage: 1, left: 1 }, { stage: 5, left: 7 }, null]);
  for (const [t, d, keys] of [['ETAPI', ETAPI, ['name', 'text']], ['NRAVI', NRAVI, ['name', 'text']], ['DNI', DNI, ['name', 'text', 'done', 'nakit']]]) { assert.deepEqual(Object.keys(en[t]).sort(), Object.keys(d).sort()); for (const id in d) for (const k of keys) assert.ok(d[id][k] && en[t][id][k] && !/[а-я]/i.test(en[t][id][k]), id + k); }
  for (const k of VECHER.kinds) assert.ok(en.VECHER.kinds[k.id].name);
});
test('две седмици без повторение, а два поредни дни са различни по вид', () => { const n0 = dayNo('2027-01-10'), l = Array.from({ length: 40 }, (_, i) => dailyOf(new Date((n0 + i) * DAY).toISOString().slice(0, 10))); for (let i = 0; i + 14 <= l.length; i++) assert.equal(new Set(l.slice(i, i + 14).map((d) => d.id)).size, 14); for (let i = 1; i < l.length; i++) assert.notEqual(l[i].do, l[i - 1].do); });
test('ден с грижа: брои се веднъж, пропуснатото не наказва, 21 дни стигат до горд змей', () => {
  const { w, c, p } = start(); care(c); care(c); assert.equal(p.zmeyche.days, 1, 'денят на излюпването вече е броен'); let left = 20; const seen = new Set([0]);
  for (let i = 0; left; i++) { w.clock.t += DAY * (i % 3 === 2 ? 4 : 1); const was = p.zmeyche.days; care(c); care(c); care(c); assert.equal(p.zmeyche.days, was + 1); seen.add(p.zmeyche.stage); left--; }
  assert.equal(p.zmeyche.days, 21); assert.equal(p.zmeyche.stage, 6); assert.deepEqual([...seen], [0, 1, 2, 3, 4, 5, 6]); assert.equal(evs(c, 'grizha').filter((e) => e.up).length, 6); w.clock.t += 90 * DAY; w.run(600); assert.equal(p.zmeyche.stage, 6); assert.equal(c.log.findLast((m) => m.t === 'self' && m.zmeyche).zmeyche.cared, false);
  w.game.save(); const n = make(w.store.json, w.clock), d = n.join('igrach1', 'warrior', { old: true }); assert.deepEqual([d.p.zmeyche.days, d.p.zmeyche.stage], [21, 6]); care(d); assert.equal(d.p.zmeyche.days, 22); n.game.save(); const m = make(n.store.json, n.clock).join('igrach1', 'warrior', { old: true }); care(m); assert.equal(m.p.zmeyche.days, 22, 'ново влизане не брои втори път');
});
test('полунощ е в София, не по UTC; върнат часовник не дава втори ден и не заключва', () => {
  const { w, c, p } = start({}, Date.UTC(2027, 0, 10, 21, 59)); care(c); assert.equal(p.zmeyche.days, 1); w.clock.t += 2 * 60e3; care(c); assert.equal(p.zmeyche.days, 2, '00:01 в София'); w.clock.t -= 10 * 60e3; care(c); w.clock.t += 10 * 60e3; care(c); assert.equal(p.zmeyche.days, 2);
  const z = cleanZmeyche({ tint: 1, born: T0, days: 900, lastDay: '2099-01-01' }, T0 + 2 * DAY); assert.equal(z.days, 3, 'не повече от календарните'); assert.equal(z.lastDay, sofiaDay(T0 + 2 * DAY)); assert.equal(cleanZmeyche({ tint: 1, born: 5, days: 9000 }, Date.UTC(2026, 11, 3, 9)).days, 3, 'преди играта няма змейчета');
});
test('боклук в записа и в съобщенията не минава', () => {
  const z = cleanZmeyche({ tint: 1, born: T0, nr: { smelo: NaN, krotko: 1e9, __proto__: { x: 1 } }, top: ['smelo', 'constructor', 'smelo', 7], hrana: 1e9, nakiti: ['d_sledi', 'constructor', '__proto__', {}, 'd_sledi'], nakit: 'd_dar', den: { id: 'constructor', day: '2027-01-10' }, dn: [] }, T0);
  assert.deepEqual([z.nr.smelo, z.nr.krotko, z.top, z.hrana, z.nakiti, z.nakit, z.den], [0, 400, ['smelo'], 0, ['d_sledi'], null, null]); assert.equal(cleanZmeyche({ tint: 1, born: T0, den: { id: 'd_sledi', day: '2027-01-10', places: ['ongal'], n: 0 } }, T0).den, null, 'без места');
  const { c, p } = start(); const s = JSON.stringify(p.zmeyche); for (const how of [null, 5, {}, '__proto__', undefined]) care(c, how); for (const id of ['d_sledi', 'constructor', {}, undefined, 5]) c.send({ t: 'zmeyche', op: 'nakit', id }); care(c, 'hrani'); assert.equal(c.last('error').code, 'zmeyche'); assert.equal(JSON.stringify(p.zmeyche), s);
  const w = make(null, { t: T0 }), n = w.join('igrach2', 'mage'); n.send({ t: 'zmeyche', op: 'grizha', how: 'gali' }); assert.equal(n.last('error').code, 'zmeyche', 'без змейче');
});
test('приключението: дава се само, свършва веднъж, дава лакомство, украса и ден с грижа', () => {
  const { w, c, p } = start({ born: T0 - 3 * DAY }), z = p.zmeyche; z.lastDay = sofiaDay(T0 - DAY); w.run(600); assert.equal(z.den.id, dailyOf(sofiaDay(T0)).id); assert.equal(evs(c, 'den').length, 1); const xp = p.xp, gold = p.gold;
  setDaily(w, p, 'd_bilki'); for (let i = 0; i < 30; i++) did(w, p, 'gather'); assert.ok(z.den.done); assert.deepEqual([z.hrana, z.nakiti, z.days], [1, ['d_bilki'], 2]); assert.deepEqual([p.xp, p.gold], [xp, gold], 'без сила');
  c.send({ t: 'zmeyche', op: 'nakit', id: 'd_bilki' }); assert.equal(z.nakit, 'd_bilki'); care(c, 'hrani'); assert.equal(z.hrana, 0); assert.equal(z.days, 2, 'същият ден'); w.run(1000); assert.ok(z.den.done, 'второ в същия ден няма'); assert.equal(evs(c, 'den').filter((e) => e.f === 'done').length, 1);
});
test('приключението: места, стоене, ходене; скок не е ходене; неизиграното се сменя, започнатото в полунощ остава', () => {
  const { w, c, p } = start(), z = p.zmeyche, L = ['ongal_pasishte', 'ongal_val', 'ongal_mogila'], go = (id) => { put(w, p, POIS[id].x, POIS[id].z); w.run(600); };
  setDaily(w, p, 'd_sledi', L); go(L[1]); assert.equal(z.den.n, 0, 'едно след друго'); for (const id of L) go(id); assert.ok(z.den.done);
  setDaily(w, p, 'd_oblatsi', [L[0]]); go(L[0]); p.combatUntil = 0; w.run(95000, () => { p.combatUntil = 0; p.hp = p.maxHp; p.dead = false; }); assert.ok(z.den.done);
  setDaily(w, p, 'd_ehoto'); w.run(600); for (let i = 0; i < 20; i++) go(L[i % 2]); assert.equal(z.den.n, 0); put(w, p, POIS.ongal.x, POIS.ongal.z); w.run(600); w.run(10000, () => { p.x += 0.25; }); assert.ok(z.den.n > 40 && z.den.n < 55, String(z.den.n));
  const was = z.den.id; w.clock.t += DAY; w.run(600); assert.equal(z.den.id, was, 'започнатото се довършва'); z.den.n = 0; w.run(600); assert.equal(z.den.id, dailyOf(sofiaDay(w.clock.t)).id); assert.equal(z.days, 1, 'без грижа няма ден'); assert.equal(c.p.dead, false);
});
test('местата на деня са близо и по нивото, откъдето и да е героят', () => {
  for (const [home, level] of [['ongal', 1], ['ongal', 3], ['pliska', 10], ['odesos', 12], ['serdika', 34], ['philipopol', 50]]) { const { w, p } = start({}, T0 + ((16 - dayNo('2027-01-10') % 16) % 16) * DAY, level); assert.equal(dailyOf(sofiaDay(w.clock.t)).do, 'tour'); put(w, p, POIS[home].x, POIS[home].z); p.zmeyche.den = null; w.run(600); const l = p.zmeyche.den.places; if (process.env.SHOW) console.log(home, level, l.map((id) => id + ' ' + Math.round(Math.hypot(POIS[id].x - p.x, POIS[id].z - p.z))).join(', ')); assert.equal(l.length, 3, home); for (const id of l) { assert.ok(POIS[id].kind === 'city' || POIS[id].level <= Math.max(4, level + 2), `${home} ${id}`); assert.ok(Math.hypot(POIS[id].x - p.x, POIS[id].z - p.z) < 2500); } }
});
test('нравът идва от играта, расте с мярка и се мени бавно; скритото змейче не се учи', () => {
  const { w, p, c } = start({ born: T0 - 5 * DAY }), z = p.zmeyche; setDaily(w, p, 'd_ehoto'); for (let i = 0; i < 14; i++) did(w, p, 'kill'); assert.deepEqual(z.top, []); for (let i = 0; i < 200; i++) did(w, p, 'kill'); assert.deepEqual(z.top, ['smelo']); assert.equal(z.nr.smelo, 40);
  z.hide = true; for (let i = 0; i < 50; i++) did(w, p, 'gather'); assert.equal(z.nr.lyubopitno, 0); z.hide = false;
  for (let d = 0; d < 6; d++) { for (let i = 0; i < 40; i++) did(w, p, 'gather'); w.clock.t += DAY; care(c); if (d === 0) assert.equal(z.top[0], 'smelo', 'не се обръща за ден'); } assert.equal(z.top[0], 'lyubopitno'); assert.ok(z.nr.smelo > 0); w.run(500); assert.equal(c.log.findLast((m) => m.t === 'self' && m.zmeyche).zmeyche.nrav[0], 'lyubopitno');
});
test('вечерният час: 20:30 в София лете и зиме, вторият в 03:30, и при смяна на часа', () => {
  const at = (s) => { const v = nextVecher(Date.parse(s)); return [new Date(v.at).toISOString().slice(0, 16), v.far]; };
  assert.deepEqual(at('2027-01-10T12:00Z'), ['2027-01-10T18:30', false]); assert.deepEqual(at('2027-07-10T12:00Z'), ['2027-07-10T17:30', false]); assert.deepEqual(at('2027-01-10T18:40Z'), ['2027-01-10T18:30', false]); assert.deepEqual(at('2027-01-10T19:00Z'), ['2027-01-11T01:30', true]);
  assert.equal(new Date(sofiaAt('2027-03-28', 3, 30)).toISOString().slice(0, 16), '2027-03-28T01:30'); assert.equal(nextVecher(Date.parse('2027-01-10T12:00Z')).kind, nextVecher(Date.parse('2027-01-10T19:00Z')).kind); assert.notEqual(nextVecher(Date.parse('2027-01-11T12:00Z')).kind, nextVecher(Date.parse('2027-01-10T12:00Z')).kind);
});
