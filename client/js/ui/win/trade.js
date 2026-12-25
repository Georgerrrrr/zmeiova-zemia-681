// Размяна между двама от една дружина. Сървърът пази истината; тук само се показва какво е сложено и кой е съгласен.
import { h, ico, fill, btn, setClass } from '../dom.js';
import { invGrid, slotEl, ghostOf } from '../slots.js';
import { itemCard, coins } from '../tips.js';
import { item } from '../names.js';
import { T } from '../../i18n/index.js';

const N = 8, HOLD = 1500; // след чужда промяна „Съгласен“ изчаква, за да не се приеме подменена размяна
export const trade = {
  id: 'trade', title: T('Размяна'), icon: 'trade', cls: 'w-trade', side: 'left', hidden: true, snd: 'trade_open',
  build(ctx) {
    const { state, net, tips, dnd } = ctx; let D = null, fresh = new Set(), changed = false, until = 0, timer = 0, ended = false;
    const send = (op, o) => net.send({ t: 'trade', op, ...o });
    const mine = h('div', { class: 'grid four' }), theirs = h('div', { class: 'grid four' }), nameA = h('h5', null, T('Ти даваш')), nameB = h('h5'), okA = h('span', { class: 'tok' }), okB = h('span', { class: 'tok' }), goldB = h('span'), note = h('p', { class: 'tnote', 'aria-live': 'polite' }), purse = h('small', { class: 'dim' });
    const gold = h('input', { class: 'inp', type: 'number', min: 0, step: 1, value: 0, inputMode: 'numeric', 'aria-label': T('Злато, което даваш'), onchange: setGold, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') gold.blur(); } });
    function setGold() { const v = Math.max(0, Math.min(state.me?.gold || 0, Math.floor(+gold.value || 0))); gold.value = v; if (v !== (D?.mine.gold || 0)) { send('gold', { gold: v }); ctx.sfx('trade_gold'); } }
    const A = h('section', { class: 'tside' }, h('header', null, nameA, okA), mine, h('label', { class: 'tgold' }, ico('coin', '#ffd76a'), gold, purse)), B = h('section', { class: 'tside' }, h('header', null, nameB, okB), theirs, h('div', { class: 'tgold' }, goldB));
    const used = (i) => D?.mine.items?.some((s) => s?.inv === i), free = () => { for (let i = 0; i < N; i++) if (!D?.mine.items?.[i]) return i; return -1; };
    const put = (i, st, slot = free(), qty = st.qty) => { if (used(i)) return; if (slot < 0) return ctx.toast(T('Местата за размяна са пълни.'), 'error'); send('put', { slot, inv: i, qty }); ctx.sfx('trade_put'); };
    const inv = invGrid(ctx, { filter: (st, i) => !used(i), extra: (i, st) => [[T('Дай'), () => put(i, st)], ...(st.qty > 1 ? [[T('Дай част'), () => ctx.askQty(T('Колко да дадеш: {name}', { name: item(st.item).name }), st.qty, st.qty, (q) => put(i, st, free(), q))]] : [])], quick: (i, st) => put(i, st) });
    const ok = btn(T('Съгласен'), () => { changed = false; fresh.clear(); send('ok'); ctx.sfx('trade_ok'); }, 'gold', 'check'), no = btn(T('Откажи'), () => ctx.close('trade'), 'red');
    function render() {
      if (!D) return; const w = String(D.with?.name ?? ''), m = D.mine, t = D.theirs; nameB.textContent = T('{name} дава', { name: w });
      const tok = (el, on) => fill(el, on ? ico('check') : ico('hourglass'), on ? T('Съгласен') : T('Решава')); tok(okA, m.ok); tok(okB, t.ok); setClass(okA, 'on', m.ok); setClass(okB, 'on', t.ok); setClass(A, 'ok', m.ok); setClass(B, 'ok', t.ok);
      fill(mine, Array.from({ length: N }, (_, i) => { const s = m.items?.[i], n = slotEl(s); if (s) { n._ownTap = true; tips.attach(n, () => itemCard(s.item, { me: state.me, qty: s.qty })); const back = (e) => { e.preventDefault(); tips.hide(); send('take', { slot: i }); ctx.sfx('trade_take'); }; n.addEventListener('click', back); n.addEventListener('contextmenu', back); dnd.source(n, () => { tips.hide(); return { kind: 'trade', i, take: () => send('take', { slot: i }), outside: () => send('take', { slot: i }), ghost: ghostOf(s.item) }; }); } dnd.target(n, (d) => d.kind === 'inv' && !used(d.i), (d) => put(d.i, d.st, i)); return n; }));
      fill(theirs, Array.from({ length: N }, (_, i) => { const s = t.items?.[i], n = slotEl(s, { me: state.me }); if (s) tips.attach(n, () => itemCard(s.item, { me: state.me, qty: s.qty })); if (fresh.has(i)) n.classList.add('fresh'); return n; }));
      if (document.activeElement !== gold) gold.value = m.gold || 0; fill(purse, T('от {n}', { n: state.me?.gold || 0 })); fill(goldB, coins(t.gold || 0)); setClass(goldB, 'fresh', fresh.has('gold'));
      const hold = performance.now() < until; ok.disabled = hold || m.ok; ok.lastChild.textContent = m.ok ? T('Чакаме другия') : hold ? T('Прегледай пак') : T('Съгласен');
      setClass(note, 'warn2', changed); fill(note, changed ? [ico('eye'), T('{name} смени предложението си. Прегледай го, преди да се съгласиш.', { name: w })] : m.ok && !t.ok ? T('Ти си съгласен. Всяка промяна отменя съгласието.') : t.ok ? T('{name} е съгласен и чака теб.', { name: w }) : T('Десен бутон или влачене слага предмет. Размяната става, когато и двамата сте съгласни.'));
      inv.render();
    }
    function take(m) { // какво е различно в чуждата половина спрямо последното видяно
      const was = D && D.with?.id === m.with?.id ? D : null; if (was) { const sig = (s) => (s ? s.item + ':' + s.qty : ''); let ch = false;
        for (let i = 0; i < N; i++) if (sig(was.theirs.items?.[i]) !== sig(m.theirs.items?.[i])) { fresh.add(i); ch = true; } if ((was.theirs.gold || 0) !== (m.theirs.gold || 0)) { fresh.add('gold'); ch = true; }
        if (ch) { changed = true; until = performance.now() + HOLD; clearTimeout(timer); timer = setTimeout(() => render(), HOLD + 30); ctx.sfx(m.theirs.items?.filter(Boolean).length < was.theirs.items?.filter(Boolean).length ? 'trade_take' : fresh.size === 1 && fresh.has('gold') ? 'trade_gold' : 'trade_put'); } } else { fresh = new Set(); changed = false; until = 0; }
      D = m;
    }
    return {
      el: h('div', { class: 'col' }, h('div', { class: 'tsides' }, A, B), note, h('div', { class: 'acts end' }, no, ok), h('h5', null, T('Твоята раница')), h('div', { class: 'scroll tbag' }, inv.el)),
      open(o) { if (o) { ended = false; take(o); } render(); }, close() { clearTimeout(timer); if (D && !ended) send('cancel'); D = null; }, end() { ended = true; }, refresh(k) { if (k.has('inventory') || k.has('gold') || k.has('bags') || k.has('equipment') || k.has('level')) render(); },
    };
  },
};
