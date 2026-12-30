"""Композициите на „681: Земя на змейове“. Всички мелодии са оригинални, писани по docs/ЗВУК.md.

Запис: число = степен на лада (0 = тоника), „-“ задържа, „.“ мълчи, „|“ нов такт, „a,b“ дели времето.
Украси: * трилер-форшлаг, ^ форшлаг отгоре, v отдолу, ~ дълъг трилер, w групето, _ плъзгане отдолу, ! провикване, ; дъх, > ударение, # и b.
Мотивът на играта („Змеят прелита“): 0 4 3 4 2 1 0. Скок на квинта, въртене, слизане до дома.
"""
from score import Piece

THEMES = {}
def theme(f): THEMES[f.__name__] = f; return f
def S(ch, *mel, **k): return dict(ch=ch, mel=list(mel), **k)


@theme
def ludogorie():
    """Земята на Аспарух: спокойна широка ръченица, пътят напред. Ре дорийски."""
    ph = {
        'A': '0 - 4 - 3 4 - | 2 - 1 - 0 - - | 0 1 2 - 3 2 1 | 2 - 1 2 -1 - - | 0 - 4 - 3 4 - | 5 - 4 - 3 - 2 | 3 2 1 - 2 1 -1 | 0 - - - - - -',
        'B': '7* - 7 6 5 - - | 6 - 5 4 5* - - | 4 - 5 - 6 5 4 | 3 - 4 - 2 - - | 3 - 4 - 5 4 3 | 2 - 3 - 4~ - - | 3 - 2 1 2 1 -1 | 0 - - - - - -',
        'C': '4 - - - 3 - - | 4 - - - - - - | 2 - - - 1 - - | 0 - - - - - - | 2 - - - 3 - - | 4 - 5 - 4 - - | 3 - 2 - 1 - - | 0 - - - - - -',
        'D': '4 - 5 - 7 - - | 6 5 4 - 5 - - | 4 - 3 - 4 5 4 | 2 - - - - - - | 3 - 5 - 4 3 2 | 1 - 2 - 0 - - | -1 - 1 - 2 1 -1 | 0 - - - - - -',
        'r': '. . . . . . . | . . . . 4 5 4 | . . . . . . . | . . . . -1 0 1 | . . . . . . . | . . . . . . . | . . . . . . . | . . 4 5 4 3 1',
        'o': '0 - 4 - 3 4 - | 2 - - 1 0 - - | . . . . . . . | . . . . . . .'}
    A, B, C = '0 0 3 2 0 3 6 0', '0 3 4 2 3 0 6 0', '0 4 2 0 2 3 6 0'
    t1, t2 = '0 . 2 3 4 3 2 / 0 . 2 4 3 2 1', 'B . c u B c u / B . c u F c u'; p1, p2 = 'd . . . d . . / d . s . d . s', 'D . t . D . s / D . t s D t s'
    return Piece('ludogorie', .205, [2, 2, 3], 'dorian', 62, [
        S('0 0 3 0', comp=[('harp', t1)], pad='low', dyn=.3, dr='celli:.7'),
        S(A, ('A', 'kaval', dict(octv=12)), comp=[('tambura', t1, .8)], pad='low', dyn=.45, breath=1),
        S(A, ('A', 'gadulka', dict(var=True)), ('r', 'kaval', dict(octv=12, v=.75)), comp=[('tambura', t2)], pad='str', bass='R . . . F . .', perc=p1, dyn=.55),
        S(B, ('B', 'kaval', dict(octv=12)), ('B', 'gadulka', dict(harm='third', v=.55, pan=-.35)), comp=[('tambura', t2)], pad='str', bass='R . . . F . r', perc=p1, dyn=.62, fill='D . t s x,x x x'),
        S(C, ('C', 'women'), ('C', 'men', dict(octv=-12, v=.6)), comp=[('tambura', t2), ('harp', t1, .7)], pad='str', bass='arco', perc=p1, dyn=.7, breath=1),
        S('0 3 6 2 3 4 6 0', ('D', 'gaida', dict(octv=12)), comp=[('tambura', t2)], bass='R . . . F . r', perc=p2, dyn=.75, dr='reed', pad='low'),
        S(A, ('A', 'gaida', dict(octv=12, var=True)), ('A', 'gadulka', dict(var=True, v=.8)), ('C', 'women', dict(v=.45)), comp=[('tambura', t2)], pad='str', bass='R . R . F . r', perc=p2, dyn=.88, dr='reed', fill='D . d . x s s', breath=1),
        S(B, ('B', 'fiddle', dict(octv=0, pan=-.1)), ('r', 'kaval', dict(octv=12, v=.7)), comp=[('harp', t1)], pad='low', dyn=.42, bass='arco'),
        S('0 3 0 0', ('o', 'kaval', dict(octv=12)), comp=[('harp', '0 . 2 3 4 3 2 / 0 . 2 . 4 . . / A . . . . . . / A . . . . . .')], pad='low', dyn=.3)], ph)


@theme
def town_bulgar():
    """Плиска: пъстър пазар, бърза ръченица. Сол дорийски."""
    ph = {
        'A': '0 1 2 3 4 - 4 | 3 4 3 2 1 - 2 | 0 1 2 3 4 - 5 | 4 3 2 1 0 - - | 0 1 2 3 4 - 4 | 6 5 4 5 3 - 4 | 2 3 2 1 2 1 -1 | 0 - 0 - 0 - -',
        'B': '4 7 6 7 5 - 4 | 5 - 4 5 3 - - | 3 5 4 5 3 - 2 | 4 - 3 4 2 - - | 2 4 3 4 2 - 1 | 3 - 2 3 1 - 2 | 0 1 2 3 1 - -1 | 0 - 0 - 0 - -',
        'C': '7 - 7 - 7 6 5 | 6 - 6 - 6 5 4 | 5 6 5 4 3 4 5 | 4 - 4 - 4 - - | 4 5 4 3 2 - 3 | 4 5 4 3 2 - 1 | 0 2 1 3 2 1 -1 | 0 - 0 - 0 - -',
        'V': '0 - 4 - 3 4 - | 2 - 1 - 0 - - | 0 - 4 - 3 4 - | 5 - 4 - 4 - - | 2 - 3 - 4 - - | 3 - 2 - 1 - - | 2 1 0 - -1 - 1 | 0 - - - 0! - -',
        'x': '. . . . . . . | . . . . . . . | . . . . . . . | . . . . 4 3 2 | . . . . . . . | . . . . . . . | . . . . . . . | . . . . 7 6 4'}
    A, B, C = '0 6 0 0 0 3 6 0', '0 3 3 2 2 6 6 0', '0 6 3 4 2 0 6 0'; t = 'B . c . B c u / B . c u B c u'; t2 = 'B u c u F c u / B u c u B c u'; p1, p2 = 'D . k . D k i / D . k i D k i', 'D j t s D t s / D j t s D t x'
    return Piece('town_bulgar', .15, [2, 2, 3], 'dorian', 67, [
        S('0 0 6 0', comp=[('tambura', t)], perc='q . k . q k i', dyn=.5, bass='R . . . F . .'),
        S(A, ('A', 'gadulka'), comp=[('tambura', t)], perc=p1, bass='R . . . F . .', dyn=.58),
        S(A, ('A', 'gadulka', dict(var=True)), ('A', 'kaval', dict(octv=12, v=.6)), comp=[('tambura', t2)], perc=p1, bass='R . . . F . r', pad='low', dyn=.65, fill='D . k k x x x'),
        S(B, ('B', 'kaval', dict(octv=0)), ('B', 'fiddle', dict(harm='third', v=.6)), comp=[('tambura', t)], perc=p1, bass='R . . . F . .', pad='low', dyn=.6),
        S(B, ('B', 'gadulka', dict(var=True)), ('B', 'kaval', dict(octv=0, v=.8)), comp=[('tambura', t2)], perc=p2, bass='R . . . F . r', pad='str', dyn=.72, fill='D . x . x,s x x'),
        S('0 0 0 3 2 6 6 0', ('V', 'women'), ('V', 'womene', dict(harm='shop', v=.75)), comp=[('tambura', t)], perc='f . k . f k .', bass='R . . . F . .', dyn=.7, dr='celli:.6'),
        S('0 0 0 3 2 6 6 0', ('V', 'women'), ('V', 'womene', dict(harm='shop', v=.75)), ('x', 'gadulka', dict(v=.8)), comp=[('tambura', t2)], perc=p1, bass='R . . . F . r', dyn=.78, pad='low', fill='D j t j D x x'),
        S(C, ('C', 'gaida', dict(octv=0)), comp=[('tambura', t2)], perc=p2, bass='R . R . F . r', dyn=.85, dr='reed'),
        S(C, ('C', 'gaida', dict(octv=0, var=True)), ('C', 'gadulka', dict(octv=-12, v=.75)), comp=[('tambura', t2)], perc=p2, bass='R . R . F . r', dyn=.92, dr='reed', pad='str:.8', fill='O . x . O x x'),
        S(A, ('A', 'tambura', dict(octv=0, v=1.3)), comp=[('harp', '0 . 2 . 4 . 2')], perc='q . k . q k .', bass='R . . . F . .', dyn=.5),
        S(A, ('A', 'gadulka', dict(var=True)), ('A', 'gaida', dict(octv=0, v=.8)), ('A', 'kaval', dict(octv=12, v=.6)), comp=[('tambura', t2)], perc=p2, bass='R . R . F . r', pad='str', dyn=.9, dr='reed')], ph, rit=1.1)


@theme
def camp():
    """Вражески стан: тъпани в тъмното, гърлено пеене, дебнеща мелодия. Ре фригийски."""
    ph = {
        'A': '0 - - - 1 0 - | 0 - - - - - - | 3 - 1 - 0 - - | -1 - 1 - 0 - - | 0 - 1 - 3 - 4 | 3 - 1 - 3 - - | 1 - 0 - -1 - 1 | 0 - - - - - -',
        'B': '4 - 5 - 4 3 1 | 3 - - - - - - | 4 - 3 - 1 - - | 0 - 1 - 3 - - | 4 - 5 - 7 - 5 | 4 - 3 - 4 - - | 3 1 0 - -1 - 1 | 0 - - - - - -',
        'H': '0 - - - 4 - - | 4 - - - - - - | 3 - - - 1 - - | 0 - - - - - -',
        'M': '0 - - - - - - | 4 - - - - - - | 3 - - - 4 - - | 2 - - - 1 - - | 0 - - - - - - | - - - - - - - | 1 - - - -1 - - | 0 - - - - - -'}
    q = 'B . . . B . s / B . . s B . .'; q2 = 'O . x . D . x / O . x s D x s'; o = '0 0 0 0 0 0 0'
    return Piece('camp', .2, [2, 2, 3], 'phryg', 62, [
        S('0o 0o 0o 0o', perc='B . . . . . . / B . . . d . .', dr='throat', dyn=.4, hits=[(0, 'G', .5)]),
        S('0o 0o 1 0o 0o 3 6 0o', ('A', 'kavallow', dict(octv=0)), perc=q, dr='throat', dyn=.45, pad='trem:.6'),
        S('0o 0o 1 0o 0o 3 6 0o', ('A', 'gadulka', dict(octv=0)), ('M', 'monks', dict(octv=-12, v=.8)), perc=q, dr='throat', bass='arco', dyn=.58, fill='B . x . x x x'),
        S('0o 0o 1 0o 0o 0o 1 0o', ('H', 'horn', dict(octv=-12)), ('H', 'kaba', dict(octv=0, at=4)), perc=q2, comp=[('spic', '0 . 0 0 0 . 0')], bass='arco', dyn=.75, hits=[(5.6, 'Y', .5)]),
        S('5 3 1 0 5 0 6 0o', ('B', 'gadulka', dict(octv=0)), ('B', 'cellif', dict(octv=-12, v=.8)), perc=q2, comp=[('spic', '0 . 0 0 0 . 0 / 0 . 0 0 1 . 1')], bass='arco', pad='low', dyn=.8),
        S('0 5 3 2 0 0 6 0', ('M', 'men', dict(octv=-12, v=1.1)), ('A', 'kaba', dict(octv=0, v=.8)), perc=q2, comp=[('spic', '0 0 0 0 1 0 0')], bass='arco', pad='brass:.8', dyn=.92, fill='O . x x O x x', dr='throat'),
        S('0o 0o 0o 0o', perc='B . . . d . s / B . . . . . .', dr='throat monks:.8', dyn=.45, hits=[(0, 'G', .7)]),
        S('0o 0o 1 0o 0o 3 6 0o', ('A', 'kavallow', dict(octv=0)), ('H', 'horn', dict(octv=-12, v=.55, at=4)), perc=q, dr='throat', dyn=.42, pad='trem:.6')], ph, room='hall')


