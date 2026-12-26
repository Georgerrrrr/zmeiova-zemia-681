// Мишката остава в играта на цял екран, когато има още екрани (Windows, ClipCursor). Electron няма такава команда, затова се вика самата Windows.
// Windows сваля ограничението при всяка смяна на прозореца, затова го подновяваме, докато играта е отпред. Друго тук не се пипа.
let api = null;
if (process.platform === 'win32') try {
  const { default: koffi } = await import('koffi'), u = koffi.load('user32.dll'); koffi.struct('RECT', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' });
  api = { clip: u.func('int __stdcall ClipCursor(const RECT *r)'), now: u.func('int __stdcall GetClipCursor(_Out_ RECT *r)'), rect: u.func('int __stdcall GetWindowRect(uintptr_t w, _Out_ RECT *r)') };
} catch (e) { console.error('[мишка]', e.message); }

export const canHold = !!api;
/** Ограничението в момента: за проверка. */
export const clipNow = () => { const r = {}; return api && api.now(r) ? r : null; };
/** wanted(): трябва ли мишката да е вътре точно сега. Връща {check, stop}. */
export function holdMouse(win, wanted) {
  if (!api) return { check() {}, stop() {} };
  let held = false; const free = () => { if (held) { held = false; api.clip(null); } };
  function check() {
    if (win.isDestroyed() || !win.isFocused() || win.isMinimized() || !wanted()) return free();
    const b = win.getNativeWindowHandle(), w = {}, c = {}; if (!api.rect(b.length === 8 ? b.readBigUInt64LE() : b.readUInt32LE(), w)) return;
    held = true; // докато камерата се върти, Chromium държи мишката в по-тесен правоъгълник: него не го разширяваме
    if (api.now(c) && c.left >= w.left && c.top >= w.top && c.right <= w.right && c.bottom <= w.bottom) return;
    api.clip(w);
  }
  const t = setInterval(check, 150); win.on('focus', check); win.on('blur', free);
  return { check, stop() { clearInterval(t); free(); } };
}
