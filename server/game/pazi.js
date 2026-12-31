// Второ копие на змейчето и рода в акаунта. По-стара версия на сървъра не познава тези полета и ги изпуска, щом запише героя; акаунта пази цял.
// Така след връщане към новата версия героят получава СЪЩОТО змейче, а не нов жребий.
import { HEX_UID } from './util.js';
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);

/** Преди запис: копието следва героите. ot: получил → връзка от рода. */
export function pack(accounts, chars, ot) {
  for (const acc of accounts.values()) {
    const zm = {}; for (const id of acc.chars) { const c = chars.get(id); if (!c?.zmeyche) continue; const o = ot.get(c.uid); zm[c.uid] = { z: c.zmeyche, ...(c.rodHide ? { hide: true } : {}), ...(o ? { a: o.a, at: o.at } : {}) }; }
    if (Object.keys(zm).length) acc.zm = zm; else delete acc.zm;
  }
}
/** При зареждане: липсващото змейче се връща от копието. → връзките от рода, запазени в акаунтите. */
export function unpack(accounts, chars) {
  const links = [];
  for (const acc of accounts.values()) for (const id of acc.chars || []) {
    const c = chars.get(id), k = obj(acc.zm) && c && Object.hasOwn(acc.zm, c.uid) ? obj(acc.zm[c.uid]) : null; if (!k) continue;
    if (!c.zmeyche && obj(k.z)) { c.zmeyche = k.z; if (k.hide === true) c.rodHide = true; } if (HEX_UID(k.a)) links.push({ a: k.a, b: c.uid, at: k.at });
  }
  return links;
}
/** Донесен герой (h) срещу тукашния (old): змейчето не се губи и цветът му не се тегли втори път. → има ли нещо тукашно, което донесеното не носи. */
export function keepZmeyche(h, old, isLine) {
  const o = old.zmeyche, n = h.zmeyche; let mine = false; if (old.rodHide) h.rodHide = true;
  if (o?.proba?.dar && n && !n.proba?.dar) mine = false; // тукашното е само за проба: донесеното истинско важи
  else if (o && !n) { h.zmeyche = o; mine = true; } else if (o && n && (n.tint !== o.tint || n.born !== o.born)) { h.zmeyche = { ...o, days: Math.max(o.days || 1, n.days || 1) }; mine = true; } // излюпено втори път другаде: първото е истинското
  const D = h.quests.done, had = old.quests.done.filter((q) => isLine(q) && !D.includes(q)); if (had.length) { D.push(...had); h.quests.active = h.quests.active.filter((a) => !D.includes(a.id)); mine = true; }
  for (const a of old.quests.active) if (isLine(a.id) && !D.includes(a.id) && !h.quests.active.some((x) => x.id === a.id) && !h.quests.active.some((x) => isLine(x.id))) { h.quests.active.push(a); mine = true; }
  return mine;
}
