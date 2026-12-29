# Пече формите на лицето от MakeHuman (CC0) в client/assets/models/human.bin: по един слой отмествания за всяка черта.
# python3 tools/lica/bake.py <папка makehuman/data>   (https://github.com/makehumancommunity/makehuman, LICENSE.ASSETS.md: CC0 1.0)
import numpy as np, json, struct, sys, os
D = sys.argv[1]; BIN = os.path.join(os.path.dirname(__file__), '../../client/assets/models/human.bin')
b = open(BIN, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; H = json.loads(b[4:4 + n]); body = b[4 + n:]
if 'gene' in H: body = body[:H['gene'][0]]
hv = H['hv']; hp = np.frombuffer(body, '<i2', hv * 12, H['hp'][0]).reshape(4, hv, 3) / 12000.
V, F, cur = [], {}, None
for l in open(D + '/3dobjs/base.obj'):
    if l[:2] == 'v ': V.append([float(x) for x in l.split()[1:4]])
    elif l[:2] == 'g ': cur = l.split()[1]
    elif l[:2] == 'f ': F.setdefault(cur, []).append([int(x.split('/')[0]) - 1 for x in l.split()[1:]])
V = np.array(V); ids = lambda g: np.unique(np.concatenate([np.array(f) for f in F[g]]))
def T(name):
    d = np.zeros_like(V)
    for l in open(f'{D}/targets/{name}.target'):
        a = l.split()
        if len(a) == 4 and a[0] != '#': d[int(a[0])] = [float(x) for x in a[1:]]
    return d
mac = lambda e, s, g: T(f'macrodetails/{e}-{s}-{g}') + T(f'macrodetails/universal-{s}-{g}-averagemuscle-averageweight')
M, W = V + mac('caucasian', 'male', 'young'), V + mac('caucasian', 'female', 'young')
eyes = ids('helper-l-eye'); B = ids('body'); B = B[M[B, 1] > M[B, 1].max() - 4]
s, t = 0.10653, np.array([0, -0.8661, -0.0436])
for _ in range(6):
    Q = M[B] * s + t; j = np.concatenate([((c[:, None] - Q[None]) ** 2).sum(2).argmin(1) for c in np.array_split(hp[0], 8)]); e = np.linalg.norm(hp[0] - Q[j], axis=1)
    w = e <= np.quantile(e, .8); A, Y = M[B[j[w]]], hp[0][w]; ma, my = A.mean(0), Y.mean(0); s = ((A - ma) * (Y - my)).sum() / ((A - ma) ** 2).sum(); t = my - ma * s; t[0] = 0
I = B[j]; print('мащаб', round(s, 5), 'грешка мм: средна', round(np.median(e) * 1e3, 2), '95%', round(np.quantile(e, .95) * 1e3, 2))
both = lambda n: T(f'{n[0]}/l-{n[1]}') + T(f'{n[0]}/r-{n[1]}')
def one(n): g, x = n.split('/'); return both((g, x)) if g in ('eyes', 'ears', 'cheek') else T(n)
def shape(src, ref):  # цяла друга глава, наместена по очите: остават само чертите
    k = ref[eyes].mean(0)[0] / src[eyes].mean(0)[0]; q = src * k; return q + (ref[eyes].mean(0) - q[eyes].mean(0)) - ref
PAIR = { 'faceW': 'head/head-scale-horiz', 'fat': 'head/head-fat', 'cheekB': 'cheek/cheek-bones', 'cheekV': 'cheek/cheek-volume', 'cheekI': 'cheek/cheek-inner', 'jaw': 'chin/chin-bones', 'chinW': 'chin/chin-width', 'chinH': 'chin/chin-height', 'chinP': 'chin/chin-prominent', 'cleft': 'chin/chin-cleft', 'progn': 'chin/chin-prognathism',
  'noseW': 'nose/nose-scale-horiz', 'noseH': 'nose/nose-scale-vert', 'noseD': 'nose/nose-scale-depth', 'hump': 'nose/nose-hump', 'greek': 'nose/nose-greek', 'nostr': 'nose/nose-nostrils-width', 'tipW': 'nose/nose-point-width', 'bridge': 'nose/nose-width1', 'noseM': 'nose/nose-width2', 'noseV': 'nose/nose-volume',
  'eyeS': 'eyes/eye-scale', 'eyeH': 'eyes/eye-height2', 'eyeO': 'eyes/eye-height3', 'bag': 'eyes/eye-bag', 'lipW': 'mouth/mouth-scale-horiz', 'lipU': 'mouth/mouth-upperlip-volume', 'lipL': 'mouth/mouth-lowerlip-volume', 'lipUH': 'mouth/mouth-upperlip-height', 'lipLH': 'mouth/mouth-lowerlip-height', 'cupid': 'mouth/mouth-cupidsbow', 'philt': 'mouth/mouth-philtrum-volume',
  'earS': 'ears/ear-scale', 'earW': 'ears/ear-wing', 'lobe': 'ears/ear-lobe', 'nub': 'forehead/forehead-nubian', 'aged': 'head/head-age', 'neckD': 'neck/neck-double', 'neckW': 'neck/neck-scale-horiz' }
WORD = { 'tip': ('nose/nose-point-up', 'nose/nose-point-down'), 'curve': ('nose/nose-curve-convex', 'nose/nose-curve-concave'), 'nbase': ('nose/nose-base-up', 'nose/nose-base-down'), 'slant': ('eyes/eye-corner1-up', 'eyes/eye-corner1-down'), 'inner': ('eyes/eye-corner2-up', 'eyes/eye-corner2-down'), 'fold': ('eyes/eye-eyefold-down', 'eyes/eye-eyefold-up'), 'foldA': ('eyes/eye-eyefold-angle-up', 'eyes/eye-eyefold-angle-down'), 'epic': ('eyes/eye-epicanthus-in', 'eyes/eye-epicanthus-out'), 'eyeX': ('eyes/eye-trans-out', 'eyes/eye-trans-in'), 'deep': ('eyes/eye-push1-in', 'eyes/eye-push1-out'), 'smile': ('mouth/mouth-angles-up', 'mouth/mouth-angles-down'), 'mouthY': ('mouth/mouth-trans-up', 'mouth/mouth-trans-down'), 'mouthZ': ('mouth/mouth-trans-forward', 'mouth/mouth-trans-backward'), 'laugh': ('mouth/mouth-laugh-lines-in', 'mouth/mouth-laugh-lines-out'), 'dimple': ('mouth/mouth-dimples-in', 'mouth/mouth-dimples-out'), 'cheekY': ('cheek/cheek-trans-up', 'cheek/cheek-trans-down'), 'browY': ('eyebrows/eyebrows-trans-up', 'eyebrows/eyebrows-trans-down'), 'browA': ('eyebrows/eyebrows-angle-up', 'eyebrows/eyebrows-angle-down'), 'browZ': ('eyebrows/eyebrows-trans-forward', 'eyebrows/eyebrows-trans-backward'), 'fore': ('forehead/forehead-trans-forward', 'forehead/forehead-trans-backward') }
UNI = {'oval': 'head/head-oval', 'round': 'head/head-round', 'square': 'head/head-square', 'rect': 'head/head-rectangular', 'tri': 'head/head-triangular', 'inv': 'head/head-invertedtriangular', 'diam': 'head/head-diamond', 'earP': 'ears/ear-shape-pointed', 'chinT': 'chin/chin-triangle'}
L = {}
for k, v in PAIR.items(): L[k + '+'], L[k + '-'] = one(v + '-incr'), one(v + '-decr')
for k, (a, c) in WORD.items(): L[k + '+'], L[k + '-'] = one(a), one(c)
for k, v in UNI.items(): L[k + '+'] = one(v)
L['oldF+'] = shape(V + mac('caucasian', 'female', 'old'), W); L['oldM+'] = shape(V + mac('caucasian', 'male', 'old'), M)
for e, k in (('asian', 'steppe'), ('african', 'south')): L[k + 'M+'] = shape(V + mac(e, 'male', 'young'), M); L[k + 'F+'] = shape(V + mac(e, 'female', 'young'), W)
out, G = bytearray(), {}
for k, d in L.items():
    q = d[I] * s; q[np.linalg.norm(q, axis=1) < 2e-5] = 0; m = np.abs(q).max(); r = np.round(q / m * 127).astype(np.int8); nz = np.nonzero(r.any(1))[0]
    ec = d[eyes] * s; r0 = np.linalg.norm(M[eyes] - M[eyes].mean(0), axis=1).mean(); g = 1 + float(np.linalg.norm((M + d)[eyes] - (M + d)[eyes].mean(0), axis=1).mean() / r0) - 1
    if len(out) & 1: out += b'\0'
    G[k] = [len(out), len(nz), round(float(m), 6), [round(float(x), 5) for x in ec.mean(0)], round(g, 4)]; out += nz.astype('<u2').tobytes() + r[nz].tobytes()
while len(body) & 3: body += b'\0'
H['gene'] = [len(body), len(out)]; H['genes'] = G; h = json.dumps(H, separators=(',', ':')).encode(); h += b' ' * (-(4 + len(h)) % 4)
open(BIN, 'wb').write(struct.pack('<I', len(h)) + h + body + out); print('черти', len(G), 'байта', len(out), 'най-голямо отместване мм', {k: round(v[2] * 1e3, 1) for k, v in G.items()})
