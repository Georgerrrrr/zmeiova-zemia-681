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
  { c: '#e6edf2', d: '#86a6c4', b: '#fbfaf6', a: '#86bcd8', i: ['#1e6a94', '#7fdcf0'] }, // сняг
];

// ---------- скелет ----------
export const DY = -0.115, HEAD = [0, 1.20 + DY, 0.47], EYE = [0.262, 0.045, 0.262], EYAW = 0.50, LOOK = 0.29, ER = 0.158, N = [], P = [], T = [], W0 = {}; const bone = (n, par, at) => { const p = par ? W0[par] : [0, 0, 0]; if (!/^(f[FR]|eye|l[ud][LR]$)/.test(n)) at[1] += DY; W0[n] = at; P.push(par ? N.indexOf(par) : -1); N.push(n); T.push(at.map((v, i) => v - p[i])); };
bone('body', null, [0, 0.54, -0.18]); bone('chest', 'body', [0, 0.62, 0.20]); bone('neck', 'chest', [0, 0.84, 0.34]); bone('head', 'neck', [0, 1.02, 0.42]); bone('jaw', 'head', [0, 1.10, 0.52]);
for (const [s, n] of [[1, 'L'], [-1, 'R']]) { const e = [s * EYE[0], HEAD[1] + EYE[1], HEAD[2] + EYE[2]]; bone('eye' + n, 'head', e); bone('lu' + n, 'head', e); bone('ld' + n, 'head', e); bone('ear' + n, 'head', [s * 0.36, 1.33, 0.34]); }
for (const [s, n] of [[1, 'L'], [-1, 'R']]) { bone('wa' + n, 'chest', [s * 0.17, 0.90, 0.10]); bone('wb' + n, 'wa' + n, [s * 0.46, 1.02, -0.02]); }
export const FOOT = { FL: [0.235, 0.27], FR: [-0.235, 0.27], RL: [0.27, -0.36], RR: [-0.27, -0.36] };
for (const n in FOOT) { const [x, z] = FOOT[n], r = n[0] === 'R'; bone('u' + n, r ? 'body' : 'chest', [x * 0.92, r ? 0.46 : 0.50, z]); bone('f' + n, 'u' + n, [x, 0.17, z + 0.02]); }
bone('t0', 'body', [0, 0.50, -0.58]); bone('t1', 't0', [0, 0.40, -0.84]); bone('t2', 't1', [0, 0.32, -1.08]); bone('t3', 't2', [0, 0.30, -1.30]);
/** Очите гледат малко встрани: завъртането им в покой. */
export const EYE_YAW = EYAW;
export const zmeycheDef = new RigDef(N, P, T); const B = zmeycheDef.ix;

