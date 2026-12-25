// Народни инструменти като DSP: гайда, гъдулка, кавал, тамбура, тъпан, рог, женски хор, гърлено пеене, хлопки.
import { SR, table, biquad, formants, noise, mtof, rngOf, mix } from './dsp.js';
const TAU = Math.PI * 2;

/**
 * Едногласна линия с непрекъсната фаза (легато, форшлази, вибрато).
 * notes: [{t,d,m,v,gr?:[midi…],glide?}] по реда на времето; o: настройки на инструмента.
 */
function line(len, notes, o, rng) {
  const out = new Float32Array(len);
  if (!notes.length) return out;
  const ev = []; // [sample, freq, amp, vibStart]
  for (const n of notes) {
    let t = n.t;
    for (const g of n.gr || []) { ev.push([t, mtof(g), n.v * 0.9, 9e9]); t += o.grace || 0.045; }
    ev.push([t, mtof(n.m), n.v, t + (o.vibDelay ?? 0.18)]);
    if (!n.tie) ev.push([n.t + n.d - (o.gap || 0), 0, 0, 9e9]);
  }
  ev.sort((a, b) => a[0] - b[0]);
  const fMax = Math.max(...ev.map((e) => e[1])) * 1.05;
  const tb = table(o.key, o.harm, fMax), TN = tb.length - 1;
  const kGl = 1 - Math.exp(-1 / (SR * (o.glide || 0.012))), kA = 1 - Math.exp(-1 / (SR * (o.attack || 0.02))), kR = 1 - Math.exp(-1 / (SR * (o.release || 0.06)));
  const voices = o.voices || [0], ph = voices.map(() => rng()), vr = voices.map((c) => 2 ** (c / 1200));
  const breath = o.breath || 0; let bz = 0, bz2 = 0;
  let e = 0, f = 0, ft = 0, a = 0, at = 0, vs = 9e9, vd = 0;
  const vf = o.vibRate || 5.4;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    while (e < ev.length && ev[e][0] <= t) { const x = ev[e++]; if (x[1]) { ft = x[1]; if (!f || a < 1e-3) f = ft; } at = x[2]; vs = x[3]; if (vs > 1e9) vd *= 0.5; }
    f += (ft - f) * kGl; a += (at - a) * (at > a ? kA : kR);
    if (a < 1e-5 && at === 0) continue;
    vd += ((t > vs ? 1 : 0) - vd) * 0.00025;
    const vib = Math.sin(TAU * vf * t) * vd;
    const fr = (f * (1 + vib * (o.vib || 0))) / SR;
    let s = 0;
    for (let k = 0; k < voices.length; k++) { let p = ph[k] + fr * vr[k]; if (p >= 1) p -= 1; ph[k] = p; const q = p * TN, j = q | 0; s += tb[j] + (tb[j + 1] - tb[j]) * (q - j); }
    s /= voices.length;
    if (breath) { // шум, оцветен около височината
      const w = rng() * 2 - 1, k = Math.min(0.9, TAU * fr * 1.6);
      bz += k * (w - bz - 0.35 * bz2); bz2 += k * bz; s += bz * breath * (1 + Math.max(0, at - a) * 4);
    }
    out[i] = s * a * (1 + vib * (o.trem || 0));
  }
  return out;
}

