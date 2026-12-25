// Постоянният екран: портрет, цел, лента, миникарта, поръки, известия, смърт, тъч бутони.
import { questHelp } from '../core/questhelp.js';
import { ABILITIES, AURAS, CLASSES, MOBS, NPCS, QUESTS } from '../../shared/data/index.js';
import { REGIONS, GCD_MS, FOOD_SLOTS, dayFraction, isNight } from '../../shared/constants.js';
import { xpForLevel } from '../../shared/formulas.js';
import { POIS, CITIES } from '../../shared/geo.js';
import { h, ico, fill, bar, btn, setText, setClass, setVar, setShown, fmtTime, store } from './dom.js';
import { portrait, npcPortrait } from './portrait.js';
import { barIcon, barCard, wireBar, itemIcon } from './slots.js';
import { itemSlot, nameEl } from './gear.js';
import { auraCard, itemCard, textCard } from './tips.js';
import { objective, item, pick, poiName, mobIcon, resOf, countItem, npcCity, escortOf } from './names.js';
import { isTracked } from './win/hero.js';
import { createMinimap } from './minimap.js';
import { createChat } from './chat.js';
import { loadSeen, reveal, revealAll, onSeenChange } from './mapart.js';
import { T, LANG, trMsg } from '../i18n/index.js';
import { DUNGEONS, dungeonAt } from '../../shared/dungeons.js';

const MICRO = [['character', 'person', T('Герой'), 'C'], ['inventory', 'bag', T('Раница'), 'I'], ['spells', 'book', T('Умения'), 'P'], ['talents', 'star', T('Таланти'), 'N'], ['quests', 'quest', T('Поръки'), 'L'], ['map', 'map', T('Карта'), 'M'], ['crafting', 'anvil', T('Занаят'), 'K'], ['professions', 'sickle', T('Умения на ръцете'), 'J'], ['social', 'people', T('Дружина'), 'O'], ['menu', 'gear', T('Меню'), 'Esc']];

