# Говор

**Целият говор в играта е машинно генериран (синтетичен). Не са използвани записи или гласове на актьори.**
**All speech in this game is machine generated (synthetic). No recordings of voice actors are used.**

- Записите в `bg/` и `en/` са направени с `tools/voice/generate.py` от репликите в `shared/data`.
- Модел: **Supertonic 3**, Supertone Inc., © 2026. https://huggingface.co/Supertone/supertonic-3
- Лиценз на модела: **BigScience Open RAIL-M** (https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE). Лицензът иска да се казва, че съдържанието е машинно генерирано, и ограничава употребите по приложение А. Кодът на библиотеката `supertonic` е с лиценз MIT: https://github.com/supertone-inc/supertonic
- Гласове: вградените M1–M5 и F1–F5. Кой герой с кой глас говори, е в `client/js/audio/cast.js`.
- Обработка: изрязана тишина в краищата и еднаква сила (−16 LUFS). Само чудовищата са леко понижени и с тихо ехо (ffmpeg).
- `bg/manifest.json`, `en/manifest.json`: id на реплика (`id@глас` за общите, `t:<хеш на текста>` за поздрави и куестове, `@f` = женски глас) → файл.
