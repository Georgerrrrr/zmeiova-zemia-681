// Героите пътуват с играча: пълна снимка към собственика и приемане на донесени герои. Всичко донесено е враждебен вход и се сглобява наново, поле по поле.
import { slotsOf, EQUIP_SLOTS, BASE_SLOTS, INV_SIZE, BAG_SLOTS, FOOD_SLOTS, MAX_LEVEL, PROF_MAX, POIS_, cleanStart, startOf, inBounds } from './refs.js';
import { xpForLevel, profXpFor } from '../../shared/formulas.js';
import { RACES, CLASSES, ITEMS, ABILITIES, AURAS, PROFESSIONS, QUESTS } from '../../shared/data/index.js';
import { own, isInt, isNum, bucket, HEX_UID } from './util.js';
import { bagSlots, stackOf } from './inventory.js';
import { MAX_ACTIVE, questKeys, restoreQuests } from './quests.js';
import { sanitizeLook, cleanTalents, secondRow, BAR_SIZE, NAME_RE } from './accounts.js';
import { stretchHero, TALENT_VER } from './migrate.js';
import { CURVE } from '../../shared/scale.js';
import { cleanLands } from '../../shared/lands.js';
import { cleanTold } from './told.js';
import { cleanZmeyche } from './zmeyche.js';
import { tx } from './text.js';
import { keepZmeyche } from './pazi.js';

/** Донесените герои са над ограничението за създаване, но и те имат таван. */
export const MAX_HELD = 24;
const PACK_MS = 20e3, GOLD_MAX = 1e6, REV_MAX = 1e9, GONE_MAX = 5000;
// Какво пътува. Без id, акаунт и нищо от самия свят (гробове, дължими вързопи).
const LASTING = ['name', 'race', 'classId', 'look', 'level', 'xp', 'gold', 'dead', 'baseSlots', 'bags', 'inventory', 'equipment', 'quests', 'lands', 'told', 'zmeyche', 'talents', 'talentVer', 'bar', 'home', 'start', 'seen', 'visited', 'discovered', 'profs', 'pvp', 'created'];
const PASSING = ['hp', 'res', 'gear', 'x', 'y', 'z', 'yaw', 'foods', 'cooldowns', 'auras']; // менят се непрекъснато: сами по себе си не са повод за нова снимка

/** Снимка 2 носи нивото с 50 нагоре: свят отпреди четиридесетте нива я отказва, вместо да я приеме със старата мярка и после да я върне за второ разтягане. */
const LIFT = 50;
export const packOf = (c) => { const o = { v: 2, uid: c.uid, rev: c.rev }; for (const k of [...LASTING, ...PASSING]) if (c[k] !== undefined) o[k] = c[k]; o.name = c.trueName || c.name; o.level = c.level + LIFT; return o; };
const sigOf = (c) => JSON.stringify(LASTING.map((k) => (k === 'name' ? c.trueName || c.name : c[k])));

const isLine = (id) => id.startsWith('q_n_') && Object.hasOwn(QUESTS, id);
const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const get = (o, k) => (Object.hasOwn(o, k) ? o[k] : undefined);
const clamp = (v, a, b) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, Math.floor(v))) : a);
const ids = (v, ok) => [...new Set(list(v, 500).filter((id) => typeof id === 'string' && ok(id)))];

