// Анатомия: глава (три форми), длани и сечения на торса, изведени от основния модел на MakeHuman (CC0).
// Върховете са общи за трите нива на детайл, сменя се само списъкът с триъгълници.
import { lerp } from './models-geo.js';
export const HR = [0.0835, 0.122, 0.103]; // полуоси на черепа (шапките стъпват на тях)
let A = null, wait = null, raw = null; const Q = 1 / 12000;
export const anat = () => A;
export const anatLoaded = () => wait || (wait = fetch(new URL('../../assets/models/human.bin', import.meta.url)).then((r) => { if (!r.ok) throw new Error('human ' + r.status); return r.arrayBuffer(); }).then(setAnat).catch((e) => { console.warn('Анатомията не се зареди, ползвам прости форми', e); return false; }));
/** Суровите данни за models-worker.js: той не ги тегли сам, защото в соло пакета файлът стои другояче. */
export const anatRaw = () => raw;
export function setAnat(b) {
  raw = b; const n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); const g = (T, k) => new T(b, 4 + n + H[k][0], H[k][1]);
  A = { H, hv: H.hv, gv: H.gv, hp: g(Int16Array, 'hp'), lip: g(Uint8Array, 'lip'), lid: g(Uint8Array, 'lidw'), hi: [0, 1, 2].map((i) => g(Uint16Array, 'hi' + i)), gp: g(Int16Array, 'gp'), gene: H.gene ? new Uint8Array(b, 4 + n + H.gene[0], H.gene[1]) : null, gi: [0, 1, 2].map((i) => g(Uint16Array, 'gi' + i)), t: [g(Int16Array, 'tm'), g(Int16Array, 'tf')], hr: [0, 1, 2].map((i) => g(Int16Array, 'hr' + i)) }; return true;
}
export const LID = () => A ? A.H.lid : 0.62;

/** Форма на глава: пол, възраст 0..1, изпитост 0..1 → { p: позиции спрямо центъра, eye, er, r(ph, th), front(x, y) }. */
export function headShape(f, age = 0, lean = 0) {
  if (!A) return null; const n = A.hv * 3, h = A.hp, p = new Float32Array(n), a = f ? n : 0, b = 2 * n, l = 3 * n;
  for (let i = 0; i < n; i++) p[i] = (lerp(h[a + i], f ? h[a + i] + (h[b + i] - h[i]) * 0.45 : h[b + i], age) + h[l + i] * lean) * Q;
  const e0 = A.H.eyes[f ? 1 : 0], e2 = A.H.eyes[2], e00 = A.H.eyes[0], eye = e0.eye.map((v, i) => f ? v + (e2.eye[i] - e00.eye[i]) * 0.45 * age : lerp(v, e2.eye[i], age)); const R = A.hr[f ? 1 : 0], R2 = A.hr[2], [N, M, K] = A.H.hrn;
  const r = (ph, th) => { let x = ph / (Math.PI * 2); x = (x - Math.floor(x)) * N; const y = Math.min(M - 1.001, Math.max(0, th / (Math.PI * K) * (M - 1))), i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, i1 = (i + 1) % N; const g = (T) => ((T[j * N + i % N] * (1 - u) + T[j * N + i1] * u) * (1 - v) + (T[(j + 1) * N + i % N] * (1 - u) + T[(j + 1) * N + i1] * u) * v) / 30000; const s = Math.sin(th), ell = 1 / Math.hypot(s * Math.sin(ph) / HR[0], Math.cos(th) / HR[1], s * Math.cos(ph) / HR[2]); return Math.max(ell * 0.86, Math.min(ell * 1.12, lerp(g(R), g(R2), f ? 0 : age))); };
  const T = A.hi[0]; const front = (x, y) => { let best = 0.05; for (let k = 0; k < T.length; k += 3) { const q = T[k] * 3, w = T[k + 1] * 3, e = T[k + 2] * 3, x0 = p[q] - x, y0 = p[q + 1] - y, x1 = p[w] - x, y1 = p[w + 1] - y, x2 = p[e] - x, y2 = p[e + 1] - y; const c0 = x1 * y2 - x2 * y1, c1 = x2 * y0 - x0 * y2, c2 = x0 * y1 - x1 * y0; if (c0 < 0 || c1 < 0 || c2 < 0) continue; const s = c0 + c1 + c2; if (s < 1e-12) continue; const z = (p[q + 2] * c0 + p[w + 2] * c1 + p[e + 2] * c2) / s; if (z > best) best = z; } return best; };
  return { p, eye, er: e0.er, r, front };
}
/** Радиус на торса на височина y и ъгъл t (0 = отпред). */
export function torsoR(f, y, t) { const [y0, y1, N, M] = A.H.ty, T = A.t[f ? 1 : 0]; const v = Math.min(N - 1.001, Math.max(0, (y - y0) / (y1 - y0) * (N - 1))), j = Math.floor(v), b = v - j; let x = t / (Math.PI * 2); x = (x - Math.floor(x)) * M; const i = Math.floor(x) % M, a = x - Math.floor(x), k = (i + 1) % M; return ((T[j * M + i] * (1 - a) + T[j * M + k] * a) * (1 - b) + (T[(j + 1) * M + i] * (1 - a) + T[(j + 1) * M + k] * a) * b) / 30000 * (f ? 1.0 : 1.05); }
export function torsoZ(f, y) { const [y0, y1, N] = A.H.ty, T = A.H[f ? 'tfz' : 'tmz']; const v = Math.min(N - 1.001, Math.max(0, (y - y0) / (y1 - y0) * (N - 1))), j = Math.floor(v); return lerp(T[j], T[j + 1], v - j) - 0.02; }
export const lodOf = (q) => q > 0.75 ? 0 : q > 0.45 ? 1 : 2;
