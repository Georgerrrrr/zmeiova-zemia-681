// Изиграване на гръбнака (първите 30 минути) в истинския свят: един герой с обикновени ръце върви, бие се, качва се, пази огъня. Без пренасяне и без чужда помощ.
import { createGame } from '../server/game/game.js';
import { abilityFor } from '../shared/formulas.js';
import { ABILITIES, AURAS, CLASSES, ITEMS, NPCS, QUESTS } from '../shared/data/index.js';
import * as W from '../shared/world.js';
import { buildPathfinder } from '../server/game/ai-path.js';
import { FALLEN, GNEZDO, spineZ } from '../shared/rebra.js';
import { LYUSPI, OGAN, OGNISHTA, PATEKA as PATEKA_, SARTSE, sartse, tiho } from '../shared/nachalo.js';

const { POIS, isWalkable, footAt, waterAt } = W, PF = buildPathfinder({ ...W });
export const CLASS = ['warrior', 'ranger', 'priest', 'mage', 'rogue', 'berserker'], PASS = 'tri-dumi-tuk1';
const RANGED = new Set(['mage', 'priest', 'ranger']), LOAD = 6000, TALK = 6000; // светът се зарежда; четене на прозорец
export const NAMES = { warrior: 'Кубрат', ranger: 'Радой', priest: 'Росица', mage: 'Велизар', rogue: 'Звезда', berserker: 'Огнян' };
export function make(json = null, clock = { t: 1_700_000_000_000 }, more = {}) {
  const store = { json, load() { return this.json && JSON.parse(this.json); }, save(d) { this.json = JSON.stringify(d); }, hash: (p) => 'h:' + p, verify: (p, s) => s === 'h:' + p }, game = createGame({ storage: store, now: () => clock.t, ...more });
  const w = { store, game, world: game.world, clock, run(ms, each) { for (let i = 0; i < ms; i += 50) { clock.t += 50; each?.(); game.tick(); } },
    join(user, classId, { race = 'slav', name = NAMES[classId], old = false } = {}) {
      const log = [], conn = game.connect((o) => log.push(JSON.parse(JSON.stringify(o))), { ip: user, close() {} }), last = (t) => log.findLast((m) => m.t === t);
      conn.receive({ t: 'auth', mode: old ? 'login' : 'register', user, pass: PASS }); if (!old) conn.receive({ t: 'createChar', name, race, classId, look: { sex: 'm' } });
      const id = (last('chars') || last('authOk')).chars[0].id; conn.receive({ t: 'enter', charId: id }); const p = [...game.world.players.values()].find((x) => x.charId === id);
      return { p, log, last, conn, send: (m) => conn.receive(m), scenes: () => log.filter((m) => m.t === 'ev').flatMap((m) => m.list).filter((e) => e.k === 'scena').map((e) => e.id) };
    } };
  return w;
}
/** Един играч: step() решава какво да прави през следващите 50 ms. */
export function bot(w, c, classId) {
  const { world } = w, { p } = c, t0 = world.now, far = RANGED.has(classId), M = { deaths: 0, hit: 0, egg: 0, baby: 0, end: 0 }, kit = CLASSES[classId].abilities.map((id) => abilityFor(ABILITIES[id], p.talents));
  let side = 1, react = 0, drank = 0, wait = t0 + LOAD, moved = 0, ate = 0;
  const put = (x, z) => { p.x = x; p.z = z; p.y = Math.max(footAt(x, z, p.y + 0.6), waterAt(x, z) - 1.6); p.anim = 'run'; };
  const go = (x, z) => { const d = Math.hypot(x - p.x, z - p.z); if (d < 0.7) return true; const s = Math.min(d, 5.2 * 0.05 * world.combat.modsOf(p).speed), a0 = Math.atan2(x - p.x, z - p.z); for (const k of [0, 0.7, 1.4, 2.1, -0.7, -1.4]) { const nx = p.x + Math.sin(a0 + k * side) * s, nz = p.z + Math.cos(a0 + k * side) * s; if (!isWalkable(nx, nz)) continue; if (k < 0) side = -side; p.yaw = a0; put(nx, nz); break; } return false; };
  let way = null; /** Дълъг път: през порти и край юрти. */
  const walk = (x, z) => {
    if (Math.hypot(x - p.x, z - p.z) < 1.2) return true;
    if (!way || Math.hypot(way.x - x, way.z - z) > 2 || world.now > way.until) { const job = PF.find({ x: p.x, z: p.z }, { x, z, r: 1.2 }); while (job.status === 'run') job.step(5000); way = { x, z, i: 0, pts: job.points || [], until: world.now + 15000 }; }
    while (way.i < way.pts.length && Math.hypot(way.pts[way.i].x - p.x, way.pts[way.i].z - p.z) < 0.8) way.i++;
    const n = way.pts[way.i] || { x, z }; direct(n.x, n.z); return false;
  };
  const eat = (food) => { const i = p.inventory.findIndex((s) => s && (food ? ITEMS[s.item].food : s.item.startsWith('potion_heal'))); if (i >= 0) c.send({ t: 'use', inv: i }); };
  const foes = () => [...world.entities.values()].filter((e) => e.kind === 'mob' && !e.dead && !e.escort && e.owner == null && (e.siege || e.target === p.id) && Math.hypot(e.x - p.x, e.z - p.z) < 60).sort((a, b) => (b.target === p.id) - (a.target === p.id) || Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
  function fight(m) {
    const t = world.now, mods = world.combat.modsOf(p), d = Math.hypot(m.x - p.x, m.z - p.z); p.yaw = Math.atan2(m.x - p.x, m.z - p.z); p.anim = 'idle'; if (!p.attacking) world.combat.setAttack(p, true, m); else p.target = m.id;
    if (m.cast && ABILITIES[m.cast.ability]?.area && d < 7 && !p.cast) return go(p.x - (m.x - p.x), p.z - (m.z - p.z));
    if (!mods.stunned && !mods.rooted && !p.cast && d > (far ? 22 : 2.4)) go(m.x, m.z); if (p.hp < p.maxHp * 0.35 && t > drank + 1500) { drank = t; eat(false); }
    if (mods.stunned || p.cast || t < p.gcdUntil || t < react) return; react = t + 350; const hurt = p.hp / p.maxHp;
    const a = kit.filter((a) => a.level <= p.level).sort((a, b) => b.level - a.level).find((a) => { if (a.cost > p.res || p.cooldowns[a.id] > t) return false; const f = a.effects, au = AURAS[f[0].aura]; if (au?.stealth || f.some((e) => e.kind === 'taunt') || f.some((e) => e.kind === 'charge') && d < 5) return false; if (a.target === 'ally' || a.target === 'self') { if (f[0].kind === 'heal') return hurt < 0.45; if (au?.tick?.heal || au?.mods?.damageTaken < 1 && !au.mods.damageDealt) return hurt < 0.65; if (f.some((e) => e.kind === 'blink')) return d < 4; return a.area || d < 18; } return a.area?.center !== 'caster' || d <= Math.min(a.area.radius, 20); });
    if (a) world.combat.cast(p, a.id, a.target === 'ally' ? p.id : m.id);
  }
  const npc = (id) => [...world.entities.values()].find((e) => e.npc === id), dist = (o) => Math.hypot(o.x - p.x, o.z - p.z);
  const talk = (id, then) => { const e = npc(id);     if (dist(e) > 3) return walk(e.x, e.z + 1.5); if (wait < world.now) { c.send({ t: 'interact', id: e.id }); then?.(); wait = world.now + TALK; } };
  // по косата и падналото ребро: x на стана + отместване
  const O = POIS.ongal, HEAD = [[O.x + 142, spineZ(O.x + 142)]], ALONG = []; for (let x = O.x + 147; x <= FALLEN.x; x += 5) ALONG.push([x, spineZ(x)]); ALONG.push([FALLEN.x, FALLEN.z + 1.2]);
  const direct = (x, z) => { const d = Math.hypot(x - p.x, z - p.z); if (d < 0.8) return true; const s = Math.min(d, (p.put?.k === 'kopie' && tiho(p) && !p.runs ? 2.4 : 4.5) * 0.05 * world.combat.modsOf(p).speed); p.yaw = Math.atan2(x - p.x, z - p.z); put(p.x + (x - p.x) / d * s, p.z + (z - p.z) / d * s); return false; };
  let dash = 0, trail = null; const follow = (pts, key = pts) => { if (!trail || trail.key !== key) { trail = { key, pts, i: pts.reduce((b, q, i) => (Math.hypot(q[0] - p.x, q[1] - p.z) < Math.hypot(pts[b][0] - p.x, pts[b][1] - p.z) ? i : b), 0) }; } pts = trail.pts; while (trail.i < pts.length && direct(...pts[trail.i])) trail.i++; return trail.i >= pts.length; };
  const UP = [...ALONG, [FALLEN.x1, FALLEN.z1], [GNEZDO.x, GNEZDO.z]], DOWN = [...UP].reverse().concat(HEAD, [[O.x + 132, HEAD[0][1]]]), onBones = () => p.x > O.x + (trail ? 134 : 140.5) && Math.abs(p.z - O.z + 12) < 45;
  function step() {
    if (!M.hit && p.damageDone) M.hit = world.now - t0; const q = (id) => p.quests.active.find((a) => a.id === id);
    if (p.dead) { if (!p.wasDown) { p.wasDown = true; M.deaths++; } c.send({ t: 'respawn' }); if (!p.dead) p.wasDown = false; trail = null; return; }
    if (world.now < t0 + LOAD) return; if (!moved) { moved = 1; p.loading = 0; }
    if (!M.egg && p.yaytse) M.egg = world.now - t0; if (!M.baby && p.zmeyche) { M.baby = world.now - t0; M.souls = [...world.entities.values()].filter((e) => (e.mob === 'n_stan' || e.mob === 'n_konnik') && !e.dead && Math.hypot(e.x - OGAN.x, e.z - OGAN.z) < 20).length; } if (!M.end && p.quests.done.includes('q_n_polet')) { M.end = world.now - t0; return; }
    if (p.ride) return; const m = foes()[0], near = m && dist(m);
    if (m && (m.target === p.id && !onBones() || near < (far ? 28 : 14))) { if (!M.hit && near < (far ? 24 : 3.2)) M.hit = world.now - t0; return fight(m); }
    if (p.hp < p.maxHp * 0.7 && p.combatUntil <= world.now) { if (world.now > ate) { ate = world.now + 20000; eat(true); } if (p.hp < p.maxHp * 0.5) return; }
    if (q('q_n_rog')) return q('q_n_rog').ready ? talk('ohsun', () => c.send({ t: 'quest', op: 'complete', id: 'q_n_rog', pick: 0 })) : walk(POIS.ongal_val.x + 1, POIS.ongal_val.z - 4);
    if (p.inventory.some((s) => s?.item.startsWith('on_') && ITEMS[s.item].slot === 'weapon')) c.send({ t: 'equip', inv: p.inventory.findIndex((s) => s?.item.startsWith('on_')) });
    const a = q('q_n_senkya'); if (a) { const c = LYUSPI[a.progress[0]]; return c ? walk(c.x, c.z) : walk(PATEKA_.x, PATEKA_.z); }
    const h = q('q_n_sartse'); if (h) { if (!M.ribs) M.ribs = world.now - t0; const n = h.progress[0], c = SARTSE.stops[n], u = sartse(world.now); if (!onBones() && p.x < O.x + 140) return walk(...HEAD[0]); if (!u.lit) dash = 0; else if (u.left > 2900) dash = n + 1; const go = dash === n + 1 || p.x > c.x + 2.8, to = go ? SARTSE.stops[n + 1] : c; return follow(p.x < to.x ? ALONG.filter((v) => v[0] <= to.x).concat([[to.x, to.z]]) : [[to.x, to.z]], to.x); }
    if (q('q_n_kopie') || q('q_n_gnezdo') || q('q_n_dar') && !q('q_n_dar').progress[1]) { if (!M.nest) M.nest = world.now - t0; return onBones() ? follow(UP) : walk(...HEAD[0]); }
    const g = q('q_n_ogan'); if (g && !g.progress[0] && onBones() && p.x < O.x + 149) { trail = null; return void direct(OGNISHTA[0].x, OGNISHTA[0].z); }
    if (onBones() && !(g?.progress[0] === 1)) return follow(DOWN); trail = null;
    if (g && g.progress[0] < 2) { const c = OGNISHTA[g.progress[0]]; return walk(c.x, c.z); } if (g && !M.fire) M.fire = world.now - t0;
    if (q('q_n_ime') && M.baby && !p.zmeyche.name) c.send({ t: 'zmeyche', op: 'name', name: 'Искра' });
    if (q('q_n_polet') && !p.zmeyche.name && world.now - p.awake > 12000) c.send({ t: 'zmeyche', op: 'name', name: 'Искра' });
    if (q('q_n_ogan') || q('q_n_ime') || q('q_n_polet')) return walk(OGAN.x + 2, OGAN.z + 2);
    if (!M.end && world.now > wait) talk('ohsun', () => c.send({ t: 'quest', op: 'accept', id: 'q_n_senkya' }));
  }
  return { p, M, step, get done() { return !!M.end; } };
}
/** Сам герой от раждането до края на полета. */
export function spineRun(classId, seed, max = 30 * 60e3) {
  let r = seed * 7919 + 1; const rnd = Math.random; Math.random = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
  try { const w = make(), c = w.join('igrach' + seed, classId), b = bot(w, c, classId), t0 = w.clock.t; while (!b.done && w.clock.t - t0 < max) w.run(50, b.step);
    const s = (v) => Math.round(v / 1000); return { hit: s(b.M.hit), ribs: s(b.M.ribs), nest: s(b.M.nest), egg: s(b.M.egg), fire: s(b.M.fire), baby: s(b.M.baby), end: s(b.M.end), deaths: b.M.deaths, level: b.p.level, xp: b.p.xp, at: b.p.quests.active.map((a) => a.id + ':' + a.progress).join(), scenes: c.scenes().length, souls: b.M.souls };
  } finally { Math.random = rnd; }
}
