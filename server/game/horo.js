// Хоро: кой с кого се е хванал. Кръгът е видим за всички чрез полето horo на играчите; стъпките са в shared/horo.js.
import { HORO_MS, HORO_JOIN, ringRadius } from '../../shared/horo.js';
import { tx } from './text.js';
import { isWalkable, heightAt } from '../../shared/world.js';

const BLESS_MS = 30e3, BLESSING = 'horo_blessing'; // толкова непрекъснато с някого от дружината носи сила

export function installHoro(G) {
  const { world } = G, rings = new Set();
  const publish = (R) => {
    R.r = ringRadius(R.list.length + 1); R.ver++;
    R.list.forEach((p, slot) => { p.horo = { x: R.x, z: R.z, r: R.r, a0: R.a0, t0: R.t0, slot, n: R.list.length, still: R.still, yaw: R.still ? p.horoYaw : R.yaw, ver: R.ver }; world.dirty(p, 'horo'); });
  };
  /** Равно и свободно ли е за кръг. */
  function fits(x, z, r) {
    const y = heightAt(x, z);
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (!isWalkable(px, pz) || Math.abs(heightAt(px, pz) - y) > 1.2) return false; }
    return true;
  }
  function start(p) {
    const R = { list: [p], t0: Math.ceil(world.now / 1000) * 1000, yaw: p.yaw, ver: 0, still: true, x: p.x, z: p.z, a0: 0 }, r = ringRadius(2);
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
    let best = null, bd = Infinity;
    for (const R of rings) { const d = Math.hypot(R.x - p.x, R.z - p.z); if (!R.still && d < R.r + HORO_JOIN && d < bd && R.list.length < 30) { best = R; bd = d; } }
    p.horoYaw = p.yaw; p.ring = best || start(p); if (best) best.list.push(p);
    world.combat.setAttack(p, false); publish(p.ring); return true;
  };
  G.horoStop = (p) => {
    const R = p.ring; if (!R) return;
    p.ring = null; p.horo = null; p.blessAt = 0; world.dirty(p, 'horo'); R.list.splice(R.list.indexOf(p), 1);
    if (p.anim === 'dance') p.anim = 'idle';
    if (R.list.length) publish(R); else rings.delete(R);
  };
  /** 30 секунди без прекъсване с поне още един от дружината: „Сила от хорото“. Щом продължат, даровете се подновяват. */
  function bless(p) {
    if (!p.ring.list.some((q) => q !== p && world.sameParty(p, q))) { p.blessAt = 0; return; }
    p.blessAt ||= world.now; if (world.now - p.blessAt < BLESS_MS) return;
    p.blessAt = world.now; const had = p.auras.some((a) => a.aura === BLESSING);
    if (world.combat.addAura(p, p, BLESSING) && !had) world.toast(p, tx('Хорото ти даде сила!'), 'info');
  }
  /** На всяка бавна проверка. */
  G.horoTick = (p) => { if (!p.ring) return; if ((world.now >= p.horoUntil || p.dead || p.mounted || p.cast || p.combatUntil > world.now || p.linger)) G.horoStop(p); else bless(p); };
  /** Тръгне ли нанякъде, излиза от хорото; половин секунда за първите съобщения. Далеч от кръга също не се танцува. */
  G.horoMove = (p, anim) => { const R = p.ring; if (R && world.now - p.horoAt > 500 && (anim !== 'dance' && anim !== 'idle' || !R.still && Math.hypot(R.x - p.x, R.z - p.z) > R.r + HORO_JOIN + 3)) G.horoStop(p); };
}
