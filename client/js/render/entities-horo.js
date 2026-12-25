/** Право хоро: стъпалата стъпват по shared/horo.js и стоят на място, ръцете се допират до съседите, водачът върти кърпа. */
import * as THREE from 'three';
import { horoPose, horoBeat, BEAT, STEPS } from '../../../shared/horo.js';
import { Geo, smooth, lerp } from './models-geo.js';
import { L, bodyMaterial } from './models-mat.js';
import { legsTo, armTo } from './entities-gait.js';

const S = Math.sin, C = Math.cos, PI = Math.PI, clamp = (x, a, b) => x < a ? a : x > b ? b : x, angd = (a) => { a = (a + PI) % (2 * PI); if (a < 0) a += 2 * PI; return a - PI; };
const N = STEPS.length, MS = BEAT * 1000, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
// на място: същите стъпки, само че тялото се връща там, откъдето е тръгнало
const STILL = STEPS.map((s, i) => s.d ? [0.24, 0.22, -0.24, -0.22, 0.10, -0.10, 0, 0, 0.20, -0.20, 0, 0][i] ?? 0 : 0), stillAt = (t) => { t = ((t % N) + N) % N; const b = Math.floor(t); let d = 0; for (let i = 0; i < b; i++) d += STILL[i]; return d + STILL[b] * smooth(0, 0.75, t - b); };

/** Крива през ключове [удар, стойност…], затворена на фразата; без прескачане между ключовете. */
function curve(K) {
  const m = K[0].length - 1, n = K.length, out = new Float32Array(m), at = (i, j) => K[((i % n) + n) % n][j], tm = (i) => K[((i % n) + n) % n][0] + Math.floor(i / n) * N;
  const T = K.map((k, i) => { const r = []; for (let j = 1; j <= m; j++) { const a = (at(i, j) - at(i - 1, j)) / (tm(i) - tm(i - 1)), b = (at(i + 1, j) - at(i, j)) / (tm(i + 1) - tm(i)); r.push(a * b <= 0 ? 0 : Math.sign(a) * Math.min(Math.abs(a + b) / 2, 3 * Math.min(Math.abs(a), Math.abs(b)))); } return r; });
  return (t) => { let i = -1; while (i < n - 1 && tm(i + 1) <= t) i++; const h = tm(i + 1) - tm(i), u = (t - tm(i)) / h, u2 = u * u, u3 = u2 * u, A = T[(i + n) % n], B = T[(i + 1) % n]; for (let j = 0; j < m; j++) out[j] = (2 * u3 - 3 * u2 + 1) * at(i, j + 1) + (u3 - 2 * u2 + u) * h * A[j] + (-2 * u3 + 3 * u2) * at(i + 1, j + 1) + (u3 - u2) * h * B[j]; return out; };
}
// височина на таза: пружина в тичането, два подскока, два тропота, клек и висок скок
const BODY = curve([[0.33, .845], [0.93, .935], [1.33, .845], [1.93, .935], [2.33, .845], [2.93, .935], [3.33, .84], [3.90, .93], [4.20, .845], [4.50, .955], [4.76, 1.075], [5.0, .95], [5.20, .845], [5.50, .955], [5.76, 1.10], [6.0, .94], [6.13, .79], [6.55, .905], [6.92, .915], [7.13, .78], [7.60, .90], [7.93, .925], [8.33, .845], [8.93, .935], [9.33, .85], [9.65, .88], [10.03, .70], [10.24, .955], [10.70, 1.36], [11.15, .955], [11.33, .79], [11.68, .93], [11.86, .985]]);
// усукване на таза, наклон напред, вдигане на ръцете 0..1, страничен наклон
const MOOD = curve([[0.3, -.72, .15, .10, .05], [1.3, -.95, .19, 0, .08], [2.3, -.72, .15, .10, .05], [3.3, -.80, .17, 0, .06], [4.2, -.25, .10, .15, -.05], [4.75, -.05, -.10, .45, -.09], [5.2, .15, .10, .15, .05], [5.75, .10, -.12, .48, .09], [6.12, -.12, .26, 0, .02], [6.6, 0, .02, .12, 0], [7.12, .12, .28, 0, -.02], [7.7, -.25, .08, .05, .02], [8.3, -.80, .16, .08, .06], [9.3, -.92, .20, 0, .07], [10.03, -.15, .44, -.05, 0], [10.55, 0, -.24, .95, 0], [11.05, .06, -.18, 1, -.05], [11.35, .08, .16, .55, 0], [11.75, -.30, .04, .2, .03]]);

