// Колесницата на пътната поща: два коня рамо до рамо, коняр на капрата и пътник на възглавниците отзад.
// Кошът, колелата, теглича, ярема, юздите и знамето са една геометрия с кости (един draw call).
import * as THREE from 'three';
import { Geo, lerp, smooth, shade } from './models-geo.js';
import { L, bodyMaterial } from './models-mat.js';
import { RigDef, makeSkinned } from './models-rig.js';
import { humanDef, buildHuman, bell } from './models-human.js';
import { resolveLook } from './models-look.js';
import { BEASTS } from './models-beasts.js';
import { armTo } from './entities-gait.js';
import { waterAt } from '../../../shared/world.js';
import { isNight } from '../../../shared/constants.js';

const S = Math.sin, C = Math.cos, PI = Math.PI, TAU = PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const HORSE = BEASTS.horse, HD = HORSE.def, HH = HD.dim.H, HI = humanDef.ix;
const WR = 0.66, TX = 0.92, AY = WR, FL = 0.76;           // колело, полуширина на оста, под
const HX = 0.50, HZ = 3.12;                               // къде върви всеки кон
const SEAT = [0, 1.285, -0.40], BOX = [0, 1.245, 0.90];   // таз на пътника и на коняря
const YOKE = [HX, HH + 0.41, HZ + 0.50], BIT = [0, -0.312, 0.135], HP = HD.pos('head');
const HITCH = 1.62;                                       // откъде завива впрягът

// ---------- скелет на колата ----------
const DEF = new RigDef(['chassis', 'body', 'wheelL', 'wheelR', 'yokeL', 'yokeR', 'headL', 'headR', 'handL', 'handR', 'whip', 'flag1', 'flag2', 'tail', 'lamp'],
  [-1, 0, 0, 0, -1, -1, -1, -1, -1, -1, -1, 1, 11, 1, 1],
  [[0, 0, 0], [0, AY, 0], [TX, AY, 0], [-TX, AY, 0], [HX, YOKE[1], YOKE[2]], [-HX, YOKE[1], YOKE[2]], [HX, HP[1] + BIT[1], HZ + HP[2] + BIT[2]], [-HX, HP[1] + BIT[1], HZ + HP[2] + BIT[2]],
    [0.13, 1.42, 1.34], [-0.13, 1.42, 1.34], [-0.13, 1.42, 1.34], [-0.64, 2.38 - AY, -0.80], [0, 0, -0.34], [-0.64, 2.90 - AY, -0.80], [0.66, 2.00 - AY, -1.06]]);
const B = DEF.ix;

const WOOD = '#8a5a34', DARK = '#4e2f1c', RED = '#8c1f16', GOLD = '#d2a23c', IRON = '#5c5d62', HEMP = '#3a2416';
const prof = (K) => (z) => { let i = 0; while (i < K.length - 2 && z > K[i + 1][0]) i++; return lerp(K[i][1], K[i + 1][1], smooth(K[i][0], K[i + 1][0], z)); };
const topY = prof([[-0.78, 1.50], [-0.30, 1.40], [0.35, 1.20], [0.95, 1.17], [1.40, 1.24], [1.78, 1.44]]), widX = prof([[-0.78, 0.60], [0.55, 0.62], [1.78, 0.47]]);
const side = (s, z, y) => [s * (widX(z) + 0.10 * (y - FL)), y, z];

/** Слънчева розета към +z в текущата матрица. */
function sun(G, r) {
  G.set(GOLD, L.metal, 0.85); G.torus([0, 0, 0.004], r, r * 0.075, { ax: 'z', n: 26, m: 5 }); G.torus([0, 0, 0.004], r * 0.34, r * 0.06, { ax: 'z', n: 16, m: 5 }); G.ball([0, 0, 0.01], [r * 0.16, r * 0.16, r * 0.12], { n: 10, h: 6 });
  for (let i = 0; i < 8; i++) { G.at(0, 0, 0, 0, 0, i * TAU / 8); G.set(i & 1 ? '#e8dcc0' : GOLD, i & 1 ? L.bone : L.metal, 0.6); G.ball([0, r * 0.64, 0.004], [r * 0.105, r * 0.25, r * 0.07], { n: 8, h: 6 }); G.pop(); }
}
/** Резбована конска глава за връх на стълбче, гледа към +z. */
function finial(G, x, y, z, ry) {
  G.at(x, y, z, 0, ry, 0, 1.15).set(WOOD, L.wood, 0.3, 0, 2); G.loft([{ c: [0, -0.10, 0], rx: 0.036, rz: 0.040 }, { c: [0, 0.0, -0.012], rx: 0.036, rz: 0.052 }, { c: [0, 0.085, 0.008], rx: 0.030, rz: 0.046 }, { c: [0, 0.135, 0.045], rx: 0.030, rz: 0.040 }, { c: [0, 0.125, 0.10], rx: 0.024, rz: 0.028 }, { c: [0, 0.098, 0.145], rx: 0.020, rz: 0.021 }], { n: 9, cap0: true, cap1: true, front: [0, 0, 1] });
  for (const s of [1, -1]) G.cone([s * 0.016, 0.155, 0.018], 0.011, 0.045, { n: 5 }); G.set(RED, L.plain, 0.3); G.tube([[0, 0.17, 0.02], [0, 0.10, -0.045], [0, 0.0, -0.068], [0, -0.08, -0.05]], 0.013, { n: 5 }); G.set(GOLD, L.metal, 0.9).torus([0, -0.075, -0.003], 0.046, 0.010, { n: 12, m: 5 }); G.pop();
}
/** Въже или ремък между две движещи се точки: тежестта се прелива, затова винаги е опънат между тях. */
function strap(G, a, b, wa, wb, r, sag = 0, n = 8) { const P = [], W = []; for (let i = 0; i <= n; i++) { const t = i / n; P.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)]); W.push([[wa, 1 - t], [wb, t]].filter((e) => e[1] > 0)); } G.tube(P, r, { n: 5, ws: W }); }

