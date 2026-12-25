// Рецепти за ефекти, животни, околни звуци и фонови примки: чист DSP → Float32Array. Без външни проби.
import { SR, rngOf, hashStr, noise, pink, biquad, formants, normalize, mix, loopify, reverb, mtof, softLimit } from './dsp.js';
import { pluck, drum, bell, play, drone } from './instruments.js';
const TAU = Math.PI * 2;
const lerpPts = (p, x) => { if (typeof p === 'number') return p; const n = p.length - 1, q = Math.min(n - 1e-6, Math.max(0, x * n)), i = q | 0; return p[i] + (p[i + 1] - p[i]) * (q - i); };

class Snd {
  constructor(dur, rng) { this.b = new Float32Array(Math.ceil(dur * SR)); this.r = rng; }
  /** Обвивка: атака a, после експоненциално затихване dec или плавна дъга (dec=0). */
  env(i, n, a, dec) { const t = i / SR, e = (n - i) / SR; return Math.min(1, t / a) * (dec ? Math.exp(-Math.max(0, t - a) / dec) : 1) * Math.min(1, e / Math.min(0.03, n / SR / 3)); }
  tone({ t = 0, d = 0.3, f = 440, w = 'sin', a = 0.004, dec = 0, g = 1, fm, vib, am }) {
    const o = Math.floor(t * SR), n = Math.min(Math.floor(d * SR), this.b.length - o); let p = this.r() , q = 0;
    for (let i = 0; i < n; i++) {
      const x = i / n; let fr = lerpPts(f, x); if (vib) fr *= 1 + vib[1] * Math.sin((TAU * vib[0] * i) / SR);
      let m = 0; if (fm) { q += (fr * fm[0]) / SR; m = Math.sin(TAU * q) * lerpPts(fm[1], x) / TAU; }
      p += fr / SR; const h = p + m, k = h - Math.floor(h);
      let s = w === 'sin' ? Math.sin(TAU * h) : w === 'tri' ? 1 - 4 * Math.abs(k - 0.5) : w === 'saw' ? 2 * k - 1 : k < 0.5 ? 0.8 : -0.8;
      if (am) s *= 1 - am[1] * (0.5 + 0.5 * Math.sin((TAU * am[0] * i) / SR));
      this.b[o + i] += s * g * this.env(i, n, a, dec);
    }
    return this;
  }
  /** Филтриран шум с движеща се честота (SVF). */
  nz({ t = 0, d = 0.3, f = 1000, q = 1, type = 'bp', a = 0.004, dec = 0, g = 1, am }) {
    const o = Math.floor(t * SR), n = Math.min(Math.floor(d * SR), this.b.length - o); let z1 = 0, z2 = 0, k = 1 / q, G = 0;
    for (let i = 0; i < n; i++) {
      if (i % 32 === 0) G = Math.tan((Math.PI * Math.min(lerpPts(f, i / n), SR * 0.45)) / SR);
      const x = this.r() * 2 - 1, h = (x - (k + G) * z1 - z2) / (1 + G * (G + k)), b = G * h + z1, l = G * b + z2;
      z1 = G * h + b; z2 = G * b + l;
      let s = type === 'bp' ? b * k : type === 'lp' ? l : h;
      if (am) s *= 1 - am[1] * (0.5 + 0.5 * Math.sin((TAU * am[0] * i) / SR));
      this.b[o + i] += s * g * this.env(i, n, a, dec);
    }
    return this;
  }
  /** Глас на човек/звяр: грапав източник + форманти. */
  vox({ t = 0, d = 0.5, f = 120, form = [[600, 4, 1], [1100, 5, 0.7], [2500, 5, 0.4]], rough = 0.2, breath = 0.2, a = 0.03, dec = 0, g = 1, sub = 0, vib }) {
    const n = Math.floor(d * SR), s = new Float32Array(n); let p = 0, jit = 0, ps = 0;
    for (let i = 0; i < n; i++) {
      if (i % 60 === 0) jit += 0.35 * ((this.r() * 2 - 1) * rough - jit);
      let fr = lerpPts(f, i / n) * (1 + jit * 0.5); if (vib) fr *= 1 + vib[1] * Math.sin((TAU * vib[0] * i) / SR);
      p += fr / SR; ps += fr / 2 / SR; if (p > 1) p -= 1;
      s[i] = ((1 - p) ** 2 * 2 - 0.66) * (1 - sub * (0.5 + 0.5 * Math.sin(TAU * ps))) * (1 + jit) + (this.r() * 2 - 1) * breath;
      s[i] *= this.env(i, n, a, dec);
    }
    mix(this.b, formants(s, form, 0.06), t, g); return this;
  }
  add(b, t = 0, g = 1) { mix(this.b, b, t, g); return this; }
  drive(k) { const b = this.b; for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * k); return this; }
  eq(type, f, q, gd) { biquad(this.b, type, f, q, gd); return this; }
  verb(time = 1, gain = 0.25) { const L = Float32Array.from(this.b), R = new Float32Array(L.length); reverb(this.b, L, R, { time, gain, damp: 0.4, pre: 0.008 }); this.b = L; return this; }
}
const FA = [[800, 5, 1.2], [1250, 6, 0.8], [2700, 6, 0.45]], FE = [[520, 5, 1.1], [1800, 7, 0.7], [2600, 7, 0.4]], FO = [[450, 5, 1.2], [850, 6, 0.8], [2500, 7, 0.25]];
const beast = (k, br = 1) => [[300 * k, 2.5, 1.4], [700 * k, 3, 1], [1600 * k, 3, 0.5 * br], [3200 * k, 2, 0.25 * br]];

