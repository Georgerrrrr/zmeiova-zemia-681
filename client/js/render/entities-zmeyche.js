// Змейчетата край героите: следване, настроение и рисуване. Всички от един цвят и едно ниво на детайл са един draw call.
// Мястото им се смята само тук; сървърът знае само чие е, как се казва и какъв цвят е (o.e.zm, а за своя герой o.e.zmeyche).
import * as THREE from 'three';
import { flockMaterial, flockDepth, FLOCK_BONES } from './models-mat.js';
import { Pose, makeSkinned } from './models-rig.js';
import { zmeycheDef as D, buildZmeyche, zmeychePose, petState, ZK } from './models-zmeyche.js';
import { buildZmeycheHD, zmeycheMaterial } from './models-zmeyche-hd.js';
import { gotovo, loadGotovo, gotovoGeo, gotovoMaterial, gotovoPose, dropGotovo } from './models-zmeyche-gotovo.js';
import { waterAt } from '../../../shared/world.js';

const S = Math.sin, C = Math.cos, TAU = Math.PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), angd = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const MAX = 40, STRIDE = FLOCK_BONES * 16, I4 = new THREE.Matrix4();
/** Качество: [свое отблизо, чуждо отблизо, далеч]. */
const LODQ = { low: [0.5, 0.3, 0.2], medium: [0.75, 0.5, 0.25], high: [1, 0.6, 0.3], ultra: [1.2, 0.8, 0.5] };

