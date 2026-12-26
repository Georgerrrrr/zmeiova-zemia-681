// Строител на геометрия: примитиви с цвят, слой текстура и излъчване, слети в един буфер.
import * as THREE from 'three';
import { BUILD_LAYERS } from './world-tex.js';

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
