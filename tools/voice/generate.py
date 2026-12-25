#!/usr/bin/env python3
"""Генерира българските реплики на играта (mp3) с Piper, глас bg_BG-dimitar-medium.

    pip install piper-tts            # нужни са и node >= 20, и ffmpeg (с libmp3lame, rubberband)
    python tools/voice/generate.py --model ПЪТ/bg_BG-dimitar-medium.onnx

Моделът не се сваля автоматично: https://huggingface.co/rhasspy/piper-voices (bg/bg_BG/dimitar/medium).
Женските, старческите и чудовищните гласове се получават от същия глас с промяна на тона и формантите.
Повторно пускане прави само новите и променените реплики и маха остарелите файлове.
"""
import argparse, hashlib, json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / "client" / "assets" / "voice"
VERSION = "1"  # смени, ако промениш обработката: всичко се прави наново
SR = 22050
FX = {
    "cave": ",aecho=0.85:0.6:55|97|160:0.28|0.2|0.12,bass=g=4:f=130",
    "ghost": ",aecho=0.8:0.7:90|180|290:0.4|0.28|0.18,highpass=f=160,tremolo=f=5:d=0.3",
}


def filters(job):
    """Височина (rubberband, с пазене на формантите) + отделно преместване на формантите (asetrate + atempo)."""
    f, p = job["formant"], job["pitch"]
    chain = []
    if abs(p / f - 1) > 0.01:
        chain.append(f"rubberband=pitch={p / f:.4f}:formant=preserved:pitchq=quality")
    if abs(f - 1) > 0.01:
        chain += [f"asetrate={round(SR * f)}", f"aresample={SR}", f"atempo={1 / f:.4f}"]
    chain.append("highpass=f=70")
    if job["sex"] == "f":
        chain.append("equalizer=f=220:t=q:w=1:g=-2,equalizer=f=3000:t=q:w=1:g=2")
    tail = FX.get(job["fx"], "")
    chain.append("silenceremove=start_periods=1:start_threshold=-48dB")
    body = ",".join(chain) + (",apad=pad_dur=0.5" if tail else "") + tail
    return body + ",acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120,loudnorm=I=-18:TP=-2:LRA=9,aresample=" + str(SR)


def digest(job, model):
    raw = json.dumps([VERSION, model, job["text"], job["sex"], job["pitch"], job["formant"], job["rate"], FX.get(job["fx"], "")], ensure_ascii=False)
    return hashlib.sha1(raw.encode()).hexdigest()[:12]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", required=True, help="път до .onnx (до него трябва да има .onnx.json)")
    ap.add_argument("--groups", default="npc,mob,self,greeting,quest", help="кои групи да се озвучат")
    ap.add_argument("--bitrate", default="32k")
    ap.add_argument("--limit", type=int, default=0, help="само първите N (проба; не чисти стари файлове)")
    ap.add_argument("--dry-run", action="store_true", help="само показва какво би направил")
    a = ap.parse_args()

    jobs = json.loads(subprocess.run(["node", str(HERE / "extract.mjs")], check=True, capture_output=True, text=True).stdout)
    groups = set(a.groups.split(","))
    jobs = [j for j in jobs if j["group"] in groups]
    if a.limit:
        jobs = jobs[: a.limit]
    OUT.mkdir(parents=True, exist_ok=True)
    name = Path(a.model).stem
    manifest, todo = {}, {}
    for j in jobs:
        f = f"{digest(j, name)}.mp3"
        manifest[j["key"]] = f
        if not (OUT / f).exists():
            todo[f] = j
    print(f"{len(jobs)} реплики, {len(todo)} за правене, {sum(len(j['text']) for j in jobs)} знака")
    if a.dry_run:
        return
    if todo:
        from piper_tts import PiperVoice, SynthesisConfig
        voice = PiperVoice.load(a.model)
        if voice.config.sample_rate != SR:
            sys.exit(f"Очаквах {SR} Hz, моделът е {voice.config.sample_rate}")

        def encode(f, pcm, job):
            tmp = OUT / (f + ".part")
            r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "pipe:0", "-af", filters(job),
                                "-ac", "1", "-c:a", "libmp3lame", "-b:a", a.bitrate, "-map_metadata", "-1", "-f", "mp3", str(tmp)], input=pcm, capture_output=True)
            if r.returncode:
                raise RuntimeError(f"{job['key']}: {r.stderr.decode()[-400:]}")
            tmp.replace(OUT / f)

        with ThreadPoolExecutor(3) as ex:
            futs = []
            for n, (f, j) in enumerate(todo.items(), 1):
                cfg = SynthesisConfig(length_scale=1 / j["rate"], sentence_silence=0.22)
                pcm = b"".join(c.audio_int16_bytes for c in voice.synthesize(j["text"], cfg))
                futs.append(ex.submit(encode, f, pcm, j))
                if n % 25 == 0:
                    print(f"  {n}/{len(todo)}", flush=True)
            for x in futs:
                x.result()
    if not a.limit:
        keep = set(manifest.values())
        for p in OUT.glob("*.mp3"):
            if p.name not in keep:
                p.unlink()
        for p in OUT.glob("*.part"):
            p.unlink()
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=0, sort_keys=True) + "\n", encoding="utf-8")
    print(f"Готово: {len(set(manifest.values()))} файла, {sum(p.stat().st_size for p in OUT.glob('*.mp3')) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
