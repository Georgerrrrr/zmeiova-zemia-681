// Базата на официалния свят, с истинска PostgreSQL в папка с кирилица и интервал (така е на много компютри).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import pg from 'pg';
import { createGame } from '../server/game/game.js';
import { openDb, exportWorld, importWorld, overview, heroHistory, restoreHero, readErased, STEPS } from './db.js';
import { startLocal } from './pg-local.js';
import { backup } from './start.js';

const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'z681-')), 'Моят свят'), local = await startLocal(dir, 5699), url = local.url;
test.after(async () => { await local.stop(); fs.rmSync(path.dirname(dir), { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); });
const sql = async (q, p) => { const c = new pg.Client(url); await c.connect(); try { return (await c.query(q, p)).rows; } finally { await c.end(); } };
const plain = (d) => { const { heroKey, savedAt, erased, ...o } = JSON.parse(JSON.stringify(d)); return o; };
const clock = { t: 1.7e12 };
async function world() {
  const db = await openDb(url, { dir }), g = createGame({ storage: db, now: () => clock.t, official: true, onLedger: (r) => db.note(r) }); await db.flush();
  const join = (user, mode) => { const log = [], c = g.connect((m) => log.push(JSON.parse(JSON.stringify(m))), { ip: user }), send = (m) => { clock.t += 1100; g.tick(); c.receive(m); }; send({ t: 'auth', mode, user, pass: 'tri-dumi-tuk1' }); return { log, send, chars: () => log.findLast((m) => m.chars).chars, close: () => c.close() }; };
  const enter = (c, name) => { c.send({ t: 'enter', charId: c.chars().find((x) => x.name === name).id }); return [...g.world.players.values()].find((p) => p.name === name); };
  return { db, g, join, enter };
}

test('свят в базата: създаване, рестарт, само променените редове, изтриване', async () => {
  let w = await world(); const a = w.join('krum', 'register'), b = w.join('boris', 'register');
  for (const [c, n] of [[a, 'Крум'], [b, 'Борис'], [b, 'Втори']]) c.send({ t: 'createChar', name: n, race: 'bulgar', classId: 'warrior', look: {} });
  const p = w.enter(a, 'Крум'), q = w.enter(b, 'Борис'); p.gold = 500; await w.g.save(true);
  const before = await sql('SELECT name, updated FROM heroes ORDER BY id'); assert.deepEqual(before.map((r) => r.name), ['Крум', 'Борис', 'Втори']);
  p.gold -= 200; q.gold += 200; clock.t += 50; await w.g.save(true); // размяна: двата реда наведнъж
  const now = await sql('SELECT name, gold, updated FROM heroes ORDER BY id'); assert.equal(Number(now[0].gold), 300); assert.equal(+now[2].updated, +before[2].updated, 'непипнатият герой не се пише');
  b.send({ t: 'leave' }); b.send({ t: 'deleteChar', charId: b.chars().find((c) => c.name === 'Втори').id }); a.close(); b.close(); for (let i = 0; i < 10; i++) { clock.t += 1000; w.g.tick(); } await w.g.save();
  const want = plain(await exportWorld(url)), id = w.g.worldId; await w.db.close();
  w = await world(); assert.equal(w.g.worldId, id); assert.deepEqual(plain(w.db.load()), want, 'прочетеното е записаното');
  const c = w.join('krum', 'login'); assert.equal(w.enter(c, 'Крум').gold, 300); assert.deepEqual(w.join('boris', 'login').chars().map((x) => x.name), ['Борис']); await w.g.save(); await w.db.close();
});

test('втори сървър не тръгва; след прекъсната връзка записът продължава; поет свят не се презаписва', async () => {
  const w = await world(); await assert.rejects(openDb(url, { dir }), { code: 'LOCKED' });
  const c = w.join('krum', 'login'), p = w.enter(c, 'Крум'); p.gold = 1234;
  await sql('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE pid <> pg_backend_pid() AND datname IS NOT NULL'); await new Promise((r) => setTimeout(r, 200));
  await w.g.save(true).catch(() => w.g.save(true)); assert.equal(Number((await sql("SELECT gold FROM heroes WHERE name = 'Крум'"))[0].gold), 1234);
  await sql("UPDATE world SET data = '999' WHERE key = 'epoch'"); let lost = 0; p.gold = 1;
  await sql('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE pid <> pg_backend_pid() AND datname IS NOT NULL'); await new Promise((r) => setTimeout(r, 200));
  await assert.rejects(w.g.save(true), { code: 'TAKEN' }); assert.equal(Number((await sql("SELECT gold FROM heroes WHERE name = 'Крум'"))[0].gold), 1234, 'старият сървър не пише върху новия'); assert.equal(lost, 0); await w.db.close();
});

test('грешка по средата не оставя половин запис', async () => {
  const w = await world(), c = w.join('krum', 'login'), p = w.enter(c, 'Крум'), q = w.enter(w.join('boris', 'login'), 'Борис'); p.gold = 10; q.gold = 10; await w.g.save();
  await sql("ALTER TABLE heroes ADD CONSTRAINT proba CHECK (name <> 'Борис' OR gold < 100)"); p.gold = 0; q.gold = 500; await assert.rejects(w.g.save());
  assert.deepEqual((await sql('SELECT gold FROM heroes ORDER BY id')).map((r) => +r.gold), [10, 10]);
  await sql('ALTER TABLE heroes DROP CONSTRAINT proba'); await w.g.save(); assert.deepEqual((await sql('SELECT gold FROM heroes ORDER BY id')).map((r) => +r.gold), [0, 500]); await w.db.close();
});

test('копие и внасяне: същият свят, пълна база се пази', async () => {
  const f = await backup(url, dir), d = JSON.parse(zlib.gunzipSync(fs.readFileSync(f))); assert.ok(d.heroKey && d.chars.length === 2);
  await assert.rejects(importWorld(url, d), /--replace/); d.chars[0].gold = 42; d.chars.pop(); d.accounts[1].chars = [];
  assert.deepEqual(await importWorld(url, d, { replace: true }), { accounts: 2, heroes: 1 }); assert.deepEqual(await exportWorld(url), d);
  const w = await world(); assert.equal(w.enter(w.join('krum', 'login'), 'Крум').gold, 42); await assert.rejects(importWorld(url, d, { replace: true }), /спри/); await w.db.close();
  for (let i = 0; i < 4; i++) await backup(url, dir, new Date(2e12 + i * 1e6), 3); assert.equal(fs.readdirSync(path.join(dir, 'backups')).length, 3);
});

test('история: стар свят се надгражда, изтрит герой се връща цял, другите не се пипат', async () => {
  // база от първата версия: без стъпки и без история
  await sql('DROP VIEW hero_items, hero_quests'); await sql('DROP TABLE hero_history, gold_log, steps');
  let w = await world(); assert.equal((await overview(url)).step, STEPS.length); const c = w.join('krum', 'login'), k = w.enter(c, 'Крум'); k.gold = 777; await w.g.save(true); k.gold = 5; await w.g.save(true);
  const h1 = await heroHistory(url, 'крум'); assert.deepEqual(h1.map((r) => r.gold), ['777'], 'едно копие на час, не при всеки запис');
  assert.ok((await sql("SELECT 1 FROM hero_items WHERE name = 'Крум' AND place = 'носи'")).length); await sql('SELECT * FROM hero_quests');
  await assert.rejects(restoreHero(url, h1[0].n), /спри/); const other = w.join('boris', 'login'); other.send({ t: 'createChar', name: 'Нов', race: 'bulgar', classId: 'warrior', look: {} });
  c.send({ t: 'leave' }); for (let i = 0; i < 20; i++) { clock.t += 1000; w.g.tick(); } c.send({ t: 'deleteChar', charId: c.chars().find((x) => x.name === 'Крум').id }); await w.g.save(); await w.db.close();
  assert.equal((await sql("SELECT 1 FROM heroes WHERE name = 'Крум'")).length, 0); const l = await heroHistory(url, 'Крум'); assert.equal(l[0].gone, true); assert.equal(l[0].gold, '5');
  const nov = (await sql("SELECT data::text AS d FROM heroes WHERE name = 'Нов'"))[0].d;
  await restoreHero(url, l[0].n); w = await world(); assert.equal(w.enter(w.join('krum', 'login'), 'Крум').gold, 5); assert.equal((await sql("SELECT data::text AS d FROM heroes WHERE name = 'Нов'"))[0].d, nov); await w.g.save(); await w.db.close();
  await restoreHero(url, l.at(-1).n); w = await world(); assert.equal(w.enter(w.join('krum', 'login'), 'Крум').gold, 777); await w.db.close(); await assert.rejects(restoreHero(url, 99999), /Няма/);
  await sql('INSERT INTO steps (n) VALUES (99)'); await assert.rejects(openDb(url, { dir }), { code: 'NEWER' }); await sql('DELETE FROM steps WHERE n = 99');
});

test('изтрит от играча акаунт: няма го в базата и историята, и старо копие не го връща', async () => {
  const pass = 'tri-dumi-tuk1', gone = async () => { for (const t of ['accounts', 'heroes', 'hero_history', 'gold_log', 'world']) assert.equal((await sql(`SELECT 1 FROM ${t} x WHERE x::text ~* 'iztriy|Изтрий'`)).length, 0, t); };
  let w = await world(); const a = w.join('iztriy', 'register'); a.send({ t: 'createChar', name: 'Изтрий', race: 'slav', classId: 'mage', look: {} }); await w.g.save(true); w.enter(a, 'Изтрий').gold = 9; await w.g.save(true); assert.ok((await heroHistory(url, 'Изтрий')).length);
  const others = (await sql('SELECT count(*)::int AS n FROM hero_history WHERE account <> $1', ['iztriy']))[0].n, old = await backup(url, dir, new Date(3e12)); assert.ok(others > 0);
  a.send({ t: 'deleteAccount', sure: true, pass }); for (let i = 0; i < 200 && !a.log.some((m) => m.t === 'accountGone'); i++) await new Promise((r) => setTimeout(r, 20)); // отговорът идва след записа
  assert.deepEqual(a.log.find((m) => m.t === 'accountGone'), { t: 'accountGone' }); await gone(); assert.equal((await sql('SELECT count(*)::int AS n FROM hero_history'))[0].n, others, 'чуждата история е цяла');
  const list = fs.readFileSync(path.join(dir, 'iztriti.json'), 'utf8'); assert.doesNotMatch(list, /iztriy/); assert.equal(JSON.parse(list).length, 1);
  const nov = w.join('iztriy', 'register'); nov.send({ t: 'createChar', name: 'Новак', race: 'slav', classId: 'mage', look: {} }); await w.g.save(); await w.db.close(); w = await world(); assert.deepEqual(w.join('iztriy', 'login').chars().map((c) => c.name), ['Новак'], 'същото име, нов акаунт: остава'); await w.g.save(); await w.db.close();
  const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(old))), copy = () => JSON.parse(JSON.stringify(d)); assert.ok(d.chars.some((h) => h.name === 'Изтрий'), 'в старото копие го има');
  const n = await importWorld(url, copy(), { replace: true }); assert.equal(n.skipped, 1); assert.ok(n.accounts > 0); assert.equal((await sql("SELECT 1 FROM heroes WHERE name = 'Изтрий'")).length, 0); assert.equal((await exportWorld(url)).erased.length, 1, 'списъкът пътува и с копията');
  // базата е загубена заедно със списъка в нея: остава файлът до нея
  await sql("DELETE FROM world WHERE key = 'erased'"); assert.equal((await importWorld(url, copy(), { replace: true, erased: readErased(dir) })).skipped, 1);
  // стара база, върната цяла: чисти се при пускане
  const file = path.join(dir, 'iztriti.json'); await sql("DELETE FROM world WHERE key = 'erased'"); assert.equal((await importWorld(url, copy(), { replace: true })).skipped, undefined); assert.ok((await sql("SELECT 1 FROM heroes WHERE name = 'Изтрий'")).length); assert.ok(fs.existsSync(file));
  w = await world(); assert.ok(w.join('iztriy', 'login').log.some((m) => m.t === 'error')); await w.g.save(); await w.db.close(); await gone();
});

