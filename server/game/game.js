// Ядро на играта: свят, сесии, движение, снимки. Без node и DOM: върви и в браузъра (соло).
import { isNight, BREATH_MS, MOUNT_CAST_MS, TICK_HZ, SNAP_HZ, VIEW_RADIUS, MAX_LEVEL, SPEED, STAMINA, DODGE, INTERACT_RANGE, POIS_, CITIES_, startOf } from './refs.js';
import { heightAt, footAt, rockStops, waterAt, inBounds, inSafeZone, isWalkable, regionAt, slopeAt, MAX_WALK_SLOPE } from '../../shared/world.js';
import { deriveStats, xpForLevel, mobXp, partyXp, fallHurt } from '../../shared/formulas.js';
import { perk } from '../../shared/data/races.js';
import { ITEMS } from '../../shared/data/items.js';
import { NPCS } from '../../shared/data/npcs.js';
import { CLASSES } from '../../shared/data/classes.js';
import { AURAS } from '../../shared/data/auras.js';
import { Grid, bucket, isNum, r2, randInt, within, dist2, wrapAngle, newUid, HEX_UID } from './util.js';
import { createCombat } from './combat.js';
import { createAI } from './ai.js';
import { installAccounts, abilitiesOf, knowsAbility } from './accounts.js';
import { installQuests } from './quests.js';
import { installAdmin } from './admin.js';
import { installHoro } from './horo.js';
import { HORO_MS } from '../../shared/horo.js';
import { installRide, RIDE_BUSY } from './ride.js';
import { installEzda } from './ezda.js';
import { installDungeon } from './dungeon.js';
import { inDungeon, DUNGEON_X } from '../../shared/dungeons.js';
import { FLY_SPEED, FLY_TOP } from '../../shared/constants.js';
import { installItems, SADDLE } from './items.js';
import { installGather } from './gather.js';
import { installLoot } from './loot.js';
import { installTrade } from './trade.js';
import { installDuel } from './duel.js';
import { installDive } from './dive.js';
import { refundStructs, stampHeroes, stretchHeroes, freshTalents } from './migrate.js';
import { installHeroes } from './heroes.js';
import { installLands } from './lands.js';
import { installTold } from './told.js';
import { installZmeyche } from './zmeyche.js';
import { installSocial } from './social.js';
import { installPokana } from './pokana.js';
import { installRod } from './rod.js';
import { cleanItems, merge } from './inventory.js';
import { tx } from './text.js';
import { createLedger } from './ledger.js';

const ANIMS = new Set(['idle', 'walk', 'run', 'sprint', 'jump', 'swim', 'dive', 'block', 'sit', 'ride', 'dance', 'chop', 'mine', 'pick']);
const FAR = 60 * 60;                   // отвъд 60 м стига половината честота
const JUMP_MS = 700;                   // един скок (0.75 сек във въздуха) се плаща веднъж
const LINGER_MS = 8000;                // излезе ли по време на бой, героят остава толкова в света
const REFUND_MS = 365 * 24 * 3600e3;   // вързопът със старите вещи чака една година
const SYNC_RADIUS = 3, SYNC_MS = 1000; // след телепорт чакаме клиента да потвърди мястото

