/** Действия на хората: избор на удар и жест, прибиране на оръжието, сечива, тетива, следа от острието, плуване. */
import * as THREE from 'three';
import { clips, addClip, applyAcc } from './models-rig.js';
import { Geo, smooth, lerp } from './models-geo.js';
import { L, bodyMaterial } from './models-mat.js';
import { armTo } from './entities-gait.js';

const S = Math.sin, C = Math.cos, clamp = (x, a, b) => x < a ? a : x > b ? b : x, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), angd = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
/** Удари по вид оръжие: сменят се, за да няма два еднакви подред. */
export const ATK = { sword: ['s1', 's2', 's3'], axe: ['a1', 'a2', 'a3'], big: ['b2', 'b1', 'b3'], mace: ['a2', 'a1', 'a3'], club: ['a1', 'a2'], hammer: ['a1', 'a2'], pick: ['a1'], sickle: ['d2', 's2'], dagger: ['d1', 'd2', 'd3'], dual: ['dd1', 'dd2', 'd3'], spear: ['p1'], pike: ['p2', 'p3'], staff: ['t1', 't2'], bow: ['bowShot'], horn: ['a1'], unarmed: ['u1', 'u2', 'kick'] };
/** Дължина на острието: от къде до къде оставя следа. */
export const BLADE = { sword: [0.40, 0.90], axe: [0.22, 0.46], big: [0.42, 0.82], mace: [0.28, 0.54], club: [0.34, 0.62], hammer: [0.2, 0.36], dagger: [0.14, 0.36], dual: [0.14, 0.36], sickle: [0.1, 0.3], spear: [0.92, 1.2], pike: [0.8, 1.2] };
export const CASTLOOP = { fire: 'cOrb', arcane: 'cOrb', frost: 'cIce', holy: 'cSky', nature: 'cEarth', shadow: 'cDark' };
/** Жест при освобождаване според школата и вида на заклинанието. */
export function castClip(a, kind) {
  const s = a.school, v = a.vfx; if (v === 'buff') return s === 'physical' || a.anim === 'shout' ? 'rShout' : 'rSelf'; if (s === 'physical') return v === 'nova' && a.anim === 'spin' ? 'spin2' : v === 'charge' ? 'jumpChop' : v === 'strike' ? 'a1' : v === 'nova' ? 'rShout' : 'rPush';
  if (v === 'strike' || v === 'rain') return s === 'shadow' ? 'rClaw' : s === 'nature' ? 'rRise' : 'rSky'; if (v === 'nova') return s === 'nature' ? 'rRise' : s === 'frost' ? 'rSweep' : s === 'holy' ? 'rSelf' : 'rSky';
  if (kind === 'staff' && (v === 'projectile' || v === 'beam') && s !== 'shadow') return 't1'; return s === 'frost' ? 'rSweep' : s === 'shadow' ? 'rClaw' : s === 'nature' ? 'rPush' : s === 'holy' && v === 'beam' ? 'rPush' : 'rPush';
}

