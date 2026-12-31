"""Банка от проби за музиката на играта. Чете свободни записи на инструменти и ги подготвя за engine.py.

Източници (НЕ влизат в хранилището):
  VCSL       https://github.com/sgossner/VCSL        CC0 1.0
  VSCO-2-CE  https://github.com/sgossner/VSCO-2-CE   CC0 1.0
  MuseScore_General.sf3 (apt: musescore-general-soundfont)  MIT  : само „Choir Aahs“ и „Voice Oohs“ за тялото на хоровете
Използване: python3 bank.py <папка с VCSL и VSCO-2-CE> <файл кеш .pkl>
"""
import glob, os, pickle, re, subprocess, sys, tempfile
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly

SR = 44100
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
SF = '/usr/share/sounds/sf3/MuseScore_General.sf3'


def load(path):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ar', str(SR), '-f', 'f32le', '-ac', '2', '-'], capture_output=True, check=True)
    return np.frombuffer(p.stdout, np.float32).reshape(-1, 2).copy()


def f0(x, guess=None):
    """Височина в MIDI (дробна) по автокорелация върху устойчивата част."""
    x = x.mean(1); n = len(x); a = min(int(0.25 * SR), n // 4); s = x[a:a + min(int(0.8 * SR), n - a)]
    s = s - s.mean(); s = s * np.hanning(len(s)); N = 1 << (int(np.log2(len(s))) + 2)
    r = np.fft.irfft(np.abs(np.fft.rfft(s, N)) ** 2); w = np.hanning(len(s)); rw = np.fft.irfft(np.abs(np.fft.rfft(w, N)) ** 2)
    r = r[:4000] / np.maximum(rw[:4000], 1e-6); r /= r[0] + 1e-12
    best = None
    lo, hi = 10, 1600
    if guess is not None:  # октавата в името е ненадеждна, но нотата е вярна
        c = [(r[int(round(SR / (440 * 2 ** ((g - 69) / 12))))], g) for g in (guess - 12, guess, guess + 12, guess + 24) if 10 < SR / (440 * 2 ** ((g - 69) / 12)) < 3900]
        top = max(v for v, _ in c); g = max(g for v, g in c if v > top - 0.12 * abs(top)); p = SR / (440 * 2 ** ((g - 69) / 12)); lo, hi = int(p * 0.955), int(p * 1.047) + 2
    k = lo + int(np.argmax(r[lo:hi])); y0, y1, y2 = r[k - 1], r[k], r[k + 1]; d = 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2 + 1e-12); best = k + np.clip(d, -1, 1)
    return 69 + 12 * np.log2(SR / best / 440), float(r[k])


def trim(x, thr=0.02):
    e = np.abs(x).max(1); k = np.argmax(e > thr * e.max()); return x[max(0, k - 60):]


def name_note(f):
    m = re.search(r'(?:^|_)([A-G])(#?)(-?\d)(?:_|\.)', os.path.basename(f)); return NOTE[m[1]] + (1 if m[2] else 0) + 12 * (int(m[3]) + 1) if m else None


def sustained(files, mono=False, note=name_note, pick=None):
    by = {}
    for f in sorted(files):
        if pick and not pick(os.path.basename(f)): continue
        x = trim(load(f)); g = note(f); m, conf = f0(x, g)
        if len(x) < 0.7 * SR: continue
        e = np.sqrt(np.convolve((x ** 2).mean(1), np.ones(2205) / 2205, 'same')); top = e.max(); live = np.where(e > 0.3 * top)[0]; end = live[-1]
        body = x[int(0.2 * SR):max(int(0.5 * SR), end)]; x = x[:end] / (np.sqrt((body ** 2).mean()) + 1e-9) * 0.1
        k = round(m)
        if k in by and by[k][2] >= conf: continue
        by[k] = (m, x.mean(1, keepdims=True) if mono else x, conf)
    out = [(m, x.astype(np.float32)) for m, x, _ in by.values()]; out.sort(key=lambda q: q[0]); return out


def struck(files, mono=False, sec=5.0, pitched=True, pick=None):
    out = []
    for f in sorted(files):
        if pick and not pick(os.path.basename(f)): continue
        x = trim(load(f), 0.04)[:int(sec * SR)]; m = f0(x, name_note(f))[0] if pitched else 0
        n = min(len(x), 6000); x[-n:] *= np.linspace(1, 0, n)[:, None]; x = x / (np.abs(x).max() + 1e-9) * 0.5
        out.append((m, (x.mean(1, keepdims=True) if mono else x).astype(np.float32)))
    out.sort(key=lambda q: q[0]); return out


