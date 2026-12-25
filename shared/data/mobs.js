// Мобове. hp, damage и xp идват от кривите по ниво (настроени със симулацията в tests/data.test.js) по множител за всяко същество.
// Умения на мобове: щети = power * damage (виж abilities.js).
import { byId } from './util.js';
/** Живот и щети в секунда на обикновен моб на ниво L. */
const HP = (L) => 98 + 34 * L + 2.1 * L * L;
const DPS = (L) => 8.2 + 2.1 * L + 0.02 * L * L;
const XP = (L) => 18 + 10 * L;
const drop = (text) => text.split(' ').filter(Boolean).map((p) => { const [item, chance, q = '1'] = p.split(':'), [min, max = min] = q.split('-').map(Number); return { item, chance: +chance, min, max }; });

/** Чанти: падат навсякъде по малко, в Лудогорие (първата област) много по-често, големите са от елити и босове. */
const NOVICE_BAGS = { gligan: 'bag_6:0.1 bag_8:0.04', valk: 'bag_6:0.1 bag_8:0.06 bag_10:0.02', stopan: 'bag_8:0.08 bag_10:0.03', nava: 'bag_8:0.08 bag_10:0.04', karakondzhulche: 'bag_8:0.1 bag_10:0.06 bag_12:0.01',
  razboinik: 'bag_6:0.14 bag_8:0.12 bag_10:0.06 bag_12:0.02', kosuta: 'bag_6:0.03', voivoda_dragul: 'bag_10:0.5 bag_12:0.35 bag_16:0.05', krivozub: 'bag_10:0.6 bag_12:0.3 bag_16:0.05', boss_karakondzhul: 'bag_12:0.6 bag_16:0.15' };
const bagsOf = (id, human, o) => NOVICE_BAGS[id] || (o.behavior === 'escort' ? '' : o.boss ? 'bag_12:0.5 bag_16:0.4' : o.elite ? 'bag_10:0.35 bag_12:0.25 bag_16:0.05' : human ? 'bag_8:0.04 bag_10:0.03 bag_12:0.012' : 'bag_6:0.02 bag_8:0.015 bag_10:0.008');

/** Населеност на дивото по области: числата в списъците са съотношения между видовете, това ги прави бройки в света. */
const WILD = { ludogorie: 2.8, coast: 2.1, danube: 5.6, balkan: 3.1, thrace: 5.4, strandzha: 2.5, rhodope: 4.4, rila: 3.2 };
/** Самотници и стадни: най-голямата група. Четворки има само в лагери и бърлоги (ai-spawn.js). */
const SOLO = [1, 2], HERD = [1, 3], PACK = [1, 4];
function mob(id, name, level, regions, count, shape, colors, loot, o = {}) {
  const { hp = 1, dps = 1, as = 2, model, armor, gold, xp = 1, ...rest } = o;
  const [a, b] = level, mid = (a + b) / 2, rank = o.boss ? 22 : o.elite ? 5 : 1;
  const human = shape === 'humanoid';
  return { id, name, level, hp: Math.round(HP(a) * hp), damage: Math.round(DPS(a) * dps * as * 10) / 10, attackSpeed: as, range: 2.6, speed: 5.6, aggro: 13, behavior: 'hostile', leash: 45,
    armor: Math.round((armor ?? 4) * a), xp: Math.round(XP(mid) * xp * rank), gold: gold || (human || o.elite || o.boss ? [Math.ceil(mid * 0.5 * Math.sqrt(rank)), Math.ceil(mid * 1.1 * Math.sqrt(rank))] : [0, Math.ceil(mid * 0.35)]),
    regions, count: count > 1 && !o.elite && !o.boss ? Math.round(count * (o.poi ? 1.2 : WILD[regions[0]])) : count, pack: o.elite || o.boss || !count ? [1, 1] : HERD,
    loot: drop(loot + ' ' + bagsOf(id, human, o)), ...rest,
    model: { shape, color: colors[0], color2: colors[1], scale: 1, ...model } };
}
const passive = { behavior: 'passive', aggro: 0 }, neutral = { behavior: 'neutral', aggro: 0 };
const ab = (...list) => list.map(([id, every, hpBelow]) => (hpBelow ? { id, every, hpBelow } : { id, every }));

