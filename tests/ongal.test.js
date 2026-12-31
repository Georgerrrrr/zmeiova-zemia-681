// Онгъл, началната земя за 1–10: изиграва се в истинския свят от първата до последната поръка; старите герои пазят всичко.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../server/game/game.js';
import { addItem } from '../server/game/inventory.js';
import { MOBS, NPCS, QUESTS } from '../shared/data/index.js';
import { NODE_TYPES, POIS, RESOURCE_NODES, heightAt } from '../shared/world.js';

const ONGAL = Object.values(QUESTS).filter((q) => q.id.startsWith('q_on_')), PASS = 'tri-dumi-tuk1';
function setup(json = null) {
  const store = { json, load() { return this.json && JSON.parse(this.json); }, save(d) { this.json = JSON.stringify(d); }, hash: (p) => 'h:' + p, verify: (p, s) => s === 'h:' + p }, clock = { t: 1_700_000_000_000 };
  const game = createGame({ spine: false, storage: store, now: () => clock.t }), { world } = game, log = [], conn = game.connect((o) => log.push(JSON.parse(JSON.stringify(o))), { ip: 'x', close() {} }), last = (t) => log.findLast((m) => m.t === t);
  const me = () => [...world.players.values()][0], send = (m) => { conn.receive(m); }, run = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; const p = me(); if (p && !p.dead) p.hp = p.maxHp; game.tick(); } };
  const at = (x, z) => { world.place(me(), x, heightAt(x, z), z); me().sync = null; run(100); }, npc = (id) => { const c = POIS[NPCS[id].city]; at(c.x + NPCS[id].x + 1, c.z + NPCS[id].z); };
  return { store, game, world, log, last, me, send, run, at, npc };
}
const enter = (g) => { g.send({ t: 'auth', mode: 'register', user: 'igrach1', pass: PASS }); g.send({ t: 'createChar', name: 'Кубрат', race: 'bulgar', classId: 'warrior', look: { hair: 2, hairColor: '#112233', skin: '#aabbcc', beard: 1, sex: 'm' } }); g.send({ t: 'enter', charId: g.last('chars').chars[0].id }); return g.me(); };

/** Изиграва поръката: убива, намира, занася, води и брани, както иска целта. extra: колко врагове среща по пътя. */
function play(g, q, extra = 0) {
  const p = g.me(), { world } = g, mob = (id) => { for (let i = 0; i < 160; i++) { const m = [...world.entities.values()].find((e) => e.mob === id && !e.dead && !e.siege && !e.expires); if (m) return m; g.run(1000); } assert.fail('няма жив ' + id); };
  const slay = (m) => { m.threat?.set(p.id, 1); world.combat.kill(m, p); g.run(50); };
  g.npc(q.giver); g.send({ t: 'quest', op: 'accept', id: q.id }); const a = p.quests.active.find((x) => x.id === q.id); assert.ok(a, `${q.id}: ${g.last('error')?.msg}`);
  for (let i = 0; i < extra; i++) { const ids = [...new Set(ONGAL.flatMap((x) => x.objectives).map((o) => o.mob))].filter((id) => MOBS[id]?.behavior === 'hostile' && !MOBS[id].elite && MOBS[id].level[0] <= p.level && p.level - MOBS[id].level[1] < 3); if (!ids.length) break; const m = mob(ids[i % ids.length]); g.at(m.x + 1, m.z); slay(m); }
  q.objectives.forEach((o, i) => {
    if (o.kind === 'kill') for (let n = 0; n < 30 && a.progress[i] < o.count; n++) { const m = mob(o.mob); g.at(m.x + 1, m.z); slay(m); }
    else if (o.kind === 'collect') { // от зверовете: толкова убийства, колкото иска шансът; останалото се бере
      const d = !o.node && Object.values(MOBS).filter((m) => m.regions.includes('ongal') && m.level[0] <= p.level + 1).map((m) => [m.id, m.loot.filter((l) => l.item === o.item).reduce((n, l) => n + l.chance * (l.min + l.max) / 2, 0)]).sort((x, y) => y[1] - x[1])[0];
      if (d && d[1] >= 0.5) for (let n = Math.ceil(o.count / d[1]); n > 0; n--) { const m = mob(d[0]); g.at(m.x + 1, m.z); slay(m); }
    }
    else if (o.kind === 'visit' && POIS[o.poi].up) { g.at(POIS[o.poi].x, POIS[o.poi].z); g.run(600); assert.equal(a.progress[i], 0, 'отдолу не се брои'); world.place(p, POIS[o.poi].x, POIS[o.poi].up + 2, POIS[o.poi].z); g.run(600); }
    else if (o.kind === 'visit') { g.at(POIS[o.poi].x + 2, POIS[o.poi].z + 6); g.run(1500); }
    else if (o.kind === 'talk') { g.npc(o.npc); g.send({ t: 'interact', id: [...world.entities.values()].find((e) => e.npc === o.npc).id }); }
    else for (let n = 0; n < 900 && !a.ready && !(a.progress[i] >= (o.count || 1)); n++) { // ескорт и отбрана: върви до човека или стои на вала, а нападателите падат
      const e = o.kind === 'escort' && [...world.entities.values()].find((x) => x.escort === q.id && !x.dead); if (e) { e.hp = e.maxHp; g.at(e.x + 1.5, e.z); } else if (o.kind === 'defend') g.at(POIS[o.poi].x, POIS[o.poi].z + 4);
      for (const m of [...world.entities.values()]) if (m.kind === 'mob' && !m.dead && (m.siege || m.expires || m.threat?.size) && !m.escort && Math.hypot(m.x - p.x, m.z - p.z) < 60) slay(m); g.run(400);
    }
  });
  g.run(300); assert.ok(a.ready || q.objectives.some((o) => o.kind === 'collect'), `${q.id}: ${a.progress}`); g.npc(q.turnIn); p.inventory.fill(null, 12); q.objectives.forEach((o) => { if (o.kind === 'collect') addItem(p.inventory, o.item, o.count); });
  g.send({ t: 'quest', op: 'complete', id: q.id, pick: 0 }); g.run(100); assert.ok(p.quests.done.includes(q.id), `${q.id}: ${g.last('error')?.msg}`);
}

