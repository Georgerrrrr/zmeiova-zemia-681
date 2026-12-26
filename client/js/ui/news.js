// „Какво е ново“: съдържанието е в shared/news.js.
import { KINDS, NEWS } from '../../shared/news.js';
import { h, btn } from './dom.js';
import { T, LANG } from '../i18n/index.js';

const en = LANG === 'en' ? 1 : 0, KEY = 'z681.news';
export const newsBody = () => h('div', { class: 'news scroll', tabIndex: 0 }, NEWS.map((n) => h('section', null, h('h3', null, T('Версия {v}', { v: n.v })), KINDS.filter(([k]) => n[k]).map(([k, bg, e]) => [h('h4', { class: k }, en ? e : bg), h('ul', null, n[k].map((x) => h('li', null, x[en])))]))));
/** В браузър: веднъж след обновяване. Приложението ги показва само в началния си екран, а новият играч няма с какво да сравнява. */
export function newsOnce(root) {
  if (navigator.userAgent.includes('Electron')) return;
  let seen; try { seen = localStorage.getItem(KEY); if (seen === NEWS[0].v) return; if (!seen && !localStorage.getItem('z681.user') && !localStorage.getItem('z681.last')) return localStorage.setItem(KEY, NEWS[0].v); } catch { return; }
  const close = () => { try { localStorage.setItem(KEY, NEWS[0].v); } catch { /* */ } box.remove(); removeEventListener('keydown', esc, true); }, esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  const ok = btn(T('Добре'), close, 'gold'), box = h('div', { class: 'newsbox' }, h('div', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': T('Какво е ново') }, h('h2', null, T('Какво е ново')), newsBody(), h('div', { class: 'acts end' }, ok)));
  addEventListener('keydown', esc, true); root.append(box); ok.focus({ preventScroll: true });
}
