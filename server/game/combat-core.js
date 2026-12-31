// Боен двигател: умения, аури, автоатака, ресурси, стамина, претъркулване, блок, смърт. Без node/DOM зависимости.
import { r2 } from './util.js';
import { GCD_MS, STAMINA, DODGE, MELEE_RANGE } from '../../shared/constants.js';
import { dist2d, clamp, angDiff, yawTo, bodyRadius, structureAt } from './combat-util.js';
import { perk } from '../../shared/data/races.js';
import { capDefense, isRangedWeapon, isShield, HORO_BLESSING, RANGED_MIN, talentMods, abilityFor } from '../../shared/formulas.js';
import { walled } from './dungeon-nav.js';
import { clearLine } from '../../shared/los.js';
import { DUNGEON_X } from '../../shared/dungeons.js';
import { tx } from './text.js';

export const COMBAT_MS = 5000;        // толкова след последния удар героят е „в бой"
export const CRIT_MULT = 1.5;
export const PVP_DAMAGE = 0.7;        // играч срещу играч
export const AUTO_POWER = 0.16;       // power → щети от автоатака за секунда скорост на оръжието
export const STAFF_SPARK = 0.25;      // жезълът отдалеч мята искра с тази част от удара си; отблизо удря с пълна сила
const PROJECTILE_SPEED = 28;          // м/с
const DASH_SPEED = 24;                // м/с, набег
const QUEUE_MS = 400;                 // умение, натиснато малко по-рано, се изпълнява щом може
const LOCK_MS = 3000;                 // след прекъсване: мобът не прави умения, героят не повтаря същото
const ERR_MS = 700;                   // същата грешка не се повтаря по-често
const PARRY_MS = 250;                 // току-що вдигнат блок = пълно отбиване
const AREA_CAP = 12;                  // най-много цели на едно площно умение
const NO_MODS = Object.freeze({ damageDealt: 1, damageTaken: 1, speed: 1, attackSpeed: 1, healingDone: 1, armor: 0, crit: 0, power: 0, block: 0, parry: 0, stunned: false, rooted: false, stealth: false });
const NO_TALENTS = Object.freeze({});
const FRONT = 1.25;                   // рад от посоката на погледа: само отпред се блокира и отбива
export const PASSIVE_BLOCK = 0.5, SHIELD_BLOCK = 0.7;   // част от удара, която пасивният блок спира