function buildCart(q, dye) {
  const G = new Geo(q);
  // --- колела: главина, десет спици, наплати, железен обръч ---
  for (const s of [1, -1]) {
    G.bone(s > 0 ? B.wheelL : B.wheelR).at(s * TX, AY, 0, 0, s > 0 ? 0 : PI, 0);
    G.set(WOOD, L.wood, 0.2, 0, 1); G.torus([0, 0, 0], WR - 0.075, 0.042, { ax: 'x', n: 40, m: 8, r2: 0.052, uv: [0.4, 10] }); G.set(IRON, L.metal, 0.7); G.torus([0, 0, 0], WR - 0.016, 0.048, { ax: 'x', n: 40, m: 6, r2: 0.014 });
    for (let i = 0; i < 10; i++) { const a = i * TAU / 10, d = (r, x = 0) => [x, C(a) * r, S(a) * r]; G.set(WOOD, L.wood, 0.2, 0, 1); G.tube([d(0.07), d(0.17), d(0.36), d(WR - 0.10)], [0.036, 0.030, 0.021, 0.026], { n: 7, cap0: false, cap1: false, cols: [RED, WOOD, WOOD, WOOD] }); G.set(RED, L.plain, 0.3).tube([d(0.255), d(0.30)], 0.0275, { n: 7 }); G.set(IRON, L.metal, 0.7).ball(d(WR - 0.075, 0.042), 0.013, { n: 6, h: 4 }); }
    G.set(DARK, L.wood, 0.3).loft([[-0.12, 0.075], [-0.07, 0.10], [0.05, 0.10], [0.10, 0.072], [0.15, 0.062]].map(([x, r]) => ({ c: [x, 0, 0], r })), { n: 14, cap0: true, cap1: true }); G.set(GOLD, L.metal, 0.9); for (const [x, r] of [[-0.06, 0.103], [0.045, 0.103], [0.115, 0.072]]) G.torus([x, 0, 0], r, 0.009, { ax: 'x', n: 18, m: 5 }); G.ball([0.155, 0, 0], [0.03, 0.045, 0.045], { n: 10, h: 6 });
    G.pop();
  }
  // --- ос и ресори от ремъци ---
  G.bone(B.chassis).set(DARK, L.wood, 0.2, 0, 1).box([0, AY, 0], [TX * 2 - 0.16, 0.11, 0.13], { b: 0.02 }); G.set(IRON, L.metal, 0.6); for (const s of [1, -1]) G.box([s * 0.52, AY + 0.01, 0], [0.05, 0.135, 0.155], { b: 0.01 });
  // --- под, греди, стъпала ---
  G.bone(B.body); G.set(WOOD, L.planks, 0.1, 0, 1).box([0, FL - 0.03, 0.44], [1.18, 0.05, 2.44], { b: 0.012 }); G.set(DARK, L.wood, 0.2, 0, 1); for (const s of [1, -1]) G.box([s * 0.44, FL - 0.095, 0.44], [0.09, 0.09, 2.52], { b: 0.018 }); G.box([0, FL - 0.09, -0.74], [1.24, 0.10, 0.09], { b: 0.018 }); G.box([0, FL - 0.09, HITCH], [1.16, 0.10, 0.10], { b: 0.018 });
  // --- страници: плътна дъска с везмо отдолу, стругувани ритли отгоре, извит перваз ---
  for (const s of [1, -1]) {
    const mid = (z) => lerp(FL, topY(z), 0.56);
    G.set(RED, L.wood, 0.25, 0, 1).sheet(14, 3, (u, v) => side(s, lerp(-0.78, 1.72, s > 0 ? u : 1 - u), lerp(FL - 0.04, mid(lerp(-0.78, 1.72, s > 0 ? u : 1 - u)), 1 - v)), { uv: [2.4, 0.5], back: '#6a4024' });
    G.set('#ffffff', L.shev1).sheet(14, 1, (u, v) => { const z = lerp(-0.74, 1.70, s > 0 ? u : 1 - u), p = side(s, z, mid(z) - 0.045 - 0.15 * v); p[0] += s * 0.012; return p; }, { uv: [7, 0.52] });
    const rail = (f, r, c, o = 0) => { const P = []; for (let i = 0; i <= 16; i++) { const z = lerp(-0.78, 1.76, i / 16), p = side(s, z, f(z)); p[0] += s * o; P.push(p); } G.set(c, L.wood, 0.35, 0, 1.5).tube(P, r, { n: 8, uv: [1, 6] }); }; rail(topY, 0.034, DARK); rail(mid, 0.022, WOOD); rail(() => FL - 0.03, 0.026, DARK); G.set(GOLD, L.metal, 0.9); { const P = []; for (let i = 0; i <= 14; i++) { const z = lerp(-0.76, 1.72, i / 14), p = side(s, z, mid(z) - 0.215); p[0] += s * 0.012; P.push(p); } G.tube(P, 0.0075, { n: 4 }); }
    for (let i = 0; i < 13; i++) { const z = lerp(-0.62, 1.62, i / 12), a = side(s, z, mid(z)), b = side(s, z, topY(z)), h = [0, 0.22, 0.5, 0.78, 1]; G.set(i & 1 ? WOOD : '#a87a48', L.wood, 0.3).tube(h.map((t) => a.map((v, k) => lerp(v, b[k], t))), [0.013, 0.010, 0.022, 0.010, 0.013], { n: 7, cap0: false, cap1: false }); }
    // губерче, преметнато през перваза до пътника
    G.set('#ffffff', L.rug).sheet(5, 8, (u, v) => { const z = lerp(-0.66, -0.12, u), a = lerp(-1, 1, v), y = topY(z), p = side(s, z, y); if (Math.abs(a) < 0.18) { const t = a / 0.18 * PI / 2; return [p[0] + s * S(t) * 0.050, y + C(t) * 0.052, z]; } const d = (Math.abs(a) - 0.18) / 0.82 * (a > 0 ? 0.34 : 0.20), q2 = side(s, z, y - d); return [q2[0] + Math.sign(a) * s * (0.050 + 0.008 * S(u * 9 + d * 12)), y - d, z]; }, { uv: [0.8, 0.9] });
    G.set('#e8dcc0', L.strand); G.tufts(16, (t, i) => { const z = lerp(-0.65, -0.13, i / 15), y = topY(z) - 0.33, p = side(s, z, y); return { p: [p[0] + s * 0.055, y, z], d: [s * 0.05, -1, 0], n: [s, 0, 0], l: 0.07, r: 0.018 }; });
  }
  // --- облегалка с розета, халище през ръба ---
  const bz = (x) => -0.80 - 0.05 * (1 - (x / 0.62) ** 2), by = (x) => 1.50 + 0.15 * C(clamp(x / 0.62, -1, 1) * PI / 2);
  G.set(RED, L.wood, 0.3, 0, 1).sheet(12, 4, (u, v) => { const x = lerp(0.66, -0.66, u); return [x * lerp(1, 0.92, v), lerp(by(x), FL - 0.10, v), bz(x)]; }, { uv: [1.2, 0.8], back: '#6a4024' }); G.set(DARK, L.wood, 0.35, 0, 1.5).tube(Array.from({ length: 13 }, (_, i) => { const x = lerp(-0.66, 0.66, i / 12); return [x, by(x), bz(x)]; }), 0.036, { n: 8, uv: [1, 4] }); G.tube(Array.from({ length: 9 }, (_, i) => { const x = lerp(-0.60, 0.60, i / 8); return [x, FL - 0.09, bz(x) - 0.01]; }), 0.034, { n: 7, uv: [1, 4] });
  G.set('#ffffff', L.rug).sheet(10, 9, (u, v) => { const x = lerp(0.44, -0.44, u), a = lerp(-1, 1, v), y = by(x), z = bz(x); if (Math.abs(a) < 0.12) { const t = a / 0.12 * PI / 2; return [x, y + C(t) * 0.05, z - S(t) * 0.048]; } const d = (Math.abs(a) - 0.12) / 0.88 * (a > 0 ? 0.27 : 0.40); return [x, y - d, z - Math.sign(a) * (0.048 + 0.007 * S(u * 14 + d * 8))]; }, { uv: [1.5, 1] });
  G.set('#e8dcc0', L.strand); G.tufts(30, (t, i) => { const x = lerp(-0.43, 0.43, i / 29); return { p: [x, by(x) - 0.262, bz(x) - 0.054], d: [0, -1, -0.04], n: [0, 0, -1], l: 0.075, r: 0.018 }; });
  G.at(0, 1.075, -0.862, 0, PI, 0); sun(G, 0.215); G.pop(); G.set('#ffffff', L.shev2); for (const s of [1, -1]) G.sheet(4, 1, (u, v) => { const x = lerp(0.60, 0.30, s > 0 ? u : 1 - u) * s; return [x, lerp(1.17, 0.98, v), bz(x) - 0.012]; }, { uv: [1.6, 1], one: true });
  for (const s of [1, -1]) { G.set(DARK, L.wood, 0.3, 0, 1.4).tube([[s * 0.61, FL - 0.13, -0.80], [s * 0.655, 1.20, -0.80], [s * 0.675, 1.60, -0.80]], [0.044, 0.040, 0.040], { n: 8 }); G.set(GOLD, L.metal, 0.9); for (const y of [0.90, 1.44]) G.torus([s * lerp(0.61, 0.675, (y - 0.63) / 0.97), y, -0.80], 0.044, 0.010, { n: 14, m: 5 }); finial(G, s * 0.675, 1.70, -0.80, PI + s * -0.35); }
  // --- преден щит, извит като шейна ---
  const dash = (x, v) => [x * lerp(1, 1.10, v), lerp(FL - 0.08, 1.38 + 0.07 * C(x / 0.47 * PI / 2), v), 1.72 + 0.03 * v + 0.13 * v * v + 0.05 * (1 - (x / 0.5) ** 2)]; G.set(RED, L.wood, 0.3, 0, 1).sheet(10, 6, (u, v) => dash(lerp(-0.46, 0.46, u), 1 - v), { uv: [1, 0.8], back: '#6a4024' }); G.set(DARK, L.wood, 0.35, 0, 1.5).tube(Array.from({ length: 11 }, (_, i) => dash(lerp(-0.46, 0.46, i / 10), 1)), 0.034, { n: 8 }); for (const s of [1, -1]) { G.tube([0, 0.5, 1].map((v) => dash(s * 0.46, v)), 0.032, { n: 8 }); finial(G, s * 0.51, 1.47, 1.90, s * 0.3); }
  G.set('#ffffff', L.shev1).sheet(8, 1, (u, v) => { const p = dash(lerp(-0.44, 0.44, u), lerp(0.97, 0.80, v)); p[2] += 0.012; return p; }, { uv: [3, 0.52] }); G.at(0, 1.02, 1.835, -0.12, 0, 0); sun(G, 0.17); G.pop();
  // --- седалка на пътника: сандък, губер, руно и възглавници ---
  G.set(WOOD, L.planks, 0.1, 0, 1).box([0, 0.93, -0.46], [1.10, 0.34, 0.56], { b: 0.015 }); G.set('#ffffff', L.rug).sheet(8, 7, (u, v) => { const x = lerp(-0.55, 0.55, u), d = v * 0.86; return d < 0.56 ? [x, 1.125 + 0.006 * S(x * 14), -0.73 + d] : [x, 1.125 - (d - 0.56), -0.165 + 0.012 * S(x * 11 + 1)]; }, { uv: [2, 1.4] }); G.set('#efe6d4', L.fleece, 0, 0, 1.4).ball([0, 1.135, -0.43], [0.36, 0.058, 0.27], { n: 20, h: 8, def: (d) => 1 + 0.06 * S(Math.atan2(d.x, d.z) * 7), uv: [3, 2] }); G.tufts(34, (t, i) => { const a = i / 34 * TAU, k = 1 + 0.06 * S(a * 7); return { p: [S(a) * 0.35 * k, 1.14, -0.43 + C(a) * 0.26 * k], d: [S(a), -0.35, C(a)], n: [0, 1, 0], l: 0.075, r: 0.035 }; });
  for (const [x, c, l, r] of [[0.43, '#ffffff', L.shev2, 0.12], [-0.43, '#ffffff', L.shev2, -0.12]]) { G.at(x, 1.27, -0.62, -0.32, r, r * 1.4).set(c, l, 0, 0, 1).ball([0, 0, 0], [0.155, 0.155, 0.072], { n: 14, h: 9, uv: [2, 1], def: (d) => 1 + 0.20 * Math.abs(S(2 * Math.atan2(d.x, d.y))) * (1 - Math.abs(d.z)) }); G.pop(); }
  // --- капра: пейка с овча кожа и наклонено стъпало ---
  G.set(DARK, L.wood, 0.3, 0, 1).box([0, 1.09, 0.88], [1.12, 0.055, 0.32], { b: 0.014 }); for (const s of [1, -1]) G.box([s * 0.36, 0.92, 0.90], [0.06, 0.32, 0.22], { b: 0.012 }); G.set('#cbb894', L.fleece, 0, 0, 1.4).ball([0, 1.12, 0.88], [0.33, 0.045, 0.18], { n: 16, h: 6, uv: [3, 2] }); G.set(WOOD, L.planks, 0.1).at(0, 0.80, 1.52, -0.42, 0, 0).box([0, 0, 0], [0.92, 0.035, 0.28], { b: 0.01 }); G.pop();
  // --- кожи и пътен вързоп зад капрата ---
  G.set('#6a4a30', L.fur, 0, 0, 1.5).loft([[-0.40, 0.03], [-0.36, 0.10], [0, 0.115], [0.36, 0.10], [0.40, 0.03]].map(([x, r]) => ({ c: [x, 0.90, 0.62], r })), { n: 12, cap0: true, cap1: true }); G.set(HEMP, L.leather, 0.3); for (const s of [1, -1]) G.torus([s * 0.2, 0.90, 0.62], 0.118, 0.012, { ax: 'x', n: 14, m: 5 });
  // --- знаме: прът, байрак, конска опашка ---
  G.set(DARK, L.wood, 0.3, 0, 1).tube([[-0.655, 1.0, -0.80], [-0.65, 1.8, -0.80], [-0.64, 2.94, -0.80]], [0.020, 0.018, 0.014], { n: 7 }); G.set(GOLD, L.metal, 0.95).ball([-0.64, 2.98, -0.80], [0.034, 0.045, 0.034], { n: 10, h: 7 }); G.cone([-0.64, 3.01, -0.80], 0.012, 0.08, { n: 7 }); G.torus([-0.64, 2.91, -0.80], 0.028, 0.010, { n: 12, m: 5 });
  const fw = (z) => { const t = clamp((-0.80 - z) / 0.34, 0, 2.2), a = smooth(0, 0.35, t), b = smooth(0.7, 1.4, t); return [[B.body, 1 - a], [B.flag1, a * (1 - b)], [B.flag2, a * b]].filter((e) => e[1] > 0.001); }, fz = (u, v) => { const L1 = 0.74 - 0.26 * (1 - Math.abs(v - 0.5) * 2); return -0.815 - u * L1; };
  G.set(dye, L.felt).sheet(9, 6, (u, v) => { const z = fz(u, v); return [-0.64, 2.58 - 0.34 * (v * (1 - 0.25 * u) + 0.12 * u), z]; }, { wf: (u, v) => fw(fz(u, v)), uv: [1.5, 0.8], back: shade(dye, 0.92) }); G.set('#ffffff', L.shev1); for (const s of [1, -1]) G.sheet(3, 1, (u, v) => [-0.64 + s * 0.006, 2.57 - 0.32 * (s > 0 ? v : 1 - v), -0.83 - u * 0.14], { wf: (u) => fw(-0.83 - u * 0.14), uv: [0.6, 1], one: true });
  G.bone(B.tail).set('#1c1512', L.hair); G.tufts(26, (t, i) => { const a = i * 2.4, r = 0.022; return { p: [-0.64 + S(a) * r, 2.90 - (i % 4) * 0.02, -0.80 + C(a) * r], d: [S(a) * 0.16, -1, C(a) * 0.16], n: [S(a), 0.2, C(a)], l: 0.34 + 0.08 * S(i * 3), r: 0.026, col: i % 5 ? '#1c1512' : '#3a2a20' }; });
  // --- фенер на желязна кука ---
  G.bone(B.body).set(IRON, L.metal, 0.6).tube([[0.665, 1.45, -0.83], [0.68, 1.86, -0.86], [0.675, 2.05, -0.93], [0.665, 2.07, -1.02], [0.66, 2.02, -1.06]], 0.0115, { n: 6 }); G.bone(B.lamp); G.torus([0.66, 1.965, -1.06], 0.026, 0.006, { ax: 'z', n: 12, m: 5 }); G.set(IRON, L.metal, 0.6).cone([0.66, 1.875, -1.06], 0.082, 0.075, { n: 8 }); G.cyl([0.66, 1.655, -1.06], 0.070, 0.074, 0.022, { n: 8 }); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; G.tube([[0.66 + S(a) * 0.066, 1.67, -1.06 + C(a) * 0.066], [0.66 + S(a) * 0.066, 1.88, -1.06 + C(a) * 0.066]], 0.006, { n: 4 }); } G.set('#ffc060', L.plain, 0.2, 0.85).cyl([0.66, 1.678, -1.06], 0.050, 0.050, 0.195, { n: 8 });
  // --- теглич: извит нагоре към ярема; ярем с два лъка ---
  const yw = (x) => { const t = clamp(x / HX * 0.5 + 0.5, 0, 1); return [[B.yokeL, t], [B.yokeR, 1 - t]].filter((e) => e[1] > 0.001); }, pole = [[0, FL - 0.13, 0.9, 0], [0, FL - 0.13, 1.75, 0.08], [0, 0.72, 2.3, 0.35], [0, 0.98, 2.85, 0.62], [0, 1.36, 3.35, 0.88], [0, YOKE[1] + 0.03, YOKE[2] + 0.02, 1], [0, YOKE[1] + 0.09, YOKE[2] + 0.16, 1]];
  G.set(WOOD, L.wood, 0.25, 0, 1).tube(pole.map((p) => p.slice(0, 3)), [0.050, 0.050, 0.046, 0.042, 0.038, 0.036, 0.030], { n: 9, uv: [1, 5], ws: pole.map((p) => [[B.body, 1 - p[3]], [B.yokeL, p[3] / 2], [B.yokeR, p[3] / 2]].filter((e) => e[1] > 0.001)) }); G.bone([[B.yokeL, 0.5], [B.yokeR, 0.5]]).set(GOLD, L.metal, 0.9).ball([0, YOKE[1] + 0.10, YOKE[2] + 0.18], [0.045, 0.045, 0.055], { n: 10, h: 7 });
  { const P = [], W = [], n = 28; for (let i = 0; i <= n; i++) { const x = lerp(-0.80, 0.80, i / n), d = Math.abs(Math.abs(x) - HX); P.push([x, YOKE[1] + 0.055 * C(clamp(d / 0.30, 0, 1) * PI) + 0.07 * smooth(0.70, 0.80, Math.abs(x)), YOKE[2]]); W.push(yw(x)); } G.set(DARK, L.wood, 0.35, 0, 1.4).tube(P, (t) => 0.036 - 0.012 * Math.abs(t * 2 - 1) ** 4, { n: 8, ws: W, uv: [1, 6] }); }
  for (const s of [1, -1]) { const b = s > 0 ? B.yokeL : B.yokeR; G.bone(b); G.set(RED, L.wool); G.torus([s * 0.18, YOKE[1] - 0.036, YOKE[2]], 0.038, 0.012, { ax: 'x', n: 12, m: 5 }); G.set(GOLD, L.metal, 0.9); for (const k of [0.17, -0.17]) G.torus([s * HX + k, YOKE[1] + 0.075, YOKE[2]], 0.026, 0.007, { ax: 'z', n: 12, m: 5 }); bell(G, s * 0.80, YOKE[1] + 0.02, YOKE[2], 0.75); G.set(RED, L.wool).tube([[s * 0.79, YOKE[1] + 0.12, YOKE[2]], [s * 0.80, YOKE[1] + 0.17, YOKE[2]]], [0.012, 0.028], { n: 7 }); }
  // --- процепи и ремъци до хамутите ---
  G.bone(B.body); for (const s of [1, -1]) { G.set(DARK, L.wood, 0.3).tube([[s * (HX - 0.27), FL - 0.10, HITCH + 0.22], [s * (HX + 0.27), FL - 0.10, HITCH + 0.22]], 0.024, { n: 7 }); G.set(IRON, L.metal, 0.6).tube([[s * HX, FL - 0.10, HITCH + 0.02], [s * HX, FL - 0.10, HITCH + 0.22]], 0.013, { n: 5 }); }
  G.set(HEMP, L.leather, 0.25); for (const s of [1, -1]) for (const k of [0.27, -0.27]) strap(G, [s * HX + k, FL - 0.10, HITCH + 0.22], [s * HX + k * 0.92, 1.10, HZ + 0.52], B.body, s > 0 ? B.yokeL : B.yokeR, 0.013, 0.03);
  // --- юзди: ръка → халка на ярема → юздечка ---
  G.set('#5a3620', L.leather, 0.3); for (const s of [1, -1]) for (const k of [1, -1]) { const hand = k > 0 ? B.handL : B.handR, hp = [k * 0.13, 1.42, 1.34], tr = [s * HX + k * 0.17, YOKE[1] + 0.08, YOKE[2]], yk = s > 0 ? B.yokeL : B.yokeR; strap(G, hp, tr, hand, yk, 0.0085, 0.05); strap(G, tr, [s * HX + k * 0.062, HP[1] + BIT[1], HZ + HP[2] + BIT[2]], yk, s > 0 ? B.headL : B.headR, 0.0085, 0.025, 5); }
  for (const k of [1, -1]) { G.bone(k > 0 ? B.handL : B.handR).tube([[k * 0.13, 1.43, 1.35], [k * 0.135, 1.34, 1.29], [k * 0.12, 1.24, 1.27], [k * 0.10, 1.33, 1.26]], 0.0085, { n: 4 }); }
  G.bone(B.whip).set('#6a4426', L.wood, 0.3).tube([[-0.13, 1.33, 1.30], [-0.14, 1.46, 1.36], [-0.20, 2.02, 1.60]], [0.014, 0.012, 0.007], { n: 6 }); G.set(RED, L.wool).tube([[-0.142, 1.50, 1.378], [-0.150, 1.56, 1.404]], 0.016, { n: 6 }); G.set(HEMP, L.leather).tube(Array.from({ length: 11 }, (_, i) => { const t = i / 10; return [-0.20 - 0.07 * t, 2.02 + 0.52 * t - 0.86 * t * t, 1.60 + 0.62 * t - 0.24 * t * t]; }), (t) => 0.006 - 0.0035 * t, { n: 4 });
  return G;
}

