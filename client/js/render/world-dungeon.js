// Подземията: зали от плана в shared/dungeons.js, светлината им и трите входа горе. Собственик: world-smith.
// Под земята светът горе се скрива изцяло (makeLand), а топлината на факлите е изпечена по върховете: само няколко близки огъня се смятат на точка.
import * as THREE from 'three';
import { DUNGEONS, dungeonAt, dungeonOrigin, roomAt } from '../../shared/dungeons.js';
import { DUNGEON_GATES, heightAt } from '../../shared/world.js';
import { rng, noise2 } from '../../shared/noise.js';
import { GB } from './world-geo.js';
import { BUILD_LAYERS } from './world-tex.js';
import { U, ATMO_GLSL } from './world-atmo.js';
import { tagVariants } from './hd-mats.js';
import { isHigh, baseQuality } from '../core/quality.js';

const PI = Math.PI, TAU = PI * 2, LAY = Object.fromEntries(BUILD_LAYERS.map((n, i) => [n, i])), ss = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
const _c = new THREE.Color(), _v = new THREE.Vector3(), lin = (h) => { _c.set(h); return [_c.r, _c.g, _c.b]; };
const SWAY = 1, WET = 2, METAL = 3; // GB.fl за материала тук

// ------------------------------------------------------------------ светът горе: всичко, което модулите добавят, се скрива под земята и се връща непокътнато
export function makeLand(scene) {
  const own = new Set(), off = new Set();
  return {
    visible: true, add(...o) { scene.add(...o); for (const q of o) if (!q.isLight) own.add(q); }, remove(...o) { scene.remove(...o); for (const q of o) { own.delete(q); off.delete(q); } },
    hide() { this.visible = false; for (const q of own) if (q.visible) { q.visible = false; off.add(q); } }, show() { this.visible = true; for (const q of off) q.visible = true; off.clear(); },
  };
}

// ------------------------------------------------------------------ теми
const TORCH = [1, 0.55, 0.24], SEAF = [0.14, 0.86, 0.70];
/** Видове светлини: цвят, сила, обхват, пламък (размер), ореол, височина на трептенето. */
const LT = {
  torch: { c: TORCH, I: 2.5, R: 17, f: 0.55, h: 1.5, w: 0.16 }, brazier: { c: TORCH, I: 3.2, R: 20, f: 1.0, h: 2.3, w: 0.18 }, seafire: { c: SEAF, I: 2.8, R: 20, f: 0.95, h: 2.2, w: 0.14 }, seatorch: { c: SEAF, I: 2.2, R: 16, f: 0.5, h: 1.4, w: 0.12 },
  lantern: { c: [1, 0.55, 0.2], I: 2.4, R: 13, f: 0, h: 1.3, w: 0.08 }, shroom: { c: [0.10, 0.80, 0.62], I: 1.4, R: 10, f: 0, h: 1.0, w: 0.04 }, crystal: { c: [0.50, 0.26, 1], I: 1.6, R: 10, f: 0, h: 1.0, w: 0.03 },
  ember: { c: [1, 0.33, 0.08], I: 2.6, R: 15, f: 0.62, h: 1.9, w: 0.22 }, gold: { c: [1, 0.68, 0.24], I: 1.5, R: 9, f: 0, h: 0, w: 0.1 }, moon: { c: [0.42, 0.60, 1], I: 11, R: 58, f: 0, h: 0, w: 0, still: 1 }, sky: { c: [0.16, 0.72, 0.80], I: 6, R: 26, f: 0, h: 0, w: 0.05, still: 1 } };
const TH = {
  tomb: { amb: [0.16, 0.135, 0.118], key: '#ffc98c', hemi: '#e8b98a', gnd: '#6a4a34', fog: 0.017, step: 1.2, lv: [0, 0.4, 1, 1.8, 2.6, 3.4, 4.4, 5.4, 6.6, 8, 9.5, 11, 12.5, 14, 16], swirl: [1, 0.50, 0.08], flame: TORCH, mote: [0.9, 0.6, 0.3] },
  cave: { amb: [0.30, 0.245, 0.31], key: '#ffb48a', hemi: '#a08fae', gnd: '#6a4438', fog: 0.014, step: 1.0, lv: Array.from({ length: 34 }, (_, i) => i * 0.9), swirl: [1, 0.24, 0.04], flame: TORCH, mote: [1, 0.42, 0.12] },
  sunken: { amb: [0.10, 0.185, 0.205], key: '#a8f0e4', hemi: '#7cc4c4', gnd: '#2f5a58', fog: 0.016, step: 1.2, lv: [0, 0.4, 1, 1.8, 2.6, 3.4, 4.4, 5.4, 6.6, 8, 9.5, 11, 12.5, 14, 16, 18, 20], swirl: [0.05, 0.72, 0.78], flame: SEAF, mote: [0.35, 0.95, 0.85] } };

// ------------------------------------------------------------------ рисунки: един атлас 1024², рисуван в браузъра (никакъв файл)
const TILE = { meander: [0, 0, 1024, 128], ova: [0, 128, 1024, 64], waves: [0, 192, 1024, 64], hunt: [0, 256, 512, 256], dance: [512, 256, 512, 256], zmey: [0, 512, 512, 256], king: [512, 512, 256, 256], sea: [768, 512, 256, 256], sun: [0, 768, 256, 256], trail: [256, 768, 256, 256], fish: [512, 768, 256, 256], night: [768, 768, 256, 256] };
const uvOf = (n) => { const [x, y, w, h] = TILE[n], p = n === 'meander' || n === 'ova' || n === 'waves' ? 0 : 3; return [(x + p) / 1024, 1 - (y + h - 2) / 1024, (w - 2 * p) / 1024, (h - 4) / 1024]; };
let artTex = null;
function artAtlas() {
  if (artTex) return artTex; const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const g = cv.getContext('2d'), R = rng(681); g.lineCap = g.lineJoin = 'round';
  const at = (n, f) => { const [x, y, w, h] = TILE[n]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
  const line = (c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }, dot = (c, x, y, r, ry = r) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, TAU); g.fill(); }, poly = (c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  // тракийски фриз: меандър отгоре, шествие с коне и розети
  at('meander', (w, h) => { g.fillStyle = '#8e2f22'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8c47c'; g.fillRect(0, 34, w, 5); g.fillRect(0, h - 9, w, 5); for (let x = 0; x < w; x += 32) line('#efd08a', 4, [x, 30], [x, 6], [x + 24, 6], [x + 24, 24], [x + 10, 24], [x + 10, 15], [x + 17, 15]), line('#efd08a', 4, [x + 24, 30], [x + 32, 30]);
    const horse = (x, y, c) => { dot(c, x, y, 25, 11); poly(c, [x + 14, y - 5], [x + 32, y - 28], [x + 42, y - 22], [x + 48, y - 14], [x + 36, y - 14], [x + 26, y + 6]); for (const [a, b] of [[-19, -8], [-13, 6], [15, 8], [19, 24]]) line(c, 5, [x + a, y + 4], [x + a + b * 0.4, y + 18], [x + a + b, y + 28]); line(c, 5, [x - 24, y - 3], [x - 36, y + 3], [x - 38, y + 16]); };
    for (let k = 0; k < 4; k++) { const x = k * 256 + 60; horse(x + 4, 78, '#5a1c14'); horse(x, 80, k % 2 ? '#f0dcae' : '#e0a030'); dot('#f0d8a8', x - 4, 52, 6); poly('#2f4a6a', [x - 12, 76], [x - 9, 58], [x + 3, 58], [x + 6, 76]); line('#f0d8a8', 3, [x, 62], [x + 20, 62]); line('#e8c47c', 3, [x + 8, 48], [x + 48, 66]); const cx = x + 118; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; dot('#e8b84a', cx + Math.cos(a) * 17, 80 + Math.sin(a) * 17, 8); } dot('#f6e2a8', cx, 80, 9); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) dot('#d8a860', cx + s * (38 + i * 3), 104 - i * 14, 4, 8); } });
  at('ova', (w, h) => { g.fillStyle = '#c98a2c'; g.fillRect(0, 0, w, h); g.fillStyle = '#7a4414'; g.fillRect(0, 6, w, 3); g.fillRect(0, h - 9, w, 3); for (let x = 16; x < w; x += 32) { dot('#6a3a12', x, 32, 13, 19); dot('#f4d27a', x, 30, 9, 15); line('#7a4414', 3, [x + 16, 14], [x + 16, 50]); } });
  at('waves', (w, h) => { g.fillStyle = '#123a44'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 64) { g.strokeStyle = '#e4e8d4'; g.lineWidth = 6; g.beginPath(); g.moveTo(x, 50); g.bezierCurveTo(x + 14, 50, x + 14, 12, x + 38, 12); g.bezierCurveTo(x + 58, 12, x + 56, 36, x + 40, 34); g.stroke(); line('#e4e8d4', 6, [x, 50], [x + 64, 50]); dot('#d8904a', x + 40, 24, 3); } });
  const speck = (w, h, n) => { g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) dot(`rgba(0,0,0,${0.3 + R() * 0.6})`, R() * w, R() * h, 0.8 + R() * 2.6); g.globalCompositeOperation = 'source-over'; };
  const OC = '#7c2a12', OD = '#3a160c', beast = (x, y, s, c, horns) => { dot(c, x, y, 30 * s, 13 * s); poly(c, [x + 20 * s, y - 4 * s], [x + 44 * s, y - 26 * s], [x + 54 * s, y - 20 * s], [x + 30 * s, y + 8 * s]); for (const a of [-22, -15, 16, 23]) line(c, 4 * s, [x + a * s, y + 6 * s], [x + (a + 3) * s, y + 34 * s]); if (horns) for (const q of [0, 8]) line(c, 3 * s, [x + (45 - q) * s, y - 24 * s], [x + (40 - q) * s, y - 44 * s], [x + (50 - q) * s, y - 58 * s]), line(c, 2.4 * s, [x + (41 - q) * s, y - 42 * s], [x + (31 - q) * s, y - 52 * s]); };
  const man = (x, y, s, c, bow) => { dot(c, x, y - 46 * s, 7 * s); line(c, 8 * s, [x, y - 38 * s], [x + 2 * s, y - 14 * s]); line(c, 5 * s, [x - 14 * s, y + 14 * s], [x + 2 * s, y - 14 * s], [x + 15 * s, y + 12 * s]); if (bow) { line(c, 4 * s, [x, y - 34 * s], [x + 22 * s, y - 32 * s]); line(c, 4 * s, [x, y - 34 * s], [x - 14 * s, y - 28 * s], [x - 2 * s, y - 24 * s]); g.strokeStyle = c; g.lineWidth = 3 * s; g.beginPath(); g.arc(x + 14 * s, y - 32 * s, 20 * s, -1.2, 1.2); g.stroke(); line(c, 2.4 * s, [x + 4 * s, y - 32 * s], [x + 46 * s, y - 34 * s]); } else line(c, 4 * s, [x - 16 * s, y - 56 * s], [x, y - 34 * s], [x + 18 * s, y - 54 * s]); };
  at('hunt', (w, h) => { beast(360, 150, 1.35, OC, true); beast(250, 90, 0.8, OD, true); beast(440, 80, 0.7, OC, true); man(90, 180, 1.35, OD, true); man(165, 205, 1.05, OC, true); man(40, 120, 0.85, OC, true); for (let i = 0; i < 9; i++) line(OD, 5, [30 + i * 22, 234], [40 + i * 22, 246], [52 + i * 22, 234]); speck(w, h, 1500); });
  at('dance', (w, h) => { for (let i = 0; i < 6; i++) { const x = 52 + i * 74, y = 175 + (i % 2) * 8, c = i % 3 === 1 ? OD : OC; dot(c, x, y - 72, 9); poly(c, [x - 12, y - 60], [x + 12, y - 60], [x + 5, y - 32], [x + 30, y + 14], [x - 30, y + 14], [x - 5, y - 32]); line(c, 6, [x - 28, y - 92], [x - 20, y - 66], [x, y - 58], [x + 20, y - 66], [x + 28, y - 92]); line(c, 5, [x - 9, y + 14], [x - 9, y + 34]); line(c, 5, [x + 9, y + 14], [x + 9, y + 34]); } dot(OC, 470, 52, 17); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; line(OC, 4, [470 + Math.cos(a) * 24, 52 + Math.sin(a) * 24], [470 + Math.cos(a) * 38, 52 + Math.sin(a) * 38]); } speck(w, h, 1500); });
  at('zmey', (w, h) => { const P = []; for (let i = 0; i <= 40; i++) { const t = i / 40; P.push([50 + t * 360, 165 - Math.sin(t * 9) * 42 * (1 - t * 0.35) - t * 30]); } for (let i = 0; i < 40; i++) line(OC, 7 + 19 * Math.sin(Math.min(1, i / 32) * PI * 0.5), P[i], P[i + 1]); for (let i = 5; i < 38; i += 2) poly(OD, [P[i][0] - 7, P[i][1] - 9], [P[i][0], P[i][1] - 27], [P[i][0] + 7, P[i][1] - 9]); poly(OC, [385, 118], [430, 78], [474, 92], [502, 118], [464, 122], [494, 142], [440, 156], [396, 146]); dot('#e8a040', 446, 102, 5); for (const [a, b] of [[430, 40], [444, 52]]) line(OD, 6, [a, 82], [b + 380, 44]); poly(OD, [200, 128], [150, 16], [226, 58], [262, 8], [290, 62], [330, 24], [300, 118]); for (let i = 0; i < 5; i++) { const x = 504 - i * 2; line('#d8641c', 5, [x - 6, 120 + i * 4], [x + 6, 114 + i * 9]); } man(66, 236, 0.7, OD, false); man(120, 240, 0.6, OC, false); man(168, 238, 0.65, OD, false); speck(w, h, 1500); });
  at('king', (w, h) => { g.translate(128, 128); dot('#6a3c10', 0, 0, 122); dot('#e8b440', 0, 0, 116); dot('#a8701c', 0, 0, 96); for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; dot('#fbe08a', Math.cos(a) * 106, Math.sin(a) * 106, 5); } const c = '#ffdc78', d = '#7a4a12'; for (const [q, o] of [[d, 4], [c, 0]]) { dot(q, -6 + o, 26 + o, 44, 19); poly(q, [24 + o, 18 + o], [48 + o, -22 + o], [68 + o, -14 + o], [76 + o, 2 + o], [56 + o, 2 + o], [42 + o, 34 + o]); for (const [a, b] of [[-38, -10], [-28, 10], [22, 26], [30, 8]]) line(q, 9, [a + o, 34 + o], [a + b * 0.5 + o, 56 + o], [a + b + o, 76 + o]); line(q, 9, [-48 + o, 20 + o], [-68 + o, 34 + o], [-70 + o, 58 + o]); poly(q, [-22 + o, 18 + o], [-16 + o, -26 + o], [10 + o, -26 + o], [16 + o, 18 + o]); dot(q, -2 + o, -40 + o, 13); poly(q, [-16 + o, -48 + o], [-14 + o, -66 + o], [-6 + o, -56 + o], [0 + o, -70 + o], [6 + o, -56 + o], [13 + o, -66 + o], [13 + o, -48 + o]); line(q, 7, [4 + o, -18 + o], [32 + o, -30 + o]); line(q, 5, [6 + o, -52 + o], [66 + o, 20 + o]); poly(q, [-18 + o, -24 + o], [-58 + o, -14 + o], [-46 + o, 6 + o], [-20 + o, 8 + o]); } });
  const tess = (w, h) => { g.globalCompositeOperation = 'source-atop'; for (let y = 0; y < h; y += 7) line('rgba(10,20,22,.35)', 1.3, [0, y], [w, y]); for (let x = 0; x < w; x += 7) line('rgba(10,20,22,.35)', 1.3, [x, 0], [x, h]); g.globalCompositeOperation = 'source-over'; };
  at('sea', (w, h) => { dot('#e8e4cc', 128, 128, 124); dot('#1a4a56', 128, 128, 112); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; poly(i % 2 ? '#c8703a' : '#e4e0c4', [128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110], [128 + Math.cos(a + 0.13) * 94, 128 + Math.sin(a + 0.13) * 94], [128 + Math.cos(a + 0.26) * 110, 128 + Math.sin(a + 0.26) * 110]); } for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, s = i % 2 ? 1 : -1; g.strokeStyle = '#d88a50'; for (let k = 0; k < 9; k++) { g.lineWidth = 15 - k * 1.4; const p = (q) => { const r = 16 + q * 8, b = a + Math.sin(q * 0.8) * 0.35 * s; return [128 + Math.cos(b) * r, 134 + Math.sin(b) * r]; }; line('#d88a50', 15 - k * 1.4, p(k), p(k + 1)); } } dot('#e8a868', 128, 116, 28, 34); for (const s of [-1, 1]) dot('#fff6d8', 128 + s * 11, 122, 7), dot('#14222a', 128 + s * 11, 123, 3.4); tess(w, h); });
  at('sun', (w, h) => { dot('#8a3a22', 128, 158, 60); for (let i = -4; i <= 4; i++) { const a = -PI / 2 + i * 0.3, L = 120 - Math.abs(i) * 12; poly(i % 2 ? '#c88a34' : '#e8bc5a', [128 + Math.cos(a - 0.11) * 56, 158 + Math.sin(a - 0.11) * 56], [128 + Math.cos(a) * L, 158 + Math.sin(a) * (L + 22)], [128 + Math.cos(a + 0.11) * 56, 158 + Math.sin(a + 0.11) * 56]); } dot('#e8bc5a', 128, 158, 46); dot('#8a3a22', 128, 158, 32); dot('#f4d88a', 128, 158, 18); speck(w, h, 500); }); // лъчите сочат напред
  at('trail', (w, h) => { for (const [x, y, s] of [[96, 200, 1], [160, 150, -1], [100, 92, 1], [164, 42, -1]]) { dot(OC, x, y, 15, 24); dot(OC, x, y + 26, 11, 12); for (let i = 0; i < 5; i++) dot(OC, x + (i - 2) * 7, y - 28 + Math.abs(i - 1 - s * 0.5) * 3, 4.6 - i * 0.2); } speck(w, h, 420); }); // стъпки в охра
  at('fish', (w, h) => { for (const [x, y, s, c] of [[128, 96, 1.15, '#e8dcc0'], [68, 190, 0.7, '#d8904a'], [190, 184, 0.75, '#5cc4bc']]) { g.save(); g.translate(x, y); g.scale(s, s); dot(c, 0, -8, 25, 52); poly(c, [0, 32], [-30, 74], [0, 62], [30, 74]); poly(c, [-22, -8], [-46, 20], [-18, 18]); poly(c, [22, -8], [46, 20], [18, 18]); for (let i = 0; i < 5; i++) { g.strokeStyle = 'rgba(18,58,68,.75)'; g.lineWidth = 3.4; g.beginPath(); g.arc(0, -28 + i * 13, 17, 0.2, PI - 0.2); g.stroke(); } for (const q of [-1, 1]) dot('#14222a', q * 10, -40, 4); g.restore(); } tess(w, h); }); // рибите плуват напред
  at('night', (w, h) => { const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#0c1a3c'); q.addColorStop(1, '#23457c'); g.fillStyle = q; g.fillRect(0, 0, w, h); for (let i = 0; i < 170; i++) dot(`rgba(255,255,255,${0.35 + R() * 0.65})`, R() * w, R() * h, R() < 0.12 ? 1.9 : 0.8); const m = g.createRadialGradient(150, 104, 12, 150, 104, 82); m.addColorStop(0, 'rgba(205,224,255,.8)'); m.addColorStop(1, 'rgba(160,190,255,0)'); g.fillStyle = m; g.fillRect(0, 0, w, h); dot('#f4f6ff', 150, 104, 25); dot('#cfd8ee', 142, 98, 5); dot('#d6deef', 158, 112, 7); });
  artTex = new THREE.CanvasTexture(cv); artTex.colorSpace = THREE.SRGBColorSpace; artTex.wrapS = THREE.RepeatWrapping; artTex.anisotropy = 4; return artTex;
}

// ------------------------------------------------------------------ геометрия: GB плюс изпечена светлина
class DG extends GB {
  face(a, b, c, d, uv, col, n = null) { // четириъгълник с цвят по връх; без лъч площ не се пише
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2]; let nx = uy * vz - uz * vy + vy * wz - vz * wy, ny = uz * vx - ux * vz + vz * wx - vx * wz, nz = ux * vy - uy * vx + vx * wy - vy * wx; const l = Math.hypot(nx, ny, nz); if (l < 1e-4) return; nx /= l; ny /= l; nz /= l;
    const i = this.p.length / 3; [a, b, c, d].forEach((v, k) => { this.col = col ? col(v[0], v[1], v[2]) : this.col; this.vert(v[0], v[1], v[2], nx, ny, nz, uv[k][0], uv[k][1]); }); this.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** Заглажда нормалите на съвпадащите върхове; crisp пази част от ръба. */
  smooth(from, crisp) {
    const M = new Map(), key = (k) => Math.round(this.p[k * 3] * 50) + ',' + Math.round(this.p[k * 3 + 1] * 50) + ',' + Math.round(this.p[k * 3 + 2] * 50), n = this.p.length / 3, K = [];
    for (let k = from; k < n; k++) { const s = key(k); K.push(s); let e = M.get(s); if (!e) M.set(s, e = [0, 0, 0]); for (let q = 0; q < 3; q++) e[q] += this.n[k * 3 + q]; }
    for (let k = from; k < n; k++) { const e = M.get(K[k - from]), l = Math.hypot(...e) || 1; for (let q = 0; q < 3; q++) this.n[k * 3 + q] = this.n[k * 3 + q] * crisp + e[q] / l * (1 - crisp); }
  }
  pack(lit) { const g = this.build(); g.setAttribute('aLit', new THREE.BufferAttribute(lit, 4, true)); this.p = this.n = this.u = this.c = this.l = this.i = null; return g; }
}

/** Планът като мрежа: чия е всяка клетка, стени, прагове, път от входа до последния бос. */
function makePlan(d, th, step, X0 = [], Z0 = []) {
  const X = new Set(X0), Z = new Set(Z0); for (const q of d.rooms) { const e = q.kind === 'corridor' ? 0 : 0.6; for (const s of [-1, 1]) { X.add(q.x + s * q.w / 2); Z.add(q.z + s * q.d / 2); if (e) { X.add(q.x + s * (q.w / 2 - e)); Z.add(q.z + s * (q.d / 2 - e)); } } }
  const cut = (S) => { const a = [...S].sort((p, q) => p - q).filter((v, i, A) => !i || v - A[i - 1] > 0.02), o = [a[0]]; for (let i = 1; i < a.length; i++) { const n = Math.max(1, Math.round((a[i] - a[i - 1]) / step)); for (let k = 1; k <= n; k++) o.push(a[i - 1] + (a[i] - a[i - 1]) * k / n); } return o; };
  const xs = cut(X), zs = cut(Z), nx = xs.length - 1, nz = zs.length - 1, own = new Int8Array(nx * nz).fill(-1); d.rooms.forEach((q, i) => { q.i = i; });
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = roomAt(d, (xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2); if (q) own[j * nx + i] = q.i; }
  const at = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz ? -1 : own[j * nx + i]);
  const cave = d.theme === 'cave';
  /** Таванът: над височината от плана, за да не я пробива камерата. */
  const ceil = (q, x, z) => { const u = clamp((x - q.x) / (q.w / 2), -1, 1), v = clamp((z - q.z) / (q.d / 2), -1, 1), m = Math.min(q.w, q.d), t = q.w < q.d ? u : v;
    if (cave) return q.h + 0.35 + (1 - u * u) * (1 - v * v) * m * 0.16 + (noise2(x * 0.23, z * 0.23 + 9) + 1) * (q.kind === 'corridor' ? 0.35 : 0.9) + (noise2(x * 0.7, z * 0.7) + 1) * 0.28;
    if (q.kind === 'boss') { const r = Math.min(1, Math.hypot(x - q.x, z - q.z) / (m / 2)); return q.h + m * 0.21 * (1 - Math.pow(r, 2.3)); }
    return q.h + m * (q.kind === 'corridor' ? 0.24 : 0.13) * (1 - Math.pow(Math.abs(t), 2.3)); };
  // ръбове: за всяка стена и праг, слети в отсечки
  const E = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const o = at(i, j); if (o < 0) continue;
    for (const [di, dj] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { const p = at(i + di, j + dj); if (p === o) continue; const n = [-di, -dj], c = di ? (di < 0 ? xs[i] : xs[i + 1]) : (dj < 0 ? zs[j] : zs[j + 1]), s0 = di ? zs[j] : xs[i], s1 = di ? zs[j + 1] : xs[i + 1]; if (p >= 0 && d.rooms[p].h >= d.rooms[o].h) continue; E.push({ i, j, n, c, s0, s1, o, p }); } }
  const G = new Map(); for (const e of E) { const k = `${e.n},${e.c},${e.o},${e.p}`; (G.get(k) || G.set(k, []).get(k)).push(e); } const runs = [], mouths = [];
  for (const L of G.values()) { L.sort((a, b) => a.s0 - b.s0); let r = null; const out = L[0].p < 0 ? runs : mouths; for (const e of L) { if (r && Math.abs(r.s1 - e.s0) < 1e-6) r.s1 = e.s1; else out.push(r = { n: e.n, c: e.c, s0: e.s0, s1: e.s1, q: d.rooms[e.o], to: e.p < 0 ? null : d.rooms[e.p] }); } }
  for (const r of [...runs, ...mouths]) { r.L = r.s1 - r.s0; const s = (r.s0 + r.s1) / 2; r.x = r.n[0] ? r.c : s; r.z = r.n[0] ? s : r.c; r.yaw = Math.atan2(r.n[0], r.n[1]); }
  const last = d.rooms.find((q) => q.id === 'bos2'), first = d.rooms[0], prev = new Map([[first, null]]), Q = [first]; while (Q.length) { const q = Q.shift(); for (const m of mouths) for (const [a, b] of [[m.q, m.to], [m.to, m.q]]) if (a === q && !prev.has(b)) { prev.set(b, q); Q.push(b); } } const path = []; for (let q = last; q; q = prev.get(q)) path.unshift(q);
  // всеки бос е на пътя: разклонението минава и през залата на първия
  for (const m of mouths) { const a = path.indexOf(m.q), b = path.indexOf(m.to); m.path = a >= 0 && b >= 0 && Math.abs(a - b) === 1; m.fwd = m.path && b > a; }
  return { d, xs, zs, nx, nz, own, at, ceil, runs, mouths, path, cave };
}

