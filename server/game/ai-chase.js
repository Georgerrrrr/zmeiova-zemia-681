// Заобикаляне: врагът търси истински път около скала, стена или сграда, вместо да се бута в нея. A* по ситна решетка около него.
const REPATH_MS = 400, GIVE_UP_MS = 2500, MAX_STEPS = 5000, TICK_STEPS = 7000, REACH = 62;
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];

/** free(x, z): може ли тяло да стои там. → {next(e, x, z, now), tick()} */
export function buildChase(free) {
  let budget = TICK_STEPS;
  function clear(ax, az, bx, bz) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
    for (let i = 1; i <= n; i++) if (!free(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return false;
    return true;
  }
  /** Път от (ax,az) до съседство на (bx,bz) или null. Решетката е с метър стъпка и начало самото същество. */
  function find(ax, az, bx, bz) {
    const S = 2 * REACH + 1, at = (i, j) => (j + REACH) * S + i + REACH, ti = Math.round(bx - ax), tj = Math.round(bz - az);
    if (Math.abs(ti) >= REACH || Math.abs(tj) >= REACH) return null;
    const g = new Map([[at(0, 0), 0]]), prev = new Map(), shut = new Set(), open = new Map(), heap = [];
    const can = (i, j) => { const k = at(i, j); let v = open.get(k); if (v === undefined) open.set(k, v = free(ax + i, az + j)); return v; };
    const h = (i, j) => { const a = Math.abs(i - ti), b = Math.abs(j - tj); return (Math.max(a, b) + 0.4142 * Math.min(a, b)) * 1.1; };
    const push = (n) => { let i = heap.length; heap.push(n); while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= n[0]) break; heap[i] = heap[q]; i = q; } heap[i] = n; };
    const pop = () => { const top = heap[0], n = heap.pop(), L = heap.length; if (L) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= L) break; if (c + 1 < L && heap[c + 1][0] < heap[c][0]) c++; if (n[0] <= heap[c][0]) break; heap[i] = heap[c]; i = c; } heap[i] = n; } return top; };
    push([h(0, 0), 0, 0]);
    for (let steps = 0; heap.length && steps < MAX_STEPS; steps++) {
      const [, i, j] = pop(), k = at(i, j); if (shut.has(k)) continue; shut.add(k); budget--;
      if (Math.abs(i - ti) <= 1 && Math.abs(j - tj) <= 1 && clear(ax + i, az + j, bx, bz)) {
        const raw = [{ x: bx, z: bz }]; for (let q = k; q !== undefined; q = prev.get(q)) raw.push({ x: ax + q % S - REACH, z: az + Math.floor(q / S) - REACH });
        raw.reverse(); const out = []; let a = 0;                // изправяне: до най-далечната точка, до която се минава направо
        while (a < raw.length - 1) { let b = Math.min(raw.length - 1, a + 24); while (b > a + 1 && !clear(raw[a].x, raw[a].z, raw[b].x, raw[b].z)) b--; out.push(raw[b]); a = b; }
        return out;
      }
      for (const [di, dj, c] of DIRS) {
        const x = i + di, y = j + dj; if (Math.abs(x) >= REACH || Math.abs(y) >= REACH) continue;
        const m = at(x, y); if (shut.has(m) || !can(x, y) || (di && dj ? !can(i + di, j) || !can(i, j + dj) : !free(ax + i + di / 2, az + j + dj / 2))) continue;
        const n = g.get(k) + c; if (n < (g.get(m) ?? Infinity)) { g.set(m, n); prev.set(m, k); push([n + h(x, y), x, y]); }
      }
    }
    return null;
  }
  return {
    clear, find, tick() { budget = TICK_STEPS; },
    /** Накъде да тръгне e, за да стигне (x,z): междинна точка по обходния път или null, ако се върви направо (или път няма). */
    next(e, x, z, now) {
      let p = e._path;
      if (!p || now >= p.until || Math.hypot(p.tx - x, p.tz - z) > 2.5) {
        if (p?.list && budget <= 0) p.until = now + 100;
        else {
          p = e._path = { tx: x, tz: z, until: now + REPATH_MS, list: null };
          if (!clear(e.x, e.z, x, z)) {
            if (budget <= 0) p.until = now + 100;
            else if (!(p.list = find(e.x, e.z, x, z))) p.until = now + GIVE_UP_MS; else p.until = now + 1500;
          }
        }
      }
      if (!p.list) return null;
      while (p.list.length > 1 && Math.hypot(p.list[0].x - e.x, p.list[0].z - e.z) < 0.35) p.list.shift();
      return p.list[0];
    },
  };
}
