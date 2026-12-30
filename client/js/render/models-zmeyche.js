// Змейчето на героя: малко, кръглоглаво, с големи очи, къси крилца и пухкаво коремче.
// Строи се четири пъти по-едро (1,8 вместо 0,45 м), за да стигнат решетките за нормали и сенки; мащабът е ZK.
import { Geo, mix, shade, smooth, lerp, rnd } from './models-geo.js';
import { flowRings, gs } from './models-sculpt.js';
import { L } from './models-mat.js';
import { RigDef } from './models-rig.js';
const S = Math.sin, C = Math.cos, TAU = Math.PI * 2;
export const ZK = 0.25;

/** Шестте цвята: люспи, гръб, корем, гребен и ципи, ирис (горе, долу). */
export const TINTS = [
  { c: '#b8431f', d: '#5c1a10', b: '#f1d7a4', a: '#f0992e', i: ['#a85a10', '#ffce4a'] }, // жарава
  { c: '#4f7d3a', d: '#223f1e', b: '#eee2b0', a: '#c6bf45', i: ['#a8660c', '#ffd550'] }, // гора
  { c: '#2f6590', d: '#142f4e', b: '#e4e6d6', a: '#7cc4c8', i: ['#b0580e', '#ffb648'] }, // Дунав
  { c: '#c98f2c', d: '#6e3f12', b: '#f7e8c2', a: '#a3481f', i: ['#2e6e30', '#a5dc58'] }, // кехлибар
  { c: '#5f4a86', d: '#2b1e48', b: '#e6d6dc', a: '#cf86ac', i: ['#8a4a10', '#ffc85a'] }, // здрач
  { c: '#e9e5da', d: '#9db4c8', b: '#f8f3e6', a: '#8db4c6', i: ['#1e6a94', '#7fdcf0'] }, // сняг
];

// ---------- скелет ----------
const DY = -0.115, HEAD = [0, 1.20 + DY, 0.47], EYE = [0.262, 0.045, 0.262], EYAW = 0.50, LOOK = 0.20, ER = 0.158, N = [], P = [], T = [], W0 = {}; const bone = (n, par, at) => { const p = par ? W0[par] : [0, 0, 0]; if (!/^(f[FR]|eye|l[ud][LR]$)/.test(n)) at[1] += DY; W0[n] = at; P.push(par ? N.indexOf(par) : -1); N.push(n); T.push(at.map((v, i) => v - p[i])); };
bone('body', null, [0, 0.54, -0.18]); bone('chest', 'body', [0, 0.62, 0.20]); bone('neck', 'chest', [0, 0.84, 0.34]); bone('head', 'neck', [0, 1.02, 0.42]); bone('jaw', 'head', [0, 1.10, 0.52]);
for (const [s, n] of [[1, 'L'], [-1, 'R']]) { const e = [s * EYE[0], HEAD[1] + EYE[1], HEAD[2] + EYE[2]]; bone('eye' + n, 'head', e); bone('lu' + n, 'head', e); bone('ld' + n, 'head', e); bone('ear' + n, 'head', [s * 0.36, 1.33, 0.34]); }
for (const [s, n] of [[1, 'L'], [-1, 'R']]) { bone('wa' + n, 'chest', [s * 0.17, 0.90, 0.10]); bone('wb' + n, 'wa' + n, [s * 0.46, 1.02, -0.02]); }
const FOOT = { FL: [0.235, 0.27], FR: [-0.235, 0.27], RL: [0.27, -0.36], RR: [-0.27, -0.36] };
for (const n in FOOT) { const [x, z] = FOOT[n], r = n[0] === 'R'; bone('u' + n, r ? 'body' : 'chest', [x * 0.92, r ? 0.46 : 0.50, z]); bone('f' + n, 'u' + n, [x, 0.17, z + 0.02]); }
bone('t0', 'body', [0, 0.50, -0.58]); bone('t1', 't0', [0, 0.40, -0.84]); bone('t2', 't1', [0, 0.32, -1.08]); bone('t3', 't2', [0, 0.30, -1.30]);
/** Очите гледат малко встрани: завъртането им в покой. */
export const EYE_YAW = EYAW;
export const zmeycheDef = new RigDef(N, P, T); const B = zmeycheDef.ix;

