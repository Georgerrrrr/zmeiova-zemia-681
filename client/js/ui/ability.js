// Умението в ръцете на този герой: крайни числа с талантите и кое откъде идва.
import { ABILITIES, CLASSES, RACES, TALENTS } from '../../shared/data/index.js';
import { abilityFor } from '../../shared/formulas.js';
import { pick } from './names.js';

let of = null; const memo = new Map();
/** Умението с крайните цена, презареждане и каст за героя. */
export function mine(id, me) {
  const a = pick(ABILITIES, id); if (!a || !me?.talents) return a;
  if (me.talents !== of) { of = me.talents; memo.clear(); }
  if (!memo.has(id)) memo.set(id, abilityFor(a, me.talents)); return memo.get(id);
}
/** Крайното презареждане в секунди, заедно с показателя на героя; общите умения не го ползват. */
export const cooldownOf = (a, me) => (a.cooldown || 0) * (a.common ? 1 : me?.stats?.cooldown ?? 1);
const GIVES = Object.fromEntries(Object.values(TALENTS).filter((t) => t.grants).map((t) => [t.grants, t]));
/** Талантът, който дава умението, или null. */
export const giver = (id) => pick(GIVES, id);
export const knows = (me, a) => (a.talent ? !!me.talents?.[giver(a.id)?.id] : (a.level || 1) <= me.level);
/** Всичко в прозореца „Умения“: базовите, тези от таланти, дарът на рода и общите. */
export function abilitiesOf(me) {
  const r = pick(RACES, me.race), all = Object.values(ABILITIES);
  return [...(pick(CLASSES, me.classId)?.abilities || []), ...all.filter((a) => a.talent && a.classId === me.classId).map((a) => a.id), ...(r?.abilityId ? [r.abilityId] : []), ...all.filter((a) => a.common).map((a) => a.id)];
}
