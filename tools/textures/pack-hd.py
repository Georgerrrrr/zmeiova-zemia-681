#!/usr/bin/env python3
"""Пакет HD текстури: снимки 2K от Poly Haven (CC0) → client/assets/hd/{ultra,high}-*.webp и hd.json.
   python3 -I tools/textures/pack-hd.py <папка със снимките от fetch.py> <изход> [само тези слоеве…] [--keep] [--finish]
Един слой в един WebP: отгоре цвят S×S, под него сиви плочки nx, ny (S×S), грапавост|височина, засенчване (S/2). Сивото минава само през яркостта и не губи от 4:2:0."""
import sys, os, json
import numpy as np
from multiprocessing import Pool
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
SRC, OUT, ONLY = sys.argv[1], sys.argv[2], set(sys.argv[3:]) - {'--keep', '--finish'}; S = 2048; F = np.float32
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../client/assets/world/')
def lin(a): a = np.asarray(a, F) / 255; return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4).astype(F)
def srgb(a): a = np.clip(a, 0, 1); return np.where(a <= .0031308, a * 12.92, 1.055 * np.power(a, 1 / 2.4) - .055) * 255
LUM = np.array([.2126, .7152, .0722], F)
def lum(a): return (a @ LUM)[..., None]
def rd(n, k, mode='RGB'):
    for e in ('.jpg', '.png'):
        p = f'{SRC}/{n}_{k}{e}'
        if os.path.exists(p):
            im = Image.open(p); im = im.convert('L') if mode == 'L' and im.mode not in ('I;16', 'I') else im if mode == 'L' else im.convert(mode)
            a = np.asarray(im, F)
            if a.max() > 256: a = a / 257
            if a.shape[0] != S or a.shape[1] != S: a = rs(a if a.ndim == 3 else a[..., None], S, S); a = a if mode != 'L' else a[..., 0]
            return a
    raise FileNotFoundError(n + ' ' + k)
def rs(a, w, h): return np.stack([np.asarray(Image.fromarray(a[..., i].astype(F)).resize((w, h), Image.LANCZOS)) for i in range(a.shape[-1])], -1)
def blur(a, r): # с превъртане през ръба
    f = np.fft.rfft2(a); y = np.fft.fftfreq(a.shape[0])[:, None]; x = np.fft.rfftfreq(a.shape[1])[None]
    return np.fft.irfft2(f * np.exp(-2 * (np.pi * r) ** 2 * (x * x + y * y)), a.shape).astype(F)
def grade(c, mean, chroma=.7, con=1.0, macro=0):
    c = np.maximum(c, 1e-5); m = lin(np.array(mean, F)); l = lum(c)
    if macro: k = (l.mean() / np.maximum(blur(l[..., 0], 180), 1e-3)) ** macro; c = c * k[..., None]; l = lum(c)
    g = c / np.maximum(l, 1e-4); gm = c.mean((0, 1)) / l.mean()
    r = (l / l.mean()) ** con * (g / gm) ** chroma * m; r = np.minimum(r, .92)
    return r * np.minimum(m / r.mean((0, 1)), 1.6)
def soft(L, hi): l = lum(L['c']); L['c'] = L['c'] * np.where(l > hi, (hi + (l - hi) * .35) / np.maximum(l, 1e-4), 1); return L
def level(h, r=300): # височина: без едрата вълна, разпъната 2..98 %
    h = h - blur(h, r) * .8 if r else h; a, b = np.percentile(h, [1.5, 98.5]); return np.clip((h - a) / (b - a + 1e-6), 0, 1)
def photo(n):
    arm = rd(n, 'arm'); return dict(c=lin(rd(n, 'diff')), n=rd(n, 'nor')[..., :2] / 127.5 - 1, a=arm[..., 0] / 255, r=arm[..., 1] / 255, h=level(rd(n, 'disp', 'L') / 255))
