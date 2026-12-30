// Сцените от историята на Онгъла. Изворите: Теофан и Никифор разказват за флота, укреплението, заминаването на императора и бягството; хората в сцените са измислени.
import { T } from '../i18n/index.js';
import { POIS, heightAt } from '../../shared/world.js';
import { OGAN } from '../../shared/nachalo.js';
import { bus, state } from './state.js';

const up = (x, z, h) => [x, Math.max(0, heightAt(x, z)) + h, z], END = [0, 0, 0];
const roman = (mob = 'ongal_stratiot') => ({ kind: 'mob', mob, level: 8 });
const FOLK = [['bulgar', 'm', 'warrior'], ['bulgar', 'f', 'ranger'], ['bulgar', 'm', 'ranger'], ['slav', 'f', 'priest'], ['bulgar', 'm', 'berserker'], ['bulgar', 'f', 'rogue'], ['slav', 'm', 'warrior']], WEAR = ['#8b2f2a', '#c79a52', '#5b6b3c', '#3f5d73'];
const ARMED = [{ weapon: 'sword_1', offhand: 'shield_1', chest: 'leather_chest_1', legs: 'leather_legs_1', head: 'leather_head_1' }, { weapon: 'bow_1', chest: 'leather_chest_1', legs: 'leather_legs_1' }];
const HOME = [{ chest: 'cloth_chest_1', legs: 'cloth_legs_1', feet: 'cloth_feet_1', cape: 'cape_1' }, { chest: 'start_quilt', legs: 'start_pants', feet: 'start_shoes' }, { chest: 'start_robe', legs: 'on_legs_cloth', feet: 'start_shoes', cape: 'on_cape' }, { chest: 'start_goatskin', legs: 'leather_legs_1', feet: 'leather_feet_1' }]; // хора на път: ничий не е въоръжен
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
  /** Нощ. Рогът, огньовете по вала, ромеите с факли отдолу; камерата слиза при героя. */
  n_nachalo() {
    const v = POIS.ongal_val, p = state.pos, F = [-30, -20, -10, 10, 20, 30]; let lit = 0, blown = 0;
    return {
      len: 9, day: [0.915, 0.93], lines: [[0.5, 3.2, T('Рогът! Ромеите са под вала.')], [4, 7, T('Огньовете пламнаха един след друг.')]],
      eye: [up(v.x + 34, v.z + 58, 9), up(v.x + 20, v.z + 34, 6), up(v.x - 6, v.z + 12, 8.5), up(v.x - 2, v.z - 16, 7), END],
      look: [up(v.x, v.z + 4, 3), up(v.x - 6, v.z, 4), up(v.x + 4, v.z - 14, 2), [p.x, p.y + 1.4, p.z], END],
      cast: [
        ...F.map((x, i) => ({ e: man(i, { equip: ARMED[i % 2] }), x: v.x + x + 1.6, z: v.z + 1.4, yaw: 0 })),
        ...Array.from({ length: 10 }, (_, i) => ({ e: roman(i % 3 ? 'ongal_stratiot' : 'ongal_podpalvach'), path: [[v.x - 22 + i * 5.2, v.z + 62 + (i % 3) * 5], [v.x - 14 + i * 3.4, v.z + 22 + (i % 2) * 3]], speed: 4.6, at: 0.2 + (i % 4) * 0.35 })),
        ...[0, 1, 2].map((i) => ({ e: man(i + 2, { equip: ARMED[i % 2] }), path: [[p.x - 5 + i * 5, p.z - 12 - i * 2], [v.x - 5 + i * 5, v.z - 2.5]], speed: 5, at: 3 + i * 0.4 })),
      ],
      tick(dt, t, ents) {
        const V = ents.vfx, R = Math.random; if (!blown && t > 0.25) { blown = 1; try { globalThis.__game?.audio?.play?.('boss_spawn', null, { gain: 0.8 }); } catch { /* без звук */ } }
        lit = Math.min(F.length, Math.floor((t - 0.7) / 0.42) + 1); for (let i = 0; i < lit; i++) { const x = v.x + F[i], z = v.z + 1.2, y = Math.max(0, heightAt(x, z)) + 0.2, a = Math.min(1, (t - 0.7 - i * 0.42) * 2); for (let n = dt * 24 + R(); n >= 1; n--) V.emit(x + (R() - 0.5) * 0.8, y + 0.1, z + (R() - 0.5) * 0.8, 0.15, 1.2 + R() * 1.4, 0, V.SP.flame, R() < 0.5 ? '#ff7a24' : '#ffb84a', (0.6 + R() * 0.5) * a, 0.12, 0.6 + R() * 0.5, { a: 0.85 }); if (R() < dt * 5) V.emit(x, y + 1, z, 0.4, 2, 0, V.SP.glow, '#ffb060', 0.09, 0.03, 1.8, {}); if (R() < dt * 2) V.emit(x, y + 1, z, 0, 0, 0, V.SP.glow, '#ff8a30', 3.4, 3.8, 0.7, { a: 0.20 }); }
        if (t > 1.6 && R() < dt * 4.5) { const x = v.x + (R() - 0.5) * 50, z = v.z + 46, y = Math.max(0, heightAt(x, z)) + 1.6; for (let k = 0; k < 5; k++) V.emit(x, y - k * 0.12, z + k * 0.3, (R() - 0.5) * 0.4, 13.2, -24, V.SP.flame, k ? '#ff8a30' : '#ffd080', 0.34 - k * 0.05, 0.12, 2.3, { g: 10.5 }); } // запалени стрели
        for (let i = 0; i < 10; i += 2) { const o = ents._ents.get('scena' + (F.length + i)); if (o && R() < dt * 26) { const g = o.g.position; V.emit(g.x + 0.35, g.y + 2.1, g.z, 0, 0.9, 0, V.SP.flame, '#ff9a3c', 0.34, 0.08, 0.45, { a: 0.9 }); } }
        if (lit) ents.stage.light(v.x + F[Math.min(lit, 3)], Math.max(0, heightAt(v.x, v.z)) + 3, v.z + 3, 60, '#ff8a3c');
      },
      stop(ents) { ents.stage.dark(); },
    };
  },
  /** Змеицата минава ниско над главите. Камерата остава на играча. */
  n_zmeitsa: () => ({ free: true, run: (ents) => ents.stage.flyby() }),
  /** Излюпването, през рамото на героя: първото лице, което змейчето вижда, е неговото. */
  n_izlyupvane() {
    const y = Math.max(0, heightAt(OGAN.x, OGAN.z)), p = state.pos; let a = Math.atan2(p.x - OGAN.x, p.z - OGAN.z); if (Math.hypot(p.x - OGAN.x, p.z - OGAN.z) < 0.6) a = 0.5; const at = (d, h, w = 0) => [OGAN.x + Math.sin(a + w) * d, Math.max(y, heightAt(OGAN.x + Math.sin(a + w) * d, OGAN.z + Math.cos(a + w) * d)) + h, OGAN.z + Math.cos(a + w) * d], c = (h) => [OGAN.x, y + h, OGAN.z];
    return {
      len: 9, day: [0.80, 0.83], lines: [], ease: 0.05, ks: [0, 0.16, 0.36, 0.56, 0.84, 1],
      eye: [at(2.6, 1.15, 0.75), at(1.75, 0.62, 0.62), at(1.45, 0.50, 0.42), at(1.28, 0.42, 0.20), at(1.36, 0.44, 0.10), END], look: [c(0.30), c(0.24), c(0.26), c(0.29), c(0.30), END],
      tick: (dt, t, ents) => ents.setSelfHidden?.(state.me?.id, t < 8),
      start: (ents) => { ents.setSelfHidden?.(state.me?.id, true); ents.stage.hatch({ yaw: a, tint: state.me?.zmeyche?.tint | 0 }); }, stop: (ents) => { ents.stage.hatchEnd(); ents.setSelfHidden?.(state.me?.id, false); },
      after: () => { if (state.me?.zmeyche && !state.me.zmeyche.name) bus.emit('zmeycheIme'); },
    };
  },
  /** Змеицата каца до героя и навежда крило; щом я възседне, камерата се връща зад него. */
  n_polet() {
    const p = state.pos, yaw = p.yaw || 0, at = (f, s, h) => up(p.x + Math.sin(yaw) * f + Math.cos(yaw) * s, p.z + Math.cos(yaw) * f - Math.sin(yaw) * s, h);
    return { len: 7.2, lines: [[4.6, 6.8, T('Дръж се здраво.')]], eye: [at(7, 9, 1.6), at(8.5, 7.5, 1.5), at(8, 5, 1.8), at(2, 9, 3.2), END], look: [at(-6, 0, 9), at(-1, 0, 4), at(1, 0, 3), at(0, 0, 3.4), END] };
  },
};
