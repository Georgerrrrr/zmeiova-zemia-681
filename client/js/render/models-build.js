// Кой модел как се строи: общо за главната нишка (entities.js) и за фоновата (models-worker.js).
import { buildHuman } from './models-human.js';
import { BEASTS as QUADS } from './models-beasts.js';
import { BEASTS as DRAGONS } from './models-dragon.js';
import { SPECIAL } from './models-dungeon.js';
import { BIPEDS } from './models-biped.js';

export const BEASTS = { ...QUADS, ...DRAGONS };
/** Формата на моб: двукрака, особена за подземие или четирикрака. m: {shape, id}. */
export const shapeOf = (m) => BIPEDS[m.shape] || SPECIAL[m.id] || BEASTS[m.shape] || BEASTS.wolf;
/** job: {a} е човек (от resolveLook), {m} е създание; q: ниво на детайл. Връща Geo. */
export const make = (job, q) => job.a ? buildHuman(job.a, q) : shapeOf(job.m).make(job.m, q);
