// Известия по веднъж на герой: какво ново има за него там, където е. Нов герой не ги получава, за него всичко е ново.
import { NPCS, QUESTS } from '../../shared/data/index.js';
import { tx } from './text.js';

/** Известие → за кои нива е, за кого (къде е започнал) и кои поръки обявява. */
const NEWS = { ongal10: { below: 10, start: 'ongal', quests: 'q_on_', say: (v) => tx('В Онгъла има нови поръки, до 10 ниво. Следващата е при {npc}, {poi}.', v) }, zmeyche: { below: Infinity, quests: 'q_n_dar', say: (v) => tx('{npc} те търси, {poi}. Казва, че на Змейските ребра те чака нещо живо.', v) } };
const WAIT = 9000; // първо светът се зарежда
export const cleanTold = (raw) => Object.keys(NEWS).filter((id) => Array.isArray(raw) && raw.includes(id));

export function installTold(G) {
  const { world } = G, toSave = G.toSave;
  G.toSave = (p) => ({ ...toSave(p), told: p.told });
  G.toldEnter = (p) => {
    const fresh = p.level === 1 && !p.xp && !p.quests.done.length && p.quests.active.every((a) => QUESTS[a.id].spine);
    p.told = fresh ? Object.keys(NEWS) : cleanTold(G.chars.get(p.charId)?.told); p.tellAt = world.now + WAIT;
  };
  /** Два пъти в секунда за всеки герой. */
  G.toldTick = (p) => {
    if (p.told.length === Object.keys(NEWS).length || world.now < p.tellAt || p.dead || p.linger || p.combatUntil > world.now) return;
    for (const id in NEWS) if (!p.told.includes(id)) {
      p.told.push(id); if (p.level >= NEWS[id].below || NEWS[id].start && p.start !== NEWS[id].start) continue;
      const n = Object.values(NPCS).map((d) => [d, (id === 'zmeyche' ? G.canTake(p, d.id) : G.offersOf(p, d.id)).find((q) => q.startsWith(NEWS[id].quests))]).filter(([, q]) => q).sort((a, b) => !!QUESTS[b[1]].main - !!QUESTS[a[1]].main)[0]?.[0]; if (!n) continue;
      const m = NEWS[id].say({ npc: ['NPCS', n.id], poi: ['POIS', n.city] }); world.toast(p, m); world.system(p, m);
    }
  };
}
