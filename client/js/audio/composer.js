// Генеративна музика в български размери и ладове. Чиста функция: (тема, номер, зърно) → готов стерео откъс.
// Мелодиите са оригинални, в духа на съответните хора и безмензурни песни.
import { SR, rngOf, hashStr, reverb, softLimit, rmsOf, biquad, mtof } from './dsp.js';
import { composeHoro } from './horo.js';
import { play, drone, pluck, drum, bell, mix } from './instruments.js';

const SCALES = {
  dorian: [0, 2, 3, 5, 7, 9, 10], minor: [0, 2, 3, 5, 7, 8, 10], hijaz: [0, 1, 4, 5, 7, 8, 10], hijaz6: [0, 1, 4, 5, 7, 9, 10],
  phryg: [0, 1, 3, 5, 7, 8, 10], mixo: [0, 2, 4, 5, 7, 9, 10], penta: [0, 3, 5, 7, 10], pentaMaj: [0, 2, 4, 7, 9],
};
/*
 * p: секунди за единица време; m: групи в такта; root: MIDI тоника на мелодията; ph: фрази от по 4 такта
 * (число = степен, '-' = задържане, '.' = пауза, '*' = форшлаг); perc: рисунък на тъпана по нива; form: последователност
 * [фраза, водещ, втори глас, ниво на ударните, тамбура 0/1, фон].
 */
