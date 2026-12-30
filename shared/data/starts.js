// Начало според рода: ЕДИНСТВЕНОТО място, където пише кой род къде започва. Без вносни модули; сметките са в shared/starts.js, проверката е в tests/starts.test.js.

/** Къде започва новият герой от всеки род. ready е превключвателят: докато е false, родът започва в Онгъла, а мястото му изобщо го няма в света.
 *  Включва се само ТОЗИ ред, и то щом земята има готови поръки от 1 до 10 ниво: тестът пада, ако родът остане без работа. Старите герои не се местят. */
// Родове с обща история делят начало (решение на собственика): славяни и самодиви във Верегава, тракийци и змейова кръв в Родопите (още я няма).
export const KIN_START = {
  bulgar: { start: 'ongal', ready: true },
  slav: { start: 'veregava', ready: false },
  romei: { start: null, ready: false },
  samodiva: { start: 'veregava', ready: false },
  thracian: { start: null, ready: false },
  zmey: { start: null, ready: false },
};

// Едно начало. id = селището в POIS (shared/geo.js), трайно име в записите на героите.
// home    селището, чийто хан е първият дом („Път към дома“)
// giver   първият човек с работа: към него гледа новият герой
// land    началната земя в data/lands.js; за чуждите родове тя се отваря заедно с първата обща земя (Плиска)
// end     последната поръка от началната история или null, докато я няма
// gift    подарената първа конска поща след нея: докъде води
// zone    малка начална област около селището: радиус в метри и врагове 1–10 (без поле: областта си я има на картата)
// intro   кое въведение вижда новият герой (client/js/core/sceni.js)
export const STARTS = {
  ongal: { id: 'ongal', home: 'ongal', giver: 'tamira', land: 'ongal', end: 'q_on_danube', gift: 'pliska', intro: 'nachalo' },
  veregava: { id: 'veregava', home: 'veregava', giver: 'ratimir_mlad', land: 'veregava', end: 'q_ver_koli', gift: 'pliska', zone: 330, intro: 'veregava' },
};
/** Тук започва всеки, чийто род няма готова земя, и всеки герой отпреди родовете да имат свои начала. */
export const DEFAULT_START = 'ongal';
