// Собственото змейче отблизо: отделен, най-подробен модел и собствен материал. Чуждите и далечните остават на models-zmeyche.js.
// Тялото е една цяла кожа: гладко слети форми (поле на разстоянията), опънати в мрежа. Люспите, жилките, ирисът и козината се смятат в шейдъра по мястото върху тялото,
// затова нямат шев, нямат правилна мрежа и не заемат памет за текстури.
import * as THREE from 'three';
import { Geo, mix, shade, smooth, lerp, rnd, lin } from './models-geo.js';
import { gs } from './models-sculpt.js';
import { zmeycheDef, TINTS, W0, HEAD, EYAW, LOOK, ER, FOOT, DY, face, lip, nub } from './models-zmeyche.js';
const S = Math.sin, C = Math.cos, TAU = Math.PI * 2, B = zmeycheDef.ix, K = { skin: 0, eye: 1, horn: 2, web: 3, wet: 4, fur: 5 };
const hyp = Math.hypot, clamp01 = (x) => x < 0 ? 0 : x > 1 ? 1 : x;

// ---------- тяло: слети форми ----------
const NUBS = 10, SP = [[-1.36, 0.236, 0.045], [-1.22, 0.236, 0.066], [-1.06, 0.262, 0.098], [-0.82, 0.325, 0.150], [-0.60, 0.385, 0.240], [-0.38, 0.415, 0.345], [-0.12, 0.430, 0.385], [0.12, 0.490, 0.345], [0.29, 0.625, 0.262], [0.39, 0.795, 0.205], [0.45, 0.945, 0.185]];
const SW = [[[B.t3, 1]], [[B.t2, 0.5], [B.t3, 0.5]], [[B.t1, 0.5], [B.t2, 0.5]], [[B.t0, 0.5], [B.t1, 0.5]], [[B.body, 0.6], [B.t0, 0.4]], [[B.body, 1]], [[B.body, 0.85], [B.chest, 0.15]], [[B.body, 0.25], [B.chest, 0.75]], [[B.chest, 0.85], [B.neck, 0.15]], [[B.neck, 0.8], [B.head, 0.2]], [[B.neck, 0.25], [B.head, 0.75]]];
/** Точка по гърба за дял u: място, нормала и коя част от гръбнака е. */
function back(u) { const f = u * (SP.length - 1), i = Math.min(SP.length - 2, Math.floor(f)), k = f - i, a = SP[i], b = SP[i + 1], z = lerp(a[0], b[0], k), y = lerp(a[1], b[1], k), r = lerp(a[2], b[2], k), dz = b[0] - a[0], dy = b[1] - a[1], l = hyp(dz, dy), sn = (b[2] - a[2]) / l; let ny = dz / l * Math.sqrt(1 - sn * sn) - dy / l * sn, nz = -dy / l * Math.sqrt(1 - sn * sn) - dz / l * sn; const m = hyp(ny, nz); ny /= m; nz /= m; return { p: [0, y + ny * r, z + nz * r], n: [0, ny, nz], w: SW[k < 0.5 ? i : i + 1] }; }
const crest = Array.from({ length: NUBS }, (_, i) => { const u = lerp(0.12, 0.84, i / (NUBS - 1)); return { ...back(u), sz: 0.055 + 0.085 * S(Math.min(1, u * 1.05) * Math.PI) }; });
/** [ax,ay,az,r1, bx,by,bz,r2, слепване, крак?, тегла]: заоблен конус между две точки. */
const CON = [], ELL = [];
for (let i = 0; i < SP.length - 1; i++) { const a = SP[i], b = SP[i + 1]; CON.push([0, a[1], a[0], a[2], 0, b[1], b[0], b[2], 0.05, 0, SW[i], SW[i + 1]]); }
for (const n in FOOT) {
  const [x, z] = FOOT[n], s = Math.sign(x), rear = n[0] === 'R', bd = rear ? B.body : B.chest, U = B['u' + n], F = B['f' + n], m = [[bd, 0.5], [U, 0.5]], c = (a, r1, b, r2, k, w1, w2) => CON.push([...a, r1, ...b, r2, k, 1, w1, w2]);
  if (rear) { c([x * 0.86, 0.36, z + 0.02], 0.200, [x * 1.13, 0.235, z + 0.125], 0.118, 0.075, m, [[U, 1]]); c([x * 1.13, 0.235, z + 0.125], 0.114, [x * 1.02, 0.120, z - 0.055], 0.088, 0.045, [[U, 1]], [[U, 0.35], [F, 0.65]]); c([x * 1.02, 0.115, z - 0.055], 0.088, [x, 0.070, z + 0.05], 0.080, 0.04, [[F, 1]], [[F, 1]]); }
  else { c([x * 0.80, 0.440, z - 0.03], 0.170, [x * 1.10, 0.270, z - 0.055], 0.108, 0.075, m, [[U, 1]]); c([x * 1.10, 0.270, z - 0.055], 0.106, [x * 1.0, 0.115, z + 0.03], 0.086, 0.045, [[U, 1]], [[U, 0.3], [F, 0.7]]); }
  ELL.push([x, 0.060, z + 0.060, 0.118, 0.062, 0.125, 0.04, 1, [[F, 1]]]);
  for (let j = -1; j <= 1; j++) { const o = j * 0.42; ELL.push([x + S(o) * 0.150, 0.046, z + 0.062 + C(o) * 0.122, 0.050, 0.047, 0.066, 0.016, 1, [[F, 1]]]); }
  ELL.push([x + s * -0.105, 0.052, z + 0.045, 0.034, 0.034, 0.045, 0.02, 1, [[F, 1]]]); // палец отвътре
}
for (const c of crest) ELL.push([0, c.p[1] - c.n[1] * c.sz * 0.25, c.p[2] - c.n[2] * c.sz * 0.25, c.sz * 0.50, c.sz * 0.62, c.sz * 0.80, 0.05, 0, c.w]); // прешлен под всеки израстък
for (const s of [1, -1]) ELL.push([s * 0.17, 0.800, 0.10, 0.095, 0.085, 0.12, 0.07, 0, [[B.chest, 1]]]); // мускулът под крилото
const N0 = CON.length + ELL.length, D = new Float64Array(N0);
for (const c of CON) { const dx = c[4] - c[0], dy = c[5] - c[1], dz = c[6] - c[2]; c.push(dx, dy, dz, dx * dx + dy * dy + dz * dz); }
function field(x, y, z) {
  let d = 1e9, k = 0; for (const c of CON) { const px = x - c[0], py = y - c[1], pz = z - c[2], h = clamp01((px * c[12] + py * c[13] + pz * c[14]) / c[15]), q = hyp(px - c[12] * h, py - c[13] * h, pz - c[14] * h) - c[3] - (c[7] - c[3]) * h; D[k++] = q; const e = c[8], u = clamp01(0.5 + 0.5 * (d - q) / e); d = d + (q - d) * u - e * u * (1 - u); }
  for (const c of ELL) { const px = (x - c[0]) / c[3], py = (y - c[1]) / c[4], pz = (z - c[2]) / c[5], l = hyp(px, py, pz), g = hyp(px / c[3], py / c[4], pz / c[5]) || 1e-6, q = l * (l - 1) / g; D[k++] = q; const e = c[6], u = clamp01(0.5 + 0.5 * (d - q) / e); d = d + (q - d) * u - e * u * (1 - u); }
  return Math.max(d, 0.003 - y);
}
const grad = (x, y, z, e = 0.004) => { const a = field(x + e, y, z) - field(x - e, y, z), b = field(x, y + e, z) - field(x, y - e, z), c = field(x, y, z + e) - field(x, y, z - e), l = hyp(a, b, c) || 1; return [a / l, b / l, c / l]; };
/** Тегла за костите и колко е „крак“ (0..1). */
function weights(x, y, z) { field(x, y, z); const m = new Map(); let leg = 0, tot = 0, mn = 1e9; for (let k = 0; k < N0; k++) mn = Math.min(mn, D[k]); for (let k = 0; k < N0; k++) { const e = Math.exp((mn - D[k]) / 0.030); if (e < 0.02) continue; tot += e; const c = k < CON.length ? CON[k] : ELL[k - CON.length]; if (k < CON.length) { const h = clamp01(((x - c[0]) * c[12] + (y - c[1]) * c[13] + (z - c[2]) * c[14]) / c[15]); if (c[9]) leg += e; for (const [b, w] of c[10]) m.set(b, (m.get(b) || 0) + w * e * (1 - h)); for (const [b, w] of c[11]) m.set(b, (m.get(b) || 0) + w * e * h); } else { if (c[7]) leg += e; for (const [b, w] of c[8]) m.set(b, (m.get(b) || 0) + w * e); } } return [[...m].sort((a, b) => b[1] - a[1]).slice(0, 4), leg / tot]; }
/** Мрежа от полето: по един връх в клетка, притеглен до повърхността. */
function net(h) {
  const x0 = -0.56, y0 = -0.05, z0 = -1.44, nx = Math.ceil(1.12 / h) + 1, ny = Math.ceil(1.18 / h) + 1, nz = Math.ceil(2.12 / h) + 1, F = new Float32Array(nx * ny * nz).fill(9), id = new Int32Array(nx * ny * nz).fill(-1), V = [], I = [], at = (i, j, k) => (k * ny + j) * nx + i, ST = 3;
  for (let k = 0; k < nz; k += ST) for (let j = 0; j < ny; j += ST) for (let i = 0; i < nx; i += ST) { if (Math.abs(field(x0 + (i + 1) * h, y0 + (j + 1) * h, z0 + (k + 1) * h)) > h * ST * 1.6 + 0.03) { const v = field(x0 + (i + 1) * h, y0 + (j + 1) * h, z0 + (k + 1) * h); for (let c = k; c < Math.min(nz, k + ST); c++) for (let b = j; b < Math.min(ny, j + ST); b++) for (let a = i; a < Math.min(nx, i + ST); a++) F[at(a, b, c)] = v; continue; } for (let c = k; c < Math.min(nz, k + ST); c++) for (let b = j; b < Math.min(ny, j + ST); b++) for (let a = i; a < Math.min(nx, i + ST); a++) F[at(a, b, c)] = field(x0 + a * h, y0 + b * h, z0 + c * h); }
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0, sx = 0, sy = 0, sz = 0, n = 0; const f = (q) => F[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; for (let q = 0; q < 8; q++) if (f(q) < 0) m |= 1 << q; if (m === 0 || m === 255) continue;
    for (let q = 0; q < 8; q++) for (const b of [1, 2, 4]) { if (q & b) continue; const r = q | b; if ((m >> q & 1) === (m >> r & 1)) continue; const t = f(q) / (f(q) - f(r)); sx += (q & 1) + (b === 1 ? t : 0); sy += (q >> 1 & 1) + (b === 2 ? t : 0); sz += (q >> 2) + (b === 4 ? t : 0); n++; }
    let p = [x0 + (i + sx / n) * h, y0 + (j + sy / n) * h, z0 + (k + sz / n) * h]; for (let e = 0; e < 2; e++) { const g = grad(...p), d = field(...p); p = [p[0] - g[0] * d, p[1] - g[1] * d, p[2] - g[2] * d]; } id[at(i, j, k)] = V.length; V.push(p);
  }
  const q = (a, b, c, d, r) => r ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c);
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const a = F[at(i, j, k)] < 0;
    if (a !== F[at(i + 1, j, k)] < 0) q(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], a);
    if (a !== F[at(i, j + 1, k)] < 0) q(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], a);
    if (a !== F[at(i, j, k + 1)] < 0) q(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], a); }
  return { V, I };
}
/** Къде е пухът по корема и гърдите: 0..1. */
const belly = (p, n, leg) => smooth(0.10, 0.62, n[2] * 0.66 - n[1] * 0.75 - Math.abs(n[0]) * 0.18) * (1 - smooth(0.15, 0.6, leg)) * smooth(-0.62, -0.30, p[2]);
let nets = null; const bodyNets = () => nets || (nets = [0.0385, 0.080].map((h) => { const { V, I } = net(h); return { I, V: V.map((p) => { const n = grad(...p), [w, leg] = weights(...p); return { p, n, w, leg, f: belly(p, n, leg) }; }) }; }));

