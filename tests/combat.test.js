// Бой и поведение на мобовете. Първата част е с малки изкуствени данни върху равен терен, втората е с истинските.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCombat } from '../server/game/combat-core.js';
import { buildAI } from '../server/game/ai-core.js';
import { buildChase } from '../server/game/ai-chase.js';
import { clearLine } from '../shared/los.js';
import { planSpawns } from '../server/game/ai-spawn.js';
import { DAY_MS, STAMINA, SPEED, slotsOf } from '../shared/constants.js';
import * as DATA from '../shared/data/index.js';
const { QUESTS } = DATA;
import * as WORLD from '../shared/world.js';
import { deriveStats, armorReduction, mobDamageAt, mobHpAt, DEFENSE_CAP, HORO_BLESSING } from '../shared/formulas.js';
import { buildPathfinder } from '../server/game/ai-path.js';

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

test('прекъсване: kick в castStart и E.cast, castStop носи кой, ефектът спира, мобът млъква', () => {
  const w = makeWorld(), p = w.player({ hp: 1e4, maxHp: 1e4 }), m = w.dummy(), C = w.combat;
  assert.ok(C.useMobAbility(m, 'm_bolt', p)); assert.equal(m.cast.kick, true); assert.equal(w.of('castStart').at(-1).kick, true);
  w.run(1000); C.cast(p, 'kick', m.id); assert.equal(m.cast, null);
  assert.deepEqual({ ...w.of('castStop').at(-1), at: 0 }, { at: 0, k: 'castStop', src: m.id, kicked: true, by: p.id });
  C.setAttack(p, false); assert.equal(C.useMobAbility(m, 'm_bolt', p), false, 'заглушен');
  w.run(2900); assert.equal(w.of('dmg').filter((e) => e.tgt === p.id).length, 0, 'ефектът не идва'); assert.equal(C.useMobAbility(m, 'm_bolt', p), false);
  w.run(200); assert.ok(C.useMobAbility(m, 'm_bolt', p)); w.run(2100); assert.equal(w.of('dmg').filter((e) => e.ability === 'm_bolt').length, 1);
  // телеграфът не се прекъсва с умение
  w.evs.length = 0; assert.ok(C.useMobAbility(m, 'm_slam', p)); assert.equal(m.cast.kick, false); assert.equal(w.of('castStart')[0].kick, false);
  C.cast(p, 'kick', m.id); assert.ok(m.cast); assert.equal(w.of('castStop').length, 0); w.run(1600); assert.ok(w.of('dmg').some((e) => e.ability === 'm_slam'));
  // зашеметяването също прекъсва и казва кой
  C.useMobAbility(m, 'm_bolt', p); w.run(1100); C.cast(p, 'stun', m.id); assert.equal(m.cast, null); assert.equal(w.of('castStop').at(-1).by, p.id);
  // герой: собственото спиране не е прекъсване; прекъснатото умение чака 3 сек
  const a = w.player({ pvp: true, x: 10 }), b = w.player({ pvp: true, x: 10, z: 3 });
  C.cast(a, 'bolt', b.id); assert.equal(a.cast.kick, true); w.run(300); C.cancelCast(a); assert.equal(w.of('castStop').at(-1).kicked, undefined);
  w.run(1100); C.cast(a, 'bolt', b.id); w.run(300); C.cast(b, 'kick', a.id); assert.equal(a.cast, null); assert.equal(w.of('castStop').at(-1).by, b.id); assert.equal(a.cooldowns.bolt, w.now + 3000);
});

test('отказите носят причина и умение; друга причина минава веднага, същата не залива', () => {
  const w = makeWorld(), p = w.player({ pvp: true }), m = w.dummy(), C = w.combat, last = () => w.errors.at(-1);
  const no = (id, tgt, code) => { const n = w.errors.length; assert.equal(C.cast(p, id, tgt), false, code); assert.equal(w.errors.length, n + 1, code); assert.equal(last().code, code); assert.equal(last().ability, id); };
  no('hit', null, 'no_target'); m.z = 60; no('hit', m.id, 'range'); m.z = 3;
  p.res = 5; no('costly', m.id, 'no_mana'); p.res = 100; C.cast(p, 'costly', m.id); w.run(1500); no('costly', m.id, 'cooldown');
  const n = w.errors.length; C.cast(p, 'costly', m.id); assert.equal(w.errors.length, n, 'същата грешка не се повтаря');
  C.addAura(m, p, 'stun'); no('hit', m.id, 'stunned'); w.run(2100);
  // целта изчезва, докато трае кастът
  C.cast(p, 'bolt', m.id); C.kill(m, p); w.run(1100); assert.equal(last().code, 'no_target'); assert.equal(w.of('castStop').length, 1);
  // маната свършва, докато трае кастът
  T_ABIL.dear = { ...T_ABIL.bolt, id: 'dear', cost: 50 }; const k = w.dummy(); w.run(1000); p.res = 60; C.cast(p, 'dear', k.id); p.res = 0; w.run(1100); assert.equal(last().code, 'no_mana'); delete T_ABIL.dear;
});

test('опашка: умение, натиснато до 0,4 сек по-рано, тръгва само; по-рано от това е отказ', () => {
  const w = makeWorld(), p = w.player(), m = w.dummy(), C = w.combat;
  C.cast(p, 'hit', m.id); C.setAttack(p, false); w.run(500); assert.equal(C.cast(p, 'hit', m.id), false);
  w.run(100); assert.equal(C.cast(p, 'hit', m.id), true); assert.equal(w.of('cast').length, 1); w.run(350); assert.equal(w.of('cast').length, 1); w.run(100); assert.equal(w.of('cast').length, 2);
  C.setAttack(p, false); w.run(1100); C.cast(p, 'bolt', m.id); w.run(700); assert.equal(C.cast(p, 'hit', m.id), true, 'и по време на каст'); w.run(350); assert.equal(w.of('cast').length, 4);
});

test('автоатаката не връща старата цел, а при нова цел продължава по нея', () => {
  const w = makeWorld(), p = w.player(), a = w.dummy({ z: 14 }), b = w.dummy({ z: 2, x: 1 }), C = w.combat; p.stats.weapon.range = 3.2;
  C.cast(p, 'bolt', a.id); assert.equal(p.target, a.id, 'без цел взима целта на умението'); w.run(1050); p.target = b.id; w.run(700);
  assert.ok(a.hp < a.maxHp); assert.equal(p.target, b.id); assert.equal(p.attacking, false);
  C.setAttack(p, true); w.run(100); assert.ok(b.hp < b.maxHp); p.target = a.id; a.z = 2; const n = w.of('swing').length; w.run(1500); assert.equal(w.of('swing').length, n, 'смяната не дава безплатен удар'); w.run(600); assert.equal(w.of('swing').at(-1).tgt, a.id);
});

