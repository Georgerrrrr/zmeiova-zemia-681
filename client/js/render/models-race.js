// Родове: телосложение, лице и отличителен знак на всеки народ. Вижда се и под доспехите.
import { mix, shade, smooth, lerp } from './models-geo.js';
import { L } from './models-mat.js';
import { horn } from './models-sculpt.js';
import { anat, torsoR, torsoZ } from './models-anat.js';
import { armRelief, armSkin, denser, TATG, PART, ARMR, LEGR, seatRelief } from './models-skin.js';
import { armPt, armW, shoDrop, body, band, sleeve, strap, torsoW, skirtW, onHead, HC, B, TAILJ } from './models-human.js';

/** k ръст, sh раменни стави навън, w/d ширина и дълбочина на торса, arm/leg дебелина, head глава, neck врат. */
const BODY = {
  bulgar: { k: 0.90, sh: 0.024, w: 1.13, d: 1.13, arm: 1.13, leg: 1.10, head: 1.09, neck: -0.016 },
  slav: { k: 1.085, sh: 0.014, w: 1.06, d: 1.05, arm: 1.09, leg: 1.04, head: 1.02, neck: 0 },
  thracian: { k: 1.02, sh: -0.008, w: 0.94, d: 0.93, arm: 0.95, leg: 0.94, head: 1.0, neck: 0.008 },
  romei: { k: 0.965, sh: 0, w: 1.0, d: 0.98, arm: 1.0, leg: 0.98, head: 1.02, neck: 0.012 },
  zmey: { k: 1.075, sh: 0.022, w: 1.09, d: 1.06, arm: 1.13, leg: 1.07, head: 1.03, neck: 0 },
  samodiva: { k: 1.065, sh: -0.012, w: 0.92, d: 0.92, arm: 0.91, leg: 0.93, head: 0.98, neck: 0.018 },
};
const BODYF = { bulgar: { k: 0.875, sh: 0.012, w: 1.08, d: 1.08, arm: 1.08, leg: 1.06 }, slav: { k: 1.03, w: 1.03, d: 1.02, sh: 0.004, arm: 1.03, leg: 1.02 }, thracian: { k: 0.975, sh: -0.008, w: 0.95, arm: 0.97 }, romei: { k: 0.93, w: 0.98, sh: -0.002 }, zmey: { k: 1.035, sh: 0.008, w: 1.04, d: 1.02, arm: 1.06, leg: 1.03 }, samodiva: { k: 1.05, w: 0.92, sh: -0.012, arm: 0.94 } };
const BUILD = [null, { w: 0.95, d: 0.94, arm: 0.93, leg: 0.94, sh: -0.008 }, { w: 1.05, d: 1.04, arm: 1.10, leg: 1.05, sh: 0.010 }, { w: 1.12, d: 1.17, arm: 1.09, leg: 1.09, sh: 0.012 }]; // обичайно, жилаво, плещесто, едро
const KID = { k: 1, sh: -0.026, w: 1, d: 1, arm: 0.92, leg: 0.96, head: 1, neck: 0 };
export const bodyOf = (a) => { if (a.kid) return KID; if (!BODY[a.race]) return null; const b = a.f ? { ...BODY[a.race], ...BODYF[a.race] } : BODY[a.race], q = BUILD[a.build | 0]; return q ? { ...b, w: b.w * q.w, d: b.d * q.d, arm: b.arm * q.arm, leg: b.leg * q.leg, sh: b.sh + q.sh } : b; };

/** Гънките на полата по обиколката и наклонът им: неравни, с тесни дъна. */
const fold = (a) => { const u = Math.sin(a * 8 + 0.9 * Math.sin(a * 2 + 1)), v = Math.sin(a * 13 + 2); return 0.62 * u + 0.38 * v; }, dfold = (a) => 0.62 * Math.cos(a * 8 + 0.9 * Math.sin(a * 2 + 1)) * (8 + 1.8 * Math.cos(a * 2 + 1)) + 4.94 * Math.cos(a * 13 + 2);
/** Премерва готовата фигура към телосложението: полето е непрекъснато, затова пластовете дрехи не се разминават. lr: върховете на крачолите.
 *  Първо рамото и гърдите се сливат с мек преход (мишница, делта, трапец), полата увисва на гънки, после идват мерките на рода. */
