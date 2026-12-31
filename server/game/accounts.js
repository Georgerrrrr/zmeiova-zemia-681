// Акаунти, герои и преобразуване герой ↔ запис.
import { weakPass } from '../../shared/parola.js';
import { slotsOf, MAX_CHARS, INV_SIZE, BASE_SLOTS, BAG_SLOTS, EQUIP_SLOTS, POIS_, cleanStart, startOf, giverFor, startForRace, MAX_LEVEL, PROF_MAX } from './refs.js';
import { FACES, LOOK } from '../../shared/constants.js';
import { RACES } from '../../shared/data/races.js';
import { CLASSES } from '../../shared/data/classes.js';
import { ITEMS } from '../../shared/data/items.js';
import { ABILITIES } from '../../shared/data/abilities.js';
import { AURAS } from '../../shared/data/auras.js';
import { PROFESSIONS } from '../../shared/data/professions.js';
import { QUESTS } from '../../shared/data/quests.js';
import { NPCS } from '../../shared/data/npcs.js';
import { TALENTS } from '../../shared/data/talents.js';
import { own, isInt, isNum, bucket, r2, newUid } from './util.js';
import { addItem, bagSlots, sanitizeInv } from './inventory.js';
import { questKeys, restoreQuests } from './quests.js';
import { TALENT_VER } from './migrate.js';
import { talentPointsAt, TALENT_GATE } from '../../shared/formulas.js';
import { firstQuest } from './zmeyche.js';
import { heightAt, isWalkable } from '../../shared/world.js';
import { tx } from './text.js';

const USER_RE = /^[\p{Script=Latin}\p{Script=Cyrillic}0-9_-]{3,20}$/u;
export const NAME_RE = /^[\p{Script=Cyrillic}]{2,16}$|^[A-Za-z]{2,16}$/u;
const hex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

const token = () => { const a = new Uint8Array(24); globalThis.crypto.getRandomValues(a); return [...a].map((b) => b.toString(16).padStart(2, '0')).join(''); };
const startProfs = () => { const o = {}; for (const id in PROFESSIONS) if (PROFESSIONS[id].kind !== 'craft') o[id] = { level: 1, xp: 0 }; return o; };

/** Клетките на лентата: 0–9 първи ред, 10–19 втори. */
export const BAR_SIZE = 20;

/** Точките по таланти: само докупими по правилата на играта. Един грешен ред връща всички точки за ново разпределяне. */
export function cleanTalents(raw, classId, level) {
  const out = {}, get = (id) => (raw && Object.hasOwn(raw, id) ? raw[id] : undefined), all = Object.values(TALENTS).filter((t) => t.classId === classId && isInt(get(t.id), 1, t.maxRank)).sort((a, b) => a.tier - b.tier);
  let sum = 0;
  for (const t of all) {
    const below = all.reduce((n, q) => n + (q.branch === t.branch && q.tier < t.tier ? raw[q.id] : 0), 0);
    sum += raw[t.id];
    if ((t.level || 1) > level || below < TALENT_GATE * t.tier || sum > talentPointsAt(level)) return {};
    out[t.id] = raw[t.id];
  }
  return out;
}

/** Умения, които героят има на нивото си (клас + раса + дадените от таланти). */
export const abilitiesOf = (c) => {
  const out = (CLASSES[c.classId].abilities || []).filter((a) => own(ABILITIES, a) && !ABILITIES[a].talent);
  for (const t in c.talents || {}) { const g = own(TALENTS, t)?.grants, a = c.talents[t] > 0 && own(ABILITIES, g); if (a && a.classId === c.classId && !out.includes(g)) out.push(g); }
  const ra = RACES[c.race]?.abilityId;
  if (own(ABILITIES, ra)) out.push(ra);
  for (const id in ABILITIES) if (ABILITIES[id].common) out.push(id);
  return out;
};
export const knowsAbility = (c, id) => { const a = own(ABILITIES, id); return !!a && (a.level || 1) <= c.level && abilitiesOf(c).includes(id); };

/** Дълготрайните дарове преживяват и излизане от играта (броят само игрово време). */
const keepsAura = (a) => { const d = own(AURAS, a?.aura); return !!d && d.duration >= 60 && !d.debuff && !d.tick && !d.absorb; };