export const THEMES = {
  // „Земята на Аспарух“: спокойна ръченица
  ludogorie: { p: 0.21, m: [2, 2, 3], scale: 'dorian', root: 69, loud: 0.075, wet: 0.3, drone: 'gaida',
    ph: { A: ['4* - 3 4 2 - - | 3 - 2 1 0 - - | 2 - 3 4 5 4 3 | 2 - 1 2 0 - -', '0 - 2 3 4 - - | 5 4 3 4 2 - - | 3 - 2 3 1 - 2 | 1 0 -1 1 0 - -'],
      B: ['7* - 6 5 4 - - | 5 - 4 3 4 - - | 4 5 4 3 2 - 3 | 1 - 2 1 0 - -', '4 5 6 - 7 - - | 6 5 4 5 4 - - | 3 4 3 2 1 - 2 | 3 2 1 - 0 - -'] },
    perc: ['', 'D . . . d . .', 'D . t . D . s', 'D . t s D t s'],
    form: [['-', '', '', 0, 1, 'throat'], ['A', 'kaval', '', 1, 1, ''], ['A', 'kaval', 'gadulka', 1, 1, ''], ['B', 'gadulka', '', 1, 1, ''], ['-', '', '', 1, 1, ''], ['A', 'gaida', '', 2, 1, ''], ['B', 'gaida', 'gadulka', 2, 1, ''], ['B', 'kaval', '', 0, 1, 'throat']] },
  // Черноморие: дайчово 9/8, светло
  coast: { p: 0.2, m: [2, 2, 2, 3], scale: 'mixo', root: 67, loud: 0.07, wet: 0.36, drone: '',
    ph: { A: ['2 - 3 4 4 - 5 4 3 | 2 - 1 2 0 - - - - | 1 - 2 3 3 - 4 3 2 | 1 - 0 1 0 - - - -', '4* - - 5 6 - 5 4 - | 4 - 3 2 3 - - - - | 3 - 2 1 2 - 3 2 1 | 0 - -1 1 0 - - - -'],
      B: ['7 - 6 5 6 - - 5 4 | 5 - 4 3 4 - - - - | 4 - 3 2 3 - 4 3 2 | 1 - 2 1 0 - - - -'] },
    perc: ['', 'd . . . . . d . .', 'D . s . D . s t .', 'D . t . D . t t s'],
    form: [['-', '', '', 0, 1, 'bass'], ['A', 'kaval', '', 1, 1, ''], ['B', 'kaval', '', 1, 1, 'choir'], ['-', '', '', 1, 1, ''], ['A', 'gadulka', 'kaval', 2, 1, ''], ['B', 'gadulka', '', 1, 1, 'choir']] },
  // Дунавска равнина: широк 7/8 (3+2+2)
  danube: { p: 0.27, m: [3, 2, 2], scale: 'minor', root: 67, loud: 0.07, wet: 0.36, drone: '',
    ph: { A: ['0 - - 2 - 3 - | 4* - - 3 - 2 - | 3 - - 2 - 1 - | 0 - - - - - -', '4 - 5 4 - 3 - | 2 - 3 4 - - - | 3 - 2 1 - 2 - | 0 - - - - - -'],
      B: ['7* - - 6 - 5 - | 6 - 5 4 - - - | 5 - 4 3 - 2 - | 1 - 2 0 - - -'] },
    perc: ['', 'd . . . . s .', 'D . . s . t .', 'D . s t . t .'],
    form: [['-', '', '', 0, 1, 'men'], ['A', 'gadulka', '', 0, 1, 'men'], ['A', 'gadulka', 'kaval', 1, 1, ''], ['B', 'kaval', '', 1, 1, 'choir'], ['A', 'gadulka', '', 1, 1, ''], ['B', 'gadulka', 'kaval', 2, 1, 'choir']] },
  // Стара планина: копаница 11/8
  balkan: { p: 0.168, m: [2, 2, 3, 2, 2], scale: 'hijaz', root: 69, loud: 0.078, wet: 0.32, drone: 'gaida',
    ph: { A: ['0 1 2 - 3* - 2 1 2 - - | 2 3 4 - 3 - 2 1 2 - - | 4 - 3 2 3 - 2 1 2 1 - | 0 - 1 2 1 - 0 -1 0 - -', '4* - 4 5 4 - 3 2 3 - - | 3 - 3 4 3 - 2 1 2 - - | 2 3 2 1 2 - 3 2 1 - - | 1 - 0 -1 0 - - - 0 - -'],
      B: ['7* - 6 7 5 - - 4 5 - - | 5 - 4 5 4 - - 3 4 - - | 4 5 4 3 2 - - 3 4 3 - | 2 - 1 2 1 - 0 -1 0 - -'] },
    perc: ['', 'd . . . d . . . . . .', 'D . s . D . t . D . s', 'D . t . D t s . D . t'],
    form: [['-', '', '', 1, 1, 'bass'], ['A', 'gaida', '', 1, 1, ''], ['A', 'gaida', 'gadulka', 2, 1, ''], ['-', '', '', 1, 1, 'horn'], ['B', 'kaval', '', 1, 1, ''], ['B', 'gaida', 'gadulka', 2, 1, ''], ['A', 'gadulka', '', 1, 1, 'horn']] },
  // Тракия: право хоро 6/8, хиджаз
  thrace: { p: 0.2, m: [3, 3], scale: 'hijaz6', root: 67, loud: 0.074, wet: 0.32, drone: '',
    ph: { A: ['0 - 1 2 - 3 | 4* - 3 2 - - | 3 - 2 1 - 2 | 0 - - - - -', '4 - 5 4 - 3 | 2 - 3 4 - - | 3 4 3 2 - 1 | 0 - - - - -', '2 - 2 3 - 2 | 1 - 2 0 - - | -1 - 0 1 - 2 | 1 - 0 0 - -'],
      B: ['7 - 6 5 - 4 | 5* - 6 4 - - | 4 - 3 2 - 3 | 1 - 0 0 - -', '4 5 6 7 - - | 6 - 5 4 - 5 | 3 - 4 2 - 1 | 0 - - - - -'] },
    perc: ['', 'D . . . . s', 'D . s d . t', 'D . t D s t'],
    form: [['-', '', '', 1, 1, 'bass'], ['A', 'gadulka', '', 1, 1, ''], ['A', 'gadulka', 'kaval', 1, 1, ''], ['B', 'kaval', '', 1, 1, ''], ['-', '', '', 1, 1, ''], ['B', 'gaida', '', 2, 1, ''], ['A', 'gaida', 'gadulka', 2, 1, ''], ['A', 'kaval', '', 0, 1, 'choir']] },
  // Странджа: нестинарско хоро, 2/4 с настойчив тъпан
  strandzha: { p: 0.185, m: [2, 2, 2, 2], scale: 'phryg', root: 69, loud: 0.078, wet: 0.36, drone: 'gaida',
    ph: { A: ['0 - 1 2 1 - 0 - | 0 - 1 2 3* - 2 - | 3 - 2 1 2 - 1 0 | 1 - 0 -1 0 - - -', '4* - - 3 2 - 3 - | 3 - - 2 1 - 2 - | 2 3 2 1 0 - 1 - | 1 0 -1 - 0 - - -'],
      B: ['4 - 5 4 3 - 4 - | 5* - 4 3 4 - - - | 3 - 4 3 2 - 1 - | 0 - 1 -1 0 - - -'] },
    perc: ['', 'D . . s d . s .', 'D . t s D . t .', 'D s t s D t t s'],
    form: [['-', '', '', 1, 0, 'men'], ['-', '', '', 2, 0, 'throat'], ['A', 'gaida', '', 1, 0, ''], ['A', 'gaida', 'gadulka', 2, 1, ''], ['B', 'gadulka', '', 1, 1, 'men'], ['B', 'gaida', '', 2, 1, 'men'], ['A', 'kaval', '', 0, 0, 'choir']] },
  // Родопи: безмензурна песен, каба гайда
  rhodope: { p: 0.44, m: [3, 3], free: 1, scale: 'penta', root: 62, loud: 0.066, wet: 0.5, rev: 2.6, drone: 'gaida',
    ph: { A: ['0 - 1 2 - - | 3* - - 2 - 1 | 2 - 1 0 - -1 | 0 - - - - .', '3 - - 4* - 3 | 2 - 3 2 - 1 | 0 - 1 2 - 1 | 0 - - - - .'],
      B: ['5* - - 4 - 3 | 4 - 3 2 - - | 3 - 2 1 - 2 | 0 - - - - .', '2 3 4 5 - - | 4* - 3 4 - - | 2 - 1 2 - 1 | 0 - - - - .'] },
    perc: ['', ''],
    form: [['-', '', '', 0, 0, 'choir'], ['A', 'kaba', '', 0, 0, ''], ['B', 'choir', '', 0, 0, 'ison'], ['A', 'kaval', '', 0, 0, ''], ['B', 'kaba', '', 0, 0, 'choir']] },
  // Рила: високо, разредено, 5/8
  rila: { p: 0.36, m: [2, 3], free: 0.6, scale: 'minor', root: 71, loud: 0.066, wet: 0.52, rev: 2.8, drone: '',
    ph: { A: ['0 - 2 - - | 4 - 3 - 2 | 3 - 1 - 2 | 0 - - - -', '4* - 5 - 4 | 3 - 4 - - | 2 - 3 - 1 | 0 - - - -'],
      B: ['7 - 6 - 4 | 5 - 4 - - | 3 - 4 - 2 | 1 - 0 - -'] },
    perc: ['', 'B . . . .', 'B . d . .'],
    form: [['-', '', '', 0, 0, 'choir'], ['A', 'kaval', '', 0, 1, 'bass'], ['B', 'kaval', '', 1, 1, 'choir'], ['A', 'gadulka', '', 1, 1, 'horn'], ['-', '', '', 1, 0, 'men'], ['B', 'choir', '', 1, 1, 'ison']] },
  // Нощ: самотен кавал над бордун
  night: { p: 0.46, m: [2, 2, 3], free: 1, scale: 'minor', root: 67, loud: 0.05, wet: 0.55, rev: 2.8, drone: '',
    ph: { A: ['0 - - 2* - 1 - | 0 - - - - . . | 3 - 2 1 - 2 - | 0 - - - - . .', '4* - - 3 - 2 - | 3 - - - - . . | 2 - 1 -1 - 1 - | 0 - - - - . .'],
      B: ['4 - 5 4 - - - | 3 - 2 3 - . . | 2 - 1 0 - 1 - | 0 - - - - . .'] },
    perc: ['', ''],
    form: [['-', '', '', 0, 0, 'men'], ['A', 'kaval', '', 0, 0, 'ison'], ['-', '', '', 0, 1, 'bass'], ['B', 'kaval', '', 0, 1, 'ison'], ['A', 'gadulka', '', 0, 1, 'choir']] },
  // Градове по стил
  town_bulgar: { p: 0.165, m: [2, 2, 3], scale: 'dorian', root: 67, loud: 0.062, wet: 0.24, drone: '',
    ph: { A: ['0 2 3 - 4* - 3 | 2 3 2 1 0 - - | 0 2 3 - 4 5 4 | 3 2 1 2 0 - -', '4 - 4 5 4 - 3 | 2 - 2 3 2 - 1 | 0 1 2 3 4 - 3 | 2 1 0 -1 0 - -'],
      B: ['7* - 7 6 5 - 4 | 5 - 5 4 3 - 2 | 4 3 2 3 1 - 2 | 1 0 -1 1 0 - -'] },
    perc: ['', 'd . s . d . s', 'D . k . D k s', 'D k t . D k t'],
    form: [['-', '', '', 1, 1, ''], ['A', 'gadulka', '', 2, 1, ''], ['B', 'gadulka', 'kaval', 2, 1, ''], ['A', 'kaval', '', 1, 1, ''], ['B', 'gaida', '', 2, 1, ''], ['A', 'gaida', 'gadulka', 2, 1, '']] },
  town_slav: { p: 0.19, m: [2, 2, 2, 3], scale: 'dorian', root: 69, loud: 0.06, wet: 0.26, drone: '',
    ph: { A: ['0 - 2 - 3 - 4 3 2 | 3 - 2 1 0 - - - - | 1 - 2 3 2 - 1 0 -1 | 0 - 1 -1 0 - - - -'], B: ['4* - 4 5 4 - 3 2 - | 3 - 3 4 3 - 2 1 - | 2 - 3 2 1 - 2 1 0 | 1 - -1 1 0 - - - -', '7 - 5 - 6 5 4 - - | 5 - 3 - 4 3 2 - - | 3 2 1 - 2 1 0 - - | 1 - -1 1 0 - - - -'] },
    perc: ['', 'd . . . d . s . .', 'D . k . D . k k .'],
    form: [['-', '', '', 1, 1, ''], ['A', 'kaval', '', 1, 1, ''], ['B', 'kaval', 'gadulka', 2, 1, ''], ['A', 'choir', '', 1, 1, ''], ['B', 'gadulka', '', 2, 1, '']] },
  town_roman: { p: 0.24, m: [2, 2, 2, 2], scale: 'hijaz', root: 65, loud: 0.058, wet: 0.42, rev: 2.4, drone: '',
    ph: { A: ['0 - 1 2 2 - 3 - | 4* - 3 2 3 - - - | 2 - 3 2 1 - 2 1 | 0 - -1 1 0 - - -'], B: ['4 - 5 4 3 - 4 - | 5* - 6 5 4 - - - | 3 - 4 3 2 - 1 2 | 1 - 0 -1 0 - - -'] },
    perc: ['', 'd . . k . . k .', 'D . k . d k k .'],
    form: [['-', '', '', 1, 1, 'men'], ['A', 'pluck', '', 1, 1, 'ison'], ['B', 'kaval', '', 1, 1, ''], ['A', 'choir', '', 0, 1, 'ison'], ['B', 'pluck', 'gadulka', 1, 1, 'men']] },
  town_port: { p: 0.2, m: [2, 3], scale: 'mixo', root: 69, loud: 0.06, wet: 0.26, drone: '',
    ph: { A: ['0 1 2 - 4* | 3 2 3 - - | 2 1 2 - 3 | 1 0 0 - -', '4 - 5 4 3 | 4 - 3 2 1 | 2 3 2 - 1 | 0 - 0 - -'], B: ['7* - 6 - 5 | 6 5 4 - - | 4 3 2 - 3 | 1 -1 0 - -'] },
    perc: ['', 'd . d . s', 'D k D . k'],
    form: [['-', '', '', 1, 1, ''], ['A', 'gadulka', '', 2, 1, ''], ['B', 'kaval', '', 1, 1, ''], ['A', 'pluck', '', 2, 1, 'bass'], ['B', 'gadulka', 'kaval', 2, 1, '']] },
  // Бой: бърза ръченица и бърза копаница
  combat: { p: 0.125, m: [2, 2, 3], scale: 'phryg', root: 69, loud: 0.1, wet: 0.2, drone: 'gaida', low: 1,
    ph: { A: ['0 0 1 0 2 1 0 | 0 0 1 0 3* 2 1 | 0 0 1 0 2 3 4 | 3 2 1 -1 0 - -', '4* 4 3 4 5 4 3 | 4 3 2 3 2 1 0 | 4 4 3 4 5 - 4 | 3 2 1 2 0 - -'], B: ['7 - 6 7 5 - 4 | 5 - 4 5 3 - 2 | 4 3 2 3 1 2 3 | 1 0 -1 1 0 - -'] },
    perc: ['', 'D . t . D . t', 'D s t s D t t', 'D t D t D t t'],
    form: [['-', '', '', 3, 0, 'horn'], ['A', 'gaida', '', 2, 1, 'bass'], ['A', 'gaida', 'gadulka', 3, 1, 'bass'], ['B', 'gadulka', '', 2, 1, 'men'], ['B', 'gaida', 'gadulka', 3, 1, 'horn'], ['-', '', '', 3, 1, 'men']] },
  combat2: { p: 0.128, m: [2, 2, 3, 2, 2], scale: 'hijaz', root: 67, loud: 0.1, wet: 0.2, drone: 'gaida', low: 1,
    ph: { A: ['0 0 1 0 2* - 1 0 1 0 -1 | 0 0 1 2 3 - 2 1 2 - - | 4 3 2 3 4 - 3 2 3 2 1 | 2 1 0 -1 0 - 0 0 0 - -'], B: ['4 4 5 4 3* - 4 3 2 - - | 3 3 4 3 2 - 3 2 1 - - | 2 3 4 5 4 - 3 2 1 2 1 | 0 - 1 -1 0 - 0 0 0 - -', '7 - 6 5 6 - 5 4 5 - - | 5 - 4 3 4 - 3 2 3 - - | 4 3 2 1 2 - 3 2 1 0 -1 | 0 - 1 -1 0 - 0 0 0 - -'] },
    perc: ['', 'D . t . D . . t D . t', 'D s t s D t s t D s t', 'D t t s D t D t D t t'],
    form: [['-', '', '', 2, 0, 'throat'], ['A', 'gadulka', '', 2, 1, 'bass'], ['A', 'gaida', 'gadulka', 3, 1, 'bass'], ['B', 'gaida', '', 2, 1, 'men'], ['-', '', '', 3, 0, 'horn'], ['B', 'gaida', 'gadulka', 3, 1, 'horn']] },
  // Бос: тежко 9/8, хор, рог, гърлено пеене
  boss: { p: 0.158, m: [2, 2, 2, 3], scale: 'phryg', root: 65, loud: 0.115, wet: 0.32, rev: 2.2, drone: 'throat', low: 1,
    ph: { A: ['0 - 0 1 0 - 3 2 1 | 0 - 0 1 0 - 4* 3 1 | 0 - 0 1 3 - 4 - 5 | 4 3 1 - 0 - - - -', '4 - - - 5 - 4 - - | 3 - - - 4 - 1 - - | 3 - 4 - 5 - 7 - - | 5 - 4 - 1 - 0 - -'], B: ['7 - - 5 4 - 5 4 3 | 4 - - 3 1 - 3 - - | 5 - - 4 3 - 4 3 1 | 3 1 0 -1 0 - - - -'] },
    perc: ['', 'B . . . D . t . .', 'B . t . D . D t s', 'B s t s D t D t t'],
    form: [['-', '', '', 2, 0, 'horn'], ['A', 'choir', '', 2, 0, 'bass'], ['A', 'gaida', 'gadulka', 3, 1, 'men'], ['B', 'choir', 'horn', 3, 0, 'men'], ['-', '', '', 3, 0, 'throat'], ['B', 'gaida', 'choir', 3, 1, 'horn']] },
  // Заглавна: тържествено бавно хоро
  title: { p: 0.3, m: [2, 2, 3], scale: 'dorian', root: 65, loud: 0.085, wet: 0.45, rev: 2.8, drone: 'throat',
    ph: { A: ['0 - 2 - 4 - - | 3 - 2 1 2 - - | 0 - 2 3 4 - 5 | 4 - - - - - -', '7* - 6 - 5 - 4 | 5 - 4 3 4 - - | 3 - 2 1 2 - 1 | 0 - - - - - -'], B: ['4 - 5 - 7 - - | 8 - 7 6 7 - - | 5 - 4 3 4 - 2 | 1 - -1 - 0 - -'] },
    perc: ['', 'B . . . d . .', 'B . t . D . s'],
    form: [['-', '', '', 1, 0, 'men'], ['A', 'kaval', '', 0, 1, 'men'], ['A', 'choir', '', 1, 1, 'bass'], ['B', 'gadulka', 'kaval', 1, 1, 'horn'], ['B', 'choir', 'horn', 2, 1, 'men'], ['A', 'gaida', 'choir', 2, 1, 'horn']] },
};
// ---- места: лагер, капище, могила, развалини, езеро, хан, подземия (place.js избира коя)
Object.assign(THEMES, {
  // Вражески стан: приглушен тъпан и гърлено пеене, мелодията дебне ниско
  camp: { p: 0.2, m: [2, 2, 3], scale: 'phryg', root: 62, loud: 0.066, wet: 0.3, drone: 'throat',
    ph: { A: ['0 - 1 - 0 - - | 0 - 1 3 1 - - | 0 - -1 - 0 - 1 | 0 - - - - - -', '3 - 1 - 0 - - | 1 - 3 4 3 - 1 | 3 1 0 - 1 - -1 | 0 - - - - - -'], B: ['4* - 3 - 4 - 5 | 4 - 3 1 3 - - | 1 - 3 1 0 - -1 | 0 - - - - - -'] },
    perc: ['', 'B . . . d . .', 'B . s . D . s'],
    form: [['-', '', '', 1, 0, 'throat'], ['A', 'gadulka', '', 1, 0, 'bass'], ['A', 'gadulka', '', 2, 1, 'men'], ['-', '', '', 2, 0, 'horn'], ['B', 'kaval', '', 1, 1, 'men'], ['A', 'gadulka', 'horn', 2, 1, 'bass']] },
  // Ромейски лагер: равна стъпка, рогове и мъжки хор
  camp_romei: { p: 0.25, m: [2, 2, 2, 2], scale: 'hijaz', root: 62, loud: 0.066, wet: 0.4, rev: 2.3, drone: '',
    ph: { A: ['0 - 0 - 1 - 2 - | 3 - 2 1 2 - - - | 1 - 2 1 0 - -1 - | 0 - - - - - - -'], B: ['4 - 4 - 5 - 4 - | 3 - 4 3 2 - - - | 3 - 2 1 2 - 1 - | 0 - - - - - - -'] },
    perc: ['', 'D . . . d . . .', 'D . s . D . s s'],
    form: [['-', '', '', 2, 0, 'horn'], ['A', 'choir', '', 1, 0, 'ison'], ['B', 'gadulka', '', 2, 1, 'men'], ['-', '', '', 2, 0, 'horn'], ['A', 'kaval', 'gadulka', 2, 1, 'ison']] },
  // Капище: женски хор и кавал, почти без ритъм
  altar: { p: 0.42, m: [2, 3], free: 0.9, scale: 'dorian', root: 69, loud: 0.056, wet: 0.56, rev: 3, drone: '',
    ph: { A: ['0 - 2 - - | 3* - 2 - 1 | 2 - 1 - -1 | 0 - - - .', '4 - 3 - 2 | 3 - - - . | 1 - 2 - -1 | 0 - - - .'], B: ['7 - 5 - - | 6 - 4 - - | 3 - 4 - 2 | 0 - - - .'] },
    perc: ['', 'B . . . .'],
    form: [['-', '', '', 1, 0, 'choir'], ['A', 'kaval', '', 0, 0, 'choir'], ['B', 'choir', '', 1, 1, 'men'], ['-', '', '', 0, 1, 'ison'], ['A', 'choir', '', 0, 0, 'bass']] },
  // Могила: ниска гъдулка над мъжки хор
  tomb: { p: 0.5, m: [2, 2, 2], free: 0.8, scale: 'phryg', root: 60, loud: 0.05, wet: 0.6, rev: 3.2, drone: '',
    ph: { A: ['0 - - 1 - - | 0 - - - . . | 3 - 1 - 0 - | 0 - - - . .', '4 - - 3 - - | 1 - - - . . | 0 - 1 - -1 - | 0 - - - . .'] },
    perc: ['', 'B . . . . .'],
    form: [['-', '', '', 1, 0, 'men'], ['A', 'gadulka', '', 0, 0, 'ison'], ['-', '', '', 1, 1, 'bass'], ['A', 'kaval', '', 0, 0, 'men']] },
  // Развалини: спомен за чужда, стара песен
  ruin: { p: 0.36, m: [2, 2, 2, 2], free: 0.5, scale: 'hijaz', root: 67, loud: 0.056, wet: 0.52, rev: 2.8, drone: '',
    ph: { A: ['0 - 1 2 - - 1 - | 2 - 3 - 2 - - - | 1 - 2 1 0 - -1 - | 0 - - - - - . .'], B: ['4* - - 5 4 - 3 - | 2 - 3 - 4 - - - | 3 - 2 - 1 - 2 1 | 0 - - - - - . .'] },
    perc: ['', 'd . . . . . . .'],
    form: [['-', '', '', 0, 1, 'ison'], ['A', 'pluck', '', 1, 1, 'men'], ['B', 'kaval', '', 0, 1, 'ison'], ['A', 'gadulka', '', 1, 1, 'choir']] },
  // Самодивско езеро: светло и прозрачно
  lake: { p: 0.34, m: [3, 3], free: 0.7, scale: 'pentaMaj', root: 72, loud: 0.05, wet: 0.58, rev: 3, drone: '',
    ph: { A: ['0 - 1 2 - - | 4 - 3 2 - - | 1 - 2 0 - - | 0 - - - - .', '5* - 4 3 - - | 4 - 2 3 - - | 2 - 1 2 - 1 | 0 - - - - .'], B: ['3 - 4 5 - - | 6 - 5 4 - - | 3 - 4 2 - - | 0 - - - - .'] },
    perc: ['', ''],
    form: [['-', '', '', 0, 1, 'choir'], ['A', 'kaval', '', 0, 1, ''], ['B', 'choir', '', 0, 1, 'choir'], ['A', 'pluck', '', 0, 1, 'bass'], ['B', 'kaval', 'choir', 0, 1, '']] },
  // Хан: топла, тиха трапезна песен
  inn: { p: 0.18, m: [3, 3], scale: 'mixo', root: 67, loud: 0.052, wet: 0.18, drone: '',
    ph: { A: ['0 - 2 4 - 4 | 5 - 4 2 - - | 3 - 2 1 - 2 | 0 - - 0 - -', '4 - 4 5 - 6 | 7* - 5 4 - - | 3 2 1 2 - 1 | 0 - - 0 - -'], B: ['7 - 6 5 - 4 | 5 - 3 4 - - | 3 - 1 2 - 0 | 1 - -1 0 - -'] },
    perc: ['', 'd . . k . .', 'd . k k . s'],
    form: [['-', '', '', 1, 1, ''], ['A', 'pluck', '', 1, 1, ''], ['A', 'gadulka', '', 2, 1, ''], ['B', 'kaval', '', 1, 1, ''], ['B', 'pluck', 'gadulka', 2, 1, '']] },
});
THEMES.place_cave = { ...THEMES.rila, scale: 'phryg', root: 64, loud: 0.056 }; // каменните великани
// Подземия: по-тъмни братя на мястото над тях, с бавен пулс
THEMES.dungeon_tomb = { ...THEMES.tomb, p: 0.4, free: 0.3, loud: 0.062, perc: ['', 'B . . . d .', 'B . d . B .'], drone: 'throat', form: [['-', '', '', 1, 0, 'men'], ['A', 'gadulka', '', 1, 0, 'ison'], ['-', '', '', 2, 1, 'throat'], ['A', 'choir', '', 1, 0, 'men'], ['A', 'horn', '', 2, 0, 'bass']] };
THEMES.dungeon_cave = { ...THEMES.camp, p: 0.27, scale: 'hijaz', root: 60, loud: 0.064, wet: 0.5, rev: 2.8, form: [['-', '', '', 1, 0, 'throat'], ['A', 'kaval', '', 1, 0, 'bass'], ['-', '', '', 2, 0, 'horn'], ['B', 'gadulka', '', 2, 0, 'men'], ['A', 'choir', '', 1, 1, 'throat']] };
THEMES.dungeon_sunken = { ...THEMES.camp_romei, p: 0.3, scale: 'minor', root: 60, loud: 0.064, wet: 0.52, rev: 2.9, form: [['-', '', '', 1, 0, 'choir'], ['A', 'choir', '', 1, 0, 'ison'], ['B', 'horn', '', 2, 0, 'men'], ['-', '', '', 1, 1, 'bass'], ['A', 'gadulka', '', 2, 0, 'choir']] };
THEMES.sea = { ...THEMES.coast, form: [['-', '', '', 0, 1, 'bass'], ['A', 'choir', '', 0, 1, ''], ['B', 'kaval', '', 1, 1, 'choir'], ['A', 'kaval', '', 0, 1, 'men']] };

