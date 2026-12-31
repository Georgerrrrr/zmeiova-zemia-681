import { MAX_LEVEL } from '../../../shared/constants.js';
import { POIS } from '../../../shared/geo.js';
import { ITEMS, MOBS, QUESTS } from '../../../shared/data/index.js';
import { h, ico, fill, btn } from '../dom.js';
import { itemSlot, nameEl } from '../gear.js';
import { T, LANG } from '../../i18n/index.js';
import { litse } from '../zmeyche.js';
import { DUNGEON_LIST } from '../../../shared/dungeons.js';

const cities = Object.values(POIS).filter((p) => p.kind === 'city').sort((a, b) => a.level - b.level);
const altars = Object.values(POIS).filter((p) => p.boss).sort((a, b) => MOBS[a.boss].level[0] - MOBS[b.boss].level[0]);
const chiefs = Object.values(MOBS).filter((m) => !m.boss && m.elite && m.count === 1).sort((a, b) => a.level[0] - b.level[0]);
const places = Object.values(POIS).filter((p) => p.kind !== 'city' && !p.boss).sort((a, b) => (a.level || 0) - (b.level || 0));

/** Админски панел за проба (F8). Сървърът приема командите само от домакина и в играта сам. */
const TSVETOVE = [T('Червено'), T('Зелено'), T('Синьо'), T('Златно'), T('Виолетово'), T('Снежно')];
export const admin = {
  id: 'admin', title: T('Админ панел'), icon: 'gear', cls: 'w-admin',
  build(ctx) {
    const { state, net } = ctx, send = (op, o) => net.send({ t: 'admin', op, ...o }), el = h('div', { class: 'col scroll' });
    const go = (op, o) => { send(op, o); ctx.close('admin'); }, tile = (name, sub, fn, ...extra) => h('div', { class: 'rowb adm' }, h('span', { class: 'nm' }, name, h('small', null, sub)), extra, btn(T('Отиди'), fn, 'small gold', 'map'));
    const found = h('div', { class: 'rows' }), find = h('input', { class: 'inp', placeholder: T('Търси предмет'), 'aria-label': T('Търси предмет'), oninput: items }), hero = h('div', { class: 'col' }), qs = h('div', { class: 'rows' }), zm = h('div', { class: 'col' });
    function items() {
      const q = find.value.trim().toLowerCase(), l = q.length < 2 ? [] : Object.values(ITEMS).filter((i) => i.name.toLowerCase().includes(q)).sort((a, b) => (b.quality || 0) - (a.quality || 0) || (b.level || 0) - (a.level || 0)).slice(0, 12);
      fill(found, l.map((i) => h('div', { class: 'rowb adm' }, itemSlot(i.id, { me: state.me }), h('span', { class: 'nm' }, nameEl(i.id), h('small', null, T('Ниво {level}', { level: i.level || 1 }))), btn('+1', () => send('item', { item: i.id, qty: 1 }), 'small'), i.stack > 1 ? btn('+20', () => send('item', { item: i.id, qty: 20 }), 'small') : null)));
    }
    function render() {
      const me = state.me, lv = h('select', { class: 'inp', 'aria-label': T('Ниво'), onchange: (e) => send('level', { level: +e.target.value }) }, Array.from({ length: MAX_LEVEL }, (_, i) => h('option', { value: i + 1, selected: me.level === i + 1 }, T('Ниво {level}', { level: i + 1 }))));
      fill(hero, btn(T('Максимален герой: ниво {level} и най-силните предмети', { level: MAX_LEVEL }), () => send('max'), 'gold big', 'star'),
        h('div', { class: 'admg' }, lv, btn(T('Най-силни предмети за нивото'), () => send('gear'), 'small', 'shield'), btn(T('Всички занаяти до 100'), () => send('profs'), 'small', 'anvil'), btn(T('+1000 злато'), () => send('gold'), 'small', 'coin'), btn(T('Излекувай / съживи'), () => send('heal'), 'small', 'heart'), btn(T('Убий целта'), () => send('kill'), 'small', 'sword'), btn(T('Открий цялата карта'), () => send('reveal'), 'small', 'map')),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!me.god, onchange: (e) => send('god', { on: e.target.checked }) }), T('Безсмъртие: нищо не те наранява')),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!me.fly, onchange: (e) => { send('fly', { on: e.target.checked }); ctx.close('admin'); } }), T('Летене: напред по погледа, интервал нагоре, X надолу, Shift по-бързо')),
        h('div', { class: 'admg' }, ...[7, 20, 50].map((n) => btn(T('Пусни {n} пробни играчи', { n }), () => { send('bots', { n }); ctx.close('admin'); }, 'small', 'people')), btn(T('Махни пробните играчи'), () => send('bots', { n: 0 }), 'small')));
      const act = me.quests?.active || []; fill(qs, act.length ? act.map((a) => h('div', { class: 'rowb adm' }, h('span', { class: 'nm' }, QUESTS[a.id]?.name || a.id), a.ready ? h('small', { class: 'good' }, T('Готово')) : btn(T('Изпълни'), () => send('quest', { id: a.id }), 'small'))) : h('p', { class: 'dim' }, T('Нямаш приети поръки.')));
    }
    /** „Змейче“: проба на растежа и ездата само за собствения герой; в официалния свят го няма. */
    function zmeyR() {
      if (state.official) return fill(zm); const z = state.me.zmeyche, zs = (what, o) => send('zmey', { what, ...o });
      const paint = (what) => h('div', { class: 'admg' }, TSVETOVE.map((n, i) => { const f = () => zs(what, { tint: i }), b = btn(n, z ? () => ctx.confirm(T('Да смениш ли цвета на змейчето? Истинският му цвят се пази.'), f) : f, 'small'), l = litse(i, z?.stage ?? 1); l.style.cssText = 'width:26px;height:26px'; b.prepend(l); return b; }));
      fill(zm, h('h5', null, T('Змейче')), z ? [
        h('p', { class: 'dim' }, z.proba ? z.proba.dar ? T('Проба: ден {n}. Това змейче е само за проба.', { n: z.days }) : T('Проба: ден {n}. Истинските дни са {n2} и се пазят.', { n: z.days, n2: z.proba.days }) : T('Истинските му дни: {n}.', { n: z.days })),
        h('div', { class: 'admg' }, btn(T('Един ден напред'), () => zs('den'), 'small'), btn(T('Порасни до край'), () => zs('golyam'), 'small gold'), btn(T('Върни на бебе'), () => zs('bebe'), 'small'), btn(T('Качи се'), () => { zs('kachi'); ctx.close('admin'); }, 'small gold'),
          z.proba ? btn(T('Махни пробата'), () => (z.proba.dar ? ctx.confirm(T('Да си отиде ли пробното змейче?'), () => zs('istina')) : zs('istina')), 'small') : null), paint('tsvyat')] : [h('p', { class: 'dim' }, T('Нямаш змейче. Избери цвят и ще го получиш за проба.')), paint('dai')]);
    }
    const lvl = (n) => T('Ниво {level}', { level: n });
    fill(el, hero, zm, h('h5', null, T('Босове')), h('div', { class: 'admt' }, altars.map((p) => tile(MOBS[p.boss].name, `${p.name} · ${lvl(MOBS[p.boss].level[1])}`, () => go('tp', { poi: p.id }), btn(T('Призови'), () => go('summon', { poi: p.id }), 'small red'))), chiefs.map((m) => tile(m.name, lvl(m.level[1]), () => go('tpMob', { mob: m.id })))),
      h('h5', null, T('Подземия')), h('div', { class: 'admt' }, DUNGEON_LIST.map((d) => tile(LANG === 'en' ? d.en : d.name, T('нива {level}–{level2}', { level: d.level[0], level2: d.level[1] }), () => go('tpDungeon', { id: d.id, in: true }), d.bosses.map((b, i) => btn(T('Бос {n}', { n: i + 1 }), () => go('tpDungeon', { id: d.id, boss: i }), 'small red'))))),
      h('h5', null, T('Градове')), h('div', { class: 'admt' }, cities.map((p) => tile(p.name, `${p.modern || ''} · ${lvl(p.level)}`, () => go('tp', { poi: p.id })))),
      h('h5', null, T('Други места')), h('div', { class: 'admt' }, places.map((p) => tile(p.name, p.modern || '', () => go('tp', { poi: p.id })))),
      h('h5', null, T('Предмети')), find, found, h('h5', null, T('Поръки')), qs);
    return { el, open() { render(); zmeyR(); }, refresh(k) { if (k.has('zmeyche') || k.has('all')) zmeyR(); if (k.has('level') || k.has('god') || k.has('fly') || k.has('quests') || k.has('all')) render(); } };
  },
};
