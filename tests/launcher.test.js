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
