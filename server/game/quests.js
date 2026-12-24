// Куестове: предложения, напредък, предаване.
import { INTERACT_RANGE, POIS_ } from './refs.js';
import { QUESTS } from '../../shared/data/quests.js';
import { NPCS } from '../../shared/data/npcs.js';
import { own, within } from './util.js';
import { countItem, exchange } from './inventory.js';

export const MAX_ACTIVE = 20;
const need = (o) => o.count || 1;

export function installQuests(G) {
  const { world } = G;
  const byGiver = new Map(), byTurnIn = new Map();
  const push = (m, k, v) => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };
  for (const q of Object.values(QUESTS)) { push(byGiver, q.giver, q); push(byTurnIn, q.turnIn || q.giver, q); }

  const activeOf = (p, id) => p.quests.active.find((q) => q.id === id);
  const available = (p, q) => q.level <= p.level && !p.quests.done.includes(q.id) && !activeOf(p, q.id) && (q.requires || []).every((r) => p.quests.done.includes(r));
  G.offersOf = (p, npc) => (byGiver.get(npc) || []).filter((q) => available(p, q)).map((q) => q.id);
  G.turninsOf = (p, npc) => (byTurnIn.get(npc) || []).filter((q) => activeOf(p, q.id)?.ready).map((q) => q.id);
  G.questMark = (p, npc) => (G.turninsOf(p, npc).length ? '?' : G.offersOf(p, npc).length ? '!' : null);

  /** Преизчислява събирането (по раницата) и готовността. */
  G.refreshQuests = (p, quiet) => {
    let changed = false;
    for (const a of p.quests.active) {
      const q = QUESTS[a.id];
      q.objectives.forEach((o, i) => {
        if (o.kind !== 'collect') return;
        const n = Math.min(need(o), countItem(p.inventory, o.item));
        if (n !== a.progress[i]) { a.progress[i] = n; changed = true; }
      });
      const ready = q.objectives.every((o, i) => a.progress[i] >= need(o));
      if (ready !== a.ready) { a.ready = ready; changed = true; if (ready && !quiet) world.toast(p, `Готово: ${q.name}`, 'quest'); }
    }
    if (changed) { p.questVer++; world.dirty(p, 'quests'); }
  };
  /** kind: kill|craft|build|visit|talk; id: моб/предмет/част/място/npc */
  G.questEvent = (p, kind, id, n = 1) => {
    let changed = false;
    for (const a of p.quests.active) QUESTS[a.id].objectives.forEach((o, i) => {
      if (o.kind !== kind || (o.mob ?? o.item ?? o.piece ?? o.poi ?? o.npc) !== id || a.progress[i] >= need(o)) return;
      a.progress[i] = Math.min(need(o), a.progress[i] + n); changed = true;
    });
    if (changed) { world.dirty(p, 'quests'); G.refreshQuests(p); }
  };

  const nearNpc = (p, def) => { const e = G.npcByDef.get(def); return !!e && within(p, e, INTERACT_RANGE + 1.5); };
  G.on('quest', { state: 'game' }, (s, m) => {
    const p = s.player, q = own(QUESTS, m.id);
    if (!q) return s.error('Няма такава задача.');
    if (m.op === 'accept') {
      if (!available(p, q)) return s.error('Тази задача не е за теб сега.');
      if (!nearNpc(p, q.giver)) return s.error('Твърде далеч си.');
      if (p.quests.active.length >= MAX_ACTIVE) return s.error('Дневникът ти е пълен.');
      p.quests.active.push({ id: q.id, progress: q.objectives.map(() => 0), ready: false });
      q.objectives.forEach((o) => { if (o.kind === 'visit' && G.poiAt(p)?.id === o.poi) G.questEvent(p, 'visit', o.poi); });
      p.questVer++; world.dirty(p, 'quests'); world.toast(p, `Нова задача: ${q.name}`, 'quest'); G.refreshQuests(p);
      G.sendNpc(p, G.npcByDef.get(q.giver));
    } else if (m.op === 'complete') {
      const a = activeOf(p, q.id), turnIn = q.turnIn || q.giver;
      if (!a) return s.error('Нямаш тази задача.');
      if (!nearNpc(p, turnIn)) return s.error(`Върни се при ${NPCS[turnIn]?.name || 'този, който те чака'}.`);
      G.refreshQuests(p, true);
      if (!a.ready) return s.error('Задачата още не е изпълнена.');
      const items = (q.rewards?.items || []).filter((r) => G.itemOk(r.item));
      const err = exchange(p.inventory, q.objectives.filter((o) => o.kind === 'collect').map((o) => ({ item: o.item, qty: need(o) })), items);
      if (err) return s.error(err === 'space' ? 'Нямаш място в раницата за наградата.' : 'Липсват ти предмети.');
      p.quests.active.splice(p.quests.active.indexOf(a), 1); p.quests.done.push(q.id); p.questVer++;
      const gold = q.rewards?.gold || 0, xp = q.rewards?.xp || 0;
      p.gold += gold; world.dirty(p, 'gold', 'quests'); G.invChanged(p);
      world.send(p, { t: 'loot', items, gold, xp }); world.toast(p, `Изпълнена: ${q.name}`, 'quest');
      world.gainXp(p, xp); G.sendNpc(p, G.npcByDef.get(turnIn));
    } else if (m.op === 'abandon') {
      const a = activeOf(p, q.id);
      if (!a) return;
      p.quests.active.splice(p.quests.active.indexOf(a), 1); p.questVer++; world.dirty(p, 'quests');
    }
  });
}
