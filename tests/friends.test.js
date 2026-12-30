// Списъкът с приятели в приложението: изтриване и връщане само по желание. Самата услуга: tools/ci/friends-check.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFriends } from '../desktop/friends.js';

test('изтриване от списъка: иска ключа, после приложението не се свързва само', async () => {
  const all = [], states = []; let left = false, reply = { t: 'ok', what: 'erased' };
  class WS { constructor() { this.readyState = 1; this.got = []; all.push(this); queueMicrotask(() => this.onopen?.()); } send(s) { if (s === 'p') return; const m = JSON.parse(s); this.got.push(m); queueMicrotask(() => this.onmessage?.({ data: JSON.stringify(m.t === 'hi' ? (left && !m.back ? { t: 'no', code: 'gone' } : { t: 'me', id: 1, name: m.user }) : m.t === 'erase' ? reply : { t: 'list', friends: [], asks: [], sent: [] }) })); } close() { this.readyState = 3; } }
  const f = createFriends({ url: 'ws://x', me: () => ({ user: 'Асен', key: 'k' }), onState: (s) => states.push(s), WS, left: () => left, setLeft: (v) => { left = v; } }), soon = () => new Promise((r) => setTimeout(r, 5));
  f.start(); await soon(); assert.equal(f.state.state, 'on'); reply = { t: 'no', code: 'key' }; assert.ok((await f.erase()).error); assert.equal(left, false); assert.equal(f.state.state, 'on');
  reply = { t: 'ok', what: 'erased' }; assert.equal((await f.erase()).what, 'erased'); assert.deepEqual(all[0].got.at(-1), { t: 'erase', sure: true, key: 'k' }); assert.equal(left, true); assert.deepEqual([f.state.state, f.state.left, f.state.me], ['off', true, null]);
  f.start(); await soon(); assert.equal(all.length, 1, 'ново пускане не се свързва'); assert.equal(f.state.left, true);
  f.back(); await soon(); assert.equal(all[1].got[0].back, true); assert.deepEqual([f.state.state, f.state.left, left], ['on', false, false]); f.stop();
  // изтрит от друг компютър: услугата казва „gone“ и тук също спира
  f.start(); await soon(); all.at(-1).onmessage({ data: '{"t":"no","code":"gone"}' }); assert.deepEqual([f.state.state, f.state.left, left], ['off', true, true]);
});
