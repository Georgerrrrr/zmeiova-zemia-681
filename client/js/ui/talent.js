// Какво прави талантът с думи: числата идват от данните, описанието е само за вкус.
import { ABILITIES, AURAS } from '../../shared/data/index.js';
import { h, ico } from './dom.js';
import { num, pick, statText, resOf } from './names.js';
import { abilityCard } from './tips.js';
import { spellIcon } from './spellart.js';
import { T } from '../i18n/index.js';

const MOD = { damage: T('щети'), heal: T('лечение'), crit: T('критичен удар'), cost: T('разход'), cooldown: T('презареждане'), castTime: T('време за изричане'), duration: T('траене на ефекта'), absorb: T('сила на щита') };
const WHEN = { hit: T('При удар'), crit: T('При критичен удар'), block: T('При блок'), parry: T('При отбит удар'), kill: T('При повален враг'), hurt: T('Когато те ударят'), heal: T('При лечение'), cast: T('При умение') };
const names = (ids) => ids.map((id) => pick(ABILITIES, id)?.name || id).join(', '), pct = (v) => num(v * 100) + '%', sign = (v) => (v > 0 ? '+' : '') + pct(v);

/** Една промяна: „−20% разход“; изцяло махнатите цена и изричане се казват с дума. */
const change = (k, v) => (v <= -1 && k === 'castTime' ? T('мигновено') : v <= -1 && k === 'cost' ? T('без разход') : `${sign(v)} ${MOD[k]}`);
function procText(t, r) {
  const p = t.proc;
  const a = pick(AURAS, p.aura), out = [];
  if (a) out.push(`${a.name}${a.desc ? ` (${a.desc.replace(/\.$/, '')})` : ''}${a.duration ? T(' за {n} сек', { n: num(a.duration) }) : ''}`); if (p.res) out.push(`+${num(p.res)} ${resOf(t.classId).name.toLowerCase()}`); if (p.heal) out.push(T('+{n} от живота ти', { n: pct(p.heal) })); if (p.reset) out.push(T('„{name}“ е готово веднага', { name: names([p.reset]) }));
  const c = Math.min(1, p.chance * r);
  return `${WHEN[p.on] || ''}${p.abilities?.length ? T(' с ') + names(p.abilities) : ''}: ${c < 1 ? T('{n} шанс за ', { n: pct(c) }) : ''}${out.join(', ')}${p.icd > 1500 ? T(', най-много веднъж на {n} сек', { n: num(p.icd / 1000) }) : ''}`;
}
/** Редовете за дадена степен. */
export function talentLines(t, r) {
  const out = Object.entries(t.perRank || {}).map(([k, v]) => statText(k, v * r));
  for (const m of t.mods || []) out.push(`${m.abilities === 'all' ? T('Всички умения') : names(m.abilities)}: ${Object.entries(m).filter(([k, v]) => MOD[k] && v).map(([k, v]) => change(k, v * r)).join(', ')}`);
  if (t.proc) out.push(procText(t, r)); if (t.grants) out.push(T('Ново умение: ') + names([t.grants])); return out;
}
/** Подсказката: какво дава сега и какво ще дава след още една точка. foot: защо не може или как се взима. */
export function talentCard(t, r, me, foot) {
  const a = t.grants && pick(ABILITIES, t.grants), part = (label, k, cls) => h('div', { class: 'tpart ' + cls }, h('small', null, label), talentLines(t, k).map((x) => h('p', null, x)));
  return h('div', { class: 'card tcard' }, h('header', null, h('span', { class: 'slot big full' }, a ? spellIcon(a) : ico(t.icon)), h('div', null, h('h4', null, t.name), h('small', null, a ? T('Дава ново умение') : T('Степен {rank} от {maxRank}', { rank: r, maxRank: t.maxRank })))),
    h('p', { class: 'lore' }, t.lore || t.desc), a ? abilityCard(a.id, { me, bare: true }) : [r ? part(T('Сега'), r, 'now') : null, r < t.maxRank ? part(t.maxRank === 1 ? T('След вдигане') : r ? T('Следваща степен') : T('Първа степен'), r + 1, 'next') : null], foot);
}
