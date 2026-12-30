// Второ копие извън диска на сървъра. Папките са в save-official/vtoro-kopie.txt, по една на ред; без файл е папка на системния диск, ако светът е на друг.
// В папка, която се качва в интернет (OneDrive, Google Drive, Dropbox), копието е винаги заключено с код (kod-za-kopie.txt). Без кода не се отваря: собственикът го пази и другаде.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt, scryptSync, sign } from 'node:crypto';
import { serverKey } from './objava.js';

const LIST = 'vtoro-kopie.txt', CODE = 'kod-za-kopie.txt', MAGIC = Buffer.from('Z681K1'), ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', NAME = /^\d{4}-\d\d-\d\dT[\d-]{8}\.json\.gz(\.z681)?$/;
const OWN = ['klyuch.pem', 'tunel.json', 'adres.json', 'sobstvenik.txt', 'iztriti.json', CODE]; // без тях нов компютър не може да стане същият сървър; само на свой диск, никога в интернет
export const online = (d) => /onedrive|google ?drive|my drive|dropbox|icloud|mega/i.test(d);
export const CLOUD = 'https://priyateli-681.zmeiova-zemia.workers.dev/kopie';
const neat = (c) => String(c).toUpperCase().replace(/[^A-Z0-9]/g, ''), keyOf = (code, salt) => scryptSync(neat(code), salt, 32, { N: 1 << 15, maxmem: 64 << 20 });