// име → [сила 0..1, продължителност, fn(s, r)]
const R = {
  // ---- интерфейс: дърво, кожа, метал ----
  click: [0.2, 0.08, (s, r) => s.tone({ d: 0.05, f: [r.range(880, 960), 620], dec: 0.012 }).nz({ d: 0.02, f: 2600, dec: 0.005, g: 0.6 })],
  hover: [0.07, 0.05, (s) => s.tone({ d: 0.04, f: 1250, dec: 0.009 })],
  open: [0.24, 0.3, (s) => s.nz({ d: 0.22, f: [500, 2300], q: 0.8, a: 0.05, dec: 0.08 }).tone({ t: 0.02, d: 0.15, f: [240, 330], dec: 0.05, g: 0.6 })],
  close: [0.22, 0.25, (s) => s.nz({ d: 0.18, f: [2000, 450], q: 0.8, a: 0.02, dec: 0.06 }).tone({ t: 0.07, d: 0.12, f: [240, 160], dec: 0.04, g: 0.7 })],
  page: [0.22, 0.35, (s) => s.nz({ d: 0.3, f: [1500, 4200, 2400], q: 0.7, a: 0.07, dec: 0.1, am: [31, 0.5] })],
  error: [0.26, 0.3, (s) => s.tone({ d: 0.12, f: [185, 170], w: 'tri', dec: 0.06 }).tone({ t: 0.11, d: 0.17, f: [139, 128], w: 'tri', dec: 0.08 })],
  equip: [0.34, 0.45, (s, r) => s.nz({ d: 0.12, f: [900, 2200], dec: 0.04, g: 0.8 }).add(bell(1700 + r() * 300, 0.35), 0.06, 0.45).add(drum('t'), 0.05, 0.4)],
  unequip: [0.28, 0.35, (s) => s.nz({ d: 0.2, f: [1900, 700], dec: 0.06 }).add(drum('t'), 0.1, 0.4)],
  coin: [0.3, 0.6, (s, r) => { for (let i = 0; i < 4; i++) s.add(bell(3300 + r() * 1500, 0.3), i * 0.055 + r() * 0.02, 0.5 - i * 0.07); }],
  loot: [0.32, 0.6, (s, r) => s.nz({ d: 0.15, f: [700, 1600], dec: 0.05, g: 0.7 }).add(bell(2600 + r() * 300, 0.4), 0.08, 0.4).add(pluck(81), 0.06, 0.4)],
  craft: [0.45, 1.1, (s, r) => { for (let i = 0; i < 3; i++) s.nz({ t: i * 0.28, d: 0.06, f: 2600, dec: 0.012, g: 0.9 }).add(bell(1150 + r() * 80, 0.6), i * 0.28, 0.8); }],
  build: [0.5, 0.75, (s, r) => { for (let i = 0; i < 3; i++) s.tone({ t: i * 0.17, d: 0.12, f: [r.range(210, 260), 130], dec: 0.035 }).nz({ t: i * 0.17, d: 0.05, f: 1500, dec: 0.012, g: 1.1 }); }],
  chat: [0.16, 0.2, (s) => s.tone({ d: 0.15, f: 740, dec: 0.045 })],
  whisper: [0.24, 0.45, (s) => s.add(pluck(76), 0, 0.7).add(pluck(81), 0.09, 0.7)],
  invite: [0.34, 0.9, (s) => s.add(pluck(69), 0, 0.8).add(pluck(74), 0.12, 0.8).add(pluck(76), 0.24, 0.9)],
  target: [0.16, 0.12, (s) => s.tone({ d: 0.09, f: [520, 690], w: 'tri', dec: 0.025 })],
  quest_accept: [0.42, 1.4, (s) => s.add(drum('D'), 0, 0.6).add(pluck(62), 0, 0.7).add(pluck(69), 0.13, 0.7).add(pluck(74), 0.26, 0.9).verb(1, 0.2)],
  quest_progress: [0.24, 0.5, (s) => s.add(pluck(74), 0, 0.7).add(pluck(77), 0.07, 0.6)],
  talent: [0.38, 1.2, (s) => s.add(pluck(69), 0, 0.7).add(pluck(76), 0.1, 0.8).add(bell(1318, 1), 0.2, 0.4).verb(1.1, 0.25)],
  // ---- фанфари с народни инструменти ----
  level: [0.62, 3.2, (s, r) => sting(s, r, [[0, 0, 0.16], [2, 0.16, 0.16], [4, 0.32, 0.24], [7, 0.56, 1.5]], 67, 'gaida', 1)],
  quest_complete: [0.5, 2.4, (s, r) => sting(s, r, [[4, 0, 0.14], [3, 0.14, 0.14], [4, 0.28, 0.2], [7, 0.48, 0.9]], 62, 'kaval', 0)],
  discover: [0.46, 3, (s, r) => { sting(s, r, [[0, 0, 0.4], [4, 0.4, 0.5], [3, 0.9, 1]], 57, 'horn', 0); s.add(play('choir', SR * 2.6, [{ t: 0.7, d: 1.4, m: 69, v: 0.6 }], r), 0, 0.5); }],
  boss_spawn: [0.8, 3.6, (s, r) => { s.add(drum('B'), 0, 1).add(drum('B'), 0.35, 1).add(drum('B'), 0.7, 1); s.add(play('horn', SR * 3.2, [{ t: 0.7, d: 1.1, m: 46, v: 1 }, { t: 1.75, d: 1.2, m: 45, v: 1 }], r), 0, 1).add(play('horn', SR * 3.2, [{ t: 0.7, d: 2.2, m: 39, v: 1 }], r), 0, 0.9).nz({ d: 1.4, f: [90, 400], type: 'lp', a: 0.7, dec: 0.3, g: 0.8 }).verb(2, 0.3); }],
  boss_win: [0.7, 4.4, (s, r) => { sting(s, r, [[0, 0, 0.18], [0, 0.2, 0.18], [4, 0.4, 0.3], [3, 0.7, 0.15], [4, 0.85, 0.15], [7, 1, 2]], 67, 'gaida', 1); s.add(play('choir', SR * 4, [{ t: 1, d: 2, m: 74, v: 0.8 }], r), 0, 0.6); }],
  death_self: [0.6, 3.6, (s, r) => { s.add(drum('B'), 0, 1); s.add(play('kaval', SR * 3.2, [{ t: 0.3, d: 0.6, m: 65, v: 0.9 }, { t: 0.9, d: 0.5, m: 63, v: 0.8 }, { t: 1.4, d: 1.5, m: 58, v: 0.8 }], r), 0, 0.9).add(play('men', SR * 3.2, [{ t: 0.2, d: 2.6, m: 46, v: 0.8 }], r), 0, 0.8).verb(2, 0.35); }],
  respawn: [0.45, 2.2, (s, r) => s.add(play('choir', SR * 2, [{ t: 0, d: 0.6, m: 65, v: 0.6 }, { t: 0.6, d: 1, m: 72, v: 0.8 }], r)).add(bell(1046, 1.6), 0.6, 0.4).verb(1.6, 0.3)],
  // ---- оръжия ----
  swing_sword: [0.36, 0.3, (s, r) => s.nz({ d: 0.24, f: [900, r.range(3200, 3900), 1200], q: 1.5, a: 0.07, dec: 0.05 })],
  swing_axe: [0.4, 0.36, (s, r) => s.nz({ d: 0.3, f: [400, r.range(1500, 1900), 500], q: 1.3, a: 0.1, dec: 0.06 })],
  swing_mace: [0.42, 0.38, (s, r) => s.nz({ d: 0.32, f: [250, r.range(950, 1200), 300], q: 1.1, a: 0.12, dec: 0.06 })],
  swing_dagger: [0.3, 0.2, (s, r) => s.nz({ d: 0.15, f: [1800, r.range(5000, 6000), 2600], q: 1.6, a: 0.035, dec: 0.03 })],
  swing_staff: [0.36, 0.34, (s, r) => s.nz({ d: 0.28, f: [350, r.range(1200, 1500), 450], q: 2, a: 0.09, dec: 0.06 })],
  swing_claw: [0.36, 0.25, (s, r) => { for (let i = 0; i < 3; i++) s.nz({ t: i * 0.025, d: 0.15, f: [1200, r.range(2400, 3600), 900], q: 2, a: 0.04, dec: 0.03 }); }],
  bow: [0.42, 0.4, (s, r) => s.tone({ d: 0.25, f: [r.range(190, 215), 150], w: 'tri', dec: 0.04 }).nz({ d: 0.03, f: 1800, dec: 0.008, g: 1.2 }).nz({ t: 0.02, d: 0.3, f: [3800, 1800], q: 1.5, a: 0.03, dec: 0.07, g: 0.6 })],
  arrow_hit: [0.42, 0.25, (s, r) => s.tone({ d: 0.12, f: [r.range(280, 340), 120], dec: 0.03 }).nz({ d: 0.05, f: 2200, dec: 0.012, g: 1.1 }).tone({ t: 0.01, d: 0.2, f: 95, vib: [34, 0.3], dec: 0.05, g: 0.4 })],
  hit_flesh: [0.55, 0.3, (s, r) => s.tone({ d: 0.18, f: [r.range(170, 210), 62], dec: 0.05 }).nz({ d: 0.1, f: [1500, 500], q: 0.8, dec: 0.022, g: 1.3 }).nz({ t: 0.012, d: 0.12, f: 380, q: 1.5, dec: 0.035, g: 0.8 })],
  hit_metal: [0.5, 0.6, (s, r) => s.nz({ d: 0.04, f: 3400, dec: 0.01, g: 1.4 }).add(bell(r.range(780, 930), 0.5), 0, 0.7).tone({ d: 0.12, f: [190, 80], dec: 0.04, g: 0.8 })],
  hit_bone: [0.48, 0.3, (s, r) => { for (let i = 0; i < 3; i++) s.tone({ t: i * r.range(0.018, 0.04), d: 0.07, f: [r.range(700, 1300), 500], w: 'tri', dec: 0.014, g: 1 - i * 0.25 }); s.nz({ d: 0.06, f: 2400, dec: 0.014 }); }],
  hit_wood: [0.52, 0.3, (s, r) => s.tone({ d: 0.12, f: [r.range(240, 290), 140], dec: 0.032 }).nz({ d: 0.07, f: 1300, q: 1.2, dec: 0.018, g: 1.3 })],
  hit_stone: [0.5, 0.35, (s, r) => s.nz({ d: 0.05, f: 3000, dec: 0.01, g: 1.4 }).tone({ d: 0.1, f: [r.range(420, 520), 300], w: 'tri', dec: 0.02 }).nz({ t: 0.02, d: 0.25, f: 1500, q: 0.7, dec: 0.05, g: 0.5, am: [46, 0.9] })],
  crit: [0.72, 0.55, (s, r) => s.tone({ d: 0.4, f: [230, 42], dec: 0.1, g: 1.2 }).nz({ d: 0.12, f: [3800, 700], q: 0.7, dec: 0.03, g: 1.6 }).add(bell(r.range(1250, 1400), 0.4), 0, 0.35).drive(1.5)],
  block: [0.55, 0.5, (s, r) => s.tone({ d: 0.15, f: [r.range(210, 240), 110], dec: 0.045 }).nz({ d: 0.06, f: 1900, dec: 0.016, g: 1.3 }).add(bell(r.range(540, 620), 0.45, 0.4), 0, 0.7)],
  dodge: [0.3, 0.3, (s) => s.nz({ d: 0.26, f: [600, 2100, 700], q: 0.9, a: 0.09, dec: 0.06 })],
  roll: [0.36, 0.55, (s) => s.nz({ d: 0.4, f: [400, 1100, 350], q: 0.8, a: 0.1, dec: 0.12 }).tone({ t: 0.24, d: 0.15, f: [120, 60], dec: 0.05, g: 0.7 }).nz({ t: 0.24, d: 0.2, f: 900, q: 0.6, dec: 0.05, g: 0.5 })],
  absorb: [0.36, 0.6, (s) => s.tone({ d: 0.5, f: [880, 660], fm: [2.01, [2, 0]], dec: 0.12 }).nz({ d: 0.2, f: 4200, q: 3, dec: 0.05, g: 0.5 })],
  arrow_fly: [0.24, 0.35, (s) => s.nz({ d: 0.3, f: [2600, 1200], q: 3, a: 0.1, dec: 0.08 })],
  // ---- магии: начало (cast_), изстрелване (rel_), попадение (hit_) по школа ----
  cast_physical: [0.24, 0.5, (s) => s.nz({ d: 0.45, f: [300, 900], q: 1, a: 0.25, dec: 0.1 })],
  cast_fire: [0.34, 1.5, (s) => s.nz({ d: 1.45, f: [250, 1100], q: 0.8, a: 0.9, dec: 0.4, am: [17, 0.4] }).nz({ d: 1.4, f: 3600, q: 1.5, a: 1, dec: 0.3, g: 0.35, am: [43, 0.95] })],
  cast_frost: [0.3, 1.5, (s, r) => { s.nz({ d: 1.4, f: [2200, 5200], q: 4, a: 0.9, dec: 0.4, g: 0.7 }); for (let i = 0; i < 9; i++) s.add(bell(2100 + r() * 2600, 0.5), r() * 1, 0.18 + i * 0.02); }],
  cast_holy: [0.34, 1.6, (s, r) => s.add(play('choir', SR * 1.5, [{ t: 0, d: 1.25, m: 69, v: 0.7 }], r), 0, 0.9).add(play('choir', SR * 1.5, [{ t: 0.1, d: 1.15, m: 76, v: 0.5 }], r), 0, 0.7)],
  cast_nature: [0.32, 1.5, (s, r) => { s.nz({ d: 1.4, f: [900, 2400], q: 1.2, a: 0.8, dec: 0.4, am: [9, 0.6] }); s.add(play('kaval', SR * 1.4, [{ t: 0.05, d: 0.35, m: 74, v: 0.5 }, { t: 0.4, d: 0.8, m: 77, v: 0.5 }], r), 0, 0.6); }],
  cast_shadow: [0.36, 1.5, (s) => s.vox({ d: 1.45, f: [65, 82, 60], form: FO, rough: 0.6, breath: 0.6, a: 0.7 }).tone({ d: 1.4, f: [110, 77], fm: [1.41, [0.5, 3]], a: 0.8, dec: 0.4, g: 0.5 })],
  cast_arcane: [0.3, 1.5, (s) => s.tone({ d: 1.4, f: [330, 660], fm: [1.5, [0.5, 3]], a: 0.9, dec: 0.3, vib: [7, 0.01] }).tone({ d: 1.4, f: [495, 992], a: 0.9, dec: 0.3, g: 0.5, vib: [6, 0.012] })],
  rel_physical: [0.4, 0.4, (s, r) => s.nz({ d: 0.3, f: [500, r.range(2000, 2500), 600], q: 1.1, a: 0.07, dec: 0.07 })],
  rel_fire: [0.5, 0.8, (s) => s.nz({ d: 0.7, f: [2600, 350], q: 0.7, a: 0.03, dec: 0.17 }).tone({ d: 0.35, f: [170, 60], dec: 0.1, g: 0.8 })],
  rel_frost: [0.42, 0.8, (s, r) => { s.nz({ d: 0.5, f: [6500, 2500], q: 2, a: 0.02, dec: 0.12 }); for (let i = 0; i < 5; i++) s.add(bell(2300 + r() * 2600, 0.5), i * 0.03, 0.3); }],
  rel_holy: [0.44, 1.1, (s) => s.add(bell(880, 1), 0, 0.6).add(bell(1318, 1), 0.04, 0.5).add(bell(1760, 0.9), 0.08, 0.4).nz({ d: 0.4, f: [1500, 5000], q: 1.2, a: 0.08, dec: 0.1, g: 0.35 })],
  rel_nature: [0.42, 0.7, (s, r) => { s.nz({ d: 0.5, f: [700, 2600, 1100], q: 1.1, a: 0.06, dec: 0.12, am: [23, 0.6] }); for (let i = 0; i < 4; i++) s.tone({ t: i * 0.05, d: 0.06, f: [r.range(500, 900), 1300], dec: 0.02, g: 0.35 }); }],
  rel_shadow: [0.46, 0.9, (s) => s.vox({ d: 0.8, f: [180, 60], form: FO, rough: 0.7, breath: 0.8, a: 0.03, dec: 0.25 }).nz({ d: 0.7, f: [1400, 200], q: 2, a: 0.04, dec: 0.2, g: 0.8 })],
  rel_arcane: [0.42, 0.7, (s) => s.tone({ d: 0.55, f: [1500, 380], fm: [2.4, [4, 0.3]], dec: 0.13 }).nz({ d: 0.3, f: [4500, 1500], q: 1.5, dec: 0.07, g: 0.6 })],
  hit_fire: [0.6, 0.9, (s) => s.tone({ d: 0.5, f: [150, 38], dec: 0.13, g: 1.2 }).nz({ d: 0.8, f: [3500, 260], q: 0.6, type: 'lp', dec: 0.15, g: 1.1 }).nz({ t: 0.05, d: 0.7, f: 3200, q: 1, dec: 0.2, g: 0.35, am: [37, 0.95] })],
  hit_frost: [0.52, 0.8, (s, r) => { s.nz({ d: 0.12, f: 4800, q: 0.7, dec: 0.025, g: 1.4 }).tone({ d: 0.15, f: [330, 110], dec: 0.04 }); for (let i = 0; i < 8; i++) s.add(bell(2600 + r() * 3400, 0.4), 0.01 + r() * 0.16, 0.28); }],
  hit_holy: [0.52, 1.2, (s) => s.add(bell(660, 1.1), 0, 0.8).add(bell(990, 1), 0, 0.5).tone({ d: 0.25, f: [200, 70], dec: 0.07, g: 0.9 }).nz({ d: 0.25, f: [5500, 2000], q: 0.8, dec: 0.06, g: 0.7 })],
  hit_nature: [0.52, 0.7, (s, r) => { s.tone({ d: 0.2, f: [180, 70], dec: 0.05 }).nz({ d: 0.35, f: [2800, 800], q: 0.8, dec: 0.07, g: 1, am: [28, 0.7] }); for (let i = 0; i < 3; i++) s.tone({ t: 0.02 + i * 0.05, d: 0.08, f: [r.range(300, 420), 760], dec: 0.02, g: 0.4 }); }],
  hit_shadow: [0.56, 1, (s) => s.tone({ d: 0.7, f: [120, 32], fm: [1.41, [4, 0]], dec: 0.18, g: 1.1 }).vox({ d: 0.6, f: [240, 70], form: FO, rough: 0.8, breath: 1, dec: 0.16, a: 0.01, g: 1 })],
  hit_arcane: [0.5, 0.7, (s) => s.tone({ d: 0.5, f: [950, 180], fm: [1.73, [6, 0.2]], dec: 0.1 }).tone({ d: 0.2, f: [170, 60], dec: 0.05, g: 0.9 }).nz({ d: 0.12, f: 4200, dec: 0.03, g: 0.7 })],
  thunder_strike: [0.75, 2, (s) => s.nz({ d: 0.12, f: [7000, 1500], q: 0.5, dec: 0.03, g: 1.8 }).nz({ d: 1.9, f: [700, 80], type: 'lp', q: 0.7, dec: 0.45, g: 1.9, am: [7, 0.5] }).tone({ d: 0.7, f: [110, 30], dec: 0.2, g: 1 }).drive(1.4)],
  heal: [0.4, 1.3, (s) => s.add(pluck(76), 0, 0.35).add(bell(1046, 1), 0, 0.45).add(bell(1318, 1), 0.09, 0.45).add(bell(1568, 1), 0.18, 0.45).nz({ d: 0.8, f: [1800, 5200], q: 1.5, a: 0.3, dec: 0.2, g: 0.15 })],
  buff: [0.34, 0.8, (s) => s.tone({ d: 0.6, f: [330, 660], a: 0.15, dec: 0.15, fm: [2, [1, 0]] }).add(bell(1320, 0.6), 0.15, 0.35)],
  debuff: [0.34, 0.8, (s) => s.tone({ d: 0.65, f: [420, 190], w: 'tri', a: 0.03, dec: 0.18, vib: [11, 0.03] }).nz({ d: 0.4, f: [1200, 300], q: 1.5, dec: 0.1, g: 0.6 })],
  stun: [0.46, 0.9, (s) => s.tone({ d: 0.25, f: [220, 70], dec: 0.06, g: 1.2 }).add(bell(1900, 0.7), 0.05, 0.3).add(bell(2130, 0.7), 0.18, 0.25).add(bell(1900, 0.6), 0.31, 0.2)],
  interrupt: [0.45, 0.4, (s) => s.tone({ d: 0.25, f: [700, 120], w: 'saw', dec: 0.05, g: 0.6 }).nz({ d: 0.12, f: 2500, dec: 0.03 })],
  telegraph: [0.4, 0.9, (s) => s.tone({ d: 0.8, f: [70, 130], w: 'tri', a: 0.5, dec: 0.2, am: [12, 0.5] }).nz({ d: 0.8, f: [200, 800], a: 0.55, dec: 0.12, g: 0.6 })],
  blink: [0.42, 0.6, (s) => s.nz({ d: 0.25, f: [900, 6500], q: 1.5, a: 0.14, dec: 0.05 }).tone({ t: 0.18, d: 0.35, f: [1400, 300], dec: 0.08, g: 0.6 })],
  charge: [0.5, 0.8, (s) => { s.nz({ d: 0.6, f: [400, 1700], a: 0.35, dec: 0.1, g: 0.8 }); for (let i = 0; i < 4; i++) s.tone({ t: i * 0.11, d: 0.12, f: [120, 55], dec: 0.035, g: 0.8 }); }],
  shout: [0.6, 0.95, (s) => s.vox({ d: 0.8, f: [165, 235, 215, 150], form: FE, rough: 0.35, breath: 0.35, a: 0.03 }).vox({ d: 0.8, f: [82, 118, 107, 75], form: FA, rough: 0.5, breath: 0.2, a: 0.03, g: 0.6 }).drive(1.3).verb(0.8, 0.25)],
  spin: [0.45, 0.85, (s) => { for (let i = 0; i < 3; i++) s.nz({ t: i * 0.2, d: 0.28, f: [600, 2600, 700], q: 1.2, a: 0.09, dec: 0.06 }); }],
  slam: [0.75, 1, (s) => s.tone({ d: 0.7, f: [140, 32], dec: 0.17, g: 1.3 }).nz({ d: 0.5, f: [1500, 200], type: 'lp', dec: 0.09, g: 1.4 }).nz({ t: 0.06, d: 0.8, f: 900, q: 0.6, dec: 0.17, g: 0.5, am: [33, 0.8] }).drive(1.4)],
  summon: [0.5, 1.6, (s, r) => s.add(drone(SR * 1.5, 38, 0, 1.1, r, 'throat'), 0, 1).nz({ d: 1.4, f: [200, 1500, 300], q: 2, a: 0.7, dec: 0.3 })],
  // ---- събиране, строеж, предмети ----
  chop: [0.55, 0.4, (s, r) => s.tone({ d: 0.13, f: [r.range(290, 350), 150], dec: 0.03 }).nz({ d: 0.05, f: 2300, dec: 0.012, g: 1.5 }).nz({ t: 0.03, d: 0.25, f: 1100, q: 1, dec: 0.045, g: 0.5, am: [51, 0.9] })],
  chop_soft: [0.52, 0.45, (s, r) => s.tone({ d: 0.16, f: [r.range(210, 250), 120], dec: 0.042 }).nz({ d: 0.06, f: 1500, dec: 0.016, g: 1.4 }).nz({ t: 0.03, d: 0.3, f: [2600, 1500], q: 0.8, dec: 0.06, g: 0.3, am: [37, 0.8] })],
  chop_dry: [0.52, 0.4, (s, r) => { s.tone({ d: 0.09, f: [r.range(430, 520), 260], w: 'tri', dec: 0.02 }).nz({ d: 0.04, f: 3000, dec: 0.009, g: 1.6 }); for (let i = 0; i < 4; i++) s.nz({ t: 0.03 + r() * 0.16, d: 0.04, f: r.range(1500, 3500), q: 2, dec: 0.008, g: 0.8 }); }],
  snap: [0.42, 0.3, (s, r) => { s.nz({ d: 0.03, f: 2600, dec: 0.007, g: 1.5 }).tone({ d: 0.05, f: [900, 480], w: 'tri', dec: 0.012 }); for (let i = 0; i < 3; i++) s.nz({ t: 0.03 + i * 0.03 + r() * 0.02, d: 0.03, f: r.range(1800, 3600), q: 1.5, dec: 0.006, g: 0.7 }); }],
  mine_ore: [0.5, 0.8, (s, r) => { const f = r.range(1250, 1500); s.nz({ d: 0.03, f: 3800, dec: 0.007, g: 1.4 }).add(bell(f, 0.7), 0, 0.8).add(bell(f * 1.51, 0.5), 0.004, 0.35).tone({ d: 0.1, f: [360, 210], dec: 0.026, g: 0.9 }); for (let i = 0; i < 3; i++) s.nz({ t: 0.07 + r() * 0.2, d: 0.03, f: r.range(1800, 3600), q: 2, dec: 0.007, g: 0.3 }); }],
  mine_glass: [0.46, 0.8, (s, r) => { s.nz({ d: 0.04, f: 4600, dec: 0.01, g: 1.2 }).tone({ d: 0.1, f: [300, 160], dec: 0.025, g: 0.8 }); for (let i = 0; i < 6; i++) s.add(bell(r.range(2400, 4600), 0.4), i ? 0.02 + r() * 0.22 : 0, 0.42 - i * 0.05); }],
  tree_fall: [0.7, 2.5, (s, r) => { for (let i = 0; i < 14; i++) s.nz({ t: 0.08 + i * 0.07 * (1.3 - i * 0.05), d: 0.06, f: r.range(700, 2300), q: 2, dec: 0.012, g: 0.4 + i * 0.05 }); s.nz({ t: 0.6, d: 1.1, f: [2600, 900], a: 0.7, dec: 0.2, g: 0.7, am: [19, 0.5] }).tone({ t: 1.35, d: 0.6, f: [110, 36], dec: 0.14, g: 1.3 }).nz({ t: 1.35, d: 1, f: [1800, 300], type: 'lp', dec: 0.2, g: 1 }); }],
  mine: [0.5, 0.6, (s, r) => s.nz({ d: 0.03, f: 4200, dec: 0.007, g: 1.5 }).add(bell(r.range(1900, 2300), 0.45), 0, 0.7).tone({ d: 0.09, f: [420, 260], dec: 0.02 }).nz({ t: 0.05, d: 0.35, f: 2100, q: 0.8, dec: 0.08, g: 0.3, am: [41, 0.95] })],
  rock_break: [0.7, 1.3, (s, r) => { s.tone({ d: 0.4, f: [130, 45], dec: 0.1, g: 1.1 }); for (let i = 0; i < 12; i++) s.nz({ t: r() * 0.6, d: 0.12, f: r.range(500, 3000), q: 1.2, dec: 0.03, g: r.range(0.4, 1) }); }],
  pick: [0.36, 0.4, (s, r) => { for (let i = 0; i < 4; i++) s.nz({ t: i * 0.05 + r() * 0.02, d: 0.09, f: r.range(1800, 4200), q: 1, dec: 0.025, g: 0.8 }); s.tone({ t: 0.16, d: 0.06, f: [420, 700], dec: 0.02, g: 0.5 }); }],
  splash: [0.5, 1, (s, r) => { s.nz({ d: 0.8, f: [2600, 700], q: 0.6, a: 0.01, dec: 0.15 }).tone({ d: 0.2, f: [220, 80], dec: 0.05, g: 0.6 }); for (let i = 0; i < 9; i++) s.tone({ t: 0.1 + r() * 0.6, d: 0.06, f: [r.range(500, 900), r.range(1100, 1800)], dec: 0.017, g: 0.3 }); }],
  swim: [0.28, 0.7, (s, r) => { s.nz({ d: 0.6, f: [500, 1400, 600], q: 0.8, a: 0.2, dec: 0.13 }); for (let i = 0; i < 4; i++) s.tone({ t: 0.15 + r() * 0.3, d: 0.05, f: [450, 900], dec: 0.015, g: 0.25 }); }],
  // ---- вода и гмуркане ----
  dive_in: [0.5, 1.4, (s, r) => { s.nz({ d: 0.5, f: [2400, 350], q: 0.6, a: 0.01, dec: 0.12 }).tone({ d: 0.35, f: [170, 55], dec: 0.09, g: 0.8 }).nz({ t: 0.12, d: 1.1, f: [420, 160], type: 'lp', a: 0.1, dec: 0.35, g: 0.9 }); for (let i = 0; i < 16; i++) { const f = r.range(260, 720); s.tone({ t: 0.12 + r() ** 1.5 * 1, d: 0.08, f: [f, f * r.range(1.4, 2)], a: 0.006, dec: 0.022, g: r.range(0.12, 0.3) }); } }],
  surface: [0.44, 1.1, (s, r) => { s.nz({ d: 0.55, f: [500, 2600, 1300], q: 0.6, a: 0.06, dec: 0.14 }); for (let i = 0; i < 10; i++) s.tone({ t: 0.18 + r() * 0.65, d: 0.05, f: [r.range(700, 1300), r.range(1500, 2300)], dec: 0.013, g: 0.22 }); s.nz({ t: 0.3, d: 0.45, f: [900, 1900, 1200], q: 1.4, a: 0.16, dec: 0.12, g: 0.4 }); }],
  bubbles: [0.24, 1.3, (s, r) => { let t = 0; for (let i = 0; i < 9 && t < 1.1; i++) { const f = r.range(320, 620) * (1 + i * 0.06); s.tone({ t, d: 0.1, f: [f, f * r.range(1.35, 1.9)], a: 0.008, dec: 0.026, g: r.range(0.4, 1) }); t += r.range(0.045, 0.17); } }],
  swim_under: [0.24, 0.9, (s, r) => { s.nz({ d: 0.8, f: [180, r.range(480, 620), 200], type: 'lp', q: 0.8, a: 0.28, dec: 0.18 }); for (let i = 0; i < 3; i++) { const f = r.range(350, 600); s.tone({ t: 0.3 + r() * 0.35, d: 0.07, f: [f, f * 1.6], a: 0.006, dec: 0.02, g: 0.16 }); } }],
  // ---- бой отдалеч и париране ----
  parry: [0.52, 0.8, (s, r) => { const f = r.range(1650, 1900); s.nz({ d: 0.03, f: 4200, dec: 0.007, g: 1.3 }).add(bell(f, 0.65), 0, 0.75).add(bell(f * 1.34, 0.5), 0.006, 0.4).nz({ t: 0.03, d: 0.26, f: [3200, 5600], q: 3, a: 0.02, dec: 0.07, g: 0.5, am: [90, 0.5] }).tone({ d: 0.09, f: [260, 130], dec: 0.025, g: 0.6 }); }],
  staff_shot: [0.38, 0.5, (s, r) => s.tone({ d: 0.35, f: [r.range(560, 640), 1150, 420], fm: [1.5, [2, 0.2]], a: 0.02, dec: 0.09 }).nz({ d: 0.35, f: [700, 3000, 900], q: 1.5, a: 0.05, dec: 0.07, g: 0.8 }).tone({ d: 0.12, f: [190, 90], dec: 0.035, g: 0.5 })],
  staff_hit: [0.44, 0.5, (s, r) => s.tone({ d: 0.3, f: [r.range(820, 960), 240], fm: [1.5, [3, 0]], dec: 0.06, g: 0.8 }).tone({ d: 0.15, f: [170, 65], dec: 0.045, g: 0.9 }).nz({ d: 0.1, f: [3200, 900], q: 0.8, dec: 0.024, g: 0.9 }).add(bell(1760 + r() * 200, 0.4), 0.01, 0.2)],
  // ---- плячка, чанти, търговия ----
  loot_open: [0.34, 0.6, (s, r) => s.nz({ d: 0.16, f: [500, 1500], q: 0.8, a: 0.03, dec: 0.045 }).nz({ t: 0.13, d: 0.2, f: [1300, 2500], q: 0.9, a: 0.03, dec: 0.05, g: 0.6 }).add(bell(2100 + r() * 300, 0.3), 0.2, 0.22).add(bell(2700 + r() * 300, 0.3), 0.26, 0.16)],
  loot_take: [0.3, 0.35, (s, r) => s.nz({ d: 0.12, f: [800, 1900], q: 0.9, a: 0.015, dec: 0.035 }).tone({ t: 0.05, d: 0.1, f: [r.range(230, 270), 170], dec: 0.028, g: 0.7 }).add(pluck(79), 0.05, 0.25)],
  bag_on: [0.36, 0.7, (s, r) => s.nz({ d: 0.22, f: [450, 1400, 700], q: 0.8, a: 0.05, dec: 0.07 }).tone({ t: 0.16, d: 0.14, f: [170, 90], dec: 0.04, g: 0.9 }).nz({ t: 0.3, d: 0.05, f: 2100, dec: 0.012, g: 0.8 }).add(bell(1500 + r() * 200, 0.3, 0.4), 0.31, 0.35)],
  bag_off: [0.32, 0.55, (s) => s.nz({ d: 0.05, f: 2100, dec: 0.012, g: 0.7 }).add(bell(1450, 0.25, 0.4), 0, 0.25).nz({ t: 0.08, d: 0.3, f: [1300, 480], q: 0.8, a: 0.04, dec: 0.08 })],
  trade_open: [0.34, 0.9, (s) => s.nz({ d: 0.2, f: [600, 1600], q: 0.8, a: 0.05, dec: 0.06, g: 0.7 }).add(pluck(69), 0.06, 0.6).add(pluck(76), 0.18, 0.7)],
  trade_put: [0.3, 0.3, (s, r) => s.tone({ d: 0.12, f: [r.range(220, 250), 130], dec: 0.032 }).nz({ d: 0.06, f: 1200, dec: 0.016, g: 0.8 }).nz({ t: 0.03, d: 0.12, f: [1700, 900], dec: 0.03, g: 0.3 })],
  trade_ok: [0.32, 0.6, (s) => s.tone({ d: 0.09, f: [250, 150], dec: 0.024, g: 0.7 }).add(pluck(74), 0.01, 0.6).add(pluck(78), 0.08, 0.55)],
  trade_done: [0.42, 1.4, (s, r) => { s.add(clapHand(r), 0, 0.8).add(pluck(69), 0.12, 0.6).add(pluck(73), 0.22, 0.6).add(pluck(76), 0.32, 0.8); for (let i = 0; i < 5; i++) s.add(bell(3100 + r() * 1500, 0.3), 0.34 + i * 0.05, 0.32 - i * 0.04); s.verb(0.8, 0.15); }],
  trade_cancel: [0.28, 0.6, (s) => s.add(pluck(69), 0, 0.6).add(pluck(64), 0.12, 0.6).nz({ t: 0.06, d: 0.2, f: [1500, 500], q: 0.8, a: 0.03, dec: 0.05, g: 0.5 })],
  horo_blessing: [0.56, 3.2, (s, r) => { sting(s, r, [[4, 0, 0.11], [5, 0.113, 0.11], [6, 0.227, 0.11], [7, 0.34, 0.34], [9, 0.68, 0.11], [8, 0.79, 0.11], [7, 0.91, 1.3]], 62, 'gaida', 0); for (let i = 0; i < 7; i++) s.add(bell([1174, 1480, 1760, 2349][i % 4], 1), 0.95 + i * 0.1, 0.22 - i * 0.02); s.nz({ t: 0.6, d: 1.3, f: [1200, 5200], q: 1.2, a: 0.6, dec: 0.25, g: 0.14 }); }],
  door_open: [0.42, 0.9, (s, r) => s.vox({ d: 0.55, f: [90, 160, 120, 190], form: [[900, 8, 1], [1700, 9, 0.8], [2900, 9, 0.4]], rough: 0.8, breath: 0, a: 0.05 }).tone({ t: 0.02, d: 0.08, f: [260, 150], dec: 0.02, g: 0.8 }).nz({ t: 0.02, d: 0.04, f: 1700, dec: 0.01, g: 0.7 })],
  door_close: [0.52, 0.5, (s) => s.tone({ t: 0.05, d: 0.25, f: [170, 75], dec: 0.06, g: 1.1 }).nz({ t: 0.05, d: 0.08, f: 1200, dec: 0.02, g: 1.2 }).add(bell(900, 0.25, 0.5), 0.09, 0.3)],
  chest_open: [0.42, 0.7, (s) => s.add(bell(1400, 0.25, 0.4), 0, 0.5).vox({ t: 0.05, d: 0.45, f: [120, 210], form: [[800, 8, 1], [1900, 9, 0.7]], rough: 0.7, breath: 0, a: 0.04, g: 0.8 }).nz({ d: 0.05, f: 1500, dec: 0.012 })],
  destroy: [0.65, 1.2, (s, r) => { for (let i = 0; i < 9; i++) s.tone({ t: r() * 0.5, d: 0.12, f: [r.range(160, 420), 100], dec: 0.03, g: 0.7 }).nz({ t: r() * 0.55, d: 0.1, f: r.range(700, 2500), dec: 0.025, g: 0.9 }); }],
  eat: [0.36, 0.8, (s, r) => { for (let i = 0; i < 4; i++) s.nz({ t: i * 0.17, d: 0.1, f: r.range(900, 2400), q: 1.3, dec: 0.025, g: 1, am: [70, 0.7] }); }],
  drink: [0.36, 0.9, (s, r) => { for (let i = 0; i < 4; i++) s.tone({ t: i * 0.19, d: 0.13, f: [r.range(180, 230), r.range(420, 520)], a: 0.02, dec: 0.04 }).nz({ t: i * 0.19, d: 0.08, f: 700, q: 2, dec: 0.02, g: 0.4 }); }],
  jump: [0.24, 0.25, (s) => s.nz({ d: 0.2, f: [500, 1300], q: 0.8, a: 0.03, dec: 0.05 })],
  land: [0.4, 0.3, (s) => s.tone({ d: 0.18, f: [120, 52], dec: 0.045 }).nz({ d: 0.15, f: 800, q: 0.6, dec: 0.035, g: 0.8 })],
  step_grass: [0.2, 0.2, (s, r) => s.nz({ d: 0.15, f: [r.range(1500, 2300), 900], q: 0.7, a: 0.018, dec: 0.032 }).tone({ d: 0.08, f: [95, 58], dec: 0.02, g: 0.35 })],
  step_stone: [0.24, 0.16, (s, r) => s.nz({ d: 0.05, f: r.range(1900, 2600), q: 1, dec: 0.012 }).tone({ d: 0.08, f: [r.range(170, 200), 100], dec: 0.018, g: 0.7 })],
  step_wood: [0.27, 0.2, (s, r) => s.tone({ d: 0.12, f: [r.range(150, 190), 95], dec: 0.03 }).nz({ d: 0.05, f: 1000, dec: 0.013, g: 0.7 })],
  step_snow: [0.22, 0.26, (s, r) => s.nz({ d: 0.2, f: [r.range(2400, 3200), 1600], q: 1.2, a: 0.03, dec: 0.05, am: [85, 0.8] })],
  step_sand: [0.18, 0.22, (s, r) => s.nz({ d: 0.17, f: [r.range(1100, 1600), 600], q: 0.6, a: 0.03, dec: 0.04 })],
  step_water: [0.3, 0.35, (s, r) => { s.nz({ d: 0.28, f: [1800, 700], q: 0.7, a: 0.015, dec: 0.06 }); for (let i = 0; i < 3; i++) s.tone({ t: 0.04 + r() * 0.15, d: 0.05, f: [r.range(500, 800), 1300], dec: 0.014, g: 0.35 }); }],
  hoof: [0.36, 0.16, (s, r) => s.tone({ d: 0.1, f: [r.range(200, 250), 95], dec: 0.024 }).nz({ d: 0.05, f: 1300, q: 1.2, dec: 0.012, g: 0.8 })],
  // ---- хора ----
  hurt_m: [0.42, 0.4, (s, r) => s.vox({ d: 0.3, f: [r.range(170, 200), r.range(110, 130)], form: r.chance(0.5) ? FA : FE, rough: 0.35, breath: 0.4, a: 0.012, dec: 0.12 })],
  hurt_f: [0.4, 0.38, (s, r) => s.vox({ d: 0.28, f: [r.range(330, 390), r.range(230, 260)], form: r.chance(0.5) ? FA : FE, rough: 0.25, breath: 0.4, a: 0.012, dec: 0.11 })],
  effort_m: [0.34, 0.3, (s, r) => s.vox({ d: 0.22, f: [r.range(130, 160), r.range(165, 190), 120], form: r.pick([FA, FE, FO]), rough: 0.4, breath: 0.5, a: 0.015, dec: 0.09 })],
  effort_f: [0.32, 0.28, (s, r) => s.vox({ d: 0.2, f: [r.range(260, 300), r.range(320, 370), 250], form: r.pick([FA, FE]), rough: 0.25, breath: 0.5, a: 0.015, dec: 0.08 })],
  death_m: [0.5, 1.3, (s) => s.vox({ d: 1.1, f: [190, 165, 120, 78], form: FA, rough: 0.5, breath: 0.4, a: 0.02, dec: 0.4 }).tone({ t: 0.85, d: 0.3, f: [110, 50], dec: 0.07, g: 0.6 })],
  death_f: [0.46, 1.3, (s) => s.vox({ d: 1, f: [390, 340, 260, 180], form: FA, rough: 0.35, breath: 0.4, a: 0.02, dec: 0.35 }).tone({ t: 0.85, d: 0.3, f: [110, 50], dec: 0.07, g: 0.5 })],
  cheer: [0.45, 1.3, (s, r) => { for (let i = 0; i < 4; i++) s.vox({ t: r() * 0.12, d: 1, f: [r.range(150, 330), r.range(260, 420), r.range(180, 300)], form: FA, rough: 0.2, breath: 0.25, a: 0.06, dec: 0.45, g: 0.5 }); s.verb(0.8, 0.2); }],
  whistle_horse: [0.3, 0.8, (s) => { s.tone({ d: 0.2, f: [1500, 2350], a: 0.02, dec: 0.16 }).tone({ t: 0.24, d: 0.42, f: [2500, 2050, 1450], a: 0.02, dec: 0.3, vib: [9, 0.012] }).nz({ d: 0.6, f: 2300, q: 3, a: 0.02, dec: 0.3, g: 0.12 }); s.verb(0.6, 0.18); }],
  whistle_dance: [0.4, 1.8, (s, r) => { [[0, 'D'], [0.25, 't'], [0.5, 'D'], [0.88, 'D'], [1.13, 't'], [1.38, 'D']].forEach(([t, c]) => s.add(drum(c), t, c === 'D' ? 0.7 : 0.4)); s.vox({ t: 0.5, d: 0.3, f: [420, 760], form: FE, rough: 0.1, breath: 0.2, g: 0.6 }); }],
  // ---- околни единични ----
  bird1: [0.2, 1, (s, r) => { const f = r.range(3200, 4300); for (let i = 0; i < 3 + r() * 4; i++) s.tone({ t: i * 0.13, d: 0.09, f: [f, f * 1.25, f * 0.9], a: 0.015, dec: 0.05, g: 0.8 }); }],
  bird2: [0.18, 1.3, (s, r) => { const f = r.range(2500, 3300); s.tone({ d: 0.35, f: [f, f * 1.1], a: 0.05 }).tone({ t: 0.42, d: 0.5, f: [f * 1.3, f * 1.15], a: 0.03, vib: [28, 0.06] }); }],
  bird3: [0.18, 1.4, (s, r) => { const f = r.range(4000, 5200); for (let i = 0; i < 14; i++) s.tone({ t: i * 0.075, d: 0.05, f: [f * (i % 2 ? 1 : 1.16), f * 0.92], a: 0.008, dec: 0.02, g: 0.4 + i * 0.03 }); }],
  nightingale: [0.22, 2.6, (s, r) => { let t = 0; for (let p = 0; p < 4; p++) { const f = r.range(1900, 3900), k = 3 + Math.floor(r() * 6), st = r.range(0.06, 0.14); for (let i = 0; i < k && t < 2.4; i++, t += st) s.tone({ t, d: st * 0.8, f: [f, f * r.range(0.8, 1.35)], a: 0.01, dec: st * 0.5, g: 0.8 }); t += 0.13; } }],
  cuckoo: [0.2, 2.4, (s) => { for (let i = 0; i < 2; i++) s.tone({ t: i * 1.15, d: 0.22, f: [680, 665], a: 0.03, dec: 0.15, fm: [2, 0.15] }).tone({ t: i * 1.15 + 0.36, d: 0.34, f: [545, 530], a: 0.03, dec: 0.2, fm: [2, 0.15] }); s.verb(1.4, 0.25); }],
  owl: [0.24, 2.4, (s) => { s.tone({ d: 0.45, f: [360, 385, 350], a: 0.1, dec: 0.3 }); [0.95, 1.1, 1.25].forEach((t) => s.tone({ t, d: 0.13, f: 350, a: 0.03, dec: 0.08, g: 0.7 })); s.tone({ t: 1.42, d: 0.7, f: [370, 395, 340], a: 0.1, dec: 0.35, vib: [11, 0.015] }).verb(1.8, 0.35); }],
  wolf_howl: [0.3, 4, (s, r) => { const f = r.range(290, 350); s.vox({ d: 3, f: [f * 0.7, f * 1.2, f * 1.32, f * 1.3, f * 1.22, f * 0.85], form: [[500, 3, 1.2], [1000, 4, 0.5]], rough: 0.05, breath: 0.08, a: 0.3, vib: [5, 0.008] }).verb(2.4, 0.4); }],
  frog: [0.16, 1.2, (s, r) => { const f = r.range(420, 620); for (let i = 0; i < 3; i++) s.tone({ t: i * 0.32, d: 0.22, f: [f, f * 1.15], w: 'tri', a: 0.02, am: [34, 0.95] }); }],
  seagull: [0.22, 2, (s, r) => { const f = r.range(900, 1100); for (let i = 0; i < 4; i++) s.vox({ t: i * 0.42, d: i ? 0.3 : 0.4, f: [f, f * 1.55, f * 1.1], form: [[1500, 3, 1], [2900, 4, 0.8]], rough: 0.15, breath: 0.1, a: 0.04, g: 1 - i * 0.18 }); s.verb(1, 0.2); }],
  eagle: [0.24, 2.2, (s, r) => { for (let i = 0; i < 2; i++) s.tone({ t: i * 0.8, d: 0.7, f: [2500, 3000, 2100], w: 'tri', a: 0.04, vib: [23, 0.03], dec: 0.35 }).nz({ t: i * 0.8, d: 0.6, f: 2900, q: 4, dec: 0.3, g: 0.25 }); s.verb(2.2, 0.4); }],
  crow: [0.24, 1.5, (s, r) => { for (let i = 0; i < 3; i++) s.vox({ t: i * 0.42, d: 0.27, f: [r.range(480, 540), 430], form: [[1100, 3, 1.2], [1900, 4, 0.9]], rough: 0.9, breath: 0.4, a: 0.02 }); }],
  hlopki: [0.24, 4.5, (s, r) => { // стадо: хлопки и чанове
    const B = Array.from({ length: 6 }, () => r.range(420, 1500)); for (let i = 0; i < 26; i++) { const f = r.pick(B); s.add(bell(f, 0.8, f < 800 ? 0.5 : 0.2), r() * 3.6, r.range(0.12, 0.6)); } s.verb(1.4, 0.25); }],
  sheep: [0.24, 1.2, (s, r) => { const f = r.range(230, 380); s.vox({ d: r.range(0.6, 0.95), f: [f, f * 1.1, f * 0.92], form: FE, rough: 0.2, breath: 0.12, vib: [r.range(9, 12), 0.09], a: 0.05 }).verb(1, 0.15); }],
  dog: [0.26, 1.1, (s, r) => { const f = r.range(230, 340); for (let i = 0; i < 2 + r() * 2; i++) s.vox({ t: i * 0.3, d: 0.16, f: [f * 0.8, f * 1.4, f * 0.7], form: [[700, 3, 1.2], [1400, 4, 0.8]], rough: 0.5, breath: 0.4, a: 0.012 }); s.verb(0.8, 0.15); }],
  rooster: [0.24, 2, (s) => s.vox({ d: 0.18, f: [500, 680], form: FE, rough: 0.2, breath: 0.1 }).vox({ t: 0.25, d: 0.2, f: [620, 780], form: FE, rough: 0.2, breath: 0.1 }).vox({ t: 0.5, d: 0.95, f: [760, 980, 900, 520], form: FA, rough: 0.3, breath: 0.15, dec: 0.6 }).verb(1, 0.2)],
  anvil: [0.26, 2.6, (s, r) => { let t = 0; for (let i = 0; i < 5; i++) { s.add(bell(1480 + (i % 2) * 40, 0.8), t, i % 2 ? 0.35 : 0.8).nz({ t, d: 0.03, f: 3500, dec: 0.007, g: 0.6 }); t += i % 2 ? 0.52 : 0.2; } s.verb(0.9, 0.2); }],
  horse: [0.34, 1.7, (s, r) => s.vox({ d: 1.4, f: [650, 980, 840, 560, 330], form: [[1000, 3, 1.1], [2100, 4, 0.8]], rough: 0.35, breath: 0.2, vib: [12, 0.1], a: 0.06, dec: 0.8 }).nz({ t: 1.2, d: 0.4, f: 900, q: 0.8, am: [25, 0.9], dec: 0.15, g: 0.5 })],
  woodpecker: [0.18, 1.2, (s, r) => { for (let i = 0; i < 13; i++) s.tone({ t: i * 0.055, d: 0.04, f: [900, 620], w: 'tri', dec: 0.009, g: 1 - i * 0.04 }); s.verb(1.2, 0.3); }],
  thunder: [0.5, 5, (s) => s.nz({ d: 4.8, f: [380, 70], type: 'lp', q: 0.6, a: 0.15, dec: 1.3, am: [2.3, 0.7] }).nz({ t: 0.1, d: 1.2, f: [900, 200], dec: 0.25, g: 0.5, am: [9, 0.6] })],
  drip: [0.14, 0.6, (s, r) => { const f = r.range(700, 1300); s.tone({ d: 0.09, f: [f, f * 1.7], dec: 0.02 }).verb(1.4, 0.5); }],
  kaval_far: [0.2, 6.5, (s, r) => { const S = [0, 3, 5, 7, 10, 12]; let t = 0, k = 3; const n = []; while (t < 4.6) { const d = r.range(0.25, 1.1); n.push({ t, d, m: 64 + S[k], v: 0.9, gr: r.chance(0.4) ? [64 + S[Math.min(5, k + 1)]] : null }); t += d; k = Math.max(0, Math.min(5, k + r.pick([-1, -1, 1, 2]))); } n.push({ t, d: 1, m: 64, v: 0.8 }); s.add(play('kaval', SR * 6, n, r)).eq('lp', 2200, 0.7).verb(2.4, 0.5); }],
  breath_cold: [0.1, 0.9, (s) => s.nz({ d: 0.8, f: [900, 1500, 800], q: 1.2, a: 0.3, dec: 0.2 })],
};

