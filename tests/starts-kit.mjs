// Помощник за тестовете на началата: истинската игра в паметта и един играч.
import { createGame } from '../server/game/game.js';
import { heightAt } from '../shared/world.js';

const PASS = 'tri-dumi-tuk1';
export function world(json = null) {
  let t = 1_700_000_000_000; const store = { json }, log = [];
  const game = createGame({ spine: false, now: () => t, storage: { load: () => store.json && JSON.parse(store.json), save: (d) => { store.json = JSON.stringify(d); }, hash: (p) => 'h:' + p, verify: (p, s) => s === 'h:' + p } }), conn = game.connect((o) => log.push(JSON.parse(JSON.stringify(o))), { ip: 'x' });
  const w = { game, log, json: () => store.json, last: (k) => log.findLast((m) => m.t === k), send: (m) => { t += 1000; conn.receive(m); }, me: () => [...game.world.players.values()].find((p) => !p.bot),
    run(ms) { for (let i = 0; i < ms; i += 50) { t += 50; for (const p of game.world.players.values()) if (!p.dead) p.hp = p.maxHp; game.tick(); } },
    at(x, z) { const p = w.me(); game.world.place(p, x, heightAt(x, z), z); p.sync = null; },
    npc(id) { const e = [...game.world.entities.values()].find((o) => o.npc === id); w.at(e.x + 1, e.z); return e; },
    login(user, id) { w.send({ t: 'auth', mode: 'login', user, pass: PASS }); w.send({ t: 'enter', charId: id }); } };
  return w;
}
const NAMES = { bulgar: 'Крум', slav: 'Радой', thracian: 'Ситалк', romei: 'Лъв', zmey: 'Огнян', samodiva: 'Росна' };
/** Нов герой от този род влиза в света. */
export function enterHero(w, race) {
  if (!w.user) { w.user = true; w.send({ t: 'auth', mode: 'register', user: 'igrach', pass: PASS }); }
  w.send({ t: 'createChar', name: NAMES[race], race, classId: 'warrior', look: { sex: 'm' } }); const c = w.last('chars').chars.find((x) => x.race === race); w.send({ t: 'enter', charId: c.id }); return w.me();
}
/** Донесен герой, както идва от компютъра на играча. */
export const hero = (o) => ({ v: 2, uid: 'a'.repeat(32), rev: 1, name: 'Крум', race: 'bulgar', classId: 'warrior', level: 51, ...o });
