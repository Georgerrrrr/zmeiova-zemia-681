// Звукът на ездата (docs/ЕЗДА.md): вятърът, крилете, теченията, стъпките и гласът на порасналия змей. Само синтез. Собственик: audio-bard.
// Чете само: state.ezda { s, takt, kind, first } и, ако го има, живия модел (ents._ents.get(id).ch.M), за да пада плясъкът точно с крилете.
import { SR, noise, biquad } from './dsp.js';
import { throat, ember, hall, vary, tap, cute, wing } from './nachalo.js';
import { heightAt, waterAt } from '../../../shared/world.js';
import { LETI } from '../../../shared/letene.js';
import { looper } from './signals.js';
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sm = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

/** Песента му, октава и нещо по-ниско от бебето: сол, си, ре, сол. */
const G = 196, B = 247, D = 294, G2 = 392;
/** Порасналият глас: същите кръгли гласни през по-голяма уста и гърди, които трептят под тях. */
function gord(s, r, t, g, o) { const f = o.f; s.add(cute(r, { breath: 0.07, end: 0.12, ...o, big: 0.62 }), t, g); s.add(throat(r, { d: o.d, f: f.map((x) => x * 0.5), open: [0.1, 0.3, 0.12], purr: [18, o.chest || [0.5, 0.3, 0.6]], big: 0.5, breath: 0.12, a: o.a || 0.05, end: 0.14, loud: o.loud || [0.6, 1, 0.6] }), t, g * 0.36); }
/** Удар на голямо крило: въздухът, който се отмества, и платното отгоре. */
function mah(s, r, g, low, snap) {
  s.nz({ t: 0.01, d: 0.55, f: [110 * low, 300 * low, 130 * low], type: 'lp', a: 0.13, dec: 0.15, g: 1.5 * g }).tone({ t: 0.06, d: 0.4, f: [84 * low, 50 * low], a: 0.05, dec: 0.09, g: 0.32 * g }).nz({ t: 0.05, d: 0.34, f: [360 * low, 780 * low, 300 * low], q: 0.7, a: 0.10, dec: 0.09, g: 1.5 * g });
  for (let i = 0; i < 4; i++) s.nz({ t: 0.10 + i * 0.024 + r() * 0.014, d: 0.05, f: r.range(560, 1100) * low, q: 1, a: 0.005, dec: 0.014, g: 0.7 * snap * g });
}

