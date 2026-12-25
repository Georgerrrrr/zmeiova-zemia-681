// Куестове: предложения, напредък, предаване.
import { INTERACT_RANGE, POIS_ } from './refs.js';
import { QUESTS } from '../../shared/data/quests.js';
import { MOBS } from '../../shared/data/mobs.js';
import { own, within } from './util.js';
import { countItem, exchange } from './inventory.js';
import { tx } from './text.js';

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
      if (ready !== a.ready) { a.ready = ready; changed = true; if (ready && !quiet) world.toast(p, tx('Готово: {quest}', { quest: ['QUESTS', q.id] }), 'quest'); }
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

  /** Къде живее всеки вид: групите се смятат веднъж, местата не се менят. За помощника на картата. */
  const mobAreas = new Map();
  function areaOf(id) {
    let a = mobAreas.get(id); if (a) return a;
    const by = new Map(); for (const s of world.ai?.slots || []) if (s.def.id === id) { const g = by.get(s.pack); if (g) g.push(s); else by.set(s.pack, [s]); }
    a = []; for (const g of by.values()) { // глутници на под 55 м са една област
      const x = g.reduce((n, s) => n + s.x, 0) / g.length, z = g.reduce((n, s) => n + s.z, 0) / g.length, o = a.find((k) => Math.hypot(k[0] - x, k[1] - z) < 55);
      if (o) { const n = o[3] + 1, nx = o[0] + (x - o[0]) / n, nz = o[1] + (z - o[1]) / n; o[2] = Math.min(70, Math.max(o[2] + Math.hypot(nx - o[0], nz - o[1]), Math.hypot(nx - x, nz - z) + 18)); o[0] = nx; o[1] = nz; o[3] = n; } else a.push([x, z, 24, 1]);
    }
    a = a.map((k) => k.slice(0, 3).map(Math.round)); mobAreas.set(id, a); return a;
  }
  G.on('mobAreas', { state: 'game', dead: true }, (s, m) => {
    if (!Array.isArray(m.mobs)) return; const areas = {};
    for (const id of m.mobs.slice(0, 24)) if (typeof id === 'string' && own(MOBS, id)) areas[id] = areaOf(id);
    s.send({ t: 'mobAreas', areas });
  });

  const nearNpc = (p, def) => { const e = G.npcByDef.get(def); return !!e && within(p, e, INTERACT_RANGE + 1.5); };
  G.on('quest', { state: 'game' }, (s, m) => {
    const p = s.player, q = own(QUESTS, m.id);
    if (!q) return s.error(tx('Няма такава задача.'));
    if (m.op === 'accept') {
      if (!available(p, q)) return s.error(tx('Тази задача не е за теб сега.'));
      if (!nearNpc(p, q.giver)) return s.error(tx('Твърде далеч си.'));
      if (p.quests.active.length >= MAX_ACTIVE) return s.error(tx('Дневникът ти е пълен.'));
      p.quests.active.push({ id: q.id, progress: q.objectives.map(() => 0), ready: false });
      q.objectives.forEach((o) => { if (o.kind === 'visit' && G.poiAt(p)?.id === o.poi) G.questEvent(p, 'visit', o.poi); });
      p.questVer++; world.dirty(p, 'quests'); world.toast(p, tx('Нова задача: {quest}', { quest: ['QUESTS', q.id] }), 'quest'); G.refreshQuests(p);
      G.sendNpc(p, G.npcByDef.get(q.giver));
    } else if (m.op === 'complete') {
      const a = activeOf(p, q.id), turnIn = q.turnIn || q.giver;
      if (!a) return s.error(tx('Нямаш тази задача.'));
      if (!nearNpc(p, turnIn)) return s.error(tx('Върни се при {npc}.', { npc: ['NPCS', turnIn] }));
      G.refreshQuests(p, true);
      if (!a.ready) return s.error(tx('Задачата още не е изпълнена.'));
      const items = (q.rewards?.items || []).filter((r) => G.itemOk(r.item));
      const err = exchange(p.inventory, q.objectives.filter((o) => o.kind === 'collect').map((o) => ({ item: o.item, qty: need(o) })), items);
      if (err) return s.error(err === 'space' ? tx('Нямаш място в раницата за наградата.') : tx('Липсват ти предмети.'));
      p.quests.active.splice(p.quests.active.indexOf(a), 1); p.quests.done.push(q.id); p.questVer++;
      const gold = q.rewards?.gold || 0, xp = q.rewards?.xp || 0;
      p.gold += gold; world.dirty(p, 'gold', 'quests'); G.invChanged(p);
      world.send(p, { t: 'loot', items, gold, xp }); world.toast(p, tx('Изпълнена: {quest}', { quest: ['QUESTS', q.id] }), 'quest');
      world.gainXp(p, xp); G.sendNpc(p, G.npcByDef.get(turnIn));
    } else if (m.op === 'abandon') {
      const a = activeOf(p, q.id);
      if (!a) return;
      p.quests.active.splice(p.quests.active.indexOf(a), 1); p.questVer++; world.dirty(p, 'quests');
    }
  });
}