test('в бой: 5 сек след последния удар, без мигане; лечителят и цялата дружина са в боя', () => {
  const w = makeWorld(), p = w.player({ party: 1, hp: 1e5, maxHp: 1e5 }), h = w.player({ party: 1, x: 15, hp: 1e5, maxHp: 1e5 }), on = (e) => e.combatUntil > w.now;
  const d = w.dummy(); w.combat.dealDamage(p, d, 1); w.run(4900); assert.ok(on(p)); w.run(200); assert.ok(!on(p));
  p.hp = 1000; w.combat.dealDamage(p, d, 1); assert.ok(!on(h)); w.combat.cast(h, 'mend', p.id); assert.ok(on(h), 'лечителят влиза'); w.run(5100); assert.ok(!on(h) && !on(p));
  // враг гони единия; другият е в списъка му и остава в бой, макар да не удря
  const m = w.ai.summon('wolf', 0, 4); m.hp = m.maxHp = 1e6; w.combat.dealDamage(p, m, 500); w.combat.dealDamage(h, m, 1);
  let blink = 0; w.run(12000, () => { if (!on(p) || !on(h)) blink++; }); assert.equal(blink, 0);
  p.x = h.x = 500; w.run(5200); assert.ok(m.state !== 'chase'); assert.ok(!on(p) && !on(h));
});

test('дълго прикован враг не се отказва и не се лекува', () => {
  const w = makeWorld(), p = w.player({ hp: 1e5, maxHp: 1e5 }), m = w.ai.summon('wolf', 0, 9); w.combat.dealDamage(p, m, 50, { crit: false }); const hp = m.hp;
  w.combat.addAura(p, m, 'root', { duration: 8 }); w.run(7900); assert.equal(m.state, 'chase'); assert.equal(m.hp, hp);
  w.run(3000); assert.ok(w.of('dmg').some((e) => e.tgt === p.id), 'после пак напада');
});

test('аури: щети и лечение във времето, трупане, вцепеняване, приковаване, поглъщане', () => {
  const w = makeWorld(), p = w.player(), m = w.dummy();
  w.combat.cast(p, 'dot', m.id); w.run(4200); assert.equal(m.hp, m.maxHp - 20); assert.equal(m.auras.length, 0);
  w.combat.addAura(p, m, 'dot'); w.combat.addAura(p, m, 'dot'); assert.equal(m.auras[0].stacks, 2);
  p.hp = 50; p.combatUntil = w.now + 1e6; w.combat.cast(p, 'hot', p.id); w.run(4200); assert.ok(p.hp >= 74 && p.hp <= 76, 'лечение ' + p.hp); assert.ok(w.of('dmg').some((e) => e.aura === 'dot')); assert.equal(w.of('heal').length, 4); assert.ok(w.of('heal').every((e) => e.aura === 'hot'));
  w.combat.cast(p, 'stun', m.id); assert.equal(w.combat.modsOf(m).stunned, true); w.run(2100); assert.equal(w.combat.modsOf(m).stunned, false);
  w.combat.cast(p, 'root', m.id); assert.equal(w.combat.modsOf(m).rooted, true); w.run(1100);
  w.combat.cast(p, 'shield'); const hp = p.hp; w.combat.dealDamage(m, p, 15, { crit: false }); assert.equal(p.hp, hp); assert.equal(w.of('dmg').at(-1).result, 'absorb');
  w.combat.dealDamage(m, p, 15, { crit: false }); assert.equal(p.hp, hp - 10); assert.ok(!p.auras.some((a) => a.aura === 'shield'));
});

test('движение: набег, пренасяне, отблъскване; стената спира', () => {
  const w = makeWorld({ isWalkable: (x, z) => z < 30 }), p = w.player(), m = w.dummy({ z: 15 });
  w.combat.cast(p, 'charge', m.id); assert.ok(p.z > 11 && p.z < 14, 'z=' + p.z);
  const d = w.of('cast').at(-1).dash; assert.ok(d && d.z < 1 && Math.abs(d.tz - p.z) < 0.01 && d.ms > 300 && d.ms < 900, JSON.stringify(d));
  assert.equal(m.hp, m.maxHp, 'ударът чака пристигането'); w.run(d.ms + 60); assert.ok(m.hp < m.maxHp); w.run(1100);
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
  const calm = b.stats.power; w.run(12000); const te = w.of('telegraph'); assert.ok(te.length); assert.equal(te[0].dur, 1500);
  assert.ok(w.of('dmg').some((e) => e.ability === 'm_slam' && e.at - te[0].at >= 1450));
  // който излезе от кръга, не е ударен
  w.evs.length = 0; let tries = 0; while (!w.of('telegraph').length && tries++ < 400) w.run(50);
  const t0 = w.of('telegraph')[0]; p.x = t0.x + 7; p.z = t0.z; w.run(1600); assert.equal(w.of('dmg').filter((e) => e.ability === 'm_slam').length, 0);
  b.hp = b.maxHp * 0.6; w.run(600); assert.equal(b.phase, 2); assert.ok([...w.entities.values()].some((e) => e.summoner === b.id));
  b.hp = b.maxHp * 0.3; w.run(600); assert.equal(b.phase, 3); assert.ok(b.stats.power > calm);
  w.combat.addAura(p, b, 'stun'); assert.equal(w.combat.modsOf(b).stunned, false);
  p.x = 400; w.run(25000); assert.equal(b.hp, b.maxHp); assert.equal(b.phase, 1); assert.equal(b.stats.power, calm); assert.ok(![...w.entities.values()].some((e) => e.summoner));
  w.run(185000); assert.ok(!w.entities.has(b.id), 'без противници си отива');
});

// ---------- истинските данни ----------
const { ABILITIES, AURAS, MOBS, ITEMS, CLASSES, RACES, PIECES, TALENTS } = DATA;
const realFlat = { ABILITIES, AURAS, MOBS, ITEMS, CLASSES, PIECES, TALENTS };
const races = Object.keys(RACES);

