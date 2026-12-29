import { viewOf } from '../../core/quality.js';
import { GROUPS, keyName, bind, unbind, resetKeys, comboOf } from '../../core/keys.js';
import { PARTY_MAX } from '../../../shared/constants.js';
import { CLASSES } from '../../../shared/data/index.js';
import { h, ico, fill, btn, bar, store } from '../dom.js';
import { defaults, saveSettings } from '../../core/state.js';
import { portrait } from '../portrait.js';
import { pick } from '../names.js';
import { ICON_AUTHORS } from '../icons.js';
import { copyInvite, invite as friendLink, onInvite, retryInvite } from '../../core/invite.js';
import { newsBody } from '../news.js';
import { appScreen, onAppScreen, setAppScreen, canFullscreen, isFullscreen, toggleFullscreen, wasKicked } from '../../core/fullscreen.js';
import { T, LANG, LANGS } from '../../i18n/index.js';

/** Бутонът за линка: null, когато няма какво да се праща. make(текст, действие) прави самия бутон. */
const inviteBtn = (ctx, make) => {
  const v = friendLink(); if (!v) return null; const t = v.state === 'ready' ? T('Копирай линка за приятели') : v.state === 'failed' ? T('Линкът не стана: опитай пак') : T('Линкът за приятели се прави…');
  return make(t, async (e) => { const s = friendLink()?.state, b = e?.currentTarget?.querySelector('span'); if (s === 'ready' && b) { b.textContent = T('Копирано'); setTimeout(() => { b.textContent = t; }, 1800); } if (s === 'ready') ctx.toast(...(await copyInvite() ? [T('Линкът е копиран. Прати го на приятел: Ctrl+V.'), 'info'] : [T('Линкът не можа да се копира. Вземи го от началния екран.'), 'error'])); else if (s === 'failed') { retryInvite(); ctx.toast(T('Правя линка отново. Ще ти кажа, щом е готов.'), 'info'); } else ctx.toast(T('Линкът още се прави. Ще ти кажа, щом е готов.'), 'info'); });
};
const EMOTES = [['wave', T('Помахай'), 'wave'], ['dance', T('Хоро'), 'dance'], ['cheer', T('Викни'), 'cheer'], ['bow', T('Поклон'), 'bow_emote'], ['sit', T('Седни'), 'sit']];
export const social = {
  id: 'social', title: T('Дружина'), icon: 'people', cls: 'w-social', side: 'left',
  build(ctx) {
    const { state, net, actions } = ctx, mem = h('div', { class: 'members' }), near = h('div', { class: 'rows' }), pvp = h('div'), online = h('small', { class: 'dim' }), link = h('div'); let sig = '';
    const name = h('input', { class: 'inp', maxLength: 16, placeholder: T('Име на приятел'), 'aria-label': T('Име на играч'), onkeydown: (e) => { if (e.key === 'Enter') invite(name.value); } }), invite = (n) => { n = n.trim(); if (n) { net.send({ t: 'party', op: 'invite', name: n }); name.value = ''; } };
    function render() {
      const p = state.party || [], me = state.me; fill(link, inviteBtn(ctx, (t, fn) => btn(t, fn, 'gold')));
      fill(mem, p.length ? p.map((m) => { const hb = bar('hp', T('Живот')); hb.set(m.hp || 0, m.maxHp || 1); const c = pick(CLASSES, m.classId), n = h('div', { class: 'member' + (m.online === false ? ' off' : '') }, h('span', { class: 'medal sm', style: { '--cc': c?.color } }, ico(c?.icon || 'person')), h('div', { class: 'pb' }, h('div', { class: 'row' }, h('b', null, m.name, m.leader ? ico('crown') : null), h('em', null, `${c?.name || ''} ${m.level}`)), hb.el), m.id !== me.id ? h('button', { class: 'ib', 'aria-label': T('Още за {name}', { name: m.name }), title: T('Размяна, шепот, изгонване'), onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); ctx.pmenu.show({ id: m.id, x: r.left, y: r.bottom + 4 }); } }, h('b', { class: 'dots' }, '⋮')) : null); if (m.id !== me.id) ctx.pmenu.attach(n, m.id); return n; }) : h('p', { class: 'empty' }, T('Сам си. Покани до {PARTY_MAX} приятели: всеки получава пълния опит и още 10% за всеки друг в боя.', { PARTY_MAX: PARTY_MAX - 1 })), p.length ? btn(T('Напусни дружината'), () => net.send({ t: 'party', op: 'leave' }), 'small red') : null);
      const ids = new Set(p.map((m) => m.id)), ps = [...state.ents.values()].filter((e) => e.kind === 'player' && !ids.has(e.id));
      fill(near, ps.length ? ps.slice(0, 12).map((e) => ctx.pmenu.attach(h('div', { class: 'rowb' }, h('span', { class: 'medal sm' }, portrait(e)), h('span', { class: 'nm' }, e.name), h('em', null, e.level), btn(T('Покани'), () => invite(e.name), 'small')), e.id)) : h('p', { class: 'empty' }, T('Наоколо няма други юнаци.')));
      fill(pvp, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!me.pvp, onchange: (e) => net.send({ t: 'pvp', on: e.target.checked }) }), T('Двубои: други юнаци с вдигнат меч могат да те нападат'))); fill(online, T('Хора в света: {online}', { online: state.online || 1 }));
    }
    const mk = () => (state.party || []).map((m) => [m.id, m.hp, m.maxHp, m.level, m.online, m.leader].join()).join('|') + [...state.ents.values()].filter((e) => e.kind === 'player').map((e) => e.id) + state.online + !!state.me?.pvp + friendLink()?.state;
    return { el: h('div', { class: 'col scroll' }, h('div', { class: 'tools' }, name, btn(T('Покани'), () => invite(name.value), 'gold', 'plus')), link, mem, h('h5', null, T('Около теб')), near, h('h5', null, T('Жестове')), h('div', { class: 'emotes' }, EMOTES.map(([id, t, ic]) => h('button', { class: 'emote', onclick: () => { if (actions.emote) actions.emote(id); else net.send({ t: 'emote', id }); } }, ico(ic), h('span', null, t)))), pvp, online), open() { sig = mk(); render(); }, refresh() {}, tick() { const s = mk(); if (s !== sig) { sig = s; render(); } } };
  },
};

