// Цветни плочки за уменията: в рамките на един клас всяко има свой цвят, за да се познава с крайчеца на окото. [фон, знак]
import { ico, h } from './dom.js';
const ART = {
  w_cut: ['#b3221c', '#ffe9d6'], w_bash: ['#2f62c4', '#e4f0ff'], w_charge: ['#d9791a', '#fff0cf'], w_provoke: ['#c22a86', '#ffe3f4'], w_sweep: ['#168a7c', '#d9fff6'], w_warcry: ['#d1a80f', '#fffbd8'], w_wall: ['#5c6f82', '#f2f8ff'], w_judgement: ['#6a3cc4', '#ffe88a'],
  b_club: ['#8a5524', '#ffe6bf'], b_bells: ['#d1a80f', '#fff8d0'], b_leap: ['#1f8f4a', '#e0ffd9'], b_rend: ['#a81222', '#ffc9c0'], b_horo: ['#1a7fc0', '#e0f6ff'], b_fury: ['#ec5210', '#fff0a8'], b_banish: ['#7434c0', '#f0dcff'], b_oldman: ['#4d6276', '#ffd98a'],
  m_ember: ['#e2580c', '#fff0a0'], m_icicle: ['#1b7fd6', '#e2f7ff'], m_icebark: ['#0f9aa0', '#dcfffb'], m_thunder: ['#7a3ae0', '#fff6a6'], m_hail: ['#66788c', '#ffffff'], m_step: ['#d24aa0', '#ffe9f8'], m_zmeyfire: ['#a81414', '#ffc24a'], m_perun: ['#c9a60c', '#fffde2'],
  r_aimed: ['#b8501a', '#fff0d2'], r_lame: ['#1a7fc0', '#e0f5ff'], r_pit: ['#75491f', '#ffdba0'], r_venom: ['#3c9a14', '#eaffb0'], r_triple: ['#b32436', '#ffe0dc'], r_falcon: ['#d1a00f', '#fffad0'], r_rain: ['#5a48c8', '#e6e4ff'], r_parthian: ['#128a78', '#d8fff2'],
  p_ray: ['#e39a0c', '#fffbd6'], p_mend: ['#2c9a34', '#e4ffd8'], p_blessing: ['#2f68cc', '#fff0a8'], p_dew: ['#109a92', '#dcfff6'], p_skyfire: ['#d6460e', '#fff0a0'], p_circle: ['#8042cc', '#ffeaa0'], p_cleanse: ['#c84488', '#fff2fa'], p_banner: ['#9c1c22', '#ffe28a'],
  g_stab: ['#6c7684', '#ffffff'], g_gash: ['#b01420', '#ffcfc6'], g_shadow: ['#4c2c92', '#dccbff'], g_poison: ['#3f9c12', '#efffb0'], g_trip: ['#d1980f', '#fff8cc'], g_smoke: ['#0f8fae', '#dcf9ff'], g_knives: ['#cf5a14', '#ffeccc'], g_death: ['#a42a86', '#ffe0f6'],
  race_bulgar: ['#b06a18', '#fff0c8'], race_slav: ['#2f8a2c', '#e6ffd0'], race_thracian: ['#a82c58', '#ffe0ea'], race_romei: ['#8c1f2c', '#ffdf8c'], race_zmey: ['#e0500c', '#fff0a0'], race_samodiva: ['#1c9a92', '#e0fff8'], home: ['#8a6420', '#ffe9a8'],
};
export const spellArt = (id) => (Object.hasOwn(ART, id) ? ART[id] : null);
/** Знакът на умението върху цветна плочка; запълва клетката, в която стои. Чуждите (на враговете) остават само със своя цвят. */
export function spellIcon(a) { const c = a && spellArt(a.id); return !a ? ico('help') : c ? h('span', { class: 'sic', style: { '--a': c[0] } }, ico(a.icon, c[1])) : ico(a.icon, a.color); }
