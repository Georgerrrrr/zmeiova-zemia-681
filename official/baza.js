// Справки и връщане на герой. node official/baza.js                       какво има в базата
//                          node official/baza.js istoria <герой>       копията му
//                          node official/baza.js varni <номер>          връща го към това копие (сървърът е спрян)
//                          node official/baza.js zlato [герой]          кой колко е спечелил за денонощие, или дневникът на един герой
//                          node official/baza.js signali               какво не е излязло при златото и редките вещи
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { overview, heroHistory, restoreHero, goldLog } from './db.js';
import { startLocal } from './pg-local.js';

const [what, arg] = process.argv.slice(2), dir = path.resolve(process.env.SAVE_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'save-official')); let local = null, code = 0;
const day = (t) => new Date(t).toLocaleString('bg-BG', { dateStyle: 'short', timeStyle: 'short' });
try {
  if (!process.env.DATABASE_URL && !fs.existsSync(dir)) throw new Error('Още няма база: пусни официалния сървър веднъж.');
  local = process.env.DATABASE_URL ? null : await startLocal(dir, +(process.env.DB_PORT || 5681)); const url = process.env.DATABASE_URL || local.url;
  if (!what) { const o = await overview(url); console.log(`Акаунти ${o.accounts}, герои ${o.heroes}, злато общо ${o.gold}, копия на герои ${o.history}, размер ${o.size}`); for (const h of o.top) console.log(`  ${h.name}, ниво ${h.level}, злато ${h.gold}, записан ${day(h.updated)}`); }
  else if (what === 'istoria' && arg) { const l = await heroHistory(url, arg); if (!l.length) console.log('Няма копия на такъв герой.'); for (const h of l) console.log(`  ${h.n}: ${day(h.at)}, ниво ${h.level}, злато ${h.gold}${h.gone ? ', преди изтриване' : ''}`); }
  else if (what === 'varni' && /^\d+$/.test(arg || '')) { const h = await restoreHero(url, +arg); console.log(`Върнат: ${h.name}, ниво ${h.level}, злато ${h.gold}. Вещи, които междувременно е дал на друг, вече ги има и двамата.`); }
  else if (what === 'zlato' && !arg) for (const h of await goldLog(url, { top: true })) console.log(`  ${h.name}: ${h.gold} злато от ${h.n} пъти`);
  else if (what === 'zlato' || what === 'signali') { const l = await goldLog(url, arg ? { name: arg } : { bad: true }); if (!l.length) console.log(arg ? 'Няма записи за такъв герой.' : 'Няма сигнали.'); for (const r of l) console.log(`  ${day(r.at)} ${r.name}: ${r.bad || r.why}${r.gold !== '0' ? `, ${r.gold > 0 ? '+' : ''}${r.gold} злато` : ''}, има ${r.sum}${Object.entries(r.items || {}).map(([k, n]) => `, ${n > 0 ? '+' : ''}${n} ${k}`).join('')}${r.other ? `, с ${r.other}` : ''}`); }
  else throw new Error('node official/baza.js | istoria <герой> | varni <номер> | zlato [герой] | signali');
} catch (e) { console.error(e.message); code = 1; }
if (local?.started) await local.stop();
process.exit(code);