/** Екипировка за нивото: качество най-много „рядко" и на едно ниво под героя, както би носил обикновен играч. */
/** Местата, добавени в 0.3.44; old = герой само със старите шест. */
const SMALL = ['neck', 'shoulders', 'wrist', 'hands', 'waist', 'feet', 'ring', 'trinket'];
function gear(classId, level, old = false) {
  const eq = {}, score = (it) => Object.entries(it.stats || {}).reduce((s, [k, v]) => s + v * ({ power: 3, crit: 200, armor: 0.6, hp: 0.5 }[k] || 0.2), 0) + (it.weapon ? (it.weapon.damage[0] + it.weapon.damage[1]) / it.weapon.speed * 3 : 0);
  for (const it of Object.values(ITEMS)) {
    if (!it.slot || it.level > level - 1 || it.quality > 2 || (it.classes?.length && !it.classes.includes(classId)) || (it.weapon && !CLASSES[classId].weapons.includes(it.weapon.kind))) continue;
    if (it.slot === 'offhand' && classId !== 'warrior' || old && SMALL.includes(it.slot)) continue;
    const at = slotsOf(it.slot), i = at.findIndex((k) => !eq[k] || score(it) > score(ITEMS[eq[k].item])); if (i < 0) continue;
    if (i + 1 < at.length && eq[at[i]]) eq[at[i + 1]] = eq[at[i]]; // по-слабият от двойката минава на второто място
    eq[at[i]] = { item: it.id };
  }
  return eq;
}
function hero(w, classId, level, o = {}) {
  const p = w.player({ classId, race: 'slav', level, talents: {}, foods: [], equipment: gear(classId, level, o.old), party: 1, ...o });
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
function bossFight(id, classes, skill, seed = 7, below = 0, old = false) {
  const def = MOBS[id], w = makeWorld(realFlat, DAY_MS / 2, true); w.rng = lcg(seed); w.tele = [];
  const lvl = def.level[0] - below, team = classes.map((c, i) => hero(w, c, lvl, { x: 200 + i * 2 - 4, z: 212, race: races[i % races.length], old }));
  const b = w.ai.summon(id, 200, 200, team[0]); let t = 0, seen = 0, min = 1;
  while (!b.dead && team.some((p) => !p.dead) && t < 900000) {
    w.run(50, () => { for (; seen < w.evs.length; seen++) if (w.evs[seen].k === 'telegraph' && w.evs[seen].src === b.id) w.tele.push(w.evs[seen]); w.tele = w.tele.filter((x) => w.now < x.at + x.dur); for (const p of team) brain(w, p, b, team, skill); });
    t += 50; if (!b.dead) min = Math.min(min, b.hp / b.maxHp); if (b.state === 'return') break;
  }
  return { win: b.dead, time: t / 1000, dead: team.filter((p) => p.dead).length, min: +min.toFixed(2), casts: w.of('telegraph').length, adds: w.of('boss').length };
}
const GROUP = ['warrior', 'priest', 'mage', 'ranger', 'berserker'];

// ---------- пасивна защита, далекобойни, пътници, трупове ----------
test('пасивен блок и отбиване: шанс, само отпред, само физически, щитът спира повече', () => {
  const run = (o, opts = {}, yaw = 0, n = 4000) => {
    const w = makeWorld({ ITEMS: { щит: { slot: 'offhand', family: 'shield' }, амулет: { slot: 'offhand', family: 'amulet' } } }), p = w.player({ hp: 1e9, maxHp: 1e9, yaw, equipment: o.off ? { offhand: { item: o.off } } : {} }), m = w.dummy({ z: 2 });
    p.stats.block = o.block || 0; p.stats.parry = o.parry || 0; const c = { hit: 0, block: 0, parry: 0 }, amt = {};
    for (let i = 0; i < n; i++) { const r = w.combat.dealDamage(m, p, 100, { crit: false, ...opts }); c[r.result]++; amt[r.result] = r.amount; }
    assert.equal(w.of('dmg').filter((e) => e.result === 'parry').length, c.parry, 'събитието носи изхода');
    return { block: c.block / n, parry: c.parry / n, amt };
  };
  const a = run({ block: 0.2, parry: 0.1 }); assert.ok(Math.abs(a.block - 0.2) < 0.03 && Math.abs(a.parry - 0.1) < 0.03, JSON.stringify(a)); assert.deepEqual(a.amt, { hit: 100, block: 50, parry: 0 });
  assert.equal(run({ block: 0.4, off: 'щит' }).amt.block, 30); assert.equal(run({ block: 0.4, off: 'амулет' }).amt.block, 50, 'амулетът не е щит');
  const none = (r) => assert.equal(r.block + r.parry, 0);
  none(run({ block: 0.4, parry: 0.4 }, {}, Math.PI)); none(run({ block: 0.4, parry: 0.4 }, { school: 'fire' })); none(run({ block: 0.4, parry: 0.4 }, { dot: true })); none(run({}));
  const top = run({ block: 5, parry: 0 }); assert.ok(Math.abs(top.block - DEFENSE_CAP) < 0.04, 'таван');
  // отбит удар не носи и останалите ефекти
  const w = makeWorld({ ABILITIES: { ...T_ABIL, m_sting: { ...T_ABIL.m_bolt, id: 'm_sting', castTime: 0, effects: [{ kind: 'damage', base: 5, power: 0 }, { kind: 'aura', aura: 'root', to: 'target' }] } } }), p = w.player({ hp: 1e6, maxHp: 1e6 }), m = w.dummy({ z: 2 }); p.stats.parry = 0.4; let seen = 0;
  for (let i = 0; i < 60; i++) { p.auras.length = 0; w.evs.length = 0; w.combat.useMobAbility(m, 'm_sting', p); p._dr = null; const parried = w.of('dmg')[0].result === 'parry'; seen += parried; assert.equal(p.auras.length, parried ? 0 : 1); }
  assert.ok(seen > 10);
});

test('показатели: защита по клас, щит и ниво; хорото вдига всичко с 10% и пада с аурата', () => {
  const at = (classId, level, equipment = {}, x = {}) => deriveStats({ classId, race: 'slav', level, equipment, talents: {}, foods: [], ...x });
  for (const c of Object.keys(DATA.CLASSES)) for (const k of ['block', 'parry']) { let last = -1; for (let L = 1; L <= 40; L++) { const v = at(c, L)[k]; assert.ok(v >= last && v <= DEFENSE_CAP, `${c} ${k} ${L}`); last = v; } }
  const sh = { offhand: { item: 'start_shield' } }; assert.ok(at('warrior', 1, sh).block > at('warrior', 1).block); assert.ok(at('warrior', 1, sh).block + at('warrior', 1, sh).parry < 0.12, 'в началото е малка');
  assert.ok(at('warrior', 40, { offhand: { item: 'shield_5' } }).block > 0.15); assert.ok(at('rogue', 40).parry > at('mage', 40).parry);
  const a = at('warrior', 19, sh), b = at('warrior', 19, sh, { auras: [{ aura: HORO_BLESSING }] });
  for (const k of ['maxHp', 'maxStamina', 'power', 'armor', 'crit', 'hpRegen', 'speed', 'block', 'parry']) assert.ok(Math.abs(b[k] / a[k] - 1.1) < 0.01, `${k} ${a[k]} → ${b[k]}`);
  const w = makeWorld({ ...realFlat, AURAS: { ...AURAS, [HORO_BLESSING]: { id: HORO_BLESSING, debuff: false, duration: 1800, maxStacks: 1 } } }, DAY_MS / 2, true), p = hero(w, 'mage', 5), hp = p.maxHp;
  w.combat.addAura(p, p, HORO_BLESSING, { duration: 1800 }); assert.ok(Math.abs(p.maxHp - hp * 1.1) <= 1, 'закръгляне');
  w.combat.dealDamage(null, p, 1e9, { crit: false }); assert.ok(p.dead && p.auras.some((x) => x.aura === HORO_BLESSING), 'трае през смърт');
  w.combat.removeAura(p, HORO_BLESSING); assert.equal(p.maxHp, hp);
});

test('всеки клас: от колко метра удря автоматично; снарядът носи щетата при попадение', () => {
  const reach = {};
  for (const classId of Object.keys(DATA.CLASSES)) {
    const fires = (z) => { const w = makeWorld(realFlat, DAY_MS / 2, true), p = w.player({ classId, level: 1, talents: {}, foods: [], equipment: { weapon: { item: DATA.CLASSES[classId].startEquip.weapon } } }); w.recalc(p); p.hp = p.maxHp; const m = w.dummy({ z, mob: 'valk' }); w.combat.setAttack(p, true, m); w.run(50); return { w, m, s: w.of('swing')[0] }; };
    let far = 0; for (let z = 1; z <= 40; z += 0.5) if (fires(z).s) far = z; reach[classId] = far;
    const ranged = ['mage', 'priest', 'ranger'].includes(classId);
    if (!ranged) { assert.ok(far < 5, `${classId} ${far}`); continue; }
    assert.ok(far >= 28 && far < 31, `${classId} стига до ${far} м`);
    const { w, m, s } = fires(28); assert.ok(s.travel > 900 && s.travel < 1100, `полет ${s.travel}`); assert.equal(m.hp, m.maxHp); w.combat.setAttack([...w.players.values()][0], false);
    w.run(s.travel - 100); assert.equal(m.hp, m.maxHp, 'още лети'); w.run(150); assert.ok(m.hp < m.maxHp, 'попадна');
    const near = fires(1.5); near.w.run(100); assert.ok(near.s && near.m.hp < near.m.maxHp, 'бие и отблизо');
  }
  if (process.env.SHOW) console.log('обхват', reach);
});

test('линия на видимост: хълмът спира стрелата на героя и на стрелеца', () => {
  const hill = { heightAt: (x, z) => (Math.abs(z - 10) < 2 && Math.abs(x) < 6 ? 8 : 0) };
  const w = makeWorld(hill), p = w.player(), m = w.dummy({ z: 20 }); p.stats.weapon = { kind: 'bow', damage: [5, 5], speed: 2, range: 28 };
  w.combat.setAttack(p, true, m); w.run(1500); assert.equal(w.of('swing').length, 0); assert.equal(w.combat.cast(p, 'hit', m.id), false); assert.ok(w.errors.some((e) => e.code === 'no_target'));
  p.x = 18; w.run(1500); assert.ok(w.of('swing').length, 'отстрани се вижда');
  const w2 = makeWorld(hill), q = w2.player({ hp: 9e3, maxHp: 9e3 }), a = w2.ai.summon('archer', 0, 16, q); assert.equal(w2.combat.canSee(a, q), false); w2.run(1000); assert.equal(w2.of('swing').length, 0); w2.run(9000); assert.ok(q.hp < 9e3, 'стрелецът се приближава, докато види');
  const wall = makeWorld({ colliderAt: (x, z) => (Math.abs(z - 5) < 0.6 ? { x: 0, z: 5, h: 6 } : null) }); assert.equal(wall.combat.canSee({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 12, kind: 'player' }), false);
});

const E_MOBS = { ...T_MOBS, пътник: { ...mobDef({ behavior: 'escort', aggro: 0, damage: 0, hp: 400 }), id: 'пътник' } };
const E_POIS = { c: { id: 'c', kind: 'city', x: 0, z: 0, radius: 60 }, край: { id: 'край', kind: 'camp', x: 200, z: 0, radius: 10 } };
const trip = (over = {}, o = {}, px = 0) => {
  const w = makeWorld({ MOBS: E_MOBS, POIS: E_POIS, ...over }), p = w.player({ x: px, hp: 1e5, maxHp: 1e5, quests: { active: [{ id: 'q1' }] } }); w.done = []; w.escortDone = (...a) => w.done.push(a);
  const e = w.ai.startEscort(p, 'q1', { kind: 'escort', mob: 'пътник', from: [0, 0], to: 'край', ...o }); return { w, p, e };
};
const follow = (w, p, e, gap = 4, speed = SPEED.run) => () => { const d = Math.hypot(e.x - p.x, e.z - p.z); p.anim = 'idle'; if (d > gap) { p.x += ((e.x - p.x) / d) * speed * 0.05; p.z += ((e.z - p.z) / d) * speed * 0.05; } };

test('ескорт: стига до целта, заобикаля вода, чака изостаналия, държи темпото', () => {
  const lake = (x, z) => !(x > 60 && x < 100 && z > -50 && z < 40);
  const { w, p, e } = trip({ isWalkable: lake }); assert.ok(e && e.escort === 'q1' && e.owner === p.id && e.kind === 'mob');
  w.run(9000); assert.ok(e.x > 10 && Math.hypot(e.x - p.x, e.z - p.z) < 21, `чака: ${e.x}`); const x = e.x; w.run(4000); assert.ok(Math.abs(e.x - x) < 0.5); assert.equal(w.done.length, 0);
  let wet = 0, t = 0; const go = follow(w, p, e); while (!w.done.length && t++ < 400) w.run(500, () => { go(); if (!lake(e.x, e.z)) wet++; });
  assert.deepEqual(w.done.map((a) => [a[0], a[1], a[2]]), [[p, 'q1', true]]); assert.equal(wet, 0); assert.ok(Math.hypot(e.x - 200, e.z) < 12); w.run(9500); assert.ok(!w.entities.has(e.id));
  // играч, който тича напред, води пътника с бяг
  const b = trip(); b.w.run(1000); const x0 = b.e.x, t0 = b.w.now; b.w.run(15000, () => { b.p.x += SPEED.run * 0.05; }); const v = ((b.e.x - x0) / (b.w.now - t0)) * 1000; assert.ok(v > SPEED.run * 0.9, `темпо ${v.toFixed(1)}`);
});

test('ескорт: играчи не го удрят, враговете го нападат; засада, смърт, изоставяне, отказ и ново тръгване', () => {
  const { w, p, e } = trip({}, { ambush: [{ at: 0.2, mob: 'wolf', count: 3 }] }), C = w.combat, q = w.player({ x: 3, pvp: true }); p.pvp = true;
  assert.equal(C.canAttack(p, e), false); assert.equal(C.canAttack(q, e), false); assert.equal(C.canHelp(p, e), true); C.setAttack(p, true, e); w.run(500); assert.equal(e.hp, e.maxHp); C.setAttack(p, false);
  w.players.delete(q.id); w.remove(q.id);
  const wild = w.ai.summon('wolf', e.x + 4, 5); assert.equal(C.canAttack(wild, e), true); w.run(2500); assert.ok(e.hp < e.maxHp, 'дивият вълк го хапе сам'); C.dealDamage(p, wild, 1e6, { crit: false });
  let wolves = [], t = 0; const go = follow(w, p, e); while (!wolves.length && t++ < 60) { w.run(500, go); wolves = [...w.entities.values()].filter((m) => m.mob === 'wolf' && !m.dead); }
  assert.equal(wolves.length, 3, 'засадата'); assert.ok(e.x > 25 && e.x < 90, `на ${e.x}`); w.run(4000, go); const hp = e.hp, x = e.x; assert.ok(wolves.some((m) => m.target === e.id || m.target === p.id)); w.run(1000, go); assert.ok(Math.abs(e.x - x) < 0.5, 'спира при нападение');
  for (const m of wolves) C.dealDamage(p, m, 1e6, { crit: false }); assert.ok(w.killed.length >= 4, 'засадата дава награда'); w.run(8000, go); assert.ok(e.x > x + 5, 'продължава'); assert.ok(e.hp >= hp);
  C.dealDamage(w.ai.summon('wolf', e.x, 2), e, 1e6, { crit: false }); assert.ok(e.dead); assert.deepEqual(w.done.map((a) => a.slice(1)), [['q1', false]]); assert.ok(!w.killed.some(([m]) => m === e));
  p.x = 0; p.z = 0; const again = w.ai.startEscort(p, 'q1', { mob: 'пътник', from: [0, 0], to: 'край' }); assert.ok(again && !again.dead && again.x === 0); w.run(1000);
  p.x = -300; w.run(29000); assert.equal(w.done.length, 1); w.run(3000); assert.equal(w.done.length, 2); assert.equal(w.done[1][2], false); assert.ok(!w.entities.has(again.id));
  p.x = 0; const third = w.ai.startEscort(p, 'q1', { mob: 'пътник', from: 'c', to: 'край' }); w.run(500); p.quests.active = []; w.run(500); assert.ok(!w.entities.has(third.id)); assert.equal(w.done.length, 2, 'отказът не е провал');
  assert.equal(w.ai.startEscort(p, 'q1', { mob: 'няма', from: [0, 0], to: 'край' }), null);
});

test('ескорт по истинската карта: пътят е проходим и пътникът го изминава', () => {
  const P = buildPathfinder(WORLD);
  for (const [a, b] of [['pliska', 'odesos'], ['pliska', 'camp_razboinici'], ['zikideva', 'beroe'], ['serdika', 'rila_lakes']]) {
    const A = WORLD.POIS[a], B = WORLD.POIS[b], job = P.find(A, { x: B.x, z: B.z, r: B.radius * 0.5 }); let n = 0; while (job.status === 'run' && n++ < 5000) job.step(200);
    assert.equal(job.status, 'done', `${a} → ${b}`); for (const q of job.points) assert.ok(WORLD.isWalkable(q.x, q.z));
  }
  const w = makeWorld({ ...realFlat, MOBS: { ...MOBS, ...E_MOBS }, heightAt: WORLD.heightAt, isWalkable: WORLD.isWalkable, inSafeZone: WORLD.inSafeZone, regionAt: WORLD.regionAt, slopeAt: WORLD.slopeAt, roadDist: WORLD.roadDist, colliderAt: WORLD.colliderAt, POIS: WORLD.POIS });
  const s = WORLD.POIS.pliska, p = w.player({ x: s.x, z: s.z, y: s.y, hp: 1e6, maxHp: 1e6 }); w.done = []; w.escortDone = (...a) => w.done.push(a);
  const e = w.ai.startEscort(p, 'q', { mob: 'пътник', from: 'pliska', to: 'camp_razboinici' }); let bad = 0, jump = 0, lx = e.x, lz = e.z, t = 0; const go = follow(w, p, e, 3);
  while (!w.done.length && t++ < 600) w.run(500, () => { go(); p.y = WORLD.heightAt(p.x, p.z); if (!WORLD.isWalkable(e.x, e.z)) bad++; if (Math.hypot(e.x - lx, e.z - lz) > 1.5) jump++; lx = e.x; lz = e.z; });
  if (process.env.SHOW) console.log('ескорт Плиска → разбойници', t / 2, 'сек, скокове', jump);
  assert.equal(w.done[0]?.[2], true); assert.equal(bad, 0); assert.equal(jump, 0);
});

test('истинските поръки за съпровождане: минават се сам на нивото им през живия свят', () => {
  const list = Object.values(DATA.QUESTS).flatMap((q) => q.objectives.filter((o) => o.kind === 'escort').map((o) => [q, o])), rows = [];
  for (const [q, o] of list) for (const classId of ['warrior', 'mage', 'rogue']) {
    const w = makeWorld({ ...realFlat, heightAt: WORLD.heightAt, isWalkable: WORLD.isWalkable, inSafeZone: WORLD.inSafeZone, regionAt: WORLD.regionAt, slopeAt: WORLD.slopeAt, roadDist: WORLD.roadDist, colliderAt: WORLD.colliderAt, POIS: WORLD.POIS }, DAY_MS / 2, true);
    w.ai.spawnAll(); w.done = []; w.escortDone = (...a) => w.done.push(a[2]); const at = WORLD.POIS[o.from] || { x: o.from[0], z: o.from[1] };
    const p = hero(w, classId, q.level, { x: at.x, z: at.z, y: WORLD.heightAt(at.x, at.z) }); p.quests = { active: [{ id: q.id }] }; p.foods = Object.values(ITEMS).filter((i) => i.food && i.level <= q.level).sort((a, b) => b.food.hp - a.food.hp).slice(0, 2).map((i) => ({ item: i.id })); w.recalc(p); p.hp = p.maxHp; let potions = 2, potAt = 0; const pot = Object.values(ITEMS).filter((i) => i.potion?.hp && i.level <= q.level).sort((a, b) => b.potion.hp - a.potion.hp)[0];
    const e = w.ai.startEscort(p, q.id, o); assert.ok(e, q.id); assert.ok(Math.hypot(e.x - at.x, e.z - at.z) < 12, `${q.id} тръгва от мястото си`); const go = follow(w, p, e, 3); let t = 0, low = 1, rest = false; w.tele = [];
    while (!w.done.length && !p.dead && t < 600000) {        // ранен си почива, а пътникът го чака
      w.run(50, () => { const foe = w.ai.awake.filter((m) => !m.dead && m.state === 'chase' && (m.target === e.id || m.target === p.id) && Math.hypot(m.x - p.x, m.z - p.z) < 30).sort((a, b) => a.hp - b.hp)[0];
        if (pot && potions && foe && p.hp < p.maxHp * 0.35 && w.now >= potAt) { potions--; potAt = w.now + pot.potion.cooldown * 1000; p.hp = Math.min(p.maxHp, p.hp + pot.potion.hp); }
        if (foe) { p.yaw = Math.atan2(foe.x - p.x, foe.z - p.z); brain(w, p, foe, [p], false); } else { w.combat.setAttack(p, false); if (p.hp < p.maxHp * 0.75) rest = true; else if (p.hp > p.maxHp * 0.95) rest = false; if (rest) p.anim = 'idle'; else go(); } p.y = WORLD.heightAt(p.x, p.z); });
      t += 50; low = Math.min(low, e.hp / e.maxHp); w.evs.length = 0;
    }
    rows.push({ q: q.id, classId, ok: w.done[0] === true, sec: Math.round(t / 1000), escortLow: +low.toFixed(2), hp: +(p.hp / p.maxHp).toFixed(2) });
  }
  if (process.env.SHOW) console.table(rows);
  for (const [q] of list) assert.ok(rows.filter((r) => r.q === q.id && r.ok).length >= 2, JSON.stringify(rows.filter((r) => r.q === q.id)));
});

test('трупът чака, докато има плячка, а мястото се заселва отново', () => {
  for (const key of ['lootUntil', 'respawnAt']) {              // ядрото може да отложи което и да е от двете
    const w = makeWorld(); w.ai.spawnAll(); const s = w.ai.slots.find((x) => x.def.id === 'wolf'), e = s.e, p = w.player({ x: 2000 });
    w.combat.dealDamage(p, e, 1e6, { crit: false }); e[key] = w.now + 200000; w.run(12000); assert.ok(w.entities.has(e.id)); assert.equal(s.e, null);
    w.now += 130000; w.run(1000); assert.ok(s.e && s.e !== e && !s.e.dead, 'нов обитател'); assert.ok(w.entities.has(e.id), 'трупът още е тук'); w.now += 60000; w.run(1000); assert.ok(!w.entities.has(e.id)); assert.ok(w.entities.has(s.e.id));
    const r = w.ai.summon('boar', 1990, 0); w.combat.dealDamage(p, r, 1e6, { crit: false }); r[key] = w.now + 50000; w.run(12000); assert.ok(w.entities.has(r.id)); r.lootUntil = r.respawnAt = 0; w.run(600); assert.ok(!w.entities.has(r.id), 'изпразненият си отива');
  }
});

test('всички истински умения се изпълняват без грешка', () => {
  for (const ab of Object.values(ABILITIES)) if (!ab.common) {
    const w = makeWorld(realFlat, DAY_MS / 2, true), classId = ab.classId || 'warrior', p = hero(w, classId, 40, { race: ab.race || 'slav', hp: 0 }), q = hero(w, 'warrior', 40, { party: 2, x: 1, z: 3 });
    const mobId = Object.values(MOBS).find((m) => !m.boss && m.behavior === 'hostile').id, m = w.ai.summon(mobId, 0, ab.minRange ? ab.minRange + 3 : 2.5); m.hp = m.maxHp = 1e6; p.res = p.maxRes; p.hp = 100;
    const gains = ab.effects.every((f) => f.kind === 'resource'); if (gains) p.res = 0;
    if (ab.talent) { const t = Object.values(TALENTS).find((x) => x.grants === ab.id); if (!t) continue; p.talents = { ...p.talents, [t.id]: 1 }; }   // има ли талант за всяко такова умение, пази data.test
    if (ab.minRange) { const z = m.z; m.z = p.z + 2.5; assert.equal(w.combat.cast(p, ab.id, m.id), false, ab.id + ' отблизо'); m.z = z; w.errors && (w.errors.length = 0); }
    if (ab.classId || ab.race) assert.equal(w.combat.cast(p, ab.id, ab.target === 'enemy' ? m.id : null), true, ab.id + ' ' + JSON.stringify(w.errors));
    else assert.equal(w.combat.useMobAbility(m, ab.id, q), true, ab.id);
    w.run(4000); assert.ok(w.of('cast').some((e) => e.ability === ab.id), ab.id + ' няма cast');
    for (const e of [p, q, m]) for (const k of ['x', 'y', 'z', 'hp']) assert.ok(Number.isFinite(e[k]), `${ab.id}: ${k}`);
    const src = ab.classId || ab.race ? p.id : m.id, did = gains && p.res > 0 || w.evs.some((e) => (e.k === 'dmg' || e.k === 'heal') && e.src === src || e.k === 'aura' && e.on) || ab.effects.every((f) => f.kind === 'summon') && [...w.entities.values()].some((e) => e.summoner);
    assert.ok(did, ab.id + ' няма ефект');
  }
});

test('всеки истински каст на враг, който се показва като прекъсваем, наистина се прекъсва', () => {
  const foe = Object.values(MOBS).find((m) => !m.boss && m.behavior === 'hostile').id; let n = 0;
  for (const ab of Object.values(ABILITIES)) if (!ab.common && !ab.classId && !ab.race && ab.castTime > 0) {
    const w = makeWorld(realFlat, DAY_MS / 2, true), p = hero(w, 'mage', 20), m = w.ai.summon(foe, 0, 2.5); m.state = 'dummy'; m.def = { ...m.def, behavior: 'passive' }; m._wander = Infinity; m.maxHp = 1e6; m.hp = 5e5;
    assert.ok(w.combat.useMobAbility(m, ab.id, ab.target === 'enemy' ? p : m), ab.id); const kick = !ab.telegraph && !ab.noKick; assert.equal(m.cast.kick, kick, ab.id);
    w.run(ab.castTime * 500); assert.equal(w.combat.cast(p, 'm_thunder', m.id), true, JSON.stringify(w.errors)); w.combat.setAttack(p, false); w.run(2500);
    assert.equal(w.of('cast').some((e) => e.ability === ab.id), !kick, ab.id); if (kick) { n++; assert.ok(!w.of('dmg').some((e) => e.src === m.id) && !w.of('heal').some((e) => e.src === m.id), ab.id); }
  }
  assert.ok(n >= 15, 'прекъсваеми: ' + n);
});

test('силата на боса следва броя участници: сам, двама, трима; дойде ли още някой, расте', () => {
  const w = makeWorld(realFlat), id = 'boss_lamya', a = hero(w, 'warrior', 18, { x: 200, z: 206, party: 0 }), b = w.ai.summon(id, 200, 200, a), full = b._base.hp;
  assert.ok(b.maxHp < full * 0.3 && b.stats.power < b._base.power * 0.3, 'сам'); b.hp = b.maxHp / 2;
  const more = ['priest', 'mage'].map((c, i) => hero(w, c, 18, { x: 202 + i, z: 206 })); for (const p of more) b.threat.set(p.id, 1); w.run(4000);
  assert.equal(b.maxHp, full); assert.ok(b.hp / b.maxHp < 0.55, 'раните остават'); assert.ok(b.stats.power >= b._base.power * 0.99);
});

test('всеки бос пада от група, но не е тривиален', () => {
  const bosses = Object.values(MOBS).filter((m) => m.boss && !m.dungeon); assert.equal(bosses.length, 6); const rows = [];
  for (const c of Object.keys(CLASSES)) for (const L of [5, 10, 15, 20]) { const g = gear(c, L), o = gear(c, L, true); assert.equal(Object.keys(g).length - Object.keys(o).length, 10, `${c} ${L}: истински пълен комплект`); }
  for (const b of bosses) {
    const good = [1, 2, 3].map((s) => bossFight(b.id, GROUP, true, s)), solo = Object.keys(CLASSES).map((c) => [1, 2].some((s) => bossFight(b.id, [c], true, s).win)), bad = bossFight(b.id, GROUP, false, 5), trio = bossFight(b.id, GROUP.slice(0, 3), true, 6);
    rows.push({ boss: b.id, old: [1, 2, 3].filter((s) => bossFight(b.id, GROUP, true, s, 0, true).win).length, wins: good.filter((r) => r.win).length, time: Math.round(good[0].time), dead: good.map((r) => r.dead).join(), bossLeft: good.map((r) => r.min).join(), solo: solo.filter(Boolean).length, badTime: Math.round(bad.time), badWin: bad.win, badDead: bad.dead, trio: trio.win ? Math.round(trio.time) : trio.min });
  }
  if (process.env.SHOW) console.table(rows);
  for (const r of rows) {
    assert.ok(r.wins >= 2, `${r.boss} не може да бъде победен: ${JSON.stringify(r)}`);
    assert.ok(r.time >= 20, `${r.boss} пада твърде бързо: ${r.time} сек`);
    assert.ok(r.old >= 2, `${r.boss} не пада от група само със старите шест места: ${JSON.stringify(r)}`);
    assert.ok(r.solo >= 5, `${r.boss}: сам внимателен герой трябва да може да го победи: ${JSON.stringify(r)}`);
  }
});

test('истинската карта: популация, области и бързодействие', { skip: !WORLD.isWalkable && 'shared/world.js не е готов' }, () => {
  const w = makeWorld({ ...realFlat, heightAt: WORLD.heightAt, isWalkable: WORLD.isWalkable, inSafeZone: WORLD.inSafeZone, regionAt: WORLD.regionAt, colliderAt: WORLD.colliderAt, boulderAt: WORLD.boulderAt, slopeAt: WORLD.slopeAt, roadDist: WORLD.roadDist, POIS: WORLD.POIS }, DAY_MS * 0.9, true);
  const t = performance.now(), n = w.ai.spawnAll(), spawnMs = performance.now() - t, want = Object.values(MOBS).reduce((s, m) => s + (m.boss ? 0 : m.count || 0), 0);
  assert.equal(n, want, 'всички мобове намериха място');
  for (const s of w.ai.slots) { assert.ok(WORLD.isWalkable(s.x, s.z)); assert.ok(!WORLD.inSafeZone(s.x, s.z)); if (!s.def.poi?.length) assert.ok(s.def.regions.includes(WORLD.regionAt(s.x, s.z)), s.def.id + ' е извън областта си'); }
  // 20 играчи, всеки в бой с моб
  const ps = []; for (let i = 0; i < 20; i++) { const s = w.ai.slots[Math.floor((i * n) / 20)], p = hero(w, Object.keys(CLASSES)[i % 6], 20, { x: s.x + 2, z: s.z, y: s.e.y }); p.hp = p.maxHp = 1e7; w.combat.setAttack(p, true, s.e); ps.push(p); }
  // в играта nearby е решетка; тук търсенето е линейно, но рядко
  w.run(1000); const times = []; for (let i = 0; i < 600; i++) { const c = process.cpuUsage(); w.run(50); const u = process.cpuUsage(c); times.push((u.user + u.system) / 1000); /* процесорно време: не зависи от натоварването на машината */ w.evs.length = 0; }
  times.sort((a, b) => a - b); const avg = times.reduce((a, b) => a + b) / times.length;
  if (process.env.SHOW) console.log({ n, spawnMs, avg, p99: times[594], awake: w.ai.awake.length });
  assert.ok(avg < 5, 'среден tick ' + avg.toFixed(2)); assert.ok(times[570] < 16, `p95 ${times[570].toFixed(1)} мс`); // линейното търсене тук е по-бавно от решетката в играта: на истинския сървър p95 е около 8 мс при предел 50
});

test('населеност: поне 60% от всеки вид са сами, групи до 4, разделени една от друга, вън от градове, вода и стени', () => {
  const plan = planSpawns({ ...WORLD, MOBS }), packs = new Map(); for (const s of plan) packs.set(s.pack, [...(packs.get(s.pack) || []), s]);
  const n = [0, 0, 0, 0, 0]; for (const l of packs.values()) { assert.ok(l.length <= 4, `${l[0].def.id}: група от ${l.length}`); n[l.length]++; }
  assert.ok(n[1] / plan.length >= 0.66 && n[1] / plan.length < 0.85, `сами: ${(n[1] / plan.length * 100).toFixed(1)}% от всички`); assert.ok(n[2] > n[3] && n[3] > n[4] && n[4] > 0, 'групите: ' + n);
  for (const id of new Set(plan.map((s) => s.def.id))) { const l = plan.filter((s) => s.def.id === id), one = l.filter((s) => packs.get(s.pack).length === 1).length; if (l[0].def.model?.herd) continue; /* табунът пасе заедно и не се бие */ assert.ok(one / l.length >= 0.6, `${id}: сами са ${one} от ${l.length}`); }
  assert.ok(plan.length >= 2200, 'светът е пуст: ' + plan.length);
  const cells = new Map(), key = (x, z) => Math.floor(x / 30) * 1000 + Math.floor(z / 30); for (const s of plan) cells.set(key(s.x, s.z), [...(cells.get(key(s.x, s.z)) || []), s]);
  for (const s of plan) {
    const at = `${s.def.id} ${Math.round(s.x)},${Math.round(s.z)}`;
    assert.ok(WORLD.isWalkable(s.x, s.z), at + ': стена, вода или стръмно'); assert.ok(WORLD.waterAt(s.x, s.z) - WORLD.heightAt(s.x, s.z) < 0.3, at + ': във водата');
    for (const c of WORLD.CITIES) assert.ok(Math.hypot(c.x - s.x, c.z - s.z) > c.radius + (s.def.behavior === 'hostile' ? 25 : 12), `${at}: в ${c.id}`);
    if (s.def.behavior === 'hostile' && !s.camp) assert.ok(WORLD.roadDist(s.x, s.z) > 15, at + ': хостилен до пътя');
    if (packs.get(s.pack).length === 4) assert.ok(s.camp || s.den, at + ': четворка извън лагер и бърлога');
    if (s.def.elite) assert.equal(packs.get(s.pack).length, 1, at);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of cells.get(key(s.x + i * 30, s.z + j * 30)) || []) if (o.pack !== s.pack) assert.ok(Math.hypot(o.x - s.x, o.z - s.z) > (s.inner ? 5 : 12), `${at}: слепена с ${o.def.id}`);
  }
  const p = WORLD.POIS.pliska, near = plan.filter((s) => s.def.id === 'gligan' && Math.hypot(s.x - p.x, s.z - p.z) < 250).length; assert.ok(near >= 20, 'глиганите край Плиска: ' + near);
  const g = WORLD.POIS.ongal, home = plan.filter((s) => s.def.id === 'ongal_gligan' && Math.hypot(s.x - g.x, s.z - g.z) < 250).length; assert.ok(home >= 20, 'глиганите край Онгъла: ' + home);
  for (const s of plan) if (s.def.level[0] > 5 && !s.camp) assert.ok(Math.hypot(s.x - g.x, s.z - g.z) > 250, s.def.id + ' е твърде близо до Онгъла');
  assert.deepEqual(planSpawns({ ...WORLD, MOBS }).map((s) => [s.def.id, s.x, s.z]), plan.map((s) => [s.def.id, s.x, s.z]), 'едно и също семе, един и същ свят');
});

