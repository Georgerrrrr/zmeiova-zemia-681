// Рисуване и анимация на героите, чудовищата и NPC. Всеки герой е един draw call; геометриите и материалът са общи.
import * as THREE from 'three';
import { createLife } from './entities-life.js';
import { ITEMS } from '../../../shared/data/items.js';
import { RACES } from '../../../shared/data/races.js';
import { MOBS } from '../../../shared/data/mobs.js';
import { NPCS } from '../../../shared/data/npcs.js';
import { ABILITIES } from '../../../shared/data/abilities.js';
import './world-atmo.js'; // тоналната крива на играта важи и в прегледа
import { bodyMaterial, uni, L, matsLoaded, hairLoaded, setMatQuality, matHealth, drawPreview, hdOwner, hdRestore } from './models-mat.js';
import { Geo, lerp, smooth } from './models-geo.js';
import { makeSkinned, clips, clipsLoaded, addClip, applyAcc } from './models-rig.js';
import { kosiRaw } from './models-kosi.js';
import { anatLoaded, anatRaw, LID } from './models-anat.js';
import { humanDef } from './models-human.js';
import { BEASTS, make as makeModel } from './models-build.js';
import { resolveLook, setLookData } from './models-look.js';
import { SPECIAL } from './models-dungeon.js';
import { BIPEDS } from './models-biped.js';
import { npcLook, mobLook } from './models-cast.js';
import { gaitState, rootLag, gait, addGait, legsCapture, legsApply, legsFree } from './entities-gait.js';
import { RESOURCE_NODES, NODE_TYPES, waterAt } from '../../../shared/world.js';
import { createHoro, horoPoseBody } from './entities-horo.js';
import { createLabels } from './entities-labels.js';
import { createVfx } from './vfx.js';
import { createEggs, carryPose } from './entities-yaytse.js';
import { createZmeycheta } from './entities-zmeyche.js';
import { createStage } from './entities-scena.js';
import { createEzda } from './entities-ezda.js';
import { createChariots } from './models-chariot.js';
import { createAbilityFx } from './ability-fx.js';
import { tailPose } from './entities-tail.js';
import { ATK, BLADE, CASTLOOP, TOOL, castClip, stowPose, bowPose, swimPose, swimFx, holdPose, createTrails } from './entities-act.js';

setLookData(ITEMS, RACES);
const S = Math.sin, C = Math.cos, TAU = Math.PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)); const angd = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const castDur = (c) => (c.dur || c.end - c.start || 1500) / 1000;
const strHash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

// ---------- кеш на геометрии ----------
const cache = new Map(), api_sync = { n: 0 }; let tick = 0;
function geoOf(key, make) { let g = cache.get(key); if (!g) { api_sync.n++; g = { geo: make().build(), refs: 0, used: 0 }; cache.set(key, g); } g.used = ++tick; return g; }
// Моделите се строят във фонови нишки (models-worker.js), до три според процесора; няма ли ги, по старому тук.
const CREW = Math.min(3, Math.max(1, Math.floor((globalThis.navigator?.hardwareConcurrency || 4) / 4)));
let crew = null, noCrew = false; const orders = new Map(); let orderN = 0;
const crewDown = () => { noCrew = true; crew?.forEach((w) => w.terminate()); crew = null; for (const r of orders.values()) r.ok(); orders.clear(); };
/** Поръчва модел. Връща false, ако трябва да се построи на място. done се вика, щом е в кеша. */
function order(key, job, q, done) {
  if (noCrew || cache.has(key)) return false; for (const r of orders.values()) if (r.key === key) { const f = r.ok; r.ok = () => { f(); done?.(); }; return true; }
  try { if (!crew) { crew = Array.from({ length: CREW }, () => { const w = new Worker(new URL('./models-worker.js', import.meta.url), { type: 'module' }); if (anatRaw()) w.postMessage({ anat: anatRaw(), kosi: kosiRaw() }); w.onerror = (e) => { e.preventDefault(); console.warn('Моделите се строят на място', e.message || ''); crewDown(); }; w.onmessage = ({ data }) => { const r = orders.get(data.id); if (!r) return; orders.delete(data.id); if (data.err) { console.warn('Модел', r.key, data.err); bad.add(r.key); } else if (!cache.has(r.key)) { const g = new THREE.BufferGeometry(); for (const [k, [a, n, z]] of Object.entries(data.A)) g.setAttribute(k, new THREE.BufferAttribute(a, n, z)); g.setIndex(new THREE.BufferAttribute(data.i, 1)); if (data.body) g.userData.body = data.body; cache.set(r.key, { geo: g, refs: 0, used: ++tick }); } r.ok(); }; return w; }); } } catch { noCrew = true; return false; }
  if (bad.has(key)) return false; const id = ++orderN; orders.set(id, { key, ok: done || (() => {}) }); crew[id % crew.length].postMessage({ id, job, q }); return true;
}
const bad = new Set();
function trimCache(max = 140) { if (cache.size <= max) return; const a = [...cache].filter(([, g]) => g.refs <= 0).sort((x, y) => x[1].used - y[1].used); for (const [k, g] of a.slice(0, cache.size - max)) { g.geo.dispose(); cache.delete(k); } }

/** Описание на модела: какво да се построи и как се движи. */
function modelOf(e) {
  if (e.kind === 'mob') {
    const d = MOBS[e.mob] || {}, m = { shape: 'wolf', color: '#777', color2: '#aaa', scale: 1, ...(d.model || {}), id: e.mob };
    if (m.shape === 'humanoid' || m.shape === 'samodiva' || e.mob === 'd_udavnik') { const a = resolveLook({ ...mobLook(e.mob, m), faceId: e.mob }); return { type: 'human', a, key: a.key, scale: m.scale, glow: e.mob === 'rosina' ? 0.10 : e.mob === 'd_boss_carica' ? 0.035 : m.shape === 'samodiva' ? 0.16 : 0, h: m.kid ? 1.78 : 1.95, r: 1.5, child: !!m.kid }; }
    const bp = BIPEDS[m.shape]; if (bp) return { type: 'biped', b: bp, m, key: 'b:' + e.mob, scale: m.scale, h: bp.h, r: bp.r, float: m.shape === 'wraith', weapon: m.weapon };
    const herd = m.herd ? strHash(e.id) % HORSES.length : -1; if (m.herd) [m.color, m.color2] = HORSES[herd]; // стадото е пъстро
    const b = SPECIAL[e.mob] || BEASTS[m.shape] || BEASTS.wolf; return { type: 'beast', b, m, key: 'q:' + e.mob + (herd < 0 ? '' : herd), scale: m.scale, h: b.h, r: b.r, fly: b.fly };
  }
  if (e.kind === 'npc') { const d = NPCS[e.npc] || {}, o = npcLook(e.npc, d); const a = resolveLook({ race: d.race, look: d.look, ...o, bareHead: true, faceId: e.npc }); return { type: 'human', a, key: a.key, scale: 1, h: 1.95, r: 1.5 }; }
  if (e.kind === 'life') { const a = resolveLook(e); return { type: 'human', a, key: a.key, scale: e.scale || 1, h: 1.95, r: 1.5, child: e.child }; }
  const a = resolveLook({ ...e, player: true }); return { type: 'human', a, key: a.key, scale: 1, h: 1.95, r: 1.5 };
}
const jobOf = (M) => M.type === 'human' ? { a: M.a } : { m: M.m }, buildFn = (M, q) => () => makeModel(jobOf(M), q);
const HORSE = BEASTS.horse, HORSES = [['#6a4428', '#2a1c14'], ['#3a2a20', '#161010'], ['#b8a890', '#efe6d2'], ['#8a5a34', '#e0d0b0']];
const horseModel = (id) => { const c = HORSES[strHash(id) % 4]; return { shape: 'horse', color: c[0], color2: c[1], saddle: true, scale: 1, id: 'mount' }; };

const A0 = new Float32Array(83), A1 = new Float32Array(83), W0 = [0], W1 = [0], v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const HI = humanDef.ix;

