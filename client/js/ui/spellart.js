// Цветни плочки за уменията: в рамките на един клас всяко има свой цвят, за да се познава с крайчеца на окото. [фон, знак]
import { ico, h } from './dom.js';
const ART = {
  w_cut: ['#b3221c', '#ffe9d6'], w_bash: ['#2f62c4', '#e4f0ff'], w_charge: ['#d9791a', '#fff0cf'], w_provoke: ['#c22a86', '#ffe3f4'], w_sweep: ['#168a7c', '#d9fff6'], w_warcry: ['#d1a80f', '#fffbd8'], w_wall: ['#5c6f82', '#f2f8ff'], w_judgement: ['#6a3cc4', '#ffe88a'],
  w_spear: ['#855423', '#e9e0d7'], w_oath: ['#db895f', '#f9eae2'], w_breaker: ['#8a2a50', '#ead9e0'], w_lastline: ['#2a3e77', '#d9dce7'], w_rampart: ['#a29061', '#eeebe3'], w_reap: ['#5f8f1a', '#e2ebd6'], w_rally: ['#e07a9a', '#f9e7ed'],
  b_club: ['#8a5524', '#ffe6bf'], b_bells: ['#d1a80f', '#fff8d0'], b_leap: ['#1f8f4a', '#e0ffd9'], b_rend: ['#a81222', '#ffc9c0'], b_horo: ['#1a7fc0', '#e0f6ff'], b_fury: ['#ec5210', '#fff0a8'], b_banish: ['#7434c0', '#f0dcff'], b_oldman: ['#4d6276', '#ffd98a'],
  b_kick: ['#5a7a1a', '#e1e7d6'], b_feast: ['#b0306a', '#f1dae4'], b_furrow: ['#c0974a', '#f4ecde'], b_rebirth: ['#f97565', '#fee6e3'], b_shoulder: ['#552518', '#e0d8d5'], b_ring: ['#2faf9f', '#daf1ee'], b_roar: ['#3a3a80', '#dcdce8'],
  m_ember: ['#e2580c', '#fff0a0'], m_icicle: ['#1b7fd6', '#e2f7ff'], m_icebark: ['#0f9aa0', '#dcfffb'], m_thunder: ['#7a3ae0', '#fff6a6'], m_hail: ['#66788c', '#ffffff'], m_step: ['#d24aa0', '#ffe9f8'], m_zmeyfire: ['#a81414', '#ffc24a'], m_perun: ['#c9a60c', '#fffde2'],
  m_springs: ['#3a5ad0', '#dce1f7'], m_gale: ['#86a58e', '#e9efeb'], m_smolder: ['#7a3a20', '#e7dcd7'], m_meteor: ['#da8c34', '#f8eada'], m_embers: ['#e2435d', '#fadde2'], m_shackles: ['#1a4a7a', '#d6dee7'], m_spark: ['#a591e6', '#efebfb'],
  r_aimed: ['#b8501a', '#fff0d2'], r_lame: ['#1a7fc0', '#e0f5ff'], r_pit: ['#75491f', '#ffdba0'], r_venom: ['#3c9a14', '#eaffb0'], r_triple: ['#b32436', '#ffe0dc'], r_falcon: ['#d1a00f', '#fffad0'], r_rain: ['#5a48c8', '#e6e4ff'], r_parthian: ['#128a78', '#d8fff2'],
  r_push: ['#8a8a94', '#eaeaec'], r_dress: ['#18652f', '#d5e3da'], r_quarry: ['#ed411c', '#fcddd6'], r_hemus: ['#3a4a70', '#dcdee5'], r_still: ['#af9c6a', '#f1ede4'], r_volley: ['#90a728', '#ebefd8'], r_nest: ['#7a2a80', '#e7d9e8'],
  p_ray: ['#e39a0c', '#fffbd6'], p_mend: ['#2c9a34', '#e4ffd8'], p_blessing: ['#2f68cc', '#fff0a8'], p_dew: ['#109a92', '#dcfff6'], p_skyfire: ['#d6460e', '#fff0a0'], p_circle: ['#8042cc', '#ffeaa0'], p_cleanse: ['#c84488', '#fff2fa'], p_banner: ['#9c1c22', '#ffe28a'],
  p_handful: ['#68ac77', '#e4f0e7'], p_walnut: ['#4a5a1a', '#dee1d6'], p_springs: ['#1a6a9a', '#d6e4ed'], p_dawn: ['#e78359', '#fbe9e1'], p_wreath: ['#7eac16', '#e8f0d5'], p_noon: ['#a37219', '#eee6d6'], p_forefathers: ['#6a5a50', '#e4e1e0'],
  g_stab: ['#6c7684', '#ffffff'], g_gash: ['#b01420', '#ffcfc6'], g_shadow: ['#4c2c92', '#dccbff'], g_poison: ['#3f9c12', '#efffb0'], g_trip: ['#d1980f', '#fff8cc'], g_smoke: ['#0f8fae', '#dcf9ff'], g_knives: ['#cf5a14', '#ffeccc'], g_death: ['#a42a86', '#ffe0f6'],
  g_throw: ['#a59e78', '#efeee7'], g_brew: ['#1a7a4a', '#d6e7de'], g_ashes: ['#3e3b37', '#dcdcdb'], g_longnight: ['#20306a', '#d7dae4'], g_ambush: ['#e0607a', '#f9e2e7'], g_viper: ['#8a8a1a', '#eaead6'], g_feint: ['#9a70d8', '#ede5f8'],
  race_bulgar: ['#b06a18', '#fff0c8'], race_slav: ['#2f8a2c', '#e6ffd0'], race_thracian: ['#a82c58', '#ffe0ea'], race_romei: ['#8c1f2c', '#ffdf8c'], race_zmey: ['#e0500c', '#fff0a0'], race_samodiva: ['#1c9a92', '#e0fff8'], home: ['#8a6420', '#ffe9a8'],
};
export const spellArt = (id) => (Object.hasOwn(ART, id) ? ART[id] : null);
/** Знакът на умението върху цветна плочка; запълва клетката, в която стои. Чуждите (на враговете) остават само със своя цвят. */
export function spellIcon(a) { const c = a && spellArt(a.id); return !a ? ico('help') : c ? h('span', { class: 'sic', style: { '--a': c[0] } }, ico(a.icon, c[1])) : ico(a.icon, a.color); }
