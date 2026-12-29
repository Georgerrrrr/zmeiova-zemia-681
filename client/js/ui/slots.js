// Клетки за предмети и умения: общи за раница, герой, сандък, търговец и лента.
import { spellIcon } from './spellart.js';
import { ABILITIES } from '../../shared/data/index.js';
import { QUALITY, slotsOf } from '../../shared/constants.js';
import { h, ico, fill } from './dom.js';
import { item, pick, SLOT_ICON, SLOT } from './names.js';
import { itemCard, abilityCard } from './tips.js';
import { better, quality, upMark, itemSlot } from './gear.js';
import { T } from '../i18n/index.js';

export const itemIcon = (id) => { const d = item(id); return ico(d.icon, d.color); };
export function slotEl(st, o = {}) {
  const d = st && item(st.item), el = h(o.tag || 'button', { type: o.tag ? null : 'button', class: 'slot' + (o.cls ? ' ' + o.cls : ''), 'aria-label': d ? d.name + (st.qty > 1 ? ` ×${st.qty}` : '') : o.empty || T('Празно') });
  if (d) { el.style.setProperty('--q', (QUALITY[d.quality || 0] || QUALITY[0]).color); el.classList.add('full', 'q' + quality(st.item)); el._item = st.item; el.append(itemIcon(st.item)); if (d.type === 'food' || d.type === 'potion') { el.classList.add(d.type === 'food' ? 'eat' : 'drink'); el.append(h('span', { class: 'usem', 'aria-hidden': 'true' }, ico(d.type === 'food' ? 'bread' : 'potion_red'))); } if (o.me && better(o.me, st.item)) { el.append(upMark()); el.setAttribute('aria-label', `${el.getAttribute('aria-label')}, ${T('По-добър от носения')}`); } if (st.qty > 1) el.append(h('b', { class: 'qty' }, st.qty)); } else if (o.ghost) el.append(ico(o.ghost, null, 'faint'));
  return el;
}
export const ghostOf = (id) => itemSlot(id);
export const cost = (list, me, count, mul = 1) => h('div', { class: 'cost' }, (list || []).map((c) => { const have = count(me, c.item), need = c.qty * mul; const e = h('span', { class: have >= need ? 'ok' : 'no' }, itemIcon(c.item), h('b', null, `${have}/${need}`), h('small', { class: 'qc' + quality(c.item) }, item(c.item).name)); e._item = c.item; return e; }));