export function ezdaSfx() {
  return {
    // ---------- крилете ----------
    /** Тежък мах: издига. */
    leti_mah: [0.44, 0.85, (s, r) => mah(s, r, 1, r.range(0.90, 1.08), 1)],
    /** Равен мах, докато само лети. */
    leti_mah2: [0.20, 0.8, (s, r) => mah(s, r, 0.8, r.range(1.0, 1.2), 0.35)],
    /** Точно в ритъма: платното изплющява чисто. */
    leti_takt: [0.20, 0.4, (s, r) => { const f = vary(r, 900, 0.08); s.nz({ d: 0.12, f: [f * 1.6, f * 0.8], q: 0.8, a: 0.003, dec: 0.022, g: 1 }).nz({ t: 0.03, d: 0.3, f: [f * 0.6, f * 0.3], q: 0.7, a: 0.02, dec: 0.06, g: 0.7 }); }],
    /** Разперва криле. */
    leti_razperi: [0.30, 1.1, (s, r) => { for (let i = 0; i < 9; i++) s.nz({ t: 0.02 + i * 0.055 + r() * 0.02, d: 0.10, f: r.range(420, 1000), q: 0.9, a: 0.012, dec: 0.022, g: 0.4 + i * 0.06 }); s.nz({ d: 0.9, f: [200, 520, 260], q: 0.6, a: 0.45, dec: 0.15, g: 1 }); }],
    /** Прибира ги и се спуска. */
    leti_priberi: [0.26, 0.9, (s, r) => { s.nz({ d: 0.8, f: vary(r, [420, 900, 1500]), q: 0.8, a: 0.35, dec: 0.16, g: 1 }).nz({ t: 0.02, d: 0.2, f: 480, q: 0.8, a: 0.02, dec: 0.05, g: 0.8 }); }],
    /** Изправя се от пикиране: въздухът ляга под крилете. */
    leti_izpravi: [0.42, 1.7, (s, r) => { s.nz({ d: 1.5, f: vary(r, [900, 560, 260, 160]), q: 0.6, a: 0.16, dec: 0.45, g: 1.4 }).nz({ t: 0.04, d: 1.2, f: [240, 110], type: 'lp', a: 0.10, dec: 0.30, g: 1.4 }); for (let i = 0; i < 5; i++) s.nz({ t: 0.05 + i * 0.05 + r() * 0.02, d: 0.05, f: r.range(500, 900), q: 1, a: 0.006, dec: 0.016, g: 0.6 }); }],
    /** Отскача от земята. */
    leti_skok: [0.52, 1.2, (s, r) => { s.tone({ d: 0.35, f: [130, 56], a: 0.004, dec: 0.07, g: 0.7 }).nz({ d: 0.35, f: [900, 260], type: 'lp', a: 0.004, dec: 0.07, g: 1.3 }); wing(s, r, 0.06, 0.8, r.range(1.0, 1.12)); for (let i = 0; i < 7; i++) s.nz({ t: 0.05 + r() * 0.5, d: 0.04, f: r.range(800, 1700), q: 1.5, a: 0.001, dec: 0.006, g: 0.16 }); }],
    /** Каца: два меки удара, прах, криле, които се прибират. */
    leti_kaca: [0.50, 1.6, (s, r) => { for (const [t, g] of [[0, 0.8], [0.10 + r() * 0.03, 1], [0.27, 0.6], [0.36 + r() * 0.03, 0.5]]) s.tone({ t, d: 0.35, f: [170, 66], a: 0.004, dec: 0.05, g: g * 0.42 }).nz({ t, d: 0.25, f: [760, 320], q: 0.7, a: 0.004, dec: 0.05, g: g * 1.7 }); s.nz({ t: 0.35, d: 1.0, f: [620, 340], q: 0.7, a: 0.12, dec: 0.18, g: 0.7 }); for (let i = 0; i < 6; i++) s.nz({ t: 0.55 + i * 0.05 + r() * 0.03, d: 0.06, f: r.range(420, 820), q: 1, a: 0.008, dec: 0.016, g: 0.35 }); }],
    /** Лапа на змей: мека тежест и нокът. */
    leti_lapa: [0.20, 0.24, (s, r) => { const f = r.range(150, 190); s.tone({ d: 0.16, f: [f, f * 0.55], a: 0.004, dec: 0.026, g: 0.55 }).nz({ d: 0.16, f: [r.range(520, 760), 300], q: 0.7, a: 0.003, dec: 0.026, g: 1.9 }).nz({ t: 0.008 + r() * 0.012, d: 0.03, f: r.range(1300, 2100), q: 1.8, a: 0.001, dec: 0.005, g: 0.22 }); }],

    // ---------- гласът му, пораснал ----------
    gord_pisuk: [0.30, 0.6, (s, r) => { gord(s, r, 0, 1, { d: 0.40, f: vary(r, [D * 0.82, D * 1.02, G2 * 1.0, G2 * 0.92], 0.05), v: 'mii', loud: [0.4, 1, 0.8, 0.35], a: 0.03 }); ember(s, r, 0.34, 0.2, 0.4, 3); }],
    gord_mrr: [0.26, 1.5, (s, r) => { const m = r.range(0.95, 1.06); s.add(throat(r, { d: 0.75, f: [98 * m, 104 * m, 122 * m], open: [0.05, 0.12, 0.2], purr: [r.range(17, 20), [0.9, 0.85, 0.6]], big: 0.55, breath: 0.14, a: 0.10, end: 0.2, loud: [0.4, 0.8, 0.6] }), 0, 0.6); gord(s, r, 0.55, 0.9, { d: 0.68, f: [G * 0.78 * m, G * m, B * m, G2 * m, G2 * 1.02 * m], v: 'muui', loud: [0.4, 0.8, 1, 0.85, 0.35], a: 0.08 }); }],
    /** Тихо доволство, докато се рее: дълго мъркане, което диша. */
    gord_ree: [0.17, 3.4, (s, r) => { const m = r.range(0.92, 1.08); s.add(throat(r, { d: 3.2, f: [92, 100, 96, 108, 98, 90].map((x) => x * m), open: [0.05, 0.14, 0.06, 0.16, 0.08, 0.04], purr: [r.range(15, 18), 0.88], big: 0.55, breath: 0.22, a: 0.5, end: 0.9, loud: [0.4, 1, 0.55, 0.95, 0.6, 0.3] })); if (r() < 0.6) s.add(cute(r, { d: 0.6, f: [B * m, D * m, D * 0.96 * m, B * m], v: 'muum', loud: [0.3, 0.8, 0.6, 0.2], a: 0.14, end: 0.25, big: 0.62 }), 1.3 + r() * 0.5, 0.45); }],
    /** Радост: четирите тона на песента му, широко, и огън накрая. */
    gord_radost: [0.36, 1.9, (s, r) => { const m = r.range(0.98, 1.03); [[0, 0.24, G * 1.5, 'mi'], [0.25, 0.24, B * 1.5, 'mi'], [0.51, 0.40, D * 1.5, 'mia'], [0.92, 0.52, B * 1.5, 'mau']].forEach(([t, d, f, v], i) => gord(s, r, t + r() * 0.015, [0.75, 0.85, 1, 0.85][i], { d, f: [f * m * 0.86, f * m * 1.03, f * m, f * m * (i === 3 ? 0.80 : 0.96)], v, loud: [0.5, 1, 0.8, 0.4], a: 0.025, chest: [0.3, 0.2, 0.4] })); s.nz({ t: 1.32, d: 0.45, f: [300, 640, 320], q: 0.6, a: 0.10, dec: 0.12, g: 0.55 }); ember(s, r, 1.34, 0.45, 0.8, 8); }],
    /** Другата радост: един дълъг зов нагоре, който се търкулва надолу. */
    gord_zov: [0.36, 1.8, (s, r) => { const m = r.range(0.96, 1.05); gord(s, r, 0, 1, { d: 1.35, f: [G * m, D * m, G2 * 1.5 * m, G2 * 1.42 * m, G2 * 1.5 * m, G2 * m, D * m], v: 'mieiau', loud: [0.3, 0.8, 1, 0.9, 1, 0.6, 0.25], vib: 0.02, a: 0.06, end: 0.3, chest: [0.3, 0.1, 0.2, 0.6] }); ember(s, r, 1.15, 0.45, 0.7, 6); hall(s, 1.6, 0.16); }],
    gord_gu: [0.24, 1.3, (s, r) => { const m = r.range(0.94, 1.06); gord(s, r, 0, 0.8, { d: 0.38, f: [G * m, B * m, B * 0.96 * m], v: 'mu', a: 0.06 }); gord(s, r, 0.44, 1, { d: 0.72, f: [B * m, D * m, D * 0.98 * m, G * 1.04 * m], v: 'uoum', loud: [0.5, 1, 0.8, 0.25], a: 0.06, end: 0.24 }); }],
    gord_ime: [0.36, 1.7, (s, r) => { const m = r.range(0.98, 1.02); gord(s, r, 0, 0.6, { d: 0.28, f: [G * 0.9 * m, G * m, B * m], v: 'mu', a: 0.03 }); gord(s, r, 0.40, 0.85, { d: 0.28, f: [D * 0.86 * m, D * 1.02 * m, D * m], v: 'mi', a: 0.03 }); gord(s, r, 0.68, 1, { d: 0.80, f: [D * m, G2 * 1.02 * m, G2 * m, G2 * m, G2 * 0.88 * m], v: 'miiau', loud: [0.5, 1, 0.95, 0.7, 0.3], a: 0.03, end: 0.2 }); ember(s, r, 1.35, 0.3, 0.6, 5); }],
    gord_gali: [0.26, 3.2, (s, r) => { const m = r.range(0.95, 1.05); s.add(throat(r, { d: 3.0, f: [96 * m, 106 * m, 100 * m, 110 * m, 96 * m], open: [0.06, 0.15, 0.08, 0.17, 0.05], purr: [17, 0.9], big: 0.55, breath: 0.2, a: 0.3, end: 0.7, loud: [0.6, 1, 0.7, 1, 0.4] }), 0, 0.8); gord(s, r, 1.0 + r() * 0.2, 0.7, { d: 0.7, f: [D * m, G2 * m, G2 * 0.96 * m, D * m], v: 'muiu', loud: [0.4, 1, 0.8, 0.3], a: 0.08, end: 0.22 }); }],
    /** Издиша през ноздри: след кацане, когато ляга. */
    gord_dah: [0.24, 1.5, (s, r) => { s.nz({ t: 0.02, d: 1.2, f: vary(r, [560, 360, 200]), q: 0.6, a: 0.07, dec: 0.35, g: 1.2 }); s.add(throat(r, { d: 0.8, f: [110, 96, 84], open: 0.1, purr: [14, 0.9], big: 0.55, breath: 0.3, a: 0.1, end: 0.4 }), 0.05, 0.4); ember(s, r, 0.2, 0.6, 0.4, 4); }],
  };
}

