// Официален сървър: база данни, играта, резервни копия и по желание линк за приятели. `node official/start.js`
// PORT (8681), HOST (127.0.0.1 = само оттук и през линка), SAVE_DIR (save-official), LINK=1 (линк за приятели),
// Z681_HOME: папка с версиите (boot.mjs); с нея сървърът се обновява сам. TUNNEL: къде е cloudflared.
// DATABASE_URL (нает сървър; празно = собствена база в папката на записа), DB_PORT (5681).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { exportWorld } from './db.js';
import { startLocal } from './pg-local.js';
import { clean, ask, look, markBad, versionOf } from './obnova.js';
import { second } from './kopie.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVERY_MS = 6 * 3600e3, KEEP = 28, KEEP_MS = 30 * 864e5, QUICK_MS = 60e3, TRIES = 5, LOOK_MS = +(process.env.Z681_LOOK_MS || 5 * 60e3), AGAIN = 75; // копие на 6 часа, седмица назад

/** Целият свят в един файл: backups/<време>.json.gz; пази последните keep, но не по-стари от 30 дни (изтрит акаунт не остава в тях завинаги). Връща се с import.js. → файлът или null */
export async function backup(url, dir, at = new Date(), keep = KEEP) {
  const d = await exportWorld(url); if (!d) return null;
  const all = path.join(dir, 'backups'), to = path.join(all, at.toISOString().slice(0, 19).replace(/:/g, '-') + '.json.gz');
  fs.mkdirSync(all, { recursive: true }); fs.writeFileSync(to + '.part', zlib.gzipSync(JSON.stringify(d)), { mode: 0o600 }); fs.renameSync(to + '.part', to);
  const old = fs.readdirSync(all).filter((n) => /^\d{4}-\d\d-\d\dT[\d-]{8}\.json\.gz$/.test(n)).sort();
  const edge = new Date(at - KEEP_MS).toISOString().slice(0, 19).replace(/:/g, '-');
  for (const [i, n] of old.entries()) if (i < old.length - keep || n < edge) fs.rmSync(path.join(all, n)); // новото копие вече е на диска
  return to;
}

