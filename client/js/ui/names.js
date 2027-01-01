// Етикети, форматиране на числа, цели и характеристики.
import { ITEMS, MOBS, NPCS, CLASSES, PROFESSIONS } from '../../shared/data/index.js';
import { POIS } from '../../shared/geo.js';
import { T, LANG } from '../i18n/index.js';
export const RES = { rage: { name: T('Гняв'), color: '#c8392b' }, mana: { name: T('Мана'), color: '#3f7fd6' }, energy: { name: T('Енергия'), color: '#e0bd3c' }, focus: { name: T('Съсредоточие'), color: '#d98436' } };
export const SLOT = { weapon: T('Оръжие'), offhand: T('Лява ръка'), head: T('Глава'), neck: T('Врат'), shoulders: T('Рамене'), cape: T('Наметало'), chest: T('Гърди'), wrist: T('Китки'), hands: T('Ръце'), waist: T('Кръст'), legs: T('Крака'), feet: T('Стъпала'), ring: T('Пръстен'), trinket: T('Талисман'), ring1: T('Пръстен {n}', { n: 1 }), ring2: T('Пръстен {n}', { n: 2 }), trinket1: T('Талисман {n}', { n: 1 }), trinket2: T('Талисман {n}', { n: 2 }) };
export { SLOT_ICON, DOLL } from './places.js';
export const WEAPON = { sword: T('Меч'), axe: T('Брадва'), mace: T('Палица'), dagger: T('Кинжал'), staff: T('Тояга'), bow: T('Лък'), unarmed: T('Голи ръце') };
export const TYPE = { weapon: T('Оръжие'), armor: T('Снаряжение'), tool: T('Сечиво'), food: T('Храна'), potion: T('Отвара'), material: T('Суровина'), trophy: T('Трофей'), bag: T('Чанта'), misc: T('Разни') };
export const TOOL = { axe: T('Брадва за сеч'), pickaxe: T('Кирка'), hammer: T('Чук') };
export const STATION = { workbench: T('Работилница'), forge: T('Ковачница'), cooking: T('Огнище'), cauldron: T('Казан'), loom: T('Стан') };
export const STATION_ICON = { workbench: 'workbench', forge: 'forge', cooking: 'campfire', cauldron: 'cauldron', loom: 'loom' };
export const SCHOOL = { physical: T('физически'), fire: T('огън'), frost: T('лед'), holy: T('свещени'), nature: T('природни'), shadow: T('сенчести'), arcane: T('тайнствени') };
export const SCHOOL_COLOR = { physical: '#e9dcc0', fire: '#ff9a4a', frost: '#8fd0ff', holy: '#ffe48a', nature: '#9ade6a', shadow: '#c08cff', arcane: '#e59bff' };
export const ROLE = { tank: T('Защитник'), dps: T('Нападател'), healer: T('Лечител') };
export const STAT = { hp: T('живот'), res: T('запас'), power: T('сила'), armor: T('броня'), crit: T('критичен удар'), stamina: T('издръжливост'), hpRegen: T('възстановяване'), speed: T('скорост'), damageDealt: T('нанесени щети'), damageTaken: T('понесени щети'), healingDone: T('лечение'), cooldown: T('презареждане'), attackSpeed: T('бързина на удара'), block: T('блок'), parry: T('париране'), threat: T('заплаха'), leech: T('от щетите ти връщат живот'), critDamage: T('сила на критичния удар') };
const PCT = new Set(['crit', 'block', 'parry', 'speed', 'damageDealt', 'damageTaken', 'healingDone', 'cooldown', 'attackSpeed', 'threat', 'leech', 'critDamage']);
export const num = (v) => { const r = Math.round(v * 10) / 10; return String(r).replace('.', LANG === 'bg' ? ',' : '.').replace('-', '−'); };
export const statText = (k, v) => `${v > 0 ? '+' : ''}${num(PCT.has(k) ? v * 100 : v)}${PCT.has(k) ? '%' : ''} ${STAT[k] || k}`;

