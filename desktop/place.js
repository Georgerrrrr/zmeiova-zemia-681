// Къде стои играта на Windows: преместване от началния екран и мястото на изтеглените версии. Записите и героите не се пипат, те са в <данни>.
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
/** latest.yml → {file, sha512, size}; идва от мрежата, затова името се проверява. */
export function setupOf(yml) {
  const file = /^\s*-?\s*url:\s*(\S+)\s*$/m.exec(yml)?.[1], sha512 = /^\s+sha512:\s*(\S+)\s*$/m.exec(yml)?.[1], size = Number(/^\s+size:\s*(\d+)\s*$/m.exec(yml)?.[1]);
  if (!/^Zemia-na-zmeiove-[\d.]+-instalator\.exe$/.test(file || '') || !/^[A-Za-z0-9+/]{86}==$/.test(sha512 || '') || !size) throw new Error('Списъкът на новата версия е повреден.');
  return { file, sha512, size };
}
/** Избраната папка → мястото на играта: винаги собствена подпапка, защото премахването трие цялата. */
export function targetIn(pick, installed) {
  const leaf = path.basename(installed), to = path.basename(pick).toLowerCase() === leaf.toLowerCase() ? pick : path.join(pick, leaf);
  if (same(to, installed)) throw new Error('Играта вече е в тази папка.');
  if (path.resolve(to).toLowerCase().startsWith(path.resolve(installed).toLowerCase() + path.sep)) throw new Error('Избери папка извън сегашната папка на играта.');
  if (fs.existsSync(to) && fs.readdirSync(to).length) throw new Error(`Папката ${to} вече съществува и не е празна. Избери друга.`);
  return to;
}
/** Стига ли мястото и може ли да се пише там. */
export function checkPlace(to, need) {
  let up = to; while (!fs.existsSync(up)) { const p = path.dirname(up); if (p === up) throw new Error('Този диск го няма.'); up = p; }
  const { bavail, bsize } = fs.statfsSync(up), mb = (n) => Math.round(n / 1048576); if (bavail * bsize < need) throw new Error(`На този диск няма достатъчно място: нужни са ${mb(need)} MB, а свободни са ${mb(bavail * bsize)} MB.`);
  const t = path.join(up, `.proba-${process.pid}`); try { fs.writeFileSync(t, ''); fs.rmSync(t); } catch { throw new Error('Windows не дава да се пише в тази папка. Избери друга.'); }
}
/** Сваля инсталатора и го проверява. Вече сваленият цял файл се ползва пак. */
export async function getSetup({ feed, dir, fetch, onProgress = () => {} }) {
  const get = async (f) => { const r = await fetch(feed + f, { cache: 'no-store' }); if (!r.ok) throw new Error(`отговор ${r.status}`); return r; };
  const s = setupOf(await (await get('latest.yml')).text()), out = path.join(dir, s.file), sum = async (f) => { const h = createHash('sha512'); for await (const b of fs.createReadStream(f)) h.update(b); return h.digest('base64'); };
  if (fs.statSync(out, { throwIfNoEntry: false })?.size === s.size && await sum(out) === s.sha512) return out;
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const part = out + '.part', fh = await fs.promises.open(part, 'w'); let got = 0, last = -1;
  try { for await (const b of (await get(s.file)).body) { await fh.writeFile(b); got += b.length; const p = Math.floor(got / s.size * 100); if (p !== last) onProgress(last = p); } } finally { await fh.close(); }
  if (got !== s.size || await sum(part) !== s.sha512) { fs.rmSync(part, { force: true }); throw new Error('Свалените файлове дойдоха повредени. Опитай пак.'); }
  fs.renameSync(part, out); return out;
}
/** Пуска инсталатора към новото място. /D трябва да е последен и без кавички, затова редът се подава дословно, а пътят до самия файл сам си слага кавичките. */
export const runSetup = (setup, to) => new Promise((ok, no) => {
  const p = spawn(setup, ['--updated', '--force-run', `/D=${to}`], { argv0: `"${setup}"`, windowsVerbatimArguments: true, detached: true, stdio: 'ignore' });
  p.once('error', no); p.once('spawn', () => { p.unref(); ok(p); });
});
/** Играта е на друг диск → и изтеглените версии (<данни>/igra) отиват до нея, а на старото място остава връзка. Върне ли се на диска на данните, връзката си отива.
 *  Вика се само когато работим от инсталираната версия, не от изтеглена. → true, ако нещо е сменено */
export function settleHome({ home, installed, link = 'junction' }) {
  const far = path.parse(path.resolve(installed)).root.toLowerCase() !== path.parse(path.resolve(home)).root.toLowerCase(), want = path.resolve(installed) + '-igra';
  return moveHome(home, far ? want : null, link);
}
export function moveHome(home, want, link = 'junction') {
  const st = fs.lstatSync(home, { throwIfNoEntry: false }), linked = st?.isSymbolicLink();
  if (linked ? want && same(fs.readlinkSync(home), want) && fs.existsSync(want) : !want) return false;
  if (want) fs.mkdirSync(want, { recursive: true });
  const notes = {}; for (const f of ['current.json', 'bad.json']) try { notes[f] = fs.readFileSync(path.join(home, f)); } catch { /* няма такава */ }
  if (linked) fs.unlinkSync(home); else fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); // само изтеглени версии: теглят се пак
  if (want) fs.symlinkSync(want, home, link); else fs.mkdirSync(home, { recursive: true });
  for (const [f, b] of Object.entries(notes)) fs.writeFileSync(path.join(home, f), b);
  return true;
}
