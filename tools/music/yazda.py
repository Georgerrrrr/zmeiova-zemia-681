"""Музиката на ездата: leti (спокойна, ниско) и leti2 (същата, широка, високо) вървят такт в такт и се преливат; yazda (първото качване).
python3 yazda.py <orch.pkl> <стара банка .pkl> <leti|leti2|yazda> <изход.wav>
Сол миксолидийски, 7/8, като песента на змейчето (PESEN): тя се чува и в двете. leti: 64 такта по 1,505 сек, примка.
yazda: времената са от PARVA в render/entities-ezda.js: допир 3,2; ляга 6,1; криле 8,1; скок 9,25 сек = голямото влизане."""
import sys
import numpy as np
from scipy.io import wavfile
import orkestar as O
from orkestar import SR, Score
from score import SCALES
from themes import PESEN

M1 = '0 - - - 4 - - | - - - - 5 - 4 | 2 - - - - - - | . . . . 1 2 4 | 3 - - - 5 - - | - - - - 4 - 2 | 1 - - - - - - | - - - - - . .'
M2 = '4 - - - 7 - - | - - - - 8 - 7 | 5 - - - - - - | . . . . 4 5 7 | 6 - - - 8 - - | - - - - 7 - 5 | 4 - - - - - - | - - - - - . .'
C1, C2, CP, CI = '0 0 5 5 3 3 4 4', '0 0 3 3 6 6 0 0', '0 3 4 0 0 3 4 0', '3 3 6 6 0 0 4 4'
FORM = ['0 0 3 3 5 5 4 4', C1, C2, CI, C1, CP, '0 3 4 0 0 3 4 0', '3 3 5 5 3 3 4 4']
G_TIHO = dict(harp=8, glock=10, tamb=8, men=-6, women=-4, girls=-3, cb=-3, vc=2, vla=1, vln2=3, vln1=4, hn=0, kaval=-1, kavallow=0, gadulka=-3, ocarina=0, drums=-2, fl=2, cl=2)
G_SHIR = dict(harp=7, glock=10, tamb=8, timp=3, men=-6, women=-5, girls=-3, cb=-4, tbn=-5, vc=1, vla=0, vln2=1, vln1=3, hn=-1, drums=0, cym=1, kaval=1, gadulka=0, ocarina=2, fl=2)