// ---- същества: форма → [агресия, болка, смърт] чрез параметри на глас ----
const CRE = { // f, форм.мащаб, грапавост, шум, сила, продължителност, вибрато
  boar: [95, 1.1, 0.9, 0.5, 0.5, 0.5], deer: [320, 1.3, 0.2, 0.3, 0.34, 0.5], stag: [140, 0.9, 0.5, 0.3, 0.5, 1.1], wolf: [120, 1.2, 0.8, 0.5, 0.5, 0.7], bear: [62, 0.75, 0.8, 0.4, 0.65, 1.2],
  spider: [900, 2.4, 0.9, 2.5, 0.36, 0.5], humanoid: [150, 1.4, 0.4, 0.35, 0.44, 0.45], skeleton: [130, 1.8, 1, 1.4, 0.4, 0.5], troll: [58, 0.8, 0.7, 0.3, 0.65, 1.1], golem: [38, 0.5, 1, 0.8, 0.65, 1.1],
  wraith: [260, 1.1, 0.3, 1.5, 0.46, 1.3], drake: [85, 1, 0.9, 0.8, 0.65, 1.2], slime: [70, 0.7, 0.5, 0.2, 0.36, 0.4], treant: [48, 0.65, 1, 0.5, 0.6, 1.2], crab: [700, 2, 1, 1.5, 0.3, 0.3], horse: [500, 1.3, 0.35, 0.2, 0.4, 1],
  eagle: [1500, 2, 0.3, 0.3, 0.32, 0.7], lamya: [55, 0.8, 0.9, 0.7, 0.8, 1.9], zmey: [46, 0.7, 0.9, 0.7, 0.85, 2.2], karakondzhul: [105, 1, 1, 0.6, 0.62, 1], samodiva: [440, 1.5, 0.05, 0.3, 0.4, 1.2],
};
export const SHAPES = Object.keys(CRE);
for (const [k, [f, fm, ro, br, g, d]] of Object.entries(CRE)) {
  const F = beast(fm, br), big = f < 70, extra = (s, r, m) => {
    if (k === 'skeleton') for (let i = 0; i < 6; i++) s.tone({ t: r() * d * m * 0.6, d: 0.06, f: [r.range(700, 1500), 600], w: 'tri', dec: 0.012, g: 0.35 });
    if (k === 'crab' || k === 'spider') for (let i = 0; i < 7; i++) s.nz({ t: i * 0.045 + r() * 0.02, d: 0.04, f: r.range(2500, 5000), q: 3, dec: 0.007, g: 1 });
    if (k === 'slime') for (let i = 0; i < 4; i++) s.tone({ t: i * 0.06, d: 0.12, f: [140 + r() * 90, 330 + r() * 160], dec: 0.035, g: 0.5 });
    if (k === 'treant' || k === 'golem') s.nz({ d: d * m, f: k === 'golem' ? 400 : 1300, q: 1.5, am: [21, 0.95], a: 0.1, g: 0.7 });
    if (k === 'samodiva' || k === 'wraith') s.verb(1.4, 0.4);
    if (big) s.nz({ d: d * m, f: [120, 420, 100], type: 'lp', a: d * m * 0.3, g: 0.5 }).drive(1.5).verb(1.2, 0.2);
  };
  R[k + '_aggro'] = [g, d * 1.1 + (big || k === 'wraith' || k === 'samodiva' ? 0.8 : 0.1), (s, r) => { const x = f * r.range(0.93, 1.08); s.vox({ d, f: k === 'samodiva' ? [x, x * 1.5, x * 1.33, x * 1.78, x * 1.2] : k === 'wolf' ? [x * 0.8, x * 1.1, x, x * 1.3, x * 0.8] : [x * 0.85, x * 1.35, x * 1.2, x * 0.7], form: F, rough: ro, breath: br * 0.4, a: d * 0.12, sub: big ? 0.6 : 0.3, vib: k === 'horse' ? [12, 0.1] : k === 'samodiva' ? [6, 0.02] : null }); if (k === 'lamya') for (const q of [1.33, 1.6]) s.vox({ t: 0.12 * q, d: d * 0.85, f: [x * q * 0.9, x * q * 1.4, x * q * 0.8], form: F, rough: ro, breath: 0.3, a: 0.2, g: 0.6 }); extra(s, r, 1); }];
  R[k + '_hurt'] = [g * 0.72, Math.min(0.6, d * 0.5) + 0.3, (s, r) => { const x = f * r.range(1.1, 1.35), e = Math.min(0.5, d * 0.4); s.vox({ d: e, f: [x * 1.4, x], form: F, rough: ro, breath: br * 0.5, a: 0.012, dec: e * 0.5, sub: 0.3 }); extra(s, r, 0.4); }];
  R[k + '_death'] = [g * 0.95, d * 1.5 + 0.6, (s, r) => { const x = f * r.range(0.95, 1.1); s.vox({ d: d * 1.4, f: [x * 1.5, x * 1.2, x * 0.8, x * 0.5], form: F, rough: Math.min(1, ro + 0.2), breath: br * 0.5, a: 0.03, dec: d * 0.7, sub: 0.4 }); s.tone({ t: d * 1.1, d: 0.3, f: [100, 45], dec: 0.07, g: 0.5 }); extra(s, r, 1.2); }];
}

