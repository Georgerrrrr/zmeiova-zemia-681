// Доклади за бъгове (F2): приемане при домакина и качване в GitHub (срещу фалшив GitHub на този компютър).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import http from 'node:http';
import WebSocket from 'ws';
import { startServer } from '../server/index.js';
import { createReports as createInbox, parseReport, ID_RE, MAX_BODY, MAX_ON_DISK, pruneReports } from '../server/reports.js';
import { createReports as createUploader, createVault, blobSha, repoName, apiFor, receiverUrl, DEFAULT_REPO } from '../desktop/reports.js';
import { REPORT_URL } from '../shared/constants.js';
import worker, { prune } from '../cloud/doklad-worker.js';

const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(3000, 7), Buffer.from([0xff, 0xd9])]);
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'z681-rep-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const good = (o = {}) => ({ kind: 'bug', text: 'Глиганът виси във въздуха.', info: { level: 3 }, shot: JPG.toString('base64'), ...o });
const until = async (fn, ms = 5000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (await fn()) return; await new Promise((r) => setTimeout(r, 15)); } assert.fail('не дочака: ' + fn); };
const ls = (d) => { try { return fs.readdirSync(d); } catch { return []; } };

/** Само приемникът, с жетони a, b, … и управляем час. */
async function inbox(t, opt = {}) {
  const dir = path.join(tmp(t), 'reports'), clock = { t: Date.UTC(2026, 11, 25, 17, 30, 12) };
  const h = createInbox({ dir, userOf: (k) => (/^[a-z]$/.test(k) ? 'user-' + k : null), version: '9.9', now: () => clock.t, ...opt });
  const srv = http.createServer(h); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); t.after(() => { srv.closeAllConnections(); srv.close(); });
  const url = `http://127.0.0.1:${srv.address().port}/report`;
  const post = async (body, token = 'a') => { const r = await fetch(url, { method: 'POST', headers: { 'x-681-token': token }, body: typeof body === 'string' ? body : JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
  return { dir, clock, post, url, port: srv.address().port };
}

test('доклад: записва се цял, без адреси и лични пътища', async (t) => {
  const got = [], { dir, post } = await inbox(t, { onReport: (id) => got.push(id) });
  const r = await post(good({ info: { level: 3, x: 1.5, solo: false, quests: [{ id: 'q1', progress: [1, 2] }], password: 'тайна', errors: ['boom https://abc-def.trycloudflare.com/js/main.js:5 от 192.168.1.7:8080', 'C:\\Users\\Ivan\\game.js', 5], gpu: 'x'.repeat(5000), target: { a: { b: { c: { d: 1 } } } } } }));
  assert.equal(r.status, 200); assert.match(r.id, ID_RE); assert.deepEqual(got, [r.id]);
  assert.deepEqual(ls(path.join(dir, r.id)).sort(), ['report.json', 'shot.jpg']); assert.ok(fs.readFileSync(path.join(dir, r.id, 'shot.jpg')).equals(JPG));
  const s = fs.readFileSync(path.join(dir, r.id, 'report.json'), 'utf8'), j = JSON.parse(s);
  assert.equal(j.text, 'Глиганът виси във въздуха.'); assert.equal(j.kind, 'bug'); assert.equal(j.server, '9.9'); assert.equal(j.shot, true); assert.deepEqual(j.info.quests, [{ id: 'q1', progress: [1, 2] }]); assert.equal(j.info.gpu.length, 300);
  assert.doesNotMatch(s, /trycloudflare|192\.168|Ivan|тайна|user-a/); assert.match(j.info.errors[0], /^boom \/js\/main\.js:5/);
  const n = await post(good({ shot: null, kind: 'idea' })); assert.deepEqual(ls(path.join(dir, n.id)), ['report.json']);
});
test('доклад: лошо съдържание се отказва и не оставя следа', async (t) => {
  const { dir, post, clock } = await inbox(t);
  const bad = ['', '{', '[]', 'null', '"x"', good({ kind: 'x' }), good({ kind: '__proto__' }), good({ text: '' }), good({ text: ' \n ' }), good({ text: 5 }), good({ text: 'а'.repeat(2001) }), good({ info: [] }), good({ info: 'x' })];
  for (const b of bad) { const r = await post(b); assert.equal(r.status, 400, JSON.stringify(b)); assert.equal(r.code, 'bad'); }
  for (const shot of [5, {}, '', 'не е base64', '../../x', Buffer.from('<script>alert(1)</script>').toString('base64'), Buffer.from('\x89PNG\r\n\x1a\n0000').toString('base64'), JPG.toString('base64').slice(1)]) assert.equal((await post(good({ shot }))).code, 'shot', String(shot).slice(0, 30));
  assert.deepEqual(ls(dir), []); clock.t++;
  assert.equal((await post(good({ text: 'а'.repeat(2000) }))).status, 200, 'отказаните не изяждат лимита');
});
test('доклад: пътища и номера от клиента не се слушат', async (t) => {
  const { dir, post } = await inbox(t);
  const r = await post('{"kind":"bug","text":"x","id":"../../../evil","shot":null,"info":{"__proto__":{"a":1},"id":"../../evil","name":"../../etc/passwd","quests":[{"id":"../..","__proto__":{"z":1}}]}}');
  assert.match(r.id, ID_RE); assert.deepEqual(ls(dir), [r.id]); assert.deepEqual(ls(path.dirname(dir)), ['reports']); assert.equal({}.a, undefined); assert.equal({}.z, undefined);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, r.id, 'report.json'))).info.id, undefined);
});
test('доклад: колкото иска човекът, жетон и метод', async (t) => {
  const { dir, post, clock, url } = await inbox(t);
  for (let i = 0; i < 40; i++) assert.equal((await post(good({ shot: null }))).status, 200);
  assert.equal((await post(good(), 'b')).status, 200, 'другият акаунт не страда');
  clock.t += 601e3; assert.equal((await post(good())).status, 200);
  for (const k of ['', 'чужд'.length + 'x', 'A', 'z'.repeat(500)]) assert.equal((await post(good(), k)).code, 'auth');
  assert.equal((await fetch(url, { method: 'PUT' })).status, 405); assert.deepEqual(await (await fetch(url)).json(), { ok: true, collects: false }); assert.equal(ls(dir).length, 42);
  const o = await fetch(url, { method: 'OPTIONS' }); assert.equal(o.status, 204); assert.match(o.headers.get('access-control-allow-headers'), /x-681-token/);
});
test('доклад: до 300 на диска', async (t) => {
  const { dir, post } = await inbox(t);
  // в срока от 90 дни: иначе чистенето при създаването на приемника ги трие по средата на теста
  for (let i = 0; i < MAX_ON_DISK - 1; i++) fs.mkdirSync(path.join(dir, `20261201-000000-${i.toString(16).padStart(8, '0')}`), { recursive: true });
  assert.equal((await post(good())).status, 200); const r = await post(good()); assert.equal(r.status, 507); assert.equal(r.code, 'full'); assert.equal(ls(dir).length, MAX_ON_DISK);
  fs.writeFileSync(path.join(dir, '20261201-000000-00000005', 'sent'), ''); assert.equal((await post(good())).status, 200); // качен доклад прави място, некачените остават
  assert.equal(ls(dir).length, MAX_ON_DISK); assert.ok(!fs.existsSync(path.join(dir, '20261201-000000-00000005'))); assert.ok(fs.existsSync(path.join(dir, '20261201-000000-00000000')));
});
/** Суров HTTP: праща каквото му кажем и връща отговора. */
const rawPost = (port, head, chunks, hang) => new Promise((ok) => {
  const s = net.connect(port, '127.0.0.1', async () => { s.write(`POST /report HTTP/1.1\r\nHost: x\r\nx-681-token: a\r\n${head}\r\n\r\n`); for (const c of chunks) if (!s.destroyed) await new Promise((r) => s.write(c, r)); if (hang) { s.destroy(); ok(out); } });
  let out = ''; s.on('data', (b) => { out += b; }); s.on('error', () => {}); s.on('close', () => ok(out)); setTimeout(() => s.destroy(), 6000).unref();
});
test('доклад: огромно тяло спира на 3 MB, обявено или не', async (t) => {
  const { dir, port, post } = await inbox(t);
  assert.match(await rawPost(port, `Content-Length: ${50e6}`, ['{']), /^HTTP\/1\.1 413/);
  const mb = 'a'.repeat(1 << 20), chunk = `${mb.length.toString(16)}\r\n${mb}\r\n`;
  assert.match(await rawPost(port, 'Transfer-Encoding: chunked', [chunk, chunk, chunk, chunk]), /^HTTP\/1\.1 413/);
  assert.deepEqual(ls(dir), []);
  const shot = Buffer.concat([JPG.subarray(0, 4), Buffer.alloc(2.2e6)]).toString('base64'); assert.ok(shot.length < MAX_BODY); assert.equal((await post(good({ shot }))).status, 200);
});
test('доклад: прекъсната връзка не оставя нищо и не заключва играча', async (t) => {
  const { dir, port, post } = await inbox(t), body = JSON.stringify(good());
  await rawPost(port, `Content-Length: ${Buffer.byteLength(body)}`, [body.slice(0, 900)], true);
  await until(async () => (await post(good())).status === 200); assert.equal(ls(dir).length, 1);
});
test('доклад: останките от спрян запис се чистят', async (t) => {
  const dir = path.join(tmp(t), 'reports'); fs.mkdirSync(path.join(dir, '.tmp-x'), { recursive: true }); createInbox({ dir, userOf: () => null }); await until(() => !ls(dir).length);
  assert.throws(() => parseReport('{"kind":"bug"}'));
});
test('доклад през истинския сървър: само с жетон на влязъл играч', async (t) => {
  const saveDir = fs.mkdtempSync(path.join(os.tmpdir(), 'z681-rep-')), srv = await startServer({ port: 0, host: '127.0.0.1', saveDir }), log = []; t.after(async () => { await srv.close(); fs.rmSync(saveDir, { recursive: true, force: true }); });
  const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`); ws.on('message', (m) => log.push(JSON.parse(m))); await new Promise((r) => ws.on('open', r));
  ws.send(JSON.stringify({ t: 'auth', mode: 'register', user: 'dokladchik', pass: 'tri-dumi-tuk1' })); await until(() => log.some((m) => m.t === 'authOk')); const { token } = log.find((m) => m.t === 'authOk');
  const post = (tk) => fetch(`http://127.0.0.1:${srv.port}/report`, { method: 'POST', headers: tk ? { 'x-681-token': tk } : {}, body: JSON.stringify(good()) });
  assert.equal((await post()).status, 401); assert.equal((await post('f'.repeat(48))).status, 401);
  const r = await (await post(token)).json(); assert.ok(r.ok); assert.ok(fs.existsSync(path.join(saveDir, 'reports', r.id, 'shot.jpg')));
  assert.equal((await fetch(`http://127.0.0.1:${srv.port}/reports/${r.id}/report.json`)).status, 404, 'докладите не се дават навън');
  ws.close(); await until(async () => (await post(token)).status === 401);
});

