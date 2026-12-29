import { QUESTS, NPCS, CLASSES, TALENTS, ABILITIES, RACES } from '../../../shared/data/index.js';
import { h, ico, fill, btn, store, svgEl } from '../dom.js';
import { slotEl, barIcon, barCard, wireBar } from '../slots.js';
import { coins, itemCard, abilityCard } from '../tips.js';
import { talentCard, talentLines } from '../talent.js';
import { mine, cooldownOf, giver, knows, abilitiesOf } from '../ability.js';
import { objective, item, pick, npcCity, num, resOf } from '../names.js';
import { itemSlot, nameEl, passives } from '../gear.js';
import { HORO_BLESSING, DEFENSE_CAP, TALENT_GATE, isShield } from '../../../shared/formulas.js';
import { landOfQuest, questOrder, sourceOf } from '../../../shared/lands.js';
import { MAX_LEVEL } from '../../../shared/scale.js';
import { T } from '../../i18n/index.js';
import { keyName } from '../../core/keys.js';
import { spellIcon } from '../spellart.js';
import { isTracked } from '../focus.js';
import { whereText } from '../../core/questhelp.js';
import { needsOf } from '../../core/questneeds.js';

const rewardEl = (me, r) => { const n = h('span', { class: 'ok rew' }, itemSlot(r.item, { cls: 'sm', me }), nameEl(r.item, 'small'), r.qty > 1 ? h('b', null, '×' + r.qty) : null); n._item = r.item; return n; };
/** Избор „едно от две“: pick = { sel, set }; без pick само показва какво предстои. */
export const choices = (ctx, q, pick) => { const me = ctx.state.me, l = q.rewards?.choice?.[me?.classId]; if (!l) return null; return h('div', { class: 'choice' }, h('h5', null, T('Избери едно')), h('div', { class: 'two' }, l.map((id, i) => ctx.tips.attach(h('button', { class: 'ch' + (pick?.sel === i ? ' on' : ''), type: 'button', disabled: !pick, onclick: () => pick?.set(i) }, itemSlot(id, { me }), nameEl(id, 'b')), () => itemCard(id, { me }))))); };
export const rewards = (ctx, q, sel) => h('div', { class: 'rewards' }, h('h5', null, T('Награда')), h('p', { class: 'row' }, q.rewards?.xp ? h('span', { class: 'xpv' }, T('{xp} опит', { xp: q.rewards.xp })) : null, q.rewards?.gold ? coins(q.rewards.gold) : null), h('div', { class: 'cost' }, (q.rewards?.items || []).map((r) => ctx.tips.attach(rewardEl(ctx.state.me, r), () => itemCard(r.item, { me: ctx.state.me, qty: r.qty })))), sel === false ? null : choices(ctx, q));
const hint = (o, id) => { const w = whereText(o, id); return w ? h('small', { class: 'where' }, w) : null; };
/** Целите на поръката; преди всяка стои дарът за олтара, а след нея „само нощем“, ако ги иска. */
const needRow = (w, id) => h('li', { class: 'need' + (w.done ? ' done' : w.night ? ' now' : '') }, ico(w.done ? 'check' : w.icon), h('span', null, w.text, w.where && !w.done ? hint(w.where, id) : null), w.n ? h('b', null, `${w.k}/${w.n}`) : null);
export const objectives = (q, st) => h('ul', { class: 'objs' }, (q.objectives || []).flatMap((o, i) => { const t = objective(o), n = Math.min(t.n, st?.progress?.[i] || 0), done = n >= t.n, needs = needsOf(o, n); return [...needs.filter((w) => w.n).map((w) => needRow(w, q.id)), h('li', { class: done ? 'done' : '' }, ico(done ? 'check' : t.icon), h('span', null, t.text, done ? null : hint(o, q.id)), t.n > 1 ? h('b', null, `${n}/${t.n}`) : null), ...needs.filter((w) => !w.n).map((w) => needRow(w, q.id))]; }));
export { isTracked };

