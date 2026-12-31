// Линкът за приятели вътре в играта. Домакинът го получава от приложението ('applink': {state: starting|ready|failed, url}),
// а гостът през същия линк вече стои на него. В свят само за теб или в домашна мрежа няма какво да се праща.
import { tellApp } from './tellapp.js';
let host = null; const subs = new Set(), LINK = /^https:\/\/[a-z0-9.-]+\.trycloudflare\.com$/, LICHEN = /^https:\/\/[a-z0-9.-]+\/p\/[a-z2-7]{20}$/; // личната покана за официалния свят; дава я приложението
addEventListener('applink', (e) => { host = e.detail && typeof e.detail === 'object' ? e.detail : null; for (const f of subs) f(); });
export const onInvite = (f) => subs.add(f);
/** → null | {state, url} */
export function invite() { if (host) return host.state === 'ready' && !LINK.test(host.url) && !LICHEN.test(host.url) ? { state: 'failed' } : host; return LINK.test(location.origin) ? { state: 'ready', url: location.origin } : null; }
/** Домакинът иска нов опит за линка: приложението чете адреса, както при обновяването. */
export const retryInvite = () => tellApp('link=retry');
export const hosting = () => !!host && !LICHEN.test(host.url); // за личната покана няма картичка на екрана
export async function copyInvite() {
  const u = invite()?.url; if (!u) return false;
  try { await navigator.clipboard.writeText(u); return true; } catch { /* без право: старият начин */ }
  const t = document.createElement('textarea'); t.value = u; document.body.append(t); t.select(); try { return document.execCommand('copy'); } catch { return false; } finally { t.remove(); }
}
