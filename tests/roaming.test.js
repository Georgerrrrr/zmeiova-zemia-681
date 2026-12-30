// Героите пътуват между светове: два отделни сървъра, подправени снимки, заети имена, изтриване.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createGame } from '../server/game/game.js';
import { cleanHero, MAX_HELD } from '../server/game/heroes.js';
import { startServer } from '../server/index.js';
import { createStorage } from '../server/storage.js';
import { createHeroStore } from '../desktop/heroes.js';
import { addItem, countItem } from '../server/game/inventory.js';
import { ITEMS, QUESTS, TALENTS, CLASSES } from '../shared/data/index.js';
import { xpForLevel } from '../shared/formulas.js';

const memory = (json = null) => ({ json, load() { return this.json && JSON.parse(this.json); }, save(d) { this.json = JSON.stringify(d); }, hash: (p) => 'h:' + p, verify: (p, s) => s === 'h:' + p });
const clone = (v) => JSON.parse(JSON.stringify(v));
/** Свят със свои часовник и запис. */
function world(storage = memory()) {
  const clock = { t: 1_700_000_000_000 }, game = createGame({ spine: false, storage, now: () => clock.t });
  const run = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; for (const p of game.world.players.values()) p.hp = p.maxHp; game.tick(); } };
  return { game, storage, run, clock, W: game.world, join: (app, user, mode) => join(game, app, user, mode, clock) };
}
/** Играч с приложение: app = {heroes: Map(uid → снимка), gone:Set}; null = обикновен браузър. */
function join(game, app, user, mode = 'register', clock = null) {
  const log = [], conn = game.connect((o) => { const m = clone(o); log.push(m); if (app && m.t === 'heroPack') app.heroes.set(m.hero.uid, m.hero); if (app && m.t === 'heroGone') for (const u of m.uids) { app.heroes.delete(u); app.gone.add(u); } }, { ip: user });
  const c = { log, send: (m) => { conn.receive(clone(m)); return c; }, close: () => conn.close(), of: (t) => log.filter((m) => m.t === t), last: (t) => log.findLast((m) => m.t === t), chars: () => (c.last('chars') || c.last('authOk')).chars };
  c.sync = () => { if (clock) clock.t += 1100; for (const h of app.heroes.values()) c.send({ t: 'heroBring', hero: h }); return c.send({ t: 'heroSync', gone: [...app.gone] }); };
  c.enter = (name) => { const id = c.chars().find((x) => x.name === name).id; c.send({ t: 'enter', charId: id }); c.p = [...game.world.players.values()].find((p) => p.name === name); assert.ok(c.p, name); return c; };
  c.make = (name, classId = 'warrior') => c.send({ t: 'createChar', name, race: 'bulgar', classId });
  c.send({ t: 'auth', mode, user, pass: 'tri-dumi-tuk1' }); assert.ok(c.last('authOk'), c.last('error')?.msg); if (app) c.sync(); return c;
}
const phone = () => ({ heroes: new Map(), gone: new Set() });
const wood = Object.values(ITEMS).find((i) => i.type === 'material' && i.stack >= 20).id, Q = Object.keys(QUESTS);

