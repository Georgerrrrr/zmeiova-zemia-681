// Помощникът „Змейче“ в админ панела: само домакинът, само за себе си, без следа в истинските дни.
import test from 'node:test';
import assert from 'node:assert/strict';
import { make } from './nachalo-kit.mjs';
import { cleanZmeyche } from '../server/game/zmeyche.js';
import { keepZmeyche } from '../server/game/pazi.js';
import { QUESTS } from '../shared/data/index.js';
import { heightAt } from '../shared/world.js';
import { POIS } from '../shared/geo.js';

const PASS = 'tri-dumi-tuk1';
function enter(w, admin, old = false, user = 'domakin', name = 'Домакин') {
  const log = [], c = w.game.connect((o) => log.push(JSON.parse(JSON.stringify(o))), { ip: user, admin, close() {} }), last = (t) => log.findLast((m) => m.t === t); c.receive({ t: 'auth', mode: old ? 'login' : 'register', user, pass: PASS }); if (!old) c.receive({ t: 'createChar', name, race: 'bulgar', classId: 'warrior', look: { sex: 'm' } });
  const id = (last('chars') || last('authOk')).chars[0].id; c.receive({ t: 'enter', charId: id }); const p = [...w.world.players.values()].find((x) => x.charId === id);
  if (!old) { p.quests = { active: [], done: Object.values(QUESTS).filter((q) => q.spine).map((q) => q.id) }; w.world.place(p, POIS.ongal.x + 4, heightAt(POIS.ongal.x + 4, POIS.ongal.z + 40), POIS.ongal.z + 40); }
  return { p, log, last, c, send: (m) => c.receive(m), z: (what, o) => { c.receive({ t: 'admin', op: 'zmey', what, ...o }); w.run(300); } };
}
const key = (z) => JSON.stringify([z.days, z.stage, z.tint, z.born, z.lastDay, z.proba]);
const real = (w, days = 5) => cleanZmeyche({ tint: 2, born: w.clock.t - 9 * 864e5, days, name: 'Искра', lastDay: '2027-01-01' }, w.clock.t), make27 = (json, more) => make(json, { t: Date.UTC(2027, 0, 20, 9) }, more);

test('чужд играч, гост и официалният свят получават отказ', () => {
  const w = make27(), g = enter(w, false, false, 'gostenin', 'Гостенин'), before = key(g.p.zmeyche = real(w)); for (const what of ['den', 'golyam', 'bebe', 'dai', 'tsvyat', 'kachi', 'istina']) { g.z(what, { tint: 1 }); assert.match(g.last('error').msg, /домакина/); } assert.equal(key(g.p.zmeyche), before);
  const o = make27(null, { official: true }), a = enter(o, false), b = key(a.p.zmeyche = real(o)); a.z('golyam'); assert.match(a.last('error').msg, /домакина/); a.p.session.owner = true; a.z('golyam'); assert.match(a.last('error').msg, /официалния/); assert.equal(key(a.p.zmeyche), b);
  const h = enter(w, true); h.p.zmeyche = real(w); h.z('golyam', { id: g.p.id }); assert.equal(g.p.zmeyche.stage, real(w).stage, 'пипа само своето');
});
test('порасването отключва G; бебето го заключва; истинските дни и цвят остават', () => {
  const w = make27(), h = enter(w, true), { p } = h; p.zmeyche = real(w); const { days, born, lastDay, tint } = p.zmeyche, same = () => assert.deepEqual([p.zmeyche.days, p.zmeyche.born, p.zmeyche.lastDay, p.zmeyche.tint], [days, born, lastDay, tint]);
  h.send({ t: 'yazdi', op: 'kachi' }); assert.equal(p.yz, 0); h.z('den'); assert.equal(h.last('self').zmeyche.days, 6); h.z('golyam'); assert.equal(p.zmeyche.stage, 6); h.send({ t: 'yazdi', op: 'kachi' }); assert.equal(p.yz, 1); assert.ok(!p.zmeyche.ezda, 'истинското първо качване остава'); w.run(500);
  h.z('kachi'); assert.match(h.last('error').msg, /слез/); h.send({ t: 'yazdi', op: 'slez' }); const n = () => h.log.filter((m) => m.t === 'ev').flatMap((m) => m.list).filter((e) => e.id === 'yazda_parva').length, k = n(); assert.equal(k, 1); h.z('kachi'); assert.equal(p.yz, 1); assert.equal(n(), 2);
  h.z('bebe'); assert.equal(p.zmeyche.stage, 0); assert.equal(p.yz, 0, 'бебето не носи'); h.z('tsvyat', { tint: 5 }); assert.equal(h.last('self').zmeyche.tint, 5); same(); for (const t of [9, -1, 1.5, '1', null, NaN]) h.z('tsvyat', { tint: t }); for (const what of ['__proto__', 'constructor', null, {}, 7]) h.z(what); assert.equal(p.zmeyche.proba.tint, 5); same();
  h.z('istina'); assert.ok(!p.zmeyche.proba); assert.equal(p.zmeyche.stage, real(w).stage); same();
});
test('записът: след бебе и рестарт истинското е цяло; гост или официален свят не виждат проба', () => {
  const w = make27(), h = enter(w, true); h.p.zmeyche = real(w); h.z('golyam'); h.z('bebe'); h.send({ t: 'zmeyche', op: 'grizha', how: 'gali' }); assert.equal(h.p.zmeyche.days, 6, 'грижата брои и истинския ден'); assert.equal(h.p.zmeyche.proba.days, 2); h.c.close(); w.run(60e3); w.game.save(); const d = JSON.parse(w.store.json), acc = d.accounts.find((a) => a.zm); assert.equal(Object.values(acc.zm)[0].z.days, 6);
  const a = enter(make27(w.store.json), true, true); assert.equal(a.p.zmeyche.proba.days, 2); assert.equal(a.p.zmeyche.days, 6); for (const [adm, more] of [[false, {}], [false, { official: true }]]) { const b = enter(make27(w.store.json, more), adm, true); assert.ok(!b.p.zmeyche.proba); assert.equal(b.p.zmeyche.days, 6); assert.equal(b.p.zmeyche.tint, 2); }
});
test('дадено за проба: второ не се дава, не измества истинско и не остава при гост', () => {
  const w = make27(), h = enter(w, true); h.z('dai', { tint: 7 }); assert.equal(h.p.zmeyche, null); h.z('dai', { tint: 4 }); assert.equal(h.p.zmeyche.tint, 4); h.z('dai', { tint: 1 }); assert.match(h.last('error').msg, /Вече/); assert.equal(h.p.zmeyche.tint, 4); h.z('golyam'); h.send({ t: 'yazdi', op: 'kachi' }); assert.equal(h.p.yz, 1); h.send({ t: 'yazdi', op: 'slez' }); h.c.close(); w.run(60e3); w.game.save();
  assert.equal(enter(make27(w.store.json), false, true).p.zmeyche, null); const b = enter(make27(w.store.json), true, true); assert.equal(b.p.zmeyche.stage, 6); b.z('istina'); assert.equal(b.p.zmeyche, null);
  const q = () => ({ done: [], active: [] }), hero = { zmeyche: real(w), quests: q() }; keepZmeyche(hero, { zmeyche: cleanZmeyche({ tint: 4, born: w.clock.t, proba: { dar: true, days: 21 } }, w.clock.t), quests: q() }, () => false); assert.equal(hero.zmeyche.tint, 2);
});