// ---------- качване ----------
const KEY = 'github_pat_' + 'Ab1'.repeat(10);
async function fakeGitHub(t) {
  const g = { files: new Map(), log: [], commits: 0, fail: [], priv: true, key: KEY };
  const srv = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    const say = (c, o, h) => { res.writeHead(c, { 'Content-Type': 'application/json', ...h }); res.end(JSON.stringify(o)); };
    g.log.push(`${req.method} ${req.url}`);
    if (req.headers.authorization !== `Bearer ${g.key}`) return say(401, { message: 'Bad credentials' });
    if (req.url === '/repos/ivan/dokladi') return g.down ? say(g.down, { message: 'down' }) : say(200, { private: g.priv, permissions: { push: true } });
    const u = new URL(req.url, 'http://x'), c = '/repos/ivan/dokladi/contents/';
    if (u.pathname === '/repos/ivan/dokladi/commits') { // като истинския: по един на страница, а броят е в Link
      if (!g.commits) return say(409, { message: 'Git Repository is empty.' }); assert.equal(u.searchParams.get('per_page'), '1'); assert.match(u.searchParams.get('since'), /T00:00:00Z$/);
      return say(200, [{}], g.commits > 1 ? { link: `<${g.api}${u.pathname}?path=reporti&per_page=1&page=2>; rel="next", <${g.api}${u.pathname}?path=reporti&per_page=1&page=${g.commits}>; rel="last"` } : {});
    }
    const kids = req.method === 'GET' && u.pathname.startsWith(c) ? [...g.files].filter(([k]) => k.startsWith(u.pathname.slice(c.length) + '/')) : [];
    if (kids.length) return say(200, kids.map(([k, f]) => ({ name: k.split('/').pop(), sha: blobSha(f), size: f.length })));
    const p = /^\/repos\/ivan\/dokladi\/contents\/(reporti\/.+)$/.exec(req.url)?.[1]; if (!p) return say(404, { message: 'Not Found' });
    const old = g.files.get(p);
    if (req.method === 'GET') return old ? say(200, { sha: blobSha(old) }) : say(404, { message: 'Not Found' });
    if (g.readOnly) return say(403, { message: 'Resource not accessible by personal access token' });
    const b = JSON.parse(raw); if (!b.message || typeof b.content !== 'string') return say(422, { message: 'Invalid request.' });
    const f = g.fail.shift();
    if (typeof f === 'number') return say(f, { message: 'fail' }); if (f?.wait) return say(403, { message: 'slow' }, { 'retry-after': '60' });
    if (old && b.sha !== blobSha(old)) return say(422, { message: 'Invalid request.\n\n"sha" wasn\'t supplied.' });
    g.files.set(p, Buffer.from(b.content, 'base64')); g.commits++; g.message = b.message;
    if (f === 'cut') return req.socket.destroy(); // записано, но отговорът се губи
    say(old ? 200 : 201, {});
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); t.after(() => { srv.closeAllConnections(); srv.close(); }); g.api = `http://127.0.0.1:${srv.address().port}`; return g;
}
function uploader(t, g, cfg = { repo: 'ivan/dokladi', key: KEY }) {
  const dir = path.join(tmp(t), 'reports'), states = []; let mem = cfg;
  const make = () => createUploader({ dir, api: g.api, fetch, delays: [1, 1], onState: (s) => states.push(s), vault: { load: () => mem, save: (c) => { mem = c; return true; }, clear: () => { mem = null; } } });
  const add = (n, shot = true) => { const id = `20261225-17301${n}-0000000${n}`; fs.mkdirSync(path.join(dir, id), { recursive: true }); fs.writeFileSync(path.join(dir, id, 'report.json'), JSON.stringify({ id, text: 'тайно ' + n })); if (shot) fs.writeFileSync(path.join(dir, id, 'shot.jpg'), JPG); return id; };
  return { dir, states, make, add, sent: (id) => fs.existsSync(path.join(dir, id, 'sent')), up: make() };
}
test('качване: снимката първо, после текстът, веднъж', async (t) => {
  const g = await fakeGitHub(t), u = uploader(t, g), a = u.add(1), b = u.add(2, false);
  fs.mkdirSync(path.join(u.dir, '.tmp-x')); fs.mkdirSync(path.join(u.dir, 'чужда папка'));
  assert.equal((await u.up.refresh()).pending, 2); await Promise.all([u.up.run(), u.up.run()]);
  assert.deepEqual(g.log.filter((l) => l.startsWith('PUT')).map((l) => l.split('/').slice(-2).join('/')), [`${a}/shot.jpg`, `${a}/report.json`, `${b}/report.json`]);
  assert.ok(u.sent(a) && u.sent(b)); assert.ok(g.files.get(`reporti/${a}/shot.jpg`).equals(JPG)); assert.doesNotMatch(g.message, /тайно/);
  const s = await u.up.refresh(); assert.equal(s.pending, 0); assert.equal(s.error, ''); g.log.length = 0; await u.make().run(); assert.deepEqual(g.log, [], 'изпратените не се пипат');
});
test('качване: 409, 500 и изгубен отговор се повтарят без дублиране', async (t) => {
  const g = await fakeGitHub(t), u = uploader(t, g), a = u.add(1), b = u.add(2);
  g.fail = [409, 500, null, 'cut', null, 502, 409]; await u.up.run();
  assert.ok(u.sent(a) && u.sent(b), (await u.up.refresh()).error); assert.equal(g.commits, 4); assert.equal(g.files.size, 4);
});
test('качване: спряло по средата продължава при следващото пускане', async (t) => {
  const g = await fakeGitHub(t), u = uploader(t, g), a = u.add(1);
  g.fail = [null, 500, 500, 500]; await u.up.run(); assert.ok(!u.sent(a)); assert.match((await u.up.refresh()).error, /затруднение/); assert.equal(g.files.size, 1);
  await u.make().run(); assert.ok(u.sent(a)); assert.equal(g.commits, 2, 'снимката не е записана втори път');
});
test('качване: 401, публично хранилище, изчакване и липса на връзка спират тихо', async (t) => {
  const g = await fakeGitHub(t), u = uploader(t, g), a = u.add(1), err = async () => (await u.up.refresh()).error;
  g.key = 'друг'; await u.up.run(); assert.match(await err(), /не приема ключа/); assert.equal(g.log.length, 1, 'грешен ключ не се чука повторно');
  g.key = KEY; g.priv = false; await u.up.run(); assert.match(await err(), /публично/); assert.equal(g.files.size, 0); g.priv = true;
  g.fail = [{ wait: true }]; await u.up.run(); assert.match(await err(), /изчакаме/); const n = g.log.length; await u.up.run(); assert.equal(g.log.length, n);
  const off = createUploader({ dir: u.dir, api: 'http://127.0.0.1:1', fetch, delays: [1], vault: { load: () => ({ repo: 'ivan/dokladi', key: KEY }) } }); await off.run(); assert.match((await off.refresh()).error, /Няма връзка/); assert.ok(!u.sent(a));
});
test('свързване: проверява преди запис; ключът не излиза никъде', async (t) => {
  const g = await fakeGitHub(t), u = uploader(t, g, null), a = u.add(1), out = [], real = console.error; console.error = (...x) => out.push(x.join(' ')); t.after(() => { console.error = real; });
  await u.up.run(); assert.equal(g.log.length, 0); assert.ok(!u.sent(a));
  const wrong = 'ghp_' + 'Z'.repeat(36), all = [];
  for (const [c, re] of [[{ repo: 'x', key: KEY }, /име\/хранилище/], [{ repo: 'ivan/dokladi', key: 'къс' }, /не прилича/], [{ repo: 'ivan/dokladi', key: wrong + '\r\nX: 1' }, /не прилича/], [{ repo: 'ivan/dokladi', key: wrong }, /не приема/], [{ repo: 'ivan/nyama', key: KEY }, /Няма такова/], [undefined, /име\/хранилище/]]) await assert.rejects(u.up.connect(c), (e) => { all.push(e.stack, JSON.stringify(e), String(e.cause)); return re.test(e.message); });
  assert.equal((await u.up.refresh()).connected, false);
  const no = (c, re) => assert.rejects(u.up.connect({ key: KEY, ...c }), re), n = g.log.length;
  await no({ repo: 'Georgerrrrr/zmeiova-zemia-681' }, /на самата игра/); await no({ repo: 'https://github.com/georgerrrrr/Zmeiova-Zemia-681.git' }, /на самата игра/); assert.equal(g.log.length, n, 'без заявка');
  g.priv = false; await no({ repo: 'ivan/dokladi' }, /публично/); g.priv = true; g.readOnly = true; await no({ repo: 'ivan/dokladi' }, /Read and write/); g.readOnly = false;
  assert.equal(g.files.size, 0); assert.deepEqual([(await u.up.refresh()).repo, (await u.up.refresh()).connected], [DEFAULT_REPO, false]);
  const s = await u.up.connect({ repo: 'https://github.com/ivan/dokladi.git', key: ` ${KEY}\n` }); assert.ok(s.connected && s.saved); await until(() => u.sent(a));
  const d = await u.up.disconnect(); assert.equal(d.connected, false); assert.equal((await u.make().refresh()).connected, false);
  assert.doesNotMatch(JSON.stringify([s, d, u.states, all, out]), new RegExp(`${KEY}|${wrong}`));
  for (const x of ['a/..', '../b', 'a/b/c', 'https://evil.com/a/b', 'a/b?x=1']) assert.throws(() => repoName(x), x);
});
test('ключ: без шифроване не се записва; чужд или повреден запис иска нов ключ', () => {
  let prefs, on = false; const safeStorage = { isEncryptionAvailable: () => on, getSelectedStorageBackend: () => 'gnome_libsecret', encryptString: (s) => Buffer.from([...s].reverse().join('')), decryptString: (b) => [...b.toString()].reverse().join('') };
  const v = createVault({ safeStorage, read: () => prefs, write: (p) => { prefs = p; return true; } });
  assert.equal(v.save({ repo: 'a/b', key: KEY }), false); assert.deepEqual(prefs, { repo: 'a/b' });
  on = true; assert.equal(v.save({ repo: 'a/b', key: KEY }), true); assert.ok(!JSON.stringify(prefs).includes(KEY)); assert.deepEqual(v.load(), { repo: 'a/b', key: KEY });
  prefs.key = 'AAAA'; assert.deepEqual(v.load(), { repo: 'a/b', broken: true }); v.clear(); assert.equal(prefs, undefined);
});
test('друг адрес на API: само за проба и само на този компютър', () => {
  const Z681_GH_API = 'http://127.0.0.1:9';
  assert.equal(apiFor({ packaged: false, env: { Z681_GH_API } }), Z681_GH_API); assert.equal(apiFor({ packaged: true, env: { Z681_GH_API } }), undefined); assert.equal(apiFor({ packaged: true, env: { Z681_GH_API, Z681_CHECK: '1' } }), Z681_GH_API);
  for (const x of ['http://evil.com', 'http://127.0.0.1:9.evil.com', 'http://127.0.0.1:9@evil.com']) assert.equal(apiFor({ packaged: false, env: { Z681_GH_API: x } }), undefined);
});

