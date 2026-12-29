// Подсказки и карти на предмети, умения, аури и таланти.
import { ITEMS, AURAS, CLASSES, PROFESSIONS } from '../../shared/data/index.js';
import { QUALITY, slotFor, slotsOf } from '../../shared/constants.js';
import { h, ico } from './dom.js';
import { item, SLOT, WEAPON, TYPE, TOOL, SCHOOL, SCHOOL_COLOR, statText, num, resOf, pick } from './names.js';
import { spellIcon } from './spellart.js';
import { mine, cooldownOf, giver, knows } from './ability.js';
import { talentMods } from '../../shared/formulas.js';
import { better, quality, onModel } from './gear.js';
import { T } from '../i18n/index.js';

export const coins = (n) => h('span', { class: 'coins' }, ico('coin'), String(Math.round(n || 0)));
const line = (t, cls) => h('p', { class: cls }, t);

export function itemCard(id, { me, qty, price, compare = true, worn, hint = true } = {}) {
  const d = item(id), q = QUALITY[d.quality || 0] || QUALITY[0], cur = me?.equipment?.[slotFor(me.equipment, d, ITEMS)]?.item, old = compare && cur && cur !== id ? item(cur) : null, out = [];
  if (d.weapon) {
    const w = d.weapon, dps = (w.damage[0] + w.damage[1]) / 2 / w.speed;
    out.push(h('p', { class: 'row' }, h('b', null, T('{damage}–{damage2} щети', { damage: w.damage[0], damage2: w.damage[1] })), h('span', null, T('Бързина {speed} сек', { speed: num(w.speed) }))), line(T('{dps} щети в секунда{range}', { dps: num(dps), range: w.range > 4 ? T(', обхват {range} м', { range: w.range }) : '' }), 'dim'));
    if (old?.weapon) { const diff = dps - (old.weapon.damage[0] + old.weapon.damage[1]) / 2 / old.weapon.speed; if (Math.abs(diff) > 0.05) out.push(line(T('{diff}{diff2} щети в секунда спрямо носеното', { diff: diff > 0 ? '▲ +' : '▼ −', diff2: num(Math.abs(diff)) }), diff > 0 ? 'good' : 'bad')); }
  }
  if (d.type === 'bag') out.push(line(T('{n} места за вещи', { n: d.slots || 0 }), 'good'), line(worn ? T('Десен бутон я сваля. Предметите в нея трябва да се поберат другаде.') : T('Десен бутон я слага. Могат да се носят пет.'), 'dim'));
  if (d.tool) out.push(line(T('{kind}, степен {tier}', { kind: TOOL[d.tool.kind] || T('Сечиво'), tier: d.tool.tier ?? 0 })), line(T('Действа от раницата.'), 'dim'));
  const keys = new Set([...Object.keys(d.stats || {}), ...(old ? Object.keys(old.stats || {}) : [])]);
  for (const k of keys) {
    const v = d.stats?.[k] || 0, df = old ? v - (old.stats?.[k] || 0) : 0;
    out.push(h('p', { class: 'stat' }, v ? statText(k, v) : h('span', { class: 'dim' }, statText(k, 0).replace(/^0/, '0')), df ? h('em', { class: df > 0 ? 'good' : 'bad' }, ` (${statText(k, df).split(' ')[0]})`) : null));
  }
  if (d.food) { const f = d.food, a = []; for (const k of ['hp', 'stamina', 'res']) if (f[k]) a.push(statText(k, f[k])); if (f.regen) a.push(statText('hpRegen', f.regen)); out.push(line(a.join(', '), 'good'), line(T('Засища за {duration} мин.', { duration: Math.round(f.duration / 60) }), 'dim')); }
  if (d.potion) { const p = d.potion; if (p.hp) out.push(line(T('Връща {hp} живот.', { hp: p.hp }), 'good')); if (p.res) out.push(line(T('Връща {res} от запаса ти.', { res: p.res }), 'good')); if (p.stamina) out.push(line(T('Връща {stamina} издръжливост.', { stamina: p.stamina }), 'good')); if (p.aura) out.push(line(pick(AURAS, p.aura)?.desc || '', 'good')); if (p.cooldown) out.push(line(T('Презареждане {cooldown} сек', { cooldown: p.cooldown }), 'dim')); }
  const badC = d.classes?.length && me && !d.classes.includes(me.classId), badL = me && d.level > me.level;
  const card = h('div', { class: 'card ic', style: { '--q': q.color } },
    h('header', null, h('span', { class: 'slot big full q' + quality(id) }, ico(d.icon, d.color)), h('div', null, h('h4', null, d.name + (qty > 1 ? ` ×${qty}` : '')), h('small', null, `${T(q.name)} · ${d.weapon ? WEAPON[d.weapon.kind] || T('Оръжие') : d.slot ? SLOT[d.slot] : TYPE[d.type] || ''}`))),
    out, d.classes?.length ? line(T('За: ') + d.classes.map((c) => pick(CLASSES, c)?.name || c).join(', '), badC ? 'bad' : 'dim') : null,
    d.level > 1 ? line(T('Изисква ниво {level}', { level: d.level }), badL ? 'bad' : 'dim') : null,
    d.desc ? line(d.desc, 'lore') : null,
    d.value || price != null ? h('p', { class: 'row' }, h('span', { class: 'dim' }, price != null ? T('Цена') : T('Стойност')), coins(price ?? d.value * (qty || 1))) : null,
    old && slotsOf(d.slot).length > 1 ? line(T('Сменя: {name}', { name: old.name }), 'dim') : null,
    compare && hint && better(me, id) ? line('▲ ' + T('По-добър от носения'), 'good') : null, hint && onModel(d) && me && !matchMedia('(pointer: coarse)').matches ? line(T('Ctrl + клик: виж го върху героя'), 'dim hintl') : null);
  card._item = id; return card;
}
export function abilityCard(id, { me, bare } = {}) {
  const a = mine(id, me); if (!a) return h('div', { class: 'card' }, h('h4', null, '?'));
  const st = me?.stats, parts = [], M = talentMods(me?.talents || {}, id);
  for (const e of a.effects || []) {
    if (e.kind === 'damage' && st) { const k = 1 + M.damage, b = ((e.base || 0) + (e.power || 0) * st.power) * k, w = (e.weapon || 0) * k, lo = b + w * (st.weapon?.damage?.[0] || 0), hi = b + w * (st.weapon?.damage?.[1] || 0); parts.push(h('p', null, T('Щети: '), h('b', { style: { color: SCHOOL_COLOR[a.school] } }, Math.round(lo) === Math.round(hi) ? Math.round(lo) : `${Math.round(lo)}–${Math.round(hi)}`), ` ${SCHOOL[a.school] || ''}`)); }
    if (e.kind === 'heal' && st) parts.push(h('p', null, T('Лечение: '), h('b', { class: 'good' }, Math.round(((e.base || 0) + (e.power || 0) * st.power) * (st.healingDone || 1) * (1 + M.heal)))));
    if (e.kind === 'aura') { const x = pick(AURAS, e.aura); if (x?.desc) parts.push(line(`${x.name}: ${x.desc}`, x.debuff ? 'warn' : 'good')); }
  }
  const cd = cooldownOf(a, me), low = me && !knows(me, a), from = giver(id);
  return h('div', { class: 'card', style: { '--q': a.color || '#d8a93a' } },
    bare ? null : h('header', null, h('span', { class: 'slot big' }, spellIcon(a)), h('div', null, h('h4', null, a.name), h('small', null, a.classId ? pick(CLASSES, a.classId)?.name : a.common ? T('За всеки герой') : T('Дар на рода')))),
    h('p', { class: 'row' }, h('span', null, a.cost ? `${a.cost} ${resOf(me?.classId || a.classId).name.toLowerCase()}` : T('Без разход')), h('span', null, a.range > 0 && a.target !== 'self' ? a.minRange ? T('от {min} до {range} м', { min: num(a.minRange), range: num(a.range) }) : T('{range} м', { range: num(a.range) }) : T('Върху теб'))),
    h('p', { class: 'row' }, h('span', null, a.castTime ? T('{castTime} сек', { castTime: num(a.castTime) }) : T('Мигновено')), h('span', null, cd ? T('Презареждане {cd} сек', { cd: num(cd) }) : '')),
    line(a.desc), parts, low && !bare ? line(from ? T('Дава се от талант „{name}“', { name: from.name }) : T('Научаваш го на ниво {level}', { level: a.level }), 'bad') : null);
}
export function auraCard(a, left) { const d = pick(AURAS, a.aura) || { name: a.aura }; return h('div', { class: 'card', style: { '--q': d.color || '#d8a93a' } }, h('h4', null, d.name + (a.stacks > 1 ? ` ×${a.stacks}` : '')), line(d.desc || ''), left ? line(T('Остава ') + left, 'dim') : null); }
export const textCard = (title, text) => h('div', { class: 'card' }, h('h4', null, title), text ? line(text) : null);
export const profOf = (id) => pick(PROFESSIONS, id);

