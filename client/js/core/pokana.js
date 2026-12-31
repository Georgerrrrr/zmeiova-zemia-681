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
/** Един разговор със списъка с приятели: влиза и праща наред. → отговорите (null при повреда) */
const talk = (m, asks) => new Promise((ok) => {
  let ws, got = []; const end = (v) => { clearTimeout(t); ok(v); ws?.close(); }, t = setTimeout(() => end(null), 12000); try { ws = new WebSocket(at.origin.replace(/^http/, 'ws') + '/ws'); } catch { return end(null); }
  ws.onclose = ws.onerror = () => end(null); ws.onopen = () => ws.send(JSON.stringify({ t: 'hi', user: m.user, key: m.pal }));
  ws.onmessage = (e) => { let r; try { r = JSON.parse(e.data); } catch { return; } if (r.t === 'me') got = []; else if (['ok', 'no', 'code'].includes(r.t)) { got.push(r); if (r.code === 'gone' || r.code === 'full' || r.code === 'bad') return end(null); } else return; if (got.length === asks.length) end(got); else ws.send(JSON.stringify(asks[got.length])); };
});
let done = null;
/** След вход, веднъж за акаунт: приятелството от поканата и личната покана на този играч ('applink', както от приложението). Не стане ли, играта продължава. */
export async function befriend() {
  if (!WEB || !me || done === me) return; const m = done = me, tell = (detail) => dispatchEvent(new CustomEvent('applink', { detail })); tell(null);
  const r = await talk(m, [...(code ? [{ t: 'use', code }] : []), { t: 'code' }]), c = r?.at(-1); if (me === m && c?.t === 'code' && RE.test(c.code)) tell({ state: 'ready', url: at.origin + '/p/' + c.code });
}
/** Трайният код за картичката; fresh отменя стария. */
export async function cardCode(fresh) { const c = me && (await talk(me, [{ t: 'code', keep: true, fresh }]))?.[0]; return c?.t === 'code' && c.keep === true && RE.test(c.code) ? c.code : ''; }