@theme
def coast():
    """Черноморие: дайчово на светло, вълна под стъпките. Сол миксолидийски, 9/8."""
    ph = {
        'A': '4 - 5 4 2 - 4 - - | 3 - 4 3 1 - - - - | 2 - 3 2 0 - 1 2 3 | 2 - 1 - 1 - - - - | 4 - 5 4 2 - 4 - 5 | 6 - 5 4 5 - 4 3 - | 2 - 3 2 1 - 2 1 -1 | 0 - - - 0 - - - -',
        'B': '7* - - 6 5 - 6 - - | 5 - 4 - 4 - - - - | 5 - - 4 3 - 4 - - | 3 - 2 - 2 - - - - | 4 - 5 - 6 - 7 - 8 | 7 - 6 5 4 - - - - | 3 - 4 3 2 - 1 2 -1 | 0 - - - - - - - -',
        'M': '0 - 4 - 3 - 4 - - | 2 - 1 - 0 - - - - | 0 - 4 - 3 - 4 - 5 | 4 - - - - - - - - | 6 - 5 - 4 - 5 - - | 4 - 3 - 2 - - - - | 1 - 2 - 3 - 1 - - | 0 - - - - - - - -',
        'o': '0 - 4 - 3 - 4 - - | 2 - 1 - 0 - - - -', 'r': '. . . . . . . . . | . . . . . 7 6 5 6 | . . . . . . . . . | . . . . . 4 3 1 2 | . . . . . . . . . | . . . . . . . . . | . . . . . . . . . | . . . . . 4 5 6 5'}
    A, B, M = '0 6 0 4 0 3 6 0', '0 0 3 0 3 0 6 0', '0 0 6 0 3 0 6 0'; h = '0 . 2 3 4 . 5 4 3 / 0 . 2 4 5 . 4 3 2'; t = 'B . c . B . c . u / B . c u F . c u u'; p = 'd . . s d . s . . / d . s . d . t s .'; b = 'R . . . F . r . .'
    return Piece('coast', .19, [2, 2, 2, 3], 'mixo', 67, [
        S('0 6 0 0', comp=[('harp', h)], pad='str:.8', dyn=.35, pv=.6, perc='e . . e . . e . .'),
        S(A, ('A', 'ocarina', dict(octv=12)), comp=[('harp', h)], pad='low', bass='arco', perc='e . e . e . e . e', dyn=.48),
        S(A, ('A', 'gadulka', dict(var=True)), ('r', 'kaval', dict(octv=0, v=.8)), comp=[('tambura', t)], pad='str', bass=b, perc=p, dyn=.58, fill='d . t . d . t t t'),
        S(B, ('B', 'kaval', dict(octv=0)), ('B', 'fiddle', dict(octv=0, harm='third', v=.55)), comp=[('tambura', t), ('harp', h, .7)], pad='str', bass=b, perc=p, dyn=.68, breath=1),
        S(M, ('M', 'women', dict(octv=0)), ('M', 'womene', dict(harm='third', v=.7)), comp=[('harp', h)], pad='low', bass='arco', perc=p, dyn=.72),
        S(B, ('B', 'gadulka'), ('B', 'kaval', dict(octv=0, v=.8, var=True)), ('M', 'women', dict(v=.4)), comp=[('tambura', t), ('harp', h, .8)], pad='str', bass=b, perc='Dj . t j D . t j s', dyn=.85, fill='D . t t D . x x x', breath=1),
        S('0 0 0 0', ('o', 'ocarina', dict(octv=12)), comp=[('harp', '0 . 2 3 4 . 5 4 3 / 0 . 2 . 4 . . . . / A . . . . . . . . / A . . . . . . . .')], pad='str:.7', dyn=.35)], ph, wet=1.1)


@theme
def danube():
    """Дунавска равнина: голяма бавна река, гъдулка и мъжки глас. Ла минор, 7/8 (3+2+2)."""
    ph = {
        'A': '0 - - 4 - 4 - | 3 - 4 3 2 1 - | 2 - - 1 - 0 - | -1 - - - - - - | 0 - - 4 - 5 - | 6 - 5 4 - 3 - | 2 - 3 1 - -1 - | 0 - - - - - -',
        'B': '7* - - 6 - 5 - | 6 - 5 4 - - - | 5 - - 4 - 3 - | 4 - 3 2 - - - | 3 - 4 5 - 4 - | 3 - 2 1 - 2 - | 3 - 2 1 - -1 - | 0 - - - - - -',
        'M': '0 - - 4 - - - | 3 - - 4 - - - | 2 - - 1 - - - | 0 - - - - - - | 2 - - 3 - - - | 4 - - 2 - - - | 1 - - -1 - - - | 0 - - - - - -',
        'c': '4 - - - - - - | 5 - - - - - - | 4 - - 3 - - - | 2 - - - - - - | 4 - - - - - - | 3 - - 5 - - - | 4 - - 6 - - - | 4 - - - - - -'}
    A, B, M = '0 3 5 6 0 3 6 0', '0 2 3 0 3 6 6 0', '0 3 6 0 2 0 6 0'; h = '0 . 2 3 . 4 . / 0 . 2 4 . 3 .'; t = 'B . u c . c u / B . u F . c u'; p = 'D . . d . s . / D . s d . s s'; b = 'R . . F . r .'
    return Piece('danube', .252, [3, 2, 2], 'minor', 57, [
        S('0 0 3 0', comp=[('harp', h)], pad='low', dr='celli:.7', dyn=.35),
        S(A, ('A', 'gadulka', dict(octv=0)), comp=[('harp', h)], pad='low', bass='arco', dyn=.48, breath=1),
        S(A, ('A', 'kaval', dict(octv=12)), ('c', 'cellif', dict(octv=-12, v=.6)), comp=[('tambura', t)], pad='str', bass=b, perc=p, dyn=.58),
        S(M, ('M', 'men', dict(octv=0)), ('M', 'monks', dict(octv=-12, v=.7)), comp=[('tambura', t)], bass='arco', perc=p, dyn=.65, breath=1),
        S(B, ('B', 'gadulka', dict(octv=0)), ('B', 'kaval', dict(octv=12, v=.75)), ('M', 'men', dict(v=.45)), comp=[('tambura', t), ('harp', h, .7)], pad='str', bass=b, perc='D . t d . t s / D . t D s t s', dyn=.8, fill='D . x x s x x'),
        S('0 3 6 0', comp=[('harp', '0 . 2 3 . 4 . / 0 . 2 4 . 3 . / 0 . 2 3 . 4 . / A . . . . . .')], pad='str', bass='arco', dyn=.45),
        S('5 6 6 0', ('q', 'kaval', dict(octv=12)), comp=[('harp', '0 . 2 3 . 4 . / 0 . 2 4 . 3 . / 0 . 2 . . . . / A . . . . . .')], pad='low', dyn=.35)],
        {**ph, 'q': '2 - - 1 - 0 - | -1 - - 1 - - - | 2 - 3 1 - -1 - | 0 - - - - - -'}, room='hall', wet=.9)


@theme
def balkan():
    """Стара планина: копаница, гайда от чукар на чукар. Ре хиджаз, 11/8."""
    ph = {
        'A': '0 1 2 - 3 2 1 2 - 1 - | 0 1 2 - 3 2 1 0 - - - | 2 3 4 - 5 4 3 4 - 3 - | 2 3 1 - 2 1 -1 0 - - - | 4 - 4 5 4 3 2 3 - 2 - | 3 - 3 4 3 2 1 2 - 1 - | 2 1 0 1 2 3 2 1 - -1 - | 0 - 0 - 0 - - 0 - - -',
        'B': '7* - 7 6 5 - 4 5 - - - | 6 - 5 4 5 - - 4 - - - | 5 - 5 4 3 - 2 3 - - - | 4 - 3 2 3 - - 2 - - - | 4 5 4 3 4 - 2 3 4 3 2 | 3 4 3 2 3 - 1 2 3 2 1 | 2 - 1 0 1 - 2 1 - -1 - | 0 - 0 - 0 - - 0 - - -',
        'M': '0 - - - 4 - - 3 - 4 - | 2 - - - 1 - - 0 - - - | 0 - - - 4 - - 3 - 4 - | 5 - - - 4 - - 4 - - - | 4 - - - 3 - - 2 - - - | 3 - - - 2 - - 1 - - - | 2 - - - 1 - - -1 - 1 - | 0 - - - - - - - - - -'}
    A, B, M = '0 0 0 6 3 0 6 0', '0 0 3 0 0 3 6 0', '0 0 0 3 0 1 6 0'; t = 'B . c u B . u c u c u / B . c u F . u c u c u'; p1, p2 = 'd . s . d . . s . s . / d . s . d . t s . s s', 'D . t s D . t D . t s / D s t . D t s D . t t'; b = 'R . . . F . . R . r .'
    return Piece('balkan', .148, [2, 2, 3, 2, 2], 'hijaz', 62, [
        S('0 0 0 0', ('w', 'horn', dict(octv=-12)), comp=[('tambura', t)], perc='D . . . d . . d . . .', dyn=.5, bass='arco', dr='reed:.8'),
        S(A, ('A', 'gaida', dict(octv=12)), comp=[('tambura', t)], perc=p1, bass=b, dyn=.6, dr='reed'),
        S(A, ('A', 'gaida', dict(octv=12, var=True)), ('A', 'gadulka', dict(var=True, v=.75)), comp=[('tambura', t)], perc=p2, bass=b, dyn=.76, dr='reed', pad='low:.8', fill='D . t t D . x x . x x'),
        S(B, ('B', 'kaval', dict(octv=12)), ('B', 'fiddle', dict(harm='sixth', octv=0, v=.6)), comp=[('tambura', t)], perc=p1, bass=b, pad='str:.8', dyn=.62),
        S(M, ('M', 'women'), ('M', 'horn', dict(octv=-12, v=.7)), comp=[('tambura', t)], perc='D . . . D . . d . s .', bass='arco', pad='str', dyn=.75, breath=1),
        S(B, ('B', 'gaida', dict(octv=12)), ('B', 'gadulka', dict(var=True, v=.85)), ('M', 'men', dict(octv=-12, v=.6)), comp=[('tambura', t)], perc=p2, bass=b, dyn=.92, dr='reed', pad='str:.8', fill='O . x . O . x O x x x'),
        S('0 0 0 0', ('w', 'kaval', dict(octv=12)), comp=[('tambura', 'B . c u B . u c u c u / B . c . B . . c . . . / A . . . . . . . . . . / A . . . . . . . . . .')], pad='low', dyn=.38)],
        {**ph, 'w': '0 - - - 4 - - 3 - 4 - | 2 - - - 1 - - 0 - - - | . . . . . . . . . . . | . . . . . . . . . . .'}, room='hall', wet=.8)


