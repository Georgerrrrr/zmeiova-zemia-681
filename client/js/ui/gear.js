// Качество и „по-добър от носения“ в клетките и имената: едно място за раница, плячка, търговец, размяна, награди и чат.
import { ITEMS, CLASSES } from '../../shared/data/index.js';
import { deriveStats, armorReduction } from '../../shared/formulas.js';
import { h, ico, svgEl } from './dom.js';
import { item } from './names.js';
import { slotFor, slotsOf } from '../../shared/constants.js';
import { createUpgrade, defenseParts } from './upgrade.js';
import { T } from '../i18n/index.js';

const U = createUpgrade({ ITEMS, CLASSES, deriveStats, armorReduction, slotFor });
export const better = (me, id) => { try { return U.isUpgrade(me, id); } catch { return false; } };
export const canWear = U.canWear;
export const passives = (me) => defenseParts(me, { deriveStats, CLASSES });
export const quality = (id) => Math.max(0, Math.min(4, item(id).quality | 0));
/** Вижда ли се върху модела: всичко за носене без пръстени и талисмани. */
export const onModel = (d) => slotsOf(d.slot).length === 1;
/** Зелената стрелка в ъгъла. */
export const upMark = () => svgEl('<svg class="up" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.500 18 10h-4.200v8H6.200v-8H2z"/></svg>');
export const nameEl = (id, tag = 'span', cls = '') => h(tag, { class: `${cls} qc${quality(id)}`.trim() }, item(id).name);
/** Малка клетка с предмет: рамка по качество, стрелка (ако е подаден me) и Ctrl + клик за преглед. */
export function itemSlot(id, { cls = '', me } = {}) {
  const d = item(id), n = h('span', { class: `slot full q${quality(id)} ${cls}`.trim() }, ico(d.icon, d.color)); n._item = id; if (me && better(me, id)) { n.append(upMark()); n.title = T('По-добър от носения'); } return n;
}
