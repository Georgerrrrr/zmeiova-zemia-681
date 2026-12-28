// Таланти: 6 класа × 3 клона × 8 таланта в 5 реда. Ред t иска 5*t точки в клона; 39 точки на ниво 40 = един пълен клон (24) и част от втори.
// Клонът е начин на игра: първите редове укрепват уменията му, ред 2 дава ново умение, ред 3 го връзва с другите, ред 4 променя въртенето.
import { byId } from './util.js';
import { CLASSES } from './classes.js';
import { ABILITIES } from './abilities.js';
import { AURAS } from './auras.js';
const RANKS = [5, 3, 5, 3, 3, 1, 3, 1], TIER = [0, 0, 1, 1, 2, 2, 3, 4], LEVEL = [2, 7, 12, 17, 22];
/** mod('w_cut w_sweep', {damage: 0.04}): дялове за една степен върху тези умения; 'all' = всички. */
const mod = (ids, o) => ({ abilities: ids === 'all' ? 'all' : ids.split(' '), ...o });
/** on(случка, 'умения' или null, шанс за степен, пауза в секунди, какво става) */
const on = (event, ids, chance, icd, o) => ({ on: event, ...(ids ? { abilities: ids.split(' ') } : {}), chance, icd: icd * 1000, ...o });
const self = (aura) => ({ aura, to: 'self' }), foe = (aura) => ({ aura, to: 'target' });
// запис: [име, икона, дума за вкус, { stats: числа за степен, mods, proc, grants }]
const T = {
  warrior: [[ // танк: блокът пълни гнева и лекува, щитът удря
    ['Набити плочки', 'armor', 'Плочките на бронята са пришити двойно.', { stats: { armor: 18, hp: 12 } }],
    ['Тежък ръб', 'shield', 'Щитът има и друга страна: ръба.', { stats: { threat: 0.35 }, mods: [mod('w_bash', { damage: 0.08, cooldown: -0.1 })] }],
    ['Жива крепост', 'anvil', 'Ударите се чупят в теб.', { stats: { block: 0.018, threat: 0.29 }, proc: on('block', null, 0.2, 1.5, { res: 8 }) }],
    ['Вкопани нозе', 'legs', 'Който те бутне, бута дъб.', { mods: [mod('w_provoke w_wall', { cooldown: -0.08, duration: 0.15 })] }],
    ['Широк гръб', 'heart', 'Зад него се побира цяла дружина.', { stats: { damageTaken: -0.035, hp: 16, damageDealt: -0.05 } }],
    ['Щитов вал', 'wall', 'Един щит е стена, ако човекът зад него не мръдне.', { grants: 'w_rampart' }],
    ['Отплата', 'swords', 'Всеки удар в щита се връща.', { mods: [mod('w_rampart w_bash', { damage: 0.08 })], proc: on('block', null, 0.2, 4, { reset: 'w_rampart' }) }],
    ['Непоклатим', 'mountain', 'Като Хемус: стоиш и толкова.', { mods: [mod('w_wall', { cooldown: -0.25 })], proc: on('block', null, 1, 4, { ...self('hemus'), heal: 0.015 }) }]], [
    // щети: критичният удар кърви и отваря следващия, Жътва довършва
    ['Тежка десница', 'sword', 'Всеки замах тежи повече.', { mods: [mod('w_cut w_sweep', { damage: 0.025 })] }],
    ['Око за пролука', 'eye', 'Виждаш къде халките се разтварят.', { stats: { crit: 0.012 } }],
    ['Първи в сечта', 'charge', 'Удряш, без да чакаш заповед.', { mods: [mod('w_charge', { damage: 0.08, cooldown: -0.05 }), mod('w_sweep w_judgement', { damage: 0.015 })] }],
    ['Отворени халки', 'bleed', 'Ризницата пази, докато е цяла.', { mods: [mod('w_cut', { crit: 0.025 })], proc: on('crit', 'w_cut w_sweep', 0.25, 5, foe('bleed')) }],
    ['Кръвен дан', 'rage', 'Който вдига сабя срещу хана, плаща.', { stats: { critDamage: 0.06, leech: 0.01 } }],
    ['Жътва', 'sickle', 'Узрялото се жъне наведнъж.', { grants: 'w_reap' }],
    ['Жътвар', 'wheat', 'Сноп след сноп, до края на нивата.', { mods: [mod('w_reap', { damage: 0.05, cost: -0.1 })], proc: on('kill', null, 0.34, 1, { res: 25, reset: 'w_charge' }) }],
    ['Сабята пее', 'speed', 'Един напев, много врагове.', { proc: on('crit', 'w_cut w_sweep w_reap w_judgement', 0.6, 9, { ...self('sabersong'), reset: 'w_sweep' }) }]], [
    // смес: викът и песента не стихват, замахът ги връща
    ['Дълъг поход', 'horse', 'Три дни на седло, без да слезеш.', { stats: { stamina: 4, hp: 7 }, mods: [mod('w_charge', { cooldown: -0.04 })] }],
    ['Молитва преди битка', 'yoke_yi', 'Тангра чува кратките думи.', { stats: { leech: 0.007 }, mods: [mod('w_oath', { heal: 0.12, cooldown: -0.08 })] }],
    ['Гласът на строя', 'shout', 'Един вика, всички удрят.', { mods: [mod('w_warcry', { duration: 0.08, cooldown: -0.04 }), mod('w_cut', { damage: 0.03 })] }],
    ['Бърза мисъл', 'hourglass', 'Следващият ход вече е готов.', { mods: [mod('all', { cooldown: -0.03 })] }],
    ['Рамо до рамо', 'people', 'Сечеш за двама, пазиш за трима.', { mods: [mod('w_sweep w_breaker w_judgement', { damage: 0.04 }), mod('w_lastline', { absorb: 0.1, cooldown: -0.1 })] }],
    ['Песен на строя', 'banner', 'Песента стига по-далеч от сабята.', { grants: 'w_rally' }],
    ['Припев', 'music', 'Щом сабята удари, дружината подхваща.', { mods: [mod('w_rally', { heal: 0.1, cooldown: -0.1 })], proc: on('hit', 'w_sweep w_judgement w_breaker', 0.2, 10, { reset: 'w_rally' }) }],
    ['Знаменосец', 'crown', 'Където си ти, там е и знамето.', { stats: { damageDealt: 0.04 }, mods: [mod('w_warcry', { cooldown: -0.4 }), mod('w_rally', { duration: 0.5 })] }]]],
  berserker: [[ // тежък единичен удар
    ['Зъбата маска', 'mask_kuker', 'Колкото по-страшна, толкова по-добре.', { mods: [mod('b_club b_rend', { damage: 0.03 })] }],
    ['Червени очи', 'eye', 'Гледаш само там, където боли.', { stats: { crit: 0.012 } }],
    ['Краят на зимата', 'flame', 'Удряш, сякаш гониш студа.', { mods: [mod('b_club', { crit: 0.015 }), mod('b_oldman b_rend', { damage: 0.025 })] }],
    ['Рогата напред', 'horn', 'Първо се чува звънът, после идва ударът.', { mods: [mod('b_leap', { damage: 0.15, cooldown: -0.08 })], proc: on('hit', 'b_leap', 0.34, 5, { res: 15 }) }],
    ['Страшна слава', 'skull', 'Злото вече знае името ти.', { stats: { critDamage: 0.05 } }],
    ['Замах от рамо', 'hammer', 'Кривакът се вдига бавно и пада веднъж.', { grants: 'b_shoulder' }],
    ['Цялата тежест', 'greataxe', 'Кожух, хлопки и човек, всичко в един удар.', { mods: [mod('b_shoulder', { castTime: -0.15, damage: 0.03 })], proc: on('crit', 'b_club b_rend', 0.12, 6, { reset: 'b_shoulder' }) }],
    ['Старият излиза', 'fire_ember', 'Последният в хорото удря най-силно.', { mods: [mod('b_oldman', { cost: -0.4 })], proc: on('crit', 'b_club b_shoulder b_rend', 0.22, 10, { reset: 'b_oldman' }) }]], [
    // бързина и много врагове
    ['Лек крак', 'boots', 'Тежки хлопки, леки стъпки.', { stats: { speed: 0.01 }, mods: [mod('b_leap', { cooldown: -0.04 }), mod('b_bells', { damage: 0.04 })] }],
    ['Ръченица', 'speed', 'Кратко, кратко, дълго. И пак.', { stats: { attackSpeed: 0.02 } }],
    ['Неспирен звън', 'bell', 'Звънът не стихва между ударите.', { mods: [mod('b_bells', { cooldown: -0.05 }), mod('b_horo b_club', { damage: 0.03 })] }],
    ['Голям чан', 'music', 'Чува се през девет села.', { mods: [mod('b_bells', { cost: -0.15, duration: 0.2, damage: 0.08 })] }],
    ['Ръка за ръка', 'people', 'Хорото само те носи.', { mods: [mod('b_horo b_furrow', { damage: 0.03 })], proc: on('hit', 'b_horo', 0.34, 6, self('ringing')) }],
    ['Ситно хоро', 'dance', 'Най-трудната стъпка е най-малката.', { grants: 'b_ring' }],
    ['Хорото се вие', 'spin', 'Краят му е пак начало.', { mods: [mod('b_ring b_horo', { damage: 0.04 })], proc: on('hit', 'b_ring', 0.12, 4, { reset: 'b_horo' }) }],
    ['Голямото хоро', 'crown', 'Който се хване, не се пуска.', { mods: [mod('b_horo', { cooldown: -0.25, cost: -0.35 }), mod('b_fury', { duration: 0.35 })] }]], [
    // втори танк: рев, дебела кожа, лекува се от боя
    ['Девет овчи кожи', 'hide', 'Една върху друга.', { stats: { hp: 15, armor: 14 } }],
    ['Мазна вълна', 'cape', 'Острието се хлъзга.', { stats: { parry: 0.015, threat: 0.35 }, proc: on('parry', null, 0.34, 2, { res: 10 }) }],
    ['Мечешка упоритост', 'claw', 'Нападнеш ли я, не се отказва.', { stats: { threat: 0.29, damageTaken: -0.012 }, mods: [mod('b_bells b_club', { damage: 0.02 })] }],
    ['Кръв по козината', 'bleed', 'Чуждата кръв топли.', { stats: { leech: 0.015 }, mods: [mod('b_rend', { damage: 0.08, duration: 0.1 })] }],
    ['Рунтава гръд', 'heart', 'До сърцето ти има много вълна.', { stats: { damageTaken: -0.045, block: 0.015, damageDealt: -0.05 } }],
    ['Мечи рев', 'bear', 'Гората млъква, когато мечката говори.', { grants: 'b_roar' }],
    ['Зимен сън', 'heal', 'Раните заспиват и зарастват.', { mods: [mod('b_feast', { heal: 0.15, cooldown: -0.12 }), mod('b_roar', { duration: 0.08 })], proc: on('hurt', null, 0.1, 5, { heal: 0.025 }) }],
    ['Мечо сърце', 'wolf', 'Мечката не пада от първия удар. Нито от десетия.', { mods: [mod('b_rebirth', { cooldown: -0.3 })], proc: on('hurt', null, 0.25, 12, { ...self('bearheart'), heal: 0.06, reset: 'b_bells' }) }]]],
  mage: [[ // горене и критични
    ['Сухи съчки', 'wood', 'Огънят хваща по-лесно.', { mods: [mod('m_ember', { damage: 0.03 })] }],
    ['Кратка дума', 'flame', 'Огънят не обича дългите приказки.', { mods: [mod('m_ember', { castTime: -0.03, cost: -0.05 })] }],
    ['Буен плам', 'torch', 'Всичко гори, ако го помолиш правилно.', { mods: [mod('m_zmeyfire m_smolder', { damage: 0.03 })], proc: on('hit', 'm_ember', 0.05, 5, foe('burn')) }],
    ['Разжарен въглен', 'fire_ember', 'Искрата намира слабото място.', { stats: { crit: 0.015 } }],
    ['Жар под пепелта', 'coal', 'Изглежда угаснала. Само изглежда.', { mods: [mod('m_embers m_smolder m_zmeyfire m_meteor', { damage: 0.04, duration: 0.1 })] }],
    ['Нестинарска жарава', 'campfire', 'Босите нозе минават, желязото не.', { grants: 'm_embers' }],
    ['Подпали и остави', 'sun', 'Пожарът помни кой го е запалил.', { mods: [mod('m_embers', { cooldown: -0.08 })], proc: on('crit', 'm_ember m_smolder m_embers', 0.25, 8, { reset: 'm_zmeyfire', res: 15 }) }],
    ['Дъх на змей', 'dragon', 'Баба ти май е срещала змей.', { mods: [mod('m_ember', { castTime: -0.1 })], proc: on('crit', 'm_ember m_embers m_zmeyfire m_smolder', 0.7, 12, self('zmeyblood')) }]], [
    // лечител с вода: топи леда си, за да върне разлива
    ['Скреж по дрехата', 'frost', 'Острието се хлъзга по леда.', { mods: [mod('m_icebark', { absorb: 0.06, cooldown: -0.03 }), mod('m_springs', { heal: 0.05 })] }],
    ['Бързей', 'river', 'Бързата вода не чака никого.', { mods: [mod('m_springs', { castTime: -0.06, cost: -0.07 }), mod('m_icicle', { damage: 0.08, cooldown: -0.08 })] }],
    ['Пълни менци', 'pearl', 'Нито капка не се излива по пътя.', { stats: { healingDone: 0.018, res: 4 } }],
    ['Бяла тишина', 'snowflake', 'Снегът поглъща ударите.', { mods: [mod('m_hail', { damage: 0.1, cost: -0.1 }), mod('m_icicle m_hail m_gale', { duration: 0.15 })] }],
    ['Дебел лед', 'shield_magic', 'По него минават и коне.', { stats: { damageTaken: -0.02 }, proc: on('hurt', null, 0.15, 5, foe('chill')) }],
    ['Разлив', 'wave', 'Живата вода сама намира раната.', { grants: 'm_flood' }],
    ['Ледоход', 'dragonglass', 'Ледът се троши и реката тръгва.', { mods: [mod('m_flood', { heal: 0.06 })], proc: on('hit', 'm_icicle m_hail', 0.25, 5, { reset: 'm_flood', res: 10 }) }],
    ['Мъртва вода', 'moon', 'Мъртвата вода затваря раната, живата вдига човека.', { mods: [mod('m_springs m_flood', { heal: 0.05 }), mod('m_hail', { castTime: -1 })], proc: on('heal', 'm_springs m_flood', 1, 4, foe('deadwater')) }]], [
    // мигновени мълнии
    ['Звездоброец', 'star', 'Знаеш кога ще падне следващата.', { mods: [mod('m_thunder', { damage: 0.04, cooldown: -0.02, cost: -0.05 })] }],
    ['Дълбок извор', 'river', 'Черпиш и пак има.', { stats: { res: 14 }, mods: [mod('m_perun m_thunder', { cost: -0.06 })] }],
    ['Попътен вятър', 'wind', 'Тоягата сама те води.', { stats: { speed: 0.008 }, mods: [mod('m_step', { cooldown: -0.05 }), mod('m_thunder m_spark', { crit: 0.02 })] }],
    ['Бистро небе', 'eye', 'Гърмът идва и без облаци.', { stats: { crit: 0.015 } }],
    ['Събран облак', 'thunder', 'Първо притъмнява.', { mods: [mod('m_perun', { damage: 0.06 })], proc: on('hit', 'm_thunder', 0.34, 8, self('stormcall')) }],
    ['Перунов знак', 'rune', 'Шест лъча, издълбани на праг.', { grants: 'm_spark' }],
    ['Гръм след гръм', 'lightning', 'Едната мълния показва пътя на другата.', { mods: [mod('m_spark m_perun', { damage: 0.08 })], proc: on('hit', 'm_spark', 0.1, 5, { reset: 'm_thunder' }) }],
    ['Седмото небе', 'moon', 'Там, където думите стават гръм.', { mods: [mod('m_perun', { castTime: -1, cooldown: -0.2 })], proc: on('crit', 'm_spark m_thunder m_perun', 1, 4, { res: 14 }) }]]],
  ranger: [[ // точен изстрел отдалеч
    ['Стегната тетива', 'bow', 'Жила от елен, усукана три пъти.', { mods: [mod('r_aimed', { damage: 0.025 })] }],
    ['Дълго мерене', 'eye', 'Вдишай. Задръж. Пусни.', { stats: { crit: 0.012 } }],
    ['Тежки върхове', 'arrow', 'Триръбите стрели пробиват броня.', { mods: [mod('r_aimed', { crit: 0.015 }), mod('r_parthian r_hemus', { damage: 0.02 })] }],
    ['Спокойна ръка', 'hand', 'Трепне ли ръката, трепва и стрелата.', { mods: [mod('r_aimed', { cost: -0.05 }), mod('r_falcon', { duration: 0.1, cooldown: -0.06 })] }],
    ['Меко място', 'target', 'Под мишницата няма плочки.', { stats: { critDamage: 0.05 } }],
    ['Спрян дъх', 'feather_eagle', 'Един дъх е цяла вечност.', { grants: 'r_still' }],
    ['Между два удара на сърцето', 'heart', 'Точно тогава тетивата мълчи.', { mods: [mod('r_still', { castTime: -0.12, damage: 0.04 })], proc: on('crit', 'r_aimed', 0.16, 6, { reset: 'r_still' }) }],
    ['Една стрела, един враг', 'mark', 'Втората е за всеки случай.', { mods: [mod('r_quarry', { duration: 0.33, cost: -1 })], proc: on('crit', 'r_still r_aimed', 0.25, 12, { reset: 'r_parthian', res: 25 }) }]], [
    // подвижност и много цели
    ['Лека стъпка', 'boots', 'Тревата не се пречупва.', { stats: { speed: 0.012 }, mods: [mod('r_lame', { damage: 0.05, duration: 0.05, cooldown: -0.05 })] }],
    ['Стрелба от седло', 'horse', 'Ръката не чака коня да спре.', { stats: { attackSpeed: 0.035 } }],
    ['Втори колчан', 'quiver', 'Винаги има още една.', { mods: [mod('r_triple', { damage: 0.03, cost: -0.05 }), mod('r_aimed r_parthian', { damage: 0.025 })] }],
    ['Остър завой', 'rotate', 'Конят завива, врагът не.', { stats: { parry: 0.01 }, mods: [mod('r_push', { cooldown: -0.12 }), mod('r_triple', { crit: 0.04 })] }],
    ['Прах по пътя', 'road', 'Докато го издухат от очите си, теб те няма.', { mods: [mod('r_rain', { damage: 0.05 })], proc: on('hit', 'r_triple', 0.2, 9, self('gallop')) }],
    ['Степен залп', 'wings', 'Стрелите летят като ято.', { grants: 'r_volley' }],
    ['Дъжд в гръб', 'multishot', 'Бягаш, а те падат.', { mods: [mod('r_volley r_triple', { damage: 0.05 })], proc: on('hit', 'r_volley', 0.1, 4, { reset: 'r_triple' }) }],
    ['Лъжливо отстъпление', 'wind', 'Старият номер, на който всички се хващат.', { mods: [mod('r_parthian', { cooldown: -0.5, duration: 0.5 })], proc: on('cast', 'r_parthian r_push', 1, 5, { ...self('gallop'), res: 20 }) }]], [
    // ями, отрова, издръжливост
    ['Ловджийски запас', 'meat', 'Сушено месо и пълен мях.', { stats: { hp: 11, hpRegen: 0.5 } }],
    ['Подострени колове', 'trap', 'Ямата е за вълка. Кой ще влезе, е негова работа.', { mods: [mod('r_pit', { damage: 0.2, cooldown: -0.1 })] }],
    ['Горчиви върхове', 'poison', 'Топнати до средата.', { mods: [mod('r_venom', { damage: 0.04, cooldown: -0.04 }), mod('r_aimed', { damage: 0.015 })] }],
    ['Кожа под кожата', 'leather', 'Още един кат, за всеки случай.', { stats: { armor: 12, damageTaken: -0.015 } }],
    ['Билки в пояса', 'herb', 'Превръзка от живовляк.', { stats: { leech: 0.012 }, mods: [mod('r_dress', { heal: 0.15, cooldown: -0.1 })] }],
    ['Змийско гнездо', 'fang', 'Делвата шумоли, преди да се счупи.', { grants: 'r_nest' }],
    ['Тесен проход', 'web', 'Един вход, един изход, и двата твои.', { mods: [mod('r_nest', { damage: 0.08, duration: 0.08 })], proc: on('hit', 'r_nest r_venom', 0.25, 9, { reset: 'r_pit' }) }],
    ['Дух на вълка', 'wolf', 'Гората те приема за свой.', { proc: on('hit', 'r_venom r_nest r_pit', 1, 8, { ...self('wolfspirit'), heal: 0.04 }) }]]],
  priest: [[ // лечение
    ['Бране по роса', 'herb', 'Билката, откъсната навреме, лекува двойно.', { mods: [mod('p_dew', { heal: 0.05 }), mod('p_mend', { heal: 0.015 })] }],
    ['Топли длани', 'hand', 'Първо болката си отива, после раната.', { mods: [mod('p_mend', { castTime: -0.06 })] }],
    ['Седемдесет и седем билки', 'leaf', 'За всяка болест по една.', { stats: { healingDone: 0.01, res: 3 } }],
    ['Роса в шепа', 'river', 'Не разливай нито капка.', { mods: [mod('p_handful', { heal: 0.08, cooldown: -0.1 })] }],
    ['Пълна кошница', 'bag', 'Брано цяла нощ, стига за всички.', { mods: [mod('p_mend p_circle p_wreath p_handful', { cost: -0.025 })] }],
    ['Еньовски венец', 'daisy', 'Който мине през него, цяла година е здрав.', { grants: 'p_wreath' }],
    ['Кръг в кръга', 'holy', 'Един лекува, всички дишат по-леко.', { mods: [mod('p_circle p_wreath', { heal: 0.04 })], proc: on('heal', 'p_mend p_circle', 0.12, 6, { reset: 'p_handful' }) }],
    ['И половина', 'star', 'Последната билка е за болестта без име.', { mods: [mod('p_circle', { castTime: -1 })], proc: on('heal', 'p_mend p_handful', 0.2, 6, foe('dew')) }]], [
    // слънчеви щети
    ['Утринна молитва', 'sun', 'Лице на изток, длани нагоре.', { mods: [mod('p_ray', { damage: 0.025 })] }],
    ['Бял кон на Тангра', 'horse', 'Идва, когато е най-тъмно.', { stats: { crit: 0.015 } }],
    ['Очистващ огън', 'fire_ember', 'Нечистото гори най-ярко.', { mods: [mod('p_skyfire', { damage: 0.05, cooldown: -0.03 })] }],
    ['Дълъг ден', 'hourglass', 'На Еньовден слънцето не бърза.', { mods: [mod('p_ray', { castTime: -0.04, cost: -0.05 })] }],
    ['Жар по нечистото', 'torch', 'Лъчът си тръгва, огънят остава.', { mods: [mod('p_cleanse p_dawn', { damage: 0.08 })], proc: on('hit', 'p_ray', 0.12, 6, foe('holyburn')) }],
    ['Пладне', 'flame', 'По пладне сенките се крият.', { grants: 'p_noon' }],
    ['Слънцето в зенита', 'crown', 'Най-високо, най-горещо.', { mods: [mod('p_noon', { damage: 0.05, heal: 0.15 })], proc: on('hit', 'p_ray', 0.08, 6, { reset: 'p_noon' }) }],
    ['Небесен съд', 'thunder', 'Присъдата пада отвисоко.', { mods: [mod('p_skyfire', { duration: 0.5 })], proc: on('crit', 'p_ray p_noon p_skyfire', 0.7, 14, self('sentence')) }]], [
    // щитове и сила за дружината
    ['Кръвта на рода', 'root', 'Дедите държат ръка на рамото ти.', { stats: { hp: 11, armor: 7 } }],
    ['Дълъг пост', 'river', 'Глътка вода и чиста мисъл.', { stats: { res: 12 }, mods: [mod('p_blessing p_forefathers', { cost: -0.08 })] }],
    ['Спокоен дух', 'yoke_yi', 'Каквото е писано, това е.', { mods: [mod('p_blessing', { absorb: 0.06, cooldown: -0.04 })] }],
    ['Ръка на рамото', 'shield_magic', 'Не си сам, дори когато си сам.', { stats: { damageTaken: -0.015 }, proc: on('hurt', null, 0.15, 12, self('elders')) }],
    ['Силата на имената', 'book', 'Изречеш ли името, отстъпва.', { mods: [mod('p_ray p_cleanse p_skyfire', { damage: 0.03 }), mod('p_cleanse', { cooldown: -0.08 })] }],
    ['Кръг на дедите', 'people', 'Викнеш ли ги, идват всички.', { grants: 'p_forefathers' }],
    ['Жива верига', 'bracer', 'Брънка до брънка, ръка до ръка.', { mods: [mod('p_forefathers p_dawn', { absorb: 0.1, cooldown: -0.06 })], proc: on('cast', 'p_blessing p_forefathers', 0.34, 6, { reset: 'p_dew' }) }],
    ['Пазител на завета', 'scroll', 'Помниш всички имена.', { mods: [mod('p_banner', { cooldown: -0.35 })], proc: on('cast', 'p_blessing p_forefathers', 1, 1, foe('covenant')) }]]],
  rogue: [[ // убиец от засада
    ['Къс замах', 'slash', 'Краткото движение е най-силното.', { mods: [mod('g_stab', { damage: 0.03, cost: -0.05 })] }],
    ['Наточено до косъм', 'dagger', 'Реже паднал косъм.', { stats: { crit: 0.015 } }],
    ['Между ребрата', 'bone', 'Знаеш точно къде.', { mods: [mod('g_stab', { crit: 0.02 }), mod('g_death g_longnight', { damage: 0.025 })] }],
    ['От тъмното', 'shadow', 'Първият удар е половината бой.', { mods: [mod('g_shadow', { cooldown: -0.12 })], proc: on('cast', 'g_shadow g_trip', 0.34, 8, self('ambush')) }],
    ['Хладна глава', 'moon', 'Ръката не бърза, защото знае.', { stats: { critDamage: 0.07 } }],
    ['Изневиделица', 'charge', 'Там, където преди миг нямаше никого.', { grants: 'g_ambush' }],
    ['Удар в гръб', 'skull', 'Честният бой е за честните врагове.', { mods: [mod('g_ambush', { damage: 0.05, cost: -0.1 })], proc: on('crit', 'g_stab', 0.12, 6, { reset: 'g_ambush' }) }],
    ['Нож в тъмното', 'mark', 'Не го виждат. Само го усещат.', { mods: [mod('g_death', { cost: -0.4 })], proc: on('crit', 'g_stab g_ambush', 0.4, 9, { reset: 'g_death' }) }]], [
    // отрови и кръв
    ['Горчив корен', 'root', 'Отварата е стара, рецептата е тайна.', { mods: [mod('g_poison g_gash', { damage: 0.02 })] }],
    ['Змийски рефлекс', 'speed', 'Пръв и последен.', { stats: { attackSpeed: 0.03, parry: 0.006 } }],
    ['Отворена рана', 'bleed', 'Не се затваря, ако не я оставиш.', { mods: [mod('g_gash', { damage: 0.04, cooldown: -0.02 })] }],
    ['Без отдих', 'hourglass', 'Следващият удар вече е тръгнал.', { mods: [mod('g_poison g_gash g_viper', { cost: -0.06 })] }],
    ['Гъста отвара', 'cauldron', 'Вари се три нощи, без да се бърка.', { mods: [mod('g_poison g_gash g_viper', { duration: 0.05 })], proc: on('hit', 'g_poison g_gash', 0.25, 4, { res: 8 }) }],
    ['Пепелянка', 'fang', 'Малка, тиха и последна.', { grants: 'g_viper' }],
    ['Втора капка', 'poison', 'Първата е за болка.', { mods: [mod('g_viper', { damage: 0.04 })], proc: on('hit', 'g_stab g_poison g_gash', 0.1, 6, { reset: 'g_viper' }) }],
    ['Целувка на пепелянка', 'heart', 'Две капки стигат.', { proc: on('hit', 'g_stab g_poison g_gash g_viper g_knives', 1, 1, foe('kiss')) }]], [
    // танк с избягване
    ['Жилаво тяло', 'heart', 'Тънък, но не чуплив.', { stats: { hp: 17, armor: 19 } }],
    ['Меки цървули', 'legs', 'Подметка от заешка кожа.', { stats: { parry: 0.02, threat: 0.35 }, mods: [mod('g_trip g_shadow', { cooldown: -0.08 })] }],
    ['Димен занаят', 'wind', 'Където удрят, теб те няма.', { stats: { parry: 0.018, threat: 0.29 }, proc: on('parry', null, 0.2, 2, { res: 14 }) }],
    ['Подложен крак', 'boots', 'Паднал враг не удря.', { mods: [mod('g_trip', { damage: 0.15, duration: 0.1 }), mod('g_knives', { damage: 0.04, cost: -0.06 })] }],
    ['Гъст дим', 'campfire', 'Тамян, смола и малко късмет.', { stats: { damageTaken: -0.06, damageDealt: -0.06 }, mods: [mod('g_smoke', { cooldown: -0.08, duration: 0.12 })] }],
    ['Лъжлив силует', 'taunt', 'Удрят, където беше.', { grants: 'g_feint' }],
    ['Ответен нож', 'swords', 'Отбиваш с едната ръка, пробождаш с другата.', { mods: [mod('g_feint', { duration: 0.08 }), mod('g_stab', { damage: 0.02 })], proc: on('parry', null, 0.2, 4, { reset: 'g_knives' }) }],
    ['Човек без име', 'stealth', 'Дори сянката ти е чужда.', { mods: [mod('g_smoke', { cooldown: -0.25 })], proc: on('parry', null, 1, 4, { ...self('nameless'), heal: 0.02 }) }]]],
};
const round = (v) => Math.round(v * 1000) / 10;
const signed = (n) => `${n > 0 ? '+' : ''}${n}`;
const RES = { rage: 'гняв', mana: 'мана', energy: 'енергия', focus: 'съсредоточие' };
/** Думите на български. Английските са в en/talents.js със същите ключове. */
const BG = {
  num: (n) => `${n}`.replace('.', ','), q: (s) => (s.includes('„') ? s : `„${s}“`), and: ', ',
  pct: { crit: 'критичен удар', block: 'шанс за блок', parry: 'шанс за отбиване', speed: 'скорост', damageDealt: 'щети', damageTaken: 'поети щети', healingDone: 'лечение', cooldown: 'време за презареждане', attackSpeed: 'скорост на удара', threat: 'заплаха', critDamage: 'щети от критичен удар' },
  flat: { hp: 'живот', res: 'мана', power: 'сила', armor: 'броня', stamina: 'издръжливост', hpRegen: 'живот в секунда извън бой' }, leech: (n) => `${n}% от щетите ти се връщат като живот`,
  mod: { damage: 'щети', heal: 'лечение', crit: 'шанс за критичен', cost: 'разход', cooldown: 'презареждане', castTime: 'време за изричане', duration: 'времетраене', absorb: 'сила на щита' },
  instant: 'става мигновено', free: 'без разход', all: 'всички умения',
  on: { hit: 'при удар', crit: 'при критичен удар', block: 'при блок', parry: 'при отбит удар', kill: 'при убит враг', hurt: 'когато те ударят', heal: 'при лечение', cast: 'при използване' }, using: { hit: ' от ', crit: ' от ', heal: ' от ', cast: ' на ' },
  chance: (n) => ` (${n}% шанс)`, res: (n, c) => `+${n} ${RES[c.resource]}`, heal: (n) => `връща ти ${n}% от живота`, reset: (a) => `${a} е готово веднага`,
  aura: (name, desc, sec, target) => `${name}${target ? ' върху целта' : ''} за ${sec} сек. (${desc})`, icd: (n) => `, най-много веднъж на ${n} сек.`,
  grants: (name, desc) => `Ново умение ${name}: ${desc}`, per: 'За точка: ', ability: (id) => ABILITIES[id], auraOf: (id) => AURAS[id],
};
const low = (s) => s[0].toLowerCase() + s.slice(1);
/** Какво прави талантът, изречено с числата от данните. W: думите на езика. */
export function talentText(t, W = BG) {
  const c = CLASSES[t.classId], names = (ids) => ids.map((id) => W.q(W.ability(id).name)).join(W.and), parts = [];
  if (t.grants) return W.grants(W.q(W.ability(t.grants).name), W.ability(t.grants).desc);
  const stats = Object.entries(t.perRank || {}).map(([k, v]) => (k === 'leech' ? W.leech(W.num(round(v))) : W.pct[k] ? `${W.num(signed(round(v)))}% ${W.pct[k]}` : `${W.num(signed(v))} ${W.flat[k]}`));
  if (stats.length) parts.push(stats.join(', '));
  for (const m of t.mods || []) parts.push(`${m.abilities === 'all' ? W.all : names(m.abilities)}: ${Object.entries(m).filter(([k]) => k !== 'abilities').map(([k, v]) => (v === -1 && k === 'castTime' ? W.instant : v === -1 && k === 'cost' ? W.free : `${W.num(signed(round(v)))}% ${W.mod[k]}`)).join(', ')}`);
  const p = t.proc; if (p) {
    const does = []; if (p.reset) does.push(W.reset(names([p.reset]))); if (p.res) does.push(W.res(p.res, c)); if (p.heal) does.push(W.heal(W.num(round(p.heal))));
    if (p.aura) { const a = W.auraOf(p.aura); does.push(W.aura(W.q(a.name), low(a.desc.replace(/(?<!сек|sec)\.$/, '')), W.num(AURAS[p.aura].duration), p.to === 'target')); }
    parts.push(`${W.on[p.on]}${p.abilities ? W.using[p.on] + names(p.abilities) : ''}${p.chance < 1 ? W.chance(W.num(round(p.chance))) : ''}: ${does.join(', ')}${W.icd(W.num(p.icd / 1000))}`);
  }
  const s = parts.join('; ').replace(/\.$/, '') + '.';
  return t.maxRank > 1 ? W.per + s : s[0].toUpperCase() + s.slice(1);
}
// lore е само думата за вкус; desc е тя и точните числа за една точка.
export const TALENTS = byId(Object.entries(T).flatMap(([classId, branches]) => branches.flatMap((list, branch) => list.map(([name, icon, lore, { stats, mods, proc, grants }], n) => {
  const t = { id: `t_${classId}_${branch}_${n}`, classId, branch, tier: TIER[n], name, icon, lore, maxRank: RANKS[n], level: LEVEL[TIER[n]], ...(stats && { perRank: stats }), ...(mods && { mods }), ...(proc && { proc }), ...(grants && { grants }) };
  return { ...t, desc: `${lore} ${talentText(t)}` };
}))));
if (Object.keys(TALENTS).length !== Object.keys(CLASSES).length * 24) throw new Error('непълни таланти');
