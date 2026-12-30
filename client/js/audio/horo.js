// Диво сватбарско хоро за играчите: пет собствени колена (хиджаз, минор, мажор, хиджаз, дорийски) и тъпанен дял.
// Тактът идва от shared/horo.js: ударът е разделен на три (6/8), фразата е 12 удара = 6 такта; четвъртият такт е двойният тропот,
// шестият е високият скок с ритника. Мелодиите са писани за играта и не цитират позната песен.
// 12 откъса по 4 фрази: второто и третото изсвирване са с други водещи и все по-високо. compose() го вика за тема 'horo'.
import { SR, rngOf, reverb, softLimit, biquad } from './dsp.js';
import { play, drone, pluck, drum, mix } from './instruments.js';
import { BEAT, STEPS } from '../../../shared/horo.js';
import { composeRaven, ravenSec } from './horo-raven.js';

const P = BEAT / 3, BAR = BEAT * 2, PB = STEPS.length / 2, HALF = PB * 2, LEAD = 0.03;
export const HORO_SEC = HALF * 2 * BAR, HORO_COUNT = 12;
const SC = { hijaz: [0, 1, 4, 5, 7, 8, 10], minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10] };
/** Колена от две фрази: число = степен, '-' = задържане, 'a,b' = две половинки, '*' = форшлаг. ch: акорд за всеки такт [бас, вид]. */
const A = [57, 'M'], Gm = [55, 'm'], Dm = [50, 'm'], D = [50, 'M'], C = [48, 'M'], F = [53, 'M'], Bb = [58, 'M'], Cm = [48, 'm'], Em = [52, 'm'], Bm = [59, 'm'];
const PARTS = {
  1: { root: 69, sc: 'hijaz', ch: [A, A, Dm, A, Dm, A, Dm, A, Gm, Gm, Gm, A],
    m: '4 5 4 3 4 3 | 2 3 2 1 2 1 | 0 1 2 3 2 3 | 4* - - 4* - - | 2 3 4 5 4 5 | 7* - 6 4 - - | 7 6 5 4 5 4 | 3 4 3 2 3 2 | 1 2 3 2 1 0 | 1* - - 1* - - | -1 0 1 2 3 1 | 4* - 1 0 - -' },
  2: { root: 62, sc: 'minor', ch: [Dm, Dm, Gm, A, Dm, Dm, Bb, Gm, Gm, A, A, Dm],
    m: '0 2 4 7 - 4 | 5 4 5 4 2 - | 3 2 3 4 5 3 | 4* - - 4* - - | 4 5 6 7 6 7 | 9* - 8 7 - - | 9 8 7 8 7 5 | 7 6 5 6 5 3 | 5 4 3 4 3 2 | 1* - - 1* - - | 1 2 3 4 5 3 | 7* - 4 0 - -' },
  3: { root: 65, sc: 'major', ch: [F, F, Bb, C, Bb, F, C, C, C, C, C, F],
    m: '4 - 4 5 4 2 | 4 - 4 5 4 2 | 5 4 5 6 7 5 | 8* - - 8* - - | 7 6 5 4 5 6 | 9* - 8 7 - - | 8 7 6 7 6 4 | 6 5 4 5 4 3 | 4 5 4 3 2 1 | 4* - - 4* - - | 4 3 2 1 2 3 | 4* - 1 0 - -' },
  4: { root: 62, sc: 'hijaz', ch: [D, D, Gm, Cm, Cm, Gm, Gm, Gm, D, Cm, D, D],
    m: '4,5 4 3 4,5 4 3 | 4,5 4 3 2 3 4 | 3,4 3 2 3,4 3 2 | 1* - - 1* - - | 1 2 3 4 5 6 | 7* - 6 5 - - | 7 5 7 6 4 6 | 5 3 5 4 2 4 | 3 1 3 2 0 2 | 1* - - 1* - - | 0 1 2 3 2 1 | 4* - 1 0 - -' },
  5: { root: 64, sc: 'dorian', ch: [Em, Em, A, A, Em, Em, Em, D, A, D, Bm, Em],
    m: '7 7 7 8 7 6 | 7 7 7 8 7 6 | 5 6 7 6 5 4 | 3* - - 3* - - | 4 5 6 7 8 9 | 11* - 9 7 - - | 9 8 7 9 8 7 | 8 7 6 8 7 6 | 7 6 5 7 6 5 | 6* - - 6* - - | 4 3 2 1 2 1 | 7* - 4 0 - -' },
  // встъпление: една фраза тъпан сам, после кавалът вика над баса
  i: { root: 69, sc: 'hijaz', ch: [null, null, null, null, null, null, A, A, Gm, Gm, Gm, A],
    m: '. . . . . . | . . . . . . | . . . . . . | . . . . . . | . . . . . . | . . . . . . | 0 1 0 1 2 1 | 2 3 2 3 4 3 | 5 4 3 4 3 1 | 1* - - 1* - - | 1 2 3 4 5 6 | 7* - 4 7 - -' },
  // тъпанен дял: вик и отговор, всички заедно само на тропота и скока
  t: { root: 69, sc: 'hijaz', ch: [A, null, null, A, null, A, Gm, null, null, Gm, null, A],
    m: '4* - 5 4 3 4 | 2 - - . . . | . . . . . . | 4* - - 4* - - | . . . . . . | 7* - 6 4 - - | 3* - 4 3 2 3 | 1 - - . . . | . . . . . . | 1* - - 1* - - | . . . 0,1 2,3 4,5 | 7* - 4 0 - -' },
};
// водещ 'a/b' = надсвирване: a вика в такт 1-2, b отговаря в 3-4, накрая двамата заедно
const L_ = (k, lead, third, oct, lvl, clap) => ({ k, lead, third, oct, lvl, clap });
const FORM = [
  [L_('i', 'kaval', '', '', 2), L_(1, 'gaida', '', '', 2)],
  [L_(1, 'gaida', '', 'gadulka', 3), L_(2, 'accord', '', '', 2)],
  [L_(2, 'accord/kaval', '', 'gadulka', 3), L_(3, 'kaval', '', '', 1)],
  [L_(3, 'clarinet', 'kaval', 'gadulka', 3), L_(4, 'gaida', '', '', 2)],
  [L_(4, 'gaida/clarinet', '', '', 3, 1), L_('t', 'gaida', '', '', 3, 1)],
  [L_(5, 'gadulka/kaval', '', '', 2), L_(5, 'gaida', 'accord', 'gadulka', 3, 1)],
  [L_(1, 'clarinet/gaida', '', '', 2), L_(1, 'clarinet', 'accord', 'gadulka', 3)],
  [L_(3, 'accord/kaval', '', '', 2), L_(3, 'kaval', 'clarinet', 'gadulka', 3)],
  [L_(2, 'gadulka', '', '', 2), L_(2, 'gaida/accord', '', 'gadulka', 3, 1)],
  [L_('t', 'clarinet', '', '', 3, 1), L_(4, 'clarinet/kaval', '', '', 3)],
  [L_(4, 'gaida', 'accord', 'kaval', 3, 1), L_(1, 'gaida/clarinet', '', 'gadulka', 3, 1)],
  [L_(5, 'clarinet/gaida', 'accord', 'gadulka', 3, 1), L_(5, 'gaida', 'accord', 'clarinet', 3, 1)],
];
const LIFT = [0, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 2];
/** Откъс според изсвирения номер: след края се връща от първото коляно, без встъплението. */
export const horoPart = (i) => (i < HORO_COUNT ? Math.max(0, i) : 1 + ((i - 1) % (HORO_COUNT - 1)));

