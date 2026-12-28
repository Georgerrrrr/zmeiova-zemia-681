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
  const join = (user, mode = 'register') => { const log = [], c = g.connect((m) => log.push(JSON.parse(JSON.stringify(m))), { ip: user }); const send = (m) => { clock.t += 1100; g.tick(); c.receive(m); }; send({ t: 'auth', mode, user, pass: 'tayna1' }); return { log, send, close: () => c.close(), chars: () => log.findLast((m) => m.chars).chars, of: (t) => log.filter((m) => m.t === t) }; };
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
    send({ t: 'auth', mode: 'register', user: 'domakin', pass: 'tayna1' }); await until((m) => m.t === 'authOk'); send({ t: 'createChar', name: 'Домакин', race: 'bulgar', classId: 'warrior', look: {} });
    const { chars } = await until((m) => m.t === 'chars' && m.chars.length); send({ t: 'enter', charId: chars[0].id }); const w = await until((m) => m.t === 'welcome');
    assert.equal(!!w.admin, !official); ws.close(); await s.close(); fs.rmSync(dir, { recursive: true });
  }
});
