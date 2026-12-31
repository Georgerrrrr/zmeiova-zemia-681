// Мобове. hp, damage и xp идват от кривите по ниво (настроени със симулацията в tests/data.test.js) по множител за всяко същество.
// Умения на мобове: щети = power * damage (виж abilities.js).
import { byId } from './util.js';
import { stretch } from '../scale.js';
import { when } from '../starts.js';
/** Живот и щети в секунда на обикновен моб на ниво L. */
/** Десетте малки места правят героя с около 10% по-силен; враговете са вдигнати наполовина от това, за да издържа и герой само със старите шест. */
const GEAR_HP = 1.03, GEAR_DPS = 1.06;
/** Обикновените врагове навън: двама наведнъж са трудни, но възможни за сам герой. От ниво 6 дрехите още са от първата степен, затова 6–8 са още по-леки. Водачи, босове и подземия не се пипат. */
const SOLO_HP = 0.85, SOLO_DPS = 0.7, STEP_UP = 0.85;
const HP = (L) => 98 + 34 * L + 2.1 * L * L;
const DPS = (L) => 8.2 + 2.1 * L + 0.02 * L * L;
const XP = (L) => 18 + 10 * L;
const drop = (text) => text.split(' ').filter(Boolean).map((p) => { const [item, chance, q = '1'] = p.split(':'), [min, max = min] = q.split('-').map(Number); return { item, chance: +chance, min, max }; });

/** Чанти: падат навсякъде по малко, в Лудогорие (първата област) много по-често, големите са от елити и босове. */
const NOVICE_BAGS = { ver_nadziratel: 'bag_8:0.1 bag_10:0.04', ver_lupin: 'bag_10:0.5 bag_12:0.3', ver_gligan: 'bag_6:0.1 bag_8:0.04', ver_valk: 'bag_6:0.1 bag_8:0.05', ver_smok: 'bag_6:0.08 bag_8:0.03', ver_kosuta: 'bag_6:0.03', ver_elen: 'bag_6:0.05', ver_skamar: 'bag_6:0.1 bag_8:0.06 bag_10:0.02', ver_mechka: 'bag_8:0.08 bag_10:0.02', ver_edinak: 'bag_8:0.08 bag_10:0.02', ongal_gligan: 'bag_6:0.1 bag_8:0.04', ongal_valk: 'bag_6:0.1 bag_8:0.05', ongal_smok: 'bag_6:0.08 bag_8:0.03', ongal_razuznavach: 'bag_6:0.12 bag_8:0.05', ongal_stratiot: 'bag_6:0.1 bag_8:0.06', ongal_kentarh: 'bag_10:0.5 bag_12:0.3', ongal_kosuta: 'bag_6:0.03', ongal_orel: 'bag_6:0.05', ongal_elen: 'bag_6:0.05', ongal_edinak: 'bag_8:0.08 bag_10:0.02', ongal_sekach: 'bag_8:0.08 bag_10:0.02', ongal_podpalvach: 'bag_6:0.1 bag_8:0.06', ongal_begach: 'bag_8:0.1 bag_10:0.04', ongal_konnik: 'bag_8:0.1 bag_10:0.04', ongal_dezertyor: 'bag_8:0.1 bag_10:0.04', gligan: 'bag_6:0.1 bag_8:0.04', valk: 'bag_6:0.1 bag_8:0.06 bag_10:0.02', stopan: 'bag_8:0.08 bag_10:0.03', nava: 'bag_8:0.08 bag_10:0.04', karakondzhulche: 'bag_8:0.1 bag_10:0.06 bag_12:0.01',
  razboinik: 'bag_6:0.14 bag_8:0.12 bag_10:0.06 bag_12:0.02', kosuta: 'bag_6:0.03', voivoda_dragul: 'bag_10:0.5 bag_12:0.35 bag_16:0.05', krivozub: 'bag_10:0.6 bag_12:0.3 bag_16:0.05', boss_karakondzhul: 'bag_12:0.6 bag_16:0.15' };
const bagsOf = (id, human, o) => NOVICE_BAGS[id] || (o.behavior === 'escort' || o.ally ? '' : o.boss ? 'bag_12:0.5 bag_16:0.4' : o.elite ? 'bag_10:0.35 bag_12:0.25 bag_16:0.05' : human ? 'bag_8:0.04 bag_10:0.03 bag_12:0.012' : 'bag_6:0.02 bag_8:0.015 bag_10:0.008');

/** Населеност на дивото по области: числата в списъците са съотношения между видовете, това ги прави бройки в света. */
const WILD = { ongal: 4, veregava: 1, ludogorie: 5.5, coast: 4.1, danube: 10.9, balkan: 6.0, thrace: 10.5, strandzha: 4.9, rhodope: 8.6, rila: 6.2 };
/** Самотници и стадни: най-голямата група. Четворки има само в лагери и бърлоги (ai-spawn.js). */
const SOLO = [1, 2], HERD = [1, 3], PACK = [1, 4];
function mob(id, name, level, regions, count, shape, colors, loot, o = {}) {
  const { hp = 1, dps = 1, as = 2, model, armor, gold, xp = 1, bags, ...rest } = o;
  const [a, b] = level, mid = (a + b) / 2, rank = o.boss ? 22 : o.elite ? 5 : 1;
  const human = shape === 'humanoid', plain = !o.boss && !o.elite && !o.dungeon, soft = plain ? (a >= 6 && a <= 7 ? STEP_UP : 1) : 1, kh = plain ? SOLO_HP * soft : 1, kd = plain ? SOLO_DPS * soft : 1;
  return { id, name, level, hp: Math.round(HP(a) * hp * kh * (o.boss || o.dungeon ? 1 : GEAR_HP)), damage: Math.round(DPS(a) * dps * kd * as * (o.boss || o.dungeon ? 1 : GEAR_DPS) * 10) / 10, attackSpeed: as, range: 2.6, speed: 5.6, aggro: 13, behavior: 'hostile', leash: 45,
    armor: Math.round((armor ?? 4) * a), xp: Math.round(XP(mid) * xp * rank), gold: gold || (human || o.elite || o.boss ? [Math.ceil(mid * 0.5 * Math.sqrt(rank)), Math.ceil(mid * 1.1 * Math.sqrt(rank))] : [0, Math.ceil(mid * 0.35)]),
    regions, count: count > 1 && !o.elite && !o.boss ? Math.round(count * (o.poi ? 1.2 : WILD[regions[0]])) : count, pack: o.elite || o.boss || !count ? [1, 1] : HERD,
    loot: drop(loot + ' ' + (bags ?? bagsOf(id, human, o))), ...rest,
    model: { shape, color: colors[0], color2: colors[1], scale: 1, ...model } };
}
/** Един от списъка, най-много: записите с еднакъв pick делят едно хвърляне (G.rollLoot). Сборът на chance е шансът да падне нещо; 1 = сигурно. */
const pick = (group, total, ids) => ids.split(' ').map((item, i, l) => ({ item, chance: total / l.length, min: 1, max: 1, pick: group }));
const passive = { behavior: 'passive', aggro: 0 }, neutral = { behavior: 'neutral', aggro: 0 };
const ab = (...list) => list.map(([id, every, hpBelow]) => (hpBelow ? { id, every, hpBelow } : { id, every }));

