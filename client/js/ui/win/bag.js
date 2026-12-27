import { CLASSES, RACES, AURAS } from '../../../shared/data/index.js';
import { EQUIP_SLOTS } from '../../../shared/constants.js';
import { armorReduction } from '../../../shared/formulas.js';
import { h, ico, fill, btn } from '../dom.js';
import { invGrid, equipSlot, slotEl, bagStrip } from '../slots.js';
import { coins, itemCard, auraCard } from '../tips.js';
import { item, num, pick, resOf, WEAPON } from '../names.js';
import { preview, wornOf } from '../preview.js';
import { T, LANG } from '../../i18n/index.js';

export const inventory = {
  id: 'inventory', title: T('Раница'), icon: 'bag', cls: 'w-inv', side: 'right',
  build(ctx) {
    const { state, net } = ctx; let q = 'all';
    const F = { all: [T('Всичко'), 'bag'], gear: [T('Снаряжение'), 'sword'], use: [T('Храна и отвари'), 'potion_red'], mat: [T('Суровини'), 'wood'] };
    const test = (st) => { const t = item(st.item).type; return q === 'all' || (q === 'gear' ? ['weapon', 'armor', 'tool'] : q === 'use' ? ['food', 'potion'] : ['material', 'trophy', 'misc', 'bag']).includes(t); };
    const g = invGrid(ctx, { filter: test }), bags = bagStrip(ctx, g.el), gold = h('div', { class: 'gold' }), count = h('small'), tabs = h('div', { class: 'chips' });
    function render() {
      g.render(); bags.render(); const inv = state.me?.inventory || [], n = inv.filter(Boolean).length; fill(gold, coins(state.me?.gold)); fill(count, T('{n} от {n2} места', { n, n2: inv.length }));
      fill(tabs, Object.entries(F).map(([k, [t, ic]]) => h('button', { class: 'chip' + (q === k ? ' on' : ''), title: t, 'aria-label': t, onclick: () => { q = k; render(); } }, ico(ic), h('span', null, t))));
    }
    function sort() { // подреждане с поредица от размени: вид, качество, име
      const rank = { weapon: 0, armor: 1, tool: 2, potion: 3, food: 4, material: 5, trophy: 6, bag: 7, misc: 8 }, inv = state.me.inventory.map((s) => s && { ...s });
      const want = inv.filter(Boolean).sort((a, b) => { const x = item(a.item), y = item(b.item); return (rank[x.type] ?? 9) - (rank[y.type] ?? 9) || (y.quality || 0) - (x.quality || 0) || x.name.localeCompare(y.name, LANG) || b.qty - a.qty; });
      const moves = []; for (let i = 0; i < want.length; i++) { if (inv[i] === want[i]) continue; const j = inv.indexOf(want[i], i); if (j < 0 || (inv[i] && inv[i].item === inv[j].item)) continue; [inv[i], inv[j]] = [inv[j], inv[i]]; moves.push([j, i]); }
      moves.slice(0, 60).forEach(([from, to], k) => setTimeout(() => net.send({ t: 'moveItem', from, to }), k * 35));
    }
    return { el: h('div', { class: 'col' }, tabs, h('div', { class: 'baghead' }, h('h5', null, T('Чанти')), bags.el), h('div', { class: 'scroll invsc' }, g.el), h('div', { class: 'foot' }, gold, count, btn(T('Подреди'), sort, 'small', 'swap'))), open: render, refresh(k) { if (k.has('inventory') || k.has('bags') || k.has('gold') || k.has('equipment') || k.has('level') || k.has('mounted')) render(); } };
  },
};

