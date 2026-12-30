// Кой с кой глас говори. Общо за играта (voice.js) и за озвучаването (tools/voice/extract.mjs), затова е без DOM и WebAudio.
// Гласовете са на Supertonic 3: M1 ясен и млад, M2 най-дълбок и спокоен, M3 твърд, M4 плътен и топъл, M5 нисък и стар;
// F1 топъл, F2 висок и бърз, F3 звънък, F4 момински, F5 нисък и мек. Човешките гласове не се преработват.
import { hashStr } from './dsp.js';

/** Ключ в manifest.json за произволен текст (куест, поздрав). */
export const textKey = (text, sex = 'm') => 't:' + hashStr(text).toString(36) + (sex === 'f' ? '@f' : '');

// id: [глас, темпо]. M2 сред хората има само ханът; в един град гласовете не се повтарят.
export const NPC_CAST = {
  zvinitsa: ['M2', 1.02], velislava: ['F2', 1], mukatral: ['M1', 0.92], yuliana: ['F3', 1.02],
  asparuh_ongal: ['M2', 0.94], tamira: ['F5', 0.94], ohsun: ['M4', 0.98], negavon: ['M1', 1.02], sivin: ['M3', 1.02], korsis: ['M5', 0.98], aruna: ['F1', 1],
  chepa: ['M3', 0.95], dobryan: ['M5', 0.9], mlada: ['F4', 0.98], turdan: ['M1', 0.94], ilga: ['F3', 1], valko: ['M4', 1.05], eshach: ['M1', 0.92], dena: ['F2', 0.96],
  ratimir_mlad: ['M1', 0.93], dobromira: ['F5', 0.9], hoten: ['M3', 1.02], radota: ['M5', 0.96], nezhka: ['F2', 1.02], stoimir: ['M4', 1], lyubitsa: ['F1', 1], saban: ['M1', 0.9], vitan: ['M5', 1.02],
  gostilnitsa_milena: ['F2', 1.02], gostilnik_agaton: ['M3', 1.03], gostilnitsa_tuga: ['F1', 0.97], gostilnik_dragan: ['M5', 1.02], gostilnitsa_baba_vela: ['F5', 0.88], gostilnik_tsenzorin: ['M1', 0.95], gostilnitsa_zlata: ['F4', 1], gostilnik_leontiy: ['M4', 0.98], gostilnitsa_rodopa: ['F3', 0.96], gostilnik_bitus: ['M3', 0.94], gostilnitsa_teodora: ['F5', 1.02], gostilnik_velizar: ['M2', 1.05], gostilnitsa_bozhana: ['F1', 1.04],
  asparuh: ['M2', 0.94], boyana: ['F1', 1], kolobar_irtish: ['M5', 0.92], kovach_chok: ['M4', 1.04], rada_tkach: ['F3', 1], targovets_mitra: ['F5', 1.06], konyar_altsek: ['M1', 0.98], vodach_pliska: ['F2', 1],
  kapitan_diza: ['F5', 0.95], solar_velko: ['M4', 1], targovka_zoya: ['F3', 1.05], kozhar_grod: ['M3', 0.96], vodach_odesos: ['M1', 1],
  boila_telets: ['M4', 1], ribar_nestor: ['M5', 0.93], targovets_maksim: ['M1', 1.04], kozhuhar_kubiar: ['M3', 0.96], vodach_dorostol: ['F1', 1],
  knyaz_slavun: ['M1', 0.93], bilyarka_vida: ['F5', 0.92], targovets_kalist: ['M3', 1], vodach_prista: ['M4', 1],
  dyado_radoy: ['M5', 0.88], kovach_onegavon: ['M3', 0.95], targovka_neda: ['F1', 1.03], vodach_storgozia: ['F3', 1],
  tribun_marcel: ['M1', 0.93], kamenar_mukapor: ['M5', 0.96], targovets_apolinar: ['M4', 1.03], vodach_bononia: ['M3', 1],
  strazhar_kardam: ['M4', 0.96], vrachka_yana: ['F5', 0.95], kozhuhar_mostich: ['M3', 0.96], targovka_elena: ['F1', 1.03], vodach_zikideva: ['M1', 1.02],
  letopisets_teofan: ['M1', 1.02], alhimik_evdokia: ['F3', 1], targovets_fotii: ['M4', 1.03], vodach_mesemvria: ['F4', 0.96],
  nestinarka_stana: ['F3', 0.95], tkachka_marula: ['F1', 1], targovets_vasil: ['M1', 1.02], vodach_deultum: ['M3', 1],
  tsarkinya_zia: ['F1', 0.92], bagatur_onglal: ['M4', 1.05], kovach_teres: ['M5', 1], targovka_bendida: ['F3', 1.02], vodach_beroe: ['M3', 1],
  arhont_irina: ['F1', 0.98], uchitel_simokat: ['M5', 0.93], targovets_lav: ['M4', 1.03], vodach_philipopol: ['M1', 1],
  kavhan_mavar: ['M4', 0.98], zmeyova_nevesta: ['F5', 0.92], lechitel_urban: ['M5', 0.96], targovets_serd: ['M3', 1], vodach_serdika: ['M1', 1.02],
  ovchar_stamen: ['M1', 1.03], samodivka_denitsa: ['F3', 0.94], rezbar_stroil: ['M3', 0.96], targovka_iskra: ['F5', 1.04], vodach_pautalia: ['M4', 1],
};
// Героят пази един глас за всичките си реплики.
export const HERO_CAST = {
  bulgar: { m: ['M4', 1], f: ['F1', 1] }, slav: { m: ['M1', 1], f: ['F3', 1] }, thracian: { m: ['M4', 1], f: ['F5', 1] },
  romei: { m: ['M1', 1], f: ['F1', 1] }, zmey: { m: ['M2', 1], f: ['F5', 1] }, samodiva: { m: ['M1', 1], f: ['F3', 1] },
};
// Чудовища: [глас, темпо, височина, ефект]. Височината е леко забавяне на записа, ефектът е късо тихо ехо; хората са без тях.
export const MOB_CAST = {
  boss_karakondzhul: ['M3', 1.02, 0.9, 'cave'], boss_lamya: ['F5', 0.96, 0.86, 'cave'], boss_hala: ['F4', 0.92, 0.94, 'ghost'], boss_zmey: ['M5', 0.95, 0.88, 'cave'],
  getski_tsar: ['M5', 0.92, 0.95, 'ghost'], yuda: ['F4', 0.92, 1, 'ghost'], samodiva_mob: ['F3', 0.92, 1, 'ghost'],
  boss_strateg: ['M4', 0.97], boss_vampir: ['M5', 0.88], vampir: ['M5', 0.9], voivoda_dragul: ['M4', 1], kapitan_kosta: ['M3', 1], avarski_kapkan: ['M1', 0.96], kentarh_leontii: ['M1', 1.02], n_kentarh: ['M3', 0.96], n_konnik: ['M4', 1.04],
  ongal_stratiot: ['M1', 1.02], ongal_kentarh: ['M4', 0.98], ongal_razuznavach: ['M3', 1.05], putnik_irna: ['F3', 0.98], ongal_podpalvach: ['M3', 1], ongal_konnik: ['M4', 1.03], ongal_dezertyor: ['M5', 1.04], ongal_begach: ['M3', 0.98], ongal_strazh: ['M5', 0.99], putnik_malka: ['F2', 1, 1.1],
  ver_skamar: ['M3', 1.02], ver_nadziratel: ['M4', 0.94], ver_lupin: ['M1', 0.96], ver_konnik: ['M4', 1.02], putnik_vitan: ['M5', 1.02], putnik_radenka: ['F2', 1.04, 1.1], razboinik: ['M3', 1.04], pirat: ['M4', 1.04], avarin: ['M1', 1.02], stratiot: ['M4', 1.02], cheren_nestinar: ['M3', 0.92],
  // пътници: друг глас от този, който ги е поверил; Калинка е дете
  putnik_kulin: ['M3', 0.95], putnik_kalinka: ['F2', 1, 1.1], putnik_vardan: ['M1', 1.04], putnik_prokopii: ['M3', 1.06], putnik_kuber: ['M3', 0.92], putnik_ruzha: ['F4', 1],
  // подземия: двете царствени и двете змийски жени звучат различно една от друга
  d_boss_carica: ['F1', 0.88, 0.96, 'ghost'], d_boss_dromihet: ['M2', 0.9, 0.93, 'cave'], d_boss_smokinya: ['F5', 0.9, 0.9, 'cave'], d_boss_zmeitsa: ['F3', 0.94, 0.86, 'cave'], d_boss_kastrofilak: ['M3', 0.98, 0.94, 'ghost'], d_boss_mornik: ['M4', 0.86, 0.86, 'cave'],
  pepelen_starets: ['M5', 0.88, 0.94, 'ghost'], zalmoks: ['M4', 0.92, 0.94, 'cave'], rosina: ['F4', 0.92, 1, 'ghost'],
};
const DEFAULT = { m: ['M1', 1], f: ['F1', 1] };
const sexOf = (s) => (s === 'f' ? 'f' : 'm');
export const npcSex = (n) => sexOf(n?.voice?.sex || n?.look?.sex);
export const castNpc = (n) => NPC_CAST[n?.id] || DEFAULT[npcSex(n)];
export const castHero = (race, sex) => (HERO_CAST[race] || HERO_CAST.bulgar)[sexOf(sex)];
export const castMob = (id, sex) => MOB_CAST[id] || DEFAULT[sexOf(sex)];

/** Възможните реплики: own = собствени (или на расата за героя), common = общи. Общите имат отделен запис за всеки глас: `id@глас`. */
export function linesFor(D, { who, def, race, sex, when }) {
  if (who === 'mob') return { own: Object.values(D.VOICE).filter((v) => v.when === when && v.mob === def), common: [] }; // всяко чудовище има един глас, полът е без значение
  sex = sexOf(sex); const all = Object.values(D.VOICE).filter((v) => v.when === when && (!v.sex || v.sex === sex)), free = all.filter((v) => !v.npc && !v.mob);
  if (who === 'npc') { const own = all.filter((v) => v.npc === def); return { own, common: own.length ? [] : free.filter((v) => !v.race || v.race === race) }; }
  return { own: free.filter((v) => v.race && v.race === race), common: free.filter((v) => !v.race) };
}
export const HERO_WHEN = ['levelup', 'low_hp', 'no_mana', 'cant', 'aggro', 'death', 'greet', 'bye'];