@theme
def thrace():
    """Тракия: право хоро през житата. Ла хиджаз с висока шеста, 6/8."""
    ph = {
        'A': '0 - 1 2 - 3 | 4 - 3 2 3 1 | 2 - 3 2 - 1 | 0 - - 0 - - | 4 - 5 4 - 3 | 2 - 3 4 - 3 | 2 3 2 1 2 -1 | 0 - - 0 - - | 4 - 4 5 - 4 | 6 - 5 4 - - | 3 - 3 4 - 3 | 5 - 4 3 - - | 2 - 3 4 - 2 | 3 - 2 1 - 2 | 1 2 1 -1 - 1 | 0 - - 0 - -',
        'B': '7* - - 6 - 5 | 7 - 6 5 - 4 | 5 - - 4 - 3 | 4 - - - - - | 5 - 6 5 - 4 | 3 - 4 3 - 2 | 2 - 1 2 - 3 | 2 - - - - - | 7 - - 8 - 7 | 6 - 5 4 - 5 | 6 - 5 4 - 3 | 5 - - - - - | 4 - 3 2 - 3 | 4 - 3 2 - 1 | 0 1 2 1 - -1 | 0 - - 0 - -',
        'M': '0 - - 4 - - | 3 - - 4 - - | 2 - - 1 - - | 0 - - - - - | 0 - - 4 - - | 3 - - 4 - 5 | 4 - - - - - | - - - . . . | 6 - - 5 - - | 4 - - 5 - - | 3 - - 2 - - | 4 - - - - - | 2 - - 3 - - | 1 - - 2 - - | 1 - - -1 - - | 0 - - - - -'}
    A = '0 0 0 0 0 0 6 0 0 3 3 3 0 1 6 0'; B = '0 0 3 0 3 3 0 0 0 3 6 3 0 0 6 0'; M = '0 0 6 0 0 0 0 0 3 0 3 0 0 6 6 0'; t = 'B . c B c u / B . c F c u'; p1, p2 = 'D . . d . s / D . s d . s', 'D . t D t s / D . t D s t'; b = 'R . . F . r'
    return Piece('thrace', .165, [3, 3], 'hijaz6', 57, [
        S('0 0 0 0', comp=[('tambura', t)], perc='f . n f n n', bass=b, dyn=.5),
        S(A, ('A', 'gadulka', dict(octv=0)), comp=[('tambura', t)], perc=p1, bass=b, dyn=.58),
        S(A, ('A', 'kaval', dict(octv=12)), ('A', 'fiddle', dict(octv=12, harm='third', v=.5)), comp=[('tambura', t)], perc=p1, bass=b, pad='low', dyn=.64, fill='D . t x s x'),
        S(M, ('M', 'women', dict(octv=12, v=.95)), ('M', 'womene', dict(octv=0, harm='oct', v=.4)), comp=[('tambura', t), ('harp', '0 . 2 3 . 4')], perc='f . . f . n', bass='arco', pad='str', dyn=.66, breath=1),
        S(B, ('B', 'gaida', dict(octv=12)), comp=[('tambura', t)], perc=p2, bass=b, dyn=.8, dr='reed'),
        S(A, ('A', 'gaida', dict(octv=12, var=True)), ('A', 'gadulka', dict(octv=0, var=True)), comp=[('tambura', t)], perc=p2.replace('D', 'Dj'), bass=b, pad='str:.8', dyn=.9, dr='reed', fill='O . x O x x')], ph)


@theme
def strandzha():
    """Странджа: нестинарски огън, тъпанът не спира. Ми фригийски, 2/4."""
    ph = {
        'A': '0 - 1 2 1 - 0 - | 0 - 1 2 3 - 2 1 | 2 - 3 2 1 - 2 1 | 0 - - - 0 - - - | 4 - 3 4 5 - 4 - | 3 - 2 3 4 - 3 - | 2 3 2 1 0 - 1 -1 | 0 - - - 0 - - -',
        'B': '4 - - 5 4 - 3 - | 4 - - - - - 3 2 | 3 - - 4 3 - 2 - | 3 - - - - - 2 1 | 2 - 3 - 4 - 5 4 | 3 - 2 - 1 - - - | 2 3 2 1 0 - 1 -1 | 0 - - - 0 - - -',
        'M': '0 - - - 4 - - - | 3 - 4 - - - - - | 2 - - - 1 - - - | 0 - - - - - - - | 3 - - - 2 - 3 - | 4 - - - - - - - | 2 - - - 1 - -1 - | 0 - - - - - - -'}
    A, B, M = '0 0 6 0 0 0 6 0', '0 0 3 3 2 1 6 0', '0 0 6 0 3 0 6 0'; p1, p2 = 'D . . s d . s . / D . s . d . s s', 'D . t s D . t . / D . t s D t t s'; t = 'B . c u B . c u / B . c u F u c u'; b = 'R . . . F . r .'
    return Piece('strandzha', .172, [2, 2, 2, 2], 'phryg', 64, [
        S('0o 0o 0o 0o', perc='B . . s d . s .', dr='reed throat:.6', dyn=.45),
        S(A, ('A', 'gaida', dict(octv=0)), perc=p1, dr='reed', dyn=.55),
        S(A, ('A', 'gaida', dict(octv=0, var=True)), ('A', 'gadulka', dict(octv=-12, v=.8)), perc=p2, comp=[('tambura', t)], bass=b, dr='reed', dyn=.7, fill='D . t . D x x x'),
        S(M, ('M', 'women'), ('M', 'womene', dict(harm='shop', v=.8)), perc=p1, bass='arco', dr='celli:.6', dyn=.68, breath=1),
        S(B, ('B', 'gadulka'), ('B', 'kaval', dict(octv=12, v=.6)), perc=p1, comp=[('tambura', t)], bass=b, pad='low', dyn=.7),
        S(M, ('M', 'women'), ('M', 'womene', dict(harm='shop', v=.8)), ('A', 'gaida', dict(octv=0, v=.75, var=True)), perc=p2, comp=[('tambura', t)], bass=b, dr='reed', dyn=.9),
        S(A, ('A', 'gaida', dict(octv=0, var=True)), ('A', 'gadulka', dict(octv=-12)), perc='O . t s D . t s / D j t s D t x x', comp=[('tambura', t)], bass=b, pad='low', dr='reed', dyn=.96, fill='O . x x O x x x'),
        S('0o 0o 0o 0o', perc='B . . s d . s . / B . . . d . . . / B . . . . . . . / . . . . . . . .', dr='reed throat:.6', dyn=.4)], ph, room='hall', wet=.75)


@theme
def rhodope():
    """Родопи: безмензурна песен, каба гайда и сто гласа от рида. До пентатоника."""
    ph = {
        'K': '0_ - - 2 - 3 | 4* - - - - 3 | 4 - 5 4 - 3 | 2 - - - - .; | 3 - - 4 - 3 | 2 - 1 0 - - | 1 - 2 1 0 -1 | 0 - - - - .',
        'W': '4 - - - 3 - | 4 - 5 4 - - | 3 - - 2 - 1 | 2 - - - - . | 4 - - 5 - 6 | 5 - 4 3 - - | 2 - 3 2 - 1 | 0 - - - - .',
        'V': '5* - - 4 - 3 | 4 - - - - . | 3 - 4 5 - 4 | 3 - 2 - - . | 2 - - 3 - 4 | 3 - 2 1 - - | 0 - 1 2 - -1 | 0 - - - - .'}
    ph = {k: v.replace('.;', '.') for k, v in ph.items()}
    return Piece('rhodope', .38, [3, 3], 'penta', 60, [
        S('0 0', dr='reed', dyn=.45),
        S('0 0 0 0 0 0 0 0', ('K', 'kaba'), dr='reed', dyn=.6),
        S('0 0 0 0 0 0 0 0', ('W', 'women'), ('W', 'womene', dict(harm='shop', v=.7)), dr='reed:.7 celli:.6', pad='low:.7', dyn=.62),
        S('0 0 0 0 0 0 0 0', ('V', 'kaval', dict(octv=12)), comp=[('harp', '0 . 2 3 . 2 / 0 . 2 4 . 3')], pad='str:.8', dr='celli:.6', dyn=.5),
        S('0 0 0 0 0 0 0 0', ('W', 'women'), ('W', 'womene', dict(harm='shop', v=.7)), ('K', 'kaba', dict(v=.8)), dr='reed monks:.7', pad='str:.8', bass='arco', dyn=.85)],
        ph, free=.55, room='glade', wet=.8)


@theme
def rila():
    """Рила: рядък въздух, камък и сняг. Си минор, 5/8."""
    ph = {
        'A': '0 - 4 - - | 3 - 4 - 2 | 1 - 0 - - | -1 - - - - | 0 - 4 - 5 | 6 - 5 - 4 | 5 - 4 - - | 4 - - - - | 7 - 6 - 5 | 4 - 5 - 3 | 2 - 3 - 1 | 0 - - - - ',
        'B': '4 - - - 5 | 4 - 3 - - | 2 - - - 3 | 2 - 1 - - | 0 - 2 - 4 | 5 - - - 4 | 3 - 4 - 1 | 2 - - - - | 5 - 4 - 3 | 4 - 2 - 1 | -1 - 1 - - | 0 - - - -',
        'e': '. . . . . | . . . . . | . . . . . | . . 4 3 1 | . . . . . | . . . . . | . . . . . | . . 7 6 4 | . . . . . | . . . . . | . . . . . | . . 4 2 1'}
    ph = {k: ' '.join(v.split()) for k, v in ph.items()}; A, B = '0 3 5 6 0 2 3 4 0 5 6 0', '0 6 5 3 0 3 5 2 5 0 6 0'; h = '0 . 2 3 4 / 0 . 3 4 2'
    return Piece('rila', .27, [2, 3], 'minor', 59, [
        S('0 0 5 6', comp=[('harp', h), ('chime', '0 . . . .', .7)], pad='high:.6 low:.6', dyn=.35),
        S(A, ('A', 'kaval', dict(octv=12)), comp=[('harp', h)], pad='low', dyn=.45),
        S(B, ('B', 'women', dict(octv=0, v=.9)), ('e', 'kaval', dict(octv=12, v=.6)), comp=[('harp', h)], pad='str:.8', bass='arco', dyn=.58, perc='d . . . .', pv=.7),
        S(A, ('A', 'horn', dict(octv=-12)), ('A', 'fiddle', dict(octv=12, v=.75)), comp=[('harp', h), ('chime', '0 . . . . / . . . . .', .7)], pad='str', bass='arco', perc='B . . . . / d . d . .', dyn=.76, hits=[(7, 'Y', .5)]),
        S(B, ('B', 'gadulka', dict(octv=0)), ('B', 'women', dict(octv=0, harm='third', v=.45)), comp=[('harp', h)], pad='str:.8', bass='arco', dyn=.52),
        S('5 6 0 0', ('z', 'kaval', dict(octv=12)), comp=[('harp', '0 . 2 3 4 / 0 . 3 4 2 / 0 . 2 . 4 / A . . . .')], pad='high:.6 low:.6', dyn=.33)],
        {**ph, 'z': '2 - 3 - 1 | -1 - 1 - - | 0 - - - - | - - - - -'}, room='glade', wet=.75, free=.12)