// ---------- стъпала ----------
// опори: [от, до, къде по пътя, встрани, напред, завъртане]; между тях стъпалото лети през точките [удар, x, y, z, наклон] в осите на модела
const PLANT = [
  [[1.02, 1.80, 1.43, 0.05, 0.10, -0.75], [3.02, 3.76, 3.40, 0.07, 0.08, -0.55], [5.0, 5.52, 5.2, 0.05, 0.02, 0.15], [7.0, 7.82, 7.3, 0.12, 0.10, 0.12], [9.02, 10.26, 9.62, 0.14, 0.02, -0.25]],
  [[0.02, 0.80, 0.43, -0.08, -0.05, -0.65], [2.02, 2.80, 2.43, -0.08, -0.05, -0.65], [4.0, 4.52, 4.2, -0.05, 0.02, -0.25], [6.0, 7.56, 6.4, -0.12, 0.10, -0.15], [8.02, 8.80, 8.43, -0.08, -0.05, -0.65], [10.0, 10.26, 10.35, -0.12, 0.02, -0.15], [11.15, 11.72, 11.3, -0.05, 0.0, -0.1]],
];
const FLY = [
  [[[2.35, .02, .40, .02, .9]], [[4.12, .07, .56, .27, .35], [4.62, .09, .60, .24, .5]], [[6.1, .10, .46, .26, .3], [6.68, .11, .62, .30, .2]], [[8.35, .02, .40, .02, .9]], [[10.70, .12, .72, -.20, 1.25], [11.0, .08, .74, .34, .5], [11.24, .05, .93, .70, -.1], [11.50, .06, .62, .52, .15], [12.05, .05, .34, .05, .7]]],
  [[[1.35, -.06, .40, .02, .9]], [[3.35, -.06, .42, .05, .9]], [[5.1, -.10, .56, .27, .35], [5.66, -.11, .66, .28, .3]], [[7.8, -.10, .16, .05, .4]], [[9.40, -.07, .36, .02, .8]], [[10.70, -.13, .74, -.20, 1.25], [10.98, -.08, .28, .02, .5]], [[11.87, -.09, .14, .02, .5]]],
];
const ftA = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, ftB = { ...ftA }, FT = [ftA, ftB], w0_ = { x: 0, z: 0, yaw: 0 }, m0 = { x: 0, z: 0 }, m1 = { x: 0, z: 0 };
const toModel = (o, wx, wz, out) => { const p = o.g.position, a = o.yawS, dx = (wx - p.x) / o.M.scale, dz = (wz - p.z) / o.M.scale; out.x = dx * C(a) - dz * S(a); out.z = dz * C(a) + dx * S(a); };
/** Опора q от фраза ph → точка в осите на модела (стои на едно място в света). */
function spot(o, h, q, ph, ground, out) {
  const t = Math.max(0, ph * N + q[2]), p = horoPose(h, h.t0 + t * MS), s = o.M.scale, ox = q[3] - (h.still ? stillAt(t) : 0), oz = q[4], wx = p.x + (ox * C(p.yaw) + oz * S(p.yaw)) * s, wz = p.z + (oz * C(p.yaw) - ox * S(p.yaw)) * s;
  toModel(o, wx, wz, out); out.y = ground ? clamp((ground(wx, wz) - o.g.position.y) / s, -0.25, 0.25) : 0; out.yaw = angd(p.yaw + q[5] * (h.still ? 0.35 : 1) - o.yawS); return out;
}
function footAt(o, h, i, ph, t, amp, ground, out) {
  const P = PLANT[i], n = P.length; let a = -1; for (let j = 0; j < n; j++) if (P[j][0] <= t) a = j;
  let pa = ph; if (a < 0) { a = n - 1; pa = ph - 1; } const A = P[a], off = (pa - ph) * N; spot(o, h, A, pa, ground, m0);
  if (t < A[1] + off) { const u = (t - A[0] - off) / (A[1] - A[0]); out.x = m0.x; out.y = m0.y; out.z = m0.z; out.yaw = m0.yaw; out.pitch = 0.62 * smooth(0.55, 1, u); return; }
  // полет: гладка крива от опората през ключовете до следващата опора
  const b = (a + 1) % n, pb = b ? pa : pa + 1, B = P[b], F = FLY[i][a], t0 = A[1] + off, t1 = B[0] + (pb - ph) * N; spot(o, h, B, pb, ground, m1); const u = clamp((t - t0) / (t1 - t0), 0, 1), still = h.still ? stillAt(t) : 0;
  const m = F.length + 2, T = (j) => j === 0 ? t0 : j === m - 1 ? t1 : F[j - 1][0] + off, G = (j, c) => j === 0 ? c === 1 ? m0.x : c === 2 ? m0.y + 0.03 : c === 3 ? m0.z : 0.62 : j === m - 1 ? c === 1 ? m1.x : c === 2 ? m1.y : c === 3 ? m1.z : -0.05 : c === 1 ? F[j - 1][1] * 1 - still : c === 2 ? m0.y + (F[j - 1][2]) * (0.55 + 0.45 * amp) : F[j - 1][c];
  let j = 0; while (j < m - 2 && T(j + 1) <= t) j++; const h1 = T(j + 1) - T(j), v = clamp((t - T(j)) / h1, 0, 1), v2 = v * v, v3 = v2 * v, tan = (q, c) => q === 0 || q === m - 1 ? 0 : (G(q + 1, c) - G(q - 1, c)) / (T(q + 1) - T(q - 1));
  const val = (c) => (2 * v3 - 3 * v2 + 1) * G(j, c) + (v3 - 2 * v2 + v) * h1 * tan(j, c) + (-2 * v3 + 3 * v2) * G(j + 1, c) + (v3 - v2) * h1 * tan(j + 1, c); out.x = val(1); out.y = Math.max(val(2), Math.min(m0.y, m1.y)); out.z = val(3); out.pitch = val(4); out.yaw = m0.yaw + angd(m1.yaw - m0.yaw) * smooth(0, 1, u);
}
const mids = { x: 0, y: 0, z: 0 };
/** Общата точка, в която се държат slot и slot+1 (еднаква за двамата). up 0..1: ръцете горе; air: колко е подскочил кръгът. */
function grip(h, now, slot, sw, up, air, ground, y) {
  const a = horoPose(h, now, slot), b = horoPose(h, now, slot + 1), ax = a.x + 0.20 * C(a.yaw), az = a.z - 0.20 * S(a.yaw), bx = b.x - 0.20 * C(b.yaw), bz = b.z + 0.20 * S(b.yaw), f = 0.05 + sw + 0.24 * S(PI * clamp(up, 0, 1)) + 0.05 * up, m = (a.yaw + angd(b.yaw - a.yaw) / 2), half = Math.hypot(ax - bx, az - bz) / 2;
  mids.x = (ax + bx) / 2 + S(m) * f; mids.z = (az + bz) / 2 + C(m) * f; const gy = ground ? (ground(a.x, a.z) + ground(b.x, b.z)) / 2 : y, len = Math.sqrt(Math.max(0.03, 0.245 - half * half - f * f)); mids.y = (Math.abs(gy - y) < 0.4 ? gy : y) + 1.36 + air - len * C(PI * clamp(up, 0, 1) * 0.92); return mids;
}
const tp = { x: 0, z: 0 };
/** Позата. w: тегло; now: сървърно време в ms. */
export function horoPoseBody(o, P, dt, w, now) {
  const h = o.hh2, g = o.gait, G = o.ground, sc = o.M.scale; if (!h || !g) return; const { beat: b, k, phrase } = horoBeat(h, now), t = b + k, sd = (o.seed * 7.31) % 1, sd2 = (o.seed * 3.77) % 1, wm = o.M.a?.f ? 0.8 : 1, amp = (0.80 + 0.40 * sd) * wm, w0 = 1 - w;
  // всеки е с малко различен характер: височина на коленете, поклащане, малко закъснение в раменете
  const y0 = BODY(t)[0], y = 0.905 + (y0 - 0.905) * (y0 > 0.96 && t < 10 ? amp : 0.92 + 0.16 * sd), m = MOOD(((t - 0.10 * sd2) + N) % N), tw = m[0] * (h.still ? 0.3 : 1) * (0.85 + 0.3 * sd), fw = m[1] * (0.85 + 0.35 * sd2), up = m[2], sd3 = m[3], T = now / 1000;
  const thump = t >= 6 && t < 7 ? Math.exp(-(t - 6) * 7) : t >= 7 && t < 8 ? Math.exp(-(t - 7) * 7) : t >= 11.15 ? 0.7 * Math.exp(-(t - 11.15) * 7) : 0, jolt = thump * S(T * 74) * 0.020, sh = S(t * PI * 2 + sd * 2) * (0.055 + 0.05 * sd2), sway = S(t * PI) * (0.012 + 0.014 * sd);
  o.hvy = dt > 0 ? clamp((y - (o.hy ?? y)) / dt, -4, 4) * w : 0; o.hy = y;
  for (const i of [0, 1, 2, 3]) { const q = P.q, a = i * 4; q[a] *= w0; q[a + 1] *= w0; q[a + 2] *= w0; q[a + 3] = q[a + 3] * w0 + (q[a + 3] < 0 ? -w : w); const l = Math.hypot(q[a], q[a + 1], q[a + 2], q[a + 3]) || 1; for (let j = 0; j < 4; j++) q[a + j] /= l; }
  P.t[0] = P.t[0] * w0 + w * (sway + jolt - (h.still ? stillAt(t) : 0)); P.t[1] = P.t[1] * w0 + w * (y + jolt * 0.6); P.t[2] = P.t[2] * w0 - w * 0.10 * fw;
  P.addE(0, fw * 0.45 * w, tw * w, (sway * 1.5 + sd3 * 0.6) * w); P.addE(1, fw * 0.35 * w, -tw * 0.30 * w, -sway * 1.4 * w); P.addE(2, (fw * 0.20 - 0.03) * w, (-tw * 0.44 + sh * 0.9) * w, (sh * 0.75 - sd3 * 0.5) * w);
  const yell = o.hYell > now - 700 ? 1 : 0; P.addE(3, (-fw * 0.72 - 0.06 + 0.10 * C(t * PI * 2) * (0.6 + sd) - 0.22 * clamp(up, 0, 1) - 0.12 * yell) * w, (-tw * 0.06 + 0.24 * S(T * 0.9 + sd * 9)) * w, (0.10 * S(t * PI + sd * 3) - sh * 0.5) * w);
  // раменете подскачат с тропота и с ръцете
  for (const [i, s] of [[4, 1], [8, -1]]) P.t[i * 3 + 1] += w * (0.012 * S(t * PI * 2 + (s > 0 ? 0 : 1.6)) + 0.03 * clamp(up, 0, 1) - 0.02 * thump);
  const ft = Math.max(0, t - 0.05 * sd2), lg = o.M?.a, a2 = (0.85 + 0.3 * sd) * (lg && (lg.f || lg.torso?.style === 'robe') ? 0.1 : 1); /* дългата пола държи коляното по-ниско */ footAt(o, h, 0, phrase, ft, a2 * wm, G, ftA); footAt(o, h, 1, phrase, ft, a2 * wm, G, ftB); legsTo(o, g, P, dt, w, FT);
  // ръце
  P.solve(0, 12); const sw = 0.17 * S(t * PI) * (1 - clamp(up, 0, 1)), air = Math.max(0, y0 - 0.95) * 0.95 - Math.max(0, 0.86 - y0) * 0.6, py = o.g.position.y, H = (i) => { const q = grip(h, now, i, sw, up, air, G, py); toModel(o, q.x, q.z, tp); return (q.y - py) / sc; };
  const nl = o.hNl = damp(o.hNl ?? 0, o.hasL ? 1 : 0, 6, dt), nr = o.hNr = damp(o.hNr ?? 0, o.hasR ? 1 : 0, 6, dt), lo = 1 - 2 * clamp(up, 0, 1);
  if (nl > 0.01) { const y1 = H(h.slot); armTo(P, 0, tp.x, y1, tp.z, 0.35, -0.6, -0.9 + 0.4 * up, w * nl); }
  if (nl < 0.99) { const u2 = clamp(up, 0, 1); armTo(P, 0, P.w[12] + lerp(0.225, 0.40, u2), P.w[13] + lerp(0.085, 0.82, u2), 0.045 + 0.06 * u2, 1, 0.05, -0.75 * lo - 0.2, w * (1 - nl)); } // последният: ръка на кръста, на скока горе
  if (nr > 0.01) { const y1 = H(h.slot - 1); armTo(P, 1, tp.x, y1, tp.z, -0.35, -0.6, -0.9 + 0.4 * up, w * nr); }
  if (nr < 0.99) { const wild = o.hWild = damp(o.hWild ?? 0, phrase % 2, 5, dt), a = t * PI * (wild > 0.5 ? 2 : 1), r = 0.07 + 0.13 * wild; armTo(P, 1, P.w[2 * 16 + 12] - 0.40 + 0.10 * wild + r * C(a), P.w[13] + 0.74 + 0.10 * wild + (0.05 + 0.03 * wild) * S(a * (wild > 0.5 ? 1 : 2)) - 0.05 * (1 - y0), 0.16 + r * S(a), -0.9, -0.6, -0.2, w * (1 - nr)); }
  const hid = Math.max(0.001, 1 - smooth(0.15, 0.6, w)); P.s[7] = P.s[11] = hid; o.hHid = true;
}
const HITS = [[0.02, 0.35, 1], [1.02, 0.35, 0], [2.02, 0.35, 1], [3.02, 0.35, 0], [6.0, 1.25, 1], [7.0, 1.35, 0], [8.02, 0.35, 1], [9.02, 0.35, 0], [10.26, 0.6, 1], [11.15, 1.0, 1]];

