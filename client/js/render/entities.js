// Рисуване и анимация на героите, чудовищата и NPC. Всеки герой е един draw call; геометриите и материалът са общи.
import * as THREE from 'three';
import { createLife } from './entities-life.js';
import { ITEMS } from '../../../shared/data/items.js';
import { RACES } from '../../../shared/data/races.js';
import { MOBS } from '../../../shared/data/mobs.js';
import { NPCS } from '../../../shared/data/npcs.js';
import { ABILITIES } from '../../../shared/data/abilities.js';
import { bodyMaterial, uni, L, matsLoaded, setMatQuality } from './models-mat.js';
import { Geo, lerp, smooth } from './models-geo.js';
import { makeSkinned, clips, clipsLoaded, addClip, applyAcc } from './models-rig.js';
import { anatLoaded, LID } from './models-anat.js';
import { humanDef, buildHuman } from './models-human.js';
import { resolveLook, setLookData } from './models-look.js';
import { BEASTS as QUADS } from './models-beasts.js';
import { BEASTS as DRAGONS } from './models-dragon.js';
import { BIPEDS } from './models-biped.js';
import { npcLook, mobLook } from './models-cast.js';
import { gaitState, rootLag, gait, addGait, legsCapture, legsApply, legsFree } from './entities-gait.js';
import { createHoro, horoPoseBody } from './entities-horo.js';
import { createLabels } from './entities-labels.js';
import { createVfx } from './vfx.js';

setLookData(ITEMS, RACES);
const BEASTS = { ...QUADS, ...DRAGONS }, S = Math.sin, C = Math.cos, TAU = Math.PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)); const angd = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const strHash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

// ---------- кеш на геометрии ----------
const cache = new Map(); let tick = 0;
function geoOf(key, make) { let g = cache.get(key); if (!g) { g = { geo: make().build(), refs: 0, used: 0 }; cache.set(key, g); } g.used = ++tick; return g; }
function trimCache(max = 140) { if (cache.size <= max) return; const a = [...cache].filter(([, g]) => g.refs <= 0).sort((x, y) => x[1].used - y[1].used); for (const [k, g] of a.slice(0, cache.size - max)) { g.geo.dispose(); cache.delete(k); } }

/** Описание на модела: какво да се построи и как се движи. */
function modelOf(e) {
  if (e.kind === 'mob') {
    const d = MOBS[e.mob] || {}, m = { shape: 'wolf', color: '#777', color2: '#aaa', scale: 1, ...(d.model || {}), id: e.mob };
    if (m.shape === 'humanoid' || m.shape === 'samodiva') { const a = resolveLook({ ...mobLook(e.mob, m), faceId: e.mob }); return { type: 'human', a, key: a.key, scale: m.scale, glow: m.shape === 'samodiva' ? 0.16 : 0, h: 1.95, r: 1.5 }; }
    const bp = BIPEDS[m.shape]; if (bp) return { type: 'biped', b: bp, m, key: 'b:' + e.mob, scale: m.scale, h: bp.h, r: bp.r, float: m.shape === 'wraith', weapon: m.weapon };
    const b = BEASTS[m.shape] || BEASTS.wolf; return { type: 'beast', b, m, key: 'q:' + e.mob, scale: m.scale, h: b.h, r: b.r, fly: b.fly };
  }
  if (e.kind === 'npc') { const d = NPCS[e.npc] || {}, o = npcLook(e.npc, d); const a = resolveLook({ race: d.race, look: d.look, ...o, bareHead: true, faceId: e.npc }); return { type: 'human', a, key: a.key, scale: 1, h: 1.95, r: 1.5 }; }
  if (e.kind === 'life') { const a = resolveLook(e); return { type: 'human', a, key: a.key, scale: e.scale || 1, h: 1.95, r: 1.5, child: e.child }; }
  const a = resolveLook(e); return { type: 'human', a, key: a.key, scale: 1, h: 1.95, r: 1.5 };
}
const buildFn = (M, q) => M.type === 'human' ? () => buildHuman(M.a, q) : () => M.b.make(M.m, q);
const HORSE = BEASTS.horse, HORSES = [['#6a4428', '#2a1c14'], ['#3a2a20', '#161010'], ['#b8a890', '#efe6d2'], ['#8a5a34', '#e0d0b0']];
const horseModel = (id) => { const c = HORSES[strHash(id) % 4]; return { shape: 'horse', color: c[0], color2: c[1], saddle: true, scale: 1, id: 'mount' }; };

// ---------- избор на удар ----------
const ATK = { sword: ['sliceD', 'sliceH', 'chop'], axe: ['chop', 'sliceD'], big: ['chop2', 'slice2'], mace: ['chop', 'sliceH'], club: ['chop', 'sliceD'], hammer: ['chop', 'chop'], pick: ['chop'], sickle: ['sliceH'], dagger: ['stab', 'sliceH'], dual: ['dualSlice', 'dualChop'], spear: ['stab'], pike: ['stab2'], staff: ['castShoot'], bow: ['shoot'], horn: ['chop'], unarmed: ['punch', 'punch', 'kick'] };
const LOOPS = { cast: 'casting', bow: 'aim' };

const A0 = new Float32Array(83), A1 = new Float32Array(83), W0 = [0], W1 = [0], v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const HI = humanDef.ix;

