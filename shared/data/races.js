// Раси. perk: малките дарби на рода, четат се с perk(). Не дават живот, сила и броня: никой род не е по-силен в боя.
import { byId } from './util.js';
export const RACES = byId([
  { id: 'bulgar', name: 'Прабългарин', icon: 'horse',
    desc: 'Степен народ, дошъл с конете, юртите и конската опашка на хан Аспарух. Деца на Тангра, родени на седлото, те превърнаха Онгъла в дом, а победата над ромеите в държава.',
    trait: { name: 'Роден на седлото', desc: 'Яздиш с 5% по-бързо. Викаш коня два пъти по-бързо. Понякога намираш още една кожа от звяр. +5 към кожарство.' },
    perk: { mountSpeed: 1.05, mountCast: 0.5, extraHide: 0.15 }, prof: { leatherworking: 5 },
    look: { fem: 4, def: { hair: 2, beard: 1 }, skins: ['#cf9c6e', '#e6bd92', '#dcae82', '#c48a58', '#b57a4a', '#a06a40', '#8a5632', '#6f4428'], hairColors: ['#1c1512', '#2f2119', '#4a3222', '#6b4a2f', '#0c0a10', '#8a8078'], feature: 'none', eye: '#3a2412', eyes: ['#3a2412', '#5a3a1c', '#7a5a2a', '#4a5a34', '#3e6a86', '#1c1410'] }, abilityId: 'race_bulgar' },
  { id: 'slav', name: 'Славянин', icon: 'leaf',
    desc: 'Хора на реката, нивата и гората. Седемте племена и северите познават всяка билка, а когато родът тръгне заедно, и Хемус отстъпва.',
    trait: { name: 'Силата на рода', desc: 'Храната и отварите действат 10% по-дълго. Понякога береш още една билка. +5 към билкарство.' },
    perk: { food: 1.1, extraHerb: 0.15 }, prof: { herbalism: 5 },
    look: { fem: 3, def: { hair: 1, beard: 3 }, skins: ['#f8dcc4', '#fdeadb', '#f4cdb4', '#f0c0a0', '#e4b592', '#dca684', '#d3a07a', '#bf8a64'], hairColors: ['#ecd08a', '#d8ac5c', '#b07c40', '#7a5230', '#f4e4b4', '#c8743a'], feature: 'none', eye: '#3f86d0', eyes: ['#3f86d0', '#6aa0c8', '#4c8a5a', '#7a8a94', '#7a5a30', '#2f5a8a'] }, abilityId: 'race_slav' },
  { id: 'thracian', name: 'Тракиец', icon: 'mask_kuker',
    desc: 'Последните пазители на могилите. Помнят песните на Орфей, виното на Дионис и имената на царе, които другите народи вече са забравили.',
    trait: { name: 'Кръв на царе', desc: 'Зашеметяването и приковаването те държат 10% по-кратко. Виждаш рудата на малката карта от по-далеч. +5 към рударство.' },
    perk: { stun: 0.9, oreSight: 160 }, prof: { mining: 5 },
    look: { fem: 5, def: { hair: 5, beard: 2 }, skins: ['#bb8556', '#e0b48c', '#cf9a6c', '#c08050', '#a87048', '#94603a', '#7c4c2c', '#643a20'], hairColors: ['#8c3b1f', '#a8542a', '#4a2a18', '#2a1810', '#c9743a', '#5e2414'], feature: 'none', eye: '#4c8a3a', eyes: ['#4c8a3a', '#7a8a34', '#3a6a5a', '#5a3a1c', '#8a5a20', '#4a86a8'] }, abilityId: 'race_thracian' },
  { id: 'romei', name: 'Ромей', icon: 'helmet',
    desc: 'Граждани на Империята, останали в старите градове, когато легионите си тръгнаха. Знаят как се зида стена, как се държи строй и колко струва мирът.',
    trait: { name: 'Имперска школа', desc: 'Купуваш с 5% по-евтино. Снаряжението ти се износва с 30% по-бавно. +5 към ковачество.' },
    perk: { price: 0.95, wear: 0.7 }, prof: { smithing: 5 },
    look: { fem: 0, def: { hair: 0, beard: 0 }, skins: ['#b8985e', '#e0c492', '#d0b07a', '#c2a068', '#a58450', '#8c6c40', '#705230', '#523a22'], hairColors: ['#5b4030', '#3b281c', '#1d1613', '#8d8378', '#7a5a3e', '#b8b0a4'], feature: 'none', eye: '#6a4420', eyes: ['#6a4420', '#3a2412', '#8a6a34', '#4a5a3a', '#5a6a74', '#1c1410'] }, abilityId: 'race_romei' },
  { id: 'zmey', name: 'Змейова кръв', icon: 'flame',
    desc: 'Родени от любовта на змей и мома. Под мишниците им светят люспи, на челото им растат рогца, а жегата не ги гори. Хората ги почитат и малко се боят от тях.',
    trait: { name: 'Огън в жилите', desc: 'Огънят те гори с 5% по-слабо. Дишаш под вода два пъти по-дълго. +5 към руни.' },
    perk: { fire: 0.95, breath: 2 }, prof: { runes: 5 },
    look: { fem: 3, def: { hair: 4, beard: 0 }, skins: ['#7f9a5c', '#4f7a5a', '#a8a050', '#c98a5e', '#b0644a', '#8c3a30', '#6d8594', '#4a4a5c'], hairColors: ['#c24a1c', '#7a1f12', '#1a1210', '#d8b24a', '#1f5a3a', '#e8e0d0'], feature: 'horns', eye: '#ffb020', eyes: ['#ffb020', '#ff6a1a', '#c8e030', '#40d0a0', '#e03020', '#60a0ff'] }, abilityId: 'race_zmey' },
  { id: 'samodiva', name: 'Самодивска кръв', icon: 'moon',
    desc: 'Чеда на самодиви, чието було е било откраднато. Стъпват, без да пречупят тревата, лекуват с роса и чуват хорото, което другите чуват само насън.',
    trait: { name: 'Лунна лекота', desc: 'Нощем извън бой тичаш с 5% по-бързо. Падането боли наполовина. +5 към алхимия.' },
    perk: { nightSpeed: 1.05, fall: 0.5 }, prof: { alchemy: 5 },
    look: { fem: 1, def: { hair: 1, beard: 0 }, skins: ['#dfe2f2', '#fdf3ec', '#e8f0ec', '#c8e4e4', '#bcd0ee', '#d2c4ea', '#f1dccb', '#a8c0cc'], hairColors: ['#b4dcc4', '#dfe8ea', '#f4ecd2', '#b4c0e0', '#d0b4e0', '#7ab8c8'], feature: 'glow', eye: '#5ae0e8', eyes: ['#5ae0e8', '#8ab8ff', '#b48aff', '#8af0b0', '#f0f4ff', '#ffd890'] }, abilityId: 'race_samodiva' },
]);

/** Дарба на рода: perk('romei', 'price') → 0.95; без такава връща d. */
export const perk = (race, k, d = 1) => RACES[race]?.perk?.[k] ?? d;
/** Колко струва стока за този род. */
export const buyCost = (race, price, qty = 1) => Math.ceil(price * qty * perk(race, 'price') - 1e-9);
