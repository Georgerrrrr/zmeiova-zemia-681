// Сцените от историята на Онгъла. Изворите: Теофан и Никифор разказват за флота, укреплението, заминаването на императора и бягството; хората в сцените са измислени.
import { T } from '../i18n/index.js';
import { POIS, heightAt } from '../../shared/world.js';

const up = (x, z, h) => [x, Math.max(0, heightAt(x, z)) + h, z], END = [0, 0, 0];
const roman = (mob = 'ongal_stratiot') => ({ kind: 'mob', mob, level: 8 });
const FOLK = [['bulgar', 'm', 'warrior'], ['bulgar', 'f', 'ranger'], ['bulgar', 'm', 'ranger'], ['slav', 'f', 'priest'], ['bulgar', 'm', 'berserker'], ['bulgar', 'f', 'rogue'], ['slav', 'm', 'warrior']], WEAR = ['#8b2f2a', '#c79a52', '#5b6b3c', '#3f5d73'];
const ARMED = [{ weapon: 'sword_1', offhand: 'shield_1', chest: 'leather_chest_1', legs: 'leather_legs_1', head: 'leather_head_1' }, { weapon: 'bow_1', chest: 'leather_chest_1', legs: 'leather_legs_1' }];
const man = (i, o) => { const [race, sex, classId] = FOLK[i % FOLK.length]; return { kind: 'player', race, classId, look: { sex, face: i % 4, hair: 1 + i % 5, beard: sex === 'm' ? 1 + i % 3 : 0, hairColor: WEAR[i % 2] && ['#2f2119', '#3b281c', '#6a4a30'][i % 3], skin: '#e3b48f' }, equip: {}, ...o }; };