@theme
def sea():
    """Морето: дългата вълна, платно и далечен глас. Ре миксолидийски, 6/8."""
    ph = {
        'A': '0 - - 4 - - | 3 - 4 2 - - | 3 - - 1 - 0 | 1 - - - - - | 2 - - 4 - 5 | 6 - - 5 - 4 | 5 - 4 3 - 1 | 0 - - - - -',
        'B': '7 - - 6 - 5 | 4 - - - - - | 5 - - 4 - 3 | 2 - - - - - | 3 - 4 5 - 6 | 7 - - 4 - - | 3 - 2 1 - -1 | 0 - - - - -',
        'C': '4 - - - - - | 3 - - 4 - - | 5 - - - - - | 4 - - - - - | 6 - - - - - | 5 - - 4 - - | 3 - - 1 - - | 0 - - - - -'}
    A, B, C = '0 0 3 6 0 6 3 0', '0 0 3 0 3 0 6 0', '0 6 3 0 6 3 6 0'; h = '0 2 3 5 3 2 / 0 2 4 5 4 2'
    return Piece('sea', .27, [3, 3], 'mixo', 62, [
        S('0 0 6 0', comp=[('harp', h)], pad='str:.7', bass='arco', dyn=.38),
        S(A, ('A', 'kaval', dict(octv=12)), comp=[('harp', h)], pad='low', bass='arco', dyn=.48),
        S(C, ('C', 'women'), ('C', 'womene', dict(harm='third', v=.7)), comp=[('harp', h)], pad='str', bass='arco', perc='d . . . . . / B . . . . .', dyn=.62),
        S(B, ('B', 'gadulka', dict(octv=0)), ('B', 'kaval', dict(octv=12, v=.6)), comp=[('harp', h)], pad='str', bass='arco', perc='D . . f . . / D . . f . s', dyn=.74, hits=[(6, 'Y', .5)]),
        S(A, ('A', 'horn', dict(octv=-12)), ('A', 'women', dict(v=.8)), ('C', 'fiddle', dict(octv=12, v=.6)), comp=[('harp', h)], pad='str', bass='arco', perc='D . . f . . / D . . f . s', dyn=.88),
        S(B, ('B', 'ocarina', dict(octv=12)), comp=[('harp', h)], pad='low:.8', bass='arco', dyn=.42),
        S('0 6 0 0', comp=[('harp', '0 2 3 5 3 2 / 0 2 4 5 4 2 / 0 2 3 5 . . / A . . . . .')], pad='str:.6', dyn=.3)], ph, room='glade', wet=.8, free=.1)


@theme
def night():
    """Нощ: самотен кавал над огнището на звездите. Сол минор, свободно."""
    ph = {
        'A': '0_ - - 4 - - - | 3 - 4 2 - 1 - | 0 - - - - . . | -1 - 1 2 - 1 - | 0 - - - - . . | 4 - - 5 - 4 - | 3 - 2 3 - - - | 2 - - - - . . | 1 - 2 3 - 1 - | 0 - - - - - .',
        'B': '4* - - 5 - 6 - | 5 - 4 4 - . . | 7 - - 6 - 5 - | 4 - - - - . . | 3 - 4 5 - 4 3 | 2 - 3 1 - - - | 2 - 1 0 - -1 1 | 0 - - - - - .',
        'W': '0 - - - - - - | 2 - - 1 - - - | 0 - - - - - - | 3 - - 2 - - - | 4 - - - - - - | 2 - - 1 - - - | -1 - - 1 - - - | 0 - - - - - -'}
    return Piece('night', .345, [2, 2, 3], 'minor', 67, [
        S('0 5', comp=[('harp', '0 . 2 . 4 . .')], pad='low:.8', dyn=.35, hits=[(0, 'N', .35)]),
        S('0 3 0 6 0 0 3 2 6 0', ('A', 'kaval', dict(octv=0)), pad='low:.8', dyn=.42),
        S('0 3 0 3 0 5 6 0', ('W', 'girls', dict(octv=0, v=.9)), comp=[('harp', '0 . 2 . 4 . 3 / 0 . 2 . 3 . .'), ('chime', '. . . . 2 . . / . . . . . . .', .5)], pad='low', bass='arco', dyn=.42),
        S('0 0 2 0 3 5 6 0', ('B', 'gadulka', dict(octv=-12)), comp=[('harp', '0 . 2 . 4 . 3')], pad='str:.7', bass='arco', dyn=.5),
        S('0 0 0', ('z', 'kaval', dict(octv=0)), pad='low:.7', dyn=.32, hits=[(1, 'N', .3)])], {**ph, 'z': '0 - 4 - 3 4 - | 2 - 1 - 0 - - | - - - - - - .'}, free=.6, room='glade', wet=.85)


@theme
def town_slav():
    """Славянско село: жетварска песен, гусла и свирка. Ла дорийски, 9/8."""
    ph = {
        'A': '0 - 2 - 3 - 4 3 2 | 3 - 2 1 0 - - - - | 0 - 2 - 3 - 4 - 5 | 4 - - - 4 - - - - | 6 - 5 4 5 - 4 3 2 | 3 - 4 3 2 - - - - | 1 - 2 3 2 - 1 0 -1 | 0 - - - 0 - - - -',
        'B': '4 - 4 5 4 - 3 2 - | 3 - 3 4 3 - 2 1 - | 2 - 2 3 2 - 1 0 1 | 2 - - - - - - - - | 4 - 4 5 6 - 5 4 - | 5 - 4 3 4 - - - - | 3 - 2 1 2 - 1 0 -1 | 0 - - - 0 - - - -',
        'P': '0 2 4 2 5 4 3 2 1 | 0 1 2 1 0 - - . . | 0 2 4 2 5 4 6 5 4 | 5 4 3 4 4 - - . . | 6 5 4 5 5 4 3 4 2 | 3 2 1 2 2 - - . . | 1 2 3 1 2 1 0 1 -1 | 0 - 0 - 0 - - . .',
        'M': '0 - 4 - 3 - 4 - - | 2 - 1 - 0 - - - - | 0 - 4 - 3 - 4 - - | 5 - - - 4 - - - - | 3 - 4 - 5 - 4 - - | 3 - 2 - 1 - - - - | 2 - 1 - -1 - 1 - - | 0 - - - - - 0! - -'}
    A, B, M = '0 0 0 4 3 2 6 0', '0 3 0 2 0 3 6 0', '0 0 0 0 3 6 6 0'; t = 'B . c . B . c . u / B . c u B . c u u'; p = 'f . . n f . n . . / f . n . f . n n .'; p2 = 'D . k . D . k . i / D . k i D . k k i'; b = 'R . . . F . r . .'
    return Piece('town_slav', .165, [2, 2, 2, 3], 'dorian', 57, [
        S('0 0 6 0', comp=[('tambura', t)], perc=p, dyn=.45),
        S(A, ('A', 'women', dict(octv=12)), ('A', 'womene', dict(octv=12, harm='shop', v=.75)), perc=p, comp=[('tambura', t)], dyn=.55),
        S(A, ('P', 'psalt', dict(octv=12, v=1.4)), ('A', 'kaval', dict(octv=12, v=.85)), perc=p, comp=[('tambura', t)], bass=b, pad='low:.7', dyn=.55),
        S(B, ('B', 'kaval', dict(octv=12)), ('B', 'fiddle', dict(octv=12, harm='third', v=.6)), perc=p2, comp=[('tambura', t)], bass=b, pad='low', dyn=.66, fill='D . k . D . t t t'),
        S(M, ('M', 'women', dict(octv=12)), ('M', 'womene', dict(octv=12, harm='shop', v=.75)), ('P', 'psalt', dict(octv=12, v=.9)), perc=p2, comp=[('tambura', t)], bass='arco', dyn=.75),
        S(B, ('B', 'gadulka', dict(octv=0)), ('B', 'women', dict(octv=12, v=.7)), ('B', 'kaval', dict(octv=12, v=.7, var=True)), perc=p2, comp=[('tambura', t)], bass=b, pad='str:.8', dyn=.86, fill='D . t . D . x x x'),
        S(A, ('A', 'kavallow', dict(octv=12, v=.95)), perc=p, comp=[('harp', '0 . 2 . 4 . 3 2 .')], pad='low:.7', dyn=.42)], ph)


@theme
def town_roman():
    """Ромейски град: портативен орган, китара и исон под свода. Фа хиджаз, 4/4."""
    ph = {
        'A': '0 - 1 - 2 - 3 - | 4 - 3 2 3 - - - | 4 - 5 4 3 - 2 - | 3 - 2 1 2 - - - | 2 - 3 - 4 - 6 - | 5 - 4 3 4 - - - | 3 - 2 1 2 1 0 -1 | 0 - - - - - - -',
        'B': '4 - - 5 4 - 3 - | 4 - 5 6 5 - - - | 7 - 6 5 4 - 5 - | 4 - 3 - 3 - - - | 3 - 4 - 5 - 4 3 | 2 - 3 4 3 - 2 - | 1 - 2 3 2 - 1 - | 0 - - - - - - -',
        'M': '0 - - - 4 - - - | 3 - - 4 2 - - - | 1 - 2 - 3 - 2 - | 2 - - - - - - - | 4 - - - 5 - 4 - | 3 - 2 - 3 - - - | 2 - 1 - -1 - 1 - | 0 - - - - - - -'}
    A, B, M = '0 3 0 0 0 3 6 0', '0 3 0 3 3 0 6 0', '0 0 1 0 0 3 6 0'; h = '0 . 2 3 4 3 2 . / 0 . 2 4 5 4 3 2'; p = 'f . . n f . n . / f . . n f n n .'; p2 = 'q . i k q . k i / q . k k q i k i'
    return Piece('town_roman', .215, [2, 2, 2, 2], 'hijaz', 65, [
        S('0 0 3 0', comp=[('harp', h)], pad='organ:.7', dyn=.42),
        S(A, ('A', 'psalt', dict(octv=12, v=1.6)), comp=[('harp', h)], perc=p, dr='monks:.6', bass='arco', dyn=.52),
        S(A, ('A', 'organ', dict(octv=0, v=2.2)), ('A', 'kaval', dict(octv=0, v=.8)), comp=[('harp', h)], perc=p2, bass='R . . . F . r .', dyn=.6),
        S(M, ('M', 'men', dict(octv=-12)), ('M', 'monks', dict(octv=-12, harm='shop', v=.8)), pad='organ', bass='arco', dyn=.66, hits=[(0, 'N', .4), (4, 'N', .4)], breath=1),
        S(B, ('B', 'fiddle', dict(octv=0)), ('B', 'psalt', dict(octv=12, v=1.)), comp=[('harp', h)], perc=p2, bass='R . . . F . r .', pad='str:.8', dyn=.72),
        S(B, ('B', 'gadulka', dict(octv=-12)), ('B', 'kaval', dict(octv=0, v=.8)), ('M', 'men', dict(octv=-12, v=.5)), comp=[('harp', h)], perc=p2.replace('q', 'qj'), bass='R . . . F . r .', pad='organ str:.7', dyn=.84),
        S('0 3 6 0', comp=[('harp', '0 . 2 3 4 3 2 . / 0 . 2 4 5 4 3 2 / 0 . 2 . 3 . . . / A . . . . . . .')], pad='organ:.8', dr='monks:.6', dyn=.42)], ph, room='church', wet=.62)


