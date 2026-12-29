// Седене на земята: кръстосани крака, изправен гръб, длани върху коленете. Смята се от местата на коленете, глезените и китките и замества записания клип.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z), N = 32767;
const frame = (X, Y, Z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
const rel = (p, q) => p.clone().invert().multiply(q), rx = (a) => new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), a);
/** Частта от a, перпендикулярна на единичния b. */
const perp = (a, b) => a.clone().addScaledVector(b, -a.dot(b)).normalize();

/** Крак: посока на бедрото t и на прасеца s в света; костите сочат надолу (-Y), коляното сгъва към -Z. */
function leg(hips, t, s, toe) {
  t.normalize(); s.normalize(); const Z = perp(s, t).negate(), Y = t.clone().negate(), X = Y.clone().cross(Z), th = frame(X, Y, Z), Y2 = s.clone().negate(), sh = frame(X, Y2, X.clone().cross(Y2));
  return [rel(hips, th), rel(th, sh), rx(toe)];
}
/** Лява ръка: костите сочат по +X, лакътят сгъва към +Z. Длан надолу. */
function arm(chest, u, f, h) {
  u.normalize(); f.normalize(); const Z = perp(f, u), Y = Z.clone().cross(u), ua = frame(u, Y, Z), fa = frame(f, Y, f.clone().cross(Y));
  h.normalize(); const hy = perp(V(0.25, 1, 0.1), h); return [rel(chest, ua), rel(ua, fa), rel(fa, frame(h, hy, h.clone().cross(hy)))];
}
const mirror = (q) => new THREE.Quaternion(q.x, -q.y, -q.z, q.w);

export function sitClip(old) {
  const F = 120, data = new Int16Array(F * 83), hips = rx(-0.10);
  const L = leg(hips, V(0.70, -0.05, 0.62), V(-0.95, -0.10, 0.16), 0.55), R = leg(mirror(hips), V(0.62, -0.05, 0.72), V(-0.95, -0.10, 0.30), 0.55).map(mirror);
  for (let i = 0; i < F; i++) {
    const br = Math.sin(i / F * 2 * Math.PI), sp = rx(0.10 + br * 0.008), ch = rx(0.07 + br * 0.012), chest = hips.clone().multiply(sp).multiply(ch), hd = rx(-0.04 - br * 0.014);
    const A = arm(chest, V(0.40, -0.90, 0.10), V(0.10, -0.50, 0.86), V(0.12, -0.22, 0.97)), one = new THREE.Quaternion(), o = i * 83;
    const all = [hips, sp, ch, hd, ...A, one, ...A.map(mirror), one, ...L, one, ...R, one];
    data[o] = 0; data[o + 1] = 0.150 * 8192; data[o + 2] = -0.10 * 8192;
    all.forEach((q, b) => { data[o + 3 + b * 4] = q.x * N; data[o + 4 + b * 4] = q.y * N; data[o + 5 + b * 4] = q.z * N; data[o + 6 + b * 4] = q.w * N; });
  }
  return { ...old, frames: F, dur: 4, loop: true, data };
}