/** Екземпляри с кости: InstancedMesh за местата, а костите на всеки са ред в текстурата. */
class Flock extends THREE.InstancedMesh {
  constructor(geo, n, mat = flockMaterial, def = D) {
    super(geo, mat, n); this.def = def; const h = Math.ceil(n), data = new Float32Array(STRIDE * h), t = new THREE.DataTexture(data, FLOCK_BONES * 4, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true;
    this.isSkinnedMesh = true; this.bindMode = 'detached'; this.bindMatrix = I4; this.bindMatrixInverse = I4; this.skeleton = { boneTexture: t, boneMatrices: data, bones: [], update() {} }; this.customDepthMaterial = flockDepth; this.frustumCulled = false; this.receiveShadow = true; this.count = 0; this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  raycast() {}
  /** Записва позата P на ред i. */
  put(i, P, x, y, z, yaw, k, alpha) {
    const c = C(yaw) * k, s = S(yaw) * k, m = this.instanceMatrix.array, a = i * 16; m[a] = c; m[a + 1] = 0; m[a + 2] = -s; m[a + 3] = 0; m[a + 4] = 0; m[a + 5] = k; m[a + 6] = 0; m[a + 7] = 0; m[a + 8] = s; m[a + 9] = 0; m[a + 10] = c; m[a + 11] = 0; m[a + 12] = x; m[a + 13] = y; m[a + 14] = z; m[a + 15] = 1;
    const B = this.skeleton.boneMatrices, W = P.w, D = this.def, V = D.inv, f = i * STRIDE; for (let j = 0; j < 16; j++) B[f + j] = 0; B[f + 8] = alpha; B[f + 9] = 1; B[f + 15] = 1;
    for (let b = 0; b < D.n; b++) { const o = b * 16, r = f + o + 16; for (let q = 0; q < 16; q += 4) { const X = V[o + q], Y = V[o + q + 1], Z = V[o + q + 2], e = q === 12 ? 1 : 0; B[r + q] = W[o] * X + W[o + 4] * Y + W[o + 8] * Z + W[o + 12] * e; B[r + q + 1] = W[o + 1] * X + W[o + 5] * Y + W[o + 9] * Z + W[o + 13] * e; B[r + q + 2] = W[o + 2] * X + W[o + 6] * Y + W[o + 10] * Z + W[o + 14] * e; B[r + q + 3] = e; } }
  }
  free() { this.skeleton.boneTexture.dispose(); if (this.def === D) this.geometry.dispose(); this.dispose(); }
}

export const petOf = (e) => e.zm ? { c: e.zm.c | 0, n: e.zm.n || '' } : e.zmeyche && !e.zmeyche.hide ? { c: e.zmeyche.tint | 0, n: e.zmeyche.name || '' } : null;

export function createZmeycheta({ scene, heightAt, vfx, ents, self }) {
  let hero = null; const pets = new Map(), flocks = new Map(), hold = new Set(), draw = []; let Q = 'medium';
  // готовият модел идва от файл; докато се чете, змейчетата още не са на екрана, а ако го няма, остава обикновеното
  let mode = 0; loadGotovo().then((g) => { mode = g ? 2 : 1; for (const q of pets.values()) q.P = newPose(); }); const newPose = () => new Pose(mode === 2 ? gotovo.def : D), poseOf = (P, st, dt) => (mode === 2 ? gotovoPose : zmeychePose)(P, st, dt);
  const flock = (tint, lod) => { const k = tint * 3 + lod; let f = flocks.get(k); if (!f) { if (mode === 2) { const l = Math.max(1, lod), g = gotovoGeo(l); g.setDrawRange(0, g.userData.shell); f = new Flock(g, lod ? MAX : 2, gotovoMaterial(tint, l, true), gotovo.def); } else f = new Flock(buildZmeyche(tint, LODQ[Q][lod]).build(), lod ? MAX : 2); f.lod = lod; f.i = 0; flocks.set(k, f); scene.add(f); } return f; };
  /** Собственото отблизо: отделен подробен модел. Строи се веднъж, в свободен миг; дотогава стои обикновеното. */
  const fine = () => Q === 'high' || Q === 'ultra' || Q === 'medium', idle = globalThis.requestIdleCallback || ((f) => setTimeout(f, 60)); let want = -1;
  function heroOf(tint) { if (!fine()) return null; if (hero?.tint === tint) return hero; if (want !== tint) { want = tint; idle(() => { if (want !== tint || !fine()) return; try { const nov = mode === 2, g = nov ? gotovoGeo(0) : buildZmeycheHD(tint), h = nov ? makeSkinned(g, gotovo.def, gotovoMaterial(tint, 0, false, Q === 'medium'), 2.2, 0.8) : makeSkinned(g, D, zmeycheMaterial(tint), 2.2, 0.8); if (hero) dropHero(); h.mesh.scale.setScalar(ZK); h.mesh.receiveShadow = true; h.mesh.visible = false; hero = { tint, h, g, nov }; scene.add(h.mesh); } catch (e) { console.error('Змейче', e); } }); } return null; }
  function dropHero() { if (!hero) return; scene.remove(hero.h.mesh); hero.h.dispose(); if (!hero.nov) hero.g.dispose(); hero = null; }
  const drop = () => { dropHero(); want = -1; for (const f of flocks.values()) { scene.remove(f); f.free(); } flocks.clear(); if (mode === 2) dropGotovo(); };
  const ground = (x, z) => heightAt(x, z), wetAt = (x, z, g) => waterAt(x, z) > g + 0.22;
  const from = new Map();
  function make(o) { const F = from.get(o.id); if (F) { from.delete(o.id); return { x: F.x, y: ground(F.x, F.z), z: F.z, yaw: F.yaw, v: 0, idle: 0, joy: 1.5, side: 1, st: petState(0.4), P: newPose(), acc: 9, moving: false, wake: 0 }; } const seed = Math.abs(S(String(o.id).length * 7.3 + (o.seed || 0) * 3.1)), a = o.yawS + 1.9, p = o.g.position, x = p.x + S(a) * 1.1, z = p.z + C(a) * 1.1; return { x, y: ground(x, z), z, yaw: o.yawS, v: 0, idle: 0, joy: 0, side: seed > 0.5 ? 1 : -1, st: petState(seed), P: newPose(), acc: 9, moving: false, wake: 0 }; }
  /** Мозъкът: къде иска да бъде и какво му е. */
  function think(o, q, dt, time) {
    const p = o.g.position, st = q.st, dead = o.anim === 'dead', sp = o.sp, fast = o.mounted || o.e.polet || sp > 8.4; q.idle = sp > 0.4 || o.combatT > 0 || o.act && !o.act.c?.loop || o.cast ? 0 : q.idle + dt; q.joy = Math.max(0, q.joy - dt);
    const fight = o.combatT > 0.5 && !dead, wait = o.anim === 'sit' ? 14 : 50, sleep = !dead && q.idle > wait && q.joy <= 0 && q.scene == null, yh = o.yawS;
    // тичат: отстрани и малко назад; бой: зад гърба; иначе стои, където е, докато героят не се отдалечи
    const side = q.side * (fight ? 0.7 : fast ? 1.5 : 1.05), back = fight ? 1.9 : 0.55, tx = p.x + C(yh) * side - S(yh) * back, tz = p.z - S(yh) * side - C(yh) * back; let dx = tx - q.x, dz = tz - q.z, d = Math.hypot(dx, dz); const dh = Math.hypot(p.x - q.x, p.z - q.z);
    if (dh > 26 || Math.abs(p.y - q.y) > 30) { q.x = tx; q.z = tz; q.y = ground(tx, tz); q.v = 0; d = 0; q.pop = 1; }
    q.moving = q.moving ? d > 0.30 : sp > 0.6 ? d > 0.75 : d > 2.3 || dh < 0.45 || fight && d > 1.2;
    const want = q.moving && !dead ? clamp(d * 3.1, 0.7, Math.max(6.8, sp * 1.35 + 2)) : 0; q.v = damp(q.v, want * (1 - st.sleep), want > q.v ? 7 : 11, dt); if (q.v > 0.02 && d > 1e-3) { const k = Math.min(1, q.v * dt / d); q.x += dx * k; q.z += dz * k; }
    // накъде гледа: по пътя си, а щом спре, към героя
    const mv = q.v > 0.5, ty = mv ? Math.atan2(dx, dz) : fight ? yh : Math.atan2(p.x - q.x, p.z - q.z), da = angd(ty - q.yaw), rate = mv ? 11 : Math.abs(da) > 0.9 || st.turning ? 3.6 : 0; st.turning = !mv && Math.abs(da) > 0.25 && (st.turning || Math.abs(da) > 0.9); const tn = clamp(da * rate, -7, 7) * (1 - st.sleep); q.yaw += tn * dt; st.turn = damp(st.turn, clamp(tn * 0.3, -1, 1), 8, dt);
    const g = ground(q.x, q.z), wet = wetAt(q.x, q.z, g), high = p.y - ground(p.x, p.z) > 0.7, up = high || wet || (fast && q.v > 7.5), base = high ? p.y + 0.35 : wet ? Math.max(waterAt(q.x, q.z), g) + 0.45 : g + 0.75; st.fly = damp(st.fly, up ? 1 : 0, up ? 6 : 4, dt); const yy = up ? base : lerp3(g, q.y, st.fly); q.y = up ? damp(q.y, yy, 6, dt) : Math.max(g, damp(q.y, g, st.fly > 0.1 ? 5 : 22, dt));
    st.run = damp(st.run, clamp(q.v / 2.6, 0, 1), 10, dt); const step = st.turning && !mv ? 1.6 : 0; st.phase = (st.phase + dt * Math.min(6.2, q.v > 0.15 ? 1.5 + q.v * 0.8 : step)) % 1; if (step) st.run = Math.max(st.run, 0.28);
    const joy = q.joy > 0 && !fight && !dead; st.joy = damp(st.joy, joy ? 1 : 0, 7, dt); st.fear = damp(st.fear, fight ? 1 : 0, 4, dt); st.sad = damp(st.sad, dead ? 1 : 0, 2, dt); st.sit = damp(st.sit, !mv && !fight && q.idle > 9 && !joy || dead ? 1 : 0, 3, dt);
    const was = st.sleep; st.sleep = damp(st.sleep, sleep ? 1 : 0, sleep ? 1.1 : 6, dt); if (!sleep && was > 0.8 && !q.woke) { q.woke = true; if (!fight) q.joy = 1.3; } if (sleep && st.sleep > 0.8) q.woke = false;
    // погледът: към лицето на героя, към врага му или по пътя
    const T = fight && ents.get(o.e.target) || o, tp = T.g.position, a = angd(Math.atan2(tp.x - q.x, tp.z - q.z) - q.yaw), near = Math.hypot(tp.x - q.x, tp.z - q.z), watch = !mv && Math.abs(a) < 1.9 ? 1 : 0.25; st.lookY = clamp(a, -1, 1) * watch; st.lookP = watch < 1 ? 0 : -clamp(Math.atan2(tp.y + (T.M?.h || 1.8) * 0.85 - q.y - 0.3, Math.max(0.5, near)) * 0.75, -0.3, 0.55);
    if (st.sleep > 0.7 && o.dist < 16 && Math.random() < dt * 0.5) vfx.emit(q.x + S(q.yaw) * 0.2, q.y + 0.22, q.z + C(q.yaw) * 0.2, 0.05, 0.16, 0, vfx.SP.smoke, '#e8dcc8', 0.03, 0.16, 1.6, { add: 0, a: 0.30 }); // топъл дъх
    if (joy && o.dist < 20 && Math.random() < dt * 9) vfx.emit(q.x + S(q.yaw) * 0.26, q.y + 0.34, q.z + C(q.yaw) * 0.26, S(q.yaw) * 0.6 + (Math.random() - 0.5) * 0.3, 0.6, C(q.yaw) * 0.6 + (Math.random() - 0.5) * 0.3, vfx.SP.glow, Math.random() < 0.5 ? '#ffb040' : '#ffe08a', 0.07, 0.02, 0.5, { g: 1 }); // искрици от радост
    void time;
  }
  const lerp3 = (g, y, f) => g + (y - g) * f;
  function update(dt, time, fr, blob, sph) {
    if (!mode) return;
    draw.length = 0; for (const o of ents.values()) {
      const z = o.M?.type === 'human' && o.e.kind === 'player' && !hold.has(o.id) && !(o.id !== self() && o.alphaT < 0.5) ? petOf(o.e) : null; let q = pets.get(o.id); if (!z) { if (q) pets.delete(o.id); continue; } if (!q) pets.set(o.id, q = make(o)); q.o = o; q.tint = clamp(z.c, 0, 5); q.name = z.n;
      if (o.dist > 70) { q.far = true; continue; } if (q.far) { q.far = false; Object.assign(q, make(o), { st: q.st, P: q.P }); }
      think(o, q, Math.min(dt, 0.05), time); sph.center.set(q.x, q.y + 0.25, q.z); sph.radius = 0.6; q.vis = fr.intersectsSphere(sph); if (q.vis) draw.push(q);
    }
    for (const id of pets.keys()) if (!ents.has(id)) pets.delete(id);
    if (draw.length > MAX) { draw.sort((a, b) => a.o.dist - b.o.dist); draw.length = MAX; } for (const f of flocks.values()) f.i = 0; let shown = false;
    for (const q of draw) {
      const me = q.o.id === self(), d = q.o.dist, H = me && d < 12 ? heroOf(q.tint) : null, lod = me && d < 14 ? 0 : d < 11 ? 1 : 2, f = flock(q.tint, lod), step = d < 14 ? 0 : d < 30 ? 1 / 30 : 1 / 15; q.acc += dt; if (q.acc >= step - 0.004) { poseOf(q.P, q.st, Math.min(0.1, q.acc)); q.P.solve(); q.acc = 0; }
      if (H) { const m = H.h.mesh, B = H.h.pose; shown = true; m.visible = true; if (hero.nov) { const z = q.o.e.zmeyche; H.g.setDrawRange(0, z && (z.days | 0) > 2 ? H.g.userData.shell : Infinity); } m.position.set(q.x, q.y, q.z); m.rotation.y = q.yaw; m.castShadow = Q !== 'medium'; B.w.set(q.P.w); H.h.fx[8] = q.o.alpha ?? 1; H.h.flush(); } else if (f.i < f.instanceMatrix.count) f.put(f.i++, q.P, q.x, q.y, q.z, q.yaw, ZK, q.o.alpha ?? 1); if (d < 40) { const g = Math.max(ground(q.x, q.z), q.y - 1.5); blob.add(q.x, g, q.z, 0.27 - 0.06 * q.st.fly); }
    }
    if (hero && !shown) hero.h.mesh.visible = false; for (const f of flocks.values()) { f.count = f.i; f.visible = f.i > 0; f.castShadow = f.lod < 2 && (Q === 'high' || Q === 'ultra'); if (f.i) { f.instanceMatrix.needsUpdate = true; f.skeleton.boneTexture.needsUpdate = true; } }
  }
  return { update, pets, fineFor: heroOf, get hero() { return hero; },
    /** Радва се: след битка, ново ниво, поздрав. */
    joy(id, s = 2.6) { const q = pets.get(id); if (q) { q.joy = Math.max(q.joy, s); q.idle = 0; } },
    /** Докато сцената го показва сама, обикновеното не се рисува. */
    hold(id, on) { if (on) hold.add(id); else hold.delete(id); },
    /** Откъде да тръгне, щом сцената го пусне. */
    place(id, x, z, yaw) { from.set(id, { x, z, yaw }); },
    setQuality(q) { if (LODQ[q] && q !== Q) { Q = q; drop(); } }, get stats() { let tris = 0, calls = 0; for (const f of flocks.values()) if (f.count) { calls++; tris += f.count * Math.min(f.geometry.index.count, f.geometry.drawRange.count) / 3; } if (hero?.h.mesh.visible) { calls++; tris += hero.g.index.count / 3; } return { shown: draw.length, calls, tris }; }, dispose: drop };
}
