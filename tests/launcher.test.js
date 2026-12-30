// Началният екран: портът се избира сам, светът брои гостите, а гледките и преданията са пълни.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import WebSocket from 'ws';
import { pickPort } from '../desktop/net-util.js';
import { startServer } from '../server/index.js';
const UI = path.join(import.meta.dirname, '..', 'desktop', 'ui'), load = (f) => { const w = {}; vm.runInNewContext(fs.readFileSync(path.join(UI, f), 'utf8'), { window: w }); return JSON.parse(JSON.stringify(w)); };

test('зает порт: взима се следващият свободен, без грешка', async () => {
  const s = net.createServer(); await new Promise((r) => s.listen(0, '127.0.0.1', r)); const taken = s.address().port, got = await pickPort(taken);
  assert.notEqual(got, taken); assert.ok(got === 0 || got > taken && got < taken + 20); await new Promise((r) => s.close(r)); assert.equal(await pickPort(70000), 0, 'няма откъде: избира системата');
});
test('светът брои всички освен домакина', async () => {
  process.env.ADMIN_KEY = 'domakin'; const srv = await startServer({ port: 0, host: '127.0.0.1', saveDir: fs.mkdtempSync(path.join(os.tmpdir(), 'z681-l-')) }), open = (q = '') => new Promise((ok, no) => { const w = new WebSocket(`ws://127.0.0.1:${srv.port}/ws${q}`); w.on('open', () => ok(w)); w.on('error', no); });
  try { await open('?k=domakin'); assert.equal(srv.guests(), 0); const g = await open(); assert.equal(srv.guests(), 1); g.close(); for (let n = 0; n < 40 && srv.guests(); n++) await new Promise((r) => setTimeout(r, 25)); assert.equal(srv.guests(), 0); } finally { delete process.env.ADMIN_KEY; await srv.close(); }
});
test('гледките съществуват, леки са и имат надпис на двата езика', () => {
  const { GLEDKI } = load('gledki/spisak.js'); assert.ok(GLEDKI.length >= 1 && GLEDKI.length <= 8);
  for (const g of GLEDKI) { assert.match(g.file, /^[\w-]+\.webp$/); assert.ok(fs.statSync(path.join(UI, 'gledki', g.file)).size <= 250 * 1024, g.file); assert.match(g.bg, /[а-я]/); assert.ok(g.en && !/[а-я]/i.test(g.en)); for (const t of [g.bg, g.en]) assert.ok(t.length < 60 && !t.endsWith('.'), t); }
});
test('преданията са на двата езика, а клавишите в тях са тези от играта', () => {
  const { PREDANIA } = load('predania.js'), keys = fs.readFileSync(path.join(UI, '../../client/js/core/keys.js'), 'utf8'); assert.ok(PREDANIA.length >= 8);
  for (const [bg, en] of PREDANIA) { assert.match(bg, /[а-я]/); assert.ok(en && !/[а-я]/i.test(en), en); }
  for (const [id, code] of [['dodge', 'KeyV'], ['mount', 'KeyH'], ['map', 'KeyM'], ['interact', 'KeyE'], ['autorun', 'NumLock']]) assert.match(keys, new RegExp(`\\['${id}', T\\('[^']*'\\), '${code}'\\]`), id);
});

test('приложение със същата версия взима всички файлове от своя диск, точно каквито ги дава сървърът', async () => {
  const { ownFile, ownBody, useLocalAssets } = await import('../desktop/local-assets.js'), root = path.resolve('.'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'own-')), srv = await startServer({ port: 0, host: '127.0.0.1', saveDir: dir, version: '0.3.500' }), base = `http://127.0.0.1:${srv.port}`;
  try {
    const all = []; for (const [m, d] of [['/', 'client'], ['/shared/', 'shared'], ['/server/game/', 'server/game']]) for (const e of fs.readdirSync(d, { recursive: true, withFileTypes: true })) if (e.isFile() && !/\.(md|html|webmanifest)$|^sw\.js$/.test(e.name)) all.push(m + path.relative(d, path.join(e.parentPath, e.name)).split(path.sep).join('/'));
    all.push('/vendor/three/build/three.module.js', '/vendor/three/examples/jsm/postprocessing/OutputPass.js'); assert.ok(all.length > 2000); const missing = all.filter((u) => !ownFile(root, u)); assert.deepEqual(missing, []);
    for (const u of all.filter((x) => !/\.(mp3|webp)$/.test(x))) { const r = await fetch(base + u), b = Buffer.from(await r.arrayBuffer()); assert.ok(b.equals(await ownBody(ownFile(root, u))), u); }
    for (const u of ['/', '/index.html', '/sw.js', '/../package.json', '/%2e%2e/package.json', '/shared/../../package.json', '/.git/config.json', '/assets/..%2f..%2fpackage.json', '/shared//x.js', '/a\\b.js', '/%00.js']) assert.equal(ownFile(root, u), null, u);
    let h, v = '0.3.500', net = []; const ses = { protocol: { handle: (_s, f) => { h = f; }, unhandle() {} }, fetch: (q, o) => { const u = typeof q === 'string' ? q : q.url; net.push(new URL(u).pathname); return fetch(u, { method: o?.method || q.method || 'GET' }); } };
    useLocalAssets(ses, base, () => ({ dir: root, version: v })); const get = async (u) => { const r = await h(new Request(base + u)); assert.equal(r.status, 200, u); return r; };
    await get('/'); net = []; for (const u of ['/js/main.js', '/shared/world.js', '/vendor/three/build/three.module.js', '/assets/world/' + fs.readdirSync('client/assets/world').find((x) => /webp$/.test(x))]) await get(u); assert.deepEqual(net, [], 'същата версия: нищо не минава през мрежата');
    v = '0.3.501'; await get('/'); net = []; await get('/js/main.js'); assert.deepEqual(net, ['/js/main.js'], 'друга версия: кодът идва от сървъра');
  } finally { await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