def gm(program, notes, vel=95, sec=5):
    """Единични тонове от GM банка през fluidsynth → проби."""
    import struct
    out = []
    for n in notes:
        with tempfile.TemporaryDirectory() as d:
            ev = b'\x00\xc0' + bytes([program]) + b'\x00\x90' + bytes([n, vel]); t = int(sec * 960); ev += bytes([0x80 | t >> 7, t & 127]) + b'\x80' + bytes([n, 0]) + b'\x83\x00\xff\x2f\x00'
            open(d + '/a.mid', 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, 480) + b'MTrk' + struct.pack('>I', len(ev)) + ev)
            subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.8', '-r', str(SR), '-F', d + '/a.wav', SF, d + '/a.mid'], check=True, capture_output=True)
            x = trim(load(d + '/a.wav'))[:int((sec - 0.1) * SR)]
        b = x[SR // 2:]; out.append((float(n), (x / np.sqrt((b ** 2).mean()) * 0.1).astype(np.float32)))
    return out


def build(root):
    V, O = root + '/VCSL/', root + '/VSCO-2-CE/'; g = lambda p: glob.glob(glob.escape(p[0]) + '/' + p[1])
    eb = V + 'Aerophones/Edge-blown Aerophones/'; pz = V + 'Chordophones/Zithers/Psaltery, Bowed and Plucked/'; idi = V + 'Idiophones/Struck Idiophones/'; mem = V + 'Membranophones/Struck Membranophones/'; eth = O + 'VSCO 1 Percussion/drums/other/ethnic/'
    has = lambda *s: (lambda n: any(q in n for q in s))
    B = {}
    B['flute'] = sustained(g((O + 'Woodwinds/Flute/susNV', '*.wav')), True, pick=has('_v1_', '_v2_'))
    B['flutevib'] = sustained(g((O + 'Woodwinds/Flute/susvib', '*.wav')), True)
    B['recorder'] = sustained(g((eb + 'Baroque Tenor Recorder/Sustain', '*.wav')) + g((eb + 'Baroque Alto Recorder/Sustain', '*.wav')), True)
    B['bassrec'] = sustained(g((eb + 'Baroque Bass Recorder/Sustain', '*.wav')), True)
    B['ocarina'] = sustained(g((eb + 'Ocarina, Typical/Sustains/Sus', '*.wav')), True)
    B['oboe'] = sustained(g((O + 'Woodwinds/Oboe/Sus', '*.wav')), True, pick=has('_v3_'))
    B['saxello'] = sustained(g((V + 'Aerophones/Reed Aerophones/Saxello/Non-Vibrato', '*.wav')), True, pick=has('_vl3_', '_vl2_'))
    B['bassoon'] = sustained(g((O + 'Woodwinds/Bassoon/sus', '*.wav')), True, pick=has('_v2_'))
    B['clarinet'] = sustained(g((O + 'Woodwinds/Clarinet/susLong', '*.wav')), True, pick=has('_v2_'))
    B['violin'] = sustained(g((O + 'Strings/Solo Violin/Arco Vib', '*.wav')), True, pick=has('_f.'))
    B['violinp'] = sustained(g((O + 'Strings/Solo Violin/Arco Vib', '*.wav')), True, pick=has('_p.'))
    B['bowed'] = sustained(g((pz + 'LongBow', '*.wav')), True)
    B['violins'] = sustained(g((O + 'Strings/Violin Section/susVib', '*.wav')), pick=has('_v1'))
    B['violas'] = sustained(g((O + 'Strings/Viola Section/susvib', '*.wav')), pick=has('_v1'))
    B['celli'] = sustained(g((O + 'Strings/Cello Section/susvib', '*.wav')), pick=has('_v1'))
    B['cellif'] = sustained(g((O + 'Strings/Cello Section/susvib', '*.wav')), pick=has('_v3'))
    B['trem'] = sustained(g((O + 'Strings/Cello Section/trem', '*.wav')), pick=has('_v1'))
    B['bass'] = sustained(g((O + 'Strings/Solo Contrabass/SusVib', '*.wav')), pick=has('_v1'))
    B['horn'] = sustained(g((O + 'Brass/F Horn/sus', '*.wav')), pick=has('_v2'))
    B['hornf'] = sustained(g((O + 'Brass/F Horn/sus', '*.wav')), pick=has('_v4', '_v3'))
    B['trombone'] = sustained(g((O + 'Brass/Tenor Trombone/sus', '*.wav')), pick=has('_v2'))
    B['organ'] = sustained(g((eb + "Renaissance Organ/8'", '*.wav')))
    B['glass'] = sustained(g((V + 'Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow', '*.wav')))
    B['didg'] = sustained(g((V + 'Aerophones/Lip Aerophones/Didgeridoo', '*Sus*.wav')), note=lambda f: None)
    B['aah'] = gm(52, range(43, 85, 3)); B['ooh'] = gm(53, range(43, 85, 3))
    B['spic'] = struck(g((O + 'Strings/Cello Section/spic', '*.wav')), sec=1.2, pick=has('_v2_'))
    B['tambura'] = struck(g((V + 'Chordophones/Composite Chordophones/Strumstick/Finger', '*.wav')), True, 4, pick=has('vl2', 'vl3'))
    B['harp'] = struck(g((V + 'Chordophones/Composite Chordophones/Folk Harp', '*.wav')), sec=5, pick=has('_v2_'))
    B['psalt'] = struck(g((pz + 'Pluck', '*.wav')), sec=4)
    B['pizz'] = struck(g((O + 'Strings/Solo Contrabass/Pizz', '*.wav')), sec=2.5, pick=has('_v3_'))
    B['chime'] = struck(g((idi + 'Hand Chimes', '*.wav')), sec=5)
    B['tubular'] = struck(g((idi + 'Tubular Bells 1', '*.wav')), sec=7, pick=has('_p_', '_pp_'))
    u = lambda files, sec=2.5: [x for _, x in struck(files, sec=sec, pitched=False)]
    B['P'] = {
        'mal': u(g((eth + 'giant/mallet', '*_[mf]f_*.wav')) + g((eth + 'giant/mallet', '*_f_*.wav'))), 'malp': u(g((eth + 'giant/mallet', '*_pp_*.wav')) + g((eth + 'giant/mallet', '*_mf_*.wav'))),
        'hand': u(g((eth + 'giant/hand', '*_mp_*.wav')) + g((eth + 'giant/hand', '*_f_*.wav'))), 'stk': u(g((eth + 'giant/sticks', '*_mf_*.wav')) + g((eth + 'giant/sticks', '*_f_*.wav')), 1.5), 'rim': u(g((eth + 'giant', '*rimshot*.wav')), 1),
        'bd': u(g((mem + 'Bass Drum 2', 'bassdrum_hit_m*.wav')), 4), 'bdf': u(g((mem + 'Bass Drum 2', 'bassdrum_hit_f*.wav')), 4),
        'frame': u(g((mem + 'Frame Drum', 'HDrumL_Hit_v*.wav')), 2), 'framem': u(g((mem + 'Frame Drum', 'HDrumS_HitMuted*.wav')), 1), 'frameh': u(g((mem + 'Frame Drum', '*Hand*.wav')), 1.5),
        'darD': u(g((mem + 'Darbuka', 'Darbuka_1_*.wav')), 1), 'darT': u(g((mem + 'Darbuka', 'Darbuka_3_*.wav')), 1), 'darK': u(g((mem + 'Darbuka', 'Darbuka_5_*.wav')), 1),
        'tom': u(g((mem + 'Tom 1/Stick', '*HitS_v[23]*.wav')), 1.2), 'sn': u(g((mem + 'Snare Drum, Rope Tension/Low', '*low_ns*.wav')), 0.8),
        'tamb': u(g((idi + 'Tambourine 1', '*Hit*.wav')), 1), 'shake': u(g((idi + 'Shaker, Small', '*Faster*.wav')), 0.5), 'cow': u(g((idi + 'Cowbells', 'Cowbell[12]_Normal*.wav')), 1.5),
        'gong': u([idi + 'Gong 1/gong_p.wav', idi + 'Gong 1/gong_mf.wav'], 8), 'cym': u([idi + 'Suspended Cymbal 1/susCymb1_cresc_4s.wav'], 7), 'nep': u(g((idi + 'Hand Bells, Nepalese', '*.wav')), 5), 'timp': u(g((mem + 'Timpani 1/Hit', 'Timpani1_Hit_v3*.wav')), 3),
    }
    return B


def notes_gm(want):
    """Много тонове с едно пускане на fluidsynth (банката се чете бавно). want: [(програма или None за ударните, нота, сила, сек)] → суров звук на всеки."""
    import struct
    vlq = lambda t: bytes([0x80 | t >> 14, 0x80 | t >> 7 & 127, t & 127]); ev = b''; at = []; T = 0; GAP = 1.2
    for prog, n, vel, sec in want:
        ch = 9 if prog is None else 0; ev += (vlq(0) + b'\xc0' + bytes([prog]) if ch == 0 else b'') + vlq(0) + bytes([0x90 | ch, n, vel]) + vlq(int(sec * 960)) + bytes([0x80 | ch, n, 0]) + vlq(int(GAP * 960)) + b'\xb0\x78\x00'; at.append((T, sec)); T += int(sec * 960) + int(GAP * 960)
    ev += b'\x00\xff\x2f\x00'
    with tempfile.TemporaryDirectory() as d:
        open(d + '/a.mid', 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, 480) + b'MTrk' + struct.pack('>I', len(ev)) + ev)
        subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.8', '-r', str(SR), '-F', d + '/a.wav', SF, d + '/a.mid'], check=True, capture_output=True); x = load(d + '/a.wav')
    return [trim(x[int(t / 960 * SR):int((t / 960 + sec) * SR)]) for t, sec in at]


