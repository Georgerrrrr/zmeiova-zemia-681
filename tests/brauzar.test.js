// Влизане през браузъра: вратата в услугата (cloud/brauzar.js), подписът за истинския адрес и срещата след първите 30 минути.
// С истински Worker: tools/ci/brauzar-check.mjs; с истински браузър: tools/ci/brauzar-igra.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createDoor, invitePage, langOf } from '../cloud/brauzar.js';
import { doorSig, readDoor } from '../server/vrata.js';
import { createGame } from '../server/game/game.js';
import { createStorage } from '../server/storage.js';
import { webKeys, worldKey } from '../client/js/core/accountkey.js';

const TAEN = 'https://taen-domeyn.example.com', KEY = 'ab'.repeat(32), AT = 'https://pokana.workers.dev', CODE = 'a'.repeat(20);
const kit = (answer) => { const sent = [], waits = []; const d = createDoor({ ask: async (c) => ({ url: TAEN, door: KEY, who: c === CODE ? 'Асен' : '' }), cache: () => null, fetch: async (u, o) => { sent.push([u, o]); return answer(u, o); } }); return { sent, go: (p, o) => d.game(new Request(AT + p, o), { waitUntil: (x) => waits.push(x) }), invite: (o) => d.invite(new Request(AT + '/p/' + CODE, o), CODE) }; };
const every = async (r) => [...r.headers].join('\n') + await r.text();

