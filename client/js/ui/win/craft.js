import { RECIPES, PIECES, PROFESSIONS, NPCS } from '../../../shared/data/index.js';
import { STATION_RANGE, PROF_MAX, MAIN_PROFS } from '../../../shared/constants.js';
import { profXpFor } from '../../../shared/formulas.js';
import { h, ico, fill, btn } from '../dom.js';
import { itemIcon, cost } from '../slots.js';
import { itemCard } from '../tips.js';
import { item, STATION, STATION_ICON, countItem, profName, pick, npcCity } from '../names.js';
import { T } from '../../i18n/index.js';

export function nearStation(state, fn) { for (const s of state.structs.values()) if (pick(PIECES, s.piece)?.fn === fn && Math.hypot(s.x - state.pos.x, s.z - state.pos.z) <= STATION_RANGE) return true; return false; }
const canPay = (me, list, n = 1) => (list || []).every((c) => countItem(me, c.item) >= c.qty * n);
const lvl = (me, prof) => me.profs?.[prof]?.level ?? (pick(PROFESSIONS, prof)?.kind === 'craft' ? -1 : 0);

export const crafting = {
  id: 'crafting', title: T('Занаят'), icon: 'anvil', cls: 'w-craft',
  build(ctx) {
    const { state, net, tips } = ctx; let tab = 'all', only = false, text = '', sel = null, qty = 1;
    const tabs = h('div', { class: 'chips wrap' }), list = h('div', { class: 'scroll rows' }), det = h('div', { class: 'detail parch' });
    const find = h('input', { class: 'inp', type: 'search', placeholder: T('Търси рецепта…'), 'aria-label': T('Търси рецепта'), oninput: () => { text = find.value.toLowerCase(); render(); } });
    const chk = h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { only = e.target.checked; render(); } }), T('Само възможните'));
    const known = (r) => !r.prof || lvl(state.me, r.prof) >= 0;
    const why = (r) => !known(r) ? T('Първо научи занаята „{name}“', { name: profName(r.prof) }) : r.prof && lvl(state.me, r.prof) < r.profLevel ? T('Нужно е умение {profLevel} ({name})', { profLevel: r.profLevel, name: profName(r.prof) }) : r.level > state.me.level ? T('Нужно е ниво {level}', { level: r.level }) : r.station && !nearStation(state, r.station) ? T('Застани до: {station}', { station: STATION[r.station] }) : !canPay(state.me, r.cost) ? T('Не ти стигат суровините') : '';
    function render() {
      const me = state.me; if (!me) return; const tabsL = [['all', T('Всички'), 'gear'], ['hand', T('На ръка'), 'hand'], ...Object.keys(STATION).map((k) => [k, STATION[k], STATION_ICON[k]])];
      fill(tabs, tabsL.map(([k, t, ic]) => h('button', { class: 'chip' + (tab === k ? ' on' : '') + (STATION[k] && nearStation(state, k) ? ' lit' : ''), title: t, 'aria-label': t, onclick: () => { tab = k; render(); } }, ico(ic), h('span', null, t))));
      const rs = Object.values(RECIPES).filter((r) => (tab === 'all' || (tab === 'hand' ? !r.station : r.station === tab)) && (!text || item(r.out.item).name.toLowerCase().includes(text)) && (!only || !why(r)));
      const grp = new Map(); for (const r of rs) { const k = r.prof || ''; if (!grp.has(k)) grp.set(k, []); grp.get(k).push(r); }
      const order = [...grp.keys()].sort((a, b) => (lvl(me, b) >= 0) - (lvl(me, a) >= 0)); if (!sel || !rs.includes(sel)) sel = rs[0] || null;
      fill(list, order.map((k) => [h('h4', { class: 'grp' }, k ? `${profName(k)}${lvl(me, k) >= 0 ? ` · ${lvl(me, k)}` : T(' · неизучен')}` : T('Познато на всеки')), grp.get(k).sort((a, b) => (a.profLevel || 0) - (b.profLevel || 0)).map((r) => { const d = item(r.out.item), w = why(r); return h('button', { class: 'rowb' + (r === sel ? ' on' : '') + (w ? ' off' : ''), onclick: () => { sel = r; qty = 1; render(); } }, h('span', { class: 'slot sm full q' + (d.quality || 0) }, itemIcon(d.id)), h('span', { class: 'nm' }, d.name + (r.out.qty > 1 ? ` ×${r.out.qty}` : '')), r.profLevel ? h('em', null, r.profLevel) : null, w ? null : ico('check', null, 'okmark')); })]), rs.length ? null : h('p', { class: 'empty' }, T('Няма рецепти за това търсене.')));
      detail();
    }
    function detail() {
      if (!sel) { fill(det, h('p', { class: 'empty' }, T('Избери рецепта отляво.'))); return; } const r = sel, d = item(r.out.item), w = why(r), max = Math.max(1, Math.min(50, ...r.cost.map((c) => Math.floor(countItem(state.me, c.item) / c.qty)))); qty = Math.min(qty, max);
      const c = cost(r.cost, state.me, countItem, qty); for (const e of c.children) tips.attach(e, () => itemCard(e._item, { me: state.me, compare: false }));
      const make = btn(qty > 1 ? T('Изработи {qty}', { qty }) : T('Изработи'), () => { net.send({ t: 'craft', recipe: r.id, qty }); ctx.sfx('craft'); }, 'gold', 'hammer'); make.disabled = !!w;
      const step = (n) => () => { qty = Math.max(1, Math.min(max, qty + n)); detail(); };
      fill(det, itemCard(d.id, { me: state.me, qty: r.out.qty }), h('h5', null, r.station ? T('{station}: нужни са', { station: STATION[r.station] }) : T('Нужни са')), c, w ? h('p', { class: 'why' }, w) : r.prof ? h('p', { class: 'dim' }, T('+{xp} опит в {name}', { xp: r.xp || 0, name: profName(r.prof).toLowerCase() })) : null, h('div', { class: 'buy' }, h('button', { class: 'ib', onclick: step(-1), 'aria-label': T('По-малко') }, h('b', null, '–')), h('b', { class: 'n' }, qty), h('button', { class: 'ib', onclick: step(1), 'aria-label': T('Повече') }, ico('plus')), make));
    }
    return { el: h('div', { class: 'split' }, h('div', { class: 'col' }, tabs, h('div', { class: 'tools' }, find, chk), list), det), open(o) { if (o?.station) tab = o.station; else { const s = Object.keys(STATION).find((k) => nearStation(state, k)); tab = s || 'all'; } render(); }, refresh(k) { if (k.has('inventory') || k.has('profs') || k.has('level')) render(); } };
  },
};

