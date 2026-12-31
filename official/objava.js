// Обявява къде е официалният свят: линкът се сменя при всяко пускане, а приложенията го питат от една постоянна страница.
// Съобщението е подписано с ключ, който остава само в папката на записа. Публичната му част („кодът“) е в cloud/priyateli.toml.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const WHERE = 'https://priyateli-681.zmeiova-zemia.workers.dev/official';
const BEAT_MS = 45e3, MISS = 3; // мъртъв линк се сменя след около две минути

/** Ключът на този сървър: прави се веднъж. → {key, code} */
export function serverKey(dir) {
  const f = path.join(dir, 'klyuch.pem'); let key;
  if (fs.existsSync(f)) key = crypto.createPrivateKey(fs.readFileSync(f)); else {
    key = crypto.generateKeyPairSync('ed25519').privateKey; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, key.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
  }
  const code = Buffer.from(crypto.createPublicKey(key).export({ format: 'jwk' }).x, 'base64url').toString('hex');
  fs.writeFileSync(path.join(dir, 'kod-na-sarvara.txt'), code + '\n'); return { key, code };
}
/** url: линкът или null при спиране. */
export function signed(key, url, at = Date.now()) {
  return { url, at, sig: crypto.sign(null, Buffer.from(`681-official|${url || '-'}|${at}`), key).toString('hex') };
}
/** Ключът на вратата за браузъри (server/vrata.js), подписан от този сървър. */
export const signedDoor = (key, door, at = Date.now()) => ({ door, at, sig: crypto.sign(null, Buffer.from(`681-vrata|${door}|${at}`), key).toString('hex') });

/** set(url) при нов линк, stop() при спиране. onDead се вика, когато линкът вече не отговаря, а интернет има. */
export function createAnnouncer({ dir, where = WHERE, beat = BEAT_MS, onDead = () => {}, say = console.log, fetch: get = fetch }) {
  const { key, code } = serverKey(dir); let url = null, miss = 0, last = '';
  const note = (t) => { if (t !== last) say(last = t); };
  async function post(u) {
    try {
      const r = await get(where, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(signed(key, u)), signal: AbortSignal.timeout(10e3) });
      const yes = r.ok && (await r.json().catch(() => null))?.ok === true; // старата услуга отговаря с обикновен текст
      if (yes) { if (u) note('Официалният свят е обявен: бутонът в играта води тук.'); return true; }
      note(r.status === 403 || r.ok ? `Този сървър още не е вписан като официален. Прати на Claude този код (не е таен): ${code}` : `Обявяването не стана (${r.status}). Опитвам пак след малко.`); return true;
    } catch { note('Няма връзка за обявяване. Опитвам пак след малко.'); return false; }
  }
  async function tick() {
    if (!url) return; const u = url; if (!(await post(u))) { miss = 0; return; } // без интернет линкът не е виновен
    const alive = await get(u + '/world', { signal: AbortSignal.timeout(10e3) }).then((r) => r.ok, () => false); if (u !== url) return;
    miss = alive ? 0 : miss + 1; if (miss >= MISS) { miss = 0; url = null; say('Линкът спря да отговаря. Правя нов.'); await post(null); onDead(); }
  }
  const t = setInterval(tick, beat); t.unref?.();
  return { code, tick, set(u) { url = u; miss = 0; return u ? post(u) : undefined; }, async stop() { clearInterval(t); if (url) { url = null; await post(null); } } };
}
