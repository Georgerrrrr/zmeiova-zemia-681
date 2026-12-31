"""„Излюпването“ и „Полетът“ за пълния оркестър (orkestar.py). Песента на змейчето (PESEN от themes.py) е една и съща в двете. Сол миксолидийски, 7/8.
python3 nachalo_ork.py <orch.pkl> <стара банка .pkl> <izlyupvane|polet> <изход.wav>"""
import sys
import numpy as np
from scipy.io import wavfile
import orkestar as O
from orkestar import SR, Score
from score import SCALES
from themes import PESEN

A, A2, B, L, R = (PESEN[k] for k in ('A', 'A2', 'B', 'L', 'r')); CA, CB, C4 = '0 3 4 0 0 3 4 0', '0 3 6 4 0 3 4 2', '0 3 4 0'
H1, H2 = '0 . 2 . 4 . 3 / 0 . 2 . 3 . 4', '0 . 2 3 4 3 2 / 0 . 2 3 5 4 3'
GAIN = dict(harp=8, glock=11, tamb=9, timp=6, men=-5, women=-2, cb=-4, tbn=-3, vln1=3, vln2=1, drums=3, cym=4, gadulka=-1, girls=0)
SOFT = {**GAIN, 'vc': 7, 'vla': 7, 'vln2': 6, 'vln1': 9, 'cb': 2, 'hn': 4, 'girls': -1, 'glock': 14}  # при излюпването струните са по-близо


def izlyupvane():
    p = .222; s = Score([2, 2, 3], [p, p * 1.03] + [p] * 3 + [p * 1.06] + [p] * 3 + [p * 1.10] + [p * 1.02] * 2 + [p * 1.14, p * 1.35], SCALES['mixo'], 67, 4.5, 2.4, 22)
    s.motor('harp', '0 . . . 2 . . / 0 . 2 . 4 . 3', '0 0', 0, .34, 55, name='harp'); s.harmony([('vlatr', 62, 71), ('vlntr', 74, 83)], '0 0', 0, [(0, .10), (1.6, .34), (2, .2)]); s.hit('nep', 1, 4, .35, .5)
    s.line('kaval', A, 2, [(2, .55), (7, .78), (10, .6)], octv=12, breath=2); s.motor('harp', H1, CA, 2, .42, 50, name='harp')
    s.harmony([('vc=', 43, 55), ('vla', 55, 67)], CA, 2, [(2, .14), (7, .42), (10, .34)], avoid=('kaval',)); s.harmony([('vln2', 62, 74)], '0 3 4 0', 6, [(6, .1), (8, .4), (10, .34)], avoid=('kaval',)); s.pluck('glock', 'glock', A.split('|')[0] + '|' + '. . . . . . .', 6, .3, octv=12, g=.6)
    s.line('vln1', A2, 10, [(10, .44), (12, .70), (14, .36)], octv=12); s.line('vla', A2, 10, [(10, .40), (12, .62), (14, .3)]); s.line('girls', A2, 10, .62); s.line('hn', '0 - - - 2 - - | 3 - - - - - - | 1 - - - - - - | 2 - - - - - -', 10, [(10, .1), (12, .42), (14, .16)], octv=-12)
    s.harmony([('cb=', 31, 43), ('vc=', 43, 55), ('vln2', 62, 74)], C4, 10, [(10, .34), (12, .58), (14, .22)], avoid=('vla', 'vln1')); s.motor('harp', H2, C4, 10, .5, 50, name='harp'); s.pluck('glock', 'glock', '. . . . . . . | . . . . . . . | . . . . . . . | 0 - 2 - 4 - 7', 10, .28, octv=12, g=.6)
    return s, 26.0


