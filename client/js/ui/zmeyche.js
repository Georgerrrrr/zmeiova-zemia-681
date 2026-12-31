// Змейчето в интерфейса: рисуваното му лице за седемте етапа, малкият знак на екрана и мигът на порастване.
// Данните идват от self.zmeyche (docs/CONTRACT.md §30). Никакви числа и никакво мигане: знакът е лице, а точката казва само „още не сме се видели днес“.
import { ETAPI } from '../../shared/data/index.js';
import { h, svgEl, fill, setShown, setClass, setAttr } from './dom.js';
import { T } from '../i18n/index.js';

/** Същите шест цвята като на модела (render/models-zmeyche.js TINTS): люспи, гръб, корем, гребен, око. Тук са отделно, за да не чака екранът 3D частта. */
const PAINT = [['#c4532c', '#6a2114', '#f1d7a4', '#f0a03e', '#ffce4a'], ['#5d8f45', '#2b5026', '#eee2b0', '#c6bf45', '#ffd550'], ['#3f7cab', '#1c4166', '#e4e6d6', '#7cc4c8', '#ffb648'], ['#d49a35', '#7d4a18', '#f7e8c2', '#b4532a', '#a5dc58'], ['#7a62a6', '#3b2c60', '#e6d6dc', '#cf86ac', '#ffc85a'], ['#dfe8ef', '#86a6c4', '#fbfaf6', '#86bcd8', '#7fdcf0']];
export const STEPS = Object.values(ETAPI);

/** Лицето му. stage 0..6: черупка, криле, искра, камъче, шипчета, полет, горд змей. Само наши числа влизат в рисунката. */
export function litse(tint, stage = 1) {
  const [c, d, b, a, i] = PAINT[tint] || PAINT[0], both = (s) => s + `<g transform="matrix(-1 0 0 1 64 0)">${s}</g>`, s = stage | 0;
  const wing = `<path d="M49 42C51 28 57 ${s >= 5 ? 12 : 19} 63 ${s >= 5 ? 8 : 16}C65 28 63 38 60 45C58 43 56 45 56 49C54 47 52 48 50 52Z" fill="${a}" stroke="${d}" stroke-width="1.6" stroke-linejoin="round"/>`;
  const horn = s >= 6 ? `<path d="M40 15C41 6 48 1 55 0C52 6 52 12 48 19Z" fill="#f0dcae" stroke="${d}" stroke-width="1.3"/>` : `<path d="M41 15C42 9 45 6 49 5C49 10 49 14 47 18Z" fill="#f0dcae" stroke="${d}" stroke-width="1.3"/>`;
  const ear = `<path d="M46 27C50 18 57 14 62 14C62 23 58 31 51 36Z" fill="${c}" stroke="${d}" stroke-width="1.6" stroke-linejoin="round"/><path d="M50 27C53 22 56 19 59 18C58 23 56 28 52 31Z" fill="${a}"/>`;
  const eye = `<circle cx="44" cy="33" r="8.2" fill="${d}"/><circle cx="44" cy="33" r="7.2" fill="${i}"/><circle cx="43.4" cy="33.4" r="5.3" fill="#140a08"/><circle cx="35.2" cy="42" r="1" fill="${d}"/><ellipse cx="49" cy="43" rx="3.2" ry="2" fill="#f0846a" opacity=".5"/>`;
  const shine = (x) => `<circle cx="${x + 2}" cy="30.6" r="2" fill="#fff"/><circle cx="${x - 1.8}" cy="35.8" r="1" fill="#fff" opacity=".75"/>`;
  const more = ['<path d="M10 25C12 10 21 2 32 2S52 10 54 25L47 20L42 25L36 19L30 25L24 19L18 25Z" fill="#f3e6c8" stroke="#a88a5c" stroke-width="1.5" stroke-linejoin="round"/>', '', '<path d="M32 50C37 54 38 58 36 61C34 64 30 64 28 61C26 58 29 55 32 50Z" fill="#ffb03a" stroke="#c4501a"/><path d="M32 56C34 59 34 61 32 62C30 61 30 59 32 56Z" fill="#fff0b0"/>', '<path d="M23 54C24 49 30 48 35 49C40 49 42 52 41 57C38 61 27 61 24 59Z" fill="#b9b2a4" stroke="#5e564a" stroke-width="1.3"/><path d="M28 52.5C30 51 33 51 35 52" stroke="#e8e2d6" stroke-width="1.3" fill="none" stroke-linecap="round"/>'][s] || '';
  return svgEl(`<svg class="litse" viewBox="0 0 64 64" aria-hidden="true">${s === 1 || s >= 5 ? both(wing) : ''}${s === 1 || s >= 5 ? '' : both(ear)}${s >= 4 ? both(horn) : ''}<path d="M32 11C46 11 55 21 55 34C55 47 45 55 32 55C19 55 9 47 9 34C9 21 18 11 32 11Z" fill="${c}" stroke="${d}" stroke-width="1.6"/>${s ? `<path d="M32 5L36 14H28ZM25 8L28 15L21 17ZM39 8L43 17L36 15Z" fill="${a}" stroke="${d}" stroke-linejoin="round"/>` : ''}<ellipse cx="32" cy="45" rx="14" ry="8.5" fill="${b}"/>${both(eye)}${shine(43.4)}${shine(20.6)}<path d="M26 47C28 50 31 50 32 48C33 50 36 50 38 47" fill="none" stroke="${d}" stroke-width="1.7" stroke-linecap="round"/>${more}</svg>`);
}

