#!/usr/bin/env python3
"""Кожа отблизо: картите на лицето (пори, бръчици, устни, зачервяване) в разгъвката на главата и плочката за тялото.
Лицето е общо за всички герои: разгъвката идва от основната мъжка глава в human.bin (faceU в models-human.js),
затова порите и гънките следват носа, устните и клепачите на всяко лице. Само numpy и Pillow, без чужди картинки.
  python3 tools/skin/bake.py [--fast]
Изход в client/assets/hd: face-a{1,2}.webp  RG фин релеф, B кухини, A устни   (1024 и 2048)
                          face-b{1,2}.webp  RG бръчки, B кръв под кожата, A мазнина (512 и 1024)
                          chars-17-{c,n}{1,2}.webp  плочката за тяло и ръце"""
import json, struct, sys, time
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]; OUT = ROOT / 'client/assets/hd'; FAST = '--fast' in sys.argv
U0, V0, SPAN = -.55, -.62, 1.1  # прозорецът в разгъвката: същите числа стоят в models-mat.js (FACEW)
SLOPE = .55                     # най-големият наклон, който се събира в канала
S = 1024 if FAST else 2048
F = np.float32

def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def g(x, s): return np.exp(-(x / s) ** 2)

# ---------- шум ----------
def h3(i, j, k, s):
    n = (i.astype(np.int64) * 73856093 ^ j.astype(np.int64) * 19349663 ^ k.astype(np.int64) * 83492791 ^ s * 2654435761) & 0xffffffff
    n = (n ^ (n >> 15)) * 0x2c1b3c6d & 0xffffffff; n = (n ^ (n >> 12)) * 0x297a2d39 & 0xffffffff; return (n ^ (n >> 15)).astype(np.uint32)
def rf(h, k=0): return ((h >> (k * 10)) & 1023).astype(F) / 1023
def vnoise(P, f, s, per=None):
    Q = P * f; I = np.floor(Q); T = (Q - I).astype(F); T = T * T * (3 - 2 * T); I = I.astype(np.int32); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                C = [I[..., 0] + a, I[..., 1] + b, I[..., 2] + c]
                if per: C = [C[0] % per, C[1] % per, C[2]]
                r = r + rf(h3(*C, s)) * (T[..., 0] if a else 1 - T[..., 0]) * (T[..., 1] if b else 1 - T[..., 1]) * (T[..., 2] if c else 1 - T[..., 2])
    return r * 2 - 1
def fbm(P, f, s, o=4, per=None): return sum(vnoise(P, f * 2 ** i, s + i * 17, per and per * 2 ** i) * .5 ** i for i in range(o)) / 1.6
def cell(P, f, s, per=None):
    """Най-близките две точки: F1, F2 (в дялове от клетката) и случайното число на първата."""
    out = [np.empty(P.shape[:-1], F) for _ in range(3)]
    for r in range(0, P.shape[0], 128):
        Q = P[r:r + 128] * f; I = np.floor(Q).astype(np.int32); T = (Q - I).astype(F); f1 = np.full(T.shape[:-1], 9, F); f2 = f1.copy(); id_ = np.zeros_like(f1)
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for c in (-1, 0, 1):
                    C = [I[..., 0] + a, I[..., 1] + b, I[..., 2] + c]
                    if per: C = [C[0] % per, C[1] % per, C[2]]
                    h = h3(*C, s); d = (a + rf(h) - T[..., 0]) ** 2 + (b + rf(h, 1) - T[..., 1]) ** 2 + (c + rf(h, 2) - T[..., 2]) ** 2
                    m = d < f1; f2 = np.where(m, f1, np.minimum(f2, d)); id_ = np.where(m, rf(h3(*C, s + 7)), id_); f1 = np.where(m, d, f1)
        out[0][r:r + 128] = np.sqrt(f1); out[1][r:r + 128] = np.sqrt(f2); out[2][r:r + 128] = id_
    return out
def blur(a, r):
    if r < 1: return a
    k = np.exp(-(np.arange(-3 * r, 3 * r + 1) / r) ** 2 / 2); k /= k.sum(); n = len(k) // 2
    for ax in (0, 1):
        p = np.pad(a, [(n, n) if i == ax else (0, 0) for i in range(a.ndim)], 'edge'); o = np.zeros_like(a, F)
        for i, w in enumerate(k): o += w * np.take(p, np.arange(i, i + a.shape[ax]), ax)
        a = o
    return a

