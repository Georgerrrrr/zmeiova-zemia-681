// Ударите на Ребрата за шейдърите: колко свети при даден x. Мястото и ритъмът са от shared/nachalo.js; uPat го пълни world-patyat.js.
import { SARTSE } from '../../shared/nachalo.js';

export const X0 = SARTSE.stops[0].x, GAP = SARTSE.stops[1].x - X0;
/** Вълната тръгва от брега и минава ребро след ребро; преди края потрепва и всичко гасне наведнъж. */
export const UDAR = `uniform vec4 uPat; float udar(float x){ float i = clamp((x - ${X0.toFixed(2)}) / ${GAP.toFixed(2)}, 0.0, 9.0), t = uPat.y - i * 0.14, e = uPat.z - uPat.y; return smoothstep(0.0, 0.22, t) * smoothstep(0.02, 0.4, e) * (1.0 - 0.45 * step(e, 1.1) * step(0.5, fract(e * 3.3))) * (0.72 + 0.28 * exp(-max(t, 0.0) * 2.5)); }\n`;