const deg = (p, d) => { const s = SC[p.sc], n = s.length, o = Math.floor(d / n); return p.root + 12 * o + s[d - o * n]; };
function parse(p, t0, tr, rng, vary) {
  const out = [];
  p.m.split('|').forEach((bar, b) => bar.trim().split(/\s+/).forEach((tk, i) => {
    const t = t0 + b * BAR + i * P + LEAD, last = out[out.length - 1];
    if (tk === '-') { if (last) last.d = t + P - last.t; return; } if (tk === '.') return;
    const orn = tk.endsWith('*'), ds = tk.replace('*', '').split(',').map(Number), d = P / ds.length;
    ds.forEach((x, k) => out.push({ t: t + k * d, d, deg: x, bar: b, orn: orn && !k, strong: k === 0 && i % 3 === 0 }));
  }));
  return out.map((n) => {
    const m = deg(p, n.deg) + tr, up = deg(p, n.deg + 1) + tr, dn = deg(p, n.deg - 1) + tr; let gr;
    if (n.orn) gr = vary && rng.chance(0.4) ? [up, m, dn] : [m, up]; else if (n.d >= P * 1.9 && rng.chance(0.5)) gr = [m, up]; else if (n.d > P * 0.9 && rng.chance(n.strong ? 0.36 : 0.08)) gr = [up];
    return { ...n, m, gr, v: (n.strong ? 1 : 0.84) * rng.range(0.93, 1.03) };
  });
}
const below = (p, n, tr) => ({ ...n, m: deg(p, n.deg - 2) + tr, gr: null, v: n.v * 0.85 });
/** Сила само по звучащите места, за да се смесват инструментите по равно независимо от тембъра. */
function level(b, target) { let s = 0, n = 0; for (let i = 0; i < b.length; i += 3) { const a = b[i] * b[i]; if (a > 1e-6) { s += a; n++; } } return n ? target / Math.sqrt(s / n) : 0; }
const GROOVE = [null, 'D . s d . s', 'D . t d . t', 'D s t D t t'], SOLO = ['D t t D t t', 'D . t t D t', 'D t D . D t', 'D D t D t t'];
const HIT = { stamp: 1.25, jump: 1.45, kick: 0.9 };

