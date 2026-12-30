// Първите 30 минути: местата от гръбнака, които нямат свое място на картата. Чисти числа: ползват ги поръките, сървърът и рисуването.
import { POIS } from './geo.js';
const O = POIS.ongal;
/** Крайният огън: поляната на изток от юртите, вън от сигурната зона. Спрямо стана. */
export const OGAN_AT = { poi: 'ongal', dx: 108, dz: 8, r: 16 };
/** Пътеката от вала към Змейските ребра, където ги пресрещат. */
export const PATEKA_AT = { poi: 'ongal', dx: 62, dz: 70, r: 26 };
const at = (o) => ({ x: POIS[o.poi].x + o.dx, z: POIS[o.poi].z + o.dz, r: o.r });
export const OGAN = at(OGAN_AT), PATEKA = at(PATEKA_AT);
/** Мястото на цел: самото място или отместено от него. */
export const spotOf = (o, pois = POIS) => { const p = pois[o.poi]; return p && (o.dx === undefined ? p : { x: p.x + o.dx, z: p.z + o.dz, radius: o.r }); };
/** Къде слиза от гърба на змеицата: при Тамира. */
export const KACANE = { x: O.x + 8, z: O.z - 3 };
