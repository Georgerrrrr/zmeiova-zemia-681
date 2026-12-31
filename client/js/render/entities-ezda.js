// Ездата: порасналият змей под героя, ездачът на гърба му, първото качване и следите във въздуха.
// Къде лети, решава друг (shared/letene.js); тук идва само { mode, sp, pitch, roll, flap } през ezda.leti(id, s), а без него се отгатва от движението.
// pitch > 0 е нагоре; roll има знака на завоя: > 0 е завой, при който yaw расте; flap 0..1 е силата на маха.
import * as THREE from 'three';
import { makeSkinned } from './models-rig.js';
import { petState, ZK } from './models-zmeyche.js';
import { gord, warmGord, yazdaGeo, gotovoMaterial, gotovoPose, letiPose, rast, SEDLO, HVAT } from './models-zmeyche-gotovo.js';
import { dress } from './models-zmeyche-nakit.js';
import { petOf } from './entities-zmeyche.js';
import { armTo } from './entities-gait.js';
import { humanDef } from './models-human.js';
import { waterAt, colliderAt } from '../../../shared/world.js';
import { state } from '../core/state.js';

const S = Math.sin, C = Math.cos, TAU = Math.PI * 2, R = Math.random, HB = humanDef.ix, clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), angd = (a) => Math.atan2(S(a), C(a));
/** Мигове от първото качване, в секунди. */
export const PARVA = { stop: 2.2, bow: 2.5, touch: 3.2, rise: 4.5, side: 5.5, lie: 6.1, climb: 6.5, on: 7.4, up: 8.0, wings: 8.1, squat: 8.95, leap: 9.25, give: 10.55, end: 11.9 };
const V = () => new THREE.Vector3(), va = V(), vb = V(), vc = V(), vd = V(), seat = V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m0 = new THREE.Matrix4(), TR = 14;

