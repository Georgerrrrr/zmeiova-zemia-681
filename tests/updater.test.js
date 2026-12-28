// Обновяването в приложението: вижда новата версия от първия път, по време на игра чака „Обнови“, а „Презареди“ взима сваленото.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createUpdater } from '../desktop/updater.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'z681u-')); test.after(() => fs.rmSync(root, { recursive: true, force: true }));
const make = (name, version, text) => { const d = path.join(root, name); fs.mkdirSync(d); fs.writeFileSync(path.join(d, 'a.js'), text); fs.writeFileSync(path.join(d, 'game.json'), JSON.stringify({ version, engine: 'e', files: { 'a.js': [createHash('sha256').update(text).digest('hex'), text.length] } })); return d; };
const old = make('old', '0.3.1', 'old'), feed = path.join(root, 'feed'); execFileSync(process.execPath, ['tools/pack-update.mjs', make('new', '0.3.2', 'new!'), feed]);
let down = false, asked = 0;
const fake = async (u, o = {}) => { asked++; if (down) throw new Error('няма мрежа'); const b = fs.readFileSync(path.join(feed, path.basename(u))), m = /bytes=(\d+)-(\d+)/.exec(o.headers?.Range || ''); return new Response(m ? b.subarray(+m[1], +m[2] + 1) : b, { status: m ? 206 : 200 }); };
const real = globalThis.fetch; globalThis.fetch = fake; test.after(() => { globalThis.fetch = real; });
const make681 = (o) => { const seen = [], used = [], shell = { engine: 'e', version: '0.3.1', game: old, home: fs.mkdtempSync(path.join(root, 'h-')), data: root, newer: (a, b) => a > b, use: (v) => used.push(v) }; return { seen, used, u: createUpdater({ app: { isPackaged: true }, shell, fetch: fake, free: () => true, apply: async ({ version }) => { shell.version = version; }, onState: (s) => seen.push(s.state), retry: 20, ...o }) }; };
const until = async (f) => { for (let n = 0; n < 400; n++) { if (f()) return; await new Promise((r) => setTimeout(r, 25)); } throw new Error('не дочаках'); };

