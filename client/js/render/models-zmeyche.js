// Змейчето на героя: малко, кръглоглаво, с големи очи, къси крилца и пухкаво коремче.
// Строи се четири пъти по-едро (1,8 вместо 0,45 м), за да стигнат решетките за нормали и сенки; мащабът е ZK.
import { Geo, mix, shade, smooth, lerp, rnd } from './models-geo.js';
import { L } from './models-mat.js';
import { RigDef } from './models-rig.js';
const S = Math.sin, C = Math.cos, TAU = Math.PI * 2;
export const ZK = 0.25;

/** Шестте цвята: люспи, гръб, корем, гребен и ципи, ирис (горе, долу). */
export const TINTS = [
  { c: '#b8431f', d: '#5c1a10', b: '#f1d7a4', a: '#f0992e', i: ['#a85a10', '#ffce4a'] }, // жарава
  { c: '#4f7d3a', d: '#223f1e', b: '#eee2b0', a: '#c6bf45', i: ['#a8660c', '#ffd550'] }, // гора
  { c: '#2f6590', d: '#142f4e', b: '#e4e6d6', a: '#7cc4c8', i: ['#b0580e', '#ffb648'] }, // Дунав
  { c: '#c98f2c', d: '#6e3f12', b: '#f7e8c2', a: '#a3481f', i: ['#2e6e30', '#a5dc58'] }, // кехлибар
  { c: '#5f4a86', d: '#2b1e48', b: '#e6d6dc', a: '#cf86ac', i: ['#8a4a10', '#ffc85a'] }, // здрач
  { c: '#e6edf2', d: '#86a6c4', b: '#fbfaf6', a: '#86bcd8', i: ['#1e6a94', '#7fdcf0'] }, // сняг
];

// ---------- скелет ----------
export const DY = -0.115, HEAD = [0, 1.20 + DY, 0.47], EYE = [0.262, 0.045, 0.262], EYAW = 0.50, LOOK = 0.29, ER = 0.158, N = [], P = [], T = [], W0 = {}; const bone = (n, par, at) => { const p = par ? W0[par] : [0, 0, 0]; if (!/^(f[FR]|eye|l[ud][LR]$)/.test(n)) at[1] += DY; W0[n] = at; P.push(par ? N.indexOf(par) : -1); N.push(n); T.push(at.map((v, i) => v - p[i])); };
bone('body', null, [0, 0.54, -0.18]); bone('chest', 'body', [0, 0.62, 0.20]); bone('neck', 'chest', [0, 0.84, 0.34]); bone('head', 'neck', [0, 1.02, 0.42]); bone('jaw', 'head', [0, 1.10, 0.52]);
for (const [s, n] of [[1, 'L'], [-1, 'R']]) { const e = [s * EYE[0], HEAD[1] + EYE[1], HEAD[2] + EYE[2]]; bone('eye' + n, 'head', e); bone('lu' + n, 'head', e); bone('ld' + n, 'head', e); bone('ear' + n, 'head', [s * 0.36, 1.33, 0.34]); }
for (const [s, n] of [[1, 'L'], [-1, 'R']]) { bone('wa' + n, 'chest', [s * 0.17, 0.90, 0.10]); bone('wb' + n, 'wa' + n, [s * 0.46, 1.02, -0.02]); }
export const FOOT = { FL: [0.235, 0.27], FR: [-0.235, 0.27], RL: [0.27, -0.36], RR: [-0.27, -0.36] };
for (const n in FOOT) { const [x, z] = FOOT[n], r = n[0] === 'R'; bone('u' + n, r ? 'body' : 'chest', [x * 0.92, r ? 0.46 : 0.50, z]); bone('f' + n, 'u' + n, [x, 0.17, z + 0.02]); }
bone('t0', 'body', [0, 0.50, -0.58]); bone('t1', 't0', [0, 0.40, -0.84]); bone('t2', 't1', [0, 0.32, -1.08]); bone('t3', 't2', [0, 0.30, -1.30]);
export const zmeycheDef = new RigDef(N, P, T); const B = zmeycheDef.ix;