const swirl = (r, n, lo, hi, rates) => { const ph = rates.map(() => r() * TAU), T = n / SR - 1, k = rates.map((x) => Math.max(1, Math.round(x * T)) / T); return (i) => { let s = 0; for (let j = 0; j < k.length; j++) s += Math.sin(TAU * k[j] * i / SR + ph[j]); return lo + (hi - lo) * (0.5 + 0.5 * s / k.length); }; };
/** Шум през плаващ филтър; примката се затваря сама (виж BEDS в sfx.js). */
function air(r, n, freq, q, mode) { const w = noise(n, r), o = new Float32Array(n); let z1 = 0, z2 = 0, g = 0; for (let i = 0; i < n; i++) { if (i % 32 === 0) g = Math.tan((Math.PI * freq(i)) / SR); const h = (w[i] - (q + g) * z1 - z2) / (1 + g * (g + q)), b = g * h + z1, l = g * b + z2; z1 = g * h + b; z2 = g * b + l; o[i] = mode === 'lp' ? l : b; } return o; }
/** Тонове, които дишат поотделно; честотите са закръглени до дължината на примката (секунда по-къса, виж loopify), за да няма шев. */
function tones(r, n, list) { const o = new Float32Array(n), T = n / SR - 1, tb = new Float32Array(1025); for (const [f, g, k = 2.5] of list) { for (let j = 0; j <= 1024; j++) { tb[j] = 0; for (let h = 1; h <= 5; h++) tb[j] += Math.sin(TAU * h * j / 1024) * h ** -k; } for (const c of [0.9975, 1.0025]) { const w = Math.round(f * c * T) / T, a = swirl(r, n, 0.35, 1, [0.09, 0.17]), st = w * 1024 / SR; let p = r() * 1024, e = 0; for (let i = 0; i < n; i++) { if (i % 64 === 0) e = a(i); p += st; if (p >= 1024) p -= 1024; const q = p | 0; o[i] += (tb[q] + (tb[q + 1] - tb[q]) * (p - q)) * g * e; } } } return o; }
export const EZDA_BEDS = {
  /** Насрещният вятър: силата и височината му следват скоростта. Дълга примка с пориви, за да не се познае. */
  leti_vyatar: [0.34, 14, (r, n) => { const a = air(r, n, swirl(r, n, 230, 620, [0.13, 0.31, 0.57]), 1.3), b = air(r, n, swirl(r, n, 90, 170, [0.11, 0.23]), 0.9, 'lp'), g = swirl(r, n, 0.55, 1, [0.09, 0.21, 0.37]); for (let i = 0; i < n; i++) a[i] = (a[i] + b[i] * 1.3) * g(i); return a; }],
  /** Пикиране: въздухът свири по ръбовете на крилете; две меки свирки, не писък. */
  leti_svistene: [0.24, 9, (r, n) => { const a = air(r, n, swirl(r, n, 780, 1050, [0.22, 0.6]), 0.16), b = air(r, n, swirl(r, n, 1250, 1600, [0.33, 0.8]), 0.20), c = air(r, n, swirl(r, n, 500, 900, [0.2, 0.5]), 1.2); for (let i = 0; i < n; i++) a[i] = a[i] * 0.5 + b[i] * 0.22 + c[i]; return biquad(a, 'lp', 3200); }],
  /** Топъл стълб: сол и ре, които дишат, и въздух нагоре. */
  leti_stulb: [0.20, 13, (r, n) => { const a = tones(r, n, [[98, 0.8, 1.7], [147, 0.6, 2], [196, 0.55], [294, 0.32], [494, 0.10]]), b = air(r, n, swirl(r, n, 300, 640, [0.15, 0.31]), 0.9); for (let i = 0; i < n; i++) a[i] = a[i] * 0.5 + b[i] * 0.45; return a; }],
  /** Въздушна река: далечен хор от въздух. Тоновете минават през тесни отвори, затова пеят, без да са гласове. */
  leti_reka: [0.20, 15, (r, n) => { const o = new Float32Array(n); for (const [f, g] of [[196, 0.7], [294, 1], [392, 0.9], [440, 0.45], [587, 0.6], [784, 0.22]]) { const w = air(r, n, swirl(r, n, f * 0.996, f * 1.004, [0.3]), 0.018), a = swirl(r, n, 0.1, 1, [0.08, 0.13, 0.21]); for (let i = 0; i < n; i++) o[i] += w[i] * g * a(i) * 0.12; } const b = air(r, n, swirl(r, n, 420, 900, [0.12, 0.27]), 1.1); for (let i = 0; i < n; i++) o[i] += b[i] * 0.5; return o; }],
  /** Пръски под корема, ниско над вода. */
  leti_pruski: [0.24, 7, (r, n) => { const a = air(r, n, swirl(r, n, 900, 1900, [0.4, 1.1]), 1.1), g = swirl(r, n, 0.25, 1, [0.7, 1.7]); for (let i = 0; i < n; i++) a[i] *= g(i) ** 2; for (let k = 0; k < n / SR * 22; k++) { const at = Math.floor(r() * (n - 2000)), f = r.range(700, 1900), v = r.range(0.1, 0.5); for (let i = 0; i < 900; i++) a[at + i] += Math.sin(TAU * f * (1 + i / 3000) * i / SR) * Math.exp(-i / 160) * Math.min(1, i / 30) * v; } return a; }],
};