test('герой отива от свят А в свят Б и се връща с напредъка си', () => {
  const A = world(), B = world(), app = phone(); let a = A.join(app, 'moyat').make('Крум').enter('Крум');
  A.W.gainXp(a.p, xpForLevel(1) + xpForLevel(2) + 7); a.p.gold = 321; addItem(a.p.inventory, wood, 12); a.p.quests.done.push(Q[0]); a.p.talents = { [Object.values(TALENTS).find((t) => t.classId === 'warrior' && t.tier === 0).id]: 1 };
  A.run(21000); const mid = [...app.heroes.values()][0]; assert.equal(mid.gold, 321, 'снимка, докато се играе'); const n = a.of('heroPack').length;
  A.run(21000); assert.equal(a.of('heroPack').length, n, 'без промяна не се праща');
  a.send({ t: 'leave' }); a.close(); const uid = mid.uid; assert.match(uid, /^[0-9a-f]{32}$/); assert.ok(app.heroes.get(uid).rev > mid.rev);

  const b = B.join(app, 'drugoime'); assert.deepEqual(b.chars().map((c) => [c.name, c.level]), [['Крум', 3]]); b.enter('Крум');
  assert.equal(b.p.gold, 321); assert.equal(b.p.xp, 7); assert.equal(countItem(b.p.inventory, wood), 12); assert.deepEqual(b.p.quests.done, [Q[0]]); assert.equal(Object.keys(b.p.talents).length, 1); assert.equal(b.p.trueName, undefined);
  b.p.gold = 500; b.p.quests.done.push(Q[1]); B.W.gainXp(b.p, xpForLevel(3)); b.send({ t: 'leave' }); b.close();

  a = A.join(app, 'moyat', 'login'); assert.equal(a.chars().length, 1, 'същият герой, не втори'); a.enter('Крум'); assert.equal(a.p.gold, 500); assert.equal(a.p.level, 4); assert.deepEqual(a.p.quests.done, [Q[0], Q[1]]); a.close();
  // Прекъсната връзка: светът има версия, която приложението не е видяло. Играното след това другаде пак печели.
  const c = B.join(app, 'drugoime', 'login'); c.enter('Крум'); c.p.gold = 777; c.send({ t: 'leave' }); c.close(); a = A.join(app, 'moyat', 'login').enter('Крум'); assert.equal(a.p.gold, 777); a.close();
  // Записът пази номерата и след пускане наново
  A.game.save(); const A2 = world(A.storage), d = A2.join(app, 'moyat', 'login'); assert.equal(d.chars().length, 1); assert.ok(d.last('chars'));
});

test('стар номер не връща предмети, браузър без приложение остава както досега', () => {
  const A = world(), app = phone(); const a = A.join(app, 'moyat').make('Крум').enter('Крум'); addItem(a.p.inventory, wood, 12); a.send({ t: 'leave' }); const old = clone([...app.heroes.values()][0]);
  a.enter('Крум'); a.p.inventory.fill(null); a.send({ t: 'leave' }); a.close(); const now = clone([...app.heroes.values()][0]); assert.ok(now.rev > old.rev);
  app.heroes.set(old.uid, old); let b = A.join(app, 'moyat', 'login').enter('Крум'); assert.equal(countItem(b.p.inventory, wood), 0); assert.ok(app.heroes.get(old.uid).rev >= now.rev, 'приложението получава новото'); b.close();
  app.heroes.set(old.uid, { ...now, rev: JSON.parse((A.game.save(), A.storage.json)).chars[0].rev, gold: 9999 }); b = A.join(app, 'moyat', 'login').enter('Крум'); assert.notEqual(b.p.gold, 9999, 'равен номер: важи тукашното'); assert.notEqual(app.heroes.get(old.uid).gold, 9999); b.close();
  const plain = A.join(null, 'moyat', 'login').enter('Крум'); A.run(21000); plain.send({ t: 'leave' }); assert.equal(plain.of('heroPack').length, 0);
});