/** Върти клепач или око около оста, напречна на погледа му. */
const about = (P, i, s, a) => P.setQ(i, S(a / 2) * C(EYAW), 0, S(a / 2) * -s * S(EYAW), C(a / 2));
/** Състояние за позата; всичко е 0..1, освен t (сек), phase (дял от крачката) и ъглите на погледа. */
export const petState = (seed = 0) => ({ et: 0, t: seed * 9, seed, phase: 0, run: 0, fly: 0, sit: 0, sleep: 0, joy: 0, fear: 0, sad: 0, lookY: 0, lookP: 0, eyeY: 0, eyeP: 0, turn: 0, wag: 0, open: 0, blinkT: 1 + seed * 2, look: 0, gy: 0, gp: 0, tilt: 0 });
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
/** Живото змейче: диша, мига, оглежда се; тича с тромави подскоци; лети; седи; радва се; спи свито. */
export function zmeychePose(P, s, dt) {
  P.reset(); s.t += dt; const t = s.t, sl = smooth(0, 1, s.sleep), aw = 1 - sl, sit = smooth(0, 1, s.sit) * aw * (1 - s.run) * (1 - s.fly), run = s.run * aw * (1 - s.fly), fly = s.fly, joy = s.joy * aw, fear = s.fear * aw, sad = s.sad * aw;
  // --- поглед: очите стигат първи, главата след тях ---
  s.look -= dt; if (s.look <= 0) { s.look = 0.9 + 2.8 * Math.abs(S(t * 37.7 + s.seed)); const wild = S(t * 91.3) > (s.calm ? 0.72 : 0.1); s.gy = wild ? 0.75 * S(t * 53.1) : 0; s.gp = wild ? 0.22 * S(t * 23.7) : 0; s.tilt = S(t * 17.3) > 0.45 ? 0.30 * Math.sign(S(t * 71.9)) : 0; }
  const free = (1 - run) * (1 - fly) * (1 - fear), wy = Math.max(-0.95, Math.min(0.95, s.lookY + s.gy * free * (1 - s.joy))) * aw, wp = Math.max(-0.55, Math.min(0.45, s.lookP + s.gp * free)) * aw; s.hy = damp(s.hy || 0, wy, 5.5, dt); s.hp = damp(s.hp || 0, wp * 0.5, 5.5, dt); s.tl = damp(s.tl || 0, (s.tilt || 0) * free * aw, 5, dt); if (s.ask != null) s.tl = damp(s.tl, s.ask * aw, 7, dt);
  const ey = Math.max(-0.42, Math.min(0.42, (wy - s.hy) * 0.9)), ep = Math.max(-0.30, Math.min(0.30, (wp - s.hp) * 0.9));
  // --- мигане ---
  s.blinkT -= dt; let bl = 0; if (s.blinkT < 0.28) { bl = smooth(0, 0.85, S(Math.max(0, Math.min(1, 1 - s.blinkT / 0.28)) ** 0.8 * Math.PI)); if (s.blinkT <= 0) s.blinkT = Math.abs(S(t * 13.7)) < 0.18 ? 0.40 : 3.0 + 2.0 * Math.abs(S(t * 5.3)); }
  const lid = Math.max(bl, sl, 0.22 * sad), happy = Math.max(joy * 0.85, 0.12 * sit); s.zLid = lid; s.zHap = happy;
  // --- тяло ---
  const br = S(t * lerp(lerp(3.0, 6.5, run), 1.5, sl)), hop = Math.abs(S(s.phase * Math.PI)), ph = s.phase * TAU, jh = joy * Math.abs(S(t * 7.4)), shiver = fear * 0.012 * S(t * 46);
  P.t[0] += shiver; P.t[1] += 0.006 * br * (1 - run) - 0.075 * sit - 0.115 * sl - 0.05 * fear + run * (0.155 * hop - 0.03) + 0.34 * jh + fly * 0.05 * S(t * 11);
  P.setE(B.body, -0.40 * sit + run * 0.17 * S(ph + 0.6) + fly * -0.10 - 0.16 * jh, run * 0.05 * S(ph * 0.5) + 0.5 * sl * 0, s.turn * -0.22 * run + run * 0.10 * S(ph) + joy * 0.09 * S(t * 3.7) + 0.10 * sl);
  P.setE(B.chest, 0.10 * sit - run * 0.14 * S(ph + 0.6) + 0.10 * fear + 0.34 * sl, 0.45 * sl, 0); const k = 1 + 0.022 * br * (1 + 0.6 * sl); P.s[B.chest] = k; P.s[B.neck] = 1 / k; for (const n of ['uFL', 'uFR', 'waL', 'waR']) P.s[B[n]] = 1 / k;
  P.setE(B.neck, 0.44 * sit + 0.16 * fear + 0.30 * sad + 1.12 * sl + 0.10 * run + s.hp * 0.35, 0.80 * sl + s.hy * 0.35, 0);
  P.setE(B.head, -0.02 - 0.02 * sit - 0.03 * br * (1 - run) + run * 0.17 * S(ph - 0.9) + s.hp * 0.65 + 0.14 * sad + 0.10 * jh - 1.28 * sl - 0.12 * fear - 0.10 * fly, s.hy * 0.65 + 0.35 * sl, s.tl - run * 0.13 * S(ph - 0.8) + joy * 0.14 * S(t * 3.7) + 0.05 * sl);
  P.setE(B.jaw, 0.30 * Math.max(s.open, joy * (0.62 + 0.16 * S(t * 9)), run * 0.38, 0.0) * aw + 0.02 * sl * (1 + br), 0, 0);
  for (const [sd, n] of [[1, 'L'], [-1, 'R']]) {
    about(P, B['lu' + n], sd, lerp(-0.62 + 0.24 * sad - 0.18 * fear + ep * 0.6, lerp(0.78, 0.36, sl), lid)); about(P, B['ld' + n], sd, lerp(1.15, 0.10, Math.max(happy, sl * 0.80))); P.setE(B['eye' + n], ep, ey, 0); for (const b of ['eye', 'lu', 'ld']) { const i = B[b + n] * 3, k = 0.085 * sl + 0.022 * bl * aw; P.s[B[b + n]] = 1 - 0.10 * sl; P.t[i] -= sd * k * S(EYAW); P.t[i + 1] -= 0.012 * sl; P.t[i + 2] -= k * C(EYAW); }
    P.setE(B['ear' + n], run * 0.34 * S(ph - 1.9), sd * (0.35 * run + 0.75 * fear + 0.3 * fly), sd * (0.10 + 0.07 * S(t * 2.1 + sd) - 0.95 * sad - 0.35 * fear - 0.75 * sl + 0.22 * joy + run * 0.42 * S(ph - 1.6) + (bl > 0.5 ? 0.08 : 0)));
    const flap = Math.max(fly, joy * 0.9, run * 0.35 * (S(t * 1.3 + s.seed) > 0 ? 1 : 0)), f = S(t * (fly > 0.5 ? 25 : 19)); s.zFlap = flap; s.zBeat = f; s.zBeat1 = S(t * (fly > 0.5 ? 25 : 19) - 1.1); P.setE(B['wa' + n], -0.1 * flap, sd * lerp(0.75, 0.05, flap), sd * (lerp(0.35, 0.18, flap) + 0.80 * flap * f - 0.35 * sl + 0.03 * br)); P.setE(B['wb' + n], 0, sd * lerp(0.45, 0.0, flap), sd * (-0.25 + 0.45 * flap * S(t * (fly > 0.5 ? 25 : 19) - 1.1)));
  }
  // --- лапи: тича на тромави подскоци, предните и задните почти по двойки ---
  for (const [n, o, rear, sd] of [['FL', 0, 0, 1], ['FR', 0.13, 0, -1], ['RL', 0.50, 1, 1], ['RR', 0.61, 1, -1]]) {
    const a = (s.phase + o) * TAU, sw = run * 0.85 * S(a), lift = run * Math.max(0, C(a)); let x = -sw, z = 0; x += rear ? -0.90 * sit : 0.32 * sit; x += (rear ? 0.55 : 0.35) * fly + (rear ? 0.12 : -0.35) * jh; x += rear ? -0.95 * sl : -1.42 * sl; z += sd * ((rear ? 0.18 : -0.22) * sit + 0.25 * sl);
    P.setE(B['u' + n], x, 0, z); P.setE(B['f' + n], (rear ? 1.25 : 0.02) * sit * 1.04 + 0.55 * lift + 0.45 * fly + (rear ? 0.95 : 1.05) * sl * 0.9 + sw * 0.35, 0, -z); P.t[B['u' + n] * 3 + 1] += 0.05 * lift + 0.05 * sl; }
  // --- опашка: маха от радост, спи увита около тялото ---
  const wag = Math.max(joy, 0.35 * sit * (1 - sl), 0.16 * (1 - run)) * aw * (1 - fear), wr = lerp(3.2, 12, joy); for (let i = 0; i < 4; i++) { const u = i + 1; P.setE(B['t' + i], [0.46, 0.06, -0.05, -0.08][i] * sit - 0.05 * u * joy + run * 0.10 * S(ph - u * 0.8) + (i ? -0.05 : 0.22) * fear + 0.04 * sl, 0.16 * (1 - run) * aw + (0.10 + 0.13 * u) * wag * S(t * wr - u * 0.7) + 0.72 * sl + s.turn * 0.2 * run, 0); }
}

