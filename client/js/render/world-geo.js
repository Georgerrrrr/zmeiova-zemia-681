// Строител на геометрия: примитиви с цвят, слой текстура и излъчване, слети в един буфер.
import * as THREE from 'three';
import { rng, clamp } from '../../shared/noise.js';
import { BUILD_LAYERS, LEAF, TREE } from './world-tex.js';

const L = Object.fromEntries(BUILD_LAYERS.map((n, i) => [n, i]));
const _c = new THREE.Color(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _t = new THREE.Vector3();
export class GB {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.l = []; this.i = []; this.st = [new THREE.Matrix4()]; this.tex = 0; this.col = [1, 1, 1]; this.em = 0; this.us = 0.25; this.fl = 0; this.sh = []; }
  get m() { return this.st[this.st.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1, sy = s, sz = s) { this.st.push(this.m.clone().multiply(_m.compose(_t.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(s, sy, sz)))); return this; }
  pop() { this.st.pop(); return this; }
  /** Материал: име на слой, цвят, излъчване 0..1, повторения на метър. */
  mat(tex, col = '#ffffff', em = 0, us = 0.25) { this.tex = L[tex] ?? 0; _c.set(col); this.col = [_c.r, _c.g, _c.b]; this.em = em; this.us = us; return this; }
  vert(x, y, z, nx, ny, nz, u, v, k = 1) { _v.set(x, y, z).applyMatrix4(this.m); _n.set(nx, ny, nz).transformDirection(this.m); this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.u.push(u, v); this.c.push(this.col[0] * k, this.col[1] * k, this.col[2] * k); this.l.push(this.tex, this.em, this.fl, this.us); return this.p.length / 3 - 1; }
  /** Четириъгълник a,b,c,d (обратно на часовника); uv по метри. ks = яркост по върхове. */
  quad(a, b, c, d, ks = [1, 1, 1, 1], us = this.us) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const U = Math.hypot(ux, uy, uz) * us, V = Math.hypot(vx, vy, vz) * us;
    const i = this.vert(...a, nx, ny, nz, 0, 0, ks[0]); this.vert(...b, nx, ny, nz, U, 0, ks[1]); this.vert(...c, nx, ny, nz, U, V, ks[2]); this.vert(...d, nx, ny, nz, 0, V, ks[3]); this.i.push(i, i + 1, i + 2, i, i + 2, i + 3); return this;
  }
  tri(a, b, c, ks = [1, 1, 1], us = this.us) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1, W = Math.hypot(ux, uy, uz), t = (ux * vx + uy * vy + uz * vz) / (W || 1), h = l / (W || 1); nx /= l; ny /= l; nz /= l;
    const i = this.vert(...a, nx, ny, nz, 0, 0, ks[0]); this.vert(...b, nx, ny, nz, W * us, 0, ks[1]); this.vert(...c, nx, ny, nz, t * us, h * us, ks[2]); this.i.push(i, i + 1, i + 2); return this;
  }
  /** Кутия с център долу; ao = потъмняване в основата; t = стеснение горе. Вдигнатите големи кутии имат и дъно. */
  box(w, h, d, x = 0, y = 0, z = 0, { ao = 0.72, t = 1, bottom = y > 0.5 && Math.max(w, d) > 0.6, top = true } = {}) {
    const a = w / 2, b = d / 2, A = a * t, B = b * t, y1 = y + h, k = [ao, ao, 1, 1];
    this.quad([x - a, y, z + b], [x + a, y, z + b], [x + A, y1, z + B], [x - A, y1, z + B], k); this.quad([x + a, y, z - b], [x - a, y, z - b], [x - A, y1, z - B], [x + A, y1, z - B], k);
    this.quad([x + a, y, z + b], [x + a, y, z - b], [x + A, y1, z - B], [x + A, y1, z + B], k); this.quad([x - a, y, z - b], [x - a, y, z + b], [x - A, y1, z + B], [x - A, y1, z - B], k);
    if (top) this.quad([x - A, y1, z + B], [x + A, y1, z + B], [x + A, y1, z - B], [x - A, y1, z - B]); if (bottom) this.quad([x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b], [0.6, 0.6, 0.6, 0.6]); return this;
  }
  /** Цилиндър/конус с n страни; flat = без заглаждане. */
  cyl(r0, r1, h, n = 10, x = 0, y = 0, z = 0, { ao = 0.72, cap = true, flat = false, uv = null, a0 = 0, a1 = Math.PI * 2 } = {}) {
    const U = uv ?? Math.max(1, Math.round((r0 + r1) * Math.PI * this.us)), sl = (r0 - r1) / h, q = 1 / Math.hypot(1, sl);
    const sw = this.tex === L.logs || this.tex === L.planks, b1 = this.p.length / 3; // дъските и трупите вървят по дължината
    if (flat) { for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, s = [Math.sin(a), Math.sin(b)], c = [Math.cos(a), Math.cos(b)]; if (r1 > 0.001) this.quad([x + s[0] * r0, y, z + c[0] * r0], [x + s[1] * r0, y, z + c[1] * r0], [x + s[1] * r1, y + h, z + c[1] * r1], [x + s[0] * r1, y + h, z + c[0] * r1], [ao, ao, 1, 1]); else this.tri([x + s[0] * r0, y, z + c[0] * r0], [x + s[1] * r0, y, z + c[1] * r0], [x, y + h, z], [ao, ao, 1]); } }
    else { const b0 = this.p.length / 3; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, s = Math.sin(a), c = Math.cos(a); this.vert(x + s * r0, y, z + c * r0, s * q, sl * q, c * q, i / n * U, 0, ao); this.vert(x + s * r1, y + h, z + c * r1, s * q, sl * q, c * q, i / n * U, Math.hypot(h, r0 - r1) * this.us); } for (let i = 0; i < n; i++) { const k = b0 + i * 2; this.i.push(k, k + 2, k + 3, k, k + 3, k + 1); } }
    if (sw) for (let k = b1; k < this.p.length / 3; k++) { const t = this.u[k * 2]; this.u[k * 2] = this.u[k * 2 + 1]; this.u[k * 2 + 1] = t; }
    if (cap && r1 > 0.02) { const c = this.vert(x, y + h, z, 0, 1, 0, 0.5, 0.5); for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; this.vert(x + Math.sin(a) * r1, y + h, z + Math.cos(a) * r1, 0, 1, 0, 0.5 + Math.sin(a) * r1 * this.us, 0.5 + Math.cos(a) * r1 * this.us); } for (let i = 1; i <= n; i++) this.i.push(c, c + i, c + i + 1); }
    return this;
  }
  /** Ротационно тяло по профил [[r,y],...] (купол, юрта, ваза). */
  lathe(prof, n = 14, x = 0, y = 0, z = 0, { uv = null, ao = 0.75, a0 = 0, a1 = Math.PI * 2 } = {}) {
    const b0 = this.p.length / 3, m = prof.length, U = uv ?? Math.max(1, Math.round(prof[0][0] * 6.28 * this.us)); let len = 0;
    for (let j = 0; j < m; j++) { const a = prof[Math.max(0, j - 1)], b = prof[Math.min(m - 1, j + 1)], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; if (j) len += Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]); for (let i = 0; i <= n; i++) { const g = a0 + (a1 - a0) * i / n, s = Math.sin(g), c = Math.cos(g); this.vert(x + s * prof[j][0], y + prof[j][1], z + c * prof[j][0], s * dy / l, -dr / l, c * dy / l, i / n * U, len * this.us, ao + (1 - ao) * Math.min(1, j / (m - 1) * 2)); } }
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) { const k = b0 + j * (n + 1) + i, q = k + n + 1; this.i.push(k, k + 1, q + 1, k, q + 1, q); } return this;
  }
  /** Двускатен покрив: ширина w (по x), дължина d (по z), височина h, стряха o. Калканите се затварят с wall. */
  gable(w, h, d, y, o = 0.5, thick = 0.18) {
    const a = w / 2 + o, b = d / 2 + o, dy = h * o / (w / 2), y0 = y - dy, y1 = y + h;
    for (const s of [1, -1]) { const A = [s * a, y0, s * b], B = [s * a, y0, -s * b], C = [0, y1, -s * b], D = [0, y1, s * b]; this.quad(A, B, C, D, [0.86, 0.86, 1.06, 1.06]); const k = 0.55; this.quad([A[0], y0 - thick, A[2]], [B[0], y0 - thick, B[2]], B, A, [k, k, k, k]); for (const e of [1, -1]) { const p = [s * a, y0, e * b], q = [0, y1, e * b], P = [p[0], y0 - thick, p[2]], Q = [0, y1 - thick, q[2]]; if (s * e > 0) this.quad(P, p, q, Q, [k, 0.8, 0.8, k]); else this.quad(Q, q, p, P, [k, 0.8, 0.8, k]); } this.quad([s * a, y0 - thick, -s * b], [s * a, y0 - thick, s * b], [0, y1 - thick, s * b], [0, y1 - thick, -s * b], [0.4, 0.4, 0.4, 0.4]); }
    return this;
  }
  /** Калканите (триъгълни стени) под gable. */
  gableEnds(w, h, d, y) { const a = w / 2, b = d / 2; this.tri([-a, y, b], [a, y, b], [0, y + h, b]); this.tri([a, y, -b], [-a, y, -b], [0, y + h, -b]); return this; }
  /** Четирискатен покрив. */
  hip(w, h, d, y, o = 0.5) { const a = w / 2 + o, b = d / 2 + o, r = Math.max(0, b - a), y0 = y - 0.12, y1 = y + h, k = [0.86, 0.86, 1.06, 1.06]; if (b >= a) { this.quad([a, y0, b], [a, y0, -b], [0, y1, -r], [0, y1, r], k); this.quad([-a, y0, -b], [-a, y0, b], [0, y1, r], [0, y1, -r], k); this.tri([-a, y0, b], [a, y0, b], [0, y1, r], [0.86, 0.86, 1.06]); this.tri([a, y0, -b], [-a, y0, -b], [0, y1, -r], [0.86, 0.86, 1.06]); } else { this.push(0, 0, 0, Math.PI / 2); this.hip(d, h, w, y, o); this.pop(); return this; } 
    const e = y0 - 0.16, q = [0.5, 0.5, 0.8, 0.8]; for (const s of [1, -1]) { this.quad([-s * a, e, s * b], [s * a, e, s * b], [s * a, y0, s * b], [-s * a, y0, s * b], q); this.quad([s * a, e, s * b], [s * a, e, -s * b], [s * a, y0, -s * b], [s * a, y0, s * b], q); } this.quad([-a, e, -b], [a, e, -b], [a, e, b], [-a, e, b], [0.42, 0.42, 0.42, 0.42]); return this; } // стряха и обшивка отдолу: погледнат от земята, покривът не бива да е прозрачен
  /** Навес: плоскост с дебелина, видима и отдолу. */
  sheet(a, b, c, d, ks, t = 0.12) { const l = (v) => [v[0], v[1] - t, v[2]], k = [0.5, 0.5, 0.5, 0.5]; this.quad(a, b, c, d, ks); this.quad(l(b), l(a), l(d), l(c), k); for (const [u, v] of [[a, b], [b, c], [c, d], [d, a]]) this.quad(l(u), l(v), v, u, [0.7, 0.7, 0.8, 0.8]); return this; }
  beam(a, b, r = 0.1, r1 = r, n = 5) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); this.st.push(this.m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...a), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)))); this.cyl(r, r1, l, n, 0, 0, 0, { ao: 0.95, uv: 1 }); this.pop(); return this; }
  /** Слепва върхове, смята гладки нормали, смесени с тези на стените: каменни ръбове без пластмасов блясък. pts: [x,y,z][], idx: тройки, k: яркост по връх. */
  shell(pts, idx, k, crisp = 0.45) {
    const v0 = this.p.length / 3, S = pts.map(() => [0, 0, 0]), F = [];
    for (let i = 0; i < idx.length; i += 3) { const a = pts[idx[i]], b = pts[idx[i + 1]], c = pts[idx[i + 2]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...n) || 1; for (let q = 0; q < 3; q++) { const s = S[idx[i + q]]; s[0] += n[0]; s[1] += n[1]; s[2] += n[2]; } F.push(n.map((v) => v / l)); }
    for (const n of S) { const l = Math.hypot(...n) || 1; n[0] /= l; n[1] /= l; n[2] /= l; }
    for (let i = 0; i < idx.length; i += 3) { const f = F[i / 3], b = this.p.length / 3; for (let q = 0; q < 3; q++) { const j = idx[i + q], v = pts[j], n = S[j]; this.vert(v[0], v[1], v[2], n[0] + (f[0] - n[0]) * crisp, n[1] + (f[1] - n[1]) * crisp, n[2] + (f[2] - n[2]) * crisp, (v[0] + v[2]) * this.us, v[1] * this.us, k(v)); } this.i.push(b, b + 1, b + 2); }
    this.sh.push([v0, this.p.length / 3, false]); return this;
  }
  /**
   * Вкопава скалите, добавени след shells[from] / връх v0: това, което е трябвало да стои на земята, слиза до терена под себе си.
   * H(x,z) = терен в координатите на строителя, y0 = земята при началото на модела, loose = до какъв радиус камъкът е отделен и пада целият.
   * Долната част се изтегля надолу плавно, горната не мърда. boxes = и основите на каменните кутии.
   */
  seat(from, v0, H, y0, { loose = 0, boxes = false } = {}) {
    const P = this.p; for (let k = from; k < this.sh.length; k++) {
      const [a, b, ball] = this.sh[k]; let lo = 1e9, hi = -1e9, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = a; i < b; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; lo = Math.min(lo, y); hi = Math.max(hi, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      if (lo - y0 > 0.25) continue; // вдигнато нарочно: капак, горен камък
      if (ball && Math.max(x1 - x0, z1 - z0) < loose * 2) { const d = H((x0 + x1) / 2, (z0 + z1) / 2) - y0; for (let i = a; i < b; i++) P[i * 3 + 1] += d; lo += d; hi += d; }
      const T = hi - lo, f0 = ball ? 0.3 : 0, f1 = ball ? 0.66 : 1, dig = Math.min(0.7, T * 0.4); for (let i = a; i < b; i++) { const y = P[i * 3 + 1], t = (y - lo) / T; if (t >= f1) continue; const need = lo + f0 * T - H(P[i * 3], P[i * 3 + 2]) + dig; if (need <= 0) continue; const w = 1 - Math.max(0, (t - f0) / (f1 - f0)); P[i * 3 + 1] = y - need * (ball ? w * w * (3 - 2 * w) : w); }
    }
    if (boxes) { let k = from; for (let i = v0; i < P.length / 3; i++) { while (k < this.sh.length && this.sh[k][1] <= i) k++; if (k < this.sh.length && i >= this.sh[k][0]) { i = this.sh[k][1] - 1; continue; } if (P[i * 3 + 1] <= y0 + 0.02) P[i * 3 + 1] = Math.min(P[i * 3 + 1], H(P[i * 3], P[i * 3 + 2]) - 0.3); } }
    return this;
  }
  /** Неправилна скала: кълбо, отсечено от случайни равнини, с леки издутини. wob = грапавост; root = удължение под средата, за вкопаване в склон. */
  rock(rx, ry, rz, R, { wob = 0.28, det = 1, y = 0, x = 0, z = 0, ao = 0.6, root = 0 } = {}) {
    const g = ICO[Math.min(3, det + (GB.fine ? 1 : 0))], s0 = R() * 99, cuts = Array.from({ length: 7 + det * 3 }, () => { const a = R() * 6.283, c = R() * 1.7 - 0.7, q = Math.sqrt(Math.max(0, 1 - c * c)); return [Math.sin(a) * q, c, Math.cos(a) * q, 1 - wob * (0.35 + R() * 1.0)]; });
    const pts = g.p.map(([X, Y, Z]) => { let q = 1 + wob * 0.16 * (Math.sin(X * 5.1 + s0) + Math.sin(Y * 6.3 + s0 * 1.7 + X * 2) + Math.sin(Z * 5.7 + s0 * 2.3)); for (const c of cuts) { const d = X * c[0] + Y * c[1] + Z * c[2]; if (d > 0.05) q = Math.min(q, c[3] / d); } return [x + X * rx * q, y + Y * ry * q * (Y < 0 ? 1 + root : 1), z + Z * rz * q]; });
    this.shell(pts, g.i, (v) => ao + (1.05 - ao) * Math.min(1, Math.max(0, (v[1] - y) / ry * 0.5 + 0.55)), 0.5); this.sh[this.sh.length - 1][2] = true; return this;
  }
  /** Скален стълб: пукнат на блокове, с первази. prof(t) = радиус спрямо височината 0..1; sq = сплескване по z. */
  pillar(r, h, R, { n = 8, m = 6, prof = () => 1, wob = 0.22, sq = 1, y = 0, x = 0, z = 0, ao = 0.55, lean = 0, tops = true } = {}) {
    if (GB.fine) { n = Math.round(n * 1.9); m = Math.round(m * 2.2); }
    const lx = (R() - 0.5) * lean * h, lz = (R() - 0.5) * lean * h, a0 = R() * 6, s0 = R() * 50, pts = [], idx = [], cut = Array.from({ length: 6 }, () => [R() * 6.283, 1 - wob * (0.15 + R() * 0.9), (R() - 0.5) * 0.5]), led = Array.from({ length: Math.ceil(m / 3) + 1 }, () => [R(), (R() - 0.4) * wob * 0.55]).sort((a, b) => a[0] - b[0]);
    for (let j = 0; j <= m; j++) { const t = Math.min(1, j / m + (j && j < m ? (R() - 0.5) * 0.3 / m : 0)); let sh = 0; for (const l of led) if (t > l[0]) sh = l[1]; const k = prof(j / m) * (1 - sh);
      for (let i = 0; i < n; i++) { const a = a0 + (i + (R() - 0.5) * 0.25) / n * 6.283; let q = 1 + wob * 0.3 * (Math.sin(a * 3 + s0 + t * 4) * 0.5 + Math.sin(a * 5 - s0 + t * 9) * 0.35) + (R() - 0.5) * wob * 0.22; for (const c of cut) { const d = Math.cos(a - c[0] - c[2] * t); if (d > 0.1) q = Math.min(q, c[1] / d); } pts.push([x + lx * t + Math.sin(a) * r * k * q, y + h * t, z + lz * t + Math.cos(a) * r * k * q * sq]); } }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const e = (i + 1) % n, A = j * n + i, B = j * n + e; idx.push(A, B, B + n, A, B + n, A + n); }
    if (tops) { const c = [0, 0, 0]; for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) c[q] += pts[m * n + i][q] / n; c[1] += r * prof(1) * 0.16; pts.push(c); for (let i = 0; i < n; i++) idx.push(m * n + i, m * n + (i + 1) % n, pts.length - 1); }
    return this.shell(pts, idx, (v) => ao + (1 - ao) * Math.min(1, Math.max(0, (v[1] - y) / h) * 3), 0.55);
  }
  get tris() { return this.i.length / 3; }
  build() {
    const g = new THREE.BufferGeometry(), n = this.p.length / 3, N = new Int8Array(n * 4), C = new Uint8Array(n * 4), Q = new Uint8Array(n * 4);
    for (let k = 0; k < n; k++) for (let q = 0; q < 3; q++) { N[k * 4 + q] = Math.round(this.n[k * 3 + q] * 127); C[k * 4 + q] = Math.max(0, Math.min(255, Math.sqrt(Math.max(0, this.c[k * 3 + q]) * 0.5) * 255)); }
    for (let k = 0; k < n; k++) { Q[k * 4] = this.l[k * 4]; Q[k * 4 + 1] = this.l[k * 4 + 1] * 255; Q[k * 4 + 2] = this.l[k * 4 + 2]; Q[k * 4 + 3] = Math.min(255, this.l[k * 4 + 3] * 200); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aCol', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aLay', new THREE.BufferAttribute(Q, 4, false));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
GB.fine = true; // на ниско качество скалите се строят с по-малко стени
/** Слепени икосаедри за скалите: върхове и индекси. */
const ICO = [0, 1, 2, 3].map((d) => { const g = new THREE.IcosahedronGeometry(1, d), a = g.attributes.position, H = new Map(), p = [], i = []; for (let k = 0; k < a.count; k++) { const v = [a.getX(k), a.getY(k), a.getZ(k)], s = v.map((q) => Math.round(q * 1000)).join(); if (!H.has(s)) { H.set(s, p.length); p.push(v); } i.push(H.get(s)); } g.dispose(); return { p, i }; });

// ---------- листна геометрия и дървета
const TAU = Math.PI * 2;
export class Leaf {
  constructor(map = LEAF) { this.map = map; this.p = []; this.n = []; this.u = []; this.c = []; this.s = []; this.i = []; }
  v(x, y, z, nx, ny, nz, u, v, k, s) { const l = Math.hypot(nx, ny, nz) || 1; this.p.push(x, y, z); this.n.push(nx / l, ny / l, nz / l); this.u.push(u, v); const q = Array.isArray(k) ? k : [k, k, k]; this.c.push(...q); this.s.push(s); return this.s.length - 1; }
  /** Карта с текстура: център c, оси a (ширина) и b (височина), нормалата идва отвън. */
  card(cell, c, a, b, nf, k, s) { const U0 = this.map[cell]; const f = (sa, sb, u, v) => { const x = c[0] + a[0] * sa + b[0] * sb, y = c[1] + a[1] * sa + b[1] * sb, z = c[2] + a[2] * sa + b[2] * sb, n = nf(x, y, z); return this.v(x, y, z, n[0], n[1], n[2], U0[0] + u * U0[2], U0[1] + v * U0[3], typeof k === 'function' ? k(x, y, z) : k, typeof s === 'function' ? s(x, y, z) : s); }; const i = f(-0.5, -0.5, 0, 0); f(0.5, -0.5, 1, 0); f(0.5, 0.5, 1, 1); f(-0.5, 0.5, 0, 1); this.i.push(i, i + 1, i + 2, i, i + 2, i + 3); }
  tube(pts, n = 6, cell = 'bark', tint = 1, sw = 0) { // стъбло с кора: UV в плътна част на атласа (кората се рисува с цвят по върховете)
    const b0 = this.s.length, U0 = this.map[cell]; let len = 0; pts.forEach(([x, y, z, r], j) => { if (j) len += Math.hypot(x - pts[j - 1][0], y - pts[j - 1][1], z - pts[j - 1][2]); const V = Math.abs((len * 0.32 + 1) % 2 - 1); for (let i = 0; i <= n; i++) { const a = i / n * TAU, s = Math.sin(a), c = Math.cos(a), k = Array.isArray(tint) ? tint.map((q) => q * (0.85 + 0.3 * ((i * 7 + j * 3) % 5) / 4)) : tint; this.v(x + s * r, y, z + c * r, s, 0.1, c, U0[0] + U0[2] * (0.03 + 0.94 * i / n), U0[1] + U0[3] * (0.03 + 0.94 * V), k, typeof sw === 'function' ? sw(y) : sw); } });
    for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < n; i++) { const k = b0 + j * (n + 1) + i, q = k + n + 1; this.i.push(k, k + 1, q + 1, k, q + 1, q); }
  }
  /** Клон или дънер с истинско напречно сечение по посоката си. pts: [x,y,z,r]; tint(y, i); roots = колко излизат корените. */
  limb(pts, n, cell, { tint = 1, sw = 0, roots = 0, v0 = 0, vs = 0.34, a0 = 0 } = {}) {
    const b0 = this.s.length, U0 = this.map[cell], m = pts.length, T = new THREE.Vector3(), A = new THREE.Vector3(1, 0, 0), B = new THREE.Vector3(); let len = v0;
    for (let j = 0; j < m; j++) { const p = pts[j], q0 = pts[Math.max(0, j - 1)], q1 = pts[Math.min(m - 1, j + 1)]; T.set(q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]).normalize(); A.addScaledVector(T, -A.dot(T)); if (A.lengthSq() < 0.01) { A.set(0, 0, 1).addScaledVector(T, -T.z); } A.normalize(); B.crossVectors(T, A); if (j) len = Math.min(len + Math.hypot(p[0] - q0[0], p[1] - q0[1], p[2] - q0[2]) * vs, Math.floor(len + 1.001)); const V = Math.abs((len + 1) % 2 - 1), /* кората се обръща само на пръстен, иначе би се размазала */ f = roots * clamp(1 - p[1] / 1.15, 0, 1) ** 2.2;
      for (let i = 0; i <= n; i++) { const a = a0 + i / n * TAU, lobe = i % 2 ? 0 : 0.7 + 0.5 * Math.sin((i % n) * 2.7 + a0 * 5), r = p[3] * (1 + f * lobe), c = Math.cos(a), s = Math.sin(a), nx = A.x * c - B.x * s, ny = A.y * c - B.y * s, nz = A.z * c - B.z * s, k = (typeof tint === 'function' ? tint(p[1], p) : tint), d = f && i % 2 ? 1 - 0.25 * Math.min(1, f * 2) : 1; this.v(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r, nx, ny + 0.12, nz, U0[0] + U0[2] * i / n, U0[1] + U0[3] * V, Array.isArray(k) ? k.map((q) => q * d) : k * d, typeof sw === 'function' ? sw(p[1]) : sw); } }
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) { const k = b0 + j * (n + 1) + i, q = k + n + 1; this.i.push(k, k + 1, q + 1, k, q + 1, q); }
  }
  /** Отсечен край на труп: светло дърво с нормала по оста d. */
  disc(o, d, r, n, cell, k) { const U0 = this.map[cell], T = new THREE.Vector3(...d).normalize(), A = new THREE.Vector3(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0).cross(T).normalize(), B = new THREE.Vector3().crossVectors(T, A), at = (x, y, q) => this.v(o[0] + (A.x * x + B.x * y) * r, o[1] + (A.y * x + B.y * y) * r, o[2] + (A.z * x + B.z * y) * r, T.x, T.y, T.z, U0[0] + U0[2] * (0.5 + x * 0.1), U0[1] + U0[3] * (0.5 + y * 0.1), k.map((v) => v * q)), c = at(0, 0, 0.8); for (let i = 0; i < n; i++) at(Math.sin(i / n * TAU), Math.cos(i / n * TAU), 1); for (let i = 0; i < n; i++) this.i.push(c, c + 1 + (i + 1) % n, c + 1 + i); }
  /** Клонка с листа: тръгва от o по d, увисва (droop) и е прегъната по дължината (fold). seg части по дължина. */
  spray(cell, o, d, side, len, w, { droop = 0, fold = 0, seg = 1, lift = 0 }, nf, kf, sf) {
    const U0 = this.map[cell], b0 = this.s.length, rows = fold ? 3 : 2; for (let j = 0; j <= seg; j++) { const t = j / seg, y = -droop * t * t * len + lift * Math.max(0, t - 0.6) * len; for (let i = 0; i < rows; i++) { const v = i / (rows - 1), e = (v - 0.5) * w, f = fold ? -Math.abs(v - 0.5) * 2 * fold * w : 0, x = o[0] + d[0] * len * t + side[0] * e, Y = o[1] + d[1] * len * t + side[1] * e + y + f, z = o[2] + d[2] * len * t + side[2] * e, n = nf(x, Y, z); this.v(x, Y, z, n[0], n[1], n[2], U0[0] + U0[2] * t, U0[1] + U0[3] * v, kf(x, Y, z, t), sf(x, Y, z)); } }
    for (let j = 0; j < seg; j++) for (let i = 0; i < rows - 1; i++) { const k = b0 + j * rows + i, q = k + rows; this.i.push(k, q, q + 1, k, q + 1, k + 1); }
  }
  build() { const g = new THREE.BufferGeometry(), n = this.s.length, N = new Int8Array(n * 4), C = new Uint8Array(n * 4); for (let k = 0; k < n; k++) for (let q = 0; q < 3; q++) { N[k * 4 + q] = this.n[k * 3 + q] * 127; C[k * 4 + q] = clamp(Math.sqrt(Math.max(this.c[k * 3 + q], 0) * 0.5) * 255, 0, 255); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aCol', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.s, 1)); g.setIndex(this.i); g.computeBoundingBox(); return g; }
}

const lerp = (a, b, t) => a + (b - a) * t, along = (P, y) => { let i = 1; while (i < P.length - 1 && P[i][1] < y) i++; const a = P[i - 1], b = P[i], t = clamp((y - a[1]) / (b[1] - a[1]), 0, 1); return [0, 1, 2, 3].map((q) => lerp(a[q], b[q], t)); };
const V3 = () => new THREE.Vector3(), Yup = new THREE.Vector3(0, 1, 0);
/** Листата на корона: букети около краищата на клоните. cl: [x,y,z,r,сплескване]; C: център и полуоси на цялата корона. */
function foliage(L, R, cl, C, { cell, n, size, H, tint, spray = 0.42, hang = 0.12, flat = 0, sway = 1, tipW = 0.8 }) {
  const tot = cl.reduce((s, c) => s + c[3] ** 2, 0), sf = (x, y, z) => (0.12 + 0.88 * clamp(y / H, 0, 1)) * sway, w = V3(), A = V3(), B = V3(), D = V3();
  for (const [X, Y, Z, r, ry = 0.78] of cl) {
    const m = Math.max(3, Math.round(n * r * r / tot)), a0 = R() * TAU;
    const nf = (x, y, z) => [(x - X) / r * 0.85 + (x - C[0]) / C[3] * 0.7, (y - Y) / r * 0.85 + (y - C[1]) / C[4] * 0.6 + 0.3, (z - Z) / r * 0.85 + (z - C[2]) / C[3] * 0.7];
    for (let i = 0; i < m; i++) {
      const t = (i + 0.5) / m, yy = 1 - t * 1.72, q = Math.sqrt(Math.max(0, 1 - yy * yy)), a = a0 + i * 2.39996 + R() * 0.5, d = [Math.sin(a) * q, yy, Math.cos(a) * q], hue = 0.9 + R() * 0.2, warm = (R() - 0.5) * 0.12, S = size * (0.82 + R() * 0.4);
      const kf = (x, y, z) => { const e = Math.hypot((x - C[0]) / C[3], (y - C[1]) / C[4], (z - C[2]) / C[3]), k = 1.72 * (0.5 + 0.5 * clamp((e - 0.2) / 0.7, 0, 1)) * (0.72 + 0.4 * clamp((y - Y) / (r * ry), -1, 1)) * (0.88 + 0.16 * clamp((y - C[1]) / C[4], -1, 1)) * hue; return [k * tint[0] * (1 + warm), k * tint[1], k * tint[2] * (1 - warm)]; };
      if ((i * 0.618 + 0.3) % 1 < spray) { // клонка навън: накъсва силуета
        D.set(d[0], d[1] * (1 - flat) * (d[1] > 0 ? 0.4 : 0.8) - hang * (0.4 + R()), d[2]).normalize(); A.crossVectors(D, Yup); if (A.lengthSq() < 0.02) A.set(1, 0, 0); A.normalize().applyAxisAngle(D, (R() - 0.5) * (flat ? 1.1 : 2.6)); const l = S * 1.12, e = r * 1.16 - l * 0.7; L.spray(cell + '_s', [X + d[0] * e, Y + d[1] * e * ry, Z + d[2] * e], [D.x, D.y, D.z], [A.x, A.y, A.z], l, S * tipW, { droop: hang * 0.5 }, nf, kf, sf);
      } else {
        const rr = r * (0.5 + R() * 0.34); w.set(d[0] + (R() - 0.5) * 0.8, d[1] * 0.8 + flat * 1.6 + (R() - 0.5) * 0.8, d[2] + (R() - 0.5) * 0.8).normalize(); A.crossVectors(Yup, w); if (A.lengthSq() < 0.01) A.set(1, 0, 0); A.normalize(); B.crossVectors(w, A); const g = R() * TAU, c = Math.cos(g) * S, s = Math.sin(g) * S;
        L.card(cell, [X + d[0] * rr, Y + d[1] * rr * ry, Z + d[2] * rr], [A.x * c + B.x * s, A.y * c + B.y * s, A.z * c + B.z * s], [B.x * c - A.x * s, B.y * c - A.y * s, B.z * c - A.z * s], nf, kf, sf);
      }
    }
  }
}
/** Широколистно или бор: дънер с корени, който се разклонява; букетите листа стоят в краищата на клоните. */
function crownTree(o, q) {
  const L = new Leaf(TREE), R = rng(o.seed), sw = (y) => clamp(y / o.H, 0, 1) * 0.9, P = o.trunk, cl = [], bt = (y) => { const k = 1 - 0.42 * clamp((y - o.dark) / 2.2, 0, 1) - 0.22 * clamp(1 - y / 0.6, 0, 1); return o.bark[1].map((v) => v * k); };
  L.limb(P, o.sides ? Math.min(o.sides, q.sides) : q.sides, o.bark[0], { tint: bt, sw, roots: o.roots, a0: R() * 6, vs: o.vs }); let az = R() * TAU;
  for (const [cnt, y0, y1, reach, e0, e1, cr, sub, ry] of o.rings) for (let i = 0; i < cnt; i++) {
    const f = (i + 0.5) / cnt, ff = (i * 0.618 + 0.2) % 1; az += o.gold ? 2.39996 : TAU / cnt; const a = az + (R() - 0.5) * 0.5, S = along(P, lerp(y0, y1, o.gold ? f : ff)), re = reach * (0.84 + R() * 0.3), E = [S[0] * 0.6 + Math.sin(a) * re, lerp(e0, e1, o.gold ? f : (i * 0.618 + 0.6) % 1), S[2] * 0.6 + Math.cos(a) * re], r0 = Math.min(S[3] * 0.72, 0.05 + re * o.thick), bend = o.bend, wob = (R() - 0.5) * 0.24 * re;
    const at = (t) => { const h = lerp(t, t * t, bend); return [lerp(S[0], E[0], t) + Math.cos(a) * wob * Math.sin(t * 3.1), lerp(S[1], E[1], h), lerp(S[2], E[2], t) - Math.sin(a) * wob * Math.sin(t * 3.1), r0 * (1 - 0.78 * t)]; }, p = q.seg > 2 ? [0, 0.3, 0.64, 0.98].map(at) : [0, 0.5, 0.98].map(at); p[0][3] *= 1.25;
    if (q.limbs || i % 2 === 0) L.limb(p, q.lim, o.bark[0], { tint: bt, sw, vs: 0.5, v0: i }); cl.push([E[0], E[1], E[2], cr * (0.88 + R() * 0.26), ry]);
    for (let k = 0; k < sub; k++) { const s = (k + i) % 2 ? 1 : -1, M = at(0.52 + R() * 0.12), b = a + s * (0.75 + R() * 0.3), l = re * 0.52, e = [M[0] + Math.sin(b) * l, M[1] + l * (o.rise ?? 0.62) + 0.2, M[2] + Math.cos(b) * l, 0.02]; if (q.limbs) L.limb([M, e], 3, o.bark[0], { tint: bt, sw, vs: 0.5 }); cl.push([e[0], e[1], e[2], cr * (0.72 + R() * 0.2), ry]); } }
  for (const c of o.extra || []) cl.push(c); if (q.limbs) for (const [y, a, l] of o.stubs || []) { const S = along(P, y); L.limb([[S[0], y, S[2], 0.045], [S[0] + Math.sin(a) * l, y + l * 0.12, S[2] + Math.cos(a) * l, 0.012]], 3, o.bark[0], { tint: o.bark[1].map((v) => v * 0.7), sw }); }
  foliage(L, R, cl, o.crown, { ...o.leaf, n: Math.round(o.leaf.n * q.k), size: o.leaf.size * q.z, H: o.H }); return L.build();
}
/** Смърч: клоните вървят спираловидно, увисват и се вдигат на върха; никакви равни етажи. */
function spruceTree(q) {
  const L = new Leaf(TREE), R = rng(33), H = 14.5, sw = (y) => clamp(y / H, 0, 1) * 0.8, bt = (y) => { const k = (0.78 - 0.3 * clamp((y - 0.8) / 1.5, 0, 1)); return [k * 0.98, k * 0.92, k * 0.88]; }; L.limb([[0, -1.1, 0, 0.62], [0, 0.05, 0, 0.44], [0.02, 0.9, 0, 0.33], [0.05, H * 0.5, 0.03, 0.2], [0, H * 0.96, 0, 0.03]], q.sides, 'bark_pine', { tint: bt, sw, roots: 0.7 });
  const n = Math.round(124 * q.k); for (let i = 0; i < n; i++) {
    const k = Math.pow((i + 0.5) / n, 0.86), y = lerp(1.15, H - 0.75, k), env = 3.5 * Math.pow(1 - k, 0.8) + 0.42, a = i * 2.39996 + (R() - 0.5) * 0.5, len = env * (0.76 + R() * 0.36) * (1 + 0.1 * Math.sin(a * 2 + 1)), s = Math.sin(a), c = Math.cos(a), up = lerp(-0.2, 0.5, k * k) + (R() - 0.5) * 0.12, w = Math.max(0.62, len * (0.6 + R() * 0.1)) * q.z, hue = 0.88 + R() * 0.24;
    L.spray('spruce', [s * 0.05, y, c * 0.05], [s, up, c], [c, (R() - 0.5) * 0.3, -s], len, w, { droop: lerp(0.42, 0.12, k), fold: 0.26, seg: q.k > 0.7 && k < 0.3 ? 2 : 1, lift: 0.3 }, (x, yy, z) => [x / env, 0.42 + (yy - y) * 0.5, z / env], (x, yy, z, t) => { const v = 1.66 * (0.54 + 0.56 * Math.pow(t, 0.8)) * (0.8 + 0.3 * k) * hue; return [v * 1.02, v * 1.02, v * 0.88]; }, (x, yy, z) => sw(yy) + 0.05); }
  { const m = Math.round(16 * q.k); for (let i = 0; i < m; i++) { const k = (i + 0.4) / m, y = lerp(2.6, H - 2, k), a = i * 2.39996 + 1, r = 1.7 * Math.pow(1 - k, 0.8) + 0.4, s = Math.sin(a), c = Math.cos(a); L.spray('spruce_s', [0, y, 0], [s * 0.62, -0.78, c * 0.62], [c, 0, -s], r * 1.7, r * 1.7, {}, (x, yy, z) => [x, 0.3, z], (x, yy, z) => { const v = 0.4 + 0.3 * Math.hypot(x, z) / r; return [v * 0.95, v, v * 0.95]; }, (x, yy) => sw(yy)); } } // тъмна вътрешност: стволът не прозира като прът
  for (const a of [0.4, 1.97]) L.spray('spruce_s', [0, H - 1.7, 0], [0, 1, 0], [Math.cos(a), 0, Math.sin(a)], 1.9, 0.95, {}, (x, y, z) => [x, 0.6, z], () => [1.0, 1.06, 0.96], () => 0.85); return L.build();
}
function deadTree(q) {
  const L = new Leaf(TREE), R = rng(9), sw = (y) => clamp(y / 7, 0, 1) * 0.4, col = [0.98, 0.95, 0.9], T = [[0, -0.9, 0, 0.5], [0, 0.05, 0, 0.36], [0.06, 1.1, 0.04, 0.25], [-0.1, 2.5, 0.12, 0.2], [0.12, 3.9, 0, 0.15], [0.02, 5.2, -0.16, 0.09], [0.22, 6.4, -0.1, 0.02]]; L.limb(T, q.sides, 'bark_oak', { tint: (y) => col.map((v) => v * (1 - 0.25 * clamp(1 - y, 0, 1))), sw, roots: 0.9, a0: 1 }); let az = 1;
  const N = q.k > 0.7 ? 8 : 6; for (let i = 0; i < N; i++) { az += 2.39996 + (R() - 0.5) * 0.5; const y = 2.1 + i / N * 3.4, S = along(T, y), l = (2.3 - i * 0.17) * (0.8 + R() * 0.4), at = (t, j = 0) => [S[0] + Math.sin(az + j) * l * t, y + l * (0.28 * t + 0.62 * t * t), S[2] + Math.cos(az + j) * l * t, S[3] * 0.62 * (1 - t * 0.85)], p = [at(0), at(0.36, 0.22), at(0.7, -0.12), at(1, 0.14)]; L.limb(p, q.lim, 'bark_oak', { tint: col, sw, vs: 0.6 });
    for (const [t, s] of [[1, 1], [2, -1], ...(q.limbs ? [[2, 0.6]] : [])]) { const M = p[t], b = az + s * (0.8 + R() * 0.4), e = l * (0.5 - t * 0.09); L.limb([[M[0], M[1], M[2], M[3] * 0.7], [M[0] + Math.sin(b) * e * 0.5, M[1] + e * 0.22, M[2] + Math.cos(b) * e * 0.5, M[3] * 0.42], [M[0] + Math.sin(b + 0.3) * e, M[1] + e * (0.5 + R() * 0.4), M[2] + Math.cos(b + 0.3) * e, 0.008]], 3, 'bark_oak', { tint: col, sw, vs: 0.6 }); } } return L.build();
}
/** Храст: няколко стъбла и купчинки листа до земята, същият строеж като короните. */
function shrub(cell, w, h, n, seed, tint, size, stems = 3, flat = 0) {
  const L = new Leaf(TREE), R = rng(seed), cl = [[0, h * 0.31, 0, w * 0.33, h * 0.5 / w / 0.33]]; for (let i = 0; i < (n > 20 ? 4 : 2); i++) { const a = i * 1.7 + R(), q = w * 0.27; cl.push([Math.sin(a) * q, h * (0.18 + (i % 3) * 0.14), Math.cos(a) * q, w * 0.17, 0.95]); }
  for (let i = 0; i < Math.min(stems, cl.length - 1); i++) { const c = cl[i + 1]; L.limb([[0, -0.2, 0, 0.05], [c[0] * 0.8, c[1] * 1.1, c[2] * 0.8, 0.012]], 3, 'bark_oak', { tint: 0.6, sw: 0.1 }); }
  foliage(L, R, cl, [0, h * 0.2, 0, w * 0.5, h * 0.75], { cell: cell, n, size, H: h * 2.2, tint, spray: TREE[cell + '_s'] ? 0.3 : 0, hang: -0.1, flat, sway: 0.5 }); return L.build();
}
/** Моделите на дърветата и храстите за дадено ниво. */
export function treeGeos(level) {
  const q = { low: { k: 0.5, z: 1.32, sides: 6, lim: 3, seg: 2, limbs: false }, medium: { k: 0.54, z: 1.28, sides: 7, lim: 3, seg: 2, limbs: true }, high: { k: 1, z: 1, sides: 10, lim: 4, seg: 3, limbs: true } }[level], b = (n) => Math.round(n * (level === 'high' ? 1 : 0.42)), z = level === 'high' ? 1 : 1.42;
  return {
    tree_oak: crownTree({ seed: 3, H: 9.5, dark: 3, roots: 0.6, bark: ['bark_oak', [1.1, 1.04, 0.94]], thick: 0.055, bend: 0.35, trunk: [[0, -1.1, 0, 0.72], [0, 0.05, 0, 0.56], [0.03, 0.8, 0.02, 0.44], [-0.08, 2.4, 0.06, 0.37], [0.12, 4.2, -0.05, 0.26], [0.02, 6.4, 0.1, 0.1]], rings: [[5, 2.3, 3.1, 3.35, 4.3, 5.5, 1.4, 1], [4, 3.4, 4.4, 2.05, 6.3, 7.1, 1.4, 1], [2, 4.8, 5.6, 0.9, 7.9, 8.3, 1.3, 0]], crown: [0, 5.3, 0, 4.7, 3.9], leaf: { cell: 'oak', n: 205, size: 1.75, tint: [0.92, 0.93, 0.78], spray: 0.36, hang: 0.1 } }, q),
    tree_beech: crownTree({ seed: 7, H: 12, dark: 3.4, roots: 0.55, vs: 0.36, bark: ['bark_beech', [1.02, 0.94, 0.82]], thick: 0.045, bend: 0.1, rise: 0.9, trunk: [[0, -1.1, 0, 0.6], [0, 0.05, 0, 0.45], [0.02, 0.8, 0, 0.35], [0.1, 3, -0.05, 0.29], [-0.04, 6.4, 0.08, 0.17], [0.06, 9.8, 0, 0.05]], rings: [[5, 2.9, 4.2, 2.55, 4.7, 6.0, 1.25, 1], [4, 4.6, 6.2, 2.15, 7.0, 8.2, 1.3, 1], [3, 6.6, 8.2, 1.25, 9.1, 10.1, 1.15, 0]], extra: [[0.05, 10.9, 0, 1.0, 1.05]], crown: [0, 7.0, 0, 3.7, 5.0], leaf: { cell: 'beech', n: 205, size: 1.62, tint: [0.90, 0.93, 0.80], spray: 0.4, hang: 0.16 } }, q),
    tree_birch: crownTree({ seed: 12, H: 10, dark: 6.5, gold: true, roots: 0.5, vs: 0.8, sides: 8, bark: ['bark_birch', [1.02, 0.98, 0.90]], thick: 0.03, bend: -0.1, rise: 0.1, trunk: [[0, -0.9, 0, 0.3], [0, 0.05, 0, 0.22], [0.02, 0.6, 0, 0.17], [0.09, 1.75, 0.02, 0.152], [0.15, 2.9, 0.05, 0.138], [0.12, 4.1, 0.08, 0.12], [0.05, 5.4, 0.11, 0.1], [0.03, 7, 0.1, 0.075], [0.1, 9.4, 0, 0.02]], rings: [[14, 2.9, 8.2, 1.18, 3.9, 8.9, 0.86, 0, 1.15]], extra: [[0.1, 9.45, 0, 0.66, 1.2]], crown: [0.06, 6.2, 0.05, 2.15, 4.4], leaf: { cell: 'birch', n: 165, size: 1.24, tint: [1.06, 1.08, 0.86], spray: 0.62, hang: 1.15, tipW: 0.62 } }, q),
    tree_pine: crownTree({ seed: 21, H: 12.5, dark: 7.5, gold: true, roots: 0.6, bark: ['bark_pine', [1.12, 1.03, 0.94]], thick: 0.035, bend: 0.5, rise: 0.25, trunk: [[0, -1.1, 0, 0.5], [0, 0.05, 0, 0.39], [0.02, 0.8, 0, 0.31], [0.22, 4.2, 0.1, 0.25], [0.05, 8, 0.2, 0.17], [0.22, 11.6, 0.05, 0.05]], rings: [[6, 5.5, 8.2, 2.5, 6.4, 9.0, 1.18, 1, 0.5], [6, 8.4, 11, 1.7, 9.6, 11.4, 1.08, 0, 0.55]], extra: [[0.2, 12.0, 0.05, 0.95, 0.6]], stubs: [[3.4, 1, 0.8], [4.3, 3.6, 1.1], [5.0, 5.4, 0.9]], crown: [0.1, 8.6, 0.1, 3.5, 4.2], leaf: { cell: 'pine', n: 165, size: 1.55, tint: [0.94, 1.0, 1.04], spray: 0.45, hang: -0.12, flat: 0.55 } }, q),
    tree_spruce: spruceTree(q), tree_dead: deadTree(q),
    bush_berry: shrub('berry', 1.75, 1.4, b(34), 5, [1.3, 1.24, 1.05], 0.66 * z), herb_rose: shrub('rose', 1.55, 1.3, b(30), 8, [1.4, 1.34, 1.25], 0.6 * z), x_shrub: shrub('beech', 1.95, 1.75, b(36), 16, [0.95, 0.95, 0.76], 0.72 * z), x_klek: shrub('pine', 2.7, 1.25, b(36), 14, [0.95, 1, 0.86], 0.88 * z, 3, 0.25),
  };
}