def pesen(shir):
    s = Score([2, 2, 3], [.215] * 64, SCALES['mixo'], 67, 7, 2.9, 64); harp = '0 . 2 . 4 . 3 / 0 . 2 3 4 . 2 / 0 . 3 . 4 . 2 / 0 . 2 . 5 4 3'; arc = lambda b, lo, hi: [(b, lo), (b + 5, hi), (b + 8, lo)]
    for k, C in enumerate(FORM):
        b = 8 * k; up = [0, .02, .06, .04, .08, .12, .06, 0][k]
        if shir:
            s.harmony([('cb=', 31, 43), ('vc=', 43, 55), ('vla', 55, 67), ('vln2', 62, 76)], C, b, arc(b, .44 + up, .60 + up)); s.motor('vc', '0 . 2 0 3 0 2 / 0 . 2 0 3 2 .', C, b, arc(b, .42, .56 + up), 43, .8); s.motor('harp', harp, C, b, .50, 50, name='harp')
            s.drums('D . . . d . . / d . . m d . m', b, 8, arc(b, .34, .50 + up), .8); s.harmony([('hn', 50, 62), ('hn', 55, 67)], C, b, arc(b, .22, .44 + up)) if k in (1, 2, 5, 6) else None
        else:
            s.harmony([('cb=', 31, 43), ('vc=', 43, 55), ('vla', 55, 67)], C, b, arc(b, .24, .38 + up)); s.motor('harp', harp, C, b, arc(b, .36, .46), 50, name='harp')
            if k in (2, 4, 5): s.harmony([('vln2', 62, 76)], C, b, arc(b, .12, .30))
            if k in (1, 4, 5): s.drums('f . . . m . . / m . . . f . m', b, 8, .34, .5)
    if shir:
        s.harmony([('girls', 67, 79)], FORM[0], 0, [(0, .3), (5, .5), (8, .3)]); s.line('vln1', M1, 8, [(8, .56), (13, .76), (16, .6)], octv=12, breath=4); s.line('vla', M1, 8, [(8, .5), (13, .68), (16, .5)], breath=4); s.line('kaval', '. . . . . . . | . . . . . . . | . . . . 4 5 7 | 9 - 7 - - - - | . . . . . . . | . . . . . . . | . . . . 4 5 7 | 8 - 7 - 4 - .', 8, .6, octv=12, breath=9)
        s.line('hn', M2, 16, [(16, .56), (21, .80), (24, .6)], octv=-12, breath=4); s.line('vln1', M2, 16, [(16, .5), (21, .72), (24, .56)], octv=0, breath=4); s.line('women', '. . . . . . . | . . . . . . . | 5 - - - - - - | 7 - - - - - . | . . . . . . . | . . . . . . . | 7 - - - 8 - - | 7 - - - - . .', 16, .55)
        s.line('vln1', '7 - - - - - - | 5 - - - 7 - - | 8 - - - - - - | 6 - - - 8 - - | 9 - - - - - - | 7 - - - 4 - - | 8 - - - 7 - - | 6 - - - - - -', 24, arc(24, .46, .68), breath=4); s.line('vc', '0 - - - 3 - - | 5 - - - - - - | 3 - - - 6 - - | 8 - - - 6 - - | 7 - - - - - - | 4 - - - 2 - - | 4 - - - 5 - - | 4 - - - - - -', 24, arc(24, .5, .7), octv=-12, breath=4)
        s.line('women', M1, 32, .66, breath=4); s.line('hn', M1, 32, arc(32, .5, .72), octv=-12, breath=4); s.line('vln1', M1, 32, arc(32, .5, .7), octv=12, breath=4)
        s.line('vln1', PESEN['A'], 40, [(40, .66), (45, .86), (48, .66)], octv=12); s.line('vln2', PESEN['A'], 40, [(40, .6), (45, .78), (48, .6)]); s.line('women', PESEN['A'], 40, .74); s.line('hn', PESEN['L'], 40, [(40, .6), (45, .82), (48, .5)], octv=-12); s.harmony([('tbn=', 43, 55), ('tbn', 50, 62)], CP, 40, arc(40, .3, .5), avoid=('vln2',)); s.hit('swell', 40, c=.3, g=.4, back=2.05); s.hit('swell', 44, c=.3, g=.35, back=2.05)
        s.line('vc', PESEN['L'], 48, arc(48, .5, .66), octv=-12, breath=4); s.line('kaval', PESEN['r'], 48, .62, octv=12, breath=9); s.line('vln1', PESEN['L'], 48, arc(48, .4, .6), octv=12, breath=4); s.harmony([('girls', 67, 79)], FORM[7], 56, [(56, .3), (60, .46), (64, .28)])
    else:
        s.line('kaval', M1, 8, [(8, .50), (13, .66), (16, .5)], octv=12, breath=4); s.line('gadulka', M2, 16, [(16, .50), (21, .64), (24, .46)], breath=4)
        s.line('hn', '0 - - - - - - | 3 - - - - - - | 3 - - - - - - | 1 - - - - - - | 2 - - - - - - | 4 - - - - - - | 4 - - - - - - | 1 - - - - - -', 24, arc(24, .24, .40), octv=-12, breath=2); s.pluck('glock', 'glock', '. . . . . . . | 7 - 9 - - - - | . . . . . . . | . . 8 - 6 - - | . . . . . . . | 9 - 7 - - - - | . . . . . . . | . . . . . . .', 24, .24, octv=0, g=.6)
        s.line('ocarina', M1, 32, [(32, .5), (37, .62), (40, .46)], octv=12, breath=4); s.line('kaval', PESEN['A'], 40, [(40, .52), (45, .66), (48, .5)], octv=12, breath=2); s.line('cl', PESEN['L'], 48, arc(48, .36, .5), octv=0, breath=4); s.pluck('glock', 'glock', '. . . . . . . | . . . . 4 5 7 | . . . . . . . | . . . . . . . | . . . . . . . | . . . . 7 8 9 | . . . . . . . | . . . . . . .', 48, .22, g=.5)
    return s


def leti(): return pesen(False), -20.5, G_TIHO
def leti2(): return pesen(True), -18.5, G_SHIR


