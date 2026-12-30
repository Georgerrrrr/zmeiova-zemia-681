// Акаунтът в приложението: вход, стар акаунт от своя свят, ключове за световете, собственост на героите.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createGame } from '../server/game/game.js';
import { createStorage } from '../server/storage.js';
import { startServer } from '../server/index.js';
import { createAccounts } from '../desktop/accounts.js';
import { createHeroStore } from '../desktop/heroes.js';
import { worldKey } from '../client/js/core/accountkey.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'z681-acc-'));
const safeStorage = { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'gnome_libsecret', encryptString: (s) => Buffer.from(s).map((b) => b ^ 7), decryptString: (b) => Buffer.from(b).map((x) => x ^ 7).toString() };
const app = (dir = tmp()) => { const p = app.p.get(dir) || {}; app.p.set(dir, p); return Object.assign(createAccounts({ dir, saves: path.join(dir, 'save'), safeStorage, prefs: () => p, write: (o) => Object.assign(p, o) }), { dir, prefs: p }); }; app.p = new Map();
const join = (g, m, meta = {}) => { const log = [], c = g.connect((o) => log.push(JSON.parse(JSON.stringify(o))), { ip: 'ip' + Math.random(), close() {}, ...meta }); c.receive({ t: 'auth', ...m }); return { log, c, ok: () => !!log.find((x) => x.t === 'authOk'), err: () => log.findLast((x) => x.t === 'error') }; };
const as = (a) => ({ mode: 'app', app: a.key, appUser: a.user, own: a.own });
const H = (n, rev = 1, x = {}) => ({ uid: String(n).padStart(32, '0'), rev, name: 'Крум', classId: 'warrior', race: 'bulgar', level: 3, ...x }), J = (heroes, x = {}) => JSON.stringify({ ver: 1, heroes, gone: [], ...x });

test('нов акаунт, грешна парола, запомняне, изход', () => {
  const a = app(); assert.equal(a.current(), null); assert.equal(a.forWorld('a'.repeat(32)), null);
  assert.throws(() => a.login({ mode: 'login', user: 'Georgi', pass: 'tri-dumi-tuk1' }), /няма акаунт/); assert.throws(() => a.login({ mode: 'register', user: 'a b', pass: 'tri-dumi-tuk1' }), /Името/); assert.throws(() => a.login({}), /Въведи/);
  a.login({ mode: 'register', user: 'Георги', pass: 'tri-dumi-tuk1', keep: true }); const k = a.forWorld('a'.repeat(32)).key;
  assert.ok(!fs.readFileSync(a.file, 'utf8').includes('tri-dumi-tuk1')); assert.notEqual(k, a.forWorld('b'.repeat(32)).key, 'всеки свят има свой ключ'); assert.equal(a.forWorld('../x'), null);
  const b = app(a.dir); b.resume(); assert.equal(b.current().user, 'Георги'); assert.equal(b.forWorld('a'.repeat(32)).key, k);
  b.logout(); const c = app(a.dir); c.resume(); assert.equal(c.current(), null); assert.throws(() => c.login({ mode: 'login', user: 'ГЕОРГИ', pass: 'drugi-dumi-tam1' }), /Грешна/); assert.throws(() => c.login({ mode: 'register', user: 'георги', pass: 'drugi-dumi-tam1' }), /Вече има/);
  c.login({ mode: 'login', user: ' ГЕОРГИ ', pass: 'tri-dumi-tuk1' }); assert.equal(c.forWorld('a'.repeat(32)).key, k); c.logout(); fs.writeFileSync(c.file, '{"acc'); c.save; const d = app(a.dir); assert.ok(d);
});

test('стар акаунт от своя свят влиза със същата парола и си вижда героите', () => {
  const a = app(), dir = path.join(a.dir, 'save'); let g = createGame({ storage: createStorage(dir), now: Date.now });
  const old = join(g, { mode: 'register', user: 'Stariya', pass: 'tri-dumi-tuk1' }); old.c.receive({ t: 'createChar', name: 'Крум', race: 'bulgar', classId: 'warrior' }); g.closeAll(); g.save();
  assert.throws(() => a.login({ mode: 'login', user: 'stariya', pass: 'greshna' }), /Грешна/); assert.throws(() => a.login({ mode: 'register', user: 'stariya', pass: 'greshna' }), /Вече има/);
  a.login({ mode: 'login', user: 'stariya', pass: 'tri-dumi-tuk1' }); assert.equal(a.current().user, 'Stariya');
  g = createGame({ storage: createStorage(dir), now: Date.now }); const me = a.forWorld(g.worldId, true); assert.equal(me.own, true); assert.equal(a.forWorld(g.worldId).own, undefined);
  assert.equal(join(g, as(me)).err().code, 'link', 'own важи само за домакина'); const j = join(g, as(me), { admin: true }); assert.ok(j.ok()); assert.equal(j.log.find((x) => x.t === 'authOk').chars[0].name, 'Крум'); j.c.close();
  assert.ok(join(g, as(a.forWorld(g.worldId))).ok(), 'вече свързан'); assert.ok(join(g, { mode: 'login', user: 'Stariya', pass: 'tri-dumi-tuk1' }).ok(), 'и от браузър с паролата');
});

