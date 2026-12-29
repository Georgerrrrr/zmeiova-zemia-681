"""Свирене: певци и духови с непрекъсната линия (легато, орнаменти, вибрато, провиквания), щрайх, дърпани, ударни, стая и мастеринг."""
from functools import lru_cache
import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt, resample_poly

SR = 44100
BANK = {}
mtof = lambda m: 440.0 * 2 ** ((np.asarray(m, float) - 69) / 12)


# ---------- филтри ----------
def peq(x, f, q, db):
    A = 10 ** (db / 40); w = 2 * np.pi * f / SR; a = np.sin(w) / (2 * q); c = np.cos(w)
    b = np.array([1 + a * A, -2 * c, 1 - a * A]); d = np.array([1 + a / A, -2 * c, 1 - a / A]); return lfilter(b / d[0], d / d[0], x, axis=0)
def lp(x, f, n=2): return sosfilt(butter(n, f, 'low', fs=SR, output='sos'), x, axis=0)
def hp(x, f, n=2): return sosfilt(butter(n, f, 'high', fs=SR, output='sos'), x, axis=0)
def shelf(x, f, db, high=True):
    A = 10 ** (db / 40); w = 2 * np.pi * f / SR; c = np.cos(w); s = np.sin(w) / 2 * np.sqrt(2); r = 2 * np.sqrt(A) * s; k = 1 if high else -1
    b = np.array([A * ((A + 1) + k * (A - 1) * c + r), -2 * k * A * ((A - 1) + k * (A + 1) * c), A * ((A + 1) + k * (A - 1) * c - r)])
    d = np.array([(A + 1) - k * (A - 1) * c + r, 2 * k * ((A - 1) - k * (A + 1) * c), (A + 1) - k * (A - 1) * c - r]); return lfilter(b / d[0], d / d[0], x, axis=0)


def slow(n, rng, rate, amp):
    """Плавна случайна крива (дишане на ръката)."""
    k = int(n / SR * rate) + 4; p = rng.normal(0, 1, k); return amp * np.interp(np.arange(n) * rate / SR, np.arange(k), p)


def read(x, pos):
    """4-точков Хермит."""
    i = np.clip(pos.astype(np.int64), 1, len(x) - 3); f = (pos - i)[:, None]; a, b, c, d = x[i - 1], x[i], x[i + 1], x[i + 2]
    return ((((0.5 * (d - a) + 1.5 * (b - c)) * f + (a - 2.5 * b + 2 * c - 0.5 * d)) * f + 0.5 * (c - a)) * f + b)