test('предаване: докладът от чужд свят стига до домакина, който събира, веднъж и без акаунт', async (t) => {
  let on = false; const box = await inbox(t, { collects: () => on }), g = await fakeGitHub(t), u = uploader(t, g, null), origin = `http://127.0.0.1:${box.port}`;
  const id = '20261225-173011-0000000a', d = path.join(u.dir, id); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'report.json'), JSON.stringify({ id, ...good(), shot: true })); fs.writeFileSync(path.join(d, 'shot.jpg'), JPG);
  assert.equal(await u.up.forward(origin), 0, 'домакин без ключ не приема'); assert.ok(!u.sent(id)); assert.equal((await fetch(box.url, { method: 'POST', headers: { 'x-681-forward': '1' }, body: '{}' })).status, 401);
  on = true; assert.deepEqual(await Promise.all([u.up.forward(origin), u.up.forward(origin)]), [1, 1]); assert.ok(u.sent(id));
  const got = ls(box.dir).filter((n) => ID_RE.test(n)); assert.equal(got.length, 1); assert.ok(fs.readFileSync(path.join(box.dir, got[0], 'shot.jpg')).equals(JPG)); assert.equal(await u.up.forward(origin), 0);
  let last; for (let i = 0; i < 21; i++) last = await fetch(box.url, { method: 'POST', headers: { 'x-681-forward': '1' }, body: JSON.stringify(good({ shot: null })) }); assert.equal(last.status, 200, 'гостите пращат колкото искат');
  const mine = uploader(t, g), k = mine.add(3); assert.equal(await mine.up.forward(origin), 0, 'със свой ключ не минава през чужд'); assert.ok(!mine.sent(k));
});