export function shapeBody(G, b, lr, f) {
  const kd = b === KID ? 0.84 : 1; // детският торс е по-тесен (body)
  const p = G.p, n = G.n, si = G.si, sw = G.sw, N = p.length / 3, aL = B.uarmL, aR = B.uarmR, ax = ['L', 'R'].map((s) => { const o = armPt(s, 0), e = armPt(s, 1), w = armPt(s, 2), d = [0, 1, 2].map((i) => w[i] - o[i]), l = Math.hypot(...d); return { o, d: d.map((v) => v / l), l, u: Math.hypot(e[0] - o[0], e[1] - o[1], e[2] - o[2]), v: Math.hypot(w[0] - e[0], w[1] - e[1], w[2] - e[2]) }; });
  const torsoB = new Set([B.hips, B.spine, B.chest, B.thighL, B.thighR, B.shinL, B.shinR, B.skF, B.skB]), capeB = new Set([B.cape1, B.cape2, B.cape3]), legR = LEGR[f ? 1 : 0], armR = ARMR[f ? 1 : 0], KS = f ? 0.062 : 0.074, [hx, hz, hc] = body(f, 0.90), fa = G.q > 0.6 ? 1 : 0.55;
  const own = new Uint8Array(N); for (const q of lr.own || [lr]) own.fill(1, q[0], q[1]); const has = !!anat();
  for (let v = 0; v < N; v++) {
    let tw = 0, cw = 0, l = 0, r = 0, ft = 0; for (let j = 0; j < 4; j++) { const w = sw[v * 4 + j]; if (!w) continue; const i = si[v * 4 + j]; if (i === aL || i === aL + 1) l += w; else if (i === aR || i === aR + 1) r += w; else if (torsoB.has(i)) tw += w; else if (capeB.has(i)) cw += w; else if (own[v]) ft += w; }
    if (tw + cw + l + r + ft < 0.02) continue; const o = v * 3; let x = p[o], y = p[o + 1], z = p[o + 2], dx = 0, dy = 0, dz = 0;
    if (has && y > 1.17 && y < 1.545 && Math.abs(x) > 0.07 && tw + l + r > 0.5) { // мек съюз на ръката и торса
      const A = ax[x > 0 ? 0 : 1], ex = x - A.o[0], ey = y - A.o[1], ez = z - A.o[2], t = (ex * A.d[0] + ey * A.d[1] + ez * A.d[2]) / A.u, fd = smooth(1.17, 1.25, y) * (1 - smooth(1.50, 1.545, y)) * (1 - smooth(0.45, 0.75, t));
      if (fd > 0 && t > -0.6) { const cy = ey + shoDrop(t, f), tt = (ex * A.d[0] + cy * A.d[1]) , qx = ex - A.d[0] * tt, qy = cy - A.d[1] * tt, qr = Math.hypot(qx, qy, ez) || 1e-6, da = qr - armR(t), z0 = torsoZ(f, y), ph = Math.atan2(x, z - z0), tr = Math.hypot(x, z - z0) || 1e-6, dt = (tr - torsoR(f, y, ph) * kd) * 0.94, h = Math.max(0, KS - Math.abs(da - dt)) / KS;
        if (h > 0) { const wa = 0.5 + 0.5 * Math.max(-1, Math.min(1, (dt - da) / KS)), tx = x / tr, ty = 0.35 * smooth(1.40, 1.50, y), tz = (z - z0) / tr, gx = qx / qr * wa + tx * (1 - wa), gy = qy / qr * wa + ty * (1 - wa), gz = ez / qr * wa + tz * (1 - wa), gl = Math.hypot(gx, gy, gz) || 1, s = h * h * KS * 0.25 * fd / Math.max(0.5, gl); x += gx / gl * s; y += gy / gl * s; z += gz / gl * s;
          const k = 0.85 * fd * smooth(0, 0.5, h), nx = n[o] * (1 - k) + gx / gl * k, ny = n[o + 1] * (1 - k) + gy / gl * k, nz = n[o + 2] * (1 - k) + gz / gl * k, m = Math.hypot(nx, ny, nz) || 1; if (n[o] * gx + n[o + 1] * gy + n[o + 2] * gz > 0) { n[o] = nx / m; n[o + 1] = ny / m; n[o + 2] = nz / m; } } } }
    if (!own[v] && y < 0.985 && y > 0.70 && z < 0 && tw > 0.5) { const R = Math.hypot(x, z - hc) || 1e-6, a = Math.atan2(x, z - hc), h = seatRelief(f, a, y) * (1 - smooth(0.030, 0.085, R - 1 / Math.hypot(x / R / hx, (z - hc) / R / hz))); if (h > 0) { x += x / R * h; z += (z - hc) / R * h; } } // връхната дреха ляга по седалището
    if (!own[v] && y < 0.94 && tw > 0.5) { // пола: отваря се от ханша и после пада, а излишъкът се събира на гънки
      const X = x / hx, Z = (z - hc) / hz, q = Math.hypot(X, Z), a = Math.atan2(X, Z), m = q * 0.155, e = m - 0.155 - 0.020;
      if (e > 0) { const E = 0.15 * (1 - Math.exp(-e / 0.15)), am = fa * 0.27 * E * smooth(0.90, 0.62, y), e2 = E + am * fold(a), k = (0.175 + e2) / m, s = am * dfold(a) / (0.175 + E), R = Math.hypot(x, z - hc) || 1e-6, rx = x / R, rz = (z - hc) / R, nr = n[o] * rx + n[o + 2] * rz; x *= k; z = hc + (z - hc) * k; n[o] -= rz * s * nr; n[o + 2] += rx * s * nr; const L = Math.hypot(n[o], n[o + 1], n[o + 2]) || 1; n[o] /= L; n[o + 1] /= L; n[o + 2] /= L; } }
    if (tw + cw > 0) { const g = 1 - smooth(1.40, 1.50, y), W = tw + cw;
      if (own[v]) { const s = 0.1 * Math.max(-1, Math.min(1, x / 0.05)), q = b.leg * legR(y) - 1, h = smooth(0.70, 0.86, y); dx += lerp((x - s) * q, x * (b.w - 1), h) * W; dz += lerp((z + 0.005) * q, z * (b.d - 1), h) * W; } // бедрото се влива в ханша, вместо да остане по-тясно от него
      else { dx += x * (b.w - 1) * g * W; dz += z * (b.d - 1) * g * W; if (cw > 0) dz -= 0.12 * (b.d - 1) * cw * (1 - g); } }
    if (ft > 0) { const s = x > 0 ? 0.1 : -0.1; dx -= (x - s) * 0.07 * ft; dz -= (z + 0.02) * 0.08 * ft; }
    for (const [w, A] of [[l, ax[0]], [r, ax[1]]]) if (w > 0) { const ex = x - A.o[0], ey = y - A.o[1], ez = z - A.o[2], t = Math.max(0, ex * A.d[0] + ey * A.d[1] + ez * A.d[2]), q = (b.arm - 1) * w * (1 - 0.8 * smooth(0.55, 0.97, t / A.l)); dx += (ex - A.d[0] * t) * q; dy += (ey - A.d[1] * t) * q; dz += (ez - A.d[2] * t) * q; }
    p[o] = x + dx; p[o + 1] = y + dy; p[o + 2] = z + dz;
  }
  G.body = { k: b.k, s: [[B.head, b.head]], t: [[aL, b.sh, 0], [aR, -b.sh, 0], [B.head, 0, b.neck]] };
}

