// Релефът е общ за сървъра и клиента: по-стар клиент с друг терен потъва или виси. Тук се пази отпечатък на височините.
// Нарочна промяна: излиза само заедно с нова версия на клиента. Тогава сложи новите числа, които тестът показва.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { heightAt, waterAt } from '../shared/world.js';
import { POIS } from '../shared/geo.js';

const STEP = 60, HALF = 5400, NEAR = ['ongal', 'ongal_val', 'ongal_rebra', 'rebra_gnezdo'];
/** Закръглено на 2 см: разлика от различен процесор не го сменя. */
const cm = (v) => Math.round(v * 50);
const sum = (pts) => { const h = createHash('sha256'); for (const [x, z] of pts) h.update(cm(heightAt(x, z)) + ',' + cm(waterAt(x, z)) + ';'); return h.digest('hex').slice(0, 16); };
const grid = (cx, cz, half, step) => { const l = []; for (let x = cx - half; x <= cx + half; x += step) for (let z = cz - half; z <= cz + half; z += step) l.push([x, z]); return l; };
const NOW = { svyat: sum(grid(0, 0, HALF, STEP)), ...Object.fromEntries(NEAR.map((k) => [k, sum(grid(POIS[k].x, POIS[k].z, 80, 4))])) };
/** Както е във версия 0.3.77. */
const PAZI = { svyat: '8ded36be8b1132ef', ongal: '098105275475e359', ongal_val: 'e22d2f7864c84dcf', ongal_rebra: '8fb81410f4e20702', rebra_gnezdo: '6248ef7f045ae691' };
test('теренът е същият, какъвто го познават излезлите клиенти', () => { assert.deepEqual(NOW, PAZI, 'релефът е сменен: старите клиенти ще потъват'); });
