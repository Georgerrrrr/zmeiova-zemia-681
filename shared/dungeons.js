// Подземия: план на стаите, входове и места на враговете. Чисти данни и сметки; ползват ги сървърът, клиентът и рисуването.
// Всяко подземие стои далеч извън картата (x > DUNGEON_X) и има SLOTS еднакви копия по z: всяка дружина влиза в свое.
import { POIS } from './geo.js';

export const DUNGEON_X = 8000, SLOTS = 12, PITCH = 640;   // едно копие = квадрат PITCH × PITCH; планът е в местни координати около центъра му
const R = (id, x, z, w, d, h, kind) => ({ id, x, z, w, d, h, kind });   // правоъгълник: център, ширина по x, дълбочина по z, височина на тавана; kind: hall | corridor | boss
// packs: [x, z, 'moб моб ...'] най-много четирима; bosses: [моб, x, z, yaw]; pillars: [x, z, r]; spawn: къде стъпваш вътре; exit: порталът навън (в началото), out2: порталът след последния бос
const LIST = [
  { id: 'grobnica', name: 'Гетската гробница', en: "The Getic Tomb", loreEn: "Beneath the mound at Sveshtari a king still counts his gold, and his wife still waits for him.", lore: 'Под могилата при Свещари един цар още брои златото си, а жена му още го чака.', level: [13, 17], at: 'barrow_sveshtari', theme: 'tomb', light: '#ffb060', fog: '#1a120c',
    spawn: { x: 0, z: 100, yaw: Math.PI }, exit: { x: 0, z: 106 }, out2: { x: 0, z: -146 },
    rooms: [R('vhod', 0, 98, 14, 20, 6, 'hall'), R('k1', 0, 78, 5, 24, 4.5, 'corridor'), R('zala1', 0, 52, 30, 30, 8, 'hall'), R('k2', -23, 52, 20, 5, 4.5, 'corridor'), R('nisha', -42, 52, 20, 22, 6, 'hall'), R('k3', 0, 28, 5, 22, 4.5, 'corridor'),
      R('bos1', 0, 2, 34, 32, 10, 'boss'), R('k4', 25, 2, 20, 5, 4.5, 'corridor'), R('zala2', 45, -8, 24, 44, 8, 'hall'), R('k5', 45, -44, 5, 32, 4.5, 'corridor'), R('zala3', 45, -72, 30, 28, 8, 'hall'), R('k6', 22, -72, 20, 5, 4.5, 'corridor'), R('zala4', 0, -72, 28, 26, 8, 'hall'), R('k7', 0, -94, 6, 22, 5, 'corridor'), R('bos2', 0, -126, 44, 46, 14, 'boss')],
    pillars: [[-8, 44, 1.1], [8, 44, 1.1], [-8, 60, 1.1], [8, 60, 1.1], [-10, 10, 1.3], [10, 10, 1.3], [-10, -7, 1.3], [10, -7, 1.3], [40, 4, 1], [50, 4, 1], [40, -20, 1], [50, -20, 1], [-14, -114, 1.5], [14, -114, 1.5], [-14, -138, 1.5], [14, -138, 1.5]],
    packs: [[0, 78, 'd_strazh'], [-5, 52, 'd_strazh d_strazh'], [7, 50, 'd_zhrec d_strazh'], [-42, 52, 'd_strazh d_strazh d_zhrec d_kuche'], [0, 28, 'd_kuche d_kuche'], [45, 6, 'd_strazh d_zhrec'], [45, -10, 'd_kuche d_kuche d_strazh'], [45, -24, 'd_strazh d_strazh'], [45, -46, 'd_kuche'], [42, -72, 'd_strazh d_strazh d_zhrec'], [22, -72, 'd_strazh'], [-2, -72, 'd_strazh d_kuche d_zhrec'], [0, -94, 'd_strazh d_strazh']],
    bosses: [['d_boss_carica', 0, -6, 0], ['d_boss_dromihet', 0, -136, 0]] },
  { id: 'peshtera', name: 'Магурата на змея', en: "The Zmey's Cavern", loreEn: "In the cave below the Stone Giants the paintings move whenever the fire flickers. And they are not alone.", lore: 'В пещерата под каменните великани рисунките по стените се движат, щом огънят трепне. И не само те.', level: [24, 28], at: 'belogradchik', theme: 'cave', light: '#ff7a3a', fog: '#140c10',
    spawn: { x: -90, z: 60, yaw: Math.PI / 2 }, exit: { x: -97, z: 60 }, out2: { x: 112, z: -84 },
    rooms: [R('vhod', -88, 60, 26, 22, 9, 'hall'), R('k1', -65, 60, 24, 7, 6, 'corridor'), R('zala1', -36, 54, 38, 38, 13, 'hall'), R('k2', -36, 26, 7, 22, 6, 'corridor'), R('zala2', -36, -4, 34, 42, 12, 'hall'), R('k3', -8, 54, 22, 7, 6, 'corridor'), R('zala3', 18, 52, 34, 34, 12, 'hall'), R('k4', 18, 26, 8, 22, 6, 'corridor'),
      R('bos1', 14, -8, 46, 50, 16, 'boss'), R('k5', -11, -6, 20, 7, 6, 'corridor'), R('k6', 46, -14, 22, 7, 6, 'corridor'), R('zala4', 72, -14, 34, 38, 12, 'hall'), R('k7', 78, -42, 8, 22, 6, 'corridor'), R('bos2', 84, -78, 66, 54, 22, 'boss')],
    pillars: [[-44, 46, 1.8], [-28, 64, 1.6], [-44, 4, 1.7], [-28, -12, 1.7], [10, 60, 1.6], [26, 44, 1.6], [0, 6, 2], [28, -22, 2], [64, -6, 1.7], [80, -22, 1.7], [66, -62, 2.2], [104, -66, 2.2], [68, -96, 2.2]],
    packs: [[-66, 60, 'd_prilep d_prilep'], [-40, 56, 'd_smok d_smok'], [-26, 48, 'd_prilep d_prilep d_smok'], [-36, 24, 'd_smok'], [-38, 0, 'd_ognenik d_smok d_smok'], [-34, -16, 'd_ognenik d_ognenik'], [-8, 54, 'd_prilep'], [16, 56, 'd_smok d_smok d_prilep d_prilep'], [24, 42, 'd_ognenik'], [18, 25, 'd_ognenik d_smok'], [46, -14, 'd_smok d_smok'], [70, -6, 'd_ognenik d_ognenik d_smok'], [76, -24, 'd_ognenik d_prilep d_prilep'], [78, -42, 'd_ognenik d_ognenik']],
    bosses: [['d_boss_smokinya', 14, -14, 0], ['d_boss_zmeitsa', 84, -88, 0]] },
  { id: 'krepost', name: 'Потъналата крепост', en: "The Sunken Fortress", loreEn: "The sea took the walls but not the garrison. When the water draws back, the gate near Beglik Tash opens.", lore: 'Морето взе стените, но не и стражата. Когато водата се отдръпне, портата край Беглик Таш се отваря.', level: [30, 34], at: 'beglik_tash', theme: 'sunken', light: '#6fd8d0', fog: '#081618',
    spawn: { x: 0, z: 118, yaw: Math.PI }, exit: { x: 0, z: 124 }, out2: { x: 0, z: -152 },
    rooms: [R('vhod', 0, 116, 18, 20, 8, 'hall'), R('k1', 0, 94, 7, 26, 6, 'corridor'), R('dvor', 0, 58, 54, 48, 16, 'hall'), R('k2', -36, 58, 20, 6, 5, 'corridor'), R('oruzheina', -56, 52, 22, 34, 8, 'hall'), R('k3', -56, 24, 6, 24, 5, 'corridor'), R('cisterna', -52, -6, 34, 38, 11, 'hall'), R('k4', 36, 58, 20, 6, 5, 'corridor'), R('kula', 56, 52, 22, 34, 8, 'hall'), R('k5', 56, 24, 6, 24, 5, 'corridor'), R('hram', 52, -6, 34, 38, 11, 'hall'),
      R('k6', -26, -8, 20, 6, 5, 'corridor'), R('k7', 26, -8, 20, 6, 5, 'corridor'), R('bos1', 0, -10, 36, 40, 14, 'boss'), R('k8', 0, -46, 8, 34, 7, 'corridor'), R('zala', 0, -76, 34, 28, 10, 'hall'), R('k9', 0, -98, 8, 18, 7, 'corridor'), R('bos2', 0, -132, 56, 52, 20, 'boss')],
    pillars: [[-14, 46, 1.3], [14, 46, 1.3], [-14, 70, 1.3], [14, 70, 1.3], [-60, -14, 1.3], [-44, 2, 1.3], [60, -14, 1.3], [44, 2, 1.3], [-11, 2, 1.4], [11, 2, 1.4], [-11, -22, 1.4], [11, -22, 1.4], [-9, -76, 1.2], [9, -76, 1.2], [-18, -118, 1.8], [18, -118, 1.8], [-18, -146, 1.8], [18, -146, 1.8]],
    packs: [[0, 94, 'd_udavnik d_udavnik'], [-10, 58, 'd_udavnik d_udavnik d_rusalka'], [12, 60, 'd_rak d_udavnik'], [0, 40, 'd_udavnik d_udavnik d_rak d_rusalka'], [-56, 56, 'd_udavnik d_udavnik'], [-56, 42, 'd_rusalka d_rak'], [-56, 22, 'd_rak'], [-52, -6, 'd_udavnik d_rusalka d_rusalka'], [56, 56, 'd_rak d_udavnik'], [56, 42, 'd_rusalka d_udavnik'], [56, 22, 'd_udavnik'], [52, -6, 'd_rak d_rusalka d_udavnik'], [0, -46, 'd_udavnik d_udavnik'], [-6, -76, 'd_rusalka d_rusalka d_udavnik'], [8, -74, 'd_rak d_rak'], [0, -98, 'd_udavnik d_rusalka']],
    bosses: [['d_boss_kastrofilak', 0, -16, 0], ['d_boss_mornik', 0, -142, 0]] },
];
export const DUNGEONS = Object.fromEntries(LIST.map((d, i) => [d.id, Object.assign(d, { index: i, packs: d.packs.map(([x, z, m]) => ({ x, z, mobs: m.split(' ') })), bosses: d.bosses.map(([mob, x, z, yaw]) => ({ mob, x, z, yaw })), pillars: d.pillars.map(([x, z, r]) => ({ x, z, r })) })]));
export const DUNGEON_LIST = LIST;
/** Центърът на копие slot. Местна точка (lx,lz) → свят: { x: o.x + lx, z: o.z + lz }. */
export const dungeonOrigin = (id, slot) => ({ x: DUNGEON_X + PITCH * (DUNGEONS[id].index + 0.5), z: PITCH * (slot - SLOTS / 2 + 0.5) });
/** (x,z) в света → { d, slot, x, z (местни) } или null, ако не е в подземие. */
export function dungeonAt(x, z) {
  if (!(x > DUNGEON_X)) return null; const i = Math.floor((x - DUNGEON_X) / PITCH), s = Math.floor(z / PITCH) + SLOTS / 2, d = LIST[i]; if (!d || s < 0 || s >= SLOTS) return null;
  return { d, slot: s, x: x - DUNGEON_X - PITCH * (i + 0.5), z: z - PITCH * (s - SLOTS / 2 + 0.5) };
}
export const inDungeon = (x) => x > DUNGEON_X;
/** Стаята (или коридорът), в която е местна точка, на поне r от стената; иначе null. Съседните правоъгълници се застъпват и образуват проход. */
export function roomAt(d, lx, lz, r = 0) { let best = null; for (const q of d.rooms) if (Math.abs(lx - q.x) <= q.w / 2 - r && Math.abs(lz - q.z) <= q.d / 2 - r) { if (!best || q.h > best.h) best = q; } return best; }
const WALL = { wall: true, h: 30 };
/** Стена или колона, която кръг с радиус r докосва, или null. */
export function dungeonCollider(x, z, r = 0.4) {
  const q = dungeonAt(x, z); if (!q) return WALL; const { d } = q;
  for (const p of d.pillars) if ((q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (p.r + r) ** 2) return p;
  // осем точки по кръга трябва да са на пода: така ъглите между стая и коридор се минават гладко
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (!roomAt(d, q.x + Math.cos(a) * r, q.z + Math.sin(a) * r)) return WALL; }
  return null;
}
/** Входът горе на земята: точка до мястото (POI), където стои порталът. Сървърът и рисуването я ползват еднакво. */
export const entranceSpec = (d) => { const p = POIS[d.at]; return { x: p.x, z: p.z, radius: p.radius }; };
