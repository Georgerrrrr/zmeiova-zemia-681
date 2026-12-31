// Общият сън на двама побратими: пълно платно с твоята половина, после целият. Мястото е едно, а мъглата крие чуждата половина.
// Сървърът води времето (docs/CONTRACT.md §30); тръгне ли някой, сънят изтлява. Клик, Esc или „Прескочи“ го затваря.
import { SPOMENI } from '../../shared/data/index.js';
import { h, fill, btn, svgEl } from './dom.js';
import { T } from '../i18n/index.js';

const stars = () => Array.from({ length: 46 }, (_, i) => `<circle cx="${(i * 397) % 1600}" cy="${(i * 211) % 400}" r="${1 + (i % 3) * 0.7}" fill="#dfe8ff" opacity="${0.25 + (i % 4) * 0.15}"/>`).join(''), snow = () => Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 271) % 1600}" cy="${340 + (i * 157) % 540}" r="${2 + (i % 3)}" fill="#eaf0fa" opacity=".5"/>`).join('');
const man = (x, y, s, c = '#141828') => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-62C9-62 14-55 14-47C14-41 11-37 9-34C22-28 27-12 29 0H-29C-27-12-22-28-9-34C-11-37-14-41-14-47C-14-55-9-62 0-62Z" fill="${c}"/>`;
const scene = () => svgEl(`<svg class="spsc" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="spA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1026"/><stop offset=".55" stop-color="#27325a"/><stop offset="1" stop-color="#6f7ba0"/></linearGradient><linearGradient id="spD" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#25142a"/><stop offset="1" stop-color="#7a3426"/></linearGradient><radialGradient id="spF"><stop offset="0" stop-color="#ffe2a0"/><stop offset=".25" stop-color="#ff9e45" stop-opacity=".7"/><stop offset="1" stop-color="#ff7a2a" stop-opacity="0"/></radialGradient></defs>
  <path d="M0 0H1600V900H0Z" fill="url(#spA)"/>${stars()}<path d="M0 560L210 410L390 520L620 380L860 540L1090 420L1330 530L1600 400V900H0Z" fill="#1c2546"/>
  <g class="spdr"><path d="M330-20C420 120 560 130 660 190C770 254 800 330 850 372C880 398 930 402 962 392C978 412 960 440 934 446C880 458 812 446 768 414C700 366 640 320 560 300C400 262 250 160 200-20Z" fill="url(#spD)"/><path d="M500 156C640 60 860 60 1010 10C960 90 900 118 838 132C890 142 930 160 958 190C880 186 800 196 720 232Z" fill="#3a1b2c"/><path d="M420 140C300 190 180 200 60 170C150 240 240 262 330 256C300 290 290 320 292 352C370 300 460 286 560 300Z" fill="#2c1628"/><path d="M806 338C790 300 760 280 724 270C742 300 752 330 770 356ZM846 366C846 326 826 296 796 278C804 310 806 338 818 368Z" fill="#d9b98a"/><ellipse cx="868" cy="400" rx="11" ry="8" fill="#ffcf5a"/><ellipse cx="871" cy="400" rx="3" ry="7" fill="#1a0c08"/><path d="M958 398C950 406 940 410 930 410" stroke="#1a0c08" stroke-width="3" fill="none" stroke-linecap="round"/></g>
  <path d="M0 740C260 670 560 700 860 718C1160 736 1360 690 1600 720V900H0Z" fill="#aeb9d6"/><path d="M0 800C400 750 900 770 1600 780V900H0Z" fill="#c9d2e8"/>${man(1240, 742, 1.05)}${man(1286, 750, 1.2, '#10141f')}${man(1336, 744, 1.0)}${man(1200, 752, 0.8, '#1b2036')}${man(1376, 752, 0.85, '#1b2036')}
  <circle class="spgl" cx="1002" cy="664" r="360" fill="url(#spF)"/><g><path d="M1046 742C1048 716 1052 700 1058 692C1048 690 1030 684 1012 676L1016 667C1034 674 1050 677 1062 676C1066 673 1068 670 1069 667C1062 662 1059 654 1060 646C1062 634 1072 628 1082 630C1094 632 1099 643 1097 654C1095 662 1091 667 1086 669C1100 682 1106 712 1108 742Z" fill="#1a1420"/></g><path class="spfl" d="M1002 668C984 660 982 640 996 618C998 630 1004 630 1006 604C1024 624 1026 658 1002 668Z" fill="#ffb347"/><path class="spfl" d="M1002 666C994 660 994 648 1002 634C1010 648 1011 660 1002 666Z" fill="#fff3c0"/>${snow()}</svg>`);

export function createSpomen(ctx) {
  const { state, bus } = ctx; let el = null, t = 0, phase = '';
  function off() { clearTimeout(t); removeEventListener('keydown', key, true); phase = ''; const x = el; el = null; if (!x) return; x.classList.add('end'); setTimeout(() => x.remove(), 700); }
  const key = (e) => { if (e.key !== 'Escape' && e.key !== 'Enter') return; e.preventDefault(); e.stopImmediatePropagation(); off(); };
  function show(e) {
    const S = Object.hasOwn(SPOMENI, e.id) && SPOMENI[e.id]; if (!S || state.phase !== 'game') return; const whole = e.f === 'cyal', half = e.half === 'gore' ? 'gore' : 'dolu'; clearTimeout(t);
    if (!el) { el = h('div', { class: 'spom', role: 'dialog', 'aria-label': S.name, onclick: off }, scene(), h('i', { class: 'spfog g' }), h('i', { class: 'spfog d' }), h('div', { class: 'sptx', 'aria-live': 'polite' })); ctx.root.append(el); addEventListener('keydown', key, true); ctx.closeAll(); }
    phase = e.f; el.className = 'spom ' + (whole ? 'cyal' : half); const x = el.querySelector('.sptx'); x.classList.remove('in'); void x.offsetWidth; x.classList.add('in');
    fill(x, h('small', null, whole ? S.name : T('Половин сън')), h('p', null, whole ? S.cyal : S[half]), whole ? null : h('p', { class: 'spn' }, T('Другата половина я сънува побратимът ти.'), ' ', T('Стойте един до друг.')), btn(whole ? T('Събуди се') : T('Прескочи'), off, 'small'));
    t = setTimeout(off, whole ? 16000 : S.ms + 4000); if (whole) try { ctx.actions.audio?.zmeyche?.('gu'); } catch { /* без звук */ }
  }
  bus.on('ev:spomen', show); bus.on('phase', off);
  bus.on('self', () => { if (phase === 'half' && state.me && !state.me.spomen) { const was = el; setTimeout(() => { if (el === was && phase === 'half' && !state.me?.spomen) off(); }, 900); } }); // целият идва веднага след края; не дойде ли, някой е тръгнал
}
