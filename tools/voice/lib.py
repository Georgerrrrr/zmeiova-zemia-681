"""Общо за generate.py и check.py: синтез (Supertonic 3), изравняване, mp3, разпознаване и сравнение с текста."""
import hashlib, json, os, re, subprocess, unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
OUT = ROOT / "client" / "assets" / "voice"
SR = 44100
VERSION = "st3-1"  # смени, ако промениш обработката: всичко се прави наново
STEPS = 16
BITRATE = "128k"  # моно mp3
BASE_SPEED = 1.05  # нормалното темпо на модела
LOUDNESS, PEAK = -16.0, -1.0  # LUFS и dBFS; човешките гласове минават само през усилване
FX = {
    "cave": "apad=pad_dur=0.35,aecho=0.9:0.55:67|113:0.17|0.1,bass=g=2:f=120",
    "ghost": "apad=pad_dur=0.45,aecho=0.9:0.6:120|210:0.2|0.12",
}


def jobs(lang):
    return json.loads(subprocess.run(["node", str(HERE / "extract.mjs"), f"--lang={lang}"], check=True, capture_output=True, text=True).stdout)


def takes(lang):
    p = HERE / f"takes.{lang}.json"
    return json.loads(p.read_text("utf-8")) if p.exists() else {}


def save_takes(lang, t):
    (HERE / f"takes.{lang}.json").write_text(json.dumps(t, ensure_ascii=False, indent=1, sort_keys=True) + "\n", "utf-8")


def tkey(j):
    return f"{j['voice']}|{j['text']}"


def say_rules(lang):
    """say.json → {"words": {дума: изписване за синтеза}, "texts": {реплика: какво да се каже}}. Моделът чете знака за ударение."""
    r = json.loads((HERE / "say.json").read_text("utf-8"))[lang]
    return {"words": {**{w.replace("\u0301", "").lower(): w for w in r["stress"]}, **{k.lower(): v for k, v in r["words"].items()}}, "texts": r["texts"]}


def spoken(text, lang, rules):
    """Текстът, който получава моделът: без кавички и тирета, които го объркват, и с поправките от say.json."""
    if text in rules["texts"]:
        return rules["texts"][text]
    t = re.sub(r"[„“”«»\"]", "", text)
    t = re.sub(r"\s+[–—-]\s+|—", ", ", t)

    def one(m):
        s = rules["words"].get(m[0].lower())
        return m[0] if not s else s[:1].upper() + s[1:] if m[0][0].isupper() else s[:1].lower() + s[1:]
    return re.sub(r"[^\W\d_]+", one, t)


def plan(j, lang, rules, tk):
    """Пълното описание на записа: от него се смята и името на файла."""
    k = tk.get(tkey(j), {})
    return {"text": k.get("say") or spoken(j["text"], lang, rules), "voice": j["voice"], "speed": round(BASE_SPEED * j["rate"] * k.get("tempo", 1) / j["pitch"], 4),
            "pitch": j["pitch"], "fx": j["fx"], "seed": k.get("seed", 1), "steps": k.get("steps", STEPS), "lang": lang}


def take_id(p):
    """Един и същ дубъл → един и същ ключ, независимо от кодирането."""
    raw = json.dumps([VERSION, FX.get(p["fx"], ""), p], ensure_ascii=False, sort_keys=True)
    return hashlib.sha1(raw.encode()).hexdigest()[:12] + ".mp3"


def filename(p):
    return hashlib.sha1(f"{take_id(p)} {BITRATE}".encode()).hexdigest()[:12] + ".mp3"


