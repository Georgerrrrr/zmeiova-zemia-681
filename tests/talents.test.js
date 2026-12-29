// Таланти: сметките, боят, даденото умение, записът, лентата и злонамерените съобщения. Талантите тук са измислени, за да не зависят от данните на играта.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCombat } from '../server/game/combat-core.js';
import { buildAI } from '../server/game/ai-core.js';
import { createGame } from '../server/game/game.js';
import { cleanHero } from '../server/game/heroes.js';
import { cleanTalents, knowsAbility, abilitiesOf } from '../server/game/accounts.js';
import { TALENTS, ABILITIES } from '../shared/data/index.js';
import { talentPointsAt, TALENT_GATE, talentMods, abilityFor, deriveStats, armorReduction, mobDamageAt, mobHpAt } from '../shared/formulas.js';

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg || ''} ${a} ≠ ${b}`);
const byId = (o) => { for (const k in o) o[k].id = k; return o; };

// ---------- сметки ----------
test('точки и ред: по една на ниво, 39 на четиридесето', () => {
  assert.deepEqual([1, 2, 7, 22, 40].map(talentPointsAt), [0, 1, 6, 21, 39]); assert.equal(TALENT_GATE, 5);
});

test('talentMods и abilityFor: събират по степени, не пипат данните, общите умения остават', () => {
  const T = { a: { mods: [{ abilities: ['x'], damage: 0.1, cost: -0.05 }, { abilities: 'all', crit: 0.02 }] }, b: { mods: [{ abilities: ['x', 'y'], cooldown: -0.1, castTime: -0.2 }] }, c: { perRank: { hp: 1 } } };
  const zero = { damage: 0, heal: 0, crit: 0, cost: 0, cooldown: 0, castTime: 0, duration: 0, absorb: 0 };
  assert.deepEqual(talentMods({}, 'x', T), zero); assert.deepEqual(talentMods(undefined, 'x', T), zero); assert.deepEqual(talentMods({ nyama: 3 }, 'x', T), zero);
  assert.deepEqual(talentMods({ a: 3, b: 2, c: 1 }, 'x', T), { ...zero, damage: 0.3, cost: -0.15, crit: 0.06, cooldown: -0.2, castTime: -0.4 });
  const ab = Object.freeze({ id: 'x', cost: 30, cooldown: 10, castTime: 2, range: 20 });
  assert.deepEqual(abilityFor(ab, { a: 2, b: 1 }, T), { id: 'x', cost: 27, cooldown: 9, castTime: 1.6, range: 20 });
  assert.equal(abilityFor(ab, { b: 40 }, T).castTime, 0, 'под нулата не слиза');
  const home = { id: 'x', common: true, cooldown: 60 }; assert.deepEqual(abilityFor(home, { b: 2 }, T), home);
});

test('deriveStats: заплаха, живот от щетите, сила на критичния', () => {
  const c = { classId: 'warrior', race: 'slav', level: 10, equipment: {}, talents: {}, foods: [] }, s = deriveStats(c);
  assert.deepEqual([s.threat, s.leech, s.critDamage], [1, 0, 0]);
  TALENTS.t_try = { id: 't_try', perRank: { threat: 0.2, leech: 0.01, critDamage: 0.1 } };
  try { const q = deriveStats({ ...c, talents: { t_try: 3 } }); near(q.threat, 1.6); near(q.leech, 0.03); near(q.critDamage, 0.3); } finally { delete TALENTS.t_try; }
});

// ---------- бой с изкуствени данни ----------
const fx = (o) => ({ classId: 'hero', level: 1, school: 'nature', cost: 0, cooldown: 0, castTime: 0, gcd: false, range: 20, target: 'enemy', area: null, anim: 'cast', vfx: 'none', color: '#ffffff', ...o });
const dmg = (o) => ({ kind: 'damage', base: 100, power: 0, ...o }), put = (aura, to = 'target') => ({ kind: 'aura', aura, to });
const AB = () => byId({
  hit: fx({ effects: [dmg()] }), other: fx({ effects: [dmg()] }), loud: fx({ threat: 3, effects: [dmg()] }), finish: fx({ effects: [dmg({ below: 0.3, mult: 2 })] }),
  bolt: fx({ cost: 40, cooldown: 10, castTime: 2, effects: [dmg()] }), mend: fx({ target: 'ally', effects: [{ kind: 'heal', base: 100, power: 0 }] }),
  dot: fx({ threat: 2, effects: [put('dot')] }), hot: fx({ target: 'ally', effects: [put('hot')] }), shield: fx({ target: 'self', effects: [put('shield', 'self')] }),
  gift: fx({ talent: true, effects: [dmg()] }), m_hit: fx({ classId: null, effects: [dmg({ base: 10 })] }),
});
const AU = byId({
  dot: { debuff: true, duration: 4, maxStacks: 1, tick: { every: 1, damage: 10, power: 0, school: 'nature' } }, hot: { debuff: false, duration: 4, maxStacks: 1, tick: { every: 1, heal: 10, power: 0, school: 'nature' } },
  shield: { debuff: false, duration: 10, maxStacks: 1, absorb: { base: 100, power: 0 } }, fury: { debuff: false, duration: 5, maxStacks: 5, mods: { damageDealt: 1.5 } }, weak: { debuff: true, duration: 5, maxStacks: 5, mods: { damageTaken: 2 } },
});
const MB = byId({ deer: { name: 'м', level: [3, 3], hp: 1e5, damage: 10, attackSpeed: 1.5, range: 2.5, speed: 5, aggro: 0, behavior: 'passive', leash: 30, xp: 10, gold: [0, 1], regions: ['r'], count: 0, pack: [1, 1], loot: [], model: { shape: 'wolf', scale: 1 } } });
const flat = { heightAt: () => 0, isWalkable: () => true, inSafeZone: () => false, regionAt: () => 'r', POIS: { c: { id: 'c', kind: 'city', x: 0, z: 0, radius: 60, start: true } } };

function arena(T, roll = 0.5) {
  const deps = { ABILITIES: AB(), AURAS: AU, MOBS: MB, CLASSES: { hero: { role: 'dps', resource: 'mana', resRegen: 0 } }, ITEMS: {}, PIECES: {}, TALENTS: byId(T), armorReduction, mobDamageAt, mobHpAt, ...flat };
  let n = 0;
  const w = { now: 1e6, entities: new Map(), players: new Map(), structures: new Map(), evs: [], rng: () => w.roll, roll, newId: () => ++n, add: (e) => w.entities.set(e.id, e), remove: (id) => w.entities.delete(id), nearby: (x, z, r) => [...w.entities.values()].filter((e) => Math.hypot(e.x - x, e.z - z) <= r),
    emit: (e) => w.evs.push(e), emitAll() {}, send() {}, toast() {}, dirty() {}, place(p, x, y, z) { Object.assign(p, { x, y, z }); }, gainXp() {}, onMobKilled() {}, onPlayerDied() {}, recalc(p) { p._tal = null; }, structuresNear: () => [], sameParty: (a, b) => a.party != null && a.party === b.party };
  const C = w.combat = buildCombat(w, deps); w.ai = buildAI(w, C, deps);
  w.run = (ms) => { for (let t = 0; t < ms; t += 50) { w.now += 50; C.tick(); } };
  w.player = (talents, o = {}, stats = {}) => {
    const p = { id: w.newId(), kind: 'player', classId: 'hero', race: 'slav', x: 0, y: 0, z: 0, yaw: 0, anim: 'idle', level: 30, hp: 1000, maxHp: 1000, res: 100, maxRes: 100, stamina: 100, maxStamina: 100, auras: [], cast: null, target: null, dead: false, combatUntil: 0, talents,
      stats: { power: 0, armor: 0, crit: 0, hpRegen: 0, speed: 1, damageDealt: 1, damageTaken: 1, healingDone: 1, cooldown: 1, attackSpeed: 1, weapon: { kind: 'sword', damage: [5, 5], speed: 2, range: 0.1 }, ...stats }, equipment: {}, cooldowns: {}, gcdUntil: 0, attacking: false, nextSwing: 0, blocking: false, dodgeUntil: 0, pvp: false, ...o };
    w.players.set(p.id, p); w.add(p); return p;
  };
  w.foe = () => { const m = w.ai.summon('deer', 0, 3); m._wander = Infinity; m.stats.crit = 0; m.stats.armor = 0; return m; };
  w.took = (e, fn) => { const a = e.hp; fn(); return a - e.hp; };
  return w;
}
const stacks = (e, id) => e.auras.find((a) => a.aura === id)?.stacks || 0;

test('mods: щети, критичен, лечение само за своето умение', () => {
  const w = arena({ t: { mods: [{ abilities: ['hit'], damage: 0.1, crit: 0.2 }, { abilities: ['mend'], heal: 0.25 }] } }), p = w.player({ t: 2 }), m = w.foe(), C = w.combat;
  assert.equal(w.took(m, () => C.cast(p, 'hit', m.id)), 120); assert.equal(w.took(m, () => C.cast(p, 'other', m.id)), 100);
  w.roll = 0.39; assert.equal(w.took(m, () => C.cast(p, 'hit', m.id)), 180, 'критичен'); assert.equal(w.took(m, () => C.cast(p, 'other', m.id)), 100);
  p.hp = 100; C.cast(p, 'mend'); assert.equal(p.hp, 250);
  p.talents = {}; assert.equal(w.took(m, () => C.cast(p, 'hit', m.id)), 100, 'без талант');
});

test('mods: цена, презареждане, каст; кастът се плаща по същата сметка', () => {
  const w = arena({ t: { mods: [{ abilities: 'all', cost: -0.1, cooldown: -0.1, castTime: -0.25 }] } }), p = w.player({ t: 2 }), m = w.foe(), C = w.combat;
  p.res = 32; assert.ok(C.cast(p, 'bolt', m.id), 'стига му за намалената цена'); assert.equal(p.cast.end - p.cast.start, 1000);
  w.run(1050); assert.equal(p.cast, null); assert.equal(p.res, 0); assert.ok(m.hp < m.maxHp); assert.ok(Math.abs(p.cooldowns.bolt - w.now - 8000) <= 100);
  const q = w.player({ t: 4 }); assert.ok(C.cast(q, 'bolt', m.id)); assert.equal(q.cast, null, 'без време за каст излиза веднага'); assert.equal(q.res, 76);
});

test('mods: времетраене, поглъщане и тиковете', () => {
  const w = arena({ t: { mods: [{ abilities: 'all', duration: 0.5, absorb: 0.3, damage: 0.2, heal: 0.4 }] } }), p = w.player({ t: 1 }), m = w.foe(), C = w.combat;
  C.cast(p, 'shield'); assert.equal(p.auras[0].absorb, 130); assert.equal(p.auras[0].until - w.now, 15000);
  C.cast(p, 'dot', m.id); assert.equal(m.auras[0].until - w.now, 6000); assert.equal(w.took(m, () => w.run(6100)), 72, 'шест тика по 12');
  p.hp = 500; p.combatUntil = 9e15; C.cast(p, 'hot'); w.run(6100); assert.equal(p.hp, 584);
  assert.equal(m.auras.length, 0);
});

test('довършване: mult само под прага; critDamage вдига критичния', () => {
  const w = arena({}), p = w.player({}, {}, { critDamage: 0.5 }), m = w.foe(), C = w.combat;
  assert.equal(w.took(m, () => C.cast(p, 'finish', m.id)), 100); m.hp = m.maxHp * 0.3; assert.equal(w.took(m, () => C.cast(p, 'finish', m.id)), 100); assert.equal(w.took(m, () => C.cast(p, 'finish', m.id)), 200);
  p.stats.crit = 1; assert.equal(w.took(m, () => C.cast(p, 'hit', m.id)), 200); p.hp = 100; C.cast(p, 'mend'); assert.equal(p.hp, 300);
});

test('заплаха: stats.threat × ability.threat, тикове и лечение', () => {
  const w = arena({}), a = w.player({}, { party: 1 }), b = w.player({}, { party: 1 }, { threat: 2 }), m = w.foe(), C = w.combat, th = (p) => m.threat.get(p.id) || 0;
  const add = (p, fn) => { const x = th(p); fn(); return th(p) - x; };
  C.cast(a, 'hit', m.id); C.cast(b, 'hit', m.id); m.state = 'chase';
  assert.equal(add(a, () => C.cast(a, 'hit', m.id)), 100); assert.equal(add(b, () => C.cast(b, 'hit', m.id)), 200); assert.equal(add(a, () => C.cast(a, 'loud', m.id)), 300); assert.equal(add(b, () => C.cast(b, 'loud', m.id)), 600);
  C.cast(b, 'dot', m.id); assert.equal(add(b, () => w.run(1050)), 40, 'тикът пази множителите');
  a.hp = 500; a.combatUntil = w.now + 5000; assert.equal(add(b, () => C.cast(b, 'mend', a.id)), 100, 'лечението е наполовина'); a.hp = 500; assert.equal(add(a, () => C.cast(a, 'mend', a.id)), 50);
});

test('leech: дял от нанесеното, трупа дробното, не върти proc и не брои излишното', () => {
  const w = arena({ t: { proc: { on: 'heal', chance: 1, icd: 1000, aura: 'fury' } } }), p = w.player({ t: 1 }, { hp: 500 }, { leech: 0.005 }), m = w.foe(), C = w.combat;
  C.cast(p, 'hit', m.id); assert.equal(p.hp, 500); C.cast(p, 'hit', m.id); assert.equal(p.hp, 501); assert.equal(stacks(p, 'fury'), 0);
  p.stats.leech = 0.5; m.hp = 40; C.cast(p, 'hit', m.id); assert.ok(m.dead); assert.equal(p.hp, 521, 'само от останалата кръв'); assert.equal(stacks(p, 'fury'), 0);
});

test('proc: hit, crit, kill, cast, heal, block, parry, hurt', () => {
  const w = arena(Object.fromEntries(['hit', 'crit', 'kill', 'cast', 'heal', 'block', 'parry', 'hurt'].map((on) => [on, { proc: { on, chance: 1, icd: 1000, res: 1 } }]))), C = w.combat;
  const fired = (p) => Object.keys(p._procAt || {}).sort().join(), one = (stats) => w.player({ hit: 1, crit: 1, kill: 1, cast: 1, heal: 1, block: 1, parry: 1, hurt: 1 }, {}, stats);
  let p = one(), m = w.foe(); C.cast(p, 'hit', m.id); assert.equal(fired(p), 'cast,hit');
  p = one({ crit: 1 }); C.cast(p, 'hit', m.id); assert.equal(fired(p), 'cast,crit,hit');
  p = one(); m.hp = 5; C.cast(p, 'hit', m.id); assert.equal(fired(p), 'cast,hit,kill');
  p = one(); p.hp = 5; C.cast(p, 'mend'); assert.equal(fired(p), 'cast,heal');
  p = one(); C.cast(p, 'mend'); assert.equal(fired(p), 'cast', 'пълен живот: няма лечение');
  m = w.foe(); const swing = (q) => C.dealDamage(m, q, 10, { school: 'physical', crit: false });
  p = one(); swing(p); assert.equal(fired(p), 'hurt'); w.roll = 0;
  p = one({ parry: 0.4 }); swing(p); assert.equal(fired(p), 'parry'); p = one({ block: 0.4 }); swing(p); assert.equal(fired(p), 'block,hurt');
  p = one(); C.dealDamage(p, p, 10, { noMods: true, dot: true }); assert.equal(fired(p), '', 'падане и давене'); C.dealDamage(p, m, 10); assert.equal(fired(p).includes('hit'), true, 'и удар с оръжие');
});

test('proc: ефекти, шанс за степен, презареждане, филтър по умение', () => {
  const w = arena({ t: { proc: { on: 'hit', abilities: ['hit'], chance: 0.2, icd: 3000, aura: 'weak', to: 'target', res: 5, heal: 0.1, reset: 'bolt' } } }), p = w.player({ t: 2 }, { hp: 500, res: 50, cooldowns: { bolt: 9e9 } }), m = w.foe(), C = w.combat;
  C.cast(p, 'hit', m.id); assert.equal(p.res, 50, '0.5 е над 0.4'); w.roll = 0.39; C.cast(p, 'other', m.id); assert.equal(p.res, 50, 'друго умение');
  C.cast(p, 'hit', m.id); assert.deepEqual([p.res, p.hp, stacks(m, 'weak'), stacks(p, 'weak'), p.cooldowns.bolt], [55, 600, 1, 0, undefined]);
  C.cast(p, 'hit', m.id); assert.equal(p.res, 55, 'icd'); w.recalc(p); C.cast(p, 'hit', m.id); assert.equal(p.res, 55, 'icd преживява преизчисляване'); w.now += 3000; C.cast(p, 'hit', m.id); assert.equal(p.res, 60);
});

test('proc: без icd в данните пак е поне секунда; тик и proc не пускат proc', () => {
  const w = arena({ a: { proc: { on: 'hit', chance: 1, aura: 'dot', to: 'target' } }, b: { proc: { on: 'heal', chance: 1, icd: 1000, heal: 0.01 } }, c: { proc: { on: 'hit', chance: 1, icd: 1000, heal: 0.01 } } }), p = w.player({ a: 1, b: 1, c: 1 }, { hp: 100 }), m = w.foe(), C = w.combat;
  C.cast(p, 'hit', m.id); assert.equal(p.hp, 110, 'лечението от proc не вика друг'); assert.ok(p._procAt.a >= w.now + 1000); assert.equal(stacks(m, 'dot'), 1);
  const at = { ...p._procAt }; w.run(3000); assert.ok(m.hp < m.maxHp - 100, 'тиковете бият'); assert.deepEqual(p._procAt, at);
});

test('proc към приятел при лечение; двама играчи и създание без таланти не пречат', () => {
  const w = arena({ t: { proc: { on: 'heal', chance: 1, icd: 1000, aura: 'fury', to: 'target', heal: 0.05 } }, h: { proc: { on: 'hurt', chance: 1, icd: 1000, aura: 'weak', to: 'target' } } }), C = w.combat;
  const p = w.player({ t: 1 }, { party: 1 }), q = w.player({ h: 1 }, { party: 1, hp: 100 }); C.cast(p, 'mend', q.id); assert.equal(stacks(q, 'fury'), 1); assert.equal(q.hp, 250);
  p.pvp = q.pvp = true; q.party = 2; C.cast(p, 'hit', q.id); assert.equal(stacks(p, 'weak'), 1); assert.ok(q.hp < 250);
  const m = w.foe(); assert.ok(C.useMobAbility(m, 'm_hit', q)); C.mobSwing(m, q); w.run(500); const bare = w.player(undefined); assert.ok(C.cast(bare, 'hit', m.id));
});

test('умение от талант: само с него; modsOf следи аурите', () => {
  const w = arena({ g: { grants: 'gift' } }), p = w.player({}), m = w.foe(), C = w.combat;
  assert.equal(C.cast(p, 'gift', m.id), false); p.talents = { g: 1 }; assert.equal(C.cast(p, 'gift', m.id), true); p.talents = {}; assert.equal(C.cast(p, 'gift', m.id), false);
  assert.equal(C.modsOf(p).damageDealt, 1); C.addAura(p, p, 'fury'); assert.equal(C.modsOf(p).damageDealt, 1.5); C.addAura(p, p, 'fury'); assert.equal(C.modsOf(p).damageDealt, 2.25); assert.equal(C.modsOf(p), C.modsOf(p)); C.removeAura(p, 'fury'); assert.equal(C.modsOf(p).damageDealt, 1);
});

// ---------- истинската игра с вкаран клон ----------
const memory = (json = null) => ({ json, load() { return this.json && JSON.parse(this.json); }, save(d) { this.json = JSON.stringify(d); }, hash: (p) => 'h:' + p, verify: (p, s) => s === 'h:' + p });
const tal = (n, tier, maxRank, o) => ({ id: 't_probe_' + n, classId: 'warrior', branch: 9, tier, name: 'п', desc: 'п', icon: 'x', maxRank, level: [2, 7, 12][tier], perRank: { hp: 1 }, ...o });
const PROBE = [tal(0, 0, 5), tal(1, 1, 5), tal(2, 2, 1, { perRank: undefined, grants: 'w_probe' }), { ...tal(3, 0, 5), classId: 'mage' }];
function withProbe(fn) {
  return () => { for (const t of PROBE) TALENTS[t.id] = t; ABILITIES.w_probe = { ...fx({ classId: 'warrior', talent: true, level: 12, effects: [dmg()] }), id: 'w_probe', name: 'п', desc: 'п', icon: 'x' }; try { fn(); } finally { for (const t of PROBE) delete TALENTS[t.id]; delete ABILITIES.w_probe; } };
}
function play(storage = memory(), mode = 'register') {
  const clock = { t: 1.7e12 }, game = createGame({ storage, now: () => clock.t }), log = [], conn = game.connect((o) => log.push(JSON.parse(JSON.stringify(o))), { ip: 'a' });
  const c = { log, game, storage, clock, send: (m) => { clock.t += 100; conn.receive(m); return c; }, last: (t) => log.findLast((m) => m.t === t), tick: (ms = 100) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; game.tick(); } } };
  c.send({ t: 'auth', mode, user: 'talant', pass: 'tri-dumi-tuk1' }); if (mode === 'register') c.send({ t: 'createChar', name: 'Проба', race: 'bulgar', classId: 'warrior' });
  c.send({ t: 'enter', charId: (c.last('chars') || c.last('authOk')).chars[0].id }); [c.p] = game.world.players.values(); assert.ok(c.p); return c;
}
const learn = (c, id, n = 1) => { for (let i = 0; i < n; i++) c.send({ t: 'talent', id }); };

test('учене: точки, ниво, ред 5×t, чужд клас; даденото каца на лентата и пада при забравяне', withProbe(() => {
  const c = play(), p = c.p, know = () => knowsAbility(p, 'w_probe'); learn(c, 't_probe_0'); assert.deepEqual(p.talents, {}, 'на първо ниво няма точка');
  p.level = 12; learn(c, 't_probe_3'); learn(c, 't_probe_1'); assert.deepEqual(p.talents, {});
  learn(c, 't_probe_0', 4); learn(c, 't_probe_1'); assert.equal(p.talents.t_probe_1, undefined, 'четири точки не стигат'); learn(c, 't_probe_0', 3); assert.equal(p.talents.t_probe_0, 5);
  learn(c, 't_probe_1', 5); assert.equal(p.talents.t_probe_1, 5); assert.equal(know(), false); c.send({ t: 'cast', ability: 'w_probe' }); assert.match(c.last('error').msg, /владееш/);
  c.send({ t: 'setBar', bar: ['w_probe', ...new Array(9).fill(null)] }); assert.equal(p.bar[0], null);
  learn(c, 't_probe_2'); assert.ok(know()); assert.equal(p.bar[0], 'w_probe'); assert.equal(c.game.world.players.get(p.id).knew.has('w_probe'), true); assert.equal(talentPointsAt(12) - 11, 0);
  learn(c, 't_probe_2'); learn(c, Object.values(TALENTS).find((t) => t.classId === 'warrior' && t.branch === 0 && t.tier === 0).id); assert.equal(Object.values(p.talents).reduce((a, b) => a + b), 11, 'точките свършиха');
  p.combatUntil = c.clock.t + 5000; c.send({ t: 'resetTalents' }); assert.ok(know(), 'не по време на бой'); p.combatUntil = 0;
  p.auras.push({ aura: 'braced', until: c.clock.t + 5000, stacks: 1, src: p.id, nextTick: 0 }); p.cast = { ability: 'w_probe', start: 0, end: 9e15, tgt: null };
  c.send({ t: 'resetTalents' }); assert.equal(know(), false); assert.ok(!p.bar.includes('w_probe')); assert.equal(p.cast, null); assert.equal(p.auras.length, 1, 'аурата изтича сама');
  assert.ok(!abilitiesOf({ classId: 'mage', race: 'slav', level: 40, talents: { t_probe_2: 1 } }).includes('w_probe'));
}));

test('запис: talentVer се пази; стар запис се нулира веднъж; грешен ред връща точките', withProbe(() => {
  const c = play(); c.p.level = 12; learn(c, 't_probe_0', 5); learn(c, 't_probe_1', 5); learn(c, 't_probe_2'); c.send({ t: 'leave' }); c.game.save();
  const saved = JSON.parse(c.storage.json); assert.equal(saved.chars[0].talentVer, 2); assert.equal(saved.chars[0].bar.length, 20);
  const again = (f) => { const d = JSON.parse(c.storage.json); f(d.chars[0]); return play(memory(JSON.stringify(d)), 'login'); };
  let d = again(() => {}); assert.equal(Object.keys(d.p.talents).length, 3); assert.ok(d.p.bar.includes('w_probe'));
  d = again((x) => { delete x.talentVer; }); assert.deepEqual(d.p.talents, {}); assert.ok(!d.p.bar.includes('w_probe')); assert.equal(d.last('welcome').you.talentPoints, 11);
  learn(d, 't_probe_0'); d.send({ t: 'leave' }); d.game.save(); d = play(d.storage, 'login'); assert.deepEqual(d.p.talents, { t_probe_0: 1 }, 'втори път не се нулира');
  d = again((x) => { x.talents = { t_probe_2: 1 }; }); assert.deepEqual(d.p.talents, {});
  for (const bad of [{ t_probe_0: 6 }, { t_probe_0: 1.5 }, { t_probe_0: 5, t_probe_1: 5, t_probe_3: 1, __proto__: 5 }, null, 5, { t_probe_1: 1 }]) assert.ok(Object.keys(cleanTalents(bad, 'warrior', 12)).every((id) => id === 't_probe_0' || id === 't_probe_1'));
  assert.deepEqual(cleanTalents({ t_probe_0: 5, t_probe_1: 5 }, 'warrior', 10), {}, 'повече точки от нивото'); assert.deepEqual(cleanTalents({ t_probe_1: 1 }, 'warrior', 12), {});
}));

test('донесен герой: снимка без talentVer се нулира, лентата става 20', withProbe(() => {
  const base = { v: 2, uid: 'a'.repeat(32), rev: 3, name: 'Крум', race: 'slav', classId: 'warrior', level: 62, talents: { t_probe_0: 5, t_probe_1: 2 }, bar: ['w_cut', ...new Array(8).fill(null), 'home'] };
  assert.deepEqual(cleanHero(base, 1).talents, {}); const h = cleanHero({ ...base, talentVer: 2 }, 1); assert.deepEqual(h.talents, base.talents); assert.equal(h.talentVer, 2); assert.equal(h.bar.length, 20); assert.equal(h.bar[9], 'home'); assert.equal(h.bar[10], 'w_bash', 'известното, което не е на лентата, слиза във втория ред'); assert.equal(new Set(h.bar.filter(Boolean)).size, h.bar.filter(Boolean).length);
  assert.deepEqual(cleanHero({ ...base, talentVer: 2, talents: { t_probe_1: 2 } }, 1).talents, {});
  assert.equal(cleanHero({ ...base, bar: new Array(500).fill('w_cut') }, 1).bar.length, 20);
}));

test('лента: нов герой 20 клетки, стар запис с 10, setBar с 10 и с 20', () => {
  const c = play(), p = c.p; assert.equal(p.bar.length, 20); assert.equal(p.bar[9], 'home'); const id = p.bar[0], row = (v) => new Array(10).fill(v);
  c.send({ t: 'setBar', bar: [...row(null), id, ...new Array(9).fill(null)] }); assert.equal(p.bar[10], id); assert.equal(p.bar[0], null);
  c.send({ t: 'setBar', bar: [id, ...new Array(9).fill(null)] }); assert.equal(p.bar.length, 20); assert.equal(p.bar[0], id); assert.equal(p.bar[10], id, 'вторият ред остава');
  const was = JSON.stringify(p.bar); for (const bar of [[], row(id).slice(1), new Array(21).fill(id), { length: 20 }, null, 'x'.repeat(20)]) c.send({ t: 'setBar', bar }); assert.equal(JSON.stringify(p.bar), was);
  c.send({ t: 'setBar', bar: ['__proto__', 'm_slam', { a: 1 }, 5, 'item:__proto__', 'item:nyama', 'constructor', [id], true, id] }); assert.deepEqual(p.bar.slice(0, 10), [...row(null).slice(1), id]);
  c.send({ t: 'leave' }); c.game.save(); const d = JSON.parse(c.storage.json); d.chars[0].bar = [id, ...new Array(9).fill(null)]; delete d.chars[0].home;
  const b = play(memory(JSON.stringify(d)), 'login'); assert.equal(b.p.bar.length, 20); assert.equal(b.p.bar[0], id); assert.equal(b.p.bar[9], 'home', 'домът е в първия ред');
});

test('злонамерени съобщения: нищо не се учи и нищо не пада', withProbe(() => {
  const c = play(), p = c.p; p.level = 40; const n = JSON.stringify(p.talents);
  for (const id of ['__proto__', 'constructor', 'toString', null, undefined, 5, {}, [], ['t_probe_0'], 't_probe_2', 't_probe_1', 't_probe_3', 't_mage_0_0', 'x'.repeat(1e4)]) { c.send({ t: 'talent', id }); c.send({ t: 'talent', id, rank: 5, talents: { t_probe_0: 5 } }); c.send({ t: 'cast', ability: id }); }
  assert.equal(JSON.stringify(p.talents), n); assert.equal(Object.getPrototypeOf(p.talents), Object.prototype); c.send({ t: 'resetTalents', talents: { t_probe_0: 5 } }); assert.deepEqual(p.talents, {});
  p.level = 3; learn(c, 't_probe_0', 50); assert.equal(p.talents.t_probe_0, 2, 'само колкото точки има'); c.tick(500);
}));