export function createHud(ctx) {
  const { state, bus, net, actions, tips } = ctx, now = () => state.serverTime(), cleanName = (e) => String(e?.name ?? '');
  // ---------- аури ----------
  function auraRow(cls) {
    const el = h('div', { class: 'auras ' + cls }); let sig = '', items = [];
    return { el, tick(list) {
      const t = now(), L = (list || []).filter((a) => pick(AURAS, a.aura) && (!a.until || a.until > t)), s = L.map((a) => a.aura + ':' + (a.stacks || 1)).join();
      if (s !== sig) { sig = s; items = L.map((a) => { const d = AURAS[a.aura], tm = h('small'), n = h('span', { class: 'aura' + (d.debuff ? ' bad' : ''), style: { '--q': d.color } }, ico(d.icon, d.color), a.stacks > 1 ? h('b', null, a.stacks) : null, tm); const it = { n, tm, a }; tips.attach(n, () => auraCard(it.a, it.a.until ? fmtTime(it.a.until - now()) : '')); return it; }); fill(el, items.map((i) => i.n)); }
      items.forEach((it, i) => { it.a = L[i]; setText(it.tm, L[i].until && L[i].until - t < 36e5 ? fmtTime(L[i].until - t) : ''); });
    } };
  }
  function castBar(cls) {
    const f = h('i'), t = h('span'), el = h('div', { class: 'cast ' + cls, hidden: true }, f, t); let key = null, anim = null;
    return { el, set(c) { const k = c ? c.ability + c.start : null; if (k === key) return; key = k; anim?.cancel(); anim = null; if (!c) { setShown(el, false); return; } const a = pick(ABILITIES, c.ability), n = now(), d = Math.max(1, c.end - c.start), k0 = Math.max(0, Math.min(1, (n - c.start) / d)); setText(t, c.ability === 'mount' ? T('Викаш коня…') : c.ability === 'ride' ? T('Конска поща към {poi}', { poi: poiName(c.to) }) : a?.name || T('Изричане')); setVar(el, '--cc', a?.color || '#e8b94a'); setShown(el, true); anim = f.animate?.([{ transform: `scaleX(${k0})` }, { transform: 'scaleX(1)' }], { duration: Math.max(1, c.end - n), fill: 'forwards' }); } };
  }
  // ---------- играч ----------
  const pName = h('b', { class: 'nm' }), pLvl = h('span', { class: 'lvl' }), pMed = h('div', { class: 'medal' }), hp = bar('hp', T('Живот')), res = bar('res', T('Запас')), sta = bar('sta', T('Издръжливост')), foods = h('div', { class: 'foods' }), pAur = auraRow('mine'), flag = h('span', { class: 'flags' });
  const pf = h('div', { class: 'pf hud-solid' }, h('button', { class: 'medbtn', 'aria-label': T('Герой'), onclick: () => ctx.toggle('character') }, pMed, h('span', { class: 'ringo' }), pLvl), h('div', { class: 'pfb' }, h('div', { class: 'row' }, pName, flag), hp.el, res.el, sta.el), foods, pAur.el);
  // ---------- цел ----------
  const tName = h('b', { class: 'nm' }), tLvl = h('span', { class: 'lvl' }), tMed = h('div', { class: 'medal' }), tHp = bar('hp', T('Живот на целта')), tRes = bar('res', T('Запас на целта')), tAur = auraRow('theirs'), tCast = castBar('small'), tSub = h('small');
  const tf = h('div', { class: 'tf hud-solid', hidden: true }, h('div', { class: 'pfb' }, h('div', { class: 'row' }, tName, tSub), tHp.el, tRes.el, tCast.el), h('div', { class: 'medbtn' }, tMed, h('span', { class: 'ringo' }), tLvl), h('button', { class: 'ib x', 'aria-label': T('Махни целта'), onclick: () => actions.setTarget(null) }, h('b', null, '×')), tAur.el);
  ctx.pmenu.attach(tf, () => { const e = state.ents.get(state.targetId); return e?.kind === 'player' ? e.id : null; }, true);
  // ---------- дружина ----------
  const pt = h('div', { class: 'party' }); let ptSig = '', ptRows = [];
  // ---------- лента ----------
  const cells = Array.from({ length: 10 }, (_, i) => {
    const ic = h('span', { class: 'ici' }), cd = h('i', { class: 'cd' }), tm = h('b', { class: 'cdt' }), q = h('b', { class: 'qty' }), n = h('button', { class: 'slot act', 'aria-label': T('Клавиш {n}', { n: (i + 1) % 10 }) }, ic, cd, tm, q, h('kbd', null, (i + 1) % 10)), c = { n, ic, cd, tm, q, id: undefined, max: 0, until: 0 };
    n._ownTap = true; n.addEventListener('click', (e) => { n.blur(); if (!c.id) return; actions.cast(i); setClass(n, 'press', false); n.classList.remove('hit'); void n.offsetWidth; n.classList.add('hit'); }); tips.attach(n, () => barCard(state.me?.bar?.[i], state.me)); wireBar(ctx, n, i); return c;
  });
  const cast = castBar('mine'), xpF = h('i'), xpT = h('span'), xp = h('div', { class: 'xpbar' }, xpF, xpT);
  const dock = h('div', { class: 'dock hud-solid' }, cast.el, h('div', { class: 'cellsw' }, h('div', { class: 'cells' }, cells.map((c) => c.n))), xp);
  // ---------- миникарта, поръки ----------
  const mini = createMinimap(ctx), reg = h('b'), clock = h('span', { class: 'clock' }), clkI = h('span'), clkT = h('span'), net_ = h('small', { class: 'net' }); clock.append(clkI, clkT);
  const tr = h('div', { class: 'tracker' }), mm = h('div', { class: 'mmw hud-solid' }, h('div', { class: 'regn' }, reg, clock), mini.el, net_), right = h('div', { class: 'right' }, mm, tr);
  // ---------- меню ----------
  const micro = h('div', { class: 'micro hud-solid' }, MICRO.map(([id, ic, t, k]) => { const n = h('button', { class: 'mb', 'data-w': id, 'aria-label': t, onclick: () => ctx.toggle(id) }, ico(ic)); tips.attach(n, () => h('div', { class: 'card' }, h('h4', null, t), h('p', { class: 'dim' }, T('Клавиш {n}', { n: k })))); return n; }));
  const chat = createChat(ctx);
  // ---------- съобщения ----------
  const prompt = h('button', { class: 'prompt', hidden: true, onclick: () => actions.interact() }), toasts = h('div', { class: 'toasts', 'aria-live': 'polite' }), err = h('div', { class: 'err', 'aria-live': 'assertive' }), banner = h('div', { class: 'banner', hidden: true }), feed = h('div', { class: 'feed' }), low = h('div', { class: 'lowhp' }), invite = h('div', { class: 'invites' });
  const breath = bar('air', T('Дъх')), air = h('div', { class: 'breath', hidden: true }, ico('hourglass'), breath.el);
  const death = h('div', { class: 'death', hidden: true }), touch = h('div', { class: 'touch' });
  const subs = h('div', { class: 'subs', hidden: true }); let subT = 0;
  bus.on('subtitle', (m) => { if (!m?.text || !store.get('subs', true) || state.phase !== 'game' || ctx.isOpen('npc')) return; fill(subs, m.name ? h('b', null, `${m.name}: `) : null, m.text); setShown(subs, true); clearTimeout(subT); subT = setTimeout(() => setShown(subs, false), Math.max(1800, Math.min(12000, (m.dur || 0) + 700))); });
  const el = h('div', { class: 'hud', hidden: true }, low, subs, pf, tf, pt, right, chat.el, dock, micro, prompt, touch, air, toasts, err, feed, banner, invite, death);

  // ---------- тъч ----------
  function hold(name, ic, t, cls = '') { const n = h('button', { class: 'tb ' + cls, 'aria-label': t }, ico(ic)); const up = () => { if (n.classList.contains('dn')) { n.classList.remove('dn'); actions.touch?.(name, false); } }; n.addEventListener('pointerdown', (e) => { e.preventDefault(); n.setPointerCapture(e.pointerId); n.classList.add('dn'); actions.touch?.(name, true); }); n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up); n.addEventListener('contextmenu', (e) => e.preventDefault()); return n; }
  function toggleBtn(name, ic, t) { let on = false; const n = h('button', { class: 'tb', 'aria-label': t, 'aria-pressed': 'false', onclick: () => { on = !on; n.classList.toggle('on', on); n.setAttribute('aria-pressed', on); actions.touch?.(name, on); } }, ico(ic)); return n; }
  if (state.isTouch) touch.append(hold('attack', 'swords', T('Удар'), 'main'), hold('jump', 'jump', T('Скок')), hold('dodge', 'dodge', T('Претъркулване')), hold('target', 'target', T('Следващ враг')), toggleBtn('sprint', 'sprint', T('Спринт')), h('button', { class: 'tb', 'aria-label': T('Меню'), onclick: () => ctx.toggle('menu') }, ico('gear')), h('button', { class: 'tb chatb', 'aria-label': T('Чат'), onclick: () => chat.focus() }, ico('talk')));
  // ---------- известия ----------
  function toast(text, kind = 'info') {
    if (kind === 'error') { setText(err, text); err.classList.remove('go'); void err.offsetWidth; err.classList.add('go'); return; }
    if (kind === 'level' || kind === 'boss') return announce(text, '', kind);
    const n = h('p', { class: 'toast ' + kind }, ico(kind === 'quest' ? 'quest' : 'bell'), h('span', null, text)); toasts.append(n); while (toasts.childElementCount > 4) toasts.firstElementChild.remove(); setTimeout(() => n.remove(), 4600);
  }
  const queue = []; let showing = 0;
  function announce(title, sub = '', kind = '') { if (queue.some((q) => q[0] === title)) return; queue.push([title, sub, kind]); if (!showing) next(); }
  function next() { const q = queue.shift(); if (!q) { showing = 0; banner.hidden = true; return; } fill(banner, h('span', { class: 'deco' }), h('h2', null, q[0]), q[1] ? h('p', null, q[1]) : null, h('span', { class: 'shv' })); banner.className = 'banner ' + q[2]; banner.hidden = false; void banner.offsetWidth; banner.classList.add('go'); showing = setTimeout(next, queue.length ? 2600 : 4200); }
  function loot(m) { if (m.items?.length) chat.add({ ch: 'loot', items: m.items }); const add = (...k) => { const n = h('p', null, ...k); feed.append(n); while (feed.childElementCount > 7) feed.firstElementChild.remove(); setTimeout(() => n.remove(), 5200); }; for (const i of m.items || []) { add(itemSlot(i.item, { cls: 'sm', me: state.me }), nameEl(i.item, 'b'), i.qty > 1 ? h('em', null, '×' + i.qty) : null); } if (m.gold) add(ico('coin'), h('b', null, T('{gold} злато', { gold: m.gold }))); if (m.xp) add(ico('star'), h('b', { class: 'xpv' }, T('{xp} опит', { xp: m.xp }))); }
  bus.on('msg:toast', (m) => toast(trMsg(m, 'text'), m.kind)); bus.on('msg:loot', (m) => { if (state.phase === 'game') loot(m); }); bus.on('msg:error', (m) => { if (state.phase === 'game') { toast(trMsg(m), 'error'); ctx.sfx('error'); } });
  bus.on('msg:discover', (m) => { const p = pick(POIS, m.poi); if (p) { announce(p.name, p.kind === 'city' ? T('днешният град {modern}', { modern: p.modern }) : p.modern !== p.name ? p.modern : T('Ново място'), 'disc'); reveal(p.x, p.z); } });
  bus.on('ev:level', (e) => { if (e.id !== state.me?.id) return; const c = pick(CLASSES, state.me.classId), a = (c?.abilities || []).map((x) => pick(ABILITIES, x)).filter((x) => x?.level === e.level); announce(T('Ниво {level}', { level: e.level }), a.length ? T('Ново умение: ') + a.map((x) => x.name).join(', ') : T('Имаш нова точка за талант'), 'level'); setTimeout(() => { const b = ctx.bar(); let ch = false; for (const x of a) if (!b.includes(x.id)) { const i = b.indexOf(null); if (i >= 0) { b[i] = x.id; ch = true; } } if (ch) ctx.setBar(b); }, 700); });
  // смяната на фаза я обявява сървърът с точен текст (msg:toast, kind boss); тук е само появата
  bus.on('ev:dungeonDone', (e) => { const d = DUNGEONS[e.id]; if (d) announce(T('Подземието е превзето!'), LANG === 'en' ? d.en : d.name, 'boss'); });
  bus.on('ev:boss', (e) => { if (e.phase > 1) return; const d = pick(MOBS, e.mob); announce(d?.name || T('Страшилище'), T('се пробуди!'), 'boss'); });
  bus.on('msg:partyInvite', (m) => { const close = () => n.remove(), n = h('div', { class: 'invite win-mini hud-solid' }, h('p', null, h('b', null, m.from), T(' те кани в дружината си.')), h('div', { class: 'acts' }, btn(T('Приемам'), () => { net.send({ t: 'party', op: 'accept' }); close(); }, 'gold small'), btn(T('Отказвам'), () => { net.send({ t: 'party', op: 'decline' }); close(); }, 'small'))); invite.textContent = ''; invite.append(n); setTimeout(close, 45000); });
  bus.on('nearInteract', near); function near(n) { if (!n || state.me?.dead) { setShown(prompt, false); return; } let extra = null; if (n.kind === 'altar') { const o = pick(MOBS, pick(POIS, n.id)?.boss)?.offering; if (o) { const have = countItem(state.me, o.item); extra = h('small', { class: have >= o.qty ? 'good' : 'bad' }, `${item(o.item).name} ${have}/${o.qty}`); } } fill(prompt, state.isTouch ? ico('hand') : h('kbd', null, 'E'), h('span', null, n.label), extra); setShown(prompt, true); }
  bus.on('msg:duelAsk', (m) => { const close = () => n.remove(), ans = (op) => { net.send({ t: 'duel', op }); close(); }, n = h('div', { class: 'invite win-mini hud-solid' }, h('p', null, h('b', null, m.from), T(' те предизвиква на двубой.')), h('div', { class: 'acts' }, btn(T('Приемам'), () => ans('yes'), 'gold small', 'swords'), btn(T('Отказвам'), () => ans('no'), 'small'))); invite.textContent = ''; invite.append(n); ctx.sfx('trade_ask'); setTimeout(close, 30000); });
  // двубой: 3, 2, 1, бой
  const beat = (text, sub = '') => { queue.length = 0; clearTimeout(showing); showing = 0; announce(text, sub, 'boss'); }; let beats = [];
  bus.on('msg:duel', (m) => { beats.forEach(clearTimeout); const left = Math.max(0, m.start - state.serverTime()); beats = [3, 2, 1, 0].filter((n) => left >= n * 1000 - 400).map((n) => setTimeout(() => { beat(n ? String(n) : T('Бой!'), n ? T('Двубой с {name}', { name: m.with.name }) : ''); ctx.sfx(n ? 'click' : 'boss'); }, left - n * 1000)); });
  bus.on('msg:duelEnd', (m) => { beats.forEach(clearTimeout); beat(m.won == null ? T('Двубоят прекъсна') : m.won ? T('Победа!') : T('Загуби двубоя'), T('Двубой с {name}', { name: m.with.name })); });
  bus.on('msg:tradeAsk', (m) => { const close = () => n.remove(), ans = (op) => { net.send({ t: 'trade', op, id: m.id }); close(); }, n = h('div', { class: 'invite win-mini hud-solid' }, h('p', null, h('b', null, m.from), T(' иска да разменяте.')), h('div', { class: 'acts' }, btn(T('Приемам'), () => ans('yes'), 'gold small', 'trade'), btn(T('Отказвам'), () => ans('no'), 'small'))); invite.textContent = ''; invite.append(n); ctx.sfx('trade_ask'); setTimeout(close, 30000); });

  // ---------- обновяване ----------
  let D = new Set(['all']), region = null, look = '', tSig = '', trSig = '', dead = false, clkN = null, t2 = 0, charId = null;
  const dirty = (k) => { for (const x of k) D.add(x); };
  bus.on('phase', (p) => { setShown(el, p === 'game'); if (p === 'game') { D.add('all'); region = null; if (state.me && charId !== state.me.charId) { charId = state.me.charId; known = null; loadSeen(charId, state.me.seen); chat.clear(); chat.add({ ch: 'system', text: state.isTouch ? T('Добре дошъл в 681 година. Плъзни пръст вляво, за да тръгнеш.') : T('Добре дошъл в 681 година. Enter пише в чата, F1 показва помощта.') }); } lands(); reveal(state.pos.x, state.pos.z); } });
  // Мъглата на картата: посетените места са открити, новите парчета земя се записват при героя.
  let seenT = 0; onSeenChange((d) => { clearTimeout(seenT); seenT = setTimeout(() => { if (state.phase === 'game') net.send({ t: 'seen', d }); }, 1500); });
  function lands() { const v = state.me?.visited || []; if (v.length >= CITIES.length) return revealAll(); for (const id of [...v, ...(state.me?.discovered || [])]) if (POIS[id]) reveal(POIS[id].x, POIS[id].z); }
  bus.on('self', (k) => { if (state.phase === 'game' && (Array.isArray(k) ? k : Object.keys(k || {})).some((q) => q === 'visited' || q === 'discovered')) lands(); });
  function explore() { const n = reveal(state.pos.x, state.pos.z); if (n) toast(T('Нови земи: {name}, открити {n} от {of}', { name: REGIONS[n.region].name, n: n.n, of: n.of }), 'info'); }
  function foodsR(m) { const f = (m.foods || []).filter((x) => x.until > now()); fill(foods, Array.from({ length: FOOD_SLOTS }, (_, i) => { const x = f[i], n = h('span', { class: 'food' + (x ? '' : ' empty') }, x ? itemIcon(x.item) : ico('stew'), x ? h('small', { 'data-u': x.until }, fmtTime(x.until - now())) : null); tips.attach(n, () => x ? itemCard(x.item, { me: m }) : textCard(T('Празен стомах'), T('Изяж нещо, за да вдигнеш живота и издръжливостта си.'))); return n; })); }
  const arrows = new Map(), esc = new Map(); let known = null, arT = 0;
  function trackR(m) {
    const all = m.quests?.active || [];
    if (known) for (const a of all) if (!known.has(a.id) && questHelp().find((q) => q.id === a.id)) setTimeout(() => { toast(T('Поръката е отбелязана на картата (M)'), 'quest'); arrows.get(a.id)?.n.classList.add('new'); }, 900);
    known = new Set(all.map((a) => a.id));
    const act = all.filter((q) => isTracked(q.id)).slice(0, Math.max(2, Math.min(5, Math.floor((innerHeight - 310) / 78)))), dg = m.dungeon && DUNGEONS[m.dungeon.id], s = JSON.stringify([m.dungeon, act, all.length, act.map((a) => esc.get(a.id))]); if (s === trSig) return; trSig = s; arrows.clear(); arT = 0;
    fill(tr, dg ? h('div', { class: 'tq dgl' }, h('b', null, h('span', null, LANG === 'en' ? dg.en : dg.name)), dg.bosses.map((b) => { const ok = m.dungeon.killed.includes(b.mob); return h('small', { class: ok ? 'good' : '' }, `${ok ? '✓' : '•'} ${pick(MOBS, b.mob)?.name || b.mob}`); }), h('small', { class: m.dungeon.done ? 'good' : 'dim' }, m.dungeon.done ? T('Подземието е превзето. Изходът е отворен.') : T('Останали врагове: {n}', { n: m.dungeon.left }))) : null, act.map((a) => {
      const q = pick(QUESTS, a.id); if (!q) return null; const c = npcCity(q.turnIn), num = h('i', { class: 'qn' + (a.ready ? ' rd' : '') }, a.ready ? '?' : all.indexOf(a) + 1), ar = h('i', { class: 'qar', hidden: true }), ds = h('em', null, '');
      const n = h('button', { class: 'tq' + (a.ready ? ' rd' : ''), title: T('Покажи на картата'), onclick: () => ctx.open('map', { quest: a.id }) }, h('b', null, num, h('span', null, q.name), h('span', { class: 'qd' }, ar, ds)), a.ready ? h('small', { class: 'good' }, T('Върни се при {name}{name2}', { name: pick(NPCS, q.turnIn)?.name || '', name2: c ? ` (${c.name})` : '' })) : q.objectives.map((o, i) => { const t = objective(o), k = Math.min(t.n, a.progress?.[i] || 0); const row = h('small', { class: k >= t.n ? 'done' : '' }, `${t.text}${t.n > 1 ? ` ${k}/${t.n}` : ''}`); if (o.kind !== 'escort' || k >= t.n) return row; const [tx, c2] = escText(a.id); return [row, h('small', { class: 'escl ' + c2 }, tx)]; }));
      arrows.set(a.id, { n, ar, ds }); return n;
    }));
  }
  /** Стрелките сочат спрямо погледа: нагоре значи напред. */
  function arrowsR(t) {
    if (t < arT || !arrows.size) return; arT = t + 120; const H = questHelp();
    for (const [id, a] of arrows) {
      const s = H.find((q) => q.id === id)?.spots[0]; setShown(a.ar, !!s); if (!s) { setText(a.ds, ''); continue; } const dx = s.x - state.pos.x, dz = s.z - state.pos.z, d = Math.hypot(dx, dz), here = d <= Math.max(6, s.r);
      setText(a.ds, here ? T('тук') : T('{n} м', { n: Math.round(d) })); setClass(a.ar, 'here', here); a.ar.style.transform = here ? '' : `rotate(${((state.camYaw || 0) - Math.atan2(dx, dz)).toFixed(2)}rad)`;
    }
  }
  function targetR() {
    const e = state.targetId === state.me?.id ? { ...state.me, kind: 'player' } : state.ents.get(state.targetId); setShown(tf, !!e); if (!e) { tSig = ''; return; }
    const d = e.kind === 'mob' ? pick(MOBS, e.mob) : e.kind === 'npc' ? pick(NPCS, e.npc) : null, duel = state.duel?.with.id === e.id, sig = [e.id, e.name, e.level, e.pvp, e.boss, duel].join(); if (sig !== tSig) {
      tSig = sig; const foe = e.kind === 'mob' ? (d?.behavior === 'escort' || e.escort ? 'friend' : d?.behavior) : e.kind === 'player' && (e.pvp || duel) ? 'hostile' : 'friend'; tf.title = e.kind === 'player' && e.id !== state.me.id ? T('Клик: какво можеш с този юнак') : ''; tf.className = `tf hud-solid ${e.kind === 'player' && e.id !== state.me.id ? 'pl ' : ''}${foe}${e.boss ? ' boss' : ''}${e.elite ? ' elite' : ''}`; setText(tName, cleanName(e) || d?.name || ''); setText(tSub, e.boss ? T('Страшилище') : e.elite ? T('Водач') : e.kind === 'npc' ? d?.title || '' : e.kind === 'player' ? pick(CLASSES, e.classId)?.name || '' : ''); setText(tLvl, e.level ?? ''); const diff = (e.level || 0) - state.me.level; setVar(tLvl, 'color', foe === 'friend' || !e.level ? '#ffe9a8' : diff >= 4 ? '#ff5a4a' : diff >= 2 ? '#ffa04a' : diff >= -2 ? '#ffe26b' : diff >= -5 ? '#8fe06a' : '#b8b0a0');
      fill(tMed, e.kind === 'player' ? portrait(e) : e.kind === 'npc' ? npcPortrait(d) : h('span', { class: 'mobico', style: { '--cc': d?.behavior === 'escort' ? '#3f7a3a' : /^#[0-9a-f]{3,8}$/i.test(d?.model?.color || '') ? d.model.color : '#8a6b3a' } }, ico(e.kind === 'grave' ? 'tomb' : d?.behavior === 'escort' ? 'person' : mobIcon(d)))); setVar(tRes.el, '--rc', e.kind === 'player' ? resOf(e.classId).color : '#3f7fd6');
    }
    setShown(tHp.el, e.maxHp > 0 && e.kind !== 'grave'); tHp.set(e.dead ? 0 : e.hp || 0, e.maxHp || 1); setShown(tRes.el, e.kind === 'player' && e.maxRes > 0); if (e.maxRes) tRes.set(e.res || 0, e.maxRes); tAur.tick(e.auras); tCast.set(e.cast && e.cast.end > now() ? e.cast : null);
  }
  function partyR() {
    const p = (state.party || []).filter((m) => m.id !== state.me?.id), s = p.map((m) => [m.id, m.name, m.level, m.online, m.leader].join()).join('|'); if (s !== ptSig) { ptSig = s; ptRows = p.map((m) => { const c = pick(CLASSES, m.classId), a = bar('hp', T('Живот')), b = bar('res', T('Запас')); setVar(b.el, '--rc', resOf(m.classId).color); const n = h('button', { class: 'pm hud-solid' + (m.online === false ? ' off' : ''), title: T('Десен бутон: още'), onclick: () => actions.setTarget(m.id) }, h('span', { class: 'medal sm', style: { '--cc': c?.color } }, ico(c?.icon || 'person')), h('span', { class: 'pb' }, h('span', { class: 'nm' }, m.name, m.leader ? ico('crown') : null, h('em', null, m.level)), a.el, b.el)); ctx.pmenu.attach(n, m.id); return { n, a, b, id: m.id }; }); fill(pt, ptRows.map((r) => r.n)); }
    for (const r of ptRows) { const m = p.find((x) => x.id === r.id); if (!m) continue; r.a.set(m.hp || 0, m.maxHp || 1); r.b.set(m.res || 0, m.maxRes || 1, ''); setClass(r.n, 'far', m.x != null && Math.hypot(m.x - state.pos.x, m.z - state.pos.z) > 100); }
  }
  function cellsR(m) {
    const t = now(), tgt = state.ents.get(state.targetId), dist = tgt ? Math.hypot(tgt.x - state.pos.x, tgt.z - state.pos.z) : null;
    for (let i = 0; i < 10; i++) {
      const c = cells[i], id = m.bar?.[i] ?? null; if (id !== c.id) { c.id = id; c.n._item = id?.startsWith('item:') ? id.slice(5) : null; fill(c.ic, barIcon(id)); setClass(c.n, 'full', !!id); c.until = 0; }
      if (!id) { setVar(c.cd, '--k', 0); setText(c.tm, ''); setText(c.q, ''); setClass(c.n, 'nores', false); setClass(c.n, 'far', false); setClass(c.n, 'locked', false); continue; }
      const isI = id.startsWith('item:'), a = isI ? null : pick(ABILITIES, id); let u = m.cooldowns?.[id] || 0; const gcd = !isI && a?.gcd !== false && (m.gcdUntil || 0) > Math.max(t, u); if (gcd) u = m.gcdUntil;
      if (u > t) { if (u !== c.until) { c.until = u; c.max = Math.max(1, gcd ? Math.max(GCD_MS, u - t) : u - t); } setVar(c.cd, '--k', Math.min(1, (u - t) / c.max).toFixed(2)); setText(c.tm, gcd || u - t < 150 ? '' : fmtTime(u - t)); } else { if (c.until) { c.until = 0; if (c.max > 2500) { c.n.classList.remove('ready'); void c.n.offsetWidth; c.n.classList.add('ready'); } } setVar(c.cd, '--k', 0); setText(c.tm, ''); }
      const n = isI ? countItem(m, id.slice(5)) : 0; setText(c.q, isI ? n : ''); setClass(c.n, 'locked', isI ? !n : a && a.level > m.level); setClass(c.n, 'nores', a && a.cost > (m.res ?? 0)); setClass(c.n, 'far', a && a.target === 'enemy' && dist != null && a.range > 0 && dist > a.range + 1);
    }
  }
  function deathR(m) { if (!!m.dead === dead) return; dead = !!m.dead; setShown(death, dead); near(state.near); if (dead) { const b = btn(T('Събуди се'), () => net.send({ t: 'respawn' }), 'gold big', 'sun'); fill(death, h('div', { class: 'dbox' }, h('span', { class: 'deco' }), h('h2', null, T('Падна в битка')), h('p', null, T('Тангра още не те вика. Вещите ти чакат в гроба, където падна.')), h('p', { class: 'dim' }, T('Ще се събудиш в най-близкото селище.')), b)); setTimeout(() => b.focus(), 600); ctx.closeAll(); } }
  // ---------- дъх под вода ----------
  function airR(m) { const v = m.breath, on = v != null && v < 0.999 && !m.dead; setShown(air, on); if (!on) return; breath.set(v, 1, v <= 0.005 ? T('Давиш се! Изплувай!') : T('Дъх {n} сек', { n: Math.ceil(v * 40) })); setClass(air, 'low', v < 0.3); }
  // ---------- пътник за превеждане ----------
  function escortR(m) {
    for (const a of m.quests?.active || []) if (!a.ready && pick(QUESTS, a.id)?.objectives.some((o, i) => o.kind === 'escort' && !(a.progress?.[i] > 0))) { const e = escortOf(state, a.id), d = e ? Math.hypot(e.x - state.pos.x, e.z - state.pos.z) : 0, v = !e ? 'none' : d > 40 ? 'far' : `${Math.max(1, Math.round(e.hp / Math.max(1, e.maxHp) * 20) * 5)}`; if (esc.get(a.id) !== v) { if (v === 'far') toast(T('Изоставаш от пътника. Върни се назад!'), 'error'); esc.set(a.id, v); D.add('quests'); } }
  }
  const escText = (id) => { const v = esc.get(id); return v === 'far' ? [T('Върни се при пътника!'), 'bad'] : v && v !== 'none' ? [T('Пази пътника! Живот {n}%', { n: v }), +v < 40 ? 'bad' : 'good'] : [T('Говори с поръчителя, за да тръгнете.'), '']; };
  function tick() {
    const m = state.me; if (!m) return; airR(m); escortR(m); const all = D.has('all'), has = (...k) => all || k.some((x) => D.has(x));
    hp.set(m.hp, m.maxHp); res.set(m.res || 0, m.maxRes || 1); sta.set(m.stamina ?? 100, m.maxStamina || 100, ''); setClass(low, 'on', !m.dead && m.hp / m.maxHp < 0.3); setClass(pf, 'combat', m.combat);
    if (has('level', 'look', 'classId', 'xp', 'xpNext', 'name')) { const s = m.name + m.classId + m.race; if (s !== look) { look = s; setText(pName, m.name); fill(pMed, portrait(m)); setVar(res.el, '--rc', resOf(m.classId).color); } setText(pLvl, m.level); const nx = m.xpNext || xpForLevel(m.level); setVar(xpF, '--v', Math.min(1, (m.xp || 0) / nx).toFixed(4)); setText(xpT, T('Опит {xp} / {nx}', { xp: Math.floor(m.xp || 0), nx })); }
    if (has('foods')) foodsR(m); if (has('quests', 'dungeon')) trackR(m);
    if (has('combat', 'rested', 'pvp', 'mounted')) fill(flag, m.combat ? ico('swords', '#ff6a55') : m.rested ? ico('campfire', '#ffb35a') : null, m.pvp ? ico('skull', '#ff8a7a') : null, m.mounted ? ico('horse', '#e8c872') : null);
    if (has('inventory')) near(state.near); if (has('talentPoints')) { const b = micro.querySelector('[data-w=talents]'); setClass(b, 'glow', m.talentPoints > 0); }
    const dg = dungeonAt(state.pos.x, state.pos.z)?.d; if (dg && region !== dg.id) { region = dg.id; const en = LANG === 'en'; setText(reg, en ? dg.en : dg.name); announce(en ? dg.en : dg.name, en ? dg.loreEn : dg.lore, 'reg'); }
    if (!dg && m.region !== region) { region = m.region; const r = pick(REGIONS, region); setText(reg, r?.name || T('Незнайна земя')); if (r && !all) announce(r.name, T('{sub} · нива {level}–{level2}', { sub: r.sub, level: r.level[0], level2: r.level[1] }), 'reg'); }
    D.clear(); deathR(m); cellsR(m); targetR(); partyR(); pAur.tick(m.auras); cast.set(m.ride && state.ride?.end > now() ? { ability: 'ride', to: state.ride.to, start: state.ride.start, end: state.ride.end } : m.cast && m.cast.end > now() ? m.cast : null); mini.tick();
    const t = performance.now(); arrowsR(t); if (t > t2) {
      t2 = t + 1000; const n = now(), night = isNight(n), f = dayFraction(n) * 24; if (night !== clkN) { clkN = night; fill(clkI, ico(night ? 'moon' : 'sun', night ? '#bcd3ff' : '#ffd23e')); } setText(clkT, `${String(Math.floor(f)).padStart(2, '0')}:${f % 1 < 0.5 ? '00' : '30'}`); const fps = store.get('fps', false); setShown(net_, fps); if (fps) setText(net_, T('{fps} кадъра · {ping} мс', { fps: state.fps ?? '–', ping: state.ping || 0 }));
      for (const s of foods.querySelectorAll('[data-u]')) { const l = +s.dataset.u - n; if (l <= 0) { D.add('foods'); break; } setText(s, fmtTime(l)); } explore(); for (const b of micro.children) setClass(b, 'on', ctx.isOpen(b.dataset.w));
    }
  }
  return { el, tick, dirty, toast, announce, chat, dirtyTrack() { trSig = ''; D.add('quests'); t2 = 0; } };
}
