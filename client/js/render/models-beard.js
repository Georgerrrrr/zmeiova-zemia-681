// Бради и мустаци от кичури, обици и белези. Котвите следват чертите на лицето (hs.warp).
import * as THREE from 'three';
import { shade, smooth, lerp, rnd, mix } from './models-geo.js';
import { L } from './models-mat.js';
import { ribbon, wisp } from './models-groom.js';

/** m мустак (дължина), len брада при брадичката, side по бузите, top горна граница, chin само около устата, braid плитки. */
const STYLE = [null, { m: 0.062 }, { m: 0.040, len: 0.042, side: 0.020 }, { m: 0.056, len: 0.215, side: 0.060 }, { m: 0.036, len: 0.075, side: 0.02, chin: 1 }, { m: 0.046, len: 0.115, side: 0.042 }, { m: 0.056, len: 0.085, side: 0.034, braid: 1 }, { m: 0.062, len: 0, side: 0.034, cheeks: 1 }];
export function beard(G, a, { B, HC, onHead, torsoW }) {
  const S = STYLE[a.beard | 0]; if (!S || a.f || a.kid) return; const lo = G.q < 0.45, hi = G.q > 0.75, ux = G.q > 1.2, R = rnd(77), c = a.hairC, W0 = a.hs?.warp || (() => [0, 0, 0]), fz = (x, y) => (a.hs ? a.hs.front(x, y) : 0.098), tone = (k = 1) => shade(c, k * (0.86 + R() * 0.20)), big = a.race === 'slav' ? 1.2 : 1;
  const W = (x, y) => { const t = smooth(HC[1] - 0.13, HC[1] - 0.30, y) * 0.8; return [[B.head, 1 - t], [B.chest, t]]; }; G.bone(B.head).set(c, L.strand, 0.30);
  { // мустак: от браздата под носа навън, краищата падат
    const n = lo ? 3 : ux ? 64 : hi ? 16 : 8, w = W0(0.012, -0.050, 0.10); for (const s of [1, -1]) for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, x0 = 0.0015 + 0.026 * u, y0 = -0.0475 - 0.005 * u - 0.004 * R(), l = S.m * (a.race === 'bulgar' && a.beard === 1 ? 1.45 : 1) * (1 - 0.35 * u) * (0.85 + 0.3 * R()), pts = []; for (let k = 0; k <= 5; k++) { const t = k / 5, x = x0 + l * (0.74 * t), y = y0 + w[1] - l * (0.16 * t + 0.62 * t * t), ax = Math.min(x, 0.050); pts.push([HC[0] + s * x, HC[1] + y, HC[2] + fz(s * ax, Math.max(y, -0.095)) + 0.0015 + 0.0085 * Math.sin(Math.min(1, t * 1.25) * 2.7) - Math.max(0, x - 0.05) * 0.9]); }
      ribbon(G, HC, pts, lo ? 0.022 : ux ? 0.0050 : 0.013, tone(0.95), B.head, R, { rs: 24, tw: 0.3, root: 0.8 }); if (ux) { G.layer = L.plain; for (let q = 0; q < 2; q++) wisp(G, HC, pts.map((p, k) => p.map((v, j) => v + (R() - 0.5) * 0.0009 * (1 + k) + (j === 2 ? 0.0004 : 0))), 0.00018, tone(0.9), B.head); G.layer = L.strand; } } }
  if (!S.len && !S.side) return;
  const top = (ap) => (S.chin ? 2.10 : lerp(1.60, 2.04, smooth(1.22, 0.50, ap))), n = Math.round((lo ? 26 : ux ? 640 : hi ? 200 : 84) * (S.chin ? 0.45 : 1)), K = lo ? 2 : ux ? 6 : 4, wm = W0(0, -0.0625, 0.10), my = -0.0625 + wm[1];
  for (let i = 0; i < n; i++) {
    const u = ((i * 0.618034) % 1) * 2 - 1, ph = u * (S.chin ? 0.40 : 1.36), ap = Math.abs(ph), rim = i % 3 === 0, t0 = top(ap), t1 = S.cheeks ? 2.32 : 2.52, th = rim ? t0 + 0.05 * R() : lerp(t0, t1, ((i * 0.7549) % 1) ** 0.85); if (S.cheeks && ap < 0.62) continue;
    const p0 = onHead(a, ph, th, 0.0005), x = p0[0] - HC[0], y = p0[1] - HC[1]; if (Math.abs(x) < 0.034 && y > my - 0.017 - 0.004 * R() && p0[2] > HC[2] + 0.04) continue; if (y < -0.150) continue; if (Math.abs(x) < 0.050 && y > -0.128 && y < -0.02) p0[2] = Math.max(p0[2], HC[2] + fz(x, y) + 0.0006);
    const mid = smooth(0.95, 0.10, ap), l = (S.side + (S.len || 0) * big * mid ** 1.6 * smooth(t0 - 0.1, t0 + 0.40, th)) * (0.72 + 0.42 * R()) + (ux ? 0.016 * (1 - mid) : 0), side = ux ? 1 - mid : 0, pts = [p0]; let p = p0, d = [Math.sin(ph) * 0.55 * (1 - 0.62 * side), -0.35 - 0.35 * side, Math.cos(ph) * 0.62 + 0.30 * side], jt = R() * 6.28;
    for (let k = 1; k <= K; k++) { const t = k / K, st = l / K; d = [d[0] * 0.62 - (p[0] - HC[0]) * (S.braid || a.beard === 3 ? 3.2 : 1.2) * t, d[1] - 0.62, d[2] * 0.62 + 0.02]; const q = Math.hypot(...d); d = d.map((v) => v / q); p = [p[0] + d[0] * st + 0.0016 * Math.sin(jt + k * 1.7), p[1] + d[1] * st, p[2] + d[2] * st]; const h = p[1] - HC[1], qx = p[0] - HC[0]; if (h > -0.122 && Math.abs(qx) < 0.048 && k < 4) p[2] = Math.max(p[2], HC[2] + fz(qx, h) + 0.003); if (h < -0.13) p[2] = Math.max(p[2], HC[2] + lerp(0.066, 0.108, smooth(-0.13, -0.26, h)) * mid + 0.012 * R()); pts.push(p); }
    ribbon(G, HC, pts, (lo ? 0.050 : ux ? lerp(0.0105, 0.0046, side) : hi ? 0.021 : 0.034) * (rim ? 0.6 : 1), tone(0.86 + 0.18 * mid), W, R, { root: rim ? 1 : 0.7, tw: 0.8 - 0.5 * side, rs: 24 }); if (ux) for (let q = 0; q < 2 + Math.round(5 * side); q++) { const e = pts.map((_, k) => { const t = k / K; return [0, 1, 2].map((j) => pts[k][j] + (j === 1 ? -0.004 * t : 0) + (R() - 0.5) * (j === 2 && side ? 0.6 : 1) * (0.0035 + 0.006 * side + 0.006 * t)); }); G.layer = L.plain; wisp(G, HC, e, 0.00020, tone(0.80 + 0.3 * mid), W); G.layer = L.strand; }
  }
  if (S.braid && !lo) for (const s of [-1, 0, 1]) { // три плитки с метални халки
    const y0 = -0.150, pts = [[HC[0] + s * 0.020, HC[1] + y0, HC[2] + 0.086 - Math.abs(s) * 0.006], [HC[0] + s * 0.026, HC[1] + y0 - 0.06, HC[2] + 0.106], [HC[0] + s * 0.028, HC[1] + y0 - (s ? 0.115 : 0.150), HC[2] + 0.118]], cv = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), m = hi ? 26 : 12; G.bone(W);
    for (const j of [0, 1]) { G.set(shade(c, 0.85 + 0.1 * j), L.hair, 0.3); const rr = []; for (let i = 0; i <= m; i++) { const t = i / m, q = cv.getPoint(t), an = t * 19 + j * Math.PI, k = 0.0082 * (1 - 0.35 * t); rr.push({ c: [q.x + Math.sin(an) * k * 0.62, q.y, q.z + Math.cos(an) * k * 0.4], r: k * 0.85 }); } G.loft(rr, { n0: 6, uv: [0.5, 4], cap1: true }); }
    const e = cv.getPoint(0.90); G.set('#d2a444', L.metal, 0.9).torus([e.x, e.y, e.z], 0.0068, 0.0028, { n: 10, m: 5, ax: 'y' }); G.set(c, L.strand, 0.3); for (let i = 0; i < 5; i++) { const an = i * 1.257; ribbon(G, HC, [[e.x, e.y - 0.004, e.z], [e.x + 0.004 * Math.sin(an), e.y - 0.018, e.z + 0.004 * Math.cos(an)], [e.x + 0.006 * Math.sin(an), e.y - 0.036, e.z + 0.005 * Math.cos(an)]], 0.012, tone(), W, R); } }
}
/** Обици: 1 халки, 2 капки, 3 лунници, 4 гроздовидни, 5 трикатни, 6 жълтици, 7 перли. Мъжете носят само отляво. */
export function earrings(G, a, { B, HC }) {
  const k = a.ear | 0; if (!k || G.q < 0.45 || a.covers === 'full') return; const w = a.hs?.warp ? a.hs.warp(0.080, -0.036, -0.010, 1) : [0, 0, 0], hi = G.q > 0.75, g = '#e2b04a', n = hi ? 14 : 8;
  for (const s of a.f ? [1, -1] : [1]) {
    const x = HC[0] + s * (0.0805 + w[0]), y = HC[1] - 0.038 + w[1], z = HC[2] - 0.010 + w[2], met = (c = g) => G.set(c, L.metal, 0.95), ring = (yy, r, t = 0.0014, ax = 'x') => met().torus([x, yy, z], r, t, { n, m: 4, ax }), ball = (dx, dy, dz, r, c) => (c ? G.set(c, L.plain, 0.95) : met()).ball([x + s * dx, y + dy, z + dz], [r, r, r], { n: hi ? 8 : 5, h: hi ? 6 : 4 });
    G.bone(B.head); if (k === 1) { ring(y - 0.013, 0.0145, 0.0018); continue; } ring(y - 0.004, 0.0052, 0.0011);
    if (k === 2) { met().loft([{ c: [x, y - 0.009, z], r: 0.0008 }, { c: [x, y - 0.018, z], r: 0.0034 }, { c: [x, y - 0.026, z], r: 0.0052 }, { c: [x, y - 0.0315, z], r: 0.0008 }], { n: 8 }); ball(0.0036, -0.0245, 0, 0.0030, '#8e1420'); }
    if (k === 3) { met(); const pts = Array.from({ length: 11 }, (_, i) => { const an = lerp(-2.15, 2.15, i / 10) - Math.PI / 2; return [x, y - 0.021 + Math.sin(an) * 0.0115, z + Math.cos(an) * 0.0115]; }); G.tube(pts, pts.map((_, i) => 0.0006 + 0.0034 * Math.sin(i / 10 * Math.PI)), { n: 6 }); for (const i of [-1, 0, 1]) { met().tube([[x, y - 0.034 + Math.abs(i) * 0.002, z + i * 0.007], [x, y - 0.042 + Math.abs(i) * 0.002, z + i * 0.007]], 0.0006, { n: 4 }); ball(0, -0.0445 + Math.abs(i) * 0.002, i * 0.007, 0.0023); } }
    if (k === 4) for (const [dy, m, r] of [[-0.012, 3, 0.0036], [-0.0175, 4, 0.0050], [-0.0235, 3, 0.0038], [-0.029, 1, 0]]) for (let i = 0; i < m; i++) { const an = i / m * 6.283 + dy * 90; ball(Math.sin(an) * r, dy, Math.cos(an) * r, 0.0031); }
    if (k === 5) { for (let i = 0; i < 3; i++) ring(y - 0.0125 - i * 0.0125, 0.0062 - i * 0.0004, 0.0012, i & 1 ? 'z' : 'x'); ball(0, -0.047, 0, 0.0034, '#1f6f8a'); }
    if (k === 6) for (let i = 0; i < 3; i++) met(i & 1 ? '#c98f2e' : g).ball([x + s * 0.0006 * i, y - 0.016 - (i === 1 ? 0.0105 : 0), z + (i - 1) * 0.0085], [0.0011, 0.0060, 0.0060], { n: 10, h: 6 });
    if (k === 7) { met().tube([[x, y - 0.008, z], [x, y - 0.018, z]], 0.0007, { n: 4 }); ball(0, -0.0225, 0, 0.0056, '#f4ece0'); ball(0, -0.0315, 0, 0.0030); }
  }
}
/** Белези: 0 знакът на рода, 1 чисто лице, 2 белег през веждата, 3 белег на бузата, 4 лунички, 5 бенка, 6 бойни краски, 7 вълчи резки. */
export function markPaint(m, c, x, y, z, ax, eye) {
  if (m < 2 || z < 0.02) return c; const g = (v, s) => Math.exp(-((v / s) ** 2)), line = (x0, y0, x1, y1, w) => { const dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy))); return g(Math.hypot(x - x0 - dx * t, y - y0 - dy * t), w * (0.5 + 0.8 * Math.sin(t * Math.PI))); };
  const scar = (v) => mix(mix(c, '#8a3428', Math.min(0.55, v * 1.2) * 0.7), '#f2c4b0', Math.max(0, v - 0.45) * 1.1);
  if (m === 2) { const v = Math.abs(y - eye[1]) < 0.010 ? 0 : line(0.040, 0.046, 0.026, -0.030, 0.0026); return scar(v); }
  if (m === 3) return scar(Math.max(line(-0.062, -0.018, -0.026, -0.052, 0.0028), 0.8 * line(-0.058, -0.030, -0.040, -0.046, 0.0020)));
  if (m === 4) { const n = Math.sin(x * 1531 + y * 877) * Math.sin(x * 707 - y * 1913); return n > 0.30 ? mix(c, '#9a5228', 0.55 * Math.max(g(ax - 0.030, 0.022) * g(y + 0.022, 0.018), 0.8 * g(ax, 0.02) * g(y + 0.024, 0.014))) : c; }
  if (m === 5) return mix(c, '#2a140e', Math.min(1, 1.3 * g(Math.hypot(x - 0.027, y + 0.050), 0.0022)));
  if (m === 6) { const v = Math.max(...[0, 1, 2].map((i) => smooth(0.0036, 0.0020, Math.abs(y + 0.016 + i * 0.0105 - (ax - 0.045) * 0.25)) * smooth(0.026, 0.030, ax) * smooth(0.068 - i * 0.004, 0.064 - i * 0.004, ax))), b = smooth(0.0045, 0.0025, Math.abs(ax)) * smooth(0.030, 0.034, y) * smooth(0.062, 0.058, y); return mix(c, '#a01c18', 0.88 * Math.max(v, b)); }
  if (m === 7) return scar(Math.max(...[0, 1, 2].map((i) => line(0.030 + i * 0.010, 0.012 - i * 0.004 - 0.022, 0.018 + i * 0.012, -0.066, 0.0019)))); return c;
}
