#!/usr/bin/env python3
"""Кожата на тялото от снимките на MakeHuman (CC0 1.0) върху НАШИТЕ мерки (models-human.js, models-wear.js).
  python3 -I tools/skin/body.py <папка makehuman/data с skins> <папка с base.obj, default.mhskel, default_weights.mhw и t/*.target> [преглед.png]
Един лист 2:1 за мъж, под него за жена. Парчетата: торс (ъгъл × височина), ръка и крак (по оста × ъгъл), длан отгоре и отдолу, стъпало отгоре.
Мястото се смята от положението на точката спрямо тялото, затова между врат, рамо и торс няма шев; числата в CH са същите в models-body.js.
  body-c{1,2}.webp  R яркост: корен от половината, G зачервеност: .5 + log2(червено/зелено)/1.5
  body-n{1,2}.webp  RG наклон на релефа (пори, гънки, вени)
Пише и client/js/render/models-body-uv.js: къде пада всеки връх на дланта."""
import sys, json, base64
from pathlib import Path
import numpy as np
from PIL import Image
D, B = Path(sys.argv[1]), Path(sys.argv[2]); ROOT = Path(__file__).resolve().parents[2]; OUT = ROOT / 'client/assets/hd'; F = np.float32
W, H = 2048, 1024
# парче: x0, y0, ширина, височина в пиксели; u0, u1, v0, v1 в мерки (радиани, метри, части от ръката)
PI = np.pi; M8 = 1.08
CH = {'torso': (0, 0, 1200, 740, -PI * M8, PI * M8, .94, 1.58), 'arm': (1208, 0, 840, 440, -.45, 2.15, -PI * M8, PI * M8), 'leg': (1208, 448, 840, 576, .04, .96, -PI * M8, PI * M8),
      'back': (0, 748, 396, 276, -.035, .225, -.085, .115), 'palm': (402, 748, 396, 276, -.035, .225, -.085, .115), 'foot': (804, 748, 396, 276, -.10, .205, -.106, .106)}
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); g = lambda x, s: np.exp(-(x / s) ** 2)
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def blur(a, r, wrap=(False, False)):
    n = int(np.ceil(3 * r)); k = np.exp(-(np.arange(-n, n + 1) / r) ** 2 / 2); k /= k.sum()
    for ax in (0, 1):
        m = min(n, a.shape[ax] - 1); p = np.pad(a, [(n, n) if i == ax else (0, 0) for i in range(a.ndim)], 'edge'); o = np.zeros_like(a, F)
        for i, w in enumerate(k): o += w * np.take(p, np.arange(i, i + a.shape[ax]), ax)
        a = o
    return a
# ---- основното тяло ----
V, VT, T, cur = [], [], [], ''
for l in open(B / 'base.obj'):
    if l[:2] == 'v ': V.append([float(x) for x in l.split()[1:4]])
    elif l[:3] == 'vt ': VT.append([float(x) for x in l.split()[1:3]])
    elif l[:2] == 'g ': cur = l.split()[1]
    elif l[:2] == 'f ' and cur == 'body': f = [tuple(int(i) - 1 for i in x.split('/')[:2]) for x in l.split()[1:]]; T += [(f[0], f[i], f[i + 1]) for i in range(1, len(f) - 1)]
V = np.array(V); VT = np.array(VT); TV = np.array([[q[0] for q in t] for t in T]); TT = np.array([[q[1] for q in t] for t in T]); ok = (TV[:, 0] != TV[:, 1]) & (TV[:, 1] != TV[:, 2]) & (TV[:, 0] != TV[:, 2]); TV, TT = TV[ok], TT[ok]
def target(n):
    o = np.zeros_like(V)
    for l in open(B / 't' / (n + '.target')):
        a = l.split()
        if len(a) == 4 and a[0] != '#': o[int(a[0])] = [float(x) for x in a[1:]]
    return o
SK = json.load(open(B / 'default.mhskel'))['joints']; WT = json.load(open(B / 'default_weights.mhw'))['weights']; N = len(V)
def wmap(p):
    a = np.zeros(N)
    for k in WT:
        if k.startswith(p):
            for i, w in WT[k]: a[i] += w
    return a
