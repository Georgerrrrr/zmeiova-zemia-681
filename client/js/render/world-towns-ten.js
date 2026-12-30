// Собствените сгради на десетте града извън образците (размери и места: shared/towns-ten.js). Само рисуване; лицето е към +z.
const PI = Math.PI, TAU = PI * 2, RED = '#a03026', GOLD = '#e0a83a', DWOOD = '#a98a68', BLUE = '#2f5688';
const ring = (n, f, a0 = 0) => { for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; f(Math.sin(a), Math.cos(a), a, i); } };
/** Арка от клиновидни камъни: полукръг с радиус r около (x, y, z). */
const archOf = (g, x, y, z, r, d, n = 9, t = 0.5) => { for (let i = 0; i < n; i++) { const a = -PI / 2 + (i + 0.5) / n * PI; g.push(x + Math.sin(a) * r, y + Math.cos(a) * r, z, 0, 0, -a); g.box(r * PI / n + 0.06, t, d, 0, 0, 0, { bottom: true }); g.pop(); } };

export const tenBuildings = ({ B, door, win, column, fire, smoke, flag, post, hull }) => ({
  // ---- Одесос
  /** Старите римски терми: високи тухлени сводове без покрив, обрасли с трева. */
  great_baths(g, p, R) {
    const { w, d, h } = p; g.mat('ashlar', '#cbbfa8', 0, 0.3).box(w, 0.8, d, 0, -0.5, 0);
    for (const [i, z] of [-d / 2 + 0.8, d / 2 - 0.8].entries()) { const n = 3, q = w / n; for (let k = 0; k <= n; k++) { const x = -w / 2 + k * q, H = h * (i ? 0.72 : 1) * (0.82 + R() * 0.18); g.mat('roman', '#f0dcc6', 0, 0.22).box(1.7, H, 1.5, Math.max(-w / 2 + 0.85, Math.min(w / 2 - 0.85, x)), 0.2, z); g.mat('ashlar', '#d8ccb6', 0, 0.3).box(2, 0.4, 1.8, Math.max(-w / 2 + 1, Math.min(w / 2 - 1, x)), h * 0.42, z, { bottom: true }); }
      g.mat('roman', '#e8b898', 0, 0.3); for (let k = 0; k < n; k++) if (i === 0 || k !== 1) archOf(g, -w / 2 + (k + 0.5) * q, h * 0.44, z, q / 2 - 0.9, 1.3); if (!i) for (let k = 0; k < 5; k++) g.box(w / 5 + 0.05, 1 + R() * 1.7, 1.2, -w / 2 + (k + 0.5) * w / 5, h * 0.78, z); }
    for (const s of [1, -1]) { g.mat('roman', '#f0dcc6', 0, 0.22); for (let k = 0; k < 4; k++) g.box(1.1, h * (0.75 - k * 0.12 + R() * 0.1), d / 4 + 0.05, s * (w / 2 - 0.6), 0.2, -d / 2 + (k + 0.5) * d / 4); }
    for (let i = 0; i < 9; i++) g.mat('dirt', '#76884a', 0, 0.5).rock(0.5 + R() * 0.4, 0.3, 0.45, R, { x: (R() - 0.5) * w * 0.9, z: -d / 2 + 0.8, y: h * 0.9 + R() * 0.8, det: 0 });
    g.mat('plaster', '#4f8f98', 0.05, 0.3).box(w * 0.44, 0.05, d * 0.3, 0, 0.34, 0); g.mat('marble', '#ece4d4', 0, 0.3); for (const s of [1, -1]) g.box(w * 0.5, 0.3, 0.4, 0, 0.3, s * d * 0.17).box(0.4, 0.3, d * 0.36, s * w * 0.24, 0.3, 0); for (const s of [1, -1]) column(g, s * w * 0.32, d * 0.18, s > 0 ? 4.6 : 2, 0.3, s < 0);
  },
  /** Корабостроителница: недовършен кораб върху подпори. */
  slipway(g, p, R) {
    const L = p.d * 0.42, W = p.w * 0.34; g.mat('logs', DWOOD, 0, 0.5); for (let i = 0; i < 6; i++) g.box(p.w * 0.8, 0.26, 0.34, 0, 0.05, -p.d * 0.4 + i * p.d * 0.16); for (const s of [1, -1]) for (let i = 0; i < 4; i++) g.beam([s * p.w * 0.46, 0, -L * 0.7 + i * L * 0.45], [s * W * 0.9, 2.1, -L * 0.7 + i * L * 0.45], 0.11, 0.09, 5);
    g.push(0, 0.6, 0); hull(g, L, W, 1.9, '#d8a870'); g.mat('logs', '#c08a58', 0, 0.5); for (let i = 0; i < 7; i++) { const z = -L * 0.66 + i * L * 0.22, k = Math.sqrt(Math.max(0.1, 1 - (z / L) ** 2)); for (const s of [1, -1]) g.beam([s * W * 0.82 * k, 1.3, z], [s * W * 1.02 * k, 3.1, z], 0.1, 0.07, 5); } g.pop();
    g.mat('planks', '#d0a878', 0, 0.5); for (let i = 0; i < 5; i++) g.box(0.5, 0.12, 5, p.w * 0.42 - (i % 2) * 0.3, 0.1 + i * 0.13, L * 0.1, { bottom: true });
  },
  // ---- Доростол, Бонония, Приста: крайдунавската граница
  /** Държавна житница: дълга сграда с контрафорси и тесни отвори, вдигната на пода. */
  horreum(g, p) {
    const { w, d, h } = p, y = h * 0.6; g.mat('ashlar', '#d0c4ae', 0, 0.3).box(w, 1.3, d, 0, -0.4, 0); g.mat('roman', '#f4e4d0', 0, 0.22).box(w - 0.6, y, d - 0.6, 0, 0.8, 0, { top: false }); g.mat('ashlar', '#ddd0ba', 0, 0.3); for (const s of [1, -1]) for (let i = 0; i < 6; i++) g.box(0.7, y * 0.86, 0.8, s * (w / 2 - 0.1), 0, -d * 0.42 + i * d * 0.168, { t: 0.7 });
    g.mat('tiles', '#ffffff', 0, 0.4).gable(w - 0.6, h - y - 0.8, d - 0.6, y + 0.8, 0.6, 0.24); g.mat('roman', '#f4e4d0', 0, 0.22).gableEnds(w - 0.6, h - y - 0.95, d - 0.6, y + 0.8); g.mat('marble', '#3a3028'); for (const s of [1, -1]) for (let i = 0; i < 5; i++) g.box(0.1, 0.9, 0.24, s * (w / 2 - 0.29), y * 0.62, -d * 0.336 + i * d * 0.168);
    g.push(0, 0.85, d / 2 - 0.3); door(g, 0, 0.05, 2.3, 2.7); g.mat('planks', '#b08a62', 0, 0.5).box(3.6, 0.18, 1.8, 0, -0.12, 0.9, { bottom: true }); g.pop(); g.mat('hide', '#e6d2a4', 0, 0.8); for (const [x, q] of [[-1.5, 0], [-2.1, 0.2], [-1.8, -0.4]]) g.lathe([[0.36, 0], [0.42, 0.4], [0.26, 0.74], [0.12, 0.86]], 9, x, 0.9, d / 2 + 0.5 + q);
  },
  /** Казарма: дълга ниска сграда с навес, щитове и копия по стената. */
  barracks(g, p) {
    const { w, d, h } = p, y = h * 0.56; g.mat('ashlar', '#cfc4b0', 0, 0.3).box(w, 0.6, d, 0, -0.3, 0); g.mat('plaster', '#f0dcba', 0, 0.25).box(w, y, d - 2, 0, 0.3, -1, { top: false }); g.mat('plaster', '#a8433a', 0, 0.3).box(w + 0.04, 0.9, d - 1.96, 0, 0.3, -1, { top: false });
    g.push(0, 0, -1, PI / 2); g.mat('tiles', '#fff0e0', 0, 0.42).gable(d - 2, h - y - 0.3, w, y + 0.3, 0.4, 0.2); g.mat('plaster', '#f0dcba', 0, 0.25).gableEnds(d - 2, h - y - 0.45, w, y + 0.3); g.pop();
    const z = d / 2 - 0.3, n = Math.round(w / 2.6); g.mat('logs', '#9a5a3a', 0, 0.5); for (let i = 0; i <= n; i++) post(g, -w / 2 + 0.2 + i * (w - 0.4) / n, z, 2.7, 0.13); g.box(w, 0.24, 0.24, 0, 2.7, z); g.mat('tiles', '#fff0e0', 0, 0.42).sheet([-w / 2 - 0.2, 2.8, z + 0.4], [w / 2 + 0.2, 2.8, z + 0.4], [w / 2 + 0.2, y + 0.5, d / 2 - 2.05], [-w / 2 - 0.2, y + 0.5, d / 2 - 2.05]);
    for (let i = 0; i < n; i++) { const x = -w / 2 + 0.2 + (i + 0.5) * (w - 0.4) / n; if (i % 2) { g.push(x, 1.5, d / 2 - 1.93, 0, PI / 2); g.mat('hide', i % 4 === 1 ? RED : BLUE, 0, 0.6).cyl(0.5, 0.46, 0.1, 14); g.mat('marble', GOLD, 0.1).cyl(0.13, 0.06, 0.2, 8); g.pop(); g.mat('logs', DWOOD).beam([x + 0.7, 0.3, d / 2 - 1.6], [x + 0.62, 2.6, d / 2 - 1.95], 0.035, 0.03, 4); } else { g.push(0, 0.3, d / 2 - 2); door(g, x, 0.03, 1.1, 2); g.pop(); } }
  },
  /** Щаб на крепостта: двор с колони, а зад него висока зала с орел. */
  principia(g, p) {
    const { w, d, h } = p; g.mat('ashlar', '#d6cbb8', 0, 0.3).box(w, 0.8, d, 0, -0.4, 0); g.push(0, 0.4, 0); const hz = -d * 0.27, hd = d * 0.44, y = h * 0.62; g.mat('roman', '#fff2e2', 0, 0.22).box(w - 0.6, y, hd, 0, 0, hz, { top: false }); g.push(0, 0, hz, PI / 2); g.mat('tiles', '#ffffff', 0, 0.4).gable(hd, h - y - 0.4, w - 0.6, y, 0.5, 0.24); g.mat('roman', '#fff2e2', 0, 0.22).gableEnds(hd, h - y - 0.55, w - 0.6, y); g.pop();
    const zf = hz + hd / 2; g.push(0, 0, zf); door(g, 0, 0.05, 2.2, 3.2); g.pop(); for (const x of [-0.36, -0.2, 0.2, 0.36]) win(g, x * w, y * 0.55, zf + 0.02, 0, 0.8, 1.5, true);
    for (const s of [1, -1]) { for (let i = 0; i < 4; i++) column(g, s * w * 0.4, zf + 1 + i * (d / 2 - zf - 1.4) / 3, 3.2, 0.24); g.mat('marble', '#f4ecdc', 0, 0.3).box(0.6, 0.36, d / 2 - zf, s * w * 0.4, 3.2, (zf + d / 2) / 2, { bottom: true }); g.mat('tiles', '#fff0e0', 0, 0.42).box(1.9, 0.2, d / 2 - zf + 0.3, s * w * 0.42, 3.55, (zf + d / 2) / 2, { bottom: true }); }
    g.push(-w * 0.2, 0, d * 0.32, 0, 0, 0, 1); B.eagle_standard(g, { ...p, h: 6 }); g.pop(); g.push(w * 0.2, 0, d * 0.32); B.brazier(g, p); g.pop(); g.pop();
  },
  /** Каменоделска площадка: недодялани блокове, готови плочи и дървен кран. */
  stoneyard(g, p, R) {
    g.mat('dirt', '#c8bca4', 0, 0.3).box(p.w, 0.08, p.d, 0, 0, 0); for (let i = 0; i < 8; i++) g.mat('ashlar', ['#d8ccb8', '#e6dccb', '#c4b8a4'][i % 3], 0, 0.35).box(1 + R() * 0.7, 0.6 + R() * 0.5, 0.8 + R() * 0.5, -p.w * 0.36 + (i % 4) * p.w * 0.17, i < 4 ? 0.05 : 0.05, i < 4 ? -p.d * 0.3 : p.d * 0.05);
    g.mat('marble', '#f0e8da', 0, 0.3); for (let i = 0; i < 3; i++) { g.push(-p.w * 0.36 + i * 1.3, 0.05, p.d * 0.36, 0, -0.12); g.box(0.9, 1.6, 0.24); g.pop(); } g.cyl(0.42, 0.4, 2.6, 12, p.w * 0.05, 0.05, p.d * 0.34);
    const x = p.w * 0.34; g.mat('logs', '#a87a50', 0, 0.5).beam([x - 1.3, 0, 1], [x, 5, 0], 0.15, 0.11, 6).beam([x + 1.3, 0, 1], [x, 5, 0], 0.15, 0.11, 6).beam([x, 0, -2.2], [x, 5, 0], 0.1, 0.08, 5).beam([x - 0.95, 1.3, 0.75], [x + 0.95, 1.3, 0.75], 0.16, 0.16, 8); g.mat('hide', '#caa870').beam([x, 4.9, 0], [x, 2.2, 0.2], 0.03, 0.03, 4); g.mat('ashlar', '#e6dccb', 0, 0.35).box(1, 0.7, 0.8, x, 1.5, 0.2, { bottom: true });
  },
  /** Навес за кораби: „градът на шейсетте кораба“. */
  shipshed(g, p) {
    const { w, d, h } = p, n = 3, q = w / n; for (let i = 0; i <= n; i++) for (let k = 0; k < 4; k++) { const x = -w / 2 + 0.3 + i * (w - 0.6) / n, z = -d / 2 + 0.4 + k * (d - 0.8) / 3; g.mat('ashlar', '#d0c4ae', 0, 0.4).box(0.8, 0.8, 0.8, x, -0.2, z); g.mat('logs', '#a87a50', 0, 0.4); post(g, x, z, h * 0.58, 0.17, 0.5); }
    for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * q; g.push(x, 0, 0); g.mat('tiles', i % 2 ? '#fff0e0' : '#ffe4d0', 0, 0.42).gable(q - 0.2, h * 0.36, d, h * 0.62, 0.25, 0.18); g.mat('logs', DWOOD, 0, 0.5).box(q, 0.22, 0.24, 0, h * 0.58, d / 2 - 0.4).box(q, 0.22, 0.24, 0, h * 0.58, -d / 2 + 0.4); if (i !== 1 || p.v < 0.7) { g.push(0, 0.35, 0); hull(g, d * 0.38, q * 0.3, 1.3, ['#c89058', '#8ab0b8', '#d8a870'][i]); g.pop(); g.mat('logs', DWOOD); for (const z of [-2, 2]) g.box(q * 0.7, 0.3, 0.3, 0, 0, z); } g.pop(); }
  },
  /** Билкарска градина: лехи, плет и сушилня. */
  herbgarden(g, p, R) {
    const { w, d } = p; g.mat('bark', '#c49e78', 0, 0.7); for (const s of [1, -1]) for (const y of [0.25, 0.55]) { g.beam([-w / 2, y, s * d / 2 * (s > 0 ? 1 : 1)], [s > 0 ? -1 : w / 2, y, s * d / 2], 0.06, 0.05, 4).beam([s * w / 2, y, -d / 2], [s * w / 2, y, d / 2], 0.06, 0.05, 4); if (s > 0) g.beam([1, y, d / 2], [w / 2, y, d / 2], 0.06, 0.05, 4); }
    const cs = ['#7a9a4a', '#a88ac8', '#d8c050', '#5f8a50', '#c86a7a', '#8fae60']; for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) { const x = -w * 0.32 + i * w * 0.32, z = -d * 0.24 + k * d * 0.46; g.mat('dirt', '#8a6848', 0, 0.4).box(w * 0.26, 0.22, d * 0.34, x, 0, z); for (let j = 0; j < 9; j++) g.mat('dirt', cs[i + k * 3], 0, 1).rock(0.2 + R() * 0.12, 0.28, 0.2, R, { x: x + (R() - 0.5) * w * 0.2, z: z + (R() - 0.5) * d * 0.26, y: 0.3, det: 0 }); }
  },
  // ---- Сторгозия
  /** Стар дъб с пейки: тук родът решава. */
  great_oak(g, p, R) {
    const h = p.h; g.mat('bark', '#a88a6a', 0, 0.35).lathe([[1.9, -0.4], [1.25, 0.4], [1, 1.8], [0.95, 3.4], [0.6, 5.4], [0.25, h * 0.8]], 12); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, y = 3.2 + (i % 3) * 0.8, L = p.w * 0.36; g.beam([0, y, 0], [Math.sin(a) * L, y + 2.2, Math.cos(a) * L], 0.34, 0.12, 6); }
    for (let i = 0; i < 15; i++) { const a = i * 2.4, r = p.w * (0.12 + 0.3 * Math.sqrt((i % 11) / 11)); g.mat('dirt', ['#a8cc6a', '#bcd87a', '#98be60'][i % 3], 0, 0.7).rock(2.1 + R() * 0.7, 1.5, 2.1, R, { x: Math.sin(a) * r, z: Math.cos(a) * r, y: h * (0.66 + R() * 0.2) + (r < p.w * 0.2 ? 1.2 : 0), det: 2, wob: 0.35 }); }
    ring(8, (s, c, a, i) => { if (i === 0) return; g.push(s * 3.4, 0, c * 3.4, a); g.mat('logs', '#b08a62', 0, 0.5).box(1.9, 0.18, 0.5, 0, 0.42, 0, { bottom: true }); for (const x of [-0.7, 0.7]) g.box(0.2, 0.44, 0.4, x, 0, 0); g.pop(); }); g.mat('cloth', RED, 0, 1); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.box(0.12, 1, 0.03, Math.sin(a) * 2.6, 3.6, Math.cos(a) * 2.6, { bottom: true }); }
  },
  /** Грънчарска пещ с наредени гърнета. */
  kiln(g, p, R) {
    g.mat('roman', '#d8a078', 0, 0.35).lathe([[1.7, -0.2], [1.75, 0.8], [1.5, 1.8], [0.9, 2.6], [0.45, 2.9], [0.42, 3.4]], 16, 0, 0, -0.4); g.mat('marble', '#2a1810').box(0.9, 0.9, 0.3, 0, 0.1, 1.25); g.mat('rockface', '#ff7a28', 1, 1).box(0.6, 0.3, 0.1, 0, 0.12, 1.38); smoke(p, g, 0, 3.6, -0.4);
    for (let i = 0; i < 7; i++) { g.push(1.9 + (i % 2) * 0.5, 0, -1.2 + i * 0.42, R() * 6, 0, 0, 0.7 + R() * 0.4); g.mat('marble', ['#c8784c', '#b8683e', '#8a6a58'][i % 3], 0, 0.8).lathe([[0.18, 0], [0.32, 0.28], [0.26, 0.58], [0.17, 0.7], [0.22, 0.78]], 10); g.pop(); }
  },
  // ---- Зикидева
  /** Къща кула: каменно долу, дървен чардак горе. */
  towerhouse(g, p, R) {
    const { w, d, h } = p, y = h * 0.56; g.mat('ashlar', '#d2c6b0', 0, 0.32).box(w, y + 0.6, d, 0, -0.6, 0, { t: 0.94 }); g.mat('planks', '#a87a50', 0, 0.4).box(w + 1, 0.24, d + 1, 0, y, 0, { bottom: true }); g.mat('plaster', p.v < 0.5 ? '#fff0d8' : '#f2d2ac', 0, 0.25).box(w * 0.92, h * 0.2, d * 0.92, 0, y + 0.2, 0, { top: false });
    g.mat('logs', '#9a6e48', 0, 0.5); for (const x of [-1, 0, 1]) for (const z of [-1, 1]) g.box(0.18, h * 0.21, 0.18, x * (w / 2 + 0.3), y + 0.2, z * (d / 2 + 0.3)); for (const s of [1, -1]) { g.box(w + 0.9, 0.12, 0.12, 0, y + 1.1, s * (d / 2 + 0.36)).box(0.12, 0.12, d + 0.9, s * (w / 2 + 0.36), y + 1.1, 0); for (const x of [-0.36, 0.36]) g.beam([x * w, y - 1, s * d / 2 * 0.96], [x * w, y, s * (d / 2 + 0.45)], 0.09, 0.09, 4); }
    g.mat('tiles', '#ffffff', 0, 0.42).hip(w + 0.7, h * 0.22, d + 0.7, y + 0.2 + h * 0.21, 0.35); g.push(0, 0, d / 2); door(g, 0, 0.05, 1.2, 2.1); g.pop(); for (const s of [1, -1]) { win(g, s * w * 0.24, y + 0.7, d * 0.46, 0, 0.7, 0.9); win(g, s * w * 0.24, y * 0.6, d / 2 * 0.98, 0, 0.35, 0.7, true); } if (R() < 0.5) smoke(p, g, w * 0.2, h + 0.3, 0);
  },
  /** Водохранилище: каменен басейн под сводове с колони. */
  cistern(g, p) {
    const { w, d, h } = p; g.mat('ashlar', '#cbbfab', 0, 0.3).box(w, 0.7, d, 0, -0.35, 0, { top: false }); for (const s of [1, -1]) g.box(w, 1, 0.7, 0, 0, s * (d / 2 - 0.35)).box(0.7, 1, d, s * (w / 2 - 0.35), 0, 0); g.mat('plaster', '#3f8088', 0.06, 0.3).box(w - 1.2, 0.05, d - 1.2, 0, 0.6, 0);
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) column(g, -w * 0.42 + i * w * 0.28, s * (d / 2 - 0.45), h * 0.62, 0.26); g.mat('roman', '#e8c4a8', 0, 0.3); for (const s of [1, -1]) { for (let i = 0; i < 3; i++) archOf(g, -w * 0.28 + i * w * 0.28, h * 0.66, s * (d / 2 - 0.45), w * 0.12, 0.6, 7, 0.35); g.mat('ashlar', '#ddd0ba', 0, 0.3).box(w * 0.94, 0.5, 0.8, 0, h * 0.66 + w * 0.12 + 0.2, s * (d / 2 - 0.45), { bottom: true }); g.mat('roman', '#e8c4a8', 0, 0.3); }
  },
  // ---- Деултум
  /** Солници: плитки лехи с вода и бели купчини сол. */
  saltpans(g, p, R) {
    const { w, d } = p; g.mat('dirt', '#b8a486', 0, 0.3).box(w, 0.16, d, 0, 0, 0); for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) { const x = -w / 3 + i * w / 3, z = -d / 4 + k * d / 2; g.mat('plaster', i === 2 ? '#f4f2ea' : ['#8fb8b8', '#a8c8c4'][k], 0.05, 0.4).box(w / 3 - 0.6, 0.04, d / 2 - 0.6, x, 0.17, z); for (const s of [1, -1]) g.mat('planks', '#a8845c', 0, 0.6).box(w / 3 - 0.4, 0.26, 0.1, x, 0, z + s * (d / 4 - 0.25)); }
    for (let i = 0; i < 6; i++) g.mat('marble', '#ffffff', 0.04, 0.6).lathe([[0.7, 0.1], [0.4, 0.5], [0.05, 0.9]], 10, w * 0.24 + (i % 2) * 1.3, 0, -d * 0.4 + i * d * 0.16); g.mat('logs', DWOOD).beam([-w * 0.1, 0.2, d * 0.1], [w * 0.12, 1.1, d * 0.3], 0.04, 0.03, 4);
  },
  /** Огнището на нестинарите: кръг от жарава, камъни и седалки. */
  fire_circle(g, p, R) {
    const r = p.w / 2; g.mat('dirt', '#a88a68', 0, 0.3).cyl(r, r, 0.06, 28, 0, 0, 0, { ao: 1 }); g.mat('dirt', '#4a342a', 0, 0.4).cyl(r * 0.5, r * 0.5, 0.05, 24, 0, 0.05, 0, { ao: 1 }); for (let i = 0; i < 46; i++) { const a = i * 2.4, q = r * 0.46 * Math.sqrt(i / 46); g.mat('rockface', i % 3 ? '#ff6a1e' : '#ffb040', 0.9, 1).rock(0.24, 0.1, 0.24, R, { x: Math.sin(a) * q, z: Math.cos(a) * q, y: 0.12, det: 0, ao: 1 }); }
    ring(16, (s, c) => g.mat('rockface', '#b0a698', 0, 0.5).rock(0.42, 0.34, 0.42, R, { x: s * r * 0.56, z: c * r * 0.56, y: 0.14, det: 1 })); ring(6, (s, c, a, i) => { if (!i) return; g.push(s * r * 0.86, 0, c * r * 0.86, a); g.mat('bark', '#a88560', 0, 0.5).box(2.2, 0.42, 0.5, 0, 0, 0); g.pop(); }); ring(4, (s, c) => { g.push(s * r * 0.72, 0, c * r * 0.72); post(g.mat('logs', '#7a5434'), 0, 0, 2.7, 0.09); g.mat('shevitsa', '#ffffff', 0, 0.8).cyl(0.13, 0.13, 0.7, 8, 0, 1.7, 0, { cap: false }); fire(p, g, 0, 2.6, 0, 0.35); g.pop(); }, PI / 4);
  },
  // ---- Берое, Филипопол
  /** Античен театър: редове седалки в полукръг и сцена с колони; събран е отпред. */
  theatre(g, p, R) {
    const r = p.w / 2, n = Math.round(r / 1.3), z0 = p.d / 2 - r * 0.42; g.push(0, 0, z0); const a0 = PI / 2 + 0.1, a1 = PI * 1.5 - 0.1;
    for (let i = 0; i < n; i++) { const q = r * 0.4 + i * r * 0.6 / n, y = 0.3 + (i + 1) * p.h / n * 0.72; g.mat('marble', i % 2 ? '#f2eadb' : '#e2d8c6', 0, 0.3).lathe([[q, y - p.h / n * 0.72 - 0.2], [q, y], [q + r * 0.6 / n + 0.02, y]], 30, 0, 0, 0, { a0, a1, ao: 0.8 }); }
    g.mat('ashlar', '#d2c6b0', 0, 0.3).cyl(r, r, p.h * 0.72 + 0.6, 30, 0, -0.3, 0, { cap: false, a0, a1 }); for (const s of [1, -1]) g.box(r * 0.6, p.h * 0.5, 0.5, s * r * 0.7, -0.2, 0.05, { t: 0.98 }); for (const a of [PI * 0.72, PI, PI * 1.28]) for (let i = 0; i < n; i++) { const q = r * 0.42 + i * r * 0.6 / n; g.mat('ashlar', '#c4b8a2', 0, 0.4); g.push(Math.sin(a) * q, 0.3 + (i + 0.5) * p.h / n * 0.72, Math.cos(a) * q, a); g.box(0.9, 0.35, 0.5); g.pop(); }
    g.mat('plaster', '#d8c4a4', 0, 0.3).cyl(r * 0.4, r * 0.4, 0.12, 24, 0, 0, 0); const zs = r * 0.36; g.mat('ashlar', '#ddd2be', 0, 0.3).box(r * 1.35, 0.8, 1.7, 0, -0.1, zs); for (let i = 0; i < 6; i++) { if (i === 2 || i === 3) continue; column(g, -r * 0.56 + i * r * 0.224, zs, i === 5 ? 2.2 : 4, 0.26, i === 5); } g.mat('marble', '#f4ecdc', 0, 0.3).box(r * 0.36, 0.4, 0.8, -r * 0.45, 4.6, zs, { bottom: true }); g.pop();
  },
  /** Лозе на колове. */
  vineyard(g, p, R) {
    const { w, d } = p, n = Math.round(w / 1.7); g.mat('dirt', '#a88460', 0, 0.35).box(w, 0.1, d, 0, 0, 0); for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * w / n; g.mat('logs', DWOOD, 0, 0.6); for (let k = 0; k < 4; k++) post(g, x, -d * 0.44 + k * d * 0.293, 1.5, 0.05); g.beam([x, 1.3, -d * 0.44], [x, 1.3, d * 0.44], 0.03, 0.03, 4); for (let k = 0; k < 7; k++) { const z = -d * 0.42 + k * d * 0.14; g.mat('dirt', k % 2 ? '#6f8f3e' : '#86a048', 0, 0.9).rock(0.36, 0.5, 0.5, R, { x, z, y: 0.95, det: 1 }); if (k % 2) g.mat('marble', '#5a2a58', 0, 1).lathe([[0.02, 0.35], [0.13, 0.6], [0.02, 0.72]], 6, x + 0.3, 0, z); } }
  },
  /** Дълга колонада с магазинчета. */
  stoa(g, p) {
    const { w, d, h } = p, n = Math.round(w / 2.4), y = h * 0.66; g.mat('ashlar', '#d6cbb8', 0, 0.3).box(w, 0.6, d, 0, -0.25, 0); g.mat('plaster', '#f6e0bc', 0, 0.25).box(w, y, d * 0.5, 0, 0.3, -d * 0.25, { top: false }); g.mat('plaster', '#a8433a', 0, 0.3).box(w + 0.04, 1, d * 0.5 + 0.04, 0, 0.3, -d * 0.25, { top: false }); for (let i = 0; i <= n; i++) column(g, -w / 2 + 0.4 + i * (w - 0.8) / n, d / 2 - 0.45, y - 0.3, 0.24);
    g.mat('marble', '#f8f0e0', 0, 0.3).box(w, 0.4, 0.7, 0, y, d / 2 - 0.45, { bottom: true }); g.push(0, 0, 0, PI / 2); g.mat('tiles', '#ffffff', 0, 0.42).gable(d, h - y - 0.4, w, y + 0.4, 0.3, 0.2); g.mat('plaster', '#f6e0bc', 0, 0.25).gableEnds(d - 0.1, h - y - 0.55, w, y + 0.4); g.pop(); for (let i = 0; i < n; i += 2) { g.push(0, 0.3, 0); door(g, -w / 2 + 0.4 + (i + 0.5) * (w - 0.8) / n, 0.03, 1.4, 2.1); g.pop(); }
  },
  // ---- Сердика
  /** Ротондата: кръгла тухлена сграда с купол и четири ниши. */
  rotunda(g, p) {
    const { w, h } = p, r = w * 0.36, y = h * 0.56; g.mat('ashlar', '#d2c6b0', 0, 0.3).box(w, 0.7, w, 0, -0.4, 0).box(w * 0.86, h * 0.34, w * 0.86, 0, 0.2, 0); g.mat('roman', '#ffe8d4', 0, 0.22).box(w * 0.84, h * 0.34, w * 0.84, 0, 0.3, 0); g.mat('tiles', '#fff0e0', 0, 0.42).lathe([[w * 0.5, h * 0.36], [r, h * 0.44]], 28); g.mat('roman', '#ffdcc0', 0, 0.22).cyl(r, r, y - h * 0.3, 28, 0, h * 0.34, 0, { cap: false });
    ring(8, (s, c, a) => win(g, s * r, h * 0.47, c * r, a, 0.8, 1.6, true)); g.mat('marble', '#f4ecdc', 0, 0.3).cyl(r + 0.25, r + 0.25, 0.35, 28, 0, h * 0.34 + y - h * 0.3, 0); const y1 = h * 0.34 + y - h * 0.3 + 0.35; g.mat('tiles', '#ffffff', 0, 0.42).lathe(Array.from({ length: 8 }, (_, i) => { const a = i / 7 * PI / 2 * 0.98; return [Math.cos(a) * (r + 0.1), y1 + Math.sin(a) * (h - y1 - 0.6)]; }), 28);
    g.mat('marble', GOLD, 0.2).box(0.12, 1.3, 0.12, 0, h - 0.7, 0).box(0.75, 0.12, 0.12, 0, h + 0.05, 0); const z = w * 0.43; for (const x of [-1.9, 1.9]) column(g, x, z + 0.9, 3.2, 0.26); g.mat('tiles', '#ffffff', 0, 0.42); g.push(0, 0, z + 0.4); g.gable(4.8, 1.4, 1.9, 3.7, 0.2, 0.2); g.mat('marble', '#f4ecdc', 0, 0.3).gableEnds(4.7, 1.3, 1.8, 3.7); g.pop(); g.push(0, 0.2, z); door(g, 0, 0.05, 1.8, 2.9); g.pop();
  },
});
