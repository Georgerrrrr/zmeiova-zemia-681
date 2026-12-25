// Обновяване от самата игра: проверява при пускане, тегли само променените части и инсталира с едно натискане.
import updaterPkg from 'electron-updater';

/** Откъде идват новите версии: постоянното издание `windows` в публичното хранилище. Файловете ги качва .github/workflows/windows.yml след минала проверка. */
const FEED = 'https://github.com/Georgerrrrr/zmeiova-zemia-681/releases/download/windows/';

const mb = (n) => Math.max(1, Math.round(n / 1048576));

/** onState получава {state:'none'|'found'|'loading'|'ready'|'failed', version, percent, mb, text}. */
export function createUpdater({ app, onState }) {
  const feed = { provider: 'generic', url: process.env.Z681_FEED || FEED, useMultipleRangeRequest: false };
  let last = { state: 'none' }; const set = (s) => { last = s; onState(s); };
  const off = !app.isPackaged || !!process.env.PORTABLE_EXECUTABLE_DIR || (process.platform === 'linux' && !process.env.APPIMAGE) || process.platform === 'darwin';
  if (off) return { get state() { return last; }, async check() {}, async install() {} };
  const { autoUpdater: u } = updaterPkg; let version = '', busy = false;
  u.setFeedURL(feed); u.autoDownload = false; u.autoInstallOnAppQuit = false; u.allowDowngrade = false; u.logger = { info: (m) => console.log('[обновяване]', m), warn: (m) => console.warn('[обновяване]', m), error: (m) => console.error('[обновяване]', String(m).slice(0, 400)), debug() {} };
  u.on('download-progress', (p) => set({ state: 'loading', version, percent: Math.floor(p.percent), mb: mb(p.total) }));
  u.on('error', () => { /* съобщава се от обещанието */ });
  return {
    get state() { return last; },
    /** Без интернет просто мълчи: играта тръгва и така. */
    async check() { if (busy) return; try { const r = await u.checkForUpdates(); if (r?.isUpdateAvailable) { version = r.updateInfo.version; set({ state: 'found', version }); } } catch (e) { console.warn('[обновяване] проверката не стана:', e.message.slice(0, 200)); } },
    async install(before) {
      if (busy || last.state === 'none') return; busy = true;
      try { set({ state: 'loading', version, percent: 0 }); await u.downloadUpdate(); set({ state: 'ready', version }); await before(); u.quitAndInstall(false, true); } // видим прозорец с напредък: докато файловете се сменят, прекият път не работи и без него изглежда, че играта е изтрита
      catch (e) { console.error('[обновяване]', e); set({ state: 'failed', version }); } finally { busy = false; }
    },
  };
}
