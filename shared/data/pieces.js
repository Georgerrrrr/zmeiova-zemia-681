// Строителни части. Решетка 2 м; начало = център долу.
import { byId } from './util.js';
const cost = (o) => Object.entries(o).map(([item, qty]) => ({ item, qty }));
const SIZE = { floor: [2, 0.2, 2], wall: [2, 2, 0.2], halfwall: [2, 1, 0.2], doorway: [2, 2, 0.2], window: [2, 2, 0.2], roof: [2, 1, 2], stairs: [2, 2, 2], pillar: [0.4, 2, 0.4], fence: [2, 1.2, 0.2], gate: [2, 2, 0.3],
  campfire: [1.2, 0.5, 1.2], workbench: [2, 1, 1], forge: [2, 1.6, 1.6], cauldron: [1.2, 1.2, 1.2], loom: [1.6, 1.8, 0.8], chest: [1.2, 0.8, 0.8], bed: [1.2, 0.6, 2], torch: [0.3, 1.6, 0.3], table: [2, 0.9, 1], banner: [0.6, 3, 0.6], ward: [1, 2.4, 1] };
const P = (category, shape, id, name, icon, material, hp, level, mats, desc, fn) => ({ id, name, desc, icon, category, cost: cost(mats), size: SIZE[shape], hp, shape, material, level, ...(fn ? { fn } : {}) });
const S = (...a) => P('structure', ...a), T = (...a) => P('station', ...a), F = (...a) => P('furniture', ...a), D = (...a) => P('defense', ...a);
export const PIECES = byId([
  T('campfire', 'campfire', 'Огнище', 'campfire', 'stone', 100, 1, { wood: 3, flint: 2 }, 'Сърцето на всеки дом. Готви се, топли се, разказва се.', 'cooking'),
  T('workbench', 'workbench', 'Майсторска маса', 'workbench', 'wood', 200, 1, { wood: 10 }, 'За кожа, дърво и прости оръжия.', 'workbench'),
  T('forge', 'forge', 'Ковачница', 'forge', 'stone', 400, 4, { stone: 16, coal: 6, hide: 2 }, 'Мях, жар и наковалня.', 'forge'),
  T('loom', 'loom', 'Стан', 'loom', 'wood', 200, 5, { finewood: 6, thread: 6 }, 'Тук се раждат платна и шевици.', 'loom'),
  T('cauldron', 'cauldron', 'Билкарски котел', 'cauldron', 'iron', 250, 4, { copper_ingot: 4, stone: 4 }, 'Ври, къкри и понякога говори.', 'cauldron'),
  S('floor', 'wood_floor', 'Дървен под', 'floor', 'wood', 200, 1, { wood: 2 }, 'Дъски вместо кал.'),
  S('wall', 'wood_wall', 'Дървена стена', 'wall', 'wood', 250, 1, { wood: 3 }, 'Плетена и измазана с глина.'),
  S('halfwall', 'wood_halfwall', 'Ниска дървена стена', 'wall', 'wood', 150, 1, { wood: 2 }, 'Да виждаш кой идва.'),
  S('doorway', 'wood_doorway', 'Дървен вход', 'door', 'wood', 220, 1, { wood: 3 }, 'Отворен за приятели.'),
  S('doorway', 'wood_door', 'Дървена врата', 'door', 'wood', 260, 1, { wood: 5, resin: 1 }, 'Затваря се отвътре.', 'door'),
  S('window', 'wood_window', 'Дървен прозорец', 'wall', 'wood', 200, 1, { wood: 3 }, 'С капак срещу навите.'),
  S('roof', 'wood_roof', 'Сламен покрив', 'roof', 'wood', 200, 1, { wood: 2, reed: 2 }, 'Тръстиката държи суша.'),
  S('stairs', 'wood_stairs', 'Дървени стълби', 'stairs', 'wood', 220, 1, { wood: 4 }, 'Нагоре, към Тангра.'),
  S('pillar', 'wood_pillar', 'Дървен стълб', 'finewood', 'wood', 260, 1, { wood: 2 }, 'Резбован с тамги.'),
  S('floor', 'stone_floor', 'Каменен под', 'floor', 'stone', 700, 8, { stone: 4 }, 'Дялан камък, като в двореца на Плиска.'),
  S('wall', 'stone_wall', 'Каменна стена', 'wall', 'stone', 900, 8, { stone: 6 }, 'Преживява и строителя си.'),
  S('halfwall', 'stone_halfwall', 'Нисък каменен зид', 'wall', 'stone', 550, 8, { stone: 3 }, 'За стрелци.'),
  S('doorway', 'stone_doorway', 'Каменна арка', 'door', 'stone', 800, 8, { stone: 6 }, 'Така са строили ромеите.'),
  S('window', 'stone_window', 'Каменен прозорец', 'wall', 'stone', 750, 8, { stone: 5 }, 'Тесен, за стрела навън, а не навътре.'),
  S('stairs', 'stone_stairs', 'Каменни стълби', 'stairs', 'stone', 800, 8, { stone: 7 }, 'Не скърцат.'),
  S('pillar', 'stone_pillar', 'Каменна колона', 'altar_stone', 'stone', 900, 8, { stone: 4 }, 'Място за надпис.'),
  S('roof', 'tile_roof', 'Керемиден покрив', 'roof', 'stone', 600, 10, { stone: 3, wood: 2 }, 'Керемиди по ромейски образец.'),
  D('fence', 'wood_fence', 'Дървена ограда', 'fence', 'wood', 180, 1, { wood: 3 }, 'Спира овце и замисля глигани.'),
  D('gate', 'wood_gate', 'Порта', 'door', 'wood', 350, 2, { wood: 8, resin: 2 }, 'Дървена порта за двора.', 'door'),
  D('fence', 'palisade', 'Заострен частокол', 'fence', 'wood', 400, 4, { wood: 6, flint: 2 }, 'Острото е навън.'),
  D('gate', 'iron_gate', 'Обкована порта', 'door', 'iron', 1500, 10, { finewood: 8, iron_ingot: 6 }, 'Таранът ще се изпоти.', 'door'),
  D('ward', 'ward', 'Камък на Тангра', 'yoke_yi', 'stone', 600, 3, { stone: 12, resin: 4, bone: 4 }, 'Знакът ıYı пази 20 метра наоколо от чужд строеж.', 'ward'),
  F('chest', 'chest', 'Ракла', 'chest', 'wood', 250, 1, { wood: 10, resin: 2 }, 'Шарена ракла с двайсет и четири места.', 'chest'),
  F('bed', 'bed', 'Одър с кожи', 'bed', 'wood', 200, 1, { wood: 8, hide: 3 }, 'Полегни и ще се прераждаш тук.', 'bed'),
  F('torch', 'torch', 'Факла', 'torch', 'wood', 60, 1, { wood: 1, resin: 1 }, 'Нощем навите не обичат светлина.', 'light'),
  F('table', 'table', 'Трапеза', 'table', 'wood', 200, 2, { wood: 6 }, 'Място има за всички.'),
  F('banner', 'banner', 'Конска опашка', 'banner', 'wood', 150, 3, { wood: 3, wool: 5, thread: 2 }, 'Бойното знаме на прабългарите.'),
]);
