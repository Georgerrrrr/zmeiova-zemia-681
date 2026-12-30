// Постановките от първите 30 минути: змеицата над вала и под героя, крайният огън и излюпването. Всичко тук се вижда само от този играч,
// освен змеицата под герой, който лети (o.e.polet).
import { Geo } from './models-geo.js';
import { L, bodyMaterial } from './models-mat.js';
import { makeSkinned } from './models-rig.js';
import { BEASTS } from './models-dragon.js';
import { buildEgg, eggDef, eggPose, buildZmeyche, zmeycheDef, zmeychePose, petState, TINTS, ZK } from './models-zmeyche.js';
import { buildZmeycheHD, zmeycheMaterial, warmZmeyche } from './models-zmeyche-hd.js';
import { OGAN } from '../../../shared/nachalo.js';
import { POIS } from '../../../shared/geo.js';
import { state } from '../core/state.js';
import { landing, shiftAt, KAC } from '../core/kacane.js';
import { POLET } from '../../../shared/polet.js';
import * as THREE from 'three';
const S = Math.sin, C = Math.cos, TAU = Math.PI * 2, R = Math.random, clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const ZM = BEASTS.zmey, BIG = 4.2, SEAT = [0, 0.27, -0.10], LOOK = { shape: 'zmey', id: 'zmeitsa', color: '#b04652', color2: '#ffc274', scale: 1 }, EK = 0.29, FIRES = new Set(['q_n_ogan', 'q_n_ime', 'q_n_polet', 'q_n_dar']), angd = (a) => Math.atan2(S(a), C(a));
/** Факла в дясната ръка на участник: пламъкът изостава, когато тича. */
export function torch(ents, id, dt) {
  const o = ents._ents.get(id); if (!o?.h || !o.g.visible) return; const p = o.g.position, a = o.yawS, V = ents.vfx, x = p.x - C(a) * 0.36 + S(a) * 0.30, z = p.z + S(a) * 0.36 + C(a) * 0.30, y = p.y + 1.72, v = o.sp || 0;
  for (let n = dt * 34 + R(); n >= 1; n--) V.emit(x, y + R() * 0.08, z, S(a) * v * 0.55, 1.1 + R() * 0.7, C(a) * v * 0.55, V.SP.flame, R() < 0.5 ? '#ff8a30' : '#ffc060', 0.36 + R() * 0.12, 0.08, 0.30 + R() * 0.22, { a: 0.9 }); if (R() < dt * 9) V.emit(x, y + 0.1, z, 0, 0.3, 0, V.SP.glow, '#ff9a48', 1.3, 1.5, 0.28, { a: 0.22 }); if (R() < dt * 5) V.emit(x, y + 0.2, z, S(a) * v * 0.3, 1.6, C(a) * v * 0.3, V.SP.glow, '#ffb060', 0.05, 0.02, 1.0, {});
}

