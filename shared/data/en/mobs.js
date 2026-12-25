// English names of creatures. Folklore names stay as they are.
const names = {
  kosuta: 'Doe', gligan: 'Young Boar', valk: 'Gray Wolf', stopan: 'Stopan, the House Serpent', nava: 'Nava', karakondzhulche: 'Karakondzhul Imp', razboinik: 'Bandit', voivoda_dragul: 'Voivode Dragul',
  rak: 'Rock Crab', morski_orel: 'Sea Eagle', vodnik: 'Vodnik', pirat: 'Pontic Pirate', kapitan_kosta: 'Captain One-Ear',
  div_kon: 'Wild Steppe Horse', stepen_valk: 'Steppe Wolf', blatnik: 'Blatnik', getski_mrtvets: 'Getic Dead', getski_tsar: 'The Sleepless King', avarin: 'Avar Warrior', avarski_kapkan: 'Kapkhan Bayandur',
  mechka: 'Brown Bear', elen: 'Silverhorn Stag', vihrushka: 'Vihrushka', talasum: 'Talasum', kamenen_velikan: 'Stone Giant',
  chakal: 'Jackal', yuda: 'Field Yuda', stratiot: 'Roman Stratiot', romeiski_strelets: 'Roman Archer', kentarh_leontii: 'Kentarch Leontius', trakiiska_syanka: 'Shade of a Thracian Horseman',
  payak: 'Strandzha Spider', leshnik: 'Leshnik', cheren_nestinar: 'Black Nestinar', zmeitsa: 'Zmeitsa',
  valkolak: 'Valkolak Werewolf', vampir: 'Vampire', peshteren_payak: 'Cave Spider', brodnik: 'Brodnik', orfeeva_syanka: 'Shade of Orpheus',
  snezhen_valk: 'White Wolf', samodiva_mob: 'Samodiva', ledena_hala: 'Ice Hala', zmeyche: 'Zmey Whelp', ispolin: 'Ice Giant',
  boss_karakondzhul: 'The Karakondzhul', boss_lamya: 'The Three-Headed Lamya', boss_hala: 'The Hala of Hemus', boss_strateg: 'Strategos of the Anatolics', boss_vampir: 'The Vampire of the Throat', boss_zmey: 'The Zmey of Musala',
};
export default { MOBS: Object.fromEntries(Object.entries(names).map(([id, name]) => [id, { name }])) };