aw = wmap(('upperarm', 'lowerarm', 'wrist', 'finger', 'metacarpal')); hw = wmap(('finger', 'metacarpal', 'wrist')); lw = wmap(('upperleg', 'lowerleg', 'foot', 'toe')); fw = wmap(('foot', 'toe')); headw = wmap(('head', 'jaw', 'levator', 'oculi', 'orbic', 'oris', 'risor', 'special', 'tongue', 'eye'))
used = np.unique(TV)
def rast(X, Y, tri, key, wrap):
    """X, Y пиксели в парчето по върхове; wrap: период в пиксели по Y или X."""
    h, w = rast.sz; UV = np.zeros((h, w, 2), F); K = np.full((h, w), -9., F); ax, per = wrap or (0, 0)
    for v, uv in tri:
        xs, ys = X[v].copy(), Y[v].copy(); c = ys if ax else xs
        if per: c -= np.round((c - c[0]) / per) * per
        P = VT[uv]; k3 = key[v]
        for sh in ((-per, 0, per) if per else (0,)):
            x, y = (xs, ys + sh) if ax else (xs + sh, ys); x0, x1, y0, y1 = int(max(0, x.min())), int(min(w, x.max() + 2)), int(max(0, y.min())), int(min(h, y.max() + 2))
            if x0 >= x1 or y0 >= y1: continue
            d = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
            if abs(d) < 1e-9: continue
            gx, gy = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1)); a = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / d; b = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / d; r = 1 - a - b
            kk = a * k3[0] + b * k3[1] + r * k3[2]; m = (a > -.02) & (b > -.02) & (r > -.02) & (kk > K[y0:y1, x0:x1]); UV[y0:y1, x0:x1][m] = (a[..., None] * P[0] + b[..., None] * P[1] + r[..., None] * P[2])[m]; K[y0:y1, x0:x1][m] = kk[m]
    return UV, K > -8
def fill(a, ok):
    lv = [(a * ok[..., None], ok.astype(F))]
    while min(lv[-1][0].shape[:2]) > 3:
        A, m = lv[-1]; A = np.pad(A, ((0, A.shape[0] & 1), (0, A.shape[1] & 1), (0, 0))); m = np.pad(m, ((0, m.shape[0] & 1), (0, m.shape[1] & 1))); h, w = A.shape[0] // 2, A.shape[1] // 2; lv.append((A.reshape(h, 2, w, 2, -1).mean((1, 3)), m.reshape(h, 2, w, 2).mean((1, 3))))
    A, m = lv[-1]; f = A / np.maximum(m, 1e-6)[..., None]
    for A, m in lv[-2::-1]: f = blur(np.repeat(np.repeat(f, 2, 0), 2, 1), 1.2)[:A.shape[0], :A.shape[1]]; f = np.where((m > 0)[..., None], A / np.maximum(m, 1e-6)[..., None], f)
    return f
