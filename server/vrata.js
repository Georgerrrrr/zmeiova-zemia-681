// Вратата за браузъри: истинският адрес на играча и кой го кани, подписани от услугата в Cloudflare (cloud/brauzar.js). docs/БРАУЗЪР.md
// Без подпис всички през нея изглеждат от един адрес, защото Cloudflare крие истинския при заявка от Worker.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const LATE = 10 * 60e3, IP = /^[0-9a-fA-F.:]{3,45}$/;
/** Тайният ключ: прави се веднъж в папката на записа и отива само при услугата. */
export function doorKey(dir) {
  const f = path.join(dir, 'vrata.key'); try { const k = fs.readFileSync(f, 'utf8').trim(); if (/^[0-9a-f]{64}$/.test(k)) return k; } catch { /* още няма */ }
  const k = crypto.randomBytes(32).toString('hex'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, k + '\n', { mode: 0o600 }); return k;
}
export const doorSig = (key, ip, at, by = '') => crypto.createHmac('sha256', Buffer.from(key, 'hex')).update(`681-vrata|${ip}|${at}|${by}`).digest('hex');
/** Заявка → {ip, by: името на канещия или ''}, ако подписът е верен; иначе null. Вярва се само на връзка от този компютър (тунела). */
export function readDoor(req, key, now = Date.now()) {
  if (!key || !/^(::ffff:)?127\.|^::1$/.test(req.socket.remoteAddress || '')) return null;
  const h = (k) => (typeof req.headers[k] === 'string' ? req.headers[k] : ''), ip = h('x-681-ip'), at = h('x-681-at'), sig = h('x-681-podpis'), b64 = h('x-681-kani');
  if (!IP.test(ip) || !/^\d{13}$/.test(at) || !/^[0-9a-f]{64}$/.test(sig) || b64.length > 200 || Math.abs(now - at) > LATE) return null;
  const by = Buffer.from(b64, 'base64url').toString('utf8'); if (!crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(doorSig(key, ip, at, by), 'hex'))) return null;
  return { ip, by };
}

/** Казва ключа на услугата, подписан с ключа на сървъра; повтаря, за да оцелее и нова услуга. → функция за спиране */
export function openDoor({ sign, key, where, every = 10 * 60e3, get = fetch, say = console.log }) {
  let last = ''; const note = (t) => { if (t !== last) say(last = t); };
  const post = async () => { try {
    const r = await get(where, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sign(key)), signal: AbortSignal.timeout(10e3) }), m = r.ok ? await r.json().catch(() => null) : null;
    if (m?.ok) note(m.on ? 'Влизането през браузъра е отворено.' : 'Влизането през браузъра е готово, но е изключено в услугата.');
  } catch { /* няма интернет: пак след малко */ } };
  post(); const t = setInterval(post, every); t.unref?.(); return () => clearInterval(t);
}