for (const spine of [false, true]) test('героят изиграва 32-те поръки в истинския свят, никъде не остава без работа и стига 10 чак в края' + (spine ? ' (след първите 30 минути, от ниво 3)' : ''), () => {
  const g = setup(), p = enter(g), rows = []; if (spine) { p.quests.done.push('q_n_rog', 'q_n_senkya', 'q_n_sartse', 'q_n_kopie', 'q_n_gnezdo', 'q_n_ogan', 'q_n_ime', 'q_n_polet'); p.level = 3; p.xp = 440; g.world.recalc(p); } assert.equal(ONGAL.length, 32);
  for (let n = 0; n < 32; n++) {
    const q = ONGAL.filter((x) => !p.quests.done.includes(x.id) && x.level <= p.level && x.requires.every((r) => QUESTS[r].spine || p.quests.done.includes(r))).sort((a, b) => a.level - b.level || !!a.main - !!b.main)[0];
    assert.ok(q, `на ниво ${p.level} няма поръка след ${p.quests.done.at(-1)}`); g.npc(q.giver);
    const before = p.level; if (q.id === 'q_on_danube') assert.ok(p.level >= 9); play(g, q, 2); rows.push(`${q.level} ${q.id} ${before}→${p.level}`); if (q.level < 8) assert.ok(p.level < 10, `${q.id}: вече е ${p.level}`);
  }
  if (process.env.SHOW) console.log(rows.join('\n')); assert.ok(p.level >= 10 && p.level <= (spine ? 12 : 11), `в края е на ${p.level}, опит ${p.xp}`); assert.deepEqual(p.lands, ['ongal']);
});

