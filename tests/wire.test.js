// Краткият запис на снимките: каквото влезе, това излиза.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pack, unpack } from '../shared/wire.js';
const byId = (m) => ({ ...m, upd: [...m.upd].sort((a, b) => (a.id < b.id ? -1 : 1)) });
test('кратките снимки са точни до последната стотна и три пъти и половина по-малки от текста', () => {
  const r = (n) => Math.round((Math.random() * 2 - 1) * n * 100) / 100 + 0, upd = Array.from({ length: 100 }, (_, i) => ({ id: 'e' + (5000 + i), x: r(8000), z: r(8000), yaw: r(3.14), ...(i % 5 ? {} : { y: r(900) }) }));
  const m = { t: 'snap', time: 1798593494649, add: [{ id: 'e9', name: 'Борил' }], upd, del: ['e4'] }, b = pack(m); assert.deepEqual(byId(unpack(b)), byId(m)); assert.ok(b.length * 3.5 < JSON.stringify(m).length, `${b.length} срещу ${JSON.stringify(m).length}`);
});
test('необичайното минава като текст и пак стига цяло', () => {
  const upd = [{ id: 'e1', x: 1.5, hp: 3 }, { id: 'e2', x: 99999.5 }, { id: 'e3', x: 0.123 }, { id: 'n7', x: 1 }, { id: 'e16777216', x: 1 }, { id: 'e01', x: 1 }, { id: 'e5', anim: 'run' }, { id: 'e6' }, { id: 'e7', x: null }, { id: 'e8', x: -0.01, y: 83886.07, z: -83886.07, yaw: -327.67 }, { id: 'e16777215', yaw: 0 }];
  const m = { t: 'snap', time: 1, add: [], upd, del: [] }; assert.deepEqual(byId(unpack(pack(m))), byId(m));
  assert.equal(pack({ t: 'snap', upd: [{ id: 'e1', hp: 1 }] }), null); assert.equal(pack({ t: 'chat', upd: [{ id: 'e1', x: 1 }] }), null); assert.throws(() => unpack(new Uint8Array([9, 0, 0, 0, 0])));
});
test('в бой: мана и ефекти заедно с движението не правят движението дълго', () => {
  const upd = Array.from({ length: 80 }, (_, i) => ({ id: 'e' + (4000 + i), x: -4380.91 + i, y: 60.3, z: 2174.91, yaw: 0.14, res: 93 + i })), m = { t: 'snap', time: 1, add: [], upd, del: [] }, b = pack(m);
  assert.deepEqual(byId(unpack(b)), byId(m)); assert.ok(b.length * 1.6 < JSON.stringify(m).length, `${b.length} срещу ${JSON.stringify(m).length}`);
});
