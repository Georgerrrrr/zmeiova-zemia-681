// Лентата по пътя на яйцето: една дума какво да правя сега и колко остава. Състоянието е me.put от сървъра, числата са в shared/nachalo.js.
import { h, setText, setShown } from './dom.js';
import { T } from '../i18n/index.js';
import { KOPIE, OGNISHTA, SARTSE, TOPLO, sartse, toplina } from '../../shared/nachalo.js';

/** → [надпис, дял 0..1, цвят] или null. t: часът на сървъра. */
export function patLine(p, t, at) {
  if (p.k === 'sartse') { if (at && !SARTSE.stops.some((c) => Math.hypot(c.x - at.x, c.z - at.z) < 14)) return null; const u = sartse(t); return u.lit ? [T('Свети! Тичай до следващото ребро'), 1 - u.k, 'linear-gradient(90deg,#c0461a,#ffb04a)'] : [T('Тъмно е. Стой до реброто'), u.k, 'linear-gradient(90deg,#26406a,#5f8fc0)']; }
  if (p.k === 'kopie') return p.h ? [T('Дръж копието, не мърдай'), Math.min(1, (t - p.h) / KOPIE.hold), 'linear-gradient(90deg,#8a5a1a,#ffd070)'] : p.n ? [T('Тихо. Стъпвай бавно до нея'), 0, ''] : null;
  if (p.k === 'take' && p.h) return [T('Длан върху яйцето'), Math.min(1, (t - p.h) / 2500), 'linear-gradient(90deg,#8a5a1a,#ffd070)'];
  if (p.k !== 'toplo') return null; if (p.h && p.n < OGNISHTA.length) return [T('Разпалваш огнището'), Math.min(1, (t - p.h) / TOPLO.stop), 'linear-gradient(90deg,#c0461a,#ffb04a)'];
  const w = toplina(p.t, t); return [w > 0 ? T('Топлина на яйцето') : T('Яйцето е студено. Вървиш по-бавно'), w, w > 0.4 ? 'linear-gradient(90deg,#c0461a,#ffb04a)' : 'linear-gradient(90deg,#26406a,#8fc8ff)'];
}
export function createPat({ state }) {
  const say = h('span', { class: 'rs' }), fill = h('i'), bar = h('div', { class: 'rh' }, fill), el = h('div', { class: 'ritm', hidden: true, style: { top: '21%', bottom: 'auto' } }, say, bar); let on = false;
  const now = () => { const m = state.me; return m?.put && !m.dead && !m.polet && !m.horo ? patLine(m.put, state.serverTime(), state.pos) : null; };
  function frame() { const l = now(); if (!l) { on = false; setShown(el, false); return; } requestAnimationFrame(frame); setText(say, l[0]); setShown(bar, !!l[2]); if (l[2]) { if (fill.style.background !== l[2] && fill.dataset.c !== l[2]) { fill.dataset.c = l[2]; fill.style.background = l[2]; } fill.style.transform = `scaleX(${Math.max(0, Math.min(1, l[1]))})`; } }
  return { el, tick() { if (on || !now()) return; on = true; setShown(el, true); frame(); } };
}
