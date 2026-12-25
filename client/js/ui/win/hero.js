import { QUESTS, NPCS, CLASSES, TALENTS, ABILITIES, RACES } from '../../../shared/data/index.js';
import { h, ico, fill, btn, store } from '../dom.js';
import { slotEl, itemIcon, barIcon, barCard, wireBar } from '../slots.js';
import { coins, itemCard, abilityCard } from '../tips.js';
import { objective, item, pick, npcCity, num, resOf, statText } from '../names.js';
import { T } from '../../i18n/index.js';

export const rewards = (ctx, q) => h('div', { class: 'rewards' }, h('h5', null, T('Награда')), h('p', { class: 'row' }, q.rewards?.xp ? h('span', { class: 'xpv' }, T('{xp} опит', { xp: q.rewards.xp })) : null, q.rewards?.gold ? coins(q.rewards.gold) : null), h('div', { class: 'cost' }, (q.rewards?.items || []).map((r) => ctx.tips.attach(h('span', { class: 'ok' }, itemIcon(r.item), h('b', null, r.qty > 1 ? '×' + r.qty : ''), h('small', null, item(r.item).name)), () => itemCard(r.item, { me: ctx.state.me, qty: r.qty })))));
export const objectives = (q, st) => h('ul', { class: 'objs' }, (q.objectives || []).map((o, i) => { const t = objective(o), n = Math.min(t.n, st?.progress?.[i] || 0), done = n >= t.n; return h('li', { class: done ? 'done' : '' }, ico(done ? 'check' : t.icon), h('span', null, t.text), t.n > 1 ? h('b', null, `${n}/${t.n}`) : null); }));
export const isTracked = (id) => !store.get('untrack', []).includes(id);

export const quests = {
  id: 'quests', title: T('Поръки'), icon: 'quest', cls: 'w-quest',
  build(ctx) {
    const { state, net } = ctx; let sel = null; const list = h('div', { class: 'scroll rows' }), det = h('div', { class: 'detail parch' });
    function render() {
      const act = state.me?.quests?.active || [], done = state.me?.quests?.done || []; if (!act.some((a) => a.id === sel) && !done.includes(sel)) sel = act[0]?.id ?? null;
      const row = (id, a) => { const q = pick(QUESTS, id); return q && h('button', { class: 'rowb' + (id === sel ? ' on' : '') + (a ? '' : ' off'), onclick: () => { sel = id; render(); } }, a ? h('i', { class: 'mark' + (a.ready ? ' rd' : '') }, a.ready ? '?' : '!') : ico('check', null, 'okmark'), h('span', { class: 'nm' }, q.name), h('em', null, q.level)); };
      fill(list, h('h4', { class: 'grp' }, T('Текущи · {n}', { n: act.length })), act.length ? act.map((a) => row(a.id, a)) : h('p', { class: 'empty' }, T('Нямаш поръки. Потърси хора със знак „!“ над главата.')), done.length ? [h('h4', { class: 'grp' }, T('Изпълнени · {n}', { n: done.length })), [...done].reverse().map((id) => row(id))] : null);
      const q = pick(QUESTS, sel), a = act.find((x) => x.id === sel); if (!q) { fill(det, h('p', { class: 'empty' }, T('Тук ще се пише твоята сага.'))); return; } const c = npcCity(q.turnIn);
      fill(det, h('h4', { class: 'big' }, q.name), h('p', { class: 'lore' }, a ? q.text : q.done), a ? objectives(q, a) : null, a ? h('p', { class: a.ready ? 'good' : 'dim' }, `${a.ready ? T('Готово! Върни се при') : T('Предай на')} ${pick(NPCS, q.turnIn)?.name || ''}${c ? `, ${c.name}` : ''}.`) : null, a ? rewards(ctx, q) : null,
        a ? h('div', { class: 'acts' }, btn(isTracked(sel) ? T('Скрий от екрана') : T('Следи на екрана'), () => { const u = store.get('untrack', []); store.set('untrack', u.includes(sel) ? u.filter((x) => x !== sel) : [...u, sel]); ctx.hudDirty(); render(); }, 'small', 'eye'), btn(T('Покажи на картата'), () => ctx.open('map', { quest: sel }), 'small gold', 'map'), btn(T('Откажи се'), () => ctx.confirm(T('Да се откажеш от „{name}“?', { name: q.name }), () => net.send({ t: 'quest', op: 'abandon', id: q.id }), T('Откажи се')), 'small red')) : null);
    }
    return { el: h('div', { class: 'split' }, list, det), open(o) { if (o?.id) sel = o.id; render(); }, refresh(k) { if (k.has('quests')) render(); } };
  },
};

