// Тестови играчи за симулация. Пуска ги само админ (admin.js, op „bots“). Всеки праща същите съобщения като истински човек, затова важат същите правила.
// Правят мисии и вдигат нива, ловуват, берат, обикалят из града, играят хоро, приемат покана за дружина и двубой. Не се записват и си тръгват, щом няма админ в света.
import { CLASSES, ITEMS, MOBS, NPCS, QUESTS, RACES, ABILITIES, AURAS, TALENTS } from '../../shared/data/index.js';
import { NODE_TYPES, RESOURCE_NODES, heightAt, isWalkable, roadDist, slopeAt, waterAt } from '../../shared/world.js';
import { POIS_, CITIES_ } from './refs.js';
import { abilityFor } from '../../shared/formulas.js';
import { SPEED } from '../../shared/constants.js';
import { randomName } from '../../shared/names.js';
import { buildPathfinder } from './ai-path.js';
import { bestGear, worth } from './admin.js';
import { fromSave } from './accounts.js';

export const BOT_USER = 'igrach:', BOTS_MAX = 100;
const FAR = new Set(['mage', 'priest', 'ranger']), LONELY_MS = 120e3, HAIR = ['#2f2119', '#c79a52', '#8c3b1f', '#3b281c', '#6a4a30'];
const pick = (l) => l[Math.floor(Math.random() * l.length)], between = (a, b) => a + Math.random() * (b - a), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function installBots(G) {
  const { world } = G, bots = new Set(), claimed = new Map(), P = buildPathfinder({ isWalkable, slopeAt, roadDist });
  let serial = 1, lonely = 0;
  const say = (b, m) => b.conn.receive(m), left = (b) => b.p.inventory.filter((s) => !s).length;

  // ---------- влизане и излизане ----------
  function join(level, near) {
    const sex = pick(['m', 'f']), race = pick(Object.keys(RACES)); let name = ''; for (let i = 0; i < 40 && (!name || G.names.has(name.toLowerCase())); i++) name = randomName(race, sex);
    if (!name || G.names.has(name.toLowerCase())) return null;
    const acc = { key: BOT_USER + serial++, chars: [] }, c = G.newChar(acc, { name, race, classId: pick(Object.keys(CLASSES)), look: { sex, hair: 1 + Math.floor(Math.random() * 5), beard: sex === 'm' ? Math.floor(Math.random() * 4) : 0, hairColor: pick(HAIR), skin: '#e3b48f' } });
    const at = G.findSpot(near.x + between(-18, 18), near.z + between(-18, 18)); Object.assign(c, { x: at.x, y: at.y, z: at.z, level });
    if (level > 1) { c.quests.done = Object.values(QUESTS).filter((q) => q.level < level).map((q) => q.id); for (const [k, it] of Object.entries(bestGear(c.classId, level))) c.equipment[k] = { item: it.id }; }
    G.chars.set(c.id, c); G.names.set(name.toLowerCase(), c.id);
    const b = { conn: null, p: null, plan: null, path: null, job: null, goal: null, think: 0, avoid: new Map(), react: 0, drank: 0, ate: 0, side: 1, stuck: 0, mark: null, asked: 0, falls: 0, tally: { quests: 0, kills: 0, horo: 0 } };
    b.conn = G.connect(() => {}, { ip: BOT_USER }); G.enterWorld(b.conn.session, { ...fromSave(c), bot: true }); b.p = b.conn.session.player; b.p.hp = b.p.maxHp; bots.add(b); return b;
  }
  function gone(b) {
    const p = b.p; bots.delete(b); release(b); p.combatUntil = 0; say(b, { t: 'party', op: 'leave' }); b.conn.close();
    G.chars.delete(p.charId); G.names.delete(p.name.toLowerCase());
  }
  /** Колко да са в света: прибавя или маха, докато станат толкова. */
  G.botsSet = (n, p) => {
    n = Math.max(0, Math.min(BOTS_MAX, n)); const city = CITIES_.reduce((a, c) => (dist(c, p) < dist(a, p) ? c : a)), base = city.id === 'ongal' ? 1 : Math.max(1, city.level || 1); lonely = 0;
    while (bots.size > n) gone([...bots].at(-1));
    for (let i = bots.size; i < n; i++) if (!join(Math.max(1, base + Math.floor(between(0, base > 1 ? 3 : 1))), city)) break;
    return bots.size;
  };
  G.bots = bots;

  // ---------- ходене ----------
  const release = (b) => { for (const [k, v] of claimed) if (v === b) claimed.delete(k); };
  const stop = (b, anim = 'idle') => { const p = b.p; if (p.anim !== anim && !p.ring) say(b, { t: 'move', x: p.x, y: p.y, z: p.z, yaw: p.yaw, anim }); };
  /** Една крачка към точка; край пречка завива леко настрани. */
  function step(b, x, z, dt, back) {
    const p = b.p, mods = world.combat.modsOf(p); if (mods.stunned || mods.rooted) return;
    const d = Math.hypot(x - p.x, z - p.z), s = Math.min(d, SPEED.run * (p.stats.speed || 1) * (mods.speed ?? 1) * dt * 0.97), a0 = Math.atan2(x - p.x, z - p.z); if (s < 0.02) return;
    for (const k of [0, 0.7, 1.4, 2.1, -0.7, -1.4]) {
      const a = a0 + k * b.side, nx = p.x + Math.sin(a) * s, nz = p.z + Math.cos(a) * s; if (!isWalkable(nx, nz)) continue; if (k < 0) b.side = -b.side;
      say(b, { t: 'move', x: nx, y: Math.max(heightAt(nx, nz), waterAt(nx, nz) - 1.25), z: nz, yaw: back ? a + Math.PI : a, anim: 'run' }); return;
    }
  }
  /** Върви до място: близо направо, далеч по намерен път. → true, щом е на r метра. */
  function go(b, to, r, dt) {
    const p = b.p, d = dist(p, to); if (d <= r) { b.path = b.job = b.goal = null; return true; }
    if (d < 14 || !b.goal || Math.hypot(b.goal.x - to.x, b.goal.z - to.z) > Math.max(6, d * 0.2)) {
      if (d < 14 && b.stuck < 2) { b.path = b.job = null; b.goal = null; step(b, to.x, to.z, dt); watch(b, d); return false; }
      b.goal = { x: to.x, z: to.z }; b.path = null; b.job = P.find({ x: p.x, z: p.z }, { x: to.x, z: to.z, r: Math.max(5, r) });
    }
    if (b.job) { for (let i = 0; i < 2 && b.job.status === 'run'; i++) b.job.step(1500); if (b.job.status === 'run') return false; b.path = b.job.points?.length ? [...b.job.points] : null; if (b.job.status !== 'done') { b.job = null; giveUp(b); return false; } b.job = null; }
    const q = b.path?.[0]; if (!q) { step(b, to.x, to.z, dt); watch(b, d); return false; }
    if (Math.hypot(q.x - p.x, q.z - p.z) < 1.6) { b.path.shift(); return false; }
    step(b, q.x, q.z, dt); watch(b, d); return false;
  }
  function watch(b) {
    const p = b.p, t = world.now; if (!b.mark || t - b.mark.t > 6000) { b.mark = { x: p.x, z: p.z, t }; return; }
    if (t - b.mark.t < 2500) return; const moved = dist(p, b.mark); b.mark = { x: p.x, z: p.z, t };
    if (moved > 2) { b.stuck = 0; return; } b.stuck++; b.path = b.goal = b.job = null; b.side = -b.side; if (b.stuck > 4) giveUp(b);
  }
  /** Не става: за десет минути забравя тази работа и се хваща с друга. */
  function giveUp(b) { if (b.plan?.key) b.avoid.set(b.plan.key, world.now + 600e3); b.plan = null; b.stuck = 0; b.path = b.job = b.goal = null; release(b); }

  // ---------- бой ----------
  const kitOf = (p) => [...CLASSES[p.classId].abilities, ...Object.keys(p.talents).map((t) => TALENTS[t]?.grants).filter(Boolean)].map((id) => abilityFor(ABILITIES[id], p.talents)).filter((a) => a.level <= p.level).sort((a, b) => b.level - a.level);
  const eat = (b, food) => { const i = b.p.inventory.findIndex((s) => s && (food ? ITEMS[s.item].food : s.item.startsWith('potion_heal')) && (ITEMS[s.item].level || 1) <= b.p.level); if (i >= 0) say(b, { t: 'use', inv: i }); };
  function fight(b, m, dt) {
    const p = b.p, t = world.now, d = dist(p, m), far = FAR.has(p.classId), mods = world.combat.modsOf(p); b.path = b.goal = b.job = null;
    if (p.target !== m.id) say(b, { t: 'target', id: m.id }); if (!p.attacking) say(b, { t: 'attack', on: true });
    if (m.cast && ABILITIES[m.cast.ability]?.area && d < 7 && !p.cast) return step(b, p.x * 2 - m.x, p.z * 2 - m.z, dt, true); // от знака на земята се бяга
    if (!p.cast && d > (far ? 20 : 2.4)) step(b, m.x, m.z, dt); else say(b, { t: 'move', x: p.x, y: p.y, z: p.z, yaw: Math.atan2(m.x - p.x, m.z - p.z), anim: 'idle' });
    if (p.hp < p.maxHp * 0.35 && t > b.drank) { b.drank = t + 1500; eat(b); }
    if (mods.stunned || p.cast || t < p.gcdUntil || t < b.react) return; b.react = t + between(250, 600); const hurt = p.hp / p.maxHp;
    const a = kitOf(p).find((q) => {
      if (q.cost > p.res || p.cooldowns[q.id] > t) return false; const f = q.effects, au = AURAS[f[0].aura]; if (au?.stealth || f.some((e) => e.kind === 'taunt') || f.some((e) => e.kind === 'charge') && d < 5) return false;
      if (q.target === 'ally' || q.target === 'self') { if (f[0].kind === 'heal') return hurt < 0.45; if (au?.tick?.heal || au?.mods?.damageTaken < 1 && !au.mods.damageDealt) return hurt < 0.65; if (f.some((e) => e.kind === 'blink')) return d < 4; if (!q.area) return d < 18; }
      return !(q.area?.center === 'caster') || d <= Math.min(q.area.radius, 20);
    }); if (a) say(b, { t: 'cast', ability: a.id, tgt: a.target === 'ally' ? p.id : m.id });
  }
  const live = (m) => m && !m.dead && world.entities.get(m.id) === m;
  /** Кой напада него или другаря му. */
  const attacker = (b, mates) => { let best = null, bd = 30; for (const e of world.nearby(b.p.x, b.p.z, 30, (e) => e.kind === 'mob' && !e.dead && !e.escort && e.target)) if ((e.target === b.p.id || mates?.some((q) => q.id === e.target)) && dist(e, b.p) < bd && world.combat.canAttack(b.p, e)) { best = e; bd = dist(e, b.p); } return best; };
  /** Най-близкият жив от вида, който друг тестов играч не е набелязал. */
  function prey(b, id) { let best = null, bd = Infinity; for (const s of world.ai.slots) { const e = s.def.id === id && s.e; if (!live(e) || claimed.has(e.id) && claimed.get(e.id) !== b) continue; const d = dist(e, b.p) + (e.target && e.target !== b.p.id ? 60 : 0); if (d < bd) { bd = d; best = e; } } return bd < 900 ? best : null; }
  function hunt(b, id, dt) {
    const pl = b.plan; if (!live(pl.foe)) { if (pl.foe?.dead && G.hasLoot(b.p, pl.foe)) { if (go(b, pl.foe, 2.5, dt)) { say(b, { t: 'lootTake', id: pl.foe.id, i: 'all' }); b.tally.kills++; pl.foe = null; tidy(b); } return true; } release(b); pl.foe = prey(b, id); if (!pl.foe) return false; claimed.set(pl.foe.id, b); }
    if (b.p.hp < b.p.maxHp * 0.6 && b.p.combatUntil <= world.now) { rest(b); return true; }
    if (dist(b.p, pl.foe) < (FAR.has(b.p.classId) ? 21 : 9)) fight(b, pl.foe, dt); else go(b, pl.foe, 5, dt); return true;
  }
  function rest(b) { stop(b, 'sit'); if (world.now > b.ate) { b.ate = world.now + 15000; eat(b, true); } if (b.p.hp < b.p.maxHp * 0.6) b.resting = world.now + 1500; }

  // ---------- вещи ----------
  function tidy(b) {
    const p = b.p; p.inventory.forEach((s, i) => { const it = s && ITEMS[s.item]; if (!it?.slot || (it.level || 1) > p.level || it.classes && !it.classes.includes(p.classId) || it.weapon && it.slot === 'weapon' && !CLASSES[p.classId].weapons.includes(it.weapon.kind)) return; const now = p.equipment[it.slot]; if (Object.hasOwn(p.equipment, it.slot) && worth(it) > (now ? worth(ITEMS[now.item]) : 0)) say(b, { t: 'equip', inv: i }); });
    if (G.talentPoints(p) > 0) for (const t of Object.values(TALENTS)) if (t.classId === p.classId) { const n = G.talentPoints(p); if (n <= 0) break; say(b, { t: 'talent', id: t.id }); if (G.talentPoints(p) < n) break; }
    if (left(b) < 4) { const need = new Set(p.quests.active.flatMap((a) => QUESTS[a.id].objectives.map((o) => o.item))); p.inventory.forEach((s, i) => { const it = s && ITEMS[s.item]; if (it && !need.has(s.item) && !it.food && it.type !== 'potion' && !it.tool && left(b) < 12) { p.gold += (it.value || 0) * s.qty; p.inventory[i] = null; } }); G.invChanged(p); } // все едно е продал излишното
  }

  // ---------- мисии ----------
  const shy = (b, k) => (b.avoid.get(k) || 0) > world.now, npc = (id) => G.npcByDef.get(id);
  function nextQuest(b) {
    const p = b.p, a = p.quests.active.find((q) => q.ready && !shy(b, q.id)) || p.quests.active.find((q) => !shy(b, q.id)); if (a) return a.id;
    let best = null, bd = 1100; for (const id in NPCS) { const e = npc(id); if (!e || dist(e, p) >= bd) continue; const q = G.offersOf(p, id).find((x) => !shy(b, x)); if (q) { best = q; bd = dist(e, p); } } return best;
  }
  function source(item) { // откъде се взима: звяр, който го пуска често, или нещо за бране с ръце
    const m = Object.values(MOBS).filter((d) => !d.elite && !d.boss && d.count).map((d) => [d.id, d.loot?.filter((l) => l.item === item).reduce((n, l) => n + l.chance, 0) || 0]).filter((x) => x[1] >= 0.3); return new Set(m.map((x) => x[0]));
  }
  const nodeFor = (b, o) => { let best = null, bd = 420; for (const n of RESOURCE_NODES) { if (n.type !== o.node && (o.node || NODE_TYPES[n.type].tool || !NODE_TYPES[n.type].drops.some((d) => d.item === o.item)) || G.down.has(n.id) || claimed.has('n' + n.id) && claimed.get('n' + n.id) !== b || shy(b, 'n' + n.id)) continue; const d = dist(n, b.p); if (d < bd) { bd = d; best = n; } } return best; };
  function gather(b, o, dt) {
    const pl = b.plan, p = b.p; if (p.pick) return true; if (!pl.node || G.down.has(pl.node.id)) { release(b); pl.node = nodeFor(b, o); if (!pl.node) return false; claimed.set('n' + pl.node.id, b); pl.tries = 0; }
    if (go(b, pl.node, 2.6, dt)) { stop(b); say(b, { t: 'gather', node: pl.node.id }); if (!p.pick && ++pl.tries > 40) { b.avoid.set('n' + pl.node.id, world.now + 600e3); pl.node = null; } } return true;
  }
  function quest(b, dt) {
    const p = b.p, q = QUESTS[b.plan.key], a = p.quests.active.find((x) => x.id === q.id);
    if (!a) { const e = npc(q.giver); if (go(b, e, 3, dt)) { stop(b); if (pause(b, 2, 5)) return; say(b, { t: 'quest', op: 'accept', id: q.id }); if (!p.quests.active.some((x) => x.id === q.id)) giveUp(b); } return; }
    if (a.ready) { const e = npc(q.turnIn); if (go(b, e, 3, dt)) { stop(b); if (pause(b, 2, 5)) return; say(b, { t: 'quest', op: 'complete', id: q.id, pick: 0 }); if (p.quests.done.includes(q.id)) { b.tally.quests++; b.falls = 0; tidy(b); b.plan = null; } else giveUp(b); } return; }
    const i = q.objectives.findIndex((o, k) => a.progress[k] < (o.count || 1)), o = q.objectives[i], sig = i + '/' + a.progress.join(); if (b.plan.sig !== sig) { b.plan.sig = sig; b.plan.at = world.now; } else if (world.now - b.plan.at > 240e3) return giveUp(b);
    if (o.kind === 'kill') { if (!hunt(b, o.mob, dt)) wait(b, dt); }
    else if (o.kind === 'collect') { const src = o.node ? new Set() : source(o.item); if (src.size && !b.plan.node) { const id = b.plan.foe?.mob || [...src].map((m) => [m, prey(b, m)]).filter((x) => x[1] && x[1].level <= p.level + 2).sort((x, y) => dist(x[1], p) - dist(y[1], p))[0]?.[0]; if (id && hunt(b, id, dt)) return; } if (!gather(b, o, dt)) giveUp(b); }
    else if (o.kind === 'visit' || o.kind === 'defend') { const c = POIS_[o.poi]; const foe = attacker(b) || o.kind === 'defend' && [...world.nearby(p.x, p.z, 40, (e) => e.siege && !e.dead)][0]; if (foe) return fight(b, foe, dt); if (go(b, c, Math.min(6, c.radius * 0.6), dt)) stop(b); }
    else if (o.kind === 'talk') { const e = npc(o.npc); if (go(b, e, 3, dt)) { stop(b); if (!pause(b, 1, 3)) say(b, { t: 'interact', id: e.id }); } }
    else if (o.kind === 'escort') { const e = [...world.entities.values()].find((x) => x.escort === q.id && x.owner === p.id && !x.dead); if (e) { if (go(b, e, 3.5, dt)) stop(b); } else if (go(b, npc(q.giver), 3, dt)) say(b, { t: 'quest', op: 'escort', id: q.id }); }
  }
  const pause = (b, lo, hi) => { const pl = b.plan; if (!pl.pause) pl.pause = world.now + between(lo, hi) * 1000; if (world.now < pl.pause) return true; pl.pause = 0; return false; };
  /** Всички от вида са избити: разхожда се наблизо, докато се върнат. */
  function wait(b, dt) { const pl = b.plan; if (!pl.spot || go(b, pl.spot, 2, dt) && !pause(b, 3, 8)) { const s = world.ai.slots.filter((q) => q.def.id === QUESTS[pl.key].objectives.find((o) => o.mob)?.mob), q = s.length ? pick(s) : b.p; pl.spot = G.findSpot(q.x, q.z); } else if (dist(b.p, pl.spot) < 2.2) stop(b); }

  // ---------- град ----------
  const cityOf = (p) => CITIES_.reduce((a, c) => (dist(c, p) < dist(a, p) ? c : a));
  function town(b, dt) {
    const pl = b.plan, p = b.p; if (!pl.to) { const c = cityOf(p), folk = Object.values(NPCS).filter((n) => n.city === c.id).map((n) => npc(n.id)).filter(Boolean), e = Math.random() < 0.7 && folk.length ? pick(folk) : null, at = e ? { x: e.x + Math.sin(e.yaw || 0) * 2.4 + between(-1, 1), z: e.z + Math.cos(e.yaw || 0) * 2.4 + between(-1, 1) } : { x: c.x + between(-0.6, 0.6) * c.radius, z: c.z + between(-0.6, 0.6) * c.radius }; pl.to = isWalkable(at.x, at.z) ? at : G.findSpot(at.x, at.z); pl.e = e; pl.pause = 0; pl.did = false; }
    if (!go(b, pl.to, 1.2, dt)) return; if (!pl.did) { pl.did = true; if (pl.e) p.yaw = Math.atan2(pl.e.x - p.x, pl.e.z - p.z); stop(b); say(b, { t: 'emote', id: pick(['wave', 'bow', 'sit', 'cheer', 'sit']) }); if (pl.e) say(b, { t: 'interact', id: pl.e.id }); }
    if (!pause(b, 5, 16)) { pl.to = null; if (--pl.n <= 0) b.plan = null; }
  }
  function horo(b, dt) {
    const pl = b.plan, p = b.p; if (p.ring) { if (world.now > pl.until) { pl.done = true; say(b, { t: 'emote', id: 'cheer' }); b.plan = null; } return; }
    if (pl.done || pl.until && world.now > pl.until) { b.plan = null; return; }
    if (!pl.to) { const c = cityOf(p); let d = null; for (const q of world.players.values()) if (q.ring && dist(q, c) < c.radius && (!d || dist(q, p) < dist(d, p))) d = q; const R = d?.ring; pl.to = R && !R.still ? { x: R.x, z: R.z, r: R.r + 4 } : { ...G.findSpot(c.x, c.z), r: 2 }; }
    if (go(b, pl.to, pl.to.r, dt)) { stop(b); pl.until ||= world.now + between(65, 150) * 1000; if (p.combatUntil <= world.now) { say(b, { t: 'emote', id: 'dance' }); if (p.ring) b.tally.horo++; else if (++pl.miss > 20) b.plan = null; } }
  }
  function choose(b) {
    const r = Math.random(), q = nextQuest(b), inTown = dist(b.p, cityOf(b.p)) < cityOf(b.p).radius * 1.3; release(b); b.stuck = 0; b.path = b.goal = b.job = null;
    const free = inTown ? r < 0.2 ? 'horo' : r < 0.45 ? 'town' : null : null;
    b.plan = free === 'horo' ? { kind: 'horo', miss: 0 } : free === 'town' || !q ? { kind: 'town', n: 1 + Math.floor(Math.random() * 3) } : { kind: 'quest', key: q };
  }

  // ---------- с хора ----------
  const human = (p) => p && !p.bot && !p.linger;
  /** В дружина с човек: върви след него, бие каквото бие той, хваща се до него на хорото. */
  function follow(b, boss, mates, dt) {
    const p = b.p, t = boss.target && world.entities.get(boss.target), foe = attacker(b, mates) || boss.attacking && live(t) && t !== p && !world.sameParty(p, t) && dist(t, p) < 45 && world.combat.canAttack(p, t) && t;
    if (foe && dist(p, boss) < 60) return fight(b, foe, dt); if (p.attacking) say(b, { t: 'attack', on: false });
    if (boss.ring) { if (p.ring) return; if (go(b, boss.ring, boss.ring.r + 4, dt)) { stop(b); if (world.now > (b.danceAt || 0)) { b.danceAt = world.now + 1500; say(b, { t: 'emote', id: 'dance' }); } } return; }
    const near = 3.5 + (Number(p.id.replace(/\D/g, '')) % 4) * 0.9; if (dist(p, boss) > near + (p.anim === 'run' ? 0 : 2.5)) go(b, boss, near, dt); else { stop(b); if (p.hp < p.maxHp * 0.6 && p.combatUntil <= world.now) { if (world.now > b.ate) { b.ate = world.now + 15000; eat(b, true); } } }
  }

  function act(b, dt) {
    const p = b.p, t = world.now; if (p.sync) say(b, { t: 'move', x: p.x, y: p.y, z: p.z, yaw: p.yaw, anim: 'idle' });
    if (p.dead) { release(b); if (t - (p.diedAt || 0) > 5000) { say(b, { t: 'respawn' }); if (b.plan?.kind === 'quest' && ++b.falls > 2) { b.falls = 0; giveUp(b); } b.path = b.goal = b.job = null; if (b.plan) b.plan.foe = null; } return; }
    if (p.ride) return;
    if (p.invite || p.duelAsk) { b.asked ||= t + between(900, 2200); if (t > b.asked) { b.asked = 0; if (p.invite) { if (p.party) say(b, { t: 'party', op: 'leave' }); say(b, { t: 'party', op: 'accept' }); } if (p.duelAsk) { say(b, { t: 'emote', id: 'bow' }); say(b, { t: 'duel', op: 'yes' }); } } if (p.duelAsk) { stop(b); return; } }
    if (p.duel) { const q = p.duel.a === p ? p.duel.b : p.duel.a; if (t >= p.duel.start) fight(b, q, dt); else stop(b); return; }
    const mates = p.party ? [...world.players.values()].filter((q) => q !== p && q.party === p.party) : null, boss = mates?.find(human); if (boss && !boss.dead) { b.plan = null; return follow(b, boss, mates, dt); } if (mates && !boss) say(b, { t: 'party', op: 'leave' });
    const foe = attacker(b); if (foe && foe !== b.plan?.foe) return fight(b, foe, dt); if (!foe && p.attacking && !live(b.plan?.foe)) say(b, { t: 'attack', on: false });
    if (b.resting > t) return; if (b.resting && p.hp < p.maxHp * 0.9 && p.combatUntil <= t) { b.resting = t + 1500; return rest(b); } b.resting = 0;
    if (!b.plan) { if (t < b.think) return; b.think = t + between(500, 2500); choose(b); return; }
    ({ quest, town, horo })[b.plan.kind](b, dt);
  }
  /** На всеки такт се движи половината: по 10 решения в секунда за всеки. */
  G.botsTick = (n) => { let i = 0; for (const b of [...bots]) if ((i++ + n) % 2 === 0) { const dt = Math.min(0.25, (world.now - (b.last || world.now)) / 1000); b.last = world.now; act(b, dt); } };
  /** Веднъж в секунда: забравени без админ в света, си тръгват сами. */
  G.botsWatch = () => { if (!bots.size) return; for (const p of world.players.values()) if (human(p) && (p.session.admin || p.session.owner)) { lonely = 0; return; } lonely ||= world.now; if (world.now - lonely > LONELY_MS) for (const b of [...bots]) gone(b); };
}
