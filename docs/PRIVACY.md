# Поверителност: 681: Земя на змейове

*Обновено на 30 декември 2026. The English text is below.*

681: Земя на змейове е безплатна игра. В нея няма реклами, покупки, статистика или проследяване. Издател: RAYNINO. В Microsoft Store играта е „681: Land of Dragons“. Връзка с нас: zemya681@agentmail.to. Писмата до този адрес и адресът, от който пишеш, се пазят от услугата AgentMail (САЩ), за да ти отговорим. Можеш да поискаш да ги изтрием.

## Какво остава на твоя компютър
- Името на акаунта, героите, твоите светове и настройките. Паролата не се пази: има само разбъркан отпечатък, по който тя се проверява. Избереш ли да те помни, ключът за вход се пази шифрован от системата.
- Докладите, пратени от твоя свят: до 90 дни, най-много 300.
- Останалото стои, докато не го изтриеш. Героите се трият в играта. При версията, свалена от GitHub, премахването на играта от Windows не изтрива тези файлове: изтрий сам папката `%APPDATA%\Zemia681`. При версията от Microsoft Store Windows може да я изтрие заедно с играта.

## Когато играеш в свят на приятел
Светът е на неговия компютър. Той получава името на акаунта, данните за вход, героите ти и съобщенията ти в чата и може да види IP адреса ти. Пази името, отпечатък на паролата или на ключа за вход и героите, докато не изтрие света си. От приложението паролата ти не се праща, освен ако в този свят имаш по-стар акаунт с парола: тогава я въвеждаш веднъж. От браузър паролата се праща. Затова ползвай парола, която нямаш другаде, и влизай при хора, на които вярваш.

