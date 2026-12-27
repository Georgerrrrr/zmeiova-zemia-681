// Умения: на класовете, на расите и на мобовете. Щети = base + power*сила + weapon*удар на оръжието.
import { byId } from './util.js';
import { stretch } from '../scale.js';
const dmg = (base, power, weapon) => (weapon ? { kind: 'damage', base, power, weapon } : { kind: 'damage', base, power });
const heal = (base, power) => ({ kind: 'heal', base, power });
const aura = (id, to = 'target') => ({ kind: 'aura', aura: id, to });
const gain = (amount) => ({ kind: 'resource', amount });
const around = (radius, extra) => ({ radius, center: 'caster', ...extra });
const spot = (radius) => ({ radius, center: 'target' });
const COLORS = { physical: '#e8dcc0', fire: '#ff7a2a', frost: '#8fd8ff', holy: '#ffe08a', nature: '#7fd45a', shadow: '#8a5cc8', arcane: '#c08cff' };
const A = (classId, level, id, name, icon, o) => ({
  id, name, desc: '', icon, classId, level: stretch(level), school: 'physical', cost: 0, cooldown: 0, castTime: 0, gcd: true, range: 3.2,
  target: 'enemy', area: null, anim: 'slash', vfx: 'melee', color: COLORS[o.school || 'physical'], ...o,
});

