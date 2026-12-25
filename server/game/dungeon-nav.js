// Движение и видимост в подземията: стаите са правоъгълници, застъпването на две е врата. Чисти сметки върху плана.
import { DUNGEON_X, dungeonAt, roomAt } from '../../shared/dungeons.js';

const BODY = 0.45, REPATH_MS = 250;
const graphs = new Map();
/** d → [[{to, x, z}]]: вратите на всяка стая. */
function graph(d) {
  let g = graphs.get(d.id); if (g) return g;
  g = d.rooms.map(() => []);
  d.rooms.forEach((a, i) => d.rooms.forEach((b, j) => {
    if (i === j) return;
    const x0 = Math.max(a.x - a.w / 2, b.x - b.w / 2), x1 = Math.min(a.x + a.w / 2, b.x + b.w / 2), z0 = Math.max(a.z - a.d / 2, b.z - b.d / 2), z1 = Math.min(a.z + a.d / 2, b.z + b.d / 2);
    if (x1 - x0 > 0.5 && z1 - z0 > 0.5) g[i].push({ to: j, x: (x0 + x1) / 2, z: (z0 + z1) / 2 });
  }));
  graphs.set(d.id, g); return g;
}
export const inRoom = (q, x, z, grow = 0) => Math.abs(x - q.x) <= q.w / 2 + grow && Math.abs(z - q.z) <= q.d / 2 + grow;
/** Минава ли тяло с радиус r по правата (местни координати); колоните не се броят. */
function open(d, ax, az, bx, bz, r) {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.6));
  for (let i = 1; i <= n; i++) {
    const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
    if (r ? !(roomAt(d, x - r, z) && roomAt(d, x + r, z) && roomAt(d, x, z - r) && roomAt(d, x, z + r)) : !roomAt(d, x, z)) return false;
  }
  return true;
}
/** Има ли стена между двама под земята. На повърхността никога (там пази canSee). */
export function walled(a, b) {
  if (!(a.x > DUNGEON_X) && !(b.x > DUNGEON_X)) return false;
  const p = dungeonAt(a.x, a.z), q = dungeonAt(b.x, b.z);
  return !p || !q || p.d !== q.d || p.slot !== q.slot || !open(p.d, p.x, p.z, q.x, q.z, 0);
}
/** Следващата точка по пътя на e към (x,z): самата цел, ако се вижда, иначе най-далечната видима врата. */
export function steer(e, x, z, now) {
  const p = dungeonAt(e.x, e.z), q = dungeonAt(x, z); if (!p || !q || p.d !== q.d || p.slot !== q.slot) return null;
  const n = e._nav; if (n && now < n.until && Math.hypot(n.tx - x, n.tz - z) < 1.5 && (!n.to || Math.hypot(n.to.x - e.x, n.to.z - e.z) > 0.6)) return n.to;
  let to = null;
  if (!open(p.d, p.x, p.z, q.x, q.z, BODY)) {
    const G = graph(p.d), prev = new Map(), list = []; let end = -1;
    p.d.rooms.forEach((r, i) => { if (inRoom(r, p.x, p.z)) { prev.set(i, null); list.push(i); } });
    for (const i of list) { if (inRoom(p.d.rooms[i], q.x, q.z)) { end = i; break; } for (const g of G[i]) if (!prev.has(g.to)) { prev.set(g.to, { from: i, g }); list.push(g.to); } }
    const doors = []; for (let s = end >= 0 ? prev.get(end) : null; s; s = prev.get(s.from)) doors.push(s.g);
    for (const g of doors) if (Math.hypot(g.x - p.x, g.z - p.z) > 0.6 && open(p.d, p.x, p.z, g.x, g.z, BODY)) { to = g; break; }   // от целта назад
    if (!to && doors.length) to = doors.at(-1);
    if (to) to = { x: e.x + to.x - p.x, z: e.z + to.z - p.z };
  }
  e._nav = { until: now + REPATH_MS, tx: x, tz: z, to }; return to;
}
