// Обновяване от самата игра. Обичайно е бързо: в лаунчера, само сменените файлове (quick.js). Смени ли се обвивката (Electron, boot.js), тегли се цял инсталатор.
import fs from 'node:fs';
import path from 'node:path';
import { checkManifest, codeOf, quickUpdate, tidy, whyFailed } from './quick.js';

/** Откъде идват новите версии: постоянното издание `windows` в публичното хранилище. Файловете ги качва .github/workflows/windows.yml след минала проверка. */
export const FEED = 'https://github.com/Georgerrrrr/zmeiova-zemia-681/releases/download/windows/';

const mb = (n) => Math.max(1, Math.round(n / 1048576));

/** onState получава {state:'none'|'offer'|'found'|'loading'|'waiting'|'ready'|'done'|'failed', quick, version, percent, mb}. offer: играе се, затова се чака „Обнови“ от играта. playing(): отворена игра. free(): нито играем, нито домакинстваме. apply({dir, version, shell}) превключва на новата игра. */
export function createUpdater({ app, shell, fetch, free, playing = () => false, apply, onState, retry = 5e3 }) {
  const feed = process.env.Z681_FEED || FEED; let last = { state: 'none' }, busy = false, fails = 0, ready = null, u = null, version = '', again = null, quiet = 0;
  const set = (s) => { last = s; onState(s); };
  // от Microsoft Store: обновява само магазинът
  if (process.windowsStore || !app.isPackaged || !shell?.engine) return { get state() { return last; }, async check() {}, async install() {}, async settle() {}, take: () => null };
  const full = !process.env.PORTABLE_EXECUTABLE_DIR && (process.platform === 'win32' || (process.platform === 'linux' && !!process.env.APPIMAGE));
  const old = () => { if (u) return u; u = shell.require('electron-updater').autoUpdater;
    u.setFeedURL({ provider: 'generic', url: feed, useMultipleRangeRequest: false }); u.autoDownload = false; u.autoInstallOnAppQuit = false; u.allowDowngrade = false; u.logger = { info: (m) => console.log('[обновяване]', m), warn: (m) => console.warn('[обновяване]', m), error: (m) => console.error('[обновяване]', String(m).slice(0, 400)), debug() {} };
    u.on('download-progress', (p) => set({ state: 'loading', version, percent: Math.floor(p.percent), mb: mb(p.total) })); u.on('error', () => { /* съобщава се от обещанието */ }); return u; };
  async function settle() { if (!ready) return; if (!free()) { set({ state: 'waiting', quick: true, version: ready.version }); return; } const r = ready; ready = null; shell.use(r.version); await apply(r); set({ state: 'done', quick: true, version: r.version }); setTimeout(check, 3000).unref?.(); } // излязла ли е междувременно още по-нова
  /** Обновява сама. Прекъсне ли нещо, опитва пак сама и продължава от свършеното; цял инсталатор тръгва само при сменена обвивка, никога заради лоша връзка. */
  async function check(go = false) {
    if (busy || ready) return; busy = true; clearTimeout(again); let m = null; go = go === true || last.state === 'loading';
    try {
      m = checkManifest(await list());
    } catch (e) { console.warn('[обновяване] проверката не стана:', e.message.slice(0, 200)); busy = false; if (last.state === 'loading' || last.state === 'failed') later(e); else { again = setTimeout(check, Math.min(60e3, retry * 2 ** quiet++)); again.unref?.(); } return; } // без интернет мълчи, но продължава да пита: иначе новата версия се вижда чак след ново пускане
    quiet = 0;
    try {
      if (!shell.newer(m.version, shell.version) || m.version === shell.bad) { if (last.state !== 'done') set({ state: 'none' }); return; }
      version = m.version;
      if (m.engine !== shell.engine) { if (full && (await old().checkForUpdates())?.isUpdateAvailable) set({ state: 'found', version }); return; }
      if (playing() && !go) { set({ state: 'offer', quick: true, version }); return; }
      let shown = ''; const tell = (a, b, code) => { const p = b ? Math.floor((a / b) * 100) : 100, k = p + (code ? '!' : ''); if (k !== shown) { shown = k; set({ state: 'loading', quick: true, version, percent: p, mb: mb(b), again: !!code }); } if (code) note(code); };
      if (last.state !== 'loading') set({ state: 'loading', quick: true, version, percent: 0 });
      const r = await quickUpdate({ manifest: m, feed, game: shell.game, home: shell.home, fetch: ways, onProgress: tell });
      console.log(`[обновяване] ${shell.version} → ${version}: ${(r.bytes / 1e6).toFixed(1)} MB`); fails = 0;
      ready = { ...r, version }; await settle();
    } catch (e) { console.error('[обновяване]', e); note(String(e?.stack || e).slice(0, 1500)); if (m.engine !== shell.engine) { again = setTimeout(check, 60e3); again.unref?.(); } else later(e); } finally { busy = false; }
  }
  const ways = [fetch, globalThis.fetch];
  let seen = null; // последният списък и етикетът му: непроменен списък (354 KB) не се тегли пак, отговорът е само „304“
  async function list() { let err; for (let n = 0; n < 4; n++) try { const r = await ways[n % 2](feed + 'igra.json', { cache: 'no-store', signal: AbortSignal.timeout(20e3), headers: seen ? { 'If-None-Match': seen.tag } : {} }); if (r.status === 304 && seen) return seen.json; if (!r.ok) throw new Error('отговор ' + r.status); const json = await r.json(), tag = r.headers?.get?.('etag'); seen = tag ? { tag, json } : null; return json; } catch (e) { err = e; await new Promise((d) => setTimeout(d, 500 * (n + 1))); } throw err; }
  function note(t) { try { const f = path.join(shell.data, 'update.log'); if (fs.statSync(f, { throwIfNoEntry: false })?.size > 200e3) fs.rmSync(f); fs.appendFileSync(f, `${new Date().toISOString()} ${shell.version} → ${version} ${t}\n`); } catch { /* само за справка */ } }
  /** Пълен диск чака човека; всичко друго се опитва пак само, на 5, 10, 20… най-много 60 секунди. */
  function later(e) {
    fails++; if ((e?.code || e?.cause?.code) === 'ENOSPC') { set({ state: 'failed', quick: true, version, why: whyFailed(e) }); return; }
    set({ ...last, state: 'loading', quick: true, version, again: true, why: fails > 2 ? `${whyFailed(e)} (${codeOf(e)})` : '' }); again = setTimeout(check, Math.min(60e3, 5e3 * 2 ** (fails - 1))); again.unref?.();
  }
  return {
    get state() { return last; }, check, settle,
    /** „Презареди“ от играта: дава свалената версия, без да чака край на играта. */
    take() { const r = ready; if (!r) return null; ready = null; shell.use(r.version); set({ state: 'done', quick: true, version: r.version }); return r; },
    /** Недовършеното за по-нова версия остава: от него се продължава след ново пускане. */
    tidy: () => tidy(shell.home, [shell.version, ...(busy || ready ? [version] : [])], (v) => shell.newer(v, shell.version)),
    /** Бутонът: „Опитай пак" при бързото или целият инсталатор. */
    async install(before) {
      if (last.quick) return check(true); if (busy || !['found', 'failed'].includes(last.state)) return; busy = true;
      try { set({ state: 'loading', version, percent: 0 }); await old().downloadUpdate(); set({ state: 'ready', version }); await before(); old().quitAndInstall(false, true); } // видим прозорец с напредък: докато файловете се сменят, прекият път не работи
      catch (e) { console.error('[обновяване]', e); set({ state: 'failed', version }); } finally { busy = false; }
    },
  };
}
