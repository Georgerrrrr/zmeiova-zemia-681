// Разбойниците при коляската: изскачат от двете страни на пътя, обграждат я и бягат с плячката. Само картина; златото го взима сървърът (server/game/ride.js).
const SIDE = [[-1, 5], [1, 6], [-1, -2], [1, -3], [0, 9]], RUN = 6, FAR = 17;

export function createRobbers({ ents, ground, now }) {
  const gangs = new Map();
  const clear = (id) => { const g = gangs.get(id); if (!g) return; for (const m of g.men) ents.remove(m.id); gangs.delete(id); };
  return {
    /** e: {id, x, z, yaw, ms}: къде спря коляската, накъде гледа, колко остава да стои. */
    start(e) {
      clear(e.id); const s = Math.sin(e.yaw), c = Math.cos(e.yaw), at = (k, d) => ({ x: e.x + c * k + s * d, z: e.z - s * k + c * d });
      const men = SIDE.map(([k, d], i) => { const to = at(k ? k * 3.4 : 0.8, d), out = at((k || 1) * FAR, d + (k ? 0 : 6)), id = `razb${e.id}_${i}`; ents.spawn({ id, kind: 'mob', mob: 'razboinik', level: 14, name: '', hp: 100, maxHp: 100, x: out.x, y: ground(out.x, out.z), z: out.z, yaw: 0, anim: 'run' }); return { id, to, out }; });
      gangs.set(e.id, { ...e, men, t0: now() });
    },
    update() {
      for (const [id, g] of gangs) {
        const t = now() - g.t0, back = t > g.ms - 1500, k = back ? (t - g.ms + 1500) / 1000 * RUN : t / 1000 * RUN; if (t > g.ms + 3500) { clear(id); continue; }
        for (const m of g.men) {
          const a = back ? m.to : m.out, b = back ? m.out : m.to, D = Math.hypot(b.x - a.x, b.z - a.z), u = Math.min(1, k / D), x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u, go = u < 1;
          ents.setTransform(m.id, x, ground(x, z), z, go ? Math.atan2(b.x - a.x, b.z - a.z) : Math.atan2(g.x - x, g.z - z), go ? 'run' : 'idle', go ? RUN : 0);
        }
      }
    },
    clear() { for (const id of [...gangs.keys()]) clear(id); }, get size() { return gangs.size; },
  };
}