/** Анимация на човешки скелет. s: състоянието на героя; x: клип-ниво. */
function animateHuman(o, dt) {
  const P = o.h.pose, M = o.M, hum = M.type === 'human', k = hum ? P.k : M.b.legK; o.t += dt; P.reset(); A0.fill(0); W0[0] = 0; const c = clips, sp = o.sp / (M.scale * k); const anim = o.anim;
  const dead = anim === 'dead' || o.deadT > 0;
  // --- тегла на походката според истинската скорост ---
  const swim = anim === 'swim' || anim === 'dive' ? 1 : 0, sit = anim === 'sit' ? 1 : 0, ride = o.mounted && !o.ch?.afoot ? 1 : 0, air = !ride && (anim === 'jump' || o.wasAir && (o.hold = (o.hold || 0) + dt) < 0.2 && !swim && !dead && o.ground && o.g.position.y - o.ground(o.g.position.x, o.g.position.z) > 0.15) ? 1 : 0; if (anim === 'jump') o.hold = 0; o.wSwim = damp(o.wSwim, swim, 8, dt); o.wSit = damp(o.wSit, sit, 5, dt); o.wRide = ride; o.wAir = damp(o.wAir, air, air && (o.airT < 0.12 || !o.wasAir) ? 45 : air ? 18 : 24, dt); { const go = sp > (anim === 'idle' ? 2.6 : 0.25) && !dead && !(anim === 'dance' && o.hw) ? 1 : 0; o.wMove = damp(o.wMove, go, 10, dt); }
  const combat = o.combatT > 0 && !sit && !swim; o.wCombat = damp(o.wCombat, combat ? 1 : 0, 6, dt); o.wBlock = damp(o.wBlock, anim === 'block' ? 1 : 0, 14, dt);
  const base = (1 - o.wSwim) * (1 - o.wSit) * (1 - o.wRide), mv = o.wMove * base, id = (1 - o.wMove) * base, g = o.gait || (o.gait = gaitState());
  if (!c.idle || !c.jog) { o.phase = (o.phase + sp / 2 * dt) % 1; g.adv = 0; return simplePose(o, P); }
  if (o.wMove < 0.04) o.phase = 0.52; gait(o, g, sp, g.adv / (M.scale * k), dt, sp > 0.4 ? angd(o.moveYaw - o.yawS) : 0); g.adv = 0;
  const wk = o.und ? c.walkSk : c.walk; const rest = o.und ? c.idleSk : c.idle; const cs = M.a?.kind === 'bow' ? c.idleBow : M.a?.twoHand ? c.idle2h : c.idleC;
  addClip(A0, W0, rest, o.t * o.idleRate + o.seed, id * (1 - o.wCombat)); addClip(A0, W0, cs, o.t + o.seed, id * o.wCombat);
  addGait(o, g, A0, W0, mv, o.und);
  if (o.wSit > 0.01) addClip(A0, W0, c.sit, o.t, o.wSit); if (o.wRide) addClip(A0, W0, c.ride, o.t, 1);
  applyAcc(P, A0, W0, 1); if (o.wSwim > 0.01 && c.swim) swimPose(o, P, dt, W0[0] > 0.01 ? smooth(0, 1, o.wSwim) : 1, sp, anim === 'dive' ? (waterAt(o.g.position.x, o.g.position.z) - o.g.position.y) / (M.scale * P.k) : 9);
  // --- крака: стъпалата се запомнят преди тялото да се наклони и приклекне ---
  const legsW = hum && !dead && o.near ? base * (1 - o.wAir) * (1 - (o.act?.full || o.act?.c.spin ? 1 : 0)) * (o.hw ? 1 - Math.min(1, o.hw * 1.2) : 1) : 0; g.w = legsW < 0.02 ? 0 : legsW < (g.w || 0) ? legsW : Math.min(legsW, (g.w || 0) + dt * 7); const lf = g.w > 0.02;
  // --- скок: отскок → полет → кацане ---
  if (air && !o.wasAir) { o.airT = 0; o.landT = 9; o.leap = smooth(2, 4.5, sp) * (g.back ? 0 : 1); } if (!air && o.wasAir && o.airT > 0.12) { o.landT = 0; o.phase = 0; } o.wasAir = !!air; o.airT += dt; o.landT += dt;
  if (o.wAir > 0.01) { A1.fill(0); W1[0] = 0; const u = o.airT; addClip(A1, W1, c.hop, u, 1.0001 - o.leap); addClip(A1, W1, c.leap, u, o.leap); applyAcc(P, A1, W1, o.wAir); }
  if (o.landT < c.jump2.dur && !dead) { const u = o.landT / c.jump2.dur, w = Math.min(1, u * 7) * (1 - smooth(0.6, 1, u)) * (1 - 0.72 * o.wMove); A1.fill(0); W1[0] = 0; addClip(A1, W1, c.jump2, o.landT, 1); applyAcc(P, A1, W1, w); }
  // --- блок, заклинание, действие ---
  if (o.wBlock > 0.01) { A1.fill(0); W1[0] = 0; const a = M.a; addClip(A1, W1, a?.offhand?.kind === 'shield' || !hum ? c.blockL : a?.twoHand && a.kind !== 'bow' ? c.guard2 : c.guard, o.t, 1); const h = 2 * Math.atan2(A1[4], A1[6]); applyAcc(P, A1, W1, o.wBlock, 1); if (id * o.wBlock > 0.02) applyAcc(P, A1, W1, o.wBlock * id, 2); P.addE(1, 0, h * 0.8 * (1 - id) * o.wBlock, 0); }
  o.wCast = damp(o.wCast, o.cast ? 1 : 0, 9, dt); if (o.wCast > 0.01) { A1.fill(0); W1[0] = 0; const ac = o.abC, l = ac ? ac.c : M.a?.kind === 'bow' && o.castBow ? c.bowAim : c[CASTLOOP[o.loopSch]] || c.casting; addClip(A1, W1, l, ac ? Math.min(1, ac.t / ac.dur) * ac.c.cast : o.t, 1); const lg = (1 - o.wMove) * (1 - o.wRide) * (1 - o.wSwim), h = 2 * Math.atan2(A1[4], A1[6]); applyAcc(P, A1, W1, o.wCast, 1); if (lg > 0.02) applyAcc(P, A1, W1, o.wCast * lg, 2); P.addE(1, 0, clamp(h, -1.3, 1.3) * 0.9 * (1 - lg) * o.wCast, 0); }
  if (o.act) { const a = o.act; a.age = (a.age || 0) + dt; a.t += dt * a.rate; if (a.relT && a.t >= a.relT) { a.rate = 1; a.relT = 0; } if (a.bow) { a.t = Math.min(a.t, a.c.dur - 0.001); if (a.rel && a.t > 0.26) { a.rate = a.re; } if (a.t >= a.c.dur - 0.002) a.wait = (a.wait || 0) + dt; }
    const u = a.t / a.c.dur, w = a.w ? a.w : a.bow ? Math.min(1, a.age / 0.07) * (1 - smooth(1.3, 1.65, a.wait || 0)) : a.hold ? Math.min(1, a.t / 0.14) : Math.min(1, a.age / (a.fin || 0.08)) * (1 - smooth(1 - (a.fout || 0.24), 1, u)); if (u >= 1 && !a.hold && !a.c.loop || a.wait > 1.65 || a.c.loop && a.t > (a.dur || 1e9)) o.act = null; else { A1.fill(0); W1[0] = 0; addClip(A1, W1, a.c, a.t, 1); const legs = a.full ? 1 : (1 - o.wMove) * (1 - o.wRide) * (1 - o.wSwim) * (1 - o.wAir); const hy = 2 * Math.atan2(A1[4], A1[6]); applyAcc(P, A1, W1, w, 1); if (legs > 0.02) applyAcc(P, A1, W1, w * legs, 2); if (!a.full && legs < 0.98) if (a.c.spin) P.addE(0, 0, hy * (1 - legs) * w, 0); else { const h = clamp(hy, -1.2, 1.2) * (1 - legs) * w * (a.bow || a.ab ? 0.96 : 0.62); P.addE(1, 0, h * 0.5, 0); P.addE(2, 0, h * 0.5, 0); P.addE(3, 0, -h * 0.7, 0); } } }
  if (o.snapW > 0) { const m = 1 - o.wMove, w = smooth(0, 1, o.snapW); W1[0] = 1; applyAcc(P, o.snap, W1, w, 1); if (m > 0.02) applyAcc(P, o.snap, W1, w * m, 2); o.snapW -= dt / 0.16; } /* ново умение върху старо: плавен преход */ if (o.act || o.abC) { const q = o.prev ||= new Float32Array(83); q[0] = P.t[0]; q[1] = P.t[1]; q[2] = P.t[2]; for (let i = 0; i < 80; i++) q[i + 3] = P.q[i]; o.prevT = o.t; }
  // --- сечиво: 0,7 сек на удар, върхът съвпада с nodeHit ---
  { const tk = hum && !dead && !ride && TOOL[anim] ? anim : hum && !dead && o.toolT > 0 ? o.toolF : null; o.toolT = Math.max(0, (o.toolT || 0) - dt); if (tk !== o.toolK) { o.toolK = tk; if (tk) o.toolP = 0.30; } o.wTool = damp(o.wTool || 0, tk ? 1 : 0, 9, dt); if (tk) o.toolC = c[TOOL[tk][1]]; if (o.wTool > 0.01 && o.toolC) { const T = o.toolC; o.toolE = (o.toolE || 0) * Math.exp(-7 * dt); const e = o.toolN || 0, st = clamp(e, -dt * 0.35, dt * 0.35); o.toolN = e - st; o.toolP = (o.toolP + dt + st) % 0.7; A1.fill(0); W1[0] = 0; addClip(A1, W1, T, o.toolP, 1); const lg = (1 - o.wMove) * (1 - o.wSwim); applyAcc(P, A1, W1, o.wTool, 1); if (lg > 0.02) applyAcc(P, A1, W1, o.wTool * lg, 2); } }
  if (lf) legsCapture(P);
  if (air) o.fall = Math.min(o.fall || 0, o.vy); else if (o.landT < 0.62 && o.fall < -3) { const fd = 0.34 + 0.28 * clamp(-o.fall / 14, 0, 1), u = Math.min(1, o.landT / fd), w = clamp(-o.fall / 10.5, 0.25, 1.15) * (1 - 0.35 * o.wMove) * S(Math.min(1, u * 2.2) * Math.PI * 0.5) * (1 - smooth(0.25, 1, u)); P.t[1] -= (lf ? 0.24 : 0.19) * w; P.addE(1, 0.32 * w); P.addE(2, 0.16 * w); P.addE(3, -0.26 * w); P.addE(4, 0.25 * w, 0, 0.30 * w); P.addE(8, 0.25 * w, 0, -0.30 * w); if (!lf) for (const i of [12, 16]) { P.addE(i, -0.72 * w); P.addE(i + 1, 1.22 * w); P.addE(i + 2, -0.50 * w); } } else o.fall = 0;
  if (dead) { o.deadT += dt; const d = c.deathA; A1.fill(0); W1[0] = 0; addClip(A1, W1, d, Math.min(d.dur - 0.01, o.deadT), 1); applyAcc(P, A1, W1, Math.min(1, o.deadT * 9)); if (hum || o.und) settle(P, smooth(0.25, 0.75, o.deadT), o.und); } else {
    // --- процедурно: дишане, накланяне, поглед ---
    const hot = o.exert; const rate = lerp(0.27, 0.85, hot); o.breath = (o.breath + rate * dt) % 1; const b = o.breath < 0.42 ? smooth(0, 1, o.breath / 0.42) : 1 - smooth(0, 1, (o.breath - 0.42) / 0.58), amp = o.und ? 0.15 : (1.25 + hot * 1.35) * (1 - 0.45 * o.wMove); const bb = (b - 0.4) * amp; o.breathV = b;
    P.addE(1, 0.010 * bb); P.addE(2, -0.052 * bb); P.addE(3, 0.036 * bb); P.t[4 * 3 + 1] += 0.0135 * bb; P.t[8 * 3 + 1] += 0.0135 * bb; P.t[4 * 3] += 0.004 * bb; P.t[8 * 3] -= 0.004 * bb; P.addE(4, 0, 0, 0.030 * bb); P.addE(8, 0, 0, -0.030 * bb); if (hum) P.s[2] = 1 + 0.020 * bb; if (hot > 0.35 && o.wMove < 0.4) { const w = (hot - 0.35) * (1 - o.wMove); P.addE(1, 0.22 * w); P.addE(3, -0.12 * w); }
    if (Math.abs(o.legYaw) > 0.02 && !o.wRide) { const h = o.legYaw * mv * lerp(0.85, 0.5, g.w); P.addE(0, 0, h, 0); P.addE(1, 0, -h * 0.5, 0); P.addE(2, 0, -h * 0.42, 0); }
    const roll = clamp(-g.as * 0.013, -0.26, 0.26), pit = clamp(g.af * 0.0085, -0.24, 0.26); { const h = Math.min(dt, 0.04); o.pv = (o.pv || 0) + ((pit - o.pitch) * 95 - (o.pv || 0) * 11.5) * h; o.pitch += o.pv * h; o.lv = (o.lv || 0) + ((roll - o.lean) * 95 - (o.lv || 0) * 13) * h; o.lean += o.lv * h; } if (o.wSwim < 0.5) { P.addE(0, o.pitch, 0, o.lean); P.addE(3, -o.pitch * 0.6, 0, -o.lean * 0.6); const br = g.br = damp(g.br || 0, clamp((-g.af - 6) / 26, 0, 1), 14, dt); if (br > 0.01 && lf) { P.t[1] -= 0.10 * br; P.addE(1, 0.10 * br); P.addE(4, 0, 0, 0.22 * br); P.addE(8, 0, 0, -0.22 * br); } }
    o.look = damp(o.look, o.lookYaw, 5, dt); o.lookP = damp(o.lookP, o.lookPitch, 5, dt); const lk = o.look * (o.act?.full ? 0 : o.act || o.wTool > 0.3 ? 0.35 : 1); P.addE(2, 0, lk * 0.25, 0); P.addE(3, o.lookP, lk * 0.6 + 0.0, 0);
    if (hum && !o.wRide) { const tl = o.turnL = damp(o.turnL || 0, clamp((o.yv || 0) * 0.075, -0.55, 0.55), 11, dt), w = (o.act?.full ? 0 : o.act || o.wTool > 0.3 || o.cast ? 0.3 : 1) * (1 - o.wSwim); P.addE(1, 0, tl * 0.16 * w, 0); P.addE(2, 0, tl * 0.26 * w, 0); P.addE(3, 0, tl * 0.58 * w, 0); } // главата и раменете тръгват към завоя преди краката
  }
  if (hum && o.wAir > 0.01 && o.airT < 0.3 && !dead && o.ground && o.vy > 0) { const h = o.g.position.y - o.ground(o.g.position.x, o.g.position.z); if (h > 0 && h < 1.6) P.t[1] -= h / M.scale * (1 - smooth(0.05, 0.27, o.airT)); }
  const wh = hum ? holdPose(o, P, dt, (air || o.landT < 0.28) && !dead && !swim && !ride && !o.act && !o.cast && !(o.wBlock > 0.3) && !o.toolK) : 0;
  if (hum) { P.t[10] -= 0.020; const wp = M.a.weapon; if (wp && !dead) { const w = (1 - o.wCombat) * (1 - o.wCast) * (1 - o.wBlock) * (o.act ? 0 : 1) * (1 - (o.wTool || 0)) * (1 - o.wSwim) * (1 - (o.stow || 0)), cs = wp.kind === 'staff' && (o.cast || o.act?.k === 'staff' && o.act.c !== clips.t1 && o.act.c !== clips.t2) ? 0.85 : 0; o.wAim = Math.max(damp(o.wAim || 0, Math.max(w, cs), 10, dt), wh); const kd = o.wSwim > 0.5 ? 'swim' : wp.kind === 'staff' ? 'staff' : wp.kind === 'spear' ? 'spear' : wp.kind === 'bow' ? 'bow' : 'blade', pole = kd === 'staff' || kd === 'spear'; if (pole && !cs) { P.addE(8, -0.42 * o.wAim * (1 - wh) * (1 - o.wMove * 0.6), 0, 0.10 * o.wAim * (1 - wh)); } if (kd === 'blade') { const rn = smooth(3, 5.5, sp) * mv * (1 - g.wBack), sw = -C(o.phase * Math.PI * 2), e = lerp(-0.81, 0.62 - 0.50 * sw, rn), t = AIM.blade; t[0] = lerp(-0.10, -0.30, rn); t[1] = S(e); t[2] = C(e); if (wh > 0.01) { t[0] = lerp(t[0], -0.30, wh); t[1] = lerp(t[1], 0.02, wh); t[2] = lerp(t[2], 0.95, wh); } }
    aimWeapon(P, kd, wp.kind === 'bow', o.wAim); if (wp.dual) aimWeapon(P, kd === 'swim' ? kd : 'blade', true, o.wAim); }
    if (wh > 0.01 && M.a.offhand?.kind === 'shield' && !dead) aimWeapon(P, 'shield', true, wh); }
  if (M.child) { P.s[3] = 1.44; P.s[4] = P.s[8] = 0.76; P.s[12] = P.s[16] = 0.80; P.t[1] = P.t[1] * 0.806; P.t[10] -= 0.016; P.t[12] *= 0.76; P.t[24] *= 0.76; P.t[13] -= 0.046; P.t[25] -= 0.046; } if (hum && M.a.yoke) for (const [i, g] of [[4, 1], [8, -1]]) { P.setE(i, 0.1, g * -0.35, g * -0.75); P.setE(i + 1, 0, g * -0.7, g * 1.35); }
  if (lf) legsApply(o, g, P, dt, g.w, o.ground, M.child ? 0.8 : 0); else legsFree(g, dt);
  if (hum && o.hw > 0.001 && !dead) horoPoseBody(o, P, dt, smooth(0, 1, o.hw), o.tMs); else if (o.hHid) { P.s[7] = P.s[11] = 1; o.hHid = false; }
  if (!hum) { P.t[1] *= k; if (M.float) wraithExtras(o, P, dt); else bipedExtras(o, P); }
  else { humanExtras(o, P, dt, dead); if (M.a.kind === 'bow') bowPose(o, P, HI); stowPose(o, P, dt, dead); if (o.e.nosi || o.wNosi > 0.02) { o.wNosi = damp(o.wNosi || 0, o.e.nosi && !dead && !o.act ? 1 : 0, 7, dt); carryPose(P, HI, o.wNosi); } }
}
/** Падналият ляга до земята: тялото слиза, а глезените и китките се повдигат, за да не потъват. */
const LIMB = [[12, 14], [16, 18], [4, 6], [8, 10]];
function settle(P, w, bones) {
  const q = P.q; if (bones) for (const [i, k] of [[13, 1], [17, 0.9], [12, 0.85], [16, 0.75], [14, 0.6], [18, 0.6]]) { const o = i * 4, e = 1 - w * k; q[o] *= e; q[o + 1] *= e; q[o + 2] *= e; q[o + 3] = q[o + 3] * e + (q[o + 3] < 0 ? -1 : 1) * w * k; const l = Math.hypot(q[o], q[o + 1], q[o + 2], q[o + 3]) || 1; for (let j = 0; j < 4; j++) q[o + j] /= l; }
  P.solve(); const W = P.w, lo = Math.min(W[13], W[2 * 16 + 13], W[3 * 16 + 13]) - (bones ? 0.12 : 0.135); if (lo > 0) P.t[1] -= lo * w; const d = lo > 0 ? lo * w : 0;
  for (const [a, b] of LIMB) { const A = a * 16 + 12, E = b * 16 + 12, up = (a > 11 ? 0.07 : 0.05) - (W[E + 1] - d); if (up <= 0) continue; const L = Math.hypot(W[A] - W[E], W[A + 1] - W[E + 1], W[A + 2] - W[E + 2]); P.addE(a, -w * Math.asin(Math.min(0.95, up / L))); }
}
/** Насочва оръжието, когато ръката почива: тоягите стоят изправени, остриетата сочат надолу и напред. */
const AIM = { staff: [-0.05, 1, 0.12], spear: [-0.04, 1, 0.10], bow: [0.10, 0.62, 0.78], swim: [0.15, -0.35, -0.92], blade: [-0.10, -0.72, 0.69], shield: [-0.93, 0.12, 0.30] }, CH_R = [0, 1, 2, 8, 9, 10], CH_L = [0, 1, 2, 4, 5, 6];
function qm(o, a0, a1, a2, a3, b0, b1, b2, b3) { o[0] = a3 * b0 + a0 * b3 + a1 * b2 - a2 * b1; o[1] = a3 * b1 - a0 * b2 + a1 * b3 + a2 * b0; o[2] = a3 * b2 + a0 * b1 - a1 * b0 + a2 * b3; o[3] = a3 * b3 - a0 * b0 - a1 * b1 - a2 * b2; }
const q1 = [0, 0, 0, 1], q2 = [0, 0, 0, 1];
function aimWeapon(P, kind, left, w) {
  if (w < 0.02) return; const T = AIM[kind] || AIM.blade, ch = left ? CH_L : CH_R, q = P.q, sl = (left ? 7 : 11) * 4, hd = ch[5]; q1[0] = q1[1] = q1[2] = 0; q1[3] = 1; for (let i = 0; i < 5; i++) { const a = ch[i] * 4; qm(q2, q1[0], q1[1], q1[2], q1[3], q[a], q[a + 1], q[a + 2], q[a + 3]); q1[0] = q2[0]; q1[1] = q2[1]; q1[2] = q2[2]; q1[3] = q2[3]; }
  const p0 = q1[0], p1 = q1[1], p2 = q1[2], p3 = q1[3], h = hd * 4; qm(q2, p0, p1, p2, p3, q[h], q[h + 1], q[h + 2], q[h + 3]); qm(q1, q2[0], q2[1], q2[2], q2[3], q[sl], q[sl + 1], q[sl + 2], q[sl + 3]); const x = q1[0], y = q1[1], z = q1[2], ww = q1[3];
  v1.set(2 * (x * z + ww * y), 2 * (y * z - ww * x), 1 - 2 * (x * x + y * y)); if (kind === 'shield') v1.set(2 * (x * y - ww * z), 1 - 2 * (x * x + z * z), 2 * (y * z + ww * x)); /* щитът гледа навън с лицето си */ v2.set(T[0] * (left ? -1 : 1), T[1], T[2]).normalize(); if (kind === 'staff' || kind === 'spear' || kind === 'bow') { if (v1.y < -0.2 && kind === 'bow') v2.negate(); } QA.setFromUnitVectors(v1, v2); QB.identity().slerp(QA, w); QC.set(p0, p1, p2, p3); QA.copy(QC).invert().multiply(QB).multiply(QC); P.preQ(hd, QA.x, QA.y, QA.z, QA.w);
}
const QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), QC = new THREE.Quaternion();
const fwd = (P, i) => { const q = P.q, a = i * 4, x = q[a], y = q[a + 1], z = q[a + 2], w = q[a + 3]; return Math.atan2(-2 * (y * z + w * x), 1 - 2 * (x * x + z * z)); }; // ъгъл напред на бедрото
/** Стойка на рода в покой: [гръб напред, глава напред, ръце встрани]. */
const STAND = { bulgar: [0.05, -0.03, 0.17], slav: [-0.03, 0.02, 0.10], thracian: [0.10, -0.10, 0.03], romei: [-0.07, -0.05, -0.03], zmey: [0.09, -0.08, 0.20], samodiva: [-0.05, -0.04, 0.02] };
function stand(o, P) { const s = STAND[o.M.a?.race], w = (1 - Math.min(1, o.wMove + o.wCombat + o.wSwim + o.wRide + o.wAir + o.wSit)) * (o.act || o.cast ? 0 : 1); o.wStd = (o.wStd || 0) + (w - (o.wStd || 0)) * 0.15; const k = o.wStd; if (!s || o.M.child || k < 0.02) return; P.addE(HI.chest, s[0] * k, 0, 0); P.addE(HI.head, s[1] * k, 0, 0); P.addE(HI.uarmL, 0, 0, s[2] * k); P.addE(HI.uarmR, 0, 0, -s[2] * k); }
/** Пружини: плащ, коса, поли; клепачи. */
function humanExtras(o, P, dt, dead) {
  const sp = o.sp, B = HI; const a = fwd(P, B.thighL), b = fwd(P, B.thighR); const f = Math.max(a, b, 0), r = Math.min(a, b, 0); o.sk = o.sk ?? f; o.sk = Math.max(f, damp(o.sk, f, 14, dt)); o.sr = o.sr ?? r; o.sr = Math.min(r, damp(o.sr, r, 12, dt)); const hp = 0; const st0 = o.wSit || 0; /* седнал: полата ляга в скута и зад гърба */ P.setE(B.skF, -o.sk * (1 - st0) - 0.47 * st0 - 0.03 + hp, 0, 0); P.setE(B.skB, -o.sr * 1.0 + 0.02 + Math.min(0.35, sp * 0.03) + 1.15 * st0, 0, 0);
  // пружина за висящото
  const st = Math.min(dt, 0.05); const lv = o.mounted ? 0 : angd(o.moveYaw - o.yawS), fs = sp * C(lv), ss = sp * S(lv); const want = dead ? 0 : clamp((fs < 0 ? 0.32 * Math.min(1, -fs) : 1.02 * (1 - Math.exp(-fs * 0.21))) - o.vy * 0.05 * (1 - o.wSwim) - (o.hvy || 0) * 0.16, -0.1, 0.95) * (1 - 0.72 * o.wSwim); /* във вода платът се влачи по гърба */ o.cv += ((want - o.cx) * 55 - o.cv * 9) * st; o.cx += o.cv * st; const side = clamp(o.yawRate * 0.05 - ss * 0.07, -0.5, 0.5); o.sv += ((side - o.cy) * 50 - o.sv * 8) * st; o.cy += o.sv * st;
  const fl = 0.02 + Math.min(0.11, sp * 0.016), t = o.t, cr = dead ? 0 : o.act?.c === clips.roll ? 0.12 : 1, sitC = o.wSit * (o.M.a?.race === 'zmey' ? 0.74 : 0.5) + o.wRide * 0.25; o.fp = ((o.fp || 0) + dt * (2.6 + Math.min(9, sp) * 1.25)) % 6.28319; const wv = Math.min(1, sp / 7), fp = o.fp; const cw = P.w, cyw = dead ? 0 : clamp(Math.atan2(cw[2 * 16 + 8], cw[2 * 16 + 10]), -0.8, 0.8) * -0.8 * Math.min(1, o.cx * 1.2); P.setE(B.cape1, Math.max(0.02 + 0.17 * o.wAir, o.cx * 0.78 + 0.05 + sitC - r * 0.3 * (1 - wv) + S(fp) * (0.012 + 0.07 * wv)) * cr, cyw, o.cy * 0.4 + S(t * 3.1) * fl * 0.4); P.setE(B.cape2, (o.cx * 0.05 * (1 - wv) - 0.10 * wv + S(fp - 1.7) * (0.015 + 0.20 * wv)) * cr, 0, o.cy * 0.3); P.setE(B.cape3, (o.cx * 0.05 * (1 - wv) - 0.12 * wv + S(fp - 3.4) * (0.02 + 0.30 * wv)) * cr, 0, o.cy * 0.25); P.s[B.cape1] = 1 + 0.02 * (0.12 + 0.88 * wv) * (dead ? 0 : 1);
  P.setE(B.hair1, clamp(o.cx * 0.55 + S(t * 6 + 1) * fl * 0.6, -0.1, 0.8), 0, o.cy * 0.5 + S(t * 2.3) * 0.02); P.setE(B.hair2, clamp(o.cx * 0.35 + S(t * 6 - 0.4) * fl, -0.15, 0.6), 0, o.cy * 0.4);
  if (!dead) stand(o, P);
  if (o.M.a?.race === 'zmey') tailPose(o, P, dt, dead, fs, ss);
  o.blink -= dt; let e = 0; if (dead) e = 1; else if (o.blink < 0.14) { e = S(clamp(1 - o.blink / 0.14, 0, 1) * Math.PI); if (o.blink <= 0) o.blink = 1.8 + ((S(o.t * 91.7) + 1) * 2.1); } const lp = P.body?.lid; P.setE(B.lids, e * (lp ? lp[3] : LID()), 0, 0); if (lp) about(P, B.lids, 0, lp[1], lp[2]); if (!dead) { o.sac = (o.sac || 0) - dt; if (o.sac <= 0) { o.sac = 0.5 + 1.6 * Math.abs(S(o.t * 37.1)); o.sx = 0.13 * S(o.t * 71.3); o.sy = 0.05 * S(o.t * 53.9); } const ey = clamp((o.lookYaw - o.look) * 0.9 + o.sx * (o.combatT > 0 ? 0.3 : 1), -0.42, 0.42), ex = clamp((o.lookPitch - o.lookP) * 0.9 + o.sy, -0.25, 0.25); o.ex = damp(o.ex || 0, ex, 28, dt); o.ey = damp(o.ey || 0, ey, 28, dt); P.setE(B.eyeL, o.ex, o.ey, 0); P.setE(B.eyeR, o.ex, o.ey, 0); if (lp) { about(P, B.eyeL, lp[0], lp[1], lp[2]); about(P, B.eyeR, -lp[0], lp[1], lp[2]); } }
}
/** Костта се върти около точка, отместена с (x, y, z) от ставата ѝ: очите на различните лица не са на едно място. */
function about(P, i, x, y, z) { const q = P.q, a = i * 4, X = q[a], Y = q[a + 1], Z = q[a + 2], W = q[a + 3], u = 2 * (Y * z - Z * y), v = 2 * (Z * x - X * z), w = 2 * (X * y - Y * x), t = i * 3; P.t[t] = P.rest[t] - W * u - (Y * w - Z * v); P.t[t + 1] = P.rest[t + 1] - W * v - (Z * u - X * w); P.t[t + 2] = P.rest[t + 2] - W * w - (X * v - Y * u); }
function bipedExtras(o, P) { const B = P.def.ix, t = o.t; P.setE(B.jaw, 0.10 + 0.05 * S(t * 1.6) + (o.act && o.act.atk ? 0.45 * S(clamp(o.act.t / o.act.c.dur, 0, 1) * Math.PI) : 0) + (o.cast ? 0.4 : 0), 0, 0); P.setE(B.tl1, 0.1, S(t * 2) * 0.2, 0); P.setE(B.tl2, 0.1, S(t * 2 - 0.8) * 0.3, 0); }
function wraithExtras(o, P, dt) { const B = P.def.ix, t = o.t, sp = Math.min(1, o.sp / 5); P.t[1] = 0.95 + (o.deadT ? 0 : 0.16 + 0.07 * S(t * 1.7)); P.t[0] = 0; P.t[2] = 0; P.setE(0, 0.12 + sp * 0.3, S(t * 0.7) * 0.06, S(t * 1.1) * 0.05); for (let i = 0; i < 3; i++) P.setE(B['w' + (i + 1)], 0.10 + sp * 0.28 + 0.16 * S(t * 2.4 - i), 0.45 * S(t * 1.5 - i * 0.6), 0.16 * C(t * 2.0 - i)); void dt; if (o.deadT) P.t[1] = Math.max(0.2, 1.0 - o.deadT); }
/** Резерва без записани клипове. */
function simplePose(o, P) { const w = o.phase * TAU, m = o.wMove, run = Math.min(1, o.sp / 6); const a = 0.8 * m * (0.5 + run * 0.5); P.setE(4, 0, 0, -1.4); P.setE(8, 0, 0, 1.4); P.setE(12, -S(w) * a, 0, 0); P.setE(16, S(w) * a, 0, 0); P.setE(13, (1 + C(w)) * a * 0.7, 0, 0); P.setE(17, (1 - C(w)) * a * 0.7, 0, 0); P.addE(4, S(w) * a, 0, 0); P.addE(8, -S(w) * a, 0, 0); P.setE(2, 0.03 * S(o.t * 1.8), 0, 0); if (o.M.type === 'human') humanExtras(o, P, 0.016, false); }
function animateBeast(o, dt) {
  const st = o.st, M = o.M; o.t += dt; st.t = o.t; const sp = o.sp / M.scale; st.speed = damp(st.speed, sp, 9, dt); st.phase = (st.phase + st.speed / Math.max(0.15, M.b.stride(st.speed)) * dt) % 1; if (o.act) { o.act.t += dt; const u = o.act.t / o.act.dur; st.atk = u >= 1 ? -1 : u; if (u >= 1) o.act = null; } st.cast = damp(st.cast || 0, o.cast ? 1 : 0, 7, dt); st.alert = o.combatT > 0; st.hitN = damp(st.hitN || 0, 0, 6, dt); if (o.anim === 'dead' || o.deadT > 0) { o.deadT += dt; st.dead = Math.min(1, o.deadT / 0.75); st.speed = 0; } else st.dead = 0; o.h.pose.reset(); M.b.pose(o.h.pose, st);
}