export function createStage({ scene, geoOf, heightAt, vfx, ents, self, zmey, eggs, shake }) {
  let Q = 'medium', time = 0, lamp = null, lamps = null, lit = null, warm = false, hatch = null, fly = null, gz = 0, api = null; const gone = new Set(); const f1 = () => Q === 'low' ? 0.4 : 1;
  // ---------- змеицата ----------
  function dragon(parent) {
    const g = geoOf('zmeitsa' + (Q === 'low' ? 0 : 1), () => ZM.make(LOOK, Q === 'low' ? 0.5 : 1)); g.refs++; const h = makeSkinned(g.geo, ZM.def, bodyMaterial, 5, 1.2), m = h.mesh; m.scale.setScalar(BIG); m.rotation.order = 'YXZ'; m.receiveShadow = true; m.frustumCulled = false; parent.add(m); const st = { t: 0, seed: 0.3, phase: 0, speed: 0, atk: -1, cast: 0, dead: 0, flap: 1, roar: 0, alert: true };
    return { h, m, st,
      pose(dt, { flap = 1, tuck = 1, roar = 0, neck = 0 } = {}) { st.t += dt; st.flap = flap; st.roar = roar; const P = h.pose, B = P.def.ix; P.reset(); ZM.pose(P, st); if (tuck > 0) { for (const n of ['uFL', 'uFR', 'uRL', 'uRR']) if (B[n] !== undefined) P.addE(B[n], (n[1] === 'R' ? 1.15 : 0.95) * tuck, 0, 0); for (const n of ['fFL', 'fFR', 'fRL', 'fRR']) if (B[n] !== undefined) P.addE(B[n], (n[1] === 'R' ? 0.5 : -0.9) * tuck, 0, 0); } if (neck) for (let k = 0; k < 3; k++) if (B['n0' + k] !== undefined) P.addE(B['n0' + k], neck / 3, 0, 0); P.solve(); h.flush(); },
      drop() { parent.remove(m); h.dispose(); g.refs--; } };
  }
  const wind = (x, y, z, dx, dz, k) => { for (let i = 0; i < k * f1(); i++) { const a = R() * TAU, r = R() * 9, px = x + S(a) * r, pz = z + C(a) * r, g = heightAt(px, pz); vfx.emit(px, g + 0.15 + R() * 0.5, pz, S(a) * 3 + dx * 5, 0.5 + R() * 1.6, C(a) * 3 + dz * 5, R() < 0.6 ? vfx.SP.smoke : vfx.SP.leaf, R() < 0.5 ? '#9a8a6a' : '#7c8a52', R() < 0.6 ? 0.5 : 0.12, R() < 0.6 ? 2.0 : 0.1, 1.1 + R() * 0.8, { add: 0, a: 0.38, drag: 1.1 }); } };
  /** По ключове [сек, x, y, z]: плавна крива с истинската бързина между тях. */
  const keyed = (K, t) => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], h = b[0] - a[0], u = clamp((t - a[0]) / h, 0, 1), v = (n, j) => { const p = K[Math.max(0, n - 1)], q = K[Math.min(K.length - 1, n + 1)]; return (q[j] - p[j]) / (q[0] - p[0]); }, u2 = u * u, u3 = u2 * u; return [1, 2, 3].map((j) => (2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * h * v(i, j) + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * h * v(i + 1, j)); };
  const T0 = 8.5; // звукът (audio/zmeyche.js) я чака над главата в 3,4-тата секунда
  /** Идва от тъмното над ромеите, минава косо над портата и над главата на играча, после към Ребрата. Камерата остава негова. */
  function flyby(a) {
    if (fly) return; api = a; const V = POIS.ongal_val, E = POIS.ongal_rebra, me = ents.get(self())?.g.position, by = me && Math.hypot(me.x - V.x, me.z - V.z) < 70, X = by ? me.x : V.x, Z = by ? me.z : V.z - 8, G = Math.max(0, heightAt(V.x, V.z)), g1 = (x, z) => Math.max(0, heightAt(x, z));
    fly = { t: 0, d: dragon(scene), roar: 0, yaw: null, bank: 0, men: [], K: [[0, V.x - 66, G + 42, V.z + 128], [1.3, V.x - 42, G + 24, V.z + 66], [2.4, V.x - 18, G + 14, V.z + 24], [3.4, X + 1, G + 11.5, Z + 3], [4.4, X + 30, G + 17, Z - 24], [6.0, X + 96, G + 32, Z - 66], [T0, E.x, g1(E.x, E.z) + 40, E.z]] };
    fly.d.st.t = -0.15; fly.d.h.fx[8] = 1; const n = Q === 'low' ? 4 : 9; // ромеите, които още стоят отвън, хвърлят всичко и бягат
    for (let i = 0; i < n; i++) { const id = 'bezhi' + i, a = (i - n / 2) * 0.22 + (R() - 0.5) * 0.2, x = V.x + (i - (n - 1) / 2) * 2.6 + (R() - 0.5) * 2, z = V.z + 17 + (i % 3) * 4 + R() * 3; api.spawn({ id, kind: 'mob', mob: i % 3 ? 'ongal_stratiot' : 'ongal_podpalvach', name: '', hp: 100, maxHp: 100, level: 4, x, y: g1(x, z), z, yaw: Math.PI, anim: 'idle', scena: true }); fly.men.push({ id, x, z, a, at: 2.3 + R() * 1.1, v: 5.6 + R() * 1.4, d: 0, drop: false }); }
  }
  function flyEnd() { const F = fly; if (!F) return; fly = null; F.d.drop(); for (const m of F.men) api.remove(m.id); dark(); }
  function flyTick(dt, blob) {
    const F = fly, V = POIS.ongal_val; F.t += dt; const t = F.t; if (t >= T0 + 1.5) return flyEnd(); const p = keyed(F.K, t), n = keyed(F.K, t + 0.12), m = F.d.m, yaw = Math.atan2(n[0] - p[0], n[2] - p[2]), hv = Math.hypot(n[0] - p[0], n[2] - p[2]), pit = Math.atan2(n[1] - p[1], hv); m.visible = t < T0;
    if (F.yaw === null) F.yaw = yaw; const turn = angd(yaw - F.yaw) / Math.max(dt, 0.001); F.yaw = yaw; F.bank = lerp(F.bank, clamp(-turn * 1.1, -0.65, 0.65), 1 - Math.exp(-3.5 * dt)); const glide = sm(2.4, 2.8, t) * (1 - sm(4.2, 4.8, t));
    m.position.set(p[0], p[1] - 1.1 * BIG, p[2]); m.rotation.set(-pit * 0.8, yaw, F.bank); F.d.pose(dt, { flap: 1 - 0.62 * glide, roar: sm(1.9, 2.3, t) * (1 - sm(3.6, 4.2, t)), neck: 0.30 * glide }); m.castShadow = true; F.d.h.fx[9] = 1.6;
    const g = heightAt(p[0], p[2]), hi = p[1] - g, su = S(yaw), cu = C(yaw), k = clamp(1.3 - hi / 40, 0.35, 1);
    for (const [a, b, r] of [[0, 1, 5], [5.5, -0.5, 4], [-5.5, -0.5, 4], [10, -2, 2.6], [-10, -2, 2.6], [0, -7, 3], [0, 8, 2.4]]) { const x = p[0] + a * cu + (b + 5) * su, z = p[2] - a * su + (b + 5) * cu; blob.add(x, heightAt(x, z) + 0.1, z, r * k); } // сянката бяга малко пред нея
    // огньовете по вала осветяват корема
    const fire = 1 - clamp((Math.hypot(p[0] - V.x, p[2] - V.z) - 18) / 26, 0, 1); if (fire > 0) light(p[0] + 2 * su, p[1] - 1.1 * BIG - 3.2, p[2] + 2 * cu, 190 * fire * (0.88 + 0.12 * S(time * 19)), '#ff8a3a'); else if (t > 4) dark();
    // първо вятър: листа и прах тичат по земята пред нея, после истинският порив
    const me = ents.get(self())?.g.position; if (me && t < 2.6 && Q !== 'low') for (let i = dt * 55 * sm(0, 0.8, t) + R(); i >= 1; i--) { const x = me.x + (R() - 0.5) * 26, z = me.z + (R() - 0.3) * 22, y = heightAt(x, z) + 0.2 + R() * 1.3; vfx.emit(x, y, z, su * (7 + R() * 6), 0.3 + R(), cu * (7 + R() * 6), R() < 0.4 ? vfx.SP.leaf : vfx.SP.smoke, R() < 0.5 ? '#8a8262' : '#6d7a4a', R() < 0.4 ? 0.12 : 0.5, 1.1, 0.9 + R() * 0.5, { add: 0, a: 0.30, drag: 0.5 }); }
    if (hi < 24) { wind(p[0], g, p[2], su, cu, dt * 260); for (let i = dt * 26 * f1() + R(); i >= 1; i--) { const a = (R() - 0.5) * 34, x = V.x + a, z = V.z - 0.75; vfx.emit(x, heightAt(x, z) + 5.6 + R(), z, su * (6 + R() * 7), R() * 2 - 0.4, cu * (6 + R() * 7), R() < 0.5 ? vfx.SP.streak : vfx.SP.glow, R() < 0.5 ? '#ffb050' : '#ff7a28', 0.10, 0.03, 0.9 + R() * 0.7, { drag: 0.6, g: 0.8 }); } } // искрите от кошовете летят след нея
    if (me) { const d = Math.hypot(me.x - p[0], p[1] - me.y - 8, me.z - p[2]); if (d < 40) shake(0.6 * (1 - d / 40)); if (d < 62 && !F.roar) { F.roar = 1; globalThis.__game?.audio?.play?.('zmeitsa_rev', null, { gain: 0.9 }); } }
    for (const q of F.men) { const r = t - q.at; if (r > 0) { q.d = q.v; q.x += S(q.a) * q.v * dt; q.z += C(q.a) * q.v * dt; if (!q.drop) { q.drop = true; const y = heightAt(q.x, q.z); for (let i = 0; i < 5; i++) vfx.emit(q.x, y + 1.2, q.z, (R() - 0.5) * 3, 2 + R() * 2, (R() - 0.5) * 3, vfx.SP.flame, '#ff9a40', 0.3, 0.1, 0.8, { g: 7 }); } } const go = r > 0; api.setTransform(q.id, q.x, heightAt(q.x, q.z), q.z, go ? q.a : Math.PI + 0.3 * S(q.a * 9), go ? 'run' : 'idle', go ? q.v : 0); if (!go) torch(api, q.id, dt); }
  }
  const qa = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3();
  /** Погледът на играча се вдига след нея, най-много с 26 градуса; мишката му я отнема веднага. */
  function gaze(camera, dt, busy) {
    const w = fly && !busy ? sm(0.9, 2.2, fly.t) * (1 - sm(4.4, 6.2, fly.t)) : 0; gz = lerp(gz, w, 1 - Math.exp(-(busy ? 9 : 5) * dt)); if (gz < 0.004 || !fly) return;
    camera.getWorldDirection(va); vb.copy(fly.d.m.position); vb.y += 1.1 * BIG; vb.sub(camera.position).normalize(); const a = va.angleTo(vb); if (a < 0.01) return; qa.setFromUnitVectors(va, vb); const k = Math.min(1, 0.46 / a) * 0.85 * gz; camera.quaternion.premultiply(new THREE.Quaternion().slerp(qa, k)); va.set(0, 0, -1).applyQuaternion(camera.quaternion).add(camera.position); camera.lookAt(va); // без накланяне настрани
  }
  /** Свалила го е: поглежда го, набира и си отива. */
  function leave(d, p, yaw) { gone.add({ d, x: p.x, y: p.y, z: p.z, yaw, t: 0 }); scene.add(d.m); }
  function leaveTick(G, dt) {
    G.t += dt; const t = G.t, a = sm(1.1, 2.6, t), u = Math.max(0, t - 1.4), v = 7 * u * sm(0, 2.5, u); if (t > 9) { gone.delete(G); G.d.drop(); return; } const x = G.x + S(G.yaw) * v * 1.6, z = G.z + C(G.yaw) * v * 1.6, y = G.y + 2.4 * u * u * (u < 3 ? 1 : 0) + (u >= 3 ? 21.6 + (u - 3) * 14.4 : 0);
    G.d.m.position.set(x, y, z); G.d.m.rotation.set(-0.32 * a, G.yaw, 0.04 * S(t * 2)); G.d.pose(dt, { flap: sm(0.6, 1.2, t), tuck: a, neck: 0.4 * (1 - sm(0.4, 1.2, t)) }); G.d.m.castShadow = true; if (t > 0.9 && u < 2.2) wind(x, G.y, z, 0, 0, dt * 110);
  }
  /** Под героя: същата договорка като колесницата (tick, seat, frame, dispose). from: къде е стоял, когато тя е дошла. */
  function mount(o) {
    const d = dragon(o.g), mine = o.id === self(), p0 = o.g.position, born = time, live = !!o.h, M = { on: 1, pit: 0, bank: 0, air: 0, arc: 0, foot: false, L: null, yaw: 0, cloud: 0, sh: 0 }, hp = new THREE.Vector3(); if (!mine && live) M.L = landing({ x: p0.x, y: p0.y, z: p0.z, yaw: o.yawS });
    if (o.h) o.h.mesh.rotation.order = 'YXZ'; d.m.visible = !live || !mine; const clock = () => mine ? (state.me?.polet ? (state.serverTime() - state.me.polet.t0) / 1000 : 99) : M.L ? time - born : 30, END = POLET.ms / 1000;
    const local = (wx, wz, v) => { const a = o.g.rotation.y, x = wx - p0.x, z = wz - p0.z; return v.set(x * C(a) - z * S(a), 0, x * S(a) + z * C(a)); };
    return { m: M, get afoot() { return M.foot; },
      tick(dt) {
        const t = clock(), q = mine ? state.poletPose : null, L = mine ? state.kacane : M.L, sp = q ? q.speed : o.sp; M.t = t; M.pit = lerp(M.pit, q ? q.pitch * Math.min(1, sp / 8) : clamp(Math.atan2(o.vy, Math.max(4, o.sp)), -0.6, 0.6), 1 - Math.exp(-4 * dt)); M.bank = lerp(M.bank, q ? q.bank * 1.25 : clamp(o.yawRate * 0.8, -0.6, 0.6), 1 - Math.exp(-2.2 * dt));
        const air = sm(1, 7, sp), come = L ? 1 - sm(0, KAC.touch, t) ** 0.8 : 0, back = t > END - 1.1 && t < 90 ? sm(END - 1.1, END - 0.2, t) : 0; M.air = air; M.on = back ? 1 - back : L ? sm(KAC.climb, KAC.on, t) : 1; M.foot = !!L && t < KAC.climb + 0.3 || back > 0.75; M.arc = back ? 0.6 * S(back * Math.PI) : L ? S(clamp((t - KAC.climb) / (KAC.on - KAC.climb), 0, 1) * Math.PI) : 0;
        const side = M.side ||= L && local(L.from.x + 1e-3, L.from.z, hp).x < 0 ? -1 : 1, rest = 1 - Math.max(air, come), dip = L && t < KAC.go ? sm(KAC.touch, KAC.touch + 0.9, t) * (1 - sm(KAC.on, KAC.go + 0.2, t)) : back; // навежда крило към него
        M.k = !mine && L ? shiftAt(t) : 0; const a = o.g.rotation.y, sx = M.k * (L?.dx || 0), sz = M.k * (L?.dz || 0), bob = air * 0.35 * S(d.st.t * 5.2 + 2.2);
        d.m.position.set(sx * C(a) - sz * S(a) + come * 10 * side - back * 2.9 * side, M.k * (L?.dy || 0) + come * come * 30 + bob - air * 1.9 - 0.45 * dip * rest, sx * S(a) + sz * C(a) - come * 44 - back * 1.2); d.m.visible = true; const flare = S(clamp(1 - come, 0, 1) * Math.PI) * come * 1.6;
        d.m.rotation.set(-M.pit * 0.9 - flare * 0.55 - 0.10 * (t > KAC.go - 0.3 && t < KAC.go + 2 && L ? 1 - air : 0), 0, -M.bank - 0.11 * dip * rest * side + 0.03 * S(d.st.t * 1.3) * air);
        const climbing = sm(0.02, 0.16, M.pit), glide = air * (1 - climbing) * sm(-0.2, 0.7, S(t * 0.42)); d.pose(dt, { flap: Math.max(air * (1 - 0.6 * glide), come > 0.01 ? 1 : 0, L && t > KAC.go - 0.4 && t < KAC.go + 5 ? sm(KAC.go - 0.4, KAC.go + 0.1, t) : 0, t > END - 7 ? 0.9 * (1 - back) : 0, (L && t < KAC.touch + 0.8 ? 1 - sm(KAC.touch, KAC.touch + 0.8, t) : 0), 0.22 * dip), tuck: Math.max(air, sm(0.05, 0.4, come)), roar: 0, neck: 0.6 * dip * rest + 0.08 * air });
        const p = p0; if (L && t > KAC.touch - 1.1 && t < KAC.touch + 0.5 || L && t > KAC.go - 0.1 && t < KAC.go + 1.6 || t > END - 3 && t < END) wind(p.x + sx, p.y, p.z + sz, 0, 0, dt * 100); if (mine && L && !M.sh && t > KAC.touch) { M.sh = 1; shake(0.45); wind(p.x, p.y, p.z, 0, 0, 40); }
        if (mine && air > 0.6) { const cy = C(o.yawS), sy = S(o.yawS); if (R() < dt * 12 * f1()) { const u = (R() - 0.5) * 16; vfx.emit(p.x + cy * u + sy * 14, p.y + (R() - 0.2) * 7, p.z - sy * u + cy * 14, -sy * 12, 0, -cy * 12, vfx.SP.streak, '#e8f0f6', 0.10, 0.04, 0.7, { a: 0.28 }); }
          const hi = p.y - heightAt(p.x, p.z); M.cloud -= dt; if (hi > 14 && M.cloud < 0 && Q !== 'low') { M.cloud = 0.42; const u = (R() < 0.5 ? -1 : 1) * (9 + R() * 26), w = 62 + R() * 20, y = p.y - 5 + R() * 13; for (let i = 0; i < 4; i++) vfx.emit(p.x + cy * u + sy * w + (R() - 0.5) * 9, y + (R() - 0.5) * 2.4, p.z - sy * u + cy * w + (R() - 0.5) * 9, 0.6, 0, 0.3, vfx.SP.smoke, '#fbe9dc', 7 + R() * 5, 13, 5.5, { add: 0, a: 0.17, spin: 0.05 }); } }
      },
      seat() {
        const m = o.h.mesh, H = o.h.pose, B = H.def.ix, L = mine ? state.kacane : M.L, t = M.t ?? 99, k = M.on, v = hp; d.h.pose.point(ZM.def.ix.chest, SEAT[0], SEAT[1], SEAT[2], v); v.multiplyScalar(BIG).applyEuler(d.m.rotation).add(d.m.position); v.y -= 0.78;
        if (k < 1) { const s = M.side || 1, wx = d.m.position.x + 2.9 * s, wz = d.m.position.z + 1.2; let x = wx, z = wz, y = d.m.position.y, yaw = -Math.PI / 2 * s; if (L && t < 20) { const f = local(L.from.x, L.from.z, new THREE.Vector3()), r = sm(KAC.run, KAC.climb + 0.1, t); x = lerp(f.x, wx, r); z = lerp(f.z, wz, r); yaw = Math.atan2(wx - f.x, wz - f.z); const a = o.g.rotation.y, X = p0.x + x * C(a) + z * S(a), Z = p0.z - x * S(a) + z * C(a); y = lerp(heightAt(X, Z) - p0.y, d.m.position.y, k); } else y = 0; m.position.set(lerp(x, v.x, k), lerp(y, v.y, k) + 1.1 * M.arc, lerp(z, v.z, k)); m.rotation.set(d.m.rotation.x * 0.8 * k, yaw * (1 - k), d.m.rotation.z * 0.85 * k); } else { m.position.copy(v); m.rotation.set(d.m.rotation.x * 0.8, 0, d.m.rotation.z * 0.85); }
        if (k > 0.5) { H.addE(B.spine ?? 1, 0.20 + 0.14 * M.air + 0.10 * Math.max(0, M.pit), 0, 0); H.addE(B.head ?? 3, -0.20 - 0.08 * M.air, 0, 0); }
      },
      frame(alpha, shadow, blob) { d.m.castShadow = true; d.h.fx[8] = Math.max(0.02, alpha); const q = d.m.position, a = o.g.rotation.y, x = p0.x + q.x * C(a) + q.z * S(a), z = p0.z - q.x * S(a) + q.z * C(a), hi = p0.y + q.y - heightAt(x, z); if (blob && hi < 40) { const k = clamp(1 - hi / 44, 0.2, 1); for (const [u, w, r] of [[0, 0, 3], [0, -4, 2.4], [0, 4, 1.8], [6 * M.air, 0, 3 * M.air], [-6 * M.air, 0, 3 * M.air]]) if (r > 0.3) { const X = x + u * C(a) + w * S(a), Z = z - u * S(a) + w * C(a); blob.add(X, heightAt(X, Z) + 0.08, Z, r * k); } } },
      dispose() { const q = d.m.position, a = o.g.rotation.y, w = { x: p0.x + q.x * C(a) + q.z * S(a), y: p0.y + q.y, z: p0.z - q.x * S(a) + q.z * C(a) }; o.g.remove(d.m); if (w.y - heightAt(w.x, w.z) < 5 && ents.has(o.id) && (mine ? state.phase === 'game' : true)) leave(d, { ...w, y: heightAt(w.x, w.z) }, a); else d.drop(); if (o.h) { o.h.mesh.position.set(0, 0, 0); o.h.mesh.rotation.set(0, 0, 0); } } };
  }

  // ---------- огънят ----------
  /** Светлината се взема назаем от лампите на света: нова би прекомпилирала всички материали. */
  function light(x, y, z, k, col) { if (!lamps) { lamps = []; scene.traverse((o) => { if (o.isPointLight) lamps.push(o); }); } if (!lamps.length) return; lamp ||= lamps.reduce((a, b) => b.intensity < a.intensity ? b : a); if (lamp.userData.d0 === undefined) lamp.userData.d0 = lamp.distance; lamp.distance = Math.max(lamp.userData.d0, 24); lamp.position.set(x, y, z); lamp.intensity = k; lamp.color.set(col || '#ff9a48'); }
  function dark() { if (lamp) { lamp.intensity = 0; lamp.distance = lamp.userData.d0 ?? 17; lamp.color.set('#ff9a48'); lamp = null; } }
  /** Самият огън е в света (world-nachalo.js); тук е само светлината му и подготовката за излюпването. */
  function fireTick(dt, cam) {
    const near = Math.hypot(cam.x - OGAN.x, cam.z - OGAN.z), on = near < 60 && (hatch || state.me?.yaytse === 'ogan' || (state.me?.quests?.active || []).some((a) => FIRES.has(a.id))); if (!on) { if (lit) { lit = null; if (!fly) dark(); } return; }
    lit = true; if (!warm && Q !== 'low') { warm = true; warmZmeyche(); } if (!hatch && !fly) light(OGAN.x, heightAt(OGAN.x, OGAN.z) + 1.3, OGAN.z, near < 40 ? 18 * (0.9 + 0.1 * S(time * 11) + 0.06 * S(time * 23)) : 0);
  }

  // ---------- излюпването ----------
  const T = { c1: 1.3, c2: 2.4, burst: 3.7, look: 5.0, joy: 6.3 };
  function hatchStart({ yaw = 0, tint = 0 } = {}) {
    hatchEnd(); const y = heightAt(OGAN.x, OGAN.z), k = { t: 0, yaw, tint, col: tint === 5 ? '#bfe8ff' : TINTS[tint].c, hot: tint === 5 ? '#f4fbff' : TINTS[tint].a, y, st: petState(0.4), pop: false, d: false }; k.eg = buildEgg(tint, Q === 'low' ? 0.55 : 1).build(); k.egg = makeSkinned(k.eg, eggDef, bodyMaterial, 6, 0.7); k.egg.mesh.scale.setScalar(EK); k.egg.mesh.position.set(OGAN.x, y + 0.07, OGAN.z); k.egg.mesh.rotation.y = 0.3; k.egg.mesh.castShadow = true; scene.add(k.egg.mesh); hatch = k; eggs.hold(true); zmey.hold(self(), true);
  }
  function pet(k) { if (k.p) return k.p; const hd = Q !== 'low'; k.pg = hd ? buildZmeycheHD(k.tint) : buildZmeyche(k.tint, 0.6).build(); k.p = makeSkinned(k.pg, zmeycheDef, hd ? zmeycheMaterial(k.tint) : bodyMaterial, 3, 0.8); k.p.mesh.castShadow = k.p.mesh.receiveShadow = true; k.p.mesh.scale.setScalar(0.01); scene.add(k.p.mesh); return k.p; }
  function hatchTick(dt) {
    const k = hatch, t = k.t += dt, x = OGAN.x, z = OGAN.z, y = k.y, E = vfx.emit, SP = vfx.SP, crack = t < T.c1 ? 0 : t < T.c2 ? sm(T.c1, T.c1 + 0.7, t) : t < T.burst ? 1 + sm(T.c2, T.c2 + 0.9, t) : 2 + sm(T.burst, T.burst + 0.16, t), fl = Math.max(0, t - T.burst); if (t > 0.5) pet(k);
    const beat = Math.exp(-(((t * 1.6) % 1 - 0.2) ** 2) * 60), wob = t < T.burst ? 0.3 + 0.9 * sm(T.c1 - 0.4, T.burst, t) : 0, f9 = eggPose(k.egg.pose, { t, crack, fly: fl * 0.8, warm: 0.7, wobble: wob }), glow = sm(T.c1, T.burst - 0.2, t) * (1 - sm(T.burst + 0.3, T.burst + 1.8, t)); k.egg.pose.solve(); k.egg.flush(); k.egg.fx[9] = f9 * (1 + 2.2 * glow * (0.7 + 0.5 * beat)); k.egg.fx[8] = 1 - sm(6.8, 7.8, t);
    // първо светлина в неговия цвят през пукнатините, после пламва
    light(x + S(k.yaw) * 0.55, y + 0.95, z + C(k.yaw) * 0.55, lerp(5 * (0.92 + 0.08 * S(time * 13)), 9 + 5 * beat, glow) + 26 * Math.max(0, 1 - Math.abs(t - T.burst - 0.05) * 3.2), glow > 0.25 && t < T.burst + 1.0 ? k.hot : '#ffa858');
    if (glow > 0.05 && t < T.burst) for (let n = dt * 34 * glow * f1() + R(); n >= 1; n--) { const a = R() * TAU; E(x + S(a) * 0.14, y + 0.12 + R() * 0.32, z + C(a) * 0.14, S(a) * 0.5, 0.35 + R() * 0.5, C(a) * 0.5, R() < 0.35 ? SP.streak : SP.glow, R() < 0.6 ? k.col : k.hot, 0.06 + R() * 0.06, 0.015, 0.6 + R() * 0.4, {}); }
    if (!k.d && t >= T.burst) { k.d = true; shake(0.22); for (let i = 0; i < 60 * f1(); i++) { const a = R() * TAU, v = 0.6 + R() * 1.9; E(x, y + 0.28, z, S(a) * v, 0.6 + R() * 2.0, C(a) * v, k.tint === 5 && i % 2 ? SP.snow : i % 3 ? SP.glow : SP.star, i % 2 ? k.col : k.hot, 0.07 + R() * 0.07, 0.015, 0.7 + R() * 0.9, { g: 1.6, drag: 1.2 }); } E(x, y + 0.3, z, 0, 0, 0, SP.glow, k.hot, 0.5, 2.6, 0.45, { a: 0.8 }); E(x, y + 0.12, z, 0, 0, 0, SP.ring, k.col, 0.2, 2.6, 0.7, { a: 0.7 }); }
    if (k.tint === 5 && t > T.burst) { for (let n = dt * 26 * f1() + R(); n >= 1; n--) { const a = R() * TAU, r = 0.2 + R() * 1.3; E(x + S(a) * r, y + 1.1 + R() * 0.7, z + C(a) * r, 0.1 * S(time + a), -0.32, 0.1 * C(time + a), R() < 0.75 ? SP.snow : SP.star, R() < 0.5 ? '#ffffff' : '#bfe6ff', 0.045 + R() * 0.04, 0.02, 2.4, { add: 0.4, a: 0.95 }); } }
    if (!k.p) return; const s = k.st, up = sm(T.burst + 0.02, T.burst + 0.75, t), m = k.p.mesh; m.visible = t > T.burst - 0.02; m.scale.setScalar(ZK * lerp(0.80, 1, up)); const hop = sm(T.burst + 1.0, T.burst + 1.55, t); m.position.set(x + S(k.yaw) * 0.10 * hop, y + 0.05 + 0.10 * S(hop * Math.PI) - 0.02 * hop, z + C(k.yaw) * 0.10 * hop); m.rotation.y = k.yaw + 0.55 * (1 - sm(T.look - 0.7, T.look, t));
    s.sleep = 1 - sm(T.burst + 0.15, T.burst + 1.0, t); s.sit = sm(T.burst + 1.2, T.look, t) * (1 - sm(T.joy, T.joy + 0.3, t)); s.joy = sm(T.joy, T.joy + 0.35, t) * (1 - sm(8.4, 8.9, t)); s.open = 0.55 * sm(T.burst + 0.9, T.burst + 1.05, t) * (1 - sm(T.burst + 1.35, T.burst + 1.55, t)) + 0.30 * sm(T.look + 0.5, T.look + 0.7, t) * (1 - sm(T.look + 0.9, T.look + 1.1, t)); s.look = 9; s.gy = s.gp = 0; s.tilt = t > T.look ? 0.26 * sm(T.look + 0.2, T.look + 0.6, t) * (1 - sm(T.joy - 0.2, T.joy, t)) : 0; s.lookY = 0; s.lookP = -0.30 * sm(T.look - 0.4, T.look, t); if (Math.abs(t - T.look - 0.1) < dt) s.blinkT = 0.17; else if (t < T.look) s.blinkT = Math.max(s.blinkT, 0.4);
    zmeychePose(k.p.pose, s, dt); const sh = sm(T.burst + 0.8, T.burst + 0.95, t) * (1 - sm(T.burst + 1.35, T.burst + 1.5, t)); if (sh > 0) k.p.pose.addE(zmeycheDef.ix.head, 0, 0.34 * S(t * 34) * sh, 0.1 * S(t * 34 + 1) * sh); k.p.pose.solve(); k.p.flush();
  }
  function hatchEnd() { const k = hatch; if (!k) return; hatch = null; scene.remove(k.egg.mesh); k.egg.dispose(); k.eg.dispose(); if (k.p) { scene.remove(k.p.mesh); k.p.dispose(); k.pg.dispose(); } dark(); eggs.hold(false); zmey.place(self(), OGAN.x + S(k.yaw) * 0.6, OGAN.z + C(k.yaw) * 0.6, k.yaw); zmey.hold(self(), false); }

  return { mount, flyby, gaze, hatch: hatchStart, hatchEnd, light, dark, get hatchAt() { return hatch?.t ?? -1; }, get flying() { return !!fly; }, setQuality(q) { Q = q; }, update(dt, cam, blob) { time += dt; if (fly) flyTick(dt, blob); for (const G of gone) leaveTick(G, dt); fireTick(dt, cam); if (hatch) hatchTick(dt); } };
}
