// Постоянният екран: портрет, цел, лента, миникарта, поръки, известия, смърт, тъч бутони.
import { codeOf, keyName, onKeys } from '../core/keys.js';
import { questHelp, progressOf } from '../core/questhelp.js';
import { needsOf } from '../core/questneeds.js';
import { ABILITIES, AURAS, CLASSES, MOBS, NPCS, QUESTS } from '../../shared/data/index.js';
import { landAt, isRisky } from '../../shared/lands.js';
import { REGIONS, GCD_MS, FOOD_SLOTS, isNight } from '../../shared/constants.js';
import { xpForLevel, GEAR_LOW } from '../../shared/formulas.js';
import { perk } from '../../shared/data/races.js';
import { POIS, CITIES } from '../../shared/geo.js';
import { h, ico, fill, bar, btn, setText, setClass, setVar, setShown, setAttr, fmtTime, store } from './dom.js';
import { portrait, npcPortrait } from './portrait.js';
import { barIcon, barCard, wireBar, itemIcon } from './slots.js';
import { itemSlot, nameEl } from './gear.js';
import { mine, cooldownOf } from './ability.js';
import { auraCard, itemCard, textCard } from './tips.js';
import { objective, item, pick, poiName, mobIcon, resOf, countItem, npcCity, escortOf } from './names.js';
import { objectives } from './win/hero.js';
import { focused, isTracked, setFocus } from './focus.js';
import { HORO_MS } from '../../shared/horo.js';
import { createRitm } from './ritm.js';
import { createPat } from './pat.js';
import { createSochi } from './sochi.js';
import { createZnak } from './zmeyche.js';
import { createMinimap } from './minimap.js';
import { createChat } from './chat.js';
import { createLayout, ghosts } from './layout.js';
import { loadSeen, reveal, revealAll, onSeenChange } from './mapart.js';
import { T, LANG, trMsg } from '../i18n/index.js';
import { DUNGEONS, dungeonAt } from '../../shared/dungeons.js';

/** Надписът на клавиша следва настройките. */
export const keyTag = (id) => h('kbd', { 'data-key': id }, keyName(id));
const MICRO = [['character', 'person', T('Герой')], ['inventory', 'bag', T('Раница')], ['spells', 'book', T('Умения')], ['talents', 'star', T('Таланти')], ['quests', 'quest', T('Поръки')], ['map', 'map', T('Карта')], ['crafting', 'anvil', T('Занаят')], ['professions', 'sickle', T('Умения на ръцете')], ['social', 'people', T('Дружина')], ['menu', 'gear', T('Меню'), 'Esc']];