// ---------- прибиране ----------
const M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), VP = new THREE.Vector3(), VS = new THREE.Vector3(), QP = new THREE.Quaternion();
const place = (p, ax, up) => { const Z = new THREE.Vector3(...ax).normalize(), Y = new THREE.Vector3(...up); Y.addScaledVector(Z, -Y.dot(Z)).normalize(); const X = new THREE.Vector3().crossVectors(Y, Z); return new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(...p); };
// къде стои оръжието, докато ръцете са заети: [кост, матрица] в осите на гърба/таза
const BACK = { blade: [2, place([-0.17, 0.17, -0.175], [0.60, -0.80, 0.02], [0.8, 0.6, 0])], big: [2, place([0.10, -0.12, -0.185], [-0.42, 0.90, 0.03], [0.9, 0.4, 0])], staff: [2, place([-0.02, -0.02, -0.185], [-0.42, 0.90, 0.02], [0.9, 0.4, 0])], bow: [2, place([0.02, 0.0, -0.165], [0.55, 0.83, 0.02], [0.83, -0.55, 0])], belt: [0, place([-0.165, 0.02, 0.045], [-0.05, -0.90, -0.42], [0, -0.4, 0.9])], beltL: [0, place([0.165, 0.02, 0.045], [0.05, -0.90, -0.42], [0, -0.4, 0.9])], shield: [2, place([0, 0.0, -0.13], [0, 1, 0.05], [0, 0.05, -1])] };
const homeOf = (w) => !w ? null : w.kind === 'shield' ? 'shield' : w.kind === 'dagger' || w.kind === 'sickle' || w.kind === 'hammer' || w.kind === 'bell' || w.kind === 'scroll' ? 'belt' : w.kind === 'bow' ? 'bow' : w.kind === 'staff' || w.kind === 'spear' ? 'staff' : w.big ? 'big' : 'blade';
function toBack(P, slot, home) { const hand = slot - 1, [b, m] = BACK[home]; M1.fromArray(P.w, hand * 16).invert(); M2.fromArray(P.w, b * 16).multiply(m); M1.multiply(M2).decompose(VP, QP, VS); P.t[slot * 3] = VP.x; P.t[slot * 3 + 1] = VP.y; P.t[slot * 3 + 2] = VP.z; P.setQ(slot, QP.x, QP.y, QP.z, QP.w); }
let tools = null; const toolGeo = (k) => {
  if (!tools) { const G = new Geo(1), H = new Geo(1);
    G.set('#7a5230', L.wood, 0.05).tube([[0, 0, -0.34], [0, 0.006, -0.05], [0, 0, 0.46]], [0.019, 0.016, 0.017], { n: 8, uv: [1, 4] }); G.set('#a9b2bb', L.metal, 0.95); // сечивна брадва: едно острие към +y
    G.loft([{ c: [0, -0.035, 0.40], rx: 0.020, rz: 0.030 }, { c: [0, 0.035, 0.40], rx: 0.019, rz: 0.032 }, { c: [0, 0.10, 0.405], rx: 0.010, rz: 0.052 }, { c: [0, 0.155, 0.41], rx: 0.0025, rz: 0.080 }], { n: 10, front: [0, 0, 1], cap0: true, cap1: true });
    H.set('#7a5230', L.wood, 0.05).tube([[0, 0, -0.34], [0, 0.004, 0], [0, 0, 0.47]], [0.019, 0.0165, 0.019], { n: 8, uv: [1, 4] }); H.set('#8f979f', L.metal, 0.9).tube([[0, 0.275, 0.375], [0, 0.17, 0.445], [0, 0.05, 0.475], [0, -0.05, 0.475], [0, -0.17, 0.445], [0, -0.245, 0.39]], [0.003, 0.015, 0.024, 0.024, 0.016, 0.012], { n: 6, flat: true }); H.box([0, 0, 0.465], [0.05, 0.075, 0.055], { b: 0.01 });
    tools = { axe: G.build(false), pick: H.build(false) }; }
  return tools[k];
};
export const TOOL = { chop: ['axe', 'toolChop'], mine: ['pick', 'toolMine'], pick: [null, 'toolGather'] };
/**
 * Прибира оръжието на гърба или на колана (o.stow 0..1) и показва сечивото. Ръката посяга към мястото му, смяната става там.
 * Вика се последна, след всички промени по позата.
 */
export function stowPose(o, P, dt, dead) {
  const a = o.M.a, tl = o.toolK, want = !dead && (tl || o.wSwim > 0.3) ? 1 : 0, s0 = o.stow || 0; if (!want && s0 <= 0) { if (o.tool) o.tool.visible = false; return; }
  const s = o.stow = clamp(s0 + (want ? dt : -dt) / (o.wSwim > 0.3 || dead ? 0.2 : 0.34), 0, 1); P.solve(0, 12);
  if (o.wSwim < 0.3 && s < 1 && !dead && (a.weapon || tl)) { const w = S(Math.PI * s) ** 0.8, h = homeOf(a.weapon) || 'belt', c = (h === 'belt' ? 0 : 2) * 16, W = P.w, p = h === 'belt' ? [-0.20, 0.06, 0.05] : [-0.17, 0.30, -0.13]; armTo(P, 1, W[c] * p[0] + W[c + 4] * p[1] + W[c + 8] * p[2] + W[c + 12], W[c + 1] * p[0] + W[c + 5] * p[1] + W[c + 9] * p[2] + W[c + 13], W[c + 2] * p[0] + W[c + 6] * p[1] + W[c + 10] * p[2] + W[c + 14], -1, h === 'belt' ? 0 : 0.7, -0.4, w); P.solve(0, 12); }
  const on = s > 0.5, k = o.toolG = tl ? TOOL[tl][0] : o.toolG;
  if (on && k && o.wSwim < 0.3) { let m = o.tool; if (!m) { m = o.tool = new THREE.Mesh(toolGeo(k), bodyMaterial); m.matrixAutoUpdate = false; m.castShadow = true; m.frustumCulled = false; o.h.mesh.add(m); } if (m.parent !== o.h.mesh) o.h.mesh.add(m); m.geometry = toolGeo(k); m.matrix.fromArray(P.w, 11 * 16); m.matrixWorldNeedsUpdate = true; m.visible = true; const g = smooth(0.5, 0.75, s); m.matrix.scale(VS.set(g, g, g)); } else if (o.tool) o.tool.visible = false;
  if (on) { const R = homeOf(a.weapon), l = homeOf(a.offhand); if (R) { if (a.weapon.kind === 'bow') toBack(P, 7, 'bow'); else toBack(P, 11, R); } if (l) toBack(P, 7, l === 'belt' ? 'beltL' : l === 'blade' ? 'beltL' : l); else if (a.weapon?.dual) toBack(P, 7, 'beltL'); }
}

