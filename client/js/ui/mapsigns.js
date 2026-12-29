// Знаците на картата: еднакво рисувани силуети за платното и за списъка, и отметката, която играчът слага сам.
import { state } from '../core/state.js';
import { store, svgEl } from './dom.js';
// поле 24x24 с център (0,0); отворите са с evenodd
export const SIGNS = {
  city: { d: 'M-9 9V-8H-5V-5H-2V-8H2V-5H5V-8H9V9ZM-2.6 9H2.6V4A2.6 2.6 0 0 0-2.6 4Z', c: '#f2d489', off: '#b5a67f' },
  home: { d: 'M0-10L11 0H8V9H-8V0H-11ZM-2.6 9H2.6V2H-2.6Z', c: '#fff6df', off: '#fff6df' },
  boss: { d: 'M0-10C-6-10-9.5-6.3-9.5-1.6C-9.5 1.4-8 3.6-5.6 4.8V9H5.6V4.8C8 3.6 9.5 1.4 9.5-1.6C9.5-6.3 6-10 0-10ZM-6.2-1.5A2.4 2.4 0 1 0-1.4-1.5A2.4 2.4 0 1 0-6.2-1.5ZM1.4-1.5A2.4 2.4 0 1 0 6.2-1.5A2.4 2.4 0 1 0 1.4-1.5Z', c: '#ec6a55', off: '#b98a7a' },
  dungeon: { d: 'M-9 9.5V-.5A9 9 0 0 1 9-.5V9.5ZM-4.4 9.5H4.4V0A4.4 4.4 0 0 0-4.4 0Z', c: '#c79af0', off: '#a493b5' },
  place: { d: 'M0-7.5L7.5 0L0 7.5L-7.5 0Z', c: '#d9c9a0', off: '#a69a7c' },
  quest: { d: 'M0-9.5A9.5 9.5 0 1 1 0 9.5A9.5 9.5 0 1 1 0-9.5ZM-1.6-5.5V2H1.6V-5.5ZM-1.7 3.4V6.4H1.7V3.4Z', c: '#ffd23e', off: '#ffd23e' },
  land: { d: 'M-7-10H-4.5V-9H9L5.500-4L9 1H-4.500V10H-7Z', c: '#e8bf62', off: '#a69a7c' },
  mark: { d: 'M-5-10H-2.6V-9L8-5L-2.6-.6V10H-5Z', c: '#8fe8dc', off: '#8fe8dc' },
};
const paths = {};
export function drawSign(g, id, x, y, s, on = true, hot = false) {
  const p = (paths[id] ||= new Path2D(SIGNS[id].d)); g.save(); g.translate(x, y); g.scale(s / 20, s / 20); g.lineJoin = 'round'; g.lineWidth = hot ? 8 : 5; g.strokeStyle = hot ? '#fff3c4' : 'rgba(24,14,6,.9)'; g.stroke(p); if (hot) { g.lineWidth = 3.5; g.strokeStyle = '#180e06'; g.stroke(p); }
  g.fillStyle = '#180e06'; g.fill(p, 'nonzero'); g.fillStyle = on ? SIGNS[id].c : SIGNS[id].off; g.fill(p, 'evenodd'); g.restore();
}
export const signEl = (id) => svgEl(`<svg class="ico sign" viewBox="-12 -12 24 24" aria-hidden="true"><path fill-rule="evenodd" fill="${SIGNS[id].c}" d="${SIGNS[id].d}"/></svg>`);

const line = (d) => svgEl(`<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`);
export const eyeEl = (open) => line(open ? 'M2 12C5 7 8.5 5 12 5S19 7 22 12C19 17 15.5 19 12 19S5 17 2 12ZM9 12A3 3 0 1 0 15 12A3 3 0 1 0 9 12' : 'M3 10C6 14 9 15.5 12 15.5S18 14 21 10M6 14L4.5 16.500M12 16V19M18 14L19.5 16.500');
export const listEl = () => line('M4 6H4.1M4 12H4.1M4 18H4.1M9 6H20M9 12H20M9 18H20');

let mark = null, whose = null;
const key = () => 'mark.' + state.me?.charId;
/** Отметката на този герой: { x, z, name, id } или null. */
export function getMark() { if (whose !== key()) { whose = key(); const m = store.get(whose, null); mark = m && Number.isFinite(m.x) && Number.isFinite(m.z) ? m : null; } return mark; }
export function setMark(m) { getMark(); mark = m; store.set(whose, m); }
