// Личната покана вътре в играта: приложението и браузърът дават адрес за копиране, картичката получава само траен код.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createFriends } from '../desktop/friends.js';

const A = 'a'.repeat(20), B = 'b'.repeat(20), C = 'c'.repeat(20), at = { origin: 'https://pokana.workers.dev', pathname: '/igra/', search: '', hash: '', host: 'pokana.workers.dev' };
test('приложението: стара услуга дава седмичен код и той не отива на картичка', async () => {
  let old = true; class WS { constructor() { this.readyState = 1; queueMicrotask(() => this.onopen()); } send(s) { const m = JSON.parse(s); queueMicrotask(() => this.onmessage({ data: JSON.stringify(m.t === 'hi' ? { t: 'me', id: 1, name: 'Асен' } : { t: 'code', code: m.fresh ? B : A, ...(old ? {} : { keep: m.keep }) }) })); } close() {} }
  const f = createFriends({ url: 'ws://x', me: () => ({ user: 'Асен', key: 'k' }), WS }); f.start(); await new Promise((r) => setTimeout(r, 5)); assert.ok((await f.card()).error); old = false; assert.equal((await f.card()).code, A); assert.equal((await f.card(true)).code, B); f.stop();
  const main = fs.readFileSync(new URL('../desktop/main.js', import.meta.url), 'utf8'); assert.match(main, /!gameOfficial \|\| friends\?\.state\.state !== 'on'/, 'само в официалния свят и със свързан списък');
});
test('браузърът: след вход има адрес за копиране; картичката взима друг, траен код и може да го отмени', async () => {
  const T = new EventTarget(), sent = []; let link; Object.assign(globalThis, { location: at, sessionStorage: { getItem: () => '', setItem() {} }, addEventListener: T.addEventListener.bind(T), removeEventListener: T.removeEventListener.bind(T), dispatchEvent: T.dispatchEvent.bind(T) });
  globalThis.fetch = async () => Response.json({ id: 'x' }); globalThis.WebSocket = class { constructor(u) { this.u = u; setTimeout(() => this.onopen?.()); } close() {} send(s) { const m = JSON.parse(s); sent.push(m); setTimeout(() => this.onmessage({ data: JSON.stringify(m.t === 'hi' ? { t: 'me', id: 1 } : m.keep ? { t: 'code', keep: true, code: m.fresh ? C : B } : { t: 'code', code: A }) })); } };
  const I = await import('../client/js/core/invite.js'), P = await import('../client/js/core/pokana.js'); I.onInvite(() => { link = I.invite(); }); assert.equal(I.invite(), null); assert.equal(await I.cardInvite(), '', 'преди вход няма покана');
  await P.webAuth('Асен', 'kon-reka-lampa', true); await P.befriend(); assert.deepEqual(link, { state: 'ready', url: `${at.origin}/p/${A}` }); assert.equal(I.hosting(), false); const n = sent.length; await P.befriend(); assert.equal(sent.length, n, 'веднъж за акаунт');
  assert.equal(await I.cardInvite(), `${at.origin}/p/${B}`); assert.equal(await I.cardInvite(true), `${at.origin}/p/${C}`); assert.equal(I.invite().url, `${at.origin}/p/${A}`);
  await P.webAuth('Борис', 'kon-reka-lampa', true); const p = P.befriend(); assert.equal(I.invite(), null, 'друг акаунт не праща чужда покана'); await p; assert.ok(I.invite());
});
