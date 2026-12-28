// Походка: смес от записани цикли според скоростта, фаза според изминатия път, заключени стъпала, крака по терена.
import { clips, addClip } from './models-rig.js';
import { smooth } from './models-geo.js';

const S = Math.sin, C = Math.cos, TAU = Math.PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x, fr1 = (x) => x - Math.floor(x);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), angd = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const NODE = [1.5, 3.2, 6, 9], W = [0, 0, 0, 0];
const foot = () => ({ on: false, x: 0, z: 0, yaw: 0, ox: 0, oz: 0, oy: 0, h: 0, s: -1, fx: 0, fz: 0, fy: 0, lift: 0 });
export const gaitState = () => ({ L: foot(), R: foot(), duty: 0.6, k: 1, back: false, wBack: 0, ik: 0, pel: 0, idle: true, sx: 0, sz: 0, vx: 0, vz: 0, af: 0, as: 0, adv: 0, still: 0, gp: 0, gr: 0, cap: false });

/** Видимото тяло следва истинското място с малка инерция: тръгва и спира с тежест, без да изостава при равен ход. */
export function rootLag(o, g, dt, dx, dz, on) {
  if (!on || dt <= 0 || dx * dx + dz * dz > 4) { g.sx = g.sz = 0; g.vx = dt > 0 && on ? 0 : 0; g.vz = 0; g.af = damp(g.af, 0, 8, dt); g.as = damp(g.as, 0, 8, dt); g.adv += Math.min(1, Math.hypot(dx, dz)); return; }
  const n = Math.min(6, Math.ceil(dt / 0.0125)), h = Math.min(dt, 0.075) / n, px = dx / dt, pz = dz / dt, w = 12.5, ox = g.vx, oz = g.vz, bx = g.sx, bz = g.sz;
  for (let i = 0; i < n; i++) { g.vx += (-w * w * g.sx + 2 * w * (px - g.vx)) * h; g.vz += (-w * w * g.sz + 2 * w * (pz - g.vz)) * h; g.sx += (g.vx - px) * h; g.sz += (g.vz - pz) * h; }
  g.sx = clamp(g.sx, -0.3, 0.3); g.sz = clamp(g.sz, -0.3, 0.3); g.adv += Math.hypot(dx + g.sx - bx, dz + g.sz - bz);
  const ax = (g.vx - ox) / dt, az = (g.vz - oz) / dt, a = o.yawS; g.af = damp(g.af, clamp(ax * S(a) + az * C(a), -45, 45), 16, dt); g.as = damp(g.as, clamp(ax * C(a) - az * S(a), -45, 45), 16, dt);
}

/** Тегла на походката и фаза. adv: изминат път в мерните единици на скелета. */
export function gait(o, g, sp, adv, dt, ma) {
  const c = clips; if (!c.jog) return;
  // напред, встрани или назад (с хистерезис, за да не трепка на границата)
  const am = Math.abs(ma); if (sp > 0.4) g.back = g.back ? am > 1.55 : am > 1.85; if (g.back) ma = angd(ma + Math.PI); g.wBack = damp(g.wBack, g.back ? 1 : 0, 12, dt); o.legYaw = damp(o.legYaw, clamp(ma, -1.85, 1.85), 11, dt);
  let i = 0; while (i < 3 && sp > NODE[i]) i++; W[0] = W[1] = W[2] = W[3] = 0; if (i === 0) W[0] = 1; else { const f = clamp((sp - NODE[i - 1]) / (NODE[i] - NODE[i - 1]), 0, 1); W[i] = f; W[i - 1] = 1 - f; }
  let cyc = 0, duty = 0; for (let j = 0; j < 4; j++) { const q = j === 0 ? c.walk : j === 1 ? c.jog : j === 2 ? c.run : c.sprint; cyc += W[j] * q.speed * q.dur; duty += W[j] * q.ds; }
  let k = sp < 1.5 ? 0.6 + 0.4 * sp / 1.5 : sp > 9 ? Math.min(1.2, Math.sqrt(sp / 9)) : 1; k *= 1 - 0.22 * Math.min(1, Math.abs(o.legYaw) / 1.4);
  const wj = smooth(1.6, 3.0, sp), kb = clamp(sp / 1.2, 0.6, 1.45), kj = clamp(sp / 3.2, 0.9, 1.3), cb = (1 - wj) * 1.2 * kb + wj * c.jog.speed * c.jog.dur * kj, b = g.wBack; g.wj = wj;
  g.k = k * (1 - b) + b * ((1 - wj) * kb + wj * kj); g.duty = duty * (1 - b) + b * (0.6 + (c.jog.ds - 0.6) * wj); o.phase = fr1(o.phase + adv / Math.max(0.5, cyc * k * (1 - b) + cb * b));
}
export function addGait(o, g, A0, W0, w, sk) {
  if (w < 0.001) return; const c = clips, b = g.wBack, f = w * (1 - b), p = o.phase; const wk = sk ? c.walkSk : c.walk;
  addClip(A0, W0, wk, p * wk.dur, f * W[0]); addClip(A0, W0, c.jog, p * c.jog.dur, f * W[1]); addClip(A0, W0, c.run, p * c.run.dur, f * W[2]); addClip(A0, W0, c.sprint, p * c.sprint.dur, f * W[3]);
  if (b > 0.01) { addClip(A0, W0, c.back, p * c.back.dur, w * b * (1 - g.wj)); addClip(A0, W0, c.jog, fr1(c.jog.ds - p) * c.jog.dur, w * b * g.wj); }
}

