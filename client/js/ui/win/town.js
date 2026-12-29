// Прозорец, който отваря сървърът: разговор (поръки, стока, път, учител).
import { NPCS, QUESTS, PROFESSIONS } from '../../../shared/data/index.js';
import { MAIN_PROFS } from '../../../shared/constants.js';
import { perk, buyCost } from '../../../shared/data/races.js';
import { repairCost } from '../../../shared/formulas.js';
import { h, ico, fill, btn } from '../dom.js';
import { invGrid } from '../slots.js';
import { itemSlot, nameEl } from '../gear.js';
import { coins, itemCard } from '../tips.js';
import { npcPortrait } from '../portrait.js';
import { objectives, rewards, choices } from './hero.js';
import { item, pick, poiName, countItem, escortOf } from '../names.js';
import { T } from '../../i18n/index.js';

const ROLE = { quest: '', inn: T('Странноприемница'), vendor: T('Търговец'), trainer: T('Майстор'), travel: T('Кервани и коне под наем'), stable: T('Коняр') };
export const npc = {
  id: 'npc', title: T('Разговор'), icon: 'talk', cls: 'w-npc', side: 'left', hidden: true,
  build(ctx) {
    const { state, net, tips, dnd } = ctx; let m = null, view = 'main', quest = null, take = null, buyQ = 1, shopSel = null; const root = h('div', { class: 'npc' }); let said = null;
    const hush = () => { if (said) { said = null; try { ctx.actions.audio?.stopSpeech?.(); } catch { /* без звук */ } } };
    const say = (key, text) => { if (said === key || !text) return; hush(); said = key; const v = def().voice || {}; try { ctx.actions.audio?.say?.(text, { sex: v.sex, pitch: v.pitch, rate: v.rate }); } catch { /* без звук */ } };
    // пътник за превеждане: още не е стигнал и не върви до нас, значи може да се тръгне (пак)
    const toEscort = (a) => a && (pick(QUESTS, a.id)?.objectives || []).some((o, i) => o.kind === 'escort' && !(a.progress?.[i] > 0)) && !escortOf(state, a.id);
    const def = () => pick(NPCS, m?.npc) || { name: '?' };
    const inv = invGrid(ctx, { extra: (i, st) => item(st.item).value ? [[T('Продай'), () => sell(i, st)]] : [], quick: (i, st) => sell(i, st) });
    dnd.target(root, (d) => view === 'shop' && d.kind === 'inv', (d) => sell(d.i, d.st));
    function sell(i, st) { const d = item(st.item), go = (qty) => { net.send({ t: 'vendor', npc: m.id, op: 'sell', inv: i, qty }); ctx.sfx('coin'); }; if (!d.value) return ctx.toast(T('Никой няма да купи това.'), 'error'); if (d.quality >= 2) ctx.confirm(T('Да продадеш „{name}“?', { name: d.name }), () => go(st.qty), T('Продай')); else go(st.qty); }
    function head(back) { const d = def(); return h('div', { class: 'npchead' }, h('div', { class: 'medal' }, npcPortrait(d)), h('div', null, h('h3', null, d.name), h('small', null, [d.title, ROLE[d.role]].filter(Boolean).slice(0, 1).join(''))), back ? btn(T('Назад'), () => { view = 'main'; render(); }, 'small') : null); }
    function render() {
      if (!m) return; const d = def(), me = state.me, Q = me?.quests || { active: [], done: [] };
      if (view !== 'quest') hush();
      if (view === 'quest') {
        const q = pick(QUESTS, quest), a = Q.active.find((x) => x.id === quest), turn = m.turnins?.includes(quest), must = turn && !!q?.rewards?.choice?.[me?.classId]; if (!q) { view = 'main'; return render(); } say(quest + turn, turn ? q.done : q.text);
        fill(root, head(true), h('div', { class: 'parch say scroll' }, h('h4', { class: 'big' }, q.name), h('p', null, turn ? q.done : q.text), turn ? null : objectives(q, a), rewards(ctx, q, turn ? false : null)), turn ? choices(ctx, q, { sel: take, set: (i) => { take = i; ctx.sfx('click'); render(); } }) : null, // изборът стои извън свитъка: вижда се винаги
         
          h('div', { class: 'acts end' }, turn ? btn(must && take == null ? T('Избери награда') : T('Предай'), () => { if (must && take == null) return ctx.toast(T('Първо избери наградата си.'), 'error'); net.send({ t: 'quest', op: 'complete', id: quest, ...(must ? { pick: take } : {}) }); m.turnins = m.turnins.filter((x) => x !== quest); view = 'main'; render(); }, 'gold', 'check') : a ? (toEscort(a) && q.giver === m.npc ? btn(T('Да тръгваме'), () => { net.send({ t: 'quest', op: 'escort', id: quest }); ctx.sfx('quest'); ctx.close('npc'); }, 'gold', 'road') : null) : btn(T('Приемам'), () => { net.send({ t: 'quest', op: 'accept', id: quest }); m.offers = m.offers.filter((x) => x !== quest); view = 'main'; render(); }, 'gold', 'check'), btn(turn ? T('По-късно') : a ? T('Назад') : T('Не сега'), () => { view = 'main'; render(); }))); return;
      }
      if (view === 'shop') {
        const goods = d.vendor || []; shopSel = goods.includes(shopSel) ? shopSel : null;
        const buy = (v, qty) => { net.send({ t: 'vendor', npc: m.id, op: 'buy', item: v.item, qty }); ctx.sfx('coin'); };
        const rows = goods.map((v) => { const it = item(v.item), price = buyCost(me.race, v.price), poor = price > (me.gold || 0), n = h('button', { class: 'good-row' + (poor ? ' off' : '') + (v === shopSel ? ' on' : ''), onclick: () => { shopSel = shopSel === v ? null : v; buyQ = 1; render(); } }, itemSlot(v.item, { cls: 'sm', me }), nameEl(v.item, 'span', 'nm'), coins(price)); n._ownTap = true; n._item = v.item; tips.attach(n, () => itemCard(v.item, { me, price })); n.addEventListener('contextmenu', (e) => { e.preventDefault(); buy(v, 1); });
          if (v !== shopSel) return n; const max = Math.max(1, Math.min(it.stack || 1, 50, Math.floor((me.gold || 0) / Math.max(1, v.price * perk(me.race, 'price'))))), step = (k) => () => { buyQ = Math.max(1, Math.min(max, buyQ + k)); render(); }, b = btn(T('Купи за {buyQ}', { buyQ: buyCost(me.race, v.price, buyQ) }), () => buy(v, buyQ), 'gold small', 'coin'); b.disabled = poor;
          return h('div', { class: 'good-open' }, n, innerWidth < 620 ? itemCard(v.item, { me }) : null, h('div', { class: 'buy' }, it.stack > 1 ? [h('button', { class: 'ib', onclick: step(-1), 'aria-label': T('По-малко') }, h('b', null, '–')), h('b', { class: 'n' }, buyQ), h('button', { class: 'ib', onclick: step(1), 'aria-label': T('Повече') }, ico('plus')), h('button', { class: 'btn small', onclick: step(9) }, '+9')] : null, h('small', { class: 'dim' }, T('имаш {countItem}', { countItem: countItem(me, v.item) })), b)); });
        const y0 = root.querySelector('.goods')?.scrollTop || 0, y1 = root.querySelector('.mybag .scroll')?.scrollTop || 0; inv.render(); fill(root, head(true), h('div', { class: 'shop' }, h('div', { class: 'scroll goods' }, rows), h('div', { class: 'mybag' }, h('div', { class: 'row' }, h('h5', null, T('Твоята раница')), coins(me.gold)), h('div', { class: 'scroll' }, inv.el), h('small', { class: 'dim' }, state.isTouch ? T('Докосни предмет, за да го продадеш.') : T('Десен бутон продава.'))))); root.querySelector('.goods').scrollTop = y0; root.querySelector('.mybag .scroll').scrollTop = y1; return;
      }
      if (view === 'travel') { fill(root, head(true), h('p', { class: 'parch say' }, T('Накъде? Возя само дотам, където вече си стъпвал.')), h('div', { class: 'scroll rows' }, (m.travel || []).map((t) => { const b = h('button', { class: 'rowb' + (t.cost > me.gold ? ' off' : ''), disabled: t.cost > me.gold, onclick: () => { net.send({ t: 'travel', npc: m.id, to: t.to }); ctx.close('npc'); } }, ico('road'), h('span', { class: 'nm' }, poiName(t.to)), t.cost ? coins(t.cost) : h('small', null, T('подарък'))); return b; }), m.travel?.length ? null : h('p', { class: 'empty' }, T('Още не познаваш друго селище. Върви и открий някое.')))); return; }
      if (view === 'train') { const have = Object.values(PROFESSIONS).filter((p) => p.kind === 'craft' && me.profs?.[p.id]).length; fill(root, head(true), h('p', { class: 'parch say' }, T('Човек има две ръце и носи {MAIN_PROFS} занаята. Ти знаеш {have}.', { MAIN_PROFS, have })), h('div', { class: 'scroll profs' }, (m.trains || []).map((id) => { const p = pick(PROFESSIONS, id), k = me.profs?.[id]; if (!p) return null; const b = btn(k ? T('Знаеш го') : T('Научи'), () => { net.send({ t: 'learnProf', npc: m.id, prof: id }); ctx.sfx('quest'); }, 'gold small'); b.disabled = !!k || have >= MAIN_PROFS; return h('div', { class: 'prof' }, h('span', { class: 'slot big' }, ico(p.icon)), h('div', { class: 'pb' }, h('b', null, p.name), h('small', null, p.desc)), b); }))); return; }
      const opt = (ic, t, fn, cls = '') => h('button', { class: 'opt ' + cls, onclick: fn }, ico(ic), h('span', null, t)), openQ = (id) => () => { quest = id; take = null; view = 'quest'; render(); }, busy = Q.active.filter((a) => { const q = pick(QUESTS, a.id); return !a.ready && (q?.turnIn === m.npc || (q?.giver === m.npc && toEscort(a))) && !m.turnins?.includes(a.id); });
      const fix = repairCost(me?.gear ?? 100, me?.level || 1);
      fill(root, head(), h('p', { class: 'parch say' }, d.greeting || T('Добра среща, пътниче.')), h('div', { class: 'opts scroll' },
        (m.turnins || []).map((id) => h('button', { class: 'opt rd', onclick: openQ(id) }, h('i', { class: 'mark rd' }, '?'), h('span', null, pick(QUESTS, id)?.name || id))), (m.offers || []).map((id) => h('button', { class: 'opt q', onclick: openQ(id) }, h('i', { class: 'mark' }, '!'), h('span', null, pick(QUESTS, id)?.name || id))), busy.map((a) => h('button', { class: 'opt off', onclick: openQ(a.id) }, h('i', { class: 'mark gr' }, '?'), h('span', null, pick(QUESTS, a.id)?.name))),
        m.vendor ? opt('trade', T('Покажи ми стоката си'), () => { view = 'shop'; render(); }) : null, m.vendor && fix ? opt('anvil', T('Поправи снаряжението ми за {n} злато', { n: fix }), () => { net.send({ t: 'vendor', npc: m.id, op: 'repair' }); ctx.sfx('coin'); }) : null, d.role === 'inn' ? (me?.bind?.city === d.city ? h('div', { class: 'homehere' }, ico('check', '#8fd45a'), h('span', null, h('b', null, T('Това вече е твоят дом')), h('small', null, T('Умението „Път към дома“ те връща тук. За да го смениш, говори със стопанина на странноприемница в друг град.')))) : opt('bed', T('Направи странноприемницата мой дом'), () => { net.send({ t: 'bind', npc: m.id }); ctx.sfx('quest'); }, 'q')) : null, m.travel ? opt('horse', T('Искам да пътувам'), () => { view = 'travel'; render(); }) : null, m.trains?.length ? opt('anvil', T('Научи ме на занаят'), () => { view = 'train'; render(); }) : null, opt('exit', T('Сбогом'), () => ctx.close('npc'))));
    }
    return { el: root, open(o) { if (o) { const sameNpc = m?.id === o.id && ['shop', 'train'].includes(view); m = { ...o }; if (!sameNpc) view = 'main'; } render(); }, close: hush, refresh(k) { if (k.has('bind') || k.has('inventory') || k.has('gold') || k.has('gear') || k.has('quests') || k.has('needs') || k.has('profs') || k.has('equipment') || k.has('level')) render(); }, tick() { const e = m && state.ents.get(m.id); if (m && (!e || Math.hypot(e.x - state.pos.x, e.z - state.pos.z) > 9)) ctx.close('npc'); } };
  },
};
