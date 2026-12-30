// Поръките: главната сага (main:true) и страничните. Текстовете са по области в папка quests/, тук се събират и получават снаряжение за избор.
import { byId } from './util.js';
import { gearChoice } from './quest-gear.js';
import nachalo from './quests/nachalo.js';
import ongal from './quests/ongal.js';
import rodove from './quests/ongal-rodove.js';
import veregava from './quests/veregava.js';
import { when } from '../starts.js';
import ludogorie from './quests/ludogorie.js';
import coast from './quests/coast.js';
import danube from './quests/danube.js';
import dungeons from './quests/dungeons.js';
import balkan from './quests/balkan.js';
import thrace from './quests/thrace.js';
import strandzha from './quests/strandzha.js';
import rhodope from './quests/rhodope.js';
import rila from './quests/rila.js';

/** Снаряжение по избор: две различни места (виж quest-gear.js). Всяка главна поръка дава такова или своя именна вещ, от страничните около половината; водачите и босовете след ниво 11 дават и синя вещ. */
const GEAR = Object.entries({
  // Онгъл: ниските места от ongal-gear.js свършват на ниво 4, оттам нататък стъпало 3, а от ниво 7 междинното
  q_on_nets: 'wrist offhand', q_on_malka: 'ring_b trinket_a', q_on_ships: 'head legs', q_on_reeds: 'hands feet', q_on_horn: 'weapon neck', q_on_siege: 'weapon cape', q_on_emperor: 'chest neck', q_on_riders: 'cape trinket_a', q_on_marian: 'ring_b trinket_b', q_on_deserters: 'offhand ring_a', q_on_dol: 'waist wrist', q_on_danube: 'weapon chest',
  // Верегава: местата вървят както в Онгъла
  ...when('veregava', { q_ver_naves: 'wrist offhand', q_ver_vazhe: 'head legs', q_ver_dah: 'hands feet', q_ver_vitan: 'weapon neck', q_ver_stena: 'weapon cape', q_ver_lupin: 'ring_b trinket_b', q_ver_duma: 'waist wrist', q_ver_koli: 'weapon chest' }),
  // Плиска: първите допълват местата, които Онгълът не е дал за нива 7–10
  q_gligani: 'wrist offhand', q_fire: 'hands feet', q_meat: 'shoulders waist', q_khan: 'head legs', q_beacons: 'chest neck',
  q_wolves: 'cape trinket_a', q_loom: 'hands wrist', q_madara: 'ring_b trinket_b', q_bandits: 'weapon cape', q_dorostol: 'shoulders head', q_kk_hunt: 'trinket_a ring_a', q_dragul: 'offhand chest',
  q_kk_boss: 'weapon neck', q_krivozub: 'legs chest', q_bows: 'wrist shoulders', q_odesos: 'neck ring_b', q_feathers: 'trinket_b ring_a',
  // стъпало 11
  q_vodnici: 'feet hands', q_e_vardan: 'legs wrist', q_severi: 'neck ring_a', q_shtipan: 'ring_b offhand', q_pirates: 'blue weapon', q_chronicle: 'shoulders waist', q_getae: 'head shoulders', q_d_grobnica: 'chest offhand',
  q_e_prokopii: 'wrist legs', q_lamya: 'weapon charm', q_sivogriva: 'token cape', q_getae_king: 'blue charm', q_d_dromihet: 'offhand token', q_tribes: 'head chest', q_ore: 'ring_a trinket_a',
  // стъпало 19
  q_avars: 'weapon legs', q_pass: 'feet waist', q_silver_deer: 'trinket_b ring_b', q_talasum: 'wrist head', q_kapkan: 'weapon offhand', q_storm: 'hands feet', q_giants: 'token trinket_a', q_hala: 'blue weapon', q_kriva_lapa: 'blue cape',
  q_treaty: 'neck cape', q_d_peshtera: 'chest legs', q_barrows: 'neck ring_a', q_stratioti: 'chest shoulders', q_kentarh: 'charm offhand', q_d_zmeitsa: 'weapon token',
  // стъпало 28
  q_spiders: 'chest head', q_nestinari: 'feet cape', q_zmeitsa: 'weapon charm', q_pepel: 'offhand token', q_d_krepost: 'head shoulders', q_vampires: 'neck trinket_a',
  q_d_mornik: 'weapon charm', q_vampir_boss: 'blue offhand', q_zalmoks: 'ring_b token', q_serdika: 'shoulders waist',
  // стъпало 36
  q_ice_halas: 'chest legs', q_white_wolf: 'shoulders hands', q_veil: 'neck head', q_stroil: 'feet waist', q_rosina: 'charm trinket_b', q_giants_ice: 'weapon offhand', q_nest: 'wrist trinket_a', q_zmey: 'blue weapon',
});
/** Нова област = нов файл в quests/ и едно име тук. */
export const QUESTS = byId([...nachalo, ...ongal, ...rodove, ...veregava, ...ludogorie, ...coast, ...danube, ...dungeons, ...balkan, ...thrace, ...strandzha, ...rhodope, ...rila]);
for (const [id, slots] of GEAR) QUESTS[id].rewards.choice = gearChoice(QUESTS[id].level, slots);
