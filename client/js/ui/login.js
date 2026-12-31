// Вход, избор и създаване на герой.
import { randomName } from '../../shared/names.js';
import { weakPass } from '../../../shared/parola.js';
import { CLASSES, RACES, ABILITIES } from '../../shared/data/index.js';
import { h, ico, fill, btn, langSwitch } from './dom.js';
import { preview } from './preview.js';
import { portrait } from './portrait.js';
import { MAX_CHARS } from '../../shared/constants.js';
import { lookEditor, bestLook, thumb, BARE } from './look-edit.js';
import { abilityCard } from './tips.js';
import { pick, ROLE, RES } from './names.js';
import { newsOnce } from './news.js';
import { accountForm } from './account.js';
import { T, trMsg, LANG, LANGS } from '../i18n/index.js';
import { WEB, inviter, webMe } from '../core/pokana.js';
import { canFullscreen, isFullscreen, onAppScreen, toggleFullscreen } from '../core/fullscreen.js';

/** По едно кратко изречение: с какво е добър родът и как се играе класът. */
const KIN = { bulgar: T('Конник: язди най-бързо от всички.'), slav: T('Знае билките и яде на воля.'), thracian: T('Трудно се спира и намира руда.'), romei: T('Пази парите и снаряжението си.'), zmey: T('Не се бои от огън и вода.'), samodiva: T('Лека в нощта и при падане.') };
const CALL = { warrior: T('Бие се отблизо и пази другите със здрава броня.'), berserker: T('Бие се отблизо с тежки удари.'), mage: T('Прави магии отдалеч, но е крехък отблизо.'), ranger: T('Стреля отдалеч и залага капани.'), priest: T('Лекува себе си и другарите си.'), rogue: T('Промъква се невидим и удря бързо с отрова.') };
let story = false, onCall = false, met = false; // met: посрещането се вижда веднъж
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) || ''; localStorage.setItem(k, v); } catch { /* */ } return ''; };

