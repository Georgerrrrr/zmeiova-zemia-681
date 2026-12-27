// HD пакет (assets/hd): сваля се лениво, след като играта вече върви, слой по слой според областта на героя, и се качва на порции без засичане.
// Докато слоят го няма, шейдърът показва обикновената текстура; после двете се преливат плавно. Липсва ли пакетът, нищо не се променя.
import * as THREE from 'three';

const dir = new URL('../../assets/hd/', import.meta.url).href, CHUNK = 1 << 20;
/** Резерви: слой от HD пакета → слой в обикновения масив, докато пристигне. */
export const FALL = { ground: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 0, 1, 1, 5, 5, 2, 2, 7, 8], build: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0, 0, 1, 8, 8, 2, 5, 3, 4, 10, 10, 14] };

function empty(s, n, srgb, aniso) { // само заделена памет във видеокартата; данните идват после
  const t = new THREE.DataArrayTexture(null, s, s, n); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = aniso; t.generateMipmaps = false; t.mipmaps = Array.from({ length: Math.log2(s) + 1 }, () => null); t.source.dataReady = false; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
const tiny = (srgb) => { const t = new THREE.DataArrayTexture(new Uint8Array([128, 128, 200, 128]), 1, 1, 1); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t; };

export function createHD(renderer) {
  const gl = renderer.getContext(), no = [tiny(true), tiny(false)], kinds = ['ground', 'build'], u = {}; // uniform-ите са споделени от материалите: смяната им не иска нов шейдър
  for (const k of kinds) u[k] = { c: { value: no[0] }, m: { value: no[1] }, has: { value: new Float32Array(FALL[k].length) } };
  let q = null, man = null, worker = null, busy = 0, seq = 0, age = 0, asked = false, dead = false, bytes = 0; const jobs = new Map(), up = [], left = [], fade = [];

  const bad = new Set(); let full = false, lastF = ''; // липсващ файл не се иска втори път
  function drop() { full = false; seq++; busy = 0; jobs.clear(); up.length = left.length = fade.length = 0; bytes = 0; worker?.terminate(); worker = null; for (const k of kinds) { for (const p of ['c', 'm']) { const t = u[k][p].value; u[k][p].value = no[p === 'c' ? 0 : 1]; if (!no.includes(t)) t.dispose(); } u[k].has.value.fill(0); } }
  /** Ниво: 'high' → 1K, 'ultra' → 2K, друго → нищо не се сваля и паметта се освобождава. */
  function setQuality(nq) { nq = nq === 'high' || nq === 'ultra' ? nq : null; if (nq === q) return; q = nq; drop(); asked = false; age = 0; }
  async function begin() {
    asked = true; const my = seq;
    try { if (!man) { const r = await fetch(dir + 'hd.json'); if (!r.ok) throw new Error(String(r.status)); man = await r.json(); } if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') throw new Error('без Worker'); } catch (e) { dead = true; return; }
    if (my !== seq || !q) return;
    try { worker = new Worker(new URL('./hd-worker.js', import.meta.url)); } catch (e) { dead = true; return; }
    worker.onmessage = ({ data }) => { const j = jobs.get(data.id); if (!j || j.seq !== seq) return; jobs.delete(data.id); busy--; if (data.err) { bad.add(j.f); return; } up.push({ ...j, C: data.C, M: data.M, set: 0, lv: 0, row: 0 }); };
    worker.onerror = (e) => { e.preventDefault(); dead = true; }; // тихо: обикновените текстури остават
    const s = man.size[q], an = Math.min(q === 'ultra' ? 16 : 8, renderer.capabilities.getMaxAnisotropy());
    for (const k of kinds) { const n = FALL[k].length; for (const p of ['c', 'm']) { const t = empty(s, n, p === 'c', an); renderer.initTexture(t); u[k][p].value = t; } man[k].slice(0, n).forEach((e, i) => bad.has(q === 'ultra' ? e.u : e.h) || left.push({ k, i, n: e.n, r: e.r, f: q === 'ultra' ? e.u : e.h, x: q === 'ultra' ? 0 : e.x, s })); }
  }
  /** Кой слой е най-нужен сега: общите, после тези за областта. Слой от вече свален файл върви веднага след съседа си. */
  function next(region) { let b = -1, bs = -1; for (let i = 0; i < left.length; i++) { const e = left[i], s = (e.f === lastF ? 9 : 0) + (e.r === '*' ? 4 : e.r.includes(region) ? 3 : 0) + (e.k === 'ground' ? 0.5 : 0) - i * 1e-3; if (s > bs) { bs = s; b = i; } } if (b < 0) return null; lastF = left[b].f; return left.splice(b, 1)[0]; }
  function upload(t0) {
    const st = renderer.state, b0 = bytes; let bound = null;
    while (up.length && performance.now() - t0 < api.budget && bytes - b0 < api.most) {
      const j = up[0], L = j.set ? j.M : j.C, tex = u[j.k][j.set ? 'm' : 'c'].value, h = renderer.properties.get(tex).__webglTexture; if (!h) { up.shift(); continue; }
      if (bound !== h) { st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D_ARRAY, h); bound = h; for (const [n, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 1], [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE]]) st.pixelStorei(n, v); }
      const n = j.s >> j.lv, rows = Math.min(n - j.row, Math.max(1, Math.floor(CHUNK / (n * 4)))); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, j.lv, 0, j.row, j.i, n, rows, 1, gl.RGBA, gl.UNSIGNED_BYTE, L[j.lv], j.row * n * 4); bytes += rows * n * 4; j.row += rows;
      if (j.row >= n) { L[j.lv] = null; j.row = 0; if (++j.lv >= L.length) { j.lv = 0; if (++j.set > 1) { up.shift(); fade.push([u[j.k].has.value, j.i]); } } }
    }
    if (bound) st.unbindTexture();
  }
  const api = {
    uniforms: u, setQuality, onFull: () => true, get full() { return full; },
    /** На всеки кадър: сваля, качва на порции до няколко милисекунди и прелива готовите слоеве. */
    update(dt, region) {
      if (!q || dead) return; age += Math.min(dt, 0.1); if (!asked) { if (age > 2.5) begin(); return; } if (!worker) { if (!full && !worker && !fade.length && kinds.every((k) => u[k].has.value.every((v) => v >= 1))) full = api.onFull(); return; }
      while (busy + up.length < 2 && left.length) { const e = next(region); busy++; const id = ++api.count; jobs.set(id, { ...e, seq }); worker.postMessage({ id, url: dir + e.f, x: e.x, s: e.s }); }
      if (up.length) upload(performance.now()); else if (!left.length && !busy && !fade.length) { worker.terminate(); worker = null; }
      for (let i = fade.length - 1; i >= 0; i--) { const [a, k] = fade[i]; a[k] = Math.min(1, a[k] + dt * 0.8); if (a[k] >= 1) fade.splice(i, 1); }
    },
    restore() { const k = q; q = null; setQuality(k); }, count: 0, budget: 2.5, most: 4 << 20, // мс и байтове на кадър за качване: времето тук не вижда работата на видеодрайвера, затова има и таван
    get stats() { return { q, waiting: left.length + busy + up.length, uploadedMB: Math.round(bytes / 1048576), ready: kinds.map((k) => u[k].has.value.reduce((a, b) => a + (b >= 1), 0)), missing: dead }; },
  };
  return api;
}