def simple(n, mean, chroma=.6, con=1, macro=.5, ns=1, ao=.45, rough=None):
    L = photo(n); L['c'] = grade(L['c'] * np.clip(L['a'], .08, 1)[..., None] ** ao, mean, chroma, con, macro); L['n'] = np.clip(L['n'] * ns, -1, 1)
    if rough: L['r'] = np.clip(rough[0] + (L['r'] - L['r'].mean()) * rough[1], 0.04, 1)
    return L
def every(L, f): return {k: (f(v) if v.ndim == 3 else f(v[..., None])[..., 0]) for k, v in L.items()}
def tileable(a, w, ax): a = np.moveaxis(a, ax, 0); n = a.shape[0] - w; t = np.linspace(0, 1, w, dtype=F).reshape((w,) + (1,) * (a.ndim - 1)); o = a[:n].copy(); o[:w] = a[n:] * (1 - t) + a[:w] * t; return np.moveaxis(o, 0, ax)
def crop(L, y0, y1, w): return every(L, lambda a: rs(tileable(a[y0:y1], w, 0), S, S))
def detail(n, k=1): l = lum(lin(rd(n, 'diff'))); return (l / l.mean()) ** k
def old(i): im = Image.open(W + 'build.webp').convert('RGB'); w = im.width; return lin(np.asarray(im.crop((0, i * w, w, i * w + w)).resize((S, S), Image.LANCZOS)))
yy = (np.arange(S) / S)[:, None]; xx = (np.arange(S) / S)[None]

def field():
    L = simple('brown_mud_dry', (116, 90, 58), .6, .9, .8); st = grade(lin(rd('raked_dirt', 'diff')), (150, 124, 74), .6, 1.4, .5); ph = (yy * 8) % 1; rg = (.5 - .5 * np.cos(ph * 2 * np.pi)).astype(F)
    L['c'] = L['c'] * (.62 + .6 * rg)[..., None] * .62 + st * rg[..., None] * .42; L['n'][..., 1] = np.clip(L['n'][..., 1] + np.sin(ph * 2 * np.pi) * .7, -1, 1); L['h'] = np.clip(L['h'] * .35 + rg * .65, 0, 1); L['a'] = L['a'] * (.6 + .4 * rg); return L
def bands(stone, brick, sm, bm, crop_, ch=.5): # opus mixtum: дялан камък, препасан с тухли; подредбата е като в обикновения слой
    A = simple(stone, sm, ch, .92, .5); y0 = int(.69 * S); B = simple(brick, bm, .45, .95, .3); B = every(B, lambda a: rs(tileable(a[:crop_[0], :crop_[1] + 200], 200, 1), S, S - y0))
    for k in A: A[k][y0:] = B[k]
    mort = np.array([.37, .32, .25], F)
    for e in (y0, S - 8):
        for d in range(-14, 15):
            k = 1 - (abs(d) / 15) ** 2; q = (e + d) % S; A['c'][q] = A['c'][q] * (1 - k) + mort * (.8 + .4 * lum(A['c'][q])) * k; A['n'][q] *= 1 - k * .7; A['h'][q] = A['h'][q] * (1 - k) + .25 * k; A['r'][q] = A['r'][q] * (1 - k) + .95 * k
    return A
def thatch(n, y0, y1, mean, ch=.55, con=1.0):
    L = simple(n, mean, ch, con, .7); L = crop(L, y0, y1, 330); p = (yy * 5) % 1; st = (np.clip(p * 7, 0, 1) * .4 + .6).astype(F); L['c'] = L['c'] * st[..., None] / st.mean()
    L['n'][..., 1] = np.clip(L['n'][..., 1] + np.where(p < .06, .45, 0), -1, 1); L['h'] = np.clip(L['h'] * .55 + p * .45, 0, 1).astype(F); L['a'] = L['a'] * (.55 + .45 * st); return L
