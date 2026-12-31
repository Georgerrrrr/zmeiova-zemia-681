// Пробната версия на „681: Земя на змейове“ за собственика: само собствен свят на този компютър и направо нов герой.
// Нарочно е отделно приложение, а не ключ в main.js: тук няма код за обновяване, приятели, официален свят, доклади или връзки zemia681://.
// Сглобява я само .github/workflows/proba.yml; в истинското приложение тази папка не влиза (tests/proba.test.js).
import { app, BrowserWindow, dialog, Menu, session, utilityProcess } from 'electron';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickPort } from '../net-util.js';
import { giveLenta } from './lenta.js';

const DIR = path.dirname(fileURLToPath(import.meta.url)), GAME = app.isPackaged ? path.join(process.resourcesPath, 'game') : path.join(DIR, '..', '..');
const DATA = process.env.Z681_PROBA_DATA || path.join(app.getPath('appData'), 'Zemia681-Proba'), SAVES = path.join(DATA, 'save'), NOTE = path.join(DATA, 'proba.json'), LOG = path.join(DATA, 'proba.log'), PORT = 18681; // истинската игра е на 8080, официалният сървър на 8681
app.setName('681 ПРОБА'); app.setAppUserModelId('bg.zmeiova.zemia681.proba'); app.setPath('userData', DATA); // преди ключалката: тя е за папката с данни, затова истинската игра може да е пусната
for (const [k, v] of [['ignore-gpu-blocklist'], ['force_high_performance_gpu'], ['disable-component-update'], ['disable-background-networking'], ['no-proxy-server'], ['host-resolver-rules', 'MAP * ~NOTFOUND , EXCLUDE 127.0.0.1']]) app.commandLine.appendSwitch(k, v);

/** Вход без въпроси: страницата влиза с този ключ, както при истинското приложение. */
const giveAccount = () => `window.__account=${JSON.stringify({ user: 'Проба', key: note.key })};window.dispatchEvent(new Event('appaccount'));0`;
const log = (t) => { console.log(t); try { fs.appendFileSync(LOG, `${new Date().toISOString()} ${t}\n`); } catch { /* само бележка */ } };
const read = () => { try { const n = JSON.parse(fs.readFileSync(NOTE, 'utf8')); if (/^[0-9a-f]{64}$/.test(n.key) && Number.isInteger(n.days) && n.days >= 0) return n; } catch { /* първо пускане */ } return { key: randomBytes(32).toString('hex'), days: 0 }; };
const write = () => { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(NOTE + '.tmp', JSON.stringify(note)); fs.renameSync(NOTE + '.tmp', NOTE); };
let note = read(), win = null, world = null, busy = false, quitting = false;

const start = async () => {
  const port = await pickPort(world?.port || PORT), key = randomUUID(), proc = utilityProcess.fork(path.join(DIR, 'svyat.js'), [], { serviceName: '681-proba-svyat', stdio: 'inherit', env: { ...process.env, ADMIN_KEY: key } }), w = { proc, key, port, over: false };
  await new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('Светът не тръгна навреме.')), 180e3);
    proc.on('message', (m) => { clearTimeout(t); if (m.type === 'ready') { w.port = m.port; ok(); } else no(new Error(m.message)); });
    proc.once('exit', () => { clearTimeout(t); no(new Error('Светът спря.')); if (world === w && !w.over) { world = null; fail(new Error('Светът спря неочаквано.')); } });
    proc.postMessage({ type: 'start', entry: path.join(GAME, 'server', 'index.js'), port, saves: SAVES, version: app.getVersion(), days: note.days });
  }).catch((e) => { w.over = true; proc.kill(); throw e; });
  world = w; log(`[свят] порт ${w.port}, ден ${note.days + 1}`);
};
/** Спира света и чака записа. */
const stop = () => new Promise((ok) => { const w = world; if (!w || w.over) return ok(); w.over = true; const t = setTimeout(() => w.proc.kill(), 15e3); w.proc.once('exit', () => { clearTimeout(t); ok(); }); w.proc.postMessage({ type: 'stop' }); });
const open = () => win.loadURL(`http://127.0.0.1:${world.port}/?lang=${note.lang === 'en' ? 'en' : 'bg'}&d=${Date.now().toString(36)}#host=${world.key}`);
const inPage = (code) => win.webContents.executeJavaScript(code);
const fail = (e) => { log(`[грешка] ${e.stack || e}`); if (quitting) return; dialog.showErrorBox('681 ПРОБА спря', `${e.message}\n\nПусни я отново. Записаното е в ${DATA}`); app.quit(); };

