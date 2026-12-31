// Дните на играта: по българско време (Europe/Sofia, лятно и зимно) и винаги по часа на сървъра. Чисти функции.
import { VECHER } from './data/vecher.js';
const DAY = 86400e3, F = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sofia', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
/** Часовникът в София като UTC число: удобно за сметки с дати. */
const wall = (ms) => { const o = {}; for (const p of F.formatToParts(ms)) o[p.type] = +p.value; return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second); };
export const sofiaDay = (ms) => new Date(wall(ms)).toISOString().slice(0, 10);
/** Пореден номер на ден 'ГГГГ-ММ-ДД'. */
export const dayNo = (day) => Math.floor(Date.parse(day + 'T00:00:00Z') / DAY);
/** Кога в този ден часовникът в София показва h:m. При смяната на часа несъществуващият час се мести с час напред. */
export function sofiaAt(day, h, m) { const want = Date.parse(day + 'T00:00:00Z') + (h * 60 + m) * 60e3; let t = want - (wall(want) - want); t += want - wall(t); const gap = want - wall(t); return gap ? t + Math.abs(gap) : t; }
/** Вечерното събитие, което тече или идва: { at, end, kind, far }. Видът се върти по дни, та двата часа на деня са едно и също. */
export function nextVecher(ms) {
  const n0 = dayNo(sofiaDay(ms)), out = []; for (const n of [n0 - 1, n0, n0 + 1, n0 + 2]) for (const c of VECHER.at) { const at = sofiaAt(new Date(n * DAY).toISOString().slice(0, 10), c.h, c.m), k = c.far ? n - 1 : n; out.push({ at, end: at + VECHER.ms, kind: VECHER.kinds[((k % VECHER.kinds.length) + VECHER.kinds.length) % VECHER.kinds.length].id, far: !!c.far }); }
  return out.filter((e) => e.end > ms).sort((a, b) => a.at - b.at)[0];
}