/** Ръкостискане: сух плясък на длани. */
const clapHand = (r) => { const s = new Snd(0.15, r); return s.nz({ d: 0.12, f: [1300, 800], q: 0.8, dec: 0.022 }).tone({ d: 0.1, f: [190, 100], dec: 0.03, g: 0.6 }).b; };
function sting(s, r, seq, root, inst, big) {
  const D = [0, 2, 3, 5, 7, 9, 10], m = (d) => root + D[d % 7] + 12 * Math.floor(d / 7), len = s.b.length;
  s.add(play(inst, len, seq.map(([d, t, l]) => ({ t, d: l, m: m(d), v: 1, gr: l > 0.4 ? [m(d + 1), m(d)] : null })), r), 0, 0.8);
  if (inst === 'gaida') s.add(play('gadulka', len, seq.map(([d, t, l]) => ({ t, d: l, m: m(d) - 12, v: 0.7 })), r), 0, 0.6);
  for (const [d, t, l] of seq) { s.add(pluck(m(d) - 12), t, 0.5); s.add(drum(l > 0.4 ? 'B' : 't'), t, l > 0.4 ? 0.7 : 0.4); }
  if (big) { const [, t] = seq[seq.length - 1]; s.add(drum('t'), t + 0.25, 0.35).add(drum('t'), t + 0.375, 0.35).add(drum('D'), t + 0.5, 0.6); }
  s.verb(1.6, 0.28);
}