const INST = {
  gaida: { // рязко, носово, без паузи
    o: { key: 'gaida', harm: (n) => (n % 2 ? 1 : 0.75) / n ** 0.55 * Math.exp(-(((n - 5) / 9) ** 2)), glide: 0.004, attack: 0.012, release: 0.03, grace: 0.038, vib: 0.004, vibRate: 5.8, vibDelay: 0.3, voices: [0] },
    fx: (b) => { biquad(b, 'peak', 1250, 1.4, 5); biquad(b, 'peak', 2700, 2, 3); return biquad(b, 'lp', 5200, 0.7); }, g: 0.42 },
  kaba: { // ниска родопска гайда
    o: { key: 'kaba', harm: (n) => 1 / n ** 0.8 * Math.exp(-((n / 14) ** 2)), glide: 0.007, attack: 0.02, release: 0.05, grace: 0.055, vib: 0.005, vibRate: 5, vibDelay: 0.35, voices: [0, 3] },
    fx: (b) => { biquad(b, 'peak', 620, 1.2, 5); return biquad(b, 'lp', 3200, 0.7); }, g: 0.5 },
  gadulka: {
    o: { key: 'gad', harm: (n) => 1 / n * (n % 3 === 0 ? 1.15 : 1), glide: 0.018, attack: 0.045, release: 0.09, grace: 0.05, vib: 0.0075, trem: 0.12, vibRate: 5.7, vibDelay: 0.14, voices: [0, 4], breath: 0.05 },
    fx: (b) => { const r = formants(b, [[420, 2, 1.1], [980, 2.4, 1], [2300, 2.2, 0.8]], 0.3); return biquad(r, 'lp', 5600, 0.7); }, g: 0.6 },
  kaval: {
    o: { key: 'kaval', harm: (n) => [0, 1, 0.42, 0.24, 0.09, 0.05, 0.02][n] || 0, glide: 0.022, attack: 0.05, release: 0.11, grace: 0.06, vib: 0.006, trem: 0.22, vibRate: 4.9, vibDelay: 0.25, breath: 0.16 },
    fx: (b) => biquad(b, 'lp', 4800, 0.6), g: 0.6 },
  horn: { // боен рог
    o: { key: 'horn', harm: (n) => 1 / n ** 1.25, glide: 0.04, attack: 0.09, release: 0.2, vib: 0.003, vibRate: 4.6, voices: [0, -5, 6] },
    fx: (b) => { biquad(b, 'peak', 480, 1, 5); return biquad(b, 'lp', 1500, 0.7); }, g: 0.7 },
  choir: { // открито женско пеене („а“/„е“)
    o: { key: 'choir', harm: (n) => 1 / n ** 0.7, glide: 0.045, attack: 0.14, release: 0.25, grace: 0.07, vib: 0.006, vibRate: 5.2, vibDelay: 0.3, voices: [-9, 0, 7, 13], breath: 0.03 },
    fx: (b) => biquad(formants(b, [[780, 5, 1.2], [1250, 6, 0.9], [2850, 7, 0.55], [3500, 7, 0.25]], 0.05), 'hp', 180), g: 1.5 },
  men: { // мъжки исон
    o: { key: 'men', harm: (n) => 1 / n ** 0.8, glide: 0.06, attack: 0.2, release: 0.3, vib: 0.004, vibRate: 4.8, voices: [-8, 0, 9], breath: 0.03 },
    fx: (b) => formants(b, [[430, 4, 1.2], [860, 5, 0.8], [2400, 6, 0.3]], 0.12), g: 1.3 },
  accord: { // акордеон: три леко разстроени езичета, мях с мека атака
    o: { key: 'accord', harm: (n) => (n % 2 ? 1 : 0.7) / n ** 0.85 * Math.exp(-((n / 16) ** 2)), glide: 0.002, attack: 0.014, release: 0.035, gap: 0.012, grace: 0.034, vib: 0.0015, trem: 0.07, vibRate: 5.6, vibDelay: 0.2, voices: [-8, 0, 9] },
    fx: (b) => { biquad(b, 'peak', 1500, 1, 4); biquad(b, 'hp', 160); return biquad(b, 'lp', 5000, 0.6); }, g: 0.5 },
  clarinet: { // сватбарски кларинет: нечетни обертонове, плъзгане между тоновете
    o: { key: 'clar', harm: (n) => (n % 2 ? 1 / n ** 0.95 : 0.16 / n ** 0.5) * Math.exp(-((n / 13) ** 2)), glide: 0.011, attack: 0.018, release: 0.05, grace: 0.04, vib: 0.007, trem: 0.1, vibRate: 5.9, vibDelay: 0.12, breath: 0.03 },
    fx: (b) => { biquad(b, 'peak', 1450, 1.6, 4); return biquad(b, 'lp', 4600, 0.7); }, g: 0.55 },
  bass: {
    o: { key: 'bass', harm: (n) => 1 / n ** 1.6, glide: 0.02, attack: 0.06, release: 0.18, voices: [0, 3] },
    fx: (b) => biquad(b, 'lp', 700, 0.7), g: 0.6 },
};

/** Мелодична линия с даден инструмент. */
export function play(name, len, notes, rng) { const I = INST[name] || INST.kaval; const b = I.fx(line(len, notes, I.o, rng)); for (let i = 0; i < len; i++) b[i] *= I.g; return b; }

/** Бордун (ручилото на гайдата) или гърлен глас, t0..t1. */
export function drone(len, midi, t0, t1, rng, kind = 'gaida') {
  const o = kind === 'throat'
    ? { key: 'throat', harm: (n) => 1 / n ** 0.45, attack: 0.5, release: 0.5, voices: [0, 5], vib: 0.003, vibRate: 5, trem: 0.06 }
    : { key: 'drone', harm: (n) => (n % 2 ? 1 : 0.35) / n ** 0.9, attack: 0.35, release: 0.35, voices: [-3, 4] };
  const b = line(len, [{ t: t0, d: t1 - t0, m: midi, v: 1 }], o, rng);
  if (kind !== 'throat') return biquad(b, 'lp', 1300, 0.6);
  // обертоново пеене: плъзгащ се резонанс
  const f0 = mtof(midi), base = Float32Array.from(b); biquad(base, 'lp', 700, 0.8);
  let y1 = 0, y2 = 0, target = 8, cur = 8;
  for (let i = 0; i < len; i++) {
    if (i % 12800 === 0) target = 6 + Math.floor(rng() * 7);
    cur += (target - cur) * 0.0003;
    const w = (TAU * f0 * cur) / SR, r = 0.994, y = b[i] * 0.012 + 2 * r * Math.cos(w) * y1 - r * r * y2;
    y2 = y1; y1 = y; base[i] = base[i] * 0.7 + y * 0.9;
  }
  return base;
}

