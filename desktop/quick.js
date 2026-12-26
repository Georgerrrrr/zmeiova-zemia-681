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

/** game: папката на сегашната игра; home: <данни>/igra. Връща {dir, shell}: shell значи, че се е сменил и самият лаунчер. */
export async function quickUpdate({ manifest: m, feed, game, home, fetch, onProgress = () => {} }) {
  const old = JSON.parse(await fsp.readFile(path.join(game, 'game.json'), 'utf8')).files, dir = path.join(home, m.version), part = dir + '.part', need = [];
  await fsp.mkdir(part, { recursive: true });
  const made = new Set(), folder = async (f) => { const d = path.dirname(f); if (!made.has(d)) { await fsp.mkdir(d, { recursive: true }); made.add(d); } };
  const names = Object.keys(m.files); let next = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (next < names.length) {
      const f = names[next++], [hash, size, at, len, gz] = m.files[f], to = path.join(part, f), from = path.join(game, f);
      if ((await fsp.stat(to).catch(() => null))?.size === size && sha(await fsp.readFile(to)) === hash) continue; // останало от прекъснато теглене
      await folder(to); await fsp.rm(to, { force: true });
      if (old[f]?.[0] === hash && (await fsp.stat(from).catch(() => null))?.size === size) { await fsp.link(from, to).catch(() => fsp.copyFile(from, to)); continue; } // същият файл: втора връзка към него, без ново място на диска
      need.push({ f, to, hash, size, at, len, gz });
    }
  }));
  const jobs = pieces(need), total = jobs.reduce((n, p) => n + p.to - p.from, 0); let done = 0, at = 0, dead = null; onProgress(0, total);
  const grab = async (p) => {
    for (let n = 1; ; n++) {
      let got = 0;
      try {
        if (p.to === p.from) return Buffer.alloc(0);
        const r = await fetch(feed + m.pack, { headers: { Range: `bytes=${p.from}-${p.to - 1}` }, cache: 'no-store', signal: AbortSignal.timeout(300e3) });
        if (r.status !== 206) { await r.body?.cancel().catch(() => {}); throw new Error('отговор ' + r.status); }
        const all = []; for await (const c of r.body) { all.push(c); got += c.length; done += c.length; onProgress(Math.min(done, total), total); if (got > p.to - p.from) break; }
        if (got !== p.to - p.from) throw new Error('непълно парче');
        const b = Buffer.concat(all);
        return p.files.map((x) => { const s = b.subarray(x.at - p.from, x.at - p.from + x.len), raw = x.gz ? gunzipSync(s, { maxOutputLength: x.size + 1 }) : s; if (sha(raw) !== x.hash) throw new Error('повреден файл: ' + x.f); return raw; });
      } catch (e) { done -= got; if (dead || n >= TRIES) throw e; await wait(800 * n); }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    try { while (!dead && at < jobs.length) { const p = jobs[at++], raws = await grab(p); for (const [i, x] of p.files.entries()) await fsp.writeFile(x.to, raws[i] || Buffer.alloc(0)); } } catch (e) { dead = e; throw e; }
  }));
  await fsp.writeFile(path.join(part, 'game.json'), JSON.stringify({ version: m.version, engine: m.engine, files: Object.fromEntries(names.map((f) => [f, m.files[f].slice(0, 2)])) }));
  await fsp.rm(dir, { recursive: true, force: true });
  for (let n = 1; ; n++) try { await fsp.rename(part, dir); break; } catch (e) { if (n >= 10) throw e; await wait(500); } // антивирусната може още да чете новите файлове
  const desk = (o) => JSON.stringify(Object.entries(o).filter(([f]) => f.startsWith('desktop/')).map(([f, r]) => [f, r[0]]).sort());
  return { dir, bytes: total, shell: desk(old) !== desk(m.files) };
}

/** Маха старите изтеглени версии; недовършената за новата версия остава. */
export async function tidy(home, keep) { for (const n of await fsp.readdir(home).catch(() => [])) if (/^\d+\.\d+\.\d+(\.part)?$/.test(n) && !keep.includes(n)) await fsp.rm(path.join(home, n), { recursive: true, force: true }).catch(() => {}); }
