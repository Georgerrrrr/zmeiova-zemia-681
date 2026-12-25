// Станции по селищата (местата им са в STATIONS на shared/world.js). Строеж от играчи няма.
import { byId } from './util.js';
const cost = (o) => Object.entries(o).map(([item, qty]) => ({ item, qty }));
const SIZE = { campfire: [1.2, 0.5, 1.2], workbench: [2, 1, 1], forge: [2, 1.6, 1.6], cauldron: [1.2, 1.2, 1.2], loom: [1.6, 1.8, 0.8] };
const T = (shape, id, name, icon, material, hp, level, mats, desc, fn) => ({ id, name, desc, icon, category: 'station', cost: cost(mats), size: SIZE[shape], hp, shape, material, level, fn });
export const PIECES = byId([
  T('campfire', 'campfire', 'Огнище', 'campfire', 'stone', 100, 1, { wood: 3, flint: 2 }, 'Сърцето на всеки дом. Готви се, топли се, разказва се.', 'cooking'),
  T('workbench', 'workbench', 'Майсторска маса', 'workbench', 'wood', 200, 1, { wood: 10 }, 'За кожа, дърво и прости оръжия.', 'workbench'),
  T('forge', 'forge', 'Ковачница', 'forge', 'stone', 400, 4, { stone: 16, coal: 6, hide: 2 }, 'Мях, жар и наковалня.', 'forge'),
  T('loom', 'loom', 'Стан', 'loom', 'wood', 200, 5, { finewood: 6, thread: 6 }, 'Тук се раждат платна и шевици.', 'loom'),
  T('cauldron', 'cauldron', 'Билкарски котел', 'cauldron', 'iron', 250, 4, { copper_ingot: 4, stone: 4 }, 'Ври, къкри и понякога говори.', 'cauldron'),
]);
