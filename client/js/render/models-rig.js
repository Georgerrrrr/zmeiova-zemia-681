// Скелет без Object3D: кватерниони → матрици в моделно пространство → текстура с кости.
// Нулевият „кокал" носи параметрите на героя (проблясък, оттенък, прозрачност), така всички делят един материал.
import * as THREE from 'three';
import { sitClip } from './models-sit.js';

const dummy = new THREE.Bone(), I4 = new THREE.Matrix4();
class FlatSkeleton extends THREE.Skeleton {
  constructor(n) { super(new Array(n).fill(dummy), new Array(n).fill(I4)); this.dirty = true; }
  update() { if (this.dirty && this.boneTexture) { this.boneTexture.needsUpdate = true; this.dirty = false; } }
}
/** Описание: кости с родител, отместване и поза, в която е моделирана геометрията. */
export class RigDef {
  constructor(names, parents, rest, bindQ = {}) {
    this.names = names; this.n = names.length; this.par = Int8Array.from(parents); this.rest = Float32Array.from(rest.flat()); this.ix = Object.fromEntries(names.map((s, i) => [s, i]));
    const r = new Pose(this); for (const k in bindQ) r.setQ(this.ix[k], ...bindQ[k]); r.solve(); this.bindW = r.w.slice();
    this.inv = new Float32Array(16 * this.n); const m = new THREE.Matrix4(); for (let i = 0; i < this.n; i++) m.fromArray(this.bindW, i * 16).invert().toArray(this.inv, i * 16);
  }
  /** Матрицата на кост в поза „моделиране". */
  bind(name) { return new THREE.Matrix4().fromArray(this.bindW, this.ix[name] * 16); }
  pos(name) { const o = this.ix[name] * 16; return [this.bindW[o + 12], this.bindW[o + 13], this.bindW[o + 14]]; }
}
export class Pose {
  constructor(def) { this.def = def; const n = def.n; this.q = new Float32Array(n * 4); this.t = Float32Array.from(def.rest); this.s = new Float32Array(n).fill(1); this.rest = def.rest; this.k = 1; this.body = null; this.sync = null; this.w = new Float32Array(n * 16); this.reset(); }
  reset() { if (this.sync) this.sync(); const q = this.q; q.fill(0); for (let i = 3; i < q.length; i += 4) q[i] = 1; this.t.set(this.rest); }
  /** Телосложение от геометрията: k ръст, t отмествания на ставите, s мащаб на кости. */
  setBody(b) { if (this.body) for (const [i] of this.body.s) this.s[i] = 1; this.body = b; this.k = b ? b.k : 1; this.rest = this.def.rest; if (!b) return; this.rest = Float32Array.from(this.rest); for (const [i, x, y] of b.t) { this.rest[i * 3] += x; this.rest[i * 3 + 1] += y; } for (const [i, v] of b.s) this.s[i] = v; }
  setQ(i, x, y, z, w) { const o = i * 4, q = this.q; q[o] = x; q[o + 1] = y; q[o + 2] = z; q[o + 3] = w; }
  /** Ойлер (YXZ): x = навеждане напред(+), y = завъртане, z = накланяне. */
  setE(i, x, y = 0, z = 0) { const a = Math.sin(x / 2), b = Math.cos(x / 2), c = Math.sin(y / 2), d = Math.cos(y / 2), e = Math.sin(z / 2), f = Math.cos(z / 2); this.setQ(i, a * d * f + b * c * e, b * c * f - a * d * e, b * d * e - a * c * f, b * d * f + a * c * e); }
  /** Добавя въртене отпред (в осите на родителя). */
  addE(i, x, y = 0, z = 0) { const a = Math.sin(x / 2), b = Math.cos(x / 2), c = Math.sin(y / 2), d = Math.cos(y / 2), e = Math.sin(z / 2), f = Math.cos(z / 2); this.preQ(i, a * d * f + b * c * e, b * c * f - a * d * e, b * d * e - a * c * f, b * d * f + a * c * e); }
  preQ(i, ax, ay, az, aw) { const o = i * 4, q = this.q, bx = q[o], by = q[o + 1], bz = q[o + 2], bw = q[o + 3]; q[o] = aw * bx + ax * bw + ay * bz - az * by; q[o + 1] = aw * by - ax * bz + ay * bw + az * bx; q[o + 2] = aw * bz + ax * by - ay * bx + az * bw; q[o + 3] = aw * bw - ax * bx - ay * by - az * bz; }
  solve(from = 0, n = this.def.n) {
    const { def, q, t, s, w } = this, par = def.par;
    for (let i = from; i < n; i++) {
      const a = i * 4, x = q[a], y = q[a + 1], z = q[a + 2], ww = q[a + 3], o = i * 16, k = s[i], tx = t[i * 3], ty = t[i * 3 + 1], tz = t[i * 3 + 2];
      const xx = 2 * x * x, yy = 2 * y * y, zz = 2 * z * z, xy = 2 * x * y, xz = 2 * x * z, yz = 2 * y * z, wx = 2 * ww * x, wy = 2 * ww * y, wz = 2 * ww * z;
      const a0 = (1 - yy - zz) * k, a1 = (xy + wz) * k, a2 = (xz - wy) * k, b0 = (xy - wz) * k, b1 = (1 - xx - zz) * k, b2 = (yz + wx) * k, c0 = (xz + wy) * k, c1 = (yz - wx) * k, c2 = (1 - xx - yy) * k;
      const p = par[i]; w[o + 3] = w[o + 7] = w[o + 11] = 0; w[o + 15] = 1;
      if (p < 0) { w[o] = a0; w[o + 1] = a1; w[o + 2] = a2; w[o + 4] = b0; w[o + 5] = b1; w[o + 6] = b2; w[o + 8] = c0; w[o + 9] = c1; w[o + 10] = c2; w[o + 12] = tx; w[o + 13] = ty; w[o + 14] = tz; continue; }
      const P = p * 16, m0 = w[P], m1 = w[P + 1], m2 = w[P + 2], m4 = w[P + 4], m5 = w[P + 5], m6 = w[P + 6], m8 = w[P + 8], m9 = w[P + 9], m10 = w[P + 10];
      w[o] = m0 * a0 + m4 * a1 + m8 * a2; w[o + 1] = m1 * a0 + m5 * a1 + m9 * a2; w[o + 2] = m2 * a0 + m6 * a1 + m10 * a2;
      w[o + 4] = m0 * b0 + m4 * b1 + m8 * b2; w[o + 5] = m1 * b0 + m5 * b1 + m9 * b2; w[o + 6] = m2 * b0 + m6 * b1 + m10 * b2;
      w[o + 8] = m0 * c0 + m4 * c1 + m8 * c2; w[o + 9] = m1 * c0 + m5 * c1 + m9 * c2; w[o + 10] = m2 * c0 + m6 * c1 + m10 * c2;
      w[o + 12] = m0 * tx + m4 * ty + m8 * tz + w[P + 12]; w[o + 13] = m1 * tx + m5 * ty + m9 * tz + w[P + 13]; w[o + 14] = m2 * tx + m6 * ty + m10 * tz + w[P + 14];
    }
  }
  /** Моделна позиция на точка в кост. */
  point(i, x, y, z, out) { const o = i * 16, w = this.w; return out.set(w[o] * x + w[o + 4] * y + w[o + 8] * z + w[o + 12], w[o + 1] * x + w[o + 5] * y + w[o + 9] * z + w[o + 13], w[o + 2] * x + w[o + 6] * y + w[o + 10] * z + w[o + 14]).multiplyScalar(this.k); }
}
/** Създава SkinnedMesh + поза. params: Float32Array(16) изглед върху нулевата матрица. */
export function makeSkinned(geometry, def, material, radius = 1.4, cy = 1) {
  const mesh = new THREE.SkinnedMesh(geometry, material); const sk = new FlatSkeleton(def.n + 1);
  mesh.bindMode = 'detached'; mesh.bind(sk, I4); mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, cy, 0), radius); mesh.matrixAutoUpdate = true;
  sk.boneMatrices.fill(0); const pose = new Pose(def);
  let kk = 1; pose.sync = () => { const b = mesh.geometry.userData.body || null; if (b !== pose.body) pose.setBody(b); if (pose.k !== kk) { mesh.scale.multiplyScalar(pose.k / kk); kk = pose.k; } };
  const h = { mesh, sk, pose, def, params: null,
    get fx() { return sk.boneMatrices; },
    flush() { // кости → текстура
      const B = sk.boneMatrices, W = pose.w, V = def.inv; 
      for (let i = 0, n = def.n; i < n; i++) { const o = i * 16, r = o + 16; for (let c = 0; c < 16; c += 4) { const x = V[o + c], y = V[o + c + 1], z = V[o + c + 2], e = c === 12 ? 1 : 0; B[r + c] = W[o] * x + W[o + 4] * y + W[o + 8] * z + W[o + 12] * e; B[r + c + 1] = W[o + 1] * x + W[o + 5] * y + W[o + 9] * z + W[o + 13] * e; B[r + c + 2] = W[o + 2] * x + W[o + 6] * y + W[o + 10] * z + W[o + 14] * e; B[r + c + 3] = e; } }
      sk.dirty = true;
    },
    dispose() { sk.dispose(); } };
  sk.boneMatrices[8] = 1; sk.boneMatrices[9] = 1; sk.boneMatrices[15] = 1; // alpha, множител на светенето
  return h;
}

