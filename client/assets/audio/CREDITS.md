# Музика и звук
Записи (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/), прекодирани и изравнени по сила:
- „Long Road Ahead“, Kevin MacLeod (incompetech.com), ISRC USUAN1100588: заглавен екран. `music/long_road_ahead.mp3`
- „Black Vortex“, Kevin MacLeod (incompetech.com), ISRC USUAN1300037: бос (7/8). `music/black_vortex.mp3`
- „Volatile Reaction“, Kevin MacLeod (incompetech.com), ISRC USUAN1400039: бос (7/4). `music/volatile_reaction.mp3`

Източник: https://incompetech.com/music/royalty-free/. Лицензът изисква авторът да е посочен и в самата игра.

Музиката на местата, нощта и боя (`music/z_*.mp3`) е наша: оригинални композиции за „681: Земя на змейове“, без заети мелодии и без чужди записи на музика. Изсвирена е офлайн от `tools/music/` с проби на отделни тонове от свободни банки (самите банки не са в хранилището):
- Versilian Community Sample Library (VCSL), Sam Gossner и сътрудници, CC0 1.0: https://github.com/sgossner/VCSL (блокфлейти, окарина, саксело, арфа, стръмстик, псалтир, орган, стъклени чаши, звънчета, рамков барабан, дарбука, тимпани и други ударни)
- VSCO 2 Community Edition, Versilian Studios (Sam Gossner, Simon Dalzell, Elan Hickler/Soundemote), CC0 1.0: https://github.com/sgossner/VSCO-2-CE (флейта, обой, фагот, цигулка, щрайх, контрабас, рог, тромбон, големи барабани)
- MuseScore_General SoundFont, S. Christian Collins, MIT, по Fluid (R3) GM, Copyright © 2000-2002, 2008 Frank Wen, и Fluid (R3) Mono, Copyright © 2014-2017 Michael Cowgill, MIT: само „Choir Aahs“ и „Voice Oohs“ за тялото на хоровете
- Темите „izlyupvane“ и „polet“ (песента на змейчето) са изсвирени изцяло с MuseScore_General SoundFont (MIT, авторите по-горе; щрайхът и чинелите в нея са от VSCO-2-CE и VCSL, CC0): `python3 bank.py --gm`
- Гайдата, ручилото, гърленото пеене и отделните гласове в хора са смес от тези проби и наш синтез (`tools/music/engine.py`).

Синтезираната резерва на музиката, всички ефекти, животните и околните звуци са оригинални и се синтезират по време на игра от `client/js/audio/` (без външни проби).
