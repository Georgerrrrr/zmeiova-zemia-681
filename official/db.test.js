// Базата на официалния свят, с истинска PostgreSQL в папка с кирилица и интервал (така е на много компютри).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import pg from 'pg';
import { createGame } from '../server/game/game.js';
import { openDb, exportWorld, importWorld } from './db.js';
import { startLocal } from './pg-local.js';
import { backup } from './start.js';

const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'z681-')), 'Моят свят'), local = await startLocal(dir, 5699), url = local.url;
test.after(async () => { await local.stop(); fs.rmSync(path.dirname(dir), { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); });
const sql = async (q, p) => { const c = new pg.Client(url); await c.connect(); try { return (await c.query(q, p)).rows; } finally { await c.end(); } };
const plain = (d) => { const { heroKey, savedAt, ...o } = JSON.parse(JSON.stringify(d)); return o; };
const clock = { t: 1.7e12 };
async function world() {
  const db = await openDb(url, { dir }), g = createGame({ storage: db, now: () => clock.t, official: true }); await db.flush();
  const join = (user, mode) => { const log = [], c = g.connect((m) => log.push(JSON.parse(JSON.stringify(m))), { ip: user }), send = (m) => { clock.t += 1100; g.tick(); c.receive(m); }; send({ t: 'auth', mode, user, pass: 'tayna1' }); return { log, send, chars: () => log.findLast((m) => m.chars).chars, close: () => c.close() }; };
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