def yazda():
    """0–9,25 нежно: кавалът припомня песента от излюпването; скокът е върхът на crescendo; после летят."""
    q = 9.0 / 6 / 7; p = .188; s = Score([2, 2, 3], [q] * 6 + [p] * 11 + [p * 1.06, p * 1.12, p * 1.2, p * 1.5], SCALES['mixo'], 67, 5, 2.7, 9); A = PESEN['A']  # bt[6] = 9,25 сек
    s.motor('harp', '0 . . . 2 . . / 0 . 2 . 4 . 3', '0 0 0 3 4 4', 0, [(0, .3), (4, .42), (6, .6)], 55, name='harp'); s.harmony([('vc=', 43, 55), ('vla', 55, 67), ('vln2', 62, 74)], '0 0 0 3 4 4', 0, [(0, .10), (2, .28), (4, .36), (5, .50), (6, .92)], avoid=('kaval',))
    s.line('kaval', '. . . . . . . | . . . . . . . | 0 - 2 - 4 - 2 | 5 - 4 - - - - | . . 1 2 4 5 6', 0, [(2, .5), (4, .66), (5, .8)], octv=12); s.pluck('glock', 'glock', '0 - 2 - 4 - 2 | 5 - 4 - - - -', 0, .22, g=.6); s.harmony([('girls', 67, 79)], '4 4', 4, [(4, .2), (6, .8)]); s.timproll(4.4, 6, 50, .06, .82, .8); s.hit('swell', 6, c=.9, g=.7, back=4.05); s.motor('vla', '1 1 2 1 2 1 2', '4', 5, [(5, .3), (6, .85)], 55)
    t = [(6, .94), (11, .84), (14, .94), (17, .7)]
    s.line('vln1', A, 6, t, octv=12, acc=.4); s.line('vln2', A, 6, t, acc=.3); s.line('women', A, 6, .88); s.line('hn', A, 6, t, octv=-12, acc=.5); s.harmony([('cb=', 31, 43), ('tba=', 31, 43), ('tbn=', 43, 55), ('tbn', 50, 62), ('vla', 57, 71)], CP, 6, t, acc=.3, avoid=('vln2',)); s.motor('vc', '0 . 2 0 3 0 2', CP, 6, .86, 43); s.motor('harp', '0 1 2 3 4 3 2', CP, 6, .7, 50, name='harp')
    s.drums('O . s . D . s / D . s s D s x', 6, 8, [(6, .92), (12, .8), (14, .72)]); s.hit('clash', 6, c=.85, g=.8); s.timp(6, 0, 43, .9); [s.timp(6 + k, 0, 41 + (s.deg(int(c)) - 41) % 12, .74, .7) for k, c in enumerate(CP.split())]
    s.line('kaval', PESEN['A2'], 14, [(14, .72), (18, .6), (21, .3)], octv=12, breath=2); s.motor('harp', H, '0 3 4 0 0 0', 14, [(14, .56), (20, .28)], 50, name='harp'); s.harmony([('cb=', 31, 43), ('vc=', 43, 55), ('vla', 55, 67), ('vln2', 62, 74)], '0 3 4 0 0 0 0', 14, [(14, .66), (18, .40), (21, .06)], avoid=('kaval',)); s.drums('d . . . d . .', 14, 4, .45)
    return s, -18., dict(harp=8, glock=11, timp=5, men=-5, women=-3, girls=0, cb=-4, tbn=-4, vln1=3, vln2=1, drums=2, cym=4, vc=1, vla=1)


H = '0 . 2 . 4 . 3 / 0 . 2 3 4 . 2'
if __name__ == '__main__':
    name = sys.argv[3]; O.load(sys.argv[1], sys.argv[2]); s, lufs, gain = globals()[name](); x = s.H.mix(1., gain)
    if name != 'yazda':
        n = int(round((s.bt[-1] - s.bt[0]) * SR)); i = int(s.bt[0] * SR); y = x[i:i + n].copy(); rest = x[i + n:][:n]; y[:len(rest)] += rest; y[-i:] += x[:i]; x = O.master(np.concatenate([y[-n // 4:], y, y[:n // 4]]), lufs)[n // 4:n // 4 + n + int(1.2 * SR)]; x[n:] *= np.linspace(1, 0, len(x) - n)[:, None]; body = n / SR
    else: body = s.bt[-1]; x = O.master(x, lufs)[:int((body + 3) * SR)]; f = int(2 * SR); x[-f:] *= np.cos(np.linspace(0, np.pi / 2, f))[:, None] ** 2
    print(name, 'body', round(body, 2), 'дължина', round(len(x) / SR, 2), 'LUFS', round(float(O.E.loudness(x)), 1), 'такт 6 в', round(s.bt[6], 2), flush=True); wavfile.write(sys.argv[4], SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
