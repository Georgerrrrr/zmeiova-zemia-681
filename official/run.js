// Самият сървър на играта върху базата. Пуска го start.js и го вдига пак, ако падне.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { startServer, webDir } from '../server/index.js';
import { openDb } from './db.js';
import { versionOf } from './obnova.js';
import { doorKey, openDoor } from '../server/vrata.js';
import { WHERE, signedDoor, serverKey } from './objava.js';

const VERSION = versionOf(path.resolve(import.meta.dirname, '..')); // приложение със същата версия взима файловете от своя диск
const env = process.env; let srv = null, db = null, stopping = false;
async function stop(code, again = false) {
  if (stopping) return; stopping = true;
  for (let i = 0; ; i++) try { if (i) await db?.save(); else await srv?.close(again); break; } catch (e) { // базата може да се върне след малко
    console.error('Записът не успя:', e.message); if (i >= 5) { code = 1; break; } await new Promise((r) => setTimeout(r, 1500));
  }
  await db?.close(); console.log(again ? 'Светът е записан. Тръгва новата версия.' : code ? 'Спрян.' : 'Светът е записан.'); process.exit(code);
}
// Нова версия: без играчи веднага, иначе след минута и с предупреждение. Играчите се връщат сами.
process.on('message', (m) => { if (m?.t === 'stop') return void stop(0); if (m?.t !== 'again' || stopping || !srv) return; if (!srv.stats().players) return stop(75, true); srv.tell('Сървърът се обновява след минута. Ще се върнеш сам, героят ти е записан.'); setTimeout(() => stop(75, true), +(env.Z681_WARN_MS || 60e3)); });
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => stop(0));
process.on('uncaughtException', (e) => { console.error('Неочаквана грешка:', e); stop(1); });
// Собственикът: sobstvenik.txt с два реда, име на акаунта и SHA-256 на втория му ключ (самият ключ е само в приложението му). Чете се при всеки вход, без рестарт.
const owner = () => { try {
  const f = path.join(env.SAVE_DIR, 'sobstvenik.txt'), [name, sum] = fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).map((x) => x.trim()); if (!name || !/^[0-9a-f]{64}$/.test(sum || '')) return null;
  return { name, at: fs.statSync(f).mtimeMs, fits: (k) => !!k && createHash('sha256').update(k).digest('hex') === sum };
} catch { return null; } };
const clock = () => new Date().toLocaleTimeString('bg'), count = (n, bots) => `играчи ${n}${bots ? ` и ${bots} пробни` : ''}`;
try {
  db = await openDb(env.DATABASE_URL, { dir: env.SAVE_DIR, onLost: (e) => { console.error('Базата не отговаря, спирам, за да не се губи игра:', e.message); stop(1); } });
  const door = webDir() ? doorKey(env.SAVE_DIR) : null; // без сглобената игра няма врата за браузъри
  srv = await startServer({ door, port: +env.PORT, host: env.HOST, saveDir: env.SAVE_DIR, storage: db, saveMs: 10e3, official: true, owner, ...(VERSION && { version: VERSION }),
    onPlayer: (kind, name, bot, n, bots) => console.log(`${clock()} ${kind === 'in' ? '+ влезе' : '- излезе'} ${name}${bot ? ' (пробен)' : ''}, ${count(n, bots)}`),
    onLedger: (r) => db.note(r), onAlarm: (r) => { db.note({ ...r, gold: 0, items: {} }, r.what); console.log(`${clock()} ВНИМАНИЕ, злато: ${r.name}: ${r.what} (${r.why}, има ${r.sum})`); },
    onTest: (o) => { const s = srv?.stats(), l = { ...o, where: o.at, at: new Date().toISOString(), tickMs: s && +s.p95.toFixed(1), bots: s?.bots }; console.log(`${clock()} проба ${o.name}: ${Math.round(o.seconds / 60)} мин, ${o.meters} м, препречен ${o.blocked}, върнат от сървъра ${o.back}`); fs.appendFile(path.join(env.SAVE_DIR, 'probni.jsonl'), JSON.stringify(l) + '\n', () => {}); } });
  await srv.save(); // новият свят е в базата веднага: номерът му не бива да се смени при ранен срив
  console.log(`Сървърът работи: http://localhost:${srv.port}`); process.send?.('ready');
  if (door && env.LINK === '1') { const { key } = serverKey(env.SAVE_DIR); openDoor({ key: door, sign: (k) => signedDoor(key, k), where: (env.OFFICIAL_URL || WHERE) + '/vrata' }); }
  setInterval(() => { const s = srv.stats(); console.log(`${clock()} ${count(s.players, s.bots)}, такт ${s.p95.toFixed(1)} от 50 ms, памет ${Math.round(process.memoryUsage().rss / 1e6)} MB`); }, 300e3).unref();
} catch (e) { console.error('Сървърът не тръгна:', e.message); await db?.close(); process.exit(e.code === 'LOCKED' ? 3 : 1); }
