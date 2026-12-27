// Обновяване от самата игра. Обичайно е бързо: в лаунчера, само сменените файлове (quick.js). Смени ли се обвивката (Electron, boot.js), тегли се цял инсталатор.
import fs from 'node:fs';
import path from 'node:path';
import { checkManifest, quickUpdate, tidy, whyFailed } from './quick.js';

/** Откъде идват новите версии: постоянното издание `windows` в публичното хранилище. Файловете ги качва .github/workflows/windows.yml след минала проверка. */
const FEED = 'https://github.com/Georgerrrrr/zmeiova-zemia-681/releases/download/windows/';

const mb = (n) => Math.max(1, Math.round(n / 1048576));

/** onState получава {state:'none'|'found'|'loading'|'waiting'|'ready'|'done'|'failed', quick, version, percent, mb}. free(): нито играем, нито домакинстваме. apply({dir, version, shell}) превключва на новата игра. */
export function createUpdater({ app, shell, fetch, free, apply, onState }) {
  const feed = process.env.Z681_FEED || FEED; let last = { state: 'none' }, busy = false, fails = 0, ready = null, u = null, version = '';
  const set = (s) => { last = s; onState(s); };
  // от Microsoft Store: обновява само магазинът
  if (process.windowsStore || !app.isPackaged || !shell?.engine) return { get state() { return last; }, async check() {}, async install() {}, async settle() {} };
  const full = !process.env.PORTABLE_EXECUTABLE_DIR && (process.platform === 'win32' || (process.platform === 'linux' && !!process.env.APPIMAGE));
  const old = () => { if (u) return u; u = shell.require('electron-updater').autoUpdater;
    u.setFeedURL({ provider: 'generic', url: feed, useMultipleRangeRequest: false }); u.autoDownload = false; u.autoInstallOnAppQuit = false; u.allowDowngrade = false; u.logger = { info: (m) => console.log('[обновяване]', m), warn: (m) => console.warn('[обновяване]', m), error: (m) => console.error('[обновяване]', String(m).slice(0, 400)), debug() {} };
    u.on('download-progress', (p) => set({ state: 'loading', version, percent: Math.floor(p.percent), mb: mb(p.total) })); u.on('error', () => { /* съобщава се от обещанието */ }); return u; };
  async function settle() { if (!ready) return; if (!free()) { set({ state: 'waiting', quick: true, version: ready.version }); return; } const r = ready; ready = null; shell.use(r.version); await apply(r); set({ state: 'done', quick: true, version: r.version }); }
  async function check() {
    if (busy || ready) return; busy = true; let m = null;
    try {
      const r = await fetch(feed + 'igra.json', { cache: 'no-store', signal: AbortSignal.timeout(30e3) }); if (!r.ok) throw new Error('отговор ' + r.status);
      m = checkManifest(await r.json());
    } catch (e) { console.warn('[обновяване] проверката не стана:', e.message.slice(0, 200)); busy = false; return; } // без интернет просто мълчи: играта тръгва и така
    try {
      if (!shell.newer(m.version, shell.version) || m.version === shell.bad) return;
      version = m.version;
      if (m.engine !== shell.engine) { if (full && (await old().checkForUpdates())?.isUpdateAvailable) set({ state: 'found', version }); return; }
      let shown = -1; set({ state: 'loading', quick: true, version, percent: 0 });
      const r = await quickUpdate({ manifest: m, feed, game: shell.game, home: shell.home, fetch, onProgress: (a, b) => { const p = b ? Math.floor((a / b) * 100) : 100; if (p !== shown) { shown = p; set({ state: 'loading', quick: true, version, percent: p, mb: mb(b) }); } } });
      console.log(`[обновяване] ${shell.version} → ${version}: ${(r.bytes / 1e6).toFixed(1)} MB`);
      ready = { ...r, version }; await settle();
    } catch (e) { console.error('[обновяване]', e); fails++;
      try { fs.appendFileSync(path.join(shell.data, 'update.log'), `${new Date().toISOString()} ${shell.version} → ${version} ${String(e?.stack || e).slice(0, 1500)}\n`); } catch { /* само за справка */ }
      // Вторият път предлагаме целия инсталатор: той минава по друг път и пак тегли само разликата.
      if (fails >= 2 && full) try { if ((await old().checkForUpdates())?.isUpdateAvailable) { set({ state: 'found', version }); return; } } catch (x) { console.error('[обновяване]', x.message); }
      set({ state: 'failed', quick: true, version, why: whyFailed(e) }); } finally { busy = false; }
  }
  return {
    get state() { return last; }, check, settle,
    tidy: () => tidy(shell.home, [shell.version, ...(busy || ready ? [version, version + '.part'] : [])]),
    /** Бутонът: „Опитай пак" при бързото или целият инсталатор. */
    async install(before) {
      if (last.quick) return check(); if (busy || !['found', 'failed'].includes(last.state)) return; busy = true;
      try { set({ state: 'loading', version, percent: 0 }); await old().downloadUpdate(); set({ state: 'ready', version }); await before(); old().quitAndInstall(false, true); } // видим прозорец с напредък: докато файловете се сменят, прекият път не работи
      catch (e) { console.error('[обновяване]', e); set({ state: 'failed', version }); } finally { busy = false; }
    },
  };
}
