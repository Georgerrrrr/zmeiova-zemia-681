// Бързо обновяване: сваля само сменените файлове, сглобява новата игра до старата и чак накрая превключва. Прекъсне ли, старата си работи, а свършеното се ползва.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

const fsp = fs.promises, sha = (b) => createHash('sha256').update(b).digest('hex'), wait = (t) => new Promise((r) => setTimeout(r, t));
const GAP = 65536, PIECE = 8 << 20, TRIES = 5, PARALLEL = 3;
const safe = (f) => typeof f === 'string' && f.length < 300 && !/[\\:\0]/.test(f) && !f.startsWith('/') && f.split('/').every((p) => p && p !== '.' && p !== '..');

/** Списъкът идва от мрежата: проверяваме формата, преди да пишем по него. */
export function checkManifest(m) {
  if (!m || !/^\d+\.\d+\.\d+$/.test(m.version) || typeof m.engine !== 'string' || m.pack !== `igra-${m.version}.pack` || !m.files || !Object.keys(m.files).length) throw new Error('Списъкът на новата версия е повреден.');
  for (const [f, r] of Object.entries(m.files)) if (!safe(f) || f === 'game.json' || !/^[0-9a-f]{64}$/.test(r[0]) || !r.slice(1, 4).every((n) => Number.isSafeInteger(n) && n >= 0) || r[2] + r[3] > m.size) throw new Error('Списъкът на новата версия е повреден: ' + f);
  return m;
}
/** Съседните файлове се теглят с една заявка. */
export function pieces(list) {
  const out = []; let p = null;
  for (const x of [...list].sort((a, b) => a.at - b.at)) {
    if (p && x.at - p.to <= GAP && x.at + x.len - p.from <= PIECE) { p.to = Math.max(p.to, x.at + x.len); p.files.push(x); } else out.push(p = { from: x.at, to: x.at + x.len, files: [x] });
  }
  return out;
}

const LOCKED = ['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY', 'UNKNOWN', 'EMFILE'];
/** Антивирусната държи новите файлове за миг: опитваме пак, вместо да се отказваме. */
async function patient(job, pause) { for (let n = 1; ; n++) try { return await job(); } catch (e) { if (n >= 20 || !LOCKED.includes(e.code)) throw e; await wait(pause); } }
/** Къс код на грешката, за да се вижда причината. */
export const codeOf = (e) => String(/net::(ERR_\w+)/.exec(e?.message || '')?.[1] || (typeof e?.code === 'string' && e.code) || e?.cause?.code || e?.message || e).slice(0, 60);