// Резерва за Онгъл и щурма на вала; истинската им музика е в записите (records.js)
THEMES.ongal = { ...THEMES.ludogorie, root: 67 }; THEMES.siege = { ...THEMES.combat, root: 67 };

const deg = (T, d, root = T.root) => { const s = SCALES[T.scale], n = s.length, o = Math.floor(d / n); return root + 12 * o + s[d - o * n]; };

/** Фраза → ноти; лека вариация по зърното. */
function parse(T, str, bar0, barT, rng, octave, vary) {
  const notes = [];
  str.split('|').forEach((bar, b) => bar.trim().split(/\s+/).forEach((tk, i) => {
    const t = barT(bar0 + b, i), end = barT(bar0 + b, i + 1);
    if (tk === '-') { if (notes.length) notes[notes.length - 1].d = end - notes[notes.length - 1].t; return; }
    if (tk === '.') return;
    const orn = tk.endsWith('*'); let d = parseInt(tk, 10);
    if (vary && b === 2 && i > 0 && rng.chance(0.18)) d += rng.pick([-1, 1]);
    notes.push({ t, d: end - t, deg: d, orn, strong: i === 0 });
  }));
  // проходящи тонове при повторение
  if (vary && !T.free) for (let k = 0; k < notes.length - 1; k++) {
    const a = notes[k], b = notes[k + 1];
    if (a.d > 2.5 * T.p && Math.abs(b.deg - a.deg) >= 2 && rng.chance(0.4)) { const h = a.d - T.p; notes.splice(k + 1, 0, { t: a.t + h, d: T.p, deg: a.deg + Math.sign(b.deg - a.deg) }); a.d = h; k++; }
  }
  const long = T.p * (T.free ? 1.6 : 2.4);
  return notes.map((n) => {
    const m = deg(T, n.deg) + octave, up = deg(T, n.deg + 1) + octave, dn = deg(T, n.deg - 1) + octave;
    let gr;
    if (n.orn || (n.d > long && rng.chance(0.45))) gr = rng.chance(0.5) ? [up, m, dn] : [m, up]; else if (rng.chance(n.strong ? 0.3 : 0.1)) gr = [up];
    return { t: n.t, d: n.d, m, v: (n.strong ? 1 : 0.86) * rng.range(0.92, 1.03), gr };
  });
}

