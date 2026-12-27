// Рецепти. Стълбиците се пълнят от таблицата MAT, останалите са ръчни. xp = опит в занаята.
import { byId } from './util.js';
import { ITEMS } from './items.js';
import { stretch } from '../scale.js';

/** 'iron_ingot:4 leather:1' → [{item,qty}] ; n = количество според мястото, h = половината. */
const cost = (text, n = 1) => text.split(' ').map((p) => { const [item, q] = p.split(':'); return { item, qty: q === 'n' ? n : q === 'h' ? Math.ceil(n / 2) : +q }; });
const R = (out, qty, mats, station, prof, profLevel, xp, level) => ({ id: out, out: { item: out, qty }, cost: cost(mats), station, prof, profLevel, xp, level: ['weapon', 'armor'].includes(ITEMS[out].type) ? ITEMS[out].level : Math.max(ITEMS[out].level || 1, stretch(level || 1)) }); // level: място по кривата; за оръжие и броня важи нивото на предмета

const TIER_PROF = [0, 0, 1, 20, 40, 60], TIER_XP = [0, 0, 110, 320, 550, 800];
const N = { head: 3, chest: 5, legs: 4, cape: 3, offhand: 3, weapon: 4,
  shoulders: 3, wrist: 2, hands: 2, waist: 2, feet: 2, neck: 2, ring: 1, trinket: 1 };
const CRAFT = { heavy: ['smithing', 'forge'], sword: ['smithing', 'forge'], axe: ['smithing', 'forge'], mace: ['smithing', 'forge'], dagger: ['smithing', 'forge'], bells: ['smithing', 'forge'],
  leather: ['leatherworking', 'workbench'], cape: ['leatherworking', 'workbench'], cloth: ['tailoring', 'loom'],
  bow: ['woodcarving', 'workbench'], staff: ['woodcarving', 'workbench'], shield: ['woodcarving', 'workbench'], amulet: ['runes', 'workbench'],
  neck: ['runes', 'workbench'], ring_a: ['smithing', 'forge'], ring_b: ['runes', 'workbench'], trinket_a: ['woodcarving', 'workbench'], trinket_b: ['leatherworking', 'workbench'] };