// ---------- глава ----------
/** Повърхността на главата по посока (phi около, el нагоре), в осите на главата. */
export function face(phi, el) {
  const ce = C(el), x = ce * S(phi), y = S(el), z = ce * C(phi); let X = x * 0.425, Y = y * 0.375, Z = z * 0.385;
  const a = Math.abs(phi), sn = gs(phi, 0, 0.62) * gs(el, -0.30, 0.44); Z += 0.185 * sn; X *= 1 - 0.10 * sn; // къса закръглена муцунка
  const ch = gs(a, 1.05, 0.42) * gs(el, -0.36, 0.34); X += Math.sign(phi) * 0.045 * ch; Y -= 0.012 * ch; Z += 0.02 * ch; // бузки
  const br = gs(a, 0.62, 0.30) * gs(el, 0.62, 0.22); Y += 0.030 * br; Z += 0.030 * br; // меки вежди
  const so = gs(a, 0.78, 0.26) * gs(el, 0.12, 0.26); X -= Math.sign(phi) * 0.030 * so; Z -= 0.035 * so; // място за очите
  return [X, Y, Z];
}
/** Линията на устата: усмивка, вирната в краищата. */
export const lip = (phi) => { const a = Math.min(1.25, Math.abs(phi)); return -0.52 + 0.54 * (a / 1.25) ** 1.8 + 0.045 * gs(phi, 0, 0.16); };
function eye(G, s, t, hi) {
  const n = s > 0 ? 'L' : 'R', at = W0['eye' + n], [i0, i1] = t.i, seg = hi ? 26 : 12; G.at(at[0], at[1], at[2], 0, s * LOOK, 0);
  // пръстени от зеницата навън; зеницата е висок овал, ирисът свети отдолу
  const rg = [[0, '#050304'], [0.46, '#050304'], [0.515, 0], [0.95, 1], [1.05, '#160a06'], [1.14, '#160a06'], [1.20, '#efe3cc'], [1.42, '#d8c4a4'], [1.9, '#7a5a44']]; if (!hi) rg.splice(7, 1);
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
export const nub = (G, p, d, l, r, c0, c1, n) => { d = G.nrm(...d); G.loft((G.q < 0.4 ? [[-0.1, 1.05], [0.6, 0.85], [1, 0.02]] : [[-0.25, 1.05], [0.15, 1], [0.50, 0.88], [0.78, 0.66], [0.94, 0.36], [1, 0.02]]).map(([k, q]) => ({ c: [p[0] + d[0] * l * k, p[1] + d[1] * l * k + 0.12 * l * k * k, p[2] + d[2] * l * k], r: r * q, col: mix(c0, c1, smooth(0.1, 0.9, k)) })), { n }); };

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
  if (!lo) G.set('#6e1f22', L.plain, 0.55).bone(B.head).sheet(mu, 3 / q, mouth(0.985, 0.05), { cf: (u, v) => mix('#3a0c10', '#9a4038', v) }); G.bone(B.head).set('#6e1f22', L.plain, 0.55).sheet(mu, 3 / q, mouth(0.965, -0.055), { wf: (u, v) => [[B.jaw, v], [B.head, 1 - v]], cf: (u, v) => mix('#3a0c10', '#a84a42', v) });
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
    for (let j = 0; j < 3 && !lo; j++) { const o = (j - 1) * 0.40, tx = x + S(o) * 0.150 * k, tz = z + 0.060 + C(o) * 0.105 * k; G.set(mix(c, d, 0.25), L.leather, 0.3).ball([tx, 0.046, tz], [0.056 * k, 0.050, 0.068 * k], { n: hi ? 10 : 6, h: hi ? 7 : 4 }); if (!lo) { G.set('#f3e4c2', L.bone, 0.5); nub(G, [tx + S(o) * 0.035, 0.040, tz + C(o) * 0.040 * k], [S(o), -0.25, C(o)], 0.050, 0.018, '#c9a878', '#fff2d6', 6); } } }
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
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) { about(P, B['lu' + n], s, lerp(-0.62, 0.72, blink)); about(P, B['ld' + n], s, lerp(1.15, 0.15, joy)); P.setE(B['wa' + n], 0, s * 0.75, s * 0.35); P.setE(B['wb' + n], 0, s * 0.45, s * -0.25); P.setE(B['ear' + n], 0, 0, s * 0.10); }
  for (let i = 0; i < 4; i++) P.setE(B['t' + i], 0.03, 0.22, 0);
}
/** Състояние за позата; всичко е 0..1, освен t (сек), phase (дял от крачката) и ъглите на погледа. */
export const petState = (seed = 0) => ({ t: seed * 9, seed, phase: 0, run: 0, fly: 0, sit: 0, sleep: 0, joy: 0, fear: 0, sad: 0, lookY: 0, lookP: 0, eyeY: 0, eyeP: 0, turn: 0, wag: 0, open: 0, blinkT: 1 + seed * 2, look: 0, gy: 0, gp: 0, tilt: 0 });
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
/** Живото змейче: диша, мига, оглежда се; тича с тромави подскоци; лети; седи; радва се; спи свито. */
export function zmeychePose(P, s, dt) {
  P.reset(); s.t += dt; const t = s.t, sl = smooth(0, 1, s.sleep), aw = 1 - sl, sit = smooth(0, 1, s.sit) * aw * (1 - s.run) * (1 - s.fly), run = s.run * aw * (1 - s.fly), fly = s.fly, joy = s.joy * aw, fear = s.fear * aw, sad = s.sad * aw;
  // --- поглед: очите стигат първи, главата след тях ---
  s.look -= dt; if (s.look <= 0) { s.look = 0.9 + 2.8 * Math.abs(S(t * 37.7 + s.seed)); const wild = S(t * 91.3) > (s.calm ? 0.72 : 0.1); s.gy = wild ? 0.75 * S(t * 53.1) : 0; s.gp = wild ? 0.22 * S(t * 23.7) : 0; s.tilt = S(t * 17.3) > 0.45 ? 0.30 * Math.sign(S(t * 71.9)) : 0; }
  const free = (1 - run) * (1 - fly) * (1 - fear), wy = Math.max(-0.95, Math.min(0.95, s.lookY + s.gy * free * (1 - s.joy))) * aw, wp = Math.max(-0.55, Math.min(0.45, s.lookP + s.gp * free)) * aw; s.hy = damp(s.hy || 0, wy, 5.5, dt); s.hp = damp(s.hp || 0, wp * 0.5, 5.5, dt); s.tl = damp(s.tl || 0, (s.tilt || 0) * free * aw, 5, dt); if (s.ask != null) s.tl = damp(s.tl, s.ask * aw, 7, dt);
  const ey = Math.max(-0.42, Math.min(0.42, (wy - s.hy) * 0.9)), ep = Math.max(-0.30, Math.min(0.30, (wp - s.hp) * 0.9));
  // --- мигане ---
  s.blinkT -= dt; let bl = 0; if (s.blinkT < 0.28) { bl = smooth(0, 0.85, S(Math.max(0, Math.min(1, 1 - s.blinkT / 0.28)) ** 0.8 * Math.PI)); if (s.blinkT <= 0) s.blinkT = Math.abs(S(t * 13.7)) < 0.18 ? 0.40 : 3.0 + 2.0 * Math.abs(S(t * 5.3)); }
  const lid = Math.max(bl, sl, 0.22 * sad), happy = Math.max(joy * 0.85, 0.12 * sit); s.zLid = lid; s.zHap = happy;
  // --- тяло ---
  const br = S(t * lerp(lerp(3.0, 6.5, run), 1.5, sl)), hop = Math.abs(S(s.phase * Math.PI)), ph = s.phase * TAU, jh = joy * Math.abs(S(t * 7.4)), shiver = fear * 0.012 * S(t * 46);
  P.t[0] += shiver; P.t[1] += 0.006 * br * (1 - run) - 0.075 * sit - 0.115 * sl - 0.05 * fear + run * (0.155 * hop - 0.03) + 0.34 * jh + fly * 0.05 * S(t * 11);
  P.setE(B.body, -0.40 * sit + run * 0.17 * S(ph + 0.6) + fly * -0.10 - 0.16 * jh, run * 0.05 * S(ph * 0.5) + 0.5 * sl * 0, s.turn * -0.22 * run + run * 0.10 * S(ph) + joy * 0.09 * S(t * 3.7) + 0.10 * sl);
  P.setE(B.chest, 0.10 * sit - run * 0.14 * S(ph + 0.6) + 0.10 * fear + 0.34 * sl, 0.45 * sl, 0); const k = 1 + 0.022 * br * (1 + 0.6 * sl); P.s[B.chest] = k; P.s[B.neck] = 1 / k; for (const n of ['uFL', 'uFR', 'waL', 'waR']) P.s[B[n]] = 1 / k;
  P.setE(B.neck, 0.44 * sit + 0.16 * fear + 0.30 * sad + 1.12 * sl + 0.10 * run + s.hp * 0.35, 0.80 * sl + s.hy * 0.35, 0);
  P.setE(B.head, -0.02 - 0.02 * sit - 0.03 * br * (1 - run) + run * 0.17 * S(ph - 0.9) + s.hp * 0.65 + 0.14 * sad + 0.10 * jh - 1.28 * sl - 0.12 * fear - 0.10 * fly, s.hy * 0.65 + 0.35 * sl, s.tl - run * 0.13 * S(ph - 0.8) + joy * 0.14 * S(t * 3.7) + 0.05 * sl);
  P.setE(B.jaw, 0.30 * Math.max(s.open, joy * (0.75 + 0.25 * S(t * 9)), run * 0.55, 0.0) * aw + 0.02 * sl * (1 + br), 0, 0);
  for (const [sd, n] of [[1, 'L'], [-1, 'R']]) {
    about(P, B['lu' + n], sd, lerp(-0.62 + 0.24 * sad - 0.18 * fear + ep * 0.6, lerp(0.78, 0.36, sl), lid)); about(P, B['ld' + n], sd, lerp(1.15, 0.10, Math.max(happy, sl * 0.80))); P.setE(B['eye' + n], ep, ey, 0); for (const b of ['eye', 'lu', 'ld']) { const i = B[b + n] * 3, k = 0.085 * sl + 0.022 * bl * aw; P.s[B[b + n]] = 1 - 0.10 * sl; P.t[i] -= sd * k * S(EYAW); P.t[i + 1] -= 0.012 * sl; P.t[i + 2] -= k * C(EYAW); }
    P.setE(B['ear' + n], run * 0.34 * S(ph - 1.9), sd * (0.35 * run + 0.75 * fear + 0.3 * fly), sd * (0.10 + 0.07 * S(t * 2.1 + sd) - 0.95 * sad - 0.35 * fear - 0.75 * sl + 0.22 * joy + run * 0.42 * S(ph - 1.6) + (bl > 0.5 ? 0.08 : 0)));
    const flap = Math.max(fly, joy * 0.9, run * 0.35 * (S(t * 1.3 + s.seed) > 0 ? 1 : 0)), f = S(t * (fly > 0.5 ? 25 : 19)); s.zFlap = flap; s.zBeat = f; s.zBeat1 = S(t * (fly > 0.5 ? 25 : 19) - 1.1); P.setE(B['wa' + n], -0.1 * flap, sd * lerp(0.75, 0.05, flap), sd * (lerp(0.35, 0.18, flap) + 0.80 * flap * f - 0.35 * sl + 0.03 * br)); P.setE(B['wb' + n], 0, sd * lerp(0.45, 0.0, flap), sd * (-0.25 + 0.45 * flap * S(t * (fly > 0.5 ? 25 : 19) - 1.1)));
  }
  // --- лапи: тича на тромави подскоци, предните и задните почти по двойки ---
  for (const [n, o, rear, sd] of [['FL', 0, 0, 1], ['FR', 0.13, 0, -1], ['RL', 0.50, 1, 1], ['RR', 0.61, 1, -1]]) {
    const a = (s.phase + o) * TAU, sw = run * 0.85 * S(a), lift = run * Math.max(0, C(a)); let x = -sw, z = 0; x += rear ? -0.90 * sit : 0.32 * sit; x += (rear ? 0.55 : 0.35) * fly + (rear ? 0.12 : -0.35) * jh; x += rear ? -0.95 * sl : -1.42 * sl; z += sd * ((rear ? 0.18 : -0.17) * sit + 0.25 * sl);
    P.setE(B['u' + n], x, 0, z); P.setE(B['f' + n], (rear ? 1.25 : 0.02) * sit * 1.04 + 0.55 * lift + 0.45 * fly + (rear ? 0.95 : 1.05) * sl * 0.9 + sw * 0.35, 0, -z); P.t[B['u' + n] * 3 + 1] += 0.05 * lift + 0.05 * sl; }
  // --- опашка: маха от радост, спи увита около тялото ---
  const wag = Math.max(joy, 0.35 * sit * (1 - sl), 0.16 * (1 - run)) * aw * (1 - fear), wr = lerp(3.2, 12, joy); for (let i = 0; i < 4; i++) { const u = i + 1; P.setE(B['t' + i], [0.46, 0.06, -0.05, -0.08][i] * sit - 0.05 * u * joy + run * 0.10 * S(ph - u * 0.8) + (i ? -0.05 : 0.22) * fear + 0.04 * sl, 0.16 * (1 - run) * aw + (0.10 + 0.13 * u) * wag * S(t * wr - u * 0.7) + 0.72 * sl + s.turn * 0.2 * run, 0); }
}

