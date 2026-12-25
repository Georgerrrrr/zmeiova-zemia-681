import { PARTY_MAX } from '../../../shared/constants.js';
import { CLASSES } from '../../../shared/data/index.js';
import { h, ico, fill, btn, bar, store } from '../dom.js';
import { portrait } from '../portrait.js';
import { pick } from '../names.js';
import { ICON_AUTHORS } from '../icons.js';

const EMOTES = [['wave', 'Помахай', 'wave'], ['dance', 'Хоро', 'dance'], ['cheer', 'Викни', 'cheer'], ['bow', 'Поклон', 'bow_emote'], ['sit', 'Седни', 'sit']];
export const social = {
  id: 'social', title: 'Дружина', icon: 'people', cls: 'w-social', side: 'left',
  build(ctx) {
    const { state, net, actions } = ctx, mem = h('div', { class: 'members' }), near = h('div', { class: 'rows' }), pvp = h('div'), online = h('small', { class: 'dim' }); let sig = '';
    const name = h('input', { class: 'inp', maxLength: 16, placeholder: 'Име на приятел', 'aria-label': 'Име на играч', onkeydown: (e) => { if (e.key === 'Enter') invite(name.value); } }), invite = (n) => { n = n.trim(); if (n) { net.send({ t: 'party', op: 'invite', name: n }); name.value = ''; } };
    function render() {
      const p = state.party || [], me = state.me, lead = p.find((m) => m.id === me.id)?.leader;
      fill(mem, p.length ? p.map((m) => { const hb = bar('hp', 'Живот'); hb.set(m.hp || 0, m.maxHp || 1); const c = pick(CLASSES, m.classId); return h('div', { class: 'member' + (m.online === false ? ' off' : '') }, h('span', { class: 'medal sm', style: { '--cc': c?.color } }, ico(c?.icon || 'person')), h('div', { class: 'pb' }, h('div', { class: 'row' }, h('b', null, m.name, m.leader ? ico('crown') : null), h('em', null, `${c?.name || ''} ${m.level}`)), hb.el), lead && m.id !== me.id ? h('button', { class: 'ib', 'aria-label': `Изгони ${m.name}`, onclick: () => ctx.confirm(`Да изгониш ${m.name} от дружината?`, () => net.send({ t: 'party', op: 'kick', name: m.name }), 'Изгони') }, h('b', null, '×')) : null); }) : h('p', { class: 'empty' }, `Сам си. Покани до ${PARTY_MAX - 1} приятели: опитът се дели, а боят е по-весел.`), p.length ? btn('Напусни дружината', () => net.send({ t: 'party', op: 'leave' }), 'small red') : null);
      const ids = new Set(p.map((m) => m.id)), ps = [...state.ents.values()].filter((e) => e.kind === 'player' && !ids.has(e.id));
      fill(near, ps.length ? ps.slice(0, 12).map((e) => h('div', { class: 'rowb' }, h('span', { class: 'medal sm' }, portrait(e)), h('span', { class: 'nm' }, e.name), h('em', null, e.level), btn('Покани', () => invite(e.name), 'small'))) : h('p', { class: 'empty' }, 'Наоколо няма други юнаци.'));
      fill(pvp, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!me.pvp, onchange: (e) => net.send({ t: 'pvp', on: e.target.checked }) }), 'Двубои: други юнаци с вдигнат меч могат да те нападат')); fill(online, `Хора в света: ${state.online || 1}`);
    }
    const mk = () => (state.party || []).map((m) => [m.id, m.hp, m.maxHp, m.level, m.online, m.leader].join()).join('|') + [...state.ents.values()].filter((e) => e.kind === 'player').map((e) => e.id) + state.online + !!state.me?.pvp;
    return { el: h('div', { class: 'col scroll' }, h('div', { class: 'tools' }, name, btn('Покани', () => invite(name.value), 'gold', 'plus')), mem, h('h5', null, 'Около теб'), near, h('h5', null, 'Жестове'), h('div', { class: 'emotes' }, EMOTES.map(([id, t, ic]) => h('button', { class: 'emote', onclick: () => { if (actions.emote) actions.emote(id); else net.send({ t: 'emote', id }); } }, ico(ic), h('span', null, t)))), pvp, online), open() { sig = mk(); render(); }, refresh() {}, tick() { const s = mk(); if (s !== sig) { sig = s; render(); } } };
  },
};

