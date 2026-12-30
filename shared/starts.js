// Кой къде започва: чисти сметки върху data/starts.js, еднакви за сървъра и клиента. Тук няма съдържание.
import { KIN_START, STARTS, DEFAULT_START } from './data/starts.js';
export { DEFAULT_START } from './data/starts.js';

/** Включените начала: само те съществуват в света. */
export const OPEN_STARTS = Object.values(STARTS).filter((s) => s.id === DEFAULT_START || Object.values(KIN_START).some((k) => k.ready && k.start === s.id));
export const isOpen = (id) => OPEN_STARTS.some((s) => s.id === id);
/** Записи, които ги има само когато началото е включено: ...when('veregava', [ … ]) или ...when('veregava', { … }). */
export const when = (id, rows) => (isOpen(id) ? rows : Array.isArray(rows) ? [] : {});

/** Къде започва НОВ герой от този род. */
export const startForRace = (race) => { const k = Object.hasOwn(KIN_START, race) ? KIN_START[race] : null; return k?.ready && isOpen(k.start) ? k.start : DEFAULT_START; };
/** Написаното в записа → валидно начало. Без поле е стар герой: той е започнал в Онгъла, какъвто и да е родът му. */
export const cleanStart = (saved, race) => (typeof saved === 'string' && saved === startForRace(race) ? saved : DEFAULT_START);
/** Началото на героя: { id, home, giver, land, … } */
export const startOf = (hero) => OPEN_STARTS.find((s) => s.id === hero?.start) || STARTS[DEFAULT_START];
/** Първият човек с работа за героя: водачът на рода му, иначе общият за началото. */
export const giverFor = (race) => { const k = Object.hasOwn(KIN_START, race) ? KIN_START[race] : null, s = startOf({ start: startForRace(race) }); return k?.giver && k.start === s.id ? k.giver : s.giver; };
/** Начална земя на друг род ли е: тя не е стъпка по пътя на този герой. */
export const isForeignStart = (land, start) => land !== startOf({ start }).land && OPEN_STARTS.some((s) => s.land === land);
/** Полага ли се на героя подарена конска поща дотам: свършил е началната си история и още не е стигал. */
export const giftRide = (hero, done, visited) => { const s = startOf(hero); return s.end && s.gift && done.includes(s.end) && !visited.includes(s.gift) ? s.gift : null; };
