// Справки и връщане на герой. node official/baza.js                       какво има в базата
//                          node official/baza.js istoria <герой>       копията му
//                          node official/baza.js varni <номер>          връща го към това копие (сървърът е спрян)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { overview, heroHistory, restoreHero } from './db.js';
import { startLocal } from './pg-local.js';

const [what, arg] = process.argv.slice(2), dir = path.resolve(process.env.SAVE_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'save-official')); let local = null, code = 0;
const day = (t) => new Date(t).toLocaleString('bg-BG', { dateStyle: 'short', timeStyle: 'short' });
try {
  if (!process.env.DATABASE_URL && !fs.existsSync(dir)) throw new Error('Още няма база: пусни официалния сървър веднъж.');
  local = process.env.DATABASE_URL ? null : await startLocal(dir, +(process.env.DB_PORT || 5681)); const url = process.env.DATABASE_URL || local.url;
  if (!what) { const o = await overview(url); console.log(`Акаунти ${o.accounts}, герои ${o.heroes}, злато общо ${o.gold}, копия на герои ${o.history}, размер ${o.size}`); for (const h of o.top) console.log(`  ${h.name}, ниво ${h.level}, злато ${h.gold}, записан ${day(h.updated)}`); }
  else if (what === 'istoria' && arg) { const l = await heroHistory(url, arg); if (!l.length) console.log('Няма копия на такъв герой.'); for (const h of l) console.log(`  ${h.n}: ${day(h.at)}, ниво ${h.level}, злато ${h.gold}${h.gone ? ', преди изтриване' : ''}`); }
  else if (what === 'varni' && /^\d+$/.test(arg || '')) { const h = await restoreHero(url, +arg); console.log(`Върнат: ${h.name}, ниво ${h.level}, злато ${h.gold}. Вещи, които междувременно е дал на друг, вече ги има и двамата.`); }
  else throw new Error('node official/baza.js | istoria <герой> | varni <номер>');
} catch (e) { console.error(e.message); code = 1; }
if (local?.started) await local.stop();
process.exit(code);