@theme
def town_port():
    """Пристанище: пайдушко хоро, мачти и чужди стоки. Ми миксолидийски, 5/8."""
    ph = {
        'A': '0 1 2 - 4 | 3 2 3 - - | 2 1 2 - 3 | 1 0 1 - - | 0 1 2 - 4 | 5 4 6 - 5 | 4 3 2 1 2 | 0 - 0 - - | 4 5 6 - 5 | 7 6 4 - - | 3 4 5 - 4 | 6 5 3 - - | 2 3 4 - 2 | 3 2 1 - 2 | 1 2 1 0 -1 | 0 - 0 - -',
        'B': '7 - 7 6 5 | 6 - 4 - - | 5 - 5 4 3 | 4 - 2 - - | 3 4 5 4 3 | 2 3 4 3 2 | 1 2 3 2 1 | 0 1 2 3 4 | 7 - 7 8 7 | 6 5 4 - - | 5 - 5 6 5 | 4 3 2 - - | 3 - 2 1 2 | 3 - 2 1 2 | 1 2 1 0 -1 | 0 - 0 - -',
        'M': '0 - 4 - - | 3 - 4 - - | 2 - 1 - - | 0 - - - - | 0 - 4 - - | 3 - 5 - - | 4 - - - - | 4 - - - - | 6 - 5 - - | 4 - 5 - - | 3 - 2 - - | 4 - - - - | 3 - 2 - - | 1 - 3 - - | 1 - -1 - - | 0 - - - -'}
    A = '0 3 0 6 0 3 0 0 0 0 3 6 0 6 6 0'; B = '0 0 3 0 3 0 6 0 0 0 3 0 3 3 6 0'; M = '0 0 6 0 0 3 0 0 3 0 3 0 0 6 6 0'; t = 'B u c . u / B u c u u'; p = 'd . k . k / d . k k .'; p2 = 'D . tj . s / D s tj . t'; b = 'R . F . . / R . F . .'.split(' / ')[0]
    return Piece('town_port', .166, [2, 3], 'mixo', 64, [
        S('0 0 6 0 0 0 6 0', comp=[('tambura', t)], perc='h . h . .', bass=b, dyn=.5),
        S(A, ('A', 'tambura', dict(octv=0, v=1.4)), comp=[('harp', '0 . 2 . 3')], perc=p, bass=b, dyn=.54),
        S(A, ('A', 'gadulka', dict(octv=0)), ('A', 'fiddle', dict(octv=0, harm='third', v=.6)), comp=[('tambura', t)], perc=p, bass=b, pad='low:.7', dyn=.66, fill='D . t t t'),
        S(B, ('B', 'kaval', dict(octv=0)), comp=[('tambura', t)], perc=p, bass=b, pad='low', dyn=.64),
        S(M, ('M', 'men', dict(octv=-12)), ('M', 'women', dict(octv=0, v=.8)), ('A', 'tambura', dict(octv=0, v=.8)), perc=p2, bass=b, dyn=.76),
        S(B, ('B', 'gadulka', dict(octv=0, var=True)), ('B', 'kaval', dict(octv=0, v=.8)), ('B', 'fiddle', dict(harm='third', v=.6, pan=.4)), comp=[('tambura', t)], perc=p2, bass=b, pad='str:.8', dyn=.88, fill='D . x x x'),
        S('0 0 6 0', comp=[('tambura', 'B u c . u / B u c u u / B . c . . / A . . . .')], perc='h . h . . / h . h . . / h . . . . / . . . . .', dyn=.45)], ph, rit=1.1)


@theme
def inn():
    """Хан: огнище, паница и тиха песен. До мажор с народна седма, 6/8."""
    ph = {
        'A': '4 - 4 3 - 4 | 2 - 1 0 - - | 3 - 3 2 - 3 | 1 - - - - - | 2 - 3 4 - 5 | 4 - 2 3 - - | 2 - 1 0 - -1 | 0 - - - - - | 4 - 4 3 - 4 | 5 - 6 5 - - | 4 - 3 2 - 3 | 4 - - - - - | 5 - 4 3 - 4 | 2 - 3 1 - - | 2 - 1 -1 - 1 | 0 - - - - -',
        'B': '7 - 6 5 - 4 | 5 - - 4 - - | 3 - 4 5 - 3 | 4 - - - - - | 5 - 4 3 - 2 | 3 - - 2 - - | 1 - 2 3 - 1 | 2 - - - - - | 7 - 6 5 - 4 | 6 - 5 4 - 3 | 5 - 4 3 - 2 | 4 - 2 0 - - | 3 - 4 5 - 4 | 2 - 3 1 - 2 | 1 - 0 -1 - 1 | 0 - - - - -',
        'M': '0 - - 4 - - | 3 - - 4 - - | 2 - - 1 - - | 0 - - - - - | 0 - - 4 - - | 3 - - 5 - - | 4 - - - - - | - - - - - - | 5 - - 4 - - | 3 - - 4 - - | 2 - - 3 - - | 1 - - - - - | 2 - - 3 - - | 1 - - 2 - - | 1 - - -1 - - | 0 - - - - -'}
    A = '0 0 3 6 0 3 6 0 0 3 0 0 3 6 6 0'; B = '3 0 3 0 3 0 6 0 0 3 3 0 3 0 6 0'; M = '0 0 6 0 0 3 0 0 3 0 0 6 0 6 6 0'; h = '0 . 2 3 . 2 / 0 . 2 4 . 3'; t = 'B . c F . c / B . c F u c'
    return Piece('inn', .195, [3, 3], 'mixo', 60, [
        S('0 0 6 0', comp=[('tambura', t)], dyn=.42),
        S(A, ('A', 'tambura', dict(octv=12, v=1.3)), comp=[('harp', h)], perc='h . . n . . / h . . n . n', pv=.7, dyn=.46),
        S(A, ('A', 'fiddle', dict(octv=0)), ('A', 'kavallow', dict(octv=0, harm='sixth', v=.6)), comp=[('tambura', t)], bass='R . . F . .', perc='f . . n . . / f . . n . n', pv=.8, dyn=.55),
        S(M, ('M', 'men', dict(octv=0)), ('M', 'women', dict(octv=0, harm='thirdup', v=.7)), comp=[('tambura', t), ('harp', h, .7)], bass='R . . F . .', perc='f . . n . . / f . . n . n', dyn=.6),
        S(B, ('B', 'gadulka', dict(octv=0)), ('B', 'fiddle', dict(harm='third', v=.6)), comp=[('tambura', t)], bass='R . . F . r', perc='f . j n . j / f . j n n j', pad='low:.8', dyn=.7),
        S('0 0 0 0 0 3 6 0', ('q', 'tambura', dict(octv=12, v=1.2)), comp=[('harp', h)], dyn=.4)], {**ph, 'q': '4 - 4 3 - 4 | 2 - 1 0 - - | 4 - 4 3 - 4 | 2 - 3 4 - - | 5 - 4 3 - 2 | 4 - 3 1 - 2 | 1 - 0 -1 - 1 | 0 - - - - -'}, room='tavern')


@theme
def camp_romei():
    """Ромейски лагер: равна стъпка, рогове, щитове. Ре хиджаз, 4/4."""
    ph = {
        'A': '0 - - 0 0 - 1 - | 2 - - 1 0 - - - | 0 - - 0 3 - 2 - | 1 - - - - - - - | 4 - - 4 5 - 4 - | 3 - 2 - 3 - - - | 2 - 1 - 2 1 -1 - | 0 - - - - - - -',
        'B': '4 - - - 3 - 2 - | 3 - - 4 3 - - - | 2 - - 3 4 - 5 - | 4 - - - - - - - | 6 - - 5 4 - 3 - | 4 - - 3 2 - - - | 1 - 2 - 1 - -1 - | 0 - - - - - - -',
        'M': '0 - - - - - - - | 4 - - - - - - - | 3 - - - 4 - - - | 2 - - - - - - - | 3 - - - 5 - - - | 4 - - - 2 - - - | 1 - - - -1 - - - | 0 - - - - - - -'}
    A, B, M = '0 0 3 1 0 3 6 0', '0 3 0 0 3 0 6 0', '0 0 3 0 3 0 6 0'; p = 'D . s s d . s . / D . s s d s s s'; p2 = 'D . x s D . x . / D . x s D s,s x s'; o = '0 . 0 0 1 . 0 0'
    return Piece('camp_romei', .235, [2, 2, 2, 2], 'hijaz', 62, [
        S('0o 0o 0o 0o', perc='D . . . d . . . / D . s s d . s s', dyn=.45, dr='monks:.6'),
        S(A, ('A', 'horn', dict(octv=-12)), perc=p, bass='arco', dyn=.56, pad='low:.7'),
        S(A, ('A', 'horn', dict(octv=-12)), ('A', 'trombone', dict(octv=-12, harm='octdn', v=.7)), ('M', 'men', dict(octv=-12, v=.8)), perc=p2, comp=[('spic', o)], bass='arco', dyn=.74, fill='D . x x D x x x'),
        S(M, ('M', 'monks', dict(octv=-12, v=1.4)), ('M', 'men', dict(octv=0, v=.6)), pad='organ', perc='B . . . . . . . / B . . . d . . .', dyn=.55, bass='arco', hits=[(0, 'N', .4), (4, 'N', .4)]),
        S(B, ('B', 'gadulka', dict(octv=0)), ('B', 'cellif', dict(octv=-12, v=.8)), perc=p, comp=[('spic', o)], bass='arco', pad='horns:.7', dyn=.72),
        S(B, ('B', 'hornf', dict(octv=-12)), ('B', 'men', dict(octv=-12, v=.8)), ('B', 'gadulka', dict(octv=0, v=.8)), perc='O . x s D . x . / D . x s D s,s x x', comp=[('spic', o)], bass='arco', pad='brass:.7', dyn=.92, fill='O . x . O x x x')], ph, room='hall')


@theme
def altar():
    """Капище: жени пеят на камъка, кавалът отговаря. Сол дорийски, 5/8 свободно."""
    ph = {
        'W': '0 - 4 - - | 3 - 4 - - | 2 - 1 - - | 0 - - - . | 2 - 3 - 4 | 5 - 4 - - | 3 - 2 - 1 | 1 - - - . | 4 - 5 - - | 4 - 3 - 2 | 1 - -1 - 1 | 0 - - - .',
        'K': '7_ - - - 6 | 5 - 6 - 4 | 4 - - - . | 5 - 4 - 3 | 2 - - - . | 4* - - - 5 | 6 - 5 - 4 | 5 - - - . | 4 - 3 - 4 | 2 - 1 - - | -1 - 1 - 2 | 0 - - - .',
        'P': '4 - - - - | - - - - - | 5 - - - - | 4 - - - - | 3 - - - - | 5 - - - - | 4 - - - - | 3 - - - - | 4 - - - - | 2 - - - - | 1 - - - - | 0 - - - -'}
    W, K = '0 0 3 0 0 3 6 4 0 3 6 0', '0 3 0 3 0 0 3 3 0 2 6 0'; h = '0 . 2 . 4 / . . . . .'
    return Piece('altar', .36, [2, 3], 'dorian', 67, [
        S('0o 0o', dr='celli:.7', dyn=.35, hits=[(0, 'N', .5), (1, 'N', .3)]),
        S(W, ('W', 'women', dict(octv=0)), ('W', 'womene', dict(octv=0, harm='shop', v=.75)), dr='celli:.6', dyn=.52, perc='B . . . . / . . . . .', pv=.6),
        S(K, ('K', 'kaval', dict(octv=0)), ('P', 'girls', dict(octv=0, v=.6)), comp=[('harp', h)], pad='low:.7', dyn=.46, hits=[(0, 'N', .4)]),
        S(W, ('W', 'women', dict(octv=0)), ('W', 'womene', dict(octv=0, harm='shop', v=.75)), ('K', 'kaval', dict(octv=0, v=.65)), comp=[('harp', h), ('chime', '0 . . . . / . . . . .', .6)], pad='low', bass='arco', dyn=.72, perc='B . . . . / d . . . .', pv=.7),
        S('0o 0o 0o', ('z', 'kaval', dict(octv=0)), dr='celli:.6', dyn=.34, hits=[(2, 'N', .35)])],
        {**ph, 'z': '0 - 4 3 4 | 2 - 1 - - | 0 - - - .'}, free=.45, room='glade', wet=.95)


@theme
def tomb():
    """Могила: глас от земята, виола за онези, които спят. До фригийски, бавно."""
    ph = {
        'A': '0 - - - 4 - | 3 - 4 - 2 - | 1 - - - 0 - | 0 - - - . . | 2 - - - 3 - | 4 - 5 - 4 - | 3 - 1 - 2 - | 1 - - - . . | 4 - - - 3 - | 2 - 3 - 1 - | -1 - - - 1 - | 0 - - - . .',
        'M': '0 - - - - - | - - - - - - | 1 - - - - - | 0 - - - - - | 2 - - - - - | 3 - - - - - | 1 - - - - - | 1 - - - - - | 4 - - - - - | 3 - - - - - | 1 - - - - - | 0 - - - - -'}
    A = '0 3 1o 0 2 3 6 1 0 3 6 0'
    return Piece('tomb', .44, [2, 2, 2], 'phryg', 60, [
        S('0o 0o', dr='monks', dyn=.42, hits=[(0, 'G', .5), (0, 'B', .7)]),
        S(A, ('A', 'gadulka', dict(octv=-12)), dr='monks:.6', dyn=.48, hits=[(0, 'B', .6), (4, 'B', .6), (8, 'B', .6)]),
        S(A, ('M', 'monks', dict(octv=-12, v=1.5)), ('A', 'kavallow', dict(octv=0, v=.85)), comp=[('harp', '0 . 2 . 3 . / 0 . . . 2 .')], pad='low:.7', bass='arco', dyn=.52, hits=[(0, 'B', .6), (0, 'N', .4), (6, 'B', .6)]),
        S('0o 0o', ('z', 'cellif', dict(octv=-12)), dr='monks', dyn=.4, hits=[(0, 'G', .5)])], {**ph, 'z': '0 - 4 - 3 4 | 2 - 1 - 0 -'}, free=.3, room='church', wet=.75)


