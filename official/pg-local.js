// Собствена PostgreSQL в папката на записа: без инсталиране, само за този компютър. На нает сървър се ползва DATABASE_URL.
import fs from 'node:fs';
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

/** detached: Ctrl+C в прозореца не бива да спре базата, преди играта да е записала. */
const run = (bin, args, log) => new Promise((ok, no) => {
  const out = fs.openSync(log, 'a'), p = spawn(path.join(bins || binDir(), bin + (win ? '.exe' : '')), args, { stdio: ['ignore', out, out], detached: true, windowsHide: true, env: { ...process.env, LC_ALL: 'C', PGCLIENTENCODING: 'UTF8' } });
  fs.closeSync(out); p.on('error', no); p.on('exit', (code) => ok(code));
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
  const url = `postgresql://zmei:${fs.readFileSync(keyFile, 'utf8').trim()}@127.0.0.1:${port}/postgres`; let started = false;
  if (await run('pg_ctl', ['status', '-D', data], log)) { // не работи; ако е останала от затворен прозорец, се ползва тя
    const opt = `-p ${port} -c listen_addresses=127.0.0.1${win ? '' : ' -c unix_socket_directories='}`;
    if (await run('pg_ctl', ['start', '-w', '-t', '60', '-D', data, '-l', path.join(dir, 'postgres.log'), '-o', opt], log)) fail(`Базата не тръгна (порт ${port}).`);
    started = true;
  }
  return { url, started, stop: () => run('pg_ctl', ['stop', '-w', '-m', 'fast', '-D', data], log) };
}