// ---------- лица ----------
const FACES = {
  bulgar: { wide: 0.045, cheek: 1.4, slant: 1.3, eye: -0.10, nz: -0.003, nw: 0.12, jaw: 0.05, brow: -0.4 },
  slav: { wide: 0.02, cheek: 0.4, eye: 0.06, nz: 0.002, nw: 0.16, jaw: 0.06, chin: 0.4, brow: 0.5 },
  thracian: { wide: -0.045, cheek: 1.1, eye: 0.02, nz: 0.004, nw: -0.06, jaw: -0.05, chin: 0.8, long: 0.9, brow: 0.9, hump: 0.3 },
  romei: { wide: -0.03, cheek: 0.3, eye: 0.08, nz: 0.005, nw: 0.02, jaw: 0.03, chin: 1.3, long: 0.8, hump: 1.9, brow: 0.8 },
  zmey: { wide: 0.02, cheek: 2.2, slant: 2.2, eye: -0.06, nz: 0, nw: 0.05, jaw: 0.08, chin: 1.2, long: 0.4, brow: 1.9 },
  samodiva: { wide: -0.05, cheek: 1.8, slant: 1.5, eye: 0.16, nz: -0.003, nw: -0.18, jaw: -0.12, chin: 0.5, long: 0.5, brow: -1 },
};
/** Черти на рода върху истинската глава: скули, очи, нос, челюст. При жените по-меко, над тяхното лице. */
export function raceFace(a) {
  const m = FACES[a.race]; if (!m || a.kid) return; const p = a.hs.p, [ex, ey] = a.hs.eye, E = a.f ? 0.5 : 1, K = a.f ? 0.75 : 1.0, g = (v, c, s) => Math.exp(-(((v - c) / s) ** 2));
  if (a.race === 'bulgar') { // издължен череп: превързван от люлката
    const T = (y) => smooth(0.030, 0.135, y); for (let i = 0; i < p.length; i += 3) { const y = p[i + 1], t = T(y); if (t <= 0) continue; p[i + 1] = y + 0.017 * t; p[i + 2] -= 0.022 * t; p[i] *= 1 - 0.04 * t; }
    const r0 = a.hs.r, inv = (Y) => { let l = Y - 0.035, h = Y; for (let k = 0; k < 12; k++) { const m = (l + h) / 2; m + 0.017 * T(m) < Y ? l = m : h = m; } return (l + h) / 2; }; // косата и шапките следват новата форма
    a.hs.r = (ph, th) => { const s = Math.sin(th), X = s * Math.sin(ph), Y = Math.cos(th), Z = s * Math.cos(ph); if (Y < 0.05) return r0(ph, th); let l = 0.05, h = 0.28; for (let k = 0; k < 12; k++) { const m = (l + h) / 2, y = inv(Y * m), t = T(y), x = X * m / (1 - 0.04 * t), z = Z * m + 0.022 * t, q = Math.hypot(x, y, z) || 1e-6; q < r0(Math.atan2(x, z), Math.acos(Math.max(-1, Math.min(1, y / q)))) ? l = m : h = m; } return (l + h) / 2; };
  }
  for (let i = 0; i < p.length; i += 3) {
    let x = p[i], y = p[i + 1], z = p[i + 2]; const ax = Math.abs(x), sg = Math.sign(x), fr = smooth(0.03, 0.08, z); if (z < -0.03 || y < -0.16) continue; const fc = smooth(-0.03, 0.04, z);
    x *= 1 + K * fc * ((m.wide || 0) * g(y, -0.012, 0.035) + (m.jaw || 0) * g(y, -0.088, 0.028)); const ck = g(ax, 0.052, 0.016) * g(y, -0.022, 0.014) * fr * (m.cheek || 0) * K; x += sg * 0.0020 * ck; z += 0.0024 * ck; z -= 0.0022 * K * (m.cheek || 0) * g(ax, 0.050, 0.013) * g(y, -0.058, 0.014) * fr;
    const ns = g(ax, 0, 0.016) * g(y, -0.028, 0.020) * smooth(0.088, 0.106, z); z += K * ((m.nz || 0) * ns + 0.0045 * (m.hump || 0) * g(ax, 0, 0.009) * g(y, -0.014, 0.010) * fr + 0.0042 * (m.chin || 0) * g(ax, 0, 0.020) * g(y, -0.106, 0.014) * fr + 0.0026 * (m.brow || 0) * g(y, 0.027, 0.010) * g(ax, 0.028, 0.026) * fr); x *= 1 + K * (m.nw || 0) * ns;
    if (m.long) y -= 0.0075 * K * m.long * smooth(-0.040, -0.105, y) * smooth(-0.155, -0.115, y) * fc; const dx = ax - ex, dy = y - ey, w = Math.exp(-((dx / 0.020) ** 2) - ((dy / 0.012) ** 2)) * fr; y += E * w * (dy * (m.eye || 0) * 2 + 1.35 * (m.slant || 0) * 0.0021 * dx / 0.014);
    p[i] = x; p[i + 1] = y; p[i + 2] = z;
  }
}
const TAT = '#1d4a94';
/** Оцветяване на кожата по лицето: татуировки, люспи, сияйна бледност. x,y,z спрямо центъра на главата. */
export function skinPaint(a, c, x, y, z, ax) {
  const G = (v, m, s) => Math.exp(-(((v - m) / s) ** 2)), front = smooth(0.02, 0.06, z), cheek = G(ax, 0.050, 0.017) * G(y, -0.026, 0.016) * front, nose = G(ax, 0, 0.013) * G(y, -0.034, 0.012) * smooth(0.09, 0.106, z), k = a.photo ? 0.35 : 1; // върху снимката на кожа рисуваното е само лек оттенък
  if (a.race === 'bulgar') { // обветрено лице от степта и белег от скръб: резки по бузите
    c = mix(c, '#a8432a', k * Math.min(0.5, 0.42 * cheek + 0.30 * nose)); if (!a.f) for (const q of [0, 1, 2]) c = mix(c, '#6a1f18', (a.photo ? 0.32 : 0.85) * G(y + ax * 0.55, -0.008 - q * 0.0145, 0.0032) * smooth(0.030, 0.036, ax) * smooth(0.070, 0.064, ax) * front); return c;
  }
  if (a.race === 'slav') { // румени бузи и лунички
    c = mix(c, '#e0694e', k * Math.min(0.32, 0.26 * cheek + 0.26 * nose)); if (a.photo) return c; const n = Math.sin(x * 931 + y * 517) * Math.sin(x * 407 - y * 1213); return n > 0.36 ? mix(c, '#a8683c', 0.34 * Math.max(cheek, 0.8 * G(ax, 0.018, 0.02) * G(y, -0.022, 0.016) * front)) : c;
  }
  if (a.race === 'romei') { // избръсната сянка по челюстта, черен молив около очите
    c = mix(c, '#221a1c', (a.f ? 0.75 : 0.5) * (a.photo ? 0.5 : 1) * G(ax, 0.034, 0.017) * G(y, 0.002, 0.0045) * front); return a.f ? mix(c, '#b8384a', 0.3 * k * cheek) : mix(c, '#4a5058', 0.24 * k * smooth(-0.045, -0.062, y) * (1 - smooth(-0.056, -0.048, y) * smooth(0.036, 0.024, ax)) * smooth(-0.13, -0.11, y) * front);
  }
  if (a.race === 'thracian') { if (a.photo) return c; /* отблизо мастилото е в шейдъра, с остър ръб */ const g = (v, m, s) => Math.exp(-(((v - m) / s) ** 2)), fr = smooth(0.02, 0.05, z); let t = 0; for (const q of [0.054, 0.066]) t = Math.max(t, g(Math.atan2(ax, z), 0.95 - (q - 0.054) * 14, 0.045) * smooth(-0.075, -0.06, y) * smooth(-0.008, -0.02, y)); t = Math.max(t, g(ax, 0, 0.0045) * smooth(0.030, 0.036, y) * smooth(0.066, 0.058, y), g(ax, 0, 0.004) * smooth(-0.076, -0.082, y) * smooth(-0.115, -0.105, y)); for (const s of [0.021, 0.030]) t = Math.max(t, 0.9 * g(y, 0.036 + s * 0.55, 0.0032) * smooth(0.012, 0.018, ax) * smooth(0.055, 0.045, ax)); t = Math.max(t, g(ax, 0.033, 0.0035) * smooth(-0.014, -0.020, y) * smooth(-0.052, -0.044, y)); const nk = Math.max(g(y, -0.150, 0.0045), g(y, -0.168, 0.0045), g(y, -0.159, 0.006) * (Math.sin(Math.atan2(x, z) * 14) > 0 ? 1 : 0)); return mix(c, TAT, 0.92 * Math.max(Math.min(1, t * 1.25) * fr, nk)); }
  if (a.race === 'zmey') { const s = smooth(0.055, 0.085, ax) + smooth(-0.085, -0.13, y) + 0.8 * smooth(0.045, 0.075, y) * smooth(0.02, 0.0, ax); const q = 0.55 + 0.45 * Math.sin(x * 640) * Math.sin(y * 640), t = Math.max(s, 1.1 * G(ax, 0.056, 0.020) * smooth(-0.05, -0.01, y) * q, 1.2 * smooth(0.022, 0.05, y) * q, 0.9 * G(ax, 0, 0.008) * smooth(-0.03, 0.0, y) * front); c = mix(c, a.scaleC, Math.min(0.92, t * 0.85)); return mix(c, '#140c08', 0.6 * G(ax, 0.034, 0.018) * G(y, 0.006, 0.008) * front); }
  if (a.race === 'samodiva') { // лунна кожа: син отблясък, сребърен полумесец на челото и капки роса под очите
    c = mix(c, '#7fc8dc', 0.42 * smooth(0.030, 0.075, ax) * smooth(0.0, 0.05, z)); c = mix(c, '#5a7ab8', 0.45 * G(ax, 0.034, 0.018) * G(y, 0.010, 0.008) * front);
    const r = Math.hypot(ax, y - 0.050), moon = G(r, 0.0125, 0.0026) * smooth(0.052, 0.046, y), dew = Math.max(...[0, 1, 2].map((i) => G(Math.hypot(ax - 0.034 - i * 0.008, y + 0.020 - i * 0.004), 0, 0.0030))); return mix(c, '#2f9fc0', Math.min(0.9, moon + dew) * front);
  } return c;
}
/** Уши, рога, люспи: след главата и косата. */
export function features(G, a) {
  const [cx, cy, cz] = HC, hi = G.q > 0.6, mask = a.head && /mask/.test(a.head.kind); G.bone(B.head);
  if (a.race === 'samodiva' && !(a.covers === 'full' && a.hood) && !mask) for (const s of [1, -1]) G.set(a.skin, L.skin, 0.12, 0.10).loft([{ c: [cx + s * 0.074, cy + 0.000, cz - 0.004], rx: 0.007, rz: 0.018 }, { c: [cx + s * 0.092, cy + 0.024, cz - 0.022], rx: 0.006, rz: 0.017 }, { c: [cx + s * 0.112, cy + 0.056, cz - 0.046], rx: 0.004, rz: 0.010 }, { c: [cx + s * 0.128, cy + 0.090, cz - 0.070], r: 0.001 }], { n: 7 });
  if (a.race !== 'zmey') return; const c = a.scaleC;
  if (!mask) for (const s of [1, -1]) { // ушна перка
    G.set(c, L.scales, 0.3); for (const [y, l, up] of [[0.018, 0.070, 0.035], [-0.006, 0.055, 0.004], [-0.028, 0.040, -0.016]].slice(0, hi ? 3 : 2)) G.loft([{ c: [cx + s * 0.076, cy + y, cz - 0.006], rx: 0.004, rz: 0.012 }, { c: [cx + s * (0.076 + l * 0.55), cy + y + up * 0.6, cz - 0.006 - l * 0.55], rx: 0.003, rz: 0.009 }, { c: [cx + s * (0.076 + l * 0.8), cy + y + up, cz - 0.006 - l], r: 0.001 }], { n: 5 }); }
  if (a.covers !== 'full') { G.set(shade(c, 1.15), L.skin, 0.45); const n = hi ? 9 : 4; for (const s of [1, -1]) for (let i = 0; i < n; i++) { const ph = 0.62 + (i % 5) * 0.17, th = 1.60 + Math.floor(i / 5) * 0.16 + 0.05 * (i % 2), q = onHead(a, s * ph, th, -0.001); G.at(q[0], q[1], q[2], Math.PI / 2 - th, s * ph, 0).ball([0, 0, 0], [0.0105, 0.0125, 0.0026], { n: 6, h: 3 }).pop(); }
    if (!a.head) for (let i = 0; i < 4; i++) { const q = onHead(a, 0, 1.12 - i * 0.24, 0.004 + i * 0.006); horn(G, q, [0, 0.8, 0.35 - i * 0.35], [0, 0, -0.7], 0.022 + i * 0.006, 0.009, { n: 4, k: 2 }); } }
  if (mask || a.head?.ep === 'e_zmey_helm') return; // рогата излизат и през шлем, калпак и качулка
  const wide = a.hood ? 0.018 : a.head ? 0.012 : 0, big = a.f ? 0.86 : 1, H = [[0.050, 0.070, 0.040], [0.094, 0.104, 0.034], [0.136, 0.146, 0.004], [0.160, 0.204, -0.052], [0.146, 0.258, -0.116], [0.118, 0.288, -0.168]], C = ['#1a1310', '#2c211a', '#4a382a', '#7a5a3a', '#c08a4a', '#ffd080']; G.set('#ffffff', L.bone, 0.45);
  for (const s of [1, -1]) { const pts = H.map(([x, y, z], i) => [cx + s * (x * (i ? big : 1) + (i ? wide : 0)), cy + (i ? 0.07 + (y - 0.07) * big : y), cz + z]); G.tube(pts, [0.024, 0.023, 0.020, 0.0155, 0.0095, 0.0012].map((r) => r * (a.f ? 0.82 : 1.06)), { n: 8, cols: C, uv: [2, 4] }); if (hi) for (const i of [1, 2, 3]) G.set(C[i], L.bone, 0.5).ball(pts[i], [0.0245 - i * 0.003, 0.0245 - i * 0.003, 0.0245 - i * 0.003].map((v) => v * (a.f ? 0.84 : 1.05)), { n: 7, h: 4 }).set('#ffffff', L.bone, 0.45); if (a.head || a.hood) { G.set(a.hood ? shade(a.hood, 0.6) : '#c9992e', a.hood ? L.leather : L.metal, 0.8); const q = pts[1]; G.torus([q[0] - s * 0.004, q[1] - 0.003, q[2]], 0.025 * big, 0.006, { n: 9, m: 4, ax: 'x' }); } }
}

