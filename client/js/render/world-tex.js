// Рисувани текстури, създадени в браузъра: резерва, ако снимките от assets/world не се заредят. Шумът и подредбата на атласа са за всички.
import * as THREE from 'three';
import { rng, noise2, fbm } from '../../shared/noise.js';

const cv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
const TAU = Math.PI * 2;

/** Рисува с превъртане през ръба, за да се повтаря без шев. */
function tile(S, seed, paint) {
  const c = cv(S), g = c.getContext('2d', { willReadFrequently: true }), R = rng(seed);
  const wrap = (x, y, r, f) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const X = x + i * S, Y = y + j * S; if (X + r < 0 || Y + r < 0 || X - r > S || Y - r > S) continue; g.save(); g.translate(X, Y); f(g); g.restore(); } };
  g.lineCap = 'round'; g.lineJoin = 'round'; paint(g, R, wrap, S); return g.getImageData(0, 0, S, S).data;
}
const blotch = (wrap, R, S, n, rad, col) => { for (let i = 0; i < n; i++) { const r = rad * (0.5 + R()), x = R() * S, y = R() * S, c = col(R); wrap(x, y, r, (g) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, c); q.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); }); } };
const facet = (g, R, r, n = 7) => { g.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * TAU + R() * 0.4, q = r * (0.72 + R() * 0.34); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q * 0.82); } g.closePath(); };