test('стар герой: ниво, направени и започнати преместени поръки остават, и се довършват', () => {
  const g = setup(); enter(g); g.game.save(); const save = (over) => { const j = JSON.parse(g.store.json); Object.assign(j.chars[0], over); return JSON.stringify(j); };
  const back = (json) => { const w = setup(json); w.send({ t: 'auth', mode: 'login', user: 'igrach1', pass: PASS }); w.send({ t: 'enter', charId: JSON.parse(json).chars[0].id }); return w; };
  // Плиска: на ниво 5 с нейни поръки, които вече са за 10 и 11
  const done = ['q_on_hands', 'q_on_wall', 'q_on_ships', 'q_on_siege', 'q_on_emperor', 'q_on_danube', 'q_gligani', 'q_fire', 'q_meat', 'q_khan'];
  const a = back(save({ level: 5, quests: { active: [{ id: 'q_wolves', progress: [4], keys: ['k:valk'] }, { id: 'q_beacons', progress: [0, 2], keys: ['-', 'k:valk'] }], done } })), p = a.me();
  assert.equal(p.level, 5); assert.deepEqual(p.quests.done, done); assert.deepEqual(p.quests.active.map((q) => [q.id, q.progress]), [['q_wolves', [4]], ['q_beacons', [0, 2]]]);
  for (let i = 0; i < 2; i++) { const m = [...a.world.entities.values()].find((e) => e.mob === 'valk' && !e.dead); a.at(m.x + 1, m.z); m.threat?.set(p.id, 1); a.world.combat.kill(m, p); a.run(50); }
  a.npc('boyana'); a.send({ t: 'quest', op: 'complete', id: 'q_wolves', pick: 0 }); assert.ok(p.quests.done.includes('q_wolves'), a.last('error')?.msg);
  // и не остава без работа: пропуснатото в Онгъла го чака
  assert.ok(ONGAL.some((q) => !done.includes(q.id) && q.level <= 5 && q.requires.every((r) => QUESTS[r].spine || done.includes(r))));
  // Онгъл: по средата на старата верига; започнатото се предава и под новото ниво, а веригата не спира
  const b = back(save({ level: 3, quests: { active: [{ id: 'q_on_emperor', progress: [1, 6], keys: ['v:romei_stan', 'k:ongal_stratiot'] }], done: done.slice(0, 4) } })), h = b.me(); assert.equal(h.level, 3);
  b.run(200); b.npc('asparuh_ongal'); b.send({ t: 'quest', op: 'complete', id: 'q_on_emperor', pick: 0 }); assert.ok(h.quests.done.includes('q_on_emperor'), b.last('error')?.msg);
  const c = back(save({ level: 3, quests: { active: [{ id: 'q_on_danube', progress: [1, 1], keys: ['v:noviodunum', 'e:putnik_irna'] }], done: done.slice(0, 5) } })); c.run(200); c.npc('korsis'); c.send({ t: 'quest', op: 'complete', id: 'q_on_danube', pick: 0 }); assert.ok(c.me().lands.includes('ongal'));
});

test('стар герой, спрял на която и да е от шестте първи поръки, има какво да прави до 10', () => {
  const six = ['q_on_hands', 'q_on_wall', 'q_on_ships', 'q_on_siege', 'q_on_emperor', 'q_on_danube'];
  for (let n = 0; n <= 6; n++) { const done = six.slice(0, n), open = ONGAL.filter((q) => !done.includes(q.id)); let left = open; for (let go = true; go;) { const k = left.filter((q) => q.requires.every((r) => QUESTS[r].spine || done.includes(r))); go = k.length > 0; done.push(...k.map((q) => q.id)); left = left.filter((q) => !k.includes(q)); } assert.deepEqual(left, [], 'заключени след ' + n); }
});

test('нападателите минават през портата на „Подковата“ и стигат до защитника', () => {
  const g = setup(), p = enter(g); p.level = 9; p.quests.active.push({ id: 'q_on_podkova', progress: [6, 0], ready: false, keys: [] }); const c = POIS.ongal_porta, near = new Map(); let waves = 0;
  g.at(c.x, c.z + 5);
  for (let i = 0; i < 480 && !(waves === 2 && [...near.values()].every((d) => d < 4)); i++) {
    g.run(250); const foes = [...g.world.entities.values()].filter((m) => m.siege && !m.dead); for (const m of foes) near.set(m.id, Math.min(near.get(m.id) ?? 1e9, Math.hypot(m.x - p.x, m.z - p.z)));
    if (foes.length && foes.every((m) => near.get(m.id) < 4)) { waves++; for (const m of foes) g.world.combat.kill(m, p); }
  }
  assert.equal(waves, 2, 'заклещени: ' + [...near.values()].map((d) => d.toFixed(0))); assert.equal(near.size, 5);
});

test('каквото искат поръките, расте или живее до хората им', () => {
  for (const q of ONGAL) for (const o of q.objectives) if (o.kind === 'collect') {
    const c = POIS[NPCS[q.giver].city], near = RESOURCE_NODES.filter((n) => Math.hypot(n.x - c.x, n.z - c.z) < 370 && (o.node ? n.type === o.node : NODE_TYPES[n.type].drops.some((d) => d.item === o.item))).length, drop = Object.values(MOBS).some((m) => m.regions.includes('ongal') && m.loot.filter((l) => l.item === o.item).reduce((s, l) => s + l.chance, 0) >= 0.5);
    assert.ok(near >= o.count || !o.node && drop, `${q.id}: ${o.item} ${near}`);
  }
});

