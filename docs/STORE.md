# Microsoft Store: какво се попълва

Пакетът идва от `.github/workflows/store.yml` (artifact „Microsoft-Store“). Версията му е 1.3.N за игра 0.3.N.

- **Category:** Games → Role playing. **Price:** Free. **Privacy policy:** https://github.com/Georgerrrrr/zmeiova-zemia-681/blob/main/docs/PRIVACY.md
- **runFullTrust, защо:** The game is a packaged Win32 (Electron) desktop application. It needs full trust to run its local game server, which lets players host a world for their friends.
- **Бележка за проверяващия:** Create any account name and password on the first screen (it is stored locally), then choose to play alone. No online account is needed. The optional "invite link" uses the bundled Cloudflare Tunnel client, started only when the player hosts a world for friends.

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
**Short:** A role-playing adventure in the lands of Bulgaria, year 681, alone or with friends.

The year is 681. Khan Asparuh has crossed the Danube and a new country is being born. Dragons, samodivi and kukeri still walk its mountains.

Choose one of six peoples and six callings, explore a world shaped after the real map of Bulgaria, and grow from a barefoot newcomer into a hero in shining armour.

- Six classes with their own abilities and talents
- Sixteen equipment slots, where every visible item changes how your hero looks
- Dungeons and bosses from Bulgarian folklore
- Crafting, gathering, building, mounts and town caravans
- Play alone, or host a world and invite your friends
- Free, with no ads and no purchases
- English and Bulgarian text and voices

## Български
**Кратко:** Ролево приключение по българските земи през 681 година, сам или с приятели.

Годината е 681. Хан Аспарух е преминал Дунава и се ражда нова държава. В планините ѝ още бродят змейове, самодиви и кукери.

Избери един от шест рода и шест призвания, обиколи свят по истинската карта на България и израсни от бос новак до герой в блестяща броня.

- Шест призвания със свои умения и таланти
- Шестнайсет места за предмети; всяка дреха се вижда върху героя
- Подземия и босове от българските предания
- Занаяти, събиране, строеж, коне и кервани между градовете
- Играй сам или пусни свят и покани приятели
- Безплатна, без реклами и без покупки
- Текст и гласове на български и английски