/** Строи цялото подземие на части: yield между залите, за да не засича играта. Връща { group, lights, … }. */
function* construct(d, mats, low) {
  const th = TH[d.theme], tomb = d.theme === 'tomb', cave = d.theme === 'cave', sea = d.theme === 'sunken', R = rng(d.index * 977 + 13), step = th.step * (low ? 1.5 : 1), base = makePlan(d, th, 50), rooms = d.rooms;
  const G = rooms.map(() => new DG()), art = new DG(), lights = [], shafts = [], halls = rooms.filter((q) => q.kind !== 'corridor'); art.fl = 0;
  const lamp = (g, x, y, z, t, k = 1) => { _v.set(x, y, z).applyMatrix4(g.m); lights.push({ x: _v.x, y: _v.y, z: _v.z, k, ...LT[t], seed: R() }); };
  const onWall = (g, r, s, f, z = 0) => { const t = [r.n[1], -r.n[0]]; g.push(r.x + t[0] * s + r.n[0] * z, 0, r.z + t[1] * s + r.n[1] * z, r.yaw); f(g); g.pop(); }; // местно: +z навътре в залата, x по стената
  const artQuad = (n, a, b, c, e, k = 1, rep = 0) => { const [u, v, w, h] = uvOf(n), m = art.vert.bind(art); art.tex = 0; art.col = [k, k, k]; const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = e[0] - a[0], vy = e[1] - a[1], vz = e[2] - a[2], N = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...N), U1 = rep || w, i = m(...a, N[0] / l, N[1] / l, N[2] / l, u, v); m(...b, N[0] / l, N[1] / l, N[2] / l, u + U1, v); m(...c, N[0] / l, N[1] / l, N[2] / l, u + U1, v + h); m(...e, N[0] / l, N[1] / l, N[2] / l, u, v + h); art.i.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const free = (x, z, r) => d.pillars.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + r);

  // ---------- ниши и рисунки: редовете им влизат в мрежата, за да прилягат точно
  const niches = new Map(), panels = new Map(), X0 = [], Z0 = [], key = (r) => `${r.n},${r.c}`; const put = (M, r, o) => { (M.get(key(r)) || M.set(key(r), []).get(key(r))).push(o); (r.n[0] ? Z0 : X0).push(o.s - o.w / 2, o.s + o.w / 2); };
  for (const r of base.runs) { if (r.q.kind === 'corridor' || r.L < 4.6) continue; const mid = (r.s0 + r.s1) / 2, dir = r.n[0] ? -r.n[0] : r.n[1];
    if (cave) { if (r.L >= 9) put(panels, r, { s: mid, w: Math.min(8, r.L - 3), t: ['hunt', 'dance', 'zmey'][panels.size % 3], y0: 0.9, y1: r.L >= 11 ? 4.5 : 3.6, dir }); r.bays = []; continue; }
    const n = Math.max(1, Math.floor((r.L - 1.4) / 3.1)) | 1; r.bays = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * (r.L - 1.2) / n); r.bays.forEach((s, i) => { if (i % 2 === (n > 1 ? 1 : 0) && !(r.q.id === 'bos2' && Math.abs(s) < 5 && r.n[1] > 0)) put(niches, r, { s: mid + s * dir, w: 1.3, y0: 1, y1: 2.6, i }); }); }
  const P = makePlan(d, th, step, X0, Z0), { xs, zs, nx, at, ceil } = P; yield;

  // ---------- черупката
  const bn = new Map(), vk = (x, z) => Math.round(x * 100) * 65536 + Math.round(z * 100); if (cave) for (const r of P.runs) { const a = r.n[0] ? zs : xs; for (const s of a) if (s >= r.s0 - 1e-6 && s <= r.s1 + 1e-6) { const k = r.n[0] ? vk(r.c, s) : vk(s, r.c), e = bn.get(k) || bn.set(k, [0, 0]).get(k); if (!e.has?.(r.yaw)) { e[0] -= r.n[0]; e[1] -= r.n[1]; } } }
  for (const e of bn.values()) { const l = Math.hypot(...e) || 1; e[0] /= l; e[1] /= l; }
  const V = (x, y, z) => { if (!cave) return [x, y, z]; const e = bn.get(vk(x, z)), f = y < 0.01 ? (noise2(x * 0.8, z * 0.8) - 0.6) * 0.03 : y; if (!e) return [x, f, z]; const q = 0.04 + (noise2(x * 0.42 + y * 0.31, z * 0.42 - y * 0.27) + 1) * (0.17 + clamp((y - 2) * 0.13, 0, 0.75)) + (noise2(x * 1.4 + 7, z * 1.4 + y * 1.1) + 1) * 0.08 + clamp((y - 2.7) * 0.12, 0, 0.8); return [x + e[0] * q, f, z + e[1] * q]; };
  const hole = cave ? { x: 84, z: -80, r: 6.2, q: rooms.findIndex((q) => q.id === 'bos2'), up: 5 } : null, inHole = (x, z) => hole && Math.hypot(x - hole.x + noise2(x, z) * 1.2, z - hole.z) < hole.r;
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], C = Object.fromEntries(Object.entries({ stone: '#e6cd9e', stone2: '#d2b27e', red: '#a04a30', cream: '#ecd6a8', floor: '#c9ac7c', rock: '#a98a74', rock2: '#77606c', soot: '#4a3a3a', brick: '#cf9e84', slime: '#4f8a6c', slab: '#8fa8a0', pale: '#c4d2c4' }).map(([k, v]) => [k, lin(v)]));
  const fine = (x, y, z) => 0.9 + 0.13 * noise2(x * 0.45 + y * 0.6, z * 0.45 - y * 0.35) + 0.07 * noise2(x * 1.9 + y, z * 1.9);
  const tint = { floor: tomb ? (x, y, z) => mul(C.floor, fine(x, y, z)) : cave ? (x, y, z) => mul(mix(C.rock, C.rock2, 0.5 + 0.5 * noise2(x * 0.12, z * 0.12)), fine(x, y, z) * 0.92) : (x, y, z) => mul(mix(C.slab, C.slime, clamp(0.35 + noise2(x * 0.16, z * 0.16) * 0.6, 0, 1)), fine(x, y, z)),
    ceil: tomb ? (x, y, z) => mul(C.stone2, fine(x, y, z)) : cave ? (x, y, z) => mul(mix(C.rock2, C.soot, 0.4 + 0.3 * noise2(x * 0.2, z * 0.2)), fine(x, y, z)) : (x, y, z) => mul(mix(C.brick, C.slime, clamp(0.25 + noise2(x * 0.2, z * 0.2) * 0.8, 0, 0.8)), fine(x, y, z) * 0.9),
    wall: tomb ? (x, y, z) => mul(C.stone, fine(x, y, z)) : cave ? (x, y, z) => mul(mix(C.rock, C.rock2, clamp(0.35 + 0.5 * noise2(x * 0.16 + y * 0.1, z * 0.16) + y * 0.04, 0, 1)), fine(x, y, z) * (0.9 + 0.12 * Math.sin(y * 2.3 + noise2(x * 0.2, z * 0.2) * 3))) : (x, y, z) => mul(mix(C.brick, C.slime, clamp(0.72 - y * 0.16 + noise2(x * 0.3 + y * 0.2, z * 0.3) * 0.6, 0, 0.9)), fine(x, y, z)), mid: (x, y, z) => mul(C.cream, fine(x, y, z)), dado: tomb ? (x, y, z) => mul(C.red, fine(x, y, z)) : (x, y, z) => mul(mix(C.pale, C.slime, clamp(0.45 + noise2(x * 0.4, z * 0.4 + y), 0, 0.9)), fine(x, y, z)) };
  const M = tomb ? { floor: ['ashlar', 0.2], ceil: ['ashlar', 0.2], wall: ['ashlar', 0.2], mid: ['plaster', 0.24], dado: ['plaster', 0.3] } : cave ? { floor: ['rockface', 0.22], ceil: ['rockface', 0.17], wall: ['rockface', 0.2] } : { floor: ['ashlar', 0.24], ceil: ['roman', 0.3], wall: ['roman', 0.32], dado: ['ashlar', 0.36] };
  const set = (g, k) => { g.tex = LAY[M[k][0]]; g.us = M[k][1]; g.em = 0; g.fl = k === 'floor' && sea ? WET : 0; return M[k][1]; };
  const wall = (g, q, e, A, B, lo, hi) => { // A→B отляво надясно, гледано от залата; lo/hi: [x,z] → височина
    const top = Math.max(hi(...A), hi(...B)), bot = Math.min(lo(...A), lo(...B)), s = (p) => (e.n[0] ? -p[1] * e.n[0] : p[0] * e.n[1]), mid = (e.s0 + e.s1) / 2, N = niches.get(`${e.n},${e.c}`)?.find((w) => Math.abs(mid - w.s) < w.w / 2), Z = panels.get(`${e.n},${e.c}`)?.find((w) => Math.abs(mid - w.s) < w.w / 2), lv = th.lv;
    for (let k = 0; k + 1 < lv.length && lv[k] < top; k++) { const y0 = lv[k], y1 = k + 2 === lv.length ? 99 : lv[k + 1]; if (y1 <= bot) continue; if (N && y0 >= N.y0 - 0.01 && y1 <= N.y1 + 0.01) continue;
      const a0 = clamp(y0, lo(...A), hi(...A)), b0 = clamp(y0, lo(...B), hi(...B)), a1 = clamp(y1, lo(...A), hi(...A)), b1 = clamp(y1, lo(...B), hi(...B)), kind = M.dado && y1 <= 1.01 ? 'dado' : M.mid && y1 <= 3.41 && q.kind !== 'corridor' ? 'mid' : 'wall', us = set(g, kind), v = [V(A[0], a0, A[1]), V(B[0], b0, B[1]), V(B[0], b1, B[1]), V(A[0], a1, A[1])];
      g.face(...v, [[s(A) * us, a0 * us], [s(B) * us, b0 * us], [s(B) * us, b1 * us], [s(A) * us, a1 * us]], tint[kind]);
      if (Z && y0 >= Z.y0 - 0.01 && y1 <= Z.y1 + 0.01) { const [u, w, uw, uh] = uvOf(Z.t), f = (p, y) => [u + clamp((s(p) - (Z.s * Z.dir - Z.w / 2)) / Z.w, 0, 1) * uw, w + (y - Z.y0) / (Z.y1 - Z.y0) * uh], o = v.map((p) => [p[0] + e.n[0] * 0.025, p[1], p[2] + e.n[1] * 0.025]); art.col = [0.8, 0.8, 0.8]; art.face(...o, [f(A, a0), f(B, b0), f(B, b1), f(A, a1)], null); } } };
  let row = 0; for (let j = 0; j < zs.length - 1; j++) { for (let i = 0; i < nx; i++) { const o = at(i, j); if (o < 0) continue; const g = G[o], q = rooms[o], x0 = xs[i], x1 = xs[i + 1], z0 = zs[j], z1 = zs[j + 1], c = (x, z) => ceil(q, x, z), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    let us = set(g, 'floor'); g.face(V(x0, 0, z1), V(x1, 0, z1), V(x1, 0, z0), V(x0, 0, z0), [[x0 * us, -z1 * us], [x1 * us, -z1 * us], [x1 * us, -z0 * us], [x0 * us, -z0 * us]], tint.floor);
    us = set(g, 'ceil'); const H = o === hole?.q && inHole(cx, cz); if (!H) g.face(V(x0, c(x0, z0), z0), V(x1, c(x1, z0), z0), V(x1, c(x1, z1), z1), V(x0, c(x0, z1), z1), [[x0 * us, z0 * us], [x1 * us, z0 * us], [x1 * us, z1 * us], [x0 * us, z1 * us]], tint.ceil);
    else for (const [di, dj, A, B] of [[0, -1, [x0, z0], [x1, z0]], [0, 1, [x1, z1], [x0, z1]], [-1, 0, [x0, z1], [x0, z0]], [1, 0, [x1, z0], [x1, z1]]]) if (!inHole(cx + di * (x1 - x0), cz + dj * (z1 - z0))) for (let k = 0; k < 3; k++) { const y = (p, t) => c(...p) + t * hole.up / 3, w = (p, t) => { const n = 1 + t * 0.05 + noise2(p[0] + t, p[1]) * 0.05 * t; return [hole.x + (p[0] - hole.x) * n, y(p, t), hole.z + (p[1] - hole.z) * n]; }; g.face(w(A, k), w(B, k), w(B, k + 1), w(A, k + 1), [[0, 0], [0.2, 0], [0.2, 0.3], [0, 0.3]], tint.ceil); }
    for (const [di, dj, A, B] of [[0, -1, [x0, z0], [x1, z0]], [0, 1, [x1, z1], [x0, z1]], [-1, 0, [x0, z1], [x0, z0]], [1, 0, [x1, z0], [x1, z1]]]) { const p = at(i + di, j + dj); if (p === o) continue; const e = { n: [-di, -dj], c: di ? (di < 0 ? x0 : x1) : (dj < 0 ? z0 : z1), s0: di ? z0 : x0, s1: di ? z1 : x1 };
      if (p < 0) wall(g, q, e, A, B, () => 0, c); else if (rooms[p].h < q.h) wall(g, q, e, A, B, (x, z) => ceil(rooms[p], x, z), c); }
  } if (++row % 24 === 0) yield; }
  for (const g of G) { g.fl = 0; g.smooth(0, cave ? 0.42 : 1); } // равните стени остават с ръб
  if (!cave) for (const g of G) { const T = new Map(); for (let k = 0; k < g.p.length / 3; k++) if (g.n[k * 3 + 1] < -0.2) { const s = Math.round(g.p[k * 3] * 50) + ',' + Math.round(g.p[k * 3 + 2] * 50), e = T.get(s) || T.set(s, [0, 0, 0, []]).get(s); for (let q = 0; q < 3; q++) e[q] += g.n[k * 3 + q]; e[3].push(k); } for (const e of T.values()) { const l = Math.hypot(e[0], e[1], e[2]); for (const k of e[3]) for (let q = 0; q < 3; q++) g.n[k * 3 + q] = e[q] / l; } }
  yield;

  // ---------- обзавеждане
  const K = kit({ lamp, R, low, artQuad, art, cave, tomb, sea });
  for (const p of d.pillars) { const q = roomAt(d, p.x, p.z), g = G[q.i], h = ceil(q, p.x, p.z), a = Math.atan2(q.x - p.x, q.z - p.z); g.push(p.x, 0, p.z, a); K.pillar(g, p.r, h, q); g.pop(); }
  for (const m of P.mouths) onWall(G[m.q.i], m, 0, (g) => K.door(g, m, (x) => ceil(m.to, m.n[0] ? m.x : m.x + x, m.n[0] ? m.z + x : m.z)));
  yield;
  for (const r of P.runs) { const g = G[r.q.i], corr = r.q.kind === 'corridor', b = base.runs.find((o) => o.q === r.q && o.c === r.c && o.n + '' === r.n + '' && Math.abs(o.s0 - r.s0) < 0.1);
    if (corr) { if (r.L > 7) { const n = Math.round(r.L / 9) || 1; for (let i = 0; i < n; i++) if ((i + (r.n[0] + r.n[1] > 0 ? 1 : 0)) % 2 === 0 || cave) onWall(g, r, ((i + 0.5) / n - 0.5) * r.L + (r.n[0] + r.n[1] > 0 ? 1.7 : -1.7), (o) => K.corridorLight(o, r, i)); } if (!cave) onWall(g, r, 0, (o) => K.trim(o, r, 0)); }
    else { if (!cave) onWall(g, r, 0, (o) => K.trim(o, r, 1)); if (cave) K.caveWall(g, r, onWall); else if (b?.bays) { const N = niches.get(key(r)) || [], dir = r.n[0] ? -r.n[0] : r.n[1], mid = (r.s0 + r.s1) / 2; b.bays.forEach((s, i) => onWall(g, r, s, (o) => { if (N.some((w) => Math.abs((w.s - mid) * dir - s) < 0.1)) K.niche(o, i, r.q); else if (!(r.q.id === 'bos2' && r.n[1] > 0 && Math.abs(s) < 5)) K.bay(o, i, r, b.bays.length); })); } } }
  yield;
  for (const q of halls) { const g = G[q.i], c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].filter(([a, b]) => !P.mouths.some((m) => (m.q === q || m.to === q) && Math.hypot(m.x - q.x - a * q.w / 2, m.z - q.z - b * q.d / 2) < 4)); c.forEach(([a, b], i) => { const o = cave ? 0.7 : 0.95; g.push(q.x + a * (q.w / 2 - o), 0, q.z + b * (q.d / 2 - o), Math.atan2(-a, -b)); K.corner(g, i, q); g.pop(); }); K.room(g, q, { ceil: (x, z) => ceil(q, x, z), shafts, free, inHole }); }
  { // следата напред: слънца, стъпки или риби по пътя от входа до боса
    const T = tomb ? 'sun' : cave ? 'trail' : 'fish', pts = [[d.spawn.x, d.spawn.z]]; for (let i = 0; i + 1 < P.path.length; i++) { const m = P.mouths.find((o) => (o.q === P.path[i] && o.to === P.path[i + 1]) || (o.to === P.path[i] && o.q === P.path[i + 1])); pts.push([m.x, m.z]); } pts.push([d.bosses.at(-1).x, d.bosses.at(-1).z]);
    for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.floor(L / 7)), f = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], s = 0.75; for (let k = 0; k < n; k++) { const t = (k + 0.5) / n * L, x = a[0] + f[0] * t, z = a[1] + f[1] * t; if (!free(x, z, 0.9)) continue; const e = (u, v) => [x + f[0] * v * s - f[1] * u * s, 0.03, z + f[1] * v * s + f[0] * u * s]; artQuad(T, e(-1, -1), e(1, -1), e(1, 1), e(-1, 1), 0.62); } } }
  for (const [k, p] of [['exit', d.exit], ['out2', d.out2]]) { const q = roomAt(d, p.x, p.z), t = k === 'exit' ? d.spawn : q, yaw = Math.atan2(t.x - p.x, t.z - p.z), g = G[q.i]; p.yaw = Math.round(yaw / (PI / 2)) * PI / 2; g.push(p.x, 0, p.z, p.yaw); K.portal(g); g.pop(); }
  if (hole) { const q = rooms[hole.q], y = ceil(q, hole.x, hole.z) + hole.up + 0.6, r = 11; artQuad('night', [hole.x - r, y, hole.z - r], [hole.x + r, y, hole.z - r], [hole.x + r, y, hole.z + r], [hole.x - r, y, hole.z + r], 1.6); G[hole.q].push(hole.x, 0, hole.z); lamp(G[hole.q], 0, q.h + 3, 0, 'moon'); G[hole.q].pop(); shafts.push([hole.x, hole.z, q.h + 6, 5.2, 7.2, [0.075, 0.115, 0.21]]); }
  yield;

  // ---------- изпичане: всеки огън свети само натам, накъдето има въздух; колоните хвърлят мека сянка
  const rx = xs[0], rz = zs[0], rw = Math.ceil((xs.at(-1) - rx) * 2), rh = Math.ceil((zs.at(-1) - rz) * 2), air = new Uint8Array(rw * rh); for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) if (roomAt(d, rx + (i + 0.5) / 2, rz + (j + 0.5) / 2)) air[j * rw + i] = 1;
  const open = (x, z) => { const i = Math.floor((x - rx) * 2), j = Math.floor((z - rz) * 2); return i >= 0 && j >= 0 && i < rw && j < rh && air[j * rw + i]; };
  const wallD = (x, z) => { let b = 0; for (const q of rooms) { const e = Math.min(q.w / 2 - Math.abs(x - q.x), q.d / 2 - Math.abs(z - q.z)); if (e > b) b = e; } return b; };
  const bake = (g, box, isArt) => {
    const n = g.p.length / 3, out = new Uint8Array(n * 4), L = lights.filter((l) => l.x + l.R > box[0] && l.x - l.R < box[1] && l.z + l.R > box[2] && l.z - l.R < box[3]), PL = d.pillars.filter((p) => p.x > box[0] - 14 && p.x < box[1] + 14 && p.z > box[2] - 14 && p.z < box[3] + 14);
    for (let k = 0; k < n; k++) { const x = g.p[k * 3], y = g.p[k * 3 + 1], z = g.p[k * 3 + 2], nX = g.n[k * 3], nY = g.n[k * 3 + 1], nZ = g.n[k * 3 + 2]; let r = 0, gr = 0, b = 0;
      for (const l of L) { const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.R * l.R) continue; const D = Math.sqrt(d2) || 1, nl = l.f || l.h ? (nX * dx + nY * dy + nZ * dz) / D * 0.72 + 0.28 : Math.max(0.1, (nX * dx + nY * dy + nZ * dz) / D); if (nl <= 0) continue; const w = 1 - d2 / (l.R * l.R); let a = l.I * l.k * nl * w * w / (0.55 + d2 * (l.still ? 0.012 : 0.075)); if (a < 0.004) continue;
        const h = Math.hypot(dx, dz), st = Math.ceil(h / 0.8); let hit = false; for (let s = 1; s < st && !hit; s++) { const t = s / st; if (t < 0.94 && !open(x + dx * t, z + dz * t)) hit = true; } if (hit) continue;
        if (h > 0.5) for (const p of PL) { const t = clamp(((p.x - x) * dx + (p.z - z) * dz) / (h * h), 0, 1), e = Math.hypot(x + dx * t - p.x, z + dz * t - p.z), i1 = Math.hypot(p.x - x, p.z - z), i2 = Math.hypot(p.x - l.x, p.z - l.z); if (i1 < p.r + 0.35 || i2 < p.r + 0.35) continue; a *= 0.25 + 0.75 * ss(e, p.r * 0.55, p.r * 1.35); }
        r += a * l.c[0]; gr += a * l.c[1]; b += a * l.c[2]; }
      let ao = 1; const wd = wallD(x, z); if (Math.abs(nY) > 0.6) ao *= 0.5 + 0.5 * ss(wd, 0, 2.4); else ao *= 0.62 + 0.38 * ss(y, 0, 1.7); for (const p of PL) { const e = Math.hypot(p.x - x, p.z - z) - p.r; if (e < 1.5 && e > 0.02) ao *= 0.6 + 0.4 * ss(e, 0, 1.5); } if (isArt) ao = Math.max(ao, 0.8);
      out[k * 4] = Math.min(255, Math.sqrt(r / 5) * 255); out[k * 4 + 1] = Math.min(255, Math.sqrt(gr / 5) * 255); out[k * 4 + 2] = Math.min(255, Math.sqrt(b / 5) * 255); out[k * 4 + 3] = ao * 255; }
    return out; };
  const group = new THREE.Group(), meshes = []; group.name = 'dungeon'; group.matrixAutoUpdate = false; let tris = 0; const add = (g, mat, name) => { const m = new THREE.Mesh(g, mat); m.name = name; m.matrixAutoUpdate = false; m.receiveShadow = true; group.add(m); return m; };
  for (const q of rooms) { const g = G[q.i], lit = bake(g, [q.x - q.w / 2 - 2, q.x + q.w / 2 + 2, q.z - q.d / 2 - 2, q.z + q.d / 2 + 2]); tris += g.tris; meshes.push(add(g.pack(lit), mats.wall[d.theme], 'dungeon:' + q.id)); yield; }
  { const lit = bake(art, [-1e3, 1e3, -1e3, 1e3], true); tris += art.tris; add(art.pack(lit), mats.art[d.theme], 'dungeon:art'); yield; }
  add(flames(lights, th, low), mats.fire, 'dungeon:fires').frustumCulled = false; if (shafts.length) add(shaftGeo(shafts), mats.shaft, 'dungeon:shafts').renderOrder = 6;
  const portals = {}; for (const k of ['exit', 'out2']) { const p = d[k], m = add(portalGeo(), mats.portal[d.theme], 'dungeon:' + k); m.position.set(p.x, 0, p.z); m.rotation.y = p.yaw; m.updateMatrix(); m.renderOrder = 7; portals[k] = m; }
  portals.out2.visible = false; return { d, group, meshes, lights, portals, tris, low };
}

