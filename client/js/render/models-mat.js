// Общ материал за всички герои, зверове и постройки: цвят по върхове × слой от масив процедурни текстури
// (шевици, плетена ризница, ламели, козина, вълна, кожа, дърво, люспи...). Един шейдър, без превключване на текстури.
import * as THREE from 'three';
import { rnd } from './models-geo.js';

export const L = { plain: 0, wool: 1, shev1: 2, shev2: 3, mail: 4, lamellar: 5, fur: 6, leather: 7, sash: 8, wood: 9, scales: 10, hair: 11, metal: 12, stone: 13, bone: 14, rug: 15, thatch: 16, skin: 17, planks: 18, wall: 19, felt: 20, feather: 21, tiles: 22, shev3: 23,
  linen: 24, fleece: 25, bark: 26, hide: 27, strand: 28, furc: 29, web: 30,
  brocade: 31, suede: 32, boucle: 33 }; // последните три имат снимка само в HD; без нея ползват лен, кожа и вълна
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
    case L.strand: case L.furc: { // кичури: корен при v=0, връх при v=1
      g.clearRect(0, 0, S, S); const fur = k === L.furc, n = fur ? 210 : 230; for (let i = 0; i < n; i++) { const x0 = (0.06 + 0.88 * R()) * S, l = fur ? S * (0.45 + R() * 0.52) : S * (0.72 + R() * 0.27), v = Math.round((fur ? 125 : 165) + R() * (fur ? 120 : 75)), c = (x0 / S - 0.5), x1 = S * (0.5 + c * (fur ? 1.0 : 0.62)) + (R() - 0.5) * 26 * s, mx = x0 + (R() - 0.5) * 22 * s; const w = (fur ? 5.5 : 4.2) * s * (0.6 + R() * 0.7); const px = -(l) / Math.hypot(l, x1 - x0) * w / 2;
        const q = g.createLinearGradient(0, 0, 0, l), t = (u) => { const z = Math.min(255, v * u) | 0; return `rgb(${z},${z},${z})`; }; q.addColorStop(0, t(0.55)); q.addColorStop(0.4, t(1)); q.addColorStop(1, t(1.12)); g.fillStyle = q; g.beginPath(); g.moveTo(x0 + px, 0); g.quadraticCurveTo(mx + px, l * 0.55, x1, l); g.quadraticCurveTo(mx - px, l * 0.55, x0 - px, 0); g.fill(); } break; }
    case L.web: { fill('#d0d0d0'); for (let i = 0; i < 16; i++) { let x = R() * S, y = S; g.strokeStyle = `rgba(0,0,0,${0.18 + R() * 0.2})`; let w = (2 + R() * 4) * s; for (let j = 0; j < 10; j++) { const X = x + (R() - 0.5) * 34 * s, Y = y - S / 10; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); if (R() < 0.6) { g.lineWidth = w * 0.4; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + (R() - 0.5) * 70 * s, Y - 26 * s); g.stroke(); } x = X; y = Y; w *= 0.86; } } speck(3500, 0.12, 3 * s); break; }
    default: fill('#ffffff');
  }
}
// Сила на релефа и грапавост за слоевете, рисувани с код (снимките носят своя грапавост).
const REL = { [L.plain]: 0.25, [L.wool]: 1.7, [L.shev1]: 1.1, [L.shev2]: 1.1, [L.shev3]: 1.1, [L.mail]: 2.2, [L.lamellar]: 1.8, [L.fur]: 1.5, [L.leather]: 1.5, [L.sash]: 1.0, [L.wood]: 1.3, [L.scales]: 2.4, [L.hair]: 1.4, [L.metal]: 0.7, [L.stone]: 2.6, [L.bone]: 0.9, [L.rug]: 1.2, [L.thatch]: 1.6, [L.skin]: 0.55, [L.planks]: 1.6, [L.wall]: 1.6, [L.felt]: 1.5, [L.feather]: 1.5, [L.tiles]: 1.6, [L.linen]: 1.5, [L.fleece]: 2.4, [L.bark]: 3.2, [L.hide]: 0.8, [L.strand]: 0.8, [L.furc]: 0.6, [L.web]: 1.2 };
const RGH = { [L.mail]: 0.38, [L.lamellar]: 0.34, [L.metal]: 0.3, [L.scales]: 0.42, [L.skin]: 0.55, [L.bone]: 0.5, [L.leather]: 0.55, [L.hair]: 0.45, [L.strand]: 0.45, [L.hide]: 0.6, [L.plain]: 0.35, [L.web]: 0.5 };
function fillLayer(k, g, data, nd, hb) {
  const n = S * S, o = k * n * 4, ph = photos && photos[k];
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); if (ph) g.drawImage(ph, 0, 0, S, S); else { if (k < CARD || k > CARD + 1) g.setTransform(1, 0, 0, -1, 0, S); paint(k, g, rnd(k * 77 + 5)); }
  const d = g.getImageData(0, 0, S, S).data; const r0 = (RGH[k] ?? 0.85) * 255;
  for (let i = 0, j = o; i < n; i++, j += 4) { const q = i * 4; if (ph) { data[j] = data[j + 1] = data[j + 2] = d[q]; data[j + 3] = 255; hb[i] = d[q + 2]; if (nd) nd[j + 2] = d[q + 1]; } else { data[j] = d[q]; data[j + 1] = d[q + 1]; data[j + 2] = d[q + 2]; data[j + 3] = d[q + 3]; hb[i] = (d[q] * 3 + d[q + 1] * 5 + d[q + 2] * 2) / 10; if (nd) nd[j + 2] = Math.min(255, r0 + (128 - hb[i]) * 0.12); } }
  if (!nd) return; const m = S - 1, z = REL[k] ?? 1;
  for (let y = 0; y < S; y++) { const a = y * S, u = ((y + 1) & m) * S, w = ((y - 1) & m) * S; for (let x = 0; x < S; x++) { const dx = (hb[a + ((x - 1) & m)] - hb[a + ((x + 1) & m)]) * z, dy = (hb[w + x] - hb[u + x]) * z, l = 127 / Math.sqrt(dx * dx + dy * dy + 16129), j = o + (a + x) * 4; nd[j] = 128 + dx * l; nd[j + 1] = 128 + dy * l; nd[j + 3] = hb[a + x]; } }
}
const arr = (d, srgb) => { const t = new THREE.DataArrayTexture(d, S, S, LAYERS); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = srgb ? 4 : 2; t.needsUpdate = true; return t; };
let MQ = 1; // 0 ниско: без релеф; 1 средно; 2 високо
const NONE = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 128]), 1, 1, 1); NONE.needsUpdate = true;
export const uni = { uTime: { value: 0 }, uRim: { value: 1 }, uGhost: { value: new THREE.Vector4(0, 0, 0, 0) }, tDetail: { value: null }, tNorm: { value: NONE }, tHd: { value: NONE }, tHdN: { value: NONE }, uHd: { value: 0 } };
export function detailTexture() {
  if (tex) return tex; S = MQ ? 512 : 256;
  const data = new Uint8Array(S * S * 4 * LAYERS), nd = MQ ? new Uint8Array(S * S * 4 * LAYERS) : null, cv = document.createElement('canvas'), hb = new Float32Array(S * S); cv.width = cv.height = S; const g = cv.getContext('2d', { willReadFrequently: true });
  for (let k = 0; k < LAYERS; k++) fillLayer(k, g, data, nd, hb);
  uni.tDetail.value = tex = arr(data, true); if (nd) uni.tNorm.value = ntex = arr(nd, false); return tex;
}
/** Снимани материали (Poly Haven, CC0): R албедо, G грапавост, B височина. Липсват ли, остават рисуваните. */
let ml = null;
export const matsLoaded = () => ml || (ml = fetch(new URL('../../assets/models/mat.bin', import.meta.url)).then((r) => { if (!r.ok) throw new Error('mat ' + r.status); return r.arrayBuffer(); }).then(async (b) => {
  const n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), P = {}; await Promise.all(H.l.map(async ([k, o, l]) => { P[k] = await createImageBitmap(new Blob([new Uint8Array(b, 4 + n + o, l)], { type: 'image/jpeg' }), { colorSpaceConversion: 'none' }); })); photos = P; if (tex) rebuild(); return true;
}).catch((e) => { console.warn('Снимките на материалите не се заредиха, ползвам рисувани', e); return false; }));
function rebuild() { tex?.dispose(); ntex?.dispose(); tex = ntex = null; uni.tNorm.value = NONE; detailTexture(); }
/** Ниво на материала: 'low' без релеф, 'medium', 'high'. */
export function setMatQuality(q) { const m = { low: 0, medium: 1, high: 2, ultra: 3 }[q] ?? 1; hdWant(Math.max(0, m - 1)); if (m === MQ) return; const re = !m !== !MQ; MQ = m; if (tex && re) rebuild(); bodyMaterial.needsUpdate = ghostMaterial.needsUpdate = true; }