const perOf = (t, r) => Object.entries(t.perRank || {}).map(([k, v]) => statText(k, v * r)).join(', ');
export const talents = {
  id: 'talents', title: T('Таланти'), icon: 'star', cls: 'w-tal',
  build(ctx) {
    const { state, net } = ctx, el = h('div', { class: 'col' }), head = h('div', { class: 'talhead' }), sum = h('p', { class: 'talsum' }), body = h('div', { class: 'tals scroll' }), info = h('div', { class: 'talinfo' }); el.append(head, sum, body, info);
    let sel = null, hov = null, was = null, flash = 0; // sel: избраният, hov: посоченият; панелът долу винаги казва какво прави
    const of = () => Object.values(TALENTS).filter((t) => t.classId === state.me.classId), rk = (t) => state.me.talents?.[t.id] || 0;
    function why(t) {
      const m = state.me, sp = of().filter((q) => q.branch === t.branch).reduce((n, q) => n + rk(q), 0);
      return rk(t) >= t.maxRank ? T('Вдигнат докрай') : sp < 3 * t.tier ? T('Нужни са {tier} точки в този клон', { tier: 3 * t.tier }) : (t.level || 1) > m.level ? T('Нужно е ниво {level}', { level: t.level }) : !m.talentPoints ? T('Нямаш свободни точки') : '';
    }
    const learn = (t) => { if (why(t)) return ctx.sfx('error'); net.send({ t: 'talent', id: t.id }); ctx.sfx('talent'); };
    function panel() {
      const t = TALENTS[hov || sel]; info.classList.toggle('up', !!t && t.id === sel && performance.now() < flash);
      if (!t) return fill(info, h('p', { class: 'dim' }, T('Посочи талант, за да видиш какво прави. Кликни го, за да го избереш, и натисни „Вдигни“.')));
      const r = rk(t), w = why(t);
      fill(info, h('span', { class: 'slot big full' }, ico(t.icon)), h('div', { class: 'ti' }, h('h4', null, t.name, h('small', null, T('Степен {rank} от {maxRank}', { rank: r, maxRank: t.maxRank }))), h('p', null, t.desc)),
        h('div', { class: 'tn' }, h('p', null, h('small', null, T('Сега')), h('b', { class: r ? 'good' : 'dim' }, r ? perOf(t, r) : T('нищо'))), r < t.maxRank ? h('p', null, h('small', null, T('След вдигане')), h('b', { class: 'warn' }, perOf(t, r + 1))) : null),
        h('div', { class: 'ta' }, w ? h('small', { class: r >= t.maxRank ? 'good' : 'bad' }, w) : btn(T('Вдигни'), () => { sel = t.id; learn(t); }, 'gold', 'star')));
    }
    function render() {
      const m = state.me; if (!m) return; const cls = pick(CLASSES, m.classId) || {}, all = of(), spent = [0, 1, 2].map((b) => all.filter((t) => t.branch === b).reduce((n, t) => n + rk(t), 0)), pts = m.talentPoints || 0;
      if (was) { const up = all.find((t) => rk(t) > (was[t.id] || 0)); if (up) { sel = up.id; flash = performance.now() + 900; setTimeout(panel, 950); ctx.toast(T('{name} {rank}/{max}: {effect}', { name: up.name, rank: rk(up), max: up.maxRank, effect: perOf(up, rk(up)) }), 'info'); } } was = { ...m.talents };
      if (sel && !all.some((t) => t.id === sel)) sel = null;
      const total = {}; for (const t of all) for (const [k, v] of Object.entries(t.perRank || {})) if (rk(t)) total[k] = (total[k] || 0) + v * rk(t);
      fill(head, h('p', null, pts ? h('b', { class: 'good' }, T('Свободни точки: {pts}', { pts })) : m.level < 2 ? T('Първата точка идва на ниво 2.') : T('Нямаш свободни точки. Следващата идва с ново ниво.')), spent.some(Boolean) ? btn(T('Забрави всички'), () => ctx.confirm(T('Да забравиш всички таланти? Точките ти се връщат.'), () => net.send({ t: 'resetTalents' }), T('Забрави')), 'small red') : null);
      fill(sum, Object.keys(total).length ? [T('Всичко от таланти: '), h('b', { class: 'good' }, Object.entries(total).map(([k, v]) => statText(k, v)).join(', '))] : null); sum.hidden = !Object.keys(total).length;
      fill(body, [0, 1, 2].map((b) => { const B = cls.branches?.[b] || {}; return h('section', { class: 'branch', style: { '--cc': cls.color } }, h('header', null, ico(B.icon || 'star'), h('h4', null, B.name || ''), h('small', null, B.desc || ''), h('b', null, spent[b])),
        h('div', { class: 'tree' }, [0, 1, 2, 3].map((tier) => { const open = spent[b] >= 3 * tier; return h('div', { class: 'tier' + (open ? ' open' : '') }, all.filter((t) => t.branch === b && t.tier === tier).map((t) => {
          const r = rk(t), can = !why(t), n = h('button', { class: 'tal' + (r ? ' has' : '') + (r >= t.maxRank ? ' max' : '') + (can ? ' can' : '') + (open ? '' : ' lock') + (sel === t.id ? ' sel' : ''), 'aria-label': `${T('{name}, {n} от {maxRank}', { name: t.name, n: r, maxRank: t.maxRank })}. ${perOf(t, r || 1)}` },
            h('span', { class: 'slot full' }, ico(t.icon), h('b', { class: 'rk' }, `${r}/${t.maxRank}`)), h('span', { class: 'nm' }, t.name), h('small', { class: 'ef' }, perOf(t, r || 1)));
          n.addEventListener('pointerenter', () => { hov = t.id; panel(); }); n.addEventListener('pointerleave', () => { hov = null; panel(); }); n.addEventListener('focus', () => { hov = null; });
          n.addEventListener('click', () => { if (sel === t.id && can) return learn(t); sel = t.id; for (const q of body.querySelectorAll('.tal.sel')) q.classList.remove('sel'); n.classList.add('sel'); panel(); }); return n; })); }))); }));
      panel();
    }
    return { el, open() { sel = hov = was = null; render(); }, refresh(k) { if (k.has('talents') || k.has('talentPoints') || k.has('level')) render(); } };
  },
};

