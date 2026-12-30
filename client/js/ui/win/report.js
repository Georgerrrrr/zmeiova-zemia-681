// „Докладвай проблем“ (F2): вид, текст и снимка → POST /report при домакина (docs/CONTRACT.md §14); в соло отива направо при приемника (REPORT_URL), а без него се сваля като файл.
import { h, fill, btn } from '../dom.js';
import { T } from '../../i18n/index.js';
import { REPORT_URL } from '../../../shared/constants.js';

const MAX_TEXT = 2000, MAX_SIDE = 1600, MAX_JPG = REPORT_URL ? 1e6 : 2e6; // с base64 остава под 3 MB на сървъра; безплатният приемник има малко процесорно време
const WHY = {
  auth: T('Сървърът вече не те познава. Излез, влез пак и опитай отново.'), rate: T('Прати вече няколко доклада. Опитай пак след десетина минути.'), busy: T('Предишният доклад още се праща. Изчакай малко.'), full: T('При домакина има твърде много доклади. Кажи му да изчисти папката с тях.'),
  big: T('Докладът е твърде голям. Махни снимката и опитай пак.'), bad: T('Докладът не е попълнен правилно.'), shot: T('Снимката не може да се прочете. Избери друга или я махни.'), fail: T('Домакинът не можа да запише доклада. Опитай пак.'),
};
const LOST = T('Няма връзка със сървъра. Текстът ти е тук, опитай пак след малко.');