def polet():
    p = .164; s = Score([2, 2, 3], [p] * 4 + [p * 1.05] + [p] * 31 + [p * 1.03] + [p * 1.02] * 7 + [p] * 16 + [p * 1.10, p * 1.2, p * 1.35, p * 1.6], SCALES['mixo'], 67, 5, 2.6, 75)
    # 0–5: каца и се отлепя
    s.harmony([('cb=', 31, 43), ('vctr', 43, 59), ('vlatr', 59, 71), ('vlntr', 71, 83)], '0 0 0 0 4', 0, [(0, .12), (3, .4), (5, .86)]); s.drums('B . . . . . . / B . . . d . .', 0, 4, [(0, .4), (4, .7)]); s.drums('D . x . x s x', 4, 1, .8); s.timproll(2.5, 5, 43, .1, .85); s.hit('swell', 5, c=.3, g=.8, back=2.05); s.line('hn', '. . . . . . . | . . . . . . . | 0 - - - - - - | 4 - - - - - - | 5 - - - 6 - -', 0, [(2, .3), (5, .8)], octv=-12)
    # 5–12 кавалът пее песента, под него всичко лети
    s.line('kaval', A, 5, [(5, .8), (13, .85)], octv=12); s.motor('harp', H2, CA, 5, .55, 50, name='harp'); s.motor('vla', '. 1 2 1 2 1 2', CA, 5, [(5, .44), (13, .56)], 55, .8); s.motor('vc', '0 . 2 . 0 . 2', CA, 5, [(5, .5), (13, .6)], 43, .9); s.harmony([('cb=', 31, 43), ('vln2', 62, 74)], CA, 5, [(5, .34), (13, .46)], avoid=('kaval',)); s.drums('d . . . d . . / d . . m d . m', 5, 8, .55)
    # 13–20 гъдулката и виолите
    s.line('gadulka', A, 13, [(13, .85), (21, .95)]); s.line('vla', A, 13, [(13, .5), (21, .74)]); s.line('kaval', R, 13, .7, octv=12, breath=9); s.motor('tamb', '0 . 2 3 0 3 2', CA, 13, .65, 50, .8, 'tamb', .8); s.motor('vc', '0 . 2 0 3 0 2', CA, 13, [(13, .55), (21, .76)], 43); s.harmony([('cb=', 31, 43), ('vln2', 62, 74), ('vln1', 71, 86)], CA, 13, [(13, .3), (17, .46), (21, .76)], avoid=('gadulka',)); s.line('hn', L, 13, [(13, .2), (21, .72)], octv=-12); s.drums('D . m . d . s / D . m m d . s', 13, 8, [(13, .55), (21, .85)]); s.hit('swell', 21, c=.9, g=.7, back=4.05)
    # 21–28 над вала
    s.line('vln1', B, 21, [(21, .78), (29, .92)], octv=0 + 12, acc=.3); s.line('vln2', B, 21, [(21, .74), (29, .88)]); s.line('women', B, 21, .72); s.harmony([('cb=', 31, 43), ('tbn=', 43, 55), ('tbn', 50, 62)], CB, 21, [(21, .5), (29, .82)], avoid=('vln2',)); s.harmony([('hn', 50, 62), ('hn', 55, 67)], CB, 21, [(21, .6), (29, .88)], avoid=('vln2',)); s.motor('vc', '0 . 2 0 3 0 2', CB, 21, .8, 43); s.motor('vla', '. 1 2 1 2 1 2', CB, 21, .74, 55)
    # 29–36 широко над Дунав
    s.line('vln1', A, 29, [(29, .94), (37, 1.)], octv=12, acc=.4); s.line('vln2', A, 29, .92, acc=.3); s.line('hn', A, 29, .94, octv=-12, acc=.6); s.line('women', A, 29, .92); s.line('gaida', A, 29, .72, octv=12); s.line('tpt', '. . . . . . . | . . . . . . . | . . . . . . . | . . . . 0 2 4 | 4 - - - 2 - - | 3 - - - 5 - - | 4 - 4 - 1 - 1 | 2 - - - - - -', 29, [(32, .6), (37, .95)], acc=.6)
    s.harmony([('cb=', 31, 43), ('tba=', 31, 43), ('tbn=', 43, 55), ('tbn', 50, 62)], CA, 29, .88, acc=.4, avoid=('women',)); s.harmony([('men', 50, 62), ('vla', 59, 71)], CA, 29, .85, avoid=('women',)); s.motor('vc', '0 . 0 0 3 0 2', CA, 29, .9, 43)
    # 37–44 облаците: само хор, арфа и песен отдалече
    s.harmony([('cb=', 31, 43), ('vc=', 43, 55), ('vla', 55, 67), ('vln2', 64, 76), ('vln1', 74, 88)], '0 3 6 4 0 3 4 0', 37, [(37, .5), (39, .28), (45, .42)], avoid=('kaval',)); s.harmony([('girls', 67, 76), ('girls', 71, 83)], '0 3 6 4 0 3 4 0', 37, .6, avoid=('kaval',)); s.line('kaval', L, 37, .72, octv=12, breath=2); s.motor('harp', H2, '0 3 6 4 0 3 4 0', 37, .5, 50, name='harp'); s.pluck('glock', 'glock', A, 37, .26, octv=12, g=.45)
    # 45–52 пак надолу към вятъра
    s.line('gadulka', B, 45, [(45, .8), (53, .98)]); s.line('vla', B, 45, [(45, .5), (53, .85)]); s.line('vln1', B, 45, [(45, .3), (49, .6), (53, .9)], octv=12); s.motor('tamb', '0 . 2 3 0 3 2', CB, 45, .7, 50, .8, 'tamb', .8); s.motor('vc', '0 . 2 0 3 0 2', CB, 45, [(45, .5), (53, .88)], 43); s.harmony([('cb=', 31, 43), ('vln2', 62, 74)], CB, 45, [(45, .4), (53, .8)], avoid=('gadulka',)); s.harmony([('hn', 50, 62), ('hn', 55, 67), ('tbn=', 43, 55)], CB, 45, [(45, .1), (49, .4), (53, .9)], avoid=('gadulka',)); s.drums('D . m . d . s / D . m m d . s', 45, 8, [(45, .5), (53, .92)]); s.timproll(51, 53, 50, .15, .95); s.hit('swell', 53, c=.9, g=.9, back=4.05)
    # 53–60 върхът
    s.line('vln1', A, 53, [(53, .98), (60, 1.05), (61, .7)], octv=12, acc=.5); s.line('vln2', A, 53, .96, acc=.4); s.line('hn', L, 53, 1., octv=-12, acc=.6); s.line('women', A, 53, .98); s.line('gaida', A, 53, .8, octv=12); s.line('tpt', '0 - - - 2 - 2 | 3 - 5 - 3 - - | 4 - 4 - 1 - 1 | 2 - - - 4 - - | 4 - - - 2 - 2 | 3 - 5 - 7 - - | 6 - 4 - 4 - 4 | 4 - - - - - -', 53, 1., acc=.7)
    s.harmony([('cb=', 31, 43), ('tba=', 31, 43), ('tbn=', 43, 55), ('tbn', 50, 62)], CA, 53, [(53, .95), (60, 1), (61, .7)], acc=.6, rhythm=[(0, 4), (4, 7)], avoid=('women',)); s.harmony([('men', 50, 62), ('vla', 59, 74)], CA, 53, .95, avoid=('women',)); s.motor('vc', '0 . 0 0 3 0 2', '0 3 4 0 0 3 4', 53, .95, 43)
    for b, C, v, n in ((21, CB, .76, 8), (29, CA, .88, 8), (53, CA, .97, 7)):
        s.drums('D . s . D . s / D . s s D s x', b, n, v); s.drums('B . . . . . .', b, n, v, .7); s.drums('. . . . . . . / . . . . . . . / . . . . . . . / . . x s x x,x x', b, n, v, .8); s.hit('clash', b, c=v, g=.75)
        for k, c in enumerate(C.split()[:n]): m = 41 + (s.deg(int(c)) - 41) % 12; s.timp(b + k, 0, m, v - .05, .8)
    s.hit('clash', 57, c=.65, g=.5); s.hit('clash', 60, c=.9, g=.8); s.drums('O . . . . . .', 60, 1, .95)
    # 61–64 каца тихо до огъня
    s.line('kaval', A2, 61, [(61, .7), (65, .5)], octv=12, breath=2); s.motor('harp', H1, C4, 61, [(61, .5), (65, .32)], 50, name='harp'); s.harmony([('cb=', 31, 43), ('vc=', 43, 55), ('vla', 55, 67), ('vln2', 62, 74)], C4, 61, [(61, .5), (62, .34), (65, .1)], avoid=('kaval',))
    return s, 76.4


if __name__ == '__main__':
    O.load(sys.argv[1], sys.argv[2]); s, end = globals()[sys.argv[3]](); x = O.master(s.H.mix(1., SOFT if sys.argv[3] == 'izlyupvane' else GAIN))[:int(end * SR)]; f = int(1.6 * SR); x[-f:] *= np.cos(np.linspace(0, np.pi / 2, f))[:, None] ** 2
    print(sys.argv[3], 'последен такт', round(s.bt[-1], 1), 'дължина', round(len(x) / SR, 1), 'LUFS', round(float(O.E.loudness(x)), 1), 'връх', round(float(np.abs(x).max()), 2)); wavfile.write(sys.argv[4], SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
