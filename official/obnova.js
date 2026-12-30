// Новите версии на официалния сървър: същият пакет като на играта (desktop/quick.js), само сменените файлове. Сваля, докато се играе.
import fs from 'node:fs';
import path from 'node:path';
import { checkManifest, quickUpdate, tidy } from '../desktop/quick.js';

export const FEED = 'https://github.com/Georgerrrrr/zmeiova-zemia-681/releases/download/windows/';
const num = (v) => v.split('.').map(Number);
export const newer = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
const badFile = (home) => path.join(home, 'losha.json');
export const bad = (home) => { try { return JSON.parse(fs.readFileSync(badFile(home), 'utf8')).version; } catch { return ''; } };
export const markBad = (home, version) => fs.writeFileSync(badFile(home), JSON.stringify({ version }));
export const versionOf = (dir) => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'game.json'), 'utf8')).version || ''; } catch { return ''; } };
/** Най-новата цяла версия, която не е отбелязана като лоша. → {dir, version} или null */
export function best(home) {
  const no = bad(home); let r = null;
  for (const n of fs.existsSync(home) ? fs.readdirSync(home) : []) if (/^\d+\.\d+\.\d+$/.test(n) && n !== no && versionOf(path.join(home, n)) === n && fs.existsSync(path.join(home, n, 'official', 'start.js')) && (!r || newer(n, r.version))) r = { dir: path.join(home, n), version: n };
  return r;
}
/** Само пита коя е новата версия, без да тегли. → номерът или '' */
export async function ask({ home, now, feed = process.env.Z681_FEED || FEED, get = fetch }) {
  const r = await get(feed + 'igra.json', { cache: 'no-store', signal: AbortSignal.timeout(20e3) }); if (!r.ok) throw new Error('отговор ' + r.status);
  const m = checkManifest(await r.json()); return m.files['official/start.js'] && m.version !== bad(home) && newer(m.version, now.version) ? m.version : '';
}
/** Една проверка. now: сегашната {dir, version} (без нея се тегли всичко). → {dir, version} на свалената нова или null */
export async function look({ home, now = null, feed = process.env.Z681_FEED || FEED, get = fetch, onProgress }) {
  const r = await get(feed + 'igra.json', { cache: 'no-store', signal: AbortSignal.timeout(20e3) }); if (!r.ok) throw new Error('отговор ' + r.status);
  const m = checkManifest(await r.json()); if (!m.files['official/start.js'] || m.version === bad(home) || (now && !newer(m.version, now.version))) return null;
  let game = now?.dir; if (!game) { game = path.join(home, 'prazno'); fs.mkdirSync(game, { recursive: true }); fs.writeFileSync(path.join(game, 'game.json'), '{"files":{}}'); }
  const u = await quickUpdate({ manifest: m, feed, game, home, fetch: get, onProgress }); return { dir: u.dir, version: m.version, bytes: u.bytes };
}
export const clean = (home, keep) => tidy(home, keep);
