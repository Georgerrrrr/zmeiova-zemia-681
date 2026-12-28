// Известие в играта, че има нова версия: „Обнови“ я тегли, докато се играе, „Презареди“ връща в същия герой с нея. Само в приложението ('appupdate' от desktop/main.js).
import { h, fill, btn } from './dom.js';
import { T } from '../i18n/index.js';

/** Приложението чете адреса, както при екрана (core/fullscreen.js). */
const ask = (what) => tellApp('update=' + what);
export function tellApp(what) { const old = location.pathname + location.search + location.hash; if (/#(update|screen|friend)=/.test(old)) return; history.replaceState(history.state, '', '#' + what); setTimeout(() => history.replaceState(history.state, '', old)); }

export function createAppUpdate(ctx) {
  const el = h('aside', { class: 'appup', role: 'status', hidden: true }); let hid = '', s = null, going = false;
  const later = (k) => h('button', { class: 'ib close', 'aria-label': T('По-късно'), onclick: () => { hid = k; draw(); } }, h('b', null, '×'));
  function draw() {
    const st = s?.state, key = `${st}${s?.version}`, bar = el.querySelector('progress'); if (st !== 'done') going &&= st === 'waiting';
    if (!s || !['offer', 'loading', 'waiting', 'failed', 'found'].includes(st) || hid === key) { el.hidden = true; return; } el.hidden = false;
    if (st === 'loading' && bar) { bar.value = s.percent || 0; el.querySelector('.pc').textContent = `${s.percent || 0}%`; return; }
    const v = h('b', null, T('Нова версия {v}', { v: s.version })), p = (t) => h('p', null, t);
    if (st === 'offer') fill(el, later(key), v, p(T('Тегли се, докато играеш.')), btn(T('Обнови'), () => ask('start'), 'gold small'));
    else if (st === 'loading') fill(el, v, h('p', null, T('Тегля я, играй спокойно'), ' ', h('span', { class: 'pc' }, `${s.percent || 0}%`)), h('progress', { max: 100, value: s.percent || 0 }));
    else if (st === 'failed') fill(el, later(key), v, p(s.why || T('Обновяването прекъсна.')), btn(T('Опитай пак'), () => ask('start'), 'small'));
    else if (st === 'found') fill(el, later(key), v, p(T('Голямо обновяване. Пусни го от началния екран, щом свършиш играта.')));
    else if (s.role === 'guest') fill(el, later(key), v, p(T('Свалена е. Включва се, щом излезеш от света на приятеля си.')));
    else fill(el, later(key), v, p(going ? T('Презареждам…') : s.role === 'host' ? T('Готова е. Връщаш се в същия герой, а приятелите ти прекъсват за малко.') : T('Готова е. Връщаш се в същия герой.')), going ? null : btn(T('Презареди'), () => { if (ctx.state.me?.combat) return ctx.toast(T('Първо довърши боя.'), 'error'); going = true; draw(); ask('reload'); }, 'gold small'));
  }
  addEventListener('appupdate', (e) => { s = e.detail && typeof e.detail === 'object' ? e.detail : null; if (s?.state === 'offer' || s?.state === 'waiting') { const k = `${s.state}${s.version}`; if (hid !== k && el.dataset.k !== k) { el.dataset.k = k; ctx.sfx?.('open'); } } draw(); });
  return el;
}
