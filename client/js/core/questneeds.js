// Изискванията на целта извън броя ѝ: дар за олтара и „само нощем“. Ползват ги списъкът на екрана и прозорците с поръки.
import { state } from './state.js';
import { POIS } from '../../../shared/geo.js';
import { T } from '../i18n/index.js';
import { DAY_MS, NIGHT_END, NIGHT_START, dayFraction, isNight } from '../../../shared/constants.js';
import { ITEMS } from '../../../shared/data/items.js';
import { MOBS } from '../../../shared/data/mobs.js';

/**
 * Какво иска целта, преди да може да се свърши: дарът за олтара (колко от него е в раницата) и „само нощем“ (сега ли е, или след колко минути).
 * Идва от MOBS[*].offering и MOBS[*].night, не е част от напредъка на поръката. → [{ text, icon, k?, n?, done, where?: целта за whereText }]
 */
export function needsOf(o, progress = 0) {
  const m = o.kind === 'kill' && progress < (o.count || 1) && MOBS[o.mob], out = []; if (!m) return out;
  if (m.offering) {
    const { item, qty } = m.offering, poi = Object.values(POIS).find((p) => p.boss === m.id), have = (state.me?.inventory || []).reduce((n, s) => n + (s?.item === item ? s.qty : 0), 0);
    const here = [...state.ents.values()].some((e) => e.mob === m.id && !e.dead), done = here || have >= qty; // повикан ли е вече, дарът е даден
    out.push({ text: T('Дар за олтара „{poi}“: {item}', { poi: poi?.name || '', item: ITEMS[item].name }), icon: ITEMS[item].icon, k: done ? qty : have, n: qty, done, where: { kind: 'collect', item } });
  }
  if (m.night) {
    const t = state.serverTime(), f = dayFraction(t), on = isNight(t), left = Math.max(1, Math.ceil(((on ? NIGHT_END : NIGHT_START) - f + 1) % 1 * DAY_MS / 60000));
    out.push({ text: on ? T('Само нощем. Ще се зазори след {n} мин', { n: left }) : T('Само нощем. Ще се стъмни след {n} мин', { n: left }), icon: 'moon', done: false, night: on });
  }
  return out;
}
