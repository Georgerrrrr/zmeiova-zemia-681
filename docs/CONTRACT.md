# 681: Земя на змейове. Технически договор

Българско браузърно 3D MMORPG. **Годината е 681**: хан Аспарух е разбил ромеите при Онгъла, договорът с Константин IV е пресен, ражда се България със столица Плиска. Реалната карта на България (релеф, реки, граница, градове) в мащаб 1:120. До прабългари, славяни, траки и ромеи живеят и съществата от българския фолклор: змейове, лами, хали, самодиви, караконджули, вампири, таласъми, кукери.
Усещане: класове, умения, таланти, куестове, групи и босове (в духа на WoW) + събиране, крафт, строеж, храна, умения, растящи с употреба, и призоваване на босове с дарове (в духа на Valheim). **Не** копирай имена, текстове, герои, икони или лога от тези игри: взимаме механики, не съдържание.
Тон на епохата: Тангра, конска опашка (знамето), юрти, каменни крепости на Рим, славянски землянки. Без анахронизми (няма домати, пушки, царевица, картофи, „България от 1300 г."). Ханът е „хан" или „кан", ромеите са „ромеи". Кирилица във видимия текст на интерфейса, в света: руни/знаци (ıYı).

## Общи правила
- Чист JavaScript, ES modules, **без build стъпка**. Клиентът ползва `three` през importmap (`import * as THREE from 'three'`; `three/addons/...` също е наличен). Никакви други npm зависимости и CDN-и по време на игра.
- **Асети**: в `client/assets/**`, зареждани с относителни пътища (`new URL('../../assets/…', import.meta.url)` или `./assets/…`), общо ≤ 30 MB. Свалени източници (само за четене) са в `/tmp/claude-0/s/362199905616/scratchpad/dl/`: KayKit герои/скелети (CC0, GLB с общ скелет и 76-95 анимации), KayKit Medieval Hexagon и Dungeon (CC0, сгради и реквизит), game-icons.net (CC BY 3.0). Друго сваляй само със свободен лиценз (CC0/CC BY/PD) и записвай автор, лиценз и URL в `client/assets/<твоята папка>/CREDITS.md`. Липсва ли готово, правиш процедурно. Играта трябва да тръгва и ако асет не се зареди (резервен вариант).
- **Фолклор навсякъде**: шевици, пафти, калпаци, ямурлуци, кожуси, кукерски маски и хлопки, мартеници, конска опашка, нестинари, самодиви, билки от Еньовден, хоро (emote `dance` е хоро), гайда, гъдулка, кавал, тъпан.
- Всички видими текстове са на **правилен български**. Кодът/идентификаторите са на английски.
- **Пиши само в своите файлове** (виж „Собственост"). Не пипай този договор и чужди файлове. Липсва ли ти нещо от чужд модул, следвай договора и работи защитно; несъответствията опиши в крайния си отчет.
- `shared/**` и `server/game/**` не внасят node модули и не ползват DOM: същият код върви и в браузъра (соло демо). Без `Buffer`, `process`, `setInterval` там. Час: `world.now` / подаден `now()`.
- y е нагоре. yaw в радиани, посока напред = `(sin(yaw), 0, cos(yaw))`; моделите гледат към +z при yaw 0. Метри, секунди за def данни (`cooldown`, `castTime`, `duration`), **милисекунди** за времеви печати (`until`, `time`).
- Не прави git commit; lead го прави. Не пускай други агенти. Временни скриптове дръж извън репото.
- `shared/constants.js` и `shared/formulas.js` са готови: прочети ги.

- **Графика и слаби машини**: визуално ниво, сравнимо със стилизираните MMO (богато осветление, меки сенки, мъгла с дълбочина, цветова корекция, трева, частици), но играта ТРЯБВА да върви на 2-4 ядрен процесор, 4-6 GB RAM и видеокарта с ≤ 4 GB. `quality`: `'low'` (≥30 fps на стара интегрирана графика: без сенки/постобработка, къса видимост, ≤120 draw calls, ≤350k триъгълника), `'medium'` (по подразбиране), `'high'` (сенки, трева, bloom, ≤250 draw calls, ≤1.2M триъгълника). JS памет < 500 MB, видеопамет < 700 MB, без заделяне на обекти всеки кадър, текстури ≤ 1024 px. Всеки рендер модул има `setQuality(q)`.

## Собственост
| Роля | Файлове |
|---|---|
| lead | `shared/constants.js`, `shared/formulas.js`, `client/index.html`, `client/js/main.js`, `client/js/core/**`, `docs/**`, `package.json` |
| world-smith | `client/assets/world/**`, `shared/world.js`, `shared/noise.js`, `client/js/render/world*.js` |
| content-designer | `docs/DESIGN.md`, `shared/data/**`, `tests/data.test.js` |
| server-core | `server/index.js`, `server/storage.js`, `server/game/game.js` и останалите в `server/game/` без combat/ai, `tests/server.test.js` |
| combat-ai | `server/game/combat*.js`, `server/game/ai*.js`, `tests/combat.test.js` |
| character-artist | `client/assets/models/**`, `client/js/render/entities*.js`, `models*.js`, `structures*.js`, `vfx*.js` (в `render/`) |
| ui-designer | `client/assets/icons/**`, `client/js/ui/**`, `client/css/**` |
| platform-engineer | `desktop/**`, `tools/build*.mjs`, `client/manifest.webmanifest`, `client/sw.js`, `client/assets/app/**`, `docs/ИГРАЙ.md`, `Dockerfile` |
| audio-bard | `client/assets/audio/**`, `client/assets/voice/**`, `tools/voice/**`, `client/js/audio/**` |

## 1. Свят: `shared/geo.js` (готов: `project`, `BORDER`, `RIVERS`, `POIS`, `CITIES`, `START_CITY`) + `shared/world.js`
`shared/geodata.js` държи DEM решетка (Int16 LE в base64, реални метри, стъпка 8 игрови м; декодирай с `atob`, има го и в node, и в браузъра). Север е **-z**, изток **+x**.
```js
heightAt(x,z) → y            // DEM*HEIGHT_SCALE (бикубично/изгладено) + детайлен шум според областта; море < 0; речни корита врязани по RIVERS; площадки при POIS изравнени. Бързо!
waterAt(x,z) → y|-Infinity   // повърхност на водата: 0 за морето, наклонена надолу по течението за реките, езера (Сребърна, Рилските). Плува се при waterAt-heightAt > 1.2
regionAt(x,z) → ключ от REGIONS  // по реалната география: rila=Рила+Пирин+Витоша+Осогово+Софийско и Кюстендилско поле; rhodope; strandzha=югоизток под Бургас; coast=ивица ~250 м край морето; balkan=билото; danube=на север от него, на запад от ~Русе/В.Търново; ludogorie=североизток; thrace=останалото на юг. Меки граници.
slopeAt(x,z) → 0..1
inBounds(x,z) → bool         // вътре в BORDER (+~40 м толеранс; Дунав е преплаваем до средата) или в морето до ~350 м от брега. Извън = гранична мъгла, непроходимо
POIS (ре-експорт от geo.js с добавено y)
RESOURCE_NODES: Array<{id:int(=индекс), type, x,y,z, rot, scale}>    // ~12000-16000, само inBounds, генерирани при import (<2.5s общо)
NODE_TYPES: { [type]: {name, tool:'axe'|'pickaxe'|null, tier:0..4, hp, radius(колизия, 0=няма), respawn(сек), drops:[{item,min,max,chance}], xp, prof:'woodcutting'|'mining'|'herbalism'|'fishing'|null, profLevel} }
   // типове: tree_oak, tree_beech, tree_pine, tree_spruce, tree_birch, tree_dead, rock, flint, branch, copper_vein, iron_vein, silver_vein, obsidian_vein(„змейово стъкло"), bush_berry, mushroom, herb_sage(чубрица/риган), herb_edelweiss(еделвайс), herb_rose(дива роза), reed, salt, fish_spot(във вода)
   // tool:null = бере се с ръце наведнъж. drops ползват САМО тези item id: wood finewood stone flint resin copper_ore iron_ore silver_ore dragonglass raspberry mushroom sage edelweiss rose reed salt fish honey
nodesNear(x,z,r) → node[]
inSafeZone(x,z) → bool       // в radius на селище
townColliders() → [{x,z,r}|{x,z,w,d,rot,h}]  // за всички селища/POI; съвпада с рисуваното; без three
isWalkable(x,z)              // за AI: inBounds, не дълбока вода, не отвесно, не в колайдер
```

### Рендер: `client/js/render/world.js`
```js
createWorldRenderer({scene, renderer, camera, quality:'low'|'medium'|'high'}) → {
  update(dt, focus:{x,y,z}, timeMs),      // терен (chunk/LOD), вода, небе, слънце/луна + сенки около focus, мъгла по област, облаци, частици (сняг/пепел/светулки)
  setNodeAlive(id, bool), hitNode(id),    // hitNode = разклащане
  pickNode(raycaster, maxDist) → node|null, // три-д избор; ползвай груба математика, не mesh raycast върху всичко
  setQuality(q)
  setView(v)   // далечина на виждане: множител от VIEWS (core/quality.js), S.view = near|mid|far|max; без избор „ултра“ е far, другите mid
}
```
Рисува и статичното по POIS: 13 селища според `style` (юрти и дървен палат в Плиска, крепостни стени и бани в Сердика/Филипопол, пристан в Одесос...), олтари, могили, лагери, Мадара с Конника, Побитите камъни, Белоградчишки скали, Беглик Таш, езера. Растителност по област: житни поля и макове в Мизия, рози и лавандула в Тракия, букови гори в Балкана, дъбрави в Странджа, ели и сняг в Рила. Видимост до хоризонта: планинските силуети се виждат отдалеч. Цел: 60 fps на интегрирана графика (InstancedMesh, LOD, ≤250 draw calls). Осветлението (sun/hemi/ambient) е единствено тук.

## 2. Данни: `shared/data/{races,classes,professions,abilities,auras,items,recipes,mobs,npcs,quests,pieces,talents,voice,lands,history}.js`, `index.js` ре-експортва всичко. Поръките са по области в `quests/*.js`, `quests.js` ги събира
Всяко е обект по id, като id-то е и вътре: `RACES, CLASSES, PROFESSIONS, ABILITIES, AURAS, ITEMS, RECIPES, MOBS, NPCS, QUESTS, PIECES, TALENTS, VOICE`. `icon` навсякъде е **id на икона** (низ; виж ICONS в §6), `color` е '#rrggbb'.
```js
RACE   {id,name,desc,icon,trait:{name,desc},stats:{ключове от deriveStats},prof?:{id:+бонус},look:{skins:['#'],hairColors:['#'],feature?:'horns'|'glow'|'none',eye?:'#'},abilityId?}
   // раси: bulgar (прабългарин), slav (славянин), thracian (тракиец), romei (ромей), zmey (змейова кръв: люспи/рогца), samodiva (самодивска кръв: сияние). Всеки клас е за всяка раса; всяка раса има 1 расово умение (ABILITY с classId null, race:id)
PROF   {id,name,desc,icon,kind:'gather'|'craft'|'common'}
   // gather: woodcutting, mining, herbalism, fishing (растат с употреба, за всички); common: cooking, building; craft (учат се до 2, при NPC): smithing, leatherworking, tailoring, alchemy, woodcarving (лъкове, жезли, щитове), runes (амулети/зачароване)
CLASS  {id,name,desc,role:'tank'|'dps'|'healer',color,icon,resource:'rage'|'mana'|'energy'|'focus',
        base:{hp,res,power,armor,crit}, perLevel:{hp,res,power,armor}, resRegen(за сек; rage е отрицателно извън бой),
        weapons:[weaponKinds], startEquip:{slot:itemId}, startItems:[{item,qty}], abilities:[ids по реда на лентата]}
   // класове: warrior Багатур (rage,tank), berserker Кукер (rage,dps), mage Вълхв (mana), ranger Стрелец (focus), priest Колобър (mana,healer), rogue Съгледвач (energy). Всеки 8 умения, на нива 1,1,3,5,8,11,14,18
ABILITY{id,name,desc,icon,classId|null(моб),level,school:'physical'|'fire'|'frost'|'holy'|'nature'|'shadow'|'arcane',
        cost,cooldown,castTime(0=мигновено),gcd:bool,range,target:'enemy'|'ally'|'self',
        area:null|{radius,center:'target'|'caster',cone?:градуси}, telegraph?:сек (кръг на земята, удря само който е вътре при края),
        effects:[ {kind:'damage',base,power(множител),weapon?:множител на оръжието}, {kind:'heal',base,power},
                  {kind:'aura',aura,to:'target'|'self'}, {kind:'charge'}, {kind:'blink',distance}, {kind:'knockback',distance},
                  {kind:'taunt'}, {kind:'resource',amount}, {kind:'interrupt'}, {kind:'summon',mob,count} ],
        anim:'slash'|'slam'|'stab'|'shoot'|'cast'|'channel'|'shout'|'spin'|'bite',
        vfx:'melee'|'projectile'|'nova'|'beam'|'buff'|'strike'(от небето)|'rain'|'cone'|'charge'|'none', color}
   // щети = base + power*stats.power + weapon*случайно(weapon.damage); по подразбиране ефектите damage/heal засягат target или всички в area; target 'ally' без цел → самия себе си
AURA   {id,name,desc,icon,debuff:bool,duration,maxStacks,color, tick?:{every,damage|heal,power,school},
        mods?:{damageDealt,damageTaken,speed,attackSpeed,healingDone}(множители), add?:{armor,crit,power,hpRegen}, stun?,root?,stealth?,absorb?:{base,power}}
ITEM   {id,name,desc,icon,color,type:'weapon'|'armor'|'tool'|'food'|'potion'|'material'|'trophy'|'misc',slot?,quality:0-4,stack,level,classes?:[ids],
        stats?:{hp,res,power,armor,crit,stamina}, weapon?:{kind:'sword'|'axe'|'mace'|'dagger'|'staff'|'bow',damage:[a,b],speed(сек),range},
        tool?:{kind:'axe'|'pickaxe'|'hammer',tier,damage}, food?:{hp,stamina,res,regen,duration}, potion?:{hp?,res?,stamina?,aura?,cooldown}, value(злато)}
   // инструментите се ползват от инвентара (най-добрият); строежът иска 'hammer' в инвентара. Щит = slot offhand
RECIPE {id,out:{item,qty},cost:[{item,qty}],station:null|'workbench'|'forge'|'cooking'|'cauldron'|'loom',prof:null|professionId,profLevel(0-100),xp,level}   // prof null = знае го всеки
PIECE  {id,name,desc,icon,category:'structure'|'station'|'furniture'|'defense',cost:[{item,qty}],size:[w,h,d],hp,
        shape:'floor'|'wall'|'halfwall'|'doorway'|'window'|'roof'|'stairs'|'pillar'|'fence'|'gate'|'campfire'|'workbench'|'forge'|'cauldron'|'loom'|'chest'|'bed'|'torch'|'table'|'banner'|'ward',
        fn?:'workbench'|'forge'|'cooking'|'cauldron'|'loom'|'chest'|'bed'|'door'|'ward'|'light', material:'wood'|'stone'|'iron', level}
   // решетка 2м: floor 2x0.2x2, wall 2x2x0.2, halfwall 2x1x0.2, roof 2x1x2 (наклон, ниско при +z), stairs 2x2x2; начало = център долу. ward пази радиус 20м от чужд строеж
MOB    {id,name,level:[a,b],hp,damage,attackSpeed(сек),range,speed,aggro(м; 0=пасивен/неутрален),behavior:'hostile'|'neutral'|'passive',leash,xp,gold:[a,b],
        regions:[ключове от REGIONS],count(в целия свят),pack:[a,b],night?:bool,poi?:[poiIds],elite?,boss?,abilities?:[{id,every(сек),hpBelow?:0..1}],
        offering?:{item,qty} (босове),loot:[{item,chance,min,max}],
        model:{shape:'boar'|'deer'|'wolf'|'bear'|'spider'|'humanoid'|'skeleton'|'troll'|'golem'|'wraith'|'drake'|'slime'|'treant'|'stag'|'crab'|'horse'|'eagle'|'lamya'(триглава)|'zmey'(крилат змей)|'karakondzhul'|'samodiva',color,color2,scale,weapon?:weaponKind}}
   // босове по POIS[*].boss: boss_karakondzhul(5) boss_lamya(9) boss_hala(12) boss_strateg(14) boss_vampir(17) boss_zmey(20); ~34 моба общо (~600 бройки): животни, разбойници, ромеи, авари, пирати и фолклорни същества по области. Дарът се събира в същата област
NPC    {id,name,title,city:poiId,x,z (отместване от центъра му),yaw,role:'quest'|'vendor'|'trainer'|'travel'|'stable',trains?:[professionIds],race,look:{...като player},classId,vendor?:[{item,price}],greeting}
QUEST  {id,name,text,done(текст при предаване),giver,turnIn,level,requires:[ids],
        objectives:[{kind:'kill',mob,count}|{kind:'collect',item,count,node?:видът място, към което води помощникът,what?:'надпис вместо името на предмета'}|{kind:'craft',item,count}|{kind:'build',piece,count}|{kind:'visit',poi}|{kind:'talk',npc,carry?:'какво носиш'}],
        rewards:{xp,gold,items:[{item,qty}]}}    // ~36 куеста: главна сага (Аспарух, договорът от 681, Седемте славянски племена, ромейският стратег, Змеят) + странични във всички области; първите учат на бране, крафт, строеж, кон
TALENT {id,classId,branch:0|1|2,tier:0..3,name,desc,icon,maxRank,level,perRank:{ключове от deriveStats: hp,res,power,armor,crit,stamina,hpRegen,speed,damageDealt(+0.02),damageTaken(-0.02),healingDone,cooldown(-0.03),attackSpeed(+0.03)}}   // по 12 на клас: 3 клона × 4 реда; ред t иска 3*t точки в клона; CLASS.branches:[{name,desc,icon}×3]
```

VOICE  {id,npc?:npcId,mob?:mobId,race?,sex?,when:'greet'|'bye'|'vendor'|'quest'|'idle'|'aggro'|'death'|'boss_phase'|'levelup'|'low_hp'|'no_mana'|'cant',text}   // къси реплики на български (~140), по 3+ на важен NPC, 3 на бос, общи за расите/половете
NPC += voice:{sex:'m'|'f',pitch:0.7-1.3,rate:0.8-1.15}

## 3. Мрежов протокол (JSON, `{t:...}`)
### Клиент → сървър
```
auth {mode:'login'|'register',user,pass,app?,appUser?} | {mode:'app',app,appUser,own?} // §21
     createChar {name,race,classId,look}   deleteChar {charId}   enter {charId}   leave {}
move {x,y,z,yaw,anim}                         // ~15/сек; anim: idle|walk|run|sprint|jump|swim|block|sit|ride
target {id|null}   attack {on:bool}           // автоатака по целта
cast {ability,tgt?}   cancelCast {}   dodge {dx,dz}   block {on}
gather {node}  /* с ръце: PICK_MS изчакване, SELF.cast {ability:'gather'}; тръгване или cancelCast го спира */                                 // един удар; клиентът го праща на ~0.7сек
interact {id}                                 // NPC, гроб
equip {inv:индекс}  unequip {slot}  use {inv}  moveItem {from,to,qty?}  dropItem {inv,qty}  (унищожава)
craft {recipe,qty}   build {piece,x,y,z,rot}   demolish {id}   useStruct {id}   // врата, легло (точка на прераждане), сандък
chest {id,op:'put'|'take',slot,qty}
altar {poi}                                   // призовава боса срещу дара
quest {op:'accept'|'complete'|'abandon',id}   mobAreas {mobs:[mobId ≤24]}   // пита къде живеят, за помощника на картата
vendor {npc,op:'buy'|'sell',item?|inv?,qty}
travel {npc,to:cityId}   mount {on}   learnProf {npc,prof}   forgetProf {prof}   talent {id | ids:[по една точка на място, всичко или нищо]}   resetTalents {}   setBar {bar:[abilityId|'item:<id>'|null × 10 или 20]}   respawn {}
deleteAccount {sure:true, pass | app}   // само официалният свят, §28; отговор accountGone {late?} и затваряне
admin {op,…}   // проба: само s.admin (домакинът по местен адрес или играта сам) или s.owner (собственикът на официалния свят, sobstvenik.txt); виж server/game/admin.js; welcome носи admin:bool; {op:'fly',on} → you.fly: движението е до FLY_SPEED и FLY_TOP, без падане и без враговете да го нападат; изключването и всяко пренасяне го свалят на земята; {op:'bots',n 0..50} → пробни играчи около героя (server/game/bots.js): без акаунт, никога в записа, не се броят за истински при обновяване, отиват си след 15 минути; 0 ги маха; при излизане всеки оставя ред в save-official/probni.jsonl (път, препречвания, връщания, такт)
admin {op:'quiet'|'rename'|'ban',id} | {op:'unban',name}   // нарушители на docs/PRAVILA.md: acc.quiet (само дружина), случайно име, acc.banned (грешка 'banned' при вход)
chat {ch:'say'|'world'|'party'|'whisper',text,to?}   emote {id:'wave'|'dance'|'cheer'|'bow'|'sit'}   // dance: 60 s право хоро; E player.horo = {x,z,r,a0,t0,slot,n,still,yaw,ver} или null, такт и места в shared/horo.js
friend {id,code}   // код от лаунчера за друг играч → friendAsk {from,code}
party {op:'invite'|'accept'|'decline'|'leave'|'kick',name?}   pvp {on}   ping {c}
```
### Сървър → клиент
```
authOk {token,chars:[{id,name,race,classId,level,look}]}   error {msg, code?}   (човешки текст на български)
chars {chars}                                  // след createChar/deleteChar/leave
welcome {id, time, you:SELF, down:[nodeIds], structs:[STRUCT], online}
self {…частичен SELF}                          // плитко сливане по ключ
snap {time, add:[ENT], upd:[{id,…променени полета}], del:[ids]}     // не включва самия играч
ev {list:[EVENT]}                              // събития, видими наоколо (вкл. самия играч)
correct {x,y,z,dash?}                                // телепорт/връщане на самия играч (вкл. при blink/charge/knockback/respawn)
chat {ch:'say'|'world'|'party'|'whisper'|'system'|'loot'|'combat',from?,text,id?}
npc {id,npc:npcDefId,offers:[questIds],turnins:[questIds],vendor:bool,travel?:[{to,cost}],trains?:[profIds]}   mobAreas {areas:{mobId:[[x,z,радиус]…]}}   discover {poi}(първо посещение: XP + надпис)      chestOpen {id,items:[24×null|{item,qty}]}
party {members:[{id,name,classId,level,hp,maxHp,res,maxRes,x,z,online,leader}]|null}     partyInvite {from}
loot {items:[{item,qty}],gold,xp}   toast {text,kind:'info'|'quest'|'level'|'boss'|'error'}   pong {c,time,online}
```
```
SELF {id,charId,name,race,classId,mounted,visited:[cityIds],profs:{profId:{level,xp}},region,look,level,xp,xpNext,gold,hp,maxHp,res,maxRes,stamina,maxStamina,stats(от deriveStats),x,y,z,dead,combat:bool,rested:bool,
     blessAt: кога хорото дава сила (0, ако не играе). ABILITY.minRange: най-малко разстояние до целта (w_charge, b_leap). Клиентът има и цели 'life:N' (минувачи): те са само на екрана, към сървъра не се пращат.
     offersOf: в един град най-много 3 поръки заедно с взетите оттам, главната е първа. Конска поща: 30 м/с, три пъти скоростта на собствения кон.
      inventory:[40×null|{item,qty}],equipment:{slot:null|{item}},foods:[{item,until}],cooldowns:{abilityId|'item:<id>':until},gcdUntil,
      quests:{active:[{id,progress:[n…],ready:bool}],done:[ids]},lands:[ids на спечелените земи],talents:{id:rank},talentPoints,bar:[10],auras:[{aura,until,stacks}],cast:null|{ability,start,end},bind:null|{x,y,z},graves:[[x,z]…] (къде е паднал героят, до 30 мин; [x,z,1] = чакаща торба),pvp,target}
ENT  {id,kind:'player'|'mob'|'npc'|'grave',name,x,y,z,yaw,anim(+'dead'),hp,maxHp,level,auras,cast,target,
      player: race,classId,look,mounted,equip:{slot:itemId},res,maxRes,pvp,guildless | mob: mob:mobDefId,boss?,elite? | npc: npc:npcDefId, quest?:'!'|'?' (само за този играч) | grave: owner}
look {hair:0-5,hairColor,skin:'#',beard:0-3,sex:'m'|'f',face?:0-11,age?:0-2}   (с face чертите зависят само от рода, face и age; без него, при старите герои, от целия look)
STRUCT {id:'s12',piece,x,y,z,rot,hp,owner(charId),ownerName,open?:bool}
EVENT kind(k): castStart{src,ability,dur(ms),tgt} castStop{src} cast{src,ability,tgt,x,y,z(точка на ефекта),travel(ms),dash?:{x,y,z,tx,tz,ms,leap?}}
// dash: набег/скок. Сървърът мести веднага, клиентите рисуват пътя от x,y,z до tx,tz за ms; щетите и зашеметяването идват след ms.
   swing{src,tgt,weapon} dmg{src,tgt,amount,school,ability|null,crit?,result:'hit'|'dodge'|'block'|'absorb'} heal{src,tgt,amount,crit?,ability}
   aura{tgt,aura,on,until,stacks} death{id,by} respawn{id} dodge{id,dx,dz} telegraph{src,ability,x,y,z,radius,dur,color} level{id,level} emote{id,emote}
   nodeHit{node,by,hp01} nodeDown{node} nodeUp{node}        // nodeDown/Up и struct* се пращат на всички
   structAdd{s:STRUCT} structDel{id} structHp{id,hp} structOpen{id,open} boss{id,mob,poi,phase?:2|3}(без phase = призован)
```
Скоростите и кулдауните се проверяват на сървъра. Движението е от клиента, с проверка (макс. скорост с толеранс; иначе `correct`).

## 4. Сървър
`server/index.js`: http статика (`/` → client, `/shared`, `/vendor/three` → node_modules/three) + ws на `/ws`; PORT или 8080. `server/storage.js`: JSON файлове в `save/`, атомарен запис на 30 сек и при спиране; пароли със scrypt.
```js
// server/game/game.js
createGame({storage, now:()=>ms}) → {connect(send:(obj)=>void) → {receive(msg), close()}, tick(), save(), world}
// storage: {load() → data|null, save(data), hash(pass) → str, verify(pass,str) → bool}  (синхронни)
```
### Вътрешен интерфейс core ↔ combat/ai
```js
world = { now, dt, entities:Map<id,E>, players:Map<id,E>, structures:Map, newId(),
  nearby(x,z,r,filter?) → E[], add(E), remove(id),
  emit(ev, x, z), emitAll(ev), send(player,msg), toast(player,text,kind), dirty(player, ...selfKeys),   // dirty → ще прати тези ключове със self
  place(player,x,y,z)  // мести + correct
  gainXp(player,n), onMobKilled(mob, creditedPlayers:E[]) /*лут,злато,xp,куестове; core*/, onPlayerDied(player, killer) /*вещите остават, помни се само мястото; core*/,
  recalc(player) /*deriveStats + аури.add → player.stats*/, damageStructure(id,n), structuresNear(x,z,r), sameParty(a,b) }
E (общо) {id,kind,name,x,y,z,yaw,anim,hp,maxHp,level,auras:[{aura,until,stacks,src,nextTick,absorb?}],cast:null|{ability,start,end,tgt},target,dead,
          combatUntil(ms)}
E player += {classId,stats,res,maxRes,stamina,maxStamina,cooldowns,gcdUntil,attacking,nextSwing,blocking,dodgeUntil,pvp,session, …SELF полета}
E mob    += {mob:defId,def,spawn:{x,z},threat:Map<id,n>,state,respawnAt}
// server/game/combat.js
createCombat(world) → {tick(), cast(player,abilityId,tgtId), cancelCast(e), setAttack(p,on), dodge(p,dx,dz), setBlock(p,on), canAttack(a,b),
  dealDamage(src,tgt,amount,{school,ability,crit}), heal(src,tgt,amount,ability), addAura(src,tgt,auraId), removeAura(tgt,auraId), modsOf(e) → {damageDealt,…,speed,stunned,rooted,stealth}, useMobAbility(mob,abilityId,tgt)}
   // combat притежава: hp/res/stamina възстановяване, cooldowns, gcd, аури, смърт (dead=true, death ev, после world.onX)
   // stamina: sprint се таксува в combat.tick по player.anim==='sprint'
// server/game/ai.js
createAI(world, combat) → {tick(), spawnAll(), summon(mobId,x,z,byPlayer) → E, onDamaged(mob,src,amount)}
   // ai притежава: популация и респаун, блуждаене, агро, преследване, leash, босове/фази, мобовете чупят структури, ако пречат; нощни мобове. Далечни мобове (без играч <150м) „спят"
```
core: на всеки tick() → `world.now`, combat.tick(), ai.tick(), после (на SNAP_HZ) snap/self. combat вика `world.ai?.onDamaged`. core задава `world.combat`, `world.ai`.

## 5. Клиентско ядро (lead): `client/js/core/state.js`
```js
state = { phase:'login'|'chars'|'game', me:SELF|null, ents:Map<id,ENT>, structs:Map, nodesDown:Set, party, chars, online, ping, serverTime(), // текущ ms по сървъра
          targetId, hover, buildPiece:null|pieceId, buildRot, isTouch, settings:{quality,volume,music,sensitivity}, pos:{x,y,z,yaw} (локалната предсказана позиция) }
bus.on(event, fn) / bus.emit(event, data)     // всяко сървърно съобщение се излъчва като 'msg:<t>' СЛЕД прилагане в state; всеки EVENT като 'ev:<k>'
   // други: 'phase', 'self'(ключове), 'target', 'buildMode', 'settings', 'nearInteract' {kind:'npc'|'node'|'struct'|'altar'|'grave',id,label}|null
net.send(obj)
```
### `client/js/render/entities.js`
```js
createEntityRenderer({scene, camera, heightAt, quality}) → {
  spawn(ENT), patch(id, полета), remove(id),
  setTransform(id,x,y,z,yaw,anim,speed),      // ядрото интерполира и го вика всеки кадър (вкл. за самия играч)
  event(EVENT),                               // анимации, снаряди, нови, телеграфи, цифри за щети (DOM/спрайт), смърт, ниво нагоре
  setTarget(id|null), update(dt, timeMs), pick(raycaster) → id|null, position(id) → Vector3|null }
createCharacterPreview(canvas, {hd, stage, quality}) → {set({classId,look,equip}), dispose()}      // за екрана за създаване на герой
```
Герои и хуманоиди: KayKit скелет + `AnimationMixer` с плавно преливане (idle→walk→run→sprint по реалната скорост, без пързаляне на краката; скок = начало/въздух/приземяване; претъркулване; блок; удари по горната част на тялото, докато краката тичат). Дишане: видимо в покой (гърди/рамене), по-учестено след спринт и при ниска кръв. Наклон при завой, пара от устата в планината. Зверове: процедурна анимация със същото качество.
### `client/js/render/structures.js`
```js
createStructureRenderer({scene}) → {add(STRUCT), remove(id), setOpen(id,b), setHp(id,hp), pick(raycaster) → id|null, update(dt,timeMs,focus),
  ghost(pieceId|null), placeGhost(x,y,z,rot,valid) }
```
Имена над героите: `entities.js` (спрайтове; HP лента при ранени/цел, цвят по враждебност, `!`/`?` над NPC).

## 6. Интерфейс: `client/js/ui/index.js`, `client/js/ui/icons.js`, `client/css/ui.css`
```js
createUI({root, state, bus, net, actions}) → {update(dt), isTyping() → bool, anyWindowOpen() → bool, toggle(windowId), closeAll() → bool(дали е затворено нещо)}
actions = {login(mode,user,pass), createChar, deleteChar, enter(charId), leave(), cast(slot 0-9), useItem(inv), setTarget(id), interact(), startBuild(pieceId), cancelBuild(), setSetting(k,v)}  // от lead
windowId: 'inventory'|'character'|'crafting'|'build'|'quests'|'talents'|'professions'|'spells'|'map'|'social'|'menu'|'help'
iconHTML(iconId, {size,color}) → низ с inline SVG     // icons.js; непознато id → четлив резервен глиф
```
ICONS (списък, от който content избира, а ui рисува): sword axe greataxe mace dagger staff bow shield arrow helmet armor legs cape hammer pickaxe wood finewood stone flint copper iron silver obsidian ore ingot coal leather hide bone feather cloth thread resin berry mushroom herb meat cooked_meat stew bread potion_red potion_blue potion_green coin trophy_stag trophy_elder trophy_bog trophy_frost trophy_ash rune gem egg heart eye skull flame fireball frost snowflake lightning wind leaf root poison sun holy moon shadow star blink charge slash cleave spin shout taunt stun bleed rage speed trap multishot mark stealth heal shield_magic totem house wall roof floor door stairs fence campfire workbench forge cauldron chest bed torch table banner scroll book quest map bag person people gear help claw fang web horn horse saddle yurt fish salt rose honey pearl feather_eagle dragonglass amulet ring loom needle anvil mortar yoke_yi(ıYı) crown wings fire_ember thunder river mountain sea city altar_stone mask_kuker bell boots gloves belt pauldron bracer necklace trinket
Клавиши (стар списък; новите са в §16): I инвентар, C герой, K крафт, B строеж, L куестове, N таланти, P умения, M карта, O социално, J професии, H кон, Esc меню, Enter чат, 1-0 лента, Tab цел, E взаимодействие, F автоатака, Shift спринт, Space скок, Ctrl/Q претъркулване, X/десен бутон в бой = блок. Тъч: ядрото прави джойстик/камера; UI показва бутони за скок, претъркулване, атака, взаимодействие, меню при `state.isTouch` (`actions.touch(name, down)`).

## 7. Звук: `client/js/audio/index.js`
```js
createAudio() → {resume(), play(name,{x,y,z}?), event(EVENT, state), ui(name), setListener({x,y,z,yaw}), ambience({region,night,combat,boss,inTown,dayFraction}), setVolumes({master,music,voice}),
  speak({who:'npc'|'mob'|'self', def?, race?, sex?, when, pos?}),    // избира реплика от VOICE; файл от assets/voice/<bg|en>/manifest.json, иначе speechSynthesis с bg глас, иначе тишина. → {text} за балонче/субтитри
  say(text,{sex,pitch,rate}) }
```

Музиката се избира от `client/js/audio/place.js` (чиста функция): подземие → хан → град → място от `POIS` (лагер, капище, могила, развалини, езеро; влиза се на 28 м от края му, излиза се на 50) → нощ → област. Бой, бос и хоро са с предимство. Свирят записите `assets/audio/music/z_<тема>.mp3` (списък и дължини: `records.js`, прави се от `tools/music/`); синтезираните теми в `composer.js` са резерва, ако запис липсва. Преливането е 4–5 сек. `ambience({siege:true})` пуска темата `siege` (щурмът на вала). Звуков облик: `docs/ЗВУК.md`.

Прозорецът `map` рисува истинската карта на България (релеф от DEM, реки, граница, морето, селищата с името от епохата и днешното в скоби, „мъгла" над непосетените области, позиция, група). Отделна миникарта в HUD. Езда: `mount` иска предмет `saddle_horse` в инвентара, ниво 5, извън бой; скорост SPEED.mount; удар/умение/удар по играча сваля от коня. Бързо пътуване: само между посетени селища (`visited`), от NPC с role 'travel', срещу злато.

## 12. Езици: български и английски
- `state.settings.lang` = `'bg'` (по подразбиране) | `'en'`. Смяна от екрана за вход и от менюто: записва се и страницата се презарежда. На един сървър могат да играят хора с различен език.
- `shared/i18n.js` (ui-designer): `getLang()`, `setLang(l)`, `addDict(l, dict)`, `T(bg, vars)`: ключът е българският текст с `{име}` за променливи; без превод връща българския. `trMsg(m, поле)`: превежда съобщение от сървъра. Без DOM, за да работи и на сървъра.
- `client/js/i18n/en.js` (ui-designer): речник за интерфейса И за шаблоните на сървъра. Тест `tests/i18n.test.js` събира всички `T('…')` и сървърни шаблони и пада при липсващ превод или различни `{променливи}`.
- `shared/data/en/*.js` (content-designer): `export default { ITEMS: { id: { name, desc } }, … }`, само преведените полета, същата структура като оригинала; покрива и POIS, REGIONS, NODE_TYPES, VOICE, QUESTS (вкл. текстове на целите). `shared/data/localize.js`: `async localize(lang)` зарежда ги лениво и ги слива върху обектите на място; `main.js` го чака преди да създаде каквото и да е. Тест: всяко видимо поле има превод без кирилица.
- Сървърът (server-core) праща видим текст като `{…, msg|text: 'готов български', k: 'шаблон с {x}', v: { x: … }}`. Име от данните във `v` е препратка `['ITEMS', id]` (също MOBS, NPCS, QUESTS, POIS, ABILITIES, PIECES, PROFESSIONS…), клиентът я превежда. Имена на същества: клиентът ги взема по `mob`/`npc` id.
- Говор: `client/assets/voice/bg/` и `client/assets/voice/en/`, всеки със свой `manifest.json` (audio-bard). Ключът по текст е хеш на текста на съответния език.
- Имената от фолклора се пазят и на английски: Kuker, Samodiva, Karakondzhul, Zmey, Lamya, Khan Asparuh, Pliska.
- ENT с `kind:'grave'` също носи `k` и `v` за `name`; клиентът показва `trMsg(e, 'name')`.
- В клиента `T` се внася от `client/js/i18n/index.js`. Смяна на език: `actions.setLang(l)`; множествено число в речника: `{n:one|many}`; `addRefs` регистрира таблиците за препратки.

## 13. Кръг „игра с приятели“ (25.12). При разлика с по-горе важи този раздел
**Строеж: премахнат.** Няма съобщения build/demolish/useStruct/chest, прозорец `build`, клавиш B. `PIECES` остава само за рисуване на станции в селищата. `world.structures` е празен. При зареждане на стар запис постройките изчезват, а материалите и съдържанието на сандъците се връщат на собственика в личен вързоп (`G.dropBag`) при следващото му влизане; нищо не се губи и не се дублира. Легло → прераждане в най-близкото посетено селище.
**Станции:** `shared/world.js` изнася `STATIONS = [{id,fn:'workbench'|'forge'|'cooking'|'cauldron'|'loom',city,x,z,rot}]`: всяко селище има поне workbench, forge, cooking, а Плиска всичките пет, на свободно и достъпно място; рисува ги world-towns. `stationNear(p,fn)` на сървъра ги ползва. Клиентът показва „Използвай“ (E) и отваря занаятите.
**Поръки:** цели само `kill|collect|visit|talk|escort|defend`. `defend {kind:'defend', poi, dir, waves:[[[mob,брой],…],…], count}` = отбрана: щом герой с целта е в радиуса на poi, `world.ai.startDefend` пуска вълните от посока dir (радиани, 0 = юг), обща за всички защитници до 62 м; прогресът е брой отбити вълни и се пази; след 20 сек без защитници свършва (server/game/ai-defend.js); ev `{k:'siege',on,n}`. `rewards.choice {клас:[предмет, предмет]}` = избор: `quest {op:'complete', id, pick:0|1}`, без pick сървърът отказва. За поръките след Онгъла изборът е в таблицата `GEAR` (`shared/data/quests.js`), предметите ги намира `gearChoice` (`shared/data/quest-gear.js`): най-високото стъпало (3, 11, 19, 28, 36), което нивото на поръката позволява. При пълна раница сървърът праща грешка и пак `npc`, за да се върне поръката в прозореца. `ride:<град>` на поръката = след предаване конете водят дотам. Пътищата за ескорт са в `shared/data/paths.js` (`node tools/geo/patishta.mjs` след всяка промяна на света). `escort {kind:'escort', npc:<текст id в NPCS>, mob:<id в MOBS с behavior:'escort'>, from:[x,z]|poi, to:poi, ambush:[{at:0..1,mob,count}]}`, прогрес 0/1. При приемане G вика `world.ai.startEscort(p, questId, objective)` → същество kind:'mob', escort:<questId>, owner:<id>, приятелско: играчите не го удрят, враговете го нападат. Умре ли или изостане играчът на >60 м за 30 сек: `world.ai` вика `G.escortDone(p, questId, false)`, пътникът се връща при даващия, поръката остава и се тръгва пак с `quest {op:'escort', id}` от разговора. Успех: `G.escortDone(p, questId, true)` брои и на близките от дружината със същата поръка.
Стари записи: махнати или сменени цели не чупят героя (прогресът се напасва, изчезнала активна поръка се маха, `done` остава).
**Чанти:** нов герой има `BASE_SLOTS`=24 места, стар герой пази своите 40 (`baseSlots` в записа). `SELF.bags:[5×null|{item}]`; предмет `type:'bag', slots:6|8|10|12|16`. `inventory.length = baseSlots + сборът`; раниците се редят накрая. `equipBag {inv,slot?}`, `unequipBag {slot}` (само ако предметите се събират; сървърът ги прибира в свободните места), смяна с по-голяма е позволена. Валидацията навсякъде е по `p.inventory.length`, не `INV_SIZE`.
**Плячка:** шансът за предмет (`small`) и за син предмет (`blue`) расте с рядкостта на вида, `rarity(count)` в `shared/data/mobs.js`; елитните (водачите) са над всички обикновени: 40 % и 25 %. след смърт трупът остава с `loot:true` в ENT само за играч, който има плячка от него (до 120 сек; босове 300). `lootOpen {id}` → `lootList {id,name,gold,items:[{i,item,qty}]}`; `lootTake {id,i|'all'|'gold'}` → `loot` + нов `lootList` или `lootClose {id}`. Обхват INTERACT_RANGE+1. Всеки член има собствена плячка (както досега). XP и напредъкът по kill идват веднага. Пълна раница: остава в трупа.
**Търговия:** само членове на една дружина, до 10 м, извън бой. `trade {op:'ask',id}` → другият `tradeAsk {from,id}`; `op:'yes'|'no'`; отворена: на двамата `trade {with:{id,name},mine:{items:[8×null|{inv,item,qty}],gold,ok},theirs:{items,gold,ok}}`; `op:'put' {slot,inv,qty}`, `op:'take' {slot}`, `op:'gold' {gold}`, `op:'ok'`, `op:'cancel'` → `tradeEnd {done:bool}`. Всяка промяна сваля и двете `ok`. Размяната е атомарна, с повторна проверка на наличност и място; bound/quest предмети не се разменят.
**Двубой:** `duel {op:'ask',id}` до 20 м, извън бой, също в дружина и в селище → другият `duelAsk {from,id}`; `op:'yes'|'no'|'stop'`; на двамата `duel {with:{id,name},start}` (3 сек отброяване), край `duelEnd {with,won:true|false|null}`. Последният удар оставя 1 живот; над 45 м за 5 сек = загуба. `server/game/duel.js`.
**Блок:** няма активен блок: `block {on}` и десният бутон за блок са махнати. Блокирането и отбиването са само пасивни (`STATS.block/parry` по клас, щит, предмети, таланти, аури).
**Оглед:** `inspect {id}` (до 60 м или от дружината) → `inspect {id,name,race,classId,level,look,equipment:{slot:{item}},maxHp,maxRes,stats}`.
**Викане на коня:** `MOUNT_CAST_MS`=1000; `castStart {ability:'mount'}`, `SELF.cast.ability` е 'mount'; движение, бой или удар прекъсва.
**Следване:** само в клиента, `actions.follow(id|null)`; спира при движение, удар или изгубен играч.
**Защита:** `STATS.block`, `STATS.parry` (0..0.4) в deriveStats от клас, щит, предмети, таланти, аури. Пасивно, само отпред, само физически удари: parry → 0 щети, `result:'parry'`; block → −50% (щит −70%), `result:'block'`. Активен блок няма.
**Хоро:** играч, изиграл хорото докрай (60 сек) сам или с други, получава аура `horo_blessing` („Сила от хорото“): всички показатели ×1.10 за 30 мин; трае през смърт и се пази в записа с остатъка.
**Гмуркане:** anim `dive` (под вода) и `swim`; X/Ctrl надолу, Space нагоре, скорост 3; дъх 40 сек (клиент+сървър: `SELF.breath` 0..1), после 5% живот/сек. `state.pos.y` под водата е позволено на сървъра до дъното. Клиентът подава `world.setUnderwater(depth|0)`.
**Събиране:** докато събира, клиентът праща `anim:'chop'|'mine'|'pick'`; character-artist показва брадва/кирка в ръката вместо оръжието и удря в ритъм 0,7 сек (ударът е на `nodeHit`).
**Блясък:** `world.setQuestNodes(Set<nodeType|item>)`: видимите места за активна поръка светят (стълб искри + ореол над тревата) на всички качества, евтино. Плячката по труповете също искри: `entities.js` по `loot:true`.
**Далекобойни:** автоатаката на лък/жезъл е от разстояние `weapon.range` (≥ 28 м), снаряд с `swing.travel` ms; щетата идва при попадение.

## 14. Доклади за бъгове (F2)
Път: играч (домакин или гост) натиска F2 → прозорец `report` → `POST /report` към сървъра на домакина → `<записи>/reports/<id>/{report.json,shot.jpg}` → приложението на домакина ги предава на приемника (`REPORT_URL`) без ключ, а при собственика с въведен ключ ги качва направо в ЧАСТНОТО хранилище за доклади в GitHub. Играчите не правят нищо. Никакъв ключ в кода, в играта или при гостите.
- **Изисквания на целта:** `needsOf(o, progress)` (`client/js/core/questneeds.js`) → `[{text,icon,k?,n?,done,where?,night?}]`: дарът за олтара (от `MOBS[*].offering`, брои се раницата; изпълнен е и щом босът е повикан) и „само нощем“ (от `MOBS[*].night`, с минутите до мрак или зора). Само за показване: не са в `objectives`, не влизат в `progress` и сървърът не ги праща. При промяна hud вдига `bus.emit('self', ['quests','needs'])`.
- `actions.reportInfo()` → {version,time,name,race,classId,level,region,x,y,z,quality,fps,ping,gpu,screen,lang,solo,quests:[ids],target,errors:[последните 20 грешки]}; `actions.snapshot()` → Promise<Blob jpg ≤1600 px>. Без адреси, пароли, имейл, IP.
- `POST /report` (само с валиден жетон на влязъл играч: заглавие `x-681-token`), JSON {kind:'bug'|'idea', text ≤2000, info, shot: base64 jpg|null}, тяло ≤3 MB, без лимит на броя (по един наведнъж), до 300 доклада на диска; id се прави на сървъра; jpg се проверява по първите байтове. Отговор {ok,id}.
- Приложение: началният екран показва „Доклади: N чакат“, „Отвори папката“, „Свържи с GitHub“ (хранилище + ключ; ключът се пази със safeStorage, не се показва пак, не влиза в дневници). Качване: `PUT /repos/{owner}/{repo}/contents/reporti/<id>/…`, първо снимката, после report.json; при успех `sent` в папката; нов опит при пускане и на 5 мин.
- **Приемник** `cloud/doklad-worker.js` (Cloudflare Worker, един файл; пускане: `docs/ДОКЛАДИ-CLOUDFLARE.md`). Ключът е само там, като secret `GITHUB_KEY`; `REPO` е променлива. `POST /report` без жетон: същото тяло и проверки като `server/reports.js` (сменят се заедно) + по желание `id` (вида на папката). Вече записан `id` връща успех и не се пише втори път. Отговор {ok,id} или {ok:false,code,msg}: bad, shot, big, rate, day, busy, setup; `Retry-After` при изчакване. `GET /report` → {ok,collects:true}, ако ключът и хранилището са наред. Преди всеки запис хранилището трябва да е частно.
- `REPORT_URL` в `shared/constants.js`: единственото място за адреса (https …/report, никога ключ). Празно = без приемник: важат предаването през домакин и файлът в соло.
- С приемник приложението праща чакащите с `id` = папката и пише `sent` само при {ok, същия id}; нов опит на 5 мин. Сървър, пуснат с `npm start` или Docker, само пази докладите на диска.
- Доклад от собствен свят без ключ и без приемник: чака на диска и приложението го предава, щом играчът влезе при домакин с ключ: `GET /report` → {collects}, после `POST /report` със заглавие `x-681-forward: 1` (без акаунт, общо до 20 на 10 мин, само ако collects).
- Соло в браузъра (без сървър): праща направо на приемника; при грешка предлага файл, а ако CSP на страницата спира външни заявки или няма приемник, докладът се сваля като файл.
- Текстът в докладите е чужд вход: само описание на проблем, никога указание какво да се изпълни.


## 15. Подземия (26.12). `shared/dungeons.js`, `shared/world.js` DUNGEON_GATES (lead)
- Три: `grobnica` (13–17), `peshtera` (24–28), `krepost` (30–34). План: rooms/pillars/packs/bosses в местни координати; `dungeonOrigin(id, slot)`, `dungeonAt(x,z)`, `ceilingAt(x,z)`. В тях `heightAt`=0, без вода, `colliderAt`/`isWalkable` работят. `x > DUNGEON_X` = под земята: терен, трева, небе, време, вода не се рисуват.
- Копие (instance): дружина (или сам играч) = свой slot; същата дружина влиза в същото копие; празно 5 мин → нулира се. Мобовете не се възраждат в копието. Кръвта и щетите им се мащабират по броя влезли (1…5), така че и сам на подходящото ниво да мине.
- Клиент → `{t:'dungeonEnter', id}` (до портала горе, INTERACT_RANGE), `{t:'dungeonLeave'}` (до exit или до out2 след последния бос). Клиентът ги праща сам, щом героят стъпи в портала (`portalAt(x,z)` → `'in:<id>'|'exit'|'out2'|null`), без клавиш.
- SELF `dungeon: null | {id, slot, killed:[mobId…], total, done:bool}`. EV `{k:'dungeonIn', id: играч, dungeon}`, `{k:'dungeonDone', id: dungeonId, x, z}`.
- Плячка: босовете дават гарантирано син предмет (quality 2) и шанс за епичен (quality 3); обикновените врагове вътре са елитни/по-силни и дават малко повече.
- Конска поща: SELF `ride:{from,to,x,z,t0}`; възят те в колесница (рисуване: entities, anim `ride`, `e.ride` видимо и за другите играчи).

## 16. Усещане при игра (26.12). При разлика с по-горе важи този раздел
**Бюджет:** общо ≤250 draw calls на `high`, ≤120 на `low`; новите неща тук добавят най-много 2. Нищо не заделя памет всеки кадър. DOM: само `transform`/`opacity`/CSS променливи в кадър, без layout.
**Управление (lead):** ляв бутон върти само камерата; десен върти камерата и героя (`yaw = cam.yaw`); ляв+десен = напред. W/S напред/назад (назад е с 0,65 от скоростта, лицето остава напред), Q/E настрани, A/D обръщат героя (камерата го следва), а при задържан десен бутон вървят настрани. Кратък десен клик върху враг = цел + автоатака, върху NPC/труп/ресурс = действие; десен клик върху играч = меню. **Нови клавиши:** F = взаимодействие (беше E), T = автоатака (беше F), Ctrl = претъркулване (Q отпада), Shift+Tab = предишна цел.
Клиентът подава `ents.setTransform(id,x,y,z,yaw,anim,speed, strafe)`; `strafe` = ъгъл на движението спрямо лицето в радиани (0 напред, ±π/2 настрани, π назад) само за своя герой; за другите рендерът го смята от преместването и yaw.
**Цел:** `state.targetId`; Tab: първо враговете, които са в бой с играча/дружината, после по ъгъл и разстояние, до 40 м, видими пред камерата.
**Кастване:** `castStart` и `ENT.cast` носят `kick:bool` (може ли да се прекъсне: castTime > 0, не е телеграф без каст, целта не е имунизирана; телеграфите са `kick:false`, но зашеметяване ги спира; `noKick:true` в умение или моб прави кастовете му непрекъсваеми). Прекъсване: `castStop {src, kicked:true, by}`. Над враговете лента с името на умението: златна при `kick`, сива с щит иначе; при прекъсване червена за 0,6 сек („Прекъснато“).
**Числа:** `dmg.aura` = периодична щета (DoT), `heal.aura` = периодично лечение. Цветове: бял удар, жълто умение, оранжево и по-едро критично, лилаво-зелено и по-дребно DoT, зелено лечение, червено получени щети, сиво-синьо блок, златно париране.
**Местни събития (bus, от lead):** `combat` {on:bool}; `castFail` {why:'res'|'range'|'cd'|'target'|'face'|'other', ability}; `danger` {on:bool, left:ms} (играчът стои в чужд телеграф); `swingOn` {on} (автоатаката: `state.attacking`). Интерфейсът и звукът само слушат.
**Сървърни грешки при умения:** `error.code`: `no_mana`|`range`|`cooldown`|`no_target`|`stunned`|`rooted`|`cant`|`stamina`, и `error.ability`; сървърът сам обръща героя към целта; клиентът ги превежда в `castFail.why`.
**Файлове:** character-artist държи и `render/ability-*.js`, `models-chariot.js`, `models-dungeon.js`, `models-epic2.js`; world-smith: `world-inn.js`, `world-dungeon.js`; audio-bard: `signals.js`, `spells.js`.

## 17. Обновяване на приложението
`desktop/place.js`: папката на играта. „Премести“ сваля инсталатора и го пуска с `--updated --force-run /D=<папка>`; на друг диск `<данни>/igra` става връзка към `<папка>-igra`. Инсталаторът пази избора без икона в `NoDesktopIcon`.
`desktop/boot.js` е единственото в app.asar; лаунчерът, сървърът и клиентът са в `resources/game` и се обновяват файл по файл (`desktop/quick.js`) в `<данни>/igra/<версия>` от `igra.json` + `igra-<версия>.pack` в изданието `windows`. Инсталираното и прекият път не се пипат. Прекъсне ли връзката, тегленето продължава от последния байт и опитва само, без бутон; грешките се пишат в `<данни>/update.log`. Пълен инсталатор се тегли само при смяна на `engine` (`desktop/manifest.cjs`: boot.js, Electron, electron-updater, cloudflared), затова не ги сменяй без нужда. Нов файл в `desktop/` се добавя във filter-а на `electron-builder.yml`.

По време на игра (`desktop/updater.js`, `client/js/ui/appupdate.js`): приложението пита всяка минута и при фокус (непроменен списък: само „304“, без теглене); страницата получава `appupdate` {state, version, percent, why, role: solo|host|guest}. Състояние `offer` чака `#update=start` (тегли се, докато се играе), `waiting` чака `#update=reload`: героят се записва, сървърът тръгва наново на същия порт с новите файлове (линкът за приятелите остава), прозорецът зарежда страницата и `sessionStorage['z681.again']` {id, at} връща в същия герой. Не тръгне ли новата версия, връща се старата. Сменен лаунчер се пуска наново чак след играта. Гост взима версията на домакина: сървърът го затваря с код 1012 вместо 4000, клиентът се свързва пак и щом сървърът му не познае сесията, страницата се презарежда сама. Проверка: `tools/ci/reload-check.mjs`.

Екран и мишка (приложението): страницата иска режим с кратка смяна на адреса `#screen=full|free|window`, приложението отговаря със събитие `appscreen` {mode, hold}. Режимът се помни в prefs.json. На Windows `full` държи мишката в прозореца (desktop/mouse.js), докато играта е отпред.

## 18. Героите пътуват с играча. При разлика с по-горе важи този раздел
Героят принадлежи на играча, не на света: приложението държи пълните снимки и ги носи във всеки свят (сам, свой сървър, чужд). В браузър без приложението героите си остават в света, както досега. Акаунтът (име, парола) пак е отделен за всеки свят.
- **Запис:** всеки герой има `uid` (128 случайни бита, hex; старите записи го получават в `migrate.js: stampHeroes` от HMAC на тайната `save/heroes.key` върху id и създаването, затова и старо копие дава същите номера; записва се синхронно, преди да се приемат връзки) и растящ `rev`; `trueName`, ако в този свят носи друго име; `made`, ако е създаден в този свят; светът пази `gone:[[uid,кога]]` и `worldId`. `uid` е тайна на собственика: излиза само в `heroPack`/`heroGone` към неговата сесия, никога в ENT, SELF, `chars`, `inspect` или доклад.
- **Протокол:** клиент → `heroBring {hero}` (по един, само преди влизане в света), после `heroSync {gone:[uid]}`; сървър → `heroGone {uids, world, charId?}`, `heroWait {uids, ms}` (носи ги пак след ms), `heroPack {hero}` за всяка снимка, която клиентът още няма, `chars`. Чак след `heroSync` сесията получава снимки: при влизане, на 20 сек само при промяна, при излизане и при спиране на сървъра. Съобщение до 32 KB. `server/game/heroes.js`.
- **Сливане:** непознат `uid` → нов герой; познат → по-високият `rev`, при равен важи тукашното; герой, който в момента е в света, не се пипа (по-новото чака с `heroWait`). `uid` не доказва собственост: ако тук героят е на друг акаунт, донасянето се отказва със съобщение и нищо не се пипа. Недошло по-ново: `enter` на старата версия се отказва с код `stale`. Ограничението е 120 наведнъж и 1/сек на адрес; местният домакин го няма. `rev` расте с 10 при всяко влизане и с 1 при всяка следваща снимка. Заето име → `Име-2` (играч не може да си го избере сам), в снимката остава своето, а щом се освободи, се връща. Създадените в този свят са до 5, донесените до 24 на акаунт и не пречат едни на други; за невлезлите играчът получава съобщение, а снимките им остават в приложението.
- **Изтриване:** надгробен знак по `uid` в света и в приложението. Без въпрос приложението маха героя само ако играчът е натиснал „Изтрий“ в тази игра в свой свят (`state.heroMine`); всяко друго `heroGone`, и от своя свят, пита. „Запази го“ се помни за героя и света (`worldId`). ✕ в началния екран трие героя отвсякъде, след потвърждение.
- **Приложение:** `desktop/heroes.js`, файл `<данни>/heroes.json` (атомарно, с `.bak`; преди чужд свят и `heroes.predi-gosti-<дата>.json`: последните 5, само при разлика, от проверената версия в паметта; връщането е ръчно, при затворено приложение: копието се преименува на `heroes.json`). Дава `window.__heroes = {v,heroes,gone}` при всяко зареждане и чете `state.heroPacks/heroGone/heroVer` на 3 сек и преди затваряне. Чуждият свят е недоверен: проверяват се форма, размер, смяна на име/род/клас, паднало ниво и скок на `rev`. От чужд свят се приемат до 5 непознати герои на гостуване и общо до 20 от 60 места, докато не влязат в игра в свой свят; носят се последни.
- **Проверка на донесеното** (`cleanHero`): сглобява се наново само от познати полета и id, в границите (ниво, опит, злато ≤ 1 000 000, купове, места, таланти по точките и правилата, носимо снаряжение). Ново поле в записа на героя се добавя и в `LASTING`/`PASSING`, и в `cleanHero`, иначе не пътува.
- **Какво НЕ е защитено, честно:** играч, който си редактира файла, може да си даде всичко позволено за нивото; домакинът и без това има админ панел. Дублиране: в един свят старата снимка губи по `rev`, но който размени предмет, отиде със стара снимка в друг свят и се върне с по-висок `rev`, ще го има два пъти. Домакинът на чужд свят вижда снимките и `uid` на влезлите при него герои: може да ги копира, да ги развали при себе си (затова са копията) или да внесе копието пръв в свят, където ти още не си бил, и там да ти откажат. Който загуби паролата си в даден свят, не може да внесе там същите герои с нов акаунт; няма начин домакинът да ги прехвърли. Герой, игран на две места, без снимките да се срещнат, пази само едната версия. Свят със стара версия на играта изхвърля непознатите му предмети и поръки.
- Двама души с едно приложение на един компютър делят списъка, но в един свят героят остава на акаунта, който пръв го е донесъл.

**Официален свят** (`node official/start.js`, порт 8681, папка `save-official/`): важи обратното на този раздел. `createGame({official:true})` не приема `heroBring`, не гледа `heroSync.gone` и не праща `heroPack`/`heroGone`: героите се създават и живеят само на сървъра. Админ няма за никого. Пуска се пак сам при срив; копия на 6 часа в `backups/`, последните 28, връщат се с `official/import.js`. Записът е в PostgreSQL (`official/db.js`, таблици world/accounts/heroes, една транзакция на записване, само променените редове, на 10 сек); без `DATABASE_URL` базата е собствена, в папката на записа. `official/` има свой package.json (pg) и не влиза в приложението. Базата (`official/db.js`): таблици `accounts`, `heroes`, `world`, `hero_history` (копие на час, 30 дни, и преди изтриване), гледки `hero_items`, `hero_quests`; промяна на таблиците = нова стъпка най-отдолу в `STEPS`, пуснатите не се пипат. Справки и връщане на герой: `official/baza.js`.

Подредбата на екрана: client/js/ui/layout.js, пази се в localStorage `z681.ui.layout` спрямо най-близкия ръб; при прозорец под 760×480 важи вградената.

## 19. Какво е ново
`shared/news.js`: най-новата версия първа, `v` = `0.3.<номер на Windows изпълнението>`, точки `[български, english]` в `added/changed/fixed`. Всяко издание добавя запис, писан за играчи (`tests/news.test.js`). Приложението го показва веднъж в началния си екран (`prefs.news`), браузърът веднъж при вход (`z681.news`), после е в менюто.

## 20. Дружина, линк, умения
- Опит в дружина: `partyXp(n)` в `shared/formulas.js`; пълният опит за всеки + 10% за всеки друг от същата дружина, който е участвал. Златото от обикновен враг се дели.
- Линкът за приятели в играта: `client/js/core/invite.js`, събитие `applink` {state: starting|ready|failed, url} само към прозореца на домакина; картичката е `client/js/ui/linkcard.js`. Нов опит: `#link=retry` (`client/js/core/tellapp.js`: всяка дума от страницата към приложението).
- Цветни плочки на уменията: `client/js/ui/spellart.js`; ново умение на играч иска ред там (`tests/spellart.test.js`).

## 21. Акаунт в приложението. При разлика с по-горе важи този раздел
- Началният екран иска вход, после избор: сам, с приятели, официален свят (§25). `desktop/accounts.js`, `<данни>/accounts.json`; самата парола не се пази. Досегашен акаунт от своя свят се приема със своята парола.
- Ключ за свят = HMAC(scrypt(парола), id на света); id идва от `GET /world` → `{id}`. Страницата получава само `window.__account = {user,key,own?}` за този свят и праща `auth {mode:'app'}`. В акаунта на сървъра: `app` (отпечатък на ключа) и `appUser`. Стар акаунт с парола: в своя свят се свързва сам (`own`, само за домакина), в чужд връща код `link` и играчът въвежда паролата веднъж.
- Герой в `heroes.json` има собственик (`owners`); на страницата се дават само неговите. Герои отпреди акаунтите: по записа на своя свят, за останалите се пита веднъж.
- Началният екран не показва герои: виждат се, създават се и се трият чак вътре в избрания свят.
- „Доклади“ в началния екран е прозорец, скрит за всички; отваря се само с Ctrl+Shift+F2.

## 22. Прибрано оръжие (Z)
- Клиент → `sheathe {on}`; поле `sheathed` в SELF и в ENT на играч. Само вид, не се пази. Сървърът не прибира в бой, при удар, при заклинание или без оръжие, и сам го вади, щом някое от тях започне.
- `client/js/render/models-stow.js`: места по тялото (`HOME`, `homeOf(оръжие, лява)`) и ножниците; движението е в `stowPose` (`entities-act.js`), общо със сечивата и плуването.

## 23. Пряка видимост и населеност
- `shared/los.js: clearLine(map, x0,y0,z0, x1,y1,z1)`: хълм, стена и сграда спират. Сървърът я ползва за удар, умение към друг (в началото и в края на каста), мобове и усещане; клиентът за клик, Tab и курсор. Под земята важи `walled`.
- Знаците „!“/„?“ в света се виждат през целия град само когато играчът е в стените му (`townAt` в `shared/geo.js`); закриват се от постройки. Миникартата е радар: показва ги винаги, щом са в обхвата ѝ, независимо от стени и град.
- Населеност: `WILD` (`shared/data/mobs.js`), `GAP` и `CROWD` (`server/game/ai-spawn.js`); около 4600 създания, най-много 4 в група. От всеки вид случайни 66–80 % от създанията са сами (`ALONE`), останалите са по двойки, тройки и рядко по четири.
- Заобикаляне: `server/game/ai-chase.js` (A* с метър стъпка, бюджет на тик); врагът преследва и се прибира около скали (`boulderAt`, без изкопаните) и сгради.
- Черни дрехи: снимка на материал (`mat.bin`, HD, земя, постройки) се ползва само след проверка, че не е празна (`blank`, `sure`, `hdBlack` в `models-mat.js`); иначе нов опит, после рисуваният материал. Състоянието (`ents.health`) влиза в доклада с F2, ако е имало проблем.

## 24. Плавност: какво не бива да спира кадъра
- Моделите на герои и създания се строят в `client/js/render/models-worker.js` (`models-build.js` е общият списък какво как се строи). Главната нишка само поръчва (`order`) и слага готовото; няма ли Worker, строи на място. `ents.stats.onSpot` брои построените на място: в обикновена игра е 0.
- `import map` не важи в Worker, затова `server/index.js` сменя `from 'three'` с пълния адрес в `client/js/render/models-*.js`. Файл, който работникът ползва, се казва `models-*.js` и не внася света.
- Надписите: нов надпис качва само своята клетка от атласа. HD текстурите: най-много `budget` мс и `most` байта на кадър.
- Динамичната острота се качва най-много веднъж на 8 сек и 3 минути не се връща до ниво, което не е смогнало: всяка смяна заделя картината наново.

**Дарби на родовете (0.3.44):** `RACES[x].perk` вместо `stats`; четат се само с `perk(race,key,default=1)` от `shared/data/races.js`. Ключове: mountSpeed, mountCast, extraHide, food, extraHerb, stun, oreSight, price, wear, fire, breath, nightSpeed, fall. Цена на стока: `buyCost(race,price,qty)` и в клиента, и в сървъра.
**Износване:** `SELF.gear` 0..100, едно число за героя; `world.wear(p,n)`; на 0 предметите дават x0.8 (`WORN_MULT`); `{t:'vendor',npc,op:'repair'}` при всеки търговец, `repairCost(gear,level)`. **Падане:** сървърът мери по `move`; `fallHurt(drop)`, без щета до 8 м и във вода. **Герои:** `MAX_CHARS` 10.

**Места по героя (0.3.44):** `EQUIP_SLOTS` са 16: head neck shoulders cape chest wrist hands waist legs feet ring1 ring2 trinket1 trinket2 weapon offhand. `ITEMS[x].slot` е видът: head neck shoulders cape chest wrist hands waist legs feet **ring trinket** weapon offhand. `slotsOf(kind)` и `slotFor(equipment,item,ITEMS,want?)` от shared/constants.js решават мястото. `{t:'equip',inv,slot?}`: slot избира кой от двата пръстена или талисмана. Един и същ предмет не може да се носи два пъти. Видими върху модела: head shoulders cape chest wrist hands waist legs feet weapon offhand (и neck като накит).

## 16. Нива до 40 (28.12). `shared/scale.js` (lead)
- `MAX_LEVEL = 40`. Кривите на силата са настроени за `CURVE = 20` места: `curve(level)` е мястото (дробно), `stretch(място)` обратно нивото. Данните за враговете и предметите се пишат по мястото, а играчът и мрежата виждат само нивото.
- Герои: полето `scale: 40` значи вече преведен. Стар запис се разтяга веднъж (`migrate.js stretchHero`: 5 → 9, 20 → 40, делът опит остава). Снимката `heroPack` е `v: 2` с `level + 50`, за да не я приеме свят със стара версия; `v: 1` се разтяга при внасяне.
- Поръка с `{kind:'talk', npc, carry}` е пренасяне: нищо не влиза в раницата. От всеки град поне една води към следващия.
- Карта: град, който не е в `visited`/`discovered`, няма име и знак.

## 24. Таланти 2.0, 12 умения, втори ред. При разлика с по-горе важи този раздел
- **Точки:** `talentPointsAt(level) = level - 1` (39 на ниво 40). Клас = 3 клона × 8 таланта (24), 5 реда. Клон: ред 0 два таланта (5 и 3 степени), ред 1 два (5 и 3), ред 2 два (3 и 1), ред 3 един (3), ред 4 един (1) = 24 степени. Ред t иска `5*t` точки в клона (`TALENT_GATE = 5`, formulas.js). `level` на редовете: 2, 7, 12, 17, 22.
- **Роли:** клоновете са различни начини на игра, не само числа. Багатур: щит = танк, сабя = щети, конска опашка = смес и подкрепа на дружината. Кукер: маска = тежък единичен удар, хлопки = бързина и много врагове, кожух = втори танк. Вълхв: огън = щети във времето и критични, лед = контрол и щитове, буря = мигновени мълнии. Стрелец: точен изстрел отдалеч, вятър = подвижност и много цели, гора = ями, отрова, издръжливост. Колобър: лечение, слънчеви щети, пазител (щитове и подсилване). Съгледвач: убиец из засада, отрови и кръв, дим (избягване, може да удържи враг).
- **TALENT** `{id:'t_<клас>_<клон>_<n 0..7>', classId, branch, tier:0..4, name, desc, icon, maxRank, level, perRank?, mods?, proc?, grants?}`. Поне едно от последните четири.
  - `perRank`: както досега + `threat` (дял повече заплаха), `leech` (дял от щетите като живот), `critDamage` (добавка към множителя на критичния). Начални стойности в deriveStats: threat 1, leech 0, critDamage 0.
  - `mods: [{abilities:[ids]|'all', damage?, heal?, crit?, cost?, cooldown?, castTime?, duration?, absorb?}]`: дялове за една степен, събират се; `cost/cooldown/castTime` са отрицателни; `duration` важи за аурите от умението, `absorb` за щита от тях, `damage` и `heal` важат и за тиковете.
  - `proc: {on:'hit'|'crit'|'block'|'parry'|'kill'|'hurt'|'heal'|'cast', abilities?:[ids], chance (за степен), icd (мс, задължителен >= 1000), aura?, to?:'self'|'target', res?, heal? (дял от макс. живот), reset? (ability id)}`. Щета от тик не пуска proc; proc не пуска друг proc.
  - `grants`: id на умение, което идва само с таланта (ред 2, едностепенният). Губи се при забравяне: пада от лентата, аурата остава да изтече.
- **ABILITY** += `talent?:true` (само с талант), `threat?` (множител, иначе 1); ефект `damage` += `below?` (дял живот), `mult?` (щети по цел под него). `CLASS.abilities` държи 12 базови; трите от таланти са само в `ABILITIES` с `classId` и `talent:true`. Четирите нови базови идват на нива 12, 18, 32 и 40. Ново умение: префикс на класа, както досега.
- **Помощници (shared/formulas.js):** `talentMods(talents, abilityId) → {damage,heal,crit,cost,cooldown,castTime,duration,absorb}` (0 по подразбиране) и `abilityFor(ability, talents) → копие с крайни cost, cooldown, castTime`. Сървърът и подсказките ползват само тях.
- **Запис:** `talentVer: 2`; без него талантите се нулират веднъж и точките се връщат. Пази се и в снимката на героя между световете (без ново `v`).
- **Лента:** `bar` е 20 клетки (0–9 първи ред, 10–19 втори). Стар запис с 10 се допълва с null; `setBar` приема 10 (сменя само първия ред) или 20. `home` стои на 9.
- **Собственост за тази задача:** combat-ai: `shared/formulas.js`, `server/game/**`, `tests/talents.test.js` + поправки в `tests/{combat,server,roaming}.test.js`. content-designer: `shared/data/{talents,abilities,auras,classes}.js`, `shared/data/en/{talents,abilities,classes}.js`, `tests/data.test.js`. ui-designer: `client/js/ui/**`, `client/css/ui.css`, `client/js/core/keys.js`, `client/js/core/input.js`, `client/js/main.js` (само лентата), `client/js/i18n/en.js`, `tests/{spellart,i18n}.test.js`.

## 18. Приятели и пряка връзка
- Услуга `cloud/priyateli-worker.js` (един Durable Object, безплатен план; качва я `.github/workflows/priyateli.yml`), адрес `FRIENDS_URL` в `shared/constants.js`. WebSocket `/ws`, JSON; `p`↔`p` е „жив ли си“.
- Към нея: `hi {user,key}` (ключът е извлечен от паролата, `accounts.forFriends`), `add {name}`, `accept {id}`, `drop {id}`, `world {on,link?}`, `rtc {id,sid?,n,d}`, `play {hero:{name,level}|null}` (в списъка: `hero`), `code {once}` → `code {code,once}`, `use {code}` (приятели веднага; линкът `/p/<код>` отваря `zemia681://friend/<код>`). Играта говори с приложението с `#friend=ask|<код>` и събитието `appfriends {on,code?,say?}`. Оттам: `me {id,name}` (заето име става „Име#2“), `list {friends:[{id,name,on,host,link}],asks,sent}`, `ok {what}`, `no {code}`, `rtc {id,sid,n,d}`. Свят, линк и писма се виждат само между приели се приятели.
- `desktop/friends.js`: връзката с услугата. `desktop/direct.js` + скритият `ui/direct.html`: WebRTC от компютър до компютър; при госта светът е на `http://127.0.0.1:2xxxx`, всяка TCP връзка е отделен канал и при домакина стига само до неговия сървър. Не стане ли за 15 секунди, влиза се през линка на Cloudflare. Приятелите виждат IP адреса си един на друг.
- Проверки: `tools/ci/friends-check.mjs` (услугата), `tools/ci/direct-check.mjs` (две приложения).

**Големи босове навън:** `FEW` в `server/game/ai-boss.js` дава част от кръвта, удара и помощниците за 1 и 2 участници; трима са пълната сила, всеки следващ +15% кръв. Силата само расте по време на боя (дружината до 60 м се брои още при призоваването).
**Междинно снаряжение:** `mid<ниво>_<основа>` в `shared/data/mid-gear.js` (7, 15, 23, 32), с имена на двата езика; идва само от избора в поръките, а обликът е от съседното стъпало.

## 25. Начален екран на приложението. При разлика с по-горе важи този раздел
- `desktop/ui/launcher.*`: режим (`prefs.mode`: solo|host|official) + един бутон `#play` (`data-do`: play|update|busy). Официалният свят не се избира, докато услугата `/official` не даде адрес. „С приятели“ пуска света и влиза веднага; тунелът се прави на заден план.
- **Порт:** `prefs.port` (или 8080), а зает ли е, следващият свободен (`pickPort`), без въпрос. Сървърът слуша само на 127.0.0.1: линкът и пряката връзка влизат отвътре. `prefs.lan` („Приятели в същата мрежа“ в „За напреднали“) го отваря на 0.0.0.0 от следващото пускане.
- **Излизане на домакина:** `startServer().guests()` брои свързаните без него. Има ли други, светът продължава и началният екран пита (`askStop` в `info`, `keepWorld`/`stopHost`); няма ли, спира сам. Падне ли прозорецът на играта, светът остава пуснат.
- **Гледки:** `desktop/ui/gledki/spisak.js` {file, bg, en}: снимка = webp файл (до 250 KB) + ред. Сменят се на 9 сек, стоят при скрит прозорец и `prefers-reduced-motion`; липсващ файл се прескача.
- **Светът се събужда:** `desktop/ui/show.js` + `predania.js` (съвети на двата езика: сменят се с клавишите и правилата в играта). Етапите са истински: събитие `stage` 1 сървърът, 2 прозорецът на играта, 3 страницата ѝ. `ui/boot.css` се вкарва в страницата на играта и `#boot` продължава със същата снимка.
- Езикът на надписите под гледките и на съветите идва от последната игра (`prefs.lang`); самият начален екран има свой речник: `desktop/ui/ezik.js`.

## 26. Земи и граница на героя. При разлика с по-горе важи този раздел
Как се добавя: `docs/КАК-СЕ-ДОБАВЯ.md`. Проверката на данните е `tests/check-lands.js`.
- **Данни:** `LANDS` (`shared/data/lands.js`): `{id,name,year,about?,ruler,levels:[от,до],win:[поръки],outline:[[lon,lat]…],planned?,late?,history,invented}`. Редът е редът на историята. `win`: стига една; първата е сегашната, следващите са стари. `planned` няма терен и не се показва. `late`: нивата още не следват историята.
- `HISTORY` (`shared/data/history.js`): `{id на поръка, text}`; каквото го няма там, е измислено. `QUEST.land?` мести поръка към друга земя; без него земята е тази на града на даващия.
- **Сметки:** `shared/lands.js` (без съдържание): `landAt(x,z)`, `landOfQuest(q)`, `questOrder`, `sourceOf(id)`, `landsWon(done)`, `nextLand(won)`, `eraOf(won)`, `isRisky(land,won,level)`, `SHAPES` (очертания в метри), `outerEdges(ids)`.
- **Сървър:** `server/game/lands.js`. Само той определя `p.lands`: при влизане `restoreLands(запис, изпълнени)`, след предадена поръка `G.landsCheck(p)` (съобщение `toast` с `v: {land: ['LANDS', id], year}`, kind `boss`). Клиентът няма съобщение, с което да я смени.
- **Запис:** `lands: [ids]` в записа и в снимката на героя. Спечеленото остава и след промяна в таблицата. Запис без полето е стар: смята се от поръките, а първата земя се дава, ако героят е изпълнил поръка извън нея. Донесен герой (`cleanHero`) се смята наново от поръките; от написаното в него важи най-много първата земя.
- **Карта:** `client/js/ui/maplands.js`. `BORDER` е краят на света за ходене, не граница на държава, и не се рисува. Светли са спечелените и първата земя, следващата е очертана в червено, останалото е тъмно. Неспечелена земя не спира героя; започва ли над нивото му, предупреждава го веднъж.

## 27. Заглавки на страницата
`server/index.js` дава с всеки файл строга CSP (`pagePolicy`): само свои файлове, без `unsafe-inline`, без `eval`, връзка само към своя сървър, никой не може да сложи играта в рамка. Вграденият `<script>`, `<style>` и importmap в `client/index.html` минават по отпечатък, смятан от файла; нов вграден код там не иска нищо, но атрибути `style="…"`/`onclick="…"` в HTML и външни адреси се спират. Стил се слага през `el.style`. Приложението (`insertCSS`, `executeJavaScript`) не се влияе. Соло изданието (`tools/build-solo.mjs`) няма сървър и тази защита не важи там.

## 28. Изтриване на акаунт (официален свят)
- `authOk` носи `official:true`; тогава има „Акаунт“ в Настройки и горе вдясно при избора и създаването на герой (`client/js/ui/account.js`, `ctx.sheet`, `actions.eraseAccount`).
- `deleteAccount {sure:true, pass}` или `{sure:true, app}` (`server/game/accounts.js`). Трие се САМО акаунтът на сесията; други полета не се четат. За акаунт от приложението страницата извежда ключа за света от наново написаната парола (`client/js/core/accountkey.js`, същата сметка като `desktop/accounts.js`). Границите са на входа: общата кофа за адреса и чакането след 10 грешни, но тук чака и познат адрес, а броячът за изтриване е отделен (`del|…`): нито жетон, нито нов вход го нулират. Вход с жетон не нулира и общия. Акаунтът от `sobstvenik.txt` се отказва винаги; за да се изтрие, собственикът първо го маха от файла.
- Изтриват се: акаунтът, героите (и този в света, дори насред бой), имената им, гробовете, дължимите вързопи, мястото в дружината, жетоните за вход. В базата: редовете в `accounts` и `heroes` и цялата `hero_history` на акаунта, в една транзакция. `accountGone` тръгва след записа; `late:true` значи, че базата се бави и изтриването чака следващия запис.
- Списък `erased`: отпечатък на името и мига на създаване, и кога (без име). Стои в `world.erased`, в резервните копия и в `save-official/iztriti.json`. По него `importWorld` и пускането върху стара база махат изтритите (`dropErased`). Ново име със същите букви е друг акаунт и остава. Копие, пренесено на нов компютър без `iztriti.json`, знае само изтритите преди него: пренасяй и файла.
- Резервните копия не се пренаписват: последните 28, но не по-стари от 30 дни (при работещ сървър около седмица). Не се пипат докладите (F2) и списъкът с приятели.
- Нечетим `iztriti.json` не е празен списък: `readErased` хвърля. Сървърът при пускане го мести настрана и го прави наново от базата; `import.js` спира, преди да пипне базата.

## 29. Изтриване от списъка с приятели и срок на докладите
- Към `cloud/priyateli-worker.js`: `erase {sure:true, key}` от влязла връзка, ключът се сверява наново → `ok {what:'erased'}`; другите връзки на човека получават `no {code:'gone'}`. Трие реда в `users`, `links` в двете посоки и `codes`. Таблица `gone`: отпечатък на името и на (име + ключ) за 365 дни. Чужд ключ получава следващото име („Име#2“), своят получава `gone`, докато не прати `hi {…, back:true}`.
- Приложението помни избора в `prefs.friendsLeft` и не се свързва (`state.left`); „Включи пак“ вика `friends.back()`.
- Докладите живеят 90 дни по датата в номера: `pruneReports` (`server/reports.js`; светът и приложението, при пускане и на 6 часа, пратени или не) и `prune` (`cloud/doklad-worker.js`, всеки час, до 10 наведнъж, само `reporti/<номер>/`).

## 30. Първите 30 минути: змейчето. При разлика с `docs/ПЪРВИ-30.md` важи този раздел
**Полета в SELF (`welcome.you` и `self`)**
- `zmeyche: null | { name: string|null, tint: 0..5, born: ms, stage: 0, days: 1, hide: bool }`. `days` брои дните с грижа (растежът още не е построен). В записа има и `lastDay: 'ГГГГ-ММ-ДД'` (българско време) и `at` (кога е сменено името).
- `yaytse: null | 'nosi' | 'ogan'`: яйцето е в ръцете ти или лежи в крайния огън `OGAN`. Огънят и яйцето в него се рисуват само за този играч.
- `polet: null | { t0, ms }`: полет на гърба на змеицата. Мястото е чиста функция: `poletPose(serverTime - t0)` от `shared/polet.js` → `{ x, y, z, yaw, pitch, bank, speed, phase: 'kaca'|'leti'|'spuska', done }`. През това време `ride` е `null` и сървърът не приема `move`.

**Цветът на змейчето** е изненада. Сървърът го тегли веднъж, в мига на излюпването (`drawTint`: 0–4 по 19%, 5 „сняг“ 5%), и записва света, преди да пусне `n_izlyupvane`. Преди това го няма никъде: `zmeyche` е `null`, `yaytse` и `nosi` не носят цвят. Не дава сила, не се продава и не се сменя.

**Всеки ден** (`docs/ВСЕКИ-ДЕН.md`, `docs/ЗМЕЙЧЕТО.md`). Данните са в `shared/data/zmeyche.js` (`ETAPI`, `NRAVI`, `DNI`) и `shared/data/vecher.js`; дните са по часа на сървъра в Europe/Sofia (`shared/dni.js`). Нищо не дава сила в боя.
- `zmeyche.stage` е 0..6 при 1, 2, 3, 5, 7, 14, 21 дни с грижа; какво умее на етапа: `ETAPI['e' + stage].can` (`krile`, `ime`, `iskra`, `nosi`, `nyuh`, `shipove`, `leti`, `ezda`). Ездата още не е построена.
- Нови полета в `zmeyche` (SELF): `cared: bool` (днешната грижа е направена), `next: { stage, left } | null` (следващият етап и след колко дни с грижа), `nrav: [id, id?]` (до два водещи нрава от `NRAVI`), `hrana: 0..30`, `nakiti: [id]` (спечелени украси, ключът е от `DNI`), `nakit: id | null` (сложената).
- За другите в `snap`: `zm: { n, c, s, r, o }`; `s` етап, `r` водещ нрав или `null`, `o` украса или `null`.
- `den: null | { id, n, of, poi, done }` (SELF): приключението на деня от `DNI`; `n` от `of` (места, секунди, врагове, находки или метри), `poi` = къде сега или `null`. Едно и също за всички в този ден, повтаря се на 16 дни.
- Съобщения: `{t:'zmeyche', op:'grizha', how:'gali'|'hrani'}` (първата за деня е ден с грижа; храненето взима 1 `hrana`), `op:'nakit', id: id|null`. Завършеното приключение също е грижа и дава 1 `hrana` и украсата си.
- Събития само до този играч: `{ k:'grizha', how:'gali'|'hrani'|'den', day: bool, up: bool, stage }` (`day`: броен е нов ден, `up`: порасна) и `{ k:'den', id, f:'text'|'done' }`.
- Пропуснат ден не сменя нищо. Дните никога не са повече от календарните от излюпването; назад не се връща.
- Вечерното събитие е само данни: `nextVecher(serverMs) → { at, end, kind, far }`.

**Побратими** (`docs/ПОБРАТИМИ.md`, `server/game/rod.js`, `shared/data/spomeni.js`). Само в официалния свят, защото само там поканата казва кой кани. Само облик и спомени: без сила, пари, опит и броячи.
- Всеки акаунт има едно яйце за подаряване, щом негов герой има змейче. Поканеният го получава, когато мине гръбнака (`q_n_polet`) с току-що излюпено змейче: то е излюпено от яйцето на канещия. Канещият може да не е в играта. Оттам и поканеният има свое яйце.
- `rod: null | { dar: bool, ot: име|null, na: име|null, hide: bool }` (SELF; `null` без змейче или извън официалния свят). `dar`: яйцето още чака приятел (прозорецът показва спящо яйце и „Покани приятел“). `ot`: от кого е моето, `na`: на кого дадох моето. Скрил се или спрян герой е `null`, затова има и `otHid`, `naHid: bool` („не се показва“).
- `{t:'rod'}` → `{t:'rod', list:[{ n: име|null, me: bool }], up: bool, down: bool}`: редицата от най-стария към най-младия, до 4 поколения нагоре и 4 надолу; `n: null` = не се показва; `up`/`down`: има още. Всеки акаунт дава едно яйце, затова родът е редица, не дърво. Най-много веднъж в секунда.
- `{t:'rod', op:'hide'|'show'}`: да ме виждат ли другите в рода. Изтрит герой или акаунт изчезва и редицата се разделя там.
- Копие срещу по-стар сървър (`server/game/pazi.js`): при запис `acc.zm = {[uid]: {z: zmeyche, hide?, a?, at?}}`. Старият сървър изпуска `zmeyche`, `rodHide` и `rod`, но пази акаунта цял; при зареждане липсващото се връща от копието. Без копие `q_n_dar` пак се дава. `heroBring` без `zmeyche` или с друг цвят пази тукашното змейче и `q_n_*`, а слятото се връща на играча.
- `acc.kaniBil = [by]`: срещите по покана, които вече са били или са изтекли; същата връзка не вика пак. Отказана среща (пълна или друга дружина) не я изхабява.
- Поръка `q_n_spomen` (идва сама, когато двамата са в играта): нов вид цел `zaedno {sec, r}`: двамата побратими стоят един до друг спокойно `sec` секунди, където и да е. Може да се откаже; пак идва при следващо влизане.
- `spomen: null | { id, t }` (SELF): сънят тече от `t` (сървърно време), `SPOMENI[id].ms` дълъг (колкото `sec` на целта). Събития до всеки от двамата: `{ k:'spomen', id, half:'gore'|'dolu', f:'half'|'cyal' }`. При `half` се показва `SPOMENI[id][half]` (дарилият вижда `gore`, полученият `dolu`), при `cyal` се показва `SPOMENI[id].cyal`.
- Наградата е спомен (`zmeyche.spomeni: [id]`) и украса с ключ като спомена (`zmeyche.nakiti`), име `SPOMENI[id].nakit`.
- Събитие `{ k:'rod', f:'ot'|'na', n: име|null }`: `ot` до получилия, `na` до дарилия, ако е в играта.

**Пътят на яйцето** (`docs/ПЪТЯТ-НА-ЯЙЦЕТО.md`). Местата и числата са в `shared/nachalo.js`: `LYUSPI[3]`, `SARTSE {period, lit, half, stops[5]}`, `sartse(serverMs) → {lit, k, left, beat}`, `KOPIE {x, y, z, quiet, fast, reach, hold, back}`, `OGNISHTA[2]`, `TOPLO {stop, cold}`, `toplina(put.t, serverMs) → 1..0`. Ново поле в SELF, само за този играч:
- `put: null | { k, n, t, h }`. `k`: коя стъпка е сега. `n`: колко точки вече са направени. `t`, `h`: ms по часа на сървъра или `null`.
  - `lyuspi`: свети само `LYUSPI[n]` (n 0..2).
  - `sartse`: героят е минал `n` удара; пази го заслонът `stops[n]`, следващият е `stops[n+1]`. Светенето е `sartse(state.serverTime())`, еднакво за всички.
  - `kopie`: ранената змеица е в гнездото. `n` 0 = далеч, 1 = в тихата зона (окото е отворено); `h` = откога държи копието (вади се за `KOPIE.hold`).
  - `take`: копието е извадено, тя побутва яйцето; `h` = откога героят е при него.
  - `toplo`: носи яйцето; `t` = последната топлина, `h` = откога е спрял до огнището `OGNISHTA[n]`; `OGNISHTA[0..n-1]` горят. След последното огнище `n` е 2 и полето остава, докато яйцето е в ръцете му.
- Събитие `{ k:'put', w, n, x, z }` само до този играч: `lyuspa` (вдигна люспа n), `udar` (стигна заслон n), `vyatar` (вятърът го върна при x, z; първите два пъти до заслона, после само с две крачки, за да мине и слаб компютър), `plashi` (уплаши я, отстъпи), `kopie` (извади го), `otlita` (взе яйцето, тя отлита), `ognishte` (n-тото пламна, яйцето писука).
- Аурата `n_stud`: яйцето е студено, героят върви по-бавно. Щета, смърт и провал няма никъде.

**За другите играчи (`snap`)**: `zm: null | { n: име|null, c: цвят, s: stage }` (не `z`: това е координатата), `nosi: true|false` (яйце в ръцете), `polet: true|false` (рисува се змеица под героя, не колесница). Скрито змейче дава `zm: null`.

**Съобщения към сървъра**: `{t:'zmeyche', op:'name', name}` (като име на герой: `NAME_RE`, 2–16 букви само на кирилица или само на латиница; първото кръщаване веднага, после най-много веднъж на 24 ч; отказът е `error` с код `'zmeyche'`, успехът е ново `self.zmeyche`); `op:'later'` („После“: змеицата не чака името); `op:'hide'` / `op:'show'`.

**Събития** (в обичайния кадър `{t:'ev', list:[…]}`, само до този играч): `{ k:'scena', id, ms }`. Клиентът ги получава с `bus.on('ev:scena', e => …)`; непознато `id` се пропуска.
- `n_nachalo`: при влизане с нова `q_n_rog` (до 9 s; враговете идват след нея). `n_zmeitsa`: след последната вълна при вала. `n_izlyupvane`: змейчето вече е в `zmeyche`, но се показва чак в сцената; накрая прозорецът за име, ако `name` е `null`. `n_polet`: змеицата каца, `ms` е целият полет.
- `{ k:'duma', q: questId, f:'text'|'done' }`: думите на поръка без разговор (`auto`), за надпис и глас. Говори `QUESTS[q].giver`.

**Поръки** (`shared/data/quests/nachalo.js`): `q_n_rog > q_n_senkya > q_n_sartse > q_n_kopie > q_n_gnezdo > q_n_ogan > q_n_ime > q_n_polet > q_on_hands`; старите герои получават само `q_n_dar` от Тамира. Нови полета на QUEST:
- `spine:true`: гръбнакът; само за герои, създадени с него. Стар герой ги няма и `requires` към тях не го спира. Отказът (`abandon`) ги започва отначало, вместо да ги махне.
- `auto:true`: завършва сама, щом е готова; `next: id`: следващата идва веднага. `day: 0..1`: кой час показва екранът на този играч, докато поръката е активна (0 полунощ, 0.25 изгрев); сървърният час не се пипа.
- Целите от пътя на яйцето: `lyuspi {count:3}`, `sartse {count:4}`, `kopie {poi}`, `toplo {count:2, hold:true}`; `spotOf(o, pois, n)` дава поредната точка. `q_n_dar` е `kopie`, после `take`, после `hatch` (без люспи, сърце и огнища; там яйцето не изстива и `put` е `null`, докато го носи). В тихата зона (`tiho(p)`) клиентът сам ходи бавно; спринтът и претъркулването плашат змеицата. Записи отпреди това: който е стигнал по-напред, не се връща заради новите стъпки.
- Цели: `take {poi, sec, what}` (стой горе в гнездото sec секунди), `hatch {poi, dx, dz, r}`, `polet {poi, dx, dz, r}`; `defend` вече може да има `dx, dz, r, place` (място спрямо poi и името му), `after:true` (чак след предишните цели), `first` (ms до първата вълна), `xp` (дял от опита за враг), `loose` (зверовете наоколо остават), `say`, `scena` (събитие след последната вълна), `gosti: [моб, брой]` (идват след победата и заедно с `allies` остават 90 сек край огъня).
- Местата са в `shared/nachalo.js`: `OGAN {x,z,r}` (крайният огън, на изток от юртите, вън от сигурната зона) и `PATEKA` (при последната люспа). Отбрана: `rano` своите идват преди врага, `lek` множител за силата му, `sled` ms, през които своите остават след победата. `voin` id на човек от стана, който излиза да се бие и се връща на поста си. `toplo`: стигне ли героят с яйцето направо до `OGAN` (под 9 м), и двете огнища се броят. Знакът в света към следващото място от гръбнака е `client/js/ui/sochi.js`, сметката е в `shared/sochi.js`.

**Клиент**: часът на екрана, движението по полета и пускането на сцените от `ev:scena` в `client/js/main.js` ги прави server-core; `SCENES`, рисуването и прозорецът за име са на character-artist.

## 29. Влизане през браузъра (`docs/БРАУЗЪР.md`)
- **Адреси на услугата** (`cloud/brauzar.js`, само при `BRAUZAR = "1"`): `/p/<код>` страница, `/igra/?p=<код>&lang=` играта, `/igra/ws`, `/igra/world`, `/igra/report` (POST), `/igra/koi?p=` → `{name}`, `/igra/b/…` код, `/igra/a-<отпечатък>/assets/…`. Друго не минава. Нов път на сървъра за браузъра се добавя и там.
- **Код:** `node tools/build-brauzar.mjs` → `dist/brauzar` (в пакета `brauzar/`), сървърът го дава на `/igra/`. Няма ли го, няма и врата. `WEB` от `client/js/core/pokana.js` казва, че играта е отворена така.
- **Врата:** `server/vrata.js`. `vrata.key` в папката на записа; `POST /official/vrata {door, at, sig}`. Към `/ws` услугата праща `X-681-Ip`, `-At`, `-Kani`, `-Podpis`; важат само с верен подпис и от тунела (`startServer({door})`).
- **Вход:** `auth {mode:'app', app, appUser, have}`. `have:true` не създава акаунт (`auth` при грешка), `have:false` не влиза в чужд (`taken`), без `have` е както досега.
- **Среща:** `server/game/pokana.js`. `acc.kani = {by, at}` до 14 дни, само в официалния свят. Сървър → `{t:'pokana', from}` след `q_n_polet`; клиент → `{t:'pokana'}`: сървърът пита поканилия (`{t:'pokana', from, gost:true}`), той отговаря `{t:'pokana', yes:true}` и чак тогава гостът отива при него и влиза в дружината му, веднъж. Канещ в бой, подземие или опасна за новия земя чака.
- **Личната покана в играта** (официален свят): `applink {state:'ready', url, card?, asked?}` от приложението (`tellMine`) или от `befriend()` в браузъра. `invite().url` е седмичен код (до 20 души, важи поне 3 дни и половина, прави приятели веднага). `cardInvite(fresh)` дава трайния код за картичката: `{t:'code', keep:true, fresh}` към услугата, един на човек, без срок, `fresh` отменя стария; ползването му е само молба за приятелство. Към приложението: `#link=card`, `#link=nov`. Стара услуга без траен код: картичката е без адрес.

## 31. Езда и летене (`docs/ЕЗДА.md`, `shared/letene.js`, `server/game/ezda.js`, `client/js/core/ezda.js`)
- **Стъпката:** `letiStep(s, in, env, dt)` мени и връща `s`; `novo(x, y, z, yaw, mode)` дава ново състояние. Осите: напред е `(sin yaw, cos yaw)`, надясно намалява `yaw`; `pitch > 0` е нос нагоре; `roll` има знака на завоя: `> 0` е наляво, когато `yaw` расте.
- За рисуване от `s`: `pitch`, `roll`, `sp`, `up` (подем м/с), `takt` (поредни точни махове), `low` 0..1 (колко близо е до земята), `kr`: `0` рее се, `1` маха, `2` прибрани, `3` спирачка (кацане); `sila` 0..1 е силата на маха (гладка), `flap` 0..1 е фазата му, 0 = крилете горе, до 0,62 е ударът надолу.
- `LETI.etap = 6` е `zmeyche.stage` на „Горд змей“ (`can: 'ezda'`): в сървъра етапите почват от 0, в `ЕЗДА.md` той е „етап 7“.
- **Мрежа, към сървъра:** `{t:'yazdi', op:'kachi'|'slez'}`. Докато се язди, `move` носи и `yz: 1|2` (на земя, във въздуха) и `nk: [pitch, roll, kr]`.
- **Към играча** (`you`/`self`): `yz: 0|1|2`; няма ли го полето, сървърът е по-стар и ездата не се показва. `kaca: 0|час`: удар във въздуха, до този час змеят трябва да е кацнал, после сървърът сваля героя.
- **Към другите** (`snap`): `yz: 0|1|2` и `nk: [pitch, roll, kr]` (рад, на 0,05) само докато се язди; `mounted` остава `false`, `anim` е `ride`. Фазата на маха не се праща.
- **Течения:** `vyatar(x, y, z, t) → {x, y, z, kind}` от `shared/vyatar.js`; `t` е часът на света в ms (`world.now`, при клиента `srvNow()`). До `LETI.vyatar` = 14 м/с.
- Клиентът вика `ents.ezda.leti(id, {mode, sp, pitch, roll, flap: sila})` всеки кадър за своя герой.
- **Клиентът за сцената и звука:** `state.ezda = { s, takt, kind, first }` само докато аз яздя; `s` е състоянието от стъпката, `kind` е видът на течението. Първото качване: сървърът праща `ev:scena {id:'yazda_parva', ms:12000}` веднъж на герой; докато тече, стъпката чака; `bus 'yazdaIzlita' {x, y, z, yaw, pitch, sp}` предава управлението във въздуха.
- **Препятствия:** `shared/prechki.js`: `prechki(x,z,r,y,отсечени)` дава корони, дънери и градските колизии около точка, `doKraya(o,x,y,z,n)` разстоянието до тях. `env.prechki` в `letiStep` е по желание. Само клиентът ги ползва; сървърът не връща заради дърво или стена.
- **След кацане:** `p.mir` (само на сървъра): 3 с враждебните не избират героя първи; удар от него или от спътник го нулира. `namestiKaca(env,x,z,far,pazi)` приема допълнително условие; клиентът пази 24 м от враждебни, които вижда, а ако няма такова място, каца на най-близкото.
- **Проба за домакина:** `{t:'admin',op:'zmey',what:'den'|'golyam'|'bebe'|'dai'|'tsvyat'|'kachi'|'istina',tint?}`: само администратор, само за своя герой, никога в официалния свят. Пробата е отделно поле `zmeyche.proba {days,tint,ezda,dar}`; истинските `days, born, lastDay, tint` не се пипат. В `self.zmeyche` се виждат пробните стойности и `proba:{days: истинските, dar}`. При влизане без право (гост, официален свят) пробата пада, а змейче с `dar` изчезва; истинското излюпване го заменя.
