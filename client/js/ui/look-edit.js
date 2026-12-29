// Обликът при създаване на герой: разделите с картинки, плъзгачите, случайният облик и връщането назад.
import { RACES } from '../../shared/data/index.js';
import { FACES, LOOK } from '../../shared/constants.js';
import { h, ico, fill } from './dom.js';
import { T } from '../i18n/index.js';

const HAIR = {
  m: [T('Къса'), T('Дълга'), T('Чумбас'), T('Плитка назад'), T('Разрошена'), T('Две плитки'), T('Сресана назад'), T('На паница'), T('Гребен'), T('На една страна'), T('Полувързана'), T('Къдрава')],
  f: [T('Кок'), T('Дълга'), T('Венец от плитка'), T('Плитка назад'), T('Разрошена'), T('Две плитки'), T('До брадичката'), T('С бретон'), T('Плитка през рамо'), T('Полувдигната'), T('Висока опашка'), T('Къдрава')],
};
const BEARD = [T('Гладко лице'), T('Мустак'), T('Къса'), T('Дълга'), T('Козя'), T('Пълна'), T('Сплетена'), T('Бакенбарди')];
const EAR = { f: [T('Без обици'), T('Халки'), T('Капки'), T('Лунници'), T('Гроздове'), T('Трикатни'), T('Жълтици'), T('Перли')], m: [T('Без обица'), T('Халка'), T('Капка'), T('Лунница'), T('Грозд'), T('Трикатна'), T('Жълтици'), T('Перла')] };
const MARK = [T('Знак на рода'), T('Чисто лице'), T('Белег на веждата'), T('Белег на бузата'), T('Лунички'), T('Бенка'), T('Бойни краски'), T('Вълчи резки')];
const BUILD = { m: [T('Обичаен'), T('Жилав'), T('Плещест'), T('Едър')], f: [T('Обичайна'), T('Жилава'), T('Плещеста'), T('Едра')] };
const AGE = { m: [T('Млад'), T('Зрял'), T('Възрастен')], f: [T('Млада'), T('Зряла'), T('Възрастна')] };
/** Редът е този на look.tr: вляво какво дава малката стойност, вдясно голямата. */
const TR = [[T('Лице'), T('тясно'), T('широко')], [T('Скули'), T('меки'), T('изпъкнали')], [T('Челюст'), T('тънка'), T('едра')], [T('Брадичка'), T('прибрана'), T('издадена')], [T('Дължина на носа'), T('къс'), T('дълъг')], [T('Ширина на носа'), T('тесен'), T('широк')], [T('Гръб на носа'), T('чип'), T('гърбав')], [T('Очи'), T('малки'), T('големи')], [T('Наклон на очите'), T('надолу'), T('нагоре')], [T('Устни'), T('тънки'), T('плътни')], [T('Вежди'), T('ниски'), T('високи')], [T('Уши'), T('малки'), T('големи')]];
const TABS = [['face', T('Лице')], ['hair', T('Коса')], ['beard', T('Брада')], ['deco', T('Украса')], ['body', T('Тяло')]], AIM = { face: 'face', hair: 'hair', beard: 'beard', deco: 'ear', body: 'body' };

/** С какво тръгва всеки род: най-хубавото му лице, подбрано на око. */
const BEST = {
  bulgar: { m: { face: 15, hair: 2, beard: 1 }, f: { face: 13, hair: 8, ear: 5 } },
  slav: { m: { face: 10, hair: 1, beard: 2, skin: 0 }, f: { face: 10, hair: 2, ear: 4 } },
  thracian: { m: { face: 15, hair: 5, beard: 2, skin: 2 }, f: { face: 5, hair: 5, ear: 3, skin: 2 } },
  romei: { m: { face: 10, hair: 11, skin: 2 }, f: { face: 10, hair: 0, ear: 7, skin: 1 } },
  zmey: { m: { face: 4, hair: 10 }, f: { face: 13, hair: 10, ear: 1 } },
  samodiva: { m: { face: 10, hair: 1, skin: 2 }, f: { face: 10, hair: 9, ear: 3, skin: 1 } },
};
export function bestLook(race, sex) {
  const R = RACES[race].look, { skin = 0, hairColor = 0, ...o } = BEST[race]?.[sex] || {};
  return { sex, face: 0, age: 0, hair: 0, beard: 0, hairColor: R.hairColors[hairColor], skin: R.skins[skin], iris: 0, build: 0, ear: sex === 'f' ? 1 : 0, mark: 0, tr: new Array(LOOK.traits).fill(0), ...o };
}