export const spells = {
  id: 'spells', title: T('Умения'), icon: 'book', cls: 'w-spell',
  build(ctx) {
    const { state, tips, dnd } = ctx, list = h('div', { class: 'scroll spells' }), strip = h('div', { class: 'strip' }); let picking = null;
    const ids = () => { const m = state.me, r = pick(RACES, m.race); return [...(pick(CLASSES, m.classId)?.abilities || []), ...(r?.abilityId ? [r.abilityId] : [])]; };
    function render() {
      const m = state.me; if (!m) return; const bar = m.bar || [];
      fill(list, ids().map((id) => {
        const a = pick(ABILITIES, id); if (!a) return null; const known = (a.level || 1) <= m.level, on = bar.indexOf(id), ic = h('span', { class: 'slot big' + (known ? ' full' : '') }, ico(a.icon, known ? a.color : null)); tips.attach(ic, () => abilityCard(id, { me: m }));
        if (known) dnd.source(ic, () => { tips.hide(); return { kind: 'ability', id, ghost: h('span', { class: 'slot full' }, barIcon(id)) }; });
        return h('div', { class: 'spell' + (known ? '' : ' off') + (picking === id ? ' pick' : '') }, ic, h('div', { class: 'pb' }, h('div', { class: 'row' }, h('b', null, a.name), h('em', null, known ? (on >= 0 ? T('клавиш {on}', { on: (on + 1) % 10 }) : T('извън лентата')) : T('ниво {level}', { level: a.level }))), h('small', null, a.desc), h('small', { class: 'dim' }, [a.cost ? `${a.cost} ${resOf(m.classId).name.toLowerCase()}` : T('без разход'), a.castTime ? num(a.castTime) + T(' сек изричане') : T('мигновено'), a.cooldown ? num(a.cooldown) + T(' сек презареждане') : ''].filter(Boolean).join(' · '))), known ? h('button', { class: 'ib', 'aria-label': T('Сложи в лентата'), onclick: () => { picking = picking === id ? null : id; render(); } }, ico(picking === id ? 'check' : 'plus')) : ico('lock', null, 'faint'));
      }));
      fill(strip, h('p', null, picking ? T('Избери клетка за умението') : T('Влачи умения тук или в долната лента')), h('div', { class: 'cells' + (picking ? ' glow' : '') }, Array.from({ length: 10 }, (_, i) => { const n = slotEl(null, { empty: T('Клетка {n}', { n: i + 1 }) }); if (bar[i]) { n.classList.add('full'); n.append(barIcon(bar[i])); } n.append(h('kbd', null, (i + 1) % 10)); n._ownTap = true; tips.attach(n, () => barCard(state.me.bar?.[i], state.me)); wireBar(ctx, n, i); n.addEventListener('click', () => { if (!picking) return; const b = ctx.bar(); b[i] = picking; picking = null; ctx.setBar(b); }); return n; })));
    }
    return { el: h('div', { class: 'col' }, list, strip), open() { picking = null; render(); }, refresh(k) { if (k.has('bar') || k.has('level')) render(); } };
  },
};
