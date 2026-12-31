// 681: Земя на змейове. Приложение за компютър: сам, сървър за приятели или влизане в чужд сървър.
import { randomUUID } from 'node:crypto';
import { createUpdater, FEED } from './updater.js';
import { checkPlace, getSetup, runSetup, settleHome, targetIn } from './place.js';
import { createHeroStore, give, LEAVE, peek, shownLevel } from './heroes.js';
import { createAccounts, giveAccount } from './accounts.js';
import { canHold, clipNow, holdMouse } from './mouse.js';
import { useLocalAssets } from './local-assets.js';
import { createReports, createVault, apiFor, receiverUrl } from './reports.js';
import { app, BrowserWindow, Menu, clipboard, dialog, ipcMain, net, powerMonitor, safeStorage, screen, session, shell, utilityProcess } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import './ui/ezik.js';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { openTunnel } from './tunnel.js';
import { createFriends } from './friends.js';
import { pruneReports } from '../server/reports.js';
import { createDirect } from './direct.js';
import { DEFAULT_PORT, lanAddresses, serverOrigin, pickPort, noAnswer, INVITE, inviteFrom, friendFrom } from './net-util.js';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const shellApp = globalThis.z681; // от boot.js
let GAME = shellApp.game; // бързото обновяване го сменя, без да затваря лаунчера
const LAUNCHER = pathToFileURL(path.join(DIR, 'ui', 'launcher.html')).href;
const ICON = path.join(DIR, 'ui', 'icon.png');
const DATA = shellApp.data;
const SAVES = path.join(DATA, 'save'), PREFS = path.join(DATA, 'prefs.json'), REPORTS = path.join(SAVES, 'reports');

// По-старите видеокарти често са в черния списък на Chromium, макар да се справят.
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-features', 'WebRtcHideLocalIpsWithMdns'); // приятели в една къща се намират и по домашния адрес

