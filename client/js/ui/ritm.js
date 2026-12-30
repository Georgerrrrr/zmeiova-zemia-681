// Лентата с такта: докато си в хоро, знаците идват към кръгчето; натисни скок, щом стигнат. Отдолу е жарта на кръга.
import { h, setText, setClass, setShown } from './dom.js';
import { T } from '../i18n/index.js';
import { hitAt, nearHit, KRAG_MAX } from '../../shared/horo.js';
import { keyName } from '../core/keys.js';
const AHEAD = 2600, N = 6; // ms напред, които се виждат; най-много знаци наведнъж

export function createRitm({ state, bus }) {
  const marks = Array.from({ length: N }, () => h('i', { class: 'rm' })), goal = h('b', { class: 'rg' }), say = h('span', { class: 'rs' }), pow = h('span', { class: 'rp' }), fill = h('i'), lane = h('div', { class: 'rl' }, ...marks, goal);
  const el = h('div', { class: 'ritm', hidden: true }, say, lane, h('div', { class: 'rh' }, fill, pow)); let on = false, said = 0, hits = new Set(), key = '';
  const tell = (t, cls) => { setText(say, t); setClass(say, 'good', cls === 'good'); setClass(say, 'bad', cls === 'bad'); };
  const hint = () => tell(state.isTouch ? T('Натисни скока, щом знакът стигне кръгчето') : T('Натисни {key}, щом знакът стигне кръгчето', { key: keyName('jump') }));
  bus.on('tropot', (e) => { if (!on) return; said = performance.now() + 900; if (e.ok) hits.add(e.i); tell(e.ok ? T('В такт!') : e.off < 0 ? T('Рано') : T('Късно'), e.ok ? 'good' : 'bad'); if (e.ok) goal.animate?.([{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], 220); });
  function frame() {
    const H = state.me?.horo; if (!H || state.me.dead) { on = false; setShown(el, false); return; } requestAnimationFrame(frame);
    const k = H.t0 + '/' + H.kind; if (k !== key) { key = k; hits = new Set(); }
    const t = state.serverTime(), W = lane.clientWidth - 40; let i = Math.max(0, nearHit(H, t - 250).i);
    for (const m of marks) { const d = hitAt(H, i) - t, vis = d > -300 && d < AHEAD && !hits.has(i); m.style.opacity = vis ? String(Math.min(1, (AHEAD - d) / 400) * (d < 0 ? 1 + d / 300 : 1)) : '0'; if (vis) m.style.transform = `translateX(${(20 + d / AHEAD * W).toFixed(1)}px)`; i++; }
    if (said && performance.now() > said) { said = 0; hint(); }
    const [heat, p, n] = state.me.horoHeat || [0, 0, 0]; fill.style.transform = `scaleX(${heat / 100})`; setClass(el, 'hot', p > 0);
    setText(pow, p ? T('Жив кръг {p} от {max}, в такт: {n}', { p, max: KRAG_MAX, n }) : T('Пазете такта заедно, за да се разгори кръгът'));
  }
  return { el, tick() { if (on || !state.me?.horo || state.me.dead) return; on = true; hint(); setShown(el, true); requestAnimationFrame(frame); } };
}