test('леговища: търсените животни са на групи, първите са далеч от края на света, нощем и денем на едно място', () => {
  const plan = planSpawns({ ...WORLD, MOBS }), homes = new Map(); for (const s of plan) if (s.home) homes.set(s.home, [...(homes.get(s.home) || []), s]);
  assert.ok(plan.filter((s) => !s.home && !s.camp && !s.def.elite).length < plan.length * 0.03, 'пръснати сами');
  for (const id of new Set(Object.values(QUESTS).flatMap((q) => q.objectives).filter((o) => o.kind === 'kill').map((o) => o.mob))) {
    const l = plan.filter((s) => s.def.id === id && !s.camp); if (!l.length || l[0].def.elite) continue; /* в лагерите враговете и без това са заедно */ const best = Math.max(...l.map((s) => l.filter((q) => Math.hypot(q.x - s.x, q.z - s.z) < 90).length)); assert.ok(best >= Math.min(8, l.length), `${id}: най-много ${best} наблизо`);
  }
  for (const id of ['ongal_valk', 'ongal_gligan', 'ongal_kosuta']) { const l = homes.get(id + ':0'), x = l.reduce((n, s) => n + s.x, 0) / l.length, z = l.reduce((n, s) => n + s.z, 0) / l.length; assert.ok(WORLD.boundaryDist(x, z) > 140, `${id}: първото леговище е на ${Math.round(WORLD.boundaryDist(x, z))} м от края`); assert.ok(l.length >= 10); }
});