/** Съпровод: степен на акорда според силното време. */
function chordOf(T, phrase, b) {
  if (!phrase) return 0;
  const d = parseInt(phrase.split('|')[b].trim(), 10) || 0, n = SCALES[T.scale].length, k = ((d % n) + n) % n;
  if (n < 7 || b === 3) return 0;
  return k === 3 || k === 5 ? 3 : k === 6 || k === 1 ? -1 : 0;
}

// песента на змейчето: една мелодия, нежна при излюпването и широка в полета (записите: tools/music/themes.py)
const PESEN = { A: ['0 - 2 - 4 - 2 | 5 - 4 - - - - | 2 - 4 - 1 - 2 | 0 - - - - - -', '0 - 2 - 4 - 2 | 5 - 7 - - - - | 5 - 4 - 2 - 1 | 0 - - - - - -'], B: ['4 - 5 - 7 - - | 6 - 5 - 4 - - | 3 - 4 - 5 - 3 | 4 - - - - - -'] };
THEMES.izlyupvane = { p: 0.2, m: [2, 2, 3], scale: 'mixo', root: 67, loud: 0.06, wet: 0.4, drone: '', ph: PESEN, perc: ['', '', 'd . . . . . .'], form: [['A', 'kaval', '', 0, 1, ''], ['A', 'gadulka', '', 0, 1, 'choir']] };
THEMES.polet = { p: 0.155, m: [2, 2, 3], scale: 'mixo', root: 67, loud: 0.075, wet: 0.34, drone: 'gaida', ph: PESEN, perc: ['', 'd . . . d . .', 'D . t . D . s', 'D . t s D t s'], form: [['-', '', '', 1, 1, 'bass'], ['A', 'kaval', '', 1, 1, ''], ['A', 'kaval', 'gadulka', 1, 1, 'choir'], ['B', 'gadulka', '', 2, 1, 'horn'], ['A', 'gaida', 'gadulka', 2, 1, 'choir']] };
// Резерва, ако записът липсва: главната тема и музиката на Пътя на яйцето (записите са от tools/music/glavna.py и patyat.py).
THEMES.glavna = { p: 0.24, m: [2, 2, 3], scale: 'dorian', root: 62, loud: 0.075, wet: 0.4, drone: 'gaida', ph: { A: ['0 - 4 - 3 4 - | 2 - 1 - 0 - - | 2 - 3 - 4 - 5 | 4 - - - - - -', '7 - 6 - 5 4 - | 5 - 4 - 2 - - | 3 - 2 - 1 2 -1 | 0 - - - - - -'] }, perc: ['', 'd . . . d . .', 'D . t . D . s'], form: [['A', 'kaval', '', 0, 1, ''], ['A', 'gadulka', 'kaval', 1, 1, 'horn'], ['A', 'gaida', 'gadulka', 2, 1, 'choir']] };
THEMES.glavna2 = THEMES.glavna;
THEMES.rebra = { p: 0.42, m: [2, 2, 3], scale: 'dorian', root: 62, loud: 0.05, wet: 0.5, drone: '', ph: { A: ['. . 4 - 3 4 - | 2 - - - - - - | . . . . . . . | . . . . . . .', '. . 7 - 5 4 - | 5 - 4 - 2 - - | . . . . . . . | . . . . . . .'] }, perc: ['', 'd . . . . . .'], form: [['A', 'kaval', '', 1, 1, 'bass']] };
THEMES.mayka = { p: 0.45, m: [2, 2, 3], scale: 'hijaz', root: 62, loud: 0.05, wet: 0.45, drone: '', ph: { A: ['4 - - - 5 - - | 4 - - - - - - | 1 - - - 0 - - | 0 - - - - - -', '7 - - - 8 - - | 7 - 5 - 4 - - | 3 - - - 1 - - | 0 - - - - - -'] }, perc: ['', 'd d . . . . .'], form: [['A', 'gadulka', '', 1, 1, 'bass']] };
THEMES.yazda = THEMES.polet; THEMES.leti2 = THEMES.polet; THEMES.leti = { ...THEMES.izlyupvane, form: [['-', '', '', 0, 1, 'bass'], ['A', 'kaval', '', 0, 1, ''], ['B', 'gadulka', '', 0, 1, '']] };
THEMES.dar = { ...THEMES.izlyupvane, form: [['A', 'gadulka', '', 0, 1, 'horn'], ['A', 'kaval', 'gadulka', 0, 1, 'choir']] };

