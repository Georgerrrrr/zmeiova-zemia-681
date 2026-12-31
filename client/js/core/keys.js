// Клавишите на играча: действие → клавиш. Смяната се пази на компютъра; незададен клавиш е ''.
import { T } from '../i18n/index.js';
const STORE = 'z681.keys';
/** [действие, име, клавиш по подразбиране] по групи. Прозорците носят името на прозореца. */
export const GROUPS = [
  [T('Прозорци'), [['inventory', T('Раница'), 'KeyB'], ['character', T('Герой'), 'KeyC'], ['spells', T('Умения'), 'KeyP'], ['talents', T('Таланти'), 'KeyN'], ['quests', T('Поръки'), 'KeyL'], ['map', T('Карта'), 'KeyM'], ['crafting', T('Занаят'), 'KeyK'], ['professions', T('Умения на ръцете'), 'KeyJ'], ['social', T('Дружина'), 'KeyO'], ['help', T('Помощ'), 'F1'], ['report', T('Докладвай проблем'), 'F2']]],
  [T('Движение'), [['forward', T('Напред'), 'KeyW'], ['back', T('Назад'), 'KeyS'], ['turnL', T('Обръщане наляво'), 'KeyA'], ['turnR', T('Обръщане надясно'), 'KeyD'], ['left', T('Настрани наляво'), 'KeyQ'], ['right', T('Настрани надясно'), 'KeyR'], ['jump', T('Скок'), 'Space'], ['autorun', T('Тичай сам напред'), 'NumLock'], ['sprint', T('Спринт'), 'ShiftLeft'], ['dodge', T('Претъркулване'), 'KeyV'], ['down', T('Под вода: надолу'), 'KeyX'], ['mount', T('Яхни коня'), 'KeyH'], ['zmey', T('Яхни змея или слез'), 'KeyG'], ['spusk', T('Змеят слиза надолу'), 'KeyF']]],
  [T('Бой'), [['interact', T('Копай, сечи, събирай, говори, вземи'), 'KeyE'], ['next', T('Следващ враг'), 'Tab'], ['sheathe', T('Прибери или извади оръжието'), 'KeyZ'], ['attack', T('Автоматичен удар'), ''], ...Array.from({ length: 10 }, (_, i) => ['bar' + i, T('Умение {n} от лентата', { n: i + 1 }), 'Digit' + (i + 1) % 10])]],
  [T('Втори ред на лентата'), Array.from({ length: 10 }, (_, i) => ['bar' + (i + 10), T('Умение {n} от втория ред', { n: i + 1 }), 'Alt+Digit' + (i + 1) % 10])],
];
const ALL = GROUPS.flatMap((g) => g[1]), DEF = Object.fromEntries(ALL.map(([id, , k]) => [id, k])), NAMES = Object.fromEntries(ALL.map(([id, t]) => [id, t]));
export const WINDOWS = new Set(GROUPS[0][1].map(([id]) => id));
/** Тези не се дават на друго действие: меню, чат и клавишите на браузъра. */
const FIXED = /^(Escape|Enter|NumpadEnter|F5|F8|F11|F12|Meta.*|OS.*|Alt.*|Control.*|ContextMenu|CapsLock|Arrow.*|PrintScreen|)$/;
/** 'Alt+…' е клавиш, натиснат заедно с Alt. Действията, които се държат (ходене), не приемат такъв: Alt се пуска незабелязано. */
const base = (c) => c.replace(/^Alt\+/, ''), HELD = new Set(GROUPS[1][1].map(([id]) => id));
const allowed = (id, c) => !FIXED.test(base(c)) && !(c !== base(c) && (HELD.has(id) || /^(F4|Tab|Space)$/.test(base(c))));
let map = { ...DEF }, act = {}; const subs = new Set();
const index = () => { act = {}; for (const id in map) if (map[id]) act[map[id]] = id; };
try { const s = JSON.parse(localStorage.getItem(STORE) || '{}'); for (const id in s) if (id in DEF && typeof s[id] === 'string' && (!s[id] || allowed(id, s[id]))) { for (const o in map) if (s[id] && map[o] === s[id] && !(o in s)) map[o] = ''; map[id] = s[id]; } } catch { /* без localStorage */ } index();
function save() { index(); const d = {}; for (const id in map) if (map[id] !== DEF[id]) d[id] = map[id]; try { localStorage.setItem(STORE, JSON.stringify(d)); } catch { /* без localStorage */ } for (const f of subs) f(); }

export const codeOf = (id) => map[id], 
  /** Действието за натиснатия клавиш. С Alt важи само собственото му действие, а от останалите всичко без лентата: Alt+1 никога не е 1. */
  actionFor = (e) => { const k = act[e.code]; return e.altKey ? act['Alt+' + e.code] || (/^bar/.test(k || '') ? undefined : k) : k; },
  /** Натиснатото като клавиш за запис; null е самият Alt: чака се другият. */
  comboOf = (e) => (/^Alt/.test(e.code) ? null : (e.altKey ? 'Alt+' : '') + e.code), onKeys = (f) => subs.add(f), changed = () => Object.keys(DEF).some((id) => map[id] !== DEF[id]);
/** Надпис за клавиш, както е изписан на клавиатурата. */
export function nameOf(code) { return !code ? '' : code !== base(code) ? 'Alt+' + nameOf(base(code)) : code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ').replace(/^Shift(Left|Right)$/, 'Shift').replace(/^(Bracket|Semicolon|Quote|Comma|Period|Slash|Backslash|Minus|Equal|Backquote|IntlBackslash).*/, (m) => ({ BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', IntlBackslash: '\\' }[m] || m)); }
export const keyName = (id) => nameOf(map[id]);
/** Дава клавиша на действието. Връща {ok, lost}: lost е името на действието, което го е имало и остава без клавиш. */
export function bind(id, code) { if (!allowed(id, code)) return { ok: false }; if (code === 'ShiftRight') code = 'ShiftLeft'; const o = act[code]; if (o && o !== id) map[o] = ''; map[id] = code; save(); return { ok: true, lost: o && o !== id ? NAMES[o] : null }; }
export function unbind(id) { map[id] = ''; save(); }
export function resetKeys() { map = { ...DEF }; save(); }
