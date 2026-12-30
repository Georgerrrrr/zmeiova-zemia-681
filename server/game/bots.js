// Пробни играчи (админ панел): влизат един по един като истински, разхождат се и си отиват сами. Нямат акаунт и никога не се записват.
import { CLASSES, RACES } from '../../shared/data/index.js';
import { START_CITY } from '../../shared/geo.js';
import { DUNGEON_X } from '../../shared/dungeons.js';
import { isWalkable, heightAt } from '../../shared/world.js';
import { randomName } from '../../shared/names.js';
import { POIS_, EQUIP_SLOTS } from './refs.js';
import { rand, randInt } from './util.js';

export const BOTS_MAX = 50, BOTS_MS = 15 * 60e3;
const JOIN_MS = 1200, HOME_R = 24, STEP_MS = 100, SPEEDS = { walk: 2.2, run: 4.8 }, pick = (a) => a[Math.floor(Math.random() * a.length)];

export function installBots(G, bestGear) {
  const { world } = G, all = new Set(); let queue = 0, joinAt = 0, at = null, stepAt = 0;
  function join() {
    const race = pick(Object.keys(RACES)), classId = pick(Object.keys(CLASSES)), sex = pick(['m', 'f']), opt = RACES[race].look || {}, level = randInt(2, 12), used = new Set([...world.players.values()].map((p) => p.name));
    let name; for (let i = 0; i < 40; i++) { name = randomName(race, sex); if (!used.has(name) && !G.names.has(name.toLowerCase())) break; }
    const hero = G.strayHero({ name, race, classId, look: { sex, hair: randInt(0, 3), beard: sex === 'm' ? randInt(0, 2) : 0, face: randInt(0, 7), ...(opt.hairColors ? { hairColor: pick(opt.hairColors) } : {}), ...(opt.skins ? { skin: pick(opt.skins) } : {}) } }), best = bestGear(classId, level), spot = G.findSpot(at.x, at.z);
    hero.level = level; for (const k of EQUIP_SLOTS) if (best[k]) hero.equipment[k] = { item: best[k].id }; Object.assign(hero, spot);
    const b = { home: { ...at }, goal: null, rest: 0, until: world.now + BOTS_MS, log: { name, race, classId, level, from: world.now, meters: 0, blocked: 0, back: 0, at: [] } }; b.conn = G.connect((o) => { JSON.stringify(o); }, { ip: 'bot', hero: { ...hero, bot: true, god: true }, close: () => { if (all.has(b)) leave(b); } }); // текстът се прави като за истинска връзка, за да е вярно натоварването
    b.p = [...world.players.values()].findLast((p) => p.bot); all.add(b);
  }
  function step(b, dt) {
    const p = b.p; if (p.dead || world.now < b.rest) return;
    if (!b.goal) { const a = rand(0, 6.3), r = rand(4, HOME_R); b.goal = { x: b.home.x + Math.sin(a) * r, z: b.home.z + Math.cos(a) * r }; b.gait = Math.random() < 0.4 ? 'walk' : 'run'; }
    const dx = b.goal.x - p.x, dz = b.goal.z - p.z, d = Math.hypot(dx, dz), n = Math.min(d, SPEEDS[b.gait] * dt), x = p.x + dx / (d || 1) * n, z = p.z + dz / (d || 1) * n;
    if (d >= 0.6 && !isWalkable(x, z)) { b.log.blocked++; mark(b, x, z); }
    const stop = d < 0.6 || !isWalkable(x, z); if (stop) { b.goal = null; if (d < 0.6) b.rest = world.now + rand(500, 6000); }
    b.conn.receive({ t: 'move', x: stop ? p.x : x, y: stop ? p.y : heightAt(x, z), z: stop ? p.z : z, yaw: d < 0.6 ? p.yaw : Math.atan2(dx, dz), anim: stop ? 'idle' : b.gait });
    if (!stop) { if (p.sync || Math.hypot(p.x - x, p.z - z) > 0.05) { b.log.back++; mark(b, x, z); b.goal = null; p.sync = null; } else b.log.meters += n; }
  }
  const mark = (b, x, z) => { if (b.log.at.length < 20) b.log.at.push([Math.round(x), Math.round(z)]); };
  /** Дневник на пробата: колко е вървял, колко пъти пътят му е бил препречен (blocked) или сървърът го е върнал (back) и къде. */
  const leave = (b) => { all.delete(b); const { from, ...l } = b.log; G.onTest?.({ ...l, meters: Math.round(l.meters), seconds: Math.round((world.now - from) / 1000) }); b.conn.close(); };
  /** n нови около героя (в подземие: около началния град); 0 маха всички. Връща колко ще са общо. */
  G.bots = (p, n) => {
    if (!n) { queue = 0; for (const b of [...all]) leave(b); return 0; }
    const c = POIS_[START_CITY]; at = p.dungeon || p.x > DUNGEON_X ? { x: c.x, z: c.z } : { x: p.x, z: p.z }; queue = Math.min(queue + n, BOTS_MAX - all.size); return all.size + queue;
  };
  G.botTick = () => {
    if (queue && world.now >= joinAt) { queue--; joinAt = world.now + JOIN_MS; join(); }
    if (!all.size || world.now - stepAt < STEP_MS) return; const dt = Math.min(0.25, (world.now - stepAt) / 1000); stepAt = world.now;
    for (const b of [...all]) if (world.now > b.until) leave(b); else step(b, dt);
  };
}