// ---------- HD материали (високо и ултра): снимки и релеф с 2-3 пъти по-висока резолюция, свалят се след тръгването ----------
const HDL = [1, 20, 24, 7, 25, 26, 13, 12, 31, 32, 33, 2, 3, 23, 15, 8, 4, 5, 10, 17, 6, 27, 11]; // слой → място в HD масива; файлове chars-<слой>-{c,n}{1,2}.webp
const hdIx = Array.from({ length: 34 }, (_, k) => HDL.indexOf(k)), hd = { lvl: 0, gen: 0, q: [], left: 0, frame: -1, c: null, n: null, tries: 0 };
const hdDrop = () => { hd.gen++; hd.lvl = 0; hd.q.forEach((e) => e.bm.close?.()); hd.q.length = 0; hd.left = 0; uni.uHd.value = 0; hd.c?.dispose(); hd.n?.dispose(); hd.c = hd.n = null; uni.tHd.value = uni.tHdN.value = NONE; };
/** Пуска лениво сваляне за нивото; липсва ли файл, оставаме на обикновените текстури. */
function hdWant(lvl) {
  if (hd.lvl === lvl) return; hdDrop(); if (!lvl) return; hd.lvl = lvl; const gen = hd.gen; const jobs = []; HDL.forEach((k, i) => { for (const t of 'cn') jobs.push([k, i, t]); }); hd.left = jobs.length;
  const next = async () => { while (jobs.length && gen === hd.gen) { if (hd.q.length > 3) { await new Promise((r) => setTimeout(r, 60)); continue; } const [k, i, t] = jobs.shift(); const r = await fetch(new URL(`../../assets/hd/chars-${k}-${t}${lvl}.webp`, import.meta.url)); if (!r.ok) throw new Error('hd ' + r.status); const bm = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); if (gen !== hd.gen) { bm.close?.(); return; } hd.q.push({ bm, i, t }); } };
  setTimeout(() => { if (gen === hd.gen) Promise.all([next(), next(), next()]).catch((e) => { if (gen !== hd.gen) return; console.warn('HD материалите липсват, оставам на обикновените', e.message); hdDrop(); hd.lvl = lvl; }); }, 2500);
}
/** По една текстура на кадър към видеопаметта, после плавно преливане. */
const at3 = new THREE.Vector3();
function hdPump(rd) {
  if (!hd.lvl || (!hd.left && uni.uHd.value >= 1)) return; const f = rd.info.render.frame; if (f === hd.frame) return; hd.frame = f;
  if (!hd.left) { if (hd.c) uni.uHd.value = Math.min(1, uni.uHd.value + 0.04); return; } const e = hd.q.shift(); if (!e) return;
  const mk = (srgb) => { const t = new THREE.DataArrayTexture(null, e.bm.width, e.bm.height, HDL.length); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.mipmapsAutoUpdate = false; t.anisotropy = srgb ? 8 : 4; t.source.dataReady = false; t.userData.n = 0; t.needsUpdate = true; return t; };
  if (!hd.c) { hd.c = mk(true); hd.n = mk(false); rd.initTexture(hd.c); rd.initTexture(hd.n); }
  const src = new THREE.Texture(e.bm); src.flipY = false; hd.left--; const T = e.t === 'c' ? hd.c : hd.n; T.mipmapsAutoUpdate = ++T.userData.n === HDL.length; rd.copyTextureToTexture(src, T, null, at3.set(0, 0, e.i)); T.mipmapsAutoUpdate = false; src.dispose(); e.bm.close?.();
  if (!hd.left) { uni.tHd.value = hd.c; uni.tHdN.value = hd.n; }
}
export const hdState = () => ({ lvl: hd.lvl, left: hd.left, mix: uni.uHd.value });

