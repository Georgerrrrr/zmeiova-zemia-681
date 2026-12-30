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


def build_gm():
    """Резервна банка само от MuseScore_General (MIT): когато VCSL и VSCO-2-CE не са под ръка. Използване: python3 bank.py --gm <файл .pkl>. С нея са „izlyupvane“ и „polet“."""
    S = lambda p, lo, hi, step=3, vel=84, sec=4: gm(p, range(lo, hi, step), vel, sec); B = {}
    def P(p, lo, hi, vel=88, sec=4):  # дърпани: височина, която наистина звучи, и един и същ връх
        out = []
        for n in range(lo, hi, 2):
            x = gm(p, [n], vel, sec)[0][1]; k = min(len(x), 6000); x = x.copy(); x[-k:] *= np.linspace(1, 0, k)[:, None]; out.append((float(n), (x / np.abs(x).max() * .5).astype(np.float32)))
        return out
    mono = lambda L: [(m, x.mean(1, keepdims=True)) for m, x in L]
    B['flute'] = mono(S(73, 60, 97)); B['recorder'] = mono(S(74, 60, 97)); B['violin'] = mono(S(40, 55, 90, 3, 100)); B['violinp'] = mono(S(40, 55, 90, 3, 60)); B['oboe'] = mono(S(68, 58, 90)); B['saxello'] = mono(S(109, 58, 90))
    B['bassoon'] = mono(S(70, 36, 66)); B['violins'] = S(48, 58, 90); B['violas'] = S(48, 50, 74); B['celli'] = S(48, 36, 62); B['trem'] = S(44, 38, 64); B['bass'] = S(43, 28, 52); B['horn'] = S(60, 40, 72, 3, 92)
    B['aah'] = gm(52, range(43, 85, 3)); B['ooh'] = gm(53, range(43, 85, 3)); B['harp'] = P(46, 40, 92); B['tambura'] = mono(P(106, 44, 84, 84, 3)); B['pizz'] = P(45, 28, 56, 92, 2)
    def D(note, vels=(70, 84, 98), prog=None, sec=2):
        out = []
        for v in vels: x = (drumhit(note, v, sec) if prog is None else gm(prog, [note], v, sec)[0][1]).copy(); k = min(len(x), 6000); x[-k:] *= np.linspace(1, 0, k)[:, None]; out.append((x / np.abs(x).max() * .5).astype(np.float32))
        return out
    B['P'] = {'mal': D(48, prog=116), 'malp': D(52, (50, 58, 66), 116), 'bd': D(41, prog=116), 'bdf': D(38, (104, 112, 120), 116), 'timp': D(43, prog=47), 'stk': D(37), 'rim': D(31), 'sn': D(43), 'tom': D(47), 'frame': D(64), 'framem': D(62), 'shake': D(70, sec=1), 'tamb': D(54, sec=1)}
    return B


def drumhit(note, vel, sec):
    """Един удар от стандартния комплект (канал 10)."""
    import struct
    with tempfile.TemporaryDirectory() as d:
        t = int(sec * 960); ev = b'\x00\x99' + bytes([note, vel, 0x80 | t >> 7, t & 127]) + b'\x89' + bytes([note, 0]) + b'\x83\x00\xff\x2f\x00'
        open(d + '/a.mid', 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, 480) + b'MTrk' + struct.pack('>I', len(ev)) + ev)
        subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.8', '-r', str(SR), '-F', d + '/a.wav', SF, d + '/a.mid'], check=True, capture_output=True); return trim(load(d + '/a.wav'))[:int(sec * SR)]


if __name__ == '__main__' and sys.argv[1] == '--gm': pickle.dump(build_gm(), open(sys.argv[2], 'wb'), protocol=4)
elif __name__ == '__main__':
    B = build(sys.argv[1]); pickle.dump(B, open(sys.argv[2], 'wb'), protocol=4)
    for k, v in B.items():
        if k == 'P': print({a: len(b) for a, b in v.items()})
        else: print(f'{k:9}', len(v), ' '.join(f'{m:.2f}' for m, _ in v), '| сек', ' '.join(f'{len(x) / SR:.1f}' for _, x in v)[:70])