const CAT = { structure: [T('Градеж'), 'wall'], station: [T('Работни места'), 'anvil'], furniture: [T('Покъщнина'), 'table'], defense: [T('Отбрана'), 'fence'] };
export const build = {
  id: 'build', title: T('Строеж'), icon: 'house', cls: 'w-build',
  build(ctx) {
    const { state, actions } = ctx; let cat = 'structure', sel = null; const tabs = h('div', { class: 'chips' }), fix = h('div'), grid = h('div', { class: 'scroll pieces' }), det = h('div', { class: 'detail parch' });
    const hammer = () => (state.me.inventory || []).some((s) => s && item(s.item).tool?.kind === 'hammer');
    const why = (p) => !hammer() ? T('Нужен ти е чук за строеж в раницата') : (p.level || 1) > state.me.level ? T('Нужно е ниво {level}', { level: p.level }) : !canPay(state.me, p.cost) ? T('Не ти стигат суровините') : '';
    const FN = new Set(['door', 'bed', 'chest']), broken = () => { let b = null, bd = 6; for (const s of state.structs.values()) { const p = pick(PIECES, s.piece), d = Math.hypot(s.x - state.pos.x, s.z - state.pos.z); if (p && s.hp < p.hp && !FN.has(p.fn) && d < bd) { b = s; bd = d; } } return b; };
    const start = (p) => { ctx.close('build'); actions.startBuild(p.id); };
    function render() {
      if (!state.me) return; fill(tabs, Object.entries(CAT).map(([k, [t, ic]]) => h('button', { class: 'chip' + (k === cat ? ' on' : ''), title: t, 'aria-label': t, onclick: () => { cat = k; sel = null; render(); } }, ico(ic), h('span', null, t))));
      const ps = Object.values(PIECES).filter((p) => p.category === cat); if (!sel || sel.category !== cat) sel = ps[0];
      fill(grid, ps.map((p) => h('button', { class: 'piece m-' + p.material + (p === sel ? ' on' : '') + (why(p) ? ' off' : ''), onclick: () => { sel = p; render(); }, ondblclick: () => { if (!why(p)) start(p); } }, ico(p.icon), h('span', null, p.name))));
      const br = hammer() && broken(); fill(fix, br ? btn(T('Поправи: {name} ({hp}/{hp2})', { name: pick(PIECES, br.piece).name, hp: Math.round(br.hp), hp2: pick(PIECES, br.piece).hp }), () => { ctx.net.send({ t: 'useStruct', id: br.id }); setTimeout(render, 400); }, 'small', 'hammer') : null);
      if (!sel) { fill(det, h('p', { class: 'empty' }, T('Няма части в този раздел.'))); return; } const w = why(sel), go = btn(T('Построй'), () => start(sel), 'gold', 'hammer'); go.disabled = !!w;
      fill(det, h('h4', null, sel.name), h('p', { class: 'lore' }, sel.desc), h('p', { class: 'dim' }, T('Здравина {hp} · {material}', { hp: sel.hp, material: { wood: T('дърво'), stone: T('камък'), iron: T('желязо') }[sel.material] || '' })), cost(sel.cost, state.me, countItem), w ? h('p', { class: 'why' }, w) : h('p', { class: 'dim' }, state.isTouch ? T('Завърти камерата, за да посочиш мястото.') : T('Ляв бутон поставя, R върти, Delete събаря, Esc отказва.')), go);
    }
    return { el: h('div', { class: 'split' }, h('div', { class: 'col' }, tabs, grid, fix), det), open: render, refresh(k) { if (k.has('inventory') || k.has('profs')) render(); } };
  },
};

