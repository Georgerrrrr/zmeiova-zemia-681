// Второто копие: заключено в облака, отворимо с кода, и дневникът на златото с истинска база.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import pg from 'pg';
import { createGame } from '../server/game/game.js';
import { addItem } from '../server/game/inventory.js';
import { openDb, importWorld, exportWorld, goldLog } from './db.js';
import { startLocal } from './pg-local.js';
import { backup } from './start.js';
import { codeOf, lock, places, second, unlock } from './kopie.js';

const top = fs.mkdtempSync(path.join(os.tmpdir(), 'z681-k-')), dir = path.join(top, 'Свят'), local = await startLocal(dir, 5698), url = local.url;
test.after(async () => { await local.stop(); fs.rmSync(top, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); });
const sql = async (q, p) => { const c = new pg.Client(url); await c.connect(); try { return (await c.query(q, p)).rows; } finally { await c.end(); } };
let t = 1.7e12; const alarms = [];
async function open() {
  const db = await openDb(url, { dir }), g = createGame({ storage: db, now: () => t, official: true, onLedger: (r) => db.note({ ...r, at: Date.now() }), onAlarm: (r) => { alarms.push(r); db.note({ ...r, at: Date.now(), gold: 0, items: {} }, r.what); } }); await db.flush();
  const hero = (user, name) => { const log = [], c = g.connect((m) => log.push(m), { ip: user }), send = (m) => { t += 1100; g.tick(); c.receive(m); }; send({ t: 'auth', mode: 'register', user, pass: 'tri-dumi-tuk1' }); send({ t: 'createChar', name, race: 'bulgar', classId: 'warrior', look: {} }); const id = log.findLast((m) => m.chars?.length).chars[0].id; send({ t: 'enter', charId: id }); return { p: [...g.world.players.values()].find((x) => x.name === name), send, log }; };
  return { db, g, hero };
}

test('заключването: само с точния код, повредено не минава, кодът е един и същ', () => {
  const b = Buffer.from('героите'), code = codeOf(dir), l = lock(b, code); assert.equal(codeOf(dir), code); assert.match(code, /^([A-Z2-9]{4}-){5}[A-Z2-9]{4}$/); assert.ok(!l.includes(b)); assert.deepEqual(unlock(l, code.toLowerCase().replace(/-/g, ' ')), b);
  assert.throws(() => unlock(l, 'AAAA-' + code.slice(5)), /Кодът не е верен/); assert.throws(() => unlock(l, ''), /Нужен е кодът/); l[l.length - 1] ^= 1; assert.throws(() => unlock(l, code), /повредено/);
});

