// Интерполация на чуждите същества: рисуваме ~150 мс назад между две снимки.
const DELAY = 160;
const tracks = new Map();
const lerpA = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

const DASH_EASE = (k) => k + (k * k * (3 - 2 * k) - k) * 0.55;
/** Къде е набегът след k (0..1) от пътя: засилва се, при скок минава по дъга. ground(x,z) дава земята. */
export function dashAt(d, k, ground) {
  const q = DASH_EASE(Math.min(1, Math.max(0, k))), x = d.x + (d.tx - d.x) * q, z = d.z + (d.tz - d.z) * q, len = Math.hypot(d.tx - d.x, d.tz - d.z);
  return { x, z, y: d.leap ? d.y + (ground(d.tx, d.tz) - d.y) * q + 4 * q * (1 - q) * Math.min(3.4, 1.1 + len * 0.13) : Math.max(ground(x, z), Math.min(d.y, ground(d.tx, d.tz)) - 0.6), yaw: Math.atan2(d.tx - d.x, d.tz - d.z) };
}

export const interp = {
  /** Набег на друго същество: рисува се по пътя, а не между две снимки. */
  dash(id, d) { const t = tracks.get(id); if (t) t.dash = { ...d, ...(Math.hypot(t.x - d.x, t.z - d.z) < 4 ? { x: t.x, y: t.y, z: t.z } : {}), t0: performance.now() }; },
  clear() { tracks.clear(); },
  remove(id) { tracks.delete(id); },
  onSnap(m, ents) {
    const put = (id) => {
      const e = ents.get(id); if (!e) return;
      let t = tracks.get(id);
      if (!t) { t = { buf: [], x: e.x, y: e.y, z: e.z, yaw: e.yaw || 0, speed: 0 }; tracks.set(id, t); }
      const last = t.buf[t.buf.length - 1];
      if (last && Math.hypot(e.x - last.x, e.z - last.z) > 14) t.buf.length = 0;            // телепорт
      else if (last && m.time - last.t > 260) t.buf.push({ ...last, t: m.time - 100 });      // стоял е неподвижно
      t.buf.push({ t: m.time, x: e.x, y: e.y, z: e.z, yaw: e.yaw || 0 });
      if (t.buf.length > 12) t.buf.shift();
    };
    for (const e of m.add || []) { tracks.delete(e.id); put(e.id); }
    for (const u of m.upd || []) if ('x' in u || 'z' in u || 'y' in u || 'yaw' in u) put(u.id);
  },
  /** Обхожда всички и вика set(id,x,y,z,yaw,speed). */
  update(dt, serverNow, set, ground) {
    const rt = serverNow - DELAY;
    for (const [id, t] of tracks) {
      const b = t.buf; let px = t.x, pz = t.z;
      while (b.length > 2 && b[1].t <= rt) b.shift();
      const a = b[0], c = b[1];
      if (c && rt >= a.t) {
        const k = Math.min(1, (rt - a.t) / Math.max(1, c.t - a.t));
        t.x = a.x + (c.x - a.x) * k; t.y = a.y + (c.y - a.y) * k; t.z = a.z + (c.z - a.z) * k; t.yaw = lerpA(a.yaw, c.yaw, k);
      } else if (a) { t.x = a.x; t.y = a.y; t.z = a.z; t.yaw = a.yaw; }
      if (t.dash) { const k = (performance.now() - t.dash.t0) / t.dash.ms; if (k >= 1) t.dash = null; else Object.assign(t, dashAt(t.dash, k, ground)); }
      const v = dt > 0 ? Math.hypot(t.x - px, t.z - pz) / dt : 0;
      t.speed += (Math.min(v, 20) - t.speed) * Math.min(1, dt * 10);
      set(id, t.x, t.y, t.z, t.yaw, t.speed, t);
    }
  },
};
