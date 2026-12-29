// Лица: форми от MakeHuman (CC0), смесени по номер на лицето, плъзгачи и възраст. Черепът горе остава, за да стоят косата и шапките.
import { lin, smooth } from './models-geo.js';
import { anat } from './models-anat.js';

/** Характери: всеки е цяло лице, не едно изместване. Числата са дял от формата, знакът е посоката. */
const TYPES = [
  { oval: 0.5, cheekB: 0.3, noseH: -0.1, eyeS: 0.3, lipU: 0.3, lipL: 0.2, smile: 0.2 }, // ясно, открито
  { square: 0.8, jaw: 0.8, chinW: 0.6, chinP: 0.35, noseW: 0.6, bridge: 0.7, browZ: 0.18, eyeS: -0.4, lipU: -0.4, lipL: -0.2, cleft: 0.8, deep: 0.4 }, // юмрук
  { rect: 0.7, faceW: -0.3, chinH: 0.35, noseH: 0.6, noseD: 0.35, hump: 0.9, cheekV: -0.6, cheekB: 0.5, lipW: -0.3, lipU: -0.5, eyeX: -0.3 }, // орлов нос
  { round: 0.8, fat: 0.7, cheekV: 0.7, noseW: 0.4, tip: 0.5, noseH: -0.4, chinH: -0.3, eyeS: 0.15, lipL: 0.4, smile: 0.35, neckD: 0.25 }, // добродушно
  { diam: 0.6, cheekB: 1, slant: 0.9, inner: -0.4, fold: 0.6, epic: 0.5, noseD: -0.25, bridge: 0.3, jaw: -0.3, chinT: 0.4, browA: 0.4 }, // скулесто
  { inv: 0.9, chinT: 0.7, chinW: -0.6, jaw: -0.6, noseW: -0.6, noseM: -0.6, tipW: -0.6, eyeS: 0.55, eyeX: 0.3, lipU: 0.2, lipW: -0.15, earS: 0.3, earW: 0.4 }, // лисиче
  { oval: 0.3, noseV: 0.7, noseW: 0.9, nostr: 0.7, tipW: 0.8, tip: -0.25, lipU: 0.8, lipL: 0.8, lipW: 0.6, eyeH: -0.3, browY: -0.2, jaw: 0.3 }, // едри черти
  { rect: 0.4, deep: 0.8, browZ: 0.25, browY: -0.35, foldA: -0.5, eyeH: -0.5, greek: 0.6, chinP: 0.4, chinH: 0.3, smile: -0.4, cheekV: -0.4, lipLH: -0.3 }, // строго
  { tri: 0.6, fat: 0.35, jaw: 0.4, curve: -0.8, tip: 0.6, noseH: -0.3, eyeX: 0.5, eyeS: 0.3, cupid: 0.6, lipU: 0.3, philt: 0.5, dimple: 0.8, smile: 0.4 }, // чип нос, трапчинки
  { rect: 0.3, chinH: 0.6, progn: 0.7, chinP: 0.5, noseH: 0.3, tip: -0.3, hump: 0.4, cheekI: -0.5, cheekB: 0.4, lipL: 0.4, lipU: -0.4, eyeX: -0.4, earW: 0.6 }, // издадена брадичка
  { oval: 0.6, faceW: -0.25, noseW: -0.4, noseH: 0.3, greek: 0.9, eyeO: 0.4, eyeS: 0.35, slant: -0.5, browA: -0.4, browY: 0.4, lipU: 0.5, lipL: 0.4, lipW: -0.05, chinW: -0.3 }, // икона
  { square: 0.4, faceW: 0.35, cheekB: 0.5, cheekV: 0.3, noseD: -0.4, noseW: 0.7, curve: -0.4, nostr: 0.4, eyeS: -0.5, eyeX: 0.6, fold: 0.7, chinH: -0.4, lipW: 0.6, lipU: -0.2 }, // широко
  { diam: 0.3, cheekV: -0.9, cheekI: -0.6, cheekB: 0.7, noseH: 0.5, noseW: -0.3, tip: -0.35, deep: 0.6, eyeH: 0.3, bag: 0.4, laugh: 0.6, lipW: 0.3, lipU: -0.4, chinW: -0.2 }, // изпито
  { oval: 0.4, cheekB: 0.6, slant: 0.6, eyeO: 0.5, eyeS: 0.4, noseD: 0.2, noseM: -0.4, hump: 0.3, lipU: 0.6, lipL: 0.7, cupid: 0.5, jaw: 0.2, browA: 0.6, browY: 0.2 }, // котешки очи
  { round: 0.4, faceW: 0.2, nub: -0.1, noseH: 0.5, noseV: 0.6, tip: -0.5, tipW: 0.7, bag: 0.5, eyeS: -0.2, foldA: -0.4, chinH: -0.2, lipL: 0.6, mouthZ: 0.2, lobe: 0.6, earS: 0.5 }, // картофен нос
  { square: 0.5, jaw: 0.4, chinP: 0.5, cleft: 1, greek: 0.4, noseD: 0.25, eyeS: 0.1, browZ: 0.12, browA: 0.3, lipL: 0.4, lipU: 0.1, lipW: 0.2, cheekB: 0.5, cheekV: -0.3 }, // юнашко
];
/** Плъзгачи в създаването: −3..3. Редът е записан в героите, не се разменя. */
export const TRAITS = [
  (v) => ({ faceW: 0.45 * v, fat: 0.7 * v }), (v) => ({ cheekB: v, cheekV: -0.5 * v }), (v) => ({ jaw: 0.9 * v, chinW: 0.7 * v }), (v) => ({ chinP: 0.7 * v, chinH: 0.35 * v }),
  (v) => ({ noseH: 0.6 * v, noseD: 0.4 * v }), (v) => ({ noseW: v, nostr: 0.5 * v, tipW: 0.6 * v }), (v) => ({ hump: v > 0 ? 1.1 * v : 0, curve: v < 0 ? 0.9 * v : 0, tip: -0.35 * v }),
  (v) => ({ eyeS: 0.8 * v, eyeH: 0.4 * v }), (v) => ({ slant: 1.1 * v, inner: -0.6 * v, foldA: 0.6 * v }), (v) => ({ lipU: v, lipL: v, lipW: 0.35 * v }), (v) => ({ browY: 0.4 * v, browA: 0.4 * v }), (v) => ({ earS: 0.7 * v, earW: 0.5 * v }),
];
const SOFT = { square: 0.35, jaw: 0.4, chinW: 0.4, chinP: 0.4, chinH: 0.6, cleft: 0.25, progn: 0.4, browZ: 0.15, deep: 0.5, noseW: 0.65, noseV: 0.5, noseH: 0.7, hump: 0.6, bridge: 0.5, bag: 0.4, rect: 0.6, cheekB: 0.35, cheekV: 0.55, fat: 0.7, neckD: 0.4, faceW: 0.7, noseD: 0.7, laugh: 0.4, earS: 0.6, lipU: 0.65, lipL: 0.55, cupid: 0.7 };
/** Мъжете: без кутия за челюст и скули, които стърчат от контура; характерът остава в носа, очите, веждите и устата. */
const MASC = { square: 0.3, jaw: 0.35, chinW: 0.35, rect: 0.5, cheekB: 0.55, cheekV: 0.6, cheekI: 0.6, chinH: 0.6, diam: 0.6, faceW: 0.6, fat: 0.6, cleft: 0.5, tri: 0.6, noseW: 0.75, noseV: 0.6, tip: 0.8, progn: 0.6 };
const FULL = new Set(['earS', 'earW', 'earP', 'lobe', 'neckD']);
const bump = (h, n) => (((Math.imul(h ^ (n * 0x9e3779b1), 0x45d9f3b) >>> 13) & 255) / 255) * 2 - 1;