export const professions = {
  id: 'professions', title: T('Занаяти и умения на ръцете'), icon: 'sickle', cls: 'w-prof',
  build(ctx) {
    const { state, net } = ctx, el = h('div', { class: 'scroll profs' });
    const teacher = (id) => Object.values(NPCS).filter((n) => n.trains?.includes(id)).map((n) => ({ n, c: npcCity(n.id) })).sort((a, b) => (a.c?.level || 0) - (b.c?.level || 0))[0];
    function card(p) {
      const has = state.me.profs?.[p.id], L = has?.level ?? 0, need = profXpFor(L), known = has || p.kind !== 'craft', t = !known && teacher(p.id), n = Object.values(RECIPES).filter((r) => r.prof === p.id);
      return h('div', { class: 'prof' + (known ? '' : ' off') }, h('span', { class: 'slot big' }, ico(p.icon)), h('div', { class: 'pb' }, h('div', { class: 'row' }, h('b', null, p.name), h('em', null, known ? `${L} / ${PROF_MAX}` : T('неизучен'))), known ? h('div', { class: 'bar xp' }, h('i', { style: { '--v': L >= PROF_MAX ? 1 : Math.min(1, (has?.xp || 0) / need).toFixed(3) } }), h('span', null, L >= PROF_MAX ? T('Майстор') : `${Math.floor(has?.xp || 0)} / ${need}`)) : null, h('small', null, p.desc), t ? h('small', { class: 'warn' }, T('Учи: {name}, {name2}', { name: t.n.name, name2: t.c?.name || '' })) : null,
        known && n.length ? h('div', { class: 'acts' }, h('button', { class: 'btn small', onclick: () => ctx.open('crafting') }, T('Рецепти ({n}/{n2})', { n: n.filter((r) => r.profLevel <= L).length, n2: n.length })), p.kind === 'craft' ? h('button', { class: 'btn small red', onclick: () => ctx.confirm(T('Да забравиш „{name}“? Целият натрупан опит се губи.', { name: p.name }), () => net.send({ t: 'forgetProf', prof: p.id }), T('Забрави')) }, T('Забрави')) : null) : null));
    }
    function render() { if (!state.me) return; const all = Object.values(PROFESSIONS), c = all.filter((p) => p.kind === 'craft'), k = c.filter((p) => state.me.profs?.[p.id]).length; fill(el, h('h3', null, T('Занаяти · {n} от {MAIN_PROFS}', { n: k, MAIN_PROFS })), h('div', { class: 'two' }, c.sort((a, b) => !!state.me.profs?.[b.id] - !!state.me.profs?.[a.id]).map(card)), h('h3', null, T('Събиране')), h('div', { class: 'two' }, all.filter((p) => p.kind === 'gather').map(card)), h('h3', null, T('За всеки дом')), h('div', { class: 'two' }, all.filter((p) => p.kind === 'common').map(card))); }
    return { el, open: render, refresh(k) { if (k.has('profs')) render(); } };
  },
};
