// Подсказки и карти на предмети, умения, аури и таланти.
import { ABILITIES, AURAS, CLASSES, PROFESSIONS } from '../../shared/data/index.js';
import { QUALITY } from '../../shared/constants.js';
import { h, ico } from './dom.js';
import { item, SLOT, WEAPON, TYPE, TOOL, SCHOOL, SCHOOL_COLOR, statText, num, resOf, pick } from './names.js';

export const coins = (n) => h('span', { class: 'coins' }, ico('coin'), String(Math.round(n || 0)));
const line = (t, cls) => h('p', { class: cls }, t);

export function itemCard(id, { me, qty, price, compare = true } = {}) {
  const d = item(id), q = QUALITY[d.quality || 0] || QUALITY[0], cur = me?.equipment?.[d.slot]?.item, old = compare && cur && cur !== id ? item(cur) : null, out = [];
  if (d.weapon) {
    const w = d.weapon, dps = (w.damage[0] + w.damage[1]) / 2 / w.speed;
    out.push(h('p', { class: 'row' }, h('b', null, `${w.damage[0]}–${w.damage[1]} щети`), h('span', null, `Бързина ${num(w.speed)} сек`)), line(`${num(dps)} щети в секунда${w.range > 4 ? `, обхват ${w.range} м` : ''}`, 'dim'));
    if (old?.weapon) { const diff = dps - (old.weapon.damage[0] + old.weapon.damage[1]) / 2 / old.weapon.speed; if (Math.abs(diff) > 0.05) out.push(line(`${diff > 0 ? '▲ +' : '▼ −'}${num(Math.abs(diff))} щети в секунда спрямо носеното`, diff > 0 ? 'good' : 'bad')); }
  }
  if (d.tool) out.push(line(`${TOOL[d.tool.kind] || 'Сечиво'}, степен ${d.tool.tier ?? 0}`), line('Действа от раницата.', 'dim'));
  const keys = new Set([...Object.keys(d.stats || {}), ...(old ? Object.keys(old.stats || {}) : [])]);
  for (const k of keys) {
    const v = d.stats?.[k] || 0, df = old ? v - (old.stats?.[k] || 0) : 0;
    out.push(h('p', { class: 'stat' }, v ? statText(k, v) : h('span', { class: 'dim' }, statText(k, 0).replace(/^0/, '0')), df ? h('em', { class: df > 0 ? 'good' : 'bad' }, ` (${statText(k, df).split(' ')[0]})`) : null));
  }
  if (d.food) { const f = d.food, a = []; for (const k of ['hp', 'stamina', 'res']) if (f[k]) a.push(statText(k, f[k])); if (f.regen) a.push(statText('hpRegen', f.regen)); out.push(line(a.join(', '), 'good'), line(`Засища за ${Math.round(f.duration / 60)} мин.`, 'dim')); }
  if (d.potion) { const p = d.potion; if (p.hp) out.push(line(`Връща ${p.hp} живот.`, 'good')); if (p.res) out.push(line(`Връща ${p.res} от запаса ти.`, 'good')); if (p.stamina) out.push(line(`Връща ${p.stamina} издръжливост.`, 'good')); if (p.aura) out.push(line(pick(AURAS, p.aura)?.desc || '', 'good')); if (p.cooldown) out.push(line(`Презареждане ${p.cooldown} сек`, 'dim')); }
  const badC = d.classes?.length && me && !d.classes.includes(me.classId), badL = me && d.level > me.level;
  return h('div', { class: 'card', style: { '--q': q.color } },
    h('header', null, h('span', { class: 'slot big' }, ico(d.icon, d.color)), h('div', null, h('h4', null, d.name + (qty > 1 ? ` ×${qty}` : '')), h('small', null, `${q.name} · ${d.weapon ? WEAPON[d.weapon.kind] || 'Оръжие' : d.slot ? SLOT[d.slot] : TYPE[d.type] || ''}`))),
    out, d.classes?.length ? line('За: ' + d.classes.map((c) => pick(CLASSES, c)?.name || c).join(', '), badC ? 'bad' : 'dim') : null,
    d.level > 1 ? line(`Изисква ниво ${d.level}`, badL ? 'bad' : 'dim') : null,
    d.desc ? line(d.desc, 'lore') : null,
    d.value || price != null ? h('p', { class: 'row' }, h('span', { class: 'dim' }, price != null ? 'Цена' : 'Стойност'), coins(price ?? d.value * (qty || 1))) : null);
}
export function abilityCard(id, { me } = {}) {
  const a = pick(ABILITIES, id); if (!a) return h('div', { class: 'card' }, h('h4', null, '?'));
  const st = me?.stats, parts = [];
  for (const e of a.effects || []) {
    if (e.kind === 'damage' && st) { const b = (e.base || 0) + (e.power || 0) * st.power, w = e.weapon || 0, lo = b + w * (st.weapon?.damage?.[0] || 0), hi = b + w * (st.weapon?.damage?.[1] || 0); parts.push(h('p', null, 'Щети: ', h('b', { style: { color: SCHOOL_COLOR[a.school] } }, Math.round(lo) === Math.round(hi) ? Math.round(lo) : `${Math.round(lo)}–${Math.round(hi)}`), ` ${SCHOOL[a.school] || ''}`)); }
    if (e.kind === 'heal' && st) parts.push(h('p', null, 'Лечение: ', h('b', { class: 'good' }, Math.round(((e.base || 0) + (e.power || 0) * st.power) * (st.healingDone || 1)))));
    if (e.kind === 'aura') { const x = pick(AURAS, e.aura); if (x?.desc) parts.push(line(`${x.name}: ${x.desc}`, x.debuff ? 'warn' : 'good')); }
  }
  const cd = a.cooldown * (st?.cooldown ?? 1), low = me && a.level > me.level;
  return h('div', { class: 'card', style: { '--q': a.color || '#d8a93a' } },
    h('header', null, h('span', { class: 'slot big' }, ico(a.icon, a.color)), h('div', null, h('h4', null, a.name), h('small', null, a.classId ? pick(CLASSES, a.classId)?.name : 'Дар на рода'))),
    h('p', { class: 'row' }, h('span', null, a.cost ? `${a.cost} ${resOf(me?.classId || a.classId).name.toLowerCase()}` : 'Без разход'), h('span', null, a.range > 0 && a.target !== 'self' ? `${a.range} м` : 'Върху теб')),
    h('p', { class: 'row' }, h('span', null, a.castTime ? `${num(a.castTime)} сек` : 'Мигновено'), h('span', null, cd ? `Презареждане ${num(cd)} сек` : '')),
    line(a.desc), parts, low ? line(`Научаваш го на ниво ${a.level}`, 'bad') : null);
}
export function auraCard(a, left) { const d = pick(AURAS, a.aura) || { name: a.aura }; return h('div', { class: 'card', style: { '--q': d.color || '#d8a93a' } }, h('h4', null, d.name + (a.stacks > 1 ? ` ×${a.stacks}` : '')), line(d.desc || ''), left ? line('Остава ' + left, 'dim') : null); }
export function talentCard(t, rank, why) {
  const per = (r) => Object.entries(t.perRank || {}).map(([k, v]) => statText(k, v * r)).join(', ');
  return h('div', { class: 'card' }, h('header', null, h('span', { class: 'slot big' }, ico(t.icon)), h('div', null, h('h4', null, t.name), h('small', null, `Степен ${rank} от ${t.maxRank}`))), line(t.desc),
    rank ? line('Сега: ' + per(rank), 'good') : null, rank < t.maxRank ? line('Следваща: ' + per(rank + 1), 'warn') : null, why ? line(why, 'bad') : null);
}
export const textCard = (title, text) => h('div', { class: 'card' }, h('h4', null, title), text ? line(text) : null);
export const profOf = (id) => pick(PROFESSIONS, id);

