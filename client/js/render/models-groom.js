// Сресване: истински кичури, които тръгват от линията на косата, следват черепа, тежат надолу и лягат по раменете. Стилът е само посока, дължина и къдрене.
import { lin, shade, smooth, lerp, rnd } from './models-geo.js';
import { L } from './models-mat.js';

/** Линията на косата: ъгъл от темето според посоката (0 = чело, π = тил). */
const LINE = [[0, 0.93], [0.35, 0.96], [0.62, 0.98], [0.88, 1.14], [1.10, 1.42], [1.28, 1.62], [1.42, 1.50], [1.62, 1.44], [1.90, 1.72], [2.25, 2.02], [3.15, 2.16]];
export function hairline(ph, back = 0, low = 0) { const a = Math.min(3.1415, Math.abs(ph)); let i = 1; while (i < LINE.length - 1 && LINE[i][0] < a) i++; const p = LINE[i - 1], q = LINE[i]; return lerp(p[1], q[1], smooth(0, 1, (a - p[0]) / (q[0] - p[0]))) - back * smooth(1.0, 0.2, a) * (0.5 + smooth(0.15, 0.55, a)) + low * smooth(1.0, 0.3, a); }

/** Прически по номера от models-look.js. len(ph,th) метри; to(p) накъде тегли гребенът; g тежест; lift обем; curl, wave къдри; zone къде има коса. */
const part = (x0) => (p, r) => { const s = r.x < x0 ? -1 : 1; return [s * 1.0, -0.25, r.z > 0.02 ? -0.12 : -0.35]; };
const back = (p, r) => [0.15 * Math.sign(r.x), 0.02, -1], down = () => [0, -1, 0], at = (x, y, z) => (p, r, c) => [c[0] + x - p[0], c[1] + y - p[1], c[2] + z - p[2]];
const M = {
  0: { len: (ph, th) => 0.030 + 0.030 * smooth(1.5, 0.4, th), to: (p, r) => [0.35 * Math.sign(r.x + 0.02), -0.2, r.z > 0 ? 0.55 : -0.5], g: 0.25, lift: 0.55, cap: 0.007, n: 1.25 },
  1: { len: () => 0.38, to: part(0.012), g: 1.1, lift: 0.35, cap: 0.007, n: 1.15, wave: 0.6 },
  2: { gather: [0, -0.030, -0.108], cap: 0.006, n: 0.9 },
  3: { gather: 'sides', cap: 0.006, n: 0.9 },
  5: { len: (ph, th) => 0.20 + 0.05 * Math.sin(ph * 7), to: (p, r, c, i) => [Math.sign(r.x) * 0.9 + Math.sin(i * 2.4) * 0.8, -0.1, r.z > 0 ? 0.25 + Math.cos(i * 1.7) * 0.5 : -0.4], g: 0.75, lift: 0.95, cap: 0.012, n: 1.25, wave: 1.4 },
  6: { len: (ph, th) => 0.10 + 0.07 * smooth(1.4, 0.4, th), to: back, g: 0.45, lift: 0.25, cap: 0.008, n: 1.1 },
  7: { len: (ph, th) => Math.max(0.03, 0.150 - 0.075 * Math.max(0, th - 0.2)), to: (p, r) => [r.x * 12, -0.35, r.z * 12], g: 0.9, lift: 0.25, cap: 0.008, n: 1.15, band: 1.36 },
  8: { len: (ph, th, x) => 0.075 + 0.02 * smooth(0.02, 0, Math.abs(x)), to: (p, r) => [0, 1, r.z > 0.03 ? 0.25 : -0.45], g: 0.0, lift: 1.7, cap: 0.005, n: 1.0, strip: 0.030 },
  9: { len: (ph, th, x) => (x < -0.025 ? 0.10 : 0.30), to: part(-0.030), g: 1.05, lift: 0.5, cap: 0.008, n: 1.2, wave: 0.8 },
  10: { gather: [0, 0.112, -0.052], cap: 0.006, n: 0.7, half: 1.28, len: () => 0.30, to: down, g: 1.1, lift: 0.3, wave: 0.6 },
  11: { len: (ph, th) => 0.10 + 0.03 * smooth(1.4, 0.4, th), to: (p, r) => [r.x * 9, -0.05, r.z * 7], g: 0.35, lift: 0.9, cap: 0.016, n: 1.45, curl: 1 },
};
const F = {
  0: { gather: [0, -0.014, -0.112], cap: 0.008, n: 0.95, loose: 2 },
  1: { len: () => 0.50, to: part(0), g: 1.1, lift: 0.5, cap: 0.009, n: 1.25, wave: 1, fore: 1 },
  2: { gather: [0, -0.030, -0.108], cap: 0.008, n: 0.95, loose: 2 },
  3: { gather: 'sides', cap: 0.008, n: 0.95 },
  4: { gather: [0, -0.05, -0.105], cap: 0.008, n: 0.95 },
  5: { len: (ph) => 0.44 + 0.05 * Math.sin(ph * 9), to: (p, r, c, i) => [Math.sign(r.x + 0.015) * 0.9 + Math.sin(i * 2.4) * 0.5, -0.15, r.z > 0 ? -0.05 + Math.cos(i * 1.7) * 0.2 : -0.35], g: 0.85, lift: 1.05, cap: 0.014, n: 1.35, wave: 1.9, fore: 1 },
  6: { len: () => 0.185, to: part(0.022), g: 1.05, lift: 0.6, cap: 0.010, n: 1.25, wave: 0.25 },
  7: { len: (ph, th, x, z) => (z > 0.062 && Math.abs(x) < 0.050 ? 0.088 : 0.46), to: (p, r) => (r.z > 0.03 && Math.abs(r.x) < 0.052 ? [r.x * 4, -0.5, 1] : part(0)(p, r)), g: 1.1, lift: 0.4, cap: 0.009, n: 1.3, wave: 0.4, fore: 1, fringe: 1 },
  8: { gather: [0.082, -0.075, -0.020], cap: 0.008, n: 0.95, loose: 3 },
  9: { gather: [0, 0.030, -0.110], cap: 0.009, n: 0.8, half: 1.22, len: () => 0.47, to: down, g: 1.1, lift: 0.4, wave: 0.9, fore: 1 },
  10: { gather: [0, 0.082, -0.092], cap: 0.007, n: 0.95, loose: 2 },
  11: { len: () => 0.34, to: (p, r) => [r.x * 9, -0.25, r.z * 5], g: 0.7, lift: 1.2, cap: 0.018, n: 1.7, curl: 1, wave: 0.6, fore: 1 },
};
const z0f = (p, H) => p[2] > H[2] + 0.045;
const len0 = (S, ph, th, r) => (S.len ? S.len(ph, th, r.x, r.z) : 1);
export const styleOf = (a, st) => (a.f ? F : M)[st] || (a.f ? F : M)[0];

