// Моделирани прически (MakeHuman, CC0) от client/assets/models/kosi.bin: мрежа за мъж и за жена, нагодена към главата, и неутрална текстура, която приема всеки цвят.
import { smooth, lerp, shade } from './models-geo.js';
import { headShape } from './models-anat.js';
let K = null, raw = null, wait = null; const ref = [null, null];
export const kosi = () => K; export const kosiRaw = () => raw; export const KOSA = 40; // слоевете от 40 нагоре са от текстурата на косите (models-mat.js)
export const kosiLoaded = () => wait || (wait = fetch(new URL('../../assets/models/kosi.bin', import.meta.url)).then((r) => { if (!r.ok) throw new Error('kosi ' + r.status); return r.arrayBuffer(); }).then(setKosi).catch((e) => { console.warn('Прическите не се заредиха, ползвам сресаните с код', e); return false; }));
export function setKosi(b) {
  raw = b; const n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), g = (T, [o, l]) => new T(b, 4 + n + o, l);
  K = Object.fromEntries(H.l.map((e, i) => [e.k, { i, n: e.n, p: [g(Int16Array, e.m), g(Int16Array, e.f)], uv: g(Uint16Array, e.uv), ix: g(Uint16Array, e.i), t: g(Uint8Array, e.t) }])); return true;
}
/** Слага прическата k. o: mirror обръща пътя, keep(x, y, z) пропуска части, map(p) мести върхове. */
export function kosa(G, a, k, { B, HC }, w, o = {}) {
  const S = K?.[k]; if (!S) return false; const f = a.f ? 1 : 0, r0 = (ref[f] ||= headShape(a.f)).r, r1 = a.hs.r, P = S.p[f], v0 = G.p.length / 3, sx = o.mirror ? -1 : 1, ks = new Float32Array(S.n * 3), uvs = G.uvs; G.uvs = 1;
  for (let i = 0; i < S.n; i++) {
    let x = P[i * 3] / 12000 * sx, y = P[i * 3 + 1] / 12000, z = P[i * 3 + 2] / 12000; const d = Math.hypot(x, y, z) || 1, ph = Math.atan2(x, z), th = Math.acos(Math.max(-1, Math.min(1, y / d))), m = smooth(-0.12, -0.05, y), rn = r1(ph, th), q = lerp(1, rn / r0(ph, th), m) * (o.vol || 1), e = Math.max(d * q, m > 0.5 ? rn + 0.0015 : 0) / d; x *= e; y *= e; z *= e;
    const p = [x, y, z]; o.map?.(p); ks.set(p, i * 3);
  }
  const N = new Float32Array(S.n * 3), I = S.ix, fl = o.mirror ? [0, 2, 1] : [0, 1, 2];
  for (let t = 0; t < I.length; t += 3) { const A = I[t] * 3, C = I[t + fl[1]] * 3, D = I[t + fl[2]] * 3, ux = ks[C] - ks[A], uy = ks[C + 1] - ks[A + 1], uz = ks[C + 2] - ks[A + 2], vx = ks[D] - ks[A], vy = ks[D + 1] - ks[A + 1], vz = ks[D + 2] - ks[A + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [A, C, D]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; } }
  const c = a.hairC, dark = shade(c, 0.86); G.set(c, KOSA + S.i, 0.34, a.race === 'samodiva' ? 0.13 : 0, 1); const full = G.col.slice(); G.set(dark, KOSA + S.i, 0.34, a.race === 'samodiva' ? 0.13 : 0, 1); const low = G.col.slice();
  for (const side of G.q > 0.75 ? [1, -1] : [1]) { const b0 = G.p.length / 3; for (let i = 0; i < S.n; i++) {
    const x = ks[i * 3], y = ks[i * 3 + 1], z = ks[i * 3 + 2], d = Math.hypot(x, y * 0.6, z) || 1; let nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2]; const l = Math.hypot(nx, ny, nz) || 1, s = side * 0.45 / l; nx = nx * s + x / d * 0.75; ny = ny * s + y * 0.6 / d * 0.75 + 0.05; nz = nz * s + z / d * 0.75; const ln = Math.hypot(nx, ny, nz) || 1; // нормалите вървят с обема на главата, за да не личат листата
    const u = S.uv[i * 2] / 65535, v = S.uv[i * 2 + 1] / 65535, vi = G.vert(HC[0] + x, HC[1] + y, HC[2] + z, u, v, side > 0 ? full : low, w); G.n[vi * 3] = nx / ln; G.n[vi * 3 + 1] = ny / ln; G.n[vi * 3 + 2] = nz / ln; }
    for (let t = 0; t < I.length; t += 3) { const q = side * sx > 0 ? [I[t], I[t + 1], I[t + 2]] : [I[t], I[t + 2], I[t + 1]]; if (o.keep && !q.every((j) => o.keep(ks[j * 3], ks[j * 3 + 1], ks[j * 3 + 2]))) continue; G.tri(b0 + q[0], b0 + q[1], b0 + q[2]); } }
  G.uvs = uvs; return true;
}