export function themeInfo(name) { const T = THEMES[name]; return T ? { bar: T.p * T.m.reduce((a, b) => a + b, 0), blocks: T.form.length } : null; }

/**
 * Създава откъс от 2 блока (8 такта; кратките размери: 4 блока).
 * → {L,R,sr,body} — body е продължителността до следващия откъс; остатъкът е опашка, която се застъпва.
 */
export function compose(name, index = 0, seed = 681) {
  if (name === 'horo') return composeHoro(index); // за всички еднакво: който чува същото хоро, чува същия такт
  const T = THEMES[name] || THEMES.ludogorie, rng = rngOf(hashStr(name) ^ Math.imul(index + 1, 2654435761) ^ seed);
  const pulses = T.m.reduce((a, b) => a + b, 0), bar = pulses * T.p, per = bar < 1.7 ? 4 : 2, F = T.form;
  const blocks = Array.from({ length: per }, (_, i) => F[(index * per + i) % F.length]);
  const nBars = per * 4, stretch = [0];
  // безмензурно: всеки такт диша различно
  for (let b = 0; b < nBars; b++) stretch.push(stretch[b] + bar * (T.free ? 1 + T.free * (0.22 * Math.sin(b * 1.9 + index) + (b % 4 === 3 ? 0.28 : 0)) : 1));
  const barT = (b, i) => stretch[b] + ((stretch[b + 1] - stretch[b]) * i) / pulses + 0.03;
  const body = stretch[nBars], tail = (T.rev || 1.7) + 0.5, len = Math.ceil((body + tail) * SR);
  const L = new Float32Array(len), R = new Float32Array(len), send = new Float32Array(len);
  const put = (b, pan, g, wet) => { const l = g * Math.cos((pan + 1) * Math.PI / 4), r = g * Math.sin((pan + 1) * Math.PI / 4), w = g * wet; for (let i = 0; i < len; i++) { const x = b[i]; L[i] += x * l; R[i] += x * r; send[i] += x * w; } };
  const leads = {}, seconds = {}, pads = {};
  const strum = new Float32Array(len), percB = new Float32Array(len);
  const starts = []; { let a = 0; for (const g of T.m) { starts.push(a); a += g; } }

  blocks.forEach((B, bi) => {
    const [ph, lead, second, lvl, comp, pad] = B, b0 = bi * 4;
    const phrase = ph === '-' ? null : rng.pick(T.ph[ph]);
    const low = lead === 'kaba' ? 0 : lead === 'gadulka' && T.root > 66 ? -12 : lead === 'horn' ? -12 : 0;
    if (phrase && lead) {
      const notes = parse(T, phrase, b0, barT, rng, low, bi > 0 || index > 0);
      if (lead === 'pluck') for (const n of notes) { mix(strum, pluck(n.m), n.t, 0.95 * n.v); if (n.d > 0.5) for (let k = 1; k < n.d / 0.12 - 1; k++) mix(strum, pluck(n.m), n.t + k * 0.12, 0.45); }
      else (leads[lead] ||= []).push(...notes);
      if (second) { // хетерофония: същата мелодия октава по-долу или шопски втори глас на тониката
        const sh = second === 'gadulka' || second === 'horn' ? -12 : 0;
        const src = second === 'choir' ? shopski(T, notes, low) : notes.filter((n) => n.d > T.p * 0.9).map((n) => ({ ...n, m: n.m - low + sh, gr: null, t: n.t + 0.012, v: n.v * 0.8 }));
        (seconds[second] ||= []).push(...src);
      }
    }
    for (let b = 0; b < 4; b++) {
      const c = chordOf(T, phrase, b), t0 = stretch[b0 + b], root = deg(T, c, T.root - 24);
      if (comp) starts.forEach((s, gi) => {
        const t = barT(b0 + b, s), bassN = gi === 0 ? root : gi === T.m.length - 1 && T.m[gi] === 3 ? root + 7 : root;
        mix(strum, pluck(bassN + (bassN < 40 ? 12 : 0)), t, gi === 0 ? 0.8 : 0.5);
        if (T.free) { if (gi === 0) [0, 2, 4].forEach((x, k) => mix(strum, pluck(deg(T, c + x, T.root - 12)), t + 0.12 * (k + 1), 0.32)); return; }
        for (let q = 1; q < T.m[gi]; q++) if (q === T.m[gi] - 1 || rng.chance(0.3)) { const tt = barT(b0 + b, s + q); mix(strum, pluck(deg(T, c, T.root - 12)), tt, 0.34); mix(strum, pluck(deg(T, c + (SCALES[T.scale].length > 5 ? 4 : 3), T.root - 12)), tt + 0.008, 0.28); }
      });
      const pat = T.perc[Math.min(lvl, T.perc.length - 1)];
      if (pat) pat.split(' ').forEach((ch, i) => {
        if (ch === '.') { if (lvl > 1 && rng.chance(0.1)) mix(percB, drum('s', 1), barT(b0 + b, i), 0.2); return; }
        const g = { D: 0.95, d: 0.5, B: 1.1, t: 0.42, s: 0.2, k: 0.34 }[ch];
        mix(percB, drum(ch === 's' ? 't' : ch, rng.chance(0.5) ? 1 : 0), barT(b0 + b, i) + rng.range(0, 0.006), g * rng.range(0.88, 1.05));
      });
      if (lvl > 1 && b === 3) { const i0 = pulses - (pulses > 5 ? 3 : 2); for (let i = i0; i < pulses; i++) { mix(percB, drum('t', 1), barT(b0 + b, i), 0.3); mix(percB, drum('t', 0), barT(b0 + b, i + 0.5), 0.24); } } // преход
      if (b % 2 === 0 && pad) {
        const d = stretch[b0 + b + 2] - t0, key = pad === 'ison' ? 'men' : pad, P = (pads[key] ||= [[], []]), r = T.root - 12;
        if (pad === 'throat') P.throat = [...(P.throat || []), [t0, t0 + d]];
        else if (pad === 'choir') { P[0].push({ t: t0 + 0.02, d: d - 0.1, m: deg(T, c + (b ? 1 : 2)), v: 0.6 }); P[1].push({ t: t0 + 0.02, d: d - 0.1, m: deg(T, c), v: 0.6 }); }
        else if (pad === 'horn') { P[0].push({ t: t0 + 0.02, d: d * 0.45, m: r, v: 0.8 }, { t: t0 + d * 0.5, d: d * 0.42, m: r + (b ? 0 : 7), v: 0.9 }); }
        else if (pad === 'bass') P[0].push({ t: t0 + 0.02, d: d - 0.05, m: deg(T, c, r - 12), v: 0.9 });
        else { P[0].push({ t: t0 + 0.02, d: d - 0.04, m: r, v: 0.8 }); P[1].push({ t: t0 + 0.02, d: d - 0.04, m: pad === 'ison' ? r - 5 : r + 7, v: 0.6 }); }
      }
    }
  });
  const G = { gaida: 0.62, kaba: 0.72, kaval: 0.95, gadulka: 0.95, choir: 0.72, horn: 0.6 };
  for (const [k, n] of Object.entries(leads)) put(play(k, len, n, rng), k === 'gadulka' ? -0.18 : 0.08, G[k] || 0.8, k === 'gaida' ? 0.7 : 1);
  for (const [k, n] of Object.entries(seconds)) put(play(k, len, n, rng), k === 'gadulka' ? -0.4 : 0.4, (G[k] || 0.8) * 0.5, 1);
  for (const [k, P] of Object.entries(pads)) {
    if (P.throat) for (const [a, b] of P.throat) put(drone(len, T.root - 24, a, b, rng, 'throat'), 0, 0.4, 0.6);
    if (P[0].length) put(play(k, len, P[0], rng), k === 'bass' ? 0 : -0.45, k === 'bass' ? 0.6 : 0.34, 1);
    if (P[1].length) put(play(k, len, P[1], rng), 0.45, 0.32, 1);
  }
  if (T.drone) {
    // гайдата носи своето ручило; иначе тих общ бордун
    const has = leads.gaida || leads.kaba || T.drone === 'throat';
    if (has) put(drone(len, T.root - 24, 0, body, rng, T.drone), 0.15, T.drone === 'throat' ? 0.26 : 0.2, 0.5);
  }
  if (T.low) for (let b = 0; b < nBars; b += 1) for (const s of [0, starts[starts.length - 1]]) mix(percB, drum('B', 0), barT(b, s), s ? 0.25 : 0.5);
  if (T.free) { const f = mtof(T.root + 12); if (rng.chance(0.6)) mix(strum, bell(f * 0.75, 1.6, 0.6), body * rng.range(0.3, 0.8), 0.16); }
  put(strum, 0.3, 0.55, 0.5); put(percB, -0.06, 0.62, 0.28);
  reverb(send, L, R, { time: T.rev || 1.7, gain: T.wet * 0.55, damp: 0.42 });
  biquad(L, 'hp', 38); biquad(R, 'hp', 38);
  const rms = Math.sqrt((rmsOf(L) ** 2 + rmsOf(R) ** 2) / 2) || 1, g = T.loud / rms, fo = Math.floor(0.4 * SR);
  for (let i = 0; i < len; i++) { const k = g * (i > len - fo ? (len - i) / fo : 1); L[i] *= k; R[i] *= k; }
  softLimit(L); softLimit(R);
  return { L, R, sr: SR, body };
}
/** Шопски двуглас: вторият глас стои на тониката или секунда под нея. */
function shopski(T, notes, low) {
  return notes.filter((n) => n.d > T.p * 0.9).map((n) => { const m = n.m - low, r = T.root + (m >= T.root + 11 ? 12 : 0); return { ...n, m: m <= r + 2 ? r - 2 : r, gr: null, v: n.v * 0.8 }; });
}
export { SCALES, deg };