export function createEntityRenderer({ scene, camera, heightAt, quality = 'medium' }) {
  const ents = new Map(), group = new THREE.Group(); group.name = 'entities'; scene.add(group); const labels = createLabels({ scene, camera }), vfx = createVfx({ scene, heightAt, quality }); vfx.setCamera?.(camera);
  let Q = quality, target = null, frame = 0, time = 0, selfId = null, selfHidden = false, shake = 0; const queue = []; let crowd = 1; const LODQ = { low: [0.46, 0.32], medium: [0.72, 0.37], high: [1, 0.55], ultra: [1.35, 0.8] };
  setMatQuality(quality); let ready = false; Promise.all([clipsLoaded(), matsLoaded(), anatLoaded(), hairLoaded()]).then(() => { ready = true; });
  const chariots = createChariots({ geoOf, vfx, heightAt }), trails = createTrails(scene), later = []; const after = (s, f) => later.push({ t: time + s, f });
  /** Точка от кост в света. */
  const wpt = (o, i, x, y, z, v) => { if (!o.h) { v.copy(o.g.position); v.y += 1.4; return v; } /* тялото вече го няма, а ефектът още свети */ if (i === 'tool') v.set(x, y, z).applyMatrix4(o.tool.matrix); else o.h.pose.point(i, x, y, z, v); v.multiplyScalar(o.M.scale).add(o.h.mesh.position); const a = o.yawS, X = v.x, Z = v.z; v.x = X * C(a) + Z * S(a); v.z = -X * S(a) + Z * C(a); return v.add(o.g.position); };
  const abil = createAbilityFx({ scene, vfx, heightAt, quality, ents, wpt, after, now: () => time, self: () => selfId, shake: (s) => { shake = Math.max(shake, s); } });
  const zmey = createZmeycheta({ scene, heightAt, vfx, ents, self: () => selfId }); zmey.setQuality(quality); const eggs = createEggs({ scene, heightAt, vfx, ents, self: () => selfId }); eggs.setQuality(quality); const stage = createStage({ scene, geoOf: (k, f) => geoOf(k, f), heightAt, vfx, ents, self: () => selfId, zmey, eggs, shake: (s) => { shake = Math.max(shake, s); } }); stage.setQuality(quality); const ezda = createEzda({ scene, heightAt, vfx, ents, self: () => selfId, zmey, shake: (s) => { shake = Math.max(shake, s); } }); ezda.setQuality(quality); ezda.patch = (id, f) => patch(id, f); const blob = blobShadows(scene); const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere();

  function spawn(e) {
    if (ents.has(e.id)) remove(e.id); const seed = (strHash(e.id) % 997) / 997 * 7; const g = new THREE.Group(); g.position.set(e.x, e.y, e.z); g.rotation.y = e.yaw || 0; group.add(g); if (e.self) selfId = e.id;
    const o = { id: e.id, e: { ...e }, g, h: null, M: null, lod: -1, gref: null, t: seed, seed, sp: 0, anim: e.dead || e.hp === 0 && e.kind !== 'npc' ? 'dead' : e.anim || 'idle', yawS: e.yaw || 0, yaw: e.yaw || 0, moveYaw: e.yaw || 0, yawRate: 0, accel: 0, vy: 0, px: e.x, py: e.y, pz: e.z, phase: seed % 1, idleRate: 0.92 + (seed % 1) * 0.16, wSwim: 0, wSit: 0, wRide: 0, wAir: 0, wMove: 0, wCombat: 0, wBlock: 0, wCast: 0, legYaw: 0, airT: 9, landT: 9, deadT: 0, combatT: 0, exert: 0, breath: seed % 1, breathV: 0, lean: 0, pitch: 0, look: 0, lookYaw: 0, lookP: 0, lookPitch: 0, cx: 0, cv: 0, cy: 0, sv: 0, blink: 1 + seed % 3, act: null, cast: null, mounted: false, flash: 0, fcol: [1, 1, 1], alpha: 1, tint: null, acc: 0, dist: 0, dirty: true, st: { t: 0, phase: seed % 1, speed: 0, atk: -1, cast: 0, dead: 0, seed }, auras: new Set((e.auras || []).map((a) => a.aura || a.id)) };
    if (o.anim === 'dead') o.deadT = 5; ents.set(e.id, o); if (e.kind === 'grave') { grave(o); return; } remodel(o); if (e.mounted || e.polet || e.yz) mount(o, true); if (e.cast && e.cast.ability !== 'mount') { o.cast = e.cast; labels.cast(o, e.cast.ability, castDur(e.cast), e.cast.kick); } auraLook(o);
  }
  function grave(o) { const G = geoOf('grave', () => { const g = new Geo(1); g.set('#8a857a', L.stone, 0, 0, 1.4); g.box([0, 0.55, 0], [0.55, 1.1, 0.16], { b: 0.04 }); g.ball([0, 1.10, 0], [0.275, 0.18, 0.08], { n: 14, h: 8 }); g.set('#4a3a28', L.stone, 0, 0, 2).ball([0, 0.0, 0.55], [0.45, 0.20, 0.75], { n: 14, h: 7 }); g.set('#e8d8a0', L.plain, 0, 0.5); g.box([0, 0.85, 0.085], [0.03, 0.30, 0.02], { b: 0.004 }); for (const s of [1, -1]) { g.box([s * 0.11, 0.85, 0.085], [0.03, 0.30, 0.02], { b: 0.004 }); g.tube([[0, 0.9, 0.088], [s * 0.06, 1.0, 0.088]], 0.014, { n: 4 }); } return { build: () => g.build(false) }; }); G.refs++; o.gref = G; o.M = { h: 1.4, r: 1.2, scale: 1, type: 'grave' }; const m = new THREE.Mesh(G.geo, bodyMaterial); m.castShadow = true; o.g.add(m); }
  function remodel(o) { const M = modelOf(o.e); if (o.M && o.M.key === M.key) return; if (o.M && o.h && o.M.type !== M.type) dropBody(o); o.M = M; o.und = M.m?.shape === 'skeleton'; o.lod = -1; o.dirty = true; if (!queue.includes(o)) queue.push(o); }
  function dropBody(o) { if (o.h) { o.g.remove(o.h.mesh); o.h.dispose(); o.h = null; } if (o.gref) { o.gref.refs--; o.gref = null; } }
  function setLod(o, lod) { const M = o.M, q = LODQ[Q][lod], key = M.key + '|' + q; const g = geoOf(key, buildFn(M, q)); g.refs++; if (o.gref) o.gref.refs--; o.gref = g; o.lod = lod; o.dirty = false; if (!o.h) { const def = M.type === 'human' ? humanDef : M.b.def; o.h = makeSkinned(g.geo, def, bodyMaterial, M.r * 1.25, M.h * 0.5); o.h.mesh.scale.setScalar(M.scale); o.h.mesh.receiveShadow = true; o.g.add(o.h.mesh); if (M.glow) o.fcol = [0.75, 0.95, 1]; } else o.h.mesh.geometry = g.geo; o.first = true; }
  const horseQ = () => Q === 'ultra' ? 1.25 : Q === 'high' ? 1 : 0.6, horseKey = (m) => 'mount:' + m.color + Q;
  function horseFor(o) { const m = horseModel(o.id), g = geoOf(horseKey(m), () => HORSE.make(m, horseQ())); g.refs++; const hh = makeSkinned(g.geo, HORSE.def, bodyMaterial, 2.2, 1.1); hh.mesh.receiveShadow = true; o.g.add(hh.mesh); return { hg: g, hh, hst: { t: 0, phase: 0, speed: 0, atk: -1, cast: 0, dead: 0, seed: o.seed, alert: true } }; }
  /** Викане на коня: ездачът маха и свирва, конят долита в галоп отзад и спира до него. */
  function callHorse(o, s) { if (o.mounted || o.call || o.M.type === 'beast') return; action(o, 'wave', { len: Math.max(0.9, s), fin: 0.1, fout: 0.15 }); if (o.dist < 90) o.call = { ...horseFor(o), t: 0, s }; }
  function dropCall(o) { const c = o.call; if (!c) return; o.call = null; o.g.remove(c.hh.mesh); c.hh.dispose(); c.hg.refs--; }
  function callTick(o, dt) {
    const c = o.call, k = Math.min(1, (c.t += dt) / c.s), q = 1 - (1 - k) ** 1.7, m = c.hh.mesh, x = 1.15 + 2.6 * (1 - q), z = -15 * (1 - q), sn = S(o.yawS), cs = C(o.yawS), p = o.g.position; if (c.t > c.s + 0.6) return dropCall(o);
    const v = c.z == null ? 14 : Math.hypot(x - c.x, z - c.z) / Math.max(dt, 1e-3); c.x = x; c.z = z; m.position.set(x, heightAt(p.x + x * cs + z * sn, p.z - x * sn + z * cs) - p.y, z); m.rotation.y = -0.17 * (1 - q); const s = c.hst; s.t += dt; s.speed = damp(s.speed || v, v, 12, dt); s.phase = (s.phase + s.speed / Math.max(0.2, HORSE.stride(s.speed)) * dt) % 1;
    c.hh.pose.reset(); HORSE.pose(c.hh.pose, s); c.hh.pose.solve(); c.hh.flush(); c.hh.fx[8] = Math.min(1, k * 5); c.hh.sk.dirty = true; m.castShadow = o.dist < 24 && Q !== 'low';
    if (v > 3 && Math.random() < dt * 40) vfx.emit(p.x + x * cs + z * sn, p.y + m.position.y + 0.12, p.z - x * sn + z * cs, (Math.random() - 0.5) * 0.8, 0.6, (Math.random() - 0.5) * 0.8, vfx.SP.smoke, '#a89878', 0.3, 1.1, 0.7, { add: 0, a: 0.35 });
  }
  function mount(o, on) {
    const cart = on && !!(o.e.ride || o.e.polet || o.e.yz) && o.M.type === 'human'; if (on === o.mounted && cart === !!o.ch) return; if (on && o.mounted) mount(o, false); const gp = o.g.position; // пътната поща вози с колесница
    if (cart) { dropCall(o); o.mounted = true; if (o.e.polet) { o.ch = stage.mount(o); return; } if (o.e.yz) { o.ch = ezda.mount(o); return; } o.ch = chariots.make(o, Q); vfx.smoke(gp.x, gp.y, gp.z, 20, 2.6, '#d8d0c0'); return; } if (o.ch) { const zm = o.ch.zmey; o.ch.dispose(); o.ch = null; o.mounted = false; if (!zm) vfx.smoke(gp.x, gp.y, gp.z, 16, 2.4, '#d8d0c0'); return; }
    o.mounted = on; if (on) { const c = o.call; if (c) { o.call = null; c.hh.mesh.position.set(0, 0, 0); c.hh.mesh.rotation.y = 0; } const { hg, hh, hst } = c || horseFor(o); o.hg = hg; o.hh = hh; o.hst = hst; vfx.smoke(o.g.position.x, o.g.position.y, o.g.position.z, 12, 1.5, '#d8d0c0'); } else if (o.hh) { o.g.remove(o.hh.mesh); o.hh.dispose(); o.hg.refs--; o.hh = null; if (o.h) o.h.mesh.position.y = 0; } }
  function patch(id, f) { const o = ents.get(id); if (!o) return; Object.assign(o.e, f); if (o.M?.type === 'grave') return; if (f.race || f.classId || f.look || f.equip || f.mob || f.npc) remodel(o); if ('mounted' in f || 'ride' in f || 'polet' in f || 'yz' in f) mount(o, !!(o.e.mounted || o.e.polet || o.e.yz)); if ('cast' in f) { if (!f.cast) labels.castEnd(o, false); else if (f.cast.ability !== 'mount' && !o.cb?.on) labels.cast(o, f.cast.ability, castDur(f.cast), f.cast.kick); o.cast = f.cast && f.cast.ability !== 'mount' ? f.cast : null; } if (f.auras) { o.auras = new Set(f.auras.map((a) => a.aura || a.id)); auraLook(o); } if ('dead' in f && !f.dead || f.anim && f.anim !== 'dead' && o.deadT) revive(o); if (f.dead) die(o); if ('target' in f && f.target && o.e.kind === 'mob') o.combatT = 6; o.lbl = true; }
  function auraLook(o) { let a = 1, tint = null; for (const id of o.auras) { if (/stealth|shadow|sianka|syanka|invis|skrit/.test(id)) a = 0.38; else if (/frost|ice|chill|freez|led/.test(id)) tint = [0.45, 0.75, 1, 0.42]; else if (/poison|venom|otrov/.test(id)) tint = [0.45, 0.9, 0.3, 0.32]; else if (/burn|fire|ember|zhar/.test(id)) tint = [1, 0.45, 0.15, 0.28]; else if (/fury|rage|yarost|enrage/.test(id)) tint = [1, 0.25, 0.15, 0.25]; } o.alphaT = a; o.tint = tint; }
  /** Падането изчаква мига, в който оръжието стига целта. */
  function die(o) { const w = (o.holdDead || 0) - time; if (w > 0.01 && w < 1) { if (!o.dying) { o.dying = true; after(w, () => { if (o.dying) { o.dying = false; o.holdDead = 0; die(o); } }); } return; } o.anim = 'dead'; o.e.anim = 'dead'; o.cast = null; o.act = null; o.deadT = Math.max(o.deadT, 0.001); o.lbl = true; }
  function revive(o) { o.dying = false; o.holdDead = 0; o.deadT = 0; if (o.anim === 'dead') o.anim = 'idle'; o.act = null; }
  function remove(id) { const o = ents.get(id); if (!o) return; dropCall(o); mount(o, false); dropBody(o); group.remove(o.g); labels.drop(o); ents.delete(id); if (target === id) target = null; const i = queue.indexOf(o); if (i >= 0) queue.splice(i, 1); }
  function setTransform(id, x, y, z, yaw, anim, speed, strafe) { const o = ents.get(id); if (!o) return; if (anim === 'dead' && time < (o.holdDead || 0)) anim = null; o.g.position.set(x, y, z); o.yaw = yaw || 0; if (anim) { if (anim !== 'dead' && o.anim === 'dead') revive(o); o.anim = anim; } o.spIn = speed || 0; o.strafe = strafe ?? null; }
  function action(o, name, opt = {}) { if (!o || !o.M || o.anim === 'dead') return; if (o.M.type === 'beast') { o.act = { t: 0, dur: opt.dur || 0.75 }; return; } const c = clips[name]; if (!c) return; const len = opt.len || c.dur; o.act = { c, t: 0, rate: c.dur / len, full: opt.full, atk: opt.atk, bow: opt.bow, col: opt.col, k: opt.k, fin: opt.fin, fout: opt.fout, dur: opt.dur, hold: opt.hold }; }
  /** Замахване: сменя вариантите, връща вида на оръжието и помни кога острието стига целта. */
  function attack(o, weapon, col, clip) {
    if (!o?.M) return; o.combatT = 6; const a = o.M.a; let k = weapon || a?.kind || o.M.weapon || 'unarmed'; if (a?.weapon?.big && k !== 'bow' && k !== 'staff') k = 'big'; else if (a?.weapon?.dual || k === 'dagger' && a?.offhand?.kind === 'dagger') k = 'dual'; else if (k === 'spear' && a?.twoHand) k = 'pike'; if (o.M.type === 'biped' && !o.M.weapon) k = 'unarmed'; o.hitAt = time; if (o.M.type === 'beast') { action(o); o.hitAt = time + 0.24; return k; }
    o.n = (o.n || 0) + 1; if (k === 'bow') { const dr = o.act?.bow && o.act.t > 1.5, gap = clamp(time - (o.shotAt || 0), 0.6, 6); o.shotAt = time; action(o, 'bowShot', { atk: true, bow: true, k }); const q = o.act; if (q) { q.t = dr ? 0.235 : 0.12; q.rate = dr ? 1 : 1.6; q.rel = true; q.re = Math.max(1, 1.5 / Math.max(0.5, gap - 0.12)); o.loose = dr ? 0.03 : 0.09; } return k; }
    const L2 = ATK[k] || ATK.unarmed, n = clip || (o.M.type === 'biped' && k === 'unarmed' ? ['s2', 'a1'][o.n % 2] : L2[o.n % L2.length]), K = clips[n]; action(o, n, { atk: true, k, col, fin: 0.07 }); o.hitAt = time + (K?.hit || 0.25); return k;
  }
  const chest = (o) => (v) => { const p = o.g.position; return v.set(p.x, p.y + o.M.h * 0.55 * o.M.scale + (o.mounted ? 1 : 0), p.z); }, feet = (o) => (v) => v.copy(o.g.position), hand = (o) => (v) => { if (o.h && o.M.type !== 'beast') { const s = o.M.a?.kind === 'bow' ? 7 : 11; o.h.pose.point(s, 0, 0, 0, v); v.multiplyScalar(o.M.scale).add(o.h.mesh.position); const a = o.yawS, x = v.x, z = v.z; v.x = x * C(a) + z * S(a); v.z = -x * S(a) + z * C(a); return v.add(o.g.position); } const p = o.g.position, r = o.M.r * 0.6 * o.M.scale; return v.set(p.x + S(o.yawS) * r, p.y + o.M.h * 0.7 * o.M.scale, p.z + C(o.yawS) * r); };
  /** Стрела или снаряд: излита в мига на пускането от ръката и стига целта точно за travel ms. */
  function shoot(o, T, travel, x, d = 0) { const dur = travel / 1000, w = Math.min(d, dur * 0.4), end = chest(T); after(w, () => { if (!ents.has(o.id) || !o.M) return; let last = null; vfx.proj({ from: hand(o)(new THREE.Vector3()), to: (v) => { if (ents.has(T.id) && T.M) { end(v); (last ||= new THREE.Vector3()).copy(v); return v; } return last ? v.copy(last) : v.copy(T.g.position); }, dur: dur - w, ...x }); }); }
  /** Набег: тича или скача по пътя с прах след себе си, замахът и ударът падат в мига на пристигането. */
  function rush(o, T, a, d, col, sc, X, Y, Z) {
    const s = d.ms / 1000, p = o.g.position, beast = o.M.type === 'beast', big = Math.max(1, o.M.scale); vfx.smoke(p.x, p.y, p.z, 14, 1.4 * big); o.rush = time + s; o.rushLeap = !!d.leap; o.act = null; o.combatT = 6;
    if (beast) after(Math.max(0, s - 0.24), () => { if (ents.has(o.id)) action(o); });
    else if (d.leap && clips.jumpChop) { const c = clips.jumpChop; action(o, 'jumpChop', { atk: true, full: true, fin: 0.08, len: s * c.dur / (c.hit || c.dur * 0.5), col, k: o.M.a?.weapon?.big ? 'big' : o.M.a?.kind || o.M.weapon }); }
    else after(Math.max(0, s - 0.2), () => { if (!ents.has(o.id) || o.anim === 'dead') return; attack(o, null, col); if (o.act && o.act.c.hit > 0.2) o.act.t = o.act.c.hit - 0.2; });
    after(s, () => { if (!ents.has(o.id) || !o.M) return; const q = T?.M && ents.has(T.id) ? T.g.position : null, x = q ? q.x : X, y = q ? q.y : Y, z = q ? q.z : Z; vfx.burst(x, y + 0.9, z, sc, col, 1.5, 20); vfx.nova(x, y, z, d.leap ? 3.2 : 2.4, sc, col); vfx.smoke(p.x, p.y, p.z, 12, 1.3 * big); if (o.id === selfId || T?.id === selfId) shake = 0.3; });
  }
  function castFx(e) {
    const o = ents.get(e.src), a = ABILITIES[e.ability]; if (!a) return; const T = ents.get(e.tgt), col = a.color || '#ffffff', sc = a.school || 'physical', p = o?.g.position, big = o?.M ? Math.max(1, o.M.scale) : 1; if (!o?.M) return; o.cast = null; o.combatT = a.vfx === 'buff' ? o.combatT : 6; const area = a.area?.radius || a.radius || (typeof a.area === 'number' ? a.area : 0) || 5; const X = e.x ?? T?.g.position.x ?? p.x, Y = e.y ?? T?.g.position.y ?? p.y, Z = e.z ?? T?.g.position.z ?? p.z; const yaw = T && T !== o ? Math.atan2(T.g.position.x - p.x, T.g.position.z - p.z) : Math.hypot(X - p.x, Z - p.z) > 0.5 ? Math.atan2(X - p.x, Z - p.z) : o.yaw; const phys = sc === 'physical';
    if (!a.classId && !a.race && e.ability !== 'home' ? false : abil.cast(o, T, e, a, { X, Y, Z, yaw })) { if (e.dash) { o.rush = time + e.dash.ms / 1000; o.rushLeap = true; } return; }
    const bow = o.M.a?.kind === 'bow', beast = o.M.type === 'beast'; let hit = 0; // hit: след колко секунди стига острието
    if (e.dash) return rush(o, T, a, e.dash, col, sc, X, Y, Z);
    if (a.vfx === 'melee' || a.vfx === 'cone' && phys && !bow) { attack(o, null, col); hit = Math.max(0, o.hitAt - time); if (T) T.holdDead = o.hitAt; } else if (bow && phys && /projectile|rain|cone/.test(a.vfx)) { attack(o, 'bow'); } else if (beast) action(o); else { const n = castClip(a, o.M.a?.kind || o.M.weapon); action(o, clips[n] ? n : 'castShoot', { atk: true, fin: 0.06, len: a.vfx === 'charge' ? 0.75 : 0, col, k: o.M.a?.weapon?.big ? 'big' : o.M.a?.kind || o.M.weapon }); }
    switch (a.vfx) {
      case 'melee': { if (!T) break; after(hit, () => { if (!T.M || !ents.has(T.id)) return; const q = chest(T)(v3); vfx.burst(q.x, q.y, q.z, sc, col, 0.9, 12); }); if (beast) { const q = chest(T)(v3), d = Math.hypot(q.x - p.x, q.z - p.z) || 1; vfx.slash(p.x + (q.x - p.x) / d * 0.4, p.y + 1.15 * big, p.z + (q.z - p.z) / d * 0.4, yaw, col, Math.min(3.4, Math.max(1.7, d * 0.95)), {}); } break; }
      case 'charge': { vfx.smoke(p.x, p.y, p.z, 14, 1.4); vfx.burst(X, Y + 0.8, Z, sc, col, 1.4, 20); vfx.nova(X, Y, Z, 2.4, sc, col); break; }
      case 'nova': vfx.nova(p.x, p.y, p.z, area, sc, col); if (phys) vfx.smoke(p.x, p.y, p.z, 14, 1.3); break;
      case 'cone': vfx.cone(p.x, p.y, p.z, yaw, area, a.area?.cone || a.area?.angle || 80, sc, col, o.M.type === 'beast' && big > 1.2 ? o.M.h * big * 0.72 : 0, o.M.type === 'beast' && big > 1.2 ? big * 1.1 : 0); if (phys && o.M.a?.kind !== 'bow') vfx.slash(p.x, p.y + 1.1 * big, p.z, yaw, col, 3); break;
      case 'buff': { const t = T || o; vfx.buff(feet(t), sc, col, Math.min(2, t.M.scale)); if (/wall|shield|icebark|guard|pokrov/.test(e.ability)) vfx.shield(feet(t), col, Math.min(2, t.M.scale)); break; }
      case 'strike': if (/meteor/.test(e.ability)) vfx.meteor(X, Y, Z, col, area); else vfx.strike(X, Y, Z, sc, col, 1.3); break;
      case 'rain': vfx.rain(X, Y, Z, area, sc, col, 1.2); break;
      case 'beam': if (T) after(0.1, () => { if (ents.has(o.id) && ents.has(T.id)) vfx.beam(hand(o), chest(T), sc, col, 0.7, 0.34 * big); }); break;
      case 'projectile': if (T) shoot(o, T, e.travel || 300, { school: sc, col, size: big, sprite: /web/.test(e.ability) ? 'web' : null }, bow && phys ? o.loose : beast ? 0 : 0.10); break;
      default: vfx.burst(X, Y + 1, Z, sc, col);
    }
  }
  /** Видимата част на удара: пада върху целта, когато оръжието я достигне. */
  function wound(e, o, s) {
    const crit = e.crit, mine = e.src === selfId, me = e.tgt === selfId, r = e.result, hit = !r || r === 'hit', hum = o.M.type === 'human', free = !o.cast && !o.toolK && o.M.type !== 'beast' && o.anim !== 'dead' && (!o.act || !o.act.atk || o.act.t > (o.act.c.hit || 0.25) + 0.12 && !o.act.bow);
    if (e.aura && hit) { o.flash = 0.10; if (mine || me || o.dist < 30) labels.number(o, String(Math.round(e.amount)), { crit, col: me ? '#ff7a5a' : '#a8ff4a', soft: me ? 'me' : 'dot' }); return; }
    if (hit) { o.flash = o.M.scale * o.M.h > 2.6 ? 0.18 : 0.32; o.st.hitN = 1; const a = e.ability && ABILITIES[e.ability]; const c = chest(o)(v0); if (!a || a.school === 'physical') vfx.burst(c.x, c.y, c.z, 'physical', '#ffe8c0', crit ? 1.2 : 0.7, crit ? 12 : 5); if (free && !o.act) action(o, (o.hn = (o.hn || 0) + 1) % 2 ? 'hitA' : 'hitB', { len: 0.45, fin: 0.05, fout: 0.5 }); if (me && crit) shake = 0.25; }
    else if (r === 'parry' || r === 'block') { const sh = hum && o.M.a.offhand?.kind === 'shield'; if (free) { if (r === 'block' && (sh || !hum)) action(o, 'blockHit', { len: 0.42, fin: 0.05 }); else action(o, hum && (o.M.a.kind === 'bow' || !o.M.a.weapon) ? 'blockHit' : 'parry', { fin: 0.05 }); }
      const a = s?.g.position, p = o.g.position, d = a ? Math.hypot(a.x - p.x, a.z - p.z) || 1 : 1, q = 0.55 * o.M.scale, x = p.x + (a ? (a.x - p.x) / d : S(o.yawS)) * q, z = p.z + (a ? (a.z - p.z) / d : C(o.yawS)) * q, y = p.y + o.M.h * 0.64 * o.M.scale; if (o.dist < 45) sparks(x, y, z, r === 'parry' ? 14 : 9, r === 'parry' ? 1 : 0.7); }
    if (mine || me || o.dist < 30) { const col = me ? '#ff5a44' : crit && hit ? '#ff9a2e' : e.ability ? '#ffd860' : '#ffffff'; if (hit) labels.number(o, String(Math.round(e.amount)), { crit, col }); else { labels.number(o, r === 'dodge' ? 'dodge' : r === 'block' ? 'block' : r === 'parry' ? 'parry' : 'absorb', { col: r === 'parry' ? '#ffd24a' : r === 'block' ? '#9fb8d4' : '#cfe0f0' }); if (r === 'block' && e.amount > 0) after(0.16, () => { if (ents.has(o.id) && o.M) labels.number(o, String(Math.round(e.amount)), { col }); }); } }
  }
  function sparks(x, y, z, n, k = 1) { const R = Math.random; if (Q === 'low') n = Math.ceil(n / 2); vfx.emit(x, y, z, 0, 0, 0, vfx.SP.glow, '#ffe9b0', 0.55 * k, 0.1, 0.13, {}); for (let i = 0; i < n; i++) { const a = R() * TAU, v = (1.2 + R() * 3) * k; vfx.emit(x, y, z, S(a) * v, 0.6 + R() * 2.4, C(a) * v, vfx.SP.streak, R() < 0.5 ? '#ffd070' : '#fff2c8', 0.10 + R() * 0.07, 0.02, 0.25 + R() * 0.25, { g: 9 }); } }
  /** Удар със сечиво: трески от дърво, искри и прах от камък, листа от билка. */
  function toolHit(o) {
    const k = o.toolK, R = Math.random, few = Q === 'low' ? 0.5 : 1; if (!k || o.dist > 40 || !o.h || o.stow < 0.6) return; if (k === 'pick') { wpt(o, 10, 0, 0, 0, v3); for (let i = 0; i < 3 * few; i++) vfx.emit(v3.x, v3.y, v3.z, (R() - 0.5) * 0.8, 0.8 + R() * 0.8, (R() - 0.5) * 0.8, vfx.SP.leaf, '#8fbf5a', 0.09, 0.05, 0.7, { g: 3, add: 0 }); return; }
    if (!o.tool) return; if (k === 'chop') wpt(o, 'tool', 0, 0.14, 0.40, v3); else { wpt(o, 'tool', 0, 0.27, 0.37, v3); wpt(o, 'tool', 0, -0.24, 0.38, v2); if (v2.y < v3.y) v3.copy(v2); } const { x, y, z } = v3, bx = -S(o.yawS), bz = -C(o.yawS);
    if (k === 'chop') { for (let i = 0; i < 9 * few; i++) vfx.emit(x, y, z, bx * (0.4 + R() * 1.6) + (R() - 0.5) * 2.2, 1.0 + R() * 2.2, bz * (0.4 + R() * 1.6) + (R() - 0.5) * 2.2, vfx.SP.rock, R() < 0.5 ? '#e0b878' : '#a87c48', 0.05 + R() * 0.06, 0.04, 0.55 + R() * 0.3, { g: 9, add: 0, spin: 9 }); vfx.emit(x, y, z, 0, 0.3, 0, vfx.SP.smoke, '#c8a878', 0.16, 0.6, 0.4, { add: 0, a: 0.35 }); }
    else { sparks(x, y, z, 11, 0.85); for (let i = 0; i < 6 * few; i++) vfx.emit(x, y, z, bx * R() * 1.5 + (R() - 0.5) * 2, 0.8 + R() * 1.8, bz * R() * 1.5 + (R() - 0.5) * 2, vfx.SP.rock, '#a8a49c', 0.06 + R() * 0.06, 0.05, 0.55, { g: 9, add: 0, spin: 7 }); vfx.emit(x, y, z, 0, 0.4, 0, vfx.SP.smoke, '#b8b4a8', 0.2, 0.8, 0.55, { add: 0, a: 0.4 }); }
  }
  const teles = []; // живите кръгове на земята, за да угаснат при зашеметен вещер
  function event(e) {
    switch (e.k) {
      case 'castStart': { const o = ents.get(e.src), a = ABILITIES[e.ability]; if (!o) break; if (e.ability === 'mount') { callHorse(o, e.dur / 1000); break; } o.cast = { ability: e.ability, start: time, end: time + e.dur / 1000 }; o.castBow = a?.school === 'physical'; o.loopSch = a?.school; o.combatT = 6; labels.cast(o, e.ability, e.dur / 1000, e.kick); o.castCol = a?.color || '#fff'; o.castSch = a?.school || 'physical'; if (abil.castStart(o, e.ability, e.dur / 1000, e.tgt)) o.castSch = 'physical'; break; }
      case 'castStop': { for (let i = teles.length - 1; i >= 0; i--) if (teles[i].src === e.src) { vfx.telegraphStop(teles[i]); teles.splice(i, 1); } const o = ents.get(e.src); if (o) { labels.castEnd(o, e.kicked); o.cast = null; abil.castStop(o); if (o.call) { dropCall(o); o.act = null; } } break; }
      case 'cast': castFx(e); break;
      case 'swing': { const o = ents.get(e.src), T = ents.get(e.tgt); if (!o?.M) break; const k = attack(o, e.weapon); if (e.weapon === 'bow' && T?.M) shoot(o, T, e.travel || 260, { school: 'physical', col: '#e8dcc0' }, o.loose || 0); else if ((e.weapon === 'staff' || e.travel) && T?.M) shoot(o, T, e.travel || 260, { school: o.M.a?.staffSch || 'arcane', col: '#a8d8ff', size: 0.6 }, 0.12); else { if (T) T.holdDead = o.hitAt; if (o.M.type === 'beast' && k !== 'unarmed') { const p = o.g.position; after(0.17, () => { if (ents.has(o.id)) vfx.slash(p.x, p.y + 1.15 * o.M.scale, p.z, o.yawS, '#f4ead0', 1.7 * o.M.scale, { flip: (o.n = (o.n || 0) + 1) % 2 }); }); } } break; }
      case 'dmg': { const o = ents.get(e.tgt), s = ents.get(e.src); if (!o?.M) break; o.combatT = 6; if (s) s.combatT = Math.max(s.combatT, 5); const w = s && s !== o && !e.aura ? (s.hitAt || 0) - time : 0; if (w > 0.02 && w < 0.6 && Math.hypot(s.g.position.x - o.g.position.x, s.g.position.z - o.g.position.z) < (e.ability && s.abHit === e.ability ? 45 : 9)) after(w, () => { if (ents.has(o.id) && o.M) wound(e, o, s); }); else wound(e, o, s); break; }
      case 'heal': { const o = ents.get(e.tgt); if (!o?.M) break; labels.number(o, '+' + Math.round(e.amount), { crit: e.crit, col: e.aura ? '#a4e896' : '#5cf04a', soft: e.aura ? 'hot' : null }); const p = o.g.position; if (e.aura) { vfx.emit(p.x + (Math.random() - 0.5) * 0.7, p.y + 0.6, p.z + (Math.random() - 0.5) * 0.7, 0, 0.8, 0, vfx.SP.star, '#a8ff90', 0.14, 0.04, 0.8, {}); break; } for (let i = 0; i < 6; i++) vfx.emit(p.x + (Math.random() - 0.5) * 0.9, p.y + 0.3 + Math.random() * 1.2, p.z + (Math.random() - 0.5) * 0.9, 0, 0.9, 0, vfx.SP.star, '#a8ff90', 0.2, 0.05, 0.8, {}); break; }
      case 'aura': { const o = ents.get(e.tgt); if (!o) break; if (e.on === false) o.auras.delete(e.aura); else o.auras.add(e.aura); auraLook(o); break; }
      case 'death': { const o = ents.get(e.id); if (o) die(o); break; }
      case 'respawn': { const o = ents.get(e.id); if (!o) break; revive(o); vfx.buff(feet(o), 'holy', '#ffe08a'); break; }
      case 'dodge': { const o = ents.get(e.id); if (!o?.M) break; action(o, 'roll', { full: true, fin: 0.04, fout: 0.12 }); if (e.dx || e.dz) o.rollYaw = Math.atan2(e.dx, e.dz); const p = o.g.position; vfx.smoke(p.x, p.y, p.z, 7, 0.9, '#b8a888'); break; }
      case 'telegraph': { const q = vfx.telegraph({ ...e, y: e.y ?? heightAt?.(e.x, e.z) ?? 0 }); q.src = e.src; for (let i = teles.length - 1; i >= 0; i--) if (teles[i].t >= teles[i].dur) teles.splice(i, 1); teles.push(q); break; }
      case 'level': { const o = ents.get(e.id); if (!o?.M) break; const p = o.g.position; vfx.buff(feet(o), 'holy', '#ffd860', 1.25); vfx.strike(p.x, p.y, p.z, 'holy', '#ffd860', 1.6); vfx.nova(p.x, p.y, p.z, 4.5, 'holy', '#ffe9a0'); action(o, 'cheer'); zmey.joy(e.id, 4); o.e.level = e.level; o.lbl = true; break; }
      case 'emote': { const o = ents.get(e.id); if (!o) break; const m = { wave: ['wave', {}], cheer: ['cheer', {}], bow: ['bowE', { full: true }] }[e.emote]; if (m) { action(o, m[0], m[1]); zmey.joy(e.id); } break; }
      case 'nodeHit': { const o = ents.get(e.by); if (!o?.M || o.M.type !== 'human') break; if (!TOOL[o.anim]) { const t = NODE_TYPES[RESOURCE_NODES[e.node]?.type]; o.toolF = { axe: 'chop', pickaxe: 'mine' }[t?.tool] || 'pick'; o.toolT = 1.0; } if (o.toolK && o.toolC) { const n = o.toolC.hit - o.toolP; o.toolN = n > 0.35 ? n - 0.7 : n < -0.35 ? n + 0.7 : n; } break; }
      case 'boss': { const o = ents.get(e.id); if (o?.M) { const p = o.g.position; vfx.nova(p.x, p.y, p.z, 9, 'shadow', '#a02a3a'); shake = 0.5; if (o.M.type === 'human') action(o, 'taunt'); } break; }
    }
  }
  /** Следа от острието само около удара. */
  function blade(o) { const a = o.act, B = BLADE[a.k]; if (a.c.ab) return sweeps(o, a, B); if (a.tr === undefined) { a.tr = null; if (B && a.c.hit && o.dist < 32 && o.M.type !== 'beast') a.tr = [trails.start(o.id, a.col || '#f6f0e2', a.col ? 1 : 0.85), a.k === 'dual' ? trails.start(o.id, a.col || '#f6f0e2', 0.85) : null]; } if (!a.tr || a.t < a.c.hit - 0.13 || a.t > a.c.hit + 0.11) return; for (let i = 0; i < 2; i++) { const t = a.tr[i]; if (t?.on && t.id === o.id) trails.push(t, wpt(o, i ? 7 : 11, 0, 0, B[0], v0), wpt(o, i ? 7 : 11, 0, 0, B[1], v1)); } }
  /** Умения: всяко замахване от списъка на клипа оставя своя следа. sw: [от, до, коя ръка (11 дясна, 7 лява)] */
  function sweeps(o, a, B) { const L = a.c.sw; if (!L || !B || o.dist > 40) return; const T = a.tr ||= L.map(() => undefined); for (let i = 0; i < L.length; i++) { const w = L[i], b = w[2] || 11; if (a.t < w[0] || a.t > w[1] || b === 7 && a.k !== 'dual') continue; const t = T[i] || (T[i] = trails.start(o.id, w[3] || a.col || '#f6f0e2', a.ta)); if (t.on && t.id === o.id) trails.push(t, wpt(o, b, 0, 0, B[0], v0), wpt(o, b, 0, 0, B[1], v1)); } }
  const near6 = (o, s) => { if (!s?.M) return null; const a = o.g.position, b = s.g.position; return (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < 42 ? s : null; };
  const life = createLife({ ents, spawn, remove, setTransform, action, vfx, self: () => selfId, quality: () => Q, target: () => target });
  const horo = createHoro({ scene: group, ents, vfx, say: (o, w) => labels.number(o, w, { col: '#ffd84a' }) });
  /** Рядка искра от епичните части, в цвета на предмета. */
  const AT = { head: [1.80, 0.16], shoulders: [1.52, 0.30], chest: [1.28, 0.24], neck: [1.40, 0.16], cape: [1.0, 0.34], wrist: [1.0, 0.36], hands: [0.88, 0.36], waist: [1.02, 0.24], legs: [0.6, 0.22], feet: [0.2, 0.24], weapon: [1.0, 0.5], offhand: [1.05, 0.45] };
  function glint(o, p) { const E = Object.entries(o.M.a.wear).filter(([k, w]) => w?.q >= 3 && AT[k]); if (!E.length || Math.random() > 0.35 + E.length * 0.1) return; const R = Math.random, [k, w] = E[(R() * E.length) | 0], [h, r] = AT[k], a = R() * TAU; vfx.emit(p.x + Math.sin(a) * r, p.y + h + (R() - 0.5) * 0.2, p.z + Math.cos(a) * r, 0, 0.10, 0, vfx.SP.star, w.col || '#ffd870', 0.02, 0.10, 0.9, { a: 0.8 }); }
  function update(dt, timeMs) { life.update(dt, timeMs); horo.begin(dt, timeMs, selfId, heightAt);
    time += dt; frame++; for (let i = 0; i < later.length; i++) if (later[i].t <= time) { const f = later[i].f; later.splice(i--, 1); f(); }
    uni.uTime.value = time; void timeMs; const cp = camera.position; pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    if (ready && queue.length) {
      queue.sort((a, b) => (b.id === selfId) - (a.id === selfId) || !!a.h - !!b.h || a.dist - b.dist); /* първо който още няма тяло */ const t0 = performance.now();
      for (let i = 0; i < queue.length && performance.now() - t0 < 4; i++) {
        const o = queue[i]; if (!o.dirty || !ents.has(o.id)) { queue.splice(i--, 1); continue; }
        const l = o.id === selfId || o.dist < 15.5 * (Q === 'low' ? 0.6 : Q === 'ultra' ? 1.9 : Q === 'high' ? 1.4 : 1) * crowd ? 0 : 1, q = LODQ[Q][l], key = o.M.key + '|' + q;
        if (!cache.has(key) && !noCrew && !bad.has(key)) { if (orders.size < CREW * 2 + (o.id === selfId ? 1 : 0)) order(key, jobOf(o.M), q); continue; } // строи се отзад; дотогава стои старият модел
        queue.splice(i--, 1); try { setLod(o, l); } catch (err) { console.error('Модел', o.M?.key, err); o.dirty = false; }
      }
      trimCache();
    } else if (ready && !noCrew && !orders.size && frame % 90 === 0) for (const o of ents.values()) if (o.e.kind === 'player' && o.dist < 90) { const m = horseModel(o.id); if (order(horseKey(m), { m }, horseQ())) break; } // конят е готов, преди да го повикат
    { let n = 0; const R = Q === 'low' ? 10 : Q === 'ultra' ? 40 : Q === 'high' ? 24 : 17; for (const o of ents.values()) if (o.h && o.dist < R) n++; crowd = damp(crowd, clamp(16 / Math.max(1, n), 0.45, 1), 2, dt); } /* в тълпа подробният модел остава за най-близките */ blob.begin(); const maxShadow = Q === 'ultra' ? 34 : Q === 'high' ? 40 : Q === 'medium' ? 24 : 0;
    for (const o of ents.values()) {
      const p = o.g.position; o.dist = Math.hypot(p.x - cp.x, p.y - cp.y, p.z - cp.z); if (o.M.type === 'grave') { labels.item(o, target === o.id); continue; }
      // --- движение: гладки производни ---
      { const g = o.gait || (o.gait = gaitState()), hum = o.M.type === 'human' && !o.mounted; o.near = hum && o.h && o.dist < (Q === 'low' ? 9 : Q === 'medium' ? 17 : 40); o.ground = heightAt; rootLag(o, g, dt, p.x - o.px, p.z - o.pz, hum && o.near && o.act?.c !== clips.roll && o.anim !== 'dead' && !o.hw && !o.first); if (hum && o.h) { const a = o.yawS; o.h.mesh.position.x = g.sx * C(a) - g.sz * S(a); o.h.mesh.position.z = g.sz * C(a) + g.sx * S(a); } }
      const ds = o.spIn ?? 0, prev = o.sp; o.sp = damp(o.sp, o.anim === 'dead' ? 0 : ds, 14, dt); o.accel = damp(o.accel, (o.sp - prev) / dt, 8, dt); const mx = p.x - o.px, mz = p.z - o.pz; if (mx * mx + mz * mz > 1e-6) { const my = o.strafe != null ? o.yawS + o.strafe : Math.atan2(mx, mz); o.moveYaw += angd(my - o.moveYaw) * Math.min(1, dt * 14); } o.vy = damp(o.vy, clamp((p.y - o.py) / dt, -15, 15), 10, dt); o.px = p.x; o.py = p.y; o.pz = p.z;
      let ty = o.yaw; if (o.rollYaw != null) { if (o.act?.c === clips.roll) ty = o.rollYaw; else o.rollYaw = null; } const y0 = o.yawS; { const w = o.id === selfId ? 26 : 15, d = angd(o.yawS - ty), e = Math.exp(-w * dt), q = ((o.yv || 0) + w * d) * dt; o.yawS = ty + (d + q) * e; o.yv = ((o.yv || 0) - w * q) * e; } /* завъртане с начало и край, не с рязък тласък */ o.yawRate = damp(o.yawRate, (o.yawS - y0) / dt, 9, dt); o.g.rotation.y = o.yawS;
      o.combatT = Math.max(0, o.combatT - dt); const effort = o.anim === 'sprint' ? 1 : o.combatT > 0 ? 0.6 : o.anim === 'run' && o.sp > 3 ? 0.45 : o.e.hp && o.e.hp < o.e.maxHp * 0.3 ? 0.75 : 0; o.exert = damp(o.exert, effort, effort > o.exert ? 0.5 : 0.22, dt);
      o.tMs = timeMs; if (o.hw > 0.3) o.act = null;
      const tg = o.e.target && ents.get(o.e.target) || (o.e.kind === 'npc' && o.dist < 14 && near6(o, ents.get(selfId))) || (o.id === selfId && target ? ents.get(target) : null); if (tg && tg !== o && tg.g && o.M.type !== 'beast') { const q = tg.g.position, a = angd(Math.atan2(q.x - p.x, q.z - p.z) - o.yawS); o.lookYaw = Math.abs(a) < 1.7 ? clamp(a, -1.1, 1.1) : 0; o.lookPitch = clamp(-(q.y + (tg.M.h || 1.8) * tg.M.scale * 0.8 - p.y - 1.6) / 6, -0.35, 0.35); } else { o.lookPitch = 0; o.lookYaw = o.M.type !== 'beast' && o.wMove < 0.2 ? 0.4 * S(o.t * 0.31 + o.seed) * smooth(0.2, 0.8, S(o.t * 0.23 + o.seed * 2)) : 0; }
      if (o.call) callTick(o, dt);
      if (o.h && o.dist < 20 && o.M.a?.wear && (Q === 'high' || Q === 'ultra') && Math.random() < dt * 1.4) glint(o, p);
      if (o.h) {
        sph.center.set(p.x, p.y + o.M.h * 0.5 * o.M.scale, p.z); sph.radius = o.M.r * 1.4 * o.M.scale + (o.ch ? 4 : o.mounted ? 1.2 : 0); const vis = fr.intersectsSphere(sph) && o.dist < (o.e.kind === 'npc' || o.e.kind === 'life' ? 260 : 170); o.g.visible = (vis || o.dist < 30) && !(o.id === selfId && selfHidden);
        const d = o.dist, near = Q === 'low' ? 0.6 : Q === 'high' || Q === 'ultra' ? 1.4 : 1; o.acc += dt; const step = !vis ? 0.3 : o.id === selfId || o.first ? 0 : d < 20 * near ? 0 : d < 38 * near ? 1 / 32 : d < 70 * near ? 1 / 16 : 1 / 8;
        const wl = o.id === selfId || d < 14 * near * crowd ? 0 : d > 17 * near * crowd ? 1 : o.lod; if (wl !== o.lod && o.lod >= 0 && !o.dirty && queue.length < 3) { const key = o.M.key + '|' + LODQ[Q][wl]; if (cache.has(key)) setLod(o, wl); else { o.dirty = true; queue.push(o); } }
        if (o.acc >= step - 0.004) {
          const a = Math.min(0.35, o.acc); o.acc = 0; o.first = false; if (o.hh) { const s = o.hst, HS = HORSE; s.t += a; s.speed = damp(s.speed, o.sp, 7, a); s.phase = (s.phase + s.speed / Math.max(0.2, HS.stride(s.speed)) * a) % 1; o.hh.pose.reset(); HS.pose(o.hh.pose, s); o.hh.pose.solve(); o.hh.flush(); o.hh.pose.point(0, 0, 0, 0, v1); o.h.mesh.position.set(0, v1.y + 0.30 - 0.95 + 0.0, v1.z - 0.05); } o.ch?.tick(a, timeMs);
          if (o.M.type === 'beast') animateBeast(o, a); else { const p0 = o.toolP; animateHuman(o, a); o.ch?.seat(a); if (o.toolK && o.toolC && (p0 < o.toolC.hit) && o.toolP >= o.toolC.hit) o.toolFx = true; } o.h.pose.solve(); o.h.flush(); if (o.toolFx) { o.toolFx = false; toolHit(o); } if (o.act?.atk) blade(o); else if (o.trail) o.trail = null;
        }
        // --- параметри на материала ---
        o.flash = Math.max(0, o.flash - dt * 4.5); o.alpha = damp(o.alpha, o.alphaT ?? 1, 6, dt); const F = o.h.fx, gl = o.M.glow || 0; F[0] = gl ? 0.7 : 1; F[1] = gl ? 0.95 : 1; F[2] = 1; F[3] = Math.max(o.flash, gl * (0.8 + 0.2 * S(time * 2))); if (o.tint) { F[4] = o.tint[0]; F[5] = o.tint[1]; F[6] = o.tint[2]; F[7] = o.tint[3]; } else F[7] = 0; const fade = o.id === selfId ? smooth(0.55, 1.4, o.dist) : 1; F[8] = o.alpha * fade; F[9] = 1 + 0.25 * S(time * 3 + o.seed); o.h.sk.dirty = true; if (o.hh) { o.hh.fx[8] = o.alpha * smooth(1, 2.2, o.dist); o.hh.sk.dirty = true; }
        o.h.mesh.castShadow = o.dist < maxShadow; o.ch?.frame(o.alpha, o.h.mesh.castShadow, vis && o.dist < 60 && blob); if (o.hh) o.hh.mesh.castShadow = o.h.mesh.castShadow; if (!o.h.mesh.castShadow && vis && o.dist < 60) if (o.deadT > 0.5 && o.M.type !== 'beast' && !o.M.float) { o.h.pose.point(1, 0, 0, 0, v0); const a = o.yawS, k = o.M.scale; blob.add(p.x + (v0.x * C(a) + v0.z * S(a)) * k, p.y, p.z + (v0.z * C(a) - v0.x * S(a)) * k, o.M.r * 0.55 * k); } else blob.add(p.x, p.y, p.z, o.M.r * 0.55 * o.M.scale * (o.mounted ? 1.6 : 1));
        // --- ефекти върху героя ---
        if (vis && o.dist < 45) {
          if (o.cast && o.anim !== 'dead') { if (!o.castSch) { const a = ABILITIES[o.cast.ability]; o.castSch = a?.school || 'physical'; o.castCol = a?.color || '#fff'; } if (o.castSch !== 'physical' && Math.random() < dt * 40) { if (o.M.type === 'human' && Math.random() < 0.5) wpt(o, 6, 0.1, 0, 0, v0); else hand(o)(v0); vfx.emit(v0.x + (Math.random() - 0.5) * 0.35, v0.y + (Math.random() - 0.5) * 0.35, v0.z + (Math.random() - 0.5) * 0.35, 0, 0.7, 0, vfx.SP.glow, o.castCol, 0.42, 0.04, 0.4, {}); } } else o.castSch = null;
          if (o.wSwim > 0.5 && o.M.type === 'human' && o.dist < 32) swimFx(o, dt, vfx, (i, x, y, z, v) => wpt(o, i, x, y, z, v), Q);
          if (o.e.loot && o.anim === 'dead') { const f = Q === 'low' ? 0.5 : 1, r = 0.55 * o.M.scale + 0.15, R = Math.random; if (o.M.type !== 'beast') wpt(o, 1, 0, 0, 0, v3); else v3.copy(p); if (R() < dt * 11 * f) { const a = R() * TAU, q = R() * r; vfx.emit(v3.x + S(a) * q, p.y + 0.15 + R() * 0.45, v3.z + C(a) * q, 0, 0.35 + R() * 0.5, 0, vfx.SP.star, R() < 0.6 ? '#ffd860' : '#fff6d0', 0.17 + R() * 0.12, 0.02, 0.9 + R() * 0.5, { spin: 1.5 }); } if (R() < dt * 3 * f) vfx.emit(v3.x, p.y + 0.35, v3.z, 0, 0.12, 0, vfx.SP.glow, '#ffc850', 0.9, 1.3, 0.9, { a: 0.28, spin: 0 }); }
          if (o.rush > time) { const n = Q === 'low' ? 1 : 2, R = Math.random, k = o.M.scale; for (let i = 0; i < n; i++) { if (!o.rushLeap) vfx.emit(p.x + (R() - 0.5) * 0.6 * k, p.y + 0.12, p.z + (R() - 0.5) * 0.6 * k, (R() - 0.5) * 1.6, 0.7 + R(), (R() - 0.5) * 1.6, vfx.SP.smoke, '#b39f7a', 0.35 * k, 1.5 * k, 0.7 + R() * 0.3, { add: 0, a: 0.42 }); vfx.emit(p.x + (R() - 0.5) * 0.9 * k, p.y + (0.4 + R() * 1.3) * k, p.z + (R() - 0.5) * 0.9 * k, -S(o.yawS) * 3, 0, -C(o.yawS) * 3, vfx.SP.streak, '#fff0cc', 0.10, 0.02, 0.28, { a: 0.7 }); } }
          if (o.sp > 5.5 && o.wSwim < 0.3 && !o.wasAir && Math.random() < dt * (o.mounted ? 16 : 7)) vfx.emit(p.x, p.y + 0.08, p.z, (Math.random() - 0.5) * 0.7, 0.5, (Math.random() - 0.5) * 0.7, vfx.SP.smoke, '#a89878', 0.2, 0.75, 0.6, { add: 0, a: 0.3 });
          if (o.M.type === 'human' && p.y > 38 && o.dist < 22 && o.breath > 0.45 && o.breath < 0.62 && Math.random() < dt * 26) { o.h.pose.point(3, 0, 0.09, 0.14, v0); v0.multiplyScalar(o.M.scale); const a = o.yawS, x = v0.x * C(a) + v0.z * S(a), z = -v0.x * S(a) + v0.z * C(a); vfx.emit(p.x + x, p.y + v0.y + o.h.mesh.position.y, p.z + z, S(a) * 0.35, 0.10, C(a) * 0.35, vfx.SP.smoke, '#e8f0f8', 0.05, 0.32, 0.9, { add: 0, a: 0.32 }); }
          if (o.e.mob === 'pepelen_starets' && o.anim !== 'dead' && Math.random() < dt * 14) vfx.emit(p.x + (Math.random() - 0.5) * 0.8, p.y + 0.2 + Math.random() * 1.7, p.z + (Math.random() - 0.5) * 0.8, 0.15, 0.5 + Math.random() * 0.5, 0, Math.random() < 0.6 ? vfx.SP.glow : vfx.SP.smoke, Math.random() < 0.6 ? '#ff8a30' : '#5a5450', 0.10 + Math.random() * 0.1, 0.04, 1.2, { add: 0.6, a: 0.8 });
          if (gl && Math.random() < dt * (o.e.mob === 'rosina' ? 12 : 5)) vfx.emit(p.x + (Math.random() - 0.5), p.y + Math.random() * 1.8, p.z + (Math.random() - 0.5), 0, 0.3, 0, vfx.SP.star, '#c8fff0', 0.16, 0.02, 1.1, {});
        }
      }
      if (o.e.scena) { /* участник в сцена: без име */ } else if (o.e.kind !== 'life' || target === o.id) labels.item(o, target === o.id); else if (o.isT) { o.isT = false; labels.drop(o); }
    }
    horo.end(dt, timeMs); if (ready) { zmey.update(dt, time, fr, blob, sph, timeMs); eggs.update(dt, cp, wpt, v3); stage.update(dt, cp, blob); ezda.update(dt, cp, time); } blob.end(); const T = target && ents.get(target); if (T?.M) { const p = T.g.position, dead = T.anim === 'dead'; vfx.targetRing(!dead, p.x, p.y, p.z, Math.max(0.75, T.M.r * 0.62 * T.M.scale), hostileColor(T, ents.get(selfId))); } else vfx.targetRing(false);
    labels.update(dt, selfId, ents.get(selfId)); trails.update(dt); abil.update(dt); vfx.update(dt); if (shake > 0) { shake = Math.max(0, shake - dt); const k = shake * 0.09; camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k; }
  }
  function pick(rc) { let best = null, bd = 1e9; const r = rc.ray; for (const o of ents.values()) { if (o.id === selfId || !o.g.visible || !o.M) continue; const p = o.g.position, h = o.M.h * o.M.scale + (o.mounted ? 0.9 : 0), w = Math.max(0.45, o.M.r * (o.M.type === 'beast' ? 0.6 : 0.38) * o.M.scale); v0.set(p.x, p.y + w * 0.5, p.z); v1.set(p.x, p.y + Math.max(w * 0.6, h - w * 0.4), p.z); let slack = w + o.dist * 0.004; const corpse = o.anim === 'dead', loot = corpse && o.e.loot; if (corpse) { const k = o.M.scale; slack = Math.max(loot ? 0.75 : 0.45, o.M.r * (loot ? 0.5 : 0.3) * k) + o.dist * (loot ? 0.012 : 0.004); if (o.h && o.M.type !== 'beast' && !o.M.float) { wpt(o, 3, 0, 0, 0, v0); wpt(o, 13, 0, 0, 0, v1); } else { v0.set(p.x, p.y + 0.35 * k, p.z); v1.set(p.x, p.y + 0.5 * k, p.z); slack *= 1.25; } } const d2 = r.distanceSqToSegment(v0, v1, v2, v3); if (d2 < slack * slack) { const d = v2.distanceTo(r.origin) + Math.sqrt(d2) * 1.5 + (corpse && !loot ? 2 : loot ? -0.6 : 0); if (d < bd) { bd = d; best = o.id; } } } return best; }
  return { setSelfHidden(id, on) { selfId = id ?? selfId; selfHidden = on; }, spawn, patch, remove, setTransform, event, update, pick, vfx, lifeOf: (id) => life.of(id), lifeTalk: (id, hero) => life.talk(id, hero),
    setTarget(id) { target = id ?? null; }, position(id) { const o = ents.get(id); return o ? o.g.position : null; },
    restore: hdRestore,
    setQuality(q) { if (!LODQ[q] || q === Q) return; Q = q; setMatQuality(q); vfx.setQuality(q); zmey.setQuality(q); eggs.setQuality(q); stage.setQuality(q); ezda.setQuality(q); abil.setQuality(q); for (const o of ents.values()) if (o.M?.type !== 'grave') { o.dirty = true; o.lod = -1; if (!queue.includes(o)) queue.push(o); } },
    get health() { return { ...matHealth }; },
    get stats() { let tris = 0; for (const o of ents.values()) if (o.h) tris += o.h.mesh.geometry.index.count / 3; return { count: ents.size, geos: cache.size, onSpot: api_sync.n, tris, queue: queue.length, fx: vfx.count }; }, zmeycheta: zmey, eggs, stage, ezda, leti: (id, s) => ezda.leti(id, s), _ents: ents, _abil: abil };
}
export function hostileColor(o, me) { if (o.e.kind === 'mob') { const b = MOBS[o.e.mob]?.behavior; return b === 'escort' ? '#58e070' : b === 'passive' ? '#f0e070' : b === 'neutral' && o.e.target !== me?.id ? '#ffd040' : '#ff4030'; } if (o.e.kind === 'player') return o.e.duel || o.e.pvp && me?.e.pvp ? '#ff4030' : '#4ade60'; return '#58e070'; }
function blobShadows(scene) {
  const N = 130, c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.6, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), N); m.frustumCulled = false; m.renderOrder = 5; m.count = 0; scene.add(m); const M = new THREE.Matrix4(); let n = 0;
  return { begin() { n = 0; }, add(a, b, d, r) { if (n < N) { M.makeScale(r, 1, r); M.setPosition(a, b + 0.06, d); m.setMatrixAt(n++, M); } }, end() { m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true; } };
}