/** Впрегнат кон: хамут, черга, ремъци, юздечка с кисти, пискюл на челото. */
function buildHorse(q, c, c2) {
  const G = HORSE.make({ color: c, color2: c2, scale: 1, id: 'team' }, q), D = HD, b = D.ix, H = HH, hp = HP, lea = '#4a2a18', cw = [[b.chest, 0.65], [b.neck, 0.35]];
  // хамут
  G.bone(cw).at(0, H + 0.075, 0.55, -0.42, 0, 0); G.set('#6a3a20', L.leather, 0.3, 0, 2).torus([0, 0, 0], 0.325, 0.052, { ax: 'z', sx: 0.70, n: 26, m: 9 }); G.set('#a01c18', L.felt).torus([0, 0, -0.045], 0.335, 0.036, { ax: 'z', sx: 0.72, n: 26, m: 7 }); G.set(GOLD, L.metal, 0.9); for (let i = 0; i < 9; i++) { const a = PI + (i - 4) * 0.42; G.ball([S(a) * 0.70 * 0.328, C(a) * 0.328, 0.052], 0.017, { n: 7, h: 5 }); } for (const s of [1, -1]) { G.set(WOOD, L.wood, 0.35).tube([[s * 0.05, 0.37, 0.03], [s * 0.215, 0.18, 0.045], [s * 0.255, -0.05, 0.045], [s * 0.16, -0.28, 0.04]], [0.016, 0.022, 0.022, 0.014], { n: 7 }); } G.pop();
  for (const [x, y, z] of [[0, H - 0.29, 0.75], [0.11, H - 0.24, 0.735], [-0.11, H - 0.24, 0.735]]) bell(G, x, y, z, x ? 0.62 : 0.85);
  // черга на гърба, подпръг, нагръдник, задни ремъци
  const bw = (x, y, z) => { const t = smooth(-0.30, -0.05, z), u = smooth(0.12, 0.42, z); return [[b.rear, 1 - t], [b.root, t * (1 - u)], [b.chest, u]].filter((e) => e[1] > 0.001); }, over = (a, z) => { const t = smooth(-0.36, 0.22, z), rx = lerp(0.247, 0.240, t), ry = lerp(0.270, 0.292, t), cy = H + lerp(0.010, -0.010, t); return [S(a) * rx, cy + C(a) * ry, z]; };
  G.bone(bw).set('#ffffff', L.rug).sheet(14, 5, (u, v) => over(lerp(-1.5, 1.5, u), lerp(0.26, -0.40, v)), { uv: [2.4, 1] }); G.set('#e8dcc0', L.strand); G.tufts(28, (t, i) => { const s = i & 1 ? 1 : -1, z = lerp(-0.39, 0.25, (i >> 1) / 13), p = over(s * 1.5, z); return { p, d: [s * 0.08, -1, 0], n: [s, 0, 0], l: 0.075, r: 0.022 }; });
  G.set(lea, L.leather, 0.3).torus([0, H - 0.015, 0.06], 0.296, 0.015, { ax: 'z', sx: 0.86, n: 24, m: 5 });
  for (const s of [1, -1]) { G.set(lea, L.leather, 0.3).tube([[s * 0.23, H + 0.02, 0.50], [s * 0.262, H + 0.0, 0.06], [s * 0.258, H + 0.02, -0.38], [s * 0.238, H + 0.03, -0.54], [s * 0.196, H + 0.04, -0.68], [s * 0.125, H + 0.04, -0.765], [0, H + 0.04, -0.80]], 0.012, { n: 6, front: [0, 1, 0] }); G.tube([[s * 0.262, H + 0.01, -0.42], [s * 0.222, H + 0.17, -0.47], [s * 0.13, H + 0.268, -0.51], [0, H + 0.302, -0.53]], 0.010, { n: 5, front: [0, 0, 1] }); G.set(GOLD, L.metal, 0.9).torus([s * 0.268, H + 0.01, -0.42], 0.024, 0.007, { ax: 'x', n: 12, m: 5 }); G.set('#a81c1c', L.wool); for (const z of [-0.42, -0.62]) G.tube([[s * (z < -0.5 ? 0.238 : 0.268), H, z], [s * (z < -0.5 ? 0.25 : 0.28), H - 0.13, z - 0.02]], [0.009, 0.021], { n: 6 }); }
  // юздечка
  G.bone(b.head).set(lea, L.leather, 0.25).at(hp[0], hp[1] + 0.005, hp[2] - 0.02, 0.98, 0, 0); const ring = (y, z, rx, rz, tl = 0) => G.loft([-0.009, 0, 0.009].map((d, i) => ({ c: [0, y, z + d], rx: rx + (i === 1 ? 0.003 : 0), rz: rz + (i === 1 ? 0.003 : 0), t: [0, tl, 1] })), { n: 14, front: [0, 1, 0] }); ring(0, 0.300, 0.051, 0.057); ring(-0.022, 0.012, 0.089, 0.110, 0.25);
  for (const s of [1, -1]) { G.set(lea, L.leather, 0.25).tube([[s * 0.090, 0.010, 0.02], [s * 0.078, 0.002, 0.16], [s * 0.054, -0.020, 0.300], [s * 0.050, -0.045, 0.345]], 0.0065, { n: 4 }); G.set(GOLD, L.metal, 0.95).torus([s * 0.054, -0.048, 0.350], 0.018, 0.004, { ax: 'x', n: 10, m: 4 }); G.ball([s * 0.090, 0.02, 0.012], [0.008, 0.017, 0.017], { n: 7, h: 4 }); G.set('#a81c1c', L.wool).tube([[s * 0.094, 0.0, 0.016], [s * 0.102, -0.065, 0.055]], [0.008, 0.016], { n: 5 }); }
  G.set('#2f62b0', L.plain, 0.6).ball([0, 0.086, 0.10], [0.017, 0.012, 0.017], { n: 8, h: 5 }); G.set(GOLD, L.metal, 0.9).torus([0, 0.080, 0.10], 0.022, 0.005, { n: 12, m: 4 }); G.pop();
  G.set('#b01c18', L.wool).tube([[0, hp[1] + 0.09, hp[2] - 0.02], [0, hp[1] + 0.17, hp[2] - 0.03], [0, hp[1] + 0.20, hp[2] - 0.03]], [0.012, 0.034, 0.012], { n: 9 }); G.set('#c8281e', L.strand); G.tufts(12, (t, i) => { const a = i * 2.4; return { p: [0, hp[1] + 0.17, hp[2] - 0.03], d: [S(a) * 0.55, 1, C(a) * 0.55 - 0.3], n: [S(a), 0.3, C(a)], l: 0.15, r: 0.022, col: i % 3 ? '#c8281e' : '#f0e6d0' }; });
  G.bone(b.tail1).set('#a81c1c', L.wool).torus([0, H + 0.07, -0.895], 0.050, 0.014, { n: 12, m: 5 }); return G;
}
/** Конярят: кожух, калпак, мустак, пояс. */
const driverLook = () => resolveLook({ race: 'bulgar', classId: 'none', faceId: 'kolar3', look: { sex: 'm', hair: 1, hairColor: '#4a3424', beard: 2, skin: '#d8a078' }, over: { torso: { style: 'fur', col: '#6a3a24', fur: '#e4d8bc' }, legs: { kind: 'poturi', col: '#4a3424', cord: '#2a1c14', shoe: '#6a4326', boots: '#3a2418' }, head: { kind: 'kalpak', fur: '#33241a', top: '#a81c1c' }, weapon: null, offhand: null } });
const TEAMS = [['#c9c0b2', '#f2ebdc'], ['#6e4426', '#1c1410'], ['#c9c0b2', '#f2ebdc'], ['#3c2a20', '#141010'], ['#8c5a34', '#e2d2b2']], DYES = ['#a01c18', '#2f4a86', '#2f6b3c', '#b0641c'];
const QG = { low: 0.5, medium: 0.72, high: 1, ultra: 1.25 };

