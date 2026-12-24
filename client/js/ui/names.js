// Български етикети, форматиране на числа, цели и характеристики.
import { ITEMS, MOBS, NPCS, PIECES, CLASSES, PROFESSIONS } from '../../shared/data/index.js';
import { POIS } from '../../shared/geo.js';
export const RES = { rage: { name: 'Гняв', color: '#c8392b' }, mana: { name: 'Мана', color: '#3f7fd6' }, energy: { name: 'Енергия', color: '#e0bd3c' }, focus: { name: 'Съсредоточие', color: '#d98436' } };
export const SLOT = { weapon: 'Оръжие', offhand: 'Лява ръка', head: 'Глава', chest: 'Гърди', legs: 'Крака', cape: 'Наметало' };
export const SLOT_ICON = { weapon: 'sword', offhand: 'shield', head: 'helmet', chest: 'armor', legs: 'legs', cape: 'cape' };
export const WEAPON = { sword: 'Меч', axe: 'Брадва', mace: 'Боздуган', dagger: 'Кинжал', staff: 'Тояга', bow: 'Лък', unarmed: 'Голи ръце' };
export const TYPE = { weapon: 'Оръжие', armor: 'Снаряжение', tool: 'Сечиво', food: 'Храна', potion: 'Отвара', material: 'Суровина', trophy: 'Трофей', misc: 'Разни' };
export const TOOL = { axe: 'Брадва за сеч', pickaxe: 'Кирка', hammer: 'Чук за строеж' };
export const STATION = { workbench: 'Работилница', forge: 'Ковачница', cooking: 'Огнище', cauldron: 'Казан', loom: 'Стан' };
export const STATION_ICON = { workbench: 'workbench', forge: 'forge', cooking: 'campfire', cauldron: 'cauldron', loom: 'loom' };
export const SCHOOL = { physical: 'физически', fire: 'огън', frost: 'лед', holy: 'свещени', nature: 'природни', shadow: 'сенчести', arcane: 'тайнствени' };
export const SCHOOL_COLOR = { physical: '#e9dcc0', fire: '#ff9a4a', frost: '#8fd0ff', holy: '#ffe48a', nature: '#9ade6a', shadow: '#c08cff', arcane: '#e59bff' };
export const ROLE = { tank: 'Защитник', dps: 'Нападател', healer: 'Лечител' };
export const STAT = { hp: 'живот', res: 'запас', power: 'сила', armor: 'броня', crit: 'критичен удар', stamina: 'издръжливост', hpRegen: 'възстановяване', speed: 'скорост', damageDealt: 'нанесени щети', damageTaken: 'понесени щети', healingDone: 'лечение', cooldown: 'презареждане', attackSpeed: 'бързина на удара' };
const PCT = new Set(['crit', 'speed', 'damageDealt', 'damageTaken', 'healingDone', 'cooldown', 'attackSpeed']);
export const num = (v) => { const r = Math.round(v * 10) / 10; return String(r).replace('.', ',').replace('-', '−'); };
export const statText = (k, v) => `${v > 0 ? '+' : ''}${num(PCT.has(k) ? v * 100 : v)}${PCT.has(k) ? '%' : ''} ${STAT[k] || k}`;

const own = (o, k) => (o && k != null && Object.hasOwn(o, k) ? o[k] : null);
export const item = (id) => own(ITEMS, id) || { id, name: String(id ?? '?'), icon: 'bag', quality: 0, type: 'misc', stack: 1, desc: '', value: 0 };
export const pick = own;
export const poiName = (id) => POIS[id]?.name || id;
export const npcCity = (id) => { const n = own(NPCS, id); return n ? POIS[n.city] : null; };
export const mobIcon = (def) => ({ boar: 'boar', deer: 'deer', stag: 'trophy_stag', wolf: 'wolf', bear: 'bear', spider: 'spider', humanoid: 'bandit', skeleton: 'skeleton', troll: 'troll', golem: 'golem', wraith: 'ghost', drake: 'dragon', slime: 'slime', treant: 'treant', crab: 'crab', horse: 'horse', eagle: 'eagle', lamya: 'hydra', zmey: 'dragon', karakondzhul: 'imp', samodiva: 'fairy' }[def?.model?.shape] || 'skull');
export function objective(o) {
  switch (o.kind) {
    case 'kill': return { text: own(MOBS, o.mob)?.name || o.mob, icon: 'swords', n: o.count || 1 };
    case 'collect': return { text: item(o.item).name, icon: item(o.item).icon, n: o.count || 1 };
    case 'craft': return { text: 'Изработи: ' + item(o.item).name, icon: 'hammer', n: o.count || 1 };
    case 'build': return { text: 'Построй: ' + (own(PIECES, o.piece)?.name || o.piece), icon: 'house', n: o.count || 1 };
    case 'visit': return { text: 'Стигни до: ' + poiName(o.poi), icon: 'road', n: 1 };
    case 'talk': return { text: 'Говори с ' + (own(NPCS, o.npc)?.name || o.npc), icon: 'talk', n: 1 };
    default: return { text: '', icon: 'quest', n: 1 };
  }
}
export const resOf = (classId) => RES[own(CLASSES, classId)?.resource] || RES.mana;
export const profName = (id) => own(PROFESSIONS, id)?.name || id;
export const countItem = (me, id) => { let n = 0; for (const s of me?.inventory || []) if (s && s.item === id) n += s.qty; return n; };
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