// ---------- глава ----------
/** Повърхността на главата по посока (phi около, el нагоре), в осите на главата. */
function face(phi, el) {
  const ce = C(el), x = ce * S(phi), y = S(el), z = ce * C(phi); let X = x * 0.425, Y = y * 0.375, Z = z * 0.385;
  const a = Math.abs(phi), sn = gs(phi, 0, 0.62) * gs(el, -0.30, 0.44); Z += 0.185 * sn; X *= 1 - 0.10 * sn; // къса закръглена муцунка
  const ch = gs(a, 1.05, 0.42) * gs(el, -0.36, 0.34); X += Math.sign(phi) * 0.045 * ch; Y -= 0.012 * ch; Z += 0.02 * ch; // бузки
  const br = gs(a, 0.62, 0.30) * gs(el, 0.62, 0.22); Y += 0.030 * br; Z += 0.030 * br; // меки вежди
  const so = gs(a, 0.78, 0.26) * gs(el, 0.12, 0.26); X -= Math.sign(phi) * 0.030 * so; Z -= 0.035 * so; // място за очите
  return [X, Y, Z];
}
/** Линията на устата: усмивка, вирната в краищата. */
const lip = (phi) => { const a = Math.min(1.25, Math.abs(phi)); return -0.50 + 0.44 * (a / 1.25) ** 1.9 + 0.045 * gs(phi, 0, 0.16); };
function eye(G, s, t, hi) {
  const n = s > 0 ? 'L' : 'R', at = W0['eye' + n], [i0, i1] = t.i, seg = hi ? 26 : 12; G.at(at[0], at[1], at[2], 0, s * LOOK, 0);
  // пръстени от зеницата навън; зеницата е висок овал, ирисът свети отдолу
  const rg = [[0, '#050304'], [0.46, '#050304'], [0.515, 0], [0.90, 1], [1.00, '#160a06'], [1.09, '#160a06'], [1.16, '#efe3cc'], [1.40, '#d8c4a4'], [1.9, '#7a5a44']]; if (!hi) rg.splice(7, 1);
  G.bone(B['eye' + n]).set('#ffffff', L.plain, 1, 0.10); const v0 = G.p.length / 3, k0 = G.i.length;
  for (const [r, col] of rg) for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, q = r * (r > 0 && r < 0.53 ? 1 + 0.16 * C(a) ** 2 : 1), up = C(a), solid = typeof col === 'string'; const cc = solid ? mix(col, col, 0) : mix(mix(i0, i1, smooth(0.75, -0.85, up)), i1, col ? 0.45 : 0.12); G.emi = solid ? 0.02 : 0.20 + 0.16 * smooth(0.3, -0.9, up); G.vert(S(q) * S(a) * ER, S(q) * C(a) * ER, C(q) * ER, 0, 0, cc); }
  const st = seg + 1; for (let k = 0; k < rg.length - 1; k++) for (let j = 0; j < seg; j++) { const A = v0 + k * st + j; G.quad(A, A + 1, A + st + 1, A + st); } G.finish(v0, k0);
  // блясъкът: голям горе и малък долу, и на двете очи от една и съща страна
  G.set('#ffffff', L.plain, 0, 1); for (const [x, y, r] of [[-0.052, 0.062, 0.036], [0.050, -0.052, 0.017]]) { const z = Math.sqrt(ER * ER - x * x - y * y); G.at(x, y, z, Math.PI / 2 - Math.asin(y / ER), 0, 0); G.at(0, 0, 0, 0, 0, -Math.asin(x / ER)); G.ball([0, 0.0005, 0], [r, 0.008, r], { n: hi ? 20 : 8, h: 4 }); G.pop(); G.pop(); }
  G.pop(); G.at(at[0], at[1], at[2], 0, s * EYAW, 0);
  // клепачи: горният покрива отгоре, долният се вдига, когато се смее
  const lid = (b, r, up, col, edge) => { G.bone(B[b]).set(col, L.leather, 0.3, 0, 1); G.at(0, 0, 0, 0, 0, up < 0 ? Math.PI : 0); G.ball([0, 0, 0], r, { n: hi ? 20 : 10, h: hi ? 6 : 3, t1: 1.50, uv: [2, 1], colf: (d) => mix(col, edge, smooth(0.32, 0.10, d.y)) }); if (hi) G.set(edge, L.plain, 0.4).torus([0, r * 0.07, 0], r * 0.997, 0.0065, { n: 22, m: 5 }); G.pop(); };
  lid('lu' + n, ER * 1.075, 1, shade(t.c, 0.92), shade(t.d, 0.55)); lid('ld' + n, ER * 1.05, -1, mix(t.c, t.b, 0.55), shade(t.d, 0.7)); G.pop();
}
/** Мек рогов израстък: заоблен, без остър връх. */
const nub = (G, p, d, l, r, c0, c1, n) => { d = G.nrm(...d); G.loft([[-0.25, 1.05], [0.15, 1], [0.50, 0.88], [0.78, 0.66], [0.94, 0.36], [1, 0.02]].map(([k, q]) => ({ c: [p[0] + d[0] * l * k, p[1] + d[1] * l * k + 0.12 * l * k * k, p[2] + d[2] * l * k], r: r * q, col: mix(c0, c1, smooth(0.1, 0.9, k)) })), { n }); };