/** official: официален свят. Героите живеят само тук: донесени от играча не се приемат и снимки не се пращат. */
/** onPlayer(вид 'in'|'out', име, пробен ли е, истински, пробни): за дневника на официалния сървър. */
export function createGame({ storage, now, spine = true, official = false, owner = null, onPlayer = null, onTest = null, onLedger = null, onAlarm = null, chance = Math.random }) {
  const ledger = onLedger ? createLedger({ now: () => world.now, write: onLedger, alarm: onAlarm || undefined }) : null; // само официалният свят
  const data = storage.load() || {};
  const grids = { ents: new Grid(32) };
  const handlers = new Map(), sessions = new Set();
  let events = [], tickNo = 0, seq = 0, lastWarn = 0;

  const world = {
    now: now(), dt: 1 / TICK_HZ, entities: new Map(), players: new Map(), structures: new Map(), combat: null, ai: null,
    nextId: 1, newId: () => 'e' + world.nextId++,
    nearby: (x, z, r, filter) => grids.ents.query(x, z, r, filter, 3),
    add(e) { world.entities.set(e.id, e); if (e.kind === 'player') world.players.set(e.id, e); grids.ents.put(e); return e; },
    remove(id) { const e = world.entities.get(id); if (!e) return; world.entities.delete(id); world.players.delete(id); grids.ents.del(e); },
    moved: (e) => grids.ents.put(e),
    emit(ev, x, z) { events.push({ ev, x, z, all: false }); },
    emitAll(ev) { events.push({ ev, x: 0, z: 0, all: true }); },
    send(p, msg) { p.session?.send(msg); },
    /** Видимият текст идва от tx(...). */
    toast(p, { text, k, v }, kind = 'info') { world.send(p, { t: 'toast', text, k, v, kind }); },
    system(p, { text, k, v }) { world.send(p, { t: 'chat', ch: 'system', text, k, v }); },
    dirty(p, ...keys) { if (!p?.dirtyKeys) return; for (const k of keys) { p.dirtyKeys.add(k); if (ledger && (k === 'gold' || k === 'inventory' || k === 'equipment' || k === 'bags')) ledger.touch(p); } },
    /** dash: набег; клиентът изиграва пътя, вместо да се появи на новото място. */
    place(p, x, y, z, dash) {
      G.horoStop?.(p);
      p.x = x; p.y = y; p.z = z; grids.ents.put(p); G.dungeonSync?.(p);
      p.budget = SYNC_RADIUS; p.lastMove = world.now; p.airAt = 0; p.fallTop = null; resync(p, dash);
    },
    recalc, gainXp, onMobKilled, onPlayerDied,
  };

  const NOBODY = { send() {}, error() {} }; // сесия на герой, чийто играч си е тръгнал
  const G = { chance, spine,
    world, storage, grids, official, onTest, owner: official ? owner : null, /* () → {name, at} | null */ npcByDef: new Map(), byChar: new Map(), refunds: new Map(),
    accounts: new Map(), chars: new Map(), names: new Map(), meta: { nextChar: data.nextChar || 1, worldId: HEX_UID(data.worldId) ? data.worldId : newUid() }, // worldId: по него приложението помни какво е отговорил играчът за този свят
    on: (t, opts, fn) => handlers.set(t, { ...opts, fn }),
  };
  for (const a of data.accounts || []) G.accounts.set(a.key, a);
  const grown = [stretchHeroes, freshTalents].map((f) => f(data.chars || [])).includes(true), stamped = stampHeroes(data.chars || [], storage.heroUid) || grown || (!!data.chars && !HEX_UID(data.worldId));
  for (const c of data.chars || []) { G.chars.set(c.id, c); G.names.set(c.name.toLowerCase(), c.id); }

  /** Връща клиента там, където е според сървъра, и чака потвърждение. */
  function resync(p, dash) {
    p.sync = { x: p.x, y: p.y, z: p.z, at: world.now };
    world.send(p, { t: 'correct', x: r2(p.x), y: r2(p.y), z: r2(p.z), ...(dash ? { dash } : {}) });
  }

  // ---------- характеристики, опит, смърт ----------
  function recalc(p) {
    const s = deriveStats(p), old = p.maxHp;
    for (const a of p.auras) {
      const add = Object.hasOwn(AURAS, a.aura) && AURAS[a.aura].add;
      if (add) for (const k in add) if (typeof s[k] === 'number') s[k] += add[k] * (a.stacks || 1);
    }
    p._tal = null; p._mods = null;         // сметките на боя от таланти и аури
    p.stats = s; p.maxHp = Math.max(1, s.maxHp); p.maxRes = s.maxRes; p.maxStamina = s.maxStamina;
    if (old && p.hp > p.maxHp) p.hp = p.maxHp;
    if (p.res > p.maxRes) p.res = p.maxRes;
    if (p.stamina > p.maxStamina) p.stamina = p.maxStamina;
    world.dirty(p, 'stats', 'hp', 'maxHp', 'res', 'maxRes', 'stamina', 'maxStamina');
  }
  /** След ново ниво или промяна в талантите: новите умения сами кацат на лентата, забравените падат от нея. */
  G.syncAbilities = (p) => {
    for (const id of p.knew) if (!knowsAbility(p, id)) {
      p.knew.delete(id); p.bar = p.bar.map((b) => (b === id ? null : b));
      if (p._queued?.ability === id) p._queued = null;
      if (p.cast?.ability === id) world.combat.cancelCast(p);
      world.dirty(p, 'bar');
    }
    for (const id of abilitiesOf(p)) if (!p.knew.has(id) && knowsAbility(p, id)) {
      p.knew.add(id); const free = p.bar.indexOf(null);
      if (!p.bar.includes(id) && free >= 0) p.bar[free] = id;
      world.dirty(p, 'bar'); world.toast(p, tx('Ново умение: {ability}', { ability: ['ABILITIES', id] }), 'level');
    }
  };
  function gainXp(p, n) {
    n = Math.round(n);
    if (!(n > 0) || p.level >= MAX_LEVEL) return;
    p.xp += n; let up = false;
    while (p.level < MAX_LEVEL && p.xp >= xpForLevel(p.level)) { p.xp -= xpForLevel(p.level); p.level++; up = true; }
    if (p.level >= MAX_LEVEL) p.xp = 0;
    world.dirty(p, 'xp');
    if (!up) return;
    recalc(p);
    if (!p.dead) { p.hp = p.maxHp; p.stamina = p.maxStamina; if (!isRage(p)) p.res = p.maxRes; }
    G.syncAbilities(p);
    p.questVer++;
    world.dirty(p, 'level', 'xpNext', 'talentPoints', 'bar');
    world.emit({ k: 'level', id: p.id, level: p.level }, p.x, p.z);
    world.toast(p, tx('Достигна ниво {level}!', { level: p.level }), 'level');
  }
  const isRage = (p) => CLASSES[p.classId].resource === 'rage';

  function onMobKilled(mob, credited) {
    const def = mob.def, list = (credited || []).filter((p) => p && world.players.has(p.id));
    if (!def || !list.length || mob.escort) return;
    const n = list.length;
    for (const p of list) {
      const xp = p.level >= MAX_LEVEL ? 0 : Math.round(mobXp(def.xp || 0, mob.level, p.level) * (mob.xpRate ?? 1) * partyXp(list.filter((q) => world.sameParty(p, q)).length)); // опитът не се дели
      const gold = Math.round(randInt(def.gold?.[0] || 0, def.gold?.[1] || 0) * (def.boss ? 1 : 1 / n));
      const items = G.rollLoot(def.loot); // всеки хвърля за себе си: никой не краде плячка
      const hide = items.find((q) => q.item === 'hide' || q.item === 'thick_hide'); if (hide && Math.random() < perk(p.race, 'extraHide', 0)) hide.qty++;
      G.leaveLoot(mob, p, items, gold); // чака в трупа
      if (xp) world.send(p, { t: 'loot', items: [], gold: 0, xp });
      G.questEvent(p, 'kill', mob.mob); if (xp || p.level >= MAX_LEVEL) G.zmeyDid(p, 'kill');
      gainXp(p, xp);
    }
    if (def.boss) for (const p of mob.lair ? mob.lair.members : world.players.values()) world.toast(p, tx('{mob} е повален от {names}!', { mob: ['MOBS', def.id], names: list.map((q) => q.name).join(', ') }), 'boss');
  }
  function onPlayerDied(p, killer) {
    p.diedAt = world.now; p.sync = null; G.dismount(p); G.tradeStop(p); G.duelStop(p);
    world.dirty(p, 'dead', 'hp');
    G.markFall(p);
    if (killer?.kind === 'player' && killer !== p) return; // при двубой нищо не се губи
    world.wear(p, 8); // вещите остават при героя; картата помни само мястото
  }

  // ---------- места ----------
  /** Свободно място близо до точка (не в стена, не във вода). */
  G.findSpot = (x, z) => {
    for (let r = 4; r < 60; r += 3) for (let i = 0, a = Math.random() * 7; i < 8; i++, a += Math.PI / 4) {
      const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (isWalkable(px, pz)) return { x: px, y: heightAt(px, pz), z: pz };
    }
    return { x, y: heightAt(x, z), z };
  };
  const pois = Object.values(POIS_);
  G.poiAt = (p) => { let best = null; for (const o of pois) if (within(p, o, o.radius) && !(p.y < o.up) && (!best || o.radius < best.radius)) best = o; return best; };
  const respawnPoint = (p) => {
    let best = CITIES_[0], bd = Infinity;
    for (const c of CITIES_) if (dist2(p, c) < bd) { bd = dist2(p, c); best = c; }
    return G.findSpot(best.x, best.z);
  };

  // ---------- SELF ----------
  const netAuras = (e) => e.auras.map((a) => ({ aura: a.aura, until: a.until, stacks: a.stacks || 1, src: a.src }));
  const netCast = (c) => (c ? { ability: c.ability, start: c.start, end: c.end, kick: !!c.kick } : null);
  const SELF = {
    id: (p) => p.id, charId: (p) => p.charId, name: (p) => p.name, race: (p) => p.race, classId: (p) => p.classId, look: (p) => p.look,
    mounted: (p) => p.mounted, sheathed: (p) => !!p.sheathed, visited: (p) => p.visited, discovered: (p) => [...p.discovered], profs: (p) => p.profs, region: (p) => p.region,
    gear: (p) => Math.ceil(p.gear), level: (p) => p.level, xp: (p) => p.xp, xpNext: (p) => xpForLevel(p.level), gold: (p) => p.gold,
    hp: (p) => Math.ceil(p.hp), maxHp: (p) => p.maxHp, res: (p) => Math.round(p.res), maxRes: (p) => p.maxRes, stamina: (p) => Math.round(p.stamina), maxStamina: (p) => p.maxStamina,
    stats: (p) => p.stats, x: (p) => r2(p.x), y: (p) => r2(p.y), z: (p) => r2(p.z), dead: (p) => p.dead, combat: (p) => p.combatUntil > world.now, rested: (p) => p.rested,
    inventory: (p) => p.inventory, bags: (p) => p.bags, baseSlots: (p) => p.baseSlots, breath: (p) => G.breathOf(p), equipment: (p) => p.equipment, foods: (p) => p.foods, cooldowns: (p) => p.cooldowns, attacking: (p) => !!p.attacking, gcdUntil: (p) => p.gcdUntil,
    quests: (p) => p.quests, lands: (p) => p.lands, talents: (p) => p.talents, talentPoints: (p) => G.talentPoints(p), bar: (p) => p.bar,
    auras: netAuras, cast: (p) => (p.mountAt ? { ability: 'mount', start: p.mountAt - (p.mountMs || MOUNT_CAST_MS), end: p.mountAt } : p.pick ? { ability: 'gather', start: p.pick.start, end: p.pick.end } : netCast(p.cast)), blessAt: (p) => (p.ring ? p.horoFrom + HORO_MS : 0), bind: (p) => G.homeOf(p), start: (p) => p.start, seen: (p) => p.seen || '', ride: (p) => (p.ride && !p.ride.polet ? p.ride : null), polet: (p) => (p.ride?.polet ? { t0: p.ride.t0, ms: p.ride.ms } : null), zmeyche: (p) => G.zmeySelf(p), yz: (p) => p.yz || 0, kaca: (p) => p.kaca || 0, yaytse: (p) => p.yaytse || null, put: (p) => p.put || null, den: (p) => G.denSelf(p), rod: (p) => G.rodSelf(p), spomen: (p) => (p.spomen ? { id: p.spomen.id, t: p.spomen.t } : null), dungeon: (p) => G.dungeonNet(p), graves: (p) => G.gravesOf(p), god: (p) => !!p.god, fly: (p) => !!p.fly, horo: (p) => p.horo || null, horoHeat: (p) => (p.ring && p.horoHeat) || null, pvp: (p) => p.pvp, target: (p) => p.target,
  };
  const SELF_KEYS = Object.keys(SELF);
  const selfOf = (p, keys = SELF_KEYS) => { const o = {}; for (const k of keys) if (Object.hasOwn(SELF, k)) o[k] = SELF[k](p); return o; };

  // ---------- влизане и излизане ----------
  G.enterWorld = (s, d) => {
    const { savedHp, savedRes, wasDead, ...rest } = d;
    const p = {
      id: world.newId(), kind: 'player', ...rest, session: s, dirtyKeys: new Set(), known: new Map(), questVer: 1, evFrom: 0,
      anim: 'idle', auras: (rest.auras || []).map((a) => ({ ...a })), cast: null, target: null, dead: false, combatUntil: 0, gcdUntil: 0, attacking: false, nextSwing: 0, blocking: false, dodgeUntil: 0,
      mounted: false, yz: 0, nk: null, kaca: 0, mir: 0, mountAt: 0, pick: null, rested: false, dungeon: null, party: null, invite: null, sync: null, budget: 3, lastMove: world.now, jumpUntil: 0, sprintPaid: 0, linger: 0, airAt: 0, airY: 0, trade: null, tradeAsk: null, breathLeft: BREATH_MS * perk(rest.race, 'breath'), fallTop: null, riseBudget: 1, region: '', hp: 1, maxHp: 0, res: 0, stamina: 0,
    };
    G.landsEnter(p); G.toldEnter(p); G.zmeyEnter(p);
    p.knew = new Set(abilitiesOf(p).filter((a) => knowsAbility(p, a)));
    p.bar = p.bar.map((b) => (typeof b === 'string' && (b.startsWith('item:') ? G.itemOk(b.slice(5)) : knowsAbility(p, b)) ? b : null));
    recalc(p);
    p.hp = Math.max(1, Math.min(p.maxHp, savedHp ?? p.maxHp)); p.res = isRage(p) ? 0 : Math.min(p.maxRes, savedRes ?? p.maxRes); p.stamina = p.maxStamina;
    if (wasDead || !isNum(p.x) || !isNum(p.z) || !inBounds(p.x, p.z) || inDungeon(p.x)) {
      if (!isNum(p.x) || !isNum(p.z)) { const c = POIS_[startOf(p).id]; p.x = c.x; p.z = c.z; }
      Object.assign(p, pickXYZ(respawnPoint(p))); if (wasDead) p.hp = Math.ceil(p.maxHp / 2);
    }
    { // релефът може да се е променил от последния запис: никой не влиза под земята, във въздуха или на отвесна скала
      if (slopeAt(p.x, p.z) > MAX_WALK_SLOPE) Object.assign(p, pickXYZ(G.findSpot(p.x, p.z)));
      const ground = heightAt(p.x, p.z), floor = Math.max(ground, waterAt(p.x, p.z) - 1.25); if (!isNum(p.y) || p.y < ground || p.y > floor + 3) p.y = floor;
    }
    p.region = regionAt(p.x, p.z);
    p.rested = isRested(p); if (p.rested) recalc(p);
    s.player = p; ledger?.enter(p); world.add(p); G.byChar.set(p.charId, p); G.partyEnter(p); G.refreshQuests(p, true);
    welcome(s, p); G.zmeyWelcome(p); G.payRefund(p); told('in', p);
    for (const q of world.players.values()) if (q !== p) world.system(q, tx('{name} влезе в играта.', { name: p.name }));
  };
  function welcome(s, p) {
    p.evFrom = events.length; p.dirtyKeys.clear();
    s.send({ t: 'welcome', id: p.id, time: world.now, you: { ...selfOf(p), yaw: p.yaw }, down: [...G.down.keys()], structs: [], online: world.players.size, admin: s.admin || s.owner });
  }
  const pickXYZ = ({ x, y, z }) => ({ x, y, z });
  G.leaveWorld = (s) => {
    const p = s.player; if (!p) return;
    world.combat.setAttack(p, false); world.combat.setBlock(p, false); world.combat.cancelCast(p);
    G.tradeStop(p); G.duelStop(p); G.ezdaOff(p); world.ai.stopEscort?.(p); G.heroPack(p, true); s.player = null;
    if (p.dead || p.combatUntil <= world.now) return removePlayer(p);
    // бягство от бой: героят остава без стопанин и може да загине
    p.session = NOBODY; p.linger = world.now + LINGER_MS; p.anim = 'idle'; p.mountAt = 0; p.pick = null; p.sync = null;
    s.send({ t: 'toast', ...tx('Героят ти е в бой и остава в света още {n} секунди.', { n: LINGER_MS / 1000 }), kind: 'error' });
  };
  /** Стопанинът се върна навреме: поема същия герой, както го е заварил. */
  G.resumePlayer = (s, p) => {
    p.session = s; s.player = p; p.linger = 0; p.known = new Map(); p.lastMove = world.now; p.airAt = 0;
    G.partyEnter(p); welcome(s, p);
  };
  G.removePlayer = removePlayer;
  const bots = () => { let n = 0; for (const p of world.players.values()) if (p.bot) n++; return n; };
  const told = (kind, p) => { if (onPlayer) { const b = bots(); try { onPlayer(kind, p.name, !!p.bot, world.players.size - b, b); } catch (e) { warn('дневника', e); } } };
  function removePlayer(p) {
    G.horoStop(p); if (p.linger) G.heroPack(p, true); // какво е станало, докато е бил без стопанин
    if (!p.bot) G.chars.set(p.charId, G.toSave(p)); G.dungeonLost(p);
    world.remove(p.id); G.byChar.delete(p.charId); G.partyLeaveWorld(p); told('out', p);
    for (const q of world.players.values()) world.system(q, tx('{name} напусна играта.', { name: p.name }));
  }

  // ---------- движение ----------
  G.on('move', { state: 'game' }, (s, m) => {
    const p = s.player, t = world.now; if (p.ride) return; // возят го
    if (!isNum(m.x) || !isNum(m.y) || !isNum(m.z) || !isNum(m.yaw)) return; p.loading = 0;
    if (p.sync) { // стари съобщения отпреди телепорта не важат
      if (Math.hypot(m.x - p.sync.x, m.z - p.sync.z) > SYNC_RADIUS) { if (t - p.sync.at > SYNC_MS) resync(p); return; }
      p.sync = null;
    }
    if (p.yz) return G.ezdaMove(p, m, resync);
    if (p.fly) { // админ (admin.js): скоростта е ограничена само колкото картата да смогва
      const dt = Math.min(1, (t - p.lastMove) / 1000); p.budget = Math.min(FLY_SPEED, p.budget + FLY_SPEED * dt); p.lastMove = t; const d = Math.hypot(m.x - p.x, m.z - p.z);
      if (d > p.budget + 2 || m.x > DUNGEON_X || !inBounds(m.x, m.z)) return resync(p);
      p.budget -= d; p.x = m.x; p.z = m.z; p.y = Math.min(FLY_TOP, Math.max(m.y, heightAt(m.x, m.z))); p.yaw = wrapAngle(m.yaw); p.anim = 'idle'; p.airAt = 0; p.fallTop = null; grids.ents.put(p); return;
    }
    let anim = ANIMS.has(m.anim) ? m.anim : 'idle';
    if (p.mounted) anim = 'ride'; else if (anim === 'ride') anim = 'run';
    G.horoMove(p, anim); if (anim === 'dance' && !p.ring) anim = 'idle';
    if (anim === 'sprint' && p.stamina < 1) anim = 'run';
    const jumps = anim === 'jump' && p.anim !== 'jump' && t >= p.jumpUntil;
    if (jumps && p.stamina < STAMINA.jump * 0.5) anim = 'run';
    const mods = world.combat.modsOf(p), stuck = mods.stunned || mods.rooted;
    const k = stuck ? 0 : (p.stats.speed || 1) * (mods.speed ?? 1) * (p.mounted ? perk(p.race, 'mountSpeed') : isNight(t) ? perk(p.race, 'nightSpeed') : 1) * 1.2, dt = Math.min(1, (t - p.lastMove) / 1000);
    const under = G.isUnder(p) && G.isUnder(m); if (under) { anim = 'dive'; G.dismount(p); } else if (anim === 'dive') anim = 'swim';
    const run = under ? SPEED.swim * k * 1.15 : (p.mounted ? SPEED.mount : SPEED.run) * k, sprint = under ? run : SPEED.sprint * k;
    // над бягане се стига само срещу издръжливост: платен скок, време, таксувано от боя (sprintPaid), или каквото е останало
    const fast = !p.mounted && (anim === 'sprint' || p.anim === 'sprint' || anim === 'jump'), leap = anim === 'jump' && (jumps || t < p.jumpUntil);
    const fastT = !fast ? 0 : leap ? dt : Math.min(dt, p.sprintPaid + p.stamina / STAMINA.sprint);
    p.budget = Math.min(Math.max(fast ? sprint : run, 2), p.budget + run * dt + (sprint - run) * fastT); p.lastMove = t;
    const d = Math.hypot(m.x - p.x, m.z - p.z);
    if (d > p.budget + 0.3 || !inBounds(m.x, m.z) || rockStops(m.x, m.z, m.y, 0.4) || G.dungeonBlocks(p, m)) return resync(p); // без нов запас: отказът не бива да печели път
    if (!G.mayRise(p, m, dt)) return resync(p);
    p.budget -= d; // може и малко под нулата: толерансът не се подарява на всяка стъпка
    const ground = footAt(m.x, m.z, m.y), water = waterAt(m.x, m.z), floor = Math.max(ground, water - 1.6);
    let y = m.y;
    if (y < ground - (under ? 0 : 1.5)) y = ground;
    if (y > floor + 2.6) {
      if (!p.airAt) { p.airAt = t; p.airY = y; }
      else if (t - p.airAt > 1500 && y > p.airY - 2) return world.place(p, m.x, floor, m.z); // виси във въздуха
    } else p.airAt = 0;
    // падане: върхът е последната височина, от която тялото не е летяло надолу; слизане по стълби не се брои
    const top = p.fallTop, air = y > floor + 1; let hurt = 0;
    if (air) { if (top === null || y >= p.y - 5 * dt) p.fallTop = top === null ? Math.max(y, p.y) : y; }
    else { p.fallTop = null; if (top !== null && water - ground < 1.2) hurt = fallHurt(top - y) * perk(p.race, 'fall'); }
    if (anim === 'jump' && jumps) { p.jumpUntil = t + JUMP_MS; p.stamina = Math.max(0, p.stamina - STAMINA.jump); world.dirty(p, 'stamina'); }
    else if (fast && !leap && d > run * dt) { // колкото е спринтирал, без това, което боят вече е взел
      const need = d / sprint * 1.2, short = Math.max(0, need - p.sprintPaid);
      p.sprintPaid = Math.max(0, p.sprintPaid - need);
      if (short) { p.stamina = Math.max(0, p.stamina - short * STAMINA.sprint); world.dirty(p, 'stamina'); }
    }
    p.x = m.x; p.y = y; p.z = m.z; p.yaw = wrapAngle(m.yaw); p.anim = anim; grids.ents.put(p);
    if (hurt) world.combat.dealDamage(p, p, p.maxHp * hurt, { noMods: true, dot: true });
  });

  // ---------- бой: само предаване към combat ----------
  G.on('target', { state: 'game', dead: true }, (s, m) => {
    const p = s.player, e = typeof m.id === 'string' ? world.entities.get(m.id) : null;
    p.target = e && within(p, e, VIEW_RADIUS + 20) ? e.id : null;
    if (!p.target) world.combat.setAttack(p, false);
    if (p.target !== (m.id ?? null)) world.dirty(p, 'target'); // без ехо: при закъснение то връщаше старата цел след бърз Tab
  });
  G.on('attack', { state: 'game' }, (s, m) => { if (m.on === true) { G.dismount(s.player); G.horoStop(s.player); } world.combat.setAttack(s.player, m.on === true); });
  G.on('cast', { state: 'game' }, (s, m) => {
    if (!knowsAbility(s.player, m.ability)) return s.error(tx('Още не владееш това умение.'));
    G.dismount(s.player); G.horoStop(s.player);
    world.combat.cast(s.player, m.ability, typeof m.tgt === 'string' ? m.tgt : undefined);
  });
  G.on('cancelCast', { state: 'game' }, (s) => { G.mountStop(s.player); G.pickStop(s.player); world.combat.cancelCast(s.player); });
  G.on('dodge', { state: 'game' }, (s, m) => {
    const p = s.player, before = p.dodgeUntil;
    world.combat.dodge(p, isNum(m.dx) ? m.dx : 0, isNum(m.dz) ? m.dz : 0);
    if (p.dodgeUntil !== before) p.budget += DODGE.distance + 1;
  });
  G.on('respawn', { state: 'game', dead: true }, (s) => {
    const p = s.player;
    if (!p.dead || world.now - (p.diedAt || 0) < 2000) return;
    p.dead = false; p.cast = null; /* аурите ги чисти combat при смърт: дългите дарове остават */ p.target = null; p.attacking = false; p.combatUntil = 0; p.anim = 'idle';
    recalc(p); p.hp = Math.ceil(p.maxHp / 2); p.res = isRage(p) ? 0 : Math.ceil(p.maxRes / 2); p.stamina = p.maxStamina;
    const at = p.dungeon ? G.dungeonSpawn(p) : respawnPoint(p); world.place(p, at.x, at.y, at.z);
    world.emit({ k: 'respawn', id: p.id }, p.x, p.z); world.dirty(p, 'dead', 'auras', 'cast', 'target', 'combat');
  });

  // ---------- NPC ----------
  G.sendNpc = (p, e) => {
    if (!e) return;
    const d = e.def, msg = { t: 'npc', id: e.id, npc: d.id, offers: G.offersOf(p, d.id), turnins: G.turninsOf(p, d.id), vendor: !!d.vendor?.length };
    if (d.role === 'travel') msg.travel = G.travelList(p, e);
    if (d.trains?.length) msg.trains = d.trains;
    world.send(p, msg);
  };
  G.on('interact', { state: 'game' }, (s, m) => {
    const p = s.player, e = typeof m.id === 'string' ? world.entities.get(m.id) : null;
    if (!e) return; if (e.kind === 'mob') return G.openLoot(s, e);
    if (!within(p, e, INTERACT_RANGE + 0.5)) return s.error(tx('Твърде далеч си.'));
    if (e.kind === 'grave') return G.openGrave(s, e);
    if (e.kind !== 'npc') return;
    G.questEvent(p, 'talk', e.npc); G.sendNpc(p, e);
  });
  G.on('ping', { state: 'any', dead: true }, (s, m) => s.send({ t: 'pong', c: isNum(m.c) || Number.isFinite(m.c) ? m.c : null, time: world.now, online: world.players.size }));

  installAccounts(G); installHeroes(G, data.gone); installQuests(G); installLands(G); installTold(G); installZmeyche(G); installAdmin(G); installHoro(G); installRide(G); installEzda(G); installDungeon(G); installItems(G); installGather(G); installSocial(G); installPokana(G); installRod(G, data.rod); installLoot(G); installTrade(G); installDuel(G); installDive(G);

  for (const d of Object.values(NPCS)) {
    const c = Object.hasOwn(POIS_, d.city) ? POIS_[d.city] : null;
    if (!c) { console.warn('NPC без място:', d.id); continue; }
    const x = c.x + d.x, z = c.z + d.z;
    const e = world.add({ id: world.newId(), kind: 'npc', npc: d.id, def: d, name: d.name, x, y: heightAt(x, z), z, yaw: d.yaw || 0, anim: 'idle', hp: 100, maxHp: 100, level: d.level || 40, auras: [], cast: null, target: null, dead: false, combatUntil: 0 });
    G.npcByDef.set(d.id, e);
  }
  G.refund = (owner, items) => { const all = merge([...(G.refunds.get(owner) || []), ...items]); if (all.length) G.refunds.set(owner, all); };
  /** Дължимото от стария свят: излиза от списъка и влиза във вързопа в една стъпка, затова идва точно веднъж. */
  G.payRefund = (p) => {
    const items = G.refunds.get(p.charId); if (!items) return;
    G.refunds.delete(p.charId); G.dropBag(p, items, p, tx('Вързоп от стария дом'), REFUND_MS);
    world.toast(p, tx('Вещите и материалите от стария ти дом са във вързопа до теб.'), 'info');
  };
  for (const [owner, items] of data.refunds || []) if (G.chars.has(owner)) G.refund(owner, cleanItems(items));
  for (const [owner, items] of refundStructs(data.structs)) if (G.chars.has(owner)) G.refund(owner, items); // стар запис: в новия structs го няма
  const graveName = (g) => { // стар запис: само готовият текст
    if (typeof g.k === 'string') return { text: g.name, k: g.k, v: g.v || {} };
    const m = /^Гробът на (.+)$/.exec(g.name); return m ? tx('Гробът на {name}', { name: m[1] }) : tx(String(g.name));
  };
  G.fallsIn(data.falls);
  for (const g of data.graves || []) { const items = cleanItems(g.items); if (items.length && isNum(g.x) && isNum(g.z)) G.spawnGrave({ ...g, y: Math.max(heightAt(g.x, g.z), waterAt(g.x, g.z)), name: graveName(g), items }); }
  for (const [id, at] of data.down || []) if (Number.isInteger(id) && at > world.now) G.down.set(id, at);

  world.combat = createCombat(world);
  world.ai = createAI(world, world.combat);
  world.ai.spawnAll();

  // ---------- бавни проверки (2 пъти в секунда) ----------
  const isRested = (p) => inSafeZone(p.x, p.z);
  function slowTick(p) {
    G.horoTick(p); G.tradeTick(p); G.duelTick(p); G.breathTick(p); G.diveTick(p);
    if (p.dead) return;
    const foods = p.foods.length; let changed = false;
    if (foods) { p.foods = p.foods.filter((f) => f.until > world.now); if (p.foods.length !== foods) { changed = true; world.dirty(p, 'foods'); } }
    const rested = isRested(p);
    if (rested !== p.rested) { p.rested = rested; changed = true; world.dirty(p, 'rested'); }
    if (changed) recalc(p);
    const region = regionAt(p.x, p.z);
    if (p.ride || p.yz === 2) { if (region !== p.region) { p.region = region; world.dirty(p, 'region'); } return; } // от седлото нищо не се открива
    if (region !== p.region) { p.region = region; world.dirty(p, 'region'); }
    const poi = G.poiAt(p);
    if (!poi || poi.id === p.poi) { p.poi = poi?.id; return; }
    p.poi = poi.id;
    if (!p.discovered.has(poi.id)) {
      p.discovered.add(poi.id); world.dirty(p, 'discovered');
      if (poi.kind === 'city' && !p.visited.includes(poi.id)) { p.visited.push(poi.id); world.dirty(p, 'visited'); }
      world.send(p, { t: 'discover', poi: poi.id }); gainXp(p, 30 + 15 * (poi.level || 1));
    }
    G.questEvent(p, 'visit', poi.id);
  }

  // ---------- снимки ----------
  const auraKey = (e) => { let k = ''; for (const a of e.auras) k += a.aura + a.until + '/' + a.stacks + ';'; return k; };
  const equipOf = (p) => { const o = {}; for (const k in p.equipment) if (p.equipment[k]) o[k] = p.equipment[k].item; return o; };
  const equipKey = (p) => { let k = ''; for (const s in p.equipment) k += (p.equipment[s]?.item || '') + ','; return k; };
  function set(e, k, key, val) { // key: по какво се познава промяна
    if (e._key[k] === key) return;
    e._key[k] = key; e._net[k] = val === undefined ? key : val(e); e._ch[k] = seq; (e._delta ||= { id: e.id })[k] = e._net[k];
  }
  /** Обновява мрежовото състояние на същество най-много веднъж на снимка. Чуждата мана се мени постоянно: праща се до веднъж в секунда или при скок. */
  function refresh(e) {
    if (e._seq === seq) return;
    if (!e._net) { e._key = {}; e._net = {}; e._ch = {}; }
    e._seq = seq; e._delta = null;
    set(e, 'x', r2(e.x)); set(e, 'y', r2(e.y)); set(e, 'z', r2(e.z)); set(e, 'yaw', r2(e.yaw || 0));
    set(e, 'anim', e.dead ? 'dead' : e.blocking ? 'block' : e.anim || 'idle');
    set(e, 'hp', Math.ceil(e.hp)); set(e, 'maxHp', e.maxHp); set(e, 'level', e.level); set(e, 'target', e.target ?? null);
    set(e, 'auras', auraKey(e), netAuras); set(e, 'cast', e.cast ? e.cast.ability + e.cast.start : null, (x) => netCast(x.cast));
    if (e.kind === 'player') { set(e, 'mounted', e.mounted); set(e, 'yz', e.yz || 0); if (e.nk || e._net.nk) set(e, 'nk', e.nk ? e.nk.join() : null, (x) => x.nk); set(e, 'sheathed', !!e.sheathed); set(e, 'ride', !!e.ride && !e.ride.polet); set(e, 'polet', !!e.ride?.polet); set(e, 'nosi', e.yaytse === 'nosi'); { const z = e.zmeyche; set(e, 'zm', z && (!z.hide || e.yz) ? `${z.name}/${z.tint}/${z.stage}/${z.top[0]}/${z.nakit}` : null, (x) => G.zmeySnap(x)); } set(e, 'pvp', e.pvp); set(e, 'hpow', e.horo && e.horoPow || 0); set(e, 'horo', e.horo ? e.horo.t0 + '/' + e.horo.ver + '/' + e.horo.slot : null, (x) => x.horo || null); { const v = Math.round(e.res), was = e._net.res; if (was === undefined || seq - e._ch.res >= SNAP_HZ || Math.abs(v - was) * 5 > e.maxRes || (!v && was)) set(e, 'res', v); } set(e, 'maxRes', e.maxRes); set(e, 'equip', equipKey(e), equipOf); }
  }
  function fullEnt(e, mark, loot) {
    const o = { id: e.id, kind: e.kind, name: e.name, ...e._net };
    if (e.kind === 'player') { o.race = e.race; o.classId = e.classId; o.look = e.look; }
    else if (e.kind === 'mob') { o.mob = e.mob; if (e.def?.boss) o.boss = true; if (e.def?.elite) o.elite = true; if (e.escort) o.escort = e.escort; if (loot) o.loot = true; if (e.owner != null) o.owner = e.owner; }
    else if (e.kind === 'npc') { o.npc = e.npc; if (mark) o.quest = mark; }
    else if (e.kind === 'grave') { o.owner = e.owner; Object.assign(o, e.label); }
    return o;
  }
  /** Хората на града, в който си или наближаваш: виждат се всички наведнъж, и през целия град. */
  const folk = new Map();
  function folkNear(p) {
    for (const c of CITIES_) { const d = Math.sqrt(dist2(p, c)); if (d > c.radius + 62) continue; let l = folk.get(c.id); if (!l) folk.set(c.id, l = [...world.entities.values()].filter((e) => e.kind === 'npc' && (e.def.city === c.id || dist2(e, c) < (c.radius + 10) ** 2))); return { l, all: d < c.radius + 50 }; }
    return null;
  }
  function snapshot(p) {
    const add = [], upd = [], del = [], known = p.known, F = folkNear(p), close = grids.ents.query(p.x, p.z, VIEW_RADIUS + 12, null, 3), near = F ? [...new Set([...close, ...F.l])] : close, near2 = VIEW_RADIUS * VIEW_RADIUS;
    for (const e of near) {
      if (e === p) continue;
      let k = known.get(e.id); const d = dist2(p, e);
      if (!k) {
        if (d > near2 && !(F?.all && F.l.includes(e))) continue; // влиза на 110 м, излиза на 122: без трептене по ръба
        refresh(e); known.set(e.id, k = { e, seq, seen: seq, qv: p.questVer, mark: e.kind === 'npc' ? G.questMark(p, e.npc) : null, loot: G.hasLoot(p, e) });
        add.push(fullEnt(e, k.mark, k.loot)); continue;
      }
      k.seen = seq;
      let u = null;
      if (d < FAR || (seq & 1)) {
        refresh(e);
        if (k.seq === seq - 1) u = e._delta;
        else for (const f in e._ch) if (e._ch[f] > k.seq) (u ||= { id: e.id })[f] = e._net[f];
        k.seq = seq;
      }
      if (e.kind === 'npc' && k.qv !== p.questVer) { k.qv = p.questVer; const mk = G.questMark(p, e.npc); if (mk !== k.mark) { k.mark = mk; u = { ...(u || { id: e.id }), quest: mk }; } }
      if (e.loot && k.loot !== G.hasLoot(p, e)) u = { ...(u || { id: e.id }), loot: k.loot = !k.loot };
      if (u) upd.push(u);
    }
    for (const [id, k] of known) if (k.seen !== seq) { known.delete(id); del.push(id); }
    if (add.length || upd.length || del.length) p.session.send({ t: 'snap', time: world.now, add, upd, del });
  }
  function flushEvents() {
    const list = events; events = [];
    if (!list.length) return;
    const rr = VIEW_RADIUS * VIEW_RADIUS;
    for (const p of world.players.values()) {
      const out = [];
      for (let i = p.evFrom; i < list.length; i++) { const e = list[i]; if (e.all || (e.x - p.x) ** 2 + (e.z - p.z) ** 2 < rr) out.push(e.ev); }
      p.evFrom = 0;
      if (out.length) p.session.send({ t: 'ev', list: out });
    }
  }
  function flushSelf(p) {
    if (!p.dirtyKeys.size) return;
    const o = selfOf(p, p.dirtyKeys); p.dirtyKeys.clear(); o.t = 'self'; p.session.send(o);
  }

  const warn = (where, e) => { if (Date.now() - lastWarn > 1000) { lastWarn = Date.now(); console.error(`Грешка в ${where}:`, e); } };
  const safe = (where, fn) => { try { fn(); } catch (e) { warn(where, e); } }; // една грешка не спира сървъра

  function tick() {
    const t = Math.max(world.now, now());
    world.dt = Math.min(0.25, Math.max(0.001, (t - (world.lastTick ?? t - 1000 / TICK_HZ)) / 1000)); world.lastTick = world.now = t; tickNo++;
    for (const e of world.entities.values()) grids.ents.put(e);
    safe('боя', world.combat.tick); safe('мобовете', world.ai.tick);
    for (const p of [...world.players.values()]) safe('героя', () => { G.rideTick(p); G.ezdaTick(p); G.mountTick(p); G.pickTick(p); G.sheatheTick(p); });
    if (tickNo % (TICK_HZ / 2) === 0) for (const p of [...world.players.values()]) safe('героя', () => { slowTick(p); G.defendTick(p); G.zmeyTick(p); G.dniTick(p); G.toldTick(p); });
    if (tickNo % TICK_HZ === 0) { safe('ресурсите', G.nodeTick); safe('групите', G.partyTick); safe('поканите', G.pokanaTick); safe('рода', G.rodTick); safe('подземията', G.dungeonTick); safe('снимките на героите', G.heroTick); }
    safe('пробните играчи', G.botTick); if (ledger) safe('дневника на златото', () => ledger.settle('tick'));
    if (tickNo % (TICK_HZ * 10) === 0) safe('гробовете', G.graveTick);
    if (tickNo % TICK_HZ === 0) safe('къде падна', G.fallTick);
    if (tickNo % Math.round(TICK_HZ / SNAP_HZ) === 0) { seq++; for (const p of [...world.players.values()]) if (!p.linger) safe('снимката', () => snapshot(p)); }
    for (const p of [...world.players.values()]) if (p.linger && t >= p.linger) safe('излизането', () => removePlayer(p));
    safe('събитията', flushEvents);
    for (const p of [...world.players.values()]) safe('героя', () => flushSelf(p));
  }

  // ---------- връзки ----------
  /** meta: {ip, close()}: незадължително, от транспорта. */
  function connect(send, meta = {}) {
    const flood = bucket(60, 150); let strikes = 0, errAt = 0, errMsg = '';
    const s = {
      ip: meta.ip || 'local', by: meta.by || '', admin: meta.admin === true, owner: false, account: null, player: null, closed: false, roams: false, stale: new Map(), sent: new Map(), // sent: uid → rev, който собственикът вече има
      send(o) { if (!s.closed) try { send(o); } catch (e) { warn('пращането', e); } },
      error({ text: msg, k, v }, code) { // еднакви грешки не заливат клиента
        if (msg === errMsg && world.now - errAt < 400) return; errMsg = msg; errAt = world.now;
        s.send(code ? { t: 'error', msg, k, v, code } : { t: 'error', msg, k, v });
      },
      drop() { conn.close(); try { meta.close?.(); } catch { /* вече е затворен */ } },
    };
    sessions.add(s);
    const conn = {
      receive(m) {
        if (s.closed) return;
        world.now = Math.max(world.now, now());
        if (!flood(world.now)) { if (++strikes > 1000) s.drop(); return; }
        if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
        const h = handlers.get(m.t);
        if (!h) return;
        if (h.state === 'account' && (!s.account || s.player)) return s.error(s.account ? tx('Първо излез от играта.') : tx('Първо влез в акаунта си.'));
        if (h.state === 'game') { if (!s.player) return; if (s.player.dead && !h.dead) return; if (s.player.ride && RIDE_BUSY.has(m.t)) return s.error(s.player.ride.polet ? tx('Дръж се здраво, още летите.') : tx('Почакай да слезеш от коня.')); }
        if (h.state === 'game' && s.player.yz && G.ezdaBusy(s, m)) return;
        try { ledger?.settle('tick'); h.fn(s, m); ledger?.settle(m.t); } catch (e) { warn(`съобщение „${m.t.slice(0, 20)}“`, e); s.error(tx('Нещо се обърка. Опитай пак.')); }
      },
      close() {
        if (s.closed) return;
        s.closed = true; safe('излизането', () => G.leaveWorld(s)); G.logout(s); sessions.delete(s);
      },
    };
    if (meta.hero) G.enterWorld(s, meta.hero); // само отвътре: пробен играч
    return conn;
  }
  G.connect = connect;

  function snapshotData() {
    for (const p of world.players.values()) if (!p.bot) G.chars.set(p.charId, G.toSave(p));
    const graves = [];
    for (const e of world.entities.values()) if (e.kind === 'grave') { const at = G.dungeonOut(e); graves.push({ owner: e.owner, name: e.name, ...e.label, items: e.items, x: r2(at.x), y: r2(at.y), z: r2(at.z), until: e.until }); }
    return {
      version: 2, savedAt: world.now, ...G.meta, rod: G.rodOut(), accounts: [...G.accounts.values()], chars: [...G.chars.values()], graves, falls: G.fallsOut(), down: [...G.down], refunds: [...G.refunds], gone: [...G.goneHeroes],
    };
  }
  /** save(true): във фонов режим, ако хранилището го умее. */
  const save = (background) => (background && storage.saveAsync ? storage.saveAsync(snapshotData()) : storage.save(snapshotData())); G.save = save;

  if (stamped) save(); // номерата на героите са на диска, преди някой да ги е видял
  return { connect, tick, save, world, bots, worldId: G.meta.worldId, userOf: G.userOf, closeAll() { for (const p of world.players.values()) safe('снимките на героите', () => G.heroPack(p, true)); for (const s of [...sessions]) s.drop(); } };
}
