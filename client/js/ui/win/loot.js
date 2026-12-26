// Плячка от труп: сървърът праща списъка (lootList), клик взима, „Вземи всичко“ и F взимат наведнъж.
import { keyName } from '../../core/keys.js';
import { INTERACT_RANGE } from '../../../shared/constants.js';
import { h, ico, fill, btn } from '../dom.js';
import { slotEl } from '../slots.js';
import { itemCard } from '../tips.js';
import { item } from '../names.js';
import { T, trMsg } from '../../i18n/index.js';

export const loot = {
  id: 'loot', title: T('Плячка'), icon: 'bag', cls: 'w-loot', hidden: true, float: true, snd: 'loot_open',
  build(ctx) {
    const { state, net, tips } = ctx; let L = null, wait = 0; const who = h('h5', { class: 'lootname' }), list = h('div', { class: 'scroll rows lootl' }), all = btn(T('Вземи всичко'), () => take('all'), 'gold', 'hand');
    if (!state.isTouch) all.append(h('kbd', null, keyName('interact')));
    const take = (i) => { if (!L) return; tips.hide(); net.send({ t: 'lootTake', id: L.id, i }); wait = performance.now() + 900; list.classList.add('wait'); ctx.sfx(i === 'gold' ? 'loot_gold' : 'loot_take'); };
    const row = (icon, name, cls, qty, i, card) => { const n = h('button', { class: 'lootr ' + cls, onclick: () => take(i), oncontextmenu: (e) => { e.preventDefault(); take(i); } }, icon, h('span', { class: 'nm' }, name), qty > 1 ? h('b', null, '×' + qty) : null); if (card) { n._ownTap = true; tips.attach(n, card); } return n; };
    function render() {
      if (!L) return; wait = 0; list.classList.remove('wait'); who.textContent = state.ents.get(L.id)?.name || trMsg(L, 'name'); who.hidden = !who.textContent;
      const its = L.items || [];
      fill(list, L.gold > 0 ? row(h('span', { class: 'slot full gold1' }, ico('coin', '#ffd76a')), T('{gold} злато', { gold: L.gold }), 'g', 1, 'gold') : null,
        its.map((s) => { const d = item(s.item), ic = slotEl({ item: s.item, qty: 1 }, { tag: 'span', me: state.me }), n = row(ic, d.name, 'qc' + (d.quality || 0), s.qty, s.i, () => itemCard(s.item, { me: state.me, qty: s.qty })); n._item = s.item; return n; }), !its.length && !(L.gold > 0) ? h('p', { class: 'empty' }, T('Празно')) : null);
    }
    return {
      el: h('div', { class: 'col' }, who, list, all), open(o) { if (o) L = { ...o }; render(); }, close() { L = null; }, refresh(k) { if (k.has('equipment') || k.has('level')) { const w = wait; render(); wait = w; list.classList.toggle('wait', !!w); } }, takeAll: () => take('all'), is: (id) => L?.id === id, get id() { return L?.id; },
      tick() { if (wait && performance.now() > wait) { wait = 0; list.classList.remove('wait'); } const e = L && state.ents.get(L.id); if (L && (state.me?.dead || (e && Math.hypot(e.x - state.pos.x, e.z - state.pos.z) > INTERACT_RANGE + 2))) ctx.close('loot'); },
    };
  },
};
