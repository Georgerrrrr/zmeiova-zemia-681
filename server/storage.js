// Запис върху диска: един JSON файл (атомарно: tmp + rename), с резервно копие; пароли със scrypt.
// Всичко е в един файл нарочно: предмет, преместен от раница в сандък, не може да се окаже и на двете места след срив.
import fs from 'node:fs';
import path from 'node:path';
import { scryptSync, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';

const KEYLEN = 32;

export function createStorage(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'world.json'), bak = file + '.bak', tmp = file + '.tmp', tmpA = file + '.tmpa';
  let gen = 0, writing = false, bakAt = 0, secret = null;

  /** Постоянната тайна на света, отделно от записа: така и старо копие на записа дава на героите същите номера. */
  const worldSecret = () => {
    if (secret) return secret;
    const f = path.join(dir, 'heroes.key'), get = () => { const s = fs.readFileSync(f, 'utf8').trim(); return /^[0-9a-f]{64}$/.test(s) ? s : null; };
    try { secret = get(); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (!secret) {
      const s = randomBytes(32).toString('hex'), t = f + '.tmp', fd = fs.openSync(t, 'w', 0o600);
      try { fs.writeSync(fd, s); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      fs.renameSync(t, f); secret = s;
    }
    return secret;
  };

  const backup = () => { // копие веднъж на 10 минути: старо, но сигурно цяло
    if (Date.now() - bakAt < 600e3 || !fs.existsSync(file)) return;
    bakAt = Date.now();
    try { fs.copyFileSync(file, bak + '.tmp'); fs.renameSync(bak + '.tmp', bak); } catch (e) { console.error('Резервното копие не успя:', e.message); }
  };
  const read = (f) => {
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (!d || typeof d !== 'object') throw new Error('празен запис');
    return d;
  };

  return {
    file,
    /** Номер на герой от стар запис: винаги един и същ за същия герой в същия свят. */
    heroUid: (c) => createHmac('sha256', worldSecret()).update(`${c.id}|${c.created}`).digest('hex').slice(0, 32),
    load() {
      if (!fs.existsSync(file) && !fs.existsSync(bak)) return null;
      try {
        const d = read(file), old = `${file}.v1`;
        if ((d.version || 1) < 2 && d.chars && !fs.existsSync(old)) fs.copyFileSync(file, old); // преди да се премине към новия вид: записът остава и както си беше
        return d;
      } catch (e) {
        console.error('Записът е повреден или липсва:', e.message);
        if (fs.existsSync(file)) fs.renameSync(file, `${file}.broken-${Date.now()}`);
        if (!fs.existsSync(bak)) throw new Error(`Записът в ${dir} е повреден и няма резервно копие. Повреденият файл е запазен до него.`);
        console.error('Зареждам резервното копие.');
        return read(bak);
      }
    },
    save(data) {
      gen++; // обезсилва започнат асинхронен запис с по-стари данни
      const s = JSON.stringify(data);
      const fd = fs.openSync(tmp, 'w', 0o600);
      try { fs.writeSync(fd, s); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      backup();
      fs.renameSync(tmp, file);
    },
    /** Същото, но без да спира играта, докато дискът пише. */
    async saveAsync(data) {
      if (writing) return;
      writing = true;
      const g = ++gen;
      try {
        const s = JSON.stringify(data);
        const fh = await fs.promises.open(tmpA, 'w', 0o600);
        try { await fh.writeFile(s); await fh.sync(); } finally { await fh.close(); }
        if (g === gen) { backup(); fs.renameSync(tmpA, file); }
      } finally { writing = false; }
    },
    hash(pass) {
      const salt = randomBytes(16);
      return `scrypt$${salt.toString('hex')}$${scryptSync(pass, salt, KEYLEN).toString('hex')}`;
    },
    verify(pass, str) {
      const [k, salt, h] = String(str).split('$');
      if (k !== 'scrypt' || !salt || !h) return false;
      const want = Buffer.from(h, 'hex');
      return want.length === KEYLEN && timingSafeEqual(want, scryptSync(pass, Buffer.from(salt, 'hex'), KEYLEN));
    },
  };
}