// ---------- крака ----------
const A = [new Float32Array(3), new Float32Array(3)], B = [new Float32Array(3), new Float32Array(3)], F = [new Float32Array(4), new Float32Array(4)], T = new Float32Array(4), U = new Float32Array(4), QH = new Float32Array(4), QT = new Float32Array(4), QS = new Float32Array(4);
const mul = (o, a, b) => { const ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3]; o[0] = aw * bx + ax * bw + ay * bz - az * by; o[1] = aw * by - ax * bz + ay * bw + az * bx; o[2] = aw * bz + ax * by - ay * bx + az * bw; o[3] = aw * bw - ax * bx - ay * by - az * bz; return o; };
const imul = (o, a, b) => { U[0] = -a[0]; U[1] = -a[1]; U[2] = -a[2]; U[3] = a[3]; return mul(o, U, b); }; // a⁻¹·b
const loc = (o, P, i) => { const q = P.q, a = i * 4; o[0] = q[a]; o[1] = q[a + 1]; o[2] = q[a + 2]; o[3] = q[a + 3]; return o; };
const put = (P, i, v) => { const q = P.q, a = i * 4, l = 1 / (Math.hypot(v[0], v[1], v[2], v[3]) || 1); q[a] = v[0] * l; q[a + 1] = v[1] * l; q[a + 2] = v[2] * l; q[a + 3] = v[3] * l; };
const arc = (o, ax, ay, az, bx, by, bz) => { const l = 1 / Math.sqrt((ax * ax + ay * ay + az * az) * (bx * bx + by * by + bz * bz) || 1); o[0] = (ay * bz - az * by) * l; o[1] = (az * bx - ax * bz) * l; o[2] = (ax * by - ay * bx) * l; o[3] = 1 + (ax * bx + ay * by + az * bz) * l; const n = 1 / (Math.hypot(o[0], o[1], o[2], o[3]) || 1); o[0] *= n; o[1] *= n; o[2] *= n; o[3] *= n; return o; };
const L0 = new Float32Array(4);
/** Запомня къде клиповете искат стъпалата, преди тялото да се наклони. */
export function legsCapture(P) {
  P.solve(0, 1); P.solve(12, 20); const w = P.w; loc(QH, P, 0);
  for (let i = 0; i < 2; i++) { const t = 12 + i * 4, a = (t + 2) * 16 + 12, b = (t + 3) * 16 + 12; for (let j = 0; j < 3; j++) { A[i][j] = w[a + j]; B[i][j] = w[b + j]; } mul(QT, QH, loc(L0, P, t)); mul(QS, QT, loc(L0, P, t + 1)); mul(F[i], QS, loc(L0, P, t + 2)); }
}
/** Заключва опорните стъпала, прави крачки на място, нагажда краката към терена и ги свързва с таза. wl: тегло 0..1. */
export function legsApply(o, g, P, dt, wl, ground, kid) {
  const a = o.yawS, ca = C(a), sa = S(a), sc = o.M.scale * P.k, p = o.g.position, X = p.x + g.sx, Z = p.z + g.sz, mv = o.wMove, idle = mv < 0.45, enter = idle && !g.idle; g.idle = idle; const lk = kid || 1;
  const ty = o.legYaw * mv, ct = C(ty), st = S(ty), ks = 1 + (g.k - 1) * mv; let use = false;
  let gh = 0; if (ground) { gh = ground(p.x, p.z) - p.y; use = Math.abs(gh) < 0.35; }
  let gp = 0, gr = 0; if (use) { const e = 0.28, f = ground(X + sa * e, Z + ca * e), r = ground(X + ca * e, Z - sa * e), m = p.y + gh; gp = clamp(-Math.atan((f - m) / e), -0.6, 0.6); gr = clamp(Math.atan((r - m) / e), -0.5, 0.5); } g.gp = damp(g.gp, gp, 14, dt); g.gr = damp(g.gr, gr, 14, dt);
  let hmin = 1e9;
  for (let i = 0; i < 2; i++) {
    const f = i ? g.R : g.L, h = i ? g.L : g.R, q = F[i], AA = A[i], BB = B[i];
    if (kid) for (let j = 0; j < 3; j++) BB[j] *= kid;
    // дължина и посока на крачката
    const dz = BB[2] * (ks - 1); BB[2] += dz; const x = BB[0], z = BB[2]; BB[0] = x * ct + z * st; BB[2] = z * ct - x * st;
    if (Math.abs(ty) > 0.01) { T[0] = 0; T[1] = S(ty / 2); T[2] = 0; T[3] = C(ty / 2); mul(q, T, q); }
    // място в света
    const wx = X + sc * (BB[0] * ca + BB[2] * sa), wz = Z + sc * (BB[2] * ca - BB[0] * sa), wy = a + ty; f.lift = 0;
    if (!idle) {
      const on = fr1(o.phase + i * 0.5) < g.duty * 0.97 && mv > 0.5; if (on && !f.on) { f.x = wx + f.ox; f.z = wz + f.oz; f.yaw = wy + f.oy; } f.on = on; f.s = -1;
      if (on) { let ex = f.x - wx, ez = f.z - wz; const l = Math.hypot(ex, ez), mx = 0.26 * sc; if (l > mx) { ex *= mx / l; ez *= mx / l; f.x = wx + ex; f.z = wz + ez; } f.ox = ex; f.oz = ez; f.oy = clamp(angd(f.yaw - wy), -0.7, 0.7); }
      else { const e = Math.exp(-dt * 13); f.ox *= e; f.oz *= e; f.oy *= e; }
    } else {
      if (enter || !f.on) { f.x = wx + f.ox; f.z = wz + f.oz; f.yaw = wy + f.oy; f.on = true; f.s = -1; }
      if (f.s >= 0) { f.s += dt / (0.27 - 0.09 * Math.min(1, Math.hypot(f.fx, f.fz) * 3)); const e = 1 - smooth(0, 1, Math.min(1, f.s)); f.ox = f.fx * e; f.oz = f.fz * e; f.oy = f.fy * e; f.lift = 0.065 * S(Math.min(1, f.s) * Math.PI) * Math.min(1, 0.35 + Math.hypot(f.fx, f.fz) * 4); if (f.s >= 1) { f.s = -1; } f.x = wx + f.ox; f.z = wz + f.oz; f.yaw = wy + f.oy; }
      else { f.ox = f.x - wx; f.oz = f.z - wz; f.oy = angd(f.yaw - wy); if (Math.abs(f.oy) > 0.85) { f.oy = clamp(f.oy, -0.85, 0.85); f.yaw = wy + f.oy; } const l = Math.hypot(f.ox, f.oz), l2 = Math.hypot(h.ox, h.oz) + Math.abs(h.oy) * 0.2, my = l + Math.abs(f.oy) * 0.2; if (l > 0.34 * sc) { const e = 0.34 * sc / l; f.ox *= e; f.oz *= e; f.x = wx + f.ox; f.z = wz + f.oz; } if (h.s < 0 || h.s > 0.6) if ((l > 0.055 * sc || Math.abs(f.oy) > 0.42) && (my >= l2 || h.s > 0.6)) { f.s = 0; f.fx = f.ox; f.fz = f.oz; f.fy = f.oy; } }
    }
    const kx = (f.ox * ca - f.oz * sa) / sc * wl, kz = (f.oz * ca + f.ox * sa) / sc * wl;
    // завъртане на стъпалото около топката
    if (Math.abs(f.oy) > 0.005) { const y = f.oy * wl; T[0] = 0; T[1] = S(y / 2); T[2] = 0; T[3] = C(y / 2); mul(q, T, q); }
    BB[0] += kx; BB[2] += kz; BB[1] += f.lift * wl;
    // терен
    let th = 0; if (use) th = clamp((ground(X + sc * (BB[0] * ca + BB[2] * sa), Z + sc * (BB[2] * ca - BB[0] * sa)) - p.y) / sc, -0.4, f.on ? 0.4 : 0.16); f.h = damp(f.h, th, idle ? 14 : 22, dt); const by = BB[1]; BB[1] += f.h * wl; if (f.h < hmin) hmin = f.h;
    if (Math.abs(g.gp) + Math.abs(g.gr) > 0.02) { const e = wl * (1 - smooth(0.05, 0.25, by)), px = g.gp * e, pz = g.gr * e; T[0] = S(px / 2); T[1] = 0; T[2] = S(pz / 2); T[3] = 1; const n = 1 / Math.hypot(T[0], T[2], 1); T[0] *= n; T[2] *= n; T[3] *= n; mul(q, T, q); }
    const ox = 0, oy = -0.07 * lk, oz = 0.135 * lk, tx = 2 * (q[1] * oz - q[2] * oy), ty2 = 2 * (q[2] * ox - q[0] * oz), tz = 2 * (q[0] * oy - q[1] * ox); AA[0] = BB[0] - (ox + q[3] * tx + q[1] * tz - q[2] * ty2); AA[1] = BB[1] - (oy + q[3] * ty2 + q[2] * tx - q[0] * tz); AA[2] = BB[2] - (oz + q[3] * tz + q[0] * ty2 - q[1] * tx);
  }
  reach(o, g, P, dt, wl, lk, idle, hmin, ty * mv);
}
/** Таз: надолу към по-ниското стъпало и докъдето краката стигат; после коленете. */
function reach(o, g, P, dt, wl, lk, idle, hmin, side) {
  let low = 0, need = 0;
  P.solve(0, 1); P.solve(12, 20); const w = P.w, l1 = 0.4301 * lk, l2 = 0.4011 * lk, mx = (l1 + l2) * 0.9985; low = idle ? hmin : hmin * 0.75;
  for (let i = 0; i < 2; i++) { const H = (12 + i * 4) * 16 + 12, AA = A[i], dx = AA[0] - w[H], dz = AA[2] - w[H + 2], v = Math.sqrt(Math.max(0.05, mx * mx - dx * dx - dz * dz)), over = w[H + 1] + low - AA[1] - v; if (over > need) need = over; }
  g.pel = damp(g.pel, clamp((low - Math.min(need, 0.2)) * wl, -0.45, 0.12), idle ? 16 : 26, dt); P.t[1] += g.pel;
  loc(QH, P, 0);
  for (let i = 0; i < 2; i++) {
    const t = 12 + i * 4, H = t * 16 + 12, K = H + 16, N = H + 32, AA = A[i]; const hx = w[H], hy = w[H + 1] + g.pel, hz = w[H + 2]; const kx0 = w[K] - w[H], ky0 = w[K + 1] - w[H + 1], kz0 = w[K + 2] - w[H + 2], sx0 = w[N] - w[K], sy0 = w[N + 1] - w[K + 1], sz0 = w[N + 2] - w[K + 2];
    let dx = AA[0] - hx, dy = AA[1] - hy, dz = AA[2] - hz, d = Math.hypot(dx, dy, dz); if (d < 1e-3) continue; dx /= d; dy /= d; dz /= d; d = clamp(d, 0.18 * lk, mx);
    // полюс: накъдето сега сочи коляното, леко напред и навън
    mul(QT, QH, loc(L0, P, t)); const oy = (i ? g.R : g.L).oy, qx = QT[0], qy = QT[1], qz = QT[2], qw = QT[3], sg = i ? -1 : 1; let ux = 2 * (qx * qz + qw * qy) + kx0 * 1.5 + S(side * 0.75) * 0.8 + sg * 0.05 + S(oy) * 0.5, uy = 2 * (qy * qz - qw * qx), uz = 1 - 2 * (qx * qx + qy * qy) + kz0 * 1.5; const e = ux * dx + uy * dy + uz * dz; ux -= e * dx; uy -= e * dy; uz -= e * dz; const un = 1 / (Math.hypot(ux, uy, uz) || 1); ux *= un; uy *= un; uz *= un;
    const ck = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sk = Math.sqrt(1 - ck * ck) * l1, kx = dx * ck * l1 + ux * sk, ky = dy * ck * l1 + uy * sk, kz = dz * ck * l1 + uz * sk;
    mul(QS, QT, loc(L0, P, t + 1)); mul(QT, arc(T, kx0, ky0, kz0, kx, ky, kz), QT); mul(QS, arc(T, sx0, sy0, sz0, dx * d - kx, dy * d - ky, dz * d - kz), QS);
    if (Math.abs(oy) > 0.02) { twist(QT, kx, ky, kz, -oy * 0.35); twist(QS, dx * d - kx, dy * d - ky, dz * d - kz, -oy * 0.7); }
    imul(L0, QH, QT); mix(P, t, L0, wl); imul(L0, QT, QS); mix(P, t + 1, L0, wl); imul(L0, QS, F[i]); mix(P, t + 2, L0, wl);
  }
}
/** Усукване около костта (ос надолу). */
function twist(q, x, y, z, a) { const n = S(a / 2) / (Math.hypot(x, y, z) || 1); T[0] = x * n; T[1] = y * n; T[2] = z * n; T[3] = C(a / 2); mul(q, T, q); }
function mix(P, i, v, w) { if (w < 0.995) { const q = P.q, a = i * 4, s = q[a] * v[0] + q[a + 1] * v[1] + q[a + 2] * v[2] + q[a + 3] * v[3] < 0 ? -1 : 1; for (let j = 0; j < 4; j++) v[j] = q[a + j] + (v[j] * s - q[a + j]) * w; } put(P, i, v); }
/** Стъпала по зададени цели (хоро): b[i] = топката на стъпалото в осите на модела, yaw и наклон. */
export function legsTo(o, g, P, dt, wl, b, lk = 1) {
  for (let i = 0; i < 2; i++) { const t = b[i], q = F[i], sy = S(t.yaw / 2), cy = C(t.yaw / 2), sx = S(t.pitch / 2), cx = C(t.pitch / 2); q[0] = cy * sx; q[1] = sy * cx; q[2] = -sy * sx; q[3] = cy * cx;
    const oy = -0.07 * lk, oz = 0.135 * lk, tx = 2 * (q[1] * oz - q[2] * oy), ty = 2 * (-q[0] * oz), tz = 2 * (q[0] * oy); A[i][0] = t.x - (q[3] * tx + q[1] * tz - q[2] * ty); A[i][1] = t.y + 0.025 - (oy + q[3] * ty + q[2] * tx - q[0] * tz); A[i][2] = t.z - (oz + q[3] * tz + q[0] * ty - q[1] * tx); const heel = A[i][1] - 0.09 * C(t.pitch) + 0.06 * S(t.pitch); if (heel < t.y - 0.002 && t.pitch < 0) A[i][1] += t.y - heel; }
  g.L.oy = g.R.oy = 0; reach(o, g, P, dt, wl, lk, true, 0, 0);
}
const HB2 = new Float32Array(4);
/** Ръка до точка (в осите на модела): s = 0 лява, 1 дясна; (ex,ey,ez) накъде сочи лакътят. */
export function armTo(P, s, x, y, z, ex, ey, ez, w) {
  if (w < 0.01) return; const u = s ? 8 : 4, W = P.w, H = u * 16 + 12, K = H + 16, N = H + 32, l1 = 0.285, l2 = 0.255; let dx = x - W[H], dy = y - W[H + 1], dz = z - W[H + 2], d = Math.hypot(dx, dy, dz) || 1; dx /= d; dy /= d; dz /= d; d = clamp(d, 0.12, (l1 + l2) * 0.997);
  mul(HB2, loc(QH, P, 0), loc(L0, P, 1)); mul(QH, HB2, loc(L0, P, 2)); mul(QT, QH, loc(L0, P, u)); mul(QS, QT, loc(L0, P, u + 1)); const e = ex * dx + ey * dy + ez * dz; ex -= e * dx; ey -= e * dy; ez -= e * dz; const n = 1 / (Math.hypot(ex, ey, ez) || 1); ex *= n; ey *= n; ez *= n;
  const ck = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sk = Math.sqrt(1 - ck * ck) * l1, kx = dx * ck * l1 + ex * sk, ky = dy * ck * l1 + ey * sk, kz = dz * ck * l1 + ez * sk;
  mul(QT, arc(T, W[K] - W[H], W[K + 1] - W[H + 1], W[K + 2] - W[H + 2], kx, ky, kz), QT); mul(QS, arc(T, W[N] - W[K], W[N + 1] - W[K + 1], W[N + 2] - W[K + 2], dx * d - kx, dy * d - ky, dz * d - kz), QS);
  imul(L0, QH, QT); mix(P, u, L0, w); imul(L0, QT, QS); mix(P, u + 1, L0, w); L0[0] = L0[1] = L0[2] = 0; L0[3] = 1; mix(P, u + 2, L0, w * 0.8);
}
/** Стъпалата се отключват (скок, вода, седене, падане). */
export function legsFree(g, dt) { for (const f of [g.L, g.R]) { f.on = false; f.s = -1; const e = Math.exp(-dt * 14); f.ox *= e; f.oz *= e; f.oy *= e; f.h *= e; } g.pel *= Math.exp(-dt * 14); g.idle = false; }
