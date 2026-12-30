// Езикът на началния екран: всеки видим текст в лаунчера и всяко съобщение от desktop/*.js има английски в desktop/ui/ezik.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import '../desktop/ui/ezik.js';
import { NEWS, KINDS } from '../shared/news.js';
import { FRIENDS_URL } from '../shared/constants.js';
const { EN, T, set } = globalThis.EZIK, D = path.join(import.meta.dirname, '..', 'desktop'), read = (f) => fs.readFileSync(path.join(D, f), 'utf8'), CYR = /[а-яё]/i;
const VAR = /\{\w+(?::[^{}|]*\|[^{}|]*)?\}/g, shape = (s) => s.replace(VAR, '§'), names = (s) => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort().join(), SHAPES = new Set(Object.keys(EN).map(shape));
/** Низовете с кирилица в кода, без коментарите и дневника; ${…} става §. Готовите двойки ['български', 'english'] не искат превод. */
function texts(src) {
  const out = [];
  for (let line of src.replace(/(^|[\s;,{}()])\/\*[\s\S]*?\*\//g, '$1').split('\n')) {
    line = line.replace(/^\s*\/\/.*$/, '').replace(/\s\/\/ .*$/, '').replace(/\['[^']*', '[^'а-яА-Я]*'\]/g, '[]').replace(/console\.\w+\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, '');
    for (const m of line.matchAll(/'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)) if (CYR.test(m[0])) out.push(shape((m[1] ?? m[2]).replace(/\$\{[^{}]*\}/g, '§')));
  }
  return out;
}
// Не стигат до екрана: дневникът на линка и обновяването, вътрешни причини и разпознаване на текст
const INNER = { 'tunnel.js': /./, 'quick.js': /^(отговор |няма отговор|връзката замря|непълно парче|повредено парче|повреден файл: |липсва файл: |Списъкът на новата версия е повреден: )/, 'updater.js': /^отговор |^\[обновяване\]/, 'accounts.js': /^непознат вид$/, 'heroes.js': /^(непознат вид|гост |свой)$/, 'direct.js': /./, 'reports.js': /^Доклад §$/ };

test('launcher.html: всеки текст и надпис има превод', () => {
  const html = read('ui/launcher.html').replace(/<(\w+)[^>]*translate="no"[^>]*>[^<]*<\/\1>/g, ''), all = [...html.matchAll(/>([^<]+)</g), ...html.matchAll(/ (?:title|aria-label|placeholder|alt)="([^"]+)"/g)].map((m) => m[1].trim()).filter((s) => CYR.test(s));
  assert.ok(all.length > 80); assert.deepEqual(all.filter((s) => !EN[s]), []);
});
test('launcher.js и show.js: всеки низ е ключ в речника и минава през put/attr', () => {
  for (const f of ['ui/launcher.js', 'ui/show.js']) { assert.deepEqual(texts(read(f)).filter((s) => !SHAPES.has(s)), [], f); assert.doesNotMatch(read(f), /(?:textContent|title|placeholder|innerHTML) = [^;]*['`„][^'`;]*[а-я]/i, f); }
  assert.ok(texts(read('ui/launcher.js')).length > 90);
});
test('съобщенията от приложението имат превод', () => {
  let n = 0; for (const f of fs.readdirSync(D).filter((x) => x.endsWith('.js') && x !== 'boot.js')) { const all = texts(read(f)).filter((s) => !INNER[f]?.test(s)); n += all.length; assert.deepEqual(all.filter((s) => !SHAPES.has(s)), [], f); }
  assert.ok(n > 80, String(n));
  assert.doesNotMatch(read('main.js'), /(?:title|message|detail|buttonLabel|buttons): \[?['`][^'`]*[а-я]/i, 'диалозите минават през L()');
});
test('преводите пазят променливите, без кирилица и без излишни ключове', () => {
  for (const [k, v] of Object.entries(EN)) { assert.equal(names(v), names(k), k); assert.doesNotMatch(v, CYR, k); assert.ok(v.length < k.length * 1.6 + 14, 'дълго: ' + v); }
  const used = new Set([...fs.readdirSync(D).filter((x) => x.endsWith('.js')).flatMap((f) => texts(read(f))), ...texts(read('ui/launcher.js')), ...texts(read('ui/show.js'))]), html = read('ui/launcher.html'), other = fs.readFileSync(path.join(D, '../server/storage.js'), 'utf8');
  assert.deepEqual(Object.keys(EN).filter((k) => !used.has(shape(k)) && !html.includes(k) && !texts(other).includes(shape(k))), []);
});
test('готовите съобщения се познават по шаблона, а чуждите имена не се превеждат', () => {
  try {
    set('en');
    assert.equal(T('Няма свободен порт между 8080 и 8099. Затвори другия сървър и опитай пак.'), 'There is no free port between 8080 and 8099. Close the other server and try again.');
    assert.equal(T('Светът не можа да тръгне: Грешна парола.'), 'The world could not start: Wrong password.'); assert.equal(T('Връзката с интернет прекъсна. (ETIMEDOUT)'), 'The internet connection dropped. (ETIMEDOUT)');
    assert.equal(T('Вече сте приятели с Вход.'), 'You and Вход are now friends.'); assert.equal(T('Ти си {name}', { name: '{name} <b>' }), 'You are {name} <b>'); assert.equal(T('непознато'), 'непознато'); assert.equal(T('constructor'), 'constructor');
    assert.equal(T(['Влез', 'Join']), 'Join'); assert.equal(T('Свалям новата версия: {load}.', { load: { k: '{p}% от {mb} MB', v: { p: 5, mb: 20 } } }), 'Downloading the new version: 5% of 20 MB.');
    set('bg'); assert.equal(T('Версия {v}', { v: 3 }), 'Версия 3'); assert.equal(T(['Влез', 'Join']), 'Влез');
  } finally { set('bg'); }
});
test('„Какво е ново“ е пълно на двата езика', () => {
  for (const k of KINDS) assert.equal(k.length, 3);
  for (const n of NEWS) for (const [k] of KINDS) for (const s of n[k] || []) assert.ok(Array.isArray(s) && s[0] && s[1] && !CYR.test(s[1]), `${n.v}: ${s}`);
});
test('правилата и поверителността се отварят само от нашия адрес', () => {
  const links = [...read('ui/launcher.html').matchAll(/<a ([^>]*)>/g)].map((m) => m[1]); assert.equal(links.length, 4); assert.match(FRIENDS_URL, /priyateli-681\.zmeiova-zemia\.workers\.dev/);
  for (const a of links) assert.match(a, /^data-doc href="https:\/\/priyateli-681\.zmeiova-zemia\.workers\.dev\/(rules|privacy)#bg" target="_blank" rel="noopener"$/);
});
