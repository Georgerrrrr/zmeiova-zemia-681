import { PARTY_MAX } from '../../../shared/constants.js';
import { CLASSES } from '../../../shared/data/index.js';
import { h, ico, fill, btn, bar, store, langSwitch } from '../dom.js';
import { portrait } from '../portrait.js';
import { pick } from '../names.js';
import { ICON_AUTHORS } from '../icons.js';
import { canFullscreen, isFullscreen, toggleFullscreen, wasKicked } from '../../core/fullscreen.js';
import { T } from '../../i18n/index.js';

const EMOTES = [['wave', T('Помахай'), 'wave'], ['dance', T('Хоро'), 'dance'], ['cheer', T('Викни'), 'cheer'], ['bow', T('Поклон'), 'bow_emote'], ['sit', T('Седни'), 'sit']];
export const social = {
  id: 'social', title: T('Дружина'), icon: 'people', cls: 'w-social', side: 'left',
  build(ctx) {
    const { state, net, actions } = ctx, mem = h('div', { class: 'members' }), near = h('div', { class: 'rows' }), pvp = h('div'), online = h('small', { class: 'dim' }); let sig = '';
    const name = h('input', { class: 'inp', maxLength: 16, placeholder: T('Име на приятел'), 'aria-label': T('Име на играч'), onkeydown: (e) => { if (e.key === 'Enter') invite(name.value); } }), invite = (n) => { n = n.trim(); if (n) { net.send({ t: 'party', op: 'invite', name: n }); name.value = ''; } };
    function render() {
      const p = state.party || [], me = state.me, lead = p.find((m) => m.id === me.id)?.leader;
      fill(mem, p.length ? p.map((m) => { const hb = bar('hp', T('Живот')); hb.set(m.hp || 0, m.maxHp || 1); const c = pick(CLASSES, m.classId); return h('div', { class: 'member' + (m.online === false ? ' off' : '') }, h('span', { class: 'medal sm', style: { '--cc': c?.color } }, ico(c?.icon || 'person')), h('div', { class: 'pb' }, h('div', { class: 'row' }, h('b', null, m.name, m.leader ? ico('crown') : null), h('em', null, `${c?.name || ''} ${m.level}`)), hb.el), lead && m.id !== me.id ? h('button', { class: 'ib', 'aria-label': T('Изгони {name}', { name: m.name }), onclick: () => ctx.confirm(T('Да изгониш {name} от дружината?', { name: m.name }), () => net.send({ t: 'party', op: 'kick', name: m.name }), T('Изгони')) }, h('b', null, '×')) : null); }) : h('p', { class: 'empty' }, T('Сам си. Покани до {PARTY_MAX} приятели: опитът се дели, а боят е по-весел.', { PARTY_MAX: PARTY_MAX - 1 })), p.length ? btn(T('Напусни дружината'), () => net.send({ t: 'party', op: 'leave' }), 'small red') : null);
      const ids = new Set(p.map((m) => m.id)), ps = [...state.ents.values()].filter((e) => e.kind === 'player' && !ids.has(e.id));
      fill(near, ps.length ? ps.slice(0, 12).map((e) => h('div', { class: 'rowb' }, h('span', { class: 'medal sm' }, portrait(e)), h('span', { class: 'nm' }, e.name), h('em', null, e.level), btn(T('Покани'), () => invite(e.name), 'small'))) : h('p', { class: 'empty' }, T('Наоколо няма други юнаци.')));
      fill(pvp, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!me.pvp, onchange: (e) => net.send({ t: 'pvp', on: e.target.checked }) }), T('Двубои: други юнаци с вдигнат меч могат да те нападат'))); fill(online, T('Хора в света: {online}', { online: state.online || 1 }));
    }
    const mk = () => (state.party || []).map((m) => [m.id, m.hp, m.maxHp, m.level, m.online, m.leader].join()).join('|') + [...state.ents.values()].filter((e) => e.kind === 'player').map((e) => e.id) + state.online + !!state.me?.pvp;
    return { el: h('div', { class: 'col scroll' }, h('div', { class: 'tools' }, name, btn(T('Покани'), () => invite(name.value), 'gold', 'plus')), mem, h('h5', null, T('Около теб')), near, h('h5', null, T('Жестове')), h('div', { class: 'emotes' }, EMOTES.map(([id, t, ic]) => h('button', { class: 'emote', onclick: () => { if (actions.emote) actions.emote(id); else net.send({ t: 'emote', id }); } }, ico(ic), h('span', null, t)))), pvp, online), open() { sig = mk(); render(); }, refresh() {}, tick() { const s = mk(); if (s !== sig) { sig = s; render(); } } };
  },
};

