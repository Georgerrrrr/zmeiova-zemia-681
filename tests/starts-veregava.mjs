// Историята на Верегава с включено начало: START_ON=slav node --import ./tests/starts-on.mjs tests/starts-veregava.mjs. Вика го starts.test.js.
import assert from 'node:assert/strict';
import { QUESTS, NPCS, MOBS } from '../shared/data/index.js';
import en from '../shared/data/en/quests.js';
import * as W from '../shared/world.js';
import { planSpawns } from '../server/game/ai-spawn.js';
import { buildPathfinder } from '../server/game/ai-path.js';
import { xpForLevel } from '../shared/formulas.js';
const { POIS } = W, V = POIS.veregava, mine = Object.values(QUESTS).filter((q) => q.id.startsWith('q_ver_')); let n = 0; const ok = (what, fn) => { try { fn(); n++; } catch (e) { e.message = what + ': ' + e.message; throw e; } };
ok('двайсет поръки, всяка с превод и хора', () => { assert.equal(mine.length, 20); for (const q of mine) { assert.ok(NPCS[q.giver] && NPCS[q.turnIn], q.id); const t = en.QUESTS[q.id]; assert.ok(t?.name && t.text && t.done, q.id); q.objectives.forEach((o, i) => { if (o.carry) assert.ok(t.objectives?.[i]?.carry, q.id); if (o.what) assert.ok(t.objectives?.[i]?.what, q.id); }); } });
ok('няма дълги тирета', () => { for (const q of mine) for (const s of [q.name, q.text, q.done, en.QUESTS[q.id].text, en.QUESTS[q.id].done]) assert.ok(!/[–—]/.test(s), q.id); });
const slots = planSpawns({ ...W, MOBS });
ok('враговете ги има и са близо', () => { for (const q of mine) for (const o of q.objectives) if (o.kind === 'kill') { const s = slots.filter((x) => x.def.id === o.mob); assert.ok(s.length >= Math.min(o.count, 1) && s.length >= o.count * 0.8, `${q.id}: ${o.mob} ${s.length}`); assert.ok(s.every((x) => Math.hypot(x.x - V.x, x.z - V.z) < 420), o.mob); } });
ok('каквото се търси, расте или живее тук', () => { for (const q of mine) for (const o of q.objectives) if (o.kind === 'collect') { const near = W.RESOURCE_NODES.filter((r) => Math.hypot(r.x - V.x, r.z - V.z) < 330 && (o.node ? r.type === o.node : W.NODE_TYPES[r.type].drops.some((d) => d.item === o.item))).length, drop = Object.values(MOBS).some((m) => m.regions.includes('veregava') && m.loot.some((l) => l.item === o.item)); assert.ok(near >= o.count || !o.node && drop, `${q.id}: ${o.item} ${near}`); } });
ok('до всяко място се стига пеша', () => { const P = buildPathfinder({ ...W }); for (const id in POIS) if (id.startsWith('ver_')) { const t = POIS[id], from = { x: V.x + 6, z: V.z + 6 }, job = P.find(from, { x: t.x, z: t.z, r: t.radius * 0.6 }); while (job.status === 'run') job.step(5000); let L = 0, a = from; for (const q of job.points || []) { L += Math.hypot(q.x - a.x, q.z - a.z); a = q; } assert.equal(job.status, 'done', id); assert.ok(L < 480, `${id}: ${Math.round(L)} м`); assert.ok(W.heightAt(t.x, t.z) > 0.5 && W.waterAt(t.x, t.z) < W.heightAt(t.x, t.z), id + ' е във водата'); if (process.env.SHOW) console.log(id, Math.round(L), 'м'); } });
ok('хората стъпват на свободно', () => { for (const x of Object.values(NPCS)) if (POIS[x.city] && (x.city === 'veregava' || x.city.startsWith('ver_'))) assert.ok(W.isWalkable(POIS[x.city].x + x.x, POIS[x.city].z + x.z), x.id); });
ok('дневникът стига почти до 10 ниво', () => { let need = 0; for (let l = 1; l < 10; l++) need += xpForLevel(l); const all = mine.reduce((a, q) => a + q.rewards.xp, 0), on = Object.values(QUESTS).filter((q) => q.id.startsWith('q_on_')).reduce((a, q) => a + q.rewards.xp, 0); if (process.env.SHOW) console.log('опит', all, 'Онгъл', on, 'нужно', need); assert.ok(all > on * 0.75, `${all} срещу ${on}`); });
console.log('готово: ' + n);