// ---------- движение ----------
const v = new THREE.Vector3(), w = new THREE.Vector3(), qt = new THREE.Quaternion();
/** Седнало тяло: таз, бедра, прасци, ходила; lean напред(+). */
function sitDown(P, lean, spread, knee, near) {
  P.t[0] = 0; P.t[1] = 0.95; P.t[2] = 0; P.setE(0, lean, 0, 0); for (const [i, s] of [[12, 1], [16, -1]]) { const a = -1.42 - lean, e = s * near; P.setE(i, a, s * spread, 0); P.setE(i + 1, knee + e, 0, 0); P.setE(i + 2, 1.42 - knee - e, 0, 0); P.setE(i + 3, 0, 0, 0); }
}
const setT = (P, i, a) => { P.t[i * 3] = a.x; P.t[i * 3 + 1] = a.y; P.t[i * 3 + 2] = a.z; };

export function createChariots({ geoOf, vfx, heightAt }) {
  const ground = (x, z) => Math.max(heightAt(x, z), waterAt(x, z) - 0.5);
  /** o: героят от entities.js. Връща { tick, frame, dispose, meshes }. */
  function make(o, Q) {
    const q = QG[Q] || 0.72, h = [...String(o.id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), team = TEAMS[h % 5], dye = DYES[(h >> 3) % 4], look = driverLook();
    const refs = [geoOf('chariot:' + dye + q, () => buildCart(q, dye)), geoOf('team:' + team[0] + q, () => buildHorse(Math.min(1, q), team[0], team[1])), geoOf(look.key + '|' + q, () => buildHuman(look, q))]; for (const r of refs) r.refs++;
    const add = (g, def, r, cy) => { const k = makeSkinned(g.geo, def, bodyMaterial, r, cy); k.mesh.receiveShadow = true; o.g.add(k.mesh); return k; };
    const cart = add(refs[0], DEF, 3.4, 1.2), T = [1, -1].map((s, i) => ({ s, h: add(refs[1], HD, 2.4, 1.1), st: { t: i * 1.7, phase: 0, speed: 0, atk: -1, cast: 0, dead: 0, seed: o.seed + i * 3.1, alert: true }, y: 0, rx: 0 })), man = add(refs[2], humanDef, 1.6, 1); cart.mesh.boundingSphere.center.z = 1.5;
    const all = [cart, T[0].h, T[1].h, man], m = { t: o.seed, v: 0, a: 0, psi: 0, s: 0, wh: 0, y: 0, pit: 0, rol: 0, b: 0, bv: 0, lat: 0, acc: 0, fr: 0, flick: 2, look: 0, lookT: 0, lp: 0, next: 1, fl: 0, first: true, px: o.g.position.x, pz: o.g.position.z, dr: 0 };
    const P = cart.pose, D = man.pose; let brx = 0, brz = 0;
    /** Точка от коша (в мерките на модела) → в осите на героя. */
    const onBody = (x, y, z, out) => P.point(1, x, y - AY, z, out);
    function place(mesh, seat, k, dy) { onBody(seat[0], seat[1] + dy, seat[2], w); mesh.rotation.set(brx, 0, brz, 'YXZ'); qt.setFromEuler(mesh.rotation); v.set(0, 0.95 * k, 0).applyQuaternion(qt); mesh.position.copy(w).sub(v); }

    function tick(dt, timeMs) {
      const g = o.g.position, yaw = o.yawS, sn = S(yaw), cs = C(yaw), d = Math.hypot(g.x - m.px, g.z - m.pz); m.px = g.x; m.pz = g.z; m.t += dt; const X = (x, z) => g.x + x * cs + z * sn, Z = (x, z) => g.z - x * sn + z * cs, G = (x, z) => ground(X(x, z), Z(x, z)) - g.y;
      const v0 = m.v; if (d < 12 + 60 * dt) m.v = m.first ? 0 : damp(m.v, d / Math.max(dt, 1e-3), 9, dt); const sp = m.v; m.acc = damp(m.acc, clamp((sp - v0) / Math.max(dt, 1e-3), -22, 22), 5, dt); m.lat = damp(m.lat, clamp(sp * o.yawRate, -26, 26), 5, dt); m.psi = damp(m.psi, sp > 0.3 ? clamp(o.yawRate / Math.max(sp, 4) * 3.4, -0.5, 0.5) : 0, 6, dt); const go = smooth(0.2, 7, sp), gal = smooth(9, 16, sp);
      // --- терен: оста, двете колела и впрягът напред ---
      const cp = C(m.psi), sP = S(m.psi), hp = T.map((e) => { const x = e.s * HX, z = HZ - HITCH; return [x * cp + z * sP, HITCH + z * cp - x * sP]; }), yL = G(TX, 0), yR = G(-TX, 0), yh = (G(hp[0][0], hp[0][1]) + G(hp[1][0], hp[1][1])) / 2, ya = (yL + yR) / 2, k = m.first ? 1e3 : 22; m.y = damp(m.y, ya, k, dt); m.pit = damp(m.pit, clamp(-Math.atan2(yh - ya, HZ), -0.6, 0.6), k, dt); m.rol = damp(m.rol, clamp(Math.atan2(yL - yR, TX * 2), -0.45, 0.45), k, dt);
      // --- друсане: пружина под коша, камъчета по пътя ---
      m.s += Math.min(sp, 8) * dt; if ((m.next -= dt * go) <= 0) { m.next = 0.35 + Math.random() * 1.3; m.bv += (0.22 + Math.random() * 0.30) * go; m.dr = (Math.random() - 0.5) * 0.05 * go; } for (let n = Math.ceil(dt / 0.02), i = 0, e = dt / n; i < n; i++) { m.bv += (-m.b * 210 - m.bv * 11) * e; m.b += m.bv * e; } m.dr = damp(m.dr, 0, 5, dt);
      const jy = (0.011 * S(m.s * 2.3) + 0.006 * S(m.s * 4.1 + 1)) * go + clamp(m.b, -0.05, 0.05), sway = 0.013 * S(m.s * 1.45 + 2) * go + m.dr, nod = (0.010 * S(m.s * 1.9 + 0.6) + 0.006 * S(m.s * 3.3)) * go;
      P.reset(); P.t[1] = m.y; P.setE(0, m.pit, 0, m.rol); const bx = nod - clamp(m.acc * 0.0045, -0.07, 0.08), bz = sway + clamp(m.lat * 0.0042, -0.085, 0.085); P.t[4] = AY + jy; P.setE(1, bx, 0, bz); brx = m.pit + bx; brz = m.rol + bz;
      m.wh = (m.wh + Math.min(sp / WR, 17) * dt) % TAU; P.setE(2, m.wh, 0, 0); P.setE(3, m.wh + 0.2, 0, 0); // над 17 рад/с спиците „тръгват назад" на екрана
      m.fr = (m.fr + dt * (3 + Math.min(sp, 14) * 0.95)) % TAU; const wind = smooth(0, 9, sp), fy = clamp(-o.yawRate * 0.10, -0.4, 0.4); P.setE(B.flag1, lerp(-1.0, 0.04, wind) + 0.05 * S(m.fr * 2), fy + 0.20 * S(m.fr) * (0.35 + wind * 0.65), 0); P.setE(B.flag2, 0.05 * S(m.fr * 2 - 1), fy + 0.34 * S(m.fr - 1.5) * (0.35 + wind * 0.65), 0); P.setE(B.tail, wind * 1.15 + 0.10 * S(m.fr * 1.3), 0, 0.12 * S(m.fr) + fy); P.setE(B.lamp, wind * 0.22 + 0.14 * S(m.t * 5.1) * go - brx, 0, 0.13 * S(m.t * 4.3) * go - brz + clamp(m.lat * 0.012, -0.3, 0.3)); P.solve();
      // --- конете ---
      const sv = Math.min(sp, 17); T.forEach((e, i) => {
        const s = e.st, H = e.h, [x, z] = hp[i], M = H.mesh; s.t += dt; s.speed = m.first ? 0 : damp(s.speed, sv, 6, dt); if (!i) s.phase = (s.phase + s.speed / Math.max(0.2, HORSE.stride(s.speed)) * dt) % 1; else s.phase = (T[0].st.phase + 0.13 + 0.05 * S(m.t * 0.7)) % 1;
        const f = G(x + sP * 0.5, z + cp * 0.5), r = G(x - sP * 0.6, z - cp * 0.6); e.y = damp(e.y, (f + r) / 2, k, dt); e.rx = damp(e.rx, clamp(-Math.atan2(f - r, 1.1), -0.6, 0.6), k, dt); M.position.set(x, e.y, z + 0.05 * S(m.t * 0.9 + i * 2) * gal); M.rotation.set(e.rx, m.psi, clamp(-m.lat * 0.011, -0.24, 0.24), 'YXZ'); M.updateMatrix();
        H.pose.reset(); HORSE.pose(H.pose, s); H.pose.solve(); H.flush(); H.pose.point(HD.ix.chest, 0, YOKE[1] - HH, YOKE[2] - HZ - 0.51, v).applyMatrix4(M.matrix); setT(P, i ? B.yokeR : B.yokeL, v); H.pose.point(HD.ix.head, BIT[0], BIT[1], BIT[2], v).applyMatrix4(M.matrix); setT(P, i ? B.headR : B.headL, v);
      });
      // --- конярят ---
      if ((m.flick -= dt) < -0.55) m.flick = lerp(2.2, 5.5, Math.random()) * (sp < 14 && m.acc > 1 ? 0.35 : 1); const fk = m.flick < 0 ? S(clamp(-m.flick / 0.55, 0, 1) * PI) : 0, fk2 = m.flick < 0 ? S(clamp(-m.flick / 0.55, 0, 1) * TAU) : 0, beat = TAU * T[0].st.phase, br = 0.5 + 0.5 * S(m.t * 1.7); D.reset();
      const dl = 0.15 + 0.10 * gal + clamp(m.acc * 0.006, -0.10, 0.10) - brx * 0.35; sitDown(D, dl * 0.4, 0.22, 1.28, 0.12); D.setE(1, dl * 0.55 - 0.01 * br, 0, -brz * 0.5); D.setE(2, 0.05 + dl * 0.35 - 0.03 * br + 0.02 * S(beat) * gal, 0.10 * S(m.t * 0.43), -brz * 0.35 - clamp(m.lat * 0.006, -0.12, 0.12)); D.setE(3, -dl * 0.8 + 0.05 * S(beat + 1) * gal, 0.28 * S(m.t * 0.37) * S(m.t * 0.21 + 2) + clamp(m.psi * 0.9, -0.5, 0.5), 0); D.t[1] += Math.max(0, m.b) * 0.5; D.setE(HI.skF, -1.25, 0, 0); D.setE(HI.skB, 0.12, 0, 0); D.solve(0, 12);
      const hy = 1.225 + 0.022 * S(beat) * go + 0.13 * fk, hz = 0.43 + 0.030 * S(beat + 0.9) * go - 0.05 * fk2 - clamp(-m.acc * 0.006, 0, 0.10); armTo(D, 0, 0.135, hy, hz, 0.75, -0.75, -0.3, 1); armTo(D, 1, -0.135 - 0.05 * fk, hy + 0.02 + 0.07 * fk, hz - 0.01, -0.75, -0.75, -0.3, 1); D.solve(); man.flush(); place(man.mesh, BOX, D.k, 0); man.mesh.updateMatrix(); D.point(6, 0.07, -0.03, 0, v); v.divideScalar(D.k).applyMatrix4(man.mesh.matrix); setT(P, B.handL, v); D.point(10, -0.07, -0.03, 0, v); v.divideScalar(D.k).applyMatrix4(man.mesh.matrix); setT(P, B.handR, v); setT(P, B.whip, v); P.setE(B.whip, 0.55 * fk2 + 0.06 * S(beat) * go + 0.1, 0, 0.12 * fk); P.solve(); cart.flush();
      cart.fx[9] = isNight(timeMs) ? 1.9 : 0.6; m.first = false; if (o.dist < 75 && o.g.visible) dust(dt, sp, X, Z, sn, cs); return true;
    }
    /** Пътникът: след обичайната му анимация сяда, хваща ритлата и се оглежда. */
    function seat(dt) {
      const p = o.h.pose; o.h.mesh.position.set(0, 0, 0); if ((m.lookT -= dt) < 0) { m.lookT = 1.6 + Math.random() * 2.8; const r = Math.random(); m.look = r < 0.30 ? 0 : (r < 0.65 ? 1 : -1) * (0.45 + Math.random() * 0.75); m.lookP = (Math.random() - 0.55) * 0.22; }
      m.fl = damp(m.fl, m.look, 2.6, dt); m.lp = damp(m.lp, m.lookP || 0, 2.6, dt); const b1 = p.q.slice(4, 12), ln = -0.13 + clamp(-m.acc * 0.007, -0.10, 0.16) - brx * 0.25; sitDown(p, ln, 0.20, 1.30, 0.07); p.q.set(b1, 4); const rl = -brz * 0.45 - clamp(m.lat * 0.005, -0.10, 0.10); p.addE(1, 0.05 - ln * 0.35, m.fl * 0.12, rl); p.addE(2, 0.06 + 0.012 * S(m.s * 2.3 + 0.8), m.fl * 0.22, rl * 0.6); p.setE(3, -0.02 + m.lp - 0.5 * clamp(m.b, -0.04, 0.04) * 8 * 0.1, m.fl * 0.62, -rl * 0.9); p.t[1] += clamp(m.b, 0, 0.05) * 0.6; p.setE(HI.skF, -1.30, 0, 0); p.setE(HI.skB, -0.35, 0, 0); p.setE(HI.cape1, 0.10, 0, 0); p.setE(HI.cape2, -0.10, 0, 0); p.setE(HI.cape3, 0.0, 0, 0); p.s[HI.cape2] = 0.62; p.s[HI.cape3] = 0.8; p.solve(0, 12);
      // лявата ръка е на ритлата, дясната почива на бедрото, а при силно друсане и тя търси перваза
      const M = o.h.mesh, kk = p.k; place(M, SEAT, kk, 0); const to = (x, y, z) => { onBody(x, y, z, w); w.sub(M.position); qt.setFromEuler(M.rotation).invert(); return w.applyQuaternion(qt).divideScalar(kk); }; const zz = -0.06; to(widX(zz) + 0.045, topY(zz) + 0.075, zz); armTo(p, 0, w.x, w.y, w.z, 0.8, -0.35, -0.7, 1); const hold = m.hold = damp(m.hold || 0, Math.abs(m.lat) > 9 || Math.abs(m.acc) > 6 ? 1 : 0, 4, dt); to(lerp(-0.17, -(widX(zz) + 0.045), hold), lerp(1.36, topY(zz) + 0.075, hold) + 0.05 * S(hold * PI), lerp(-0.16, zz, hold)); armTo(p, 1, w.x, w.y, w.z, -0.9, -0.3, -0.5, 1); p.s[7] = p.s[11] = 0.001; o.hHid = true;
    }
    function dust(dt, sp, X, Z, sn, cs) {
      const R = Math.random, E = vfx.emit, SP = vfx.SP, f = Q === 'low' ? 0.4 : 1;
      if (sp < 2.5) return; const rate = Math.min(1, sp / 16) * f; const puff = (x, z, n, k) => { for (let c = n * dt * rate + R(); c >= 1; c--) { const zz = z - R() * (0.3 + sp * dt), wx = X(x + (R() - 0.5) * 0.22, zz), wz = Z(x, zz), hG = heightAt(wx, wz), W = waterAt(wx, wz); const bx = -sn * sp * 0.10, bz2 = -cs * sp * 0.10;
        if (W > hG + 0.05) { E(wx, W + 0.05, wz, bx + (R() - 0.5) * 3, 2.2 + R() * 2.6, bz2 + (R() - 0.5) * 3, SP.drop, '#dff2fa', 0.10, 0.05, 0.55, { g: 9, add: 0.3, a: 0.85, spin: 0, rot: 0 }); E(wx, W + 0.12, wz, bx + (R() - 0.5) * 1.6, 1.3 + R(), bz2 + (R() - 0.5) * 1.6, SP.smoke, '#e8f6fb', 0.30, 1.25 * k, 0.6, { g: 3, add: 0.1, a: 0.5 }); }
        else { const snow = hG > 196; E(wx, hG + 0.10, wz, bx + (R() - 0.5) * 0.9, 0.45 + R() * 0.7, bz2 + (R() - 0.5) * 0.9, SP.smoke, snow ? '#eef4fa' : R() < 0.5 ? '#b8a27c' : '#a08c68', 0.28 * k, (1.2 + R() * 0.9) * k, 0.8 + R() * 0.6, { add: 0, a: snow ? 0.62 : 0.5, drag: 1.2 }); if (R() < 0.10) E(wx, hG + 0.08, wz, bx * 1.5 + (R() - 0.5) * 2, 1.6 + R() * 1.4, bz2 * 1.5, SP.rock, '#8a7654', 0.05, 0.04, 0.6, { g: 9, add: 0 }); } } };
      puff(TX, -0.45, 80, 1.6); puff(-TX, -0.45, 80, 1.6); for (const e of T) puff(e.h.mesh.position.x, e.h.mesh.position.z - 0.5, 24, 1);
    }
    return { tick, seat, m,
      /** Всеки кадър: сянка и прозрачност вървят с героя. */
      frame(alpha, shadow, blob) { for (const k of all) { k.fx[8] = alpha; k.sk.dirty = true; k.mesh.castShadow = shadow; } if (!shadow && blob) { const g = o.g.position, sn = S(o.yawS), cs = C(o.yawS); for (const [x, z, r] of [[0, 0.3, 1.5], [HX, HZ, 1.0], [-HX, HZ, 1.0]]) blob.add(g.x + x * cs + z * sn, heightAt(g.x + x * cs + z * sn, g.z - x * sn + z * cs), g.z - x * sn + z * cs, r); } },
      dispose() { for (const k of all) { o.g.remove(k.mesh); k.dispose(); } for (const r of refs) r.refs--; if (o.h) { o.h.mesh.position.set(0, 0, 0); o.h.mesh.rotation.set(0, 0, 0); if (o.M.type === 'human') o.h.pose.s[HI.cape2] = o.h.pose.s[HI.cape3] = 1; } } };
  }
  return { make };
}
