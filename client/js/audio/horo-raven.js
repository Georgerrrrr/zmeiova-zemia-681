// Музика за хората в неравноделен такт: пайдушко (5/8), ръченица (7/8), дайчово (9/8). Мелодиите са писани за играта и не цитират позната песен.
// Един знак в мелодията = една най-малка част от такта (HOROS[k].tick), затова ударите на тъпана падат точно под стъпките.
import { SR, rngOf, reverb, softLimit, biquad } from './dsp.js';
import { play, drone, pluck, drum, mix } from './instruments.js';
import { HOROS } from '../../../shared/horo.js';

const LEAD = 0.03, SC = { hijaz: [0, 1, 4, 5, 7, 8, 10], minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10] };
/** Коляно от осем такта. Знаци: число = степен, '-' = задържане, '*' = форшлаг. ch: степен на баса и вид на акорда за всеки такт. */
const TUNES = {
  paydushko: { root: 69, form: [['a', 'gaida', ''], ['b', 'kaval', ''], ['a', 'gaida', 'accord'], ['c', 'clarinet', ''], ['b', 'gadulka', 'kaval'], ['c', 'gaida', 'accord']], parts: {
    a: { sc: 'dorian', ch: '0m 0m 6M 0m 3M 3M 6M 0m', m: '4 - 4* - 3 | 2 - 3 - 4 | 1 - 2 - 3 | 2* - 0 - - | 3 - 5* - 4 | 3 - 2 - 3 | 1 - 3 - 1 | 0* - 0 - -' },
    b: { sc: 'dorian', ch: '0m 3M 0m 6M 0m 3M 6M 0m', m: '7 - 7* - 6 | 5 - 6 - 7 | 4 - 5 - 4 | 3* - 1 - - | 4 - 7* - 4 | 5 - 4 - 3 | 1 - 2 - 1 | 0* - 0 - -' },
    c: { sc: 'minor', ch: '0m 0m 5M 6M 3m 0m 6M 0m', m: '0 1 2 - 4 | 4 3 2 - 4 | 5 4 5 - 7 | 6* - 4 - - | 7 6 5 - 3 | 4 3 2 - 0 | 1 2 3 - 1 | 0* - 0 - -' } } },
  rachenitsa: { root: 62, form: [['a', 'gadulka', ''], ['b', 'gaida', ''], ['a', 'kaval', 'gadulka'], ['c', 'gaida', ''], ['b', 'clarinet', 'accord'], ['c', 'kaval', 'gadulka']], parts: {
    a: { sc: 'hijaz', ch: '0M 0M 3m 0M 3m 3m 6m 0M', m: '4 5 4 3 4* - 2 | 2 3 2 1 2* - 0 | 3 4 5 4 3 4 5 | 4* - 4 - 4 - - | 7 6 5 4 5* - 3 | 5 4 3 2 3* - 1 | 1 2 3 2 1 0 1 | 0* - 0 - 0 - -' },
    b: { sc: 'hijaz', ch: '0M 3m 0M 6m 0M 3m 6m 0M', m: '7 - 7 8 7* - 4 | 5 - 5 6 7* - 5 | 4 5 4 3 2 3 4 | 6* - 6 - 6 - - | 7 8 7 6 4* - 4 | 5 6 5 4 3* - 3 | 1 3 2 1 0 -1 1 | 0* - 0 - 0 - -' },
    c: { sc: 'minor', ch: '0m 0m 3m 6M 2M 3m 6M 0m', m: '0 2 4 - 4* - 5 | 4 3 2 - 2* - 4 | 3 5 7 - 7* - 5 | 6* - 4 - 1 - - | 4 6 4 2 4* - 2 | 3 5 3 1 3* - 5 | 1 3 1 -1 1* - 3 | 0* - 0 - 0 - -' } } },
  daychovo: { root: 67, form: [['a', 'accord', ''], ['b', 'clarinet', ''], ['a', 'gaida', 'gadulka'], ['c', 'kaval', ''], ['b', 'gaida', 'accord'], ['c', 'clarinet', 'gadulka']], parts: {
    a: { sc: 'major', ch: '0M 0M 4M 4M 3M 0M 4M 0M', m: '0 - 2 - 4 - 4* - 3 | 2 - 4 - 7 - 4 - - | 1 - 3 - 4 - 4* - 5 | 6* - 4 - 1 - 1 - - | 5 - 7 - 5 - 3* - 5 | 4 - 5 4 2 - 0 - - | 1 2 3 4 5 - 6* - 4 | 7* - 4 - 0 - 0 - -' },
    b: { sc: 'major', ch: '0M 5m 3M 4M 0M 5m 4M 0M', m: '7 6 7 - 4 5 4* - 2 | 5 4 5 - 2 3 2* - 0 | 3 4 5 - 7 6 5 - 3 | 4* - 6 - 8 - 4 - - | 9 8 7 - 9 8 7* - 4 | 5 4 2 - 5 4 2* - 0 | 1 2 3 - 6 5 4* - 1 | 0* - 4 - 7 - 7 - -' },
    c: { sc: 'dorian', ch: '0m 0m 3M 3M 6M 6M 0m 0m', m: '4 - 4 3 2 3 4* - 5 | 4 3 2 - 0 - 0 - - | 5 - 5 4 3 4 5* - 6 | 7 6 5 - 3 - 3 - - | 6 - 6 5 3 5 6* - 8 | 6 5 3 - 1 - 1 - - | 2 3 4 - 6 5 4* - 3 | 2 1 0 - 0 - 0 - -' } } },
};
const TIMES = { paydushko: 2, rachenitsa: 2, daychovo: 1 }; // по колко пъти се свири коляното в един откъс
/** Секунди до следващия откъс: кратно на фразата на танца. */
export const ravenSec = (kind) => { const H = HOROS[kind]; return H.barSec * 16 * TIMES[H.id]; };

