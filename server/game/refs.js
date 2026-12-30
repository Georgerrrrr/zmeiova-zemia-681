// Общите константи на едно място. POIS идва от world.js, защото там има и y.
import { POIS } from '../../shared/world.js';
export { inBounds } from '../../shared/world.js';
import * as K from '../../shared/constants.js';
export * from '../../shared/constants.js';
export { DEFAULT_START, cleanStart, startOf, giverFor, startForRace, giftRide } from '../../shared/starts.js';
export const POIS_ = POIS;
export const CITIES_ = Object.values(POIS).filter((p) => p.kind === 'city'); // първото е столицата
export const BASE_SLOTS = K.BASE_SLOTS ?? 24;   // раницата на нов герой; старите пазят своите INV_SIZE места
export const BAG_SLOTS = K.BAG_SLOTS ?? 5;       // места за чанти
export const BREATH_MS = K.BREATH_MS ?? 40e3;    // колко стига дъхът под водата
