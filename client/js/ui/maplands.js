// Земите на картата: спечеленото е светло, следващата земя е очертана в червено, останалото е тъмно. Само рисуване: сметките са в shared/lands.js.
import { state } from '../core/state.js';
import { LANDS } from '../../shared/data/lands.js';
import { OPEN_LANDS, FIRST_LAND, SHAPES, insideOf, nextLand, eraOf, outerEdges } from '../../shared/lands.js';
import { BORDER, borderPath } from './mapart.js';
import { T } from '../i18n/index.js';

/** Земите на героя: праща ги сървърът. */
export const won = () => state.me?.lands || [];
export const next = () => nextLand(won());
/** Светлите земи: спечелените и първата, защото там е станът на героя. */
export const lit = () => (won().includes(FIRST_LAND) ? won() : [FIRST_LAND, ...won()]).filter((id) => SHAPES[id]);
/** Земята, която картата очертава в червено; докато героят е в първата, няма такава. */
export const ahead = () => { const n = next(); return n && n.id !== FIRST_LAND ? n : null; };
/** „681 г.“ или „около 850 г.“ */
export const yearText = (l) => (l.about ? T('около {year} г.', { year: l.year }) : T('{year} г.', { year: l.year }));
/** Надписът над картата: до коя година и владетел е стигнал героят. */
export const eraText = () => { const l = eraOf(won()) || LANDS[FIRST_LAND]; return yearText(l) + ' · ' + l.ruler; };

const centers = {};
/** Средата на видимата част от земята: там стои името ѝ. */
export function centerOf(id) {
  if (centers[id]) return centers[id]; const S = SHAPES[id], lim = (i, f) => f(...S.map((p) => p[i])); let n = 0, x = 0, z = 0;
  for (let a = lim(0, Math.min) + 60; a < lim(0, Math.max); a += 120) for (let b = lim(1, Math.min) + 60; b < lim(1, Math.max); b += 120) if (insideOf(S, a, b) && insideOf(BORDER, a, b)) { n++; x += a; z += b; }
  return centers[id] = n ? { x: x / n, z: z / n } : { x: S[0][0], z: S[0][1] };
}

const line = (g, P, pts, first) => pts.forEach((p, i) => { const [x, y] = P(p[0], p[1]); if (i || !first) g.lineTo(x, y); else g.moveTo(x, y); });
function area(g, P, ids) { g.beginPath(); for (const id of ids) { line(g, P, SHAPES[id], true); g.closePath(); } }
/** Границата на група земи: линиите между тях и чуждото, и брегът или краят на света. styles: [[дебелина, цвят], …] */
export function landBorder(g, P, ids, styles) {
  if (!ids.length) return; const stroke = () => { for (const [w, c] of styles) { g.lineWidth = w; g.strokeStyle = c; g.stroke(); } };
  g.lineJoin = g.lineCap = 'round';
  g.save(); borderPath(g, P); g.clip(); g.beginPath(); for (const e of outerEdges(ids)) line(g, P, e, true); stroke(); g.restore();
  g.save(); area(g, P, ids); g.clip(); borderPath(g, P); stroke(); g.restore();
}
/** Целият слой над релефа и мъглата. */
export function drawLands(g, P) {
  const mine = lit(), n = ahead(), rest = OPEN_LANDS.filter((l) => !mine.includes(l.id)).map((l) => l.id);
  g.save(); borderPath(g, P); g.clip();
  if (rest.length) { area(g, P, rest); g.fillStyle = 'rgba(30,22,15,.68)'; g.fill(); }
  if (n) { area(g, P, [n.id]); g.fillStyle = 'rgba(176,58,34,.2)'; g.fill(); }
  g.restore();
  if (n) landBorder(g, P, [n.id], [[4, 'rgba(24,14,6,.6)'], [1.6, '#e0623f']]);
  landBorder(g, P, mine, [[5, 'rgba(24,14,6,.6)'], [2.2, '#e8bf62']]);
}
