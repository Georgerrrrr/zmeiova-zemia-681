// Строител на геометрия: гладки „лофтове", елипсоиди, остриета и платна с тегла за кости.
// Всичко в един герой се слива в една геометрия (един draw call).
import * as THREE from 'three';

const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _col = new THREE.Color();
const colCache = new Map();
/** '#rrggbb' → линеен [r,g,b]. */
export function lin(hex) {
  if (Array.isArray(hex)) return hex;
  let c = colCache.get(hex);
  if (!c) { _col.set(hex || '#888888'); c = [_col.r, _col.g, _col.b]; if (colCache.size > 4000) colCache.clear(); colCache.set(hex, c); }
  return c;
}
/** Смесва два цвята (линейно). */
export const mix = (a, b, t) => { a = lin(a); b = lin(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
export const shade = (a, k) => { a = lin(a); return [Math.min(1, a[0] * k), Math.min(1, a[1] * k), Math.min(1, a[2] * k)]; };
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1e-6))); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const rnd = (seed) => { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export class Geo {
  /** @param q качество 0..1: множител за броя сегменти */
  constructor(q = 1) {
    this.q = q; this.p = []; this.n = []; this.c = []; this.u = []; this.m = []; this.si = []; this.sw = []; this.i = [];
    this.col = [1, 1, 1]; this.layer = 0; this.gloss = 0; this.emi = 0; this.w = 0; this.uvs = 1;
    this.mat = null; this.stack = [];
  }
  seg(n, min = 3) { return Math.max(min, Math.round(n * this.q)); }
  /** Задава материал: цвят, слой от текстурата, блясък 0..1, светене 0..1, мащаб на uv. */
  set(col, layer = 0, gloss = 0, emi = 0, uvs = 1) { this.col = lin(col); this.layer = layer; this.gloss = gloss; this.emi = emi; this.uvs = uvs; return this; }
  /** Кост: индекс, [[кост,тегло],...] или функция (x,y,z)→същото (в крайни координати). */
  bone(w) { this.w = w; return this; }
  push(m) { this.stack.push(this.mat); this.mat = this.mat ? this.mat.clone().multiply(m) : m.clone(); return this; }
  at(x, y, z, rx = 0, ry = 0, rz = 0, s = 1) {
    return this.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s)));
  }
  pop() { this.mat = this.stack.pop(); return this; }

  vert(x, y, z, u = 0, v = 0, col = this.col, w = this.w) {
    _v.set(x, y, z); if (this.mat) _v.applyMatrix4(this.mat);
    this.p.push(_v.x, _v.y, _v.z); this.n.push(0, 0, 0);
    this.c.push(col[0], col[1], col[2]); this.u.push(u * this.uvs, v * this.uvs);
    this.m.push(this.layer, this.gloss, this.emi);
    if (typeof w === 'function') w = w(_v.x, _v.y, _v.z);
    if (typeof w === 'number') { this.si.push(w, 0, 0, 0); this.sw.push(1, 0, 0, 0); } else {
      let s = 0; const k = Math.min(4, w.length); for (let i = 0; i < k; i++) s += w[i][1];
      for (let i = 0; i < 4; i++) { this.si.push(i < k ? w[i][0] : 0); this.sw.push(i < k ? w[i][1] / (s || 1) : 0); }
    }
    return this.p.length / 3 - 1;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }

  /** Гладки нормали за частта [v0..), сливащи съвпадащи върхове. */
  finish(v0, i0, flat = false) {
    const { p, n, i } = this;
    if (this.mat && this.mat.determinant() < 0) for (let k = i0; k < i.length; k += 3) { const t = i[k + 1]; i[k + 1] = i[k + 2]; i[k + 2] = t; }
    if (flat) { // разделя върховете
      const idx = i.splice(i0); const base = [];
      for (const v of idx) base.push(this._copy(v));
      for (let k = 0; k < base.length; k += 3) {
        this._fn(base[k], base[k + 1], base[k + 2]);
        for (let j = 0; j < 3; j++) { n[base[k + j] * 3] = _c.x; n[base[k + j] * 3 + 1] = _c.y; n[base[k + j] * 3 + 2] = _c.z; }
        i.push(base[k], base[k + 1], base[k + 2]);
      }
      return this;
    }
    const map = new Map(), rep = [];
    for (let v = v0; v < p.length / 3; v++) {
      const k = Math.round(p[v * 3] * 4000) + ',' + Math.round(p[v * 3 + 1] * 4000) + ',' + Math.round(p[v * 3 + 2] * 4000);
      let r = map.get(k); if (r === undefined) map.set(k, r = v); rep[v - v0] = r;
    }
    for (let k = i0; k < i.length; k += 3) {
      this._fn(i[k], i[k + 1], i[k + 2], true);
      for (let j = 0; j < 3; j++) { const r = rep[i[k + j] - v0] * 3; n[r] += _c.x; n[r + 1] += _c.y; n[r + 2] += _c.z; }
    }
    for (let v = v0; v < p.length / 3; v++) {
      const r = rep[v - v0]; if (r !== v) { n[v * 3] = n[r * 3]; n[v * 3 + 1] = n[r * 3 + 1]; n[v * 3 + 2] = n[r * 3 + 2]; continue; }
      const x = n[v * 3], y = n[v * 3 + 1], z = n[v * 3 + 2], l = Math.hypot(x, y, z) || 1; n[v * 3] = x / l; n[v * 3 + 1] = y / l; n[v * 3 + 2] = z / l;
    }
    return this;
  }
  _fn(a, b, c, raw) { const p = this.p; _a.set(p[a * 3], p[a * 3 + 1], p[a * 3 + 2]); _b.set(p[b * 3], p[b * 3 + 1], p[b * 3 + 2]).sub(_a); _c.set(p[c * 3], p[c * 3 + 1], p[c * 3 + 2]).sub(_a); _c.crossVectors(_b, _c); if (!raw) _c.normalize(); }
  _copy(v) { for (const [arr, k] of [[this.p, 3], [this.n, 3], [this.c, 3], [this.u, 2], [this.m, 3], [this.si, 4], [this.sw, 4]]) for (let j = 0; j < k; j++) arr.push(arr[v * k + j]); return this.p.length / 3 - 1; }

  /**
   * Лофт по пръстени: rings [{c:[x,y,z], r | rx,rz, col?, w?, pw?(суперелипса), m?(a)→множител, tilt?}]
   * opts: n сегменти, front вектор „напред" за сечението, cap0/cap1, flat, uv:[повторения около, повторения по дължина], from/to ъгъл (отворен лофт), two (двустранен)
   */
  loft(rings, o = {}) {
    const v0 = this.p.length / 3, i0 = this.i.length, n = o.n0 ? o.n0 : this.seg(o.n || 12, o.flat ? 3 : 5), R = rings.length;
    const from = o.from ?? 0, to = o.to ?? Math.PI * 2, uv = o.uv || [1, 1];
    const front = o.front ? new THREE.Vector3(...o.front) : null;
    const T = new THREE.Vector3(), F = new THREE.Vector3(), S = new THREE.Vector3();
    let L = 0; const lens = [0];
    for (let k = 1; k < R; k++) { const a = rings[k - 1].c, b = rings[k].c; L += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); lens.push(L); }
    let prevF = null;
    for (let k = 0; k < R; k++) {
      const g = rings[k], a = rings[Math.max(0, k - 1)].c, b = rings[Math.min(R - 1, k + 1)].c;
      if (g.t) T.set(...g.t); else T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (T.lengthSq() < 1e-9) T.set(0, 1, 0); T.normalize();
      if (front) F.copy(front); else if (prevF) F.copy(prevF); else F.set(0, 0, 1);
      F.addScaledVector(T, -F.dot(T)); if (F.lengthSq() < 1e-5) F.set(1, 0, 0).addScaledVector(T, -T.x); F.normalize(); prevF = F.clone();
      S.crossVectors(T, F);
      const rx = g.rx ?? g.r, rz = g.rz ?? g.r, pw = g.pw ?? o.pw ?? 1, col = g.col ? lin(g.col) : this.col, w = g.w ?? this.w;
      const sl = this.layer, sg = this.gloss; if (g.layer != null) this.layer = g.layer; if (g.gloss != null) this.gloss = g.gloss;
      for (let j = 0; j <= n; j++) {
        const t = from + (to - from) * j / n; let s = Math.sin(t), c = Math.cos(t);
        if (pw !== 1) { s = Math.sign(s) * Math.abs(s) ** pw; c = Math.sign(c) * Math.abs(c) ** pw; }
        const mm = g.m ? g.m(t) : 1, x = s * rx * mm, z = c * rz * mm;
        const cc = g.cf ? lin(g.cf(t, col)) : col;
        this.vert(g.c[0] + S.x * x + F.x * z, g.c[1] + S.y * x + F.y * z + (g.dy ? g.dy(t) : 0), g.c[2] + S.z * x + F.z * z, (g.u0 || 0) + uv[0] * j / n, uv[1] * (g.v ?? (o.vlen ? lens[k] : lens[k] / (L || 1))), cc, w);
      }
      this.layer = sl; this.gloss = sg;
    }
    const st = n + 1;
    for (let k = 0; k < R - 1; k++) for (let j = 0; j < n; j++) { const A = v0 + k * st + j; this.quad(A, A + 1, A + st + 1, A + st); }
    if (o.two) { const cnt = this.i.length; const mp = new Map(); for (let k = i0; k < cnt; k += 3) { const q = [this.i[k], this.i[k + 2], this.i[k + 1]].map((v) => { let r = mp.get(v); if (r === undefined) { r = this._copy(v); const d = 0.004; mp.set(v, r); this.c[r * 3] *= 0.6; this.c[r * 3 + 1] *= 0.6; this.c[r * 3 + 2] *= 0.6; this.p[r * 3 + 1] += 0; void d; } return r; }); this.i.push(...q); } this._finishTwo(v0, i0, cnt, mp); return this; }
    if (o.cap0) this._cap(v0, n, rings[0], true); if (o.cap1) this._cap(v0 + (R - 1) * st, n, rings[R - 1], false);
    return this.finish(v0, i0, o.flat);
  }
  _finishTwo(v0, i0, cnt, mp) { // нормали само от лицето, обърнати за опакото
    const tail = this.i.splice(cnt); const vEnd = Math.min(...mp.values()); const hold = [this.p, this.n].map((a) => a.splice(vEnd * 3));
    this.finish(v0, i0); this.p.push(...hold[0]); this.n.push(...hold[1]); this.i.push(...tail);
    for (const [a, b] of mp) for (let k = 0; k < 3; k++) this.n[b * 3 + k] = -this.n[a * 3 + k];
  }
  _cap(s, n, g, rev) {
    const col = g.col ? lin(g.col) : this.col; let x = 0, y = 0, z = 0; for (let j = 0; j < n; j++) { x += this.p[(s + j) * 3]; y += this.p[(s + j) * 3 + 1]; z += this.p[(s + j) * 3 + 2]; }
    const m = this.mat; this.mat = null; const c = this.vert(x / n, y / n, z / n, 0.5, 0.5, col, g.w ?? this.w); this.mat = m;
    for (let j = 0; j < n; j++) rev ? this.tri(c, s + j + 1, s + j) : this.tri(c, s + j, s + j + 1);
  }
  /** Тръба по точки: pts [[x,y,z]...], r число | масив | f(t). */
  tube(pts, r, o = {}) {
    const f = (k) => typeof r === 'number' ? r : typeof r === 'function' ? r(k / (pts.length - 1)) : r[k];
    return this.loft(pts.map((c, k) => ({ c, r: f(k), w: o.ws ? o.ws[k] : undefined, col: o.cols ? o.cols[k] : undefined })), { cap0: true, cap1: true, n: 8, ...o });
  }
  /** Елипсоид; def(dir:Vector3)→множител или промяна; colf(dir)→цвят. */
  ball(c, r, o = {}) {
    const [rx, ry, rz] = Array.isArray(r) ? r : [r, r, r], n = this.seg(o.n || 12, 5), h = this.seg(o.h || (o.n || 12) * 0.7, 3), v0 = this.p.length / 3, i0 = this.i.length, uv = o.uv || [2, 1];
    const t0 = o.t0 ?? 0, t1 = o.t1 ?? Math.PI, d = new THREE.Vector3();
    for (let k = 0; k <= h; k++) for (let j = 0; j <= n; j++) {
      const th = t0 + (t1 - t0) * k / h, ph = (o.p0 ?? 0) + ((o.p1 ?? Math.PI * 2) - (o.p0 ?? 0)) * j / n; d.set(Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph));
      const col = o.colf ? lin(o.colf(d)) : this.col; let k2 = 1, ox = 0, oy = 0, oz = 0; if (o.def) { const q = o.def(d); if (typeof q === 'number') k2 = q; else { [ox, oy, oz] = q; } }
      this.vert(c[0] + d.x * rx * k2 + ox, c[1] + d.y * ry * k2 + oy, c[2] + d.z * rz * k2 + oz, uv[0] * j / n, uv[1] * k / h, col);
    }
    const st = n + 1; for (let k = 0; k < h; k++) for (let j = 0; j < n; j++) { const A = v0 + k * st + j; this.quad(A, A + st, A + st + 1, A + 1); }
    return this.finish(v0, i0, o.flat);
  }
  /** Кутия със скосени ръбове. */
  box(c, s, o = {}) {
    const [x, y, z] = c, [w, h, d] = s.map((v) => v / 2), b = Math.min(o.b ?? 0.012, w * 0.6, h * 0.6, d * 0.6), tp = o.taper ?? 1; const uvk = o.uv ?? 1;
    const v0 = this.p.length / 3, i0 = this.i.length;
    const F = [[[0, 0, 1], [1, 0, 0], [0, 1, 0], w, h, d], [[0, 0, -1], [-1, 0, 0], [0, 1, 0], w, h, d], [[1, 0, 0], [0, 0, -1], [0, 1, 0], d, h, w], [[-1, 0, 0], [0, 0, 1], [0, 1, 0], d, h, w], [[0, 1, 0], [1, 0, 0], [0, 0, -1], w, d, h], [[0, -1, 0], [1, 0, 0], [0, 0, 1], w, d, h]];
    const id = [];
    for (const [N, U, V, a, bb, cc] of F) {
      const q = []; for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const P = [0, 1, 2].map((k) => N[k] * cc + U[k] * su * (a - b) + V[k] * sv * (bb - b)); const k = P[1] > 0 ? tp : 1;
        q.push(this.vert(x + P[0] * k, y + P[1], z + P[2] * k, uvk * (su * a + (o.uo || 0)), uvk * sv * bb));
      } id.push(q); this.quad(...q);
    }
    if (b > 0.0005 && this.q > 0.35) { // скосяване: ръбове и ъгли
      const g = (f, k) => id[f][k];
      for (const [a1, a2, b1, b2] of [[g(0, 1), g(0, 2), g(2, 3), g(2, 0)], [g(2, 1), g(2, 2), g(1, 3), g(1, 0)], [g(1, 1), g(1, 2), g(3, 3), g(3, 0)], [g(3, 1), g(3, 2), g(0, 3), g(0, 0)],
        [g(0, 2), g(0, 3), g(4, 0), g(4, 1)], [g(2, 2), g(2, 3), g(4, 1), g(4, 2)], [g(1, 2), g(1, 3), g(4, 2), g(4, 3)], [g(3, 2), g(3, 3), g(4, 3), g(4, 0)],
        [g(0, 0), g(0, 1), g(5, 2), g(5, 3)], [g(2, 0), g(2, 1), g(5, 1), g(5, 2)], [g(1, 0), g(1, 1), g(5, 0), g(5, 1)], [g(3, 0), g(3, 1), g(5, 3), g(5, 0)]]) this.quad(a1, b2, b1, a2);
      for (const t of [[g(0, 2), g(2, 3), g(4, 1)], [g(2, 2), g(1, 3), g(4, 2)], [g(1, 2), g(3, 3), g(4, 3)], [g(3, 2), g(0, 3), g(4, 0)], [g(2, 0), g(0, 1), g(5, 2)], [g(1, 0), g(2, 1), g(5, 1)], [g(3, 0), g(1, 1), g(5, 0)], [g(0, 0), g(3, 1), g(5, 3)]]) this.tri(...t);
    }
    for (let k = i0; k < this.i.length; k += 3) { // лицата гледат навън
      const I = this.i, a = I[k] * 3, q = I[k + 1] * 3, r = I[k + 2] * 3, p = this.p; if (!this._cc) this._cc = new THREE.Vector3(); this._cc.set(x, y, z); if (this.mat) this._cc.applyMatrix4(this.mat);
      const m = this.mat; this._fn(I[k], I[k + 1], I[k + 2], true); const out = (p[a] + p[q] + p[r] - 3 * this._cc.x) * _c.x + (p[a + 1] + p[q + 1] + p[r + 1] - 3 * this._cc.y) * _c.y + (p[a + 2] + p[q + 2] + p[r + 2] - 3 * this._cc.z) * _c.z;
      if ((out < 0) !== !!(m && m.determinant() < 0)) { const t = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = t; }
    }
    return this.finish(v0, i0, true);
  }
  cyl(c, r0, r1, h, o = {}) { return this.loft([{ c, r: r0 }, { c: [c[0], c[1] + h, c[2]], r: r1 }], { n: 10, cap0: true, cap1: true, flat: o.flat ?? true, ...o }); }
  cone(c, r, h, o = {}) { return this.cyl(c, r, 0.0005, h, { cap1: false, ...o }); }
  torus(c, R, r, o = {}) { // в равнина xz по подразбиране; ax='z' → в xy; o.a0..a1 дъга
    const n = this.seg(o.n || 16, 6), P = []; const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2;
    for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n, s = Math.sin(a) * R * (o.sx || 1), q = Math.cos(a) * R; P.push(o.ax === 'z' ? [c[0] + s, c[1] + q, c[2]] : o.ax === 'x' ? [c[0], c[1] + q, c[2] + s] : [c[0] + s, c[1], c[2] + q]); }
    const full = a1 - a0 > 6.28; const f = o.ax === 'z' ? [0, 0, 1] : o.ax === 'x' ? [1, 0, 0] : [0, 1, 0];
    const rings = P.map((p, k) => { const a = P[full && k === 0 ? n - 1 : Math.max(0, k - 1)], b = P[full && k === n ? 1 : Math.min(n, k + 1)]; return { c: p, rx: o.r2 || r, rz: r, t: [b[0] - a[0], b[1] - a[1], b[2] - a[2]] }; });
    return this.loft(rings, { n: o.m || 6, front: f, cap0: !full, cap1: !full, flat: o.flat, uv: o.uv || [1, 6] });
  }
  /** Платно: f(u,v)→[x,y,z], двустранно. wf(u,v)→тегла, cf(u,v)→цвят */
  sheet(nu, nv, f, o = {}) {
    nu = this.seg(nu, 2); nv = this.seg(nv, 2); const uv = o.uv || [1, 1];
    const v0 = this.p.length / 3, i0 = this.i.length;
    for (let k = 0; k <= nv; k++) for (let j = 0; j <= nu; j++) { const u = j / nu, v = k / nv, p = f(u, v); this.vert(p[0], p[1], p[2], u * uv[0], v * uv[1], o.cf ? lin(o.cf(u, v)) : this.col, o.wf ? o.wf(u, v) : this.w); }
    const st = nu + 1; for (let k = 0; k < nv; k++) for (let j = 0; j < nu; j++) { const A = v0 + k * st + j; this.quad(A, A + st, A + st + 1, A + 1); }
    this.finish(v0, i0);
    if (!o.one) { const vE = this.p.length / 3, iE = this.i.length, bk = o.back ? lin(o.back) : null; for (let v = v0; v < vE; v++) { const r = this._copy(v); for (let k = 0; k < 3; k++) { this.n[r * 3 + k] *= -1; this.c[r * 3 + k] = bk ? bk[k] : this.c[r * 3 + k] * 0.7; } } const d = vE - v0; for (let k = i0; k < iE; k += 3) this.i.push(this.i[k] + d, this.i[k + 2] + d, this.i[k + 1] + d); }
    return this;
  }
  /** Острие с ромбовидно сечение по +z: pts [[z, полуширина, полудебелина, изместване y]] (широчина по y). */
  blade(pts, o = {}) { const v0 = this.p.length / 3, i0 = this.i.length; for (const [z, w, t, y = 0] of pts) { this.vert(0, y + w, z, 0, z); this.vert(t, y, z, 0.5, z); this.vert(0, y - w * (o.back ?? 1), z, 1, z); this.vert(-t, y, z, 0.5, z); } for (let k = 0; k < pts.length - 1; k++) for (let j = 0; j < 4; j++) { const a = v0 + k * 4 + j, b = v0 + k * 4 + (j + 1) % 4; this.quad(a, a + 4, b + 4, b); } return this.finish(v0, i0, true); }
  /** Кичури козина/коса: по повърхност; place(k)→{p,d,l,r,col,w} */
  tufts(n, place) { n = Math.round(n * Math.min(1, this.q * 1.1)); for (let k = 0; k < n; k++) { const t = place(k / n, k); if (!t) continue; const { p, d, l, r } = t, m = [p[0] + d[0] * l * 0.5, p[1] + d[1] * l * 0.5 + l * 0.08, p[2] + d[2] * l * 0.5], e = [p[0] + d[0] * l, p[1] + d[1] * l - l * 0.06, p[2] + d[2] * l]; const c = this.col; if (t.col) this.col = lin(t.col); const b = this.w; if (t.w != null) this.w = t.w; const dk = shade(this.col, 0.62); this.loft([{ c: p, r: r * 0.85, col: dk }, { c: m, r }, { c: e, r: 0.002, col: shade(this.col, 1.18) }], { n0: this.q > 0.6 ? 4 : 3, uv: [1, 1] }); this.col = c; this.w = b; } return this; }

  get tris() { return this.i.length / 3; }
  build(skinned = true) {
    const g = new THREE.BufferGeometry(), N = this.p.length / 3;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    const nn = new Int8Array(N * 4), cc = new Uint8Array(N * 4), mm = new Uint8Array(N * 4), nr = this.n;
    for (let k = 0; k < N; k++) {
      for (let j = 0; j < 3; j++) { nn[k * 4 + j] = Math.round(Math.max(-1, Math.min(1, nr[k * 3 + j])) * 127); cc[k * 4 + j] = Math.round(Math.sqrt(Math.max(0, Math.min(1, this.c[k * 3 + j]))) * 255); }
      cc[k * 4 + 3] = 255; mm[k * 4] = this.m[k * 3]; mm[k * 4 + 1] = Math.round(Math.min(1, this.m[k * 3 + 1]) * 255); mm[k * 4 + 2] = Math.round(Math.min(1, this.m[k * 3 + 2]) * 255);
    }
    g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(cc, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(mm, 4, false));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2));
    if (skinned) {
      const si = new Uint8Array(N * 4), sw = new Uint8Array(N * 4);
      for (let k = 0; k < N; k++) { let tot = 0, mx = 0; for (let j = 0; j < 4; j++) { si[k * 4 + j] = this.si[k * 4 + j] + 1; const w = sw[k * 4 + j] = Math.round(this.sw[k * 4 + j] * 255); tot += w; if (w > sw[k * 4 + mx]) mx = j; } sw[k * 4 + mx] += 255 - tot; }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
    }
    g.setIndex(N > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1));
    return g;
  }
}
