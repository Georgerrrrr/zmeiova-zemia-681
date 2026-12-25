// Чисти операции върху масив от клетки null|{item,qty}. Всяка запазва общия брой предмети.
import { ITEMS } from '../../shared/data/items.js';
import { own } from './util.js';

export const stackOf = (id) => Math.max(1, own(ITEMS, id)?.stack || 1);
export const countItem = (inv, id) => { let n = 0; for (const s of inv) if (s && s.item === id) n += s.qty; return n; };

/** Добавя, доколкото има място; връща колко НЕ са се побрали. */
export function addItem(inv, id, qty) {
  if (!own(ITEMS, id) || !(qty > 0)) return 0;
  const max = stackOf(id);
  for (const s of inv) if (qty > 0 && s && s.item === id && s.qty < max) { const n = Math.min(qty, max - s.qty); s.qty += n; qty -= n; }
  for (let i = 0; i < inv.length && qty > 0; i++) if (!inv[i]) { const n = Math.min(qty, max); inv[i] = { item: id, qty: n }; qty -= n; }
  return qty;
}
/** Всичко или нищо. */
export function removeItem(inv, id, qty) {
  if (countItem(inv, id) < qty) return false;
  for (let i = inv.length - 1; i >= 0 && qty > 0; i--) {
    const s = inv[i];
    if (!s || s.item !== id) continue;
    const n = Math.min(qty, s.qty); s.qty -= n; qty -= n;
    if (!s.qty) inv[i] = null;
  }
  return true;
}
export const cloneInv = (inv) => inv.map((s) => (s ? { item: s.item, qty: s.qty } : null));
export const merge = (list) => { // [{item,qty}] с повторения → без
  const m = new Map(); for (const { item, qty } of list || []) m.set(item, (m.get(item) || 0) + qty);
  return [...m].map(([item, qty]) => ({ item, qty }));
};
/** Маха cost и слага gain като една сделка. Връща null при успех, иначе 'cost' | 'space' (без промяна). */
export function exchange(inv, cost, gain) {
  const tmp = cloneInv(inv);
  for (const c of merge(cost)) if (!removeItem(tmp, c.item, c.qty)) return 'cost';
  for (const g of merge(gain)) if (addItem(tmp, g.item, g.qty)) return 'space';
  for (let i = 0; i < inv.length; i++) inv[i] = tmp[i];
  return null;
}
/** Мести/слива/разделя между две клетки (от един или два масива). */
export function moveSlot(a, from, b, to, qty) {
  const s = a[from], d = b[to];
  if (!s || (a === b && from === to)) return false;
  const n = qty === undefined ? s.qty : qty;
  if (!Number.isInteger(n) || n < 1 || n > s.qty) return false;
  if (!d) b[to] = { item: s.item, qty: n };
  else if (d.item === s.item) {
    const k = Math.min(n, stackOf(s.item) - d.qty);
    if (k <= 0) return false;
    d.qty += k; s.qty -= k; if (!s.qty) a[from] = null;
    return true;
  } else {
    if (n !== s.qty) return false;
    a[from] = d; b[to] = s; return true;
  }
  s.qty -= n; if (!s.qty) a[from] = null;
  return true;
}
/** Клетки [start, start+oldN) стават newN на брой. → {inv: нов масив, spill: предметите от махнатите клетки} */
export function resizeSection(inv, start, oldN, newN) {
  const out = cloneInv(inv), keep = Math.min(oldN, newN);
  const cut = out.splice(start + keep, oldN - keep, ...new Array(newN - keep).fill(null));
  return { inv: out, spill: cut.filter(Boolean) };
}
/** Прибира всички предмети; false, ако нещо не се е побрало (масивът вече е променен: подавай копие). */
export const addAll = (inv, items) => items.every((s) => addItem(inv, s.item, s.qty) === 0);
export const bagSlots = (item) => { const it = own(ITEMS, item); return it?.type === 'bag' && Number.isInteger(it.slots) && it.slots > 0 ? it.slots : 0; };

/** Само истинските предмети от записан списък; бройките не се режат. */
export const cleanItems = (raw) => (Array.isArray(raw) ? raw : []).filter((s) => s && own(ITEMS, s.item) && Number.isInteger(s.qty) && s.qty > 0).map((s) => ({ item: s.item, qty: s.qty }));
/** Записана раница → масив с точно size клетки. Непознатото и грешните бройки изчезват, а каквото не се побира, отива в spill. */
export function sanitizeInv(raw, size, spill = []) {
  const out = new Array(size).fill(null);
  if (Array.isArray(raw)) raw.forEach((s, i) => {
    const [it] = cleanItems([s]); if (!it) return;
    const n = i < size ? Math.min(it.qty, stackOf(it.item)) : 0;
    if (n) out[i] = { item: it.item, qty: n };
    if (it.qty > n) spill.push({ item: it.item, qty: it.qty - n });
  });
  return out;
}