const own = (o, k) => (o && k != null && Object.hasOwn(o, k) ? o[k] : null);
export const item = (id) => own(ITEMS, id) || { id, name: String(id ?? '?'), icon: 'bag', quality: 0, type: 'misc', stack: 1, desc: '', value: 0 };
export const pick = own;
export const poiName = (id) => POIS[id]?.name || id;
const placeName = (o) => (o.place ? o.place : poiName(o.poi));
export const npcCity = (id) => { const n = own(NPCS, id); return n ? POIS[n.city] : null; };
export const mobIcon = (def) => ({ boar: 'boar', deer: 'deer', stag: 'trophy_stag', wolf: 'wolf', bear: 'bear', spider: 'spider', humanoid: 'bandit', skeleton: 'skeleton', troll: 'troll', golem: 'golem', wraith: 'ghost', drake: 'dragon', slime: 'slime', treant: 'treant', crab: 'crab', horse: 'horse', eagle: 'eagle', lamya: 'hydra', zmey: 'dragon', karakondzhul: 'imp', samodiva: 'fairy' }[def?.model?.shape] || 'skull');
export function objective(o) {
  switch (o.kind) {
    case 'kill': return { text: own(MOBS, o.mob)?.name || o.mob, icon: 'swords', n: o.count || 1 };
    case 'collect': return { text: o.what || item(o.item).name, icon: item(o.item).icon, n: o.count || 1 };
    case 'visit': return { text: T('Стигни до: ') + poiName(o.poi), icon: 'road', n: 1 };
    case 'dive': return { text: T('Гмурни се край: ') + poiName(o.poi), icon: 'hourglass', n: 1 };
    case 'talk': return { text: o.carry ? T('Занеси на {name}: {what}', { name: own(NPCS, o.npc)?.name || o.npc, what: o.carry }) : T('Говори с ') + (own(NPCS, o.npc)?.name || o.npc), icon: 'talk', n: 1 };
    case 'escort': return { text: T('Преведи {name} до {poi}', { name: own(MOBS, o.mob)?.name || own(NPCS, o.npc)?.name || '', poi: poiName(o.to) }), icon: 'person', n: 1 };
    case 'defend': return { text: o.say === 'pateka' ? T('Прогони ромеите от пътеката с двамата конници') : T('Удръж: {poi}', { poi: placeName(o) }), icon: 'shield', n: o.count || 1 };
    case 'take': return { text: T('Вземи: {what}', { what: o.what }), icon: 'quest', n: 1 };
    case 'lyuspi': return { text: T('Горещи люспи по следата'), icon: 'dragon', n: o.count };
    case 'sartse': return { text: T('Удари на сърцето до падналото ребро'), icon: 'heart', n: o.count };
    case 'kopie': return { text: T('Качи се бавно и извади копието'), icon: 'dragon', n: 1 };
    case 'toplo': return { text: T('Стопли яйцето: спри за миг до огнището'), icon: 'hourglass', n: o.count };
    case 'zaedno': return { text: T('Седнете с побратима си един до друг'), icon: 'quest', n: 1 };
    case 'hatch': return { text: T('Стой до яйцето: {poi}', { poi: placeName(o) }), icon: 'hourglass', n: 1 };
    case 'polet': return { text: T('Качи се на змеицата: {poi}', { poi: placeName(o) }), icon: 'dragon', n: 1 };
    default: return { text: '', icon: 'quest', n: 1 };
  }
}
export const resOf = (classId) => RES[own(CLASSES, classId)?.resource] || RES.mana;
export const profName = (id) => own(PROFESSIONS, id)?.name || id;
export const countItem = (me, id) => { let n = 0; for (const s of me?.inventory || []) if (s && s.item === id) n += s.qty; return n; };
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** Пътникът, който сега водя по тази поръка (същество от света), или undefined. */
export const escortOf = (state, quest) => { for (const e of state.ents.values()) if (e.escort === quest && (e.owner == null || e.owner === state.me?.id) && !e.dead) return e; };