test('заето име, чужд акаунт, uid не излиза пред другите', () => {
  const A = world(), B = world(), app = phone(), a = A.join(app, 'moyat').make('Крум').enter('Крум'); a.send({ t: 'leave' }); a.close(); const uid = [...app.heroes.keys()][0];
  const other = B.join(phone(), 'chuzhd').make('Крум').enter('Крум'), b = B.join(app, 'moyat'); assert.deepEqual(b.chars().map((c) => c.name), ['Крум-2']);
  b.enter('Крум-2'); assert.match(b.last('chat').text, /Крум-2/); B.run(500); other.send({ t: 'inspect', id: b.p.id }).send({ t: 'chat', ch: 'whisper', to: 'крум-2', text: 'здрасти' }); assert.equal(b.last('chat').text, 'здрасти');
  B.run(21000); assert.ok(!JSON.stringify(other.log).includes(uid)); assert.ok(!JSON.stringify([b.last('welcome'), b.last('chars')]).includes(uid)); assert.equal(app.heroes.get(uid).name, 'Крум', 'в снимката е своето име');
  b.send({ t: 'leave' }); b.close(); other.send({ t: 'leave' }).send({ t: 'deleteChar', charId: other.chars()[0].id });
  const b2 = B.join(app, 'moyat', 'login'); assert.deepEqual(b2.chars().map((c) => c.name), ['Крум'], 'името се освободи'); b2.close();
  const c = B.join(app, 'nov'); assert.deepEqual(c.chars(), []); assert.match(c.last('error').msg, /вече е в друг акаунт/); c.close(); assert.equal(B.join(null, 'moyat', 'login').chars().length, 1, 'не се мести и не се множи');
  const thief = B.join({ heroes: new Map([['x', { ...clone(app.heroes.get(uid)), uid: uid.replace(/./g, 'a') }]]), gone: new Set([uid]) }, 'kradets'); assert.deepEqual(thief.chars().map((x) => x.name), ['Крум-2']); assert.equal(B.join(app, 'moyat', 'login').chars().length, 1, 'чужд герой не се трие');
});

test('изтрит остава изтрит навсякъде', () => {
  const A = world(), B = world(), app = phone(), a = A.join(app, 'moyat').make('Крум').make('Мара').enter('Крум'); a.send({ t: 'leave' }); a.close(); const keep = clone([...app.heroes.values()].find((h) => h.name === 'Крум')) ;
  const b = B.join(app, 'moyat'); const id = b.chars().find((c) => c.name === 'Крум').id; b.send({ t: 'deleteChar', charId: id }); assert.deepEqual([...app.heroes.values()].map((h) => h.name), ['Мара']); assert.ok(app.gone.has(keep.uid)); b.close();
  app.heroes.set(keep.uid, { ...keep, rev: keep.rev + 500 }); B.game.save(); const B2 = world(B.storage), b2 = B2.join(app, 'moyat', 'login'); assert.deepEqual(b2.chars().map((c) => c.name), ['Мара'], 'стара снимка не го връща и след пускане наново'); assert.ok(!app.heroes.has(keep.uid));
  const a2 = A.join(app, 'moyat', 'login'); assert.deepEqual(a2.chars().map((c) => c.name), ['Мара'], 'и у дома'); a2.make('Крум'); assert.equal(a2.chars().length, 2, 'името пак е свободно');
});

test('много герои: донесените не се губят, излишните се казват', () => {
  const app = phone(), base = (() => { const A = world(), p = phone(), a = A.join(p, 'moyat').make('Крум').enter('Крум'); a.send({ t: 'leave' }); return [...p.heroes.values()][0]; })();
  for (let i = 0; i < MAX_HELD + 3; i++) { const uid = String(i).padStart(32, '0'); app.heroes.set(uid, { ...clone(base), uid }); }
  const B = world(), b = B.join(app, 'moyat'); assert.equal(b.chars().length, MAX_HELD); assert.equal(new Set(b.chars().map((c) => c.name)).size, MAX_HELD); assert.match(b.last('error').msg, /: 3\./); for (const n of ['Аа', 'Бб', 'Вв', 'Гг', 'Дд', 'Ее', 'Жж', 'Зз', 'Ии', 'Йй']) b.make(n); assert.equal(b.chars().length, MAX_HELD + 10, 'донесените не пречат на новите'); assert.equal(b.chars().filter((c) => c.made).length, 10); b.make('Мара'); assert.match(b.last('error').msg, /най-много/);
});

