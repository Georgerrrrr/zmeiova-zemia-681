// Състояние на клиента и шина за събития.
const listeners = new Map();
export const bus = {
  on(ev, fn) { if (!listeners.has(ev)) listeners.set(ev, new Set()); listeners.get(ev).add(fn); return () => listeners.get(ev)?.delete(fn); },
  emit(ev, data) { const set = listeners.get(ev); if (!set) return; for (const fn of [...set]) { try { fn(data); } catch (e) { console.error('[bus]', ev, e); } } },
};

const SETTINGS_KEY = 'z681.settings';
function guessQuality() {
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8;
  if (cores <= 2 || mem <= 4) return 'low';
  return matchMedia('(pointer: coarse)').matches ? 'low' : 'medium';
}
export const defaults = () => ({ quality: guessQuality(), volume: 0.8, music: 0.5, voice: 0.9, sensitivity: 1, brightness: 1, dynamicRes: true, calmCam: false, lang: 'bg' });
function loadSettings() {
  const def = defaults();
  try { return { ...def, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; } catch { return def; }
}
/** Графиката и езикът от настройките на лаунчера (?gfx=…&lang=…) важат при отваряне; после адресът се чисти, за да не връща старото при презареждане. */
export function fromLauncher(search, S) {
  const q = new URLSearchParams(search), gfx = q.get('gfx'), lang = q.get('lang'); if (gfx === null) return null;
  if (['low', 'medium', 'high', 'ultra'].includes(gfx)) { S.quality = gfx; S.qualityPicked = true; } else if (gfx === 'auto' && S.qualityPicked) { /* празно: в лаунчера още не е избирано и остава избраното в играта */ S.quality = guessQuality(); delete S.qualityPicked; }
  if (lang === 'bg' || lang === 'en') S.lang = lang; q.delete('gfx'); q.delete('lang'); return String(q);
}
export function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings)); } catch { /* без localStorage */ } }

export const state = {
  phase: 'login', me: null, ents: new Map(), structs: new Map(), nodesDown: new Set(),
  party: null, chars: [], online: 0, ping: 0, timeOffset: 0,
  serverTime() { return Date.now() + this.timeOffset; },
  targetId: null, hover: null, near: null,
  isTouch: matchMedia('(pointer: coarse)').matches, settings: loadSettings(),
  pos: { x: 0, y: 0, z: 0, yaw: 0 }, solo: false, official: false, // official: официалният свят (сървърът го казва при входа)
  heroPacks: Object.create(null), heroGone: [], heroMine: [], heroWorld: '', heroVer: 0, // снимки на моите герои по uid; приложението ги чете и ги носи в другите светове
};
try {
  const rest = fromLauncher(location.search, state.settings);
  if (rest !== null) { saveSettings(); sessionStorage.setItem('z681.launcher', '1'); history.replaceState(history.state, '', location.pathname + (rest && '?' + rest) + location.hash); }
  state.launcher = !!sessionStorage.getItem('z681.launcher'); // графиката, езикът и акаунтът се избират в лаунчера
} catch { /* без адрес или без памет: важат настройките на страницата */ }
export function setPhase(p) { if (state.phase !== p) { state.phase = p; bus.emit('phase', p); } }
export function setTarget(id) {
  id = id ?? null; if (state.targetId === id) return;
  state.targetId = id; bus.emit('target', id);
}