let launcher = null, gameWin = null, gameGuest = false, gameOfficial = false, quitting = false;
const TUNNEL = path.join(app.isPackaged ? process.resourcesPath : path.join(DIR, 'bin', process.platform === 'win32' ? 'win' : 'linux'), process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
const TUNNEL_LOG = path.join(DATA, 'link.log');
let invited = null; // поканата, която чака да се влезе
let relaunch = false; // свален е и нов лаунчер: пуска се наново чак след играта
let tunnel = null, link = null; // link: {state, url}
let server = null; // {proc, port, mode:'solo'|'host', stopping}
const played = [PREFS, SAVES, path.join(DATA, 'accounts.json'), path.join(DATA, 'heroes.json')].some((f) => fs.existsSync(f)); // преди това пускане; новият играч няма какво ново да чете
const heroStore = createHeroStore(DATA);
let accounts = null; // тръгва след 'ready': запомненият вход е шифрован
let keepHeroes = async () => {}; // последната снимка от отворената игра; вика се преди всяко нейно затваряне

const readPrefs = () => { try { return JSON.parse(fs.readFileSync(PREFS, 'utf8')); } catch { return {}; } };
const GFX = ['auto', 'low', 'medium', 'high', 'ultra'], pageLook = () => { const p = readPrefs(); return `gfx=${GFX.includes(p.gfx) ? p.gfx : ''}${p.lang === 'bg' || p.lang === 'en' ? `&lang=${p.lang}` : ''}`; };
const { EZIK } = globalThis, langNow = () => readPrefs().lang || 'bg'; // който е играл, преди да се избира език, остава на български
/** Текст за прозорец на Windows или за страницата на играта, на избрания език. Към лаунчера се праща българският: превежда го той. */
const L = (k, v) => { EZIK.set(langNow()); return EZIK.T(k, v); };
const writePrefs = (p) => { try { fs.writeFileSync(PREFS, JSON.stringify({ ...readPrefs(), ...p })); return true; } catch (e) { console.error('[настройки]', e.message); return false; } };

/** До 0.3.65 порт се пазеше само при „С приятели“, а светът беше отворен за домашната мрежа. Който е бил домакин така, остава домакин и приятелите му влизат както досега. */
{ const p = readPrefs(); if (p.port && p.lan === undefined && !p.mode) writePrefs({ lan: true, mode: 'host' }); }

/** Докъде е стигнало пускането: 1 сървърът тръгва, 2 светът е готов и играта се отваря, 3 страницата е тук. Началният екран го показва, докато се чака. */
const stage = (n) => launcher?.webContents.send('stage', n);
let askStop = 0; // домакинът излезе, а вътре има толкова хора: началният екран пита дали да спре света
/** Колко души освен домакина са свързани със света. */
const guestsIn = () => new Promise((ok) => {
  const p = server?.proc; if (!p || !server.ready) return ok(0);
  const done = (n) => { clearTimeout(t); p.off('message', on); ok(n); }, on = (m) => { if (m.type === 'guests') done(m.n); }, t = setTimeout(() => done(0), 3000);
  p.on('message', on); p.postMessage({ type: 'guests' });
});

/** Новият сървър зарежда кода си, докато още се играе: „Презареди“ не чака за това. */
let warm = null; // {proc, key, entry}
const forkServer = () => { const key = randomUUID(); return { key, proc: utilityProcess.fork(path.join(DIR, 'server-host.js'), [], { serviceName: '681-server', stdio: 'inherit', env: { ...process.env, ADMIN_KEY: key } }) }; };
const coolDown = () => { const w = warm; warm = null; w?.proc.kill(); };
function warmUp(dir) { const entry = path.join(dir, 'server', 'index.js'); if (warm?.entry === entry) return; coolDown(); const w = warm = { ...forkServer(), entry }; w.proc.once('exit', () => { if (warm === w) warm = null; }); w.proc.postMessage({ type: 'warm', entry }); }
async function startLocal(mode, port, keepLink = false) {
  await stopLocal(keepLink);
  fs.mkdirSync(SAVES, { recursive: true });
  const entry = path.join(GAME, 'server', 'index.js'), ready = warm?.entry === entry ? warm : null; if (ready) warm = null; else coolDown();
  const { proc, key } = ready || forkServer();
  const srv = { proc, port, mode, key, stopping: false };
  server = srv;
  await new Promise((ok, fail) => {
    const timer = setTimeout(() => { proc.kill(); fail(new Error('Светът не тръгна навреме. Опитай пак.')); }, 180000); // слаб компютър под товар: по-добре да изчака, отколкото да спре тръгващ свят
    proc.on('message', (m) => {
      if (m.type === 'report') { reports?.run(); return; } if (m.type === 'guests') return;
      clearTimeout(timer);
      if (m.type === 'ready') { srv.port = m.port; srv.ready = true; ok(); }
      else { srv.stopping = true; proc.kill(); fail(new Error(`Светът не можа да тръгне: ${m.message}`)); }
    });
    proc.once('exit', () => {
      clearTimeout(timer);
      if (server === srv) server = null;
      if (srv.ready && !srv.stopping) serverDied();
      fail(new Error('Светът спря, преди да е готов. Опитай пак.'));
    });
    proc.postMessage({ type: 'start', entry, port, saveDir: SAVES, version: shellApp.version, host: mode === 'host' && readPrefs().lan ? '0.0.0.0' : '127.0.0.1' /* линкът и пряката връзка влизат отвътре; мрежата се отваря само по желание, иначе Windows пита за разрешение */ });
  });
  tellCollects();
  return srv;
}
/** Пуска света на предпочитания порт, а зает ли е, на следващия свободен. Без въпроси. */
async function startWorld(mode, preferred) {
  stage(1);
  for (let n = 0, from = preferred; ; n++) { const port = await pickPort(from, mode === 'host' && !!readPrefs().lan); try { return await startLocal(mode, port); } catch (e) { if (n > 3 || !/EADDRINUSE|EACCES/.test(e.message)) throw e; from = port + 1; } } // някой го е взел точно сега
}
/** Сървърът да знае качваме ли докладите: само тогава приема чакащите от световете на гостите. */
const tellCollects = () => { const p = server?.proc; if (p && reports) try { p.postMessage({ type: 'collects', on: reports.state().connected }); } catch { /* сървърът току-що е спрял */ } };
function startTunnel(port) {
  tunnel?.stop();
  fs.rmSync(TUNNEL_LOG, { force: true });
  tunnel = openTunnel({ bin: TUNNEL, port, log: TUNNEL_LOG, onState: (s) => { link = s; launcher?.webContents.send('link', s); tellLink(); tellWorld(); } });
}
/** Линкът и в играта, но само в прозореца на домакина. */
function tellLink() { const w = gameWin; if (w && !w.isDestroyed() && !gameGuest && server?.mode === 'host' && link) w.webContents.executeJavaScript(`window.dispatchEvent(new CustomEvent('applink',{detail:${JSON.stringify({ state: link.state, url: link.url })}}))`).catch(() => {}); }
/** В официалния свят: личната покана на играча. Взима се веднъж за прозорец, щом списъкът с приятели е свързан; кодът за картичката само при поискване. */
let mine = null;
async function tellMine(card = '') {
  const w = gameWin; if (!w || w.isDestroyed() || !gameOfficial || friends?.state.state !== 'on') return;
  if (mine?.w !== w) { const m = mine = { w, url: '', card: '' }, r = await friends.code(); if (r.code) m.url = FRIENDS_WEB + r.code; else { if (mine === m) mine = null; return; } } else if (!mine.url) return;
  const m = mine; if (card) { const r = await friends.card(card === 'nov'); m.card = r.code ? FRIENDS_WEB + r.code : ''; }
  if (!w.isDestroyed()) w.webContents.executeJavaScript(`window.__lichnaPokana&&window.dispatchEvent(new CustomEvent('applink',{detail:${JSON.stringify({ state: 'ready', url: m.url, card: m.card, asked: !!card })}}))`).catch(() => {});
}
function stopLocal(keepLink = false) {
  if (!keepLink) { tunnel?.stop(); tunnel = link = null; askStop = 0; }
  if (!keepLink) friends?.world(false);
  const srv = server;
  if (!srv) return Promise.resolve();
  srv.stopping = true;
  return new Promise((ok) => {
    const timer = setTimeout(() => srv.proc.kill(), 8000); // време за последния запис
    srv.proc.once('exit', () => { clearTimeout(timer); if (server === srv) server = null; ok(); });
    srv.proc.postMessage({ type: 'stop', restart: keepLink });
  });
}
function serverDied() {
  friends?.world(false);
  tunnel?.stop(); tunnel = link = null; askStop = 0;
  const msg = 'Светът спря неочаквано. Героите са записани до последния автоматичен запис. Натисни „Играй“, за да го пуснеш пак.';
  gameWin?.destroy();
  showLauncher();
  launcher?.webContents.send('serverDied', msg);
}

/** Обновяването в самата игра: какво да пише в известието ѝ. */
function tellUpdate() { const w = gameWin, s = updater.state; if (w && !w.isDestroyed()) w.webContents.executeJavaScript(`window.dispatchEvent(new CustomEvent('appupdate',{detail:${JSON.stringify({ ...s, why: s.why && L(s.why), role: gameGuest ? (gameOfficial ? 'official' : 'guest') : server?.mode === 'host' ? 'host' : 'solo' })}}))`).catch(() => {}); }
let reloading = false, swap = null; // swap: сменя страницата в отворения прозорец; дава го openGame
/** „Презареди“ в играта: записва героя, пуска новия сървър на същия порт (линкът за приятелите остава) и връща играча в същия герой. Прозорецът не се затваря. */
async function reloadGame() {
  if (reloading || busy || !gameWin || gameGuest || !server?.ready || !swap) return; reloading = busy = true;
  const { mode, port } = server, win = gameWin, was = [GAME, shellApp.version], page = swap;
  try {
    const t0 = Date.now(), at = []; await page.leave(); page.still(); at.push(Date.now() - t0); const r = updater.take(); if (r) { GAME = shellApp.game = r.dir; shellApp.version = r.version; relaunch ||= r.shell; }
    try { await startLocal(mode, port, true); } catch (e) { // новата не тръгва: връщаме се към старата, играта не бива да остане затворена
      if (!r) throw e; console.error('[презареждане]', e); [GAME, shellApp.version] = was; shellApp.game = GAME; fs.writeFileSync(path.join(shellApp.home, 'bad.json'), JSON.stringify({ version: r.version })); shellApp.bad = r.version; relaunch = false; await startLocal(mode, port, true);
    }
    at.push(Date.now() - t0); if (!win.isDestroyed()) await page.load(); at.push(Date.now() - t0); console.log(`[презареждане] записан ${at[0]} мс, сървърът ${at[1]} мс, страницата ${at[2]} мс`);
  } catch (e) { console.error('[презареждане]', e); if (!win.isDestroyed()) win.destroy(); await stopLocal(); showLauncher(); launcher?.webContents.send('serverDied', 'Играта не можа да се презареди. Героите са записани. Пусни я отново.'); } finally { reloading = busy = false; tellUpdate(); }
}
/** Играта е затворена: включва сваленото, а нов лаунчер се пуска наново сам. */
const idle = () => { if (!server) coolDown(); if (relaunch && !gameWin && !server) { app.relaunch(); app.quit(); return; } updater.settle(); updater.check(); };
// Приятелите и пряката връзка с тях. Скритият прозорец се отваря чак при нужда.
const FRIENDS_WEB = 'https://priyateli-681.zmeiova-zemia.workers.dev/p/', OFFICIAL = process.env.Z681_OFFICIAL || 'https://priyateli-681.zmeiova-zemia.workers.dev/official';
let pal = ''; // покана за приятел, с която е пусната играта
let friends = null, hidden = null, waiting = [];
/** Към играта: има списък с приятели (менюто върху играч) или код за покана, който страницата праща на другия играч. */
const tellFriendly = (o = {}) => { const w = gameWin; if (w && !w.isDestroyed()) w.webContents.executeJavaScript(`window.dispatchEvent(new CustomEvent('appfriends',{detail:${JSON.stringify({ on: friends?.state.state === 'on', ...o })}}))`).catch(() => {}); };
const askFriendly = async (what) => { if (!friends) return; if (what === 'ask') { const r = await friends.code(true); tellFriendly(r.code ? { code: r.code } : { say: L(r.error) }); } else { const r = await friends.use(what); tellFriendly({ say: r.error ? L(r.error) : r.name ? L('Вече сте приятели с {name}. Виждаш го в началния екран.', { name: r.name }) : '' }); } };
/** С кой герой играе човекът: чете се от играта и се вижда само от приятелите му. */
setInterval(async () => { const w = gameWin; let h = null; if (w && !w.isDestroyed()) { try { h = await w.webContents.executeJavaScript(`(()=>{const s=window.__game?.state;return [s?.phase==='game'&&s.me?{name:String(s.me.name).slice(0,24),level:s.me.level|0}:null,s?document.documentElement.lang:null,s?.settings?(s.settings.qualityPicked?s.settings.quality:'auto'):null]})()`); } catch { return; } const lang = h[1] === null ? null : h[1] === 'en' ? 'en' : 'bg'; /* null: страницата още се зарежда */ const gfx = GFX.includes(h[2]) ? h[2] : null, P = readPrefs(); h = h[0]; if (lang && lang !== (P.lang || 'bg')) writePrefs({ lang }); if (gfx && gfx !== (P.gfx || 'auto')) writePrefs({ gfx }); } friends?.play(h); }, 5000).unref();
const tellWorld = () => friends?.world(server?.mode === 'host' && !!server.ready, link?.state === 'ready' ? link.url : null);
const direct = createDirect({ port: () => (server?.mode === 'host' && server.ready ? server.port : 0), rtc: (o) => friends?.rtc(o), pipe: {
  send(cmd, o) { if (!hidden) { if (cmd !== 'dial' && cmd !== 'take') return; openHidden(); } if (waiting) waiting.push([cmd, o]); else hidden.webContents.send('direct', cmd, o); },
  on(fn) { ipcMain.on('direct', (e, cmd, o) => { if (!hidden || e.sender !== hidden.webContents) return; if (cmd === 'hello') { const w = waiting || []; waiting = null; for (const [c, x] of w) hidden.webContents.send('direct', c, x); } else fn(cmd, o); }); },
} });
function openHidden() {
  waiting = []; const w = hidden = new BrowserWindow({ show: false, width: 200, height: 100, webPreferences: { ...webPreferences, backgroundThrottling: false, preload: path.join(DIR, 'direct-preload.cjs') } }); const at = pathToFileURL(path.join(DIR, 'ui', 'direct.html')).href;
  lock(w, (u) => u === at); w.on('closed', () => { if (hidden === w) { hidden = null; waiting = []; } }); w.webContents.on('render-process-gone', () => w.destroy()); w.loadURL(at);
}
const webPreferences = { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false };

/** Прозорецът остава на своя адрес; нови прозорци няма, а външни връзки отиват в браузъра. */
function lock(win, allowed) {
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  const guard = (e, url) => { if (!allowed(url)) e.preventDefault(); };
  win.webContents.on('will-navigate', guard);
  win.webContents.on('will-redirect', guard);
  win.webContents.on('will-attach-webview', (e) => e.preventDefault());
}
const DARK = '#0d0b0a';
/** Размер, който се побира и на малък екран с мащаб 125-150 %. */
const fits = (w, h) => { const a = screen.getPrimaryDisplay().workAreaSize; return { width: Math.min(w, a.width), height: Math.min(h, a.height), useContentSize: a.height > h + 60 }; };
function showLauncher() {
  if (launcher) { launcher.show(); launcher.focus(); return; }
  launcher = new BrowserWindow({
    ...fits(1100, 700), minWidth: 640, minHeight: 480, title: L('681: Земя на змейове'), icon: ICON, backgroundColor: DARK,
    webPreferences: { ...webPreferences, preload: path.join(DIR, 'preload.cjs'), additionalArguments: ['--ezik=' + langNow()] },
  });
  lock(launcher, (u) => u === LAUNCHER);
  launcher.loadURL(LAUNCHER); launcher.webContents.once('did-finish-load', () => shellApp.started());
  let sure = false, asking = false;
  launcher.on('close', (e) => { // домакин с хора вътре: пита се; иначе светът се записва и спира сам
    if (sure || quitting || server?.mode !== 'host' || !server.ready) return;
    e.preventDefault(); if (asking) return; asking = true;
    guestsIn().then(async (n) => {
      if (n && (await dialog.showMessageBox(launcher, { type: 'question', buttons: [L('Остави го да работи'), L('Спри света и излез')], defaultId: 0, cancelId: 0, title: L('Светът ти работи'), message: n === 1 ? L('В света ти има още един човек.') : L('В света ти има още {n} души.', { n }), detail: L('Ако излезеш, светът спира за всички. Героите се записват.') })).response === 0) return;
      sure = true; launcher?.close();
    }).catch((err) => console.error('[изход]', err)).finally(() => { asking = false; });
  });
  launcher.on('closed', () => { launcher = null; if (!gameWin) { hidden?.destroy(); app.quit(); } });
}
const SCREENS = ['full', 'free', 'window'];
let assets = null; // подмяната на тежките файлове, докато сме на гости
/** Екранът за зареждане на самата игра (#boot) изглежда като продължение на нашия: същата снимка, емблема и пръстен. */
async function bootLook() {
  let slide = ''; try { slide = await launcher.webContents.executeJavaScript('document.body.dataset.slide||""'); } catch { /* началният екран го няма */ }
  const data = (f, type) => `url(data:${type};base64,${fs.readFileSync(path.join(DIR, 'ui', f)).toString('base64')})`;
  try { return fs.readFileSync(path.join(DIR, 'ui', 'boot.css'), 'utf8').replace('url(SNIMKA)', /^[\w-]+\.webp$/.test(slide) ? data('gledki/' + slide, 'image/webp') : 'none').replace('url(EMBLEMA)', data('icon.svg', 'image/svg+xml')); } catch (e) { console.error('[изглед]', e.message); return ''; }
}
async function openGame(origin, guest = false, official = false) {
  if (gameWin) { gameWin.focus(); return; }
  const who = accounts.current()?.key; if (!who) throw new Error('Първо влез в акаунта си.'); stage(2);
  // Номерът на света: по него се прави ключът за вход. По-стар свят го няма и там се влиза на ръка, както досега.
  let me = null, world = null; try { const r = await session.defaultSession.fetch(origin + '/world', { signal: AbortSignal.timeout(8000), cache: 'no-store' }); if (r.ok) me = accounts.forWorld(world = String((await r.json()).id), !guest); } catch { /* стар свят */ }
  if (official && me) try { const k = fs.readFileSync(path.join(DATA, 'sobstvenik.key'), 'utf8').trim(); if (/^[0-9a-f]{64}$/.test(k)) me.owner = k; } catch { /* само собственикът на официалния свят го има */ }
  // Запомненото от по-стара версия се чисти веднъж след всяко обновяване: Cloudflare даваше на стария код живот 4 часа. Иначе остава, за да не се теглят моделите и картинките при всяко влизане.
  if (guest) { if (readPrefs().cacheOf !== shellApp.version) { await session.defaultSession.clearCache().catch(() => {}); writePrefs({ cacheOf: shellApp.version }); } assets = useLocalAssets(session.defaultSession, origin, () => ({ dir: GAME, version: shellApp.version })); }
  const look0 = await bootLook(); gameGuest = guest; gameOfficial = official; const win = gameWin = new BrowserWindow({
    width: 1280, height: 800, minWidth: 800, minHeight: 500, title: L('681: Земя на змейове'), icon: ICON, backgroundColor: DARK, show: false,
    webPreferences: { ...webPreferences, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false },
  });
  lock(win, (u) => { try { return new URL(u).origin === origin; } catch { return false; } });
  // Екранът: full е цял екран и мишката не излиза, free е цял екран и мишката минава на другите екрани, window е прозорец. Помни се тук, не в света.
  let mode = SCREENS.includes(readPrefs().screen) ? readPrefs().screen : 'full'; const mouse = holdMouse(win, () => globalThis.z681mouse?.force || (mode === 'full' && win.isFullScreen()));
  if (process.env.CI) globalThis.z681mouse = { win, clipNow, canHold };
  const tell = () => { if (!win.isDestroyed()) win.webContents.executeJavaScript(`window.dispatchEvent(new CustomEvent('appscreen',{detail:${JSON.stringify({ mode, hold: canHold })}}))`).catch(() => {}); };
  const setScreen = (m) => { if (m !== 'window') whole = m; mode = m; writePrefs({ screen: m, screenWhole: whole }); if (win.isFullScreen() !== (m !== 'window')) win.setFullScreen(m !== 'window'); mouse.check(); tell(); };
  let whole = readPrefs().screenWhole === 'free' ? 'free' : 'full';
  win.webContents.on('did-finish-load', () => { tell(); tellLink(); mine = null; tellMine(); tellUpdate(); tellFriendly(); }); win.on('enter-full-screen', mouse.check); win.on('leave-full-screen', mouse.check);
  win.webContents.on('did-navigate-in-page', (_e, url) => { if (url.endsWith('#exit')) return win.close(); if (url.endsWith('#quit')) { (server?.mode === 'host' && !guest ? guestsIn() : Promise.resolve(0)).catch(() => 0).then((n) => (n ? win.close() : app.quit())); return; } /* има ли гости, началният екран пита дали да спре света */ const pal = /#friend=(ask|[a-z2-7]{20})$/.exec(url)?.[1]; if (pal) { askFriendly(pal); return; } const card = /#link=(card|nov)$/.exec(url)?.[1]; if (card) { tellMine(card); return; } if (url.endsWith('#link=retry')) { if (!gameGuest && hostInfo()) tunnel?.retry(); return; } const up = /#update=(\w+)$/.exec(url)?.[1]; if (up) { if (up === 'start') updater.check(true); else if (up === 'reload') reloadGame(); tellUpdate(); return; } const m = /#screen=(\w+)$/.exec(url)?.[1]; if (m === 'ask') tell(); else if (SCREENS.includes(m)) setScreen(m); }); // от менюто на играта
  win.webContents.on('will-prevent-unload', (e) => e.preventDefault()); // „Сигурен ли си" на страницата не бива да блокира затварянето
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F11' || (i.alt && i.key === 'Enter')) { setScreen(win.isFullScreen() ? 'window' : whole); e.preventDefault(); }
    else if (i.key === 'F12') win.webContents.toggleDevTools();
  });
  win.webContents.on('render-process-gone', (_e, d) => { if (!quitting && d.reason !== 'clean-exit') { crashed = true; dialog.showErrorBox(L('Играта спря'), L('Прозорецът на играта се затвори неочаквано. Пробвай с по-ниско качество на графиката.')); win.destroy(); } });
  // Героите: дават се на страницата още преди входа и се четат обратно, докато се играе (heroes.js)
  if (guest) try { heroStore.keepCopy(); } catch (e) { console.error('[герои]', e.message); }
  const heroes = heroStore.session(guest, origin, who), inPage = async (code) => win.webContents.mainFrame.executeJavaScript(code), hand = () => { heroes.reset(); inPage(give(heroStore.all(who))).catch(() => {}); if (me) inPage(giveAccount(me)).catch(() => {}); if (official) inPage(`window.__roams=1;${wantAccount ? 'window.__wantAccount=1;' : ''}${cameWith ? `sessionStorage.setItem('z681.again',${JSON.stringify(JSON.stringify({ id: cameWith, at: Date.now() }))})` : ''}`).catch(() => {}); };
  const look = async () => { try { const j = await inPage(peek(heroes.ver())); if (j) heroes.note(j); } catch (e) { if (e.code) console.error('[герои]', e.message); /* иначе прозорецът се зарежда или се затваря */ } }, peeking = setInterval(look, 3000);
  win.webContents.on('did-navigate', () => { stage(3); if (look0) win.webContents.insertCSS(look0).catch(() => {}); });
  win.webContents.on('did-navigate', hand); win.webContents.on('dom-ready', hand);
  // Официалният свят смени ли линка си, старият адрес вече не води никъде. Докато играта чака връзка, търсим новия и отваряме там същия герой, в същия прозорец.
  let cameWith = null, moving = false; const roam = official && world ? setInterval(async () => {
    if (moving || win.isDestroyed()) return; moving = true;
    try {
      const w = await inPage('window.__game?.net.waiting||null'); if (!w) return;
      const url = await officialAt(); if (!url || url === origin) return;
      const r = await session.defaultSession.fetch(url + '/world', { signal: AbortSignal.timeout(8000), cache: 'no-store' }); if (!r.ok || String((await r.json()).id) !== world) return; // само същият свят
      if (win.isDestroyed() || !(await inPage('!!window.__game?.net.waiting'))) return; // върнал се е сам
      await look(); console.log('[линк] официалният свят е на нов адрес'); origin = url; cameWith = w.hero; assets?.off(); assets = useLocalAssets(session.defaultSession, origin, () => ({ dir: GAME, version: shellApp.version })); await win.loadURL(`${origin}/?${pageLook()}`); cameWith = null;
    } catch { /* още няма връзка: пак след малко */ } finally { moving = false; }
  }, 4000) : null;
  let kept = null; const keep = keepHeroes = () => (kept ||= Promise.race([inPage(LEAVE).catch(() => {}).then(look), new Promise((r) => setTimeout(r, 6000))])); // на бавна машина страницата отговаря след секунди
  win.on('close', (e) => { e.preventDefault(); keep().then(() => { if (!win.isDestroyed()) win.destroy(); }); });
  let crashed = false; const page = () => win.loadURL(`${origin}/?v=${shellApp.version}-${Date.now().toString(36)}&${pageLook()}#host=${server.key}`);
  swap = {
    leave: () => Promise.race([inPage(`window.__game?.net.again()`).catch(() => {}).then(() => inPage(LEAVE)).catch(() => {}).then(look).then(() => inPage('window.__game?.net.close()')).catch(() => {}), new Promise((r) => setTimeout(r, 6000))]),
    /** Героят е записан, а страницата ще се смени: спира да рисува, за да остане процесорът за новия свят. */
    still: () => { inPage('window.requestAnimationFrame=()=>0').catch(() => {}); },
    /** Старата страница не бива да се връща сама, докато зареждаме новата; прекъсне ли нещо зареждането, още един опит. */
    load: async () => { for (let n = 0; ; n++) try { return await page(); } catch (e) { if (n || win.isDestroyed()) throw e; await new Promise((ok) => setTimeout(ok, 500)); } },
  };
  win.on('closed', async () => {
    swap = null;
    mouse.stop();
    clearInterval(peeking); clearInterval(roam); gameWin = null; if (keepHeroes === keep) keepHeroes = async () => {}; assets?.off(); assets = null;
    direct.hangUp(); if (quitting) return;
    if (server?.mode === 'solo') await stopLocal();
    else if (server?.mode === 'host' && !guest && !busy && !crashed) { const n = await guestsIn(); if (n) askStop = n; else await stopLocal(); } // сам в света си: няма кого да пита
    showLauncher(); launcher.webContents.send('home'); if (!relaunch) idle();
    for (const h of heroes.asks()) { // светът не може сам да изтрие герой отвсякъде
      const o = { type: 'question', buttons: [L('Запази го'), L('Изтрий го отвсякъде')], defaultId: 0, cancelId: 0, title: L('Изтрит герой'), message: L('Изтри ли {name} (ниво {n})?', { name: h.name, n: shownLevel(h) }), detail: guest ? L('В света на приятеля ти този герой е изтрит. Ако не си го изтрил ти, запази го: ще остане в другите светове.') : L('В твоя свят този герой е изтрит. Ако не си го изтрил ти, запази го: ще остане в другите светове.') };
      if ((await (launcher ? dialog.showMessageBox(launcher, o) : dialog.showMessageBox(o))).response === 1) heroes.drop([h.uid]); else heroes.keep(h.uid);
    }
    if (relaunch) idle();
  });
  // само нашият прозорец знае ключа на домакина; гостите не могат да отворят админ панела
  try { await win.loadURL(`${origin}/?${pageLook()}` + (!guest && server ? '#host=' + server.key : '')); } catch (e) { win.destroy(); throw new Error('Играта не можа да се зареди от този адрес.', { cause: e }); }
  if (win.isDestroyed()) return;
  await Promise.race([inPage('new Promise((r)=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0))))').catch(() => {}), new Promise((r) => setTimeout(r, 1500))]); if (win.isDestroyed()) return; // първо нарисувано, после показано: без празен прозорец
  win.maximize(); win.show(); if (mode !== 'window') win.setFullScreen(true);
  launcher?.hide();
}

// Всяка команда идва само от началния екран и връща {ok, …} или {ok:false, error}.
let busy = false;
function handle(name, fn, exclusive = false) {
  ipcMain.handle(name, async (e, arg) => {
    if (e.senderFrame?.url !== LAUNCHER) return { ok: false, error: 'Отказан достъп.' };
    if (exclusive && busy) return { ok: false, error: 'Изчакай малко…' };
    if (exclusive) busy = true;
    try { return { ok: true, ...(await fn(arg)) }; } catch (err) { console.error(`[${name}]`, err); return { ok: false, error: err.message }; } finally { if (exclusive) busy = false; }
  });
}
const hostInfo = () => (server?.mode === 'host' && server.ready ? { port: server.port, link } : null);
const MODES = ['solo', 'host', 'official'];
/** Бележките са на играта, не на приложението: след бързо обновяване се четат от новата папка. */
const news = async () => { try { const { NEWS, KINDS } = await import(pathToFileURL(path.join(GAME, 'shared', 'news.js')).href); const seen = readPrefs().news; if (!seen && !played) writePrefs({ news: NEWS[0].v }); return { list: NEWS, kinds: KINDS, fresh: (seen || played) && seen !== NEWS[0].v }; } catch (e) { console.error('[ново]', e.message); return null; } };
handle('newsSeen', (v) => { if (typeof v === 'string' && v.length < 20) writePrefs({ news: v }); });
const signed = () => { if (!accounts.current()) throw new Error('Първо влез в акаунта си.'); };
/** Героите отпреди акаунтите: тези от своя свят се познават по записа, за другите се пита веднъж. */
async function adopt() {
  const who = accounts.current().key, chars = new Map(accounts.home().chars.map((c) => [c.uid, c.user]));
  for (const h of heroStore.orphans()) if (chars.has(h.uid)) heroStore.claim(chars.get(h.uid), [h.uid]);
  const a = accounts.find(who), left = heroStore.orphans().filter((h) => !a.notMine?.includes(h.uid)); if (!left.length) return;
  const r = await dialog.showMessageBox(launcher, { type: 'question', buttons: [L('Мои са'), L('Не са мои')], defaultId: 0, cancelId: 1, title: L('Герои от предишни игри'), message: left.length === 1 ? L('Твой ли е {name} (ниво {n})?', { name: left[0].name, n: shownLevel(left[0]) }) : L('Твои ли са тези герои?'), detail: (left.length === 1 ? '' : left.map((h) => L('{name} (ниво {n})', { name: h.name, n: shownLevel(h) })).join(', ') + '. ') + L('Играни са на този компютър, преди да има акаунти. Ако са твои, ще са в акаунта {user}.', { user: a.user }) });
  if (r.response === 0) heroStore.claim(who, left.map((h) => h.uid)); else { a.notMine = [...(a.notMine || []), ...left.map((h) => h.uid)].slice(-200); accounts.save(); }
}
handle('login', async (a) => { if (gameWin) throw new Error('Първо излез от играта.'); accounts.login(a && typeof a === 'object' ? a : {}); friends?.start(); try { await adopt(); } catch (e) { console.error('[герои]', e.message); } }, true);
handle('logout', () => { if (gameWin) throw new Error('Първо излез от играта.'); if (server) throw new Error('Първо спри света си.'); accounts.logout(); friends?.stop(); }, true);
handle('info', async () => ({ account: accounts.current()?.user || null, lastUser: readPrefs().lastUser || accounts.home().accounts[0]?.user || '', known: played, canKeep: accounts.canRemember(), version: shellApp.version, news: await news(), update: updater.state, recent: (readPrefs().recent || []).filter((a) => !/trycloudflare\.com$|^(127\.|localhost)/.test(a)), port: readPrefs().port || DEFAULT_PORT, lan: !!readPrefs().lan, addresses: lanAddresses(), mode: readPrefs().mode || null, lang: langNow(), gfx: readPrefs().gfx || 'auto', askStop, hosting: hostInfo(), friends: friends?.state }));
handle('friendAdd', async (name) => { const code = friendFrom([name]), r = code ? await friends.use(code) : await friends.add(String(name || '').trim().slice(0, 24)); if (r.error) throw new Error(r.error); return r; });
handle('friendLink', async () => { const r = await friends.code(); if (r.error) throw new Error(r.error); const url = FRIENDS_WEB + r.code; clipboard.writeText(url); return url; });
handle('friendAccept', (id) => { friends.accept(Number(id)); });
handle('friendDrop', (id) => { friends.drop(Number(id)); });
handle('friendsErase', async () => { const r = await friends.erase(); if (r.error) throw new Error(r.error); });
handle('friendsBack', () => { signed(); friends.back(); });
/** Графика и език от настройките на лаунчера; игралната страница ги взима от адреса си (client/js/core/state.js). */
handle('look', (o) => { const p = {}; if (GFX.includes(o?.gfx)) p.gfx = o.gfx; if (o?.lang === 'bg' || o?.lang === 'en') p.lang = o.lang; if (Object.keys(p).length) writePrefs(p); });
handle('mode', (m) => { if (MODES.includes(m)) writePrefs({ mode: m }); });
handle('solo', async () => { signed(); const s = await startWorld('solo', DEFAULT_PORT); await openGame(`http://127.0.0.1:${s.port}`); }, true);
/** С приятели: светът тръгва и домакинът влиза веднага; линкът се прави на заден план и идва в играта. */
handle('host', async () => {
  signed();
  await startWorld('host', readPrefs().port || DEFAULT_PORT);
  startTunnel(server.port); tellWorld();
  await openGame(`http://127.0.0.1:${server.port}`);
}, true);
/** „За напреднали“: предпочитан порт и достъп от същата мрежа. Важат от следващото пускане на света. */
handle('net', ({ port, lan } = {}) => {
  if (port !== undefined) { port = Number(port); if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Портът е число между 1024 и 65535.'); writePrefs({ port }); }
  if (typeof lan === 'boolean') writePrefs({ lan });
});
handle('keepWorld', () => { askStop = 0; });
handle('invited', () => { const address = accounts.current() ? invited : null, waiting = !!invited && !address; if (address) invited = null; return { address, waiting }; });
handle('retryLink', () => { if (hostInfo()) tunnel?.retry(); });
handle('stopHost', async () => { await keepHeroes(); gameWin?.destroy(); await stopLocal(); setTimeout(idle, 50); }, true);
handle('enterHosted', async () => { if (!hostInfo()) throw new Error('Светът вече е спрян.'); askStop = 0; await openGame(`http://127.0.0.1:${server.port}`); }, true);
/** Влиза при приятел: първо направо от компютър до компютър, а ако двете мрежи не го позволяват, през неговия линк. */
handle('joinFriend', async (id) => {
  signed(); const f = friends.state.friends.find((x) => x.id === Number(id)); if (!f?.host) throw new Error('Приятелят ти още не е пуснал свят.');
  const origin = await direct.join(f.id); if (origin) { try { await visit(origin); } catch (e) { direct.hangUp(); throw e; } return { way: 'direct' }; }
  const link = friends.state.friends.find((x) => x.id === f.id)?.link; if (!link) throw new Error('Няма пряка връзка с приятеля ти, а линкът му още не е готов. Опитай пак след малко.');
  await enterBy(link); return { way: 'link' };
}, true);
handle('join', (address) => enterBy(address), true);
/** Официалният свят: адресът му се сменя, затова всеки път се пита постоянната страница. → https адрес или null */
async function officialAt() {
  const ask = async (get) => { const r = await get(OFFICIAL, { signal: AbortSignal.timeout(8000), cache: 'no-store' }); if (!r.ok) throw new Error(String(r.status)); return r; };
  const r = await ask((u, o) => net.fetch(u, o)).catch((e) => { console.error('[официален свят]', e.message); return ask(fetch); }); // при някои мрежи единият път е спрян, а другият минава
  const { url } = await r.json(); return typeof url === 'string' && (/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(url) || (process.env.Z681_OFFICIAL && /^http:\/\/127\.0\.0\.1:\d+$/.test(url))) ? url : null;
}
/** Версията на официалния сървър: той се обновява отделно от приложението. Не отговори ли, просто не се показва. */
async function versionAt(url) { try { const r = await net.fetch(url + '/world', { signal: AbortSignal.timeout(6000), cache: 'no-store' }), v = r.ok ? (await r.json()).version : ''; return /^\d+\.\d+\.\d+$/.test(v) ? v : ''; } catch { return ''; } }
handle('official', async () => { try { const url = await officialAt(); return { on: !!url, version: url ? await versionAt(url) : '' }; } catch (e) { console.error('[официален свят]', e.message); return { on: false, lost: true }; } });
let wantAccount = false; handle('quit', () => { launcher?.close(); });
const toOfficial = async () => {
  let url; try { url = await officialAt(); } catch (e) { throw new Error('Няма връзка с интернет или страницата не отговаря. Опитай пак след малко.', { cause: e }); }
  if (!url) throw new Error('Официалният свят в момента не е пуснат. Опитай пак по-късно.'); await enterBy(url, true);
};
handle('joinOfficial', () => { wantAccount = false; return toOfficial(); }, true); handle('eraseAccount', () => { wantAccount = true; return toOfficial(); }, true);
async function enterBy(address, official = false) {
  signed();
  const origin = serverOrigin(address);
  for (let n = origin.startsWith('https:') ? 3 : 1; ; ) try { // нов линк понякога тръгва след няколко секунди
    const r = await session.defaultSession.fetch(origin + '/', { signal: AbortSignal.timeout(8000), cache: 'no-store' });
    if (!r.ok) throw new Error(String(r.status));
    break;
  } catch (e) { if (!--n) throw new Error(noAnswer(origin, official), { cause: e }); await new Promise((r) => setTimeout(r, 2500)); }
  await visit(origin, official); if (official) return;
  if (!/trycloudflare\.com$|^http:\/\/(127\.|localhost)/.test(origin)) { const shown = origin.replace(/^http:\/\//, ''); writePrefs({ recent: [shown, ...(readPrefs().recent || []).filter((a) => a !== shown)].slice(0, 5) }); }
}
async function visit(origin, official = false) {
  await openGame(origin, true, official);
  // на гости при човека, който събира докладите: предаваме написаното в нашите светове
  const hand = () => reports.forward(origin).catch(() => {}); hand(); const t = setInterval(() => { if (gameWin) hand(); else clearInterval(t); }, 300e3);
}
const updater = createUpdater({ app, shell: shellApp, fetch: (u, o) => net.fetch(u, { ...o, bypassCustomProtocolHandlers: true }), free: () => !gameWin && !server && !busy, playing: () => !!gameWin, onState: (s) => { launcher?.webContents.send('update', s); tellUpdate(); if (s.state === 'waiting' && s.quick && server?.ready && gameWin && !gameGuest) warmUp(path.join(shellApp.home, s.version)); },
  /** Новите файлове са готови: следващото „Играй" тръгва с тях. Сменил ли се е и лаунчерът, пуска се наново за миг. */
  async apply({ dir, version, shell: fresh }) { GAME = shellApp.game = dir; shellApp.version = version; if (fresh) { app.relaunch(); app.quit(); } } });
handle('update', async () => { if (updater.state.quick) { updater.check(true); return; } if (gameWin || server) throw new Error('Първо спри света си, после обнови.'); await updater.install(stopLocal); });
// Папката на играта: сменя се от началния екран. Сваля целия инсталатор и го пуска към новото място; той маха старото и пуска играта.
const INSTALLED = path.dirname(process.execPath), movable = app.isPackaged && process.platform === 'win32' && !process.env.PORTABLE_EXECUTABLE_DIR;
handle('place', () => ({ movable, dir: INSTALLED }));
handle('movePlace', async () => {
  if (!movable) throw new Error('Тук папката не се сменя.'); if (gameWin || server) throw new Error('Първо излез от играта и спри света си.');
  const r = await dialog.showOpenDialog(launcher, { title: L('Къде да се премести играта?'), buttonLabel: L('Премести тук'), properties: ['openDirectory', 'createDirectory'], defaultPath: path.dirname(INSTALLED) }); if (r.canceled) return { canceled: true };
  const to = targetIn(r.filePaths[0], INSTALLED); checkPlace(to, 1.6e9);
  const setup = await getSetup({ feed: process.env.Z681_FEED || FEED, dir: path.join(DATA, 'instalator'), fetch: (u, o) => net.fetch(u, { ...o, bypassCustomProtocolHandlers: true }), onProgress: (p) => launcher?.webContents.send('move', p) });
  await runSetup(setup, to);
  setTimeout(() => app.quit(), 300); return { to };
}, true);
handle('paste', async () => ({ text: String(await clipboard.readText()).slice(0, 2000) }));
handle('copy', async (text) => { await clipboard.writeText(String(text).slice(0, 200)); });
let reports = null; // докладите от F2; тръгва след 'ready', защото шифроването го иска
handle('reports', () => reports.refresh());
handle('reportsOpen', async () => { fs.mkdirSync(REPORTS, { recursive: true }); const e = await shell.openPath(REPORTS); if (e) throw new Error(`Папката не се отвори: ${REPORTS}`); });
handle('reportsConnect', (a) => reports.connect(a));
handle('reportsDisconnect', () => reports.disconnect());
handle('reportsRun', async () => { await reports.run(); return reports.refresh(); });
// При играта от Microsoft Store Windows държи записите в папката на пакета; Explorer ги вижда само там.
handle('openSaves', () => { fs.mkdirSync(SAVES, { recursive: true }); const own = process.windowsStore && path.join(process.env.LOCALAPPDATA, 'Packages', 'RAYNINO.307778BD9F1DD_ds4669e9vdpcm', 'LocalCache', 'Roaming', path.basename(DATA), 'save'); shell.openPath(own && fs.existsSync(own) ? own : SAVES); });

// Две копия на приложението биха писали в един и същ запис.
{ // ключалката е взета в boot.js
  // Линкът от приятел отваря страницата, а бутонът на нея вкарва направо тук (zemia681://join/…)
  if (app.isPackaged && process.platform === 'win32' && !process.env.PORTABLE_EXECUTABLE_DIR) app.setAsDefaultProtocolClient(INVITE);
  invited = inviteFrom(process.argv); pal = friendFrom(process.argv);
  app.on('second-instance', (_e, argv) => { const code = friendFrom(argv); if (code) { if (friends) askFriendly(code); else pal = code; } const to = inviteFrom(argv); if (to && !gameWin) { invited = to; showLauncher(); launcher.webContents.send('invite'); } const w = gameWin || launcher; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
  app.whenReady().then(async () => {
    if (!played && !readPrefs().lang) writePrefs({ lang: /^bg\b/i.test(app.getLocale()) ? 'bg' : 'en' }); // нов човек: езикът на Windows; записва се веднага, за да не се смени след време
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }]) : null);
    session.defaultSession.setSpellCheckerEnabled(false); // иначе Chromium тегли речници
    const ok = new Set(['pointerLock', 'fullscreen', 'clipboard-sanitized-write', 'keyboardLock']);
    session.defaultSession.setPermissionRequestHandler((_w, perm, cb) => cb(ok.has(perm)));
    session.defaultSession.setPermissionCheckHandler((_w, perm) => ok.has(perm));
    // Файловете са на диска: кешът на PWA само би показал стара версия след обновяване.
    await session.defaultSession.clearStorageData({ storages: ['serviceworkers', 'cachestorage'] });
    accounts = createAccounts({ dir: DATA, saves: SAVES, safeStorage, prefs: readPrefs, write: writePrefs }); accounts.resume();
    const vault = createVault({ safeStorage, read: () => readPrefs().reports, write: (r) => writePrefs({ reports: r }) });
    const { REPORT_URL } = await import(pathToFileURL(path.join(GAME, 'shared', 'constants.js')).href);
    reports = createReports({ dir: REPORTS, vault, receiver: receiverUrl(REPORT_URL), api: apiFor({ packaged: app.isPackaged, env: process.env }), fetch: (u, o) => net.fetch(u, { ...o, bypassCustomProtocolHandlers: true }), onState: (s) => { launcher?.webContents.send('reports', s); tellCollects(); } });
    const { FRIENDS_URL } = await import(pathToFileURL(path.join(GAME, 'shared', 'constants.js')).href);
    friends = createFriends({ url: process.env.Z681_FRIENDS || (app.isPackaged ? FRIENDS_URL : ''), me: () => accounts.forFriends(), onState: (s) => { launcher?.webContents.send('friends', s); tellFriendly(); if (!mine) tellMine(); }, onRtc: (m) => direct.letter(m),
      left: () => (readPrefs().friendsLeft || []).includes(accounts.current()?.key), setLeft: (on) => { const k = accounts.current()?.key; if (k) writePrefs({ friendsLeft: [...(readPrefs().friendsLeft || []).filter((x) => x !== k), ...(on ? [k] : [])].slice(-20) }); } }); if (pal) friends.use(pal); friends.start(); powerMonitor.on('resume', () => setTimeout(() => friends.start(), 3000)); app.on('browser-window-focus', () => friends.wake());
    const old = () => pruneReports(REPORTS); old(); setInterval(old, 6 * 3600e3).unref?.(); // над 90 дни
    reports.run(); setInterval(() => reports.run(), 300e3).unref?.();
    if (movable && !path.resolve(GAME).startsWith(path.resolve(shellApp.home))) try { settleHome({ home: shellApp.home, installed: INSTALLED }); } catch (e) { console.error('[папка]', e.message); }
    fs.rm(path.join(DATA, 'instalator'), { recursive: true, force: true }, () => {});
    showLauncher(); Promise.resolve(updater.tidy?.()).catch(() => {}).then(() => updater.check()); /* първо чистенето: иначе двете пипат една папка */ setInterval(() => { updater.check(); updater.settle(); }, 60e3).unref?.();
    let asked = 0; const ask = () => { if (Date.now() - asked > 20e3) { asked = Date.now(); updater.check(); } }; app.on('browser-window-focus', ask); powerMonitor.on('resume', () => setTimeout(ask, 5000)); // и щом човекът погледне лаунчера или компютърът се събуди
  });
  app.on('activate', () => { if (!gameWin) showLauncher(); });
  app.on('window-all-closed', () => { if (!launcher && !gameWin) app.quit(); });
  app.on('before-quit', (e) => {
    quitting = true;
    if (server || gameWin) { e.preventDefault(); keepHeroes().then(() => { gameWin?.destroy(); return stopLocal(); }).then(() => app.quit()); }
  });
}