test('подправена снимка: само познатото, в границите, без срив и без замърсяване', () => {
  const now = 1.7e12, base = { v: 1, uid: 'a'.repeat(32), rev: 3, name: 'крум', race: 'bulgar', classId: 'warrior', level: 5 }, ok = (o) => cleanHero({ ...base, ...o }, now);
  for (const bad of [null, 5, 'x', [], {}, { ...base, uid: ['a'.repeat(32)] }, { ...base, uid: 'A'.repeat(32) }, { ...base, rev: NaN }, { ...base, rev: 1e15 }, { ...base, name: 'Крум-2' }, { ...base, name: '<img>' }, { ...base, name: {} }, { ...base, race: '__proto__' }, { ...base, classId: 'constructor' }, { ...base, level: 21 + 400 }, { ...base, level: '5' }, { ...base, level: 1.5 }]) assert.equal(cleanHero(bad, now), null);
  const minimal = ok({}); assert.equal(minimal.name, 'Крум'); assert.equal(minimal.gold, 0); assert.equal(minimal.inventory.length, 24);
  for (const k of ['look', 'xp', 'gold', 'baseSlots', 'bags', 'inventory', 'equipment', 'quests', 'talents', 'bar', 'home', 'seen', 'visited', 'discovered', 'profs', 'created', 'hp', 'x', 'foods', 'cooldowns', 'auras']) for (const v of [null, NaN, -1, 1e308, 'x', [null], [[[]]], { item: '__proto__' }, [{ item: '__proto__', qty: 5 }], JSON.parse('{"__proto__":{"level":9},"constructor":5}')]) assert.ok(ok({ [k]: v }), k);
  assert.equal({}.level, undefined);
  const big = Object.values(ITEMS).find((i) => i.slot === 'weapon' && i.level > 15).id, foreign = Object.values(ITEMS).find((i) => i.slot === 'weapon' && i.classes && !i.classes.includes('warrior') && i.level <= 5).id, T = Object.values(TALENTS).filter((t) => t.classId === 'warrior');
  const h = ok({ gold: 1e12, xp: 1e12, equipment: { weapon: { item: big }, head: { item: foreign } }, inventory: [{ item: wood, qty: 1e9 }, { item: 'nyama', qty: 1 }, { item: wood, qty: -5 }, { item: wood, qty: 1.5 }], bags: [{ item: big }, { item: 'x' }], talents: Object.fromEntries(T.map((t) => [t.id, t.maxRank])), quests: { done: [Q[0], Q[0], 'nyama', '__proto__'], active: [{ id: Q[0] }, { id: Q[1], progress: [1e9, NaN], keys: 'x' }, { id: Q[1] }] }, bar: ['constructor', 5, 'item:__proto__', CLASSES.warrior.abilities[0]], profs: { mining: { level: 1e9 }, fishing: { level: 7, xp: 1e9 }, __proto__: { level: 1 } }, visited: ['pliska', 'nyama', 'altar_madara'], auras: [{ aura: 'horo_blessing', left: 1e15, stacks: 99 }, { aura: 'horo_blessing', left: 5 }], x: -9000, z: 9000 });
  assert.equal(h.gold, 1e6); assert.equal(h.level, 9, 'петото от двайсет е деветото от четиридесет'); assert.ok(h.xp < xpForLevel(9)); assert.equal(h.equipment.weapon, null); assert.equal(h.inventory[0].qty, ITEMS[wood].stack); assert.deepEqual(h.bags, [null, null, null, null, null]); assert.deepEqual(h.talents, {}); assert.deepEqual(h.quests.done, [Q[0]]);
  assert.deepEqual(h.quests.active.map((q) => q.id), [Q[1]]); assert.deepEqual(h.bar.slice(0, 10).filter(Boolean), [CLASSES.warrior.abilities[0]]); assert.equal(h.profs.mining, undefined); assert.equal(h.profs.fishing.level, 7); assert.deepEqual(h.visited, ['pliska']); assert.equal(h.auras.length, 1); assert.equal(h.auras[0].stacks, 1); assert.ok(h.auras[0].left <= 1.8e6); assert.equal(h.x, null);
  // Живият сървър: боклукът не го събаря, а приетото влиза и играе
  const B = world(), app = phone(), b = B.join(app, 'moyat'); for (const m of [{}, { hero: null }, { hero: [] }, { hero: { ...base, look: 5, bar: {} } }]) b.send({ t: 'heroBring', ...m }); B.clock.t += 1100; b.send({ t: 'heroSync', gone: { length: 5 } }); assert.match(b.last('error').msg, /: 3\./); b.enter('Крум'); B.run(1000); assert.equal(b.p.level, 9);
  b.send({ t: 'heroBring', hero: { ...base, rev: 99, gold: 5000 } }); assert.equal(b.p.gold, 0, 'от вътре в света не се носи');
  for (let i = 0; i < 300; i++) { b.send({ t: 'heroSync' }); } assert.ok(b.of('heroPack').length < 5);
});

