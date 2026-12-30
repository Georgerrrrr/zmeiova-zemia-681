// Общ материал за всички герои, зверове и постройки: цвят по върхове × слой от масив процедурни текстури
// (шевици, плетена ризница, ламели, козина, вълна, кожа, дърво, люспи...). Един шейдър, без превключване на текстури.
import { kosi, kosiLoaded } from './models-kosi.js';
import * as THREE from 'three';
import { rnd } from './models-geo.js';
import { PARTV, BODYG } from './models-skin.js';

export const L = { plain: 0, wool: 1, shev1: 2, shev2: 3, mail: 4, lamellar: 5, fur: 6, leather: 7, sash: 8, wood: 9, scales: 10, hair: 11, metal: 12, stone: 13, bone: 14, rug: 15, thatch: 16, skin: 17, planks: 18, wall: 19, felt: 20, feather: 21, tiles: 22, shev3: 23,
  linen: 24, fleece: 25, bark: 26, hide: 27, strand: 28, furc: 29, web: 30,
  brocade: 31, suede: 32, boucle: 33,
  eye: 34, eyefx: 35 }; // brocade, suede и boucle имат снимка само в HD; без нея ползват лен, кожа и вълна. eye: окото, на високо го рисува шейдърът; eyefx: блясък и сияние от геометрия, на високо ги няма
const LAYERS = 31, CARD = L.strand; // strand и furc имат прозрачност (кичури)
let S = 256, tex = null, ntex = null, photos = null;

/** Кръстата бродерия: шарка от низове, всяка клетка е бод. */
function stitch(g, rows, pal, bg, y0 = 0, h = S) {
  g.fillStyle = bg; g.fillRect(0, y0, S, h);
  const H = rows.length, W = rows[0].length, cy = h / H, rep = Math.max(1, Math.round(S / cy / W)), cx = S / (W * rep);
  for (let r = 0; r < rep; r++) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const c = pal[rows[j][i]]; if (!c) continue; const x = (r * W + i) * cx, y = y0 + j * cy;
    g.fillStyle = c; g.fillRect(x + cx * 0.04, y + cy * 0.04, cx * 0.96, cy * 0.96); g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(x + cx * 0.7, y, cx * 0.3, cy);
  }
}
const mirror = (rows) => rows.map((r) => r + [...r].reverse().slice(1, -1).join(''));
const SH1 = mirror(['rrrrrrrrr', '.........', 'k...r...k', '.k.rrr.k.', '..rrkrr..', '.rrk.krr.', 'rrk.r.krr', 'rk.rrr.kr', 'k.rrgrr.k', 'rk.rrr.kr', 'rrk.r.krr', '.rrk.krr.', '..rrkrr..', '.k.rrr.k.', 'k...r...k', '.........', 'rrrrrrrrr']);
const SH2 = mirror(['rrrrrrr', 'gygygyg', 'rrrrrrr', '...k...', '..krk..', 'k.krk.k', 'rkkrkkr', 'grrrrrg', 'yrgygry', 'grrrrrg', 'rkkrkkr', 'k.krk.k', '..krk..', '...k...', 'rrrrrrr', 'gygygyg', 'rrrrrrr']);
const SH3 = mirror(['bbbbbbb', '.......', 'b..o..b', '.boob..', '.bo.ob.', 'bo.b.ob', 'o.bbb.o', 'bo.b.ob', '.bo.ob.', '.boob..', 'b..o..b', '.......', 'bbbbbbb']);
const RUG = mirror(['rrrrrrrrrrrr', 'kkkkkkkkkkkk', 'yryryryryryr', 'kkkkkkkkkkkk', 'rrrrrrrrrrrk', 'rrrrrrrrrrkw', 'rrrrrrrrrkwb', 'rrryrrrrkwbb', 'rryyyrrkwbby', 'rrryrrkwbbyy', 'rrrrrkwbbyyg', 'rrrryrkwbbyy', 'rrryyyrkwbby', 'rrrryrrrkwbb', 'rrrrrrrrrkwb', 'rrrrrrrrrrkw', 'rrrrrrrrrrrk', 'kkkkkkkkkkkk', 'yryryryryryr', 'kkkkkkkkkkkk']);