const topOf = (g) => { if (!g.boundingBox) g.computeBoundingBox(); return Math.min(3.2, g.boundingBox.max.y); };
/** Кадри за медальоните: височина на погледа, видими метри, ъгъл на главата. */
const SHOTS = { bust: { y: 1.69, m: 0.48, yaw: 0.32 }, face: { y: 1.645, m: 0.275, yaw: 0.22 }, hair: { y: 1.635, m: 0.42, yaw: 0.62 }, beard: { y: 1.60, m: 0.31, yaw: 0.35 }, ear: { y: 1.605, m: 0.15, yaw: 1.15 }, eyes: { y: 1.655, m: 0.21, yaw: 0 }, race: { y: 1.655, m: 0.42, yaw: 0.32 }, body: { y: 0.93, m: 2.06, yaw: 0.3 } };
/** Къде гледа камерата: height е дял от ръста, m видимите метри между панелите, yaw накъде се обръща героят. */
const FOCUS = { body: { m: 0, yaw: 0.35 }, face: { y: 1.642, m: 0.42, yaw: 0.2 }, hair: { y: 1.63, m: 0.55, yaw: 0.6 }, beard: { y: 1.60, m: 0.45, yaw: 0.32 }, ear: { y: 1.62, m: 0.32, yaw: 0.95 } };
/**
 * Преглед на героя със свой рендър. hd: материали с пълна резолюция; stage: сцената с юртите, меката камера и трите светлини (екраните с героите).
 * Без stage платното е прозрачно, а камерата е постоянна: така работят малките прегледи в игровите прозорци.
 */