/** Смес от характер, случайна разлика (h), плъзгачи и възраст → { черта: сила }. */
export function genes({ f, race, type = null, h = 0, traits = null, age = 0, amt = 1 }) {
  const g = {}, add = (o, k = 1) => { for (const x in o) g[x] = (g[x] || 0) + o[x] * k; };
  if (type !== null) add(TYPES[type % TYPES.length], 1.1 * amt); else { add(TYPES[h % TYPES.length], 0.75 * amt); add(TYPES[(h >>> 5) % TYPES.length], 0.45 * amt); }
  const J = ['noseH', 'noseW', 'tip', 'eyeS', 'eyeX', 'lipU', 'lipL', 'lipW', 'cheekB', 'jaw', 'chinH', 'browY', 'mouthY', 'earS']; if (h) J.forEach((k, i) => { g[k] = (g[k] || 0) + 0.22 * amt * bump(h, i + 1); });
  for (const k in g) g[k] *= (f ? SOFT : MASC)[k] ?? 1; if (!f) add({ oval: 0.35 });
  if (race === 'bulgar') { add({ [f ? 'steppeF' : 'steppeM']: f ? 0.34 : 0.42 }); if (f) { g.cheekB = (g.cheekB || 0) * 0.45 - 0.22; g.faceW = (g.faceW || 0) - 0.12; } } // при жените скулите са само загатнати
  else if (race === 'thracian') add({ [f ? 'southF' : 'southM']: 0.12 });
  if (traits) traits.forEach((v, i) => { if (v && TRAITS[i]) add(TRAITS[i](v / 3), f && i === 2 ? 0.7 : 1); });
  for (const k in g) g[k] = Math.max(-1.35, Math.min(1.35, g[k]));
  if (age > 0) { const o = smooth(0.2, 1, age); add({ bag: 0.9 * o, laugh: 1.1 * o, cheekV: -0.45 * o, lipU: -0.45 * o, lipL: -0.3 * o, earS: 0.35 * o, lobe: 0.5 * o, tip: -0.18 * o, smile: -0.3 * o, neckD: 0.45 * o, aged: 0.9 * o }); if (f) add({ oldF: 0.62 * o }); }
  return g;
}
/** Мести върховете на главата, очите и радиуса на черепа (по него стъпва брадата). */
export function applyGenes(hs, g, f) {
  const A = anat(), T = A.H.genes; if (!T) return; const p = hs.p, n = p.length / 3, p0 = hs.p0 = p.slice(), b = A.gene; let ex = 0, ey = 0, ez = 0, es = 1;
  for (const k in g) {
    const v = g[k]; if (Math.abs(v) < 0.01) continue; const e = T[k + (v > 0 ? '+' : '-')]; if (!e) continue; const [o, c, m, ec, eg] = e, w = Math.abs(v), s = m / 127 * w, id = new Uint16Array(b.buffer, b.byteOffset + o, c), d = new Int8Array(b.buffer, b.byteOffset + o + c * 2, c * 3), full = FULL.has(k);
    for (let i = 0; i < c; i++) { const q = id[i] * 3, y = p0[q + 1], z = p0[q + 2], u = s * smooth(-0.175, -0.120, y) * (full ? 1 : (1 - smooth(0.042, 0.080, y)) * smooth(-0.070, -0.015, z)); p[q] += d[i * 3] * u; p[q + 1] += d[i * 3 + 1] * u; p[q + 2] += d[i * 3 + 2] * u; }
    ex += ec[0] * w; ey += ec[1] * w; ez += ec[2] * w; es += (eg - 1) * w;
  }
  { // отместването се изглажда по скулите, слепоочията и челюстта, за да няма бучки; очите, носът и устата остават точни
    const I = A.hi[0], S = new Float32Array(n * 4), D = new Float32Array(n * 3), w = new Float32Array(n); for (let i = 0; i < n * 3; i++) D[i] = p[i] - p0[i];
    for (let i = 0; i < n; i++) { const ax = Math.abs(p0[i * 3]), y = p0[i * 3 + 1], z = p0[i * 3 + 2]; w[i] = 0.85 * (1 - Math.exp(-(((ax - 0.031) / 0.021) ** 2) - (((y - 0.010) / 0.017) ** 2))) * smooth(0.020, 0.036, ax + 0.03 * smooth(0.030, 0.045, y) + 0.03 * smooth(-0.078, -0.090, y)) * (1 - smooth(0.076, 0.082, ax) * smooth(0.055, 0.035, Math.abs(y + 0.01))); }
    for (let it = 0; it < 14; it++) { S.fill(0); for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = I[t + k] * 4, b = I[t + (k + 1) % 3] * 3; S[a] += D[b]; S[a + 1] += D[b + 1]; S[a + 2] += D[b + 2]; S[a + 3]++; } for (let i = 0; i < n; i++) if (S[i * 4 + 3] && w[i] > 0.02) for (let k = 0; k < 3; k++) D[i * 3 + k] += (S[i * 4 + k] / S[i * 4 + 3] - D[i * 3 + k]) * w[i]; }
    for (let i = 0; i < n * 3; i++) p[i] = p0[i] + D[i];
  }
  hs.eye = [hs.eye[0] + ex, hs.eye[1] + ey, hs.eye[2] + ez]; hs.er *= Math.max(0.9, Math.min(1.12, es));
  /** Колко се е преместила точка от лицето: по нея вървят вежди, мустак и обици. */
  hs.warp = (x, y, z) => { let b = -1, bd = 9; for (let i = 0; i < n; i++) { const d = (p0[i * 3] - x) ** 2 + (p0[i * 3 + 1] - y) ** 2 + 0.3 * (p0[i * 3 + 2] - z) ** 2; if (d < bd) { bd = d; b = i * 3; } } return [p[b] - p0[b], p[b + 1] - p0[b + 1], p[b + 2] - p0[b + 2]]; };
  const N = 32, M = 20, R = new Float32Array(N * M), W = new Float32Array(N * M), D = new Float32Array(N * M);
  for (let i = 0; i < n; i++) { const x = p0[i * 3], y = p0[i * 3 + 1], z = p0[i * 3 + 2], l = Math.hypot(x, y, z), q = Math.hypot(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]) / (l || 1); if (Math.abs(x) > 0.076) continue; const a = (Math.atan2(x, z) / 6.28318 + 1) % 1 * N, t = Math.acos(Math.max(-1, Math.min(1, y / l))) / Math.PI * (M - 1); for (let j = -2; j <= 2; j++) for (let k = -1; k <= 1; k++) { const ai = Math.round(a) + j, ti = Math.round(t) + k; if (ti < 0 || ti >= M) continue; const w = Math.exp(-((ai - a) ** 2) - (ti - t) ** 2), c = ti * N + ((ai % N) + N) % N; R[c] += q * w; D[c] += q * l * w; W[c] += w; } }
  for (let i = 0; i < R.length; i++) { D[i] = W[i] > 1e-3 ? D[i] / W[i] : 0; R[i] = W[i] > 1e-3 ? R[i] / W[i] : 1; } const r0 = hs.r;
  hs.r = (ph, th) => { const x = ((ph / 6.28318) % 1 + 1) % 1 * N, y = Math.max(0, Math.min(M - 1.001, th / Math.PI * (M - 1))), i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = (i + 1) % N, i0 = i % N, at = (T) => (T[j * N + i0] * (1 - u) + T[j * N + k] * u) * (1 - v) + (T[(j + 1) * N + i0] * (1 - u) + T[(j + 1) * N + k] * u) * v, r = r0(ph, th) * at(R); return th < 1.45 ? Math.max(r, at(D) + 0.0012 * smooth(1.45, 1.2, th)) : r; }; // над веждите: истинската повърхност, иначе челото пробива косата
}
/** Дълбочина на бръчките 0..1 в точка от лицето: чело, пачи крак, между веждите, под очите. */
export function wrinkle(age, x, y, z, eye) {
  if (age < 0.25 || z < 0.03) return 0; const ax = Math.abs(x), g = (v, s) => Math.exp(-((v / s) ** 2)), k = smooth(0.25, 1, age); let w = 0;
  for (let i = 0; i < 3; i++) w = Math.max(w, g(y - eye[1] - 0.031 - i * 0.0088 - 0.0022 * Math.sin(x * 105 + i * 1.7), 0.0017) * (1 - smooth(0.022 + i * 0.004, 0.044, ax)) * (0.95 - i * 0.12));
  w = Math.max(w, g(ax - 0.0058, 0.0015) * smooth(0.010, 0.015, y - eye[1]) * (1 - smooth(0.024, 0.029, y - eye[1])));
  const dx = ax - eye[0] - 0.013, dy = y - eye[1], r = Math.hypot(dx, dy); if (dx > 0.002) w = Math.max(w, Math.max(0, Math.cos(Math.atan2(dy, dx) * 9)) ** 3 * smooth(0.004, 0.008, r) * (1 - smooth(0.014, 0.024, r)) * 0.9);
  return w * k;
}
/** Правдоподобен тен: избраният цвят пази тъмнината си, а оттенъкът му се дърпа към истинската кожа (меланин и кръв). Змейовете и самодивите остават, каквито са. */
const TEN = [[0.030, [0.052, 0.024, 0.014]], [0.085, [0.150, 0.066, 0.036]], [0.18, [0.300, 0.147, 0.080]], [0.32, [0.500, 0.275, 0.165]], [0.50, [0.700, 0.450, 0.315]], [0.72, [0.870, 0.680, 0.545]], [0.9, [0.95, 0.88, 0.80]]];
const hex = (c) => '#' + c.map((v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))).toString(16).padStart(2, '0')).join('');
const lum = (c) => 0.25 * c[0] + 0.62 * c[1] + 0.13 * c[2];
export function realSkin(h, race) {
  if (race === 'zmey' || race === 'samodiva' || !/^#[0-9a-f]{6}$/i.test(h)) return h; const c = lin(h); if (c[0] < c[1] || c[1] < c[2]) return h; let y = lum(c); y = y > 0.42 ? 0.42 + (y - 0.42) * 0.55 : y; // порцелановата кожа губи обема си на слънце
  let i = 1; const Y = (k) => lum(TEN[k][1]); while (i < TEN.length - 1 && Y(i) < y) i++; const t = Math.max(0, Math.min(1, (y - Y(i - 1)) / (Y(i) - Y(i - 1)))), b = [0, 1, 2].map((k) => TEN[i - 1][1][k] * (1 - t) + TEN[i][1][k] * t), l0 = lum(c); return hex(b.map((v, k) => v * 0.68 + c[k] * y / l0 * 0.32));
}
/** Коса без сламено жълто: по-малко наситена, а светлата е по-тъмна, защото блясъкът я изсветлява. */
export function realHair(h, race) { if (race === 'zmey' || race === 'samodiva' || !/^#[0-9a-f]{6}$/i.test(h)) return h; const c = lin(h), y = lum(c), k = (y > 0.12 ? 0.12 + (y - 0.12) * 0.62 : y) / (y || 1), s = 0.70; const o = c.map((v, i) => (y + (v - y) * s) * k * [1.05, 0.95, 0.86][i]); o[1] = Math.max(o[1], o[0] * 0.34); o[2] = Math.min(o[2], o[1] * 0.62); return hex(o); } // рижото е медно, не розово
/** Байтът на лицето: 1 татуировка, 3 бита вид вежди, 4 бита цвят (5 степени тъмно по 3 степени рижо; 15 без вежди). */
export function faceCode(a, near, tat) {
  if (!near) return (tat ? 241 : 240) / 255; const c = lin(a.hairC), y = lum(c), m = Math.round(4 * Math.max(0, Math.min(1, 1 - (Math.sqrt(y) - 0.12) / 0.42))), r = Math.round(2 * smooth(2.7, 5, c[0] / Math.max(1e-3, c[1]))), n = (a.gn?.type ?? (a.gn?.h || 0) >>> 3) % 16, old = (a.age || 0) > 0.6, br = a.gn?.traits?.[10] || 0;
  const kd = a.f ? 4 + (br > 1 ? 2 : br < -1 ? 1 : [0, 2, 3, 0, 2, 3, 0, 3, 0, 2, 0, 0, 3, 2, 0, 2][n]) : old ? 2 : br > 1 ? 2 : [1, 0, 1, 2, 0, 1, 0, 3, 1, 0, 1, 2, 1, 0, 2, 0][n]; return ((tat ? 1 : 0) + kd * 2 + (r * 5 + Math.max(m, a.f ? 1 : 1)) * 16) / 255;
}
export const TYPE_N = TYPES.length;
