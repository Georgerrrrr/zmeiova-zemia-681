#!/usr/bin/env python3
"""Веждите на MakeHuman (CC0 1.0) върху разгъвката на главата (faceU в models-human.js): шейдърът ги рисува направо в кожата.
  python3 -I tools/lica/vezhdi.py <папка makehuman/data от пакета makehuman-data> <base.obj от изходния код>
Изход client/assets/hd/brow.webp: осем вида в две редици по четири колони, само покритие, обърнато (черното е косъм). Прозорецът в разгъвката е U 0..0.36, V 0.05..0.30 (същите числа са в models-mat.js)."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
D, B = Path(sys.argv[1]), Path(sys.argv[2]); OUT = Path(__file__).resolve().parents[2] / 'client/assets/hd/brow.webp'
W, H, U1, V0, V1 = 512, 256, .36, .05, .30; KIND = [8, 4, 12, 3, 1, 11, 2, 10]  # мъже: гъста, права, рошава, свъсена; жени: мека, фина, извита, пухкава
V = np.array([[float(x) for x in l.split()[1:4]] for l in open(B) if l[:2] == 'v ']); TZ = np.load(D / 'targets.npz')
for n in ('caucasian-male-young', 'universal-male-young-averagemuscle-averageweight'): V[TZ[f'targets/macrodetails/{n}.index']] += TZ[f'targets/macrodetails/{n}.vector'] * 1e-3
import json, struct
b = (OUT.parents[1] / 'models/human.bin').read_bytes(); n = struct.unpack('<I', b[:4])[0]; J = json.loads(b[4:4 + n]); hp = np.frombuffer(b, '<i2', J['hv'] * 3, 4 + n + J['hp'][0]).reshape(-1, 3) / 12000.
ids = np.arange(13380); ids = ids[V[ids, 1] > V[ids, 1].max() - 4]; s, t = .10653, np.array([0, -.8661, -.0436])
for _ in range(6):  # същото наместване като в skin.py
    Q = V[ids] * s + t; j = np.concatenate([((c[:, None] - Q[None]) ** 2).sum(2).argmin(1) for c in np.array_split(hp, 8)]); e = np.linalg.norm(hp - Q[j], axis=1); w = e <= np.quantile(e, .8); A, Y = V[ids[j[w]]], hp[w]; ma, my = A.mean(0), Y.mean(0); s = ((A - ma) * (Y - my)).sum() / ((A - ma) ** 2).sum(); t = my - ma * s; t[0] = 0
print('грешка мм', np.median(e) * 1e3); fu = lambda x, z: .55 * (np.arctan(x / .1) + np.sign(x) * np.maximum(0, .05 - z) * 8); out = np.full((H * 2, W * 4), 255, np.uint8)
for k, id in enumerate(KIND):
    d = D / f'eyebrows/eyebrow{id:03d}'; rows, sc, go = [], {}, False
    for l in open(next(d.glob('*.mhclo'))):
        a = l.split()
        if a and a[0] in ('x_scale', 'y_scale', 'z_scale'): sc[a[0][0]] = (int(a[1]), int(a[2]), float(a[3]))
        if go and a and a[0].isdigit(): rows.append([float(x) for x in a] if len(a) >= 9 else [float(a[0])] * 3 + [1, 0, 0, 0, 0, 0])
        elif go and rows: break
        if a and a[0] == 'verts': go = True
    R = np.array(rows); ax = np.array([abs(V[sc[c][0], i] - V[sc[c][1], i]) / sc[c][2] for i, c in enumerate('xyz')]); P = ((V[R[:, :3].astype(int)] * R[:, 3:6, None]).sum(1) + R[:, 6:9] * ax) * s + t
    z = np.load(next(d.glob('*.npz'))); im = np.asarray(Image.open(next(d.glob('*.png'))).convert('RGBA'), float) / 255; T = im.shape[0]; al = im[..., 3] * (1 - .5 * im[..., :3].mean(2)); best = np.zeros((H, W))
    for f, uf in zip(z['fvert'], z['fuvs']):
        for q in ((0, 1, 2), (0, 2, 3)):
            p = P[f[list(q)]]; uv = z['texco'][uf[list(q)]]
            if p[:, 0].min() < -.004: continue
            xs = fu(p[:, 0], p[:, 2]) / U1 * W; ys = (V1 - p[:, 1] * 5) / (V1 - V0) * H; D2 = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
            x0, x1, y0, y1 = int(max(0, xs.min())), int(min(W - 1, xs.max()) + 1), int(max(0, ys.min())), int(min(H - 1, ys.max()) + 1)
            if abs(D2) < 1e-9 or x0 >= x1 or y0 >= y1: continue
            gx, gy = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1)); g, h = gx + .5, gy + .5; a = ((ys[1] - ys[2]) * (g - xs[2]) + (xs[2] - xs[1]) * (h - ys[2])) / D2; c = ((ys[2] - ys[0]) * (g - xs[2]) + (xs[0] - xs[2]) * (h - ys[2])) / D2; r = 1 - a - c; m = (a > -.001) & (c > -.001) & (r > -.001)
            tx, ty = (a * uv[0, 0] + c * uv[1, 0] + r * uv[2, 0]) * T - .5, (1 - (a * uv[0, 1] + c * uv[1, 1] + r * uv[2, 1])) * T - .5; i, jj = np.floor(tx).astype(int), np.floor(ty).astype(int); fx, fy = tx - i, ty - jj; S = lambda y, x: al[np.clip(y, 0, T - 1), np.clip(x, 0, T - 1)]
            v = (S(jj, i) * (1 - fx) + S(jj, i + 1) * fx) * (1 - fy) + (S(jj + 1, i) * (1 - fx) + S(jj + 1, i + 1) * fx) * fy; best[y0:y1, x0:x1][m] = np.maximum(best[y0:y1, x0:x1], v)[m]
    print(id, best.max().round(2), best.mean().round(3)); out[(k // 4) * H:(k // 4 + 1) * H, (k % 4) * W:(k % 4 + 1) * W] = 255 - (best.clip(0, 1) * 255).astype(np.uint8)
Image.fromarray(out).convert('RGB').save(OUT, quality=88, method=6); print(OUT.stat().st_size // 1024, 'KB')