export const quests = {
  id: 'quests', title: T('Поръки'), icon: 'quest', cls: 'w-quest',
  build(ctx) {
    const { state, net } = ctx; let sel = null; const list = h('div', { class: 'scroll rows' }), det = h('div', { class: 'detail parch' });
    function render() {
      const act = [...(state.me?.quests?.active || [])].sort((a, b) => questOrder[a.id] - questOrder[b.id]), done = state.me?.quests?.done || []; if (!act.some((a) => a.id === sel) && !done.includes(sel)) sel = act[0]?.id ?? null;
      const row = (id, a) => { const q = pick(QUESTS, id); return q && h('button', { class: 'rowb' + (id === sel ? ' on' : '') + (a ? '' : ' off'), onclick: () => { sel = id; render(); } }, a ? h('i', { class: 'mark' + (a.ready ? ' rd' : '') }, a.ready ? '?' : '!') : ico('check', null, 'okmark'), h('span', { class: 'nm' }, q.name), h('em', null, q.level)); };
      fill(list, h('h4', { class: 'grp' }, T('Текущи · {n}', { n: act.length })), act.length ? act.map((a) => row(a.id, a)) : h('p', { class: 'empty' }, T('Нямаш поръки. Потърси хора със знак „!“ над главата.')), done.length ? [h('h4', { class: 'grp' }, T('Изпълнени · {n}', { n: done.length })), [...done].reverse().map((id) => row(id))] : null);
      const q = pick(QUESTS, sel), a = act.find((x) => x.id === sel); if (!q) { fill(det, h('p', { class: 'empty' }, T('Тук ще се пише твоята сага.'))); return; } const c = npcCity(q.turnIn);
      fill(det, h('h4', { class: 'big' }, q.name), h('p', { class: 'lore' }, a ? q.text : q.done), h('small', { class: 'dim' }, [landOfQuest(q)?.name, sourceOf(sel) ? T('По изворите: {text}', { text: sourceOf(sel) }) : T('Измислена случка')].filter(Boolean).join(' · ')), a ? objectives(q, a) : null, a ? h('p', { class: a.ready ? 'good' : 'dim' }, `${a.ready ? T('Готово! Върни се при') : T('Предай на')} ${pick(NPCS, q.turnIn)?.name || ''}${c ? `, ${c.name}` : ''}.`) : null, a ? rewards(ctx, q) : null,
        a ? h('div', { class: 'acts' }, btn(isTracked(sel) ? T('Скрий от екрана') : T('Следи на екрана'), () => { const u = store.get('untrack', []); store.set('untrack', u.includes(sel) ? u.filter((x) => x !== sel) : [...u, sel]); ctx.hudDirty(); render(); }, 'small', 'eye'), btn(T('Покажи на картата'), () => ctx.open('map', { quest: sel }), 'small gold', 'map'), btn(T('Откажи се'), () => ctx.confirm(T('Да се откажеш от „{name}“?', { name: q.name }), () => net.send({ t: 'quest', op: 'abandon', id: q.id }), T('Откажи се')), 'small red')) : null);
    }
    return { el: h('div', { class: 'split' }, list, det), open(o) { if (o?.id) sel = o.id; render(); }, refresh(k) { if (k.has('quests') || k.has('needs') || k.has('equipment') || k.has('level')) render(); } };
  },
};

