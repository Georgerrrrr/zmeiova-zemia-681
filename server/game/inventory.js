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
/** Почиства записан масив: непознати предмети и грешни бройки изчезват. */
export function sanitizeInv(raw, size) {
  const out = new Array(size).fill(null);
  if (Array.isArray(raw)) for (let i = 0; i < Math.min(size, raw.length); i++) {
    const s = raw[i];
    if (s && own(ITEMS, s.item) && Number.isInteger(s.qty) && s.qty > 0) out[i] = { item: s.item, qty: Math.min(s.qty, stackOf(s.item)) };
  }
  return out;
}
