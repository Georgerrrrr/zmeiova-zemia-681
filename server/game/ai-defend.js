// Отбрана на място: вълни от врагове, докато има защитници с поръка за него. Общо за всички наоколо, не за всеки поотделно.
import { dist2d, clamp, yawTo } from './combat-util.js';

export const DEFEND = { near: 62, rest: 9000, first: 5000, lost: 20000, from: [40, 52] };
/** Общата тежест на вълна за сам герой: два слаби врага са колкото един равен. С всеки защитник расте. */
const power = (n, team) => Math.min(1, Math.sqrt(2 / (n * (n + 1))) * Math.pow(team, 0.7));

export function buildDefend(ctx, { make, engage, drop, roamers }) {
  const { world, combat, deps, between } = ctx, { MOBS, POIS, isWalkable, inSafeZone, roadDist } = deps, live = new Map();
  const goalOf = (p, id) => { const a = p.quests?.active?.find((q) => q.id === id), o = live.get(id)?.o; return a && o && (a.progress?.[live.get(id).at] || 0) < o.waves.length ? a : null; };
  const team = (D) => [...world.players.values()].filter((p) => !p.dead && !p.ride && dist2d(p, D.c) < DEFEND.near && goalOf(p, D.id));

  /** Герой с тази цел е на мястото. at = коя поред цел е. Вече започната отбрана го приема в движение. */
  function start(id, o, at, wave) {
    if (live.has(id) || !POIS[o.poi]) return;
    const c = POIS[o.poi]; live.set(id, { id, o, at, c, wave: Math.min(wave || 0, o.waves.length - 1), foes: [], next: world.now + DEFEND.first, seen: world.now, fighting: false });
    world.defendNote?.(team(live.get(id)), 'start', live.get(id));
  }
  function stop(D) { for (const e of D.foes) if (!e.dead && world.entities.get(e.id) === e) drop(e); live.delete(D.id); }

  /** Идват откъм врага: една дъга пред мястото, вън от сигурната зона, и тръгват право към защитниците. */
  function send(D, who) {
    const list = D.o.waves[D.wave].flatMap(([mob, n]) => new Array(n).fill(mob)), extra = Math.min(6, Math.floor((who.length - 1) * 0.7));
    for (let i = 0; i < extra; i++) list.push(D.o.waves[D.wave][0][0]);
    const k = power(list.length, who.length), top = Math.round(who.reduce((s, p) => s + p.level, 0) / who.length); let i = 0;
    for (const id of list) {
      const def = MOBS[id]; let at = null; // нивото слиза и под обичайното за вида: стар герой със започната отбрана среща враг по силите си
      for (let j = 0; j < 40 && !at; j++) { const a = (D.o.dir || 0) + between(-0.3, 0.3), r = between(...DEFEND.from), x = D.c.x + Math.sin(a) * r, z = D.c.z + Math.cos(a) * r; if (isWalkable(x, z) && !inSafeZone(x, z)) at = { x, z }; }
      if (!at) continue;
      const m = make(def, Math.max(1, Math.min(top, def.level[1])), at.x, at.z), q = def.elite ? Math.min(1, k * 0.42) : k;
      m.hp = m.maxHp = Math.max(1, Math.round(m.maxHp * q)); m.stats.power *= q; m.stats.weapon.damage = m.stats.weapon.damage.map((v) => v * q);
      m.spawn = { x: D.c.x, z: D.c.z }; m.expires = world.now + 240000; m.siege = D.id; roamers.add(m); world.add(m); D.foes.push(m);
      const p = who[i++ % who.length]; m.yaw = yawTo(m, p); m.threat.set(p.id, 1); engage(m, p, true);
    }
  }
  /** Няколко пъти в секунда. */
  function tick() {
    for (const D of [...live.values()]) {
      const who = team(D); if (who.length) D.seen = world.now;
      else if (world.now - D.seen > DEFEND.lost) { stop(D); continue; }
      if (D.fighting) {
        const left = D.foes.filter((e) => !e.dead && world.entities.get(e.id) === e);
        for (const e of left) if (who.length && e.state !== 'chase') { const p = who.reduce((a, b) => (dist2d(b, e) < dist2d(a, e) ? b : a)); if (combat.canAttack(e, p)) { e.state = 'idle'; e.threat.set(p.id, 1); engage(e, p, true); } }
        if (left.length) continue;
        D.fighting = false; D.foes = []; D.next = world.now + DEFEND.rest; D.wave++;
        world.defendDone?.(who, D);
        if (!team(D).length) { live.delete(D.id); continue; }
        D.wave = Math.min(D.wave, D.o.waves.length - 1);
      } else if (who.length && world.now >= D.next) { D.fighting = true; world.defendNote?.(who, 'wave', D); send(D, who); if (!D.foes.length) { D.fighting = false; D.next = world.now + DEFEND.rest; } }
    }
  }
  return { start, stop, tick, live };
}
