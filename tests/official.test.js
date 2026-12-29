// Официалният свят: героите са само на сървъра, няма админ. Базата: official/db.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createGame } from '../server/game/game.js';
import { startServer } from '../server/index.js';

function world(official, saved = null) {
  const clock = { t: 1.7e12 }, st = { json: saved, load() { return this.json && JSON.parse(this.json); }, save(d) { this.json = JSON.stringify(d); }, hash: (p) => p, verify: (a, b) => a === b };
  const g = createGame({ storage: st, now: () => clock.t, official });
  const join = (user, mode = 'register') => { const log = [], c = g.connect((m) => log.push(JSON.parse(JSON.stringify(m))), { ip: user }); const send = (m) => { clock.t += 1100; g.tick(); c.receive(m); }; send({ t: 'auth', mode, user, pass: 'tri-dumi-tuk1' }); return { log, send, close: () => c.close(), chars: () => log.findLast((m) => m.chars).chars, of: (t) => log.filter((m) => m.t === t) }; };
  return { g, st, join, clock };
}
const hero = (c, name) => { c.send({ t: 'createChar', name, race: 'bulgar', classId: 'warrior', look: {} }); return c.chars().find((x) => x.name === name); };

test('официален свят: донесен герой не се приема, снимки не излизат, чуждо изтриване не важи', () => {
  const home = world(false), a = home.join('krum'); a.send({ t: 'heroSync', gone: [] }); hero(a, 'Крум'); const pack = a.of('heroPack').at(-1).hero; assert.ok(pack.uid);
  const w = world(true), b = w.join('krum'); b.send({ t: 'heroBring', hero: { ...pack, gold: 999999, rev: 5000 } }); b.send({ t: 'heroSync', gone: [] });
  assert.equal(b.chars().length, 0); assert.equal(b.of('error').length, 1);
  const c = hero(b, 'Аспарух'); assert.ok(c); const saved = [...w.g.world.players.values()].length; assert.equal(saved, 0);
  b.send({ t: 'enter', charId: c.id }); const p = [...w.g.world.players.values()][0]; assert.ok(p, 'влезе'); const { uid } = p; p.gold = 77;
  for (let i = 0; i < 25; i++) { w.clock.t += 1000; w.g.tick(); } b.send({ t: 'leave' }); assert.equal(b.of('heroPack').length, 0, 'снимка не излиза');
  b.send({ t: 'heroBring', hero: { ...pack, uid, name: 'Аспарух', gold: 999999, rev: 1e6 } }); b.send({ t: 'heroSync', gone: [uid] }); assert.equal(b.chars().length, 1, 'не е изтрит');
  b.send({ t: 'enter', charId: c.id }); assert.equal([...w.g.world.players.values()][0].gold, 77, 'златото е от сървъра'); b.send({ t: 'leave' }); b.close(); w.g.save();
  const again = world(true, w.st.json).join('krum', 'login'); assert.deepEqual(again.chars().map((x) => x.name), ['Аспарух'], 'след рестарт');
});

test('официален свят: и местният компютър не е админ', async () => {
  for (const official of [false, true]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'of-')), s = await startServer({ port: 0, host: '127.0.0.1', saveDir: dir, official }), ws = new WebSocket(`ws://127.0.0.1:${s.port}/ws`), log = [];
    const until = async (f) => { for (let i = 0; i < 200 && !log.some(f); i++) await new Promise((r) => setTimeout(r, 20)); return log.find(f); };
    ws.on('message', (d) => log.push(JSON.parse(d))); await new Promise((ok) => ws.on('open', ok)); const send = (m) => ws.send(JSON.stringify(m));
    send({ t: 'auth', mode: 'register', user: 'domakin', pass: 'tri-dumi-tuk1' }); await until((m) => m.t === 'authOk'); send({ t: 'createChar', name: 'Домакин', race: 'bulgar', classId: 'warrior', look: {} });
    const { chars } = await until((m) => m.t === 'chars' && m.chars.length); send({ t: 'enter', charId: chars[0].id }); const w = await until((m) => m.t === 'welcome');
    assert.equal(!!w.admin, !official); ws.close(); await s.close(); fs.rmSync(dir, { recursive: true });
  }
});

