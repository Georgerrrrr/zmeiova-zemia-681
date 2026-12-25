// Бой и поведение на мобовете. Първата част е с малки изкуствени данни върху равен терен, втората е с истинските.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCombat } from '../server/game/combat-core.js';
import { buildAI } from '../server/game/ai-core.js';
import { DAY_MS, STAMINA, SPEED } from '../shared/constants.js';
import * as DATA from '../shared/data/index.js';
import * as WORLD from '../shared/world.js';
import { deriveStats, armorReduction, mobDamageAt, mobHpAt } from '../shared/formulas.js';

// ---------- изкуствен свят ----------
const fx = (o) => ({ classId: 'hero', level: 1, school: 'physical', cost: 0, cooldown: 0, castTime: 0, gcd: true, range: 20, target: 'enemy', area: null, anim: 'cast', vfx: 'none', color: '#ffffff', ...o });
const byId = (o) => { for (const k in o) o[k].id = k; return o; };
const T_ABIL = byId({
  hit: fx({ effects: [{ kind: 'damage', base: 10, power: 1 }] }),
  costly: fx({ cost: 30, cooldown: 5, effects: [{ kind: 'damage', base: 10, power: 0 }] }),
  bolt: fx({ castTime: 1, vfx: 'projectile', effects: [{ kind: 'damage', base: 10, power: 0 }] }),
  mend: fx({ target: 'ally', effects: [{ kind: 'heal', base: 30, power: 0 }] }),
  dot: fx({ effects: [{ kind: 'aura', aura: 'dot', to: 'target' }] }),
  hot: fx({ target: 'ally', effects: [{ kind: 'aura', aura: 'hot', to: 'target' }] }),
  stun: fx({ effects: [{ kind: 'aura', aura: 'stun', to: 'target' }] }),
  root: fx({ effects: [{ kind: 'aura', aura: 'root', to: 'target' }] }),
  shield: fx({ target: 'self', effects: [{ kind: 'aura', aura: 'shield', to: 'self' }] }),
  hide: fx({ target: 'self', effects: [{ kind: 'aura', aura: 'hide', to: 'self' }] }),
  charge: fx({ effects: [{ kind: 'charge' }, { kind: 'damage', base: 5, power: 0 }] }),
  blink: fx({ target: 'self', effects: [{ kind: 'blink', distance: 8 }] }),
  push: fx({ effects: [{ kind: 'knockback', distance: 5 }] }),
  taunt: fx({ effects: [{ kind: 'taunt' }] }),
  gain: fx({ target: 'self', effects: [{ kind: 'resource', amount: 20 }] }),
  kick: fx({ effects: [{ kind: 'interrupt' }] }),
  call: fx({ target: 'self', effects: [{ kind: 'summon', mob: 'pet', count: 2 }] }),
  nova: fx({ target: 'self', area: { radius: 5, center: 'caster' }, effects: [{ kind: 'damage', base: 10, power: 0 }] }),
  cone: fx({ area: { radius: 6, center: 'caster', cone: 90 }, effects: [{ kind: 'damage', base: 10, power: 0 }] }),
  m_slam: fx({ classId: null, telegraph: 1.5, castTime: 1.5, area: { radius: 5, center: 'target' }, effects: [{ kind: 'damage', base: 0, power: 2 }] }),
  m_bolt: fx({ classId: null, castTime: 2, effects: [{ kind: 'damage', base: 0, power: 1 }] }),
});
const T_AURA = byId({
  dot: { debuff: true, duration: 4, maxStacks: 3, tick: { every: 1, damage: 5, power: 0, school: 'nature' } },
  hot: { debuff: false, duration: 4, maxStacks: 1, tick: { every: 1, heal: 6, power: 0, school: 'nature' } },
  stun: { debuff: true, duration: 2, maxStacks: 1, stun: true },
  root: { debuff: true, duration: 3, maxStacks: 1, root: true },
  shield: { debuff: false, duration: 10, maxStacks: 1, absorb: { base: 20, power: 0 } },
  hide: { debuff: false, duration: 10, maxStacks: 1, stealth: true },
});
const mobDef = (o) => ({ name: 'м', level: [3, 3], hp: 200, damage: 10, attackSpeed: 1.5, range: 2.5, speed: 5, aggro: 10, behavior: 'hostile', leash: 30, xp: 10, gold: [0, 1], regions: ['r'], count: 0, pack: [1, 1], loot: [], model: { shape: 'wolf', scale: 1 }, ...o });
const T_MOBS = byId({
  wolf: mobDef({ count: 12, pack: [2, 3] }), deer: mobDef({ behavior: 'passive', aggro: 0 }), boar: mobDef({ behavior: 'neutral', aggro: 0 }),
  archer: mobDef({ range: 18 }), bat: mobDef({ night: true, count: 6 }), pet: mobDef({}), add: mobDef({ hp: 40, damage: 3 }),
  boss: mobDef({ boss: true, hp: 3000, leash: 40, abilities: [{ id: 'm_slam', every: 6 }] }),
});
const T_CLASS = { hero: { role: 'dps', resource: 'mana', resRegen: 2 }, tank: { role: 'tank', resource: 'rage', resRegen: -2 } };
const flat = { heightAt: () => 0, isWalkable: () => true, inSafeZone: (x) => x < -500, regionAt: () => 'r', POIS: { c: { id: 'c', kind: 'city', x: 0, z: 0, radius: 60, start: true }, a: { id: 'a', kind: 'altar', x: 200, z: 200, radius: 18, boss: 'boss' } } };
const base = { ABILITIES: T_ABIL, AURAS: T_AURA, MOBS: T_MOBS, CLASSES: T_CLASS, ITEMS: {}, PIECES: {}, armorReduction, mobDamageAt, mobHpAt, ...flat };