// ---------- яйцето ----------
const EN = 7, eR = 0.50, eH = 0.68; const eN = ['cup', 'heart'], eP = [-1, 0], eT = [[0, eH, 0], [0, 0, 0]]; for (let i = 0; i < EN; i++) { eN.push('s' + i); eP.push(0); eT.push([0, 0.22, 0]); }
/** Кости: чашка, сърце (светлината вътре) и седем парчета от горната половина. */
export const eggDef = new RigDef(eN, eP, eT); const E = eggDef.ix;
/** Точка по черупката: долу по-широка, горе заострена; леки грапавини. */
const shell = (phi, el, k = 1) => { const y = S(el), ce = C(el), w = eR * ce * (1 - 0.13 * y - 0.03 * y * y) * (1 + 0.010 * S(phi * 5 + el * 7) * S(phi * 3 - el * 9)); return [S(phi) * w * k, eH + y * eH * k, C(phi) * w * k]; };
export function buildEgg(tint = 0, q = 1) {
  const G = new Geo(q), t = TINTS[tint] || TINTS[0], hi = q > 0.7, rn = rnd(91), base = mix('#8d8272', '#5a5046', 0.35), warm = mix('#ffb45a', '#ff8a2a', 0.5), glow = tint === 5 ? mix('#dff4ff', '#9fd8f4', 0.4) : mix(t.c, mix(t.c, t.a, 0.35), 0.5);
  const spots = Array.from({ length: 34 }, () => [rn() * TAU, -1.1 + rn() * 2.4, 0.05 + rn() * 0.11]), col = (phi, el) => { let v = mix(base, '#b6a488', 0.45 * smooth(-0.7, 1.3, el)); for (const [a, b, r] of spots) { let d = Math.abs(phi - a) % TAU; d = Math.min(d, TAU - d) * C(el); v = mix(v, '#3d342c', 0.62 * smooth(r, r * 0.55, Math.hypot(d, el - b))); } return v; };
  const jag = (phi) => 0.10 + 0.13 * (Math.abs(((phi / TAU * EN * 2) % 1 + 1) % 1 - 0.5) * 4 - 1) * (0.6 + 0.4 * S(phi * 2 + 1)), nrm = (phi, el) => { const a = shell(phi, el), b = shell(phi + 0.01, el), c = shell(phi, el + 0.01); const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return G.nrm(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); };
  const part = (nu, nv, at, bone) => { for (const k of [1, 0.945]) { const v0 = G.p.length / 3, i0 = G.i.length; G.bone(bone).set(base, k === 1 ? L.stone : L.bone, k === 1 ? 0.42 : 0.2, 0, 1); const AT = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, e] = at(i / nu, j / nv); AT.push([p, e]); const x = shell(p, e, k); G.vert(x[0], x[1], x[2], p / TAU * 3, e * 1.1, k === 1 ? col(((p % TAU) + TAU) % TAU, e) : mix('#efe2c4', '#c99a6a', 0.35)); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const A = v0 + j * (nu + 1) + i; if (k === 1) G.quad(A, A + 1, A + nu + 2, A + nu + 1); else G.quad(A, A + nu + 1, A + nu + 2, A + 1); } G.finish(v0, i0); AT.forEach(([p, e], i) => { const n = Math.abs(e) > 1.5 ? [0, Math.sign(e), 0] : nrm(p, e); G._sn(v0 + i, k === 1 ? n : n.map((x) => -x)); }); } };
  // меридианите на парчетата са назъбени: съседните делят един и същ ръб
  const side = (i, e) => i / EN * TAU + 0.10 * S(e * 9 + (i % EN) * 2.1) * smooth(1.45, 1.0, e) * smooth(0.24, 0.5, e), nu = hi ? 56 : 28;
  part(nu, hi ? 16 : 8, (u, v) => { const p = u * TAU; return [p, lerp(-1.5707, jag(p), v)]; }, E.cup);
  for (let i = 0; i < EN; i++) part(hi ? 8 : 4, hi ? 12 : 6, (u, v) => { const p0 = lerp(i, i + 1, u) / EN * TAU, e = lerp(jag(p0), 1.5707, v); return [lerp(side(i, e), side(i + 1, e), u) , e]; }, E['s' + i]);
  // жилки: тръгват отдолу и се разклоняват нагоре; пулсират чрез множителя на светенето
  const vein = (p, e, dir, len, r, dep) => { const pts = [], ws = [], rs = [], n = hi ? 9 : 5; for (let i = 0; i <= n; i++) { const x = shell(p, e, 1.004); pts.push(x); const f = ((p % TAU) + TAU) % TAU; ws.push(e < jag(f) ? E.cup : E['s' + Math.min(EN - 1, Math.floor(f / TAU * EN))]); rs.push(r * (1 - 0.75 * i / n)); if (dep && i && i % 3 === 0 && rn() < 0.85) vein(p, e, dir + (rn() < 0.5 ? 1 : -1) * (0.6 + rn() * 0.5), len * 0.55, r * 0.6, dep - 1); p += S(dir) * len / n / Math.max(0.3, C(e)); e = Math.min(1.35, e + C(dir) * len / n); dir += (rn() - 0.5) * 0.75; }
    for (let i = 0; i < n; i++) { G.bone(ws[i]); G.set(mix(warm, '#ff5a14', 0.6), L.plain, 0.1, 0.42).tube([pts[i], pts[i + 1]], [rs[i], rs[i + 1]], { n: 4, n0: 4, cap0: false, cap1: false }); } };
  for (let i = 0; i < 8; i++) vein(i / 8 * TAU + rn() * 0.4, -1.0 + rn() * 0.3, (rn() - 0.5) * 0.8, 2.1, 0.0125, 1);
  // светлината вътре: вижда се само през пукнатините
  G.bone(E.heart).set(glow, L.plain, 0, 1).ball([0, eH, 0], [eR * 0.80, eH * 0.86, eR * 0.80], { n: 16, h: 12, colf: (d) => mix(glow, '#ffffff', 0.12 + 0.18 * Math.max(0, d.y)) });
  return G;
}
/** crack: 0 цяло, 1 първи пукнатини, 2 парчетата се повдигат, 3 разтворено (fly: сек от разлитането). Връща силата на светене за fx[9]. */
export function eggPose(P, { t = 0, crack = 0, fly = 0, warm = 0.5, wobble = 0 } = {}) {
  P.reset(); const w = wobble * S(t * 21) * (0.5 + 0.5 * S(t * 2.7)); P.setE(E.cup, w * 0.09, 0, w * 0.07); const c1 = Math.min(1, crack), c2 = smooth(1, 2, crack), out = crack > 2 ? smooth(2, 3, crack) : 0;
  for (let i = 0; i < EN; i++) { const a = (i + 0.5) / EN * TAU, j = E['s' + i], late = smooth(0, 1, Math.max(0, c1 * 1.6 - (i * 0.618 % 1) * 0.6)), o = 0.012 * late + 0.040 * c2 * (0.6 + 0.4 * S(i * 2.7)) + 0.10 * out, v = 1.5 + 0.7 * Math.abs(S(i * 3.1)), f = fly, y0 = eH + 0.22, y = Math.max(-y0 + 0.06, 0.35 * o + f * (2.6 + S(i * 5) * 0.7) - 5.2 * f * f), land = y <= -y0 + 0.061, fl = land ? Math.min(f, 0.86) : f; P.t[j * 3] += S(a) * (o + fl * v); P.t[j * 3 + 2] += C(a) * (o + fl * v); P.t[j * 3 + 1] += y; const r = 0.10 * c2 * S(i * 1.9 + 1) + fl * (4 + S(i * 7) * 2); P.setE(j, r * C(a) + 0.02 * late, 0, -r * S(a)); }
  P.s[E.heart] = crack < 0.02 ? 0.001 : crack >= 2.6 ? Math.max(0.001, 1 - (crack - 2.6) * 2.5) : 1; const b = (t * 1.15) % 1, beat = Math.exp(-((b - 0.12) ** 2) * 120) + 0.65 * Math.exp(-((b - 0.34) ** 2) * 120); return 0.35 + warm * (0.5 + 1.9 * beat) + crack * 0.25;
}
