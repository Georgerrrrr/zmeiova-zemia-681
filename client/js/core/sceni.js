// Сцените от историята на Онгъла. Изворите: Теофан и Никифор разказват за флота, укреплението, заминаването на императора и бягството; хората в сцените са измислени.
import { T } from '../i18n/index.js';
import { POIS, TOWN_LAYOUT, heightAt } from '../../shared/world.js';
import { OGAN } from '../../shared/nachalo.js';
import { bus, state } from './state.js';
import { landingNow } from './kacane.js';
import { torch } from '../render/entities-scena.js';
import { PARVA } from '../render/entities-ezda.js';
import { PAD, DAH, padAt, wayAt } from '../render/entities-padane.js';

const up = (x, z, h) => [x, Math.max(0, heightAt(x, z)) + h, z], END = [0, 0, 0];
const roman = (mob = 'ongal_stratiot') => ({ kind: 'mob', mob, level: 8 });
const FOLK = [['bulgar', 'm', 'warrior'], ['bulgar', 'f', 'ranger'], ['bulgar', 'm', 'ranger'], ['slav', 'f', 'priest'], ['bulgar', 'm', 'berserker'], ['bulgar', 'f', 'rogue'], ['slav', 'm', 'warrior']], WEAR = ['#8b2f2a', '#c79a52', '#5b6b3c', '#3f5d73'];
const ARMED = [{ weapon: 'sword_1', offhand: 'shield_1', chest: 'leather_chest_1', legs: 'leather_legs_1', head: 'leather_head_1' }, { weapon: 'bow_1', chest: 'leather_chest_1', legs: 'leather_legs_1' }];
const HOME = [{ chest: 'cloth_chest_1', legs: 'cloth_legs_1', feet: 'cloth_feet_1', cape: 'cape_1' }, { chest: 'start_quilt', legs: 'start_pants', feet: 'start_shoes' }, { chest: 'start_robe', legs: 'on_legs_cloth', feet: 'start_shoes', cape: 'on_cape' }, { chest: 'start_goatskin', legs: 'leather_legs_1', feet: 'leather_feet_1' }]; // хора на път: ничий не е въоръжен
const man = (i, o) => { const [race, sex, classId] = FOLK[i % FOLK.length]; return { kind: 'player', race, classId, look: { sex, face: i % 4, hair: 1 + i % 5, beard: sex === 'm' ? 1 + i % 3 : 0, hairColor: WEAR[i % 2] && ['#2f2119', '#3b281c', '#6a4a30'][i % 3], skin: '#e3b48f' }, equip: {}, ...o }; };