export const menu = {
  id: 'menu', title: T('Меню'), icon: 'gear', cls: 'w-menu',
  build(ctx) {
    const { state, actions } = ctx, S = state.settings, el = h('div', { class: 'col scroll' });
    const slider = (k, t, ic, max = 1) => { const out = h('em', null, Math.round((S[k] ?? 1) * 100) + '%'), i = h('input', { type: 'range', min: k === 'sensitivity' ? 0.3 : 0, max, step: 0.05, value: S[k] ?? 1, 'aria-label': t, oninput: () => { out.textContent = Math.round(i.value * 100) + '%'; i.style.setProperty('--p', (i.value - i.min) / (i.max - i.min) * 100 + '%'); actions.setSetting(k, +i.value); } }); i.style.setProperty('--p', (i.value - i.min) / (i.max - i.min) * 100 + '%'); return h('label', { class: 'set' }, ico(ic), h('span', null, t), i, out); };
    const check = (t, on, fn) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => fn(e.target.checked) }), t);
    const full = async () => { const ok = await toggleFullscreen(); if (isFullscreen() && !ok) ctx.toast(T('Натисни F11 за цял екран, в който Esc отваря менюто.'), 'info'); render(); };
    function render() {
      const go = (id, ic, t) => h('button', { class: 'tile', onclick: () => ctx.open(id, null, true) }, ico(ic), h('span', null, t));
      fill(el, wasKicked() ? btn(T('Обратно на цял екран'), async () => { await full(); ctx.close('menu'); }, 'gold big') : null, h('div', { class: 'tiles' }, go('character', 'person', T('Герой')), go('inventory', 'bag', T('Раница')), go('spells', 'book', T('Умения')), go('talents', 'star', T('Таланти')), go('quests', 'quest', T('Поръки')), go('map', 'map', T('Карта')), go('crafting', 'anvil', T('Занаят')), go('build', 'house', T('Строеж')), go('professions', 'sickle', T('Умения на ръцете')), go('social', 'people', T('Дружина')), go('help', 'help', T('Помощ')), go('credits', 'scroll', T('Авторство')), state.admin ? go('admin', 'star', T('Админ панел (F8)')) : null),
        h('div', { class: 'set langrow' }, ico('talk'), h('span', null, 'Език / Language'), langSwitch((l) => ctx.confirm(state.solo ? T('Играта ще се зареди наново. Героят ти е записан.') : T('Играта ще се зареди наново и ще трябва пак да влезеш. Героят ти е записан.'), () => actions.setLang(l), T('Смени езика')))),
        h('h5', null, T('Картина')), h('div', { class: 'seg', role: 'group', 'aria-label': T('Качество') }, [['low', T('Бърза')], ['medium', T('Средна')], ['high', T('Красива')], ['ultra', T('Ултра')]].map(([k, t]) => h('button', { class: S.quality === k ? 'on' : '', 'aria-pressed': String(S.quality === k), onclick: () => { actions.setSetting('quality', k); render(); } }, t))), h('small', { class: 'dim' }, T('Ако играта насича, избери „Бърза“.') + ' ' + T('„Ултра“ е за силна видеокарта и доизтегля около 200 MB, докато играеш.')),
        check(T('Сваляй остротата, когато компютърът се затруднява'), S.dynamicRes !== false, (v) => actions.setSetting('dynamicRes', v)), check(T('Показвай кадри в секунда и забавяне'), store.get('fps', false), (v) => { store.set('fps', v); ctx.hudDirty(); }),
        h('h5', null, T('Звук')), slider('volume', T('Обща сила'), 'sound'), slider('music', T('Музика'), 'bagpipes'), slider('voice', T('Гласове'), 'talk'), check(T('Показвай надписи, когато някой говори'), store.get('subs', true), (v) => store.set('subs', v)), h('h5', null, T('Управление')), slider('sensitivity', T('Чувствителност'), 'eye', 2.5),
        h('div', { class: 'acts end' }, canFullscreen() ? btn(isFullscreen() ? T('Излез от цял екран') : T('Цял екран'), full) : null, btn(T('Смени героя'), () => { ctx.closeAll(); actions.leave(); }, '', 'person'), actions.logout ? btn(T('Изход'), () => ctx.confirm(T('Да излезеш от света? Героят ти е записан.'), () => { ctx.closeAll(); actions.logout(); }, T('Изход')), 'red', 'exit') : null));
    }
    return { el, open: render, refresh() {} };
  },
};

