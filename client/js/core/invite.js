// Линкът за приятели вътре в играта. Домакинът го получава от приложението ('applink': {state: starting|ready|failed, url}),
// а гостът през същия линк вече стои на него. В свят само за теб или в домашна мрежа няма какво да се праща.
import { tellApp } from './tellapp.js';
import { WEB, cardCode } from './pokana.js';
const lichna = (u = '') => LICHEN.test(u) || WEB && u.startsWith(location.origin + '/p/');
let host = null; const subs = new Set(), LINK = /^https:\/\/[a-z0-9.-]+\.trycloudflare\.com$/, LICHEN = /^https:\/\/[a-z0-9.-]+\/p\/[a-z2-7]{20}$/; // личната покана за официалния свят; дава я приложението
globalThis.__lichnaPokana = true; // приложението праща личната покана само на страница, която я разбира (официалният сървър може да е по-стар)
addEventListener('applink', (e) => { host = e.detail && typeof e.detail === 'object' ? e.detail : null; for (const f of subs) f(); });
export const onInvite = (f) => subs.add(f);
/** → null | {state, url} */
export function invite() { if (host) return host.state === 'ready' && !LINK.test(host.url) && !lichna(host.url) ? { state: 'failed' } : host; return LINK.test(location.origin) ? { state: 'ready', url: location.origin } : null; }
/** Домакинът иска нов опит за линка: приложението чете адреса, както при обновяването. */
export const retryInvite = () => tellApp('link=retry');
export const hosting = () => !!host && !lichna(host.url); // за личната покана няма картичка на екрана
/** Адресът за картичката: траен, докато играчът не го смени (fresh). Не е този от копирането, който изтича до седмица. → адрес или '' */
export async function cardInvite(fresh = false) {
  let u = ''; if (WEB) { const c = await cardCode(fresh); u = c && location.origin + '/p/' + c; }
  else if (lichna(host?.url)) u = await new Promise((ok) => { const off = (v) => { clearTimeout(t); removeEventListener('applink', on); ok(v); }, on = (e) => { if (e.detail?.asked) off(e.detail.card || ''); }, t = setTimeout(() => off(''), 12000); addEventListener('applink', on); tellApp(fresh ? 'link=nov' : 'link=card'); });
  return lichna(u) ? u : '';
}
export async function copyInvite() {
  const u = invite()?.url; if (!u) return false;
  try { await navigator.clipboard.writeText(u); return true; } catch { /* без право: старият начин */ }
  const t = document.createElement('textarea'); t.value = u; document.body.append(t); t.select(); try { return document.execCommand('copy'); } catch { return false; } finally { t.remove(); }
}
