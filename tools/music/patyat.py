"""Музиката на „Пътят на яйцето“: rebra (сърцето под земята), mayka (напрежение при ранената змеица), dar (побутва яйцето: топло разгръщане).
python3 patyat.py <orch.pkl> <стара банка .pkl> <rebra|mayka|dar> <изход.wav>
rebra: такт = 3 сек, два такта = един удар на ребрата (SARTSE.period 6 сек); цялата е 48 сек и върви по часа на сървъра, та светлината и музиката дишат заедно."""
import sys
import numpy as np
from scipy.io import wavfile
import orkestar as O
from orkestar import SR, Score
from score import SCALES
from themes import PESEN

A, A2 = PESEN['A'], PESEN['A2']
G_REBRA = dict(harp=10, glock=12, timp=8, men=-3, women=-3, girls=-2, cb=0, vc=2, vctr=4, vlatr=7, vlntr=9, vln1=6, kaval=-5, drums=2, monks=-2)
G_DAR = dict(harp=8, glock=12, timp=6, men=-6, women=-4, girls=-1, cb=-3, vc=2, tbn=-4, vln1=4, vln2=3, vla=2, hn=1, kaval=0, cym=2)


def rebra():
    s = Score([2, 2, 3], [3 / 7] * 16, SCALES['dorian'], 62, 6, 3.0, 48); lit = lambda b, hi: [(b, .10), (b + .75, hi), (b + 1.3, hi * .6), (b + 2, .04)]
    ch = ['0', '0', '3', '0', '6', '3', '4', '0']
    for k, c in enumerate(ch):  # всеки удар: светва, отваря се, угасва
        b = 2 * k; hi = .34 + .05 * (k % 4); s.harmony([('vctr', 41, 55), ('vlatr', 57, 69), ('vlntr', 72, 86)], c, b, lit(b, hi)); s.harmony([('cb=', 26, 38), ('vc=', 38, 50)], f'{c} {c}', b, lit(b, hi + .12)); s.timp(b, 0, 41 + (s.deg(int(c)) - 41) % 12, .30, .7); s.timp(b, .9, 41 + (s.deg(int(c)) - 41) % 12, .2, .5)
        s.pluck('harp', 'harp', '0 4 7 9 11 - - | . . . . . . .' if k % 2 == 0 else '0 3 7 10 9 - - | . . . . . . .' if c in '03' else '1 4 6 8 11 - - | . . . . . . .', b, .34, octv=0)
    s.harmony([('monks', 38, 50)], '0 0 3 3', 4, .45); s.harmony([('girls', 65, 77)], '6 6 3 3', 8, [(8, .25), (10, .55), (12, .2)]); s.line('kaval', '. . 4 - 3 4 - | 2 - - - - - -', 6, .5, breath=1); s.line('kaval', '. . 7 - 5 4 - | 5 - 4 - 2 - -', 12, .55, breath=1); s.pluck('glock', 'glock', '. . . . 7 - 11 | . . . . . . .', 10, .25)
    return s, 48.25, -20., G_REBRA


def mayka():
    s = Score([2, 2, 3], [3.2 / 7] * 15, [0, 1, 3, 5, 7, 8, 10], 62, 6, 3.0, 15); wave = lambda b, n, lo, hi: [(b + i, lo if i % 2 == 0 else hi) for i in range(n + 1)]
    s.harmony([('cb=', 26, 38)], '0 0 0 0 0 1 1 0 0 0 0 6 6 1 0', 0, wave(0, 15, .30, .46)); s.harmony([('vctr', 38, 50)], '0 0 0 0 1 1 1 0 0 0 6 6 6 1 0', 0, wave(0, 15, .22, .42)); s.harmony([('vlatr', 62, 70)], '0 0 1 1 1 0 0 3 3 1 1 0', 2, wave(2, 12, .14, .36))
    # дъхът ѝ: два тежки удара и дълга тишина; никога на същото място
    for b, i, v in ((0, 0, .5), (0, 1.2, .34), (2, 2, .44), (4, 0, .55), (4, 1.2, .38), (6, 4, .42), (8, 0, .52), (8, 1.2, .36), (10, 2, .46), (12, 0, .6), (12, 1.2, .4), (13, 4, .36)): s.hit('taiko', b, i, v, 1, 'drums'); s.hit('bd', b, i, v * .8, .7, 'drums')
    s.line('gadulka', '. . . . . . . | 4 - - - 5 - - | 4 - - - - - . | . . . . . . . | 1 - - - 0 - - | -1 - 0 - - - .', 1, [(1, .4), (3, .62), (7, .5)], octv=0, breath=9); s.line('gadulka', '7 - - - 8 - - | 7 - 5 - 4 - - | 5 - 4 - 3 1 - | 0 - - - - - .', 9, [(9, .45), (11, .72), (13, .45)], breath=9)
    s.harmony([('women', 60, 70)], '1 1 0', 6, [(6, .15), (7.5, .5), (9, .15)]); s.harmony([('hn', 45, 57), ('hn', 50, 62)], '1 0', 12, [(12, .1), (13, .40), (14, .12)]); s.hit('gong', 7, c=.2, g=.6); s.motor('harp', '0 . . . 1 . .', '0 1 0', 12, .3, 38, name='harp')
    return s, 48.25, -20., {**G_REBRA, 'gadulka': 0, 'women': -4, 'hn': 3}


