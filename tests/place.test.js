// Папката на играта: проверките преди преместване, сваленият инсталатор и мястото на изтеглените версии.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkPlace, getSetup, moveHome, setupOf, targetIn } from '../desktop/place.js';

const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'място-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const body = Buffer.from('инсталатор'), sha = createHash('sha512').update(body).digest('base64'), name = 'Zemia-na-zmeiove-0.3.54-instalator.exe';
const yml = (f = name, s = sha) => `version: 0.3.54\nfiles:\n  - url: ${f}\n    sha512: ${s}\n    size: ${body.length}\npath: ${f}\nsha512: ${s}\n`;
const net = (y, b = body) => { const n = []; return { n, fetch: async (u) => { n.push(path.basename(u)); return new Response(u.endsWith('.yml') ? y : b); } }; };

test('новото място е собствена подпапка и не затрива чужди файлове', (t) => {
  const d = tmp(t), old = path.join(d, 'zmeiova-zemia-desktop'); fs.mkdirSync(old);
  const pick = path.join(d, 'Игри'); fs.mkdirSync(pick); fs.writeFileSync(path.join(pick, 'чуждо.txt'), 'x');
  const to = targetIn(pick, old); assert.equal(to, path.join(pick, 'zmeiova-zemia-desktop')); assert.equal(targetIn(to, old), to);
  assert.throws(() => targetIn(d, old), /вече е в тази/); assert.throws(() => targetIn(path.join(old, 'resources'), old), /извън/);
  fs.mkdirSync(to); assert.equal(targetIn(pick, old), to); fs.writeFileSync(path.join(to, 'a'), ''); assert.throws(() => targetIn(pick, old), /не е празна/);
  checkPlace(path.join(d, 'няма', 'още'), 1); assert.throws(() => checkPlace(d, 1e18), /няма достатъчно място/); assert.deepEqual(fs.readdirSync(d).sort(), ['zmeiova-zemia-desktop', 'Игри'].sort());
});
test('инсталаторът се проверява и цял файл не се сваля втори път', async (t) => {
  const dir = path.join(tmp(t), 'инсталатор'), a = net(yml()), seen = [], go = (f) => getSetup({ feed: 'https://x/', dir, fetch: f, onProgress: (p) => seen.push(p) });
  const f = await go(a.fetch); assert.deepEqual(fs.readFileSync(f), body); assert.equal(seen.at(-1), 100);
  await go(a.fetch); assert.deepEqual(a.n, ['latest.yml', name, 'latest.yml']);
  fs.writeFileSync(f, 'подменен'); await assert.rejects(go(net(yml(), Buffer.from('друго нещо')).fetch), /повредени/); assert.deepEqual(fs.readdirSync(dir), []);
  for (const bad of [yml('..\\..\\a.exe'), yml('https://x/a.exe'), yml(name, 'къс'), '']) assert.throws(() => setupOf(bad), /повреден/);
});
test('изтеглените версии отиват до играта и се връщат, бележките остават', (t) => {
  const d = tmp(t), home = path.join(d, 'igra'), far = path.join(d, 'друг диск', 'игра-igra'); fs.mkdirSync(path.join(home, '0.3.52'), { recursive: true }); fs.writeFileSync(path.join(home, 'bad.json'), '{"version":"0.3.51"}');
  assert.equal(moveHome(home, null, 'dir'), false); assert.ok(fs.existsSync(path.join(home, '0.3.52')));
  assert.equal(moveHome(home, far, 'dir'), true); assert.equal(fs.realpathSync(home), fs.realpathSync(far)); assert.deepEqual(fs.readdirSync(far), ['bad.json']); assert.equal(moveHome(home, far, 'dir'), false);
  fs.mkdirSync(path.join(home, '0.3.55')); assert.ok(fs.existsSync(path.join(far, '0.3.55')));
  assert.equal(moveHome(home, null, 'dir'), true); assert.equal(fs.lstatSync(home).isSymbolicLink(), false); assert.equal(fs.readFileSync(path.join(home, 'bad.json'), 'utf8'), '{"version":"0.3.51"}'); assert.ok(fs.existsSync(path.join(far, '0.3.55')), 'старото място не се пипа през връзката');
});