**Временен линк.** Домакинът може да направи линк за покана. Тогава връзката минава през Cloudflare ([тяхната политика](https://www.cloudflare.com/privacypolicy/)). Линкът спира, когато светът спре. При влизане през списъка с приятели играта опитва и пряка връзка между двата компютъра. Тогава двамата могат да видят IP адресите си, а сървъри на Cloudflare и Google помагат на компютрите да се намерят и също виждат адреса.

## Официален свят
Държим го ние и връзката минава през Cloudflare. Още щом отвориш приложението, преди да влезеш в акаунт, и докато началният екран е отворен, то пита наша услуга в Cloudflare дали този свят работи. Затова Cloudflare вижда IP адреса ти, дори да не играеш там. Име или акаунт не се праща. На сървъра се пазят:

| Какво | Колко време |
|---|---|
| Акаунтът: име, отпечатък на паролата или на ключа за вход, кога е направен | докато не го изтриеш |
| Героите: име, вид, ниво, вещи, злато, поръки, място | докато не ги изтриеш |
| История на героите (копие най-много веднъж на час и преди изтриване), за да поправим загуба | 30 дни |
| Резервни копия на целия свят (на 6 часа, при пускане и при спиране) | последните 28, обикновено около седмица; докато сървърът работи, не повече от 30 дни |
| Дневник на сървъра: името на героя и денят и часът, в който влиза и излиза. Стои в прозореца и във файл на компютъра на сървъра | без определен срок: при пускане файл над 5 MB се заменя с нов и се пази само един предишен |
| IP адресът: само в паметта, за да спираме налучкване на пароли, твърде много връзки и твърде много нови акаунти | до спирането или обновяването на сървъра |

Приложението изпраща и героите от другите ти светове, но този сървър не ги приема и не ги пази. Чатът не се записва. Другите играчи виждат героя ти и каквото пишеш.

**Как да изтриеш акаунта си.** Влез в официалния свят. На екрана с героите натисни „Акаунт“, а ако вече играеш, отвори Меню → Настройки → Акаунт. Напиши паролата си и потвърди. Акаунтът, героите и историята им изчезват веднага от играта и от записите в базата. Следи от тях може да останат известно време в служебните файлове на базата, докато тя ги презапише. В по-старите резервни копия остават, докато копията не се сменят (виж таблицата). Върнем ли старо копие, изтритите акаунти се махат от него. За това пазим без срок списък с отпечатъци и час на изтриване, без имена. Докладите, редовете в дневника на сървъра и списъкът с приятели не се изтриват с акаунта. Изтриеш ли само един герой, копията му в историята стоят до 30 дни.

## Списък с приятели
Когато влезеш в акаунта си в приложението, то се свързва с нашата услуга в Cloudflare. Там се пазят името на акаунта, отпечатък на ключ, изведен от паролата, кога е направен записът, кои са ти приятели и поканите. Кодовете за покана важат до 7 дни. Кодът на картичката със змейчето важи, докато не го отмениш или не изтриеш името си. Срещу злоупотреби се пази и отпечатък на IP адреса: докато си свързан, а при нов запис до следващите дни. Приятелите ти виждат дали си в играта, името и нивото на героя ти, пуснал ли си свят и линка към него.

Приятел се маха от началния екран. **Да изтриеш всичко:** начален екран → Настройки → „Списък с приятели“ → Изтрий. Изтриват се името ти, приятелствата и поканите, а приложението спира да се свързва със списъка, докато не го включиш пак. Дотогава името и списъкът се пазят без срок. За да не се представи друг за теб, една година пазим отпечатък на изтритото име и на ключа ти: през това време само ти можеш да го вземеш пак. Cloudflare може да пази резервно копие на тази база до 30 дни.

## Доклади за проблеми (F2)
Нищо не се праща, докато не напишеш доклад и не натиснеш „Изпрати“. Докладваш ли играч, прилагат се и последните до осем реда, които той е написал в чата пред теб. В него влизат текстът ти, снимка на екрана (ако я оставиш), името, родът, класът, нивото, мястото и поръките на героя, целта му и технически данни: версия, видеокарта, размер на екрана, скорост, забавяне, език, последни грешки и час. От техническите данни махаме адреси в интернет и потребителското име в пътищата към файлове. Твоя текст и снимката не променяме: не пиши и не снимай там лични данни.

- От твой свят или свят на приятел: копие остава на компютъра на домакина, а докладът се праща през Cloudflare в частно хранилище в GitHub.
- От официалния свят: остава на неговия сървър.
- Пазят се 90 дни, после се трият сами. На компютър, който е спрян, това става при следващото пускане на играта или сървъра. Частното хранилище пази и история на промените: в нея изтрит доклад може да остане по-дълго. За да изтрием твой доклад по-рано, прати ни номера му.

## Обновяване
Версията от Microsoft Store се обновява от Microsoft. Версията от GitHub проверява там за нови версии, затова GitHub вижда IP адреса ти.

## Споделяне
Не продаваме данните ти и не ги даваме за реклама. Минават само през изброените тук услуги.

---

# Privacy: 681: Land of Dragons

*Updated on 30 December 2026.*

681: Land of Dragons is a free game. It has no ads, purchases, analytics or tracking. Publisher: RAYNINO. Contact: zemya681@agentmail.to. Messages sent there, and the address you write from, are stored by the AgentMail service (USA) so that we can answer you. You can ask us to delete them.

## What stays on your computer
- Your account name, heroes, your own worlds and settings. Your password is not stored: there is only a scrambled fingerprint used to check it. If you choose to be remembered, the sign-in key is stored encrypted by your system.
- Reports sent from your world: up to 90 days, 300 at most.
- The rest stays until you delete it. Heroes are deleted in the game. With the version downloaded from GitHub, removing the game from Windows does not delete these files: delete the folder `%APPDATA%\Zemia681` yourself. With the Microsoft Store version, Windows may delete it together with the game.

## When you play in a friend's world
The world is on your friend's computer. It receives your account name, sign-in data, heroes and chat messages, and can see your IP address. It keeps the name, a fingerprint of your password or sign-in key, and your heroes until your friend deletes the world. The app does not send your password, unless you have an older account with a password in that world: then you enter it once. A browser does send the password. So use a password you have nowhere else, and join people you trust.

**Temporary link.** The host can create an invite link. The connection then passes through Cloudflare ([their policy](https://www.cloudflare.com/privacypolicy/)). The link stops when the world stops. When you join through the friends list, the game also tries a direct connection between the two computers. Both of you can then see each other's IP address, and servers of Cloudflare and Google help the computers find each other and also see the address.

## Official world
We run it, and the connection passes through Cloudflare. As soon as you open the app, before you sign in, and while the start screen is open, it asks our service at Cloudflare whether this world is running. So Cloudflare sees your IP address even if you do not play there. No name or account is sent. The server keeps:

| What | How long |
|---|---|
| The account: name, fingerprint of the password or sign-in key, when it was created | until you delete it |
| Heroes: name, looks, level, items, gold, quests, position | until you delete them |
| Hero history (a copy at most once an hour and before deletion), so we can repair a loss | 30 days |
| Backups of the whole world (every 6 hours, on start and on stop) | the last 28, usually about a week; while the server is running, no more than 30 days |
| Server log: the hero's name and the day and time it enters and leaves. It is in the server window and in a file on the server computer | no fixed limit: on start, a file over 5 MB is replaced by a new one and only one earlier file is kept |
| IP address: only in memory, to stop password guessing, too many connections and too many new accounts | until the server stops or updates |

The app also sends the heroes from your other worlds, but this server does not accept or keep them. Chat is not recorded. Other players see your hero and what you write.

**How to delete your account.** Enter the official world. On the hero screen press Account, or if you are already playing, open Menu → Settings → Account. Enter your password and confirm. The account, its heroes and their history disappear at once from the game and from the database records. Traces of them may remain for some time in the internal files of the database until it overwrites them. They remain in older backups until those are replaced (see the table). If we restore an old backup, deleted accounts are removed from it. For this we keep, with no time limit, a list of fingerprints and deletion times, without names. Reports, lines in the server log and the friends list are not deleted with the account. If you delete only one hero, its copies stay in the history for up to 30 days.

## Friends list
When you sign in to your account in the app, it connects to our service at Cloudflare. The service keeps your account name, a fingerprint of a key derived from your password, when the entry was created, who your friends are, and invitations. Invite codes are valid for up to 7 days. The code on a dragon card works until you cancel it or delete your name. Against abuse it also keeps a fingerprint of your IP address: while you are connected, and for a new entry until one of the following days. Your friends see whether you are in the game, your hero's name and level, whether you have started a world, and the link to it.

You remove a friend from the start screen. **To delete everything:** start screen → Настройки (Settings) → „Списък с приятели“ (Friends list) → Изтрий (Delete). Your name, friendships and invitations are deleted, and the app stops connecting to the list until you turn it on again. Until then the name and the list are kept with no time limit. So that nobody can pretend to be you, for one year we keep a fingerprint of the deleted name and of your key: during that time only you can take it again. Cloudflare may keep a backup of this database for up to 30 days.

## Problem reports (F2)
Nothing is sent until you write a report and press Send. If you report a player, up to eight of the latest chat lines you saw from them are attached. It contains your text, a screenshot (if you keep it), your hero's name, people, class, level, position and quests, its target, and technical details: version, graphics card, screen size, speed, delay, language, recent errors and time. From the technical details we remove internet addresses, and your user name from file paths. We do not change your own text or the screenshot: do not put personal information there.

- From your own world or a friend's world: a copy stays on the host's computer, and the report is sent through Cloudflare to a private GitHub repository.
- From the official world: it stays on that server.
- They are kept for 90 days and then deleted automatically. On a computer that is off, this happens the next time the game or the server is started. The private repository also keeps a history of changes: a deleted report may stay there longer. To have your report deleted earlier, send us its number.

## Updates
The Microsoft Store version is updated by Microsoft. The GitHub version checks there for new versions, so GitHub sees your IP address.

## Sharing
We do not sell your data or give it for advertising. It passes only through the services listed here.