function patch(sh, ghost) {
  detailTexture(); Object.assign(sh.uniforms, uni); const hq = MQ > 0, HD = MQ > 1;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
    attribute vec4 aMat; varying vec2 vDuv; varying vec3 vMt; flat varying float vLay; varying vec4 vFx; varying vec4 vTn; varying float vAo;`)
    .replace('#include <color_vertex>', `#include <color_vertex>
    vColor.rgb *= vColor.rgb; vAo = vColor.a; vColor.a = 1.; vDuv = uv; vLay = aMat.x; vMt = vec3(aMat.y/255., aMat.z/255., 1.); vFx = vec4(0.); vTn = vec4(0.);
    #ifdef USE_SKINNING
      { mat4 pm = getBoneMatrix(0.); vFx = pm[0]; vTn = pm[1]; vMt.z = pm[2].x; vMt.y *= pm[2].y; }
    #endif`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    uniform mediump sampler2DArray tDetail, tNorm; ${HD ? `uniform mediump sampler2DArray tHd, tHdN; uniform float uHd; const int hdIx[34] = int[34](${hdIx.join(',')});` : ''} uniform float uTime, uRim; uniform vec4 uGhost; varying vec2 vDuv; varying vec3 vMt; flat varying float vLay; varying vec4 vFx; varying vec4 vTn; varying float vAo;
    float bayer4(vec2 p){ ivec2 i=ivec2(p)&3; int k=i.x+i.y*4; float m[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.); return (m[k]+.5)/16.; }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
    if (vMt.z < .99 && vMt.z < bayer4(gl_FragCoord.xy)) discard;
    float bl = vLay < 30.5 ? vLay : vLay < 31.5 ? ${L.linen}. : vLay < 32.5 ? ${L.leather}. : ${L.wool}.; vec4 dt = texture(tDetail, vec3(vDuv, bl));
    ${HD ? 'int hx = hdIx[int(vLay + .5)]; float hw = hx < 0 ? 0. : uHd * (1. - smoothstep(24., 40., vViewPosition.z)); vec2 gx = dFdx(vDuv), gy = dFdy(vDuv); if (hw > 0.) dt.rgb = mix(dt.rgb, textureGrad(tHd, vec3(vDuv, float(hx)), gx, gy).rgb, hw);' : ''} bool card = vLay > ${CARD}.0 - .5 && vLay < ${CARD}.0 + 1.5;
    if (card && dt.a < .16 + .40 * bayer4(gl_FragCoord.xy)) discard; bool soft = vLay == ${L.fur}. || vLay == ${L.fleece}. || vLay == ${L.furc}.;
    diffuseColor.rgb *= dt.rgb; diffuseColor.rgb = mix(diffuseColor.rgb, vTn.rgb * (.25 + dot(diffuseColor.rgb, vec3(.6))), vTn.a);
    bool metal = vLay == ${L.mail}. || vLay == ${L.lamellar}. || vLay == ${L.metal}.; bool skin = vLay == ${L.skin}.;
    float gl = vMt.x, cav = 1.;
    ${ghost ? 'diffuseColor.rgb = mix(diffuseColor.rgb, uGhost.rgb, .55); diffuseColor.a = .62;' : ''}`)
    .replace('#include <normal_fragment_maps>', hq ? `
    float rg = .6; { vec4 nt = texture(tNorm, vec3(vDuv, bl)); ${HD ? 'if (hw > 0.) nt = mix(nt, vec4(textureGrad(tHdN, vec3(vDuv, float(hx)), gx, gy).rgb, .72 + .28 * smoothstep(.1, .6, dt.g)), hw);' : ''} rg = nt.b; cav = mix(.72, 1.06, nt.a);
      vec2 nx = nt.xy * 2. - 1.; float fade = 1. - smoothstep(9., 34., vViewPosition.z);
      vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vDuv), s1 = dFdy(vDuv);
      vec3 a = cross(q1, normal), b = cross(normal, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float dd = max(dot(T, T), dot(B, B));
      if (dd > 0. && fade > 0.) { float k = faceDirection * inversesqrt(dd) * fade; normal = normalize(normal + (T * nx.x + B * nx.y) * k); } }` : 'float rg = .55;')
    .replace('#include <specularmap_fragment>', 'float specularStrength = 1.;')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vMt.y * 2.2;')
    .replace('#include <lights_phong_fragment>', `
      float sm = metal ? clamp(1.15 - rg * 1.35, .08, .95) : clamp(gl * .85 + (1. - rg) * .35 - .12, 0., .95);
      BlinnPhongMaterial material; material.diffuseColor = diffuseColor.rgb * (metal ? .62 : 1.) * mix(1., cav, .8);
      material.specularColor = metal ? diffuseColor.rgb * (.35 + .75 * gl) : vec3(.035 + .16 * gl * gl) * cav * (soft ? .2 : 1.); material.specularShininess = exp2(1.5 + 6. * sm); material.specularStrength = 1.;`)
    .replace('#include <opaque_fragment>', `
      vec3 vd = normalize(vViewPosition); float nv = 1. - saturate(dot(normal, vd)), ao = vAo * cav, r3 = nv * nv * nv;
      vec3 amb = reflectedLight.indirectDiffuse; vec3 upv = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
      outgoingLight = reflectedLight.directDiffuse * mix(.62, 1., vAo) + reflectedLight.directSpecular * vAo + totalEmissiveRadiance + amb * 1.5 * ao;
      outgoingLight += (amb * 1.1 + dot(amb, vec3(.35)) * vec3(.9,1.,1.12)) * r3 * uRim * (.35 + .55 * ao) * (soft ? .25 : 1.);
      #if NUM_HEMI_LIGHTS > 0
        if (gl > .02) { vec3 rf = reflect(-vd, normal); float u = dot(rf, upv), w = .06 + rg * .55; vec3 sk = hemisphereLights[0].skyColor, gr = hemisphereLights[0].groundColor;
          vec3 ev = mix(gr * .22, sk * .62, smoothstep(-w, w, u)) + sk * .55 * exp(-u * u * (14. - 10. * rg)); if (metal) ev = mix(ev, vec3(dot(ev, vec3(.33))) * vec3(1.03, 1., .96), .75); outgoingLight += ev * ao * (metal ? diffuseColor.rgb * (.45 + .75 * gl) : vec3(.05 + .5 * r3) * gl * gl) * (1.1 - .5 * rg); }
      #endif
      #if NUM_DIR_LIGHTS > 0
        ${HD ? `if (skin) { vec3 Ld = directionalLights[0].direction; float w = saturate((dot(normal, Ld) + .5) / 1.5), n0 = saturate(dot(normal, Ld)); outgoingLight += diffuseColor.rgb * directionalLights[0].color * (vec3(.070, .030, .018) * max(0., w - n0) + vec3(.34, .07, .03) * pow(saturate(dot(vd, -Ld)), 3.) * r3) * vAo; }` : ''}
        if (skin) { float nl = dot(normal, directionalLights[0].direction); outgoingLight += diffuseColor.rgb * directionalLights[0].color * ${HD ? 'vec3(.026, .012, .008)' : 'vec3(.105, .026, .012)'} * smoothstep(-.45, .12, nl) * (1. - smoothstep(.12, .7, nl)) * vAo; }
        if (card || vLay == ${L.hair}.) { vec3 hv = normalize(vd + directionalLights[0].direction); float s = dot(hv, normal); outgoingLight += diffuseColor.rgb * directionalLights[0].color * (.10 * pow(max(s, 0.), 18.)) * vAo * dt.g * (soft ? .15 : 1.); }
      #endif
      outgoingLight = mix(outgoingLight, vFx.rgb, vFx.a);
      #include <opaque_fragment>`);
}
const base = () => new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x9a9a9a, shininess: 34 });
export const bodyMaterial = base(); bodyMaterial.onBeforeRender = hdPump; bodyMaterial.onBeforeCompile = (s) => patch(s, false); bodyMaterial.customProgramCacheKey = () => 'zz-body' + Math.min(2, MQ);
export const ghostMaterial = base(); ghostMaterial.transparent = true; ghostMaterial.depthWrite = false; ghostMaterial.onBeforeCompile = (s) => patch(s, true); ghostMaterial.customProgramCacheKey = () => 'zz-ghost' + Math.min(2, MQ);