def felt(): # валяна вълна със зашити платна
    L = photo('curly_teddy_natural'); o = old(6); o = np.stack([blur(o[..., i], 5) for i in range(3)], -1); w = detail('curly_teddy_natural', .8); L['c'] = np.clip(o * .92 * np.clip(w, .5, 1.3), 0, .85); L['n'] = L['n'] * .55; L['r'] = np.clip(L['r'], .85, 1)
    d = np.minimum(np.abs(xx - .5), np.minimum(xx, 1 - xx)); s = np.exp(-(d / .006) ** 2).astype(F); L['n'][..., 0] = np.clip(L['n'][..., 0] + s * np.sign(np.where(xx < .25, xx, np.where(xx < .75, xx - .5, xx - 1))) * .7, -1, 1); L['c'] = L['c'] * (1 - .3 * s)[..., None]
    for y in np.arange(0, 1, 1 / 32): # шев с дебел конец
        for x0 in (0, .5):
            t = np.linspace(-1, 1, 60)
            for u in t:
                X = int((x0 + u * .014) * S); Y = int((y + u * .006) * S); r = 5
                for a in range(-r, r + 1):
                    e = (a / r); L['c'][(Y + a) % S, X % S] = np.array([.24, .13, .06]) * (1.15 - .6 * abs(e)); L['n'][(Y + a) % S, X % S] = (0, -e * .8); L['h'][(Y + a) % S, X % S] = .9
    return L
SHEV = '''rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr ................................ obobobobobobobobobobobobobobobob ................................ ................................ ................................ ...b.........b.....b.........b.. ....r...r...r.......r...r...r... ...r...rrr...r.....r...rrr...r.. ..r...rr.rr...r...r...rr.rr...r. .r...rr.b.rr...r.r...rr.b.rr...r r...rr.b.b.rr...r...rr.b.b.rr... ...rr.b.o.b.rr.....rr.b.o.b.rr.. b.rr.b.o.o.b.rr.b.rr.b.o.o.b.rr. rrr.b.o.r.o.b.rrrrr.b.o.r.o.b.rr rr.b.o.rrr.o.b.rrr.b.o.rrr.o.b.r rrr.b.o.r.o.b.rrrrr.b.o.r.o.b.rr b.rr.b.o.o.b.rr.b.rr.b.o.o.b.rr. ...rr.b.o.b.rr.....rr.b.o.b.rr.. r...rr.b.b.rr...r...rr.b.b.rr... .r...rr.b.rr...r.r...rr.b.rr...r ..r...rr.rr...r...r...rr.rr...r. ...r...rrr...r.....r...rrr...r.. ....r...r...r.......r...r...r... ...b.........b.....b.........b.. ................................ ................................ obobobobobobobobobobobobobobobob ................................ rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'''.split() # 32×32: r червено, b черно, o охра
def shevitsa(): # кръстат бод върху лен: същият мотив 32×32, но всяка клетка е истински кръст от конец
    N, q = 32, S // 32; M = np.array([['.rbo'.index(c) for c in r] for r in SHEV]); cols = lin(np.array([[232, 222, 198], [160, 26, 24], [38, 26, 22], [196, 138, 40]], F))
    L = photo('hessian_230'); base = np.clip(detail('hessian_230', .75), .55, 1.35); L['c'] = cols[0] * .8 * base; L['n'] = L['n'] * .8; L['h'] = L['h'] * .35; L['r'][:] = .95
    v, u = np.mgrid[0:q, 0:q] / q; tile = np.zeros((q, q, 4), F) # яркост, nx, ny, маска
    for k, (a, b) in enumerate((((u + v) - 1, (u - v)), ((u - v), (u + v) - 1))):
        d = a / .34; m = (np.abs(d) < 1) & (np.abs(b) < .93); tw = .85 + .15 * np.sin(b * 34 + d * 2.5); dirv = np.array([1, 1]) if k == 0 else np.array([1, -1]); r = np.sqrt(np.maximum(1 - d * d, 0))
        for ch, val in enumerate(((.45 + .6 * r) * tw, d * .62 * dirv[0], d * .62 * dirv[1] * (-1), np.ones_like(d))): tile[..., ch] = np.where(m, val, tile[..., ch])
    rng = np.random.default_rng(7)
    for j in range(N):
        for i in range(N):
            if M[j, i]:
                sl = np.s_[j * q:(j + 1) * q, i * q:(i + 1) * q]; m = tile[..., 3:]; L['c'][sl] = L['c'][sl] * (1 - m * .92) + cols[M[j, i]] * tile[..., :1] * (1.05 + rng.random() * .3) * m; L['n'][sl] = L['n'][sl] * (1 - m) + tile[..., 1:3] * m; L['h'][sl] = np.where(m[..., 0] > 0, .5 + .5 * tile[..., 0], L['h'][sl]); L['r'][sl] = np.where(m[..., 0] > 0, .72, L['r'][sl]); L['a'][sl] *= .75 + .25 * m[..., 0]
    return L
