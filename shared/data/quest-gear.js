// Избор на снаряжение за поръките след Онгъла: две места → по един предмет от най-високото стъпало, което нивото на поръката вече позволява.
import { stretch } from '../scale.js';
import { WEAR } from './ongal-gear.js';
import { midItem } from './mid-gear.js';
/** Нивата на петте стъпала в стълбиците (items.js, TIER_IL): 3, 11, 19, 28, 36. */
export const STEPS = [2, 6, 10, 14, 18].map(stretch);
export const stepAt = (level) => STEPS.filter((l) => l <= level).length;
const OFF = { warrior: 'shield', berserker: 'bells' };
const JEWELS = new Set(['cape', 'neck', 'ring_a', 'ring_b', 'trinket_a', 'trinket_b']);
/** Сините вещи за водачи и босове, по стъпало: blue е за вида броня, charm и token ги носи всеки. Преди ниво 11 сини няма. */
const BLUE = {
  2: { heavy: 'm_boar_helm', leather: 'm_wolf_shoulders', cloth: 'm_martenitsa_cuffs', charm: 'm_shell_necklace', token: 'm_survachka' },
  3: { heavy: 'm_ram_shoulders', leather: 'm_falconer_bracer', cloth: 'm_enyov_wreath', charm: 'm_wolf_cape', token: 'm_tamga_ring' },
  4: { heavy: 'm_silver_mail', leather: 'm_silk_vest', cloth: 'm_bark_staff', charm: 'm_rune_torque', token: 'm_red_muska' },
  5: { heavy: 'm_scale_gauntlets', leather: 'm_silent_boots', cloth: 'm_veil_robe', charm: 'm_ember_ring', token: 'm_ember_ring' },
};
const itemFor = (slot, level, cls, [fam, weapon]) => {
  const step = stepAt(level); if (slot === 'blue') return BLUE[step][fam]; if (slot === 'charm' || slot === 'token') return BLUE[step][slot];
  const base = JEWELS.has(slot) ? slot : slot === 'weapon' ? weapon : slot === 'offhand' ? OFF[cls] || 'amulet' : `${fam}_${slot}`, mid = midItem(level, base);
  return mid && mid.level > STEPS[step - 1] ? mid.id : `${base}_${step}`; // между две стъпала има междинно: 7, 15, 23, 32
};
/** 'head legs' и ниво на поръката → { клас: [предмет, предмет] } за rewards.choice. */
export const gearChoice = (level, slots) => Object.fromEntries(Object.entries(WEAR).map(([c, wear]) => [c, slots.split(' ').map((s) => itemFor(s, level, c, wear))]));