// ---------- яйцето ----------
const EN = 7, eR = 0.50, eH = 0.68; const eN = ['cup', 'heart'], eP = [-1, 0], eT = [[0, eH, 0], [0, 0, 0]]; for (let i = 0; i < EN; i++) { eN.push('s' + i); eP.push(0); eT.push([0, 0.22, 0]); }
/** Кости: чашка, сърце (светлината вътре) и седем парчета от горната половина. */
export const eggDef = new RigDef(eN, eP, eT); const E = eggDef.ix;
/** Точка по черупката: долу по-широка, горе заострена; леки грапавини. */
const shell = (phi, el, k = 1) => { const y = S(el), ce = C(el), w = eR * ce * (1 - 0.13 * y - 0.03 * y * y) * (1 + 0.010 * S(phi * 5 + el * 7) * S(phi * 3 - el * 9)); return [S(phi) * w * k, eH + y * eH * k, C(phi) * w * k]; };
export function buildEgg(tint = 0, q = 1) {
  const G = new Geo(q), t = TINTS[tint] || TINTS[0], hi = q > 0.7, rn = rnd(91), base = mix('#8d8272', '#5a5046', 0.35), warm = mix('#ffb45a', '#ff8a2a', 0.5), glow = tint === 5 ? mix('#dff4ff', '#9fd8f4', 0.4) : mix(t.c, mix(t.c, t.a, 0.35), 0.5);
  const spots = Array.from({ length: 34 }, () => [rn() * TAU, -1.1 + rn() * 2.4, 0.05 + rn() * 0.11]), col = (phi, el) => { let v = mix(base, '#b6a488', 0.45 * smooth(-0.7, 1.3, el)); for (const [a, b, r] of spots) { let d = Math.abs(phi - a) % TAU; d = Math.min(d, TAU - d) * C(el); v = mix(v, '#3d342c', 0.62 * smooth(r, r * 0.55, Math.hypot(d, el - b))); } return v; };
  const jag = (phi) => 0.10 + 0.13 * (Math.abs(((phi / TAU * EN * 2) % 1 + 1) % 1 - 0.5) * 4 - 1) * (0.6 + 0.4 * S(phi * 2 + 1)), nrm = (phi, el) => { const a = shell(phi, el), b = shell(phi + 0.01, el), c = shell(phi, el + 0.01); const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return G.nrm(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); };
  const part = (nu, nv, at, bone) => { for (const k of [1, 0.945]) { const v0 = G.p.length / 3, i0 = G.i.length; G.bone(bone).set(base, k === 1 ? L.stone : L.bone, k === 1 ? 0.42 : 0.2, 0, 1); const AT = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, e] = at(i / nu, j / nv); AT.push([p, e]); const x = shell(p, e, k); G.vert(x[0], x[1], x[2], p / TAU * 3, e * 1.1, k === 1 ? col(((p % TAU) + TAU) % TAU, e) : mix('#efe2c4', '#c99a6a', 0.35)); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const A = v0 + j * (nu + 1) + i; if (k === 1) G.quad(A, A + 1, A + nu + 2, A + nu + 1); else G.quad(A, A + nu + 1, A + nu + 2, A + 1); } G.finish(v0, i0); AT.forEach(([p, e], i) => { const n = Math.abs(e) > 1.5 ? [0, Math.sign(e), 0] : nrm(p, e); G._sn(v0 + i, k === 1 ? n : n.map((x) => -x)); }); } };
  // меридианите на парчетата са назъбени: съседните делят един и същ ръб
  const side = (i, e) => i / EN * TAU + 0.10 * S(e * 9 + (i % EN) * 2.1) * smooth(1.45, 1.0, e) * smooth(0.24, 0.5, e), nu = hi ? 56 : 28;
  part(nu, hi ? 16 : 8, (u, v) => { const p = u * TAU; return [p, lerp(-1.5707, jag(p), v)]; }, E.cup);
  for (let i = 0; i < EN; i++) part(hi ? 8 : 4, hi ? 12 : 6, (u, v) => { const p0 = lerp(i, i + 1, u) / EN * TAU, e = lerp(jag(p0), 1.5707, v); return [lerp(side(i, e), side(i + 1, e), u) , e]; }, E['s' + i]);
  // жилки: тръгват отдолу и се разклоняват нагоре; пулсират чрез множителя на светенето
  const vein = (p, e, dir, len, r, dep) => { const pts = [], ws = [], rs = [], n = hi ? 9 : 5; for (let i = 0; i <= n; i++) { const x = shell(p, e, 1.004); pts.push(x); const f = ((p % TAU) + TAU) % TAU; ws.push(e < jag(f) ? E.cup : E['s' + Math.min(EN - 1, Math.floor(f / TAU * EN))]); rs.push(r * (1 - 0.75 * i / n)); if (dep && i && i % 3 === 0 && rn() < 0.85) vein(p, e, dir + (rn() < 0.5 ? 1 : -1) * (0.6 + rn() * 0.5), len * 0.55, r * 0.6, dep - 1); p += S(dir) * len / n / Math.max(0.3, C(e)); e = Math.min(1.35, e + C(dir) * len / n); dir += (rn() - 0.5) * 0.75; }
    for (let i = 0; i < n; i++) { G.bone(ws[i]); G.set(mix(warm, '#ff5a14', 0.6), L.plain, 0.1, 0.42).tube([pts[i], pts[i + 1]], [rs[i], rs[i + 1]], { n: 4, n0: 4, cap0: false, cap1: false }); } };
  for (let i = 0; i < 8; i++) vein(i / 8 * TAU + rn() * 0.4, -1.0 + rn() * 0.3, (rn() - 0.5) * 0.8, 2.1, 0.0125, 1);
  // светлината вътре: вижда се само през пукнатините
  G.bone(E.heart).set(glow, L.plain, 0, 1).ball([0, eH, 0], [eR * 0.80, eH * 0.86, eR * 0.80], { n: 16, h: 12, colf: (d) => mix(glow, '#ffffff', 0.12 + 0.18 * Math.max(0, d.y)) });
  return G;
}
/** crack: 0 цяло, 1 първи пукнатини, 2 парчетата се повдигат, 3 разтворено (fly: сек от разлитането). Връща силата на светене за fx[9]. */
export function eggPose(P, { t = 0, crack = 0, fly = 0, warm = 0.5, wobble = 0 } = {}) {
  P.reset(); const w = wobble * S(t * 21) * (0.5 + 0.5 * S(t * 2.7)); P.setE(E.cup, w * 0.09, 0, w * 0.07); const c1 = Math.min(1, crack), c2 = smooth(1, 2, crack), out = crack > 2 ? smooth(2, 3, crack) : 0;
  for (let i = 0; i < EN; i++) { const a = (i + 0.5) / EN * TAU, j = E['s' + i], late = smooth(0, 1, Math.max(0, c1 * 1.6 - (i * 0.618 % 1) * 0.6)), o = 0.012 * late + 0.040 * c2 * (0.6 + 0.4 * S(i * 2.7)) + 0.10 * out, v = 1.5 + 0.7 * Math.abs(S(i * 3.1)), f = fly, y0 = eH + 0.22, y = Math.max(-y0 + 0.06, 0.35 * o + f * (2.6 + S(i * 5) * 0.7) - 5.2 * f * f), land = y <= -y0 + 0.061, fl = land ? Math.min(f, 0.86) : f; P.t[j * 3] += S(a) * (o + fl * v); P.t[j * 3 + 2] += C(a) * (o + fl * v); P.t[j * 3 + 1] += y; const r = 0.10 * c2 * S(i * 1.9 + 1) + fl * (4 + S(i * 7) * 2); P.setE(j, r * C(a) + 0.02 * late, 0, -r * S(a)); }
  P.s[E.heart] = crack < 0.02 ? 0.001 : crack >= 2.6 ? Math.max(0.001, 1 - (crack - 2.6) * 2.5) : 1; const b = (t * 1.15) % 1, beat = Math.exp(-((b - 0.12) ** 2) * 120) + 0.65 * Math.exp(-((b - 0.34) ** 2) * 120); return 0.35 + warm * (0.5 + 1.9 * beat) + crack * 0.25;
}
