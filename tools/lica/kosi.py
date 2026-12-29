# Пече моделираните прически на MakeHuman (CC0) в client/assets/models/kosi.bin: мрежа за мъж и за жена + неутрална текстура (яркост и прозрачност), която приема всеки цвят.
# python3 -I tools/lica/kosi.py <папка на изходния код makehuman/data> <папка data от пакета makehuman-data>
import numpy as np, json, struct, sys, os, io
from PIL import Image, ImageFilter
D, H = sys.argv[1:3]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../client/assets/models/kosi.bin'); N = 1024
NAMES = ['short01', 'short02', 'short03', 'short04', 'bob01', 'bob02', 'long01', 'ponytail01', 'braid01', 'afro01']
BIN = os.path.join(os.path.dirname(OUT), 'human.bin'); b = open(BIN, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; J = json.loads(b[4:4 + n]); body = b[4 + n:]; hv = J['hv']; hp = np.frombuffer(body, '<i2', hv * 12, J['hp'][0]).reshape(4, hv, 3) / 12000.
V = np.array([[float(x) for x in l.split()[1:4]] for l in open(D + '/3dobjs/base.obj') if l[:2] == 'v '])
def T(name):
    d = np.zeros_like(V)
    for l in open(f'{D}/targets/{name}.target'):
        a = l.split()
        if len(a) == 4 and a[0] != '#': d[int(a[0])] = [float(x) for x in a[1:]]
    return d
mac = lambda s: V + T(f'macrodetails/caucasian-{s}-young') + T(f'macrodetails/universal-{s}-young-averagemuscle-averageweight')
Mm, Mf = mac('male'), mac('female'); B = np.nonzero(Mm[:13380, 1] > Mm[:13380, 1].max() - 4)[0]; s, t = 0.10653, np.array([0, -0.8661, -0.0436])
def lsq(A, Y):
    ma, my = A.mean(0), Y.mean(0); s = ((A - ma) * (Y - my)).sum() / ((A - ma) ** 2).sum(); t = my - ma * s; t[0] = 0; return s, t
for _ in range(6):  # съответствието се намира по мъжката глава; женската е със същите върхове
    Q = Mm[B] * s + t; j = np.concatenate([((c[:, None] - Q[None]) ** 2).sum(2).argmin(1) for c in np.array_split(hp[0], 8)]); e = np.linalg.norm(hp[0] - Q[j], axis=1); w = e <= np.quantile(e, .8); s, t = lsq(Mm[B[j[w]]], hp[0][w])
S = [(Mm, s, t), (Mf,) + lsq(Mf[B[j[w]]], hp[1][w])]
for i, (M, s, t) in enumerate(S): print('мащаб', round(s, 4), 'грешка мм', round(np.median(np.linalg.norm(M[B[j[w]]] * s + t - hp[i][w], axis=1)) * 1e3, 2))
out, L = bytearray(), []
def put(a):
    while len(out) & 3: out.append(0)
    o = len(out); out.extend(a.tobytes() if hasattr(a, 'tobytes') else a); return [o, len(a) if not hasattr(a, 'size') else int(a.size)]
for k in NAMES:
    z = np.load(f'{H}/hair/{k}/{k}.npz'); rows, sc, go = [], {}, False
    for l in open(f'{H}/hair/{k}/{k}.mhclo'):
        a = l.split()
        if a and a[0] in ('x_scale', 'y_scale', 'z_scale'): sc[a[0][0]] = (int(a[1]), int(a[2]), float(a[3]))
        if go:
            if not a or not a[0].isdigit(): 
                if rows: break
                continue
            rows.append([float(x) for x in a] if len(a) >= 9 else [float(a[0])] * 3 + [1, 0, 0, 0, 0, 0])
        if a and a[0] == 'verts': go = True
    R = np.array(rows); I = R[:, :3].astype(int); W = R[:, 3:6]; O = R[:, 6:9]; F = z['fvert']; U = z['fuvs']; key = {}; idx = []
    for f, u in zip(F, U):
        q = [key.setdefault((int(a), int(b)), len(key)) for a, b in zip(f, u)]; idx += [q[0], q[1], q[2]] + ([q[0], q[2], q[3]] if len(set(q)) == 4 else [])
    vi = np.array([a for a, _ in key]); ti = np.array([b for _, b in key]); uv = z['texco'][ti]; pos = []
    for M, s, t in S:
        ax = np.array([abs(M[sc[c][0], i] - M[sc[c][1], i]) / sc[c][2] for i, c in enumerate('xyz')]); p = (M[I] * W[:, :, None]).sum(1) + O * ax; p = p * s + t; pos.append(np.round(p[vi] * 12000).clip(-32767, 32767).astype('<i2'))
    fn = 'afro_diffuse.png' if k == 'afro01' else k + '_diffuse.png'; im = Image.open(f'{H}/hair/{k}/{fn}').convert('RGBA'); a = np.asarray(im).astype(float); al = a[..., 3] / 255; lum = a[..., :3] @ [.3, .59, .11] / 255
    if k in ('long01', 'braid01'): print(k, 'прозрачност', al.min(), al.mean())
    bl = lambda q, r: np.asarray(Image.fromarray((q * 255).clip(0, 255).astype('uint8')).filter(ImageFilter.BoxBlur(r))).astype(float) / 255
    g = np.sqrt(np.clip(lum, 0, 1)); m = bl(g * al, 60) / np.maximum(bl(al, 60), 1e-3); mean = (g * al).sum() / al.sum(); g2 = g / np.maximum(m, .03) ** .75 / mean ** .25; dev = np.sqrt((((g2 - 1) ** 2) * al).sum() / al.sum()); g2 = np.clip(.66 * (1 + (g2 - 1) * min(1.6, .26 / dev)), .06, 1)
    fill = bl(g2 * al, 6) / np.maximum(bl(al, 6), 1e-3); g2 = np.where(al > .05, g2, np.where(bl(al, 6) > .002, fill, .6))
    t8 = np.stack([(g2 * 255), (al * 255), np.zeros_like(g2)], 2).clip(0, 255).astype('uint8'); f = io.BytesIO(); Image.fromarray(t8).resize((N, N), Image.LANCZOS).save(f, 'WEBP', quality=88, method=6)
    L.append({'k': k, 'n': len(vi), 'm': put(pos[0]), 'f': put(pos[1]), 'uv': put(np.round((uv % 1.0001) * 65535).astype('<u2')), 'i': put(np.array(idx, '<u2')), 't': put(f.getvalue())}); print(k, len(vi), 'върха', len(idx) // 3, 'триъгълника', len(f.getvalue()) // 1024, 'KB', 'обхват', pos[0].min(0) / 12000, pos[0].max(0) / 12000)
h = json.dumps({'l': L}, separators=(',', ':')).encode(); h += b' ' * (-(4 + len(h)) % 4); open(OUT, 'wb').write(struct.pack('<I', len(h)) + h + bytes(out)); print(os.path.getsize(OUT) // 1024, 'KB')