async function main() {
  const env = process.env, dir = path.resolve(env.SAVE_DIR || path.join(ROOT, 'save-official')), port = env.PORT || '8681';
  let child = null, stopping = false, quick = 0, tunnel = null, news = null;
  console.log(`Официален свят. Папка: ${dir}\nПускам базата данни...`);
  const local = env.DATABASE_URL ? null : await startLocal(dir, +(env.DB_PORT || 5681)), url = env.DATABASE_URL || local.url;
  const copy = () => backup(url, dir).then((f) => { if (!f) return; console.log(`Резервно копие: ${f}`); return second(f, dir); }, (e) => console.error('Резервното копие не успя:', e.message));
  let ending = false; const end = async (code) => { if (ending) return; ending = true; await news?.stop(); tunnel?.stop(); if (code === 0) await copy(); if (code === 0 || local?.started) await local?.stop(); process.exit(code); };
  // Обновяване: базата и линкът остават, сменя се само играта. Не тръгне ли новата версия, връща се предишната.
  const home = env.Z681_HOME; let now = { dir: ROOT, version: versionOf(ROOT) }, before = null, next = null, busy = false, crashes = 0;
  const back = () => { console.error(`Версия ${now.version} не работи. Връщам ${before.version}.`); markBad(home, now.version); now = before; before = null; quick = crashes = 0; };
  // Обновява се сам, освен ако собственикът е махнал отметката „Обновявай сам“ в прозореца (Server.cs, бележка rachno.txt): тогава само казваме, че има нова версия, и чакаме бутона (бележка obnovi.txt).
  const button = env.Z681_BUTTON === '1', press = path.join(dir, 'obnovi.txt'), manual = () => button && fs.existsSync(path.join(dir, 'rachno.txt')); let told = ''; if (button) fs.rmSync(press, { force: true });
  async function update(go = !manual(), loud = false) {
    if (busy || next || stopping) return; busy = true;
    try { if (!go) { const v = await ask({ home, now }); if (v && (v !== told || loud)) console.log(`Има нова версия ${v}. Натисни „Обнови“, когато решиш.`); else if (!v && loud) console.log(`Няма по-нова версия. Работи ${now.version}.`); told = v; return; }
      const r = await look({ home, now }); if (r && !stopping) { next = r; console.log(`Свалена е версия ${r.version} (${(r.bytes / 1e6).toFixed(1)} MB). Сменям я веднага, а ако има играчи, след една минута.`); child?.send({ t: 'again' }); } else if (loud) console.log(`Няма по-нова версия. Работи ${now.version}.`); } catch (e) { console.log('Проверката за нова версия не стана:', e.message); } finally { busy = false; }
  }
  if (home) setInterval(() => update(), LOOK_MS), setTimeout(() => update(), +(env.Z681_FIRST_MS || 15e3));
  if (home && button) setInterval(() => { let w; try { w = fs.readFileSync(press, 'utf8').trim(); if (!w) return; fs.rmSync(press, { force: true }); } catch { return; } update(w === 'obnovi', true); }, 500);
  // Спре ли базата (затворен процес, антивирус), вдига се пак; играта чака до две минути и записва всичко.
  let sick = false; const heal = async () => { if (!local || stopping || await local.alive() || stopping) return; if (!sick) console.error('Базата е спряла. Пускам я пак...'); try { await local.ensure(); sick = false; console.log('Базата пак работи.'); } catch (e) { if (!sick) console.error(e.message); sick = true; } };
  if (local) { let on = false; setInterval(async () => { if (on) return; on = true; await heal(); on = false; }, 3000); }
  const run = () => {
    if (next) { before = now; now = next; next = null; crashes = 0; clean(home, [now.version, before.version]).catch(() => {}); console.log(`Версия ${now.version}.`); }
    const from = Date.now(); child = fork(path.join(now.dir, 'official', 'run.js'), [], { env: { ...env, DATABASE_URL: url, SAVE_DIR: dir, PORT: port, HOST: env.HOST || '127.0.0.1' }, stdio: 'inherit' });
    let up = false; child.on('message', (m) => { if (m === 'ready') { up = true; const b = before; if (b) setTimeout(() => { if (before === b) before = null; }, 600e3).unref(); /* работи: по-късна беля не е заради версията */ if (next) child?.send({ t: 'again' }); } });
    child.on('exit', (code) => {
      child = null; if (stopping || code === 0) return end(code ?? 1);
      if (code === AGAIN) return copy().then(() => { if (!stopping) run(); });
      if (code === 3) return end(3); // светът вече се пази от друг прозорец
      if (before && code !== 3 && (!up || (Date.now() - from < QUICK_MS && ++crashes >= 2))) { back(); return run(); }
      quick = Date.now() - from < QUICK_MS ? quick + 1 : 1;
      if (home && quick >= TRIES) { console.error('Опитвам пак след минута.'); setTimeout(async () => { await heal(); if (!stopping) run(); }, 60e3); return; }
      if (quick >= TRIES) { console.error(`Сървърът не може да тръгне след ${TRIES} опита. Виж грешката по-горе.`); return end(1); }
      console.error(`Сървърът спря неочаквано. Пускам го пак след ${2 * quick} сек.`); setTimeout(async () => { await heal(); if (!stopping) run(); }, 2000 * quick);
    });
  };
  // При Ctrl+C конзолата вика и двата процеса; при спиране от системата сигналът идва само тук и се предава.
  // Програмата с иконката оставя и бележка spri.txt: сигналът през конзолата понякога се губи, а светът трябва да се запише.
  const note = path.join(dir, 'spri.txt'); fs.rmSync(note, { force: true });
  setInterval(() => { if (!fs.existsSync(note)) return; fs.rmSync(note, { force: true }); if (stopping) return; stopping = true; if (child) child.send({ t: 'stop' }); else end(0); }, 500);
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { if (stopping) return; stopping = true; if (!child) return void end(0); if (process.platform !== 'win32') child.kill(s); });
  await copy(); setInterval(copy, EVERY_MS); run();
  if (env.LINK === '1') {
    const { openTunnel } = await import('../desktop/tunnel.js'), { createAnnouncer } = await import('./objava.js'), { fixedAddress, openFixed } = await import('./adres.js'), at = fixedAddress(dir), bin = env.TUNNEL || path.join(ROOT, 'desktop', 'bin', process.platform === 'win32' ? 'win/cloudflared.exe' : 'linux/cloudflared');
    const open = () => { if (stopping) return; if (at) { tunnel = openFixed({ bin, port: +port, dir, at, onState: (s) => {
      console.log(s.state === 'ready' ? 'Постоянният адрес работи.' : 'Отварям постоянния адрес...'); news.set(s.state === 'ready' ? s.url : null);
    } }); return; } tunnel = openTunnel({ bin, port: +port, log: path.join(dir, 'link.log'), waitMs: 180e3 /* Cloudflare понякога показва адреса чак след две минути */, onState: (s) => {
      console.log(s.state === 'ready' ? `\n  ЛИНК ЗА ПРИЯТЕЛИ: ${s.url}\n` : s.state === 'failed' ? `Линкът не стана. Играта на този компютър работи. Опитвам пак след ${s.busy ? '10 минути' : 'минута'}.` : 'Правя линк за приятели...');
      if (s.state === 'ready') news.set(s.url); else news.set(null);
      if (s.state === 'failed') setTimeout(() => tunnel?.retry(), s.busy ? 600e3 : 60e3);
    } }); };
    news = createAnnouncer({ dir, ...(env.OFFICIAL_URL ? { where: env.OFFICIAL_URL } : {}), onDead: () => { tunnel?.stop(); open(); } }); open();
  }
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(1); });
