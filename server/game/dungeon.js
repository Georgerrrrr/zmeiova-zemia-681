// Подземия: отделно копие за всяка дружина (или сам играч). Влизане, население според броя влезли, босове, излизане, изтичане.
import { INTERACT_RANGE } from './refs.js';
import { DUNGEONS, DUNGEON_LIST, DUNGEON_X, SLOTS, dungeonAt, dungeonCollider, dungeonOrigin, roomAt } from '../../shared/dungeons.js';
import { DUNGEON_GATES, heightAt, isWalkable } from '../../shared/world.js';
import { DUNGEON_SCALE, MOBS } from '../../shared/data/mobs.js';
import { inRoom, walled } from './dungeon-nav.js';
import { bucket, own, r2, within } from './util.js';
import { tx } from './text.js';

export const EMPTY_MS = 5 * 60e3;        // толкова пази празно копие
const RECLAIM_MS = 60e3;                 // няма ли свободно, най-отдавна празното се освобождава и по-рано
const LEVEL_SLACK = 3;                   // с толкова под нужното ниво още се влиза
const SIZE_MAX = 5, LEASH = 34;
const DOORWAY = 6;                       // босът се бие и с онзи, който стои на прага
/** Числата в данните са за петима; множители според броя влезли. */
const scaleOf = (def) => (def.boss ? DUNGEON_SCALE.boss : DUNGEON_SCALE.mob);