const KEYS = [['W A S D', T('Ходене')], ['Shift', T('Спринт')], ['Space', T('Скок')], [T('Q или Ctrl'), T('Претъркулване')], ['X', T('Блок, докато държиш')], [T('Десен бутон'), T('Нападни посочения враг')], [T('Мишка'), T('Влачи, за да гледаш, колелцето приближава')], ['Tab', T('Следващ враг')], ['F', T('Автоматичен удар')], ['1 … 0', T('Умения от лентата')], ['E', T('Говори, бери, отвори')], ['H', T('Яхни коня')], ['Enter', T('Чат')], ['I', T('Раница')], ['C', T('Герой')], ['K', T('Занаят')], ['B', T('Строеж')], ['L', T('Поръки')], ['N', T('Таланти')], ['P', T('Умения')], ['J', T('Умения на ръцете')], ['M', T('Карта')], ['O', T('Дружина')], ['Esc', T('Затвори / меню')], ['F11', T('Цял екран')]];
const TIPS = [['quest', T('Поръките'), T('Хората със знак „!“ дават поръки. Като свършиш, върни се при знака „?“.')], ['stone_axe', T('Сечива'), T('Събери клони и кремък, изработи брадва и кирка от „Занаят“, после сечи дървета и копай руда.')], ['stew', T('Храна'), T('Носиш до три ястия наведнъж. Те вдигат живота и издръжливостта, затова яж преди бой.')], ['house', T('Строеж'), T('С чук в раницата строиш извън селищата. Леглото е мястото, където се събуждаш след смърт.')], ['altar_stone', T('Страшилища'), T('Занеси дар на свърталище и извикай караконджула, ламята, халата… Не ходи сам.')], ['people', T('Приятели'), T('При вход напишете с приятелите си един и същ сървър, после ги покани по име от „Дружина“.')]];
export const help = { id: 'help', title: T('Помощ'), icon: 'help', cls: 'w-help', build(ctx) { return { el: h('div', { class: 'col scroll' }, h('div', { class: 'two tipsl' }, TIPS.map(([i, t, d]) => h('div', { class: 'hint' }, ico(i), h('div', null, h('b', null, t), h('small', null, d))))), ctx.state.isTouch ? h('div', { class: 'hint' }, ico('hand'), h('div', null, h('b', null, T('На телефон')), h('small', null, T('Плъзни палец вляво, за да ходиш, вдясно, за да гледаш. Задръж предмет или умение, за да го преместиш.')))) : [h('h5', null, T('Клавиши')), h('div', { class: 'keys' }, KEYS.map(([k, d]) => h('p', null, h('kbd', null, k), h('span', null, d))))], h('h5', null, T('Чат')), h('p', { class: 'dim' }, T('/с на всички, /д към дружината, /ш Име текст тайно. Жестове: /хоро, /поклон, /махай, /викни, /седни.'))), refresh() {} }; } };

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
export const credits = { id: 'credits', title: T('Авторство'), icon: 'scroll', cls: 'w-help', build() { return { el: h('div', { class: 'col scroll' }, CREDITS.map(([i, t, L, A]) => h('div', { class: 'hint' }, ico(i), h('div', null, h('b', null, t), L.map((x) => h('p', null, x.replace('%A', ICON_AUTHORS))), A.length ? h('p', { class: 'links' }, A.map(([n, u]) => h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, n))) : null)))), refresh() {} }; } };