/** Анимация на човешки скелет. s: състоянието на героя; x: клип-ниво. */
function animateHuman(o, dt) {
  const P = o.h.pose, M = o.M, hum = M.type === 'human', k = hum ? 1 : M.b.legK; o.t += dt; P.reset(); A0.fill(0); W0[0] = 0; const c = clips, sp = o.sp / (M.scale * k); const anim = o.anim;
  const dead = anim === 'dead' || o.deadT > 0;
  // --- тегла на походката според истинската скорост ---
  const swim = anim === 'swim' ? 1 : 0, sit = anim === 'sit' ? 1 : 0, ride = o.mounted ? 1 : 0, air = !ride && (anim === 'jump' || o.wasAir && (o.hold = (o.hold || 0) + dt) < 0.2 && !swim && !dead && o.ground && o.g.position.y - o.ground(o.g.position.x, o.g.position.z) > 0.15) ? 1 : 0; if (anim === 'jump') o.hold = 0; o.wSwim = damp(o.wSwim, swim, 8, dt); o.wSit = damp(o.wSit, sit, 5, dt); o.wRide = ride; o.wAir = damp(o.wAir, air, air && (o.airT < 0.12 || !o.wasAir) ? 45 : air ? 18 : 24, dt); { const go = sp > (anim === 'idle' ? 2.6 : 0.25) && !dead && !(anim === 'dance' && o.hw) ? 1 : 0; o.wMove = damp(o.wMove, go, go ? 10 : 13, dt); }
  const combat = o.combatT > 0 && !sit && !swim; o.wCombat = damp(o.wCombat, combat ? 1 : 0, 6, dt); o.wBlock = damp(o.wBlock, anim === 'block' ? 1 : 0, 14, dt);
  const base = (1 - o.wSwim) * (1 - o.wSit) * (1 - o.wRide), mv = o.wMove * base, id = (1 - o.wMove) * base, g = o.gait || (o.gait = gaitState());
  if (!c.idle || !c.jog) { o.phase = (o.phase + sp / 2 * dt) % 1; g.adv = 0; return simplePose(o, P); }
  if (o.wMove < 0.04) o.phase = 0.52; gait(o, g, sp, g.adv / (M.scale * k), dt, sp > 0.4 ? angd(o.moveYaw - o.yawS) : 0); g.adv = 0;
  const wk = o.und ? c.walkSk : c.walk; const rest = o.und ? c.idleSk : c.idle; const cs = M.a?.kind === 'bow' ? c.idleBow : M.a?.twoHand ? c.idle2h : c.idleC;
  addClip(A0, W0, rest, o.t * o.idleRate + o.seed, id * (1 - o.wCombat)); addClip(A0, W0, cs, o.t + o.seed, id * o.wCombat);
  addGait(o, g, A0, W0, mv, o.und);
  if (o.wSwim > 0.01) { const m = o.wMove; addClip(A0, W0, c.swim, o.t * (0.8 + sp * 0.1), o.wSwim * m); addClip(A0, W0, c.tread, o.t, o.wSwim * (1 - m)); } if (o.wSit > 0.01) addClip(A0, W0, c.sit, o.t, o.wSit); if (o.wRide) addClip(A0, W0, c.ride, o.t, 1);
  applyAcc(P, A0, W0, 1);
  // --- крака: стъпалата се запомнят преди тялото да се наклони и приклекне ---
  const legsW = hum && !dead && o.near ? base * (1 - o.wAir) * (1 - (o.act?.full ? 1 : 0)) * (o.hw ? 1 - Math.min(1, o.hw * 1.2) : 1) : 0; g.w = legsW < 0.02 ? 0 : legsW < (g.w || 0) ? legsW : Math.min(legsW, (g.w || 0) + dt * 7); const lf = g.w > 0.02;
  // --- скок: отскок → полет → кацане ---
  if (air && !o.wasAir) { o.airT = 0; o.landT = 9; o.leap = smooth(2, 4.5, sp) * (g.back ? 0 : 1); } if (!air && o.wasAir && o.airT > 0.12) { o.landT = 0; o.phase = 0; } o.wasAir = !!air; o.airT += dt; o.landT += dt;
  if (o.wAir > 0.01) { A1.fill(0); W1[0] = 0; const u = o.airT; addClip(A1, W1, c.hop, u, 1.0001 - o.leap); addClip(A1, W1, c.leap, u, o.leap); applyAcc(P, A1, W1, o.wAir); }
  if (o.landT < c.jump2.dur && !dead) { const u = o.landT / c.jump2.dur, w = Math.min(1, u * 7) * (1 - smooth(0.6, 1, u)) * (1 - 0.72 * o.wMove); A1.fill(0); W1[0] = 0; addClip(A1, W1, c.jump2, o.landT, 1); applyAcc(P, A1, W1, w); }
  // --- блок, заклинание, действие ---
  if (o.wBlock > 0.01) { A1.fill(0); W1[0] = 0; addClip(A1, W1, c.blockL, o.t, 1); applyAcc(P, A1, W1, o.wBlock, 1); }
  o.wCast = damp(o.wCast, o.cast ? 1 : 0, 9, dt); if (o.wCast > 0.01) { A1.fill(0); W1[0] = 0; const l = M.a?.kind === 'bow' && o.castBow ? c.aim : c.casting; addClip(A1, W1, l, o.t, 1); applyAcc(P, A1, W1, o.wCast, o.wMove > 0.3 || o.wRide ? 1 : 0); }
  if (o.act) { const a = o.act; a.t += dt * a.rate; const u = a.t / a.c.dur, w = a.hold ? Math.min(1, a.t / 0.14) : Math.min(1, a.t / (a.fin || 0.09)) * (1 - smooth(1 - (a.fout || 0.22), 1, u)); if (u >= 1 && !a.hold && !a.c.loop || a.c.loop && a.t > (a.dur || 1e9)) o.act = null; else { A1.fill(0); W1[0] = 0; addClip(A1, W1, a.c, a.t, 1); const legs = a.full ? 1 : (1 - o.wMove) * (1 - o.wRide) * (1 - o.wSwim) * (1 - o.wAir); applyAcc(P, A1, W1, w, 1); if (legs > 0.02) applyAcc(P, A1, W1, w * legs, 2); } }
  if (lf) legsCapture(P);
  if (air) o.fall = Math.min(o.fall || 0, o.vy); else if (o.landT < 0.62 && o.fall < -3) { const fd = 0.34 + 0.28 * clamp(-o.fall / 14, 0, 1), u = Math.min(1, o.landT / fd), w = clamp(-o.fall / 10.5, 0.25, 1.15) * (1 - 0.35 * o.wMove) * S(Math.min(1, u * 2.2) * Math.PI * 0.5) * (1 - smooth(0.25, 1, u)); P.t[1] -= (lf ? 0.24 : 0.19) * w; P.addE(1, 0.32 * w); P.addE(2, 0.16 * w); P.addE(3, -0.26 * w); P.addE(4, 0.25 * w, 0, 0.30 * w); P.addE(8, 0.25 * w, 0, -0.30 * w); if (!lf) for (const i of [12, 16]) { P.addE(i, -0.72 * w); P.addE(i + 1, 1.22 * w); P.addE(i + 2, -0.50 * w); } } else o.fall = 0;
  if (dead) { o.deadT += dt; const d = c.deathA; A1.fill(0); W1[0] = 0; addClip(A1, W1, d, Math.min(d.dur - 0.01, o.deadT), 1); applyAcc(P, A1, W1, Math.min(1, o.deadT * 9)); if (hum || o.und) settle(P, smooth(0.25, 0.75, o.deadT), o.und); } else {
    // --- процедурно: дишане, накланяне, поглед ---
    const hot = o.exert; const rate = lerp(0.27, 0.85, hot); o.breath = (o.breath + rate * dt) % 1; const b = o.breath < 0.42 ? smooth(0, 1, o.breath / 0.42) : 1 - smooth(0, 1, (o.breath - 0.42) / 0.58), amp = o.und ? 0.15 : (1.25 + hot * 1.35) * (1 - 0.45 * o.wMove); const bb = (b - 0.4) * amp; o.breathV = b;
    P.addE(1, 0.010 * bb); P.addE(2, -0.052 * bb); P.addE(3, 0.036 * bb); P.t[4 * 3 + 1] += 0.0135 * bb; P.t[8 * 3 + 1] += 0.0135 * bb; P.t[4 * 3] += 0.004 * bb; P.t[8 * 3] -= 0.004 * bb; P.addE(4, 0, 0, 0.030 * bb); P.addE(8, 0, 0, -0.030 * bb); if (hum) P.s[2] = 1 + 0.020 * bb; if (hot > 0.35 && o.wMove < 0.4) { const w = (hot - 0.35) * (1 - o.wMove); P.addE(1, 0.22 * w); P.addE(3, -0.12 * w); }
    if (Math.abs(o.legYaw) > 0.02 && !o.wRide) { const h = o.legYaw * mv * lerp(0.85, 0.5, g.w); P.addE(0, 0, h, 0); P.addE(1, 0, -h * 0.5, 0); P.addE(2, 0, -h * 0.42, 0); }
    const roll = clamp(-g.as * 0.013, -0.26, 0.26), pit = clamp(g.af * 0.0085, -0.24, 0.26); { const h = Math.min(dt, 0.04); o.pv = (o.pv || 0) + ((pit - o.pitch) * 95 - (o.pv || 0) * 11.5) * h; o.pitch += o.pv * h; o.lv = (o.lv || 0) + ((roll - o.lean) * 95 - (o.lv || 0) * 13) * h; o.lean += o.lv * h; } if (o.wSwim < 0.5) { P.addE(0, o.pitch, 0, o.lean); P.addE(3, -o.pitch * 0.6, 0, -o.lean * 0.6); const br = g.br = damp(g.br || 0, clamp((-g.af - 6) / 26, 0, 1), 14, dt); if (br > 0.01 && lf) { P.t[1] -= 0.10 * br; P.addE(1, 0.10 * br); P.addE(4, 0, 0, 0.22 * br); P.addE(8, 0, 0, -0.22 * br); } }
    o.look = damp(o.look, o.lookYaw, 5, dt); o.lookP = damp(o.lookP, o.lookPitch, 5, dt); const lk = o.look * (o.act?.full ? 0 : 1); P.addE(2, 0, lk * 0.25, 0); P.addE(3, o.lookP, lk * 0.6 + 0.0, 0);
  }
  if (hum && o.wAir > 0.01 && o.airT < 0.3 && !dead && o.ground && o.vy > 0) { const h = o.g.position.y - o.ground(o.g.position.x, o.g.position.z); if (h > 0 && h < 1.6) P.t[1] -= h / M.scale * (1 - smooth(0.05, 0.27, o.airT)); }
  if (hum) { P.t[10] -= 0.020; const wp = M.a.weapon; if (wp && !dead) { const w = (1 - o.wCombat) * (1 - o.wCast) * (1 - o.wBlock) * (o.act ? 0 : 1); o.wAim = damp(o.wAim || 0, w, 10, dt); const kd = o.wSwim > 0.5 ? 'swim' : wp.kind === 'staff' ? 'staff' : wp.kind === 'spear' ? 'spear' : wp.kind === 'bow' ? 'bow' : 'blade', pole = kd === 'staff' || kd === 'spear'; if (pole) { P.addE(8, -0.42 * o.wAim * (1 - o.wMove * 0.6), 0, 0.10 * o.wAim); } if (kd === 'blade') { const rn = smooth(3, 5.5, sp) * mv * (1 - g.wBack), sw = -C(o.phase * Math.PI * 2), e = lerp(-0.81, 0.62 - 0.50 * sw, rn), t = AIM.blade; t[0] = lerp(-0.10, -0.30, rn); t[1] = S(e); t[2] = C(e); if (o.wAir > 0.02) { t[1] = lerp(t[1], -0.62, o.wAir); t[2] = lerp(t[2], 0.45, o.wAir); t[0] = lerp(t[0], -0.6, o.wAir); } }
    aimWeapon(P, kd, wp.kind === 'bow', o.wAim); if (wp.dual) aimWeapon(P, kd === 'swim' ? kd : 'blade', true, o.wAim); } }
  if (M.child) { P.s[3] = 1.44; P.s[4] = P.s[8] = 0.76; P.s[12] = P.s[16] = 0.80; P.t[1] = P.t[1] * 0.806; P.t[10] -= 0.016; P.t[12] *= 0.76; P.t[24] *= 0.76; P.t[13] -= 0.046; P.t[25] -= 0.046; } if (hum && M.a.yoke) for (const [i, g] of [[4, 1], [8, -1]]) { P.setE(i, 0.1, g * -0.35, g * -0.75); P.setE(i + 1, 0, g * -0.7, g * 1.35); }
  if (lf) legsApply(o, g, P, dt, g.w, o.ground, M.child ? 0.8 : 0); else legsFree(g, dt);
  if (hum && o.hw > 0.001 && !dead) horoPoseBody(o, P, dt, smooth(0, 1, o.hw), o.tMs); else if (o.hHid) { P.s[7] = P.s[11] = 1; o.hHid = false; }
  if (!hum) { P.t[1] *= k; if (M.float) wraithExtras(o, P, dt); else bipedExtras(o, P); }
  else humanExtras(o, P, dt, dead);
}
/** Падналият ляга до земята: тялото слиза, а глезените и китките се повдигат, за да не потъват. */
const LIMB = [[12, 14], [16, 18], [4, 6], [8, 10]];
function settle(P, w, bones) {
  const q = P.q; if (bones) for (const [i, k] of [[13, 1], [17, 0.9], [12, 0.85], [16, 0.75], [14, 0.6], [18, 0.6]]) { const o = i * 4, e = 1 - w * k; q[o] *= e; q[o + 1] *= e; q[o + 2] *= e; q[o + 3] = q[o + 3] * e + (q[o + 3] < 0 ? -1 : 1) * w * k; const l = Math.hypot(q[o], q[o + 1], q[o + 2], q[o + 3]) || 1; for (let j = 0; j < 4; j++) q[o + j] /= l; }
  P.solve(); const W = P.w, lo = Math.min(W[13], W[2 * 16 + 13], W[3 * 16 + 13]) - (bones ? 0.12 : 0.135); if (lo > 0) P.t[1] -= lo * w; const d = lo > 0 ? lo * w : 0;
  for (const [a, b] of LIMB) { const A = a * 16 + 12, E = b * 16 + 12, up = (a > 11 ? 0.07 : 0.05) - (W[E + 1] - d); if (up <= 0) continue; const L = Math.hypot(W[A] - W[E], W[A + 1] - W[E + 1], W[A + 2] - W[E + 2]); P.addE(a, -w * Math.asin(Math.min(0.95, up / L))); }
}
/** Насочва оръжието, когато ръката почива: тоягите стоят изправени, остриетата сочат надолу и напред. */
const AIM = { staff: [-0.05, 1, 0.12], spear: [-0.04, 1, 0.10], bow: [0.10, 0.62, 0.78], swim: [0.15, -0.35, -0.92], blade: [-0.10, -0.72, 0.69] }, CH_R = [0, 1, 2, 8, 9, 10], CH_L = [0, 1, 2, 4, 5, 6];
function qm(o, a0, a1, a2, a3, b0, b1, b2, b3) { o[0] = a3 * b0 + a0 * b3 + a1 * b2 - a2 * b1; o[1] = a3 * b1 - a0 * b2 + a1 * b3 + a2 * b0; o[2] = a3 * b2 + a0 * b1 - a1 * b0 + a2 * b3; o[3] = a3 * b3 - a0 * b0 - a1 * b1 - a2 * b2; }
const q1 = [0, 0, 0, 1], q2 = [0, 0, 0, 1];
function aimWeapon(P, kind, left, w) {
  if (w < 0.02) return; const T = AIM[kind] || AIM.blade, ch = left ? CH_L : CH_R, q = P.q, sl = (left ? 7 : 11) * 4, hd = ch[5]; q1[0] = q1[1] = q1[2] = 0; q1[3] = 1; for (let i = 0; i < 5; i++) { const a = ch[i] * 4; qm(q2, q1[0], q1[1], q1[2], q1[3], q[a], q[a + 1], q[a + 2], q[a + 3]); q1[0] = q2[0]; q1[1] = q2[1]; q1[2] = q2[2]; q1[3] = q2[3]; }
  const p0 = q1[0], p1 = q1[1], p2 = q1[2], p3 = q1[3], h = hd * 4; qm(q2, p0, p1, p2, p3, q[h], q[h + 1], q[h + 2], q[h + 3]); qm(q1, q2[0], q2[1], q2[2], q2[3], q[sl], q[sl + 1], q[sl + 2], q[sl + 3]); const x = q1[0], y = q1[1], z = q1[2], ww = q1[3];
  v1.set(2 * (x * z + ww * y), 2 * (y * z - ww * x), 1 - 2 * (x * x + y * y)); v2.set(T[0] * (left ? -1 : 1), T[1], T[2]).normalize(); if (kind === 'staff' || kind === 'spear' || kind === 'bow') { if (v1.y < -0.2 && kind === 'bow') v2.negate(); } QA.setFromUnitVectors(v1, v2); QB.identity().slerp(QA, w); QC.set(p0, p1, p2, p3); QA.copy(QC).invert().multiply(QB).multiply(QC); P.preQ(hd, QA.x, QA.y, QA.z, QA.w);
}
const QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), QC = new THREE.Quaternion();
const fwd = (P, i) => { const q = P.q, a = i * 4, x = q[a], y = q[a + 1], z = q[a + 2], w = q[a + 3]; return Math.atan2(-2 * (y * z + w * x), 1 - 2 * (x * x + z * z)); }; // ъгъл напред на бедрото
/** Пружини: плащ, коса, поли; клепачи. */
function humanExtras(o, P, dt, dead) {
  const sp = o.sp, B = HI; const a = fwd(P, B.thighL), b = fwd(P, B.thighR); const f = Math.max(a, b, 0), r = Math.min(a, b, 0); o.sk = o.sk ?? f; o.sk = Math.max(f, damp(o.sk, f, 14, dt)); o.sr = o.sr ?? r; o.sr = Math.min(r, damp(o.sr, r, 12, dt)); const hp = 0; P.setE(B.skF, -o.sk * 1.0 - 0.03 + hp, 0, 0); P.setE(B.skB, -o.sr * 1.0 + 0.02 + Math.min(0.35, sp * 0.03), 0, 0);
  // пружина за висящото
  const st = Math.min(dt, 0.05); const lv = o.mounted ? 0 : angd(o.moveYaw - o.yawS), fs = sp * C(lv), ss = sp * S(lv); const want = dead ? 0 : clamp((fs < 0 ? 0.32 * Math.min(1, -fs) : 1.02 * (1 - Math.exp(-fs * 0.21))) - o.vy * 0.05, -0.1, 0.95); o.cv += ((want - o.cx) * 55 - o.cv * 9) * st; o.cx += o.cv * st; const side = clamp(o.yawRate * 0.05 - ss * 0.07, -0.5, 0.5); o.sv += ((side - o.cy) * 50 - o.sv * 8) * st; o.cy += o.sv * st;
  const fl = 0.02 + Math.min(0.11, sp * 0.016), t = o.t, cr = dead ? 0 : o.act?.c === clips.roll ? 0.12 : 1, sitC = o.wSit * 0.5 + o.wRide * 0.25; o.fp = ((o.fp || 0) + dt * (2.6 + Math.min(9, sp) * 1.25)) % 6.28319; const wv = Math.min(1, sp / 7), fp = o.fp; const cw = P.w, cyw = dead ? 0 : clamp(Math.atan2(cw[2 * 16 + 8], cw[2 * 16 + 10]), -0.8, 0.8) * -0.8 * Math.min(1, o.cx * 1.2); P.setE(B.cape1, Math.max(0.02 + 0.17 * o.wAir, o.cx * 0.78 + 0.05 + sitC - r * 0.3 * (1 - wv) + S(fp) * (0.012 + 0.07 * wv)) * cr, cyw, o.cy * 0.4 + S(t * 3.1) * fl * 0.4); P.setE(B.cape2, (o.cx * 0.05 * (1 - wv) - 0.10 * wv + S(fp - 1.7) * (0.015 + 0.20 * wv)) * cr, 0, o.cy * 0.3); P.setE(B.cape3, (o.cx * 0.05 * (1 - wv) - 0.12 * wv + S(fp - 3.4) * (0.02 + 0.30 * wv)) * cr, 0, o.cy * 0.25); P.s[B.cape1] = 1 + 0.02 * (0.12 + 0.88 * wv) * (dead ? 0 : 1);
  P.setE(B.hair1, clamp(o.cx * 0.55 + S(t * 6 + 1) * fl * 0.6, -0.1, 0.8), 0, o.cy * 0.5 + S(t * 2.3) * 0.02); P.setE(B.hair2, clamp(o.cx * 0.35 + S(t * 6 - 0.4) * fl, -0.15, 0.6), 0, o.cy * 0.4);
  o.blink -= dt; let e = 0; if (dead) e = 1; else if (o.blink < 0.14) { e = S(clamp(1 - o.blink / 0.14, 0, 1) * Math.PI); if (o.blink <= 0) o.blink = 1.8 + ((S(o.t * 91.7) + 1) * 2.1); } P.setE(B.lids, e * LID() - (o.M.a?.f || o.M.child ? 0 : 0.10 * (1 - e)), 0, 0); if (!dead) { o.sac = (o.sac || 0) - dt; if (o.sac <= 0) { o.sac = 0.5 + 1.6 * Math.abs(S(o.t * 37.1)); o.sx = 0.13 * S(o.t * 71.3); o.sy = 0.05 * S(o.t * 53.9); } const ey = clamp((o.lookYaw - o.look) * 0.9 + o.sx * (o.combatT > 0 ? 0.3 : 1), -0.42, 0.42), ex = clamp((o.lookPitch - o.lookP) * 0.9 + o.sy, -0.25, 0.25); o.ex = damp(o.ex || 0, ex, 28, dt); o.ey = damp(o.ey || 0, ey, 28, dt); P.setE(B.eyeL, o.ex, o.ey, 0); P.setE(B.eyeR, o.ex, o.ey, 0); }
}
function bipedExtras(o, P) { const B = P.def.ix, t = o.t; P.setE(B.jaw, 0.10 + 0.05 * S(t * 1.6) + (o.act && o.act.atk ? 0.45 * S(clamp(o.act.t / o.act.c.dur, 0, 1) * Math.PI) : 0) + (o.cast ? 0.4 : 0), 0, 0); P.setE(B.tl1, 0.1, S(t * 2) * 0.2, 0); P.setE(B.tl2, 0.1, S(t * 2 - 0.8) * 0.3, 0); }
function wraithExtras(o, P, dt) { const B = P.def.ix, t = o.t, sp = Math.min(1, o.sp / 5); P.t[1] = 0.95 + (o.deadT ? 0 : 0.16 + 0.07 * S(t * 1.7)); P.t[0] = 0; P.t[2] = 0; P.setE(0, 0.12 + sp * 0.3, S(t * 0.7) * 0.06, S(t * 1.1) * 0.05); for (let i = 0; i < 3; i++) P.setE(B['w' + (i + 1)], 0.10 + sp * 0.28 + 0.16 * S(t * 2.4 - i), 0.45 * S(t * 1.5 - i * 0.6), 0.16 * C(t * 2.0 - i)); void dt; if (o.deadT) P.t[1] = Math.max(0.2, 1.0 - o.deadT); }
/** Резерва без записани клипове. */
function simplePose(o, P) { const w = o.phase * TAU, m = o.wMove, run = Math.min(1, o.sp / 6); const a = 0.8 * m * (0.5 + run * 0.5); P.setE(4, 0, 0, -1.4); P.setE(8, 0, 0, 1.4); P.setE(12, -S(w) * a, 0, 0); P.setE(16, S(w) * a, 0, 0); P.setE(13, (1 + C(w)) * a * 0.7, 0, 0); P.setE(17, (1 - C(w)) * a * 0.7, 0, 0); P.addE(4, S(w) * a, 0, 0); P.addE(8, -S(w) * a, 0, 0); P.setE(2, 0.03 * S(o.t * 1.8), 0, 0); if (o.M.type === 'human') humanExtras(o, P, 0.016, false); }
function animateBeast(o, dt) {
  const st = o.st, M = o.M; o.t += dt; st.t = o.t; const sp = o.sp / M.scale; st.speed = damp(st.speed, sp, 9, dt); st.phase = (st.phase + st.speed / Math.max(0.15, M.b.stride(st.speed)) * dt) % 1; if (o.act) { o.act.t += dt; const u = o.act.t / o.act.dur; st.atk = u >= 1 ? -1 : u; if (u >= 1) o.act = null; } st.cast = damp(st.cast || 0, o.cast ? 1 : 0, 7, dt); st.alert = o.combatT > 0; st.hitN = damp(st.hitN || 0, 0, 6, dt); if (o.anim === 'dead' || o.deadT > 0) { o.deadT += dt; st.dead = Math.min(1, o.deadT / 0.75); st.speed = 0; } else st.dead = 0; o.h.pose.reset(); M.b.pose(o.h.pose, st);
}