const CLASS_ABILITIES = [
  // ---------- Багатур: трупа гняв със Сеч, харчи го в щита и замаха ----------
  A('warrior', 1, 'w_cut', 'Сеч', 'slash', { cooldown: 2.5, desc: 'Точен удар с оръжието. Не струва нищо и дава 14 гняв.', effects: [dmg(3, 0.25, 1), gain(14)] }),
  A('warrior', 1, 'w_bash', 'Удар с щит', 'shield', { cost: 20, cooldown: 6, anim: 'slam', desc: 'Блъска врага с щита, прекъсва заклинанието му и го разколебава: нанася по-малко щети за 6 сек.', effects: [dmg(6, 0.6), { kind: 'interrupt' }, aura('shaken')] }),
  A('warrior', 3, 'w_charge', 'Конски набег', 'charge', { cooldown: 14, range: 20, anim: 'stab', vfx: 'charge', desc: 'Връхлита врага като конница от Онгъла, зашеметява го за 1,5 сек. и дава 15 гняв.', effects: [{ kind: 'charge' }, dmg(4, 0.35), aura('stun_short'), gain(15)] }),
  A('warrior', 5, 'w_provoke', 'Предизвикателство', 'taunt', { cooldown: 10, gcd: false, range: 12, target: 'self', area: around(12), anim: 'shout', vfx: 'nova', color: '#ffb84d', desc: 'Всички врагове наоколо се обръщат срещу теб, а ти поемаш по-малко щети за 6 сек.', effects: [{ kind: 'taunt' }, aura('braced', 'self')] }),
  A('warrior', 8, 'w_sweep', 'Помитащ замах', 'cleave', { cost: 25, cooldown: 5, area: around(5, { cone: 140 }), vfx: 'cone', desc: 'Широк замах, който удря всички врагове отпред.', effects: [dmg(8, 0.55, 0.8)] }),
  A('warrior', 11, 'w_warcry', 'Боен вик „Тангра!“', 'shout', { cost: 10, cooldown: 40, range: 25, target: 'ally', area: around(25), anim: 'shout', vfx: 'buff', color: '#ffcf5a', desc: 'Дружината наоколо нанася повече щети и получава броня за 20 сек.', effects: [aura('warcry')] }),
  A('warrior', 14, 'w_wall', 'Стена от щитове', 'shield_magic', { cooldown: 60, gcd: false, target: 'self', range: 0, anim: 'shout', vfx: 'buff', color: '#d8c08a', desc: 'Застава зад щита си и поема наполовина по-малко щети за 8 сек.', effects: [aura('shieldwall', 'self')] }),
  A('warrior', 18, 'w_judgement', 'Съдът на Тангра', 'thunder', { cost: 45, cooldown: 20, area: around(6), anim: 'slam', vfx: 'strike', school: 'holy', desc: 'Стоварва оръжието си с небесна сила: тежки щети и зашеметяване за 1,5 сек. на всички наоколо.', effects: [dmg(30, 1.5, 1.2), aura('stun_short')] }),
  // ---------- Кукер: кръвопускане, хоро, ярост на цената на защита ----------
  A('berserker', 1, 'b_club', 'Кривак', 'mace', { cooldown: 2.2, anim: 'slam', desc: 'Стоварва кривака по врага. Дава 15 гняв.', effects: [dmg(4, 0.25, 1), gain(15)] }),
  A('berserker', 1, 'b_bells', 'Хлопков ек', 'bell', { cost: 20, cooldown: 7, target: 'self', range: 0, area: around(6), anim: 'shout', vfx: 'nova', color: '#e0a850', desc: 'Раздрънква хлопките: екът удря враговете наоколо, прекъсва заклинанията им и ги забавя за 5 сек.', effects: [dmg(5, 0.5), { kind: 'interrupt' }, aura('bell_slow')] }),
  A('berserker', 3, 'b_leap', 'Скок на кукера', 'charge', { cooldown: 13, range: 18, anim: 'slam', vfx: 'charge', desc: 'Скача върху врага, удря го и трупа 15 гняв.', effects: [{ kind: 'charge', leap: true }, dmg(5, 0.5), gain(15)] }),
  A('berserker', 5, 'b_rend', 'Дълбока рана', 'bleed', { cost: 25, cooldown: 9, color: '#d13a2e', desc: 'Разкъсва врага и го оставя да кърви 9 сек.', effects: [dmg(4, 0.25, 0.6), aura('bleed')] }),
  A('berserker', 8, 'b_horo', 'Вихрено хоро', 'spin', { cost: 30, cooldown: 7, target: 'self', range: 0, area: around(5), anim: 'spin', vfx: 'nova', desc: 'Завърта се в хоро и удря всички наоколо.', effects: [dmg(9, 0.65, 0.8)] }),
  A('berserker', 11, 'b_fury', 'Зимна ярост', 'rage', { cooldown: 45, gcd: false, target: 'self', range: 0, anim: 'shout', vfx: 'buff', color: '#ff5a3a', desc: 'За 12 сек. удря по-силно и по-бързо, но поема 10% повече щети. Дава 20 гняв.', effects: [aura('fury', 'self'), gain(20)] }),
  A('berserker', 14, 'b_banish', 'Прогонване на злото', 'mask_kuker', { cost: 15, cooldown: 30, target: 'self', range: 0, area: around(8), anim: 'shout', vfx: 'nova', school: 'shadow', desc: 'Страшната маска вцепенява всички врагове наоколо за 2 сек.', effects: [dmg(8, 0.4), aura('terror')] }),
  A('berserker', 18, 'b_oldman', 'Кривакът на Стареца', 'greataxe', { cost: 50, cooldown: 14, anim: 'slam', vfx: 'strike', color: '#ff8a3a', desc: 'Ударът, с който Старият кукер убива зимата. Огромни щети по една цел.', effects: [dmg(35, 1.5, 1.3)] }),
  // ---------- Вълхв: дистанция, забавяне, взрив ----------
  A('mage', 1, 'm_ember', 'Огнено семе', 'fireball', { school: 'fire', cost: 9, castTime: 1.6, range: 28, anim: 'cast', vfx: 'projectile', desc: 'Хвърля жив въглен, който избухва във врага.', effects: [dmg(6, 0.72)] }),
  A('mage', 1, 'm_icicle', 'Ледена висулка', 'frost', { school: 'frost', cost: 12, cooldown: 7, range: 28, anim: 'cast', vfx: 'projectile', desc: 'Мигновен леден шип, който забавя врага за 5 сек.', effects: [dmg(5, 0.55), aura('chill')] }),
  A('mage', 3, 'm_icebark', 'Ледена кора', 'shield_magic', { school: 'frost', cost: 18, cooldown: 24, target: 'self', range: 0, anim: 'cast', vfx: 'buff', desc: 'Обвива се в лед, който поглъща щети до 15 сек.', effects: [aura('icebark', 'self')] }),
  A('mage', 5, 'm_thunder', 'Гръм от ясно небе', 'lightning', { school: 'arcane', cost: 20, cooldown: 9, range: 28, anim: 'cast', vfx: 'strike', color: '#bfe0ff', desc: 'Мълния удря врага от небето и прекъсва заклинанието му.', effects: [dmg(12, 0.95), { kind: 'interrupt' }] }),
  A('mage', 8, 'm_hail', 'Градушка', 'snowflake', { school: 'frost', cost: 32, cooldown: 12, castTime: 1.2, range: 28, area: spot(6), anim: 'channel', vfx: 'rain', desc: 'Град се сипе върху врага и всички около него и ги забавя.', effects: [dmg(12, 0.8), aura('chill')] }),
  A('mage', 11, 'm_step', 'Самодивска крачка', 'blink', { school: 'frost', cost: 20, cooldown: 18, gcd: false, target: 'self', range: 0, area: around(6), anim: 'cast', vfx: 'nova', desc: 'Сковава враговете наоколо за 3 сек. и се пренася 10 метра напред.', effects: [aura('frozen_feet'), { kind: 'blink', distance: 10 }] }),
  A('mage', 14, 'm_zmeyfire', 'Змейов дъх', 'flame', { school: 'fire', cost: 38, cooldown: 14, range: 9, area: around(9, { cone: 70 }), anim: 'channel', vfx: 'cone', desc: 'Издишва змейов огън пред себе си и подпалва враговете.', effects: [dmg(18, 1), aura('burn')] }),
  A('mage', 18, 'm_perun', 'Гневът на Перун', 'thunder', { school: 'arcane', cost: 65, cooldown: 25, castTime: 2, range: 28, area: spot(7), anim: 'channel', vfx: 'strike', color: '#e6f0ff', desc: 'Призовава гръмовержеца на славяните: опустошителна мълния върху врага и околните.', effects: [dmg(45, 2.4), aura('stun_short')] }),
  // ---------- Стрелец: разстояние, ями, отрова, партски изстрел ----------
  A('ranger', 1, 'r_aimed', 'Точен изстрел', 'arrow', { cost: 18, cooldown: 3, range: 30, anim: 'shoot', vfx: 'projectile', desc: 'Прицелен изстрел в слабото място.', effects: [dmg(7, 0.54, 1.35)] }),
  A('ranger', 1, 'r_lame', 'Спъваща стрела', 'mark', { cost: 12, cooldown: 9, range: 30, anim: 'shoot', vfx: 'projectile', desc: 'Стрела в крака: прекъсва заклинанието на врага и той куца 5 сек.', effects: [dmg(4, 0.41, 0.81), { kind: 'interrupt' }, aura('lame')] }),
  A('ranger', 3, 'r_pit', 'Вълча яма', 'trap', { cost: 15, cooldown: 18, range: 20, area: spot(4), anim: 'cast', vfx: 'nova', school: 'nature', color: '#a07a48', desc: 'Земята под врага пропада и го приковава за 2 сек.', effects: [dmg(7, 0.41), aura('pit')] }),
  A('ranger', 5, 'r_venom', 'Змийска стрела', 'poison', { cost: 18, cooldown: 10, range: 30, anim: 'shoot', vfx: 'projectile', school: 'nature', desc: 'Стрела, топена в отрова от пепелянка. Трови 12 сек.', effects: [dmg(4, 0.27, 0.54), aura('venom')] }),
  A('ranger', 8, 'r_triple', 'Тройна стрела', 'multishot', { cost: 26, cooldown: 6, range: 22, area: around(22, { cone: 45 }), anim: 'shoot', vfx: 'cone', desc: 'Три стрели наведнъж поразяват всички врагове отпред.', effects: [dmg(8, 0.61, 1.08)] }),
  A('ranger', 11, 'r_falcon', 'Соколово око', 'eye', { cooldown: 45, gcd: false, target: 'self', range: 0, anim: 'shout', vfx: 'buff', color: '#ffd873', desc: 'За 12 сек. шансът за критичен удар расте с 20%, а лъкът се опъва по-бързо. Дава 30 съсредоточие.', effects: [aura('falcon', 'self'), gain(30)] }),
  A('ranger', 14, 'r_rain', 'Дъжд от стрели', 'bow', { cost: 35, cooldown: 14, range: 30, area: spot(7), telegraph: 0.8, anim: 'shoot', vfx: 'rain', desc: 'Небето потъмнява и стрелите падат върху всички врагове в кръга.', effects: [dmg(22, 1.22, 1.35)] }),
  A('ranger', 18, 'r_parthian', 'Партски изстрел', 'horse', { cost: 45, cooldown: 14, range: 32, anim: 'shoot', vfx: 'projectile', color: '#ffb84d', desc: 'Изстрелът на степните конници, пуснат при лъжливо отстъпление. Огромни щети и за 4 сек. тичаш по-бързо.', effects: [dmg(40, 2.43, 2.43), aura('swift', 'self')] }),
  // ---------- Колобър: лъч и роса ----------
  A('priest', 1, 'p_ray', 'Слънчев лъч', 'sun', { school: 'holy', cost: 7, castTime: 1.5, range: 28, anim: 'cast', vfx: 'beam', desc: 'Събира слънцето в длан и го пуска като лъч по врага.', effects: [dmg(6, 0.68)] }),
  A('priest', 1, 'p_mend', 'Билков цяр', 'heal', { school: 'nature', cost: 18, castTime: 1.8, range: 30, target: 'ally', anim: 'cast', vfx: 'buff', desc: 'Лекува съюзник (или теб) със стрити билки и тиха дума.', effects: [heal(20, 1.5)] }),
  A('priest', 3, 'p_blessing', 'Благослов на Тангра', 'shield_magic', { school: 'holy', cost: 20, cooldown: 14, range: 30, target: 'ally', anim: 'cast', vfx: 'buff', desc: 'Небесен щит поглъща щети до 15 сек.', effects: [aura('blessing')] }),
  A('priest', 5, 'p_dew', 'Еньовденска роса', 'herb', { school: 'nature', cost: 16, cooldown: 8, range: 30, target: 'ally', anim: 'cast', vfx: 'buff', desc: 'Росата, събрана преди изгрев, лекува постепенно 12 сек.', effects: [aura('dew')] }),
  A('priest', 8, 'p_skyfire', 'Небесен огън', 'fire_ember', { school: 'holy', cost: 22, cooldown: 9, range: 28, anim: 'cast', vfx: 'strike', color: '#ffc85a', desc: 'Огнен стълб удря врага и го гори 6 сек.', effects: [dmg(12, 0.8), aura('holyburn')] }),
  A('priest', 11, 'p_circle', 'Кръгът на колобрите', 'holy', { school: 'holy', cost: 40, cooldown: 12, castTime: 1.8, range: 20, target: 'ally', area: around(18), anim: 'channel', vfx: 'nova', desc: 'Лекува всички съюзници наоколо.', effects: [heal(25, 1.3)] }),
  A('priest', 14, 'p_cleanse', 'Прокуждане', 'star', { school: 'holy', cost: 28, cooldown: 14, target: 'self', range: 0, area: around(8), anim: 'shout', vfx: 'nova', desc: 'Светлина изгаря враговете наоколо, прекъсва ги и ги прави по-слаби за 6 сек.', effects: [dmg(20, 1), { kind: 'interrupt' }, aura('shaken')] }),
  A('priest', 18, 'p_banner', 'Конска опашка', 'banner', { school: 'holy', cost: 55, cooldown: 90, range: 30, target: 'ally', area: around(30), anim: 'shout', vfx: 'buff', color: '#fff0b0', desc: 'Издига знамето на хана: дружината е изцелена, а за 15 сек. удря по-силно и поема по-малко щети.', effects: [heal(50, 1.8), aura('banner')] }),
  // ---------- Съгледвач: енергия, отрова, контрол ----------
  A('rogue', 1, 'g_stab', 'Пробождане', 'dagger', { cost: 28, cooldown: 1, anim: 'stab', desc: 'Бързо пробождане между плочките на бронята.', effects: [dmg(6, 0.54, 1.5)] }),
  A('rogue', 1, 'g_gash', 'Разрез', 'bleed', { cost: 25, cooldown: 9, color: '#d13a2e', desc: 'Дълъг разрез, който кърви 9 сек.', effects: [dmg(3, 0.22, 0.75), aura('bleed')] }),
  A('rogue', 3, 'g_shadow', 'Сянка', 'stealth', { cost: 10, cooldown: 30, gcd: false, target: 'self', range: 0, school: 'shadow', anim: 'cast', vfx: 'buff', desc: 'Изчезва от поглед до 15 сек. Нападението разкрива.', effects: [aura('stealth', 'self')] }),
  A('rogue', 5, 'g_poison', 'Отровно острие', 'poison', { cost: 25, cooldown: 11, school: 'nature', anim: 'stab', desc: 'Острие, намазано с бучиниш: трови 12 сек.', effects: [dmg(6, 0.45, 0.9), aura('venom')] }),
  A('rogue', 8, 'g_trip', 'Подсичане', 'stun', { cost: 20, cooldown: 16, anim: 'slam', desc: 'Събаря врага, прекъсва го и го зашеметява за 2 сек.', effects: [dmg(6, 0.6), { kind: 'interrupt' }, aura('stun')] }),
  A('rogue', 11, 'g_smoke', 'Дим от тамян', 'wind', { cooldown: 25, gcd: false, target: 'self', range: 0, anim: 'cast', vfx: 'nova', color: '#b8b0c8', desc: 'Гъст дим прикрива движенията ти: 40% по-малко щети и по-бърз бяг за 6 сек.', effects: [aura('smoke', 'self')] }),
  A('rogue', 14, 'g_knives', 'Танц на ножовете', 'spin', { cost: 40, cooldown: 8, target: 'self', range: 0, area: around(5), anim: 'spin', vfx: 'nova', desc: 'Завърта двете остриета и пори всички наоколо.', effects: [dmg(18, 1.05, 1.5)] }),
  A('rogue', 18, 'g_death', 'Удар в сърцето', 'skull', { cost: 50, cooldown: 14, anim: 'stab', vfx: 'strike', school: 'shadow', desc: 'Един удар, който не иска втори. Огромни щети и слабост за 6 сек.', effects: [dmg(45, 2.55, 3.3), aura('shaken')] }),
];