// ---------- Записани анимации (KayKit, пренасочени към нашите пропорции) ----------
export const HB = ['hips', 'spine', 'chest', 'head', 'uarmL', 'farmL', 'handL', 'slotL', 'uarmR', 'farmR', 'handR', 'slotR', 'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR'];
export const UPPER = new Uint8Array(HB.length).fill(1); for (const i of [0, 12, 13, 14, 15, 16, 17, 18, 19]) UPPER[i] = 0;
export const clips = {}; let ready = null;
const CLIPS = 81; // толкова клипове знае този код; при нов клип в anim.bin се вдига
const getClips = (q, o) => fetch(new URL('../../assets/models/anim.bin', import.meta.url) + q, o).then((r) => { if (!r.ok) throw new Error('anim ' + r.status); return r.arrayBuffer(); }).then((b) => { const n = new DataView(b).getUint32(0, true); return { b, n, H: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) }; });
export const clipsLoaded = () => ready || (ready = getClips('').then(async (a) => {
  // Кодът идва винаги пресен, но anim.bin може да е стар от кеша на браузъра: липсващ клип оставя тялото разпънато на кръст. Тогава се тегли наново, покрай кеша.
  if (a.H.clips.length < CLIPS) a = await getClips('?n=' + CLIPS, { cache: 'reload' }).catch(() => a);
  const { b, n, H } = a, all = new Int16Array(b, 4 + n);
  for (const c of H.clips) clips[c.n] = { name: c.n, frames: c.f, dur: c.d, loop: !!c.l, speed: Math.abs(c.v || 0), ds: c.ds || 0.6, hit: c.h || 0, data: all.subarray(c.o, c.o + c.f * 83) };
  if (clips.sit) clips.sit = sitClip(clips.sit);
  for (const n of ['idle', 'idleSk', 'wave']) if (clips[n]) straighten(clips[n]);
  clips.swim ||= clips.idle; clips.breast ||= clips.swim; clips.tread ||= clips.swim; // и без мрежа да има поза за водата
  return true;
}).catch((e) => { console.warn('Анимациите не се заредиха, ползвам прости пози', e); return false; }));

