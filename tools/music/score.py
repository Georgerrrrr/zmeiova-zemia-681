"""Партитура → звук. Нотният запис е по степени на лада върху неравноделната решетка (виж themes.py)."""
import itertools, re, zlib
import numpy as np
import engine as E
from engine import SR

SCALES = {
    'dorian': [0, 2, 3, 5, 7, 9, 10], 'minor': [0, 2, 3, 5, 7, 8, 10], 'hijaz': [0, 1, 4, 5, 7, 8, 10], 'hijaz6': [0, 1, 4, 5, 7, 9, 10], 'phryg': [0, 1, 3, 5, 7, 8, 10],
    'mixo': [0, 2, 4, 5, 7, 9, 10], 'major': [0, 2, 4, 5, 7, 9, 11], 'lydian': [0, 2, 4, 6, 7, 9, 11], 'karc': [0, 2, 3, 6, 7, 8, 10], 'penta': [0, 3, 5, 7, 10],
}
# инструмент: (сила, панорама, дял към стаята)
MIX = {
    'kaval': (1.1, .10, .34), 'kavallow': (1.05, .05, .4), 'gadulka': (1.0, -.20, .26), 'fiddle': (.95, .3, .3), 'gaida': (.8, .12, .26), 'kaba': (.78, 0, .34), 'women': (.9, 0, .42), 'womene': (.8, 0, .4), 'girls': (.7, 0, .5),
    'men': (.72, 0, .42), 'monks': (.62, 0, .5), 'violins': (.36, .28, .4), 'violas': (.38, -.3, .38), 'celli': (.44, .2, .34), 'cellif': (.62, .1, .3), 'bass': (.5, 0, .2), 'organ': (.3, 0, .35), 'trem': (.4, .1, .35), 'glass': (.3, 0, .5),
    'horn': (.72, -.25, .45), 'hornf': (.7, -.2, .42), 'trombone': (.55, .3, .4), 'bowed': (.6, .2, .4), 'ocarina': (.7, .1, .45), 'reed': (.26, .1, .25), 'throat': (.34, 0, .35),
    'tambura': (.50, .30, .16), 'harp': (.52, -.28, .34), 'psalt': (.34, .4, .36), 'pizz': (.52, 0, .12), 'chime': (.3, .3, .5), 'tubular': (.4, -.2, .6), 'spic': (.5, -.1, .24), 'perc': (.62, 0, .16),
}
BLOWN = {'kaval', 'kavallow', 'ocarina', 'women', 'womene', 'girls', 'men', 'monks', 'horn', 'hornf', 'trombone'}
PAD = {  # състав: (инструмент, най-ниско, най-високо, гласове)
    'str': [('violins', 62, 79, 2), ('violas', 55, 69, 1), ('celli', 43, 57, 1)], 'low': [('violas', 53, 65, 1), ('celli', 40, 55, 1)], 'high': [('violins', 67, 86, 2)], 'women': [('women', 60, 76, 3)], 'girls': [('girls', 64, 80, 2)],
    'men': [('men', 45, 60, 2)], 'monks': [('monks', 43, 57, 2)], 'organ': [('organ', 52, 72, 3)], 'horns': [('horn', 45, 60, 2)], 'brass': [('hornf', 48, 60, 2), ('trombone', 41, 53, 1)], 'glass': [('glass', 69, 86, 2)], 'trem': [('trem', 43, 58, 2)],
}


