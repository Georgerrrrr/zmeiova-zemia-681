// Поръката, която играчът върши сега: избрана с клик, иначе най-разумната сама. По нея е картината на екрана.
import { state } from '../core/state.js';
import { questHelp } from '../core/questhelp.js';
import { store } from './dom.js';

export const isTracked = (id) => !store.get('untrack', []).includes(id);
let mine = null, auto = null;
/** Клик върху поръка: става главна; повторно подаване на null връща самостоятелния избор. */
export function setFocus(id) { mine = id ?? null; if (id && !isTracked(id)) store.set('untrack', store.get('untrack', []).filter((x) => x !== id)); }
export const isPinned = (id) => mine === id;
const cost = (q) => (q.spots[0] ? q.spots[0].d * (q.ready ? 0.6 : 1) : 1e6);
/** Коя поръка е главна сега. Сама се сменя чак когато друга стане доста по-близка, за да не прескача. */
export function focused() {
  const H = questHelp().filter((q) => isTracked(q.id)); if (!H.length) return auto = null;
  if (mine) { const q = H.find((o) => o.id === mine); if (q) return q.id; if (!state.me?.quests?.active.some((a) => a.id === mine)) mine = null; }
  const best = H.reduce((a, b) => (cost(b) < cost(a) ? b : a)), cur = H.find((q) => q.id === auto);
  if (!cur || best !== cur && cost(best) < cost(cur) * 0.55 - 10) auto = best.id;
  return auto;
}
