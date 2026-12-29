// Поканата за приятели при домакина: картичка в играта, докато линкът се прави, щом е готов и ако не стане. После линкът е в менюто (Esc) и в „Дружина“.
import { h, fill, btn } from './dom.js';
import { T } from '../i18n/index.js';
import { copyInvite, hosting, invite, onInvite, retryInvite } from '../core/invite.js';

const KEY = 'z681.linkcard'; // последният затворен или копиран линк: след „Презареди“ не излиза пак
export function createLinkCard(ctx) {
  const el = h('aside', { class: 'appup linkup', role: 'status', hidden: true }); let done = '', shown = '';
  try { done = sessionStorage.getItem(KEY) || ''; } catch { /* без памет */ }
  const close = (k) => { done = k; try { sessionStorage.setItem(KEY, k); } catch { /* без памет */ } draw(); };
  function draw() {
    const v = hosting() ? invite() : null, k = v ? v.url || v.state : ''; if (!v || k === done) { el.hidden = true; shown = ''; return; } if (k === shown) return;
    shown = k; el.hidden = false; const x = h('button', { class: 'ib close', 'aria-label': T('Затвори'), onclick: () => close(k) }, h('b', null, '×')), p = (t) => h('p', null, t);
    if (v.state === 'ready') fill(el, x, h('b', null, T('Покани приятели')), p(T('Линкът е готов. Копирай го и го прати в чата си.')), btn(T('Копирай линка'), async () => { if (!await copyInvite()) return ctx.toast(T('Линкът не можа да се копира. Вземи го от началния екран.'), 'error'); ctx.toast(T('Линкът е копиран. Прати го на приятел: Ctrl+V.'), 'info'); close(k); }, 'gold small'));
    else if (v.state === 'failed') fill(el, x, h('b', null, T('Линкът за приятели не стана')), p(T('Провери интернета си.')), btn(T('Опитай пак'), retryInvite, 'small'));
    else fill(el, x, h('b', null, T('Правя линка за приятелите ти')), p(T('Отнема до минута. Играй спокойно, ще ти кажа, щом е готов.')));
  }
  onInvite(draw); draw(); return el;
}
