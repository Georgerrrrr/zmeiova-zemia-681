// 3D преглед на героя с резервен рисуван портрет, ако WebGL или моделът липсва.
import { h, fill } from './dom.js';
import { portrait } from './portrait.js';
import { T } from '../i18n/index.js';
let mod = null;
export function preview(box) {
  let api = null, last = null, dead = false; const cv = h('canvas', { class: 'pv', 'aria-label': T('Преглед на героя') });
  fill(box, h('div', { class: 'pv-wait' }), cv);
  const paint = () => { const w = box.firstElementChild; if (!api && last && w) fill(w, portrait(last)); };
  (mod ||= import('../render/entities.js')).then((m) => { if (dead) return; api = m.createCharacterPreview(cv); if (last) api.set(last); setTimeout(() => { if (!dead) box.classList.add('ready'); }, 250); }).catch((e) => { console.warn('[ui] без 3D преглед:', e.message); api = null; });
  return { set(o) { last = o; if (api) { try { api.set(o); } catch (e) { console.warn('[ui] преглед', e); } } else paint(); }, dispose() { dead = true; try { api?.dispose(); } catch { /* */ } box.classList.remove('ready'); box.textContent = ''; } };
}
