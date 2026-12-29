// Става ли парола за нов акаунт. Старите акаунти влизат с досегашните си пароли.
export const PASS_MIN = 8;
const COMMON = ['password', 'passw0rd', 'qwertyui', 'qwerty', 'asdfghjk', 'iloveyou', 'football', 'dragon', 'letmein', 'welcome', 'admin', 'parola', 'парола', 'bulgaria', 'българия', 'levski', 'левски', 'cska', 'цска', 'obicham', 'обичам', 'zemia681', 'asparuh', 'аспарух', 'явертъ', 'zmei', 'змей'];
const ROWS = ['01234567890', 'abcdefghijklmnopqrstuvwxyz', 'абвгдежзийклмнопрстуфхцчшщъьюя', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'явертъуиоп', 'асдфгхйкл'];
/** → 'short' | 'easy' | null */
export function weakPass(pass, user = '') {
  if (pass.length < PASS_MIN) return 'short';
  const p = pass.normalize('NFC').toLowerCase(), u = user.normalize('NFC').trim().toLowerCase(), core = p.replace(/[\d\s!@#$%^&*().,_+=-]+/g, '');
  if (new Set(p).size < 4 || /^\d{8}$/.test(p)) return 'easy'; // aaaa1111, рождена дата
  if (ROWS.some((r) => { const b = [...r].reverse().join(''); return (r + r).includes(p) || (b + b).includes(p); })) return 'easy';
  if (/^(.{1,4})\1+$/.test(p)) return 'easy'; // abcabcabc
  if (COMMON.includes(core) || COMMON.includes(p) || (u && (core === u || p.replace(u, '').length < 4))) return 'easy'; // парола123, името и две цифри
  return null;
}