// ---------- плячка за малките места ----------
/** Сини и епични за малките места. Именуван враг: едно допълнително хвърляне с шанс 0.2; бос на олтар: 0.45. В подземията влизат в досегашното хвърляне. */
const SPECIAL = {
  krivozub: 'u_krivozub_bristle', voivoda_dragul: 'u_dragul_bracers', shtipan: 'u_shtipan_pearls', kapitan_kosta: 'u_kosta_gloves', getski_tsar: 'u_tsar_torque', sivogriva: 'u_sivogriva_boots',
  avarski_kapkan: 'u_bayandur_belt', kamenen_velikan: 'u_velikan_pebble', kriva_lapa: 'u_lapa_gloves', kentarh_leontii: 'u_leontii_ring', pepelen_starets: 'u_pepel_pouch', zalmoks: 'u_zalmoks_ring', rosina: 'u_rosina_shoes', ispolin: 'u_ispolin_shoulders',
  boss_karakondzhul: 'e_kk_boots e_kk_night', boss_lamya: 'e_lamya_gloves e_lamya_necklace', boss_hala: 'e_hala_shoulders e_hala_bracelets e_hala_thunder', boss_strateg: 'e_strateg_shoulders e_strateg_ring',
  boss_vampir: 'e_vampir_gloves e_vampir_ring', boss_zmey: 'e_zmey_gauntlets e_zmey_belt e_zmey_heart',
  d_boss_carica: 'u_carica_gloves u_carica_ring e_carica_belt e_carica_ring', d_boss_dromihet: 'u_dromihet_boots u_dromihet_coin e_dromihet_bracers e_dromihet_cup',
  d_boss_smokinya: 'u_smokinya_belt u_smokinya_tooth e_smokinya_bracers e_smokinya_necklace', d_boss_zmeitsa: 'u_zmeitsa_shawl u_zmeitsa_ring e_zmeitsa_shoulders e_zmeitsa_ring',
  d_boss_kastrofilak: 'u_kastro_gauntlets u_kastro_chain e_kastro_boots e_kastro_belt', d_boss_mornik: 'u_mornik_cuffs u_mornik_conch e_mornik_shoes e_mornik_necklace e_mornik_tear',
};
/** Кой какво носи: хора и мъртви воини тежко и пръстени, зверове кожа, духове плат и накити. Едно хвърляне на враг, най-много един предмет. */
const CARRY = { humanoid: 'heavy ring_a ring_b', skeleton: 'heavy neck ring_a', golem: 'heavy ring_b', troll: 'heavy trinket_b', karakondzhul: 'cloth trinket_a trinket_b', wraith: 'cloth trinket_a neck', samodiva: 'cloth neck trinket_b', slime: 'cloth ring_b', treant: 'cloth trinket_b', crab: 'leather neck' };
const BODY = ['shoulders', 'wrist', 'hands', 'waist', 'feet'], TIER_FROM = [2, 6, 10, 14, 18];
/** Сините от майсторите по степени: падат и от врагове, според рядкостта на вида. */
const BLUES = [
  [7, 'm_boar_helm m_wolf_shoulders m_shell_necklace m_martenitsa_cuffs m_survachka m_navi_staff'],
  [11, 'm_enyov_wreath m_falconer_bracer m_pafti_belt m_ram_shoulders m_tamga_ring m_tamga_shield m_wolf_cape m_stone_mace'],
  [15, 'm_bark_staff m_falcon_bow m_red_muska m_rider_boots m_rune_torque m_silk_vest m_silver_mail'],
  [99, 'm_edelweiss_shawl m_ember_amulet m_ember_bells m_ember_ring m_glass_dagger m_scale_gauntlets m_silent_boots m_veil_robe']];
/** Рядкост на вида спрямо сто създания по света: колкото по-малко са, толкова по-добра плячка (вълците 0.5, най-редките 5). */
export const rarity = (count) => Math.min(5, Math.max(0.5, 100 / Math.max(1, count)));
function smallLoot(m) {
  if (m.ally || m.behavior === 'escort' || m.behavior === 'passive' || m.dungeon && !m.elite && !m.boss) return [];
  const own = SPECIAL[m.id]; if (m.boss) return m.dungeon ? [] : pick('special', 0.45, own);
  const tier = TIER_FROM.filter((il) => il <= Math.max(2, m.level[1])).length, [body, ...jewels] = (CARRY[m.model.shape] || 'leather trinket_a').split(' ');
  const common = [...BODY.map((s) => `${body}_${s}_${tier}`), ...jewels.map((j) => `${j}_${tier}`)].join(' ');
  return [...(own ? pick('special', 0.2, own) : []), ...pick('small', m.dungeon ? 0.04 : m.elite ? 0.4 : 0.03 * rarity(m.count), common),
    ...(m.dungeon ? [] : pick('blue', m.elite ? 0.25 : 0.01 * rarity(m.count), BLUES.find(([to]) => (m.level[0] + m.level[1]) / 2 <= to)[1]))];
}