export function lock(plain, code) { const salt = randomBytes(16), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', keyOf(code, salt), iv), body = Buffer.concat([c.update(plain), c.final()]); return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), body]); }
export const locked = (b) => b.subarray(0, 6).equals(MAGIC);
export function unlock(b, code) {
  if (!locked(b)) throw new Error('Това не е заключено копие.'); if (!neat(code || '')) throw new Error('Копието е заключено. Нужен е кодът от kod-za-kopie.txt.');
  const d = createDecipheriv('aes-256-gcm', keyOf(code, b.subarray(6, 22)), b.subarray(22, 34)); d.setAuthTag(b.subarray(34, 50));
  try { return Buffer.concat([d.update(b.subarray(50)), d.final()]); } catch { throw new Error('Кодът не е верен или копието е повредено.'); }
}
/** Кодът на този свят; прави се веднъж. */
export function codeOf(dir) {
  const f = path.join(dir, CODE); try { const c = fs.readFileSync(f, 'utf8').trim(); if (neat(c).length >= 20) return c; throw new Error(`Кодът за копията е повреден: ${f}`); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const c = Array.from({ length: 6 }, () => Array.from({ length: 4 }, () => ABC[randomInt(ABC.length)]).join('')).join('-'); fs.writeFileSync(f, c + '\n', { mode: 0o600, flag: 'wx' }); return c;
}
/** Къде отиват вторите копия. */
export function places(dir, env = process.env) {
  let l; try { l = fs.readFileSync(path.join(dir, LIST), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !x.startsWith('#')); } catch { l = null; }
  if (l) return l.map((x) => path.resolve(x));
  const home = process.platform === 'win32' && env.LOCALAPPDATA; return home && path.parse(home).root.toLowerCase() !== path.parse(dir).root.toLowerCase() ? [path.join(home, 'Zemia681-kopia')] : [];
}
/** Копира вече готовото копие и веднага го чете обратно от новото място. → {to, accounts, heroes, locked} */
export function putAt(file, place, dir, { keep = 28, keepMs = 30 * 864e5, at = new Date() } = {}) {
  const raw = fs.readFileSync(file), secret = online(place), code = secret ? codeOf(dir) : null, to = path.join(place, path.basename(file) + (secret ? '.z681' : ''));
  fs.mkdirSync(place, { recursive: true }); fs.writeFileSync(to + '.part', secret ? lock(raw, code) : raw, { mode: 0o600 }); fs.renameSync(to + '.part', to);
  const back = fs.readFileSync(to), d = JSON.parse(zlib.gunzipSync(secret ? unlock(back, code) : back)); if (!Array.isArray(d.accounts) || !Array.isArray(d.chars)) throw new Error('копието не е цяло');
  if (!secret) for (const n of OWN) try { fs.copyFileSync(path.join(dir, n), path.join(place, n)); fs.chmodSync(path.join(place, n), 0o600); } catch { /* няма такъв файл */ }
  const edge = new Date(at - keepMs).toISOString().slice(0, 19).replace(/:/g, '-'), old = fs.readdirSync(place).filter((n) => NAME.test(n)).sort();
  for (const [i, n] of old.entries()) if (n !== path.basename(to) && (i < old.length - keep || n < edge)) fs.rmSync(path.join(place, n));
  return { to, accounts: d.accounts.length, heroes: d.chars.length, locked: secret };
}
const sha = (b) => createHash('sha256').update(b).digest('hex');
/** Пропускът за четене идва от кода; услугата пази само отпечатъка му. */
const passOf = (code) => sha('681-chetene|' + neat(code)), read = (where, name, code) => fetch(where + (name ? '/' + name : ''), { headers: { Authorization: 'Bearer ' + passOf(code) }, signal: AbortSignal.timeout(120e3) });
/** Копията в облака за този код, най-новото първо. */
export async function listCloud(code, where = CLOUD) { const r = await read(where, '', code); if (r.status === 404) return []; if (!r.ok) throw new Error(`Облакът отговори ${r.status}.`); return (await r.json()).files; }
/** Сваля и отключва. → съдържанието на .json.gz */
export async function fromCloud(code, name = '', where = CLOUD) {
  name ||= (await listCloud(code, where))[0]?.name; if (!name) throw new Error('В облака няма копие за този код. Провери кода.'); const r = await read(where, name, code); if (!r.ok) throw new Error(`Копието не се свали (${r.status}).`);
  const b = Buffer.from(await r.arrayBuffer()); if (sha(b) !== r.headers.get('x-sum')) throw new Error('Копието се повреди по пътя. Опитай пак.'); return unlock(b, code);
}
/** Качва заключено копие и го сваля обратно, за да е сигурно, че се отваря. */
export async function toCloud(file, dir, where = CLOUD) {
  const raw = fs.readFileSync(file), code = codeOf(dir), body = lock(raw, code), name = path.basename(file) + '.z681', at = Date.now(), sum = sha(body), pass = sha(Buffer.from(passOf(code), 'hex'));
  const r = await fetch(where + '/' + name, { method: 'POST', body, headers: { 'Content-Type': 'application/octet-stream', 'X-At': String(at), 'X-Sum': sum, 'X-Pass': pass, 'X-Sig': sign(null, Buffer.from(`681-kopie|${name}|${sum}|${pass}|${at}`), serverKey(dir).key).toString('hex') }, signal: AbortSignal.timeout(120e3) });
  if (!r.ok || (await r.json().catch(() => null))?.ok !== true) throw new Error(r.status === 403 ? 'този сървър не е вписан като официален' : `отговор ${r.status}`);
  const back = await fromCloud(code, name, where); if (!back.equals(raw)) throw new Error('сваленото копие е различно'); const d = JSON.parse(zlib.gunzipSync(back)); return { accounts: d.accounts.length, heroes: d.chars.length };
}
/** Облакът и всички папки; едно счупено не спира другите. */
export async function second(file, dir, say = console, env = process.env) {
  const l = places(dir, env), cloud = env.Z681_CLOUD ?? CLOUD; let ok = 0;
  if (cloud && !(env.Z681_CLOUD === undefined && (!env.Z681_HOME || env.CI))) try { const r = await toCloud(file, dir, cloud); ok++; say.log(`Второ копие в облака (заключено), проверено: ${r.accounts} акаунта, ${r.heroes} герои`); } catch (e) { say.error(`ВНИМАНИЕ: копието в облака не успя: ${e.message}`); } // само истинският сървър (boot.mjs дава Z681_HOME), не и пробите
  for (const place of l) try { const r = putAt(file, place, dir); ok++; say.log(`Второ копие${r.locked ? ' (заключено)' : ''}: ${r.to}, проверено: ${r.accounts} акаунта, ${r.heroes} герои`); } catch (e) { say.error(`ВНИМАНИЕ: второто копие в ${place} не успя: ${e.message}`); }
  if (!ok && !l.length) say.log(`Второ копие няма: всичко е на един диск. Напиши папка на друг диск в ${path.join(dir, LIST)}`); return ok;
}