/** fetch: един или няколко начина за теглене, редуват се при грешка. game: папката на сегашната игра; home: <данни>/igra. Връща {dir, shell}: shell значи, че се е сменил и самият лаунчер. */
export async function quickUpdate({ manifest: m, feed, game, home, fetch, onProgress = () => {}, rename = fsp.rename, pause = 500, retry = 700, stall = 20e3, giveUp = 180e3 }) {
  const old = JSON.parse(await fsp.readFile(path.join(game, 'game.json'), 'utf8')).files, dir = path.join(home, m.version), part = dir + '.part', need = [];
  await fsp.mkdir(part, { recursive: true });
  const made = new Set(), folder = async (f) => { const d = path.dirname(f); if (!made.has(d)) { await fsp.mkdir(d, { recursive: true }); made.add(d); } };
  const names = Object.keys(m.files); let next = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (next < names.length) {
      const f = names[next++], [hash, size, at, len, gz] = m.files[f], to = path.join(part, f), from = path.join(game, f);
      if ((await fsp.stat(to).catch(() => null))?.size === size && sha(await fsp.readFile(to)) === hash) continue; // останало от прекъснато теглене
      await folder(to); await patient(() => fsp.rm(to, { force: true }), pause);
      if (old[f]?.[0] === hash && (await fsp.stat(from).catch(() => null))?.size === size) { await fsp.link(from, to).catch(() => patient(() => fsp.copyFile(from, to), pause)); continue; } // същият файл: втора връзка към него, без ново място на диска
      need.push({ f, to, hash, size, at, len, gz });
    }
  }));
  const jobs = pieces(need), total = jobs.reduce((n, p) => n + p.to - p.from, 0), ways = [].concat(fetch); let done = 0, at = 0, dead = null, moved = Date.now(); onProgress(0, total);
  /** Едно парче: прекъсне ли връзката, продължава от последния получен байт, всеки път по другия път (Chromium или Node). Отказва се само след GIVE_UP без нито един нов байт. */
  const grab = async (p) => {
    let all = [], got = 0, bad = 0; const len = p.to - p.from; if (!len) return p.files.map(() => Buffer.alloc(0));
    for (let n = 0; ; n++) {
      const stop = new AbortController(); let t = setTimeout(() => stop.abort(new Error('няма отговор')), stall);
      try {
        if (dead) throw dead;
        const r = await ways[n % ways.length](feed + m.pack, { headers: { Range: `bytes=${p.from + got}-${p.to - 1}` }, cache: 'no-store', signal: stop.signal });
        if (r.status !== 206) { r.body?.cancel().catch(() => {}); throw Object.assign(new Error('отговор ' + r.status), { gone: r.status === 404 }); }
        for await (const c of r.body) { clearTimeout(t); t = setTimeout(() => stop.abort(new Error('връзката замря')), stall); all.push(c); got += c.length; done += c.length; moved = Date.now(); onProgress(Math.min(done, total), total); if (got > len) break; }
        if (got < len) throw new Error('непълно парче');
        try {
          if (got > len) throw new Error('повредено парче'); const b = Buffer.concat(all);
          return p.files.map((x) => { const s = b.subarray(x.at - p.from, x.at - p.from + x.len), raw = x.gz ? gunzipSync(s, { maxOutputLength: x.size + 1 }) : s; if (sha(raw) !== x.hash) throw new Error('повреден файл: ' + x.f); return raw; });
        } catch (e) { done -= got; all = []; got = 0; if (++bad >= TRIES) throw Object.assign(new Error('повреден файл: ' + e.message), { final: true }); throw e; }
      } catch (e) {
        if (dead || e.final || e.gone || Date.now() - moved > giveUp) throw e;
        onProgress(Math.min(done, total), total, codeOf(e)); await wait(Math.min(8000, retry * (n + 1)));
      } finally { clearTimeout(t); }
    }
  };
  // Чакаме всички работници: иначе следващ опит би писал в същата папка едновременно с тях.
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    try { while (!dead && at < jobs.length) { const p = jobs[at++], raws = await grab(p); for (const [i, x] of p.files.entries()) await patient(() => fsp.writeFile(x.to, raws[i]), pause); } } catch (e) { dead ||= e; }
  }));
  if (dead) throw dead;
  // Последна сметка: липсва ли нещо (антивирусна, чужда програма), версията не е готова и опитът се повтаря.
  let look = 0; await Promise.all(Array.from({ length: 8 }, async () => { while (look < names.length) { const f = names[look++]; if ((await fsp.stat(path.join(part, f)).catch(() => null))?.size !== m.files[f][1]) throw Object.assign(new Error('липсва файл: ' + f), { code: 'EMISSING' }); } }));
  const card = JSON.stringify({ version: m.version, engine: m.engine, files: Object.fromEntries(names.map((f) => [f, m.files[f].slice(0, 2)])) });
  await patient(() => fsp.writeFile(path.join(part, 'game.json'), card), pause);
  await patient(() => fsp.rm(dir, { recursive: true, force: true }), pause);
  for (let n = 1; ; n++) try { await rename(part, dir); break; } catch (e) { // антивирусната може още да чете новите файлове: чакаме, после копираме; game.json е последен, без него папката не важи
    if (n < 30) { await wait(pause); continue; }
    console.warn('[обновяване] преместването не става, копирам:', e.message);
    await fsp.rm(dir, { recursive: true, force: true }); await fsp.cp(part, dir, { recursive: true, filter: (f) => f !== path.join(part, 'game.json') }); await fsp.writeFile(path.join(dir, 'game.json'), card);
    await fsp.rm(part, { recursive: true, force: true }).catch(() => {}); break;
  }
  const desk = (o) => JSON.stringify(Object.entries(o).filter(([f]) => f.startsWith('desktop/')).map(([f, r]) => [f, r[0]]).sort());
  return { dir, bytes: total, shell: desk(old) !== desk(m.files) };
}

/** Маха старите изтеглени версии; недовършената за новата версия остава. */
export async function tidy(home, keep, newer = () => false) { for (const n of await fsp.readdir(home).catch(() => [])) if (/^\d+\.\d+\.\d+(\.part)?$/.test(n) && !keep.includes(n) && !(n.endsWith('.part') && newer(n.slice(0, -5)))) await fsp.rm(path.join(home, n), { recursive: true, force: true }).catch(() => {}); }

/** Защо е спряло, с думи за играча. */
export function whyFailed(e) {
  const c = e?.code || e?.cause?.code || '';
  if (c === 'ENOSPC') return 'Няма достатъчно място на диска.';
  if (LOCKED.includes(c)) return 'Друга програма държи файловете, най-често антивирусната.';
  if (/повреден/.test(e?.message || '')) return 'Свалените файлове дойдоха повредени.';
  if (c === 'EMISSING') return 'Друга програма премахна част от файловете, най-често антивирусната.';
  return /^E[A-Z]+$/.test(c) && !/^E(CONN|TIMED|NOTFOUND|AI_|HOST|NET|PIPE)/.test(c) ? `Файловете не можаха да се запишат (${c}).` : 'Връзката с интернет прекъсна.';
}
