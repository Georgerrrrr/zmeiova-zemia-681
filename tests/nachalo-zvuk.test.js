// Звукът на първите 30 минути: рецептите се правят, имената от договора съществуват, сцените сочат към истински звуци.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SFX_NAMES, BED_NAMES, renderSfx } from '../client/js/audio/sfx.js';
import { PUT, SCENES, SCENE_MUSIC, ZM_SOUNDS } from '../client/js/audio/zmeyche.js';
import { RECORDS } from '../client/js/audio/records.js';
import { THEMES } from '../client/js/audio/composer.js';
import { POLET } from '../shared/polet.js';
import { SARTSE } from '../shared/nachalo.js';

const own = SFX_NAMES.filter((n) => /^(zm_|yaytse_|zmeitsa_|rog_|sartse_|rebra_|lyuspa_|kopie_|ognishte_|leti_|gord_)/.test(n));
test('първите 30 минути: всеки звук е чист, без изрязване и без щракване в краищата', () => {
  assert.ok(own.length >= 34, String(own.length));
  for (const n of own) for (let v = 0; v < 3; v++) { const b = renderSfx(n, v).b; let p = 0; for (const x of b) { assert.ok(Number.isFinite(x), n); p = Math.max(p, Math.abs(x)); } assert.ok(p > 0.05 && p < 0.9, `${n}: ${p}`); assert.ok(Math.abs(b[0]) < 0.01 && Math.abs(b[b.length - 1]) < 0.01, n); }
  assert.ok(BED_NAMES.includes('polet_vyatar'));
});
test('първите 30 минути: змейчето и стъпките имат различни варианти', () => {
  for (const n of ['zm_pisuk', 'zm_mrr', 'zm_stapka', 'yaytse_chuk']) { const a = renderSfx(n, 0).b, b = renderSfx(n, 1).b; let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); assert.ok(d / a.length > 1e-4, n); }
});
test('първите 30 минути: сцените и имената сочат към съществуващи звуци и теми', () => {
  for (const n of Object.values(ZM_SOUNDS)) assert.ok(own.includes(n), n);
  assert.deepEqual(Object.keys(SCENES), ['n_nachalo', 'n_zmeitsa', 'n_izlyupvane', 'n_polet', 'yazda_parva']);
  for (const [id, L] of Object.entries(SCENES)) { let last = -1; for (const [t, n] of L) { assert.ok(own.includes(n), `${id}: ${n}`); assert.ok(t >= last); last = t; } }
  for (const [t] of Object.values(SCENE_MUSIC)) { assert.ok(THEMES[t], t); assert.ok(RECORDS[t], t); }
  assert.ok(RECORDS.izlyupvane >= 20 && RECORDS.izlyupvane <= 30); assert.ok(Math.abs(RECORDS.polet - POLET.ms / 1000) < 2.5, String(RECORDS.polet));
});
test('пътят на яйцето: всяка случка има звук, а ребрата и музиката дишат заедно', () => {
  assert.deepEqual(Object.keys(PUT).sort(), ['kopie', 'lyuspa', 'ognishte', 'otlita', 'plashi', 'udar', 'vyatar']); for (const L of Object.values(PUT)) for (const [, n] of L) assert.ok(own.includes(n), n);
  assert.equal(RECORDS.rebra * 1000, SARTSE.period * 8); for (const t of ['rebra', 'mayka', 'dar', 'glavna', 'glavna2']) assert.ok(THEMES[t] && RECORDS[t], t);
});
