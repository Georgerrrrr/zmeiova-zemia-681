// Героите за началния екран: само тези, с които е играно от този компютър. Записът на домакина държи и чуждите, затова не четем него,
// а помним списъка, който играта показва на влезлия играч. Светът може да е чужд: всичко се проверява.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX = 24;
/** Изпълнява се в прозореца на играта. */
export const PEEK = "(()=>{const s=window.__game?.state;if(!s||!['chars','game'].includes(s.phase))return null;return JSON.stringify((s.chars||[]).slice(0,20).map((c)=>({name:c.name,classId:c.classId,level:s.phase==='game'&&s.me?.name===c.name?s.me.level:c.level})))})()";

const clean = (json) => {
  if (typeof json !== 'string' || json.length > 8000) return null; let l; try { l = JSON.parse(json); } catch { return null; } if (!Array.isArray(l)) return null;
  return l.filter((c) => c && typeof c.name === 'string' && c.name && c.name.length <= 24 && /^[a-z_]{2,20}$/.test(c.classId) && Number.isInteger(c.level) && c.level > 0 && c.level < 100).slice(0, 20);
};
const key = (h) => [h.guest ? 1 : 0, h.name, h.classId].join('|');

/** Едно влизане в свят: note(какво показва играта) връща новия списък или null, ако няма промяна. */
export function heroSession(guest) {
  let last = [];
  return (old, json) => {
    const now = clean(json); if (!now) return null;
    const mine = now.map((c) => ({ name: c.name, classId: c.classId, level: c.level, guest: !!guest })), keys = new Set(mine.map(key)), same = last.some((k) => keys.has(k)) || (!keys.size && last.length === 1), gone = new Set(same ? last.filter((k) => !keys.has(k)) : []); last = [...keys]; // изтритият герой си отива и оттук; съвсем друг списък е друг профил и не трие
    const list = [...mine, ...(old || []).filter((h) => !keys.has(key(h)) && !gone.has(key(h)))].slice(0, MAX), sort = (l) => JSON.stringify([...l].map((h) => key(h) + h.level).sort());
    return sort(list) === sort(old || []) ? null : list;
  };
}
/** За показване: най-силните първи. */
export async function showHeroes(list, game) {
  try { const { CLASSES } = await import(pathToFileURL(path.join(game, 'shared', 'data', 'index.js')).href); return (list || []).map((h) => ({ name: h.name, level: h.level, cls: Object.hasOwn(CLASSES, h.classId) ? CLASSES[h.classId].name : '', guest: !!h.guest })).sort((a, b) => b.level - a.level).slice(0, 8); } catch { return []; }
}
