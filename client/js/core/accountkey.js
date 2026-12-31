// Ключът на акаунта от приложението за този свят, изведен от паролата (същото като desktop/accounts.js: scrypt → HMAC).
// Така при изтриване паролата наистина се пита отново, а до сървъра стига само ключът. Чист JS: crypto.subtle го няма при връзка без https.
const K = new Uint32Array(64), H0 = new Uint32Array(8);
{ let n = 0; const cut = (x) => (x - Math.floor(x)) * 2 ** 32 >>> 0; for (let p = 2; n < 64; p++) { let prime = true; for (let d = 2; d * d <= p; d++) if (p % d === 0) { prime = false; break; } if (!prime) continue; if (n < 8) H0[n] = cut(Math.sqrt(p)); K[n++] = cut(Math.cbrt(p)); } }
const utf8 = (s) => new TextEncoder().encode(s), join = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };

export function sha256(msg) {
  const len = msg.length, all = new Uint8Array((len + 72) & ~63), v = new DataView(all.buffer), h = H0.slice(), w = new Uint32Array(64);
  all.set(msg); all[len] = 0x80; v.setUint32(all.length - 8, Math.floor(len / 2 ** 29)); v.setUint32(all.length - 4, len << 3);
  for (let at = 0; at < all.length; at += 64) {
    for (let i = 0; i < 16; i++) w[i] = v.getUint32(at + i * 4);
    for (let i = 16; i < 64; i++) { const x = w[i - 15], y = w[i - 2]; w[i] = w[i - 16] + w[i - 7] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3) + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10); }
    let [a, b, c, d, e, f, g, k] = h;
    for (let i = 0; i < 64; i++) {
      const s = k + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + K[i] + w[i] | 0, t = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c) | 0;
      k = g; g = f; f = e; e = d + s | 0; d = c; c = b; b = a; a = s + t | 0;
    }
    [a, b, c, d, e, f, g, k].forEach((x, i) => { h[i] += x; });
  }
  const out = new Uint8Array(32), o = new DataView(out.buffer); h.forEach((x, i) => o.setUint32(i * 4, x)); return out;
}
export function hmac(key, msg) {
  const k = new Uint8Array(64); k.set(key.length > 64 ? sha256(key) : key);
  return sha256(join(k.map((b) => b ^ 0x5c), sha256(join(k.map((b) => b ^ 0x36), msg))));
}
const pbkdf2 = (pass, salt, size) => { const out = new Uint8Array(size); for (let i = 1, at = 0; at < size; i++, at += 32) out.set(hmac(pass, join(salt, Uint8Array.of(i >>> 24, i >>> 16, i >>> 8, i))).subarray(0, size - at), at); return out; };

/** scrypt с N=16384, r=8, p=1: подразбирането на node. */
export function scrypt(pass, salt, size = 32) {
  const N = 16384, W = 256, first = pbkdf2(pass, salt, W * 4), dv = new DataView(first.buffer), V = new Uint32Array(N * W), y = new Uint32Array(W), z = new Uint32Array(16); let x = new Uint32Array(W);
  for (let i = 0; i < W; i++) x[i] = dv.getUint32(i * 4, true);
  const mix = () => {
    z.set(x.subarray(W - 16));
    for (let b = 0; b < W; b += 16) {
      for (let i = 0; i < 16; i++) z[i] ^= x[b + i];
      let [x0, x1, x2, x3, x4, x5, x6, x7, x8, x9, xa, xb, xc, xd, xe, xf] = z, t;
      for (let r = 0; r < 4; r++) {
        t = x0 + xc | 0; x4 ^= t << 7 | t >>> 25; t = x4 + x0 | 0; x8 ^= t << 9 | t >>> 23; t = x8 + x4 | 0; xc ^= t << 13 | t >>> 19; t = xc + x8 | 0; x0 ^= t << 18 | t >>> 14;
        t = x5 + x1 | 0; x9 ^= t << 7 | t >>> 25; t = x9 + x5 | 0; xd ^= t << 9 | t >>> 23; t = xd + x9 | 0; x1 ^= t << 13 | t >>> 19; t = x1 + xd | 0; x5 ^= t << 18 | t >>> 14;
        t = xa + x6 | 0; xe ^= t << 7 | t >>> 25; t = xe + xa | 0; x2 ^= t << 9 | t >>> 23; t = x2 + xe | 0; x6 ^= t << 13 | t >>> 19; t = x6 + x2 | 0; xa ^= t << 18 | t >>> 14;
        t = xf + xb | 0; x3 ^= t << 7 | t >>> 25; t = x3 + xf | 0; x7 ^= t << 9 | t >>> 23; t = x7 + x3 | 0; xb ^= t << 13 | t >>> 19; t = xb + x7 | 0; xf ^= t << 18 | t >>> 14;
        t = x0 + x3 | 0; x1 ^= t << 7 | t >>> 25; t = x1 + x0 | 0; x2 ^= t << 9 | t >>> 23; t = x2 + x1 | 0; x3 ^= t << 13 | t >>> 19; t = x3 + x2 | 0; x0 ^= t << 18 | t >>> 14;
        t = x5 + x4 | 0; x6 ^= t << 7 | t >>> 25; t = x6 + x5 | 0; x7 ^= t << 9 | t >>> 23; t = x7 + x6 | 0; x4 ^= t << 13 | t >>> 19; t = x4 + x7 | 0; x5 ^= t << 18 | t >>> 14;
        t = xa + x9 | 0; xb ^= t << 7 | t >>> 25; t = xb + xa | 0; x8 ^= t << 9 | t >>> 23; t = x8 + xb | 0; x9 ^= t << 13 | t >>> 19; t = x9 + x8 | 0; xa ^= t << 18 | t >>> 14;
        t = xf + xe | 0; xc ^= t << 7 | t >>> 25; t = xc + xf | 0; xd ^= t << 9 | t >>> 23; t = xd + xc | 0; xe ^= t << 13 | t >>> 19; t = xe + xd | 0; xf ^= t << 18 | t >>> 14;
      }
      [x0, x1, x2, x3, x4, x5, x6, x7, x8, x9, xa, xb, xc, xd, xe, xf].forEach((q, i) => { z[i] += q; });
      y.set(z, (b & 16 ? W / 2 : 0) + (b >> 5) * 16); // четните блокове отпред, нечетните отзад
    }
    x.set(y);
  };
  for (let i = 0; i < N; i++) { V.set(x, i * W); mix(); }
  for (let i = 0; i < N; i++) { const j = (x[W - 16] & N - 1) * W; for (let k = 0; k < W; k++) x[k] ^= V[j + k]; mix(); }
  for (let i = 0; i < W; i++) dv.setUint32(i * 4, x[i], true);
  return pbkdf2(pass, first, size);
}
/** user: името в приложението; world: id от GET /world. → 64 шестнайсетични знака */
const hex = (a) => [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
const master = (user, pass) => scrypt(utf8(pass.normalize('NFC')), utf8('zemia681:' + user.normalize('NFC').toLowerCase()));
export const worldKey = (user, pass, world) => hex(hmac(master(user, pass), utf8('world:' + world)));
/** За браузъра: ключът за света и ключът за списъка с приятели (desktop/accounts.js forWorld, forFriends). */
export function webKeys(user, pass, world) { const m = master(user, pass); return { world: hex(hmac(m, utf8('world:' + world))), friends: hex(hmac(m, utf8('priyateli'))) }; }
