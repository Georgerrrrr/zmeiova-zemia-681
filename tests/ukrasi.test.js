// Всяка украса, която сървърът дава, се вижда в „Украси“ с име и на двата езика.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DNI, SPOMENI } from '../shared/data/index.js';
import * as EN from '../shared/data/en/zmeyche.js';

test('украсите от приключения и от спомени са в прозореца', () => {
  const s = fs.readFileSync(new URL('../client/js/ui/win/zmeyche.js', import.meta.url), 'utf8'), src = s.match(/const nakitIme = (.*);/)[1], ime = new Function('DNI', 'SPOMENI', 'return ' + src)(DNI, SPOMENI);
  for (const [id, d] of [...Object.entries(DNI), ...Object.entries(SPOMENI)]) assert.equal(ime(id), d.nakit); for (const bad of ['constructor', '__proto__', 'nyama']) assert.ok(!ime(bad)); assert.match(s, /\.filter\(nakitIme\)/); assert.ok(!/DNI\[[^\]]+\]\.nakit/.test(s.replace(src, '')));
  for (const id in SPOMENI) assert.ok(Object.values(EN).some((x) => (x.SPOMENI || x)[id]?.nakit), id);
});