def charts(S, q0=None):
    J = lambda n: S[SK[n]].mean(0); y0 = S[used][:, 1].min(); s = 1.435 / (J('upperarm01.L____head')[1] - y0); P = (S - [0, y0, 0]) * s; P[:, 2] -= .02; J2 = lambda n: (J(n) - [0, y0, 0]) * s - [0, 0, .02]; R = {}
    px = lambda c, u, v: ((u - CH[c][4]) / (CH[c][5] - CH[c][4]) * CH[c][2] - .5, (v - CH[c][6]) / (CH[c][7] - CH[c][6]) * CH[c][3] - .5)
    # торс
    tri = [(v, u) for v, u in zip(TV, TT) if aw[v].max() < .75 and headw[v].max() < .6 and P[v, 1].min() > .80]; c = CH['torso']; X, Y = px('torso', np.arctan2(P[:, 0], P[:, 2]), np.interp(P[:, 1], [0, .90, 1.098, 1.24, 3], [-.03, .87, 1.066, 1.24, 3])); rast.sz = c[3], c[2]; R['torso'] = rast(X, Y, tri, np.hypot(P[:, 0], P[:, 2]) - 3 * np.maximum(0, P[:, 1] - 1.6), (0, c[2] / M8))
    # ръка: лявата (x > 0)
    a, b, e = J2('upperarm01.L____head'), J2('lowerarm01.L____head'), J2('wrist.L____head'); d1, l1 = (b - a) / np.linalg.norm(b - a), np.linalg.norm(b - a); d2, l2 = (e - b) / np.linalg.norm(e - b), np.linalg.norm(e - b); t1, t2 = (P - a) @ d1 / l1, 1 + (P - b) @ d2 / l2; k = smooth(.9, 1.1, (t1 + t2) / 2); t = t1 * (1 - k) + t2 * k; print('ръка', a.round(3), b.round(3), e.round(3))
    ang = []
    for o, d in ((a, d1), (b, d2)): out = np.array([-d[1], d[0], 0]); out /= np.linalg.norm(out); fr = np.cross(d, out); fr *= np.sign(fr[2]); r = P - o; r = r - (r @ d)[:, None] * d; ang.append((r @ out, r @ fr))
    ou, fr = ang[0][0] * (1 - k) + ang[1][0] * k, ang[0][1] * (1 - k) + ang[1][1] * k; rr = np.hypot(ou, fr)
    tri = [(v, u) for v, u in zip(TV, TT) if P[v, 0].min() > .09 and t[v].min() > -.7 and t[v].max() < 2.45 and rr[v].max() < .13 and (aw[v].min() > .25 or t[v].max() < .35)]; c = CH['arm']; X, Y = px('arm', t, np.arctan2(ou, fr)); rast.sz = c[3], c[2]; R['arm'] = rast(X, Y, tri, rr, (1, c[3] / M8))
    # крак
    a, b, e = J2('upperleg01.L____head'), J2('lowerleg01.L____head'), J2('foot.L____head'); y = P[:, 1]; print('крак', a.round(3), b.round(3), e.round(3)); yy = np.interp(y, [0, e[1], b[1], a[1], 1.2], [0, .09, .49, .92, 1.2]); cx, cz = np.interp(y, [e[1], b[1], a[1]], [e[0], b[0], a[0]]), np.interp(y, [e[1], b[1], a[1]], [e[2], b[2], a[2]])
    dx, dz = P[:, 0] - cx, P[:, 2] - cz; tri = [(v, u) for v, u in zip(TV, TT) if P[v, 0].min() > .002 and aw[v].max() < .01 and y[v].max() < a[1] + .15 and y[v].min() > .02 and (fw[v].max() < .9)]; c = CH['leg']; X, Y = px('leg', yy, np.arctan2(dx, dz)); rast.sz = c[3], c[2]; R['leg'] = rast(X, Y, tri, np.hypot(dx, dz), (1, c[3] / M8))
    # стъпало отгоре, по кутията на нашето
    fv = np.array([i for i in used if P[i, 0] > 0 and fw[i] > .5 and P[i, 1] < .08]); q = P[fv]; mx, mz = (q[:, 0].min() + q[:, 0].max()) / 2, q[:, 2].min(); kz = .287 / np.ptp(q[:, 2]); kx = .092 / np.ptp(q[:, 0]); tri = [(v, u) for v, u in zip(TV, TT) if P[v, 0].min() > 0 and y[v].max() < .16 and np.cross(P[v[1]] - P[v[0]], P[v[2]] - P[v[0]])[1] > 0]
    c = CH['foot']; X, Y = px('foot', (P[:, 2] - mz) * kz - .09, (P[:, 0] - mx) * kx); rast.sz = c[3], c[2]; R['foot'] = rast(X, Y, tri, y, None)
    # длан: x по средния пръст, z към палеца, y към опакото; пръстите са прави, както ги е моделирал MakeHuman
    w, m3, i2, p5 = (J(f'{n}.L____head') for n in ('wrist', 'finger3-1', 'finger2-1', 'finger5-1')); x = m3 - w; x /= np.linalg.norm(x); z = i2 - p5; z -= x * (z @ x); z /= np.linalg.norm(z); q = (S - w) @ np.stack([x, np.cross(z, x), z]).T * .107; mine = q
    if q0 is not None: q = q0  # жената дели координатите на мъжа: един и същ връх, едно и също място
    for c, sg in (('back', 1), ('palm', -1)): tri = [(v, u) for v, u in zip(TV, TT) if P[v, 0].min() > .3 and q[v, 0].min() > -.09 and np.cross(q[v[1]] - q[v[0]], q[v[2]] - q[v[0]])[1] * sg > 0]; X, Y = px(c, q[:, 0], q[:, 2]); rast.sz = CH[c][3], CH[c][2]; R[c] = rast(X, Y, tri, sg * q[:, 1], None)
    return R, q
