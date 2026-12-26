// Дребни помощници без зависимости (вървят и в браузъра).

/** Безопасно търсене по id от клиента: само собствени ключове, никога прототипа. */
export const own = (table, id) => (typeof id === 'string' && Object.hasOwn(table, id) ? table[id] : null);
export const isInt = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
export const isNum = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e5;
/** Траен таен номер на герой: 128 случайни бита. */
export const newUid = () => { const a = new Uint8Array(16); globalThis.crypto.getRandomValues(a); return [...a].map((b) => b.toString(16).padStart(2, '0')).join(''); };
export const HEX_UID = (v) => typeof v === 'string' && /^[0-9a-f]{32}$/.test(v);
export const r2 = (v) => Math.round(v * 100) / 100;
export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const dist2 = (a, b) => { const dx = a.x - b.x, dz = a.z - b.z; return dx * dx + dz * dz; };
export const within = (a, b, r) => dist2(a, b) <= r * r;
export const wrapAngle = (a) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };

/** Кофа с жетони: rate в секунда, до burst наведнъж. */
export function bucket(rate, burst) {
  let n = burst, at = null;
  return (now) => {
    if (at === null || now < at) at = now;
    n = Math.min(burst, n + (now - at) / 1000 * rate); at = now;
    if (n < 1) return false;
    n--; return true;
  };
}

/** Равномерна решетка за търсене наоколо. */
export class Grid {
  constructor(cell) { this.cell = cell; this.cells = new Map(); }
  key(x, z) { return (Math.floor(x / this.cell) + 4096) * 8192 + Math.floor(z / this.cell) + 4096; }
  put(o) {
    const k = this.key(o.x, o.z);
    if (o._cell === k) return;
    if (o._cell !== undefined) this.del(o);
    let s = this.cells.get(k);
    if (!s) this.cells.set(k, s = new Set());
    s.add(o); o._cell = k;
  }
  del(o) {
    const s = this.cells.get(o._cell);
    if (s) { s.delete(o); if (!s.size) this.cells.delete(o._cell); }
    o._cell = undefined;
  }
  query(x, z, r, filter, margin = 0) {
    const out = [], c = this.cell, q = r + margin, rr = r * r;
    const x1 = Math.floor((x + q) / c), z1 = Math.floor((z + q) / c), z0 = Math.floor((z - q) / c);
    for (let i = Math.floor((x - q) / c); i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const s = this.cells.get((i + 4096) * 8192 + j + 4096);
      if (!s) continue;
      for (const o of s) { const dx = o.x - x, dz = o.z - z; if (dx * dx + dz * dz <= rr && (!filter || filter(o))) out.push(o); }
    }
    return out;
  }
}