@lru_cache(maxsize=48)
def longer(inst, k, sec):
    """Проба, удължена чрез преливане на устойчивата ѝ част."""
    x = BANK[inst][k][1]; need = int(sec * SR); n = len(x)
    if n >= need: return x
    a, b = int(n * 0.3), int(n * 0.86); f = min(int(0.5 * SR), (b - a) // 3); out = [x[:b]]; have = b
    up = np.sqrt(np.linspace(0, 1, f))[:, None]; dn = up[::-1]
    while have < need:
        out[-1] = out[-1].copy(); out[-1][-f:] = out[-1][-f:] * dn + x[a:a + f] * up; out.append(x[a + f:b]); have += b - a - f
    return np.concatenate(out).astype(np.float32)


def nearest(inst, m): return min(range(len(BANK[inst])), key=lambda k: abs(BANK[inst][k][0] - m) + (0.6 if BANK[inst][k][0] < m - 3 else 0))


# скорост на орнамента, плъзгане, вибрато (полутонове, херци, закъснение), атака, край, място за влизане при легато
ART = {
    'kaval': dict(gr=.062, gl=.018, vib=.16, vr=4.9, vd=.32, at=.045, rel=.13, leg=.16, trem=.18),
    'gadulka': dict(gr=.055, gl=.026, vib=.10, vr=5.7, vd=.2, at=.03, rel=.10, leg=.2, trem=.06),
    'gaida': dict(gr=.036, gl=.005, vib=.05, vr=5.6, vd=.45, at=.012, rel=.03, leg=.2, trem=.0),
    'kaba': dict(gr=.05, gl=.008, vib=.07, vr=5.0, vd=.4, at=.02, rel=.05, leg=.2, trem=.0),
    'voice': dict(gr=.075, gl=.04, vib=.20, vr=5.3, vd=.35, at=.10, rel=.18, leg=.25, trem=.05),
    'men': dict(gr=.09, gl=.06, vib=.14, vr=4.8, vd=.5, at=.18, rel=.28, leg=.3, trem=.04),
    'sect': dict(gr=.07, gl=.045, vib=.0, vr=5, vd=.5, at=.12, rel=.32, leg=.28, trem=.0),
    'brass': dict(gr=.07, gl=.03, vib=.05, vr=4.8, vd=.6, at=.05, rel=.22, leg=.2, trem=.02),
}


def curve(notes, art, rng, n, t0):
    """Височина (MIDI), сила и мястото на всеки тон, за една неразделна фраза. notes: t,d,m,v,orn,up,dn"""
    A = ART[art]; ev = []; T = np.arange(n) / SR + t0
    for j, q in enumerate(notes):
        t = q['t']; g = A['gr'] * (0.9 + 0.2 * rng.random()); o = q.get('orn', '')
        seq = []
        if '*' in o: seq = [(q['m'], g * 1.25), (q['up'], g)]
        elif '^' in o: seq = [(q['up'], g)]
        elif 'v' in o: seq = [(q['dn'], g)]
        elif '~' in o:
            k = max(2, min(9, int(q['d'] * 0.62 / (2 * g)))); seq = [(q['up'] if i % 2 else q['m'], g * (1.25 - 0.4 * i / (2 * k))) for i in range(2 * k)]
        elif 'w' in o: seq = [(q['m'], g * 1.6), (q['dn'], g), (q['m'], g), (q['up'], g)]
        tot = sum(s for _, s in seq); k = min(1, 0.7 * q['d'] / tot) if tot else 1
        for m, s in seq: ev.append((t, m)); t += s * k
        ev.append((t, q['m']))
        if '!' in o: ev.append((q['t'] + q['d'] - min(0.16, q['d'] * 0.3), q['m'] + 9))
    ts = np.array([e[0] for e in ev]); ms = np.array([e[1] for e in ev]); idx = np.clip(np.searchsorted(ts, T, 'right') - 1, 0, len(ms) - 1); tgt = ms[idx].astype(float)
    if '_' in notes[0].get('orn', ''): k = int(0.11 * SR); tgt[:k] -= 1.7 * np.linspace(1, 0, k)[:len(tgt[:k])] ** 1.5
    # плъзгане: двоен еднополюсен, за да тръгва и спира меко
    a = np.exp(-1 / (SR * A['gl'] * 0.5)); base = tgt[0]
    for _ in range(2): tgt = lfilter([1 - a], [1, -a], tgt - base) + base
    vd = np.zeros(n); amp = np.zeros(n)
    for j, q in enumerate(notes):
        i, e = int((q['t'] - t0) * SR), int((q['t'] + q['d'] - t0) * SR); i = max(0, i); L = max(1, e - i); x = np.arange(min(L, n - i)) / SR
        vd[i:i + len(x)] = np.clip((x - A['vd']) / 0.35, 0, 1) * min(1, 0.5 + q['d'] / 2)
        u = x / max(q['d'], 1e-3); sw = 1 + (0.16 * np.sin(np.pi * np.clip(u, 0, 1) ** 0.8) if q['d'] > 0.6 else 0) - 0.12 * u
        amp[i:i + len(x)] = q['v'] * sw
    amp[int(max(0, (notes[-1]['t'] + notes[-1]['d'] - t0)) * SR):] = 0
    s = np.exp(-1 / (SR * 0.018)); vd = lfilter([1 - s], [1, -s], vd)
    rate = A['vr'] * (1 + slow(n, rng, 1.5, 0.05)); ph = 2 * np.pi * np.cumsum(rate) / SR; vib = np.sin(ph + rng.random() * 6) * vd
    env = np.where(amp > 0, 1.0, 0); up = np.exp(-1 / (SR * A['at'] * 0.6)); dn = np.exp(-1 / (SR * A['rel'] * 0.5))
    on = lfilter([1 - up], [1, -up], env); end = int((notes[-1]['t'] + notes[-1]['d'] - t0) * SR); amp2 = np.where(amp > 0, amp, notes[-1]['v'] * 0.88)
    k = np.exp(-1 / (SR * 0.03)); amp2 = lfilter([1 - k], [1, -k], amp2 - amp2[0]) + amp2[0]; g = on * amp2
    if end < n: g[end:] = g[max(0, end - 1)] * np.exp(-np.arange(n - end) / (SR * A['rel'] * 0.45))
    if '!' in notes[-1].get('orn', ''): e0 = max(0, end - int(0.05 * SR)); g[e0:] *= np.exp(-np.arange(n - e0) / (SR * 0.04))
    return tgt + vib * A['vib'] + slow(n, rng, 3, 0.035), g * (1 + vib * A['trem'] * 0.5), T


def sampled(inst, notes, art, rng, bright=0.8):
    """Фраза от проби: всеки тон влиза след атаката на пробата и се прелива с предишния, височината следва общата крива."""
    A = ART[art]; t0 = notes[0]['t'] - 0.01; end = notes[-1]['t'] + notes[-1]['d']; n = int((end - t0 + A['rel'] * 3.5) * SR)
    mc, g, T = curve(notes, art, rng, n, t0); ch = BANK[inst][0][1].shape[1]; out = np.zeros((n, ch)); xf = 0.055 if art in ('sect', 'men', 'voice') else 0.03
    for j, q in enumerate(notes):
        k = nearest(inst, q['m']); root = BANK[inst][k][0]; first = j == 0
        a = 0 if first else max(0, int((q['t'] - t0 - xf / 2) * SR)); b = n if j == len(notes) - 1 else min(n, int((q['t'] + q['d'] - t0 + xf / 2) * SR))
        if b <= a: continue
        r = 2 ** ((mc[a:b] - root) / 12); off = 0 if first else (A['leg'] + 0.12 * rng.random()) * SR; pos = np.cumsum(r) + off + 1
        x = longer(inst, k, float(np.ceil(pos[-1] / SR + 0.2)))
        s = read(x, pos); w = np.ones(b - a); f = min(int(xf * SR), (b - a) // 2)
        if not first: w[:f] = np.sin(np.linspace(0, np.pi / 2, f))
        if j < len(notes) - 1: w[-f:] *= np.cos(np.linspace(0, np.pi / 2, f))
        out[a:b] += s * w[:, None]
    d = np.clip(g / 1.0, 0, 1.2); lo = lp(out, 1500, 1); out = lo + (out - lo) * (bright * (0.45 + 0.65 * d))[:, None]
    return t0, out * g[:, None], mc, g


def level(x, g, k=.82):
    """Изравнява тоновете към кривата на свирене: пробите и резонансите не бива да издават кой тон е по-силен по случайност."""
    n = min(len(x), len(g)); x = x[:n]; g = g[:n]; m = (x ** 2).mean(1); a = np.exp(-1 / (SR * .07)); e = np.sqrt(np.maximum(lfilter([1 - a], [1, -a], lfilter([1 - a], [1, -a], m)[::-1])[::-1], 1e-12)); t = lfilter([1 - a], [1, -a], lfilter([1 - a], [1, -a], g)[::-1])[::-1] * .1
    q = np.clip(np.maximum(t, 2e-4) / np.maximum(e, 1e-5), .02, 5) ** k * (.1 / max(1e-6, np.sqrt(m[g > .3 * g.max()].mean()))) ** (1 - k); return x * q[:, None]


def buzz(mc, rng, harm, det=0.0):
    """Адитивен вълнов глас с хармоници harm(n, f0)."""
    f = mtof(mc + det); ph = 2 * np.pi * (np.cumsum(f) / SR + rng.random()); fm = float(np.median(f)); out = np.zeros(len(mc))
    for k in range(1, min(40, int(9000 / fm)) + 1): out += harm(k) * np.sin(k * ph + k * k * 0.7)
    return out


def singers(notes, rng, women=True, count=5, vowel='a', art=None):
    """Хор: тяло от проби („Aahs“) + отделни певици с открит гърлен глас, всяка със свое вибрато, интонация и миг на влизане."""
    art = art or ('voice' if women else 'men'); body = 'ooh' if vowel == 'u' else 'aah'
    t0, a, mc, g = sampled(body, notes, art, rng, 0.9); n = len(a); out = level(a, g) * .72; syn = np.zeros((n, 2))
    F = {('a', 1): [(850, 90, 1), (1250, 110, .75), (2900, 170, .42), (3700, 250, .22)], ('e', 1): [(640, 80, 1), (1950, 130, .5), (2900, 180, .4), (3800, 250, .2)], ('u', 1): [(400, 70, 1), (900, 100, .35), (2700, 200, .1)],
         ('a', 0): [(620, 80, 1), (1050, 100, .6), (2500, 160, .3), (3100, 200, .16)], ('e', 0): [(480, 70, 1), (1650, 130, .4), (2450, 160, .28)], ('u', 0): [(330, 60, 1), (780, 90, .4), (2300, 200, .1)]}[(vowel, int(women))]
    for c in range(count):
        q = [{**x, 't': x['t'] + (rng.normal(0, .014) if i else abs(rng.normal(0, .02))), 'v': x['v'] * rng.uniform(.85, 1.1)} for i, x in enumerate(notes)]
        for i in range(len(q) - 1): q[i]['d'] = max(.05, q[i + 1]['t'] - q[i]['t'])
        m2, g2, _ = curve(q, art, rng, n, t0); m2 = m2 + rng.normal(0, .07) + slow(n, rng, 9, .02); jit = 1 + slow(n, rng, 30, .06)
        s = buzz(m2, rng, lambda k: 1 / k ** (0.75 if women else 0.9)) * g2 * jit; v = np.zeros(n)
        k = 1 + rng.normal(0, .035)
        for fr, bw, am in F: w = 2 * np.pi * fr * k / SR; r = np.exp(-np.pi * bw / SR); v += am * lfilter([(1 - r) * 2.2], [1, -2 * r * np.cos(w), r * r], s)
        v = hp(v, 160 if women else 80, 1); p = (c / max(1, count - 1) - .5) * 1.3; syn += v[:, None] * np.array([[np.cos((p + 1) * np.pi / 4), np.sin((p + 1) * np.pi / 4)]])
    out = out + level(syn, g) * (.66 if women else .6); return t0, level(peq(shelf(out, 2300, 6 if vowel != 'u' else 2), 3100, 1.2, 2.5) if women else out, g)


@lru_cache(maxsize=8)
def strings_ir(tonic):
    """Подгласящите струни на гъдулката."""
    n = int(1.1 * SR); t = np.arange(n) / SR; o = np.zeros(n); r = np.random.default_rng(5)
    for m in (tonic - 12, tonic - 5, tonic, tonic + 7):
        f = float(mtof(m))
        for k in range(1, 12):
            if f * k < 7000: o += np.sin(2 * np.pi * f * k * (1 + r.normal(0, .0007)) * t + r.random() * 6) * np.exp(-t * (3 + k * .7)) / k ** .7
    return o / np.sqrt((o ** 2).sum())


def play(inst, notes, rng, tonic=62):
    """Една фраза → (начало, стерео). Всеки инструмент е изравнен към еднаква сила при v=1."""
    if inst == 'kaval':
        t0, a, mc, g = sampled('flute', notes, 'kaval', rng, 0.75); b = sampled('recorder', notes, 'kaval', np.random.default_rng(3), 0.7)[1]; n = min(len(a), len(b)); x = a[:n, 0] * .92 + b[:n, 0] * .3
        w = rng.normal(0, 1, n); f = mtof(mc[:n]); br = lp(hp(w, 700, 1), 3000, 1); br *= g[:n] * (1 + .8 * np.sin(2 * np.pi * np.cumsum(f) / SR)); at = np.maximum(0, np.gradient(g[:n]) * SR * .12); x = x + br * .011 + br * np.clip(at, 0, 2.2) * .03
        x = peq(x, 900, .8, 2.5); x = np.tanh(x * 2.2) / 2.2; return t0, level(x[:, None], g[:n])
    if inst == 'kavallow':
        t0, a, mc, g = sampled('bassrec', notes, 'kaval', rng, 0.9); n = len(a); br = lp(hp(rng.normal(0, 1, n), 500, 1), 3500, 1) * g; return t0, level((a[:, 0] * 1.05 + br * .02)[:, None], g)
    if inst == 'gadulka':
        t0, a, mc, g = sampled('violin', notes, 'gadulka', rng, 1.0); x = a[:, 0]; x = peq(peq(peq(x, 480, 1.1, 4), 1150, 1.4, 4.5), 3200, 1.2, -3); x = lp(x, 6500, 1); n = len(x)
        bow = hp(rng.normal(0, 1, n), 2200, 1) * g * (.6 + .4 * np.sin(2 * np.pi * np.cumsum(mtof(mc)) / SR)); x = x + bow * .006; r = fftconvolve(x, strings_ir(tonic))[:n + int(.9 * SR)]; y = np.zeros(len(r)); y[:n] = x * .84; y = level(y[:, None], np.concatenate([g, np.zeros(len(r) - n)]) + 1e-3); return t0, y + (hp(r, 180, 1) * .0035 / max(1e-3, np.sqrt((r ** 2).mean()) / .1 * .035))[:, None] * .5
    if inst == 'fiddle':
        t0, a, mc, g = sampled('violinp', notes, 'gadulka', rng, .9); return t0, level(a, g)
    if inst in ('gaida', 'kaba'):
        k = inst == 'kaba'; t0, a, mc, g = sampled('oboe', notes, inst, rng, 1.15); b = sampled('saxello', notes, inst, np.random.default_rng(4), 1.1)[1]; n = min(len(a), len(b)); g = g[:n]
        s = buzz(mc[:n], rng, (lambda q: (1 if q % 2 else .7) / q ** .5 * np.exp(-(q / 11) ** 2)) if not k else (lambda q: 1 / q ** .8 * np.exp(-(q / 13) ** 2))) * g; s = s / (np.sqrt((s ** 2).mean()) + 1e-9) * .1
        x = a[:n, 0] * .55 + b[:n, 0] * .42 + s * .42; x = peq(peq(x, 620 if k else 1250, 1.2, 4), 1500 if k else 2700, 1.8, 3 if k else 3.5); x = lp(hp(x, 220), 5200 if k else 7200, 1); return t0, level(x[:, None], g)
    if inst == 'women': t0, x = singers(notes, rng, True, 6, 'a'); return t0, x
    if inst == 'womene': t0, x = singers(notes, rng, True, 5, 'e'); return t0, x
    if inst == 'girls': t0, x = singers(notes, rng, True, 3, 'u'); return t0, x
    if inst == 'men': t0, x = singers(notes, rng, False, 6, 'a'); return t0, x
    if inst == 'monks': t0, x = singers(notes, rng, False, 6, 'u'); return t0, x
    if inst in ('violins', 'violas', 'celli', 'cellif', 'bass', 'organ', 'trem', 'glass'): t0, a, _, g = sampled(inst, notes, 'sect', rng, .85 if inst != 'glass' else .6); return t0, level(a, g)
    if inst in ('horn', 'hornf', 'trombone'): t0, a, _, g = sampled(inst, notes, 'brass', rng, .95); return t0, level(a, g)
    if inst == 'bowed': t0, a, _, g = sampled(inst, notes, 'gadulka', rng, .8); return t0, level(lp(a, 4200, 1), g)
    if inst == 'ocarina': t0, a, _, g = sampled(inst, notes, 'kaval', rng, .8); return t0, level(a, g)
    if inst == 'reed':  # ручило
        t0, a, mc, g = sampled('bassoon', notes, 'men', rng, .8); s = buzz(mc, rng, lambda q: (1 if q % 2 else .5) / q ** .85) + buzz(mc, rng, lambda q: (1 if q % 2 else .5) / q ** .85, .035); s = lp(s * g, 1500); s = s / (np.sqrt((s ** 2).mean()) + 1e-9) * .1; x = a[:, 0] * .5 + s * .6; return t0, x[:, None]
    if inst == 'throat':  # гърлено пеене: нисък бордун с плъзгащ се обертон
        A = 'men'; t0 = notes[0]['t']; n = int((notes[-1]['t'] + notes[-1]['d'] - t0 + .9) * SR); mc, g, _ = curve(notes, A, rng, n, t0); s = buzz(mc, rng, lambda q: 1 / q ** .4) * g; f = float(mtof(notes[0]['m'])); o = lp(s, 650) * .9
        k = 9 + np.round(slow(n, rng, .9, 2.2)); k = lp(k, 6, 1); B = 2048; z = np.zeros(2); y = np.zeros(n)
        for i in range(0, n, B):
            w = 2 * np.pi * f * float(np.clip(k[i], 6, 13)) / SR; r = .9945; y[i:i + B], z = lfilter([.02], [1, -2 * r * np.cos(w), r * r], s[i:i + B], zi=z)
        x = o + y * 1.1; return t0, (x / (np.sqrt((x ** 2).mean()) + 1e-9) * .1 * np.clip(notes[0]['v'], 0, 1))[:, None]
    raise KeyError(inst)


# ---------- дърпани и ударени с тон ----------
PL = {'tambura': 1.0, 'harp': .9, 'psalt': .8, 'pizz': 1.1, 'chime': .7, 'tubular': .7, 'spic': .8}
def pluck(inst, m, v, rng, ring=9.0):
    c = [k for k, (r, _) in enumerate(BANK[inst]) if abs(r - m) < 1.6] or [min(range(len(BANK[inst])), key=lambda k: abs(BANK[inst][k][0] - m))]; k = c[int(rng.integers(len(c)))]; r, x = BANK[inst][k]
    rate = 2 ** ((m + rng.normal(0, .025) - r) / 12); n = int(min((len(x) - 4) / rate, (ring + .25) * SR)); y = read(x, np.arange(n) * rate + 1)
    f = min(n, int(.22 * SR)); y[-f:] *= (np.linspace(1, 0, f) ** 2)[:, None]
    if v < .75: y = lp(y, 1400 + 7500 * v, 1)
    return y * v * PL[inst]


KIT = {  # знак → [(група, сила, скорост)]
    'D': [('mal', .85, .94), ('bd', .5, 1)], 'd': [('malp', .5, .97), ('bd', .16, 1.05)], 'B': [('bd', .9, .92), ('timp', .22, 1)], 'O': [('bdf', 1., .9), ('mal', .7, .8), ('timp', .35, 1)],
    't': [('rim', .3, 1.1), ('sn', .26, .95)], 's': [('sn', .15, 1.05), ('stk', .07, 1.3)], 'x': [('stk', .42, 1.1), ('tom', .2, 1)], 'h': [('hand', .42, 1)],
    'f': [('frame', .55, .9)], 'm': [('framem', .32, 1)], 'n': [('frameh', .4, 1)], 'q': [('darD', .5, .9)], 'k': [('darT', .28, 1)], 'i': [('darK', .2, 1)],
    'j': [('tamb', .16, 1)], 'e': [('shake', .12, 1)], 'c': [('cow', .1, 1)], 'G': [('gong', .5, 1)], 'Y': [('cym', .3, 1)], 'N': [('nep', .3, 1)], 'T': [('timp', .6, 1)],
}
def hit(ch, v, rng):
    L = []
    for g, a, r in KIT[ch]:
        P = BANK['P'][g]; x = P[int(rng.integers(len(P)))]; r = r * (1 + rng.normal(0, .012)); n = int((len(x) - 4) / r); y = read(x, np.arange(n) * r + 1) * a * v
        if v < .8 and ch not in 'GYN': y = lp(y, 900 + 11000 * v ** 1.5, 1)
        L.append(y)
    out = np.zeros((max(map(len, L)), 2))
    for y in L: out[:len(y)] += y
    return out


# ---------- стая ----------
@lru_cache(maxsize=4)
def room(kind):
    rt, pre, bright, early, size = {'field': (1.5, .018, 5200, .30, 1.), 'hall': (2.4, .024, 5200, .30, 1.3), 'church': (3.4, .034, 4300, .22, 1.8), 'cave': (4.2, .045, 3000, .34, 2.4), 'tavern': (.85, .008, 4200, .5, .6), 'glade': (2.9, .03, 6500, .16, 1.6)}[kind]
    r = np.random.default_rng(681); n = int(rt * 1.25 * SR); t = np.arange(n) / SR; ir = np.zeros((n, 2)); bands = [(80, 300, 1.05), (300, 1000, 1.), (1000, 3000, .82), (3000, 8000, .5), (8000, 14000, .28)]
    for lo, hi_, k in bands:
        w = sosfilt(butter(2, (lo, hi_), 'band', fs=SR, output='sos'), r.normal(0, 1, (n, 2)), axis=0); ir += w * np.exp(-6.9 * t / (rt * k))[:, None] * (1 if lo < bright else .35)
    ir *= np.minimum(1, t / (.03 * size))[:, None]; ir /= np.sqrt((ir ** 2).sum(0))
    e = np.zeros((n, 2))
    for i in range(14): d = int((pre + .011 * size * (i + r.random())) * SR); e[d, i % 2] += (1 if r.random() > .5 else -1) * .8 ** i; e[min(n - 1, d + 23), 1 - i % 2] += .5 * .8 ** i
    e = lp(e, 6000, 1); e /= np.sqrt((e ** 2).sum(0)); p = int(pre * SR); ir = np.vstack([np.zeros((p, 2)), ir])[:n]; return ir * (1 - early) + e * early


# ---------- мастеринг ----------
def loudness(x):
    """Интегрална сила по BS.1770 (LUFS)."""
    y = shelf(x, 1682, 4.0); y = hp(y, 38, 2); w = int(.4 * SR); s = int(.1 * SR); c = np.vstack([[0, 0], np.cumsum(y ** 2, 0)]); k = np.arange(0, len(y) - w, s); p = ((c[k + w] - c[k]) / w).sum(1) + 1e-12; L = -.691 + 10 * np.log10(p); a = p[L > -70]; r = -.691 + 10 * np.log10(a.mean()) - 10; return -.691 + 10 * np.log10(a[(-.691 + 10 * np.log10(a)) > r].mean())


def limiter(x, ceil=.80):
    """Предвиждащ ограничител; следи и междусемпловите върхове."""
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    pk = np.abs(resample_poly(x, 4, 1, axis=0)); pk = pk[:len(x) * 4].reshape(-1, 4, 2).max((1, 2)); g = np.minimum(1, ceil / np.maximum(pk, 1e-9)); w = int(.006 * SR); g = minimum_filter1d(g, 2 * w + 1); g = np.minimum(g, minimum_filter1d(g, int(.05 * SR))); g = uniform_filter1d(g, 2 * w + 1); return x * g[:, None]


def master(x, lufs=-18.0):
    x = hp(x, 36, 3); x = x - lp(x - x.mean(1, keepdims=True), 140, 1)  # ниското е в средата
    x = peq(peq(x, 260, .8, -1.6), 3400, .9, 1.0); x = shelf(x, 9000, 1.5); x *= 10 ** ((lufs - loudness(x)) / 20)
    e = np.sqrt(np.maximum(lp((x ** 2).mean(1), 6, 1), 1e-9)); th = 10 ** ((lufs + 3) / 20); g = np.minimum(1, (th / e) ** .38); x = x * g[:, None]  # мек общ компресор 1.6:1
    e = np.sqrt(np.maximum(lp((x ** 2).mean(1), .5, 1), 1e-9)); lo = 10 ** ((lufs - 4) / 20); g = np.clip(lo / e, 1, 4) ** .55; k = int(3 * SR); g[-k:] = np.minimum(g[-k:], g[-k]); x = x * g[:, None]  # тихите части се чуват и под вятъра и птиците
    for _ in range(3): x *= 10 ** ((lufs - loudness(x)) / 20); x = limiter(x)
    return x
