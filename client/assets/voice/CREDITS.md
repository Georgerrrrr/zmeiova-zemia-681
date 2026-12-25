# Говор
- Всички `*.mp3` са генерирани с `tools/voice/generate.py` (Piper TTS) от реплики в `shared/data`.
- Глас: **bg_BG-dimitar-medium** (Димитър), проект Piper / OHF-Voice. Набор от данни: https://github.com/OHF-Voice/voice-datasets, лиценз **CC0**.
- Модел: https://huggingface.co/rhasspy/piper-voices (bg/bg_BG/dimitar/medium). Донастроен от базовия модел rdh (nl_BE, данни CC0).
- Женските, старческите и чудовищните гласове са същият глас с променени височина, форманти и ехо (ffmpeg, rubberband).
- `manifest.json`: id на реплика (или `t:<хеш на текста>` за поздрави и куестове; `@f` = женски глас) → файл.
