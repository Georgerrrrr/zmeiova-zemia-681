// Клавиатура, мишка и тъч → намерения. Не знае нищо за играта.
import { actionFor, codeOf } from './keys.js';
export function createInput(canvas, h) {
  // h: {key(code, e), click(ndcX, ndcY, button), wheel(d), typing(), look(dx, dy)}
  const keys = new Set(), move = { x: 0, y: 0 }, held = {};
  addEventListener('keydown', (e) => {
    if (h.typing()) { keys.clear(); if (e.code === 'Escape') h.key('Escape', e); return; }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && /^Key[CVX]$/.test(e.code)) { /* копиране и поставяне: остават на браузъра, и когато V е бутон в играта */ } else if (['Tab', 'Space', 'F1', 'F2', 'F3', 'Slash', 'Quote', 'Backspace', 'AltLeft', 'AltRight'].includes(e.code) || actionFor(e) || (e.altKey && /^Digit/.test(e.code)) || (e.ctrlKey && !e.metaKey && /^(Key|Digit)/.test(e.code))) e.preventDefault();
    // Alt не се помни: всяко натискане носи своя altKey, затова след Alt+Tab нищо не остава задържано
    if (!e.repeat) h.key(e.code, e);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => { if (/^Alt/.test(e.code) && !h.typing()) e.preventDefault(); keys.delete(e.code); h.keyup?.(e.code); });
  addEventListener('blur', () => { keys.clear(); for (const k in held) held[k] = false; drag = null; unlock(); });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const ndc = (e) => { const r = canvas.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1]; };
  function unlock() { if (document.pointerLockElement === canvas) document.exitPointerLock(); }
  const mouse = { x: 0, y: 0 }; let over = false, drag = null, joy = null, cam = null, pinch = 0;
  const touches = new Map();
  canvas.addEventListener('pointerenter', () => { over = true; }); canvas.addEventListener('pointerleave', () => { over = false; });
  canvas.addEventListener('pointerdown', (e) => {
    document.activeElement?.blur?.();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* синтетично събитие */ }
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const p = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
      if (!joy && e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.35) { joy = p; stick(true, p); } else cam = p;
      return;
    }
    drag = { b: e.button, on: e.buttons, x: e.clientX, y: e.clientY, moved: 0, held: false };
  });
  canvas.addEventListener('pointermove', (e) => {
    [mouse.x, mouse.y] = ndc(e);
    if (e.pointerType === 'touch') {
      if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (joy?.id === e.pointerId) {
        const dx = e.clientX - joy.sx, dy = e.clientY - joy.sy, d = Math.hypot(dx, dy) || 1, m = Math.min(1, d / 52);
        move.x = dx / d * m; move.y = -dy / d * m; knob.style.transform = `translate(${dx / d * m * 38}px,${dy / d * m * 38}px)`;
      } else if (cam?.id === e.pointerId) {
        const dx = e.clientX - cam.x, dy = e.clientY - cam.y; cam.x = e.clientX; cam.y = e.clientY; cam.moved += Math.abs(dx) + Math.abs(dy);
        if (!joy && touches.size === 2) {
          const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinch) h.wheel((pinch - d) * 2); pinch = d;
        } else h.look(dx * 1.6, dy * 1.6);
      }
      return;
    }
    if (!drag) return;
    // заключеният показалец върти безкрайно, без да опира в ръба на екрана
    const lk = document.pointerLockElement === canvas, dx = lk ? Math.max(-250, Math.min(250, e.movementX)) : e.clientX - drag.x, dy = lk ? Math.max(-250, Math.min(250, e.movementY)) : e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved > 5) { if (!drag.lock) { drag.lock = true; try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* и без заключване се върти */ } } h.look(dx, dy); }
  });
  // вторият бутон идва само като mousedown/mouseup; при заключен показалец e.buttons на движението не е сигурен
  const chord = (e) => { if (!drag) return; if (e.buttons & ~drag.on) drag.held = true; drag.on = e.buttons; };
  addEventListener('mousedown', chord, true); addEventListener('mouseup', chord, true);
  const up = (e) => {
    if (e.pointerType === 'touch') {
      touches.delete(e.pointerId); pinch = 0;
      if (joy?.id === e.pointerId) { joy = null; move.x = move.y = 0; stick(false); }
      else if (cam?.id === e.pointerId) { if (cam.moved < 12 && performance.now() - cam.t < 350 && e.type === 'pointerup') h.click(...ndc(e), 0); cam = null; }
      return;
    }
    if (drag && !drag.held && drag.moved <= 5 && e.type === 'pointerup') h.click(...ndc(e), drag.b);
    drag = null; unlock(); h.look(0, 0);
  };
  document.addEventListener('pointerlockchange', () => { if (!drag) unlock(); });
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); h.wheel(e.deltaY); }, { passive: false });

  const base = document.createElement('div'); base.id = 'stick';
  base.style.cssText = 'position:fixed;width:112px;height:112px;margin:-56px 0 0 -56px;border-radius:50%;border:2px solid #e9d9a877;background:#1a120a55;pointer-events:none;display:none;z-index:5';
  const knob = document.createElement('div');
  knob.style.cssText = 'position:absolute;left:32px;top:32px;width:48px;height:48px;border-radius:50%;background:#e9d9a8aa';
  base.append(knob); document.body.append(base);
  function stick(on, p) { base.style.display = on ? 'block' : 'none'; if (on) { base.style.left = p.sx + 'px'; base.style.top = p.sy + 'px'; knob.style.transform = ''; } }

  return {
    mouse, held,
    axis() {
      const k = (a, b) => (keys.has(codeOf(a)) || keys.has(b) ? 1 : 0);
      const right = !!drag && (drag.on & 2) > 0, both = !!drag && (drag.on & 3) === 3, ad = k('turnR', 'ArrowRight') - k('turnL', 'ArrowLeft');
      // десният бутон прави A/D настрани; без него обръщат героя
      let x = k('right') - k('left') + (right ? ad : 0) + move.x, y = Math.max(k('forward', 'ArrowUp'), both ? 1 : 0) - k('back', 'ArrowDown') + move.y;
      x = Math.max(-1, Math.min(1, x)); const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } return { x, y, turn: right ? 0 : ad, free: !!(move.x || move.y) };
    },
    /** Десният бутон води героя: влачи се или се държи заедно с левия. */
    steering: () => !!drag && (drag.on & 2) > 0 && (drag.moved > 5 || drag.held),
    down: (c) => keys.has(c), on: (id) => keys.has(codeOf(id)) || (codeOf(id) === 'ShiftLeft' && keys.has('ShiftRight')), dragging: () => !!drag && drag.moved > 5, overWorld: () => over,
    clear() { keys.clear(); },
  };
}
