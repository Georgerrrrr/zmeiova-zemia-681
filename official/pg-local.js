// Собствена PostgreSQL в папката на записа: без инсталиране, само за този компютър. На нает сървър се ползва DATABASE_URL.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createHash, randomBytes } from 'node:crypto';

const win = process.platform === 'win32', PKG = `@embedded-postgres/${win ? 'windows' : process.platform}-${process.arch}`;
export function binDir() { try { return path.join(path.dirname(createRequire(import.meta.url).resolve(PKG)), '..', 'native', 'bin'); } catch { return null; } }

// PostgreSQL под Windows не тръгва от папка с кирилица и не пише в такава: тогава и програмата, и данните стоят в C:\ProgramData\Zemia681.
const plain = (p) => !win || /^[\x20-\x7e]+$/.test(p), SAFE = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Zemia681'); let bins = null;
/** Файл по файл: fs.cpSync на Node 22 под Windows спира цялата програма без съобщение при път с кирилица. */
function copy(from, to) { fs.mkdirSync(to, { recursive: true }); for (const e of fs.readdirSync(from, { withFileTypes: true })) (e.isDirectory() ? copy : fs.copyFileSync)(path.join(from, e.name), path.join(to, e.name)); }
function safeBins() {
  const from = path.join(binDir(), '..'); if (plain(from)) return binDir();
  const v = JSON.parse(fs.readFileSync(path.join(from, '..', 'package.json'), 'utf8')).version, to = path.join(SAFE, 'postgres-' + v);
  if (!fs.existsSync(to)) { const tmp = `${to}.${process.pid}`; copy(from, tmp); fs.renameSync(tmp, to); }
  return path.join(to, 'bin');
}
/** Къде е базата на този запис. Файлът db.path пътува с папката: преместена или преименувана, тя пак намира своя свят. */
export function homeOf(dir) {
  const mark = path.join(dir, 'db.path'); if (fs.existsSync(mark)) return fs.readFileSync(mark, 'utf8').trim();
  if (plain(dir) || fs.existsSync(path.join(dir, 'pg', 'PG_VERSION'))) return dir;
  const to = path.join(SAFE, createHash('sha256').update(dir).digest('hex').slice(0, 12)); fs.writeFileSync(mark, to); return to;
}

/** Базата не бива да спира от Ctrl+C в прозореца, преди играта да е записала. Под Windows тя получава своя невидима конзола (CREATE_NO_WINDOW):
 *  с detached Windows отваряше втори черен прозорец на postgres.exe и който го затвореше, спираше базата. Затова и изходът е през тръби: наследен файл пречи на CREATE_NO_WINDOW. */
const run = (bin, args, log) => new Promise((ok, no) => {
  const p = spawn(path.join(bins || binDir(), bin + (win ? '.exe' : '')), args, { stdio: ['ignore', 'pipe', 'pipe'], detached: !win, windowsHide: true, env: { ...process.env, LC_ALL: 'C', PGCLIENTENCODING: 'UTF8' } });
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { try { fs.appendFileSync(log, d); } catch { /* пълен диск */ } });
  p.on('error', no); p.on('exit', (code) => setTimeout(() => { p.stdout.destroy(); p.stderr.destroy(); ok(code); }, 50)); // postgres.exe държи тръбата отворена, затова не се чака „close“
});

/** → {url, started: пуснахме ли я ние, stop()} */
export async function startLocal(dir, port = 5681) {
  if (!binDir()) throw new Error(`Липсва ${PKG}. Пусни „npm ci“ в папка official.`);
  fs.mkdirSync(dir, { recursive: true }); dir = homeOf(dir); fs.mkdirSync(dir, { recursive: true }); bins = safeBins();
  const data = path.join(dir, 'pg'), keyFile = path.join(dir, 'db.key'), log = path.join(dir, 'db.log'), fail = (s) => { throw new Error(`${s} Подробности: ${log}`); };
  if (!fs.existsSync(path.join(data, 'PG_VERSION'))) {
    const tmp = data + '.new'; fs.rmSync(tmp, { recursive: true, force: true }); // недовършена първа подготовка
    fs.writeFileSync(keyFile, randomBytes(24).toString('hex'), { mode: 0o600 });
    if (await run('initdb', ['-D', tmp, '-U', 'zmei', '-E', 'UTF8', '--locale=C', '-A', 'scram-sha-256', `--pwfile=${keyFile}`], log)) fail('Базата не можа да се създаде.');
    fs.renameSync(tmp, data);
  }
  const url = `postgresql://zmei:${fs.readFileSync(keyFile, 'utf8').trim()}@127.0.0.1:${port}/postgres`; let started = false, busy = null, off = false;
  /** Убита насила под Windows, базата оставя свои деца: държат порта, но не отговарят, и новата не тръгва. Махат се само децата на умрелия процес от postmaster.pid. */
  const sweep = async () => {
    if (!win) return; let pid = 0; try { pid = parseInt(fs.readFileSync(path.join(data, 'postmaster.pid'), 'utf8'), 10); } catch { return; } if (!(pid > 0)) return;
    await new Promise((ok) => { const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `if (-not (Get-Process -Id ${pid} -ErrorAction Ignore)) { Get-CimInstance Win32_Process -Filter "Name='postgres.exe' AND ParentProcessId=${pid}" | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction Ignore } }`], { stdio: 'ignore', windowsHide: true, timeout: 20000 }); p.on('error', ok); p.on('exit', ok); });
  };
  const up = async () => {
    if (!(await run('pg_ctl', ['status', '-D', data], log))) return false; // работи; ако е останала от затворен прозорец, се ползва тя
    await sweep();
    const opt = `-p ${port} -c listen_addresses=127.0.0.1${win ? '' : ' -c unix_socket_directories='}`;
    if (await run('pg_ctl', ['start', '-w', '-t', '60', '-D', data, '-l', path.join(dir, 'postgres.log'), '-o', opt], log)) fail(`Базата не тръгна (порт ${port}).`);
    return true;
  };
  started = await up();
  /** Пуска базата пак, ако е спряла. → дали е трябвало */
  const ensure = () => (off ? Promise.resolve(false) : busy ||= up().finally(() => { busy = null; }));
  /** Отговаря ли наистина: отворен порт не стига. Пращаме въпроса на PostgreSQL за SSL и чакаме един знак. */
  const alive = () => new Promise((ok) => { const c = net.connect(port, '127.0.0.1', () => c.write(Buffer.from('0000000804d2162f', 'hex'))), end = (v) => { c.destroy(); ok(v); }; c.on('data', () => end(true)); c.on('error', () => end(false)); c.on('close', () => ok(false)); c.setTimeout(5000, () => end(false)); });
  return { url, started, alive, ensure, stop: async () => { off = true; await busy?.catch(() => {}); return run('pg_ctl', ['stop', '-w', '-m', 'fast', '-D', data], log); } };
}