// ---------- ръце ----------
/** Голи ръце с татуировки (траки): шарките са боядисани ленти по кожата. */
export function tattoos(G, a, k) {
  if (G.q > 0.9) { // отблизо: върху мускулите, със сечението на самата кожа; TATG казва на шейдъра, че е мастило, а не плат
    const R = armSkin(k); for (const s of ['L', 'R']) for (const [t0, t1, uv] of [[0.34, 0.62, [2, 1]], [0.70, 0.80, [3, 0.5]], [1.14, 1.60, [2, 1.4]]]) { G.set(a.skin, L.shev3, TATG, PART.arm); sleeve(G, s, [[t0, R(t0) + 0.0014], ...denser([[t0, 0], [t1, 0]], 0.045).slice(1, -1).map(([t]) => [t, R(t) + 0.0014]), [t1, R(t1) + 0.0014]], { uv, vlen: false, n: G.q > 1.2 ? 22 : 16, mus: armRelief(a.f ? 0.22 : 0.62, s === 'L' ? 1 : -1) }); } return;
  }
  for (const s of ['L', 'R']) { G.set(mix(a.skin, '#ffffff', 0.10), L.shev3, 0.05); sleeve(G, s, [[0.34, .0655 * k], [0.46, .0628 * k], [0.62, .0580 * k]], { uv: [2, 1], vlen: false }); sleeve(G, s, [[0.70, .0562 * k], [0.80, .0520 * k]], { uv: [3, 0.5], vlen: false }); sleeve(G, s, [[1.14, .0522 * k], [1.25, .0548 * k], [1.42, .0508 * k], [1.60, .0450 * k]], { uv: [2, 1.4], vlen: false }); }
}
export function zmeyArms(G, a, k) { // ръкав до лакътя, под него люспи и костени шипове
  const c = a.scaleC; for (const s of ['L', 'R']) { const sg = s === 'L' ? 1 : -1; G.set(c, L.scales, 0.45, 0, 1); sleeve(G, s, [[0.86, .050 * k], [1.0, .054 * k], [1.2, .062 * k], [1.35, .061 * k], [1.6, .052 * k], [1.86, .043 * k], [2.02, .036 * k]], { uv: [2, 5] }); G.set('#2a1f18', L.bone, 0.4); const n = G.q > 0.6 ? 3 : 2; for (let i = 0; i < n; i++) { const t = 1.06 + i * 0.66 / n, q = armPt(s, t); G.bone(armW(s, t)); horn(G, [q[0] + sg * 0.026, q[1] + 0.022, q[2] - 0.028], [sg * 0.55, 0.45, -0.65], [sg * -0.2, 0.5, 0], 0.066 - i * 0.010, 0.017, { n: 5, k: 3, cols: ['#2a1f18', '#6e5638', '#e0b870'] }); } }
}

