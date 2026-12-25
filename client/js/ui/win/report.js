// „Докладвай проблем“ (F2): вид, текст и снимка → POST /report при домакина (docs/CONTRACT.md §14); в соло докладът се сваля като файл.
import { h, fill, btn } from '../dom.js';
import { T } from '../../i18n/index.js';

const MAX_TEXT = 2000, MAX_SIDE = 1600, MAX_JPG = 2e6; // с base64 остава под 3 MB на сървъра
const WHY = {
  auth: T('Сървърът вече не те познава. Излез, влез пак и опитай отново.'), rate: T('Прати вече няколко доклада. Опитай пак след десетина минути.'), busy: T('Предишният доклад още се праща. Изчакай малко.'), full: T('При домакина има твърде много доклади. Кажи му да изчисти папката с тях.'),
  big: T('Докладът е твърде голям. Махни снимката и опитай пак.'), bad: T('Докладът не е попълнен правилно.'), shot: T('Снимката не може да се прочете. Избери друга или я махни.'), fail: T('Домакинът не можа да запише доклада. Опитай пак.'),
};
const LOST = T('Няма връзка със сървъра. Текстът ти е тук, опитай пак след малко.');

const toJpg = (c, q) => new Promise((ok) => c.toBlob(ok, 'image/jpeg', q));
/** Всяка картинка → jpg до MAX_SIDE и MAX_JPG. */
async function shrink(file) {
  const img = await createImageBitmap(file);
  try {
    for (let side = MAX_SIDE, q = 0.82; side > 300; side *= 0.75, q = 0.7) {
      const k = Math.min(1, side / Math.max(img.width, img.height)), c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const b = await toJpg(c, q); if (b && b.size <= MAX_JPG) return b;
    }
  } finally { img.close(); }
  throw new Error('big');
}
const base64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
function download(name, text) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

