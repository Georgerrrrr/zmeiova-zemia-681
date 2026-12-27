// Героят с местата около него: общо за „Герой“ и „Огледай“. Подредбата е DOLL в names.js.
import { h, fill } from '../dom.js';
import { DOLL } from '../names.js';

/** cell(място) → клетка. head и stage се пълнят от прозореца; render() рисува местата наново. */
export function createDoll(cell) {
  const L = h('div', { class: 'eqcol' }), R = h('div', { class: 'eqcol' }), B = h('div', { class: 'eqrow' }), head = h('div', { class: 'chead' }), stage = h('div', { class: 'stage' });
  return { head, stage, el: h('div', { class: 'doll' }, L, h('div', { class: 'mid' }, head, stage), R, B), render() { fill(L, DOLL.left.map(cell)); fill(R, DOLL.right.map(cell)); fill(B, DOLL.bottom.map(cell)); } };
}
