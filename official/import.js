// Внася свят в базата: резервно копие (.json.gz) или world.json от сървъра за приятели. Сървърът трябва да е спрян.
// node official/import.js <файл> [--replace] [--kod=XXXX-…]   заключено копие (.z681) иска кода от kod-za-kopie.txt
// node official/import.js --oblak --kod=XXXX-… [--replace]   последното копие от облака, на съвсем нов компютър
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { importWorld, readErased } from './db.js';
import { startLocal } from './pg-local.js';
import { backup } from './start.js';
import { CLOUD, fromCloud, locked, unlock } from './kopie.js';

const file = process.argv.slice(2).find((a) => !a.startsWith('--')), replace = process.argv.includes('--replace'), oblak = process.argv.includes('--oblak'), kod = process.argv.find((a) => a.startsWith('--kod='))?.slice(6);
if (!file && !(oblak && kod)) { console.error('node official/import.js <файл> [--replace]'); process.exit(1); }
const dir = path.resolve(process.env.SAVE_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'save-official')); let local = null, code = 0;
try {
  let raw = oblak ? await fromCloud(kod, '', process.env.Z681_CLOUD || CLOUD) : fs.readFileSync(file); if (locked(raw)) { const f = path.join(dir, 'kod-za-kopie.txt'); raw = unlock(raw, kod || (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '')); }
  const d = JSON.parse(raw[0] === 0x1f ? zlib.gunzipSync(raw) : raw), at = oblak ? dir : path.dirname(file), key = path.join(at, 'heroes.key');
  if (!d.heroKey && fs.existsSync(key)) d.heroKey = fs.readFileSync(key, 'utf8').trim();
  // Преди да се пипне базата: с нечетим списък изтритите от играчите акаунти биха се върнали
  let erased; try { erased = (oblak ? [dir] : [dir, at, path.join(at, '..')]).flatMap(readErased); } catch (e) { throw new Error(`${e.message}\nНищо не е внесено. Пусни сървъра веднъж: той го поправя от базата. Ако базата я няма, върни цял iztriti.json или, ако приемаш изтрити акаунти да се върнат, премести файла другаде.`, { cause: e }); }
  local = process.env.DATABASE_URL ? null : await startLocal(dir, +(process.env.DB_PORT || 5681)); const url = process.env.DATABASE_URL || local.url;
  if (replace) await backup(url, dir); // каквото се заменя, остава и в копие
  const n = await importWorld(url, d, { replace, erased }); console.log(`Внесени: ${n.accounts} акаунта, ${n.heroes} герои.${n.skipped ? ` Изтрити от самите играчи и затова невърнати: ${n.skipped}.` : ''}`);
} catch (e) { console.error(e.message); code = 1; }
if (local?.started) await local.stop(); // иначе я ползва работещ сървър
process.exit(code);