/** Записаната стойка в покой е със свити колене (около 27°). Сгъването в бедрото, коляното и глезена се смалява, а тазът се вдига, за да останат стъпалата на земята. */
function straighten(c, keep = 0.3) {
  const d = c.data, N = 32767, L1 = 0.43, L2 = 0.40, down = (x, z) => 1 - 2 * (x * x + z * z);
  const leg = (o) => { const a = 3 + o * 4, b = a + 4; return (f) => { const x1 = d[f + a] / N, y1 = d[f + a + 1] / N, z1 = d[f + a + 2] / N, w1 = d[f + a + 3] / N, x2 = d[f + b] / N, y2 = d[f + b + 1] / N, z2 = d[f + b + 2] / N, w2 = d[f + b + 3] / N; return L1 * down(x1, z1) + L2 * down(w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * z2 + z1 * w2 + x1 * y2 - y1 * x2); }; }, L = leg(12), R = leg(16);
  for (let i = 0; i < c.frames; i++) {
    const f = i * 83, was = Math.max(L(f), R(f));
    for (const b of [12, 13, 14, 16, 17, 18]) { const o = f + 3 + b * 4, x = d[o] / N * keep, r = 1 / Math.hypot(x, d[o + 1] / N, d[o + 2] / N, d[o + 3] / N); d[o] = x * r * N; for (let k = 1; k < 4; k++) d[o + k] *= r; }
    d[f + 1] += (Math.max(L(f), R(f)) - was) * 8192;
  }
}