/** Онгъл: началната земя, нива 1–10. На север от вала са зверове за 1–6, при реката ромеи за 4–9, отвъд Дунав е за 8–10. Щурмът на вала вика същите ромеи (ai-defend). */
const ONGAL = [
  mob('ongal_kosuta', 'Лиманска кошута', [1, 2], ['ongal'], 9, 'deer', ['#b07c44', '#f0e4cc'], 'meat:1:1-2 hide:0.9 horn:0.08', { habitat: 'open', ...passive, hp: 0.46, dps: 0.4, speed: 5, xp: 0.6 }),
  mob('ongal_gligan', 'Лимански глиган', [1, 2], ['ongal'], 22, 'boar', ['#4e3e30', '#8a7458'], 'meat:0.9:1-2 hide:0.8 fang:0.15 bone:0.4', { ...neutral, dps: 0.74, respawn: 35, model: { scale: 0.85 } }),
  mob('ongal_valk', 'Тръстиков вълк', [1, 3], ['ongal'], 26, 'wolf', ['#8a8468', '#d0c8ac'], 'hide:0.7 wool:0.7:1-2 fang:0.3 meat:0.4 bone:0.3', { pack: PACK, habitat: 'forest', dps: 1.05, as: 1.7, speed: 6.2 }),
  mob('ongal_orel', 'Лимански орел', [2, 3], ['ongal'], 14, 'eagle', ['#5e4a34', '#efe8d8'], 'feather:1:1-2 meat:0.3', { pack: SOLO, habitat: 'open', ...neutral, hp: 0.85, as: 1.6, speed: 7, respawn: 45 }),
  mob('ongal_smok', 'Блатен смок', [2, 3.5], ['ongal'], 20, 'drake', ['#4a6a4a', '#b8b060'], 'hide:0.7 venom:0.25 bone:0.4 meat:0.4 reed:0.4:1-2', { pack: SOLO, habitat: 'water', ...neutral, model: { scale: 0.5 }, abilities: ab(['mob_venom', 9]) }),
  mob('ongal_elen', 'Рогат елен', [2.5, 4], ['ongal'], 20, 'deer', ['#7a5230', '#e8d8b8'], 'horn:0.7 meat:1:1-3 hide:0.9 bone:0.6', { pack: SOLO, habitat: 'forest', ...neutral, hp: 0.9, dps: 0.85, speed: 6, model: { scale: 1.12 } }),
  mob('ongal_tabun', 'Кон от табуна', [2, 3], ['ongal'], 7, 'horse', ['#8a5a34', '#2e2018'], '', { behavior: 'escort', aggro: 0, pack: HERD, poi: ['ongal_pasishte'], xp: 0, gold: [0, 0], speed: 6, model: { herd: true } }), // на Чепа: никой не ги бие, само пасат
  mob('ongal_edinak', 'Вълк единак', [4, 5.5], ['ongal'], 9, 'wolf', ['#5c5a56', '#b8b0a0'], 'hide:0.9 wool:0.8:1-2 fang:0.5 meat:0.5 bone:0.4', { pack: SOLO, habitat: 'forest', as: 1.7, speed: 6.2, model: { scale: 1.08 } }),
  mob('ongal_sekach', 'Дунавски секач', [4, 5.5], ['ongal'], 9, 'boar', ['#3a2c22', '#6e5a44'], 'meat:1:1-3 hide:0.9:1-2 fang:0.4 bone:0.5', { pack: SOLO, habitat: 'open', ...neutral, dps: 0.95, model: { scale: 1.05 } }),
  mob('ongal_razuznavach', 'Ромейски съгледвач', [2.5, 3.5], ['ongal'], 8, 'humanoid', ['#6a5a3a', '#a03a2a'], 'bread:0.3 linen:0.35 feather:0.5:1-2 thread:0.3', { pack: SOLO, poi: ['ongal_vishka'], aggro: 10, hp: 0.85, dps: 0.85, armor: 4, model: { weapon: 'dagger' } }),
  mob('ongal_podpalvach', 'Ромейски подпалвач', [3, 4], ['ongal'], 9, 'humanoid', ['#4a4238', '#c05a20'], 'bread:0.3 linen:0.35 resin:0.4 thread:0.3', { pack: SOLO, poi: ['ongal_trastika'], aggro: 10, hp: 0.9, dps: 0.9, armor: 4, model: { weapon: 'axe' } }),
  mob('ongal_stratiot', 'Стратиот на Константин', [4, 5], ['ongal'], 14, 'humanoid', ['#a02a2a', '#d8b860'], 'bread:0.3 leather:0.3 copper_ore:0.4:1-2 linen:0.3', { poi: ['romei_stan'], aggro: 10, armor: 6, model: { weapon: 'sword' } }),
  mob('ongal_konnik', 'Конник без кон', [4, 5.5], ['ongal'], 7, 'humanoid', ['#8a3028', '#c8a858'], 'bread:0.3 leather:0.5 copper_ore:0.4:1-2 linen:0.3', { pack: HERD, habitat: 'open', aggro: 11, armor: 6, model: { weapon: 'sword' } }),
  mob('ongal_dezertyor', 'Ромейски дезертьор', [4.5, 5.5], ['ongal'], 12, 'humanoid', ['#6a4a3a', '#9a8a6a'], 'bread:0.4 leather:0.4 copper_ore:0.4:1-2 thread:0.3', { poi: ['ongal_oboz'], aggro: 10, armor: 5, model: { weapon: 'axe' } }),
  mob('ongal_strazh', 'Страж на обоза', [4, 5], ['ongal'], 6, 'humanoid', ['#8a2f2a', '#b8a060'], 'bread:0.5 leather:0.3 copper_ore:0.4:1-2 linen:0.3', { poi: ['ongal_koli'], aggro: 9, armor: 6, model: { weapon: 'spear' } }),
  mob('ongal_begach', 'Изостанал ромеец', [4.5, 5.5], ['ongal'], 9, 'humanoid', ['#7a4a34', '#a89868'], 'bread:0.4 leather:0.4 copper_ore:0.5:1-2 linen:0.3', { poi: ['ongal_dol'], aggro: 10, armor: 6, model: { weapon: 'sword' } }),
  mob('ongal_kobila', 'Кобила от дружината', [2, 3], ['ongal'], 6, 'horse', ['#6a4028', '#1e1610'], '', { behavior: 'escort', aggro: 0, pack: HERD, poi: ['ongal_podkova'], xp: 0, gold: [0, 0], speed: 6, model: { herd: true } }), // пасе край юртите в „Подковата“, никой не я бие
  mob('rebra_rak', 'Костен рак', [3.5, 4.5], ['ongal'], 5, 'crab', ['#c9bfa4', '#8a5a44'], 'crab_shell:0.8 meat:0.6 salt:0.4', { pack: SOLO, poi: ['ongal_rebra'], ...neutral, respawn: 45, hp: 0.95, dps: 0.85, speed: 4, armor: 6, abilities: ab(['mob_pinch', 9]) }),
  mob('glava_prilep', 'Прилеп от Главата', [2.5, 3], ['ongal'], 5, 'eagle', ['#3a2e38', '#7a5a5a'], 'fang:0.4 hide:0.5 bone:0.3', { pack: SOLO, poi: ['glava_gnezdo'], respawn: 35, hp: 0.75, dps: 0.8, as: 1.4, aggro: 5, speed: 7, armor: 2, model: { scale: 0.55 } }),
  mob('glava_smok', 'Сляп смок', [2.5, 3], ['ongal'], 3, 'drake', ['#c8d8d0', '#7ab8b0'], 'hide:0.8 venom:0.4 bone:0.4', { pack: SOLO, poi: ['glava_ezero'], respawn: 50, aggro: 5, dps: 0.9, model: { scale: 0.5 }, abilities: ab(['mob_venom', 9]) }),
  mob('glava_pazach', 'Мъхнатият пазач', [3.5, 3.5], ['ongal'], 1, 'golem', ['#5a6a4a', '#8ae0b0'], 'stone:1:3-6 copper_ingot:1:2-3 potion_heal_1:0.6:1-2 bag_8:0.3', { poi: ['glava_legovishte'], elite: true, xp: 0.6, hp: 1.3, dps: 0.6, as: 2.6, armor: 7, speed: 4.4, aggro: 9, model: { scale: 0.85 }, abilities: ab(['mob_slam', 10]) }), // малкият главатар на пещерата
  mob('ongal_kentarh', 'Кентарх Мариан', [5, 5], ['ongal'], 1, 'humanoid', ['#b82a2a', '#f0d070'], 'sword_2:0.3 heavy_head_2:0.25 copper_ingot:1:2-3 potion_heal_1:0.6:1-2', { poi: ['romei_stan'], elite: true, xp: 0.6, hp: 1.3, dps: 0.6, as: 2.4, armor: 8, model: { weapon: 'sword', scale: 1.12 }, abilities: ab(['mob_slam', 10], ['mob_howl', 15, 0.4]) }),
];
/** Верегава: началото на славяните, нива 1–10. До селото са зверовете за 1–4, край реката смоковете, навътре в гората скамарите, най-далеч мечките и единаците. */
const VEREGAVA = [
  mob('ver_kosuta', 'Горска кошута', [1, 2], ['veregava'], 7, 'deer', ['#a06a38', '#efe0c4'], 'meat:1:1-2 hide:0.9 horn:0.08', { habitat: 'open', ...passive, hp: 0.46, dps: 0.4, speed: 5, xp: 0.6 }),
  mob('ver_gligan', 'Горски глиган', [1, 2], ['veregava'], 16, 'boar', ['#463628', '#80684c'], 'meat:0.9:1-2 hide:0.8 fang:0.15 bone:0.4', { ...neutral, dps: 0.74, respawn: 35, model: { scale: 0.85 } }),
  mob('ver_valk', 'Вълк от прохода', [1, 3], ['veregava'], 16, 'wolf', ['#6e6a62', '#c4beb0'], 'hide:0.7 wool:0.7:1-2 fang:0.3 meat:0.4 bone:0.3', { habitat: 'forest', dps: 1.05, as: 1.7, speed: 6.2 }),
  mob('ver_smok', 'Речен смок', [2, 3.5], ['veregava'], 9, 'drake', ['#3f5f52', '#a8b070'], 'hide:0.7 venom:0.25 bone:0.4 meat:0.4 reed:0.4:1-2', { pack: SOLO, habitat: 'water', ...neutral, model: { scale: 0.5 }, abilities: ab(['mob_venom', 9]) }),
  mob('ver_elen', 'Планински елен', [2.5, 4], ['veregava'], 9, 'deer', ['#6e4628', '#e0ceac'], 'horn:0.7 meat:1:1-3 hide:0.9 bone:0.6', { pack: SOLO, habitat: 'forest', ...neutral, hp: 0.9, dps: 0.85, speed: 6, model: { scale: 1.12 } }),
  mob('ver_skamar', 'Скамар', [3, 4.5], ['veregava'], 14, 'humanoid', ['#4e4636', '#8a5a34'], 'bread:0.3 linen:0.35 leather:0.3 thread:0.3', { habitat: 'forest', aggro: 10, hp: 0.95, dps: 0.95, armor: 4, model: { weapon: 'axe' } }), // балканските разбойници от изворите (VI и VIII век)
  mob('ver_nadziratel', 'Надзирател на Лупин', [4.5, 5.5], ['veregava'], 7, 'humanoid', ['#3e3630', '#7a3a2a'], 'copper_ore:0.5:1-2 leather:0.4 bread:0.3', { poi: ['ver_salove'], aggro: 8, armor: 5, model: { weapon: 'mace' } }),
  mob('ver_lupin', 'Лупин', [5, 5], ['veregava'], 1, 'humanoid', ['#5a2a2a', '#c8a050'], 'axe_2:0.3 leather_chest_2:0.25 copper_ingot:1:2-3 potion_heal_1:0.6:1-2', { poi: ['ver_salove'], elite: true, xp: 0.6, hp: 1.25, dps: 0.52, as: 2.4, armor: 8, model: { weapon: 'axe', scale: 1.12 }, abilities: ab(['mob_slam', 10], ['mob_howl', 15, 0.4]) }),
  mob('ver_mechka', 'Хемуска мечка', [4, 5.5], ['veregava'], 7, 'bear', ['#4a3422', '#8a6a48'], 'meat:1:1-3 hide:0.9:1-2 fang:0.4 bone:0.5', { pack: SOLO, habitat: 'forest', ...neutral, dps: 0.95 }),
  mob('ver_edinak', 'Сив единак', [4, 5.5], ['veregava'], 7, 'wolf', ['#54524e', '#a8a298'], 'hide:0.9 wool:0.8:1-2 fang:0.5 meat:0.5 bone:0.4', { pack: SOLO, habitat: 'forest', as: 1.7, speed: 6.2, model: { scale: 1.08 } }),
];
// Водачите в главната история (Драгул, Едноухия, Леонтий, змеиците) са по силите на сам герой едно ниво над поръката; страничните искат приятел (tests/data.test.js).
const LUDOGORIE = [
  mob('kosuta', 'Кошута', [5, 6], ['ludogorie'], 26, 'deer', ['#a8743c', '#f0e4cc'], 'meat:1:1-2 hide:0.9 horn:0.08', { habitat: 'forest', ...passive, hp: 0.48, dps: 0.4, speed: 5, xp: 0.6 }),
  mob('gligan', 'Млад глиган', [5, 6], ['ludogorie'], 62, 'boar', ['#5a4030', '#8a6a50'], 'meat:0.9:1-2 hide:0.8 fang:0.15 bone:0.4', { ...neutral, dps: 0.78, respawn: 40, model: { scale: 0.85 } }),
  mob('valk', 'Сив вълк', [5.5, 6.5], ['ludogorie'], 34, 'wolf', ['#7a7a78', '#c8c4bc'], 'hide:0.7 wool:0.7:1-2 fang:0.3 meat:0.4 bone:0.3', { pack: PACK, habitat: 'forest', dps: 1.1, as: 1.7, speed: 6.2 }),
  mob('stopan', 'Смок стопанин', [5.5, 6.5], ['ludogorie'], 14, 'drake', ['#5a7a3a', '#d8c860'], 'hide:0.7 venom:0.25 bone:0.4 meat:0.4', { pack: SOLO, habitat: 'open', ...neutral, model: { scale: 0.5 }, abilities: ab(['mob_venom', 9]) }),
  mob('nava', 'Нава', [5.5, 7], ['ludogorie'], 18, 'wraith', ['#a8a0d0', '#e8e4ff'], 'navi_dust:0.8:1-2 feather:0.5:1-2 bone:0.2', { pack: SOLO, habitat: 'forest', night: true, hp: 0.85, dps: 0.9, range: 2.6, model: { scale: 0.8 }, abilities: ab(['mob_shadowbolt', 9]) }),
  mob('karakondzhulche', 'Караконджулче', [6, 7], ['ludogorie'], 20, 'karakondzhul', ['#4a3a4a', '#a05a3a'], 'karakondzhul_claw:0.6 wool:0.6:1-2 bone:0.4 honey:0.1', { habitat: 'forest', night: true, as: 1.8, model: { scale: 0.7 }, abilities: ab(['mob_howl', 12, 0.5]) }),
  mob('razboinik', 'Разбойник', [5.5, 7], ['ludogorie'], 14, 'humanoid', ['#6a4a30', '#8a2a20'], 'bread:0.25 leather:0.3 copper_ore:0.4:1-2 thread:0.3:1-2', { pack: PACK, poi: ['camp_razboinici'], aggro: 9, armor: 6, model: { weapon: 'axe' } }),
  mob('voivoda_dragul', 'Войводата Драгул', [6.5, 6.5], ['ludogorie'], 1, 'humanoid', ['#4a3020', '#b8862a'], 'axe_2:0.35 copper_ingot:1:2-4 potion_heal_1:0.6:1-2 heavy_head_2:0.25', { poi: ['camp_razboinici'], elite: true, xp: 0.6, hp: 1.3, dps: 0.7, as: 2.4, armor: 8, model: { weapon: 'axe', scale: 1.15 }, abilities: ab(['mob_slam', 10], ['mob_howl', 15, 0.4]) }),
];
const COAST = [
  mob('rak', 'Скален рак', [4, 6], ['coast'], 26, 'crab', ['#c8603a', '#f0c8a0'], 'crab_shell:0.8 meat:0.6 salt:0.5:1-2', { habitat: 'water', ...neutral, hp: 1.05, dps: 0.9, speed: 4, armor: 8, abilities: ab(['mob_pinch', 9]) }),
  mob('morski_orel', 'Морски орел', [5, 7], ['coast'], 16, 'eagle', ['#6a5038', '#f4f0e4'], 'feather:1:2-4 meat:0.3 storm_feather:0.05', { pack: SOLO, habitat: 'high', ...neutral, hp: 0.8, as: 1.6, speed: 7 }),
  mob('vodnik', 'Водник', [6, 8], ['coast'], 24, 'slime', ['#3a7a8a', '#a0e0d8'], 'black_pearl:0.5 slime:0.8:1-2 fish:0.5 reed:0.4:1-3', { habitat: 'water', hp: 1.03, dps: 1.12, speed: 5.4, abilities: ab(['mob_frostbolt', 10]) }),
  mob('pirat', 'Понтийски пират', [6, 8], ['coast'], 17, 'humanoid', ['#3a5a7a', '#d8c8a0'], 'pirate_loot:0.35 fish_soup:0.15 linen:0.4 iron_ore:0.4:1-2 salt:0.4:1-2', { pack: PACK, poi: ['camp_pirati'], hp: 1.03, dps: 1.3, as: 1.7, speed: 6.2, armor: 5, model: { weapon: 'sword' } }),
  mob('kapitan_kosta', 'Капитан Едноухия', [8, 8], ['coast'], 1, 'humanoid', ['#20304a', '#c8a040'], 'dagger_2:0.35 cape_2:0.3 pirate_loot:1:2-4 iron_ingot:0.8:1-3', { poi: ['camp_pirati'], elite: true, xp: 0.6, hp: 1.3, dps: 0.7, as: 1.8, armor: 7, model: { weapon: 'sword', scale: 1.12 }, abilities: ab(['mob_bite', 8], ['mob_slam', 12]) }),
];
const DANUBE = [
  mob('div_kon', 'Див степен кон', [6, 9], ['danube'], 20, 'horse', ['#a07040', '#3a2a1a'], 'hide:1:1-2 wool:0.8:1-3 meat:0.8:1-3 milk:0.4:1-2', { habitat: 'open', ...passive, hp: 0.9, dps: 0.6, speed: 8.5 }),
  mob('stepen_valk', 'Степен вълк', [6, 8], ['danube'], 28, 'wolf', ['#b8a080', '#e8dcc0'], 'hide:0.8 thick_hide:0.2 wool:0.8:1-2 fang:0.5 meat:0.4', { pack: PACK, habitat: 'open', hp: 0.97, dps: 1.34, as: 1.7, speed: 6.4, abilities: ab(['mob_howl', 14, 0.6]) }),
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
  mob('kentarh_leontii', 'Кентарх Леонтий', [14, 14], ['thrace'], 1, 'humanoid', ['#c02a2a', '#f0d070'], 'heavy_chest_4:0.25 sword_4:0.3 imperial_seal:1:2-3 romei_coin:1:2-4 silver_ingot:0.8:1-3', { poi: ['camp_romei_south'], elite: true, xp: 0.6, hp: 1.7, dps: 0.8, as: 2.2, armor: 11, model: { weapon: 'sword', scale: 1.15 }, abilities: ab(['mob_shieldup', 12], ['mob_slam', 10]) }),
  mob('trakiiska_syanka', 'Сянка на тракийски конник', [12, 14], ['thrace'], 16, 'skeleton', ['#c8b890', '#6a3a2a'], 'bone:1:1-3 silver_ore:0.6:1-3 navi_dust:0.7:1-3 silver_ingot:0.12', { pack: PACK, poi: ['barrow_kazanlak'], armor: 7, model: { weapon: 'axe' }, abilities: ab(['mob_bite', 11]) }),
];
const STRANDZHA = [
  mob('payak', 'Странджански паяк', [13, 15], ['strandzha'], 26, 'spider', ['#3a3028', '#c8a040'], 'silk:0.9:1-3 venom:0.6:1-2', { pack: PACK, habitat: 'forest', hp: 0.95, as: 1.7, abilities: ab(['mob_web', 13], ['mob_venom', 9]) }),
  mob('leshnik', 'Лешник', [14, 16], ['strandzha'], 18, 'treant', ['#5a4a2a', '#6a9a3a'], 'living_bark:0.9:1-2 finewood:0.8:1-3 resin:0.6:1-3', { pack: SOLO, habitat: 'forest', hp: 1.15, dps: 0.85, as: 2.6, speed: 4.6, armor: 7, model: { scale: 1.2 }, abilities: ab(['mob_roots', 13], ['mob_slam', 14]) }),
  mob('cheren_nestinar', 'Черен нестинар', [14, 16], ['strandzha'], 14, 'humanoid', ['#2a2020', '#ff7a2a'], 'coal:0.9:2-4 ember_heart:0.12 silver_ingot:0.4 rose_honey:0.15', { pack: PACK, poi: ['camp_nestinari'], dps: 1, model: { weapon: 'staff' }, abilities: ab(['mob_firespit', 9]) }),
  mob('zmeitsa', 'Змеица', [15, 16], ['strandzha'], 6, 'drake', ['#8a3a2a', '#f0a040'], 'zmey_scale:0.8:1-2 dragonglass:0.6:1-2 ember_heart:0.4 thick_hide:0.6', { habitat: 'high', elite: true, xp: 0.6, hp: 1.6, dps: 0.8, as: 2.2, armor: 7, model: { scale: 1.1 }, abilities: ab(['mob_firespit', 8], ['mob_gust', 14]) }),
];
const RHODOPE = [
  mob('valkolak', 'Вълколак', [15, 17], ['rhodope'], 22, 'wolf', ['#3a3438', '#a04030'], 'thick_hide:0.9:1-2 fang:0.9:1-2 wool:0.7:1-3', { pack: PACK, habitat: 'forest', night: true, as: 1.7, speed: 6.8, model: { scale: 1.3 }, abilities: ab(['mob_bite', 9], ['mob_howl', 14, 0.5]) }),
  mob('vampir', 'Вампир', [15, 17], ['rhodope'], 24, 'humanoid', ['#4a2a34', '#c8b8c0'], 'vampire_ash:0.55 navi_dust:0.5:1-2 bone:0.6:1-2 venom:0.3 linen:0.3', { habitat: 'open', hp: 0.9, dps: 0.95, model: { weapon: 'unarmed' }, abilities: ab(['mob_drain', 11]) }),
  mob('peshteren_payak', 'Пещерен паяк', [15, 17], ['rhodope'], 20, 'spider', ['#a8a8b0', '#5a5a6a'], 'silk:0.9:1-3 venom:0.7:1-2', { pack: PACK, habitat: 'high', dps: 1.1, as: 1.7, model: { scale: 1.15 }, abilities: ab(['mob_web', 13]) }),
  mob('brodnik', 'Бродник', [16, 17], ['rhodope'], 14, 'skeleton', ['#b0a890', '#3a5a4a'], 'bone:1:2-4 vampire_ash:0.25 silver_ore:0.5:1-3 navi_dust:0.6:1-2', { poi: ['altar_dyavolsko', 'perperikon'], as: 2.2, model: { weapon: 'axe' }, abilities: ab(['mob_shadowbolt', 11]) }),
  mob('orfeeva_syanka', 'Орфеева сянка', [16, 18], ['rhodope'], 14, 'wraith', ['#7a90c0', '#e8e0ff'], 'navi_dust:1:2-4 silver_ingot:0.4 edelweiss:0.3 staff_4:0.03', { poi: ['perperikon'], hp: 0.93, dps: 0.76, range: 12, abilities: ab(['mob_dance', 14], ['mob_shadowbolt', 8]) }),
];
const RILA = [
  mob('snezhen_valk', 'Белият вълк', [17, 19], ['rila'], 26, 'wolf', ['#e8ecf0', '#9ab0c0'], 'thick_hide:0.9:1-2 wool:0.9:2-4 fang:0.8:1-2 meat:0.5:1-2', { pack: PACK, habitat: 'forest', hp: 1.1, dps: 0.9, as: 1.7, speed: 7, model: { scale: 1.15 }, abilities: ab(['mob_howl', 14, 0.6]) }),
  mob('samodiva_mob', 'Самодива', [17, 19], ['rila'], 16, 'samodiva', ['#f4f8f0', '#a8f0e0'], 'samodiva_veil:0.7 edelweiss:0.6:1-2 silk:0.5:1-3', { ...neutral, poi: ['rila_lakes'], hp: 0.95, range: 12, as: 2, abilities: ab(['mob_dance', 13], ['mob_roots', 15]) }),
  mob('ledena_hala', 'Ледена хала', [17, 19], ['rila'], 22, 'wraith', ['#8ac0e8', '#ffffff'], 'storm_feather:0.4:1-2 edelweiss:0.4 silver_ore:0.7:1-3 samodiva_veil:0.12', { habitat: 'high', hp: 1.25, dps: 0.95, model: { scale: 1.2 }, abilities: ab(['mob_frostbolt', 9]) }),
  mob('zmeyche', 'Змейче', [18, 20], ['rila'], 24, 'drake', ['#d85a2a', '#ffc860'], 'ember_heart:0.55 zmey_scale:0.8:1-3 dragonglass:0.5:1-2', { habitat: 'high', hp: 1.1, dps: 0.85, abilities: ab(['mob_firespit', 9]) }),
  mob('ispolin', 'Леден исполин', [19, 20], ['rila'], 8, 'troll', ['#9ab8d0', '#e8f4ff'], 'stone_heart:0.9:1-2 silver_ingot:1:1-3 dragonglass:0.8:1-3 axe_5:0.05', { poi: ['vihren', 'vitosha'], elite: true, hp: 2.6, dps: 1.4, as: 2.8, speed: 4.8, armor: 9, model: { scale: 1.6 }, abilities: ab(['mob_slam', 10], ['mob_frostbolt', 13]) }),
];
// Именувани елити: един на света, със своя плячка (u_*). Искат приятел или две нива отгоре.
const ELITES = [
  mob('krivozub', 'Кривозъб', [7, 7], ['ludogorie'], 1, 'boar', ['#3a2a20', '#c8b8a0'], 'u_krivozub_fang:0.4 meat:1:3-6 hide:1:2-4 fang:1:1-3', { ...neutral, poi: ['srebarna'], elite: true, hp: 2.4, dps: 1.35, as: 2.2, armor: 7, model: { scale: 1.35 }, abilities: ab(['mob_gore', 11], ['mob_slam', 13]) }),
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
  ...when('veregava', [mob('ver_konnik', 'Воин на Сабан', [3.5, 4.5], ['veregava'], 0, 'humanoid', ['#8a3a2e', '#caa05a'], '', { behavior: 'neutral', ally: true, aggro: 0, leash: 400, xp: 0, gold: [0, 0], hp: 0.8, dps: 0.3, armor: 8, model: { weapon: 'sword', race: 'bulgar', sex: 'm' } }), traveler('putnik_vitan', 'Витан', 5, 'veregava', ['#8a6a4a', '#d8c8a0'], {}), traveler('putnik_radenka', 'Раденка', 5, 'veregava', ['#b85a4a', '#efe0c0'], { sex: 'f', kid: true, scale: 0.68 })]),
  // Първата нощ (quests/nachalo.js): идват само с вълните
  mob('n_kentarh', 'Кентарх Прокъл', [3, 4], ['ongal'], 0, 'humanoid', ['#b82a2a', '#f0d070'], 'copper_ore:1:1-2 bread:0.6', { elite: true, xp: 0.3, hp: 1.1, dps: 0.6, as: 2.4, armor: 6, model: { weapon: 'sword', scale: 1.1 }, abilities: ab(['mob_slam', 12]) }),
  mob('n_konnik', 'Конник на Аспарух', [1, 5], ['ongal'], 0, 'humanoid', ['#8a3a2e', '#caa05a'], '', { behavior: 'neutral', ally: true, aggro: 0, leash: 400, xp: 0, gold: [0, 0], hp: 0.8, dps: 0.3, armor: 8, model: { weapon: 'sword', race: 'bulgar', sex: 'm' } }),
  mob('n_stan', 'Жена от стана', [1, 5], ['ongal'], 0, 'humanoid', ['#a8583a', '#e8d8b0'], '', { behavior: 'neutral', ally: true, aggro: 0, leash: 400, xp: 0, gold: [0, 0], hp: 0.8, dps: 0.1, armor: 0, model: { race: 'bulgar', sex: 'f' } }),
  traveler('putnik_irna', 'Ирна с покъщнината', 5, 'ongal', ['#a8583a', '#e8d8b0'], { race: 'bulgar', sex: 'f' }),
  traveler('putnik_malka', 'Малка с кошницата', 3, 'ongal', ['#c8b080', '#a03028'], { sex: 'f', kid: true, scale: 0.68 }),
  traveler('putnik_kulin', 'Кулин Каменоделеца', 5.5, 'ludogorie', ['#8a7a60', '#c8b890'], { race: 'bulgar' }),
  traveler('putnik_kalinka', 'Калинка от хорото', 6, 'ludogorie', ['#c03028', '#f6efe0'], { sex: 'f', kid: true, scale: 0.68 }),
  traveler('putnik_vardan', 'Вардан Търговеца', 6, 'coast', ['#6a3a6a', '#d8b24a'], { race: 'romei' }),
  traveler('putnik_prokopii', 'Прокопий Писаря', 9, 'coast', ['#5a4a3a', '#efe6d2'], { race: 'romei' }),
  traveler('putnik_kuber', 'Кубан, раненият багатур', 13, 'thrace', ['#8a8a88', '#a02a2a'], { race: 'bulgar', weapon: 'sword' }, { speed: 3, dps: 0.7, armor: 10 }),
  traveler('putnik_ruzha', 'Ружа, булката', 15, 'strandzha', ['#e8e0d0', '#c0202a'], { race: 'thracian', sex: 'f' }),
];
const boss = (id, name, L, region, shape, colors, loot, offering, scale, abilities, o = {}) =>
  mob(id, name, [L, L], [region], 0, shape, colors, loot, { boss: true, hp: 13, dps: 2.1, as: 2.4, range: 4, speed: 5.8, aggro: 25, leash: 60, armor: 7, offering, abilities, ...o, model: { scale, ...o.model } });
