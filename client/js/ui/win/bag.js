import { CLASSES, RACES, AURAS } from '../../../shared/data/index.js';
import { EQUIP_SLOTS } from '../../../shared/constants.js';
import { armorReduction } from '../../../shared/formulas.js';
import { h, ico, fill, btn } from '../dom.js';
import { invGrid, equipSlot, slotEl } from '../slots.js';
import { coins, itemCard, auraCard } from '../tips.js';
import { item, num, pick, resOf, WEAPON } from '../names.js';
import { preview } from '../preview.js';

export const inventory = {
  id: 'inventory', title: 'Раница', icon: 'bag', cls: 'w-inv', side: 'right',
  build(ctx) {
    const { state, net } = ctx; let q = 'all';
    const F = { all: ['Всичко', 'bag'], gear: ['Снаряжение', 'sword'], use: ['Храна и отвари', 'potion_red'], mat: ['Суровини', 'wood'] };
    const test = (st) => { const t = item(st.item).type; return q === 'all' || (q === 'gear' ? ['weapon', 'armor', 'tool'] : q === 'use' ? ['food', 'potion'] : ['material', 'trophy', 'misc']).includes(t); };
    const g = invGrid(ctx, { filter: test }), gold = h('div', { class: 'gold' }), count = h('small'), tabs = h('div', { class: 'chips' });
    function render() {
      g.render(); const inv = state.me?.inventory || [], n = inv.filter(Boolean).length; fill(gold, coins(state.me?.gold)); fill(count, `${n} от ${inv.length || 40} места`);
      fill(tabs, Object.entries(F).map(([k, [t, ic]]) => h('button', { class: 'chip' + (q === k ? ' on' : ''), title: t, 'aria-label': t, onclick: () => { q = k; render(); } }, ico(ic), h('span', null, t))));
    }
    function sort() { // подреждане с поредица от размени: вид, качество, име
      const rank = { weapon: 0, armor: 1, tool: 2, potion: 3, food: 4, material: 5, trophy: 6, misc: 7 }, inv = state.me.inventory.map((s) => s && { ...s });
      const want = inv.filter(Boolean).sort((a, b) => { const x = item(a.item), y = item(b.item); return (rank[x.type] ?? 9) - (rank[y.type] ?? 9) || (y.quality || 0) - (x.quality || 0) || x.name.localeCompare(y.name, 'bg') || b.qty - a.qty; });
      const moves = []; for (let i = 0; i < want.length; i++) { if (inv[i] === want[i]) continue; const j = inv.indexOf(want[i], i); if (j < 0 || (inv[i] && inv[i].item === inv[j].item)) continue; [inv[i], inv[j]] = [inv[j], inv[i]]; moves.push([j, i]); }
      moves.slice(0, 30).forEach(([from, to], k) => setTimeout(() => net.send({ t: 'moveItem', from, to }), k * 35));
    }
    return { el: h('div', { class: 'col' }, tabs, g.el, h('div', { class: 'foot' }, gold, count, btn('Подреди', sort, 'small', 'swap'))), open: render, refresh(k) { if (k.has('inventory') || k.has('gold') || k.has('equipment') || k.has('level') || k.has('mounted')) render(); } };
  },
};

export const character = {
  id: 'character', title: 'Герой', icon: 'person', cls: 'w-char', side: 'left',
  build(ctx) {
    const { state, tips } = ctx, L = h('div', { class: 'eqcol' }), R = h('div', { class: 'eqcol' }), stage = h('div', { class: 'stage' }), stats = h('div', { class: 'stats' }), head = h('div', { class: 'chead' }), extra = h('div', { class: 'cextra' });
    let pv = null;
    const row = (t, v, tip) => tips.attach(h('p', { class: 'row' }, h('span', null, t), h('b', null, v)), () => tip ? h('div', { class: 'card' }, h('p', null, tip)) : null);
    function render() {
      const m = state.me, c = pick(CLASSES, m.classId) || {}, r = pick(RACES, m.race) || {}, s = m.stats || {}, w = s.weapon || { damage: [0, 0], speed: 2 }, rs = resOf(m.classId);
      fill(head, h('h3', { style: { color: c.color } }, m.name), h('p', null, `${r.name || ''} · ${c.name || ''} · ниво ${m.level}`));
      fill(L, EQUIP_SLOTS.slice(0, 3).map((k) => equipSlot(ctx, k))); fill(R, EQUIP_SLOTS.slice(3).map((k) => equipSlot(ctx, k)));
      fill(stats, h('h4', null, 'Тяло'), row('Живот', `${Math.round(m.hp)} / ${m.maxHp}`), row(rs.name, `${Math.round(m.res)} / ${m.maxRes}`), row('Издръжливост', m.maxStamina, 'За спринт, скок, претъркулване, блок и сеч.'), row('Възстановяване', num(s.hpRegen || 0) + ' /сек', 'Живот в секунда извън бой. Удвоява се край огън и покрив.'),
        h('h4', null, 'Нападение'), row('Сила', num(s.power || 0), 'Усилва всички умения и лечението.'), row('Оръжие', `${w.damage[0]}–${w.damage[1]}`, `${WEAPON[w.kind] || ''}, бързина ${num(w.speed)} сек`), row('Критичен удар', num((s.crit || 0) * 100) + '%'), row('Нанесени щети', num((s.damageDealt || 1) * 100) + '%'),
        h('h4', null, 'Защита'), row('Броня', num(s.armor || 0), `Спира ${num(armorReduction(s.armor || 0, m.level) * 100)}% от физическите щети на враг от твоето ниво.`), row('Понесени щети', num((s.damageTaken || 1) * 100) + '%'), row('Скорост', num((s.speed || 1) * 100) + '%'));
      fill(extra, r.trait ? tips.attach(h('div', { class: 'trait' }, ico(r.icon), h('div', null, h('b', null, r.trait.name), h('small', null, r.trait.desc))), () => null) : null,
        (m.foods || []).map((f) => tips.attach(slotEl({ item: f.item, qty: 1 }, { cls: 'sm' }), () => itemCard(f.item, { me: m }))), (m.auras || []).map((a) => { const d = pick(AURAS, a.aura); return d ? tips.attach(h('span', { class: 'slot sm full', style: { '--q': d.color } }, ico(d.icon, d.color)), () => auraCard(a)) : null; }));
      pv?.set({ classId: m.classId, race: m.race, look: m.look, equip: Object.fromEntries(Object.entries(m.equipment || {}).filter(([, v]) => v).map(([k, v]) => [k, v.item])) });
    }
    return { el: h('div', { class: 'charbody' }, h('div', { class: 'doll' }, L, h('div', { class: 'mid' }, head, stage), R), extra, stats), open() { pv ||= preview(stage); render(); }, close() { pv?.dispose(); pv = null; }, refresh(k) { for (const x of ['equipment', 'stats', 'level', 'maxHp', 'foods', 'auras']) if (k.has(x)) { render(); return; } } };
  },
};
