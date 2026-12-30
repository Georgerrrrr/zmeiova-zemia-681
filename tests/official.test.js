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

test('соло изданието влиза само със служебната си парола; навсякъде другаде тя е твърде лесна', () => {
  for (const local of [true, false]) { const log = [], g = createGame({ storage: { load: () => null, save() {}, hash: (p) => p, verify: (a, b) => a === b, local }, now: () => 1.7e12 }); g.connect((m) => log.push(m), { admin: true }).receive({ t: 'auth', mode: 'register', user: 'solo', pass: 'solo-681' }); assert.equal(log.some((m) => m.t === 'authOk'), local); }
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

test('официален свят: играчът трие само своя акаунт, с парола и ясно „да“; собственикът е пазен', async () => {
  const clock = { t: 1.7e12 }, forgot = [], st = { json: null, load() { return this.json && JSON.parse(this.json); }, save(d) { this.json = JSON.stringify(d); }, forget: (a) => forgot.push(a), hash: (p) => p, verify: (a, b) => a === b }, K = (c) => c.repeat(64);
  let own = null; const mk = (official = true) => createGame({ storage: st, now: () => clock.t, official, owner: () => own }); let g = mk();
  const join = (auth, ip = 'dom') => { const log = [], x = { closed: false }, c = g.connect((m) => log.push(JSON.parse(JSON.stringify(m))), { ip, close: () => { x.closed = true; } }), send = (m) => { clock.t += 1100; g.tick(); c.receive(m); }; send({ t: 'auth', ...auth }); return Object.assign(x, { log, send, of: (t) => log.filter((m) => m.t === t), chars: () => log.findLast((m) => m.chars).chars, err: () => log.findLast((m) => m.t === 'error') }); };
  const pass = 'tri-dumi-tuk1', reg = (user) => ({ mode: 'register', user, pass }), soon = () => new Promise((r) => setTimeout(r, 5)), saved = () => { g.save(); return JSON.parse(st.json); };
  const guest = join({ mode: 'nishto' }); guest.send({ t: 'deleteAccount', sure: true, pass }); assert.ok(guest.err(), 'без вход няма какво да се трие');
  const a = join(reg('krum')), b = join(reg('boris')); hero(a, 'Крум'); hero(a, 'Втори'); hero(b, 'Борис'); const tok = a.of('authOk')[0]; assert.equal(tok.official, true);
  a.send({ t: 'enter', charId: a.chars()[0].id }); b.send({ t: 'enter', charId: b.chars()[0].id }); a.send({ t: 'party', op: 'invite', name: 'Борис' }); b.send({ t: 'party', op: 'accept' }); assert.ok(b.of('party').at(-1).members);
  const p = [...g.world.players.values()].find((q) => q.name === 'Крум'), whole = () => { const d = saved(); return d.accounts.length === 2 && d.chars.length === 3; };
  for (const m of [{ pass }, { sure: true }, { sure: 1, pass }, { sure: true, pass: 'greshna-parola' }, { sure: true, pass: { length: 9 } }, { sure: true, pass: ['x'], app: K('a') }, { sure: true, pass, user: 'boris', key: 'boris' }].slice(0, 6)) a.send({ t: 'deleteAccount', ...m }); await soon(); assert.ok(whole()); assert.equal(a.closed, false); assert.ok(a.err().msg);
  p.combatUntil = clock.t + 60000; a.send({ t: 'deleteAccount', sure: true, pass, user: 'boris', account: 'boris' }); await soon(); // и насред бой; чуждото име не значи нищо
  assert.equal(a.of('accountGone').length, 1); assert.ok(a.closed); const d = saved(); assert.deepEqual(d.accounts.map((x) => x.key), ['boris']); assert.deepEqual(d.chars.map((x) => x.name), ['Борис']); assert.deepEqual(forgot.map((x) => x.key), ['krum']);
  assert.ok(!/крум|krum|втори/i.test(st.json), 'нищо негово не остава в записа'); assert.equal(b.of('party').at(-1).members, null); assert.equal(b.closed, false); assert.ok(![...g.world.players.values()].some((q) => q.name === 'Крум'));
  assert.ok(join({ mode: 'token', token: tok.token }).err(), 'жетонът не важи'); assert.ok(join({ mode: 'login', user: 'krum', pass }).err()); g = mk(); assert.ok(join({ mode: 'login', user: 'krum', pass }).err(), 'и след рестарт');
  const again = join(reg('krum')); assert.deepEqual(again.chars(), []); hero(again, 'Крум'); assert.equal(again.chars().length, 1, 'името е свободно');
  // акаунт от приложението: ключът от паролата за този свят
  const app = join({ mode: 'app', app: K('a'), appUser: 'Asen' }); app.send({ t: 'deleteAccount', sure: true, app: K('b') }); app.send({ t: 'deleteAccount', sure: true, pass: K('a') }); assert.equal(app.closed, false); app.send({ t: 'deleteAccount', sure: true, app: K('a') }); await soon(); assert.ok(app.closed);
  // собственикът
  const o = join({ mode: 'app', app: K('c'), appUser: 'Stopan' }); own = { name: 'stopan', at: clock.t, fits: () => false }; o.send({ t: 'deleteAccount', sure: true, app: K('c') }); await soon(); assert.equal(o.closed, false); assert.match(o.err().msg, /собственика/); assert.ok(saved().accounts.some((x) => x.key === 'stopan')); own = null;
  // налучкване: след 10 грешни и вярната чака, макар адресът да е познат
  const t = join(reg('tervel'), 'drug'); for (let i = 0; i < 10; i++) t.send({ t: 'deleteAccount', sure: true, pass: 'greshna' + i }); t.send({ t: 'deleteAccount', sure: true, pass }); assert.equal(t.err().code, 'rate'); await soon(); assert.equal(t.closed, false); clock.t += 61000; t.send({ t: 'deleteAccount', sure: true, pass }); await soon(); assert.ok(t.closed);
  // жетонът (презареждане, ново влизане на отворена игра) не дава нови опити нито тук, нито на входа
  const k = join(reg('kubrat'), 'k1'); for (let i = 0; i < 10; i++) k.send({ t: 'deleteAccount', sure: true, pass: 'greshna' + i }); clock.t += 6000; k.send({ t: 'deleteAccount', sure: true, pass: 'greshna' }); /* 11-а: чака 10 сек */ const k2 = join({ mode: 'token', token: k.of('authOk')[0].token }, 'k1'); assert.equal(k2.of('authOk').length, 1); k2.send({ t: 'deleteAccount', sure: true, pass }); assert.equal(k2.err().code, 'rate');
  assert.equal(join({ mode: 'login', user: 'kubrat', pass }, 'k2').err().code, 'rate', 'и чужд адрес още чака'); const k3 = join({ mode: 'login', user: 'kubrat', pass }, 'k1'); assert.equal(k3.of('authOk').length, 1); k3.send({ t: 'deleteAccount', sure: true, pass }); assert.equal(k3.err().code, 'rate', 'дори вход с парола не нулира опитите за изтриване');
  g = mk(false); const f = join(reg('priyatel')); f.send({ t: 'deleteAccount', sure: true, pass }); await soon(); assert.equal(f.closed, false, 'в свят на приятел не важи');
});
