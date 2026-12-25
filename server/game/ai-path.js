// Път по терена за пътници: A* по решетка, на части (step), за да не бави тика. Заобикаля вода, стръмно и сгради, предпочита пътищата.
import { WORLD_W, WORLD_D } from '../../shared/constants.js';

export const CELL = 4;
const W = Math.ceil(WORLD_W / CELL) + 1, H = Math.ceil(WORLD_D / CELL) + 1, X0 = -WORLD_W / 2, Z0 = -WORLD_D / 2;
const BLOCKED = 255, MAX_CELLS = 160000;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** deps: {isWalkable, slopeAt?, roadDist?}. Проходимостта не се мени, затова цената на клетката се помни. */
export function buildPathfinder({ isWalkable, slopeAt, roadDist }) {
  let grid = null;
  const px = (k) => X0 + (k % W) * CELL, pz = (k) => Z0 + ((k / W) | 0) * CELL;
  function cost(k) {
    grid ||= new Uint8Array(W * H);
    if (grid[k]) return grid[k];
    const x = px(k), z = pz(k);
    if (!isWalkable(x, z)) return (grid[k] = BLOCKED);
    return (grid[k] = Math.min(250, Math.round(20 * ((roadDist && roadDist(x, z) < 3 ? 0.6 : 1) + (slopeAt ? slopeAt(x, z) * 3 : 0)))));
  }
  /** Най-близката проходима клетка до точката, до ~40 м. */
  function snap(x, z) {
    const i0 = Math.round((x - X0) / CELL), j0 = Math.round((z - Z0) / CELL);
    let best = -1, bd = Infinity;
    for (let r = 0; r <= 10 && best < 0; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      const a = i0 + i, b = j0 + j; if (a < 0 || b < 0 || a >= W || b >= H) continue;
      const k = b * W + a, d = Math.hypot(px(k) - x, pz(k) - z);
      if (d < bd && cost(k) !== BLOCKED) { best = k; bd = d; }
    }
    return best;
  }
  /** to.r: стига и толкова близо до целта. → {status:'run'|'done'|'fail', points:[{x,z}], step(n)} */
  function find(from, to) {
    const s = snap(from.x, from.z), t = snap(to.x, to.z), g = new Map(), prev = new Map(), shut = new Set(), heap = [];
    const h = (k) => Math.hypot(px(k) - px(t), pz(k) - pz(t)) * 0.8;
    const push = (f, k) => { let i = heap.length; heap.push([f, k]); while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
    const pop = () => {
      const top = heap[0], end = heap.pop();
      if (heap.length) { heap[0] = end; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } }
      return top[1];
    };
    const job = { status: 'run', points: [], step };
    if (s < 0 || t < 0) { job.status = 'fail'; return job; }
    g.set(s, 0); push(h(s), s);
    function step(n) {
      while (job.status === 'run' && n-- > 0) {
        if (!heap.length || shut.size > MAX_CELLS) { job.status = 'fail'; break; }
        const k = pop(); if (shut.has(k)) { n++; continue; } shut.add(k);
        if (k === t || to.r && Math.hypot(px(k) - to.x, pz(k) - to.z) < to.r) {
          for (let q = k; q != null; q = prev.get(q)) job.points.push({ x: px(q), z: pz(q) });
          job.points.reverse(); job.status = 'done'; break;
        }
        const ci = k % W, cj = (k / W) | 0, gk = g.get(k);
        for (const [di, dj] of DIRS) {
          const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= W || j >= H) continue;
          const m = j * W + i; if (shut.has(m)) continue;
          const c = cost(m); if (c === BLOCKED) continue;
          const ng = gk + CELL * (di && dj ? 1.4142 : 1) * c / 20; if (!(ng < (g.get(m) ?? Infinity))) continue;
          if (!isWalkable((px(k) + px(m)) / 2, (pz(k) + pz(m)) / 2)) continue;      // тясна преграда между клетките
          g.set(m, ng); prev.set(m, k); push(ng + h(m), m);
        }
      }
      return job.status;
    }
    return job;
  }
  /** Права линия без препятствия. */
  function clear(a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 1.2);
    for (let i = 1; i <= n; i++) if (!isWalkable(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false;
    return true;
  }
  return { find, clear, snap: (x, z) => { const k = snap(x, z); return k < 0 ? null : { x: px(k), z: pz(k) }; } };
}
