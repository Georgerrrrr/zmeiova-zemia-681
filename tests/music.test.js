// Музика по места: всяко място има своя тема, границите не трептят, откъсите са здрави.
import test from 'node:test'; import assert from 'node:assert/strict';
import { placeMusic, PLACE_THEMES } from '../client/js/audio/place.js';
import { THEMES, compose } from '../client/js/audio/composer.js';
import { RECORDS } from '../client/js/audio/records.js';
import fs from 'node:fs';
import { POIS, CITIES, INNS, landscapeAt, inSafeZone } from '../shared/world.js';
import { DUNGEONS, dungeonOrigin } from '../shared/dungeons.js';
const at = (x, z, o = {}) => ({ x, z, region: landscapeAt(x, z), inTown: inSafeZone(x, z), ...o });

test('музика: лагер, капище, могила, езеро, хан, град и подземие си имат своя', () => {
  const P = (id) => placeMusic(at(POIS[id].x, POIS[id].z)).theme;
  assert.deepEqual(['camp_avar', 'camp_romei_south', 'altar_madara', 'barrow_kazanlak', 'perperikon', 'rila_lakes', 'belogradchik'].map(P), ['camp', 'camp_romei', 'altar', 'tomb', 'ruin', 'lake', 'place_cave']);
  assert.equal(P('vihren'), landscapeAt(POIS.vihren.x, POIS.vihren.z)); assert.equal(placeMusic(at(POIS.vihren.x, POIS.vihren.z, { night: true })).theme, 'night');
  for (const c of CITIES) assert.equal(placeMusic(at(c.x, c.z, { inTown: true })).theme, 'town_' + c.style);
  for (const n of INNS) assert.equal(placeMusic(at(n.x, n.z, { inTown: true })).theme, 'inn');
  for (const d of Object.values(DUNGEONS)) { const o = dungeonOrigin(d.id, 0); assert.equal(placeMusic(at(o.x + d.spawn.x, o.z + d.spawn.z)).theme, 'dungeon_' + d.theme); assert.ok(landscapeAt(o.x + d.spawn.x, o.z + d.spawn.z), 'област има и в подземието, иначе свири заглавната'); }
  for (const t of PLACE_THEMES) assert.ok(THEMES[t], t);
});
test('музика: по границата на лагера темата не трепти', () => {
  const c = POIS.camp_avar, go = (d, was) => placeMusic(at(c.x + c.radius + d, c.z), was); let was = go(20); assert.equal(was.theme, 'camp');
  was = go(40, was); assert.equal(was.theme, 'camp', 'още не е излязъл'); was = go(55, was); assert.notEqual(was.theme, 'camp'); assert.notEqual(go(40, was).theme, 'camp', 'още не е влязъл');
});
test('музика: всеки такт е пълен', () => {
  for (const [n, T] of Object.entries(THEMES)) { const len = T.m.reduce((a, b) => a + b, 0); for (const L of Object.values(T.ph)) for (const p of L) { const b = p.split('|'); assert.equal(b.length, 4, n); for (const x of b) if (PLACE_THEMES.includes(n)) assert.equal(x.trim().split(/\s+/).length, len, `${n}: ${x}`); } for (const p of T.perc) if (p) assert.equal(p.split(' ').length, len, n); }
});
for (const t of PLACE_THEMES) test(`музика: ${t} звучи без пращене и с равна сила`, () => {
  const s = compose(t, 1, 681); let max = 0, e = 0; for (let i = 0; i < s.L.length; i++) { const v = s.L[i]; assert.ok(Number.isFinite(v)); max = Math.max(max, Math.abs(v), Math.abs(s.R[i])); e += v * v; }
  assert.ok(max < 1, `${max}`); const rms = Math.sqrt(e / s.L.length); assert.ok(rms > 0.02 && rms < 0.12, `${rms}`); assert.ok(s.body > 8 && s.body < 60, `${s.body}`);
});
test('музика: плейърът се зарежда', async () => { assert.equal(typeof (await import('../client/js/audio/music.js')).createMusic, 'function'); });
test('музика: всяка тема по място, нощта, областите и боят имат запис', () => {
  const dir = new URL('../client/assets/audio/music/', import.meta.url), regions = new Set(); for (let x = -3000; x <= 3000; x += 100) for (let z = -3000; z <= 3000; z += 100) { const r = landscapeAt(x, z); if (r) regions.add(r); }
  for (const t of [...PLACE_THEMES, ...regions, ...CITIES.map((c) => 'town_' + c.style), 'night', 'combat', 'combat2', 'ongal']) assert.ok(RECORDS[t] > 70, t);
  assert.ok(RECORDS.siege > 55); assert.equal(placeMusic({ x: 1e6, z: 1e6, region: 'ongal' }).theme, 'ongal', 'новата област си има тема, щом картата я има');
  let sum = 0; for (const [t, body] of Object.entries(RECORDS)) { assert.ok(THEMES[t], 'резерва: ' + t); const n = fs.statSync(new URL(`z_${t}.mp3`, dir)).size; sum += n; assert.ok(n > body * 8000 && n < body * 20000, `${t}: ${n}`); }
  for (const t of ['glavna', 'glavna2']) sum -= fs.statSync(new URL(`z_${t}.mp3`, dir)).size; // дойдоха на мястото на чуждия запис за заглавието, който също не се броеше тук
  assert.ok(sum < 30e6, `${sum}`); const all = fs.readdirSync(dir).reduce((a, f) => a + fs.statSync(new URL(f, dir)).size, 0); assert.ok(all < 36.7e6, `цялата папка не расте: ${all}`);
});
