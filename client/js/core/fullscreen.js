// Цял екран, в който Esc отваря менюто, вместо да изхвърля играча в прозорец.
// Браузърът го позволява чрез navigator.keyboard.lock (Chrome, Edge, приложението). Където го няма (Firefox, Safari, чужда рамка),
// остават две пътеки: родният F11 не излиза с Esc, а след изхвърляне менюто пак се отваря и предлага връщане.
const doc = document, top = (() => { try { return window.top === window; } catch { return false; } })();
let wanted = false, locked = false, onKicked = () => {};

const lock = async () => { try { if (!navigator.keyboard?.lock) return false; await navigator.keyboard.lock(['Escape', 'KeyW', 'KeyT', 'KeyN']); return true; } catch { return false; } };

export const canFullscreen = () => !!doc.documentElement.requestFullscreen && doc.fullscreenEnabled !== false;
export const isFullscreen = () => !!doc.fullscreenElement;
/** Изхвърлен ли е играчът от Esc, без да го е искал. */
export const wasKicked = () => wanted && !doc.fullscreenElement;

/** Влиза или излиза. Ctrl+W/T/N също остават за играта. Връща true, ако Esc вече е на играта. */
export async function toggleFullscreen() {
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
  addEventListener('keydown', (e) => { if (e.code !== 'F11' || e.repeat || !top || !navigator.keyboard?.lock || !canFullscreen()) return; e.preventDefault(); toggleFullscreen(); }, true);
}
