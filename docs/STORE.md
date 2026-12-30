# Microsoft Store: какво се попълва

Пакетът идва от `.github/workflows/store.yml` (artifact „Microsoft-Store“). Версията му е 1.3.N за игра 0.3.N.

- **Category:** Games → Role playing. **Price:** Free. **Privacy policy:** https://priyateli-681.zmeiova-zemia.workers.dev/privacy
- **Search terms (до 7):** RPG, fantasy, multiplayer, folklore, Bulgaria, medieval, open world
- **Правила за поведение:** https://priyateli-681.zmeiova-zemia.workers.dev/rules (и в менюто на играта, и на началния екран)
- **Възрастова оценка (IARC), вярно за играта:** фентъзи насилие без кръв; играчите си пишат свободно в чат и се виждат (да); имена от играчите (да); докладване и заглушаване (да); споделяне на местоположение (не); покупки, хазарт, реклами (не).
- **Живо генериране с ИИ (11.16):** не. Гласовете и рисунките са направени предварително.
- **Картинки:** `store/` в частното хранилище: 8 кадъра 1920×1080, плакат 1440×2160, квадрат 1080×1080, икона 300×300, широка картина 1920×1080.
- **Други езици:** `docs/STORE-EZICI.md`.
- **runFullTrust, защо:** The game is a packaged Win32 (Electron) desktop application. It needs full trust to run its local game server, which lets players host a world for their friends.
- **Бележка за проверяващия:** The app opens in the language of Windows (English or Bulgarian); change it in Settings on the start screen. 1) On the start screen open "New account" and enter any name and password. The account is created on this computer, no email is asked. With internet access the app also registers the name with our friends list service. 2) To test without a server choose "Solo" and press "Play": a local world starts and works offline. 3) "Official world" is our shared online world. The first visit creates an account there with the same name; no second password is needed. If the button reads "Closed", that world is offline at the moment and everything else still works. 4) "With friends" starts a world on this computer and makes a temporary invite link with the bundled Cloudflare Tunnel client, which runs only in this mode. 5) Account deletion: click the account name on the start screen → "Delete account", or in the official world use Account on the hero screen. It needs the official world to be running. Players can write to each other in the text chat: click a player's name in the chat to mute or report them; the code of conduct is linked on the start screen and in the game menu. All speech is machine generated.

## Автоматично качване на новите версии
Готово е в `.github/workflows/store.yml`, но **още не е пробвано истински**: иска излязла първа версия. Щом „Инсталатор за Windows“ издаде версия, тя сама се сглобява, пробва се и се праща за проверка от Microsoft. Работи само за безплатни игри (официалните указания от 12.11.2025).

Официалният свят се зарежда от сървъра, затова там всички са с една и съща версия. Изостава само началният прозорец и играта сам, докато Microsoft провери.

**Веднъж, от собственика, след като първата версия излезе:**
1. Partner Center → Account settings → Tenants: свързване или създаване на Microsoft Entra ID.
2. entra.microsoft.com → App registrations → New registration, после Certificates & secrets → New client secret.
3. Partner Center → Account settings → User management → Microsoft Entra applications: добавяне на приложението с роля Manager.
4. GitHub → Settings → Secrets and variables → Actions. Secrets: `AZURE_AD_TENANT_ID`, `AZURE_AD_APPLICATION_CLIENT_ID`, `AZURE_AD_APPLICATION_SECRET`, `SELLER_ID`. Variables: `STORE_PRODUCT_ID` (Store ID на играта).

Тайните се въвеждат само там, никога в чат или файл. Client secret изтича и се подновява.

## English
**Short:** A role-playing adventure in the lands of Bulgaria, year 681: in a shared online world, alone or with friends.

The official world needs an internet connection and an account, which you can delete at any time while the world is running. It may be offline now and then; you can still play alone or with friends.

The year is 681. Khan Asparuh has crossed the Danube and a new country is being born. Dragons, samodivi and karakondzhuls still haunt its mountains.

Choose one of six peoples and six callings, explore a world shaped after the real map of Bulgaria, and grow from a barefoot newcomer into a hero in shining armour.

- Three ways to play: the official online world shared by all players, a world of your own that works offline, or a world you host for your friends
- Six classes with their own abilities and talents
- More than 150 quests, from the camp at Ongal to the dragon's nest on Musala
- Sixteen equipment slots; the clothes, armour and weapons you wear are visible on your hero
- Three dungeons, a cave to explore on foot, and bosses from Bulgarian folklore
- Crafting, gathering, building, riding and carts between the towns
- Four folk dances to join together, each with its own music and steps
- Free, with no ads and no purchases
- Bulgarian and English text and machine-generated voices

## Български
**Кратко:** Ролево приключение по българските земи през 681 година: в общ свят онлайн, сам или с приятели.

Официалният свят иска интернет и акаунт, който можеш да изтриеш по всяко време, докато светът работи. Понякога той може да е спрян; тогава пак играеш сам или с приятели.

Годината е 681. Хан Аспарух е преминал Дунава и се ражда нова държава. В планините ѝ още бродят змейове, самодиви и караконджули.

Избери един от шест рода и шест призвания, обиколи свят по истинската карта на България и израсни от бос новак до герой в блестяща броня.

- Три начина да играеш: в официалния свят онлайн, общ за всички играчи; в свой свят, който работи и без интернет; или в свят, който пускаш за приятели
- Шест призвания със свои умения и таланти
- Над 150 поръки, от стана в Онгъла до гнездото на змея на Мусала
- Шестнайсет места за снаряжение; дрехите, броните и оръжията се виждат върху героя
- Три подземия, пещера, в която влизаш пеша, и главатари от българските предания
- Занаяти, събиране, строеж, езда и коли между градовете
- Четири хора, на които се хващате заедно, всяко със своя музика и стъпки
- Безплатна, без реклами и без покупки
- Текст и машинно създадени гласове на български и английски

## Кадри
Осем PNG 1920×1080 от самата игра (`tools/gledki.cjs`, сцените `m_*`). Кадър 3 има две версии: `3-igra-bg.png` за българската страница и `3-igra-en.png` за всички останали. Седем са подредени сцени в истинския свят; кадър 3 е истински бой с герой, вдигнат до ниво 21. В кадър 1 земната вълна на огъня е скрита, а в английския кадър 3 чатът е изчистен и част от числата за щети са пропуснати.
