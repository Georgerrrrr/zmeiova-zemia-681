// Адреси и портове: чисти функции без Electron, за да се проверяват отделно.
import net from 'node:net';
import os from 'node:os';

export const DEFAULT_PORT = 8080;

/** „192.168.1.5", „host:9000", „https://…" → origin за зареждане; хвърля Error с текст за играча. */
export function serverOrigin(input) {
  let s = String(input || '').trim().replace(/^ws(s?):\/\//i, 'http$1://');
  s = /(?:https?:\/\/)?([\w-]+\.trycloudflare\.com)/i.exec(s)?.[1].replace(/^/, 'https://') || s; // поставено е цяло съобщение или линкът е без https
  if (!s) throw new Error('Постави линка от приятеля си.');
  let u;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `http://${s}`); } catch { throw new Error('Този адрес не изглежда верен. Пример: 192.168.1.20:8080'); }
  if (!/^https?:$/.test(u.protocol) || !u.hostname || u.username || u.password) throw new Error('Този адрес не изглежда верен. Пример: 192.168.1.20:8080');
  // Изрично написан :80 изчезва от URL, затова се гледа и самият текст.
  const explicit = u.port || /^[^/]*:80(\/|$)/.test(s.replace(/^https?:\/\//i, ''));
  if (u.protocol === 'http:' && !explicit) u.port = String(DEFAULT_PORT);
  return u.origin;
}

/** Покана с едно натискане: zemia681://join/<линк>. Идва отвън (браузър), затова се приемат само адреси на trycloudflare.com. → https адрес или null */
export const INVITE = 'zemia681';
export function inviteFrom(argv) {
  for (const a of argv || []) { const m = /^zemia681:\/\/join\/([a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9-]+)*\.trycloudflare\.com)\/?$/i.exec(String(a).slice(0, 300)); if (m) return 'https://' + m[1].toLowerCase(); }
  return null;
}

/** Защо няма отговор: по вида на адреса се вижда какво е объркано. */
export function noAnswer(origin, official = false) {
  if (official) return 'Официалният свят в момента не отговаря. Сървърът сам си прави нов линк: опитай пак след две-три минути.';
  const h = new URL(origin).hostname.replace(/^\[|\]$/g, '');
  if (/^(127\.|0\.0\.0\.0$|localhost$|::1$)/.test(h)) return `${h} е адрес на твоя собствен компютър, не на приятеля ти. Кажи му да натисне „Копирай линка“ и да ти прати линка, който завършва на trycloudflare.com.`;
  if (/\.trycloudflare\.com$/i.test(h)) return 'Линкът не отговаря. Линкът е нов при всяко пускане на света: поискай от приятеля си последния и провери дали играта при него е отворена.';
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return `${h} работи само ако сте в една и съща къща и приятелят ти е включил „Приятели в същата мрежа“ в Настройки. Ако сте на различен интернет, поискай линка, който завършва на trycloudflare.com.`;
  return 'Няма отговор от този адрес. Провери дали светът на приятеля ти работи и дали адресът е верен.';
}

/** Адресите на този компютър, най-полезните първи. */
export function lanAddresses(ifaces = os.networkInterfaces()) {
  const out = [];
  for (const [name, list] of Object.entries(ifaces)) for (const a of list || []) {
    if (a.internal || (a.family !== 'IPv4' && a.family !== 4) || a.address.startsWith('169.254.')) continue;
    const [p, q] = a.address.split('.').map(Number);
    const vpn = (p === 100 && q >= 64 && q < 128) || /tailscale|zerotier|radmin|hamachi|wireguard|^wg/i.test(name);
    const virtual = /docker|veth|vethernet|virtualbox|vmware|vmnet|^br-|wsl/i.test(name);
    out.push({ address: a.address, kind: vpn ? 'vpn' : virtual ? 'virtual' : 'lan' });
  }
  const rank = { lan: 0, vpn: 1, virtual: 2 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind]);
}

const canListen = (port, host) => new Promise((ok) => {
  const s = net.createServer();
  s.once('error', () => ok(false));
  s.listen({ port, host, exclusive: true }, () => s.close(() => ok(true)));
});
/** Първият свободен порт от preferred нагоре (браузърните настройки са по порт, затова го пазим постоянен). */
export async function freePort(preferred = DEFAULT_PORT, tries = 20, lan = false) { // lan: и за другите компютри; без него не се пипа мрежата, за да не пита Windows за разрешение
  for (let p = preferred; p < preferred + tries && p < 65536; p++) if (await canListen(p, '127.0.0.1') && (!lan || await canListen(p, '0.0.0.0'))) return p;
  throw new Error(`Няма свободен порт между ${preferred} и ${preferred + tries - 1}. Затвори другия сървър и опитай пак.`);
}

/** Същото, но никога не се отказва: ако целият обхват е зает, 0 = който даде системата. */
export const pickPort = (preferred, lan = false) => freePort(preferred, 20, lan).catch(() => 0);

/** Кодът от покана за приятел: zemia681://friend/<код> от браузъра или самият линк, поставен в полето. Иначе ''. */
export function friendFrom(argv) {
  for (const a of argv || []) { const m = /^(?:zemia681:\/\/friend|https:\/\/priyateli-681\.zmeiova-zemia\.workers\.dev\/p)\/([a-z2-7]{20})\/?$/.exec(String(a).trim()); if (m) return m[1]; }
  return '';
}