// ---------- глава ----------
const EC = (s) => { const e = W0['eye' + (s > 0 ? 'L' : 'R')]; return [e[0] - HEAD[0], e[1] - HEAD[1], e[2] - HEAD[2]]; }, OPEN = 1.12, RS = ER * 1.17;
/** Лицето с очници: кожата обгръща окото, клепачите излизат изпод нея. */
function skull(phi, el) {
  let p = face(phi, el); const a = Math.abs(phi), sg = Math.sign(phi) || 1; { const nm = gs(a, 0.17, 0.13) * gs(el, 0.02, 0.13); p[1] += 0.020 * nm; p[2] += 0.022 * nm; } p[2] -= 0.012 * gs(phi, 0, 0.05) * gs(el, -0.22, 0.20); // ноздрите и браздата под тях
  { const jl = gs(a, 1.75, 0.35) * gs(el, -0.38, 0.22); p[0] += sg * 0.022 * jl; p[1] -= 0.010 * jl; } // ъгълът на челюстта
  const s = sg, c = EC(s), l = hyp(...p), d = [p[0] / l, p[1] / l, p[2] / l], b = d[0] * c[0] + d[1] * c[1] + d[2] * c[2], q = b * b - (c[0] ** 2 + c[1] ** 2 + c[2] ** 2) + RS * RS; let r = l; { const m2 = q - RS * RS, miss = Math.sqrt(Math.max(0, -m2)); if (q > 0 && b > 0) { const t = b + Math.sqrt(q), e = 0.045, u = clamp01(0.5 + 0.5 * (t - r) / e); r = r + (t - r) * u + e * u * (1 - u); } else if (b > 0) r += 0.011 * Math.max(0, 1 - (miss - RS) / 0.045); }
  p = [d[0] * r, d[1] * r, d[2] * r]; const v = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], vl = hyp(...v), g = (v[0] * s * S(EYAW) + v[2] * C(EYAW)) / vl, inn = smooth(C(OPEN + 0.10), C(OPEN - 0.10), g) * (vl < RS * 1.5 ? 1 : 0); if (inn > 0) { const k = lerp(1, ER * 0.80 / vl, inn); p = [c[0] + v[0] * k, c[1] + v[1] * k, c[2] + v[2] * k]; }
  return p;
}
const near = (p, s) => { const c = EC(s); return hyp(p[0] - c[0], p[1] - c[1], p[2] - c[2]); };