export function sanitizeLook(raw, race) {
  const l = raw && typeof raw === 'object' ? raw : {}, opt = RACES[race]?.look || {};
  return {
    hair: isInt(l.hair, 0, LOOK.hair - 1) ? l.hair : 0,
    hairColor: hex(l.hairColor) ? l.hairColor : opt.hairColors?.[0] || '#3a2a1c',
    skin: hex(l.skin) ? l.skin : opt.skins?.[0] || '#e0b592',
    beard: isInt(l.beard, 0, LOOK.beard - 1) ? l.beard : 0,
    sex: l.sex === 'f' ? 'f' : 'm',
    ...(isInt(l.face, 0, FACES - 1) ? { face: l.face, ...Object.fromEntries(['age', 'build', 'ear', 'mark', 'iris'].map((k) => [k, isInt(l[k], 0, LOOK[k] - 1) ? l[k] : 0])),
      ...(Array.isArray(l.tr) && l.tr.length === LOOK.traits && l.tr.every((v) => isInt(v, -LOOK.amp, LOOK.amp)) && l.tr.some(Boolean) ? { tr: [...l.tr] } : {}) } : {}), // старите герои нямат номер на лице и пазят своето
  };
}

/** Стар запис с един ред: уменията, които героят вече владее, а ги няма на лентата, слизат във втория. */
export function secondRow(raw, bar, c) {
  if ((raw?.length || 0) > 10) return bar;
  const free = abilitiesOf(c).filter((a) => !ABILITIES[a].common && knowsAbility(c, a) && !bar.includes(a));
  return bar.map((b, i) => (b == null && i >= 10 ? free.shift() ?? null : b));
}

