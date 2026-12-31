// Името на змейчето: предложения, свое име, „После“. Отваря се след излюпването (bus „zmeycheIme“) и от прозореца на героя.
// Сървърът решава: успехът идва като ново self.zmeyche.name, отказът като error с код „zmeyche“ (docs/CONTRACT.md §30).
import { h, fill, btn, setText } from '../dom.js';
import { T, trMsg } from '../../i18n/index.js';

/** Същото правило като на сървъра: 2–16 букви, само кирилица или само латиница. Тук е за подсказка, последната дума е негова. */
const OK = /^[\p{Script=Cyrillic}]{2,16}$|^[A-Za-z]{2,16}$/u, SHOW = 6;
const NAMES = () => [T('Искра'), T('Жарко'), T('Люспи'), T('Гръмчо'), T('Ветра'), T('Сияна'), T('Бурко'), T('Звездин'), T('Въглен'), T('Перуника'), T('Калин'), T('Росен')];
const why = (n) => (!n ? '' : /\s/.test(n) ? T('Името е една дума, без интервали.') : /[^\p{Script=Cyrillic}A-Za-z]/u.test(n) ? T('Само букви: без цифри и знаци.') : /[A-Za-z]/.test(n) && /\p{Script=Cyrillic}/u.test(n) ? T('Смесени са кирилица и латиница. Избери едната.') : n.length < 2 ? T('Поне две букви.') : '');
let turn = 0;

export const ime = {
  id: 'ime', title: T('Името на змейчето'), icon: 'dragon', cls: 'w-ime', center: true, over: true,
  build(ctx) {
    const { net, state, bus } = ctx; let sent = '', busy = 0, done = false;
    const input = h('input', { type: 'text', maxLength: 16, autocomplete: 'off', autocapitalize: 'words', spellcheck: false, enterKeyHint: 'done', 'aria-label': T('Име на змейчето'), placeholder: T('Свое име'), oninput: () => { sent = ''; check(); }, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); give(); } if (e.key === 'Escape') { e.preventDefault(); ctx.close('ime'); } } });
    const note = h('p', { class: 'imnote', role: 'status', 'aria-live': 'polite' }), list = h('div', { class: 'imlist', role: 'group', 'aria-label': T('Предложения') }), text = h('p', { class: 'imtext' });
    const ok = btn(T('Това е името'), () => give(), 'gold'), later = btn(T('После'), () => ctx.close('ime')), other = btn(T('Други'), () => names(), 'small');
    const eye = h('input', { type: 'checkbox', onchange: () => net.send({ t: 'zmeyche', op: eye.checked ? 'show' : 'hide' }) }), seen = h('label', { class: 'imeye' }, eye, h('span', null, T('Другите виждат змейчето до мен')));
    const value = () => input.value.trim().normalize('NFC');
    function say(t, bad) { setText(note, t); note.classList.toggle('bad', !!bad); input.setAttribute('aria-invalid', bad ? 'true' : 'false'); }
    function check() { const n = value(), w = why(n); say(w || T('От 2 до 16 букви.'), !!w); ok.disabled = !OK.test(n) || !!busy; for (const b of list.children) b.setAttribute('aria-pressed', String(b.textContent === n)); }
    function names() { const A = NAMES(); fill(list, Array.from({ length: SHOW }, (_, i) => { const n = A[(turn + i) % A.length]; return h('button', { type: 'button', class: 'imname', onclick: () => { input.value = n; sent = ''; check(); ok.focus({ preventScroll: true }); } }, n); })); turn = (turn + SHOW) % A.length; check(); }
    function wait(on) { clearTimeout(busy); busy = on ? setTimeout(() => { wait(false); say(T('Няма отговор. Опитай пак.'), true); }, 6000) : 0; check(); }
    function give() { const n = value(); if (busy) return; if (!OK.test(n)) { say(why(n) || T('От 2 до 16 букви.'), true); input.focus(); return; } if (n.toLowerCase() === (state.me?.zmeyche?.name || '').toLowerCase()) return ctx.close('ime'); sent = n; net.send({ t: 'zmeyche', op: 'name', name: n }); wait(true); }
    bus.on('msg:error', (m) => { if (m.code !== 'zmeyche' || !ctx.isOpen('ime')) return; wait(false); say(trMsg(m) || T('Нещо се обърка.'), true); input.focus(); input.select(); });
    function refresh() {
      const z = state.me?.zmeyche; if (!z) return; seen.hidden = !z.name; if (document.activeElement !== eye) eye.checked = !z.hide;
      if (z.name && sent && z.name.toLowerCase() === sent.toLowerCase()) { sent = ''; wait(false); done = true; ctx.close('ime', true); }
    }
    return {
      el: h('div', { class: 'imbody' }, text, list, h('div', { class: 'imrow' }, input, other), note, seen, h('div', { class: 'imbtns' }, later, ok)),
      open() { const z = state.me?.zmeyche; done = false; sent = ''; wait(false); setText(text, z?.name ? T('Сега се казва {name}. Името се сменя веднъж на ден.', { name: z.name }) : T('Гледа само теб и чака. Как ще го викаш?')); setText(later.lastChild, z?.name ? T('Затвори') : T('После')); input.value = z?.name || ''; turn = Math.floor(Math.random() * 12); names(); if (z?.name) check(); refresh(); if (!state.isTouch) setTimeout(() => input.focus({ preventScroll: true }), 60); },
      /** Затворено без име е „После“: змеицата не чака. */
      close() { clearTimeout(busy); busy = 0; if (!done && state.me?.zmeyche && !state.me.zmeyche.name) { net.send({ t: 'zmeyche', op: 'later' }); ctx.toast(T('Добре, после. Името се дава от прозореца на героя.')); } }, refresh,
    };
  },
};