/** Лента по точки, обърната навън от главата, корен → връх. */
export function ribbon(G, c, pts, wd, col, w, R, o = {}) {
  const v0 = G.p.length / 3, uv = G.uvs, u0 = R() * 0.55, us = 0.45, n = pts.length - 1, cc = lin(col), root = o.root ?? 0.5, tw = (R() - 0.5) * (o.tw ?? 0.4); G.uvs = 1;
  for (let i = 0; i <= n; i++) {
    const t = i / n, wd2 = wd * (o.even ? Math.min(1, 0.15 + t * 6) : Math.min(1, 0.10 + t * (o.rs || 4.5)) * (1 - 0.35 * t * t)), p = pts[i], q = pts[Math.min(n, i + 1)], r = pts[Math.max(0, i - 1)], d = G.nrm(q[0] - r[0], q[1] - r[1], q[2] - r[2]);
    const N = G.nrm(p[0] - c[0], (p[1] - c[1]) * (p[1] < c[1] ? 0.15 : 1), p[2] - c[2] + 0.01), k = d[0] * N[0] + d[1] * N[1] + d[2] * N[2]; for (let j = 0; j < 3; j++) N[j] -= d[j] * k; const l = Math.hypot(...N) || 1; for (let j = 0; j < 3; j++) N[j] /= l;
    let X = [d[1] * N[2] - d[2] * N[1], d[2] * N[0] - d[0] * N[2], d[0] * N[1] - d[1] * N[0]]; const N0 = N.slice(); if (tw) { const cs = Math.cos(tw * t), sn = Math.sin(tw * t), X0 = X; X = X0.map((v, j) => v * cs + N[j] * sn); } const sh = lerp(root, 1, smooth(0, 0.35, t)), cv = [cc[0] * sh, cc[1] * sh, cc[2] * sh];
    for (const s of [-1, 1]) { const v = G.vert(p[0] + X[0] * s * wd2 / 2, p[1] + X[1] * s * wd2 / 2, p[2] + X[2] * s * wd2 / 2, u0 + (s + 1) / 2 * us, (o.v0 ?? 0.03) + t * (0.97 - (o.v0 ?? 0.03)), cv, w), m = G.nrm(N0[0] + X[0] * s * 0.16, N0[1] + X[1] * s * 0.16 + 0.08, N0[2] + X[2] * s * 0.16); for (let j = 0; j < 3; j++) G.n[v * 3 + j] = m[j]; }
  }
  for (let i = 0; i < n; i++) { const v = v0 + i * 2; G.quad(v, v + 1, v + 3, v + 2); } G.uvs = uv;
}