def build_gm():
    """Резервна банка само от MuseScore_General (MIT), когато VCSL и VSCO-2-CE не са под ръка: python3 bank.py --gm <файл .pkl>. С нея са „izlyupvane“ и „polet“."""
    held = {'flute': (73, 60, 97, 84), 'recorder': (74, 60, 97, 84), 'violin': (40, 55, 90, 100), 'violinp': (40, 55, 90, 60), 'oboe': (68, 58, 90, 84), 'saxello': (109, 58, 90, 84), 'bassoon': (70, 36, 66, 84), 'violins': (48, 58, 90, 84), 'violas': (48, 50, 74, 84), 'celli': (48, 36, 62, 84), 'trem': (44, 38, 64, 84), 'bass': (43, 28, 52, 84), 'horn': (60, 40, 72, 92), 'aah': (52, 43, 85, 95), 'ooh': (53, 43, 85, 95)}
    hit = {'harp': (46, 40, 92, 88, 4), 'tambura': (106, 44, 84, 84, 3), 'pizz': (45, 28, 56, 92, 2)}; v3 = (70, 84, 98)
    drums = {'mal': (116, 48, v3), 'malp': (116, 52, (50, 58, 66)), 'bd': (116, 41, v3), 'bdf': (116, 38, (104, 112, 120)), 'timp': (47, 43, v3), 'stk': (None, 37, v3), 'rim': (None, 31, v3), 'sn': (None, 43, v3), 'tom': (None, 47, v3), 'frame': (None, 64, v3), 'framem': (None, 62, v3), 'shake': (None, 70, v3), 'tamb': (None, 54, v3)}
    key, want = [], []
    for k, (p, lo, hi, v) in held.items():
        for n in range(lo, hi, 3): key.append((k, n)); want.append((p, n, v, 4))
    for k, (p, lo, hi, v, sec) in hit.items():
        for n in range(lo, hi, 2): key.append((k, n)); want.append((p, n, v, sec))
    for k, (p, n, V) in drums.items():
        for v in V: key.append((k, None)); want.append((p, n, v, 2))
    B, P = {}, {}; wet = []
    for i in range(0, len(want), 60): wet += notes_gm(want[i:i + 60])
    for (k, n), x in zip(key, wet):
        if k in held: b = x[SR // 2:]; x = x / np.sqrt((b ** 2).mean()) * 0.1
        else: x = x.copy(); e = min(len(x), 6000); x[-e:] *= np.linspace(1, 0, e)[:, None]; x = x / np.abs(x).max() * 0.5
        if k in ('flute', 'recorder', 'violin', 'violinp', 'oboe', 'saxello', 'bassoon', 'tambura'): x = x.mean(1, keepdims=True)
        if n is None: P.setdefault(k, []).append(x.astype(np.float32))
        else: B.setdefault(k, []).append((float(n), x.astype(np.float32)))
    B['P'] = P; return B


def kettle(x):
    """Височината на тимпан: най-силният тон между 60 и 210 Хц (автокорелацията тук греши)."""
    y = x.astype(float).mean(1)[2000:2000 + SR]; Y = np.abs(np.fft.rfft(y * np.hanning(len(y)), 1 << 18)); fr = np.fft.rfftfreq(1 << 18, 1 / SR); k = (fr > 60) & (fr < 210); return float(69 + 12 * np.log2(fr[k][Y[k].argmax()] / 440))


def build_layers(root):
    """Банка за оркестъра (orkestar.py): всеки инструмент със слоеве по сила и редуване на пробите. {'S': {име: [слой от тихо към силно: [(височина, звук)]]}, 'H': {име: [слой: [(височина, звук)]]}, 'D': {удар: [слой: [звук]]}}."""
    O, V = root + '/VSCO-2-CE/', root + '/VCSL/'; g = lambda d, pat='*.wav': sorted(glob.glob(glob.escape(d) + '/' + pat)); S, H, D = {}, {}, {}
    pack = lambda x: np.clip(x * 32767, -32767, 32767).astype(np.int16)
    def cut(x, sec=7.0): x = x[:int(sec * SR)].copy(); n = min(len(x), 2000); x[-n:] *= np.linspace(1, 0, n)[:, None]; return x
    def sus(name, d, layers, mono=False): S[name] = [[(m, pack(cut(x) * 2)) for m, x in sustained(g(d), mono, pick=lambda n, l=l: any(q in n for q in l))] for l in layers]
    def hit(name, d, layers, sec=1.5, mono=False): H[name] = [[(m, pack(x)) for m, x in struck([f for f in g(d) if any(q in os.path.basename(f) for q in l)], mono, sec)] for l in layers]
    st = O + 'Strings/'; br = O + 'Brass/'; ww = O + 'Woodwinds/'
    sus('vln', st + 'Violin Section/susVib', [['_v1'], ['_v2']]); sus('vla', st + 'Viola Section/susvib', [['_v1'], ['_v2']]); sus('vc', st + 'Cello Section/susvib', [['_v1'], ['_v3']]); sus('cb', st + 'Solo Contrabass/SusVib', [['_v1'], ['_v3']])
    sus('vlntrem', st + 'Violin Section/Trem', [['_v1'], ['_v2']]); sus('vlatrem', st + 'Viola Section/trem', [['_v1'], ['_v2']]); sus('vctrem', st + 'Cello Section/trem', [['_v1'], ['_v2']]); sus('solo', st + 'Solo Violin/Arco Vib', [['_p.'], ['_f.']], True)
    sus('hn', br + 'F Horn/sus', [['_v1'], ['_v2'], ['_v3', '_v4']], True); sus('tpt', br + 'Trumpet/sus', [['_v1'], ['_v3']], True); sus('tbn', br + 'Tenor Trombone/sus', [['_v1'], ['_v2'], ['_v3', '_v4']], True); sus('tba', br + 'Tuba/sus', [['_v1'], ['_v2'], ['_v3']], True)
    sus('fl', ww + 'Flute/susvib', [['_v1']], True); sus('ob', ww + 'Oboe/Vib', [['_v1'], ['_v3']], True); sus('cl', ww + 'Clarinet/susLong', [['_v1'], ['_v2'], ['_v3']], True); sus('bn', ww + 'Bassoon/vib', [['_v1'], ['_v2']], True)
    for n, d in {'vln': 'Violin Section/Spic', 'vla': 'Viola Section/spic', 'vc': 'Cello Section/spic', 'cb': 'Solo Contrabass/Spic'}.items(): hit(n, st + d, [['_v1_'], ['_v2_', '_v3_']], 1.0)
    for n, d in {'vlnpizz': 'Violin Section/Pizz', 'vlapizz': 'Viola Section/pizz', 'vcpizz': 'Cello Section/pizzT', 'cbpizz': 'Solo Contrabass/Pizz'}.items(): hit(n, st + d, [['_v1_'], ['_v2_', '_v3_']], 1.8)
    hit('hn', br + 'F Horn/stac', [['_v1'], ['_v2'], ['_v3']], 1.2, True); hit('tpt', br + 'Trumpet/stac', [['_v1'], ['_v2'], ['_v3']], 1.0, True); hit('tbn', br + 'Tenor Trombone/stac', [['_v1'], ['_v2'], ['_v3', '_v4']], 1.2, True); hit('tba', br + 'Tuba/stac', [['_v1'], ['_v2']], 1.2, True)
    hit('harp', V + 'Chordophones/Composite Chordophones/Folk Harp', [['_v2_'], ['_v3_']], 5); hit('glock', V + 'Idiophones/Struck Idiophones/Glockenspiel', [['soft'], ['medium']], 3, True); hit('timp', O + 'Percussion/Timpani', [['_v1_'], ['_v3_'], ['_v4_']], 4); hit('tamb', V + 'Chordophones/Composite Chordophones/Strumstick/Finger', [['vl2'], ['vl3']], 4, True)
    hit('timproll', O + 'Percussion/Timpani/Rolls', [['_v3_'], ['_v5_', '_v4_']], 8)
    for n in ('timp', 'timproll'): H[n] = [[(kettle(x), x) for _, x in l] for l in H[n]]
    dr = O + 'VSCO 1 Percussion/drums/'; mt = O + 'VSCO 1 Percussion/varMetal/'; me = V + 'Membranophones/Struck Membranophones/'; idi = V + 'Idiophones/Struck Idiophones/'
    def drum(name, d, layers, sec=2.5): D[name] = [[pack(x) for _, x in struck([f for f in g(d) if any(q in os.path.basename(f) for q in l)], False, sec, False)] for l in layers]
    drum('taiko', dr + 'other/ethnic/giant/mallet', [['_pp_'], ['_mf_'], ['_f_'], ['_ff_']], 3); drum('hand', dr + 'other/ethnic/giant/hand', [['_ppp_', '_pp_'], ['_p_', '_mp_'], ['_f_'], ['_ff_']]); drum('stick', dr + 'other/ethnic/giant/sticks', [['_ppp_', '_pp_', '_p_'], ['_mf_', '_mp_'], ['_f_'], ['_ff', '_fff_']], 2)
    drum('bd', me + 'Bass Drum 2', [['hit_pp'], ['hit_mp'], ['hit_mf'], ['hit_f']], 5); drum('tenor', dr + 'tenor/tenor_lower', [['_pp'], ['_mf', '_mp'], ['_f_'], ['_ff']], 2); drum('frame', me + 'Frame Drum', [['HDrumL_Hit_v2'], ['HDrumL_Hit_v3']], 2); drum('framem', me + 'Frame Drum', [['HDrumS_HitMuted_v2'], ['HDrumS_HitMuted_v3']], 1)
    drum('clash', mt + 'Cymbals/clash', [['mp_loose', 'pp_loose'], ['ff_loose'], ['fff_loose']], 7); drum('swell', idi + 'Suspended Cymbal 1', [['cresc_2s'], ['cresc_4s']], 9); drum('gong', mt + 'Gong', [['hit_pp.', 'hit_p.'], ['hit_mp.', 'hit_mf.'], ['hit_f.', 'hit_ff.']], 10); drum('nep', idi + 'Hand Bells, Nepalese', [['.wav']], 5)
    return {'S': S, 'H': H, 'D': D}


if __name__ == '__main__' and sys.argv[1] == '--orch':
    B = build_layers(sys.argv[2]); pickle.dump(B, open(sys.argv[3], 'wb'), protocol=4)
    for k in 'SH':
        for n, L in B[k].items(): print(k, f'{n:9}', ' | '.join(f'{len(l)} проби {l[0][0]:.1f}..{l[-1][0]:.1f}' if l else 'ПРАЗНО' for l in L))
    print({n: [len(l) for l in L] for n, L in B['D'].items()})
elif __name__ == '__main__' and sys.argv[1] == '--gm': pickle.dump(build_gm(), open(sys.argv[2], 'wb'), protocol=4)
elif __name__ == '__main__':
    B = build(sys.argv[1]); pickle.dump(B, open(sys.argv[2], 'wb'), protocol=4)
    for k, v in B.items():
        if k == 'P': print({a: len(b) for a, b in v.items()})
        else: print(f'{k:9}', len(v), ' '.join(f'{m:.2f}' for m, _ in v), '| сек', ' '.join(f'{len(x) / SR:.1f}' for _, x in v)[:70])
