// Вход, избор и създаване на герой.
import { CLASSES, RACES, ABILITIES } from '../../shared/data/index.js';
import { h, ico, fill, btn, langSwitch } from './dom.js';
import { preview } from './preview.js';
import { portrait } from './portrait.js';
import { abilityCard } from './tips.js';
import { pick, ROLE, RES } from './names.js';
import { newsOnce } from './news.js';
import { T, trMsg, LANG, LANGS } from '../i18n/index.js';
import { canFullscreen, isFullscreen, onAppScreen, toggleFullscreen } from '../core/fullscreen.js';

const HAIR = [T('Къса'), T('Дълга'), T('Чумбас'), T('На кон'), T('Разрошена'), T('С плитки')], BEARD = [T('Гладко лице'), T('Мустак'), T('Къса брада'), T('Дълга брада')];
const NAMES = { m: ['Крум', 'Тервел', 'Омуртаг', 'Кардам', 'Маламир', 'Звиница', 'Боян', 'Исбул', 'Кубер', 'Алцек', 'Драгомир', 'Радомир', 'Котраг', 'Персиян', 'Владимер', 'Бузмир'], f: ['Калина', 'Яна', 'Рада', 'Ивайла', 'Милица', 'Бояна', 'Злата', 'Биляна', 'Гюрга', 'Денница', 'Росица', 'Велика', 'Стояна', 'Лада'] };
const NAMES_EN = { m: ['Krum', 'Tervel', 'Omurtag', 'Kardam', 'Malamir', 'Zvinitsa', 'Boyan', 'Isbul', 'Kuber', 'Altsek', 'Dragomir', 'Radomir', 'Kotrag', 'Persian', 'Vladimer', 'Buzmir'], f: ['Kalina', 'Yana', 'Rada', 'Ivayla', 'Militsa', 'Boyana', 'Zlata', 'Bilyana', 'Gyurga', 'Dennitsa', 'Rositsa', 'Velika', 'Stoyana', 'Lada'] };
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) || ''; localStorage.setItem(k, v); } catch { /* */ } return ''; };