export function buildCombat(world, deps) {
  const { ABILITIES, AURAS, CLASSES, ITEMS, MOBS, PIECES, TALENTS = NO_TALENTS, heightAt, isWalkable, inSafeZone, colliderAt, boulderAt, armorReduction, mobDamageAt } = deps;
  const rnd = () => (world.rng ? world.rng() : Math.random());
  const between = (a, b) => a + rnd() * (b - a);
  const pending = [];                 // {at, fn}: снаряди, телеграфи, замахвания
  const active = new Set();           // мобове с аури или започнато умение; останалите не струват нищо
  let last = null;

  const later = (ms, fn) => pending.push({ at: world.now + ms, fn });
  const dirty = (e, ...keys) => { if (e.kind === 'player') world.dirty(e, ...keys); };
  const emit = (ev, e) => world.emit(ev, e.x, e.z);
  const ownerOf = (e) => (e.owner != null ? world.entities.get(e.owner) : null) || null;
  const inWorld = (e) => e && world.entities.get(e.id) === e;

  /** Отказ към героя. Еднаквите се пестят, различната причина минава веднага. gap: колко рядко да се повтаря (мс). */
  function fail(p, { text: msg, k, v }, code, ability, gap = ERR_MS) {
    if (p.kind !== 'player' || p._errKey === msg && world.now - p._errAt <= gap) return false;
    p._errKey = msg; p._errAt = world.now;
    world.send(p, { t: 'error', msg, k, v, code, ...(ability ? { ability } : {}) });
    return false;
  }

  // ---------- таланти ----------
  /** Сметнатото от талантите на героя. Важи, докато p.talents е същият обект; world.recalc също го нулира (p._tal = null). */
  function talOf(p) {
    const from = p.talents || NO_TALENTS;
    if (p._tal?.from === from) return p._tal;
    const c = { from, any: false, mods: new Map(), abs: new Map(), procs: null, grants: new Set() };
    for (const id in from) {
      const t = TALENTS[id], rank = from[id]; if (!t || !(rank > 0)) continue;
      if (t.mods) c.any = true;
      if (t.grants) c.grants.add(t.grants);
      if (t.proc) ((c.procs ||= {})[t.proc.on] ||= []).push({ id, q: t.proc, chance: t.proc.chance * rank });
    }
    return (p._tal = c);
  }
  /** Дяловете от таланти за умението, или null, ако няма. */
  function tmOf(e, id) {
    if (e.kind !== 'player') return null;
    const c = talOf(e); if (!c.any) return null;
    let m = c.mods.get(id); if (!m) c.mods.set(id, m = talentMods(c.from, id, TALENTS));
    return m;
  }
  /** Умението, каквото е за този герой: крайни цена, презареждане и време. */
  function abOf(e, id) {
    const ab = ABILITIES[id];
    if (!ab || e.kind !== 'player') return ab;
    const c = talOf(e); if (!c.any) return ab;
    let a = c.abs.get(id); if (!a) c.abs.set(id, a = abilityFor(ab, c.from, TALENTS));
    return a;
  }
  const threatOf = (src, k = 1) => (src.kind === 'player' ? (src.stats.threat ?? 1) * k : 1);

  let inProc = false;                 // ефектът на един талант не задейства друг
  /** Таланти, които се задействат от случка. other: другият участник; ability: с какво (null = удар с оръжие). */
  function proc(p, on, other, ability = null) {
    if (inProc || p.kind !== 'player' || p.dead) return;
    const list = talOf(p).procs?.[on]; if (!list) return;
    const at = p._procAt ||= {};
    for (const { id, q, chance } of list) {
      if (at[id] > world.now) continue;
      if (q.abilities && on !== 'hurt' && on !== 'block' && on !== 'parry' && !q.abilities.includes(ability)) continue;
      const tgt = q.to === 'target' ? other : p, helps = tgt && !tgt.dead && canHelp(p, tgt);
      const lands = q.aura && AURAS[q.aura] && tgt && !tgt.dead && (tgt === p || (AURAS[q.aura].debuff ? canAttack(p, tgt) : helps));
      if (!lands && !q.res && !q.heal && !q.reset || !(rnd() < chance)) continue;
      at[id] = world.now + Math.max(1000, q.icd || 0);
      inProc = true;
      try {
        if (lands) addAura(p, tgt, q.aura);
        if (q.res) gainRes(p, q.res);
        if (q.heal) { const h = helps ? tgt : p; heal(p, h, h.maxHp * q.heal, null, { raw: true }); }
        if (q.reset && p.cooldowns[q.reset]) { delete p.cooldowns[q.reset]; dirty(p, 'cooldowns'); }
      } finally { inProc = false; }
    }
  }
  /** Живот от нанесените щети. Дробното се трупа, за да не се губи при малки удари. */
  function leech(p, dealt) {
    const k = p.stats.leech; if (!(k > 0) || !(dealt > 0) || p.dead) return;
    p._leech = Math.min(p.maxHp, (p._leech || 0) + dealt * k);
    const n = Math.floor(p._leech); if (n < 1) return;
    p._leech -= n; heal(p, p, n, null, { raw: true });
  }

  // ---------- характеристики и аури ----------
  /** Сметнатото се пази в e._mods, докато аурите не се променят. */
  function modsOf(e) {
    if (!e.auras?.length) return NO_MODS;
    const c = e._mods;
    if (c && c.auras === e.auras && c.n === e.auras.length) return c.m;
    const m = sumMods(e); e._mods = { auras: e.auras, n: e.auras.length, m };
    return m;
  }
  function sumMods(e) {
    const m = { ...NO_MODS };
    for (const a of e.auras) {
      const d = AURAS[a.aura]; if (!d) continue;
      const n = a.stacks || 1;
      if (d.mods) for (const k in d.mods) m[k] *= n === 1 ? d.mods[k] : Math.pow(d.mods[k], n);
      if (d.add && e.kind === 'mob') for (const k in d.add) if (k in m) m[k] += d.add[k] * n;   // при играча вече са в stats
      if (d.stun) m.stunned = true;
      if (d.root) m.rooted = true;
      if (d.stealth) m.stealth = true;
    }
    if (e.def?.boss) m.speed = Math.max(0.7, m.speed);
    return m;
  }

  function statsOf(e) {
    if (e.stats) return e.stats;
    const dmg = mobDamageAt(e.def, e.level);
    return (e.stats = { power: dmg, armor: e.def.armor || 0, crit: 0.05, weapon: { damage: [dmg * 0.85, dmg * 1.15], speed: e.def.attackSpeed || 2, range: e.def.range || MELEE_RANGE, kind: e.def.model?.weapon || 'unarmed' } });
  }
  const powerOf = (e, m = modsOf(e)) => statsOf(e).power + m.power;

  function auraEvent(tgt, a, on) { emit({ k: 'aura', tgt: tgt.id, aura: a.aura, on, until: a.until, stacks: a.stacks }, tgt); dirty(tgt, 'auras'); }

  const changesStats = (id) => !!AURAS[id]?.add || id === HORO_BLESSING;
  /** opts.duration = секунди, замества тази от данните */
  function addAura(src, tgt, auraId, opts) {   // opts.tm: дяловете от таланти за умението, което я слага; opts.threat: неговият множител
    const d = AURAS[auraId];
    if (!d || !tgt || tgt.dead || tgt.kind === 'npc' || tgt.state === 'return') return false;
    src = src || tgt;
    const tm = opts?.tm;
    let dur = (opts?.duration ?? d.duration) * 1000 * (1 + (tm?.duration || 0));
    if (d.debuff && (d.stun || d.root)) {
      if (tgt.def?.boss) return false;                       // босовете не се вцепеняват
      if (tgt.def?.elite) dur *= 0.6;
      if (tgt.kind === 'player') {                           // намаляваща сила на поредните вцепенявания
        const dr = tgt._dr && world.now < tgt._dr.until ? tgt._dr : (tgt._dr = { n: 0, until: 0 });
        const k = [1, 0.5, 0.25, 0][Math.min(3, dr.n)];
        dr.n++; dr.until = world.now + 15000;
        if (!k) return false;
        dur *= k * perk(tgt.race, 'stun');
      }
    }
    if (d.stealth) enterStealth(tgt);
    const until = world.now + dur;
    let a = tgt.auras.find((x) => x.aura === auraId && (!d.tick || x.src === src.id));
    const max = d.maxStacks || 1;
    if (a) { a.stacks = Math.min(max, a.stacks + 1); a.until = Math.max(a.until, until); a.src = src.id; }
    else {
      a = { aura: auraId, until, stacks: 1, src: src.id, nextTick: d.tick ? world.now + d.tick.every * 1000 : 0 };
      tgt.auras.push(a);
    }
    tgt._mods = null;
    const ms = modsOf(src), p = powerOf(src, ms);
    if (d.absorb) a.absorb = Math.round(((d.absorb.base || 0) + (d.absorb.power || 0) * p) * (1 + (tm?.absorb || 0)));
    if (d.tick) {                                            // силата се запомня при поставяне
      const st = statsOf(src);
      a.amount = d.tick.damage != null
        ? (d.tick.damage + (d.tick.power || 0) * p) * ms.damageDealt * (st.damageDealt || 1) * (1 + (tm?.damage || 0))
        : ((d.tick.heal || 0) + (d.tick.power || 0) * p) * ms.healingDone * (st.healingDone || 1) * (1 + (tm?.heal || 0));
      a.threat = opts?.threat;
    }
    if (tgt.kind === 'mob') active.add(tgt);
    if (changesStats(auraId) && tgt.kind === 'player') world.recalc(tgt);
    if (d.stun) { cancelCast(tgt, src !== tgt ? src : null); if (tgt.blocking) setBlock(tgt, false); }
    auraEvent(tgt, a, true);
    if (d.debuff && src !== tgt) { markCombat(src, tgt); if (tgt.kind === 'mob' && canAttack(src, tgt)) world.ai?.onDamaged(tgt, src, threatOf(src, opts?.threat)); }
    return true;
  }

  function dropAura(tgt, i) {
    const a = tgt.auras[i], d = AURAS[a.aura];
    tgt.auras.splice(i, 1); tgt._mods = null;
    if (!tgt.auras.some((x) => x.aura === a.aura)) auraEvent(tgt, a, false); else dirty(tgt, 'auras');
    if (changesStats(a.aura) && tgt.kind === 'player') world.recalc(tgt);
  }
  function removeAura(tgt, auraId) {
    let any = false;
    for (let i = tgt.auras.length - 1; i >= 0; i--) if (tgt.auras[i]?.aura === auraId) { dropAura(tgt, i); any = true; }
    return any;
  }
  /** keepLong: дълготрайните (руни, еликсири, дарове от босове) остават и след смърт */
  function clearAuras(e, keepLong) { for (let i = e.auras.length - 1; i >= 0; i--) if (e.auras[i] && !(keepLong && AURAS[e.auras[i].aura]?.duration >= 60 && !AURAS[e.auras[i].aura].debuff)) dropAura(e, i); }
  function breakStealth(e) {
    for (let i = e.auras.length - 1; i >= 0; i--) if (AURAS[e.auras[i]?.aura]?.stealth) dropAura(e, i);
  }
  function enterStealth(e) { if (e.kind === 'player') { setAttack(e, false); world.ai?.onStealth?.(e); e.combatUntil = 0; } }

  function tickAuras(e) {
    for (let i = e.auras.length - 1; i >= 0; i--) {
      const a = e.auras[i]; if (!a) continue;
      const d = AURAS[a.aura];
      if (!d) { e.auras.splice(i, 1); e._mods = null; continue; }
      if (d.tick && a.nextTick && world.now >= a.nextTick && a.nextTick <= a.until + 1) {
        a.nextTick += d.tick.every * 1000;
        const src = world.entities.get(a.src) || e, n = (a.amount || 0) * a.stacks;
        if (d.tick.damage != null) dealDamage(src, e, n, { school: d.tick.school, ability: null, aura: a.aura, dot: true, threat: a.threat });
        else heal(src, e, n, null, { raw: true, aura: a.aura, threat: a.threat });
        if (e.dead) return;
        if (e.auras[i] !== a) continue;
      }
      if (world.now >= a.until) dropAura(e, i);
    }
  }

  // ---------- кой кого може да удря ----------
  const reach = (a) => (a.kind === 'mob' ? Math.max(4, (a.def?.range || 0) + 2) : (statsOf(a).weapon?.range || 0) > 6 ? 26 : 5);
  function canAttack(a, b) {
    if (!a || !b || a === b || a.dead || b.dead || a.kind === 'npc') return false;
    if (b.kind !== 'player' && b.kind !== 'mob') return false;
    if (b.state === 'return' || a.ride || b.ride) return false; // конската поща никой не я спира
    if (a.yz === 2 || b.yz === 2 && b.y - a.y > reach(a)) return false; // от въздуха не се напада; летящият се улучва само от онова, което го достига
    if (b.escort) return a.kind === 'mob' && a.owner == null;   // пътникът: само враговете го нападат
    if (a.escort) return b.kind === 'mob' && b.owner == null;
    if (a.def?.behavior === 'escort' || b.def?.behavior === 'escort') return false; // домашно животно: не се бие и не го бият
    if (a.owner != null || b.owner != null) {                // призованите се броят като стопанина си
      const oa = a.owner != null ? ownerOf(a) : a, ob = b.owner != null ? ownerOf(b) : b;
      if (!oa || !ob || oa === ob) return false;
      if (oa.kind === 'mob' && ob.kind === 'mob') return false;
      if (oa.kind === 'player' && ob.kind === 'player') return pvpOk(oa, ob);
      return true;
    }
    if (a.kind === 'mob') return b.kind === 'player';
    if (b.kind === 'mob') return true;
    return pvpOk(a, b);
  }
  const pvpOk = (a, b) => !!world.dueling?.(a, b) || !!(a.pvp && b.pvp) && !world.sameParty(a, b) && !inSafeZone(a.x, a.z) && !inSafeZone(b.x, b.z);
  function canHelp(a, b) {
    if (!b || b.dead || b.kind === 'npc') return false;
    if (a === b) return true;
    const oa = a.owner != null ? ownerOf(a) : a, ob = b.owner != null ? ownerOf(b) : b;
    if (!oa || !ob || oa.kind !== ob.kind) return false;
    if (oa.kind === 'mob') return true;
    // в сражение между играчи помагат само участници
    return !canAttack(a, b) && (!ob.pvp || oa.pvp || world.sameParty(oa, ob) || !(ob._pvpUntil > world.now));
  }

  function markCombat(a, b) {
    for (const e of [a, b, ownerOf(a), ownerOf(b)]) {
      if (!e) continue;
      const was = e.combatUntil > world.now;
      e.combatUntil = world.now + COMBAT_MS;
      if (!was) { e._wasCombat = true; dirty(e, 'combat'); }
    }
    const oa = ownerOf(a) || a, ob = ownerOf(b) || b;
    if (oa.kind === 'player' && ob.kind === 'player' && oa !== ob) oa._pvpUntil = ob._pvpUntil = world.now + 15000;
  }
  function dismount(p) { if (p.mounted) { p.mounted = false; dirty(p, 'mounted'); } }

  // ---------- щети и лечение ----------
  /** Който лекува биещ се, също е в бой. Не удължава боя на излекувания. */
  function joinCombat(src, tgt) {
    const h = ownerOf(src) || src;
    if (h === tgt || h.kind !== 'player' || !(tgt.combatUntil > world.now) || h.combatUntil >= tgt.combatUntil) return;
    const was = h.combatUntil > world.now;
    h.combatUntil = tgt.combatUntil;
    if (!was) { h._wasCombat = true; dirty(h, 'combat'); }
  }
  /** → {result, amount}. opts: school, ability, crit (true/false; иначе се хвърля), critAdd (добавка към шанса), threat (множител на умението), dot, noMods */
  function dealDamage(src, tgt, amount, opts = {}) {
    const none = { result: 'none', amount: 0 };
    if (!tgt || tgt.dead || tgt.god || tgt.fly || !(amount > 0) || tgt.state === 'return') return none;
    const { school = 'physical', ability = null, dot = false } = opts;
    src = src || tgt;
    const owner = ownerOf(src) || src; if (owner.mir && owner !== tgt) owner.mir = 0; // нападнал е пръв: спокойствието след кацане свършва
    const ev = { k: 'dmg', src: src.id, tgt: tgt.id, amount: 0, school, ability, result: 'hit' };
    if (opts.aura) ev.aura = opts.aura;
    if (!dot && tgt.kind === 'player' && tgt.dodgeUntil > world.now) { ev.result = 'dodge'; emit(ev, tgt); markCombat(src, tgt); return { result: 'dodge', amount: 0 }; }

    const mt = modsOf(tgt), st = statsOf(src), tt = statsOf(tgt);
    let n = amount, crit = false;
    if (!dot && !opts.noMods) {
      const ms = modsOf(src);
      n *= ms.damageDealt * (st.damageDealt || 1);
      crit = opts.crit ?? rnd() < (st.crit || 0) + ms.crit + (opts.critAdd || 0);
      if (crit) n *= CRIT_MULT + (st.critDamage || 0);
    }
    n *= mt.damageTaken * (tt.damageTaken || 1);
    if (school === 'fire' && tgt.race) n *= perk(tgt.race, 'fire');
    if (school === 'physical' && !opts.noMods && !dot) n *= 1 - armorReduction(Math.max(0, (tt.armor || 0) + mt.armor), src.level || 1);
    if (owner.kind === 'player' && tgt.kind === 'player' && owner !== tgt) n *= PVP_DAMAGE;

    const front = !dot && src !== tgt && angDiff(tgt.yaw, yawTo(tgt, src)) < FRONT, shield = isShield(ITEMS[tgt.equipment?.offhand?.item]);
    if (tgt.blocking && front) {
      const parry = world.now - tgt._blockAt < PARRY_MS;
      const part = parry ? 1 : school === 'physical' ? (shield ? 0.75 : 0.5) : (shield ? 0.4 : 0.25);
      const cost = STAMINA.block * (parry ? 0.5 : 1);
      if (tgt.stamina >= cost) {
        tgt.stamina -= cost; dirty(tgt, 'stamina');
        n *= 1 - part; ev.result = parry ? 'parry' : 'block'; crit = false;
        if (parry && src.kind === 'mob' && dist2d(src, tgt) < 5) src.nextSwing = Math.max(src.nextSwing || 0, world.now + 1200);   // отбитият нападател залита
        if (CLASSES[tgt.classId]?.resource === 'rage') gainRes(tgt, 5);
      } else setBlock(tgt, false);                           // пробит блок
    }
    // пасивна защита: шанс от класа, щита, предметите, талантите и аурите
    if (ev.result === 'hit' && front && school === 'physical' && !opts.noMods && !mt.stunned) {
      const parry = capDefense((tt.parry || 0) + mt.parry), block = capDefense((tt.block || 0) + mt.block);
      const roll = parry + block > 0 ? rnd() : 1;
      if (roll < parry) { n = 0; crit = false; ev.result = 'parry'; }
      else if (roll < parry + block) { n *= 1 - (shield ? SHIELD_BLOCK : PASSIVE_BLOCK); crit = false; ev.result = 'block'; }
      if (ev.result !== 'hit' && CLASSES[tgt.classId]?.resource === 'rage') gainRes(tgt, 5);
    }
    n = Math.round(n);
    if (n > 0) for (let i = tgt.auras.length - 1; i >= 0 && n > 0; i--) {
      const a = tgt.auras[i]; if (!(a.absorb > 0)) continue;
      const eat = Math.min(a.absorb, n);
      a.absorb -= eat; n -= eat; ev.absorbed = (ev.absorbed || 0) + eat;
      if (a.absorb <= 0) dropAura(tgt, i);
    }
    if (n <= 0 && ev.absorbed) { ev.result = 'absorb'; ev.amount = ev.absorbed; } else ev.amount = Math.max(0, n);
    if (crit) ev.crit = true;
    emit(ev, tgt);
    if (src !== tgt) markCombat(src, tgt);
    if (!dot && src !== tgt && !(owner.kind === 'player' && tgt.kind === 'player')) { if (tgt.kind === 'player') world.wear?.(tgt, 0.04); else if (src.kind === 'player') world.wear?.(src, 0.02); }
    if (tgt.escort) tgt._hurtAt = world.now;
    if (tgt.kind === 'player') { dismount(tgt); if (tgt.anim === 'sit') tgt.anim = 'idle'; }
    if (n > 0) breakStealth(tgt);
    const lost = Math.min(tgt.hp, Math.max(0, n));
    tgt.hp = Math.max(0, tgt.hp - Math.max(0, n)); dirty(tgt, 'hp');
    if (tgt.kind === 'mob') {
      if (owner.kind === 'player') { const by = tgt.damagedBy || (tgt.damagedBy = new Map()); by.set(owner.id, (by.get(owner.id) || 0) + n); }
      if (src !== tgt) world.ai?.onDamaged(tgt, src, n * threatOf(src, opts.threat));
    } else {
      if (n > 0 && CLASSES[tgt.classId]?.resource === 'rage' && src !== tgt) gainRes(tgt, clamp((n / tgt.maxHp) * 70, 1, 12));
      if (src !== tgt) world.ai?.onOwnerHurt?.(tgt, src);
    }
    if (tgt.hp <= 0 && tgt.kind === 'player' && world.duelSave?.(tgt, owner)) tgt.hp = 1;
    if (tgt.hp <= 0) kill(tgt, src);
    if (src !== tgt) {
      if (src.kind === 'player') leech(src, lost);
      if (!dot) {
        if (src.kind === 'player' && ev.result !== 'parry') { proc(src, 'hit', tgt, ability); if (crit) proc(src, 'crit', tgt, ability); if (tgt.dead) proc(src, 'kill', tgt, ability); }
        if (tgt.kind === 'player') { if (ev.result === 'block' || ev.result === 'parry') proc(tgt, ev.result, src); if (lost > 0) proc(tgt, 'hurt', src); }
      }
    }
    return { result: ev.result, amount: Math.max(0, n) };
  }

  function heal(src, tgt, amount, ability = null, opts = {}) {
    if (!tgt || tgt.dead || !(amount > 0)) return 0;
    src = src || tgt;
    let n = amount, crit = false;
    if (!opts.raw) {
      const ms = modsOf(src), st = statsOf(src);
      n *= ms.healingDone * (st.healingDone || 1);
      crit = opts.crit ?? rnd() < (st.crit || 0) + ms.crit + (opts.critAdd || 0);
      if (crit) n *= CRIT_MULT + (st.critDamage || 0);
    }
    const eff = Math.min(Math.round(n), tgt.maxHp - tgt.hp);
    if (eff > 0) { tgt.hp += eff; dirty(tgt, 'hp'); }
    if (eff > 0 || !opts.raw) emit({ k: 'heal', src: src.id, tgt: tgt.id, amount: Math.round(n), crit: crit || undefined, ability, ...(opts.aura ? { aura: opts.aura } : {}) }, tgt);
    if (eff > 0 && tgt.combatUntil > world.now) { joinCombat(src, tgt); world.ai?.onHeal?.(src, tgt, eff * threatOf(src, opts.threat)); }
    if (eff > 0 && ability && !opts.raw) proc(src, 'heal', tgt, ability);
    return eff;
  }

  /** Край на двубой: ударите спират, раните от противника се махат. */
  function duelOver(p, foe) {
    if (!p.dead) { setAttack(p, false); if (p.cast) cancelCast(p); for (let i = p.auras.length - 1; i >= 0; i--) { const a = p.auras[i]; if (a && (a.src === foe.id || world.entities.get(a.src)?.owner === foe.id) && AURAS[a.aura]?.debuff) dropAura(p, i); } }
    p._pvpUntil = 0; p.combatUntil = 0; dirty(p, 'combat');
  }
  function kill(e, by) {
    if (e.dead) return;
    e.dead = true; e.hp = 0; e.anim = 'dead';
    if (e.cast) cancelCast(e);
    clearAuras(e, e.kind === 'player');
    active.delete(e);
    const killer = ownerOf(by) || by;
    emit({ k: 'death', id: e.id, by: by?.id ?? null }, e);
    if (e.kind === 'player') {
      e.attacking = false; e.blocking = false; e._queued = null; e.combatUntil = 0;
      dirty(e, 'hp', 'dead', 'auras', 'combat', 'target');
      world.ai?.onDeath?.(e, by);
      world.onPlayerDied(e, killer);
    } else {
      const credited = creditFor(e, killer);
      world.ai?.onDeath?.(e, by);
      if (e.owner == null && !e.noReward) world.onMobKilled(e, credited);
    }
  }
  /** Заслуга: всеки, нанесъл поне 5% от щетите, лечителите от списъка със заплаха при бос, и групите им наблизо. */
  function creditFor(mob, killer) {
    const set = new Set(), near = (p) => p && inWorld(p) && p.kind === 'player' && dist2d(p, mob) < 100;
    let sum = 0;
    for (const n of (mob.damagedBy || new Map()).values()) sum += n;
    for (const [id, n] of mob.damagedBy || []) { const p = world.entities.get(id); if (near(p) && (n >= sum * 0.05 || mob.def?.boss)) set.add(p); }
    if (near(killer)) set.add(killer);
    if (mob.def?.boss) for (const id of mob.threat?.keys() || []) { const p = world.entities.get(id); if (near(p)) set.add(p); }
    if (set.size) for (const p of world.players.values()) if (!set.has(p) && near(p)) for (const q of [...set]) if (world.sameParty(p, q)) { set.add(p); break; }
    return [...set];
  }

  function gainRes(p, n) {
    if (p.res == null) return;
    const v = clamp(p.res + n, 0, p.maxRes);
    if (v !== p.res) { p.res = v; dirty(p, 'res'); }
  }

  // ---------- движение от умения ----------
  /** Най-далечната проходима точка по права линия. */
  function slide(e, dirX, dirZ, len, stop = 0.4) {
    let x = e.x, z = e.z;
    for (let d = stop; ; d += stop) {
      const k = Math.min(d, len), nx = e.x + dirX * k, nz = e.z + dirZ * k;
      if (!isWalkable(nx, nz) || structureAt(world, PIECES, nx, e.y, nz)) break;
      x = nx; z = nz;
      if (k >= len) break;
    }
    return { x, z };
  }
  function moveTo(e, x, z, yaw, dash) {
    const y = heightAt(x, z);
    if (yaw != null) e.yaw = yaw;
    if (e.kind === 'player') world.place(e, x, y, z, dash); else { e.x = x; e.y = y; e.z = z; world.moved?.(e); }
  }
  /**
   * Набег: мястото се сменя веднага, за да няма как да се измами пътят, но играчите виждат тичането (или скока) от старото място за ms,
   * а ударът чака пристигането. → {x,y,z,tx,tz,ms,leap} или null, ако целта е до него.
   */
  function dashFor(src, ab, tgt, point) {
    const f = ab.effects.find((q) => q.kind === 'charge'); if (!f) return null;
    const foe = tgt && tgt !== src, tele = ab.telegraph > 0;
    const to = tele ? point : foe ? tgt : { x: src.x + Math.sin(src.yaw) * 8, z: src.z + Math.cos(src.yaw) * 8 }, gap = tele ? 0.5 : 1.6 + (foe ? bodyRadius(tgt) : 0);
    const d = dist2d(src, to); if (d <= gap + 0.1) return null;
    const p = slide(src, (to.x - src.x) / d, (to.z - src.z) / d, d - gap), len = dist2d(src, p); if (len < 0.3) return null;
    return { x: src.x, y: src.y, z: src.z, tx: p.x, tz: p.z, ms: Math.round(Math.max(f.leap ? 420 : 240, len / (f.leap ? DASH_SPEED * 0.8 : tele ? DASH_SPEED * 1.4 : DASH_SPEED) * 1000)), ...(f.leap ? { leap: 1 } : {}) };
  }
  function runDash(src, dash) { src.dashUntil = world.now + dash.ms; moveTo(src, dash.tx, dash.tz, Math.atan2(dash.tx - dash.x, dash.tz - dash.z), dash); }
  function knockback(from, tgt, len, by) {
    if (tgt.def?.boss) return;
    if (tgt.def?.elite) len *= 0.5;
    let dx = tgt.x - from.x, dz = tgt.z - from.z; const d = Math.hypot(dx, dz);
    if (d < 0.05) { dx = Math.sin(from.yaw || 0); dz = Math.cos(from.yaw || 0); } else { dx /= d; dz /= d; }
    const p = slide(tgt, dx, dz, len);
    moveTo(tgt, p.x, p.z);
    if (tgt.cast) cancelCast(tgt, by);
  }

  // ---------- умения ----------
  const isHostile = (ab) => ab.target === 'enemy' || ab.effects.some((f) => f.kind === 'damage' || f.kind === 'taunt' || f.kind === 'knockback' || (f.kind === 'aura' && f.to !== 'self' && AURAS[f.aura]?.debuff));
  const needsTarget = (ab) => ab.target === 'enemy' && !(ab.area && ab.area.center === 'caster');
  const inRange = (src, tgt, range) => dist2d(src, tgt) <= Math.max(range || MELEE_RANGE, 1) + bodyRadius(tgt) + (src.kind === 'mob' ? bodyRadius(src) : 0) && Math.abs(src.y - tgt.y) < Math.max(9, range || 0);

  /** Вижда ли a целта b: хълм, стена или сграда между тях спират и удара, и стрелата, и магията. */
  function canSee(a, b) { return !walled(a, b) && clearLine({ heightAt, colliderAt, boulderAt, down: world.nodesDown }, a.x, a.y + 1.7, a.z, b.x, b.y + Math.max(1.3, bodyRadius(b) * 2), b.z); }
  const isRanged = (w) => isRangedWeapon(w) || (w.range || 0) > 6;
  const reachOf = (w) => (isRangedWeapon(w) ? Math.max(RANGED_MIN, w.range || 0) : w.range || MELEE_RANGE);

  function pickTarget(src, ab, tgtId) {
    if (ab.target === 'self') return src;
    const t = tgtId != null ? world.entities.get(tgtId) : null;
    if (ab.target === 'ally') return t && canHelp(src, t) ? t : src;
    return t && canAttack(src, t) ? t : null;
  }

  function knows(p, ab) {
    if (!ab || (p.level || 1) < (ab.level || 1)) return false;
    if (ab.common) return true;
    if (ab.talent && !talOf(p).grants.has(ab.id)) return false;   // идва само с таланта си
    if (ab.classId) return ab.classId === p.classId;
    return ab.race != null && ab.race === p.race;
  }

  /** Може ли кастът да се прекъсне. Телеграф не може: от него се бяга. */
  const canKick = (e, ab) => ab.castTime > 0 && !(ab.telegraph > 0) && !ab.noKick && !e.def?.noKick;

  const noRes = (p) => ({ rage: tx('Нямаш достатъчно гняв.'), mana: tx('Нямаш достатъчно мана.'), energy: tx('Нямаш достатъчно енергия.'), focus: tx('Нямаш достатъчно съсредоточие.') }[CLASSES[p.classId]?.resource] || tx('Нямаш достатъчно сили.'));
  function cast(p, abilityId, tgtId) {
    const raw = ABILITIES[abilityId], ab = raw && abOf(p, abilityId);
    if (!ab || p.dead || !knows(p, ab)) return false;
    const m = modsOf(p), no = (text, code) => fail(p, text, code, abilityId);
    if (m.stunned) return no(tx('Вцепенен си!'), 'stunned');
    const now = world.now, wait = Math.max(ab.gcd === false ? 0 : (p.gcdUntil || 0) - now, (p.cooldowns[abilityId] || 0) - now, p.cast ? p.cast.end - now : 0);
    if (wait > 0) {
      if (wait <= QUEUE_MS) { p._queued = { ability: abilityId, tgt: tgtId, until: now + wait + 150 }; return true; }
      return no(p.cast ? tx('Вече правиш заклинание.') : tx('Умението още не е готово.'), 'cooldown');
    }
    if ((ab.cost || 0) > p.res) return no(noRes(p), 'no_mana');
    const tgt = pickTarget(p, ab, tgtId ?? p.target);
    if (needsTarget(ab) && !tgt) return no(tx('Нямаш подходяща цел.'), 'no_target');
    if (tgt && tgt !== p && (needsTarget(ab) || ab.target === 'ally') && !inRange(p, tgt, ab.range)) return no(tx('Целта е твърде далеч.'), 'range');
    if (ab.minRange && tgt && tgt !== p && dist2d(p, tgt) < ab.minRange) return no(tx('Твърде близо си. Трябва ти засилка.'), 'cant');
    if (tgt && tgt !== p && modsOf(tgt).stealth && canAttack(p, tgt) && dist2d(p, tgt) > 5) return no(tx('Не виждаш целта.'), 'no_target');
    if (tgt && tgt !== p && (needsTarget(ab) || ab.target === 'ally') && !canSee(p, tgt)) return no(tx('Не виждаш целта.'), 'no_target');
    if (m.rooted && ab.effects.some((f) => f.kind === 'charge' || f.kind === 'blink')) return no(tx('Прикован си към земята.'), 'rooted');
    if (p.combatUntil > now && (raw.cooldown || 0) < 30 && ab.effects.some((f) => f.kind === 'aura' && f.to === 'self' && AURAS[f.aura]?.stealth)) return no(tx('Не можеш да се скриеш по време на бой.'), 'cant');
    if (p.combatUntil > now && ab.effects.some((f) => f.kind === 'home')) return no(tx('Не може по време на бой.'), 'cant');
    dismount(p);
    if (p.blocking) setBlock(p, false);
    p._queued = null;
    if (tgt && ab.target === 'enemy' && p.target == null) { p.target = tgt.id; dirty(p, 'target'); }
    if (tgt && tgt !== p) p.yaw = yawTo(p, tgt);
    if (ab.gcd !== false) { p.gcdUntil = now + GCD_MS; dirty(p, 'gcdUntil'); }
    if (ab.castTime > 0) {
      const dur = ab.castTime * 1000;
      p.cast = { ability: abilityId, start: now, end: now + dur, tgt: tgt ? tgt.id : null, kick: canKick(p, ab) };
      p._castAt = { x: p.x, z: p.z };
      dirty(p, 'cast');
      emit({ k: 'castStart', src: p.id, ability: abilityId, dur, tgt: p.cast.tgt, kick: p.cast.kick }, p);
      return true;
    }
    pay(p, ab);
    execute(p, ab, tgt);
    if (!ab.common) proc(p, 'cast', tgt, ab.id);
    return true;
  }
  function pay(p, ab) {
    if (ab.cost) gainRes(p, -ab.cost);
    if (ab.cooldown) { p.cooldowns[ab.id] = world.now + ab.cooldown * 1000 * (ab.common ? 1 : p.stats.cooldown ?? 1); dirty(p, 'cooldowns'); }
  }
  /** by: кой го е прекъснал (умение, зашеметяване, тласък); без него кастът е спрян от самия него. */
  function cancelCast(e, by) {
    if (e._queued) e._queued = null;
    if (!e.cast) return false;
    e.cast = null; e._castToken = null;
    if (e.kind === 'player') { e.gcdUntil = Math.min(e.gcdUntil || 0, world.now + 200); dirty(e, 'cast', 'gcdUntil'); }
    emit(by ? { k: 'castStop', src: e.id, kicked: true, by: by.id } : { k: 'castStop', src: e.id }, e);
    return true;
  }
  function finishCast(e) {
    const c = e.cast, ab = abOf(e, c.ability);
    e.cast = null; dirty(e, 'cast');
    if (c.tele) return;                                      // телеграфът се изпълнява от опашката
    const tgt = ab.target === 'self' ? e : c.tgt != null ? world.entities.get(c.tgt) : null;
    const lost = needsTarget(ab) && (!tgt || !canAttack(e, tgt));
    if (!lost && tgt && tgt !== e && !tgt.dead && (needsTarget(ab) || ab.target === 'ally') && !canSee(e, tgt)) { // скрил се е зад стена, докато трае заклинанието
      emit({ k: 'castStop', src: e.id }, e); if (e.kind === 'player') fail(e, tx('Не виждаш целта.'), 'no_target', ab.id); return;
    }
    if (lost || (tgt && tgt !== e && needsTarget(ab) && !inRange(e, tgt, (ab.range || 0) * 1.25 + 2))) {
      emit({ k: 'castStop', src: e.id }, e);
      if (e.kind === 'player') fail(e, lost ? tx('Целта вече я няма.') : tx('Целта е твърде далеч.'), lost ? 'no_target' : 'range', ab.id);
      return;
    }
    if (e.kind === 'player') { if ((ab.cost || 0) > e.res) { emit({ k: 'castStop', src: e.id }, e); return void fail(e, noRes(e), 'no_mana', ab.id); } pay(e, ab); }
    const on = ab.target === 'ally' && (!tgt || !canHelp(e, tgt)) ? e : tgt;
    execute(e, ab, on);
    if (!ab.common) proc(e, 'cast', on, ab.id);
  }

  function execute(src, ab, tgt) {
    if (ab.effects.some((f) => f.kind === 'home')) { world.goHome?.(src); emit({ k: 'cast', src: src.id, ability: ab.id, tgt: null, x: src.x, y: src.y, z: src.z, travel: 0 }, src); return; } // светлината е там, където се появи
    if (tgt && tgt !== src) src.yaw = yawTo(src, tgt);
    const at = ab.area?.center === 'caster' || !tgt ? src : tgt;
    const point = { x: at.x, y: at.y, z: at.z, yaw: src.yaw, ox: src.x, oz: src.z };
    const ev = { k: 'cast', src: src.id, ability: ab.id, tgt: tgt ? tgt.id : null, x: r2(point.x), y: r2(point.y), z: r2(point.z), travel: 0 };
    if (ab.telegraph > 0) {
      const dur = Math.max(ab.telegraph, src.kind === 'mob' ? ab.castTime || 0 : 0) * 1000, r = ab.area?.radius ?? 3;
      const te = { k: 'telegraph', src: src.id, ability: ab.id, x: point.x, y: point.y, z: point.z, radius: r, dur, color: ab.color };
      if (ab.area?.cone) { te.cone = ab.area.cone; te.yaw = src.yaw; }
      emit(te, point);
      if (src.kind === 'mob') {
        const token = (src._castToken = {});
        src.cast = { ability: ab.id, start: world.now, end: world.now + dur, tgt: ev.tgt, tele: true, kick: false };
        active.add(src);
        emit({ k: 'castStart', src: src.id, ability: ab.id, dur, tgt: ev.tgt, kick: false }, src);
        later(dur, () => {
          if (src.dead || !inWorld(src) || src._castToken !== token || src.state === 'return') return;
          src._castToken = null; src.cast = null;
          strike(src, ab, tgt, point, ev);
        });
      } else { ev.travel = dur; emit(ev, src); later(dur, () => { if (inWorld(src)) resolve(src, ab, tgt, point); }); }
      return;
    }
    if (ab.vfx === 'projectile' && at !== src) ev.travel = Math.round((dist2d(src, at) / PROJECTILE_SPEED) * 1000);
    if (ev.travel > 40) {
      emit(ev, src);
      selfEffects(src, ab, tgt, point);
      later(ev.travel, () => { if (inWorld(src)) targetEffects(src, ab, tgt, ab.area && tgt ? { ...point, x: tgt.x, y: tgt.y, z: tgt.z } : point); });
    } else strike(src, ab, tgt, point, ev);
  }
  /** Събитието и действието заедно; при набег ударът пада, когато стигне. */
  function strike(src, ab, tgt, point, ev) {
    const dash = dashFor(src, ab, tgt, point); if (dash) ev.dash = dash;
    emit(ev, src); selfEffects(src, ab, tgt, point);
    if (!dash) return targetEffects(src, ab, tgt, point);
    runDash(src, dash); later(dash.ms, () => { if (inWorld(src) && !src.dead) targetEffects(src, ab, tgt, point); });
  }
  function resolve(src, ab, tgt, point) { selfEffects(src, ab, tgt, point); targetEffects(src, ab, tgt, point); }

  function selfEffects(src, ab, tgt) {
    const by = { tm: tmOf(src, ab.id), threat: ab.threat };
    for (const f of ab.effects) {
      if (f.kind === 'aura' && (f.to === 'self' || ab.target === 'self' && !ab.area && !AURAS[f.aura]?.debuff)) addAura(src, src, f.aura, by);
      else if (f.kind === 'resource') gainRes(src, f.amount);
      else if (f.kind === 'blink') { const p = slide(src, Math.sin(src.yaw), Math.cos(src.yaw), f.distance); moveTo(src, p.x, p.z); }
      else if (f.kind === 'summon') world.ai?.summonFor?.(src, f.mob, f.count || 1);
    }
  }

  function targetEffects(src, ab, tgt, point) {
    const hostile = isHostile(ab), kind = ab.effects;
    const foes = [], allies = [];
    if (ab.area) {
      const r = ab.area.radius, c = ab.area.center === 'caster' && kind.some((f) => f.kind === 'charge') && !(ab.telegraph > 0) ? src : point;
      const cone = ab.area.cone ? (ab.area.cone * Math.PI) / 360 : 0, yaw = ab.telegraph > 0 ? point.yaw : src.yaw;
      for (const e of world.nearby(c.x, c.z, r + 2.6)) {
        if (e.dead || (e.kind !== 'player' && e.kind !== 'mob') || Math.abs(e.y - c.y) > 10) continue;
        const d = Math.hypot(e.x - c.x, e.z - c.z);
        // от телеграф се бяга: брои се центърът на тялото; иначе и радиусът му
        if (d > r + (ab.telegraph > 0 && e.kind === 'player' ? 0 : bodyRadius(e))) continue;
        if (d > 0.5 && walled(c, e)) continue;                 // под земята стената спира и взрива
        if (cone && d > 0.8 && e !== src && angDiff(yaw, Math.atan2(e.x - c.x, e.z - c.z)) > cone) continue;
        if (canAttack(src, e)) foes.push(e);
        else if (e === src || e === tgt || (canHelp(src, e) && (src.kind === 'mob' || e.kind === 'player' && world.sameParty(src, e) || e.owner === src.id || e.escort && world.sameParty(src, ownerOf(e))))) allies.push(e);
      }
      if (foes.length > AREA_CAP) { foes.sort((a, b) => dist2d(a, c) - dist2d(b, c)); foes.length = AREA_CAP; }
    } else if (tgt) {
      if (tgt !== src && canAttack(src, tgt)) { if (!ab.telegraph || dist2d(tgt, point) <= 3) foes.push(tgt); }
      else if (canHelp(src, tgt)) allies.push(tgt);
    }
    const ms = modsOf(src), st = statsOf(src), pw = powerOf(src, ms), tm = tmOf(src, ab.id), by = { tm, threat: ab.threat };
    const hit = { school: ab.school, ability: ab.id, critAdd: tm?.crit, threat: ab.threat }, care = { critAdd: tm?.crit, threat: ab.threat }, healOf = (f) => ((f.base || 0) + (f.power || 0) * pw) * (1 + (tm?.heal || 0));
    if (hostile) for (const e of foes) {
      if (e.kind === 'player' && e.dodgeUntil > world.now) { dealDamage(src, e, 1, { school: ab.school, ability: ab.id }); continue; }   // само събитието „избегна"
      for (const f of kind) {
        if (e.dead) break;
        if (f.kind === 'damage') {
          let n = (f.base || 0) + (f.power || 0) * pw;
          if (f.weapon) n += f.weapon * between(...st.weapon.damage);
          if (f.below && e.hp < e.maxHp * f.below) n *= f.mult ?? 1;   // довършване
          if (tm) n *= 1 + tm.damage;
          if (dealDamage(src, e, n, hit).result === 'parry') break;   // отбит удар не носи и отрова, и тласък
        } else if (f.kind === 'aura' && f.to !== 'self' && AURAS[f.aura]?.debuff !== false) addAura(src, e, f.aura, by);
        else if (f.kind === 'knockback') knockback(ab.area?.center === 'target' ? point : src, e, f.distance, src);
        else if (f.kind === 'taunt') { markCombat(src, e); if (e.kind === 'mob') world.ai?.onTaunt?.(e, src); }
        else if (f.kind === 'interrupt') interrupt(src, e);
      }
    }
    for (const e of allies) for (const f of kind) {
      if (e.dead) break;
      if (f.kind === 'heal') heal(src, e, healOf(f), ab.id, care);
      else if (f.kind === 'aura' && f.to !== 'self' && !AURAS[f.aura]?.debuff && !(ab.target === 'self' && !ab.area)) addAura(src, e, f.aura, by);
    }
    // удар с лечение за нападателя
    if (ab.target === 'enemy' && !allies.length) for (const f of kind) if (f.kind === 'heal') heal(src, src, healOf(f), ab.id, care);
    if (hostile && foes.length) {
      if (!kind.some((f) => f.kind === 'aura' && f.to === 'self' && AURAS[f.aura]?.stealth)) breakStealth(src);
      if (src.kind === 'player' && !src.dead && ab.target === 'enemy' && tgt && canAttack(src, tgt) && !src.attacking && src.target === tgt.id) setAttack(src, true);   // избере ли друга цел, докато стрелата лети, тя си остава негова
    }
  }

  function interrupt(src, e) {
    if (!e.cast?.kick) return;                               // телеграфираните удари не се прекъсват
    const id = e.cast.ability;
    cancelCast(e, src);
    if (e.kind === 'player') { e.cooldowns[id] = Math.max(e.cooldowns[id] || 0, world.now + LOCK_MS); dirty(e, 'cooldowns'); }
    else e._silencedUntil = world.now + LOCK_MS;
  }

  function useMobAbility(mob, abilityId, tgt) {
    const ab = ABILITIES[abilityId];
    if (!ab || mob.dead || mob.cast || mob._silencedUntil > world.now || modsOf(mob).stunned) return false;
    if (tgt == null || typeof tgt !== 'object') tgt = pickTarget(mob, ab, tgt);
    if (ab.target === 'self') tgt = mob;
    else if (ab.target === 'ally') tgt = tgt && canHelp(mob, tgt) ? tgt : mob;
    else if (!tgt || !canAttack(mob, tgt)) return false;
    if (needsTarget(ab) && !inRange(mob, tgt, ab.range) || tgt !== mob && !canSee(mob, tgt)) return false;
    if (tgt !== mob) mob.yaw = yawTo(mob, tgt);
    if (ab.castTime > 0 && !(ab.telegraph > 0)) {              // телеграфът тече едновременно с вдигането на удара
      const dur = ab.castTime * 1000;
      mob.cast = { ability: abilityId, start: world.now, end: world.now + dur, tgt: tgt.id, kick: canKick(mob, ab) };
      active.add(mob);
      emit({ k: 'castStart', src: mob.id, ability: abilityId, dur, tgt: tgt.id, kick: mob.cast.kick }, mob);
    } else execute(mob, ab, tgt);
    return true;
  }

  // ---------- автоатака ----------
  function setAttack(p, on, tgt) {
    if (tgt) { if (p.target !== tgt.id) { p.target = tgt.id; dirty(p, 'target'); } }
    p.attacking = !!on && !p.dead;
  }
  /** Клиентът следва истинската автоатака: тя тръгва и сама след удар с умение. */
  function tellAttack(p) { if (p._atk !== !!p.attacking) { p._atk = !!p.attacking; dirty(p, 'attacking'); } }
  function swingPlayer(p, m) {
    const t = world.entities.get(p.target);
    if (!t || !canAttack(p, t)) { if (!t || t.dead) p.attacking = false; return; }
    if (world.now < (p.nextSwing || 0) || p.cast || p.blocking || p.dashUntil > world.now || m.stunned || p.dodgeUntil > world.now || p.anim === 'swim' || p.anim === 'dive') return;
    const w = p.stats.weapon, range = reachOf(w), close = w.kind === 'staff' && inRange(p, t, MELEE_RANGE), ranged = isRanged(w) && !close;
    if (!inRange(p, t, range) || (m.stealth && dist2d(p, t) > range)) return;
    if (!canSee(p, t)) { p.nextSwing = world.now + 250; return void fail(p, tx('Не виждаш целта.'), 'no_target', null, 3000); }
    dismount(p);
    p.nextSwing = world.now + Math.max(400, (w.speed * 1000) / ((p.stats.attackSpeed || 1) * m.attackSpeed));
    const travel = ranged ? Math.round((dist2d(p, t) / PROJECTILE_SPEED) * 1000) : 0;
    const n = w.kind === 'staff' && ranged ? between(...w.damage) * STAFF_SPARK : between(...w.damage) + powerOf(p, m) * AUTO_POWER * w.speed;
    emit({ k: 'swing', src: p.id, tgt: t.id, weapon: w.kind, travel }, p);
    const hit = () => {
      if (!inWorld(p) || !canAttack(p, t)) return;
      const r = dealDamage(p, t, n, { school: w.kind === 'staff' && ranged ? 'arcane' : 'physical' });
      if (r.result !== 'dodge' && r.result !== 'parry' && CLASSES[p.classId]?.resource === 'rage') gainRes(p, 4 + w.speed * 2.5);
      breakStealth(p);
    };
    if (travel > 40) later(travel, hit); else hit();
  }
  /** Удар на моб; кръвта пада след кратък замах, за да може да се претъркулиш. */
  function mobSwing(mob, tgt) {
    const m = modsOf(mob), d = mob.def;
    mob.nextSwing = world.now + ((d.attackSpeed || 2) * 1000) / m.attackSpeed;
    mob.yaw = yawTo(mob, tgt);
    const ranged = (d.range || 0) > 6, delay = ranged ? 200 + (dist2d(mob, tgt) / PROJECTILE_SPEED) * 1000 : 300;
    emit({ k: 'swing', src: mob.id, tgt: tgt.id, weapon: d.model?.weapon || (ranged ? 'bow' : 'unarmed'), travel: ranged ? Math.round(delay) : 0 }, mob);
    const n = between(...statsOf(mob).weapon.damage) + m.power;
    later(delay, () => {
      if ((mob.dead && !ranged) || !inWorld(mob) || !canAttackLate(mob, tgt)) return;
      if (!ranged && !inRange(mob, tgt, (d.range || MELEE_RANGE) + 1.2)) return;
      dealDamage(mob, tgt, n, { school: 'physical' });
    });
  }
  const canAttackLate = (a, b) => inWorld(b) && !b.dead && (a.dead || canAttack(a, b));

  // ---------- претъркулване и блок ----------
  function dodge(p, dx, dz) {
    if (p.dead || p.mounted || p._dodgeEnd > world.now) return false;
    const m = modsOf(p);
    if (m.stunned || m.rooted) return false;
    if (p.stamina < STAMINA.dodge) return fail(p, tx('Нямаш дъх за претъркулване.'), 'stamina');
    p.stamina -= STAMINA.dodge;
    cancelCast(p);
    if (p.blocking) setBlock(p, false);
    p.dodgeUntil = world.now + DODGE.iframesMs;
    p._dodgeEnd = world.now + DODGE.ms;
    const l = Math.hypot(+dx || 0, +dz || 0);
    const nx = l > 0.01 ? dx / l : -Math.sin(p.yaw), nz = l > 0.01 ? dz / l : -Math.cos(p.yaw);
    dirty(p, 'stamina');
    emit({ k: 'dodge', id: p.id, dx: nx, dz: nz }, p);
    return true;
  }
  function setBlock(p, on) {
    on = !!on && !p.dead && !p.mounted && p.stamina > 0 && !modsOf(p).stunned;
    if (on && !p.blocking) { if (p.cast) cancelCast(p); if (world.now - (p._blockAt || -1e9) > 700) p._blockAt = world.now; else p._blockAt = world.now - PARRY_MS; }
    p.blocking = on;
    return on;
  }

  // ---------- време ----------
  function tickPlayer(p, dt) {
    if (p.dead) return;
    if (p.auras.length) tickAuras(p);
    if (p.dead) return;
    const now = world.now, m = modsOf(p), inCombat = p.combatUntil > now, s = p.stats;
    if (p._wasCombat !== inCombat) { p._wasCombat = inCombat; dirty(p, 'combat'); }
    if (p.cast) {
      if (Math.hypot(p.x - p._castAt.x, p.z - p._castAt.z) > 0.6 || p.anim === 'jump') cancelCast(p);
      else if (now >= p.cast.end) finishCast(p);
    }
    const q = p._queued;
    if (q) {
      if (now > q.until) p._queued = null;
      else if (!p.cast && now >= Math.max(ABILITIES[q.ability].gcd === false ? 0 : p.gcdUntil || 0, p.cooldowns[q.ability] || 0)) { p._queued = null; cast(p, q.ability, q.tgt); }
    }
    tellAttack(p); if (p.dead) return;
    if (p.attacking) swingPlayer(p, m);
    // кръв
    if (p.hp > p.maxHp) { p.hp = p.maxHp; dirty(p, 'hp'); }
    else if (p.hp < p.maxHp) {
      const rate = inCombat ? s.hpRegen * 0.2 : s.hpRegen + p.maxHp * 0.015;
      p._hpAcc = (p._hpAcc || 0) + rate * dt;
      if (p._hpAcc >= 1) { const n = Math.floor(p._hpAcc); p._hpAcc -= n; p.hp = Math.min(p.maxHp, p.hp + n); dirty(p, 'hp'); }
    }
    // ресурс на класа
    const cls = CLASSES[p.classId], rr = cls?.resRegen || 0;
    if (rr < 0) { if (!inCombat && p.res > 0) gainResSoft(p, rr * dt); }
    else if (p.res < p.maxRes) gainResSoft(p, rr * dt * (cls.resource === 'mana' && !inCombat ? 2.5 : 1));
    if (p.res > p.maxRes) { p.res = p.maxRes; dirty(p, 'res'); }
    // стамина
    const before = p.stamina;
    if (p._lastStam != null && before < p._lastStam - 0.01) p._stamAt = now + 700;   // току-що похарчена (и от ядрото: скок, бране)
    if (p.anim === 'sprint' && !p.mounted) { p.stamina = Math.max(0, before - STAMINA.sprint * dt); p.sprintPaid = Math.min(1, (p.sprintPaid || 0) + dt); p._stamAt = now + 500; }
    else if (before < p.maxStamina && now >= (p._stamAt || 0)) p.stamina = Math.min(p.maxStamina, before + STAMINA.regen * dt * (p.blocking ? 0.35 : 1));
    if (p.stamina > p.maxStamina) p.stamina = p.maxStamina;
    p._lastStam = p.stamina;
    if (Math.floor(before) !== Math.floor(p.stamina)) dirty(p, 'stamina');
    if (p.blocking && p.stamina <= 0) setBlock(p, false);
  }
  function gainResSoft(p, n) {
    const a = Math.floor(p.res);
    p.res = clamp(p.res + n, 0, p.maxRes);
    if (Math.floor(p.res) !== a) dirty(p, 'res');
  }

  function tick() {
    const now = world.now, dt = last == null ? 0.05 : clamp((now - last) / 1000, 0, 0.25);
    last = now;
    if (pending.length) {
      let due = null;
      for (let i = 0, j = 0, n = pending.length; i < n; i++) {
        if (pending[i].at <= now) (due ||= []).push(pending[i]); else pending[j++] = pending[i];
        if (i === n - 1) pending.length = j;
      }
      if (due) { due.sort((a, b) => a.at - b.at); for (const x of due) x.fn(); }
    }
    for (const p of world.players.values()) tickPlayer(p, dt);
    for (const e of active) {
      if (e.dead || !inWorld(e)) { active.delete(e); continue; }
      if (e.auras.length) tickAuras(e);
      if (e.cast && !e.dead && now >= e.cast.end + (e.cast.tele ? 200 : 0)) finishCast(e);
      if (!e.auras.length && !e.cast) active.delete(e);
    }
  }

  return { tick, cast, cancelCast, setAttack, duelOver, dodge, setBlock, canAttack, canHelp, dealDamage, heal, addAura, removeAura, clearAuras, modsOf, useMobAbility, mobSwing, inRange, canSee, kill, statsOf };
}
