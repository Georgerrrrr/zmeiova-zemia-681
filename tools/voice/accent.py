#!/usr/bin/env python3
"""Къде пада ударението в записа? Мерки по гласни и класификатор, обучен на самия синтезатор.

    python accent.py make  --work ПАПКА                 # всяка реплика с верни знаци (A) и с нарочно разместени (B)
    python accent.py feats --work ПАПКА --phon ПАПКА    # подравняване и мерки за A, B и сегашните записи (C)
    python accent.py judge --work ПАПКА                 # проверка на отделени реплики и списък на съмнителните в C

Подравняването е с wav2vec2-xlsr-53-espeak-cv-ft (Apache-2.0, ONNX). Мерки: траене, сила, височина и тембър на гласната спрямо репликата и думата.
Класификаторът учи от знака, който сме подали, затова мери дали записът звучи като вариант с ударение тук или там, НЕ дали се харесва на човек.
"""
import argparse, json, random, re, sys
from pathlib import Path

import numpy as np

from lib import HERE, OUT, SR, Ears, Synth, filename, jobs, plan, say_rules, takes
from stress import A, V, mark, nv, plain, syl, word

SETS = {"а": "a ɐ ʌ ə ɑ aː ɑː ä æ ɜ", "ъ": "ə ɐ ʌ ɜ ɨ a ɯ ɚ", "о": "o ɔ oː ɔː ʊ u ɒ o̞ oʊ", "у": "u ʊ uː o ʉ", "е": "ɛ e ɪ eː ɛː e̞ i ə eɪ", "и": "i ɪ iː e ᵻ ɨ y", "ю": "u ʊ uː ʉ ju", "я": "a ɐ ʌ ə æ aː ɑ ä ja ɛ",
        "б": "b p bʲ β", "в": "v f ʋ vʲ w β", "г": "ɡ k ɡʲ ɣ ɟ", "д": "d t dʲ ð t̪", "ж": "ʒ ʃ ʐ ʑ", "з": "z s zʲ", "й": "j i ɪ ʲ", "к": "k ɡ kʲ c", "л": "l ɫ ʎ w lː", "м": "m mʲ", "н": "n ŋ ɲ nʲ", "п": "p b pʲ",
        "р": "r ɾ rʲ ɹ", "с": "s z sʲ", "т": "t d tʲ t̪", "ф": "f v fʲ", "х": "x h χ ç xʲ", "ц": "ts tsʲ tsː", "ч": "tʃ tɕ tʃʲ", "ш": "ʃ ʒ ʂ ɕ", "щ": "ʃ tʃ ɕ", "ь": "j ʲ"}


class Aligner:
    def __init__(self, folder, threads=2):
        import onnxruntime as ort
        o = ort.SessionOptions()
        o.intra_op_num_threads = threads
        self.s = ort.InferenceSession(str(Path(folder) / "model_q4.onnx"), o, providers=["CPUExecutionProvider"])
        voc = json.loads((Path(folder) / "vocab.json").read_text("utf-8"))
        self.ids = {c: [voc[x] for x in v.split() if x in voc] for c, v in SETS.items()}

    def __call__(self, x, letters):
        """x: 16 kHz; → кадър (20 мс) на върха на всяка буква."""
        z = (x - x.mean()) / (x.std() + 1e-7)
        L = self.s.run(None, {self.s.get_inputs()[0].name: z[None].astype(np.float32)})[0][0].astype(np.float64)
        L -= L.max(1, keepdims=True)
        L -= np.log(np.exp(L).sum(1, keepdims=True))
        n, T = len(letters), len(L)
        E = np.full((T, 2 * n + 1), 0.0)
        E[:, 0::2] = L[:, [0]]
        for i, c in enumerate(letters):
            E[:, 2 * i + 1] = np.logaddexp.reduce(L[:, self.ids[c]], 1)
        E = np.maximum(E, -9)
        D, B = np.full(2 * n + 1, -np.inf), np.zeros((T, 2 * n + 1), np.int8)
        D[0], D[1] = E[0, 0], E[0, 1]
        for t in range(1, T):
            c = np.stack([D, np.r_[-np.inf, D[:-1]], np.r_[-np.inf, -np.inf, D[:-2]]])
            c[2, 0::2] = -np.inf  # прескача се само празно; еднакви съседни букви в текста вече са слети
            B[t] = c.argmax(0)
            D = c.max(0) + E[t]
        s = 2 * n if D[2 * n] > D[2 * n - 1] else 2 * n - 1
        path = [s]
        for t in range(T - 1, 0, -1):
            s -= B[t, s]
            path.append(s)
        path = np.array(path[::-1])
        peak = np.array([(lambda f: f[E[f, 2 * i + 1].argmax()] if len(f) else -1)(np.nonzero(path == 2 * i + 1)[0]) for i in range(n)])
        return peak, D.max() / T