test('официален свят: админ панел има само собственикът', () => {
  const K = (c) => c.repeat(64), clock = { t: 1.7e12 }, st = { load() { return null; }, save() {}, hash: (p) => p, verify: (a, b) => a === b }; let own = null;
  const g = createGame({ storage: st, now: () => clock.t, official: true, owner: () => own });
  const go = (auth, name) => { const log = [], c = g.connect((m) => log.push(JSON.parse(JSON.stringify(m))), { ip: 'i' + clock.t }), send = (m) => { clock.t += 1100; g.tick(); c.receive(m); };
    send({ t: 'auth', ...auth }); if (name) send({ t: 'createChar', name, race: 'bulgar', classId: 'warrior', look: {} }); const ch = log.findLast((m) => m.chars)?.chars[0]; if (ch) send({ t: 'enter', charId: ch.id });
    const p = ch && [...g.world.players.values()].find((q) => q.name === ch.name), w = log.find((m) => m.t === 'welcome'); if (p) { const was = p.level; send({ t: 'admin', op: 'level', level: was + 5 }); const up = p.level > was; send({ t: 'leave' }); c.close(); return { shown: w.admin, can: up }; } c.close(); return null; };
  const app = (u, k) => ({ mode: 'app', app: K(k), appUser: u }), none = { shown: false, can: false }, yes = { shown: true, can: true };
  assert.deepEqual(go(app('Stopan', 'a'), 'Аспарух'), none, 'още не е вписан'); const fits = (k) => k === K('9'), key = { owner: K('9') }; own = { name: 'stopan', at: clock.t, fits }; assert.deepEqual(go(app('Stopan', 'a')), none, 'познатата парола не стига без втория ключ'); assert.deepEqual(go({ ...app('Stopan', 'a'), owner: K('8') }), none);
  assert.deepEqual(go({ ...app('Stopan', 'a'), ...key }), yes); assert.deepEqual(go({ ...app('Gost', 'b'), ...key }, 'Крум'), none); assert.equal(go({ ...app('Stopan', 'c'), ...key }), null, 'чужд ключ за същото име');
  own = { name: 'drug', at: clock.t, fits }; assert.deepEqual(go({ ...app('Drug', 'd'), ...key }, 'Омуртаг'), none, 'името е заето след вписването');
  go({ mode: 'register', user: 'sparola', pass: 'tri-dumi-tuk' }, 'Кардам'); own = { name: 'sparola', at: clock.t, fits }; assert.deepEqual(go({ mode: 'login', user: 'sparola', pass: 'tri-dumi-tuk', ...key }), none, 'акаунт с парола не става');
});

test('официален свят: един адрес не заема всички места и не прави акаунти без край', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ip-')), s = await startServer({ port: 0, host: '127.0.0.1', saveDir: dir, official: true }), all = []; let closed = 0;
  const open = (ip) => new Promise((ok) => { const w = new WebSocket(`ws://127.0.0.1:${s.port}/ws`, { headers: { 'cf-connecting-ip': ip } }); all.push(w); w.on('error', () => {}); w.on('close', () => { closed++; ok(w); }); w.on('open', () => setTimeout(() => ok(w), 60)); });
  for (let i = 0; i < 14; i++) await open('1.1.1.1'); assert.equal(closed, 2); await open('2.2.2.2'); assert.equal(closed, 2, 'друг адрес влиза'); for (const w of all) w.terminate(); await s.close(); fs.rmSync(dir, { recursive: true, force: true });
  let t = 1.7e12; const g = createGame({ storage: { load: () => null, save() {}, hash: (p) => p, verify: (a, b) => a === b }, now: () => t, official: true });
  const reg = (ip, i) => { const log = [], c = g.connect((m) => log.push(m), { ip }); t += 1100; g.tick(); c.receive({ t: 'auth', mode: 'app', app: 'a'.repeat(64), appUser: 'igrach' + i }); c.close(); return log.some((m) => m.t === 'authOk'); };
  for (let i = 0; i < 10; i++) assert.ok(reg('1.1.1.1', i)); assert.ok(!reg('1.1.1.1', 10)); assert.ok(reg('1.1.1.1', 3), 'старият акаунт влиза'); assert.ok(reg('2.2.2.2', 11)); t += 865e5; assert.ok(reg('1.1.1.1', 12), 'на другия ден');
});