@theme
def ruin():
    """Развалини: чужда песен, останала в камъните. Ми с увеличена кварта."""
    ph = {
        'A': '0 - 1 2 4 - 3 - | 2 - 3 - 2 - - - | 1 - 2 1 0 - -1 - | 0 - - - - - . . | 4 - 5 4 3 - 4 - | 5 - 6 - 4 - - - | 3 - 2 1 2 - 1 - | 0 - - - - - . .',
        'B': '7 - - 6 5 - 4 - | 5 - 4 3 4 - - - | 4 - - 3 2 - 1 - | 2 - 3 2 1 - - - | 0 - 4 - 3 4 - - | 2 - 1 - 0 - - - | 1 - 2 - 1 - -1 - | 0 - - - - - . .'}
    A, B = '0 0 6 0 0 5 6 0', '0 4 0 6 0 0 6 0'; h = '0 . 2 3 4 . 3 . / 0 . 2 . 4 . . .'
    return Piece('ruin', .275, [2, 2, 2, 2], 'karc', 64, [
        S('0 0', comp=[('harp', h)], dyn=.35, hits=[(0, 'N', .4)]),
        S(A, ('A', 'psalt', dict(octv=12, v=1.7)), comp=[('harp', h)], dr='bass:.7', dyn=.45),
        S(A, ('A', 'kaval', dict(octv=0)), ('A', 'psalt', dict(octv=12, v=.7)), comp=[('harp', h)], pad='low:.8', dyn=.5, perc='f . . . . . n .', pv=.6),
        S(B, ('B', 'women', dict(octv=0)), comp=[('harp', h)], pad='glass:.7 low', bass='arco', dyn=.6, perc='f . . . f . n .', pv=.7),
        S(B, ('B', 'gadulka', dict(octv=-12)), comp=[('harp', h)], pad='str:.7', bass='arco', dyn=.6),
        S('0 0', ('z', 'kaval', dict(octv=0)), dr='bass:.7', dyn=.35, hits=[(0, 'N', .3)])], {**ph, 'z': '0 - 4 - 3 - 4 - | 2 - 1 - 0 - - -'}, free=.25, room='church', wet=.8)


@theme
def lake():
    """Самодивско езеро: стъкло, арфа и девически гласове. Фа лидийски, 6/8."""
    ph = {
        'A': '4 - - 2 - - | 5 - 4 2 - - | 1 - - 2 - 4 | 2 - - - - - | 4 - - 5 - 6 | 7 - 6 4 - - | 5 - 4 2 - 1 | 2 - - - - - | 4 - - 2 - - | 1 - 2 4 - - | 2 - 1 -1 - 1 | 0 - - - - -',
        'G': '0 - 4 - 3 4 | 2 - - 1 - - | 0 - - - - - | 4 - 5 - 4 - | 6 - - 5 - - | 4 - - - - - | 7 - - 6 - 5 | 4 - - 2 - - | 3 - - 2 - - | 4 - - - - - | 2 - 1 - -1 1 | 0 - - - - -'}
    A, G = '0 3 6 0 0 2 1 0 2 4 4 0', '0 4 0 0 4 0 2 0 1 2 4 0'; h = '0 2 3 5 4 3 / 0 2 4 6 4 3'
    return Piece('lake', .3, [3, 3], 'lydian', 65, [
        S('0 0', comp=[('harp', h)], pad='glass:.8', dyn=.35, hits=[(0, 'N', .3)]),
        S(A, ('A', 'ocarina', dict(octv=12)), comp=[('harp', h)], pad='glass:.7 low:.6', dyn=.45),
        S(G, ('G', 'girls', dict(octv=0)), ('G', 'women', dict(octv=0, harm='third', v=.5)), comp=[('harp', h), ('chime', '0 . . 2 . . / . . . 3 . .', .6)], pad='str:.6', bass='arco', dyn=.54),
        S(A, ('A', 'kaval', dict(octv=0)), ('G', 'girls', dict(octv=0, v=.65)), comp=[('harp', h), ('psalt', '. . 2 . . 3 / . . 1 . . 4', .6)], pad='glass:.6 low', bass='arco', dyn=.6),
        S('0 1 0 0', comp=[('harp', '0 2 3 5 4 3 / 0 2 4 6 4 3 / 0 2 3 5 . . / A . . . . .')], pad='glass:.8', dyn=.32)], ph, free=.15, room='glade', wet=.95)


@theme
def place_cave():
    """Каменните великани: рогове, които си отговарят през скалите. Ла фригийски, 5/8."""
    ph = {
        'A': '0 - 4 - - | 3 - 4 - - | 2 - 1 - - | 0 - - - - | . . . . . | 0 - 4 - 5 | 4 - 3 - - | 3 - - - - | . . . . . | 5 - 4 - 3 | 2 - 1 - -1 | 0 - - - -',
        'B': '7 - 6 - 5 | 4 - - - - | 5 - 4 - 3 | 4 - - - - | 3 - 4 - 1 | 2 - - - - | 0 - 4 3 4 | 2 - 1 - - | 3 - 2 - 1 | 0 - 1 - 2 | 1 - -1 - 1 | 0 - - - -'}
    A, B = '0 0 6 0 0 0 0 3 3 5 6 0', '0 0 3 0 5 5 0 6 3 0 6 0'; h = '0 . 2 3 4 / 0 . 2 . 3'
    return Piece('place_cave', .3, [2, 3], 'phryg', 57, [
        S('0o 0o', dr='throat:.8', dyn=.4, hits=[(0, 'B', .8), (1, 'B', .5)]),
        S(A, ('A', 'horn', dict(octv=0)), ('A2', 'kavallow', dict(octv=12, v=.8)), dr='throat:.7', perc='B . . . . / . . d . .', pad='low:.7', dyn=.52),
        S(B, ('B', 'kavallow', dict(octv=12)), comp=[('harp', h)], pad='low', bass='arco', perc='B . . . . / d . . . .', pv=.7, dyn=.5),
        S(B, ('B', 'women', dict(octv=12)), ('B', 'horn', dict(octv=0, v=.8)), comp=[('harp', h)], pad='str', bass='arco', perc='B . d . . / B . d . s', dyn=.8, hits=[(5, 'Y', .5)]),
        S(A, ('A', 'gadulka', dict(octv=0)), ('A2', 'kaval', dict(octv=12, v=.6)), dr='throat:.6', perc='B . . . . / . . . . .', dyn=.42)],
        {**ph, 'A2': '. . . . . | . . . . . | . . . . . | . . 4 - 3 | 4 - - - - | . . . . . | . . . . . | . . 7 - 6 | 5 - - - - | . . . . . | . . . . . | . . . . .'}, free=.12, room='cave', wet=.62)


@theme
def dungeon_tomb():
    """Гробница: пулс под камъка, шепот на мъртъв хор. До с фригийска втора, 6/8."""
    ph = {
        'A': '0 - - 1 - - | 0 - - - - - | 3 - 1 - 0 - | -1 - - - - - | 0 - - 1 - 3 | 4 - - 3 - - | 1 - 0 - -1 - | 0 - - - - -',
        'B': '4 - - 3 - 1 | 3 - - - - - | 5 - - 4 - 3 | 4 - - - - - | 7 - - 5 - 4 | 5 - 4 - 1 - | 3 - 1 - -1 - | 0 - - - - -',
        'M': '0 - - - - - | 4 - - - - - | 3 - - 4 - - | 2 - - 1 - - | 0 - - - - - | 3 - - - - - | 1 - - -1 - - | 0 - - - - -'}
    A, B = '0o 0o 3 6 0o 0 6 0o', '0 3 3 0 0 3 6 0o'; p = 'B . . . d . / B . d . . .'
    return Piece('dungeon_tomb', .312, [2, 2, 2], 'phryg', 60, [
        S('0o 0o 0o 0o', perc='B . . . . . / . . . . d .', dr='throat', dyn=.42, hits=[(0, 'G', .6)]),
        S(A, ('A', 'kavallow', dict(octv=0)), perc=p, dr='throat', dyn=.46),
        S('0 0 3 0 0 3 6 0o', ('M', 'monks', dict(octv=-12, v=1.5)), ('A', 'cellif', dict(octv=-12, v=.75)), perc=p, pad='trem:.7', bass='arco', dyn=.58, hits=[(0, 'N', .4)]),
        S(B, ('B', 'gadulka', dict(octv=-12)), perc='B . . d d . / B . d . . s', comp=[('spic', '0 . 0 . 1 .')], pad='low', bass='arco', dyn=.7),
        S(B, ('B', 'women', dict(octv=0, v=.9)), ('M', 'men', dict(octv=-12)), perc='B . x d d . / B . d . x s', comp=[('spic', '0 . 0 . 1 .')], pad='brass:.6 low', bass='arco', dyn=.85, hits=[(3.5, 'Y', .5)]),
        S('0o 0o 0o 0o', ('H', 'kavallow', dict(octv=0, v=.9)), perc='B . . . . . / . . . . d .', dr='throat', dyn=.38, hits=[(0, 'G', .5)])], {**ph, 'H': '0 - 4 - 3 4 | 2 - 1 - 0 - | - - - - - - | . . . . . .'}, room='church', wet=.72)


@theme
def dungeon_cave():
    """Пещера: капки, ехо и нещо голямо, което диша. Ре хиджаз, 7/8."""
    ph = {
        'A': '0 - 1 - 0 - - | 2 - 3 - 2 - - | 1 - 0 - -1 - 1 | 0 - - - - - - | 4 - 3 - 2 - 3 | 4 - 5 - 4 - - | 3 2 1 - 2 - 1 | 0 - - - - - -',
        'B': '4 - 5 - 7 - 5 | 4 - - - - - - | 3 - 4 - 5 - 3 | 2 - - - - - - | 0 1 2 - 3 - 4 | 3 - 2 - 1 - - | 2 - 1 - -1 - 1 | 0 - - - - - -',
        'H': '0 - - - 4 - - | 3 - 4 - 2 - - | 1 - - - - - - | 0 - - - - - -'}
    A, B = '0 0 6 0 0 3 6 0', '0 0 3 0 0 3 6 0'; dr = '. . 4 . . . . / . . . . . 3 . / 5 . . . . . . / . . . . 2 . .'; p = 'B . . . d . . / B . . s d . .'
    return Piece('dungeon_cave', .243, [2, 2, 3], 'hijaz', 62, [
        S('0 0 0 0', comp=[('chime', dr, .9)], dr='throat', perc='B . . . . . .', dyn=.4),
        S(A, ('A', 'kavallow', dict(octv=0)), comp=[('chime', dr, .8)], dr='throat:.8', perc=p, dyn=.46),
        S(A, ('A', 'gadulka', dict(octv=0)), comp=[('chime', dr, .7), ('spic', '0 . 0 . 0 . .')], perc=p, bass='arco', pad='trem:.7', dyn=.6),
        S('0 0 6 0 0 0 6 0', ('H', 'horn', dict(octv=-12)), ('H', 'men', dict(octv=-12, at=4)), comp=[('spic', '0 . 0 0 0 . 0')], perc='B . x . D . s', bass='arco', pad='low', dyn=.76, hits=[(3.4, 'Y', .5)]),
        S(B, ('B', 'gadulka', dict(octv=0)), ('B', 'cellif', dict(octv=-12, v=.8)), comp=[('spic', '0 . 0 0 1 . 0')], perc='B . x s D . x', bass='arco', pad='horns:.7', dyn=.88, fill='O . x . O x x'),
        S('0 0 6 0 0 0 0 0', ('H', 'kaval', dict(octv=0)), comp=[('chime', dr, .8)], dr='throat:.8', perc='B . . . . . . / . . . . d . .', dyn=.38)], ph, room='cave', wet=.6)


