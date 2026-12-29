// Акаунтът в приложението: влиза се веднъж, преди избора „сам, сървър или при приятел“. Пази се в <данни>/accounts.json, без самата парола.
// Всеки свят получава свой ключ, извлечен от паролата: чужд домакин не вижда нито паролата, нито ключа за друг свят.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { weakPass } from '../shared/parola.js';

const USER_RE = /^[\p{Script=Latin}\p{Script=Cyrillic}0-9_-]{3,20}$/u, HEX = /^[0-9a-f]{64}$/, mac = (k, t) => createHmac('sha256', k).update(t).digest('hex');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const master = (pass, key) => scryptSync(pass.normalize('NFC'), 'zemia681:' + key, 32);
/** Проверка на парола от записа на света (server/storage.js: scrypt$сол$отпечатък). */
const fits = (pass, str) => { const [k, salt, h] = String(str).split('$'); return k === 'scrypt' && /^[0-9a-f]+$/.test(salt || '') && HEX.test(h || '') && same(scryptSync(pass, Buffer.from(salt, 'hex'), 32).toString('hex'), h); };

export function createAccounts({ dir, saves, safeStorage, prefs, write }) {
  const file = path.join(dir, 'accounts.json'), bak = file + '.bak'; let list = [], now = null; // now: {key, user, own, master}
  const read = (f) => { const d = JSON.parse(fs.readFileSync(f, 'utf8')); if (!Array.isArray(d?.accounts)) throw new Error('непознат вид'); return d.accounts.filter((a) => a && typeof a.key === 'string' && typeof a.user === 'string' && typeof a.check === 'string' && typeof a.salt === 'string'); };
  for (const f of [file, bak]) if (!list.length && fs.existsSync(f)) try { list = read(f); } catch (e) { console.error('[акаунти]', f, e.message); try { fs.copyFileSync(f, `${f}.broken-${Date.now()}`); } catch { /* само за спомен */ } }
  const save = () => {
    fs.mkdirSync(dir, { recursive: true }); try { read(file); fs.copyFileSync(file, bak); } catch { /* още няма цял файл */ }
    const tmp = file + '.tmp', fd = fs.openSync(tmp, 'w', 0o600); try { fs.writeFileSync(fd, JSON.stringify({ v: 1, accounts: list })); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } fs.renameSync(tmp, file);
  };
  /** Записът на своя свят: акаунтите и героите в него. */
  const home = () => { for (const f of ['world.json', 'world.json.bak']) try { const d = JSON.parse(fs.readFileSync(path.join(saves, f), 'utf8')); return { accounts: d.accounts || [], chars: d.chars || [] }; } catch { /* няма или е повреден */ } return { accounts: [], chars: [] }; };
  const safe = () => { try { return safeStorage.isEncryptionAvailable() && !(process.platform === 'linux' && ['basic_text', 'unknown'].includes(safeStorage.getSelectedStorageBackend())); } catch { return false; } };
  const remember = (on) => { let s; if (on && safe()) try { s = safeStorage.encryptString(JSON.stringify({ key: now.key, master: now.master.toString('hex') })).toString('base64'); } catch { /* ще пита пак */ } write({ session: s, lastUser: now.user }); };
  const enter = (a, m, keep) => { now = { key: a.key, user: a.user, own: !!a.own, master: m }; remember(keep); return { user: a.user }; };
  const add = (key, user, m, own) => { const salt = randomBytes(16).toString('hex'), a = { key, user, salt, check: mac(salt, m), ...(own ? { own: true } : {}), created: Date.now() }; list.push(a); save(); return a; };
  return {
    file, home, current: () => now && { key: now.key, user: now.user }, canRemember: safe,
    find: (key) => list.find((a) => a.key === key), save,
    /** Запомненият вход от миналия път. */
    resume() { const s = prefs().session; if (!s || !safe()) return; try { const d = JSON.parse(safeStorage.decryptString(Buffer.from(s, 'base64'))), a = list.find((x) => x.key === d.key), m = Buffer.from(String(d.master), 'hex'); if (a && same(mac(a.salt, m), a.check)) now = { key: a.key, user: a.user, own: !!a.own, master: m }; } catch (e) { console.error('[акаунти]', e.message); } },
    login({ mode, user, pass, keep } = {}) {
      if (typeof user !== 'string' || typeof pass !== 'string') throw new Error('Въведи име и парола.');
      user = user.trim().normalize('NFC'); const key = user.toLowerCase();
      if (!USER_RE.test(user)) throw new Error('Името е от 3 до 20 букви, цифри, _ или -.');
      if (pass.length < 4 || pass.length > 100) throw new Error('Паролата е от 4 до 100 знака.');
      const a = list.find((x) => x.key === key), old = a ? null : home().accounts.find((x) => x.key === key);
      if (mode === 'register') {
        if (a || old) throw new Error('Вече има акаунт с това име на този компютър. Ако е твоят, избери „Вход“.');
        const weak = weakPass(pass, user); if (weak) throw new Error(weak === 'short' ? 'Паролата трябва да е поне 8 знака.' : 'Тази парола се отгатва лесно. Избери друга, например три случайни думи.');
        const m = master(pass, key); return enter(add(key, user, m, false), m, keep);
      }
      if (a) { const m = master(pass, key); if (!same(mac(a.salt, m), a.check)) throw new Error('Грешна парола.'); return enter(a, m, keep); }
      if (!old) throw new Error('На този компютър няма акаунт с това име. Ако досега си играл само при приятели, избери „Нов акаунт“ и напиши същото име.');
      if (!fits(pass, old.pass)) throw new Error('Грешна парола.');
      const m = master(pass, key); return enter(add(key, old.user, m, true), m, keep); // досегашният акаунт от твоя свят
    },
    logout() { now = null; write({ session: undefined }); },
    /** Какво получава страницата на даден свят. own: домакинът сме ние и паролата вече е проверена срещу записа на този свят. */
    /** Ключ за списъка с приятели: и той не издава паролата, нито ключа за някой свят. */
    forFriends: () => now && { user: now.user, key: mac(now.master, 'priyateli') },
    forWorld: (id, mine) => (now && /^[0-9a-f]{32}$/.test(id) ? { user: now.user, key: mac(now.master, 'world:' + id), ...(mine && now.own ? { own: true } : {}) } : null),
  };
}
/** Изпълнява се в страницата на играта. */
export const giveAccount = (a) => `window.__account=JSON.parse(${JSON.stringify(JSON.stringify(a))});window.dispatchEvent(new Event('appaccount'));0`;