export function createLogin(ctx) {
  const { state, bus, actions, tips } = ctx, el = h('div', { class: 'front' }); let pv = null, busy = false, view = '', sel = null, step = 0, C = null, made = false;
  const msg = h('p', { class: 'fmsg', role: 'alert' }), logo = () => h('div', { class: 'logo' }, h('span', { class: 'deco' }), h('h1', null, '681'), h('h2', null, T('Земя на змейове')), h('span', { class: 'shv' }));
  // ---------- горе вдясно: графика, език, цял екран, изход; важи и преди входа ----------
  const inApp = navigator.userAgent.includes('Electron'), pickBox = (label, list, cur, fn) => { const s = h('select', { class: 'inp', 'aria-label': label, onchange: () => fn(s.value) }, list.map(([k, t]) => h('option', { value: k }, t))); s.value = cur; return s; };
  const gfx = pickBox(T('Графика'), [['low', T('Бърза')], ['medium', T('Средна')], ['high', T('Красива')], ['ultra', T('Ултра')]].map(([k, t]) => [k, T('Графика: {name}', { name: t })]), state.settings.quality, (k) => actions.setSetting('quality', k));
  const full = btn('', () => toggleFullscreen(), 'small'), quit = btn(inApp ? T('Към началния екран') : T('Изход'), () => (inApp ? actions.exit() : back()), 'small'), shut = inApp ? btn(T('Затвори играта'), () => actions.quit(), 'small') : null;
  const acct = btn(T('Акаунт'), () => { msg.textContent = ''; ctx.sheet(T('Акаунт'), accountForm(ctx, (t) => { msg.textContent = t; })); }, 'small', 'person'); // само в официалния свят, след входа
  // При героите горе вдясно има само едно копче; останалото е в менюто под него. На екрана за вход менюто стои разгънато.
  const opened = (v) => { langs.classList.toggle('open', v); gear.setAttribute('aria-expanded', String(v)); };
  const gear = h('button', { type: 'button', class: 'ib gear', 'aria-label': T('Настройки'), title: T('Настройки'), 'aria-expanded': 'false', onclick: () => opened(!langs.classList.contains('open')) }, ico('gear'));
  const langs = state.isTouch ? h('div', { class: 'langs2' }, acct, langSwitch((l) => actions.setLang(l))) : h('div', { class: 'topbar' }, gear, h('div', { class: 'tbm' }, acct, state.launcher ? null : gfx, state.launcher ? null : pickBox(T('Език'), LANGS, LANG, (l) => actions.setLang(l)), canFullscreen() ? full : null, quit, shut));
  const paintBar = () => { gfx.value = state.settings.quality; fill(full, h('span', null, isFullscreen() ? T('Излез от цял екран') : T('Цял екран'))); quit.hidden = !inApp && view === 'login'; acct.hidden = state.launcher || !state.official || view === 'login'; }; // в браузър от входа няма накъде да се излезе
  bus.on('settings', paintBar); onAppScreen(paintBar); document.addEventListener('fullscreenchange', paintBar);
  document.addEventListener('pointerdown', (e) => { if (!langs.contains(e.target)) opened(false); }); langs.addEventListener('keydown', (e) => { if (e.key === 'Escape' && langs.classList.contains('open')) { e.stopPropagation(); opened(false); gear.focus(); } }); langs.addEventListener('click', (e) => { if (e.target.closest('.btn')) opened(false); });
  let watch = null; const stopPv = () => { watch?.disconnect(); watch = null; pv?.dispose(); pv = null; actions.menuShot?.(false); };
  /** Сцената е зад целия екран; тук казваме колко от нея закриват панелите, за да стои героят в свободното място. */
  function frame(wrap, side, foot, top = () => 56) {
    const fit = () => { if (!pv) return; const W = wrap.getBoundingClientRect(), a = side()?.getBoundingClientRect(), b = foot()?.getBoundingClientRect(); if (!W.width) return; const wide = a && a.width < W.width * 0.6; pv.pad({ l: wide ? a.right - W.left : 0, r: 0, t: top(), b: Math.max(0, W.bottom - Math.min(b ? b.top : W.bottom, a && !wide ? a.top : W.bottom)) + 8 }); };
    watch?.disconnect(); watch = new ResizeObserver(fit); watch.observe(wrap); return fit;
  }
  function setBusy(v) { busy = v; el.classList.toggle('busy', v); for (const b of el.querySelectorAll('button.gold')) b.disabled = v; }
  // ---------- вход ----------
  let auto = true, ask = ''; // auto: приложението ни вкарва само веднъж, после по бутон; ask: в този свят трябва парола
  function appLogin(name) {
    view = 'login'; stopPv(); const go = btn(T('Влез в света'), () => start(), 'gold big'), start = () => { msg.textContent = ''; setBusy(true); actions.login('app'); };
    paintBar(); fill(el, langs, h('div', { class: 'loginw' }, logo(), h('div', { class: 'panel login' }, h('p', null, T('Влизаш като {name}', { name })), msg, go))); newsOnce(el);
    if (auto) { auto = false; start(); }
  }
  addEventListener('appaccount', () => { if (view === 'login' && auto && !busy) login(); });
  /** Отворен линк от приятел в браузър: с едно натискане същият свят в приложението (desktop/net-util.js inviteFrom). */
  let door = true;
  function appDoor() {
    if (!door || ask || state.isTouch || window.__heroes || !/Windows/.test(navigator.userAgent) || /Electron/.test(navigator.userAgent) || !/^[a-z0-9.-]+\.trycloudflare\.com$/.test(location.host)) return null;
    const more = h('button', { type: 'button', class: 'lnk', onclick: () => { door = false; login(); } }, T('Нямам играта, ще играя в браузъра'));
    return h('div', { class: 'panel login appdoor' }, h('p', null, T('Приятел те кани в своя свят')), h('a', { class: 'btn gold big', href: 'zemia681://join/' + location.host }, h('span', null, T('Играй'))), more);
  }
  /** От покана в браузъра: име, парола и нищо друго. Нов акаунт по подразбиране; „Вече имам акаунт“ е едно натискане. */
  let web = null; // {have, old: паролата, с която стар акаунт от браузър се свързва веднъж}
  function webLogin() {
    view = 'login'; stopPv(); web ||= { have: !!ls('z681.user') }; const hello = h('p', { class: 'fromwho' }, T('Приятел те кани да играете заедно')), hint = h('p', { class: 'foot-note' });
    inviter().then((w) => { if (w) fill(hello, h('b', null, w.name), T(' те кани да играете заедно')); });
    const user = h('input', { class: 'inp', name: 'username', autocomplete: 'username', maxLength: 20, required: true, value: ls('z681.user'), autocapitalize: 'off', spellcheck: false, placeholder: T('Как да те наричаме?'), 'aria-label': T('Име') });
    const pass = h('input', { class: 'inp', type: 'password', name: 'password', maxLength: 100, required: true, placeholder: T('Парола'), 'aria-label': T('Парола') }), go = btn('', null, 'gold big'), other = h('button', { type: 'button', class: 'lnk', onclick: () => { web.have = !web.have; msg.textContent = ''; paint(); user.focus(); } }); go.type = 'submit';
    const eye = h('button', { type: 'button', class: 'ib', 'aria-label': T('Покажи паролата'), onclick: () => { pass.type = pass.type === 'password' ? 'text' : 'password'; eye.classList.toggle('on', pass.type === 'text'); } }, ico('eye'));
    const paint = () => { fill(go, h('span', null, web.have ? T('Влез в света') : T('Започни'))); fill(other, web.have ? T('Нов съм тук') : T('Вече имам акаунт')); pass.autocomplete = web.have ? 'current-password' : 'new-password'; hint.textContent = web.have ? T('Същите име и парола като в приложението.') : T('Без имейл. Паролата е поне 8 знака: запомни я, с нея се връщаш при героя си.'); }; paint();
    const form = h('form', { class: 'panel login weblogin', onsubmit: (e) => {
      e.preventDefault(); if (busy) return; const u = user.value.trim(), p = pass.value; if (!/^[\p{Script=Latin}\p{Script=Cyrillic}0-9_-]{3,20}$/u.test(u)) { msg.textContent = T('Името е от 3 до 20 букви, цифри, _ или -.'); user.focus(); return; }
      const weak = web.have ? null : weakPass(p, u); if (weak || !p) { msg.textContent = weak === 'short' || !p ? T('Паролата трябва да е поне 8 знака.') : T('Тази парола се отгатва лесно. Избери друга, например три случайни думи.'); pass.focus(); return; }
      msg.textContent = ''; setBusy(true); web.old = web.have ? { u, p } : null; clearTimeout(form._t); form._t = setTimeout(() => { if (busy && view === 'login') { setBusy(false); msg.textContent = T('Сървърът мълчи. Опитай пак.'); } }, 60000); setTimeout(() => actions.login(web.have ? 'web-have' : 'web-new', u, p), 30); // първо се вижда, че е натиснато, после се смята ключът
    } }, hello, user, h('span', { class: 'with' }, pass, eye), msg, go, other, hint);
    paintBar(); fill(el, langs, h('div', { class: 'loginw' }, logo(), form));
  }
  function login() {
    const acct = window.__account; if (acct && !ask) return appLogin(acct.user);
    if (WEB) return webLogin();
    const d = appDoor(); if (d) { view = 'login'; stopPv(); paintBar(); fill(el, langs, h('div', { class: 'loginw' }, logo(), d)); return; }
    view = 'login'; stopPv(); let mode = ask || ls('z681.user') ? 'login' : 'register'; const solo = state.solo;
    const user = h('input', { class: 'inp', name: 'username', autocomplete: 'username', maxLength: 20, required: true, value: acct?.user || ls('z681.user'), autocapitalize: 'off', spellcheck: false }), pass = h('input', { class: 'inp', type: 'password', name: 'password', maxLength: 100, required: true }), here = location.host, roam = !!window.__heroes, own = /^(localhost|127\.|\[::1\])/.test(here);
    const tabs = h('div', { class: 'seg' }), go = btn('', null, 'gold big'); go.type = 'submit';
    const eye = h('button', { type: 'button', class: 'ib', 'aria-label': T('Покажи паролата'), onclick: () => { pass.type = pass.type === 'password' ? 'text' : 'password'; eye.classList.toggle('on', pass.type === 'text'); } }, ico('eye'));
    const paint = () => { fill(tabs, [['login', T('Вход')], ['register', T('Нов акаунт')]].map(([k, t]) => h('button', { type: 'button', class: k === mode ? 'on' : '', 'aria-pressed': String(k === mode), onclick: () => { mode = k; paint(); } }, t))); fill(go, h('span', null, mode === 'login' ? T('Влез в света') : T('Създай акаунт'))); pass.autocomplete = mode === 'login' ? 'current-password' : 'new-password'; msg.textContent = ask; }; paint();
    const form = h('form', { class: 'panel login', onsubmit: (e) => { e.preventDefault(); if (busy) return; const u = user.value.trim(), p = pass.value; if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(u)) { msg.textContent = T('Името е от 3 до 20 букви, цифри, _ или -.'); user.focus(); return; } const weak = mode === 'register' ? weakPass(p, u) : p.length < 4 ? 'short' : null; if (weak) { msg.textContent = mode !== 'register' ? T('Грешно име или парола.') : weak === 'short' ? T('Паролата трябва да е поне 8 знака.') : T('Тази парола се отгатва лесно. Избери друга, например три случайни думи.'); pass.focus(); return; } msg.textContent = ''; ls('z681.user', u); setBusy(true); clearTimeout(form._t); form._t = setTimeout(() => { if (busy && view === 'login') { setBusy(false); msg.textContent = T('Сървърът мълчи. Опитай пак.'); } }, 60000); actions.login(mode, u, p); } }, tabs, h('label', null, T('Име'), user), h('label', null, T('Парола'), h('span', { class: 'with' }, pass, eye)), solo ? h('small', null, T('Сам в света: героят се пази само в този браузър.')) : h('small', null, own ? T('Това е твоят свят. Приятелите влизат с линка от приложението: „Копирай линка“.') : roam ? T('Влизаш в света на приятеля си. Името и паролата важат само за този свят, а героите ти идват с теб.') : T('Влизаш в света на приятеля си. Името и паролата важат само за този свят.')), msg, go);
    paintBar(); fill(el, langs, h('div', { class: 'loginw' }, logo(), form, h('p', { class: 'foot-note' }, T('Хан Аспарух премина Дунава. Земята помни стари имена и стари страхове.')), h('p', { class: 'credit' }, T('Музика: Kevin MacLeod (incompetech.com), CC BY 4.0 · Икони: game-icons.net, CC BY 3.0')))); newsOnce(el);
  }
  // ---------- избор ----------
  function chars() {
    if (view === 'login') sel = null; view = 'chars'; stopPv(); setBusy(false); msg.textContent = ''; if (window.__wantAccount && state.official) { window.__wantAccount = 0; setTimeout(() => acct.click(), 300); } const L = state.chars || []; if (!L.length) return create(); const last = ls('z681.last'); sel = L.find((c) => c.id === sel)?.id ?? L.find((c) => c.id === last)?.id ?? L[0].id;
    const stage = h('div', { class: 'stage' }), list = h('div', { class: 'charlist scroll' }), info = h('div', { class: 'cinfo' }); pv = preview(stage, { hd: true, stage: true }); actions.menuShot?.(true); const faces = new Map();
    const enter = () => { if (busy) return; ls('z681.last', sel); setBusy(true); setTimeout(() => setBusy(false), 8000); actions.enter(sel); };
    /** Истинското лице на героя; рисуваното стои, докато то стане готово. */
    function medal(x) { let m = faces.get(x.id); if (!m) { const t = thumb(pv), el = h('span', { class: 'medal' }, portrait(x), t.el); m = { el }; faces.set(x.id, m); t.show({ classId: x.classId, race: x.race, look: x.look, equip: { ...x.equip, weapon: null, offhand: null }, view: 'race' }); } return m.el; }
    function paint() {
      const c = L.find((x) => x.id === sel), k = pick(CLASSES, c.classId), r = pick(RACES, c.race);
      const born = L.filter((x) => x.made).length; // донесените от други светове не пречат
      fill(list, L.map((x) => h('button', { class: 'cc' + (x.id === sel ? ' on' : ''), ondblclick: enter, onclick: () => { sel = x.id; paint(); } }, medal(x), h('span', { class: 'pb' }, h('b', null, x.name), h('small', null, T('{name}, ниво {level}', { name: pick(CLASSES, x.classId)?.name || '', level: x.level }))))), born < MAX_CHARS ? h('button', { class: 'cc new', onclick: create }, h('span', { class: 'medal' }, ico('plus')), h('span', { class: 'pb' }, h('b', null, T('Нов герой')), h('small', null, T('още {n}', { n: MAX_CHARS - born })))) : null);
      fill(info, h('h2', { style: { color: k?.color } }, c.name), h('p', null, T('{name} · {name2} · ниво {level}', { name: r?.name || '', name2: k?.name || '', level: c.level })), msg, h('div', { class: 'acts end' }, btn(T('Влез в света'), enter, 'gold big', 'sun')), h('div', { class: 'acts end' }, btn(T('Изтрий'), () => ctx.confirm(T('Да изтриеш {name} завинаги?', { name: c.name }), () => actions.deleteChar(c.id), T('Изтрий')), 'small red', 'trash'), btn(T('Назад'), back, 'small', 'exit')));
      const eq = c.equip || {}; pv.set({ classId: c.classId, race: c.race, look: c.look, equip: eq });
    }
    paintBar(); const side = h('div', { class: 'panel cpanel plist' }, h('h3', null, T('Твоите герои')), list), wrap = h('div', { class: 'select' }, stage, side, info); fill(el, langs, wrap); paint(); frame(wrap, () => side, () => info)(); newsOnce(el);
  }
  const back = () => { stopPv(); if (window.__account) return actions.exit(); if (actions.logout) actions.logout(); if (view !== 'login') login(); };
  // ---------- създаване: род, призвание, облик ----------
  function create() {
    view = 'create'; stopPv(); setBusy(false); msg.textContent = ''; step = 0; const rk = Object.keys(RACES), ck = Object.keys(CLASSES);
    const mem = {}, lookFor = (race, sex) => (mem[race + sex] ||= bestLook(race, sex)); // избраното за всеки род и пол се помни, докато играчът обикаля
    if (!C) C = { race: rk[0], picked: false, classId: null, look: bestLook(rk[0], 'm'), name: '', own: false }; // picked: родът е избран от играча, не от нас
    const stage = h('div', { class: 'stage' }), wrap = h('div', { class: 'create' }); pv = preview(stage, { hd: true, stage: true }); actions.menuShot?.(true);
    const steps = h('div', { class: 'seg steps' }), first = !state.chars?.length, head = h('div', { class: 'chead' }), sexes = h('div', { class: 'seg sexes', role: 'group', 'aria-label': T('Пол') }), races = h('div', { class: 'pickers' }), classes = h('div', { class: 'pickers' }), cd = h('div', { class: 'desc' });
    const more = () => cd.classList.toggle('more', cd.scrollHeight - cd.scrollTop - cd.clientHeight > 6); cd.tabIndex = -1; cd.addEventListener('scroll', more, { passive: true });
    const name = h('input', { class: 'inp', maxLength: 16, value: C.name, placeholder: T('Име на героя'), 'aria-label': T('Име на героя'), autocomplete: 'off', spellcheck: false, oninput: () => { C.name = name.value; C.own = !!name.value; msg.textContent = ''; }, onkeydown: (e) => { if (e.key === 'Enter') done(); } });
    const nameIt = () => { let n; do n = randomName(C.race, C.look.sex, LANG); while (n === name.value); C.name = name.value = n; C.own = false; msg.textContent = ''; };
    function done() {
      const n = name.value.trim(), go = (k, t) => { if (step !== k) { step = k; paint(); } msg.textContent = t; };
      if (!C.classId) return go(1, T('Избери призвание.'));
      if (!/^([\p{Script=Cyrillic}]{2,16}|[A-Za-z]{2,16})$/u.test(n)) { go(2, T('Името е от 2 до 16 букви, само кирилица или само латиница.')); name.focus(); return; }
      if (busy) return; setBusy(true); setTimeout(() => setBusy(false), 8000); made = true; actions.createChar({ name: n, race: C.race, classId: C.classId, look: { ...C.look, tr: [...C.look.tr] } });
    }
    /** Героят по сегашния избор. В „Облик“ шапката е свалена, за да се вижда косата. */
    let seen = -1;
    function show() { const eq = { ...(CLASSES[C.classId]?.startEquip || BARE) }; if (step === 2) { delete eq.head; delete eq.weapon; delete eq.offhand; } pv?.set({ classId: C.classId || 'none', race: C.race, look: C.look, equip: eq, empty: !C.picked }); if (seen !== step) { seen = step; pv?.focus('body'); } /* цял герой при всяка нова стъпка; после приближава и върти само играчът */ }
    const ed = lookEditor({ C, pv, apply: () => { mem[C.race + C.look.sex] = C.look; show(); } });
    const turnTo = (race, sex) => { if (race === C.race && sex === C.look.sex) return; mem[C.race + C.look.sex] = C.look; C.race = race; C.look = lookFor(race, sex); ed.forget(); if (!C.own && name.value) nameIt(); };
    const tileR = rk.map((k) => { const t = thumb(pv), face = h('i', { class: 'face' }), b = h('button', { type: 'button', class: 'pk', 'data-race': k, onclick: () => { onCall = false; C.picked = true; msg.textContent = ''; turnTo(k, C.look.sex); paint(); } }, h('span', { class: 'medal' }, face, t.el), h('span', null, RACES[k].name)); return { k, t, b, face }; });
    const tileC = ck.map((k) => h('button', { type: 'button', class: 'pk', 'data-class': k, style: { '--cc': CLASSES[k].color }, onclick: () => { C.classId = k; onCall = true; msg.textContent = ''; paint(); } }, h('span', { class: 'medal cl' }, ico(CLASSES[k].icon)), h('span', { class: 'pb' }, h('b', null, CLASSES[k].name), h('small', null, ROLE[CLASSES[k].role]))));
    const tileS = [['m', T('Мъж')], ['f', T('Жена')]].map(([k, t]) => h('button', { type: 'button', 'data-sex': k, onclick: () => { turnTo(C.race, k); paint(); } }, t));
    fill(races, tileR.map((x) => x.b)); fill(classes, tileC); fill(sexes, tileS); const on = (b, v) => { b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v)); };
    const prace = h('div', { class: 'panel cpanel prace' }, h('h3', null, T('Избери род')), sexes, races), pclass = h('div', { class: 'panel cpanel pclass' }, h('h3', null, T('Избери призвание')), classes), side = h('div', { class: 'cside' }), info = h('div', { class: 'panel cpanel pinfo' }, cd);
    const next = btn(T('Напред'), () => go(step + 1), 'gold big next'), prev = btn(T('Назад'), () => (step ? go(step - 1) : state.chars?.length ? chars() : back()), 'backb'), born = btn(first ? T('Влез в света') : T('Роди се'), done, 'gold big', 'sun');
    const nameBox = h('div', { class: 'with cname' }, name, h('button', { type: 'button', class: 'ib', 'aria-label': T('Случайно име'), title: T('Случайно име'), onclick: nameIt }, ico('rotate'))), foot = h('div', { class: 'cfoot' }, msg, h('div', { class: 'acts' }, prev, nameBox, next, born));
    function go(k) { if (k && !C.picked) { msg.textContent = T('Първо избери род.'); return; } if (k === 2 && !C.classId) { step = 1; paint(); msg.textContent = T('Избери призвание.'); return; } msg.textContent = ''; step = k; if (k === 1 && C.classId) onCall = true; if (k === 0) onCall = false; paint(); }
    /** Кратко за рода или призванието вдясно: с какво е добър, уменията и (затворена) историята. */
    function about() {
      const r = RACES[C.race], c = CLASSES[C.classId], ra = pick(ABILITIES, r.abilityId), slot = (d) => tips.attach(h('span', { class: 'slot full' }, ico(d.icon, d.color)), () => abilityCard(d.id)), part = (t, ...x) => h('section', { class: 'part' }, h('h4', null, t), ...x), bon = (r.trait?.desc || '').split(/\.\s*/).filter(Boolean);
      const its = onCall && c ? [part(h('span', { style: { color: c.color } }, c.name), h('p', null, CALL[C.classId]), h('p', { class: 'rolel' }, h('span', { class: 'role r-' + c.role }, ROLE[c.role]), RES[c.resource].name), h('div', { class: 'abl' }, c.abilities.map((a) => { const d = pick(ABILITIES, a); return d ? slot(d) : null; }))), c.desc]
        : [part(r.name, h('p', null, KIN[C.race]), h('ul', { class: 'bons' }, bon.map((b) => h('li', null, b))), ra ? h('div', { class: 'abl' }, slot(ra), h('span', null, ra.name)) : null), r.desc];
      fill(cd, its[0], !(onCall && c) ? h('p', { class: 'lore' }, r.desc) : h('details', { class: 'story', open: story, ontoggle: (e) => { story = e.target.open; more(); } }, h('summary', null, T('История')), h('p', { class: 'lore' }, its[1]))); requestAnimationFrame(more);
    }
    const HEAD = [[T('Кой си ти?'), T('Избери рода си: от него идват външността и дарбите ти')], [T('Избери призвание'), T('Така ще се биеш и ще помагаш на другите')], [T('Направи го свой'), T('Нагласи лицето и косата, после му дай име')]];
    /** Първият герой: кратко посрещане, преди да се появят панелите. */
    function welcome() {
      const start = btn(T('Създай своя герой'), () => { met = true; wrap.classList.remove('hello'); intro.remove(); paint(); prace.tabIndex = -1; prace.focus({ preventScroll: true }); }, 'gold big', 'sun');
      const intro = h('section', { class: 'greet' }, h('small', null, T('Лето 680')), h('h2', null, T('Твоята история започва тук')), h('p', null, T('Между Дунава и Хемус се срещат шест рода и всеки помни своя история. Избери своя и създай героя, с когото ще играеш.')), start);
      wrap.classList.add('hello'); wrap.append(intro); start.focus({ preventScroll: true });
    }
    const names = [T('Род'), T('Призвание'), T('Облик')], ring = matchMedia('(min-width:1100px) and (min-height:640px)'), dock = matchMedia('(min-width:900px) and (min-height:560px)'), row = () => step === 1 && dock.matches, fit = frame(wrap, () => (step === 0 && ring.matches || row() ? null : side), // родовете са в кръг около героя, призванията са в редица под него и той стои в средата
       () => (step === 0 && ring.matches ? sexes : row() ? pclass : foot), () => (wrap.clientWidth < 760 ? 52 : step === 2 ? 116 : 132));
    function paint() {
      wrap.dataset.step = step; fill(head, h('h2', null, HEAD[step][0]), h('p', null, HEAD[step][1])); fill(steps, names.map((t, i) => h('button', { type: 'button', class: i === step ? 'on' : '', 'aria-current': i === step ? 'step' : null, onclick: () => go(i) }, h('i', null, i + 1), t)));
      const now = [prace, pclass, ed.el][step]; if (side.firstChild !== now) fill(side, now); info.hidden = step === 2 || !C.picked || step === 1 && !C.classId; next.hidden = info.hidden; born.hidden = nameBox.hidden = step !== 2; pv.drop();
      if (step === 0) { tileS.forEach((b, i) => on(b, 'mf'[i] === C.look.sex)); tileR.forEach(({ k, t, b, face }, i) => { on(b, C.picked && k === C.race); face.style.backgroundPosition = `${i * 20}% ${C.look.sex === 'f' ? 100 : 0}%`; t.show({ classId: 'none', race: k, look: k === C.race ? C.look : lookFor(k, C.look.sex), equip: BARE, view: 'race' }); }); }
      if (step === 1) { tileC.forEach((b, i) => on(b, ck[i] === C.classId)); ed.warm(); }
      if (step < 2) { if (C.picked) about(); show(); } else { if (!name.value) nameIt(); ed.build(); show(); }
      fit();
    }
    paintBar(); fill(el, langs, wrap); fill(wrap, stage, steps, head, side, info, foot); paint(); if (first && !met) welcome();
  }
  bus.on('phase', (p) => { el.hidden = p === 'game'; if (p === 'login') { setBusy(false); login(); } else if (p === 'chars') { if (WEB && webMe()) { ls('z681.user', webMe().user); web = null; } ask = ''; C = null; chars(); } else { stopPv(); view = ''; el.textContent = ''; } });
  // първият герой влиза направо в света, без екрана за избор
  bus.on('msg:chars', () => { if (state.phase === 'chars') { if (view === 'create' && !made && state.chars?.length) return; /* донесен герой се е появил, докато играчът още създава своя */ const n = view === 'create' && state.chars?.at(-1), one = n && state.chars.length === 1; made = false; if (n) sel = n.id; C = null; chars(); if (one) { setBusy(true); setTimeout(() => setBusy(false), 8000); ls('z681.last', n.id); actions.enter(n.id); } } });
  bus.on('msg:error', (m) => { if (state.phase === 'game') return; if (WEB && m.code === 'link' && web?.old && webMe()) { const o = web.old; web.old = null; net.send({ t: 'auth', mode: 'login', user: o.u, pass: o.p, app: webMe().key, appUser: o.u }); return; /* акаунт с парола отпреди: свързва се веднъж */ } setBusy(false); made = false; const t = trMsg(m) || T('Нещо се обърка.'); if (m.code === 'link' && window.__account) { ask = t; login(); return; } msg.textContent = t; });
  if (state.phase === 'chars') chars(); else if (state.phase === 'login') login(); else el.hidden = true;
  return { el };
}