export const menu = {
  id: 'menu', title: 'Меню', icon: 'gear', cls: 'w-menu',
  build(ctx) {
    const { state, actions } = ctx, S = state.settings, el = h('div', { class: 'col scroll' });
    const slider = (k, t, ic, max = 1) => { const out = h('em', null, Math.round((S[k] ?? 1) * 100) + '%'), i = h('input', { type: 'range', min: k === 'sensitivity' ? 0.3 : 0, max, step: 0.05, value: S[k] ?? 1, 'aria-label': t, oninput: () => { out.textContent = Math.round(i.value * 100) + '%'; i.style.setProperty('--p', (i.value - i.min) / (i.max - i.min) * 100 + '%'); actions.setSetting(k, +i.value); } }); i.style.setProperty('--p', (i.value - i.min) / (i.max - i.min) * 100 + '%'); return h('label', { class: 'set' }, ico(ic), h('span', null, t), i, out); };
    const check = (t, on, fn) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => fn(e.target.checked) }), t);
    function render() {
      const go = (id, ic, t) => h('button', { class: 'tile', onclick: () => ctx.open(id, null, true) }, ico(ic), h('span', null, t));
      fill(el, h('div', { class: 'tiles' }, go('character', 'person', 'Герой'), go('inventory', 'bag', 'Раница'), go('spells', 'book', 'Умения'), go('talents', 'star', 'Таланти'), go('quests', 'quest', 'Поръки'), go('map', 'map', 'Карта'), go('crafting', 'anvil', 'Занаят'), go('build', 'house', 'Строеж'), go('professions', 'sickle', 'Умения на ръцете'), go('social', 'people', 'Дружина'), go('help', 'help', 'Помощ'), go('credits', 'scroll', 'Авторство')),
        h('h5', null, 'Картина'), h('div', { class: 'seg', role: 'group', 'aria-label': 'Качество' }, [['low', 'Бърза'], ['medium', 'Средна'], ['high', 'Красива']].map(([k, t]) => h('button', { class: S.quality === k ? 'on' : '', 'aria-pressed': String(S.quality === k), onclick: () => { actions.setSetting('quality', k); render(); } }, t))), h('small', { class: 'dim' }, 'Ако играта насича, избери „Бърза“.'),
        check('Сваляй остротата, когато компютърът се затруднява', S.dynamicRes !== false, (v) => actions.setSetting('dynamicRes', v)), check('Показвай кадри в секунда и забавяне', store.get('fps', false), (v) => { store.set('fps', v); ctx.hudDirty(); }),
        h('h5', null, 'Звук'), slider('volume', 'Обща сила', 'sound'), slider('music', 'Музика', 'bagpipes'), slider('voice', 'Гласове', 'talk'), check('Показвай надписи, когато някой говори', store.get('subs', true), (v) => store.set('subs', v)), h('h5', null, 'Управление'), slider('sensitivity', 'Чувствителност', 'eye', 2.5),
        h('div', { class: 'acts end' }, document.documentElement.requestFullscreen ? btn('Цял екран', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }) : null, btn('Смени героя', () => { ctx.closeAll(); actions.leave(); }, '', 'person'), actions.logout ? btn('Изход', () => ctx.confirm('Да излезеш от света? Героят ти е записан.', () => { ctx.closeAll(); actions.logout(); }, 'Изход'), 'red', 'exit') : null));
    }
    return { el, open: render, refresh() {} };
  },
};