export function createEntityRenderer({ scene, camera, heightAt, quality = 'medium' }) {
  const ents = new Map(), group = new THREE.Group(); group.name = 'entities'; scene.add(group); const labels = createLabels({ scene, camera }), vfx = createVfx({ scene, heightAt, quality }); vfx.setCamera?.(camera);
  let Q = quality, target = null, frame = 0, time = 0, selfId = null, shake = 0; const queue = []; let crowd = 1; const LODQ = { low: [0.55, 0.32], medium: [0.72, 0.37], high: [1, 0.55], ultra: [1.35, 0.8] };
  setMatQuality(quality); let ready = false; Promise.all([clipsLoaded(), matsLoaded(), anatLoaded()]).then(() => { ready = true; });
  const blob = blobShadows(scene); const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere();

  function spawn(e) {
    if (ents.has(e.id)) remove(e.id); const seed = (strHash(e.id) % 997) / 997 * 7; const g = new THREE.Group(); g.position.set(e.x, e.y, e.z); g.rotation.y = e.yaw || 0; group.add(g); if (e.self) selfId = e.id;
    const o = { id: e.id, e: { ...e }, g, h: null, M: null, lod: -1, gref: null, t: seed, seed, sp: 0, anim: e.dead || e.hp === 0 && e.kind !== 'npc' ? 'dead' : e.anim || 'idle', yawS: e.yaw || 0, yaw: e.yaw || 0, moveYaw: e.yaw || 0, yawRate: 0, accel: 0, vy: 0, px: e.x, py: e.y, pz: e.z, phase: seed % 1, idleRate: 0.92 + (seed % 1) * 0.16, wSwim: 0, wSit: 0, wRide: 0, wAir: 0, wMove: 0, wCombat: 0, wBlock: 0, wCast: 0, legYaw: 0, airT: 9, landT: 9, deadT: 0, combatT: 0, exert: 0, breath: seed % 1, breathV: 0, lean: 0, pitch: 0, look: 0, lookYaw: 0, lookP: 0, lookPitch: 0, cx: 0, cv: 0, cy: 0, sv: 0, blink: 1 + seed % 3, act: null, cast: null, mounted: false, flash: 0, fcol: [1, 1, 1], alpha: 1, tint: null, acc: 0, dist: 0, dirty: true, st: { t: 0, phase: seed % 1, speed: 0, atk: -1, cast: 0, dead: 0, seed }, auras: new Set((e.auras || []).map((a) => a.aura || a.id)) };
    if (o.anim === 'dead') o.deadT = 5; ents.set(e.id, o); if (e.kind === 'grave') { grave(o); return; } remodel(o); if (e.mounted) mount(o, true); if (e.cast) o.cast = e.cast; auraLook(o);
  }
  function grave(o) { const G = geoOf('grave', () => { const g = new Geo(1); g.set('#8a857a', L.stone, 0, 0, 1.4); g.box([0, 0.55, 0], [0.55, 1.1, 0.16], { b: 0.04 }); g.ball([0, 1.10, 0], [0.275, 0.18, 0.08], { n: 14, h: 8 }); g.set('#4a3a28', L.stone, 0, 0, 2).ball([0, 0.0, 0.55], [0.45, 0.20, 0.75], { n: 14, h: 7 }); g.set('#e8d8a0', L.plain, 0, 0.5); g.box([0, 0.85, 0.085], [0.03, 0.30, 0.02], { b: 0.004 }); for (const s of [1, -1]) { g.box([s * 0.11, 0.85, 0.085], [0.03, 0.30, 0.02], { b: 0.004 }); g.tube([[0, 0.9, 0.088], [s * 0.06, 1.0, 0.088]], 0.014, { n: 4 }); } return { build: () => g.build(false) }; }); G.refs++; o.gref = G; o.M = { h: 1.4, r: 1.2, scale: 1, type: 'grave' }; const m = new THREE.Mesh(G.geo, bodyMaterial); m.castShadow = true; o.g.add(m); }
  function remodel(o) { const M = modelOf(o.e); if (o.M && o.M.key === M.key) return; if (o.M && o.h && o.M.type !== M.type) dropBody(o); o.M = M; o.und = M.m?.shape === 'skeleton'; o.lod = -1; o.dirty = true; if (!queue.includes(o)) queue.push(o); }
  function dropBody(o) { if (o.h) { o.g.remove(o.h.mesh); o.h.dispose(); o.h = null; } if (o.gref) { o.gref.refs--; o.gref = null; } }
  function setLod(o, lod) { const M = o.M, q = LODQ[Q][lod], key = M.key + '|' + q; const g = geoOf(key, buildFn(M, q)); g.refs++; if (o.gref) o.gref.refs--; o.gref = g; o.lod = lod; o.dirty = false; if (!o.h) { const def = M.type === 'human' ? humanDef : M.b.def; o.h = makeSkinned(g.geo, def, bodyMaterial, M.r * 1.25, M.h * 0.5); o.h.mesh.scale.setScalar(M.scale); o.h.mesh.receiveShadow = true; o.g.add(o.h.mesh); if (M.glow) o.fcol = [0.75, 0.95, 1]; } else o.h.mesh.geometry = g.geo; o.first = true; }
  function mount(o, on) { if (on === o.mounted) return; o.mounted = on; if (on) { const m = horseModel(o.id), k = 'mount:' + m.color, g = geoOf(k + Q, () => HORSE.make(m, Q === 'ultra' ? 1.25 : Q === 'high' ? 1 : 0.6)); g.refs++; o.hg = g; o.hh = makeSkinned(g.geo, HORSE.def, bodyMaterial, 2.2, 1.1); o.hh.mesh.receiveShadow = true; o.g.add(o.hh.mesh); o.hst = { t: 0, phase: 0, speed: 0, atk: -1, cast: 0, dead: 0, seed: o.seed, alert: true }; vfx.smoke(o.g.position.x, o.g.position.y, o.g.position.z, 12, 1.5, '#d8d0c0'); } else if (o.hh) { o.g.remove(o.hh.mesh); o.hh.dispose(); o.hg.refs--; o.hh = null; if (o.h) o.h.mesh.position.y = 0; } }
  function patch(id, f) { const o = ents.get(id); if (!o) return; Object.assign(o.e, f); if (o.M?.type === 'grave') return; if (f.race || f.classId || f.look || f.equip || f.mob || f.npc) remodel(o); if ('mounted' in f) mount(o, !!f.mounted); if ('cast' in f) { o.cast = f.cast || null; } if (f.auras) { o.auras = new Set(f.auras.map((a) => a.aura || a.id)); auraLook(o); } if ('dead' in f && !f.dead || f.anim && f.anim !== 'dead' && o.deadT) revive(o); if (f.dead) { o.anim = 'dead'; } if ('target' in f && f.target && o.e.kind === 'mob') o.combatT = 6; o.lbl = true; }
  function auraLook(o) { let a = 1, tint = null; for (const id of o.auras) { if (/stealth|shadow|sianka|syanka|invis|skrit/.test(id)) a = 0.38; else if (/frost|ice|chill|freez|led/.test(id)) tint = [0.45, 0.75, 1, 0.42]; else if (/poison|venom|otrov/.test(id)) tint = [0.45, 0.9, 0.3, 0.32]; else if (/burn|fire|ember|zhar/.test(id)) tint = [1, 0.45, 0.15, 0.28]; else if (/fury|rage|yarost|enrage/.test(id)) tint = [1, 0.25, 0.15, 0.25]; } o.alphaT = a; o.tint = tint; }
  function revive(o) { o.deadT = 0; if (o.anim === 'dead') o.anim = 'idle'; o.act = null; }
  function remove(id) { const o = ents.get(id); if (!o) return; mount(o, false); dropBody(o); group.remove(o.g); labels.drop(o); ents.delete(id); if (target === id) target = null; const i = queue.indexOf(o); if (i >= 0) queue.splice(i, 1); }
  function setTransform(id, x, y, z, yaw, anim, speed) { const o = ents.get(id); if (!o) return; o.g.position.set(x, y, z); o.yaw = yaw || 0; if (anim) { if (anim !== 'dead' && o.anim === 'dead') revive(o); o.anim = anim; } o.spIn = speed || 0; }
  function action(o, name, opt = {}) { if (!o || !o.M || o.anim === 'dead') return; if (o.M.type === 'beast') { o.act = { t: 0, dur: opt.dur || 0.75 }; return; } const c = clips[name]; if (!c) return; const len = opt.len || c.dur; o.act = { c, t: 0, rate: c.dur / len, full: opt.full, atk: opt.atk, fin: opt.fin, fout: opt.fout, dur: opt.dur, hold: opt.hold }; }
  function attack(o, weapon) { if (!o?.M) return; o.combatT = 6; const a = o.M.a; let k = weapon || a?.kind || o.M.weapon || 'unarmed'; if (a?.weapon?.big) k = 'big'; else if (a?.weapon?.dual) k = 'dual'; else if (k === 'spear' && a?.twoHand) k = 'pike'; if (o.M.type === 'biped' && !o.M.weapon) k = 'unarmed'; const L2 = ATK[k] || ATK.unarmed; o.n = (o.n || 0) + 1; const n = o.M.type === 'biped' && k === 'unarmed' ? ['sliceH', 'chop'][o.n % 2] : L2[o.n % L2.length]; action(o, n, { len: k === 'big' || k === 'pike' ? 0.95 : k === 'bow' ? 0.9 : 0.72, atk: true }); o.lookT = 0.8; return k; }
  const chest = (o) => (v) => { const p = o.g.position; return v.set(p.x, p.y + o.M.h * 0.55 * o.M.scale + (o.mounted ? 1 : 0), p.z); }, feet = (o) => (v) => v.copy(o.g.position), hand = (o) => (v) => { if (o.h && o.M.type !== 'beast') { const s = o.M.a?.kind === 'bow' ? 7 : 11; o.h.pose.point(s, 0, 0, 0, v); v.multiplyScalar(o.M.scale).add(o.h.mesh.position); const a = o.yawS, x = v.x, z = v.z; v.x = x * C(a) + z * S(a); v.z = -x * S(a) + z * C(a); return v.add(o.g.position); } const p = o.g.position, r = o.M.r * 0.6 * o.M.scale; return v.set(p.x + S(o.yawS) * r, p.y + o.M.h * 0.7 * o.M.scale, p.z + C(o.yawS) * r); };
  const CAST = { projectile: 'castShoot', beam: 'castShoot', strike: 'castRaise', rain: 'castRaise', buff: 'cheer', nova: 'cheer', cone: 'castShoot', charge: 'jumpChop', melee: null };
  function castFx(e) {
    const o = ents.get(e.src), a = ABILITIES[e.ability]; if (!a) return; const T = ents.get(e.tgt), col = a.color || '#ffffff', sc = a.school || 'physical', p = o?.g.position, big = o?.M ? Math.max(1, o.M.scale) : 1; if (!o?.M) return; o.cast = null; o.combatT = a.vfx === 'buff' ? o.combatT : 6; const area = a.area?.radius || a.radius || (typeof a.area === 'number' ? a.area : 0) || 5; const X = e.x ?? T?.g.position.x ?? p.x, Y = e.y ?? T?.g.position.y ?? p.y, Z = e.z ?? T?.g.position.z ?? p.z; const yaw = T && T !== o ? Math.atan2(T.g.position.x - p.x, T.g.position.z - p.z) : Math.hypot(X - p.x, Z - p.z) > 0.5 ? Math.atan2(X - p.x, Z - p.z) : o.yaw; const phys = sc === 'physical';
    const nm = CAST[a.vfx]; if (a.vfx === 'melee' || a.vfx === 'cone' && phys && o.M.a?.kind !== 'bow') { attack(o); } else if (o.M.a?.kind === 'bow' && phys && /projectile|rain|cone/.test(a.vfx)) action(o, 'shoot', { len: 0.55, atk: true }); else action(o, a.anim === 'spin' || a.vfx === 'nova' && phys ? 'spin2' : nm, { len: a.vfx === 'nova' && phys ? 0.9 : a.vfx === 'rain' || a.vfx === 'strike' ? 0.9 : 0.75, atk: true });
    switch (a.vfx) {
      case 'melee': { if (!T) break; const q = chest(T)(v3), d = Math.hypot(q.x - p.x, q.z - p.z) || 1; vfx.slash(p.x + (q.x - p.x) / d * 0.4, p.y + 1.15 * big, p.z + (q.z - p.z) / d * 0.4, yaw, col, Math.min(3.4, Math.max(1.7, d * 0.95)), {}); vfx.burst(q.x, q.y, q.z, sc, col, 0.9, 12); break; }
      case 'charge': { vfx.smoke(p.x, p.y, p.z, 14, 1.4); vfx.burst(X, Y + 0.8, Z, sc, col, 1.4, 20); vfx.nova(X, Y, Z, 2.4, sc, col); break; }
      case 'nova': vfx.nova(p.x, p.y, p.z, area, sc, col); if (phys) vfx.smoke(p.x, p.y, p.z, 14, 1.3); break;
      case 'cone': vfx.cone(p.x, p.y, p.z, yaw, area, a.area?.cone || a.area?.angle || 80, sc, col, o.M.type === 'beast' && big > 1.2 ? o.M.h * big * 0.72 : 0, o.M.type === 'beast' && big > 1.2 ? big * 1.1 : 0); if (phys && o.M.a?.kind !== 'bow') vfx.slash(p.x, p.y + 1.1 * big, p.z, yaw, col, 3); break;
      case 'buff': { const t = T || o; vfx.buff(feet(t), sc, col, Math.min(2, t.M.scale)); if (/wall|shield|icebark|guard|pokrov/.test(e.ability)) vfx.shield(feet(t), col, Math.min(2, t.M.scale)); break; }
      case 'strike': if (/meteor/.test(e.ability)) vfx.meteor(X, Y, Z, col, area); else vfx.strike(X, Y, Z, sc, col, 1.3); break;
      case 'rain': vfx.rain(X, Y, Z, area, sc, col, 1.2); break;
      case 'beam': if (T) vfx.beam(hand(o), chest(T), sc, col, 0.7, 0.34 * big); break;
      case 'projectile': if (T) vfx.proj({ from: hand(o)(new THREE.Vector3()), to: chest(T), dur: (e.travel || 300) / 1000, school: sc, col, size: big, sprite: /web/.test(e.ability) ? 'web' : null }); break;
      default: vfx.burst(X, Y + 1, Z, sc, col);
    }
  }
  function event(e) {
    switch (e.k) {
      case 'castStart': { const o = ents.get(e.src), a = ABILITIES[e.ability]; if (!o) break; o.cast = { ability: e.ability, start: time, end: time + e.dur / 1000 }; o.castBow = a?.school === 'physical'; o.combatT = 6; o.castCol = a?.color || '#fff'; o.castSch = a?.school || 'physical'; break; }
      case 'castStop': { const o = ents.get(e.src); if (o) o.cast = null; break; }
      case 'cast': castFx(e); break;
      case 'swing': { const o = ents.get(e.src), T = ents.get(e.tgt); if (!o?.M) break; const k = attack(o, e.weapon); if (e.weapon === 'bow' && T?.M) vfx.proj({ from: hand(o)(new THREE.Vector3()), to: chest(T), dur: (e.travel || 260) / 1000, school: 'physical', col: '#e8dcc0' }); else if (e.weapon === 'staff' && T?.M) vfx.proj({ from: hand(o)(new THREE.Vector3()), to: chest(T), dur: (e.travel || 260) / 1000, school: 'arcane', col: '#a8d8ff', size: 0.6 }); else if (k !== 'unarmed' && k !== 'staff') { const p = o.g.position; setTimeout(() => { if (ents.has(o.id)) vfx.slash(p.x, p.y + 1.15 * o.M.scale, p.z, o.yawS, '#f4ead0', 1.7 * o.M.scale, { flip: o.n % 2 }); }, 170); } break; }
      case 'dmg': { const o = ents.get(e.tgt), s = ents.get(e.src); if (!o?.M) break; o.combatT = 6; if (s) s.combatT = Math.max(s.combatT, 5); const crit = e.crit, mine = e.src === selfId, me = e.tgt === selfId; const hit = !e.result || e.result === 'hit'; if (hit) { o.flash = o.M.scale * o.M.h > 2.6 ? 0.22 : 0.45; o.st.hitN = 1; const a = e.ability && ABILITIES[e.ability]; const c = chest(o)(v0); if (!a || a.school === 'physical') vfx.burst(c.x, c.y, c.z, 'physical', '#ffe8c0', crit ? 1.2 : 0.7, crit ? 12 : 5); if (!o.act && !o.cast && o.M.type !== 'beast') action(o, o.n % 2 ? 'hitA' : 'hitB', { len: 0.45, fin: 0.05, fout: 0.5 }); if (me && crit) shake = 0.25; } else if (e.result === 'block' && o.M.type === 'human') action(o, 'blockHit', { len: 0.4 }); if (mine || me || o.dist < 30) labels.number(o, hit ? String(Math.round(e.amount)) : e.result === 'dodge' ? 'dodge' : e.result === 'block' ? (e.amount > 0 ? String(Math.round(e.amount)) : 'block') : 'absorb', { crit, col: me ? '#ff6a50' : e.ability ? '#ffd860' : '#ffffff' }); break; }
      case 'heal': { const o = ents.get(e.tgt); if (!o?.M) break; labels.number(o, '+' + Math.round(e.amount), { crit: e.crit, col: '#7cf06a' }); const p = o.g.position; for (let i = 0; i < 6; i++) vfx.emit(p.x + (Math.random() - 0.5) * 0.9, p.y + 0.3 + Math.random() * 1.2, p.z + (Math.random() - 0.5) * 0.9, 0, 0.9, 0, vfx.SP.star, '#a8ff90', 0.2, 0.05, 0.8, {}); break; }
      case 'aura': { const o = ents.get(e.tgt); if (!o) break; if (e.on === false) o.auras.delete(e.aura); else o.auras.add(e.aura); auraLook(o); break; }
      case 'death': { const o = ents.get(e.id); if (!o) break; o.anim = 'dead'; o.e.anim = 'dead'; o.cast = null; o.act = null; o.deadT = Math.max(o.deadT, 0.001); o.lbl = true; break; }
      case 'respawn': { const o = ents.get(e.id); if (!o) break; revive(o); vfx.buff(feet(o), 'holy', '#ffe08a'); break; }
      case 'dodge': { const o = ents.get(e.id); if (!o?.M) break; action(o, 'roll', { full: true, fin: 0.04, fout: 0.12 }); if (e.dx || e.dz) o.rollYaw = Math.atan2(e.dx, e.dz); const p = o.g.position; vfx.smoke(p.x, p.y, p.z, 7, 0.9, '#b8a888'); break; }
      case 'telegraph': vfx.telegraph({ ...e, y: e.y ?? heightAt?.(e.x, e.z) ?? 0 }); break;
      case 'level': { const o = ents.get(e.id); if (!o?.M) break; const p = o.g.position; vfx.buff(feet(o), 'holy', '#ffd860', 1.25); vfx.strike(p.x, p.y, p.z, 'holy', '#ffd860', 1.6); vfx.nova(p.x, p.y, p.z, 4.5, 'holy', '#ffe9a0'); action(o, 'cheer'); o.e.level = e.level; o.lbl = true; break; }
      case 'emote': { const o = ents.get(e.id); if (!o) break; const m = { wave: ['wave', {}], cheer: ['cheer', {}], bow: ['bowE', { full: true }] }[e.emote]; if (m) action(o, m[0], m[1]); break; }
      case 'nodeHit': { const o = ents.get(e.by); if (o) action(o, 'chop', { len: 0.7 }); break; }
      case 'boss': { const o = ents.get(e.id); if (o?.M) { const p = o.g.position; vfx.nova(p.x, p.y, p.z, 9, 'shadow', '#a02a3a'); shake = 0.5; if (o.M.type === 'human') action(o, 'taunt'); } break; }
    }
  }
  const near6 = (o, s) => { if (!s?.M) return null; const a = o.g.position, b = s.g.position; return (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < 42 ? s : null; };
  const life = createLife({ ents, spawn, remove, setTransform, action, vfx, self: () => selfId, quality: () => Q });
  const horo = createHoro({ scene: group, ents });
  function update(dt, timeMs) { life.update(dt, timeMs); horo.begin(dt, timeMs, selfId, heightAt);
    time += dt; frame++; uni.uTime.value = time; void timeMs; const cp = camera.position; pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    if (ready && queue.length) { queue.sort((a, b) => a.dist - b.dist); const t0 = performance.now(); while (queue.length && performance.now() - t0 < 7) { const o = queue.shift(); if (o.dirty && ents.has(o.id)) { try { setLod(o, o.id === selfId || o.dist < 15.5 * (Q === 'low' ? 0.6 : Q === 'ultra' ? 1.9 : Q === 'high' ? 1.4 : 1) * crowd ? 0 : 1); } catch (err) { console.error('Модел', o.M?.key, err); o.dirty = false; } } } trimCache(); }
    { let n = 0; const R = Q === 'low' ? 10 : Q === 'ultra' ? 40 : Q === 'high' ? 24 : 17; for (const o of ents.values()) if (o.h && o.dist < R) n++; crowd = damp(crowd, clamp(16 / Math.max(1, n), 0.45, 1), 2, dt); } /* в тълпа подробният модел остава за най-близките */ blob.begin(); const maxShadow = Q === 'ultra' ? 34 : Q === 'high' ? 40 : Q === 'medium' ? 24 : 0;
    for (const o of ents.values()) {
      const p = o.g.position; o.dist = Math.hypot(p.x - cp.x, p.y - cp.y, p.z - cp.z); if (o.M.type === 'grave') { labels.item(o, target === o.id); continue; }
      // --- движение: гладки производни ---
      { const g = o.gait || (o.gait = gaitState()), hum = o.M.type === 'human' && !o.mounted; o.near = hum && o.h && o.dist < (Q === 'low' ? 9 : Q === 'medium' ? 17 : 40); o.ground = heightAt; rootLag(o, g, dt, p.x - o.px, p.z - o.pz, hum && o.near && o.act?.c !== clips.roll && o.anim !== 'dead' && !o.hw && !o.first); if (hum && o.h) { const a = o.yawS; o.h.mesh.position.x = g.sx * C(a) - g.sz * S(a); o.h.mesh.position.z = g.sz * C(a) + g.sx * S(a); } }
      const ds = o.spIn ?? 0, prev = o.sp; o.sp = damp(o.sp, o.anim === 'dead' ? 0 : ds, 14, dt); o.accel = damp(o.accel, (o.sp - prev) / dt, 8, dt); const mx = p.x - o.px, mz = p.z - o.pz; if (mx * mx + mz * mz > 1e-6) { const my = Math.atan2(mx, mz); o.moveYaw += angd(my - o.moveYaw) * Math.min(1, dt * 14); } o.vy = damp(o.vy, clamp((p.y - o.py) / dt, -15, 15), 10, dt); o.px = p.x; o.py = p.y; o.pz = p.z;
      let ty = o.yaw; if (o.rollYaw != null) { if (o.act?.c === clips.roll) ty = o.rollYaw; else o.rollYaw = null; } const dy = angd(ty - o.yawS), y0 = o.yawS; o.yawS += dy * (1 - Math.exp(-dt * (o.id === selfId ? 22 : 12))); o.yawRate = damp(o.yawRate, (o.yawS - y0) / dt, 9, dt); o.g.rotation.y = o.yawS;
      o.combatT = Math.max(0, o.combatT - dt); const effort = o.anim === 'sprint' ? 1 : o.combatT > 0 ? 0.6 : o.anim === 'run' && o.sp > 3 ? 0.45 : o.e.hp && o.e.hp < o.e.maxHp * 0.3 ? 0.75 : 0; o.exert = damp(o.exert, effort, effort > o.exert ? 0.5 : 0.22, dt);
      o.tMs = timeMs; if (o.hw > 0.3) o.act = null;
      const tg = o.e.target && ents.get(o.e.target) || (o.e.kind === 'npc' && o.dist < 14 && near6(o, ents.get(selfId))) || (o.id === selfId && target ? ents.get(target) : null); if (tg && tg !== o && tg.g && o.M.type !== 'beast') { const q = tg.g.position, a = angd(Math.atan2(q.x - p.x, q.z - p.z) - o.yawS); o.lookYaw = Math.abs(a) < 1.7 ? clamp(a, -1.1, 1.1) : 0; o.lookPitch = clamp(-(q.y + (tg.M.h || 1.8) * tg.M.scale * 0.8 - p.y - 1.6) / 6, -0.35, 0.35); } else { o.lookPitch = 0; o.lookYaw = o.M.type !== 'beast' && o.wMove < 0.2 ? 0.4 * S(o.t * 0.31 + o.seed) * smooth(0.2, 0.8, S(o.t * 0.23 + o.seed * 2)) : 0; }
      if (o.h) {
        sph.center.set(p.x, p.y + o.M.h * 0.5 * o.M.scale, p.z); sph.radius = o.M.r * 1.4 * o.M.scale + (o.mounted ? 1.2 : 0); const vis = fr.intersectsSphere(sph) && o.dist < 170; o.g.visible = vis || o.dist < 30;
        const d = o.dist, near = Q === 'low' ? 0.6 : Q === 'high' || Q === 'ultra' ? 1.4 : 1; o.acc += dt; const step = !vis ? 0.3 : o.id === selfId || o.first ? 0 : d < 20 * near ? 0 : d < 38 * near ? 1 / 32 : d < 70 * near ? 1 / 16 : 1 / 8;
        const wl = o.id === selfId || d < 14 * near * crowd ? 0 : d > 17 * near * crowd ? 1 : o.lod; if (wl !== o.lod && o.lod >= 0 && !o.dirty && queue.length < 3) { const key = o.M.key + '|' + LODQ[Q][wl]; if (cache.has(key)) setLod(o, wl); else { o.dirty = true; o.lod = -1; queue.push(o); } }
        if (o.acc >= step - 0.004) {
          const a = Math.min(0.35, o.acc); o.acc = 0; o.first = false; if (o.hh) { const s = o.hst, HS = HORSE; s.t += a; s.speed = damp(s.speed, o.sp, 7, a); s.phase = (s.phase + s.speed / Math.max(0.2, HS.stride(s.speed)) * a) % 1; o.hh.pose.reset(); HS.pose(o.hh.pose, s); o.hh.pose.solve(); o.hh.flush(); o.hh.pose.point(0, 0, 0, 0, v1); o.h.mesh.position.set(0, v1.y + 0.30 - 0.95 + 0.0, v1.z - 0.05); }
          if (o.M.type === 'beast') animateBeast(o, a); else animateHuman(o, a); o.h.pose.solve(); o.h.flush();
        }
        // --- параметри на материала ---
        o.flash = Math.max(0, o.flash - dt * 4.5); o.alpha = damp(o.alpha, o.alphaT ?? 1, 6, dt); const F = o.h.fx, gl = o.M.glow || 0; F[0] = gl ? 0.7 : 1; F[1] = gl ? 0.95 : 1; F[2] = 1; F[3] = Math.max(o.flash, gl * (0.8 + 0.2 * S(time * 2))); if (o.tint) { F[4] = o.tint[0]; F[5] = o.tint[1]; F[6] = o.tint[2]; F[7] = o.tint[3]; } else F[7] = 0; const fade = o.id === selfId ? smooth(0.55, 1.4, o.dist) : 1; F[8] = o.alpha * fade; F[9] = 1 + 0.25 * S(time * 3 + o.seed); o.h.sk.dirty = true; if (o.hh) { o.hh.fx[8] = o.alpha * smooth(1, 2.2, o.dist); o.hh.sk.dirty = true; }
        o.h.mesh.castShadow = o.dist < maxShadow; if (o.hh) o.hh.mesh.castShadow = o.h.mesh.castShadow; if (!o.h.mesh.castShadow && vis && o.dist < 60) if (o.deadT > 0.5 && o.M.type !== 'beast' && !o.M.float) { o.h.pose.point(1, 0, 0, 0, v0); const a = o.yawS, k = o.M.scale; blob.add(p.x + (v0.x * C(a) + v0.z * S(a)) * k, p.y, p.z + (v0.z * C(a) - v0.x * S(a)) * k, o.M.r * 0.55 * k); } else blob.add(p.x, p.y, p.z, o.M.r * 0.55 * o.M.scale * (o.mounted ? 1.6 : 1));
        // --- ефекти върху героя ---
        if (vis && o.dist < 45) {
          if (o.cast && o.anim !== 'dead') { if (!o.castSch) { const a = ABILITIES[o.cast.ability]; o.castSch = a?.school || 'physical'; o.castCol = a?.color || '#fff'; } if (o.castSch !== 'physical' && Math.random() < dt * 34) { hand(o)(v0); vfx.emit(v0.x + (Math.random() - 0.5) * 0.35, v0.y + (Math.random() - 0.5) * 0.35, v0.z + (Math.random() - 0.5) * 0.35, 0, 0.7, 0, vfx.SP.glow, o.castCol, 0.42, 0.04, 0.4, {}); } } else o.castSch = null;
          if (o.sp > 5.5 && o.anim !== 'swim' && !o.wasAir && Math.random() < dt * (o.mounted ? 16 : 7)) vfx.emit(p.x, p.y + 0.08, p.z, (Math.random() - 0.5) * 0.7, 0.5, (Math.random() - 0.5) * 0.7, vfx.SP.smoke, '#a89878', 0.2, 0.75, 0.6, { add: 0, a: 0.3 });
          if (o.M.type === 'human' && p.y > 38 && o.dist < 22 && o.breath > 0.45 && o.breath < 0.62 && Math.random() < dt * 26) { o.h.pose.point(3, 0, 0.09, 0.14, v0); v0.multiplyScalar(o.M.scale); const a = o.yawS, x = v0.x * C(a) + v0.z * S(a), z = -v0.x * S(a) + v0.z * C(a); vfx.emit(p.x + x, p.y + v0.y + o.h.mesh.position.y, p.z + z, S(a) * 0.35, 0.10, C(a) * 0.35, vfx.SP.smoke, '#e8f0f8', 0.05, 0.32, 0.9, { add: 0, a: 0.32 }); }
          if (gl && Math.random() < dt * 5) vfx.emit(p.x + (Math.random() - 0.5), p.y + Math.random() * 1.8, p.z + (Math.random() - 0.5), 0, 0.3, 0, vfx.SP.star, '#c8fff0', 0.16, 0.02, 1.1, {});
        }
      }
      if (o.e.kind !== 'life') labels.item(o, target === o.id);
    }
    horo.end(dt); blob.end(); const T = target && ents.get(target); if (T?.M) { const p = T.g.position, dead = T.anim === 'dead'; vfx.targetRing(!dead, p.x, p.y, p.z, Math.max(0.75, T.M.r * 0.62 * T.M.scale), hostileColor(T, ents.get(selfId))); } else vfx.targetRing(false);
    labels.update(dt, selfId, ents.get(selfId)); vfx.update(dt); if (shake > 0) { shake = Math.max(0, shake - dt); const k = shake * 0.09; camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k; }
  }
  function pick(rc) { let best = null, bd = 1e9; const r = rc.ray; for (const o of ents.values()) { if (o.id === selfId || o.e.kind === 'life' || !o.g.visible || !o.M) continue; const p = o.g.position, h = o.M.h * o.M.scale + (o.mounted ? 0.9 : 0), w = Math.max(0.45, o.M.r * (o.M.type === 'beast' ? 0.6 : 0.38) * o.M.scale); v0.set(p.x, p.y + w * 0.5, p.z); v1.set(p.x, p.y + Math.max(w * 0.6, h - w * 0.4), p.z); const d2 = r.distanceSqToSegment(v0, v1, v2, v3); const slack = w + o.dist * 0.004; if (d2 < slack * slack) { const d = v2.distanceTo(r.origin) + Math.sqrt(d2) * 1.5 + (o.anim === 'dead' ? 2 : 0); if (d < bd) { bd = d; best = o.id; } } } return best; }
  return { spawn, patch, remove, setTransform, event, update, pick, vfx,
    setTarget(id) { target = id ?? null; }, position(id) { const o = ents.get(id); return o ? o.g.position : null; },
    setQuality(q) { if (!LODQ[q] || q === Q) return; Q = q; setMatQuality(q); vfx.setQuality(q); for (const o of ents.values()) if (o.M?.type !== 'grave') { o.dirty = true; o.lod = -1; if (!queue.includes(o)) queue.push(o); } },
    get stats() { let tris = 0; for (const o of ents.values()) if (o.h) tris += o.h.mesh.geometry.index.count / 3; return { count: ents.size, geos: cache.size, tris, queue: queue.length, fx: vfx.count }; }, _ents: ents };
}
export function hostileColor(o, me) { if (o.e.kind === 'mob') { const b = MOBS[o.e.mob]?.behavior; return b === 'passive' ? '#f0e070' : b === 'neutral' && o.e.target !== me?.id ? '#ffd040' : '#ff4030'; } if (o.e.kind === 'player') return o.e.pvp && me?.e.pvp ? '#ff6040' : '#58b0ff'; return '#58e070'; }
function blobShadows(scene) {
  const N = 90, c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.6, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), N); m.frustumCulled = false; m.renderOrder = 5; m.count = 0; scene.add(m); const M = new THREE.Matrix4(); let n = 0;
  return { begin() { n = 0; }, add(a, b, d, r) { if (n < N) { M.makeScale(r, 1, r); M.setPosition(a, b + 0.06, d); m.setMatrixAt(n++, M); } }, end() { m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true; } };
}

