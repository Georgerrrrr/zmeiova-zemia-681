// Услугата за приятели (cloud/priyateli-worker.js) срещу истински Worker: URL=ws://127.0.0.1:8787/ws node tools/ci/friends-check.mjs
import assert from 'node:assert/strict';
const URL_ = process.env.URL || 'ws://127.0.0.1:8787/ws', K = (c) => c.repeat(64), sleep = (t) => new Promise((r) => setTimeout(r, t)), tag = Date.now().toString(36);
const open = async (user, key) => {
  const ws = new WebSocket(URL_), got = []; ws.onmessage = (e) => got.push(e.data === 'p' ? { t: 'p' } : JSON.parse(e.data)); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('няма връзка')); });
  const c = { ws, got, send: (o) => ws.send(JSON.stringify(o)), wait: async (f, what) => { for (let n = 0; n < 80; n++) { const m = got.findLast(f); if (m) return m; await sleep(50); } throw new Error('не дойде: ' + what); }, list: (f, what) => c.wait((m) => m.t === 'list' && f(m), what) };
  if (user) { c.send({ t: 'hi', user, key }); c.me = await c.wait((m) => m.t === 'me', 'me'); } return c;
};
// първо най-новото и само с едно ново име: ако още отговаря старата версия, пробата спира тук и не изяжда дневните 10 нови имена на адрес
const z = await open('Зоя' + tag, K('d')); z.send({ t: 'erase', sure: true }); await z.wait((m) => m.code === 'key', 'новата версия');
const a = await open('Ана' + tag, K('a')), b = await open('Борис' + tag, K('b'));
b.send({ t: 'world', on: true, link: 'https://a-b.trycloudflare.com' });
a.send({ t: 'add', name: 'Няма' + tag }); await a.wait((m) => m.code === 'who', 'непознат'); a.send({ t: 'add', name: a.me.name }); await a.wait((m) => m.code === 'self', 'себе си');
a.send({ t: 'add', name: ('борис' + tag).toUpperCase() }); await a.list((m) => m.sent.length === 1 && !m.friends.length, 'поканата чака'); const ask = await b.list((m) => m.asks.length === 1, 'идва покана'); assert.equal(ask.asks[0].name, a.me.name);
a.send({ t: 'rtc', id: b.me.id, d: 'x', n: '1' }); await a.wait((m) => m.code === 'rtc', 'преди приемане няма връзка'); assert.ok(!b.got.some((m) => m.t === 'rtc'));
b.send({ t: 'accept', id: a.me.id }); const f = (await a.list((m) => m.friends.length === 1, 'приятели')).friends[0]; assert.deepEqual([f.on, f.host, f.link], [true, true, 'https://a-b.trycloudflare.com']);
b.send({ t: 'play', hero: { name: 'Чакийка', level: 7 } }); await a.list((m) => m.friends[0]?.hero?.name === 'Чакийка' && m.friends[0].hero.level === 7, 'с кой герой играе'); b.send({ t: 'play', hero: { name: '<b>', level: 1 } }); await a.list((m) => m.friends[0] && !m.friends[0].hero, 'лошо име не минава');
a.send({ t: 'rtc', id: b.me.id, d: 'оферта', n: '2' }); const o = await b.wait((m) => m.t === 'rtc', 'оферта'); b.send({ t: 'rtc', id: o.id, sid: o.sid, d: 'отговор', n: o.n }); assert.equal((await a.wait((m) => m.t === 'rtc', 'отговор')).d, 'отговор');
b.send({ t: 'world', on: true, link: 'https://evil.com' }); await a.list((m) => m.friends[0]?.host && m.friends[0].link === null, 'чужд линк не се разпраща');
const c = await open('Ана' + tag, K('c')); assert.equal(c.me.name, 'Ана' + tag + '#2', 'същото име с друга парола'); const a2 = await open('Ана' + tag, K('a')); assert.equal(a2.me.id, a.me.id, 'същият човек от друг компютър');
a.ws.send('p'); await a.wait((m) => m.t === 'p', 'жив');
b.ws.close(); await a.list((m) => m.friends[0] && !m.friends[0].on, 'вече не е онлайн'); a.send({ t: 'drop', id: b.me.id }); await a.list((m) => !m.friends.length, 'махнат'); const b2 = await open('Борис' + tag, K('b')); await b2.list((m) => !m.friends.length && !m.asks.length, 'махнат и при него');
const e = await open('Ема' + tag, K('e')); a.send({ t: 'code' }); const link = (await a.wait((m) => m.t === 'code' && !m.once, 'код за линк')).code; e.send({ t: 'use', code: link }); await e.wait((m) => m.t === 'ok' && m.name === a.me.name, 'приета покана от линк'); await a.list((m) => m.friends.some((f) => f.id === e.me.id), 'приятел веднага');
const html = await (await fetch(URL_.replace(/^ws/, 'http').replace(/ws$/, 'p/' + link))).text(); assert.ok(html.includes('zemia681://friend/' + link)); assert.ok(!(await (await fetch(URL_.replace(/^ws/, 'http').replace(/ws$/, 'p/<script>'))).text()).includes('<script>'));
a.send({ t: 'code', once: true }); const one = (await a.wait((m) => m.t === 'code' && m.once, 'код от играта')).code; assert.notEqual(one, link); b2.send({ t: 'use', code: one }); await b2.list((m) => m.friends.length === 1, 'приятел от играта'); c.send({ t: 'use', code: one }); await c.wait((m) => m.code === 'old', 'кодът от играта е за един'); a.send({ t: 'use', code: link }); await a.wait((m) => m.t === 'no' && m.code === 'self', 'своя код');
const bad = await open(); bad.send({ t: 'add', name: 'x' }); await bad.wait((m) => m.code === 'hi', 'без вход'); bad.send({ t: 'hi', user: '<b>', key: K('a') }); await bad.wait((m) => m.code === 'bad', 'лошо име'); bad.ws.send('x'.repeat(30000)); for (let n = 0; n < 40 && bad.ws.readyState < 2; n++) await sleep(50); assert.ok(bad.ws.readyState >= 2, 'огромното съобщение затваря');
// изтриване: само със своя ключ; името остава запазено за същия човек, връща се само по изрично желание
const y = await open('Яна' + tag, K('f')), z2 = await open('Зоя' + tag, K('d')); z.send({ t: 'code' }); const zc = (await z.wait((m) => m.t === 'code', 'код')).code; y.send({ t: 'use', code: zc }); await y.list((m) => m.friends.length === 1, 'приятели преди изтриване');
for (const m of [{ sure: true }, { sure: true, key: K('f') }, { key: K('d') }, { sure: true, key: { x: 1 } }]) { z.got.length = 0; z.send({ t: 'erase', ...m }); await z.wait((q) => q.code === 'key', 'отказ'); } assert.equal(y.got.findLast((m) => m.t === 'list').friends.length, 1);
z.send({ t: 'erase', sure: true, key: K('d'), id: y.me.id, user: y.me.name }); await z.wait((m) => m.t === 'ok' && m.what === 'erased', 'изтрит'); await y.list((m) => !m.friends.length && !m.asks.length && !m.sent.length, 'няма го и при приятеля'); await z2.wait((m) => m.code === 'gone', 'другият му компютър излиза');
y.got.length = 0; y.send({ t: 'use', code: zc }); await y.wait((m) => m.code === 'old', 'поканата не важи'); y.send({ t: 'add', name: 'Зоя' + tag }); await y.wait((m) => m.code === 'who', 'няма такъв');
const thief = await open('ЗОЯ' + tag, K('9')); assert.equal(thief.me.name, 'ЗОЯ' + tag + '#2', 'чужд не взима името'); const quiet = await open(); quiet.send({ t: 'hi', user: 'Зоя' + tag, key: K('d') }); await quiet.wait((m) => m.code === 'gone', 'не се връща сам');
quiet.send({ t: 'hi', user: 'Зоя' + tag, key: K('d'), back: true }); const nov = await quiet.wait((m) => m.t === 'me', 'връща се по желание'); assert.equal(nov.name, 'Зоя' + tag); assert.notEqual(nov.id, z.me.id); await quiet.list((m) => !m.friends.length, 'без приятели');
console.log('Услугата за приятели мина.'); process.exit(0);
