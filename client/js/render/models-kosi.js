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
/** Отблизо: всяка страна на четири, новите върхове лягат по дъга между нормалите, та силуетът да е объл. */
const fine = new Map();
function split(k, S) {
  let r = fine.get(k); if (r) return r; const P = S.p[0], I = S.ix, id = new Map(), rep = new Uint16Array(S.n), E = [], M = new Map(), ix = []; for (let i = 0; i < S.n; i++) { const q = P[i * 3] + ',' + P[i * 3 + 1] + ',' + P[i * 3 + 2]; let v = id.get(q); if (v === undefined) id.set(q, v = i); rep[i] = v; }
  const mid = (a, b) => { const q = a < b ? a * 65536 + b : b * 65536 + a; let v = M.get(q); if (v === undefined) { v = S.n + E.length; E.push([a, b]); M.set(q, v); } return v; };
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], x = mid(a, b), y = mid(b, c), z = mid(c, a); ix.push(a, x, z, x, b, y, z, y, c, x, y, z); }
  const uv = new Uint16Array((S.n + E.length) * 2); uv.set(S.uv); E.forEach(([a, b], j) => { for (const q of [0, 1]) uv[(S.n + j) * 2 + q] = (S.uv[a * 2 + q] + S.uv[b * 2 + q]) / 2; });  r = { rep, E, ix, uv }; fine.set(k, r); return r;
}
/** Нормали, общи за съвпадащите върхове: съседните кичури нямат ръб помежду си. */
function normals(p, n, I, rep) {
  const N = new Float32Array(n * 3); for (let t = 0; t < I.length; t += 3) { const A = I[t] * 3, C = I[t + 1] * 3, D = I[t + 2] * 3, ux = p[C] - p[A], uy = p[C + 1] - p[A + 1], uz = p[C + 2] - p[A + 2], vx = p[D] - p[A], vy = p[D + 1] - p[A + 1], vz = p[D + 2] - p[A + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [I[t], I[t + 1], I[t + 2]]) { const o = rep[q] * 3; N[o] += nx; N[o + 1] += ny; N[o + 2] += nz; } }
  for (let i = 0; i < n; i++) { const o = rep[i] * 3, l = Math.hypot(N[o], N[o + 1], N[o + 2]) || 1; if (rep[i] === i) for (let k = 0; k < 3; k++) N[o + k] /= l; } for (let i = 0; i < n; i++) if (rep[i] !== i) for (let k = 0; k < 3; k++) N[i * 3 + k] = N[rep[i] * 3 + k]; return N;
}
/** Слага прическата k. o: mirror обръща пътя, keep(x, y, z) пропуска части, map(p) мести върхове. */
export function kosa(G, a, k, { B, HC }, w, o = {}) {
  let S = K?.[k]; if (!S) return false; const f = a.f ? 1 : 0; let ks = new Float32Array(S.n * 3); const r0 = (ref[f] ||= headShape(a.f)).r, r1 = a.hs.r, P = S.p[f], v0 = G.p.length / 3, sx = o.mirror ? -1 : 1, uvs = G.uvs; G.uvs = 1;
  for (let i = 0; i < S.n; i++) {
    let x = P[i * 3] / 12000 * sx, y = P[i * 3 + 1] / 12000, z = P[i * 3 + 2] / 12000; const d = Math.hypot(x, y, z) || 1, ph = Math.atan2(x, z), th = Math.acos(Math.max(-1, Math.min(1, y / d))), m = smooth(-0.12, -0.05, y), rn = r1(ph, th), q = lerp(1, rn / r0(ph, th), m) * (o.vol || 1); let e = Math.max(d * q, m > 0.5 ? rn + 0.0015 : 0) / d; const hg = o.free ? 0 : 0.62 * smooth(0.015, 0.065, z) * smooth(0.035, 0.075, y); /* над челото косата ляга върху главата, вместо да виси като козирка */ if (hg) e = lerp(e, (rn + 0.0025) / d, hg); x *= e; y *= e; z *= e;
    const p = [x, y, z]; o.map?.(p); ks.set(p, i * 3);
  }
  if (G.q > 1.2 && S.ix.length < 21000) { // отблизо
    const { rep, E, ix, uv } = split(k, S), N0 = normals(ks, S.n, S.ix, rep), n = S.n + E.length, q = new Float32Array(n * 3); q.set(ks);
    E.forEach(([a, b], j) => { a *= 3; b *= 3; const w = (S.n + j) * 3; let da = 0, db = 0, dt = 0, L2 = 0; for (let c = 0; c < 3; c++) { const d = ks[b + c] - ks[a + c]; da += d * N0[a + c]; db += d * N0[b + c]; dt += N0[a + c] * N0[b + c]; L2 += d * d; } const m = dt > 0.2 && Math.abs(da) + Math.abs(db) < 0.9 * Math.sqrt(L2) ? 0.125 : 0; for (let c = 0; c < 3; c++) q[w + c] = (ks[a + c] + ks[b + c]) / 2 + m * (db * N0[b + c] - da * N0[a + c]); });
    ks = q; S = { i: S.i, n, ix, uv };
  }
  if (o.post) for (let i = 0; i < S.n; i++) { const p = [ks[i * 3], ks[i * 3 + 1], ks[i * 3 + 2]]; o.post(p); ks.set(p, i * 3); }
  const ex = o.stub ? (j) => { const x = ks[j * 3], y = ks[j * 3 + 1], z = ks[j * 3 + 2], d = Math.hypot(x, y, z) || 1; return y < 0.045 && z < -0.04 && d - r1(Math.atan2(x, z), Math.acos(y / d)) > 0.011; } : null; // остатъкът от опашката под връзката
  const I = S.ix, rep = new Uint32Array(S.n), hs = new Map(); for (let i = 0; i < S.n; i++) { const h = Math.round(ks[i * 3] * 2e4) + ',' + Math.round(ks[i * 3 + 1] * 2e4) + ',' + Math.round(ks[i * 3 + 2] * 2e4); let v = hs.get(h); if (v === undefined) hs.set(h, v = i); rep[i] = v; }
  const N = normals(ks, S.n, I, rep); if (o.mirror) for (let i = 0; i < N.length; i++) N[i] = -N[i];
  const c = a.hairC, dark = shade(c, 0.86); G.set(c, KOSA + S.i, 0.34, a.race === 'samodiva' ? 0.13 : 0, 1); const full = G.col.slice(); G.set(dark, KOSA + S.i, 0.34, a.race === 'samodiva' ? 0.13 : 0, 1); const low = G.col.slice();
  /** Корените при челото и пътя са по-тъмни, краищата леко изсветлели от слънцето. */
  const root = (c, x, y, z) => { const rn = r1(Math.atan2(x, z), Math.acos(Math.max(-1, Math.min(1, y / (Math.hypot(x, y, z) || 1))))), e = Math.hypot(x, y, z) - rn, k = lerp(0.60, 1.04, smooth(0.001, 0.016, e)) * lerp(1, 1.12, smooth(-0.05, -0.40, y)); return [c[0] * k, c[1] * k, c[2] * k]; };
  for (const side of G.q > 0.75 ? [1, -1] : [1]) { const b0 = G.p.length / 3; for (let i = 0; i < S.n; i++) {
    const x = ks[i * 3], y = ks[i * 3 + 1], z = ks[i * 3 + 2], d = Math.hypot(x, y * 0.6, z) || 1; let nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2]; const l = Math.hypot(nx, ny, nz) || 1, s = side * 0.45 / l; nx = nx * s + x / d * 0.75; ny = ny * s + y * 0.6 / d * 0.75 + 0.05; nz = nz * s + z / d * 0.75; const ln = Math.hypot(nx, ny, nz) || 1; // нормалите вървят с обема на главата, за да не личат листата
    const u = S.uv[i * 2] / 65535, v = S.uv[i * 2 + 1] / 65535, vi = G.vert(HC[0] + x, HC[1] + y, HC[2] + z, u, v, root(side > 0 ? full : low, x, y, z), w); G.n[vi * 3] = nx / ln; G.n[vi * 3 + 1] = ny / ln; G.n[vi * 3 + 2] = nz / ln; }
    for (let t = 0; t < I.length; t += 3) { const q = side * sx > 0 ? [I[t], I[t + 1], I[t + 2]] : [I[t], I[t + 2], I[t + 1]]; if (o.keep && !q.every((j) => o.keep(ks[j * 3], ks[j * 3 + 1], ks[j * 3 + 2]))) continue; if (ex && q.some(ex)) continue; G.tri(b0 + q[0], b0 + q[1], b0 + q[2]); } }
  G.uvs = uvs; return true;
}