export function createEzda({ scene, heightAt, vfx, ents, self, zmey, shake }) {
  let Q = 'medium', time = 0; const all = new Set(), cam = V(), few = () => Q === 'low' ? 0.35 : 1;
  const low = () => Q === 'low', cry = (n, g = 0.8, p = null) => { try { globalThis.__game?.audio?.play?.(n, p, { gain: g }); } catch { /* без звук */ } };
  const at = (b, p) => { const a = gord.H.at[gord.def.ix[b]]; return [p[0] - a[0], p[1] - a[1], p[2] - a[2]]; };
  // ---------- следи по върховете на крилете ----------
  const trailMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true });
  /** По три точки напречно: средата е плътна, краищата изчезват, затова следата е мека като дъх, а не линия. */
  function ribbon() { const g = new THREE.BufferGeometry(), n = TR * 6, I = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const c = new Float32Array(n * 4).fill(1); for (let i = 3; i < c.length; i += 4) c[i] = 0; g.setAttribute('color', new THREE.BufferAttribute(c, 4)); for (let w = 0; w < 2; w++) for (let i = 0; i < TR - 1; i++) { const a = (w * TR + i) * 3; for (const k of [a, a + 1]) I.push(k, k + 1, k + 3, k + 1, k + 4, k + 3); } g.setIndex(I); const m = new THREE.Mesh(g, trailMat); m.frustumCulled = false; m.visible = false; m.renderOrder = 4; scene.add(m); return { m, g, P: [[], []] }; }
  function trail(M, k) {
    const T = M.trail ||= ribbon(), pos = T.g.attributes.position, col = T.g.attributes.color, A = M.tip[0], B = M.tip[1], ix = B.x - A.x, iy = B.y - A.y, iz = B.z - A.z, il = Math.hypot(ix, iy, iz) || 1; let any = false;
    // точките се разпределят по разстояние, не по кадри: дължината е една и съща при всяка скорост; по-старото се завива навътре и нагоре
    const LEN = 5.5, pt = (L, t, w, u, v) => { let d = u * LEN, px = t.x, py = t.y, pz = t.z; for (const p of L) { const e = Math.hypot(p[0] - px, p[1] - py, p[2] - pz); if (d <= e && e > 1e-4) { const f = d / e; px += (p[0] - px) * f; py += (p[1] - py) * f; pz += (p[2] - pz) * f; d = 0; break; } d -= e; px = p[0]; py = p[1]; pz = p[2]; } const c = u * u * 1.15 * (w ? -1 : 1) / il, h = 0.55 * u * u * S(1.1 + u * 1.6); v.set(px + ix * c, py + iy * c + h, pz + iz * c); return d < 0.01; };
    for (let w = 0; w < 2; w++) { const L = T.P[w], t = M.tip[w], h = L[0]; if (h && Math.hypot(h[0] - t.x, h[1] - t.y, h[2] - t.z) > 9) L.length = 0; if (!L.length || Math.hypot(L[0][0] - t.x, L[0][1] - t.y, L[0][2] - t.z) > 0.42) { L.unshift([t.x, t.y, t.z]); if (L.length > TR + 2) L.pop(); }
      for (let i = 0; i < TR; i++) { const j = (w * TR + i) * 3, u = i / (TR - 1), ok = pt(L, t, w, u, vc); pt(L, t, w, u + 0.05, va); va.sub(vc); vb.copy(cam).sub(vc); va.cross(vb).normalize().multiplyScalar(0.03 + 0.15 * u); pos.setXYZ(j, vc.x + va.x, vc.y + va.y, vc.z + va.z); pos.setXYZ(j + 1, vc.x, vc.y, vc.z); pos.setXYZ(j + 2, vc.x - va.x, vc.y - va.y, vc.z - va.z); const a = ok ? k * 0.30 * sm(0, 0.18, u) * (1 - u) ** 1.4 : 0; if (a > 0.004) any = true; col.setW(j + 1, a); } }
    pos.needsUpdate = col.needsUpdate = true; T.m.visible = any;
  }
  const untrail = (M) => { if (M.trail) { scene.remove(M.trail.m); M.trail.g.dispose(); M.trail = null; } };

  /** Договорката е като при колесницата: tick, seat, frame, dispose. */
  function mount(o) {
    const g = o.g, mine = o.id === self(), was = zmey.pets.get(o.id), st = petState(0.3), L = { air: 0, open: 0, beat: 0, amp: 0, dive: 0, brake: 0, roll: 0, pitch: 0, sp: 0, t: 0, legs: 0, tail: 0, back: 0, bow: 0, squat: 0, run: 0 };
    const M = { o, L, st, h: null, lod: -1, on: 0, born: time, in: null, inAt: -9, mode: 'ground', psp: 0, look: 5 + R() * 5, lookS: 1, lookT: -1, joyT: -1, joyAt: -9, wig: 0, land: 9, up: 9, lean: 0, leanV: 0, slope: 0, tip: [V(), V()], root: V(), rot: new THREE.Euler(0, 0, 0, 'YXZ'), parva: null, off: null, side: 1, from: null, wake: 0, stroke: 0, K: rast(6, true) * ZK, late: time };
    const pet = petOf(o.e) || {}; M.tint = clamp(pet.c | 0, 0, 5); M.nakit = pet.o || null; zmey.hold(o.id, true); if (was && Math.hypot(was.x - g.position.x, was.z - g.position.z) < 8) M.from = { x: was.x, z: was.z, yaw: was.yaw };
    if (o.h) o.h.mesh.rotation.order = 'YXZ'; all.add(M);
    /** Построява или сменя нивото на детайл; преди това текстурите трябва да са тук. */
    function body(l) {
      if (!gord.live) { warmGord(low() ? [1, 2] : mine ? [1, 2, 0] : [1, 2], Q === 'medium'); if (M.h) unbody(); return false; } if (M.lod === l && M.h) return true;
      const mat = gotovoMaterial(M.tint, l, false, !l && Q === 'medium', gord), geo = yazdaGeo(l); if (!M.h) { M.h = makeSkinned(geo, gord.def, mat, 9, 0.9); M.h.mesh.rotation.order = 'YXZ'; M.h.mesh.receiveShadow = true; M.h.mesh.frustumCulled = false; M.h.mesh.scale.setScalar(M.K); g.add(M.h.mesh); } else { M.h.mesh.geometry = geo; M.h.mesh.material = mat; } M.lod = l; if (l < 2) dress(M.h, 6, M.nakit, mat, gord); if (M.h.extra) M.h.extra.visible = l < 2; return true;
    }
    function unbody() { if (!M.h) return; g.remove(M.h.mesh); M.h.dispose(); M.h = null; M.lod = -1; } M.unbody = unbody;
    /** От света към осите на героя. */
    const local = (x, y, z, v) => { const a = g.rotation.y, p = g.position, X = x - p.x, Z = z - p.z; return v.set(X * C(a) - Z * S(a), y - p.y, X * S(a) + Z * C(a)); }, world = (q, v) => { const a = g.rotation.y, p = g.position; return v.set(p.x + q.x * C(a) + q.z * S(a), p.y + q.y, p.z - q.x * S(a) + q.z * C(a)); }; M.world = world;

    function tick(dt) {
      const a = Math.min(dt, 0.1), p = g.position, D = M.parva, I = !D && M.in && time - M.inAt < 0.35 ? M.in : null, T = D ? D.t : 0; L.t += a;
      const nk = !D && !I && o.e.yz ? (state.ents.get(o.id)?.nk || o.e.nk) : null, mode = D ? (T > PARVA.leap ? 'air' : 'ground') : I?.mode || (o.e.yz === 2 ? nk?.[2] === 3 ? 'land' : 'air' : 'ground'), sp = D ? D.v : I?.sp ?? o.sp, fly = mode !== 'ground';
      if (fly !== (M.mode !== 'ground')) { if (fly) { M.up = 0; dust(M, 26); } else { M.land = 0; dust(M, 34); if (mine) shake(0.22); } } M.mode = mode; M.up += a; M.land += a;
      const gr = heightAt(p.x, p.z), hi = p.y + M.root.y - Math.max(gr, -1), pit = D ? D.pitch : I?.pitch ?? (fly ? nk?.[0] : 0) ?? (fly ? clamp(Math.atan2(o.vy, Math.max(7, sp)), -1.1, 0.8) : 0), rol = D ? 0 : clamp(I?.roll ?? nk?.[1] ?? (fly ? o.yawRate * 0.75 : 0), -0.95, 0.95), acc = (sp - M.psp) / Math.max(a, 1e-3); M.psp = sp;
      L.sp = damp(L.sp, sp, 8, a); L.pitch = damp(L.pitch, pit, 7, a); L.roll = damp(L.roll, rol, I ? 9 : 4, a); L.air = damp(L.air, fly ? 1 : 0, fly ? 6 : 7, a);
      M.acc = damp(M.acc || 0, clamp(acc, -30, 30), 3, a); L.dive = damp(L.dive, fly ? Math.max(sm(0.28, 0.75, -L.pitch), I?.dive || nk?.[2] === 2 ? 1 : 0) * sm(9, 16, sp) : 0, 4.5, a); L.brake = damp(L.brake, mode === 'land' ? 1 : fly ? sm(7, 16, -M.acc) * sm(-0.25, 0.1, L.pitch) * 0.8 : 0, 4, a);
      // мах: силата идва от издигането, малката скорост или копчето; започнатият мах се довършва
      const want = !fly ? 0 : clamp(Math.max(+I?.flap || 0, nk?.[2] === 1 ? 0.7 : 0, sm(0.04, 0.34, L.pitch) * 0.95, 0.85 * (1 - sm(8, 13, sp)), 1.1 * (1 - sm(0.7, 1.5, M.up)), 0.75 * L.brake, D ? 1 : 0) * (1 - L.dive), 0, 1.15); L.amp = damp(L.amp, want > 0.06 ? 0.30 + 0.62 * want : 0, want > 0.06 ? 5 : 2.4, a); const b0 = L.beat; if (L.amp > 0.02) L.beat = (L.beat + a * lerp(1.15, 1.75, clamp(want + 0.35 * L.brake, 0, 1.2))) % 1; else L.beat = damp(L.beat, 0.25, 2, a); if (I?.flap > 0.08 && I.faza != null) { const f = I.faza < 0.62 ? I.faza / 1.24 : 0.5 + (I.faza - 0.62) / 0.76; L.beat = (L.beat + (((f - L.beat + 1.5) % 1) - 0.5) * (1 - Math.exp(-13 * a)) + 1) % 1; } M.stroke = L.amp > 0.3 && b0 < 0.1 && L.beat >= 0.1 ? 1 : 0;
      L.open = damp(L.open, D ? sm(PARVA.wings, PARVA.wings + 0.7, T) : fly ? 1 : 0, fly ? 9 : 4.5, a); L.legs = damp(L.legs, fly ? Math.max(mode === 'land' ? 1 : 0, 0.8 * L.brake * (1 - sm(3, 7, hi)), 0.75 * (1 - sm(0.2, 0.7, M.up))) : 1, 6, a); L.tail = damp(L.tail, clamp(-(D ? 0 : o.yawRate) * 0.9, -1.4, 1.4), 2.6, a);
      // земя: ход, галоп, наклон на терена; скок и приклякане
      const gsp = fly ? 0 : L.sp; st.run = damp(st.run, sm(0.3, 5, gsp) * (gsp > 0.3 ? 1 : 0), 8, a); L.run = sm(4.5, 9, gsp) * (1 - L.air); st.phase = (st.phase + a * (gsp > 0.2 ? lerp(0.85 + gsp * 0.22, 1.15 + gsp * 0.10, sm(4, 9, gsp)) : 0)) % 1; st.fly = 0; st.calm = !fly && gsp < 0.4 ? 1 : 0; st.turn = damp(st.turn, fly ? 0 : clamp(o.yawRate * 0.3, -1, 1), 8, a); st.sit = D ? sm(PARVA.side, PARVA.lie, T) * (1 - sm(PARVA.on, PARVA.up, T)) : 0; st.sleep = 0; st.lookP = 0; st.lookY = fly || D ? 0 : clamp(o.yawRate * 0.4, -0.6, 0.6);
      L.squat = Math.max(M.land < 0.75 ? 0.95 * S(sm(0, 1, M.land / 0.75) ** 0.6 * Math.PI) : 0, D ? sm(PARVA.squat, PARVA.leap - 0.05, T) * (1 - sm(PARVA.leap, PARVA.leap + 0.2, T)) : 0);
      // живот: поглежда ездача, радва се на засилването
      if (!D) { if (M.lookT >= 0) { M.lookT += a; if (M.lookT > 2.1) { M.lookT = -1; M.look = 9 + R() * 12; } } else if (M.on > 0.99 && L.dive < 0.2 && Math.abs(L.roll) < 0.25 && L.brake < 0.2 && (M.look -= a) < 0) { M.lookT = 0; M.lookS = R() < 0.5 ? -1 : 1; } L.back = M.lookT >= 0 ? M.lookS * 0.92 * sm(0, 0.5, M.lookT) * (1 - sm(1.45, 2.1, M.lookT)) * (1 - L.dive) : L.back * Math.exp(-6 * a); }
      if (fly && L.sp > 27 && M.acc > 1.2 && time - M.joyAt > 14 && M.joyT < 0) { M.joyT = 0; M.joyAt = time; if (o.dist < 60) globalThis.__game?.audio?.zmeyche?.('radost', { x: p.x, y: p.y, z: p.z }); } if (M.joyT >= 0 && (M.joyT += a) > 1.7) M.joyT = -1; const jo = M.joyT >= 0 ? S(clamp(M.joyT / 1.7, 0, 1) * Math.PI) : 0; M.wig = jo * 0.20 * S(M.joyT * 9);
      if (D) parvaTick(D, a);
      // мястото: центърът на тялото остава над точката на героя, докато се накланя
      const slope = fly ? 0 : Math.atan2(heightAt(p.x + S(o.yawS) * 0.9, p.z + C(o.yawS) * 0.9) - heightAt(p.x - S(o.yawS) * 0.9, p.z - C(o.yawS) * 0.9), 1.8); M.slope = damp(M.slope, clamp(slope, -0.6, 0.6), 9, a);
      const come = M.from ? 1 - sm(0, 0.45, time - M.born) : 0; M.rot.set(-(L.pitch * 0.92 * L.air + M.slope * (1 - L.air)) - 0.16 * S(L.beat * TAU) * L.amp * 0.4 * L.air - 0.34 * L.brake * L.air, 0, -(L.roll + M.wig) * L.air); let y = L.air * 0.10; if (D) { local(D.x, D.y, D.z, M.root); M.rot.y = angd(D.yaw - g.rotation.y); y = 0; } else if (M.off) { const k = Math.exp(-2.2 * a), F = M.off; if (hi < 60 && !fly) F.y = 0; F.x *= k; F.y *= k; F.z *= k; F.yaw *= k; local(p.x + F.x, p.y + F.y, p.z + F.z, M.root); M.rot.y = F.yaw; if (Math.abs(F.x) + Math.abs(F.y) + Math.abs(F.z) < 0.02) M.off = null; } else if (come) { local(M.from.x, heightAt(M.from.x, M.from.z), M.from.z, M.root).multiplyScalar(come); M.rot.y = angd(M.from.yaw - g.rotation.y) * come; } else M.root.set(0, 0, 0);
      vc.set(0, 0.95 * L.air, 0); vd.copy(vc).applyEuler(M.rot); M.pos = (M.pos || V()).copy(M.root).add(vc).sub(vd); M.pos.y += y; if (!D) M.on = Math.min(1, M.on + a / 0.62);
      const near = low() ? 1 : 0; if (!body(o.dist < 14 && mine ? near : o.dist < 42 || mine ? 1 : 2)) { if (o.h) o.h.mesh.visible = time - M.late > 5; return; } if (o.h) o.h.mesh.visible = true;
      gotovoPose(M.h.pose, st, a); if (jo) { M.h.pose.addE(gord.def.ix.jaw, 0.34 * jo, 0, 0); } letiPose(M.h.pose, st, L); M.h.pose.solve(); M.h.mesh.position.copy(M.pos); M.h.mesh.rotation.copy(M.rot); M.h.flush();
      fx(M, a, hi, sp);
    }
    const dp = (b, q, v) => M.h.pose.point(gord.def.ix[b], q[0], q[1], q[2], v).multiplyScalar(M.K).applyQuaternion(q0).add(M.pos); // точка от змея в осите на героя
    function seatF(dt) {
      if (!M.h || !o.h) return; const m = o.h.mesh, P = o.h.pose, D = M.parva, k = D ? D.on : sm(0, 1, M.on), a = Math.min(dt, 0.1), sc = m.scale.x, s = M.side; q0.setFromEuler(M.rot); dp('chest', at('chest', SEDLO), seat);
      // тялото на героя: повече наклон напред при бързина и пикиране, назад при спирачка; гръбнакът пружинира на маха
      const bob = L.air * L.amp * C(L.beat * TAU - 0.35) * 0.10 + (1 - L.air) * st.run * 0.10 * S(st.phase * TAU * 2), fw = L.air * (0.16 + 0.24 * sm(14, 34, L.sp) + 0.42 * L.dive + 0.32 * Math.max(0, L.pitch) - 0.30 * L.brake) + (1 - L.air) * (0.05 + 0.24 * L.run) - 0.35 * L.squat * (M.land < 1 ? 1 : 0) * -0.5; M.leanV += ((fw - M.lean) * 70 - M.leanV * 13) * Math.min(a, 0.04); M.lean += M.leanV * Math.min(a, 0.04); const ln = M.lean + bob * 0.5;
      if (k > 0.02) {
        const w = k; for (const i of [HB.thighL, HB.thighR]) { const l = i === HB.thighL ? 1 : -1; blend(P, i, -1.02 + 0.10 * L.air - 0.16 * L.squat, l * 0.34, l * 0.54, w); blend(P, i + 1, 1.12 + 0.30 * L.air + 0.24 * L.dive, 0, 0, w); blend(P, i + 2, -0.10 + 0.38 * L.air, 0, 0, w); }
        blend(P, HB.hips, 0, 0, 0, w); P.addE(HB.hips, 0.10 * w + ln * 0.30 * w, 0, 0); blend(P, HB.spine, ln * 0.52 + 0.05, L.roll * 0.10, -L.roll * 0.14, w); blend(P, HB.chest, ln * 0.40 + 0.06 - bob * 0.4, L.roll * 0.14, -L.roll * 0.10, w); const hk = (D ? 0 : 1) * w; P.addE(HB.head, (-ln * 1.0 - 0.04) * w, L.roll * 0.38 * hk, L.roll * 0.30 * hk);
        const wd = L.air * sm(5, 18, L.sp) * w; if (wd > 0.01) { const t = L.t, c = Math.max(0.10, 1.20 - ln * 1.15); blend(P, HB.cape1, c + 0.07 * S(t * 9), L.roll * 0.10, 0.07 * S(t * 5.3) - L.roll * 0.12, wd); blend(P, HB.cape2, 0.10 + 0.15 * S(t * 9 - 1.4), 0, 0.05 * S(t * 5.3 - 1), wd); blend(P, HB.cape3, 0.06 + 0.24 * S(t * 9 - 2.8), 0, 0.07 * S(t * 5.3 - 2), wd); blend(P, HB.hair1, Math.max(0.05, 0.75 - ln * 0.4) + 0.08 * S(t * 11), 0, 0.06 * S(t * 7), wd); } }
      P.solve(); const H = P.w; va.set(H[12], H[13], H[14]).multiplyScalar(sc);
      q1.setFromEuler(m0e.set(M.rot.x * 0.94, M.rot.y, M.rot.z * 0.97)); { const bq = bodyTilt(M.h.pose); q1.multiply(q2.setFromAxisAngle(X1, bq * 0.8 * k)); } vb.copy(va).applyQuaternion(q1); vc.set(0, 0.085 * sc, 0).applyQuaternion(q1); const tx = seat.x + vc.x - vb.x, ty = seat.y + vc.y - vb.y, tz = seat.z + vc.z - vb.z;
      if (k < 1) { // пътят до гърба: от земята до хълбока, крак през гърба
        let gx = 0, gy = 0, gz = 0, yaw = 0, up = 0.55 * S(k * Math.PI); if (D) { local(D.hx, heightAt(D.hx, D.hz), D.hz, vd); gx = vd.x; gy = vd.y; gz = vd.z; yaw = angd(D.hyaw - g.rotation.y); } else { const f = M.from; if (f) up = 0.8 * S(k * Math.PI); }
        q2.setFromEuler(m0e.set(0, yaw, 0)); m.position.set(lerp(gx, tx, k), lerp(gy, ty, k) + up, lerp(gz, tz, k)); m.quaternion.copy(q2).slerp(q1, k); } else { m.position.set(tx, ty, tz); m.quaternion.copy(q1); }
      // ръцете: в покой за шипа пред седлото, при бързина ниско по шията; в първото качване дланта е на челото му
      const act = o.act || o.cast ? 0 : 1, lowk = L.air * clamp(L.dive + sm(24, 34, L.sp) * 0.7, 0, 1), toR = (v) => v.sub(m.position).applyQuaternion(q2.copy(m.quaternion).invert()).divideScalar(sc);
      if (k > 0.35) { const w = sm(0.35, 0.9, k) * act; for (const i of [0, 1]) { const l = i ? -1 : 1, one = M.one = damp(M.one || 0, !D && !L.dive && L.air < 0.5 && L.sp < 0.4 ? 1 : 0, 3, a / 2); const A = HVAT[0], B = HVAT[1]; dp('neck', at('neck', [l * lerp(A[0], B[0], lowk), lerp(A[1], B[1], lowk), lerp(A[2], B[2], lowk)]), va); if (one > 0.01 && !i) { vb.copy(seat).add(vc.set(0.30, 0.16, 0.16).applyQuaternion(m.quaternion)); va.lerp(vb, one * 0.9); } toR(va); armTo(P, i, va.x, va.y + 0.03, va.z - 0.05, l * 0.75, -0.65, -0.35, w); P.solve(); } }
      if (D && D.hand > 0.01) { P.solve(); dp('head', [0, 0.115, 0.300], va); toR(va); armTo(P, 1, va.x, va.y + 0.02, va.z - 0.03, -0.6, -0.8, 0, D.hand); }
      m.updateMatrix();
    }
    return { zmey: true, m: L, M, get afoot() { return !!M.parva && M.parva.on < 0.3; }, tick, seat: seatF,
      frame(alpha, shadow, blob) { if (!M.h) return; const m = M.h.mesh; m.castShadow = shadow || mine && !low(); if (M.h.extra) M.h.extra.castShadow = m.castShadow; M.h.fx[8] = Math.max(0.02, o.alpha); M.h.sk.dirty = true; if (!blob) return; world(M.pos, va); const gy = Math.max(heightAt(va.x, va.z), waterAt(va.x, va.z)), hi = va.y - gy; if (hi > 45) return; const k = clamp(1 - hi / 48, 0.2, 1), y = o.yawS + M.rot.y, s = S(y), c = C(y); for (const [u, w, r] of waterAt(va.x, va.z) > heightAt(va.x, va.z) ? [[0, 0, 1.5]] : [[0, 0, 0.75], [0, -1.1, 0.45], [0, 0.95, 0.4], [1.25 * L.open, -0.1, 0.8 * L.open], [-1.25 * L.open, -0.1, 0.8 * L.open]]) if (r > 0.15) { const X = va.x + u * c + w * s, Z = va.z - u * s + w * c; blob.add(X, Math.max(heightAt(X, Z), gy) + 0.06, Z, r * (1 + hi * 0.02) * k); } },
      dispose() { world(M.root, va); const x = va.x, z = va.z; all.delete(M); untrail(M); unbody(); zmey.hold(o.id, false); if (ents.has(o.id)) { zmey.place(o.id, M.parva ? x : x - C(o.yawS) * 1.5, M.parva ? z : z + S(o.yawS) * 1.5, o.yawS + M.rot.y); } if (o.h) { o.h.mesh.visible = true; o.h.mesh.position.set(0, 0, 0); o.h.mesh.rotation.set(0, 0, 0); } } };
  }
  const m0e = new THREE.Euler(0, 0, 0, 'YXZ'), X1 = new THREE.Vector3(1, 0, 0), bodyTilt = (P) => { const w = P.w; return Math.atan2(-w[16 + 9], w[16 + 5]) || 0; };
  /** Смесва кост към дадени ъгли. */
  const e0 = new THREE.Euler(0, 0, 0, 'YXZ'), b0 = new THREE.Quaternion(), b1 = new THREE.Quaternion(); function blend(P, i, x, y, z, w) { b0.fromArray(P.q, i * 4).slerp(b1.setFromEuler(e0.set(x, y, z)), w).toArray(P.q, i * 4); }

  // ---------- прах, пръски, трева ----------
  function dust(M, n) { M.world(M.root, va); const wet = waterAt(va.x, va.z) > heightAt(va.x, va.z), y = heightAt(va.x, va.z); for (let i = 0; i < n * few(); i++) { const a = R() * TAU, r = 0.5 + R() * 0.8; vfx.emit(va.x + S(a) * r, y + 0.12, va.z + C(a) * r, S(a) * (2 + R() * 2.5), 0.3 + R() * 0.8, C(a) * (2 + R() * 2.5), ...(wet ? [vfx.SP.drop, '#dff2f6', 0.10, 0.04] : i % 4 ? [vfx.SP.smoke, '#a8987a', 0.4, 1.5] : [vfx.SP.leaf, '#7c8a52', 0.12, 0.08]), 0.7 + R() * 0.5, { add: 0, a: 0.34, drag: 1.8 }); } }
  function fx(M, dt, hi, sp) {
    const { o, L } = M; if (o.dist > 90) { if (M.trail) M.trail.m.visible = false; return; } const P = M.h.pose, W = gord.H.at, D = gord.def.ix; q0.setFromEuler(M.rot); [['wcL', 1], ['wcR', -1]].forEach(([n, s], i) => { const w = W[D[n]]; M.world(P.point(D[n], s * 1.47 - w[0], 1.40 - w[1], -0.44 - w[2], va).multiplyScalar(M.K).applyQuaternion(q0).add(M.pos), M.tip[i]); });
    M.str = !low() && L.air > 0.5 ? clamp(sm(21, 31, sp) + 0.6 * sm(0.45, 0.8, Math.abs(L.roll)) * sm(12, 18, sp), 0, 1) * (o.dist < 60 ? 1 : 0) : 0;
    const p = o.g.position, sy = S(o.yawS), cy = C(o.yawS); if (L.air < 0.5) return; const wa = waterAt(p.x, p.z), gr = heightAt(p.x, p.z), wet = wa > gr, h = p.y - Math.max(wa, gr);
    if (M.stroke && h < 4) { const y = Math.max(wa, gr); for (let i = 0; i < 9 * few(); i++) { const a = R() * TAU; vfx.emit(p.x + S(a), y + 0.1, p.z + C(a), S(a) * 3, 0.4 + R(), C(a) * 3, ...(wet ? [vfx.SP.drop, '#e6f6fa', 0.09, 0.03] : [vfx.SP.smoke, '#a8987a', 0.35, 1.2]), 0.7, { add: 0, a: 0.28, drag: 1.5 }); } }
    if (h < 4.4 && sp > 7 && o.dist < 70) { const k = (1 - sm(1.8, 4.4, h)) * sm(7, 15, sp), y = Math.max(wa, gr); if (wet) for (let n = dt * 190 * k * few() + R(); n >= 1; n--) { const s = R() < 0.5 ? 1 : -1, u = s * (0.25 + R() * 0.5), b = R() * 1.6 - 0.4; vfx.emit(p.x + cy * u - sy * b, y + 0.05, p.z - sy * u - cy * b, cy * s * (1.4 + R() * 2.2) + sy * sp * 0.35, 1.3 + R() * 2.4 * k, -sy * s * (1.4 + R() * 2.2) + cy * sp * 0.35, ...(R() < 0.7 ? [vfx.SP.drop, '#f4fcff', 0.13, 0.05] : [vfx.SP.smoke, '#eef7fa', 0.45, 1.7]), 0.55 + R() * 0.35, { add: 0, a: 0.72, g: 7, drag: 0.6 }); } else if (R() < dt * 26 * k * few()) { const u = (R() - 0.5) * 3; vfx.emit(p.x + cy * u, y + 0.25, p.z - sy * u, sy * sp * 0.4 + cy * u, 0.9 + R(), cy * sp * 0.4 - sy * u, vfx.SP.leaf, '#8a9a52', 0.10, 0.07, 0.9, { add: 0, a: 0.8, g: 1.5, drag: 1 }); }
      if (wet) for (const t of M.tip) if (t.y - wa < 0.55 && R() < dt * 60 * few()) vfx.emit(t.x, wa + 0.04, t.z, sy * sp * 0.3, 1.2 + R() * 1.4, cy * sp * 0.3, vfx.SP.drop, '#f0fbff', 0.07, 0.03, 0.5, { add: 0, a: 0.6, g: 7 }); }
    if (M.joyT >= 0 && o.dist < 40 && R() < dt * 22 * few()) { M.world(P.point(D.head, 0, 0, 0.55, va).multiplyScalar(M.K).applyQuaternion(q0).add(M.pos), vb); vfx.emit(vb.x, vb.y, vb.z, sy * sp * 0.7 + R() - 0.5, R() * 0.8, cy * sp * 0.7 + R() - 0.5, vfx.SP.glow, R() < 0.5 ? '#ff9a30' : '#ffe08a', 0.09, 0.02, 0.6, {}); }
  }

  // ---------- първото качване ----------
  const LAT = 1.42;
  /** Накъде да излети: най-ниският терен напред. Всичко в сцената върви по тази посока. */
  function heading(x, z, yaw) { let best = [yaw, 1], bs = 1e9; const y = heightAt(x, z), hit = (X, Z, r) => { const c = colliderAt(X, Z, r); return c && !c.deck && (c.h ?? 3) > 0.5 ? 1 : 0; }; for (let i = 0; i < 16; i++) { const a = yaw + i * TAU / 16; let s = 0.15 * Math.abs(angd(a - yaw)); const P = (f, l) => [x + S(a) * f + C(a) * l, z + C(a) * f - S(a) * l]; for (const d of [-7, -4.5, -2, 3, 6, 10, 18, 30]) { const [X, Z] = P(d, 0), h = heightAt(X, Z) - y; s += (d < 0 ? Math.abs(h) * 1.2 : Math.max(0, h) + 0.02 * Math.abs(h)) + hit(X, Z, d < 12 ? 1.6 : 2.5) * (d < 12 ? 9 : 4); if (d < 7 && waterAt(X, Z) > y + h) s += 6; } for (const sd of [1, -1]) { let q = s; for (const [f, l, r] of [[0, LAT, 1.2], [1.6, LAT, 1.2], [-1.5, LAT, 1.2], [2, -1, 0.5], [-0.6, -2.4, 0.5], [3.2, -1.7, 0.5], [5.8, 0.4, 0.6]]) q += hit(...P(f, l * sd), r) * 6; if (q < bs) { bs = q; best = [a, sd]; } } } return best; }
  /** Готви сцената: героят стои, змеят идва от другата страна. Връща at(напред, встрани, височина) за камерата. */
  function parva(id = self()) {
    const o = ents.get(id); if (!o) return null; const p = o.g.position, [F, sd] = heading(p.x, p.z, o.yawS + Math.PI), x = p.x, z = p.z, y0 = heightAt(x, z), at3 = (f, s, h) => { s *= sd; const X = x + S(F) * f + C(F) * s, Z = z + C(F) * f - S(F) * s; return [X, Math.max(heightAt(X, Z), y0 - 3) + h, Z]; }, air = (f, s, h) => [x + S(F) * f + C(F) * s * sd, y0 + h, z + C(F) * f - S(F) * s * sd];
    if (!o.ch?.zmey) { o.e.yz ||= 1; ents_patch(id, { yz: o.e.yz }); } const M = o.ch?.M; if (!M) return null; M.from = null; M.off = null; M.on = 0; M.parva = { t: 0, F, sd, x, z, y: y0, hx: x, hz: z, hyaw: F + Math.PI, yaw: F, v: 0, pitch: 0, on: 0, hand: 0, x0: x, z0: z, y0, given: false }; path(M.parva); return { F, at: at3, air, rise: riseAt };
  }
  let ents_patch = () => {};
  const GU = 1.30, riseAt = (u) => { const w = Math.max(0, u - GU), v = u - w; return { f: 3 * v + 4.5 * v * v + 17.5 * w, h: 2.6 * v + 0.55 * v * v - 0.9 * Math.min(v, 0.35) + 3.6 * w }; }; // след GU полетът вече е на играча, а камерата очаква същата бързина
  function path(D) {
    const t = D.t, q = Math.min(1, t / PARVA.stop), s1 = lerp(-6.8, -1.78, q * (2 - q)), b = sm(PARVA.rise, PARVA.side, t), f0 = lerp(s1, 0.05, b), l0 = D.sd * LAT * sm(PARVA.rise + 0.05, PARVA.side - 0.25, t); const u = Math.max(0, t - PARVA.leap), r = riseAt(u), f = f0 + (u ? r.f : 0);
    const nx = D.x0 + S(D.F) * f + C(D.F) * l0, nz = D.z0 + C(D.F) * f - S(D.F) * l0, g = heightAt(nx, nz); D.x = nx; D.z = nz; D.y = u ? Math.max(D.y0 + r.h, g + Math.min(r.h, 1.5)) : g; D.yaw = D.F + D.sd * 0.62 * S(clamp((t - PARVA.rise) / (PARVA.side - PARVA.rise), 0, 1) * Math.PI) * (1 - 1.7 * sm(PARVA.rise + 0.5, PARVA.side, t)); D.v = u ? Math.min(17.5, 3 + 9 * u) : t < PARVA.stop ? 4.6 * (1 - t / PARVA.stop) : 1.9 * S(clamp((t - PARVA.rise) / (PARVA.side - PARVA.rise), 0, 1) * Math.PI); D.pitch = u ? 0.42 * sm(0, 0.4, u) * (1 - 0.45 * sm(1.4, 2.6, u)) : 0;
  }
  function parvaTick(D, dt) {
    const M = [...all].find((m) => m.parva === D), { L, st } = M, t = D.t; path(D);
    L.bow = 0.84 * sm(PARVA.bow, PARVA.touch, t) * (1 - sm(PARVA.rise - 0.35, PARVA.rise + 0.35, t)) + 0.30 * sm(PARVA.lie, PARVA.lie + 0.4, t) * (1 - sm(PARVA.on, PARVA.on + 0.5, t)); D.hand = sm(PARVA.bow + 0.25, PARVA.touch, t) * (1 - sm(PARVA.rise - 0.4, PARVA.rise, t));
    L.back = D.sd * -0.95 * sm(PARVA.side + 0.1, PARVA.lie, t) * (1 - sm(PARVA.on - 0.1, PARVA.on + 0.5, t)) + D.sd * 0.8 * sm(PARVA.up - 0.25, PARVA.up + 0.15, t) * (1 - sm(PARVA.squat - 0.45, PARVA.squat - 0.1, t)); st.sad = 0.55 * sm(PARVA.touch, PARVA.touch + 0.3, t) * (1 - sm(PARVA.rise - 0.5, PARVA.rise - 0.2, t)); if (st.sad > 0.4) st.blinkT = 0.17; // затваря очи под дланта му
    const go = sm(PARVA.lie + 0.1, PARVA.climb + 0.1, t); D.hx = D.x0 + D.sd * C(D.F) * 0.42 * go + S(D.F) * 0.16 * go; D.hz = D.z0 - D.sd * S(D.F) * 0.42 * go + C(D.F) * 0.16 * go; D.hyaw = D.F + Math.PI - D.sd * Math.PI / 2 * sm(PARVA.rise + 0.3, PARVA.lie, t); D.on = sm(PARVA.climb, PARVA.on, t); M.on = D.on; M.side = D.sd;
    const once = (n, w, f) => { if (t >= w && !D[n]) { D[n] = 1; f(); } }; once('a1', 0.15, () => cry('zmeitsa_mrr', 0.5)); once('a2', PARVA.touch, () => { cry('zm_mrr', 1); const [x, y, z] = [D.x0 - S(D.F) * 0.5, D.y0 + 0.95, D.z0 - C(D.F) * 0.5]; for (let i = 0; i < 26 * few(); i++) vfx.emit(x + (R() - 0.5) * 0.7, y + (R() - 0.5) * 0.4, z + (R() - 0.5) * 0.7, (R() - 0.5) * 0.35, 0.25 + R() * 0.45, (R() - 0.5) * 0.35, vfx.SP.glow, R() < 0.5 ? '#ffd070' : '#ff9a60', 0.06, 0.015, 1.4 + R(), { g: -0.15 }); }); once('a3', PARVA.lie + 0.15, () => cry('zm_pisuk', 0.8)); once('a4', PARVA.wings, () => cry('zmeitsa_krila', 0.7)); once('a5', PARVA.leap, () => { cry('zmeitsa_krila', 1); shake(0.35); }); once('a6', PARVA.leap + 0.9, () => cry('zm_radost', 1));
  }
  /** Сцената вика това на всеки кадър с часа си. */
  function parvaAt(t, give) { const M = ents.get(self())?.ch?.M, D = M?.parva; if (!D) return; D.t = t; if (t > PARVA.give && !D.given) { D.given = true; path(D); give?.({ x: D.x, y: D.y, z: D.z, yaw: D.yaw, pitch: D.pitch, sp: Math.max(17, D.v) }); }
    // истинското място догонва: щом полетът е поет, показаното се слива с него
    if (D.given && t > PARVA.give + 0.15) release(M); }
  function release(M) { const D = M.parva; if (!D) return; const p = M.o.g.position, up = p.y - heightAt(p.x, p.z) > 1.5; if (!up && D.t < PARVA.end) return; M.parva = null; M.on = 1; M.off = { x: D.x - p.x, y: D.y - p.y, z: D.z - p.z, yaw: angd(D.yaw - M.o.g.rotation.y) }; }
  /** Край или прескачане: героят вече е на гърба му. */
  function parvaEnd() { const M = ents.get(self())?.ch?.M; if (M?.parva) { M.parva = null; M.on = 1; M.off = null; M.L.bow = 0; } }

  return { mount, parva, parvaAt, parvaEnd, set patch(f) { ents_patch = f; },
    /** Състоянието от letiStep за този кадър. */
    leti(id, s) { const M = ents.get(id)?.ch?.M; if (M) { M.in = s; M.inAt = time; } },
    update(dt, cp, t) { time = t; cam.copy(cp); for (const M of all) { if (M.h && !low() && (M.str > 0.02 || M.trail?.m.visible) && M.o.dist < 70) trail(M, M.str || 0); else if (M.trail) M.trail.m.visible = false; } },
    setQuality(q) { if (q === Q) return; Q = q; for (const M of all) { M.unbody(); untrail(M); } },
    get stats() { let tris = 0, calls = 0; for (const M of all) if (M.h) { calls += 1 + (M.h.extra?.visible ? 1 : 0) + (M.trail?.m.visible ? 1 : 0); tris += M.h.mesh.geometry.index.count / 3; } return { count: all.size, calls, tris }; } };
}
