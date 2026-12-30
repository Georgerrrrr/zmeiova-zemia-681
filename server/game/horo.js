// Хоро: кой с кого се е хванал. Кръгът е видим за всички чрез полето horo на играчите; стъпките са в shared/horo.js.
import { HORO_MS, HORO_JOIN, HOROS, ringRadius } from '../../shared/horo.js';
import { tx } from './text.js';
import { isWalkable, heightAt } from '../../shared/world.js';

const BLESSING = 'horo_blessing';

export function installHoro(G) {
  const { world } = G, rings = new Set();
  const publish = (R) => {
    R.r = ringRadius(R.list.length + 1); R.ver++;
    R.list.forEach((p, slot) => { p.horo = { x: R.x, z: R.z, r: R.r, a0: R.a0, t0: R.t0, kind: R.kind, slot, n: R.list.length, still: R.still, yaw: R.still ? p.horoYaw : R.yaw, ver: R.ver }; world.dirty(p, 'horo', 'blessAt'); });
  };
  /** Равно и свободно ли е за кръг. */
  function fits(x, z, r) {
    const y = heightAt(x, z);
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (!isWalkable(px, pz) || Math.abs(heightAt(px, pz) - y) > 1.2) return false; }
    return true;
  }
  function start(p) {
    let kind = Math.floor(Math.random() * HOROS.length); if (kind === p.lastHoro) kind = (kind + 1) % HOROS.length; p.lastHoro = kind; // всеки път друго хоро
    const R = { list: [p], kind, t0: Math.ceil(world.now / 1000) * 1000, yaw: p.yaw, ver: 0, still: true, x: p.x, z: p.z, a0: 0 }, r = ringRadius(2);
    for (let i = 0; i < 12; i++) { // центърът е пред играча, иначе в най-близката свободна посока
      const a = p.yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 6, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      if (fits(x, z, r)) { Object.assign(R, { still: false, x, z, a0: Math.atan2(p.x - x, p.z - z) }); break; }
    }
    rings.add(R); return R;
  }
  G.horoStart = (p) => {
    if (p.dead || p.mounted || p.cast || p.combatUntil > world.now) return false;
    p.horoUntil = world.now + HORO_MS; p.horoAt = world.now;
    if (p.ring) return true; // още една минута
    p.horoFrom = world.now;
    let best = null, bd = Infinity;
    for (const R of rings) { const d = Math.hypot(R.x - p.x, R.z - p.z); if (!R.still && d < R.r + HORO_JOIN && d < bd && R.list.length < 30) { best = R; bd = d; } }
    p.horoYaw = p.yaw; p.ring = best || start(p); if (best) best.list.push(p);
    world.combat.setAttack(p, false); publish(p.ring); return true;
  };
  G.horoStop = (p) => {
    const R = p.ring; if (!R) return;
    p.ring = null; p.horo = null; world.dirty(p, 'horo', 'blessAt'); R.list.splice(R.list.indexOf(p), 1);
    if (p.anim === 'dance') p.anim = 'idle';
    if (R.list.length) publish(R); else rings.delete(R);
  };
  /** Изиграно докрай хоро: „Сила от хорото“ за всеки, и сам, и в компания. Натисне ли пак преди края, следващата минута носи нова сила. */
  function bless(p) {
    if (world.now - p.horoFrom < HORO_MS) return;
    p.horoFrom = world.now; world.dirty(p, 'blessAt');
    if (world.combat.addAura(p, p, BLESSING)) world.toast(p, tx('Хорото ти даде сила!'), 'info');
  }
  /** На всяка бавна проверка. */
  G.horoTick = (p) => { if (!p.ring) return; if (p.dead || p.mounted || p.cast || p.combatUntil > world.now || p.linger) return G.horoStop(p); bless(p); if (world.now >= p.horoUntil) G.horoStop(p); };
  /** Тръгне ли нанякъде, излиза от хорото; половин секунда за първите съобщения. Далеч от кръга също не се танцува. */
  G.horoMove = (p, anim) => { const R = p.ring; if (R && world.now - p.horoAt > 500 && (anim !== 'dance' && anim !== 'idle' || !R.still && Math.hypot(R.x - p.x, R.z - p.z) > R.r + HORO_JOIN + 3)) G.horoStop(p); };
}
