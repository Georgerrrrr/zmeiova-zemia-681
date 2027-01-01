// Отбрана на място: вълни от врагове, докато има защитници с поръка за него. Общо за всички наоколо, не за всеки поотделно.
import { dist2d, yawTo } from './combat-util.js';
import { spotOf } from '../../shared/nachalo.js';
import { QUESTS } from '../../shared/data/index.js';

export const DEFEND = { near: 62, rest: 9000, first: 5000, lost: 20000, from: [40, 52] };
/** Общата тежест на вълна за сам герой: два слаби врага са колкото един равен. С всеки защитник расте. */
const power = (n, team) => Math.min(1, Math.sqrt(2 / (n * (n + 1))) * Math.pow(team, 0.7));

export function buildDefend(ctx, { make, engage, drop, roamers }) {
  const { world, combat, deps, between } = ctx, { MOBS, POIS, isWalkable, inSafeZone, roadDist } = deps, live = new Map();
  /** Предишните цели на героя, ако отбраната ги чака (after): който още носи яйцето, не е защитник. */
  const readyFor = (a, D) => !D.o.after || QUESTS[a.id].objectives.slice(0, D.at).every((x, j) => (a.progress?.[j] || 0) >= (x.count || 1));
  const goalOf = (p, id) => { const a = p.quests?.active?.find((q) => q.id === id), o = live.get(id)?.o; return a && o && (a.progress?.[live.get(id).at] || 0) < o.waves.length && readyFor(a, live.get(id)) ? a : null; };
  const team = (D) => [...world.players.values()].filter((p) => !p.dead && !p.ride && p.yz !== 2 && dist2d(p, D.c) < DEFEND.near && goalOf(p, D.id));

  /** Герой с тази цел е на мястото. at = коя поред цел е. Вече започната отбрана го приема в движение. */
  function start(id, o, at, wave) {
    if (live.has(id) || !POIS[o.poi]) return;
    const c = spotOf(o, POIS); live.set(id, { id, o, at, c, wave: Math.min(wave || 0, o.waves.length - 1), foes: [], next: world.now + (o.first ?? DEFEND.first), seen: world.now, fighting: false });
    const D = live.get(id), who = team(D); world.defendNote?.(who, 'start', D); if (o.rano && who.length) help(D, who); // rano: своите идват преди врага
  }
  const alive = (e) => !e.dead && world.entities.get(e.id) === e;
  /** Свои бойци до защитниците: преди вълна from броят им се допълва. Ничия плячка, водят се на най-близкия герой. */
  function help(D, who) {
    const def = D.o.allies && D.wave >= (D.o.from || 0) && MOBS[D.o.allies[0]]; if (!def) return;
    D.allies = (D.allies || []).filter(alive);
    for (let i = D.allies.length; i < D.o.allies[1]; i++) {
      const o = who[i % who.length], a = (D.o.dir || 0) + Math.PI + (i % 2 ? 0.7 : -0.7), x = o.x + Math.sin(a) * 5, z = o.z + Math.cos(a) * 5, ok = isWalkable(x, z);
      const e = make(def, Math.max(def.level[0], Math.min(def.level[1], o.level)), ok ? x : o.x, ok ? z : o.z); e.owner = o.id; e.state = 'pet'; e.noReward = true; e.expires = world.now + 240000; roamers.add(e); world.add(e); D.allies.push(e);
    }
  }
  const GOSTI = 90e3; // колко остават край огъня след победата
  /** След победата идват хора от стана да видят и остават при огъня с конниците. */
  function guests(D, who) {
    const def = D.o.gosti && MOBS[D.o.gosti[0]]; if (!def || !who.length) return;
    for (let i = 0; i < D.o.gosti[1]; i++) { const a = 2.2 + i * 1.3, x = D.c.x + Math.sin(a) * 7, z = D.c.z + Math.cos(a) * 7; if (!isWalkable(x, z)) continue; const e = make(def, def.level[0], x, z); e.owner = who[i % who.length].id; e.state = 'pet'; e.noReward = true; e.expires = world.now + GOSTI; e.yaw = yawTo(e, D.c); roamers.add(e); world.add(e); }
  }
  /** Удрят най-близкия враг, а стопанинът им се сменя, ако е паднал или си е тръгнал. */
  function lead(D, who, foes) {
    if (!D.allies?.length || !who.length) return;
    for (const e of D.allies) if (alive(e)) {
      if (!who.some((p) => p.id === e.owner)) e.owner = who.reduce((a, b) => (dist2d(b, e) < dist2d(a, e) ? b : a)).id;
      if (foes.length && !foes.some((f) => f.id === e.target)) e.target = foes.reduce((a, b) => (dist2d(b, e) < dist2d(a, e) ? b : a)).id;
    }
  }
  /** Човек от стана (o.voin), който стои наблизо: излиза срещу най-близкия враг, удря и след боя се връща на мястото си. Него не го нападат. */
  const VOIN = { reach: 36, speed: 1.6, every: 1600, hit: 0.14 }; // крачка за четвърт секунда; дял от живота на врага
  const voini = new Map(); // npc → { e, x, z, yaw }
  function voin(D, who, foes) {
    if (!D.o.voin || !who.length) return;
    let V = voini.get(D.o.voin); if (!V) { const e = [...world.entities.values()].find((x) => x.kind === 'npc' && x.npc === D.o.voin); if (!e) return; voini.set(D.o.voin, V = { e, x: e.x, z: e.z, yaw: e.yaw, next: 0 }); }
    V.busy = world.now; const { e } = V, f = foes.filter((x) => dist2d(x, V) < VOIN.reach).sort((a, b) => dist2d(a, e) - dist2d(b, e))[0]; if (!f) return walk(V, V.x, V.z, 0);
    if (!walk(V, f.x, f.z, 2)) return; e.yaw = yawTo(e, f); if (world.now < V.next) return;
    V.next = world.now + VOIN.every; world.emit({ k: 'swing', src: e.id, tgt: f.id, weapon: 'sword', travel: 0 }, e.x, e.z);
    combat.dealDamage(D.allies?.find(alive) || who[0], f, Math.max(1, Math.round(f.maxHp * VOIN.hit)), { school: 'physical' });
  }
  /** → стигнал ли е на near метра. */
  function walk(V, x, z, near) {
    const { e } = V, d = Math.hypot(x - e.x, z - e.z); if (d <= near + 0.05) { e.anim = 'idle'; return true; }
    const s = Math.min(VOIN.speed, d - near), nx = e.x + (x - e.x) / d * s, nz = e.z + (z - e.z) / d * s; e.yaw = Math.atan2(x - e.x, z - e.z); if (near && !isWalkable(nx, nz)) { e.anim = 'idle'; return false; }
    e.x = nx; e.z = nz; e.y = deps.heightAt(nx, nz); e.anim = 'run'; world.moved(e); return false;
  }
  /** След боя: обратно на поста, с лицето, с което стоеше. */
  function home() { for (const V of voini.values()) if (world.now - V.busy > 600 && V.busy) { if (walk(V, V.x, V.z, 0)) { V.e.yaw = V.yaw; V.busy = 0; } } }
  function stop(D) { for (const e of D.allies || []) if (alive(e)) drop(e); for (const e of D.foes) if (!e.dead && world.entities.get(e.id) === e) drop(e); live.delete(D.id); }

  /** Идват откъм врага: една дъга пред мястото, вън от сигурната зона, и тръгват право към защитниците. */
  function send(D, who) {
    const list = D.o.waves[D.wave].flatMap(([mob, n]) => new Array(n).fill(mob)), extra = Math.min(6, Math.floor((who.length - 1) * 0.7));
    for (let i = 0; i < extra; i++) list.push(D.o.waves[D.wave][0][0]);
    const k = power(list.length, who.length) * (D.o.lek ?? 1), top = Math.round(who.reduce((s, p) => s + p.level, 0) / who.length); let i = 0;
    for (const id of list) {
      const def = MOBS[id]; let at = null; // нивото слиза и под обичайното за вида: стар герой със започната отбрана среща враг по силите си
      for (let j = 0; j < 40 && !at; j++) { const a = (D.o.dir || 0) + between(-0.3, 0.3), r = between(...DEFEND.from), x = D.c.x + Math.sin(a) * r, z = D.c.z + Math.cos(a) * r; if (isWalkable(x, z) && !inSafeZone(x, z)) at = { x, z }; }
      if (!at) continue;
      const m = make(def, Math.max(1, Math.min(top, def.level[1])), at.x, at.z), q = def.elite ? Math.min(1, k * 0.42) : k;
      m.hp = m.maxHp = Math.max(1, Math.round(m.maxHp * q)); m.stats.power *= q; m.stats.weapon.damage = m.stats.weapon.damage.map((v) => v * q);
      m.spawn = { x: D.c.x, z: D.c.z }; m.expires = world.now + 240000; m.siege = D.id; m.xpRate = D.o.xp ?? 1; roamers.add(m); world.add(m); D.foes.push(m);
      const p = who[i++ % who.length]; m.yaw = yawTo(m, p); m.threat.set(p.id, 1); engage(m, p, true);
    }
  }
  /** Няколко пъти в секунда. */
  function tick() {
    home();
    for (const D of [...live.values()]) {
      const who = team(D); if (who.length) D.seen = world.now;
      else if (world.now - D.seen > DEFEND.lost) { stop(D); continue; }
      if (D.fighting) {
        const left = D.foes.filter((e) => !e.dead && world.entities.get(e.id) === e);
        for (const e of left) if (who.length && e.state !== 'chase') { const p = who.reduce((a, b) => (dist2d(b, e) < dist2d(a, e) ? b : a)); if (combat.canAttack(e, p)) { e.state = 'idle'; e.threat.set(p.id, 1); engage(e, p, true); } }
        lead(D, who, left); voin(D, who, left); if (left.length) continue;
        D.fighting = false; D.foes = []; D.next = world.now + DEFEND.rest; D.wave++;
        world.defendDone?.(who, D);
        if (!team(D).length) { for (const e of D.allies || []) if (alive(e)) e.expires = world.now + (D.o.sled ?? (D.o.gosti ? GOSTI : 8000)); guests(D, who); live.delete(D.id); continue; }
        D.wave = Math.min(D.wave, D.o.waves.length - 1);
      } else if (who.length && world.now >= D.next) { D.fighting = true; world.defendNote?.(who, 'wave', D); send(D, who); help(D, who); if (!D.foes.length) { D.fighting = false; D.next = world.now + DEFEND.rest; } }
    }
  }
  return { start, stop, tick, live };
}
