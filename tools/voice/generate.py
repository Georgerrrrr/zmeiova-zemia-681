#!/usr/bin/env python3
"""Озвучава играта (mp3, 44,1 kHz, моно) със Supertonic 3 (OpenRAIL-M). Гласовете са разпределени в client/js/audio/cast.js.

    pip install supertonic scipy faster-whisper       # нужни са и node >= 20, и ffmpeg с libmp3lame
    python tools/voice/generate.py --lang bg          # прави само новите и променените реплики, маха излишните
    python tools/voice/check.py --lang bg --fix 4     # разпознава всичко и презаписва неясните

Моделът (около 400 MB) се сваля сам в ~/.cache/supertonic3. Избраните дубли са в takes.<език>.json, изговорът на особени думи в say.json.
"""
import argparse, json, time
from multiprocessing import Pool
from pathlib import Path

from lib import OUT, Synth, encode, filename, jobs, plan, say_rules, takes

S = None


def init(threads):
    global S
    S = Synth(threads)


def one(x):
    p, path = x
    encode(S(p), path)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--lang", required=True, choices=["bg", "en"])
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--threads", type=int, default=2, help="нишки на процес")
    ap.add_argument("--keys", type=Path, help="файл с ключове, по един на ред: прави само тях; останалите чакат без глас")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    out, rules, tk = OUT / a.lang, say_rules(a.lang), takes(a.lang)
    out.mkdir(parents=True, exist_ok=True)
    js, manifest, todo = jobs(a.lang), {}, {}
    only = set(a.keys.read_text("utf-8").split()) if a.keys else None
    for j in js:
        p = plan(j, a.lang, rules, tk)
        f = filename(p)
        manifest.update({k: f for k in j["keys"]})
        if not (out / f).exists() and (only is None or only & set(j["keys"])):
            todo[f] = (p, out / f)
    print(f"{a.lang}: {len(js)} записа, {len(manifest)} ключа, {len(todo)} за правене", flush=True)
    if a.dry_run:
        return
    t = time.time()
    if todo:
        with Pool(min(a.workers, len(todo)), init, (a.threads,)) as pool:
            for n, _ in enumerate(pool.imap_unordered(one, todo.values()), 1):
                if n % 50 == 0:
                    print(f"  {n}/{len(todo)}  {time.time() - t:.0f} сек", flush=True)
    manifest = {k: f for k, f in manifest.items() if (out / f).exists()}  # ключ без запис: играта пада към гласа на системата
    keep = set(manifest.values())
    for p in [*out.glob("*.mp3"), *out.glob("*.part")]:
        if p.name not in keep:
            p.unlink()
    (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=0, sort_keys=True) + "\n", "utf-8")
    print(f"Готово за {time.time() - t:.0f} сек: {len(keep)} файла, {sum(p.stat().st_size for p in out.glob('*.mp3')) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