// Менюто (Esc): кратък стълб от бутони и отделен изглед „Настройки“ с раздели. Прозорците на героя са в бутоните на HUD; само на телефон, където ги няма, стоят и тук.
const ON_PHONE = [['character', 'person', T('Герой')], ['inventory', 'bag', T('Раница')], ['spells', 'book', T('Умения')], ['talents', 'star', T('Таланти')], ['quests', 'quest', T('Поръки')], ['map', 'map', T('Карта')], ['crafting', 'anvil', T('Занаят')], ['professions', 'sickle', T('Умения на ръцете')], ['social', 'people', T('Дружина')]];
const ALL_TABS = [['picture', T('Картина')], ['sound', T('Звук')], ['controls', T('Управление')], ['lang', 'Език / Language'], ['account', T('Акаунт')]];
export const menu = {
  id: 'menu', title: T('Меню'), icon: 'gear', cls: 'w-menu', center: true,
  build(ctx) {
    const { state, actions } = ctx, TABS = ALL_TABS.filter(([k]) => k !== 'account' || state.official), S = state.settings, el = h('div', { class: 'col scroll' });
    let view = 'main', tab = store.get('menuTab', 'picture'), opened = false; if (!TABS.some(([k]) => k === tab)) tab = 'picture';
    const win = () => el.closest('.win'), back = h('button', { type: 'button', class: 'ib mback', 'aria-label': T('Назад'), title: T('Назад'), onclick: () => show('main', 'settings') }, h('i'));

    // ---------- редове ----------
    const row = (t, hint, ctl, tag = 'div') => h(tag, { class: 'srow' }, h('span', { class: 'sl' }, t, hint ? h('small', null, hint) : null), h('span', { class: 'sc' }, ctl));
    const slider = (k, t, min = 0, max = 1) => { const out = h('em'), paint = () => { out.textContent = Math.round(i.value * 100) + '%'; i.style.setProperty('--p', (i.value - i.min) / (i.max - i.min) * 100 + '%'); }, i = h('input', { type: 'range', min, max, step: 0.05, 'aria-label': t, oninput: () => { paint(); actions.setSetting(k, +i.value); } }); i.value = S[k] ?? 1; paint(); return row(t, null, [i, out], 'label'); };
    const check = (t, hint, on, fn) => row(t, hint, h('input', { type: 'checkbox', class: 'sw2', role: 'switch', checked: on, onchange: (e) => fn(e.target.checked) }), 'label');
    /** Избор от няколко: в реда за фокус влиза само избраното, стрелките вляво и вдясно минават по другите. */
    const choice = (label, list, cur, fn) => h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label }, list.map(([k, t]) => h('button', { type: 'button', role: 'radio', 'data-k': k, class: k === cur ? 'on' : '', 'aria-checked': String(k === cur), tabIndex: k === cur ? 0 : -1, onclick: () => { if (k !== cur) fn(k); } }, t)));
    let wait = null; const paintKeys = () => { const y = el.scrollTop, k = document.activeElement?.dataset?.k; show('settings', k); el.scrollTop = y; };
    // Чакаме нов клавиш: хваща се преди играта и преди стрелките на менюто.
    addEventListener('keydown', (e) => {
      if (!wait || !opened || !win()?.isConnected) return; e.preventDefault(); e.stopImmediatePropagation(); const code = comboOf(e); if (e.repeat || !code) return; const id = wait;
      if (e.code === 'Escape') wait = null; else if (e.code === 'Delete') { wait = null; unbind(id); } else { const r = bind(id, code); if (!r.ok) return ctx.toast(T('Този клавиш е зает от играта или браузъра.'), 'error'); wait = null; if (r.lost) ctx.toast(T('„{name}“ остана без клавиш.', { name: r.lost }), 'info'); }
      paintKeys();
    }, true);

    const PAGES = {
      picture: () => [
        row(T('Качество'), T('„Бърза“, ако насича. „Ултра“ тегли още 200 MB.'), choice(T('Качество'), [['low', T('Бърза')], ['medium', T('Средна')], ['high', T('Красива')], ['ultra', T('Ултра')]], S.quality, (k) => { actions.setSetting('quality', k); show('settings', k); })),
        row(T('Далечина на виждане'), T('Колко надалеч се виждат тревата, дърветата и подробностите. По-далеч натоварва повече.'), choice(T('Далечина на виждане'), [['near', T('Близо')], ['mid', T('Обичайна')], ['far', T('Далеч')], ['max', T('Най-далеч')]], viewOf(S), (k) => { actions.setSetting('view', k); show('settings', k); })),
        ...(appScreen() ? [row(T('Екран'), appScreen().hold ? T('На „Цял екран“ мишката остава в играта.') : null, choice(T('Екран'), [['full', T('Цял екран')], ...(appScreen().hold ? [['free', T('Цял екран в прозорец')]] : []), ['window', T('Прозорец')]], appScreen().mode === 'free' && !appScreen().hold ? 'full' : appScreen().mode, (k) => setAppScreen(k)))] : []),
        slider('brightness', T('Яркост'), 0.5, 2.5),
        check(T('По-плавна игра'), T('Сваля остротата, когато компютърът се затруднява.'), S.dynamicRes !== false, (v) => actions.setSetting('dynamicRes', v)),
        check(T('Кадри в секунда и забавяне'), null, store.get('fps', false), (v) => { store.set('fps', v); ctx.hudDirty(); })],
      sound: () => [slider('volume', T('Обща сила')), slider('music', T('Музика')), slider('voice', T('Гласове')), check(T('Надписи, когато някой говори'), null, store.get('subs', true), (v) => store.set('subs', v))],
      controls: () => [slider('sensitivity', T('Чувствителност'), 0.3, 2.5), check(T('Втори ред на лентата'), T('Показва се сам, щом сложиш нещо в него. Включи го, за да стои винаги.'), store.get('bar2', false), (v) => { store.set('bar2', v); ctx.hudDirty(); }),
        ...(state.isTouch ? [] : [h('p', { class: 'snote' }, T('Щракни върху клавиш и натисни новия. Delete го маха, Esc отказва.')),
          ...GROUPS.flatMap(([t, L]) => [h('h5', null, t), ...L.map(([id, n]) => row(n, null, h('button', { type: 'button', class: 'keyb' + (wait === id ? ' on' : ''), 'data-k': 'key-' + id, 'aria-label': n, onclick: () => { wait = wait === id ? null : id; paintKeys(); } }, wait === id ? T('Натисни клавиш…') : keyName(id) || '—')))]),
          h('h5', null, T('Други'))]),
        row(T('Как се играе'), null, btn(T('Помощ'), () => ctx.open('help', null, true), 'small'))],
      lang: () => [...LANGS.map(([k, name]) => { const b = h('button', { type: 'button', class: 'srow lng' + (k === LANG ? ' on' : ''), lang: k, 'aria-pressed': String(k === LANG), onclick: () => { if (k !== LANG) ctx.confirm(state.solo ? T('Играта ще се зареди наново. Героят ти е записан.') : T('Играта ще се зареди наново и ще трябва пак да влезеш. Героят ти е записан.'), () => actions.setLang(k), T('Смени езика')); } }, h('span', { class: 'sl' }, name), h('i', { class: 'dot' })); return b; }), h('p', { class: 'snote' }, T('При смяна играта се зарежда наново.'))],
      account: () => {
        const pass = h('input', { class: 'inp', type: 'password', maxLength: 100, autocomplete: 'current-password', 'aria-label': T('Парола') }), note = h('p', { class: 'snote', role: 'alert' });
        const ask = () => { const p = pass.value; if (p.length < 4) { note.textContent = T('Напиши паролата си.'); pass.focus(); return; } note.textContent = '';
          ctx.confirm(T('Да изтриеш ли завинаги акаунта си и всичките си герои в официалния свят? Няма връщане.'), async () => { pass.value = ''; try { await actions.eraseAccount(p); } catch { ctx.toast(T('Няма връзка със сървъра. Нищо не е изтрито.'), 'error'); } }, T('Изтрий завинаги')); };
        const go = btn(T('Изтрий акаунта'), null, 'red', 'trash'); go.type = 'submit';
        return [h('h5', null, T('Изтриване на акаунта')), h('p', { class: 'snote' }, T('Изтриват се акаунтът ти в официалния свят, всичките му герои, вещите и златото им. Героите в другите ти светове остават.')),
          h('p', { class: 'snote' }, T('Старите данни стоят в резервните копия на сървъра до 30 дни, докато той работи. Изтритият акаунт не се връща от тях.')),
          h('form', { onsubmit: (e) => { e.preventDefault(); ask(); } }, row(T('Парола'), T('Същата, с която влизаш.'), pass, 'label'), note, h('div', { class: 'acts end' }, go))];
      },
    };

    /** Връща само този раздел, както е бил в началото. */
    const RESET = { picture: ['quality', 'view', 'brightness', 'dynamicRes'], sound: ['volume', 'music', 'voice'], controls: ['sensitivity'] };
    function reset() {
      const D = { ...defaults(), view: 'mid' }; wait = null; for (const k of RESET[tab]) if (S[k] !== D[k]) actions.setSetting(k, D[k]);
      if (tab === 'picture') { store.set('fps', false); delete S.qualityPicked; saveSettings(); } if (tab === 'sound') store.set('subs', true); if (tab === 'controls') { store.set('bar2', false); resetKeys(); }
      ctx.hudDirty(); show('settings', 'reset'); ctx.toast(T('Върнато е както в началото.'), 'info');
    }
    // ---------- изгледи ----------
    async function full() { const ok = await toggleFullscreen(); if (isFullscreen() && !ok) ctx.toast(T('Натисни F11 за цял екран, в който Esc отваря менюто.'), 'info'); }
    const item = (id, t, fn, k, cls = '') => h('button', { type: 'button', class: 'mi ' + cls, 'data-k': id, onclick: fn }, h('span', null, t), k && !state.isTouch ? h('kbd', null, k) : null);
    const go = (id, t, k, cls) => item(id, t, () => ctx.open(id, null, true), k, cls);
    function main() {
      const kicked = wasKicked();
      return [kicked ? item('back', T('Обратно на цял екран'), async () => { await full(); ctx.close('menu'); }, null, 'top') : null,
        item('resume', T('Продължи'), () => ctx.close('menu'), null, kicked ? '' : 'top'), inviteBtn(ctx, (t, fn) => item('invite', t, fn)),
        state.isTouch ? h('div', { class: 'tiles' }, ON_PHONE.map(([id, ic, t]) => h('button', { type: 'button', class: 'tile', onclick: () => ctx.open(id, null, true) }, ico(ic), h('span', null, t)))) : null,
        h('hr'), item('settings', T('Настройки'), () => show('settings', tab)), ctx.layout?.can() ? item('layout', T('Подреди екрана'), () => ctx.layout.start()) : null, go('help', T('Помощ'), keyName('help')), go('news', T('Какво е ново')), go('report', T('Докладвай проблем'), keyName('report')),
        h('hr'), canFullscreen() && !kicked ? item('full', isFullscreen() ? T('Излез от цял екран') : T('Цял екран'), full, 'F11') : null,
        item('leave', T('Смени героя'), () => { ctx.closeAll(); actions.leave(); }),
        item('exit', T('Изход'), () => ctx.confirm(T('Да излезеш от света? Героят ти е записан.'), () => { ctx.closeAll(); (actions.exit || actions.logout)(); }, T('Изход'))),
        state.admin ? go('admin', T('Админ панел'), 'F8', 'adm') : null];
    }
    const settings = () => [h('div', { class: 'stabs', role: 'tablist', 'aria-label': T('Настройки') }, TABS.map(([k, t]) => h('button', { type: 'button', role: 'tab', 'data-k': k, class: k === tab ? 'on' : '', 'aria-selected': String(k === tab), tabIndex: k === tab ? 0 : -1, onclick: () => { tab = k; store.set('menuTab', k); show('settings', k); } }, t))), h('div', { class: 'spage', role: 'tabpanel' }, PAGES[tab](), RESET[tab] ? h('div', { class: 'srow sreset' }, h('button', { type: 'button', class: 'btn small', 'data-k': 'reset', onclick: () => ctx.confirm(T('Да върна ли настройките в този раздел както в началото?'), reset, T('Върни')) }, T('Върни по подразбиране'))) : null)];
    /** focus: data-k на бутона, който да поеме клавиатурата. */
    function show(v, focus) {
      view = v; if (v !== 'settings' || tab !== 'controls') wait = null; const s = v === 'settings', w = win(), t = s ? T('Настройки') : T('Меню'); fill(el, s ? settings() : main()); el.scrollTop = 0;
      if (w) { w.classList.toggle('in-set', s); w.setAttribute('aria-label', t); w.querySelector('.wh h2').textContent = t; if (!back.isConnected) w.querySelector('.wh').prepend(back); }
      el.querySelector(`[data-k="${focus}"]`)?.focus({ preventScroll: true });
    }

    // ---------- клавиатура ----------
    // Хваща се преди играта: иначе стрелките водят героя, Tab сменя целта, а Enter отваря чата.
    addEventListener('keydown', (e) => {
      const a = document.activeElement, w = win(); if (!opened || e.ctrlKey || e.altKey || e.metaKey || document.querySelector('.modal') || !(a === document.body || w.contains(a))) return;
      const dir = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1, Tab: e.shiftKey ? -1 : 1 }[e.code]; if (!dir) { if (w.contains(a) && /^(Enter|NumpadEnter|Space)$/.test(e.code)) e.stopPropagation(); return; }
      e.stopPropagation(); const side = /Left|Right/.test(e.code), group = a.closest?.('[role=tablist],[role=radiogroup]');
      if (side && /^(range|password)$/.test(a.type)) return; // плъзгачът и писането се местят сами
      e.preventDefault(); if (side) { if (group) { const b = [...group.children]; b[(b.indexOf(a) + dir + b.length) % b.length].click(); } return; }
      const list = [...w.querySelectorAll('button,input')].filter((n) => n.tabIndex >= 0 && n.offsetParent && !n.closest('.wh')), all = e.code === 'Tab' ? [...w.querySelectorAll('.wh button')].filter((n) => n.offsetParent).concat(list) : list, i = all.indexOf(a);
      all[i < 0 ? (dir > 0 ? all.indexOf(list[0]) : all.length - 1) : (i + dir + all.length) % all.length]?.focus();
    }, true);
    onInvite(() => { if (opened && view === 'main') show('main', document.activeElement?.dataset?.k); });
    onAppScreen(() => { if (opened && !wait) show(view, document.activeElement?.dataset?.k); });
    document.addEventListener('fullscreenchange', () => { if (opened && view === 'main') show('main', el.contains(document.activeElement) ? document.activeElement.dataset.k : 'resume'); });
    return { el, open() { opened = true; show('main', wasKicked() ? 'back' : 'resume'); }, close() { opened = false; wait = null; }, back() { if (view === 'main') return false; show('main', 'settings'); return true; }, refresh() {} };
  },
};