const R = (race, id, name, icon, o) => ({ ...A(null, 1, id, name, icon, { gcd: false, cooldown: 90, target: 'self', range: 0, anim: 'shout', vfx: 'buff', ...o }), race });
const RACE_ABILITIES = [
  R('bulgar', 'race_bulgar', 'Дъхът на степта', 'horse', { color: '#e0b060', desc: 'За 10 сек. се движиш и удряш по-бързо, сякаш си на седлото.', effects: [aura('steppe', 'self')] }),
  R('slav', 'race_slav', 'Родова закрила', 'root', { school: 'nature', desc: 'Предците превързват раните ти: лекуваш се 10 сек.', effects: [aura('kin', 'self')] }),
  R('thracian', 'race_thracian', 'Дионисиева лудост', 'mask_kuker', { color: '#b0486a', desc: 'За 10 сек. нанасяш 15% повече щети.', effects: [aura('dionysus', 'self')] }),
  R('romei', 'race_romei', 'Костенурка', 'shield', { color: '#c8b070', desc: 'Застава по легионерски: 30% по-малко щети за 6 сек.', effects: [aura('testudo', 'self')] }),
  R('zmey', 'race_zmey', 'Огнен дъх', 'flame', { school: 'fire', cooldown: 45, gcd: true, range: 8, area: around(8, { cone: 70 }), anim: 'channel', vfx: 'cone', desc: 'Издишва огъня на баща си върху враговете отпред и ги подпалва.', effects: [dmg(10, 0.8), aura('burn')] }),
  R('samodiva', 'race_samodiva', 'Самодивско хоро', 'moon', { school: 'nature', color: '#a8f0e0', desc: 'Стъпка от лунното хоро: лекува те и те прави по-бърз за 6 сек.', effects: [heal(15, 1), aura('swift', 'self')] }),
];

