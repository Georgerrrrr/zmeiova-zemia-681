// Собствена PostgreSQL в папката на записа: без инсталиране, само за този компютър. На нает сървър се ползва DATABASE_URL.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';

const win = process.platform === 'win32', PKG = `@embedded-postgres/${win ? 'windows' : process.platform}-${process.arch}`;
export function binDir() { try { return path.join(path.dirname(createRequire(import.meta.url).resolve(PKG)), '..', 'native', 'bin'); } catch { return null; } }

/** detached: Ctrl+C в прозореца не бива да спре базата, преди играта да е записала. */
const run = (bin, args, log) => new Promise((ok, no) => {
  const out = fs.openSync(log, 'a'), p = spawn(path.join(binDir(), bin + (win ? '.exe' : '')), args, { stdio: ['ignore', out, out], detached: true, windowsHide: true, env: { ...process.env, LC_ALL: 'C', PGCLIENTENCODING: 'UTF8' } });
  fs.closeSync(out); p.on('error', no); p.on('exit', (code) => ok(code));
});

/** → {url, started: пуснахме ли я ние, stop()} */
export async function startLocal(dir, port = 5681) {
  if (!binDir()) throw new Error(`Липсва ${PKG}. Пусни „npm ci“ в папка official.`);
  fs.mkdirSync(dir, { recursive: true });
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
