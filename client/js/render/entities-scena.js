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
const S = Math.sin, C = Math.cos, TAU = Math.PI * 2, R = Math.random, clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const ZM = BEASTS.zmey, BIG = 4.2, SEAT = [0, 0.27, -0.10], LOOK = { shape: 'zmey', id: 'zmeitsa', color: '#7a2a3a', color2: '#ff9a4a', scale: 1 }, EK = 0.29, FIRES = new Set(['q_n_ogan', 'q_n_ime', 'q_n_polet', 'q_n_dar']);

export function createStage({ scene, geoOf, heightAt, vfx, ents, self, zmey, eggs, shake }) {
  let Q = 'medium', time = 0, lamp = null, lamps = null, fire = null, hatch = null, fly = null; const f1 = () => Q === 'low' ? 0.4 : 1;
  // ---------- змеицата ----------
  function dragon(parent) {
    const g = geoOf('zmeitsa' + (Q === 'low' ? 0 : 1), () => ZM.make(LOOK, Q === 'low' ? 0.5 : 1)); g.refs++; const h = makeSkinned(g.geo, ZM.def, bodyMaterial, 5, 1.2), m = h.mesh; m.scale.setScalar(BIG); m.rotation.order = 'YXZ'; m.receiveShadow = true; m.frustumCulled = false; parent.add(m); const st = { t: 0, seed: 0.3, phase: 0, speed: 0, atk: -1, cast: 0, dead: 0, flap: 1, roar: 0, alert: true };
    return { h, m, st,
      pose(dt, { flap = 1, tuck = 1, roar = 0, neck = 0 } = {}) { st.t += dt; st.flap = flap; st.roar = roar; const P = h.pose, B = P.def.ix; P.reset(); ZM.pose(P, st); if (tuck > 0) { for (const n of ['uFL', 'uFR', 'uRL', 'uRR']) if (B[n] !== undefined) P.addE(B[n], (n[1] === 'R' ? 1.15 : 0.95) * tuck, 0, 0); for (const n of ['fFL', 'fFR', 'fRL', 'fRR']) if (B[n] !== undefined) P.addE(B[n], (n[1] === 'R' ? 0.5 : -0.9) * tuck, 0, 0); } if (neck) for (let k = 0; k < 3; k++) if (B['n0' + k] !== undefined) P.addE(B['n0' + k], neck / 3, 0, 0); P.solve(); h.flush(); },
      drop() { parent.remove(m); h.dispose(); g.refs--; } };
  }
  const wind = (x, y, z, dx, dz, k) => { for (let i = 0; i < k * f1(); i++) { const a = R() * TAU, r = R() * 9, px = x + S(a) * r, pz = z + C(a) * r, g = heightAt(px, pz); vfx.emit(px, g + 0.15 + R() * 0.5, pz, S(a) * 3 + dx * 5, 0.5 + R() * 1.6, C(a) * 3 + dz * 5, R() < 0.6 ? vfx.SP.smoke : vfx.SP.leaf, R() < 0.5 ? '#9a8a6a' : '#7c8a52', R() < 0.6 ? 0.5 : 0.12, R() < 0.6 ? 2.0 : 0.1, 1.1 + R() * 0.8, { add: 0, a: 0.38, drag: 1.1 }); } };
  /** Минава ниско над вала и над главата на играча, после пада при Ребрата. Камерата остава негова. */
  function flyby() {
    if (fly) return; const me = ents.get(self())?.g.position, V = POIS.ongal_val, E = POIS.ongal_rebra, x = me?.x ?? V.x, z = me?.z ?? V.z, dx = E.x - x, dz = E.z - z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, gy = heightAt(x, z);
    fly = { t: 0, d: dragon(scene), roar: 0, P: [[x - ux * 150 - uz * 40, gy + 52, z - uz * 150 + ux * 40], [x - ux * 70 - uz * 12, gy + 24, z - uz * 70 + ux * 12], [x + ux * 2, gy + 10.5, z + uz * 2], [x + ux * 70, gy + 17, z + uz * 70], [x + ux * 170, Math.max(gy, heightAt(x + ux * 170, z + uz * 170)) + 34, z + uz * 170], [x + ux * 290, Math.max(gy, heightAt(x + ux * 290, z + uz * 290)) + 26, z + uz * 290]] };
  }
  const cr = (P, t) => { const s = clamp(t, 0, 0.9999) * (P.length - 1), i = Math.floor(s), u = s - i, g = (k) => P[clamp(k, 0, P.length - 1)]; return [0, 1, 2].map((k) => { const a = g(i - 1)[k], b = g(i)[k], c = g(i + 1)[k], d = g(i + 2)[k]; return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u); }); };
  function flyTick(dt, blob) {
    const F = fly, T = 8.5; F.t += dt; const u = F.t / T; if (u >= 1) { F.d.drop(); fly = null; return; } const p = cr(F.P, u), n = cr(F.P, u + 0.012), m = F.d.m, yaw = Math.atan2(n[0] - p[0], n[2] - p[2]), pit = Math.atan2(n[1] - p[1], Math.hypot(n[0] - p[0], n[2] - p[2])); m.position.set(p[0], p[1] - 1.1 * BIG, p[2]); m.rotation.set(-pit * 0.8, yaw, 0.22 * S(u * 7)); F.d.pose(dt, { flap: u > 0.30 && u < 0.52 ? 0.35 : 1, roar: sm(0.30, 0.36, u) * (1 - sm(0.52, 0.6, u)), neck: 0.35 * (1 - Math.abs(u - 0.4) * 2) }); m.castShadow = true;
    const g = heightAt(p[0], p[2]), hi = p[1] - g, k = clamp(1.25 - hi / 60, 0.4, 1); for (const [a, b, r] of [[0, 0, 5.5], [5, -1, 4], [-5, -1, 4], [0, -8, 3], [0, 6, 2.2]]) { const x = p[0] + a * C(yaw) + b * S(yaw), z = p[2] - a * S(yaw) + b * C(yaw); blob.add(x, heightAt(x, z) + 0.1, z, r * k); }
    if (hi < 26) { wind(p[0], g, p[2], S(yaw), C(yaw), dt * 240); const me = ents.get(self())?.g.position; if (me) { const d = Math.hypot(me.x - p[0], me.z - p[2]); if (d < 45) shake(0.55 * (1 - d / 45)); if (d < 60 && !F.roar) { F.roar = 1; globalThis.__game?.audio?.play?.('aggro_zmey', { x: p[0], y: p[1], z: p[2] }, { far: true, gain: 1.4 }); } } }
  }
  /** Под героя: същата договорка като колесницата (tick, seat, frame, dispose). */
  function mount(o) {
    const d = dragon(o.g), M = { k: 0, y: 0, z: 0, pit: 0, bank: 0, first: true, on: 0, ph: 'leti' }; o.h && (o.h.mesh.rotation.order = 'YXZ');
    return { m: M,
      tick(dt) {
        const q = o.id === self() ? state.poletPose : null, r = o.id === self() ? state.me?.polet : null, t = r ? (state.serverTime() - r.t0) / 1000 : 99, land = r ? sm(0, 3.0, t) : 1, sp = q ? q.speed : o.sp; M.pit = lerp(M.pit, q ? q.pitch : clamp(Math.atan2(o.vy, Math.max(4, o.sp)), -0.6, 0.6), 1 - Math.exp(-4 * dt)); M.bank = lerp(M.bank, q ? q.bank : clamp(o.yawRate * 0.8, -0.6, 0.6), 1 - Math.exp(-3 * dt)); const air = sm(1, 7, sp); M.on = r ? sm(3.5, 4.6, t) : 1; M.arc = r ? S(clamp((t - 3.5) / 1.1, 0, 1) * Math.PI) : 0; M.air = air;
        const y = (1 - land) * 24, bob = air * 0.35 * S(d.st.t * 5.2 + 2.2); d.m.position.set((1 - land) * 7, y + bob - air * 0.9 * BIG * 0.5, -(1 - land) * 22); d.m.rotation.set(-M.pit * 0.9 + (1 - land) * 0.30, 0, -M.bank + 0.03 * S(d.st.t * 1.3) * air); d.pose(dt, { flap: Math.max(air * (0.55 + 0.45 * sm(0.02, 0.14, M.pit + 0.1)), 1 - sm(3.0, 3.8, r ? t : 0) * (r ? 1 : 0)) * (r || air > 0.05 ? 1 : 0), tuck: Math.max(air, 1 - sm(0.6, 1, land)), roar: r ? sm(2.9, 3.1, t) * (1 - sm(3.8, 4.4, t)) : 0, neck: land >= 1 && air < 0.1 ? 0.55 * (1 - M.on) : 0.1 * air });
        if (r && t > 1.6 && t < 3.6) { const p = o.g.position; wind(p.x, p.y, p.z, 0, 0, dt * 90); } if (q && air > 0.6 && R() < dt * 14 * f1()) { const p = o.g.position, a = (R() - 0.5) * 9; vfx.emit(p.x + C(o.yawS) * a + S(o.yawS) * 8, p.y + (R() - 0.3) * 5, p.z - S(o.yawS) * a + C(o.yawS) * 8, -S(o.yawS) * 9, 0, -C(o.yawS) * 9, vfx.SP.streak, '#e8f0f6', 0.12, 0.05, 0.6, { a: 0.35 }); }
      },
      seat() {
        const m = o.h.mesh, v = d.m.position.clone(); d.h.pose.point(ZM.def.ix.chest, SEAT[0], SEAT[1], SEAT[2], v); v.multiplyScalar(BIG).applyEuler(d.m.rotation).add(d.m.position); v.y -= 0.78; const k = M.on; m.position.set(lerp(2.6, v.x, k), lerp(0, v.y, k) + 1.4 * M.arc, lerp(1.2, v.z, k)); m.rotation.set(d.m.rotation.x * 0.8 * k, 0, d.m.rotation.z * 0.85 * k); const P = o.h.pose, H = P.def.ix; if (k > 0.5) { P.addE(H.spine ?? 1, 0.22 + 0.10 * M.air, 0, 0); P.addE(H.head ?? 3, -0.20, 0, 0); } },
      frame(alpha, shadow, blob) { d.m.castShadow = true; d.h.fx[8] = alpha; const p = o.g.position, g = heightAt(p.x, p.z), hi = p.y - g; if (blob && hi < 30) for (const [b, r] of [[0, 3], [-3.5, 2.2], [3, 1.6]]) blob.add(p.x + S(o.yawS) * b, heightAt(p.x + S(o.yawS) * b, p.z + C(o.yawS) * b), p.z + C(o.yawS) * b, r * clamp(1 - hi / 32, 0.2, 1)); },
      dispose() { d.drop(); if (o.h) { o.h.mesh.position.set(0, 0, 0); o.h.mesh.rotation.set(0, 0, 0); } } };
  }

  // ---------- огънят ----------
  const pyre = () => geoOf('ognishte', () => { const G = new Geo(1); for (let i = 0; i < 11; i++) { const a = i / 11 * TAU; G.set(['#7d766a', '#686258', '#8b8272'][i % 3], L.stone, 0.05).ball([S(a) * 0.98, 0.07, C(a) * 0.98], [0.17 + 0.04 * S(i * 3), 0.13, 0.15], { n: 9, h: 6 }); } for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.2; G.set(i % 2 ? '#2a1a10' : '#4a3018', L.wood, 0, 0.02).tube([[S(a) * 0.90, 0.06, C(a) * 0.90], [S(a) * 0.45, 0.17, C(a) * 0.45]], [0.075, 0.055], { n: 7 }); } G.set('#e8641a', L.plain, 0, 0.55).ball([0, 0.0, 0], [0.62, 0.07, 0.62], { n: 14, h: 6 }); return { build: () => G.build() }; });
  /** Светлината се взема назаем от лампите на света: нова би прекомпилирала всички материали. */
  function light(x, y, z, k, col) { if (!lamps) { lamps = []; scene.traverse((o) => { if (o.isPointLight) lamps.push(o); }); } if (!lamps.length) return; lamp ||= lamps.reduce((a, b) => b.intensity < a.intensity ? b : a); lamp.position.set(x, y, z); lamp.intensity = k; lamp.color.set(col || '#ff9a48'); }
  function dark() { if (lamp) { lamp.intensity = 0; lamp.color.set('#ff9a48'); lamp = null; } }
  function fireTick(dt, cam) {
    const near = Math.hypot(cam.x - OGAN.x, cam.z - OGAN.z), on = near < 110 && (hatch || state.me?.yaytse === 'ogan' || (state.me?.quests?.active || []).some((a) => FIRES.has(a.id))); if (!on) { if (fire) { scene.remove(fire.m); fire.h.dispose(); fire.g.refs--; fire = null; dark(); } return; }
    const y = heightAt(OGAN.x, OGAN.z); if (!fire) { const g = pyre(); g.refs++; const h = makeSkinned(g.geo, eggDef, bodyMaterial, 2, 0.3); h.pose.reset(); h.pose.solve(); h.flush(); h.mesh.position.set(OGAN.x, y, OGAN.z); h.mesh.receiveShadow = true; scene.add(h.mesh); fire = { g, h, m: h.mesh }; if (Q !== 'low') warmZmeyche(); }
    fire.h.fx[9] = 1.4 + 0.5 * S(time * 7) + 0.3 * S(time * 17); fire.h.sk.dirty = true; const calm = hatch ? 0.45 : 1; for (let n = dt * 46 * f1() * calm + R(); n >= 1; n--) { const a = R() * TAU, r = 0.42 + R() * 0.38; vfx.emit(OGAN.x + S(a) * r, y + 0.12, OGAN.z + C(a) * r, -S(a) * 0.12, 0.7 + R() * 0.7, -C(a) * 0.12, vfx.SP.flame, R() < 0.5 ? '#ff8a30' : '#ffb850', 0.34 + R() * 0.2, 0.08, 0.5 + R() * 0.35, { a: 0.75 }); } if (R() < dt * 5 * f1()) vfx.emit(OGAN.x + (R() - 0.5), y + 0.4, OGAN.z + (R() - 0.5), 0.2, 1.4 + R(), 0, vfx.SP.glow, '#ffb060', 0.05, 0.02, 1.8, {}); if (R() < dt * 3 * f1()) vfx.emit(OGAN.x, y + 1.1, OGAN.z, 0.3, 0.9, 0.1, vfx.SP.smoke, '#6a625a', 0.4, 1.8, 2.6, { add: 0, a: 0.16 });
    const G = hatch; if (!G) light(OGAN.x, y + 1.1, OGAN.z, near < 40 ? 24 * (0.9 + 0.1 * S(time * 11) + 0.06 * S(time * 23)) : 0);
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
    light(x, y + 0.55, z + 0.02, lerp(13 * (0.92 + 0.08 * S(time * 13)), 20 + 9 * beat, glow) + 60 * Math.max(0, 1 - Math.abs(t - T.burst - 0.05) * 3.2), glow > 0.25 && t < T.burst + 1.0 ? k.hot : '#ffa858');
    if (glow > 0.05 && t < T.burst) for (let n = dt * 34 * glow * f1() + R(); n >= 1; n--) { const a = R() * TAU; E(x + S(a) * 0.14, y + 0.12 + R() * 0.32, z + C(a) * 0.14, S(a) * 0.5, 0.35 + R() * 0.5, C(a) * 0.5, R() < 0.35 ? SP.streak : SP.glow, R() < 0.6 ? k.col : k.hot, 0.06 + R() * 0.06, 0.015, 0.6 + R() * 0.4, {}); }
    if (!k.d && t >= T.burst) { k.d = true; shake(0.22); for (let i = 0; i < 60 * f1(); i++) { const a = R() * TAU, v = 0.6 + R() * 1.9; E(x, y + 0.28, z, S(a) * v, 0.6 + R() * 2.0, C(a) * v, k.tint === 5 && i % 2 ? SP.snow : i % 3 ? SP.glow : SP.star, i % 2 ? k.col : k.hot, 0.07 + R() * 0.07, 0.015, 0.7 + R() * 0.9, { g: 1.6, drag: 1.2 }); } E(x, y + 0.3, z, 0, 0, 0, SP.glow, k.hot, 0.5, 2.6, 0.45, { a: 0.8 }); E(x, y + 0.12, z, 0, 0, 0, SP.ring, k.col, 0.2, 2.6, 0.7, { a: 0.7 }); }
    if (k.tint === 5 && t > T.burst) { for (let n = dt * 26 * f1() + R(); n >= 1; n--) { const a = R() * TAU, r = 0.2 + R() * 1.3; E(x + S(a) * r, y + 1.1 + R() * 0.7, z + C(a) * r, 0.1 * S(time + a), -0.32, 0.1 * C(time + a), R() < 0.75 ? SP.snow : SP.star, R() < 0.5 ? '#ffffff' : '#bfe6ff', 0.045 + R() * 0.04, 0.02, 2.4, { add: 0.4, a: 0.95 }); } }
    if (!k.p) return; const s = k.st, up = sm(T.burst + 0.02, T.burst + 0.75, t), m = k.p.mesh; m.visible = t > T.burst - 0.02; m.scale.setScalar(ZK * lerp(0.80, 1, up)); const hop = sm(T.burst + 1.0, T.burst + 1.55, t); m.position.set(x + S(k.yaw) * 0.10 * hop, y + 0.05 + 0.10 * S(hop * Math.PI) - 0.02 * hop, z + C(k.yaw) * 0.10 * hop); m.rotation.y = k.yaw + 0.55 * (1 - sm(T.look - 0.7, T.look, t));
    s.sleep = 1 - sm(T.burst + 0.15, T.burst + 1.0, t); s.sit = sm(T.burst + 1.2, T.look, t) * (1 - sm(T.joy, T.joy + 0.3, t)); s.joy = sm(T.joy, T.joy + 0.35, t) * (1 - sm(8.4, 8.9, t)); s.open = 0.55 * sm(T.burst + 0.9, T.burst + 1.05, t) * (1 - sm(T.burst + 1.35, T.burst + 1.55, t)) + 0.30 * sm(T.look + 0.5, T.look + 0.7, t) * (1 - sm(T.look + 0.9, T.look + 1.1, t)); s.look = 9; s.gy = s.gp = 0; s.tilt = t > T.look ? 0.26 * sm(T.look + 0.2, T.look + 0.6, t) * (1 - sm(T.joy - 0.2, T.joy, t)) : 0; s.lookY = 0; s.lookP = -0.30 * sm(T.look - 0.4, T.look, t); if (Math.abs(t - T.look - 0.1) < dt) s.blinkT = 0.17; else if (t < T.look) s.blinkT = Math.max(s.blinkT, 0.4);
    zmeychePose(k.p.pose, s, dt); const sh = sm(T.burst + 0.8, T.burst + 0.95, t) * (1 - sm(T.burst + 1.35, T.burst + 1.5, t)); if (sh > 0) k.p.pose.addE(zmeycheDef.ix.head, 0, 0.34 * S(t * 34) * sh, 0.1 * S(t * 34 + 1) * sh); k.p.pose.solve(); k.p.flush();
  }
  function hatchEnd() { const k = hatch; if (!k) return; hatch = null; scene.remove(k.egg.mesh); k.egg.dispose(); k.eg.dispose(); if (k.p) { scene.remove(k.p.mesh); k.p.dispose(); k.pg.dispose(); } dark(); eggs.hold(false); zmey.place(self(), OGAN.x + S(k.yaw) * 0.6, OGAN.z + C(k.yaw) * 0.6, k.yaw); zmey.hold(self(), false); }

  return { mount, flyby, hatch: hatchStart, hatchEnd, light, dark, get hatchAt() { return hatch?.t ?? -1; }, get flying() { return !!fly; }, setQuality(q) { Q = q; }, update(dt, cam, blob) { time += dt; if (fly) flyTick(dt, blob); fireTick(dt, cam); if (hatch) hatchTick(dt); } };
}
