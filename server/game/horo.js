// Хоро: кой с кого се е хванал. Кръгът е видим за всички чрез полето horo на играчите; стъпките са в shared/horo.js.
import { HORO_MS, HORO_JOIN, HOROS, ringRadius, HIT_WINDOW, HIT_LAG, KRAG_REACH, hitAt, nearHit, kragCap } from '../../shared/horo.js';
import { tx } from './text.js';
import { isWalkable, heightAt } from '../../shared/world.js';

const BLESSING = 'horo_blessing', KRAG = 'horo_krag', KEEP = 12000; // толкова след последния си точен тропот още пазиш такта
const EMPTY = new Set();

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
    const R = { list: [p], kind, t0: Math.ceil(world.now / 1000) * 1000, yaw: p.yaw, ver: 0, still: true, x: p.x, z: p.z, a0: 0, heat: 0, pow: 0, keep: 0, next: 0, hits: new Map(), at: 0 }, r = ringRadius(2);
    for (let i = 0; i < 12; i++) { // центърът е пред играча, иначе в най-близката свободна посока
      const a = p.yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 6, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      if (fits(x, z, r)) { Object.assign(R, { still: false, x, z, a0: Math.atan2(p.x - x, p.z - z) }); break; }
    }
    rings.add(R); return R;
  }
  const near = (R, p) => !R.still && R.list.length < 30 && Math.hypot(R.x - p.x, R.z - p.z) < R.r + HORO_JOIN;
  G.horoStart = (p) => {
    const fight = p.combatUntil > world.now; if (p.dead || p.mounted || p.yz || p.cast || fight && !p.ring && ![...rings].some((R) => R.pow && near(R, p))) return false;
    p.horoUntil = world.now + HORO_MS; p.horoAt = world.now;
    if (p.ring) return true; // още една минута
    p.horoFrom = world.now; p.horoHit = 0;
    let best = null, bd = Infinity;
    for (const R of rings) { const d = Math.hypot(R.x - p.x, R.z - p.z); if (near(R, p) && (!fight || R.pow) && d < bd) { best = R; bd = d; } }
    p.horoYaw = p.yaw; p.ring = best || start(p); if (best) best.list.push(p);
    world.combat.setAttack(p, false); publish(p.ring); return true;
  };
  G.horoStop = (p) => {
    const R = p.ring; if (!R) return;
    p.ring = null; p.horo = null; p.horoPow = 0; p.horoKey = null; world.dirty(p, 'horo', 'blessAt', 'horoHeat'); R.list.splice(R.list.indexOf(p), 1);
    if (p.anim === 'dance') p.anim = 'idle';
    if (R.list.length) publish(R); else rings.delete(R);
  };
  /** Изиграно докрай хоро: „Сила от хорото“ за всеки, и сам, и в компания. Натисне ли пак преди края, следващата минута носи нова сила. */
  function bless(p) {
    if (world.now - p.horoFrom < HORO_MS) return;
    p.horoFrom = world.now; world.dirty(p, 'blessAt');
    if (world.combat.addAura(p, p, BLESSING)) world.toast(p, tx('Хорото ти даде сила!'), 'info');
  }
  /** Тропот в такта. at: кога го е натиснал, по сървърния часовник. */
  G.on('horoHit', { state: 'game' }, (s, m) => {
    const p = s.player, R = p.ring; if (!R || typeof m.at !== 'number' || !(Math.abs(world.now - m.at) <= HIT_LAG)) return;
    const { i, off } = nearHit(R, m.at); if (i < R.next || p.horoTry === R.t0 + i) return;
    p.horoTry = R.t0 + i; if (Math.abs(off) > HIT_WINDOW) return; // по един опит на тропот: с натискане без ред не става
    if (!R.hits.has(i)) R.hits.set(i, new Set()); R.hits.get(i).add(p.id); p.horoHit = world.now; p.horoUntil = Math.max(p.horoUntil, world.now + 15000);
  });
  /** Жарта на кръга: расте, когато хората тропат заедно. Който никога не тропа, нито помага, нито пречи. */
  function heat(R) {
    if (R.at === world.now) return; R.at = world.now;
    const keep = R.list.filter((p) => p.horoHit && world.now - p.horoHit < KEEP);
    while (hitAt(R, R.next) + HIT_WINDOW + HIT_LAG < world.now) { const got = R.hits.get(R.next) || EMPTY, k = keep.length ? keep.filter((p) => got.has(p.id)).length / keep.length : 0; R.hits.delete(R.next++); R.heat = Math.min(1, Math.max(0, R.heat + 0.14 * k - 0.1 * (1 - k))); }
    R.keep = keep.length; R.pow = keep.length ? Math.round(R.heat * kragCap(keep.length)) : 0;
    const key = Math.round(R.heat * 100) + '/' + R.pow + '/' + R.keep; R.key = key;
    for (const p of R.list) if (p.horoKey !== R.key) { p.horoKey = R.key; p.horoPow = R.pow; p.horoHeat = [Math.round(R.heat * 100), R.pow, R.keep]; world.dirty(p, 'horoHeat'); }
    if (R.pow) for (const q of world.nearby(R.x, R.z, R.r + KRAG_REACH, (e) => e.kind === 'player' && !e.dead)) if (world.combat.canHelp(R.list[0], q)) ward(R, q);
  }
  /** Степените се слагат направо: addAura вдига само с една и праща събитие. */
  function ward(R, q) {
    let a = q.auras.find((x) => x.aura === KRAG);
    if (!a) { if (!world.combat.addAura(R.list[0], q, KRAG)) return; a = q.auras.find((x) => x.aura === KRAG); if (!a) return; a.stacks = 0; }
    const fresh = a.until - world.now > 2500; if (fresh && a.stacks >= R.pow && q.krag !== R) return; // по-силният кръг печели
    if (fresh && a.stacks === R.pow) return;
    q.krag = R; a.stacks = R.pow; a.until = world.now + 6000; q._mods = null; world.dirty(q, 'auras');
  }
  /** На всяка бавна проверка. */
  G.horoTick = (p) => { if (!p.ring) return; heat(p.ring); if (p.dead || p.mounted || p.yz || p.cast || p.linger || p.combatUntil > world.now && !(p.ring.pow && (world.now - p.horoHit < KEEP || world.now - p.horoAt < KEEP)) || world.combat.modsOf(p).stunned) return G.horoStop(p); bless(p); if (world.now >= p.horoUntil) G.horoStop(p); };
  /** Тръгне ли нанякъде, излиза от хорото; половин секунда за първите съобщения. Далеч от кръга също не се танцува. */
  G.horoMove = (p, anim) => { const R = p.ring; if (R && world.now - p.horoAt > 500 && (anim !== 'dance' && anim !== 'idle' || !R.still && Math.hypot(R.x - p.x, R.z - p.z) > R.r + HORO_JOIN + 3)) G.horoStop(p); };
}
