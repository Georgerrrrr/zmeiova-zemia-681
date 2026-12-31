// Размяна между двама от една дружина. Предметите не напускат раниците, преди двамата да потвърдят: офертата е само списък
// „от коя клетка, какво, колко“, проверява се наново при всяка промяна и накрая, и се изпълнява наведнъж върху копия.
import { ITEMS } from '../../shared/data/items.js';
import { bucket, isInt, own, within } from './util.js';
import { addAll, cloneInv } from './inventory.js';
import { tx } from './text.js';

const SLOTS = 8, RANGE = 10, ASK_MS = 30e3;
const SETTLE_MS = 800; // толкова след чужда промяна потвърждението не важи: никой не потвърждава нещо, което не е видял

export const tradable = (id) => { const it = own(ITEMS, id); return !!it && !it.bound && !it.quest && it.type !== 'quest'; };

export function installTrade(G) {
  const { world } = G;
  const fit = (a, b) => !a.dead && !b.dead && !a.linger && !b.linger && !a.ride && !b.ride && !a.yz && !b.yz && world.players.has(a.id) && world.players.has(b.id) && a !== b
    && world.sameParty(a, b) && within(a, b, RANGE) && a.combatUntil <= world.now && b.combatUntil <= world.now;
  const side = () => ({ items: new Array(SLOTS).fill(null), gold: 0, ok: false, changed: 0 });
  const other = (T, p) => (T.a === p ? T.b : T.a);
  const view = (o, own_) => ({ items: o.items.map((s) => s && (own_ ? { inv: s.inv, item: s.item, qty: s.qty } : { item: s.item, qty: s.qty })), gold: o.gold, ok: o.ok });
  const push = (T) => { for (const p of [T.a, T.b]) { const q = other(T, p); world.send(p, { t: 'trade', with: { id: q.id, name: q.name }, mine: view(T.side.get(p), true), theirs: view(T.side.get(q), false) }); } };
  const changed = (T, p) => { T.side.get(p).changed = world.now; for (const o of T.side.values()) o.ok = false; push(T); };
  function end(T, done) { for (const p of [T.a, T.b]) { if (p.trade === T) p.trade = null; world.send(p, { t: 'tradeEnd', done }); } }
  G.tradeStop = (p) => { p.tradeAsk = null; if (p.trade) end(p.trade, false); };

  /** Раницата или златото са се променили: каквото вече го няма, отпада от офертата. */
  G.tradeCheck = (p) => {
    const T = p.trade; if (!T) return;
    const o = T.side.get(p); let bad = false;
    o.items.forEach((s, i) => { if (!s) return; const at = p.inventory[s.inv]; if (at?.item !== s.item || at.qty < s.qty) { o.items[i] = null; bad = true; } });
    if (o.gold > p.gold) { o.gold = p.gold; bad = true; }
    if (bad) changed(T, p);
  };
  G.tradeTick = (p) => { const T = p.trade; if (!T) return; if (!fit(T.a, T.b)) { G.tradeStop(p); world.toast(T.a, tx('Размяната прекъсна.'), 'error'); world.toast(T.b, tx('Размяната прекъсна.'), 'error'); } else G.tradeCheck(p); };

  /** Маха офертата от копие на раницата; null, ако нещо липсва. */
  function without(p, o) {
    const inv = cloneInv(p.inventory), used = new Set();
    for (const s of o.items) if (s) {
      const at = inv[s.inv]; if (used.has(s.inv) || !at || at.item !== s.item || at.qty < s.qty || !tradable(s.item)) return null;
      used.add(s.inv); at.qty -= s.qty; if (!at.qty) inv[s.inv] = null;
    }
    return o.gold <= p.gold ? inv : null;
  }
  function execute(T) {
    const { a, b } = T, oa = T.side.get(a), ob = T.side.get(b), ia = without(a, oa), ib = without(b, ob);
    if (!ia || !ib) { G.tradeCheck(a); G.tradeCheck(b); if (a.trade === T) changed(T, a); return; }
    const full = !addAll(ia, ob.items.filter(Boolean)) ? a : !addAll(ib, oa.items.filter(Boolean)) ? b : null;
    if (full) { oa.ok = ob.ok = false; push(T); for (const p of [a, b]) world.toast(p, tx('{name} няма място в раницата.', { name: full.name }), 'error'); return; }
    a.inventory = ia; b.inventory = ib; a.gold += ob.gold - oa.gold; b.gold += oa.gold - ob.gold;
    end(T, true);
    for (const [p, o] of [[a, ob], [b, oa]]) {
      world.dirty(p, 'gold'); G.invChanged(p);
      const items = o.items.filter(Boolean).map((s) => ({ item: s.item, qty: s.qty }));
      if (items.length || o.gold) world.send(p, { t: 'loot', items, gold: o.gold, xp: 0 });
    }
  }

  G.on('trade', { state: 'game' }, (s, m) => {
    const p = s.player, T = p.trade, now = world.now;
    if (m.op === 'ask') {
      const q = typeof m.id === 'string' ? world.players.get(m.id) : null;
      if (!q || q === p || !world.sameParty(p, q)) return s.error(tx('Можеш да разменяш само с някого от дружината си.'));
      if (!within(p, q, RANGE)) return s.error(tx('Твърде далеч си.'));
      if (!fit(p, q)) return s.error(tx('Сега не е време за размяна.'));
      if (T || q.trade) return s.error(tx('Единият от вас вече разменя.'));
      if (q.tradeAsk && q.tradeAsk.until > now && q.tradeAsk.from !== p || !(s.tradeB ||= bucket(0.3, 3))(now)) return s.error(tx('Изчакай малко.'));
      q.tradeAsk = { from: p, until: now + ASK_MS }; world.send(q, { t: 'tradeAsk', from: p.name, id: p.id });
      return world.system(p, tx('Предложи размяна на {name}.', { name: q.name }));
    }
    if (m.op === 'yes' || m.op === 'no') {
      const ask = p.tradeAsk; p.tradeAsk = null; if (T) return;
      if (!ask || ask.until < now) return m.op === 'yes' ? s.error(tx('Поканата е изтекла.')) : undefined;
      const q = ask.from; if (m.op === 'no') return world.system(q, tx('{name} отказа размяната.', { name: p.name }));
      if (q.trade || !fit(p, q)) return s.error(tx('Сега не е време за размяна.'));
      const N = { a: q, b: p, side: new Map([[q, side()], [p, side()]]) }; q.trade = p.trade = N; q.tradeAsk = null;
      return push(N);
    }
    if (!T) return;
    if (m.op === 'cancel') return G.tradeStop(p);
    if (!fit(T.a, T.b)) return G.tradeTick(p);
    const o = T.side.get(p);
    if (m.op === 'put') {
      const st = isInt(m.inv, 0, p.inventory.length - 1) ? p.inventory[m.inv] : null;
      if (!st || !isInt(m.slot, 0, SLOTS - 1) || !isInt(m.qty ?? st.qty, 1, st.qty)) return;
      if (!tradable(st.item)) return s.error(tx('Това не може да се разменя.'));
      o.items = o.items.map((x) => (x?.inv === m.inv ? null : x)); // една клетка се предлага само веднъж
      o.items[m.slot] = { inv: m.inv, item: st.item, qty: m.qty ?? st.qty }; changed(T, p);
    } else if (m.op === 'take') { if (isInt(m.slot, 0, SLOTS - 1) && o.items[m.slot]) { o.items[m.slot] = null; changed(T, p); } }
    else if (m.op === 'gold') { if (isInt(m.gold, 0, p.gold) && m.gold !== o.gold) { o.gold = m.gold; changed(T, p); } }
    else if (m.op === 'ok') {
      if (now - T.side.get(other(T, p)).changed < SETTLE_MS) return s.error(tx('Предложението току-що се промени. Погледни го пак.'));
      G.tradeCheck(p); G.tradeCheck(other(T, p)); if (now - T.side.get(other(T, p)).changed < SETTLE_MS) return;
      o.ok = true; if (T.side.get(other(T, p)).ok) execute(T); else push(T);
    }
  });
}