def letters_of(text):
    """→ букви, за всяка гласна в многосрична дума: (думата, коя сричка), и дали думата е пред пауза."""
    L, info = [], []
    toks = list(word.finditer(text))
    for k, m in enumerate(toks):
        w, i = plain(m[0]).lower().replace("ѝ", "и"), 0
        last = k + 1 == len(toks) or bool(re.search(r"[.,!?…:;]", text[m.end():toks[k + 1].start()]))
        for c in w:
            if c not in SETS:
                continue
            if L and L[-1] == c:
                if c in V: i += 1; info[-1] = None
                continue
            L.append(c)
            i += c in V
            info.append((k, i, last) if c in V else None)
    return L, info, [(m[0], nv(m[0])) for m in toks]


def f0_track(x, hop=320, win=800):
    """Автокорелация, 60–500 Hz; NaN при беззвучно."""
    n = max(1, len(x) // hop)
    y = np.pad(x, (win // 2, win))
    F = np.lib.stride_tricks.sliding_window_view(y, win)[::hop][:n] * np.hanning(win)
    S = np.fft.irfft(np.abs(np.fft.rfft(F, 2048)) ** 2)[:, :270]
    W = np.fft.irfft(np.abs(np.fft.rfft(np.hanning(win), 2048)) ** 2)[:270]
    R = S / (S[:, :1] + 1e-9) * (W[0] / W)
    k = R[:, 32:266].argmax(1) + 32
    f = 16000 / k
    f[R[np.arange(n), k] < 0.5] = np.nan
    return f


def mel(x, hop=320, win=512, bands=14):
    n = max(1, len(x) // hop)
    F = np.lib.stride_tricks.sliding_window_view(np.pad(x, win), win)[win // 2::hop][:n] * np.hanning(win)
    P = np.abs(np.fft.rfft(F)) ** 2
    m = lambda f: 2595 * np.log10(1 + f / 700)
    e = 700 * (10 ** (np.linspace(m(150), m(6000), bands + 2) / 2595) - 1)
    f = np.fft.rfftfreq(win, 1 / 16000)
    B = np.maximum(0, np.minimum((f - e[:-2, None]) / (e[1:-1] - e[:-2])[:, None], (e[2:, None] - f) / (e[2:] - e[1:-1])[:, None]))
    return 10 * np.log10(P @ B.T + 1e-7)


def measure(al, x, text):
    """→ редове по гласни: {w, i, n, f:[мерки]} за думите с повече от една сричка."""
    L, info, W = letters_of(text)
    peak, conf = al(x, L)
    f0, M = f0_track(x), mel(x)
    T = min(len(f0), len(M))
    en = 10 * np.log10((10 ** (M[:T] / 10)).sum(1))
    vow = [j for j, c in enumerate(L) if c in V and peak[j] >= 0]
    base_f = np.nanmedian(f0) if np.isfinite(f0).any() else 150.0
    rows = {}
    for q, j in enumerate(vow):
        p = min(int(peak[j]), T - 1)
        a = peak[j - 1] if j and peak[j - 1] >= 0 else max(0, p - 4)
        b = peak[j + 1] if j + 1 < len(L) and peak[j + 1] >= 0 else min(T - 1, p + 5)
        s = slice(max(0, p - 1), min(T, p + 2))
        e = en[max(0, min(a + 1, p)): max(p + 1, b)].max()
        # траене на самата гласна: кадри около върха до 6 dB под него
        l = r = p
        while l > max(0, a) and en[l - 1] > e - 7: l -= 1
        while r < min(T - 1, b) and en[r + 1] > e - 7: r += 1
        g = f0[max(0, p - 2): p + 3]
        h = np.nanmedian(g) if np.isfinite(g).any() else np.nan
        rows[j] = [b - a, r - l + 1, e, 12 * np.log2(h / base_f) if np.isfinite(h) else np.nan, *(M[s].mean(0) - M[s].mean())]
    arr = np.array([rows[j] for j in vow]) if vow else np.zeros((0, 18))
    if not len(arr): return []
    arr[:, 0] = np.log(np.maximum(arr[:, 0], 1)); arr[:, 1] = np.log(arr[:, 1])
    arr[:, 2] -= np.median(arr[:, 2])
    out, by = [], {}
    for q, j in enumerate(vow):
        if info[j]: by.setdefault(info[j][0], []).append((q, j))
    for k, g in by.items():
        if W[k][1] < 2 or len(g) != W[k][1]: continue
        X = arr[[q for q, _ in g]]
        for u, (q, j) in enumerate(g):
            oth = np.delete(X, u, 0)
            rel = X[u] - np.nanmean(oth, 0) if np.isfinite(oth[:, 3]).any() else np.r_[X[u, :3] - oth[:, :3].mean(0), np.nan, X[u, 4:] - oth[:, 4:].mean(0)]
            out.append({"w": W[k][0], "k": k, "i": u + 1, "n": len(g), "conf": round(float(conf), 3),
                        "f": [*map(float, X[u]), *map(float, rel), "аъоуеиюя".index(L[j]), u, len(g), len(g) - u, float(info[j][2])]})
    return out


def tasks(work):
    """Записите: (набор, номер, реплика, план с подадения текст, верният текст)."""
    good, rules, tk = json.loads((HERE / "stress.bg.json").read_text("utf-8")), say_rules("bg"), takes("bg")
    for n, j in enumerate(jobs("bg")):
        p, t = plan(j, "bg", rules, tk), good[j["text"]]
        r = random.Random(n)

        def shift(m):
            w, k = m[0], nv(m[0])
            return w if k < 2 or A not in w or r.random() < 0.5 else mark(plain(w), r.choice([x for x in range(1, k + 1) if x != syl(w)]))
        yield n, j, p, t, word.sub(shift, t)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("what", choices=["make", "feats", "judge"])
    ap.add_argument("--work", type=Path, required=True)
    ap.add_argument("--phon", type=Path)
    ap.add_argument("--every", type=int, default=3, help="за обучението стига всяка трета реплика")
    a = ap.parse_args()
    a.work.mkdir(parents=True, exist_ok=True)
    T = list(tasks(a.work))
    if a.what == "make":
        S = Synth(2)
        for n, j, p, good, bad in T[::a.every]:
            for s, t in (("A", good), ("B", bad)):
                f = a.work / f"{s}{n}.npy"
                if not f.exists():
                    np.save(f, Ears.pcm(S({**p, "text": t})).astype(np.float16))
            if n % 50 == 0: print(n, flush=True)
    elif a.what == "feats":
        al, out = Aligner(a.phon), []
        for n, j, p, good, bad in T:
            for s, t in (("A", good), ("B", bad), ("C", good)):
                if s != "C" and not (a.work / f"{s}{n}.npy").exists(): continue
                x = Ears.pcm(OUT / "bg" / filename(p)) if s == "C" else np.load(a.work / f"{s}{n}.npy").astype(np.float32)
                try:
                    out += [{"s": s, "job": n, **r} for r in measure(al, x, t)]
                except Exception as e:
                    print("пропуск", s, n, repr(e)[:100])
            if n % 50 == 0: print(n, len(out), flush=True)
        (a.work / "feats.json").write_text(json.dumps(out, ensure_ascii=False), "utf-8")
    else:
        judge(a, T)


def judge(a, T):
    from sklearn.ensemble import HistGradientBoostingClassifier
    R = json.loads((a.work / "feats.json").read_text("utf-8"))
    X = np.array([r["f"] for r in R], float)
    y = np.array([syl(r["w"]) == r["i"] for r in R])
    fold = np.array([hash_text(T[r["job"]][1]["text"]) % 5 for r in R])
    s = np.array([r["s"] for r in R])
    P = np.zeros(len(R))
    for k in range(5):  # репликата, която се съди, никога не е в обучението, с никой глас
        m = HistGradientBoostingClassifier(max_iter=300, learning_rate=0.07, l2_regularization=1.0, categorical_features=[36], random_state=1)
        tr = (s != "C") & (fold != k)
        m.fit(X[tr], y[tr])
        P[fold == k] = m.decision_function(X[fold == k])
    W = {}
    for r, p in zip(R, P):
        W.setdefault((r["s"], r["job"], r["k"]), []).append((r["i"], p, r))
    res = []
    for (s_, n, k), g in W.items():
        z = np.exp([p - max(q for _, q, _ in g) for _, p, _ in g]); z /= z.sum()
        res.append({"s": s_, "job": n, "k": k, "w": g[0][2]["w"], "want": syl(g[0][2]["w"]), "got": g[int(z.argmax())][0], "p": float(z.max()), "pw": float(z[[i for i, _, _ in g].index(syl(g[0][2]["w"]))]) if syl(g[0][2]["w"]) else 0.0})
    for s_ in "AB":
        q = [r for r in res if r["s"] == s_]
        print(s_, "думи", len(q), "познато ударение", round(np.mean([r["got"] == r["want"] for r in q]), 4), "при сигурност над 0,9:", round(np.mean([r["got"] == r["want"] for r in q if r["p"] > .9]), 4), "дял", round(np.mean([r["p"] > .9 for r in q]), 3))
    (a.work / "judge.json").write_text(json.dumps(res, ensure_ascii=False), "utf-8")
    C = [r for r in res if r["s"] == "C"]
    print("C думи", len(C), "различно", sum(r["got"] != r["want"] for r in C), "сигурно (>0,9)", sum(r["got"] != r["want"] and r["p"] > .9 for r in C))


def hash_text(t):
    import zlib
    return zlib.crc32(t.encode())


if __name__ == "__main__":
    main()
