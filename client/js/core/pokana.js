// Играта, отворена от покана в браузър (docs/БРАУЗЪР.md): адресът е /igra/?p=<код>, вратата е услугата за приятели.
// Акаунтът е същият като в приложението: до сървъра стига само ключът, изведен от паролата тук.
import { webKeys } from './accountkey.js';
const at = globalThis.location, IN = 'z681.pokana', RE = /^[a-z2-7]{20}$/;
export const WEB = !!at?.pathname?.startsWith('/igra/');
let code = '', me = null;
if (WEB) try { const c = new URLSearchParams(at.search).get('p') || ''; if (RE.test(c)) sessionStorage.setItem(IN, c); code = sessionStorage.getItem(IN) || ''; if (at.search) history.replaceState(history.state, '', at.pathname); } catch { /* без памет поканата важи до презареждане */ }
if (!RE.test(code)) code = '';
/** Кой кани: → {name} или null. Пита се веднъж. */
let who = null;
export const inviter = () => (who ||= code ? fetch('./koi?p=' + code, { signal: AbortSignal.timeout(10000) }).then((r) => (r.ok ? r.json() : null)).then((m) => (m?.name ? { name: String(m.name) } : null), () => null) : Promise.resolve(null));
/** Пътят на WebSocket: поканата казва на вратата кой кани. */
export const wsPath = () => (WEB ? '/igra/ws' + (code ? '?p=' + code : '') : '/ws');
export const webMe = () => me;
/** Съобщението за вход. have: играчът казва, че вече има акаунт. */
export async function webAuth(user, pass, have) {
  const r = await fetch('./world', { cache: 'no-store', signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('world');
  const k = webKeys(user, pass, String((await r.json()).id)); me = { user, key: k.world, pal: k.friends }; return { t: 'auth', mode: 'app', app: me.key, appUser: user, have };
}
/** След вход: двамата стават приятели в списъка на приложението. Не стане ли, играта продължава. */
export function befriend() {
  if (!WEB || !code || !me) return; let ws; try { ws = new WebSocket(at.origin.replace(/^http/, 'ws') + '/ws'); } catch { return; }
  const c = code, end = setTimeout(() => ws.close(), 15000); ws.onclose = () => clearTimeout(end); ws.onopen = () => ws.send(JSON.stringify({ t: 'hi', user: me.user, key: me.pal }));
  ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'me') ws.send(JSON.stringify({ t: 'use', code: c })); else if (m.t === 'ok' || m.t === 'no') ws.close(); };
}