// ------------------------------------------------------------------ реквизит: +z гледа навътре в залата
const GOLD = '#f2b83c', BRONZE = '#5e4a34';
function kit({ lamp, R, low, artQuad, art, cave, tomb, sea }) {
  const seaT = sea;
  const n = (k) => (low ? Math.max(5, Math.round(k * 0.65)) : k), metal = (g, c = GOLD) => { g.mat('marble', c, 0, 0.6); g.fl = METAL; return g; }, stone = (g, c, t = 'ashlar', us = 0.35, em = 0) => { g.fl = 0; return g.mat(t, c, em, us); };
  const A = (g, t, x0, x1, y0, y1, z, k = 1, rep = 0) => { const f = (x, y) => { _v.set(x, y, z).applyMatrix4(g.m); return [_v.x, _v.y, _v.z]; }; artQuad(t, f(x0, y0), f(x1, y0), f(x1, y1), f(x0, y1), k, rep); };
  const torch = (g, y = 2.4, z = 0, t = sea ? 'seatorch' : 'torch') => { const sea = t === 'seatorch'; metal(g, sea ? '#4a8a78' : '#6a5a48').beam([0, y - 0.55, z], [0, y - 0.15, z + 0.34], 0.035, 0.035, 5).cyl(0.06, 0.15, 0.2, n(8), 0, y - 0.17, z + 0.36); g.box(0.16, 0.4, 0.05, 0, y - 0.72, z + 0.01); g.mat('rockface', sea ? '#58ffd8' : '#ffa040', 1, 1).cyl(0.12, 0.1, 0.05, 6, 0, y, z + 0.36); g.fl = 0; lamp(g, 0, y + 0.12, z + 0.4, t); };
  const brazier = (g, k = 1, warm = false) => { const sea = !warm && seaT; metal(g, sea ? '#4a8a78' : '#8a6a3a'); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; g.beam([Math.sin(a) * 0.42 * k, 0, Math.cos(a) * 0.42 * k], [Math.sin(a) * 0.2 * k, 1.0 * k, Math.cos(a) * 0.2 * k], 0.04, 0.035, 4); } g.lathe([[0.12, 0.88], [0.4, 0.98], [0.52, 1.16], [0.55, 1.2], [0.46, 1.16]].map(([r, y]) => [r * k, y * k]), n(12)); g.mat('rockface', sea ? '#38e8c0' : '#ff7a20', 1, 1).cyl(0.44 * k, 0.4 * k, 0.05, n(9), 0, 1.13 * k, 0); g.fl = 0; lamp(g, 0, 1.28 * k, 0, sea ? 'seafire' : 'brazier'); };
  const urn = (g, s, c, gold) => { (gold ? metal(g) : stone(g, c, 'plaster', 0.5)).lathe([[0.13, 0], [0.16, 0.05], [0.12, 0.1], [0.3, 0.42], [0.33, 0.62], [0.2, 0.84], [0.13, 0.92], [0.13, 1.02], [0.2, 1.1], [0.16, 1.1]].map(([r, y]) => [r * s, y * s]), n(12)); for (const q of [1, -1]) g.beam([q * 0.13 * s, 1.0 * s, 0], [q * 0.36 * s, 0.9 * s, 0], 0.025 * s, 0.025 * s, 4).beam([q * 0.36 * s, 0.9 * s, 0], [q * 0.31 * s, 0.62 * s, 0], 0.025 * s, 0.025 * s, 4); if (!gold) { stone(g, '#3a1c14', 'plaster').cyl(0.337 * s, 0.33 * s, 0.09 * s, n(12), 0, 0.52 * s, 0, { cap: false }); } g.fl = 0; };
  const shield = (g, r, c) => { metal(g, c); g.push(0, 0, 0, 0, PI / 2); g.lathe([[r, 0], [r * 0.96, 0.05], [r * 0.6, 0.11], [r * 0.22, 0.15], [r * 0.18, 0.22], [0.01, 0.26]], n(16)); g.pop(); g.fl = 0; };
  /** Кариатида от Свещари: вдигнати ръце, камбанеста пола с дипли, калатос. */
  const lady = (g, H = 2.9, gold = false) => { const k = H / 2.9, m = (c) => (gold ? metal(g) : stone(g, c, 'plaster', 0.4)); g.push(0, 0, 0, 0, 0, 0, k); m('#ecd2a0').box(1.0, 0.22, 0.5, 0, 0, 0.12); m('#b8583c'); const N = n(14); g.lathe([[0.42, 0.22], [0.36, 0.5], [0.3, 0.85], [0.2, 1.22]], N, 0, 0, 0.14); m('#e8b458'); for (let i = 0; i < 7; i++) { const a = -1.25 + i * 0.42; g.beam([Math.sin(a) * 0.42, 0.24, 0.14 + Math.cos(a) * 0.42], [Math.sin(a) * 0.24, 1.12, 0.14 + Math.cos(a) * 0.24], 0.055, 0.025, 4); } m('#c8694a').lathe([[0.21, 1.2], [0.185, 1.32], [0.24, 1.55], [0.245, 1.68], [0.12, 1.79]], N, 0, 0, 0.14); m('#e8b458').lathe([[0.205, 1.24], [0.215, 1.29], [0.2, 1.34]], N, 0, 0, 0.14); m('#e6bc8c').lathe([[0.1, 1.76], [0.075, 1.9]], N, 0, 0, 0.14); g.lathe([[0.04, 1.86], [0.13, 1.93], [0.145, 2.05], [0.1, 2.17], [0.03, 2.2]], N, 0, 0, 0.18); for (const s of [1, -1]) { g.beam([s * 0.2, 1.68, 0.14], [s * 0.44, 1.86, 0.2], 0.07, 0.06, 5).beam([s * 0.44, 1.86, 0.2], [s * 0.4, 2.32, 0.16], 0.06, 0.05, 5).lathe([[0.03, 2.28], [0.09, 2.36], [0.02, 2.46]], 6, s * 0.4, 0, 0.16); } m('#6a3422').lathe([[0.15, 2.0], [0.17, 2.1], [0.12, 2.21], [0.16, 2.4], [0.2, 2.46]], N, 0, 0, 0.14); m('#ecd2a0').box(1.05, 0.2, 0.52, 0, 2.46, 0.13).box(1.2, 0.24, 0.6, 0, 2.66, 0.13); g.pop(); g.fl = 0; };
  const weed = (g, H, w, c = '#3f8a4a') => { stone(g, c, 'cloth', 0.6, 0.05); g.fl = SWAY; const a = R() * TAU, N = low ? 3 : 5, dx = Math.cos(a) * w, dz = Math.sin(a) * w, L = R() - 0.5; for (let i = 0; i < N; i++) { const t = i / N, u = (i + 1) / N, x = Math.sin(t * 4 + a) * 0.14 + L * t * 0.5, x1 = Math.sin(u * 4 + a) * 0.14 + L * u * 0.5, e = 1 - t * 0.75, f = 1 - u * 0.75, k = 0.55 + 0.6 * t; for (const s of [1, -1]) { const q = [[x - dx * e, t * H, -dz * e], [x + dx * e, t * H, dz * e], [x1 + dx * f, u * H, dz * f], [x1 - dx * f, u * H, -dz * f]]; const b = g.p.length / 3; (s > 0 ? q : [q[1], q[0], q[3], q[2]]).forEach((v, j) => g.vert(v[0], v[1], v[2], 0, 0.5, s, s > 0 === (j === 0 || j === 3) ? 0 : 1, j < 2 ? t : u, k)); g.i.push(b, b + 1, b + 2, b, b + 2, b + 3); } } g.fl = 0; };
  const hangWeed = (g, H, w) => { g.push(0, 0, 0, 0, 0, PI); weed(g, H, w, '#3a7a52'); g.pop(); };
  const shell = (g, s, c = '#f0d8c0') => { stone(g, c, 'plaster', 1); g.push(0, 0, 0, R() * TAU, -0.7, 0, s); for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.34; g.beam([0, 0.02, 0], [Math.sin(a) * 0.3, 0.06, Math.cos(a) * 0.3], 0.02, 0.065, 4); } g.pop(); };
  const barn = (g, k, sp) => { stone(g, '#cfd6c4', 'plaster', 1); for (let i = 0; i < k; i++) { const x = (R() - 0.5) * sp, y = R() * sp * 0.8, r = 0.05 + R() * 0.07; g.push(x, y, 0.0, 0, PI / 2); g.cyl(r, r * 0.55, r * 1.2, 5, 0, 0, 0, { cap: false }); g.pop(); } };
  const coral = (g, s, c) => { stone(g, c, 'plaster', 1, 0.08); for (let i = 0; i < 5; i++) { const a = i * 1.3, q = [Math.sin(a) * 0.22 * s, (0.5 + R() * 0.4) * s, Math.cos(a) * 0.22 * s]; g.beam([0, 0, 0], q, 0.07 * s, 0.05 * s, 5); for (const e of [-1, 1]) g.beam(q, [q[0] + e * 0.17 * s, q[1] + (0.25 + R() * 0.2) * s, q[2] + (R() - 0.5) * 0.25 * s], 0.05 * s, 0.028 * s, 4); } };
  const anchor = (g, s) => { metal(g, '#5a7a70'); g.push(0, 0, 0, 0, 0, 0, s); g.beam([0, 0.3, 0], [0, 3, 0], 0.11, 0.08, 7).beam([-0.75, 2.6, 0], [0.75, 2.6, 0], 0.07, 0.07, 6); for (const e of [1, -1]) { let p = [0, 0.3, 0]; for (let i = 1; i <= 5; i++) { const a = i / 5 * 1.25, q = [e * Math.sin(a) * 1.25, 1.55 - Math.cos(a) * 1.25, 0]; g.beam(p, q, 0.12 - i * 0.008, 0.12 - i * 0.008, 6); p = q; } g.beam(p, [e * 1.42, 1.5, 0], 0.2, 0.02, 4); } g.push(0, 3.16, 0, 0, PI / 2); g.lathe([[0.2, -0.04], [0.26, 0], [0.2, 0.04], [0.15, 0], [0.2, -0.04]], 10); g.pop(); g.pop(); g.fl = 0; };
  const shroom = (g, s, light) => { for (let i = 0; i < (low ? 4 : 7); i++) { const a = i * 2.4, r = Math.sqrt(i) * 0.2 * s, h = (0.55 - i * 0.055) * s * (0.8 + R() * 0.4), c = (0.22 - i * 0.017) * s; g.push(Math.sin(a) * r, 0, Math.cos(a) * r * 0.7, 0, (R() - 0.5) * 0.3, (R() - 0.5) * 0.3); g.mat('plaster', '#bfe8d8', 0.22, 1).cyl(0.045 * s, 0.03 * s, h, 5, 0, 0, 0, { cap: false }); g.mat('plaster', '#30f0c0', 0.62, 1).lathe([[c * 0.92, h - c * 0.14], [c, h], [c * 0.72, h + c * 0.42], [c * 0.05, h + c * 0.62]], n(7)); g.mat('plaster', '#d8fff0', 0.5, 1).cyl(0.03 * s, c * 0.9, c * 0.12, n(8), 0, h - c * 0.16, 0, { cap: false }); g.pop(); } if (light) lamp(g, 0, 0.75 * s, 0.35, 'shroom'); };
  const crystal = (g, s) => { for (let i = 0; i < 5; i++) { const a = i * 1.26 + R(), h = (0.7 + R() * 0.8) * s, t = i ? 0.45 : 0.1; g.push(0, -0.05, 0, a, t); g.mat('marble', i % 2 ? '#a070ff' : '#7a90ff', 0.42, 0.5).cyl(0.13 * s, 0.16 * s, h * 0.72, 6, 0, 0, 0, { flat: true, cap: false }).cyl(0.16 * s, 0.001, h * 0.28, 6, 0, h * 0.72, 0, { flat: true }); g.pop(); } lamp(g, 0, 0.9 * s, 0.35, 'crystal'); };
  const spike = (g, r, h, up, c) => { g.mat('rockface', c, 0, 0.3); if (low) { g.push(0, 0, 0, R() * 6, up ? 0 : PI); g.cyl(r, 0.001, h, 6, 0, -0.1, 0); g.pop(); return; } g.push(0, 0, 0, R() * TAU, up ? 0 : PI); g.lathe([[r * 1.35, -0.12], [r, h * 0.1], [r * 0.62, h * 0.32], [r * 0.5, h * 0.4], [r * 0.3, h * 0.68], [r * 0.08, h * 0.94], [0.004, h]], 7); g.pop(); };
  const heap = (g, r, h) => { metal(g).lathe([[r, -0.02], [r * 0.82, h * 0.22], [r * 0.55, h * 0.62], [r * 0.25, h * 0.92], [0.02, h]], n(16)); for (let i = 0; i < (low ? 14 : 36); i++) { const a = R() * TAU, q = Math.sqrt(R()), y = h * (1 - q) * 0.95; g.push(Math.sin(a) * r * q, y + 0.02, Math.cos(a) * r * q, R() * 6, (R() - 0.5) * 1.2, (R() - 0.5) * 1.2); g.cyl(0.075, 0.075, 0.02, 6, 0, 0, 0); g.pop(); } g.push(r * 0.35, h * 0.45, r * 0.4, R() * 6, 0.5, 0.3, 0.45); urn(g, 1, '', true); g.pop(); g.fl = 0; };
  const sarco = (g) => { stone(g, '#e8d2a4', 'marble', 0.4).box(2.3, 0.18, 1.05, 0, 0, 0).box(2.1, 0.72, 0.88, 0, 0.18, 0); A(g, 'ova', -1.05, 1.05, 0.42, 0.66, 0.455, 0.9, 0.16); stone(g, '#d8bc88', 'marble', 0.4); g.push(0, 0.9, 0, PI / 2); g.gable(0.95, 0.34, 2.1, 0.06, 0.06, 0.08).gableEnds(0.95, 0.34, 2.1, 0.06); g.pop(); };
  const bones = (g) => { stone(g, '#e6dcc0', 'plaster', 1); for (let i = 0; i < 7; i++) { const a = R() * TAU, x = (R() - 0.5) * 1.1, z = (R() - 0.5) * 0.7; g.beam([x, 0.05, z], [x + Math.sin(a) * 0.45, 0.07, z + Math.cos(a) * 0.45], 0.035, 0.03, 4); } g.lathe([[0.05, 0], [0.13, 0.05], [0.15, 0.16], [0.1, 0.27], [0.01, 0.3]], 8, 0.2, 0.02, 0.1); };
  const ribs = (g, L) => { stone(g, '#8a7458', 'logs', 0.4); g.beam([-L / 2, 0.16, 0.2], [L / 2, 0.16, 0.2], 0.16, 0.12, 6); for (let i = 0; i < 7; i++) { const x = -L / 2 + (i + 0.5) / 7 * L, H = 3.4 * Math.sin((i + 1.4) / 8.4 * PI) * (i === 4 ? 0.5 : 1); let p = [x, 0.2, 0.7]; for (let k = 1; k <= 4; k++) { const a = k / 4, q = [x + 0.12 * k, 0.2 + H * a, 0.7 - Math.sin(a * 1.5) * 0.62]; g.beam(p, q, 0.11, 0.1, 5); p = q; } } for (let i = 0; i < 3; i++) g.beam([-L * 0.42, 0.7 + i * 0.5, 0.42 - i * 0.14], [L * 0.25 - i * 0.6, 0.75 + i * 0.5, 0.42 - i * 0.14], 0.1, 0.08, 4); };

  const P2 = (r) => r.q.id === 'bos2' && r.n[1] > 0; // задната стена на втория бос има свой релеф
  const K = { torch, brazier, lady, weed, shell, coral, spike, shroom, urn, shield, bones, metal, stone, A, heap, anchor, crystal, barn, hangWeed };
  K.pillar = (g, r, h, q) => {
    if (tomb) { const e = q.id === 'bos2'; stone(g, '#dcc190', 'ashlar', 0.4).cyl(r, r * 0.97, 0.45, n(18)).cyl(r * 0.9, r * 0.86, h - 0.4, n(18), 0, 0.45, 0, { cap: false, ao: 0.85 }); for (let i = 0; i < n(12); i++) { const a = (i + 0.5) / n(12) * TAU; stone(g, '#ead2a2', 'plaster', 0.3).beam([Math.sin(a) * r * 0.89, 0.45, Math.cos(a) * r * 0.89], [Math.sin(a) * r * 0.85, h - 1.2, Math.cos(a) * r * 0.85], 0.075, 0.07, 4); } for (const y of [0.45, 3.1, h - 1.3]) (e ? metal(g) : stone(g, '#a04a30', 'plaster', 0.4)).cyl(r * 0.985, r * 0.985, 0.2, n(18), 0, y, 0, { ao: 1 }); stone(g, '#e6cd9e', 'ashlar', 0.4).cyl(r * 0.9, r * 1.55, 0.8, n(18), 0, h - 1.1, 0).box(r * 3.2, 0.6, r * 3.2, 0, h - 0.35, 0, { bottom: true }); torch(g, 2.6, r * 0.86); if (e || r > 1.2) { g.push(0, 0, 0, PI); torch(g, 2.6, r * 0.86); g.pop(); } }
    else if (cave) { g.mat('rockface', '#a58874', 0, 0.22); g.pillar(r * 0.98, h + 0.3, R, { n: 10, m: 9, prof: (t) => 1 - 0.42 * Math.sin(Math.min(1, t * 1.6) * PI * 0.5) + 1.15 * ss(t, 0.55, 1), wob: 0.2, y: -0.1, tops: false }); for (let i = 0; i < (low ? 3 : 6); i++) { const a = i * 1.05 + R(); g.push(Math.sin(a) * r * 1.15, h - 0.6 - R(), Math.cos(a) * r * 1.15); spike(g, 0.16 + R() * 0.14, 1 + R() * 1.6, false, '#94786a'); g.pop(); } torch(g, 2.4, r * 0.6); g.push(Math.sin(2.5) * r * 0.85, 0, Math.cos(2.5) * r * 0.85, 2.5); shroom(g, 0.8, true); g.pop(); }
    else { const t = (R() - 0.5) * 0.09, brk = q.kind === 'hall' && R() < 0.3; g.push(0, 0, 0, 0, t, (R() - 0.5) * 0.09); const H = brk ? 4.4 : h + 0.3; stone(g, '#a8b8ac', 'marble', 0.4).cyl(r, r, 0.3, n(16)).cyl(r * 0.96, r * 0.84, 0.25, n(16), 0, 0.3, 0); const D = Math.max(2, Math.round((H - 0.5) / 2.2)); for (let i = 0; i < D; i++) { const y = 0.55 + (H - 0.55) * i / D, hh = (H - 0.55) / D; stone(g, i % 2 ? '#c8d4c8' : '#b4c6bc', 'marble', 0.35).cyl(r * 0.83, r * 0.82, hh - 0.05, n(16), (R() - 0.5) * 0.06, y, (R() - 0.5) * 0.06, { ao: i ? 0.9 : 0.62 }); } if (!brk) stone(g, '#c8d4c8', 'marble', 0.4).cyl(r * 0.84, r * 1.35, 0.7, n(16), 0, H - 1.3, 0).box(r * 2.9, 0.7, r * 2.9, 0, H - 0.65, 0, { bottom: true }); for (let i = 0; i < 3; i++) { const a = 1 + i * 1.7; g.push(Math.sin(a) * r * 0.84, 0.2 + R(), Math.cos(a) * r * 0.84, a); barn(g, low ? 4 : 9, 0.9); g.pop(); g.push(Math.sin(a + 0.6) * r * 0.9, 0, Math.cos(a + 0.6) * r * 0.9); weed(g, 1.2 + R() * 1.6, 0.09); weed(g, 0.8 + R(), 0.08, '#6a8a3a'); g.pop(); } g.pop(); torch(g, 2.5, r * 0.84); }
  };
  /** Праг: рамка по арката на прохода; пътят напред е между два огъня. */
  K.door = (g, m, top) => {
    const w = m.L / 2, N = cave ? 0 : low ? 6 : 10; if (!cave) { const c = tomb ? '#ecd4a4' : '#c2d0c4', o = 0.42, D = 0.2; stone(g, c, tomb ? 'ashlar' : 'marble', 0.4); for (const s of [1, -1]) g.box(o, top(s * w * 0.98), D, s * (w + o / 2), 0, D / 2); const pt = (i, e) => { const x = -w + 2 * w * i / N; return [x * (1 + e / w), top(clamp(x, -w * 0.999, w * 0.999)) + e, 0]; }; for (let i = 0; i < N; i++) { const a = pt(i, 0), b = pt(i + 1, 0), c1 = pt(i + 1, o), d1 = pt(i, o), k = i % 2 ? 0.92 : 1.05; g.quad([a[0], a[1], D], [b[0], b[1], D], [c1[0], c1[1], D], [d1[0], d1[1], D], [k, k, k, k]); g.quad([a[0], a[1], -0.02], [b[0], b[1], -0.02], [b[0], b[1], D], [a[0], a[1], D], [0.7, 0.7, 0.7, 0.7]); g.quad([d1[0], d1[1], D], [c1[0], c1[1], D], [c1[0], c1[1], 0], [d1[0], d1[1], 0]); }
      const y = top(0) + o + 0.35; if (tomb && m.q.h > 7) { stone(g, '#ecd4a4', 'ashlar', 0.4).box(m.L + 1.7, 0.24, 0.3, 0, y - 0.18, 0.14, { bottom: true }); if (m.path) { g.push(0, y + 0.72, 0.1); shield(g, 0.6, GOLD); g.pop(); } } if (sea) { // бронзови врати, отворени към стената
        for (const s of [1, -1]) { g.push(s * (w + 0.5), 0, 0.12, 0, 0, s * -0.02); metal(g, BRONZE).box(w * 0.92, top(w * 0.9) * 0.93, 0.13, s * w * 0.46, 0, 0.05); metal(g, '#5aa088'); for (const yy of [0.5, 2, 3.4]) g.box(w * 0.8, 0.12, 0.05, s * w * 0.46, yy, 0.14); for (let i = 0; i < 3; i++) for (const yy of [1.2, 2.7]) g.lathe([[0.12, 0], [0.09, 0.05], [0.01, 0.09]], 6, s * w * (0.2 + i * 0.27), yy, 0.12); g.pop(); } g.fl = 0; for (const s of [-0.7, 0.1, 0.8]) { g.push(s * w, top(s * w * 0.9) + 0.3, 0.22); hangWeed(g, 0.8 + R() * 0.9, 0.09); g.pop(); } } }
    else { const c = '#8c7264'; for (const s of [1, -1]) { g.mat('rockface', c, 0, 0.25).rock(0.75, 1.7, 0.5, R, { x: s * (w + 0.85), y: 1.1, z: 0.1, det: low ? 0 : 1 }); } for (let i = 0; i < 5; i++) { g.push((i - 2) / 2.4 * w, top((i - 2) / 2.4 * w) + 0.5, 0.15); spike(g, 0.2 + R() * 0.12, 0.8 + R() * 0.9, false, c); g.pop(); } }
    const x = w + (sea ? w * 0.95 + 0.9 : 1.05), L = [-1, 1]; for (const s of L) if (m.path || s > 0) { g.push(s * x, 0, cave ? 0.35 : 0.02); if (m.path && m.q.kind === 'boss' && !cave) { g.push(0, 0, 0.75); brazier(g, 1.1, true); g.pop(); } else torch(g, 2.4, 0, sea && m.path ? 'torch' : undefined); g.pop(); }
    if (cave && m.path) { g.push(0, 0, -0.9); g.pop(); }
  };
  K.corridorLight = (g, r, i) => { if (cave) { if (i % 2) shroom(g, 0.8, true); else torch(g, 2.2, 0.08); } else if (sea && i % 2 === 0) { metal(g, '#6a7a60').beam([0, 2.9, 0], [0, 2.9, 0.42], 0.03, 0.03, 4).beam([0, 2.9, 0.4], [0, 2.62, 0.4], 0.015, 0.015, 3); g.lathe([[0.02, 2.62], [0.16, 2.56], [0.13, 2.54]], 6, 0, 0, 0.4); g.mat('cloth', '#ffc060', 1, 1).cyl(0.1, 0.1, 0.24, 6, 0, 2.3, 0.4); metal(g, '#6a7a60').cyl(0.14, 0.14, 0.04, 6, 0, 2.26, 0.4); g.fl = 0; lamp(g, 0, 2.42, 0.44, 'lantern'); } else torch(g, 2.4); };
  /** Цокъл, корниз и рисуван фриз по цялата стена. */
  K.trim = (g, r, hall) => { const L = r.L, h = r.q.h, c = tomb ? '#ecd4a4' : '#b8c8bc', t = tomb ? 'ashlar' : 'marble'; stone(g, c, t, 0.4).box(L, 0.16, 0.12, 0, 0.94, 0.05, { bottom: true, ao: 1 }).box(L, 0.22, 0.14, 0, 0, 0.06); g.box(L, 0.26, 0.26, 0, h - 0.24, 0.1, { bottom: true, ao: 0.85 }).box(L, 0.14, 0.16, 0, h - 0.38, 0.05, { bottom: true, ao: 0.85 });
    const y = Math.min(h - 1.55, 3.55), H = hall ? 0.95 : 0.5; if (tomb) { A(g, hall ? 'meander' : 'ova', -L / 2, L / 2, y, y + H, 0.016, 0.8, L / (H * (hall ? 8 : 16))); if (hall && h > 9) A(g, 'ova', -L / 2, L / 2, h - 1.05, h - 0.5, 0.016, 0.9, L / (0.55 * 16)); } else if (hall) A(g, 'waves', -L / 2, L / 2, y, y + 0.6, 0.016, 0.8, L / (0.6 * 16)); };
  K.niche = (g, i, q) => { const w = 0.65, y0 = 1, y1 = 2.6, D = 0.75, c = tomb ? '#c89a68' : '#7a9488'; stone(g, c, tomb ? 'plaster' : 'marble', 0.4); g.quad([-w, y0, -D], [w, y0, -D], [w, y1, -D], [-w, y1, -D], [0.62, 0.62, 0.42, 0.42]).quad([-w, y0, 0], [-w, y0, -D], [-w, y1, -D], [-w, y1, 0], [0.9, 0.55, 0.45, 0.8]).quad([w, y0, -D], [w, y0, 0], [w, y1, 0], [w, y1, -D], [0.55, 0.9, 0.8, 0.45]).quad([-w, y0, 0], [w, y0, 0], [w, y0, -D], [-w, y0, -D], [1, 1, 0.6, 0.6]).quad([-w, y1, -D], [w, y1, -D], [w, y1, 0], [-w, y1, 0], [0.4, 0.4, 0.7, 0.7]);
    stone(g, tomb ? '#f0dab0' : '#c2d0c4', tomb ? 'ashlar' : 'marble', 0.4); for (const s of [1, -1]) g.box(0.17, y1 - y0, 0.13, s * (w + 0.08), y0, 0.05); g.box(w * 2 + 0.6, 0.17, 0.2, 0, y1, 0.08, { bottom: true }); g.tri([-w - 0.3, y1 + 0.17, 0.12], [w + 0.3, y1 + 0.17, 0.12], [0, y1 + 0.62, 0.12]).quad([w + 0.3, y1 + 0.17, 0.12], [w + 0.3, y1 + 0.17, 0], [0, y1 + 0.62, 0], [0, y1 + 0.62, 0.12]).quad([0, y1 + 0.62, 0.12], [0, y1 + 0.62, 0], [-w - 0.3, y1 + 0.17, 0], [-w - 0.3, y1 + 0.17, 0.12]);
    const k = (i >> 1) % 3; g.push(0, y0, -0.34); if (tomb) { if (k === 1) { g.push(0, 0.72, -0.16); shield(g, 0.52, R() < 0.5 ? GOLD : '#b8783c'); g.pop(); } else urn(g, 1.05, k ? '#c4683c' : '#2e2420', q.id === 'bos2'); } else if (k === 0) { urn(g, 1, '#b87a50'); g.push(0.35, 0, 0.2); shell(g, 1); g.pop(); } else if (k === 1) { coral(g, 1, '#e0705a'); shell(g, 1.1); } else { stone(g, '#ff9c40', 'plaster', 1); g.mat('cloth', '#ffb858', 0.9, 1).cyl(0.13, 0.13, 0.34, 7, 0, 0.1, 0); metal(g, BRONZE).cyl(0.19, 0.19, 0.08, 7, 0, 0, 0).lathe([[0.2, 0.44], [0.05, 0.62], [0.01, 0.64]], 7); g.fl = 0; lamp(g, 0, 0.35, 0.5, 'lantern', 0.8); } g.pop(); };
  K.bay = (g, i, r, N) => { const end = i === 0 || i === N - 1, sp = (r.L - 1.2) / N; if (r.q.h >= 10 && i + 2 < N && !end) { g.push(sp, 0, 0); if (!P2(r)) K.arch(g, sp - 0.42, r.q.h - 0.75 - sp * 0.95, tomb ? '#f4e0b4' : '#b4c6bc', tomb ? 'plaster' : 'marble'); g.pop(); } if (tomb) { if (!end || N < 3) { g.push(0, 0, 0.02); lady(g, Math.min(3.35, r.q.h - 2), r.q.id === 'bos2' && i % 4 === 0); g.pop(); } else { stone(g, '#ecd4a4', 'ashlar', 0.4).box(0.9, 0.35, 0.36, 0, 0, 0.1); g.cyl(0.34, 0.3, r.q.h - 0.8, n(10), 0, 0.35, 0.05, { a0: -PI / 2, a1: PI / 2, cap: false }); g.cyl(0.3, 0.46, 0.35, n(10), 0, r.q.h - 0.72, 0.05, { a0: -PI / 2, a1: PI / 2 }); } if (N > 8 && i === (N >> 1) && !end) return; }
    else { stone(g, '#b4c6bc', 'marble', 0.4).box(1.0, 0.4, 0.4, 0, 0, 0.1).box(0.74, r.q.h - 0.7, 0.24, 0, 0.4, 0.06).box(1, 0.3, 0.4, 0, r.q.h - 0.66, 0.1, { bottom: true }); g.push(0, 0.5, 0.2); barn(g, low ? 4 : 8, 0.7); g.pop(); g.push(0.62, 0, 0.3); weed(g, 1.6 + R() * 1.6, 0.11); weed(g, 1 + R(), 0.09, '#5a8a3a'); weed(g, 1.2 + R(), 0.1, '#3a7a5a'); g.pop(); if (i % 4 === 2) torch(g, 2.6, 0.2); if (R() < 0.6) { g.push(-0.7, r.q.h - 0.3, 0.2); hangWeed(g, 1 + R() * 1.6, 0.12); g.pop(); } } };
  K.arch = (g, w, y, c, t) => { const N = low ? 6 : 10; stone(g, c, t, 0.4); for (let i = 0; i < N; i++) { const a = i / N * PI, b = (i + 1) / N * PI, p = (q, e, z) => [Math.cos(q) * (w + e), y + Math.sin(q) * (w + e) * 0.86, z], k = i % 2 ? 0.9 : 1.05; g.quad(p(b, 0, 0.16), p(a, 0, 0.16), p(a, 0.36, 0.16), p(b, 0.36, 0.16), [k, k, k, k]).quad(p(b, 0, 0), p(a, 0, 0), p(a, 0, 0.16), p(b, 0, 0.16), [0.6, 0.6, 0.6, 0.6]).quad(p(b, 0.36, 0.16), p(a, 0.36, 0.16), p(a, 0.36, 0), p(b, 0.36, 0)); } };
  /** Светещи нишки като в истинска пещера: висят от издатините. */
  K.glow = (g, k) => { for (let i = 0; i < k; i++) { const x = (R() - 0.5) * 2.2, h = 0.5 + R() * 1.6; g.mat('plaster', '#3cf0d0', 0.5, 1).beam([x, 0.1, (R() - 0.3) * 0.4], [x, -h, (R() - 0.3) * 0.4], 0.012, 0.03, 3); } lamp(g, 0, -0.5, 0.6, 'shroom', 0.9); };
  K.caveWall = (g, r, onWall) => { for (let i = 0, n = r.q.h > 8 ? Math.floor(r.L / 4.5) : 0; i < n; i++) onWall(g, r, ((i + 0.3 + R() * 0.4) / n - 0.5) * r.L, (o) => { const y = 3.8 + R() * (r.q.h * 0.55 - 3.4), s = 0.9 + R() * 1.2; o.mat('rockface', '#8a7068', 0, 0.22).rock(s * 1.4, s * 0.75, s * 1.35, R, { y, z: -1.0, det: low ? 0 : 1 }).rock(s * 0.8, s * 1.1, s, R, { y: y - s * 0.7, x: s * 0.3, z: -1.25, det: 0 }); if (R() < 0.55) { o.push(0, y - s * 0.3, s * 0.3); K.glow(o, low ? 5 : 11); o.pop(); } else if (R() < 0.5) { o.push(0, y + s * 0.45, 0.05); crystal(o, 1.1); o.pop(); } }); const N = Math.max(1, Math.floor(r.L / 2.1)); for (let i = 0; i < N; i++) { const s = ((i + 0.5 + (R() - 0.5) * 0.5) / N - 0.5) * r.L, mid = Math.abs(s) < Math.min(4, r.L / 2 - 1.5) + 0.3 && r.L >= 9, k = R(); onWall(g, r, s, (o) => { if (mid) { if (k < 0.3) { o.mat('rockface', '#8c7264', 0, 0.3).rock(0.5 + k, 0.35 + k * 0.6, 0.4, R, { z: 0, det: 0 }); } else if (k > 0.86) torch(o, 2.5, 0.05); return; } if (k < 0.24) shroom(o, 0.9 + R() * 0.7, true); else if (k < 0.5) { spike(o, 0.32 + R() * 0.2, 1.2 + R() * 1.8, true, '#a08470'); o.push(0.5, 0, 0.15); spike(o, 0.2, 0.6 + R() * 0.6, true, '#947868'); o.pop(); } else if (k < 0.8) o.mat('rockface', '#8a7064', 0, 0.3).rock(0.6 + R() * 0.6, 0.6 + R() * 1.1, 0.45, R, { z: 0, y: 0.1, det: low ? 0 : 1 }); else if (k < 0.88) crystal(o, 0.9); else bones(o); }); } };
  K.corner = (g, i, q) => { if (tomb) { if (q.id === 'bos2') { heap(g, 1.5, 0.95); lamp(g, 0, 1.6, 0.3, 'gold'); } else if (i % 2 === 0) brazier(g); else { g.push(0, 0, -0.1, PI / 4 * (R() < 0.5 ? 1 : -1)); if (i === 1 && q.w > 15) sarco(g); else { urn(g, 1.15, '#c4683c'); g.push(0.6, 0, -0.1); urn(g, 0.8, '#2e2420'); g.pop(); } g.pop(); } }
    else if (cave) { if (i % 2) { for (let k = 0; k < 9; k++) { const a = k / 9 * TAU; g.mat('rockface', '#6a5850', 0, 0.4).rock(0.2, 0.17, 0.18, R, { x: Math.sin(a) * 0.62, z: Math.cos(a) * 0.62, y: 0.06, det: 0 }); } g.mat('rockface', '#ff5a18', 0.9, 0.9).cyl(0.55, 0.4, 0.1, 9, 0, 0, 0); lamp(g, 0, 0.12, 0, 'ember'); g.push(0.35, 0, 0.1); lamp(g, 0, 0.1, 0, 'ember', 0.2); g.pop(); } else { spike(g, 0.6, 3 + R() * 2, true, '#a08470'); g.push(0.8, 0, 0); spike(g, 0.35, 1.7, true, '#947868'); g.pop(); g.push(-0.7, 0, 0.3); shroom(g, 1.3, true); g.pop(); } }
    else if (i % 2 === 0) { brazier(g, 1.15); g.push(0.8, 0, -0.2); weed(g, 2, 0.12); g.pop(); } else { g.push(0, 0, -0.35, 0.15, -0.16, 0.12); if (q.w > 20) anchor(g, 1.05); else { urn(g, 1.2, '#b87a50'); } g.pop(); g.push(0.7, 0, 0.1); shell(g, 1.6); coral(g, 0.9, '#c85a70'); g.pop(); } };
  K.room = (g, q, { ceil, shafts, free, inHole }) => {
    if (cave) { const N = Math.round(q.w * q.d / (low ? 30 : 17)); for (let i = 0; i < N; i++) { const x = q.x + (R() - 0.5) * (q.w - 2), z = q.z + (R() - 0.5) * (q.d - 2), k = R(); if (inHole(x, z) && q.id === 'bos2') continue; g.push(x, ceil(x, z) + 0.15, z); spike(g, 0.2 + k * 0.34, 0.8 + k * k * 3.4, false, k < 0.5 ? '#8a7068' : '#76606a'); g.pop(); } }
    if (cave && q.id === 'bos2') { // златното гнездо на змеицата до задната стена
      g.push(q.x - 11, 0, q.z - q.d / 2 + 1.5); for (let i = 0; i < (low ? 24 : 54); i++) { const a = i * 2.4, r = 2.1 + R() * 0.5, y = R() * 0.75; g.mat('logs', '#7a5a42', 0, 0.6).beam([Math.sin(a) * r, y * 0.8, Math.cos(a) * r * 0.8], [Math.sin(a + 0.8) * r, y + (R() - 0.3) * 0.5, Math.cos(a + 0.8) * r * 0.8], 0.09, 0.05, 4); } heap(g, 1.9, 0.6); for (const [x, z, s] of [[0, 0.1, 1], [-0.8, 0.5, 0.85], [0.75, 0.45, 0.9]]) { g.mat('rockface', '#e0603a', 0.3, 1).lathe([[0.05, 0], [0.3, 0.12], [0.38, 0.36], [0.28, 0.72], [0.1, 0.92], [0.01, 0.95]].map(([r, y]) => [r * s, y * s]), n(12), x, 0.42, z); } lamp(g, 0, 1.4, 0.9, 'gold', 1.3); g.pop(); g.push(q.x + 10, 0, q.z - q.d / 2 + 1); bones(g); crystal(g, 1.9); g.pop(); }
    if (tomb && q.id === 'bos2') { const z = q.z - q.d / 2; g.push(q.x, 0, z); stone(g, '#ecd4a4', 'ashlar', 0.4).box(8.6, 0.35, 0.5, 0, 4.1, 0.2, { bottom: true }); A(g, 'king', -3.3, 3.3, 4.9, 11.5, 0.05, 1.25); metal(g); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; g.push(Math.cos(a) * 3.45, 8.2 + Math.sin(a) * 3.45, 0.08); g.lathe([[0.2, -0.1], [0.24, 0], [0.12, 0.1], [0.01, 0.12]], 6); g.pop(); } g.fl = 0; for (const s of [1, -1]) { g.push(s * 4, 0, 0.35); lady(g, 5.2, true); g.pop(); g.push(s * 6.3, 0, 0.9); heap(g, 1.8, 1.2); g.pop(); g.push(s * 2.6, 0, 0.7); brazier(g, 1.2); g.pop(); } // царският трон в нишата зад портала
      g.push(0, 0, 0.55); metal(g).box(1.7, 0.55, 0.9, 0, 0, 0).box(1.7, 2.6, 0.2, 0, 0.55, -0.4, { t: 0.72 }); for (const s of [1, -1]) g.box(0.22, 0.6, 0.9, s * 0.74, 0.55, 0).lathe([[0.16, 0], [0.18, 0.12], [0.06, 0.26], [0.01, 0.28]], 8, s * 0.74, 1.15, 0.36); stone(g, '#8a2c24', 'cloth', 0.6).box(1.24, 0.12, 0.8, 0, 0.55, 0.04); g.pop(); g.pop(); }
    if (tomb && q.id === 'bos1') { for (const s of [1, -1]) { g.push(q.x + s * 3.4, 0, q.z - q.d / 2 + 0.75); sarco(g); g.pop(); } }
    if (sea) { const N = q.kind === 'boss' ? [[0, 0], [-0.3, -0.28], [0.3, 0.28], [0.3, -0.3], [-0.3, 0.3]] : q.w > 40 ? [[0.12, -0.1], [-0.25, 0.27], [-0.32, -0.28], [0.34, 0.26]] : [[0.12, -0.1], [-0.25, 0.27]]; for (const [a, b] of N) { const x = q.x + a * q.w, z = q.z + b * q.d; if (!free(x, z, 0.6)) continue; const y = ceil(x, z), r = q.kind === 'boss' && !a ? 1.7 : 0.75; g.push(x, y - 0.05, z); g.mat('cloth', '#90fff0', 1, 0.5); const c = g.vert(0, 0, 0, 0, -1, 0, 0, 0), M = 11; for (let i = 0; i < M; i++) { const t = i / M * TAU, e = r * (0.65 + R() * 0.6); g.vert(Math.sin(t) * e, 0.02, Math.cos(t) * e, 0, -1, 0, 0.1, 0.1); } for (let i = 0; i < M; i++) g.i.push(c, c + 1 + (i + 1) % M, c + 1 + i); g.pop(); g.push(x, 0, z); lamp(g, 0, y - 1.2, 0, 'sky', r > 1 ? 1.5 : 0.8); g.pop(); shafts.push([x, z, y, r, r * 2.1 + 0.4, [0.04, 0.19, 0.20]]); }
      if (q.id === 'bos2') { g.push(q.x, 0, q.z - q.d / 2); A(g, 'sea', -3, 3, 4.6, 10.6, 0.05, 1.1); for (const s of [1, -1]) { g.push(s * 11, 0, 0.35); ribs(g, 8); g.pop(); g.push(s * 4.4, 0, 0.9); coral(g, 2.2, s > 0 ? '#e0705a' : '#c85a90'); shell(g, 2.6); g.pop(); } g.pop(); } if (q.id === 'dvor' || q.id === 'bos1') { const s = q.id === 'dvor' ? 3.2 : 2.6, z = q.z + (q.id === 'dvor' ? 0 : 6), f = (u, v) => [q.x + u * s, 0.022, z - v * s]; artQuad('sea', f(-1, -1), f(1, -1), f(1, 1), f(-1, 1), 0.75); } }
    if (tomb && q.kind === 'boss' && q.id === 'bos1') { const s = 3, f = (u, v) => [q.x + u * s, 0.022, q.z + 5 - v * s]; artQuad('king', f(-1, -1), f(1, -1), f(1, 1), f(-1, 1), 0.6); }
  };
  K.portal = (g) => { g.push(0, 0, -0.12); if (cave) { for (const s of [1, -1]) { g.mat('rockface', '#8a7064', 0, 0.28); g.pillar(0.42, 3.1, R, { n: 7, m: 5, x: s * 1.75, y: -0.1, wob: 0.3 }); } g.mat('rockface', '#8a7064', 0, 0.28).rock(1.9, 0.55, 0.5, R, { y: 3.3, det: low ? 0 : 1 }); } else { const c = tomb ? '#f0dab0' : '#c2d0c4', t = tomb ? 'ashlar' : 'marble'; stone(g, c, t, 0.4); const N = low ? 7 : 11; for (const s of [1, -1]) g.box(0.42, 1.9, 0.5, s * 1.66, 0, 0); for (let i = 0; i < N; i++) { const a = (i + 0.5) / N * PI; g.push(Math.cos(a) * 1.66, 1.9 + Math.sin(a) * 1.66, 0, 0, 0, a - PI / 2); (i === N >> 1 ? metal(g) : stone(g, c, t, 0.4)).box(1.72 * PI / N * 1.08, 0.42, i === N >> 1 ? 0.6 : 0.5, 0, -0.21, 0, { bottom: true, ao: 0.95 }); g.pop(); } } g.fl = 0; g.pop(); };
  return K;
}