/** Малкият знак до рамката на героя. Тихата точка стои, докато днес още не сте се виждали. */
export function createZnak(ctx) {
  const { state, tips } = ctx, face = h('span', { class: 'zf' }), el = h('button', { class: 'znak', hidden: true, onclick: () => ctx.toggle('zmeyche') }, face, h('i', { class: 'zt' })); let sig = '';
  const name = () => state.me?.zmeyche?.name || T('Твоето змейче');
  tips.attach(el, () => state.me?.zmeyche && !state.isTouch ? h('div', { class: 'card' }, h('h4', null, name()), state.me.zmeyche.cared ? null : h('p', { class: 'dim' }, T('Радва се, че си тук.'))) : null);
  return { el, tick() {
    const z = state.me?.zmeyche; setShown(el, !!z); if (!z) { sig = ''; return; }
    const s = z.tint + '/' + z.stage; if (s !== sig) { sig = s; fill(face, litse(z.tint, z.stage)); } setClass(el, 'wait', !z.cared); setAttr(el, 'aria-label', name());
  } };
}

/** Мигът на порастване: лицето отпреди става новото, една дума и едно изречение. Не спира играта и не иска клик. */
export function createMig(ctx) {
  const { state, bus } = ctx, el = h('div', { class: 'mig', hidden: true, role: 'status' }); let t = 0;
  bus.on('ev:grizha', (e) => {
    const z = state.me?.zmeyche, s = e?.up && STEPS[e.stage]; if (!z || !s) return;
    fill(el, h('div', { class: 'migf' }, h('i', { class: 'migl' }), h('span', { class: 'was' }, litse(z.tint, Math.max(0, s.stage - 1))), h('span', { class: 'now' }, litse(z.tint, s.stage))), h('p', { class: 'migw' }, z.name ? T('{name} порасна', { name: z.name }) : T('Змейчето порасна')), h('h2', null, s.name), h('p', null, s.text));
    const box = document.querySelector('.w-zmey:not([hidden]) .zmst'); (box || ctx.root).append(el); setClass(el, 'in', !!box); // при отворен прозорец мигът е до самото змейче
    setShown(el, true); el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); clearTimeout(t); t = setTimeout(() => setShown(el, false), 6400);
  });
  bus.on('phase', () => { clearTimeout(t); setShown(el, false); });
}
