// Зареждане на снимковите текстури (Poly Haven, CC0): ленти WebP → масиви с mip нива и нормали. Ако липсват, рисуват се в браузъра.
import * as THREE from 'three';
import { createHD } from './hd-load.js';
import { blank } from './models-mat.js';
import { baseQuality } from '../core/quality.js';
import { GROUND_LAYERS, BUILD_LAYERS, paintGround, paintBuild, paintLeaves } from './world-tex.js';

const url = (n) => new URL(`../../assets/world/${n}.webp`, import.meta.url).href;
const SIZE = { low: { ground: 512, build: 256, leaves: 1024, n: 0 }, medium: { ground: 1024, build: 512, leaves: 1024, n: 512 }, high: { ground: 1024, build: 512, leaves: 2048, n: 512 } };
// Среден цвят на слоевете: показва се, докато снимките пътуват.
const AVG = { ground: [[125, 125, 121], [120, 97, 70], [128, 122, 113], [186, 164, 124], [226, 232, 240], [94, 80, 50], [120, 94, 60], [126, 120, 107], [134, 130, 122], [96, 94, 66]],
  build: [[208, 196, 170], [142, 124, 104], [134, 82, 60], [130, 108, 82], [120, 96, 74], [128, 106, 70], [190, 180, 160], [180, 120, 100], [150, 145, 132], [184, 180, 170], [128, 122, 112], [86, 92, 52], [140, 112, 80], [190, 186, 176], [118, 94, 70], [120, 97, 70]] };

function arr(fmt, srgb) {
  const t = new THREE.DataArrayTexture(null, 1, 1, 1); t.format = fmt; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.onUpdate = () => { t.image.data = null; }; return t; // копието в паметта не ни трябва след качването
}
function setData(t, data, s, n) { t.dispose(); t.image = { data, width: s, height: s, depth: n }; t.needsUpdate = true; }
async function bitmap(name, opt) { const r = await fetch(url(name)); if (!r.ok) throw new Error(`${name}: ${r.status}`); return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', ...opt }); }
const breath = () => new Promise((ok) => setTimeout(ok)); // между слоевете играта диша

export function createTextures(renderer) {
  const T = { ground: arr(THREE.RGBAFormat, true), build: arr(THREE.RGBAFormat, true), groundN: arr(THREE.RGFormat), buildN: arr(THREE.RGFormat), leaves: new THREE.Texture() }, names = { ground: GROUND_LAYERS, build: BUILD_LAYERS }, listeners = [];
  const L = T.leaves; L.colorSpace = THREE.SRGBColorSpace; L.flipY = false; L.minFilter = THREE.LinearMipmapLinearFilter; L.generateMipmaps = true; L.unpackAlignment = 1;
  const flat = () => { for (const k of ['ground', 'build']) { const n = names[k].length, d = new Uint8Array(n * 4), m = new Uint8Array(n * 2).fill(128); AVG[k].forEach((c, i) => { d.set(c, i * 4); d[i * 4 + 3] = 255; }); setData(T[k], d, 1, n); setData(T[k + 'N'], m, 1, n); } }; flat();
  L.image = { data: new Uint8Array(4), width: 1, height: 1 }; L.isDataTexture = true; L.needsUpdate = true;
  const hd = createHD(renderer); let have = '', job = 0, ready = false; const cur = {}; // какъв размер е качен
  hd.onFull = () => { if (!ready) return false; flat(); cur.ground = cur.build = cur.n = 0; freed = true; return true; }; let freed = false; // всички HD слоеве са тук: обикновените само заемат видеопамет

  async function color(k, s, mine) {
    const n = names[k].length, want = s; let data;
    try {
      const im = await bitmap(k), w = im.width, c = new OffscreenCanvas(s, s), g = c.getContext('2d', { willReadFrequently: true }); if (im.height !== w * n) throw new Error(`${k}: неочакван размер`); data = new Uint8Array(s * s * 4 * n); g.imageSmoothingQuality = 'high';
      g.setTransform(1, 0, 0, -1, 0, s); // горе на снимката = горе по стената
      for (let i = 0; i < n; i++) { g.drawImage(im, 0, i * w, w, w, 0, 0, s, s); const px = g.getImageData(0, 0, s, s).data; if (blank(px)) throw new Error(k + ': празна снимка'); data.set(px, i * s * s * 4); if (i % 3 === 2) await breath(); } im.close();
    } catch (e) { console.warn('[свят] рисувана резерва:', e.message); s = Math.min(s, 256); data = new Uint8Array(s * s * 4 * n); for (let i = 0; i < n; i++) { data.set((k === 'ground' ? paintGround : paintBuild)(s, i), i * s * s * 4); await breath(); } }
    if (mine === job) { setData(T[k], data, s, n); cur[k] = want; }
  }
  async function normal(k, s, mine) {
    const n = names[k].length; if (!s) return setData(T[k + 'N'], new Uint8Array(n * 2).fill(128), 1, n);
    try {
      const im = await bitmap(k + '-n'), c = new OffscreenCanvas(s * 2, s), g = c.getContext('2d', { willReadFrequently: true }), data = new Uint8Array(s * s * 2 * n), w = im.width, h = w / 2; g.setTransform(1, 0, 0, -1, 0, s);
      for (let i = 0, q = 0; i < n; i++) { g.drawImage(im, 0, i * h, w, h, 0, 0, s * 2, s); const d = g.getImageData(0, 0, s * 2, s).data; for (let y = 0; y < s; y++) for (let x = 0, a = y * s * 8, b = a + s * 4; x < s; x++, a += 4, b += 4) { data[q++] = d[a]; data[q++] = d[b]; } if (i % 3 === 2) await breath(); } im.close();
      if (mine === job) setData(T[k + 'N'], data, s, n);
    } catch { /* без релеф */ }
  }
  async function leaves(s, mine) {
    let im; try { im = await bitmap('leaves', { premultiplyAlpha: 'none', imageOrientation: 'flipY', resizeWidth: s, resizeHeight: s, resizeQuality: 'high' }); } catch (e) { console.warn('[свят] рисувани листа:', e.message); }
    if (mine !== job) return; L.dispose(); if (im) { L.isDataTexture = false; L.image = im; } else { L.isDataTexture = true; L.image = { data: paintLeaves(), width: 1024, height: 1024 }; } L.needsUpdate = true; cur.leaves = s;
  }
  /** Зарежда размерите за дадено качество. */
  async function load(q, force, keep) {
    if (!keep) hd.setQuality(q); q = baseQuality(q); if (have === q && !force && !(freed && !hd.full)) return; freed = false; const S = SIZE[q], mine = ++job; have = q; const an = Math.min(q === 'low' ? 2 : q === 'medium' ? 4 : 8, renderer.capabilities.getMaxAnisotropy()); for (const k in T) T[k].anisotropy = an;
    const diff = (k) => force || cur[k] !== S[k];
    if (diff('leaves')) { await leaves(S.leaves, mine); if (mine === job) for (const f of listeners) f(); }
    if (diff('ground')) await color('ground', S.ground, mine); if (diff('build')) await color('build', S.build, mine);
    if (diff('n')) { await normal('ground', S.n, mine); await normal('build', S.n, mine); if (mine === job) cur.n = S.n; }
    if (mine === job) ready = true;
  }
  renderer.domElement.addEventListener('webglcontextrestored', () => { flat(); hd.restore(); load(have, true, true); });
  return { ...T, load, hd, onLeaves: (f) => listeners.push(f), get ready() { return ready; } };
}
