"""Оркестърът: свирене, каквото го правят хора в зала. Надгражда engine.py и служи за темите, писани глас по глас (glavna.py).

- Слоеве: всяка група преминава от тиха към силна проба (друг цвят, не само друга сила). Динамиката е крива cc(t), 0..1, около 26 dB.
- Пултове: всяка група е от няколко пулта. Всеки взима друга съседна проба, влиза с до 25 мс разлика, има свой строй и свое място.
- Легато: тоновете се застъпват и плъзгат; повторен тон се сменя с друга проба (кръгово редуване). Акцентът идва от истинско spiccato/staccato.
- Зала: всеки има място (ляво/дясно, метри навътре). Ранните отражения се смятат за мястото му, краят е общ за всички.
"""
import pickle, re
import numpy as np
from scipy.signal import fftconvolve
import engine as E
from engine import SR, curve, read, lp, hp, peq, shelf

X = {}
def load(orch, legacy):
    X.update(pickle.load(open(orch, 'rb'))); B = pickle.load(open(legacy, 'rb')); f = lambda x: x.astype(np.float32) / 32767 if x.dtype == np.int16 else x
    for k, v in B.items():
        if k == 'P': E.BANK['P'] = {a: [f(x) for x in b] for a, b in v.items()}; continue
        held = k not in ('spic', 'tambura', 'harp', 'psalt', 'pizz', 'chime', 'tubular'); L = []
        for m, x in v:
            x = f(x)
            if held: b = x[int(.3 * SR):]; x = x / (np.sqrt((b ** 2).mean()) + 1e-9) * .1
            L.append((m, x))
        E.BANK[k] = L

# група: (банка, пултове, октави, ляво/дясно -1..1, метри навътре, ширина, сила dB, маниер)
STAGE = {
    'vln1': ('vln', 4, -.62, 3.5, .34, 0, 'sect'), 'vln2': ('vln', 3, -.25, 5, .30, -1.5, 'sect'), 'vla': ('vla', 3, .18, 5.5, .28, -1, 'sect'), 'vc': ('vc', 3, .55, 4, .30, 0, 'sect'), 'cb': ('cb', 2, .74, 6.5, .16, 0, 'sect'),
    'fl': ('fl', 1, -.12, 8, 0, -4, 'kaval'), 'ob': ('ob', 1, .10, 8, 0, -5, 'kaval'), 'cl': ('cl', 1, -.18, 9, 0, -5, 'kaval'), 'bn': ('bn', 1, .22, 9, 0, -5, 'brass'),
    'hn': ('hn', 4, -.40, 12, .26, -1, 'brass'), 'tpt': ('tpt', 2, .20, 13, .14, -4, 'brass'), 'tbn': ('tbn', 3, .46, 13, .20, -3, 'brass'), 'tba': ('tba', 1, .60, 13, 0, -4, 'brass'),
    'vlntr': ('vlntrem', 2, -.45, 5, .4, -3, 'sect'), 'vlatr': ('vlatrem', 2, .15, 5.5, .3, -3, 'sect'), 'vctr': ('vctrem', 2, .5, 5, .3, -3, 'sect'),
    # поединично
    'kaval': (None, 1, .04, 2.2, 0, 1, ''), 'kavallow': (None, 1, .04, 2.2, 0, 1, ''), 'gadulka': (None, 1, -.16, 2.6, 0, 0, ''), 'gaida': (None, 1, .20, 4, 0, -2, ''), 'ocarina': (None, 1, .08, 3, 0, -2, ''),
    'women': (None, 1, -.10, 14, 0, 2, ''), 'womene': (None, 1, -.10, 14, 0, 2, ''), 'girls': (None, 1, -.1, 13, 0, 0, ''), 'men': (None, 1, .2, 15, 0, 1, ''), 'monks': (None, 1, .2, 15, 0, 0, ''), 'reed': (None, 1, .2, 5, 0, -6, ''),
    'harp': (None, 1, -.70, 6, 0, -1, ''), 'tamb': (None, 1, .34, 3.5, 0, -3, ''), 'glock': (None, 1, -.30, 10, 0, -9, ''), 'pizz': (None, 1, .3, 5, 0, -2, ''), 'spic': (None, 1, .2, 5, 0, -2, ''),
    'timp': (None, 1, .05, 13, 0, 0, ''), 'drums': (None, 1, 0, 11, 0, 0, ''), 'cym': (None, 1, -.15, 13, 0, -3, ''), 'fx': (None, 1, .12, 1.8, 0, 0, ''),
}
AMP = lambda c: 10 ** ((np.clip(c, 0, 1.1) - 1) * 26 / 20)
cvt = {}
def smp(kind, name, layer, k):
    q = (kind, name, layer, k)
    if q not in cvt: m, x = X[kind][name][layer][k]; cvt[q] = (m, x.astype(np.float32) / (65534 if kind == 'S' else 32767))
    return cvt[q]