export function createCharacterPreview(canvas, { hd = false, stage = false, quality = 'high' } = {}) {
  const low = quality === 'low', mid = quality === 'medium'; if (low) hd = false; // слабият компютър вижда същия герой с по-малко точки и без сенки
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' }); r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = stage ? 1.45 : 1.38; r.shadowMap.enabled = hd; r.setPixelRatio(Math.min(low ? 1 : mid ? 1.25 : stage ? 2 : 1.5, devicePixelRatio || 1));
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(27, 1, 0.1, 80), sb = stage ? new THREE.Scene() : s;
  const light = (to, c, k, x, y, z) => { const l = new THREE.DirectionalLight(c, k); l.position.set(x, y, z); to.add(l); return l; };
  /** Ключовата светлина хвърля сянка само в кадъра: под брадичката, от носа, от косата върху челото. */
  const keys = [], key = (l) => { keys.push(l); l.userData.d = l.position.clone().normalize().multiplyScalar(4); l.parent.add(l.target); if (!hd) return; l.castShadow = true; const S = l.shadow; S.mapSize.setScalar(mid ? 768 : 1536); S.radius = 3.2; S.camera.near = 0.5; S.camera.far = 8; };
  const aimKey = (y, half) => { for (const l of keys) { l.target.position.set(0, y, 0); l.position.copy(l.userData.d); l.position.y += y; const S = l.shadow, c = S.camera; if (c.right !== half) { c.left = c.bottom = -half; c.right = c.top = half; c.updateProjectionMatrix(); } S.bias = -0.0002 - half * 0.0003; S.normalBias = half * 0.0032; } };
  if (stage) for (const to of [s, sb]) { // мек ключ отпред и отгоре, хладно допълване отсреща, залезът по ръба; броят светлини е един и същ, за да е общ и шейдърът
    to.add(new THREE.HemisphereLight('#b9c4e6', '#7a5238', 0.80)); key(light(to, '#ffe2c4', 3.0, -2.0, 2.0, 2.2)); light(to, '#b9caf2', 0.45, 2.6, 0.5, 2.2); light(to, '#ff9a55', to === s ? 3.4 : 1.8, 2.2, 1.5, -2.8);
  } else { s.add(new THREE.HemisphereLight('#dcdcde', '#7a5c44', 0.66)); key(light(s, '#ffe8d0', 2.9, 1.9, 2.1, 2.4)); light(s, '#dcdce4', 0.55, -2.6, 0.6, 2.2); light(s, '#ffd9b0', 1.7, -1.9, 1.7, -3.2); /* почти право отзад: без сенки иначе свети през главата върху носа */ }
  if (hd) hdOwner(r);
  let yaw = 0.35, o = null, raf = 0, last = performance.now(), gone = false, want = null, flying = false, zoom = 0, near = 0, set3 = null, lost = false;
  const mk = () => ({ id: 'pv', e: {}, t: 0, seed: 1.3, sp: 0, anim: 'idle', yawS: 0, moveYaw: 0, yawRate: 0, accel: 0, vy: 0, phase: 0, idleRate: 1, wSwim: 0, wSit: 0, wRide: 0, wAir: 0, wMove: 0, wCombat: 0, wBlock: 0, wCast: 0, legYaw: 0, airT: 9, landT: 9, deadT: 0, combatT: 0, exert: 0.12, breath: 0, lean: 0, pitch: 0, look: 0, lookYaw: 0, lookP: 0, lookPitch: 0, cx: 0, cv: 0, cy: 0, sv: 0, blink: 1.5, act: null, cast: null });
  const lookOf = (p) => resolveLook({ ...p, player: !p.over }); // прегледите са на играчи, освен ако някой опише облика наготово
  // ---------- моделът ----------
  const PQ = low ? 0.72 : !hd ? 0.9 : mid ? 1 : 1.35;
  /** Един модел в строеж наведнъж: докато се дърпа плъзгач, междинните заявки отпадат, а героят върви след ръката. */
  function step() {
    if (!want || flying) return; const a = lookOf(want), k = a.key + '|pv' + PQ; if (o?.key === a.key) { o.h.mesh.visible = !want.empty; want = null; return; }
    if (!cache.has(k) && order(k, { a }, PQ, () => { flying = false; })) { flying = true; return; }
    const seen = !want.empty; want = null; const g = geoOf(k, () => makeModel({ a }, PQ)); g.refs++;
    if (!o) { o = mk(); o.h = makeSkinned(g.geo, humanDef, bodyMaterial, 2, 1); o.h.mesh.castShadow = o.h.mesh.receiveShadow = hd; s.add(o.h.mesh); } else { o.gref.refs--; o.h.mesh.geometry = g.geo; }
    o.h.mesh.visible = seen;
    o.gref = g; o.key = a.key; o.M = { type: 'human', a, scale: 1 }; o.top = topOf(g.geo); canvas.dataset.model = strHash(a.key); for (const f of ready) f(a);
  }
  const ready = new Set();
  // ---------- въртене и приближаване ----------
  const ptr = new Map(); let pinch = 0, turnTo = null;
  const dn = (e) => { ptr.set(e.pointerId, [e.clientX, e.clientY]); turnTo = null; pinch = 0; };
  const mv = (e) => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0]; p[0] = e.clientX; p[1] = e.clientY; if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) wheelBy((d - pinch) * 0.006); pinch = d; } else yaw += dx * 0.012; };
  const up = (e) => { ptr.delete(e.pointerId); pinch = 0; };
  const view = { y: 1, m: 2, l: 0, r: 0, t: 0, b: 0 }, goal = { name: 'body', m: 0, pad: { l: 0, r: 0, t: 0, b: 0 } }; let placed = false;
  const bodyM = () => Math.max(2.02, (o?.top || 1.9) + 0.06) * 1.0;
  function wheelBy(k) { if (!stage) { zoom = clamp(zoom + k, 0, 1); return; } const f = bodyM(); goal.m = clamp((goal.m || f) * Math.exp(-k * 1.1), 0.3, f); if (goal.m >= f * 0.999) goal.m = 0; }
  const wh = (e) => { e.preventDefault(); wheelBy(-Math.sign(e.deltaY) * 0.2); };
  canvas.addEventListener('wheel', wh, { passive: false }); canvas.addEventListener('pointerdown', dn); addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  /** Камерата на сцената: героят стои в средата на свободното място между панелите, а не под тях. */
  function stageCam(w, h, dt) {
    const k = placed ? 5.5 : 1e9, F = FOCUS[goal.name] || FOCUS.body, full = bodyM(), m = goal.m || full, sc = o.h.mesh.scale.y; placed = true;
    for (const x of ['l', 'r', 't', 'b']) view[x] = damp(view[x], goal.pad[x], k, dt); view.m = damp(view.m, m, k, dt);
    near = clamp((full - view.m) / (full - 0.55), 0, 1); const e = near * near * (3 - 2 * near), fw = Math.max(80, w - view.l - view.r), fh = Math.max(80, h - view.t - view.b);
    view.y = damp(view.y, (F.y || FOCUS.face.y) * sc, k, dt); const y = lerp(full * 0.455, view.y, smooth(0.25, 0.95, e)), tn = Math.tan(cam.fov * Math.PI / 360);
    const d = Math.max(view.m, lerp(full * 0.62, view.m * 0.92, e) * fh / fw) / (2 * tn) * h / fh; // тясно ли е мястото, мери ширината
    cam.position.set(0, y + lerp(0.30, 0.015, e), d + lerp(0, 0.1, e)); cam.lookAt(0, y, 0); cam.setViewOffset(w, h, -(view.l - view.r) / 2, -(view.t - view.b) / 2, w, h);
  }
  function plainCam(dt) { const top = Math.max(2.02, o.top + 0.06), d = Math.max(4.7, top * 2.33, 2.7 / Math.min(1, cam.aspect)); near = damp(near, zoom, 9, dt); const e = near * near * (3 - 2 * near), fy = 1.68 * o.h.mesh.scale.y; cam.position.set(0, lerp(top * 0.485 + 0.27, fy + 0.02, e), d * (1.02 / d) ** near); cam.lookAt(0, lerp(top * 0.485, fy, e), 0); }
  function loop(t) {
    if (gone) return; raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (t - last) / 1000); if (dt < 0.015) return; last = t; if (lost) return;
    if (clips.idle && rdy) { try { step(); } catch (e) { want = null; console.error(e); } } const w = canvas.clientWidth, h = canvas.clientHeight; if (!o || !w || !h) return;
    const pr = r.getPixelRatio(); if (Math.abs(canvas.width - w * pr) > 1 || Math.abs(canvas.height - h * pr) > 1) { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    if (stage) stageCam(w, h, dt); else plainCam(dt); if (turnTo != null) { yaw = damp(yaw, turnTo, 4.5, dt); if (Math.abs(yaw - turnTo) < 0.004) turnTo = null; }
    o.lookYaw = clamp(-angd(yaw) * 0.6, -0.5, 0.5); o.lookPitch = 0; animateHuman(o, dt); o.h.pose.solve(); o.h.flush(); o.h.mesh.rotation.y = yaw;
    try { bust(); } catch (e) { busts.shift(); console.warn('Лице', e.message); } set3?.update(t / 1000, near, cam, h * pr);
    const ut = uni.uTime.value; uni.uTime.value = t / 1000; aimKey(lerp(1.0, 1.62 * o.h.mesh.scale.y, near), lerp(1.35, 0.34, near)); drawPreview(r, () => r.render(s, cam)); uni.uTime.value = ut;
  }
  // ---------- лица за медальоните: по едно на кадър, със същия рендър, преди същинската картина ----------
  const busts = [], camB = new THREE.PerspectiveCamera(20, 1, 0.1, 10);
  function bust() {
    const j = busts[0]; if (!j || want || flying) return; const pq = j.p.q || 0.9, a = lookOf(j.p), k = a.key + '|pv' + pq; // героят на сцената е с предимство
    if (!cache.has(k) && order(k, { a }, pq, () => {})) { const n = busts[1]; if (n) { const b = lookOf(n.p), q = n.p.q || 0.9; order(b.key + '|pv' + q, { a: b }, q, () => {}); } return; } busts.shift();
    const gr = geoOf(k, () => makeModel({ a }, pq)), b = mk(), S1 = SHOTS[j.p.view] || SHOTS.bust; gr.refs++;
    b.h = makeSkinned(gr.geo, humanDef, bodyMaterial, 2, 1); b.M = { type: 'human', a, scale: 1 }; animateHuman(b, 0.02); b.h.pose.solve(); b.h.flush(); b.h.mesh.rotation.y = j.p.yaw ?? (S1 === SHOTS.ear && !a.f ? -S1.yaw : S1.yaw); b.h.mesh.castShadow = b.h.mesh.receiveShadow = hd; /* мъжката обица е една, на другото ухо */ sb.add(b.h.mesh); const hid = !stage && o.h.mesh; if (hid) hid.visible = false;
    try {
      b.h.pose.sync?.(); const y = S1 === SHOTS.eyes ? b.h.pose.w[humanDef.ix.eyeL * 16 + 13] * b.h.mesh.scale.y : S1.y * b.h.mesh.scale.y, d = S1.m * 2.836, n = Math.min(j.cv.width, canvas.width, canvas.height), pr = r.getPixelRatio(); camB.position.set(S1.x || 0, y + 0.02, d); camB.lookAt(S1.x || 0, y, 0); if (S1 === SHOTS.eyes) { camB.zoom = 2.6; camB.position.z = d * 2.6; } else camB.zoom = 1; camB.updateProjectionMatrix(); if (j.p.full) { camB.position.set(0, 1.5, 7.2); camB.lookAt(0, 1.08, 0); }
      r.setViewport(0, 0, n / pr, n / pr); aimKey(j.p.full ? 1.0 : S1.y * b.h.mesh.scale.y, j.p.full ? 1.35 : Math.max(0.24, S1.m * 0.62)); drawPreview(r, () => r.render(sb, camB)); const g = j.cv.getContext('2d'); g.clearRect(0, 0, j.cv.width, j.cv.height); g.drawImage(canvas, 0, canvas.height - n, n, n, 0, 0, j.cv.width, j.cv.height);
      r.setViewport(0, 0, canvas.width / pr, canvas.height / pr);
    } finally { sb.remove(b.h.mesh); b.h.dispose(); gr.refs--; if (hid) hid.visible = true; if (gr.refs <= 0 && stage) { gr.geo.dispose(); cache.delete(k); } } // картинката остава, моделът ѝ не трябва повече
    j.done?.();
  }
  const cl = (e) => { e.preventDefault(); lost = true; }, cr = () => { lost = false; if (set3) { set3.dispose(); mkStage(); } }; canvas.addEventListener('webglcontextlost', cl); canvas.addEventListener('webglcontextrestored', cr);
  let rdy = false, mkStage = () => {}; const arena = stage ? import('../ui/stage.js').then((m) => { if (gone) return; mkStage = () => { set3 = m.createStage(r, s); }; mkStage(); }).catch((e) => console.warn('[ui] без сцена:', e.message)) : null;
  Promise.all([clipsLoaded(), matsLoaded(), anatLoaded(), hairLoaded(), arena]).then(() => { rdy = true; if (!gone) raf = requestAnimationFrame(loop); });
  return {
    /** Рисува лицето на p в платното cv; p.view избира кадъра (SHOTS). */
    bust(p, cv, done) { const i = busts.findIndex((j) => j.cv === cv); if (i >= 0) busts.splice(i, 1); busts.push({ p, cv, done }); },
    /** Отказва чакащите картинки: избраното се е сменило или разделът е затворен. */
    drop() { busts.length = 0; },
    /** empty: сцената стои без герой, докато играчът избере. */
    set(p) { want = { ...p }; },
    /** Камерата отива на 'body', 'face', 'hair', 'beard' или 'ear' и обръща героя, както се вижда най-добре. */
    focus(name) { const F = FOCUS[name]; if (!F || !stage) return; goal.name = name; goal.m = F.m; yaw = angd(yaw); turnTo = name === 'ear' && (want?.look || o?.M.a && { sex: o.M.a.f ? 'f' : 'm' })?.sex !== 'f' ? -F.yaw : F.yaw; },
    /** Колко пиксела заемат панелите от всяка страна. */
    pad(p) { Object.assign(goal.pad, p); },
    turn(a) { yaw += a; }, onReady(f) { ready.add(f); },
    dispose() { gone = true; cancelAnimationFrame(raf); busts.length = 0; canvas.removeEventListener('wheel', wh); canvas.removeEventListener('pointerdown', dn); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); canvas.removeEventListener('webglcontextlost', cl); canvas.removeEventListener('webglcontextrestored', cr); set3?.dispose(); if (o) { o.gref.refs--; o.h.dispose(); } if (hd) hdOwner('main', r); r.dispose(); r.forceContextLoss(); }, // без това контекстът чака боклукчията и след ~15 отваряния браузърът убива картината на света
  };
}