test('повреден списък на изтритите: сървърът го поправя от базата, внасянето спира', async () => {
  const file = path.join(dir, 'iztriti.json'), one = ['a'.repeat(64), 5], two = ['b'.repeat(64), 6], err = console.error, aside = () => fs.readdirSync(dir).filter((n) => n.startsWith('iztriti.json.povreden-')), inDb = async () => (await exportWorld(url)).erased || [];
  const base = (await inDb()).length, start = async () => { const w = await world(); await w.g.save(); await w.db.close(); }; console.error = () => {};
  try {
    const good = readErased(dir); fs.writeFileSync(file, JSON.stringify([...good, one])); await start(); assert.ok(readErased(dir).some((e) => e[0] === one[0]), 'каквото е само във файла, остава');
    await sql("UPDATE world SET data = $1::json WHERE key = 'erased'", [JSON.stringify([...good, two])]); let n = 0;
    for (const bad of ['', '{"a":', '{}', 'null', '[["къс",1]]', '[5]']) { fs.writeFileSync(file, bad); assert.throws(() => readErased(dir), { code: 'ERASED' }); await start(); assert.ok(readErased(dir).some((e) => e[0] === two[0]), 'възстановен от базата'); assert.ok(++n && aside().length >= 1); }
    fs.writeFileSync(file, '[[');
    const run = () => { const r = spawnSync(process.execPath, [path.join(import.meta.dirname, 'import.js'), path.join(dir, 'няма.json.gz'), '--replace'], { env: { ...process.env, SAVE_DIR: dir, DATABASE_URL: url }, encoding: 'utf8' }); return [r.status, r.stderr]; };
    const f = await backup(url, dir, new Date(3.1e12)); fs.renameSync(f, path.join(dir, 'няма.json.gz')); const was = JSON.stringify(plain(await exportWorld(url))), [code, say] = run(); assert.equal(code, 1); assert.match(say, /повреден[\s\S]*Нищо не е внесено/); assert.equal(JSON.stringify(plain(await exportWorld(url))), was);
    fs.rmSync(file); await start(); assert.ok(readErased(dir).some((e) => e[0] === two[0]), 'липсващ файл се прави наново'); assert.equal(run()[0], 0, 'с цял списък внася'); assert.ok((await inDb()).length > base);
  } finally { console.error = err; }
});