function paint(k, g, R) {
  const fill = (c) => { g.fillStyle = c; g.fillRect(0, 0, S, S); };
  const speck = (n, a, r = 1.5, light = 0.5) => { for (let i = 0; i < n; i++) { g.fillStyle = R() < light ? `rgba(255,255,255,${a * R()})` : `rgba(0,0,0,${a * R()})`; g.fillRect(R() * S, R() * S, r * (0.5 + R()), r * (0.5 + R())); } };
  const s = S / 256; const wrap = (f) => { for (const dx of [0, S]) for (const dy of [0, S]) { g.save(); g.translate(-dx, -dy); f(); g.restore(); } };
  g.lineCap = 'round';
  switch (k) {
    case L.plain: fill('#f2f2f2'); speck(3000, 0.07, 2 * s); break;
    case L.wool: case L.felt: fill('#e2e2e2'); for (let y = 0; y < S; y += 8 * s) for (let x = 0; x < S; x += 8 * s) { const q = ((x + y) / (8 * s)) & 1; g.fillStyle = q ? 'rgba(255,255,255,.45)' : 'rgba(0,0,0,.10)'; g.fillRect(x, y, 7 * s, 7 * s); } speck(k === L.felt ? 5000 : 2500, 0.16, 3 * s); break;
    case L.shev1: stitch(g, SH1, { r: '#b01818', k: '#241313', g: '#c98a1c' }, '#f3ead8'); break;
    case L.shev2: stitch(g, SH2, { r: '#a81c1c', k: '#1d1a1a', g: '#2f6b35', y: '#dba32a' }, '#f3ead8'); break;
    case L.shev3: stitch(g, SH3, { b: '#20386e', o: '#b5482a' }, '#f1e9d8'); break;
    case L.rug: stitch(g, RUG, { r: '#9c2020', k: '#1b1616', y: '#d9a02c', w: '#efe3c8', b: '#24446a', g: '#3c6b34' }, '#9c2020'); break;
    case L.mail: { fill('#3c3f44'); const n = 16, c = S / n; for (let y = -1; y <= n; y++) for (let x = -1; x <= n; x++) { const X = (x + ((y & 1) ? 0.5 : 0)) * c + c / 2, Y = y * c + c / 2; g.strokeStyle = '#1a1c20'; g.lineWidth = 4.6 * s; g.beginPath(); g.ellipse(X, Y, c * 0.42, c * 0.5, 0, 0, 7); g.stroke(); g.strokeStyle = '#d6dae0'; g.lineWidth = 2.5 * s; g.beginPath(); g.ellipse(X, Y - 0.6 * s, c * 0.42, c * 0.5, 0, 0, 7); g.stroke(); } break; }
    case L.lamellar: { fill('#2a2622'); const nx = 8, ny = 4, w = S / nx, h = S / ny; for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const gr = g.createLinearGradient(x * w, 0, x * w + w, 0); gr.addColorStop(0, '#8b8b8b'); gr.addColorStop(0.35, '#ffffff'); gr.addColorStop(1, '#7a7a7a'); g.fillStyle = gr; g.beginPath(); g.roundRect(x * w + 1.2 * s, y * h + 1.5 * s, w - 2.4 * s, h - 3 * s, [3 * s, 3 * s, 12 * s, 12 * s]); g.fill(); g.fillStyle = 'rgba(120,20,15,.95)'; g.fillRect(x * w + w * 0.36, y * h + 7 * s, w * 0.28, 9 * s); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x * w, y * h + h - 5 * s, w, 5 * s); } break; }
    case L.fur: { fill('#c4c4c4'); for (let i = 0; i < 2600; i++) { const x = R() * S * 1.2, y = R() * S * 1.2, l = (14 + R() * 26) * s, v = R(); g.strokeStyle = v < 0.45 ? `rgba(30,26,22,${0.12 + R() * 0.26})` : `rgba(255,255,255,${0.15 + R() * 0.45})`; g.lineWidth = (1 + R() * 1.8) * s; const dx = (R() - 0.5) * 12 * s; wrap(() => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + dx, y + l * 0.5, x + dx * 0.4, y + l); g.stroke(); }); } break; }
    case L.hair: { fill('#b4b4b4'); for (let i = 0; i < 260; i++) { const x = R() * S, w = (1 + R() * 5) * s; g.strokeStyle = R() < 0.5 ? `rgba(0,0,0,${R() * 0.33})` : `rgba(255,255,255,${R() * 0.5})`; g.lineWidth = w; for (const d of [0, S, -S]) { g.beginPath(); g.moveTo(x + d, 0); g.bezierCurveTo(x + d + 8 * s, S * 0.3, x + d - 8 * s, S * 0.7, x + d, S); g.stroke(); } } break; }
    case L.leather: fill('#dcdcdc'); for (let i = 0; i < 900; i++) { const x = R() * S * 1.1, y = R() * S * 1.1, r = (3 + R() * 9) * s; g.strokeStyle = `rgba(0,0,0,${0.05 + R() * 0.12})`; g.lineWidth = 1.2 * s; wrap(() => { g.beginPath(); g.arc(x, y, r, R() * 6, R() * 6 + 2); g.stroke(); }); } speck(1500, 0.14, 3 * s); break;
    case L.sash: { const C = ['#9c1c1c', '#c8322a', '#1f1616', '#d9a02c', '#9c1c1c', '#f0e6cf', '#2c5a34', '#c8322a']; const h = S / C.length; C.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * h, S, h); }); for (let x = 0; x < S; x += 5 * s) { g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x, 0, 2 * s, S); } break; }
    case L.wood: case L.planks: { fill('#d2d2d2'); const n = k === L.planks ? 4 : 1; for (let i = 0; i < 190; i++) { const x = R() * S; g.strokeStyle = R() < 0.6 ? `rgba(0,0,0,${R() * 0.28})` : `rgba(255,255,255,${R() * 0.35})`; g.lineWidth = (0.8 + R() * 3) * s; for (const d of [0, S, -S]) { g.beginPath(); g.moveTo(x + d, 0); g.bezierCurveTo(x + d + 10 * s * (R() - 0.5), S / 3, x + d - 10 * s * (R() - 0.5), S * 0.66, x + d, S); g.stroke(); } } for (let i = 0; i < 4; i++) { const x = R() * S, y = R() * S; for (let r = 9; r > 1; r -= 2.5) { g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1.4 * s; g.beginPath(); g.ellipse(x, y, r * s * 0.6, r * s, 0, 0, 7); g.stroke(); } } if (n > 1) for (let i = 0; i < n; i++) { g.fillStyle = 'rgba(0,0,0,.72)'; g.fillRect(i * S / n, 0, 4 * s, S); g.fillStyle = `rgba(0,0,0,${R() * 0.2})`; g.fillRect(i * S / n, 0, S / n, S); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(i * S / n + 4 * s, 0, 2 * s, S); } break; }
    case L.scales: { fill('#4a4a4a'); const n = 8, c = S / n; for (let y = -1; y <= n * 2 + 1; y++) for (let x = -1; x <= n; x++) { const X = (x + ((y & 1) ? 0.5 : 0)) * c + c / 2, Y = y * c / 2; const gr = g.createRadialGradient(X, Y - c * 0.1, 1, X, Y, c * 0.62); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.6, '#c6c6c6'); gr.addColorStop(0.92, '#6a6a6a'); gr.addColorStop(1, '#2c2c2c'); g.fillStyle = gr; g.beginPath(); g.ellipse(X, Y, c * 0.5, c * 0.62, 0, 0, Math.PI); g.lineTo(X - c * 0.5, Y); g.fill(); } break; }
    case L.metal: fill('#e6e6e6'); for (let i = 0; i < 500; i++) { const x = R() * S, y = R() * S, r = (3 + R() * 10) * s; g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.06)'; wrap(() => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }); } break;
    case L.stone: fill('#cfcfcf'); speck(6000, 0.22, 4 * s); for (let i = 0; i < 26; i++) { g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 1.3 * s; let x = R() * S, y = R() * S; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 5; j++) { x += (R() - 0.5) * 50 * s; y += (R() - 0.5) * 50 * s; g.lineTo(x, y); } g.stroke(); } break;
    case L.bone: fill('#eeeeee'); speck(2600, 0.16, 3 * s, 0.2); for (let i = 0; i < 12; i++) { g.strokeStyle = 'rgba(70,50,20,.35)'; g.lineWidth = 1.2 * s; const x = R() * S, y = R() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 30 * s, y + R() * 40 * s); g.stroke(); } break;
    case L.thatch: { fill('#9a9a9a'); for (let r = 0; r < 4; r++) { const y0 = r * S / 4; for (let i = 0; i < 560; i++) { const x = R() * S, y = y0 + R() * 14 * s, l = (S / 4) * (0.8 + R() * 0.35); const v = 120 + R() * 135; g.strokeStyle = `rgba(${v},${v},${v},.7)`; g.lineWidth = (1 + R() * 1.6) * s; const d = (R() - 0.5) * 9 * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + d, y + l); g.stroke(); } g.fillStyle = 'rgba(0,0,0,.42)'; g.fillRect(0, y0, S, 7 * s); } break; }
    case L.skin: fill('#f2f2f2'); speck(9000, 0.07, 1.6 * s); for (let i = 0; i < 40; i++) { const x = R() * S, y = R() * S, r = (20 + R() * 40) * s; wrap(() => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, i % 2 ? 'rgba(255,225,215,.16)' : 'rgba(190,120,100,.07)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }); } break;
    case L.wall: { fill('#4c4a47'); let y = 0; while (y < S) { const h = Math.min(S - y, (38 + R() * 16) * s); let x = -R() * 30 * s; while (x < S) { const w = (40 + R() * 46) * s, v = 175 + R() * 70; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.roundRect(x + 2 * s, y + 2 * s, w - 4 * s, h - 4 * s, 8 * s); g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x + 7 * s, y + 4 * s, w - 16 * s, 3 * s); x += w; } y += h; } speck(4000, 0.2, 3 * s, 0.35); break; }
    case L.feather: { fill('#a8a8a8'); const n = 8, c = S / n; for (let y = -1; y <= n; y++) for (let x = -1; x <= n; x++) { const X = (x + ((y & 1) ? 0.5 : 0)) * c + c / 2, Y = y * c; const gr = g.createLinearGradient(0, Y, 0, Y + c * 1.5); gr.addColorStop(0, '#9a9a9a'); gr.addColorStop(0.75, '#f4f4f4'); gr.addColorStop(1, '#707070'); g.fillStyle = gr; g.beginPath(); g.moveTo(X - c * 0.5, Y); g.quadraticCurveTo(X - c * 0.5, Y + c * 1.1, X, Y + c * 1.4); g.quadraticCurveTo(X + c * 0.5, Y + c * 1.1, X + c * 0.5, Y); g.fill(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.2 * s; g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y + c * 1.35); g.stroke(); } break; }
    case L.tiles: { fill('#3c3c3c'); const nx = 6, ny = 4, w = S / nx, h = S / ny; for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const v = 170 + R() * 80; const gr = g.createLinearGradient(x * w, 0, x * w + w, 0); gr.addColorStop(0, '#555'); gr.addColorStop(0.5, `rgb(${v},${v},${v})`); gr.addColorStop(1, '#4a4a4a'); g.fillStyle = gr; g.fillRect(x * w + s, y * h, w - 2 * s, h - 3 * s); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x * w, y * h + h - 8 * s, w, 8 * s); } break; }
    case L.linen: fill('#e6e6e6'); for (let i = 0; i < S; i += 2) { g.fillStyle = `rgba(0,0,0,${0.03 + R() * 0.10})`; g.fillRect(i, 0, 1, S); g.fillRect(0, i, S, 1); } break;
    case L.fleece: { fill('#a8a8a8'); for (let i = 0; i < 900; i++) { const x = R() * S * 1.1, y = R() * S * 1.1, r = (5 + R() * 9) * s; wrap(() => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.55)'); q.addColorStop(0.7, 'rgba(230,230,230,.3)'); q.addColorStop(1, 'rgba(60,60,60,.25)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }); } break; }
    case L.bark: fill('#a0a0a0'); for (let i = 0; i < 260; i++) { const x = R() * S, y = R() * S, l = (20 + R() * 60) * s; g.strokeStyle = R() < 0.55 ? 'rgba(0,0,0,.45)' : 'rgba(255,255,255,.3)'; g.lineWidth = (1 + R() * 4) * s; wrap(() => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 8 * s, y + l); g.stroke(); }); } break;
    case L.hide: { fill('#dadada'); for (let i = 0; i < 9000; i++) { const x = R() * S, y = R() * S, l = (5 + R() * 9) * s; g.strokeStyle = R() < 0.5 ? `rgba(0,0,0,${0.05 + R() * 0.14})` : `rgba(255,255,255,${0.08 + R() * 0.25})`; g.lineWidth = (0.6 + R() * 0.7) * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 3 * s, y + l); g.stroke(); } break; }
    case L.strand: { // човешка коса: стотици тънки косъма на снопчета, всеки с друга дължина, затова връхчетата изтъняват, вместо да са отрязани
      g.clearRect(0, 0, S, S); g.lineCap = 'round'; const tuft = Array.from({ length: 26 }, () => [0.04 + 0.92 * R(), (R() - 0.5) * 0.05, 0.62 + 0.38 * R()]);
      for (let i = 0, n = 1150; i < n; i++) { const T = tuft[(R() * 26) | 0], under = i < n * 0.45, x0 = under ? 0.03 + 0.94 * R() : T[0] + (R() - 0.5) * 0.07, l = Math.min(0.985, (under ? 0.50 + 0.36 * R() : T[2] * (0.80 + 0.22 * R()))), bend = T[1] + (R() - 0.5) * 0.02, x1 = x0 + bend + (0.5 - x0) * 0.10, v = under ? 105 + R() * 60 : 150 + R() * 95, w = (under ? 1.5 : 1.05) * s * (0.6 + 0.8 * R()), m = 14; let px = x0 * S, py = 0;
        for (let j = 1; j <= m; j++) { const t = j / m, x = (x0 + (x1 - x0) * t * t + 0.006 * Math.sin(t * 5 + i)) * S, y = l * t * S, q = Math.min(255, v * (0.66 + 0.34 * Math.min(1, t * 3))) | 0; g.strokeStyle = `rgb(${q},${q},${q})`; g.lineWidth = Math.max(0.35 * s, w * (1 - 0.75 * t * t)); g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke(); px = x; py = y; } } break; }
    case L.furc: { // кичури: корен при v=0, връх при v=1
      g.clearRect(0, 0, S, S); const fur = k === L.furc, n = fur ? 210 : 230; for (let i = 0; i < n; i++) { const x0 = (0.06 + 0.88 * R()) * S, l = fur ? S * (0.45 + R() * 0.52) : S * (0.72 + R() * 0.27), v = Math.round((fur ? 125 : 165) + R() * (fur ? 120 : 75)), c = (x0 / S - 0.5), x1 = S * (0.5 + c * (fur ? 1.0 : 0.62)) + (R() - 0.5) * 26 * s, mx = x0 + (R() - 0.5) * 22 * s; const w = (fur ? 5.5 : 4.2) * s * (0.6 + R() * 0.7); const px = -(l) / Math.hypot(l, x1 - x0) * w / 2;
        const q = g.createLinearGradient(0, 0, 0, l), t = (u) => { const z = Math.min(255, v * u) | 0; return `rgb(${z},${z},${z})`; }; q.addColorStop(0, t(0.55)); q.addColorStop(0.4, t(1)); q.addColorStop(1, t(1.12)); g.fillStyle = q; g.beginPath(); g.moveTo(x0 + px, 0); g.quadraticCurveTo(mx + px, l * 0.55, x1, l); g.quadraticCurveTo(mx - px, l * 0.55, x0 - px, 0); g.fill(); } break; }
    case L.web: { fill('#d0d0d0'); for (let i = 0; i < 16; i++) { let x = R() * S, y = S; g.strokeStyle = `rgba(0,0,0,${0.18 + R() * 0.2})`; let w = (2 + R() * 4) * s; for (let j = 0; j < 10; j++) { const X = x + (R() - 0.5) * 34 * s, Y = y - S / 10; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); if (R() < 0.6) { g.lineWidth = w * 0.4; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + (R() - 0.5) * 70 * s, Y - 26 * s); g.stroke(); } x = X; y = Y; w *= 0.86; } } speck(3500, 0.12, 3 * s); break; }
    default: fill('#ffffff');
  }
}
// Сила на релефа и грапавост за слоевете, рисувани с код (снимките носят своя грапавост).
const REL = { [L.plain]: 0.25, [L.wool]: 1.7, [L.shev1]: 1.1, [L.shev2]: 1.1, [L.shev3]: 1.1, [L.mail]: 2.2, [L.lamellar]: 1.8, [L.fur]: 1.5, [L.leather]: 1.5, [L.sash]: 1.0, [L.wood]: 1.3, [L.scales]: 2.4, [L.hair]: 1.4, [L.metal]: 0.7, [L.stone]: 2.6, [L.bone]: 0.9, [L.rug]: 1.2, [L.thatch]: 1.6, [L.skin]: 0.55, [L.planks]: 1.6, [L.wall]: 1.6, [L.felt]: 1.5, [L.feather]: 1.5, [L.tiles]: 1.6, [L.linen]: 1.5, [L.fleece]: 2.4, [L.bark]: 3.2, [L.hide]: 0.8, [L.strand]: 0.28, [L.furc]: 0.6, [L.web]: 1.2 };
const RGH = { [L.mail]: 0.38, [L.lamellar]: 0.34, [L.metal]: 0.3, [L.scales]: 0.42, [L.skin]: 0.55, [L.bone]: 0.5, [L.leather]: 0.55, [L.hair]: 0.45, [L.strand]: 0.45, [L.hide]: 0.6, [L.plain]: 0.35, [L.web]: 0.5 };
/** Празна (черна) ли е картинката: видеодрайверът понякога връща нули, без да съобщи за грешка. d: RGBA. */
export const blank = (d) => { let s = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 97) { s += d[i] + d[i + 1] + d[i + 2]; n++; } return s / n < 24; };
export const matHealth = { photos: 0, bad: 0, retries: 0, hd: '' }; // влиза в доклада с F2
function fillLayer(k, g, data, nd, hb, usePhoto = true) {
  const n = S * S, o = k * n * 4, ph = usePhoto && photos && photos[k];
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); if (ph) g.drawImage(ph, 0, 0, S, S); else { if (k < CARD || k > CARD + 1) g.setTransform(1, 0, 0, -1, 0, S); paint(k, g, rnd(k * 77 + 5)); }
  const d = g.getImageData(0, 0, S, S).data; if (ph && blank(d)) { matHealth.bad++; return fillLayer(k, g, data, nd, hb, false); } // рисуваният материал вместо черно
  if (k === L.strand) for (let i = 0; i < n * 4; i += 4) if (d[i + 3] < 40) d[i] = d[i + 1] = d[i + 2] = 165; // прозрачното не е черно, иначе всеки кичур получава тъмен контур
  const r0 = (RGH[k] ?? 0.85) * 255;
  for (let i = 0, j = o; i < n; i++, j += 4) { const q = i * 4; if (ph) { data[j] = data[j + 1] = data[j + 2] = d[q]; data[j + 3] = 255; hb[i] = d[q + 2]; if (nd) nd[j + 2] = d[q + 1]; } else { data[j] = d[q]; data[j + 1] = d[q + 1]; data[j + 2] = d[q + 2]; data[j + 3] = d[q + 3]; hb[i] = (d[q] * 3 + d[q + 1] * 5 + d[q + 2] * 2) / 10; if (nd) nd[j + 2] = Math.min(255, r0 + (128 - hb[i]) * 0.12); } }
  if (!nd) return; const m = S - 1, z = REL[k] ?? 1;
  for (let y = 0; y < S; y++) { const a = y * S, u = ((y + 1) & m) * S, w = ((y - 1) & m) * S; for (let x = 0; x < S; x++) { const dx = (hb[a + ((x - 1) & m)] - hb[a + ((x + 1) & m)]) * z, dy = (hb[w + x] - hb[u + x]) * z, l = 127 / Math.sqrt(dx * dx + dy * dy + 16129), j = o + (a + x) * 4; nd[j] = 128 + dx * l; nd[j + 1] = 128 + dy * l; nd[j + 3] = hb[a + x]; } }
}
const arr = (d, srgb) => { const t = new THREE.DataArrayTexture(d, S, S, LAYERS); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = srgb ? 4 : 2; t.needsUpdate = true; return t; };
let MQ = 1; // 0 ниско: без релеф; 1 средно; 2 високо
const NONE = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 128]), 1, 1, 1); NONE.needsUpdate = true;
export const uni = { uTime: { value: 0 }, uRim: { value: 1 }, uGhost: { value: new THREE.Vector4(0, 0, 0, 0) }, tDetail: { value: null }, tNorm: { value: NONE }, tHd: { value: NONE }, tHdN: { value: NONE }, tHair: { value: NONE }, uHd: { value: 0 }, tFaceA: { value: null }, tFaceC: { value: NONE }, tFaceN: { value: NONE }, tBrow: { value: null }, tEye: { value: null }, uFace: { value: 0 }, tBody: { value: NONE }, uBody: { value: 0 } };
export function detailTexture() {
  if (tex) return tex; S = MQ ? 512 : 256;
  const data = new Uint8Array(S * S * 4 * LAYERS), nd = MQ ? new Uint8Array(S * S * 4 * LAYERS) : null, cv = document.createElement('canvas'), hb = new Float32Array(S * S); cv.width = cv.height = S; const g = cv.getContext('2d', { willReadFrequently: true });
  for (let k = 0; k < LAYERS; k++) fillLayer(k, g, data, nd, hb);
  uni.tDetail.value = tex = arr(data, true); if (nd) uni.tNorm.value = ntex = arr(nd, false); return tex;
}
/** Разчита снимка в обикновената памет и се уверява, че не е празна. Пробва няколко пъти и по два начина; не стане ли → null. */
async function sure(blob) {
  for (let i = 0; i < 5; i++) {
    if (i) { matHealth.retries++; await new Promise((r) => setTimeout(r, 120 * i)); }
    let im = null, url = null;
    try {
      if (i % 2) { im = new Image(); im.src = url = URL.createObjectURL(blob); await im.decode(); } else im = await createImageBitmap(blob, { colorSpaceConversion: 'none' });
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
      if (!blank(g.getImageData(0, 0, c.width, c.height).data)) return c;
    } catch { /* следващият опит */ } finally { im?.close?.(); if (url) URL.revokeObjectURL(url); }
  }
  return null;
}
/** Снимани материали (Poly Haven, CC0): R албедо, G грапавост, B височина. Липсват ли, остават рисуваните. */
let ml = null;
export const matsLoaded = () => ml || (ml = fetch(new URL('../../assets/models/mat.bin', import.meta.url)).then((r) => { if (!r.ok) throw new Error('mat ' + r.status); return r.arrayBuffer(); }).then(async (b) => {
  const n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), P = {}; await Promise.all(H.l.map(async ([k, o, l]) => { const c = await sure(new Blob([new Uint8Array(b, 4 + n + o, l)], { type: 'image/jpeg' })); if (c) { P[k] = c; matHealth.photos++; } })); photos = P; if (tex) rebuild(); return true;
}).catch((e) => { console.warn('Снимките на материалите не се заредиха, ползвам рисувани', e); return false; }));
function rebuild() { tex?.dispose(); ntex?.dispose(); tex = ntex = null; uni.tNorm.value = NONE; detailTexture(); }
/** Текстурите на моделираните прически: R яркост, G прозрачност. Размерът върви с качеството. */
let hairS = 0, hairT = null;
async function hairTex() {
  const K = kosi(), S = [256, 512, 1024, 1024][MQ] || 512; if (!K || hairS === S) return; hairS = S; const L = Object.values(K), D = new Uint8Array(S * S * 2 * L.length), cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d', { willReadFrequently: true });
  for (const e of L) { const c = await sure(new Blob([e.t], { type: 'image/webp' })); if (hairS !== S) return; if (!c) continue; g.clearRect(0, 0, S, S); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, S, S); const d = g.getImageData(0, 0, S, S).data; let o = e.i * S * S * 2; for (let y = S - 1; y >= 0; y--) for (let x = 0; x < S; x++) { const q = (y * S + x) * 4; D[o++] = d[q]; D[o++] = d[q + 1]; } }
  const t = new THREE.DataArrayTexture(D, S, S, L.length); t.format = THREE.RGFormat; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; uni.tHair.value = t; hairT?.dispose(); hairT = t;
}
export const hairLoaded = () => Promise.all([kosiLoaded().then(hairTex), browLoaded(), eyeLoaded()]);
// ---------- кожата на лицето: пори, устни и бръчки в разгъвката на главата (tools/skin/bake.py). Една и съща картинка служи и на прегледа, и на играта ----------
const FLAT = new THREE.DataTexture(new Uint8Array([128, 128, 255, 128]), 1, 1); FLAT.needsUpdate = true; uni.tFaceA.value = FLAT; let fl = 0;
/** Веждите (tools/lica/vezhdi.py): осем вида от истински косъмчета; шейдърът ги рисува в самата кожа. */
const BARE = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat); BARE.needsUpdate = true; uni.tBrow.value = BARE; let bw = null;
/** Ирисът и жилките (tools/lica/oko.py): ляво дискът на ириса, дясно бялото. Докато дойдат, окото е равно. */
const DULL = new THREE.DataTexture(new Uint8Array([128, 0, 90, 255]), 1, 1); DULL.needsUpdate = true; uni.tEye.value = DULL; let ew = null;
const eyeLoaded = () => ew || (ew = fetch(new URL('../../assets/hd/eye.webp', import.meta.url)).then((r) => { if (!r.ok) throw new Error('eye ' + r.status); return r.blob(); }).then(async (b) => {
  const c = await sure(b); if (!c) throw new Error('празна картинка'); const t = new THREE.DataTexture(new Uint8Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer), c.width, c.height); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; uni.tEye.value = t; return true;
}).catch((e) => { console.warn('Очите остават обикновени', e.message); return false; }));
export const browLoaded = () => bw || (bw = fetch(new URL('../../assets/hd/brow.webp', import.meta.url)).then((r) => { if (!r.ok) throw new Error('brow ' + r.status); return r.blob(); }).then(async (b) => {
  const c = await sure(b); if (!c) throw new Error('празна картинка'); const q = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, d = new Uint8Array(c.width * c.height); for (let i = 0; i < d.length; i++) d[i] = 255 - q[i * 4];
  const t = new THREE.DataTexture(d, c.width, c.height, THREE.RedFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; uni.tBrow.value = t; return true;
}).catch((e) => { console.warn('Веждите не се заредиха', e.message); return false; }));
function faceWant(l) {
  if (l <= fl) return; fl = l; const get = async (n) => { const r = await fetch(new URL(`../../assets/hd/face-${n}${l}.webp`, import.meta.url)); if (!r.ok) throw new Error('face ' + r.status); return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); };
  const set = (t) => { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }, flat = async (n) => { const t = new THREE.Texture(await get(n)); t.flipY = false; return set(t); };
  const pile = async (n) => { const b = await get(n), s = b.width, k = b.height / s, d = new Uint8Array(s * s * 4 * k), c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d', { willReadFrequently: true }); for (let i = 0; i < k; i++) { g.drawImage(b, 0, -i * s); d.set(g.getImageData(0, 0, s, s).data, i * s * s * 4); await new Promise((r) => setTimeout(r)); } b.close?.(); return set(new THREE.DataArrayTexture(d, s, s, k)); }; // слоевете са един под друг
  Promise.all([flat('a'), pile('c'), pile('n')]).then((T) => { if (l !== fl) { T.forEach((t) => t.dispose()); return; } [uni.tFaceA, uni.tFaceC, uni.tFaceN].forEach((k, i) => { const o = k.value; k.value = T[i]; if (o !== FLAT && o !== NONE) { o.dispose(); o.image.close?.(); } }); uni.uFace.value = 1; }).catch((e) => { if (l === fl) fl = uni.uFace.value ? 1 : 0; console.warn('Кожата на лицето остава обикновена', e.message); });
}
// ---------- кожата на тялото (tools/skin/body.py): два слоя, мъж и жена; цветът и наклонът са в една картинка ----------
let bl = 0;
function bodyWant(l) {
  if (l === bl) return; bl = l; if (!l) { uni.uBody.value = 0; if (uni.tBody.value !== NONE) uni.tBody.value.dispose(); uni.tBody.value = NONE; return; }
  const get = async (n) => { const r = await fetch(new URL(`../../assets/hd/body-${n}${l}.webp`, import.meta.url)); if (!r.ok) throw new Error('body ' + r.status); return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); };
  Promise.all([get('c'), get('n')]).then(async (P) => {
    const w = P[0].width, h = w / 2, d = new Uint8Array(w * h * 8), c = document.createElement('canvas'); c.width = w; c.height = h / 4; const g = c.getContext('2d', { willReadFrequently: true });
    for (let y = 0; y < h * 2; y += h / 4) { for (const [i, b] of P.entries()) { g.drawImage(b, 0, -y); const q = g.getImageData(0, 0, w, h / 4).data; for (let k = 0, o = y * w * 4 + i * 2; k < q.length; k += 4) { d[o + k] = q[k]; d[o + k + 1] = q[k + 1]; } } await new Promise((r) => setTimeout(r)); } // на части, за да не засече кадърът
    P.forEach((b) => b.close?.()); if (l !== bl) return; const t = new THREE.DataArrayTexture(d, w, h, 2); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; const o = uni.tBody.value; uni.tBody.value = t; uni.uBody.value = 1; if (o !== NONE) o.dispose();
  }).catch((e) => { if (l === bl) bl = 0; console.warn('Кожата на тялото остава обикновена', e.message); });
}
/** Ниво на материала: 'low' без релеф, 'medium', 'high'. */
export function setMatQuality(q) { const m = { low: 0, medium: 1, high: 2, ultra: 3 }[q] ?? 1; hdWant(Math.max(0, m - 1)); if (m > 1) faceWant(m - 1); bodyWant(Math.max(0, m - 1)); if (m === MQ) return; const re = !m !== !MQ; MQ = m; if (tex && re) rebuild(); if (hairT) hairTex(); bodyMaterial.needsUpdate = ghostMaterial.needsUpdate = flockMaterial.needsUpdate = true; }