test('дневникът: спечелено, размяна, дошло отникъде, бързо забогатяване, изтрит акаунт', async () => {
  const w = await open(), a = w.hero('krum', 'Крум'), b = w.hero('boris', 'Борис'), rare = 'l_asparuh_sword'; b.p.x = a.p.x; b.p.z = a.p.z; w.g.world.moved(b.p);
  a.p.gold += 300; addItem(a.p.inventory, rare, 1); w.g.world.dirty(a.p, 'gold', 'inventory'); t += 100; w.g.tick(); // място в кода, за което никой не се е сетил
  a.send({ t: 'party', op: 'invite', id: b.p.id, name: 'Борис' }); const inv = b.log.findLast((m) => /party/i.test(m.t)); b.send({ t: 'party', op: 'accept' }); assert.ok(w.g.world.sameParty(a.p, b.p), JSON.stringify(inv));
  a.send({ t: 'trade', op: 'ask', id: b.p.id }); b.send({ t: 'trade', op: 'yes' }); assert.ok(a.p.trade, JSON.stringify(b.log.slice(-3)));
  a.send({ t: 'trade', op: 'gold', gold: 120 }); const at = a.p.inventory.findIndex((s) => s?.item === rare); a.send({ t: 'trade', op: 'put', slot: 0, inv: at, qty: 1 }); b.send({ t: 'trade', op: 'ok', on: true, ok: true }); a.send({ t: 'trade', op: 'ok', on: true, ok: true }); assert.equal(b.p.gold - 0 >= 120, true, JSON.stringify(b.log.slice(-4)));
  await w.g.save(true); let l = await goldLog(url, { name: 'крум' }); const tr = l.find((r) => r.why === 'trade'); assert.equal(tr.gold, '-120'); assert.equal(tr.other, 'Борис'); assert.ok(l.some((r) => r.why === 'tick' && r.gold === '300' && r.items[rare] === 1)); assert.deepEqual(alarms, []);
  b.p.gold += 7000; w.g.world.dirty(b.p, 'gold'); t += 100; w.g.tick(); assert.equal(alarms.length, 1); assert.match(alarms[0].what, /за час/); b.p.gold += 7000; w.g.world.dirty(b.p, 'gold'); t += 100; w.g.tick(); assert.equal(alarms.length, 1, 'веднъж на час');
  await w.g.save(true); assert.equal((await goldLog(url, { bad: true }))[0].name, 'Борис'); assert.equal((await goldLog(url, { top: true }))[0].gold, '14000');
  const acc = w.g.userOf ? [...(await sql("SELECT key FROM accounts"))].find((r) => /boris/.test(r.key)) : null; assert.ok(acc); assert.ok((await sql('SELECT 1 FROM gold_log WHERE account = $1', [acc.key])).length, 'редът знае чий акаунт е');
  w.g.closeAll(); await w.g.save(); await w.db.close();
});

test('копието отива в облака и на другия диск, а от заключеното светът се връща целият', async () => {
  const cloud = path.join(top, 'OneDrive', 'Копия'), disk = path.join(top, 'друг диск'); fs.writeFileSync(path.join(dir, 'vtoro-kopie.txt'), `${cloud}\r\n# бележка\r\n${disk}\r\n`); assert.equal(places(dir).length, 2); fs.writeFileSync(path.join(dir, 'klyuch.pem'), 'тайна');
  const out = []; const f = await backup(url, dir); assert.equal(await second(f, dir, { log: (x) => out.push(x), error: (x) => out.push('✗' + x) }, {}), 2, out.join('\n')); const secret = fs.readdirSync(cloud); assert.equal(secret.length, 1); assert.match(secret[0], /\.z681$/); assert.ok(!fs.existsSync(path.join(cloud, 'klyuch.pem')), 'ключовете не отиват в интернет'); assert.ok(fs.existsSync(path.join(disk, 'klyuch.pem')) && fs.existsSync(path.join(disk, 'kod-za-kopie.txt')));
  assert.throws(() => zlib.gunzipSync(fs.readFileSync(path.join(cloud, secret[0])))); const was = await exportWorld(url), code = codeOf(dir);
  // Нов компютър: само заключеният файл и кодът
  const dir2 = path.join(top, 'Нов'), two = await startLocal(dir2, 5697); try {
    const run = (...a) => spawnSync(process.execPath, [path.join(import.meta.dirname, 'import.js'), path.join(cloud, secret[0]), ...a], { env: { ...process.env, DATABASE_URL: two.url, SAVE_DIR: dir2 }, encoding: 'utf8' });
    assert.match(run().stderr, /Нужен е кодът/); assert.match(run('--kod=GRESH').stderr, /не е верен/); const r = run('--kod=' + code); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /2 акаунта, 2 герои/); const now = await exportWorld(two.url); assert.deepEqual(now.chars, was.chars); assert.deepEqual(now.accounts, was.accounts); assert.equal(now.heroKey, was.heroKey);
  } finally { await two.stop(); }
  fs.writeFileSync(path.join(dir, 'vtoro-kopie.txt'), `${path.join(f, 'невъзможно')}\n${disk}`); out.length = 0; assert.equal(await second(f, dir, { log: (x) => out.push(x), error: (x) => out.push(x) }, {}), 1); assert.match(out.join('\n'), /ВНИМАНИЕ/); assert.equal(importWorld.length, 2);
});
