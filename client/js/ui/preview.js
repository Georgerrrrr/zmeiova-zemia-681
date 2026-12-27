// 3D преглед на героя с резервен рисуван портрет, ако WebGL или моделът липсва.
// Жив е най-много един: нов преглед спира предишния (той показва портрета си) и при затваряне го връща.
import { h, fill } from './dom.js';
import { portrait } from './portrait.js';
import { T } from '../i18n/index.js';
let mod = null; const stack = [], top = () => stack[stack.length - 1];
export const livePreviews = () => stack.filter((p) => p.live).length;
const FAKE = -681; // номер на показалеца за собственото въртене
/** spin: рад/сек собствено въртене (спира, докато играчът го върти с мишката); turn: начален ъгъл. */
export function preview(box, { spin = 0, turn = 0, hd = false, onLive } = {}) {
  let api = null, cv = null, last = null, gen = 0, raf = 0, grab = null, held = false, idle = 0; if (matchMedia('(prefers-reduced-motion: reduce)').matches) spin = 0;
  const paint = () => { const w = box.firstElementChild; if (!api && last && w) fill(w, portrait(last)); };
  /** Прегледът се върти само от влачене; даваме му същото малко движение, без то да минава през страницата. */
  const rotate = (a) => { if (!api || !grab) return; grab({ clientX: 0 }); dispatchEvent(new PointerEvent('pointermove', { clientX: a / 0.012, pointerId: FAKE })); dispatchEvent(new PointerEvent('pointerup', { pointerId: FAKE })); };
  const release = (e) => { if (e.pointerId !== FAKE && held) { held = false; idle = performance.now() + 1200; } };
  function start() {
    const my = ++gen; cv = h('canvas', { class: 'pv', 'aria-label': T('Преглед на героя') }); const native = cv.addEventListener.bind(cv); grab = null; cv.addEventListener = (t, f, o) => { if (t === 'pointerdown') grab ||= f; native(t, f, o); };
    fill(box, h('div', { class: 'pv-wait' }), cv); paint();
    (mod ||= import('../render/entities.js')).then((m) => {
      if (my !== gen) return; api = m.createCharacterPreview(cv, { hd }); self.live = true; if (last) api.set(last); onLive?.(); native('pointerdown', () => { held = true; }); if (turn) rotate(turn); setTimeout(() => { if (my === gen) box.classList.add('ready'); }, 250);
      if (spin) { let t0 = performance.now(); const loop = (t) => { if (my !== gen) return; raf = requestAnimationFrame(loop); const dt = Math.min(0.1, (t - t0) / 1000); if (dt < 0.03) return; t0 = t; if (!held && t > idle) rotate(spin * dt); }; raf = requestAnimationFrame(loop); }
    }).catch((e) => { console.warn('[ui] без 3D преглед:', e.message); api = null; });
  }
  function stop() { gen++; cancelAnimationFrame(raf); try { api?.dispose(); } catch { /* */ } api = null; self.live = false; held = false; box.classList.remove('ready'); cv?.remove(); paint(); }
  const self = { live: false, start, stop, bust(p, c, done) { api?.bust(p, c, done); },
    set(o) { last = o; if (api) { try { api.set(o); } catch (e) { console.warn('[ui] преглед', e); } } else paint(); },
    dispose() { const i = stack.indexOf(self); if (i < 0) return; const was = top() === self; stack.splice(i, 1); removeEventListener('pointerup', release); stop(); box.textContent = ''; if (was) top()?.start(); } };
  addEventListener('pointerup', release); top()?.stop(); stack.push(self); start(); return self;
}
/** Облеклото на герой за прегледа: {място: предмет}. */
export const wornOf = (eq) => Object.fromEntries(Object.entries(eq || {}).filter(([, v]) => v).map(([k, v]) => [k, v.item]));
