// 3D преглед на героя с резервен рисуван портрет, ако WebGL или моделът липсва.
// Жив е най-много един: нов преглед спира предишния (той показва портрета си) и при затваряне го връща.
import { h, fill } from './dom.js';
import { portrait } from './portrait.js';
import { T } from '../i18n/index.js';
import { state } from '../core/state.js';
let mod = null; const stack = [], top = () => stack[stack.length - 1];
export const livePreviews = () => stack.filter((p) => p.live).length;
/**
 * spin: рад/сек собствено въртене (спира, докато играчът го върти с мишката); turn: начален ъгъл.
 * stage: сцената с юртите и камерата, която отива до лицето (екраните с героите). onModel: вика се, щом новият облик е на сцената.
 */
export function preview(box, { spin = 0, turn = 0, hd = false, stage = false, onModel = null } = {}) {
  let api = null, cv = null, last = null, gen = 0, raf = 0, held = false, idle = 0, pads = null, aim = null; const jobs = []; if (matchMedia('(prefers-reduced-motion: reduce)').matches) spin = 0;
  const paint = () => { const w = box.firstElementChild; if (!api && last && w) fill(w, last.empty ? null : portrait(last)); };
  const release = () => { if (held) { held = false; idle = performance.now() + 1200; } };
  function start() {
    const my = ++gen; cv = h('canvas', { class: 'pv', 'aria-label': T('Преглед на героя') }); cv.addEventListener('pointerdown', () => { held = true; }); fill(box, h('div', { class: 'pv-wait' }), cv); paint();
    const show = () => { if (my === gen) box.classList.add('ready'); };
    (mod ||= import('../render/entities.js')).then((m) => {
      if (my !== gen) return; api = m.createCharacterPreview(cv, { hd, stage, quality: state.settings.quality }); self.live = true; if (last) api.set(last); if (turn) api.turn(turn); if (pads) api.pad(pads); if (aim) api.focus(aim); for (const j of jobs.splice(0)) api.bust(...j);
      api.onReady((a) => { setTimeout(show, 60); onModel?.(a); }); if (!stage) setTimeout(show, 250);
      if (spin) { let t0 = performance.now(); const loop = (t) => { if (my !== gen) return; raf = requestAnimationFrame(loop); const dt = Math.min(0.1, (t - t0) / 1000); if (dt < 0.03) return; t0 = t; if (!held && t > idle) api.turn(spin * dt); }; raf = requestAnimationFrame(loop); }
    }).catch((e) => { console.warn('[ui] без 3D преглед:', e.message); api = null; });
  }
  function stop() { gen++; cancelAnimationFrame(raf); try { api?.dispose(); } catch { /* */ } api = null; self.live = false; held = false; box.classList.remove('ready'); cv?.remove(); paint(); }
  const self = { live: false, start, stop,
    set(o) { last = o; if (api) { try { api.set(o); } catch (e) { console.warn('[ui] преглед', e); } } else paint(); },
    focus(name) { aim = name; api?.focus(name); }, pad(p) { pads = p; api?.pad(p); },
    /** Снимка на лице в платно; drop отказва още неготовите. */
    bust(...j) { if (api) api.bust(...j); else jobs.push(j); }, drop() { jobs.length = 0; api?.drop(); },
    dispose() { const i = stack.indexOf(self); if (i < 0) return; const was = top() === self; stack.splice(i, 1); removeEventListener('pointerup', release); stop(); box.textContent = ''; if (was) top()?.start(); } };
  addEventListener('pointerup', release); top()?.stop(); stack.push(self); start(); return self;
}
/** Облеклото на герой за прегледа: {място: предмет}. */
export const wornOf = (eq) => Object.fromEntries(Object.entries(eq || {}).filter(([, v]) => v).map(([k, v]) => [k, v.item]));