/** Плаваща подсказка: при посочване с мишка, при докосване на тъч. */
export function createTips(root) {
  const el = h('div', { class: 'tip', hidden: true, role: 'tooltip' }); root.append(el);
  let owner = null, pinned = false, timer = 0;
  function place(r) {
    const w = el.offsetWidth, hh = el.offsetHeight, m = 8; let x = r.right + m, y = r.top;
    if (innerWidth < 620) { x = Math.max(m, Math.min(innerWidth - w - m, r.left + r.width / 2 - w / 2)); y = r.top - hh - m; if (y < m) y = r.bottom + m; }
    else if (x + w > innerWidth - m) x = r.left - w - m;
    el.style.left = Math.max(m, Math.min(innerWidth - w - m, x)) + 'px'; el.style.top = Math.max(m, Math.min(innerHeight - hh - m, y)) + 'px';
  }
  function show(anchor, content, pin) { clearTimeout(timer); el.textContent = ''; el.append(content); el.hidden = false; el.classList.toggle('pinned', !!pin); owner = anchor; pinned = !!pin; place(anchor.getBoundingClientRect()); }
  function hide(force) { if (pinned && !force) return; el.hidden = true; owner = null; pinned = false; clearTimeout(timer); }
  addEventListener('pointerdown', (e) => { if (!el.hidden && !el.contains(e.target) && !owner?.contains(e.target)) hide(true); }, true);
  /** make() връща елемент или null */
  function attach(node, make) {
    node.addEventListener('pointerenter', (e) => { if (e.pointerType === 'touch' || pinned) return; clearTimeout(timer); timer = setTimeout(() => { if (!node.isConnected) return; const c = make(); if (c) show(node, c); }, 90); });
    node.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') { clearTimeout(timer); if (owner === node) hide(); } });
    node.addEventListener('click', (e) => { if (e.pointerType === 'touch' && !node._ownTap) { const c = make(); if (c) show(node, c); } });
    node.addEventListener('focus', () => { if (node.matches(':focus-visible')) { const c = make(); if (c) show(node, c); } });
    node.addEventListener('blur', () => { if (owner === node) hide(); });
    return node;
  }
  return { attach, show, hide: () => hide(true), check() { if (owner && !owner.isConnected) hide(true); }, el };
}