export function createHud(ctx) {
  const { state, bus, net, actions, tips } = ctx, now = () => state.serverTime(), cleanName = (e) => String(e?.name ?? '');
  // ---------- аури ----------
  /** Моите ефекти върху други: по src от сървъра, а без него по умението, което току-що пуснах. */
  const myAura = new Set(), soon = new Map();
  bus.on('ev:cast', (e) => { if (e.src !== state.me?.id) return; const t = performance.now() + (e.travel || 0) + 1500; for (const f of pick(ABILITIES, e.ability)?.effects || []) if (f.kind === 'aura' && f.to !== 'self') soon.set(f.aura, t); });
  bus.on('ev:aura', (e) => { const k = e.tgt + ':' + e.aura; if (!e.on) myAura.delete(k); else if (e.src != null ? e.src === state.me?.id : soon.get(e.aura) > performance.now()) myAura.add(k); });
  bus.on('entDel', (id) => { for (const k of myAura) if (k.startsWith(id + ':')) myAura.delete(k); });
  /** Ред ефекти. bad: само вредните или само добрите; owner: чии са (за да се познаят моите върху целта). */
  function auraRow(cls, bad) {
    const el = h('div', { class: `auras ${cls} ${bad ? 'debuffs' : 'buffs'}` }); let sig = '', items = [];
    return { el, tick(list, owner) {
      const t = now(), L = []; for (const a of list || []) { const d = pick(AURAS, a.aura); if (d && !!d.debuff === bad && (!a.until || a.until > t)) L.push(a); }
      const own = (a) => owner != null && owner !== state.me.id && (a.src != null ? a.src === state.me.id : myAura.has(owner + ':' + a.aura));
      if (owner != null && L.length > 1) L.sort((a, b) => own(b) - own(a)); if (L.length > 10) L.length = 10;
      let s = ''; for (const a of L) s += a.aura + ':' + (a.stacks || 1) + (own(a) ? '*' : '') + ',';
      if (s !== sig) { sig = s; items = L.map((a) => { const d = AURAS[a.aura], tm = h('small'), n = h('span', { class: 'aura' + (bad ? ' bad' : '') + (own(a) ? ' my' : ''), style: { '--q': d.color } }, ico(d.icon, d.color), a.stacks > 1 ? h('b', null, a.stacks) : null, tm), it = { n, tm, a }; tips.attach(n, () => auraCard(it.a, it.a.until ? fmtTime(it.a.until - now()) : '')); return it; }); fill(el, items.map((i) => i.n)); setShown(el, !!items.length); }
      items.forEach((it, i) => { it.a = L[i]; const left = L[i].until ? L[i].until - t : 0; setText(it.tm, left && left < 36e5 ? (left < 9e4 ? Math.ceil(left / 1000) : fmtTime(left)) : ''); setClass(it.n, 'end', left && left < 3000); });
    } };
  }
  const sec = (ms) => { const s = (Math.max(0, ms) / 1000).toFixed(1); return LANG === 'bg' ? s.replace('.', ',') : s; };
  /** Лента за изричане. foe: златна, ако може да се прекъсне, сива с щит, ако не може. */
  function castBar(cls, foe) {
    const f = h('i'), t = h('span', { class: 'ct' }), tm = h('span', { class: 'cs' }), sh = h('span', { class: 'csh' }, ico('shield')), el = h('div', { class: 'cast ' + cls, hidden: true }, f, foe ? sh : null, t, tm); let key = null, anim = null, hold = 0;
    return { el, set(c) {
      if (hold) { if (!c && performance.now() < hold) return; hold = 0; key = undefined; setClass(el, 'cut', false); }
      const k = c ? c.ability + c.start : null; if (c) setText(tm, sec(c.end - now())); if (k === key) return; key = k; anim?.cancel(); anim = null; if (!c) { setShown(el, false); return; }
      const a = pick(ABILITIES, c.ability), n = now(), d = Math.max(1, c.end - c.start), k0 = Math.max(0, Math.min(1, (n - c.start) / d)), safe = foe && !(c.kick ?? !c.tele); setClass(el, 'safe', safe);
      setText(t, c.ability === 'mount' ? T('Викаш коня…') : c.ability === 'ride' ? T('Конска поща към {poi}', { poi: poiName(c.to) }) : c.ability === 'gather' ? T('Събираш…') : c.ability === 'horo' ? [T('Право хоро: още малко до силата'), T('Пайдушко хоро: още малко до силата'), T('Ръченица: още малко до силата'), T('Дайчово хоро: още малко до силата')][c.kind || 0] : a?.name || T('Изричане')); setVar(el, '--cc', safe ? '#7d8087' : foe ? '#d9a12e' : a?.color || '#e8b94a'); setShown(el, true);
      anim = f.animate?.([{ transform: `scaleX(${k0})` }, { transform: 'scaleX(1)' }], { duration: Math.max(1, c.end - n), fill: 'forwards' });
    }, cut() { anim?.cancel(); anim = null; hold = performance.now() + 600; setClass(el, 'cut', true); setText(t, T('Прекъснато')); setText(tm, ''); setShown(el, true); } };
  }
  /** Проблясък само с прозрачност: не мести нищо и не пуска layout. */
  const blink = (n, ms = 420, times = 1) => { n._bl?.cancel(); n._bl = n.animate?.([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: ms, iterations: times }); };
  // ---------- играч ----------
  const pName = h('b', { class: 'nm' }), pLvl = h('span', { class: 'lvl' }), pMed = h('div', { class: 'medal' }), hp = bar('hp', T('Живот')), res = bar('res', T('Запас')), sta = bar('sta', T('Издръжливост')), foods = h('div', { class: 'foods' }), pGood = auraRow('mine', false), pBad = auraRow('mine', true), pCls = h('span', { class: 'clsb' }), resF = h('i', { class: 'fl' }), flag = h('span', { class: 'flags' });
  const znak = createZnak(ctx), pf = h('div', { class: 'pf hud-solid' }, h('button', { class: 'medbtn', 'aria-label': T('Герой'), onclick: () => ctx.toggle('character') }, pMed, h('span', { class: 'ringo' }), pCls, pLvl), h('div', { class: 'pfb' }, h('div', { class: 'row' }, pName, flag), hp.el, res.el, sta.el), foods, znak.el, pGood.el, pBad.el); res.el.append(resF);
  // ---------- цел ----------
  const tName = h('b', { class: 'nm' }), tLvl = h('span', { class: 'lvl' }), tMed = h('div', { class: 'medal' }), tHp = bar('hp', T('Живот на целта')), tRes = bar('res', T('Запас на целта')), tGood = auraRow('theirs', false), tBad = auraRow('theirs', true), tCast = castBar('small', true), tSub = h('small'), tRank = h('span', { class: 'clsb' });
  const tf = h('div', { class: 'tf hud-solid', hidden: true }, h('div', { class: 'pfb' }, h('div', { class: 'row' }, tName, tSub), tHp.el, tRes.el, tCast.el), h('div', { class: 'medbtn' }, tMed, h('span', { class: 'ringo' }), tRank, tLvl), h('button', { class: 'ib x', 'aria-label': T('Махни целта'), onclick: () => actions.setTarget(null) }, h('b', null, '×')), h('div', { class: 'taur' }, tBad.el, tGood.el));
  ctx.pmenu.attach(tf, () => { const e = state.ents.get(state.targetId); return e?.kind === 'player' ? e.id : null; }, true);
  // ---------- дружина ----------
  const pt = h('div', { class: 'party' }); let ptSig = '', ptRows = [];
  // ---------- лента ----------
  const sweepEl = () => { const a = h('i'), b = h('i'); return { a, b, el: h('span', { class: 'cd' }, h('span', null, a), h('span', null, b)) }; };
  const cells = Array.from({ length: 20 }, (_, i) => {
    const ic = h('span', { class: 'ici' }), sw = sweepEl(), tm = h('b', { class: 'cdt' }), q = h('b', { class: 'qty' }), fl = h('i', { class: 'fl' }), n = h('button', { class: 'slot act', 'aria-label': T('Клетка {n}', { n: i + 1 }) }, ic, sw.el, tm, q, keyTag('bar' + i), fl), c = { n, ic, sw, tm, q, fl, id: undefined, max: 0, until: 0, anims: null };
    n._ownTap = true; n.addEventListener('pointerdown', (e) => { if (e.button === 0) push(i, true); }); n.addEventListener('click', () => { n.blur(); if (c.id) actions.cast(i); }); tips.attach(n, () => barCard(state.me?.bar?.[i], state.me)); wireBar(ctx, n, i); return c;
  });
  /** Завъртането върви само с transform, по часовник: дясната половина се открива първа, после лявата. */
  function sweep(c, until, total) {
    if (c.anims && Math.abs(until - c.until) < 150) return; stopSweep(c); c.until = until; c.max = total; const at = Math.max(0, total - (until - now())), o = { duration: total, fill: 'forwards' };
    c.anims = [c.sw.a.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(180deg)', offset: 0.5 }, { transform: 'rotate(180deg)' }], o), c.sw.b.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(0deg)', offset: 0.5 }, { transform: 'rotate(180deg)' }], o)]; for (const a of c.anims) a.currentTime = at; setClass(c.n, 'cool', true);
  }
  function stopSweep(c) { if (!c.anims) return; for (const a of c.anims) a.cancel(); c.anims = null; c.until = 0; setClass(c.n, 'cool', false); }
  // ---------- натискане: клетката отговаря веднага, общото изчакване тръгва предсказано и се сверява със сървъра ----------
  let guess = null; const held = new Set();
  function push(i, mouse) {
    const c = cells[i], m = state.me; if (!c.id || !m || m.dead) return; setClass(c.n, 'dn', true); if (mouse) addEventListener('pointerup', () => release(i), { once: true }); else held.add(i); blink(c.fl, 260);
    const a = mine(c.id, m), t = now(), e = state.ents.get(state.targetId); if (!a || a.gcd === false || a.level > m.level || a.cost > (m.res ?? 0) || m.cast || Math.max(m.gcdUntil || 0, m.cooldowns?.[c.id] || 0) > t) return;
    if (a.target === 'enemy' && (!e || e.dead || e.kind === 'npc' || a.range > 0 && Math.hypot(e.x - state.pos.x, e.z - state.pos.z) > a.range + 1 || a.minRange && Math.hypot(e.x - state.pos.x, e.z - state.pos.z) < a.minRange)) return;
    guess = { t, until: t + GCD_MS }; cellsR(m);
  }
  function release(i) { held.delete(i); setTimeout(() => { if (!held.has(i)) setClass(cells[i].n, 'dn', false); }, 70); }
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || !!document.querySelector('.modal');
  bus.on('barKey', (i) => push(i)); onKeys(() => { for (const n of document.querySelectorAll('kbd[data-key]')) n.textContent = keyName(n.dataset.key); for (const i of [...held]) release(i); });
  addEventListener('keyup', (e) => { for (const i of [...held]) { const k = codeOf('bar' + i); if (k === e.code || k === 'Alt+' + e.code || /^Alt/.test(e.code) && k.startsWith('Alt+')) release(i); } }); addEventListener('blur', () => { for (const i of [...held]) release(i); });
  // ---------- автоатака ----------
  const swingR = () => { const on = !!state.attacking; if (state.isTouch && touch.firstElementChild) setClass(touch.firstElementChild, 'on', on); }; bus.on('swingOn', (e) => { state.attacking = !!e?.on; swingR(); });
  const cast = castBar('mine'), xpF = h('i'), xpT = h('span'), xp = h('div', { class: 'xpbar' }, xpF, xpT);
  // ---------- втори ред: има ли нещо в него, влачи ли се нещо за лентата или е поискан винаги ----------
  const row2 = h('div', { class: 'cells two', hidden: true }, cells.slice(10).map((c) => c.n)); let carry = false;
  const row2R = () => { const on = carry || store.get('bar2', false) || !!state.me?.bar?.slice(10).some(Boolean); if (on === !row2.hidden) return; setShown(row2, on); setClass(el, 'bar2', on); layout.apply(); };
  ctx.dnd.watch((d) => { carry = !!d && (d.kind === 'ability' || d.kind === 'bar' || d.kind === 'inv' && ['food', 'potion'].includes(item(d.st.item).type)); row2R(); });
  const dock = h('div', { class: 'dock hud-solid' }, h('div', { class: 'cellsw' }, row2, h('div', { class: 'cells' }, cells.slice(0, 10).map((c) => c.n))), xp);
  // ---------- миникарта, поръки ----------
  const mini = createMinimap(ctx), reg = h('b'), clock = h('span', { class: 'clock' }), clkI = h('span'), clkT = h('span'), net_ = h('small', { class: 'net' }); clock.append(clkI, clkT);
  const tr = h('div', { class: 'tracker' }), mm = h('div', { class: 'mmw hud-solid' }, h('div', { class: 'regn' }, reg, clock), mini.el, net_), right = h('div', { class: 'right' }, mm, tr);
  // ---------- меню ----------
  const micro = h('div', { class: 'micro hud-solid' }, MICRO.map(([id, ic, t, k]) => { const n = h('button', { class: 'mb', 'data-w': id, 'aria-label': t, onclick: () => ctx.toggle(id) }, ico(ic)); tips.attach(n, () => { const c = k || keyName(id); return h('div', { class: 'card' }, h('h4', null, t), c ? h('p', { class: 'dim' }, T('Клавиш {n}', { n: c })) : null); }); return n; }));
  const chat = createChat(ctx);
  // ---------- съобщения ----------
  const prompt = h('button', { class: 'prompt', hidden: true, onclick: () => actions.interact() }), toasts = h('div', { class: 'toasts', 'aria-live': 'polite' }), err = h('div', { class: 'err', 'aria-live': 'assertive' }), banner = h('div', { class: 'banner', hidden: true }), feed = h('div', { class: 'feed' }), low = h('div', { class: 'lowhp' }), invite = h('div', { class: 'invites' });
  const breath = bar('air', T('Дъх')), air = h('div', { class: 'breath', hidden: true }, ico('hourglass'), breath.el);
  const dText = h('b', null, T('Излез от кръга!')), dBar = h('i'), danger = h('div', { class: 'danger' }, h('div', { class: 'dmsg', role: 'alert' }, dText, h('span', null, dBar))), cmsg = h('div', { class: 'cmsg', 'aria-live': 'polite' }), death = h('div', { class: 'death', hidden: true }), touch = h('div', { class: 'touch' });
  const subs = h('div', { class: 'subs', hidden: true }); let subT = 0;
  bus.on('subtitle', (m) => { if (!m?.text || !store.get('subs', true) || state.phase !== 'game' || ctx.isOpen('npc')) return; fill(subs, m.name ? h('b', null, `${m.name}: `) : null, m.text); setShown(subs, true); clearTimeout(subT); subT = setTimeout(() => setShown(subs, false), Math.max(1800, Math.min(12000, (m.dur || 0) + 700))); });
  const el = h('div', { class: 'hud', hidden: true }, low, danger, subs, pf, tf, pt, right, chat.el, dock, micro, prompt, touch, air, toasts, err, cmsg, feed, banner, invite, death);
  setTimeout(() => ctx.root.append(popEl, wt));
  // ---------- подредба: на голям екран картата, поръките и изричането са отделни части ----------
  dock.prepend(cast.el); const layout = createLayout(ctx, ctx.root, [
    { id: 'player', name: T('Рамка на героя'), icon: 'person', el: pf, nom: [306, 140], py: 0, auto: true }, { id: 'target', name: T('Рамка на целта'), icon: 'target', el: tf, nom: [250, 94], py: 0, auto: true, pad: 24, ghost: ghosts.target }, { id: 'party', name: T('Дружина'), icon: 'people', el: pt, nom: [190, 162], py: 0, auto: true, ghost: ghosts.party },
    { id: 'minimap', name: T('Миникарта'), icon: 'map', el: mm, nom: [184, 205], px: 0.5, py: 0, auto: true }, { id: 'quests', name: T('Списък с поръки'), icon: 'quest', el: tr, nom: [220, 150], py: 0 }, { id: 'chat', name: T('Чат'), icon: 'talk', el: chat.el, nom: [290, 158], py: 1 },
    { id: 'bar', name: T('Лента с умения'), icon: 'swords', el: dock, nom: [640, 93], px: 0.5, py: 1, auto: true }, { id: 'cast', name: T('Лента при изричане'), icon: 'hourglass', el: cast.el, nom: [300, 22], px: 0.5, py: 1, over: 'bar', ghost: ghosts.cast }, { id: 'buttons', name: T('Бутони'), icon: 'gear', el: micro, nom: [206, 80], py: 1, auto: true },
    { id: 'notes', name: T('Известия'), icon: 'bell', el: toasts, nom: [520, 38], px: 0.5, py: 0 }, { id: 'loot', name: T('Получена плячка'), icon: 'coin', el: feed, nom: [200, 110], py: 1, auto: true }, { id: 'prompt', name: T('Подсказка за действие'), icon: 'hand', el: prompt, nom: [220, 42], px: 0.5, py: 1, auto: true, over: 'bar' },
  ], (split) => { right.classList.toggle('split', split); if (split) el.insertBefore(cast.el, micro); else dock.prepend(cast.el); });
  const ritm = createRitm(ctx); const pat = createPat(ctx), sochi = createSochi(ctx); el.append(ritm.el, pat.el, sochi.el);
  new ResizeObserver(() => { if (mm.offsetHeight) right.style.setProperty('--mmb', mm.offsetHeight + 18 + 'px'); }).observe(mm);

  // ---------- тъч ----------
  function hold(name, ic, t, cls = '') { const n = h('button', { class: 'tb ' + cls, 'aria-label': t }, ico(ic)); const up = () => { if (n.classList.contains('dn')) { n.classList.remove('dn'); actions.touch?.(name, false); } }; n.addEventListener('pointerdown', (e) => { e.preventDefault(); n.setPointerCapture(e.pointerId); n.classList.add('dn'); actions.touch?.(name, true); }); n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up); n.addEventListener('contextmenu', (e) => e.preventDefault()); return n; }
  function toggleBtn(name, ic, t) { let on = false; const n = h('button', { class: 'tb', 'aria-label': t, 'aria-pressed': 'false', onclick: () => { on = !on; n.classList.toggle('on', on); n.setAttribute('aria-pressed', on); actions.touch?.(name, on); } }, ico(ic)); return n; }
  if (state.isTouch) touch.append(hold('attack', 'swords', T('Удар'), 'main'), hold('jump', 'jump', T('Скок')), hold('dodge', 'dodge', T('Претъркулване')), hold('target', 'target', T('Следващ враг')), toggleBtn('sprint', 'sprint', T('Спринт')), h('button', { class: 'tb', 'aria-label': T('Меню'), onclick: () => ctx.toggle('menu') }, ico('gear')), h('button', { class: 'tb chatb', 'aria-label': T('Чат'), onclick: () => chat.focus() }, ico('talk')));
  // Телефон, ездата: палецът вляво лети, вдясно са „нагоре“, „пикирай“, „надолу“ и слизането
  if (state.isTouch) {
    const zm = h('button', { class: 'tb', 'aria-label': T('Яхни змея или слез'), hidden: true, onclick: () => actions.yazdi?.() }, ico('dragon')), fly = h('div', { class: 'touch tfly', hidden: true }, hold('jump', 'wings', T('Нагоре'), 'main'), hold('sprint', 'feather', T('Пикирай')), hold('spusk', 'wings', T('Надолу')), h('button', { class: 'tb', 'aria-label': T('Слез от змея'), onclick: () => actions.yazdi?.() }, ico('dragon')));
    touch.append(zm); touch.after(fly); const show = () => { const on = !!state.me?.yz; setShown(zm, !on && !!actions.canYazdi?.()); setShown(touch, !on); setShown(fly, on); }; bus.on('self', show); bus.on('enter', show);
  }
  // ---------- бой: вход и изход, отказано умение, опасен кръг ----------
  let fight = null, dT = 0, dAn = null, failAt = -1e9;
  function combat(on) { on = !!on; if (on === fight) return; const first = fight === null; fight = on; setClass(pf, 'combat', on); if (first && !on || state.me?.dead) return; setText(cmsg, on ? T('Влизаш в бой') : T('Боят свърши')); setClass(cmsg, 'out', !on); cmsg._a?.cancel(); cmsg._a = cmsg.animate?.([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], 1700); }
  bus.on('combat', (e) => combat(e?.on));
  const NORES = { rage: T('Не стига гняв'), mana: T('Не стига мана'), energy: T('Не стига енергия'), focus: T('Не стига съсредоточие') }, WHY = { range: T('Целта е далеч'), cd: T('Още не е готово'), target: T('Няма подходяща цел'), face: T('Обърни се към целта') };
  const FAIL = new Set(['no_mana', 'range', 'cooldown', 'no_target', 'facing']);
  bus.on('castFail', (e) => {
    guess = null; const w = e?.why; if (w === 'res') { blink(resF, 380, 2); toast(NORES[pick(CLASSES, state.me?.classId)?.resource] || T('Не стига запас'), 'error'); } else if (WHY[w]) toast(WHY[w], 'error'); if (WHY[w] || w === 'res') failAt = performance.now();
    const c = cells.find((q) => q.id && q.id === e?.ability); if (c) { setClass(c.fl, 'no', true); blink(c.fl, 320, 2); setTimeout(() => setClass(c.fl, 'no', false), 640); }
  });
  function dangerOff() { clearTimeout(dT); setClass(danger, 'on', false); dAn?.cancel(); dAn = null; }
  bus.on('danger', (e) => { if (!e?.on || state.me?.dead) return dangerOff(); clearTimeout(dT); const ms = Math.max(200, +e.left || 1500); setClass(danger, 'on', true); dAn?.cancel(); dAn = dBar.animate?.([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: ms, fill: 'forwards' }); dT = setTimeout(dangerOff, ms + 8000); });
  bus.on('phase', () => { hov = null; hoverR(); pop(null); dangerOff(); fight = null; guess = null; });
  bus.on('ev:castStop', (e) => { if (!e.kicked) return; if (e.src === state.me?.id) cast.cut(); else if (e.src === state.targetId) tCast.cut(); }); bus.on('target', () => tCast.set(null));
  // ---------- известия ----------
  function toast(text, kind = 'info') {
    if (kind === 'error') { setText(err, text); err._a?.cancel(); err._a = err.animate?.([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], 2200); return; }
    if (kind === 'level' || kind === 'boss') return announce(text, '', kind);
    const n = h('p', { class: 'toast ' + kind }, ico(kind === 'quest' ? 'quest' : 'bell'), h('span', null, text)); toasts.append(n); while (toasts.childElementCount > 4) toasts.firstElementChild.remove(); setTimeout(() => n.remove(), 4600);
  }
  const queue = []; let showing = 0;
  function announce(title, sub = '', kind = '') { if (queue.some((q) => q[0] === title)) return; queue.push([title, sub, kind]); if (!showing) next(); }
  function next() { const q = queue.shift(); if (!q) { showing = 0; banner.hidden = true; return; } fill(banner, h('span', { class: 'deco' }), h('h2', null, q[0]), q[1] ? h('p', null, q[1]) : null, h('span', { class: 'shv' })); banner.className = 'banner ' + q[2]; banner.hidden = false; void banner.offsetWidth; banner.classList.add('go'); showing = setTimeout(next, queue.length ? 2600 : 4200); }
  function loot(m) { if (m.items?.length) chat.add({ ch: 'loot', items: m.items }); const add = (...k) => { const n = h('p', null, ...k); feed.append(n); while (feed.childElementCount > 7) feed.firstElementChild.remove(); setTimeout(() => n.remove(), 5200); }; for (const i of m.items || []) { add(itemSlot(i.item, { cls: 'sm', me: state.me }), nameEl(i.item, 'b'), i.qty > 1 ? h('em', null, '×' + i.qty) : null); } if (m.gold) add(ico('coin'), h('b', null, T('{gold} злато', { gold: m.gold }))); if (m.xp) add(ico('star'), h('b', { class: 'xpv' }, T('{xp} опит', { xp: m.xp }))); }
  // надписът за ново ниво идва от ev:level, а порастването на змейчето от ev:grizha (ui/zmeyche.js): един, а не три подред; сървърните редове за същото отиват в чата
  bus.on('msg:toast', (m) => m.kind === 'level' && m.v && ('level' in m.v || 'ability' in m.v) || m.v?.stage ? chat.add({ ch: 'system', text: trMsg(m, 'text') }) : toast(trMsg(m, 'text'), m.kind)); bus.on('msg:loot', (m) => { if (state.phase === 'game') loot(m); }); bus.on('msg:error', (m) => { if (state.phase !== 'game') return; const f = FAIL.has(m.code); if (f && performance.now() - failAt < 60) return; toast(trMsg(m), 'error'); if (!f) ctx.sfx('error'); });
  bus.on('msg:discover', (m) => { const p = pick(POIS, m.poi); if (p) { announce(p.name, p.kind === 'city' ? T('днешният град {modern}', { modern: p.modern }) : p.modern !== p.name ? p.modern : T('Ново място'), 'disc'); reveal(p.x, p.z); } });
  bus.on('ev:level', (e) => { if (e.id !== state.me?.id) return; const c = pick(CLASSES, state.me.classId), a = (c?.abilities || []).map((x) => pick(ABILITIES, x)).filter((x) => x?.level === e.level); announce(T('Ниво {level}', { level: e.level }), a.length ? T('Ново умение: ') + a.map((x) => x.name).join(', ') : T('Имаш нова точка за талант'), 'level'); });
  // смяната на фаза я обявява сървърът с точен текст (msg:toast, kind boss); тук е само появата
  bus.on('ev:dungeonDone', (e) => { const d = DUNGEONS[e.id]; if (d) announce(T('Подземието е превзето!'), LANG === 'en' ? d.en : d.name, 'boss'); });
  bus.on('ev:boss', (e) => { if (e.phase > 1) return; const d = pick(MOBS, e.mob); announce(d?.name || T('Страшилище'), T('се пробуди!'), 'boss'); });
  bus.on('msg:partyInvite', (m) => { const close = () => n.remove(), n = h('div', { class: 'invite win-mini hud-solid' }, h('p', null, h('b', null, m.from), T(' те кани в дружината си.')), h('div', { class: 'acts' }, btn(T('Приемам'), () => { net.send({ t: 'party', op: 'accept' }); close(); }, 'gold small'), btn(T('Отказвам'), () => { net.send({ t: 'party', op: 'decline' }); close(); }, 'small'))); invite.textContent = ''; invite.append(n); setTimeout(close, 45000); });
  /** Кратък въпрос с „Приемам“ и „Отказвам“. */
  ctx.ask = (who, text, yes) => { const close = () => n.remove(), n = h('div', { class: 'invite win-mini hud-solid' }, h('p', null, h('b', null, who), text), h('div', { class: 'acts' }, btn(T('Приемам'), () => { yes(); close(); }, 'gold small'), btn(T('Отказвам'), close, 'small'))); invite.textContent = ''; invite.append(n); ctx.sfx('trade_ask'); setTimeout(close, 45000); };
  bus.on('nearInteract', near); function near(n) { if (!n || state.me?.dead) { setShown(prompt, false); return; } let extra = null; if (n.kind === 'altar') { const o = pick(MOBS, pick(POIS, n.id)?.boss)?.offering; if (o) { const have = countItem(state.me, o.item); extra = h('small', { class: have >= o.qty ? 'good' : 'bad' }, `${item(o.item).name} ${have}/${o.qty}`); } } fill(prompt, n.kind === 'dgate' || n.kind === 'dleave' ? null : state.isTouch ? ico('hand') : keyTag('interact'), h('span', null, n.label), extra); setShown(prompt, true); }
  bus.on('msg:pokana', (m) => (m.gost ? ctx.ask(m.from, T(' дойде по твоята покана и иска да е при теб. Да дойде ли?'), () => net.send({ t: 'pokana', yes: true })) : ctx.ask(m.from, T(' те чака. Отиваш ли при него?'), () => net.send({ t: 'pokana' }))));
  bus.on('msg:duelAsk', (m) => { const close = () => n.remove(), ans = (op) => { net.send({ t: 'duel', op }); close(); }, n = h('div', { class: 'invite win-mini hud-solid' }, h('p', null, h('b', null, m.from), T(' те предизвиква на двубой.')), h('div', { class: 'acts' }, btn(T('Приемам'), () => ans('yes'), 'gold small', 'swords'), btn(T('Отказвам'), () => ans('no'), 'small'))); invite.textContent = ''; invite.append(n); ctx.sfx('trade_ask'); setTimeout(close, 30000); });
  // двубой: 3, 2, 1, бой
  const beat = (text, sub = '') => { queue.length = 0; clearTimeout(showing); showing = 0; announce(text, sub, 'boss'); }; let beats = [];
  bus.on('msg:duel', (m) => { beats.forEach(clearTimeout); const left = Math.max(0, m.start - state.serverTime()); beats = [3, 2, 1, 0].filter((n) => left >= n * 1000 - 400).map((n) => setTimeout(() => { beat(n ? String(n) : T('Бой!'), n ? T('Двубой с {name}', { name: m.with.name }) : ''); ctx.sfx(n ? 'click' : 'boss'); }, left - n * 1000)); });
  bus.on('msg:duelEnd', (m) => { beats.forEach(clearTimeout); beat(m.won == null ? T('Двубоят прекъсна') : m.won ? T('Победа!') : T('Загуби двубоя'), T('Двубой с {name}', { name: m.with.name })); });
  bus.on('msg:tradeAsk', (m) => { const close = () => n.remove(), ans = (op) => { net.send({ t: 'trade', op, id: m.id }); close(); }, n = h('div', { class: 'invite win-mini hud-solid' }, h('p', null, h('b', null, m.from), T(' иска да разменяте.')), h('div', { class: 'acts' }, btn(T('Приемам'), () => ans('yes'), 'gold small', 'trade'), btn(T('Отказвам'), () => ans('no'), 'small'))); invite.textContent = ''; invite.append(n); ctx.sfx('trade_ask'); setTimeout(close, 30000); });

  // ---------- обновяване ----------
  let D = new Set(['all']), region = null, look = '', tSig = '', trSig = '', dead = false, clkN = null, t2 = 0, charId = null;
  const dirty = (k) => { for (const x of k) D.add(x); };
  bus.on('phase', (p) => { setShown(el, p === 'game'); if (p === 'game') { D.add('all'); region = null; if (state.me && charId !== state.me.charId) { charId = state.me.charId; known = null; loadSeen(charId, state.me.seen); chat.clear(); chat.add({ ch: 'system', text: state.isTouch ? T('Добре дошъл в лято 680. Плъзни пръст вляво, за да тръгнеш.') : T('Добре дошъл в лято 680. Enter пише в чата, F1 показва помощта.') }); } lands(); reveal(state.pos.x, state.pos.z); } });
  // Мъглата на картата: посетените места са открити, новите парчета земя се записват при героя.
  let seenT = 0; onSeenChange((d) => { clearTimeout(seenT); seenT = setTimeout(() => { if (state.phase === 'game') net.send({ t: 'seen', d }); }, 1500); });
  function lands() { const v = state.me?.visited || []; if (v.length >= CITIES.length) return revealAll(); for (const id of [...v, ...(state.me?.discovered || [])]) if (POIS[id]) reveal(POIS[id].x, POIS[id].z); }
  bus.on('self', (k) => { if (state.phase === 'game' && (Array.isArray(k) ? k : Object.keys(k || {})).some((q) => q === 'visited' || q === 'discovered')) lands(); });
  function explore() { const n = reveal(state.pos.x, state.pos.z); if (n) toast(T('Нови земи: {name}, открити {n} от {of}', { name: REGIONS[n.region].name, n: n.n, of: n.of }), 'info'); }
  // неспечелената земя не спира героя: предупреждава го веднъж за всяка, ако враговете ѝ са над нивото му
  const warned = new Set();
  function risk(m) { const l = m.dungeon || m.ride ? null : landAt(state.pos.x, state.pos.z), k = m.charId + (l?.id || ''); if (isRisky(l, m.lands || [], m.level) && !warned.has(k)) { warned.add(k); toast(T('Тази земя още не е твоя. Враговете тук са от ниво {n} нагоре.', { n: l.levels[0] }), 'info'); } }
  function foodsR(m) { const f = (m.foods || []).filter((x) => x.until > now()); fill(foods, Array.from({ length: FOOD_SLOTS }, (_, i) => { const x = f[i], n = h('span', { class: 'food' + (x ? '' : ' empty') }, x ? itemIcon(x.item) : ico('stew'), x ? h('small', { 'data-u': x.until }, fmtTime(x.until - now())) : null); tips.attach(n, () => x ? itemCard(x.item, { me: m }) : textCard(T('Празен стомах'), T('Изяж нещо, за да вдигнеш живота и издръжливостта си.'))); return n; })); }
  const arrows = new Map(), esc = new Map(); let known = null, arT = 0;
  function trackR(m) {
    const all = m.quests?.active || [];
    if (known) for (const a of all) if (!known.has(a.id) && questHelp().find((q) => q.id === a.id)) setTimeout(() => { toast(T('Поръката е отбелязана на картата'), 'quest'); arrows.get(a.id)?.n.classList.add('new'); }, 900);
    known = new Set(all.map((a) => a.id));
    const fid = focused(), act = all.filter((q) => isTracked(q.id)).sort((a, b) => (b.id === fid) - (a.id === fid) || !!b.ready - !!a.ready).slice(0, Math.max(2, Math.min(5, Math.floor((innerHeight - 310) / 78 / layout.scale('quests'))))), dg = m.dungeon && DUNGEONS[m.dungeon.id], s = JSON.stringify([m.dungeon, fid, act, all.length, act.map((a) => esc.get(a.id)), needSig]); if (s === trSig) return; trSig = s; arrows.clear(); arT = 0;
    fill(tr, dg ? h('div', { class: 'tq dgl' }, h('b', null, h('span', null, LANG === 'en' ? dg.en : dg.name)), dg.bosses.map((b) => { const ok = m.dungeon.killed.includes(b.mob); return h('small', { class: ok ? 'good' : '' }, `${ok ? '✓' : '•'} ${pick(MOBS, b.mob)?.name || b.mob}`); }), h('small', { class: m.dungeon.done ? 'good' : 'dim' }, m.dungeon.done ? T('Подземието е превзето. Изходът е отворен.') : T('Останали врагове: {n}', { n: m.dungeon.left }))) : null, act.map((a) => {
      const q = pick(QUESTS, a.id); if (!q) return null; const c = npcCity(q.turnIn), num = a.ready ? h('i', { class: 'qn rd' }, '?') : null, ar = h('i', { class: 'qar', hidden: true }), ds = h('em', null, '');
      const n = h('button', { class: 'tq' + (a.ready ? ' rd' : '') + (a.id === fid ? ' foc' : ' dimq'), title: T('Клик: какво да правя'), onclick: () => { if (popId === a.id) return pop(null); setFocus(a.id); trSig = ''; D.add('quests'); pop(a.id); } }, h('b', null, num, h('span', null, q.name), h('span', { class: 'qd' }, ar, ds)), a.ready && q.auto ? null : a.ready ? h('small', { class: 'good' }, T('Върни се при {name}{name2}', { name: pick(NPCS, q.turnIn)?.name || '', name2: c ? ` (${c.name})` : '' })) : q.objectives.map((o, i) => { const t = objective(o), k = Math.min(t.n, a.progress?.[i] || 0); const row = h('small', { class: k >= t.n ? 'done' : '' }, `${t.text}${t.n > 1 ? ` ${k}/${t.n}` : ''}`); const w = needsOf(o, k).map((x) => [!x.n, h('small', { class: 'need' + (x.done ? ' done' : x.night ? ' now' : '') }, `${x.text}${x.n ? ` ${x.k}/${x.n}` : ''}`)]); if (w.length) return [w.filter((x) => !x[0]).map((x) => x[1]), row, w.filter((x) => x[0]).map((x) => x[1])]; if (o.kind !== 'escort' || k >= t.n) return row; const [tx, c2] = escText(a.id); return [row, h('small', { class: 'escl ' + c2 }, tx)]; }));
      arrows.set(a.id, { n, ar, ds }); return n;
    }));
  }
  // дарът за олтара и „само нощем“ се менят от раницата и от часа, не от поръката: щом се сменят, списъкът и прозорците се пишат наново
  let needSig = '';
  function needR(m) { const s = JSON.stringify((m.quests?.active || []).map((a) => (a.ready ? 0 : pick(QUESTS, a.id)?.objectives.map((o, i) => needsOf(o, a.progress?.[i]).map((x) => [x.text, x.k, x.done]))))); if (s !== needSig) { needSig = s; bus.emit('self', ['quests', 'needs']); } }
  // ---------- какво да правя: кратко описание до списъка ----------
  const popEl = h('div', { class: 'qpop hud-solid', hidden: true }); let popId = null, popSig = '';
  function pop(id) { popId = id; popSig = ''; popR(); }
  function popR() {
    const m = state.me, a = popId && m?.quests?.active.find((x) => x.id === popId), q = a && pick(QUESTS, a.id), at = a && arrows.get(a.id)?.n; if (!q || !at?.isConnected || m.dead) { popId = null; return setShown(popEl, false); }
    const s = JSON.stringify([a, m.level, needSig]) + questHelp().find((x) => x.id === a.id)?.spots[0]?.x; if (s !== popSig) {
      popSig = s; const c = npcCity(q.turnIn), who = pick(NPCS, q.turnIn)?.name || '';
      fill(popEl, h('header', null, h('h4', null, q.name), h('button', { class: 'ib', 'aria-label': T('Затвори'), onclick: () => pop(null) }, h('b', null, '×'))), q.auto ? objectives(q, a) : a.ready ? h('p', { class: 'good' }, T('Готово! Върни се при {name}{name2}', { name: who, name2: c ? ` (${c.name})` : '' })) : [objectives(q, a), h('p', { class: 'dim' }, T('После се върни при {name}{name2}', { name: who, name2: c ? ` (${c.name})` : '' }))],
        h('div', { class: 'acts' }, btn(T('Карта'), () => ctx.open('map', { quest: a.id }), 'small gold', 'map'), btn(T('Цялата история'), () => ctx.open('quests', { id: a.id }), 'small', 'quest')));
    }
    setShown(popEl, true); const r = at.getBoundingClientRect(), W = popEl.offsetWidth, h_ = popEl.offsetHeight, x = r.left - W - 8 > 4 ? r.left - W - 8 : Math.min(innerWidth - W - 4, r.right + 8); popEl.style.left = Math.max(4, x) + 'px'; popEl.style.top = Math.max(4, Math.min(innerHeight - h_ - 4, r.top)) + 'px';
  }
  // ---------- какво е това под мишката ----------
  const wt = h('div', { class: 'wtip', hidden: true }); let hov = null, hovSig = '', mxy = null;
  const wtAt = () => { const W = wt.offsetWidth, h_ = wt.offsetHeight, x = mxy[0] + 20, y = mxy[1] + 22; wt.style.transform = `translate(${Math.round(x + W > innerWidth - 4 ? mxy[0] - W - 12 : x)}px,${Math.round(y + h_ > innerHeight - 4 ? mxy[1] - h_ - 12 : y)}px)`; };
  addEventListener('pointermove', (e) => { mxy = [e.clientX, e.clientY]; if (!wt.hidden) wtAt(); }, true);
  const TOOLS = { axe: T('Трябва ти брадва'), pickaxe: T('Трябва ти кирка') };
  bus.on('hover', (o) => { hov = o; hoverR(); });
  function hoverR() {
    if (!hov || !mxy || state.isTouch || state.phase !== 'game') { hovSig = ''; return setShown(wt, false); }
    const e = hov.ent, m = state.me, t = hov.def, P = e?.kind === 'mob' && !e.escort ? progressOf({ mob: e.mob }) : hov.node ? progressOf({ node: hov.node.type }) : [], need = t?.tool && !(m.inventory || []).some((s) => s && item(s.item).tool?.kind === t.tool);
    const sig = JSON.stringify([e?.id, e?.dead, e?.loot, e?.level, hov.node?.id, need, P.map((p) => [p.k, p.name])]); if (sig !== hovSig) {
      hovSig = sig; const d = e?.kind === 'mob' ? pick(MOBS, e.mob) : e?.kind === 'npc' ? pick(NPCS, e.npc) : null, bad = d && e.kind === 'mob' && !e.escort && d.behavior === 'hostile';
      fill(wt, h('b', { class: bad ? 'foe' : e ? '' : 'thing' }, e ? cleanName(e) || d?.name || '' : t.name), e ? h('small', null, [e.kind === 'npc' ? d?.title : e.kind === 'life' ? e.title : e.level ? T('ниво {level}', { level: e.level }) : '', e.dead && e.loot ? T('има плячка') : ''].filter(Boolean).join(' · ')) : need ? h('small', { class: 'bad' }, TOOLS[t.tool]) : null,
        P.map((p) => { const ob = objective(p.o); return h('p', { class: 'wq' }, h('span', null, p.name), h('small', null, `${ob.text} ${p.k}/${p.n}`)); }));
    }
    setShown(wt, true); wtAt();
  }
  let sayT = 0; bus.on('lifeSay', (m) => { if (ctx.isOpen('npc')) return; fill(subs, h('b', null, `${m.name}: `), m.text); setShown(subs, true); clearTimeout(subT); clearTimeout(sayT); sayT = setTimeout(() => setShown(subs, false), 2200 + m.text.length * 55); });
  /** На 120 мс: накъде сочи всяка стрелка и колко остава. */
  function arrowsR(t) {
    if (t < arT) return; arT = t + 120; sochi.find(); sochi.draw(); if (!arrows.size) return; const H = questHelp();
    for (const [id, a] of arrows) {
      const s = a.to = H.find((q) => q.id === id)?.spots[0]; setShown(a.ar, !!s); if (!s) { setText(a.ds, ''); continue; } const d = Math.hypot(s.x - state.pos.x, s.z - state.pos.z); a.here = d <= Math.max(6, s.r);
      setText(a.ds, a.here ? T('тук') : T('{n} м', { n: Math.round(d) })); setClass(a.ar, 'here', a.here);
    }
    if (focused() !== arrows.fid) { arrows.fid = focused(); trSig = ''; D.add('quests'); } if (popId) popR(); aim();
  }
  /** Всеки кадър: стрелките сочат спрямо погледа, нагоре значи напред. */
  function aim() {
    sochi.draw();
    for (const a of arrows.values()) { if (!a.to) continue; const r = a.here ? '' : `rotate(${((state.camYaw || 0) - Math.atan2(a.to.x - state.pos.x, a.to.z - state.pos.z)).toFixed(3)}rad)`; if (r !== a.was) a.ar.style.transform = a.was = r; }
  }
  function targetR() {
    const e = state.targetId === state.me?.id ? { ...state.me, kind: 'player' } : state.ents.get(state.targetId) || state.lifeOf?.(state.targetId); setShown(tf, !!e); if (!e) { tSig = ''; return; }
    const d = e.kind === 'mob' ? pick(MOBS, e.mob) : e.kind === 'npc' ? pick(NPCS, e.npc) : null, duel = state.duel?.with.id === e.id, sig = [e.id, e.name, e.level, e.pvp, e.boss, duel].join(); if (sig !== tSig) {
      tSig = sig; const foe = e.kind === 'mob' ? (d?.behavior === 'escort' || d?.ally || e.escort ? 'friend' : d?.behavior) : e.kind === 'player' && (e.pvp || duel) ? 'hostile' : 'friend'; tf.title = e.kind === 'player' && e.id !== state.me.id ? T('Клик: какво можеш с този юнак') : ''; tf.className = `tf hud-solid ${e.kind === 'player' && e.id !== state.me.id ? 'pl ' : ''}${foe}${e.boss ? ' boss' : ''}${e.elite ? ' elite' : ''}`; setText(tName, cleanName(e) || d?.name || ''); const rk = e.boss ? 'skull' : e.elite ? 'star' : e.kind === 'player' ? pick(CLASSES, e.classId)?.icon : null; fill(tRank, rk ? ico(rk) : null); setShown(tRank, !!rk); setVar(tRank, '--cc', e.kind === 'player' ? pick(CLASSES, e.classId)?.color || '' : ''); setText(tSub, e.boss ? T('Страшилище') : e.elite ? T('Водач') : e.kind === 'npc' ? d?.title || '' : e.kind === 'life' ? e.title : e.kind === 'player' ? pick(CLASSES, e.classId)?.name || '' : ''); setText(tLvl, e.level ?? ''); const diff = (e.level || 0) - state.me.level; setVar(tLvl, 'color', foe === 'friend' || !e.level ? '#ffe9a8' : diff >= 6 ? '#ff5a4a' : diff >= 3 ? '#ffa04a' : diff >= -3 ? '#ffe26b' : diff >= -8 ? '#8fe06a' : '#b8b0a0');
      fill(tMed, e.kind === 'player' ? portrait(e) : e.kind === 'npc' ? npcPortrait(d) : h('span', { class: 'mobico', style: { '--cc': d?.behavior === 'escort' || d?.ally ? '#3f7a3a' : /^#[0-9a-f]{3,8}$/i.test(d?.model?.color || '') ? d.model.color : '#8a6b3a' } }, ico(e.kind === 'grave' ? 'tomb' : e.kind === 'life' ? 'person' : d?.behavior === 'escort' ? 'person' : mobIcon(d)))); setVar(tRes.el, '--rc', e.kind === 'player' ? resOf(e.classId).color : '#3f7fd6');
    }
    setShown(tHp.el, e.maxHp > 0 && e.kind !== 'grave'); { const v = e.dead ? 0 : e.hp || 0, mx = e.maxHp || 1; tHp.set(v, mx, e.dead ? T('Повален') : `${Math.round(v)} / ${Math.round(mx)} · ${Math.ceil(v / mx * 100)}%`); } setShown(tRes.el, e.kind === 'player' && e.maxRes > 0); if (e.maxRes) tRes.set(e.res || 0, e.maxRes); tBad.tick(e.auras, e.id); tGood.tick(e.auras, e.id); tCast.set(e.cast && e.cast.end > now() ? e.cast : null);
  }
  function partyR() {
    const p = (state.party || []).filter((m) => m.id !== state.me?.id), s = p.map((m) => [m.id, m.name, m.level, m.online, m.leader].join()).join('|'); if (s !== ptSig) { ptSig = s; ptRows = p.map((m) => { const c = pick(CLASSES, m.classId), a = bar('hp', T('Живот')), b = bar('res', T('Запас')); setVar(b.el, '--rc', resOf(m.classId).color); const n = h('button', { class: 'pm hud-solid' + (m.online === false ? ' off' : ''), title: T('Десен бутон: още'), onclick: () => actions.setTarget(m.id) }, h('span', { class: 'medal sm', style: { '--cc': c?.color } }, ico(c?.icon || 'person')), h('span', { class: 'pb' }, h('span', { class: 'nm' }, m.name, m.leader ? ico('crown') : null, h('em', null, m.level)), a.el, b.el)); ctx.pmenu.attach(n, m.id); return { n, a, b, id: m.id }; }); fill(pt, ptRows.map((r) => r.n)); }
    for (const r of ptRows) { const m = p.find((x) => x.id === r.id); if (!m) continue; r.a.set(m.hp || 0, m.maxHp || 1); r.b.set(m.res || 0, m.maxRes || 1, ''); setClass(r.n, 'far', m.x != null && Math.hypot(m.x - state.pos.x, m.z - state.pos.z) > 100); }
  }
  function cellsR(m) {
    const t = now(), tgt = state.ents.get(state.targetId), dist = tgt && !tgt.dead ? Math.hypot(tgt.x - state.pos.x, tgt.z - state.pos.z) : null;
    if (guess && ((m.gcdUntil || 0) > guess.t || t > guess.t + 600)) guess = null; const gu = Math.max(m.gcdUntil || 0, guess?.until || 0);
    for (let i = 0; i < 20; i++) {
      const c = cells[i], id = m.bar?.[i] ?? null, isI = !!id && id.startsWith('item:'), a = id && !isI ? mine(id, m) : null; let fresh = false;
      if (id !== c.id) { c.id = id; c.n._item = isI ? id.slice(5) : null; fill(c.ic, barIcon(id)); setClass(c.n, 'full', !!id); stopSweep(c); fresh = true; }
      if (!id) { setText(c.tm, ''); setText(c.q, ''); setClass(c.n, 'nores', false); setClass(c.n, 'far', false); setClass(c.n, 'locked', false); continue; }
      let u = m.cooldowns?.[id] || 0; const gcd = !isI && a?.gcd !== false && gu > Math.max(t, u); if (gcd) u = gu;
      if (u > t) { const left = u - t; if (c.gcd !== gcd) stopSweep(c); c.gcd = gcd; sweep(c, u, gcd ? Math.max(GCD_MS, left) : fresh && a ? Math.max(left, cooldownOf(a, m) * 1000) : left); setText(c.tm, gcd ? '' : left < 9e4 ? Math.ceil(left / 1000) : fmtTime(left)); }
      else { if (c.anims) { if (!c.gcd && c.max > 1500) blink(c.fl, 600); stopSweep(c); } setText(c.tm, ''); }
      const n = isI ? countItem(m, id.slice(5)) : 0, low = isI ? !n : !a || a.level > m.level; setText(c.q, isI ? n : ''); setClass(c.n, 'locked', low); setClass(c.n, 'nores', !low && a && a.cost > (m.res ?? 0)); setClass(c.n, 'far', !low && a && a.target === 'enemy' && dist != null && (a.range > 0 && dist > a.range + 1 || a.minRange > dist));
    }
  }
  function deathR(m) { if (!!m.dead === dead) return; dead = !!m.dead; setShown(death, dead); near(state.near); if (dead) { const b = btn(T('Събуди се'), () => net.send({ t: 'respawn' }), 'gold big', 'sun'); fill(death, h('div', { class: 'dbox' }, h('span', { class: 'deco' }), h('h2', null, T('Падна в битка')), h('p', null, T('Тангра още не те вика. Вещите ти остават при теб, а картата помни къде падна.')), h('p', { class: 'dim' }, T('Ще се събудиш в най-близкото селище.')), b)); setTimeout(() => b.focus(), 600); ctx.closeAll(); } }
  // ---------- дъх под вода ----------
  function airR(m) { const v = m.breath, on = v != null && v < 0.999 && !m.dead; setShown(air, on); if (!on) return; breath.set(v, 1, v <= 0.005 ? T('Давиш се! Изплувай!') : T('Дъх {n} сек', { n: Math.ceil(v * 40 * perk(m.race, 'breath')) })); setClass(air, 'low', v < 0.3); }
  // ---------- пътник за превеждане ----------
  function escortR(m) {
    for (const a of m.quests?.active || []) if (!a.ready && pick(QUESTS, a.id)?.objectives.some((o, i) => o.kind === 'escort' && !(a.progress?.[i] > 0))) { const e = escortOf(state, a.id), d = e ? Math.hypot(e.x - state.pos.x, e.z - state.pos.z) : 0, v = !e ? 'none' : d > 40 ? 'far' : `${Math.max(1, Math.round(e.hp / Math.max(1, e.maxHp) * 20) * 5)}`; if (esc.get(a.id) !== v) { if (v === 'far') toast(T('Изоставаш от пътника. Върни се назад!'), 'error'); esc.set(a.id, v); D.add('quests'); } }
  }
  const escText = (id) => { const v = esc.get(id); return v === 'far' ? [T('Върни се при пътника!'), 'bad'] : v && v !== 'none' ? [T('Пази пътника! Живот {n}%', { n: v }), +v < 40 ? 'bad' : 'good'] : [T('Говори с поръчителя, за да тръгнете.'), '']; };
  function tick() {
    const m = state.me; if (!m) return; airR(m); escortR(m); const all = D.has('all'), has = (...k) => all || k.some((x) => D.has(x));
    hp.set(m.hp, m.maxHp); res.set(m.res || 0, m.maxRes || 1); sta.set(m.stamina ?? 100, m.maxStamina || 100, ''); setClass(low, 'on', !m.dead && m.hp / m.maxHp < 0.3); combat(m.combat);
    if (has('level', 'look', 'classId', 'xp', 'xpNext', 'name')) { const s = m.name + m.classId + m.race; if (s !== look) { look = s; setText(pName, m.name); fill(pMed, portrait(m)); const pc = pick(CLASSES, m.classId); fill(pCls, ico(pc?.icon || 'person')); setVar(pCls, '--cc', pc?.color || ''); setVar(res.el, '--rc', resOf(m.classId).color); } setText(pLvl, m.level); const nx = m.xpNext || xpForLevel(m.level); setVar(xpF, '--v', Math.min(1, (m.xp || 0) / nx).toFixed(4)); setText(xpT, T('Опит {xp} / {nx}', { xp: Math.floor(m.xp || 0), nx })); }
    if (has('foods')) foodsR(m); if (has('quests', 'dungeon')) trackR(m);
    if (has('combat', 'rested', 'pvp', 'mounted', 'gear')) fill(flag, m.gear <= GEAR_LOW ? h('span', { title: T('Снаряжението ти се износва. Поправи го при търговец.') }, ico('anvil', m.gear > 0 ? '#ffb35a' : '#ff6a55')) : null, m.combat ? ico('swords', '#ff6a55') : m.rested ? ico('campfire', '#ffb35a') : null, m.pvp ? ico('skull', '#ff8a7a') : null, m.mounted ? ico('horse', '#e8c872') : null);
    if (has('bar')) row2R(); if (has('inventory')) near(state.near); if (has('talentPoints')) { const b = micro.querySelector('[data-w=talents]'); setClass(b, 'glow', m.talentPoints > 0); setAttr(b, 'data-n', m.talentPoints > 0 ? m.talentPoints : ''); }
    const dg = dungeonAt(state.pos.x, state.pos.z)?.d; if (dg && region !== dg.id) { region = dg.id; const en = LANG === 'en'; setText(reg, en ? dg.en : dg.name); announce(en ? dg.en : dg.name, en ? dg.loreEn : dg.lore, 'reg'); }
    if (!dg && m.region !== region) { region = m.region; const r = pick(REGIONS, region); setText(reg, r?.name || T('Незнайна земя')); if (r && !all) announce(r.name, T('{sub} · нива {level}–{level2}', { sub: r.sub, level: r.level[0], level2: r.level[1] }), 'reg'); }
    D.clear(); deathR(m); cellsR(m); swingR(); targetR(); partyR(); pGood.tick(m.auras); pBad.tick(m.auras); cast.set(m.ride && state.ride?.end > now() ? { ability: 'ride', to: state.ride.to, start: state.ride.start, end: state.ride.end } : m.cast && m.cast.end > now() ? m.cast : m.blessAt > now() ? { ability: 'horo', kind: m.horo?.kind, start: m.blessAt - HORO_MS, end: m.blessAt } : null); ritm.tick(); pat.tick(); mini.tick(); znak.tick();
    const t = performance.now(); arrowsR(t); if (t > t2) {
      needR(m);
      t2 = t + 1000; const n = now(), night = isNight(n); if (night !== clkN) { clkN = night; fill(clkI, ico(night ? 'moon' : 'sun', night ? '#bcd3ff' : '#ffd23e')); } const lt = new Date(); setText(clkT, `${String(lt.getHours()).padStart(2, '0')}:${String(lt.getMinutes()).padStart(2, '0')}`); clock.title = night ? T('Часът при теб. В света сега е нощ.') : T('Часът при теб. В света сега е ден.'); const fps = store.get('fps', false); setShown(net_, fps); if (fps) setText(net_, T('{fps} кадъра · {ping} мс', { fps: state.fps ?? '–', ping: state.ping || 0 }));
      for (const s of foods.querySelectorAll('[data-u]')) { const l = +s.dataset.u - n; if (l <= 0) { D.add('foods'); break; } setText(s, fmtTime(l)); } explore(); risk(m); for (const b of micro.children) setClass(b, 'on', ctx.isOpen(b.dataset.w));
    }
  }
  return { el, layout, tick, popClose: () => !!popId && (pop(null), true), spin() { mini.turn(); aim(); }, dirty, toast, announce, chat, dirtyTrack() { trSig = ''; D.add('quests'); D.add('bar'); t2 = 0; } };
}