const KEYS = [['W A S D', 'Ходене'], ['Shift', 'Спринт'], ['Space', 'Скок'], ['Q или Ctrl', 'Претъркулване'], ['X', 'Блок, докато държиш'], ['Десен бутон', 'Нападни посочения враг'], ['Мишка', 'Влачи, за да гледаш, колелцето приближава'], ['Tab', 'Следващ враг'], ['F', 'Автоматичен удар'], ['1 … 0', 'Умения от лентата'], ['E', 'Говори, бери, отвори'], ['H', 'Яхни коня'], ['Enter', 'Чат'], ['I', 'Раница'], ['C', 'Герой'], ['K', 'Занаят'], ['B', 'Строеж'], ['L', 'Поръки'], ['N', 'Таланти'], ['P', 'Умения'], ['J', 'Умения на ръцете'], ['M', 'Карта'], ['O', 'Дружина'], ['Esc', 'Затвори / меню']];
const TIPS = [['quest', 'Поръките', 'Хората със знак „!“ дават поръки. Като свършиш, върни се при знака „?“.'], ['stone_axe', 'Сечива', 'Събери клони и кремък, изработи брадва и кирка от „Занаят“, после сечи дървета и копай руда.'], ['stew', 'Храна', 'Носиш до три ястия наведнъж. Те вдигат живота и издръжливостта, затова яж преди бой.'], ['house', 'Строеж', 'С чук в раницата строиш извън селищата. Леглото е мястото, където се събуждаш след смърт.'], ['altar_stone', 'Страшилища', 'Занеси дар на свърталище и извикай караконджула, ламята, халата… Не ходи сам.'], ['people', 'Приятели', 'При вход напишете с приятелите си един и същ сървър, после ги покани по име от „Дружина“.']];
export const help = { id: 'help', title: 'Помощ', icon: 'help', cls: 'w-help', build(ctx) { return { el: h('div', { class: 'col scroll' }, h('div', { class: 'two tipsl' }, TIPS.map(([i, t, d]) => h('div', { class: 'hint' }, ico(i), h('div', null, h('b', null, t), h('small', null, d))))), ctx.state.isTouch ? h('div', { class: 'hint' }, ico('hand'), h('div', null, h('b', null, 'На телефон'), h('small', null, 'Плъзни палец вляво, за да ходиш, вдясно, за да гледаш. Задръж предмет или умение, за да го преместиш.'))) : [h('h5', null, 'Клавиши'), h('div', { class: 'keys' }, KEYS.map(([k, d]) => h('p', null, h('kbd', null, k), h('span', null, d))))], h('h5', null, 'Чат'), h('p', { class: 'dim' }, '/с на всички, /д към дружината, /ш Име текст тайно. Жестове: /хоро, /поклон, /махай, /викни, /седни.')), refresh() {} }; } };

// Задължително по лицензите: обобщение на client/assets/**/CREDITS.md
const CREDITS = [
  ['bagpipes', 'Музика', ['Музика: Kevin MacLeod (incompetech.com), CC BY 4.0', '„Long Road Ahead“, „Black Vortex“, „Volatile Reaction“. Записите са прекодирани и изравнени по сила.', 'Останалата музика и всички звуци са създадени за играта.'], [['incompetech.com', 'https://incompetech.com/music/royalty-free/'], ['Лиценз CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/']]],
  ['shield', 'Икони', ['Икони: game-icons.net, CC BY 3.0', 'Автори: %A. Фонът е премахнат, цветовете са променени.'], [['game-icons.net', 'https://game-icons.net'], ['Лиценз CC BY 3.0', 'https://creativecommons.org/licenses/by/3.0/']]],
  ['talk', 'Гласове', ['Глас „Димитър“ (Piper, OHF-Voice), данни CC0. Женските и чудовищните гласове са същият глас, преработен.'], [['Piper voices', 'https://huggingface.co/rhasspy/piper-voices']]],
  ['person', 'Модели и движения', ['Движенията и моделът на скелета: KayKit, Kay Lousberg, CC0. Пренасочени са към телата в играта.', 'Рисуване: three.js, лиценз MIT.'], [['kaylousberg.com', 'https://kaylousberg.com']]],
  ['mountain', 'Карта', ['Релеф: Mapzen / AWS Terrain Tiles. Граница и реки: Natural Earth (обществено достояние).'], [['naturalearthdata.com', 'https://www.naturalearthdata.com']]],
  ['book', 'Шрифт и украса', ['Шрифтът „Мадара“, рамките и шевиците са нарисувани за играта.'], []],
];
export const credits = { id: 'credits', title: 'Авторство', icon: 'scroll', cls: 'w-help', build() { return { el: h('div', { class: 'col scroll' }, CREDITS.map(([i, t, L, A]) => h('div', { class: 'hint' }, ico(i), h('div', null, h('b', null, t), L.map((x) => h('p', null, x.replace('%A', ICON_AUTHORS))), A.length ? h('p', { class: 'links' }, A.map(([n, u]) => h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, n))) : null)))), refresh() {} }; } };
