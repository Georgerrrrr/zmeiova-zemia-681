// Пътници за поръки „заведи го дотам": вървят по път, чакат изостаналия, спират при нападение, водят засади.
import { SPEED } from '../../shared/constants.js';
import { dist2d, clamp, yawTo } from './combat-util.js';
import { buildPathfinder, CELL } from './ai-path.js';

export const ESCORT = { lost: 60, lostMs: 30000, wait: 16, resume: 9, minPace: SPEED.walk, maxPace: SPEED.sprint };
const PATH_STEPS = 200, PATH_REF = 25;   // клетки на тик; през колко клетки напред се търси играчът
const AMBUSH_MAX = 6, LINGER = 8000;

export function buildEscort(ctx, { make, engage, drop, roamers, awakeList }) {
  const { world, combat, deps, between, moveToward } = ctx, { MOBS, POIS, isWalkable, inSafeZone, heightAt } = deps;
  const paths = buildPathfinder(deps), escorts = new Set();
  const spot = (v) => { const p = Array.isArray(v) ? { x: v[0], z: v[1] } : typeof v === 'string' ? POIS[v] : null; return p && Number.isFinite(p.x) && Number.isFinite(p.z) ? p : null; };
  const near = (x, z) => (isWalkable(x, z) ? { x, z } : paths.snap(x, z));

  /** → същество или null, ако данните не стигат. Второ тръгване сменя предишния пътник. */
  function start(p, questId, o) {
    const def = MOBS[o?.mob], to = spot(o?.to); if (!def || !to || p.dead) return null;
    stop(p, questId);
    let from = spot(o.from); if (!from || dist2d(from, p) > 40) from = p;    // тръгва от играча, ако мястото е другаде
    const at = near(from.x, from.z) || { x: p.x, z: p.z }, e = make(def, clamp(p.level, def.level[0], def.level[1]), at.x, at.z);
    // в селище се влиза, другите места се броят от края им: вътре има пазачи
    const r = to.radius ? Math.max(6, to.radius * (to.kind === 'city' ? 0.6 : 0.95)) : 6;
    e.escort = questId; e.owner = p.id; e.state = 'escort'; e.noReward = true; e.yaw = yawTo(e, p);
    e._trip = { p, to, r, job: paths.find(e, { x: to.x, z: to.z, r: r * 0.8 }), i: 0, pace: 0, px: p.x, pz: p.z, seen: world.now, moved: world.now, ambush: (o.ambush || []).map((a) => ({ ...a })), foes: [], waiting: false };
    roamers.add(e); escorts.add(e); world.add(e); awakeList().push(e);
    return e;
  }
  function stop(p, questId) { for (const e of [...escorts]) if (e._trip.p.id === p.id && (questId == null || e.escort === questId)) { escorts.delete(e); drop(e); } }
  function finish(e, ok) {
    if (!escorts.delete(e)) return;
    e._trip.done = true; e.expires = world.now + LINGER;
    if (!ok && !e.dead) drop(e);
    world.escortDone?.(e._trip.p, e.escort, ok);
  }

  /** Засадата общо тежи колкото един равен противник за сам герой; с дружина наблизо расте. */
  function ambushPower(p, n) {
    let m = 0; for (const q of world.players.values()) if (!q.dead && (q === p || world.sameParty(p, q)) && dist2d(p, q) < 60) m++;
    return Math.min(1, Math.sqrt(2 / (n * (n + 1))) * Math.pow(Math.max(1, m), 0.7));
  }
  function ambush(e, a) {
    const def = MOBS[a.mob], T = e._trip; if (!def || def.boss) return;
    const n = Math.min(AMBUSH_MAX, a.count || 1), k = ambushPower(T.p, n);
    for (let i = 0; i < n; i++) {
      let at = null;
      for (let j = 0; j < 10 && !at; j++) { const g = e.yaw + between(-1.9, 1.9), r = between(11, 16), x = e.x + Math.sin(g) * r, z = e.z + Math.cos(g) * r; if (isWalkable(x, z) && !inSafeZone(x, z) && paths.clear({ x, z }, e)) at = { x, z }; }
      if (!at) continue;
      const m = make(def, clamp(T.p.level, def.level[0], def.level[1]), at.x, at.z);
      m.hp = m.maxHp = Math.max(1, Math.round(m.maxHp * k)); m.stats.power *= k; m.stats.weapon.damage = m.stats.weapon.damage.map((v) => v * k);
      m.yaw = yawTo(m, e); m.expires = world.now + 180000; roamers.add(m); world.add(m); T.foes.push(m);
      m.threat.set(e.id, 3); if (!T.p.dead && combat.canAttack(m, T.p)) m.threat.set(T.p.id, 1);
      engage(m, e, true);
    }
  }

  /** Кой го е нападнал: докато има такъв наблизо, пътникът стои до играча. */
  function threatTo(e) {
    let best = null, bd = 20;
    for (const m of awakeList()) if (!m.dead && m.state === 'chase' && (m.target === e.id || e._trip.foes.includes(m))) { const d = dist2d(m, e); if (d < bd) { best = m; bd = d; } }
    return best;
  }

  function think(e, dt, thinking) {
    const T = e._trip, now = world.now, p = world.entities.get(T.p.id);
    if (T.done) { if (e.anim !== 'idle') e.anim = 'idle'; return; }
    if (!p || (p.quests?.active && !p.quests.active.some((q) => q.id === e.escort))) { if (p) { escorts.delete(e); drop(e); } else finish(e, false); return; }   // отказана поръка: просто си тръгва
    T.p = p;
    const d = dist2d(p, e);
    if (d <= ESCORT.lost && !p.dead) T.seen = now; else if (now - T.seen >= ESCORT.lostMs) return finish(e, false);
    if (T.job.status === 'run') T.job.step(PATH_STEPS);
    if (thinking) {
      const gone = Math.hypot(p.x - T.px, p.z - T.pz) / Math.max(0.05, (now - (T.paceAt || now - 200)) / 1000);
      T.pace += (Math.min(gone, 14) - T.pace) * 0.35; T.px = p.x; T.pz = p.z; T.paceAt = now;
      T.foe = threatTo(e);
      if (!T.foe && e.hp < e.maxHp && now - (e._hurtAt || 0) > 5000) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.01);
    }
    if (T.foe || now - (e._hurtAt || -1e9) < 2500) {
      T.moved = now; if (e.anim !== 'idle') e.anim = 'idle';
      const f = T.foe; if (f && !f.dead) { e.yaw = yawTo(e, f); if (e.def.damage > 0 && now >= e.nextSwing && combat.canAttack(e, f) && combat.inRange(e, f, e.def.range || 2.5)) combat.mobSwing(e, f); }
      return;
    }
    const pts = T.job.points, ready = T.job.status !== 'run';
    // чака: още търси пътя, играчът е паднал или е изостанал
    if (thinking && ready) {
      let ahead = false;
      if (d > ESCORT.resume && pts.length) { let bi = 0, bd = Infinity; for (let i = Math.max(0, T.i - PATH_REF); i < Math.min(pts.length, T.i + PATH_REF * 2); i++) { const q = dist2d(pts[i], p); if (q < bd) { bd = q; bi = i; } } ahead = bi > T.i + 1 && bd < 25; }
      T.ahead = ahead;
      T.waiting = p.dead || d > ESCORT.lost || !ahead && (T.waiting ? d > ESCORT.resume : d > ESCORT.wait);
    }
    if (!ready || T.waiting) { T.moved = now; if (e.anim !== 'idle') e.anim = 'idle'; if (thinking) e.yaw = yawTo(e, p); return; }
    const left = dist2d(e, T.to);
    if (left < T.r || pts.length && left < T.r + 8 && dist2d(e, pts[pts.length - 1]) < 2.5) return finish(e, true);
    // следва пътя с поглед няколко клетки напред, за да не върви на зигзаг
    let goal = T.to;
    if (pts.length) {
      while (T.i < pts.length - 1 && dist2d(e, pts[T.i]) < 2.5) { T.i++; T.moved = now; }
      if (thinking) { let k = T.i; while (k < pts.length - 1 && dist2d(e, pts[k + 1]) < 16 && paths.clear(e, pts[k + 1])) k++; if (k !== T.i) { T.i = k; T.moved = now; } }
      goal = pts[T.i];
      e.progress = Math.round(clamp((T.i - dist2d(e, goal) / CELL) / Math.max(1, pts.length - 1), 0, 1) * 100) / 100;
    } else e.progress = 0;
    while (T.ambush.length && e.progress >= T.ambush[0].at && !inSafeZone(e.x, e.z) && !inSafeZone(p.x, p.z)) return ambush(e, T.ambush.shift());
    const pace = clamp(T.pace, ESCORT.minPace, ESCORT.maxPace), speed = T.ahead && d > 5 ? Math.min(ESCORT.maxPace, Math.max(pace * 1.15, SPEED.run)) : pace;
    moveToward(e, goal.x, goal.z, speed, dt);
    if (now - T.moved > 6000) {                              // заклещен: прескача до следващата проходима клетка
      T.moved = now; if (pts.length && T.i < pts.length) { const q = pts[Math.min(pts.length - 1, T.i + 1)]; e.x = q.x; e.z = q.z; e.y = heightAt(q.x, q.z); world.moved?.(e); }
    }
  }
  return { start, stop, finish, think, escorts };
}