/** Натрупва клип в acc (3 + 20*4 числа) с тегло w; маска: 0 всичко, 1 горна част, 2 долна. */
export function addClip(acc, wsum, clip, time, w, mask = 0) {
  if (!clip || w <= 0.0005) return;
  const F = clip.frames; let f = time / clip.dur * (clip.loop ? F : F - 1);
  if (clip.loop) f = ((f % F) + F) % F; else f = Math.max(0, Math.min(F - 1.0001, f));
  const i = Math.floor(f), t = f - i, a = i * 83, b = (clip.loop ? (i + 1) % F : Math.min(F - 1, i + 1)) * 83, d = clip.data;
  if (mask !== 1) { const k = w / 8192; for (let j = 0; j < 3; j++) acc[j] += (d[a + j] * (1 - t) + d[b + j] * t) * k; wsum[0] += w; }
  const k = w / 32767;
  for (let bi = 0; bi < 20; bi++) {
    if (mask && (mask === 1) !== !!UPPER[bi]) continue;
    const o = 3 + bi * 4, p = a + o, q = b + o; const x0 = d[p], y0 = d[p + 1], z0 = d[p + 2], w0 = d[p + 3]; let x1 = d[q], y1 = d[q + 1], z1 = d[q + 2], w1 = d[q + 3];
    if (x0 * x1 + y0 * y1 + z0 * z1 + w0 * w1 < 0) { x1 = -x1; y1 = -y1; z1 = -z1; w1 = -w1; }
    let X = x0 + (x1 - x0) * t, Y = y0 + (y1 - y0) * t, Z = z0 + (z1 - z0) * t, W = w0 + (w1 - w0) * t; if (acc[o] * X + acc[o + 1] * Y + acc[o + 2] * Z + acc[o + 3] * W < 0) { X = -X; Y = -Y; Z = -Z; W = -W; }
    acc[o] += X * k; acc[o + 1] += Y * k; acc[o + 2] += Z * k; acc[o + 3] += W * k;
  }
}
/** Смесва натрупаното върху позата с тегло a (1 = замества). */
export function applyAcc(pose, acc, wsum, a = 1, mask = 0) {
  const q = pose.q, t = pose.t;
  if (mask !== 1 && wsum[0] > 0) for (let j = 0; j < 3; j++) t[j] += (acc[j] / wsum[0] - t[j]) * a;
  for (let bi = 0; bi < 20; bi++) {
    if (mask && (mask === 1) !== !!UPPER[bi]) continue;
    const o = 3 + bi * 4, r = bi * 4; let x = acc[o], y = acc[o + 1], z = acc[o + 2], w = acc[o + 3]; let l = Math.hypot(x, y, z, w); if (l < 1e-5) continue; l = 1 / l; x *= l; y *= l; z *= l; w *= l;
    if (a < 1) { const s = q[r] * x + q[r + 1] * y + q[r + 2] * z + q[r + 3] * w < 0 ? -1 : 1; x = q[r] + (x * s - q[r]) * a; y = q[r + 1] + (y * s - q[r + 1]) * a; z = q[r + 2] + (z * s - q[r + 2]) * a; w = q[r + 3] + (w * s - q[r + 3]) * a; l = 1 / (Math.hypot(x, y, z, w) || 1); x *= l; y *= l; z *= l; w *= l; }
    q[r] = x; q[r + 1] = y; q[r + 2] = z; q[r + 3] = w;
  }
}
