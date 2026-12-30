// English names of places, regions, resource nodes, rivers, lakes and item qualities. modern = today's name.
import { when } from '../../starts.js';
const P = (name, modern) => ({ name, modern });
const named = (o) => Object.fromEntries(Object.entries(o).map(([id, name]) => [id, { name }]));
export default {
  POIS: {
    ...when('veregava', { veregava: P('Veregava', 'Rish Pass'), ver_ogan: P('The Signal Fire', 'The Signal Fire'), ver_koliba: P('Vitan\'s Hut', 'Vitan\'s Hut'), ver_skala: P('Lookout Rock', 'Lookout Rock'), ver_saban: P('Saban\'s Camp', 'Saban\'s Camp'), ver_pateka: P('The Hollow of Ropes', 'The Hollow of Ropes'), ver_salove: P('Lupin\'s Rafts', 'Lupin\'s Rafts'), ver_vir: P('The Quiet Pool', 'The Quiet Pool'), ver_garlo: P('The Throat of the Pass', 'The Throat of the Pass'), ver_kolnik: P('The Wagon Halt', 'The Wagon Halt') }),
    ongal: P('Ongal', 'by Isaccea'), ongal_koli: P('The Bread Wagons', 'The Bread Wagons'), ongal_val: P('The Rampart of Ongal', 'The Rampart of Ongal'), ongal_pasishte: P('The Horse Pastures', 'The Horse Pastures'), ongal_podkova: P('The Horseshoe', 'The Horseshoe'), ongal_porta: P('The Horseshoe Gate', 'The Horseshoe Gate'), ongal_dol: P('The Iron Dale', 'The Iron Dale'), ongal_gledka: P('The Southern Ridge', 'The Southern Ridge'), ongal_mogila: P('The Old Barrow', 'The Old Barrow'), ongal_ribari: P('The Fishing Hamlet', 'The Fishing Hamlet'), ongal_trastika: P('The Burnt Reeds', 'The Burnt Reeds'), ongal_zasada: P('The Hidden Camp', 'The Hidden Camp'), ongal_brod: P('The Ford', 'The Ford'), ongal_oboz: P('The Abandoned Wagons', 'The Abandoned Wagons'), ongal_vishka: P('The Danube Watchtower', 'The Danube Watchtower'), romei_stan: P('The Roman Encampment', 'The Roman Encampment'), noviodunum: P('Noviodunum', 'Isaccea'),
    pliska: P('Pliska', 'Pliska'), odesos: P('Odesos', 'Varna'), dorostol: P('Dorostol', 'Silistra'), prista: P('Sexaginta Prista', 'Ruse'), storgozia: P('Storgozia', 'Pleven'), bononia: P('Bononia', 'Vidin'),
    zikideva: P('Zikideva', 'Veliko Tarnovo'), mesemvria: P('Mesemvria', 'Nessebar'), deultum: P('Deultum', 'Burgas'), beroe: P('Beroe', 'Stara Zagora'), philipopol: P('Philippopolis', 'Plovdiv'), serdika: P('Serdica', 'Sofia'), pautalia: P('Pautalia', 'Kyustendil'),
    altar_madara: P('The Shrine at Madara', 'Madara'), altar_kaliakra: P('Cape Tirizis', 'Kaliakra'), altar_botev: P('Thunder Peak', 'Botev Peak'), altar_trajan: P("Trajan's Gate", "Gate of Trajan"), altar_dyavolsko: P("The Devil's Throat", "Devil's Throat Cave"), altar_musala: P("The Zmey's Nest", 'Musala Peak'),
    barrow_sveshtari: P('The Getic Tomb', 'Sveshtari'), barrow_kazanlak: P('Valley of the Thracian Kings', 'Kazanlak'), camp_avar: P('Avar Camp', 'near Oryahovo'), camp_romei_south: P('Roman Camp', 'near Yambol'), camp_razboinici: P('Bandit Hideout', 'near Shumen'), camp_pirati: P('Pirate Bay', 'near Kavarna'), camp_nestinari: P('Hearth of the Nestinari', 'Balgari'),
    perperikon: P('Perperikon', 'Perperikon'), belogradchik: P('The Stone Giants', 'Belogradchik Rocks'), pobiti_kamani: P('The Standing Stones', 'Pobiti Kamani'), srebarna: P('The Silver Lake', 'Srebarna'), beglik_tash: P('Beglik Tash', 'Beglik Tash'), rila_lakes: P('Lakes of the Samodivas', 'Seven Rila Lakes'), vihren: P('Vihren', 'Vihren Peak'), vitosha: P('Scombrus', 'Vitosha'),
  },
  REGIONS: {
    ...when('veregava', { veregava: { name: 'Veregava', sub: 'The old pass under Haemus, summer of 680' } }),
    ongal: { name: 'Ongal', sub: 'The first camp, summer of 680' }, ludogorie: { name: 'Ludogorie', sub: 'The Land of Asparuh' }, coast: { name: 'Black Sea Coast', sub: 'The Pontic Shore' }, danube: { name: 'Danubian Plain', sub: 'Lower Moesia' }, balkan: { name: 'Balkan Mountains', sub: 'Hemus' },
    thrace: { name: 'Thrace', sub: 'Land of Romans and Roses' }, strandzha: { name: 'Strandzha', sub: 'The Forest of Fires' }, rhodope: { name: 'Rhodopes', sub: 'The Mountain of Orpheus' }, rila: { name: 'Rila and Pirin', sub: 'The Realm of the Zmey' }, sea: { name: 'Black Sea', sub: 'Pontus Euxinus' },
  },
  NODE_TYPES: named({
    tree_oak: 'Oak', tree_beech: 'Beech', tree_pine: 'Pine', tree_spruce: 'Spruce', tree_birch: 'Birch', tree_dead: 'Withered Tree', rock: 'Rock', flint: 'Flint', branch: 'Fallen Branch',
    supply: 'Sacks of Grain', copper_vein: 'Copper Vein', iron_vein: 'Iron Vein', silver_vein: 'Silver Vein', obsidian_vein: 'Dragonglass', bush_berry: 'Raspberry Bush', mushroom: 'Porcini Mushroom', herb_sage: 'Wild Savory', herb_edelweiss: 'Edelweiss', herb_rose: 'Wild Rose', reed: 'Reeds', salt: 'Sea Salt', fish_spot: 'School of Fish',
  }),
  RIVERS: named({ struma: 'Struma', danube: 'Danube', kiliya: 'Chilia Branch', maritsa: 'Maritsa', tundzha: 'Tundzha', iskar: 'Iskar', ogosta: 'Ogosta', yantra: 'Yantra', kamchiya: 'Kamchiya', arda: 'Arda', mesta: 'Mesta' }),
  LAKES: named({ srebarna: 'Srebarna', rila1: 'The Tear', rila2: 'The Eye', rila3: 'The Kidney', rila4: 'The Twin', rila5: 'The Trefoil', rila6: 'The Fish Lake', rila7: 'The Lower Lake', varna: 'The Lake at Odesos', burgas: 'Vaya' }),
  QUALITY: ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'].map((name) => ({ name })),
};
