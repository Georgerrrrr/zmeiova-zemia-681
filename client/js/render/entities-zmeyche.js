// Змейчетата край героите: следване, настроение и рисуване. Всички от един цвят и едно ниво на детайл са един draw call.
// Мястото им се смята само тук; сървърът знае само чие е, как се казва и какъв цвят е (o.e.zm, а за своя герой o.e.zmeyche).
import * as THREE from 'three';
import { flockMaterial, flockDepth, FLOCK_BONES } from './models-mat.js';
import { Pose, makeSkinned } from './models-rig.js';
import { zmeycheDef as D, petState, ZK } from './models-zmeyche.js';
import { gotovo, loadGotovo, gotovoGeo, gotovoMaterial, gotovoPose, dropGotovo, rast, gord, vidOf, warmGord } from './models-zmeyche-gotovo.js';
import { nakitGeo, dress } from './models-zmeyche-nakit.js';
import { OGAN } from '../../../shared/nachalo.js';
import { isNight } from '../../../shared/constants.js';
import { waterAt } from '../../../shared/world.js';
import { humanDef } from './models-human.js';

const S = Math.sin, C = Math.cos, TAU = Math.PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), angd = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const MAX = 40, STRIDE = FLOCK_BONES * 16, I4 = new THREE.Matrix4();
const LODQ = { low: 1, medium: 1, high: 1, ultra: 1 };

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

export const petOf = (e) => e.zm ? { c: e.zm.c | 0, n: e.zm.n || '', s: e.zm.s | 0, o: e.zm.o || null } : e.zmeyche && !e.zmeyche.hide ? { c: e.zmeyche.tint | 0, n: e.zmeyche.name || '', s: e.zmeyche.stage | 0, o: e.zmeyche.nakit || null } : null;