test('стар запис получава постоянни номера; истинска връзка с най-тежкия герой', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roam-')); let srv = await startServer({ port: 0, saveDir: dir, host: '127.0.0.1' });
  try {
    const open = async () => { const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`), log = []; ws.on('message', (d) => log.push(JSON.parse(d))); await new Promise((ok, no) => { ws.on('open', ok); ws.on('error', no); }); return { ws, log, send: (m) => ws.send(JSON.stringify(m)), wait: async (f) => { for (let i = 0; i < 200; i++) { const m = log.find(f); if (m) return m; await new Promise((r) => setTimeout(r, 25)); } throw new Error('няма отговор'); } }; };
    const bag = Object.values(ITEMS).filter((i) => i.type === 'bag').sort((a, b) => b.slots - a.slots)[0].id, longest = Object.keys(ITEMS).sort((a, b) => b.length - a.length)[0];
    const hero = { v: 1, uid: 'b'.repeat(32), rev: 7, name: 'Крум', race: 'bulgar', classId: 'warrior', level: 20, baseSlots: 40, bags: Array(5).fill({ item: bag }), inventory: Array(120).fill({ item: longest, qty: 1 }), seen: 'A'.repeat(4096), quests: { done: Q.slice(0, 60), active: Q.slice(60).map((id) => ({ id, progress: [0] })) } };
    let c = await open(); c.send({ t: 'auth', mode: 'register', user: 'mreja', pass: 'tri-dumi-tuk1' }); await c.wait((m) => m.t === 'authOk'); c.send({ t: 'heroBring', hero }); c.send({ t: 'heroSync', gone: [] }); const ch = (await c.wait((m) => m.t === 'chars')).chars; assert.equal(ch[0].level, 40);
    c.send({ t: 'enter', charId: ch[0].id }); await c.wait((m) => m.t === 'welcome'); c.send({ t: 'leave' }); await c.wait((m) => m.t === 'chars' && m.chars !== ch);
    const pack = c.log.findLast((m) => m.t === 'heroPack').hero, size = Buffer.byteLength(JSON.stringify(pack)); assert.equal(pack.inventory.length, 120); assert.ok(size < 24000, 'снимката е ' + size); c.ws.close(); await srv.close();
    const f = path.join(dir, 'world.json'), d = JSON.parse(fs.readFileSync(f, 'utf8')); for (const x of d.chars) { delete x.uid; delete x.rev; } fs.writeFileSync(f, JSON.stringify(d)); srv = await startServer({ port: 0, saveDir: dir, host: '127.0.0.1' }); await srv.close();
    const u = JSON.parse(fs.readFileSync(f, 'utf8')).chars[0].uid; assert.match(u, /^[0-9a-f]{32}$/); srv = await startServer({ port: 0, saveDir: dir, host: '127.0.0.1' }); await srv.close(); assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).chars[0].uid, u);
  } finally { await srv.close().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
});

/** Истинският диск, но с бързата парола от паметта. */
const disk = (dir) => { const { hash, verify } = memory(); return { ...createStorage(dir), hash, verify }; };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'roam-'));
test('миграция: номерата са на диска, преди някой да влезе, и са същите от старо копие', () => {
  const A = world(), a = A.join(null, 'moyat').make('Крум').make('Мара').enter('Крум'); a.send({ t: 'leave' }); a.close(); A.game.save();
  const dir = tmp(), f = path.join(dir, 'world.json'), old = JSON.parse(A.storage.json); delete old.worldId; delete old.gone; for (const c of old.chars) { delete c.uid; delete c.rev; delete c.made; } const text = JSON.stringify(old); fs.writeFileSync(f, text);
  const ids = () => JSON.parse(fs.readFileSync(f, 'utf8')).chars.map((c) => c.uid), W1 = world(disk(dir)), first = ids(); assert.ok(first.every((u) => /^[0-9a-f]{32}$/.test(u))); assert.notEqual(first[0], first[1]);
  const app = phone(); W1.join(app, 'moyat', 'login').enter('Крум'); // срив: нищо повече не е записано
  let b = world(disk(dir)).join(app, 'moyat', 'login'); assert.deepEqual(b.chars().map((c) => c.name), ['Крум', 'Мара']);
  fs.writeFileSync(f, '{'); fs.writeFileSync(f + '.bak', text); b = world(disk(dir)).join(app, 'moyat', 'login'); assert.deepEqual(b.chars().map((c) => c.name), ['Крум', 'Мара'], 'старото копие дава същите номера'); assert.deepEqual(ids(), first);
  const other = tmp(); fs.writeFileSync(path.join(other, 'world.json'), text); createGame({ storage: disk(other), now: () => 1.7e12 }); assert.notEqual(JSON.parse(fs.readFileSync(path.join(other, 'world.json'), 'utf8')).chars[0].uid, first[0], 'друг свят, друга тайна');
  for (const d of [dir, other]) fs.rmSync(d, { recursive: true, force: true });
});

test('откраднат uid: чужд акаунт не може да вземе, презапише или изтрие героя', () => {
  const A = world(), app = phone(), a = A.join(app, 'zhertva').make('Крум').enter('Крум'); a.p.gold = 55; a.send({ t: 'leave' }); a.close(); const mine = [...app.heroes.values()][0];
  const t = A.join({ heroes: new Map([['x', { ...clone(mine), rev: mine.rev + 50, gold: 0, level: 51 }]]), gone: new Set([mine.uid]) }, 'kradets'); assert.deepEqual(t.chars(), []); assert.match(t.last('error').msg, /вече е в друг акаунт/); assert.equal(t.of('heroPack').length, 0);
  const b = A.join(app, 'zhertva', 'login').enter('Крум'); assert.equal(b.p.gold, 55);
});

test('ограничено по честота: старата версия не се пуска, докато новата не дойде', () => {
  const A = world(), B = world(), app = phone(), a = A.join(app, 'moyat').make('Крум').enter('Крум'); a.send({ t: 'leave' }); a.close(); let b = B.join(app, 'moyat'); b.close();
  const u = [...app.heroes.keys()][0], newer = { ...clone(app.heroes.get(u)), rev: 500, gold: 777 };
  b = B.join(phone(), 'moyat', 'login'); for (let i = 0; i < 130; i++) b.send({ t: 'heroBring', hero: { ...newer, rev: 1 } }); // кофата е празна
  b.send({ t: 'heroBring', hero: newer }); B.clock.t += 1100; b.send({ t: 'heroSync' }); const w = b.last('heroWait'); assert.deepEqual(w.uids, [u]); assert.ok(w.ms >= 2000);
  b.send({ t: 'enter', charId: b.chars()[0].id }); assert.equal(b.last('error').code, 'stale'); assert.equal(B.W.players.size, 0);
  B.clock.t += w.ms; b.send({ t: 'heroBring', hero: newer }).send({ t: 'heroSync' }).enter('Крум'); assert.equal(b.p.gold, 777); b.close();
  const log = [], c = B.game.connect((m) => log.push(clone(m)), { ip: '127.0.0.1' }); c.receive({ t: 'auth', mode: 'register', user: 'domakin', pass: 'tri-dumi-tuk1' }); for (let i = 0; i < 140; i++) { B.clock.t += 20; c.receive({ t: 'heroBring', hero: { ...newer, uid: 'c'.repeat(32) } }); } B.clock.t += 1100; c.receive({ t: 'heroSync' }); assert.ok(!log.some((m) => m.t === 'heroWait'), 'домакинът няма ограничение');
  // Героят още е в света (бяга от бой): по-новото чака
  const d = B.join(app, 'moyat', 'login').enter('Крум'); d.p.combatUntil = B.clock.t + 1e6; d.close(); assert.ok(B.game.world.players.size); const e = B.join({ heroes: new Map([[u, { ...newer, rev: 5000, gold: 888 }]]), gone: new Set() }, 'moyat', 'login'); assert.ok(e.last('heroWait')); e.send({ t: 'enter', charId: e.chars()[0].id }); assert.equal(e.last('error').code, 'stale');
});

test('приложение: боклук от чужд домакин, въпрос при изтриване, копия с дата', () => {
  const id = (n) => n.toString(16).padStart(32, '0'), H = (n, rev = 1, o = {}) => ({ v: 1, uid: id(n), rev, name: 'Крум', race: 'bulgar', classId: 'warrior', level: 3, ...o }), J = (o) => JSON.stringify({ ver: 1, heroes: [], gone: [], ...o });
  const dir = tmp(), s = createHeroStore(dir), home = s.session(false); home.note(J({ heroes: [H(1, 5)] }));
  const visits = Array.from({ length: 6 }, (_, v) => { const g = s.session(true, 'https://x'); g.note(J({ heroes: Array.from({ length: 60 }, (_, i) => H(100 + v * 60 + i, 1, { level: 20 })) })); return s.list().length; }); assert.deepEqual(visits, [6, 11, 16, 21, 21, 21]);
  home.note(J({ heroes: [H(2)] })); assert.deepEqual(createHeroStore(dir).all().heroes.slice(0, 2).map((h) => h.uid), [id(1), id(2)], 'своите са първи, и след пускане наново');
  home.note(J({ heroes: [H(100, 11, { level: 20 })] })); assert.equal(s.all().heroes.findIndex((h) => h.uid === id(100)), 1, 'игран в свой свят: вече е свой');
  // изтриване
  home.note(J({ gone: [id(1)] })); assert.deepEqual(home.asks().map((h) => h.uid), [id(1)], 'и своят свят пита'); home.keep(id(1)); assert.equal(home.asks().length, 0);
  const again = createHeroStore(dir).session(false); again.note(J({ gone: [id(1)] })); assert.equal(again.asks().length, 0, 'веднъж отговорено');
  const g = s.session(true, 'https://a'), W = 'd'.repeat(32); g.note(J({ gone: [id(1)], mine: [id(1)], world: W })); assert.equal(g.asks().length, 1, 'чуждият свят не може да каже, че е било по желание'); g.keep(id(1));
  const g2 = s.session(true, 'https://b'); g2.note(J({ gone: [id(1)], world: W })); assert.equal(g2.asks().length, 0, 'същият свят, нов линк'); const g3 = s.session(true, 'https://b'); g3.note(J({ gone: [id(1)], world: 'e'.repeat(32) })); assert.equal(g3.asks().length, 1);
  home.note(J({ gone: [id(1)], mine: [id(1)] })); assert.ok(!s.list().some((h) => h.uid === id(1))); assert.ok(s.all().gone.includes(id(1)));
  // копия
  const cp = () => fs.readdirSync(dir).filter((f) => /predi-gosti/.test(f)).sort(); s.keepCopy(); s.keepCopy(); assert.equal(cp().length, 1, 'без промяна няма ново');
  for (let r = 2; r < 10; r++) { home.note(J({ heroes: [H(2, r)] })); s.keepCopy(); } assert.equal(cp().length, 5);
  assert.deepEqual(cp().map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).heroes.find((h) => h.uid === id(2)).rev), [5, 6, 7, 8, 9]);
  fs.writeFileSync(path.join(dir, 'heroes.json'), '{"her'); const r = createHeroStore(dir); r.keepCopy(); assert.ok(JSON.parse(fs.readFileSync(path.join(dir, cp().at(-1)), 'utf8')).heroes.length, 'копира се годното');
  fs.rmSync(dir, { recursive: true, force: true });
});