// ------------------------------------------------------------------ огън, ореоли, прашинки, лъчи, портали: по едно рисуване
const QUAD = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
function flames(lights, th, low, motes = low ? 30 : 90) {
  const P = [], K = [], C = [], R = rng(7), put = (l, s, k, c) => { P.push(l[0], l[1], l[2], s); K.push(k, R()); C.push(...c); };
  for (const l of lights) { if (l.h) put([l.x, l.y + l.f * 0.45, l.z], l.h * (0.7 + 0.3 * l.k), 1, l.c.map((v) => v * (l.f ? 0.34 : 0.22))); } for (const l of lights) if (l.f && l.k > 0.1) for (let i = 0; i < 2; i++) put([l.x, l.y, l.z], l.f * (i ? 0.8 : 1), 0, l.c); for (let i = 0; i < motes; i++) put([R() * 26, R() * 9, R() * 26], 0.025 + R() * 0.03, 2, th.mote);
  const g = QUAD(), A = (n, a, s) => g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(a), s)); A('iP', P, 4); A('iK', K, 2); A('iC', C, 3); g.instanceCount = K.length / 2; return g;
}
const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const PRE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const fireMat = (noiseTex, D) => new THREE.ShaderMaterial({ ...PRE, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uNoise: { value: noiseTex }, uDF: D.uDF, uFade: D.uFade, uMot: { value: 1 } },
  vertexShader: /* glsl */`attribute vec4 iP; attribute vec2 iK; attribute vec3 iC; uniform float uTime, uMot; varying vec2 vU; varying vec3 vC; varying float vK, vH, vD;
void main(){ vec3 o = modelMatrix[3].xyz, cam = cameraPosition - o, p = iP.xyz; float h = iK.y, s = iP.w; vK = iK.x; vC = iC; vH = h; vec2 q = position.xy; vec3 w;
  if (vK > 1.5) { vec3 B = vec3(26.0, 9.0, 26.0); p += vec3(sin(uTime * 0.31 + h * 40.0) * 0.8 + uTime * 0.12, uTime * (0.10 + h * 0.18), cos(uTime * 0.27 + h * 70.0) * 0.8); p = cam + mod(p - cam, B) - B * 0.5; vC *= uMot * (0.55 + 0.45 * sin(uTime * 1.7 + h * 90.0)); }
  vec3 to = cam - p; vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), to));
  if (vK < 0.5) { float f = 0.88 + 0.18 * sin(uTime * 11.0 + h * 60.0) + 0.09 * sin(uTime * 23.0 + h * 31.0), l = sin(uTime * 7.0 + h * 44.0) * 0.16 * q.y; w = p + r * ((q.x + l) * s * 1.15) + vec3(0.0, (q.y - 0.07) * s * 1.75 * f, 0.0); }
  else { vec3 u = normalize(cross(to, r)); if (vK < 1.5) { p += normalize(to) * 0.45; vC *= 0.93 + 0.07 * sin(uTime * 9.0 + h * 50.0); } w = p + (r * q.x + u * (q.y - 0.5)) * s * 2.0; }
  vU = vec2(q.x + 0.5, q.y); vD = length(to); gl_Position = projectionMatrix * viewMatrix * vec4(w + o, 1.0); }`,
  fragmentShader: /* glsl */`uniform sampler2D uNoise; uniform float uTime, uFade; uniform vec4 uDF; varying vec2 vU; varying vec3 vC; varying float vK, vH, vD;
void main(){ float fg = exp(-pow(vD * uDF.w, 1.4)) * uFade;
  if (vK > 0.5) { float d = length(vU - 0.5) * 2.0, a = vK > 1.5 ? smoothstep(1.0, 0.1, d) * smoothstep(0.6, 2.0, vD) * smoothstep(13.0, 9.0, vD) : pow(max(1.0 - d, 0.0), 2.4) * smoothstep(0.7, 3.5, vD); gl_FragColor = vec4(vC * a * fg, 0.0); }
  else { vec2 q = vU; float t = uTime * 0.9 + vH * 7.0; vec2 n = texture2D(uNoise, vec2(q.x * 0.22 + vH, q.y * 0.20 - t * 0.42)).rg - 0.5; float n2 = texture2D(uNoise, vec2(q.x * 0.55 - vH, q.y * 0.42 - t * 0.8)).g - 0.5;
    float x = (q.x - 0.5 + (n.x * 0.55 + n2 * 0.22) * q.y) * 2.0, y = q.y, w = 0.62 * pow(max(1.0 - y, 0.0), 0.62) * smoothstep(-0.12, 0.2, y), d = 1.0 - abs(x) / max(w, 0.001), b = d + (n.y * 0.9 + n2 * 0.5) * (0.35 + y) - y * 0.28, a = smoothstep(0.02, 0.5, b) * smoothstep(1.0, 0.72, y); if (a < 0.01) discard;
    float heat = clamp(b * 1.15 - y * 0.35, 0.0, 1.0); vec3 c = mix(vC * vC * 0.9, vC, smoothstep(0.05, 0.45, heat)); c = mix(c, vC * 0.45 + vec3(0.66, 0.42, 0.14) * (vC.r > vC.g ? 1.0 : 0.8), smoothstep(0.45, 1.0, heat)); a *= 0.84 * fg; gl_FragColor = vec4(c * (0.85 + heat * 0.55) * a, a); }${TAIL}}` });
