// География: проекция, селища и места. Собственик: lead.
// Реалната карта на България в мащаб 1:60; имената са от епохата (681 г.), modern = днешното име.
import { GEO } from './geodata.js';
import { wallR } from './town-walls.js';
import { DEFAULT_START, when } from './starts.js';
export { GEO, BORDER, RIVERS } from './geodata.js';
export const project = (lon, lat) => ({ x: (lon - GEO.lon0) * GEO.kx, z: -(lat - GEO.lat0) * GEO.kz });
export const unproject = (x, z) => ({ lon: GEO.lon0 + x / GEO.kx, lat: GEO.lat0 - z / GEO.kz });
const P = (id, name, modern, kind, lon, lat, radius, extra) => [id, { id, name, modern, kind, ...project(lon, lat), radius, ...extra }];
/** Място по игрови координати (малките места около начално село). */
const at = (id, name, kind, x, z, radius, extra) => [id, { id, name, modern: name, kind, x, z, radius, ...extra }];
export const POIS = Object.fromEntries([
  // --- селища (безопасна зона = radius); style: bulgar (юрти, вал, дърво), slav (землянки, плетове), roman (камък, крепостни стени), port
  P('ongal', 'Онгъл', 'край Рени', 'city', 28.48, 45.43, 70, { style: 'bulgar', level: 1, start: true }),
  // hub: малко приятелско място с хора и поръки; дивите врагове не се заселват до него (ai-spawn.js)
  P('ongal_pasishte', 'Конските пасища', 'Конските пасища', 'landmark', 28.3180, 45.5260, 26, { level: 3, hub: true }),
  P('ongal_mogila', 'Старата могила', 'Старата могила', 'barrow', 28.2336, 45.5341, 20, { level: 4 }),
  P('ongal_ribari', 'Рибарското селище', 'Рибарското селище', 'landmark', 28.5785, 45.5044, 26, { level: 5, hub: true }),
  P('ongal_val', 'Валът на Онгъла', 'Валът на Онгъла', 'landmark', 28.4816, 45.3666, 26, { level: 4 }),
  P('ongal_trastika', 'Опожарената тръстика', 'Опожарената тръстика', 'camp', 28.3702, 45.3352, 24, { level: 7 }),
  P('ongal_vishka', 'Стражницата над Дунав', 'Стражницата над Дунав', 'landmark', 28.5696, 45.3380, 28, { level: 6 }),
  P('ongal_zasada', 'Скритият стан', 'Скритият стан', 'landmark', 28.4171, 45.3270, 20, { level: 8, hub: true }),
  P('ongal_brod', 'Бродът', 'Бродът', 'landmark', 28.5051, 45.3129, 18, { level: 8, hub: true }),
  P('romei_stan', 'Ромейският стан', 'Ромейският стан', 'camp', 28.5572, 45.2890, 40, { level: 8 }),
  P('ongal_koli', 'Колите с хляба', 'Колите с хляба', 'camp', 28.6078, 45.2664, 24, { level: 8 }),
  P('noviodunum', 'Новиодунум', 'Исакча', 'landmark', 28.46, 45.262, 34, { level: 9 }),
  P('ongal_podkova', 'Подковата', 'Подковата', 'landmark', 28.4604, 45.2161, 22, { level: 9, hub: true }),
  P('ongal_porta', 'Портата на „Подковата“', 'Портата на „Подковата“', 'landmark', 28.4928, 45.2248, 11, { level: 9 }),
  P('ongal_gledka', 'Южното било', 'Южното било', 'landmark', 28.4673, 45.1501, 9, { level: 9 }),
  P('ongal_dol', 'Железният дол', 'Железният дол', 'camp', 28.5248, 45.1339, 20, { level: 9 }),
  P('ongal_oboz', 'Изоставеният обоз', 'Изоставеният обоз', 'camp', 28.5821, 45.2123, 26, { level: 9 }),
  P('pliska', 'Плиска', 'Плиска', 'city', 27.12, 43.39, 70, { style: 'bulgar', level: 10 }),
  P('odesos', 'Одесос', 'Варна', 'city', 27.87, 43.21, 55, { style: 'port', level: 11 }),
  P('dorostol', 'Доростол', 'Силистра', 'city', 27.22, 44.07, 45, { style: 'roman', level: 11 }),
  P('prista', 'Сексагинта Приста', 'Русе', 'city', 25.98, 43.81, 45, { style: 'roman', level: 13 }),
  P('storgozia', 'Сторгозия', 'Плевен', 'city', 24.61, 43.40, 45, { style: 'slav', level: 17 }),
  P('bononia', 'Бонония', 'Видин', 'city', 22.86, 43.95, 45, { style: 'roman', level: 22 }),
  P('zikideva', 'Зикидева', 'Велико Търново', 'city', 25.65, 43.08, 50, { style: 'roman', level: 19 }),
  P('mesemvria', 'Месемврия', 'Несебър', 'city', 27.70, 42.68, 45, { style: 'port', level: 15 }),
  P('deultum', 'Деултум', 'Бургас', 'city', 27.36, 42.46, 50, { style: 'port', level: 26 }),
  P('beroe', 'Берое', 'Стара Загора', 'city', 25.63, 42.43, 45, { style: 'roman', level: 24 }),
  P('philipopol', 'Филипопол', 'Пловдив', 'city', 24.75, 42.15, 55, { style: 'roman', level: 26 }),
  P('serdika', 'Сердика', 'София', 'city', 23.32, 42.70, 60, { style: 'roman', level: 34 }),
  P('pautalia', 'Пауталия', 'Кюстендил', 'city', 22.72, 42.28, 45, { style: 'slav', level: 36 }),
  // --- олтари на босовете
  P('altar_madara', 'Капището при Мадара', 'Мадара', 'altar', 27.17, 43.27, 18, { boss: 'boss_karakondzhul', level: 13 }),
  P('altar_kaliakra', 'Нос Тиризис', 'Калиакра', 'altar', 28.40, 43.40, 18, { boss: 'boss_lamya', level: 17 }),
  P('altar_botev', 'Гръмоносният връх', 'връх Ботев', 'altar', 24.92, 42.72, 18, { boss: 'boss_hala', level: 24 }),
  P('altar_trajan', 'Траяновите врата', 'Траянови врата', 'altar', 23.95, 42.36, 18, { boss: 'boss_strateg', level: 28 }),
  P('altar_dyavolsko', 'Дяволското гърло', 'Дяволското гърло', 'altar', 24.38, 41.64, 18, { boss: 'boss_vampir', level: 34 }),
  P('altar_musala', 'Гнездото на змея', 'връх Мусала', 'altar', 23.585, 42.18, 20, { boss: 'boss_zmey', level: 40 }),
  // --- елитни зони, лагери, забележителности
  P('barrow_sveshtari', 'Гетската гробница', 'Свещари', 'barrow', 26.77, 43.75, 30, { level: 15 }),
  P('barrow_kazanlak', 'Долината на тракийските царе', 'Казанлък', 'barrow', 25.40, 42.60, 30, { level: 26 }),
  P('camp_avar', 'Аварски стан', 'край Оряхово', 'camp', 23.90, 43.62, 28, { level: 19 }),
  P('camp_romei_south', 'Ромейски лагер', 'край Ямбол', 'camp', 26.50, 42.48, 30, { level: 26 }),
  P('camp_razboinici', 'Разбойническо леговище', 'край Шумен', 'camp', 26.82, 43.17, 24, { level: 12 }),
  P('camp_pirati', 'Пиратски залив', 'край Каварна', 'camp', 28.18, 43.45, 24, { level: 13 }),
  P('camp_nestinari', 'Огнището на нестинарите', 'Българи', 'camp', 27.65, 42.09, 24, { level: 30 }),
  P('perperikon', 'Перперикон', 'Перперикон', 'ruin', 25.46, 41.72, 30, { level: 32 }),
  P('belogradchik', 'Каменните великани', 'Белоградчишки скали', 'landmark', 22.75, 43.62, 35, { level: 22 }),
  P('pobiti_kamani', 'Побитите камъни', 'Побити камъни', 'landmark', 27.68, 43.24, 25, { level: 11 }),
  P('srebarna', 'Сребърното езеро', 'Сребърна', 'landmark', 27.02, 44.08, 30, { level: 12 }),
  P('beglik_tash', 'Беглик Таш', 'Беглик Таш', 'landmark', 27.70, 42.29, 22, { level: 28 }),
  P('rila_lakes', 'Самодивските езера', 'Седемте рилски езера', 'landmark', 23.33, 42.21, 32, { level: 38 }),
  P('vihren', 'Вихрен', 'връх Вихрен', 'landmark', 23.40, 41.77, 22, { level: 38 }),
  P('vitosha', 'Скомброс', 'Витоша', 'landmark', 23.28, 42.56, 25, { level: 36 }),
  // --- Каменната глава и пещерата под нея (shared/peshteri.js): на изток от Онгъла. Измислено място. inner = под земята, няма го на картата
  at('ongal_glava', 'Каменната глава', 'landmark', 3892, -3841, 12, { level: 4 }),
  at('glava_gnezdo', 'Прилепното гнездо', 'landmark', 3956.8, -3914.5, 8, { level: 5, inner: true }),
  at('glava_ezero', 'Сляпото езеро', 'landmark', 3984.8, -3896.5, 18, { level: 5, inner: true }),
  at('glava_legovishte', 'Леговището', 'landmark', 4016.8, -3870.5, 10, { level: 6, inner: true }),
  // --- Змейските ребра (shared/rebra.js): кости над лимана. Измислено място. bare = без площадка в терена, tight = обитателите са нагъсто, up = брои се само горе, от тази височина
  at('ongal_rebra', 'Змейските ребра', 'landmark', 3755.8, -3904.5, 38, { level: 4, bare: true, tight: true }),
  at('rebra_gnezdo', 'Гнездо на кост', 'landmark', 3769.6, -3926, 3.4, { level: 4, bare: true, inner: true, up: 4 }),
  // --- начала на другите родове: има ги само когато са включени (data/starts.js). Стоят последни, за да не местят нищо друго
  ...when('veregava', [P('veregava', 'Верегава', 'Ришкият проход', 'city', 26.92, 42.97, 42, { style: 'slav', level: 1, start: true }),
    at('ver_ogan', 'Сигналният огън', 'landmark', 1274, 702, 16, { level: 1 }),
    at('ver_koliba', 'Колибата на Витан', 'landmark', 1558, 634, 15, { level: 2 }),
    at('ver_skala', 'Гледната скала', 'landmark', 1320, 434, 14, { level: 3 }),
    at('ver_saban', 'Станът на Сабан', 'landmark', 1486, 384, 28, { level: 4, hub: true }),
    at('ver_pateka', 'Долчината на въжетата', 'landmark', 1188, 600, 22, { level: 5 }),
    at('ver_salove', 'Саловете на Лупин', 'landmark', 1290, 816, 24, { level: 6 }),
    at('ver_vir', 'Тихият вир', 'landmark', 1526, 808, 13, { level: 6 }),
    at('ver_garlo', 'Гърлото на прохода', 'landmark', 1420, 768, 20, { level: 7 }),
    at('ver_kolnik', 'Колникът', 'landmark', 1390, 460, 13, { level: 9 }),]),
]);
export const CITIES = Object.values(POIS).filter((p) => p.kind === 'city');
/** Първият стан: началото по подразбиране и гледката в менюто. Къде е започнал един герой казва startOf (shared/starts.js). */
export const START_CITY = DEFAULT_START;
/** Градът, в чиито стени е точката, или null. Къде е стената казва town-walls.js. */
export function townAt(x, z) { for (const c of CITIES) { const dx = x - c.x, dz = z - c.z, d = dx * dx + dz * dz; if (d < (c.radius + 3) ** 2 && d <= wallR(c, Math.atan2(dx, dz)) ** 2) return c; } return null; }
