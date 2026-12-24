// Рисуван портрет от look: същите черти, раса и клас, които носи 3D героят.
import { CLASSES, RACES, NPCS } from '../../shared/data/index.js';
import { svgEl } from './dom.js';
const hex = (c, d) => (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : d);
const shade = (c, k) => { c = c.length === 4 ? '#' + [...c.slice(1)].map((x) => x + x).join('') : c; const n = parseInt(c.slice(1, 7), 16); const f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
let uid = 0;
export function portrait({ race, classId, look = {} } = {}, { hat = true } = {}) {
  const R = RACES[race] || {}, C = CLASSES[classId] || {}, id = 'pt' + ++uid;
  const skin = hex(look.skin, R.look?.skins?.[0] || '#e3b48f'), hc = hex(look.hairColor, R.look?.hairColors?.[0] || '#3a2418'), eye = hex(R.look?.eye, '#4a3320'), col = hex(C.color, '#8a6b3a');
  const f = look.sex === 'f', hair = (look.hair | 0) % 6, beard = f ? 0 : (look.beard | 0) % 4, dk = shade(skin, 0.78), hd = shade(hc, 0.68);
  const jaw = f ? 'M31 46c0-17 8-25 19-25s19 8 19 25c0 14-9 27-19 27S31 60 31 46z' : 'M29 45c0-17 9-25 21-25s21 8 21 25c0 8-2 15-6 20-4 6-10 9-15 9s-11-3-15-9c-4-5-6-12-6-20z';
  const back = [`<path d="M27 48c-3-22 8-34 23-34s26 12 23 34l2 14H25z"/>`, `<path d="M24 80c-3-46 4-66 26-66s29 20 26 66l-10-6H34z"/>`, '', `<path d="M27 46c-3-22 8-32 23-32s26 10 23 32z"/><path d="M69 40c10 8 10 28 6 48l-8 2c3-16 3-34-2-46z"/>`, `<path d="M25 58c-4-32 8-45 25-45s29 13 25 45l-6 4H31z"/>`, `<path d="M27 46c-2-20 8-31 23-31s25 11 23 31z"/><path d="M26 44c-7 12-8 30-4 46l7-2c-2-14-1-28 3-38zM74 44c7 12 8 30 4 46l-7-2c2-14 1-28-3-38z"/>`][hair];
  const front = [`<path d="M29 44c0-20 8-28 21-28s21 8 21 28c-3-9-6-13-10-15-8 4-20 5-26 3-3 3-5 7-6 12z"/>`, `<path d="M28 50c-1-24 7-34 22-34s23 10 22 34c-3-14-9-22-20-25-13 3-20 10-24 25z"/>`, `<path d="M44 26c-2-14 3-20 8-20s9 8 5 22c-4-2-9-3-13-2z"/>`, `<path d="M29 43c1-19 9-27 21-27s20 8 21 27c-3-10-10-15-21-15s-18 5-21 15z"/>`, `<path d="M28 46c-1-22 8-31 22-31s23 9 22 31c-2-5-3-9-6-13l-5 5-4-7-6 7-5-7-6 6-5-5c-4 4-6 8-7 14z"/>`, `<path d="M29 45c0-20 9-29 21-29v12c-10 1-17 6-21 17zM71 45c0-20-9-29-21-29v12c10 1 17 6 21 17z"/>`][hair];
  const beards = ['', `<path d="M42 59c5-4 11-4 16 0l3 4c-7-2-15-2-22 0z"/>`, `<path d="M30 50c2 9 6 9 12 8 5-3 11-3 16 0 6 1 10 1 12-8 1 14-4 28-20 29-16-1-21-15-20-29zm14 13c4 3 8 3 12 0-4-2-8-2-12 0z"/>`, `<path d="M29 48c2 11 7 11 13 10 5-3 11-3 16 0 6 1 11 1 13-10 3 18-3 30-11 40l-10 9-10-9c-8-10-14-22-11-40zm15 14c4 3 8 3 12 0-4-2-8-2-12 0z"/>`][beard];
  const cloth = shade(col, 0.55), cd = shade(col, 0.36);
  const body = `<path d="M8 104c2-20 14-27 30-30l12 8 12-8c16 3 28 10 30 30z" fill="${cloth}"/><path d="M38 74l12 9 12-9 5 2-17 17-17-17z" fill="#e9dcc0"/><path d="M41 80l2-2m4 7l2-2m10-3l-2-2m-4 7l-2-2" stroke="#a51e22" stroke-width="2.4"/><path d="M8 104c2-20 14-27 25-28l-7 28zM92 104c-2-20-14-27-25-28l7 28z" fill="${cd}"/>`;
  const hats = {
    warrior: `<path d="M27 38C27 18 38 9 50 6c12 3 23 12 23 32-6-4-14-6-23-6s-17 2-23 6z" fill="#9a8f82"/><path d="M27 38c6-4 14-6 23-6s17 2 23 6l-1-6c-6-4-13-6-22-6s-16 2-22 6z" fill="#c9a24a"/><path d="M48 6h4l3 26h-10z" fill="#c9a24a"/><path d="M50 7c0-8 10-6 16-2-6 1-10 3-16 2z" fill="#a51e22"/>`,
    berserker: `<path d="M22 46C16 22 32 8 50 8s34 14 28 38l-6 6c1-10-3-17-8-20-9 4-19 4-28 0-5 3-9 10-8 20z" fill="#5b3a22"/><path d="M30 18C20 16 13 8 14 0c6 7 14 9 22 10zM70 18c10-2 17-10 16-18-6 7-14 9-22 10z" fill="#e9dcc0"/><path d="M34 20l4 6 4-6 4 6 4-6 4 6 4-6 4 6 4-6" fill="none" stroke="#a51e22" stroke-width="3"/>`,
    mage: `<path d="M26 40c0-20 10-32 24-32s24 12 24 32l4 30-8 4c1-22-2-42-20-42S29 52 30 74l-8-4z" fill="${cd}"/><path d="M30 40c2-9 9-13 20-13s18 4 20 13" fill="none" stroke="#c9a24a" stroke-width="2.6"/>`,
    ranger: `<path d="M28 34c0-14 8-24 24-26 10 2 20 12 20 26-14-5-30-5-44 0z" fill="#3a2a1a"/><path d="M26 36c14-7 34-7 48 0l-2 6c-13-6-31-6-44 0z" fill="#7a5a36"/><path d="M68 32C78 24 80 12 78 2c-8 6-13 16-12 29z" fill="#d8c9a4"/>`,
    priest: `<path d="M27 34C30 22 36 4 50 2c14 2 20 20 23 32-14-6-32-6-46 0z" fill="#efe6d2"/><path d="M27 34c14-6 32-6 46 0l1 6c-15-6-33-6-48 0z" fill="#a51e22"/><circle cx="50" cy="20" r="5" fill="#d8a93a"/>`,
    rogue: `<path d="M24 50C22 22 34 8 50 8s28 14 26 42l4 26-10-2c2-20 0-40-20-44-20 4-22 24-20 44l-10 2z" fill="#262029"/><path d="M31 56c12 6 26 6 38 0l-2 12c-5 6-11 8-17 8s-12-2-17-8z" fill="#38303f"/>`,
  };
  const horns = R.look?.feature === 'horns' ? `<path d="M36 25C28 20 25 12 27 4c4 7 9 10 15 15zM64 25c8-5 11-13 9-21-4 7-9 10-15 15z" fill="#3b2a22" stroke="#c98a3a" stroke-width="1"/><path d="M33 56l3 2-3 3zM67 56l-3 2 3 3zM34 62l3 1-2 3zM66 62l-3 1 2 3z" fill="#7d2a1a"/>` : '';
  const glow = R.look?.feature === 'glow' ? `<circle cx="50" cy="44" r="42" fill="url(#${id}g)"/>` : '';
  return svgEl(`<svg class="portrait" viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="${id}" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="${shade(col, 0.95)}"/><stop offset="1" stop-color="${shade(col, 0.22)}"/></radialGradient><radialGradient id="${id}g"><stop offset=".45" stop-color="#dffaf0" stop-opacity=".75"/><stop offset="1" stop-color="#8fe0d0" stop-opacity="0"/></radialGradient></defs>
<rect width="100" height="100" fill="url(#${id})"/>${glow}<g fill="${hd}">${back}</g><path d="M41 62h18v16l-9 8-9-8z" fill="${dk}"/>${body}<path d="${jaw}" fill="${skin}"/><path d="M50 22c12 0 20 8 20 24 0 13-8 26-18 27 8-8 12-17 12-28 0-12-5-19-14-23z" fill="${dk}" opacity=".45"/>
<ellipse cx="41.5" cy="46" rx="4" ry="${f ? 2.9 : 2.3}" fill="#fffaf0"/><ellipse cx="58.5" cy="46" rx="4" ry="${f ? 2.9 : 2.3}" fill="#fffaf0"/><circle cx="42" cy="46" r="2.1" fill="${eye}"/><circle cx="58" cy="46" r="2.1" fill="${eye}"/><circle cx="42" cy="46" r="1" fill="#120b06"/><circle cx="58" cy="46" r="1" fill="#120b06"/>
<path d="M35.5 ${f ? 40.5 : 41}c3-2.6 7-2.8 11-.6M64.5 ${f ? 40.5 : 41}c-3-2.6-7-2.8-11-.6" stroke="${hd}" stroke-width="${f ? 1.7 : 2.8}" fill="none" stroke-linecap="round"/><path d="M50 46l-3 9c2 1.500 4 1.500 6 0" fill="none" stroke="${dk}" stroke-width="1.8" stroke-linecap="round"/>
<path d="M44 62c4 ${f ? 3 : 1.500} 8 ${f ? 3 : 1.500} 12 0-4-2-8-2-12 0z" fill="${f ? '#a8443c' : shade(skin, 0.62)}"/><g fill="${hc}">${beards}</g><g fill="${hc}">${front}</g>${horns}${hat ? hats[classId] || '' : ''}${hat && horns ? horns.slice(0, horns.indexOf('<path d="M33')) : ''}</svg>`);
}
export const npcPortrait = (def) => portrait({ race: def?.race, classId: def?.classId, look: def?.look || { sex: def?.voice?.sex } }, { hat: false });
export const npcDef = (id) => (Object.hasOwn(NPCS, id) ? NPCS[id] : null);