const NATIVE = new Set(['zmey', 'samodiva']); // люспите и росата по лицето им са по рождение: „чисто лице“ няма

// ---------- случаен облик ----------
const R1 = Math.random, int = (n) => Math.floor(R1() * n), chance = (p) => R1() < p;
/** Избор с тежести: { стойност: тежест }. */
const weigh = (w) => { let s = 0; for (const k in w) s += w[k]; s *= R1(); for (const k in w) if ((s -= w[k]) <= 0) return +k; return +Object.keys(w)[0]; };
const LIKE = { // прическите на рода се падат по-често, другите пак са възможни; брадата е по обичая му
  bulgar: { m: [2, 2, 8, 3, 10, 6], f: [5, 8, 3, 1, 7], beard: { 0: 3, 1: 8, 2: 2, 4: 2, 6: 2, 7: 1 } }, slav: { m: [1, 4, 7, 10, 9, 6], f: [2, 5, 8, 3, 1], beard: { 0: 3, 1: 2, 2: 5, 3: 3, 5: 4, 6: 1 } },
  thracian: { m: [5, 11, 4, 10, 3], f: [5, 11, 9, 2, 8], beard: { 0: 2, 1: 2, 2: 5, 3: 2, 4: 2, 5: 4, 6: 2 } }, romei: { m: [0, 11, 6, 9, 7], f: [0, 10, 2, 9, 11], beard: { 0: 8, 1: 1, 2: 4, 4: 1, 5: 2, 7: 2 } },
  zmey: { m: [4, 10, 8, 1, 6], f: [10, 4, 9, 1, 8], beard: { 0: 6, 1: 1, 2: 1, 4: 3, 6: 1 } }, samodiva: { m: [1, 10, 9, 5], f: [1, 9, 11, 8, 4], beard: { 0: 12, 1: 1, 2: 1 } },
};
let seen = [];
/** Нов облик за същия род и пол: лице, което не е излизало скоро, меки разлики в чертите и цветове, които си подхождат. */
export function randomLook(race, sex) {
  const R = RACES[race].look, L = LIKE[race], f = sex === 'f'; let face; do face = int(FACES); while (seen.includes(face)); seen = [...seen, face].slice(-8);
  const age = weigh({ 0: 6, 1: 3, 2: 1 }), tr = Array.from({ length: LOOK.traits }, () => (chance(0.55) ? weigh({ '-2': 1, '-1': 3, 1: 3, 2: 1 }) : 0));
  if (Math.abs(tr[0]) === 2 && tr[0] * tr[2] < 0) tr[2] = 0; if (tr[4] === 2 && tr[6] === 2) tr[6] = 1; if (tr[3] === 2) tr[2] = Math.max(0, tr[2]); if (f) { tr[2] = Math.min(1, tr[2]); tr[3] = Math.min(1, tr[3]); tr[6] = Math.min(1, tr[6]); } // без две крайности, които си пречат
  const grey = (c) => { const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return Math.max(...v) - Math.min(...v) < 28 && Math.max(...v) > 110; }, natural = NATIVE.has(race);
  const colors = Object.fromEntries(R.hairColors.map((c, i) => [i, natural ? 1 : grey(c) ? [0, 0.6, 5][age] : i < 3 ? 2 : 1])), skins = Object.fromEntries(R.skins.map((_, i) => [i, i < 4 ? 3 : i < 6 ? 2 : 1]));
  return {
    sex, face, age, hair: chance(0.72) ? L[sex][int(L[sex].length)] : int(LOOK.hair), beard: f ? 0 : weigh(L.beard), hairColor: R.hairColors[weigh(colors)], skin: R.skins[weigh(skins)], iris: weigh({ 0: 4, 1: 2, 2: 2, 3: 2, 4: 2, 5: 1 }),
    build: weigh({ 0: 4, 1: 2, 2: 2, 3: 1 }), ear: f ? (chance(0.88) ? 1 + int(7) : 0) : chance(0.18) ? weigh({ 1: 4, 2: 1, 3: 1 }) : 0, mark: weigh(f ? { 0: 6, 1: NATIVE.has(race) ? 0 : 3, 4: 2, 5: 2, 6: 1 } : { 0: 6, 1: NATIVE.has(race) ? 0 : 3, 2: 1.5, 3: 1.5, 4: 1, 5: 0.7, 6: 1, 7: 0.7 }), tr,
  };
}