# ---------- главата върху разгъвката ----------
def head():
    b = (ROOT / 'client/assets/models/human.bin').read_bytes(); n = struct.unpack('<I', b[:4])[0]; H = json.loads(b[4:4 + n]); q = lambda k, t: np.frombuffer(b, t, H[k][1], 4 + n + H[k][0])
    N = H['hv']; P = q('hp', '<i2').reshape(-1, N, 3)[0] / 12000; T = q('hi0', '<u2').reshape(-1, 3).astype(int)
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); vn = np.zeros((N, 3))
    for k in range(3): np.add.at(vn, T[:, k], fn)
    vn /= np.linalg.norm(vn, axis=1)[:, None] + 1e-12
    # засенчване от самото лице: лъчи от всеки връх към триъгълниците
    R = np.random.default_rng(3); D = R.normal(size=(96, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; A0 = P[T[:, 0]]; e1 = P[T[:, 1]] - A0; e2 = P[T[:, 2]] - A0; ao = np.ones(N)
    front = np.where((P[:, 2] > .02) & (P[:, 1] > -.13) & (P[:, 1] < .1))[0]
    hit = np.zeros(N); tot = np.zeros(N)
    for d in D:
        w = vn[front] @ d; on = front[w > .05]; ww = w[w > .05]; pv = np.cross(d, e2); det = (e1 * pv).sum(1); ok = np.abs(det) > 1e-12; inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
        O = P[on] + vn[on] * .0006; tv = O[:, None] - A0[None]; u = (tv * pv).sum(2) * inv; qv = np.cross(tv, e1[None]); v = (qv @ d) * inv; t = (qv * e2).sum(2) * inv
        h = ((u > 0) & (v > 0) & (u + v < 1) & (t > .0004) & (t < .045) & ok).any(1); np.add.at(hit, on, h * ww); np.add.at(tot, on, ww)
    ao = 1 - hit / np.maximum(tot, 1e-6)
    x, z = P[:, 0], P[:, 2]; X = (.55 * (np.arctan(x / .1) + np.sign(x) * np.maximum(0, .05 - z) * 8) - U0) / SPAN * S; Y = (P[:, 1] * 5 - V0) / SPAN * S
    att = np.concatenate([P, ao[:, None]], 1).astype(F); G = np.zeros((S, S, 4), F); zb = np.full((S, S), -9., F)
    for a, c, d in T:
        xs, ys = X[[a, c, d]], Y[[a, c, d]]
        if np.ptp(xs) > S / 2: continue
        x0, x1, y0, y1 = int(max(0, xs.min())), int(min(S - 1, xs.max()) + 1), int(max(0, ys.min())), int(min(S - 1, ys.max()) + 1); D2 = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
        if x0 >= x1 or y0 >= y1 or abs(D2) < 1e-9: continue
        gx, gy = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1)); w0 = ((ys[1] - ys[2]) * (gx - xs[2]) + (xs[2] - xs[1]) * (gy - ys[2])) / D2; w1 = ((ys[2] - ys[0]) * (gx - xs[2]) + (xs[0] - xs[2]) * (gy - ys[2])) / D2; w2 = 1 - w0 - w1
        q4 = w0[..., None] * att[a] + w1[..., None] * att[c] + w2[..., None] * att[d]; m = (w0 > -.002) & (w1 > -.002) & (w2 > -.002) & (q4[..., 2] > zb[y0:y1, x0:x1]); G[y0:y1, x0:x1][m] = q4[m]; zb[y0:y1, x0:x1][m] = q4[..., 2][m]
    ok = zb > -8
    # дупките (очи, уста) се запълват от краищата си
    M = ok.astype(F); acc = G * M[..., None]; lv = [(acc, M)]
    while lv[-1][0].shape[0] > 4: a, m = lv[-1]; h = a.shape[0] // 2; lv.append((a.reshape(h, 2, h, 2, 4).mean((1, 3)), m.reshape(h, 2, h, 2).mean((1, 3))))
    a, m = lv[-1]; f = a / np.maximum(m, 1e-6)[..., None]
    for a, m in lv[-2::-1]:
        f = np.repeat(np.repeat(f, 2, 0), 2, 1); f = np.where((m > 0)[..., None], a / np.maximum(m, 1e-6)[..., None], f)
    G = np.where(ok[..., None], G, blur(f, 6)); return G[..., :3], G[..., 3], ok

def slopes(h, dU, dV):
    """Наклон на височината (м) по двете оси на разгъвката, спрямо истинската дължина на повърхността."""
    return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2 / dU, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2 / dV