// ---- фонови примки (моно, безшевни; широчината идва от два плейъра с различно начало) ----
const slow = (r, n, lo, hi, per) => { // бавна случайна крива
  const o = new Float32Array(n), step = Math.floor(per * SR); let a = r.range(lo, hi), b = r.range(lo, hi);
  for (let i = 0; i < n; i++) { const k = i % step; if (!k && i) { a = b; b = r.range(lo, hi); } const x = k / step; o[i] = a + (b - a) * x * x * (3 - 2 * x); } return o;
};
function sweptPink(r, n, fc, q, type = 'bp') { // fc: масив честоти
  const x = pink(n, r), k = 1 / q; let z1 = 0, z2 = 0, G = 0;
  for (let i = 0; i < n; i++) { if (i % 64 === 0) G = Math.tan((Math.PI * fc[i]) / SR); const h = (x[i] - (k + G) * z1 - z2) / (1 + G * (G + k)), b = G * h + z1, l = G * b + z2; z1 = G * h + b; z2 = G * b + l; x[i] = type === 'lp' ? l : b * k; }
  return x;
}
const BEDS = {
  wind: [0.34, 9, (r, n) => { const b = sweptPink(r, n, slow(r, n, 220, 700, 1.7), 0.9), a = slow(r, n, 0.3, 1, 1.3); for (let i = 0; i < n; i++) b[i] *= a[i]; return b; }],
  wind_high: [0.42, 10, (r, n) => { const b = sweptPink(r, n, slow(r, n, 350, 1300, 1.4), 3.5), c = sweptPink(r, n, slow(r, n, 120, 320, 2), 0.8), a = slow(r, n, 0.2, 1, 1.6); for (let i = 0; i < n; i++) b[i] = b[i] * a[i] * 1.3 + c[i]; return b; }],
  waves: [0.42, 14, (r, n) => { const b = sweptPink(r, n, slow(r, n, 500, 1200, 1.5), 0.6, 'lp'), P = 7 * SR; for (let i = 0; i < n; i++) { const x = (i % P) / P, y = ((i + P * 0.45) % P) / P, e = (z) => (z < 0.35 ? (z / 0.35) ** 2 : Math.exp(-(z - 0.35) * 5)); b[i] *= 0.16 + e(x) + 0.55 * e(y); } return b; }],
  river: [0.3, 7, (r, n) => { const b = sweptPink(r, n, slow(r, n, 700, 1300, 0.7), 0.7); const s = new Snd(n / SR, r); s.b = b; for (let i = 0; i < n / SR * 26; i++) { const f = r.range(380, 1300); s.tone({ t: r() * (n / SR - 0.1), d: 0.06, f: [f, f * r.range(1.1, 1.6)], a: 0.01, dec: 0.02, g: r.range(0.01, 0.055) }); } return s.b; }],
  leaves: [0.22, 9, (r, n) => { const b = sweptPink(r, n, slow(r, n, 2200, 4200, 1.1), 0.7), a = slow(r, n, 0.1, 1, 0.9); for (let i = 0; i < n; i++) b[i] *= a[i] * a[i]; return b; }],
  crickets: [0.12, 8, (r, n) => { const o = new Float32Array(n); for (let c = 0; c < 5; c++) { const f = r.range(3900, 4900), rate = r.range(1.4, 2.6), g = r.range(0.3, 1), ph = r(); for (let i = 0; i < n; i++) { const t = i / SR, x = (t * rate + ph) % 1; if (x < 0.42) o[i] += g * Math.sin(TAU * f * t) * Math.max(0, Math.sin(TAU * 31 * t + c)) * Math.sin((x / 0.42) * Math.PI); } } return o; }],
  cicadas: [0.09, 8, (r, n) => { const o = biquad(noise(n, r), 'bp', 5200, 5), a = slow(r, n, 0.35, 1, 1.5); for (let i = 0; i < n; i++) { const t = i / SR; o[i] *= a[i] * (0.4 + 0.6 * Math.max(0, Math.sin(TAU * 11 * t)) ** 2) * (0.6 + 0.4 * Math.sin(TAU * 87 * t)); } return o; }],
  crowd: [0.14, 12, (r, n) => { const s = new Snd(n / SR, r); for (let i = 0; i < 46; i++) { const f = r.chance(0.6) ? r.range(95, 150) : r.range(180, 260), d = r.range(0.14, 0.4), t = r() * (n / SR - 0.5); s.vox({ t, d, f: [f, f * r.range(0.85, 1.25)], form: r.pick([FA, FE, FO]), rough: 0.12, breath: 0.15, g: r.range(0.2, 0.8) }); } biquad(s.b, 'lp', 1500, 0.7); return s.verb(0.8, 0.3).b; }],
  underwater: [0.36, 11, (r, n) => { const b = sweptPink(r, n, slow(r, n, 110, 300, 1.6), 0.8, 'lp'), a = slow(r, n, 0.45, 1, 1.9), s = new Snd(n / SR, r); for (let i = 0; i < n; i++) b[i] *= a[i]; s.b = b; for (let i = 0; i < 34; i++) { const f = r.range(240, 560); s.tone({ t: r() * (n / SR - 0.2), d: 0.09, f: [f, f * r.range(1.3, 1.8)], a: 0.008, dec: 0.025, g: r.range(0.02, 0.07) }); } return s.b; }],
  fire: [0.3, 6, (r, n) => { const b = sweptPink(r, n, slow(r, n, 200, 500, 0.4), 0.8), s = new Snd(n / SR, r); s.b = b; for (let i = 0; i < 70; i++) s.nz({ t: r() * (n / SR - 0.05), d: 0.03, f: r.range(1200, 5000), q: 1.5, dec: 0.004 + r() * 0.006, g: r.range(0.2, 1.4) }); return s.b; }],
  rain: [0.3, 7, (r, n) => { const b = biquad(pink(n, r), 'hp', 900, 0.6), s = new Snd(n / SR, r); s.b = b; for (let i = 0; i < 160; i++) s.nz({ t: r() * (n / SR - 0.05), d: 0.02, f: r.range(1500, 5000), q: 2, dec: 0.004, g: r.range(0.1, 0.5) }); return s.b; }],
};
export const BED_NAMES = Object.keys(BEDS);
export const SFX_NAMES = Object.keys(R);
export const hasSfx = (n) => n in R;

/** Създава звук. variant дава естествена разлика при повторение. → {b, sr, loop} */
export function renderSfx(name, variant = 0) {
  const rng = rngOf(hashStr(name) + variant * 7919);
  if (BEDS[name]) {
    const [g, dur, fn] = BEDS[name], f = 1;
    return { b: softLimit(loudness(loopify(fn(rng, Math.floor((dur + f) * SR)), f), g * 0.25)), sr: SR, loop: true };
  }
  const [g, dur, fn] = R[name], s = new Snd(dur, rng); fn(s, rng);
  const b = s.b, n = b.length, fo = Math.min(n >> 2, 640); biquad(b, 'hp', 32);
  for (let i = 0; i < fo; i++) b[n - 1 - i] *= i / fo;
  for (let i = 0; i < 24; i++) b[i] *= i / 24;
  return { b: normalize(b, g), sr: SR, loop: false };
}
function loudness(b, rms) { let e = 0; for (let i = 0; i < b.length; i++) e += b[i] * b[i]; const k = rms / Math.sqrt(e / b.length || 1); for (let i = 0; i < b.length; i++) b[i] *= k; return b; }
export { mtof };