function shaftGeo(L) { const p = [], n = [], c = [], h = [], ix = [], N = 14; for (const [x, z, y, r1, r0, col] of L) { const b = p.length / 3; for (let i = 0; i <= N; i++) { const a = i / N * TAU, s = Math.sin(a), k = Math.cos(a); for (const [r, Y, v] of [[r0, 0.05, 0], [r1, y, 1]]) { p.push(x + s * r, Y, z + k * r); n.push(s, 0, k); c.push(...col); h.push(v); } } for (let i = 0; i < N; i++) { const q = b + i * 2; ix.push(q, q + 2, q + 3, q, q + 3, q + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(h, 1)); g.setIndex(ix); return g; }
const shaftMat = (noiseTex, D) => new THREE.ShaderMaterial({ ...PRE, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uNoise: { value: noiseTex }, uDF: D.uDF, uFade: D.uFade },
  vertexShader: 'attribute vec3 aC; attribute float aH; varying vec3 vC, vN, vW, vP; varying float vH; void main(){ vC = aC; vH = aH; vN = normal; vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uFade; uniform vec4 uDF; varying vec3 vC, vN, vW, vP; varying float vH;
void main(){ vec3 v = cameraPosition - vW; float d = length(v), e = abs(dot(normalize(vN.xz), normalize(v.xz + 1e-4))); float n = texture2D(uNoise, vec2(atan(vN.x, vN.z) * 0.32 + uTime * 0.004, vP.y * 0.006 - uTime * 0.006)).r; float a = pow(e, 2.2) * mix(0.35, 1.0, vH) * smoothstep(0.0, 0.12, vH) * smoothstep(0.32, 0.7, n) * smoothstep(1.0, 5.0, d) * exp(-pow(d * uDF.w, 1.4)); gl_FragColor = vec4(vC * a * uFade, 0.0);${TAIL}}` });

/** Плоскост на портала: арка с вихър и меко сияние наоколо. */
function portalGeo(w = 5.4, h = 5.6) { const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2 - 0.35, 0); return g; }
const portalMat = (noiseTex, col, D, out) => new THREE.ShaderMaterial({ ...PRE, side: THREE.DoubleSide, uniforms: { ...U, uNoise: { value: noiseTex }, uCol: { value: new THREE.Color(...col) }, uDF: D.uDF, uFade: out ? { value: 1 } : D.uFade }, defines: out ? { SURFACE: 1 } : {},
  vertexShader: 'varying vec3 vP, vV, vW; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vV = transpose(mat3(modelMatrix)) * (w.xyz - cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: /* glsl */`precision highp float; uniform sampler2D uNoise; uniform vec3 uCol; uniform vec4 uDF; uniform float uFade; varying vec3 vP, vV, vW; ${ATMO_GLSL}
float arch(vec2 p){ return p.y < 1.9 ? abs(p.x) - 1.46 : length(p - vec2(0.0, 1.9)) - 1.46; }
void main(){ float dist = length(vV); vec3 v = vV / dist; float s = arch(vP.xy), t = uTime; vec3 c = vec3(0.0); float a = 0.0, vz = max(abs(v.z), 0.3);
  if (s < 0.05) { for (int i = 0; i < 4; i++) { float z = float(i) * 0.55, k = 1.0 - float(i) * 0.2; vec2 p = vP.xy - vec2(0.0, 1.62) + v.xy / vz * z; float r = length(p), an = atan(p.y, p.x); // четири слоя в дълбочина: вътре има проход, не картинка
      float w = an + 2.6 / (r + 0.35) + t * (0.35 + 0.12 * float(i)); vec2 u = vec2(cos(w), sin(w)) * (0.05 + r * 0.055) + vec2(t * 0.006, float(i) * 0.31); float n = texture2D(uNoise, u).r * 0.65 + texture2D(uNoise, u * 2.7 + 0.3).g * 0.45;
      float m = smoothstep(0.52, 0.86, n + 0.14 * smoothstep(0.1, 1.5, r)); c += uCol * m * k * mix(0.12, 1.0, smoothstep(0.0, 1.35, r)) * 0.26; c += (uCol * 0.8 + 0.2) * smoothstep(0.78, 1.0, n) * k * 0.22; }
    c += uCol * 0.05; c += (uCol + 0.1) * smoothstep(-0.32, 0.02, s) * (0.55 + 0.15 * sin(t * 2.0 + vP.y * 3.0)); a = smoothstep(0.05, -0.03, s); c *= smoothstep(0.05, -0.03, s); }
  float g = exp(-max(s, 0.0) * 2.1) * smoothstep(2.65, 1.6, abs(vP.x)) * smoothstep(5.2, 3.9, vP.y) * step(-0.05, s); c += uCol * g * 0.36 * smoothstep(-0.35, 0.4, vP.y);
  #ifdef SURFACE
    c *= mix(0.95, 0.75, uNight); float q = exp(-pow(dist * uFog.x, uFog.y)); c *= q; a *= q;
  #else
    float q = exp(-pow(dist * uDF.w, 1.4)); c *= q;
  #endif
  c = pow(c, vec3(1.25)) * 0.8; gl_FragColor = vec4(c * uFade, a * uFade);${TAIL}}` });

// ------------------------------------------------------------------ материалът на залите: изпечен огън + няколко близки огъня на точка
const GAIN = [[1.15, 1.18, 1.26], [1, 1, 1], [0.92, 0.88, 0.9], [1.85, 1.85, 1.9], [1.62, 1.54, 1.44], [1, 1, 1], [1.1, 1.1, 1.1], [1, 1, 1], [1.12, 1.16, 1.25], [1.15, 1.2, 1.24], [2.0, 2.0, 2.05], [1, 1, 1], [1.42, 1.44, 1.46], [1.1, 1.1, 1.1], [1.5, 1.42, 1.36], [1, 1, 1]]; // като в hd-mats.js
function hallMat(T, noiseTex, D, theme, quality, art) {
  const lo = quality === 'low', hd = isHigh(quality), m = new THREE.MeshLambertMaterial({ color: 0xffffff }); m.fog = false; m.defines = { LAMPS: D.n, ...(lo ? { LOWQ: 1 } : {}), ...(hd ? { HD: 1 } : {}), ...(theme === 'sunken' ? { SEA: 1 } : {}), ...(art ? { ART: 1 } : {}) };
  const amb = TH[theme].amb;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime, uB: { value: T.build }, uBN: { value: T.buildN }, uNoise: { value: noiseTex }, uArt: { value: artAtlas() }, uLP: D.uLP, uLC: D.uLC, uDF: D.uDF, uFade: D.uFade, uAmbD: { value: new THREE.Vector3(...amb) } }); if (hd) { const h = T.hd.uniforms.build; s.uniforms.uHC = h.c; s.uniforms.uHM = h.m; s.uniforms.uHas = h.has; }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aCol, aLay, aLit; uniform float uTime; varying vec3 vC, vO, vNO, vWPos; varying vec2 vT; varying vec4 vL, vLit;`)
      .replace('#include <begin_vertex>', `vec3 transformed = position; vC = aCol.rgb * aCol.rgb * 2.0; vT = uv; vL = vec4(aLay.x, aLay.y / 255.0, aLay.z, aLay.w / 200.0); vO = position; vNO = normal;
      float fk = 0.90 + 0.10 * sin(uTime * 7.3 + position.x * 0.21 + position.z * 0.17) * sin(uTime * 4.1 + position.z * 0.13 - position.x * 0.09) + 0.05 * sin(uTime * 17.0 + position.x * 0.4); vLit = vec4(aLit.rgb * aLit.rgb * 5.0 * fk, aLit.a);
      if (aLay.z > 0.5 && aLay.z < 1.5) { transformed.x += sin(uTime * 0.9 + position.z * 1.3 + uv.y * 2.4) * 0.17 * uv.y; transformed.z += cos(uTime * 0.7 + position.x * 1.1 + uv.y * 2.0) * 0.14 * uv.y; }`)
      .replace('#include <fog_vertex>', 'vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      precision highp sampler2DArray; uniform sampler2DArray uB, uBN; uniform sampler2D uNoise, uArt; uniform vec4 uLP[LAMPS]; uniform vec3 uLC[LAMPS]; uniform vec4 uDF; uniform vec3 uAmbD; uniform float uTime, uFade; varying vec3 vC, vO, vNO, vWPos; varying vec2 vT; varying vec4 vL, vLit;
      const vec3 GN[16] = vec3[16](${GAIN.map((v) => `vec3(${v.map((x) => x.toFixed(2))})`).join(', ')});
      #ifdef HD
        uniform sampler2DArray uHC, uHM; uniform float uHas[28];
      #endif
      struct Su { vec3 c; vec2 n; float h; };
      Su rd(int l, vec2 u, vec2 a, vec2 b){ Su s = Su(vec3(0.0), vec2(0.0), 0.5); float k = 0.0;
        #ifdef HD
          k = uHas[l]; if (k > 0.0) { vec4 C = textureGrad(uHC, vec3(u, float(l)), a, b), M = textureGrad(uHM, vec3(u, float(l)), a, b); s.c = C.rgb * GN[l] * k; s.n = (M.rg * 2.0 - 1.0) * 1.5 * k; s.h = mix(0.5, M.a, k); }
          if (k < 1.0)
        #endif
        { vec3 q = textureGrad(uB, vec3(u, float(l)), a, b).rgb; s.c += q * (1.0 - k); s.h = mix(clamp(dot(q, vec3(0.8)), 0.0, 1.0), s.h, k);
        #ifndef LOWQ
          s.n += (textureGrad(uBN, vec3(u, float(l)), a, b).rg * 2.0 - 1.0) * (1.0 - k);
        #endif
        } return s; }`)
      .replace('#include <map_fragment>', /* glsl */`vec3 Ng = normalize(vNO), V = cameraPosition - vWPos; float bd = length(V); V /= bd; vec3 N = Ng; float fl = floor(vL.z + 0.5), wet = 0.0; int lay = int(vL.x + 0.5); Su S;
      #ifdef ART
        vec4 aT = texture2D(uArt, vT); float wear = texture2D(uNoise, vO.xz * 0.11 + vO.y * vec2(0.13, 0.09)).a; if (aT.a * (0.75 + wear * 0.5) < 0.42) discard; S = Su(aT.rgb / max(aT.a, 0.5) * (0.62 + 0.5 * wear), vec2(0.0), 0.5); fl = 0.0;
      #else
      vec2 dx = dFdx(vT), dy = dFdy(vT); vec3 q3 = vO * vL.w, qx = dFdx(q3), qy = dFdy(q3);
      if (lay == 10) { vec3 w = pow(abs(Ng), vec3(4.0)); w /= w.x + w.y + w.z; S = Su(vec3(0.0), vec2(0.0), 0.0); vec3 gn = vec3(0.0);
        #ifdef LOWQ
          if (w.y > max(w.x, w.z)) S = rd(lay, q3.xz, qx.xz, qy.xz); else if (w.x > w.z) S = rd(lay, q3.zy, qx.zy, qy.zy); else S = rd(lay, q3.xy, qx.xy, qy.xy);
        #else
          for (int i = 0; i < 3; i++) { float k = i == 0 ? w.x : i == 1 ? w.y : w.z; if (k > 0.08) { vec2 ua = i == 0 ? q3.zy : i == 1 ? q3.xz : q3.xy, ub = i == 0 ? qx.zy : i == 1 ? qx.xz : qx.xy, uc = i == 0 ? qy.zy : i == 1 ? qy.xz : qy.xy; Su p = rd(lay, ua, ub, uc); S.c += p.c * k; S.h += p.h * k; gn += (i == 0 ? vec3(0.0, p.n.y, p.n.x) : i == 1 ? vec3(p.n.x, 0.0, p.n.y) : vec3(p.n, 0.0)) * k; } }
          N = normalize(Ng + gn * 1.15);
        #endif
      } else { S = rd(lay, vT, dx, dy);
        #ifndef LOWQ
          vec3 e1 = dFdx(vWPos), e2 = dFdy(vWPos); float det = dx.x * dy.y - dx.y * dy.x; if (abs(det) > 1e-12) { vec3 tg = (e1 * dy.y - e2 * dx.y) * sign(det), bt = (e2 * dx.x - e1 * dy.x) * sign(det); tg *= inversesqrt(max(dot(tg, tg), 1e-24)); bt *= inversesqrt(max(dot(bt, bt), 1e-24)); N = normalize(Ng + (tg * S.n.x + bt * S.n.y) * (fl == 3.0 ? 0.35 : 1.0)); }
        #endif
      }
      if (lay == 9) S.c = mix(vec3(0.66, 0.64, 0.59), S.c * 1.2, 0.5); else S.c *= 0.8 + 0.4 * S.h; // фугите са по-тъмни
      if (fl == 1.0) { S.c = vec3(0.55); }
      #endif
      vec3 alb = S.c * vC; float big = texture2D(uNoise, (vO.xz + vO.yy * 0.7) * 0.031).r; alb *= 0.72 + 0.56 * big;
      #ifdef SEA
        if (fl == 2.0) { wet = smoothstep(0.56, 0.64, texture2D(uNoise, vO.xz * 0.023 + 0.4).g + (0.5 - S.h) * 0.16); float damp = 0.25 + 0.75 * wet; alb *= mix(1.0, 0.42, damp); vec2 rp = texture2D(uNoise, vO.xz * 0.21 + uTime * vec2(0.021, 0.013)).rg + texture2D(uNoise, vO.zx * 0.17 - uTime * vec2(0.017, 0.024)).rg - 1.0; N = normalize(mix(N, vec3(rp.x * 0.24, 1.0, rp.y * 0.24), wet)); }
      #endif
      diffuseColor.rgb = alb;`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);').replace('#include <normal_fragment_maps>', '').replace('#include <emissivemap_fragment>', '')
      .replace('#include <lights_fragment_begin>', /* glsl */`float sh = 1.0;
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        if (receiveShadow) {
        #if NUM_DIR_LIGHT_SHADOWS > 1
          sh = cascadeShadow();
        #else
          sh = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
        #endif
        }
      #endif
      sh = mix(1.0, sh, 0.62 * smoothstep(0.2, 0.8, Ng.y));
      float ao = vLit.a * vLit.a; vec3 li = uAmbD * ao * (0.86 + 0.24 * N.y) , sp = vec3(0.0), bk = vLit.rgb, dN = N - Ng; float metal = fl == 3.0 ? 1.0 : 0.0, shine = metal > 0.5 ? 1.0 : lay == 9 ? 0.35 : 0.10 + 0.9 * wet, pw = metal > 0.5 ? 26.0 : mix(14.0, 90.0, wet); vec3 kd = vec3(0.0);
      for (int i = 0; i < LAMPS; i++) { vec3 L = uLP[i].xyz - vWPos; float l2 = dot(L, L), w = max(1.0 - l2 / (uLP[i].w * uLP[i].w), 0.0); if (w <= 0.0) continue; float l = sqrt(l2); L /= l; vec3 c = uLC[i] * w * w / (0.7 + l2 * 0.16); kd += L * w; li += c * max(dot(N, L) * 0.85 + 0.15, 0.0) * max(sign(dot(Ng, L) + 0.25), 0.0) * 0.55;
        #ifndef LOWQ
          sp += c * pow(max(dot(N, normalize(L + V)), 0.0), pw) * step(0.0, dot(Ng, L));
        #endif
      }
      li += bk * clamp(1.0 + 1.5 * dot(dN, normalize(kd + Ng * 0.4 + vec3(0.0, 0.5, 0.0))), 0.35, 1.7); li /= 1.0 + 0.22 * max(li.r, max(li.g, li.b)); li *= sh;
      #ifdef SEA
        { vec2 cp = vO.xz * 0.115 + vO.y * vec2(0.06, 0.045); float ca = min(texture2D(uNoise, cp + uTime * vec2(0.013, 0.008)).b, texture2D(uNoise, cp * 1.31 - uTime * vec2(0.009, 0.014) + 0.5).b); ca = smoothstep(0.34, 0.95, ca); li += vec3(0.10, 0.52, 0.50) * ca * ca * (0.35 + 1.4 * min(bk.g + bk.b, 1.6)) * (0.5 + 0.5 * abs(N.y)) * vLit.a; } // отблясъци от водата
      #endif
      vec3 oL = alb * li + sp * shine * mix(vec3(1.0), vC * 1.6, metal) * 1.4;
      if (metal > 0.5) { vec3 Rf = reflect(-V, N); float e = texture2D(uNoise, Rf.xy * 0.33 + Rf.z * 0.19).r; oL = alb * li * 0.65 + sp * vC * 2.4 + vC * (bk + uAmbD) * smoothstep(0.36, 0.74, e) * 1.5; }
      #ifdef SEA
        if (wet > 0.0) { float fr = 0.05 + 0.45 * pow(1.0 - max(dot(N, V), 0.0), 4.0); vec3 Rf = reflect(-V, N); oL += (bk * 0.5 + uAmbD * 1.6) * vec3(0.5, 0.95, 0.95) * fr * wet * (0.5 + texture2D(uNoise, Rf.xz * 0.3).r) * sh; }
      #endif
      oL += alb * vL.y * 2.6;`).replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '').replace('#include <aomap_fragment>', '')
      .replace(/vec3 outgoingLight = [^;]+;/, 'float fz = 1.0 - exp(-pow(bd * uDF.w, 1.4)); if (!(dot(oL, vec3(1.0)) < 6e4)) oL = vec3(0.0); vec3 outgoingLight = mix(oL, uDF.rgb, fz) * uFade;');
  };
  m.customProgramCacheKey = () => 'dungeon' + JSON.stringify(m.defines); return m;
}

// ------------------------------------------------------------------ входовете горе
const GATE = {
  /** Свещари: могила с каменно лице, колони и злато. */
  tomb(g, K, R, L) {
    g.mat('turf', '#9aa860', 0, 0.3); g.push(0, -0.7, -6.3, 0, 0, 0, 1, 1, 0.68); g.lathe([[6.4, 0], [5.9, 1.5], [4.7, 3.4], [2.9, 4.9], [1.2, 5.6], [0.05, 5.8]], 22); g.pop();
    K.stone(g, '#e8d4a8', 'ashlar', 0.3); g.box(3.1, 5.2, 0.9, -3.05, -0.7, -1.4).box(3.1, 5.2, 0.9, 3.05, -0.7, -1.4).box(3.2, 1.1, 0.9, 0, 3.4, -1.4, { bottom: true }); g.box(9.6, 0.5, 1.5, 0, 4.4, -1.2, { bottom: true }); g.push(0, 4.9, -1.25); g.gable(8.6, 1.5, 1.3, 0.05, 0.35, 0.22).gableEnds(8.6, 1.5, 1.2, 0.05); g.pop();
    for (const s of [1, -1]) { g.push(s * 2.0, -0.05, -0.75); K.lady(g, 4.4); g.pop(); g.push(s * 3.9, 0, -0.55); K.stone(g, '#f0dcb4', 'marble', 0.4).box(1.1, 1.0, 1.1, 0, -0.7, 0).cyl(0.42, 0.35, 3.9, 14, 0, 0.3, 0).cyl(0.36, 0.55, 0.3, 14, 0, 4.1, 0); K.stone(g, '#a04a30', 'plaster').cyl(0.44, 0.44, 0.2, 14, 0, 0.45, 0); g.pop(); g.push(s * 5.4, -0.05, -0.3); K.stone(g, '#d8c498', 'ashlar', 0.4).box(0.9, 1.1, 0.9, 0, -0.6, 0); g.push(0, 0.5, 0); K.brazier(g, 0.9); g.pop(); g.pop(); g.push(s * 4.85, 0, -1.9, s * 0.35); K.stone(g, '#d8c498', 'ashlar', 0.35).box(2.4, 2.6, 0.7, s * 0.9, -0.7, 0, { t: 0.92 }); g.pop(); }
    g.push(0, 5.5, -0.52); K.shield(g, 0.62, GOLD); g.pop(); for (let i = -4; i <= 4; i++) { g.push(i * 0.95, 4.64, -0.42); K.shield(g, 0.17, i % 2 ? '#a04a30' : GOLD); g.pop(); } K.stone(g, '#d2bc8c', 'ashlar', 0.32).box(5.2, 0.75, 1.5, 0, -0.7, -0.2);
  },
  /** Белоградчик: скална паст с каменни зъби и жар отвътре. */
  cave(g, K, R) {
    const C = ['#c4684a', '#b45a42', '#cc7a58'], P = (x, z, r, h, i) => { g.mat('rockface', C[i % 3], 0, 0.22); g.pillar(r, h, R, { n: 9, m: 7, x, y: -0.9, z, wob: 0.26, lean: 0.12, prof: (t) => 1 - 0.3 * t }); };
    [[-2.75, -1.2, 1.15, 5.6], [2.8, -1.3, 1.2, 5.2], [-4.3, -2.3, 1.4, 4.0], [4.4, -2.4, 1.35, 4.6], [-2.2, -3.6, 1.7, 7.4], [1.9, -3.7, 1.8, 8.2], [0, -4.6, 2.1, 6.4], [-5.3, -1.2, 0.8, 1.9], [5.4, -1.3, 0.85, 2.2], [3.9, -4.6, 1.4, 5.8], [-4.0, -4.5, 1.4, 5.2]].forEach((q, i) => P(...q, i)); g.mat('rockface', C[1], 0, 0.22).rock(3.4, 1.35, 1.5, R, { y: 4.5, z: -1.5, det: 2 });
    g.mat('rockface', '#ff6a24', 0.5, 0.5).rock(1.9, 0.2, 0.5, R, { y: 3.35, z: -1.35, det: 1 }); for (const s of [1, -1]) g.rock(0.28, 1.6, 0.45, R, { x: s * 1.72, y: 1.4, z: -1.1, det: 1 });
    for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.44; g.push(x, 3.9 - Math.abs(x) * 0.32, -0.7); K.spike(g, 0.2, i % 2 ? 1.15 : 0.75, false, '#e0c4a0'); g.pop(); } for (const s of [1, -1]) for (let i = 0; i < 2; i++) { g.push(s * (1.45 + i * 0.5), -0.15, -0.45 - i * 0.1); K.spike(g, 0.21, 0.95 - i * 0.25, true, '#e0c4a0'); g.pop(); }
    for (const s of [1, -1]) { g.push(s * 3.6, 0, -0.1); K.brazier(g, 1); g.pop(); g.push(s * 2.7, 0.02, 0.35, s); K.bones(g); g.pop(); }
  },
  /** Беглик Таш: морска порта, бронз и водорасли. */
  sunken(g, K, R) {
    K.stone(g, '#b4c4b8', 'ashlar', 0.3); g.box(2.7, 5.4, 2.4, -3.0, -1.1, -1.9, { t: 0.95 }).box(2.7, 4.6, 2.4, 3.0, -1.1, -1.9, { t: 0.95 }); g.box(3.6, 1.4, 2.0, 0, 3.7, -1.9, { bottom: true }); g.box(3.4, 4.4, 0.6, 0, -0.7, -3.0); const N = 11; for (let i = 0; i < N; i++) { const a = (i + 0.5) / N * PI; g.push(Math.cos(a) * 1.78, 1.9 + Math.sin(a) * 1.78, -0.72, 0, 0, a - PI / 2); (i === 5 ? K.metal(g, '#5aa088') : K.stone(g, i % 2 ? '#d4dccc' : '#c0d0c4', 'marble', 0.4)).box(0.55, 0.62, 0.7, 0, -0.31, 0, { bottom: true }); g.pop(); } for (const s of [1, -1]) K.stone(g, '#ccd8cc', 'marble', 0.4).box(0.6, 2.6, 0.7, s * 1.78, -0.7, -0.72);
    K.stone(g, '#c2d0c4', 'marble', 0.4).box(8.8, 0.4, 2.8, 0, 5.05, -1.9, { bottom: true }); for (let i = 0; i < 5; i++) if (i !== 3) g.box(1.0, 0.8, 1.2, (i - 2) * 1.8, 5.4, -1.8);
    for (const s of [1, -1]) { g.push(s * 1.62, 0, -0.35, s * 0.42); K.metal(g, '#7a8a5a').box(1.35, 3.0, 0.14, s * 0.75, -0.05, 0); K.metal(g, '#5aa088'); for (const y of [0.4, 1.5, 2.55]) g.box(1.2, 0.13, 0.06, s * 0.75, y, 0.1); for (let i = 0; i < 2; i++) for (const y of [0.95, 2.05]) g.lathe([[0.13, 0], [0.1, 0.05], [0.01, 0.1]], 7, s * (0.45 + i * 0.6), y, 0.08); g.pop(); g.fl = 0; for (let i = 0; i < 6; i++) { g.push(s * (1.9 + R() * 2.4), 4.9 + R() * 0.3, -0.62); g.push(0, 0, 0, 0, 0, PI); g.fl = 0; plait(g, 1 + R() * 2.2, 0.13, R); g.pop(); g.pop(); g.push(s * (2.0 + R() * 2.4), -0.1, -0.5 + R() * 0.3); plait(g, 0.6 + R() * 0.8, 0.1, R); g.pop(); } g.push(s * 3.2, 0.6, -0.6); K.barn(g, 14, 1.8); g.pop(); g.push(s * 4.9, -0.05, -0.4); K.stone(g, '#a8b8ac', 'ashlar', 0.4).box(0.95, 1.0, 0.95, 0, -0.6, 0); g.push(0, 0.4, 0); K.brazier(g, 0.95); g.pop(); g.pop(); }
    g.push(3.4, 0.0, -0.35, -0.3, -0.2, 0.2); K.anchor(g, 0.95); g.pop(); g.push(-3.5, 0, 0.0); K.shell(g, 2); K.coral(g, 1, '#e0705a'); g.pop(); g.push(-5.6, -0.2, -1.6, 0.4, 0, 0.12); K.stone(g, '#c8d4c8', 'marble', 0.4).cyl(0.42, 0.38, 2.6, 12); g.pop(); g.push(5.2, 0.25, 0.4, 0.9, PI / 2, 0); g.cyl(0.4, 0.38, 1.7, 12); g.pop();
  } };
/** Неподвижно водорасло за входа (градският материал няма люлеене на водорасли). */
function plait(g, H, w, R) { g.mat('turf', R() < 0.5 ? '#5a9a50' : '#7a9a44', 0, 0.7); let p = [0, 0, 0]; for (let i = 1; i <= 4; i++) { const q = [Math.sin(i * 1.7 + H) * 0.1, H * i / 4, 0.03 * i]; g.beam(p, q, w * (1 - i * 0.17), w * (0.85 - i * 0.17), 3); p = q; } }

/** Тревата и чимът се отдръпват пред и под входовете. Вика се веднъж за всеки тревен материал. */
const gateU = { value: DUNGEON_GATES.map((g) => new THREE.Vector4(g.x, g.z, Math.cos(g.yaw), Math.sin(g.yaw))) };
export function maskGrass(m) {
  if (m.userData.gates) return m; m.userData.gates = true; const f = m.onBeforeCompile, k = m.customProgramCacheKey;
  m.onBeforeCompile = (s, r) => { f(s, r); s.uniforms.uGates = gateU; s.vertexShader = s.vertexShader.replace('void main() {', `uniform vec4 uGates[${gateU.value.length}];\nfloat gateCut(vec2 p){ float k = 1.0; for (int i = 0; i < ${gateU.value.length}; i++) { vec2 d = p - uGates[i].xy, l = vec2(d.x * uGates[i].z - d.y * uGates[i].w, d.x * uGates[i].w + d.y * uGates[i].z); vec2 q = vec2(abs(l.x) - 5.6, abs(l.y + 3.4) - 4.6); k = min(k, smoothstep(0.0, 1.1, max(q.x, q.y))); k = min(k, smoothstep(1.2, 2.4, max(abs(l.x) - 0.6, abs(l.y - 2.0) - 2.0))); } return k; }\nvoid main() {`).replace('float k = iPos.w *', 'float k = gateCut(iPos.xz) * iPos.w *'); };
  m.customProgramCacheKey = () => k.call(m) + 'gates'; return m;
}

// ------------------------------------------------------------------ управление
/** lamps: точковите светлини на градовете (под земята светят на героите). Връща update(...) → true, ако сме под земята. */
export function createDungeons({ scene, land, renderer, camera, T, noiseTex, sun, hemi, lamps, townMat }) {
  const D = { uDF: { value: new THREE.Vector4(0, 0, 0, 0.016) }, uFade: { value: 0 }, uLP: { value: [] }, uLC: { value: [] }, n: 4 }; let q = 'medium', mats = null, cur = null, job = null, info = null, under = false, age = 0, sees = 0; const bg = new THREE.Color(), key = new THREE.Color(), dir = new THREE.Vector3(0.22, 1, 0.16).normalize(), near = [];
  let gates = null, gateBuilt = false;
  function materials() { const M = { wall: {}, art: {}, portal: {} }; for (const t in TH) { M.wall[t] = hallMat(T, noiseTex, D, t, q, false); M.art[t] = hallMat(T, noiseTex, D, t, q, true); M.portal[t] = portalMat(noiseTex, TH[t].swirl, D, false); } M.fire = fireMat(noiseTex, D); M.shaft = shaftMat(noiseTex, D); return M; }
  function drop(b) { if (!b) return; scene.remove(b.group); b.group.traverse((o) => o.geometry?.dispose()); }
  function start(id) { if (cur?.d.id === id || job?.id === id) return; if (cur) { drop(cur); cur = null; } job = { id, it: construct(DUNGEONS[id], mats, q === 'low') }; }
  function work(ms) { // строи до ms милисекунди; накрая подготвя шейдърите, преди да покаже каквото и да е
    if (!job) return; if (job.wait) return; const t0 = performance.now(); do { const r = job.it.next(); if (r.done) { const b = r.value; b.group.visible = false; scene.add(b.group); const j = job; j.wait = true; const fin = () => { if (job !== j) { drop(b); return; } cur = b; job = null; };
      const old = renderer.getRenderTarget(), rt = isHigh(q) ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }) : null; if (rt) renderer.setRenderTarget(rt); let p; b.portals.out2.visible = true; try { p = renderer.compileAsync(b.group, camera, scene); } catch { p = Promise.resolve(); } b.portals.out2.visible = false; if (rt) { renderer.setRenderTarget(old); rt.dispose(); } p.then(fin, fin); return; } } while (performance.now() - t0 < ms); }

  // ---------- входовете: три модела, три портала и огньовете им; видими само наблизо
  function buildGates() {
    gateBuilt = true; gates = []; const fires = [], low = q === 'low';
    for (const s of DUNGEON_GATES) { const d = DUNGEONS[s.id], g = new DG(), R = rng(d.index * 31 + 5); g.fl = 0; g.push(s.x, s.y, s.z, s.yaw);
      const K = kit({ lamp: (o, x, y, z, t, k = 1) => { _v.set(x, y, z).applyMatrix4(o.m); fires.push({ x: _v.x - s.x, y: _v.y, z: _v.z - s.z, k, ...LT[t], gate: d.id }); }, R, low, artQuad: () => {}, art: null, cave: d.theme === 'cave', tomb: d.theme === 'tomb', sea: d.theme === 'sunken' });
      GATE[d.theme](g, K, R); for (let i = 2; i < g.l.length; i += 4) g.l[i] = 0; const o = g.build(); o.userData.vr = [[0, 1, s.y]]; tagVariants(o, isHigh(q)); o.translate(-s.x, 0, -s.z); const m = new THREE.Mesh(o, townMat()); m.position.set(s.x, 0, s.z); m.castShadow = m.receiveShadow = true; m.name = 'gate:' + d.id;
      const p = new THREE.Mesh(portalGeo(), portalMat(noiseTex, TH[d.theme].swirl, D, true)); p.name = 'gate-portal:' + d.id; p.position.set(s.x - Math.sin(s.yaw) * 0.95, s.y - 0.05, s.z - Math.cos(s.yaw) * 0.95); p.rotation.y = s.yaw; p.renderOrder = 7;
      const f = new THREE.Mesh(flames(fires.filter((l) => l.gate === d.id), TH[d.theme], low, 0), gateFire ??= Object.assign(fireMat(noiseTex, { uDF: { value: new THREE.Vector4(0, 0, 0, 0.004) }, uFade: { value: 1 } }))); f.position.set(s.x, 0, s.z); f.frustumCulled = false; f.renderOrder = 7; f.name = 'gate-fire:' + d.id;
      for (const w of [m, p, f]) { w.updateMatrix(); w.matrixAutoUpdate = false; w.visible = false; land.add(w); } gates.push({ s, m, p, f }); }
  }
  let gateFire = null; const dropGates = () => { if (gates) for (const g of gates) for (const m of [g.m, g.p, g.f]) { land.remove(m); m.geometry.dispose(); } gates = null; gateBuilt = false; };

  const api = {
    /** {id, slot, done} от SELF.dungeon или null. Копието се познава и по мястото; тук идва само дали изходът след боса е отворен. */
    setDungeon(o) { info = o || null; if (o && !under) start(o.id); },
    get under() { return under; }, get ready() { return !under || !!cur && cur.group.visible; }, get stats() { return cur && { id: cur.d.id, tris: cur.tris, rooms: cur.meshes.length, lights: cur.lights.length }; },
    setQuality(nq) {
      const g0 = mats; q = nq; D.n = { low: 2, medium: 4, high: 6, ultra: 6 }[q]; D.uLP.value = Array.from({ length: D.n }, () => new THREE.Vector4(0, -99, 0, 1)); D.uLC.value = Array.from({ length: D.n }, () => new THREE.Vector3()); mats = materials(); const id = cur?.d.id || job?.id; drop(cur); cur = job = null; if (g0) for (const o of [...Object.values(g0.wall), ...Object.values(g0.art), ...Object.values(g0.portal), g0.fire, g0.shaft]) o.dispose(); dropGates(); if (id) start(id);
    },
    /** Вика се всеки кадър. Под земята настройва светлините и връща true: тогава светът горе не се обновява. */
    update(dt, f) {
      const at = dungeonAt(f.x, f.z);
      if (!at) {
        if (under) { under = false; land.show(); scene.background = null; if (cur) cur.group.visible = false; for (const l of lamps) { l.intensity = 0; l.color.set('#ff9a48'); } }
        let best = null, bd = 90; for (const g of DUNGEON_GATES) { const e = Math.hypot(g.x - f.x, g.z - f.z); if (e < bd) { bd = e; best = g; } } if (best) start(best.id); else if (cur && !info && !job) { drop(cur); cur = null; } work(3);
        if (!gateBuilt) buildGates(); if (gates) for (const g of gates) { const e = Math.hypot(g.s.x - camera.position.x, g.s.z - camera.position.z); g.m.visible = e < 420; g.p.visible = e < 300; g.f.visible = e < 220; } return false;
      }
      const { d, slot } = at, th = TH[d.theme], o = dungeonOrigin(d.id, slot); if (!under) { under = true; age = 0; D.uFade.value = 0; } land.hide(); start(d.id); work(45);
      bg.set(d.fog).multiplyScalar(0.55); D.uDF.value.set(bg.r, bg.g, bg.b, th.fog); scene.background = bg; scene.fog.color.copy(bg); scene.fog.density = th.fog * 0.55;
      U.uSea.value.x = 0; U.uNight.value = 1; U.uMist.value.x = 0; U.uGlow.value.setRGB(0, 0, 0); U.uSkyHor.value.copy(bg); U.uSkyTop.value.copy(bg); U.uFog.value.set(th.fog * 0.8, 1.4, 0, 1); U.uLightDir.value.copy(dir); U.uSunDir.value.set(0, -1, 0);
      const b = cur?.d === d ? cur : null; sun.color.set(th.key); sun.intensity = 1.0; hemi.color.set(th.hemi); hemi.groundColor.set(th.gnd); hemi.intensity = 1.75; U.uLightCol.value.copy(sun.color).multiplyScalar(0.3); U.uAmb.value.copy(hemi.color).multiplyScalar(0.36);
      if (!b) { for (const l of lamps) l.intensity = 0; return true; }
      age += dt; D.uFade.value = Math.min(1, age / 0.7); const g = b.group; if (!g.visible || g.position.x !== o.x || g.position.z !== o.z) { g.position.set(o.x, 0, o.z); g.updateMatrix(); g.updateMatrixWorld(true); g.visible = true; } b.portals.out2.visible = !!(info?.done && info.id === d.id);
      // само близките зали; мъглата скрива останалото
      const c = camera.position, reach = Math.pow(3.6, 1 / 1.4) / th.fog; for (let i = 0; i < b.meshes.length; i++) { const r = d.rooms[i], ex = Math.max(0, Math.abs(c.x - o.x - r.x) - r.w / 2), ez = Math.max(0, Math.abs(c.z - o.z - r.z) - r.d / 2); b.meshes[i].visible = ex * ex + ez * ez < reach * reach; }
      // най-близките огньове светят на точка; силата им се прелива до нула, преди да отстъпят мястото си
      const L = b.lights, N = D.n + 1; near.length = 0; for (const l of L) { if (l.still || l.k < 0.5) continue; const e = Math.hypot(l.x - at.x, (l.y - 1) * 0.5, l.z - at.z); let i = near.length; if (i === N && e >= near[N - 1].e) continue; const n = i < N ? { l, e } : Object.assign(near.pop(), { l, e }); i = near.length; near.push(n); while (i > 0 && near[i - 1].e > e) { near[i] = near[i - 1]; i--; } near[i] = n; }
      const far = near[N - 1]?.e ?? 99, t = U.uTime.value, fl = (l) => 1 + l.w * (0.6 * Math.sin(t * 11 + l.seed * 40) + 0.4 * Math.sin(t * 27 + l.seed * 90)); for (let i = 0; i < D.n; i++) { const n = near[i], v = D.uLP.value[i], k = D.uLC.value[i]; if (!n) { k.set(0, 0, 0); continue; } const l = n.l, s = l.I * l.k * Math.min(1, (far - n.e) / 2.5) * fl(l); v.set(l.x + o.x, l.y + 0.25, l.z + o.z, l.R); k.set(l.c[0] * s, l.c[1] * s, l.c[2] * s); }
      const e3 = near[lamps.length]?.e ?? 99; lamps.forEach((p, i) => { const n = near[i]; if (!n) { p.intensity = 0; return; } p.position.set(n.l.x + o.x, n.l.y + 0.6, n.l.z + o.z); p.color.setRGB(...n.l.c); p.intensity = 11 * n.l.I / 2.5 * Math.min(1, (e3 - n.e) / 2.5) * fl(n.l); });
      if (near[0]) { const n = near[0].l, w = 0.5 * ss(16 - near[0].e, 0, 12); key.setRGB(...n.c).lerp(sun.color, 0.35); sun.color.lerp(key, w); if (!lamps.length || !lamps[0].visible) sun.intensity = 1.0 + w * 1.6; } return true;
    },
  };
  return api;
}