/** Едно място в дървото: реда и колоната ги казват данните, тук са само точките по ширината (в %). */
const COLS = { 1: [50], 2: [29, 71], 3: [20, 50, 80] }, TIERS = 5;
export const talents = {
  id: 'talents', title: T('Таланти'), icon: 'star', cls: 'w-tal',
  build(ctx) {
    const { state, net, tips } = ctx, free = h('b', { class: 'pts' }), word = h('span'), reset = btn(T('Забрави всички'), () => ctx.confirm(T('Да забравиш всички таланти? Точките ти се връщат.'), () => { plan = []; net.send({ t: 'resetTalents' }); render(); }, T('Забрави')), 'small red');
    let plan = []; // избраното, но още непотвърдено: по един запис на точка, в реда на избиране
    const confirm = btn(T('Потвърди'), () => { if (!plan.length) return; net.send({ t: 'talent', ids: plan }); plan = []; ctx.sfx('talent'); render(); }, 'gold', 'check'), undo = btn(T('Изчисти избора'), () => { plan = []; render(); }, 'small');
    const body = h('div', { class: 'tals scroll' }), el = h('div', { class: 'col' }, h('div', { class: 'talhead' }, h('p', null, free, word), h('div', { class: 'talacts' }, undo, confirm, reset)), body);
    let made = null, all = [], nodes = new Map(), trees = [], was = null;
    const has = (t) => state.me.talents?.[t.id] || 0, planned = (t) => plan.reduce((n, id) => n + (id === t.id), 0), left = () => (state.me.talentPoints || 0) - plan.length;
    const rk = (t) => has(t) + planned(t), spentIn = (b) => all.reduce((n, t) => n + (t.branch === b ? rk(t) : 0), 0);
    /** Защо талантът не може да се вземе сега; празно, ако може. */
    function why(t) {
      const m = state.me, need = TALENT_GATE * t.tier - spentIn(t.branch);
      return rk(t) >= t.maxRank ? T('Вдигнат докрай') : need > 0 ? T('Още {n} {n:точка|точки} в този клон', { n: need }) : (t.level || 1) > m.level ? T('Нужно е ниво {level}', { level: t.level }) : left() < 1 ? T('Нямаш свободни точки') : '';
    }
    const learn = (t) => { if (why(t)) return ctx.sfx('error'); plan.push(t.id); ctx.sfx('click'); render(); };
    /** Маха една избрана точка; каквото вече не е позволено без нея, също пада. */
    const unlearn = (t) => { const i = plan.lastIndexOf(t.id); if (i < 0) return; const old = plan; old.splice(i, 1); replan(old); ctx.sfx('click'); render(); };
    function replan(ids) { plan = []; for (const id of ids) { const t = TALENTS[id]; if (t && t.classId === state.me.classId && !why(t)) plan.push(id); } }
    const card = (t) => { const w = why(t), r = rk(t); return talentCard(t, r, state.me, w ? h('p', { class: r >= t.maxRank ? 'good' : 'bad' }, w) : state.isTouch ? btn(T('Вдигни'), () => learn(t), 'gold', 'star') : h('p', { class: 'good' }, T('Щракни, за да го избереш')), planned(t) ? state.isTouch ? btn(T('Махни'), () => unlearn(t), 'small') : h('p', { class: 'dim' }, T('Десен бутон: маха избраната точка')) : null); };
    function icon(t) {
      const a = t.grants && pick(ABILITIES, t.grants), rank = h('b', { class: 'rk' }), n = h('button', { type: 'button', class: 'tal' + (a ? ' spell' : '') }, h('span', { class: 'slot full' }, a ? spellIcon(a) : ico(t.icon)), rank);
      n._ownTap = true; tips.attach(n, () => card(t)); nodes.set(t.id, { t, n, rank });
      n.addEventListener('click', (e) => { if (e.pointerType === 'touch' || state.isTouch) return tips.show(n, card(t), true); learn(t); }); n.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!state.isTouch) unlearn(t); }); return n;
    }
    /** Дървото се строи веднъж за клас; после само се преоцветява, за да не мига под мишката. */
    function make(cls) {
      made = cls.id; all = Object.values(TALENTS).filter((t) => t.classId === cls.id); nodes = new Map(); trees = [];
      fill(body, [0, 1, 2].map((b) => {
        const B = cls.branches?.[b] || {}, own = all.filter((t) => t.branch === b), at = {}, sum = h('b'), tiers = [], links = [];
        for (let i = 0; i < TIERS; i++) { const row = own.filter((t) => t.tier === i); row.forEach((t, k) => { at[t.id] = [(COLS[row.length] || COLS[3])[k], (i + 0.5) * 100 / TIERS]; }); const gate = i ? h('span', { class: 'gate' }) : null; tiers.push({ i, gate, el: h('div', { class: 'tier' }, gate, row.map((t) => { const n = icon(t); n.style.left = at[t.id][0] + '%'; return n; })) }); }
        // от таланта с умение към първия по-долу, който го продължава
        for (const t of own.filter((k) => k.grants)) { const uses = (k) => [...(k.mods || []).flatMap((m) => m.abilities), ...(k.proc?.abilities || []), k.proc?.reset].includes(t.grants), q = own.find((k) => k.tier > t.tier && uses(k)); if (!q) continue; const [x, y] = at[t.id], [X, Y] = at[q.id], el = svgEl(`<svg class="tlink" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M${+x} ${+y}C${+x} ${(+y + +Y) / 2} ${+X} ${(+y + +Y) / 2} ${+X} ${+Y}"/></svg>`); links.push({ el, from: t }); }
        trees.push({ b, sum, tiers, links });
        return h('section', { class: 'branch', style: { '--cc': cls.color } }, h('header', null, ico(B.icon || 'star'), h('div', null, h('h4', null, B.name || ''), h('small', null, B.desc || '')), sum), h('div', { class: 'tree' }, links.map((l) => l.el), tiers.map((t) => t.el)));
      }));
    }
    function render() {
      const m = state.me, cls = m && pick(CLASSES, m.classId); if (!cls) return; if (made !== m.classId) { made = was = null; plan = []; make(cls); } if (plan.length > (m.talentPoints || 0)) replan(plan); const pts = left();
      free.textContent = pts; free.hidden = !pts; word.textContent = pts ? T('{n:свободна точка|свободни точки}', { n: pts }) : m.level < MAX_LEVEL ? T('Следващата точка идва на ниво {n}', { n: m.level + 1 }) : T('Нямаш свободни точки'); if (plan.length) word.textContent += ' · ' + T('избрани: {n}', { n: plan.length }); confirm.hidden = undo.hidden = !plan.length; reset.hidden = !all.some(has);
      for (const { t, n, rank } of nodes.values()) {
        const r = rk(t), can = !why(t), max = r >= t.maxRank; for (const [k, on] of [['has', r], ['plan', planned(t)], ['max', max], ['can', can], ['lock', spentIn(t.branch) < TALENT_GATE * t.tier]]) n.classList.toggle(k, !!on);
        rank.textContent = `${r}/${t.maxRank}`; n.setAttribute('aria-label', `${T('{name}, {n} от {maxRank}', { name: t.name, n: r, maxRank: t.maxRank })}. ${talentLines(t, Math.max(1, r)).join('. ')}`);
        if (was && has(t) > (was[t.id] || 0)) n.querySelector('.slot').animate?.([{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: 'scale(1.18)', filter: 'brightness(1.8)', offset: 0.3 }, { transform: 'scale(1)', filter: 'brightness(1)' }], 500);
        if (was && (tips.owner === n || !state.isTouch && n.matches(':hover'))) tips.show(n, card(t), state.isTouch);
      }
      for (const { b, sum, tiers, links } of trees) {
        const s = spentIn(b), next = tiers.find((t) => s < TALENT_GATE * t.i); sum.textContent = s; sum.classList.toggle('on', !!s);
        for (const t of tiers) if (t.gate) { const on = t === next; t.gate.hidden = !on; if (on) t.gate.textContent = T('още {n} {n:точка|точки}', { n: TALENT_GATE * t.i - s }); }
        for (const l of links) l.el.classList.toggle('on', !!rk(l.from));
      }
      was = { ...m.talents };
    }
    return { el, close() { plan = []; }, open() { was = null; render(); }, refresh(k) { if (k.has('talents') || k.has('talentPoints') || k.has('level')) render(); } };
  },
};

