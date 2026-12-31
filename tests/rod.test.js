// Побратими: яйцето за приятел, родът, общият спомен и защитата от злоупотреба. Само в официалния свят.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../server/game/game.js';
import { cleanRod, netOf } from '../server/game/rod.js';
import { cleanZmeyche } from '../server/game/zmeyche.js';
import { webKeys } from '../client/js/core/accountkey.js';
import { QUESTS, SPOMENI } from '../shared/data/index.js';
import { POIS } from '../shared/world.js';

const LINE = Object.values(QUESTS).filter((q) => q.spine).map((q) => q.id), T0 = Date.UTC(2027, 0, 10, 9);
function world(json = null, t = T0, official = true) {
  const clock = { t }, store = { json, load() { return this.json && JSON.parse(this.json); }, save(d) { this.json = JSON.stringify(d); }, hash: (p) => 'h:' + p, verify: (p, s) => s === 'h:' + p }, g = createGame({ storage: store, now: () => clock.t, official });
  const run = (ms, each) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; each?.(); g.tick(); } };
  /** Влиза (или прави акаунт) и пуска героя; done: гръбнакът е минат и змейчето е излюпено сега. */
  const join = (user, { by = '', ip = 'ip-' + user, hero = user, done = true } = {}) => {
    const log = [], c = g.connect((o) => log.push(JSON.parse(JSON.stringify(o))), { ip, by, close() {} }), last = (k) => log.findLast((m) => m.t === k), send = (m) => c.receive(m); send({ t: 'auth', mode: 'app', app: webKeys(user, 'kon-reka-lampa', 'w').world, appUser: user, have: false });
    const list = () => (log.findLast((m) => m.t === 'chars' || m.t === 'authOk')).chars; if (!list().some((x) => x.name === hero)) send({ t: 'createChar', name: hero, race: 'bulgar', classId: 'warrior', look: {} }); send({ t: 'enter', charId: list().find((x) => x.name === hero).id }); const p = [...g.world.players.values()].find((x) => x.name === hero), s = { c, p, log, last, send, evs: (k) => log.filter((m) => m.t === 'ev').flatMap((m) => m.list).filter((e) => e.k === k) };
    if (done && !p.zmeyche) { clock.t += 1000; p.quests = { active: [], done: [...LINE] }; p.zmeyche = cleanZmeyche({ tint: 1, born: clock.t }, clock.t); } p.x = POIS.ongal.x + 4; p.z = POIS.ongal.z + 4; return s;
  };
  return { g, clock, store, run, join, save: () => { g.save(); return store.json; } };
}
const names = (s) => { s.p.rodAskAt = 0; s.send({ t: 'rod' }); return s.last('rod').list.map((x) => (x.me ? '*' : '') + (x.n ?? '?')).join(' '); }, self = (s) => s.log.filter((m) => m.t === 'self' || m.t === 'welcome').map((m) => (m.t === 'self' ? m.rod : m.you.rod)).findLast((r) => r !== undefined);
const far = (s, d) => { s.p.x += d; };