export function composeRaven(kind, index = 0) {
  const H = HOROS[kind], T = TUNES[H.id], P = H.tick, n = H.bar.reduce((a, b) => a + b, 0), beats = H.bar.length, starts = H.bar.map((_, i) => H.bar.slice(0, i).reduce((a, b) => a + b, 0));
  const rng = rngOf(3571 * kind + index * 7919), body = ravenSec(kind), len = Math.ceil((body + 2) * SR), L = new Float32Array(len), R = new Float32Array(len), send = new Float32Array(len), strum = new Float32Array(len), perc = new Float32Array(len);
  const put = (b, pan, g, wet) => { const l = g * Math.cos((pan + 1) * Math.PI / 4), r = g * Math.sin((pan + 1) * Math.PI / 4); for (let i = 0; i < len; i++) { const x = b[i]; L[i] += x * l; R[i] += x * r; send[i] += x * g * wet; } };
  const lead = {}, second = {}, bass = [], chords = [[], [], []], bag = [], lift = (index % 12) > 7 ? 2 : 0;
  for (let q = 0; q < 2 * TIMES[H.id]; q++) {
    const [name, a, b] = T.form[(index * 2 + Math.floor(q / TIMES[H.id])) % T.form.length], part = T.parts[name], sc = SC[part.sc], t0 = q * 8 * H.barSec, root = T.root + lift;
    const deg = (d) => root + 12 * Math.floor(d / 7) + sc[((d % 7) + 7) % 7], notes = [];
    part.m.split('|').forEach((bar, bi) => bar.trim().split(/\s+/).forEach((tk, i) => {
      if (tk === '-') { notes[notes.length - 1].d += P; return; } const d = parseInt(tk, 10), strong = starts.includes(i);
      notes.push({ t: t0 + bi * H.barSec + i * P + LEAD, d: P, deg: d, m: deg(d), gr: tk.endsWith('*') ? [deg(d), deg(d + 1)] : strong && rng.chance(0.25) ? [deg(d + 1)] : undefined, v: (strong ? 1 : 0.84) * rng.range(0.94, 1.03) });
    }));
    const up = (inst) => (inst === 'kaval' && root < 66 ? 12 : 0), shift = (list, f) => list.map((x) => ({ ...x, m: f(x), gr: undefined }));
    (lead[a] ||= []).push(...notes.map((x) => ({ ...x, m: x.m + up(a), gr: x.gr?.map((y) => y + up(a)) })));
    if (b) (second[b] ||= []).push(...shift(notes, (x) => deg(x.deg - 2) + up(b)));
    if (a === 'gaida') bag.push([t0 + 0.02, t0 + 8 * H.barSec, root - 12]);
    part.ch.split(' ').forEach((c, bi) => {
      const r = deg(parseInt(c, 10)), lo = r - 12 - (r > 66 ? 12 : 0), tri = [r, r + (c.endsWith('m') ? 3 : 4), r + 7].map((x) => (x > 71 ? x - 12 : x)), bt = t0 + bi * H.barSec + LEAD, step = (bi * beats) % H.steps.length;
      H.bar.forEach((g, i) => {
        const at = bt + starts[i] * P, long = g > 2, act = H.steps[step + i].act, stamp = act === 'stamp';
        if (!i || long) { bass.push({ t: at, d: g * P * 0.8, m: long && i ? lo + (lo < 46 ? 7 : -5) : lo, v: i ? 0.85 : 1 }); mix(strum, pluck(lo + 12), at, 0.55); }
        for (const [k, m] of tri.entries()) { chords[k].push({ t: at + P * (long ? 1 : 1), d: P * 0.7, m, v: 0.85 }); mix(strum, pluck(m), at + P + k * 0.004, 0.26); if (long) mix(strum, pluck(m), at + 2 * P + k * 0.004, 0.3); }
        // тъпан: тежко на първия и на дългия удар, пръчката пълни между тях; тропотът е най-силен
        mix(perc, drum(!i || long || stamp ? 'D' : 'd', 0), at, stamp ? 1.25 : !i ? 1 : long ? 0.8 : 0.45); if (stamp) mix(perc, drum('t', 0), at, 0.7);
        for (let k = 1; k < g; k++) mix(perc, drum('t', k % 2), at + k * P, (k === g - 1 && long ? 0.42 : 0.26) * rng.range(0.9, 1.08)); mix(perc, drum('k', i % 2), at, 0.16);
      });
    });
  }
  const level = (b, target) => { let s = 0, c = 0; for (let i = 0; i < b.length; i += 3) { const a = b[i] * b[i]; if (a > 1e-6) { s += a; c++; } } return c ? target / Math.sqrt(s / c) : 0; };
  for (const [set, g, pan] of [[lead, 0.155, 0.05], [second, 0.08, -0.4]]) for (const [inst, list] of Object.entries(set)) { const b = play(inst, len, list, rng); put(b, pan, level(b, g), 0.8); }
  chords.forEach((c, k) => { const b = play('accord', len, c, rng); put(b, -0.35 + k * 0.12, level(b, 0.045), 0.4); });
  { const b = play('bass', len, bass, rng); put(b, 0, level(b, 0.13), 0.05); }
  for (const [a, b, m] of bag) { const d = drone(len, m, a, b, rng); put(d, 0.2, level(d, 0.03), 0.4); }
  put(strum, 0.35, 0.26, 0.35); put(perc, -0.04, 0.4, 0.14);
  reverb(send, L, R, { time: 0.95, gain: 0.11, damp: 0.45, pre: 0.015 }); biquad(L, 'hp', 40); biquad(R, 'hp', 40);
  let e = 0; for (let i = 0; i < body * SR; i++) e += (L[i] * L[i] + R[i] * R[i]) / 2;
  const g = 0.105 / Math.sqrt(e / (body * SR)), cut = Math.floor(1.2 * SR); for (let i = 0; i < len; i++) { const k = g * Math.min(1, (len - i) / cut); L[i] *= k; R[i] *= k; }
  softLimit(L); softLimit(R); return { L, R, sr: SR, body };
}