const LUDOGORIE = [
  mob('kosuta', 'Кошута', [1, 3], ['ludogorie'], 26, 'deer', ['#a8743c', '#f0e4cc'], 'meat:1:1-2 hide:0.9 horn:0.08', { habitat: 'forest', ...passive, hp: 0.48, dps: 0.4, speed: 5, xp: 0.6 }),
  mob('gligan', 'Млад глиган', [1, 3], ['ludogorie'], 62, 'boar', ['#5a4030', '#8a6a50'], 'meat:0.9:1-2 hide:0.8 fang:0.15 bone:0.4', { ...neutral, dps: 0.78, respawn: 40, model: { scale: 0.85 } }),
  mob('valk', 'Сив вълк', [2, 4], ['ludogorie'], 34, 'wolf', ['#7a7a78', '#c8c4bc'], 'hide:0.7 wool:0.7:1-2 fang:0.3 meat:0.4 bone:0.3', { pack: PACK, habitat: 'forest', dps: 1.1, as: 1.7, speed: 6.2 }),
  mob('stopan', 'Смок стопанин', [3, 5], ['ludogorie'], 14, 'drake', ['#5a7a3a', '#d8c860'], 'hide:0.7 venom:0.25 bone:0.4 meat:0.4', { pack: SOLO, habitat: 'open', ...neutral, model: { scale: 0.5 }, abilities: ab(['mob_venom', 9]) }),
  mob('nava', 'Нава', [3, 5], ['ludogorie'], 18, 'wraith', ['#a8a0d0', '#e8e4ff'], 'navi_dust:0.8:1-2 feather:0.5:1-2 bone:0.2', { pack: SOLO, habitat: 'forest', night: true, hp: 0.85, dps: 0.9, range: 2.6, model: { scale: 0.8 }, abilities: ab(['mob_shadowbolt', 9]) }),
  mob('karakondzhulche', 'Караконджулче', [4, 5], ['ludogorie'], 20, 'karakondzhul', ['#4a3a4a', '#a05a3a'], 'karakondzhul_claw:0.6 wool:0.6:1-2 bone:0.4 honey:0.1', { habitat: 'forest', night: true, as: 1.8, model: { scale: 0.7 }, abilities: ab(['mob_howl', 12, 0.5]) }),
  mob('razboinik', 'Разбойник', [3, 5], ['ludogorie'], 14, 'humanoid', ['#6a4a30', '#8a2a20'], 'bread:0.25 leather:0.3 copper_ore:0.4:1-2 thread:0.3:1-2', { pack: PACK, poi: ['camp_razboinici'], aggro: 9, armor: 6, model: { weapon: 'axe' } }),
  mob('voivoda_dragul', 'Войводата Драгул', [5, 5], ['ludogorie'], 1, 'humanoid', ['#4a3020', '#b8862a'], 'axe_2:0.35 copper_ingot:1:2-4 potion_heal_1:0.6:1-2 heavy_head_2:0.25', { poi: ['camp_razboinici'], elite: true, hp: 2.6, dps: 1.4, as: 2.4, armor: 8, model: { weapon: 'axe', scale: 1.15 }, abilities: ab(['mob_slam', 10], ['mob_howl', 15, 0.4]) }),
];
const COAST = [
  mob('rak', 'Скален рак', [4, 6], ['coast'], 26, 'crab', ['#c8603a', '#f0c8a0'], 'crab_shell:0.8 meat:0.6 salt:0.5:1-2', { habitat: 'water', ...neutral, hp: 1.05, dps: 0.9, speed: 4, armor: 8, abilities: ab(['mob_pinch', 9]) }),
  mob('morski_orel', 'Морски орел', [5, 7], ['coast'], 16, 'eagle', ['#6a5038', '#f4f0e4'], 'feather:1:2-4 meat:0.3 storm_feather:0.05', { pack: SOLO, habitat: 'high', ...neutral, hp: 0.8, as: 1.6, speed: 7 }),
  mob('vodnik', 'Водник', [6, 8], ['coast'], 24, 'slime', ['#3a7a8a', '#a0e0d8'], 'black_pearl:0.5 slime:0.8:1-2 fish:0.5 reed:0.4:1-3', { habitat: 'water', speed: 5.4, abilities: ab(['mob_frostbolt', 10]) }),
  mob('pirat', 'Понтийски пират', [6, 8], ['coast'], 17, 'humanoid', ['#3a5a7a', '#d8c8a0'], 'pirate_loot:0.35 fish_soup:0.15 linen:0.4 iron_ore:0.4:1-2 salt:0.4:1-2', { pack: PACK, poi: ['camp_pirati'], dps: 1.28, as: 1.7, speed: 6.2, armor: 5, model: { weapon: 'sword' } }),
  mob('kapitan_kosta', 'Капитан Едноухия', [8, 8], ['coast'], 1, 'humanoid', ['#20304a', '#c8a040'], 'dagger_2:0.35 cape_2:0.3 pirate_loot:1:2-4 iron_ingot:0.8:1-3', { poi: ['camp_pirati'], elite: true, hp: 2.6, dps: 1.4, as: 1.8, armor: 7, model: { weapon: 'sword', scale: 1.12 }, abilities: ab(['mob_bite', 8], ['mob_slam', 12]) }),
];
const DANUBE = [
  mob('div_kon', 'Див степен кон', [6, 9], ['danube'], 20, 'horse', ['#a07040', '#3a2a1a'], 'hide:1:1-2 wool:0.8:1-3 meat:0.8:1-3 milk:0.4:1-2', { habitat: 'open', ...passive, hp: 0.9, dps: 0.6, speed: 8.5 }),
  mob('stepen_valk', 'Степен вълк', [6, 8], ['danube'], 28, 'wolf', ['#b8a080', '#e8dcc0'], 'hide:0.8 thick_hide:0.2 wool:0.8:1-2 fang:0.5 meat:0.4', { pack: PACK, habitat: 'open', hp: 0.95, dps: 1.28, as: 1.7, speed: 6.4, abilities: ab(['mob_howl', 14, 0.6]) }),
  mob('blatnik', 'Блатник', [7, 9], ['danube'], 22, 'slime', ['#5a6a2a', '#a8b85a'], 'slime:0.9:1-3 reed:0.6:2-4 vial:0.1 mushroom:0.3:1-2', { habitat: 'water', hp: 1.1, dps: 0.9, speed: 5, abilities: ab(['mob_venom', 9]) }),
  mob('getski_mrtvets', 'Гетски мъртвец', [7, 9], ['danube', 'ludogorie'], 16, 'skeleton', ['#d8ccb0', '#7a6a4a'], 'bone:1:1-3 copper_ingot:0.3 navi_dust:0.4 iron_ore:0.4:1-2', { pack: PACK, poi: ['barrow_sveshtari'], armor: 6, model: { weapon: 'sword' } }),
  mob('getski_tsar', 'Незаспалият цар', [9, 9], ['danube', 'ludogorie'], 1, 'skeleton', ['#e8dcb8', '#c8a040'], 'amulet_3:0.3 mace_3:0.3 silver_ore:0.7:2-4 navi_dust:1:2-4', { poi: ['barrow_sveshtari'], elite: true, hp: 2.6, dps: 1.4, as: 2.4, armor: 7, model: { weapon: 'mace', scale: 1.25 }, abilities: ab(['mob_shadowbolt', 9], ['mob_slam', 12]) }),
  mob('avarin', 'Аварски воин', [9, 11], ['danube'], 16, 'humanoid', ['#7a5a3a', '#c8a040'], 'avar_buckle:0.3 iron_ore:0.6:1-3 leather:0.4 kumis:0.12', { pack: PACK, poi: ['camp_avar'], speed: 6.2, armor: 6, model: { weapon: 'sword' }, abilities: ab(['mob_howl', 14, 0.5]) }),
  mob('avarski_kapkan', 'Капхан Баяндур', [11, 11], ['danube'], 1, 'humanoid', ['#5a3a20', '#e8c050'], 'sword_3:0.35 leather_chest_3:0.3 avar_buckle:1:2-4 iron_ingot:1:2-4', { poi: ['camp_avar'], elite: true, hp: 2.6, dps: 1.4, as: 2.2, armor: 7, model: { weapon: 'sword', scale: 1.15 }, abilities: ab(['mob_gore', 12], ['mob_slam', 11]) }),
];
const BALKAN = [
  mob('mechka', 'Кафява мечка', [9, 12], ['balkan'], 26, 'bear', ['#5a3a24', '#8a6a48'], 'thick_hide:1:1-2 meat:1:2-4 honey:0.5', { pack: SOLO, habitat: 'forest', hp: 1.15, dps: 0.9, as: 2.4, abilities: ab(['mob_claw', 10]) }),
  mob('elen', 'Сребророг елен', [10, 12], ['balkan', 'thrace', 'danube'], 42, 'stag', ['#9a7a54', '#e8ecf0'], 'horn:0.8:1-2 thick_hide:0.6 meat:0.9:1-3', { habitat: 'forest', ...neutral, hp: 0.95, speed: 7, abilities: ab(['mob_gore', 10]) }),
  mob('vihrushka', 'Вихрушка', [10, 13], ['balkan'], 24, 'wraith', ['#a8c0d0', '#f0f8ff'], 'storm_feather:0.55 feather:0.6:1-3 silver_ore:0.15', { habitat: 'high', hp: 0.9, abilities: ab(['mob_gust', 10]) }),
  mob('talasum', 'Таласъм', [9, 12], ['balkan'], 18, 'troll', ['#6a6458', '#3a3428'], 'stone:0.7:2-4 iron_ore:0.6:1-3 navi_dust:0.5:1-2 resin:0.4:1-3', { pack: SOLO, habitat: 'high', night: true, model: { scale: 0.85 }, abilities: ab(['mob_shadowbolt', 10]) }),
  mob('kamenen_velikan', 'Каменен великан', [11, 12], ['balkan', 'danube'], 7, 'golem', ['#a8583a', '#7a7468'], 'stone_heart:1:1-2 stone:1:4-8 silver_ore:0.6:1-3 mace_3:0.1', { poi: ['belogradchik'], elite: true, hp: 2.4, dps: 1.35, as: 2.8, speed: 4.4, armor: 12, model: { scale: 1.5 }, abilities: ab(['mob_slam', 10]) }),
];
const THRACE = [
  mob('chakal', 'Чакал', [11, 13], ['thrace'], 28, 'wolf', ['#c09058', '#6a4a30'], 'thick_hide:0.5 fang:0.6 wool:0.6:1-2 meat:0.4', { pack: PACK, habitat: 'open', hp: 0.92, as: 1.5, speed: 6.6, model: { scale: 0.85 }, abilities: ab(['mob_bite', 10]) }),
  mob('yuda', 'Полска юда', [12, 14], ['thrace'], 22, 'samodiva', ['#8a9a5a', '#2a2a30'], 'rose:0.5:1-2 silk:0.5 navi_dust:0.6:1-2 venom:0.3', { habitat: 'open', hp: 0.9, dps: 0.8, range: 12, abilities: ab(['mob_roots', 13], ['mob_shadowbolt', 8]) }),
  mob('stratiot', 'Ромейски стратиот', [11, 14], ['thrace'], 17, 'humanoid', ['#a02a2a', '#d8b860'], 'imperial_seal:0.55 romei_coin:0.3 iron_ingot:0.4:1-2 bread:0.2', { pack: PACK, poi: ['camp_romei_south'], hp: 1.05, armor: 9, model: { weapon: 'sword' }, abilities: ab(['mob_shieldup', 14]) }),
  mob('romeiski_strelets', 'Ромейски стрелец', [12, 14], ['thrace'], 9, 'humanoid', ['#8a3a3a', '#c8b080'], 'imperial_seal:0.4 romei_coin:0.3 feather:0.8:2-4 finewood:0.4:1-2', { poi: ['camp_romei_south'], hp: 0.8, dps: 0.85, range: 18, as: 2.4, model: { weapon: 'bow' }, abilities: ab(['mob_arrow', 10]) }),
  mob('kentarh_leontii', 'Кентарх Леонтий', [14, 14], ['thrace'], 1, 'humanoid', ['#c02a2a', '#f0d070'], 'heavy_chest_4:0.25 sword_4:0.3 imperial_seal:1:2-3 romei_coin:1:2-4 silver_ingot:0.8:1-3', { poi: ['camp_romei_south'], elite: true, hp: 2.7, dps: 1.4, as: 2.2, armor: 11, model: { weapon: 'sword', scale: 1.15 }, abilities: ab(['mob_shieldup', 12], ['mob_slam', 10]) }),
  mob('trakiiska_syanka', 'Сянка на тракийски конник', [12, 14], ['thrace'], 16, 'skeleton', ['#c8b890', '#6a3a2a'], 'bone:1:1-3 silver_ore:0.6:1-3 navi_dust:0.7:1-3 silver_ingot:0.12', { pack: PACK, poi: ['barrow_kazanlak'], armor: 7, model: { weapon: 'axe' }, abilities: ab(['mob_bite', 11]) }),
];
const STRANDZHA = [
  mob('payak', 'Странджански паяк', [13, 15], ['strandzha'], 26, 'spider', ['#3a3028', '#c8a040'], 'silk:0.9:1-3 venom:0.6:1-2', { pack: PACK, habitat: 'forest', hp: 0.95, as: 1.7, abilities: ab(['mob_web', 13], ['mob_venom', 9]) }),
  mob('leshnik', 'Лешник', [14, 16], ['strandzha'], 18, 'treant', ['#5a4a2a', '#6a9a3a'], 'living_bark:0.9:1-2 finewood:0.8:1-3 resin:0.6:1-3', { pack: SOLO, habitat: 'forest', hp: 1.15, dps: 0.85, as: 2.6, speed: 4.6, armor: 7, model: { scale: 1.2 }, abilities: ab(['mob_roots', 13], ['mob_slam', 14]) }),
  mob('cheren_nestinar', 'Черен нестинар', [14, 16], ['strandzha'], 14, 'humanoid', ['#2a2020', '#ff7a2a'], 'coal:0.9:2-4 ember_heart:0.12 silver_ingot:0.4 rose_honey:0.15', { pack: PACK, poi: ['camp_nestinari'], dps: 1, model: { weapon: 'staff' }, abilities: ab(['mob_firespit', 9]) }),
  mob('zmeitsa', 'Змеица', [15, 16], ['strandzha'], 6, 'drake', ['#8a3a2a', '#f0a040'], 'zmey_scale:0.8:1-2 dragonglass:0.6:1-2 ember_heart:0.4 thick_hide:0.6', { habitat: 'high', elite: true, hp: 2.3, dps: 1.3, as: 2.2, armor: 7, model: { scale: 1.1 }, abilities: ab(['mob_firespit', 8], ['mob_gust', 14]) }),
];
const RHODOPE = [
  mob('valkolak', 'Вълколак', [15, 17], ['rhodope'], 22, 'wolf', ['#3a3438', '#a04030'], 'thick_hide:0.9:1-2 fang:0.9:1-2 wool:0.7:1-3', { pack: PACK, habitat: 'forest', night: true, as: 1.7, speed: 6.8, model: { scale: 1.3 }, abilities: ab(['mob_bite', 9], ['mob_howl', 14, 0.5]) }),
  mob('vampir', 'Вампир', [15, 17], ['rhodope'], 24, 'humanoid', ['#4a2a34', '#c8b8c0'], 'vampire_ash:0.55 navi_dust:0.5:1-2 bone:0.6:1-2 venom:0.3 linen:0.3', { habitat: 'open', hp: 0.9, dps: 0.95, model: { weapon: 'unarmed' }, abilities: ab(['mob_drain', 11]) }),
  mob('peshteren_payak', 'Пещерен паяк', [15, 17], ['rhodope'], 20, 'spider', ['#a8a8b0', '#5a5a6a'], 'silk:0.9:1-3 venom:0.7:1-2', { pack: PACK, habitat: 'high', dps: 1.1, as: 1.7, model: { scale: 1.15 }, abilities: ab(['mob_web', 13]) }),
  mob('brodnik', 'Бродник', [16, 17], ['rhodope'], 14, 'skeleton', ['#b0a890', '#3a5a4a'], 'bone:1:2-4 vampire_ash:0.25 silver_ore:0.5:1-3 navi_dust:0.6:1-2', { poi: ['altar_dyavolsko', 'perperikon'], as: 2.2, model: { weapon: 'axe' }, abilities: ab(['mob_shadowbolt', 11]) }),
  mob('orfeeva_syanka', 'Орфеева сянка', [16, 18], ['rhodope'], 14, 'wraith', ['#7a90c0', '#e8e0ff'], 'navi_dust:1:2-4 silver_ingot:0.4 edelweiss:0.3 staff_4:0.03', { poi: ['perperikon'], hp: 0.9, dps: 0.78, range: 12, abilities: ab(['mob_dance', 14], ['mob_shadowbolt', 8]) }),
];
const RILA = [
  mob('snezhen_valk', 'Белият вълк', [17, 19], ['rila'], 26, 'wolf', ['#e8ecf0', '#9ab0c0'], 'thick_hide:0.9:1-2 wool:0.9:2-4 fang:0.8:1-2 meat:0.5:1-2', { pack: PACK, habitat: 'forest', hp: 1.12, dps: 1.1, as: 1.7, speed: 6.8, model: { scale: 1.15 }, abilities: ab(['mob_howl', 14, 0.6]) }),
  mob('samodiva_mob', 'Самодива', [17, 19], ['rila'], 16, 'samodiva', ['#f4f8f0', '#a8f0e0'], 'samodiva_veil:0.7 edelweiss:0.6:1-2 silk:0.5:1-3', { ...neutral, poi: ['rila_lakes'], hp: 0.95, range: 12, as: 2, abilities: ab(['mob_dance', 13], ['mob_roots', 15]) }),
  mob('ledena_hala', 'Ледена хала', [17, 19], ['rila'], 22, 'wraith', ['#8ac0e8', '#ffffff'], 'storm_feather:0.4:1-2 edelweiss:0.4 silver_ore:0.7:1-3 samodiva_veil:0.12', { habitat: 'high', hp: 1.08, model: { scale: 1.2 }, abilities: ab(['mob_frostbolt', 9]) }),
  mob('zmeyche', 'Змейче', [18, 20], ['rila'], 24, 'drake', ['#d85a2a', '#ffc860'], 'ember_heart:0.55 zmey_scale:0.8:1-3 dragonglass:0.5:1-2', { habitat: 'high', hp: 1.05, dps: 0.9, abilities: ab(['mob_firespit', 9]) }),
  mob('ispolin', 'Леден исполин', [19, 20], ['rila'], 8, 'troll', ['#9ab8d0', '#e8f4ff'], 'stone_heart:0.9:1-2 silver_ingot:1:1-3 dragonglass:0.8:1-3 axe_5:0.05', { poi: ['vihren', 'vitosha'], elite: true, hp: 2.6, dps: 1.4, as: 2.8, speed: 4.8, armor: 9, model: { scale: 1.6 }, abilities: ab(['mob_slam', 10], ['mob_frostbolt', 13]) }),
];
// Именувани елити: един на света, със своя плячка (u_*). Искат приятел или две нива отгоре.
const ELITES = [
  mob('krivozub', 'Кривозъб', [5, 5], ['ludogorie'], 1, 'boar', ['#3a2a20', '#c8b8a0'], 'u_krivozub_fang:0.4 meat:1:3-6 hide:1:2-4 fang:1:1-3', { ...neutral, poi: ['srebarna'], elite: true, hp: 2.4, dps: 1.35, as: 2.2, armor: 7, model: { scale: 1.35 }, abilities: ab(['mob_gore', 11], ['mob_slam', 13]) }),
  mob('shtipan', 'Щипан Вековния', [7, 7], ['coast'], 1, 'crab', ['#8a4a3a', '#d8d0b8'], 'u_shtipan_shield:0.4 crab_shell:1:3-5 black_pearl:0.8:1-2 salt:1:3-6', { ...neutral, poi: ['pobiti_kamani'], elite: true, hp: 2.6, dps: 1.35, as: 2.4, speed: 4.2, armor: 11, model: { scale: 2 }, abilities: ab(['mob_pinch', 8], ['mob_slam', 12]) }),
  mob('sivogriva', 'Сивогрива', [9, 9], ['danube'], 1, 'wolf', ['#d0ccc4', '#8a8a88'], 'u_sivogriva_cape:0.4 thick_hide:1:2-4 wool:1:3-6 fang:1:2-4', { habitat: 'open', elite: true, hp: 2.5, dps: 1.35, as: 1.7, speed: 6.4, model: { scale: 1.4 }, abilities: ab(['mob_bite', 9], ['mob_howl', 13, 0.6]) }),
  mob('kriva_lapa', 'Кривата лапа', [12, 12], ['balkan'], 1, 'bear', ['#2e2018', '#a88a60'], 'u_lapa_head:0.4 thick_hide:1:3-5 honey:1:2-4 meat:1:4-8', { ...neutral, poi: ['altar_botev'], elite: true, hp: 2.7, dps: 1.35, as: 2.4, armor: 7, model: { scale: 1.45 }, abilities: ab(['mob_claw', 9], ['mob_slam', 12], ['mob_howl', 15, 0.4]) }),
  mob('pepelen_starets', 'Пепелният старец', [16, 16], ['strandzha'], 1, 'humanoid', ['#4a4442', '#ff9a4a'], 'u_pepel_staff:0.4 ember_heart:0.8:1-2 coal:1:4-8 silver_ingot:1:2-4', { poi: ['camp_nestinari'], elite: true, hp: 2.6, dps: 1.35, as: 2.4, armor: 6, model: { weapon: 'staff', scale: 1.12 }, abilities: ab(['mob_firespit', 8], ['mob_slam', 12]) }),
  mob('zalmoks', 'Залмокс, последният жрец', [17, 17], ['rhodope'], 1, 'skeleton', ['#d8c8a0', '#7a2a5a'], 'u_zalmoks_mace:0.4 navi_dust:1:3-6 silver_ingot:1:2-5 rose_honey:0.6:1-2', { poi: ['perperikon'], elite: true, hp: 2.6, dps: 1.35, as: 2.4, armor: 8, model: { weapon: 'mace', scale: 1.25 }, abilities: ab(['mob_dance', 13], ['mob_shadowbolt', 9], ['mob_slam', 14]) }),
  mob('rosina', 'Росина', [19, 19], ['rila'], 1, 'samodiva', ['#ffffff', '#ffd8a8'], 'u_rosina_legs:0.4 samodiva_veil:1:2-3 edelweiss:1:2-4 silk:1:2-4', { ...neutral, poi: ['rila_lakes'], elite: true, hp: 2.5, dps: 1.3, as: 2, range: 12, model: { scale: 1.15 }, abilities: ab(['mob_dance', 12], ['mob_roots', 14], ['mob_gust', 16, 0.5]) }),
];
// Пътници за ескорт: не се раждат сами (count 0), вика ги world.ai.startEscort. model.sex/kid/race са за облика.
const traveler = (id, name, L, region, colors, model, o = {}) => mob(id, name, [L, L], [region], 0, 'humanoid', colors, '', { behavior: 'escort', aggro: 0, leash: 400, speed: 3.4, hp: 3.2, dps: 0.35, armor: 6, xp: 0, gold: [0, 0], ...o, model: { weapon: 'unarmed', race: 'slav', sex: 'm', ...model } });
const TRAVELERS = [
  traveler('putnik_kulin', 'Кулин Каменоделеца', 3, 'ludogorie', ['#8a7a60', '#c8b890'], { race: 'bulgar' }),
  traveler('putnik_kalinka', 'Калинка от хорото', 4, 'ludogorie', ['#c03028', '#f6efe0'], { sex: 'f', kid: true, scale: 0.68 }),
  traveler('putnik_vardan', 'Вардан Търговеца', 6, 'coast', ['#6a3a6a', '#d8b24a'], { race: 'romei' }),
  traveler('putnik_prokopii', 'Прокопий Писаря', 9, 'coast', ['#5a4a3a', '#efe6d2'], { race: 'romei' }),
  traveler('putnik_kuber', 'Кубер, раненият багатур', 13, 'thrace', ['#8a8a88', '#a02a2a'], { race: 'bulgar', weapon: 'sword' }, { speed: 3, dps: 0.7, armor: 10 }),
  traveler('putnik_ruzha', 'Ружа, булката', 15, 'strandzha', ['#e8e0d0', '#c0202a'], { race: 'thracian', sex: 'f' }),
];
const boss = (id, name, L, region, shape, colors, loot, offering, scale, abilities, o = {}) =>
  mob(id, name, [L, L], [region], 0, shape, colors, loot, { boss: true, hp: 13, dps: 2.1, as: 2.4, range: 4, speed: 5.8, aggro: 25, leash: 60, armor: 7, offering, abilities, ...o, model: { scale, ...o.model } });