export function installAccounts(G) {
  const { world, storage } = G;
  const tokens = new Map();            // token → потребител (само в паметта)
  const online = new Map();            // потребител → сесия
  const failed = new Map();            // адрес → кофа за опити
  const { accounts, chars, names } = G; G.online = online;

  const summary = (acc) => acc.chars.map((id) => { const c = liveChar(id); return { id, name: c.name, race: c.race, classId: c.classId, level: c.level, look: c.look, equip: Object.fromEntries(Object.entries(c.equipment || {}).filter(([, v]) => v).map(([k, v]) => [k, v.item])), ...(c.made ? { made: true } : {}) }; }); // made: роден в този свят
  const liveChar = (id) => { for (const p of world.players.values()) if (p.charId === id) return p; return chars.get(id); };
  /** changed: само ако има разлика, за да не прекъсва създаването на герой. */
  G.sendChars = (s, changed) => { const l = summary(s.account), sig = JSON.stringify(l); if (changed && sig === s.charsSig) return; s.charsSig = sig; s.send({ t: 'chars', chars: l }); };

  /** До самото място: двама нови не се появяват един в друг. */
  const nearSpot = (x, z) => { for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28, r = Math.random() * 3, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; if (isWalkable(X, Z)) return { x: X, y: heightAt(X, Z), z: Z }; } return G.findSpot(x, z); };
  /** spine: истински нов герой минава през гръбнака; пробните играчи не. */
  function newChar(acc, { name, race, classId, look }, spine = false) {
    const cls = CLASSES[classId], begin = startOf({ start: startForRace(race) }), city = POIS_[begin.id], inv = new Array(BASE_SLOTS).fill(null), equipment = {};
    for (const s of EQUIP_SLOTS) equipment[s] = own(ITEMS, cls.startEquip?.[s]) ? { item: cls.startEquip[s] } : null;
    for (const { item, qty } of cls.startItems || []) addItem(inv, item, qty);
    const quest = spine ? firstQuest(begin.id) : null, from = quest && begin.spawn && POIS_[begin.spawn.poi], spot = from ? nearSpot(from.x + begin.spawn.dx, from.z + begin.spawn.dz) : G.findSpot(city.x, city.z), first = own(NPCS, giverFor(race)); // гледа към първия човек с работа за него
    const c = {
      id: 'c' + G.meta.nextChar++, uid: newUid(), rev: 1, made: true, user: acc.key, name, race, classId, look: sanitizeLook(look, race), gear: 100, scale: MAX_LEVEL, level: 1, xp: 0, gold: 10,
      hp: null, res: null, x: spot.x, y: spot.y, z: spot.z, yaw: from ? 0 : first ? Math.atan2(city.x + first.x - spot.x, city.z + first.z - spot.z) : 0, baseSlots: BASE_SLOTS, bags: new Array(BAG_SLOTS).fill(null), inventory: inv, equipment, foods: [], cooldowns: {},
      quests: { active: quest ? [{ id: quest, progress: QUESTS[quest].objectives.map(() => 0), keys: questKeys(quest) }] : [], done: [] }, zmeyche: null, talents: {}, talentVer: TALENT_VER, bar: new Array(BAR_SIZE).fill(null), visited: [begin.id], discovered: from ? [begin.id, begin.spawn.poi] : [begin.id], start: begin.id,
      profs: startProfs(), pvp: false, created: world.now,
    };
    abilitiesOf(c).filter((a) => knowsAbility(c, a) && !ABILITIES[a].common).slice(0, 9).forEach((a, i) => { c.bar[i] = a; });
    c.bar[9] = 'home'; c.home = begin.home;
    return c;
  }

  const SEEN = /^[A-Za-z0-9+/=_-]{0,4096}$/; // разкритата част от картата: пише я и я чете само клиентът
  G.on('seen', { state: 'game' }, (s, m) => { if (typeof m.d === 'string' && SEEN.test(m.d)) s.player.seen = m.d; });
  /** Стар герой без дом: „Път към дома“ каца на последното свободно място в първия ред, а ако е пълен, във втория. */
  const withHome = (bar, c) => { if (c.home === undefined && !bar.includes('home')) { let i = bar.lastIndexOf(null, 9); if (i < 0) i = bar.indexOf(null); if (i >= 0) bar[i] = 'home'; } return bar; };
  /** Записан герой → чиста, проверена обвивка за E player. */
  function fromSave(c) {
    const now = world.now, start = cleanStart(c.start, c.race), equipment = {}, talents = c.talentVer === TALENT_VER ? cleanTalents(c.talents, c.classId, c.level) : {}, profs = startProfs();
    for (const s of EQUIP_SLOTS) { const it = own(ITEMS, c.equipment?.[s]?.item); equipment[s] = it && slotsOf(it.slot).includes(s) ? { item: it.id } : null; }
    for (const id in c.profs || {}) if (own(PROFESSIONS, id) && isInt(c.profs[id]?.level, 0, PROF_MAX)) profs[id] = { level: c.profs[id].level, xp: Math.max(0, c.profs[id].xp | 0) };
    const cooldowns = {};
    for (const id in c.cooldowns || {}) if (isNum(c.cooldowns[id] / 1000)) cooldowns[id] = now + c.cooldowns[id];
    const done = [...new Set(c.quests?.done || [])].filter((id) => typeof id === 'string');
    const baseSlots = isInt(c.baseSlots, 1, INV_SIZE) ? c.baseSlots : INV_SIZE, spill = []; // без baseSlots е герой отпреди чантите
    const bags = Array.from({ length: BAG_SLOTS }, (_, i) => (bagSlots(c.bags?.[i]?.item) ? { item: c.bags[i].item } : null));
    const inventory = sanitizeInv(c.inventory, bags.reduce((n, b) => n + (b ? bagSlots(b.item) : 0), baseSlots), spill);
    if (spill.length) G.refund(c.id, spill); // чанта или куп са се смалили в данните: излишното идва във вързоп
    return {
      charId: c.id, uid: c.uid, rev: c.rev, made: c.made, trueName: c.trueName, user: c.user, name: c.name, race: c.race, classId: c.classId, look: c.look, gear: isNum(c.gear) ? Math.max(0, Math.min(100, c.gear)) : 100, level: Math.max(1, Math.min(MAX_LEVEL, c.level | 0)), xp: Math.max(0, c.xp | 0), gold: Math.max(0, Math.floor(c.gold) || 0),
      x: c.x, y: c.y, z: c.z, yaw: c.yaw || 0, baseSlots, bags, inventory, equipment, talents, profs, cooldowns,
      foods: (c.foods || []).filter((f) => own(ITEMS, f.item)?.food && f.left > 0).map((f) => ({ item: f.item, until: now + f.left })),
      quests: { active: restoreQuests(c.quests?.active), done: done.filter((id) => own(QUESTS, id)) }, oldDone: done.filter((id) => !own(QUESTS, id)),
      bar: secondRow(c.bar, withHome(Array.from({ length: BAR_SIZE }, (_, i) => c.bar?.[i] ?? null), c), c), home: own(POIS_, c.home)?.kind === 'city' ? c.home : startOf({ start }).home, start, seen: typeof c.seen === 'string' && SEEN.test(c.seen) ? c.seen : '',
      visited: (c.visited || []).filter((id) => own(POIS_, id)), discovered: new Set((c.discovered || []).filter((id) => own(POIS_, id))), pvp: !!c.pvp,
      auras: (Array.isArray(c.auras) ? c.auras : []).filter((a) => keepsAura(a) && a.left > 0).map((a) => ({ aura: a.aura, until: now + Math.min(a.left, AURAS[a.aura].duration * 1000), stacks: isInt(a.stacks, 1, AURAS[a.aura].maxStacks || 1) ? a.stacks : 1, src: null, nextTick: 0 })),
      savedHp: c.hp, savedRes: c.res, wasDead: !!c.dead, created: c.created,
    };
  }
  G.toSave = (p) => {
    const now = world.now, cooldowns = {}, at = p.ride ? G.rideEnd(p) : p.yz === 2 ? G.ezdaDolu(p) : p.dungeon ? G.dungeonDoor(p) : p;
    for (const id in p.cooldowns) if (p.cooldowns[id] > now) cooldowns[id] = p.cooldowns[id] - now;
    return {
      id: p.charId, uid: p.uid, rev: p.rev, made: p.made, trueName: p.trueName, user: p.user, name: p.name, race: p.race, classId: p.classId, look: p.look, gear: r2(p.gear), scale: MAX_LEVEL, level: p.level, xp: p.xp, gold: p.gold,
      hp: Math.round(p.hp), res: Math.round(p.res), dead: p.dead, x: r2(at.x), y: r2(at.y), z: r2(at.z), yaw: r2(p.yaw), baseSlots: p.baseSlots, bags: p.bags, inventory: p.inventory, equipment: p.equipment,
      foods: p.foods.map((f) => ({ item: f.item, left: f.until - now })), cooldowns, quests: { active: p.quests.active.map((q) => ({ id: q.id, progress: q.progress, keys: questKeys(q.id) })), done: [...p.quests.done, ...p.oldDone] },
      auras: p.auras.filter((a) => keepsAura(a) && a.until > now).map((a) => ({ aura: a.aura, left: a.until - now, stacks: a.stacks || 1 })), talents: p.talents, talentVer: TALENT_VER, bar: p.bar, home: p.home, start: p.start, seen: p.seen,
      visited: p.visited, discovered: [...p.discovered], profs: p.profs, pvp: p.pvp, created: p.created,
    };
  };

  /** Налучкване на един акаунт от много адреси: след 10 грешни опита поред следващите чакат до минута. Адрес, от който собственикът вече е влизал, не чака, за да не го заключи чужд човек. */
  /** Официален свят: до 10 нови акаунта на ден от един адрес, за да не се пълни базата с празни. */
  const born = new Map(), crowded = (s) => { if (!G.official) return false; if (born.size > 5000) for (const [k, v] of born) if (world.now - v.at > 864e5) born.delete(k); let b = born.get(s.ip); if (!b || world.now - b.at > 864e5) born.set(s.ip, b = { n: 0, at: world.now }); return ++b.n > 10; };
  const wrong = new Map(), WAIT = tx('Твърде много грешни опити за този акаунт. Изчакай минута и пробвай пак.');
  const held = (s, key) => { const w = wrong.get(key); return !!w && w.until > world.now && !accounts.get(key)?.seenFrom?.has(s.ip); };
  const miss = (key) => { if (wrong.size > 5000) for (const [k, v] of wrong) if (v.until < world.now - 36e5) wrong.delete(k); const w = wrong.get(key) || { n: 0, until: 0 }; if (w.until && world.now - w.until > 36e5) w.n = 0; w.n++; w.until = w.n >= 10 ? world.now + Math.min(60e3, 5e3 * 2 ** Math.min(4, w.n - 10)) : world.now; wrong.set(key, w); };
  function login(s, acc, proved = true) {
    if (acc.banned) return s.error(tx('Този акаунт е спрян заради нарушени правила. Въпроси: zemya681@agentmail.to'), 'banned'); // proved: доказал е паролата или ключа; жетонът само продължава сесия и не нулира грешните опити
    if (proved) wrong.delete(acc.key); if (!acc.seenFrom) Object.defineProperty(acc, 'seenFrom', { value: new Set() }); /* само в паметта, не се записва */ acc.seenFrom.add(s.ip); if (acc.seenFrom.size > 8) acc.seenFrom.delete(acc.seenFrom.values().next().value);
    const old = online.get(acc.key);
    if (old && old !== s) { old.error(tx('Влязоха в акаунта ти от друго място.'), 'replaced'); old.drop(); }
    s.account = acc; online.set(acc.key, s); G.pokanaLogin(s);
    // Админ в официалния свят е само собственикът: акаунт от приложението (парола може да се налучка), направен преди да бъде вписан (иначе някой може да заеме името пръв)
    const o = G.owner?.(); s.owner = !!o && acc.key === o.name.normalize('NFC').toLowerCase() && !!acc.app && !acc.pass && acc.created <= o.at && o.fits(s.ownerKey);
    const tk = token(); tokens.set(tk, acc.key);
    if (tokens.size > 5000) tokens.delete(tokens.keys().next().value);
    s.send({ t: 'authOk', token: tk, chars: summary(acc), ...(G.official ? { official: true } : {}) });
  }
  /** Жетон → ключ на акаунта, ако точно сега е влязъл (за POST /report). */
  G.userOf = (tk) => { const k = tokens.get(tk); return k !== undefined && online.has(k) ? k : null; };
  G.logout = (s) => { if (s.account && online.get(s.account.key) === s) online.delete(s.account.key); s.account = null; s.owner = false; };

  G.on('auth', { state: 'any' }, (s, m) => {
    if (s.player) return s.error(tx('Вече си в играта.'));
    if (failed.size > 5000) failed.clear();
    let b = failed.get(s.ip); if (!b) failed.set(s.ip, b = bucket(1, 15)); // scrypt е нарочно бавен: без ограничение спира играта
    if (!b(world.now)) return s.error(tx('Твърде много опити. Изчакай малко и пробвай пак.'), 'rate');
    if (m.mode === 'token') { s.ownerKey = typeof m.owner === 'string' && /^[0-9a-f]{64}$/.test(m.owner) ? m.owner : null;
      const acc = typeof m.token === 'string' && accounts.get(tokens.get(m.token));
      if (!acc) return s.error(tx('Сесията е изтекла. Влез отново.'), 'auth');
      tokens.delete(m.token); return login(s, acc, false);
    }
    s.ownerKey = typeof m.owner === 'string' && /^[0-9a-f]{64}$/.test(m.owner) ? m.owner : null; // вторият ключ на собственика, само от неговия компютър
    // Вход от приложението: ключ за точно този свят вместо парола. Стар акаунт с парола се свързва веднъж: сам в света на домакина, другаде след паролата му.
    const appKey = typeof m.app === 'string' && /^[0-9a-f]{64}$/.test(m.app) ? m.app : null, appUser = typeof m.appUser === 'string' && USER_RE.test(m.appUser) ? m.appUser.normalize('NFC').toLowerCase() : null;
    const bind = (a) => { if (appKey && appUser) { a.app = storage.hash(appKey); a.appUser = appUser; } return a; };
    if (m.mode === 'app') {
      if (!appKey || !appUser) return s.error(tx('Непознат вид вход.'), 'auth');
      if (held(s, appUser)) return s.error(WAIT, 'rate');
      const acc = accounts.get(appUser), all = [acc, ...[...accounts.values()].filter((a) => a !== acc && a.appUser === appUser)].filter((a) => a?.app && a.appUser === appUser).slice(0, 4), hit = all.find((a) => storage.verify(appKey, a.app));
      if (hit) return login(s, hit);
      if (acc && s.admin && m.own === true && !acc.app) return login(s, bind(acc));
      if (acc?.app) miss(appUser);
      // От браузъра играчът сам казва дали акаунтът е стар (have): тогава нов не се прави заради сбъркано име
      if (m.have === true && !acc?.pass) return s.error(tx('Грешно име или парола.'), 'auth');
      if (m.have === false && acc) return s.error(tx('Това име вече е заето. Избери друго или влез с „Вече имам акаунт“.'), 'taken');
      if (acc) return s.error(tx('В този свят вече има акаунт {name}. Ако е твой, въведи паролата му веднъж. Ако не е, направи нов с друго име.', { name: acc.user }), 'link');
      if (crowded(s)) return s.error(tx('От този адрес днес са направени твърде много акаунти. Опитай пак утре.'), 'rate');
      const a = bind({ key: appUser, user: m.appUser.normalize('NFC'), chars: [], created: world.now }); accounts.set(a.key, a); return login(s, a);
    }
    if (typeof m.user !== 'string' || typeof m.pass !== 'string') return s.error(tx('Въведи име и парола.'), 'auth');
    const user = m.user.trim().normalize('NFC'), key = user.toLowerCase();
    if (!USER_RE.test(user)) return s.error(tx('Името на акаунта е от 3 до 20 букви, цифри, _ или -.'), 'auth');
    if (m.pass.length < 4 || m.pass.length > 100) return s.error(tx('Паролата е от 4 до 100 знака.'), 'auth');
    const acc = accounts.get(key);
    if (m.mode === 'register') {
      if (acc) return s.error(tx('Този акаунт вече съществува.'), 'auth');
      const weak = storage.local ? null : weakPass(m.pass, user); if (weak) return s.error(weak === 'short' ? tx('Паролата трябва да е поне 8 знака.') : tx('Тази парола се отгатва лесно. Избери друга, например три случайни думи.'), 'auth');
      if (crowded(s)) return s.error(tx('От този адрес днес са направени твърде много акаунти. Опитай пак утре.'), 'rate');
      const a = { key, user, pass: storage.hash(m.pass), chars: [], created: world.now };
      accounts.set(key, bind(a)); return login(s, a);
    }
    if (m.mode !== 'login') return s.error(tx('Непознат вид вход.'), 'auth');
    if (acc && !acc.pass) return s.error(tx('Този акаунт е направен от приложението. Влез от него.'), 'auth');
    if (acc && held(s, key)) return s.error(WAIT, 'rate');
    if (!acc || !storage.verify(m.pass, acc.pass)) { if (acc) miss(key); return s.error(tx('Грешно име или парола.'), 'auth'); }
    login(s, bind(acc));
  });

  /** Акаунтът на собственика (sobstvenik.txt) не се трие от играта, дори да не е влязъл с втория си ключ. */
  const isOwner = (acc) => { const o = G.owner?.(); return !!o && acc.key === o.name.normalize('NFC').toLowerCase(); };
  /** Официален свят: играчът трие своя акаунт завинаги. Трие се само акаунтът, в който е влязъл, и само с паролата му (или ключа от нея), със същите граници като входа.
   *  Отговорът тръгва чак когато базата е записала изтриването. */
  G.on('deleteAccount', { state: 'any', dead: true }, (s, m) => {
    const acc = s.account; if (!acc) return s.error(tx('Първо влез в акаунта си.'));
    if (!G.official) return s.error(tx('Акаунт се трие оттук само в официалния свят.'), 'erase');
    if (m.sure !== true) return;
    if (failed.size > 5000) failed.clear();
    let b = failed.get(s.ip); if (!b) failed.set(s.ip, b = bucket(1, 15));
    if (!b(world.now)) return s.error(tx('Твърде много опити. Изчакай малко и пробвай пак.'), 'rate');
    if (isOwner(acc)) return s.error(tx('Това е акаунтът на собственика и не се трие оттук.'), 'erase');
    const mine = 'del|' + acc.key; // отделен брояч: презареждане на отворена чужда игра влиза пак, но не дава нови опити
    if (wrong.get(acc.key)?.until > world.now || wrong.get(mine)?.until > world.now) return s.error(WAIT, 'rate'); // тук и познатият адрес чака: отворена чужда игра не е вход
    const app = typeof m.app === 'string' && /^[0-9a-f]{64}$/.test(m.app) ? m.app : null, pass = typeof m.pass === 'string' && m.pass.length >= 4 && m.pass.length <= 100 ? m.pass : null;
    if (!(app && acc.app ? storage.verify(app, acc.app) : pass && acc.pass ? storage.verify(pass, acc.pass) : false)) { miss(acc.key); miss(mine); return s.error(tx('Паролата не е вярна. Нищо не е изтрито.'), 'erase'); }
    if (s.player) G.leaveWorld(s);
    const uids = [];
    for (const id of [...acc.chars]) {
      const live = G.byChar.get(id); if (live) G.removePlayer(live); // останал в света заради бой
      const c = chars.get(id); if (!c) continue; uids.push(c.uid); G.partyForget(id); G.dropHero(c); G.goneHeroes.delete(c.uid);
    }
    accounts.delete(acc.key); G.rodForget(acc.key); wrong.delete(acc.key); wrong.delete(mine); for (const [k, v] of tokens) if (v === acc.key) tokens.delete(k);
    G.logout(s); storage.forget?.({ key: acc.key, created: acc.created });
    const bye = (late) => { s.send({ t: 'accountGone', ...(late ? { late: true } : {}) }); s.drop(); }; // late: базата се бави; изтриването чака следващия запис
    Promise.resolve().then(() => G.save(true)).then(() => bye(false), (e) => { console.error('Изтриването още не е записано:', e.message); bye(true); });
  });

  /** Герой без акаунт за пробните играчи (bots.js): не влиза в chars и names. */
  G.strayHero = (o) => { const n = G.meta.nextChar, h = fromSave(newChar({ key: '' }, o)); G.meta.nextChar = n; return { ...h, charId: 'bot' + h.uid }; };
  G.on('createChar', { state: 'account' }, (s, m) => {
    const acc = s.account;
    if (acc.chars.filter((id) => liveChar(id).made).length >= MAX_CHARS) return s.error(tx('Можеш да имаш най-много {n} герои.', { n: MAX_CHARS }));
    const name = typeof m.name === 'string' ? m.name.trim().normalize('NFC') : '';
    if (!NAME_RE.test(name)) return s.error(tx('Името е от 2 до 16 букви, само на кирилица или само на латиница.'), 'name');
    if (!own(RACES, m.race)) return s.error(tx('Избери раса.'));
    if (!own(CLASSES, m.classId)) return s.error(tx('Избери клас.'));
    const low = name.toLowerCase();
    if (names.has(low)) return s.error(tx('Това име вече е заето.'), 'name');
    const c = newChar(acc, { name: name[0].toUpperCase() + name.slice(1).toLowerCase(), race: m.race, classId: m.classId, look: m.look }, G.spine !== false);
    chars.set(c.id, c); G.byUid.set(c.uid, c.id); names.set(low, c.id); acc.chars.push(c.id);
    G.heroSend(c); G.sendChars(s);
  });
  G.on('deleteChar', { state: 'account' }, (s, m) => {
    if (!s.account.chars.includes(m.charId)) return s.error(tx('Няма такъв герой.'));
    if (G.byChar.has(m.charId)) return s.error(tx('Героят ти още е в света. Изчакай малко.'));
    G.dropHero(chars.get(m.charId));
    G.sendChars(s);
  });
  G.on('enter', { state: 'account' }, (s, m) => {
    if (!s.account.chars.includes(m.charId)) return s.error(tx('Няма такъв герой.'));
    if (G.heroStale(s, m.charId)) return s.error(tx('По-новото от този герой още не е дошло в този свят. Изчакай малко или влез наново.'), 'stale');
    const live = G.byChar.get(m.charId);
    if (live) G.resumePlayer(s, live); else {
      G.enterWorld(s, fromSave(chars.get(m.charId))); const p = s.player; G.heroEnter(p);
      if (p.trueName) world.system(p, tx('Името {name} тук е заето. В този свят те наричат {name2}.', { name: p.trueName, name2: p.name }));
    }
  });
  G.on('leave', { state: 'game', dead: true }, (s) => { G.leaveWorld(s); G.sendChars(s); });
}