const BOSSES = [
  boss('boss_karakondzhul', 'Караконджулът', 7, 'ludogorie', 'karakondzhul', ['#3a2a3a', '#c8502a'], 'trophy_karakondzhul:1 e_kk_mask:0.34 e_kk_staff:0.34 e_kk_mace:0.34 navi_dust:1:4-8 copper_ingot:1:3-6', { item: 'karakondzhul_claw', qty: 5 }, 1.9,
    ab(['boss_kk_stomp', 9], ['boss_kk_ride', 15], ['boss_kk_breath', 19], ['boss_kk_call', 34, 0.6]), { hp: 9.5, dps: 1.1 }),
  boss('boss_lamya', 'Триглавата ламя', 9, 'coast', 'lamya', ['#3a6a4a', '#d8c050'], 'trophy_lamya:1 e_lamya_shield:0.34 e_lamya_bow:0.34 e_lamya_cape:0.34 venom:1:3-6 iron_ingot:1:4-8', { item: 'black_pearl', qty: 5 }, 2.2,
    ab(['boss_lamya_breath', 15], ['boss_lamya_tail', 19], ['boss_lamya_thirst', 26, 0.5]), { hp: 11, dps: 1.8 }),
  boss('boss_hala', 'Халата от Хемус', 12, 'balkan', 'wraith', ['#5a7a9a', '#f0f8ff'], 'trophy_hala:1 e_hala_staff:0.34 e_hala_crown:0.34 e_hala_axe:0.34 storm_feather:1:4-8 silver_ingot:1:3-6', { item: 'storm_feather', qty: 5 }, 2.6,
    ab(['boss_hala_bolt', 8], ['boss_hala_storm', 13], ['boss_hala_whirl', 24, 0.6]), { dps: 1.9 }),
  boss('boss_strateg', 'Стратегът на Анатолиците', 14, 'thrace', 'humanoid', ['#b01a2a', '#f0c850'], 'trophy_strateg:1 e_strateg_sword:0.34 e_strateg_mail:0.34 e_strateg_seal:0.34 romei_coin:1:5-10 silver_ingot:1:4-8', { item: 'imperial_seal', qty: 5 }, 1.5,
    ab(['boss_strateg_pilum', 9], ['boss_strateg_fire', 14], ['boss_strateg_guard', 32, 0.7]), { armor: 11, model: { weapon: 'sword' } }),
  boss('boss_vampir', 'Вампирът от Гърлото', 17, 'rhodope', 'humanoid', ['#2a1420', '#c02a3a'], 'trophy_vampir:1 e_vampir_dagger:0.34 e_vampir_coat:0.34 e_vampir_shroud:0.34 vampire_ash:1:4-8 dragonglass:1:3-6', { item: 'vampire_ash', qty: 5 }, 1.6,
    ab(['boss_vampir_mist', 13], ['boss_vampir_bite', 13], ['boss_vampir_feast', 20], ['boss_vampir_brood', 40, 0.7]), { hp: 12, dps: 2, model: { weapon: 'unarmed' } }),
  boss('boss_zmey', 'Змеят на Мусала', 20, 'rila', 'zmey', ['#c83a1a', '#ffc040'], 'trophy_zmey:1 e_zmey_bells:0.34 e_zmey_helm:0.34 e_zmey_wings:0.34 zmey_scale:1:8-14 ember_heart:1:3-6', { item: 'ember_heart', qty: 5 }, 3,
    ab(['boss_zmey_breath', 14], ['boss_zmey_meteor', 11], ['boss_zmey_wings', 23], ['boss_zmey_oath', 21], ['boss_zmey_brood', 40, 0.5]), { hp: 16, dps: 2.3 }),
];
// ---------- Подземия (shared/dungeons.js) ----------
// Числата тук са за пълна дружина от петима. Сървърът ги умножава по броя на влезлите: DUNGEON_SCALE.mob или .boss, [n - 1].
// Проверени със симулация: сам герой със зелени предмети бие група от двама-трима, а боса надвива едва-едва и само ако излиза от кръговете.
export const DUNGEON_SCALE = {
  mob: { hp: [0.21, 0.4, 0.58, 0.75, 0.9], damage: [0.16, 0.29, 0.42, 0.54, 0.65] },
  boss: { hp: [0.18, 0.36, 0.53, 0.69, 0.84], damage: [0.12, 0.27, 0.4, 0.52, 0.63] },
};
const TOMB = ['danube', 'ludogorie'], CAVE = ['danube', 'balkan'], SUNK = ['strandzha'];
const deep = (dungeon, regions) => (id, name, level, shape, colors, loot, o = {}) => {
  const m = mob(id, name, level, regions, 0, shape, colors, loot + (o.elite === false ? '' : ' bag_8:0.05 bag_10:0.06 bag_12:0.03'), { dungeon, elite: true, aggro: 10, armor: 6, xp: 0.36, ...o, hp: 3 * (o.hp ?? 1), dps: 1.9 * (o.dps ?? 1), bags: '' });
  if (o.elite === false) delete m.elite; return m;
};
const lord = (dungeon, regions, last) => (id, name, L, shape, colors, loot, rare, epic, scale, abilities, o = {}) => {
  const m = mob(id, name, [L, L], regions, 0, shape, colors, loot, { dungeon, boss: true, as: 2.4, range: 4, speed: 5.8, aggro: 14, leash: 60, armor: 7, xp: last ? 0.7 : 0.45, abilities, ...o, hp: (last ? 20 : 16) * (o.hp ?? 1), dps: (last ? 3 : 2.7) * (o.dps ?? 1), bags: last ? 'bag_12:0.35 bag_16:0.15' : 'bag_12:0.25 bag_16:0.05', model: { scale, ...o.model } });
  const more = SPECIAL[id].split(' '), of = (k) => more.filter((x) => x.startsWith(k)); // малките места са в същото хвърляне: броят на предметите не расте
  m.loot.push(...pick('rare', 1, [rare, ...of('u_')].join(' ')), ...pick('epic', last ? 0.36 : 0.12, [epic, ...of('e_')].join(' '))); return m;
};
const tomb = deep('grobnica', TOMB), cave = deep('peshtera', CAVE), sunk = deep('krepost', SUNK), minion = { elite: false, hp: 0.3, dps: 0.4, xp: 0.5 };
const DUNGEON = [
  tomb('d_strazh', 'Страж на могилата', [7, 9], 'skeleton', ['#d8c8a0', '#c8a040'], 'bone:1:1-3 iron_ore:0.5:1-2 navi_dust:0.4:1-2 potion_heal_2:0.12 heavy_chest_2:0.04 shield_2:0.04 sword_2:0.04', { armor: 9, model: { weapon: 'sword', scale: 1.12 }, abilities: ab(['d_thrust', 10], ['mob_shieldup', 16]) }),
  tomb('d_zhrec', 'Погребален жрец', [7, 9], 'skeleton', ['#c8c0b0', '#6a4a8a'], 'navi_dust:1:1-3 bone:0.6 linen:0.5:1-2 potion_res_2:0.12 cloth_chest_2:0.05 staff_2:0.04 amulet_2:0.04', { hp: 0.75, dps: 0.75, armor: 3, range: 16, model: { weapon: 'staff', scale: 1.05 }, abilities: ab(['d_heal', 11], ['d_curse', 13], ['mob_shadowbolt', 8]) }),
  tomb('d_kuche', 'Куче от подземния праг', [7, 9], 'wolf', ['#2a2428', '#a89878'], 'bone:0.8:1-2 fang:0.7:1-2 thick_hide:0.4 leather_legs_2:0.04 cape_2:0.04', { hp: 0.7, dps: 0.95, as: 1.5, speed: 7, armor: 4, model: { scale: 1.15 }, abilities: ab(['d_pounce', 9]) }),
  tomb('d_sluga', 'Погребан слуга', [7, 9], 'skeleton', ['#a89c84', '#5a4a3a'], 'bone:1', { ...minion, model: { weapon: 'unarmed', scale: 0.92 } }),
  cave('d_prilep', 'Кръвопиещ прилеп', [12, 14], 'eagle', ['#2e2228', '#6a3a3a'], 'fang:0.7:1-2 thick_hide:0.4 venom:0.3 leather_head_3:0.04 cape_3:0.04', { hp: 0.6, dps: 0.85, as: 1.2, speed: 8, armor: 3, model: { scale: 0.62 }, abilities: ab(['d_screech', 12], ['mob_bite', 9]) }),
  cave('d_smok', 'Пещерен смок', [12, 14], 'drake', ['#5a6a48', '#c8b070'], 'thick_hide:0.9:1-2 venom:0.7:1-2 leather_chest_3:0.04 bow_3:0.04 potion_heal_3:0.1', { armor: 7, as: 1.8, speed: 5.2, model: { scale: 0.8 }, abilities: ab(['d_coil', 12], ['mob_venom', 8]) }),
  cave('d_ognenik', 'Огненик', [12, 14], 'wraith', ['#ff7a2a', '#ffe08a'], 'coal:1:2-4 silver_ore:0.6:1-3 ember_heart:0.08 potion_res_2:0.12 cloth_legs_3:0.04 staff_3:0.04 amulet_3:0.04', { hp: 0.75, dps: 0.7, armor: 3, range: 15, model: { scale: 0.95 }, abilities: ab(['d_embers', 10], ['mob_firespit', 8]) }),
  cave('d_smokche', 'Смокче', [12, 14], 'drake', ['#7a8a4a', '#d8d080'], 'venom:0.5', { ...minion, hp: 0.22, as: 1.6, model: { scale: 0.38 } }),
  cave('d_malko', 'Новоизлюпено змейче', [12, 14], 'drake', ['#e86a3a', '#ffd070'], 'zmey_scale:0.2', { ...minion, model: { scale: 0.5 } }),
  sunk('d_udavnik', 'Удавник', [15, 17], 'skeleton', ['#8aa89a', '#2f5a5a'], 'bone:0.8:1-3 silver_ore:0.6:1-3 salt:0.8:2-4 romei_coin:0.15 potion_heal_3:0.12 heavy_legs_4:0.04 axe_4:0.03', { armor: 8, model: { weapon: 'axe', scale: 1.1 }, abilities: ab(['d_embrace', 9], ['mob_slam', 14]) }),
  sunk('d_rusalka', 'Русалка', [15, 17], 'samodiva', ['#8ad8c8', '#e8fff8'], 'black_pearl:0.7:1-2 silk:0.7:1-2 silver_ingot:0.25 potion_res_3:0.1 cloth_head_4:0.04 staff_4:0.03 amulet_4:0.04', { hp: 0.75, dps: 0.7, armor: 3, range: 14, abilities: ab(['d_song', 14], ['mob_frostbolt', 8]) }),
  sunk('d_rak', 'Рак от крепостния ров', [15, 17], 'crab', ['#3a6a6a', '#e08a5a'], 'crab_shell:1:2-4 black_pearl:0.5 silver_ingot:0.25 shield_4:0.05 heavy_head_4:0.04 mace_4:0.03', { hp: 1.2, dps: 0.95, as: 2.4, speed: 4.4, armor: 12, model: { scale: 1.5 }, abilities: ab(['mob_pinch', 9], ['d_shell', 15, 0.6]) }),
  sunk('d_grebets', 'Удавен гребец', [15, 17], 'skeleton', ['#a8b8a8', '#4a6a6a'], 'salt:0.8:1-2', { ...minion, model: { weapon: 'unarmed', scale: 0.98 } }),
  lord('grobnica', TOMB)('d_boss_carica', 'Царицата на могилата', 8, 'samodiva', ['#e8e0f0', '#d8b24a'], 'navi_dust:1:3-6 silver_ore:1:3-6 potion_heal_2:0.6:1-2', 'u_carica_veil u_carica_needle u_carica_fibula', 'e_carica_wreath e_carica_bow', 1.35,
    ab(['d_carica_gaze', 8], ['d_carica_tears', 12], ['d_carica_wail', 17], ['d_carica_call', 36, 0.66]), { armor: 5, hp: 0.92, dps: 0.85 }),
  lord('grobnica', TOMB, true)('d_boss_dromihet', 'Цар Дромихет', 9, 'skeleton', ['#e8d8a8', '#e8b840'], 'silver_ingot:1:2-5 iron_ingot:1:4-8 potion_heal_2:0.8:1-3', 'u_dromihet_shield u_dromihet_bells u_dromihet_vest u_dromihet_staff', 'e_dromihet_falx e_dromihet_mail e_dromihet_ring', 1.6,
    ab(['d_dromihet_falx', 10], ['d_dromihet_maidens', 13], ['d_dromihet_leap', 18], ['d_dromihet_tribute', 20], ['d_dromihet_call', 36, 0.6]), { armor: 8, hp: 0.88, dps: 0.8, model: { weapon: 'axe' } }),
  lord('peshtera', CAVE)('d_boss_smokinya', 'Змийската майка', 13, 'drake', ['#4a6a3a', '#e0c860'], 'venom:1:3-6 thick_hide:1:3-6 potion_heal_3:0.6:1-2', 'u_smokinya_legs u_smokinya_egg u_smokinya_cape', 'e_smokinya_staff e_smokinya_fang', 1.9,
    ab(['d_smokinya_breath', 11], ['d_smokinya_coil', 13], ['d_smokinya_tail', 17], ['d_smokinya_stare', 19], ['d_smokinya_call', 36, 0.66]), { hp: 0.95, dps: 0.88 }),
  lord('peshtera', CAVE, true)('d_boss_zmeitsa', 'Змеицата от Магурата', 14, 'zmey', ['#7a2a3a', '#ff9a4a'], 'zmey_scale:1:3-6 dragonglass:1:2-5 ember_heart:1:1-2 potion_heal_3:0.8:1-3', 'u_zmeitsa_sword u_zmeitsa_robe u_zmeitsa_bow u_zmeitsa_mace', 'e_zmeitsa_bells e_zmeitsa_shield e_zmeitsa_hood', 1.9,
    ab(['d_zmeitsa_vault', 10], ['d_zmeitsa_breath', 14], ['d_zmeitsa_wings', 19], ['d_zmeitsa_warmth', 20], ['d_zmeitsa_call', 36, 0.6])),
  lord('krepost', SUNK)('d_boss_kastrofilak', 'Комендантът на потъналата порта', 16, 'skeleton', ['#8ab0a0', '#d8a040'], 'silver_ingot:1:3-6 romei_coin:1:2-5 potion_heal_3:0.8:1-3', 'u_kastro_axe u_kastro_helm u_kastro_key', 'e_kastro_mace e_kastro_sword', 1.55,
    ab(['d_kastro_volley', 11], ['d_kastro_hook', 14], ['d_kastro_chain', 16], ['d_kastro_sentence', 19], ['d_kastro_guard', 36, 0.66]), { armor: 10, model: { weapon: 'mace' } }),
  lord('krepost', SUNK, true)('d_boss_mornik', 'Морникът', 17, 'troll', ['#3a7a80', '#b8f0e0'], 'black_pearl:1:4-8 dragonglass:1:3-6 silver_ingot:1:4-8 potion_heal_4:0.6:1-2', 'u_mornik_legs u_mornik_bow u_mornik_staff u_mornik_vest', 'e_mornik_trident e_mornik_cape e_mornik_pearl', 1.9,
    ab(['d_mornik_anchor', 10], ['d_mornik_wave', 14], ['d_mornik_whirl', 18], ['d_mornik_depths', 20], ['d_mornik_call', 36, 0.6])),
];
const ALL = [...ONGAL, ...when('veregava', VEREGAVA), ...LUDOGORIE, ...COAST, ...DANUBE, ...BALKAN, ...THRACE, ...STRANDZHA, ...RHODOPE, ...RILA, ...ELITES, ...TRAVELERS, ...BOSSES, ...DUNGEON];
/** Скоростите по-горе са спрямо тичане 6 м/с; героите вече тичат с 5, затова всички врагове се забавят със същия дял. */
const PACE = 5 / 6;
for (const m of ALL) { m.loot.push(...smallLoot(m)); m.speed = Math.round(m.speed * PACE * 100) / 100; }
// дотук level е мястото по кривата на силата; оттук нататък е нивото, което играчът вижда, и опитът е според него
for (const m of ALL) { const mid = (m.level[0] + m.level[1]) / 2; m.level = m.level.map(stretch); m.xp = Math.round(m.xp * XP((m.level[0] + m.level[1]) / 2) / XP(mid)); }
export const MOBS = byId(ALL);
