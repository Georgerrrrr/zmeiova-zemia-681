// Подредба на екрана: къде стоят частите на HUD и колко са големи. Режимът се отваря от менюто.
// Пази се отместване от най-близкия ръб или от центъра, затова важи и при друг размер на прозореца.
import { h, ico, btn, bar, store } from './dom.js';
import { T } from '../i18n/index.js';

const MIN = 0.7, MAX = 1.4, STEP = 0.05, SNAP = 7, EDGE = 10;
const lim = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v)), r2 = (v) => Math.round(v * 100) / 100;
const small = () => innerWidth < 760 || innerHeight < 480;

/**
 * items: [{id, name, icon, el, nom:[ш, в] (размер, докато е празен), px: 0|0.5|1 (неподвижна точка по ширина; без нея: страната на закотвяне),
 * over: id на частта, която расте нагоре и не бива да я закрива; py: 0|1 (расте надолу или нагоре), auto (ширината е по съдържанието), pad: колко стърчи вдясно, ghost(): как изглежда, докато го няма}]
 * mode(on): HUD разделя или събира частите си; на малък екран и на тъч подредбата не важи.
 */
export function createLayout(ctx, root, items, mode) {
  const by = new Map(items.map((i) => [i.id, i])); let active = false, on = false, offAt = -1e9, sel = null, before = '', timer = 0, g = null;
  function read() {
    const s = store.get('layout', null), o = {}; if (s && typeof s === 'object') for (const { id } of items) { const c = s[id]; if (c && [c.ax, c.ay, c.x, c.y, c.s].every(Number.isFinite) && [0, 0.5, 1].includes(c.ax) && [0, 0.5, 1].includes(c.ay)) o[id] = { ax: c.ax, ay: c.ay, x: c.x, y: c.y, s: lim(c.s, MIN, MAX) }; }
    return o;
  }
  let conf = read();
  const isEmpty = (it) => it.el.hidden || !it.el.childElementCount, fx = (it, c) => it.px ?? c.ax;

  // ---------- прилагане ----------
  function apply(it) {
    const c = conf[it.id], st = it.el.style;
    if (!c || !active) { if (it.set) { it.set = false; it.w = 0; for (const k of ['left', 'right', 'top', 'bottom', 'width', 'transform', 'transformOrigin']) st[k] = ''; it.el.classList.remove('at-l'); } return; }
    if (it.auto && !it.set) st.width = 'max-content'; it.set = true; const W = innerWidth, H = innerHeight, w = it.el.offsetWidth || it.nom[0], hh = it.el.offsetHeight || it.nom[1];
    const s = Math.min(c.s, W / (w + (it.pad || 0)), H / hh), px = fx(it, c), py = it.py; let X = lim(c.ax * W + c.x - px * w * s, 0, W - (w + (it.pad || 0)) * s) + px * w * s, Y = lim(c.ay * H + c.y - py * hh * s, 0, H - hh * s) + py * hh * s;
    if (it.over && !on) { const o = by.get(it.over).el.getBoundingClientRect(), l = X - px * w * s; if (Y > o.top && Y - hh * s < o.top && l < o.right && l + w * s > o.left) Y = o.top - 8; } // вторият ред на лентата е пораснал отдолу
    st.left = px === 1 ? 'auto' : r2(X) + 'px'; st.right = px === 1 ? r2(W - X) + 'px' : 'auto'; st.top = py ? 'auto' : r2(Y) + 'px'; st.bottom = py ? r2(H - Y) + 'px' : 'auto';
    st.transform = `${px === 0.5 ? 'translateX(-50%) ' : ''}${s === 1 ? '' : `scale(${r2(s)})`}`.trim() || 'none'; st.transformOrigin = `${px * 100}% ${py * 100}%`; it.el.classList.toggle('at-l', px === 0);
  }
  function applyAll() { const a = !ctx.state.isTouch && !small(); if (a !== active) { active = a; mode(a); } for (const it of items) apply(it); }
  // Съдържанието расте (ефекти, нова поръка, отворен чат): мести се навътре, преди да излезе от екрана.
  const ro = new ResizeObserver((L) => { for (const e of L) { const it = items.find((i) => i.el === e.target); if (it?.set && it.el.offsetWidth) apply(it); } });
  for (const it of items) ro.observe(it.el);
  addEventListener('resize', () => { applyAll(); if (on) { if (!active) end(false); else paint(); } });

  // ---------- мерене ----------
  /** Къде е частта сега, в точки от екрана. Скритите и празните се мерят, все едно са пълни. */
  function box(it) {
    const el = it.el, was = el.hidden, empty = isEmpty(it); if (was) el.hidden = false; const r = el.getBoundingClientRect(); if (was) el.hidden = true;
    const c = conf[it.id], s = c?.s || 1, W = innerWidth, H = innerHeight, w = empty ? Math.max(r.width, it.nom[0] * s) : r.width, hh = empty ? Math.max(r.height, it.nom[1] * s) : r.height;
    const px = c ? fx(it, c) : it.px ?? (r.left > W - r.right ? 1 : 0), l = r.left + px * (r.width - w), t = r.top + it.py * (r.height - hh);
    return { l: lim(l, 0, W - w - (it.pad || 0) * s), t: lim(t, 0, H - hh), w, h: hh, s };
  }
  function put(it, b) {
    const W = innerWidth, H = innerHeight, near = (a, m, z) => (m <= a && m <= z ? 0.5 : a <= z ? 0 : 1); b.l = lim(b.l, 0, W - b.w - (it.pad || 0) * b.s); b.t = lim(b.t, 0, H - b.h);
    const ax = near(b.l, Math.abs(b.l + b.w / 2 - W / 2), W - b.l - b.w), ay = near(b.t, Math.abs(b.t + b.h / 2 - H / 2), H - b.t - b.h), c = { ax, ay, s: b.s };
    c.x = r2(b.l + fx(it, c) * b.w - ax * W); c.y = r2(b.t + it.py * b.h - ay * H); conf[it.id] = c; apply(it);
  }
  function resize(it, s) {
    s = r2(lim(s, MIN, MAX)); const b = box(it), k = s / b.s; if (k === 1) return; if (!conf[it.id]) put(it, { ...b }); const { ax, ay } = conf[it.id], w = b.w * k, hh = b.h * k;
    put(it, { l: b.l + ax * (b.w - w), t: b.t + ay * (b.h - hh), w, h: hh, s }); paint();
  }

  // ---------- режим ----------
  const lay = h('div', { class: 'ledit', hidden: true, role: 'dialog', 'aria-label': T('Подреди екрана') }), gx = h('i', { class: 'lg x', hidden: true }), gy = h('i', { class: 'lg y', hidden: true });
  for (const it of items) {
    it.gh = h('span', { class: 'lgh', 'aria-hidden': 'true' }, it.ghost ? it.ghost() : ico(it.icon));
    it.fr = h('button', { type: 'button', class: 'lf', 'aria-pressed': 'false', 'data-l': it.id, onfocus: () => pick(it), onpointerdown: (e) => grab(e, it) }, it.gh, h('span', { class: 'ln' }, it.name));
  }
  const what = h('b'), range = h('input', { type: 'range', min: MIN * 100, max: MAX * 100, step: STEP * 100, 'aria-label': T('Размер'), oninput: () => sel && resize(sel, range.value / 100), onpointerup: () => range.blur() }), pct = h('em');
  const less = h('button', { type: 'button', class: 'ib', 'aria-label': T('Смали'), title: T('Смали'), onclick: () => sel && resize(sel, box(sel).s - STEP) }, h('b', null, '−')), more = h('button', { type: 'button', class: 'ib', 'aria-label': T('Уголеми'), title: T('Уголеми'), onclick: () => sel && resize(sel, box(sel).s + STEP) }, h('b', null, '+'));
  const head = h('header', null, h('h2', null, T('Подреди екрана')));
  const tool = h('div', { class: 'ltool' }, head, h('p', null, T('Влачи частите с мишката. Стрелките местят избраната с по една точка, а с Shift с по десет.')), h('div', { class: 'lsize' }, what, less, range, more, pct),
    h('div', { class: 'acts' }, btn(T('Върни по подразбиране'), () => { conf = {}; applyAll(); paint(); }, 'small'), h('span', { class: 'sp' }), btn(T('Отказ'), () => end(false), 'small'), btn(T('Готово'), () => end(true), 'gold small')));
  lay.append(...items.map((i) => i.fr), gx, gy, tool); root.append(lay);

  function pick(it) { if (sel === it) return; sel = it; for (const i of items) { i.fr.classList.toggle('on', i === it); i.fr.setAttribute('aria-pressed', String(i === it)); } bars(); }
  function bars() { const s = sel ? conf[sel.id]?.s || 1 : 1; what.textContent = sel ? sel.name : T('Избери част'); range.disabled = !sel; less.disabled = !sel || s <= MIN; more.disabled = !sel || s >= MAX; range.value = Math.round(s * 100); range.style.setProperty('--p', (s - MIN) / (MAX - MIN) * 100 + '%'); pct.textContent = Math.round(s * 100) + '%'; }
  function paint() {
    if (!on) return; const L = items.map((it) => [it, box(it), isEmpty(it)]);
    for (const [it, b, empty] of L) {
      const st = it.fr.style; st.transform = `translate(${r2(b.l)}px,${r2(b.t)}px)`; st.width = r2(b.w) + 'px'; st.height = r2(b.h) + 'px'; st.zIndex = it === sel ? 40 : 1 + L.filter((o) => o[1].w * o[1].h > b.w * b.h).length;
      it.fr.classList.toggle('no', empty); it.fr.classList.toggle('thin', b.h < 34); it.gh.style.transform = `scale(${b.s})`; it.b = b;
    }
    bars();
  }
  /** Прилепва към ръбове, центъра и другите части. Връща поправката и линията, към която е прилепнало. */
  function snap(edges, lines) { let d = SNAP, at = null; for (const e of edges) for (const v of lines) if (Math.abs(v - e) < Math.abs(d)) { d = v - e; at = v; } return at == null ? [0, null] : [d, at]; }
  function grab(e, it) {
    if (e.button) return; e.preventDefault(); it.fr.focus({ preventScroll: true }); pick(it); paint(); const b = it.b; g = { it, x: e.clientX, y: e.clientY, l: b.l, t: b.t, go: false, xs: [0, EDGE, innerWidth / 2, innerWidth - EDGE, innerWidth], ys: [0, EDGE, innerHeight / 2, innerHeight - EDGE, innerHeight] };
    for (const o of items) if (o !== it) { g.xs.push(o.b.l, o.b.l + o.b.w); g.ys.push(o.b.t, o.b.t + o.b.h); } it.fr.setPointerCapture(e.pointerId);
  }
  function drag(e) {
    if (!g) return; const dx = e.clientX - g.x, dy = e.clientY - g.y; if (!g.go) { if (Math.hypot(dx, dy) < 3) return; g.go = true; lay.classList.add('go'); }
    const it = g.it, b = box(it); let l = lim(Math.round(g.l + dx), 0, innerWidth - b.w), t = lim(Math.round(g.t + dy), 0, innerHeight - b.h), x = null, y = null;
    if (!e.shiftKey) { let d; [d, x] = snap([l, l + b.w / 2, l + b.w], g.xs); l += d; [d, y] = snap([t, t + b.h / 2, t + b.h], g.ys); t += d; }
    put(it, { ...b, l, t }); gx.hidden = x == null; gy.hidden = y == null; gx.style.transform = `translateX(${lim(x ?? 0, 0, innerWidth - 1)}px)`; gy.style.transform = `translateY(${lim(y ?? 0, 0, innerHeight - 1)}px)`; paint();
  }
  const drop = () => { g = null; gx.hidden = gy.hidden = true; lay.classList.remove('go'); };
  lay.addEventListener('pointermove', drag); lay.addEventListener('pointerup', drop); lay.addEventListener('pointercancel', drop); lay.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  // Кутията с бутоните също се мести: под нея може да има нещо.
  let hold = null; head.addEventListener('pointerdown', (e) => { if (e.button) return; const r = tool.getBoundingClientRect(); hold = { x: e.clientX - r.left, y: e.clientY - r.top }; head.setPointerCapture(e.pointerId); });
  head.addEventListener('pointermove', (e) => { if (hold) at(e.clientX - hold.x, e.clientY - hold.y); }); for (const k of ['pointerup', 'pointercancel']) head.addEventListener(k, () => { hold = null; });
  const at = (x, y) => { tool.style.left = lim(x, 0, innerWidth - tool.offsetWidth) + 'px'; tool.style.top = lim(y, 0, innerHeight - tool.offsetHeight) + 'px'; };

  // Клавишите са за подредбата: играта не чува нищо, докато трае.
  addEventListener('keydown', (e) => {
    if (!on || e.code === 'F11' || document.querySelector('.modal')) return; e.stopImmediatePropagation(); const a = document.activeElement;
    if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat) end(false); return; }
    if (e.code === 'Tab') { // обикаля само вътре в режима
      const f = [...lay.querySelectorAll('button:not(:disabled),input:not(:disabled)')], i = f.indexOf(a); e.preventDefault(); f[(i + (e.shiftKey ? (i < 0 ? 0 : f.length - 1) : 1) + f.length) % f.length].focus(); return;
    }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code], z = /^(Equal|NumpadAdd)$/.test(e.code) ? STEP : /^(Minus|NumpadSubtract)$/.test(e.code) ? -STEP : 0;
    if (d && a !== range) { e.preventDefault(); if (!sel) return; const b = box(sel), k = e.shiftKey ? 10 : 1; put(sel, { ...b, l: b.l + d[0] * k, t: b.t + d[1] * k }); paint(); } else if (z) { e.preventDefault(); if (sel) resize(sel, box(sel).s + z); } else if (!/^(Enter|NumpadEnter|Space)$/.test(e.code) && !d) e.preventDefault();
  }, true);

  function start() {
    if (on || !active || ctx.state.phase !== 'game') return; ctx.closeAll(); ctx.tips.hide(true); on = true; before = JSON.stringify(conf); sel = null; lay.hidden = false; root.classList.add('laying');
    for (const i of items) { i.fr.classList.remove('on'); i.fr.setAttribute('aria-pressed', 'false'); } paint(); tool.style.left = tool.style.top = ''; const r = tool.getBoundingClientRect(); at((innerWidth - r.width) / 2, (innerHeight - r.height) * 0.45); timer = setInterval(() => { if (!g) paint(); }, 250);
  }
  /** keep: пази новата подредба; иначе се връща както беше. */
  function end(keep) {
    if (!on) return; on = false; offAt = performance.now(); clearInterval(timer); drop(); hold = null; if (keep) store.set('layout', conf); else conf = JSON.parse(before); applyAll(); lay.hidden = true; root.classList.remove('laying'); if (lay.contains(document.activeElement)) document.activeElement.blur();
  }
  ctx.bus.on('phase', () => end(false)); applyAll();
  return { start, end, apply: applyAll, can: () => active, scale: (id) => (active && conf[id]?.s) || 1, get on() { return on; },
    /** Докато трае и миг след изход: Esc, който е изхвърлил и цял екран, да не отвори менюто. */
    get busy() { return on || performance.now() - offAt < 400; } };
}

/** Примерни части за онова, което сега го няма на екрана. */
const full = (cls, v) => { const b = bar(cls, ''); b.el.removeAttribute('role'); b.el.removeAttribute('aria-label'); b.el.firstChild.style.setProperty('--v', v); return b.el; };
export const ghosts = {
  target: () => h('span', { class: 'tf hostile' }, h('span', { class: 'pfb' }, h('span', { class: 'row' }, h('b', { class: 'nm' }, ' ')), full('hp', 0.7)), h('span', { class: 'medbtn' }, h('span', { class: 'medal' }, ico('skull')), h('span', { class: 'ringo' }))),
  party: () => h('span', { class: 'party' }, [0.9, 0.55, 0.75].map((v) => h('span', { class: 'pm' }, h('span', { class: 'medal sm' }, ico('person')), h('span', { class: 'pb' }, h('span', { class: 'nm' }, ' '), full('hp', v), full('res', v))))),
  cast: () => h('span', { class: 'cast mine' }, h('i', { style: { transform: 'scaleX(.6)', '--cc': '#e8b94a' } })),
};