/** Умения, които има всеки герой. */
const COMMON = [
  { ...A(null, 1, 'home', 'Път към дома', 'bed', { school: 'holy', cooldown: 600, castTime: 6, gcd: false, target: 'self', range: 0, anim: 'channel', vfx: 'buff', color: '#ffc46a', desc: 'Връща те в странноприемницата, която си избрал за свой дом. Смени дома си при стопанина на всяка странноприемница. Не става по време на бой, а тръгнеш ли, прекъсва.', effects: [{ kind: 'home' }] }), common: true },
];

// Щетите на мобовете са абсолютни: power умножава mob.damage (нивото е отчетено там), base е 0.
// noKick: телесен замах, не се прекъсва. Прекъсваемите кастове траят поне 1,2 сек, решителните на босовете около 2.
const M = (id, name, icon, o) => A(null, 1, id, name, icon, { gcd: false, cooldown: 8, ...o });
const MOB_ABILITIES = [
  M('mob_gore', 'Промушване', 'horn', { range: 12, castTime: 0.4, noKick: true, anim: 'bite', vfx: 'charge', desc: 'Затичва се и промушва.', effects: [{ kind: 'charge' }, dmg(0, 1.3)] }),
  M('mob_bite', 'Разкъсваща захапка', 'fang', { anim: 'bite', desc: 'Захапка, която кърви.', effects: [dmg(0, 0.8), aura('mob_bleed')] }),
  M('mob_howl', 'Вой на глутницата', 'shout', { target: 'self', range: 0, anim: 'shout', vfx: 'buff', desc: 'Воят озверява вълка.', effects: [aura('mob_frenzy', 'self')] }),
  M('mob_claw', 'Мечешка лапа', 'claw', { castTime: 0.7, noKick: true, anim: 'slam', desc: 'Тежък удар, който отблъсква.', effects: [dmg(0, 1.6), { kind: 'knockback', distance: 3 }] }),
  M('mob_pinch', 'Щипка', 'claw', { anim: 'bite', desc: 'Стиска и забавя.', effects: [dmg(0, 0.7), aura('lame')] }),
  M('mob_web', 'Паяжина', 'web', { range: 18, castTime: 1.4, anim: 'cast', vfx: 'projectile', school: 'nature', color: '#e8e8e0', desc: 'Омотава жертвата и я приковава.', effects: [dmg(0, 0.3), aura('mob_web')] }),
  M('mob_venom', 'Отровно ухапване', 'poison', { anim: 'bite', school: 'nature', desc: 'Впръсква отрова.', effects: [dmg(0, 0.6), aura('mob_poison')] }),
  M('mob_slam', 'Тежък удар', 'stun', { range: 5, area: around(4.5), telegraph: 1.2, castTime: 1.2, anim: 'slam', vfx: 'nova', desc: 'Удря земята: излез от кръга!', effects: [dmg(0, 2), { kind: 'knockback', distance: 3 }] }),
  M('mob_shieldup', 'Вдигнат щит', 'shield', { target: 'self', range: 0, anim: 'shout', vfx: 'buff', desc: 'Скрива се зад щита.', effects: [aura('mob_guard', 'self')] }),
  M('mob_arrow', 'Прицелена стрела', 'arrow', { range: 24, castTime: 1.2, anim: 'shoot', vfx: 'projectile', desc: 'Стрела с дълго прицелване.', effects: [dmg(0, 1.7)] }),
  M('mob_shadowbolt', 'Навски шепот', 'shadow', { range: 22, castTime: 1.4, anim: 'cast', vfx: 'projectile', school: 'shadow', desc: 'Студена сянка пронизва жертвата.', effects: [dmg(0, 1.5)] }),
  M('mob_drain', 'Изсмукване', 'heart', { range: 6, castTime: 1.5, anim: 'channel', vfx: 'beam', school: 'shadow', color: '#c02a3a', desc: 'Пие живота на жертвата.', effects: [dmg(0, 1.2), aura('mob_leech', 'self')] }),
  M('mob_firespit', 'Огнена плюнка', 'fireball', { range: 22, castTime: 1.2, anim: 'cast', vfx: 'projectile', school: 'fire', desc: 'Плюе огън.', effects: [dmg(0, 1.3), aura('mob_burn')] }),
  M('mob_frostbolt', 'Леден дъх', 'frost', { range: 22, castTime: 1.2, anim: 'cast', vfx: 'projectile', school: 'frost', desc: 'Леден дъх, който сковава.', effects: [dmg(0, 1.2), aura('chill')] }),
  M('mob_gust', 'Вихрушка', 'wind', { range: 10, area: around(7), telegraph: 1.3, castTime: 1.3, anim: 'spin', vfx: 'nova', school: 'nature', color: '#c8d8e0', desc: 'Вихър отхвърля всички наоколо.', effects: [dmg(0, 1.4), { kind: 'knockback', distance: 6 }] }),
  M('mob_roots', 'Жилави корени', 'root', { range: 18, castTime: 1.5, anim: 'cast', vfx: 'nova', school: 'nature', desc: 'Корени обвиват краката.', effects: [dmg(0, 0.4), aura('mob_web')] }),
  M('mob_dance', 'Омайно хоро', 'moon', { range: 14, castTime: 1.5, anim: 'channel', vfx: 'nova', school: 'nature', color: '#a8f0e0', desc: 'Омайва и отнема силите на жертвата.', effects: [dmg(0, 0.8), aura('mob_charm')] }),
  // Босове
  M('boss_kk_ride', 'Яхване до петлите', 'horse', { range: 25, castTime: 0.8, noKick: true, anim: 'slam', vfx: 'charge', school: 'shadow', desc: 'Караконджулът скача на гърба на жертвата и я зашеметява.', effects: [{ kind: 'charge' }, dmg(0, 1.5), aura('stun_short')] }),
  M('boss_kk_stomp', 'Мръсни дни', 'skull', { range: 12, area: around(8), telegraph: 1.8, castTime: 1.8, anim: 'slam', vfx: 'nova', school: 'shadow', desc: 'Тъпче земята: бягай извън кръга!', effects: [dmg(0, 3.5), aura('lame')] }),
  M('boss_kk_call', 'Зов към сянката', 'shout', { target: 'self', range: 0, anim: 'shout', vfx: 'buff', school: 'shadow', desc: 'Вика малките караконджулчета.', effects: [{ kind: 'summon', mob: 'karakondzhulche', count: 2 }] }),
  M('boss_kk_breath', 'Кражба на дъх', 'wind', { range: 24, castTime: 1.8, anim: 'channel', vfx: 'beam', school: 'shadow', desc: 'Изсмуква дъха на жертвата и заздравява раните си. Прекъсни го!', effects: [dmg(0, 1.6), heal(0, 5), aura('shaken')] }),
  M('boss_lamya_breath', 'Трите пасти', 'poison', { range: 14, area: around(14, { cone: 80 }), telegraph: 1.8, castTime: 1.8, anim: 'channel', vfx: 'cone', school: 'nature', desc: 'Трите глави бълват отрова напред.', effects: [dmg(0, 2.2), aura('mob_poison')] }),
  M('boss_lamya_tail', 'Удар с опашка', 'wind', { range: 9, area: around(8), telegraph: 1.4, castTime: 1.4, anim: 'spin', vfx: 'nova', desc: 'Опашката помита всичко наоколо.', effects: [dmg(0, 1.8), { kind: 'knockback', distance: 7 }] }),
  M('boss_lamya_thirst', 'Пресушаване', 'heart', { range: 20, castTime: 2, anim: 'channel', vfx: 'beam', school: 'nature', desc: 'Ламята изпива силата на жертвата, както е изпила кладенците.', effects: [dmg(0, 1.4), aura('boss_leech', 'self')] }),
  M('boss_hala_storm', 'Градоносен облак', 'snowflake', { range: 30, area: spot(7), telegraph: 1.8, castTime: 1.8, anim: 'channel', vfx: 'rain', school: 'frost', desc: 'Град с големина на юмрук пада в кръга.', effects: [dmg(0, 2.2), aura('chill')] }),
  M('boss_hala_bolt', 'Мълния от Хемус', 'lightning', { range: 30, castTime: 1.2, anim: 'cast', vfx: 'strike', school: 'arcane', desc: 'Мълния по жертвата.', effects: [dmg(0, 1.6)] }),
  M('boss_hala_whirl', 'Окото на бурята', 'wind', { range: 12, area: around(10), telegraph: 2, castTime: 2, anim: 'spin', vfx: 'nova', school: 'nature', desc: 'Бурята се завихря около халата.', effects: [dmg(0, 2.4), { kind: 'knockback', distance: 9 }] }),
  M('boss_strateg_pilum', 'Имперско копие', 'arrow', { range: 28, castTime: 1.2, anim: 'shoot', vfx: 'projectile', desc: 'Мята копие през целия строй.', effects: [dmg(0, 1.8), aura('mob_bleed')] }),
  M('boss_strateg_fire', 'Течен огън', 'flame', { range: 30, area: spot(6), telegraph: 1.8, castTime: 1.8, anim: 'shout', vfx: 'rain', school: 'fire', desc: 'Огънят на Константинопол залива кръга и гори дори върху вода.', effects: [dmg(0, 2.2), aura('mob_burn')] }),
  M('boss_strateg_guard', 'Строй, стегни!', 'banner', { target: 'self', range: 0, anim: 'shout', vfx: 'buff', desc: 'Вика стратиоти и вдига щитове.', effects: [{ kind: 'summon', mob: 'stratiot', count: 2 }, aura('mob_guard', 'self')] }),
  M('boss_vampir_bite', 'Кръвен пир', 'fang', { castTime: 0.8, noKick: true, anim: 'bite', school: 'shadow', color: '#c02a3a', desc: 'Захапва и пие.', effects: [dmg(0, 1.6), aura('boss_leech', 'self')] }),
  M('boss_vampir_mist', 'Мъгла от Гърлото', 'shadow', { range: 25, area: spot(8), telegraph: 2, castTime: 2, anim: 'channel', vfx: 'nova', school: 'shadow', desc: 'Мъртвешка мъгла задушава всички в кръга.', effects: [dmg(0, 2.6), aura('shaken')] }),
  M('boss_vampir_brood', 'Незаровените', 'skull', { target: 'self', range: 0, anim: 'shout', vfx: 'buff', school: 'shadow', desc: 'Вдига бродници от пещерата.', effects: [{ kind: 'summon', mob: 'brodnik', count: 2 }] }),
  M('boss_vampir_feast', 'Зовът на кръвта', 'bleed', { range: 26, castTime: 2, anim: 'channel', vfx: 'beam', school: 'shadow', color: '#c02a3a', desc: 'Кръвта на жертвата тръгва към него и го изцелява. Прекъсни го!', effects: [dmg(0, 1.6), heal(0, 4), aura('mob_bleed')] }),
  M('boss_zmey_breath', 'Дъхът на змея', 'flame', { range: 18, area: around(18, { cone: 60 }), telegraph: 2, castTime: 2, anim: 'channel', vfx: 'cone', school: 'fire', desc: 'Огнен дъх помита всичко отпред.', effects: [dmg(0, 2.5), aura('mob_burn')] }),
  M('boss_zmey_meteor', 'Падащи звезди', 'star', { range: 35, area: spot(7), telegraph: 1.8, castTime: 1.8, anim: 'shout', vfx: 'strike', school: 'fire', desc: 'Звезда пада в кръга.', effects: [dmg(0, 2.4), { kind: 'knockback', distance: 5 }] }),
  M('boss_zmey_wings', 'Криле над Мусала', 'wings', { range: 14, area: around(12), telegraph: 1.8, castTime: 1.8, anim: 'spin', vfx: 'nova', school: 'nature', desc: 'Един мах с крилете отхвърля всички.', effects: [dmg(0, 1.8), { kind: 'knockback', distance: 10 }] }),
  M('boss_zmey_brood', 'Зов към гнездото', 'egg', { target: 'self', range: 0, anim: 'shout', vfx: 'buff', school: 'fire', desc: 'Змейчетата слизат да пазят баща си.', effects: [{ kind: 'summon', mob: 'zmeyche', count: 2 }] }),
  M('boss_zmey_oath', 'Клетвата на змея', 'fire_ember', { range: 34, castTime: 2.2, anim: 'channel', vfx: 'strike', school: 'fire', desc: 'Изрича името на жертвата и огънят я намира. Прекъсни го!', effects: [dmg(0, 2.4), aura('mob_burn'), aura('shaken')] }),
  // Подземия: обикновените врагове
  M('d_thrust', 'Пробождане от строя', 'sword', { range: 6, area: around(6, { cone: 50 }), telegraph: 1.2, castTime: 1.2, anim: 'stab', vfx: 'cone', desc: 'Дълъг мушкащ удар право напред: дръпни се встрани!', effects: [dmg(0, 1.8)] }),
  M('d_heal', 'Заупокойна молитва', 'heal', { range: 20, target: 'ally', castTime: 2, anim: 'channel', vfx: 'beam', school: 'shadow', color: '#b8e08a', desc: 'Събира костите на другар. Прекъсни я!', effects: [heal(0, 4)] }),
  M('d_curse', 'Проклятие на могилата', 'skull', { range: 22, castTime: 1.5, anim: 'cast', vfx: 'projectile', school: 'shadow', desc: 'Думи на забравен език, след които всяка рана боли повече.', effects: [dmg(0, 0.7), aura('tomb_curse')] }),
  M('d_pounce', 'Скок от мрака', 'fang', { range: 14, castTime: 0.4, noKick: true, anim: 'bite', vfx: 'charge', desc: 'Изскача от тъмното и разкъсва.', effects: [{ kind: 'charge', leap: true }, dmg(0, 1), aura('mob_bleed')] }),
  M('d_screech', 'Пронизителен писък', 'shout', { range: 8, area: around(6), telegraph: 1.1, castTime: 1.1, anim: 'shout', vfx: 'nova', school: 'nature', color: '#c8b8e8', desc: 'Писъкът заглушава всички наоколо.', effects: [dmg(0, 1.2), aura('bell_slow')] }),
  M('d_coil', 'Стягане', 'root', { range: 4, castTime: 0.6, noKick: true, anim: 'bite', school: 'nature', desc: 'Увива се около жертвата и не я пуска да мръдне.', effects: [dmg(0, 0.6), aura('mob_web')] }),
  M('d_embers', 'Жива жар', 'fire_ember', { range: 24, area: spot(4.5), telegraph: 1.6, castTime: 1.6, anim: 'cast', vfx: 'rain', school: 'fire', desc: 'Подът на пещерата пламва: слез от жарта!', effects: [dmg(0, 1.8), aura('mob_burn')] }),
  M('d_embrace', 'Студена прегръдка', 'frost', { castTime: 0.7, noKick: true, anim: 'slam', school: 'frost', desc: 'Удавнически ръце дърпат жертвата надолу и я смразяват.', effects: [dmg(0, 1), aura('chill')] }),
  M('d_song', 'Песен от дъното', 'moon', { range: 18, castTime: 2, anim: 'channel', vfx: 'beam', school: 'nature', color: '#6fd8d0', desc: 'Който я чуе докрай, спира да плува. Прекъсни я!', effects: [dmg(0, 0.5), aura('sea_song')] }),
  M('d_shell', 'В черупката', 'shield', { target: 'self', range: 0, anim: 'shout', vfx: 'buff', color: '#c87a5a', desc: 'Затваря се в черупката и чака да се умориш.', effects: [aura('shell_guard', 'self')] }),
  // Подземия: босовете
  M('d_carica_gaze', 'Студен поглед', 'eye', { range: 26, castTime: 1.4, anim: 'cast', vfx: 'projectile', school: 'shadow', desc: 'Поглежда жертвата и кръвта ѝ спира.', effects: [dmg(0, 1.5)] }),
  M('d_carica_wail', 'Плачът на царицата', 'moon', { range: 12, area: around(9), telegraph: 1.9, castTime: 1.9, anim: 'shout', vfx: 'nova', school: 'shadow', desc: 'Вопъл, чакал векове: бягай извън кръга!', effects: [dmg(0, 2.8), aura('shaken')] }),
  M('d_carica_tears', 'Черни сълзи', 'shadow', { range: 28, area: spot(5), telegraph: 1.6, castTime: 1.6, anim: 'channel', vfx: 'rain', school: 'shadow', desc: 'Сълзи, тежки като камъни, падат в кръга.', effects: [dmg(0, 2), aura('chill')] }),
  M('d_carica_call', 'Царската свита', 'skull', { target: 'self', range: 0, anim: 'shout', vfx: 'buff', school: 'shadow', desc: 'Слугите, погребани с нея, стават отново.', effects: [{ kind: 'summon', mob: 'd_sluga', count: 2 }] }),
  M('d_dromihet_falx', 'Замахът на фалкса', 'cleave', { range: 9, area: around(9, { cone: 110 }), telegraph: 1.6, castTime: 1.6, anim: 'slash', vfx: 'cone', desc: 'Кривото острие жъне всичко пред царя.', effects: [dmg(0, 2.4), aura('mob_bleed')] }),
  M('d_dromihet_maidens', 'Каменните моми', 'stone', { range: 30, area: spot(6), telegraph: 1.8, castTime: 1.8, anim: 'shout', vfx: 'strike', color: '#d8c8a0', desc: 'Момите пускат тавана и той пада в кръга.', effects: [dmg(0, 2.4), aura('lame')] }),
  M('d_dromihet_leap', 'Царски гняв', 'crown', { range: 24, area: spot(5), telegraph: 1.5, castTime: 1.5, anim: 'slam', vfx: 'charge', color: '#e8c860', desc: 'Царят скача там, където стоиш. Не стой там.', effects: [{ kind: 'charge', leap: true }, dmg(0, 2.2), { kind: 'knockback', distance: 5 }] }),
  M('d_dromihet_call', 'Ставайте, гети!', 'skull', { target: 'self', range: 0, anim: 'shout', vfx: 'buff', school: 'shadow', desc: 'Мъртвите воини си спомнят клетвата.', effects: [{ kind: 'summon', mob: 'd_sluga', count: 2 }] }),
  M('d_dromihet_tribute', 'Данъкът на мъртвите', 'coin', { range: 28, castTime: 2, anim: 'channel', vfx: 'beam', school: 'shadow', color: '#e8c860', desc: 'Царят си взима дължимото от живота на жертвата и я проклина. Прекъсни го!', effects: [dmg(0, 1.5), heal(0, 3.5), aura('tomb_curse')] }),
  M('d_smokinya_breath', 'Отровна мъгла', 'poison', { range: 13, area: around(13, { cone: 75 }), telegraph: 1.8, castTime: 1.8, anim: 'channel', vfx: 'cone', school: 'nature', desc: 'Бълва отрова напред: не стой пред очите ѝ!', effects: [dmg(0, 2.2), aura('mob_poison')] }),
  M('d_smokinya_tail', 'Камшикът на опашката', 'wind', { range: 9, area: around(8), telegraph: 1.4, castTime: 1.4, anim: 'spin', vfx: 'nova', desc: 'Опашката помита всичко наоколо.', effects: [dmg(0, 1.9), { kind: 'knockback', distance: 7 }] }),
  M('d_smokinya_coil', 'Змийски обръч', 'root', { range: 6, castTime: 1, noKick: true, anim: 'bite', school: 'nature', desc: 'Затваря обръч около жертвата и стиска.', effects: [dmg(0, 1.2), aura('mob_web')] }),
  M('d_smokinya_call', 'Люпилото', 'egg', { target: 'self', range: 0, anim: 'shout', vfx: 'buff', school: 'nature', desc: 'Яйцата се пукат едно след друго.', effects: [{ kind: 'summon', mob: 'd_smokche', count: 3 }] }),
  M('d_smokinya_stare', 'Немигащ поглед', 'eye', { range: 26, castTime: 1.9, anim: 'channel', vfx: 'beam', school: 'nature', desc: 'Който гледа в очите ѝ, забравя защо е дошъл. Прекъсни я!', effects: [dmg(0, 1.8), aura('mob_charm')] }),
  M('d_zmeitsa_breath', 'Дъхът на Магурата', 'flame', { range: 17, area: around(17, { cone: 60 }), telegraph: 2, castTime: 2, anim: 'channel', vfx: 'cone', school: 'fire', desc: 'Огънят, който е рисувал по стените, помита всичко отпред.', effects: [dmg(0, 2.5), aura('mob_burn')] }),
  M('d_zmeitsa_vault', 'Падащ свод', 'stone', { range: 34, area: spot(6), telegraph: 1.7, castTime: 1.7, anim: 'shout', vfx: 'strike', color: '#c89a6a', desc: 'Таванът се срутва в кръга.', effects: [dmg(0, 2.4), { kind: 'knockback', distance: 4 }] }),
  M('d_zmeitsa_wings', 'Криле в тъмното', 'wings', { range: 13, area: around(11), telegraph: 1.8, castTime: 1.8, anim: 'spin', vfx: 'nova', school: 'nature', desc: 'Един мах с крилете отхвърля всички.', effects: [dmg(0, 1.8), { kind: 'knockback', distance: 9 }] }),
  M('d_zmeitsa_call', 'Новоизлюпените', 'egg', { target: 'self', range: 0, anim: 'shout', vfx: 'buff', school: 'fire', desc: 'Малките, току-що излюпени, идват при майка си.', effects: [{ kind: 'summon', mob: 'd_malko', count: 2 }] }),
  M('d_zmeitsa_warmth', 'Топлината на живите', 'heart', { range: 28, castTime: 2, anim: 'channel', vfx: 'beam', school: 'fire', desc: 'Изпива топлината на жертвата и заздравява люспите си. Прекъсни я!', effects: [dmg(0, 1.5), heal(0, 3.5), aura('chill')] }),
  M('d_kastro_hook', 'Абордажна кука', 'claw', { range: 24, castTime: 0.9, noKick: true, anim: 'slam', vfx: 'charge', desc: 'Изтегля се по веригата до жертвата и я замайва.', effects: [{ kind: 'charge' }, dmg(0, 1.2), aura('stun_short')] }),
  M('d_kastro_chain', 'Ръждивата верига', 'spin', { range: 10, area: around(8), telegraph: 1.6, castTime: 1.6, anim: 'spin', vfx: 'nova', color: '#b8744a', desc: 'Веригата на портата се завърта около него и сече през краката.', effects: [dmg(0, 2.4), aura('lame')] }),
  M('d_kastro_volley', 'Залп от стената', 'multishot', { range: 30, area: spot(6), telegraph: 1.7, castTime: 1.7, anim: 'shout', vfx: 'rain', desc: 'Удавените стрелци още стрелят по команда: излез от кръга!', effects: [dmg(0, 2.2), aura('mob_bleed')] }),
  M('d_kastro_guard', 'Всички на портата!', 'banner', { target: 'self', range: 0, anim: 'shout', vfx: 'buff', desc: 'Вика гребците и се скрива зад щита.', effects: [{ kind: 'summon', mob: 'd_grebets', count: 2 }, aura('mob_guard', 'self')] }),
  M('d_kastro_sentence', 'Присъда за бегълци', 'scroll', { range: 28, castTime: 2, anim: 'shout', vfx: 'strike', school: 'shadow', desc: 'Чете присъдата докрай и тя се изпълнява на място. Прекъсни го!', effects: [dmg(0, 2.3), aura('shaken')] }),
  M('d_mornik_wave', 'Приливна вълна', 'wind', { range: 16, area: around(16, { cone: 80 }), telegraph: 1.9, castTime: 1.9, anim: 'slam', vfx: 'cone', school: 'frost', color: '#5ac8d8', desc: 'Вълна помита всичко пред него.', effects: [dmg(0, 2.3), { kind: 'knockback', distance: 8 }] }),
  M('d_mornik_whirl', 'Водовъртеж', 'spin', { range: 12, area: around(10), telegraph: 2, castTime: 2, anim: 'spin', vfx: 'nova', school: 'frost', color: '#5ac8d8', desc: 'Водата се завърта около него и тегли към дъното.', effects: [dmg(0, 2.6), aura('chill')] }),
  M('d_mornik_anchor', 'Падаща котва', 'hammer', { range: 34, area: spot(5.5), telegraph: 1.6, castTime: 1.6, anim: 'shout', vfx: 'strike', color: '#8ab0b8', desc: 'Котва от потънал кораб пада в кръга.', effects: [dmg(0, 2.5), aura('lame')] }),
  M('d_mornik_call', 'Удавеният екипаж', 'skull', { target: 'self', range: 0, anim: 'shout', vfx: 'buff', school: 'frost', desc: 'Корабите не потъват сами. С тях идват и гребците.', effects: [{ kind: 'summon', mob: 'd_grebets', count: 2 }] }),
  M('d_mornik_depths', 'Зовът на дълбокото', 'moon', { range: 30, castTime: 2.1, anim: 'channel', vfx: 'beam', school: 'nature', color: '#6fd8d0', desc: 'Жертвата чува дъното и спира да се бори. Прекъсни го!', effects: [dmg(0, 1.8), aura('sea_song')] }),
];
export const ABILITIES = byId([...CLASS_ABILITIES, ...RACE_ABILITIES, ...COMMON, ...MOB_ABILITIES]);
