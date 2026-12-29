#!/usr/bin/env python3
"""Истинска кожа от снимките на MakeHuman (CC0 1.0) върху разгъвката на НАШАТА глава (faceU в models-human.js).
  python3 tools/lica/skin.py <папка makehuman/data с текстурите> <папка makehuman/data с 3dobjs и targets>
Шест слоя един под друг: мъж млад, среден, стар, после жена. Изход в client/assets/hd:
  face-c{1,2}.webp  цвят като дял от средния тен (половината е 1), та всеки народ и избран тен пак оцветява кожата
  face-n{1,2}.webp  RG релеф от истинските бръчки, B мазнина
  Седмият слой на face-c е снимка на око: ирисът е сив, оцветява го избраният цвят."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'skin'))
D, B = Path(sys.argv[1]), Path(sys.argv[2]); ROOT = Path(__file__).resolve().parents[2]; OUT = ROOT / 'client/assets/hd'; F = np.float32
S = 1024; U0, V0, SU, SV = -1.15, -1.15, 2.3, 1.75  # прозорецът; същите числа са в models-mat.js
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); g = lambda x, s: np.exp(-(x / s) ** 2)
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - .055)
def blur(a, r):
    if r <= 0: return a
    n = int(np.ceil(3 * r)); k = np.exp(-(np.arange(-n, n + 1) / r) ** 2 / 2); k /= k.sum()
    for ax in (0, 1):
        p = np.pad(a, [(n, n) if i == ax else (0, 0) for i in range(a.ndim)], 'edge'); o = np.zeros_like(a, F)
        for i, w in enumerate(k): o += w * np.take(p, np.arange(i, i + a.shape[ax]), ax)
        a = o
    return a
# ---- основната глава на MakeHuman, наместена върху нашата (числата са от bake.py) ----
V, VT, T, cur = [], [], [], ''
for l in open(B / '3dobjs/base.obj'):
    if l[:2] == 'v ': V.append([float(x) for x in l.split()[1:4]])
    elif l[:3] == 'vt ': VT.append([float(x) for x in l.split()[1:3]])
    elif l[:2] == 'g ': cur = l.split()[1]
    elif l[:2] == 'f ' and cur == 'body': f = [tuple(int(i) - 1 for i in x.split('/')[:2]) for x in l.split()[1:]]; T += [(f[0], f[i], f[i + 1]) for i in range(1, len(f) - 1)]
V = np.array(V); VT = np.array(VT)
for n in ('caucasian-male-young', 'universal-male-young-averagemuscle-averageweight'):
    for l in open(B / f'targets/macrodetails/{n}.target'):
        a = l.split()
        if len(a) == 4 and a[0] != '#': V[int(a[0])] += [float(x) for x in a[1:]]
import json, struct
b = (ROOT / 'client/assets/models/human.bin').read_bytes(); n = struct.unpack('<I', b[:4])[0]; H = json.loads(b[4:4 + n]); hp = np.frombuffer(b, '<i2', H['hv'] * 3, 4 + n + H['hp'][0]).reshape(-1, 3) / 12000.
ids = np.unique([v for t in T for v, _ in t]); ids = ids[V[ids, 1] > V[ids, 1].max() - 4]; s, t = .10653, np.array([0, -.8661, -.0436])
for _ in range(6):
    Q = V[ids] * s + t; j = np.concatenate([((c[:, None] - Q[None]) ** 2).sum(2).argmin(1) for c in np.array_split(hp, 8)]); e = np.linalg.norm(hp - Q[j], axis=1); w = e <= np.quantile(e, .8); A, Y = V[ids[j[w]]], hp[w]; ma, my = A.mean(0), Y.mean(0); s = ((A - ma) * (Y - my)).sum() / ((A - ma) ** 2).sum(); t = my - ma * s; t[0] = 0
print('грешка мм', np.median(e) * 1e3); P = V * s + t
fu = lambda x, z: .55 * (np.arctan(x / .1) + np.sign(x) * np.maximum(0, .05 - z) * 8)
X = (fu(P[:, 0], P[:, 2]) - U0) / SU * S; Yp = (P[:, 1] * 5 - V0) / SV * S; UV = np.zeros((S, S, 2), F); PO = np.zeros((S, S, 3), F); key = np.full((S, S), -9., F)
for tr in T:
    v = [q[0] for q in tr]; uv = VT[[q[1] for q in tr]]; p = P[v]
    if p[:, 1].min() < -.27: continue
    xs, ys = X[v], Yp[v]
    if np.ptp(xs) > S * .3: continue
    nr = np.cross(p[1] - p[0], p[2] - p[0]); c = p.mean(0)
    if nr[0] * c[0] + nr[2] * (c[2] + .01) + nr[1] * c[1] * .5 < 0: continue  # вътрешността на устата, носа и клепачите
    x0, x1, y0, y1 = int(max(0, xs.min())), int(min(S - 1, xs.max()) + 1), int(max(0, ys.min())), int(min(S - 1, ys.max()) + 1); D2 = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
    if x0 >= x1 or y0 >= y1 or abs(D2) < 1e-9: continue
    gx, gy = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1)); a = ((ys[1] - ys[2]) * (gx - xs[2]) + (xs[2] - xs[1]) * (gy - ys[2])) / D2; q = ((ys[2] - ys[0]) * (gx - xs[2]) + (xs[0] - xs[2]) * (gy - ys[2])) / D2; r = 1 - a - q
    po = a[..., None] * p[0] + q[..., None] * p[1] + r[..., None] * p[2]; k = np.hypot(po[..., 0], po[..., 2]); m = (a > -.01) & (q > -.01) & (r > -.01) & (k > key[y0:y1, x0:x1])
    UV[y0:y1, x0:x1][m] = (a[..., None] * uv[0] + q[..., None] * uv[1] + r[..., None] * uv[2])[m]; PO[y0:y1, x0:x1][m] = po[m]; key[y0:y1, x0:x1][m] = k[m]
ok = key > -8; print('покрито', ok.mean())
def fill(a):
    lv = [(a * ok[..., None], ok.astype(F))]
    while lv[-1][0].shape[0] > 2: A, m = lv[-1]; h = A.shape[0] // 2; lv.append((A.reshape(h, 2, h, 2, -1).mean((1, 3)), m.reshape(h, 2, h, 2).mean((1, 3))))
    A, m = lv[-1]; f = A / np.maximum(m, 1e-6)[..., None]
    for A, m in lv[-2::-1]: f = np.repeat(np.repeat(f, 2, 0), 2, 1); f = np.where((m > 0)[..., None], A / np.maximum(m, 1e-6)[..., None], f)
    return f
PO = fill(PO); y, x = np.mgrid[0:S, 0:S].astype(F); v = (V0 + (y + .5) / S * SV); u = U0 + (x + .5) / S * SU; yy = v / 5; ax = np.abs(PO[..., 0]); z = PO[..., 2]
ex, ey = ax - .0313, yy - .0098; lipz = smooth(.030, .024, ax) * smooth(.0115, .0085, np.abs(yy + .0675)) * (z > .05); eyez = np.hypot(ex * .80, ey * 1.4)
hl = .066 - smooth(.03, .075, ax) * .045 + smooth(.05, -.05, z) * -.11; scalp = np.maximum(smooth(hl - .030, hl - .008, yy), smooth(.045, .020, z) * smooth(-.03, .0, yy) * smooth(.082, .078, ax)); neck = smooth(-.125, -.185, yy)
face = (ax < .055) & (yy > -.095) & (yy < .04) & (z > .055) & (lipz < .05) & (eyez > .024) & ok
nose = g(ax, .0135) * g(yy + .030, .019); chin = g(ax, .016) * g(yy + .094, .010); oil0 = .34 + .52 * nose + .34 * g(ax, .030) * g(yy - .046, .020) + .24 * chin + .20 * g(eyez, .016) + .22 * g(ax, .004) * g(yy + .010, .02) + .10 * g(ax - .036, .016) * g(yy + .026, .019)
dU = np.maximum(np.linalg.norm(np.gradient(blur(PO, 3), axis=1), axis=2), 1.5e-4); dV = np.maximum(np.linalg.norm(np.gradient(blur(PO, 3), axis=0), axis=2), 1.5e-4)
C, N = [], []
for f, kh, neutral in (('young_lightskinned_male_diffuse3', .5, .20), ('middleage_lightskinned_male_diffuse2', .8, .15), ('old_lightskinned_male_diffuse', 1.15, .10), ('young_lightskinned_female_diffuse3', .35, .15), ('middleage_lightskinned_female_diffuse', .8, .1), ('old_lightskinned_female_diffuse', 1.15, .1)):
    im = Image.open(D / f'skins/textures/{f}.png').convert('RGB'); W = im.size[0]; c0 = W * 5 // 8; crop = im.crop((c0, 0, W, W)); K = 2; I = np.asarray(crop.resize((crop.size[0] * K, W * K), Image.LANCZOS), F) / 255
    px = UV[..., 0] * W * K - c0 * K - .5; py = (1 - UV[..., 1]) * W * K - .5; i, j = np.floor(px).astype(int), np.floor(py).astype(int); a, q = (px - i)[..., None], (py - j)[..., None]; at = lambda j, i: lin(I[np.clip(j, 0, I.shape[0] - 1), np.clip(i, 0, I.shape[1] - 1)])
    L = (at(j, i) * (1 - a) + at(j, i + 1) * a) * (1 - q) + (at(j + 1, i) * (1 - a) + at(j + 1, i + 1) * a) * q; L = fill(L.astype(F)); m = L[face].mean(0); R = L / m
    lum = R @ np.array([.3, .5, .2], F); lo = blur(lum, 14); hf = np.clip(lum / np.maximum(lo, .05), .6, 1.4)[..., None]
    big = np.maximum(blur(R, 40), .3); far = np.maximum(neutral + .15, smooth(.085, .035, z))[..., None]; R = R * (1 - far + far / big); br = (.65 * smooth(.016, .022, yy) * smooth(.050, .040, yy) * smooth(.004, .012, ax) * smooth(.068, .056, ax))[..., None]; R = R * (1 - br + br / np.maximum(blur(R, 16), .3))  # снимковото осветление се изравнява малко
    flat = 1 + (hf - 1) * .22; w = np.maximum(scalp, neck)[..., None]; R = R * (1 - w) + flat * w
    if 'female' not in f: be = (smooth(-.050, -.075, yy) * (1 - lipz))[..., None]; R = R * (1 - .10 * be)
    R = np.clip(R, .12, 1.95); C.append(srgb(R * .5))
    h = np.log(np.maximum(lum, .08)); h = blur(h, .7) - blur(h, 7); h = np.clip(h, -.30, .16) * (1 - scalp * .8) * (1 - .75 * smooth(.0165, .0125, eyez)) * (1 - .6 * g(ax, .012) * g(yy + .0457, .005)); h *= 1.35e-3 * kh
    sx, sy = np.gradient(h, axis=1) / dU, np.gradient(h, axis=0) / dV; print(f, 'среден', srgb(m).round(3), 'наклон 99%', np.percentile(np.hypot(sx, sy)[ok], 99).round(3))
    age = f[0] == 'o'; N.append(np.stack([.5 - sx / 1.6, .5 - sy / 1.6, np.clip((oil0 * (.85 if age else 1) + .10 * (hf[..., 0] - 1)), 0, 1)], -1))
def save(name, L, sz, q):
    a = np.concatenate([np.asarray(Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)).resize((sz, sz), Image.LANCZOS)) for x in L]); Image.fromarray(a).save(OUT / name, quality=q, method=6); print(name, a.shape, (OUT / name).stat().st_size // 1024, 'KB')
save('face-n2.webp', N, 1024, 88); save('face-n1.webp', N, 512, 88)
# ---- око: дискът от снимката, центърът е зеницата ----
E = np.asarray(Image.open(D / 'eyes/materials/grey_eye.png').convert('RGB'), F) / 255; c = E[600:840, 180:420].mean(2); m = c < .13; yy, xx = np.nonzero(m); cy, cx = yy.mean() + 600, xx.mean() + 180; R = 290; print('око', cx, cy, 'зеница', np.sqrt(m.sum() / np.pi))
im = Image.fromarray((E * 255).astype(np.uint8)).crop((int(cx - R), int(cy - R), int(cx + R), int(cy + R))).resize((512, 512), Image.LANCZOS); C.append(np.asarray(im.resize((S, S), Image.BICUBIC), F)[::-1] / 255); save('face-c2.webp', C, 1024, 90); save('face-c1.webp', C, 512, 90)  # седми слой: окото
if len(sys.argv) > 3: Image.fromarray(np.concatenate([np.concatenate([(np.clip(a, 0, 1) * 255).astype(np.uint8)[::-1] for a in C[:3]], 1), np.concatenate([(np.clip(a, 0, 1) * 255).astype(np.uint8)[::-1] for a in C[3:6]], 1), np.concatenate([(np.clip(a, 0, 1) * 255).astype(np.uint8)[::-1] for a in N[:3]], 1)])).resize((1800, 1800), Image.LANCZOS).save(sys.argv[3])
