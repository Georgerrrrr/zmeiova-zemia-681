// Влачене с мишка и тъч (pointer events). Елемент с _drop(data) приема; _accept(data) казва дали.
import { h } from './dom.js';
export function createDnd(root) {
  let cur = null; const subs = new Set(), tell = (d) => { for (const f of subs) f(d); }; const ghost = h('div', { class: 'ghost', hidden: true }); root.append(ghost);
  const find = (x, y) => { let n = document.elementFromPoint(x, y); while (n && n !== document.body) { if (n._drop && (!n._accept || n._accept(cur.data))) return n; n = n.parentElement; } return null; };
  const glow = (n) => n.classList.toggle('fit', !!cur?.on && !!n._accept(cur.data));
  function start(e) {
    cur.on = true; cur.data = cur.get(); if (!cur.data) { cur = null; return; }
    ghost.textContent = ''; ghost.append(cur.data.ghost); ghost.hidden = false; cur.el.classList.add('dragging'); root.classList.add('drag-on'); tell(cur.data); root.querySelectorAll('.glows').forEach(glow); move(e);
    try { navigator.vibrate?.(12); } catch { /* */ }
  }
  function move(e) {
    ghost.style.transform = `translate(${e.clientX}px,${e.clientY - (cur.touch ? 34 : 0)}px) translate(-50%,-50%) scale(1.12)`;
    edge(e); const o = find(e.clientX, e.clientY); if (o !== cur.over) { cur.over?.classList.remove('over'); o?.classList.add('over'); cur.over = o; }
  }
  /** До горния и долния край на превъртаща се мрежа тя се плъзга сама, за да се стигне друга чанта. */
  function edge(e) {
    cur.at = e; if (cur.roll) return; let n = document.elementFromPoint(e.clientX, e.clientY); while (n && !(n.scrollHeight > n.clientHeight + 4 && n.classList?.contains('scroll'))) n = n.parentElement; if (!n) return;
    const c = cur, tick = () => { if (cur !== c) return; const r = n.getBoundingClientRect(), y = c.at.clientY, v = y < r.top + 22 ? -7 : y > r.bottom - 22 ? 7 : 0, t = n.scrollTop; if (v && c.at.clientX > r.left && c.at.clientX < r.right && y > r.top - 30 && y < r.bottom + 30) n.scrollTop += v; c.roll = v && n.scrollTop !== t ? requestAnimationFrame(tick) : 0; }; tick();
  }
  addEventListener('pointermove', (e) => {
    if (!cur || e.pointerId !== cur.id) return;
    if (!cur.on) { const d = Math.hypot(e.clientX - cur.x, e.clientY - cur.y); if (cur.touch) { if (d > 10) stop(); } else if (d > 5) start(e); return; }
    move(e);
  });
  function stop() { if (!cur) return; clearTimeout(cur.timer); cur.over?.classList.remove('over'); cur.el.classList.remove('dragging'); root.classList.remove('drag-on'); ghost.hidden = true; cur = null; root.querySelectorAll('.fit').forEach((n) => n.classList.remove('fit')); tell(null); }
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
    /** Клетка, която свети, докато се влачи нещо, което приема (и ако е прерисувана по средата). */
    glows(el) { el.classList.add('glows'); glow(el); },
    /** fn(data) при тръгване и fn(null) при край. */
    watch(fn) { subs.add(fn); },
    get active() { return !!cur?.on; },
  };
}
