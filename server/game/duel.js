// Двубой: покана, отброяване, бой до 1 живот. Никой не умира и нищо не се губи; работи и между хора от една дружина, и в селище.
import { bucket, within } from './util.js';
import { tx } from './text.js';

const ASK_RANGE = 20, ASK_MS = 30e3, COUNT_MS = 3000, ARENA = 45, MAX_MS = 10 * 60e3;

export function installDuel(G) {
  const { world } = G;
  const here = (p) => p && !p.dead && !p.linger && world.players.get(p.id) === p;
  const fit = (a, b) => a !== b && here(a) && here(b) && within(a, b, ASK_RANGE) && a.combatUntil <= world.now && b.combatUntil <= world.now && !a.duel && !b.duel && !a.ride && !b.ride && !a.yz && !b.yz;

  /** Двамата играчи в един двубой, който вече е почнал? */
  world.dueling = (a, b) => !!a && !!b && a !== b && !!a.duel && a.duel === b.duel && world.now >= a.duel.start;
  /** Последният удар от противника не убива: остава 1 живот и двубоят свършва. */
  world.duelSave = (p, by) => { if (!world.dueling(p, by)) return false; const D = p.duel; if (!D.lost) D.lost = p; return true; };

  /** lost: победеният или null при равен. */
  function end(D, lost) {
    if (D.a.duel === D) D.a.duel = null; if (D.b.duel === D) D.b.duel = null;
    for (const [p, q] of [[D.a, D.b], [D.b, D.a]]) {
      world.combat.duelOver(p, q);
      world.send(p, { t: 'duelEnd', with: { id: q.id, name: q.name }, won: lost ? lost !== p : null });
    }
    if (!lost) return;
    const won = lost === D.a ? D.b : D.a;
    for (const e of world.players.values()) if (within(e, won, 60)) world.system(e, tx('{a} победи {b} в двубой.', { a: won.name, b: lost.name }));
  }
  G.duelStop = (p) => { p.duelAsk = null; if (p.duel) end(p.duel, p.duel.lost || (world.now >= p.duel.start ? p : null)); };
  G.duelTick = (p) => {
    const D = p.duel; if (!D) return;
    if (D.lost) return end(D, D.lost);
    if (!here(p)) return G.duelStop(p);
    if (Math.hypot(p.x - D.x, p.z - D.z) > ARENA) { // излезе от мястото: 5 секунди да се върне
      if (!p.duelOut || p.duelOut.D !== D) { p.duelOut = { D, at: world.now }; world.toast(p, tx('Върни се при противника, иначе губиш двубоя!'), 'error'); } else if (world.now - p.duelOut.at > 5000) end(D, world.now >= D.start ? p : null);
    } else p.duelOut = null;
    if (p.duel === D && world.now - D.start > MAX_MS) end(D, null);
  };

  G.on('duel', { state: 'game' }, (s, m) => {
    const p = s.player, now = world.now;
    if (m.op === 'ask') {
      const q = typeof m.id === 'string' ? world.players.get(m.id) : null;
      if (!q || q === p) return;
      if (!within(p, q, ASK_RANGE)) return s.error(tx('Твърде далеч си.'));
      if (!fit(p, q)) return s.error(tx('Сега не е време за двубой.'));
      if (q.duelAsk && q.duelAsk.until > now && q.duelAsk.from !== p || !(s.duelB ||= bucket(0.3, 3))(now)) return s.error(tx('Изчакай малко.'));
      q.duelAsk = { from: p, until: now + ASK_MS }; world.send(q, { t: 'duelAsk', from: p.name, id: p.id });
      return world.system(p, tx('Предизвика {name} на двубой.', { name: q.name }));
    }
    if (m.op === 'yes' || m.op === 'no') {
      const ask = p.duelAsk; p.duelAsk = null;
      if (!ask || ask.until < now) return m.op === 'yes' ? s.error(tx('Поканата е изтекла.')) : undefined;
      const q = ask.from; if (m.op === 'no') return world.system(q, tx('{name} отказа двубоя.', { name: p.name }));
      if (!fit(p, q)) return s.error(tx('Сега не е време за двубой.'));
      G.tradeStop(p); G.tradeStop(q); q.duelAsk = null;
      const D = { a: q, b: p, start: now + COUNT_MS, x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, lost: null }; p.duel = q.duel = D;
      for (const [a, b] of [[p, q], [q, p]]) world.send(a, { t: 'duel', with: { id: b.id, name: b.name }, start: D.start });
      return;
    }
    if (m.op === 'stop') G.duelStop(p);
  });
}
