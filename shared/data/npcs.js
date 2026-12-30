// NPC и търговци. Стоят в полукръг около площада на всяко селище, с лице към центъра.
import { byId } from './util.js';
import { POIS } from '../geo.js';
import { when } from '../starts.js';
import { INNS, isWalkable } from '../world.js';
import { ITEMS } from './items.js';
/** Цена при търговец: материали и храна 2×, екипировка 2×, поне 2 злато. */
const sell = (...ids) => ids.map((item) => ({ item, price: Math.max(2, Math.round(ITEMS[item].value * 2)) }));
const LOOKS = { bulgar: ['#2f2119', '#e3b48f'], slav: ['#c79a52', '#f1cfae'], thracian: ['#8c3b1f', '#cf9a72'], romei: ['#3b281c', '#e3b48f'], zmey: ['#7a1f12', '#c4785a'], samodiva: ['#e8d49a', '#fbeee2'] };
const N = (id, name, title, city, role, race, sex, classId, greeting, o = {}) => {
  const { hair = 1, beard = sex === 'm' ? 1 : 0, hairColor = LOOKS[race][0], skin = LOOKS[race][1], pitch, rate = 1, ...rest } = o;
  return { id, name, title, city, role, race, classId, greeting, look: { hair, hairColor, skin, beard, sex }, voice: { sex, pitch: pitch ?? (sex === 'm' ? 0.9 : 1.1), rate }, ...rest };
};
const GREY = { hairColor: '#c8c4bc', pitch: 0.8, rate: 0.9 };
const BASIC = ['bread', 'potion_heal_1', 'potion_res_1', 'grain', 'milk', 'thread', 'vial', 'salt', 'bag_6', 'bag_8'];
const FARE = ['bread', 'milk', 'honey', 'cooked_fish', 'raspberry', 'potion_stamina'];
const weapons = (t) => ['sword', 'axe', 'mace', 'dagger', 'staff', 'bow'].map((f) => `${f}_${t}`);
const offhands = (t) => ['shield', 'bells', 'amulet'].map((f) => `${f}_${t}`);
const armor = (t) => ['heavy', 'leather', 'cloth'].flatMap((f) => ['head', 'chest', 'legs'].map((s) => `${f}_${s}_${t}`));
/** Малките места: s = рамене, китки, ръце, кръст или стъпала; украса = врат, пръстени и талисмани. */
const small = (t, ...slots) => ['heavy', 'leather', 'cloth'].flatMap((f) => slots.map((s) => `${f}_${s}_${t}`));
const jewels = (t) => ['neck', 'ring_a', 'ring_b', 'trinket_a', 'trinket_b'].map((f) => `${f}_${t}`);
const travel = (id, name, city, race, sex, greeting, o) => N(id, name, 'Кервани и коне под наем', city, 'travel', race, sex, 'ranger', greeting, o);
const inn = (id, name, city, race, sex, classId, greeting, o) => N(id, name, sex === 'f' ? 'Стопанка на странноприемницата' : 'Стопанин на странноприемницата', city, 'inn', race, sex, classId, greeting, { vendor: sell(...FARE), ...o });