test('историята над 30 дни се чисти и докато сървърът работи', async () => {
  const w = await world(), c = w.join('boris', 'login'), n = () => sql("SELECT 1 FROM hero_history WHERE at < now() - interval '30 days'").then((r) => r.length), real = Date.now;
  await sql("UPDATE hero_history SET at = now() - interval '31 days'"); await w.g.save(true); assert.ok(await n() > 0, 'не при всеки запис'); try { Date.now = () => real() + 7 * 3600e3; await w.g.save(true); } finally { Date.now = real; } assert.equal(await n(), 0); c.close(); await w.db.close();
});

test('резервните копия: най-много 28 и не по-стари от 30 дни', async () => {
  const d2 = path.join(dir, 'kopiya'), all = () => fs.readdirSync(path.join(d2, 'backups')), at = 2.5e12; for (const days of [40, 31, 29, 1]) await backup(url, d2, new Date(at - days * 864e5));
  await backup(url, d2, new Date(at)); assert.equal(all().length, 3);
});

test('голям свят: 2000 герои, записът на един променен е бърз', async () => {
  const d = await exportWorld(url), h = d.chars[0], a = d.accounts[0]; d.accounts = []; d.chars = [];
  for (let i = 1; i <= 2000; i++) { d.accounts.push({ ...a, key: 'u' + i, user: 'u' + i, chars: ['c' + i] }); d.chars.push({ ...h, id: 'c' + i, uid: i.toString(16).padStart(32, '0'), user: 'u' + i, name: 'Г' + i }); } d.nextChar = 2001; d.gone = [];
  await importWorld(url, d, { replace: true }); const t0 = Date.now(), db = await openDb(url, { dir }), t1 = Date.now(), v = db.load(); v.chars[7].gold = 9; await db.save(v); const t2 = Date.now(); await db.close();
  console.log(`# 2000 герои: отваряне ${t1 - t0} мс, запис ${t2 - t1} мс`); assert.ok(t1 - t0 < 15000 && t2 - t1 < 3000); assert.equal(Number((await sql("SELECT gold FROM heroes WHERE id = 'c8'"))[0].gold), 9);
});
