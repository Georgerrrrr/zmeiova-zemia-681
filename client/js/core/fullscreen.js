// Цял екран, в който Esc отваря менюто, вместо да изхвърля играча в прозорец.
// Браузърът го позволява чрез navigator.keyboard.lock (Chrome, Edge, приложението). Където го няма (Firefox, Safari, чужда рамка),
// остават две пътеки: родният F11 не излиза с Esc, а след изхвърляне менюто пак се отваря и предлага връщане.
const doc = document, top = (() => { try { return window.top === window; } catch { return false; } })();
let wanted = false, locked = false, onKicked = () => {};

const lock = async () => { try { if (!navigator.keyboard?.lock) return false; await navigator.keyboard.lock(['Escape', 'KeyW', 'KeyT', 'KeyN']); return true; } catch { return false; } };

/** Екранът на приложението за компютър: {mode: full|free|window, hold: може ли да държи мишката}. В браузър остава null. */
let app = null; const subs = new Set();
addEventListener('appscreen', (e) => { app = e.detail; for (const f of subs) f(); });
export const appScreen = () => app, onAppScreen = (f) => subs.add(f);
/** Приложението чете адреса: пишем желанието в него и го връщаме, защото там стои и ключът на домакина. */
export function setAppScreen(mode) { const old = location.pathname + location.search + location.hash; history.replaceState(history.state, '', '#screen=' + mode); setTimeout(() => history.replaceState(history.state, '', old)); }

export const canFullscreen = () => !!doc.documentElement.requestFullscreen && doc.fullscreenEnabled !== false;
export const isFullscreen = () => (app ? app.mode !== 'window' : !!doc.fullscreenElement);
/** Изхвърлен ли е играчът от Esc, без да го е искал. */
export const wasKicked = () => wanted && !doc.fullscreenElement;

/** Влиза или излиза. Ctrl+W/T/N също остават за играта. Връща true, ако Esc вече е на играта. */
export async function toggleFullscreen() {
  if (app) { setAppScreen(app.mode === 'window' ? 'full' : 'window'); return true; }
  if (doc.fullscreenElement) { wanted = false; navigator.keyboard?.unlock?.(); await doc.exitFullscreen().catch(() => {}); return true; }
  try { await doc.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { return false; }
  wanted = true; return (locked = await lock());
}

export function initFullscreen(kicked) {
  onKicked = kicked;
  doc.addEventListener('fullscreenchange', () => {
    if (doc.fullscreenElement) return;
    navigator.keyboard?.unlock?.();
    if (!wanted) return;
    if (locked) wanted = false; // Esc е бил на играта: играчът е излязъл нарочно (задържан Esc)
    else setTimeout(() => onKicked(), 120);
  });
  // F11 минава през нас само където можем да вземем Esc; иначе родният F11 е по-добър
  addEventListener('keydown', (e) => { if (app || e.code !== 'F11' || e.repeat || !top || !navigator.keyboard?.lock || !canFullscreen()) return; e.preventDefault(); toggleFullscreen(); }, true);
}