export function installDungeon(G) {
  const { world } = G, copies = new Set();
  let nextId = 1;
  G.dungeons = copies;
  const gateOf = (id) => DUNGEON_GATES.find((g) => g.id === id);
  /** Мястото пред портала горе: там се излиза и там се записва. */
  const door = (id) => { const g = gateOf(id), x = g.x + Math.sin(g.yaw) * 3, z = g.z + Math.cos(g.yaw) * 3; return { x, y: heightAt(x, z), z }; };
  G.dungeonDoor = (p) => door(p.dungeon.id);
  /** Точка под земята → пред портала ѝ; друга точка не се пипа. */
  G.dungeonOut = (o) => { if (!(o.x > DUNGEON_X)) return o; const q = dungeonAt(o.x, o.z), a = door((q?.d || DUNGEON_LIST[0]).id); return { ...o, x: a.x, y: a.y, z: a.z }; };
  G.dungeonAreas = (mob) => DUNGEON_LIST.filter((d) => d.bosses.some((b) => b.mob === mob) || d.packs.some((k) => k.mobs.includes(mob))).map((d) => { const g = gateOf(d.id); return [Math.round(g.x), Math.round(g.z), 12]; });
  G.dungeonNet = (p) => { const C = p.dungeon; return C ? { id: C.id, slot: C.slot, killed: C.killed, total: C.total, done: C.done, left: C.left } : null; };
  const tell = (C, text, kind) => { for (const p of C.members) world.toast(p, text, kind); };
  const refresh = (C) => { for (const p of C.members) world.dirty(p, 'dungeon'); };

  // ---------- копие ----------
  function create(id, slot, p) {
    const d = DUNGEONS[id], o = dungeonOrigin(id, slot);
    const C = {
      uid: nextId++, id, d, slot, o, owner: p.charId, party: p.party || null, members: new Set(), mobs: new Set(), size: 1, killed: [], total: 0, left: 0, done: false, emptyAt: world.now,
      /** Може ли мобът да се бие с тази цел: босът само около стаята си. */
      holds: (e, t) => { const q = dungeonAt(t.x, t.z); return !!q && q.d === d && q.slot === slot && (!e.boss || inRoom(e._room, q.x, q.z, DOORWAY)); },
      sees: (a, b) => !walled(a, b),
      /** Босът не прекрачва прага; изхвърлен навън, се връща свободно. */
      allows: (e, x, z) => !e.boss || !e._room || inRoom(e._room, x - o.x, z - o.z) || !inRoom(e._room, e.x - o.x, e.z - o.z),
      fit: (e) => fit(C, e, C.size),
      /** Повиканият от боса помощник е силен колкото останалите. */
      adopt: (e) => { e.lair = C; e.leash = 90; raw(e); fit(C, e, C.size); }, died: (e) => died(C, e),
    };
    const put = (mob, x, z, level, pack, room, yaw) => {
      const def = own(MOBS, mob); if (!def) return;              // данните може още да ги няма
      const e = world.ai.settle(C, def, Math.min(def.level[1], Math.max(def.level[0], level)), o.x + x, o.z + z, pack);
      e._room = room; e.leash = def.boss ? 90 : LEASH; if (yaw != null) e.yaw = yaw;
      raw(e); C.left++;
      if (def.boss) C.total++;
    };
    d.packs.forEach((k, i) => {
      const room = roomAt(d, k.x, k.z), level = Math.round(d.level[0] + (d.level[1] - d.level[0]) * i / Math.max(1, d.packs.length - 1));
      k.mobs.forEach((mob, j) => {                                // един до друг, без да влизат в стена или колона
        let x = k.x, z = k.z;
        if (k.mobs.length > 1) for (let r = 1.5; r > 0.2; r -= 0.4) { const a = i + j * Math.PI * 2 / k.mobs.length, X = k.x + Math.sin(a) * r, Z = k.z + Math.cos(a) * r; if (isWalkable(o.x + X, o.z + Z)) { x = X; z = Z; break; } }
        put(mob, x, z, level, i, room);
      });
    });
    d.bosses.forEach((b, i) => put(b.mob, b.x, b.z, d.level[1], 'b' + i, roomAt(d, b.x, b.z), b.yaw));
    copies.add(C); world.ai.lairs.add(C); return C;
  }
  function destroy(C) {
    copies.delete(C); world.ai.dropLair(C);
    for (const e of [...world.entities.values()]) if (e.kind === 'grave' && e.x > DUNGEON_X) { // торба с останала плячка: чака пред портала
      const q = dungeonAt(e.x, e.z); if (q?.d !== C.d || q.slot !== C.slot) continue;
      const at = door(C.id); e.x = at.x; e.y = at.y; e.z = at.z; world.moved(e); for (const p of world.players.values()) if (p.charId === e.owner) world.dirty(p, 'graves');
    }
  }
  const raw = (e) => { e._raw = { hp: e.maxHp, power: e.stats.power, damage: [...e.stats.weapon.damage] }; };
  /** Нагажда силата на моб към броя играчи; частта от кръвта му се пази. */
  function fit(C, e, n) {
    if (e.dead || !e._raw || e._size === n) return;
    const S = scaleOf(e.def), k = S.damage[n - 1], max = Math.round(e._raw.hp * S.hp[n - 1]), part = e.hp / e.maxHp, power = e._raw.power * k, damage = e._raw.damage.map((v) => v * k);
    e._size = n; e.maxHp = max; e.hp = Math.max(1, Math.round(max * part)); e.stats.power = power; e.stats.weapon.damage = damage;
    if (e._base) Object.assign(e._base, { hp: max, power, damage });   // гневът на боса се смята оттук
  }
  /** Влезе ли още някой, всички стават по-силни веднага; излезе ли, отслабват само онези, които не се бият. */
  function resize(C) {
    const n = Math.min(SIZE_MAX, Math.max(1, C.members.size)), up = n > C.size; C.size = n;
    for (const e of C.mobs) if (up || e.state === 'idle') fit(C, e, n);
    if (up) for (const e of world.ai.addsOf(C)) fit(C, e, n);
  }
  function died(C, e) {
    if (!C.mobs.has(e) || e._counted) return; e._counted = true; C.left--;
    if (e.def.boss) C.killed.push(e.mob);
    if (!C.done && (C.total ? C.killed.length >= C.total : C.left <= 0)) {
      C.done = true; world.emit({ k: 'dungeonDone', id: C.id, x: r2(e.x), z: r2(e.z) }, e.x, e.z);
      tell(C, tx('Подземието е прочистено! Порталът в дъното е отворен.'), 'boss');
    }
    refresh(C);
  }

  /** Копието, което се полага на играча: на дружината му, или започнатото от него или от другар преди да се съберат. */
  function copyFor(p, id) {
    let best = null, bs = -1;
    for (const C of copies) {
      if (C.id !== id) continue;
      const team = !!C.party && G.parties.has(C.party); if (team ? C.party !== p.party : !G.inPartyWith(p, C.owner)) continue;
      const s = (team ? 1e6 : 0) + C.members.size * 1000 + C.d.packs.length * 4 - C.left; if (s > bs) { bs = s; best = C; }
    }
    return best;
  }
  function freeSlot(id) {
    const all = [...copies].filter((C) => C.id === id), used = new Set(all.map((C) => C.slot));
    for (let i = 0; i < SLOTS; i++) if (!used.has(i)) return i;
    const old = all.filter((C) => !C.members.size && world.now - C.emptyAt >= RECLAIM_MS).sort((a, b) => a.emptyAt - b.emptyAt)[0];
    if (!old) return -1; destroy(old); return old.slot;
  }

  // ---------- влизане и излизане ----------
  function detach(p) {
    const C = p.dungeon; if (!C) return; p.dungeon = null; world.dirty(p, 'dungeon'); C.members.delete(p);
    resize(C); if (C.members.size) return;
    if (!C.done || !C.emptyAt) C.emptyAt = world.now;          // прочистеното не се задържа с влизане и излизане
    world.ai.calmLair(C);
  }
  /** Вика се от world.place: където и да отиде героят (дом, възраждане, админ), копието знае. */
  G.dungeonSync = (p) => { const C = p.dungeon; if (!C) return; const q = dungeonAt(p.x, p.z); if (q?.d !== C.d || q.slot !== C.slot) detach(p); };
  G.dungeonLost = detach;
  function move(p, x, z, yaw) { const pets = world.ai.petsOf(p); p.yaw = yaw; world.place(p, x, heightAt(x, z), z); world.ai.bringPets(p, pets); }
  function spotIn(C, at) {
    const x = C.o.x + at.x, z = C.o.z + at.z;
    for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28, X = x + Math.sin(a) * 1.4, Z = z + Math.cos(a) * 1.4; if (isWalkable(X, Z)) return { x: X, z: Z }; }
    return { x, z };
  }
  G.dungeonSpawn = (p) => { const C = p.dungeon, s = spotIn(C, C.d.spawn); return { ...s, y: heightAt(s.x, s.z) }; };
  /** Вкарва играча без проверка за ниво и място (админ); at: местна точка. → false, ако няма свободно копие. */
  G.dungeonJoin = (p, id, at) => {
    let C = copyFor(p, id);
    if (!C) { const slot = freeSlot(id); if (slot < 0) return false; C = create(id, slot, p); }
    G.horoStop(p); G.dismount(p); G.tradeStop(p); G.duelStop(p); world.combat.setAttack(p, false); world.combat.cancelCast(p);
    if (p.dungeon !== C) { detach(p); p.dungeon = C; C.members.add(p); }
    if (p.party && !G.parties.has(C.party)) C.party = p.party;
    if (!C.done) C.emptyAt = 0; p.target = null; p.poi = undefined; world.dirty(p, 'dungeon', 'target');
    const s = spotIn(C, at || C.d.spawn); move(p, s.x, s.z, C.d.spawn.yaw); resize(C);
    world.emit({ k: 'dungeonIn', id: p.id, dungeon: id }, p.x, p.z); return true;
  };
  G.on('dungeonEnter', { state: 'game' }, (s, m) => {
    const p = s.player, d = own(DUNGEONS, m.id); if (!d || p.dungeon) return;
    if (!within(p, gateOf(d.id), INTERACT_RANGE + 1)) return s.error(tx('Твърде далеч си.'));
    if (p.combatUntil > world.now) return s.error(tx('Не може по време на бой.'));
    if (p.level < d.level[0] - LEVEL_SLACK) return s.error(tx('Порталът не те пуска. Върни се на ниво {level}.', { level: d.level[0] - LEVEL_SLACK }));
    if (!(s.gateB ||= bucket(0.5, 4))(world.now)) return s.error(tx('Изчакай малко.'), 'rate');
    if (!G.dungeonJoin(p, d.id)) return s.error(tx('Подземието е пълно с други дружини. Опитай пак след малко.'));
    if (p.dungeon.done) world.toast(p, tx('Това подземие вече е прочистено. Враговете се връщат, след като стои празно {n} минути.', { n: EMPTY_MS / 60e3 }), 'info');
    else if (p.level < d.level[0]) world.toast(p, tx('Внимавай: враговете тук са за нива {level}–{level2}.', { level: d.level[0], level2: d.level[1] }), 'error');
  });
  G.dungeonExit = (p) => { const at = door(p.dungeon.id), g = gateOf(p.dungeon.id); p.target = null; world.dirty(p, 'target'); world.combat.setAttack(p, false); world.combat.cancelCast(p); move(p, at.x, at.z, g.yaw); };
  G.on('dungeonLeave', { state: 'game' }, (s) => {
    const p = s.player, C = p.dungeon; if (!C) return;
    const near = (o) => Math.hypot(p.x - C.o.x - o.x, p.z - C.o.z - o.z) <= INTERACT_RANGE + 1;
    if (!near(C.d.exit) && !(C.done && near(C.d.out2))) return s.error(tx('Твърде далеч си от изхода.'));
    G.dungeonExit(p);
  });

  /** Стена по пътя на крачката? Краят иска място за тялото, междинните точки само под. */
  G.dungeonBlocks = (p, m) => {
    if (!(p.x > DUNGEON_X) && !(m.x > DUNGEON_X)) return false;
    if (!p.dungeon || dungeonCollider(m.x, m.z, 0.25)) return true;
    const n = Math.ceil(Math.hypot(m.x - p.x, m.z - p.z) / 0.5);
    for (let i = 1; i < n; i++) if (dungeonCollider(p.x + (m.x - p.x) * i / n, p.z + (m.z - p.z) * i / n, 0.05)) return true;
    return false;
  };
  /** Веднъж в секунда: празните копия изтичат. */
  G.dungeonTick = () => { for (const C of [...copies]) if (!C.members.size && world.now - C.emptyAt >= EMPTY_MS) destroy(C); };
}