rng = np.random.default_rng(681)
def noise(h, w, r): a = blur(rng.standard_normal((h, w)).astype(F), r); return a / a.std()
def lines(h, w, n, y0, y1, x0, x1, step, turn, dirx, width, fork=0.0):
    """Разклонени меки линии (вени) или къси косми: разстояние до пътя."""
    o = np.zeros((h, w), F); st = [(rng.uniform(x0, x1) * w, rng.uniform(y0, y1) * h, dirx + rng.normal() * .3, step, 1.) for _ in range(n)]
    while st:
        x, y, a, k, wd = st.pop()
        while k > 0:
            for _ in range(3):
                ix, iy = int(x), int(y) % h
                if 0 <= ix < w: r = int(np.ceil(width * 2.5)); X0, X1, Y0, Y1 = max(0, ix - r), min(w, ix + r + 1), max(0, iy - r), min(h, iy + r + 1); gx, gy = np.meshgrid(np.arange(X0, X1), np.arange(Y0, Y1)); o[Y0:Y1, X0:X1] = np.maximum(o[Y0:Y1, X0:X1], wd * np.exp(-((gx - x) ** 2 + (gy - (y % h)) ** 2) / (width * wd) ** 2))
                x += np.cos(a) * width * .6; y += np.sin(a) * width * .6
            a += rng.normal() * turn; a += (dirx - a) * .04; k -= 1
            if rng.random() < fork: st.append((x, y, a + rng.choice([-1, 1]) * .6, k * .6, wd * .75))
    return o
def cell(h, w, mm):
    """Кожен рисунък: мрежа от плитки бразди около порите."""
    k = 1.6 / mm; a = np.abs(noise(h, w, max(.7, k * .45))); b = np.abs(noise(h, w, max(.9, k * .9))); return np.minimum(a, b * 1.2)
