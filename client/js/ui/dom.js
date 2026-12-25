// Помощни функции за DOM. Чужд текст влиза САМО като текстов възел; innerHTML се ползва единствено за нашите SVG икони.
import { iconHTML } from './icons.js';
import { T, LANG, LANGS } from '../i18n/index.js';

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const k in props || {}) {
    const v = props[k]; if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') { if (typeof v === 'string') el.style.cssText = v; else for (const p in v) if (p.startsWith('--')) el.style.setProperty(p, v[p]); else el.style[p] = v[p]; }
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list' && k !== 'role') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids); return el;
}
function add(el, kids) { for (const c of kids) { if (c == null || c === false) continue; if (Array.isArray(c)) add(el, c); else el.append(c.nodeType ? c : String(c)); } }
/** Подменя съдържанието, като пази превъртането. */
export function fill(el, ...kids) { const t = el.scrollTop; el.textContent = ''; add(el, kids); if (t) el.scrollTop = t; return el; }

const tpl = document.createElement('template');
const icoCache = new Map();
/** Икона като елемент. Приема само id от нашия списък (iconHTML проверява). */
export function ico(id, color, cls) {
  const key = id + '|' + (color || '');
  let n = icoCache.get(key);
  if (!n) { tpl.innerHTML = iconHTML(id, { color }); n = tpl.content.firstElementChild; icoCache.set(key, n); }
  n = n.cloneNode(true); if (cls) n.classList.add(...cls.split(' ')); return n;
}
export function svgEl(markup) { tpl.innerHTML = markup; return tpl.content.firstElementChild; }

// Писане в DOM само при промяна
const memo = new WeakMap();
function same(el, k, v) { let m = memo.get(el); if (!m) memo.set(el, m = {}); if (m[k] === v) return true; m[k] = v; return false; }
export const setText = (el, v) => { v = String(v); if (!same(el, 't', v)) el.textContent = v; };
export const setClass = (el, c, on) => { on = !!on; if (!same(el, 'c' + c, on)) el.classList.toggle(c, on); };
export const setVar = (el, k, v) => { if (!same(el, k, v)) el.style.setProperty(k, v); };
export const setShown = (el, on) => { on = !!on; if (!same(el, 'shown', on)) el.hidden = !on; };
export const setAttr = (el, k, v) => { if (!same(el, 'a' + k, v)) el.setAttribute(k, v); };

/** Лента с пълнеж чрез transform (без reflow). */
export function bar(cls, label) {
  const fillEl = h('i'), txt = h('span'); const el = h('div', { class: 'bar ' + cls, role: 'meter', 'aria-label': label, 'aria-valuemin': 0 }, fillEl, txt);
  return { el, txt, set(v, max, text) { const k = max > 0 ? Math.max(0, Math.min(1, v / max)) : 0; setVar(fillEl, '--v', k.toFixed(3)); setText(txt, text ?? `${Math.round(v)} / ${Math.round(max)}`); setAttr(el, 'aria-valuenow', Math.round(v)); setAttr(el, 'aria-valuemax', Math.round(max)); } };
}
export function fmtTime(ms) {
  const s = Math.max(0, ms / 1000);
  if (s >= 3600) return Math.floor(s / 3600) + T(' ч'); if (s >= 90) return Math.round(s / 60) + T(' м'); if (s >= 3) return Math.ceil(s) + ''; return s.toFixed(1);
}
export const btn = (label, onclick, cls = '', icon) => h('button', { type: 'button', class: 'btn ' + cls, onclick }, icon && ico(icon), h('span', null, label));
export const store = {
  get(k, d) { try { const v = localStorage.getItem('z681.ui.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('z681.ui.' + k, JSON.stringify(v)); } catch { /* без localStorage */ } },
};
/** Превключвател БГ/EN. pick(език) се вика само при истинска смяна. */
export const langSwitch = (pick) => h('div', { class: 'seg langs', role: 'group', 'aria-label': 'Език / Language' }, LANGS.map(([k, name]) => h('button', { type: 'button', lang: k, class: k === LANG ? 'on' : '', 'aria-pressed': String(k === LANG), title: name, 'aria-label': name, onclick: () => { if (k !== LANG) pick(k); } }, k === 'bg' ? 'БГ' : 'EN')));
