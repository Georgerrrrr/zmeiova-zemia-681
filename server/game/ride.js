// Странноприемници (дом и връщане у дома) и конска поща между градовете.
import { rideRoute, ridePose } from '../../shared/ride.js';
import { INNS, heightAt, isWalkable } from '../../shared/world.js';
import { POIS_ } from './refs.js';
import { START_CITY } from '../../shared/world.js';
import { tx } from './text.js';

/** Докато те возят, тези команди чакат да слезеш. */
export const RIDE_BUSY = new Set(['attack', 'cast', 'use', 'mount', 'gather', 'interact', 'travel', 'bind', 'trade', 'duel', 'emote', 'dodge', 'craft', 'vendor', 'quest', 'lootOpen', 'lootTake', 'inspect', 'admin', 'dungeonEnter', 'dungeonLeave', 'altar']);

export function installRide(G) {
  const { world } = G, innOf = (city) => INNS.find((n) => n.city === city) || INNS.find((n) => n.city === START_CITY);
  // ---------- дом
  G.homeOf = (p) => { const n = innOf(p.home); return n ? { city: n.city, x: Math.round(n.x * 10) / 10, z: Math.round(n.z * 10) / 10 } : null; };
  G.on('bind', { state: 'game' }, (s, m) => {
    const p = s.player, e = G.npcFor(s, m.npc, (d) => d.role === 'inn'); if (!e) return;
    if (p.home === e.def.city) return s.error(tx('Тук вече ти е домът.'));
    p.home = e.def.city; world.dirty(p, 'bind'); world.emit({ k: 'homeSet', id: p.id }, p.x, p.z);
    world.toast(p, tx('{poi} вече е твоят дом. „Път към дома“ ще те връща тук.', { poi: ['POIS', p.home] }), 'level');
  });
  world.goHome = (p) => {
    const n = innOf(p.home); if (!n) return; let x = n.spot.x, z = n.spot.z;
    for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28, X = n.spot.x + Math.sin(a) * 0.8, Z = n.spot.z + Math.cos(a) * 0.8; if (isWalkable(X, Z)) { x = X; z = Z; break; } } // двама не се появяват един в друг
    world.emit({ k: 'homeGo', id: p.id, x: p.x, y: p.y, z: p.z }, p.x, p.z);
    p.yaw = n.spot.yaw; world.place(p, x, heightAt(x, z), z); world.emit({ k: 'homeCome', id: p.id }, x, z);
    world.toast(p, tx('Добре дошъл у дома, в {poi}.', { poi: ['POIS', n.city] }), 'info');
  };
  // ---------- конска поща
  G.rideStart = (p, from, to) => {
    const ride = { from, to, x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100, t0: world.now + 400 }, R = rideRoute(ride); if (!R) return false;
    G.horoStop(p); G.dismount(p); G.tradeStop(p); G.duelStop(p); world.combat.setAttack(p, false); world.combat.cancelCast?.(p);
    p.ride = ride; p.rideR = R; p.mounted = true; p.anim = 'ride'; p.sync = null; world.dirty(p, 'ride', 'mounted'); return true;
  };
  /** Където ще слезе: там се и записва, ако излезе по средата. */
  G.rideEnd = (p) => { const c = POIS_[p.ride.to]; return G.findSpot(c.x, c.z); };
  G.rideTick = (p) => {
    if (!p.ride) return; const q = ridePose(p.rideR, world.now - p.ride.t0);
    if (!q.done && !p.dead) { p.x = q.x; p.y = q.y; p.z = q.z; p.yaw = q.yaw; p.anim = 'ride'; p.lastMove = world.now; return; }
    const to = p.ride.to, at = G.rideEnd(p); p.ride = p.rideR = null; p.mounted = false; p.anim = 'idle'; world.dirty(p, 'ride', 'mounted');
    if (Math.hypot(p.x - at.x, p.z - at.z) > 14 || !isWalkable(p.x, p.z)) world.place(p, at.x, at.y, at.z); else world.place(p, p.x, heightAt(p.x, p.z), p.z);
    world.toast(p, tx('Пристигна в {poi}.', { poi: ['POIS', to] }), 'info');
  };
}
