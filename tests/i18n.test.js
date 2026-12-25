// Преводи: всеки T('…') в клиента, tx('…') в сървъра и имената от общите таблици имат английски със същите променливи.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import en from '../client/js/i18n/en.js';
import { T, trMsg, setLang, addDict } from '../shared/i18n.js';
import { QUALITY } from '../shared/constants.js';
import { RIVERS } from '../shared/geo.js';
import { ITEMS } from '../shared/data/index.js';

const ROOT = path.join(import.meta.dirname, '..');
const files = (dir) => fs.readdirSync(path.join(ROOT, dir), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => path.join(dir, f));
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const unesc = (s) => s.replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c));
const calls = (fn, src) => [...src.matchAll(new RegExp(`(?<![\\w.$])${fn}\\(\\s*'((?:[^'\\\\\\n]|\\\\.)*)'`, 'g'))].map((m) => unesc(m[1]));
const vars = (s) => [...new Set([...s.matchAll(/\{([\p{L}\p{N}_]+)(?::[^{}|]*\|[^{}|]*)?\}/gu)].map((m) => m[1]))].sort().join();
const CLIENT = files('client/js').filter((f) => !/i18n[\\/]en\.js$/.test(f)), SERVER = files('server/game');
const keys = new Map(), put = (k, f) => { if (!keys.has(k)) keys.set(k, f); };
for (const f of CLIENT) for (const k of calls('T', read(f))) put(k, f);
const uiCount = keys.size;
for (const f of SERVER) for (const k of calls('tx', read(f))) put(k, f);
const total = keys.size;
for (const q of QUALITY) put(q.name, 'QUALITY'); for (const r of RIVERS) put(r.name, 'RIVERS');

test('събират се шаблони от клиента и от сървъра', () => {
  assert.ok(uiCount > 400, `клиент: ${uiCount}`); assert.ok(total - uiCount > 100, `сървър: ${total - uiCount}`);
});
test('всеки шаблон има английски превод', () => {
  assert.deepEqual([...keys].filter(([k]) => typeof en[k] !== 'string' || !en[k]).map(([k, f]) => `${f}: ${k}`), []);
});
test('преводите пазят променливите и нямат кирилица', () => {
  for (const [k, v] of Object.entries(en)) { assert.equal(vars(v), vars(k), k); assert.doesNotMatch(v, /[а-яё]/i, k); }
});
test('няма непреведени текстове в интерфейса извън T()', () => {
  const bad = [];
  for (const f of CLIENT.filter((x) => /[\\/](ui|core)[\\/]|main\.js$/.test(x) && !/icons\.js$/.test(x))) for (const [i, line] of read(f).split('\n').entries()) {
    if (/^\s*(\/\/|\*|\/\*)|^const (NAMES|EMO) |^  function parse\(/.test(line)) continue;
    const s = line.replace(/\/\*.*?\*\//g, '').replace(/(^|\s)\/\/ .*$/, '').replace(/console\.\w+\((?:[^()]|\([^()]*\))*\)/g, '').replace(/(?<![\w.$])T\(\s*'(?:[^'\\]|\\.)*'/g, 'T(');
    for (const m of s.matchAll(/'((?:[^'\\]|\\.)*[а-я](?:[^'\\]|\\.)*)'|`([^`]*[а-я][^`]*)`/gi)) if (!['ш', 'о', 'БГ', 'Език / Language'].includes(m[1])) bad.push(`${f}:${i + 1}: ${m[0].slice(0, 80)}`);
  }
  assert.deepEqual(bad, []);
});
test('T и trMsg: променливи, препратки, множествено число, непознат ключ', () => {
  addDict('en', { ...en, 'тест {n}': '{n} {n:point|points}' }); const id = Object.keys(ITEMS)[0];
  try {
    assert.equal(T('Говори с {name}', { name: '{x} <b>' }), 'Говори с {x} <b>');
    setLang('en');
    assert.equal(T('няма ме'), 'няма ме'); assert.equal(T('тест {n}', { n: 1 }), '1 point'); assert.equal(T('тест {n}', { n: 3 }), '3 points');
    assert.equal(trMsg({ text: 'готов', k: 'Нужен е дар: {item} × {qty}.', v: { item: ['ITEMS', id], qty: 2 } }, 'text'), `An offering is needed: ${ITEMS[id].name} × 2.`);
    assert.equal(trMsg({ msg: 'Нямаш дъх.' }), 'You are out of breath.'); assert.equal(trMsg({ msg: 'сурово', k: 'непознат', v: {} }), 'непознат');
    assert.equal(trMsg({ k: 'Гробът на {name}', v: { name: '__proto__' } }), 'Grave of __proto__');
    assert.equal(setLang('xx'), 'bg');
  } finally { setLang('bg'); }
});