test('яйцето отива при поканения след гръбнака, веднъж; после и той има свое', () => {
  const w = world(), a = w.join('Асен'); w.run(1500); assert.deepEqual(self(a), null, 'преди първата промяна'); const b = w.join('Борис', { by: 'Асен', done: false }); far(b, 60); w.run(12000); assert.equal(b.evs('rod').length, 0, 'още е на гръбнака');
  b.p.quests = { active: [], done: [...LINE] }; b.p.zmeyche = cleanZmeyche({ tint: 1, born: w.clock.t }, w.clock.t); w.run(12000); assert.deepEqual(b.evs('rod').map((e) => [e.f, e.n]), [['ot', 'Асен']]); assert.deepEqual(a.evs('rod').map((e) => [e.f, e.n]), [['na', 'Борис']]);
  assert.deepEqual(self(a), { dar: false, ot: null, otHid: false, na: 'Борис', naHid: false, hide: false }); assert.deepEqual(self(b), { dar: true, ot: 'Асен', otHid: false, na: null, naHid: false, hide: false });
  const c = w.join('Вида', { by: 'Асен' }); far(c, 60); w.run(12000); assert.equal(c.evs('rod').length, 0, 'едно яйце, един приятел'); const d = w.join('Гроздан', { by: 'Борис' }); far(d, 120); w.run(12000); assert.equal(names(d), 'Асен Борис *Гроздан'); assert.equal(names(a), '*Асен Борис Гроздан'); assert.ok(!JSON.stringify(a.last('rod')).includes(b.p.uid));
  assert.equal(a.p.gold, 10); const n = world(w.save(), w.clock.t), a2 = n.join('Асен'); assert.equal(names(a2), '*Асен Борис Гроздан'); n.run(600); assert.equal(n.g.world.players.size, 1);
});
test('канещият може да не е в играта; без змейче яйцето чака', () => {
  const w = world(), a = w.join('Асен', { done: false }); w.run(500); const b = w.join('Борис', { by: 'Асен' }); w.run(12000); assert.equal(b.evs('rod').length, 0); a.p.quests = { active: [], done: [...LINE] }; a.p.zmeyche = cleanZmeyche({ tint: 1, born: w.clock.t }, w.clock.t); a.send({ t: 'leave' }); w.run(12000); assert.equal(names(b), 'Асен *Борис');
});
test('право да не се показваш: името го няма никъде, мястото в редицата остава, пази се в записа', () => {
  const w = world(), a = w.join('Асен'), b = w.join('Борис', { by: 'Асен' }); w.run(12000); const c = w.join('Вида', { by: 'Борис' }); w.run(12000); b.send({ t: 'rod', op: 'hide' }); w.run(600); assert.equal(names(a), '*Асен ? Вида'); assert.equal(names(b), 'Асен *Борис Вида'); assert.deepEqual([self(a).na, self(a).naHid, self(c).ot, self(c).otHid], [null, true, null, true]); assert.ok(!JSON.stringify([a.last('rod'), c.last('rod')]).includes('Борис'));
  const n = world(w.save(), w.clock.t), a2 = n.join('Асен'); assert.equal(names(a2), '*Асен ? Вида'); const b2 = n.join('Борис'); b2.send({ t: 'rod', op: 'show' }); assert.equal(names(a2), '*Асен Борис Вида'); w.g.save(); for (const m of [{ op: 5 }, { op: '__proto__' }, { op: null }]) b2.send({ t: 'rod', ...m }); assert.equal(names(a2), '*Асен Борис Вида');
});
test('изтрит герой и изтрит акаунт изчезват от рода, а дарилият пак има яйце', () => {
  const w = world(), a = w.join('Асен'), b = w.join('Борис', { by: 'Асен' }); w.run(12000); const c = w.join('Вида', { by: 'Борис' }), d = w.join('Гроздан', { by: 'Борис', done: false }); w.run(12000); assert.equal(names(a), '*Асен Борис Вида');
  b.send({ t: 'deleteAccount', app: webKeys('Борис', 'kon-reka-lampa', 'w').world, sure: true }); w.run(600); if (w.g.world.players.has(b.p.id)) assert.fail(JSON.stringify(b.last('error'))); assert.equal(names(a), '*Асен'); assert.equal(names(c), '*Вида'); assert.equal(self(a).dar, true); const j = JSON.parse(w.save()); assert.equal(j.rod.length, 0); assert.ok(!JSON.stringify(j).includes('Борис') && !JSON.stringify(j).includes('борис'), 'нищо не остава'); assert.ok(d.p);
});
test('злоупотреба: сам себе си, стар герой, много от един адрес, кръг, друг свят', () => {
  const w = world(), a = w.join('Асен', { ip: '2.2.2.2' }); w.join('Асен', { by: 'Асен', ip: '2.2.2.2' }); w.run(12000); const j = JSON.parse(w.save()); assert.equal(j.rod.length, 0); assert.ok(!j.accounts[0].rodBy);
  const o = w.join('Орлин', { ip: '3.3.3.3' }); w.run(1000); o.send({ t: 'leave' }); const o2 = w.join('Орлин', { by: 'Асен', ip: '3.3.3.3' }); w.run(12000); assert.equal(o2.evs('rod').length, 0, 'змейчето е отпреди поканата'); const o3 = (o2.send({ t: 'leave' }), w.join('Орлин', { by: 'Асен', ip: '3.3.3.3', hero: 'Орлица' })); w.run(12000); assert.equal(o3.evs('rod').length, 0, 'акаунтът не е нов');
  const chain = ['Един', 'Двама', 'Трима', 'Четирима']; let by = 'Асен', n = 0; for (const u of chain) { const s = w.join(u, { by, ip: '9.9.9.9' }); w.run(12000); n += s.evs('rod').length ? 1 : 0; by = u; } const got = JSON.parse(w.save()).rod.length; assert.ok(got <= 2 && got >= 1, 'от един адрес: ' + got); assert.ok(a.p);
  assert.equal(netOf('2001:db8:1:2:3::4'), netOf('2001:db8:1:2:9::1')); assert.equal(netOf('::ffff:1.2.3.4'), '1.2.3.4');
  const u = (c) => c.repeat(32), l = (x, y) => ({ a: u(x), b: u(y), at: 1 }), all = () => true; assert.equal(cleanRod([l('a', 'b'), l('b', 'c'), l('c', 'a')], all).ot.size, 2, 'кръг'); assert.equal(cleanRod([l('a', 'a'), l('a', 'b'), l('a', 'c'), l('d', 'b'), null, { a: '__proto__', b: 5 }], all).ot.size, 1); assert.equal(cleanRod([l('a', 'b')], (x) => x !== u('b')).ot.size, 0); assert.equal(cleanRod('x', all).ot.size, 0);
  const p = world(null, T0, false), x = p.join('Асен'), y = p.join('Борис', { by: 'Асен' }); p.run(12000); assert.equal(y.evs('rod').length, 0); assert.ok(!self(x)); x.send({ t: 'rod' }); assert.equal(x.last('rod').list.length, 1);
});
test('общият спомен: заедно и спокойно 20 секунди; всеки вижда своята половина, после целия', () => {
  const w = world(), a = w.join('Асен'), b = w.join('Борис', { by: 'Асен' }), quiet = () => { for (const s of [a, b]) { s.p.combatUntil = 0; s.p.hp = s.p.maxHp; } }; far(b, 40); w.run(13000, quiet); const has = (s) => s.p.quests.active.some((q) => q.id === 'q_n_spomen'); assert.ok(has(a) && has(b)); assert.equal(a.evs('spomen').length, 0, 'далеч');
  b.p.x = a.p.x + 2; b.p.z = a.p.z; w.run(5000, quiet); assert.deepEqual([a, b].map((s) => s.evs('spomen').map((e) => e.half + e.f).join()), ['gorehalf', 'doluhalf']); far(b, 3); w.run(1100, quiet); assert.equal(b.p.spomen, null, 'мърдането го буди'); w.run(26000, quiet);
  for (const s of [a, b]) { assert.equal(s.evs('spomen').at(-1).f, 'cyal'); assert.deepEqual(s.p.zmeyche.spomeni, ['ogan']); assert.ok(s.p.zmeyche.nakiti.includes('ogan') && !has(s) && s.p.quests.done.includes('q_n_spomen')); assert.deepEqual([s.p.xp, s.p.gold], [0, 10]); s.send({ t: 'zmeyche', op: 'nakit', id: 'ogan' }); assert.equal(s.p.zmeyche.nakit, 'ogan'); }
  w.run(30000, quiet); assert.equal(a.evs('spomen').filter((e) => e.f === 'cyal').length, 1, 'веднъж');
  const c = w.join('Вида', { by: 'Борис' }); w.run(12000, quiet); c.p.x = b.p.x + 1; c.p.z = b.p.z; w.run(26000, () => { quiet(); c.p.combatUntil = 0; }); assert.deepEqual(c.p.zmeyche.spomeni, ['ogan'], 'средният сънува и с втория'); assert.equal(b.p.zmeyche.spomeni.length, 1); assert.ok(SPOMENI.ogan.ms === QUESTS.q_n_spomen.objectives[0].sec * 1000);
});
test('споменът: отказан не се натрапва, а изтрит побратим не оставя заключена поръка', () => {
  const w = world(), a = w.join('Асен'), b = w.join('Борис', { by: 'Асен' }); far(b, 50); w.run(13000); const has = (s) => s.p.quests.active.some((q) => q.id === 'q_n_spomen'); a.send({ t: 'quest', op: 'abandon', id: 'q_n_spomen' }); w.run(5000); assert.ok(!has(a) && has(b)); a.send({ t: 'quest', op: 'accept', id: 'q_n_spomen' }); assert.ok(!has(a));
  a.send({ t: 'leave' }); w.run(1000); a.send({ t: 'deleteChar', charId: a.p.charId }); w.run(2500); assert.ok(!has(b)); assert.equal(names(b), '*Борис');
});
/** Записът, както го оставя по-стар сървър: акаунтите са цели, героите са без новите полета, а списъкът на рода го няма. */
const gives = (w, s) => { const T = [...w.g.world.entities.values()].find((e) => e.npc === 'tamira' || e.npcId === 'tamira'); w.g.world.place(s.p, T.x + 1, T.y, T.z); s.p.sync = null; s.send({ t: 'interact', id: T.id }); return s.last('npc').offers.includes('q_n_dar'); };
const stariya = (json, zm = true) => { const j = JSON.parse(json); delete j.rod; for (const c of j.chars) { delete c.zmeyche; delete c.rodHide; } if (!zm) for (const a of j.accounts) delete a.zm; return JSON.stringify(j); };
test('по-стар сървър изпуска змейчето и рода: при връщането са същите; без копие Тамира пак дава яйце', () => {
  const w = world(), a = w.join('Асен'), b = w.join('Борис', { by: 'Асен' }); w.run(12000); Object.assign(b.p.zmeyche, { name: 'Искра', tint: 5 }); b.send({ t: 'rod', op: 'hide' }); const json = w.save(); assert.ok(a.p);
  const n = world(stariya(json), w.clock.t), b2 = n.join('Борис', { done: false }), a2 = n.join('Асен', { done: false }); assert.deepEqual([b2.p.zmeyche.name, b2.p.zmeyche.tint, b2.p.rodHide], ['Искра', 5, true]); assert.equal(names(a2), '*Асен ?'); assert.ok(!gives(n, b2));
  const m = world(stariya(json, false), w.clock.t), c = m.join('Борис', { done: false }); assert.equal(c.p.zmeyche, null); assert.ok(gives(m, c)); assert.equal(m.join('Нов', { done: false }).p.quests.active[0].id, 'q_n_rog');
  const x = JSON.parse(json); for (const bad of [5, [], { constructor: 1 }, { [b.p.uid]: 7 }, { [b.p.uid]: { z: 'x', a: '__proto__' } }]) { x.accounts.forEach((q) => { q.zm = bad; }); assert.equal(world(stariya(JSON.stringify(x)), w.clock.t).join('Борис', { done: false }).p.zmeyche, null); }
  b2.send({ t: 'leave' }); n.run(1000); b2.send({ t: 'deleteChar', charId: b2.p.charId }); assert.ok(!JSON.parse(n.save()).accounts.find((q) => q.name === 'Борис' || q.key === 'борис')?.zm, 'изтритият герой не оставя копие');
});
test('донесен от по-стара версия герой не губи змейчето, а цветът не се тегли втори път', () => {
  const w = world(null, T0, false), a = w.join('Асен'); Object.assign(a.p.zmeyche, { name: 'Искра', tint: 5 }); w.run(1000); a.send({ t: 'leave' }); w.run(500); const saved = () => JSON.parse(w.save()).chars.find((x) => x.id === a.p.charId), { uid } = saved();
  const bring = (f) => { const h = JSON.parse(JSON.stringify(saved())); h.v = 1; h.rev += 5; f(h); w.clock.t += 5000; a.send({ t: 'heroBring', hero: h }); return saved(); };
  let c = bring((h) => { h.gold = 77; delete h.zmeyche; h.quests = { active: [], done: ['q_on_hands'] }; }); assert.equal(c.gold, 77, 'донесеното е прието'); assert.deepEqual([c.uid, c.zmeyche.name, c.zmeyche.tint], [uid, 'Искра', 5]); assert.ok(LINE.every((q) => c.quests.done.includes(q)) && c.quests.done.includes('q_on_hands'));
  c = bring((h) => { h.zmeyche = { ...h.zmeyche, tint: 2, born: h.zmeyche.born + 9e5, name: 'Друга' }; }); assert.deepEqual([c.zmeyche.name, c.zmeyche.tint], ['Искра', 5]); c = bring((h) => { h.zmeyche.name = 'Роса'; }); assert.equal(c.zmeyche.name, 'Роса', 'същото змейче носи новото си име');
});
test('срещата по покана: веднъж завинаги за канещ; пълна или чужда дружина не я изхабява', () => {
  const w = world(), a = w.join('Асен'), b = w.join('Борис', { by: 'Асен' }), quiet = () => { for (const p of w.g.world.players.values()) { p.combatUntil = 0; p.hp = p.maxHp; } }, ask = () => { b.log.length = 0; w.run(6 * 60e3, quiet); if (!b.last('pokana')) return false; b.send({ t: 'pokana' }); a.send({ t: 'pokana', yes: true }); return true; }; far(b, 60);
  const join = (q, p) => { p.p.invite = null; q.send({ t: 'party', op: 'invite', name: p.p.name }); p.send({ t: 'party', op: 'accept' }); assert.equal(p.p.party, q.p.party); };
  const others = ['Вида', 'Гроздан', 'Дона', 'Елен'].map((u) => w.join(u)); for (const o of others) join(a, o); const x = b.p.x; assert.ok(ask()); assert.ok(!b.p.party && Math.abs(b.p.x - x) < 5, 'не се мести'); assert.match(b.log.map((m) => m.text || '').join(), /пълна/); assert.match(a.last('error').msg, /пълна/);
  others[0].send({ t: 'party', op: 'leave' }); join(others[0], b); assert.ok(ask()); assert.match(b.log.map((m) => m.text || '').join(), /друга дружина/); b.send({ t: 'party', op: 'leave' }); assert.equal(b.p.party, null); assert.ok(ask()); assert.equal(b.p.party, a.p.party); assert.ok(Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z) < 25);
  b.send({ t: 'leave' }); w.run(1000); const b2 = w.join('Борис', { by: 'Асен' }); far(b2, 90); w.run(6 * 60e3, quiet); assert.ok(!b2.last('pokana'), 'същата връзка не вика пак'); const n = world(w.save(), w.clock.t); n.join('Асен'); const b3 = n.join('Борис', { by: 'Асен' }); far(b3, 90); n.run(12000); assert.ok(!b3.last('pokana'), 'и след рестарт');
});
