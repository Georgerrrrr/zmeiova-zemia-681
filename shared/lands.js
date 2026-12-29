// Граница на героя: чисти сметки върху data/lands.js, еднакви за сървъра и клиента. Тук няма съдържание.
import { LANDS } from './data/lands.js';
import { HISTORY } from './data/history.js';
import { QUESTS } from './data/quests.js';
import { NPCS } from './data/npcs.js';
import { POIS, project } from './geo.js';
import { DEFAULT_START, OPEN_STARTS, startOf, isForeignStart } from './starts.js';

/** Всички земи по реда на историята и тези от тях, които вече ги има в света. */
export const LAND_LIST = Object.values(LANDS), OPEN_LANDS = LAND_LIST.filter((l) => !l.planned);
/** Първата земя на героя: според това къде е започнал (id от data/starts.js, без него е Онгъл). */
export const firstLand = (start) => startOf({ start }).land;
const FIRST_LAND = firstLand(DEFAULT_START);
/** id → очертанието в игрови метри [[x, z], …]. */
export const SHAPES = Object.fromEntries(OPEN_LANDS.map((l) => [l.id, l.outline.map(([lon, lat]) => { const p = project(lon, lat); return [p.x, p.z]; })]));

export const insideOf = (S, x, z) => { let c = false; for (let i = 0, j = S.length - 1; i < S.length; j = i++) { const [ax, az] = S[i], [bx, bz] = S[j]; if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c; } return c; };
/** Земята, в която е точката, или null. */
export const landAt = (x, z) => OPEN_LANDS.find((l) => insideOf(SHAPES[l.id], x, z)) || null;
/** Земята на поръката: нейното поле land, а без него земята на града, в който се дава. */
export const landOfQuest = (q) => (q.land ? LANDS[q.land] : (() => { const c = POIS[NPCS[q.giver]?.city]; return c ? landAt(c.x, c.z) : null; })()) || null;
/** Поръките по реда на историята: по земя, вътре по ниво, после по реда в данните. */
export const questOrder = Object.fromEntries(Object.values(QUESTS).map((q, i) => ({ q, i, l: LAND_LIST.indexOf(landOfQuest(q)) })).sort((a, b) => a.l - b.l || a.q.level - b.q.level || a.i - b.i).map(({ q }, n) => [q.id, n]));
/** Какво казват изворите за поръката; '' = измислена е. */
export const sourceOf = (id) => (Object.hasOwn(HISTORY, id) ? HISTORY[id].text : '');

const inOrder = (ids) => LAND_LIST.filter((l) => ids.has(l.id)).map((l) => l.id);
/** Спечелените земи според изпълнените поръки. */
export const landsWon = (done) => inOrder(new Set(OPEN_LANDS.filter((l) => l.win.some((id) => done.includes(id))).map((l) => l.id)));
/** Герой, започнал в Плиска, преди да има Онгъл: свършил е нещо извън първата земя, значи тя вече е зад него. Другите начала нямат такива герои. */
const beganLater = (done, start = DEFAULT_START) => start === DEFAULT_START && done.some((id) => Object.hasOwn(QUESTS, id) && landOfQuest(QUESTS[id])?.id !== FIRST_LAND);
/** Границата от записа на света. Спечеленото остава, дори после таблицата да се промени; без поле lands е стар запис и се смята от поръките. */
export const restoreLands = (saved, done, start) => inOrder(new Set([...landsWon(done), ...(Array.isArray(saved) ? saved : beganLater(done, start) ? [FIRST_LAND] : [])]));
/** Границата на донесен герой: на записа му не се вярва. Смята се от поръките, а от написаното важи само първата земя, и то ако е обяснима. */
export const cleanLands = (saved, done, start) => inOrder(new Set([...landsWon(done), ...((!Array.isArray(saved) || saved.includes(FIRST_LAND)) && beganLater(done, start) ? [FIRST_LAND] : [])]));

/** Следващата земя по историята или null, когато всички сегашни са спечелени. Началата на другите родове не са стъпка по пътя. */
export const nextLand = (won, start) => { const own = OPEN_LANDS.find((l) => l.id === firstLand(start)); return own && !won.includes(own.id) ? own : OPEN_LANDS.find((l) => !won.includes(l.id) && !isForeignStart(l.id, start)) || null; };
/** Светлите земи на картата: спечелените и първата, защото там е домът. Щом героят спечели обща земя, пътищата на родовете са се слели и светват и чуждите начала. */
export function litLands(won, start) {
  const ids = new Set([firstLand(start), ...won]), first = OPEN_STARTS.map((s) => s.land); if (won.some((id) => !first.includes(id))) for (const id of first) ids.add(id);
  return inOrder(ids).filter((id) => SHAPES[id]);
}
/** Най-късната спечелена земя: тя казва в коя година е героят. */
export const eraOf = (won) => OPEN_LANDS.findLast((l) => won.includes(l.id)) || null;
/** Опасна ли е земята за героя: не е спечелена и започва над нивото му. */
export const isRisky = (land, won, level) => !!land && !won.includes(land.id) && land.levels[0] > level;

const key = (a, b) => (a[0] < b[0] || a[0] === b[0] && a[1] < b[1] ? [a, b] : [b, a]).join('|');
/** Външните линии на група земи: страните, които не са обща граница на две от тях. → [[a, b], …] */
export function outerEdges(ids) {
  const n = new Map(); for (const id of ids) SHAPES[id].forEach((a, i, S) => { const b = S[(i + 1) % S.length], k = key(a, b), e = n.get(k); if (e) e.n++; else n.set(k, { a, b, n: 1 }); });
  return [...n.values()].filter((e) => e.n === 1).map((e) => [e.a, e.b]);
}