def paint(S, R, name, man):
    I = lin(np.asarray(Image.open(D / f'skins/textures/{name}.png').convert('RGB'), F) / 255); w = I.shape[0]; C, Nn = np.zeros((H, W, 3), F) + .5, np.zeros((H, W, 3), F) + .5; C[..., 0] = np.sqrt(.5); ref = None
    for c in ('torso', 'arm', 'leg', 'back', 'palm', 'foot'):
        x0, y0, cw, ch, u0, u1, v0, v1 = CH[c]; UV, okc = R[c]; px, py = UV[..., 0] * w - .5, (1 - UV[..., 1]) * w - .5; i, j = np.floor(px).astype(int), np.floor(py).astype(int); a, q = (px - i)[..., None], (py - j)[..., None]; at = lambda j, i: I[np.clip(j, 0, w - 1), np.clip(i, 0, w - 1)]
        L = (at(j, i) * (1 - a) + at(j, i + 1) * a) * (1 - q) + (at(j + 1, i) * (1 - a) + at(j + 1, i + 1) * a) * q; L = fill(L.astype(F), okc); yy, xx = np.mgrid[0:ch, 0:cw].astype(F); u, v = u0 + (xx + .5) / cw * (u1 - u0), v0 + (yy + .5) / ch * (v1 - v0)
        print(name[:28], c, 'покрито', okc.mean().round(3))
        if ref is None: ref = L[(np.abs(u) < 1.2) & (v > 1.15) & (v < 1.45)].mean(0)
        R0 = L / ref; lum = np.maximum(R0 @ np.array([.3, .5, .2], F), .04); red = np.log2(np.maximum(R0[..., 0], .02) / np.maximum(R0[..., 1], .02)); mm = (6.2832 * .15 / (cw / M8) if c == 'torso' else .54 / 2 * 2.6 / cw if c == 'arm' else .92 / cw if c == 'leg' else (u1 - u0) / cw) * 1e3
        big = 26 / mm; lo, rl = blur(lum, big), blur(red, big); hf = lum / np.maximum(lo, .05); rh = red - rl; m0 = np.median(lo); r0 = np.median(rl) if c in ('back', 'palm', 'foot') else 0
        keep = {'torso': .45, 'arm': .45, 'leg': .40, 'back': .35, 'palm': .5, 'foot': .35}[c]; edge = np.ones_like(u)
        if c == 'torso': edge = smooth(1.515, 1.42, v)
        if c == 'arm': edge = smooth(2.03, 1.85, u) * smooth(-.35, .1, u)
        if c == 'leg': edge = smooth(.07, .16, u)
        if c in ('back', 'palm'): edge = smooth(-.012, .025, u)
        if c == 'foot': edge = smooth(.095, .060, np.abs(v) + .3 * np.maximum(0, .03 - u))
        lo2 = (lo / m0) ** (keep * edge); l = lo2 * np.clip(hf, .55, 1.45) ** (1.15 if c in ('back', 'palm') else 1.0); r = (rl - r0 - np.median(rl - r0)) * keep * edge + rh * .9; h = np.zeros_like(l); h += np.clip(np.log(np.clip(blur(hf, .8), .5, 1.5)) - np.log(np.clip(blur(hf, 6), .5, 1.5)), -.25, .15) * 1.1e-3
        # жив тен: петна, поникнала червенина, по-светли и по-тъмни места
        n1, n2 = noise(ch, cw, 9 / mm), noise(ch, cw, 2.6 / mm); l *= 1 + .016 * n1 + .012 * n2; r += .028 * n1 + .018 * noise(ch, cw, 5 / mm); cl = cell(ch, cw, mm); l *= 1 - .055 * np.exp(-cl * 5); h -= 5.5e-5 * np.exp(-cl * 4)
        if c != 'palm' and mm < 1.2: # бенки и лунички
            mo = np.zeros_like(l)
            for _ in range({'torso': 26, 'arm': 14, 'leg': 9}.get(c, 2)): X, Y = rng.uniform(0, cw), rng.uniform(ch * .06, ch * .94); sz = rng.uniform(.8, 1.9) / mm; mo = np.maximum(mo, rng.uniform(.25, .75) * np.exp(-(((xx - X) ** 2 + (yy - Y) ** 2) / sz ** 2) ** 1.5))
            l *= 1 - .55 * mo; r += .10 * mo; h += 1.2e-4 * mo
        if c in ('back', 'palm', 'foot'): gone = 1 - smooth(.02, .35, blur(okc.astype(F), 6)); l = l * (1 - gone) + gone; r *= 1 - gone
        ve = None
        if c == 'torso':
            aa = np.abs(u); r += .16 * g(aa - .75, .5) * g(v - 1.44, .045) + .06 * g(v - 1.30, .06) * g(aa - .6, .4)
            if not man: nz = smooth(1.40, 1.36, v) * smooth(1.9, 1.5, aa); l = l * (1 - nz) + nz * (1 + .3 * (np.clip(hf, .92, 1.08) - 1)); r = r * (1 - nz)
        if c == 'arm':
            back = g(np.abs(v) - PI, .75); r += .34 * g(u - 1.0, .10) * smooth(-.1, -.8, np.cos(v)) + .10 * g(u + .02, .22) * smooth(0, 1, np.sin(v)); l *= 1 - .07 * g(u - 1.0, .07) * smooth(-.2, -.9, np.cos(v)); h += 0.7e-4 * np.sin(u * 150 + 3 * np.sin(v * 3)) * g(u - 1.0, .06) * smooth(-.2, -.9, np.cos(v)); h -= 2.2e-4 * (g(u - .985, .010) + g(u - 1.03, .008)) * smooth(.3, .9, np.cos(v))
            ve = lines(ch, cw, 7, .0, 1., .55, .66, 60, .13, 0., 3.0 / mm, .035) * smooth(1.05, 1.3, u) * smooth(2.1, 1.9, u) + .8 * lines(ch, cw, 2, .52, .60, .42, .45, 45, .10, 0., 3.2 / mm, .02) * smooth(.35, .6, u) * smooth(1.2, .95, u)
        if c == 'leg':
            r += .30 * g(u - .505, .035) * smooth(.2, .85, np.cos(v)) + .14 * g(u - .09, .03); l *= 1 - .06 * g(u - .505, .03) * smooth(.2, .85, np.cos(v)); h += 0.8e-4 * np.sin(u * 420 + 2 * np.sin(v * 4)) * g(u - .53, .018) * smooth(.3, .9, np.cos(v)); h -= 2.5e-4 * g(u - .488, .004) * smooth(-.4, -.9, np.cos(v))
            ve = .8 * lines(ch, cw, 6, 0, 1, .05, .10, 45, .14, 0., 3.0 / mm, .03) * smooth(.45, .25, u)
        if c == 'back': r += .10 * smooth(.070, .10, u) + .16 * g(u - .098, .010) * smooth(.045, .03, np.abs(v)); ve = lines(ch, cw, 7, .30, .72, .14, .24, 24, .12, 0., 2.6 / mm, .05) * smooth(.0, .02, u) * smooth(.100, .080, u)
        if c == 'foot': r += .12 * smooth(.13, .17, u); ve = lines(ch, cw, 6, .3, .7, .2, .35, 26, .14, 0., 2.6 / mm, .05) * smooth(.13, .10, u)
        if ve is not None: ve = blur(ve, 1.6); k = 1. if man else .5; l *= 1 - .055 * k * ve; r -= .10 * k * ve; h += (3.2e-4 if c in ('back', 'foot') else 2.4e-4) * k * blur(ve, 1.0)
        if man and c in ('arm', 'leg'): # къси косми по предмишницата и пищяла
            hr = lines(ch, cw, 1500 if c == 'arm' else 1900, 0, 1, .50 if c == 'arm' else .08, .95 if c == 'arm' else .62, 5, .10, 0.25 if c == 'arm' else PI - .15, .75 / mm); m = (smooth(1.0, 1.5, u) * smooth(2.05, 1.7, u) * smooth(-.9, .3, np.sin(v)) if c == 'arm' else smooth(.10, .16, u) * smooth(.62, .45, u)); hr *= .35 + .65 * smooth(-.6, 1.2, noise(ch, cw, 12 / mm)); l *= 1 - .17 * hr * m; r += .02 * hr * m
        if c == 'torso' or c == 'arm' or c == 'leg': # краищата се припокриват: двете страни на разреза съвпадат
            per = int(round((cw if c == 'torso' else ch) / M8)); full = cw if c == 'torso' else ch; e = full - per
            for A in (l, r, h):
                B2 = A if c == 'torso' else A.T; k = np.linspace(0, 1, e, dtype=F); m = B2[:, :e] * k + B2[:, per:per + e] * (1 - k); B2[:, :e] = m; B2[:, per:per + e] = m
        l = np.clip(l, .25, 1.6); r = np.clip(r, -.7, .7); hh = mm * 1e-3; sx, sy = np.gradient(h, axis=1) / hh, np.gradient(h, axis=0) / ((.54 / 2 * .3 / ch * 0 + (.30 / ch if c == 'arm' else .40 / ch if c == 'leg' else .64 / ch if c == 'torso' else (v1 - v0) / ch))); print('   мм/пиксел', round(mm, 2), 'яркост 1/99%', np.percentile(l, [1, 99]).round(2), 'зачервеност', np.percentile(r, [1, 99]).round(2), 'наклон 99%', np.percentile(np.hypot(sx, sy), 99).round(3))
        C[y0:y0 + ch, x0:x0 + cw] = np.stack([np.sqrt(l / 2), .5 + r / 1.5, np.sqrt(l / 2)], -1); Nn[y0:y0 + ch, x0:x0 + cw] = np.stack([.5 - sx / 1.2, .5 - sy / 1.2, np.full_like(sx, .5)], -1)
    return C, Nn
