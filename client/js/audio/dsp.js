// Чист DSP без WebAudio: работи в Worker, на главната нишка и в node. Собственик: audio-bard.
export const SR = 32000;
const TAU = Math.PI * 2;

/** Детерминиран генератор на случайни числа (mulberry32). */
export function rngOf(seed) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.chance = (p) => r() < p;
  return r;
}
export const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

// ---------- вълнови таблици ----------
const TN = 2048;
const tables = new Map();
/** Таблица от хармоници: amp(n) → сила; ограничена под Найкуист за честота fMax. */
export function table(key, amp, fMax) {
  const oct = Math.max(1, Math.min(64, Math.floor((SR * 0.46) / Math.max(20, fMax))));
  const id = key + ':' + oct;
  let t = tables.get(id);
  if (t) return t;
  t = new Float32Array(TN + 1);
  for (let n = 1; n <= oct; n++) {
    const a = amp(n);
    if (!a) continue;
    const ph = (n * n * 0.7) % TAU; // разпръснати фази → по-ниски върхове
    for (let i = 0; i <= TN; i++) t[i] += a * Math.sin((TAU * n * i) / TN + ph);
  }
  let p = 0;
  for (let i = 0; i <= TN; i++) p = Math.max(p, Math.abs(t[i]));
  if (p) for (let i = 0; i <= TN; i++) t[i] /= p;
  if (tables.size > 160) tables.clear();
  tables.set(id, t);
  return t;
}

// ---------- филтри ----------
/** RBJ biquad на място. */
export function biquad(buf, type, f, q = 0.707, gainDb = 0, from = 0, to = buf.length) {
  const w = (TAU * Math.min(f, SR * 0.48)) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = 10 ** (gainDb / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -(1 + c); a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else { b0 = 1 + al * A; b1 = a1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; } // peak
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = from; i < to; i++) {
    const x = buf[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y; buf[i] = y;
  }
  return buf;
}
/** Формантен филтър: сума от лентови филтри [[f,q,gain]…]. */
export function formants(buf, list, dry = 0) {
  const out = new Float32Array(buf.length);
  if (dry) for (let i = 0; i < buf.length; i++) out[i] = buf[i] * dry;
  for (const [f, q, g] of list) {
    const b = biquad(Float32Array.from(buf), 'bp', f, q);
    for (let i = 0; i < b.length; i++) out[i] += b[i] * g;
  }
  return out;
}
export function noise(n, rng, out = new Float32Array(n)) { for (let i = 0; i < n; i++) out[i] = rng() * 2 - 1; return out; }
export function pink(n, rng) {
  const o = new Float32Array(n); let a = 0, b = 0, c = 0;
  for (let i = 0; i < n; i++) { const w = rng() * 2 - 1; a = 0.99765 * a + w * 0.099; b = 0.963 * b + w * 0.2965; c = 0.57 * c + w * 1.0527; o[i] = (a + b + c + w * 0.1848) * 0.2; }
  return o;
}

export function peakOf(b) { let p = 0; for (let i = 0; i < b.length; i++) { const a = Math.abs(b[i]); if (a > p) p = a; } return p; }
export function rmsOf(b) { let s = 0; for (let i = 0; i < b.length; i++) s += b[i] * b[i]; return Math.sqrt(s / Math.max(1, b.length)); }
export function normalize(b, peak = 0.9) { const p = peakOf(b); if (p > 1e-9) { const k = peak / p; for (let i = 0; i < b.length; i++) b[i] *= k; } return b; }
/** Мек ограничител: линеен до 0.6, после плавно към 0.9. */
export function softLimit(b) { for (let i = 0; i < b.length; i++) { const x = b[i], a = Math.abs(x); if (a > 0.6) b[i] = Math.sign(x) * (0.6 + 0.3 * Math.tanh((a - 0.6) / 0.3)); } return b; }
export function mix(dst, src, at = 0, g = 1) { const o = Math.floor(at * SR), n = Math.min(src.length, dst.length - o); for (let i = Math.max(0, -o); i < n; i++) dst[o + i] += src[i] * g; return dst; }
/** Безшевна примка: краят се прелива в началото. */
export function loopify(b, fadeSec = 1) {
  const f = Math.floor(fadeSec * SR), n = b.length - f, o = b.slice(0, n);
  for (let i = 0; i < f; i++) { const k = i / f; o[i] = b[i] * Math.sqrt(k) + b[n + i] * Math.sqrt(1 - k); }
  return o;
}

/** Стерео реверберация (FDN с 6 линии); прибавя към L/R. */
export function reverb(send, L, R, { time = 1.8, damp = 0.35, gain = 0.3, pre = 0.02 } = {}) {
  const lens = [1123, 1361, 1597, 1777, 1949, 2203], N = 6;
  const lines = lens.map((l) => new Float32Array(l)), idx = new Int32Array(N), lpf = new Float64Array(N), v = new Float64Array(N);
  const g = lens.map((l) => 10 ** ((-3 * l) / SR / time)), p = Math.floor(pre * SR);
  for (let i = 0; i < L.length; i++) {
    const x = i >= p && i - p < send.length ? send[i - p] : 0;
    let sum = 0;
    for (let k = 0; k < N; k++) { const o = lines[k][idx[k]]; lpf[k] = o * (1 - damp) + lpf[k] * damp; v[k] = lpf[k] * g[k]; sum += v[k]; }
    sum *= 2 / N;
    for (let k = 0; k < N; k++) { lines[k][idx[k]] = x + v[k] - sum; if (++idx[k] === lens[k]) idx[k] = 0; }
    L[i] += (v[0] + v[2] - v[4]) * gain; R[i] += (v[1] + v[3] - v[5]) * gain;
  }
}