export const SCENES = {
  /** Нощ над реката, зора над вала, утро при огъня. */
  nachalo() {
    const c = POIS.ongal, v = POIS.ongal_val, s = POIS.romei_stan;
    return {
      len: 22, day: [0.2, 0.3],
      lines: [[1, 4.6, T('Лето 680. Дунав.')], [5.2, 9, T('Императорът на ромеите дойде с войска и с кораби.')], [9.8, 13.6, T('Зад един вал между две езера чака един народ.')], [14.2, 17.4, T('Няма накъде повече да върви.')], [18, 21.2, T('И ти си с него.')]],
      eye: [up(s.x + 92, s.z + 92, 7), up(s.x + 40, s.z + 76, 8), up(s.x + 2, s.z + 38, 9), up(s.x - 42, s.z - 24, 9), up(v.x + 22, v.z + 40, 5), up(v.x + 6, v.z + 6, 13), up(v.x + 2, v.z - 52, 24), up(c.x + 5, c.z + 40, 8), END],
      look: [up(s.x + 20, s.z + 66, 5), up(s.x - 20, s.z + 40, 5), up(s.x - 20, s.z - 10, 3), up(s.x - 100, s.z - 60, 6), up(v.x, v.z, 5), up(v.x, v.z - 40, 7), up(c.x, c.z, 5), up(c.x, c.z - 16, 3), END],
      cast: [
        ...[[4, 2.2, 0], [6.4, 4.6, -1.7], [1.8, 5.4, 1.9]].map(([x, z, yaw]) => ({ e: roman(), x: s.x + x, z: s.z + z, yaw })),
        ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const k = (i >> 1) * 2.6, d = i & 1 ? 1.1 : -1.1; return { e: roman(), path: [[s.x - 30 + k + d, s.z - 8 + k - d], [s.x - 64 + k + d, s.z - 42 + k - d]], speed: 1.7, at: 3 }; }), // колона към вала
        ...[-7.5, -4.6, 6.4, 9.2].map((x, i) => ({ e: man(i * 2, { equip: ARMED[i % 2] }), x: v.x + x, z: v.z + 2.6, yaw: 0 })),
        ...[0, 1, 2].map((i) => ({ e: man(i + 1, { equip: ARMED[i % 2] }), path: [[v.x + 2 + i * 1.6, v.z - 52 - i * 3], [v.x + 1 + i, v.z - 4]], speed: 4.6, at: 9 })),
      ],
    };
  },
  /** „Викат го от шатра на шатра“: слухът минава през ромейския стан и войската хуква на юг. */
  imperator() {
    const s = POIS.romei_stan, w = POIS.ongal_vishka;
    return {
      len: 17, day: [0.2, 0.27],
      lines: [[0.8, 4.4, T('Краката болят императора. Той отплава с пет кораба към Месемврия.')], [5, 8.4, T('А конниците му решиха, че бяга.')], [9, 12.2, T('Един го извика. После всички.')], [12.8, 16, T('И войската, която нищо не беше победило, побягна сама.')]],
      eye: [up(w.x + 34, w.z + 26, 12), up(w.x + 10, w.z + 48, 10), up(s.x + 6, s.z - 44, 9), up(s.x + 26, s.z - 14, 5), up(s.x + 30, s.z + 12, 6), up(s.x + 24, s.z + 34, 11), END],
      look: [up(w.x - 30, w.z - 40, 0), up(w.x - 40, w.z - 10, 0), up(s.x, s.z, 3), up(s.x + 2, s.z + 6, 2), up(s.x + 14, s.z + 40, 2), up(s.x + 36, s.z + 74, 1), END],
      cast: [
        ...[0, 1, 2].map((i) => ({ e: { ...roman('ongal_konnik') }, path: [[s.x - 26 + i * 6, s.z - 26 - i * 3], [s.x + 4 + i * 3, s.z - 2], [s.x + 40, s.z + 60]], speed: 6.4, at: 4.2 + i * 0.8 })),
        ...Array.from({ length: 16 }, (_, i) => { const a = i * 2.4, r = 5 + (i % 5) * 3.4, x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r; return { e: roman(i % 4 ? 'ongal_stratiot' : 'ongal_podpalvach'), path: [[x, z], [s.x + 14 + (i % 4) * 2.2, s.z + 26 + (i % 3) * 2], [s.x + 44 + (i % 4) * 2.5, s.z + 84 + (i % 5) * 3]], speed: 4.6 + (i % 3) * 0.5, at: 7.4 + (i % 8) * 0.45 }; }),
      ],
    };
  },
  /** Целият народ преминава: конниците отпред, семействата след тях. */
  preminavane() {
    const b = POIS.ongal_brod, n = POIS.noviodunum, dx = n.x - b.x, dz = n.z - b.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, at = (d, k) => [b.x + ux * d - uz * k, b.z + uz * d + ux * k];
    return {
      len: 18, day: [0.24, 0.32],
      lines: [[0.8, 4.4, T('Конете първи. После децата, старите и огънят.')], [5, 8.6, T('Реката, която ги спираше, сега ги носи.')], [9.2, 12.8, T('Отсреща няма дом. Още няма.')], [13.4, 17, T('Но от днес тази земя ще помни кой е минал оттук.')]],
      eye: [up(...at(-34, 16), 6), up(...at(-6, 15), 3.2), up(...at(20, 14), 4), up(...at(48, 26), 14), up(...at(66, 40), 24), END],
      look: [up(...at(-8, 0), 1.4), up(...at(16, 0), 1.3), up(...at(36, 0), 1.6), up(...at(40, 0), 1), up(...at(30, 0), 1), END],
      cast: [
        ...[0, 1, 2, 3, 4, 5].map((i) => ({ e: man(i * 2, { mounted: true, equip: ARMED[i % 2] }), path: [at(-2 - (i >> 1) * 4.5, i & 1 ? 1.7 : -1.7), at(96 - (i >> 1) * 4.5, i & 1 ? 1.7 : -1.7)], speed: 3.1 })),
        ...Array.from({ length: 14 }, (_, i) => { const d = -17 - (i >> 1) * 3.1, k = (i & 1 ? 1.5 : -1.5) + ((i * 7) % 5 - 2) * 0.22; return { e: man(i + 1), path: [at(d, k), at(d + 98, k)], speed: 2.5 }; }),
      ],
    };
  },
};
