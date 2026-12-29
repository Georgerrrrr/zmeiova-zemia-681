#!/usr/bin/env python3
"""Окото, рисувано изцяло от код (собствено): python3 tools/lica/oko.py  →  client/assets/hd/eye.webp, 1024x512.
Ляво: дискът на ириса (радиус 0.47 от страната, зеницата е 0.30 от него). R яркост на влакната, G кехлибарен пояс и петна, B височина.
Дясно: бялото в прозорец ±1.25 радиана. R жилки, G петна, B по-дебелите съдове в дълбокото."""
import numpy as np
from pathlib import Path
from PIL import Image, ImageFilter
OUT = Path(__file__).resolve().parents[2] / 'client/assets/hd/eye.webp'; rng = np.random.default_rng(681)
A, R = 4096, 400; r = np.linspace(0, 1, R)[:, None]; sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def noise(n, k, amp=1):  # гладък шум по кръга: n ъгъла, k честота
    t = np.arange(n) / n * k; i = t.astype(int); f = t - i; f = f * f * (3 - 2 * f); v = rng.random(k); return (v[i % k] * (1 - f) + v[(i + 1) % k] * f - .5) * 2 * amp
coll = .27 + noise(A, 23, .030) + noise(A, 71, .016); C = coll[None, :]
def strands(n, w0, w1, r0, r1, wob, br):
    H = np.zeros((R, A)); rr = r[:, 0]
    for _ in range(n):
        a0 = rng.random() * A; a = a0 + wob * (np.sin(rr * rng.uniform(3, 9) + rng.random() * 6.3) + .5 * np.sin(rr * rng.uniform(11, 22) + rng.random() * 6.3)) + (rng.random() - .5) * wob * 3 * rr
        s0, s1 = r0 + rng.uniform(-.05, .05), r1 + rng.uniform(-.12, .05); e = sm(s0, s0 + .05, rr) * (1 - sm(s1 - .10, s1, rr)) * rng.uniform(*br); w = (w0 + (w1 - w0) * rr) * rng.uniform(.6, 1.5); W = int(w.max() * 3) + 1; o = np.arange(-W, W + 1); i = np.floor(a).astype(int)[:, None] + o; g = np.exp(-((i - a[:, None]) / w[:, None]) ** 2) * e[:, None]
        k = i % A; J = np.arange(R)[:, None]; H[J, k] = np.maximum(H[J, k], g) * .75 + (H[J, k] + g) * .25
    return H
deep = strands(1500, 7, 9, -.1, 1.1, 26, (.25, .75)); top = strands(520, 6, 11, .24, .98, 44, (.45, 1.)); pup = strands(620, 6, 7, -.1, .31, 9, (.4, 1.))
Zp = 1 - sm(-.012, .030, r - C); H = .50 * deep + .62 * top * (1 - Zp) + .55 * pup * Zp; ridge = np.exp(-((r - C) / .022) ** 2); H += .30 * ridge * (.5 + .5 * top)
aa = np.arange(A)[None, :]
cr = np.zeros((R, A))
for _ in range(46):  # крипти: вдлъбнатини между влакната край пояса
    c, q = rng.random() * A, rng.uniform(.28, .60) if rng.random() < .75 else rng.uniform(.6, .88); d = (aa - c + A / 2) % A - A / 2; cr = np.maximum(cr, np.exp(-np.clip((np.abs(d) / rng.uniform(26, 74)) ** 2 + (np.abs(r - q) / rng.uniform(.035, .085)) ** 2, 0, 30) ** 1.6) * rng.uniform(.35, .95))
