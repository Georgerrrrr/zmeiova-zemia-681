// Сам герой изиграва Онгъла от първата до последната мисия: колко време, колко смърти, кое ниво. node tools/geo/igrach.mjs warrior
import { createGame } from '../../server/game/game.js';
import { buildPathfinder } from '../../server/game/ai-path.js';
import * as W from '../../shared/world.js';
import { QUESTS, NPCS, CLASSES, ABILITIES, ITEMS } from '../../shared/data/index.js';
const cls = process.argv[2] || 'warrior', T0 = Date.UTC(2026, 5, 1, 9), clock = { t: T0 }; let json = null;
const game = createGame({ storage: { load: () => json, save(d) { json = d; }, hash: (p) => p, verify: () => true }, now: () => clock.t }), world = game.world, log = [];
const conn = game.connect((o) => { if (['toast', 'error', 'npc', 'chars'].includes(o.t)) log.push(JSON.parse(JSON.stringify(o))); }, { ip: 'a', close() {} }), send = (m) => conn.receive(m);
send({ t: 'auth', mode: 'register', user: 'igrach', pass: 'tayna1' }); send({ t: 'createChar', name: 'Бот', race: 'bulgar', classId: cls, look: { hair: 2, hairColor: '#112233', skin: '#aabbcc', beard: 1, sex: 'm' } });
send({ t: 'enter', charId: log.findLast((m) => m.t === 'chars').chars[0].id }); const p = [...world.players.values()][0];
const wide = (x, z) => [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].every(([u, v]) => W.isWalkable(x + u, z + v));
const P = buildPathfinder({ ...W, isWalkable: wide }), sec = () => Math.round((clock.t - T0) / 1000), D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z); let stuckOn = '', stuckHp = 0, stuckT = 0, deaths = 0, low = 1, eaten = 0;
let path = [], goalKey = '';
function step(n = 1) { for (let i = 0; i < n; i++) { clock.t += 50; game.tick(); if (p.dead) { deaths++; console.log('  умря на', sec(), 'сек', Math.round(p.x), Math.round(p.z)); clock.t += 4000; game.tick(); send({ t: 'respawn' }); game.tick(); path = []; goalKey = ''; } low = Math.min(low, p.hp / p.maxHp); } }
function go(to, stop = 2) {
  if (D(p, to) <= stop) { send({ t: 'move', x: p.x, y: p.y, z: p.z, yaw: p.yaw, anim: 'idle' }); return true; }
  const key = Math.round(to.x / 4) + ',' + Math.round(to.z / 4); if (key !== goalKey) { goalKey = key; if (D(p, to) < 14 && P.clear(p, to)) path = [to]; else { const j = P.find(p, { x: to.x, z: to.z, r: stop }); while (j.status === 'run') j.step(4000); path = [...j.points, to]; } }
  while (path.length > 1 && D(p, path[0]) < 1.2) path.shift(); const q = path[0] || to, d = D(p, q) || 1, v = Math.min(d, 5 * 0.05); let x = p.x + (q.x - p.x) / d * v, z = p.z + (q.z - p.z) / d * v; if (!W.isWalkable(x, z)) { const a = Math.atan2(q.x - p.x, q.z - p.z); let ok = false; for (const t of [0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.6, -2.6]) { x = p.x + Math.sin(a + t) * v; z = p.z + Math.cos(a + t) * v; if (W.isWalkable(x, z)) { ok = true; break; } } if (!ok) return false; if (Math.random() < 0.02) goalKey = ''; }
  send({ t: 'move', x, y: W.heightAt(x, z), z, yaw: Math.atan2(q.x - p.x, q.z - p.z), anim: 'run' }); return false;
}
const REACH = () => (CLASSES[cls].id === 'ranger' ? 22 : ['mage', 'priest'].includes(cls) ? 18 : 2.4);
function fight(e) {
  if (p.target !== e.id) { send({ t: 'target', id: e.id }); send({ t: 'attack', on: true }); }
  if (stuckOn !== e.id || e.hp < stuckHp) { stuckOn = e.id; stuckHp = e.hp; stuckT = sec(); }
  if (!go(e, sec() - stuckT > 6 ? 2.4 : REACH())) return; send({ t: 'move', x: p.x, y: p.y, z: p.z, yaw: Math.atan2(e.x - p.x, e.z - p.z), anim: 'idle' });
  if (sec() % 1 === 0 && !p.cast) for (const id of CLASSES[cls].abilities) { const a = ABILITIES[id]; if (a.level <= p.level && a.target === 'enemy' && !(p.cooldowns?.[id] > world.now) && p.res >= a.cost) { send({ t: 'cast', ability: id, tgt: e.id }); break; } }
}
const use = (f) => { const i = p.inventory.findIndex((s) => s && f(ITEMS[s.item])); if (i >= 0) { send({ t: 'use', inv: i }); eaten++; } return i >= 0; };
function care() {
  if (p.hp < p.maxHp * 0.4 && p.combatUntil > world.now) use((i) => i.potion?.hp || i.potion?.heal);
  const foe = [...world.entities.values()].filter((e) => e.kind === 'mob' && !e.dead && !e.escort && (e.target === p.id || e.threat?.has(p.id)) && D(e, p) < 30).sort((a, b) => D(a, p) - D(b, p))[0]; if (foe) { fight(foe); return true; }
  if (p.hp < p.maxHp * 0.6) { send({ t: 'move', x: p.x, y: p.y, z: p.z, yaw: p.yaw, anim: 'idle' }); if (!p.auras?.some?.((a) => /food|eat|hran/.test(a.id))) use((i) => i.food?.hp); step(20); return true; } return false;
}
const npc = (id) => [...world.entities.values()].find((e) => e.npc === id), errs = () => log.filter((m) => m.t === 'error').map((m) => m.msg);
function until(f, body, max = 900) { const t = sec(); while (!f()) { if (sec() - t > max) throw new Error('не става: ' + body + ' · ' + errs().slice(-3).join(' | ')); if (!care()) body(); step(); } }
const active = (id) => p.quests.active.find((a) => a.id === id);
for (const id of ['q_on_hands', 'q_on_wall', 'q_on_ships', 'q_on_siege', 'q_on_emperor', 'q_on_danube']) {
  const q = QUESTS[id], t = sec(), d0 = deaths; low = 1; const g = npc(q.giver); until(() => D(p, g) < 3, () => go(g, 2)); send({ t: 'interact', id: g.id }); send({ t: 'quest', op: 'accept', id }); step(); if (!active(id)) throw new Error('не дава ' + id + ' ' + errs().at(-1));
  q.objectives.forEach((o, i) => {
    const n = o.count || 1, done = () => !active(id) || active(id).ready || active(id).progress[i] >= n; let seen = null;
    if (o.kind === 'visit') until(done, () => go(W.POIS[o.poi], W.POIS[o.poi].radius * 0.5));
    if (o.kind === 'kill') until(done, () => { if (seen?.dead || !world.entities.has(seen?.id)) seen = null; seen ||= [...world.entities.values()].filter((e) => e.mob === o.mob && !e.dead).sort((a, b) => D(a, p) - D(b, p))[0]; if (seen) fight(seen); else { const s = world.ai.slots.filter((s) => s.def.id === o.mob).sort((a, b) => D(a, p) - D(b, p))[0]; go(s, 30); } });
    if (o.kind === 'collect') { const gone = new Set(); until(done, () => { seen ||= W.RESOURCE_NODES.filter((r) => r.type === o.node && !gone.has(r.id) && !world.nodesDown?.has?.(r.id)).sort((a, b) => D(a, p) - D(b, p))[0]; if (go(seen, 1.8)) { send({ t: 'gather', node: seen.id }); step(30); gone.add(seen.id); seen = null; } }); }
    if (o.kind === 'defend') until(done, () => go({ x: W.POIS[o.poi].x, z: W.POIS[o.poi].z - 4 }, 3));
    if (o.kind === 'escort') until(done, () => { const e = [...world.entities.values()].find((x) => x.escort === id && x.owner === p.id); if (e) go(e, 3); else if (go(g, 2)) { send({ t: 'interact', id: g.id }); send({ t: 'quest', op: 'escort', id }); step(); } });
  });
  const b = npc(q.turnIn); until(() => D(p, b) < 3, () => go(b, 2)); send({ t: 'interact', id: b.id }); send({ t: 'quest', op: 'complete', id, pick: 0 }); step(); if (!p.quests.done.includes(id)) throw new Error('не приема ' + id + ' ' + errs().at(-1));
  const s = p.inventory.findIndex((x) => x && x.item === q.rewards.choice[cls][0]); if (s >= 0) send({ t: 'equip', inv: s });
  console.log(cls, id, `${Math.floor((sec() - t) / 60)}:${String((sec() - t) % 60).padStart(2, '0')}`, 'ниво', p.level, 'смърти', deaths - d0, 'най-ниско здраве', Math.round(low * 100) + '%');
}
console.log(cls, 'кон:', !!p.ride, 'общо', Math.round(sec() / 60), 'мин'); let n = 0; while (p.ride && n++ < 6000) step(); console.log(cls, 'пристига до Плиска на', Math.round(D(p, W.POIS.pliska)), 'м; храна и отвари', eaten); process.exit(0);