// ---------- приемникът в Cloudflare (cloud/doklad-worker.js) ----------
/** Worker-ът зад истински HTTP; единствената му врата навън е фалшивият GitHub, всичко друго гърми. */
let nextIp = 1;
async function receiver(t, g, env = {}) {
  const real = globalThis.fetch, logs = [], err = console.error; console.error = (...a) => logs.push(a.join(' '));
  globalThis.fetch = (u, o) => { const s = String(u); if (/^http:\/\/127\.0\.0\.1:/.test(s)) return real(u, o); assert.ok(s.startsWith('https://api.github.com/repos/ivan/'), 'чужд адрес: ' + s); assert.ok(o.headers['User-Agent'], 'GitHub отказва без User-Agent'); assert.equal(o.redirect, 'manual'); return real(g.api + s.slice('https://api.github.com'.length), o); };
  t.after(() => { globalThis.fetch = real; console.error = err; });
  const b = { env: { GITHUB_KEY: KEY, REPO: 'ivan/dokladi', ...env }, ip: `10.9.0.${nextIp++}`, logs, answers: [], cut: 0 };
  const srv = http.createServer(async (req, res) => {
    const parts = []; for await (const c of req) parts.push(c);
    const r = await worker.fetch(new Request('https://x.workers.dev' + req.url, { method: req.method, headers: { ...req.headers, 'cf-connecting-ip': b.ip }, body: parts.length ? Buffer.concat(parts) : undefined }), b.env, { waitUntil() {} });
    const text = await r.text(); b.answers.push(text); if (b.cut-- > 0) return req.socket.destroy(); // приет, но отговорът се губи
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(text);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); t.after(() => { srv.closeAllConnections(); srv.close(); });
  b.url = `http://127.0.0.1:${srv.address().port}/report`;
  b.post = async (body) => { const r = await real(b.url, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }); return { status: r.status, wait: r.headers.get('retry-after'), cors: r.headers.get('access-control-allow-origin'), ...(await r.json()) }; };
  b.noKey = () => assert.doesNotMatch(JSON.stringify([b.answers, logs]) + [...g.files.values()].map((x) => x.toString('latin1')).join(), new RegExp(KEY));
  return b;
}
const RID = '20261225-173011-000000aa';
test('приемник: доклад със снимка влиза цял, чист и без следа от ключ и адрес', async (t) => {
  const g = await fakeGitHub(t), b = await receiver(t, g);
  assert.deepEqual(await (await fetch(b.url)).json(), { ok: true, collects: true }); assert.equal(g.files.size, 0, 'проверката не записва');
  const r = await b.post(good({ id: RID, info: { level: 3, password: 'тайна', errors: ['от 192.168.1.7:80 C:\\Users\\Ivan\\x.js'] } }));
  assert.deepEqual([r.status, r.ok, r.id, r.cors], [200, true, RID, '*']); assert.ok(g.files.get(`reporti/${RID}/shot.jpg`).equals(JPG));
  const s = g.files.get(`reporti/${RID}/report.json`).toString(), j = JSON.parse(s); assert.equal(j.text, good().text); assert.equal(j.shot, true); assert.deepEqual(j.info, { level: 3, errors: ['от * C:\\Users\\*\\x.js'] }); assert.ok(!s.includes(b.ip));
  assert.deepEqual(g.log.filter((l) => l.startsWith('PUT') && !l.endsWith('proba')).map((l) => l.split('/').pop()), ['shot.jpg', 'report.json']);
  const n = await b.post(good({ shot: null })); assert.match(n.id, ID_RE); assert.ok(g.files.has(`reporti/${n.id}/report.json`));
  const o = await fetch(b.url, { method: 'OPTIONS' }); assert.equal(o.status, 204); assert.match(o.headers.get('access-control-allow-headers'), /content-type/);
  assert.equal((await fetch(b.url, { method: 'PUT' })).status, 405); assert.match((await (await fetch(b.url.replace('/report', '/'))).json()).msg, /\/report/); b.noKey();
});
test('приемник: същият номер не прави втори доклад, дори наведнъж или след прекъсване', async (t) => {
  const g = await fakeGitHub(t), b = await receiver(t, g);
  const two = await Promise.all([b.post(good({ id: RID })), b.post(good({ id: RID }))]); assert.deepEqual(two.map((r) => r.id), [RID, RID]); assert.equal(g.commits, 2);
  assert.ok((await b.post(good({ id: RID, text: 'друг текст' }))).ok); assert.equal(g.commits, 2); assert.doesNotMatch(g.files.get(`reporti/${RID}/report.json`).toString(), /друг/);
  const id = RID.replace('aa', 'bb'); g.fail = [null, 500, 500, 500]; const r = await b.post(good({ id })); assert.deepEqual([r.status, r.code], [503, 'busy']); assert.ok(g.files.has(`reporti/${id}/shot.jpg`) && !g.files.has(`reporti/${id}/report.json`));
  assert.ok((await b.post(good({ id }))).ok); assert.equal(g.commits, 4, 'снимката не се качва втори път');
  g.fail = ['cut', 409, 'cut']; assert.ok((await b.post(good({ id: RID.replace('aa', 'cc') }))).ok); assert.equal(g.commits, 6); assert.equal(g.files.size, 6); b.noKey();
});
test('приемник: отказва същото като сървъра и нищо не стига до GitHub', async (t) => {
  const g = await fakeGitHub(t), b = await receiver(t, g), a = JPG.toString('base64');
  const bodies = ['', '{', '[]', 'null', '"x"', ...[{ kind: 'x' }, { kind: '__proto__' }, { text: '' }, { text: ' \n ' }, { text: 5 }, { text: 'а'.repeat(2001) }, { info: [] }, { info: 'x' }, ...[5, {}, '', 'не е base64', '../../x', '/9j/', a.slice(1), a.slice(0, 40) + '"},{', Buffer.from('\x89PNG\r\n\x1a\n0000').toString('base64')].map((shot) => ({ shot }))].map((o) => JSON.stringify(good(o)))];
  for (const [i, x] of bodies.entries()) { b.ip = `10.8.${i}.1`; let code; try { parseReport(x); } catch (e) { code = e.code; } assert.ok(code, x.slice(0, 60)); const r = await b.post(x); assert.deepEqual([r.status, r.code], [400, code], x.slice(0, 80)); }
  for (const [i, id] of ['../../evil', RID + '\n', 'a'.repeat(24), 5, [RID]].entries()) { b.ip = `10.7.${i}.1`; assert.equal((await b.post(good({ id }))).code, 'bad'); }
  const ask = (headers, body) => worker.fetch(new Request('https://x.workers.dev/report', { method: 'POST', duplex: 'half', headers: { 'cf-connecting-ip': '10.6.0.1', ...headers }, body }), b.env);
  let read = 0; const flood = () => new ReadableStream({ pull(c) { read++; c.enqueue(new Uint8Array(1 << 20).fill(97)); } }, { highWaterMark: 0 });
  assert.equal((await ask({ 'content-length': String(50e6) }, flood())).status, 413); assert.equal(read, 0, 'обявеното огромно тяло не се чете');
  assert.equal((await ask({}, flood())).status, 413); assert.ok(read <= 5, `прочетени ${read} MB`); assert.deepEqual(g.log, []);
  b.ip = '10.6.0.9'; const big = Buffer.concat([JPG.subarray(0, 4), Buffer.alloc(2.2e6)]); assert.ok((await b.post(good({ id: RID, shot: big.toString('base64') }))).ok); assert.ok(g.files.get(`reporti/${RID}/shot.jpg`).equals(big));
});
test('приемник: лимит по адрес, дневен таван и допълнителен лимит на Cloudflare', async (t) => {
  const g = await fakeGitHub(t), b = await receiver(t, g), one = () => b.post(good({ shot: null }));
  b.ip = '2001:db8:1:2::5'; for (let i = 0; i < 100; i++) assert.equal((await one()).status, 200);
  b.ip = '2001:db8:1:2:9:9:9:9'; const n = g.log.length, r = await one(); assert.deepEqual([r.status, r.code], [429, 'rate']); assert.ok(Number(r.wait) > 0); assert.equal(g.log.length, n);
  b.ip = '2001:db8:1:3::5'; assert.equal((await one()).status, 200, 'съседът не страда');
  const now = Date.now; t.after(() => { Date.now = now; }); Date.now = () => now() + 601e3; b.ip = '2001:db8:1:2::5'; assert.equal((await one()).status, 200); Date.now = now;
  b.env.DAY_MAX = '102'; b.ip = '10.5.0.1'; const d = await one(); assert.deepEqual([d.status, d.code], [429, 'day']); assert.equal(g.commits, 102); delete b.env.DAY_MAX;
  let key; b.env.RATE = { limit: async (o) => { key = o.key; return { success: false }; } }; b.ip = '10.5.0.2'; assert.equal((await one()).code, 'rate'); assert.match(key, /^[0-9a-f]{24}$/);
});
test('приемник: публично хранилище, грешен ключ и липсваща настройка се казват ясно и без ключа', async (t) => {
  const g = await fakeGitHub(t), b = await receiver(t, g), is = async (re) => { const x = await b.post(good()); assert.deepEqual([x.status, x.code], [503, 'setup']); assert.match(x.msg, re); };
  g.priv = false; await is(/публично/); g.priv = true; const n = g.log.length; g.key = 'друг'; await is(/не приема ключа/); assert.equal(g.log.length, n + 1, 'грешен ключ не се чука повторно'); g.key = KEY;
  g.readOnly = true; await is(/Read and write/); const now = Date.now; t.after(() => { Date.now = now; }); Date.now = () => now() + 61e3; const q = await fetch(b.url); Date.now = now; /* проверката се помни минута */ assert.equal(q.status, 503); assert.match((await q.json()).msg, /Read and write/); g.readOnly = false;
  b.env.REPO = 'ivan/nyama'; await is(/Няма такова/); b.env.REPO = ''; await is(/REPO/); b.env = { REPO: 'ivan/dokladi' }; await is(/GITHUB_KEY/); assert.match((await (await fetch(b.url)).json()).msg, /GITHUB_KEY/);
  b.env = { REPO: 'https://github.com/ivan/dokladi.git', GITHUB_KEY: ` ${KEY}\n` }; g.fail = [{ wait: true }]; const w = await b.post(good()); assert.deepEqual([w.code, w.wait], ['busy', '60']); assert.equal(g.files.size, 0); assert.ok((await b.post(good())).ok); b.noKey();
});
/** Приложение с приемник: истински доклад през сървъра на домакина, после качване без ключ. */
async function viaApp(t, b, g) {
  const box = await inbox(t), make = (o) => createUploader({ dir: box.dir, receiver: b.url, api: g.api, fetch, delays: [1, 1], vault: { load: () => null, save: () => true, clear() {} }, ...o });
  return { box, make, up: make(), sent: (id) => fs.existsSync(path.join(box.dir, id, 'sent')) };
}
test('90 дни: от папката и от хранилището си отиват само старите доклади', async (t) => {
  const now = Date.UTC(2027, 2, 26, 12), old = '20261225-173011-000000aa', fresh = '20261227-000000-000000bb', d = fs.mkdtempSync(path.join(os.tmpdir(), 'r90-')); t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  for (const n of [old, fresh, 'moi-belezhki']) { fs.mkdirSync(path.join(d, n)); fs.writeFileSync(path.join(d, n, 'report.json'), '{}'); } assert.equal(await pruneReports(d, now), 1); assert.deepEqual(fs.readdirSync(d).sort(), [fresh, 'moi-belezhki']); assert.equal(await pruneReports(path.join(d, 'nyama')), 0);
  // хранилището: само в паметта, никаква мрежа
  const files = new Map([[`reporti/${old}/shot.jpg`, 1], [`reporti/${old}/report.json`, 1], [`reporti/${old}/belezhka.md`, 1], [`reporti/${fresh}/report.json`, 1], ['reporti/README.md', 1], ['reporti/stari/x.md', 1], ['razgovori/log.md', 1]]), gone = []; let priv = true, stop = 99; const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; });
  for (let i = 0; i < 12; i++) files.set(`reporti/20261101-0000${String(i).padStart(2, '0')}-000000cc/report.json`, 1);
  let calls = 0; globalThis.fetch = async (u, o) => {
    calls++; const at = decodeURIComponent(String(u).replace('https://api.github.com/repos/ivan/dokladi', '').replace(/^\/contents\//, '')), ok = (b, s = 200) => new Response(JSON.stringify(b), { status: s }); if (!at) return ok({ private: priv });
    if (o.method === 'DELETE') { if (!stop--) return ok({}, 409); const b = JSON.parse(o.body); assert.ok(files.has(at) && b.sha === 's' + at); files.delete(at); gone.push(at); return ok({}); }
    assert.equal(o.method, 'GET'); const kids = new Map(); for (const k of files.keys()) if (k.startsWith(at + '/')) { const [a, more] = k.slice(at.length + 1).split('/'); kids.set(a, { name: a, type: more ? 'dir' : 'file', sha: 's' + at + '/' + a }); } return kids.size ? ok([...kids.values()]) : ok({}, 404);
  };
  const cfg = { key: KEY, base: 'https://api.github.com/repos/ivan/dokladi' }; assert.equal(await prune(cfg, now), 10); assert.ok(calls <= 50, `${calls} заявки`); assert.ok(gone.every((x) => /^reporti\/20261101-/.test(x)), 'първо най-старите');
  gone.length = 0; stop = 3; assert.equal(await prune(cfg, now), 2); assert.ok(files.has(`reporti/${old}/report.json`), 'спряло по средата'); stop = 99; assert.equal(await prune(cfg, now), 1); assert.equal(gone.at(-1), `reporti/${old}/report.json`); assert.equal(await prune(cfg, now), 0);
  assert.deepEqual([...files.keys()].sort(), ['razgovori/log.md', 'reporti/README.md', `reporti/${fresh}/report.json`, 'reporti/stari/x.md'].sort()); priv = false; await assert.rejects(prune(cfg, now + 1e10)); assert.equal(files.size, 4);
});

