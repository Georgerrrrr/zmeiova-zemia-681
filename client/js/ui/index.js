// Интерфейс на играта: прозорци, HUD и екрани преди влизане. Вход: createUI (docs/CONTRACT.md §6).
import { h, ico, btn, store } from './dom.js';
import { createTips } from './tips.js';
import { createDnd } from './dnd.js';
import { createHud } from './hud.js';
import { createAppUpdate } from './appupdate.js';
import { createLinkCard } from './linkcard.js';
import { createLogin } from './login.js';
import { itemSlot } from './gear.js';
import { item } from './names.js';
import { inventory, character } from './win/bag.js';
import { crafting, professions } from './win/craft.js';
import { quests, talents, spells } from './win/hero.js';
import { npc } from './win/town.js';
import { social, menu, help, news, credits } from './win/misc.js';
import { admin } from './win/admin.js';
import { loot } from './win/loot.js';
import { report } from './win/report.js';
import { trade } from './win/trade.js';
import { look, inspect } from './win/look.js';
import { ime } from './win/ime.js';
import { zmeyche } from './win/zmeyche.js';
import { createMig } from './zmeyche.js';
import { createSpomen } from './spomen.js';
import { createPlayerMenu } from './playermenu.js';
import map from './win/map.js';
import { T } from '../i18n/index.js';

const DEFS = Object.fromEntries([inventory, character, crafting, professions, quests, talents, spells, npc, loot, trade, social, menu, help, news, credits, map, admin, report, look, inspect, ime, zmeyche].map((d) => [d.id, d]));
const PAIR = new Set(['inventory>character', 'character>inventory', 'inventory>loot', 'loot>inventory', 'character>loot', 'loot>character', 'inspect>inventory', 'inventory>inspect', 'talents>character', 'character>talents']); // тези могат да стоят отворени заедно

