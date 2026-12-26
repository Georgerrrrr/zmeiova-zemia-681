// Бързото обновяване: тегли само разликата, не пипа старата игра, продължава прекъснатото и не приема чужди пътища и повредени файлове.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { checkManifest, pieces, quickUpdate, tidy, whyFailed } from '../desktop/quick.js';

const sha = (b) => createHash('sha256').update(b).digest('hex'), root = fs.mkdtempSync(path.join(os.tmpdir(), 'z681q-')); test.after(() => fs.rmSync(root, { recursive: true, force: true }));
const make = (name, version, files) => { const d = path.join(root, name), l = {}; for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), t); l[f] = [sha(t), Buffer.byteLength(t)]; } fs.writeFileSync(path.join(d, 'game.json'), JSON.stringify({ version, engine: 'e1', files: l })); return d; };
const big = 'я'.repeat(200000), base = { 'client/a.js': 'стар '.repeat(500), 'client/voice.mp3': big, 'desktop/main.js': 'лаунчер', 'server/x.js': 'сървър', 'client/gone.js': 'махнат' };
const old = make('old', '0.3.1', base), { 'client/gone.js': _g, ...rest } = base, neu = make('new', '0.3.2', { ...rest, 'client/a.js': 'нов '.repeat(500), 'client/нов файл.txt': 'здравей', 'client/empty.txt': '' });
const feedDir = path.join(root, 'feed'); execFileSync(process.execPath, ['tools/pack-update.mjs', neu, feedDir]); const M = () => JSON.parse(fs.readFileSync(path.join(feedDir, 'igra.json'), 'utf8'));
let sent = 0, spoil = 0; const srv = http.createServer((q, r) => { const b = fs.readFileSync(path.join(feedDir, path.basename(q.url))), [, a, z] = /bytes=(\d+)-(\d+)/.exec(q.headers.range), p = Buffer.from(b.subarray(+a, +z + 1)); sent += p.length; if (spoil-- > 0) p[0] ^= 255; r.writeHead(206); r.end(p); });
await new Promise((d) => srv.listen(0, '127.0.0.1', d)); test.after(() => srv.close());
const go = (home, o) => quickUpdate({ manifest: checkManifest(M()), feed: `http://127.0.0.1:${srv.address().port}/`, game: old, home: path.join(root, home), fetch, ...o });

test('само разликата; старата игра е непокътната', async () => {
  sent = 0; const r = await go('h1'), at = (f) => fs.readFileSync(path.join(r.dir, f), 'utf8');
  assert.ok(sent < 2000, 'изпратени ' + sent); assert.equal(r.shell, false); assert.ok(at('client/a.js').startsWith('нов')); assert.equal(at('client/voice.mp3'), big); assert.equal(at('client/нов файл.txt'), 'здравей'); assert.equal(at('client/empty.txt'), '');
  assert.ok(!fs.existsSync(path.join(r.dir, 'client/gone.js'))); assert.ok(fs.readFileSync(path.join(old, 'client/a.js'), 'utf8').startsWith('стар')); assert.equal(JSON.parse(at('game.json')).version, '0.3.2');
  await tidy(path.join(root, 'h1'), ['0.3.9']); assert.ok(!fs.existsSync(r.dir)); assert.equal(fs.readFileSync(path.join(old, 'client/voice.mp3'), 'utf8'), big, 'чистенето не пипа старата');
});
test('повредено парче се тегли пак; трайно повредено спира без готова версия', async () => {
  spoil = 1; const r = await go('h2'); assert.ok(fs.existsSync(path.join(r.dir, 'game.json')));
  const m = M(); m.files['client/a.js'][0] = '0'.repeat(64); await assert.rejects(go('h3', { manifest: m }), /повреден/); assert.ok(!fs.existsSync(path.join(root, 'h3', '0.3.2')));
  const again = await go('h3'); assert.ok(fs.readFileSync(path.join(again.dir, 'client/a.js'), 'utf8').startsWith('нов'), 'продължава след прекъсване');
});
test('сменен лаунчер се разпознава', async () => { const m = M(); m.files['desktop/main.js'] = [...m.files['client/нов файл.txt']]; assert.equal((await go('h4', { manifest: m })).shell, true); });
test('чужди пътища и криви числа се отказват', () => {
  for (const f of ['../x', '/etc/x', 'a/../../x', 'C:/x', 'a\\b', 'game.json', 'a//b']) { const m = M(); m.files[f] = m.files['client/a.js']; assert.throws(() => checkManifest(m), /повреден/, f); }
  const m = M(); m.files['client/a.js'][2] = 1e9; assert.throws(() => checkManifest(m)); assert.throws(() => checkManifest({ ...M(), pack: 'http://x/' })); assert.throws(() => checkManifest(null));
  assert.equal(pieces([{ at: 0, len: 10 }, { at: 20, len: 5 }, { at: 9e6, len: 5 }]).length, 2);
});
test('заключени от антивирусна файлове: копира, вместо да се отказва; причината е с думи', async () => {
  let n = 0; const lock = async () => { n++; throw Object.assign(new Error('EPERM: operation not permitted, rename'), { code: 'EPERM' }); }, r = await go('h5', { rename: lock, pause: 1 });
  assert.equal(n, 30); assert.ok(fs.readFileSync(path.join(r.dir, 'client/a.js'), 'utf8').startsWith('нов')); assert.equal(JSON.parse(fs.readFileSync(path.join(r.dir, 'game.json'), 'utf8')).version, '0.3.2'); assert.ok(!fs.existsSync(r.dir + '.part'));
  assert.match(whyFailed({ code: 'ENOSPC' }), /място/); assert.match(whyFailed({ code: 'EBUSY' }), /антивирусната/); assert.match(whyFailed(new TypeError('fetch failed')), /интернет/); assert.match(whyFailed({ code: 'ECONNRESET' }), /интернет/); assert.match(whyFailed(new Error('повреден файл: x')), /повредени/); assert.match(whyFailed({ code: 'EIO' }), /EIO/);
});