/** Един косъм: тънка лента, която изтънява към върха. */
export function wisp(G, c, pts, r, col, w) {
  const v0 = G.p.length / 3, n = pts.length - 1, cc = lin(col); for (let i = 0; i <= n; i++) { const p = pts[i], q = pts[Math.min(n, i + 1)], o = pts[Math.max(0, i - 1)], d = G.nrm(q[0] - o[0], q[1] - o[1], q[2] - o[2]), N = G.nrm(p[0] - c[0], (p[1] - c[1]) * 0.6, p[2] - c[2]), X = G.nrm(d[1] * N[2] - d[2] * N[1], d[2] * N[0] - d[0] * N[2], d[0] * N[1] - d[1] * N[0]), k = r * (1 - 0.8 * i / n); for (const s of [-1, 1]) { const v = G.vert(p[0] + X[0] * s * k, p[1] + X[1] * s * k, p[2] + X[2] * s * k, 0, 0, cc, w); for (let j = 0; j < 3; j++) G.n[v * 3 + j] = N[j]; } }
  for (let i = 0; i < n; i++) { const v = v0 + i * 2; G.quad(v, v + 1, v + 3, v + 2); }
}

/** env: { B, HC, onHead }. Връща точката на събиране (за плитка, кок, опашка). */
export function groom(G, a, st, { B, HC, onHead }) {
  const { f, hairC: c } = a, S = styleOf(a, st), lo = G.q < 0.45, hi = G.q > 0.75, ux = G.q > 1.2, hat = !!a.covers, full = a.covers === 'full', R = rnd(41 + st * 7), em = a.race === 'samodiva' ? 0.13 : 0, rec = f ? 0 : 0.03 + 0.20 * smooth(0.4, 1, a.age || 0);
  const curl = Math.max(S.curl || 0, a.race === 'thracian' && !a.kid ? 0.7 : 0), kd = a.kid ? 0.7 : 1, vol = hat ? 0.35 : 1, tone = (k = 1) => shade(c, k * (0.91 + R() * 0.18));
  const lim = (ph) => (S.band ? Math.min(S.band + 0.25 * smooth(1.6, 2.6, Math.abs(ph)), hairline(ph, rec, f ? 0 : 0.10)) : hairline(ph, rec, f ? 0 : 0.10)), rad = (ph, th) => { const q = onHead(a, ph, th, 0); return Math.hypot(q[0] - HC[0], q[1] - HC[1], q[2] - HC[2]); };
  const backW = (x, y) => { const t = smooth(HC[1] - 0.02, HC[1] - 0.17, y), u = smooth(HC[1] - 0.18, HC[1] - 0.44, y); return [[B.head, 1 - t], [B.hair1, t * (1 - u)], [B.hair2, t * u]]; }, foreW = (x, y) => { const t = smooth(HC[1] - 0.03, HC[1] - 0.2, y); return [[B.head, 1 - t], [B.chest, t]]; };
  // основа: плътна маса под кичурите, за да не прозира кожата; към линията на косата изтънява
  if (!full) { G.set(c, L.hair, 0.26, em, 1).bone(B.head); const nu = lo ? 16 : hi ? 34 : 24, nv = lo ? 6 : hi ? 11 : 8;
    G.sheet(nu, nv, (u, v) => { const ph = -Math.PI + u * 6.28318, tl = lim(ph) - (S.strip ? 0 : 0.03), th = tl * v; let e = (S.cap * vol + 0.004 * vol * Math.sin(ph * 9 + v * 3) * smooth(0, 0.5, v) * 0.5) * smooth(1.0, 0.80, v) + 0.0006; if (S.strip) { const x = Math.sin(th) * Math.sin(ph) * 0.1; e = lerp(-0.022, e, smooth(S.strip + 0.006, S.strip - 0.004, Math.abs(x))); } return onHead(a, ph, th, e); }, { one: true, uv: [5, 1.4], cf: (u, v) => shade(c, 0.78 + 0.08 * Math.sin(u * 60)) }); }
  if (lo && !(S.len && (S.len(3, 1.5, 0, -0.1) > 0.16))) return;
  const total = Math.round((lo ? 22 : ux ? 520 : hi ? 230 : 90) * S.n * (hat ? 0.6 : 1)), K = lo ? 3 : ux ? 8 : hi ? 6 : 4, wd0 = (lo ? 0.060 : ux ? 0.022 : hi ? 0.027 : 0.038) * kd; G.set(c, L.strand, 0.34, em);
  const zc = (y) => HC[2] - 0.006 - (0.058 + (a.cape ? 0.05 : 0)) * smooth(HC[1] - 0.11, HC[1] - 0.24, y);
  for (let i = 0; i < total; i++) {
    const ph = -Math.PI + ((i * 0.618034) % 1) * 6.28318, tl = lim(ph), rim = i % 4 === 0; let th = rim ? tl - 0.015 - 0.05 * R() : tl * Math.sqrt(0.03 + 0.95 * ((i * 0.7549 + 0.3) % 1)); if (hat && th < (full ? 1.35 : 1.05)) continue;
    let p = onHead(a, ph, th, rim ? 0.001 : S.cap * vol + 0.0012); const r = { x: p[0] - HC[0], z: p[2] - HC[2] }; if (S.strip && Math.abs(r.x) > S.strip * (0.75 + 0.35 * R())) continue; if (full && r.z > -0.02) continue;
    const loose = !S.gather || S.half && th > S.half, frg = S.fringe && Math.abs(r.x) < 0.052 && r.z > 0.062 || S.band && r.z > 0.03 || !S.fore && len0(S, ph, th, r) < 0.12; let G0 = null, len; if (!loose) { G0 = S.gather === 'sides' ? [HC[0] + Math.sign(r.x || 1) * 0.074, HC[1] - 0.055, HC[2] - 0.030] : [HC[0] + S.gather[0], HC[1] + S.gather[1], HC[2] + S.gather[2]]; len = Math.hypot(G0[0] - p[0], G0[1] - p[1], G0[2] - p[2]) * 1.32; } else len = S.len(ph, th, r.x, r.z) * (0.80 + 0.28 * R()) * kd;
    if (full && len < 0.16) continue; const fore = S.fore && loose && len > 0.3 && !hat && Math.abs(ph) < 1.75 && Math.abs(ph) > 0.35 && i % 3 !== 0, sd = Math.sign(r.x || 1), lay = 0.003 + (S.cap + 0.006 * R()) * vol, lay0 = rim ? 0.0015 : S.cap * vol + 0.0015, pts = [p], out = onHead(a, ph, th, 1), dir = [out[0] - p[0], out[1] - p[1], out[2] - p[2]].map((v) => v * (loose ? (S.lift || 0) * vol * 0.8 : 0.10)), jt = R() * 6.28;
    for (let k = 1; k <= K; k++) {
      const t = k / K, stp = len * (t ** 1.4 - ((k - 1) / K) ** 1.4); let to = G0 ? (S.gather !== 'sides' && S.gather[0] > 0.05 && p[0] - HC[0] < 0.045 && p[2] - HC[2] > -0.075 ? [HC[0] - 0.01 - p[0], HC[1] + 0.03 - p[1], HC[2] - 0.125 - p[2]] : [G0[0] - p[0], G0[1] - p[1], G0[2] - p[2]]) : S.to(p, r, HC, i); const l0 = Math.hypot(...to) || 1, grav = G0 ? 0 : (S.g || 0) * (0.25 + 1.7 * t) * (loose && !frg && len > 0.09 && p[2] > HC[2] + 0.04 ? smooth(0.030, 0.072, Math.abs(p[0] - HC[0])) : 1); to = to.map((v) => v / l0 * (G0 ? 1 : 1 - 0.75 * smooth(0.15, 0.6, t * (len > 0.2 ? 2.2 : 1))));
      for (let j = 0; j < 3; j++) dir[j] = dir[j] * 0.45 + to[j]; dir[1] -= grav; const dl = Math.hypot(...dir) || 1; for (let j = 0; j < 3; j++) dir[j] /= dl; let q = [p[0] + dir[0] * stp, p[1] + dir[1] * stp, p[2] + dir[2] * stp];
      if (S.wave || curl) { const A = (S.wave || 0) * 0.0045 + curl * 0.0065, w = p[1] * (curl ? 150 : 48) + jt + k * (curl ? 1.9 : 0), h = A * smooth(0.1, 0.5, t); q[0] += Math.sin(w) * h; q[2] += Math.cos(w * 1.1) * h; }
      let x = q[0] - HC[0], y = q[1] - HC[1], z = q[2] - HC[2]; const d = Math.hypot(x, y, z) || 1, ph2 = Math.atan2(x, z), th2 = Math.acos(Math.max(-1, Math.min(1, y / d)));
      if (y > -0.105) { const rr = rad(ph2, th2) + lerp(lay0, lay, smooth(0, 0.35, t)) + (loose ? 0 : 0.002), top = rr + (S.lift || 0) * vol * 0.013 * smooth(0, 0.4, t) + 0.002, m = d < rr ? rr / d : !S.strip && y > -0.02 && d > top ? top / d : 1; x *= m; y *= m; z *= m;
        if (!S.strip && y < 0.02) { const hd = Math.hypot(x, z) || 1, mx = 0.088 + lay + (S.lift || 0) * vol * 0.013, u = hd > mx ? lerp(1, mx / hd, 0.85) : 1; x *= u; z *= u; } // виси, не се разперва
        if (loose && !frg && z > 0.012 && y < 0.052) { const xf = lerp(0.050, 0.0755, smooth(0.052, 0.0, y)) * (1 - 0.10 * smooth(-0.05, -0.10, y)) + lay * 0.7; if (Math.abs(x) < xf) { x = lerp(x, sd * xf, 0.5); z = Math.min(z, 0.062); } } // лицето остава открито
        q = [HC[0] + x, HC[1] + y, HC[2] + z]; }
      if (q[1] < HC[1] - 0.085) { // под челюстта: по врата и раменете
        const b = smooth(HC[1] - 0.10, HC[1] - 0.22, q[1]); if (fore) { const zf = lerp(0.012, 0.118 + (f ? 0.018 : 0), smooth(HC[1] - 0.09, HC[1] - 0.29, q[1])), xf = lerp(0.078, 0.090, b); q[0] = lerp(q[0], HC[0] + sd * (xf + 0.026 * Math.sin(jt)), 0.45); q[2] = lerp(q[2], Math.max(q[2], HC[2] + zf + 0.022 * Math.cos(jt * 3.1)), 0.7); }
        else if (p[2] - zc(q[1]) > 0.05 && k > 2) break; // предният кичур свършва до челюстта, вместо да прескочи назад
        else { const z0 = zc(q[1]), X = q[0] - HC[0], Z = Math.min(q[2] - z0, -0.012 * b), rr = lerp(0.078, 0.104, b) + lay, dd = Math.hypot(X, Z) || 1e-3, m = dd < rr ? rr / dd : 1; q[0] = HC[0] + X * m * (1 - 0.22 * smooth(0.6, 1, t)); q[2] = z0 + Z * m; } }
      dir[0] = q[0] - p[0]; dir[1] = q[1] - p[1]; dir[2] = q[2] - p[2]; const nl = Math.hypot(...dir) || 1; for (let j = 0; j < 3; j++) dir[j] /= nl; p = q; pts.push(p); if (frg && z0f(p, HC) && p[1] < HC[1] + 0.037 + 0.010 * Math.sin(jt * 5)) break; if (G0 && Math.hypot(p[0] - G0[0], p[1] - G0[1], p[2] - G0[2]) < 0.022) break;
    }
    if (pts.length > 2) ribbon(G, HC, pts, wd0 * (0.75 + 0.5 * R()) * (rim ? 0.7 : 1), tone(0.92 + 0.16 * (1 - th / 2.2)), fore ? foreW : backW, R, { even: !!G0, root: rim ? 0.97 : 0.90, v0: rim ? 0.10 : 0.03 });
  }
  if (S.loose && !hat && !lo) for (const s of [1, -1]) for (let i = 0; i < S.loose; i++) { const p0 = onHead(a, s * (1.0 + i * 0.13), 1.10 + i * 0.16, 0.002), pts = [p0]; for (let k = 1; k <= 6; k++) { const t = k / 6; pts.push([p0[0] + s * (0.012 * Math.sin(t * 2.6) + 0.004 * Math.sin(t * 9 + i)), p0[1] - 0.115 * t * (1 - 0.18 * i), p0[2] + 0.006 * Math.sin(t * 5 + i)]); } ribbon(G, HC, pts, 0.008, tone(), B.head, R); } // паднали кичурчета край лицето
}