class Synth:
    def __init__(self, threads=2):
        os.environ["SUPERTONIC_INTRA_OP_THREADS"] = str(threads)
        os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
        import numpy as np
        from supertonic import TTS
        self.np, self.tts = np, TTS(auto_download=True)
        self.styles = {}

    def __call__(self, p):
        """→ моно float32 на 44,1 kHz, готово за кодиране."""
        np = self.np
        st = self.styles.setdefault(p["voice"], None) or self.tts.get_voice_style(voice_name=p["voice"])
        self.styles[p["voice"]] = st
        np.random.seed(p["seed"])  # един и същ seed → един и същ запис
        w, _ = self.tts.synthesize(p["text"], voice_style=st, lang=p["lang"], total_steps=p["steps"], speed=p["speed"], silence_duration=0.25)
        w = trim(np, w[0].astype(np.float32))
        if p["pitch"] != 1 or p["fx"]:
            af = ",".join(x for x in [f"asetrate={round(SR * p['pitch'])},aresample={SR}" if p["pitch"] != 1 else "", FX.get(p["fx"], "")] if x)
            w = trim(np, np.frombuffer(ff(["-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "pipe:0", "-af", af, "-f", "f32le", "-"], w.tobytes()), np.float32).copy())
        return level(np, w)


def ff(args, data=None):
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", *args], input=data, capture_output=True)
    if r.returncode:
        raise RuntimeError(r.stderr.decode()[-400:])
    return r.stdout


def trim(np, w):
    """Маха тишината в двата края (под -46 dB спрямо върха), оставя 30 ms начало и 90 ms край с плавно затихване."""
    n = SR // 100
    e = np.sqrt((w[: len(w) // n * n].reshape(-1, n) ** 2).mean(1))
    on = np.nonzero(e > np.abs(w).max() * 0.005)[0]
    if not len(on):
        return w
    w = w[max(0, on[0] * n - int(0.03 * SR)): (on[-1] + 1) * n + int(0.09 * SR)].copy()
    a, b = int(0.008 * SR), int(0.05 * SR)
    w[:a] *= np.linspace(0, 1, a)
    w[-b:] *= np.linspace(1, 0, b)
    return w


def loudness(np, w):
    """Интегрална сила по ITU-R BS.1770 (моно), LUFS."""
    from scipy.signal import lfilter
    x = lfilter([1.5308412300498355, -2.6509799951536985, 1.1690790799210682], [1, -1.6636551132560204, 0.7125954280732254], w)
    x = lfilter([1, -2, 1], [1, -1.9891696736297957, 0.9891990357870394], x)
    n = int(0.4 * SR)
    if len(x) < n:
        x = np.pad(x, (0, n - len(x)))
    p = np.array([(x[i:i + n] ** 2).mean() for i in range(0, len(x) - n + 1, n // 4)]) + 1e-12
    p = p[-0.691 + 10 * np.log10(p) > -70]
    g = -0.691 + 10 * np.log10(p.mean())
    p = p[-0.691 + 10 * np.log10(p) > g - 10]
    return -0.691 + 10 * np.log10(p.mean())


def level(np, w):
    """Една и съща сила за всички реплики: само усилване; ако единичен връх пречи, той се закръгля, без компресор."""
    w = w * 10 ** ((LOUDNESS - loudness(np, w)) / 20)
    top = 10 ** (PEAK / 20)
    if np.abs(w).max() > top:
        n = int(0.004 * SR)
        need = np.minimum(1, top / np.maximum(np.abs(w), 1e-9))
        from scipy.ndimage import minimum_filter1d, uniform_filter1d
        w = w * uniform_filter1d(minimum_filter1d(need, 2 * n + 1), n + 1)
    return np.clip(w, -top, top).astype(np.float32)


def encode(w, path):
    tmp = path.with_suffix(".part")
    ff(["-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "pipe:0", "-c:a", "libmp3lame", "-b:a", BITRATE, "-map_metadata", "-1", "-f", "mp3", str(tmp)], w.tobytes())
    tmp.replace(path)


# ---------- разпознаване ----------
class Ears:
    def __init__(self, model, threads=2):
        from faster_whisper import WhisperModel
        self.m = WhisperModel(model, device="cpu", compute_type="int8", cpu_threads=threads)

    def __call__(self, src, lang):
        """src: файл или масив на 44,1 kHz."""
        return self.text(self.pcm(src), lang)

    @staticmethod
    def pcm(src):
        import numpy as np
        a = ["-i", str(src)] if not hasattr(src, "tobytes") else ["-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "pipe:0"]
        return np.frombuffer(ff([*a, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], None if a[0] == "-i" else src.tobytes()), np.float32)

    def text(self, x, lang):
        """x: float32 на 16 kHz."""
        s, _ = self.m.transcribe(x, language=lang, beam_size=5, condition_on_previous_text=False, without_timestamps=True, temperature=0.0, max_new_tokens=min(440, 40 + int(len(x) / 16000 * 12)))
        return " ".join(q.text.strip() for q in s)


EN_NUM = {"15": "fifteen", "16": "sixteen", "40": "forty", "200": "two hundred", "300": "three hundred", "681": "six hundred and eighty one", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine", "10": "ten", "12": "twelve", "20": "twenty", "30": "thirty", "100": "hundred", "1000": "thousand"}
BG_NUM = {"15": "петнайсет", "16": "шестнайсет", "40": "четирийсет", "200": "двеста", "300": "триста", "681": "шестстотин осемдесет и първа", "1": "един", "2": "два", "3": "три", "4": "четири", "5": "пет", "6": "шест", "7": "седем", "8": "осем", "9": "девет", "10": "десет", "12": "дванайсет", "20": "двайсет", "30": "трийсет", "100": "сто", "1000": "хиляда"}


def words(s, lang):
    s = unicodedata.normalize("NFC", s.lower()).replace("’", "'").replace("ѝ", "и").replace("'", "")
    num = EN_NUM if lang == "en" else BG_NUM
    return " ".join(num.get(w, w) for w in re.sub(r"[^а-яa-z0-9]+", " ", s).split()).split()


def sound(s, lang):
    """Грубо как звучи: разпознавателят пише „Онгала“ и „просоту“, а това е същият изговор (редукция, обеззвучаване)."""
    s = " ".join(words(s, lang))
    if lang == "bg":
        s = re.sub(r"[бвгджз]\b", lambda m: "пфктшс"["бвгджз".index(m[0])], s).replace("щ", "шт").replace("ю", "йу").replace("я", "йа").replace("ь", "й")
        s = re.sub(r"(?<=[^аъоуеий ])й(?=[ау])", "", s.translate(str.maketrans("ъоеэы", "ауиии")))
    return re.sub(r"(.)\1+", r"\1", s.replace(" ", ""))


def edits(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        p, d[0] = d[0], i
        for j, y in enumerate(b, 1):
            p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (x != y))
    return d[-1]


def split_words(refs, hyp, lang):
    """Общо разпознаване на няколко записа → кои думи се падат на всеки (подравняване дума по дума)."""
    a = [(w, i) for i, r in enumerate(refs) for w in words(r, lang)]
    b = words(hyp, lang)
    d = [[i + j if not i or not j else 0 for j in range(len(b) + 1)] for i in range(len(a) + 1)]
    cost = lambda i, j: 0 if a[i][0] == b[j] else 0.5 if sound(a[i][0], lang) == sound(b[j], lang) else 1
    for i in range(len(a)):
        for j in range(len(b)):
            d[i + 1][j + 1] = min(d[i][j] + cost(i, j), d[i][j + 1] + 1, d[i + 1][j] + 1)
    out, i, j = [[] for _ in refs], len(a), len(b)
    while i or j:
        if i and j and d[i][j] == d[i - 1][j - 1] + cost(i - 1, j - 1):
            i, j = i - 1, j - 1
            out[a[i][1]].append(b[j])
        elif j and d[i][j] == d[i][j - 1] + 1:
            j -= 1
            out[a[max(0, i - 1)][1]].append(b[j])
        else:
            i -= 1
    return [" ".join(reversed(x)) for x in out]


def score(ref, hyp, lang):
    a, b, x, y = words(ref, lang), words(hyp, lang), sound(ref, lang), sound(hyp, lang)
    return {"w": edits(a, b), "n": len(a), "c": edits(x, y), "m": max(1, len(x))}
