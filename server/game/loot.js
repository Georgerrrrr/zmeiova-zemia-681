// Плячка в трупа: всеки има своя, вижда я в прозорец и взима каквото иска. Предмет излиза от трупа в същата стъпка, в която влиза в раницата.
import { INTERACT_RANGE } from './refs.js';
import { isInt, within } from './util.js';
import { addItem } from './inventory.js';
import { tx } from './text.js';

const CORPSE_MS = 120e3, BOSS_MS = 300e3, EMPTY_MS = 4000;

export function installLoot(G) {
  const { world } = G;
  G.hasLoot = (p, e) => !!e.loot?.has(p.charId);
  /** mob.loot: Map(charId → {gold, items:[null|{item,qty}]}); мястото в списъка е трайният номер i. */
  G.leaveLoot = (mob, p, items, gold) => {
    if (!items.length && !gold) return;
    (mob.loot ||= new Map()).set(p.charId, { gold, items });
    mob.respawnAt = world.now + (mob.def.boss ? BOSS_MS : CORPSE_MS); // мобовете махат трупа тогава
  };
  const list = (p, e) => { const l = e.loot.get(p.charId); world.send(p, { t: 'lootList', id: e.id, name: e.name, gold: l.gold, items: l.items.flatMap((s, i) => (s ? [{ i, item: s.item, qty: s.qty }] : [])) }); };
  function reach(s, id) {
    const p = s.player, e = typeof id === 'string' ? world.entities.get(id) : null;
    if (!e || !e.dead || !G.hasLoot(p, e)) { if (typeof id === 'string') s.send({ t: 'lootClose', id: id.slice(0, 40) }); return null; }
    if (!within(p, e, INTERACT_RANGE + 1)) { s.error(tx('Твърде далеч си.')); return null; }
    return e;
  }
  G.openLoot = (s, e) => { if (e.dead && G.hasLoot(s.player, e) && reach(s, e.id)) list(s.player, e); };
  G.on('lootOpen', { state: 'game' }, (s, m) => { const e = reach(s, m.id); if (e) list(s.player, e); });
  G.on('lootTake', { state: 'game' }, (s, m) => {
    const all = m.i === 'all', e = all || m.i === 'gold' || isInt(m.i, 0, 999) ? reach(s, m.id) : null, p = s.player;
    if (!e) return;
    const l = e.loot.get(p.charId), got = []; let gold = 0, full = false;
    if ((all || m.i === 'gold') && l.gold > 0) { gold = l.gold; l.gold = 0; p.gold += gold; world.dirty(p, 'gold'); }
    l.items.forEach((it, i) => {
      if (!it || !all && i !== m.i) return;
      const left = addItem(p.inventory, it.item, it.qty);
      if (left < it.qty) got.push({ item: it.item, qty: it.qty - left });
      if (left) { it.qty = left; full = true; } else l.items[i] = null;
    });
    if (full) s.error(tx('Раницата е пълна.'));
    if (got.length) G.invChanged(p);
    if (got.length || gold) world.send(p, { t: 'loot', items: got, gold, xp: 0 });
    if (l.gold > 0 || l.items.some(Boolean)) return list(p, e);
    e.loot.delete(p.charId); s.send({ t: 'lootClose', id: e.id });
    if (!e.loot.size) e.respawnAt = Math.min(e.respawnAt, world.now + EMPTY_MS);
  });
}