enc = lambda s, k=SLOPE: np.clip(.5 - s / k / 2, 0, 1)
def save(name, a, q, **k): im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); im.save(OUT / name, quality=q, method=6, **k); print(name, im.size, (OUT / name).stat().st_size // 1024, 'KB', flush=True)
def half(a): h = a.shape[0] // 2; return a.reshape(h, 2, h, 2, -1).mean((1, 3))

def face():
    P, ao, ok = head(); px = SPAN / S; yy, xx = np.mgrid[0:S, 0:S].astype(F); v = (V0 + (yy + .5) * px); u = U0 + (xx + .5) * px
    P = P.astype(F); B = blur(P, 5); dU = np.maximum(np.linalg.norm((np.roll(B, -1, 1) - np.roll(B, 1, 1)) / 2, axis=2), 2e-5); dV = np.maximum(np.linalg.norm((np.roll(B, -1, 0) - np.roll(B, 1, 0)) / 2, axis=2), 2e-5)
    x = .1 * np.tan(np.clip(u / .55, -1.3, 1.3)); ax = np.abs(x); y = v / 5; ex, ey = ax - .0313, y - .0098
    big = fbm(P, 90, 11, 3); mid = fbm(P, 260, 23, 3)
    # устни: крива на горния ръб с „лъка", линията на устата и долният ръб
    k = np.clip(ax / .0249, 0, 1); up = np.where(ax < .0055, -.0606 + .0011 * smooth(0, .0055, ax), -.0595 - .0072 * ((ax - .0055) / .0194).clip(0, 1) ** 1.35); mo = -.0657 - .0011 * k ** 2 + .0006 * g(ax, .003); lo = mo - .0101 * np.sqrt(np.clip(1 - k ** 2.3, 0, 1))
    wob = .00025 * mid; lip = smooth(.0005, -.0005, y - up - wob) * smooth(-.0006, .0006, y - lo - wob) * smooth(1, .96, ax / .0249); seam = g(y - mo, .00055) * smooth(.0262, .0240, ax)
    # области
    nose = g(ax, .0135) * g(y + .030, .019); ala = g(ax - .0135, .006) * g(y + .038, .009); cheek = g(ax - .036, .016) * g(y + .026, .019); brow = smooth(.012, .060, y); chin = g(ax, .016) * g(y + .094, .010); lidz = g(np.hypot(ex * .85, ey * 1.35), .0165); neck = smooth(-.105, -.118, y)
    # ---- пори ----
    amt = (.30 + .95 * nose + .75 * ala + .62 * cheek + .32 * brow + .40 * chin) * (1 - .92 * lidz) * (1 - lip) * (1 - .5 * neck) * (.75 + .5 * big).clip(.3, 1.3)
    warp = P + .00035 * np.stack([vnoise(P, 900, s) for s in (71, 72, 73)], -1)
    f1, _, r1 = cell(warp, 840, 31); pore = -g(f1, .20 + .17 * r1) * (.35 + .65 * r1)
    f1, _, r2 = cell(warp, 1500, 41); pore2 = -g(f1, .30) * r2 * .45
    f1, f2, _ = cell(warp, 1250, 51); net = -g(f2 - f1, .11)  # мрежата от фини линии
    H = 1.75e-4 * amt * pore + 9.0e-5 * amt * pore2 + 2.2e-5 * net * (1 - lip) * (1 + 1.1 * lidz) + 5.0e-5 * mid * (.4 + amt) * (1 - lip) + 7e-5 * big * (1 - lip)
    # ---- клепачи и под очите: тънки дъги ----
    er = np.hypot(ex * .80, ey * 1.25); an = np.arctan2(ey, ex); arcs = np.sin((er + .0004 * mid) * 7200) * g(er - .0150, .0030) * smooth(.0110, .0124, er)
    H += 2.4e-5 * arcs * (.5 + .5 * vnoise(P, 420, 5))
    # ---- устни: отвесни бразди, които се разклоняват ----
    c = x * (1 + .10 * np.sin((y - mo) * 260)) + .0007 * vnoise(P, 330, 61) + .00025 * vnoise(P, 900, 62); ph = c * 1500; cre = np.abs(np.sin(ph + 1.5 * vnoise(P, 150, 63))) ** .45; cre2 = np.abs(np.sin(ph * 2.3 + 2 * vnoise(P, 260, 64))) ** .5
    dl = smooth(0, .0022, mo - y) * .9 + smooth(0, .0022, y - mo) * .6; H += lip * dl * (1.05e-4 * (cre - 1) + 4.5e-5 * (cre2 - 1) + 3.5e-5 * mid)
    edge = g(np.minimum(np.abs(y - up), np.abs(y - lo)), .0009) * smooth(.0249, .021, ax); H += 7e-5 * edge * (1 - lip * .5)  # светлият кант около устните
    H -= 2.6e-4 * seam
    # ---- кухини ----
    def bz(d, a, b): pa = np.stack([ax - a[0], y - a[1]], -1); ab = np.array(b) - np.array(a); t = np.clip((pa @ ab) / (ab @ ab), 0, 1); return np.hypot(pa[..., 0] - ab[0] * t, pa[..., 1] - ab[1] * t), t
    nx, ny = (ax - .0084) * .94 + (y + .0432) * .34, (y + .0432) * .94 - (ax - .0084) * .34; nost = smooth(1.25, .55, np.hypot(nx / .0040, ny / .0019)); da, ta = bz(0, (.0172, -.0325), (.0160, -.0435)); alc = g(da, .0016) * .8
    cav = np.clip(.52 + .48 * smooth(.10, .92, blur(ao, 3)), 0, 1); cav *= 1 - .85 * nost; cav *= 1 - .30 * alc; cav *= 1 - .72 * seam; cav *= 1 - .22 * g(y + .0795, .0024) * smooth(.017, .006, ax)
    cav *= 1 + amt * (.24 * pore + .10 * pore2) ; cav *= 1 + lip * dl * (.20 * (cre - 1) + .08 * (cre2 - 1)); H -= 1.0e-4 * alc
    # ---- бръчки, които идват с годините ----
    W = np.zeros((S, S), F); wn = .0011 * fbm(P, 60, 81, 3)
    for i, (yb, w, a) in enumerate([(.0455, .0011, .8), (.0535, .0012, 1), (.0620, .0012, .95), (.0705, .0011, .7)]): W -= a * g(y + wn * 1.4 - yb - .0022 * np.sin(x * 105 + i * 1.7) + 1.2 * x * x, w * (1 + .5 * vnoise(P, 60, 94))) * smooth(.044 + .003 * i, .018, ax) * (.62 + .55 * vnoise(P, 55, 90 + i)).clip(0, 1.1)
    W -= .75 * g(ax - .0060 - .22 * (y - .022) + wn, .0010) * g(y - .024, .0075)  # между веждите
    W -= .35 * g(y - .0120 + wn, .0009) * g(ax, .0050)
    dx, dy = ax - .0455, y - .0085; r = np.hypot(dx, dy); th = np.arctan2(dy, dx)
    for t0, a in ((.62, .7), (.22, .95), (-.16, 1), (-.52, .8), (-.85, .5)): W -= a * g((th - t0 - wn * 60) * r, .00075) * smooth(.0015, .006, r) * smooth(.021, .010, r) * (dx > 0)
    W -= .8 * g(er - .0205 + wn * .6, .0010) * smooth(.2, -.3, an) * smooth(-3.0, -2.4, an) * .9; W -= .5 * g(er - .0245 + wn, .0011) * smooth(-.1, -.7, an) * smooth(-2.9, -2.2, an)  # торбичките
    d1, t1 = bz(0, (.0180, -.0345), (.0335, -.0710)); W -= 1.1 * g(d1 + wn * .5, .0017) * smooth(-.02, .22, t1) * smooth(1.02, .55, t1)  # от носа към устата
    d2, t2 = bz(0, (.0275, -.0705), (.0300, -.0880)); W -= .7 * g(d2 + wn * .5, .0013) * smooth(-.02, .25, t2) * smooth(1.02, .4, t2)
    for i in range(9): xi = (i - 4) * .0052 + .0012 * np.sin(i * 7.1); W -= .34 * g(x - xi * (1 + (y - up) * 14) + wn * .5, .00045) * smooth(-.0004, .0012, y - up) * smooth(.0072, .003, y - up)  # над горната устна
    f1, f2, _ = cell(P * [1, 1.35, 1] + .0022 * np.stack([vnoise(P, 200, s) for s in (74, 75, 76)], -1), 330, 95); W -= .17 * g(f2 - f1, .22) * (.35 + .8 * cheek + .5 * lidz + .4 * chin) * (1 - lip) * (.6 + .6 * vnoise(P, 90, 96)).clip(0, 1)
    for yb in (-.128, -.139): W -= .7 * g(y - yb + wn * 2 - 2.2 * x * x, .0014)
    W *= 1 - lip * .8; HW = 3.0e-4 * W
    # ---- кръв под кожата ----
    ear = smooth(.36, .50, np.abs(u)); red = .55 * nose + .40 * ala + .20 * cheek + .20 * chin + .30 * g(np.hypot(ex * .85, ey * 1.3) - .0135, .0040) + .5 * ear - .34 * brow - .22 * g(ax, .03) * g(y + .055, .006) - .18 * neck
    f1, f2, _ = cell(P + .002 * np.stack([vnoise(P, 200, s) for s in (77, 78, 79)], -1), 300, 97); red += .07 * g(f2 - f1, .09) * (nose + cheek * .7) + .09 * fbm(P, 150, 98, 4) + .08 * big
    red = red * (1 - lip) + lip * (.25 + .25 * vnoise(P, 500, 99)); oil = (.20 + .62 * nose + .40 * g(ax, .030) * g(y - .046, .020) + .30 * chin + .22 * lidz + .24 * g(ax, .004) * g(y + .010, .02) + .10 * cheek + .16 * big).clip(0, 1) * (1 - lip) + lip * .8
    # ---- краищата преливат в плочката ----
    e = smooth(.53, .47, np.abs(u)) * smooth(-.61, -.55, v) * smooth(.475, .42, v)
    sx, sy = slopes(H, dU, dV); wx, wy = slopes(HW, dU, dV)
    print('наклон 99%:', np.percentile(np.abs(sx), 99), np.percentile(np.abs(wx), 99))
    A = np.stack([enc(sx * e), enc(sy * e), 1 - (1 - cav) * e, .5 + .5 * lip], -1); Bm = np.stack([enc(wx * e, .8), enc(wy * e, .8), .5 + .5 * np.clip(red, -1, 1) * e, .5 + .5 * oil * e], -1)
    if FAST: save('face-a2.webp', A, 90, alpha_quality=90); save('face-b2.webp', half(Bm), 88, alpha_quality=80); return
    save('face-a2.webp', A, 90, alpha_quality=85); save('face-a1.webp', half(A), 90, alpha_quality=80); save('face-b2.webp', half(Bm), 90, alpha_quality=75); save('face-b1.webp', half(half(Bm)), 90, alpha_quality=75)

def body():
    """Плочка за тялото, 17 см: ромбоидна мрежа от фини линии, редки косъмчета и пори; без едри петна, че се повтарят."""
    n = 1536; T = .17; q = (np.arange(n) + .5) / n; P = np.stack([*np.meshgrid(q, q), np.full((n, n), .5)], -1).astype(F)
    w = P + .0035 * np.stack([vnoise(P, 24, 5, 24), vnoise(P, 24, 6, 24), 0 * P[..., 0]], -1); f1, f2, r = cell(w, 150, 3, 150); net = -g(f2 - f1, .16); f1b, f2b, _ = cell(w, 64, 4, 64); net2 = -g(f2b - f1b, .06)
    p1, _, pr = cell(w, 72, 8, 72); pore = -g(p1, .11) * (pr > .45); lum = vnoise(P, 40, 9, 40); h = 2.6e-5 * net + 3.4e-5 * net2 + 6.5e-5 * pore + 3e-5 * lum + 2.0e-5 * vnoise(P, 300, 12, 300)
    d = T / n; sx, sy = slopes(h, d, d); rg = .50 - .05 * lum + .10 * -net2 + .08 * vnoise(P, 90, 13, 90); m = fbm(P, 6, 14, 4, 6); m2 = fbm(P, 10, 15, 4, 10); cav = 1 + .05 * net + .05 * net2 + .20 * pore
    c = np.stack([.965 + .025 * m, .945 + .030 * m - .030 * m2, .935 + .030 * m - .038 * m2], -1) * cav[..., None]; N = np.stack([enc(sx, 1), enc(sy, 1), rg], -1)
    for lv, sz in ((2, 1536), (1, 1024)):
        for t, a, ql in (('c', c, 88), ('n', N, 90)):
            im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); im = im if sz == n else im.resize((sz, sz), Image.LANCZOS); im.save(OUT / f'chars-17-{t}{lv}.webp', quality=ql, method=6); print(f'chars-17-{t}{lv}', (OUT / f'chars-17-{t}{lv}.webp').stat().st_size // 1024, 'KB')

t = time.time()
if '--body' not in sys.argv: face()
if '--face' not in sys.argv: body()
print(f'{time.time() - t:.0f} s')