// ---------- картинки ----------
const shots = new Map(), PX = () => Math.round(76 * Math.min(2, Math.max(1.5, devicePixelRatio || 1)));
const keep = (k, cv) => { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); shots.set(k, c); if (shots.size > 160) shots.delete(shots.keys().next().value); };
export const BARE = { chest: 'start_robe', legs: 'start_pants', feet: 'start_shoes' };
/** Картинка в копче. show(p) я иска; вече рисуваното излиза веднага, старата остава, докато дойде новата. */
export function thumb(pv, k0 = 1) {
  const n = Math.round(PX() * k0), cv = h('canvas', { width: n, height: n, 'aria-hidden': 'true' }), el = h('span', { class: 'thumb wait' }, cv); let has = '', job = null;
  return { el, show(p) {
    const k = JSON.stringify(p) + n; if (k === has) return; const hit = shots.get(k), put = (c) => { const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(c, 0, 0, cv.width, cv.height); has = k; el.classList.remove('wait'); };
    if (hit) { shots.delete(k); shots.set(k, hit); put(hit); return; }
    if (!job) { job = document.createElement('canvas'); job.width = job.height = cv.width; } const mine = job; pv.bust(p, mine, () => { keep(k, mine); put(mine); });
  } };
}

/**
 * Панелът „Облик“. C: { race, look }; apply(aim) рисува героя наново и праща камерата; pv е прегледът.
 * → { el, build(), warm(), aim(), forget() }
 */