export function createLogin(ctx) {
  const { state, bus, actions, tips } = ctx, el = h('div', { class: 'front' }); let pv = null, busy = false, view = '', sel = null, step = 0, C = null;
  const msg = h('p', { class: 'fmsg', role: 'alert' }), logo = () => h('div', { class: 'logo' }, h('span', { class: 'deco' }), h('h1', null, '681'), h('h2', null, T('Земя на змейове')), h('span', { class: 'shv' }));
  // ---------- горе вдясно: графика, език, цял екран, изход; важи и преди входа ----------
  const inApp = navigator.userAgent.includes('Electron'), pickBox = (label, list, cur, fn) => { const s = h('select', { class: 'inp', 'aria-label': label, onchange: () => fn(s.value) }, list.map(([k, t]) => h('option', { value: k }, t))); s.value = cur; return s; };
  const gfx = pickBox(T('Графика'), [['low', T('Бърза')], ['medium', T('Средна')], ['high', T('Красива')], ['ultra', T('Ултра')]].map(([k, t]) => [k, T('Графика: {name}', { name: t })]), state.settings.quality, (k) => actions.setSetting('quality', k));
  const full = btn('', () => toggleFullscreen(), 'small'), quit = btn(T('Изход'), () => (inApp ? actions.exit() : back()), 'small');
  const langs = state.isTouch ? langSwitch((l) => actions.setLang(l)) : h('div', { class: 'topbar' }, gfx, pickBox(T('Език'), LANGS, LANG, (l) => actions.setLang(l)), canFullscreen() ? full : null, quit);
  const paintBar = () => { gfx.value = state.settings.quality; fill(full, h('span', null, isFullscreen() ? T('Излез от цял екран') : T('Цял екран'))); quit.hidden = !inApp && view === 'login'; }; // в браузър от входа няма накъде да се излезе
  bus.on('settings', paintBar); onAppScreen(paintBar); document.addEventListener('fullscreenchange', paintBar);
  const stopPv = () => { pv?.dispose(); pv = null; actions.menuShot?.(false); };
  function setBusy(v) { busy = v; el.classList.toggle('busy', v); for (const b of el.querySelectorAll('button.gold')) b.disabled = v; }
  // ---------- вход ----------
  let auto = true, ask = ''; // auto: приложението ни вкарва само веднъж, после по бутон; ask: в този свят трябва парола
  function appLogin(name) {
    view = 'login'; stopPv(); const go = btn(T('Влез в света'), () => start(), 'gold big'), start = () => { msg.textContent = ''; setBusy(true); actions.login('app'); };
    paintBar(); fill(el, langs, h('div', { class: 'loginw' }, logo(), h('div', { class: 'panel login' }, h('p', null, T('Влизаш като {name}', { name })), msg, go))); newsOnce(el);
    if (auto) { auto = false; start(); }
  }
  addEventListener('appaccount', () => { if (view === 'login' && auto && !busy) login(); });
  function login() {
    const acct = window.__account; if (acct && !ask) return appLogin(acct.user);
    view = 'login'; stopPv(); let mode = ask || ls('z681.user') ? 'login' : 'register'; const solo = state.solo;
    const user = h('input', { class: 'inp', name: 'username', autocomplete: 'username', maxLength: 20, required: true, value: acct?.user || ls('z681.user'), autocapitalize: 'off', spellcheck: false }), pass = h('input', { class: 'inp', type: 'password', name: 'password', maxLength: 100, required: true }), here = location.host, roam = !!window.__heroes, own = /^(localhost|127\.|\[::1\])/.test(here);
    const tabs = h('div', { class: 'seg' }), go = btn('', null, 'gold big'); go.type = 'submit';
    const eye = h('button', { type: 'button', class: 'ib', 'aria-label': T('Покажи паролата'), onclick: () => { pass.type = pass.type === 'password' ? 'text' : 'password'; eye.classList.toggle('on', pass.type === 'text'); } }, ico('eye'));
    const paint = () => { fill(tabs, [['login', T('Вход')], ['register', T('Нов акаунт')]].map(([k, t]) => h('button', { type: 'button', class: k === mode ? 'on' : '', 'aria-pressed': String(k === mode), onclick: () => { mode = k; paint(); } }, t))); fill(go, h('span', null, mode === 'login' ? T('Влез в света') : T('Създай акаунт'))); pass.autocomplete = mode === 'login' ? 'current-password' : 'new-password'; msg.textContent = ask; }; paint();
    const form = h('form', { class: 'panel login', onsubmit: (e) => { e.preventDefault(); if (busy) return; const u = user.value.trim(), p = pass.value; if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(u)) { msg.textContent = T('Името е от 3 до 20 букви, цифри, _ или -.'); user.focus(); return; } if (p.length < 4) { msg.textContent = T('Паролата трябва да е поне 4 знака.'); pass.focus(); return; } msg.textContent = ''; ls('z681.user', u); setBusy(true); clearTimeout(form._t); form._t = setTimeout(() => { if (busy && view === 'login') { setBusy(false); msg.textContent = T('Сървърът мълчи. Опитай пак.'); } }, 60000); actions.login(mode, u, p); } }, tabs, h('label', null, T('Име'), user), h('label', null, T('Парола'), h('span', { class: 'with' }, pass, eye)), solo ? h('small', null, T('Сам в света: героят се пази само в този браузър.')) : h('small', null, own ? T('Това е твоят свят. Приятелите влизат с линка от приложението: „Копирай линка“.') : roam ? T('Влизаш в света на приятеля си. Името и паролата важат само за този свят, а героите ти идват с теб.') : T('Влизаш в света на приятеля си. Името и паролата важат само за този свят.')), msg, go);
    paintBar(); fill(el, langs, h('div', { class: 'loginw' }, logo(), form, h('p', { class: 'foot-note' }, T('Хан Аспарух премина Дунава. Земята помни стари имена и стари страхове.')), h('p', { class: 'credit' }, T('Музика: Kevin MacLeod (incompetech.com), CC BY 4.0 · Икони: game-icons.net, CC BY 3.0')))); newsOnce(el);
  }
  // ---------- избор ----------
  function chars() {
    if (view === 'login') sel = null; view = 'chars'; stopPv(); setBusy(false); msg.textContent = ''; const L = state.chars || []; if (!L.length) return create(); const last = ls('z681.last'); sel = L.find((c) => c.id === sel)?.id ?? L.find((c) => c.id === last)?.id ?? L[0].id;
    const stage = h('div', { class: 'stage' }), list = h('div', { class: 'charlist scroll' }), info = h('div', { class: 'cinfo' }); pv = preview(stage, { hd: true });
    const enter = () => { if (busy) return; ls('z681.last', sel); setBusy(true); setTimeout(() => setBusy(false), 8000); actions.enter(sel); };
    function paint() {
      const c = L.find((x) => x.id === sel), k = pick(CLASSES, c.classId), r = pick(RACES, c.race);
      const born = L.filter((x) => x.made).length; // донесените от други светове не пречат
      fill(list, L.map((x) => h('button', { class: 'cc' + (x.id === sel ? ' on' : ''), ondblclick: enter, onclick: () => { sel = x.id; paint(); } }, h('span', { class: 'medal' }, portrait(x)), h('span', { class: 'pb' }, h('b', null, x.name), h('small', null, T('{name}, ниво {level}', { name: pick(CLASSES, x.classId)?.name || '', level: x.level }))))), born < 5 ? h('button', { class: 'cc new', onclick: create }, h('span', { class: 'medal' }, ico('plus')), h('span', { class: 'pb' }, h('b', null, T('Нов герой')), h('small', null, T('още {n}', { n: 5 - born })))) : null);
      fill(info, h('h2', { style: { color: k?.color } }, c.name), h('p', null, T('{name} · {name2} · ниво {level}', { name: r?.name || '', name2: k?.name || '', level: c.level })), msg, h('div', { class: 'acts end' }, btn(T('Влез в света'), enter, 'gold big', 'sun')), h('div', { class: 'acts end' }, btn(T('Изтрий'), () => ctx.confirm(T('Да изтриеш {name} завинаги?', { name: c.name }), () => actions.deleteChar(c.id), T('Изтрий')), 'small red', 'trash'), btn(T('Назад'), back, 'small', 'exit')));
      const eq = {}; for (const s in k?.startEquip || {}) eq[s] = k.startEquip[s]; pv.set({ classId: c.classId, race: c.race, look: c.look, equip: eq });
    }
    paintBar(); fill(el, langs, h('div', { class: 'select' }, h('div', { class: 'panel plist' }, h('h3', null, T('Твоите герои')), list), stage, info)); paint(); newsOnce(el);
  }
  const back = () => { stopPv(); if (window.__account) return actions.exit(); if (actions.logout) actions.logout(); if (view !== 'login') login(); };
  // ---------- създаване ----------
  function create() {
    view = 'create'; stopPv(); setBusy(false); msg.textContent = ''; step = 0; const rk = Object.keys(RACES), ck = Object.keys(CLASSES);
    if (!C) { const r = rk[0]; C = { race: r, classId: ck[0], look: { ...RACES[r].look.def, hairColor: RACES[r].look.hairColors[0], skin: RACES[r].look.skins[0], sex: 'm' }, name: '' }; }
    const stage = h('div', { class: 'stage' }), races = h('div', { class: 'pickers' }), classes = h('div', { class: 'pickers' }), cd = h('div', { class: 'desc' }), more = () => cd.classList.toggle('more', cd.scrollHeight - cd.scrollTop - cd.clientHeight > 6), title = h('h3', { class: 'who' }), lk = h('div', { class: 'lookp' }), steps = h('div', { class: 'seg steps' }), wrap = h('div', { class: 'create' }); const faces = {}; pv = preview(stage, { hd: true, onLive: () => paint() }); actions.menuShot?.(true);
    const name = h('input', { class: 'inp', maxLength: 16, value: C.name, placeholder: T('Име на героя'), 'aria-label': T('Име на героя'), autocomplete: 'off', spellcheck: false, oninput: () => { C.name = name.value; msg.textContent = ''; }, onkeydown: (e) => { if (e.key === 'Enter') done(); } });
    function done() { const n = name.value.trim(); if (!/^([\p{Script=Cyrillic}]{2,16}|[A-Za-z]{2,16})$/u.test(n)) { msg.textContent = T('Името е от 2 до 16 букви, само кирилица или само латиница.'); if (step !== 2) { step = 2; paint(); } name.focus(); return; } if (busy) return; setBusy(true); setTimeout(() => setBusy(false), 8000); actions.createChar({ name: n, race: C.race, classId: C.classId, look: { ...C.look } }); }
    cd.tabIndex = -1; cd.addEventListener('scroll', more, { passive: true });
    /** Истинското лице на рода в медальона; докато дойде, стои рисуваното. Сменя се с пола. */
    function face(k) { const sex = C.look.sex, f = faces[k] ||= { cv: h('canvas', { width: 160, height: 160, class: 'face' }) }; if (f.sex === sex || !pv?.live) return; f.sex = sex; const l = RACES[k].look; pv?.bust({ classId: C.classId, race: k, look: { sex, ...l.def, ...(sex === 'f' ? { hair: l.fem, beard: 0 } : null), skin: l.skins[0], hairColor: l.hairColors[0] }, equip: { chest: CLASSES[C.classId].startEquip.chest }, bareHead: true }, f.cv, () => f.cv.classList.add('ok')); }
    const set = (o) => { Object.assign(C.look, o); paint(); };
    function random() { const r = RACES[C.race].look, sex = rnd(['m', 'f']); C.look = { sex, hair: Math.floor(Math.random() * 6), beard: sex === 'f' ? 0 : Math.floor(Math.random() * 4), skin: rnd(r.skins), hairColor: rnd(r.hairColors) }; C.name = name.value = rnd((LANG === 'bg' ? NAMES : NAMES_EN)[sex]); paint(); }
    const sw = (list, cur, key, t) => h('div', { class: 'lr' }, h('span', null, t), h('div', { class: 'sws' }, list.map((c, i) => { const n = h('button', { class: 'sw' + (c === cur ? ' on' : ''), 'aria-label': `${t} ${i + 1}`, 'aria-pressed': String(c === cur), onclick: () => set({ [key]: c }) }); n.style.background = c; return n; })));
    const spin = (names, cur, key, t) => h('div', { class: 'lr' }, h('span', null, t), h('div', { class: 'spin' }, h('button', { class: 'ib', 'aria-label': T('{n}: назад', { n: t }), onclick: () => set({ [key]: (cur + names.length - 1) % names.length }) }, h('b', null, '‹')), h('em', null, names[cur]), h('button', { class: 'ib', 'aria-label': T('{n}: напред', { n: t }), onclick: () => set({ [key]: (cur + 1) % names.length }) }, h('b', null, '›'))));
    function paint() {
      const r = RACES[C.race], c = CLASSES[C.classId], L = C.look; wrap.dataset.step = step;
      fill(steps, [T('Род'), T('Призвание'), T('Облик')].map((t, i) => h('button', { class: i === step ? 'on' : '', onclick: () => { step = i; paint(); } }, t)));
      fill(races, rk.map((k) => h('button', { class: 'pk' + (k === C.race ? ' on' : ''), 'aria-pressed': String(k === C.race), onclick: () => { if (k === C.race) return; C.race = k; Object.assign(L, RACES[k].look.def); if (L.sex === 'f') Object.assign(L, { hair: RACES[k].look.fem, beard: 0 }); L.skin = RACES[k].look.skins[0]; L.hairColor = RACES[k].look.hairColors[0]; paint(); } }, h('span', { class: 'medal' }, portrait({ race: k, look: { ...L, skin: RACES[k].look.skins[0], hairColor: RACES[k].look.hairColors[0] } }, { hat: false }), faces[k]?.cv), h('span', null, RACES[k].name))));
      fill(classes, ck.map((k) => h('button', { class: 'pk' + (k === C.classId ? ' on' : ''), style: { '--cc': CLASSES[k].color }, 'aria-pressed': String(k === C.classId), onclick: () => { C.classId = k; paint(); } }, h('span', { class: 'medal cl' }, ico(CLASSES[k].icon)), h('span', null, CLASSES[k].name))));
      const ra = pick(ABILITIES, r.abilityId), slot = (d) => tips.attach(h('span', { class: 'slot full' }, ico(d.icon, d.color)), () => abilityCard(d.id));
      title.style.color = c.color; fill(title, `${r.name} · ${c.name}`);
      fill(cd, r.trait ? h('p', { class: 'traitb' }, h('b', null, r.trait.name), r.trait.desc) : null, h('p', { class: 'rolel' }, h('span', { class: 'role r-' + c.role }, ROLE[c.role]), RES[c.resource].name), h('p', { class: 'lore' }, c.desc), h('div', { class: 'abl' }, ra ? slot(ra) : null, c.abilities.map((a) => { const d = pick(ABILITIES, a); return d ? slot(d) : null; })), h('p', { class: 'lore dim' }, r.desc));
      if (pv) rk.forEach(face);
      fill(lk, h('div', { class: 'lr' }, h('span', null, T('Пол')), h('div', { class: 'seg' }, [['m', T('Мъж')], ['f', T('Жена')]].map(([k, t]) => h('button', { class: L.sex === k ? 'on' : '', 'aria-pressed': String(L.sex === k), onclick: () => set({ sex: k, beard: k === 'f' ? 0 : L.beard }) }, t)))), sw(r.look.skins, L.skin, 'skin', T('Кожа')), spin(HAIR, L.hair, 'hair', T('Коса')), sw(r.look.hairColors, L.hairColor, 'hairColor', T('Цвят')), L.sex === 'm' ? spin(BEARD, L.beard, 'beard', T('Брада')) : null);
      requestAnimationFrame(more); setTimeout(() => pv?.set({ classId: C.classId, race: C.race, look: { ...L }, equip: { ...c.startEquip } }));
    }
    paintBar(); fill(el, langs, wrap); fill(wrap, steps, h('div', { class: 'cmid' }, stage, state.isTouch ? null : h('small', { class: 'zoomh' }, T('Колелцето на мишката приближава до лицето, влаченето върти героя'))), h('div', { class: 'panel prace' }, h('h3', null, T('Род')), races, btn(T('Назад'), () => { if (state.chars?.length) chars(); else back(); }, 'small backb')),
      h('div', { class: 'panel pinfo' }, title, cd, h('details', { class: 'pface', open: innerHeight > 1000 }, h('summary', null, T('Облик')), lk)), h('div', { class: 'panel pclass' }, h('h3', null, T('Призвание')), classes),
      h('div', { class: 'panel cname' }, h('div', { class: 'with' }, name, h('button', { class: 'ib', 'aria-label': T('Случаен облик и име'), title: T('Случаен облик и име'), onclick: random }, ico('rotate'))), msg, h('div', { class: 'acts end' }, btn(T('Напред'), () => { step = Math.min(2, step + 1); paint(); }, 'next'), btn(T('Роди се'), done, 'gold big', 'sun')))); paint();
  }
  bus.on('phase', (p) => { el.hidden = p === 'game'; if (p === 'login') { setBusy(false); login(); } else if (p === 'chars') { ask = ''; C = null; chars(); } else { stopPv(); view = ''; el.textContent = ''; } });
  bus.on('msg:chars', () => { if (state.phase === 'chars') { if (view === 'create') { const n = state.chars?.at(-1); if (n) sel = n.id; } C = null; chars(); } });
  bus.on('msg:error', (m) => { if (state.phase === 'game') return; setBusy(false); const t = trMsg(m) || T('Нещо се обърка.'); if (m.code === 'link' && window.__account) { ask = t; login(); return; } msg.textContent = t; });
  if (state.phase === 'chars') chars(); else if (state.phase === 'login') login(); else el.hidden = true;
  return { el };
}
