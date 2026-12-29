#!/usr/bin/env python3
"""Ударение на всяка дума в българските реплики → stress.bg.json {реплика: реплика със знак U+0301}.

    pip install onnxruntime numpy
    python tools/voice/stress.py --data ПАПКА      # ПАПКА: bgmstress-0.2.0-py3-none-any.whl (разопакован в lib/), stress_large.onnx, lexical_stress.sqlite

Източници, с които се прави таблицата (не влизат в хранилището):
- bgmstress large (MIT, Мони Дочев): https://huggingface.co/beleata74/bgmstress — избира според изречението;
- lexical_stress.sqlite от beleata74/BG-Stress-Accentor-Small-B-TTS: речник от bulgarian_dictionary и Wiktionary (CC BY-SA 4.0), само за сверка.
Редът: FIX по реплика (прочетено от човешко око по смисъл) → ALWAYS → say.json → bgmstress. Споровете с речника се печатат.
"""
import argparse, json, re, sqlite3, sys
from pathlib import Path

from lib import HERE, jobs, say_rules, spoken

V, A = "аеиоуъюя", "\u0301"
# дума → номер на ударената сричка; важи навсякъде
ALWAYS = {"козяка": 2, "подръка": 3, "четирийсет": 3, "четирийсетия": 3, "росина": 2, "мадара": 2, "водниците": 2, "мирът": 2, "мира": 2, "родът": 2, "чуваш": 1,
          "скалата": 2, "яде": 2, "свърши": 1, "прогони": 3, "мини": 2, "приведе": 3, "било": 2, "клони": 1, "събуди": 3, "тарбан": 2, "марена": 2, "кумиса": 2,
          "сухоземен": 3, "шестстотин": 2, "градоносен": 3, "дадоха": 1, "чукът": 1, "теофил": 2, "теофиле": 2}
# (част от репликата, дума) → сричка: заповеди и двусмислени форми, които моделът е решил погрешно
FIX = [("Сложи съчка", "сложи", 2), ("Сложи съчка", "говори", 3), ("Работи по това", "работи", 3), ("Говори тихо", "говори", 3), ("Говори бързо", "говори", 3), ("Говори малко", "говори", 3),
       ("Стъпи леко", "стъпи", 2), ("Стъпи по-близо", "стъпи", 2), ("Затвори след", "затвори", 3), ("Остави на олтара", "остави", 3), ("Остави едната", "остави", 3),
       ("Четири дъха", "дъха", 1), ("да ги събуди", "събуди", 2), ("Кой ще… води", "води", 1), ("Кой ще… даде", "даде", 2),
       ("Ще изпратя", "изпратя", 2)]
word = re.compile(r"[а-яѝ" + A + r"]+", re.I)
plain = lambda s: s.replace(A, "")
nv = lambda w: sum(c in V for c in w.lower())


def mark(w, n):
    k = [i for i, c in enumerate(w.lower()) if c in V][n - 1]
    return w[:k + 1] + A + w[k + 1:]


def syl(w):
    """Номер на ударената сричка в дума със знак; 0 = няма."""
    return nv(w[:w.index(A)]) if A in w else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", type=Path, required=True)
    a = ap.parse_args()
    sys.path.insert(0, str(a.data / "lib"))
    from bgmstress import Stress
    net = Stress("large", a.data, threads=2)
    db = sqlite3.connect(a.data / "lexical_stress.sqlite")
    rules, out, used, stat = say_rules("bg"), {}, set(), {"думи": 0, "сверени с речника": 0}
    for t in dict.fromkeys(j["text"] for j in jobs("bg")):
        said = spoken(t, "bg", rules)
        found = net.analyze(plain(said))
        guess = {}
        for f in found:
            guess.setdefault(plain(f["word"]).replace("\u0300", "").lower(), []).append(f["vowel"] + 1)

        def one(m):
            w = plain(m[0])
            l = w.lower()
            if nv(l) < 2:
                return w
            fix = next((i for i, (part, x, _) in enumerate(FIX) if x == l and part in t), None)
            r = db.execute("select common, proper from stress where word=?", (l,)).fetchone()
            d = {x % 32 for x in r if x} if r else set()
            q = guess.get(l) or []
            g = q.pop(0) if q else None
            n = FIX[fix][2] if fix is not None else ALWAYS.get(l) or syl(m[0]) or g or (min(d) if d else 0)
            if "Дадоха ме" in t and l == "мира": n = 2
            if fix is not None: used.add(fix)
            stat["думи"] += 1
            if not n:
                print("БЕЗ УДАРЕНИЕ", w, "|", t); return w
            if d and n not in d: print("спор с речника:", mark(l, n), "/", [mark(l, x) for x in d if x <= nv(l)], "|", t[:70])
            stat["сверени с речника"] += n in d
            return mark(w, n)
        out[t] = word.sub(one, said)
    for i, f in enumerate(FIX):
        if i not in used: print("неизползвано правило:", f)
    (HERE / "stress.bg.json").write_text(json.dumps(out, ensure_ascii=False, indent=0) + "\n", "utf-8")
    print(len(out), "реплики", stat)


if __name__ == "__main__":
    main()