const FAR = T('Докладът не стигна до създателя. Опитай пак след малко или го свали като файл.');
const newId = () => `${new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}-${[...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
/** Соло → приемника: {id} при успех, {bad} с причина, {blocked} ако страницата не пуска външни заявки (CSP). */
async function toReceiver(id, body) {
  let blocked = false; const seen = (e) => { if (/^connect-src|^default-src/.test(e.effectiveDirective || e.violatedDirective)) blocked = true; };
  document.addEventListener('securitypolicyviolation', seen);
  try {
    const r = await fetch(REPORT_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, credentials: 'omit', signal: AbortSignal.timeout(130000) }), m = await r.json().catch(() => null);
    return m?.ok === true && m.id === id ? { id } : { bad: ['rate', 'big', 'bad', 'shot'].includes(m?.code) ? WHY[m.code] : FAR };
  } catch { await new Promise((ok) => setTimeout(ok, 50)); return blocked ? { blocked } : { bad: FAR }; } finally { document.removeEventListener('securitypolicyviolation', seen); }
}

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
    let about = null; // докладван играч: {name, said}
    let shown = false, kind = 'bug', info = null, shot = null, url = null, own = false, busy = false, turn = 0, last = null; // last: {of, id, body}: същият текст при нов опит носи същия номер и не се записва втори път
    const left = h('small', { class: 'dim' }), said = h('p', { class: 'bad', role: 'alert', hidden: true });
    const text = h('textarea', { class: 'inp', maxLength: MAX_TEXT, rows: 6, 'aria-label': T('Описание'), oninput: count });
    const attach = h('input', { type: 'checkbox', onchange: look }), img = h('img', { alt: T('Снимката, която ще се прати') }), none = h('p', { class: 'empty' }), pic = h('div', { class: 'rshot' }, img, none);
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { const f = file.files[0]; file.value = ''; if (f) choose(f); } });
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': T('Вид') }), send = btn(T('Изпрати'), submit, 'gold big');
    function count() { left.textContent = T('{n} от {max} знака', { n: text.value.length, max: MAX_TEXT }); }
    const save = btn(T('Свали като файл'), () => { if (!last) return; toFile(last.body); text.value = ''; count(); done(T('Докладът е свален като файл.')); });
    const toFile = (body) => download(`doklad-681-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.json`, body);
    function say(t, offer = false) { said.textContent = t; said.hidden = !t; save.hidden = !offer; if (t) (offer ? save : said).scrollIntoView({ block: 'nearest' }); }
    function look() { const on = !!shot && attach.checked; attach.disabled = !shot; pic.classList.toggle('off', !!shot && !attach.checked); img.hidden = !shot; none.hidden = !!shot; none.textContent = T('Няма снимка.'); return on; }
    function setShot(b) { if (url) URL.revokeObjectURL(url); shot = b; url = b ? URL.createObjectURL(b) : null; if (url) img.src = url; else img.removeAttribute('src'); attach.checked = !!b; look(); }
    function kinds() {
      fill(seg, [['bug', T('Проблем')], ['idea', T('Идея')]].map(([k, t]) => h('button', { type: 'button', class: k === kind ? 'on' : '', 'aria-pressed': String(k === kind), onclick: () => { kind = k; kinds(); text.focus(); } }, t)));
      text.placeholder = about ? T('Какво направи или написа този играч?') : kind === 'bug' ? T('Какво се случи? Какво правеше точно преди това?') : T('Какво би направило играта по-хубава?');
    }
    async function choose(f) { const me = ++turn; say(''); try { const b = await shrink(f); if (me === turn && shown) { own = true; setShot(b); } } catch { if (me === turn && shown) { say(T('Тази картинка не може да се отвори. Избери jpg, png или webp.')); ctx.sfx('error'); } } }
    /** Ctrl+V: картинка от клипборда (Win+Shift+S, Print Screen, копирана картинка) става снимка на доклада; текстът си се поставя както винаги. */
    function paste(e) {
      if (!shown || busy || !text.isConnected || !el.offsetParent) return;
      const f = [...(e.clipboardData?.items || [])].find((i) => i.kind === 'file' && i.type.startsWith('image/'))?.getAsFile(); if (!f) return;
      e.preventDefault(); e.stopPropagation(); choose(f).then(() => { if (own && shot) ctx.toast(T('Снимката е поставена.'), 'info'); });
    }
    /** Светът се снима в същия миг, в който е натиснат F2: прозорците не са в картината. */
    async function shoot() { const me = ++turn; own = false; let p = null; try { p = actions.snapshot(); } catch { /* без снимка */ } setShot(null); try { let b = await p; if (b && b.size > MAX_JPG) b = await shrink(b); if (me === turn && shown && !own) setShot(b || null); } catch { /* без снимка */ } }
    function form() {
      fill(el, about ? h('p', { class: 'rwho' }, T('Докладваш {name}. Прилагат се последните му редове от чата.', { name: about.name })) : seg, text, left, h('div', { class: 'rrow' }, pic, h('div', { class: 'col' }, h('label', { class: 'check' }, attach, T('Прикачи снимка')), btn(T('Избери друга картинка'), () => file.click(), 'small'), h('small', { class: 'dim' }, T('или направи скрийншот и натисни Ctrl+V тук')), file)),
        h('small', { class: 'dim' }, T('С доклада се пращат още: името, нивото и мястото на героя, поръките и целта му, версията, качеството и бързината на картината, видеокартата, езикът и последните грешки. Без пароли и адреси.')), said, h('div', { class: 'acts end' }, save, send));
      kinds(); count(); look();
    }
    function done(t, id) { fill(el, h('div', { class: 'rdone', role: 'status' }, h('h3', { class: 'good' }, t), id ? h('p', { class: 'dim' }, T('Номер: {id}', { id })) : null, h('div', { class: 'acts' }, btn(T('Още един доклад'), () => { about = null; form(); shoot(); text.focus(); }), btn(T('Затвори'), () => ctx.close('report'), 'gold')))); }
    async function submit() {
      if (busy) return; const t = text.value.trim();
      if (!t) { say(T('Напиши с няколко думи какво се случи.')); text.focus(); return; }
      const full = about ? ['player: ' + about.name, t, ...about.said.map((x) => `> ${x}`)].join('\n').slice(0, MAX_TEXT) : t;
      const to = state.solo ? null : net.report; if (!state.solo && !to) { say(LOST); return; }
      busy = true; send.disabled = text.disabled = true; send.lastChild.textContent = T('Праща се…'); say(''); let bad = null, id = null, waits = false, offer = false, blocked = false;
      try {
        const body = JSON.stringify({ kind: about ? 'bug' : kind, text: full, info, shot: look() ? await base64(shot) : null });
        if (state.solo && REPORT_URL) {
          const of = kind + full; last = { of, id: last?.of === of ? last.id : newId(), body };
          const r = await toReceiver(last.id, JSON.stringify({ id: last.id, ...JSON.parse(body) }));
          if (r.blocked) { blocked = true; toFile(body); } else if (r.bad) { bad = r.bad; offer = true; } else { id = r.id; last = null; }
        } else if (state.solo) toFile(body);
        else {
          const r = await fetch(to.url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-681-token': to.token }, body, credentials: 'omit', signal: AbortSignal.timeout(130000) });
          const m = await r.json().catch(() => null);
          if (m?.ok) { id = m.id; if (state.admin && !REPORT_URL) waits = await fetch(to.url, { credentials: 'omit', signal: AbortSignal.timeout(8000) }).then((q) => q.json()).then((q) => q.collects !== true, () => false); } else bad = WHY[m?.code] || (r.status === 404 || r.status === 405 ? T('Сървърът е с по-стара версия и не приема доклади. Кажи на домакина да обнови играта.') : WHY.fail);
        }
      } catch { bad = LOST; }
      busy = false; send.disabled = text.disabled = false; send.lastChild.textContent = T('Изпрати');
      if (bad) { say(bad, offer); ctx.sfx('error'); if (!shown) ctx.toast(bad, 'error'); return; }
      const ok = blocked ? T('Тази страница не позволява пращане навън. Докладът е свален като файл: прати го на създателя на играта.') : state.solo && !id ? T('Докладът е свален като файл.') : waits ? T('Докладът е записан. Сам ще стигне до създателя, когато влезеш в неговия свят.') : T('Докладът е изпратен. Благодарим ти!'); text.value = '';
      if (shown) done(ok, id); else ctx.toast(ok, 'info');
    }
    return {
      el, refresh() {},
      open(o) { if (shown) return; shown = true; about = o?.player || null; document.addEventListener('paste', paste, true); if (busy) return; try { info = actions.reportInfo(); } catch { info = {}; } shoot(); say(''); form(); text.focus(); },
      close() { shown = false; document.removeEventListener('paste', paste, true); if (!busy) { turn++; setShot(null); } },
    };
  },
};