mac = 'macrodetails_caucasian-'; CC, NN = [], []
for man, t, n in ((True, 'male-young', 'young_lightskinned_male_diffuse3'), (False, 'female-young', 'young_lightskinned_female_diffuse3')):
    S = V + target(mac + t); R, q = charts(S, None if man else q); c, nn = paint(S, R, n, man); CC.append(c); NN.append(nn)
    if man: HS, HQ = S + .45 * target('macrodetails_universal-male-young-maxmuscle-averageweight'), q
# ---- върховете на дланта: human.bin пази отпуснатата поза, тук тя се повтаря, за да се познае кой връх е кой ----
def rest(S):
    J = lambda n: S[SK[n]].mean(0); names = [k for k in WT if k.endswith('.L') and (k.startswith(('finger', 'metacarpal')) or k == 'wrist.L')]; wr, m3, i2, p5 = (J(f'{n}.L____head') for n in ('wrist', 'finger3-1', 'finger2-1', 'finger5-1')); x = m3 - wr; x /= np.linalg.norm(x); z = i2 - p5; z -= x * (z @ x); z /= np.linalg.norm(z); R = np.stack([x, np.cross(z, x), z]); X = (S - wr) @ R.T; L = lambda p: R @ (p - wr); M = {k: np.eye(4) for k in names}
    def rot(ax, a, c): ax = ax / np.linalg.norm(ax); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); m = np.eye(4); m[:3, :3] = np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K; m[:3, 3] = c - m[:3, :3] @ c; return m
    for fi, F3 in zip(range(2, 6), [(3, 10, 6), (7, 14, 8), (11, 18, 10), (15, 20, 12)]):
        A = np.eye(4); jn = [L(J(f'finger{fi}-{k}.L____head')) for k in (1, 2, 3)] + [L(J(f'finger{fi}-3.L____tail'))]
        for k in range(3): d = jn[k + 1] - jn[k]; ax = np.cross(d, [0, 1, 0.]); A = A @ rot(-ax if np.cross(-ax, d)[1] < 0 else ax, np.radians(F3[k]), jn[k]); M[f'finger{fi}-{k + 1}.L'] = A.copy()
    A = np.eye(4); jn = [L(J(f'finger1-{k}.L____head')) for k in (1, 2, 3)]
    for k, (ax, a) in enumerate([((.2, 0, 1), 24), ((0, 0, 1), 8), ((0, 0, 1), 12)]): A = A @ rot(np.array(ax, float), np.radians(a), jn[k]); M[f'finger1-{k + 1}.L'] = A.copy()
    o, tw, Xh = np.zeros((N, 3)), np.zeros(N), np.c_[X, np.ones(N)]
    for k in names:
        for i, w in WT[k]: o[i] += w * (M[k] @ Xh[i])[:3]; tw[i] += w
    return (o + X * (1 - np.clip(tw, 0, 1))[:, None]) * .107