/** Същото, което става, когато играчът се върне утре: героят се записва, светът спира и тръгва с часовник един ден напред. */
async function change(what) {
  if (busy || quitting || !world) return; busy = true; const t = Date.now();
  try {
    if (what === 'den') await inPage('window.__game?.net.again();window.__game?.net.close();0').catch(() => {});
    note.lang = (await inPage('document.documentElement.lang').catch(() => '')) === 'en' ? 'en' : 'bg';
    await stop(); if (quitting) return;
    if (what === 'den') note.days++; else { await win.loadFile(path.join(DIR, 'nachalo.html')); fs.rmSync(SAVES, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); await session.defaultSession.clearStorageData(); note = { ...read(), lang: note.lang, days: 0 }; }
    write(); await start(); await open(); log(`[${what}] ${Date.now() - t} мс`);
  } catch (e) { fail(e); } finally { busy = false; }
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win?.isMinimized()) win.restore(); win?.focus(); });
  app.whenReady().then(async () => {
    write(); Menu.setApplicationMenu(null); const ses = session.defaultSession; ses.setSpellCheckerEnabled(false); ses.setSpellCheckerDictionaryDownloadURL('http://127.0.0.1:9/');
    // Навън не излиза нищо: пуска се само собственият свят
    ses.webRequest.onBeforeRequest((d, cb) => { const u = new URL(d.url), ok = !/^(https?|wss?):$/.test(u.protocol) || u.hostname === '127.0.0.1' && Number(u.port) === world?.port; if (!ok) log(`[спряно] ${u.protocol}//${u.host}`); cb({ cancel: !ok }); });
    const may = new Set(['pointerLock', 'fullscreen', 'clipboard-sanitized-write', 'keyboardLock']); ses.setPermissionRequestHandler((_w, p, cb) => cb(may.has(p))); ses.setPermissionCheckHandler((_w, p) => may.has(p));
    win = new BrowserWindow({ width: 1280, height: 800, minWidth: 800, minHeight: 500, title: '681 ПРОБА', icon: path.join(DIR, 'icon.png'), backgroundColor: '#0d0b0a', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false } });
    const page = win.webContents, ours = (url) => world && url.startsWith(`http://127.0.0.1:${world.port}/`);
    win.on('page-title-updated', (e) => e.preventDefault()); page.setWindowOpenHandler(() => ({ action: 'deny' })); for (const n of ['will-navigate', 'will-redirect']) page.on(n, (e, url) => { if (!ours(url)) e.preventDefault(); });
    page.on('will-prevent-unload', (e) => e.preventDefault());
    const hand = () => { if (ours(page.getURL())) inPage(giveAccount()).catch(() => {}); }; page.on('did-navigate', hand); page.on('dom-ready', () => { hand(); if (ours(page.getURL())) inPage(giveLenta(note.days)).catch((e) => log(`[лента] ${e.message}`)); });
    page.on('did-navigate-in-page', (_e, url) => { const m = /#(?:proba=(den|otnachalo)|(exit|quit))$/.exec(url); if (m) m[1] ? change(m[1]) : app.quit(); });
    page.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') fail(new Error('Прозорецът на играта се затвори неочаквано.')); });
    win.on('closed', () => { win = null; app.quit(); });
    win.maximize(); await win.loadFile(path.join(DIR, 'nachalo.html')); await start(); if (win) await open();
  }).catch(fail);
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', (e) => { if (quitting) return; quitting = true; if (world && !world.over) { e.preventDefault(); stop().then(() => app.quit()); } });
}