function lcg(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function makeWorld(over = {}, start = DAY_MS / 2, real = false) {
  const deps = { ...base, ...over };
  let n = 0;
  const w = {
    now: start, entities: new Map(), players: new Map(), structures: new Map(), evs: [], errors: [], killed: [], died: [], hit: [], rng: lcg(7),
    newId: () => ++n, add: (e) => w.entities.set(e.id, e), remove: (id) => w.entities.delete(id),
    nearby: (x, z, r, f) => [...w.entities.values()].filter((e) => Math.hypot(e.x - x, e.z - z) <= r && (!f || f(e))),
    emit: (e) => w.evs.push({ at: w.now, ...e }), emitAll: (e) => w.evs.push({ at: w.now, ...e }), send: (p, m) => w.errors.push(m), toast() {}, dirty() {},
    place(p, x, y, z) { p.x = x; p.y = y; p.z = z; }, gainXp() {}, onMobKilled: (m, c) => w.killed.push([m, c]), onPlayerDied: (p, k) => w.died.push([p, k]),
    recalc(p) { if (!real) return; const s = deriveStats(p); for (const a of p.auras) for (const k in deps.AURAS[a.aura]?.add || {}) s[k] += deps.AURAS[a.aura].add[k] * a.stacks; p.stats = s; p.maxHp = s.maxHp; p.maxRes = s.maxRes; p.maxStamina = s.maxStamina; },
    damageStructure: (id, d) => w.hit.push([id, d]), structuresNear: (x, z, r) => [...w.structures.values()].filter((s) => Math.hypot(s.x - x, s.z - z) < r),
    sameParty: (a, b) => a.party != null && a.party === b.party,
  };
  w.combat = buildCombat(w, deps); w.ai = buildAI(w, w.combat, deps);
  const { onDamaged } = w.ai; w.ai.onDamaged = (m, src, n) => m.state !== 'dummy' && onDamaged(m, src, n);   // мишената не отвръща
  w.run = (ms, each) => { for (let t = 0; t < ms; t += 50) { w.now += 50; each?.(w); w.combat.tick(); w.ai.tick(); } };
  w.player = (o = {}) => {
    const p = { id: w.newId(), kind: 'player', name: 'и', classId: 'hero', race: 'slav', x: 0, y: 0, z: 0, yaw: 0, anim: 'idle', level: 3, hp: 200, maxHp: 200, res: 100, maxRes: 100, stamina: 100, maxStamina: 100, auras: [], cast: null, target: null, dead: false, combatUntil: 0,
      stats: { power: 10, armor: 0, crit: 0, hpRegen: 1, speed: 1, damageDealt: 1, damageTaken: 1, healingDone: 1, cooldown: 1, attackSpeed: 1, weapon: { kind: 'sword', damage: [5, 5], speed: 2, range: 0.1 } },
      equipment: {}, cooldowns: {}, gcdUntil: 0, attacking: false, nextSwing: 0, blocking: false, dodgeUntil: 0, pvp: false, ...o };
    w.players.set(p.id, p); w.add(p); return p;
  };
  // неподвижна мишена: пасивен моб извън управлението на ai
  w.dummy = (o = {}) => { const m = w.ai.summon(o.mob || 'deer', o.x ?? 0, o.z ?? 3); m.state = 'dummy'; m._wander = Infinity; m.stats.crit = 0; Object.assign(m, o.set); w.evs.length = 0; return m; };
  w.of = (k) => w.evs.filter((e) => e.k === k);
  return w;
}

test('щети, лечение, цена, презареждане и общ интервал', () => {
  const w = makeWorld(), p = w.player(), m = w.dummy();
  assert.equal(w.combat.cast(p, 'hit', m.id), true);
  assert.equal(m.hp, m.maxHp - 20);
  assert.equal(w.combat.cast(p, 'costly', m.id), false, 'общият интервал пази');
  w.run(1000); assert.equal(w.combat.cast(p, 'costly', m.id), true); assert.equal(Math.round(p.res), 70);
  w.run(1100); assert.equal(w.combat.cast(p, 'costly', m.id), false, 'презарежда се');
  p.res = 10; w.run(4000); p.res = 10; assert.equal(w.combat.cast(p, 'costly', m.id), false, 'няма мана');
  assert.ok(w.errors.some((e) => e.code === 'no_mana'));
  p.hp = 100; w.combat.cast(p, 'mend', null); assert.equal(p.hp, 130);
  assert.equal(w.combat.cast(p, 'm_slam', m.id), false, 'чуждо умение');
  assert.equal(w.combat.cast(p, '__proto__', m.id), false);
});

test('заклинание с време: снаряд, прекъсване от движение и от умение', () => {
  const w = makeWorld(), p = w.player(), m = w.dummy({ z: 14 });
  w.combat.cast(p, 'bolt', m.id); assert.ok(p.cast); w.run(1000); assert.equal(m.hp, m.maxHp, 'снарядът още лети'); w.run(700); assert.equal(m.hp, m.maxHp - 10);
  w.combat.cast(p, 'bolt', m.id); w.run(200); p.x = 3; w.run(100); assert.equal(p.cast, null); assert.equal(w.of('castStop').length, 1);
  w.run(1000); m.state = 'chase'; m.threat.set(p.id, 1);
  assert.ok(w.combat.useMobAbility(m, 'm_bolt', p)); w.combat.cast(p, 'kick', m.id); assert.equal(m.cast, null);
});

test('аури: щети и лечение във времето, трупане, вцепеняване, приковаване, поглъщане', () => {
  const w = makeWorld(), p = w.player(), m = w.dummy();
  w.combat.cast(p, 'dot', m.id); w.run(4200); assert.equal(m.hp, m.maxHp - 20); assert.equal(m.auras.length, 0);
  w.combat.addAura(p, m, 'dot'); w.combat.addAura(p, m, 'dot'); assert.equal(m.auras[0].stacks, 2);
  p.hp = 50; p.combatUntil = w.now + 1e6; w.combat.cast(p, 'hot', p.id); w.run(4200); assert.ok(p.hp >= 74 && p.hp <= 76, 'лечение ' + p.hp);
  w.combat.cast(p, 'stun', m.id); assert.equal(w.combat.modsOf(m).stunned, true); w.run(2100); assert.equal(w.combat.modsOf(m).stunned, false);
  w.combat.cast(p, 'root', m.id); assert.equal(w.combat.modsOf(m).rooted, true); w.run(1100);
  w.combat.cast(p, 'shield'); const hp = p.hp; w.combat.dealDamage(m, p, 15, { crit: false }); assert.equal(p.hp, hp); assert.equal(w.of('dmg').at(-1).result, 'absorb');
  w.combat.dealDamage(m, p, 15, { crit: false }); assert.equal(p.hp, hp - 10); assert.ok(!p.auras.some((a) => a.aura === 'shield'));
});

test('движение: набег, пренасяне, отблъскване; стената спира', () => {
  const w = makeWorld({ isWalkable: (x, z) => z < 30 }), p = w.player(), m = w.dummy({ z: 15 });
  w.combat.cast(p, 'charge', m.id); assert.ok(p.z > 11 && p.z < 14, 'z=' + p.z); assert.ok(m.hp < m.maxHp); w.run(1100);
  w.combat.cast(p, 'push', m.id); assert.ok(m.z > 19.5); w.run(1100);
  p.yaw = 0; p.z = 26; w.combat.cast(p, 'blink'); assert.ok(p.z >= 29 && p.z < 30, 'спря пред стената ' + p.z);
});

test('ресурс, площ, конус, криене, призоваване', () => {
  const w = makeWorld(), p = w.player({ res: 10 }), a = w.dummy({ z: 3 }), b = w.dummy({ z: -3 }), c = w.dummy({ z: 9 });
  w.combat.cast(p, 'gain'); assert.equal(p.res, 30); w.run(1100);
  w.combat.cast(p, 'nova'); assert.deepEqual([a, b, c].map((m) => m.maxHp - m.hp), [10, 10, 0]); w.run(1100);
  p.yaw = 0; w.combat.cast(p, 'cone', a.id); assert.deepEqual([a, b, c].map((m) => m.maxHp - m.hp), [20, 10, 0]);
  w.combat.setAttack(p, false); w.run(6000);
  w.combat.cast(p, 'hide'); assert.equal(w.combat.modsOf(p).stealth, true);
  w.combat.cast(p, 'hide'); w.run(1100); w.combat.cast(p, 'hit', a.id); assert.equal(w.combat.modsOf(p).stealth, false, 'ударът разкрива');
  w.combat.setAttack(p, true, c); c.z = 6; const before = c.hp; w.run(1100); w.combat.cast(p, 'call');
  const pets = [...w.entities.values()].filter((e) => e.owner === p.id); assert.equal(pets.length, 2);
  p.attacking = true; p.z = -3; w.run(4000); assert.ok(c.hp < before, 'спътниците се бият'); assert.equal(w.combat.canAttack(p, pets[0]), false);
  w.run(46000); assert.equal([...w.entities.values()].filter((e) => e.owner === p.id).length, 0);
});

test('претъркулване с неуязвимост, блок, отбиване, пробит блок', () => {
  const w = makeWorld(), p = w.player(), m = w.dummy({ z: 2 }), C = w.combat;
  assert.equal(C.dodge(p, 1, 0), true); assert.equal(p.stamina, 100 - STAMINA.dodge); assert.equal(C.dodge(p, 1, 0), false);
  assert.equal(C.dealDamage(m, p, 50, { crit: false }).result, 'dodge'); assert.equal(p.hp, 200);
  w.run(450); assert.equal(C.dealDamage(m, p, 50, { crit: false }).amount, 50);
  w.run(2000); p.hp = 200;
  C.setBlock(p, true); assert.equal(C.dealDamage(m, p, 50, { crit: false }).amount, 0, 'точен блок отбива всичко'); w.run(400);
  assert.equal(C.dealDamage(m, p, 50, { crit: false }).amount, 25);
  p.yaw = Math.PI; assert.equal(C.dealDamage(m, p, 50, { crit: false }).amount, 50, 'в гръб не се блокира');
  p.yaw = 0; p.stamina = 3; assert.equal(C.dealDamage(m, p, 50, { crit: false }).amount, 50); assert.equal(p.blocking, false);
  p.stamina = 5; assert.equal(C.dodge(p, 1, 0), false);
});

test('стамина: спринтът харчи, почивката връща; кръвта се възстановява извън бой', () => {
  const w = makeWorld(), p = w.player({ hp: 100, anim: 'sprint' });
  w.run(2000); assert.ok(Math.abs(p.stamina - (100 - 2 * STAMINA.sprint)) < 1.5);
  p.anim = 'idle'; w.run(3000); assert.equal(p.stamina, 100); assert.ok(p.hp > 110);
});

test('автоатака, смърт и заслуга за убийство', () => {
  const w = makeWorld(), p = w.player({ party: 1 }), q = w.player({ party: 1, x: 20 }), far = w.player({ party: 1, x: 300 }), s = w.player({ x: 5 }), m = w.dummy();
  p.stats.weapon.range = 3.2; w.combat.setAttack(p, true, m); w.run(4100); assert.equal(w.of('swing').length, 3);
  m.hp = 1; w.run(2100);
  assert.equal(m.dead, true); assert.equal(w.of('death').length, 1); assert.equal(w.killed.length, 1);
  const c = w.killed[0][1]; assert.ok(c.includes(p) && c.includes(q) && !c.includes(far) && !c.includes(s)); assert.equal(p.attacking, false);
  w.combat.dealDamage(null, p, 9999, { crit: false }); assert.equal(p.dead, true); assert.equal(w.died.length, 1);
  assert.equal(w.combat.cast(p, 'mend'), false);
  w.run(12000); assert.ok(!w.entities.has(m.id), 'тялото изчезва');
});

test('PvP: само ако и двамата са съгласни, не са в група и са извън селище', () => {
  const w = makeWorld(), a = w.player(), b = w.player({ z: 2 }), C = w.combat;
  assert.equal(C.canAttack(a, b), false); a.pvp = true; assert.equal(C.canAttack(a, b), false); b.pvp = true; assert.equal(C.canAttack(a, b), true);
  assert.equal(C.dealDamage(a, b, 100, { crit: false }).amount, 70);
  a.party = b.party = 5; assert.equal(C.canAttack(a, b), false); b.party = 6; b.x = -600; assert.equal(C.canAttack(a, b), false);
});

test('агро, помощ от глутницата, преследване, връщане с възстановяване', () => {
  const w = makeWorld(); w.ai.spawnAll();
  const wolves = w.ai.slots.filter((s) => s.def.id === 'wolf'); assert.equal(wolves.length, 12);
  const pack = wolves.filter((s) => s.pack === wolves[0].pack).map((s) => s.e), v = pack[0];
  const p = w.player({ x: v.x + 7, z: v.z, hp: 1e5, maxHp: 1e5 });
  w.run(3000); assert.ok(p.hp < 1e5, 'хапят'); assert.ok(pack.every((e) => e.state === 'chase'), 'цялата глутница идва');
  w.combat.dealDamage(p, v, 100, { crit: false }); const hurt = v.hp; assert.ok(hurt < v.maxHp);
  w.run(9000, () => { p.x += SPEED.sprint * 0.05; });
  assert.ok(['return', 'idle'].includes(v.state), v.state); w.run(12000);
  assert.equal(v.hp, v.maxHp); assert.equal(v.state, 'idle'); assert.equal(v.threat.size, 0); assert.ok(Math.hypot(v.x - v.spawn.x, v.z - v.spawn.z) < 14);
});

test('неутралните отвръщат, пасивните бягат, стрелците стрелят отдалеч, криещият се минава', () => {
  const w = makeWorld(), p = w.player({ hp: 5000, maxHp: 5000 });
  const boar = w.ai.summon('boar', 0, 5), deer = w.ai.summon('deer', 5, 0); w.run(3000); assert.equal(boar.state, 'idle'); assert.equal(p.hp, 5000);
  w.combat.dealDamage(p, boar, 10); assert.equal(boar.state, 'chase'); w.combat.dealDamage(p, deer, 10); const d0 = deer.x; w.run(2000); assert.ok(Math.hypot(deer.x, deer.z) > d0 + 5); assert.ok(p.hp < 5000);
  const w2 = makeWorld(), q = w2.player({ hp: 5000, maxHp: 5000 }), ar = w2.ai.summon('archer', 0, 13);
  w2.combat.addAura(q, q, 'hide'); w2.run(2000); assert.equal(ar.state, 'idle', 'не вижда скрития'); w2.combat.removeAura(q, 'hide');
  q.z = 4; w2.run(2500); assert.ok(q.hp < 5000); assert.ok(Math.hypot(ar.x - q.x, ar.z - q.z) > 6);
});

test('предизвикване и заплаха', () => {
  const w = makeWorld(), tank = w.player({ classId: 'tank', hp: 9e3, maxHp: 9e3 }), dps = w.player({ x: 3, hp: 9e3, maxHp: 9e3 }), m = w.ai.summon('boar', 0, 4, null); m.hp = m.maxHp = 1e5;
  w.combat.dealDamage(dps, m, 500, { crit: false }); w.run(500); assert.equal(m.target, dps.id);
  T_ABIL.taunt.classId = 'tank'; w.combat.cast(tank, 'taunt', m.id); w.run(500); assert.equal(m.target, tank.id); T_ABIL.taunt.classId = 'hero';
  w.run(4000); assert.equal(m.target, tank.id, 'задържа го и след това');
});

test('заобикаляне на пречка и чупене на стена', () => {
  const rock = { isWalkable: (x, z) => Math.hypot(x, z - 10) > 4 };
  const w = makeWorld(rock), p = w.player({ hp: 9e3, maxHp: 9e3 }), m = w.ai.summon('wolf', 0, 18, p); w.run(9000); assert.ok(Math.hypot(m.x - p.x, m.z - p.z) < 4, `${m.x},${m.z}`); assert.ok(p.hp < 9e3);
  const w2 = makeWorld({ PIECES: { wall: { shape: 'wall', size: [40, 2, 0.2] } } }), q = w2.player(), n = w2.ai.summon('wolf', 0, 9, q);
  w2.structures.set('s1', { id: 's1', piece: 'wall', x: 0, y: 0, z: 5, rot: 0 }); w2.run(5000); assert.ok(w2.hit.length >= 2); assert.ok(n.z > 5);
  w2.structures.clear(); w2.run(3000); assert.ok(q.hp < 200);
});

test('нощните същества излизат нощем и си отиват със зората; убитите се връщат', () => {
  const w = makeWorld({}, DAY_MS / 2); w.ai.spawnAll(); const bats = () => [...w.entities.values()].filter((e) => e.mob === 'bat').length;
  assert.equal(bats(), 0); w.now = DAY_MS * 0.9; w.run(1000); assert.equal(bats(), 6); w.now = DAY_MS * 1.4; w.run(1000); assert.equal(bats(), 0);
  const s = w.ai.slots.find((x) => x.def.id === 'wolf'), p = w.player({ x: 2000 }); w.combat.dealDamage(p, s.e, 1e6, { crit: false }); assert.ok(s.e.dead); w.run(15000); assert.equal(s.e, null); w.now += 140000; w.run(1000); assert.ok(s.e && !s.e.dead);
});

test('бос: телеграф, фази, помощници, гняв, връщане при олтара', () => {
  const w = makeWorld(), p = w.player({ x: 200, z: 206, hp: 1e6, maxHp: 1e6 }), b = w.ai.summon('boss', 200, 200, p);
  assert.ok(b && b.boss); assert.equal(w.ai.summon('boss', 200, 200, p), null, 'само един');
  w.run(12000); const te = w.of('telegraph'); assert.ok(te.length); assert.equal(te[0].dur, 1500);
  assert.ok(w.of('dmg').some((e) => e.ability === 'm_slam' && e.at - te[0].at >= 1450));
  // който излезе от кръга, не е ударен
  w.evs.length = 0; let tries = 0; while (!w.of('telegraph').length && tries++ < 400) w.run(50);
  const t0 = w.of('telegraph')[0]; p.x = t0.x + 7; p.z = t0.z; w.run(1600); assert.equal(w.of('dmg').filter((e) => e.ability === 'm_slam').length, 0);
  b.hp = b.maxHp * 0.6; w.run(600); assert.equal(b.phase, 2); assert.ok([...w.entities.values()].some((e) => e.summoner === b.id));
  b.hp = b.maxHp * 0.3; w.run(600); assert.equal(b.phase, 3); assert.ok(b.stats.power > b._base.power);
  w.combat.addAura(p, b, 'stun'); assert.equal(w.combat.modsOf(b).stunned, false);
  p.x = 400; w.run(25000); assert.equal(b.hp, b.maxHp); assert.equal(b.phase, 1); assert.equal(b.stats.power, b._base.power); assert.ok(![...w.entities.values()].some((e) => e.summoner));
  w.run(185000); assert.ok(!w.entities.has(b.id), 'без противници си отива');
});

// ---------- истинските данни ----------
const { ABILITIES, AURAS, MOBS, ITEMS, CLASSES, RACES, PIECES, TALENTS } = DATA;
const realFlat = { ABILITIES, AURAS, MOBS, ITEMS, CLASSES, PIECES, TALENTS };
const races = Object.keys(RACES);

/** Екипировка за нивото: качество най-много „рядко" и на едно ниво под героя, както би носил обикновен играч. */
function gear(classId, level) {
  const eq = {}, score = (it) => Object.entries(it.stats || {}).reduce((s, [k, v]) => s + v * ({ power: 3, crit: 200, armor: 0.6, hp: 0.5 }[k] || 0.2), 0) + (it.weapon ? (it.weapon.damage[0] + it.weapon.damage[1]) / it.weapon.speed * 3 : 0);
  for (const it of Object.values(ITEMS)) {
    if (!it.slot || it.level > level - 1 || it.quality > 2 || (it.classes?.length && !it.classes.includes(classId)) || (it.weapon && !CLASSES[classId].weapons.includes(it.weapon.kind))) continue;
    if (it.slot === 'offhand' && classId !== 'warrior') continue;
    if (!eq[it.slot] || score(it) > score(ITEMS[eq[it.slot].item])) eq[it.slot] = { item: it.id };
  }
  return eq;
}
function hero(w, classId, level, o = {}) {
  const p = w.player({ classId, race: 'slav', level, talents: {}, foods: [], equipment: gear(classId, level), party: 1, ...o });
  let pts = level - 1; for (const t of Object.values(TALENTS)) if (t.classId === classId && t.branch === 0) { const r = Math.min(pts, t.maxRank); if (r > 0) { p.talents[t.id] = r; pts -= r; } }
  w.recalc(p); p.hp = p.maxHp; p.res = CLASSES[classId].resource === 'rage' ? 0 : p.maxRes; p.stamina = p.maxStamina; return p;
}
/** Един „мозък" на играч: бяга от кръгове (ако skill), лекува, ползва уменията си по ред. */
function brain(w, p, boss, team, skill) {
  if (p.dead) return;
  const step = SPEED.run * 0.05 * w.combat.modsOf(p).speed, go = (dx, dz) => { const l = Math.hypot(dx, dz) || 1; p.x += (dx / l) * step; p.z += (dz / l) * step; p.anim = 'run'; };
  p.anim = 'idle'; const m = w.combat.modsOf(p); if (m.stunned) return;
  const cls = CLASSES[p.classId], ranged = ['mage', 'priest', 'ranger'].includes(p.classId);
  if (skill && !m.rooted) for (const t of w.tele) {
    const d = Math.hypot(p.x - t.x, p.z - t.z); if (w.now < t.at + 450 || d > t.radius + 0.6) continue;
    if (t.cone) { const a = Math.atan2(p.x - t.x, p.z - t.z) - t.yaw, off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (off > (t.cone * Math.PI) / 360 + 0.2) continue; const s = Math.sin(a) >= 0 ? 1 : -1; go(Math.cos(a + t.yaw) * s, -Math.sin(a + t.yaw) * s); if (t.at + t.dur - w.now < 250) w.combat.dodge(p, 1, 0); return; }
    if (t.at + t.dur - w.now < 250) w.combat.dodge(p, 1, 0);
    go(p.x - t.x || 0.1, p.z - t.z || 0.1); return;
  }
  // тежък удар със замах по мен: вдигам щита
  const guard = skill && p.classId === 'warrior' && boss.cast && !boss.cast.tele && boss.cast.tgt === p.id && boss.cast.end - w.now < 400;
  if (guard !== p.blocking) w.combat.setBlock(p, guard); if (guard) { p.yaw = Math.atan2(boss.x - p.x, boss.z - p.z); return; }
  const foe = (p.classId === 'warrior' ? null : [...w.entities.values()].find((e) => e.kind === 'mob' && !e.dead && e.summoner && Math.hypot(e.x - p.x, e.z - p.z) < 25)) || boss;
  const d = Math.hypot(foe.x - p.x, foe.z - p.z), want = ranged ? 16 : 2.8;
  if (d > want + 1 && !p.cast && !m.rooted) go(foe.x - p.x, foe.z - p.z);
  if (!p.attacking || p.target !== foe.id) w.combat.setAttack(p, true, foe);
  if (p.cast || w.now < p.gcdUntil) return;
  const usable = cls.abilities.map((id) => ABILITIES[id]).filter((a) => a.level <= p.level && a.cost <= p.res && !(p.cooldowns[a.id] > w.now));
  if (cls.role === 'healer') {
    const low = team.filter((q) => !q.dead).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (low && low.hp < low.maxHp * 0.8) { const h = usable.filter((a) => a.target === 'ally' && a.effects.some((f) => f.kind === 'heal' || AURAS[f.aura]?.tick?.heal || AURAS[f.aura]?.absorb)); if (h.length) { w.combat.cast(p, h.at(low.hp < low.maxHp * 0.5 ? 0 : -1).id, low.id); return; } }
    if (p.res < p.maxRes * 0.45) return;
  }
  for (const a of usable.reverse()) {
    if (AURAS[a.effects[0].aura]?.stealth || a.effects.some((f) => f.kind === 'blink') || (cls.role === 'healer' && a.target === 'ally') || (a.effects.some((f) => f.kind === 'charge') && d < 5)) continue;
    if (a.area?.center === 'caster' && a.target !== 'ally' && d > a.area.radius) continue;
    if (w.combat.cast(p, a.id, foe.id)) return;
  }
}
function bossFight(id, classes, skill, seed = 7, below = 0) {
  const def = MOBS[id], w = makeWorld(realFlat, DAY_MS / 2, true); w.rng = lcg(seed); w.tele = [];
  const lvl = def.level[0] - below, team = classes.map((c, i) => hero(w, c, lvl, { x: 200 + i * 2 - 4, z: 212, race: races[i % races.length] }));
  const b = w.ai.summon(id, 200, 200, team[0]); let t = 0, seen = 0, min = 1;
  while (!b.dead && team.some((p) => !p.dead) && t < 900000) {
    w.run(50, () => { for (; seen < w.evs.length; seen++) if (w.evs[seen].k === 'telegraph' && w.evs[seen].src === b.id) w.tele.push(w.evs[seen]); w.tele = w.tele.filter((x) => w.now < x.at + x.dur); for (const p of team) brain(w, p, b, team, skill); });
    t += 50; if (!b.dead) min = Math.min(min, b.hp / b.maxHp); if (b.state === 'return') break;
  }
  return { win: b.dead, time: t / 1000, dead: team.filter((p) => p.dead).length, min: +min.toFixed(2), casts: w.of('telegraph').length, adds: w.of('boss').length };
}
const GROUP = ['warrior', 'priest', 'mage', 'ranger', 'berserker'];

test('всички истински умения се изпълняват без грешка', () => {
  for (const ab of Object.values(ABILITIES)) {
    const w = makeWorld(realFlat, DAY_MS / 2, true), classId = ab.classId || 'warrior', p = hero(w, classId, 20, { race: ab.race || 'slav', hp: 0 }), q = hero(w, 'warrior', 20, { party: 2, x: 1, z: 3 });
    const mobId = Object.values(MOBS).find((m) => !m.boss && m.behavior === 'hostile').id, m = w.ai.summon(mobId, 0, 2.5); m.hp = m.maxHp = 1e6; p.res = p.maxRes; p.hp = 100;
    if (ab.classId || ab.race) assert.equal(w.combat.cast(p, ab.id, ab.target === 'enemy' ? m.id : null), true, ab.id + ' ' + JSON.stringify(w.errors));
    else assert.equal(w.combat.useMobAbility(m, ab.id, q), true, ab.id);
    w.run(4000); assert.ok(w.of('cast').some((e) => e.ability === ab.id), ab.id + ' няма cast');
    for (const e of [p, q, m]) for (const k of ['x', 'y', 'z', 'hp']) assert.ok(Number.isFinite(e[k]), `${ab.id}: ${k}`);
    const src = ab.classId || ab.race ? p.id : m.id, did = w.evs.some((e) => (e.k === 'dmg' || e.k === 'heal') && e.src === src || e.k === 'aura' && e.on) || ab.effects.every((f) => f.kind === 'summon') && [...w.entities.values()].some((e) => e.summoner);
    assert.ok(did, ab.id + ' няма ефект');
  }
});

test('всеки бос пада от група, но не е тривиален', () => {
  const bosses = Object.values(MOBS).filter((m) => m.boss); assert.equal(bosses.length, 6); const rows = [];
  for (const b of bosses) {
    const good = [1, 2, 3].map((s) => bossFight(b.id, GROUP, true, s)), solo = ['mage', 'warrior'].map((c) => bossFight(b.id, [c], false, 4)), bad = bossFight(b.id, GROUP, false, 5), trio = bossFight(b.id, GROUP.slice(0, 3), true, 6);
    rows.push({ boss: b.id, wins: good.filter((r) => r.win).length, time: Math.round(good[0].time), dead: good.map((r) => r.dead).join(), bossLeft: good.map((r) => r.min).join(), solo: solo.map((r) => r.min).join(), badTime: Math.round(bad.time), badWin: bad.win, badDead: bad.dead, trio: trio.win ? Math.round(trio.time) : trio.min });
  }
  if (process.env.SHOW) console.table(rows);
  for (const r of rows) {
    assert.ok(r.wins >= 2, `${r.boss} не може да бъде победен: ${JSON.stringify(r)}`);
    assert.ok(r.time >= 20, `${r.boss} пада твърде бързо: ${r.time} сек`);
    assert.ok(r.solo.split(',').every((m) => +m > 0), `${r.boss} пада от сам герой, който не бяга от ударите`);
  }
});

test('истинската карта: популация, области и бързодействие', { skip: !WORLD.isWalkable && 'shared/world.js не е готов' }, () => {
  const w = makeWorld({ ...realFlat, heightAt: WORLD.heightAt, isWalkable: WORLD.isWalkable, inSafeZone: WORLD.inSafeZone, regionAt: WORLD.regionAt, POIS: WORLD.POIS }, DAY_MS * 0.9, true);
  const t = performance.now(), n = w.ai.spawnAll(), spawnMs = performance.now() - t, want = Object.values(MOBS).reduce((s, m) => s + (m.boss ? 0 : m.count || 0), 0);
  assert.equal(n, want, 'всички мобове намериха място');
  for (const s of w.ai.slots) { assert.ok(WORLD.isWalkable(s.x, s.z)); assert.ok(!WORLD.inSafeZone(s.x, s.z)); if (!s.def.poi?.length) assert.ok(s.def.regions.includes(WORLD.regionAt(s.x, s.z)), s.def.id + ' е извън областта си'); }
  // 20 играчи, всеки в бой с моб
  const ps = []; for (let i = 0; i < 20; i++) { const s = w.ai.slots[Math.floor((i * n) / 20)], p = hero(w, Object.keys(CLASSES)[i % 6], 20, { x: s.x + 2, z: s.z, y: s.e.y }); p.hp = p.maxHp = 1e7; w.combat.setAttack(p, true, s.e); ps.push(p); }
  // в играта nearby е решетка; тук търсенето е линейно, но рядко
  w.run(1000); const times = []; for (let i = 0; i < 600; i++) { const c = process.cpuUsage(); w.run(50); const u = process.cpuUsage(c); times.push((u.user + u.system) / 1000); /* процесорно време: не зависи от натоварването на машината */ w.evs.length = 0; }
  times.sort((a, b) => a - b); const avg = times.reduce((a, b) => a + b) / times.length;
  if (process.env.SHOW) console.log({ n, spawnMs, avg, p99: times[594], awake: w.ai.awake.length });
  assert.ok(avg < 5, 'среден tick ' + avg.toFixed(2)); assert.ok(times[570] < 10);
});
