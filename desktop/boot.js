// Неизменната част на приложението: избира най-новата изтеглена игра и я пуска. Всичко останало (лаунчер, сървър, клиент) се обновява файл по файл в
// <данни>/igra/<версия>, затова инсталираната програма и прекият ѝ път не се пипат. Промяна ТУК иска цял нов инсталатор (виж manifest.cjs: engine).
import { createRequire } from 'node:module';
import { app, dialog } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

app.setName('681 Земя на змейове');
const DATA = process.env.Z681_DATA || path.join(app.getPath('appData'), 'Zemia681');
app.setPath('userData', DATA);
const HOME = path.join(DATA, 'igra'), BASE = app.isPackaged ? path.join(process.resourcesPath, 'game') : path.join(app.getAppPath(), '..');
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const write = (f, o) => { try { fs.mkdirSync(HOME, { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(o)); fs.renameSync(f + '.tmp', f); } catch (e) { console.error('[пускане]', e.message); } };
const CURRENT = path.join(HOME, 'current.json'), TRYING = path.join(HOME, 'trying.json'), BAD = path.join(HOME, 'bad.json');
const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };

/** Изтеглената версия, ако е цяла, по-нова от инсталираната, за същата обвивка и не е сривала приложението. */
function downloaded(base) {
  const v = read(CURRENT)?.version; if (!base || typeof v !== 'string' || !/^\d+\.\d+\.\d+$/.test(v)) return null;
  const dir = path.join(HOME, v), m = read(path.join(dir, 'game.json'));
  return m?.version === v && m.engine === base.engine && newer(v, base.version) && read(BAD)?.version !== v ? { dir, version: v } : null;
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  const base = app.isPackaged ? read(path.join(BASE, 'game.json')) : null;
  let pick = downloaded(base);
  if (pick) { // два поредни пъти без стигнал до екрана лаунчер: връщаме се към инсталираната
    const t = read(TRYING), n = t?.version === pick.version ? t.n + 1 : 1;
    if (n > 2) { write(BAD, { version: pick.version }); pick = null; } else write(TRYING, { version: pick.version, n });
  }
  globalThis.z681 = {
    data: DATA, home: HOME, game: pick?.dir || BASE, version: pick?.version || base?.version || app.getVersion(), engine: base?.engine || null, bad: read(BAD)?.version || null,
    require: createRequire(import.meta.url), newer, use: (version) => write(CURRENT, { version }), started: () => fs.rmSync(TRYING, { force: true }),
  };
  const start = (dir) => import(pathToFileURL(path.join(dir, 'desktop', 'main.js')).href);
  start(globalThis.z681.game).catch((e) => {
    console.error('[пускане]', e);
    if (pick) { write(BAD, { version: pick.version }); app.relaunch(); app.exit(0); } else { dialog.showErrorBox('Играта не тръгна', String(e?.message || e)); app.exit(1); }
  });
}