/** Преглед на героя в менюто. */
export function createCharacterPreview(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1; r.setPixelRatio(Math.min(1.5, devicePixelRatio || 1)); const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(27, 1, 0.1, 30);
  s.add(new THREE.HemisphereLight('#dfe8ff', '#6a5238', 1.5)); const k = new THREE.DirectionalLight('#ffe6c0', 2.6); k.position.set(2, 3, 3.5); s.add(k); const rim = new THREE.DirectionalLight('#8ab8ff', 1.6); rim.position.set(-2.5, 2.5, -3); s.add(rim);
  let yaw = 0.35, o = null, raf = 0, last = performance.now(), gone = false, pend = null, drag = null, spin = 0; const ds = document.createElement('div'); void ds;
  const mk = () => ({ id: 'pv', e: {}, t: 0, seed: 1.3, sp: 0, anim: 'idle', yawS: 0, moveYaw: 0, yawRate: 0, accel: 0, vy: 0, phase: 0, idleRate: 1, wSwim: 0, wSit: 0, wRide: 0, wAir: 0, wMove: 0, wCombat: 0, wBlock: 0, wCast: 0, legYaw: 0, airT: 9, landT: 9, deadT: 0, combatT: 0, exert: 0.12, breath: 0, lean: 0, pitch: 0, look: 0, lookYaw: 0, lookP: 0, lookPitch: 0, cx: 0, cv: 0, cy: 0, sv: 0, blink: 1.5, act: null, cast: null });
  function apply(p) { const a = resolveLook(p); if (o?.key === a.key) return; const g = geoOf(a.key + '|pv', () => buildHuman(a, 0.9)); g.refs++; if (!o) { o = mk(); o.h = makeSkinned(g.geo, humanDef, bodyMaterial, 2, 1); s.add(o.h.mesh); } else { o.gref.refs--; o.h.mesh.geometry = g.geo; } o.gref = g; o.key = a.key; o.M = { type: 'human', a, scale: 1 }; }
  const dn = (e) => { drag = e.clientX; }, mv = (e) => { if (drag != null) { yaw += (e.clientX - drag) * 0.012; drag = e.clientX; } }, up = () => { drag = null; }; canvas.addEventListener('pointerdown', dn); addEventListener('pointermove', mv); addEventListener('pointerup', up);
  function loop(t) { if (gone) return; raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (t - last) / 1000); if (dt < 0.015) return; last = t; if (pend && clips.idle && rdy) { try { apply(pend); } catch (e) { console.error(e); } pend = null; } if (!o) return; const w = canvas.clientWidth || 300, h = canvas.clientHeight || 400, pr = r.getPixelRatio(); if (Math.abs(canvas.width - w * pr) > 1 || Math.abs(canvas.height - h * pr) > 1) { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); } const d = Math.max(4.7, 2.7 / Math.min(1, cam.aspect)); cam.position.set(0, 1.25, d); cam.lookAt(0, 0.98, 0); spin += dt; o.lookYaw = clamp(-yaw * 0.6, -0.5, 0.5); o.lookPitch = 0; animateHuman(o, dt); o.h.pose.solve(); o.h.flush(); o.h.mesh.rotation.y = yaw; r.render(s, cam); }
  let rdy = false; Promise.all([clipsLoaded(), matsLoaded(), anatLoaded()]).then(() => { rdy = true; if (!gone) raf = requestAnimationFrame(loop); });
  return { set(p) { pend = { ...p }; }, dispose() { gone = true; cancelAnimationFrame(raf); canvas.removeEventListener('pointerdown', dn); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (o) { o.gref.refs--; o.h.dispose(); } r.dispose(); } };
}