/** Общата грижа за хорото: кой с кого е хванат, къде е тялото, кърпите. */
export function createHoro({ scene, ents, vfx, say }) {
  const rings = new Map(), cloths = new Map(), v = new THREE.Vector3(); let any = false;
  const key = (h) => h.x.toFixed(2) + '/' + h.z.toFixed(2) + '/' + h.t0;
  /** Прах от тропота и „И-ху!“ на всяка втора фраза. */
  function stamp(o, h, now, ground) {
    const { beat, k, phrase } = horoBeat(h, now), T = phrase * N + beat + k, L = o.hT; o.hT = T; if (L == null || T - L > 2 || T <= L) return;
    for (const [at, f, i] of HITS) { const x = phrase * N + at; if (L >= x || T < x) continue; const s = i ? -0.11 : 0.11, a = o.yawS, p = o.g.position, X = p.x + s * C(a) + 0.12 * S(a), Z = p.z - s * S(a) + 0.12 * C(a), Y = ground?.(X, Z) ?? p.y; if (f < 0.5) { if (o.dist < 14) vfx?.emit(X, Y + 0.05, Z, (Math.random() - 0.5) * 0.5, 0.35, (Math.random() - 0.5) * 0.5, vfx.SP.smoke, '#b09a78', 0.14, 0.5, 0.45, { add: 0, a: 0.32 }); } else if (vfx) for (let q = 0, m = o.dist < 14 ? 7 : 3; q < m; q++) { const e = q / m * 6.28 + Math.random(), r = (0.9 + Math.random() * 0.8) * f; vfx.emit(X + S(e) * 0.08, Y + 0.05, Z + C(e) * 0.08, S(e) * r, 0.25 + Math.random() * 0.5, C(e) * r, vfx.SP.smoke, '#b39c78', 0.18, 0.55 * f, 0.5 + Math.random() * 0.25, { add: 0, a: 0.42, drag: 3.2, g: 0.6 }); } }
    if (phrase % 2 && L < phrase * N + 10.3 && T >= phrase * N + 10.3) { const n = Math.max(1, h.n || 1); if (h.slot === (phrase * 7 + (phrase >> 1)) % n || n === 1) { o.hYell = now; say?.(o, 'yell'); } }
  }
  return {
    /** В началото на кадъра, преди движението. */
    begin(dt, now, selfId, ground) {
      any = false; for (const r of rings.values()) r.length = 0;
      for (const o of ents.values()) {
        const h = o.anim === 'dance' && o.M?.type === 'human' && !o.mounted && !(o.deadT > 0) ? o.e.horo : null; if (!h) { o.hvy = 0; o.hT = null; if (o.hw) { o.hw = Math.max(0, o.hw - dt * 3.2); if (!o.hw) { o.hh2 = null; o.hNl = o.hNr = 0; } else any = true; } continue; }
        any = true; if (o.hv !== h.ver) { o.hv = h.ver; if (o.hs) o.hs = 0.12; } o.hh2 = h; const q = horoPose(h, now), p = o.g.position; if (o.id !== selfId && !h.still) { const dx = q.x - p.x, dz = q.z - p.z; if (dx * dx + dz * dz < 0.64) { const e = o.hs = Math.min(1, (o.hs || 0) + dt * 2.5); p.x += dx * e; p.z += dz * e; if (e > 0.99) { const y = ground?.(q.x, q.z); if (Math.abs(y - p.y) < 0.6) p.y = damp(p.y, y, 18, dt); } } else o.hs = 0; }
        const near = h.still || (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 0.5; o.hw = clamp((o.hw || 0) + (near ? dt * 2.2 : -dt * 3), 0, 1); o.yaw = q.yaw; if (o.hw > 0) o.yawS += angd(q.yaw - o.yawS) * Math.min(1, dt * 10 + o.hw * o.hw);
        if (!h.still && o.hw > 0.2) { const K = key(h); let r = rings.get(K); if (!r) rings.set(K, r = []); r[h.slot] = o; }
        if (o.hw > 0.6 && o.dist < 32) stamp(o, h, now, ground); else o.hT = null;
      }
      if (!any) return; for (const [K, r] of rings) { if (!r.length) { rings.delete(K); continue; } for (let i = 0; i < r.length; i++) if (r[i]) { r[i].hasR = i > 0 && !!r[i - 1]; r[i].hasL = !!r[i + 1]; } }
      for (const o of ents.values()) if (o.hw && o.hh2?.still) o.hasL = o.hasR = false;
    },
    /** След позите: кърпата в ръката на водача. */
    end(dt) {
      if (!any && !cloths.size) return; let n = 0; for (const o of ents.values()) { if (!o.hw || o.hw < 0.35 || !o.h || o.hasR || o.dist > 45 || n >= 4 || o.hh2.slot > 0 && !o.hh2.still) continue; n++; let c = cloths.get(o.id); if (!c) cloths.set(o.id, c = kerchief(scene)); c.used = 1; o.h.pose.point(10, -0.10, -0.03, 0.02, v); v.multiplyScalar(o.M.scale).add(o.h.mesh.position); const a = o.yawS, x = v.x * C(a) + v.z * S(a), z = v.z * C(a) - v.x * S(a); v.set(x, v.y, z).add(o.g.position); c.update(dt, v, 1); }
      for (const [id, c] of cloths) { if (!c.used) { c.dispose(); cloths.delete(id); } c.used = 0; }
    },
    get rings() { return rings; },
  };
}

// ---------- кърпа ----------
const M = 6, CL = 0.075;
/** Бяла везана кърпа: дребна верижна тъкан, закачена с единия край в ръката. */
export function kerchief(scene) {
  const G = new Geo(1); G.set('#f6f0e2', L.linen, 0, 0, 1); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { if (j === M - 1 || i === 0 || i === M - 1) G.set('#ffffff', L.shev1); else G.set('#f8f2e6', L.linen); G.vert(i * CL, -j * CL, 0, i / (M - 1) * 1.5, j / (M - 1) * 1.5, undefined, 0); }
  for (let j = 0; j < M - 1; j++) for (let i = 0; i < M - 1; i++) { const a = j * M + i; G.quad(a, a + M, a + M + 1, a + 1); G.quad(a, a + 1, a + M + 1, a + M); } const geo = G.build(false); for (let i = 0; i < M * M; i++) geo.attributes.color.setW(i, 255); const m = new THREE.Mesh(geo, bodyMaterial); m.frustumCulled = false; m.castShadow = true; scene.add(m);
  const p = new Float32Array(M * M * 3), o = new Float32Array(M * M * 3), pos = geo.attributes.position, nor = geo.attributes.normal; let on = false;
  const link = (a, b, r) => { let dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2]; const d = Math.hypot(dx, dy, dz) || 1e-4, k = (d - r) / d * 0.5; const fa = a === 0 ? 0 : b === 0 ? 2 : 1, fb = b === 0 ? 0 : a === 0 ? 2 : 1; dx *= k; dy *= k; dz *= k; p[a] += dx * fa; p[a + 1] += dy * fa; p[a + 2] += dz * fa; p[b] -= dx * fb; p[b + 1] -= dy * fb; p[b + 2] -= dz * fb; };
  return { mesh: m, used: 0, update(dt, v, s) {
    if (!on) { on = true; for (let i = 0; i < M * M; i++) { p[i * 3] = o[i * 3] = v.x + (i % M) * 0.02; p[i * 3 + 1] = o[i * 3 + 1] = v.y - Math.floor(i / M) * CL; p[i * 3 + 2] = o[i * 3 + 2] = v.z; } }
    const h = Math.min(dt, 0.04) / 2; for (let q = 0; q < 2; q++) { for (let i = 3; i < p.length; i += 3) for (let j = 0; j < 3; j++) { const c = p[i + j]; p[i + j] = c + (c - o[i + j]) * 0.965 - (j === 1 ? 7 * h * h : 0); o[i + j] = c; } p[0] = v.x; p[1] = v.y; p[2] = v.z; for (let r = 0; r < 4; r++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = (j * M + i) * 3; if (i < M - 1) link(a, a + 3, CL * s); if (j < M - 1) link(a, a + M * 3, CL * s); if (i < M - 1 && j < M - 1) link(a, a + (M + 1) * 3, CL * 1.414 * s); } }
    pos.array.set(p); pos.needsUpdate = true; for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = (j * M + Math.max(0, i - 1)) * 3, b = (j * M + Math.min(M - 1, i + 1)) * 3, c = (Math.max(0, j - 1) * M + i) * 3, d = (Math.min(M - 1, j + 1) * M + i) * 3; const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[c], vy = p[d + 1] - p[c + 1], vz = p[d + 2] - p[c + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } let l = 0.8 / (Math.hypot(nx, ny, nz) || 1); nx *= l; ny = ny * l + 0.6; nz *= l; l = 1 / Math.hypot(nx, ny, nz); nor.setXYZ(j * M + i, nx * l, ny * l, nz * l); } nor.needsUpdate = true;
  }, dispose() { scene.remove(m); geo.dispose(); } };
}
