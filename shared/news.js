// „Какво е ново“: най-новата версия първа. Показва се веднъж след обновяване в началния екран на приложението и при вход в браузър, а после от менюто.
// v е номерът на Windows версията (0.3.<номер на изпълнението>), в която излиза; всяка точка е [български, english]. Само за играчи: кратко, какво се вижда в играта.
export const KINDS = [['added', 'Ново', 'New'], ['changed', 'Променено', 'Changed'], ['fixed', 'Поправено', 'Fixed']];
export const NEWS = [
  { v: '0.3.34', date: '2026-12-26',
    fixed: [['Линкът за приятели става по-сигурно: играта вече изчаква адреса, вместо да започва отначало', 'The link for friends is more reliable: the game now waits for the address instead of starting over']] },
  { v: '0.3.33', date: '2026-12-26',
    added: [['Какво е ново: след всяко обновяване виждаш какво е сменено. После е в менюто (Esc) и долу в началния екран', 'Update notes: after every update you see what has changed. Later you can find them in the menu (Esc) and at the bottom of the launcher']] },
  { v: '0.3.31', date: '2026-12-26',
    changed: [['Странноприемницата ясно показва кога вече е твоят дом и как да го смениш', 'The inn now clearly shows when it is already your home and how to change it']],
    fixed: [['Покривите в градовете вече не изчезват, когато ги гледаш отдолу', 'Roofs in towns no longer disappear when you look at them from below'],
      ['Пламъците по портите вече стоят в железни кошници, а не висят във въздуха', 'Flames at the gates now burn in iron baskets instead of floating in the air']] },
  { v: '0.3.30', date: '2026-12-26',
    added: [['Героите ти те следват във всеки свят, с нивото, предметите и куестовете си (в инсталираната игра)', 'Your heroes follow you into every world with their level, items and quests (in the installed game)'],
      ['Подреди екрана: мести картата, чата, рамките и лентите където искаш (Esc)', 'Arrange the screen: move the map, chat, frames and bars wherever you like (Esc)'],
      ['Мишката не излиза от играта при няколко монитора. Избира се от Настройки, Картина, Екран (в инсталираната игра)', 'The mouse stays inside the game when you have several monitors. Choose it in the settings, under Screen (in the installed game)'],
      ['Графика, език, цял екран и изход още преди входа', 'Graphics, language, full screen and exit before you log in']],
    changed: [['E копае, сече, събира, говори и взима плячка. Настрани надясно вече е R', 'E mines, chops, gathers, talks and loots. Strafe right is now R'],
      ['Автоматичният удар вече не заема място в лентата с умения', 'Auto attack no longer takes a place on the action bar']],
    fixed: [['Скалите стъпват на земята по целия свят', 'Rocks stand on the ground all over the world'],
      ['Опашката на змейския род вече изглежда естествено', 'The tail of the dragon-blooded now looks natural'],
      ['Щитът и мечът остават на място при скок', 'Shield and sword stay in place when you jump']] },
  { v: '0.3.29', date: '2026-12-26',
    added: [['Смени клавишите както ти харесва: Настройки, Управление', 'Change the keys as you like: Settings, Controls']],
    changed: [['Десен бутон върху враг започва автоматичния удар', 'Right click on an enemy starts auto attack'], ['B отваря раницата', 'B opens the bag'],
      ['Началният екран показва само твоите герои', 'The launcher shows only your own heroes']],
    fixed: [['Героите вече не са черни след влизане в играта', 'Heroes are no longer black after you enter the game']] },
];