@theme
def dungeon_sunken():
    """Потъналият храм: хор под водата и камбани от тиня. До минор, 4/4."""
    ph = {
        'A': '0 - - - 4 - - - | 3 - 4 - 2 - - - | 1 - - - 2 - 1 - | -1 - - - - - - - | 0 - - - 2 - 4 - | 5 - - - 4 - - - | 3 - 2 - 1 - 2 - | 0 - - - - - - -',
        'B': '4 - - - 5 - 6 - | 7 - - - 4 - - - | 5 - - - 4 - 3 - | 4 - - - - - - - | 3 - - - 4 - 5 - | 4 - 2 - 0 - - - | 1 - 2 - -1 - 1 - | 0 - - - - - - -'}
    A, B = '0 3 6 6 0 5 6 0', '0 0 3 0 5 0 6 0'; h = '0 2 3 4 5 4 3 2 / 0 2 3 5 4 3 2 3'; dr = '. . . 4 . . . . / . . . . . . 5 .'
    return Piece('dungeon_sunken', .27, [2, 2, 2, 2], 'minor', 60, [
        S('0 0', comp=[('harp', h)], dr='monks:.7', pad='glass:.7', dyn=.38, hits=[(0, 'N', .5)]),
        S(A, ('A', 'girls', dict(octv=0)), comp=[('harp', h)], pad='low', perc='B . . . . . . . / . . . . . . . .', dyn=.48),
        S(A, ('A', 'monks', dict(octv=-12, v=1.4)), ('A', 'women', dict(octv=0, v=.75)), comp=[('harp', h), ('chime', dr, .8)], pad='low', bass='arco', perc='B . . . d . . .', dyn=.62, hits=[(0, 'N', .4), (4, 'N', .4)]),
        S(B, ('B', 'horn', dict(octv=-12)), ('B', 'fiddle', dict(octv=0, v=.8)), comp=[('harp', h), ('spic', '0 . 0 . 0 . 0 .', .7)], pad='str', bass='arco', perc='B . . s D . . . / B . . s D . s s', dyn=.8, hits=[(5.5, 'Y', .5)]),
        S(B, ('B', 'kavallow', dict(octv=0)), comp=[('harp', h), ('chime', dr, .8)], pad='glass:.7 low', bass='arco', perc='B . . . . . . . / . . . . . . . .', dyn=.44),
        S('0 0', comp=[('harp', '0 2 3 4 5 4 3 2 / A . . . . . . .')], dr='monks:.7', dyn=.34, hits=[(1, 'N', .4)])], ph, room='cave', wet=.6)


@theme
def combat():
    """Бой: бърза ръченица, гайда срещу рогове. Ре фригийски."""
    ph = {
        'A': '0 0 1 0 2 1 0 | 0 0 1 0 3 2 1 | 0 0 1 0 2 3 4 | 3 2 1 -1 0 - - | 4 4 3 4 5 4 3 | 4 3 2 3 2 1 0 | 1 2 3 2 1 0 -1 | 0 - 0 - 0 - -',
        'B': '7 - 6 7 5 - 4 | 5 - 4 5 3 - 2 | 3 - 2 3 4 - 5 | 4 - - - - - - | 5 - 4 5 3 - 2 | 3 - 2 3 1 - 0 | 1 2 1 0 -1 - 1 | 0 - 0 - 0 - -',
        'H': '0 - - - 4 - - | - - 3 - 4 - - | 2 - - - 1 - - | 0 - - - - - - | 0 - - - 4 - - | - - 5 - 4 - - | 3 - - - 1 - - | 0 - - - - - -'}
    A, B, H = '0 0 0 6 0 0 6 0', '0 3 5 0 3 0 6 0', '0 0 6 0 0 3 6 0'; o = '0 0 0 0 1 0 0 / 0 0 1 0 0 0 1'; p = 'D . x s D . x / D . x s D x s'; p2 = 'D s x s D x x / O s x s D x x'; t = 'B u c u F c u'
    return Piece('combat', .128, [2, 2, 3], 'phryg', 62, [
        S('0o 0o 0o 0o', perc='O . x . O x x / O . x s O x x', comp=[('spic', o)], bass='R . R . R . .', dyn=.8),
        S(A, ('A', 'gadulka', dict(octv=0)), perc=p, comp=[('spic', o), ('tambura', t)], bass='R . R . R . r', dyn=.78),
        S(A, ('A', 'gaida', dict(octv=12)), ('A', 'gadulka', dict(octv=0, v=.8)), perc=p2, comp=[('spic', o), ('tambura', t)], bass='R . R . R . r', dyn=.9, dr='reed', fill='O . x x O x x'),
        S(H, ('H', 'hornf', dict(octv=-12)), ('H', 'trombone', dict(octv=-24, v=.8)), perc=p, comp=[('spic', o)], bass='arco', pad='low', dyn=.88),
        S(B, ('B', 'gaida', dict(octv=12)), perc=p2, comp=[('spic', o), ('tambura', t)], bass='R . R . R . r', pad='horns:.7', dyn=.92, dr='reed', fill='O x x x O x x'),
        S(B, ('B', 'gaida', dict(octv=12, var=True)), ('B', 'cellif', dict(octv=-12)), ('H', 'men', dict(octv=-12, v=.7)), perc=p2, comp=[('spic', o), ('tambura', t)], bass='R . R . R . r', pad='brass:.6', dyn=1.),
        S('0o 0o 0o 0o 0o 0o 0o 0o', ('H', 'women', dict(octv=0, v=.9)), perc='O . . . D . . / O . s . D s s', comp=[('spic', o)], bass='arco', dyn=.78, fill='O x x x x x x'),
        S(A, ('A', 'kaval', dict(octv=12)), ('A', 'gadulka', dict(octv=0)), perc=p, comp=[('spic', o), ('tambura', t)], bass='R . R . R . r', dyn=.82),
        S(H, ('H', 'hornf', dict(octv=-12)), ('H', 'men', dict(octv=-12, v=.9)), ('A', 'gadulka', dict(octv=0, v=.8)), perc=p2, comp=[('spic', o)], bass='arco', pad='brass:.7', dyn=.95),
        S(B, ('B', 'gaida', dict(octv=12)), ('B', 'gadulka', dict(octv=0)), ('H', 'women', dict(octv=0, v=.7)), perc=p2, comp=[('spic', o), ('tambura', t)], bass='R . R . R . r', pad='brass:.7', dyn=1., dr='reed', fill='O x x x O x x'),
        S(A, ('A', 'gaida', dict(octv=12, var=True)), ('A', 'cellif', dict(octv=-12)), ('H', 'men', dict(octv=-12, v=.7)), perc=p2, comp=[('spic', o), ('tambura', t)], bass='R . R . R . r', dyn=1., dr='reed', fill='O . x . O . .')], ph, room='hall', rit=1.0, wet=.6)


@theme
def combat2():
    """Бой: копаница на ножове. Сол хиджаз, 11/8."""
    ph = {
        'A': '0 0 1 0 2 - 1 0 1 0 -1 | 0 0 1 2 3 - 2 1 2 - - | 4 3 2 3 4 - 3 2 3 2 1 | 2 1 0 -1 0 - 0 0 0 - -',
        'B': '4 4 5 4 3 - 4 3 2 - - | 3 3 4 3 2 - 3 2 1 - - | 2 3 4 5 4 - 3 2 1 2 1 | 0 - 1 -1 0 - 0 0 0 - - | 7 - 6 5 6 - 5 4 5 - - | 5 - 4 3 4 - 3 2 3 - - | 4 3 2 1 2 - 3 2 1 0 -1 | 0 - 1 -1 0 - 0 0 0 - -',
        'H': '0 - - - 4 - - - - 3 - | 4 - - - 2 - - - - - - | 1 - - - 2 - - - - 1 - | 0 - - - - - - - - - - | 3 - - - 4 - - - - 5 - | 4 - - - - - - - - - - | 3 - - - 1 - - - - -1 - | 0 - - - - - - - - - -'}
    A, B, H = '0 0 0 0', '0 6 0 0 3 3 6 0', '0 0 6 0 3 0 6 0'; o = '0 0 0 0 1 0 0 0 0 1 0'; p = 'D . x s D . s x . x s'; p2 = 'D s x s O s x D s x x'; t = 'B u c u F u c B u c u'; b = 'R . R . F . . R . r .'
    return Piece('combat2', .128, [2, 2, 3, 2, 2], 'hijaz', 55, [
        S('0o 0o', perc='O . x . O . x O . x x', comp=[('spic', o)], bass=b, dyn=.8),
        S(A + ' ' + A, ('A', 'gadulka', dict(octv=12)), ('A', 'gadulka', dict(octv=12, at=4)), ('A', 'cellif', dict(octv=0, at=4, v=.8)), perc=p, comp=[('spic', o), ('tambura', t)], bass=b, dyn=.82, fill='O . x x O . x x x x x'),
        S(B, ('B', 'gaida', dict(octv=12)), perc=p2, comp=[('spic', o), ('tambura', t)], bass=b, dyn=.92, dr='reed'),
        S(H, ('H', 'hornf', dict(octv=0)), ('H', 'men', dict(octv=0, v=.8)), perc=p, comp=[('spic', o)], bass='arco', pad='low brass:.6', dyn=.9),
        S(B, ('B', 'gaida', dict(octv=12, var=True)), ('B', 'gadulka', dict(octv=12)), perc=p2, comp=[('spic', o), ('tambura', t)], bass=b, pad='horns:.7', dyn=1., dr='reed', fill='O x x x O . x x x x x'),
        S('0o 0o 0o 0o', perc='O . . . D . . D . s . / O . x . D . x D . x s', comp=[('spic', o)], dr='throat', dyn=.75),
        S(H, ('H', 'women', dict(octv=12)), ('H', 'womene', dict(octv=12, harm='shop', v=.7)), perc=p, comp=[('spic', o)], bass='arco', pad='low', dyn=.85),
        S(B, ('B', 'gaida', dict(octv=12)), ('B', 'cellif', dict(octv=0)), ('H', 'hornf', dict(octv=0, v=.7)), perc=p2, comp=[('spic', o), ('tambura', t)], bass=b, pad='brass:.6', dyn=1., dr='reed', fill='O x x x O . x O . . .')], ph, room='hall', rit=1.0, wet=.6)