const FIXED_KEYS = [
  [T('Мишка'), [[T('Ляв бутон'), T('Влачи: оглеждаш се')], [T('Десен бутон'), T('Влачи: героят се обръща')], [T('Ляв + десен'), T('Върви напред')], [T('Колелце'), T('По-близо, по-далеч')], [T('Десен клик'), T('Нападни, говори, вземи')], [T('Десен върху юнак'), T('Покана, дуел, следване, размяна, оглед, шепот')], [T('Ctrl + клик'), T('Преглед на предмет върху героя')]]],
  [T('Винаги'), [['Enter', T('Чат')], ['Esc', T('Затвори / меню')], ['Ctrl', T('Претъркулване')], ['F11', T('Цял екран')]]],
];
const keyList = () => [...GROUPS.map(([t, L]) => [t, L.filter(([id]) => !id.startsWith('bar') && keyName(id)).map(([id, n]) => [keyName(id), n])]).filter(([, L]) => L.length), ...FIXED_KEYS];
const TIPS = [['quest', T('Поръките'), T('Хората със знак „!“ дават поръки. Като свършиш, върни се при знака „?“.')], ['stone_axe', T('Сечива'), T('Събери клони и кремък, изработи брадва и кирка от „Занаят“, после сечи дървета и копай руда.')], ['stew', T('Храна'), T('Носиш до три ястия наведнъж. Те вдигат живота и издръжливостта, затова яж преди бой.')], ['bag', T('Плячка и чанти'), T('Повален враг пази плячката си: щракни върху трупа. Чантите дават още места, носиш до пет.')], ['trade', T('Размяна'), T('Десен бутон върху човек от дружината и „Търгувай“. Става, щом и двамата сте съгласни.')], ['armor', T('Предмети'), T('Бял, зелен, син, лилав, оранжев: колкото по-нататък, толкова по-рядък. Зелена стрелка значи, че е по-добър от носения.')], ['anvil', T('Занаяти'), T('Работилница, ковачница и огнище има във всяко селище. Застани до тях и ги използвай.')], ['shield', T('Блок и париране'), T('Стават сами според класа, щита, снаряжението и талантите. Точните проценти са в „Умения“, раздел „Пасивни“.')], ['altar_stone', T('Страшилища'), T('Занеси дар на свърталище и извикай караконджула, ламята, халата… Не ходи сам.')], ['people', T('Приятели'), T('При вход напишете с приятелите си един и същ сървър, после ги покани по име от „Дружина“.')]];
export const help = { id: 'help', title: T('Помощ'), icon: 'help', cls: 'w-help', build(ctx) { const el = h('div', { class: 'col scroll' }), page = () => [ctx.state.isTouch ? h('div', { class: 'hint' }, ico('hand'), h('div', null, h('b', null, T('На телефон')), h('small', null, T('Плъзни палец вляво, за да ходиш, вдясно, за да гледаш. Задръж предмет или умение, за да го преместиш.')))) : [h('h5', null, T('Клавиши')), h('div', { class: 'keys' }, keyList().map(([t, L]) => h('div', null, h('h4', null, t), L.map(([k, d]) => h('p', null, h('kbd', null, k), h('span', null, d))))))], h('h5', null, T('Съвети')), h('div', { class: 'two tipsl' }, TIPS.map(([i, t, d]) => h('div', { class: 'hint' }, ico(i), h('div', null, h('b', null, t), h('small', null, d))))), h('h5', null, T('Чат')), h('p', { class: 'dim' }, T('/с на всички, /д към дружината, /ш Име текст тайно. Жестове: /хоро, /поклон, /махай, /викни, /седни.')), h('div', { class: 'acts end' }, btn(T('Авторство'), () => ctx.open('credits'), 'small', 'scroll'))]; return { el, open() { fill(el, page()); }, refresh() {} }; } };