// ---------- отличителни знаци ----------
const shoulderFur = (G, a, col, wide) => { // козя яка до раменете
  const R = [[1.530, 0.080, 0.084, 0], [1.518, 0.128, 0.122, -0.002], [1.494, 0.200, 0.152, -0.002], [1.448, 0.262, 0.176, 0.002], [1.386, 0.286 * wide, 0.188, 0.006]]; G.set(col, L.fur).bone(torsoW).loft(R.map(([y, rx, rz, z]) => ({ c: [0, y, z], rx, rz, t: [0, 1, 0], dy: (t) => -0.030 * Math.cos(t) ** 2 * smooth(1.48, 1.37, y) })).reverse(), { n: 20, front: [0, 0, 1], uv: [5, 1.4] });
  G.tufts(G.q > 0.6 ? 62 : 26, (t, i) => { const an = i * 2.39996, e = (i % 3) / 2, y = lerp(1.478, 1.392, e) - 0.030 * Math.cos(an) ** 2, rx = lerp(0.232, 0.286 * wide, e), rz = lerp(0.164, 0.188, e), s = Math.sin(an), c = Math.cos(an); return { p: [s * rx, y, c * rz], d: [s * 0.55, -0.85, c * 0.55], n: [s, 0.3, c], l: 0.075, r: 0.024, col: i % 4 ? col : shade(col, 1.5) }; });
};
/** Ленти от кожа с метален край (птериги). */
const strips = (G, n, at, w, len, col, gold) => { for (let i = 0; i < n; i++) { const f = at(i / n, i); G.set(col, L.leather, 0.15).bone(f.w); const pt = (u, v) => { const x = (u - 0.5) * w; return [f.p[0] + f.x[0] * x + f.d[0] * v * len, f.p[1] + f.x[1] * x + f.d[1] * v * len, f.p[2] + f.x[2] * x + f.d[2] * v * len]; }; G.sheet(1, 2, pt, { one: true, uv: [0.5, 1] }); G.set(gold, L.metal, 0.9).sheet(1, 1, (u, v) => { const q = pt(u, 0.80 + v * 0.24); return [q[0] + f.n[0] * 0.003, q[1] + f.n[1] * 0.003, q[2] + f.n[2] * 0.003]; }, { one: true }); } };
export function pteruges(G, a, y0, d, len, col, gold, arms = true) {
  const [rx, rz, cz] = body(a.f, y0), n = G.q > 0.6 ? 20 : G.q > 0.45 ? 12 : 9; strips(G, n, (t) => { const an = t * 6.28318, s = Math.sin(an), c = Math.cos(an); return { p: [s * (rx + d), y0, cz + c * (rz + d)], x: [c, 0, -s], d: [s * 0.14, -0.99, c * 0.14], n: [s, 0, c], w: skirtW }; }, 0.072 * 20 / n, len, col, gold);
  if (arms) for (const s of ['L', 'R']) { const sg = s === 'L' ? 1 : -1, o = armPt(s, 0.10), e = armPt(s, 0.9), D = G.nrm(e[0] - o[0], e[1] - o[1], e[2] - o[2]), U = [-D[1] * sg, D[0] * sg, 0], m = G.q > 0.6 ? 8 : G.q > 0.45 ? 5 : 4; strips(G, m, (t) => { const an = lerp(-1.75, 1.75, (t * m + 0.5) / m), c = Math.cos(an), q = Math.sin(an), nn = [U[0] * c, U[1] * c, q], r = a.f ? 0.068 : 0.078; const k = [0, 1, 2].map((j) => armPt(s, 0.26)[j] + nn[j] * r); const X = [-U[0] * q, -U[1] * q, c], cr = (D[1] * X[2] - D[2] * X[1]) * nn[0] + (D[2] * X[0] - D[0] * X[2]) * nn[1] + (D[0] * X[1] - D[1] * X[0]) * nn[2] < 0 ? -1 : 1; return { p: k, x: X.map((v) => v * cr), d: G.nrm(D[0] + nn[0] * 0.14, D[1] + nn[1] * 0.14, D[2] + nn[2] * 0.14), n: nn, w: armW(s, 0.42) }; }, 0.050 * 8 / m, 0.145, col, gold); }
}
/** Пола-престилка от бял плат, извезана в червено: отпред и отзад под пояса. */
const ruchnik = (G, a, yb, fl) => { const { f } = a, pt = (an, y) => { const [rx, rz, cz] = body(f, Math.max(0.86, y)), e = 0.094 + fl * (0.985 - y); return [Math.sin(an) * (rx + e), y, cz + Math.cos(an) * (rz + e)]; }, nv = G.q > 0.6 ? 7 : 4; for (const [c0, y1] of [[0, yb], [Math.PI, yb + 0.04]]) { G.set('#fbf6e8', L.linen, 0, 0, 0.7).bone(skirtW).sheet(4 / G.q, nv / G.q, (u, v) => pt(c0 + (u - 0.5) * 0.92, lerp(0.985, y1, v)), { uv: [2, 3], one: true }); G.set('#ffffff', L.shev2).sheet(4 / G.q, 2 / G.q, (u, v) => { const q = pt(c0 + (u - 0.5) * 0.93, lerp(y1 + 0.15, y1, v)); q[2] += 0.004 * Math.sign(Math.cos(c0)); return q; }, { uv: [3, 1], one: true }); G.set('#b01c1c', L.wool); for (const s of [1, -1]) G.tube(Array.from({ length: 5 }, (_, i) => pt(c0 + s * 0.46, lerp(0.985, y1, i / 4))), 0.0065, { n: 4 }); } };
function foxPelt(G, a) { // лисича кожа през лявото рамо, опашката виси отпред
  const c = '#c4662a', at = strap(G.set(c, L.fur), a.f, [[2.75, 1.10], [2.25, 1.30], [1.72, 1.462], [1.30, 1.478], [0.86, 1.425], [0.52, 1.31], [0.34, 1.19]], 0.040, 0.052, { uv: [2, 5] }); const e = at(0.34, 1.19); G.bone(torsoW).tufts(G.q > 0.6 ? 34 : 14, (t, i) => { const q = i % 2 ? 1 : -1, an = lerp(2.5, 0.4, t), y = t < 0.4 ? lerp(1.2, 1.462, t / 0.4) : lerp(1.462, 1.22, (t - 0.4) / 0.6), p = at(an + q * 0.18, y - q * 0.02); return { p, d: [Math.sin(an) * 0.3, -0.9, Math.cos(an) * 0.3 + 0.1], l: 0.07, r: 0.022, col: i % 5 ? c : '#f2e2c8' }; });
  G.set(c, L.fur).loft([{ c: [e[0], e[1] + 0.02, e[2]], r: 0.026 }, { c: [e[0] - 0.005, e[1] - 0.10, e[2] + 0.020], r: 0.046 }, { c: [e[0] - 0.002, e[1] - 0.22, e[2] + 0.028], r: 0.050 }, { c: [e[0] + 0.006, e[1] - 0.31, e[2] + 0.034], r: 0.036, col: '#f4e6d0' }, { c: [e[0] + 0.012, e[1] - 0.38, e[2] + 0.036], r: 0.003, col: '#fbf2e2' }], { n: 8, uv: [2, 3] });
}
/** Змейова опашка: излиза от кръста през обшит отвор и минава над полата; под плаща. Костите tail1..5 я люлеят (entities-tail.js). */
function tail(G, a) {
  const c = a.scaleC, hi = G.q > 0.6, J = TAILJ, r = [0.062, 0.060, 0.050, 0.039, 0.028, 0.003], n = J.length - 1, at = (u) => { const i = Math.min(n - 1, Math.floor(u)), e = u - i, p0 = J[Math.max(0, i - 1)], p1 = J[i], p2 = J[i + 1], p3 = J[Math.min(n, i + 2)]; return { c: [0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * e + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * e * e + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * e * e * e)), r: lerp(r[i], r[i + 1], e) }; };
  const W = (u) => { const i = Math.min(n - 1, Math.floor(u)), e = u - i, t = B.tail1, prev = i ? t + i - 1 : B.hips, next = Math.min(t + n - 1, t + i + 1); return e < 0.5 ? [[prev, 0.5 - e], [t + i, 0.5 + e]] : [[t + i, 1.5 - e], [next, e - 0.5]]; };
  const m = hi ? 15 : 8, R = [{ c: [0, 0.985, -0.085], rx: 0.056, rz: 0.050, w: [[B.hips, 1]] }]; for (let i = 0; i <= m; i++) { const u = i / m * n, q = at(u); R.push({ c: q.c, rx: q.r, rz: q.r * 0.88, w: W(u), cf: (t) => Math.cos(t) < -0.35 ? mix(c, '#e8c890', 0.65) : u > 3.6 ? shade(c, 0.7) : c }); }
  G.set(c, L.scales, 0.4).loft(R, { n: hi ? 11 : 7, front: [0, 1, -0.6], uv: [3, 10], cap1: true });
  G.set('#e0b870', L.bone, 0.4); for (let u = 0.75; u < 4.7; u += hi ? 0.36 : 0.75) { const q = at(u), e = at(u + 0.05), dy = e.c[1] - q.c[1], dz = e.c[2] - q.c[2], l = Math.hypot(dy, dz) || 1, nn = [0, -dz / l, dy / l]; G.bone(W(u)); horn(G, q.c.map((v, k) => v + nn[k] * q.r * 0.72), [0, nn[1] + dy / l * 0.6, nn[2] + dz / l * 0.6], [0, dy / l, dz / l], 0.030 + q.r * 0.55, 0.008 + q.r * 0.11, { n: 4, k: 2, cols: ['#3a2a1c', '#c89858', '#ffe0a0'] }); }
  { const q = at(0.10), p = at(0.18), v = p.c.map((x, k) => x - q.c[k]), an = Math.atan2(-v[1], -v[2]); G.set(a.torso.accent || '#a81c1c', L.wool).bone(W(0.10)).at(q.c[0], q.c[1], q.c[2], -an, 0).torus([0, 0, 0], 0.064, 0.013, { ax: 'z', n: hi ? 16 : 9, m: hi ? 6 : 4 }).pop(); } // обшитият отвор
}
/** Самодивско було: две ефирни крила от плат по гърба, мърдат с костите на плаща. */
function veil(G, a) {
  const c = a.veilC || '#d4f2ea', hi = G.q > 0.6; for (const s of [1, -1]) { const F = (u, v) => { const x = s * lerp(0.030, 0.150 + 0.16 * v, u), y = 1.44 - 0.045 * u - v * (0.98 - 0.20 * u + 0.05 * Math.sin(u * 9)); return [x, y, -0.128 - 0.05 * smooth(0, 0.25, v) - 0.13 * v * v + 0.016 * Math.sin(u * 8 + v * 3) * v + 0.035 * u * (1 - v)]; }, wf = (u, v) => { const t = v * 3.2; return [[B.chest, Math.max(0, 0.9 - t)], [B.cape1, Math.max(0, 1 - Math.abs(t - 0.75))], [B.cape2, Math.max(0, 1 - Math.abs(t - 1.85))], [B.cape3, Math.max(0, Math.min(1, t - 1.95))]]; }; G.set(c, L.linen, 0.25, 0.10, 0.6).sheet((hi ? 5 : 3) / G.q, (hi ? 8 : 5) / G.q, F, { wf, uv: [2, 4], back: shade(c, 0.85), cf: (u, v) => mix(c, a.hairC, 0.35 * v) }); }
  flowers(G, [[0.150, 1.452, 0.030], [-0.150, 1.452, 0.030]], 0.030, B.chest);
}
const PETAL = ['#f4a8c0', '#ffffff', '#b8a0f0', '#f6e27a'];
export function flowers(G, pts, r, w) { pts.forEach((p, i) => { G.bone(w).at(p[0], p[1], p[2], -0.5, Math.atan2(p[0], p[2] + 0.06), 0); G.set('#4a8a4a', L.plain).coin([0, -r * 0.3, -0.006], r * 0.9, 0.002, 6, 0.5); G.set(PETAL[i % 4], L.plain, 0.1, 0.22).coin([0, 0, 0], r, r * 0.35, 10, 0.55); G.set('#ffe080', L.plain, 0.1, 0.4).ball([0, 0, r * 0.35], r * 0.26, { n: 5, h: 3 }); G.pop(); }); }

