// Версия само за играчите: официалният сървър я подминава, приложението я приема, а следващата пълна пак стига до сървъра.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ask, look } from '../official/obnova.js';
import { checkManifest } from '../desktop/quick.js';

test('официалният сървър чака решението на собственика', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bez-')), f = path.join(home, 'igra.json'), sha = '0'.repeat(64), now = { dir: home, version: '0.3.77' };
  const list = () => ({ version: '0.3.78', engine: 'x', pack: 'igra-0.3.78.pack', size: 20, files: { 'official/start.js': [sha, 10, 0, 10], 'client/a.js': [sha, 10, 10, 10] } });
  const get = async () => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(f, 'utf8')) });
  fs.writeFileSync(f, JSON.stringify(list())); assert.equal(await ask({ home, now, get }), '0.3.78', 'пълната версия стига до сървъра');
  execFileSync(process.execPath, ['tools/bez-sarvar.mjs', f]);
  assert.equal(await ask({ home, now, get }), ''); assert.equal(await look({ home, now, get }), null);
  assert.equal(checkManifest(JSON.parse(fs.readFileSync(f, 'utf8'))).version, '0.3.78', 'приложението я приема');
  fs.rmSync(home, { recursive: true });
});
