// Изходите на селищата и собственото лице на градовете: само данни и подредба, без three и без DOM. Рисува ги client/js/render/world-towns-own.js.
// Град без запис в TOWN_PLANS се подрежда по стила си (world.js, PLAN). Описанието на всеки е в docs/ГРАДОВЕ.md.

import { TEN_SIZES, TEN_PLANS } from './towns-ten.js';

/** Колко изхода най-малко има ограден град според радиуса си. Никога един; никога повече от четири. */
export const exitsFor = (radius) => (radius <= 45 ? 2 : radius <= 55 ? 3 : 4);

/** Стените: [дължина на парчето, височина, дебелина, полуширина на портата, вид на портата]. */
export const WALLS = {
  stone: [13, 6.2, 2.2, 5.2, 'stone'], palisade: [9, 4.2, 0.9, 4.4, 'palisade'], wattle: [9, 1.7, 0.4, 4.4, 'wattle'],
  rampart: [9, 5.4, 4.2, 4.8, 'palisade'],   // пръстен насип с ниска ограда отгоре
  patched: [8, 3.4, 1.3, 4.4, 'wattle'],     // стара каменна стена, кърпена с плет
};
/** Размери на собствените сгради: [ширина, дължина, височина, кръгла?]. */
export const OWN_SIZES = {
  round_hall: [19, 19, 17, 1], clan_yurt: [7, 7, 4.4, 1], corral: [18, 18, 1.5, 1],
  metropolis: [15, 26, 16], stonehouse: [6.4, 7.6, 6.4], amphorae: [2.4, 1.8, 1.2], seawall: [8, 0.9, 1.3],
  hotspring: [16, 16, 1.1, 1], asklepios: [9, 7, 7], channel: [4.1, 1, 0.3], hives: [2.6, 1, 1.2], ...TEN_SIZES,
};
const RAD = Math.PI / 180;
/** Уличка: дъга около площада, точките са спрямо центъра. Ъглите са в градуси: 0 = юг, 90 = изток. */
const arc = (r, a0, a1) => Array.from({ length: 13 }, (_, i) => { const a = (a0 + (a1 - a0) * i / 12) * RAD; return [Math.sin(a) * r, Math.cos(a) * r]; });

/**
 * exits: предпочитани посоки за изходите, които не идват от път. open: [от, до] без стена (към морето).
 * lanes: улички вътре. build(k): k.put(вид, ъгъл°, разстояние, {rot°, ...}) слага, ако мястото е свободно; без rot лицето е към площада.
 */