def cloth():
    L = photo('rough_linen'); o = old(13); o = np.stack([blur(o[..., i], 7) for i in range(3)], -1); L['c'] = np.clip(o * np.clip(detail('rough_linen', 2.0), .45, 1.4) * .92, 0, .85); g = np.gradient(blur(lum(o)[..., 0], 10), axis=1); L['n'][..., 0] = np.clip(L['n'][..., 0] * .8 - g / np.abs(g).max() * .55, -1, 1); return L

G = [ # име, рецепта, приоритет по област: '*' навсякъде
  ('grass', lambda: simple('leafy_grass', (125, 125, 121), .32, 1.1, .85), '*'),
  ('dirt', lambda: simple('brown_mud_dry', (120, 97, 70), .6, .9, .7), '*'),
  ('rock', lambda: simple('marble_cliff_01', (132, 125, 113), .4, .95, .45), '*'),
  ('sand', lambda: simple('coast_sand_01', (186, 164, 124), .5, .75, .9, .9), '*'),
  ('snow', lambda: simple('snow_02', (226, 232, 240), .2, .22, .9, .7, rough=(.55, 1)), 'rila balkan rhodope'),
  ('forest', lambda: simple('forest_leaves_02', (94, 80, 50), .8, 1.0, .8), '*'),
  ('field', field, 'ludogorie danube thrace coast'),
  ('pave', lambda: simple('cobblestone_floor_08', (130, 122, 108), .55, 1.0, .5), 'ludogorie thrace coast rila danube'),
  ('scree', lambda: simple('rocks_ground_01', (134, 128, 117), .5, 1.05, .6), 'rila balkan rhodope'),
  ('alpine', lambda: simple('aerial_rocks_04', (96, 94, 66), .5, .95, .75), 'rila balkan rhodope'),
  ('meadow', lambda: simple('forrest_ground_01', (128, 128, 118), .45, 1.0, .85), 'balkan rhodope rila strandzha'),
  ('drygrass', lambda: simple('sparse_grass', (128, 116, 88), .5, 1.0, .8), 'thrace danube coast ludogorie'),
  ('earth', lambda: simple('dry_ground_rocks', (150, 120, 84), .6, .95, .7), 'thrace coast'),
  ('mud', lambda: simple('brown_mud_03', (74, 61, 47), .6, .9, .6, rough=(.42, 1.4)), 'danube ludogorie balkan strandzha'),
  ('leaves', lambda: simple('forest_leaves_03', (92, 76, 50), .9, 1.0, .5), 'strandzha ludogorie balkan'),
  ('needles', lambda: simple('forest_leaves_04', (104, 80, 54), .7, .95, .8), 'rila rhodope'),
  ('sandstone', lambda: simple('cliff_side', (150, 116, 84), .6, .95, .5), 'danube balkan ludogorie'),
  ('mossrock', lambda: simple('mossy_rock', (98, 102, 74), .85, .95, .5), 'balkan rhodope strandzha rila'),
  ('oldpave', lambda: simple('cobblestone_floor_04', (118, 112, 92), .7, 1.0, .5), 'ludogorie balkan danube'),
  ('stones', lambda: simple('gray_rocks', (126, 122, 110), .6, 1.0, .5), 'balkan rila rhodope'),
]
B = [
  ('plaster', lambda: soft(simple('medieval_wall_01', (196, 182, 154), .6, .95, .55, 1), .8), '*'),
  ('roman', lambda: bands('castle_wall_slates', 'medieval_red_brick', (150, 138, 116), (140, 90, 68), (600, 1280)), 'thrace coast danube rila'),
  ('tiles', lambda: soft(simple('clay_roof_tiles_02', (138, 82, 58), .5, .95, .4), .5), 'thrace coast danube rila'),
  ('planks', lambda: simple('brown_planks_09', (122, 98, 72), .65, 1.15, .5), '*'),
  ('logs', lambda: simple('beam_wall_01', (118, 96, 74), .55, 1.05, .3), '*'),
  ('thatch', lambda: thatch('reed_roof_04', 140, 2048, (134, 112, 74)), '*'),
  ('felt', felt, 'ludogorie coast'),
  ('shevitsa', shevitsa, 'ludogorie coast balkan'),
  ('ashlar', lambda: soft(simple('sandstone_blocks_05', (158, 148, 128), .55, .95, .5), .7), '*'),
  ('marble', lambda: soft(simple('marble_rock_02', (188, 182, 168), .4, .5, .6, .6, rough=(.34, .8)), .75), 'thrace coast'),
  ('rockface', lambda: simple('marble_cliff_03', (134, 126, 112), .4, .85, .5), '*'),
  ('turf', lambda: simple('leafy_grass', (86, 92, 52), .4, 1.1, .85), '*'),
  ('hide', lambda: simple('fabric_leather_02', (132, 104, 74), .8, 1.3, .3), 'ludogorie coast'),
  ('cloth', cloth, '*'),
  ('bark', lambda: simple('bark_brown_02', (112, 92, 70), .55, 1.0, .5), '*'),
  ('dirt', lambda: simple('brown_mud_dry', (120, 97, 70), .6, .9, .7), '*'),
  ('clay', lambda: simple('rough_plaster_broken', (172, 144, 106), .7, .95, .5), 'balkan thrace strandzha danube ludogorie'),
  ('daub', lambda: soft(simple('plaster_stone_wall_02', (176, 160, 134), .7, 1.0, .4), .75), 'rhodope rila balkan strandzha'),
  ('roman2', lambda: bands('castle_wall_varriation', 'church_bricks_03', (146, 136, 118), (138, 88, 64), (700, 1500), .6), 'thrace coast rila'),
  ('ashlar2', lambda: simple('rustic_stone_wall', (148, 138, 118), .5, .95, .5), 'ludogorie thrace danube'),
  ('rubble', lambda: simple('mossy_stone_wall', (112, 106, 84), .8, .95, .4), 'balkan strandzha rhodope rila'),
  ('tiles2', lambda: simple('roof_3', (134, 100, 66), .7, .95, .4), 'thrace coast rila'),
  ('thatch2', lambda: thatch('reed_roof_03', 560, 2048, (112, 98, 66), .7), 'balkan rhodope rila strandzha'),
  ('planks2', lambda: simple('weathered_brown_planks', (116, 90, 70), .55, 1.05, .4), 'balkan danube rhodope coast'),
  ('logs2', lambda: simple('wooden_rough_planks', (102, 94, 62), .6, 1.0, .3), 'balkan rhodope strandzha rila'),
  ('rockgray', lambda: simple('marble_rock_01', (138, 132, 120), .5, .85, .5), 'rila rhodope thrace strandzha'),
  ('rockmoss', lambda: simple('mossy_rock', (106, 108, 80), .85, .95, .5), 'balkan rhodope strandzha rila'),
  ('pinebark', lambda: simple('pine_bark', (112, 88, 70), .35, 1.0, .4), 'rila rhodope balkan'),
]
def sheet(L, s): # лист S×4S в сиво и цвят
    c = np.asarray(Image.fromarray(srgb(L['c']).astype(np.uint8)).resize((s, s), Image.LANCZOS)); o = np.zeros((s * 4, s, 3), np.uint8); o[:s] = c
    g = lambda a, w: np.clip(rs(a[..., None], w, w)[..., 0], 0, 255)[..., None].astype(np.uint8)
    o[s:2 * s] = g(L['n'][..., 0] * 127 + 128, s); o[2 * s:3 * s] = g(L['n'][..., 1] * 127 + 128, s); h = s // 2
    o[3 * s:3 * s + h, :h] = g(L['r'] * 255, h); o[3 * s:3 * s + h, h:] = g(L['h'] * 255, h); o[3 * s + h:, :h] = g(L['a'] * 255, h); o[3 * s + h:, h:] = 128; return o