class Piece:
    def __init__(self, name, p, m, scale, root, secs, ph, perc=None, room='field', free=0., rit=1.22, tail=None, rate=1., orn=.22, wet=1.):
        self.__dict__.update(locals()); self.sc = SCALES[scale]; self.N = sum(m); self.rng = np.random.default_rng(zlib.crc32(name.encode()))
        self.gs = [sum(m[:i]) for i in range(len(m))]; self.log = []; self.buses = {}

    def deg(self, d, acc=0): n = len(self.sc); return self.root + 12 * (d // n) + self.sc[d % n] + acc

    # ---- време ----
    def times(self):
        L = []; b = 0; tot = sum(len(s['ch'].split()) for s in self.secs); u = self.rng.random() * 6
        for si, s in enumerate(self.secs):
            n = len(s['ch'].split())
            for k in range(n):
                f = s.get('tempo', 1.) ** -1 * (1 + .012 * np.sin(b * .7 + u))
                if self.free: f *= 1 + self.free * (.13 * np.sin(b * 1.9 + u) + (.22 if k % 4 == 3 else 0))
                elif k == n - 1 and s.get('breath'): f *= 1.07
                if b >= tot - 2: f *= self.rit ** (.45 if b == tot - 2 else 1)
                L.append(self.p * self.N * f); b += 1
        self.bt = np.concatenate([[0], np.cumsum(L)]) + .12
    def at(self, b, i=0.): b = b + int(i // self.N); i = i % self.N; return self.bt[-1] + (b - len(self.bt) + 1) * self.p * self.N if b >= len(self.bt) - 1 else self.bt[b] + (self.bt[b + 1] - self.bt[b]) * i / self.N

    # ---- мелодия ----
    def parse(self, text, b0):
        out = []; bars = [x.split() for x in text.split('|')]
        for b, bar in enumerate(bars):
            assert len(bar) == self.N, f'{self.name}: такт {b} има {len(bar)} вместо {self.N}: {" ".join(bar)}'
            for i, tk in enumerate(bar):
                sub = tk.split(','); k = len(sub)
                for j, s in enumerate(sub):
                    pos = b * self.N + i + j / k; end = pos + 1 / k
                    if s == '-':
                        if out and not out[-1].get('rest'): out[-1]['e'] = end
                        continue
                    if s == '.': out.append({'rest': 1}); continue
                    q = re.match(r'(-?\d+)([#b]?)(.*)$', s); d = int(q[1]); a = {'#': 1, 'b': -1, '': 0}[q[2]]
                    out.append(dict(p=pos, e=end, deg=d, acc=a, orn=q[3], bar=b, strong=2 if i == 0 and j == 0 else 1 if i in self.gs and j == 0 else 0))
        return out

    def melody(self, name, inst, b0, dyn, octv=0, v=1., harm=None, var=False, chords=None, pan=None, lay=0., under=None):
        raw = self.parse(self.ph[name], b0); rng = self.rng; pitched = [q for q in raw if not q.get('rest')]
        if var and not self.free:  # проходящи тонове и нови украси при повторение
            for j in range(len(pitched) - 1):
                a, c = pitched[j], pitched[j + 1]
                if a['e'] - a['p'] >= 2 and a['e'] == c['p'] and abs(c['deg'] - a['deg']) == 2 and rng.random() < .55: a['e'] -= 1; a['pass'] = a['deg'] + (1 if c['deg'] > a['deg'] else -1)
        hi = max(q['deg'] for q in pitched); lo = min(q['deg'] for q in pitched); segs = [[]]; brk = 0
        for q in raw:
            if q.get('rest'): segs.append([]); continue
            bar, i = b0 + q['bar'], q['p'] - q['bar'] * self.N; t = self.at(bar, i); e = self.at(b0, q['e']) if q['e'] % self.N or True else 0; d = e - t; L = q['e'] - q['p']; m = self.deg(q['deg'], q['acc']); orn = q['orn']
            if harm: m, orn = self.second(harm, q, chords, L), orn if harm in ('oct', 'octdn', 'uni') else ''
            if harm and m is None: segs.append([]); continue
            if under and L >= 2 and harm != 'shop':  # втора мелодия отстъпва с една степен, вместо да трие малка секунда в първата
                clash = lambda x: sum(min(e, y[0] + y[1]) - max(t, y[0]) for y in under if y[1] > .3 and abs(y[2] - x - octv) % 12 in (1, 11) and min(e, y[0] + y[1]) > max(t, y[0]))
                if clash(m) > .35: m = min((self.deg(q['deg'] + k) for k in (0, -1, 1, -2, 2)), key=lambda x: clash(x) + abs(x - m) * .01)
            vel = (.86 + .07 * q['strong'] + .12 * (q['deg'] - lo) / max(1, hi - lo) + (.08 if '>' in orn else 0) + rng.normal(0, .02)) * (.55 + .5 * dyn) * v
            if not orn.strip(';>') and inst in ('kaval', 'gadulka', 'gaida', 'kaba', 'fiddle') and not harm and rng.random() < self.orn * (1.6 if var else 1) * (1.4 if inst in ('gaida', 'kaba') else 1): orn += '*' if L >= 3 and rng.random() < .5 else '^' if L >= 2 or rng.random() < .3 else ''
            # гайдата няма език: повторен тон се отделя с форшлаг
            if segs[-1] and inst in ('gaida', 'kaba') and segs[-1][-1]['m'] == m + octv and not orn.strip(';>'): orn += '^'
            up, dn = (m + 2, m - 2) if harm else (self.deg(q['deg'] + 1), self.deg(q['deg'] - 1))
            if segs[-1]:
                new = inst in ('gadulka', 'fiddle') and (q['strong'] == 2 and rng.random() < .7 or q['strong'] == 1 and rng.random() < .35 or '>' in orn) or inst in ('kaval', 'ocarina') and (q['strong'] == 2 and rng.random() < .4 or '>' in orn) or inst in ('horn', 'hornf', 'trombone', 'cellif') and q['strong'] and rng.random() < .6
                if new: segs.append([])
            segs[-1].append(dict(t=t + rng.normal(0, .006 if self.p < .3 else .012) + lay, d=d, m=m + octv, up=up + octv, dn=dn + octv, v=vel, orn=orn))
            if 'pass' in q: t2 = e; segs[-1].append(dict(t=t2, d=self.at(b0, q['e'] + 1) - t2, m=self.deg(q['pass']) + octv, up=m + octv, dn=m + octv, v=vel * .85, orn=''))
            brk += 1; long_end = L >= 3 and q['bar'] % 2 == 1 and q['e'] % self.N == 0
            if ';' in orn or inst in BLOWN and long_end and brk > 5: segs[-1][-1]['d'] -= min(.16, d * .2); segs.append([]); brk = 0
        for s in segs:
            if not s: continue
            for a, c in zip(s, s[1:]): a['d'] = max(.05, c['t'] - a['t'])
            self.emit(inst, s, pan); role = 'shop' if harm == 'shop' else 'mel'
            self.log += [(x['t'], x['d'], x['m'], role, inst) for x in s]

    def second(self, harm, q, chords, L):
        if harm == 'oct': return self.deg(q['deg'], q['acc']) + 12
        if harm == 'octdn': return self.deg(q['deg'], q['acc']) - 12
        if harm == 'uni': return self.deg(q['deg'], q['acc'])
        if harm == 'shop':  # шопски двуглас: тониката, а щом мелодията слезе до нея, секундата под нея
            return self.deg(0) if q['deg'] >= 2 else self.deg(-1)
        k = {'third': -2, 'sixth': -5, 'thirdup': 2}[harm]; m = self.deg(q['deg'] + k)
        if chords and L >= 2:  # дългите тонове лягат в акорда
            tones = self.chord(chords[min(q['bar'], len(chords) - 1)]); top = self.deg(q['deg']); c = [d for d in range(q['deg'] + k - 2, q['deg'] + k + 3) if (d % len(self.sc)) in tones and d != q['deg'] and (abs(top - self.deg(d)) % 12) not in (1, 2, 10, 11)]
            if c: m = self.deg(min(c, key=lambda d: abs(d - q['deg'] - k)))
        return m

    def chord(self, tok):
        n = len(self.sc); o = tok.endswith('o'); d = int(tok.rstrip('o')); return [d % n, (d + 4) % n] if o or n < 7 else [d % n, (d + 2) % n, (d + 4) % n]

    # ---- съпровод ----
    def pads(self, kind, b0, chords, dyn, avoid, v=1.):
        rng = self.rng
        for inst, lo, hi, cnt in PAD[kind]:
            prev = None; lines = [[] for _ in range(cnt)]
            for k, tok in enumerate(chords):
                t, e = self.at(b0 + k), self.at(b0 + k + 1); bad = avoid(t, e); tones = [self.sc[d] for d in self.chord(tok)]; n = len(tones); root = tones[0]
                ok = [x for i, x in enumerate(tones) if not any(abs((self.root + x - m) % 12) in (1, 11) for m in bad)] or [root]
                if inst == 'celli': ok = [root] if root in ok else ok
                P = [m for m in range(lo, hi + 1) if (m - self.root) % 12 in ok]
                best, bs = None, 1e9
                for c in itertools.combinations(P, cnt):
                    s = 0 if prev is None else sum(abs(a - b) ** 1.3 for a, b in zip(c, prev)); s += 4 * (cnt - len({(m - self.root) % 12 for m in c})) + sum(6 for a, b in zip(c, c[1:]) if b - a < 3 or b - a > 14) + (abs(np.mean(c) - (lo + hi) / 2) * .5)
                    if s < bs: best, bs = c, s
                if best is None: best = tuple((P * cnt)[:cnt])
                prev = best
                for l, m in zip(lines, best):
                    if l and l[-1]['m'] == m and e - l[-1]['t'] < 9: l[-1]['d'] = e - l[-1]['t']
                    else: l.append(dict(t=t + rng.normal(0, .015), d=e - t, m=m, up=m + 2, dn=m - 2, v=(.5 + .55 * dyn) * v * rng.uniform(.94, 1.04), orn=''))
            for i, l in enumerate(lines):
                segs = [[]]
                for q in l:
                    if segs[-1] and (segs[-1][-1]['m'] == q['m'] or q['t'] - segs[-1][0]['t'] > 10): segs[-1][-1]['d'] -= .1; segs.append([])
                    segs[-1].append(q)
                for s in segs:
                    for a, c in zip(s, s[1:]): a['d'] = max(.05, c['t'] - a['t'])
                    self.emit(inst, s, MIX[inst][1] + (i - (cnt - 1) / 2) * .5 / max(1, cnt - 1) * (cnt > 1)); self.log += [(q['t'], q['d'], q['m'], 'pad', inst) for q in s]

    def bassline(self, kind, b0, chords, dyn, avoid, v=1.):
        rng = self.rng; line = []
        for k, tok in enumerate(chords):
            t, e = self.at(b0 + k), self.at(b0 + k + 1); bad = avoid(t, e); r = self.sc[self.chord(tok)[0]]; f = self.sc[self.chord(tok)[-1]]
            if any((self.root + r - m) % 12 in (1, 11) for m in bad): r = f if not any((self.root + f - m) % 12 in (1, 11) for m in bad) else 0
            low = lambda x, base=31: base + (self.root + x - base) % 12
            if kind == 'arco':
                m = low(r, 33)
                if line and line[-1]['m'] == m and e - line[-1]['t'] < 8: line[-1]['d'] = e - line[-1]['t'] - .05
                else: line.append(dict(t=t, d=e - t - .03, m=m, up=m, dn=m, v=(.5 + .5 * dyn) * v, orn=''))
            else:
                pat = kind.split()
                for i, c in enumerate(pat):
                    if c == '.': continue
                    m = low(r if c in 'Rr' else f, 29 if c in 'Rr' else 34); tt = self.at(b0 + k, i) + rng.normal(0, .004); self.pluck('pizz', tt, m, (.62 + .4 * dyn) * (1 if c.isupper() else .75) * v, 1.1); self.log.append((tt, .3, m, 'bass', 'pizz'))
        for q in line: self.emit('bass', [q], 0); self.log.append((q['t'], q['d'], q['m'], 'bass', 'bass'))

    def comp(self, inst, pat, b0, chords, dyn, avoid, v=1., base=None):
        rng = self.rng; cyc = [x.split() for x in pat.split('/')]; base = base or {'tambura': 50, 'harp': 48, 'psalt': 70, 'spic': 43, 'chime': 62}[inst]
        for k, tok in enumerate(chords):
            P = cyc[k % len(cyc)]; assert len(P) == self.N, f'{self.name}: {inst} {pat}'; t, e = self.at(b0 + k), self.at(b0 + k + 1); bad = avoid(t, e); T = [self.sc[d] for d in self.chord(tok)]; ok = [x for x in T if not any((self.root + x - m) % 12 in (1, 11) for m in bad)] or T[:1]
            r = T[0] if T[0] in ok else ok[0]; lo = base + (self.root + r - base) % 12; lad = [m for m in range(lo, lo + 40) if (m - self.root) % 12 in ok]; ons = [i for i, c in enumerate(P) if c != '.']
            for a, i in enumerate(ons):
                c = P[i]; tt = self.at(b0 + k, i) + rng.normal(0, .005); nx = self.at(b0 + k, ons[a + 1] if a + 1 < len(ons) else self.N); g = (.55 + .5 * dyn) * v * (1 if i in self.gs else .84) * rng.uniform(.9, 1.06); ring = max(.35, (nx - tt) * (1.05 if inst == 'spic' else 1.7) + (.9 if inst in ('harp', 'chime') else .15))
                if c == 'c': [self.pluck(inst, tt + j * .011, m, g * (.62 - .05 * j), ring) for j, m in enumerate(lad[1:4])]
                elif c == 'u': [self.pluck(inst, tt + j * .009, m, g * .36, ring) for j, m in enumerate(lad[3:1:-1])]
                elif c == 'B': self.pluck(inst, tt, lad[0], g, ring)
                elif c == 'F': self.pluck(inst, tt, self.fifth(lad, r), g * .85, ring)
                elif c == 'A': [self.pluck(inst, tt + j * .035, m, g * (.7 - .05 * j), ring + .5) for j, m in enumerate(lad[:5])]
                else: self.pluck(inst, tt, lad[min(int(c), len(lad) - 1)], g * .72, ring)
    def fifth(self, lad, r): return min(lad[1:4], key=lambda m: abs((m - self.root - r) % 12 - 7))

    def pluckline(self, name, inst, b0, dyn, octv=0, v=1., harm=None, pan=None, trem=False, chords=None):
        for q in self.parse(self.ph[name], b0):
            if q.get('rest'): continue
            t = self.at(b0, q['p']) + self.rng.normal(0, .005); d = self.at(b0, q['e']) - t; m = (self.second(harm, q, chords, q['e'] - q['p']) if harm else self.deg(q['deg'], q['acc'])) + octv; g = (.6 + .45 * dyn) * v * (.82 + .1 * q['strong'])
            if '*' in q['orn'] or '^' in q['orn']: self.pluck(inst, t - .055, self.deg(q['deg'] + 1) + octv, g * .5, .12, pan)
            self.pluck(inst, t, m, g, d + .5, pan); self.log.append((t, d, m, 'mel', inst))
            if trem and d > .5:  # тремоло с перце
                k = t + .13; j = 0
                while k < t + d - .05: self.pluck(inst, k + self.rng.normal(0, .004), m, g * (.34 + .16 * np.sin(np.pi * (k - t) / d)), .25, pan); k += .098; j += 1

    def drums(self, pat, b0, nb, dyn, v=1., fill=None):
        cyc = [x.split() for x in pat.split('/')]; rng = self.rng
        for k in range(nb):
            P = cyc[k % len(cyc)]
            if fill and k == nb - 1: P = fill.split()
            assert len(P) == self.N, f'{self.name}: ударни {pat}'
            for i, tk in enumerate(P):
                sub = tk.split(',')
                for j, s in enumerate(sub):
                    for ch in s:
                        if ch == '.': continue
                        g = (.5 + .55 * dyn) * v * (1 if i in self.gs else .82) * rng.uniform(.88, 1.06); self.put('perc', self.at(b0 + k, i + j / len(sub)) + rng.normal(0, .0035) - (.03 if ch == 'Y' else 0), E.hit(ch, g, rng), {'t': .22, 's': .28, 'x': .25, 'j': -.4, 'e': .45, 'k': -.25, 'i': -.35, 'm': .3, 'c': .5, 'N': -.3}.get(ch, 0))

    def drone(self, kind, b0, nb, dyn, v=1.):
        t, e = self.at(b0), self.at(b0 + nb); r = self.root % 12; lo = {'reed': 38, 'throat': 33, 'men': 43, 'monks': 43, 'celli': 38, 'bass': 33}[kind]; m = lo + (r - lo) % 12; k = 0
        for x in ([m] if kind in ('reed', 'throat', 'bass') else [m, m + 7]):
            s = t
            while s < e - .5:
                q = min(e, s + (11 if kind not in ('men', 'monks') else 7.5)); L = [dict(t=s, d=q - s + (.25 if q < e else 0), m=x, up=x, dn=x, v=(.5 + .5 * dyn) * v, orn='')]; self.emit(kind, L, 0); self.log.append((s, q - s, x, 'drone', kind)); s = q

    # ---- смесване ----
    def emit(self, inst, notes, pan=None): t0, x = E.play(inst, notes, self.rng, 62 + (self.root - 62) % 12); self.put(inst, t0, x, pan)
    def pluck(self, inst, t, m, g, ring, pan=None): self.put(inst, t, E.pluck(inst, m, g, self.rng, ring), pan)
    def put(self, inst, t, x, pan=None):
        g, p, _ = MIX[inst]; p = float(np.clip(p if pan is None else pan, -1, 1)); B = self.buses.setdefault(inst, np.zeros((self.len, 2), np.float32)); i = max(0, int(t * SR)); x = x[:max(0, self.len - i)]
        if x.shape[1] == 1: y = x * np.array([[np.cos((p + 1) * np.pi / 4), np.sin((p + 1) * np.pi / 4)]]) * 1.2
        else: y = x * np.array([[min(1, 1 - p), min(1, 1 + p)]])
        B[i:i + len(y)] += (y * g).astype(np.float32)

    def render(self):
        self.times(); body = self.bt[-1]; tail = self.tail or {'field': 2.6, 'hall': 3.4, 'church': 4.6, 'cave': 5.2, 'tavern': 2.2, 'glade': 4.2}[self.room]; self.len = int((body + tail) * SR); b0 = 0; loose = getattr(self, 'loose', False)
        for s in self.secs:
            ch = s['ch'].split(); n = len(ch); dyn = s.get('dyn', .6); mels = s.get('mel', []); start = len(self.log)
            if s.get('dr'):
                for d in s['dr'].split(): self.drone(d.split(':')[0], b0, n, dyn, float((d.split(':') + ['1'])[1]))
            for qi, q in enumerate(mels):
                name, inst, o = (*q, {})[:3]; o = dict(o); at = o.pop('at', 0); assert self.ph[name].count('|') + 1 + at <= n, f'{self.name} {name}: {self.ph[name].count("|") + 1} такта в {n}'
                if inst in ('tambura', 'harp', 'psalt', 'pizz', 'chime', 'tubular'): self.pluckline(name, inst, b0 + at, dyn, chords=ch[at:], **o)
                else: self.melody(name, inst, b0 + at, dyn, chords=ch[at:], under=[x for x in self.log[start:] if x[3] in ('mel', 'drone')] if name != mels[0][0] or s.get('dr') and inst not in ('gaida', 'kaba') else None, **o)
            L = [x for x in self.log[start:] if x[3] in ('mel', 'drone')]
            avoid = lambda t, e: {x[2] for x in L if min(e, x[0] + x[1]) - max(t, x[0]) > max(.3, .2 * (e - t)) or (x[3] == 'drone' and x[0] < e and x[0] + x[1] > t)}
            for p in s.get('pad', '').split(): k = p.split(':'); self.pads(k[0], b0, ch, dyn, avoid, float((k + ['1'])[1]))
            if s.get('bass'): self.bassline(s['bass'], b0, ch, dyn, avoid)
            for c in s.get('comp', []): self.comp(c[0], c[1], b0, ch, dyn, avoid, *(c[2:]))
            if s.get('perc'): self.drums(s['perc'], b0, n, dyn, s.get('pv', 1.), s.get('fill'))
            for at, chs, v in s.get('hits', []): self.put('perc', self.at(b0 + int(at), (at % 1) * self.N), sum_hits(chs, v, self.rng), 0)
            b0 += n
        dry = np.zeros((self.len, 2)); wet = np.zeros((self.len, 2)); ir = E.room(self.room)
        for k, x in self.buses.items(): snd = min(1, MIX[k][2] * self.wet * {'tavern': .8, 'field': .9}.get(self.room, 1.15)); dry += x * (1 - snd * .45); wet += x * snd
        w = np.stack([E.fftconvolve(wet[:, c], ir[:, c])[:self.len] for c in (0, 1)], 1); w = E.hp(w, 170, 1); w = w + (w - w.mean(1, keepdims=True)) * .35; x = dry + w
        x[-int(1.2 * SR):] *= np.linspace(1, 0, int(1.2 * SR))[:, None] ** 1.5
        return E.master(x), body - .12  # толкова е въздухът преди първата нота

    def clashes(self):
        """Дълги малки секунди и малки нони между гласовете (без нарочния шопски двуглас)."""
        L = [x for x in self.log if x[3] != 'shop' and x[1] > .3]; out = []
        for i, a in enumerate(L):
            for b in L[i + 1:]:
                if (a[3], b[3]) == ('mel', 'mel') and a[4] == b[4]: continue
                ov = min(a[0] + a[1], b[0] + b[1]) - max(a[0], b[0])
                if ov > .42 and (a[2] - b[2]) % 12 in (1, 11): out.append((round(max(a[0], b[0]), 1), round(ov, 2), a[4], a[2], b[4], b[2]))
        return out


def sum_hits(chs, v, rng):
    L = [E.hit(c, v, rng) for c in chs]; o = np.zeros((max(map(len, L)), 2))
    for x in L: o[:len(x)] += x
    return o