@E.lru_cache(maxsize=60)
def longer(name, layer, k, sec):
    x = smp('S', name, layer, k)[1]; need = int(sec * SR); n = len(x) - 2100
    if n >= need: return x
    a, b = int(n * .35), int(n * .92); f = min(int(.6 * SR), (b - a) // 3); up = np.sqrt(np.linspace(0, 1, f))[:, None]; out = [x[:b].copy()]; have = b
    while have < need: out[-1][-f:] = out[-1][-f:] * up[::-1] + x[a:a + f] * up; out.append(x[a + f:b].copy()); have += b - a - f
    return np.concatenate(out)


def bowed(sec, notes, cc, rng):
    """Една фраза от група: notes [{t,d,m,v,orn,acc}], cc(t) → динамика. Връща (начало, стерео)."""
    bank, desks, pan, depth, width, _, art = STAGE[sec]; A = E.ART[art]; NL = len(X['S'][bank]); t0 = notes[0]['t'] - .06; end = notes[-1]['t'] + notes[-1]['d']; n = int((end - t0 + A['rel'] * 4) * SR); out = np.zeros((n, 2)); T = np.arange(n) / SR + t0
    dyn = np.interp(T, *cc) if isinstance(cc, tuple) else np.full(n, cc); pos = np.clip(dyn, 0, 1) * (NL - 1) if NL > 1 else dyn * 0
    for dk in range(desks):
        lag = rng.uniform(-.008, .016); cents = rng.normal(0, .055 if desks > 1 else .02); p = pan + (dk / max(1, desks - 1) - .5) * 2 * width if desks > 1 else pan; q = [{**x, 't': x['t'] + lag + rng.normal(0, .009 if i else .006)} for i, x in enumerate(notes)]
        for i in range(len(q) - 1): q[i]['d'] = max(.05, q[i + 1]['t'] - q[i]['t'])
        mc, g, _ = curve(q, art, rng, n, t0); mc = mc + cents; y = np.zeros((n, 2)); last = None
        for j, z in enumerate(q):
            xf = .10 if art == 'sect' else .05; a = max(0, int((z['t'] - t0 - (xf * .6 if j else .02)) * SR)); b = n if j == len(q) - 1 else min(n, int((z['t'] + z['d'] - t0 + xf * .5) * SR))
            if b <= a: continue
            for l in range(NL):
                w = np.clip(1 - np.abs(pos[a:b] - l), 0, 1)
                if w.max() < .02: continue
                L = X['S'][bank][l]; order = sorted(range(len(L)), key=lambda k: abs(L[k][0] - z['m'])); near = [k for k in order[:3] if abs(L[k][0] - z['m']) < 5] or order[:1]; k = near[(dk + j * (z['m'] == last)) % len(near)] if desks > 1 or z['m'] == last else near[0]
                root = L[k][0]; r = 2 ** ((mc[a:b] - root) / 12); off = 0 if j == 0 else (A['leg'] + rng.uniform(.05, .5)) * SR; ps = np.cumsum(r) + off + 1; s = read(longer(bank, l, k, float(np.ceil(ps[-1] / SR + .2))), ps); e = np.sin(w * np.pi / 2)
                f = min(int(xf * SR), (b - a) // 2)
                if j: e[:f] *= np.sin(np.linspace(0, np.pi / 2, f))
                if j < len(q) - 1: e[-f:] *= np.cos(np.linspace(0, np.pi / 2, f))
                y[a:b] += s * e[:, None]
            last = z['m']
        y *= g[:, None]; th = (np.clip(p, -1, 1) + 1) * np.pi / 4; c, s = np.cos(th) * 1.41, np.sin(th) * 1.41
        mono = y.mean(1); side = (y[:, 0] - y[:, 1]) * .5; out += np.stack([mono * c + side * .5, mono * s - side * .5], 1) / np.sqrt(desks)
    out *= AMP(dyn)[:, None]
    for z in notes:  # акцентът: истинска къса проба отгоре
        if z.get('acc') and bank in X['H']: i = int((z['t'] - t0) * SR); c = float(np.interp(z['t'], *cc)) if isinstance(cc, tuple) else cc; s = short(sec, z['m'], c, rng) * (.55 * z['acc']); e = min(n, i + len(s)); out[max(0, i):e] += s[:e - max(0, i)]
    return t0, out


rr = {}
def short(sec, m, c, rng, name=None, sec_len=None):
    """Къс или дърпан тон: слой по силата, редуване на пробите, всички пултове наведнъж."""
    bank, desks, pan, _, width, _, _ = STAGE[sec]; name = name or bank; L = X['H'][name]; NL = len(L); p = np.clip(c + rng.normal(0, .03), 0, 1) * NL; l = min(NL - 1, int(p)); P = [k for k in range(len(L[l])) if 24 < L[l][k][0] < 112]; best = min(abs(L[l][k][0] - m) for k in P); ks = [k for k in P if abs(L[l][k][0] - m) < best + 1.2]
    outs = []; nd = min(2, desks)
    for d in range(nd):
        i = rr[(name, l)] = rr.get((name, l), -1) + 1; root, x = smp('H', name, l, ks[i % len(ks)]); r = 2 ** ((m + rng.normal(0, .03) - root) / 12); n = int((len(x) - 4) / r); n = min(n, int(sec_len * SR)) if sec_len else n; y = read(x, np.arange(n) * r + 1)
        if y.shape[1] == 1: y = np.repeat(y, 2, 1)
        f = min(n, int(.12 * SR)); y[-f:] *= np.linspace(1, 0, f)[:, None] ** 2; th = (np.clip(pan + (d - .5 * (nd - 1)) * width * 1.4, -1, 1) + 1) * np.pi / 4; o = np.zeros((n + int(.012 * SR), 2)); i0 = int(abs(rng.normal(0, .004)) * SR); o[i0:i0 + n] = y[:len(o) - i0] * [np.cos(th) * 1.41, np.sin(th) * 1.41]; outs.append(o)
    o = np.zeros((max(map(len, outs)), 2))
    for y in outs: o[:len(y)] += y / nd ** .5
    return o * AMP(c) * .5


def strike(name, c, rng, rate=1.):
    L = X['D'][name]; l = min(len(L) - 1, int(np.clip(c, 0, .999) * len(L))); i = rr[(name, l)] = rr.get((name, l), int(rng.integers(9))) + 1; x = L[l][i % len(L[l])].astype(np.float32) / 32767; r = rate * (1 + rng.normal(0, .012)); return read(x, np.arange(int((len(x) - 4) / r)) * r + 1) * AMP(c) * .7


# ---------- зала ----------
@E.lru_cache(maxsize=2)
def tail(rt=2.5):
    r = np.random.default_rng(1396); n = int(rt * 1.3 * SR); t = np.arange(n) / SR; ir = np.zeros((n, 2))
    for lo, hi, k in [(70, 250, 1.12), (250, 800, 1.05), (800, 2500, .92), (2500, 6000, .62), (6000, 13000, .34)]:
        w = E.sosfilt(E.butter(2, (lo, hi), 'band', fs=SR, output='sos'), r.normal(0, 1, (n, 2)), axis=0); ir += w * np.exp(-6.9 * t / (rt * k))[:, None] * (1 if lo < 2500 else .55)
    ir *= np.minimum(1, t / .07)[:, None] ** 1.5; ir[:, :] /= np.sqrt((ir ** 2).sum(0)); return ir


def early(pan, depth):
    """Отраженията на това място в зала 24 x 36 x 13 м (огледални източници), две уши на 60 см."""
    W, Lh, H = 24., 36., 13.; sx = W / 2 + pan * (3 + depth * .55); sy = 9 + depth; sz = 1.6; n = int(.14 * SR); o = np.zeros((n, 2)); d0 = np.hypot(sx - W / 2, sy - 9 + .01) + 1
    for ix in range(-2, 3):
        for iy in range(-1, 2):
            for iz in range(0, 2):
                k = abs(ix) + abs(iy) + iz
                if not k or k > 3: continue
                x = ix * W + (sx if ix % 2 == 0 else W - sx); y = iy * Lh + (sy if iy % 2 == 0 else Lh - sy); z = sz if not iz else 2 * H - sz
                for c, e in enumerate((-.3, .3)):
                    d = np.sqrt((x - W / 2 - e) ** 2 + (y - 9) ** 2 + (z - 3) ** 2); i = int((d - d0 * .8) / 343 * SR); side = .5 + .5 * np.clip((x - W / 2) / d * (1 if c else -1), -1, 1)
                    if 0 < i < n: o[i, c] += .72 ** k * 8 / d * (.45 + .9 * side) * (1 if (ix + iy) % 2 else -1)
    return lp(o, 4800, 1)


class Hall:
    def __init__(self, sec, rt=2.5): self.n = int(sec * SR); self.bus = {}; self.rt = rt; self.log = []
    def put(self, who, t, x, g=1.):
        B = self.bus.setdefault(who, np.zeros((self.n, 2), np.float32)); i = int(t * SR); a = max(0, -i); i = max(0, i); x = x[a:a + self.n - i]
        if x.shape[1] == 1: th = (STAGE[who][2] + 1) * np.pi / 4; x = x * np.array([[np.cos(th), np.sin(th)]]) * 1.41
        B[i:i + len(x)] += (x * g).astype(np.float32)
    def mix(self, wet=1., gains={}):
        dry = np.zeros((self.n, 2)); send = np.zeros((self.n, 2)); self.levels = {}
        for k, x in self.bus.items():
            _, _, pan, dep, _, db, _ = STAGE[k]; x = x * 10 ** ((db + gains.get(k, 0)) / 20)
            if dep > 6: x = shelf(x, 5200, -(dep - 6) * .32)  # въздухът взима високото
            near = 1 / (1 + dep * .055); er = np.stack([fftconvolve(x.mean(1), early(pan, dep)[:, c])[:self.n] for c in (0, 1)], 1); pre = int(max(0, 26 - dep * 1.2) / 1000 * SR)
            dry += x * near + er * (.16 + .018 * dep); send[pre:] += x[:self.n - pre] * (.10 + .012 * dep); self.levels[k] = 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)
        ir = tail(self.rt); send = hp(send, 120, 1); w = np.stack([fftconvolve(send[:, c] * .8 + send[:, 1 - c] * .2, ir[:, c])[:self.n] for c in (0, 1)], 1); return dry + w * wet * 1.5


def master(x, lufs=-18., ceil=.84):
    """Само лепило: ниското в средата, лек компресор 1,5:1, ограничител. Дъгата остава."""
    x = hp(x, 30, 2); x = x - lp(x - x.mean(1, keepdims=True), 110, 1); x = peq(peq(x, 300, .8, -1.8), 2900, .8, .8); x = shelf(x, 8500, 2.5); x *= 10 ** ((lufs - E.loudness(x)) / 20)
    e = np.sqrt(np.maximum(lp((x ** 2).mean(1), 5, 1), 1e-9)); th = 10 ** ((lufs + 1) / 20); x = x * (np.minimum(1, (th / e) ** .33))[:, None]
    for _ in range(3): x *= 10 ** ((lufs - E.loudness(x)) / 20); x = E.limiter(x, ceil)
    return x


# ---------- партитура ----------
class Score:
    """Тактове с неравни дялове, темпо по тактове, гласове по степени на лада. bars: [сек за осмина] за всеки такт."""
    def __init__(self, groups, bars, scale, root, tail_sec=5., rt=2.5, seed=681):
        self.g = groups; self.N = sum(groups); self.sc = scale; self.root = root; self.rng = np.random.default_rng(seed); self.bt = np.concatenate([[0], np.cumsum(np.array(bars) * self.N)]) + .25; self.H = Hall(self.bt[-1] + tail_sec, rt); self.gs = [sum(groups[:i]) for i in range(len(groups))]
    def at(self, b, i=0.): b = b + i / self.N; k = min(len(self.bt) - 2, int(b)); return float(self.bt[k] + (self.bt[k + 1] - self.bt[k]) * (b - k))
    def deg(self, d, a=0): n = len(self.sc); return self.root + 12 * (d // n) + self.sc[d % n] + a
    def cc(self, pts): return (np.array([self.at(b) for b, _ in pts]), np.array([v for _, v in pts], float)) if isinstance(pts, (list, tuple)) else pts
    def notes(self, text, b0, octv=0, shift=0):
        out = []
        for b, bar in enumerate(text.split('|')):
            T = bar.split(); assert len(T) == self.N, f'такт {b}: {bar}'
            for i, tk in enumerate(T):
                sub = tk.split(',')
                for j, s in enumerate(sub):
                    p = b * self.N + i + j / len(sub); e = p + 1 / len(sub)
                    if s in ('-', '-;'):
                        out[-1]['e'] = e; out[-1]['orn'] += s[1:]; continue
                    if s == '.': out.append(None); continue
                    q = re.match(r'(-?\d+)([#b]?)(.*)$', s); d = int(q[1]) + shift; a = {'#': 1, 'b': -1, '': 0}[q[2]]; out.append(dict(p=p, e=e, m=self.deg(d, a) + octv, up=self.deg(d + 1) + octv, dn=self.deg(d - 1) + octv, orn=q[3], i=i))
        for q in out:
            if q: q['t'] = self.at(b0, q['p']); q['d'] = self.at(b0, q['e']) - q['t']
        return out
    def line(self, who, text, b0, cc=.6, octv=0, shift=0, g=1., breath=2, acc=0., orn=True):
        """Мелодия. Фразата се къса на пауза, на „;“ и на дълъг тон през breath такта: там се поема дъх."""
        cc = self.cc(cc); L = self.notes(text, b0, octv, shift); segs = [[]]; bars0 = 0; rng = self.rng; solo = STAGE[who][0] is None
        for q in L:
            if q is None: segs.append([]); continue
            c = float(np.interp(q['t'], *cc)) if isinstance(cc, tuple) else cc; strong = .06 if q['i'] == 0 else .03 if q['i'] in self.gs else 0; n = dict(t=q['t'] + (rng.normal(0, .010) if solo else 0), d=q['d'], m=q['m'], up=q['up'], dn=q['dn'], orn=q['orn'].strip(';>') if orn else '', v=1 + strong + rng.normal(0, .02), acc=(acc if q['i'] in self.gs else 0) or (.9 if '>' in q['orn'] else 0)); segs[-1].append(n)
            self.H.log.append((q['t'], q['d'], q['m'], who)); brk = ';' in q['orn'] or q['e'] - q['p'] >= 3 and q['e'] % self.N == 0 and int(q['e'] / self.N) - bars0 >= breath
            if brk: n['d'] -= min(.22, n['d'] * .22); segs.append([]); bars0 = int(q['e'] / self.N)
        for s in filter(None, segs):
            for a, c in zip(s, s[1:]): a['d'] = max(.05, c['t'] - a['t'])
            if solo:
                t0, x = E.play(who, [{**n, 'v': n['v'] * .9} for n in s], rng, 62); T = t0 + np.arange(len(x)) / SR; d = np.interp(T, *cc) if isinstance(cc, tuple) else np.full(len(x), cc); self.H.put(who, t0, x * AMP(.35 + .65 * d)[:, None], g)
            else: t0, x = bowed(who, s, cc, rng); self.H.put(who, t0, x, g)
    def harmony(self, voices, chords, b0, cc=.5, g=1., rhythm=None, acc=0., avoid=()):
        """Акорди с най-малко движение. voices: [(група, най-ниско, най-високо)] отдолу нагоре; първият държи баса, ако е с '='."""
        prev = [None] * len(voices); lines = [[] for _ in voices]; rhythm = rhythm or [(0, self.N)]
        for k, tok in enumerate(chords.split()):
            parts = tok.split('/'); S = self.N / len(parts)
            for h, c in enumerate(parts):
                d = int(c); tones = [self.deg(d + x) % 12 for x in (0, 2, 4)]; used = []
                t, e = self.at(b0 + k, h * S), self.at(b0 + k, (h + 1) * S); mel = [m for q0, d0, m, w in self.H.log if w in avoid and min(e, q0 + d0) - max(t, q0) > .45 * (e - t)]
                for v, (who, lo, hi) in enumerate(voices):
                    root = who.endswith('='); C = [m for m in range(lo, hi + 1) if m % 12 in (tones[:1] if root else tones)]; C = [m for m in C if not any((m - x) % 12 in (1, 11) for x in mel)] or C
                    m = min(C, key=lambda m: (abs(m - prev[v]) if prev[v] else abs(m - (lo + hi) / 2) * .5) + 5 * (m in used) + 2.5 * (m % 12 in [u % 12 for u in used]) + (3 if used and not root and m <= used[-1] else 0)); used.append(m); prev[v] = m
                    for a, z in (rhythm if len(parts) == 1 else [(h * S, (h + 1) * S)]): lines[v].append((b0 + k, a, z, m))
        cc = self.cc(cc)
        for (who, _, _), L in zip(voices, lines):
            who = who.rstrip('='); seg = []; dur = 0
            def flush():
                if seg:
                    seg[-1]['d'] -= .10
                    if STAGE[who][0] is None: t0, x = E.play(who, [{**n, 'v': .8} for n in seg], self.rng, 62); d = np.interp(t0 + np.arange(len(x)) / SR, *cc) if isinstance(cc, tuple) else np.full(len(x), cc); self.H.put(who, t0, x * AMP(.35 + .65 * d)[:, None], g)
                    else: t0, x = bowed(who, seg, cc, self.rng); self.H.put(who, t0, x, g)
            for b, a, z, m in L:
                t, e = self.at(b, a), self.at(b, z); self.H.log.append((t, e - t, m, 'h:' + who))
                if seg and seg[-1]['m'] == m and rhythm == [(0, self.N)] and e - seg[-1]['t'] < 6: seg[-1]['d'] = e - seg[-1]['t']; continue
                if seg and (dur > 7.5 or t - (seg[-1]['t'] + seg[-1]['d']) > .05): flush(); seg = []; dur = 0
                seg.append(dict(t=t, d=e - t, m=m, up=m + 2, dn=m - 2, orn='', v=1, acc=acc)); dur += e - t
            flush()
    def motor(self, who, pat, chords, b0, cc=.5, base=43, g=1., name=None, ring=None):
        """Движение с къси или дърпани тонове: цифрата е стъпало на акорда, главното време е по-силно."""
        cyc = [p.split() for p in pat.split('/')]; cc = self.cc(cc)
        for k, tok in enumerate(chords.split()):
            d = int(tok.split('/')[0]); T = [self.deg(d + x) % 12 for x in (0, 2, 4)]; r = base + (T[0] - base) % 12; lad = [m for m in range(r, r + 40) if m % 12 in T]
            for i, c in enumerate(cyc[k % len(cyc)]):
                if c == '.': continue
                t = self.at(b0 + k, i) + self.rng.normal(0, .006); v = float(np.interp(t, *cc)) if isinstance(cc, tuple) else cc; self.H.put(who, t, short(who, lad[int(c)], v * (1 if i in self.gs else .84) + self.rng.normal(0, .02), self.rng, name, ring), g)
    def pluck(self, who, name, text, b0, c=.5, octv=0, shift=0, g=1., roll=0):
        for q in filter(None, self.notes(text, b0, octv, shift)): self.H.put(who, q['t'] + self.rng.normal(0, .006), short(who, q['m'], c, self.rng, name), g); self.H.log.append((q['t'], q['d'], q['m'], who))
    def drums(self, pat, b0, nb, cc=.5, g=1., who='drums'):
        KEY = {'D': [('taiko', 1, .92), ('bd', .7, 1)], 'O': [('taiko', 1.1, .8), ('bd', 1.1, .95), ('tenor', .6, .9)], 'd': [('taiko', .6, 1)], 'h': [('hand', .7, 1)], 's': [('stick', .55, 1.05)], 'x': [('tenor', .7, 1), ('stick', .35, 1)], 'f': [('frame', .8, .95)], 'm': [('framem', .5, 1)], 'B': [('bd', 1.1, 1)]}; cyc = [p.split() for p in pat.split('/')]; cc = self.cc(cc)
        for k in range(nb):
            for i, tk in enumerate(cyc[k % len(cyc)]):
                sub = tk.split(',')
                for j, s in enumerate(sub):
                    for ch in s.replace('.', ''):
                        t = self.at(b0 + k, i + j / len(sub)); v = (float(np.interp(t, *cc)) if isinstance(cc, tuple) else cc) * (1 if i in self.gs else .86) + self.rng.normal(0, .03)
                        for n, a, r in KEY[ch]: self.H.put(who, t + self.rng.normal(0, .005), strike(n, v, self.rng, r), a * g)
    def hit(self, name, b, i=0, c=.8, g=1., who='cym', back=0.): self.H.put(who, self.at(b, i) - back, strike(name, c, self.rng), g)
    def timp(self, b, i, m, c=.7, g=1.): self.H.put('timp', self.at(b, i), short('timp', m, c, self.rng, 'timp'), g)
    def timproll(self, b, e, m, c0, c1, g=1.):
        t, z = self.at(b), self.at(e); n = int((z - t + .3) * SR); L = X['H']['timproll'][1]; root, x = min(L, key=lambda q: abs(q[0] - m)); x = x.astype(np.float32) / 32767; r = 2 ** ((m - root) / 12); L0 = len(x); f = int(.5 * SR); lo, hi = int(.6 * SR), min(L0 - 3000, int(5 * SR)); y = np.zeros((n, 2)); p = 0; first = True
        while p < n:
            s = read(x, np.arange(int((hi - (0 if first else lo)) / r)) * r + (1 if first else lo)); w = np.ones(len(s)); w[-f:] = np.cos(np.linspace(0, np.pi / 2, f)); w[:f] *= 1 if first else np.sin(np.linspace(0, np.pi / 2, f)); k = min(len(s), n - p); y[p:p + k] += (s * w[:, None])[:k]; p += len(s) - f; first = False
        e = AMP(np.interp(np.arange(n), [0, n - .3 * SR, n], [c0, c1, c1 - .5])) * np.minimum(1, np.arange(n)[::-1] / (.25 * SR)); self.H.put('timp', t, y * e[:, None] * .8, g)
