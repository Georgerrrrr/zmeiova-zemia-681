#!/usr/bin/env python3
"""OmniVoice-BG → ctranslate2 int8 без torch и без да пази 3,3 GB на диска: тензорите се четат направо от huggingface.co с Range.

    python omni_convert.py ИЗХОДНА_ПАПКА     # остават около 0,7 GB

САМО ЗА ВЪТРЕШНА ПРОБА: основата k2-fsa/OmniVoice е с лиценз CC-BY-NC (виж docs/ЗВУК.md). Моделът не влиза в хранилището.
"""
import json, struct, subprocess, sys, tempfile
from pathlib import Path

import numpy as np
from ctranslate2.converters.converter import Converter
from ctranslate2.converters.omnivoice import make_spec
from ctranslate2.specs.omnivoice_codec_spec import OmniVoiceAudioDecoderSpec

HF = "https://huggingface.co/"
LM, BASE = HF + "preslaff/omnivoice-bg/resolve/main/", HF + "k2-fsa/OmniVoice/resolve/main/"
KINDS = {"F32": np.float32, "F16": np.float16, "I64": np.int64}


def get(url, a=None, b=None):
    r = ["-r", f"{a}-{b}"] if a is not None else []
    return subprocess.run(["curl", "-sSfL", "--retry", "4", *r, url], check=True, capture_output=True).stdout


class Remote:
    """Един safetensors файл; тежестите се теглят на парчета по 64 MB."""
    def __init__(self, url):
        self.url = url
        n = struct.unpack("<Q", get(url, 0, 7))[0]
        self.head = json.loads(get(url, 8, 7 + n))
        self.base = 8 + n
        self.names = sorted((k for k in self.head if k != "__metadata__"), key=lambda k: self.head[k]["data_offsets"][0])
        self.block = (0, b"")

    def __call__(self, name):
        h = self.head[name]
        a, b = h["data_offsets"]
        s, d = self.block
        if not (s <= a and b <= s + len(d)):
            end = min(max(b, a + (64 << 20)), max(self.head[k]["data_offsets"][1] for k in self.names))
            self.block = s, d = a, get(self.url, self.base + a, self.base + end - 1)
        return np.frombuffer(d[a - s: b - s], KINDS[h["dtype"]]).reshape(h["shape"]).astype(np.float32)


class Conv(Converter):
    def _load(self):
        cfg = json.loads(get(LM + "config.json"))
        lm = Remote(LM + "model.safetensors")
        w = {k: lm(k) for k in lm.names}  # наред по отместване, за да не се тегли два пъти
        spec = make_spec(cfg, w.__getitem__)
        cc = json.loads(get(BASE + "audio_tokenizer/config.json"))
        rd = Remote(BASE + "audio_tokenizer/model.safetensors")
        hop, sr = int(np.prod(cc["acoustic_model_config"]["upsampling_ratios"])), cc.get("sample_rate", 24000)
        spec._config.sample_rate, spec._config.frame_rate = sr, sr // hop
        spec.audio_decoder = OmniVoiceAudioDecoderSpec(cc, rd, cfg.get("num_audio_codebook", 8))
        self.tmp = tempfile.TemporaryDirectory()
        for n in ("tokenizer.json", "tokenizer_config.json"):
            p = Path(self.tmp.name) / n
            p.write_bytes(get(LM + n))
            spec.register_file(str(p))
        return spec


if __name__ == "__main__":
    Conv().convert(sys.argv[1], quantization="int8", force=True)
