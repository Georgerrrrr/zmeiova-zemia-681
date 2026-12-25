#!/usr/bin/env python3
"""Проверява говора: разпознава всеки запис (Whisper) и го сравнява с текста; с --fix презаписва неясните.

    python tools/voice/check.py --lang bg                 # само отчет
    python tools/voice/check.py --lang bg --fix 6         # до 6 нови дубъла за неясните, най-добрият отива в takes.<език>.json
    python tools/voice/generate.py --lang bg              # после: записва избраните дубли

Отчетът дава две числа: сгрешени думи (WER) и „по звук“ (без разлики само в правописа: Онгъла/Онгала).
Разпознавателят също греши: на 40 изречения от живи хора (FLEURS bg) същият модел има 10,9% сгрешени думи.
Кратките викове и старинните имена той бърка и при ясен запис, затова останалото след --fix се преглежда на ръка.
"""
import argparse, json, time
from multiprocessing import Pool
from pathlib import Path

from lib import OUT, Ears, Synth, filename, jobs, plan, save_takes, say_rules, score, split_words, take_id, takes, tkey

MODEL = "deepdml/faster-whisper-large-v3-turbo-ct2"
E = S = None


def init(model, threads, synth):
    global E, S
    E = Ears(model, threads)
    S = Synth(threads) if synth else None


def hear(pack):
    """Няколко кратки записа в един прозорец от 30 сек; който не излезе точен, се слуша и сам."""
    import numpy as np
    x = [E.pcm(OUT / lang / f) for _, f, _, lang in pack]
    gap, out = np.zeros(11200, np.float32), []
    joint = split_words([t for _, _, t, _ in pack], E.text(np.concatenate([y for w in x for y in (w, gap)]), pack[0][3]), pack[0][3]) if len(pack) > 1 else [None]
    for (key, _, text, lang), w, t in zip(pack, x, joint):
        if t is None or score(text, t, lang)["c"]:
            t = E.text(w, lang)
        out.append((key, {"hyp": t, **score(text, t, lang)}))
    return out


def packs(todo, lang):
    out, cur, size = [], [], 0.0
    for x in todo.values():
        sec = (OUT / lang / x[1]).stat().st_size / 16000 + 0.7
        if cur and size + sec > 28:
            out.append(cur)
            cur, size = [], 0.0
        cur.append(x)
        size += sec
    return out + ([cur] if cur else [])


def retake(x):
    """Нови дубли: друг seed, после по-бавно и с повече стъпки. Спира при точно съвпадение по звук и дума."""
    j, p, best, n, lang = x
    first, found = (best["c"], best["w"]), None
    for i in range(n):
        q = {**p, "seed": p["seed"] + 1 + i, "steps": 16 if i % 3 else 24, "speed": round(p["speed"] * (1, 0.95, 0.9)[i % 3], 4)}
        t = E(S(q), lang)
        r = {"hyp": t, **score(j["text"], t, lang)}
        if (r["c"], r["w"]) < (best["c"], best["w"]):
            best, found = r, {"seed": q["seed"], "steps": q["steps"], "tempo": round(q["speed"] / p["speed"], 3)}
        if best["c"] == 0 and best["w"] == 0:
            break
    return j, found, best, first


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--lang", required=True, choices=["bg", "en"])
    ap.add_argument("--fix", type=int, default=0, metavar="N")
    ap.add_argument("--min", type=float, default=0.0, help="презаписва само при по-голяма грешка по звук (0..1)")
    ap.add_argument("--keys", type=Path, help="файл с ключове, по един на ред: слуша и презаписва само тях")
    ap.add_argument("--model", default=MODEL)
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--threads", type=int, default=2)
    ap.add_argument("--cache", default=str(Path.home() / ".cache" / "runheim-voice"), help="запазени разпознавания")
    ap.add_argument("--show", type=int, default=40, help="колко от най-лошите да покаже")
    a = ap.parse_args()
    js, rules, tk = jobs(a.lang), say_rules(a.lang), takes(a.lang)
    if a.keys:
        only = set(a.keys.read_text("utf-8").split("\n"))
        js = [j for j in js if only & set(j["keys"])]
    cf = Path(a.cache) / f"heard.{a.lang}.json"
    cf.parent.mkdir(parents=True, exist_ok=True)
    heard = json.loads(cf.read_text("utf-8")) if cf.exists() else {}
    items = [(j, plan(j, a.lang, rules, tk)) for j in js]
    items = [(j, p, take_id(p)) for j, p in items]
    todo = {f: (f, filename(p), j["text"], a.lang) for j, p, f in items if f not in heard}
    t0 = time.time()
    if todo:
        with Pool(min(a.workers, len(todo)), init, (a.model, a.threads, False)) as pool:
            n = 0
            for r in pool.imap_unordered(hear, packs(todo, a.lang)):
                heard.update(r)
                n += len(r)
                if n % 25 < len(r):
                    cf.write_text(json.dumps(heard, ensure_ascii=False), "utf-8")
                    print(f"  {n}/{len(todo)}  {time.time() - t0:.0f} сек", flush=True)
    for j, p, f in items:  # сметката винаги е по днешните правила
        heard[f] = {"hyp": heard[f]["hyp"], **score(j["text"], heard[f]["hyp"], a.lang)}
    cf.write_text(json.dumps(heard, ensure_ascii=False), "utf-8")
    report(items, heard, a.show)
    if not a.fix:
        return
    bad = [(j, p, heard[f], a.fix, a.lang) for j, p, f in items if heard[f]["c"] / heard[f]["m"] > a.min]
    print(f"Презаписвам {len(bad)}", flush=True)
    better = 0
    with Pool(min(a.workers, max(1, len(bad))), init, (a.model, a.threads, True)) as pool:
        for n, (j, found, r, first) in enumerate(pool.imap_unordered(retake, bad), 1):
            if found:
                k = tk.setdefault(tkey(j), {})
                found["tempo"] = round(found["tempo"] * k.get("tempo", 1), 3)
                k.update(found)
                if k["tempo"] == 1:
                    k.pop("tempo")
                better += 1
                save_takes(a.lang, tk)
            if n % 20 == 0:
                print(f"  {n}/{len(bad)}  по-добри {better}  {time.time() - t0:.0f} сек", flush=True)
    print(f"По-добри дубли: {better}. Сега пусни generate.py --lang {a.lang}")


def report(items, heard, show):
    def line(name, L):
        w, n, c, m = (sum(heard[f][k] for _, _, f in L) for k in "wncm")
        exact = sum(heard[f]["c"] == 0 for _, _, f in L)
        print(f"{name:10} {len(L):4} записа  сгрешени думи {w / n:6.1%}  по звук (знаци) {c / m:6.1%}  напълно разпознати {exact / len(L):.0%}")
    line("общо", items)
    for key in ("group", "voice"):
        for g in sorted({j[key] for j, _, _ in items}):
            line(g, [x for x in items if x[0][key] == g])
    worst = sorted(items, key=lambda x: -heard[x[2]]["c"] / heard[x[2]]["m"])[:show]
    for j, _, f in worst:
        if heard[f]["c"]:
            print(f"{heard[f]['c'] / heard[f]['m']:.2f} {j['voice']} {j['keys'][0]} | {j['text']} | {heard[f]['hyp']}")


if __name__ == "__main__":
    main()