// ---------- дърпани и ударни: кеширани проби, смесвани по време ----------
const cache = new Map();
const cached = (k, fn) => { let b = cache.get(k); if (!b) { if (cache.size > 220) cache.clear(); b = fn(); cache.set(k, b); } return b; };

/** Тамбура (двойна струна, Karplus-Strong). */
export const pluck = (midi) => cached('p' + midi, () => {
  const n = Math.floor(SR * 1.1), out = new Float32Array(n), rng = rngOf(midi * 77);
  for (const det of [0.9992, 1.0011]) {
    const per = SR / (mtof(midi) * det), N = Math.floor(per), fr = per - N, d = new Float32Array(N + 1); let z = 0;
    for (let i = 0; i <= N; i++) { z += 0.55 * (rng() * 2 - 1 - z); d[i] = z; }
    let j = 0, prev = 0; const dec = 0.9965 ** (220 / mtof(midi));
    for (let i = 0; i < n; i++) { const a = d[j], b = d[(j + 1) % (N + 1)], s = a + (b - a) * (1 - fr); d[j] = (s * 0.6 + prev * 0.4) * dec; prev = s; out[i] += s * 0.5; j = (j + 1) % (N + 1); }
  }
  biquad(out, 'peak', 900, 1, 3); biquad(out, 'hp', 90);
  for (let i = 0; i < n; i++) out[i] *= Math.min(1, (n - i) / 3000) * Math.min(1, i / 30);
  return out;
});

/** Тъпан: D/d = киякът (дълбок), t/s = пръчката, k = дайре, r = търкане. */
export const drum = (ch, v = 0) => cached('d' + ch + v, () => {
  const rng = rngOf(ch.charCodeAt(0) * 31 + v * 7), big = ch === 'D' || ch === 'd' || ch === 'B';
  const n = Math.floor(SR * (ch === 'B' ? 1.5 : big ? 0.7 : 0.22)), o = new Float32Array(n);
  if (big) {
    const f1 = (ch === 'B' ? 42 : 60) * (1 + v * 0.015), f0 = f1 * 2.1, dc = ch === 'B' ? 0.42 : 0.2; let p = 0, z = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR, f = f1 + (f0 - f1) * Math.exp(-t / 0.035); p += f / SR;
      z += 0.12 * (rng() * 2 - 1 - z);
      o[i] = Math.sin(TAU * p) * Math.exp(-t / dc) + 0.35 * Math.sin(TAU * p * 1.58) * Math.exp(-t / 0.07) + z * 1.6 * Math.exp(-t / 0.018);
    }
  } else {
    const tone = ch === 'k' ? 410 : 285, dc = ch === 'k' ? 0.05 : 0.028;
    const nz = biquad(noise(n, rng), 'bp', ch === 'k' ? 5200 : 2500, 0.8);
    for (let i = 0; i < n; i++) { const t = i / SR; o[i] = nz[i] * 1.5 * Math.exp(-t / dc) + 0.4 * Math.sin(TAU * tone * (1 + v * 0.03) * t) * Math.exp(-t / 0.05); }
    if (ch === 'k') for (let i = 0; i < n; i++) { const t = i / SR; o[i] += 0.12 * Math.exp(-t / 0.09) * (Math.sin(TAU * 6100 * t) + Math.sin(TAU * 7430 * t) + Math.sin(TAU * 8870 * t)); }
  }
  for (let i = 0; i < n; i++) o[i] *= Math.min(1, i / 24) * Math.min(1, (n - i) / 400);
  return o;
});

/** Хлопка/чан: нехармонични обертонове. */
export const bell = (f, dur = 0.9, dull = 0) => cached('b' + Math.round(f) + dur + dull, () => {
  const n = Math.floor(SR * dur), o = new Float32Array(n), P = [[0.56, 0.5, 1], [1, 1, 0.8], [1.51, 0.6, 0.5], [2.09, 0.45, 0.4], [2.76, 0.35, 0.28], [4.1, 0.2, 0.16]];
  for (const [r, a, d] of P) { if (f * r > SR * 0.45) continue; const g = a * (1 - dull * Math.min(1, r / 4)); for (let i = 0; i < n; i++) { const t = i / SR; o[i] += g * Math.sin(TAU * f * r * t) * Math.exp(-t / (dur * 0.28 * d)); } }
  for (let i = 0; i < n; i++) o[i] *= Math.min(1, i / 16) * Math.min(1, (n - i) / 600) * 0.4;
  return o;
});
export { mix };