export const report = {
  id: 'report', title: T('Докладвай проблем'), icon: 'scroll', cls: 'w-report',
  build(ctx) {
    const { state, net, actions } = ctx, el = h('div', { class: 'col scroll' });
    let shown = false, kind = 'bug', info = null, shot = null, url = null, own = false, busy = false, turn = 0;
    const left = h('small', { class: 'dim' }), said = h('p', { class: 'bad', role: 'alert', hidden: true });
    const text = h('textarea', { class: 'inp', maxLength: MAX_TEXT, rows: 6, 'aria-label': T('Описание'), oninput: count });
    const attach = h('input', { type: 'checkbox', onchange: look }), img = h('img', { alt: T('Снимката, която ще се прати') }), none = h('p', { class: 'empty' }), pic = h('div', { class: 'rshot' }, img, none);
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { const f = file.files[0]; file.value = ''; if (f) choose(f); } });
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': T('Вид') }), send = btn(T('Изпрати'), submit, 'gold big');
    function count() { left.textContent = T('{n} от {max} знака', { n: text.value.length, max: MAX_TEXT }); }
    function say(t) { said.textContent = t; said.hidden = !t; if (t) said.scrollIntoView({ block: 'nearest' }); }
    function look() { const on = !!shot && attach.checked; attach.disabled = !shot; pic.classList.toggle('off', !!shot && !attach.checked); img.hidden = !shot; none.hidden = !!shot; none.textContent = T('Няма снимка.'); return on; }
    function setShot(b) { if (url) URL.revokeObjectURL(url); shot = b; url = b ? URL.createObjectURL(b) : null; if (url) img.src = url; else img.removeAttribute('src'); attach.checked = !!b; look(); }
    function kinds() {
      fill(seg, [['bug', T('Проблем')], ['idea', T('Идея')]].map(([k, t]) => h('button', { type: 'button', class: k === kind ? 'on' : '', 'aria-pressed': String(k === kind), onclick: () => { kind = k; kinds(); text.focus(); } }, t)));
      text.placeholder = kind === 'bug' ? T('Какво се случи? Какво правеше точно преди това?') : T('Какво би направило играта по-хубава?');
    }
    async function choose(f) { const me = ++turn; say(''); try { const b = await shrink(f); if (me === turn && shown) { own = true; setShot(b); } } catch { if (me === turn && shown) { say(T('Тази картинка не може да се отвори. Избери jpg, png или webp.')); ctx.sfx('error'); } } }
    /** Светът се снима в същия миг, в който е натиснат F2: прозорците не са в картината. */
    async function shoot() { const me = ++turn; own = false; let p = null; try { p = actions.snapshot(); } catch { /* без снимка */ } setShot(null); try { let b = await p; if (b && b.size > MAX_JPG) b = await shrink(b); if (me === turn && shown && !own) setShot(b || null); } catch { /* без снимка */ } }
    function form() {
      fill(el, seg, text, left, h('div', { class: 'rrow' }, pic, h('div', { class: 'col' }, h('label', { class: 'check' }, attach, T('Прикачи снимка')), btn(T('Избери друга картинка'), () => file.click(), 'small'), file)),
        h('small', { class: 'dim' }, T('С доклада се пращат още: името, нивото и мястото на героя, поръките и целта му, версията, качеството и бързината на картината, видеокартата, езикът и последните грешки. Без пароли и адреси.')), said, h('div', { class: 'acts end' }, send));
      kinds(); count(); look();
    }
    function done(t, id) { fill(el, h('div', { class: 'rdone', role: 'status' }, h('h3', { class: 'good' }, t), id ? h('p', { class: 'dim' }, T('Номер: {id}', { id })) : null, h('div', { class: 'acts' }, btn(T('Още един доклад'), () => { form(); shoot(); text.focus(); }), btn(T('Затвори'), () => ctx.close('report'), 'gold')))); }
    async function submit() {
      if (busy) return; const t = text.value.trim();
      if (!t) { say(T('Напиши с няколко думи какво се случи.')); text.focus(); return; }
      const to = state.solo ? null : net.report; if (!state.solo && !to) { say(LOST); return; }
      busy = true; send.disabled = text.disabled = true; send.lastChild.textContent = T('Праща се…'); say(''); let bad = null, id = null, waits = false;
      try {
        const body = JSON.stringify({ kind, text: t, info, shot: look() ? await base64(shot) : null });
        if (state.solo) download(`doklad-681-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.json`, body);
        else {
          const r = await fetch(to.url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-681-token': to.token }, body, credentials: 'omit', signal: AbortSignal.timeout(130000) });
          const m = await r.json().catch(() => null);
          if (m?.ok) { id = m.id; if (state.admin) waits = await fetch(to.url, { credentials: 'omit', signal: AbortSignal.timeout(8000) }).then((q) => q.json()).then((q) => q.collects !== true, () => false); } else bad = WHY[m?.code] || (r.status === 404 || r.status === 405 ? T('Сървърът е с по-стара версия и не приема доклади. Кажи на домакина да обнови играта.') : WHY.fail);
        }
      } catch { bad = LOST; }
      busy = false; send.disabled = text.disabled = false; send.lastChild.textContent = T('Изпрати');
      if (bad) { say(bad); ctx.sfx('error'); if (!shown) ctx.toast(bad, 'error'); return; }
      const ok = state.solo ? T('Докладът е свален като файл.') : waits ? T('Докладът е записан. Сам ще стигне до създателя, когато влезеш в неговия свят.') : T('Докладът е изпратен. Благодарим ти!'); text.value = '';
      if (shown) done(ok, id); else ctx.toast(ok, 'info');
    }
    return {
      el, refresh() {},
      open() { if (shown) return; shown = true; if (busy) return; try { info = actions.reportInfo(); } catch { info = {}; } shoot(); say(''); form(); text.focus(); },
      close() { shown = false; if (!busy) { turn++; setShot(null); } },
    };
  },
};