/** Знакът на рода върху готовото облекло. */
export function raceGear(G, a) {
  const { f, race, torso: T } = a, st = T.style, fur = st === 'kuker' || st === 'fur', plate = /^(mail|lamellar|leather)$/.test(st), ep = T.ep;
  switch (race) {
    case 'bulgar': if (!fur && !a.cape && !ep) shoulderFur(G, a, f ? '#7a5636' : '#4a3323', f ? 0.94 : 1.02); break;
    case 'slav': if (plate && !ep || st === 'shirt') ruchnik(G, a, f ? 0.44 : 0.50, f ? 0.215 : 0.17); if (f || plate) { G.set('#ffffff', L.shev2).bone(torsoW); band(G, f, 1.470, 0.052, plate ? 0.036 : 0.026, 4, 0.004); } break;
    case 'thracian': { G.set(mix(a.skin, '#ffffff', 0.10), L.shev3, 0.05).bone((x, y) => { const n = smooth(1.470, 1.585, y); return [[B.head, n], [B.chest, 1 - n]]; }); band(G, f, 1.556, 0.024, 0.0045, 3, 0, G.w); if (!fur && !a.cape && !ep) foxPelt(G, a); break; }
    case 'romei': { const gold = '#d6a83a'; if (plate && !ep) pteruges(G, a, 0.735, 0.082, 0.145, '#f0e6d2', gold); G.set(gold, L.metal, 0.95).bone(torsoW); band(G, f, 1.492, 0.034, plate ? 0.040 : 0.026, 4, 0.006); G.set('#8a1c3a', L.plain, 1, 0.12); for (const an of [-0.5, 0, 0.5]) { const [rx, rz, cz] = body(f, 1.44); G.ball([Math.sin(an) * (rx * 0.75 + 0.03), 1.488 - 0.012 * Math.cos(an), cz + Math.cos(an) * (rz * 0.86 + 0.032)], [0.010, 0.012, 0.006], { n: 6, h: 4 }); }
      if (!fur && !a.cape && !ep) { G.set('#5e1c52', L.wool, 0.05); const at = strap(G, f, [[-2.5, 1.02], [-2.0, 1.25], [-1.55, 1.462], [-1.0, 1.455], [-0.5, 1.36], [0.10, 1.22], [0.75, 1.08], [1.25, 1.00]], 0.050, 0.062, { uv: [2, 5] }); const q = at(-1.0, 1.45); G.set(gold, L.metal, 1).bone(torsoW).ball([q[0], q[1], q[2] + 0.012], [0.028, 0.028, 0.012], { n: 9, h: 5 }); } break; }
    case 'zmey': tail(G, a); if (st !== 'kuker' && !ep) for (const s of ['L', 'R']) { const sg = s === 'L' ? 1 : -1, n = G.q > 0.6 ? 3 : 2; for (let i = 0; i < n; i++) { const q = armPt(s, -0.04 + i * 0.15); G.bone(armW(s, 0.1 + i * 0.13)); horn(G, [q[0] + sg * 0.018, q[1] + 0.030, q[2] - 0.010], [sg * 0.55, 0.85, -0.10], [sg * -0.25, 0.35, 0], (f ? 0.075 : 0.100) - i * 0.014, f ? 0.019 : 0.026, { n: 6, k: 3, cols: ['#2a1f18', '#6e5638', '#ffcf80'] }); } } G.set(a.scaleC, L.scales, 0.4).bone((x, y) => { const n = smooth(1.470, 1.585, y); return [[B.head, n], [B.chest, 1 - n]]; }); band(G, f, 1.555, 0.05, 0.004, 4, 0.001, G.w); break;
    case 'samodiva': if (!a.cape && st !== 'kuker') veil(G, a); break;
  }
}
