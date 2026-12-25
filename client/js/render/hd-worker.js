// Разопакова HD слой извън главната нишка: WebP → цвят+засенчване и нормали+грапавост+височина, с готови mip нива.
const last = new Map(); // последните файлове: на „високо" два слоя делят един файл и той се тегли веднъж
function get(url) { let p = last.get(url); if (!p) { p = fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); }); last.set(url, p); if (last.size > 3) last.delete(last.keys().next().value); } return p; }
self.onmessage = async ({ data: { id, url, x, s, signal } }) => {
  try {
    const im = await createImageBitmap(await get(url), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), w = im.width, h = im.height;
    if (h % 4 || h / 4 < s) throw new Error('неочакван размер');
    const q = h / 4, cv = new OffscreenCanvas(q, h), g = cv.getContext('2d', { willReadFrequently: true }); if ((x + 1) * q > w) throw new Error('неочакван размер');
    g.drawImage(im, x * q, 0, q, h, 0, 0, q, h); im.close(); const d = g.getImageData(0, 0, q, h).data, c = new Uint8Array(q * q * 4), m = new Uint8Array(q * q * 4), H = q >> 1, W = q * 4;
    const small = (X, Y, x, y) => { // половин резолюция, двулинейно с превъртане
      const u = (x - 0.5) / 2, v = (y - 0.5) / 2, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, i0 = (i + H) % H, i1 = (i + 1) % H, j0 = ((j + H) % H + Y) * W, j1 = ((j + 1) % H + Y) * W;
      return (d[j0 + (X + i0) * 4] * (1 - a) + d[j0 + (X + i1) * 4] * a) * (1 - b) + (d[j1 + (X + i0) * 4] * (1 - a) + d[j1 + (X + i1) * 4] * a) * b; };
    for (let y = 0; y < q; y++) for (let x2 = 0, o = (q - 1 - y) * W, i = y * W, n = i + q * W, k = n + q * W; x2 < q; x2++, o += 4, i += 4, n += 4, k += 4) { // горе на снимката = горе по стената
      c[o] = d[i]; c[o + 1] = d[i + 1]; c[o + 2] = d[i + 2]; c[o + 3] = small(0, 3 * q + H, x2, y); m[o] = d[n]; m[o + 1] = d[k]; m[o + 2] = small(0, 3 * q, x2, y); m[o + 3] = small(H, 3 * q, x2, y);
    }
    const mips = (a, srgb) => { const L = [a]; for (let n = q >> 1; n >= 1; n >>= 1) { const p = L[L.length - 1], o = new Uint8Array(n * n * 4), P = n * 8; for (let y = 0, k = 0; y < n; y++) for (let x = 0, i = y * 2 * P; x < n; x++, i += 8) for (let e = 0; e < 4; e++, k++) { const A = p[i + e], B = p[i + e + 4], C = p[i + P + e], D = p[i + P + e + 4]; o[k] = srgb && e < 3 ? Math.sqrt((A * A + B * B + C * C + D * D) / 4) + 0.5 : (A + B + C + D + 2) >> 2; } L.push(o); } return L; };
    const cut = Math.log2(q / s), C = mips(c, true).slice(cut), M = mips(m, false).slice(cut);
    self.postMessage({ id, C, M }, [...C, ...M].map((v) => v.buffer));
  } catch (e) { self.postMessage({ id, err: e.message }); }
};
