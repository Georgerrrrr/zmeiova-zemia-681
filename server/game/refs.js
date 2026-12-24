// Общите константи на едно място. POIS идва от world.js, защото там има и y.
import { POIS } from '../../shared/world.js';
export * from '../../shared/constants.js';
export { START_CITY } from '../../shared/geo.js';
export const POIS_ = POIS;
export const CITIES_ = Object.values(POIS).filter((p) => p.kind === 'city'); // първото е столицата