/** Донесен герой → чист запис (във вида на записа на света, без id и акаунт) или null. extra: познати вещи, за които няма място. */
export function cleanHero(raw, now, extra = []) {
  const r = { ...obj(raw) }; if (r.v === 2) { r.level = isInt(r.level, LIFT + 1, LIFT + MAX_LEVEL) ? r.level - LIFT : 0; r.scale = MAX_LEVEL; } else { delete r.scale; if (!isInt(r.level, 1, CURVE)) return null; stretchHero(r); }
  const name = typeof r.name === 'string' && r.name.length <= 40 ? r.name.trim().normalize('NFC') : '', cls = own(CLASSES, r.classId);
  if (!HEX_UID(r.uid) || !isInt(r.rev, 1, REV_MAX) || !NAME_RE.test(name) || !own(RACES, r.race) || !cls || !isInt(r.level, 1, MAX_LEVEL)) return null;
  const level = r.level, start = cleanStart(r.start, r.race), spare = [];
  const wearable = (it) => (it.level || 1) <= level && (!it.classes || it.classes.includes(cls.id)) && !(it.weapon && it.slot === 'weapon' && !cls.weapons.includes(it.weapon.kind));
  const equipment = {}, eq = obj(r.equipment);
  for (const s of EQUIP_SLOTS) {
    const it = own(ITEMS, get(eq, s)?.item); equipment[s] = null;
    if (it && slotsOf(it.slot).includes(s) && !Object.values(equipment).some((e) => e && e.item === it.id)) { if (wearable(it)) equipment[s] = { item: it.id }; else spare.push({ item: it.id, qty: 1 }); }
  }
  const baseSlots = r.baseSlots === INV_SIZE ? INV_SIZE : BASE_SLOTS;
  const bags = Array.from({ length: BAG_SLOTS }, (_, i) => { const id = list(r.bags, BAG_SLOTS)[i]?.item; return bagSlots(id) && (ITEMS[id].level || 1) <= level ? { item: id } : null; });
  const size = bags.reduce((n, b) => n + (b ? bagSlots(b.item) : 0), baseSlots), cell = (s) => { const it = own(ITEMS, s?.item); return it && Number.isInteger(s.qty) && s.qty > 0 ? { item: it.id, qty: Math.min(s.qty, stackOf(it.id)) } : null; };
  const inventory = Array.from({ length: size }, (_, i) => cell(list(r.inventory, size)[i]));
  for (const s of [...spare, ...list(r.inventory, 200).slice(size).map(cell).filter(Boolean)]) { const i = inventory.indexOf(null); if (i >= 0) inventory[i] = s; else extra.push(s); }
  const profs = {}, rp = obj(r.profs);
  for (const id in PROFESSIONS) { const p = obj(get(rp, id)); if (isInt(p.level, 0, PROF_MAX)) profs[id] = { level: p.level, xp: p.level >= PROF_MAX ? 0 : clamp(p.xp, 0, profXpFor(p.level) - 1) }; }
  const cooldowns = {}, rc = obj(r.cooldowns);
  for (const id of Object.keys(rc).slice(0, 60)) { const d = own(ABILITIES, id) || (id.startsWith('item:') ? own(ITEMS, id.slice(5))?.potion : null); if (d) { const left = clamp(rc[id], 0, (d.cooldown || 0) * 1000); if (left) cooldowns[id] = left; } }
  const once = new Set(), left = (l, k, table, max) => list(l, 40).flatMap((a) => { const d = own(table, a?.[k]), t = d && !once.has(k + d.id) ? clamp(a.left, 0, max(d) * 1000) : 0; if (!t) return []; once.add(k + d.id); return [{ d, a, t }]; });
  const done = ids(obj(r.quests).done, (id) => Object.hasOwn(QUESTS, id));
  const active = restoreQuests(list(obj(r.quests).active, 60)).filter((q) => !done.includes(q.id)).slice(0, MAX_ACTIVE).map((q) => ({ id: q.id, progress: q.progress, keys: questKeys(q.id) }));
  const at = isNum(r.x) && isNum(r.z) && inBounds(r.x, r.z);
  return {
    uid: r.uid, rev: r.rev, name: name[0].toUpperCase() + name.slice(1).toLowerCase(), race: r.race, classId: cls.id, scale: MAX_LEVEL, look: sanitizeLook(r.look, r.race), gear: isNum(r.gear) ? Math.max(0, Math.min(100, r.gear)) : 100, level,
    xp: level >= MAX_LEVEL ? 0 : clamp(r.xp, 0, xpForLevel(level) - 1), gold: clamp(r.gold, 0, GOLD_MAX), dead: r.dead === true, baseSlots, bags, inventory, equipment,
    quests: { active, done }, lands: cleanLands(r.lands, done, start), told: cleanTold(r.told), zmeyche: cleanZmeyche(r.zmeyche, now), talents: r.talentVer === TALENT_VER ? cleanTalents(obj(r.talents), cls.id, level) : {}, talentVer: TALENT_VER,
    bar: secondRow(r.bar, Array.from({ length: BAR_SIZE }, (_, i) => { const b = list(r.bar, BAR_SIZE)[i]; return typeof b === 'string' && (own(ABILITIES, b) || b.startsWith('item:') && own(ITEMS, b.slice(5))) ? b : null; }), { classId: cls.id, race: r.race, level }),
    home: own(POIS_, r.home)?.kind === 'city' ? r.home : startOf({ start }).home, start, seen: typeof r.seen === 'string' && /^[A-Za-z0-9+/=_-]{0,4096}$/.test(r.seen) ? r.seen : '',
    visited: ids(r.visited, (id) => own(POIS_, id)?.kind === 'city'), discovered: ids(r.discovered, (id) => own(POIS_, id)), profs, pvp: r.pvp === true, created: clamp(r.created, 0, now),
    hp: isNum(r.hp) ? r.hp : null, res: isNum(r.res) ? r.res : null, x: at ? r.x : null, y: at && isNum(r.y) ? r.y : null, z: at ? r.z : null, yaw: isNum(r.yaw) ? r.yaw : 0,
    foods: left(r.foods, 'item', ITEMS, (d) => d.food?.duration || 0).slice(0, FOOD_SLOTS).map(({ d, t }) => ({ item: d.id, left: t })), cooldowns,
    auras: left(r.auras, 'aura', AURAS, (d) => d.duration || 0).map(({ d, a, t }) => ({ aura: d.id, left: t, stacks: isInt(a.stacks, 1, d.maxStacks || 1) ? a.stacks : 1 })), // кои дарове се пазят решава fromSave
  };
}

