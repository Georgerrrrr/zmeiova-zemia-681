// Змейовите яйца в света: двете в гнездото на Ребрата, носеното в ръце и онова в крайния огън (само за този играч).
import { bodyMaterial } from './models-mat.js';
import { makeSkinned } from './models-rig.js';
import { buildEgg, eggDef, eggPose } from './models-zmeyche.js';
import { GNEZDO } from '../../../shared/rebra.js';
import { OGAN } from '../../../shared/nachalo.js';
import { state } from '../core/state.js';

const TAKE = new Set(['q_n_gnezdo', 'q_n_dar']), EK = 0.29;
export function createEggs({ scene, heightAt, vfx, ents, self }) {
  const geos = new Map(), eggs = new Map(); let Q = 'medium', low = false;
  const geo = (tint) => { let g = geos.get(tint); if (!g) geos.set(tint, g = buildEgg(tint, Q === 'high' || Q === 'ultra' ? 1 : 0.55).build()); return g; };
  /** Яйце с ключ: щом кадър мине, без да го поискат, изчезва. */
  function egg(key, tint, dt) { let e = eggs.get(key); if (!e || e.tint !== tint) { if (e) drop(key); e = { tint, h: makeSkinned(geo(tint), eggDef, bodyMaterial, 1.6, 0.7), t: 0, warm: 0.2 }; e.h.mesh.scale.setScalar(EK); e.h.mesh.receiveShadow = true; scene.add(e.h.mesh); eggs.set(key, e); } e.seen = true; e.t += dt; return e; }
  function drop(key) { const e = eggs.get(key); if (!e) return; scene.remove(e.h.mesh); e.h.dispose(); eggs.delete(key); }
  function show(e, x, y, z, yaw, opt, rx = 0, rz = 0) { const m = e.h.mesh; m.position.set(x, y, z); m.rotation.set(rx, yaw, rz, 'YXZ'); m.castShadow = !low; e.h.fx[9] = eggPose(e.h.pose, { t: e.t, warm: e.warm, ...opt }); e.h.pose.solve(); e.h.flush(); }
  const puff = (x, y, z, dt, k) => { if (Math.random() < dt * 5 * k) vfx.emit(x + (Math.random() - 0.5) * 0.3, y + 0.25, z + (Math.random() - 0.5) * 0.3, 0, 0.35, 0, vfx.SP.glow, '#ffb050', 0.05, 0.02, 1.1, {}); };
  function update(dt, cam, wpt, v) {
    for (const e of eggs.values()) e.seen = false; const me = ents.get(self()), q = state.me;
    if (Math.hypot(cam.x - GNEZDO.x, cam.z - GNEZDO.z) < 90) { // гнездото: едното чака теб, другото остава за побратим
      const mine = !q?.yaytse && (q?.quests?.active || []).some((a) => TAKE.has(a.id) && !a.done && !(a.progress?.[0] > 0)), n = me ? Math.hypot(me.g.position.x - GNEZDO.x, me.g.position.y - GNEZDO.y, me.g.position.z - GNEZDO.z) : 99;
      { const e = egg('gA', 1, dt); e.warm = 0.12; show(e, GNEZDO.x + 0.42, GNEZDO.y - 0.05, GNEZDO.z - 0.30, 1.1, {}, 0.12, -0.22); }
      if (mine) { const e = egg('gB', 0, dt), near = Math.max(0, Math.min(1, (6 - n) / 4.5)); e.warm += (0.15 + 1.1 * near - e.warm) * Math.min(1, dt * 3); show(e, GNEZDO.x - 0.36, GNEZDO.y - 0.05, GNEZDO.z + 0.22, -0.4, { wobble: near > 0.6 ? 0.5 : 0 }, -0.10, 0.18); puff(GNEZDO.x - 0.36, GNEZDO.y, GNEZDO.z + 0.22, dt, near); }
    }
    for (const o of ents.values()) if (o.e.nosi && o.h && o.M.type === 'human' && o.dist < 45 && o.anim !== 'dead' && o.g.visible) { const e = egg('n' + o.id, 0, dt); e.warm = 0.8; wpt(o, 2, 0, 0.02, 0.27, v); show(e, v.x, v.y - 0.20, v.z, o.yawS, {}, 0.12, 0.25); puff(v.x, v.y, v.z, dt, 0.5); }
    if (q?.yaytse === 'ogan' && Math.hypot(cam.x - OGAN.x, cam.z - OGAN.z) < 90 && !update.hold) { const y = heightAt(OGAN.x, OGAN.z), e = egg('o', q.zmeyche?.tint | 0, dt); e.warm = 1.2; show(e, OGAN.x, y + 0.06, OGAN.z, 0.3, { wobble: 0.35 }); puff(OGAN.x, y, OGAN.z, dt, 1.4); }
    for (const [k, e] of eggs) if (!e.seen) drop(k);
  }
  return { update, eggs, hold(on) { update.hold = on; }, setQuality(q) { if (q === Q) return; Q = q; low = q === 'low'; for (const k of [...eggs.keys()]) drop(k); for (const g of geos.values()) g.dispose(); geos.clear(); } };
}
/** Ръцете прегръщат яйцето пред гърдите; w: колко (плавно). HI: индексите на костите. */
export function carryPose(P, HI, w) {
  if (w < 0.02) return; for (const [s, u, f] of [[1, HI.uarmL, HI.farmL], [-1, HI.uarmR, HI.farmR]]) { const q = P.q, mixTo = (i, x, y, z) => { const o = i * 4, a = q[o], b = q[o + 1], c = q[o + 2], d = q[o + 3]; P.setE(i, x, y, z); const k = a * q[o] + b * q[o + 1] + c * q[o + 2] + d * q[o + 3] < 0 ? -1 : 1; let n = 0; [a, b, c, d].forEach((v, j) => { q[o + j] = v * k * (1 - w) + q[o + j] * w; n += q[o + j] ** 2; }); n = 1 / Math.sqrt(n); for (let j = 0; j < 4; j++) q[o + j] *= n; }; mixTo(u, -0.35, s * -0.55, s * -1.15); mixTo(f, 0, s * -1.45, s * 0.25); }
}