export function createZmeycheta({ scene, heightAt, vfx, ents, self }) {
  let hero = null; const pets = new Map(), flocks = new Map(), hold = new Set(), draw = []; let Q = 'medium';
  // моделът идва от файл; докато се чете, змейчетата още не са на екрана; ако файлът не дойде, опитва пак
  let mode = 0; const load = (n) => loadGotovo().then((g) => { if (g) { mode = 2; for (const q of pets.values()) q.P = newPose(); } else if (n < 3) setTimeout(() => load(n + 1), 5000); }); load(0); const newPose = (v = gotovo) => new Pose(mode ? v.def : D), poseOf = gotovoPose;
  const flock = (tint, lod, v) => { const k = (v === gord ? 100 : 0) + tint * 3 + lod; let f = flocks.get(k); if (!f) { const l = Math.max(1, lod), g = gotovoGeo(l, v); g.setDrawRange(0, g.userData.shell); f = new Flock(g, lod ? MAX : 2, gotovoMaterial(tint, l, true, false, v), v.def); f.lod = lod; f.i = 0; flocks.set(k, f); scene.add(f); } return f; };
  /** Рогата и украсите на чуждите отблизо: един draw call за еднаквите. */
  const nakiti = (tint, stage, id, v) => { const k = `${v.file}|${tint}|${Math.max(0, stage - 2)}|${id || ''}`; let f = flocks.get(k); if (f === undefined) { const g = nakitGeo(stage, id, v); f = g ? new Flock(g, 12, gotovoMaterial(tint, 1, true, false, v), v.def) : null; if (f) { f.lod = 1; f.i = 0; scene.add(f); } flocks.set(k, f); } return f; }, each = function* () { for (const f of flocks.values()) if (f) yield f; };
  /** Собственото отблизо: отделен подробен модел. Строи се веднъж, в свободен миг; дотогава стои обикновеното. */
  const fine = () => Q === 'high' || Q === 'ultra' || Q === 'medium', idle = globalThis.requestIdleCallback || ((f) => setTimeout(f, 60)); let want = -1;
  function heroOf(tint, v = gotovo) { if (!fine()) return null; const id = tint + v.file; if (hero?.id === id) return hero; if (want !== id) { want = id; idle(() => { if (want !== id || !fine()) return; try { const g = gotovoGeo(0, v), h = makeSkinned(g, v.def, gotovoMaterial(tint, 0, false, Q === 'medium', v), 2.6, 0.9); if (hero) dropHero(); h.mesh.scale.setScalar(ZK); h.mesh.receiveShadow = true; h.mesh.visible = false; hero = { id, tint, h, g }; scene.add(h.mesh); } catch (e) { console.error('Змейче', e); } }); } return null; }
  function dropHero() { if (!hero) return; scene.remove(hero.h.mesh); hero.h.dispose(); hero = null; }
  const drop = () => { dropHero(); want = -1; for (const f of each()) { scene.remove(f); f.free(); } flocks.clear(); if (mode) dropGotovo(); };
  const ground = (x, z) => heightAt(x, z), wetAt = (x, z, g) => waterAt(x, z) > g + 0.22;
  const from = new Map();
  function make(o) { const F = from.get(o.id); if (F) { from.delete(o.id); return { x: F.x, y: ground(F.x, F.z), z: F.z, yaw: F.yaw, v: 0, idle: 0, joy: 1.5, side: 1, st: petState(0.4), P: newPose(), acc: 9, moving: false, wake: 0 }; } const seed = Math.abs(S(String(o.id).length * 7.3 + (o.seed || 0) * 3.1)), a = o.yawS + 1.9, p = o.g.position, x = p.x + S(a) * 1.1, z = p.z + C(a) * 1.1; return { x, y: ground(x, z), z, yaw: o.yawS, v: 0, idle: 0, joy: 0, side: seed > 0.5 ? 1 : -1, st: petState(seed), P: newPose(), acc: 9, moving: false, wake: 0 }; }
  // ---------- какво му се прави, докато героят си почива ----------
  const R = Math.random, ACTS = ['glava', 'glava', 'kraka', 'opashka', 'muzuna', 'kiha', 'glava'], LONG = { glava: 2.4, kraka: 4.2, opashka: 2.6, muzuna: 2.6, kiha: 1.5, stop: 6 };
  const nose = (q, f = 0.30, h = 0.26) => [q.x + S(q.yaw) * f * q.K, q.y + h * q.K, q.z + C(q.yaw) * f * q.K], spark = (q, n, k = 1) => { const [x, y, z] = nose(q); for (let i = 0; i < n; i++) vfx.emit(x, y, z, S(q.yaw) * (0.8 + R()) * k + (R() - 0.5) * 0.7, 0.35 + R() * 0.7, C(q.yaw) * (0.8 + R()) * k + (R() - 0.5) * 0.7, vfx.SP.glow, R() < 0.5 ? '#ff9a30' : '#ffe08a', 0.05, 0.01, 0.45 + R() * 0.35, { g: 2.2 }); };
  /** Порасна: топъл рояк искри около него, докато обликът се сменя. */
  const puff = (q) => { for (let i = 0; i < 46; i++) { const a = R() * TAU, r = 0.25 * q.K * (0.6 + R()); vfx.emit(q.x + S(a) * r, q.y + R() * 0.36 * q.K, q.z + C(a) * r, S(a) * 0.5, 0.5 + R() * 0.9, C(a) * 0.5, vfx.SP.glow, R() < 0.5 ? '#ff9a30' : '#ffe08a', 0.16, 0.03, 0.7 + R() * 0.6, { g: -0.1 }); } };
  /** Погалено: радва се и мърка. */
  function stroke(id) { const q = pets.get(id); if (!q) return false; const A = globalThis.__game?.audio, more = q.joy > 0.3; q.joy = Math.max(q.joy, 2.4); q.love = 3.2; q.act = null; q.idle = Math.min(q.idle, 8); q.rest = 3; A?.zmeyche?.(more ? 'mrr' : 'radost', { x: q.x, y: q.y, z: q.z }); const [x, y, z] = nose(q, 0.1, 0.42); for (let i = 0; i < 7; i++) vfx.emit(x + (R() - 0.5) * 0.3, y, z + (R() - 0.5) * 0.3, (R() - 0.5) * 0.3, 0.45 + R() * 0.4, (R() - 0.5) * 0.3, vfx.SP.glow, R() < 0.5 ? '#ffd070' : '#ff9a70', 0.06, 0.02, 0.9, { g: -0.2 }); return true; }
  // ---------- на рамото: докато е бебе (етапи 0–2), пътува върху героя; поспре ли той, слиза да си играе ----------
  const RAMO = 2, RK = 0.84, CH = humanDef.ix.chest * 16, M4 = new THREE.Matrix4(), I4c = new THREE.Matrix4().fromArray(humanDef.inv, CH), V0 = new THREE.Vector3(), smoo = (x) => x * x * (3 - 2 * x);
  /** Лявото рамо на героя в света: следва гръдния кош, за да се люлее с крачката му. */
  function ramoAt(o) { const m = o.h?.mesh; if (!m) return null; m.updateWorldMatrix(true, false); const pad = o.e.equip?.shoulders || o.e.gear?.shoulders ? 0.035 : 0; return V0.set(0.192, 1.452 + pad, -0.015).applyMatrix4(I4c).applyMatrix4(M4.fromArray(o.h.pose.w, CH)).applyMatrix4(m.matrixWorld); }
  /** → true, ако тази стъпка е за рамото (или за скока към него и обратно). */
  function nosi(o, q, dt) {
    const st = q.st, dead = o.anim === 'dead', baby = q.stage <= RAMO && o.M.type === 'human' && o.dist < 40, quiet = o.sp < 0.4 && !(o.combatT > 0) && !o.mounted && !o.e.polet; q.still = quiet ? (q.still || 0) + dt : 0;
    const on = baby && !dead && o.anim !== 'swim' && (q.r > 0.5 ? q.still < 7 : q.still < 0.5 || o.mounted || o.e.polet); if (q.r == null) q.r = on && o.sp > 1 ? 1 : 0; if (!on && q.r <= 0) return false;
    const A = ramoAt(o); if (!A) { q.r = 0; return false; } const was = q.r; if (on && was === 0) { q.fx = q.x; q.fy = q.y; q.fz = q.z; q.act = null; q.joy = Math.max(q.joy, 0.9); if (o.id === self()) globalThis.__game?.audio?.play?.('zm_pisuk', { x: q.x, y: q.y, z: q.z }, { gain: 0.45 }); }
    if (!on && was === 1) { const a = o.yawS + 0.45, p = o.g.position; q.fx = p.x + S(a) * 1.05; q.fz = p.z + C(a) * 1.05; q.fy = ground(q.fx, q.fz); q.idle = 0; q.rest = 2; }
    q.r = clamp(was + (on ? dt / 0.6 : -dt / 0.7), 0, 1); if (q.r <= 0) { q.v = 0; q.moving = false; return false; } const k = smoo(q.r), air = 4 * k * (1 - k), yh = o.yawS;
    q.x = q.fx + (A.x - q.fx) * k; q.y = q.fy + (A.y - q.fy) * k + air * 0.35; q.z = q.fz + (A.z - q.fz) * k; q.v = 0; q.moving = false; q.idle = o.sp > 0.4 || o.combatT > 0 ? 0 : q.idle + dt; q.joy = Math.max(0, q.joy - dt); q.love = Math.max(0, (q.love || 0) - dt);
    // накъде гледа: по пътя, към лицето на героя или назад към теб
    const fight = o.combatT > 0.5, run = clamp((o.sp - 4.5) / 4, 0, 1); q.gT = (q.gT ?? 3) - dt; if (q.gT < 0) { q.gz = fight ? 0 : q.gz ? 0 : R() < 0.5 ? 1 : 2; q.gT = q.gz ? 1.8 + R() * 1.6 : 3.5 + R() * 5; if (q.gz === 1 && R() < 0.6) q.love = Math.max(q.love, 1.2); } const gz = q.love > 1.5 ? 1 : q.gz || 0;
    const ty = yh + (gz === 2 ? 1.35 : gz === 1 ? -0.45 : 0.12); q.yaw += clamp(angd(ty - q.yaw) * (q.r < 1 ? 9 : 7), -9, 9) * dt + (q.yh == null ? 0 : angd(yh - q.yh)); q.yh = yh;
    st.fly = damp(st.fly, q.r < 1 ? 1 : run * 0.30, 9, dt); st.sit = damp(st.sit, q.r > 0.9 ? 1 - run * 0.45 : 0, 7, dt); st.run = damp(st.run, 0, 9, dt); st.sleep = damp(st.sleep, 0, 6, dt); st.sad = damp(st.sad, 0, 3, dt); st.fear = damp(st.fear, fight ? 0.55 : 0, 4, dt); st.joy = damp(st.joy, q.joy > 0 && !fight ? 0.6 : 0, 6, dt); st.turning = false; st.calm = 1; st.sneeze = 0; st.lean = damp(st.lean || 0, 0, 6, dt);
    const look = gz === 2 ? 0.95 : gz === 1 ? -0.85 : 0; st.lookY = damp(st.lookY, look, 7, dt); st.lookP = damp(st.lookP, gz === 1 ? -0.10 : 0, 7, dt); st.ask = gz === 1 ? -0.34 : null; st.nudge = damp(st.nudge || 0, gz === 1 && q.love > 0 ? Math.max(0, S(st.t * 7)) * 0.7 : 0, 14, dt);
    return true;
  }
  /** Мозъкът: къде иска да бъде и какво му е. */
  function think(o, q, dt, time) {
    const K = q.K, KR = 0.45 + 0.55 * K; // порасналото стои по-далеч и крачи по-бавно
    const p = o.g.position, st = q.st, dead = o.anim === 'dead', sp = o.sp, fast = o.mounted || o.e.polet || sp > 8.4; q.idle = sp > 0.4 || o.combatT > 0 || o.act && !o.act.c?.loop || o.cast ? 0 : q.idle + dt; q.joy = Math.max(0, q.joy - dt); q.love = Math.max(0, (q.love || 0) - dt);
    const fight = o.combatT > 0.5 && !dead, wait = o.anim === 'sit' ? 26 : 55, sleep = !dead && q.idle > wait && q.joy <= 0 && q.scene == null, yh = o.yawS, calm = q.idle > 0.9 && !fight && !dead && !o.e.polet && !o.mounted && !sleep;
    // спре ли героят, идва пред него; после си намира работа
    if (!calm) q.act = null; else if (q.act) { q.actT += dt; if (q.actT > LONG[q.act]) { q.act = null; q.rest = 3 + R() * 5; } } else if (st.sit > 0.7 && (q.rest = (q.rest ?? 2) - dt) < 0) { const own = o.id === self(), fire = Math.hypot(p.x - OGAN.x, p.z - OGAN.z) < 7 && R() < 0.4; q.act = q.next || (fire ? 'stop' : own ? ACTS[R() * ACTS.length | 0] : 'glava'); q.next = null; q.actT = 0; q.a0 = Math.atan2(q.x - p.x, q.z - p.z); q.sn = 0; }
    const A = calm ? q.act : null, T0 = q.actT || 0, side = q.side * (fight ? 0.7 : fast ? 1.5 : 1.05) * KR, back = fight ? 1.9 : 0.55; let tx = p.x + C(yh) * side - S(yh) * back, tz = p.z - S(yh) * side - C(yh) * back, near = 0.30, start = sp > 0.6 ? 0.75 : 2.3, cap = Math.max(6.8, sp * 1.35 + 2);
    if (calm) { const a = yh + q.side * 0.45, r = (o.anim === 'sit' ? 1.25 : 1.05) * KR; tx = p.x + S(a) * r; tz = p.z + C(a) * r; near = 0.12; start = 0.45; cap = 3.2;
      if (A === 'kraka') { const w = q.a0 + q.side * Math.min(1, T0 / 3.6) * TAU, rr = 0.46 * KR + 0.5 * Math.max(0, 1 - T0 * 2) + 0.4 * Math.max(0, T0 - 3.6); tx = p.x + S(w) * rr; tz = p.z + C(w) * rr; near = 0.02; start = 0.05; cap = 1.7; }
      else if (A === 'muzuna') { const k = T0 < 1.9 ? 0.52 * KR : r; tx = p.x + S(a) * k; tz = p.z + C(a) * k; near = 0.06; start = 0.10; cap = 1.5; }
      else if (A === 'stop') { const fx = OGAN.x - p.x, fz = OGAN.z - p.z, l = Math.hypot(fx, fz) || 1; tx = OGAN.x - fx / l * 1.75; tz = OGAN.z - fz / l * 1.75; start = 0.4; }
      else if (A) start = 9; }
    let dx = tx - q.x, dz = tz - q.z, d = Math.hypot(dx, dz); const dh = Math.hypot(p.x - q.x, p.z - q.z);
    if (dh > 26 || Math.abs(p.y - q.y) > 30) { const a = yh + 0.5; q.x = p.x + S(a) * 7; q.z = p.z + C(a) * 7; q.y = ground(q.x, q.z); q.v = 0; q.act = null; q.joy = 2.2; dx = tx - q.x; dz = tz - q.z; d = Math.hypot(dx, dz); q.moving = true; } // върна се: тича насреща
    q.moving = q.moving ? d > near : d > start || !calm && dh < 0.45 || fight && d > 1.2; if (sleep) q.moving = false;
    const want = q.moving && !dead ? clamp(d * 3.1, A === 'kraka' ? 1.1 : 0.7, cap) : 0; q.v = damp(q.v, want * (1 - st.sleep), want > q.v ? 7 : 11, dt); if (q.v > 0.02 && d > 1e-3) { const k = Math.min(1, q.v * dt / d); q.x += dx * k; q.z += dz * k; }
    const chase = A === 'opashka' && T0 < 2.2; if (chase) { q.x += S(q.yaw) * 0.55 * dt; q.z += C(q.yaw) * 0.55 * dt; }
    // накъде гледа: по пътя си, а щом спре, към героя
    const mv = q.v > 0.5, fireLook = A === 'stop' && !mv && T0 < 4.6, ty = mv ? Math.atan2(dx, dz) : fight ? yh : fireLook ? Math.atan2(OGAN.x - q.x, OGAN.z - q.z) : Math.atan2(p.x - q.x, p.z - q.z), da = angd(ty - q.yaw), rate = mv ? 11 : Math.abs(da) > 0.5 || st.turning ? 3.6 : 0; st.turning = !mv && Math.abs(da) > 0.15 && (st.turning || Math.abs(da) > 0.5); const tn = chase ? 6.4 * q.side : clamp(da * rate, -7, 7) * (1 - st.sleep); q.yaw += tn * dt; st.turn = damp(st.turn, clamp(tn * 0.3, -1, 1), 8, dt); st.curl = damp(st.curl || 0, chase ? q.side : 0, 6, dt);
    const g = ground(q.x, q.z), wet = wetAt(q.x, q.z, g), high = p.y - ground(p.x, p.z) > 0.7, up = high || wet || (fast && q.v > 7.5), base = high ? p.y + 0.35 : wet ? Math.max(waterAt(q.x, q.z), g) + 0.45 : g + 0.75; st.fly = damp(st.fly, up ? 1 : 0, up ? 6 : 4, dt); const yy = up ? base : lerp3(g, q.y, st.fly); q.y = up ? damp(q.y, yy, 6, dt) : Math.max(g, damp(q.y, g, st.fly > 0.1 ? 5 : 22, dt));
    const run = chase ? 0.75 : clamp(q.v / 2.6, 0, 1); st.run = damp(st.run, run, 10, dt); const step = chase ? 2.3 : st.turning && !mv ? 1.6 : 0, p0 = st.phase; st.phase = (st.phase + dt * Math.min(6.2, q.v > 0.15 ? 1.5 + q.v * 0.8 : step) / Math.sqrt(K)) % 1; if (step) st.run = Math.max(st.run, 0.28);
    if (st.run > 0.3 && st.fly < 0.3 && o.dist < 30 && (p0 > st.phase || p0 < 0.5 && st.phase >= 0.5) && isNight(ms)) vfx.emit(q.x + C(q.yaw) * (st.phase < 0.5 ? 0.06 : -0.06), g + 0.035, q.z - S(q.yaw) * (st.phase < 0.5 ? 0.06 : -0.06), 0, 0, 0, vfx.SP.glow, STEP[q.tint] || '#ffb050', 0.13, 0.05, 1.3, { a: 0.75, spin: 0 }); // стъпката свети за миг на тъмно
    const joy = q.joy > 0 && !fight && !dead; st.joy = damp(st.joy, joy ? (q.love > 0 ? 0.62 : 1) : 0, 7, dt); st.fear = damp(st.fear, fight ? 1 : 0, 4, dt); st.sad = damp(st.sad, dead ? 1 : 0, 2, dt); st.sit = damp(st.sit, !mv && !chase && !fight && (calm && !q.moving && A !== 'kraka' && A !== 'muzuna' && q.idle > 1.6 || q.idle > 9) && !(joy && !(q.love > 0)) || dead ? 1 : 0, 4, dt);
    const was = st.sleep; st.sleep = damp(st.sleep, sleep ? 1 : 0, sleep ? 1.1 : 6, dt); if (!sleep && was > 0.8 && !q.woke) { q.woke = true; if (!fight) q.joy = 1.3; } if (sleep && st.sleep > 0.8) q.woke = false;
    // погледът: към лицето на героя, към врага му или по пътя
    const T = fight && ents.get(o.e.target) || o, tp = T.g.position, a = angd(Math.atan2(tp.x - q.x, tp.z - q.z) - q.yaw), nr = Math.hypot(tp.x - q.x, tp.z - q.z), watch = fireLook ? 0 : !mv && Math.abs(a) < 1.9 ? 1 : 0.25; st.lookY = clamp(a, -1, 1) * watch; st.lookP = watch < 1 ? 0 : -clamp(Math.atan2(tp.y + (T.M?.h || 1.8) * 0.85 - q.y - 0.3 * K, Math.max(0.5, nr)) * 0.70, -0.3, 0.42); st.calm = calm ? 1 : 0;
    // накланя глава, бута с муцуна, киха искри
    st.ask = A === 'glava' ? (T0 < 1.2 ? 1 : -1) * q.side * 0.42 : q.love > 0 ? 0.30 * q.side : null; st.nudge = damp(st.nudge || 0, A === 'muzuna' && T0 > 0.55 && T0 < 1.9 ? Math.max(0, S((T0 - 0.55) * 9.3)) : 0, 18, dt); st.lean = damp(st.lean || 0, A === 'kraka' && T0 > 0.4 && T0 < 3.6 ? -q.side : 0, 6, dt);
    st.sneeze = A === 'kiha' ? T0 : 0; if (A === 'kiha' && T0 > 0.78 && !q.sn) { q.sn = 1; spark(q, 16); if (o.id === self()) globalThis.__game?.audio?.play?.('zm_pisuk', { x: q.x, y: q.y, z: q.z }, { gain: 0.6 }); }
    if (st.sleep > 0.7 && o.dist < 16 && R() < dt * 0.5) vfx.emit(q.x + S(q.yaw) * 0.2, q.y + 0.22, q.z + C(q.yaw) * 0.2, 0.05, 0.16, 0, vfx.SP.smoke, '#e8dcc8', 0.03, 0.16, 1.6, { add: 0, a: 0.30 }); // топъл дъх
    if (joy && o.dist < 20 && R() < dt * 5) spark(q, 1, 0.6); // искрици от радост
    void time;
  }
  const lerp3 = (g, y, f) => g + (y - g) * f;
  let ms = 0; const STEP = ['#ff8a3a', '#9fe060', '#6ac8ff', '#ffc84a', '#d090ff', '#d8f2ff'];
  function update(dt, time, fr, blob, sph, now = 0) {
    ms = now;
    if (!mode) return;
    draw.length = 0; for (const o of ents.values()) {
      const z = o.M?.type === 'human' && o.e.kind === 'player' && !hold.has(o.id) && !(o.id !== self() && o.alphaT < 0.5) ? petOf(o.e) : null; let q = pets.get(o.id); if (!z) { if (q) pets.delete(o.id); continue; } if (!q) pets.set(o.id, q = make(o)); q.o = o; q.tint = clamp(z.c, 0, 5); q.name = z.n; q.o2 = z.o; if (q.stage !== z.s) { if (q.stage == null) q.st.et = z.s; else q.joy = 2.6; q.stage = z.s; } q.st.et = q.st.et < z.s ? Math.min(z.s, q.st.et + dt * 0.5) : z.s; if (z.s >= 5 && !gord.live) warmGord(fine() && o.id === self() ? [1, 2, 0] : [1, 2], Q === 'medium'); q.vd = vidOf(q.st.et); if (mode && q.P.def !== q.vd.def) { if (q.vd === gord && q.shown) { q.joy = 2.6; puff(q); } q.P = newPose(q.vd); q.acc = 9; } q.K = rast(q.st.et, q.vd === gord);
      if (o.dist > 70) { q.far = true; continue; } if (q.far) { q.far = false; Object.assign(q, make(o), { st: q.st, P: q.P }); }
      if (nosi(o, q, Math.min(dt, 0.05))) { q.K *= 1 - (1 - Math.min(RK, 1.02 / q.K)) * smoo(q.r); q.up = true; } else { if (q.up) { q.up = false; q.yh = null; } think(o, q, Math.min(dt, 0.05), time); } sph.center.set(q.x, q.y + 0.25, q.z); sph.radius = 0.6 * q.K; q.vis = fr.intersectsSphere(sph); if (q.vis) draw.push(q);
    }
    for (const id of pets.keys()) if (!ents.has(id)) pets.delete(id);
    if (draw.length > MAX) { draw.sort((a, b) => a.o.dist - b.o.dist); draw.length = MAX; } for (const f of each()) f.i = 0; let shown = false;
    for (const q of draw) {
      q.shown = true;
      const me = q.o.id === self(), d = q.o.dist, H = me && d < 12 ? heroOf(q.tint, q.vd) : null, lod = me && d < 14 ? 0 : d < 11 ? 1 : 2, f = flock(q.tint, lod, q.vd), step = d < 14 ? 0 : d < 30 ? 1 / 30 : 1 / 15; q.acc += dt; if (q.acc >= step - 0.004) { poseOf(q.P, q.st, Math.min(0.1, q.acc)); q.P.solve(); q.acc = 0; }
      if (H) { const m = H.h.mesh, B = H.h.pose; shown = true; m.visible = true; H.g.setDrawRange(0, q.stage > 0 ? H.g.userData.shell : Infinity); m.scale.setScalar(ZK * q.K); dress(H.h, q.stage, q.o2, m.material, q.vd); if (H.h.extra) H.h.extra.castShadow = m.castShadow; m.position.set(q.x, q.y, q.z); m.rotation.y = q.yaw; m.castShadow = Q !== 'medium'; B.w.set(q.P.w); H.h.fx[8] = q.o.alpha ?? 1; H.h.flush(); } else if (f.i < f.instanceMatrix.count) f.put(f.i++, q.P, q.x, q.y, q.z, q.yaw, ZK * q.K, q.o.alpha ?? 1); if (!H && d < 16 && (q.stage > 2 && q.vd !== gord || q.o2)) { const n = nakiti(q.tint, q.stage, q.o2, q.vd); if (n && n.i < n.instanceMatrix.count) n.put(n.i++, q.P, q.x, q.y, q.z, q.yaw, ZK * q.K, q.o.alpha ?? 1); } if (d < 40) { const g = Math.max(ground(q.x, q.z), q.y - 1.5); blob.add(q.x, g, q.z, (0.27 - 0.06 * q.st.fly) * q.K); }
    }
    if (hero && !shown) hero.h.mesh.visible = false; for (const f of each()) { f.count = f.i; f.visible = f.i > 0; f.castShadow = f.lod < 2 && (Q === 'high' || Q === 'ultra'); if (f.i) { f.instanceMatrix.needsUpdate = true; f.skeleton.boneTexture.needsUpdate = true; } }
  }
  // погалване: клик (без влачене) върху своето змейче
  { const cv = globalThis.document?.getElementById?.('view'), v = new THREE.Vector3(); let dn = null; cv?.addEventListener('pointerdown', (e) => { dn = [e.clientX, e.clientY, performance.now()]; }); cv?.addEventListener('pointerup', (e) => { const G = globalThis.__game, q = pets.get(self()); if (!dn || !q || !G?.camera || G.state.phase !== 'game' || G.intro?.on || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 8 || performance.now() - dn[2] > 450) return; const r = cv.getBoundingClientRect(), hit = (h) => { v.set(q.x, q.y + h, q.z).project(G.camera); return v.z < 1 ? [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top] : null; }, a = hit(0.02), b = hit(0.42 * q.K); if (!a || !b) return; const R0 = Math.max(16, Math.abs(a[1] - b[1]) * 0.62); if (Math.hypot(e.clientX - (a[0] + b[0]) / 2, e.clientY - (a[1] + b[1]) / 2) < R0 && q.o.dist < 14 && stroke(self())) G.net?.send({ t: 'zmeyche', op: 'grizha', how: 'gali' }); }); }
  return { update, pets, stroke, act(id, a) { const q = pets.get(id); if (q) { q.act = null; q.next = a; q.rest = 0; } }, fineFor: heroOf, get hero() { return hero; },
    /** Радва се: след битка, ново ниво, поздрав. */
    joy(id, s = 2.6) { const q = pets.get(id); if (q) { q.joy = Math.max(q.joy, s); q.idle = 0; } },
    /** Докато сцената го показва сама, обикновеното не се рисува. */
    hold(id, on) { if (on) hold.add(id); else hold.delete(id); },
    /** Откъде да тръгне, щом сцената го пусне. */
    place(id, x, z, yaw) { from.set(id, { x, z, yaw }); },
    setQuality(q) { if (LODQ[q] && q !== Q) { Q = q; drop(); } }, get stats() { let tris = 0, calls = 0; for (const f of each()) if (f.count) { calls++; tris += f.count * Math.min(f.geometry.index.count, f.geometry.drawRange.count) / 3; } if (hero?.h.mesh.visible) { calls++; tris += hero.g.index.count / 3; } return { shown: draw.length, calls, tris }; }, dispose: drop };
}