// ---------- тетива и стрела ----------
const REL = 0.26, NOCK = 1.10;
/** Изтегля тетивата до пръстите и показва стрелата. Костите string и arrow са деца на лявата дръжка. */
export function bowPose(o, P, B) {
  const a = o.act, on = a && a.c === clips.bowShot, t = on ? a.t : 0, held = on ? t < REL || t > NOCK : (o.cast && o.castBow && o.wCast > 0.35), k = held && !o.stow ? 1 : 0; o.str = k ? Math.min(1, (o.str || 0) + 0.34) : 0;
  const show = on ? t < REL && t > 0.05 || t > 1.07 : !!k; P.s[B.arrow] = show && !o.stow ? 1 : 0.001; const twang = on && t > REL && t < REL + 0.35 ? 0.035 * Math.exp(-(t - REL) * 14) * S((t - REL) * 190) : 0; P.t[B.string * 3] = P.def.rest[B.string * 3] + twang;
  if (!o.str && !show) return; P.solve(0, 12); const W = P.w, h = 10 * 16; VP.set(-0.10, -0.012, 0.0).applyMatrix4(M1.fromArray(W, h)); M2.fromArray(W, 7 * 16).invert(); VP.applyMatrix4(M2); if (o.str) { const q = clamp(o.str, 0, 1), i = B.string * 3; VP.x = clamp(VP.x, -0.66, -0.10); VP.y = clamp(VP.y, -0.12, 0.12); VP.z = clamp(VP.z, -0.14, 0.14); P.t[i] = lerp(P.t[i], VP.x, q); P.t[i + 1] = lerp(P.t[i + 1], VP.y, q); P.t[i + 2] = lerp(P.t[i + 2], VP.z, q); }
  const i = B.arrow * 3; P.t[i] = VP.x; P.t[i + 1] = VP.y; P.t[i + 2] = VP.z; { const dx = 0.03 - VP.x, dy = 0.012 - VP.y, dz = 0.02 - VP.z, l = Math.hypot(dx, dy, dz) || 1; QP.setFromUnitVectors(VS.set(1, 0, 0), M3v.set(dx / l, dy / l, dz / l)); if (dx > 0.05) P.setQ(B.arrow, QP.x, QP.y, QP.z, QP.w); }
}
const M3v = new THREE.Vector3(); void M3;

