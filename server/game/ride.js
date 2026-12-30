// Странноприемници (дом и връщане у дома) и конска поща между градовете.
import { poletPose, POLET } from '../../shared/polet.js';
import { KACANE } from '../../shared/nachalo.js';
import { rideRoute, ridePose, ROB } from '../../shared/ride.js';
import { INNS, heightAt, isWalkable, inSafeZone } from '../../shared/world.js';
import { POIS_, startOf } from './refs.js';
import { tx } from './text.js';

/** Докато те возят, тези команди чакат да слезеш. */
export const RIDE_BUSY = new Set(['attack', 'cast', 'use', 'mount', 'gather', 'interact', 'travel', 'bind', 'trade', 'duel', 'emote', 'dodge', 'craft', 'vendor', 'quest', 'lootOpen', 'lootTake', 'inspect', 'admin', 'dungeonEnter', 'dungeonLeave', 'altar']);

export function installRide(G) {
  const { world } = G, innOf = (p) => INNS.find((n) => n.city === p.home) || INNS.find((n) => n.city === startOf(p).home);
  // ---------- дом
  G.homeOf = (p) => { const n = innOf(p); return n ? { city: n.city, x: Math.round(n.x * 10) / 10, z: Math.round(n.z * 10) / 10 } : null; };
  G.on('bind', { state: 'game' }, (s, m) => {
    const p = s.player, e = G.npcFor(s, m.npc, (d) => d.role === 'inn'); if (!e) return;
    if (p.home === e.def.city) return s.error(tx('Тук вече ти е домът.'));
    p.home = e.def.city; world.dirty(p, 'bind'); world.emit({ k: 'homeSet', id: p.id }, p.x, p.z);
    world.toast(p, tx('{poi} вече е твоят дом. „Път към дома“ ще те връща тук.', { poi: ['POIS', p.home] }), 'level');
  });
  world.goHome = (p) => {
    const n = innOf(p); if (!n) return; let x = n.spot.x, z = n.spot.z;
    for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28, X = n.spot.x + Math.sin(a) * 0.8, Z = n.spot.z + Math.cos(a) * 0.8; if (isWalkable(X, Z)) { x = X; z = Z; break; } } // двама не се появяват един в друг
    world.emit({ k: 'homeGo', id: p.id, x: p.x, y: p.y, z: p.z }, p.x, p.z);
    p.yaw = n.spot.yaw; world.place(p, x, heightAt(x, z), z); world.emit({ k: 'homeCome', id: p.id }, x, z);
    world.toast(p, tx('Добре дошъл у дома, в {poi}.', { poi: ['POIS', n.city] }), 'info');
  };
  // ---------- конска поща
  /** Къде по пътя ще изскочат: в средната част, извън селищата и на твърда земя. 0 = няма къде. */
  function ambush(R) {
    for (let i = 0; i < 16; i++) { const t = Math.round(R.ms * (0.3 + 0.4 * ((i * 0.618 + G.chance()) % 1))), q = ridePose(R, t + ROB.brake / 2); if (!inSafeZone(q.x, q.z) && [[6, 0], [-6, 0], [0, 6], [0, -6]].every(([a, b]) => isWalkable(q.x + a, q.z + b))) return t; }
    return 0;
  }
  /** risk: платено пътуване; там един на десет пътя среща разбойници. Пътуването от поръка е спокойно. */
  G.rideStart = (p, from, to, risk = false) => {
    const ride = { from, to, x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100, t0: world.now + 400 }; let R = rideRoute(ride); if (!R) return false;
    if (risk && p.gold >= ROB.min && G.chance() < ROB.chance && (ride.rob = ambush(R))) R = rideRoute(ride); p.robbed = 0;
    G.horoStop(p); G.dismount(p); G.tradeStop(p); G.duelStop(p); world.combat.setAttack(p, false); world.combat.cancelCast?.(p);
    p.ride = ride; p.rideR = R; p.mounted = true; p.anim = 'ride'; p.sync = null; world.dirty(p, 'ride', 'mounted'); return true;
  };
  /** На гърба на змеицата: същото возене, но по въздуха. → колко трае, или 0. */
  G.poletStart = (p) => {
    if (p.ride || p.dead || p.dungeon) return 0;
    G.horoStop(p); G.dismount(p); G.mountStop(p); G.pickStop(p); G.tradeStop(p); G.duelStop(p); world.combat.setAttack(p, false); world.combat.setBlock?.(p, false); world.combat.cancelCast?.(p);
    p.ride = { polet: true, t0: world.now + 400, ms: POLET.ms }; p.rideR = null; p.anim = 'ride'; p.sync = null; world.dirty(p, 'polet'); return POLET.ms;
  };
  /** t: ms от спирането. Първо изскачат, после взимат десета част от златото; вещите не пипат. */
  function robTick(p, t, q) {
    if (t >= 0 && !p.robbed) { p.robbed = 1; world.emit({ k: 'robbers', id: p.id, x: q.x, z: q.z, yaw: q.yaw, ms: ROB.hold }, q.x, q.z); world.toast(p, tx('Разбойници спряха коляската!'), 'error'); }
    if (t >= ROB.take && p.robbed === 1) { p.robbed = 2; const n = Math.floor(p.gold * ROB.share); if (n > 0) { p.gold -= n; world.dirty(p, 'gold'); world.toast(p, tx('Разбойниците ти взеха {n} злато и избягаха.', { n }), 'error'); } }
  }
  /** Където ще слезе: там се и записва, ако излезе по средата. */
  G.rideEnd = (p) => { if (p.ride.polet) return { x: KACANE.x, y: heightAt(KACANE.x, KACANE.z), z: KACANE.z }; const c = POIS_[p.ride.to]; return G.findSpot(c.x, c.z); };
  function poletTick(p) {
    const q = poletPose(world.now - p.ride.t0); if (!q.done && !p.dead) { p.x = q.x; p.y = q.y; p.z = q.z; p.yaw = q.yaw; p.anim = 'ride'; p.lastMove = world.now; return; }
    const at = G.rideEnd(p); p.ride = null; p.anim = 'idle'; world.dirty(p, 'polet'); world.place(p, at.x, at.y, at.z);
  }
  G.rideTick = (p) => {
    if (!p.ride) return; if (p.ride.polet) return poletTick(p); const q = ridePose(p.rideR, world.now - p.ride.t0); if (p.ride.rob && !p.dead) robTick(p, world.now - p.ride.t0 - p.ride.rob - ROB.brake, q);
    if (!q.done && !p.dead) { p.x = q.x; p.y = q.y; p.z = q.z; p.yaw = q.yaw; p.anim = 'ride'; p.lastMove = world.now; return; }
    const to = p.ride.to, at = G.rideEnd(p); p.ride = p.rideR = null; p.mounted = false; p.anim = 'idle'; world.dirty(p, 'ride', 'mounted');
    if (Math.hypot(p.x - at.x, p.z - at.z) > 14 || !isWalkable(p.x, p.z)) world.place(p, at.x, at.y, at.z); else world.place(p, p.x, heightAt(p.x, p.z), p.z);
    world.toast(p, tx('Пристигна в {poi}.', { poi: ['POIS', to] }), 'info');
  };
}
