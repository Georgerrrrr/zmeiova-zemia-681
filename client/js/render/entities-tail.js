// Змейовата опашка: пет кости, всяка с пружина. Коренът следва таза, върхът закъснява след него. Без изравяне в дрехата, под плаща и в земята.
import * as THREE from 'three';
import { humanDef, TAILJ } from './models-human.js';

const S = Math.sin, C = Math.cos, N = 5, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), B = humanDef.ix;
const LEN = [], F0 = []; for (let i = 0; i < N; i++) { const a = TAILJ[i], b = TAILJ[i + 1], y = a[1] - b[1], z = a[2] - b[2]; LEN.push(Math.hypot(y, z)); F0.push(Math.atan2(z, y)); } // ъгъл от „право надолу" към „право назад"
const FOLLOW = [1, 0.72, 0.5, 0.34, 0.24], DRAG = [0.16, 0.34, 0.48, 0.52, 0.44], RIDE = [1.45, 1.5, 1.55, 1.38, 1.05], COACH = [1.0, 1.55, 2.15, 2.7, 3.0], RAD = [0.06, 0.05, 0.04, 0.028, 0.012], K = [150, 95, 70, 54, 42], D = [15, 11.5, 9.4, 8, 6.8];
const d0 = new THREE.Vector3(), d1 = new THREE.Vector3(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), QY = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), X = new THREE.Vector3(), Z = new THREE.Vector3(), tg = new Float32Array(N), ts = new Float32Array(N);

/** Вика се, след като тазът, гърдите, полите и плащът вече са на място. fs, ss: ход напред и встрани. */
export function tailPose(o, P, dt, dead, fs, ss) {
  P.solve(0, 3); const W = P.w, a = o.M.a, th = Math.atan2(-W[2], W[0]), sy = S(th), cy = C(th), tilt = (b) => Math.atan2(W[b + 4] * sy + W[b + 6] * cy, W[b + 5]), al = tilt(0);
  const T = o.tl || (o.tl = { f: Float32Array.from(F0), v: new Float32Array(N), s: new Float32Array(N), w: new Float32Array(N), on: false });
  const sw = clamp((o.wSwim - 0.2) / 0.6, 0, 1), ride = o.wRide, mv = o.wMove * (1 - sw) * (1 - ride), t = o.t, ph = o.phase * 6.2832, run = Math.min(1, Math.max(0, fs) / 6), drag = fs > 0 ? 1 - Math.exp(-fs * 0.22) : fs * 0.06;
  const style = a.torso.style, long = style === 'robe' || style === 'sukman', cape = a.cape && !a.cape.wings, sk = Math.max(0, 2 * Math.atan2(P.q[B.skB * 4], P.q[B.skB * 4 + 3])), fall = clamp(-o.vy * 0.045, -0.25, 0.6) * (1 - sw);
  const lim = cape ? tilt(32) + 2 * Math.atan2(P.q[B.cape1 * 4], P.q[B.cape1 * 4 + 3]) : 9;
  for (let i = 0; i < N; i++) { const k = i / (N - 1);
    let f = F0[i] + al * FOLLOW[i] + DRAG[i] * drag * (1 - ride) + fall * (0.4 + k) + 0.035 * S(t * 1.25 - i * 0.7) * (0.4 + k) + mv * 0.085 * S(ph * 2 - i * 0.75) * (0.3 + k), s = 0.30 * k * k + (0.05 + 0.13 * k) * S(t * 0.85 - i * 0.55) * (1 - 0.5 * mv) + mv * (0.05 + 0.15 * k) * S(ph - i * 0.65) - o.yawRate * (0.02 + 0.075 * k) - ss * 0.05 * (0.4 + k);
    if (ride) { f = RIDE[i] + 0.07 * S(t * 7 - i * 0.8) * run; s *= 0.6; }
    if (sw) { const u = t * (2.2 + 1.0 * o.wGo || 2.2), am = 0.07 + 0.13 * k; f += (al + (long ? 0.42 : 0.30) - 0.10 * k + am * S(u - i * 0.8) - f) * sw; s = s * (1 - sw) + sw * (am * 1.2 * S(u * 0.5 - i * 0.7) - o.yawRate * 0.05 * k); }
    if (dead) { f = al + (al < 0 ? -0.05 : 0.10); s = 0.25 * k; }
    else if (!ride) { const lo = F0[i] + al + sk * (long ? 0.95 : i ? 0.35 : 0.8) * (1 - 0.12 * i) - 0.05 - 0.10 * i * (1 - sw); if (sw < 0.5 && (long || i < 2) && f < lo) f = lo; if (cape && i < 4 && sw < 0.5) f = Math.min(f, Math.max(F0[i] + lim - 0.09, lo)); }
    tg[i] = f; ts[i] = clamp(s, -0.9, 0.9); if (o.ch) { tg[i] = 1.52; ts[i] = COACH[i]; } // в колесницата се увива около бедрото, гърбът на колата е зад нея
  }
  if (!T.on || dt > 0.12) { T.on = true; T.f.set(tg); T.s.set(ts); T.v.fill(0); T.w.fill(0); }
  else { const n = Math.ceil(dt / 0.02), h = dt / n; for (let j = 0; j < n; j++) for (let i = 0; i < N; i++) { T.v[i] += ((tg[i] - T.f[i]) * K[i] - T.v[i] * D[i]) * h; T.f[i] += T.v[i] * h; T.w[i] += ((ts[i] - T.s[i]) * K[i] - T.w[i] * D[i]) * h; T.s[i] += T.w[i] * h; } }
  // --- земята: сегментът ляга, вместо да потъне ---
  const floor = !sw && !ride && (o.wAir < 0.1 || dead), J = TAILJ[0]; let y = W[13] + W[5] * (J[1] - 0.95) + W[9] * J[2];
  X.set(W[0], W[1], W[2]).normalize(); d1.set(W[4], W[5], W[6]).normalize(); Z.crossVectors(X, d1); Q0.setFromRotationMatrix(M.makeBasis(X, d1, Z)).invert(); QY.setFromAxisAngle(Y, th);
  for (let i = 0; i < N; i++) {
    let f = T.f[i]; const s = T.s[i]; if (floor) { const m = (y - RAD[i] * 0.9) / LEN[i], c = C(f) * C(s); if (c > m) { const g = Math.acos(clamp(m / C(s), -0.35, 1)); f = f < 0 ? -g : g; T.f[i] = f; T.v[i] *= 0.6; } y -= LEN[i] * C(f) * C(s); }
    d0.set(0, -C(F0[i]), -S(F0[i])); d1.set(S(s), -C(f) * C(s), -S(f) * C(s)); Q1.setFromUnitVectors(d0, d1).premultiply(QY); Q0.multiply(Q1); P.setQ(B.tail1 + i, Q0.x, Q0.y, Q0.z, Q0.w); Q0.copy(Q1).invert();
  }
}
