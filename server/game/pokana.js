// Дошъл по покана през браузъра: след първите си 30 минути отива при приятеля, който го е поканил, и двамата са в една дружина.
// Кой кани, казва само подписаната врата (server/vrata.js). Поканата не дава вход, права или предмети; пътят се предлага веднъж.
import { inSafeZone } from '../../shared/world.js';
import { landAt, isRisky } from '../../shared/lands.js';
import { QUESTS } from '../../shared/data/index.js';
import { tx } from './text.js';

const KEEP_MS = 14 * 864e5, AGAIN_MS = 5 * 60e3, ASK_MS = 60e3;
export function installPokana(G) {
  const { world } = G;
  /** Вика се след вход. Името на канещия е от списъка с приятели; „Име#2“ там е друг човек с името, затова за него няма среща. */
  G.pokanaLogin = (s) => {
    const acc = s.account, by = typeof s.by === 'string' ? s.by.normalize('NFC').toLowerCase() : ''; if (!G.official || !by || by === acc.key || acc.kani?.by === by) return;
    const host = G.accounts.get(by); if (host?.app && host.appUser === by) acc.kani = { by, at: world.now };
  };
  /** Канещият, ако поканата още важи и той е в играта сега; гледа се и дали акаунтът е същият, а не нов със същото име. */
  const hostOf = (acc) => { const k = acc.kani, h = G.accounts.get(k.by); return h && h.created <= k.at ? G.online.get(k.by)?.player || null : null; };
  const busy = (p) => p.dead || p.dungeon || p.ride || p.polet || p.linger || p.fly || p.trade || p.duel;
  const past = (p) => { const done = p.quests.done; return !p.quests.active.some((q) => QUESTS[q.id]?.spine) && (done.includes('q_n_polet') || !done.includes('q_n_rog')); };
  function step(s) {
    const p = s.player, acc = s.account, k = acc?.kani; if (!p || !k) return; if (world.now - k.at > KEEP_MS) { delete acc.kani; return; }
    const q = hostOf(acc); if (!q || q === p) return;
    if (!s.kaniTold) { s.kaniTold = true; world.system(q, tx('{name} дойде по твоята покана.', { name: p.name })); if (!past(p)) world.system(p, tx('{name} е в играта. След първите ти мигове ще можеш да отидеш при него.', { name: q.name })); }
    if (busy(p) || p.combatUntil > world.now || !past(p) || s.kaniAt > world.now) return;
    if (busy(q)) return; s.kaniAt = world.now + AGAIN_MS;
    if (!inSafeZone(q.x, q.z) && isRisky(landAt(q.x, q.z), p.lands || [], p.level)) return world.system(q, tx('{name} иска да дойде при теб, но там е опасно за него. Влез в някое селище.', { name: p.name }));
    s.kaniAsk = { id: q.charId, until: world.now + ASK_MS }; world.send(p, { t: 'pokana', from: q.name });
  }
  G.pokanaTick = () => { for (const s of G.online.values()) step(s); };
  const free = (p, q) => !busy(p) && !busy(q) && p.combatUntil <= world.now && past(p) && (inSafeZone(q.x, q.z) || !isRisky(landAt(q.x, q.z), p.lands || [], p.level));
  /** Гостът иска (без yes), канещият пуска (yes): картичката с покана може да е стигнала и до непознат. */
  G.on('pokana', { state: 'game' }, (s, m) => {
    if (m.yes === true) return come(s);
    const p = s.player, a = s.kaniAsk; s.kaniAsk = null; if (!a || a.until < world.now || !s.account.kani) return s.error(tx('Поканата е изтекла.'));
    const q = hostOf(s.account); if (!q || q.charId !== a.id) return s.error(tx('Този, който те покани, вече не е в играта.'));
    if (!free(p, q)) { s.kaniAt = world.now + 30e3; return s.error(tx('Сега не може. Опитай пак след малко.')); }
    q.kaniGost = { key: s.account.key, id: p.charId, until: world.now + ASK_MS }; world.send(q, { t: 'pokana', from: p.name, gost: true }); s.kaniAt = world.now + 30 * 60e3; world.system(p, tx('Попитах {name} дали да дойдеш.', { name: q.name }));
  });
  function come(h) {
    const q = h.player, a = q.kaniGost; q.kaniGost = null; if (!a || a.until < world.now) return h.error(tx('Поканата е изтекла.'));
    const s = G.online.get(a.key), p = s?.player; if (!p || p.charId !== a.id || !s.account.kani || hostOf(s.account) !== q) return h.error(tx('Гостът вече не е в играта.'));
    if (!free(p, q)) { s.kaniAt = world.now + 30e3; return h.error(tx('Сега не може. Опитай пак след малко.')); }
    G.dismount(p); world.combat.cancelCast(p); world.combat.setAttack(p, false); const at = G.findSpot(q.x, q.z); world.place(p, at.x, at.y, at.z);
    delete s.account.kani; G.partyJoin(q, p); world.system(q, tx('{name} е при теб.', { name: p.name }));
  }
}
