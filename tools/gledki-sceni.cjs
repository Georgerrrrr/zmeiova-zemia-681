// Сцените за tools/gledki.cjs. Мястото е от POIS, координатите са метри спрямо него; ъгъл 0 гледа към +z.
module.exports = (E) => {
  const WAR = E('chest:e_strateg_mail legs:m_silver_legs feet:m_rider_boots hands:e_zmey_gauntlets shoulders:e_strateg_shoulders waist:e_zmey_belt weapon:e_kastro_sword offhand:e_zmeitsa_shield cape:m_wolf_cape'),
    LEA = E('chest:m_silk_vest legs:u_smokinya_legs feet:m_silent_boots hands:e_lamya_gloves shoulders:e_zmeitsa_shoulders waist:e_kastro_belt weapon:l_tangra_bow cape:e_lamya_cape'),
    MAG = E('chest:u_zmeitsa_robe legs:e_vampir_shroud feet:e_mornik_shoes hands:e_vampir_gloves shoulders:e_hala_shoulders waist:e_carica_belt weapon:l_perun_staff'),
    PRI = E('chest:m_veil_robe legs:u_mornik_legs feet:u_rosina_shoes shoulders:m_edelweiss_shawl waist:m_pafti_belt weapon:e_smokinya_staff');
  const L = (face, hair, beard = 0) => ({ face, hair, beard });
  return {
    zmey: { at: 'altar_musala', cam: [5.4, 8.2, 1.5], look: [-1.2, -4, 3.1], fov: 50, day: .70, mob: [[-1, -1.5, 25, 'boss_zmey']],
      hero: [[-2.6, 5.6, 165, 'bulgar', 'm', 'warrior', L(2, 2, 1), WAR], [1.4, 6.0, 200, 'thracian', 'f', 'ranger', L(8, 1), LEA]], ev: [{ k: 'cast', src: 'g2', tgt: 'g0', ability: 'boss_zmey_breath' }], after: 15 },
    horo: { at: 'ongal', cam: [-.4, 10.6, 1.6], look: [3.95, 5.6, 1.35], fov: 46, day: .79, horo: [3.95, 5.8, 2.75, 2.1], after: 7,
      hero: [['bulgar', 'f', L(9, 1), PRI], ['slav', 'm', L(4, 6, 2), WAR], ['thracian', 'f', L(3, 5), MAG], ['romei', 'm', L(1, 2), LEA], ['samodiva', 'f', L(5, 1), PRI], ['zmey', 'm', L(2, 4), WAR]].map(([r, x, l, e], i) => { const a = 2.1 + (3.2 - i * .95) / 2.75; return [3.95 + Math.sin(a) * 2.75, 5.8 + Math.cos(a) * 2.75, a * 180 / Math.PI + 180, r, x, 'priest', l, { ...e, weapon: undefined, offhand: undefined, cape: undefined }, 'dance']; }) },
    rodove: { at: 'ongal', cam: [6.2, -1.6, 1.45], look: [-3, -1.2, 1.45], fov: 40, day: .30,
      hero: [['zmey', 'm', 'berserker', L(2, 4), WAR], ['slav', 'f', 'priest', L(8, 1), PRI], ['bulgar', 'm', 'warrior', L(2, 2, 1), { ...WAR, cape: undefined }], ['samodiva', 'f', 'mage', L(1, 1), MAG], ['thracian', 'm', 'ranger', L(9, 6, 2), LEA], ['romei', 'f', 'priest', L(8, 1), { ...PRI, weapon: 'l_banner_staff' }]].map(([r, x, k, l, e], i) => [-1.4 - Math.abs(i - 2.5) * .3, -1.2 + (2.5 - i) * 1.3, 90 - (2.5 - i) * 7, r, x, k, l, e]) },
    lamya: { at: 'altar_kaliakra', cam: [-3.6, 9.6, 1.45], look: [.6, 0, 2.0], fov: 46, day: .69, mob: [[1.6, 1.0, -15, 'boss_lamya']],
      hero: [[-2.7, 5.6, 145, 'slav', 'm', 'warrior', L(4, 6, 2), WAR], [2.9, 6.4, 195, 'bulgar', 'f', 'ranger', L(9, 1), LEA]], ev: [{ k: 'swing', src: 'g0', tgt: 'g2', weapon: 'sword' }], after: 5 },
    // кадри за Microsoft Store: действие, езда, места
    m_boy: { at: 'ongal_pasishte', cam: [25.0, 24.6, 1.9], look: [21.9, 22.1, .85], fov: 48, day: .68, mob: [[21.3, 21.0, 25, 'ongal_edinak'], [23.4, 20.4, -10, 'ongal_valk']],
      hero: [[22.3, 23.0, 207, 'bulgar', 'm', 'warrior', L(2, 2, 1), WAR], [19.2, 23.4, 140, 'samodiva', 'f', 'mage', L(5, 1), MAG]], ev: [{ k: 'cast', src: 'g0', tgt: 'g2', ability: 'w_sweep' }, { k: 'cast', src: 'g1', tgt: 'g3', ability: 'm_ember', travel: 420 }, { k: 'swing', src: 'g2', tgt: 'g0' }], after: 6 },
    m_ezda: { at: 'ongal_pasishte', cam: [57.6, 24.6, 1.7], look: [51.4, 24.6, 1.75], fov: 52, day: .30,
      hero: [[53.2, 25.6, 22, 'bulgar', 'm', 'warrior', L(2, 2, 1), WAR], [50.6, 21.8, 22, 'slav', 'f', 'priest', L(8, 1), PRI], [47.6, 29.6, 22, 'thracian', 'm', 'ranger', L(9, 6, 2), LEA]].map((h) => [...h, 'run']), kon: 1, after: 5 },
    m_zmey: { at: 'altar_musala', cam: [2.4, 10.8, 1.5], look: [-.9, 0, 2.9], fov: 56, day: .72, mob: [[-5.2, 1.2, 78, 'boss_zmey']],
      hero: [[2.4, 4.2, 250, 'bulgar', 'm', 'warrior', L(2, 2, 1), WAR, 'run'], [5.6, 2.2, 265, 'thracian', 'f', 'ranger', L(8, 1), LEA]], ev: [{ k: 'cast', src: 'g2', tgt: 'g0', ability: 'boss_zmey_breath' }, { k: 'swing', src: 'g1', tgt: 'g2', weapon: 'bow', travel: 500 }], after: 2 },
    m_peshtera: { at: 'glava_legovishte', cam: [4.4, -1.0, 1.6], look: [-.2, -.35, 1.1], fov: 50, day: .02, mob: [[-.3, -1.5, 40, 'glava_pazach']],
      hero: [[1.1, .1, 222, 'slav', 'm', 'warrior', L(4, 6, 2), { ...WAR, cape: undefined }], [-.6, 3.5, 176, 'thracian', 'f', 'mage', L(3, 5), MAG]], ev: [{ k: 'swing', src: 'g2', tgt: 'g0' }, { k: 'cast', src: 'g0', tgt: 'g2', ability: 'w_cut' }, { k: 'cast', src: 'g1', tgt: 'g2', ability: 'm_ember', travel: 420 }], after: 7 },
    m_nosht: { at: 'altar_madara', cam: [6.4, 7.4, 1.6], look: [-.9, .1, 2.0], fov: 43, day: .90, mob: [[-1.8, 0, 60, 'boss_karakondzhul']],
      hero: [[1.2, 1.6, 242, 'bulgar', 'm', 'warrior', L(2, 2, 1), WAR], [3.6, -2.4, 294, 'thracian', 'f', 'mage', L(3, 5), MAG]], ev: [{ k: 'swing', src: 'g2', tgt: 'g0' }, { k: 'cast', src: 'g1', tgt: 'g2', ability: 'm_ember', travel: 420 }, { k: 'cast', src: 'g0', tgt: 'g2', ability: 'w_sweep' }], after: 7 },
    m_pliska: { at: 'pliska', cam: [-30, 118, 24], look: [0, 0, 6], fov: 50, day: .28 },
    m_kaliakra: { at: 'altar_kaliakra', cam: [70, 60, 30], look: [-10, -10, 4], fov: 55, day: .36 },
    m_ezera: { at: 'rila_lakes', cam: [26, 44, 12], look: [-9, -14, 5], fov: 58, day: .29 },
  };
};
