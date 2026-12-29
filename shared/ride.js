// Конска поща: маршрут по истинските пътища между два града. Чисти функции: сървърът и клиентът смятат едно и също.
import { ROADS, POIS, heightAt, waterAt } from './world.js';

export const RIDE_SPEED = 18, RIDE_FAST = 27; // м/с: почти два пъти по-бързо от собствен кон; дългите пътища се вземат в галоп
const EASE = 2.2;                    // секунди тръгване и спиране
let graph = null; const lines = new Map();
function edges() {
  if (graph) return graph; graph = new Map();
  for (const r of ROADS) { let len = 0; for (let i = 1; i < r.p.length; i++) len += Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1]); for (const [a, b, back] of [[r.from, r.to, false], [r.to, r.from, true]]) { if (!graph.has(a)) graph.set(a, []); graph.get(a).push({ to: b, len, p: r.p, back }); } }
  return graph;
}
/** Точките от площад до площад по най-късия път, или null. */
function roadLine(from, to) {
  const key = from + '>' + to; if (lines.has(key)) return lines.get(key);
  const g = edges(), dist = new Map([[from, 0]]), via = new Map(), open = new Set([from]);
  while (open.size) { let c = null; for (const k of open) if (c === null || dist.get(k) < dist.get(c)) c = k; open.delete(c); if (c === to) break; for (const e of g.get(c) || []) { const d = dist.get(c) + e.len; if (d < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, d); via.set(e.to, { e, from: c }); open.add(e.to); } } }
  let out = null; if (via.has(to)) { const legs = []; for (let c = to; c !== from; c = via.get(c).from) legs.unshift(via.get(c).e); out = []; for (const e of legs) out.push(...(e.back ? [...e.p].reverse() : e.p)); }
  lines.set(key, out); return out;
}
/** r: {from,to,x,z,t0} (x,z: откъде тръгва героят) → маршрут с дължини. */
export function rideRoute(r) {
  const line = roadLine(r.from, r.to); if (!line) return null; const A = POIS[r.from], B = POIS[r.to];
  let a = 0, bd = Infinity; for (let i = 0; i < line.length && Math.hypot(line[i][0] - A.x, line[i][1] - A.z) < A.radius * 0.5; i++) { const d = Math.hypot(line[i][0] - r.x, line[i][1] - r.z); if (d < bd) { bd = d; a = i; } }
  let b = line.length - 1; while (b > a + 2 && Math.hypot(line[b - 1][0] - B.x, line[b - 1][1] - B.z) < 7) b--;
  const p = [[r.x, r.z]], len = [0]; for (let i = a; i <= b; i++) { const q = line[i], o = p[p.length - 1], d = Math.hypot(q[0] - o[0], q[1] - o[1]); if (d < 0.5) continue; p.push(q); len.push(len[len.length - 1] + d); }
  const total = len[len.length - 1], ms = Math.round((total / Math.min(RIDE_FAST, Math.max(RIDE_SPEED, total / 320)) + EASE) * 1000); return { p, len, total, ms };
}
const at = (R, s) => { let lo = 0, hi = R.len.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (R.len[m] <= s) lo = m; else hi = m; } const k = Math.min(1, Math.max(0, (s - R.len[lo]) / Math.max(1e-6, R.len[hi] - R.len[lo]))); return [R.p[lo][0] + (R.p[hi][0] - R.p[lo][0]) * k, R.p[lo][1] + (R.p[hi][1] - R.p[lo][1]) * k]; };
/** Къде е ездачът ms след тръгването. */
export function ridePose(R, ms) {
  const T = R.ms / 1000, t = Math.min(T, Math.max(0, ms / 1000)), v = R.total / (T - EASE);
  const s = t < EASE ? v * t * t / (2 * EASE) : t > T - EASE ? R.total - v * (T - t) ** 2 / (2 * EASE) : v * (t - EASE / 2);
  const c = at(R, s), n = at(R, Math.min(R.total, s + 5)), o = at(R, Math.max(0, s - 3)), y = Math.max(heightAt(c[0], c[1]), waterAt(c[0], c[1]) - 0.9);
  return { x: c[0], y, z: c[1], yaw: Math.atan2(n[0] - o[0], n[1] - o[1]), speed: t < EASE ? v * t / EASE : t > T - EASE ? v * (T - t) / EASE : v, done: ms >= R.ms };
}