const BOSSES = [
  boss('boss_karakondzhul', 'Караконджулът', 5, 'ludogorie', 'karakondzhul', ['#3a2a3a', '#c8502a'], 'trophy_karakondzhul:1 e_kk_mask:0.34 e_kk_staff:0.34 e_kk_mace:0.34 navi_dust:1:4-8 copper_ingot:1:3-6', { item: 'karakondzhul_claw', qty: 5 }, 1.9,
    ab(['boss_kk_stomp', 9], ['boss_kk_ride', 15], ['boss_kk_call', 34, 0.6]), { hp: 9.5, dps: 1.1 }),
  boss('boss_lamya', 'Триглавата ламя', 9, 'coast', 'lamya', ['#3a6a4a', '#d8c050'], 'trophy_lamya:1 e_lamya_shield:0.34 e_lamya_bow:0.34 e_lamya_cape:0.34 venom:1:3-6 iron_ingot:1:4-8', { item: 'black_pearl', qty: 5 }, 2.2,
    ab(['boss_lamya_breath', 15], ['boss_lamya_tail', 19], ['boss_lamya_thirst', 26, 0.5]), { hp: 11, dps: 1.8 }),
  boss('boss_hala', 'Халата от Хемус', 12, 'balkan', 'wraith', ['#5a7a9a', '#f0f8ff'], 'trophy_hala:1 e_hala_staff:0.34 e_hala_crown:0.34 e_hala_axe:0.34 storm_feather:1:4-8 silver_ingot:1:3-6', { item: 'storm_feather', qty: 5 }, 2.6,
    ab(['boss_hala_bolt', 8], ['boss_hala_storm', 13], ['boss_hala_whirl', 24, 0.6]), { dps: 1.9 }),
  boss('boss_strateg', 'Стратегът на Анатолиците', 14, 'thrace', 'humanoid', ['#b01a2a', '#f0c850'], 'trophy_strateg:1 e_strateg_sword:0.34 e_strateg_mail:0.34 e_strateg_seal:0.34 romei_coin:1:5-10 silver_ingot:1:4-8', { item: 'imperial_seal', qty: 5 }, 1.5,
    ab(['boss_strateg_pilum', 9], ['boss_strateg_fire', 14], ['boss_strateg_guard', 32, 0.7]), { armor: 11, model: { weapon: 'sword' } }),
  boss('boss_vampir', 'Вампирът от Гърлото', 17, 'rhodope', 'humanoid', ['#2a1420', '#c02a3a'], 'trophy_vampir:1 e_vampir_dagger:0.34 e_vampir_coat:0.34 e_vampir_shroud:0.34 vampire_ash:1:4-8 dragonglass:1:3-6', { item: 'vampire_ash', qty: 5 }, 1.6,
    ab(['boss_vampir_mist', 13], ['boss_vampir_bite', 13], ['boss_vampir_brood', 40, 0.7]), { hp: 12, dps: 2, model: { weapon: 'unarmed' } }),
  boss('boss_zmey', 'Змеят на Мусала', 20, 'rila', 'zmey', ['#c83a1a', '#ffc040'], 'trophy_zmey:1 e_zmey_bells:0.34 e_zmey_helm:0.34 e_zmey_wings:0.34 zmey_scale:1:8-14 ember_heart:1:3-6', { item: 'ember_heart', qty: 5 }, 3,
    ab(['boss_zmey_breath', 14], ['boss_zmey_meteor', 11], ['boss_zmey_wings', 23], ['boss_zmey_brood', 40, 0.5]), { hp: 16, dps: 2.3 }),
];
export const MOBS = byId([...LUDOGORIE, ...COAST, ...DANUBE, ...BALKAN, ...THRACE, ...STRANDZHA, ...RHODOPE, ...RILA, ...ELITES, ...TRAVELERS, ...BOSSES]);