export const character = {
  id: 'character', title: T('Герой'), icon: 'person', cls: 'w-char', side: 'left',
  build(ctx) {
    const { state, tips } = ctx, L = h('div', { class: 'eqcol' }), R = h('div', { class: 'eqcol' }), stage = h('div', { class: 'stage' }), stats = h('div', { class: 'stats' }), head = h('div', { class: 'chead' }), extra = h('div', { class: 'cextra' });
    let pv = null;
    const row = (t, v, tip) => tips.attach(h('p', { class: 'row' }, h('span', null, t), h('b', null, v)), () => tip ? h('div', { class: 'card' }, h('p', null, tip)) : null);
    function render() {
      const m = state.me, c = pick(CLASSES, m.classId) || {}, r = pick(RACES, m.race) || {}, s = m.stats || {}, w = s.weapon || { damage: [0, 0], speed: 2 }, rs = resOf(m.classId);
      fill(head, h('h3', { style: { color: c.color } }, m.name), h('p', null, T('{name} · {name2} · ниво {level}', { name: r.name || '', name2: c.name || '', level: m.level })));
      fill(L, EQUIP_SLOTS.slice(0, 3).map((k) => equipSlot(ctx, k))); fill(R, EQUIP_SLOTS.slice(3).map((k) => equipSlot(ctx, k)));
      fill(stats, h('h4', null, T('Тяло')), row(T('Живот'), `${Math.round(m.hp)} / ${m.maxHp}`), row(rs.name, `${Math.round(m.res)} / ${m.maxRes}`), row(T('Издръжливост'), m.maxStamina, T('За спринт, скок, претъркулване и сеч.')), row(T('Възстановяване'), num(s.hpRegen || 0) + T(' /сек'), T('Живот в секунда извън бой. Удвоява се, когато си отпочинал край огън.')),
        h('h4', null, T('Нападение')), row(T('Сила'), num(s.power || 0), T('Усилва всички умения и лечението.')), row(T('Оръжие'), `${w.damage[0]}–${w.damage[1]}`, T('{kind}, бързина {speed} сек', { kind: WEAPON[w.kind] || '', speed: num(w.speed) })), row(T('Критичен удар'), num((s.crit || 0) * 100) + '%'), row(T('Нанесени щети'), num((s.damageDealt || 1) * 100) + '%'),
        h('h4', null, T('Защита')), row(T('Броня'), num(s.armor || 0), T('Спира {level}% от физическите щети на враг от твоето ниво.', { level: num(armorReduction(s.armor || 0, m.level) * 100) })), row(T('Блок'), num((s.block || 0) * 100) + '%', T('Шанс да поемеш удар отпред: минават половината щети, а с щит само 30%. Става само. Откъде идва: „Умения“, раздел „Пасивни“.')), row(T('Париране'), num((s.parry || 0) * 100) + '%', T('Шанс да отбиеш с оръжието удар отпред, без никаква щета.')), row(T('Понесени щети'), num((s.damageTaken || 1) * 100) + '%'), row(T('Скорост'), num((s.speed || 1) * 100) + '%'), row(T('Снаряжение'), (m.gear ?? 100) + '%', T('Износва се от удари и когато паднеш в битка. На нула дава с 20% по-малко. Всеки търговец го поправя.')));
      fill(extra, r.trait ? tips.attach(h('div', { class: 'trait' }, ico(r.icon), h('div', null, h('b', null, r.trait.name), h('small', null, r.trait.desc))), () => null) : null,
        (m.foods || []).map((f) => tips.attach(slotEl({ item: f.item, qty: 1 }, { cls: 'sm' }), () => itemCard(f.item, { me: m }))), (m.auras || []).map((a) => { const d = pick(AURAS, a.aura); return d ? tips.attach(h('span', { class: 'slot sm full', style: { '--q': d.color } }, ico(d.icon, d.color)), () => auraCard(a)) : null; }));
      pv?.set({ classId: m.classId, race: m.race, look: m.look, equip: wornOf(m.equipment) });
    }
    return { el: h('div', { class: 'charbody' }, h('div', { class: 'doll' }, L, h('div', { class: 'mid' }, head, stage), R), extra, stats), open() { pv ||= preview(stage); render(); }, close() { pv?.dispose(); pv = null; }, refresh(k) { for (const x of ['equipment', 'gear', 'stats', 'level', 'maxHp', 'foods', 'auras']) if (k.has(x)) { render(); return; } } };
  },
};