export function buildZmeyche(tint = 0, q = 1) {
  const G = new Geo(q), t = TINTS[tint] || TINTS[0], hi = q > 0.7, lo = q < 0.4, rn = rnd(17), { c, d, b, a } = t, dk = mix(c, d, 0.62), [hx, hy, hz] = HEAD;
  const skin = (up, z, sd = 0) => { let v = mix(c, dk, smooth(0.35, 0.95, up)); const sp = Math.max(0, S(z * 17 + 1.2) * S(sd * 5 + z * 6)); return mix(v, d, 0.35 * smooth(0.45, 0.9, sp) * smooth(0, 0.5, up)); };
  // тяло: круша с кръгъл задник, коремът е светъл и пухкав
  const BK = [{ c: [0, 0.30, -1.36], rx: 0.045, rz: 0.040, w: B.t3 }, { c: [0, 0.30, -1.22], rx: 0.070, rz: 0.066, w: [[B.t2, 0.5], [B.t3, 0.5]] }, { c: [0, 0.33, -1.06], rx: 0.100, rz: 0.095, w: [[B.t1, 0.5], [B.t2, 0.5]] }, { c: [0, 0.41, -0.82], rx: 0.155, rz: 0.150, w: [[B.t0, 0.5], [B.t1, 0.5]] }, { c: [0, 0.49, -0.60], rx: 0.245, rz: 0.240, w: [[B.body, 0.6], [B.t0, 0.4]] },
    { c: [0, 0.53, -0.38], rx: 0.335, rz: 0.330, w: B.body }, { c: [0, 0.545, -0.12], rx: 0.365, rz: 0.355, w: [[B.body, 0.85], [B.chest, 0.15]] }, { c: [0, 0.61, 0.12], rx: 0.325, rz: 0.330, w: [[B.body, 0.25], [B.chest, 0.75]] }, { c: [0, 0.74, 0.29], rx: 0.262, rz: 0.262, w: [[B.chest, 0.85], [B.neck, 0.15]] }, { c: [0, 0.91, 0.39], rx: 0.212, rz: 0.205, w: [[B.neck, 0.8], [B.head, 0.2]] }, { c: [0, 1.06, 0.45], rx: 0.200, rz: 0.190, w: [[B.neck, 0.25], [B.head, 0.75]] }, { c: [0, 1.16, 0.48], rx: 0.150, rz: 0.140, w: B.head }]; for (const k of BK) { k.c[1] += DY * (k.c[2] < -0.9 ? 0.6 : 1); if (k.c[2] > -0.7 && k.c[2] < 0.2) { k.rx *= 1.10; k.rz *= 1.05; } }
  const body = flowRings(BK, hi ? 46 : lo ? 13 : 20, (r) => { const z = r.c[2], y = r.c[1]; r.cf = (an) => { const k = C(an), v = smooth(-0.30, -0.52, k + 0.06 * S(an * 9 + z * 22)); return mix(skin(k, z * 1.4 + y, an), shade(b, 1.3), v); }; r.m = (an) => 1 + 0.035 * smooth(-0.4, -0.9, C(an)); });
  G.set(c, L.scales, 0.30).loft(body, { n: hi ? 30 : lo ? 10 : 15, front: [0, 1, -0.5], uv: [11, 8], vlen: true, cap0: true });
  // пух по корема и гърдите
  G.set(b, L.fur, 0, 0, 1); G.tufts(lo ? 34 : hi ? 330 : 110, (e, i) => { const u = lerp(0.44, 0.885, (i * 0.618034) % 1) * (body.length - 1), k = Math.floor(u), R = body[k], R2 = body[k + 1], an = Math.PI + (rn() - 0.5) * 2 * (u > body.length * 0.68 ? 0.92 : 0.60), T1 = G.nrm(...[0, 1, 2].map((j) => R2.c[j] - R.c[j])), dt = T1[1] - 0.5 * T1[2], F = G.nrm(-T1[0] * dt, 1 - T1[1] * dt, -0.5 - T1[2] * dt), nn = [S(an), F[1] * C(an), F[2] * C(an)], un = smooth(0.66, 0.54, u / (body.length - 1)); return { p: [0, 1, 2].map((j) => R.c[j] + nn[j] * R.rx * 0.985), d: [nn[0] * lerp(0.75, 0.30, un) - T1[0], nn[1] * lerp(0.55, 0.22, un) - T1[1] - 0.1 * (1 - un), nn[2] * 0.75 - T1[2] * 0.9], n: G.nrm(nn[0], nn[1] + 0.9 * un, nn[2] + 0.5 * un), l: ((lo ? 0.10 : 0.062) + rn() * 0.035) * (1 - 0.35 * un), r: lo ? 0.055 : 0.032, w: R.w, col: shade(mix(b, rn() < 0.4 ? '#ffffff' : c, rn() * 0.12), 1.6) }; });
  // главата: череп, долна челюст и устата отвътре
  G.at(hx, hy, hz); const nu = (hi ? 48 : lo ? 16 : 24) / q, nv = (hi ? 22 : lo ? 7 : 11) / q, jw = (phi) => smooth(1.45, 0.75, Math.abs(phi)), cf = (phi, el) => { const ap = Math.abs(phi); let v = skin(S(el), phi * 0.8, el * 1.7); v = mix(v, shade(b, 1.45), smooth(-0.20, -0.42, el - 0.12 * smooth(0.6, 1.2, ap)) * 0.95 * smooth(1.75, 1.35, ap)); v = mix(v, mix(c, b, 0.55), 0.7 * gs(phi, 0, 0.34) * gs(el, -0.12, 0.20)); return mix(v, mix(c, '#e8604a', 0.5), 0.38 * gs(ap, 1.02, 0.24) * gs(el, -0.27, 0.15)); };
  const up = (u, v) => { const phi = (u - 0.5) * TAU; return [phi, lerp(1.5707, lip(phi), v ** 0.92)]; }, dn = (u, v) => { const phi = (u - 0.5) * TAU; return [phi, lerp(lip(phi), -1.5707, v)]; };
  G.bone(B.head).set(c, L.leather, 0.34).sheet(nu, nv, (u, v) => face(...up(u, v)), { one: true, uv: [5, 3], cf: (u, v) => { const [p, e] = up(u, v); return mix(cf(p, e), shade(d, 0.35), 0.95 * smooth(0.945, 1, v) * smooth(1.12, 0.98, Math.abs(p))); } });
  G.set(b, L.leather, 0.25).sheet(nu, (hi ? 9 : lo ? 4 : 5) / q, (u, v) => { const [p, e] = dn(u, v), q2 = face(p, e), k = 0.018 * jw(p) * smooth(0.0, 0.10, v); return [q2[0] * (1 - k), q2[1] - 0.004 * jw(p), q2[2] * (1 - k)]; }, { one: true, uv: [5, 1.4], cf: (u, v) => { const [p, e] = dn(u, v); return mix(cf(p, e), shade(d, 0.35), 0.95 * smooth(0.09, 0, v) * smooth(1.12, 0.98, Math.abs(p))); }, wf: (u, v) => { const w = jw((u - 0.5) * TAU) * smooth(1.0, 0.55, v); return [[B.jaw, w], [B.head, 1 - w]]; } });
  const mouth = (k, lift) => (u, v) => { const phi = (u - 0.5) * 2.7, q2 = face(phi, lip(phi)); return [q2[0] * v * k, q2[1] + lift * (1 - v), lerp(0.02, q2[2] * k, v)]; }, mu = (hi ? 12 : 6) / q;
  G.set('#6e1f22', L.plain, 0.55).bone(B.head).sheet(mu, 3 / q, mouth(0.985, 0.05), { cf: (u, v) => mix('#3a0c10', '#9a4038', v) }); G.sheet(mu, 3 / q, mouth(0.965, -0.055), { wf: (u, v) => [[B.jaw, v], [B.head, 1 - v]], cf: (u, v) => mix('#3a0c10', '#a84a42', v) });
  { const m = face(0, lip(0)); G.set('#d8747a', L.plain, 0.6).bone(B.jaw).ball([0, m[1] - 0.012, m[2] - 0.17], [0.105, 0.030, 0.150], { n: 12, h: 6 }); }
  if (!lo) for (const s of [1, -1]) { G.bone(B.head).set('#fff6de', L.bone, 0.6); const p = face(s * 0.34, lip(0.34) + 0.02); G.loft([[0.02, 0.020, -0.008], [-0.018, 0.013, -0.002], [-0.046, 0.002, -0.004]].map(([y, r, z]) => ({ c: [p[0], p[1] + y, p[2] + z], r })), { n: 7 }); } // две млечни зъбчета
  for (const s of [1, -1]) { const p = face(s * 0.13, -0.045); G.bone(B.head).set(shade(d, 0.35), L.plain, 0.3).at(p[0], p[1], p[2], 0.2, s * 0.6, s * -0.55); G.ball([0, 0, -0.002], [0.013, 0.021, 0.009], { n: hi ? 9 : 5, h: 5 }); G.pop(); } // ноздри
  // рогчета и три пъпки по челото
  for (const s of [1, -1]) nub(G, face(s * 0.62, 1.06), [s * 0.36, 0.86, -0.42], 0.135, 0.062, mix(b, '#a87c4a', 0.55), '#fff4da', hi ? 12 : 6);
  G.set(a, L.bone, 0.35); for (const [e, l] of [[0.78, 0.055], [1.12, 0.075], [1.50, 0.090]]) nub(G, face(0, e), [0, S(e), C(e) - 0.75], l, 0.044, mix(c, a, 0.5), a, hi ? 9 : 5);
  G.pop();
  // уши: меки перки с ребра
  for (const s of [1, -1]) { const n = s > 0 ? 'L' : 'R', e = W0['ear' + n], tip = (u, l) => { const an = lerp(-0.62, 0.72, u); return [e[0] + s * l * (0.86 + 0.06 * C(an)), e[1] + S(an) * l + 0.10 * l, e[2] - C(an) * l * 0.42 - 0.12 * l]; }, len = (u) => 0.30 + 0.13 * S(u * Math.PI) - 0.035 * Math.abs(S(u * TAU * 1.5)), wf = (u, v) => { const k = smooth(0.0, 0.28, v); return [[B['ear' + n], k], [B.head, 1 - k]]; }, at = (u, l, v) => { const p = tip(u, l); p[2] += 0.05 * S(v * 3) * S(u * Math.PI); return p; };
    G.set(a, L.web, 0.18).sheet((hi ? 12 : lo ? 4 : 6) / q, (hi ? 7 : 3) / q, (u, v) => at(u, lerp(-0.05, len(u), v), v), { wf, uv: [1.2, 1], cf: (u, v) => mix(mix(dk, c, 0.5), a, smooth(0.15, 0.85, v)), back: mix(a, '#f0a090', 0.25) });
    if (!lo) { G.set(c, L.leather, 0.3); const K = [0, 0.33, 0.66, 1]; for (const u of [0.02, 0.36, 0.68, 0.98]) G.tube(K.map((k) => at(u, lerp(-0.04, len(u) + 0.02, k), k)), [0.028, 0.019, 0.013, 0.007], { n: 6, ws: K.map((k) => wf(0, k)), cols: [dk, c, mix(c, a, 0.3), mix(c, a, 0.6)] }); } }
  for (const s of [1, -1]) eye(G, s, t, hi);
  // гребен по гърба: меки пъпки, към опашката все по-малки
  { const n = lo ? 6 : 10; for (let i = 0; i < n; i++) { const u = lerp(0.10, 0.86, i / (n - 1)), k = Math.floor(u * (body.length - 1)), R = body[k], R2 = body[k + 1], T1 = G.nrm(0, R2.c[1] - R.c[1], R2.c[2] - R.c[2]), U = [T1[2], -T1[1]], sz = 0.055 + 0.085 * S(Math.min(1, u * 1.05) * Math.PI); G.bone(R.w).set(a, L.bone, 0.35); nub(G, [0, R.c[1] + U[0] * R.rz * 0.96, R.c[2] + U[1] * R.rz * 0.96], [0, U[0] - T1[1] * 0.5, U[1] - T1[2] * 0.5], sz, sz * 0.52, mix(c, a, 0.4), a, hi ? 9 : 5); } }
  // опашката завършва с меко пламъче, извито нагоре
  G.bone(B.t3).set(a, L.leather, 0.3).loft(flowRings([[0.232, -1.34, 0.044], [0.246, -1.42, 0.062], [0.290, -1.51, 0.098], [0.375, -1.565, 0.094], [0.465, -1.565, 0.060], [0.545, -1.53, 0.026], [0.590, -1.50, 0.003]].map(([y, z, r], k) => ({ c: [0, y, z], rx: r * 0.86, rz: r, w: B.t3 })), hi ? 18 : lo ? 5 : 8, (r, k, e) => { const v = mix(mix(c, a, smooth(0.05, 0.35, e)), '#fff0b8', 0.75 * smooth(0.5, 1, e)); r.col = v; r.m = (an) => 1 + 0.10 * C(an * 3) * S(e * Math.PI); }), { n: hi ? 16 : 7, front: [1, 0, 0], cap0: true });
  // лапи: къси, дебели, с кръгли пръстчета
  for (const n in FOOT) { const [x, z] = FOOT[n], s = Math.sign(x), rear = n[0] === 'R', bd = rear ? B.body : B.chest, U = B['u' + n], F = B['f' + n], k = rear ? 1.14 : 1;
    const K = [[x * 0.52, (rear ? 0.62 : 0.66) + DY, z, 0.10, 0.13, bd], [x * 0.86, (rear ? 0.50 : 0.53) + DY, z, 0.145, 0.18, [[bd, 0.5], [U, 0.5]]], [x * 0.99, 0.29, z + 0.005, 0.134, 0.155, U], [x, 0.18, z + 0.01, 0.112, 0.122, [[U, 0.45], [F, 0.55]]], [x, 0.095, z + 0.03, 0.128, 0.138, F], [x, 0.035, z + 0.035, 0.126, 0.138, F], [x, 0.004, z + 0.035, 0.07, 0.08, F]].map(([X, Y, Z, rx, rz, w]) => ({ c: [X, Y, Z], rx: rx * k, rz: rz * k, w }));
    G.set(c, L.scales, 0.28).loft(flowRings(K, hi ? 13 : lo ? 5 : 7, (r, i, e) => { r.cf = (an) => mix(skin(0.25 + 0.3 * S(an) * s, r.c[1] * 2 + x), b, 0); }), { n: hi ? 16 : lo ? 7 : 10, front: [0, 0, 1], uv: [6, 9], vlen: true, cap1: true }); G.bone(F);
    for (let j = 0; j < 3; j++) { const o = (j - 1) * 0.40, tx = x + S(o) * 0.150 * k, tz = z + 0.060 + C(o) * 0.105 * k; G.set(mix(c, d, 0.25), L.leather, 0.3).ball([tx, 0.046, tz], [0.056 * k, 0.050, 0.068 * k], { n: hi ? 10 : 6, h: hi ? 7 : 4 }); if (!lo) { G.set('#f3e4c2', L.bone, 0.5); nub(G, [tx + S(o) * 0.035, 0.040, tz + C(o) * 0.040 * k], [S(o), -0.25, C(o)], 0.050, 0.018, '#c9a878', '#fff2d6', 6); } } }
  // крилца: по две стави, заоблена ципа с три пръста
  for (const s of [1, -1]) { const n = s > 0 ? 'L' : 'R', A = W0['wa' + n], E = W0['wb' + n], wa = B['wa' + n], wb = B['wb' + n], M = (p, r, u) => [0, 1, 2].map((j) => lerp(p[j], r[j], u)), tips = [[E[0] + s * 0.36, E[1] + 0.20, E[2] - 0.14], [E[0] + s * 0.33, E[1] - 0.06, E[2] - 0.26], [E[0] + s * 0.14, E[1] - 0.22, E[2] - 0.32], [A[0] + s * 0.02, A[1] - 0.14, A[2] - 0.36]], from = [E, E, E, A], mid = M(A, E, 0.5);
    G.set(dk, L.leather, 0.3).tube([M(A, E, -0.25), A, mid, E], [0.052, 0.060, 0.046, 0.040], { n: hi ? 10 : 6, ws: [B.chest, [[B.chest, 0.4], [wa, 0.6]], wa, [[wa, 0.5], [wb, 0.5]]] }); G.bone(wb); nub(G, E, [s * 0.1, 0.8, 0.5], 0.075, 0.026, '#c9a878', '#fff2d6', 6);
    const fin = (k, v) => { const p = M(from[k], tips[k], v); p[1] += 0.05 * S(v * Math.PI); return p; }, fw = (k) => k === 3 ? [[wa, 0.75], [B.chest, 0.25]] : k === 2 ? [[wb, 0.8], [wa, 0.2]] : [[wb, 1]], V = [0, 0.4, 0.75, 1];
    if (!lo) for (let k = 0; k < 3; k++) G.set(dk, L.leather, 0.3).tube(V.map((v) => fin(k, v)), [0.034, 0.024, 0.016, 0.006], { n: 6, ws: V.map(() => fw(k)) });
    for (let k = 0; k < 3; k++) G.set(a, L.web, 0.16).sheet((hi ? 7 : 3) / q, (hi ? 6 : 3) / q, (u, v) => { const p = M(fin(k, v), fin(k + 1, v), u), sg = 0.17 * S(u * Math.PI) * v * v; return M(p, [mid[0], A[1], A[2]], sg); }, { uv: [1, 1], wf: (u) => { const m = new Map(); for (const [w, e] of [[fw(k), 1 - u], [fw(k + 1), u]]) for (const [i, f] of w) m.set(i, (m.get(i) || 0) + f * e); return [...m]; }, cf: (u, v) => mix(mix(dk, c, 0.4), a, smooth(0.05, 0.75, v)), back: mix(a, c, 0.3) }); }
  return G;
}
/** Върти клепач или око около оста, напречна на погледа му. */
const about = (P, i, s, a) => P.setQ(i, S(a / 2) * C(EYAW), 0, S(a / 2) * -s * S(EYAW), C(a / 2));
/** Стойка в покой: крилцата прибрани, ушите вирнати, опашката леко встрани. blink, joy, open: 0..1. */
export function restPose(P, { blink = 0, joy = 0, open = 0, tilt = 0.07 } = {}) {
  P.setE(B.head, -0.02, 0, tilt); P.setE(B.jaw, open * 0.5);
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) { about(P, B['lu' + n], s, lerp(-0.98, 0.72, blink)); about(P, B['ld' + n], s, lerp(1.15, 0.15, joy)); P.setE(B['wa' + n], 0, s * 0.75, s * 0.35); P.setE(B['wb' + n], 0, s * 0.45, s * -0.25); P.setE(B['ear' + n], 0, 0, s * 0.10); }
  for (let i = 0; i < 4; i++) P.setE(B['t' + i], 0.03, 0.22, 0);
}
