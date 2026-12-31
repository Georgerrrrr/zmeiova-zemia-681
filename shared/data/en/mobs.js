// English names of creatures. Folklore names stay as they are.
import { when } from '../../starts.js';
const names = {
  ...when('veregava', { ver_kosuta: 'Forest Doe', ver_konnik: "Saban's Warrior", ver_gligan: 'Forest Boar', ver_valk: 'Wolf of the Pass', ver_smok: 'River Serpent', ver_elen: 'Mountain Stag', ver_skamar: 'Skamar', ver_mechka: 'Haemus Bear', ver_edinak: 'Gray Loner', ver_nadziratel: 'Overseer of Lupin', ver_lupin: 'Lupin', putnik_vitan: 'Vitan', putnik_radenka: 'Radenka' }),
  n_kentarh: 'Kentarch Proclus', n_konnik: 'Rider of Asparuh', n_stan: 'Woman of the Camp', ongal_kosuta: 'Liman Doe', rebra_rak: 'Bone Crab', glava_prilep: 'Bat of the Head', glava_smok: 'Blind Serpent', glava_pazach: 'The Mossy Guardian', ongal_gligan: 'Liman Boar', ongal_valk: 'Reed Wolf', ongal_smok: 'Marsh Serpent', ongal_razuznavach: 'Roman Scout', ongal_stratiot: 'Stratiot of Constantine', ongal_kentarh: 'Kentarch Marian', ongal_orel: 'Liman Eagle', ongal_elen: 'Antlered Stag', ongal_tabun: 'Herd Horse', ongal_begach: 'Roman Straggler', ongal_strazh: 'Supply Guard', ongal_kobila: 'Warband Mare', ongal_edinak: 'Lone Wolf', ongal_sekach: 'Danube Tusker', ongal_podpalvach: 'Roman Firesetter', ongal_konnik: 'Unhorsed Rider', ongal_dezertyor: 'Roman Deserter', putnik_malka: 'Malka with the Basket', putnik_irna: 'Irna with the Bundle',
  kosuta: 'Doe', gligan: 'Young Boar', valk: 'Gray Wolf', stopan: 'Stopan, the House Serpent', nava: 'Nava', karakondzhulche: 'Karakondzhul Imp', razboinik: 'Bandit', voivoda_dragul: 'Voivode Dragul',
  rak: 'Rock Crab', morski_orel: 'Sea Eagle', vodnik: 'Vodnik', pirat: 'Pontic Pirate', kapitan_kosta: 'Captain One-Ear',
  div_kon: 'Wild Steppe Horse', stepen_valk: 'Steppe Wolf', blatnik: 'Blatnik', getski_mrtvets: 'Getic Dead', getski_tsar: 'The Sleepless King', avarin: 'Avar Warrior', avarski_kapkan: 'Kapkhan Bayandur',
  mechka: 'Brown Bear', elen: 'Silverhorn Stag', vihrushka: 'Vihrushka', talasum: 'Talasum', kamenen_velikan: 'Stone Giant',
  chakal: 'Jackal', yuda: 'Field Yuda', stratiot: 'Roman Stratiot', romeiski_strelets: 'Roman Archer', kentarh_leontii: 'Kentarch Leontius', trakiiska_syanka: 'Shade of a Thracian Horseman',
  payak: 'Strandzha Spider', leshnik: 'Leshnik', cheren_nestinar: 'Black Nestinar', zmeitsa: 'Zmeitsa',
  valkolak: 'Valkolak Werewolf', vampir: 'Vampire', peshteren_payak: 'Cave Spider', brodnik: 'Brodnik', orfeeva_syanka: 'Shade of Orpheus',
  snezhen_valk: 'White Wolf', samodiva_mob: 'Samodiva', ledena_hala: 'Ice Hala', zmeyche: 'Zmey Whelp', ispolin: 'Ice Giant',
  krivozub: 'Crooktusk', shtipan: 'Old Pincher', sivogriva: 'Graymane', kriva_lapa: 'Crookpaw', pepelen_starets: 'The Old Man of Ash', zalmoks: 'Zalmox, the Last Priest', rosina: 'Rosina',
  putnik_kulin: 'Kulin the Stonecarver', putnik_kalinka: 'Kalinka from the Dance', putnik_vardan: 'Vardan the Merchant', putnik_prokopii: 'Procopius the Scribe', putnik_kuber: 'Kuban, the Wounded Bagatur', putnik_ruzha: 'Ruzha, the Bride',
  boss_karakondzhul: 'The Karakondzhul', boss_lamya: 'The Three-Headed Lamya', boss_hala: 'The Hala of Hemus', boss_strateg: 'Strategos of the Anatolics', boss_vampir: 'The Vampire of the Throat', boss_zmey: 'The Zmey of Musala',
  d_strazh: 'Barrow Guard', d_zhrec: 'Burial Priest', d_kuche: 'Hound of the Lower Threshold', d_sluga: 'Buried Servant', d_boss_carica: 'The Queen of the Barrow', d_boss_dromihet: 'King Dromichaetes',
  d_prilep: 'Blood Bat', d_smok: 'Cave Serpent', d_ognenik: 'Ognenik, the Walking Fire', d_smokche: 'Snakelet', d_malko: 'Newborn Whelp', d_boss_smokinya: 'The Serpent Mother', d_boss_zmeitsa: 'The Zmeitsa of the Magura',
  d_udavnik: 'Drowned Man', d_rusalka: 'Rusalka', d_rak: 'Moat Crab', d_grebets: 'Drowned Rower', d_boss_kastrofilak: 'Commander of the Sunken Gate', d_boss_mornik: 'Mornik',
};
export default { MOBS: Object.fromEntries(Object.entries(names).map(([id, name]) => [id, { name }])) };