const LIST = [
  // ===== Онгъл, лято 680. Освен хана хората са измислени; имената следват прабългарски надписи или са по техен образец. =====
  N('asparuh_ongal', 'Хан Аспарух', 'Син на Кубрат', 'ongal', 'quest', 'bulgar', 'm', 'warrior', 'Баща ми остави един сноп стрели и петима синове. Аз нося своята стрела дотук.', { at: [2.6, -16.4], yaw: 0.05, hair: 3, beard: 3, pitch: 0.75, rate: 0.9 }),
  N('tamira', 'Тамира', 'Пазителка на огъня', 'ongal', 'quest', 'bulgar', 'f', 'priest', 'Този огън гори откакто тръгнахме. Не аз го пазя, той пази нас.', { at: [3.4, -7.2], yaw: 0.35, hair: 5, hairColor: '#b8b0a4', pitch: 0.95, rate: 0.94 }),
  N('negavon', 'Негавон', 'Първи съгледвач', 'ongal', 'quest', 'bulgar', 'm', 'ranger', 'Тихо. Първо виж, после говори. Така се живее дълго край голяма река.', { at: [10.4, -34.6], yaw: -0.5, hair: 2, beard: 1 }),
  N('ohsun', 'Охсун', 'Майстор на вала', 'ongal', 'trainer', 'bulgar', 'm', 'warrior', 'Дърво, пръст и сол по челото. Друго за един вал не трябва.', { beard: 3, trains: ['woodcarving', 'leatherworking', 'smithing'], at: [-6, 101], yaw: 0.5 }),
  N('sivin', 'Сивин', 'Търговец от керваните', 'ongal', 'vendor', 'bulgar', 'm', 'rogue', 'Дойдох с пълна кола. Ще си тръгна с пълна кола. Ти ще ми помогнеш по средата.', { at: [-7.8, 22.6], yaw: 0.9, beard: 2, vendor: sell(...BASIC, 'axe_flint', 'pickaxe_flint', ...weapons(1), ...offhands(1), ...armor(1)) }),
  travel('korsis', 'Корсис', 'ongal', 'bulgar', 'm', 'Конете ми помнят всеки брод от Днепър дотук. Аз помня по-малко.', { at: [-12.6, 41], yaw: 1.4 }),
  N('zvinitsa', 'Звиница', 'Пазител на знамето', 'ongal', 'quest', 'bulgar', 'm', 'warrior', 'Знаме, огън и коне. Имаш ли ги трите, имаш род.', { at: [-37.6, 17.2], yaw: 1.1, beard: 3, hair: 2, pitch: 0.84 }),
  N('velislava', 'Велислава', 'Пратеничка на северите', 'ongal', 'quest', 'slav', 'f', 'priest', 'Девет нощи път, за да кажа една дума. Още я избирам.', { at: [39.6, 17.2], yaw: -1.1, hair: 4, pitch: 1.06 }),
  N('mukatral', 'Мукатрал', 'Старейшина на бесите', 'ongal', 'quest', 'thracian', 'm', 'priest', 'Нашите думи ги знаят вече малко хора. Затова говоря бавно.', { ...GREY, at: [-24.4, -35.6], yaw: 0.35, beard: 3 }),
  N('yuliana', 'Юлиана', 'Избягала писарка', 'ongal', 'quest', 'romei', 'f', 'rogue', 'Не ме питай откъде съм. Питай ме колко струва, за да си тръгнеш оттам.', { at: [27.2, 40.6], yaw: 3.1, hair: 3, pitch: 1.1 }),
  inn('aruna', 'Аруна', 'ongal', 'bulgar', 'f', 'ranger', 'Юртата е тясна, но сърцето на рода е широко. Влизай на топло.', { hair: 4 }),
  N('chepa', 'Чепа', 'Пазител на табуните', 'ongal_pasishte', 'quest', 'bulgar', 'm', 'ranger', 'Не минавай зад кобилата. Пред нея също не е умно.', { beard: 2, hair: 3 }),
  N('dobryan', 'Добрян', 'Старейшина на рибарите', 'ongal_ribari', 'quest', 'slav', 'm', 'ranger', 'Водата дава на търпеливия. На гладния дава само калта.', { ...GREY, beard: 3 }),
  N('mlada', 'Млада', 'Билкарка', 'ongal_ribari', 'quest', 'slav', 'f', 'priest', 'Покажи си езика. Добре. Сега ми кажи защо си дошъл.', { hair: 4 }),
  N('turdan', 'Турдан', 'Багатур на портата', 'ongal', 'quest', 'bulgar', 'm', 'warrior', 'Портата се отваря навън. За врага не се отваря изобщо.', { beard: 3, pitch: 0.8, at: [11, 97], yaw: -0.6 }),
  N('ilga', 'Илга', 'Съгледвачка', 'ongal_zasada', 'quest', 'bulgar', 'f', 'ranger', 'Мина покрай двама от моите. Не ги видя, нали?', { hair: 2 }),
  N('valko', 'Вълко', 'Лодкар на брода', 'ongal_brod', 'quest', 'slav', 'm', 'rogue', 'Реката е широка, устата ми още повече. Казвай накъде.', { beard: 2, hair: 2 }),
  N('eshach', 'Есхач', 'Пазач на „Подковата“', 'ongal_podkova', 'quest', 'bulgar', 'm', 'warrior', 'Три страни са хълм. За четвъртата съм аз.', { beard: 3, hair: 3, pitch: 0.82 }),
  N('dena', 'Дена', 'Овчарка от ребрата', 'ongal_podkova', 'quest', 'slav', 'f', 'ranger', 'Козите ми са минали по всеки хълм тук. Аз след тях, с ругатни.', { hair: 4 }),
  // ===== Верегава, лято 680: началото на славяните. Всички са измислени; Ратимир е същият, който после е княз в Сексагинта Приста. =====
  ...when('veregava', [
    N('ratimir_mlad', 'Ратимир', 'Княз на северите', 'veregava', 'quest', 'slav', 'm', 'warrior', 'Моят род пази този проход, откакто се помни. Сега го пазиш и ти.', { hair: 2, beard: 2, pitch: 0.88 }),
    N('dobromira', 'Добромира', 'Старейшина на рода', 'veregava', 'quest', 'slav', 'f', 'priest', 'Първо седни до огнището. Лоша вест се слуша на топло.', { ...GREY, hair: 5, pitch: 1 }),
    N('hoten', 'Хотен', 'Съгледвач', 'veregava', 'quest', 'slav', 'm', 'ranger', 'По пътеката има чужди стъпки. Твоите ги познавам, другите не.', { hair: 3 }),
    N('radota', 'Радота', 'Дърводелец и кожар', 'veregava', 'trainer', 'slav', 'm', 'warrior', 'Брадва, търпение и сухо дърво. Две от трите ги имам.', { beard: 3, trains: ['woodcarving', 'leatherworking', 'smithing'] }),
    N('nezhka', 'Нежка', 'Търговка на сол', 'veregava', 'vendor', 'slav', 'f', 'rogue', 'Солта идва от морето, медът от гората. При мен се срещат.', { hair: 4, vendor: sell(...BASIC, 'axe_flint', 'pickaxe_flint', ...weapons(1), ...offhands(1), ...armor(1)) }),
    travel('stoimir', 'Стоимир', 'veregava', 'slav', 'm', 'Конят минава прохода и насън. Ти само се дръж.'),
    inn('lyubitsa', 'Любица', 'veregava', 'slav', 'f', 'priest', 'Покривът е нисък, но огънят е за всички. Влизай.', { hair: 5 }),
    N('saban', 'Сабан', 'Багатур на Аспарух', 'ver_saban', 'quest', 'bulgar', 'm', 'warrior', 'Дойдохме за вода и паша. Ако намерим и приятели, още по-добре.', { beard: 2, hair: 3, pitch: 0.86 }),
    N('vitan', 'Витан', 'Дърводелец', 'ver_salove', 'quest', 'slav', 'm', 'rogue', 'Говори тихо. И дръж ножа далеч от гъслата, ако я видиш.', { beard: 1, hair: 2 }),
  ]),
  // ===== Плиска =====
  N('asparuh', 'Хан Аспарух', 'Владетел на българите', 'pliska', 'quest', 'bulgar', 'm', 'warrior', 'Стъпи по-близо. Земята под теб вече е наша и аз искам да знам кой ще я пази.', { hair: 3, beard: 3, pitch: 0.75, rate: 0.9 }),
  N('boyana', 'Бояна', 'Пазителка на огнището', 'pliska', 'quest', 'slav', 'f', 'priest', 'Добре дошъл край огъня. Гладен ли си, или само изгубен?', { hair: 4 }),
  N('kolobar_irtish', 'Иртиш', 'Върховен колобър', 'pliska', 'trainer', 'bulgar', 'm', 'priest', 'Тангра вижда всичко. Аз виждам само половината, но помня по-добре.', { ...GREY, beard: 3, trains: ['runes', 'alchemy'] }),
  N('kovach_chok', 'Чок', 'Ковач на хана', 'pliska', 'trainer', 'bulgar', 'm', 'warrior', 'Говори бързо, желязото изстива.', { beard: 2, pitch: 0.82, trains: ['smithing', 'leatherworking'] }),
  N('rada_tkach', 'Рада', 'Тъкачка и резбарка', 'pliska', 'trainer', 'slav', 'f', 'mage', 'Всяка шевица е дума. Какво искаш да кажеш?', { hair: 5, trains: ['tailoring', 'woodcarving'] }),
  N('targovets_mitra', 'Митра', 'Търговка', 'pliska', 'vendor', 'thracian', 'f', 'rogue', 'Гледай, пипай, плащай. В този ред.', { vendor: sell(...BASIC, 'axe_flint', 'pickaxe_flint', ...weapons(1), ...offhands(1), ...armor(1), ...small(1, 'shoulders', 'wrist', 'hands')) }),
  N('konyar_altsek', 'Алцек', 'Главен коняр', 'pliska', 'stable', 'bulgar', 'm', 'ranger', 'Човек без кон е половин човек. Ела да те направим цял.', { beard: 2, vendor: sell('saddle_horse', 'milk', 'hide', ...small(1, 'waist', 'feet')) }),
  travel('vodach_pliska', 'Домета', 'pliska', 'bulgar', 'f', 'Пътят е дълъг, но конете ми са по-бързи от лошата вест.'),
  // ===== Одесос =====
  N('kapitan_diza', 'Диза', 'Стара мореплавателка', 'odesos', 'quest', 'thracian', 'f', 'ranger', 'Морето дава и взема. Напоследък повече взема.', { hair: 2, hairColor: '#b0a8a0' }),
  N('solar_velko', 'Велко', 'Солар', 'odesos', 'quest', 'slav', 'm', 'rogue', 'Солта е бяло злато, момче. Само дето щипе.', { beard: 2 }),
  N('targovka_zoya', 'Зоя', 'Търговка на пристана', 'odesos', 'vendor', 'romei', 'f', 'mage', 'Стоки от три морета и цени от четири.', { vendor: sell(...BASIC, 'honey', 'cooked_fish', 'copper_ore', 'copper_ingot', 'potion_heal_2', 'cape_1', ...weapons(2), ...small(2, 'shoulders', 'wrist', 'hands', 'waist', 'feet')) }),
  N('kozhar_grod', 'Грод', 'Кожар и дърворезбар', 'odesos', 'trainer', 'slav', 'm', 'berserker', 'Кожата помни ножа. Дървото помни ръката.', { trains: ['leatherworking', 'woodcarving'] }),
  travel('vodach_odesos', 'Органа', 'odesos', 'bulgar', 'm', 'Накъде ще ви носят копитата?'),
  // ===== Доростол =====
  N('boila_telets', 'Боила Телец', 'Пазител на Дунав', 'dorostol', 'quest', 'bulgar', 'm', 'warrior', 'Отвъд реката гледат хазарите, отсам гледам аз.', { beard: 3, pitch: 0.8 }),
  N('ribar_nestor', 'Нестор', 'Рибар', 'dorostol', 'quest', 'romei', 'm', 'ranger', 'Тихо. Рибата те слуша.', { ...GREY, beard: 2 }),
  N('targovets_maksim', 'Максим', 'Търговец, пише на летописеца Теофил', 'dorostol', 'vendor', 'romei', 'm', 'priest', 'Империята си тръгна. Търговията остана.', { vendor: sell(...BASIC, 'fish', 'cooked_fish', 'copper_ore', 'potion_stamina', ...armor(2), ...offhands(2)) }),
  N('kozhuhar_kubiar', 'Кубиар', 'Майстор на лъкове и юзди', 'dorostol', 'trainer', 'bulgar', 'm', 'ranger', 'Лъкът се прави за една година. Счупва се за един глупак.', { beard: 2, trains: ['woodcarving', 'leatherworking'] }),
  travel('vodach_dorostol', 'Кубрата', 'dorostol', 'bulgar', 'f', 'Качвай се, докато конят е в настроение.'),
  // ===== Сексагинта Приста =====
  N('knyaz_slavun', 'Ратимир', 'Княз на северите', 'prista', 'quest', 'slav', 'm', 'warrior', 'Ханът ни остави земята и ни даде дума. Ще видим коя тежи повече.', { beard: 3, pitch: 0.82 }),
  N('bilyarka_vida', 'Вида', 'Билкарка', 'prista', 'trainer', 'slav', 'f', 'priest', 'Не настъпвай това. То лекува тъкмо настъпено.', { ...GREY, pitch: 1.05, hair: 4, trains: ['alchemy', 'tailoring'] }),
  N('targovets_kalist', 'Калист', 'Търговец по реката', 'prista', 'vendor', 'romei', 'm', 'rogue', 'Дошло е от Рим, минало е през три пожара. Затова е евтино.', { vendor: sell(...BASIC, 'honey', 'copper_ingot', 'reed', 'potion_heal_2', 'cape_2', ...weapons(2), ...armor(2)) }),
  travel('vodach_prista', 'Борил', 'prista', 'slav', 'm', 'Керванът тръгва, щом се качиш.'),
  // ===== Сторгозия =====
  N('dyado_radoy', 'Дядо Радой', 'Старейшина на мизите', 'storgozia', 'quest', 'slav', 'm', 'mage', 'Седни, чедо. Приказката е дълга, а блатото е близо.', { ...GREY, beard: 3, pitch: 0.75 }),
  N('kovach_onegavon', 'Онегавон', 'Ковач', 'storgozia', 'trainer', 'bulgar', 'm', 'warrior', 'Аварите ковяха добре. Ние ковем по-добре.', { beard: 2, trains: ['smithing', 'runes'] }),
  N('targovka_neda', 'Неда', 'Търговка на жито', 'storgozia', 'vendor', 'slav', 'f', 'priest', 'Житото е добро тази година. Който оцелее, ще яде.', { vendor: sell(...BASIC, 'honey', 'honey_porridge', 'kumis', 'iron_ore', 'potion_heal_2', 'potion_res_2', ...offhands(2), ...weapons(3), ...small(3, 'shoulders', 'wrist', 'hands', 'waist', 'feet')) }),
  travel('vodach_storgozia', 'Цвета', 'storgozia', 'slav', 'f', 'Дръж се за гривата, не за мен.'),
  // ===== Бонония =====
  N('tribun_marcel', 'Марцел', 'Последният трибун', 'bononia', 'quest', 'romei', 'm', 'warrior', 'Пазя тази стена от трийсет години. Никой не ми каза да спра.', { ...GREY, beard: 1 }),
  N('kamenar_mukapor', 'Мукапор', 'Каменар', 'bononia', 'trainer', 'thracian', 'm', 'berserker', 'Камъкът говори. Великаните на юг оттук направо викат.', { beard: 2, trains: ['smithing', 'woodcarving', 'runes'] }),
  N('targovets_apolinar', 'Аполинар', 'Търговец', 'bononia', 'vendor', 'romei', 'm', 'mage', 'Купуваш ли, или пазиш сянка?', { vendor: sell(...BASIC, 'honey', 'iron_ore', 'iron_ingot', 'potion_heal_2', 'pastarma', ...armor(3), ...offhands(3)) }),
  travel('vodach_bononia', 'Ратиарий', 'bononia', 'romei', 'm', 'Римски път, български коне. По-добро няма.'),
  // ===== Зикидева =====
  N('strazhar_kardam', 'Кардам', 'Страж на проходите', 'zikideva', 'quest', 'bulgar', 'm', 'ranger', 'През прохода минават три неща: вятър, вълци и неприятности.', { beard: 2 }),
  N('vrachka_yana', 'Яна', 'Гледачка на жар', 'zikideva', 'quest', 'thracian', 'f', 'mage', 'Въгленът каза, че ще дойдеш. Каза и още нещо, но то струва злато.', { hair: 5, pitch: 1.0 }),
  N('kozhuhar_mostich', 'Мостич', 'Кожухар', 'zikideva', 'trainer', 'bulgar', 'm', 'rogue', 'Мечката е съгласна. Попитах я.', { beard: 3, trains: ['leatherworking', 'tailoring'] }),
  N('targovka_elena', 'Елена', 'Търговка', 'zikideva', 'vendor', 'romei', 'f', 'priest', 'Качвай се по стръмното, долу няма нищо хубаво.', { vendor: sell(...BASIC, 'honey', 'iron_ore', 'potion_heal_2', 'potion_res_2', 'elixir_swift', 'cape_3', ...weapons(3), ...armor(3)) }),
  travel('vodach_zikideva', 'Живко', 'zikideva', 'slav', 'm', 'Пътят е стръмен, но конят го знае.'),
  // ===== Месемврия =====
  N('letopisets_teofan', 'Теофил', 'Летописец', 'mesemvria', 'quest', 'romei', 'm', 'priest', 'Пиша, че нов народ е дошъл отвъд Дунав. Помогни ми да го напиша вярно.', { hair: 0, beard: 2 }),
  N('alhimik_evdokia', 'Евдокия', 'Алхимичка', 'mesemvria', 'trainer', 'romei', 'f', 'mage', 'Не вдишвай дълбоко. Всъщност, не вдишвай.', { trains: ['alchemy', 'runes'] }),
  N('targovets_fotii', 'Фотий', 'Морски търговец', 'mesemvria', 'vendor', 'romei', 'm', 'rogue', 'Законно е. Почти всичко.', { vendor: sell(...BASIC, 'honey', 'fish_soup', 'iron_ore', 'potion_heal_2', 'potion_stamina', 'cape_2', ...weapons(2), ...offhands(3)) }),
  travel('vodach_mesemvria', 'Калина', 'mesemvria', 'slav', 'f', 'Покрай морето е най-красиво. И най-ветровито.'),
  // ===== Деултум =====
  N('nestinarka_stana', 'Стана', 'Главна нестинарка', 'deultum', 'quest', 'thracian', 'f', 'priest', 'Огънят не гори онзи, който го обича. Другите гори.', { hair: 5 }),
  N('tkachka_marula', 'Марула', 'Майсторка на платове', 'deultum', 'trainer', 'thracian', 'f', 'mage', 'Паякът е първият тъкач. Аз съм втората.', { trains: ['tailoring', 'leatherworking'] }),
  N('targovets_vasil', 'Василий', 'Търговец по митницата', 'deultum', 'vendor', 'romei', 'm', 'warrior', 'Мито няма. Засега.', { vendor: sell(...BASIC, 'honey', 'rose', 'iron_ingot', 'potion_heal_3', 'potion_res_2', 'kurban', 'cape_3', ...weapons(4)) }),
  travel('vodach_deultum', 'Ситалк', 'deultum', 'thracian', 'm', 'През Странджа ли? Плащаш предварително.'),
  // ===== Берое =====
  N('tsarkinya_zia', 'Зия', 'Пазителка на могилите', 'beroe', 'quest', 'thracian', 'f', 'mage', 'Под всеки хълм тук спи цар. Проблемът е, че спря да спи.', { hair: 4, pitch: 1.0 }),
  N('bagatur_onglal', 'Онгъл', 'Багатур от южния строй', 'beroe', 'quest', 'bulgar', 'm', 'warrior', 'Ромеите подписаха мир. Някой да каже и на войниците им.', { beard: 2, pitch: 0.82 }),
  N('kovach_teres', 'Терес', 'Оръжейник', 'beroe', 'trainer', 'thracian', 'm', 'warrior', 'Ковем по стар обичай: с вино и ругатни.', { beard: 3, trains: ['smithing', 'woodcarving'] }),
  N('targovka_bendida', 'Бендида', 'Търговка на рози', 'beroe', 'vendor', 'thracian', 'f', 'priest', 'Розата е за любовта. Шишето е за след нея.', { vendor: sell(...BASIC, 'honey', 'rose', 'rose_honey', 'potion_heal_3', 'elixir_power', 'elixir_armor', ...armor(4)) }),
  travel('vodach_beroe', 'Котис', 'beroe', 'thracian', 'm', 'Тракийски коне. Омир е писал за тях.'),
  // ===== Филипопол =====
  N('arhont_irina', 'Ирина', 'Градска управителка', 'philipopol', 'quest', 'romei', 'f', 'priest', 'Този град е видял Филип, Траян и готите. Ще види и вас.', { hair: 4 }),
  N('uchitel_simokat', 'Симокат', 'Учител по всички занаяти', 'philipopol', 'trainer', 'romei', 'm', 'mage', 'Ръката учи по-бързо от главата, но я слушай и нея.', { ...GREY, beard: 2, trains: ['smithing', 'leatherworking', 'tailoring', 'alchemy', 'woodcarving', 'runes'] }),
  N('targovets_lav', 'Лъв', 'Търговец на едро', 'philipopol', 'vendor', 'romei', 'm', 'rogue', 'На седемте хълма всичко се продава. Освен хълмовете.', { vendor: sell(...BASIC, 'honey', 'iron_ingot', 'banitsa', 'potion_heal_3', 'potion_res_2', 'rune_storm', 'cape_4', ...weapons(4), ...offhands(4), ...small(4, 'shoulders', 'wrist', 'hands', 'waist', 'feet')) }),
  travel('vodach_philipopol', 'Епифан', 'philipopol', 'romei', 'm', 'Сердика, Берое, Онгъла? Казвай.'),
  // ===== Сердика =====
  N('kavhan_mavar', 'Боила Тарбан', 'Дясна ръка на хана', 'serdika', 'quest', 'bulgar', 'm', 'warrior', 'Говоря от името на хана. А той не обича да чака.', { beard: 3, pitch: 0.78 }),
  N('zmeyova_nevesta', 'Марена', 'Змейова невяста', 'serdika', 'quest', 'zmey', 'f', 'mage', 'Девет години живях в гнездото. Не го мразя. Но трябва да бъде спрян.', { hair: 5, pitch: 0.95 }),
  N('lechitel_urban', 'Урбан', 'Лечител при топлите извори', 'serdika', 'trainer', 'romei', 'm', 'priest', 'Топла вода, чиста превръзка и по-малко геройства.', { beard: 2, trains: ['alchemy', 'runes', 'tailoring'] }),
  N('targovets_serd', 'Дентур', 'Търговец при форума', 'serdika', 'vendor', 'thracian', 'm', 'berserker', 'Купи две неща, третото пак се плаща.', { vendor: sell(...BASIC, 'honey', 'edelweiss', 'potion_heal_3', 'potion_heal_4', 'potion_res_3', 'kurban', 'rune_wrath', ...armor(4), ...weapons(4)) }),
  travel('vodach_serdika', 'Първан', 'serdika', 'slav', 'm', 'Оттук тръгват всички пътища. И малко се връщат.'),
  // ===== Пауталия =====
  N('ovchar_stamen', 'Стамен', 'Планински овчар', 'pautalia', 'quest', 'slav', 'm', 'ranger', 'Имах триста овце. Сега имам двеста и един много сит вълк.', { beard: 3, hair: 2 }),
  N('samodivka_denitsa', 'Деница', 'Девойка без було', 'pautalia', 'quest', 'samodiva', 'f', 'priest', 'Откраднаха ми булото. Оттогава ходя, вместо да летя.', { hair: 5, pitch: 1.2 }),
  N('rezbar_stroil', 'Строил', 'Резбар и кожар', 'pautalia', 'trainer', 'slav', 'm', 'ranger', 'Дървото знае какво иска да стане.', { beard: 2, trains: ['woodcarving', 'leatherworking', 'smithing'] }),
  N('targovka_iskra', 'Искра', 'Търговка при извора', 'pautalia', 'vendor', 'slav', 'f', 'mage', 'Горещ извор, горещи питки, хладни цени.', { vendor: sell(...BASIC, 'honey', 'edelweiss', 'samodiva_tea', 'wedding_roast', 'potion_heal_4', 'potion_res_3', ...offhands(4), 'cape_4') }),
  travel('vodach_pautalia', 'Горан', 'pautalia', 'slav', 'm', 'Нагоре са само орлите. Аз карам надолу.'),
  // ===== Странноприемници: стопанинът стои зад тезгяха =====
  inn('gostilnitsa_milena', 'Милена', 'pliska', 'slav', 'f', 'priest', 'Влизай, влизай! Топло е, супата е на огъня, а леглото вече те чака.', { hair: 5, vendor: sell(...FARE, ...jewels(1)) }),
  inn('gostilnik_agaton', 'Агатон', 'odesos', 'romei', 'm', 'rogue', 'Моряк или сухоземен? Все едно, при мен и двата вида спят като камъни.', { beard: 2 }),
  inn('gostilnitsa_tuga', 'Туга', 'dorostol', 'bulgar', 'f', 'ranger', 'Дунав е студен, огънят ми е горещ. Лесен избор.', { hair: 4 }),
  inn('gostilnik_dragan', 'Драган', 'prista', 'slav', 'm', 'warrior', 'Който е чужд, да влезе. Който е гладен, да седне.', { beard: 3 }),
  inn('gostilnitsa_baba_vela', 'Баба Вела', 'storgozia', 'slav', 'f', 'priest', 'Ох, чедо, на какво приличаш! Лягай, ще те завия с козяка.', { ...GREY, hair: 5, pitch: 1 }),
  inn('gostilnik_tsenzorin', 'Цензорин', 'bononia', 'romei', 'm', 'mage', 'Едно легло, една завивка, никакви въпроси. Освен един: ще останеш ли?', { ...GREY, beard: 1 }),
  inn('gostilnitsa_zlata', 'Злата', 'zikideva', 'slav', 'f', 'mage', 'Високо се качи, значи хубаво ще спиш. Настани се.', { hair: 4 }),
  inn('gostilnik_leontiy', 'Леонтий', 'mesemvria', 'romei', 'm', 'priest', 'Добре дошъл в най-стария дом на полуострова. Виното е още по-старо.', { beard: 2 }),
  inn('gostilnitsa_rodopa', 'Родопа', 'deultum', 'thracian', 'f', 'berserker', 'Който се бие в моята гостилница, после мие паниците. Ясно ли е?', { hair: 3 }),
  inn('gostilnik_bitus', 'Битус', 'beroe', 'thracian', 'm', 'ranger', 'Седни, пийни, забрави пътя. Аз ще го помня вместо теб.', { beard: 2 }),
  inn('gostilnitsa_teodora', 'Теодора', 'philipopol', 'romei', 'f', 'rogue', 'Стая с изглед към седем хълма. Добре де, към два.', { hair: 5 }),
  inn('gostilnik_velizar', 'Велизар', 'serdika', 'slav', 'm', 'berserker', 'Леглото е твърдо, супата е гъста, сънят е дълбок. Какво повече ти трябва?', { beard: 3 }),
  inn('gostilnitsa_bozhana', 'Божана', 'pautalia', 'slav', 'f', 'ranger', 'Планината взема силите, а аз ги връщам. Ела до огнището.', { hair: 4 }),
];
// Подреждане: около площада, най-важните срещу входа (юг), водачът накрая; разстоянията и погледите са неравни, както стоят живи хора. at: [x, z] = свое място.
const seat = {};
for (const n of LIST) {
  if (n.at) { [n.x, n.z] = n.at; delete n.at; continue; }
  const at = n.role === 'inn' && INNS.find((q) => q.city === n.city); if (!at) { (seat[n.city] ||= []).push(n); continue; }
  n.x = Math.round((at.keeper.x - POIS[n.city].x) * 100) / 100; n.z = Math.round((at.keeper.z - POIS[n.city].z) * 100) / 100; n.yaw = Math.round(at.keeper.yaw * 1000) / 1000;
}
const dice = (text) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
for (const city in seat) {
  const list = seat[city], c = POIS[city], r0 = Math.min(16, c.radius * 0.26), put = [];
  list.forEach((n, i) => {
    const base = Math.PI + (list.length > 1 ? i / (list.length - 1) - 0.5 : 0) * Math.PI * 1.5;
    for (let k = 0; k < 40; k++) { // първото свободно от няколко близки места
      const a = base + (dice(n.id + 'a' + k) - 0.5) * 0.55, r = r0 * (0.72 + dice(n.id + 'r' + k) * 0.55), x = Math.round(Math.sin(a) * r * 10) / 10, z = Math.round(Math.cos(a) * r * 10) / 10;
      const open = [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].every(([u, v]) => isWalkable(c.x + x + u, c.z + z + v)) && put.every((q) => Math.hypot(q[0] - x, q[1] - z) > 3.4);
      if (open || k === 39) { n.x = x; n.z = z; break; }
    }
    put.push([n.x, n.z]); n.yaw = Math.round((Math.atan2(-n.x, -n.z) + (dice(n.id + 'y') - 0.5) * 1.1) * 1000) / 1000;
  });
}
export const NPCS = byId(LIST);