const GROUND = {
  grass: (g, R, wrap, S) => { // неутрална светлост: оцветява я областта
    g.fillStyle = '#7f7f7a'; g.fillRect(0, 0, S, S); blotch(wrap, R, S, 90, S * 0.13, (r) => hsl(70, 14, r() < 0.5 ? 36 : 62, 0.22));
    for (let i = 0; i < 5200; i++) { const l = 32 + R() * 34 + (i / 5200) * 10, L = S * (0.018 + R() * 0.034), a = -Math.PI / 2 + (R() - 0.5) * 1.5, w = 1.2 + R() * 2.4; wrap(R() * S, R() * S, L, (q) => { q.strokeStyle = hsl(62 + R() * 40, 12, l, 0.72); q.lineWidth = w; q.beginPath(); q.moveTo(0, 0); q.quadraticCurveTo(Math.cos(a) * L * 0.5 + 1.5, Math.sin(a) * L * 0.5, Math.cos(a + 0.3) * L, Math.sin(a + 0.3) * L); q.stroke(); }); }
  },
  dirt: (g, R, wrap, S) => { // утъпкана пръст: меки петна, следи, слама и малко разни камъчета
    g.fillStyle = '#a38460'; g.fillRect(0, 0, S, S); blotch(wrap, R, S, 60, S * 0.2, (r) => hsl(30 + r() * 8, 28, r() < 0.5 ? 40 : 60, 0.3)); blotch(wrap, R, S, 130, S * 0.06, (r) => hsl(28 + r() * 10, 30, r() < 0.6 ? 38 : 62, 0.28));
    for (let i = 0; i < 420; i++) wrap(R() * S, R() * S, 40, (q) => { q.strokeStyle = hsl(28 + R() * 10, 28, R() < 0.55 ? 34 : 66, 0.16 + R() * 0.16); q.lineWidth = 1.5 + R() * 5; const a = R() * TAU, L = 8 + R() * 28; q.beginPath(); q.moveTo(0, 0); q.quadraticCurveTo(Math.cos(a) * L * 0.5 + 4, Math.sin(a) * L * 0.5, Math.cos(a + 0.3) * L, Math.sin(a + 0.3) * L); q.stroke(); });
    for (let i = 0; i < 130; i++) wrap(R() * S, R() * S, 20, (q) => { q.strokeStyle = hsl(44, 42, 58 + R() * 14, 0.4); q.lineWidth = 1.2; const a = R() * TAU, L = 5 + R() * 11; q.beginPath(); q.moveTo(0, 0); q.lineTo(Math.cos(a) * L, Math.sin(a) * L); q.stroke(); });
    const cl = Array.from({ length: 9 }, () => [R() * S, R() * S]);
    for (let i = 0; i < 120; i++) { const c = cl[(R() * 9) | 0], u = R() < 0.65, r = S * (0.003 + R() * R() * R() * 0.02), l = 40 + R() * 18, h = 24 + R() * 24, x = u ? c[0] + (R() - 0.5) * S * 0.16 : R() * S, y = u ? c[1] + (R() - 0.5) * S * 0.16 : R() * S; wrap(((x % S) + S) % S, ((y % S) + S) % S, r * 2, (q) => { q.rotate(R() * 0.8 - 0.4); q.fillStyle = hsl(26, 26, 26, 0.32); facet(q, R, r * 1.08); q.fill(); q.translate(-r * 0.1, -r * 0.16); q.fillStyle = hsl(h, 15, l, 0.92); facet(q, R, r * 0.92); q.fill(); q.fillStyle = hsl(h + 6, 18, l + 9, 0.5); q.translate(-r * 0.14, -r * 0.2); facet(q, R, r * 0.5); q.fill(); }); }
  },
  rock: (g, R, wrap, S) => { // едри скални плочи със светли ръбове
    g.fillStyle = '#77736c'; g.fillRect(0, 0, S, S); blotch(wrap, R, S, 60, S * 0.2, (r) => hsl(34, 8, r() < 0.5 ? 34 : 58, 0.3));
    for (let i = 0; i < 260; i++) { const k = i / 260, r = S * (0.2 - k * 0.15) * (0.6 + R() * 0.6), l = 40 + R() * 17, h = 26 + R() * 24, a = (R() - 0.5) * 0.7; wrap(R() * S, R() * S, r * 1.7, (q) => { q.rotate(a); q.scale(1, 1.35); q.fillStyle = hsl(h, 7, l - 13, 0.3); q.save(); q.translate(r * 0.07, r * 0.08); facet(q, R, r, 5); q.fill(); q.restore(); const G = q.createLinearGradient(-r * 0.4, -r, r * 0.4, r); G.addColorStop(0, hsl(h, 9, l + 9, 0.55)); G.addColorStop(1, hsl(h, 8, l - 7, 0.5)); q.fillStyle = G; facet(q, R, r * 0.95, 5); q.fill(); }); }
    for (let i = 0; i < 170; i++) wrap(R() * S, R() * S, 90, (q) => { const li = R() < 0.45; q.strokeStyle = hsl(34, 10, li ? 68 : 20, li ? 0.22 : 0.3); q.lineWidth = 1 + R() * 2; q.beginPath(); q.moveTo(0, 0); let x = 0, y = 0; for (let k = 0; k < 4; k++) q.lineTo(x += (R() - 0.5) * 26, y += R() * 24); q.stroke(); });
  },
  sand: (g, R, wrap, S) => {
    g.fillStyle = '#dcc48f'; g.fillRect(0, 0, S, S); blotch(wrap, R, S, 80, S * 0.14, (r) => hsl(40, 45, r() < 0.5 ? 64 : 80, 0.3));
    for (let i = 0; i < 26; i++) { const y = (i + R() * 0.6) / 26 * S; g.strokeStyle = hsl(38, 38, 58, 0.35); g.lineWidth = 2 + R() * 3; g.beginPath(); for (let x = 0; x <= S; x += 16) g.lineTo(x, y + Math.sin(x / S * TAU * 2 + i) * 5 + Math.sin(x / S * TAU * 5 + i * 2) * 2); g.stroke(); g.strokeStyle = hsl(44, 60, 86, 0.35); g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= S; x += 16) g.lineTo(x, y - 4 + Math.sin(x / S * TAU * 2 + i) * 5 + Math.sin(x / S * TAU * 5 + i * 2) * 2); g.stroke(); }
    for (let i = 0; i < 160; i++) { const r = 1 + R() * 3; wrap(R() * S, R() * S, 6, (q) => { q.fillStyle = hsl(30 + R() * 20, 20, 50 + R() * 40, 0.7); facet(q, R, r); q.fill(); }); }
  },
  snow: (g, R, wrap, S) => { g.fillStyle = '#e9f1f8'; g.fillRect(0, 0, S, S); blotch(wrap, R, S, 110, S * 0.15, (r) => hsl(212, 45, r() < 0.4 ? 84 : 98, 0.4)); for (let i = 0; i < 220; i++) wrap(R() * S, R() * S, 40, (q) => { q.strokeStyle = hsl(214, 50, R() < 0.5 ? 82 : 100, 0.35); q.lineWidth = 2 + R() * 3; q.beginPath(); q.moveTo(0, 0); q.quadraticCurveTo(18, -6 + R() * 8, 38, 0); q.stroke(); }); },
  forest: (g, R, wrap, S) => {
    g.fillStyle = '#5d5233'; g.fillRect(0, 0, S, S); blotch(wrap, R, S, 90, S * 0.12, (r) => (r() < 0.45 ? hsl(82, 36, 26, 0.42) : hsl(32, 34, 26, 0.35)));
    for (let i = 0; i < 1500; i++) { const r = S * (0.007 + R() * 0.012), h = R() < 0.7 ? 22 + R() * 22 : 70 + R() * 25, l = 24 + R() * 26; wrap(R() * S, R() * S, r * 2, (q) => { q.rotate(R() * TAU); q.fillStyle = hsl(h, 42, l, 0.85); q.beginPath(); q.ellipse(0, 0, r * 1.3, r * 0.6, 0, 0, TAU); q.fill(); q.strokeStyle = hsl(h, 38, l + 14, 0.6); q.lineWidth = 1; q.beginPath(); q.moveTo(-r, 0); q.lineTo(r, 0); q.stroke(); }); }
    for (let i = 0; i < 60; i++) wrap(R() * S, R() * S, 40, (q) => { q.rotate(R() * TAU); q.strokeStyle = hsl(26, 28, 22, 0.9); q.lineWidth = 2 + R() * 2; q.beginPath(); q.moveTo(0, 0); q.lineTo(16 + R() * 20, R() * 6); q.stroke(); });
  },
  field: (g, R, wrap, S) => { // оран/ожънат ред
    g.fillStyle = '#8f7440'; g.fillRect(0, 0, S, S); const n = 8;
    for (let i = 0; i < n; i++) { const y = i / n * S, q = g.createLinearGradient(0, y, 0, y + S / n); q.addColorStop(0, '#5c4526'); q.addColorStop(0.35, '#a78a4c'); q.addColorStop(0.7, '#c3a55c'); q.addColorStop(1, '#5c4526'); g.fillStyle = q; g.fillRect(0, y, S, S / n + 1); }
    for (let i = 0; i < 2600; i++) { const y = ((R() * n) | 0) / n * S + S / n * (0.3 + R() * 0.5); wrap(R() * S, y, 20, (q) => { q.strokeStyle = hsl(42 + R() * 10, 50, 40 + R() * 34, 0.7); q.lineWidth = 1.5 + R() * 1.5; q.beginPath(); q.moveTo(0, 0); q.lineTo((R() - 0.5) * 9, -6 - R() * 12); q.stroke(); }); }
  },
  pave: (g, R, wrap, S) => { // калдъръм
    g.fillStyle = '#5f564a'; g.fillRect(0, 0, S, S); const n = 9, q = S / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const l = 48 + R() * 20, h = 30 + R() * 14; wrap((i + (j & 1) * 0.5 + 0.5 + (R() - 0.5) * 0.12) * q, (j + 0.5) * q, q, (c) => { c.fillStyle = hsl(h, 10, l - 16); facet(c, R, q * 0.53, 8); c.fill(); c.translate(-1.5, -2.5); c.fillStyle = hsl(h, 12, l); facet(c, R, q * 0.47, 8); c.fill(); c.translate(-q * 0.07, -q * 0.09); c.fillStyle = hsl(h + 6, 14, l + 9, 0.55); facet(c, R, q * 0.27, 7); c.fill(); }); }
  },
};
const row = (g, S, n, f) => { for (let i = 0; i < n; i++) f(i / n * S, S / n, i); };
const BUILD = {
  plaster: (g, R, wrap, S) => { g.fillStyle = '#e4d8bd'; g.fillRect(0, 0, S, S); blotch(wrap, R, S, 70, S * 0.16, (r) => hsl(38, 32, r() < 0.5 ? 70 : 90, 0.32)); for (let i = 0; i < 90; i++) wrap(R() * S, R() * S, 60, (q) => { q.strokeStyle = hsl(36, 26, R() < 0.5 ? 66 : 93, 0.35); q.lineWidth = 3 + R() * 6; q.beginPath(); q.moveTo(0, 0); q.quadraticCurveTo(24, (R() - 0.5) * 16, 52, (R() - 0.5) * 12); q.stroke(); }); for (let i = 0; i < 7; i++) wrap(R() * S, R() * S, 40, (q) => { q.fillStyle = hsl(20, 34, 48, 0.45); facet(q, R, 12 + R() * 16); q.fill(); }); },
  // opus mixtum: редове камък, препасани с червени тухли
  roman: (g, R, wrap, S) => {
    g.fillStyle = '#b9ab93'; g.fillRect(0, 0, S, S); const rows = [[0, 0.17], [0.17, 0.17], [0.34, 0.17], [0.51, 0.17]], br = [0.69, 0.767, 0.844, 0.921];
    rows.forEach(([y, h], j) => { const n = 5; for (let i = 0; i < n; i++) { const w = S / n, l = 60 + R() * 16; wrap((i + 0.5 + (j & 1) * 0.5) * w, (y + h / 2) * S, w, (q) => { const a = w * 0.94, b = h * S * 0.88; q.fillStyle = hsl(36, 14, l - 20); q.fillRect(-a / 2, -b / 2, a, b); q.fillStyle = hsl(34 + R() * 12, 17, l); q.fillRect(-a / 2, -b / 2, a - 4, b - 5); q.fillStyle = hsl(42, 24, l + 11, 0.7); q.fillRect(-a / 2 + 2, -b / 2 + 2, a - 9, 4); for (let k = 0; k < 4; k++) { q.fillStyle = hsl(34, 14, l - 10, 0.4); q.fillRect((R() - 0.5) * a * 0.8, (R() - 0.5) * b * 0.7, 4 + R() * 14, 3); } }); } });
    br.forEach((y, j) => { const n = 7; for (let i = 0; i < n; i++) { const w = S / n, l = 40 + R() * 13; wrap((i + 0.5 + (j & 1) * 0.5) * w, (y + 0.036) * S, w, (q) => { const a = w * 0.93, b = 0.058 * S; q.fillStyle = hsl(14, 48, l - 14); q.fillRect(-a / 2, -b / 2, a, b); q.fillStyle = hsl(12 + R() * 8, 50, l); q.fillRect(-a / 2, -b / 2, a - 3, b - 4); q.fillStyle = hsl(18, 60, l + 13, 0.6); q.fillRect(-a / 2 + 2, -b / 2 + 1, a - 7, 3); }); } });
  },
  tiles: (g, R, wrap, S) => { // турски/римски керемиди, ред над ред
    g.fillStyle = '#7c3a22'; g.fillRect(0, 0, S, S); const n = 6, m = 8;
    for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const w = S / m, h = S / n, l = 40 + R() * 15, u = 12 + R() * 10; wrap((i + 0.5) * w, (j + 0.5) * h, h, (q) => { const k = q.createLinearGradient(-w / 2, 0, w / 2, 0); k.addColorStop(0, hsl(u, 52, l - 20)); k.addColorStop(0.35, hsl(u, 58, l + 9)); k.addColorStop(0.65, hsl(u, 55, l)); k.addColorStop(1, hsl(u, 50, l - 23)); q.fillStyle = k; q.beginPath(); q.moveTo(-w / 2, -h / 2); q.lineTo(w / 2, -h / 2); q.lineTo(w * 0.47, h * 0.36); q.quadraticCurveTo(0, h * 0.62, -w * 0.47, h * 0.36); q.fill(); q.strokeStyle = hsl(12, 50, 16, 0.55); q.lineWidth = 3; q.beginPath(); q.moveTo(-w * 0.47, h * 0.38); q.quadraticCurveTo(0, h * 0.64, w * 0.47, h * 0.38); q.stroke(); }); }
  },
  planks: (g, R, wrap, S) => { row(g, S, 6, (y, h) => { const l = 50 + R() * 12, u = 28 + R() * 6; g.fillStyle = hsl(u, 32, l); g.fillRect(0, y, S, h); for (let i = 0; i < 26; i++) { g.strokeStyle = hsl(u, 32, l + (R() < 0.5 ? -9 : 9), 0.5); g.lineWidth = 1 + R() * 2; const Y = y + R() * h, k = (R() * 3 + 1) | 0; g.beginPath(); for (let x = 0; x <= S; x += 32) g.lineTo(x, Y + Math.sin(x / S * TAU * k) * 3); g.stroke(); } g.fillStyle = hsl(24, 45, 12, 0.85); g.fillRect(0, y + h - 5, S, 5); g.fillStyle = hsl(32, 45, l + 17, 0.65); g.fillRect(0, y, S, 3); const X = R() * S; g.fillStyle = hsl(24, 45, 12, 0.85); g.fillRect(X, y, 4, h); g.fillStyle = hsl(30, 10, 24); for (const d of [-10, 13]) { g.beginPath(); g.arc(X + d, y + h * 0.3, 2.6, 0, TAU); g.arc(X + d, y + h * 0.7, 2.6, 0, TAU); g.fill(); } }); },
  logs: (g, R, wrap, S) => { row(g, S, 5, (y, h) => { const l = 50 + R() * 8, q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, hsl(26, 36, 20)); q.addColorStop(0.22, hsl(32, 34, l + 12)); q.addColorStop(0.5, hsl(30, 34, l)); q.addColorStop(1, hsl(26, 38, 22)); g.fillStyle = q; g.fillRect(0, y, S, h + 1); for (let i = 0; i < 24; i++) { g.strokeStyle = hsl(26, 38, l + (R() < 0.6 ? -14 : 12), 0.45); g.lineWidth = 1 + R() * 2; const Y = y + h * (0.15 + R() * 0.7); let x = R() * S; g.beginPath(); g.moveTo(x, Y); g.lineTo(x + 30 + R() * 90, Y + (R() - 0.5) * 5); g.stroke(); } }); },
  thatch: (g, R, wrap, S) => { g.fillStyle = '#9a7a3e'; g.fillRect(0, 0, S, S); for (let j = 0; j < 5; j++) { const y = j / 5 * S; for (let i = 0; i < 620; i++) { const L = S * (0.12 + R() * 0.12), l = 34 + R() * 34; wrap(R() * S, y + R() * S / 5, L, (q) => { q.strokeStyle = hsl(38 + R() * 12, 44, l, 0.8); q.lineWidth = 1.4 + R() * 1.8; q.beginPath(); q.moveTo(0, 0); q.lineTo((R() - 0.5) * 12, L); q.stroke(); }); } g.fillStyle = hsl(32, 45, 16, 0.4); g.fillRect(0, y, S, 9); } },
  felt: (g, R, wrap, S) => { g.fillStyle = '#e6dcc6'; g.fillRect(0, 0, S, S); blotch(wrap, R, S, 90, S * 0.12, (r) => hsl(38, 26, r() < 0.5 ? 72 : 91, 0.35)); for (let i = 0; i < 900; i++) wrap(R() * S, R() * S, 14, (q) => { q.strokeStyle = hsl(36, 22, 60 + R() * 34, 0.3); q.lineWidth = 1.2; q.beginPath(); q.moveTo(0, 0); q.lineTo((R() - 0.5) * 22, (R() - 0.5) * 16); q.stroke(); }); for (const x of [0, 0.5]) { g.strokeStyle = 'rgba(120,84,48,.55)'; g.lineWidth = 6; g.beginPath(); g.moveTo(x * S + 3, 0); g.lineTo(x * S + 3, S); g.stroke(); g.strokeStyle = 'rgba(90,60,30,.6)'; g.lineWidth = 2; for (let y = 0; y < S; y += 14) { g.beginPath(); g.moveTo(x * S - 3, y); g.lineTo(x * S + 9, y + 7); g.stroke(); } } },
  // шевица: ромбове и рогове в червено, черно и охра
  shevitsa: (g, R, wrap, S) => {
    g.fillStyle = '#efe4cc'; g.fillRect(0, 0, S, S); const N = 32, q = S / N, px = (x, y, c) => { g.fillStyle = c; g.fillRect(((x % N) + N) % N * q, ((y % N) + N) % N * q, q + 0.5, q + 0.5); }, red = '#a81e1c', blk = '#2a1a16', och = '#c98a26';
    for (let x = 0; x < N; x++) { for (const y of [0, 1, 30, 31]) px(x, y, red); px(x, 3, x % 2 ? blk : och); px(x, 28, x % 2 ? blk : och); }
    for (const cx of [8, 24]) for (let y = -10; y <= 10; y++) for (let x = -8; x <= 8; x++) { const m = Math.abs(x) + Math.abs(y); if (m === 8 || m === 7) px(cx + x, 16 + y, red); else if (m === 5) px(cx + x, 16 + y, blk); else if (m === 3) px(cx + x, 16 + y, och); else if (m < 2) px(cx + x, 16 + y, red); }
    for (const cx of [0, 16]) for (const s of [-1, 1]) { for (let k = 0; k < 5; k++) { px(cx + k, 16 + s * (4 + k), red); px(cx - k, 16 + s * (4 + k), red); } px(cx + 3, 16 + s * 9, blk); px(cx - 3, 16 + s * 9, blk); px(cx, 16 + s * 2, blk); px(cx, 16 + s, red); }
    for (let i = 0; i < N; i++) { g.fillStyle = 'rgba(60,30,10,.09)'; g.fillRect(i * q, 0, 1.5, S); g.fillRect(0, i * q, S, 1.5); }
  },
  ashlar: (g, R, wrap, S) => { g.fillStyle = '#7d776b'; g.fillRect(0, 0, S, S); const n = 4; for (let j = 0; j < n; j++) { let x = R() * 40; const h = S / n, x0 = x; while (x < x0 + S - 20) { let w = 70 + R() * 70; if (x + w > x0 + S - 40) w = x0 + S - x; const l = 60 + R() * 13, W = w; wrap(x + W / 2, (j + 0.5) * h, W, (q) => { q.fillStyle = hsl(38, 8, l - 24); q.fillRect(-W / 2 + 2, -h / 2 + 2, W - 4, h - 4); q.fillStyle = hsl(34 + R() * 14, 11, l); q.fillRect(-W / 2 + 2, -h / 2 + 2, W - 9, h - 10); q.fillStyle = hsl(44, 18, l + 12, 0.7); q.fillRect(-W / 2 + 4, -h / 2 + 4, W - 14, 5); for (let k = 0; k < 7; k++) { q.fillStyle = hsl(36, 10, l + (R() < 0.6 ? -10 : 8), 0.4); q.fillRect((R() - 0.5) * W * 0.8, (R() - 0.5) * h * 0.7, 5 + R() * 18, 3 + R() * 4); } }); x += w; } } },
  marble: (g, R, wrap, S) => { g.fillStyle = '#dcd8cc'; g.fillRect(0, 0, S, S); blotch(wrap, R, S, 50, S * 0.2, (r) => hsl(44, 14, r() < 0.5 ? 76 : 92, 0.35)); for (let i = 0; i < 26; i++) wrap(R() * S, R() * S, 120, (q) => { q.strokeStyle = hsl(32, 10, 58, 0.3); q.lineWidth = 1 + R() * 2; q.beginPath(); q.moveTo(0, 0); let x = 0, y = 0; for (let k = 0; k < 5; k++) q.lineTo(x += R() * 26, y += (R() - 0.3) * 26); q.stroke(); }); },
  rockface: (g, R, wrap, S) => { GROUND.rock(g, R, wrap, S); g.globalCompositeOperation = 'screen'; g.fillStyle = '#6a655c'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over'; },
  turf: (g, R, wrap, S) => { GROUND.grass(g, R, wrap, S); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#a4c455'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over'; },
  hide: (g, R, wrap, S) => { g.fillStyle = '#a5845c'; g.fillRect(0, 0, S, S); blotch(wrap, R, S, 80, S * 0.15, (r) => hsl(30, 34, r() < 0.5 ? 38 : 60, 0.35)); for (let i = 0; i < 5; i++) { const x = (i + 0.3) / 5 * S; g.strokeStyle = 'rgba(66,40,20,.6)'; g.lineWidth = 3; g.beginPath(); for (let y = 0; y <= S; y += 32) g.lineTo(x + Math.sin(y / S * TAU + i) * 8, y); g.stroke(); g.lineWidth = 2; for (let y = 6; y < S; y += 20) { const X = x + Math.sin(y / S * TAU + i) * 8; g.beginPath(); g.moveTo(X - 7, y); g.lineTo(X + 7, y + 3); g.stroke(); } } },
  cloth: (g, R, wrap, S) => { g.fillStyle = '#e8e2d6'; g.fillRect(0, 0, S, S); for (let i = 0; i < 14; i++) { const x = i / 14 * S, q = g.createLinearGradient(x, 0, x + S / 14, 0); q.addColorStop(0, 'rgba(60,50,40,.28)'); q.addColorStop(0.5, 'rgba(255,255,255,.3)'); q.addColorStop(1, 'rgba(60,50,40,.28)'); g.fillStyle = q; g.fillRect(x, 0, S / 14 + 1, S); } },
  bark: (g, R, wrap, S) => { g.fillStyle = '#8f7152'; g.fillRect(0, 0, S, S); for (let i = 0; i < 420; i++) { const L = 30 + R() * 90, l = 32 + R() * 34; wrap(R() * S, R() * S, L, (q) => { q.strokeStyle = hsl(26 + R() * 8, 28, l, 0.6); q.lineWidth = 3 + R() * 6; q.beginPath(); q.moveTo(0, 0); q.quadraticCurveTo((R() - 0.5) * 18, L / 2, (R() - 0.5) * 12, L); q.stroke(); }); } },
};
GROUND.scree = GROUND.rock; GROUND.alpine = GROUND.forest; BUILD.dirt = GROUND.dirt;
/** Редът на слоевете е редът в лентите ground.webp и build.webp. */
export const GROUND_LAYERS = Object.keys(GROUND), BUILD_LAYERS = Object.keys(BUILD);
export const paintGround = (S, i) => tile(S, 11 + i * 17, GROUND[GROUND_LAYERS[i]]), paintBuild = (S, i) => tile(S, 101 + i * 17, BUILD[BUILD_LAYERS[i]]);

/** Плочка с шум за облаци, вода и пламък: R,G = fbm, B = клетки, A = ситен. */
export function noiseTexture(S = 256) {
  const d = new Uint8Array(S * S * 4), per = (f, x, y, k) => { const u = x / S, v = y / S, a = f(u * k, v * k), b = f((u - 1) * k, v * k), c = f(u * k, (v - 1) * k), e = f((u - 1) * k, (v - 1) * k); return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + e * u) * v; };
  const R = rng(5), pts = Array.from({ length: 48 }, () => [R(), R()]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const k = (y * S + x) * 4; let m = 9; for (const p of pts) { let a = Math.abs(p[0] - x / S), b = Math.abs(p[1] - y / S); a = Math.min(a, 1 - a); b = Math.min(b, 1 - b); m = Math.min(m, a * a + b * b); }
    d[k] = 128 + per((a, b) => fbm(a, b, 5), x, y, 5) * 190; d[k + 1] = 128 + per((a, b) => fbm(a + 31, b + 7, 4), x, y, 9) * 180; d[k + 2] = Math.min(255, Math.sqrt(m) * 1500); d[k + 3] = 128 + per((a, b) => noise2(a, b), x, y, 34) * 120;
  }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

// ---------- атлас с листа и треви (1024²): ред 0-1 → клетки 256, ред 2 → 256, ред 3 → 16 клетки по 128
export const LEAF = {};
{
  const big = ['oak', 'beech', 'birch', 'pine', 'spruce', 'grass', 'tall', 'wheat', 'fern', 'reed', 'berry', 'rose'], small = ['poppy', 'lavender', 'daisy', 'yellow', 'edelweiss', 'sage', 'blue', 'heather', 'mushroom', 'ivy', 'twig', 'flame', 'smoke', 'dot', 'bark', 'blossom'];
  const put = (n, x, y, s) => { const p = 1.5; LEAF[n] = [(x + p) / 1024, 1 - (y + s - p) / 1024, (s - 2 * p) / 1024, (s - 2 * p) / 1024]; };
  big.forEach((n, k) => put(n, (k % 4) * 256, (k >> 2) * 256, 256)); small.forEach((n, k) => put(n, (k % 8) * 128, 768 + (k >> 3) * 128, 128));
}
const leafShape = (g, L, w) => { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * 0.25, -w, L * 0.75, -w * 0.9, L, 0); g.bezierCurveTo(L * 0.75, w * 0.9, L * 0.25, w, 0, 0); g.fill(); };
function cluster(hue, sat, l0, l1, L, w, n, spread = 0.44) {
  return (g, R, S) => { // купчина листа: тъмни отзад, светли отгоре-отпред
    for (let i = 0; i < n; i++) { const k = i / n, a = R() * TAU, r = Math.sqrt(R()) * S * spread * (1 - k * 0.15), x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r, up = 1 - y / S, l = l0 + (l1 - l0) * (k * 0.65 + up * 0.35) + (R() - 0.5) * 7; g.save(); g.translate(x, y); g.rotate(a + (R() - 0.5) * 1.6); const q = 0.75 + R() * 0.5; g.fillStyle = hsl(hue + (R() - 0.5) * 18, sat, l); leafShape(g, L * q, w * q); g.strokeStyle = hsl(hue - 8, sat, l + 9, 0.7); g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(L * q * 0.85, 0); g.stroke(); g.restore(); }
  };
}
const needles = (hue, sat, l0, l1, len) => (g, R, S) => { // клон с игли: стъбло отляво надясно, увиснали връхчета
  const branch = (x, y, a, L, d) => { g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = hsl(26, 32, 24); g.lineWidth = d ? 2 : 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.stroke(); for (let i = 0; i < L / 1.7; i++) { const t = R(), s = R() < 0.5 ? 1 : -1, q = len * (1 - t * 0.45) * (0.7 + R() * 0.5); g.strokeStyle = hsl(hue + (R() - 0.5) * 16, sat, l0 + (l1 - l0) * (t * 0.6 + R() * 0.4)); g.lineWidth = 2.2; g.beginPath(); g.moveTo(t * L, 0); g.lineTo(t * L + q * 0.65, s * q * 0.75); g.stroke(); } g.restore(); };
  for (let k = 0; k < 9; k++) { const t = k / 9, s = k & 1 ? 1 : -1; branch(S * (0.04 + t * 0.72), S / 2, s * (0.72 - t * 0.25), S * 0.42 * (1 - t * 0.55), 1); } branch(S * 0.02, S / 2, 0, S * 0.9, 0);
};
const blades = (hue, sat, l0, l1, n, hh, w, tip) => (g, R, S) => { for (let i = 0; i < n; i++) { const k = i / n, x = S * (0.12 + R() * 0.76), h = S * hh * (0.55 + R() * 0.45) * (1 - Math.abs(x / S - 0.5) * 0.7), b = (R() - 0.5) * S * 0.3 + (x - S / 2) * 0.35, q = g.createLinearGradient(0, S, 0, S - h), l = l0 + (l1 - l0) * k; q.addColorStop(0, hsl(hue + 4, sat, l * 0.62)); q.addColorStop(1, hsl(hue + (R() - 0.5) * 14, sat, l + 9)); g.fillStyle = q; const W = w * (0.7 + R() * 0.6); g.beginPath(); g.moveTo(x - W, S); g.quadraticCurveTo(x - W * 0.6 + b * 0.25, S - h * 0.6, x + b, S - h); g.quadraticCurveTo(x + W * 0.9 + b * 0.25, S - h * 0.55, x + W, S); g.fill(); tip?.(g, R, x + b, S - h, S, k); } };
/** Мека трева: широки изправени стръкове с почти еднаква светлина, гъсти долу и накъсани горе. Рисува се тясно, защото туфата се разтяга на ширина. */
const meadow = (n, hh, w, tip) => (g, R, S) => { for (let i = 0; i < n; i++) { const k = i / n, u = (i * 0.618034 + R() * 0.03) % 1, x = S * (0.07 + u * 0.86), side = 1 - Math.pow(Math.abs(u - 0.5) * 2, 2.4) * 0.62, h = S * hh * (0.98 - 0.42 * k * R() - 0.24 * R()) * side, b = (R() - 0.5) * S * 0.11 + (u - 0.5) * S * 0.1, q = g.createLinearGradient(0, S, 0, S - h), l = 58 + 7 * k; q.addColorStop(0, hsl(0, 0, l * 0.93)); q.addColorStop(1, hsl(0, 0, l + 6)); g.fillStyle = q; const W = w * (0.8 + R() * 0.5); g.beginPath(); g.moveTo(x - W, S); g.quadraticCurveTo(x - W + b * 0.1, S - h * 0.62, x + b, S - h); g.quadraticCurveTo(x + W + b * 0.3, S - h * 0.55, x + W, S); g.fill(); tip?.(g, R, x + b, S - h); } };
const petals = (cols, n, r) => (g, R, x, y) => { const c = cols[(R() * cols.length) | 0]; for (let i = 0; i < n; i++) { const a = i / n * TAU + R(); g.fillStyle = c; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.45, r * 0.62, r * 0.5, a, 0, TAU); g.fill(); } g.fillStyle = 'rgba(40,20,10,.8)'; g.beginPath(); g.arc(x, y, r * 0.25, 0, TAU); g.fill(); };
const flower = (hue, cols, n, r, every = 0.45) => blades(hue, 38, 26, 44, 26, 0.86, 3, (g, R, x, y) => { if (R() < every) petals(cols, n, r)(g, R, x, y + r); });
const bush = (hue, sat, l0, l1, dots, nd, r) => (g, R, S) => { cluster(hue, sat, l0, l1, S * 0.13, S * 0.045, 230, 0.4)(g, R, S); for (let i = 0; i < nd; i++) { const a = R() * TAU, q = Math.sqrt(R()) * S * 0.36, x = S / 2 + Math.cos(a) * q, y = S / 2 + Math.sin(a) * q; dots(g, R, x, y, r); } };
const LEAVES_BIG = { // 256
  oak: cluster(86, 44, 18, 46, 28, 10, 470), beech: cluster(98, 42, 18, 46, 25, 9, 500), birch: cluster(76, 46, 26, 54, 20, 7, 480), pine: needles(112, 30, 17, 42, 34),
  spruce: needles(140, 30, 13, 34, 21), grass: meadow(46, 0.92, 6.5), tall: meadow(50, 0.98, 5, (g, R, x, y) => { if (R() < 0.22) { g.fillStyle = hsl(40, 30, 74); g.beginPath(); g.ellipse(x, y + 10, 3.2, 14, 0.15, 0, TAU); g.fill(); } }), wheat: blades(44, 58, 40, 60, 54, 0.95, 3.4, (g, R, x, y) => { for (let i = 0; i < 7; i++) { g.fillStyle = hsl(42, 66, 50 + i * 3); g.beginPath(); g.ellipse(x + (i & 1 ? 4 : -4), y + 4 + i * 6, 4.4, 6.5, i & 1 ? 0.5 : -0.5, 0, TAU); g.fill(); } }),
  fern: (g, R, S) => { for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (k - 4) * 0.34, L = S * (0.6 - Math.abs(k - 4) * 0.035); let x = S / 2, y = S * 0.99; for (let i = 0; i < 22; i++) { const t = i / 22, b = a + (k - 4) * 0.1 * t * 2; x += Math.cos(b) * L / 22; y += Math.sin(b) * L / 22; const q = S * 0.085 * Math.sin((t * 0.9 + 0.12) * Math.PI); for (const s of [-1, 1]) { g.save(); g.translate(x, y); g.rotate(b + s * 1.15); g.fillStyle = hsl(98 + R() * 12, 42, 24 + t * 20 + k); leafShape(g, q, q * 0.23); g.restore(); } } } },
  reed: blades(76, 38, 28, 52, 34, 0.97, 4, (g, R, x, y, S, k) => { if (R() < 0.3) { g.fillStyle = '#5b3a1f'; g.beginPath(); g.ellipse(x, y + 24, 5.5, 22, 0, 0, TAU); g.fill(); } }),
  berry: bush(100, 42, 18, 42, (g, R, x, y, r) => { g.fillStyle = '#8f1230'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = '#e8486a'; g.beginPath(); g.arc(x - r * 0.25, y - r * 0.3, r * 0.5, 0, TAU); g.fill(); }, 38, 8),
  rose: bush(104, 36, 18, 40, (g, R, x, y, r) => { for (let i = 0; i < 3; i++) { g.fillStyle = hsl(342, 72, 60 + i * 11); g.beginPath(); g.arc(x + (R() - 0.5) * 3, y + (R() - 0.5) * 3, r * (1 - i * 0.28), 0, TAU); g.fill(); } }, 30, 12),
};
const LEAVES_SMALL = { // 128
  poppy: flower(92, ['#d4231c', '#e83a24', '#c21a1a'], 4, 11), lavender: blades(110, 24, 34, 52, 26, 0.95, 2, (g, R, x, y) => { for (let i = 0; i < 9; i++) { g.fillStyle = hsl(266 + R() * 14, 46, 52 + R() * 18); g.beginPath(); g.arc(x + (R() - 0.5) * 5, y + 2 + i * 3.6, 3, 0, TAU); g.fill(); } }), daisy: flower(96, ['#fdfaf0', '#fff', '#f4f0e0'], 7, 8), yellow: flower(88, ['#f6c927', '#ffde4a'], 5, 7, 0.6),
  edelweiss: flower(120, ['#f6f8f2', '#e6ecdf'], 8, 12, 0.7), sage: flower(108, ['#b77fd0', '#8c5fc0', '#d6a5e0'], 6, 6, 0.9), blue: flower(100, ['#4a6fe0', '#6f8cf0'], 5, 7, 0.5), heather: flower(110, ['#c0568e', '#a8447c'], 5, 6, 0.8),
  mushroom: (g, R, S) => { for (const [x, h, r] of [[0.36, 0.5, 0.2], [0.66, 0.34, 0.15], [0.52, 0.2, 0.1]]) { g.fillStyle = '#eadfc6'; g.beginPath(); g.ellipse(x * S, S - h * S * 0.5, r * S * 0.36, h * S * 0.52, 0, 0, TAU); g.fill(); const q = g.createRadialGradient(x * S - r * S * 0.3, S - h * S - r * S * 0.4, 2, x * S, S - h * S, r * S); q.addColorStop(0, '#c98a4c'); q.addColorStop(1, '#6d3b1c'); g.fillStyle = q; g.beginPath(); g.ellipse(x * S, S - h * S, r * S, r * S * 0.72, 0, Math.PI, TAU); g.ellipse(x * S, S - h * S, r * S, r * S * 0.2, 0, 0, Math.PI); g.fill(); } },
  ivy: cluster(104, 40, 16, 40, 20, 8, 130, 0.42), twig: (g, R, S) => { g.strokeStyle = '#6a4c30'; g.lineCap = 'round'; const b = (x, y, a, L, w) => { if (L < 8) return; const X = x + Math.cos(a) * L, Y = y + Math.sin(a) * L; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); b(X, Y, a - 0.5 - R() * 0.3, L * 0.66, w * 0.65); b(X, Y, a + 0.4 + R() * 0.3, L * 0.7, w * 0.65); }; b(S / 2, S, -Math.PI / 2, S * 0.3, 7); },
  flame: (g, R, S) => { for (const [c, k] of [['#ff5a10', 1], ['#ff9a20', 0.74], ['#ffe070', 0.44]]) { g.fillStyle = c; g.beginPath(); g.moveTo(S * (0.5 - 0.3 * k), S * 0.98); g.quadraticCurveTo(S * (0.5 - 0.42 * k), S * (1 - 0.5 * k), S * 0.5, S * (1 - 0.95 * k)); g.quadraticCurveTo(S * (0.5 + 0.42 * k), S * (1 - 0.5 * k), S * (0.5 + 0.3 * k), S * 0.98); g.fill(); } },
  smoke: (g, R, S) => { for (let i = 0; i < 26; i++) { const a = R() * TAU, q = R() * S * 0.22, r = S * (0.1 + R() * 0.12), X = S / 2 + Math.cos(a) * q, Y = S / 2 + Math.sin(a) * q, G = g.createRadialGradient(X, Y, 0, X, Y, r); G.addColorStop(0, 'rgba(230,228,224,.22)'); G.addColorStop(1, 'rgba(230,228,224,0)'); g.fillStyle = G; g.fillRect(0, 0, S, S); } },
  dot: (g, R, S) => { const G = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.46); G.addColorStop(0, '#fff'); G.addColorStop(0.35, 'rgba(255,255,255,.7)'); G.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = G; g.fillRect(0, 0, S, S); }, bark: (g, R, S) => { g.fillStyle = '#8a7258'; g.fillRect(0, 0, S, S); for (let i = 0; i < 170; i++) { const x = R() * S, y = R() * S, l = 26 + R() * 40; g.strokeStyle = hsl(28 + R() * 8, 22, l, 0.6); g.lineWidth = 2 + R() * 4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (R() - 0.5) * 8, y + 16, x + (R() - 0.5) * 6, y + 20 + R() * 34); g.stroke(); } },
  blossom: cluster(345, 60, 70, 92, 14, 7, 130, 0.44),
};
/** Рисуван атлас 1024² → RGBA редове отдолу нагоре. */
export function paintLeaves() {
  const S = 1024, c = cv(S), g = c.getContext('2d', { willReadFrequently: true }); let i = 0; const cells = [];
  const cell = (n, f, x, y, s, soft) => { const t = cv(s), q = t.getContext('2d'); q.lineCap = 'round'; f(q, rng(900 + i * 13), s); g.drawImage(t, x, y); cells.push([x, y, s, soft]); i++; };
  Object.entries(LEAVES_BIG).forEach(([n, f], k) => cell(n, f, (k % 4) * 256, (k >> 2) * 256, 256));
  Object.entries(LEAVES_SMALL).forEach(([n, f], k) => cell(n, f, (k % 8) * 128, 768 + (k >> 3) * 128, 128, n === 'smoke' || n === 'dot'));
  const im = g.getImageData(0, 0, S, S), d = im.data; // запълване на прозрачното със средния цвят: без тъмни ръбове в mip нивата
  for (const [X, Y, s] of cells) { let r = 0, b = 0, e = 0, n = 0; for (let y = Y; y < Y + s; y++) for (let x = X; x < X + s; x++) { const k = (y * S + x) * 4; if (d[k + 3] > 128) { r += d[k]; e += d[k + 1]; b += d[k + 2]; n++; } } if (!n) continue; r /= n; e /= n; b /= n; for (let y = Y; y < Y + s; y++) for (let x = X; x < X + s; x++) { const k = (y * S + x) * 4; if (d[k + 3] < 40) { d[k] = r; d[k + 1] = e; d[k + 2] = b; } } }
  const flip = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) flip.set(d.subarray(y * S * 4, (y + 1) * S * 4), (S - 1 - y) * S * 4);
  return flip;
}
