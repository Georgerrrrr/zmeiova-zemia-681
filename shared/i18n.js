// Езици: български (ключът е самият текст) и преводи. Без DOM: ползват го и клиентът, и сървърът. Собственик: ui-designer.
import * as DATA from './data/index.js';
import { POIS } from './geo.js';
import { REGIONS } from './constants.js';

let lang = 'bg';
const dicts = Object.create(null);
const tables = { ...DATA, POIS, REGIONS };

export const LANGS = [['bg', 'Български'], ['en', 'English']];
export const getLang = () => lang;
export const setLang = (l) => { lang = LANGS.some(([k]) => k === l) ? l : 'bg'; return lang; };
/** Речник { 'български шаблон': 'превод' }. Повторно добавяне допълва. */
export const addDict = (l, dict) => { dicts[l] = Object.assign(dicts[l] || Object.create(null), dict); };
/** Още таблици за препратки, напр. addRefs({ NODE_TYPES }). */
export const addRefs = (t) => { Object.assign(tables, t); };

const own = (o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
/** Стойност на променлива: число/низ, препратка ['ITEMS', id] (името от данните) или вложен шаблон { k, v }. */
function value(v) {
  if (Array.isArray(v)) {
    if (v.length === 2 && typeof v[0] === 'string' && tables[v[0]]) return own(tables[v[0]], v[1])?.name ?? String(v[1]);
    return v.map(value).join(', ');
  }
  if (v && typeof v === 'object') return typeof v.k === 'string' ? T(v.k, v.v) : '';
  return v == null ? '' : String(v);
}
/**
 * Превежда шаблон: T('Нужно е ниво {n}.', { n: 5 }). Без превод връща българския.
 * В превода може и {n:point|points}: първата форма при n = 1, иначе втората.
 */
export function T(bg, vars) {
  const s = (lang !== 'bg' && dicts[lang]?.[bg]) || String(bg ?? '');
  if (!vars) return s;
  return s.replace(/\{([\p{L}\p{N}_]+)(?::([^{}|]*)\|([^{}|]*))?\}/gu, (all, k, one, many) => {
    const v = own(vars, k); if (v === undefined) return all;
    return one === undefined ? value(v) : Number(v) === 1 ? one : many;
  });
}
/** Текстът на съобщение от сървъра на езика на клиента: по { k, v }, а без тях по готовия български текст. */
export function trMsg(m, field = 'msg') {
  if (!m) return '';
  return typeof m.k === 'string' && m.k ? T(m.k, m.v || {}) : T(m[field] ?? '');
}