test('до всяко място се стига пеша от стана', async () => {
  const W = await import('../shared/world.js'), { buildPathfinder } = await import('../server/game/ai-path.js'), P = buildPathfinder({ ...W }), from = POIS.ongal, start = { x: from.x + 6, z: from.z + 6 };
  for (const id of ['ongal_pasishte', 'ongal_mogila', 'ongal_ribari', 'ongal_val', 'ongal_vishka', 'ongal_trastika', 'ongal_zasada', 'romei_stan', 'ongal_brod', 'noviodunum', 'ongal_koli', 'ongal_glava', 'glava_gnezdo', 'glava_ezero', 'glava_legovishte', 'ongal_oboz', 'ongal_podkova', 'ongal_porta', 'ongal_gledka', 'ongal_dol']) {
    const t = POIS[id], job = P.find(start, { x: t.x, z: t.z, r: t.radius * 0.6 }); while (job.status === 'run') job.step(5000);
    let len = 0; job.points?.forEach((q, i, l) => { const a = i ? l[i - 1] : start; len += Math.hypot(q.x - a.x, q.z - a.z); }); if (process.env.SHOW) console.log(id, job.status, Math.round(len), 'м');
    assert.equal(job.status, 'done', id); assert.ok(len < (POIS[id].inner ? 720 : 620), `${id}: ${len}`);
  }
});

test('стар герой научава за новото в Онгъла веднъж; новият и този над 9 ниво не', () => {
  const g = setup(); enter(g); g.run(12000); const news = (w) => w.log.filter((m) => /нови поръки/.test(m.text || '')).map((m) => m.t); assert.deepEqual(news(g), []); g.game.save();
  const save = (over) => { const j = JSON.parse(g.store.json); Object.assign(j.chars[0], over); delete j.chars[0].told; return JSON.stringify(j); };
  const back = (json) => { const w = setup(json); w.send({ t: 'auth', mode: 'login', user: 'igrach1', pass: PASS }); w.send({ t: 'enter', charId: JSON.parse(json).chars[0].id }); w.run(12000); return w; };
  const quests = { active: [], done: ['q_on_hands', 'q_on_wall'] }, a = back(save({ level: 4, quests })); assert.deepEqual(news(a), ['toast', 'chat']); a.run(20000); assert.equal(news(a).length, 2);
  a.game.save(); assert.deepEqual(news(back(a.store.json)), []); assert.deepEqual(news(back(save({ level: 12, quests }))), []);
});

test('щурмът слиза до нивото на стар герой; табунът на Чепа пасе и никой не го бие', () => {
  const g = setup(), p = enter(g), herd = [...g.world.entities.values()].filter((e) => e.mob === 'ongal_tabun'); assert.ok(herd.length >= 6);
  for (const e of herd) { assert.ok(!g.world.combat.canAttack(p, e) && !g.world.combat.canAttack(e, p)); assert.ok(Math.hypot(e.x - POIS.ongal_pasishte.x, e.z - POIS.ongal_pasishte.z) < 40); }
  p.level = 3; p.quests.active.push({ id: 'q_on_siege', progress: [0], ready: false }); const seen = new Set();
  for (let i = 0; i < 900 && !p.quests.active[0].ready; i++) { g.at(POIS.ongal_val.x, POIS.ongal_val.z + 4); for (const m of [...g.world.entities.values()]) if (m.siege && !m.dead) { assert.equal(m.level, 3, m.mob); assert.ok(m.maxHp > 10); seen.add(m.mob); g.world.combat.kill(m, p); } g.run(400); }
  assert.ok(p.quests.active[0].ready); assert.equal(seen.size, 3);
});

test('около местата за отбрана не живеят зверове: замахът не ги вкарва в боя', async () => {
  const { createGame } = await import('../server/game/game.js'), { QUESTS } = await import('../shared/data/index.js'), { POIS } = await import('../shared/world.js');
  const slots = createGame({ storage: { load: () => null, save() {}, hash: (p) => p, verify: () => false }, now: () => 1.7e12 }).world.ai.slots, at = [...new Set(Object.values(QUESTS).flatMap((q) => q.objectives.filter((o) => o.kind === 'defend').map((o) => o.poi)))]; assert.ok(at.length);
  for (const id of at) for (const s of slots) assert.ok(Math.hypot(s.x - POIS[id].x, s.z - POIS[id].z) > 45, `${s.def.id} живее до ${id}`);
});