export const TOWN_PLANS = {
  ...TEN_PLANS,
  // Столица, която още се гради: насип, четири порти, кръгове от юрти по родове и голямата кръгла зала.
  pliska: {
    wall: 'rampart', exits: [-95, 72],
    build(k) {
      k.put('round_hall', 184, 39.5); k.put('temple', 222, 42.5); k.put('longhouse', 161, 49); k.put('longhouse', 124, 55); k.put('forge', -113, 34);
      // родов кръг: юрти около свое огнище, отворен към площада; v = цветът на рода
      [[36, 0.1], [-25, 0.4], [-70, 0.7]].forEach(([a, v]) => { const [x, z] = k.at(a, 45), c = k.at(a, 0); void c; for (let i = 1; i < 7; i++) { const b = a + 180 + i * 360 / 7; k.putAt('clan_yurt', x + Math.sin(b * RAD) * 10.4, z + Math.cos(b * RAD) * 10.4, b + 180, { v }); } k.putAt('campfire', x, z, 0, { w: 2, d: 2, h: 1.2, round: 1, r: 1 }); k.putAt('horsetail', x + Math.sin(a * RAD) * 3.2, z + Math.cos(a * RAD) * 3.2, 0, { w: 0.5, d: 0.5, h: 7, round: 1, r: 0.25 }); });
      k.put('corral', 104, 41, { boxes: [] }); k.put('stable', 107, 57); k.put('haystack', 92, 55); k.put('haystack', 88, 49);
      k.put('stall', -48, 25); k.put('stall', 18, 25.5); k.put('stall', 52, 25.5); k.put('stall', 118, 25.5); k.put('well', 88, 25.5);
      for (const [t, a, r] of [['woodpile', 168, 26], ['woodpile', 172, 29], ['woodpile', 200, 26], ['cart', 163, 31], ['cart', -128, 27], ['barrels', -100, 40], ['crates', -122, 42], ['drying', 12, 60], ['drying', -50, 58], ['cart', 55, 60], ['haystack', -47, 38], ['woodpile', -103, 56], ['cart', 235, 56], ['woodpile', 190, 58], ['barrels', 152, 38], ['drying', 60, 34], ['haystack', 10, 45]]) k.put(t, a, r);
      k.mark('campfire', 34, 7, 2, 1.2); for (let i = 0; i < 7; i++) k.mark('horsetail', 25 + i * 360 / 7, k.plaza - 1.5, 0.5, 6);
    },
  },
  // Каменен град на брега: тесни улички от нанизани къщи, голямата базилика над водата, баните на императора.
  mesemvria: {
    exits: [], open: [2, 122], mole: 'beacon',
    lanes: [arc(28.3, -60, -158), arc(28.3, -30, 8)],
    build(k) {
      k.put('metropolis', 100, 30.5, { force: 1 }); k.put('baths', 146, 28.5); k.put('warehouse', 18, 25); k.put('domus', -104, 22, { v: 0.5 }); k.put('forge', -72, 21.5);
      for (const [a, r] of [[-62, 34], [-76, 34], [-90, 34], [-104, 34], [-118, 34], [-132, 34], [-146, 34], [-128, 21.6], [-149, 21.6], [-30, 34], [-15, 34.4], [-21, 21.6], [-160, 34], [172, 34.4], [178, 23]]) k.put('stonehouse', a, r, { gap: 0.25, rot: r > 28 ? a + 180 : a, v: ((a + 180) * 0.37 + r) % 1 });
      for (let a = 8; a < 122; a += 11) if (Math.abs(a - k.sea) > 12 && Math.abs(a - 100) > 16) k.put('seawall', a, 41.5, { rot: a, force: 1 });
      k.put('stall', 34, 21); k.put('stall', 66, 21); k.put('stall', 74, 25.5); k.put('stall', -88, 17.6); k.put('well', -57, 19);
      for (const [t, a, r, v] of [['amphorae', 40, 30, 0.2], ['amphorae', 62, 30, 0.7], ['amphorae', 30, 36, 0.4], ['amphorae', 68, 35, 0.9], ['amphorae', 120, 20, 0.5], ['drying', 72, 38, 0.8], ['drying', 34, 40, 0.9], ['drying', 25, 40, 0.8], ['crates', 58, 34, 0.3], ['barrels', 42, 35, 0.5], ['amphorae', -112, 17.5, 0.1], ['cart', 164, 19, 0.7], ['barrels', -38, 36, 0.5]]) k.put(t, a, r, { v });
      for (let i = 0; i < 6; i++) k.mark('brazier', 6 + i * 60, k.plaza - 1.2, 0.8, 1.6); k.mark('column', 95 - 16, k.plaza - 0.8, 1, 5.4, { v: 0.2 }); k.mark('column', 95 + 24, k.plaza - 0.8, 1, 5.4, { v: 0.2 });
    },
  },
  // Село в развалините на стария град при горещия извор под планината.
  pautalia: {
    wall: 'patched', exits: [-170],
    build(k) {
      k.put('hotspring', -57, 28); k.put('asklepios', -91, 29.5); k.put('longhouse', 118, 28); k.put('forge', 88, 25); k.put('granary', 141, 23); k.put('granary', 152, 31);
      for (let a = -38; a < 38; a += 13) k.put('channel', a, 18.2, { rot: a, solid: 0, force: 1 });
      for (const [t, a, r, v] of [['loghouse', 12, 29, 0.8], ['zemlyanka', -14, 32, 0.3], ['loghouse', 36, 31, 0.9], ['zemlyanka', 98, 33.5, 0.7], ['loghouse', 168, 31, 0.7], ['zemlyanka', -152, 26, 0.2], ['loghouse', -133, 31.5, 0.95], ['zemlyanka', -113, 24, 0.6], ['zemlyanka', -160, 34, 0.8], ['zemlyanka', 134, 33, 0.4], ['zemlyanka', -28, 24, 0.1], ['zemlyanka', 25, 21.5, 0.5]]) k.put(t, a, r, { v });
      k.put('stall', 104, 18.5); k.put('stall', 128, 18.5); k.put('stall', -108, 18); k.put('well', 150, 18.5);
      for (const [t, a, r] of [['hives', 6, 36.5], ['hives', 1, 36.5], ['hives', -4, 36.8], ['haystack', 48, 35], ['woodpile', 158, 24], ['barrels', -72, 18], ['drying', 80, 33], ['haystack', -122, 34], ['cart', 74, 33], ['woodpile', -100, 36], ['barrels', 110, 36], ['woodpile', -40, 36.5]]) k.put(t, a, r);
      k.mark('campfire', 34, 5.5, 2, 1.2); k.mark('idol', 180, 6, 1.4, 5); for (const a of [-74, -40]) k.mark('column', a, k.plaza + 0.6, 1, 5.4, { v: 0.3 }); for (let i = 0; i < 4; i++) k.mark('brazier', 50 + i * 90, k.plaza - 1.2, 0.8, 1.6);
    },
  },
};
