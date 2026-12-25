// „Преглед“: Ctrl + клик върху предмет показва героя, облечен с него. „Огледай“: какво носи и какво може друг играч.
import { CLASSES, RACES } from '../../../shared/data/index.js';
import { EQUIP_SLOTS } from '../../../shared/constants.js';
import { armorReduction } from '../../../shared/formulas.js';
import { h, ico, fill, btn } from '../dom.js';
import { slotEl } from '../slots.js';
import { itemCard } from '../tips.js';
import { item, num, pick, resOf, SLOT, SLOT_ICON } from '../names.js';
import { better, canWear, quality, upMark } from '../gear.js';
import { preview, wornOf } from '../preview.js';
import { T } from '../../i18n/index.js';

export const look = {
  id: 'look', title: T('Преглед'), icon: 'eye', cls: 'w-look', hidden: true, float: true, over: true,
  build(ctx) {
    const { state } = ctx, stage = h('div', { class: 'stage' }), info = h('div', { class: 'lookinfo scroll' }); let id = null, pv = null, side = null;
    const drop = () => { pv?.dispose(); pv = null; side = null; };
    function render() {
      const m = state.me; if (!m || !id) return; const d = item(id), at = m.inventory?.findIndex((s) => s?.item === id) ?? -1, worn = m.equipment?.[d.slot]?.item === id; stage.className = `stage lookst q${quality(id)}`;
      if (d.slot) {
        const back = d.slot === 'cape'; if (pv && side !== back) drop(); if (!pv) { stage.textContent = ''; pv = preview(stage, { spin: 0.55, turn: back ? Math.PI * 0.8 : 0 }); side = back; }
        stage.classList.toggle('ready', pv.live); pv.set({ classId: m.classId, race: m.race, look: m.look, equip: { ...wornOf(m.equipment), [d.slot]: id } });
      } else { drop(); fill(stage, h('div', { class: 'bigico' }, ico(d.icon, d.color))); }
      fill(info, itemCard(id, { me: m, hint: false }), worn ? h('p', { class: 'dim' }, T('Носиш го в момента.')) : better(m, id) ? h('p', { class: 'good upline' }, upMark(), T('По-добър от носения')) : null,
        h('div', { class: 'acts' }, at >= 0 && canWear(m, id) && !worn ? btn(T('Облечи'), () => { const i = state.me.inventory.findIndex((s) => s?.item === id); if (i >= 0) ctx.useInv(i, state.me.inventory[i]); }, 'small gold', SLOT_ICON[d.slot]) : null, btn(T('Покажи в чата'), () => ctx.chatItem(id), 'small', 'talk')));
    }
    return { el: h('div', { class: 'lookb' }, stage, info), open(o) { if (o?.item) id = o.item; render(); }, close() { drop(); id = null; }, refresh(k) { if (k.has('equipment') || k.has('inventory') || k.has('level')) render(); } };
  },
};

export const inspect = {
  id: 'inspect', title: T('Оглед'), icon: 'person', cls: 'w-char w-insp', side: 'left', hidden: true,
  build(ctx) {
    const { state, tips } = ctx, L = h('div', { class: 'eqcol' }), R = h('div', { class: 'eqcol' }), stage = h('div', { class: 'stage' }), stats = h('div', { class: 'stats' }), head = h('div', { class: 'chead' }), trait = h('div', { class: 'cextra' }); let D = null, pv = null;
    const row = (t, v) => h('p', { class: 'row' }, h('span', null, t), h('b', null, v)), pct = (v) => num((+v || 0) * 100) + '%', nn = (v) => num(+v || 0);
    const cell = (k) => { const id = D.equipment?.[k]?.item, n = slotEl(id && { item: id, qty: 1 }, { ghost: SLOT_ICON[k], empty: SLOT[k], cls: 'eq' }); return tips.attach(n, () => id ? itemCard(id, { me: state.me }) : h('div', { class: 'card' }, h('h4', null, SLOT[k]), h('p', { class: 'dim' }, T('Празно')))); };
    function render() {
      if (!D) return; const c = pick(CLASSES, D.classId) || {}, r = pick(RACES, D.race) || {}, s = D.stats || {}, lv = +D.level || 1;
      fill(head, h('h3', { style: { color: c.color } }, String(D.name ?? '')), h('p', null, T('{name} · {name2} · ниво {level}', { name: r.name || '', name2: c.name || '', level: lv })));
      fill(L, EQUIP_SLOTS.slice(0, 3).map(cell)); fill(R, EQUIP_SLOTS.slice(3).map(cell));
      fill(stats, h('h4', null, T('Тяло')), row(T('Живот'), nn(D.maxHp)), row(resOf(D.classId).name, nn(D.maxRes)), row(T('Скорост'), pct(s.speed ?? 1)), h('h4', null, T('Нападение')), row(T('Сила'), nn(s.power)), row(T('Критичен удар'), pct(s.crit)),
        h('h4', null, T('Защита')), row(T('Броня'), nn(s.armor)), row(T('Спира от удара'), pct(armorReduction(+s.armor || 0, lv))), row(T('Блок'), pct(s.block)), row(T('Париране'), pct(s.parry)));
      fill(trait, r.trait ? h('div', { class: 'trait' }, ico(r.icon), h('div', null, h('b', null, r.trait.name), h('small', null, r.trait.desc))) : null);
      pv?.set({ classId: D.classId, race: D.race, look: D.look || {}, equip: wornOf(D.equipment) });
    }
    return { el: h('div', { class: 'charbody' }, h('div', { class: 'doll' }, L, h('div', { class: 'mid' }, head, stage), R), trait, stats), open(o) { if (o) D = o; pv ||= preview(stage); render(); }, close() { pv?.dispose(); pv = null; D = null; }, refresh() {} };
  },
};