/** Дължина на откъса за всяко хоро и номерът му за рендирането: видът и поредният откъс в едно число. */
export const horoSec = (kind) => (kind ? ravenSec(kind) : HORO_SEC), horoTrack = (kind, i) => kind * 1000 + i % 990;

export function composeHoro(index = 0) {
  if (index >= 1000) return composeRaven(Math.floor(index / 1000), index % 1000);
  const at = horoPart(index), rng = rngOf(681 + index * 7919), tr = LIFT[at], body = HORO_SEC, len = Math.ceil((body + 2) * SR);
  const L = new Float32Array(len), R = new Float32Array(len), send = new Float32Array(len), S = { lead: {}, third: {}, oct: {} }, chords = [[], [], []], bass = [], bag = [];
  const strum = new Float32Array(len), perc = new Float32Array(len), hands = new Float32Array(len);
  const put = (b, pan, g, wet) => { const l = g * Math.cos((pan + 1) * Math.PI / 4), r = g * Math.sin((pan + 1) * Math.PI / 4), w = g * wet; for (let i = 0; i < len; i++) { const x = b[i]; L[i] += x * l; R[i] += x * r; send[i] += x * w; } };
  FORM[at].forEach((B, bi) => {
    const p = PARTS[B.k], t0 = bi * HALF * BAR, notes = parse(p, t0, tr, rng, index > 0), solo = B.k === 't', [la, lb] = B.lead.split('/');
    const up = (inst) => (inst === 'kaval' && p.root < 66 ? 12 : 0), lift = (n, o) => ({ ...n, m: n.m + o, gr: n.gr?.map((x) => x + o) });
    const says = (inst) => notes.filter((n) => !lb || n.bar % PB > 3 || (n.bar % PB < 2) === (inst === la)).map((n) => lift(n, up(inst)));
    for (const inst of lb ? [la, lb] : [la]) (S.lead[inst] ||= []).push(...says(inst));
    if (B.third) (S.third[B.third] ||= []).push(...notes.filter((n) => n.d > P * 0.6).map((n) => below(p, n, tr + up(B.third))));
    if (B.oct) (S.oct[B.oct] ||= []).push(...notes.map((n) => ({ ...n, m: n.m + (B.oct === 'gadulka' && p.root > 66 ? -12 : B.oct === 'gadulka' ? 0 : 12), t: n.t + 0.008, gr: null })));
    if (la === 'gaida' || lb === 'gaida') bag.push([t0 + 0.02, t0 + HALF * BAR, p.root === 69 ? 45 : p.root === 64 ? 52 : 50]);
    for (let b = 0; b < HALF; b++) {
      const c = p.ch[b], pb = b % PB, bt = t0 + b * BAR + LEAD, tt = (i) => bt + i * P, acts = [STEPS[pb * 2].act, STEPS[pb * 2 + 1].act], stop = acts[0] === 'stamp', fly = acts[0] === 'jump';
      if (c) {
        const r = c[0] + tr, lo = r > 52 ? r - 12 : r, tri = [r, r + (c[1] === 'm' ? 3 : 4), r + 7].map((x) => (x > 65 ? x - 12 : x < 55 ? x + 12 : x));
        for (const [i, m] of [[0, lo], [3, stop ? lo : lo + 7 > 50 ? lo - 5 : lo + 7]]) { bass.push({ t: tt(i), d: P * (stop ? 1.6 : 2.2), m, v: stop || fly && !i ? 1.15 : i ? 0.8 : 1 }); mix(strum, pluck(m + 12), tt(i), 0.6); }
        // акордеонът „оп-ца“ е на третата част от удара; на тропота и скока удря с всички
        for (const i of stop ? [0, 3] : fly ? [0, 3, 5] : [2, 5]) tri.forEach((m, k) => chords[k].push({ t: tt(i), d: P * (stop || fly && i < 5 ? 1.7 : 0.7), m, v: stop || fly && !i ? 1.2 : 0.9 }));
        if (!stop) for (let i = 0; i < 6; i++) if (i % 3 || B.lvl > 1) tri.forEach((m, k) => mix(strum, pluck(m), tt(i) + (i % 2 ? 2 - k : k) * 0.005 + rng.range(0, 0.003), i % 3 ? 0.3 : 0.18));
      }
      // тъпан: тропотът и скокът са сами и тежки, в такта преди скока пръчката ситни нагоре
      const beat = [0, 3].map((i, k) => [i, HIT[acts[k]] || 0]);
      for (const [i, h] of beat) if (h) {
        mix(perc, drum('D', 0), tt(i), h); mix(perc, drum('t', 0), tt(i), h * 0.55); mix(perc, drum('k', 1), tt(i), h * 0.3); if (fly && !i) mix(perc, drum('B', 0), tt(i), 0.8);
        for (let k = 0; k < 4; k++) mix(hands, clap(k), tt(i) + k * 0.004, 0.55 * h);
      }
      if (stop || fly) { if (B.lvl > 1) for (const [i, g] of stop ? [[5, 0.4], [5.5, 0.4]] : [[4, 0.3], [5, 0.42], [5.5, 0.34]]) mix(perc, drum('t', 1), tt(i), g); continue; }
      const pre = STEPS[(pb * 2 + 2) % STEPS.length].act === 'jump', pat = pre ? 'D . t D t t' : solo || !c ? rng.pick(SOLO) : GROOVE[B.lvl];
      pat.split(' ').forEach((ch, i) => { if (ch !== '.') mix(perc, drum(ch === 's' ? 't' : ch, rng.chance(0.5) ? 1 : 0), tt(i) + (i ? rng.range(0, 0.004) : 0), { D: 0.95, d: 0.6, t: 0.42, s: 0.2 }[ch] * rng.range(0.9, 1.05)); });
      if (pre && B.lvl > 1) for (let i = 0; i < 12; i++) mix(perc, drum('t', i % 2), tt(i / 2), 0.1 + i * 0.028);
      if (B.lvl > 1) for (let i = 0; i < 6; i++) mix(perc, drum('k', i % 2), tt(i), i % 3 ? 0.1 : 0.17);
      if (B.clap) for (const i of [0, 3]) for (let k = 0; k < 4; k++) mix(hands, clap(k), tt(i) + rng.range(0, 0.012), 0.42);
    }
  });
  const GAIN = { gaida: 0.15, accord: 0.15, clarinet: 0.15, kaval: 0.165, gadulka: 0.16 }, PAN = { gaida: 0.08, accord: -0.12, clarinet: 0.12, kaval: 0.02, gadulka: -0.1 };
  const voice = (set, k, pan, wet) => { for (const [n, list] of Object.entries(set)) { list.sort((a, b) => a.t - b.t); const b = play(n, len, list, rng); put(b, pan ?? PAN[n], level(b, GAIN[n] * k), wet); } };
  voice(S.lead, 1, null, 0.8); voice(S.third, 0.5, 0.45, 0.8); voice(S.oct, 0.5, -0.45, 0.8);
  for (const [k, n] of chords.entries()) if (n.length) { const b = play('accord', len, n, rng); put(b, -0.35 + k * 0.12, level(b, 0.05), 0.4); }
  if (bass.length) { const b = play('bass', len, bass, rng); put(b, 0, level(b, 0.13), 0.05); }
  for (const [a, b, m] of bag) { const d = drone(len, m + tr, a, b, rng); put(d, 0.2, level(d, 0.035), 0.4); }
  put(strum, 0.35, 0.26, 0.35); put(perc, -0.04, 0.4, 0.14); put(hands, -0.25, 0.3, 0.6);
  reverb(send, L, R, { time: 0.95, gain: 0.11, damp: 0.45, pre: 0.015 });
  biquad(L, 'hp', 40); biquad(R, 'hp', 40);
  const cut = Math.floor(1.2 * SR); // опашката затихва под следващия откъс
  let e = 0; for (let i = 0; i < body * SR; i++) e += (L[i] * L[i] + R[i] * R[i]) / 2;
  const g = 0.105 / Math.sqrt(e / (body * SR)) * (0.94 + 0.012 * at);
  for (let i = 0; i < len; i++) { const k = g * Math.max(0, Math.min(1, (len - i) / cut)); L[i] *= k; R[i] *= k; }
  softLimit(L); softLimit(R);
  return { L, R, sr: SR, body };
}
const claps = [];
/** Плясък с шепи: няколко къси шума през лентов филтър. */
function clap(v) {
  if (claps[v]) return claps[v];
  const n = Math.floor(SR * 0.14), r = rngOf(900 + v), o = new Float32Array(n), d = [0, 0.006 + v * 0.001, 0.013];
  for (let i = 0; i < n; i++) { const t = i / SR; let a = 0; for (const x of d) if (t >= x) a += Math.exp(-(t - x) / (x === 0.013 ? 0.03 : 0.004)); o[i] = (r() * 2 - 1) * a * 0.5; }
  return (claps[v] = biquad(biquad(o, 'bp', 1150 + v * 170, 1.1), 'hp', 500));
}
