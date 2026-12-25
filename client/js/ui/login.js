// Вход, избор и създаване на герой.
import { CLASSES, RACES, ABILITIES } from '../../shared/data/index.js';
import { h, ico, fill, btn } from './dom.js';
import { preview } from './preview.js';
import { portrait } from './portrait.js';
import { abilityCard } from './tips.js';
import { pick, ROLE, RES } from './names.js';

const HAIR = ['Къса', 'Дълга', 'Чумбас', 'На кон', 'Разрошена', 'С плитки'], BEARD = ['Гладко лице', 'Мустак', 'Къса брада', 'Дълга брада'];
const NAMES = { m: ['Крум', 'Тервел', 'Омуртаг', 'Кардам', 'Маламир', 'Звиница', 'Боян', 'Исбул', 'Кубер', 'Алцек', 'Драгомир', 'Радомир', 'Котраг', 'Персиян', 'Владимер', 'Бузмир'], f: ['Калина', 'Яна', 'Рада', 'Ивайла', 'Милица', 'Бояна', 'Злата', 'Биляна', 'Гюрга', 'Денница', 'Росица', 'Велика', 'Стояна', 'Лада'] };
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) || ''; localStorage.setItem(k, v); } catch { /* */ } return ''; };

export function createLogin(ctx) {
  const { state, bus, actions, tips } = ctx, el = h('div', { class: 'front' }); let pv = null, busy = false, view = '', sel = null, step = 0, C = null;
  const msg = h('p', { class: 'fmsg', role: 'alert' }), logo = () => h('div', { class: 'logo' }, h('span', { class: 'deco' }), h('h1', null, '681'), h('h2', null, 'Земя на змейове'), h('span', { class: 'shv' }));
  const stopPv = () => { pv?.dispose(); pv = null; };
  function setBusy(v) { busy = v; el.classList.toggle('busy', v); for (const b of el.querySelectorAll('button.gold')) b.disabled = v; }
  // ---------- вход ----------
  function login() {
    view = 'login'; stopPv(); let mode = ls('z681.user') ? 'login' : 'register'; const solo = state.solo;
    const user = h('input', { class: 'inp', name: 'username', autocomplete: 'username', maxLength: 20, required: true, value: ls('z681.user'), autocapitalize: 'off', spellcheck: false }), pass = h('input', { class: 'inp', type: 'password', name: 'password', maxLength: 100, required: true }), here = location.host, server = h('input', { class: 'inp', name: 'server', value: ls('z681.server') || here, placeholder: here || '192.168.1.5:8080', autocapitalize: 'off', spellcheck: false, inputMode: 'url' });
    const tabs = h('div', { class: 'seg' }), go = btn('', null, 'gold big'); go.type = 'submit';
    const eye = h('button', { type: 'button', class: 'ib', 'aria-label': 'Покажи паролата', onclick: () => { pass.type = pass.type === 'password' ? 'text' : 'password'; eye.classList.toggle('on', pass.type === 'text'); } }, ico('eye'));
    const paint = () => { fill(tabs, [['login', 'Вход'], ['register', 'Нов акаунт']].map(([k, t]) => h('button', { type: 'button', class: k === mode ? 'on' : '', 'aria-pressed': String(k === mode), onclick: () => { mode = k; paint(); } }, t))); fill(go, h('span', null, mode === 'login' ? 'Влез в света' : 'Създай акаунт')); pass.autocomplete = mode === 'login' ? 'current-password' : 'new-password'; msg.textContent = ''; }; paint();
    const form = h('form', { class: 'panel login', onsubmit: (e) => { e.preventDefault(); if (busy) return; const u = user.value.trim(), p = pass.value; if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(u)) { msg.textContent = 'Името е от 3 до 20 букви, цифри, _ или -.'; user.focus(); return; } if (p.length < 4) { msg.textContent = 'Паролата трябва да е поне 4 знака.'; pass.focus(); return; } msg.textContent = ''; ls('z681.user', u); setBusy(true); clearTimeout(form._t); form._t = setTimeout(() => { if (busy && view === 'login') { setBusy(false); msg.textContent = 'Сървърът мълчи. Провери адреса и опитай пак.'; } }, 12000); actions.login(mode, u, p, solo ? undefined : server.value.trim()); } }, tabs, h('label', null, 'Име', user), h('label', null, 'Парола', h('span', { class: 'with' }, pass, eye)), solo ? null : h('label', null, 'Сървър', h('span', { class: 'with' }, server, h('button', { type: 'button', class: 'ib', 'aria-label': 'Върни този сървър', onclick: () => { server.value = here; } }, ico('rotate')))), solo ? h('small', null, 'Сам в света: героят се пази само в този браузър.') : h('small', null, 'За да играете заедно, въведете адреса на приятеля, който е пуснал сървъра.'), msg, go);
    fill(el, h('div', { class: 'loginw' }, logo(), form, h('p', { class: 'foot-note' }, 'Хан Аспарух премина Дунава. Земята помни стари имена и стари страхове.'), h('p', { class: 'credit' }, 'Музика: Kevin MacLeod (incompetech.com), CC BY 4.0 · Икони: game-icons.net, CC BY 3.0')));
  }
  // ---------- избор ----------
  function chars() {
    if (view === 'login') sel = null; view = 'chars'; stopPv(); setBusy(false); msg.textContent = ''; const L = state.chars || []; if (!L.length) return create(); const last = ls('z681.last'); sel = L.find((c) => c.id === sel)?.id ?? L.find((c) => c.id === last)?.id ?? L[0].id;
    const stage = h('div', { class: 'stage' }), list = h('div', { class: 'charlist scroll' }), info = h('div', { class: 'cinfo' }); pv = preview(stage);
    const enter = () => { if (busy) return; ls('z681.last', sel); setBusy(true); setTimeout(() => setBusy(false), 8000); actions.enter(sel); };
    function paint() {
      const c = L.find((x) => x.id === sel), k = pick(CLASSES, c.classId), r = pick(RACES, c.race);
      fill(list, L.map((x) => h('button', { class: 'cc' + (x.id === sel ? ' on' : ''), ondblclick: enter, onclick: () => { sel = x.id; paint(); } }, h('span', { class: 'medal' }, portrait(x)), h('span', { class: 'pb' }, h('b', null, x.name), h('small', null, `${pick(CLASSES, x.classId)?.name || ''}, ниво ${x.level}`)))), L.length < 5 ? h('button', { class: 'cc new', onclick: create }, h('span', { class: 'medal' }, ico('plus')), h('span', { class: 'pb' }, h('b', null, 'Нов герой'), h('small', null, `още ${5 - L.length}`))) : null);
      fill(info, h('h2', { style: { color: k?.color } }, c.name), h('p', null, `${r?.name || ''} · ${k?.name || ''} · ниво ${c.level}`), msg, h('div', { class: 'acts end' }, btn('Влез в света', enter, 'gold big', 'sun')), h('div', { class: 'acts end' }, btn('Изтрий', () => ctx.confirm(`Да изтриеш ${c.name} завинаги?`, () => actions.deleteChar(c.id), 'Изтрий'), 'small red', 'trash'), btn('Назад', back, 'small', 'exit')));
      const eq = {}; for (const s in k?.startEquip || {}) eq[s] = k.startEquip[s]; pv.set({ classId: c.classId, race: c.race, look: c.look, equip: eq });
    }
    fill(el, h('div', { class: 'select' }, h('div', { class: 'panel plist' }, h('h3', null, 'Твоите герои'), list), stage, info)); paint();
  }
  const back = () => { stopPv(); if (actions.logout) actions.logout(); if (view !== 'login') login(); };
  // ---------- създаване ----------
  function create() {
    view = 'create'; stopPv(); setBusy(false); msg.textContent = ''; step = 0; const rk = Object.keys(RACES), ck = Object.keys(CLASSES);
    if (!C) { const r = rk[0]; C = { race: r, classId: ck[0], look: { hair: 1, hairColor: RACES[r].look.hairColors[0], skin: RACES[r].look.skins[0], beard: 1, sex: 'm' }, name: '' }; }
    const stage = h('div', { class: 'stage' }), races = h('div', { class: 'pickers' }), classes = h('div', { class: 'pickers' }), rd = h('div', { class: 'desc' }), cd = h('div', { class: 'desc' }), more = () => { for (const d of [rd, cd]) d.classList.toggle('more', d.scrollHeight - d.scrollTop - d.clientHeight > 6); }, lk = h('div', { class: 'lookp' }), steps = h('div', { class: 'seg steps' }), wrap = h('div', { class: 'create' }); pv = preview(stage);
    const name = h('input', { class: 'inp', maxLength: 16, value: C.name, placeholder: 'Име на героя', 'aria-label': 'Име на героя', autocomplete: 'off', spellcheck: false, oninput: () => { C.name = name.value; msg.textContent = ''; }, onkeydown: (e) => { if (e.key === 'Enter') done(); } });
    function done() { const n = name.value.trim(); if (!/^([\p{Script=Cyrillic}]{2,16}|[A-Za-z]{2,16})$/u.test(n)) { msg.textContent = 'Името е от 2 до 16 букви, само кирилица или само латиница.'; if (step !== 2) { step = 2; paint(); } name.focus(); return; } if (busy) return; setBusy(true); setTimeout(() => setBusy(false), 8000); actions.createChar({ name: n, race: C.race, classId: C.classId, look: { ...C.look } }); }
    for (const d of [rd, cd]) { d.tabIndex = -1; d.addEventListener('scroll', more, { passive: true }); }
    const set = (o) => { Object.assign(C.look, o); paint(); };
    function random() { const r = RACES[C.race].look, sex = rnd(['m', 'f']); C.look = { sex, hair: Math.floor(Math.random() * 6), beard: sex === 'f' ? 0 : Math.floor(Math.random() * 4), skin: rnd(r.skins), hairColor: rnd(r.hairColors) }; C.name = name.value = rnd(NAMES[sex]); paint(); }
    const sw = (list, cur, key, t) => h('div', { class: 'lr' }, h('span', null, t), h('div', { class: 'sws' }, list.map((c, i) => { const n = h('button', { class: 'sw' + (c === cur ? ' on' : ''), 'aria-label': `${t} ${i + 1}`, 'aria-pressed': String(c === cur), onclick: () => set({ [key]: c }) }); n.style.background = c; return n; })));
    const spin = (names, cur, key, t) => h('div', { class: 'lr' }, h('span', null, t), h('div', { class: 'spin' }, h('button', { class: 'ib', 'aria-label': `${t}: назад`, onclick: () => set({ [key]: (cur + names.length - 1) % names.length }) }, h('b', null, '‹')), h('em', null, names[cur]), h('button', { class: 'ib', 'aria-label': `${t}: напред`, onclick: () => set({ [key]: (cur + 1) % names.length }) }, h('b', null, '›'))));
    function paint() {
      const r = RACES[C.race], c = CLASSES[C.classId], L = C.look; wrap.dataset.step = step;
      fill(steps, ['Род', 'Призвание', 'Облик'].map((t, i) => h('button', { class: i === step ? 'on' : '', onclick: () => { step = i; paint(); } }, t)));
      fill(races, rk.map((k) => h('button', { class: 'pk' + (k === C.race ? ' on' : ''), 'aria-pressed': String(k === C.race), onclick: () => { C.race = k; L.skin = RACES[k].look.skins[0]; L.hairColor = RACES[k].look.hairColors[0]; paint(); } }, h('span', { class: 'medal' }, portrait({ race: k, look: { ...L, skin: RACES[k].look.skins[0], hairColor: RACES[k].look.hairColors[0] } }, { hat: false })), h('span', null, RACES[k].name))));
      fill(classes, ck.map((k) => h('button', { class: 'pk' + (k === C.classId ? ' on' : ''), style: { '--cc': CLASSES[k].color }, 'aria-pressed': String(k === C.classId), onclick: () => { C.classId = k; paint(); } }, h('span', { class: 'medal cl' }, ico(CLASSES[k].icon)), h('span', null, CLASSES[k].name))));
      const ra = pick(ABILITIES, r.abilityId); fill(rd, h('h4', null, r.name), h('p', { class: 'lore' }, r.desc), r.trait ? h('p', { class: 'good' }, h('b', null, r.trait.name + ': '), r.trait.desc) : null, ra ? h('div', { class: 'abl' }, tips.attach(h('span', { class: 'slot full' }, ico(ra.icon, ra.color)), () => abilityCard(ra.id)), h('small', null, h('b', null, ra.name), ' · дар на рода')) : null);
      fill(cd, h('h4', { style: { color: c.color } }, c.name), h('p', { class: 'dim' }, `${ROLE[c.role]} · ${RES[c.resource].name}`), h('p', { class: 'lore' }, c.desc), h('div', { class: 'abl' }, c.abilities.map((a) => { const d = pick(ABILITIES, a); return d ? tips.attach(h('span', { class: 'slot full' }, ico(d.icon, d.color)), () => abilityCard(a)) : null; })));
      fill(lk, h('div', { class: 'lr' }, h('span', null, 'Пол'), h('div', { class: 'seg' }, [['m', 'Мъж'], ['f', 'Жена']].map(([k, t]) => h('button', { class: L.sex === k ? 'on' : '', 'aria-pressed': String(L.sex === k), onclick: () => set({ sex: k, beard: k === 'f' ? 0 : L.beard }) }, t)))), sw(r.look.skins, L.skin, 'skin', 'Кожа'), spin(HAIR, L.hair, 'hair', 'Коса'), sw(r.look.hairColors, L.hairColor, 'hairColor', 'Цвят'), L.sex === 'm' ? spin(BEARD, L.beard, 'beard', 'Брада') : null);
      requestAnimationFrame(more); setTimeout(() => pv?.set({ classId: C.classId, race: C.race, look: { ...L }, equip: { ...c.startEquip } }));
    }
    fill(el, wrap); fill(wrap, steps, h('div', { class: 'panel prace' }, h('h3', null, 'Род'), races, rd), h('div', { class: 'cmid' }, stage, h('div', { class: 'cname' }, h('div', { class: 'with' }, name, h('button', { class: 'ib', 'aria-label': 'Случаен облик и име', title: 'Случаен облик и име', onclick: random }, ico('rotate'))), msg, h('div', { class: 'acts end' }, btn('Назад', () => { if (state.chars?.length) chars(); else back(); }, ''), btn('Напред', () => { step = Math.min(2, step + 1); paint(); }, 'next'), btn('Роди се', done, 'gold', 'sun')))), h('div', { class: 'panel pclass' }, h('h3', null, 'Призвание'), classes, cd), h('div', { class: 'panel plook' }, h('h3', null, 'Облик'), lk)); paint();
  }
  bus.on('phase', (p) => { el.hidden = p === 'game'; if (p === 'login') { setBusy(false); login(); } else if (p === 'chars') { C = null; chars(); } else { stopPv(); view = ''; el.textContent = ''; } });
  bus.on('msg:chars', () => { if (state.phase === 'chars') { if (view === 'create') { const n = state.chars?.at(-1); if (n) sel = n.id; } C = null; chars(); } });
  bus.on('msg:error', (m) => { if (state.phase === 'game') return; setBusy(false); msg.textContent = m.msg || 'Нещо се обърка.'; });
  if (state.phase === 'chars') chars(); else if (state.phase === 'login') login(); else el.hidden = true;
  return { el };
}
