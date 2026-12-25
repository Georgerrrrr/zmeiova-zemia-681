// Строител на геометрия: примитиви с цвят, слой текстура и излъчване, слети в един буфер.
import * as THREE from 'three';
import { BUILD_LAYERS } from './world-tex.js';

const L = Object.fromEntries(BUILD_LAYERS.map((n, i) => [n, i]));
const _c = new THREE.Color(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _t = new THREE.Vector3();
export class GB {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.l = []; this.i = []; this.st = [new THREE.Matrix4()]; this.tex = 0; this.col = [1, 1, 1]; this.em = 0; this.us = 0.25; this.fl = 0; }
  get m() { return this.st[this.st.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1, sy = s, sz = s) { this.st.push(this.m.clone().multiply(_m.compose(_t.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(s, sy, sz)))); return this; }
  pop() { this.st.pop(); return this; }
  /** Материал: име на слой, цвят, излъчване 0..1, повторения на метър. */
  mat(tex, col = '#ffffff', em = 0, us = 0.25) { this.tex = L[tex] ?? 0; _c.set(col); this.col = [_c.r, _c.g, _c.b]; this.em = em; this.us = us; return this; }
  vert(x, y, z, nx, ny, nz, u, v, k = 1) { _v.set(x, y, z).applyMatrix4(this.m); _n.set(nx, ny, nz).transformDirection(this.m); this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.u.push(u, v); this.c.push(this.col[0] * k, this.col[1] * k, this.col[2] * k); this.l.push(this.tex, this.em, this.fl); return this.p.length / 3 - 1; }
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
  /** Кутия с център долу; ao = потъмняване в основата; t = стеснение горе. */
  box(w, h, d, x = 0, y = 0, z = 0, { ao = 0.72, t = 1, bottom = false, top = true } = {}) {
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
  hip(w, h, d, y, o = 0.5) { const a = w / 2 + o, b = d / 2 + o, r = Math.max(0, b - a), y0 = y - 0.12, y1 = y + h, k = [0.86, 0.86, 1.06, 1.06]; if (b >= a) { this.quad([a, y0, b], [a, y0, -b], [0, y1, -r], [0, y1, r], k); this.quad([-a, y0, -b], [-a, y0, b], [0, y1, r], [0, y1, -r], k); this.tri([-a, y0, b], [a, y0, b], [0, y1, r], [0.86, 0.86, 1.06]); this.tri([a, y0, -b], [-a, y0, -b], [0, y1, -r], [0.86, 0.86, 1.06]); } else { this.push(0, 0, 0, Math.PI / 2); this.hip(d, h, w, y, o); this.pop(); } return this; }
  beam(a, b, r = 0.1, r1 = r, n = 5) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); this.st.push(this.m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...a), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)))); this.cyl(r, r1, l, n, 0, 0, 0, { ao: 0.95, uv: 1 }); this.pop(); return this; }
  /** Неправилна скала (икосаедър), wob = грапавост. */
  rock(rx, ry, rz, R, { wob = 0.28, det = 1, y = 0, x = 0, z = 0, ao = 0.6, flat = true } = {}) {
    const g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, H = new Map(), s0 = R() * 99;
    const f = (i) => { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), k = `${X.toFixed(2)},${Y.toFixed(2)},${Z.toFixed(2)}`; if (!H.has(k)) H.set(k, 1 - wob / 2 + wob * Math.abs(Math.sin(X * 12.9 + Y * 78.2 + Z * 37.7 + s0) * 43758.5 % 1)); const q = H.get(k); return [x + X * rx * q, y + Y * ry * q, z + Z * rz * q]; };
    for (let i = 0; i < p.count; i += 3) { const a = f(i), b = f(i + 1), c = f(i + 2), k = (v) => ao + (1.05 - ao) * Math.min(1, Math.max(0, (v[1] - y) / ry * 0.5 + 0.55)); this.tri(a, b, c, [k(a), k(b), k(c)]); } g.dispose(); return this;
  }
  /** Скален стълб: пръстени с неправилен контур, плоско осветени. prof(t) = радиус спрямо височината 0..1; sq = сплескване по z. */
  pillar(r, h, R, { n = 8, m = 6, prof = () => 1, wob = 0.22, sq = 1, y = 0, x = 0, z = 0, ao = 0.55, lean = 0, tops = true } = {}) {
    const lx = (R() - 0.5) * lean * h, lz = (R() - 0.5) * lean * h, G = [], base = Array.from({ length: n }, () => 1 - wob / 2 + R() * wob), a0 = R() * 6;
    for (let j = 0; j <= m; j++) { const t = j / m, k = prof(t), o = []; for (let i = 0; i < n; i++) { const a = a0 + (i + (R() - 0.5) * 0.35) / n * Math.PI * 2, q = r * k * base[i] * (1 - wob * 0.25 + R() * wob * 0.5); o.push([x + lx * t + Math.sin(a) * q, y + h * (t + (j && j < m ? (R() - 0.5) * 0.35 / m : 0)), z + lz * t + Math.cos(a) * q * sq]); } G.push(o); }
    const us = this.us; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const e = (i + 1) % n, k0 = ao + (1 - ao) * Math.min(1, j / m * 3), k1 = ao + (1 - ao) * Math.min(1, (j + 1) / m * 3), v = 0.9 + ((i * 7 + j * 3) % 5) * 0.045; this.quad(G[j][i], G[j][e], G[j + 1][e], G[j + 1][i], [k0 * v, k0 * v, k1 * v, k1 * v], us); }
    if (tops) { const T = G[m], c = [0, 0, 0]; for (const v of T) for (let q = 0; q < 3; q++) c[q] += v[q] / n; c[1] += r * 0.12; for (let i = 0; i < n; i++) this.tri(T[i], T[(i + 1) % n], c, [1, 1, 1.08]); } return this;
  }
  get tris() { return this.i.length / 3; }
  build() {
    const g = new THREE.BufferGeometry(), n = this.p.length / 3, N = new Int8Array(n * 4), C = new Uint8Array(n * 4), Q = new Uint8Array(n * 4);
    for (let k = 0; k < n; k++) for (let q = 0; q < 3; q++) { N[k * 4 + q] = Math.round(this.n[k * 3 + q] * 127); C[k * 4 + q] = Math.max(0, Math.min(255, Math.sqrt(Math.max(0, this.c[k * 3 + q]) * 0.5) * 255)); }
    for (let k = 0; k < n; k++) { Q[k * 4] = this.l[k * 3]; Q[k * 4 + 1] = this.l[k * 3 + 1] * 255; Q[k * 4 + 2] = this.l[k * 3 + 2]; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aCol', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aLay', new THREE.BufferAttribute(Q, 4, false));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
