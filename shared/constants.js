// Общи константи за клиент и сървър. Собственик: lead.
/** Приемник на докладите от F2 (cloud/doklad-worker.js): 'https://….workers.dev/report'. Празно = няма приемник. Само адрес, НИКОГА ключ. */
/** Списъкът с приятели в лаунчера (cloud/priyateli-worker.js). */
export const FRIENDS_URL = 'wss://priyateli-681.zmeiova-zemia.workers.dev/ws';
export const REPORT_URL = 'https://dokladi-681.zmeiova-zemia.workers.dev/report';
export const WORLD_SEED = 1337;
export const WORLD_W = 10880, WORLD_D = 8448; // м; x: -2400..2400 (запад→изток), z: -1552..1552 (СЕВЕР = -z)
export const HEIGHT_SCALE = 0.045;       // реални метри → игрови метри (основата; скулптираният релеф вдига Мусала до ≈ 252)
export const WATER_LEVEL = 0;            // Черно море
export const DAY_MS = 20 * 60 * 1000;    // едно денонощие
export const TICK_HZ = 20;               // симулация
export const SNAP_HZ = 10;               // снимки към клиента
export const VIEW_RADIUS = 110;          // interest radius за същества
export { MAX_LEVEL } from './scale.js';
import { when } from './starts.js';
export const INV_SIZE = 40;
export const CHEST_SIZE = 24;
export const PARTY_MAX = 5;
export const FOOD_SLOTS = 3;
export const GCD_MS = 1000;
export const MELEE_RANGE = 3.2;
export const INTERACT_RANGE = 4.5;
export const BUILD_RANGE = 12;
export const STATION_RANGE = 12;         // колко близо трябва да е станцията
export const SPEED = { walk: 2.4, run: 5, sprint: 6.5, swim: 2.8, back: 3.2, mount: 10 }; // м/с
export const FLY_SPEED = 130, FLY_TOP = 900; // летене на админ: м/с и най-голяма височина
export const STAMINA = { base: 100, regen: 14, sprint: 9, jump: 8, dodge: 22, gather: 4, block: 12 };
export const DODGE = { ms: 550, iframesMs: 400, distance: 5 };
export const PICK_MS = 1400;             // толкова трае брането с ръце
export const JUMP_V = 7.5;
export const GRAVITY = 20;
export const PLAYER_RADIUS = 0.4;
export const PLAYER_HEIGHT = 1.8;
// Места по героя. ITEMS[x].slot е видът; пръстените и талисманите имат по две места (ring → ring1, ring2).
export const EQUIP_SLOTS = ['head', 'neck', 'shoulders', 'cape', 'chest', 'wrist', 'hands', 'waist', 'legs', 'feet', 'ring1', 'ring2', 'trinket1', 'trinket2', 'weapon', 'offhand'];
const SLOT_PAIRS = { ring: ['ring1', 'ring2'], trinket: ['trinket1', 'trinket2'] };
/** Местата за вид предмет: 'ring' → ['ring1','ring2'], 'head' → ['head']; непознат вид → []. */
export const slotsOf = (kind) => (Object.hasOwn(SLOT_PAIRS, kind) ? SLOT_PAIRS[kind] : EQUIP_SLOTS.includes(kind) && !/\d$/.test(kind) ? [kind] : []);
/** Къде отива предметът: поисканото място, иначе празното, иначе по-слабото. Един и същ предмет не се носи два пъти: отива върху себе си. */
export function slotFor(equipment, it, ITEMS, want) {
  const all = slotsOf(it?.slot); if (all.length < 2) return all[0] || null;
  const eq = equipment || {}, same = all.find((k) => eq[k]?.item === it.id); if (same) return same;
  if (all.includes(want)) return want;
  const worth = (k) => { const d = ITEMS[eq[k]?.item]; return d ? (d.level || 1) + (d.quality || 0) * 3 : -1; };
  return worth(all[1]) < worth(all[0]) ? all[1] : all[0];
}
// Области (зони). Нивата са ориентир за мобове/ресурси.
// Малките начални области на родовете ги има само когато са включени (data/starts.js); на вид са като областта, в която лежат.
export const REGIONS = {
  ongal:     { name: 'Онгъл', sub: 'Първият стан, лето 680', level: [1, 10], color: '#8fb05a' },
  ludogorie: { name: 'Лудогорие', sub: 'Земята на Аспарух', level: [10, 13], color: '#6fae4a' },
  coast:     { name: 'Черноморие', sub: 'Понтийският бряг', level: [11, 17], color: '#e0c878' },
  danube:    { name: 'Дунавска равнина', sub: 'Долна Мизия', level: [11, 22], color: '#b6b04a' },
  balkan:    { name: 'Стара планина', sub: 'Хемус', level: [17, 26], color: '#3f7a4a' },
  thrace:    { name: 'Тракия', sub: 'Земя на ромеи и рози', level: [22, 30], color: '#d59a4e' },
  strandzha: { name: 'Странджа', sub: 'Гората на огньовете', level: [26, 32], color: '#2f6b52' },
  rhodope:   { name: 'Родопи', sub: 'Планината на Орфей', level: [30, 36], color: '#4a6f8a' },
  rila:      { name: 'Рила и Пирин', sub: 'Царството на змея', level: [34, 40], color: '#cfe0ee' },
  sea:       { name: 'Черно море', sub: 'Понт Евксински', level: [1, 40], color: '#2f6fa8' },
  ...when('veregava', { veregava: { name: 'Верегава', sub: 'Старият проход под Хемус, лято 680', level: [1, 10], color: '#6f9a55' } }),
};
export const QUALITY = [
  { name: 'Обикновен', color: '#ffffff' },
  { name: 'Добър', color: '#4fd154' },
  { name: 'Рядък', color: '#4a9bff' },
  { name: 'Епичен', color: '#b45cff' },
  { name: 'Легендарен', color: '#ff9a2e' },
];
/** 0..1; 0 = полунощ, 0.25 = изгрев, 0.5 = обяд, 0.75 = залез. */
export const dayFraction = (timeMs) => ((timeMs / DAY_MS) % 1 + 1) % 1;
export const NIGHT_START = 0.77, NIGHT_END = 0.23; // дялове от денонощието
export const isNight = (timeMs) => { const f = dayFraction(timeMs); return f < NIGHT_END || f > NIGHT_START; };
export const MOUNT_CAST_MS = 1000;
export const MAX_CHARS = 10;             // герои, които играчът може да създаде в един свят
export const PROF_MAX = 100;             // макс. ниво на професия/умение
export const MAIN_PROFS = 2;             // колко занаята (kind:'craft') може да учи герой; събирателските и готварството са за всички

/** Колко лица има за избор във всеки род и пол. */
export const FACES = 16;
/** Облик на героя: по колко избора има за всяка черта; traits са плъзгачи от −3 до 3 (models-face.js TRAITS). */
export const LOOK = { hair: 12, beard: 8, age: 3, build: 4, ear: 8, mark: 8, iris: 6, traits: 12, amp: 3 };