/** Железните кошове с огън по вала (render/world-nachalo.js ги строи на същите места). */
const BASKETS = TOWN_LAYOUT.filter((p) => p.poi === 'ongal_val' && p.t === 'palisade' && Math.round((p.x - POIS.ongal_val.x + 900) / 9) % 2 === 0).map((p) => ({ x: p.x + 4.4, y: heightAt(p.x + 4.4, p.z - 0.75) + 5.6, z: p.z - 0.75 }));
const cry = (name, pos, o) => { try { globalThis.__game?.audio?.play?.(name, pos, o); } catch { /* без звук */ } };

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
  /** Верегава: от юг, над реката и гората, до огнището на рода. */
  veregava() {
    const c = POIS.veregava;
    return {
      len: 13, day: [0.22, 0.3],
      lines: [[0.8, 4.2, T('Лето 680. Под Хемус минава стар проход.')], [4.8, 8, T('Един род го пази, откакто се помни.')], [8.6, 11.8, T('Това е твоят род.')]],
      eye: [up(c.x - 190, c.z + 330, 40), up(c.x - 120, c.z + 250, 28), up(c.x - 40, c.z + 180, 20), up(c.x + 40, c.z + 105, 15), up(c.x + 30, c.z + 60, 9), END],
      look: [up(c.x - 60, c.z + 200, 6), up(c.x - 10, c.z + 130, 6), up(c.x, c.z + 40, 6), up(c.x, c.z, 5), up(c.x, c.z, 3), END],
      cast: [0, 1, 2].map((i) => ({ e: man([3, 6, 3][i]), path: [[c.x + 6 + i * 2, c.z + 62 + i * 3], [c.x + 2 + i, c.z + 22]], speed: 1.6, at: 4 })),
    };
  },
  /** „Викат го от шатра на шатра“: слухът минава през ромейския стан и войската хуква към корабите. */
  imperator() {
    const s = POIS.romei_stan;
    return {
      len: 17, day: [0.22, 0.28],
      lines: [[0.8, 4.4, T('Краката болят императора. Той отплава с пет кораба към Месемврия.')], [5, 8.4, T('А конниците му решиха, че бяга.')], [9, 12.2, T('Един го извика. После всички.')], [12.8, 16, T('И войската, която нищо не беше победило, побягна сама.')]],
      eye: [up(s.x + 34, s.z + 44, 6), up(s.x + 32, s.z + 30, 6), up(s.x + 20, s.z + 20, 3.4), up(s.x + 3, s.z + 24, 2.2), up(s.x - 2, s.z + 31, 1.9), up(s.x - 1, s.z + 36, 2.4), END],
      look: [up(s.x - 20, s.z + 66, 1), up(s.x - 24, s.z + 50, 1), up(s.x - 2, s.z - 2, 1.6), up(s.x - 5, s.z + 6, 1.4), up(s.x - 6, s.z + 14, 1.4), up(s.x - 8, s.z + 22, 1.2), END],
      cast: [
        ...[0, 1, 2].map((i) => ({ e: roman('ongal_konnik'), path: [[s.x - 26 + i * 6, s.z - 26 - i * 3], [s.x + 4 + i * 3, s.z - 2], [s.x + 60, s.z + 30]], speed: 6.4, at: 3.6 + i * 0.8 })),
        ...Array.from({ length: 18 }, (_, i) => { const a = i * 2.4, r = 5 + (i % 5) * 3.2, x = s.x - 4 + Math.sin(a) * r, z = s.z + Math.cos(a) * r; return { e: roman(i % 4 ? 'ongal_stratiot' : 'ongal_podpalvach'), yaw: a, path: [[x, z], [s.x - 8 + (i % 4) * 1.8, s.z + 30 + (i % 3) * 2], [s.x - 11 + (i % 6) * 2.6, s.z + 50 + (i % 3) * 1.6]], speed: 4.4 + (i % 3) * 0.5, at: 5.4 + (i % 9) * 0.45 }; }),
      ],
    };
  },
  /** Целият народ минава плиткия брод: конниците отпред, семействата след тях. */
  preminavane() {
    const b = POIS.ongal_brod, n = POIS.noviodunum, X = n.x + 30, Z = b.z - 26, at = (d, k) => [X + k - d * 0.07, Z + d]; // линията през плитката вода западно от селцето при брода
    return {
      len: 18, day: [0.26, 0.33],
      lines: [[0.8, 4.4, T('Конете първи. После децата, старите и огънят.')], [5, 8.6, T('Реката, която ги спираше, сега ги носи.')], [9.2, 12.8, T('Отсреща няма дом. Още няма.')], [13.4, 17, T('Но от днес тази земя ще помни кой е минал оттук.')]],
      eye: [up(...at(34, -9), 2.4), up(...at(48, -9), 2.2), up(...at(60, -8), 2.4), up(...at(68, -9), 3.2), up(...at(78, -14), 7), END],
      look: [up(...at(22, 0), 1.6), up(...at(38, 1), 1.4), up(...at(50, 1), 1.2), up(...at(54, 1), 1), up(...at(50, 1), 1), END],
      cast: [
        ...[0, 1, 2, 3, 4, 5].map((i) => ({ e: man(i * 2, { mounted: true, equip: ARMED[i % 2] }), path: [at(34 - (i >> 1) * 5, i & 1 ? 1.7 : -1.7), at(112 - (i >> 1) * 5, i & 1 ? 1.7 : -1.7)], speed: 3 })),
        ...Array.from({ length: 18 }, (_, i) => { const d = 19 - (i >> 1) * 2.6, k = (i & 1 ? 1.4 : -1.4) + ((i * 7) % 5 - 2) * 0.24; return { e: i % 6 === 1 ? { kind: 'mob', mob: 'putnik_irna', level: 1 } : i % 6 === 4 ? { kind: 'mob', mob: 'putnik_malka', level: 1 } : man(i + 1, { equip: HOME[i % HOME.length] }), path: [at(d, k), at(d + 96, k)], speed: 2.5 }; }),
      ],
    };
  },
  // ---------- първите 30 минути: измислица върху истинската обсада ----------
  /** Нощ. Отвън, между ромеите: факлите им вървят нагоре, а огньовете по вала избухват един след друг. После отвътре: назад през портата, до героя. */
  n_nachalo() {
    const MEN = 6; // своите в списъка са първи, после ромеите
    const v = POIS.ongal_val, p = state.pos, low = state.settings?.quality === 'low', N = low ? 6 : 12, v0 = Math.max(0, heightAt(v.x, v.z)); let rang = 0;
    const F = BASKETS.slice().sort((a, b) => Math.abs(a.x - v.x) - Math.abs(b.x - v.x)), at = (x, z, h) => up(v.x + x, v.z + z, h), mid = [(v.x + p.x) / 2, p.y + 2.5, (v.z + p.z) / 2];
    return {
      len: 8, wait: 3, day: [0.925, 0.93], hold: true, lines: [[0.5, 3.3, T('Рогът! Ромеите са под вала.')], [4.6, 7.4, T('Портата е отворена. Някой трябва да застане на нея.')]],
      shots: [ // рогът при портата; ромеите от тъмното; пак при своите, зад героя
        { to: 3.4, ease: 0.2, eye: [at(1.5, 1.9, 1.5), at(0.7, 1.7, 1.55), at(-0.1, 1.3, 1.6)], look: [at(-1.7, -2.1, 1.7), at(-1.8, -2.1, 1.75), at(-2.0, -2.1, 1.8)] },
        { to: 6.1, ease: 0.2, eye: [at(1.2, 66, 1.2), at(0.6, 62.5, 1.4), at(-0.4, 58, 2.1)], look: [at(-2, 20, 6), at(0, 8, 5), at(1, 2, 4.5)] },
        { to: 8, ease: 0.2, eye: [at(-3.2, -6.2, 2.0), at(-2.4, -7.4, 2.5), END], look: [at(0.6, 4, 1.6), at(0.6, 4, 1.5), END], ks: [0, 0.4, 1] },
      ],
      cast: [
        { e: man(4, { equip: { chest: 'leather_chest_1', legs: 'leather_legs_1', cape: 'cape_1' } }), x: v.x - 2.3, z: v.z - 2.2, yaw: 0.1 },
        ...[[-0.7, -3.4], [1.6, -2.4], [3.0, -1.6]].map(([x, z], i) => ({ e: man(i * 2, { equip: ARMED[i & 1] }), x: v.x + x, z: v.z + z, yaw: 0 })),
        ...[0, 1].map((i) => ({ e: man(i * 2, { equip: ARMED[1 - i] }), path: [[v.x + 7 + i * 1.6, v.z - 13 - i * 2], [v.x + 4.4 + i * 1.5, v.z - 1.8 - i]], speed: 5, at: 0.4 + i * 0.5 })),
        ...Array.from({ length: N }, (_, i) => { const s = i & 1 ? 1 : -1, r = i >> 1, x = s * (2.3 + (r % 3) * 2.1 + (r > 2 ? 0.9 : 0)), z = 55 + r * 2.2 + (i % 3) * 0.5; return { e: roman(i % 4 ? 'ongal_stratiot' : 'ongal_podpalvach'), path: [[v.x + x * 1.3, v.z + z], [v.x + x, v.z + 24 + r * 2.6]], speed: 4.3 + (i % 3) * 0.15, at: 3.1, rest: 'idle' }; }),
      ],
      start(ents) { ents.stage.horn('scena0'); },
      tick(dt, t, ents) {
        const V = ents.vfx, R = Math.random, k = low ? 0.5 : 1;
        F.forEach((b, i) => { const a = t - 0.9 - i * 0.3; if (a < 0) return; const w = Math.exp(-a * 0.9), y = b.y; if (i >= rang) { rang = i + 1; if (i % 3 === 0) cry('hit_fire', b, { gain: 0.7 }); V.emit(b.x, y + 0.5, b.z, 0, 0, 0, V.SP.glow, '#ff9a40', 2, 9, 0.5, { a: 0.5 }); for (let n = 0; n < 14 * k; n++) V.emit(b.x, y, b.z, (R() - 0.5) * 3, 2 + R() * 4, (R() - 0.5) * 3, V.SP.glow, '#ffb060', 0.12, 0.03, 1.2 + R(), { g: 2.5 }); }
          for (let n = dt * 30 * k * w + R(); n >= 1; n--) V.emit(b.x + (R() - 0.5) * 0.5, y + 0.1, b.z + (R() - 0.5) * 0.5, 0.3, 2.2 + R() * 2, 0, V.SP.flame, R() < 0.5 ? '#ff7a24' : '#ffb84a', 0.9 + 1.3 * w, 0.2, 0.55 + R() * 0.4, { a: 0.85 }); });
        for (let i = 0; i < N; i++) if (i % 3 !== 2) torch(ents, 'scena' + (i + MEN), dt * k); const A = ents._ents.get('scena' + MEN)?.g.position; if (t > 6.1) ents.stage.hornEnd(); if (t > 3.4 && t < 6.1 && A) ents.stage.light(v.x, A.y + 2.6, A.z - 1, 34 * (0.9 + 0.1 * Math.sin(t * 23)), '#ff9548'); else ents.stage.light(v.x + 1.6, v0 + 3.0, v.z + 1.2, 13, '#ffa45c');
      },
      stop(ents) { ents.stage.hornEnd(); ents.stage.dark(); },
    };
  },
  /** Змеицата минава ниско над главите. Камерата остава на играча: сцената само я побутва нагоре. */
  n_zmeitsa: () => ({ free: true, run: (ents) => ents.stage.flyby(ents) }),
  /** Ромеите свалят змеицата: минава над героя, залпът, губи височина, удря земята. */
  n_padane() {
    const at = (f, s, h) => padAt(heightAt, f, s, h), G = padAt(heightAt, 0, 0, 0)[1], air = (t, f, s, h) => { const [a, b, c] = wayAt(t), p = at(a + f, b + s, 0); return [p[0], G + c + h, p[2]]; };
    return {
      len: PAD.end, hold: true, day: [0.34, 0.36], lines: [[3.0, 5.6, T('Ромеите! Стрелят по нея!')], [10.9, 13.4, T('Тя падна отвъд стана. Още диша.')]],
      shots: [
        { to: 2.6, ease: 0.05, eye: [at(-96, 20, 2.2), at(-95, 20, 2.2)], look: [air(0.1, 0, 0, 0), air(1.3, 0, 0, 0), air(2.6, 0, 0, 0)] },
        { to: 5.4, ease: 0.05, eye: [air(2.6, 12, -17, 2), air(4.0, 11, -15, 3), air(5.4, 12, -15, 5)], look: [air(2.6, 0, 2, 0), air(4.0, 0, 2, 0), air(5.4, 0, 1, 0)] },
        { to: 8.3, ease: 0.05, eye: [at(4, -30, 3), at(5, -27, 2.4)], look: [air(5.4, 0, 0, 0), air(6.8, 0, 0, 0), air(8.3, 0, 0, 1)] },
        { to: 11.6, ease: 0.08, eye: [at(17, 9, 1.0), at(17, 9, 1.1), at(16, 9.5, 1.5)], look: [at(-10, 0, 5), at(-3, 0, 2), at(1, 0, 1.4)], ks: [0, 0.3, 1] },
        { to: PAD.end, ease: 0.2, eye: [at(12, 8, 2.2), at(20, 10, 5), END], look: [at(1, 1, 1.4), at(2, 1, 1.5), END] },
      ],
      cast: Array.from({ length: 10 }, (_, i) => { const p = at(-60 + i * 4.6, 52 + (i % 3) * 2.4, 0); return { e: roman(i % 3 ? 'ongal_stratiot' : 'ongal_podpalvach'), x: p[0], z: p[2], yaw: Math.atan2(G && at(-40, 0, 0)[0] - p[0], at(-40, 0, 0)[2] - p[2]) }; }),
      tick: (dt, t, ents) => ents.stage.padane.fall(t, dt),
    };
  },
  /** Последният ѝ дъх: поглежда героя, вдига крило, побутва яйцето и затваря очи. */
  n_dah() {
    const at = (f, s, h) => padAt(heightAt, f, s, h);
    return {
      len: DAH.end, hold: true, day: [0.36, 0.38], lines: [[2.8, 5.2, T('Под крилото ѝ нещо свети.')], [6.6, 9.0, T('Последното яйце. Дава го на теб.')]],
      shots: [
        { to: 2.6, ease: 0.1, eye: [at(10.4, 5.4, 1.2), at(9.2, 4.9, 1.05)], look: [at(6.8, 2.2, 0.8), at(6.8, 2.2, 0.8)] },
        { to: 5.2, ease: 0.1, eye: [at(10.6, 10, 2.2), at(9.6, 9, 1.6)], look: [at(4.2, 2.4, 1.2), at(4.8, 3.0, 0.8)] },
        { to: 9.0, ease: 0.1, eye: [at(10.6, 6.9, 0.9), at(10.2, 6.5, 0.8)], look: [at(6.9, 3.4, 0.6), at(7.2, 3.7, 0.5)] },
        { to: 11.3, ease: 0.1, eye: [at(8.9, 4.6, 1.05), at(8.6, 4.4, 1.0)], look: [at(7.0, 2.5, 0.8), at(7.0, 2.5, 0.8)] },
        { to: DAH.end, ease: 0.2, eye: [at(12, 9, 3), END], look: [at(5, 2, 1), END] },
      ],
      tick: (dt, t, ents) => ents.stage.padane.breath(t, dt),
    };
  },
  /** Излюпването, през рамото на героя: първото лице, което змейчето вижда, е неговото. */
  n_izlyupvane() {
    const y = Math.max(0, heightAt(OGAN.x, OGAN.z)), p = state.pos; let a = Math.atan2(p.x - OGAN.x, p.z - OGAN.z); if (Math.hypot(p.x - OGAN.x, p.z - OGAN.z) < 0.6) a = 4.7; a = (a + Math.PI * 2) % (Math.PI * 2); if (a < 4.2 || a > 6.0) a = a > 1.95 && a < 4.2 ? 4.2 : 6.0; /* откъм юртите огънят е нисък и нищо не закрива яйцето */ const at = (d, h, w = 0) => [OGAN.x + Math.sin(a + w) * d, Math.max(y, heightAt(OGAN.x + Math.sin(a + w) * d, OGAN.z + Math.cos(a + w) * d)) + h, OGAN.z + Math.cos(a + w) * d], c = (h) => [OGAN.x, y + h, OGAN.z];
    return {
      len: 9.6, day: [0.82, 0.84], hold: true, lines: [],
      shots: [ // приближаване към яйцето; после на височината на очите му, право в тях; накрая назад към героя
        { to: 6.5, ease: 0.05, ks: [0, 0.22, 0.50, 0.78, 1], eye: [at(2.5, 1.05, 0.7), at(1.75, 0.66, 0.55), at(1.22, 0.52, 0.36), at(1.16, 0.56, 0.14), at(1.24, 0.54, 0.05)], look: [c(0.32), c(0.28), c(0.32), c(0.49), c(0.46)] },
        { to: 9.0, ease: 0.2, eye: [at(1.18, 0.46, 0.04), at(0.98, 0.43, 0)], look: [c(0.37), c(0.38)] },
        { to: 9.6, ease: 0.2, eye: [at(0.98, 0.43, 0), END], look: [c(0.38), END] },
      ],
      tick: (dt, t, ents) => ents.setSelfHidden?.(state.me?.id, t < 9.2),
      start: (ents) => { ents.setSelfHidden?.(state.me?.id, true); ents.stage.hatch({ yaw: a, tint: state.me?.zmeyche?.tint | 0 }); }, stop: (ents) => { ents.stage.hatchEnd(); ents.setSelfHidden?.(state.me?.id, false); },
      after: () => { if (state.me?.zmeyche && !state.me.zmeyche.name) bus.emit('zmeycheIme'); },
    };
  },
  /** Първото качване: пораслото змейче идва само, навежда чело под дланта му, ляга и го кани; после двамата излитат. */
  yazda_parva() {
    const ents = globalThis.__game.ents, K = ents.ezda.parva(state.me?.id), T1 = PARVA; if (!K) return { free: true, run() {} }; const { at, air, rise } = K, fly = (t, f, s, h) => { const r = rise(t - T1.leap); return air(r.f + f, 1.4 + s, r.h + h); };
    return {
      len: T1.end, lines: [[T1.leap + 0.35, T1.end - 0.3, T('Дръж се здраво.')]],
      shots: [ // идва към него; челото под дланта; ляга и чака; крилете се отварят; нагоре
        { to: T1.bow - 0.1, ease: 0.15, eye: [at(2.0, -1.0, 1.75), at(1.75, -0.95, 1.65)], look: [at(-3.4, 0.2, 1.1), at(-1.8, 0.1, 1.2)] },
        { to: T1.rise + 0.15, ease: 0.2, eye: [at(-0.55, -2.5, 1.35), at(-0.75, -2.05, 1.25)], look: [at(-0.75, 0, 1.12), at(-0.72, 0, 1.1)] },
        { to: T1.on + 0.2, ease: 0.2, eye: [at(3.3, -1.9, 1.7), at(3.0, -1.4, 1.55)], look: [at(0.2, 0.7, 0.95), at(0.2, 1.0, 1.25)] },
        { to: T1.leap + 0.75, ease: 0.15, eye: [at(5.6, 0.3, 1.0), at(5.9, 0.5, 0.8)], look: [at(0.4, 1.4, 1.5), air(1.2, 1.4, 2.6)], },
        { to: T1.end, ease: 0.12, eye: [fly(T1.leap + 0.75, -5.4, -2.2, 1.9), fly(T1.end - 0.7, -5.8, -0.6, 2.4), END], look: [fly(T1.leap + 0.75, 1.5, 0, 1.4), fly(T1.end - 0.7, 3, 0, 1.6), END], ks: [0, 0.62, 1] },
      ],
      tick: (dt, t, e) => e.ezda.parvaAt(t, (p) => bus.emit('yazdaIzlita', p)),
      stop: (e) => { e.ezda.parvaEnd(); bus.emit('yazdaParvaKraj', {}); },
    };
  },
  /** Змеицата каца до героя и навежда крило; той тича до него и се качва, после камерата застава зад тях. */
  n_polet() {
    const L = landingNow(state.pos), P = L.from, S = Math.sin(L.yaw), C = Math.cos(L.yaw), side = (P.x - L.x) * C - (P.z - L.z) * S > 0 ? 1 : -1, d = Math.hypot(P.x - L.x, P.z - L.z) || 1, ux = (P.x - L.x) / d, uz = (P.z - L.z) / d;
    const at = (f, s, h) => up(L.x + S * f + C * s * side, L.z + C * f - S * s * side, h), by = (k, w, h) => up(P.x + ux * k - uz * w, P.z + uz * k + ux * w, h);
    return { len: 7.4, lines: [[4.7, 7, T('Дръж се здраво.')]], shots: [
      { to: 2.95, ease: 0.2, eye: [by(4.6, 1.6, 1.5), by(4.9, 1.8, 1.4), by(5.2, 2.1, 1.3)], look: [at(-24, 0, 22), at(-8, 0, 9), at(0, 0, 4)] },
      { to: 7.4, ease: 0.16, eye: [at(10.5, 12, 1.5), at(11, 12.5, 1.6), at(4, 18, 4), END], look: [at(1, 2, 2.4), at(1, 0, 3.2), at(2, 0, 5), END], ks: [0, 0.42, 0.68, 1] }] };
  },
};