test('далечните същества спят, а идването на играч ги буди', () => {
  const w = makeWorld(); w.ai.spawnAll(); w.run(1000); assert.equal(w.ai.awake.length, 0, 'без играчи никой не мисли');
  const s = w.ai.slots.find((x) => x.def.id === 'wolf'), p = w.player({ x: s.x + 60, z: s.z }); w.run(1000); assert.ok(w.ai.awake.includes(s.e)); assert.ok(w.ai.awake.every((e) => Math.hypot(e.x - p.x, e.z - p.z) < 170));
  p.x += 2000; w.run(1000); assert.equal(w.ai.awake.length, 0);
});

test('през стена: нито удар, нито магия, нито враг, който те усеща; навън всичко работи', () => {
  const box = { x: 0, z: 5, h: 6 }, wall = { colliderAt: (x, z) => (Math.abs(z - 5) < 0.2 ? box : null), isWalkable: (x, z) => Math.abs(z - 5) >= 0.2 };
  for (const [opts, open] of [[wall, false], [{}, true]]) {
    const w = makeWorld(opts), p = w.player({ x: 0, z: 3.8 }), m = w.ai.summon('wolf', 0, 6.2); p.nextSwing = 0;
    assert.equal(w.combat.canSee(p, m), open); w.combat.setAttack(p, true, m); w.run(5000); assert.equal(w.of('swing').length > 0, open, 'удар през стена');
  }
  // истинският град: от площада къщите пречат, а човек до човек се вижда
  const L = { heightAt: WORLD.heightAt, colliderAt: WORLD.colliderAt }, b = WORLD.townColliders().find((c) => c.r > 4 && c.h > 4), y = WORLD.heightAt(b.x, b.z) + 1.7, D = b.r + 2;
  assert.equal(clearLine(L, b.x - D, y, b.z, b.x + D, y, b.z), false); assert.equal(clearLine(L, b.x - D, y + 40, b.z, b.x + D, y + 40, b.z), true, 'над покрива се вижда');
});


