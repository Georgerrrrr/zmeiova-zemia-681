// Акаунтът в официалния свят: изтриване. Едно и също в Настройки (в света) и в прозореца при избора на герой.
import { h, btn } from './dom.js';
import { T } from '../i18n/index.js';

/** fail(текст): къде се показва липса на връзка; отговорът на сървъра идва като обикновена грешка. */
export function accountForm(ctx, fail = (t) => ctx.toast(t, 'error')) {
  const pass = h('input', { class: 'inp', type: 'password', maxLength: 100, autocomplete: 'current-password', 'aria-label': T('Парола') }), note = h('p', { class: 'snote', role: 'alert' });
  const ask = () => {
    const p = pass.value; if (p.length < 4) { note.textContent = T('Напиши паролата си.'); pass.focus(); return; } note.textContent = '';
    ctx.confirm(T('Да изтриеш ли завинаги акаунта си и всичките си герои в официалния свят? Няма връщане.'), async () => { pass.value = ''; try { await ctx.actions.eraseAccount(p); } catch { fail(T('Няма връзка със сървъра. Нищо не е изтрито.')); } }, T('Изтрий завинаги'));
  };
  const go = btn(T('Изтрий акаунта'), null, 'red', 'trash'); go.type = 'submit';
  return [h('h5', null, T('Изтриване на акаунта')), h('p', { class: 'snote' }, T('Изтриват се акаунтът ти в официалния свят, всичките му герои, вещите и златото им. Героите в другите ти светове остават.')),
    h('p', { class: 'snote' }, T('Старите данни стоят в резервните копия на сървъра до 30 дни, докато той работи. Изтритият акаунт не се връща от тях.')),
    h('form', { onsubmit: (e) => { e.preventDefault(); ask(); } }, h('label', { class: 'srow' }, h('span', { class: 'sl' }, T('Парола'), h('small', null, T('Същата, с която влизаш.'))), h('span', { class: 'sc' }, pass)), note, h('div', { class: 'acts end' }, go))];
}