export function buildZmeycheHD(tint = 0) {
  const G = new Geo(1), t = TINTS[tint] || TINTS[0], { c, d, b, a } = t, dk = mix(c, d, 0.70), pink = mix(c, '#f08a78', tint === 5 ? 0.22 : 0.55), rn = rnd(5), base = []; let [hx, hy, hz] = HEAD;
  const set = (kind, x = 0, y = 0) => { G.layer = kind; G.gloss = x; G.emi = y; G.uvs = 1; return G; };
  /** Окраска на гърба: тъмен гръб, неравни ивици и петна. */
  const coat = (x, y, z, up) => { let v = mix(mix(c, a, 0.10 * smooth(0.2, -0.5, up)), dk, 0.75 * smooth(0.30, 0.95, up)); const wob = 0.6 * S(x * 11 + z * 3) + 0.4 * S(y * 9 - z * 5), st = smooth(0.25, 0.85, S(z * 13.5 + wob)) * smooth(-0.15, 0.55, up); v = mix(v, d, 0.62 * st); const sp = smooth(0.62, 0.90, S(x * 21 + 2 * S(z * 9)) * S(z * 23 + 1.7 * S(y * 12)) * S(y * 19 + 1.1)); return mix(v, mix(a, c, 0.35), 0.55 * sp); };
  const [fine, wide] = bodyNets(), nail = (u) => mix('#5a3a24', '#fff1d8', u);
  // --- тялото ---
  { const v0 = G.p.length / 3; for (const q of fine.V) { const [x, y, z] = q.p, up = q.n[1], under = smooth(0.05, 0.45, q.n[2] * 0.55 - up * 0.80) * (1 - q.leg), sole = smooth(-0.75, -0.95, up) * smooth(0.05, 0.02, y); let v = coat(x, y, z, q.leg > 0.5 ? up * 0.6 + 0.10 : up); v = mix(v, shade(b, 1.05), Math.max(under, q.f)); v = mix(v, pink, sole); v = mix(v, dk, 0.35 * smooth(0.14, 0.03, y) * q.leg);
      const fold = q.leg * (gs(y, 0.165, 0.035) + gs(y, 0.34, 0.05) * 0.8) + (1 - q.leg) * gs(z, 0.36, 0.05) * smooth(0.3, -0.2, up) * 0.6, big = 0.25 + 0.75 * smooth(-0.1, 0.6, up) - 0.25 * smooth(-0.8, -1.3, z);
      set(K.skin, sole * 0.6 + under * 0.35, Math.min(1, fold)); const i = G.vert(x, y, z, big, (1 - 0.75 * under) * (1 - sole), v, q.w); G.n[i * 3] = q.n[0]; G.n[i * 3 + 1] = q.n[1]; G.n[i * 3 + 2] = q.n[2]; } for (const i of fine.I) G.i.push(i + v0); }
  // --- главата ---
  G.at(hx, hy, hz); const jw = (p) => smooth(1.45, 0.75, Math.abs(p)), nu = 60;
  const hue = (phi, el, p) => { const ap = Math.abs(phi); let v = coat(p[0], p[1] * 1.3, p[2] * 0.6 - 0.2, S(el)); v = mix(v, mix(c, a, 0.18), 0.65 * gs(phi, 0, 1.0) * gs(el, 0.1, 0.55)); v = mix(v, shade(b, 1.25), smooth(-0.16, -0.40, el - 0.12 * smooth(0.6, 1.2, ap)) * 0.95 * smooth(1.75, 1.35, ap)); v = mix(v, pink, 0.75 * gs(phi, 0, 0.30) * gs(el, -0.06, 0.17)); v = mix(v, mix(c, '#f0705a', tint === 5 ? 0.25 : 0.6), 0.62 * gs(ap, 1.05, 0.24) * gs(el, -0.27, 0.15)); const r = near(p, Math.sign(phi) || 1); return mix(v, shade(d, 0.55), 0.42 * smooth(RS * 1.12, RS * 0.99, r) * smooth(0.0, 0.10, p[2])); };
  const aux = (phi, el) => { const ap = Math.abs(phi); return [0.18 + 0.55 * smooth(0.5, 1.2, el) + 0.4 * smooth(1.7, 2.6, ap), 0.55 + 0.45 * smooth(0.45, 1.1, el) - 0.45 * gs(phi, 0, 0.30) * gs(el, -0.06, 0.2), 0.75 * gs(phi, 0, 0.35) * gs(el, -0.06, 0.2) + 0.5 * gs(ap, 1.05, 0.26) * gs(el, -0.27, 0.17), gs(ap, 1.38, 0.10) * gs(el, -0.08, 0.16)]; };
  const patch = (nv, f, wf, dark) => { const v0 = G.p.length / 3, i0 = G.i.length; for (let k = 0; k <= nv; k++) for (let j = 0; j <= nu; j++) { const phi = (j / nu - 0.5) * TAU, [el, pt] = f(phi, k / nv), m = aux(phi, el); set(K.skin, m[2], m[3]); G.vert(pt[0], pt[1], pt[2], m[0], m[1], mix(hue(phi, el, pt), shade(d, 0.30), dark(k / nv) * smooth(1.18, 1.0, Math.abs(phi))), wf ? wf(phi, k / nv) : B.head); } for (let k = 0; k < nv; k++) for (let j = 0; j < nu; j++) { const A = v0 + k * (nu + 1) + j; G.quad(A, A + nu + 1, A + nu + 2, A + 1); } G.finish(v0, i0); };
  const lipd = (phi, v, s) => 0.014 * gs(v, 0, 0.09) * jw(phi) * s;
  patch(27, (phi, v) => { const el = lerp(1.5707, lip(phi), v ** 0.92), p = skull(phi, el), k = 1 + lipd(phi, 1 - v, 1); return [el, [p[0] * k, p[1], p[2] * k]]; }, null, (v) => 0.9 * smooth(0.965, 1, v));
  patch(9, (phi, v) => { const el = lerp(lip(phi), -1.5707, v), p = skull(phi, el), k = 1 - 0.016 * jw(phi) * smooth(0, 0.1, v) + lipd(phi, v, 0.7) * 0.6; return [el, [p[0] * k, p[1] - 0.004 * jw(phi), p[2] * k]]; }, (phi, v) => { const w = jw(phi) * smooth(1, 0.55, v); return [[B.jaw, w], [B.head, 1 - w]]; }, (v) => 0.9 * smooth(0.06, 0, v));
  const mouth = (k, lift) => (u, v) => { const phi = (u - 0.5) * 2.7, q = face(phi, lip(phi)); return [q[0] * v * k, q[1] + lift * (1 - v), lerp(0.02, q[2] * k, v)]; }; G.bone(B.head); set(K.wet).sheet(16, 4, mouth(0.985, 0.05), { cf: (u, v) => mix('#2a070a', '#8e3a34', v) }); set(K.wet).sheet(16, 4, mouth(0.965, -0.055), { wf: (u, v) => [[B.jaw, v], [B.head, 1 - v]], cf: (u, v) => mix('#2a070a', '#a84a42', v) });
  { const m = face(0, lip(0)); G.col = lin('#d8747a'); G.bone(B.jaw); set(K.wet).ball([0, m[1] - 0.012, m[2] - 0.17], [0.105, 0.030, 0.150], { n: 16, h: 8, def: (e) => 1 - 0.12 * gs(e.x, 0, 0.12) * smooth(0, 0.6, e.y) }); }
  G.bone(B.head); for (const s of [1, -1]) { const p = skull(s * 0.34, lip(0.34) + 0.02); set(K.horn).loft([[0.024, 0.021, -0.008], [0.004, 0.019, -0.004], [-0.020, 0.013, -0.002], [-0.040, 0.006, -0.004], [-0.050, 0.001, -0.007]].map(([y, r, z], i) => ({ c: [p[0], p[1] + y, p[2] + z], r, col: mix('#ecd9b4', '#fffaf0', i / 3) })), { n: 9 }); }
  for (const s of [1, -1]) { const p = skull(s * 0.155, -0.02); G.col = lin(shade(d, 0.22)); set(K.wet).at(p[0], p[1], p[2], 0.25, s * 0.65, s * -0.6); G.ball([0, 0, -0.004], [0.013, 0.023, 0.009], { n: 12, h: 6 }); G.pop(); }
  for (const s of [1, -1]) { set(K.horn); nub(G, skull(s * 0.62, 1.06), [s * 0.40, 0.86, -0.46], 0.165, 0.060, mix(d, '#8a5a34', 0.5), '#fff6e0', 16); { const p = skull(s * 0.62, 1.05); collar(p, p, 0.060); }; }
  function collar(p, n, r) { const m = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...n).normalize()), v0 = G.p.length / 3, i0 = G.i.length, q = new THREE.Vector3(), w = 14; for (const [k, y, f] of [[2.1, -0.022, 0], [1.60, 0.004, 0.05], [1.30, 0.022, 0.2], [0.95, 0.024, 1]]) for (let j = 0; j <= w; j++) { const an = j / w * TAU, e = 1 + 0.07 * S(an * 5 + 1); q.set(S(an) * r * k * e, y, C(an) * r * k * e).applyQuaternion(m); set(K.skin, 0, 0.5 * f); G.vert(p[0] + q.x, p[1] + q.y, p[2] + q.z, 0.3, 0.8, mix(mix(c, dk, 0.15), d, 0.6 * f)); } for (let k = 0; k < 3; k++) for (let j = 0; j < w; j++) { const A = v0 + k * (w + 1) + j; G.quad(A, A + 1, A + w + 2, A + w + 1); } G.finish(v0, i0); }
  G.col = lin(a); for (const [e, l] of [[0.80, 0.060], [1.14, 0.082], [1.50, 0.098]]) { set(K.horn); nub(G, skull(0, e), [0, S(e), C(e) - 0.75], l, 0.044, mix(c, d, 0.35), mix(a, '#fff0c0', 0.35), 12); }
  G.pop();
  // --- очи ---
  for (const s of [1, -1]) { const n = s > 0 ? 'L' : 'R', at = W0['eye' + n]; G.bone(B['eye' + n]).at(at[0], at[1], at[2], 0, s * LOOK, 0); { const v0 = G.p.length / 3, k0 = G.i.length, R = 10, sg = 28; for (let k = 0; k <= R; k++) for (let j = 0; j <= sg; j++) { const an = j / sg * TAU, q = 1.95 * (k / R) ** 1.1, r = ER * (1 + 0.045 * smooth(1.05, 0.45, q)); set(K.eye, 0, 0); G.vert(S(q) * S(an) * r, S(q) * C(an) * r, C(q) * r, S(an) * q, C(an) * q, [1, 1, 1]); } for (let k = 0; k < R; k++) for (let j = 0; j < sg; j++) { const A = v0 + k * (sg + 1) + j; G.quad(A, A + 1, A + sg + 2, A + sg + 1); } G.finish(v0, k0); } G.pop();
    // клепачите лежат плътно под кожата на очницата; ръбът им е влажен
    G.at(at[0], at[1], at[2], 0, s * EYAW, 0); const lid = (bn, r, up, col, edge) => { G.bone(B[bn]).at(0, 0, 0, 0, 0, up < 0 ? Math.PI : 0); const v0 = G.p.length / 3, i0 = G.i.length, h = 8, m = 22; for (let k = 0; k <= h; k++) for (let j = 0; j <= m; j++) { const th = 1.52 * k / h, ph = j / m * TAU, y = C(th), cr = gs(y, 0.34, 0.07), rr = r * (1 - 0.020 * cr + 0.030 * gs(y, 0.14, 0.09)); set(K.skin, 0.15, 0.8 * cr); G.vert(S(th) * S(ph) * rr, y * rr, S(th) * C(ph) * rr, 0.05, 0.6 * smooth(0.10, 0.35, y), mix(mix(col, dk, 0.55 * cr), edge, smooth(0.17, 0.06, y))); } for (let k = 0; k < h; k++) for (let j = 0; j < m; j++) { const A = v0 + k * (m + 1) + j; G.quad(A, A + m + 1, A + m + 2, A + 1); } G.finish(v0, i0); G.col = lin(mix(edge, '#c0605a', 0.25)); set(K.wet).torus([0, r * 0.052, 0], r * 0.998, 0.0068, { n: 26, m: 5 }); G.pop(); };
    lid('lu' + n, ER * 1.085, 1, mix(c, dk, 0.25), shade(d, 0.40)); lid('ld' + n, ER * 1.070, -1, mix(c, b, 0.35), shade(d, 0.5));
    // мекият ръб на очницата
    { const v0 = G.p.length / 3, i0 = G.i.length, m = 32, Q = [[OPEN + 0.62, -0.012, 0], [OPEN + 0.42, 0.000, 0], [OPEN + 0.24, 0.007, 0], [OPEN + 0.10, 0.011, 0.15], [OPEN, 0.008, 0.45], [OPEN - 0.055, -0.004, 0.85], [OPEN - 0.05, -0.022, 1]]; G.bone(B.head); for (const [th, up, dkn] of Q) for (let j = 0; j <= m; j++) { const ph = j / m * TAU, top = Math.max(0, C(ph)), T = th - 0.10 * top * (th < OPEN + 0.3 ? 1 : 0), r = RS + up + 0.012 * top * gs(th, OPEN + 0.12, 0.16), x = S(T) * S(ph) * r, y = S(T) * C(ph) * r, z = C(T) * r; set(K.skin, 0.12, 0.7 * gs(th, OPEN + 0.24, 0.06)); const gx = x * C(s * EYAW) + z * S(s * EYAW) + at[0] - hx, gz = -x * S(s * EYAW) + z * C(s * EYAW) + at[2] - hz, gy = y + at[1] - hy, phi = Math.atan2(gx, gz), el = Math.asin(Math.max(-1, Math.min(1, gy / hyp(gx, gy, gz)))); G.vert(x, y, z, aux(phi, el)[0], 0.75 * (1 - dkn), mix(hue(phi, el, [gx, gy, gz]), shade(d, 0.38), dkn * 0.85)); } for (let k = 0; k < Q.length - 1; k++) for (let j = 0; j < m; j++) { const A = v0 + k * (m + 1) + j; G.quad(A, A + m + 1, A + m + 2, A + 1); } G.finish(v0, i0); }
    G.pop(); }
  // --- уши: тънка ципа с неравен ръб и ребра с дебелина ---
  for (const s of [1, -1]) { const n = s > 0 ? 'L' : 'R', e = W0['ear' + n], tip = (u, l) => { const an = lerp(-0.62, 0.72, u); return [e[0] + s * l * (0.86 + 0.06 * C(an)), e[1] + S(an) * l + 0.10 * l, e[2] - C(an) * l * 0.42 - 0.12 * l]; }, len = (u) => 0.31 + 0.13 * S(u * Math.PI) - 0.040 * Math.abs(S(u * TAU * 1.5)) + 0.007 * S(u * 47 + s) + 0.005 * S(u * 83), wf = (v) => { const k = smooth(0, 0.28, v); return [[B['ear' + n], k], [B.head, 1 - k]]; }, at = (u, l, v) => { const p = tip(u, l); p[2] += 0.055 * S(v * 3) * S(u * Math.PI) + 0.012 * S(u * TAU * 1.5) ** 2 * v; return p; };
    set(K.web, 1).sheet(20, 6, (u, v) => at(u, lerp(-0.05, len(u), v), v), { wf: (u, v) => wf(v), cf: (u, v) => mix(mix(pink, c, 0.45), a, smooth(0.10, 0.80, v)), back: null }); const Q = [0, 0.2, 0.42, 0.66, 0.86, 1]; for (const u of [0.02, 0.36, 0.68, 0.98]) { set(K.skin, 0.2, 0.15); G.uvs = 0.3; G.tube(Q.map((k) => at(u, lerp(-0.04, len(u) + 0.018, k), k)), Q.map((k, i) => lerp(0.034, 0.006, k ** 0.8) * (i === 2 || i === 4 ? 1.12 : 1)), { n: 8, ws: Q.map(wf), cols: Q.map((k) => mix(mix(c, dk, 0.4), a, 0.75 * k)) }); } }
  // --- гребен ---
  for (const q of crest) { G.bone(q.w); set(K.horn); nub(G, q.p, [0, q.n[1] - 0.12, q.n[2] - 0.55], q.sz * 1.12, q.sz * 0.50, mix(c, d, 0.40), mix(a, '#fff0c0', 0.30), 12); }
  // --- пламъчето на опашката ---
  { const R = [[0.232, -1.34, 0.044], [0.240, -1.38, 0.050], [0.246, -1.42, 0.062], [0.290, -1.51, 0.098], [0.375, -1.565, 0.094], [0.465, -1.565, 0.060], [0.545, -1.53, 0.026], [0.590, -1.50, 0.003]]; G.bone(B.t3); set(K.web, 0.55).loft(R.map(([y, z, r], k) => ({ c: [0, y, z], rx: r * 0.80, rz: r, col: mix(mix(c, a, smooth(0.05, 0.4, k / 7)), '#fff0b8', 0.75 * smooth(0.55, 1, k / 7)), m: (an) => 1 + 0.12 * C(an * 3) * S(k / 7 * Math.PI) })), { n: 20, front: [1, 0, 0], cap0: true, uv: [2, 1] }); }
  // --- нокти ---
  for (const n in FOOT) { const [x, z] = FOOT[n]; G.bone(B['f' + n]); for (let j = -1; j <= 1; j++) { const o = j * 0.42; set(K.horn); nub(G, [x + S(o) * 0.172, 0.050, z + 0.062 + C(o) * 0.170], [S(o), -0.18, C(o)], 0.056, 0.0205, nail(0.1), nail(1), 9); } }
  // --- крилца ---
  for (const s of [1, -1]) { const n = s > 0 ? 'L' : 'R', A = W0['wa' + n], E = W0['wb' + n], wa = B['wa' + n], wb = B['wb' + n], M = (p, r, u) => [0, 1, 2].map((j) => lerp(p[j], r[j], u)), tips = [[E[0] + s * 0.36, E[1] + 0.20, E[2] - 0.14], [E[0] + s * 0.33, E[1] - 0.06, E[2] - 0.26], [E[0] + s * 0.14, E[1] - 0.22, E[2] - 0.32], [A[0] + s * 0.02, A[1] - 0.14, A[2] - 0.36]], from = [E, E, E, A], mid = M(A, E, 0.5);
    set(K.skin, 0, 0.2); G.uvs = 0.3; G.tube([M(A, E, -0.25), A, M(A, E, 0.22), M(A, E, 0.5), M(A, E, 0.8), E, M(E, tips[0], 0.08)], [0.066, 0.070, 0.062, 0.045, 0.043, 0.050, 0.036], { n: 12, ws: [B.chest, [[B.chest, 0.4], [wa, 0.6]], wa, wa, wa, [[wa, 0.5], [wb, 0.5]], wb], cols: [dk, dk, c, dk, c, dk, dk] }); G.bone(wb); set(K.horn); nub(G, E, [s * 0.1, 0.8, 0.5], 0.085, 0.024, nail(0), nail(1), 9);
    const fin = (k, v) => { const p = M(from[k], tips[k], v); p[1] += 0.055 * S(v * Math.PI); return p; }, fw = (k) => k === 3 ? [[wa, 0.75], [B.chest, 0.25]] : k === 2 ? [[wb, 0.8], [wa, 0.2]] : [[wb, 1]], V = [0, 0.22, 0.45, 0.72, 1];
    for (let k = 0; k < 3; k++) { set(K.skin, 0.1, 0.1); G.uvs = 0.2; G.tube(V.map((v) => fin(k, v)), [0.036, 0.026, 0.026, 0.017, 0.005], { n: 8, ws: V.map(() => fw(k)), cols: V.map((v) => mix(dk, c, v)) }); }
    for (let k = 0; k < 3; k++) set(K.web, 1).sheet(7, 6, (u, v) => { const p = M(fin(k, v), fin(k + 1, v), u), e = S(u * Math.PI), q = M(p, [mid[0], A[1], A[2]], 0.17 * e * v * v + 0.018 * S(u * 31 + k * 2) * e * v ** 6); q[1] -= 0.030 * e * S(v * 2.6); return q; }, { wf: (u) => { const m = new Map(); for (const [w, e] of [[fw(k), 1 - u], [fw(k + 1), u]]) for (const [i, f] of w) m.set(i, (m.get(i) || 0) + f * e); return [...m]; }, cf: (u, v) => mix(mix(dk, c, 0.5), a, smooth(0.05, 0.75, v)), back: mix(a, c, 0.25) }); }
  const solid = G.p.length / 3; for (let i = 0; i < solid * 3; i++) base.push(G.p[i]);
  // --- козина: тънки пластове върху корема, темето и зад ушите ---
  const fur = (P, I, len, comb, layers, colf) => { for (let l = 1; l <= layers; l++) { const h = l / layers, v0 = G.p.length / 3; for (const q of P) { const L = len * q.f * (0.8 + 0.2 * S(q.p[0] * 23) * S(q.p[1] * 19 + q.p[2] * 13)), g = comb(q), dn = g[0] * q.n[0] + g[1] * q.n[1] + g[2] * q.n[2], e = h * h * 0.75; set(K.fur, 0, 0); const i = G.vert(...[0, 1, 2].map((j) => q.p[j] + q.n[j] * L * (h - e * 0.35) + (g[j] - q.n[j] * dn) * L * e), h, q.f, colf(q, h), q.w); for (let j = 0; j < 3; j++) { G.n[i * 3 + j] = q.n[j]; base.push(q.p[j]); } } for (const i of I) G.i.push(i + v0); } };
  { const keep = [], ix = new Map(), I = []; for (let k = 0; k < wide.I.length; k += 3) { const T = [wide.I[k], wide.I[k + 1], wide.I[k + 2]]; if (Math.max(...T.map((v) => wide.V[v].f)) < 0.12) continue; for (const v of T) { if (!ix.has(v)) { ix.set(v, keep.length); keep.push(wide.V[v]); } I.push(ix.get(v)); } } fur(keep, I, 0.110, (q) => [0.15 * Math.sign(q.p[0]) * smooth(0, 0.1, Math.abs(q.p[0])), -1, -0.45 + 0.5 * smooth(0.45, 0.2, q.p[1])], 11, () => shade(b, 1.35)); }
  const tuft = (phi0, el0, rp, re, len, comb, col) => { const P = [], I = [], m = 5, pos = (p, e) => skull(p, e).map((v, i) => v + HEAD[i]); for (let k = 0; k <= m; k++) for (let j = 0; j <= m; j++) { const u = j / m * 2 - 1, v = k / m * 2 - 1, p = phi0 + u * rp, e = el0 + v * re, o = pos(p, e), x = pos(p + 0.03, e), y = pos(p, e + 0.03), A = [x[0] - o[0], x[1] - o[1], x[2] - o[2]], Q = [y[0] - o[0], y[1] - o[1], y[2] - o[2]], n = G.nrm(A[1] * Q[2] - A[2] * Q[1], A[2] * Q[0] - A[0] * Q[2], A[0] * Q[1] - A[1] * Q[0]); P.push({ p: o, n, f: smooth(1.0, 0.25, hyp(u, v)), w: [[B.head, 1]] }); if (j < m && k < m) { const i = k * (m + 1) + j; I.push(i, i + 1, i + m + 2, i, i + m + 2, i + m + 1); } } fur(P, I, len, () => comb, 9, (q, h) => mix(col, shade(b, 1.1), 0.75 * h)); };
  tuft(Math.PI, 1.02, 0.95, 0.42, 0.15, [0, 0.15, -1], mix(c, a, 0.4)); for (const s of [1, -1]) tuft(s * 1.92, 0.28, 0.34, 0.42, 0.105, [s * 0.5, -0.5, -0.7], mix(c, b, 0.35));
  void rn; const g = G.build(), n16 = new Int16Array(G.n.length); for (let i = 0; i < n16.length; i++) n16[i] = Math.round(Math.max(-1, Math.min(1, G.n[i])) * 32767); g.setAttribute('normal', new THREE.BufferAttribute(n16, 3, true)); g.setAttribute('aBase', new THREE.BufferAttribute(new Float32Array(base), 3)); return g;
}

