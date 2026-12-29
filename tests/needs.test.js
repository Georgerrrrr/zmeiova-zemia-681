// Какво иска целта освен самото убиване: дарът за олтара и „само нощем“ се виждат като редове с брояч.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { DAY_MS, isNight } from '../shared/constants.js';
import { ITEMS, MOBS, NPCS, QUESTS } from '../shared/data/index.js';
import { POIS } from '../shared/geo.js';
globalThis.matchMedia ??= () => ({ matches: false }); globalThis.localStorage ??= { getItem: () => null, setItem() {} }; globalThis.location ??= { protocol: 'http:', host: 'x', search: '' };
// в браузъра /shared е до /js; тук папката е една нагоре
register('data:text/javascript,' + encodeURIComponent("export const resolve = (s, c, next) => next(s.replace(/^\\.\\.\\/\\.\\.\\/shared/, '../../../shared'), c);"));
const { state } = await import('../client/js/core/state.js'), { needsOf } = await import('../client/js/core/questneeds.js');
const kills = (f) => Object.values(QUESTS).flatMap((q) => q.objectives.filter((o) => o.kind === 'kill' && f(MOBS[o.mob])).map((o) => [q, o]));

test('дарът за олтара е ред с брояч по раницата', () => {
  const l = kills((m) => m.offering); assert.equal(l.length, 6);
  for (const [q, o] of l) {
    const { item, qty } = MOBS[o.mob].offering, row = () => needsOf(o)[0];
    state.me = { inventory: [null, { item, qty: 2 }] }; state.ents = new Map();
    assert.deepEqual([row().k, row().n, row().done], [2, qty, false], q.id); assert.ok(row().text.includes(ITEMS[item].name) && row().text.includes(Object.values(POIS).find((p) => p.boss === o.mob).name), row().text);
    state.me.inventory[0] = { item, qty: 9 }; assert.deepEqual([row().k, row().done], [qty, true], q.id);
    state.me.inventory = []; state.ents.set(1, { mob: o.mob }); assert.equal(row().done, true, 'повикан е: дарът е даден');
    state.ents.get(1).dead = true; assert.equal(row().done, false); assert.deepEqual(needsOf(o, o.count), [], 'изпълнена цел не иска нищо');
  }
});
test('„само нощем“ казва колко остава до мрак или до зора', () => {
  const l = kills((m) => m.night); assert.equal(l.length, 4); const real = state.serverTime; state.me = { inventory: [] }; state.ents = new Map();
  try {
    for (const [, o] of l) for (let i = 0; i < 40; i++) {
      const t = DAY_MS * (7 + i / 40) + 1; state.serverTime = () => t; const [x] = needsOf(o), n = +x.text.match(/\d+/)[0];
      assert.equal(x.night, isNight(t)); assert.notEqual(isNight(t + n * 60000 + 1), isNight(t), 'след толкова минути е обратното'); if (n > 1) assert.equal(isNight(t + (n - 1) * 60000 - 1), isNight(t));
    }
  } finally { state.serverTime = real; }
  assert.deepEqual(needsOf({ kind: 'collect', item: 'wood', count: 3 }), []); assert.deepEqual(needsOf({ kind: 'kill', mob: 'valk', count: 3 }), []);
});
test('гетската гробница се поръчва и предава в Доростол, до самата нея', () => {
  for (const id of ['q_getae', 'q_getae_king']) for (const n of [QUESTS[id].giver, QUESTS[id].turnIn]) assert.equal(NPCS[n].city, 'dorostol', id);
  assert.deepEqual(QUESTS.q_getae.requires, ['q_chronicle']); assert.deepEqual(QUESTS.q_getae_king.requires, ['q_getae']);
});
test('предметите са без турски думи', () => {
  for (const i of Object.values(ITEMS)) assert.doesNotMatch(i.name + ' ' + i.desc, /кеси|калпа[кц]|ямурлук|торб|чорб|курбан|чувал|(^|[^а-я])чан(ове|та|ти)|муска|пафт|бо[зс]дуган|гердан|елек(а|ът)?([^а-я]|$)|потур|халк|халчест|колан|джоб|терлиц|гайтан|шише|ловджий|кехлибар|късмет/i, i.id);
});
