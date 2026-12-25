// Влачене с мишка и тъч (pointer events). Елемент с _drop(data) приема; _accept(data) казва дали.
import { h } from './dom.js';
export function createDnd(root) {
  let cur = null; const ghost = h('div', { class: 'ghost', hidden: true }); root.append(ghost);
  const find = (x, y) => { let n = document.elementFromPoint(x, y); while (n && n !== document.body) { if (n._drop && (!n._accept || n._accept(cur.data))) return n; n = n.parentElement; } return null; };
  function start(e) {
    cur.on = true; cur.data = cur.get(); if (!cur.data) { cur = null; return; }
    ghost.textContent = ''; ghost.append(cur.data.ghost); ghost.hidden = false; cur.el.classList.add('dragging'); root.classList.add('drag-on'); move(e);
    try { navigator.vibrate?.(12); } catch { /* */ }
  }
  function move(e) {
    ghost.style.transform = `translate(${e.clientX}px,${e.clientY - (cur.touch ? 34 : 0)}px) translate(-50%,-50%) scale(1.12)`;
    const o = find(e.clientX, e.clientY); if (o !== cur.over) { cur.over?.classList.remove('over'); o?.classList.add('over'); cur.over = o; }
  }
  addEventListener('pointermove', (e) => {
    if (!cur || e.pointerId !== cur.id) return;
    if (!cur.on) { const d = Math.hypot(e.clientX - cur.x, e.clientY - cur.y); if (cur.touch) { if (d > 10) stop(); } else if (d > 5) start(e); return; }
    move(e);
  });
  function stop() { if (!cur) return; clearTimeout(cur.timer); cur.over?.classList.remove('over'); cur.el.classList.remove('dragging'); root.classList.remove('drag-on'); ghost.hidden = true; cur = null; }
  addEventListener('pointerup', (e) => {
    if (!cur || e.pointerId !== cur.id) return; const c = cur;
    if (c.on) {
      const o = find(e.clientX, e.clientY), inUi = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.win,.hud-solid,.modal');
      stop(); const kill = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; addEventListener('click', kill, { capture: true, once: true }); setTimeout(() => removeEventListener('click', kill, true), 40);
      if (o) o._drop(c.data); else if (!inUi) c.data.outside?.();
    } else stop();
  });
  addEventListener('pointercancel', stop);
  addEventListener('touchmove', (e) => { if (cur?.on) e.preventDefault(); }, { passive: false });
  addEventListener('contextmenu', (e) => { if (cur?.touch) e.preventDefault(); });
  return {
    /** get() → {kind, …, ghost:Element, outside?()} | null */
    source(el, get) {
      el.classList.add('drag-src');
      el.addEventListener('pointerdown', (e) => {
        if (e.button || cur) return; const touch = e.pointerType !== 'mouse';
        cur = { el, get, id: e.pointerId, x: e.clientX, y: e.clientY, touch, on: false, over: null };
        if (touch) { const c = cur, ev = { clientX: e.clientX, clientY: e.clientY }; c.timer = setTimeout(() => { if (cur === c) start(ev); }, 230); }
      });
      el.addEventListener('dragstart', (e) => e.preventDefault());
    },
    target(el, accept, drop) { el._accept = accept; el._drop = drop; },
    get active() { return !!cur?.on; },
  };
}