// ---------- HD материали (високо и ултра): снимки и релеф с 2-3 пъти по-висока резолюция, свалят се след тръгването ----------
const HDL = [1, 20, 24, 7, 25, 26, 13, 12, 31, 32, 33, 2, 3, 23, 15, 8, 4, 5, 10, 17, 6, 27, 11]; // слой → място в HD масива; файлове chars-<слой>-{c,n}{1,2}.webp
const hdIx = Array.from({ length: 34 }, (_, k) => HDL.indexOf(k)), hd = { lvl: 0, gen: 0, q: [], left: 0, frame: -1, c: null, n: null, mix: 0, on: false, owner: 'main', tries: 0 };
// Прегледът на героя има свой WebGL рендър, а материалът е общ. HD масивите живеят само в един рендър (owner); другият рисува с обикновените, иначе част от слоевете
// отиват при единия, част при другия и героите излизат черни.
let drawing = 'main';
const hdShow = () => { const mine = hd.on && hd.owner === drawing; uni.tHd.value = mine ? hd.c : NONE; uni.tHdN.value = mine ? hd.n : NONE; uni.uHd.value = mine ? hd.mix : 0; };
export const drawPreview = (who, draw) => { drawing = who; hdShow(); try { draw(); } finally { drawing = 'main'; hdShow(); } };
const hdAgain = () => { const l = hd.lvl; if (l) { hdDrop(); hdWant(l); } };
/** На екрана с героите HD материалите са за прегледа (who), после пак за играта ('main'). */
export const hdOwner = (who, from) => { if (hd.owner === who || (from && hd.owner !== from)) return; const l = hd.lvl; hdDrop(); hd.owner = who; hdWant(l); if (who !== 'main' && MQ) faceWant(2); };
/** Видеокартата е загубила паметта си: масивите се пълнят на части и трябва да се качат наново. */
export const hdRestore = () => { if (hd.owner === 'main') hdAgain(); };
const hdDrop = () => { hd.gen++; hd.lvl = 0; hd.q.forEach((e) => e.bm.close?.()); hd.q.length = 0; hd.left = 0; hd.mix = 0; hd.on = false; hd.frame = -1; hd.c?.dispose(); hd.n?.dispose(); hd.c = hd.n = null; hdShow(); };
/** Пуска лениво сваляне за нивото; липсва ли файл, оставаме на обикновените текстури. */
function hdWant(lvl) {
  if (hd.lvl === lvl) return; hdDrop(); if (!lvl) return; hd.lvl = lvl; const gen = hd.gen; const jobs = []; HDL.forEach((k, i) => { for (const t of 'cn') jobs.push([k, i, t]); }); hd.left = jobs.length;
  const next = async () => { while (jobs.length && gen === hd.gen) { if (hd.q.length > 3) { await new Promise((r) => setTimeout(r, 60)); continue; } const [k, i, t] = jobs.shift(); const r = await fetch(new URL(`../../assets/hd/chars-${k}-${t}${lvl}.webp`, import.meta.url)); if (!r.ok) throw new Error('hd ' + r.status); const bm = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); if (gen !== hd.gen) { bm.close?.(); return; } hd.q.push({ bm, i, t }); } };
  setTimeout(() => { if (gen === hd.gen) Promise.all([next(), next(), next()]).catch((e) => { if (gen !== hd.gen) return; console.warn('HD материалите липсват, оставам на обикновените', e.message); hdDrop(); hd.lvl = lvl; }); }, 2500);
}
/** По една текстура на кадър към видеопаметта, после плавно преливане. */
const at3 = new THREE.Vector3();
function hdPump(rd) {
  if (!hd.lvl || hd.owner !== drawing || (!hd.left && hd.mix >= 1)) return; const f = rd.info.render.frame; if (f === hd.frame) return; hd.frame = f;
  if (!hd.left) { if (hd.c) { hd.mix = Math.min(1, hd.mix + 0.04); hdShow(); } return; } const e = hd.q.shift(); if (!e) return;
  const mk = (srgb) => { const t = new THREE.DataArrayTexture(null, e.bm.width, e.bm.height, HDL.length); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.mipmapsAutoUpdate = false; t.anisotropy = srgb ? 8 : 4; t.source.dataReady = false; t.userData.n = 0; t.needsUpdate = true; return t; };
  if (!hd.c) { hd.c = mk(true); hd.n = mk(false); rd.initTexture(hd.c); rd.initTexture(hd.n); }
  const src = new THREE.Texture(e.bm); src.flipY = false; hd.left--; const T = e.t === 'c' ? hd.c : hd.n; T.mipmapsAutoUpdate = ++T.userData.n === HDL.length; rd.copyTextureToTexture(src, T, null, at3.set(0, 0, e.i)); T.mipmapsAutoUpdate = false; src.dispose(); e.bm.close?.();
  if (!hd.left) {
    if (hdBlack(rd)) { const l = hd.lvl; hdDrop(); if (hd.tries++ < 1) { matHealth.hd = 'retry'; hdWant(l); } else { matHealth.hd = 'off'; hd.lvl = l; } console.warn('HD материалите пристигнаха празни, оставам на обикновените'); return; }
    hd.on = true; if (!matHealth.hd) matHealth.hd = 'ok'; hdShow();
  }
}
/** Чете най-малкото ниво (средния цвят) на всеки слой от видеопаметта: празен слой би облякъл героите в черно. */
function hdBlack(rd) {
  const gl = rd.getContext(), h = rd.properties.get(hd.c).__webglTexture; if (!h) return true;
  const was = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), pack = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING), f = gl.createFramebuffer(), px = new Uint8Array(4), lv = Math.floor(Math.log2(hd.c.image.width)); let bad = false;
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f); if (pack) gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  for (let i = 0; i < HDL.length && !bad; i++) { gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, h, lv, i); if (gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) break; px.fill(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); bad = px[0] + px[1] + px[2] < 24; }
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was); if (pack) gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack); gl.deleteFramebuffer(f); return bad;
}
export const hdState = () => ({ lvl: hd.lvl, left: hd.left, mix: hd.mix, owner: hd.owner === 'main' ? 'main' : 'preview' });