// ---------- плуване ----------
const A1 = new Float32Array(83), W1 = [0];
/** Тялото ляга по посоката; под вода носът следва изкачването и спускането. */
export function swimPose(o, P, dt, w, sp) {
  const c = clips, dive = o.anim === 'dive' ? 1 : 0, all = Math.hypot(sp, dive ? o.vy : 0), go = smooth(0.35, 1.3, all); o.wDive = damp(o.wDive || 0, dive, 5, dt); o.wGo = damp(o.wGo || 0, go, 4.5, dt); o.wFast = damp(o.wFast || 0, sp > 1.9 ? 1 : 0, 3, dt);
  o.swP = (o.swP || 0) + dt * (0.72 + 0.13 * Math.min(4.5, all)); A1.fill(0); W1[0] = 0; const d = o.wDive, m = o.wGo; o.swC = o.swP % c.swim.dur / c.swim.dur;
  addClip(A1, W1, c.swim, o.swP, (1 - d) * m * o.wFast); addClip(A1, W1, c.breast, o.swP, (1 - d) * m * (1 - o.wFast)); addClip(A1, W1, c.tread, o.t, (1 - d) * (1 - m)); addClip(A1, W1, c.dive, o.swP, d * m); addClip(A1, W1, c.hover, o.t, d * (1 - m)); applyAcc(P, A1, W1, w);
  const yw = o.sp > 0.5 ? angd(o.moveYaw - o.yawS) : 0, y = o.swY = (o.swY || 0) + angd(yw * smooth(0.3, 1, m) - (o.swY || 0)) * (1 - Math.exp(-6 * dt)); let pit = Math.atan2(-o.vy, Math.max(0.35, o.sp)); if (dive) pit = clamp(pit, -1.25, 1.25); else pit = 0;
  o.swX = damp(o.swX || 0, pit * m, 4, dt); o.swR = damp(o.swR || 0, clamp(-o.yawRate * 0.16, -0.5, 0.5) * m, 4, dt); if (w < 0.02) return; const x = o.swX * w, piv = 1.08, sx = S(x), cx = C(x), py = P.t[1] - piv, pz = P.t[2]; P.t[1] = piv + py * cx - pz * sx; P.t[2] = pz * cx + py * sx; P.addE(0, x, 0, o.swR * w);
  const yy = y * w, tx = P.t[0], tz = P.t[2]; P.t[0] = tx * C(yy) + tz * S(yy); P.t[2] = tz * C(yy) - tx * S(yy); P.addE(0, 0, yy, 0);
}
const vh = new THREE.Vector3(), R = Math.random;
/** Пръски, пяна и мехурчета. pt: точка от кост в света. */
export function swimFx(o, dt, vfx, pt, Q) {
  const p = o.g.position, SP = vfx.SP, m = o.wGo || 0, few = Q === 'low' ? 0.4 : 1;
  if (o.anim === 'dive') { // издишва на пориви, от ръцете също излиза въздух
    const beat = S(o.t * 1.9) > 0.25 ? 1 : 0.12; if (R() < dt * 16 * beat * few) { pt(3, 0, 0.09, 0.15, vh); const s = 0.05 + R() * 0.10; vfx.emit(vh.x, vh.y, vh.z, (R() - 0.5) * 0.35, 0.9 + R() * 0.7, (R() - 0.5) * 0.35, SP.bubble, '#dff6ff', s, s * 1.7, 1.3 + R() * 0.9, { a: 0.85, add: 0.35, spin: 0.4 }); }
    if (m > 0.4 && R() < dt * 12 * few) { const i = R() < 0.5 ? 6 : 10; pt(i, 0, 0, 0, vh); vfx.emit(vh.x, vh.y, vh.z, 0, 0.5, 0, SP.bubble, '#dff6ff', 0.03, 0.06, 0.8, { a: 0.6, add: 0.3 }); } return;
  }
  const Y = p.y + 1.25; // повърхността
  for (const [i, k] of [[6, 'wl'], [10, 'wr']]) { pt(i, i === 6 ? 0.1 : -0.1, 0, 0, vh); const y = vh.y - Y, was = o[k] ?? y; o[k] = y; if (was > 0.02 && y <= 0.02 && m > 0.3) { for (let q = 0; q < 7 * few; q++) { const a = R() * 6.28, v = 0.4 + R() * 0.9; vfx.emit(vh.x, Y + 0.03, vh.z, S(a) * v, 1.1 + R() * 1.5, C(a) * v, SP.drop, '#e8f8ff', 0.055 + R() * 0.05, 0.03, 0.42 + R() * 0.2, { g: 8, add: 0.25, a: 0.85, spin: 0 }); } vfx.emit(vh.x, Y + 0.05, vh.z, 0, 0.3, 0, SP.smoke, '#f2fbff', 0.16, 0.6, 0.45, { add: 0.15, a: 0.5 }); vfx.ripple?.(vh.x, Y + 0.02, vh.z, 0.75); } }
  if (m > 0.3) { if (R() < dt * 26 * few * m * (0.4 + 0.6 * (o.wFast || 0))) { pt(R() < 0.5 ? 15 : 19, 0, 0, 0, vh); vfx.emit(vh.x, Y + 0.03, vh.z, (R() - 0.5) * 0.9, 0.9 + R() * 1.3, (R() - 0.5) * 0.9, SP.drop, '#e8f8ff', 0.05, 0.03, 0.4, { g: 8, add: 0.25, a: 0.8, spin: 0 }); if (R() < 0.45) vfx.emit(vh.x, Y + 0.04, vh.z, 0, 0.1, 0, SP.smoke, '#f2fbff', 0.18, 0.7, 0.6, { add: 0.12, a: 0.42 }); } }
  o.ripT = (o.ripT || 0) - dt; if (o.ripT <= 0) { o.ripT = m > 0.3 ? 0.42 : 1.1; vfx.ripple?.(p.x, Y + 0.015, p.z, m > 0.3 ? 1.3 : 1.0); }
}