test('адресът на сървъра не излиза: нито при ред, нито при грешка, пренасочване или бъбрив отговор', async () => {
  const BAD = [() => new Response(`<html id="boot">${TAEN}</html>`, { headers: { 'Content-Type': 'text/html' } }), () => new Response(null, { status: 302, headers: { Location: TAEN } }), () => new Response(`Error 1033 ${TAEN}`, { status: 530, headers: { Server: TAEN } }), () => { throw new Error('fetch ' + TAEN); }, () => new Response('<html id="boot"></html>', { headers: { 'X-Otkade': TAEN, 'Report-To': TAEN, 'Set-Cookie': 'a=' + TAEN } })];
  for (const [i, f] of BAD.entries()) for (const p of ['/igra/', '/igra/world', '/igra/b/main-X.js', '/igra/koi?p=' + CODE]) { const r = await kit(f).go(p); assert.doesNotMatch(await every(r), /taen-domeyn/i, i + p); if (i < 4 && p === '/igra/') assert.equal(r.status, 503); }
});
test('заявки само по списъка и само към обявения адрес, без следване на пренасочване', async () => {
  const k = kit(() => new Response('ok')); for (const p of ['/igra/js/main.js', '/igra/server/index.js', '/igra//evil.com', '/igra/https://evil.com/', '/igra/b//evil.com', '/igra/b/.tayno', '/igra/a-07038531a1/js/main.js', '/igra/b/x?u=https://evil.com/', '/igra/b/@evil.com']) await k.go(p);
  for (const [u, o] of k.sent) { assert.equal(new URL(u).origin, TAEN); assert.equal(o.redirect, 'manual'); assert.doesNotMatch(u, /\?/); } assert.deepEqual(k.sent.map(([u]) => new URL(u).pathname), ['/igra/b/x', '/igra/b/@evil.com']);
});
test('чужда страница не отваря връзка и не праща доклад', async () => {
  const k = kit(() => new Response('{}')); for (const Origin of ['https://evil.com', 'null', '']) for (const [p, o] of [['/igra/ws', { headers: { Origin, Upgrade: 'websocket' } }], ['/igra/report', { method: 'POST', body: '{}', headers: { Origin } }]]) assert.equal((await k.go(p, o)).status, 403); assert.equal(k.sent.length, 0);
});
test('към сървъра: истинският адрес и кой кани, подписани; преправено или старо не важи', async () => {
  const k = kit(() => new Response(null, { status: 200 })); await k.go('/igra/ws?p=' + CODE, { headers: { Origin: AT, Upgrade: 'websocket', 'CF-Connecting-IP': '203.0.113.7', 'X-681-Ip': '1.1.1.1' } });
  const h = Object.fromEntries(Object.entries(k.sent[0][1].headers).map(([a, b]) => [a.toLowerCase(), b])), req = (x = {}, a = '127.0.0.1') => ({ headers: { ...h, ...x }, socket: { remoteAddress: a } });
  assert.deepEqual(readDoor(req(), KEY), { ip: '203.0.113.7', by: 'Асен' }); assert.equal(readDoor(req({ 'x-681-ip': '9.9.9.9' }), KEY), null); assert.equal(readDoor(req({ 'x-681-kani': Buffer.from('Крум').toString('base64url') }), KEY), null);
  assert.equal(readDoor(req(), KEY, Date.now() + 11 * 60e3), null); assert.equal(readDoor(req(), 'cd'.repeat(32)), null); assert.equal(readDoor(req({}, '10.0.0.5'), KEY), null, 'само от тунела'); assert.equal(readDoor(req(), null), null); assert.equal(doorSig(KEY, '1.1.1.1', '1', '').length, 64);
});
test('страницата: език, име без код в него, изход и при спящ свят', () => {
  const q = (l, u = '/') => langOf(new Request(AT + u, { headers: l ? { 'Accept-Language': l } : {} })); assert.deepEqual([q('bg-BG'), q('en'), q('de,bg;q=0.5'), q(''), q('en', '/?lang=bg')], ['bg', 'en', 'en', 'en', 'bg']);
  const o = { code: CODE, who: '<script>', awake: true, lang: 'bg', origin: AT }; assert.doesNotMatch(invitePage(o), /<script/); assert.match(invitePage(o), /Влез в играта/); assert.match(invitePage(o), /zemia681:\/\/friend\//); const s = invitePage({ ...o, awake: false }); assert.match(s, /Светът спи/); assert.doesNotMatch(s, /\/igra\//);
});
test('клиентът и настройката: затворено по подразбиране, без адрес на сървър в кода', () => {
  const R = path.join(import.meta.dirname, '..'), read = (f) => fs.readFileSync(path.join(R, f), 'utf8'); assert.match(read('cloud/priyateli.toml'), /^BRAUZAR = "0"$/m); for (const f of ['client/js/core/pokana.js', 'tools/brauzar-start.js']) assert.doesNotMatch(read(f), /https?:\/\/|\/official/);
  const k = webKeys('Асен', 'kon-reka-lampa', 'x'); assert.equal(k.world, worldKey('Асен', 'kon-reka-lampa', 'x')); assert.notEqual(k.world, k.friends);
});
test('срещата: чак след гръбнака, веднъж, в една дружина; без право върху чужд акаунт', () => {
  let t = 1e12; const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'z681-pok-')), g = createGame({ storage: createStorage(dir), now: () => t, official: true }), run = (ms) => { for (let i = 0; i < ms / 50; i++) { t += 50; g.tick(); } };
  const join = (user, by, x = {}) => { const log = [], c = g.connect((o) => log.push(JSON.parse(JSON.stringify(o))), { ip: 'ip' + Math.random(), by, close() {} }); c.receive({ t: 'auth', mode: 'app', app: webKeys(user, 'kon-reka-lampa', 'w').world, appUser: user, have: false, ...x }); return { c, log, last: (k) => log.findLast((m) => m.t === k) }; };
  const enter = (s, name) => { s.c.receive({ t: 'createChar', name, race: 'bulgar', classId: 'warrior', look: {} }); s.c.receive({ t: 'enter', charId: s.last('chars').chars[0].id }); return [...g.world.players.values()].find((p) => p.name === name); };
  try {
    const a = join('Асен', ''), A = enter(a, 'Асен'); assert.equal(join('Асен', 'Асен', { app: 'e'.repeat(64) }).last('error').code, 'taken'); assert.equal(join('Асен', '', { app: 'e'.repeat(64), have: true }).last('error').code, 'auth'); assert.equal(join('Нямаме', '', { have: true }).last('error').code, 'auth');
    const b = join('Борис', 'Асен'), B = enter(b, 'Борис'), c = join('Вида', 'Асен#2'), C = enter(c, 'Вида'); run(3000); assert.ok(B.quests.active.some((q) => q.id === 'q_n_rog')); assert.ok(!b.last('pokana')); assert.ok(a.log.some((m) => /Борис дойде/.test(m.text || ''))); b.c.receive({ t: 'pokana' }); assert.equal(b.last('error').msg, 'Поканата е изтекла.');
    for (const p of [A, B, C]) { p.quests.active.length = 0; for (const q of ['q_n_rog', 'q_n_polet']) p.quests.done.push(q); p.combatUntil = 0; } for (const p of [A, B]) p.hp = p.maxHp; A.x += 40; run(2000);
    assert.equal(b.last('pokana')?.from, 'Асен'); assert.ok(!c.last('pokana'), 'име с #2 е друг човек'); b.c.receive({ t: 'pokana', yes: true }); b.c.receive({ t: 'pokana' }); assert.equal(B.party, null, 'без съгласието на канещия гостът не идва'); assert.deepEqual(a.last('pokana'), { t: 'pokana', from: 'Борис', gost: true }); c.c.receive({ t: 'pokana', yes: true }); assert.equal(B.party, null, 'друг не може да съгласи вместо него'); a.c.receive({ t: 'pokana', yes: true }); assert.ok(Math.hypot(A.x - B.x, A.z - B.z) < 25); assert.ok(B.party && B.party === A.party); b.log.length = 0; run(6 * 60e3 / 20); b.c.receive({ t: 'pokana' }); assert.equal(b.last('error').msg, 'Поканата е изтекла.', 'само веднъж');
  } finally { g.closeAll(); fs.rmSync(dir, { recursive: true, force: true }); }
});