/** Плаваща подсказка: при посочване с мишка, при докосване на тъч. */
export function createTips(root) {
  const el = h('div', { class: 'tip', hidden: true, role: 'tooltip' }); root.append(el);
  let owner = null, pinned = false, timer = 0;
  function place(r, side) {
    // първото място, което се събира, без да закрива самия предмет: вдясно, вляво, отгоре, отдолу; иначе страната с най-много място
    const w = el.offsetWidth, hh = el.offsetHeight, m = 8, W = innerWidth, H = innerHeight, cx = (x) => Math.max(m, Math.min(W - w - m, x)), cy = (y) => Math.max(m, Math.min(H - hh - m, y)), mid = r.left + r.width / 2 - w / 2;
    const room = { r: W - r.right - m - w, l: r.left - m - w, t: r.top - m - hh, b: H - r.bottom - m - hh }, at = { r: [r.right + m, cy(r.top)], l: [r.left - w - m, cy(r.top)], t: [cx(mid), r.top - hh - m], b: [cx(mid), r.bottom + m] };
    const k = (side || W < 620 ? ['t', 'b', 'r', 'l'] : ['r', 'l', 't', 'b']).find((q) => room[q] >= m) || Object.keys(room).sort((a, b) => room[b] - room[a])[0], [x, y] = at[k];
    el.style.left = cx(x) + 'px'; el.style.top = cy(y) + 'px';
  }
  function show(anchor, content, pin) { clearTimeout(timer); el.textContent = ''; el.append(content); el.hidden = false; el.classList.toggle('pinned', !!pin); owner = anchor; pinned = !!pin; place(anchor.getBoundingClientRect(), anchor._tipTop); }
  function hide(force) { if (pinned && !force) return; el.hidden = true; owner = null; pinned = false; clearTimeout(timer); }
  addEventListener('pointerdown', (e) => { if (!el.hidden && !el.contains(e.target) && !owner?.contains(e.target)) hide(true); }, true);
  /** make() връща елемент или null */
  function attach(node, make) {
    node.addEventListener('pointerenter', (e) => { if (e.pointerType === 'touch' || pinned) return; clearTimeout(timer); timer = setTimeout(() => { if (!node.isConnected) return; const c = make(); if (c) show(node, c); }, 90); });
    node.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') { clearTimeout(timer); if (owner === node) hide(); } });
    node.addEventListener('click', (e) => { if (e.pointerType === 'touch' && !node._ownTap) { const c = make(); if (c) show(node, c); } });
    node.addEventListener('focus', () => { if (node.matches(':focus-visible')) { const c = make(); if (c) show(node, c); } });
    node.addEventListener('blur', () => { if (owner === node && !node.matches(':hover')) hide(); });
    return node;
  }
  return { attach, show, get owner() { return el.hidden ? null : owner; }, hide: () => hide(true), check() { if (owner && !owner.isConnected) hide(true); }, el };
}
/** Значката на рода до името: дарбата му се чете при посочване или докосване. */
export const kinMark = (tips, r) => (r?.trait ? tips.attach(h('span', { class: 'kinm', tabindex: 0, 'aria-label': `${r.trait.name}. ${r.trait.desc}` }, ico(r.icon)), () => h('div', { class: 'card' }, h('h4', null, r.trait.name), r.trait.desc.split(/\.\s*/).filter(Boolean).map((t) => h('p', null, t)))) : null);
