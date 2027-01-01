// „Последното яйце“: ромеите свалят змеицата, тя пада на поляната, дава яйцето и затваря очи (docs/ПОСЛЕДНОТО-ЯЙЦЕ.md).
// Часът се подава отвън (сцената в core/sceni.js); тук е само какво прави тялото ѝ, стрелите, огънят и земята.
import * as THREE from 'three';
import { BEASTS } from './models-dragon.js';
import { L, bodyMaterial } from './models-mat.js';
import { Geo } from './models-geo.js';
import { makeSkinned } from './models-rig.js';
import { buildEgg, eggDef, eggPose } from './models-zmeyche.js';
import { irisTex, lips } from './entities-mayka.js';
import { PADANE } from '../../../shared/nachalo.js';
const S = Math.sin, C = Math.cos, R = Math.random, TAU = Math.PI * 2, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const ZM = BEASTS.zmey, B = ZM.def.ix, K = 4.2, HK = 1.32, ER = 0.031 * HK, EYE = [0.0635 * HK, 0.028 * HK, 0.120 * HK];
/** Мигове в секунди: първите стрели стигат до нея, губи височина, удря земята, спира. */
export const PAD = { hit: 4.0, lose: 5.2, ground: 9.0, rest: 10.6, end: 14 };
/** Мигове в последния дъх: окото се отваря, крилото се вдига, муцуната побутва яйцето, окото се затваря. */
export const DAH = { eye: 0.8, wing: 2.6, nudge: 5.4, shut: 9.2, end: 12.5 };
/** Пътят ѝ: [сек, напред, встрани, височина] спрямо мястото на падане; напред е накъде гледа, като лежи. */
const WAY = [[0, -150, 40, 24], [2.0, -104, 30, 17], [4.0, -66, 16, 27], [5.2, -46, 6, 30], [6.8, -28, 0, 22], [8.2, -15, -1, 8], [9.0, -9, 0, 1.2], [9.7, -3, 0, 0.3], [10.6, 0, 0, 0]];
export const wayAt = (t) => { let i = 0; while (i < WAY.length - 2 && t > WAY[i + 1][0]) i++; const a = WAY[i], b = WAY[i + 1], h = b[0] - a[0], u = clamp((t - a[0]) / h, 0, 1), v = (n, j) => { const p = WAY[Math.max(0, n - 1)], q = WAY[Math.min(WAY.length - 1, n + 1)]; return (q[j] - p[j]) / (q[0] - p[0]); }, u2 = u * u, u3 = u2 * u; return [1, 2, 3].map((j) => (2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * h * v(i, j) + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * h * v(i + 1, j)); };
const Y = PADANE.yaw, place = (f, s) => [PADANE.x + S(Y) * f + C(Y) * s, PADANE.z + C(Y) * f - S(Y) * s];
/** Точка около нея: f напред, s вляво, h над земята. За камерата. */
export const padAt = (heightAt, f, s, h) => { const [x, z] = place(f, s); return [x, Math.max(0, heightAt(x, z)) + h, z]; };

export function createPadane({ scene, dragon, vfx, heightAt, shake, cry }) {
  let M = null, low = false; const v = new THREE.Vector3(), m4 = new THREE.Matrix4(), t4 = new THREE.Matrix4(), eu = new THREE.Euler(), g1 = (x, z) => Math.max(0, heightAt(x, z));
  let arrowGeo = null; const arrow = () => { if (!arrowGeo) { const q = new Geo(1); q.set('#8a6a40', L.wood); q.tube([[0, 0, -0.9], [0, 0, 0.5]], 0.026, { n: 5 }); q.set('#d83030', L.feather); for (let i = 0; i < 3; i++) { q.at(0, 0, 0, 0, 0, i * 2.09); q.sheet(1, 1, (u, w) => [0, u * 0.10 + 0.01, -0.9 + w * 0.3]); q.pop(); } arrowGeo = q.build(false); } const m = new THREE.Mesh(arrowGeo, bodyMaterial); m.castShadow = true; return m; };
  const lidMat = new THREE.MeshStandardMaterial({ color: '#5a1820', roughness: 0.65 }), lidGeo = new THREE.SphereGeometry(ER * 1.14, 22, 12, 0, TAU, 0, Math.PI * 0.52);
  const iris = irisTex(), ballGeo = new THREE.SphereGeometry(ER, 24, 16), ballMat = new THREE.MeshStandardMaterial({ map: iris, emissiveMap: iris, emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.12 }), qp = new THREE.Quaternion(), qw = new THREE.Quaternion(), s1 = new THREE.Vector3(), p1 = new THREE.Vector3(); iris.mood(1);
  /** Главата гледа точно натам (спрямо тялото), каквото и да прави шията: pitch надолу, yaw наляво. k: колко е нейно. */
  function aim(P, pitch, yaw, roll, k) { P.solve(); m4.fromArray(P.w, B.n05 * 16).decompose(p1, qp, s1); qw.setFromEuler(eu.set(pitch, yaw, roll, 'YXZ')); qp.invert().multiply(qw); const o = B.h0 * 4; qw.set(P.q[o], P.q[o + 1], P.q[o + 2], P.q[o + 3]).slerp(qp, k); P.setQ(B.h0, qw.x, qw.y, qw.z, qw.w); }
  const world = (bone, x, y, z, out = v) => { M.d.h.pose.point(bone, x, y, z, out); return out.multiplyScalar(K).applyEuler(M.d.m.rotation).add(M.d.m.position); };
  function make() {
    const d = dragon(scene, K); d.m.castShadow = true; const lids = [1, -1].map((s) => { const l = new THREE.Mesh(lidGeo, lidMat); l.s = s; l.matrixAutoUpdate = false; l.frustumCulled = false; d.m.add(l); const b = l.ball = new THREE.Mesh(ballGeo, ballMat); b.matrixAutoUpdate = false; b.frustumCulled = false; d.m.add(b); return l; });
    const geo = buildEgg(0, low ? 0.55 : 1).build(), egg = makeSkinned(geo, eggDef, bodyMaterial, 6, 0.7); egg.mesh.scale.setScalar(0.34); egg.mesh.visible = false; egg.mesh.castShadow = true; scene.add(egg.mesh);
    M = { d, lip: lips(d.m), lids, geo, egg, stuck: [], shots: [], n: 0, t: -1, hitN: 0, down: false, cries: 0, still: 0, last: 0 };
  }
  function drop() { if (!M) return; for (const a of [...M.stuck, ...M.shots]) a.m.removeFromParent(); M.egg.mesh.removeFromParent(); M.egg.dispose(); M.geo.dispose(); M.lip.free(); M.d.drop(); M = null; }
  const puff = (x, y, z, k, dx = 0, dz = 0) => { for (let i = 0; i < k * (low ? 0.4 : 1); i++) { const a = R() * TAU, q = 3 + R() * 7; vfx.emit(x + S(a) * R() * 4, y + 0.2 + R(), z + C(a) * R() * 4, S(a) * q + dx, 1 + R() * 4, C(a) * q + dz, vfx.SP.smoke, R() < 0.5 ? '#8a7658' : '#6b5a42', 1.2, 4.6, 1.6 + R() * 1.4, { add: 0, a: 0.5, drag: 1.4 }); if (R() < 0.35) vfx.emit(x, y + 0.5, z, S(a) * q * 1.3, 4 + R() * 7, C(a) * q * 1.3, vfx.SP.rock, '#5a4a34', 0.22, 0.14, 1.5, { add: 0, g: 13 }); } };
  /** Тялото. lie 0 лети, 1 лежи; life 1..0; open: окото; wing: вдигнатото крило над яйцето; near: главата се навежда към него. */
  function body(dt, { lie, life, open, wing, near, flap, roar, hurt }) {
    const { d } = M, P = d.h.pose, st = d.st; st.t += dt * lerp(0.45, 1, 1 - lie) * lerp(0.15, 1, life); st.alert = lie < 0.5; st.flap = flap; st.roar = roar; st.dead = 0; P.reset(); ZM.pose(P, st); const br = S(st.brP || 0) * life;
    if (lie < 1) { const w = 1 - lie; for (const n of ['uFL', 'uFR', 'uRL', 'uRR']) P.addE(B[n], (n[1] === 'R' ? 1.15 : 0.95) * w, 0, 0); for (const n of ['fFL', 'fFR', 'fRL', 'fRR']) P.addE(B[n], (n[1] === 'R' ? 0.5 : -0.9) * w, 0, 0); }
    const up = open * (1 - near) * 0.07; if (lie > 0) {
      P.t[1] = lerp(P.t[1], 0.285 + 0.006 * br, lie); // коремът лежи на тревата
      for (const n of ['uFL', 'uFR']) P.addE(B[n], -1.15 * lie, 0, (n[2] === 'L' ? 1 : -1) * 0.35 * lie); for (const n of ['uRL', 'uRR']) P.addE(B[n], 0.95 * lie, 0, (n[2] === 'L' ? 1 : -1) * 0.4 * lie); for (const n of ['fFL', 'fFR']) P.addE(B[n], 1.15 * lie, 0, 0); for (const n of ['fRL', 'fRR']) P.addE(B[n], -0.9 * lie, 0, 0);
      const kn = [1.0, 0.33, 0.15, 0.02, -0.20, -0.42]; for (let i = 0; i < 6; i++) P.setE(B['n0' + i], lerp(0, kn[i] - up * (i < 3 ? 1.4 : -1) + 0.008 * br, lie), lerp(0, 0.17 + 0.05 * near, lie), 0);
      P.setE(B.h0, 0.1, 0, 0); P.setE(B.j0, lerp(0.05, -0.045, lie) + 0.02 * Math.max(0, br) + roar * 0.6, 0, 0);
      for (let i = 0; i < 8; i++) if (B['t' + i] !== undefined) P.setE(B['t' + i], lerp(0, i < 2 ? 0.16 : -0.02, lie), (0.13 + 0.015 * S(st.t - i * 0.6) * life) * lie, 0);
      P.addE(B.waR, 0, 0.45 * lie, -0.55 * lie); P.addE(B.wbR, 0, -0.7 * lie, 0.34 * lie); P.addE(B.wcR, 0, 0.9 * lie, 0); // дясното е счупено и проснато
      P.addE(B.waL, 0, -0.35 * wing, (0.62 * wing - 0.34 * (1 - wing)) * lie); P.addE(B.wbL, 0, -0.55 * wing, 0.10 * wing); P.addE(B.wcL, 0, 1.15 * wing, 0);
    }
    if (hurt) { P.addE(B.chest, 0.12 * hurt * S(st.t * 31), 0, 0.10 * hurt * S(st.t * 27)); P.addE(B.waR, 0, 0, -0.75 * hurt); }
    if (lie > 0) aim(P, 0.10 - 0.16 * up / 0.07 + 0.16 * near + 0.01 * br, 0.34 + 0.14 * up / 0.07 + 0.10 * near, 0.10 * (1 - open) * lie, lie); M.lip.set(lie);
    P.solve(); d.h.fx[9] = lerp(0.05, 1.5, life) * lerp(1, 0.6 + 0.35 * br, lie); d.h.flush();
    for (const l of M.lids) { m4.fromArray(P.w, B.h0 * 16).multiply(t4.makeTranslation(l.s * EYE[0], EYE[1], EYE[2])); l.ball.matrix.copy(m4).multiply(t4.makeRotationFromEuler(eu.set(-0.30, l.s * 1.25, 0, 'YXZ'))); l.ball.matrixWorldNeedsUpdate = true; l.matrix.copy(m4).multiply(t4.makeRotationFromEuler(eu.set(Math.PI / 2 - 0.5 - 1.6 * open, l.s * 1.05, 0, 'YXZ'))); l.matrixWorldNeedsUpdate = true; }
  }
  /** Залп от земята: стрелата лети към мястото, където тя ще бъде, и се забива или пропуска. */
  function shoot(t, i) { const dur = 0.85 + R() * 0.35, [f, s, h] = wayAt(t + dur), [tx, tz] = place(f, s), miss = i % 3 === 0, o = 5 + R() * 9, a = R() * TAU, [sx, sz] = place(-64 + R() * 46, 50 + R() * 12); const m = arrow(); scene.add(m); M.shots.push({ m, t0: t, dur, from: [sx, g1(sx, sz) + 1.6, sz], to: [tx + (miss ? S(a) * o : (R() - 0.5) * 2.4), PADANE_Y() + h + (miss ? R() * 9 : (R() - 0.5) * 1.6), tz + (miss ? C(a) * o : (R() - 0.5) * 2.4)], miss }); }
  const PADANE_Y = () => g1(PADANE.x, PADANE.z);
  function shotsTick(t, dt) {
    for (const q of [...M.shots]) { const u = (t - q.t0) / q.dur; if (u > (q.miss ? 1.9 : 1)) { q.m.removeFromParent(); M.shots.splice(M.shots.indexOf(q), 1); if (!q.miss) hit(q); continue; }
      const at = (w) => [0, 1, 2].map((j) => lerp(q.from[j], q.to[j], w) + (j === 1 ? S(Math.min(w, 2) * Math.PI) * 5 : 0)), p = at(u), n = at(u + 0.02); q.m.position.set(...p); q.m.lookAt(...n); q.m.scale.setScalar(1.5);
      for (let i = dt * 90 * (low ? 0.4 : 1) + R(); i >= 1; i--) vfx.emit(...at(u - R() * 0.03), (R() - 0.5), 0.4 + R(), (R() - 0.5), vfx.SP.flame, R() < 0.5 ? '#ff7a24' : '#ffc060', 0.62, 0.12, 0.34 + R() * 0.25, { a: 0.9 }); }
  }
  const SPOT = [['chest', 0.16, 0.06, 0.05], ['waL', 0.22, 0.02, 0.0], ['rear', -0.12, 0.10, -0.06], ['waR', -0.30, 0.02, 0.02], ['chest', -0.15, 0.10, -0.1], ['n01', 0.07, 0.03, 0.02], ['rear', 0.15, 0.05, 0.08], ['wbR', -0.2, 0.01, 0], ['wbL', 0.18, 0.01, 0]];
  function hit(q) { const s = SPOT[M.hitN++ % SPOT.length]; if (B[s[0]] !== undefined && M.stuck.length < SPOT.length) { const m = arrow(); M.stuck.push({ m, s, rx: 0.9 + R() * 0.7, ry: R() * TAU }); scene.add(m); } M.hurt = 1; for (let i = 0; i < 14; i++) vfx.emit(...q.to, (R() - 0.5) * 9, R() * 5, (R() - 0.5) * 9, vfx.SP.flame, '#ffb050', 0.5, 0.1, 0.5 + R() * 0.3, { g: 6 }); }
  function stuckTick(dt, burn) { for (const a of M.stuck) { world(B[a.s[0]], a.s[1], a.s[2], a.s[3], a.m.position); a.m.rotation.set(a.rx, a.ry + M.d.m.rotation.y, 0, 'YXZ'); a.m.scale.setScalar(1.25); if (burn > 0 && R() < dt * 40 * burn) vfx.emit(a.m.position.x, a.m.position.y + 0.3, a.m.position.z, 0, 0.8, 0, vfx.SP.flame, '#ff8a30', 0.45 * burn, 0.1, 0.5, { a: 0.85 }); } }
  /** Падането в миг t (0..PAD.end). */
  function fall(t, dt) {
    if (!M) make(); if (t < M.t) { drop(); make(); } M.t = t; const [f, s, h] = wayAt(t), n = wayAt(t + 0.1), [x, z] = place(f, s), [nx, nz] = place(n[0], n[1]), m = M.d.m, lie = sm(PAD.ground - 0.25, PAD.ground + 0.9, t), y = lerp(PADANE_Y(), g1(x, z), lie), hv = Math.hypot(nx - x, nz - z), lost = sm(PAD.lose - 0.4, PAD.lose + 1.4, t) * (1 - lie);
    M.hurt = Math.max(0, (M.hurt || 0) - dt * 2.2); const yaw = hv > 0.02 && t < PAD.rest - 0.5 ? Math.atan2(nx - x, nz - z) : Y; m.position.set(x, y + h - 0.6 * (1 - lie), z); m.rotation.set(t < PAD.ground ? -Math.atan2(n[2] - h, Math.max(0.3, hv)) * 0.7 : -0.05 * (1 - lie), t > PAD.ground ? lerp(yaw, Y, lie) : yaw, lost * (0.55 * S((t - PAD.lose) * 2.3) - 0.35) + 0.10 * lie);
    const roar = t < PAD.hit ? 0 : t < PAD.lose + 1.2 ? sm(PAD.hit, PAD.hit + 0.3, t) : 0.5 * (1 - lie); body(dt, { lie, life: lerp(1, 0.55, lie), open: 1 - sm(PAD.rest, PAD.rest + 1.4, t), wing: 0, near: 0, flap: (1 - 0.55 * lost) * (1 - lie), roar, hurt: M.hurt * (1 - lie) });
    while (t > 2.7 && t < 6.6 && M.n < (t - 2.7) * 9) shoot(t, M.n++); shotsTick(t, dt); stuckTick(dt, 1 - 0.7 * lie);
    if (t > PAD.hit && t < PAD.ground) for (let i = dt * 46 * (low ? 0.4 : 1) * sm(PAD.hit, PAD.lose + 0.6, t) + R(); i >= 1; i--) { world(R() < 0.5 ? B.waR : B.rear, (R() - 0.5) * 0.3, 0.05, (R() - 0.5) * 0.2); vfx.emit(v.x, v.y, v.z, (R() - 0.5) * 2, 1, (R() - 0.5) * 2, vfx.SP.smoke, '#3a302a', 0.9, 3.4, 2.4, { add: 0, a: 0.42, drag: 0.6 }); if (R() < 0.6) vfx.emit(v.x, v.y, v.z, 0, 1.2, 0, vfx.SP.flame, '#ff8430', 1.0, 0.2, 0.6, { a: 0.9 }); }
    if (!M.cries && t > PAD.hit) { M.cries = 1; cry('zmeitsa_rev'); } if (t > PAD.hit && t < PAD.lose + 0.4) shake(0.15);
    if (!M.down && t >= PAD.ground) { M.down = true; puff(x, y, z, 130, S(Y) * 5, C(Y) * 5); shake(1); cry('zmeitsa_mrr'); } if (M.down && t < PAD.rest) { puff(x, y, z, dt * 90, S(Y) * 4, C(Y) * 4); shake(0.5 * (1 - (t - PAD.ground) / 1.6)); }
  }
  /** Лежи и чака героя (между сцените). */
  function lie(dt, life = 0.55, open = 0) { if (!M) make(); M.still += dt; M.d.m.position.set(PADANE.x, PADANE_Y(), PADANE.z); M.d.m.rotation.set(0, Y, 0.10); if (!M.stuck.length) for (let i = 0; i < 7; i++) hit({ to: [PADANE.x, PADANE_Y() - 20, PADANE.z] }); body(dt, { lie: 1, life, open, wing: 0, near: 0, flap: 0, roar: 0, hurt: 0 }); stuckTick(dt, 0.25 * life); }
  /** Къде е яйцето: под лявото ѝ крило, после пред муцуната. */
  const EGG0 = [5.0, 3.7], EGG1 = [7.7, 4.5];
  /** Последният дъх в миг t (0..DAH.end). */
  function breath(t, dt) {
    lie(0); M.t = -1; const open = sm(DAH.eye, DAH.eye + 1.6, t) * (1 - sm(DAH.shut, DAH.shut + 1.5, t)) * (1 - 0.9 * Math.exp(-(((t - 4.4) * 7) ** 2))), wing = sm(DAH.wing, DAH.wing + 1.5, t) * (1 - sm(DAH.shut + 0.2, DAH.shut + 2, t)), near = sm(DAH.nudge - 0.9, DAH.nudge, t) * (1 - 0.45 * sm(DAH.nudge + 0.8, DAH.nudge + 2, t)), life = lerp(0.55, 0, sm(DAH.shut, DAH.shut + 1.8, t));
    body(dt, { lie: 1, life, open, wing, near, flap: 0, roar: 0.10 * sm(DAH.nudge - 1, DAH.nudge, t) * (1 - sm(DAH.nudge, DAH.nudge + 1, t)), hurt: 0 }); stuckTick(dt, 0.25 * life);
    const k = sm(DAH.nudge, DAH.nudge + 1.1, t), [x, z] = place(lerp(EGG0[0], EGG1[0], k), lerp(EGG0[1], EGG1[1], k)), e = M.egg; e.mesh.visible = true; e.mesh.position.set(x, g1(x, z) - 0.02, z); e.mesh.rotation.set(0.5 * S(k * Math.PI), Y + k * 2.4, 0.35 * S(k * TAU)); const beat = 0.5 + 0.5 * S(t * 4.2); e.fx[9] = eggPose(e.pose, { t, warm: 0.5 + 0.5 * beat, wobble: 0.3 * k }); e.pose.solve(); e.flush();
    if (R() < dt * 8) vfx.emit(x, g1(x, z) + 0.45, z, 0, 0.2, 0, vfx.SP.glow, '#ffc070', 1.6, 1.9, 0.5, { a: 0.10 + 0.10 * beat });
    if (t > DAH.shut + 0.9 && R() < dt * 26) { world(B.chest, (R() - 0.5) * 0.4, 0.1, (R() - 0.5) * 0.5); vfx.emit(v.x, v.y, v.z, (R() - 0.5) * 0.4, 0.9 + R() * 0.8, (R() - 0.5) * 0.4, vfx.SP.glow, R() < 0.5 ? '#ffd890' : '#ff9a50', 0.12, 0.03, 3.2, {}); } // огънят ѝ си отива нагоре
  }
  return { fall, lie, breath, drop, setQuality(q) { low = q === 'low'; }, get on() { return !!M; }, eye(out, s = 1) { return M && world(B.h0, s * EYE[0], EYE[1], EYE[2], out); } };
}
