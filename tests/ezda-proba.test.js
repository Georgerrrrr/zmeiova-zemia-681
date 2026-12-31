// Помощникът за проба на ездата стои извън играта: нов местен свят, никога чужд запис, нито дума за него в сървъра, клиента и пакетите.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { posei, PROBA } from '../tools/ezda-proba.mjs';

const ROOT = new URL('..', import.meta.url).pathname, walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' || e.name === 'assets' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : /\.(m?js|cjs|json|html|yml)$/.test(e.name) ? [path.join(d, e.name)] : []));
test('пробата прави само нов свят и отказва папка със запис', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'z681-ep-')); try { posei(d); const j = JSON.parse(fs.readFileSync(path.join(d, 'world.json'))); assert.deepEqual(j.chars.map((c) => [c.name, c.zmeyche.days, c.y > 0]), PROBA.users.map((u) => [u[1], 21, true])); const was = fs.readFileSync(path.join(d, 'world.json'), 'utf8'); assert.throws(() => posei(d), /не е празна/); assert.equal(fs.readFileSync(path.join(d, 'world.json'), 'utf8'), was); } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
test('в играта няма и следа от пробата', () => {
  for (const f of ['server', 'client', 'shared', 'desktop', 'official', 'cloud', 'tools/ci'].map((d) => path.join(ROOT, d)).filter(fs.existsSync).flatMap(walk)) { const s = fs.readFileSync(f, 'utf8'); assert.ok(!/ezda-proba|yazdach1|krila-nad-ongal/.test(s), f); }
  const src = fs.readFileSync(path.join(ROOT, 'tools/ezda-proba.mjs'), 'utf8'); assert.match(src, /host: '127\.0\.0\.1'/); assert.ok(!/official|SAVE_DIR/.test(src.replace(/^\/\/.*$/gm, '')));
});
