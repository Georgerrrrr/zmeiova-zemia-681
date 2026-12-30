// Собствените сгради на градовете (размерите и местата са в shared/towns.js). Тук само се рисува; лицето на всяка сграда е към +z.
const PI = Math.PI, TAU = PI * 2, RED = '#a03026', GOLD = '#e0a83a', DWOOD = '#a98a68', BLUE = '#2f5688', GREEN = '#3f7a42';
const CLAN = [RED, BLUE, GREEN, GOLD];
const ring = (n, f, a0 = 0) => { for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; f(Math.sin(a), Math.cos(a), a, i); } };
/** Полукълбо като профил за lathe. */
const domeOf = (r, h, n = 6, k = 0.98) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * PI / 2 * k; return [Math.cos(a) * r, Math.sin(a) * h]; });

export const ownBuildings = ({ B, door, win, strip, band, column, hall, fire, smoke, flag, post, prop, yi }) => ({
  // ---- стени
  /** Насип с ров отвън и ниска ограда от колове по билото. */
  rampart(g, p, R) {
    const { w, h, d } = p, W = w + 0.9, top = h * 0.62, a = d / 2, b = d * 0.2;
    g.mat('dirt', '#8f9c56', 0, 0.22); for (const s of [1, -1]) { const q = [[-W / 2, -0.6, s * (a + 0.8)], [W / 2, -0.6, s * (a + 0.8)], [W / 2, top, s * b], [-W / 2, top, s * b]]; g.quad(...(s > 0 ? q : [q[1], q[0], q[3], q[2]]), [0.74, 0.74, 1, 1]); }
    g.mat('dirt', '#c2ab80', 0, 0.3).quad([-W / 2, top, b], [W / 2, top, b], [W / 2, top, -b], [-W / 2, top, -b]);
    g.mat('logs', DWOOD, 0, 0.5); for (const y of [0.25, 0.55]) g.box(W, 0.2, 0.2, 0, top * y, a + 0.8 - (a + 0.8 - b) * (top * y + 0.6) / (top + 0.6) - 0.02); // греди, които държат пръстта отвън
    const n = Math.round(w / 0.55); for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * w / n, k = (h - top) * (0.9 + R() * 0.22); g.mat('bark', i % 3 ? '#ffe0bc' : '#e0bc94', 0, 0.5).cyl(0.25, 0.23, k, 6, x, top - 0.1, b * 0.5, { cap: false, uv: 1 }); g.mat('planks', '#ffdcae').cyl(0.23, 0, 0.45, 6, x, top - 0.1 + k, b * 0.5, { cap: false }); }
    g.mat('logs', '#a8683e', 0, 0.5).box(W, 0.18, 0.14, 0, top + (h - top) * 0.6, b * 0.5 - 0.28);
  },
  /** Стара каменна стена, паднала на места и закърпена с плет. */
  patched(g, p, R) {
    const { w, h, d } = p, k = Math.max(3, Math.round(w / 2)); g.mat('ashlar', '#b8ae9a', 0, 0.3).box(w + 0.2, 0.9, d + 0.4, 0, -0.5, 0);
    const gap = p.v < 0.45 ? (R() * k) | 0 : -1; let prev = h * (0.6 + R() * 0.3);
    for (let i = 0; i < k; i++) {
      const x = -w / 2 + (i + 0.5) * w / k, q = w / k + 0.02, y = i === gap ? h * 0.24 : (prev = Math.max(h * 0.42, Math.min(h, prev + (R() - 0.5) * h * 0.3))); g.mat(i % 2 ? 'roman' : 'ashlar', i % 2 ? '#e8dccb' : '#cfc6b2', 0, 0.28).box(q, y, d, x, 0.3, 0);
      if (i === gap) { g.mat('thatch', '#c8a27a', 0, 0.8).box(q, h * 0.58, 0.14, x, h * 0.3, 0); g.mat('bark', '#d8b48c', 0, 1.2); for (let j = 0; j < 4; j++) g.box(q, 0.09, 0.22, x, h * 0.34 + j * h * 0.14, 0); g.mat('logs', DWOOD); for (const s of [-0.45, 0, 0.45]) g.cyl(0.08, 0.06, h * 0.78, 5, x + s * q, h * 0.2, 0, { uv: 1 }); }
      else if (R() < 0.5) g.mat('dirt', '#7f8f4c', 0, 0.5).box(q * 0.8, 0.1, d * 0.8, x, y + 0.27, 0); // трева по ръба
    }
    if (p.v > 0.6) for (let i = 0; i < 3; i++) g.mat('ashlar', '#bdb39e', 0, 0.4).rock(0.5 - i * 0.1, 0.34, 0.42, R, { x: (R() - 0.5) * w * 0.7, z: d / 2 + 0.6 + R() * 0.7, y: 0.1, det: 0 });
  },
  /** Нисък каменен парапет към водата, с халки за лодките. */
  seawall(g, p) { const { w, h, d } = p; g.mat('ashlar', '#d6cebd', 0, 0.35).box(w + 0.1, h + 0.7, d, 0, -0.7, 0); g.mat('marble', '#efe8d8', 0, 0.3).box(w + 0.1, 0.16, d + 0.3, 0, h, 0, { bottom: true }); for (const x of [-0.3, 0.3]) { g.mat('marble', '#4a443e', 0, 1).cyl(0.13, 0.13, 0.4, 8, x * w, h + 0.14, 0); } },

  // ---- Плиска
  /** Голямата кръгла зала: стена от дебели трупи, колонада, двукатен сламен покрив с отвор за дима. */
  round_hall(g, p) {
    const r = p.w / 2, h = p.h, wr = r * 0.76, wh = 4.6, up = 7.2, dr = 0.3; // dr: полуширина на входа в радиани
    g.mat('ashlar', '#d2c8b4', 0, 0.3).cyl(r, r * 0.985, 1.1, 36, 0, -0.35, 0); g.push(0, 0.72, 0);
    g.mat('logs', '#d6ad80', 0, 0.35).cyl(wr, wr, wh, 36, 0, 0, 0, { cap: false, a0: dr, a1: TAU - dr }); ring(22, (s, c, a) => { if (c > 0.95) return; g.mat('bark', '#b98860', 0, 0.4).cyl(0.3, 0.26, wh, 7, s * wr, 0, c * wr, { uv: 1, cap: false }); }, PI / 22);
    g.mat('shevitsa', '#ffffff', 0, 0.5).cyl(wr + 0.06, wr + 0.06, 0.75, 36, 0, wh - 1.15, 0, { cap: false, ao: 1, uv: 26, a0: dr, a1: TAU - dr });
    ring(16, (s, c, a, i) => { const R0 = r * 0.955; g.mat('logs', '#8e4a30', 0, 0.4).cyl(0.26, 0.21, 3.7, 8, s * R0, 0, c * R0, { uv: 1 }); g.mat('planks', GOLD, 0, 0.6).cyl(0.4, 0.4, 0.22, 8, s * R0, 3.45, c * R0); }, PI / 16);
    g.mat('logs', '#7a3a26', 0, 0.4).cyl(r * 0.975, r * 0.975, 0.36, 36, 0, 3.68, 0, { cap: false, ao: 1 });
    // долен покрив, светла яка с прозорци, горен покрив
    g.mat('thatch', '#fff2d2', 0, 0.3).lathe([[r * 1.09, 3.34], [r * 1.1, 3.72], [r * 0.8, 5.5], [r * 0.5, up]], 36, 0, 0, 0, { ao: 0.86 }); g.mat('logs', '#6a4630', 0, 0.4).lathe([[r * 0.75, 4.5], [r * 1.08, 3.34]], 36);
    g.mat('hide', RED, 0, 0.5).lathe([[r * 0.815, 5.44], [r * 0.76, 5.76]].map(([x, y]) => [x, y + 0.02]), 36);
    g.mat('plaster', '#f2dfbd', 0, 0.3).cyl(r * 0.5, r * 0.49, 1.9, 28, 0, up - 0.25, 0, { cap: false, ao: 0.9 }); ring(10, (s, c, a) => { g.push(s * r * 0.5, up + 0.25, c * r * 0.5, a); win(g, 0, 0, 0.02, 0, 0.9, 0.9); g.pop(); }, PI / 10);
    g.mat('thatch', '#ffeec8', 0, 0.3).lathe([[r * 0.62, up + 1.25], [r * 0.63, up + 1.6], [r * 0.36, up + 3.9], [r * 0.12, h - 1.9]], 28, 0, 0, 0, { ao: 0.86 }); g.mat('logs', '#6a4630', 0, 0.4).lathe([[r * 0.48, up + 1.9], [r * 0.62, up + 1.25]], 28);
    ring(6, (s, c) => g.mat('logs', '#8e4a30').beam([s * r * 0.13, h - 2.2, c * r * 0.13], [-s * r * 0.05, h - 0.2, -c * r * 0.05], 0.1, 0.06, 5)); smoke(p, g, 0, h - 1, 0);
    // вход: издаден навес с конски глави, широки стъпала и двоен огън
    g.push(0, 0, wr - 0.1); door(g, 0, 0.1, 2.6, 3.2); g.mat('logs', '#d6ad80', 0, 0.35); for (const s of [1, -1]) g.box(1.6, wh, 0.5, s * 2.2, 0, -0.35); g.pop();
    for (const s of [1, -1]) { g.mat('logs', '#8e4a30', 0, 0.4).cyl(0.34, 0.28, 5, 9, s * 2.6, -0.6, r + 1.5, { uv: 1 }); g.mat('planks', GOLD, 0, 0.6).box(0.85, 0.26, 0.85, s * 2.6, 4.25, r + 1.5); }
    g.mat('thatch', '#fff2d2', 0, 0.3).gable(5.8, 2.1, 5.6, 4.6, 0.5, 0.32); g.push(0, 0, r - 1.1); g.mat('thatch', '#fff2d2', 0, 0.3).gable(5.8, 2.1, 5.4, 4.6, 0.5, 0.32); g.mat('planks', '#b8865a', 0, 0.4).gableEnds(5.6, 2, 5.2, 4.6); strip(g, 5.4, 0.55, 4.62, 2.64); g.mat('logs', '#7a3a26').box(6, 0.32, 0.36, 0, 4.4, 2.5); yi(g, 0, 5.3, 2.68, 0.9);
    for (const s of [1, -1]) { g.push(s * 0.35, 6.5, 2.9, 0, 0, s * -0.7); g.mat('logs', '#a8382a').box(0.22, 1.5, 0.3, 0, -0.2, 0, { t: 0.4 }); g.pop(); } g.pop();
    g.mat('ashlar', '#cfc6b4', 0, 0.3); for (let i = 0; i < 3; i++) g.box(6.4 - i * 0.2, 0.7 - i * 0.24, 0.55, 0, -0.72, r + 1.9 + i * 0.5);
    for (const s of [1, -1]) { g.push(s * 4.4, -0.72, r + 1.4); B.brazier(g, p); post(g.mat('logs', '#7a5434'), s * 1.2, -0.4, 7.4, 0.1); flag(g, s * 1.2, 7.2, -0.4, s > 0 ? 0 : PI, 2.2, 1.6, s > 0 ? RED : GOLD); g.pop(); } g.pop();
  },
  /** Родова юрта: дъното на пояса и капакът носят цвета на рода. */
  clan_yurt(g, p, R) {
    const r = p.w / 2, h = p.h, wh = h * 0.46, col = CLAN[(p.v * 4) | 0], c = ['#fbf1de', '#efdfc4', '#e2cfae'][(R() * 3) | 0], hood = R() < 0.5;
    g.mat('felt', c, 0, 0.32).lathe([[r * 0.97, -0.1], [r, wh * 0.5], [r * 0.985, wh], [r * 0.86, wh + (h - wh) * 0.36], [r * 0.58, wh + (h - wh) * 0.72], [r * 0.24, h * 0.985]], 20);
    g.mat('hide', col, 0, 0.5).cyl(r * 1.014, r * 1.014, wh * 0.2, 20, 0, wh * 0.78, 0, { cap: false, ao: 1 }); band(g, r * 1.016, wh * 0.48, wh * 0.24, 20);
    g.mat('hide', col, 0, 0.4).lathe([[r * 0.42, h * 0.89], [r * 0.25, h * 1.02], [r * 0.05, h * 1.04]], 12); if (hood) g.mat('felt', '#cbb08a', 0, 0.4).lathe([[r * 0.885, wh + (h - wh) * 0.32], [r * 0.7, wh + (h - wh) * 0.58]], 14, 0, 0.03, 0, { a0: PI * 0.7, a1: PI * 1.6 });
    ring(7, (s, k) => { if (k < 0.85) g.mat('hide', '#6a5138').beam([s * r * 0.8, wh + (h - wh) * 0.42, k * r * 0.8], [s * r * 1.16, 0, k * r * 1.16], 0.025, 0.025, 3); }, PI / 7);
    g.push(0, 0, r * 0.94); g.mat('hide', col, 0, 0.4).box(1.25, 1.9, 0.1); g.mat('logs', '#7a5434'); g.box(0.18, 2.05, 0.3, -0.7, 0, 0).box(0.18, 2.05, 0.3, 0.7, 0, 0).box(1.8, 0.22, 0.38, 0, 1.98, 0); g.pop();
    if (R() < 0.6) smoke(p, g, 0, h + 0.3, 0);
  },
  /** Кошара: кръгла ограда, копан, ясла и две врати от прътове. */
  corral(g, p, R) {
    const r = p.w / 2 - 0.3, n = 18; g.mat('dirt', '#b99a70', 0, 0.25).cyl(r, r, 0.06, 28, 0, 0.0, 0, { ao: 1 });
    ring(n, (s, c, a, i) => { g.mat('logs', '#b08e68', 0, 0.5).cyl(0.13, 0.1, 1.65 + R() * 0.25, 6, s * r, -0.2, c * r, { uv: 1 }); const b = a + TAU / n; if (i === 0) return; g.mat('bark', '#c49e78', 0, 0.6); for (const y of [0.5, 0.95, 1.35]) g.beam([s * r, y + (R() - 0.5) * 0.1, c * r], [Math.sin(b) * r, y + (R() - 0.5) * 0.1, Math.cos(b) * r], 0.065, 0.055, 5); });
    g.push(-r * 0.45, 0, -r * 0.3, 0.6); g.mat('planks', '#a8845c', 0, 0.5).box(2.8, 0.55, 0.9, 0, 0.1, 0, { top: false }); g.mat('plaster', '#5f8a94', 0.05, 0.5).box(2.6, 0.04, 0.72, 0, 0.5, 0); g.pop();
    g.push(r * 0.5, 0, -r * 0.35, -0.7); g.mat('logs', DWOOD, 0, 0.5); for (const s of [1, -1]) for (const x of [-1, 1]) g.beam([x, 0, s * 0.5], [x, 1.1, -s * 0.2], 0.06, 0.05, 4); g.mat('thatch', '#ffe7a4', 0, 0.5).box(2.2, 0.7, 0.8, 0, 0.55, 0, { t: 0.7 }); g.pop();
    g.push(r * 0.1, 0, r * 0.35); B.haystack(g.push(0, 0, 0, 0, 0, 0, 0.6)); g.pop(); g.pop();
  },

  // ---- Месемврия
  /** Голямата базилика: три кораба, полукръгла апсида, преддверие с колони; без камбанария, тогава още няма. */
  metropolis(g, p) {
    const { w, d, h } = p, L = d - 5, z0 = -1.4, nw = w * 0.5, ah = h * 0.36, nh = h * 0.7; g.mat('ashlar', '#d8d0be', 0, 0.3).box(w + 1.2, 1, d + 0.6, 0, -0.45, 0); g.push(0, 0.55, 0);
    g.mat('roman', '#fff6ea', 0, 0.22).box(w, ah, L, 0, 0, z0, { top: false }).box(nw, nh, L, 0, 0, z0, { top: false, ao: 0.92 }); g.mat('ashlar', '#efe6d4', 0, 0.3).box(w + 0.2, 0.3, L + 0.2, 0, ah * 0.62, z0).box(nw + 0.3, 0.3, L + 0.3, 0, nh - 0.3, z0);
    g.mat('tiles', '#ffffff', 0, 0.4); g.push(0, 0, z0); g.gable(nw, h - nh - 0.4, L, nh, 0.6, 0.25); g.pop(); for (const s of [1, -1]) { const q = [[s * (w / 2 + 0.5), ah - 0.1, z0 + L / 2 + 0.4], [s * (w / 2 + 0.5), ah - 0.1, z0 - L / 2 - 0.4], [s * nw / 2, ah + 2, z0 - L / 2 - 0.4], [s * nw / 2, ah + 2, z0 + L / 2 + 0.4]]; g.sheet(...(s > 0 ? q : [q[1], q[0], q[3], q[2]])); }
    g.mat('roman', '#fff6ea', 0, 0.22); g.push(0, 0, z0); g.gableEnds(nw, h - nh - 0.5, L, nh); for (const s of [1, -1]) { const x0 = s * nw / 2, x1 = s * w / 2, z = L / 2; for (const k of [1, -1]) { const t = [[x0, ah, k * z], [x1, ah, k * z], [x0, ah + 1.9, k * z]]; g.tri(...(s * k > 0 ? t : [t[1], t[0], t[2]])); } } g.pop();
    // апсида
    g.push(0, 0, z0 - L / 2); g.mat('roman', '#fff6ea', 0, 0.22).cyl(nw * 0.42, nw * 0.42, ah + 1.2, 16, 0, 0, 0, { cap: false, a0: PI / 2, a1: PI * 1.5 }); g.mat('tiles', '#f6e0cc', 0, 0.4).lathe(domeOf(nw * 0.46, 1.9), 16, 0, ah + 1.2, 0, { a0: PI / 2, a1: PI * 1.5 }); for (const a of [-0.7, 0, 0.7]) { g.push(Math.sin(PI + a) * nw * 0.42, 2, Math.cos(PI + a) * nw * 0.42, PI + a); win(g, 0, 0, 0.02, 0, 0.7, 1.5, true); g.pop(); } g.pop();
    for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const z = z0 - L * 0.4 + i * L * 0.16; win(g, s * nw / 2, ah + 2.5, z, s * PI / 2, 0.9, 1.4, true); win(g, s * w / 2, 1.8, z, s * PI / 2, 0.8, 1.6, true); g.mat('ashlar', '#e6dcc8', 0, 0.3).box(0.4, ah, 0.5, s * (w / 2 + 0.12), 0, z + L * 0.08); }
    // преддверие
    const zf = z0 + L / 2, pf = d / 2 - 0.5, ph = ah * 0.86; for (let i = 0; i < 6; i++) column(g, -w * 0.45 + i * w * 0.18, pf, ph, 0.27); g.mat('marble', '#ffffff', 0, 0.3).box(w + 0.3, 0.42, 0.75, 0, ph, pf); g.mat('tiles', '#ffffff', 0, 0.4).sheet([-w / 2 - 0.3, ph + 0.4, pf + 0.6], [w / 2 + 0.3, ph + 0.4, pf + 0.6], [w / 2 + 0.3, ah + 1.1, zf], [-w / 2 - 0.3, ah + 1.1, zf]);
    g.push(0, 0, zf); door(g, 0, 0.05, 2.2, 3.3); for (const x of [-0.34, 0.34]) door(g, x * w, 0.05, 1.3, 2.4); for (const x of [-1.5, 0, 1.5]) win(g, x, ah + 2.4, 0.04, 0, 0.9, 1.8, true); g.pop();
    g.mat('marble', GOLD, 0.2); g.push(0, h - 0.4, zf); g.box(0.12, 1.5, 0.12, 0, 0, 0).box(0.85, 0.12, 0.12, 0, 0.95, 0); g.pop(); g.mat('ashlar', '#d8d0be', 0, 0.3); for (let i = 0; i < 2; i++) g.box(w * 0.7, 0.4 - i * 0.18, 0.5, 0, -0.55, d / 2 + 0.5 + i * 0.45); g.pop();
  },
  /** Крайбрежна къща: каменен приземен етаж, издаден горен етаж от дърво и мазилка, нисък керемиден покрив. */
  stonehouse(g, p, R) {
    const { w, d, h } = p, g1 = h * 0.4, g2 = h * 0.36, plaster = ['#fff0d8', '#f6d8b0', '#f0c0a0', '#dfe6e2'][(p.v * 4) | 0], sh = [BLUE, GREEN, '#8a3a2a'][(R() * 3) | 0], o = 0.5;
    g.mat('ashlar', '#d8ccb6', 0, 0.35).box(w, g1 + 0.4, d - o, 0, -0.4, -o / 2, { top: false }); g.mat('planks', '#a87a50', 0, 0.4).box(w + 0.1, 0.2, d, 0, g1, 0, { bottom: true }); g.mat('plaster', plaster, 0, 0.25).box(w, g2, d - 0.1, 0, g1 + 0.18, 0, { top: false });
    g.mat('logs', '#9a6e48', 0, 0.5); for (let i = 0; i < 5; i++) g.beam([-w * 0.42 + i * w * 0.21, g1 - 0.55, d / 2 - o], [-w * 0.42 + i * w * 0.21, g1, d / 2 - 0.04], 0.08, 0.08, 4); for (const s of [1, -1]) g.box(0.22, g2, 0.22, s * w / 2, g1 + 0.18, d / 2 - 0.05);
    g.push(0, g1 + g2 + 0.18, 0); if (p.v < 0.6) { g.push(0, 0, 0, PI / 2); g.mat('tiles', '#ffffff', 0, 0.42).gable(d, h - g1 - g2 - 0.2, w, 0, 0.45, 0.16); g.mat('plaster', plaster, 0, 0.25).gableEnds(d - 0.1, h - g1 - g2 - 0.35, w, 0); g.pop(); } else g.mat('tiles', '#fff0e0', 0, 0.42).hip(w, h - g1 - g2 - 0.2, d, 0.02, 0.45); g.pop();
    g.push(0, 0, d / 2 - o); door(g, -w * 0.18, 0.04, 1.2, 2.05); win(g, w * 0.26, 1.0, 0.03, 0, 0.7, 0.7); g.pop();
    for (const x of [-0.27, 0.27]) { win(g, x * w, g1 + 0.75, d / 2, 0, 0.75, 0.95); g.mat('planks', sh, 0, 0.6); for (const s of [1, -1]) g.box(0.36, 1.1, 0.07, x * w + s * 0.68, g1 + 0.68, d / 2 + 0.04); } for (const s of [1, -1]) win(g, s * w / 2, g1 + 0.8, -0.6, s * PI / 2, 0.6, 0.8);
    if (R() < 0.5) { g.mat('marble', '#a85a38', 0, 0.8).lathe([[0.2, 0], [0.34, 0.3], [0.36, 0.5], [0.3, 0.55]], 9, w * 0.42, 0, d / 2); g.mat('dirt', '#5f8a40', 0, 1).rock(0.42, 0.42, 0.42, R, { x: w * 0.42, y: 0.8, z: d / 2, det: 1 }); }
    if (R() < 0.45) { g.mat('roman', '#e0c8b0', 0, 0.4).box(0.6, 1.5, 0.6, -w * 0.28, h - 1.5, -d * 0.2); smoke(p, g, -w * 0.28, h + 0.2, -d * 0.2); }
  },
  amphorae(g, p, R) {
    g.mat('planks', '#b08a62', 0, 0.5).box(2.3, 0.14, 1.6, 0, 0, 0); const one = (x, y, z, rz, s, c) => { g.push(x, y, z, R() * 6, 0, rz, s); g.mat('marble', c, 0, 0.8).lathe([[0.05, 0], [0.2, 0.28], [0.27, 0.62], [0.2, 0.9], [0.08, 1.02], [0.08, 1.2], [0.12, 1.24]], 10); for (const k of [1, -1]) g.beam([k * 0.08, 1.14, 0], [k * 0.23, 1.04, 0], 0.025, 0.025, 4).beam([k * 0.23, 1.04, 0], [k * 0.2, 0.86, 0], 0.025, 0.025, 4); g.pop(); };
    const col = ['#c8784c', '#d89468', '#b8683e']; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) one(-0.75 + i * 0.62, 0.12, -0.3 + j * 0.6, (R() - 0.5) * 0.12, 0.9 + R() * 0.15, col[(i + j) % 3]); if (p.v > 0.5) one(1.1, 0.24, 0.9, PI / 2, 0.95, col[1]);
  },

  // ---- Пауталия
  /** Горещият извор: стъпаловиден каменен басейн, вода с пара и стари колони наоколо. */
  hotspring(g, p, R) {
    const r = p.w / 2; g.mat('ashlar', '#cfc4b0', 0, 0.3); for (const [a, b, h] of [[1, 0.86, 0.34], [0.87, 0.74, 0.68], [0.75, 0.64, 1.02]]) g.lathe([[r * a, -0.3], [r * a, h], [r * b, h]], 28, 0, 0, 0, { ao: 0.8 }); g.lathe([[r * 0.641, 1.02], [r * 0.6, 0.3]].reverse(), 28, 0, 0, 0, { ao: 0.8 });
    g.mat('plaster', '#4fb0a8', 0.1, 0.25).cyl(r * 0.64, r * 0.64, 0.05, 28, 0, 0.74, 0, { ao: 1 }); g.mat('plaster', '#a8e0d0', 0.14, 0.4).cyl(r * 0.3, r * 0.3, 0.02, 20, 0.3, 0.8, -0.4, { ao: 1 });
    g.mat('rockface', '#a89a86', 0, 0.4); ring(6, (s, c, a, i) => g.rock(0.7 - i * 0.05, 0.6, 0.6, R, { x: s * 1.1, z: c * 1.1 - 0.4, y: 0.7, det: 1 })); g.mat('plaster', '#d8f4ec', 0.2, 0.5).cyl(0.5, 0.75, 0.5, 9, 0, 0.8, -0.4, { cap: true });
    ring(8, (s, c, a, i) => { if (c > 0.8) return; column(g, s * r * 0.93, c * r * 0.93, i % 3 === 1 ? 2.1 : 4.4, 0.24, i % 3 === 1); }, 0.4); g.mat('marble', '#f0e8d8', 0, 0.3); for (const a of [2.36 + 0.4, 3.14 + 0.4]) { const q = [Math.sin(a) * r * 0.93, 4.4, Math.cos(a) * r * 0.93], b = a + PI / 4; g.beam(q, [Math.sin(b) * r * 0.93, 4.4, Math.cos(b) * r * 0.93], 0.26, 0.26, 4); }
    for (const [x, z] of [[0, -0.4], [2.4, 1.6], [-2.6, 0.8], [0.6, -3]]) smoke(p, g, x, 1.1, z);
  },
  /** Малък храм на Асклепий, оставен на времето: половината покрив го няма, вътре свети лампа. */
  asklepios(g, p, R) {
    const { w, d, h } = p, ch = h * 0.56; g.mat('ashlar', '#d6cdbb', 0, 0.3).box(w, 0.6, d, 0, -0.2, 0).box(w * 0.92, 0.35, d * 0.92, 0, 0.4, 0); g.push(0, 0.75, 0); g.mat('ashlar', '#e8dfcc', 0, 0.28).box(w * 0.66, ch, d * 0.5, 0, 0, -d * 0.16);
    for (const [i, x] of [-0.38, -0.13, 0.13, 0.38].entries()) column(g, x * w, d * 0.38, i === 3 ? ch * 0.55 : ch, 0.3, i === 3); g.mat('marble', '#f4ecdc', 0, 0.3).box(w * 0.68, 0.5, 0.7, -w * 0.12, ch, d * 0.38, { bottom: true }); g.push(-w * 0.12, ch + 0.5, 0); g.mat('tiles', '#e8d4c0', 0, 0.42); const a = w * 0.36; g.sheet([-a, 0, d * 0.44], [-a + 0.01, 0, -d * 0.42], [w * 0.1, 1.5, -d * 0.42], [w * 0.1, 1.5, d * 0.44]); g.mat('marble', '#f4ecdc', 0, 0.3).tri([-a, 0, d * 0.4], [w * 0.36, 0, d * 0.4], [w * 0.1, 1.45, d * 0.4]); g.pop();
    door(g, 0, d * 0.09 + 0.05, 1.3, 2.4); g.mat('marble', '#8f9a86', 0, 0.6); g.push(w * 0.3, 0, d * 0.2); g.cyl(0.32, 0.28, 0.7, 8).beam([0, 0.7, 0], [0, 2.3, 0], 0.07, 0.05, 6); for (let i = 0; i < 10; i++) { const t = i / 10 * TAU * 1.6, u = (i + 1) / 10 * TAU * 1.6; g.beam([Math.sin(t) * 0.16, 0.8 + i * 0.13, Math.cos(t) * 0.16], [Math.sin(u) * 0.16, 0.93 + i * 0.13, Math.cos(u) * 0.16], 0.05, 0.05, 5); } g.pop(); // тоягата със змията
    fire(p, g, -w * 0.28, 0.3, d * 0.28, 0.35, 8); g.mat('ashlar', '#cfc5b2', 0, 0.4); for (let i = 0; i < 4; i++) g.rock(0.45, 0.3, 0.4, R, { x: w * 0.2 + R() * w * 0.3, z: d * 0.45 + R() * 0.8, y: -0.4, det: 0 }); g.pop();
  },
  /** Каменен улей, по който горещата вода тръгва из селото. */
  channel(g, p) { const { w } = p; g.mat('ashlar', '#c4b9a4', 0, 0.4); for (const s of [1, -1]) g.box(w + 0.3, 0.42, 0.26, 0, -0.14, s * 0.4); g.mat('plaster', '#63b8b0', 0.1, 0.4).box(w + 0.3, 0.04, 0.6, 0, 0.12, 0); },
  hives(g, p, R) { g.mat('planks', '#a8845c', 0, 0.5).box(2.5, 0.1, 0.8, 0, 0.42, 0, { bottom: true }); for (const x of [-1.1, 1.1]) g.mat('logs', DWOOD).box(0.14, 0.44, 0.6, x, 0, 0); for (const x of [-0.8, 0, 0.8]) { g.mat('thatch', '#f4cf82', 0, 0.9).lathe([[0.32, 0.5], [0.35, 0.75], [0.26, 1.02], [0.08, 1.18]], 11, x, 0, 0); g.mat('marble', '#2a1c12').box(0.14, 0.08, 0.06, x, 0.56, 0.32); } },
});
