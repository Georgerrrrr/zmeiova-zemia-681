// Първите 30 минути: местата от гръбнака, които нямат свое място на картата. Чисти числа: ползват ги поръките, сървърът и рисуването.
import { POIS } from './geo.js';
import { FALLEN, GNEZDO, spineZ } from './rebra.js';
const O = POIS.ongal;
/** Крайният огън: поляната на изток от юртите, вън от сигурната зона. Спрямо стана. */
export const OGAN_AT = { poi: 'ongal', dx: 108, dz: 8, r: 16 };
/** Пътеката към Змейските ребра: при последната люспа, за да не се връща никой назад. */
export const PATEKA_AT = { poi: 'ongal', dx: 116, dz: 24, r: 26 };
const at = (o) => ({ x: POIS[o.poi].x + o.dx, z: POIS[o.poi].z + o.dz, r: o.r });
export const OGAN = at(OGAN_AT), PATEKA = at(PATEKA_AT);

// Пътят на яйцето (docs/ПЪТЯТ-НА-ЯЙЦЕТО.md)
const by = (dx, dz, r) => ({ x: O.x + dx, z: O.z + dz, r });
/** Горещите люспи, една след друга: от вала към ребрата. r: на толкова се вдига. */
export const LYUSPI = [by(30, 98, 2.2), by(60, 72, 2.2), by(116, 24, 2.2)];
/** Сърцето на Ребрата: lit ms светят, после до period са тъмни. Заслоните са при ребрата 0–4 (stops[0] е началото, другите са четирите удара);
 * там вятърът не стига. Един светъл миг стига за точно един заслон. half: колко встрани от пътеката важи. */
export const SARTSE = { period: 6000, lit: 3400, half: 11, stops: [0, 1, 2, 3, 4].map((i) => { const x = O.x + 160 + i * 11; return { x, z: spineZ(x), r: 2.6 }; }) };
/** Ритъмът в миг ms по часа на сървъра: lit свети ли, k 0..1 докъде е сегашната част, left ms до смяната, beat пореден удар. */
export function sartse(ms) { const P = SARTSE.period, t = ((ms % P) + P) % P, lit = t < SARTSE.lit; return { lit, k: lit ? t / SARTSE.lit : (t - SARTSE.lit) / (P - SARTSE.lit), left: (lit ? SARTSE.lit : P) - t, beat: Math.floor(ms / P) }; }
/** Майката в гнездото: quiet = от колко близо се върви тихо; fast м/с вече я плаши и връща при back; reach = толкова близо копието се вади за hold ms. */
export const KOPIE = (() => { const quiet = 11, u = 0.36; return { x: GNEZDO.x, z: GNEZDO.z, y: GNEZDO.y, quiet, fast: 3.9, reach: 3, hold: 3000, back: { x: FALLEN.x + (FALLEN.x1 - FALLEN.x) * u, z: FALLEN.z + (FALLEN.z1 - FALLEN.z) * u } }; })();
/** Горе при нея ли е вече: тук се върви тихо (клиентът сам забавя крачка, спринтът я плаши). */
export const tiho = (p) => Math.hypot(p.x - KOPIE.x, p.z - KOPIE.z) < KOPIE.quiet && p.y > 1.9;
/** Старите огнища между ребрата и крайния огън: спираш до всяко stop ms. Яйцето е съвсем студено cold ms след последната топлина. */
export const OGNISHTA = [by(146, -14, 3.2), by(134, 18, 3.2)], TOPLO = { stop: 2000, cold: 22000 };
/** Колко е топло яйцето, 1..0: t = me.put.t (последната топлина), now = часът на сървъра. */
export const toplina = (t, now) => Math.max(0, Math.min(1, 1 - (now - t) / TOPLO.cold));
const PLACES = { lyuspi: LYUSPI, sartse: SARTSE.stops.slice(1), toplo: OGNISHTA };
/** Мястото на цел: самото място или отместено от него; при няколко точки поредната след вече направените n. */
export const spotOf = (o, pois = POIS, n = 0) => { const l = Object.hasOwn(PLACES, o.kind) && PLACES[o.kind]; if (l) { const c = l[Math.min(n, l.length - 1)]; return { x: c.x, z: c.z, radius: c.r }; } const p = pois[o.poi]; return p && (o.dx === undefined ? p : { x: p.x + o.dx, z: p.z + o.dz, radius: o.r }); };
/** Къде слиза от гърба на змеицата: при Тамира. */
export const KACANE = { x: O.x + 8, z: O.z - 3 };
/** „Последното яйце“ (docs/ПОСЛЕДНОТО-ЯЙЦЕ.md): поляната на изток от стана, където пада майката. yaw: накъде лежи главата ѝ (към портата). */
export const PADANE = { x: O.x + 120, z: O.z + 64, r: 9, yaw: -1.35 };