const METAL = ['wood:n flint:h', 'copper_ingot:n wood:2', 'iron_ingot:n finewood:2', 'silver_ingot:n iron_ingot:2 thick_leather:1', 'dragonglass:n silver_ingot:3 ember_heart:1'];
const MAT = {
  heavy: ['leather:h bone:n', 'copper_ingot:n leather:2', 'iron_ingot:n leather:3', 'silver_ingot:n iron_ingot:2 thick_leather:2', 'zmey_scale:n silver_ingot:3 thick_leather:2'],
  leather: ['leather:h thread:2', 'leather:n wool:n thread:2', 'thick_leather:n thread:3 fang:2', 'thick_leather:n silk:h silver_ingot:1', 'thick_leather:n zmey_scale:h silk:3'],
  cloth: ['linen:h thread:1', 'linen:n thread:3', 'wool_cloth:n linen:2 rose:2', 'wool_cloth:n silk:h silver_ingot:1', 'samodiva_veil:h silk:n edelweiss:2'],
  cape: ['wool:n thread:1', 'leather:n wool:4', 'wool_cloth:n thread:4 rose:1', 'thick_leather:n silk:3', 'zmey_scale:n wool_cloth:3 ember_heart:1'],
  shield: ['wood:n hide:1', 'finewood:n copper_ingot:2', 'finewood:n iron_ingot:3', 'finewood:n silver_ingot:3 iron_ingot:2', 'finewood:n zmey_scale:3 silver_ingot:2'],
  bells: ['bone:n reed:1', 'copper_ingot:n leather:1', 'iron_ingot:n leather:2', 'silver_ingot:n thick_leather:2', 'silver_ingot:n zmey_scale:2 ember_heart:1'],
  amulet: ['hide:1 sage:2', 'copper_ingot:2 navi_dust:2', 'iron_ingot:2 rose:3 navi_dust:2', 'silver_ingot:3 rose:3', 'silver_ingot:2 ember_heart:2 edelweiss:2'],
  sword: METAL, axe: METAL, mace: METAL, dagger: METAL.map((m) => m.replace(':n', ':h')),
  staff: ['wood:n resin:1', 'finewood:n copper_ingot:2', 'finewood:n navi_dust:3 iron_ingot:1', 'living_bark:n silver_ingot:2', 'living_bark:n dragonglass:3 ember_heart:1'],
  bow: ['wood:n thread:2', 'finewood:n horn:1 resin:2', 'finewood:n horn:2 feather:4', 'finewood:n silk:3 silver_ingot:2', 'living_bark:n zmey_scale:2 silk:4'],
};
/** Малките места: по-малко суровина, същите занаяти и нива. */
const SMALL = {
  heavy: ['leather:1 bone:n', 'copper_ingot:n leather:1', 'iron_ingot:n leather:1', 'silver_ingot:n thick_leather:1', 'zmey_scale:n silver_ingot:1'],
  leather: ['leather:h thread:1', 'leather:n wool:2 thread:1', 'thick_leather:n thread:2', 'thick_leather:n silk:2', 'thick_leather:n zmey_scale:1 silk:1'],
  cloth: ['linen:h thread:1', 'linen:n wool:2 thread:1', 'wool_cloth:h rose:2 thread:2', 'wool_cloth:h silk:n', 'samodiva_veil:1 silk:n edelweiss:1'],
  neck: ['stone:3 thread:1', 'copper_ingot:n thread:1', 'iron_ingot:n navi_dust:1', 'silver_ingot:n navi_dust:2', 'zmey_scale:n silver_ingot:1'],
  ring_a: ['bone:3 flint:1', 'copper_ingot:2 feather:1', 'iron_ingot:2 horn:1', 'silver_ingot:2 storm_feather:1', 'dragonglass:2 silver_ingot:1'],
  ring_b: ['wood:3 resin:1', 'copper_ingot:2 sage:2', 'iron_ingot:2 horn:1', 'silver_ingot:2 rose:2', 'silver_ingot:1 ember_heart:1'],
  trinket_a: ['fang:1 thread:1', 'copper_ingot:1 bone:4', 'horn:2 venom:1', 'silver_ingot:1 finewood:3 storm_feather:1', 'dragonglass:2 living_bark:1'],
  trinket_b: ['sage:3 thread:1', 'leather:1 navi_dust:3', 'thick_leather:1 rose:3', 'silver_ingot:1 thick_leather:1 sage:3', 'edelweiss:3 silk:1'],
};
const SMALL_SLOTS = ['shoulders', 'wrist', 'hands', 'waist', 'feet', 'neck', 'ring', 'trinket'];
const ladders = Object.values(ITEMS).filter((it) => it.family && it.tier >= 1 && /_[1-5]$/.test(it.id)).map((it) => {
  const [prof, station] = CRAFT[it.family], t = it.tier;
  return { id: it.id, out: { item: it.id, qty: 1 }, cost: cost((SMALL_SLOTS.includes(it.slot) ? SMALL : MAT)[it.family][t - 1], N[it.slot]),
    station: t === 1 ? 'workbench' : station, prof: t === 1 ? null : prof, profLevel: TIER_PROF[t], xp: TIER_XP[t], level: it.level };
});