import struct
b = (ROOT / 'client/assets/models/human.bin').read_bytes(); n = struct.unpack('<I', b[:4])[0]; HD = json.loads(b[4:4 + n]); gv = HD['gv']; gp = np.frombuffer(b, '<i2', gv * 12, 4 + n + HD['gp'][0]).reshape(4, gv, 3)[1] / 12000.
hx = np.array([i for i in used if V[i, 0] > 3]); RP = rest(HS)[hx]; d = np.linalg.norm(gp[:, None] - RP[None], axis=2); near = hx[d.argmin(1)]; print('длан: върхове', gv, 'грешка мм средно/най-много', (d.min(1).mean() * 1e3).round(3), (d.min(1).max() * 1e3).round(3))
nr = np.zeros((N, 3))
for t in TV[(V[TV, 0].min(1) > 3)]: c = np.cross(HQ[t[1]] - HQ[t[0]], HQ[t[2]] - HQ[t[0]]); nr[t] += c
nr /= np.linalg.norm(nr, axis=1)[:, None] + 1e-12; U = np.stack([(HQ[near, 0] + .1) / .4, (HQ[near, 2] + .2) / .4, 1 - smooth(-.35, .35, nr[near, 1])], 1); assert U.min() >= 0 and U.max() <= 1
(ROOT / 'client/js/render/models-body-uv.js').write_text("// Правен от tools/skin/body.py: за всеки връх на дланта мястото му върху снимката (x, z от 0 до 1) и колко е към вътрешната страна.\nexport const HANDUV = '" + base64.b64encode(np.round(U * 65535).astype('<u2').tobytes()).decode() + "';\n")
def save(nm, L, w, ql): a = np.concatenate([np.asarray(Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)).resize((w, w // 2), Image.LANCZOS)) for x in L]); Image.fromarray(a).save(OUT / nm, quality=ql, method=6); print(nm, a.shape, (OUT / nm).stat().st_size // 1024, 'KB')
save('body-c2.webp', CC, 2048, 88); save('body-c1.webp', CC, 1024, 90); save('body-n2.webp', NN, 2048, 86); save('body-n1.webp', NN, 1024, 88)
if len(sys.argv) > 3:
    o = []
    for c, nn in zip(CC, NN): l = c[..., :1] ** 2 * 2; r = (c[..., 1:2] - .5) * 1.5; o += [np.clip(np.array([.62, .42, .32]) * l * 2. ** (r * np.array([.45, -.55, -.45])), 0, 1) ** (1 / 2.2), nn]
    Image.fromarray((np.concatenate(o) * 255).astype(np.uint8)).resize((1400, 2800), Image.LANCZOS).save(sys.argv[3])