/** Мрежа с раницата на играча. extra(i, st) → [[надпис, fn]] допълнителни действия; quick(i, st) → бързо действие (десен бутон/двоен клик). */
export function invGrid(ctx, { extra, quick, filter } = {}) {
  const { state, net, tips, dnd } = ctx, el = h('div', { class: 'grid inv' });
  const use = (i, st) => ctx.useInv(i, st);
  function actions(i, st) {
    const d = item(st.item), out = extra ? extra(i, st) || [] : [];
    if (d.type === 'bag') out.push([T('Сложи чантата'), () => use(i, st)]); else if (d.slot) out.push([T('Облечи'), () => use(i, st)]); else if (d.type === 'food') out.push([T('Изяж'), () => use(i, st)]); else if (d.type === 'potion') out.push([T('Изпий'), () => use(i, st)]); else if (st.item === 'saddle_horse') out.push([state.me.mounted ? T('Слез') : T('Яхни'), () => use(i, st)]);
    if (d.type === 'food' || d.type === 'potion') out.push([T('В лентата'), () => ctx.toBar('item:' + st.item)]);
    if (st.qty > 1) out.push([T('Раздели'), () => split(i, st)]);
    out.push([T('Хвърли'), () => ctx.dropItem(i, st)]); return out;
  }
  function split(i, st) { const to = state.me.inventory.findIndex((s) => !s); if (to < 0) return ctx.toast(T('Раницата е пълна.'), 'error'); ctx.askQty(T('Раздели: {name}', { name: item(st.item).name }), st.qty - 1, Math.floor(st.qty / 2), (qty) => net.send({ t: 'moveItem', from: i, to, qty })); }
  function menu(node, i, st) { tips.show(node, h('div', null, itemCard(st.item, { me: state.me, qty: st.qty }), h('div', { class: 'acts' }, actions(i, st).map(([t, fn]) => h('button', { class: 'btn small', onclick: () => { tips.hide(); fn(); } }, t)))), true); }
  function render() {
    const inv = state.me?.inventory || [], out = [];
    for (let i = 0; i < inv.length; i++) {
      const st = inv[i], n = slotEl(st, { me: state.me }); n._ownTap = true;
      if (st) {
        if (filter && !filter(st, i)) n.classList.add('off');
        tips.attach(n, () => itemCard(st.item, { me: state.me, qty: st.qty }));
        n.addEventListener('click', (e) => { if (e.shiftKey && st.qty > 1) split(i, st); else menu(n, i, st); });
        const q = () => { tips.hide(); quick ? quick(i, st) : use(i, st); };
        n.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!dnd.active) q(); }); n.addEventListener('dblclick', q);
        dnd.source(n, () => { tips.hide(); return { kind: 'inv', i, st, ghost: ghostOf(st.item), outside: () => ctx.dropItem(i, st) }; });
      }
      dnd.target(n, (d) => d.kind === 'inv' ? d.i !== i : ['equip', 'trade', 'bag'].includes(d.kind), (d) => { if (d.kind === 'inv') net.send({ t: 'moveItem', from: d.i, to: i }); else if (d.kind === 'equip') net.send({ t: 'unequip', slot: d.slot }); else d.take(); });
      out.push(n);
    }
    fill(el, out);
  }
  return { el, render };
}
/** Лента с чантите: раницата и до пет чанти. Посочена чанта осветява своите места в мрежата cells. */
export const BAGS = 5;
export function bagStrip(ctx, cells) {
  const { state, net, tips, dnd } = ctx, el = h('div', { class: 'bags' }), size = (b) => (b ? item(b.item).slots || 0 : 0);
  const off = (slot) => { tips.hide(); net.send({ t: 'unequipBag', slot }); ctx.sfx('bag_off'); };
  function render() {
    const inv = state.me?.inventory || [], bags = Array.from({ length: BAGS }, (_, i) => state.me?.bags?.[i] || null), base = state.me?.baseSlots ?? inv.length - bags.reduce((n, b) => n + size(b), 0); let from = base;
    const light = (n, a, b) => { n.addEventListener('pointerenter', () => { [...cells.children].forEach((c, i) => c.classList.toggle('mybag1', i >= a && i < b)); cells.children[a]?.scrollIntoView?.({ block: 'nearest' }); }); n.addEventListener('pointerleave', () => { for (const c of cells.children) c.classList.remove('mybag1'); }); };
    const main = h('span', { class: 'slot full bagm', role: 'img', 'aria-label': T('Раница: {n} места', { n: base }) }, ico('bag', '#d9a463'), h('b', { class: 'qty' }, base)); tips.attach(main, () => h('div', { class: 'card' }, h('h4', null, T('Раница')), h('p', { class: 'good' }, T('{n} места за вещи', { n: base })))); main._tipTop = true; light(main, 0, base);
    fill(el, main, bags.map((b, i) => {
      const n = slotEl(b && { item: b.item, qty: 1 }, { ghost: 'bag', empty: T('Място за чанта {n}', { n: i + 1 }), cls: 'bagc' });
      if (b) {
        const k = size(b); n.append(h('b', { class: 'qty' }, k)); light(n, from, from + k); from += k; n._ownTap = n._tipTop = true; tips.attach(n, () => itemCard(b.item, { me: state.me, worn: true })); n.addEventListener('contextmenu', (e) => { e.preventDefault(); off(i); });
        n.addEventListener('click', () => tips.show(n, h('div', null, itemCard(b.item, { me: state.me, worn: true }), h('div', { class: 'acts' }, h('button', { class: 'btn small', onclick: () => off(i) }, T('Свали')))), true)); dnd.source(n, () => { tips.hide(); return { kind: 'bag', i, ghost: ghostOf(b.item), take: () => off(i) }; });
      } else tips.attach(n, () => h('div', { class: 'card' }, h('h4', null, T('Свободно място за чанта')), h('p', null, T('Влачи тук чанта от раницата или я натисни с десен бутон. Чанти падат от враговете.'))));
      dnd.target(n, (d) => d.kind === 'inv' && item(d.st.item).type === 'bag', (d) => { net.send({ t: 'equipBag', inv: d.i, slot: i }); ctx.sfx('bag_on'); }); return n;
    }));
  }
  return { el, render };
}
/** Подсказка за празно място по героя. */
export const emptyCard = (slot) => h('div', { class: 'card' }, h('h4', null, SLOT[slot]), h('p', { class: 'dim' }, T('Празно')));
export function equipSlot(ctx, slot) {
  const { state, net, tips, dnd } = ctx, eq = state.me?.equipment?.[slot], n = slotEl(eq && { item: eq.item, qty: 1 }, { ghost: SLOT_ICON[slot], empty: SLOT[slot], cls: 'eq' });
  if (eq) { tips.attach(n, () => itemCard(eq.item, { me: state.me, compare: false })); n.addEventListener('contextmenu', (e) => { e.preventDefault(); tips.hide(); net.send({ t: 'unequip', slot }); }); n._ownTap = true; n.addEventListener('click', () => tips.show(n, h('div', null, itemCard(eq.item, { me: state.me, compare: false }), h('div', { class: 'acts' }, h('button', { class: 'btn small', onclick: () => { tips.hide(); net.send({ t: 'unequip', slot }); } }, T('Свали')))), true)); dnd.source(n, () => { tips.hide(); return { kind: 'equip', slot, ghost: ghostOf(eq.item) }; }); } else tips.attach(n, () => emptyCard(slot));
  const fits = (d) => d?.kind === 'inv' && slotsOf(item(d.st.item).slot).includes(slot);
  dnd.target(n, fits, (d) => { tips.hide(); net.send({ t: 'equip', inv: d.i, slot }); ctx.sfx('equip'); }); dnd.glows(n);
  return n;
}
/** Съдържание на клетка от лентата: умение или предмет. */
export function barIcon(id) { if (!id) return null; if (id.startsWith('item:')) return itemIcon(id.slice(5)); return spellIcon(pick(ABILITIES, id)); }
export const barCard = (id, me) => !id ? null : id.startsWith('item:') ? itemCard(id.slice(5), { me }) : abilityCard(id, { me });
/** Прави елемента клетка i от лентата: приема умения/предмети и може да се влачи. */
export function wireBar(ctx, el, i) {
  const { state, dnd } = ctx, get = () => state.me?.bar?.[i];
  dnd.target(el, (d) => d.kind === 'ability' || d.kind === 'bar' || (d.kind === 'inv' && ['food', 'potion'].includes(item(d.st.item).type)), (d) => {
    const b = ctx.bar(); if (d.kind === 'ability') { b[i] = d.id; } else if (d.kind === 'inv') b[i] = 'item:' + d.st.item; else { const x = b[i]; b[i] = b[d.i]; b[d.i] = x; } ctx.setBar(b);
  });
  dnd.source(el, () => { const id = get(); if (!id) return null; ctx.tips.hide(); return { kind: 'bar', i, ghost: h('span', { class: 'slot full' }, barIcon(id)), outside: () => { const b = ctx.bar(); b[i] = null; ctx.setBar(b); } }; });
}