test('враг заобикаля стена и скала, не стреля и не удря през тях', () => {
  // подкова: стена с две крила, в която се опира, ако върви направо
  const solid = (x, z) => (Math.abs(z - 8) < 0.6 && Math.abs(x) < 9) || (Math.abs(Math.abs(x) - 9) < 0.6 && z > 7.4 && z < 15);
  const over = { isWalkable: (x, z) => !solid(x, z), colliderAt: (x, z) => (solid(x, z) ? { x: 0, z: 8, h: 6 } : null) };
  for (const kind of ['wolf', 'archer']) {
    const w = makeWorld(over), p = w.player({ x: 0, z: 0, hp: 9e3, maxHp: 9e3 }), m = w.ai.summon(kind, 0, 13, p);
    let through = 0; w.run(9000, () => { const n = w.of('swing').filter((e) => e.src === m.id).length; if (n > (w.k || 0)) { w.k = n; if (!w.combat.canSee(m, p)) through++; } assert.ok(!solid(m.x, m.z)); });
    assert.equal(through, 0, kind + ' удря през стената'); assert.ok(w.k > 0, `${kind} не стигна: ${m.x.toFixed(1)},${m.z.toFixed(1)} ${m.state}`);
  }
  // истинският свят: през центъра на къщи и скали се минава отстрани
  const free = (x, z) => WORLD.isWalkable(x, z) && !WORLD.boulderAt(x, z, 0.4), C = buildChase(free); let tried = 0, ok = 0, worst = 0;
  for (const c of [...WORLD.townColliders().filter((q) => q.r > 3 && q.h > 3).slice(0, 60), ...WORLD.RESOURCE_NODES.filter((n) => n.type === 'rock').slice(0, 60)]) {
    const D = (c.r || 2) + 5; if (!free(c.x - D, c.z) || !free(c.x + D, c.z) || C.clear(c.x - D, c.z, c.x + D, c.z)) continue;
    tried++; const t = performance.now(), l = C.find(c.x - D, c.z, c.x + D, c.z); worst = Math.max(worst, performance.now() - t); if (!l) continue; ok++;
    let a = { x: c.x - D, z: c.z }; for (const b of l) { assert.ok(C.clear(a.x, a.z, b.x, b.z)); a = b; }
  }
  if (process.env.SHOW) console.log({ tried, ok, worst }); assert.ok(tried > 30 && ok >= tried * 0.85, `${ok} от ${tried}`);
});
