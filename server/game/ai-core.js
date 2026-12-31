// Изкуствен интелект на мобовете: популация, блуждаене, агро, преследване, връщане, призовани помощници и босове.
import { isNight as nightAt } from '../../shared/constants.js';
import { dist2d, clamp, yawTo, bodyRadius, structureAt } from './combat-util.js';
import { planSpawns } from './ai-spawn.js';
import { fitHelper, startBoss, thinkBoss } from './ai-boss.js';
import { buildEscort } from './ai-escort.js';
import { buildDefend } from './ai-defend.js';
import { buildChase } from './ai-chase.js';
import { steer } from './dungeon-nav.js';
import { DUNGEON_X } from '../../shared/dungeons.js';
import { sparsely } from '../../shared/world.js';

export const WAKE_RADIUS = 150;
const SLEEP_RADIUS = 165, SCAN_MS = 500, THINK_MS = 200, CORPSE_MS = 10000;
const CAMP_AGGRO = 9;                    // в лагер групите са по-нагъсто: всяка пази само своето, за да се чисти една по една
const TURNS = [0, 0.6, 1.2, 1.9, 2.6];
const RETURN_REGEN = 0.25;               // част от кръвта за секунда при връщане

export function buildAI(world, combat, deps) {
  const { ABILITIES, MOBS, PIECES, POIS, heightAt, isWalkable, inSafeZone, boulderAt, mobDamageAt, mobHpAt } = deps;
  const rnd = () => (world.rng ? world.rng() : Math.random());
  const between = (a, b) => a + rnd() * (b - a);
  const slots = [];                      // места на популацията; slot.e = живото същество или null
  const roamers = new Set();             // призовани: босове, помощници, спътници
  const corpses = new Set();             // тела с плячка, чието място вече е свободно за нов обитател
  const packs = new Map();
  const lairs = new Set();               // копия на подземия {mobs, members, holds, sees, allows, fit, died}; празните не се обхождат
  const vacant = new Set();              // места без жив обитател: чакат тялото, срока си или нощта
  let awake = [], nextScan = 0, last = null, night = null;
  const ctx = { world, combat, deps, rnd, between, moveToward, summonAdds, addThreat, threatList, roamers };
  const defend = buildDefend(ctx, { make, engage, drop, roamers });
  const escort = buildEscort(ctx, { make, engage, drop, roamers, awakeList: () => awake });

  // ---------- създаване ----------
  function make(def, level, x, z) {
    const dmg = mobDamageAt(def, level), hp = mobHpAt(def, level);
    const e = {
      id: world.newId(), kind: 'mob', mob: def.id, def, name: def.name, x, y: heightAt(x, z), z, yaw: rnd() * Math.PI * 2, anim: 'idle',
      hp, maxHp: hp, level, auras: [], cast: null, target: null, dead: false, combatUntil: 0,
      spawn: { x, z }, threat: new Map(), damagedBy: new Map(), state: 'idle', respawnAt: 0, nextSwing: 0,
      stats: { power: dmg, armor: def.armor || 0, crit: 0.05, weapon: { damage: [dmg * 0.85, dmg * 1.15], speed: def.attackSpeed || 2, range: def.range || 2.5, kind: def.model?.weapon || 'unarmed' } },
      _think: world.now + rnd() * THINK_MS, _wander: world.now + between(1000, 9000), _side: rnd() < 0.5 ? 1 : -1,
    };
    if (def.boss) e.boss = true;
    if (def.elite) e.elite = true;
    return e;
  }
  function fill(slot) {
    const e = make(slot.def, slot.level, slot.x, slot.z);
    e._slot = slot; e._pack = slot.pack; slot.e = e; slot.respawnAt = 0;
    let p = packs.get(slot.pack); if (!p) packs.set(slot.pack, (p = new Set())); p.add(e); vacant.delete(slot);
    world.add(e);
    return e;
  }
  function drop(e) {
    if (e._slot) { if (e._slot.e === e) { e._slot.e = null; vacant.add(e._slot); } packs.get(e._pack)?.delete(e); }
    if (e.lair) { e.lair.mobs.delete(e); packs.get(e._pack)?.delete(e); }
    roamers.delete(e); corpses.delete(e);
    world.remove(e.id);
  }
  function spawnAll() {
    if (slots.length) return slots.length;
    night = nightAt(world.now);
    const plan = planSpawns(deps); sparsely(() => { for (const s of plan) { s.e = null; s.respawnAt = 0; slots.push(s); if (!s.def.night || night) fill(s); else vacant.add(s); } });
    return slots.length;
  }
  const respawnMs = (def) => (def.respawn ? def.respawn * 1000 : def.elite ? between(240000, 360000) : between(75000, 130000));

  // ---------- подземия
  /** Обитател на копие L: не се възражда, спи, докато копието е празно, вика на помощ само групата си. */
  function settle(L, def, level, x, z, pack) {
    const e = make(def, level, x, z), key = 'd' + L.uid + ':' + pack;
    e.lair = L; e._pack = key; let p = packs.get(key); if (!p) packs.set(key, (p = new Set())); p.add(e);
    if (def.boss) startBoss(ctx, e, null);
    L.mobs.add(e); world.add(e); return e;
  }
  /** Никой не остана вътре: всички живи са си по местата, здрави. */
  function calmLair(L) {
    for (const e of [...roamers]) if (e.lair === L) drop(e);
    for (const e of L.mobs) if (!e.dead) { goHome(e); e._homeAt = -1e9; thinkReturn(e, 0); e._goal = null; }
    awake = awake.filter((e) => e.lair !== L);
  }
  function dropLair(L) { for (const e of [...roamers]) if (e.lair === L) drop(e); for (const e of [...L.mobs]) { packs.delete(e._pack); drop(e); } lairs.delete(L); awake = awake.filter((e) => e.lair !== L); }
  const addsOf = (L) => [...roamers].filter((e) => e.lair === L);
  const petsOf = (p) => [...roamers].filter((e) => e.owner === p.id && !e.escort && !e.dead && dist2d(e, p) < 60);
  function bringPets(p, list) { for (const e of list) { if (world.entities.get(e.id) !== e) continue; e.x = p.x; e.z = p.z; e.y = p.y; e.target = null; e._nav = null; world.moved?.(e); } }

  /** Призовава бос (или друг моб) при олтар. null, ако вече е там. */
  function summon(mobId, x, z, byPlayer) {
    const def = MOBS[mobId]; if (!def) return null;
    if (def.boss) for (const e of roamers) if (e.mob === mobId && !e.dead) return null;
    const e = make(def, Math.round((def.level[0] + def.level[1]) / 2), x, z);
    roamers.add(e); world.add(e);
    if (byPlayer) e.yaw = yawTo(e, byPlayer);
    if (def.boss) startBoss(ctx, e, byPlayer);
    else { e.expires = world.now + 300000; if (byPlayer && combat.canAttack(e, byPlayer)) engage(e, byPlayer); }
    return e;
  }
  /** Помощници на бос или друг моб: влизат веднага в боя и изчезват с него. */
  function summonAdds(boss, mobId, count) {
    const def = MOBS[mobId]; if (!def || def.boss) return 0;
    let have = 0, made = 0; for (const e of roamers) if (e.summoner === boss.id && !e.dead) have++;
    for (let i = 0; i < count && have + made < 8; i++) {
      const a = rnd() * Math.PI * 2, r = 3 + bodyRadius(boss) + rnd() * 3;
      let x = boss.x + Math.sin(a) * r, z = boss.z + Math.cos(a) * r;
      if (!isWalkable(x, z) || boss.lair && !boss.lair.sees(boss, { x, z })) { x = boss.x; z = boss.z; }
      const e = make(def, clamp(boss.level - 1, def.level[0], def.level[1]), x, z);
      e.summoner = boss.id; e.noReward = true; if (boss.def.boss) fitHelper(boss, e); boss.lair?.adopt(e); e.spawn = { ...boss.spawn };
      roamers.add(e); world.add(e); made++;
      for (const [id] of boss.threat) e.threat.set(id, 1 + rnd() * 20);
      e.state = 'chase';
    }
    return made;
  }
  /** Ефект 'summon' на умение: спътник на играч или помощници на моб. */
  function summonFor(src, mobId, count) {
    if (src.kind === 'mob') return summonAdds(src, mobId, count);
    const def = MOBS[mobId]; if (!def) return 0;
    for (const e of [...roamers]) if (e.owner === src.id && e.mob === mobId && !e.escort) drop(e);
    for (let i = 0; i < count; i++) {
      const a = src.yaw + (i ? (i % 2 ? 1 : -1) * 0.9 * Math.ceil(i / 2) : 0.5), x = src.x + Math.sin(a) * 2, z = src.z + Math.cos(a) * 2, ok = isWalkable(x, z);
      const e = make(def, src.level, ok ? x : src.x, ok ? z : src.z);
      e.owner = src.id; e.state = 'pet'; e.expires = world.now + (def.lifetime || 45) * 1000; e.name = def.name;
      roamers.add(e); world.add(e);
    }
    return count;
  }

  // ---------- заплаха ----------
  const actor = (id) => { const e = world.entities.get(id); return e && !e.dead ? e : null; };
  function addThreat(mob, src, n) { mob.threat.set(src.id, (mob.threat.get(src.id) || 0) + n); }
  function threatList(mob) {
    const out = [];
    for (const [id, n] of mob.threat) { const e = actor(id); if (!e) mob.threat.delete(id); else if (valid(mob, e)) out.push([e, n]); }
    return out.sort((a, b) => b[1] - a[1]);
  }
  const valid = (mob, e) => !e.fly && combat.canAttack(mob, e) && !inSafeZone(e.x, e.z) && !combat.modsOf(e).stealth && dist2d(e, mob.spawn) < leashOf(mob) + 25 && (!mob.lair || mob.lair.holds(mob, e));
  const leashOf = (mob) => mob.leash || mob.def.leash || (mob.def.boss ? 45 : 40);
  const roleK = (src) => (deps.CLASSES?.[src.classId]?.role === 'tank' ? 1.3 : 1);

  function engage(mob, src, quiet) {
    if (mob.dead || mob.state === 'return' || mob.owner != null) return;
    if (!mob.threat.has(src.id)) mob.threat.set(src.id, 1);
    if (mob.state === 'chase') return;
    mob.state = mob.def.behavior === 'passive' ? 'flee' : 'chase';
    mob._fightAt = mob._contact = mob._progress = world.now; mob._fleeUntil = world.now + 7000;
    mob._think = Math.min(mob._think, world.now + 150);
    if (mob.def.abilities) mob._abil = mob._abil || mob.def.abilities.map((a) => world.now + a.every * between(250, 700));
    if (!awake.includes(mob)) awake.push(mob);
    // глутницата идва на помощ; неутралните (глигани, смоци) се бият само за себе си
    if (!quiet && mob.def.behavior !== 'neutral' && mob._pack != null) for (const o of packs.get(mob._pack) || []) if (o !== mob && !o.dead && dist2d(o, mob) < 16) engage(o, src, true);
  }
  function onDamaged(mob, src, amount) {
    if (mob.dead || src === mob || src.dead && src.kind !== 'player') return;
    if (mob.escort) return;                                  // пътникът сам решава (ai-escort)
    if (mob.owner != null) { if (!mob.target && combat.canAttack(mob, src)) mob.target = src.id; return; }
    if (mob.state === 'return' || !combat.canAttack(mob, src)) return;
    addThreat(mob, src, Math.max(1, amount) * roleK(src));
    mob._contact = world.now;
    engage(mob, src);
  }
  function onHeal(src, tgt, eff) {
    const list = awake.filter((m) => m.state === 'chase' && m.threat.has(tgt.id));
    for (const m of list) if (combat.canAttack(m, src)) addThreat(m, src, (eff * 0.5) / list.length);
  }
  function onTaunt(mob, src) {
    if (mob.owner != null || mob.state === 'return') return;
    let max = 0; for (const n of mob.threat.values()) max = Math.max(max, n);
    mob.threat.set(src.id, Math.max(mob.threat.get(src.id) || 0, max * 1.1 + 1));
    mob._forced = src.id; mob._forcedUntil = world.now + 3000; mob.target = src.id;
    engage(mob, src);
  }
  function onStealth(p) { for (const m of awake) if (m.threat.delete(p.id) && m.target === p.id) m.target = null; }
  function onOwnerHurt(p, src) { for (const e of roamers) if (e.owner === p.id && !e.escort && !e.target && combat.canAttack(e, src)) e.target = src.id; }
  function onDeath(e) {
    if (e.kind === 'player') { for (const m of awake) { m.threat.delete(e.id); if (m.target === e.id) m.target = null; } return; }
    e.state = 'dead'; e.target = null; e._diedAt = world.now; e.respawnAt = world.now + CORPSE_MS;   // ядрото отлага respawnAt или lootUntil, докато има плячка
    if (e.escort) { escort.finish(e, false); return; }
    e.lair?.died(e);
    if (e._slot) { e._slot.respawnAt = world.now + respawnMs(e.def); vacant.add(e._slot); }
    if (e.def.boss) for (const a of [...roamers]) if (a.summoner === e.id && !a.dead) combat.kill(a, e);
  }

  // ---------- движение ----------
  const chase = buildChase((x, z) => isWalkable(x, z) && !boulderAt?.(x, z, 0.4, world.nodesDown));
  const free = (e, x, z) => isWalkable(x, z) && (!boulderAt || !boulderAt(x, z, 0.35, world.nodesDown) || !!boulderAt(e.x, e.z, 0.35, world.nodesDown)) && (!e.lair || e.lair.allows(e, x, z));
  /** Крачка към точка със заобикаляне на пречки. → false, ако е блокиран. */
  function moveToward(e, x, z, speed, dt, anim) {
    const m = combat.modsOf(e);
    if (m.stunned || m.rooted || e.cast) { setAnim(e, 'idle'); return false; }
    if (e.x > DUNGEON_X) { const g = steer(e, x, z, world.now); if (g) { x = g.x; z = g.z; } }   // под земята: през вратите
    else if (e.state === 'chase' || e.state === 'return') { const g = chase.next(e, x, z, world.now); if (g) { x = g.x; z = g.z; e._progress = world.now; } }   // навън: около скали и сгради
    const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz);
    if (d < 0.05) { setAnim(e, 'idle'); return true; }
    const step = Math.min(d, speed * m.speed * dt), base = Math.atan2(dx, dz);
    const hugging = e._hugUntil > world.now;                 // още заобикаля: пробва първо от същата страна
    for (let i = 0; i < TURNS.length; i++) for (const side of i ? [e._side, -e._side] : [1]) {
      if (hugging && !i && !free(e, e.x + Math.sin(base) * 1.6, e.z + Math.cos(base) * 1.6)) continue;
      const a = base + TURNS[i] * side, look = Math.max(step, 0.5);
      const nx = e.x + Math.sin(a) * step, nz = e.z + Math.cos(a) * step;
      if (!free(e, nx, nz) || (i && !free(e, e.x + Math.sin(a) * look, e.z + Math.cos(a) * look))) continue;
      const s = world.structures?.size ? structureAt(world, PIECES, nx, e.y, nz, 0.45) : null;
      if (s && !structureAt(world, PIECES, e.x, e.y, e.z, 0.35)) { e._blockedBy = s; if (e.state === 'chase') { setAnim(e, 'idle'); return false; } continue; }
      if (i) { if (side !== e._side) e._side = side; e._hugUntil = world.now + 900; }
      e.x = nx; e.z = nz; e.y = heightAt(nx, nz); e.yaw = a; e._blockedBy = null;
      world.moved?.(e);
      setAnim(e, anim || (speed > 3.2 ? 'run' : 'walk'));
      return true;
    }
    setAnim(e, 'idle');
    return false;
  }
  const setAnim = (e, a) => { if (e.anim !== a) e.anim = a; };

  // ---------- решения ----------
  function goHome(e) {
    e.state = 'return'; e.target = null; e.threat.clear(); e.damagedBy = new Map(); e._abil = null; e._blockedBy = null; e._forced = null;
    e._homeAt = world.now;
    if (e.cast) combat.cancelCast(e);
    combat.clearAuras(e);
  }
  function thinkReturn(e, dt) {
    if (e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + Math.ceil(e.maxHp * RETURN_REGEN * dt));
    const d = dist2d(e, e.spawn);
    if (d < 1.5 || world.now - e._homeAt > 12000) {
      if (d >= 1.5) { e.x = e.spawn.x; e.z = e.spawn.z; e.y = heightAt(e.x, e.z); world.moved?.(e); }
      e.hp = e.maxHp; e.state = 'idle'; e.anim = 'idle'; e._wander = world.now + between(3000, 9000);
      e.lair?.fit?.(e);
      if (e.boss) startBoss(ctx, e, null, true);
      return;
    }
    moveToward(e, e.spawn.x, e.spawn.z, Math.max(5, e.def.speed * 1.5), dt, 'run');
  }

  function chooseTarget(e) {
    if (e._forced && e._forcedUntil > world.now) { const f = actor(e._forced); if (f && valid(e, f)) return f; }
    const list = threatList(e); if (!list.length) return null;
    const cur = list.find(([t]) => t.id === e.target);
    // нова цел само с 15% повече заплаха, за да не се върти
    return cur && list[0][1] < cur[1] * 1.15 ? cur[0] : list[0][0];
  }
  function scanAggro(e) {
    const def = e.def; if (def.behavior !== 'hostile' || !(def.aggro > 0)) return null;
    const aggro = e._slot?.camp ? Math.min(def.aggro, CAMP_AGGRO) : def.aggro;
    let best = null, bd = Infinity;
    for (const p of world.players.values()) {
      if (p.dead || p.fly || p.yz === 2 || p.mir > world.now) continue;
      const d = dist2d(p, e); if (d > aggro * 1.4 + 2 || Math.abs(p.y - e.y) > 12) continue;
      let r = clamp(aggro + (e.level - p.level) * 0.4, aggro * 0.35, aggro * 1.4);
      if (p.anim === 'walk' || p.anim === 'sit') r *= 0.8; else if (p.anim === 'dive') r *= 0.25; // под водата почти не се вижда
      if (combat.modsOf(p).stealth) r = Math.max(1.5, r * 0.2);
      if (d < r && d < bd && combat.canAttack(e, p) && !inSafeZone(p.x, p.z) && (e.lair ? e.lair.holds(e, p) && e.lair.sees(e, p) : combat.canSee(e, p))) { best = p; bd = d; }
    }
    for (const o of escort.escorts) if (!o.dead) { const d = dist2d(o, e); if (d < aggro * 0.8 && d < bd && Math.abs(o.y - e.y) < 12 && combat.canAttack(e, o) && !inSafeZone(o.x, o.z)) { best = o; bd = d; } }
    return best;
  }

  function useAbilities(e, t) {
    const list = e.def.abilities; if (!list?.length || !e._abil || e.cast || world.now < (e._nextSpecial || 0)) return false;
    for (let i = 0; i < list.length; i++) {
      const a = list[i], ab = ABILITIES[a.id];
      if (!ab || world.now < e._abil[i] || (a.hpBelow && e.hp > e.maxHp * a.hpBelow)) continue;
      let tgt = t;
      if (ab.target === 'self') tgt = e;
      else if (ab.target === 'ally') {
        tgt = e.hp < e.maxHp * 0.7 ? e : world.nearby(e.x, e.z, ab.range || 15, (o) => o.kind === 'mob' && !o.dead && o.owner == null && o.hp < o.maxHp * 0.7 && o.state === 'chase')[0];
        if (!tgt) continue;
      } else if (ab.area?.center === 'caster') { if (dist2d(e, t) > Math.max(ab.area.radius * 0.9, 3) + (ab.effects.some((f) => f.kind === 'charge') ? 12 : 0)) continue; }
      else if (e.boss && !ab.effects.some((f) => f.kind === 'taunt')) {   // босът избира и други от групата
        const all = threatList(e).filter(([o]) => combat.inRange(e, o, ab.range));
        if (all.length > 1 && rnd() < 0.5) tgt = all[Math.floor(rnd() * all.length)][0];
      }
      if (!combat.useMobAbility(e, a.id, tgt)) continue;
      e._abil[i] = world.now + a.every * 1000 * (e._tempo || 1) * between(0.9, 1.15);
      e._nextSpecial = world.now + (e.boss ? 1600 * (e._tempo || 1) : 1200) + Math.max(ab.telegraph || 0, ab.castTime || 0) * 1000;
      return true;
    }
    return false;
  }

  function hitStructure(e, s) {
    if (world.now < e.nextSwing) return;
    e.nextSwing = world.now + (e.def.attackSpeed || 2) * 1000;
    e.yaw = yawTo(e, s);
    world.emit({ k: 'swing', src: e.id, tgt: s.id, weapon: e.def.model?.weapon || 'unarmed' }, e.x, e.z);
    world.damageStructure(s.id, Math.round(e.stats.weapon.damage[1]));
    e._progress = e._contact = world.now; e._blockedBy = null;
  }

  function fight(e, dt, thinking) {
    const now = world.now, def = e.def;
    if (thinking) {
      const t = chooseTarget(e);
      if (!t || dist2d(e, e.spawn) > leashOf(e) || (now - e._contact > 14000 && !e.summoner)) return goHome(e);
      e.target = t.id;
      // докато врагът е в боя, всички, срещу които е настроен, са в бой: иначе знакът мига между ударите
      for (const [id] of e.threat) { const o = id === t.id ? t : actor(id); if (o?.kind === 'player' && (o === t || valid(e, o))) o.combatUntil = Math.max(o.combatUntil || 0, now + 2000); }
      e.combatUntil = now + 4000;
      if (e.boss) thinkBoss(ctx, e, t);
    }
    const t = actor(e.target); if (!t) return;
    if (e.cast) { e._progress = now; return setAnim(e, 'idle'); }
    if (e.boss && now < (e._introUntil || 0)) { e.yaw = yawTo(e, t); return setAnim(e, 'idle'); }
    const m = combat.modsOf(e);
    if (m.stunned || m.rooted) e._progress = now;            // вързан или зашеметен не е заседнал: не се прибира и не се лекува
    if (m.stunned) return setAnim(e, 'idle');
    if (thinking && useAbilities(e, t)) return setAnim(e, 'idle');
    const range = def.range || 2.5, d = dist2d(e, t), ranged = range > 6;
    if (thinking) e._sees = combat.canSee(e, t);
    const inReach = combat.inRange(e, t, range) && e._sees !== false;   // зад хълм или стена се приближава, не удря през нея
    if (inReach && now >= e.nextSwing && !e.cast) { combat.mobSwing(e, t); e._contact = e._progress = now; }
    if (ranged && d < 5 && e._kiteUntil == null && rnd() < 0.02) e._kiteUntil = now + 1400;   // стрелецът отстъпва от време на време
    if (e._kiteUntil != null) {
      if (now > e._kiteUntil + 5000) e._kiteUntil = null;
      else if (now < e._kiteUntil) { moveToward(e, e.x * 2 - t.x, e.z * 2 - t.z, def.speed * 0.8, dt); return; }
    }
    const stop = ranged ? (e._sees === false ? 3 : range * 0.8) : Math.max(1.1, range * 0.55 + (bodyRadius(e) + bodyRadius(t)) * 0.6);
    if ((d > stop || e._sees === false && d > 0.8) && !(ranged && inReach && d <= range * 0.9)) {
      const speed = def.speed * (e._rage ? 1.12 : 1);
      const moved = moveToward(e, t.x, t.z, speed, dt);
      if (!moved && e._blockedBy) return hitStructure(e, e._blockedBy);
      if (d < (e._bestD ?? Infinity) - 0.4 || e._bestT !== t.id) { e._bestD = d; e._bestT = t.id; e._progress = now; }
      else if (d > e._bestD + 3) e._bestD = d;                // целта бяга, това не е засядане
      if (!inReach && !moved && now - e._progress > 5000) return goHome(e);
      if (!inReach && now - e._progress > 9000) return goHome(e);
    } else {
      e._bestD = null; e._progress = now;
      setAnim(e, 'idle');
      if (now > (e.nextSwing || 0) - 250) e.yaw = yawTo(e, t);
    }
    // не се струпват един в друг
    if (thinking) for (const o of awake) {
      if (o === e || o.dead || o.state !== 'chase') continue;
      const dx = e.x - o.x, dz = e.z - o.z, min = (bodyRadius(e) + bodyRadius(o)) * 1.3; if (Math.abs(dx) > min || Math.abs(dz) > min) continue;
      const dd = Math.hypot(dx, dz) || 0.01; if (dd >= min) continue;
      const k = Math.min(0.35, (min - dd) / 2), nx = e.x + (dx / dd) * k + rnd() * 0.02, nz = e.z + (dz / dd) * k;
      if (isWalkable(nx, nz) && !m.rooted) { e.x = nx; e.z = nz; world.moved?.(e); }
    }
  }

  function flee(e, dt, thinking) {
    if (world.now > e._fleeUntil) return goHome(e);
    let t = null; for (const id of e.threat.keys()) { t = actor(id); if (t) break; }
    if (!t || dist2d(e, e.spawn) > leashOf(e) * 1.5) return goHome(e);
    if (thinking && rnd() < 0.05) e._zig = between(-0.7, 0.7);
    const a = yawTo(t, e) + (e._zig || 0);
    moveToward(e, e.x + Math.sin(a) * 6, e.z + Math.cos(a) * 6, e.def.speed, dt, 'run');
  }

  function idle(e, dt, thinking) {
    if (thinking) {
      const p = scanAggro(e);
      if (p) return engage(e, p);
      if (!e._goal && world.now >= e._wander && !e.boss) {
        const lead = e._slot && !e._slot.leader ? [...(packs.get(e._pack) || [])].find((o) => o._slot.leader && !o.dead) : null;
        const c = lead ? lead._goal || lead : e.spawn, r = lead ? 3 : e._slot?.roam ?? (e.lair ? 2.5 : 9), a = rnd() * Math.PI * 2, d = 1 + rnd() * r;
        e._goal = { x: c.x + Math.sin(a) * d, z: c.z + Math.cos(a) * d, until: world.now + 9000 };
        if (!isWalkable(e._goal.x, e._goal.z) || inSafeZone(e._goal.x, e._goal.z)) { e._goal = null; e._wander = world.now + 1500; }
      }
    }
    if (e._goal) {
      const g = e._goal;
      if (dist2d(e, g) < 0.4 || world.now > g.until || !moveToward(e, g.x, g.z, Math.min(2, e.def.speed * 0.35), dt, 'walk')) { e._goal = null; e._wander = world.now + between(4000, 13000); setAnim(e, 'idle'); }
    } else setAnim(e, 'idle');
  }

  function pet(e, dt, thinking) {
    const o = actor(e.owner);
    if (!o || dist2d(o, e) > 60) return drop(e);
    if (thinking) {
      let t = e.target != null ? actor(e.target) : null;
      if (o.attacking && o.target != null) { const ot = actor(o.target); if (ot && combat.canAttack(e, ot)) t = ot; }
      if (t && (!combat.canAttack(e, t) || dist2d(t, o) > 35)) t = null;
      e.target = t ? t.id : null;
    }
    const t = e.target != null ? actor(e.target) : null;
    if (t) {
      if (e._abil == null && e.def.abilities) e._abil = e.def.abilities.map((a) => world.now + a.every * 300);
      if (thinking && useAbilities(e, t)) return;
      if (combat.inRange(e, t, e.def.range || 2.5)) { if (world.now >= e.nextSwing) combat.mobSwing(e, t); setAnim(e, 'idle'); if (dist2d(e, t) > 2.2 || (e.def.range || 0) > 6) return; return; }
      moveToward(e, t.x, t.z, Math.max(6, e.def.speed), dt);
    } else if (dist2d(e, o) > 3) moveToward(e, o.x, o.z, dist2d(e, o) > 8 ? 10 : Math.max(4, e.def.speed), dt);
    else setAnim(e, 'idle');
  }

  // ---------- време ----------
  function nearPlayer(x, z, r) { for (const p of world.players.values()) { const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz < r * r) return true; } return false; }
  const rotten = (e) => world.now >= Math.max(e.respawnAt, e.lootUntil || 0);   // тялото чака, докато в него има плячка
  /** Спящите не се обхождат: гледат се само будните, празните места и каквото е около някой играч. */
  function scan() {
    const n = nightAt(world.now), was = new Set(awake), look = new Set();
    for (const e of awake) if (e._slot) look.add(e);
    for (const p of world.players.values()) for (const e of world.nearby(p.x, p.z, WAKE_RADIUS, (o) => o._slot && o._slot.e === o)) look.add(e);
    awake = [];
    if (night && !n) for (const s of slots) if (s.def.night && s.e && !s.e.dead && s.e.state === 'idle') { drop(s.e); s.respawnAt = 0; }   // нощните твари си отиват със зората
    for (const s of vacant) {
      const e = s.e;
      if (e && !e.dead) { vacant.delete(s); continue; }
      if (e) {
        if (rotten(e)) drop(e);
        else if (world.now >= e._diedAt + CORPSE_MS) { corpses.add(e); s.e = null; packs.get(e._pack)?.delete(e); }
      } else if ((n || !s.def.night) && world.now >= s.respawnAt && !nearPlayer(s.x, s.z, s.inner ? 4 : 22)) look.add(fill(s));   // не изниква пред очите на играч
    }
    for (const e of look) {
      const s = e._slot; if (s.e !== e) continue;
      if (e.dead) { vacant.add(s); continue; }
      if (s.def.night && !n && e.state !== 'chase') { drop(e); s.respawnAt = 0; continue; }
      if (e.state !== 'idle' || nearPlayer(e.x, e.z, was.has(e) ? SLEEP_RADIUS : WAKE_RADIUS)) awake.push(e);
      else if (e.anim !== 'idle') { e.anim = 'idle'; e._goal = null; }
    }
    night = n;
    for (const e of [...corpses]) if (rotten(e)) drop(e);
    for (const L of lairs) if (L.members.size) for (const e of [...L.mobs]) {
      if (e.dead) { if (rotten(e)) drop(e); } else if (e.state !== 'idle' || nearPlayer(e.x, e.z, was.has(e) ? SLEEP_RADIUS : WAKE_RADIUS)) awake.push(e);
    }
    for (const e of [...roamers]) {
      if (e.dead) { if (rotten(e)) drop(e); continue; }
      if (e.expires && world.now > e.expires && (e.owner != null || e.state !== 'chase')) { drop(e); continue; }
      if (e.summoner != null) { const b = actor(e.summoner); if (!b || (e.state !== 'chase' && b.state !== 'chase')) { drop(e); continue; } }
      awake.push(e);
    }
  }
  let nextDefend = 0;
  function tick() {
    const now = world.now, dt = last == null ? 0.05 : clamp((now - last) / 1000, 0, 0.25);
    last = now;
    if (now >= nextScan) { nextScan = now + SCAN_MS; scan(); }
    chase.tick(); if (now >= nextDefend) { nextDefend = now + 250; defend.tick(); }
    for (let i = 0; i < awake.length; i++) {
      const e = awake[i]; if (e.dead || e.dashUntil > now || world.entities.get(e.id) !== e) continue;
      const thinking = now >= e._think; if (thinking) e._think = now + THINK_MS;
      switch (e.state) {
        case 'chase': fight(e, dt, thinking); break;
        case 'return': thinkReturn(e, dt); break;
        case 'flee': flee(e, dt, thinking); break;
        case 'pet': pet(e, dt, thinking); break;
        case 'escort': escort.think(e, dt, thinking); break;
        default: idle(e, dt, thinking);
      }
    }
  }

  return { tick, spawnAll, lairs, settle, calmLair, dropLair, addsOf, petsOf, bringPets, summon, summonFor, startEscort: escort.start, startDefend: defend.start, defending: defend.live, stopEscort: escort.stop, onDamaged, onHeal, onTaunt, onStealth, onOwnerHurt, onDeath, slots, get awake() { return awake; }, get isNight() { return night; } };
}