test('докато се играе: първо само известие, тегли се след „Обнови“, включва се с „Презареди“', async () => {
  const { u, used } = make681({ free: () => false, playing: () => true });
  await u.check(); assert.equal(u.state.state, 'offer'); await u.check(); assert.equal(u.state.state, 'offer', 'повторната проверка не тегли сама'); assert.equal(u.take(), null);
  await u.check(true); assert.equal(u.state.state, 'waiting'); assert.deepEqual(used, [], 'играта не е сменена под играча');
  const r = u.take(); assert.equal(r.version, '0.3.2'); assert.equal(fs.readFileSync(path.join(r.dir, 'a.js'), 'utf8'), 'new!'); assert.deepEqual(used, ['0.3.2']); assert.equal(u.take(), null);
});
test('в лаунчера се обновява сама', async () => { const { u, used } = make681({}); await u.check(); assert.equal(u.state.state, 'done'); assert.deepEqual(used, ['0.3.2']); });
test('няма интернет при пускането: пита пак сама, без човек да цъка', async () => { down = true; const { u } = make681({}); await u.check(); assert.equal(u.state.state, 'none'); down = false; await until(() => u.state.state === 'done'); });
test('при презареждане играчите получават „връщам се“ (1012), при спиране край (4000)', async () => {
  const { startServer } = await import('../server/index.js'), { WebSocket } = await import('ws');
  for (const [restart, code] of [[true, 1012], [false, 4000]]) {
    const s = await startServer({ port: 0, host: '127.0.0.1', saveDir: fs.mkdtempSync(path.join(root, 's-')) }), ws = new WebSocket(`ws://127.0.0.1:${s.port}/ws`); await new Promise((r) => ws.once('open', r)); await new Promise((r) => setTimeout(r, 100));
    const got = new Promise((r) => ws.once('close', r)); await s.close(restart); assert.equal(await got, code);
  }
});
test('поканата от браузъра приема само линк на Cloudflare', async () => {
  const { inviteFrom } = await import('../desktop/net-util.js');
  assert.equal(inviteFrom(['C:\\игра.exe', '--x', 'zemia681://join/a-b-c.trycloudflare.com/']), 'https://a-b-c.trycloudflare.com');
  for (const a of ['zemia681://join/evil.com', 'zemia681://join/evil.com/.trycloudflare.com', 'zemia681://join/x@a.trycloudflare.com', 'zemia681://join/a.trycloudflare.com.evil.com', 'zemia681://join/a.trycloudflare.com/?x', 'https://a-b.trycloudflare.com', '']) assert.equal(inviteFrom([a]), null, a);
  assert.equal(inviteFrom(undefined), null);
});
test('пряката връзка: TCP през тръбата в двете посоки, прекъсната се вдига на същия порт', async () => {
  const net = await import('node:net'), { createDirect } = await import('../desktop/direct.js'), open = new Set(), world = net.createServer((s) => { open.add(s); s.on('error', () => {}); s.on('data', (b) => s.write(b.toString().toUpperCase())); }); await new Promise((r) => world.listen(0, '127.0.0.1', r));
  const on = [], side = [], lines = []; let deaf = false; // двата скрити прозореца, без истински WebRTC между тях
  const pipe = (i) => ({ on: (f) => { on[i] = f; }, send: (cmd, o) => setImmediate(() => { const to = on[1 - i];
    if (cmd === 'dial') { lines.push(o.n); on[i]('offer', { n: o.n, d: 'оферта' }); } else if (cmd === 'take') on[i]('answer', { n: o.n, d: 'отговор' }); else if (cmd === 'answered') on[i]('up', { n: o.n });
    else if (cmd === 'channel') to('open', o); else if (cmd === 'close') to('close', o); else if (cmd === 'data') { to('data', o); on[i]('sent', { n: o.n, ch: o.ch, len: o.b.length }); } }) });
  const mk = (i, port) => createDirect({ port: () => port, pipe: pipe(i), wait: 300, rtc: (m) => { if (!deaf) setImmediate(() => side[1 - i].letter({ id: i + 1, sid: 's' + i, n: m.n, d: m.d })); return true; } }); side.push(mk(0, 0), mk(1, world.address().port));
  const origin = await side[0].join(2), port = +new URL(origin).port, ask = (t) => new Promise((ok, no) => { const s = net.connect(port, '127.0.0.1', () => s.write(t)); s.once('data', (b) => { ok(b.toString()); s.destroy(); }); s.once('error', no); s.once('close', () => no(new Error('затворена'))); });
  assert.equal(await ask('abc'), 'ABC'); on[0]('down', { n: lines[0] }); await until(() => lines.length === 2); await new Promise((r) => setTimeout(r, 50)); assert.equal(await ask('def'), 'DEF', 'същият порт, нова връзка');
  side[0].hangUp(); await assert.rejects(ask('x')); deaf = true; assert.equal(await side[0].join(2), null, 'без отговор: null, влиза се през линка');
  for (const s of open) s.destroy(); world.close();
});
test('поканата за приятел приема само кода на услугата', async () => {
  const { friendFrom } = await import('../desktop/net-util.js'), c = 'abcdefghij234567klmn';
  for (const a of ['zemia681://friend/' + c, `zemia681://friend/${c}/`, ' https://priyateli-681.zmeiova-zemia.workers.dev/p/' + c]) assert.equal(friendFrom(['x.exe', a]), c);
  for (const a of ['zemia681://friend/' + c + 'x', 'zemia681://join/' + c, 'https://evil.com/p/' + c, c, '']) assert.equal(friendFrom([a]), '');
});
test('честата проверка е лека: непроменен списък не се тегли пак, а новата версия се вижда веднага', async () => {
  const file = path.join(feed, 'igra.json'), was = fs.readFileSync(file, 'utf8'); let full = 0, light = 0;
  const cached = async (u, o = {}) => { if (!u.endsWith('igra.json')) return fake(u, o); const b = fs.readFileSync(file, 'utf8'), tag = `"${createHash('md5').update(b).digest('hex')}"`; if (o.headers?.['If-None-Match'] === tag) { light++; return new Response(null, { status: 304 }); } full++; return new Response(b, { headers: { etag: tag } }); };
  const { u } = make681({ fetch: cached, free: () => false, playing: () => true });
  for (let i = 0; i < 5; i++) { await u.check(); assert.equal(u.state.version, '0.3.2'); } assert.deepEqual([full, light], [1, 4]);
  try { fs.writeFileSync(file, was.replaceAll('0.3.2', '0.3.9')); await u.check(); assert.equal(u.state.version, '0.3.9'); assert.equal(full, 2); } finally { fs.writeFileSync(file, was); }
});