test('в чужд свят: нов акаунт сам, заето име с парола веднъж', () => {
  const mem = createStorage(tmp()), g = createGame({ storage: mem, now: Date.now }), a = app(), b = app(); a.login({ mode: 'register', user: 'Boris', pass: 'tri-dumi-tuk1' }); b.login({ mode: 'register', user: 'boris', pass: 'drugi-dumi-tam1' });
  const A = a.forWorld(g.worldId), B = b.forWorld(g.worldId); assert.ok(join(g, as(A)).ok()); assert.ok(join(g, as(A)).ok()); assert.equal(join(g, as(B)).err().code, 'link'); assert.ok(!join(g, { mode: 'login', user: 'boris', pass: 'undefined' }).ok());
  assert.ok(!join(g, { ...as(B), mode: 'login', user: 'boris', pass: 'drugi-dumi-tam1' }).ok(), 'чужд акаунт не се взима'); assert.ok(join(g, { ...as(B), mode: 'register', user: 'boris2', pass: 'drugi-dumi-tam1' }).ok()); const again = join(g, as(B)); assert.ok(again.ok(), 'после влиза сам'); assert.ok(join(g, as(A)).ok());
  assert.ok(!join(g, { mode: 'app', app: 'x', appUser: 'boris' }).ok()); assert.ok(!join(g, { mode: 'app', app: A.key, appUser: {} }).ok());
  join(g, { mode: 'register', user: 'Star', pass: 'tri-dumi-tuk9' }); const s = app(); s.login({ mode: 'register', user: 'star', pass: 'tri-dumi-tuk9' }); const S = s.forWorld(g.worldId); assert.equal(join(g, as(S)).err().code, 'link'); assert.ok(join(g, { ...as(S), mode: 'login', user: 'star', pass: 'tri-dumi-tuk9' }).ok()); assert.ok(join(g, as(S)).ok());
});

test('всеки акаунт вижда и носи само своите герои', () => {
  const dir = tmp(), s = createHeroStore(dir), id = (n) => H(n).uid; s.session(false).note(J([H(1), H(2)])); assert.equal(s.orphans().length, 2); s.claim('ana', [id(1)]); s.claim('boris', [id(1), id(2)]);
  assert.deepEqual([s.list('ana').length, s.list('boris').length, s.list('x').length, s.list().length], [1, 1, 0, 2]); const w = s.session(false, '', 'boris'); w.note(J([H(3), H(1, 5)], { gone: [id(1)], mine: [id(1)] }));
  assert.equal(s.list('ana')[0].rev, 1, 'чуждият не се пипа'); assert.deepEqual(createHeroStore(dir).all('boris').heroes.map((h) => h.uid), [id(2), id(3)]); assert.equal(w.asks().length, 0);
  const old = createHeroStore(tmp()); old.session(false).note(J([H(7)])); old.session(false, '', 'ana').note(J([H(7, 2)])); assert.equal(old.list('ana').length, 1, 'светът потвърждава собственика');
});

test('GET /world дава само номера и версията на света', async () => {
  const s = await startServer({ port: 0, host: '127.0.0.1', saveDir: tmp() }); try { const r = await fetch(`http://127.0.0.1:${s.port}/world`); assert.deepEqual(Object.keys(await r.json()), ['id', 'version']); } finally { await s.close(); }
});

test('лесните пароли не стават, а налучкването от много адреси се бави, без да заключи собственика', async () => {
  const { weakPass } = await import('../shared/parola.js'); for (const p of ['1234', '12345678', '87654321', 'qwertyuiop', 'aaaaaaaa', 'abcabcabc', 'parola123', 'Password1!', '19901231', 'ivancho12', 'обичам123']) assert.ok(weakPass(p, 'ivancho'), p);
  for (const p of ['kon-reka-lampa', 'жълтата крава', 'x7Kd93mQ', 'Ivan4o_ot_Varna']) assert.equal(weakPass(p, 'ivancho'), null, p);
  let t = 1.7e12; const { createGame } = await import('../server/game/game.js'), g = createGame({ storage: { load: () => null, save() {}, hash: (p) => p, verify: (a, b) => a === b }, now: () => t });
  const go = (ip, m) => { const log = [], c = g.connect((x) => log.push(x), { ip }); t += 1100; g.tick(); c.receive({ t: 'auth', ...m }); c.close(); return log.find((x) => x.t === 'authOk') ? 'ok' : log.find((x) => x.t === 'error').code; };
  const app = (k) => ({ mode: 'app', app: k.repeat(64), appUser: 'igrach' }); assert.equal(go('dom', app('a')), 'ok'); assert.equal(go('dom', { mode: 'register', user: 'nov', pass: 'parola123' }), 'auth');
  for (let i = 0; i < 10; i++) assert.equal(go('x' + i, app('b')), 'link'); assert.equal(go('x99', app('b')), 'rate', 'друг адрес също чака'); assert.equal(go('dom', app('a')), 'ok', 'собственикът влиза от своя адрес');
  for (let i = 0; i < 40; i++) { go('y' + i, app('b')); } let tries = 0; for (let i = 0; i < 60; i++) if (go('z' + i, app('b')) === 'link') tries++; assert.ok(tries <= 3, 'най-много опит в минута: ' + tries);
  t += 61e3; assert.equal(go('nov', app('a')), 'ok', 'от нов адрес след минута');
});

test('паролата, питана отново в играта, дава същия ключ за света като приложението', () => {
  const w = 'c'.repeat(32); for (const [user, pass] of [['Asen', 'tri-dumi-tuk1'], ['Звезда_9', 'дълга парола на кирилица, над шейсет и четири байта']]) { const a = app(); a.login({ mode: 'register', user, pass }); assert.equal(worldKey(a.current().user, pass, w), a.forWorld(w).key); assert.notEqual(worldKey(user, pass + '1', w), a.forWorld(w).key); }
});