const FACE = [0, 1.688, 0.022].map((v) => v.toFixed(4)), EYE = [0.0313, 0.0098]; // център на черепа и окото в разгъвката на лицето
/** Пълният шейдър: на високо и ултра, а на екрана с героите и при средно качество (там се рисува само един герой). */
const rich = () => MQ > 1 || (MQ > 0 && drawing !== 'main' && hd.owner === drawing);
// ---------- кожа и очи на високо, ултра и в прегледа ----------
/** Помощни: блясък на две нива, шум по ъгъл за нишките на ириса. */
const SKIN = /* glsl */`
    int gK = 0; vec3 gNs, gNi; float gR = .5, gF = .028, gIr = 0.; // 1 кожа, 2 око; гладка нормала, нормала на ириса, грапавост, огледалност, дял на ириса
    float hs1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
    float ringN(float a, float r, float n){ a = fract(a / 6.2831853 + .5) * n; float i = floor(a), f = fract(a), b = floor(r); f = f * f * (3. - 2. * f); return mix(mix(hs1(i + b * 57.), hs1(mod(i + 1., n) + b * 57.), f), mix(hs1(i + b * 57. + 57.), hs1(mod(i + 1., n) + b * 57. + 57.), f), smoothstep(0., 1., fract(r))); }
    float ggx2(float r, float nh){ float a = r * r; a *= a; float d = (nh * a - nh) * nh + 1.; return a / (3.14159 * d * d); }`;
/** Светлината върху кожата: червеното влиза най-дълбоко и омекотява сянката, блясъкът е от два слоя (мазнина и рогов слой). */
const SKINL = /* glsl */`
    void RE_Direct_Hero(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight) {
      if (gK == 0) { RE_Direct_BlinnPhong(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); return; }
      vec3 Ld = directLight.direction, H = normalize(Ld + geometryViewDir), d; float nl = dot(geometryNormal, Ld), nh = saturate(dot(geometryNormal, H)), lh = saturate(dot(Ld, H)), ns = dot(gNs, Ld), fr = gF + (1. - gF) * pow(1. - lh, 5.), sp;
      if (gK == 1) { const vec3 w = vec3(.36, .15, .09); d = saturate((mix(vec3(nl), vec3(ns), vec3(.75, .38, .18)) + w) / (1. + w)) / (1. + w * .55); sp = mix(ggx2(gR, nh), ggx2(min(1., gR * 1.55 + .08), nh), .55); }
      else { d = vec3(mix(saturate((ns + .30) / 1.30) / 1.15, saturate(dot(gNi, Ld)) * 1.25, gIr)); sp = ggx2(gR, nh); }
      reflectedLight.directDiffuse += d * directLight.color * BRDF_Lambert(material.diffuseColor);
      reflectedLight.directSpecular += saturate(nl) * directLight.color * sp * fr / (max(lh * lh, .1) * (4. * gR + 2.)) * material.specularStrength;
    }
    #undef RE_Direct
    #define RE_Direct RE_Direct_Hero`;