export const spells = {
  id: 'spells', title: T('Умения'), icon: 'book', cls: 'w-spell',
  build(ctx) {
    const { state, tips, dnd } = ctx, list = h('div', { class: 'scroll spells' }), strip = h('div', { class: 'strip' }), tabs = h('div', { class: 'seg', role: 'group', 'aria-label': T('Умения') }), pass = h('div', { class: 'scroll passives' }); let picking = null, tab = 'act';
    /** Пасивните: истинските проценти на героя и от какво се събират. */
    function passive() {
      const m = state.me, c = pick(CLASSES, m.classId) || {}, r = pick(RACES, m.race) || {}, P = passives(m), pc = (v) => num(v * 100) + '%', shield = isShield(item(m.equipment?.offhand?.item)), horo = (m.auras || []).some((a) => a.aura === HORO_BLESSING); if (!P) return fill(pass);
      const WHY = { warrior: T('Багатурът е учен да стои пред дружината: и блокира, и отбива, а щитът вдига блока най-много.'), berserker: T('Кукерът отбива с тежкото оръжие, а дебелият кожух понякога поема удара.'), mage: T('Вълхвът почти не отбива. Скрежът по дрехата му дава малко блок.'), ranger: T('Стрелецът не блокира. Отбива с лъка и бързите крака.'), priest: T('Колобърът поема част от ударите със спокойствие и вяра, но рядко отбива.'), rogue: T('Съгледвачът не блокира. Острието му отбива най-често от всички.') };
      const part = (t, v) => Math.abs(v) < 0.0005 ? null : h('p', { class: 'row' }, h('span', null, t), h('b', null, (v > 0 ? '+' : '−') + pc(Math.abs(v))));
      const one = (k, ic, t, text) => { const x = P[k]; return h('div', { class: 'passive' }, h('span', { class: 'slot big full' }, ico(ic)), h('div', { class: 'pb' }, h('div', { class: 'row' }, h('b', null, t), h('strong', { 'data-k': k }, pc(x.total))), h('p', null, text), h('div', { class: 'parts' }, part(T('{name}, ниво {level}', { name: c.name || '', level: m.level }), x.innate), part(T('Род: {name}', { name: r.name || '' }), x.race), part(k === 'block' && shield ? T('Щит и снаряжение') : T('Снаряжение'), x.gear), part(T('Таланти'), x.talents), part(horo ? T('Сила от хорото') : T('Друго'), x.blessing), x.total < 0.0005 ? h('p', { class: 'dim' }, T('Засега нямаш нищо, което да ти го дава.')) : null))); };
      fill(pass, h('p', { class: 'dim' }, T('Стават сами, няма какво да натискаш. Важат само за физически удари, когато си с лице към врага. Таванът е {n}%.', { n: DEFENSE_CAP * 100 })),
        one('block', 'shield', T('Блокиране'), shield ? T('Шанс да поемеш удара с щита: минават само 30% от щетите.') : T('Шанс да поемеш удара: минават половината щети, а с щит само 30%.')),
        one('parry', 'swords', T('Отбиване'), T('Шанс да отбиеш удара с оръжието, без никаква щета.')), h('p', { class: 'whyc' }, ico(c.icon), h('span', null, WHY[m.classId] || c.desc || '')),
        r.trait ? h('div', { class: 'passive' }, h('span', { class: 'slot big full' }, ico(r.icon)), h('div', { class: 'pb' }, h('div', { class: 'row' }, h('b', null, r.trait.name), h('em', null, T('дар на рода: {name}', { name: r.name }))), h('p', null, r.trait.desc))) : null);
    }
    function render() {
      const m = state.me; if (!m) return; const bar = m.bar || [], P = tab === 'pass';
      fill(tabs, [['act', T('Умения')], ['pass', T('Пасивни')]].map(([k, t]) => h('button', { type: 'button', class: k === tab ? 'on' : '', 'aria-pressed': String(k === tab), onclick: () => { tab = k; picking = null; render(); } }, t))); list.hidden = strip.hidden = P; pass.hidden = !P; if (P) return passive();
      fill(list, abilitiesOf(m).map((id) => {
        const a = mine(id, m); if (!a) return null; const known = knows(m, a), from = giver(id), cd = cooldownOf(a, m), on = bar.indexOf(id), ic = h('span', { class: 'slot big' + (known ? ' full' : '') }, spellIcon(a)); tips.attach(ic, () => abilityCard(id, { me: m }));
        if (known) dnd.source(ic, () => { tips.hide(); return { kind: 'ability', id, ghost: h('span', { class: 'slot full' }, barIcon(id)) }; });
        return h('div', { class: 'spell' + (known ? '' : ' off') + (picking === id ? ' pick' : '') }, ic, h('div', { class: 'pb' }, h('div', { class: 'row' }, h('b', null, a.name), h('em', null, known ? (on >= 0 ? (keyName('bar' + on) ? T('клавиш {on}', { on: keyName('bar' + on) }) : T('в лентата')) : T('извън лентата')) : from ? '' : T('ниво {level}', { level: a.level }))), !known && from ? h('small', { class: 'from' }, T('Дава се от талант „{name}“', { name: from.name })) : null, h('small', null, a.desc), h('small', { class: 'dim' }, [a.cost ? `${a.cost} ${resOf(m.classId).name.toLowerCase()}` : T('без разход'), a.castTime ? num(a.castTime) + T(' сек изричане') : T('мигновено'), cd ? num(cd) + T(' сек презареждане') : ''].filter(Boolean).join(' · '))), known ? h('button', { class: 'ib', 'aria-label': T('Сложи в лентата'), onclick: () => { picking = picking === id ? null : id; render(); } }, ico(picking === id ? 'check' : 'plus')) : ico('lock', null, 'faint'));
      }));
      const cell = (i) => { const n = slotEl(null, { empty: T('Клетка {n}', { n: i + 1 }) }); if (bar[i]) { n.classList.add('full'); n.append(barIcon(bar[i])); } n.append(h('kbd', { 'data-key': 'bar' + i }, keyName('bar' + i))); n._ownTap = true; tips.attach(n, () => barCard(state.me.bar?.[i], state.me)); wireBar(ctx, n, i); n.addEventListener('click', () => { if (!picking) return; const b = ctx.bar(); b[i] = picking; picking = null; ctx.setBar(b); }); return n; };
      fill(strip, h('p', null, picking ? T('Избери клетка за умението') : T('Влачи умения тук или в долната лента')), h('div', { class: 'cells' + (picking ? ' glow' : '') }, [0, 10].map((row) => h('div', null, Array.from({ length: 10 }, (_, k) => cell(row + k))))));
    }
    return { el: h('div', { class: 'col' }, tabs, list, strip, pass), open() { picking = null; render(); }, refresh(k) { if (k.has('bar') || k.has('level') || k.has('talents') || tab === 'pass' && ['stats', 'equipment', 'talents', 'auras'].some((x) => k.has(x))) render(); } };
  },
};