// ---------- следа от острието ----------
const TN = 14, SUB = 3, POOL = 10, SEG = (TN - 1) * SUB;
/** Обща лента за всички замахвания: един draw call, избледнява след удара. */
export function createTrails(scene) {
  const VN = POOL * (SEG + 1) * 2, pos = new Float32Array(VN * 3), col = new Float32Array(VN * 4), ix = []; for (let t = 0; t < POOL; t++) for (let i = 0; i < SEG; i++) { const a = (t * (SEG + 1) + i) * 2; ix.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(), aP = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), aC = new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', aP); g.setAttribute('aC', aC); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'attribute vec4 aC; varying vec4 vC; void main(){ vC=aC; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec4 vC; void main(){ if(vC.a<.004) discard; gl_FragColor=vec4(vC.rgb,1.);\n#include <colorspace_fragment>\n gl_FragColor=vec4(gl_FragColor.rgb*vC.a,vC.a*.45); }' })); m.frustumCulled = false; m.renderOrder = 16; m.visible = false; scene.add(m);
  const T = Array.from({ length: POOL }, () => ({ n: 0, p: new Float32Array(TN * 6), age: new Float32Array(TN), c: new THREE.Color(), on: false, id: null, a: 1 })); const cr = (a, b, c, d, u) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
  return {
    start(id, color, a = 1) { let t = T.find((q) => !q.on) || T[0]; t.on = true; t.n = 0; t.id = id; t.a = a; t.c.set(color); return t; },
    push(t, a, b) { if (t.n === TN) { t.p.copyWithin(0, 6); t.age.copyWithin(0, 1); t.n--; } const o = t.n * 6, p = t.p; p[o] = a.x; p[o + 1] = a.y; p[o + 2] = a.z; p[o + 3] = b.x; p[o + 4] = b.y; p[o + 5] = b.z; t.age[t.n++] = 0; },
    update(dt) {
      let any = false; for (let k = 0; k < POOL; k++) { const t = T[k]; if (!t.on) continue; any = true; for (let i = 0; i < t.n; i++) t.age[i] += dt; const n = t.n, base = k * (SEG + 1) * 2; if (n && t.age[n - 1] > 0.26) { t.on = false; for (let i = 0; i < (SEG + 1) * 2; i++) col[(base + i) * 4 + 3] = 0; continue; }
        for (let s = 0; s <= SEG; s++) { const v = base + s * 2; if (n < 2) { col[v * 4 + 3] = col[v * 4 + 7] = 0; continue; } const f = Math.min(n - 1.0001, s / SUB), i = Math.floor(f), u = f - i, i0 = Math.max(0, i - 1) * 6, i1 = i * 6, i2 = Math.min(n - 1, i + 1) * 6, i3 = Math.min(n - 1, i + 2) * 6, p = t.p; for (let j = 0; j < 6; j++) pos[v * 3 + j] = cr(p[i0 + j], p[i1 + j], p[i2 + j], p[i3 + j], u);
          const age = t.age[i] + (t.age[Math.min(n - 1, i + 1)] - t.age[i]) * u, al = clamp(1 - age / 0.2, 0, 1) ** 1.6 * t.a * Math.min(1, f * 0.8) * (s > (n - 1) * SUB ? 0 : 1); for (let q = 0; q < 2; q++) { const o = (v + q) * 4; col[o] = lerp(t.c.r, 1, q * 0.55); col[o + 1] = lerp(t.c.g, 1, q * 0.55); col[o + 2] = lerp(t.c.b, 1, q * 0.55); col[o + 3] = al * (q ? 0.62 : 0.02); } } }
      m.visible = any; if (any) aP.needsUpdate = aC.needsUpdate = true;
    } };
}