fur = sum(np.exp(-((r - q - noise(A, 9, .018)[None]) / .009) ** 2) * sm(-.1, .5, noise(A, 7)[None]) for q in (.66, .75, .83, .90)); tone = 1 + noise(A, 11, .10)[None] + noise(A, 37, .08)[None]
H = H * (1 - .55 * cr) - .10 * fur; alb = (.30 + .72 * H) * tone * (1 - .50 * cr) * (1 + .10 * np.exp(-((r - .5) / .2) ** 2)); alb *= 1 - .75 * (1 - sm(0, .035, r + noise(A, 90, .012)[None]))
amb = np.exp(-(np.maximum(r - C, 0) / (.13 + noise(A, 31, .05)[None])) ** 2) * sm(-.02, .10, r) * (.75 + .35 * top)
for _ in range(9): c, q, w = rng.random() * A, rng.uniform(.35, .9), rng.uniform(10, 34); d = (aa - c + A / 2) % A - A / 2; amb = np.maximum(amb, .8 * np.exp(-(d / w / 1.6) ** 2 - ((r - q) / (w / 900)) ** 2))
S, K = 512, 3; y, x = (np.mgrid[0:S * K, 0:S * K] + .5) / (S * K) * 2 - 1; q = np.hypot(x, y) / .94; an = (np.arctan2(y, x) / (2 * np.pi) % 1) * A; v = np.clip((q - .30) / .70, 0, 1) * (R - 1); i, j = np.floor(an).astype(int), np.minimum(np.floor(v).astype(int), R - 2); fx, fy = an - i, v - j
pol = lambda T: ((T[j, i % A] * (1 - fx) + T[j, (i + 1) % A] * fx) * (1 - fy) + (T[j + 1, i % A] * (1 - fx) + T[j + 1, (i + 1) % A] * fx) * fy).reshape(S, K, S, K).mean((1, 3))
m = alb[20:380].mean(); iris = np.stack([np.clip(pol(alb) / m * .5, 0, 1), np.clip(pol(amb), 0, 1), np.clip(pol(H) * .62, 0, 1)], -1)
def vessels(n, w, seed):  # съдове: криволичат от ъглите към ириса и се разклоняват
    g = np.random.default_rng(seed); Z = np.zeros((S * 2, S * 2)); yy, xx = np.mgrid[-6:7, -6:7]
    def walk(p, a, w, L, dep):
        c = 0.
        for t in range(L):
            c = c * .86 + g.normal() * .036; a += c * .55; to = np.arctan2(-p[1], -p[0]); a += np.sin(to - a) * .045; p = p + np.array([np.cos(a), np.sin(a)]) * .0042; rr = np.hypot(*p)
            if rr < .50 or np.abs(p).max() > 1.2: return
            k = w * (1 - .75 * t / L); X, Y = (p + 1.25) / 2.5 * S * 2; I, J = int(X), int(Y); b = np.exp(-(((xx - (X - I)) ** 2 + (yy - (Y - J)) ** 2) / (2 * k * k))) * min(1, k * 1.1) * sm(.48, .80, rr); Z[J - 6:J + 7, I - 6:I + 7] = np.maximum(Z[J - 6:J + 7, I - 6:I + 7], b)
            if dep and g.random() < .022: walk(p.copy(), a + g.choice([-1, 1]) * g.uniform(.35, .8), k * .7, int(L * .55), dep - 1)
    for _ in range(n): s = g.choice([-1, 1]); f = g.normal() * .42; walk(np.array([s * np.cos(f), np.sin(f)]) * 1.16, np.arctan2(-np.sin(f), -s * np.cos(f)) + g.normal() * .35, w * g.uniform(.6, 1.2), int(g.uniform(70, 190)), 2)
    return Z.reshape(S, 2, S, 2).mean((1, 3))
bl = lambda a, q: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(q)), float) / 255
spot = bl(rng.random((S, S)), 14); spot = np.clip((spot - spot.mean()) / spot.std() * .18 + .5, 0, 1); scl = np.stack([np.clip(vessels(58, .95, 3), 0, 1), spot, bl(vessels(12, 2.3, 8), 2.2)], -1)
im = np.concatenate([iris, scl], 1); Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)).save(OUT, quality=93, method=6); print(OUT.stat().st_size // 1024, 'KB', iris[..., 0].std())
