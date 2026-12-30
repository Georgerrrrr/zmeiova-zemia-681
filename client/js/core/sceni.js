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
};