@theme
def ongal():
    """Онгъл, лято 680: широк лиман, тръстики, конници, надежда преди битка. Първата музика в играта, най-чистият вид на мотива. До дорийски, 8/8 (3+3+2)."""
    ph = {
        'i': '. . . . . . . . | 0_ - - 4 - - - - | 3 - 4 2 - - 1 - | 0 - - - - - - -',
        'O': '0 - - 4 - - 3 4 | 2 - - 1 - - 0 - | 0 - 1 2 - 3 4 - | 4 - - - - - - - | 7* - - 6 - 5 4 5 | 4 - - 3 - 2 3 - | 2 - 3 1 - -1 1 - | 0 - - - - - - -',
        'B': '4 - 5 7 - - 6 5 | 6 - - 4 - - - - | 5 - 4 5 - 6 7 - | 8 - - 7 - - - - | 9 - 8 7 - 6 5 6 | 7 - - 5 - - 4 - | 4 - 3 2 - 3 1 2 | 4 - - - - - - -',
        'W': '0 - - - - - 4 - | 4 - - 3 - - 4 - | 2 - - - - - 1 - | 0 - - - - - - - | 2 - - - - - 4 - | 5 - - 4 - - 5 - | 4 - - - - - - - | - - - - - - - -',
        'r': '. . . . . . . . | . . . . . . 4 3 | . . . . . . . . | . . . 4 5 4 7 - | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . 4 3 2 1 2',
        'k': '4 - - - - - - - | 5 - - - - - - - | 4 - - - - - 3 - | 2 - - - - - - - | 5 - - - - - - - | 4 - - - - - - - | 3 - - 1 - - - - | 0 - - - - - - -',
        'z': '0 - - 4 - - 3 4 | 2 - - 1 - - - - | 0 - - - - - - - | - - - - - - - -'}
    O, B, W = '0 0 2 0 3 0 6 0', '3 2 3 6 2 3 2 4', '0 0 6 0 2 3 0 4'; h = '0 . 2 3 . 4 3 2 / 0 . 2 4 . 5 4 2'; t = 'B . u c . u c u / B . u F . u c u'
    kon = 'd . n d . n h . / d . n d . n h n'; g = 'D . s d . s x s / D . s d . s t t'; b = 'R . . F . . r .'
    return Piece('ongal', .205, [3, 3, 2], 'dorian', 60, [
        S('0 0 3 0', ('i', 'kaval', dict(octv=12)), comp=[('harp', '0 . 2 3 . 4 . . / 0 . 2 4 . 5 . .')], pad='high:.6 low:.8', dyn=.36, tempo=.9),
        S(O, ('O', 'kaval', dict(octv=12)), comp=[('harp', h)], pad='low', bass='arco', dyn=.48, breath=1),
        S(O, ('O', 'gadulka', dict(var=True)), ('r', 'kaval', dict(octv=12, v=.75)), comp=[('tambura', t), ('harp', h, .6)], pad='str:.9', bass=b, perc=kon, dyn=.6),
        S(B, ('B', 'fiddle', dict(octv=0)), ('B', 'kaval', dict(octv=0, v=.9)), ('k', 'cellif', dict(octv=-12, v=.7)), comp=[('tambura', t)], pad='str', bass=b, perc=kon, dyn=.7, fill='D . t D . t x x', hits=[(6.6, 'Y', .45)], breath=1),
        S(W, ('W', 'women'), ('W', 'womene', dict(harm='shop', v=.65)), ('W', 'men', dict(octv=-12, v=.6)), comp=[('tambura', t), ('harp', h, .7)], pad='low', bass='arco', perc=kon, dyn=.72),
        S(O, ('O', 'gaida', dict(octv=12)), ('O', 'horn', dict(octv=-12, v=.9)), ('k', 'women', dict(v=.6)), comp=[('tambura', t)], pad='str', bass=b, perc=g, dyn=.86, dr='reed:.8', fill='D . x D . x x x'),
        S(B, ('B', 'gadulka'), ('B', 'women', dict(octv=0, v=.9)), ('B', 'kaval', dict(octv=0, v=.7, var=True)), ('k', 'hornf', dict(octv=-12, v=.75)), comp=[('tambura', t), ('harp', h, .7)], pad='str', bass=b, perc='O . s D . s x s / D . s D . s t t', dyn=.98, breath=1),
        S(O, ('O', 'kaval', dict(octv=12)), ('W', 'girls', dict(octv=0, v=.45)), comp=[('harp', h)], pad='str:.7', bass='arco', dyn=.44),
        S('0 3 0 0', ('z', 'gadulka', dict(octv=0)), comp=[('harp', '0 . 2 3 . 4 3 2 / 0 . 2 4 . 5 4 2 / 0 . 2 3 . . . . / A . . . . . . .')], pad='low', dyn=.32)], ph, room='glade', wet=.72)


@theme
def siege():
    """Щурмът на вала: същият мотив, стиснат в юмрук. Тъпани, рог, ниски струни. До фригийски, 8/8 (3+3+2)."""
    ph = {
        'H': '0 - - 4 - - - - | 3 - - 4 - - - - | 2 - - 1 - - - - | 0 - - - - - - -',
        'A': '0 0 0 1 0 0 3 1 | 0 0 0 1 0 0 4 3 | 2 2 1 2 3 2 1 0 | 1 - -1 0 - - - - | 4 4 3 4 5 4 3 4 | 3 3 2 3 4 3 1 2 | 2 1 0 1 2 1 0 -1 | 0 - - 0 - - - -',
        'L': '7 - - 5 - - 4 - | 5 - - - - - 3 - | 4 - - 3 - - 1 - | 3 - - - - - - - | 4 - - 5 - - 7 - | 5 - - 4 - - 3 - | 1 - - 2 - - -1 - | 0 - - - - - - -'}
    H, A, L = '0o 0o 6 0o', '0 0 5 0 0 3 6 0', '0 5 3 3 0 3 6 0'; o = '0 0 0 1 0 0 0 0 / 0 0 0 1 0 0 1 0'; p = 'O . x D . x D s / O . x D . s x x'; p2 = 'O s x D s x D x / O s x D x s x,x x'
    return Piece('siege', .165, [3, 3, 2], 'phryg', 60, [
        S('0o 0o 0o 0o', perc='O . . D . . D . / O . s D . s D s', dr='throat', dyn=.75, hits=[(0, 'G', .5)]),
        S(H + ' ' + H, ('H', 'horn', dict(octv=-12)), ('H', 'hornf', dict(octv=-12, at=4)), ('H', 'trombone', dict(octv=-24, at=4, v=.8)), perc=p, comp=[('spic', o)], bass='arco', dyn=.82, hits=[(7.2, 'Y', .5)]),
        S(A, ('A', 'gadulka'), ('A', 'cellif', dict(octv=-12, v=.85)), perc=p, comp=[('spic', o)], bass='R . . R . . R .', dyn=.86, fill='O . x O x x x x'),
        S(L, ('L', 'men', dict(octv=-12)), ('L', 'hornf', dict(octv=-12, v=.75)), perc=p2, comp=[('spic', o)], bass='arco', pad='low', dyn=.94),
        S('0o 0o 0o 0o', perc='O . . . . . . . / D . . D . . D s', dr='throat', comp=[('spic', '0 . . 0 . . 0 .')], dyn=.7, fill='D s s D x x x x', hits=[(2.5, 'Y', .5)]),
        S(A, ('A', 'gaida', dict(octv=12)), ('A', 'gadulka'), ('H', 'trombone', dict(octv=-24, v=.8)), perc=p2, comp=[('spic', o), ('tambura', 'B u u F u u c u')], bass='R . . R . . R .', dr='reed', dyn=1.),
        S(L, ('L', 'women', dict(octv=0)), ('L', 'men', dict(octv=-12, v=.8)), ('A', 'gadulka', dict(v=.8)), perc=p2, comp=[('spic', o)], bass='arco', pad='brass:.7', dyn=1., fill='O x x O x x O .')], ph, room='hall', rit=1.0, wet=.6)


# ---------- първите 30 минути: песента на змейчето ----------
# Една и съща мелодия в двете теми: 0 2 4 2 | 5 4 | 2 4 1 2 | 0 и отговорът ѝ. От мотива на играта са скокът към квинтата и слизането до дома.
PESEN = {
    'A': '0 - 2 - 4 - 2 | 5 - 4 - - - - | 2 - 4 - 1 - 2 | 0 - - - - - - | 0 - 2 - 4 - 2 | 5 - 7 - - - - | 5 - 4 - 2 - 1 | 0 - - - - - -',
    'A2': '0 - 2 - 4 - 2 | 5 - 4 - - - - | 5 - 4 - 2 - 1 | 0 - - - - - -',
    'B': '4 - 5 - 7 - - | 6 - 5 - 4 - - | 3 - 4 - 5 - 3 | 4 - - - - - - | 4 - 5 - 7 - - | 8 - 7 - 5 - - | 7 - 5 - 4 - 1 | 2 - - - - - -',
    'L': '0 - - - - - - | 5 - - - 4 - - | 4 - - - - - - | 2 - - - - - - | 0 - - - - - - | 5 - - - 7 - - | 4 - - - 1 - - | 0 - - - - - -',
    'r': '. . . . . . . | . . . . 4 5 7 | . . . . . . . | . . 4 - 2 - - | . . . . . . . | . . . . 7 8 9 | . . . . . . . | . . 4 - 7 - -',
    'z': '. . . . . . . | . . 4 - 5 - 4'}
PA = '0 3 4 0 0 3 4 0'


@theme
def izlyupvane():
    """Излюпването: шепот на арфа, докато черупката пука (до 3,7 сек), после кавалът запява песента му. Сол миксолидийски, 7/8 (2+2+3)."""
    h, h2 = '0 . 2 . 4 . 3', '0 . 2 3 4 3 2'
    return Piece('izlyupvane', .222, [2, 2, 3], 'mixo', 67, [
        S('0o 0o', comp=[('harp', '0 . . . 2 . . / 0 . 2 . 4 . 3')], pad='girls', dyn=.24),
        S(PA, ('A', 'kaval', dict(octv=12)), comp=[('harp', h)], pad='low', dyn=.42, breath=1),
        S('0 3 4 0', ('A2', 'gadulka', dict(octv=0, v=.8)), ('A2', 'girls', dict(octv=0, v=.7)), comp=[('harp', h2, .8)], pad='str', bass='arco', dyn=.44)], dict(PESEN), rit=1.3, orn=.12, room='glade')


@theme
def polet():
    """Полетът на гърба на змеицата: каца (0 до 5 сек), отлепя се, издига се над вала, широко над Дунав, връща се тихо до огъня."""
    h, t, t2 = '0 . 2 3 4 3 2', 'B . c u B c u', 'B u c u F c u'; p1, p2, p3 = 'd . . . d . .', 'D . t . D . s', 'D . t s D t s'
    return Piece('polet', .1565, [2, 2, 3], 'mixo', 67, [
        S('0o 0o 0o 0o 4', perc='B . . . . . . / B . . . d . .', pad='trem', dyn=.34, dr='reed:.5', fill='D . x . x s x'),
        S(PA, ('A', 'kaval', dict(octv=12)), comp=[('harp', h)], pad='str', perc=p1, bass='R . . . F . .', dyn=.5),
        S(PA, ('A', 'gadulka', dict(var=True)), ('r', 'kaval', dict(octv=12, v=.7)), comp=[('tambura', t), ('harp', h, .7)], pad='str', perc=p2, bass='R . . . F . r', dyn=.62, fill='D . t s x,x x x'),
        S('0 3 6 4 0 3 4 2', ('B', 'gadulka', dict(var=True)), ('B', 'women', dict(v=.8)), comp=[('tambura', t2)], pad='horns', perc=p3, bass='R . . . F . r', dyn=.76, fill='D . x . x,s x x'),
        S(PA, ('A', 'women'), ('A', 'gaida', dict(octv=12, v=.85)), ('L', 'horn', dict(octv=-12, v=.9)), comp=[('tambura', t2)], pad='str', perc=p3, bass='R . R . F . r', dyn=.92, dr='reed', fill='O . x . O x x'),
        S('0 3 6 4 0 3 4 0', ('L', 'kaval', dict(octv=12)), comp=[('harp', h)], pad='girls', bass='arco', dyn=.44, breath=1),
        S('0 3 6 4 0 3 4 2', ('B', 'fiddle', dict(octv=0)), ('B', 'kaval', dict(octv=0, v=.7)), comp=[('tambura', t), ('harp', h, .7)], pad='str', perc=p2, bass='R . . . F . r', dyn=.7, fill='D . t s x,x x x'),
        S(PA, ('A', 'gaida', dict(octv=12, var=True)), ('A', 'gadulka'), ('L', 'women', dict(v=.6)), comp=[('tambura', t2)], pad='horns', perc=p3, bass='R . R . F . r', dyn=.95, dr='reed', fill='O . d . . . .'),
        S('0 3 4 0', ('A2', 'kaval', dict(octv=12)), comp=[('harp', h)], pad='low', bass='arco', dyn=.36)], dict(PESEN), rit=1.25, orn=.18)
