// Земите на картата: спечеленото е светло, следващата земя е очертана в червено, останалото е тъмно. Само рисуване: сметките са в shared/lands.js.
import { state } from '../core/state.js';
import { LANDS } from '../../shared/data/lands.js';
import { OPEN_LANDS, FIRST_LAND, SHAPES, insideOf, nextLand, eraOf, outerEdges } from '../../shared/lands.js';
import { BORDER } from './mapart.js';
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

// Очертанията в данните са груби: тук страните им стават неравни, все по един и същ начин за двамата съседи.
const rough = new Map(), rnd = (x, z, k) => { const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v) - 0.5; };
function side(a, b) {
  const flip = a[0] > b[0] || a[0] === b[0] && a[1] > b[1]; if (flip) [a, b] = [b, a]; const key = a + '|' + b; let p = rough.get(key);
  if (!p) { p = [a, b]; for (let k = 0; k < 6; k++) { const q = [p[0]]; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], [bx, bz] = p[i], l = Math.hypot(bx - ax, bz - az); if (l > 90) { const m = rnd(ax + bx, az + bz, k) * 0.26; q.push([(ax + bx) / 2 - (bz - az) * m, (az + bz) / 2 + (bx - ax) * m]); } q.push(p[i]); } p = q; } rough.set(key, p); }
  return flip ? [...p].reverse() : p;
}
const line = (g, P, pts, first) => pts.forEach((p, i) => { const [x, y] = P(p[0], p[1]); if (i || !first) g.lineTo(x, y); else g.moveTo(x, y); });
function area(g, P, ids) { g.beginPath(); for (const id of ids) { SHAPES[id].forEach((a, i, S) => line(g, P, side(a, S[(i + 1) % S.length]), !i)); g.closePath(); } }
/** Границата на група земи: линиите между тях и чуждото. Морето се рисува отгоре и я реже по брега. styles: [[дебелина, цвят], …] */
export function landBorder(g, P, ids, styles) {
  if (!ids.length) return; g.lineJoin = g.lineCap = 'round'; g.beginPath(); for (const e of outerEdges(ids)) line(g, P, side(...e), true);
  for (const [w, c] of styles) { g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
}
/** Целият слой над релефа и мъглата, под морето. */
export function drawLands(g, P) {
  const mine = lit(), n = ahead();
  // всичко извън светлите земи е еднакво тъмно, докъдето стига картата
  const S = g.canvas.width + g.canvas.height; g.save(); area(g, P, mine); g.rect(-S, -S, S * 3, S * 3); g.fillStyle = 'rgba(30,22,15,.62)'; g.fill('evenodd'); g.restore();
  if (n) { area(g, P, [n.id]); g.fillStyle = 'rgba(176,58,34,.2)'; g.fill(); landBorder(g, P, [n.id], [[4, 'rgba(24,14,6,.6)'], [1.6, '#e0623f']]); }
  landBorder(g, P, mine, [[5, 'rgba(24,14,6,.6)'], [2.2, '#e8bf62']]);
}