def dar():
    p = .258; s = Score([2, 2, 3], [p * 1.05, p] + [p] * 7 + [p * 1.06] + [p] * 7 + [p * 1.08] + [p * 1.03] * 2 + [p * 1.15, p * 1.4], SCALES['mixo'], 67, 4.5, 2.6, 22); C = '0 3 4 0 0 3 4 0'
    s.pluck('harp', 'harp', '-7 -5 -3 0 2 4 7 | 9 11 14 - - - -', 0, .5); s.harmony([('cb=', 31, 43), ('vc=', 43, 55), ('vla', 55, 67), ('vln2', 62, 74)], '3 4', 0, [(0, .15), (2, .55)]); s.hit('swell', 2, c=.3, g=.35, back=2.05)
    s.line('vla', A, 2, [(2, .56), (7, .74), (10, .66)]); s.line('hn', A, 2, [(2, .40), (7, .60), (10, .55)], octv=-12); s.harmony([('cb=', 31, 43), ('vc=', 43, 55), ('vln2', 62, 74), ('vln1', 71, 86)], C, 2, [(2, .40), (7, .60), (10, .60)], avoid=('vla',)); s.motor('harp', '0 . 2 3 4 3 2 / 0 . 2 3 5 4 3', C, 2, .5, 50, name='harp')
    s.line('vln1', A, 10, [(10, .70), (15, .92), (18, .62)], octv=12); s.line('vln2', A, 10, [(10, .62), (15, .84), (18, .55)]); s.line('women', A, 10, [(10, .5), (15, .75), (18, .5)]); s.line('hn', PESEN['L'], 10, [(10, .55), (15, .84), (18, .4)], octv=-12); s.line('vc', PESEN['L'], 10, [(10, .55), (15, .8), (18, .45)], octv=-12)
    s.harmony([('cb=', 31, 43), ('tbn=', 43, 55), ('tbn', 50, 62), ('vla', 57, 69)], C, 10, [(10, .45), (15, .74), (18, .4)], avoid=('vln2',)); s.motor('harp', '0 . 2 3 4 3 2 / 0 . 2 3 5 4 3', C, 10, .6, 50, name='harp'); s.timproll(13, 15, 43, .08, .5); s.hit('swell', 15, c=.3, g=.5, back=2.05); s.timp(15, 0, 48, .5)
    s.line('kaval', A2, 18, [(18, .62), (22, .42)], octv=12, breath=2); s.motor('harp', '0 . 2 . 4 . 3', '0 3 4 0', 18, .36, 50, name='harp'); s.harmony([('cb=', 31, 43), ('vc=', 43, 55), ('vla', 55, 67), ('vln2', 62, 74)], '0 3 4 0', 18, [(18, .40), (22, .08)], avoid=('kaval',)); s.pluck('glock', 'glock', '. . . . . . . | . . . . . . . | . . . . . . . | 0 - 2 - 4 - 7', 18, .26, octv=12)
    return s, 45.5, -18., G_DAR


if __name__ == '__main__':
    name = sys.argv[3]; O.load(sys.argv[1], sys.argv[2]); s, end, lufs, gain = globals()[name](); x = s.H.mix(1., gain)
    if name != 'dar':  # примка: опашката се завърта в началото
        n = int((s.bt[-1] - s.bt[0]) * SR); i = int(s.bt[0] * SR); y = x[i:i + n].copy(); rest = x[i + n:]; y[:len(rest)] += rest; y[-i:] += x[:i]; x = O.master(np.concatenate([y, y, y]), lufs)[n:2 * n + int(1.2 * SR)]; x[n:] *= np.linspace(1, 0, len(x) - n)[:, None]
    else: x = O.master(x, lufs)[:int(end * SR)]; f = int(1.6 * SR); x[-f:] *= np.cos(np.linspace(0, np.pi / 2, f))[:, None] ** 2
    print(name, 'тактове до', round(s.bt[-1], 2), 'дължина', round(len(x) / SR, 2), 'LUFS', round(float(O.E.loudness(x)), 1), 'връх', round(float(np.abs(x).max()), 2)); wavfile.write(sys.argv[4], SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