const TOOLS_AND_BASICS = [
  R('axe_flint', 1, 'wood:3 flint:2', null, null, 0, 0, 1), R('pickaxe_flint', 1, 'wood:3 flint:3', null, null, 0, 0, 1),
  R('axe_copper', 1, 'copper_ingot:3 wood:3', 'forge', null, 0, 0, 5), R('pickaxe_copper', 1, 'copper_ingot:3 wood:3', 'forge', null, 0, 0, 5),
  R('axe_iron', 1, 'iron_ingot:4 finewood:2', 'forge', null, 0, 0, 9), R('pickaxe_iron', 1, 'iron_ingot:4 finewood:2', 'forge', null, 0, 0, 9),
  R('axe_silver', 1, 'silver_ingot:4 finewood:3', 'forge', null, 0, 0, 13), R('pickaxe_silver', 1, 'silver_ingot:4 finewood:3', 'forge', null, 0, 0, 13),
  R('coal', 2, 'wood:3', 'cooking', null, 0, 0, 1),
  R('copper_ingot', 1, 'copper_ore:2 coal:1', 'forge', null, 0, 0, 4), R('iron_ingot', 1, 'iron_ore:2 coal:1', 'forge', null, 0, 0, 8), R('silver_ingot', 1, 'silver_ore:2 coal:1', 'forge', null, 0, 0, 12),
  R('leather', 1, 'hide:2', 'workbench', null, 0, 0, 1), R('thick_leather', 1, 'thick_hide:2 salt:1', 'workbench', null, 0, 0, 8),
  R('thread', 2, 'reed:2', null, null, 0, 0, 1), R('linen', 1, 'reed:4 thread:1', 'workbench', null, 0, 0, 1), R('wool_cloth', 1, 'wool:3 thread:2', 'loom', null, 0, 0, 8),
  R('vial', 2, 'stone:2', 'cooking', null, 0, 0, 1), R('martenitsa', 1, 'thread:2 raspberry:2', null, null, 0, 0, 1),
];
const master = (id, mats, prof, station, profLevel, xp) => R(id, 1, mats, station, prof, profLevel, xp, ITEMS[id].level);
const MASTERWORK = [
  master('m_boar_helm', 'copper_ingot:4 fang:6 leather:2', 'smithing', 'forge', 10, 200),
  master('m_navi_staff', 'finewood:5 navi_dust:8 copper_ingot:2', 'woodcarving', 'workbench', 10, 200),
  master('m_tamga_shield', 'finewood:5 iron_ingot:5 horn:2', 'woodcarving', 'workbench', 30, 480),
  master('m_wolf_cape', 'thick_leather:4 wool:10 fang:8', 'leatherworking', 'workbench', 30, 480),
  master('m_enyov_wreath', 'wool_cloth:3 rose:8 sage:12', 'tailoring', 'loom', 30, 480),
  master('m_stone_mace', 'iron_ingot:6 stone_heart:2 finewood:2', 'smithing', 'forge', 30, 480),
  master('m_falcon_bow', 'finewood:6 storm_feather:6 silver_ingot:3 silk:3', 'woodcarving', 'workbench', 50, 760),
  master('m_silk_vest', 'thick_leather:5 silk:10 silver_ingot:2', 'leatherworking', 'workbench', 50, 760),
  master('m_silver_mail', 'silver_ingot:9 iron_ingot:4 thick_leather:2', 'smithing', 'forge', 50, 760),
  master('m_bark_staff', 'living_bark:8 silver_ingot:3 rose:4', 'woodcarving', 'workbench', 50, 760),
  master('m_veil_robe', 'samodiva_veil:6 silk:6 edelweiss:5', 'tailoring', 'loom', 70, 1000),
  master('m_glass_dagger', 'dragonglass:6 silver_ingot:3 venom:6', 'smithing', 'forge', 70, 1000),
  master('m_ember_amulet', 'ember_heart:5 silver_ingot:4 edelweiss:3', 'runes', 'workbench', 70, 1000),
  master('m_ember_bells', 'silver_ingot:8 ember_heart:4 zmey_scale:3', 'smithing', 'forge', 70, 1000),
  // малките места
  master('m_martenitsa_cuffs', 'linen:2 thread:6 raspberry:4', 'tailoring', 'loom', 10, 200),
  master('m_wolf_shoulders', 'leather:4 fang:4 wool:4', 'leatherworking', 'workbench', 10, 200),
  master('m_survachka', 'horn:1 wool:4 thread:4', 'woodcarving', 'workbench', 10, 200),
  master('m_shell_necklace', 'crab_shell:5 black_pearl:2 thread:3', 'runes', 'workbench', 10, 200),
  master('m_ram_shoulders', 'iron_ingot:4 horn:3 leather:2', 'smithing', 'forge', 30, 480),
  master('m_tamga_ring', 'iron_ingot:3 avar_buckle:1 stone_heart:1', 'smithing', 'forge', 32, 480),
  master('m_falconer_bracer', 'thick_leather:2 feather:8 horn:1', 'leatherworking', 'workbench', 30, 480),
  master('m_pafti_belt', 'wool_cloth:2 silver_ingot:1 rose:4', 'tailoring', 'loom', 30, 480),
  master('m_rider_boots', 'silver_ingot:4 iron_ingot:2 thick_leather:2', 'smithing', 'forge', 50, 760),
  master('m_rune_torque', 'silver_ingot:4 navi_dust:6', 'runes', 'workbench', 50, 760),
  master('m_red_muska', 'thick_leather:2 silk:4 navi_dust:4', 'leatherworking', 'workbench', 50, 760),
  master('m_scale_gauntlets', 'zmey_scale:4 silver_ingot:2 ember_heart:1', 'smithing', 'forge', 70, 1000),
  master('m_silent_boots', 'thick_leather:4 silk:5 vampire_ash:3', 'leatherworking', 'workbench', 70, 1000),
  master('m_edelweiss_shawl', 'silk:5 edelweiss:6 wool_cloth:2', 'tailoring', 'loom', 70, 1000),
  master('m_ember_ring', 'silver_ingot:3 ember_heart:3', 'runes', 'workbench', 70, 1000),
];
// Легендите искат трофеи, не занаят: всеки клас може да изкове своята.
const LEGENDS = [
  R('l_asparuh_sword', 1, 'trophy_zmey:1 trophy_strateg:1 dragonglass:8 silver_ingot:8', 'forge', null, 0, 0, 20),
  R('l_oldman_mace', 1, 'trophy_zmey:1 trophy_karakondzhul:1 stone_heart:4 silver_ingot:8', 'forge', null, 0, 0, 20),
  R('l_perun_staff', 1, 'trophy_zmey:1 trophy_hala:1 living_bark:8 dragonglass:6', 'workbench', null, 0, 0, 20),
  R('l_tangra_bow', 1, 'trophy_zmey:1 trophy_hala:1 living_bark:8 zmey_scale:8', 'workbench', null, 0, 0, 20),
  R('l_banner_staff', 1, 'trophy_zmey:1 trophy_lamya:1 finewood:10 samodiva_veil:5', 'workbench', null, 0, 0, 20),
  R('l_night_dagger', 1, 'trophy_zmey:1 trophy_vampir:1 dragonglass:8 venom:8', 'forge', null, 0, 0, 20),
];
const sew = (slots, mats, profLevel, xp, level) => R('bag_' + slots, 1, mats, 'loom', 'tailoring', profLevel, xp, level);
const BAGS = [ // шивачите шият чанти; босовете и елитите ги носят готови
  sew(6, 'hide:2 thread:2', 1, 80, 1), sew(8, 'linen:3 thread:3', 8, 130, 4), sew(10, 'wool_cloth:4 thread:4 leather:2', 22, 330, 9),
  sew(12, 'thick_leather:5 wool_cloth:3 thread:6', 42, 560, 13), sew(16, 'thick_leather:8 silk:10 silver_ingot:3', 62, 820, 17),
];
const cook = (id, qty, mats, profLevel, xp, level) => R(id, qty, mats, 'cooking', 'cooking', profLevel, Math.round(xp * 1.25), level);
const COOKING = [
  cook('cooked_meat', 1, 'meat:1', 0, 20, 1), cook('cooked_fish', 1, 'fish:1', 0, 22, 1), cook('bread', 2, 'grain:3', 0, 25, 1),
  cook('mushroom_stew', 2, 'mushroom:4 sage:1', 5, 50, 4), cook('pastarma', 2, 'meat:4 salt:1 sage:1', 10, 70, 5), cook('fish_soup', 2, 'fish:3 sage:1 salt:1', 12, 75, 6),
  cook('kumis', 2, 'milk:4 honey:1', 15, 80, 7), cook('honey_porridge', 2, 'grain:4 honey:1 milk:1', 18, 90, 8),
  cook('kurban', 3, 'meat:8 salt:2 sage:3', 30, 160, 11), cook('banitsa', 3, 'grain:8 milk:4 honey:1', 32, 160, 12), cook('rose_honey', 3, 'rose:6 honey:2', 34, 170, 12),
  cook('wedding_roast', 3, 'meat:14 salt:4 sage:4 rose:1', 50, 280, 16), cook('samodiva_tea', 3, 'edelweiss:3 honey:2 sage:4', 52, 290, 16),
  cook('hero_feast', 4, 'wedding_roast:2 fish_soup:2 rose_honey:1 bread:4', 65, 420, 18),
];
const brew = (id, qty, mats, profLevel, xp, level) => R(id, qty, mats, 'cauldron', 'alchemy', profLevel, xp, level);
const rune = (id, qty, mats, profLevel, xp, level) => R(id, qty, mats, 'workbench', 'runes', profLevel, xp, level);
const ALCHEMY_AND_RUNES = [
  brew('potion_heal_1', 3, 'sage:3 raspberry:2 vial:3', 0, 60, 1), brew('potion_res_1', 3, 'mushroom:3 raspberry:2 vial:3', 0, 60, 1), brew('potion_stamina', 3, 'sage:2 honey:1 vial:3', 5, 75, 3),
  brew('potion_heal_2', 3, 'sage:6 honey:1 slime:1 vial:3', 15, 170, 6), brew('potion_res_2', 3, 'navi_dust:3 mushroom:4 vial:3', 15, 170, 8), brew('elixir_swift', 2, 'sage:4 feather:4 vial:2', 18, 170, 6),
  brew('elixir_power', 2, 'horn:1 slime:2 sage:4 vial:2', 25, 260, 9), brew('elixir_armor', 2, 'crab_shell:3 resin:4 vial:2', 25, 260, 9),
  brew('potion_heal_3', 3, 'rose:5 honey:2 venom:1 vial:3', 40, 420, 12), brew('potion_heal_4', 3, 'edelweiss:3 rose:4 venom:1 vial:3', 60, 700, 17), brew('potion_res_3', 3, 'edelweiss:3 navi_dust:4 silk:1 vial:3', 60, 700, 16),
  rune('rune_life', 2, 'stone:4 navi_dust:2 sage:3', 5, 140, 6), rune('rune_storm', 2, 'stone:4 feather:6 iron_ingot:1', 22, 300, 10), rune('rune_wrath', 2, 'stone:4 venom:3 silver_ingot:1', 42, 540, 15),
  // Даровете на босовете са за всички
  ...['karakondzhul', 'lamya', 'hala', 'strateg', 'vampir', 'zmey'].map((b, i) => R('gift_' + b, 5, `trophy_${b}:1 vial:5 ${['navi_dust:3', 'black_pearl:2', 'storm_feather:2', 'imperial_seal:2', 'vampire_ash:2', 'ember_heart:2'][i]}`, 'cauldron', null, 0, 0, [5, 9, 12, 14, 17, 20][i])),
];
export const RECIPES = byId([...TOOLS_AND_BASICS, ...ladders, ...MASTERWORK, ...LEGENDS, ...BAGS, ...COOKING, ...ALCHEMY_AND_RUNES]);
