// Превод на данните: слива английските текстове върху готовите обекти, на място. Вика се веднъж, преди да се създаде интерфейсът.
// Връщане към български = презареждане на страницата. Без DOM и без node модули.
const isObj = (v) => v && typeof v === 'object';
/** Слива само низове; масивите от записи с id (реки, езера) се намират по id, останалите по индекс. */
export function mergeText(target, src) {
  if (Array.isArray(target) && !Array.isArray(src)) { for (const e of target) if (src[e.id]) mergeText(e, src[e.id]); return target; }
  for (const k in src) {
    if (isObj(src[k])) { if (isObj(target[k])) mergeText(target[k], src[k]); }
    else if (k in target) target[k] = src[k];
  }
  return target;
}
/** Всички преведени таблици: { ITEMS: {id: {name, desc}}, … } */
export async function loadTexts(lang) {
  if (lang !== 'en') return null;
  const parts = await Promise.all([import('./en/voice.js'), import('./en/npcs.js'), import('./en/quests.js'), import('./en/items.js'), import('./en/abilities.js'),
    import('./en/classes.js'), import('./en/talents.js'), import('./en/mobs.js'), import('./en/pieces.js'), import('./en/places.js'), import('./en/lands.js'), import('./en/zmeyche.js')]);
  return Object.assign({}, ...parts.map((m) => m.default));
}
/** Обектите, върху които се слива: данните + местата, областите, възлите, реките и качествата. */
export async function textTargets() {
  const [data, geo, world, constants] = await Promise.all([import('./index.js'), import('../geo.js'), import('../world.js'), import('../constants.js')]);
  return { ...data, POIS: geo.POIS, RIVERS: geo.RIVERS, NODE_TYPES: world.NODE_TYPES, LAKES: world.LAKES, REGIONS: constants.REGIONS, QUALITY: constants.QUALITY };
}
let done = null;
export async function localize(lang) {
  if (lang !== 'en' || done === lang) return;
  const [texts, targets] = await Promise.all([loadTexts(lang), textTargets()]);
  for (const table in texts) mergeText(targets[table], texts[table]);
  done = lang;
}