export function lookEditor({ C, pv, apply }) {
  let tab = 'face', parts = [], past = [], lastKey = '', lastAt = 0, open = false;
  const tabs = h('div', { class: 'seg ltabs', role: 'tablist' }), body = h('div', { class: 'lbody scroll' }), undo = h('button', { type: 'button', class: 'btn small', onclick: () => { const p = past.pop(); lastKey = ''; if (p) { C.look = p; build(); apply('face'); } } }, h('span', null, T('Върни')));
  const dice = h('button', { type: 'button', class: 'btn small dice', onclick: () => { save('dice'); C.look = randomLook(C.race, C.look.sex); lastKey = ''; build(); apply('face'); } }, ico('rotate'), h('span', null, T('Случаен облик')));
  const el = h('div', { class: 'panel cpanel plook' }, tabs, body, h('div', { class: 'lacts' }, dice, undo));
  /** Помни облика отпреди промяната; дърпането на един плъзгач е една стъпка. */
  function save(key) { const t = performance.now(); if (key !== lastKey || t - lastAt > 1200 || key === 'dice') { past.push(structuredClone(C.look)); if (past.length > 40) past.shift(); } lastKey = key; lastAt = t; }
  const set = (key, v, aim) => { if (C.look[key] === v) { apply(aim); return; } save(key); C.look = { ...C.look, [key]: v }; sync(); apply(aim); };
  const base = (o) => ({ classId: 'none', race: C.race, equip: BARE, look: { sex: C.look.sex, face: C.look.face, age: C.look.age, skin: C.look.skin, hairColor: C.look.hairColor, iris: C.look.iris, hair: C.look.sex === 'f' ? 10 : 6, beard: 0, build: 0, ear: 0, mark: 1, ...o } });

  // всяка част е { el, sync(L) }: копчетата се правят веднъж, после само се отбелязват
  const head = (t, now) => h('h4', { class: 'lh' }, t, now);
  function tiles(title, key, n, names, aim, shot, cls = '', skip = -1) {
    const now = h('em'), T1 = Array.from({ length: n }, (_, i) => { const t = thumb(pv, cls ? 1.4 : 1), label = names ? names[i] : T('Лице {n}', { n: i + 1 }); return { t, b: h('button', { type: 'button', hidden: i === skip, class: 'tile', 'data-k': key, 'data-v': i, 'aria-label': label, title: label, onclick: () => set(key, i, aim) }, t.el, names ? h('span', null, label) : null) }; });
    return { el: h('section', null, title ? head(title, now) : null, h('div', { class: 'tiles ' + cls }, T1.map((x) => x.b))), sync(L) { T1.forEach(({ t, b }, i) => { b.classList.toggle('on', L[key] === i); b.setAttribute('aria-pressed', String(L[key] === i)); if (!b.hidden) t.show(shot(i)); }); } };
  }
  function colors(title, key, list, aim, val = (i) => list[i]) {
    const B = list.map((c, i) => { const b = h('button', { type: 'button', class: 'sw', 'data-k': key, 'data-v': i, 'aria-label': `${title} ${i + 1}`, onclick: () => set(key, val(i), aim) }); b.style.background = c; return b; });
    return { el: h('div', { class: 'lr' }, h('span', null, title), h('div', { class: 'sws' }, B)), sync(L) { B.forEach((b, i) => { const on = L[key] === val(i); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); } };
  }
  function seg(title, key, names, aim) {
    const B = names.map((t, i) => h('button', { type: 'button', 'data-k': key, 'data-v': i, onclick: () => set(key, i, aim) }, t));
    return { el: h('div', { class: 'lr' }, h('span', null, title), h('div', { class: 'seg' }, B)), sync(L) { B.forEach((b, i) => { b.classList.toggle('on', L[key] === i); b.setAttribute('aria-pressed', String(L[key] === i)); }); } };
  }
  function traits() {
    const put = (tr) => { save('tr'); C.look = { ...C.look, tr }; sync(); apply('face'); }, none = () => new Array(LOOK.traits).fill(0);
    const S = TR.map(([t, lo, hi], i) => h('input', { type: 'range', min: -LOOK.amp, max: LOOK.amp, step: 1, 'data-tr': i, 'aria-label': t, title: `${lo} / ${hi}`, oninput: (e) => { const tr = [...(C.look.tr || none())]; tr[i] = +e.target.value; put(tr); } }));
    const clear = h('button', { type: 'button', class: 'btn small', onclick: () => put(none()) }, h('span', null, T('Изчисти чертите')));
    return { el: h('details', { class: 'traits', open, ontoggle: (e) => { open = e.target.open; } }, h('summary', null, T('Още черти')), TR.map(([t, lo, hi], i) => h('label', { class: 'tr' }, h('b', null, t), h('small', null, lo), S[i], h('small', null, hi))), clear), sync(L) { S.forEach((s, i) => { const v = L.tr?.[i] || 0; if (+s.value !== v) s.value = v; }); clear.disabled = !L.tr?.some(Boolean); } };
  }
  function build() {
    const L = C.look, sex = L.sex, R = RACES[C.race].look; if (tab === 'beard' && sex === 'f') tab = 'face';
    fill(tabs, TABS.filter(([k]) => k !== 'beard' || sex === 'm').map(([k, t]) => h('button', { type: 'button', role: 'tab', 'data-tab': k, class: k === tab ? 'on' : '', 'aria-selected': String(k === tab), onclick: () => { if (tab === k) return apply(AIM[k]); tab = k; build(); body.scrollTop = 0; apply(AIM[k]); } }, t)));
    parts = {
      face: () => [tiles('', 'face', FACES, null, 'face', (i) => ({ ...base({ face: i }), view: 'face' }), 'big'), seg(T('Години'), 'age', AGE[sex], 'face'), colors(T('Кожа'), 'skin', R.skins, 'face'), colors(T('Очи'), 'iris', R.eyes, 'face', (i) => i), traits()],
      hair: () => [colors(T('Цвят'), 'hairColor', R.hairColors, 'hair'), tiles('', 'hair', LOOK.hair, HAIR[sex], 'hair', (i) => ({ ...base({ hair: i }), view: 'hair' }), 'wide')],
      beard: () => [colors(T('Цвят'), 'hairColor', R.hairColors, 'beard'), tiles('', 'beard', LOOK.beard, BEARD, 'beard', (i) => ({ ...base({ beard: i }), view: 'beard' }), 'wide')],
      deco: () => [tiles(sex === 'f' ? T('Обици') : T('Обица'), 'ear', LOOK.ear, EAR[sex], 'ear', (i) => ({ ...base({ ear: i, face: 0, age: 0, iris: 0 }), view: 'ear' })), tiles(T('Белези'), 'mark', LOOK.mark, MARK, 'face', (i) => ({ ...base({ mark: i }), view: 'face' }), '', NATIVE.has(C.race) ? 1 : -1)],
      body: () => [colors(T('Кожа'), 'skin', R.skins, 'body'), tiles(T('Телосложение'), 'build', LOOK.build, BUILD[sex], 'body', (i) => ({ ...base({ build: i, hair: C.look.hair, beard: C.look.beard, face: 0, age: 0, iris: 0 }), view: 'body' }), 'tall')],
    }[tab](); body.dataset.tab = tab; fill(body, parts.map((p) => p.el)); sync();
  }
  /** Лицата тръгват да се рисуват, още докато играчът чете призванията. */
  const warm = () => { for (let i = 0; i < FACES; i++) thumb(pv, 1.4).show({ ...base({ face: i }), view: 'face' }); };
  function sync() { pv.drop(); for (const p of parts) p.sync(C.look); undo.disabled = !past.length; }
  return { el, build, warm, aim: () => AIM[tab], forget() { past = []; lastKey = ''; } };
}