export function createUI({ root, state, bus, net, actions }) {
  if (!document.querySelector('link[href*="css/ui.css"]')) document.head.append(h('link', { rel: 'stylesheet', href: new URL('../../css/ui.css', import.meta.url).href }));
  root.classList.add('ui'); if (state.isTouch) root.classList.add('is-touch');
  const wins = {}, open = new Set(), layer = h('div', { class: 'wins' }); let z = 10, pending = new Set(), modal = null;
  const small = () => innerWidth < 760 || innerHeight < 480;
  const ctx = { root, state, bus, net, actions, open: openW, toggle, close, closeAll, isOpen: (id) => open.has(id), confirm, sheet, askQty,
    toast: (t, k) => hud.toast(t, k), hudDirty: () => hud.dirtyTrack(), sfx(n) { try { actions.audio?.ui?.(n); } catch { /* без звук */ } },
    bar: () => Array.from({ length: 20 }, (_, i) => state.me?.bar?.[i] ?? null),
    setBar(b) { state.me.bar = b; net.send({ t: 'setBar', bar: b }); mark(['bar']); },
    toBar(id) { const b = ctx.bar(); if (b.includes(id)) return ctx.toast(T('Вече е в лентата.')); const i = b.indexOf(null); if (i < 0) return ctx.toast(T('Лентата е пълна. Извлечи нещо навън.'), 'error'); b[i] = id; ctx.setBar(b); },
    useInv(i, st) { const d = item(st.item); if (d.type === 'bag') { net.send({ t: 'equipBag', inv: i }); ctx.sfx('bag_on'); } else if (d.slot) { net.send({ t: 'equip', inv: i }); ctx.sfx('equip'); } else if (st.item === 'saddle_horse') net.send({ t: 'mount', on: !state.me.mounted }); else if (d.type === 'food' || d.type === 'potion') actions.useItem(i); else if (d.type === 'tool') ctx.toast(T('Сечивото работи само, докато е в раницата.')); },
    dropItem(i, st) { confirm(T('Да хвърлиш {name}{qty}? Няма връщане.', { name: item(st.item).name, qty: st.qty > 1 ? ` ×${st.qty}` : '' }), () => net.send({ t: 'dropItem', inv: i, qty: st.qty }), T('Хвърли'), st.item); } };
  ctx.tips = createTips(root); ctx.dnd = createDnd(root); ctx.pmenu = createPlayerMenu(ctx, root); ctx.whisper = (n) => hud.chat.whisper(n); ctx.chatItem = (id) => hud.chat.item(id); ctx.reportPlayer = (name) => { close('report', true); openW('report', { player: { name, said: hud.chat.said(name) } }); };
  let ptr = { x: 0, y: 0, t: -1e9 }; addEventListener('pointerdown', (e) => { ptr = { x: e.clientX, y: e.clientY, t: performance.now() }; roll = null; }, true);
  // ---------- Ctrl: преглед на предмет в интерфейса, претъркулване в света ----------
  let mx = 0, my = 0, roll = null; addEventListener('pointermove', (e) => { if (e.pointerId >= 0) { mx = e.clientX; my = e.clientY; } }, true);
  const itemAt = (n) => { for (; n && n !== root; n = n.parentElement) if (n._item) return n._item; return null; }, mac = /Mac/.test(navigator.platform || '');
  function peek(e) {
    if (!(e.ctrlKey || e.metaKey) || state.phase !== 'game' || !root.contains(e.target) || (e.type === 'contextmenu' ? !mac : e.button !== 0)) return; const id = itemAt(e.target); if (!id) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (e.type === 'click' || e.type === 'contextmenu') { ctx.tips.hide(); openW('look', { item: id }); }
  }
  for (const t of ['pointerdown', 'mousedown', 'click', 'dblclick', 'contextmenu']) addEventListener(t, peek, true);
  /** Натиснат Ctrl. Над прозорец или предмет не е претъркулване; при отворен прозорец се чака пускането, за да може Ctrl да е и за клика. */
  function ctrl(dodge) { const n = document.elementFromPoint(mx, my); if (modal || n && (n.closest('.win,.tip,.pmenu,.chat.open') || itemAt(n))) return; if (!open.size) return dodge(); roll = { dodge, t: performance.now() }; }
  addEventListener('keyup', (e) => { if (!/^Control/.test(e.code) || !roll) return; const r = roll; roll = null; if (performance.now() - r.t < 350) r.dodge(); });

  // ---------- прозорци ----------
  function make(id) {
    const d = DEFS[id], x = h('button', { class: 'ib close', 'aria-label': T('Затвори'), onclick: () => close(id) }, h('b', null, '×')), head = h('header', { class: 'wh' }, h('span', { class: 'wi' }, ico(d.icon)), h('h2', null, d.title), x), body = h('div', { class: 'wb' }), el = h('section', { class: 'win ' + (d.cls || ''), role: 'dialog', 'aria-label': d.title, hidden: true }, head, body);
    const w = { d, el, api: d.build(ctx) }; body.append(w.api.el); layer.append(el); wins[id] = w; el.addEventListener('pointerdown', () => { el.style.zIndex = ++z; }, true);
    let g = null, W0 = 0, rs = null; if (d.resize) grip(); new ResizeObserver(() => { const W = el.offsetWidth, H = el.offsetHeight; if (W && W0 && W !== W0 && !g && !rs && open.has(id)) place(w); else if (H && !g && w.pos && !small() && w.pos[1] + H > innerHeight - 4) at(w, w.pos[0], Math.max(4, innerHeight - H - 4)); W0 = W; }).observe(el); // магазинът е по-широк от разговора
    head.addEventListener('pointerdown', (e) => { if ((small() && !d.float) || e.target.closest('button') || e.button) return; const r = el.getBoundingClientRect(); g = { x: e.clientX - r.left, y: e.clientY - r.top }; head.setPointerCapture(e.pointerId); });
    head.addEventListener('pointermove', (e) => { if (g) at(w, e.clientX - g.x, e.clientY - g.y); }); const end = () => { if (g) { g = null; if (d.float) w.at = w.pos; else if (!d.center) store.set('pos.' + id, w.pos); } }; head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end);
    /** Ъгълът долу вдясно мени размера; двоен клик го връща. */
    function grip() {
      const n = h('div', { class: 'rsz', title: T('Влачи, за да смениш размера. Двоен клик го връща.') }), set = (s) => { el.style.width = s ? s[0] + 'px' : ''; el.style.height = s ? s[1] + 'px' : ''; }; el.append(n);
      w.fit = () => { const s = small() ? null : store.get('size.' + id, null); set(s && [Math.min(s[0], innerWidth - 8), Math.min(s[1], innerHeight - 8)]); };
      n.addEventListener('pointerdown', (e) => { if (small() || e.button) return; e.preventDefault(); const r = el.getBoundingClientRect(); rs = { x: r.right - e.clientX, y: r.bottom - e.clientY, l: r.left, t: r.top }; n.setPointerCapture(e.pointerId); });
      n.addEventListener('pointermove', (e) => { if (rs) set([Math.round(Math.max(520, Math.min(innerWidth - rs.l - 4, e.clientX + rs.x - rs.l))), Math.round(Math.max(340, Math.min(innerHeight - rs.t - 4, e.clientY + rs.y - rs.t)))]); });
      const off = () => { if (!rs) return; rs = null; store.set('size.' + id, [el.offsetWidth, el.offsetHeight]); store.set('pos.' + id, w.pos); }; n.addEventListener('pointerup', off); n.addEventListener('pointercancel', off);
      n.addEventListener('dblclick', () => { store.set('size.' + id, null); store.set('pos.' + id, null); set(null); place(w); });
    }
    return w;
  }
  function at(w, x, y) { x = Math.round(Math.max(60 - w.el.offsetWidth, Math.min(innerWidth - 60, x))); y = Math.round(Math.max(0, Math.min(innerHeight - 50, y))); w.pos = [x, y]; w.el.style.left = x + 'px'; w.el.style.top = y + 'px'; }
  function place(w) {
    w.fit?.();
    if (small() && !w.d.float) { w.el.style.left = w.el.style.top = ''; return; }
    if (w.d.center) return at(w, (innerWidth - w.el.offsetWidth) / 2, (innerHeight - w.el.offsetHeight) / 2);
    if (w.d.over && !w.at) { // до прозореца, от който е отворен, за да остане той под ръка
      const W = w.el.offsetWidth, H = w.el.offsetHeight, o = [...open].map((k) => wins[k].el).filter((q) => q !== w.el).sort((a, b) => b.style.zIndex - a.style.zIndex)[0]?.getBoundingClientRect(); if (o) { w.at = [o.left - W >= 0 || o.left > innerWidth - o.right ? Math.max(0, o.left - W - 4) : Math.min(innerWidth - W, o.right + 4), Math.max(4, Math.min(o.top, innerHeight - H - 4))]; return at(w, ...w.at); }
    }
    if (w.d.float) { if (w.at) return at(w, Math.min(w.at[0], innerWidth - w.el.offsetWidth - 4), Math.min(w.at[1], innerHeight - w.el.offsetHeight - 4)); const c = performance.now() - ptr.t < 1500, W = w.el.offsetWidth, H = w.el.offsetHeight; w.at = [Math.max(4, c ? ptr.x + 14 : innerWidth / 2 + 40), Math.max(4, c ? ptr.y - 60 : (innerHeight - H) / 2)]; return at(w, Math.min(w.at[0], innerWidth - W - 4), Math.min(w.at[1], innerHeight - H - 4)); } const p = store.get('pos.' + w.d.id, null), W = w.el.offsetWidth, H = w.el.offsetHeight, y = Math.max(8, Math.min(90, (innerHeight - H) / 2 - 20));
    if (p) return at(w, Math.min(p[0], innerWidth - W), Math.min(p[1], Math.max(0, innerHeight - H))); const mid = (innerWidth - W) / 2; at(w, w.d.side === 'left' ? Math.min(Math.max(20, Math.min(mid, innerWidth * 0.06)), Math.max(0, mid * 2 - 4)) : w.d.side === 'right' ? innerWidth - W - Math.max(20, innerWidth * 0.06) : mid, w.d.side ? Math.max(8, (innerHeight - H) / 2 - 20) : y);
  }
  /** Герой и таланти се гледат заедно: ако се застъпват, застават един до друг. Собственото място на прозореца не се променя. */
  function sideBySide() {
    if (small() || !open.has('character') || !open.has('talents')) return; const a = wins.character, b = wins.talents, A = a.el.getBoundingClientRect(), B = b.el.getBoundingClientRect(); if (A.right <= B.left || B.right <= A.left) return;
    const x = Math.max(4, (innerWidth - A.width - B.width - 8) / 2); at(a, x, A.top); at(b, Math.max(innerWidth - B.width - x, 4), B.top);
  }
  function openW(id, o, swap) {
    if (!DEFS[id] || state.phase !== 'game' || id === 'menu' && hud.layout.busy || id === 'admin' && !state.admin || (id === 'ime' || id === 'zmeyche') && !state.me?.zmeyche) return; const w = wins[id] || make(id), d = w.d; if (swap) close('menu', true);
    if (!open.has(id)) { w.at = null; for (const k of [...open]) if ((small() && !w.d.float) || !PAIR.has(id + '>' + k)) { if (d.over || DEFS[k].over && id !== 'menu') continue; close(k, true); } open.add(id); w.el.hidden = false; w.el.style.zIndex = ++z; root.classList.add('has-win'); w.api.open?.(o); place(w); if (id === 'talents' || id === 'character') sideBySide(); w.el.classList.remove('in'); void w.el.offsetWidth; w.el.classList.add('in'); ctx.sfx(w.d.snd || 'open'); } else w.api.open?.(o);
  }
  function close(id, quiet) { if (!open.delete(id)) return; const w = wins[id]; ctx.tips.hide(); if (id === 'loot') shut = { id: w.api.id, t: performance.now() }; w.el.hidden = true; w.api.close?.(); root.classList.toggle('has-win', open.size > 0); if (w.el.contains(document.activeElement)) document.activeElement.blur(); if (!quiet && !w.d.snd) ctx.sfx('close'); }
  function toggle(id) { if (id === 'chat') return hud.chat.focus(); if (open.has(id)) close(id); else openW(id); }
  /** step: само най-горното (Esc затваря първо прегледа, връща от вътрешен изглед, после останалото). */
  function closeAll(step) { if (hud.layout.on) { hud.layout.end(step !== true); return true; } if (modal) { modal(); return true; } if (ctx.pmenu.hide()) return true; if (step === true && !open.size && hud.popClose()) return true; const o = step === true && [...open].find((k) => DEFS[k].over); if (o) { close(o); return true; } if (step === true && [...open].some((k) => wins[k].api.back?.())) return true; const n = open.size; for (const k of [...open]) close(k); if (!ctx.tips.el.hidden) { ctx.tips.hide(); return true; } return n > 0; }

  // ---------- питания ----------
  function dialog(content, onOk, okText, danger) {
    modal?.(); const prev = document.activeElement, done = (v) => { bg.remove(); modal = null; prev?.focus?.(); if (v) onOk(); }, ok = btn(okText, () => done(true), danger ? 'red' : 'gold');
    const bg = h('div', { class: 'modal', role: 'alertdialog', 'aria-modal': 'true', onpointerdown: (e) => { if (e.target === bg) done(false); }, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Escape') done(false); if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') done(true); if (e.key === 'Tab') { const f = [...bg.querySelectorAll('button,input')], i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus(); } } }, h('div', { class: 'win-mini' }, content, h('div', { class: 'acts end' }, btn(T('Отказ'), () => done(false)), ok)));
    root.append(bg); modal = () => done(false); (bg.querySelector('input') || ok).focus();
  }
  /** Прозорец със свое съдържание и само „Затвори“; работи и преди влизането в света. */
  function sheet(title, content) {
    modal?.(); const prev = document.activeElement, done = () => { bg.remove(); modal = null; prev?.focus?.(); };
    const bg = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, onpointerdown: (e) => { if (e.target === bg) done(); }, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Escape') done(); if (e.key === 'Tab') { const f = [...bg.querySelectorAll('button,input')], i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus(); } } }, h('div', { class: 'win-mini sheet' }, content, h('div', { class: 'acts end' }, btn(T('Затвори'), done, 'small'))));
    root.append(bg); modal = done; bg.querySelector('input')?.focus();
  }
  function confirm(text, fn, okText = T('Да'), icon) { dialog(h('p', null, icon ? itemSlot(icon) : null, text), fn, okText, true); }
  function askQty(title, max, val, fn) { let v = Math.max(1, val); const n = h('b', { class: 'n' }, v), i = h('input', { type: 'range', min: 1, max, value: v, 'aria-label': T('Брой'), oninput: () => { v = +i.value; n.textContent = v; } }); dialog(h('div', null, h('p', null, title), h('div', { class: 'buy' }, i, n)), () => fn(v), T('Готово')); }

  // ---------- обновяване ----------
  function mark(keys) { for (const k of keys) pending.add(k); hud.dirty(keys); }
  const front = createLogin(ctx), hud = createHud(ctx); ctx.layout = hud.layout; createMig(ctx); createSpomen(ctx); root.append(hud.el, layer, front.el, createAppUpdate(ctx), createLinkCard(ctx), ctx.pmenu.el, ctx.tips.el);
  bus.on('self', (k) => mark(Array.isArray(k) ? k : Object.keys(k || {}))); bus.on('phase', () => { modal?.(); for (const k of [...open]) close(k, true); });
  bus.on('msg:npc', (m) => openW('npc', m)); 
  // Плячка: списъкът идва след lootOpen и след всяко взимане; закъснял отговор за вече затворен труп не отваря прозореца пак.
  let shut = null; bus.on('msg:lootList', (m) => { if (!open.has('loot') && shut?.id === m.id && performance.now() - shut.t < 700) return; openW('loot', m); });
  bus.on('msg:lootClose', (m) => { if (open.has('loot') && (m.id == null || wins.loot.api.is(m.id))) close('loot'); });
  bus.on('msg:inspect', (m) => openW('inspect', m));
  bus.on('msg:trade', (m) => openW('trade', m)); bus.on('msg:tradeEnd', (m) => { if (open.has('trade')) { wins.trade.api.end(); close('trade', true); } hud.toast(m.done ? T('Размяната е готова.') : T('Размяната пропадна.'), 'info'); ctx.sfx(m.done ? 'trade_done' : 'trade_cancel'); });
  addEventListener('resize', () => { for (const k of open) place(wins[k]); });
  root.addEventListener('contextmenu', (e) => { if (!e.target.matches?.('input')) e.preventDefault(); });
  root.addEventListener('click', (e) => { const b = e.target.closest?.('button'); if (b) { ctx.sfx('click'); if (state.phase === 'game' && e.detail > 0 && !b.closest('.modal')) b.blur(); } });
  let acc = 1;
  // Курсорът в света: ядрото казва какво има под мишката; прозорците имат свои правила в ui.css.
  let cur = null; const cursor = (n) => { n = /^[a-z]+$/.test(n || '') ? n : 'default'; if (n === cur) return; if (cur) document.body.classList.remove('cur-' + cur); document.body.classList.add('cur-' + n); cur = n; };
  cursor('default'); bus.on('cursor', cursor);
  return {
    /** F при отворена плячка: взима всичко. */
    lootAll() { if (!open.has('loot')) return false; wins.loot.api.takeAll(); return true; },
    isOpen: (id) => open.has(id),
    update(dt) {
      if (state.phase !== 'game') return; hud.spin(performance.now()); acc += dt; if (acc < 0.1) { if (open.has('map')) wins.map.api.tick(); return; } acc = 0;
      hud.tick(); if (!ctx.dnd.active && pending.size) { const p = pending; pending = new Set(); for (const id of open) wins[id].api.refresh?.(p); } for (const id of [...open]) wins[id].api.tick?.(); ctx.tips.check();
    },
    isTyping() { const a = document.activeElement; return !!modal || hud.layout.on || !!(a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(checkbox|range)$/.test(a.type)); },
    anyWindowOpen: () => open.size > 0 || !!modal || hud.layout.on, toggle, open: openW, close, closeAll: () => closeAll(true), ctrl, focusChat: () => hud.chat.focus(), toast: (t, k) => hud.toast(t, k), announce: (a, b, k) => hud.announce(a, b, k),
  };
}