// Задължително по лицензите: обобщение на client/assets/**/CREDITS.md
const CREDITS = [
  ['bagpipes', T('Музика'), [T('Музика: Kevin MacLeod (incompetech.com), CC BY 4.0'), T('„Long Road Ahead“, „Black Vortex“, „Volatile Reaction“. Записите са прекодирани и изравнени по сила.'), T('Останалата музика и всички звуци са създадени за играта.')], [['incompetech.com', 'https://incompetech.com/music/royalty-free/'], [T('Лиценз CC BY 4.0'), 'https://creativecommons.org/licenses/by/4.0/']]],
  ['shield', T('Икони'), [T('Икони: game-icons.net, CC BY 3.0'), T('Автори: %A. Фонът е премахнат, цветовете са променени.')], [['game-icons.net', 'https://game-icons.net'], [T('Лиценз CC BY 3.0'), 'https://creativecommons.org/licenses/by/3.0/']]],
  ['talk', T('Гласове'), [T('Говорът в играта е машинно генериран със Supertonic 3 (Supertone).')], [['Supertonic', 'https://github.com/supertone-inc/supertonic']]],
  ['stone', T('Текстури'), [T('Част от текстурите са от Poly Haven, CC0. Останалите са процедурни и са създадени за играта.')], [['polyhaven.com', 'https://polyhaven.com']]],
  ['person', T('Модели и движения'), [T('Движенията и моделът на скелета: KayKit, Kay Lousberg, CC0. Пренасочени са към телата в играта.'), T('Рисуване: three.js, лиценз MIT.')], [['kaylousberg.com', 'https://kaylousberg.com']]],
  ['mountain', T('Карта'), [T('Релеф: Mapzen / AWS Terrain Tiles. Граница и реки: Natural Earth (обществено достояние).')], [['naturalearthdata.com', 'https://www.naturalearthdata.com']]],
  ['people', T('Игра с приятели'), [T('Връзката през интернет в приложението за компютър: cloudflared на Cloudflare, лиценз Apache 2.0.')], [['cloudflared', 'https://github.com/cloudflare/cloudflared']]],
  ['book', T('Шрифт и украса'), [T('Шрифтът „Мадара“, рамките и шевиците са нарисувани за играта.')], []],
];
export const news = { id: 'news', title: T('Какво е ново'), icon: 'scroll', cls: 'w-news', center: true, build() { return { el: newsBody() }; } };
export const credits = { id: 'credits', title: T('Авторство'), icon: 'scroll', cls: 'w-help', build() { return { el: h('div', { class: 'col scroll' }, CREDITS.map(([i, t, L, A]) => h('div', { class: 'hint' }, ico(i), h('div', null, h('b', null, t), L.map((x) => h('p', null, x.replace('%A', ICON_AUTHORS))), A.length ? h('p', { class: 'links' }, A.map(([n, u]) => h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, n))) : null)))), refresh() {} }; } };