def job(t):
    k, i, name, f = t; L = f(); p = f'{OUT}/ultra-{k[0]}{i:02d}-{name}.webp'
    Image.fromarray(sheet(L, S)).save(p, quality=88, method=5); np.save(f'{OUT}/.half-{k[0]}{i:02d}.npy', sheet(L, S // 2)); print(name, os.path.getsize(p) // 1024, 'KB', flush=True)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); T = [(k, i, n, f) for k, X in (('ground', G), ('build', B)) for i, (n, f, _) in enumerate(X) if not ONLY or n in ONLY]
    pid = []
    # рецептите са ламбда: всеки процес си взема поредните слоеве
    P = 3; os.environ['OMP_NUM_THREADS'] = '1'
    for w in range(0 if '--finish' in sys.argv else P):
        c = os.fork()
        if not c:
            for t in T[w::P]: job(t)
            os._exit(0)
        pid.append(c)
    bad = [p for p in pid if os.waitpid(p, 0)[1]]
    if bad: sys.exit('слой се провали')
    ALIAS = {'dirt': ('ground', 'dirt'), 'rockmoss': ('ground', 'mossrock')} # един и същи материал не се сваля два пъти
    J = {'v': 1, 'size': {'ultra': S, 'high': S // 2}}; un = []
    for k, X in (('ground', G), ('build', B)):
        J[k] = [dict(n=n, r=r) for n, _, r in X]
        for i, (n, _, r) in enumerate(X):
            if k == 'build' and n in ALIAS: continue
            un.append((k, i, n))
    for q in range(0, len(un), 2): # „високо": по два слоя във файл
        hf = f'high-{q // 2:02d}.webp'; h = [np.load(f'{OUT}/.half-{k[0]}{i:02d}.npy') for k, i, _ in un[q:q + 2]]; h += [np.zeros_like(h[0])] * (2 - len(h)); Image.fromarray(np.concatenate(h, 1)).save(f'{OUT}/{hf}', quality=86, method=5)
        for x, (k, i, n) in enumerate(un[q:q + 2]): J[k][i].update(u=f'ultra-{k[0]}{i:02d}-{n}.webp', h=hf, x=x)
    for i, e in enumerate(J['build']):
        if e['n'] in ALIAS:
            k, n = ALIAS[e['n']]; s = next(v for v in J[k] if v['n'] == n); e.update({q: s[q] for q in 'uhx'})
    json.dump(J, open(f'{OUT}/hd.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    keep = {e[q] for e in J['ground'] + J['build'] for q in 'uh'}
    for f in os.listdir(OUT):
        if f.endswith('.webp') and f not in keep: os.remove(f'{OUT}/{f}')
    if '--keep' not in sys.argv: [os.remove(f'{OUT}/{f}') for f in os.listdir(OUT) if f.startswith('.')]
    t = lambda q: sum(os.path.getsize(f'{OUT}/{f}') for f in {e[q] for e in J['ground'] + J['build']}) / 1048576
    print(f"ultra {t('u'):.1f} MB, high {t('h'):.1f} MB")