function patch(sh, ghost) {
  detailTexture(); Object.assign(sh.uniforms, uni); const hq = MQ > 0, HD = rich();
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
    attribute vec4 aMat; flat varying float vTat; varying vec2 vDuv; varying vec3 vMt; flat varying float vLay; varying vec4 vFx; varying vec4 vTn; varying float vAo; ${hq ? 'varying vec4 vBp; varying float vSh;' : ''} ${HD ? 'varying vec2 vFace, vPart; flat varying vec4 vEye;' : ''}`)
    .replace('#include <color_vertex>', `#include <color_vertex>
    vColor.rgb *= vColor.rgb; vAo = vColor.a; vColor.a = 1.; vDuv = uv; vLay = aMat.x; vMt = vec3(aMat.y/255., aMat.z/255., 1.); vTat = 0.; vFx = vec4(0.); vTn = vec4(0.); ${hq ? 'vSh = floor(aMat.w / 8.); vBp = vec4(position, aMat.w - vSh * 8.);' : ''}
    ${HD ? 'vFace = vec2(0.); vEye = vec4(0.);' : ''} if (aMat.x == 17. && vMt.x > .48) { ${HD ? 'vFace = vec2(1., vMt.x * 2. - 1.);' : ''} vMt.x = .13; vTat = aMat.z; vMt.y = 0.; } // лице: в светенето са татуировката, видът и цветът на веждите (faceCode)
    ${HD ? 'vPart = vec2(0.);' : ''} if (aMat.y < 122.5) ${PARTV.replace('PTAT', L.shev3 + '.').replace('PSET', HD ? 'vPart = aMat.z > 5.5 ? vec2(5., (aMat.z - 6.) / 15.) : vec2(aMat.z - 1., 0.);' : '')}
    if (aMat.x > 33.5 && aMat.x < 39.5) { vLay = 0.; ${HD ? 'if (aMat.x < 34.5) { vec2 lo = mod(aMat.yz, 16.), hi = floor(aMat.yz / 16.); vEye = vec4(vec3(hi.x, lo.x, hi.y) / 15., lo.y + 1.); vEye.rgb *= vEye.rgb; vPart = vec2(floor(aMat.w / 16.), mod(aMat.w, 16.)) * .5; }' : ''} if (aMat.x < 34.5) { ${hq ? 'vSh = 0.; vBp.w = 0.;' : ''} } if (aMat.x < 34.5) vMt.xy = vec2(1., 0.); }
    #ifdef USE_SKINNING
      { mat4 pm = getBoneMatrix(0.); vFx = pm[0]; vTn = pm[1]; vMt.z = pm[2].x; vMt.y *= pm[2].y; }
    #endif`);
  // вълни по плаща: силата идва от мащаба на първата му кост
  if (hq) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
    float cpw = 0.;
    #ifdef USE_SKINNING
      if (skinIndex.x > 24.5 && skinIndex.x < 27.5) { float l = clamp((1.42 - position.y) * 1.25, 0., 1.), am = clamp((length(getBoneMatrix(25.)[0].xyz) - 1.) * 50., 0., 1.) * l; float p1 = position.y * 11. + position.x * 5. + uTime * 9.5, p2 = position.x * 17. - position.y * 5. + uTime * 5.3;
        cpw = am * (.034 * sin(p1) + .017 * sin(p2) - .034); vec2 gd = am * vec2(.17 * cos(p1) + .29 * cos(p2), .37 * cos(p1) - .085 * cos(p2)); objectNormal = normalize(objectNormal - vec3(gd * objectNormal.z, 0.)); }
    #endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
    transformed.z += cpw;`).replace('#include <common>', 'uniform float uTime;\n#include <common>');
  if (HD) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', 'if (aMat.x > 34.5 && aMat.x < 39.5) transformed *= 0.;\n#include <project_vertex>');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    uniform mediump sampler2DArray tDetail, tNorm, tHair; uniform mediump sampler2D tBrow, tEye; ${HD ? `uniform mediump sampler2DArray tHd, tHdN; uniform float uHd, uFace; uniform sampler2D tFaceA; uniform mediump sampler2DArray tFaceC, tFaceN; varying vec2 vFace; flat varying vec4 vEye; const int hdIx[34] = int[34](${hdIx.join(',')});` : ''} uniform float uTime, uRim; uniform vec4 uGhost; flat varying float vTat; varying vec2 vDuv; varying vec3 vMt; flat varying float vLay; varying vec4 vFx; varying vec4 vTn; varying float vAo;
    // татуировките по лицето на траките, в мярката на разгъвката: метри около носа
    float bar(vec2 p, vec2 h, float w) { vec2 d = abs(p) - h; return 1. - smoothstep(-w, w, max(d.x, d.y)); }
    float tatto(vec2 u) {
      float an = abs(u.x) / .55, ax = .1 * tan(min(an, 1.4)), y = u.y * .2, w = max(.0005, fwidth(y)), t = 0.; vec2 p = vec2(ax, y);
      t = max(t, bar(p - vec2(0., .049), vec2(.0032, .015), w)); t = max(t, bar(p - vec2(.034, .0475), vec2(.018, .0026), w)); t = max(t, bar(p - vec2(.031, .0555), vec2(.012, .0020), w));
      t = max(t, bar(p - vec2(.0, -.097), vec2(.0028, .015), w)); t = max(t, bar(p - vec2(.034, -.033), vec2(.0026, .016), w)); t = max(t, bar(p - vec2(.0415, -.036), vec2(.0015, .011), w));
      for (int i = 0; i < 2; i++) t = max(t, bar(vec2(an - (.93 - float(i) * .15), (y + .040) * 10.), vec2(.030, .27), w * 10.));
      t = max(t, max(bar(vec2(0., y + .150), vec2(1., .0036), w), bar(vec2(0., y + .170), vec2(1., .0036), w))); t = max(t, bar(vec2(abs(fract(an * 4.5) - .5) - .25 + (y + .160) * 22., y + .160), vec2(.10, .0075), w)); return t;
    }
    float hs2(float n){ return fract(sin(n * 91.7 + 3.1) * 43758.5453); }
    /** Косъмчета по дължината на кичура: x яркост около 1, y докъде стига всяко. */
    vec2 strands(vec2 u, float fq){ float x = u.x * fq + .15 * sin(u.y * 7. + u.x * 31.), w = fwidth(x), k = 1. - smoothstep(.45, 1.5, w), i = floor(x), f = fract(x) * 2. - 1., t = hs2(i); float c = hs2(floor(x * .21) + 71.); return vec2(mix(.96, (.62 + .48 * t) * (1.12 - .52 * f * f), k) * (.84 + .30 * c), mix(.80, .58 + .42 * hs2(i + 17.), k)); }
    vec3 browCol(int h){ float m = float(h % 5) / 4., r = float(h / 5) * .5; vec3 c = mix(vec3(.150, .098, .056), vec3(.013, .010, .009), sqrt(m)); return mix(c, dot(c, vec3(.4, .4, .2)) * vec3(2.05, .74, .34), r * .75); }
    float bayer4(vec2 p){ ivec2 i=ivec2(p)&3; int k=i.x+i.y*4; float m[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.); return (m[k]+.5)/16.; }
    ${hq ? 'varying vec4 vBp; varying float vSh;' : ''} ${HD ? SKIN + BODYG : ''} ${hq ? `
    // гънки: свободен плат, който виси от раменете и пояса и се набира в лакътя и кръста
    float folds(vec3 p) {
      float ax = abs(p.x), a = atan(p.x, p.z), arm = smoothstep(.0, .03, ax - .165 - max(0., 1.30 - p.y) * .75) * step(.62, p.y);
      float t = dot(vec2(ax - .185, 1.435 - p.y), vec2(.582, .813)), el = exp(-pow((t - .285) / .11, 2.)), wr = exp(-pow((t - .50) / .07, 2.));
      float hA = sin(t * 95. + sin(p.z * 40. + p.x * 25.) * 1.6) * (.22 + .75 * el + .55 * wr) + .4 * sin(t * 38. - p.z * 60.) * (1. - el);
      float dn = smoothstep(1.02, .45, p.y) * smoothstep(.045, .125, length(p.xz)) /* до оста на тялото (вътре по крачола) ъгълът се върти бясно */, w = exp(-pow((p.y - 1.10) / .075, 2.)) * step(1.0, p.y);
      float hB = (sin(a * 11. + sin(a * 3. + 1.) * 1.7 + sin(p.y * 5. + a) * .7) * .75 + .35 * sin(a * 23. - p.y * 4.)) * dn
        + sin(p.y * 74. + sin(a * 5.) * 2.2) * .55 * w + sin(p.y * 26. + ax * 34. + sin(a * 2.) * 1.5) * .34 * smoothstep(1.02, 1.16, p.y);
      return mix(hB, hA, arm) * smoothstep(1.53, 1.44, p.y);
    }` : ''}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
    if (vMt.z < .99 && vMt.z < bayer4(gl_FragCoord.xy)) discard;
    bool kosa = vLay > 39.5; float bl = kosa ? ${L.strand}. : vLay < 30.5 ? vLay : vLay < 31.5 ? ${L.linen}. : vLay < 32.5 ? ${L.leather}. : ${L.wool}.; ${HD ? `
    // Щом HD слоят е напълно на екрана, обикновеният не се чете; лицето чете своите карти вместо плочката
    bool skin = vLay == ${L.skin}., eyeB = vEye.w > .5; vec2 uvT = vDuv, gx = dFdx(vDuv), gy = dFdy(vDuv), fx = gx, fy = gy; vec3 bx = dFdx(vBp.xyz), by = dFdy(vBp.xyz); vec4 fA = vec4(.5, .5, 1., .5), fB = vec4(.5); vec3 fC = vec3(.73); float fw = 0., pw = 0.;
    if (vPart.x > 1.5 && vPart.x < 2.5 && skin) { float q = 1. / max(1e-4, dot(vBp.xz, vBp.xz)); uvT = vec2(atan(vBp.x, vBp.z) * .10790, vBp.y) * 5.9; gx = vec2((vBp.z * bx.x - vBp.x * bx.z) * q * .10790, bx.y) * 5.9; gy = vec2((vBp.z * by.x - vBp.x * by.z) * q * .10790, by.y) * 5.9; } // торсът продължава плочката на врата
    if (skin && vFace.x > .5) {
      fw = uFace * (1. - smoothstep(.47, .53, abs(vDuv.x))) * smoothstep(-.61, -.55, vDuv.y) * (1. - smoothstep(.42, .475, vDuv.y));
      if (fw > 0.) { vec2 w = (vDuv + vec2(.55, .62)) / 1.1; fA = textureGrad(tFaceA, w, gx / 1.1, gy / 1.1); }
      pw = uFace * (1. - smoothstep(.95, 1.1, abs(vDuv.x))); // снимката: два съседни слоя по възраст, ако героят е между тях
      if (pw > 0.) { vec2 w = (vDuv + 1.15) / vec2(2.3, 1.75), wx = gx / vec2(2.3, 1.75), wy = gy / vec2(2.3, 1.75); float sx = vBp.w > 1.5 ? 0. : 3., ag = saturate(vFace.y) * 2., l0 = min(1., floor(ag)), lf = ag - l0;
        if (lf < .98) { fC = textureGrad(tFaceC, vec3(w, sx + l0), wx, wy).rgb; fB = textureGrad(tFaceN, vec3(w, sx + l0), wx, wy); } if (lf > .02) { vec3 w1 = vec3(w, sx + l0 + 1.); float m = lf < .98 ? lf : 1.; fC = mix(fC, textureGrad(tFaceC, w1, wx, wy).rgb, m); fB = mix(fB, textureGrad(tFaceN, w1, wx, wy), m); }
        vec3 pc = pow(fC, vec3(2.2)) * 2.; pc.gb = min(pc.gb, pc.rr * vec2(1.02, 1.)); /* снимките имат студени петна по носа и слепоочията: кожата не е по-синя от себе си */ pc = mix(vec3(dot(pc, vec3(.34, .5, .16))), pc, mix(mix(.50, .20, smoothstep(.30, .56, abs(vDuv.x))), 1.10, saturate(fA.a * 2. - 1.) * fw)); diffuseColor.rgb *= mix(vec3(1.), pc, pw); }
      float q = 1. / max(1e-4, dot(vBp.xz, vBp.xz)); uvT = vec2(atan(vBp.x, vBp.z) * .10790, vBp.y) * 5.9; gx = vec2((vBp.z * bx.x - vBp.x * bx.z) * q * .10790, bx.y) * 5.9; gy = vec2((vBp.z * by.x - vBp.x * by.z) * q * .10790, by.y) * 5.9;
    }
    int hx = kosa ? -1 : hdIx[int(vLay + .5)]; float hw = hx < 0 ? 0. : uHd * (1. - smoothstep(24., 40., vViewPosition.z)); vec4 dt = vec4(1.); bool tile = !eyeB && fw < 1.;
    if (tile) { if (hw < 1.) dt = textureGrad(tDetail, vec3(uvT, bl), gx, gy); if (hw > 0.) dt.rgb = mix(dt.rgb, textureGrad(tHd, vec3(uvT, float(hx)), gx, gy).rgb, hw); } dt.rgb = mix(dt.rgb, vec3(.96, .94, .93), fw); float tat = vLay == ${L.shev3}. && abs(vMt.x - .0314) < .003 ? 1. : 0.;
    if (tat > 0.) { skin = true; dt.rgb = mix(vec3(.96, .94, .93), vec3(.11, .17, .32), .86 * (1. - smoothstep(.22, .62, dot(dt.rgb, vec3(.333))))); } if (skin) diffuseColor.rgb *= vec3(.97, .925, .88);` : 'vec4 dt = texture(tDetail, vec3(vDuv, bl));'} if (kosa) { vec2 kt = texture(tHair, vec3(vDuv, vLay - 40.)).rg; if (vLay == 46.) kt.r *= .62 + .62 * texture(tDetail, vec3(vDuv * vec2(5., 1.7), ${L.strand}.)).r; vec2 st = strands(vDuv, 420.); float lt = smoothstep(.04, .35, dot(diffuseColor.rgb, vec3(.333))), kk = (1.35 * kt.r * kt.r + .10 * kt.r) / .655; kk = mix(kk, sqrt(max(kk, 0.)), vLay == 46. ? .75 : lt * .6) * mix(1., st.x, .42); dt = vec4(pow(vec3(kk), vec3(.86, 1., 1.16)) * .655, kt.g); } bool card = kosa || vLay > ${CARD}.0 - .5 && vLay < ${CARD}.0 + 1.5;
    if (bl == ${L.strand}. && !kosa || vLay == ${L.hair}.) { bool cd = bl == ${L.strand}.; vec2 st = strands(vDuv, cd ? 96. : 44.); dt.rgb = vec3(.62 * mix(1., st.x * st.x, cd ? .85 : .6)); dt.a = cd ? smoothstep(st.y, st.y - .16, vDuv.y) * smoothstep(.0, .02, vDuv.y) : 1.; }
    int fcd = int(vTat + .5); float bra = 0.; if (fcd > 0 && fcd < 240 && abs(vDuv.x) < .36 && vDuv.y > .05 && vDuv.y < .30) { // веждите: растат от кожата, корените са размити
      float sd = vDuv.x < 0. ? -1. : 1.; int kd = (fcd >> 1) & 7; vec2 bu = vec2(abs(vDuv.x) / .36 * (1. + .018 * sd), (.30 - vDuv.y) / .25 + .010 * sd + (.5 - abs(vDuv.x) / .36) * (kd > 3 ? .15 : .05)); bu = (bu + vec2(float(kd & 3), float(kd >> 2))) / vec2(4., 2.); float b0 = texture(tBrow, bu).r, b1 = texture(tBrow, bu, 3.).r; bra = clamp(b0 * 1.05, 0., 1.);
      vec3 bc = browCol(fcd >> 4); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))) * vec3(.56, .44, .36) + bc * .3, b1 * .50); diffuseColor.rgb = mix(diffuseColor.rgb, bc / max(dt.rgb, vec3(.2)), bra * .90); }
    if ((fcd & 1) > 0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .060, .16) + diffuseColor.rgb * .10, .86 * tatto(vDuv));
    if (card && dt.a < .16 + .40 * bayer4(gl_FragCoord.xy)) discard; bool soft = vLay == ${L.fur}. || vLay == ${L.fleece}. || vLay == ${L.furc}.;
    diffuseColor.rgb *= dt.rgb; diffuseColor.rgb = mix(diffuseColor.rgb, vTn.rgb * (.25 + dot(diffuseColor.rgb, vec3(.6))), vTn.a);
    bool metal = vLay == ${L.mail}. || vLay == ${L.lamellar}. || vLay == ${L.metal}.; ${HD ? '' : `bool skin = vLay == ${L.skin}.; if (skin) { diffuseColor.rgb *= vec3(.95, .96, .93); if (vTat > .5) { vec2 fp = vec2(abs(.1 * tan(vDuv.x / .55)), vDuv.y * .2); // без снимката на кожата: устни, ноздри и клепачи с по един мек слой
        float ly = fp.y + .0640, w = 1. - pow(fp.x / .0275, 2.), up = w * .0072 - .0016 * exp(-pow(fp.x / .004, 2.)), lp = smoothstep(-.0012, .0012, min(up - ly, ly + w * .0088)) * step(0., w); diffuseColor.rgb *= mix(vec3(1.), vec3(.90, .60, .56), lp * .75) * (1. - .55 * exp(-pow((ly + fp.x * fp.x * 1.5) / .0009, 2.)) * smoothstep(-.02, .2, w));
        vec2 nq = vec2(fp.x - .0085, fp.y + .0452) / vec2(.0042, .0026); diffuseColor.rgb *= 1. - .55 * exp(-dot(nq, nq)); } }`}
    bool pelt = soft || card || vLay == ${L.hair}.; if (pelt) { float lm = dot(diffuseColor.rgb, vec3(.333)); diffuseColor.rgb += vec3(.040, .029, .021) * smoothstep(.25, .95, dt.g) * smoothstep(.12, .0, lm); } // черният косъм никога не е съвсем черен
    float gl = vMt.x, cav = 1.;
    ${ghost ? 'diffuseColor.rgb = mix(diffuseColor.rgb, uGhost.rgb, .55); diffuseColor.a = .62;' : ''}`)
    .replace('#include <normal_fragment_maps>', hq ? `
${HD ? `
    float rg = .6; vec3 N0 = normal; { vec4 nt = vec4(.5, .5, .5, .5); if (tile) { if (hw < 1.) nt = textureGrad(tNorm, vec3(uvT, bl), gx, gy); if (hw > 0.) nt = mix(nt, vec4(textureGrad(tHdN, vec3(uvT, float(hx)), gx, gy).rgb, .72 + .28 * smoothstep(.1, .6, dt.g)), hw); } if (kosa) nt = vec4(.5, .5, .5, .55 + dt.g * .5); rg = nt.b; cav = mix(.72, 1.06, nt.a);
      vec2 nx = nt.xy * 2. - 1.; float graze = smoothstep(.06, .42, abs(dot(normalize(vViewPosition), normal))), fade = (1. - smoothstep(9., 34., vViewPosition.z)) * graze; vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), a = cross(q1, normal), b = cross(normal, q0);
      if (tile && fade > 0.) { vec3 T = a * gx.x + b * gy.x, B = a * gx.y + b * gy.y; float dd = max(dot(T, T), dot(B, B)); if (dd > 0.) { float k = faceDirection * inversesqrt(dd) * fade * (skin ? mix(1., 1.6, hw) * (1. - fw) * (1. - tat) : 1.); normal = normalize(normal + (T * nx.x + B * nx.y) * k); } }
      if (skin) { // кожа: порите и бръчките носят истински наклон, затова двете оси се мерят поотделно
        gK = 1; float man = step(1.5, vBp.w), age = vFace.y, lip = saturate(fA.a * 2. - 1.) * fw, oil = mix(.30, fB.b, pw); cav = mix(1., mix(1., fA.b, .6), fw) * mix(1., mix(.86, 1.04, nt.a), 1. - fw);
        if (vPart.x > .5 && uBody > 0.) { bA = a; bB = b; vec3 bc = bodySkin(vBp.xyz, bx, by, vDuv, fx, fy); diffuseColor.rgb *= mix(bc, vec3(1.), tat * .5); normal = normalize(normal + bN * faceDirection * fade); }
        if (pw > 0.) { vec3 T = a * fx.x + b * fy.x, B = a * fx.y + b * fy.y; T *= inversesqrt(max(dot(T, T), 1e-20)); B *= inversesqrt(max(dot(B, B), 1e-20));
          vec2 sl = (fA.xy * 2. - 1.) * .55 * mix(mix(.62, .95, man) + .30 * age, .80, lip) * 1.5 * fw + (fB.xy * 2. - 1.) * 1.1 * pw; normal = normalize(normal + (T * sl.x + B * sl.y) * faceDirection * fade);
          float x = .1 * tan(vDuv.x / .55), ax = abs(x), y = vDuv.y * .2; // набола брада: косъмчета в порите, изчезват, щом станат по-малки от точка
          if (man > .5 && fw > 0.) { float bz = smoothstep(.034, .056, -(y + (ax - .05) * .5)) * smoothstep(.046, .051, -(y - max(0., ax - .022) * 1.2)) * smoothstep(-.160, -.120, y) * (1. - lip); if (bz > 0.) { vec2 c = vec2(x, y) * 1250. + vec2(sin(y * 900.) * .5, sin(x * 700.) * .5), i = floor(c); vec2 o = vec2(hs1(dot(i, vec2(1., 57.))), hs1(dot(i, vec2(113., 1.)) + 5.)) * .8 + .1; float on = step(.38, hs1(dot(i, vec2(31., 17.)) + 9.)), px = length(fwidth(vBp.xyz)) * 1250., dot_ = on * (1. - smoothstep(.08, .36, length((c - i - o) * vec2(1.4, .7)))); diffuseColor.rgb *= 1. - bz * vec3(.80, .92, .96) * mix(.40 * dot_ + .05, .13, smoothstep(.35, 1.1, px)); } } }
        if (pw > 0. && vDuv.y > .055 && vDuv.y < .12) { float x = .1 * tan(abs(vDuv.x) / .55), t = (x - .0325) / .0135, yt = .0163 - .0052 * t * t + .0012 * t, d = (vDuv.y * .2 - yt + .0006) / .00080, wn = 1. - smoothstep(.72, 1.12, abs(t)); // гънката на горния клепач
          float g0 = exp(-d * d) * wn, g1 = exp(-d * d * .10) * wn; diffuseColor.rgb *= 1. - vec3(.34, .42, .44) * g0 * .62 - vec3(.10, .14, .15) * g1; vec3 Bq = a * fx.y + b * fy.y; Bq *= inversesqrt(max(dot(Bq, Bq), 1e-20)); normal = normalize(normal + Bq * faceDirection * clamp(d, -1.6, 1.6) * exp(-d * d * .45) * .20 * wn * fade); }
        rg = mix(mix(.52, .55, 1. - man), .33, oil); rg = mix(rg, .32, lip); vec3 fn = fwidth(normal); rg = clamp(sqrt(rg * rg + min(.10, dot(fn, fn) * .5)), .2, 1.);
        gNs = normalize(mix(N0, normal, .25)); gR = rg; gF = mix(.040, .046, lip); }
      if (eyeB) { // око: ирисът е под роговицата, затова се мести спрямо погледа; тъмен пръстен, нишки, сянка от горния клепач
        // p е ъгълът върху ябълката в радиани; vPart: колко милиметра има до горния и до долния клепач
        vec3 T = a * fx.x + b * fy.x, B = a * fx.y + b * fy.y; T *= inversesqrt(max(dot(T, T), 1e-20)) * faceDirection; B *= inversesqrt(max(dot(B, B), 1e-20)) * faceDirection; vec3 vv = normalize(vViewPosition);
        gK = 2; const float RI = .372; vec2 p = vDuv, vt = vec2(dot(vv, T), dot(vv, B)); float r = length(p), k = vEye.w - 1., cor = 1. - smoothstep(RI - .02, RI + .10, r), aa = length(vec2(fx.x, fy.x)) + 1e-4;
        vec2 q = p - vt * .10 * (1. - smoothstep(.10, RI, r)); float ri = length(q) / RI, pu = k == 1. ? .30 : .325, wob = .008 * sin(atan(q.y, q.x) * 5. + 1.); // зеницата е около 3,7 мм
        float ps = k == 1. ? length(q * vec2(5.2, 1.05)) / RI - .72 + .30 : ri, rt = ri < pu ? .30 * ri / pu : .30 + .70 * (ri - pu) / (1. - pu); vec2 dirq = q / max(length(q), 1e-4), uvI = vec2(.25, .5) + dirq * rt * .47 * vec2(.5, 1.), kI = vec2(.5, 1.) * .47 / RI;
        vec3 tx = textureGrad(tEye, uvI, fx * kI, fy * kI).rgb; vec2 dh = vec2(1. / 1024., 1. / 512.) * 1.5; float hx1 = textureGrad(tEye, uvI + vec2(dh.x, 0.), fx * kI, fy * kI).b, hy1 = textureGrad(tEye, uvI + vec2(0., dh.y), fx * kI, fy * kI).b;
        float el = dot(vEye.rgb, vec3(.3, .55, .15)); vec3 eb = mix(vec3(el), vEye.rgb, k > 0. ? .85 : .21); eb *= k > 0. ? .8 : clamp(el * .62, .030, .135) / max(el, .01); // избраният цвят, приглушен като истински
        float fbr = tx.r * 2.; vec3 ic = eb * (.10 + .95 * fbr * fbr * .9 + .12 * fbr); vec3 am = mix(vec3(.150, .078, .026), eb * vec3(1.5, 1.05, .7), smoothstep(.09, .03, el)); if (k > 0.) am = eb * 1.6; ic = mix(ic, am * (.25 + 1.15 * fbr * fbr * .8), tx.g * (k > 0. ? .5 : .62));
        ic *= mix(1., .16, smoothstep(.76, 1.02, ri + .03 * (tx.b - .4))); ic = mix(vec3(.0025), ic, smoothstep(pu - .02 - aa * 2., pu + .035 + aa * 2., ps + wob));
        float ed = 1. - smoothstep(RI - .030 - aa, RI + .034 + aa, r + .010 * (tx.b - .4)), nas = -p.x * sign(vBp.x), side = max(smoothstep(.55, 1.05, abs(p.x)), smoothstep(.55, .86, nas)); // нос: към слъзното месце
        vec3 sv = textureGrad(tEye, vec2(.75, .5) + p / 2.5 * vec2(.5, 1.), fx * vec2(.2, .4), fy * vec2(.2, .4)).rgb; vec3 sc = mix(vec3(.60, .55, .50), vec3(.56, .49, .40), .7 * (sv.g - .3)); sc = mix(sc, vec3(.52, .27, .215), side * .62); sc = mix(sc, vec3(.44, .40, .43), sv.b * .28);
        sc = mix(sc, vec3(.43, .095, .070), sv.r * (.50 + .40 * side)); sc *= mix(vec3(.62, .64, .70), vec3(1.), smoothstep(RI, RI + .13, r)); // лимбусът сивее към ириса
        float up = vPart.x, lw = vPart.y, sh = mix(.20, 1., smoothstep(-.2, 3.4, up)) * mix(.55, 1., smoothstep(-.2, 1.6, lw)) * mix(1., .62, smoothstep(.70, 1.15, abs(p.x))); // клепачите и миглите засенчват окото
        gIr = ed; diffuseColor.rgb = mix(sc, ic, ed); gNs = normal; vec3 fbN = (T * (tx.b - hx1) + B * (tx.b - hy1)) * 3.2; gNi = normalize(normal - (T * q.x + B * q.y) * 1.15 + fbN); cav = sh; // ирисът е плитка купа: светва отсреща на светлината
        if (k > 0.) totalEmissiveRadiance += ic * ed * (k == 1. ? 1.0 : k == 2. ? .75 : 1.5);
        normal = normalize(normal + (T * p.x + B * p.y) * .52 * cor + (T * (sv.g - .5) + B * (sv.b - .2)) * .02 * (1. - cor)); gR = mix(.20, .135, cor); gF = .034; rg = .15; }
` : `
    float rg = .6; { vec4 nt = texture(tNorm, vec3(vDuv, bl)); if (kosa) nt = vec4(.5, .5, .5, .55 + dt.g * .5); rg = nt.b; cav = mix(.72, 1.06, nt.a);
      vec2 nx = nt.xy * 2. - 1.; float graze = smoothstep(.06, .42, abs(dot(normalize(vViewPosition), normal))), fade = (1. - smoothstep(9., 34., vViewPosition.z)) * graze;
      vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vDuv), s1 = dFdy(vDuv);
      vec3 a = cross(q1, normal), b = cross(normal, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float dd = max(dot(T, T), dot(B, B));
      if (dd > 0. && fade > 0.) { float k = faceDirection * inversesqrt(dd) * fade; normal = normalize(normal + (T * nx.x + B * nx.y) * k); }`}
      if (vBp.w > .5${HD ? ' && gK == 0' : ''}) {
        float dist = 1. - smoothstep(16., 30., vViewPosition.z); bool cl = vLay == ${L.wool}. || vLay == ${L.linen}. || vLay == ${L.felt}. || vLay > 30.5 || vLay == ${L.shev1}. || vLay == ${L.shev2}. || vLay == ${L.shev3}.;
        float gr = texture(tNorm, vec3(vBp.xy * 1.7 + vBp.z * .9, ${L.stone}.)).a - .5; // едро износване
        if (cl && dist > 0.) { float h = folds(vBp.xyz), am = (vLay == ${L.linen}. ? .0042 : vLay > 1.5 && vLay < 3.5 || vLay == ${L.shev3}. ? .0022 : .0052) * dist;
          vec3 r1 = cross(q1, normal), r2 = cross(normal, q0); float dt2 = dot(q0, r1) * faceDirection; vec3 gd = sign(dt2) * (dFdx(h) * r1 + dFdy(h) * r2) * am * ${HD ? '1.' : '1.15'};
          gd = min(1., abs(dt2) * .75 / max(length(gd), 1e-9)) * gd * graze; /* под остър ъгъл производните скачат през пиксел и правеха ивици */ normal = normalize(abs(dt2) * normal - gd); cav *= 1. + h * .13 * dist; }
        float dirt = smoothstep(.40, .0, vBp.y + gr * .35) * .5; diffuseColor.rgb *= metal ? 1. + gr * .35 : skin ? 1. + gr * .06 : 1. + gr * .30; if (!skin) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .062, .042), dirt * (metal ? .3 : 1.));
        ${HD ? '' : `if (skin && vBp.y > 1.52 && vBp.z > .03 && dist > 0.) { // лице: ноздри, устна цепка, бръчка край устата, клепачи, набола брада
          vec2 f = vec2(.1 * tan(vDuv.x / .55), vDuv.y * .2); float ax = abs(f.x), man = step(1.5, vBp.w), d = 0.;
          vec2 n0 = vec2(ax - .0085, f.y + .0452) / vec2(.0042, .0028); d += .62 * exp(-dot(n0, n0));
          float ln = exp(-pow((f.y + .0657 + ax * ax * 1.8) / .0011, 2.)) * smoothstep(.027, .020, ax); d += .60 * ln;
          vec2 a0 = vec2(.0165, -.036), ab = vec2(.0135, -.030), pa = vec2(ax, f.y) - a0; float hh = clamp(dot(pa, ab) / dot(ab, ab), 0., 1.); d += (.10 + .10 * man) * exp(-pow(length(pa - ab * hh) / .0032, 2.)) * (1. - hh * .6);
          d += .16 * exp(-pow((f.y + .0795) / .0030, 2.)) * smoothstep(.020, .008, ax) + .10 * exp(-pow(ax / .0028, 2.)) * smoothstep(-.044, -.047, f.y) * smoothstep(-.057, -.053, f.y);
          vec2 e = vec2(ax - ${EYE[0]}, f.y - ${EYE[1]}); float er = length(e * vec2(.78, 1.25)); d += (.16 + .22 * man) * exp(-pow((er - .0165) / .0030, 2.)) * step(0., e.y) + .16 * exp(-pow((er - .0150) / .0030, 2.)) * step(e.y, 0.);
          float bz = man * smoothstep(-.034, -.056, f.y + (ax - .05) * .5) * smoothstep(-.046, -.050, f.y - max(0., ax - .022) * 1.2) * smoothstep(-.160, -.120, f.y) * (1. - smoothstep(.0085, .0055, abs(f.y + .0680)) * smoothstep(.028, .022, ax)); d += bz * (.13 + .13 * step(.5, fract(sin(dot(floor(f.xy * 1100.), vec2(12.9898, 78.233))) * 43758.5453)));
          diffuseColor.rgb *= mix(vec3(1.), vec3(1. - d * .80, 1. - d, 1. - d) , dist); rg = clamp(rg - .16 * exp(-pow(ax / .012, 2.)) * smoothstep(-.05, .04, f.y) - .20 * exp(-pow((f.y + .0705) / .004, 2.)) * smoothstep(.020, .010, ax), .1, 1.); }`}
        rg = clamp(rg - (metal ? gr * .7 : gr * .12), .05, 1.);
      } }` : 'float rg = .55;')
    .replace('#include <lights_phong_pars_fragment>', '#include <lights_phong_pars_fragment>\n' + (HD ? SKINL : ''))
    .replace('#include <specularmap_fragment>', 'float specularStrength = 1.;')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vMt.y * 2.2;')
    .replace('#include <lights_phong_fragment>', `
      float sm = metal ? clamp(1.15 - rg * 1.35, .08, .95) : clamp(gl * .85 + (1. - rg) * .35 - .12, 0., .95);
      BlinnPhongMaterial material; material.diffuseColor = diffuseColor.rgb * (metal ? .62 : 1.) * mix(1., cav, .8);
      material.specularColor = metal ? diffuseColor.rgb * (.35 + .75 * gl) : vec3(.035 + .16 * gl * gl) * cav * (soft ? .2 : 1.); material.specularShininess = exp2(1.5 + 6. * sm); material.specularStrength = 1.;${HD ? `
      if (gK > 0) { material.diffuseColor = diffuseColor.rgb * (gK == 1 ? mix(vec3(1.), pow(vec3(saturate(cav)), vec3(.88, 1.02, 1.07)), .85) : vec3(1.)); material.specularStrength = gK == 1 ? cav * cav : 1.; }` : ''}`)
    .replace('#include <opaque_fragment>', `
      vec3 vd = normalize(vViewPosition); float nv = 1. - saturate(dot(normal, vd)), ao = vAo * cav, r3 = nv * nv * nv;
      vec3 amb = reflectedLight.indirectDiffuse; vec3 upv = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
      outgoingLight = reflectedLight.directDiffuse * mix(.62, 1., vAo) + reflectedLight.directSpecular * vAo + totalEmissiveRadiance + amb * 1.5 * ao;${HD ? `
      if (gK > 0) { // кожа и очи: топло засенчване в гънките, отражение от небето според мазнината, без бяла пудра по края
        float f5 = pow(nv, 5.), u = dot(reflect(-vd, normal), upv); vec3 sk = amb / max(diffuseColor.rgb, vec3(.02)) * .8; vec3 ev = mix(sk * .30, sk * 1.15, smoothstep(-.35 - gR * .5, .35 + gR * .5, u));
        if (gK == 1) { vec3 ac = pow(vec3(saturate(vAo * cav)), vec3(.90, 1.02, 1.05)); outgoingLight = reflectedLight.directDiffuse * mix(vec3(.72, .64, .61), vec3(1.), vAo) + reflectedLight.directSpecular * vAo + totalEmissiveRadiance + amb * 1.42 * ac + ev * ac * (gF + .30 * f5 * (1. - gR * .6)) * mix(1.4, .6, gR); }
        else { vec3 R = reflect(-vd, normal); float vis = smoothstep(.22, .62, cav), vh = smoothstep(.1, 1., vPart.x) * smoothstep(-.1, .5, vPart.y), win = 0.;
          #if NUM_DIR_LIGHTS > 0
            win = smoothstep(.976, .999, dot(R, normalize(directionalLights[0].direction + vec3(-.05, -.24, .28)))) * dot(directionalLights[0].color, vec3(.333)); // отблясък от роговицата: има го и когато носът засенчва окото
          #endif
          float up2 = dot(R, upv), sky2 = smoothstep(.02, .55, up2) * (1. - .55 * smoothstep(.62, .95, up2)); outgoingLight = (reflectedLight.directDiffuse + amb * 1.35) * cav + totalEmissiveRadiance + min(reflectedLight.directSpecular, vec3(2.2)) * vh * mix(.22, 1., gIr) + sk * (.030 + .45 * f5 + .055 * sky2) * mix(1., 1.6, gIr) * vis + win * win * .55 * gIr * vh; }
      } else` : ''}
      outgoingLight += (amb * 1.1 + dot(amb, vec3(.35)) * vec3(.9,1.,1.12)) * r3 * uRim * (.35 + .55 * ao) * (kosa || vLay == ${L.strand}. || vLay == ${L.hair}. ? .16 : soft ? .45 : 1.);
      #if NUM_HEMI_LIGHTS > 0
        if (gl > .02${HD ? ' && gK == 0' : ''}) { vec3 rf = reflect(-vd, normal); float u = dot(rf, upv), w = .06 + rg * .55; vec3 sk = hemisphereLights[0].skyColor, gr = hemisphereLights[0].groundColor;
          vec3 ev = mix(gr * .22, sk * .62, smoothstep(-w, w, u)) + sk * .55 * exp(-u * u * (14. - 10. * rg)); if (metal) ev = mix(ev, vec3(dot(ev, vec3(.33))) * vec3(1.03, 1., .96), .75); outgoingLight += ev * ao * (metal ? diffuseColor.rgb * (.45 + .75 * gl) : vec3(.05 + .5 * r3) * gl * gl) * (1.1 - .5 * rg); }
      #endif
      #if NUM_DIR_LIGHTS > 0
        ${HD ? `if (skin) { vec3 Ld = directionalLights[0].direction; outgoingLight += diffuseColor.rgb * directionalLights[0].color * (vec3(.34, .07, .03) * pow(saturate(dot(vd, -Ld)), 3.) * r3) * vAo; }` : ''}
        ${HD ? '' : `if (skin) { float nl = dot(normal, directionalLights[0].direction); outgoingLight += diffuseColor.rgb * directionalLights[0].color * vec3(.045, .020, .012) * smoothstep(-.45, .12, nl) * (1. - smoothstep(.12, .7, nl)) * vAo; }`}
        if (kosa || vLay == ${L.strand}.) { vec3 Lh = directionalLights[0].direction, p0 = dFdx(-vViewPosition), p1 = dFdy(-vViewPosition); vec2 d0 = dFdx(vDuv), d1 = dFdy(vDuv); vec3 Th = p0 * d1.x - p1 * d0.x; Th = normalize(Th - normal * dot(Th, normal) + 1e-6);
          float sh = (dt.g - .6) * .22, wr = saturate(dot(normal, Lh) * .6 + .4); vec3 hh = normalize(Lh + vd); float t1 = dot(normalize(Th + normal * (sh - .06)), hh), t2 = dot(normalize(Th + normal * (sh + .14)), hh), a1 = pow(max(1. - t1 * t1, 0.), 60.), a2 = pow(max(1. - t2 * t2, 0.), 14.);
          outgoingLight += (vec3(.030, .028, .026) * a1 + diffuseColor.rgb * .20 * a2) * directionalLights[0].color * wr * vAo * smoothstep(.2, .8, dt.g); outgoingLight += amb * diffuseColor.rgb * .35 * vAo; }
        else if (pelt) { vec3 hv = normalize(vd + directionalLights[0].direction); float s = dot(hv, normal); float s2 = max(dot(normalize(hv + upv * .35), normal), 0.); outgoingLight += ((diffuseColor.rgb * .16 + vec3(.012, .010, .009)) * pow(max(s, 0.), 18.) + (diffuseColor.rgb * .22 + vec3(.004, .003, .002)) * pow(s2, 6.)) * directionalLights[0].color * vAo * smoothstep(.3, 1., dt.g) * (soft ? .5 : 1.); outgoingLight += amb * (diffuseColor.rgb * .5 + .012) * pow(max(dot(normal, upv), 0.), 3.) * dt.g * vAo; }
      #endif
      ${hq ? `if (vSh > .5) { // рядкото има лек метален отблясък; епичното свети в своя цвят, пулсира и по него пробягва светлина
        float p = fract(vBp.y * .50 + vBp.x * .28 - uTime * .20), gt = exp(-pow((p - .5) * 17., 2.)); vec3 hue = diffuseColor.rgb / max(max(diffuseColor.r, diffuseColor.g), max(diffuseColor.b, .04));
        if (vSh > 5.) { float pu = .62 + .38 * sin(uTime * 1.7 + vBp.y * 2.); hue = mix(hue, vec3(1., .86, .55), .30); outgoingLight += hue * (vMt.y * 1.1 * pu + (gt * (metal ? .60 : .22) + r3 * (metal ? .55 : .38) * pu) * (.7 + .3 * vAo) * vSh / 11.); }
        else if (metal) outgoingLight += mix(hue, vec3(1.), .5) * gt * .10 * vAo; }` : ''}
      outgoingLight = mix(outgoingLight, vFx.rgb, vFx.a);
      #include <opaque_fragment>`);
}
const base = () => new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x9a9a9a, shininess: 34 });
export const bodyMaterial = base(); bodyMaterial.onBeforeRender = hdPump; bodyMaterial.onBeforeCompile = (s) => patch(s, false); bodyMaterial.customProgramCacheKey = () => 'zz-body' + (rich() ? 2 : MQ);
export const ghostMaterial = base(); ghostMaterial.transparent = true; ghostMaterial.depthWrite = false; ghostMaterial.onBeforeCompile = (s) => patch(s, true); ghostMaterial.customProgramCacheKey = () => 'zz-ghost' + (rich() ? 2 : MQ);
/** Змейчетата: много екземпляри с една геометрия и един draw call; костите на всеки са подред в общата текстура (entities-zmeyche.js). */
export const FLOCK_BONES = 32; const flockBones = (s) => { s.vertexShader = s.vertexShader.replace('#include <skinning_pars_vertex>', THREE.ShaderChunk.skinning_pars_vertex.replace('int( i ) * 4', `( int( i ) + gl_InstanceID * ${FLOCK_BONES} ) * 4`)); };
export const flockMaterial = base(); flockMaterial.onBeforeRender = hdPump; flockMaterial.onBeforeCompile = (s) => { patch(s, false); flockBones(s); }; flockMaterial.customProgramCacheKey = () => 'zz-flock' + (rich() ? 2 : MQ);
export const flockDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); flockDepth.onBeforeCompile = flockBones; flockDepth.customProgramCacheKey = () => 'zz-flockd';