// ---------- материал ----------
const VERT = /* glsl */`attribute vec4 aMat; attribute vec3 aBase; varying vec3 vB; varying vec2 vQ; varying vec4 vM; varying float vAlpha;\n`;
const FRAG = /* glsl */`varying vec3 vB; varying vec2 vQ; varying vec4 vM; varying float vAlpha; uniform vec3 uI0, uI1; uniform float uSnow;
vec3 h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i).x, h3(i + vec3(1,0,0)).x, f.x), mix(h3(i + vec3(0,1,0)).x, h3(i + vec3(1,1,0)).x, f.x), f.y), mix(mix(h3(i + vec3(0,0,1)).x, h3(i + vec3(1,0,1)).x, f.x), mix(h3(i + vec3(0,1,1)).x, h3(i + vec3(1,1,1)).x, f.x), f.y), f.z); }
/* клетки: най-близкото и второто семе; x,y разстоянията, z номерът на люспата */
vec3 cells(vec3 p, out vec3 a, out vec3 b){ vec3 i0 = floor(p - .5); float d1 = 9., d2 = 9., id = 0.; a = b = vec3(0.); for (int k = 0; k < 8; k++) { vec3 c = i0 + vec3(k & 1, k >> 1 & 1, k >> 2), r = h3(c + 7.), q = c + .5 + (r - .5) * .74 - p; float d = dot(q, q); if (d < d1) { d2 = d1; b = a; d1 = d; a = q; id = r.x; } else if (d < d2) { d2 = d; b = q; } } return vec3(sqrt(d1), sqrt(d2), id); }
/* една големина люспи: височина, наклон (в мерките на модела), номер */
vec4 plate(vec3 p, float s, out float id){ vec3 a, b, c = cells(p / s, a, b); id = c.z; float e = c.y - c.x, k = smoothstep(.02, .34, e), dk = e > .02 && e < .34 ? 6. * ((e - .02) / .32) * (1. - (e - .02) / .32) / .32 : 0.; vec3 g = (a / max(c.x, .05) - b / max(c.y, .05)) * dk + a * .9; return vec4(k * .72 + .28 * (1. - c.x), g * (.72 * s) / s); }
vec3 bumpN(vec3 N, vec3 g){ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), bx = dFdx(vB), by = dFdy(vB); float k = length(sx) / max(length(bx), 1e-7); vec3 r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1); return normalize(abs(det) * N - sign(det) * k * (dot(g, bx) * r1 + dot(g, by) * r2)); }
vec3 bumpH(vec3 N, float h){ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1); return normalize(abs(det) * N - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); }
vec3 skyAt(vec3 r, float w){ vec3 o = vec3(.2);
#if NUM_HEMI_LIGHTS > 0
 float u = dot(r, hemisphereLights[0].direction); vec3 s = hemisphereLights[0].skyColor, g = hemisphereLights[0].groundColor; o = mix(g * .30, s * .75, smoothstep(-w, w, u)) + s * .9 * exp(-u * u * 18.);
#endif
 return o; }
`;
const COLOR = /* glsl */`
 int kd = int(vM.x + .5); vec3 V0 = normalize(vViewPosition); float zThin = 0., zAo = vM.w, zGloss = .62, zSpec = 1., zFur = 0., zRim = 1.; vec3 zGrad = vec3(0.), zAdd = vec3(0.); float zH = 0.; vec2 zq = vec2(0.);
 if (vAlpha < .98 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > vAlpha) discard;
 if (kd == 0) { vec3 fp = fwidth(vB); float px = max(fp.x, max(fp.y, fp.z)); vec3 P = vB * vec3(1., 1.08, .86) + .010 * (vec3(n3(vB * 14.), n3(vB * 14. + 9.), n3(vB * 14. + 21.)) - .5); float w = smoothstep(.34, .66, vQ.x + .30 * (n3(vB * 9.) - .5)), i1 = .5, i2 = .5; vec4 a = vec4(.7, vec3(0.)), b = a; if (w < .99) a = mix(a, plate(P, .0265, i1), 1. - smoothstep(.007, .015, px)); if (w > .01) b = mix(b, plate(P, .054, i2), 1. - smoothstep(.014, .030, px));
  vec4 s = mix(a, b, w); float id = mix(i1, i2, step(.5, w)), dp = vQ.y; float pore = n3(vB * 210.); zGrad = s.yzw * mix(.13, .20, w) * dp; vec3 C0 = diffuseColor.rgb; C0 *= mix(1., mix(.58, 1.08, smoothstep(.08, .80, s.x)), dp * .85); C0 *= 1. + (id - .5) * .34 * dp; C0 = mix(C0, C0 * vec3(1.18, 1.06, .72), step(.80, id) * dp * .7); C0 = mix(C0, C0 * vec3(.70, .62, .80), step(id, .14) * dp * .6);
  float lum = n3(vB * 5.) * .6 + n3(vB * 17.) * .4; C0 *= .86 + .28 * lum; float f1 = vB.y * 150. + 5. * n3(vB * 22.), fo = sin(f1); if (vM.z > .02) { C0 *= 1. - .34 * vM.z * smoothstep(.2, 1., -fo); zGrad += vec3(0., 1., 0.) * cos(f1) * .32 * vM.z * (1. - smoothstep(.006, .014, px)); }
  diffuseColor.rgb = C0; zGloss = mix(.60, .43, smoothstep(.4, 1., s.x) * dp) + .10 * (pore - .5); zAo *= mix(1., .55 + .45 * smoothstep(0., .6, s.x), dp); zThin = vM.y * .30; if (uSnow > .5) { vec3 st = floor(vB * 95.); float gk = h3(st).x; zAdd = vec3(.75, .92, 1.) * step(.972, gk) * pow(saturate(1. - abs(fract(gk * 977. + dot(V0, vec3(2.1, 3.7, 2.9))) - .5) * 5.), 3.) * (1. - smoothstep(.006, .014, px)); } }
 else if (kd == 1) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec2 ux = dFdx(vQ), uy = dFdy(vQ); float dt0 = ux.x * uy.y - uy.x * ux.y; vec3 T = normalize((sx * uy.y - sy * ux.y) * sign(dt0)), Bt = normalize((sy * ux.x - sx * uy.x) * sign(dt0)); float nv = max(dot(normalize(vNormal), V0), .42); vec2 par = vec2(dot(T, V0), dot(Bt, V0)) / nv * .20; float r0 = length(vQ); vec2 q = vQ - par * smoothstep(1.08, .85, r0); zq = vQ; float r = length(q); vec2 dr = q / max(r, 1e-4);
  float fib = n3(vec3(dr * 9., r * 1.6)) * .55 + n3(vec3(dr * 24., r * 2.6 + 4.)) * .45, fine = n3(vec3(dr * 46., r * 5.)); float cr = smoothstep(.60, .66, r + .10 * (fib - .5)); // нишки и вълнист пръстен около зеницата
  float lower = smoothstep(.75, -.85, q.y); vec3 ir = mix(uI0, uI1, clamp(lower * .85 + .10, 0., 1.)); ir = mix(ir * vec3(1.25, .85, .55), ir, cr); ir *= .50 + 1.0 * fib; ir += uI1 * .55 * pow(fine, 3.) * smoothstep(1., .7, r); ir *= mix(1., .30, smoothstep(.80, 1.02, r)); float crypt = smoothstep(.66, .80, n3(vec3(dr * 6. + 3., r * 6.))); ir *= 1. - .45 * crypt;
  float pr = r / (1. + .15 * dr.y * dr.y); vec3 col = mix(vec3(.004, .003, .003), ir, smoothstep(.47, .535, pr)); vec3 scl = mix(vec3(.80, .70, .56), vec3(.45, .20, .14), smoothstep(1.25, 1.75, r0)); scl *= 1. - .25 * smoothstep(.55, .75, n3(vec3(vQ * 9., 2.))); col = mix(col, scl, smoothstep(1.04, 1.12, r0)); col = mix(col, vec3(.012, .006, .004), smoothstep(.93, 1.0, r0) * (1. - smoothstep(1.06, 1.16, r0)) * .92); // тъмният пръстен на ириса
  col *= mix(1., .22, smoothstep(.20, .98, vQ.y + .10 * abs(vQ.x))); zAdd = ir * .16 * smoothstep(.50, .56, pr) * smoothstep(1., .8, r) * (.3 + 1.2 * lower); diffuseColor.rgb = col; zGloss = .09; zRim = .15; zAo = 1.; }
 else if (kd == 2) { float v = vQ.y, wv = v * 24. + 1.6 * n3(vB * 30.), ring = sin(wv); float k = (1. - smoothstep(.55, .95, v)) * smoothstep(.02, .12, v); zH = ring * .0011 * k; diffuseColor.rgb *= 1. - .20 * k * smoothstep(.1, -.9, ring); diffuseColor.rgb *= .85 + .30 * n3(vec3(vQ.x * 40., v * 3., 1.)); diffuseColor.rgb *= mix(.55, 1., smoothstep(.0, .22, v)); zGloss = .34; zThin = smoothstep(.35, 1., v) * .55; }
 else if (kd == 3) { vec2 q = vQ * vec2(5., 3.); vec3 a, b; vec3 p1 = vec3(vQ.x * 9. + .9 * n3(vB * 9.), vQ.y * 3.2, vB.x * .5), p2 = vec3(vQ.x * 22., vQ.y * 9., 3.) + n3(vB * 30.); vec3 c = cells(p1, a, b); float e1 = 1. - smoothstep(.015, .09, c.y - c.x); c = cells(p2, a, b); float e2 = 1. - smoothstep(.02, .12, c.y - c.x), ve = max(e1 * .85, e2 * .42) * (1. - .55 * vQ.y); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.50, .20, .17), ve * .8); diffuseColor.rgb *= .85 + .3 * n3(vB * 26.); zH = ve * .0014; zThin = vM.y * (1. - .75 * ve) * mix(.55, 1., vQ.y); zGloss = .48; }
 else if (kd == 4) { zGloss = .20; zRim = .3; }
 else { vec3 P = aB0(); vec3 a, b; vec3 fp = fwidth(P); float px = max(fp.x, max(fp.y, fp.z)); vec3 c = cells(P / .0125, a, b); float far = smoothstep(.0042, .0085, px), h = vQ.x, cl = n3(P * 26.); float top = (.50 + .50 * c.z) * (.70 + .30 * cl); if (h > mix(top, .74, far) || vQ.y < .10 + .22 * c.z) discard; if (c.x > mix(.62 * (1. - .80 * h / top), 2., far)) discard; zFur = 1.; diffuseColor.rgb *= mix(.80, 1.10, h) * (.86 + .28 * c.z) * (.85 + .30 * cl); zAo = mix(.62, 1., h) * mix(1., zAo, .4); zGloss = .82; zRim = 1.2; if (uSnow > .5) zAdd = vec3(.9, .97, 1.) * step(.985, c.z) * step(.55, h) * .5 * step(.75, fract(c.z * 91. + dot(V0, vec3(3., 5., 7.)))); }
`;
const LIGHT = /* glsl */`
 { float fr = pow(1. - saturate(dot(normal, V0)), 3.); vec3 amb = skyAt(normal, .8); reflectedLight.indirectDiffuse *= zAo; reflectedLight.directDiffuse *= mix(1., zAo, .45); reflectedLight.directSpecular *= mix(1., zAo, .6);
  vec3 tr = vec3(0.);
  #if NUM_DIR_LIGHTS > 0
   { vec3 L = directionalLights[0].direction, lc = directionalLights[0].color; float nl = dot(normal, L); tr += lc * (saturate(-nl) * .55 + pow(saturate(dot(V0, -L)), 3.) * .8) * zThin; if (kd == 0 || kd == 5) totalEmissiveRadiance += diffuseColor.rgb * lc * vec3(.060, .024, .014) * smoothstep(-.5, .1, nl) * (1. - smoothstep(.1, .7, nl)) * zAo;
     if (zFur > .5) { float s = pow(saturate(dot(normalize(L + V0), normal)), 5.); totalEmissiveRadiance += diffuseColor.rgb * lc * .05 * s * zAo; } }
  #endif
  #if NUM_POINT_LIGHTS > 0
   for (int i = 0; i < NUM_POINT_LIGHTS; i++) { vec3 lv = pointLights[i].position + vViewPosition; float l = length(lv); lv /= l; tr += pointLights[i].color * getDistanceAttenuation(l, pointLights[i].distance, pointLights[i].decay) * (saturate(-dot(normal, lv)) * .6 + pow(saturate(dot(V0, -lv)), 3.)) * zThin; }
  #endif
  vec3 sat = diffuseColor.rgb * mix(vec3(1.), vec3(1.35, .72, .42), .55); totalEmissiveRadiance += sat * tr * .42 + zAdd;
  totalEmissiveRadiance += amb * fr * zRim * (.10 + .16 * diffuseColor.rgb) * (.4 + .6 * zAo);
  vec3 rr = reflect(-V0, normal); float f5 = pow(1. - saturate(dot(normal, V0)), 5.);
  if (kd == 1) { vec3 e = skyAt(rr, .06); totalEmissiveRadiance += e * (.05 + .75 * f5); vec2 w = (zq - vec2(-.33, .38)) * mat2(.96, .28, -.28, .96); float g1 = 1. - smoothstep(.80, 1.0, length(w / vec2(.21, .26))), g2 = 1. - smoothstep(.75, 1.05, length((zq - vec2(.34, -.36)) / .105)), g3 = exp(-pow((length(zq) - .78) * 9., 2.)) * smoothstep(.25, .9, dot(normalize(zq + 1e-4), vec2(.55, -.83))); float lum = clamp(dot(amb, vec3(.5)) + .35, .45, 1.15); totalEmissiveRadiance += vec3(1., .985, .95) * (g1 * .95 + g2 * .55) * lum + uI1 * g3 * .30 * lum; }
  else totalEmissiveRadiance += skyAt(rr, .12 + zGloss) * (.035 + .40 * f5) * (1. - zGloss) * zAo * (kd == 4 ? 1.6 : 1.);
 }
`;
const mats = new Map();
/** Материалът е един на цвят; костите и прозрачността идват от същата текстура като при другите тела. */
export function zmeycheMaterial(tint = 0) {
  let m = mats.get(tint); if (m) return m; const t = TINTS[tint] || TINTS[0]; m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uI0: { value: new THREE.Vector3(...lin(t.i[0])) }, uI1: { value: new THREE.Vector3(...lin(t.i[1])) }, uSnow: { value: tint === 5 ? 1 : 0 } });
    s.vertexShader = VERT + s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>\n vColor.rgb *= vColor.rgb; vB = aBase; vQ = uv; vM = vec4(aMat.x, aMat.y / 255., aMat.z / 255., vColor.a); vColor.a = 1.; vAlpha = texelFetch(boneTexture, ivec2(2, 0), 0).x;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n#define aB0() vB').replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + FRAG).replace('#include <color_fragment>', '#include <color_fragment>\n' + COLOR).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(zGloss, .06, 1.);').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (kd == 0) normal = bumpN(normal, zGrad); else if (kd == 2 || kd == 3) normal = bumpH(normal, zH);').replace('#include <aomap_fragment>', LIGHT);
  };
  m.customProgramCacheKey = () => 'zmeyche-hd'; mats.set(tint, m); return m;
}