export function installHeroes(G, gone = []) {
  const { world, accounts, chars, names } = G, ipFlood = new Map();
  /** Изтрити герои: uid → кога. Стара снимка не ги връща. */
  const dead = G.goneHeroes = new Map(list(gone, GONE_MAX).filter((e) => Array.isArray(e) && HEX_UID(e[0])).map(([u, at]) => [u, Number(at) || 0]));
  const byUid = G.byUid = new Map(); for (const c of chars.values()) byUid.set(c.uid, c.id);
  const liveOrSaved = (id) => { const p = G.byChar.get(id); return p ? G.toSave(p) : chars.get(id); };

  /** Снимката съдържа uid: отива само при сесия, влязла в акаунта на героя. */
  function send(s, c) {
    if (!s?.roams || s.account?.key !== c.user || s.sent.get(c.uid) === c.rev) return;
    s.sent.set(c.uid, c.rev); s.send({ t: 'heroPack', hero: packOf(c) });
  }
  G.heroSend = (c) => send(G.online.get(c.user), c);
  /** Нова версия на живия герой, ако има промяна (force: при влизане и излизане, за да се запазят и мястото, и кръвта). */
  G.heroPack = (p, force) => {
    if (p.bot) return;
    let c = G.toSave(p); const sig = sigOf(c); p.packSig ??= sig;
    if (force || sig !== p.packSig) { p.packSig = sig; p.rev = Math.min(REV_MAX, p.rev + 1); c = G.toSave(p); }
    G.heroSend(c);
  };
  /** Влизането тежи повече от версиите, които прекъсната връзка може да не е предала: играното по-късно другаде печели. */
  G.heroEnter = (p) => { p.rev = Math.min(REV_MAX, p.rev + 9); G.heroPack(p, true); };
  G.heroTick = () => { for (const p of world.players.values()) { if (!p.linger && world.now - (p.packAt ??= world.now) >= PACK_MS) { p.packAt = world.now; G.heroPack(p); } } };

  /** Маха героя от света и оставя надгробен знак. */
  G.dropHero = (c) => {
    const acc = accounts.get(c.user); if (acc) acc.chars = acc.chars.filter((id) => id !== c.id);
    chars.delete(c.id); G.refunds.delete(c.id); names.delete(c.name.toLowerCase()); byUid.delete(c.uid);
    dead.delete(c.uid); dead.set(c.uid, world.now); if (dead.size > GONE_MAX) dead.delete(dead.keys().next().value);
    G.fallForget(c.id); for (const e of [...world.entities.values()]) if (e.kind === 'grave' && e.owner === c.id) world.remove(e.id);
    const s = G.online.get(c.user); if (s?.roams) s.send({ t: 'heroGone', uids: [c.uid], charId: c.id, world: G.meta.worldId }); // charId: така страницата познава, че играчът сам е натиснал „Изтрий“
  };
  /** Собственото име, а ако тук друг герой го носи: „Крум-2“. Играч не може да си избере такова име сам. */
  function nameFor(c, id) {
    const own1 = c.trueName || c.name, free = (n) => { const o = names.get(n.toLowerCase()); return o === undefined || o === id; };
    let n = own1; for (let i = 2; !free(n); i++) n = `${own1}-${i}`;
    if (id !== undefined && c.name !== n) names.delete(c.name.toLowerCase());
    c.name = n; if (n === own1) delete c.trueName; else c.trueName = own1;
    names.set(n.toLowerCase(), id ?? c.id);
  }

  /** → 'ok' | 'no' (не става тук) | 'theirs' (на друг акаунт) | 'wait' (по-късно). uid не е доказателство за собственост: на чужд акаунт нищо не се пипа. */
  function bring(s, raw) {
    const acc = s.account, extra = [], h = cleanHero(raw, world.now, extra); if (!h) return 'no';
    if (dead.has(h.uid)) { s.send({ t: 'heroGone', uids: [h.uid], world: G.meta.worldId }); return 'ok'; }
    const id = byUid.get(h.uid), old = id === undefined ? null : chars.get(id);
    if (!old) {
      if (acc.chars.filter((x) => !(G.byChar.get(x) || chars.get(x)).made).length >= MAX_HELD) return 'no';
      const c = { id: 'c' + G.meta.nextChar++, user: acc.key, ...h };
      nameFor(c); chars.set(c.id, c); byUid.set(c.uid, c.id); acc.chars.push(c.id); s.sent.set(c.uid, c.rev); G.refund(c.id, extra);
      return 'ok';
    }
    if (old.user !== acc.key) return 'theirs';
    if (old.race !== h.race || old.classId !== h.classId) return 'no';
    const live = G.byChar.get(id); if (live) return h.rev > live.rev ? 'wait' : 'ok'; // още е в света (бяга от бой): тукашното първо да се запише
    let c = old, mine = false; // mine: слятото е по-пълно от донесеното и се връща на играча
    if (h.rev > old.rev) { G.refund(id, extra); c = { ...h, id, user: acc.key, made: old.made, name: old.name, ...(old.trueName ? { trueName: old.trueName } : {}) }; if (keepZmeyche(c, old, isLine)) { c.rev = Math.min(REV_MAX, c.rev + 1); mine = true; } }
    else if (h.rev === old.rev && sigOf(h) !== sigOf(old)) old.rev++; // същият номер, друго съдържание: тукашното важи и се праща наново
    chars.set(id, c); nameFor(c, id); if (!mine) s.sent.set(c.uid, h.rev);
    return 'ok';
  }
  /** Играчът носи по-ново от тукашното, а то още не е прието: старата версия не се пуска, иначе би надрасла новата и би я изтрила. */
  G.heroStale = (s, id) => { const c = liveOrSaved(id), rev = c && s.stale.get(c.uid); return rev !== undefined && rev > c.rev; };
  const isLocal = (s) => s.admin || s.ip === 'local' || /^(::ffff:)?127\.|^::1$/.test(s.ip);
  G.on('heroBring', { state: 'account' }, (s, m) => {
    if (G.official) { s.brought = true; return; } // файлът е у играча и може да е пипан: нищо от него не важи тук
    if (ipFlood.size > 5000) ipFlood.clear();
    let b = ipFlood.get(s.ip); if (!b) ipFlood.set(s.ip, b = bucket(1, 120));
    const r = isLocal(s) || b(world.now) ? bring(s, m.hero) : 'wait', { uid, rev } = obj(m.hero);
    if (!HEX_UID(uid) || !isInt(rev, 1, REV_MAX)) { s.refused = (s.refused || 0) + 1; return; }
    if (r === 'ok') { s.stale.delete(uid); return; }
    const id = byUid.get(uid); if (id !== undefined && chars.get(id).user === s.account.key && s.stale.size < 200) s.stale.set(uid, rev);
    if (r === 'wait') (s.later ||= new Set()).size < 200 && s.later.add(uid); else if (r === 'theirs') s.theirs = true; else s.refused = (s.refused || 0) + 1;
  });
  /** Краят на донесеното; gone: изтрити от собственика другаде. Оттук нататък сесията получава снимки. */
  G.on('heroSync', { state: 'any', dead: true }, (s, m) => {
    if (!s.account || world.now - (s.syncAt ?? -1e9) < 1000) return;
    if (G.official) { // изтрито другаде не трие и тукашното
      s.syncAt = world.now; if (s.player) return; G.sendChars(s);
      if (s.brought && !s.told) { s.told = true; s.error(tx('В официалния свят героите се създават и се пазят тук. Другите ти герои остават в твоите светове.')); }
      return;
    }
    const again = s.roams; s.syncAt = world.now; s.roams = true;
    if (!s.player) for (const u of list(m.gone, 500)) {
      const c = HEX_UID(u) && chars.get(byUid.get(u)); if (c && c.user === s.account.key && !G.byChar.has(c.id)) G.dropHero(c);
    }
    for (const id of s.account.chars) send(s, liveOrSaved(id));
    if (s.player) return;
    G.sendChars(s, again);
    if (s.later?.size) { s.send({ t: 'heroWait', uids: [...s.later], ms: Math.min(60e3, 2000 + 1000 * s.later.size) }); s.later = null; }
    if (s.refused) { s.error(tx('Герои, които не можаха да влязат в този свят: {n}. Пазят се в приложението.', { n: s.refused })); s.refused = 0; }
    if (s.theirs) { s.error(tx('Този герой вече е в друг акаунт в този свят. Влез с него.')); s.theirs = false; }
  });
}