/** Гласовете на бебето → на порасналия. */
export const GORD = { zm_pisuk: 'gord_pisuk', zm_mrr: 'gord_mrr', zm_radost: 'gord_radost', zm_gu: 'gord_gu', zm_ime: 'gord_ime', zm_gali: 'gord_gali' };
export const golyam = (stage) => (stage ?? 0) >= LETI.etap;
/** Първото качване: [сек, звук, сила]. Времената са PARVA от render/entities-ezda.js; гласовете пуска тя. */
export const YAZDA = [[0.15, 'leti_lapa', 0.8], [0.55, 'leti_lapa', 0.9], [0.95, 'leti_lapa', 0.8], [1.4, 'leti_lapa', 0.9], [1.95, 'leti_lapa', 0.7], [4.65, 'leti_lapa', 0.7], [4.95, 'leti_lapa', 0.8], [5.3, 'leti_lapa', 0.7], [6.05, 'gord_dah', 0.9], [8.1, 'leti_razperi', 1], [9.25, 'leti_skok', 1]];

export function createEzdaZvuk({ ctx, bank, sfx, play, L, getState, turn }) {
  const loop = Object.fromEntries(Object.keys(EZDA_BEDS).map((k) => [k.slice(5), looper({ ctx, bank, name: k, out: sfx })])), others = new Map(), R = Math.random;
  let timer = 0, on = false, mode = 'ground', airAt = 0, groundAt = 0, tune = null, tuneAt = 0, hold = 0, top = 0, fast = 0, dive = 0, takt = 0, purrAt = 0, calmAt = 0, gust = 0, gustTo = 0, gustAt = 0, step = 0, foot = 0, last = 0, joyN = 0;
  const G_ = () => globalThis.__game, S = () => G_()?.state || getState(), modelOf = (id) => G_()?.ents?._ents?.get(id)?.ch?.M;
  const setTune = (t, sec = 1e9) => { if (t === tune) return; tune = t; tuneAt = ctx.currentTime; turn(t, sec); };
  /** Махът пада, когато крилете тръгнат надолу: от модела, ако го има, иначе от стъпката. */
  function beat(m, M, s) {
    if (M?.L && Number.isFinite(M.L.beat)) { const b = M.L.beat, p = m.b ?? b, hit = M.L.amp > 0.22 && b !== p && (p < 0.1 && b >= 0.1 || p > 0.55 && b < p - 0.4 && b >= 0.1); m.b = b; return hit ? clamp(M.L.amp, 0.25, 1.1) : 0; }
    if (!s) return 0; const f = s.flap, p = m.b ?? 0, hit = s.kr !== 0 && s.kr !== 2 && (p > f + 0.25 || p === 0 && f > 0); m.b = f; return hit ? clamp(s.sila, 0.3, 1.1) : 0;
  }
  const flap = (k, pos, g) => { const big = k > 0.62; play(big ? 'leti_mah' : 'leti_mah2', pos, { gain: g * (big ? 0.55 + 0.5 * k : 0.6 + 0.7 * k), rate: 0.97 + R() * 0.06, ref: 16, step: true }); };
  /** Лапите: същият ход като в рисуването (фаза от модела; ходом четири, в галоп сбити). */
  function paws(m, ph, v, pos, g) {
    if (v < 0.6) { m.ph = ph; return; } const T = v > 6 ? [0.02, 0.14, 0.34, 0.46] : [0.02, 0.27, 0.52, 0.77], p = m.ph ?? ph; m.ph = ph;
    for (const t of T) if (p < ph ? t > p && t <= ph : t > p || t <= ph) play('leti_lapa', pos, { gain: g * (0.55 + 0.4 * sm(2, 12, v)) * (0.8 + R() * 0.35), rate: 0.94 + R() * 0.12, ref: 7, step: true });
  }
  function silence(f) { for (const l of Object.values(loop)) if (l.on) l.stop(f); }
  function frame() {
    const st = S(), me = st?.me, t = ctx.currentTime, dt = clamp(t - last, 0.001, 0.3); last = t; const E = st?.ezda, s = E?.s, own = !!(me?.yz && s && !me.dead);
    if (!own) { if (on) { on = false; silence(0.6); setTune(null); } mode = 'ground'; } else {
      if (!on) { on = true; mode = s.mode; takt = E.takt; groundAt = t; purrAt = t + 20; }
      const M = modelOf(me.id), v = Math.hypot(s.vx, s.vy, s.vz), fly = s.mode !== 'ground' && !E.first, m = others.get(me.id) || others.set(me.id, {}).get(me.id);
      // ---------- земя и въздух
      if (fly && mode === 'ground') { airAt = t; if (t > hold) play('leti_skok', null, { gain: 0.9 }); } if (!fly && mode !== 'ground' && !E.first) { groundAt = t; play('leti_kaca', null, { gain: 0.6 + 0.4 * sm(0, 3, t - airAt) }); if (R() < 0.6) play('gord_dah', null, { gain: 0.8, delay: 0.9 + R() * 0.5 }); purrAt = t + 25 + R() * 20; } mode = fly ? 'air' : 'ground';
      if (t > gustAt) { gustAt = t + 2.5 + R() * 5; gustTo = R() * 2 - 1; } gust += (gustTo - gust) * (1 - Math.exp(-0.6 * dt)); // пориви: нищо не стои на едно място
      const pik = fly && s.kr === 2 && v > 17, k = sm(3, 38, v), long = fly ? sm(20, 90, t - airAt) : 0; // след минута равен полет вятърът се отдръпва назад
      if (fly) {
        loop.vyatar.set((0.05 + 0.56 * k ** 1.25) * (1 + 0.16 * gust) * (1 - 0.32 * long * (1 - sm(24, 32, v))), 0.78 + 0.46 * k + 0.03 * gust, clamp(-s.roll * 0.35, -0.3, 0.3), 0.25);
        loop.svistene.set(0.55 * sm(21, 37, v) * (pik ? 1 : 0.22), 0.84 + 0.30 * sm(20, 38, v) + 0.02 * gust, 0, pik ? 0.35 : 0.5);
        const low = s.low > 0.05 && waterAt(s.x, s.z) > heightAt(s.x, s.z) + 0.4 ? s.low * sm(4, 18, v) : 0, up = E.kind === 'stulb' ? sm(0.4, 5, s.wy) : 0, riv = E.kind === 'reka' ? sm(1.5, 8, Math.hypot(s.wx, s.wz)) : 0;
        loop.stulb.set(0.62 * up, 1, 0, 0.9); loop.reka.set(0.60 * riv, 1, 0, 1.1); loop.pruski.set(0.70 * low, 0.92 + 0.2 * k, 0, 0.18);
      } else silence(0.5);
      // ---------- криле
      const b = fly ? beat(m, M, s) : 0; if (b && t > (m.at || 0)) { m.at = t + 0.28; flap(b, null, 1); } if (E.takt > takt && fly) play('leti_takt', null, { gain: 0.5 + 0.1 * Math.min(4, E.takt), rate: 1 + 0.03 * Math.min(5, E.takt) }); takt = E.takt;
      if (pik && !dive) { dive = t; play('leti_priberi', null, { gain: 0.8 }); } if (!pik && dive) { if (fast > 25 && t - dive > 0.8 && fly) play('leti_izpravi', null, { gain: 0.5 + 0.5 * sm(25, 38, fast) }); dive = 0; fast = 0; } if (dive) fast = Math.max(fast, v);
      if (!fly && !E.first) { const pace = Math.abs(s.sp); step = (step + dt * (pace > 0.2 ? 0.85 + pace * 0.22 + (0.30 - pace * 0.12) * sm(4, 9, pace) : 0)) % 1; paws(m, M?.st && Number.isFinite(M.st.phase) ? M.st.phase : step, pace, null, 0.9); } else m.ph = undefined;
      // ---------- глас: рядко, само когато се рее спокойно
      if (!fly || s.kr === 1 || pik || me.combat) calmAt = t; if (t - calmAt > 5 && t > purrAt) { purrAt = t + 40 + R() * 60; play(R() < 0.7 ? 'gord_ree' : 'gord_gu', null, { gain: 0.8 }); }
      // ---------- музика: след малко полет; високо или бързо се разгръща, ниско се прибира
      const h = s.y - heightAt(s.x, s.z); top += (h - top) * (1 - Math.exp(-0.5 * dt));
      if (t > hold) { if (!fly) { if (t - groundAt > 2.5) setTune(null); } else if (t - airAt > 3.5) { if (!tune || tune === 'yazda') setTune('leti'); else if (t - tuneAt > 14) setTune(tune === 'leti2' ? (top < 26 ? 'leti' : 'leti2') : top > 48 ? 'leti2' : 'leti'); } }
    }
    // ---------- чужд змей наблизо: най-близкият, по-тихо
    let near = null, nd = 60; for (const e of st?.ents?.values?.() || []) if (e.yz && e.id !== me?.id && !e.dead) { const d = Math.hypot(e.x - L.x, (e.y || 0) - L.y, e.z - L.z); if (d < nd) { nd = d; near = e; } }
    if (near) { const M = modelOf(near.id), m = others.get(near.id) || others.set(near.id, {}).get(near.id); if (M) { if (near.yz === 2) { const b = beat(m, M); if (b && t > (m.at || 0)) { m.at = t + 0.28; flap(b, near, 0.8); } } else paws(m, M.st?.phase ?? 0, M.L?.sp ?? 0, near, 0.7); } }
    if (others.size > 40) others.clear(); if (!own && !near && ++foot > 40) { clearInterval(timer); timer = 0; foot = 0; } else if (own || near) foot = 0;
  }
  return {
    /** Вика се 4 пъти в секунда; докато някой язди наблизо, върви и бърз часовник. */
    tick() { const st = S(), me = st?.me; if (timer || !me) return; let any = !!me.yz; if (!any) for (const e of st.ents?.values?.() || []) if (e.yz && Math.hypot(e.x - L.x, e.z - L.z) < 60) { any = true; break; } if (any) { last = ctx.currentTime; timer = setInterval(() => { if (ctx.state === 'running') frame(); }, 40); if (me.yz) warm(); } },
    /** Първото качване: своя музика, която прелива в полета. */
    parva() { hold = ctx.currentTime + 27; tune = 'yazda'; tuneAt = ctx.currentTime; const t0 = tuneAt; turn('yazda', 31, () => ctx.currentTime - t0); },
    parvaStop() { if (tune === 'yazda' && ctx.currentTime < hold - 27 + 8.5) { hold = 0; setTune(null); } },
    /** Радостта на порасналия: ту песен, ту зов. */
    radost: () => (joyN++ % 2 ? 'gord_zov' : 'gord_radost'),
    stop() { clearInterval(timer); timer = 0; on = false; tune = null; hold = 0; silence(0.3); others.clear(); },
    info: () => ({ on, mode, tune, loops: Object.keys(loop).filter((k) => loop[k].on) }),
  };
  function warm() { ['leti_skok', 'leti_mah', 'leti_mah2', 'leti_kaca', 'leti_lapa', 'leti_vyatar', 'leti_priberi', 'leti_izpravi', 'leti_svistene', 'leti_takt', 'gord_radost', 'gord_zov', 'gord_ree', 'gord_dah', 'leti_stulb', 'leti_reka', 'leti_pruski'].reduce((p, n) => p.then(() => bank.get(n, 0)), Promise.resolve()); }
}