test('приложение → приемник: без ключ, веднъж, „sent“ чак след успех', async (t) => {
  const g = await fakeGitHub(t), b = await receiver(t, g), a = await viaApp(t, b, g), { id } = await a.box.post(good());
  b.cut = 1; await Promise.all([a.up.run(), a.up.run()]); assert.ok(a.sent(id)); assert.equal(g.commits, 2, 'изгубеният отговор не прави втори доклад'); assert.ok(g.files.get(`reporti/${id}/shot.jpg`).equals(JPG));
  const s = a.up.state(); assert.deepEqual([s.pending, s.connected, s.receiver, s.error], [0, false, true, '']); const n = b.answers.length; await a.make().run(); assert.equal(b.answers.length, n);
  const two = (await a.box.post(good())).id; g.down = 500; await a.up.run(); assert.ok(!a.sent(two)); assert.match(a.up.state().error, /не отговаря/); g.down = 0;
  g.priv = false; await a.up.run(); assert.ok(!a.sent(two)); assert.match(a.up.state().error, /не е настроен/); g.priv = true;
  assert.equal(await a.up.forward('http://127.0.0.1:1'), 0, 'с приемник не се минава през чужд домакин'); await a.up.run(); assert.ok(a.sent(two)); assert.equal(g.commits, 4); b.noKey();
});
test('приложение → приемник: лимит, отказан доклад и чужда страница за вход', async (t) => {
  const g = await fakeGitHub(t), b = await receiver(t, g), a = await viaApp(t, b, g), bad = '20261201-000000-00000001';
  fs.mkdirSync(path.join(a.box.dir, bad), { recursive: true }); fs.writeFileSync(path.join(a.box.dir, bad, 'report.json'), '{"kind":"x","text":"y"}');
  const { id } = await a.box.post(good()); await a.up.run(); assert.ok(a.sent(id) && !a.sent(bad)); assert.match(a.up.state().error, /отказа/); const n = b.answers.length; await a.up.run(); assert.equal(b.answers.length, n, 'отказаният не се праща пак');
  fs.rmSync(path.join(a.box.dir, bad), { recursive: true }); b.env.DAY_MAX = '1'; const late = (await a.box.post(good())).id; await a.up.run(); assert.match(a.up.state().error, /изчакаме/); const m = b.answers.length; await a.up.run(); assert.equal(b.answers.length, m); assert.ok(!a.sent(late));
  const portal = a.make({ fetch: async () => new Response('<h1>Влез в мрежата</h1>') }); await portal.run(); assert.ok(!a.sent(late));
  const own = a.make({ vault: { load: () => ({ repo: 'ivan/dokladi', key: KEY }) } }); await own.run(); assert.ok(a.sent(late), 'със свой ключ се качва направо'); assert.equal(b.answers.length, m);
});
test('адресът на приемника в играта е празен или https …/report, без ключ', () => {
  assert.ok(REPORT_URL === '' || (REPORT_URL.startsWith('https://') && receiverUrl(REPORT_URL)), REPORT_URL);
  for (const x of ['http://evil.com/report', 'https://x.workers.dev', 'https://u:p@x.dev/report', 'https://x.dev/report?k=1', undefined]) assert.equal(receiverUrl(x), '');
  assert.doesNotMatch(fs.readFileSync(path.join(import.meta.dirname, '../cloud/doklad-worker.js'), 'utf8') + REPORT_URL, /github_pat_\w|gh[pousr]_\w{20}/);
});
