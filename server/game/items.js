// Раница, чанти, екипировка, храна и отвари, занаяти, таланти, търговци, пътуване, кон.
import { slotFor, EQUIP_SLOTS, FOOD_SLOTS, STATION_RANGE, INTERACT_RANGE, PROF_MAX, MAIN_PROFS, MOUNT_CAST_MS, POIS_, startOf, giftRide } from './refs.js';
import { talentPointsAt, TALENT_GATE, profXpFor } from '../../shared/formulas.js';
import { ITEMS } from '../../shared/data/items.js';
import { RECIPES } from '../../shared/data/recipes.js';
import * as W from '../../shared/world.js';
import { NPCS } from '../../shared/data/npcs.js';
import { PROFESSIONS } from '../../shared/data/professions.js';
import { RACES } from '../../shared/data/races.js';
import { CLASSES } from '../../shared/data/classes.js';
import { TALENTS } from '../../shared/data/talents.js';
import { own, isInt, within, dist2, randInt } from './util.js';
import { addAll, addItem, bagSlots, cloneInv, countItem, exchange, moveSlot, resizeSection } from './inventory.js';
import { knowsAbility, BAR_SIZE } from './accounts.js';
import { perk, buyCost } from '../../shared/data/races.js';
import { repairCost, GEAR_LOW } from '../../shared/formulas.js';
import { AURAS } from '../../shared/data/auras.js';
import { tx } from './text.js';

export const SELL_RATE = 1;              // част от value, която търговецът плаща (той продава на 2 × value)
export const SADDLE = 'saddle_horse';
export const MOUNT_LEVEL = 9;
export const travelCost = (a, b) => Math.ceil(5 + Math.sqrt(dist2(a, b)) / 60);
const NEED_STATION = { // цели изречения: на други езици думата се мени според предмета
  workbench: tx('Трябва ти тезгях наблизо.'), forge: tx('Трябва ти ковачница наблизо.'), cooking: tx('Трябва ти огнище наблизо.'),
  cauldron: tx('Трябва ти казан наблизо.'), loom: tx('Трябва ти стан наблизо.'),
};

export function installItems(G) {
  const { world } = G;
  G.itemOk = (id) => !!own(ITEMS, id);
  // най-ниската цена в играта за всеки предмет: продажбата никога не бива да е по-изгодна
  const minBuy = new Map();
  for (const n of Object.values(NPCS)) for (const v of n.vendor || []) minBuy.set(v.item, Math.min(v.price, minBuy.get(v.item) ?? Infinity));
  const sellPrice = (it) => Math.min(Math.max(it.value > 0 ? 1 : 0, Math.floor((it.value || 0) * SELL_RATE)), Math.floor((minBuy.get(it.id) ?? Infinity) / 2));
  G.sellPrice = sellPrice;

  G.invChanged = (p) => { world.dirty(p, 'inventory'); G.refreshQuests(p); G.tradeCheck(p); };
  /** Дава предмети; каквото не се побере, пада в торба на земята (нищо не изчезва). */
  G.give = (p, items, where = p) => {
    const rest = [];
    for (const { item, qty } of items) { const left = addItem(p.inventory, item, qty); if (left) rest.push({ item, qty: left }); }
    if (rest.length) { G.dropBag(p, rest, where, tx('Торба с плячка')); world.toast(p, tx('Раницата е пълна! Останалото е в торба на земята.'), 'error'); }
    G.invChanged(p);
  };
  G.profLevel = (p, id) => (p.profs[id] ? p.profs[id].level + (RACES[p.race]?.prof?.[id] || 0) : -1);
  G.gainProf = (p, id, xp) => {
    const pr = p.profs[id];
    if (!pr || !(xp > 0) || pr.level >= PROF_MAX) return;
    pr.xp += Math.round(xp); let up = false;
    while (pr.level < PROF_MAX && pr.xp >= profXpFor(pr.level)) { pr.xp -= profXpFor(pr.level); pr.level++; up = true; }
    if (pr.level >= PROF_MAX) pr.xp = 0;
    if (up) world.toast(p, tx('{prof}: {level}', { prof: ['PROFESSIONS', id], level: pr.level }), 'info');
    world.dirty(p, 'profs');
  };

  const slotAt = (p, i) => (isInt(i, 0, p.inventory.length - 1) ? p.inventory[i] : null);

  G.on('moveItem', { state: 'game' }, (s, m) => {
    const p = s.player;
    if (!isInt(m.from, 0, p.inventory.length - 1) || !isInt(m.to, 0, p.inventory.length - 1)) return;
    if (moveSlot(p.inventory, m.from, p.inventory, m.to, m.qty ?? undefined)) { world.dirty(p, 'inventory'); G.tradeCheck(p); }
  });
  G.on('dropItem', { state: 'game' }, (s, m) => {
    const p = s.player, it = slotAt(p, m.inv);
    if (!it || !isInt(m.qty ?? it.qty, 1, it.qty)) return;
    it.qty -= m.qty ?? it.qty; if (!it.qty) p.inventory[m.inv] = null;
    G.invChanged(p);
  });

  function equip(s, i, want) {
    const p = s.player, st = slotAt(p, i), it = st && ITEMS[st.item];
    if (!it) return;
    const at = it.slot && slotFor(p.equipment, it, ITEMS, want);
    if (!at) return s.error(tx('Това не може да се облече.'));
    if ((it.level || 1) > p.level) return s.error(tx('Нужно е ниво {level}.', { level: it.level }));
    if (it.classes && !it.classes.includes(p.classId)) return s.error(tx('Твоят клас не може да носи това.'));
    if (it.weapon && it.slot === 'weapon' && !CLASSES[p.classId].weapons.includes(it.weapon.kind)) return s.error(tx('Не умееш да си служиш с такова оръжие.'));
    const old = p.equipment[at];
    if (st.qty > 1) { // от куп: старото отива на свободно място
      if (old && !p.inventory.includes(null)) return s.error(tx('Раницата е пълна.'));
      st.qty--; if (old) addItem(p.inventory, old.item, 1);
    } else p.inventory[i] = old ? { item: old.item, qty: 1 } : null;
    p.equipment[at] = { item: it.id };
    world.recalc(p); world.dirty(p, 'equipment'); G.invChanged(p);
  }
  G.on('equip', { state: 'game' }, (s, m) => equip(s, m.inv, m.slot));
  G.on('unequip', { state: 'game' }, (s, m) => {
    const p = s.player;
    if (!EQUIP_SLOTS.includes(m.slot) || !p.equipment[m.slot]) return;
    if (addItem(p.inventory, p.equipment[m.slot].item, 1)) return s.error(tx('Раницата е пълна.'));
    p.equipment[m.slot] = null;
    world.recalc(p); world.dirty(p, 'equipment'); G.invChanged(p);
  });

  // --- чанти: клетките им се редят след основните, в реда на местата
  const sectionAt = (p, slot) => { let n = p.baseSlots; for (let i = 0; i < slot; i++) if (p.bags[i]) n += bagSlots(p.bags[i].item); return n; };
  /** Сменя чантата на едно място като една сделка: или всичко се побира, или нищо не се променя. */
  function swapBag(p, slot, next, inv) {
    const old = p.bags[slot], r = resizeSection(inv, sectionAt(p, slot), old ? bagSlots(old.item) : 0, next ? bagSlots(next) : 0);
    if (!addAll(r.inv, old ? [...r.spill, { item: old.item, qty: 1 }] : r.spill)) return false;
    p.inventory = r.inv; p.bags[slot] = next ? { item: next } : null;
    world.dirty(p, 'bags'); G.invChanged(p); return true;
  }
  function equipBag(s, i, want) {
    const p = s.player, st = slotAt(p, i), it = st && ITEMS[st.item];
    if (!it) return;
    if (!bagSlots(it.id)) return s.error(tx('Това не е чанта.'));
    if ((it.level || 1) > p.level) return s.error(tx('Нужно е ниво {level}.', { level: it.level }));
    const slot = want ?? p.bags.indexOf(null);
    if (!isInt(slot, 0, p.bags.length - 1)) return s.error(tx('Нямаш свободно място за чанта.'));
    const inv = cloneInv(p.inventory); if (--inv[i].qty <= 0) inv[i] = null;
    if (!swapBag(p, slot, it.id, inv)) s.error(tx('Предметите няма да се поберат. Първо освободи място.'));
  }
  G.on('equipBag', { state: 'game' }, (s, m) => equipBag(s, m.inv, m.slot));
  G.on('unequipBag', { state: 'game' }, (s, m) => {
    const p = s.player;
    if (!isInt(m.slot, 0, p.bags.length - 1) || !p.bags[m.slot]) return;
    if (!swapBag(p, m.slot, null, p.inventory)) s.error(tx('Предметите няма да се поберат. Първо освободи място.'));
  });

  const consume = (p, i) => { const st = p.inventory[i]; if (--st.qty <= 0) p.inventory[i] = null; G.invChanged(p); };
  G.on('use', { state: 'game' }, (s, m) => {
    const p = s.player, now = world.now, st = slotAt(p, m.inv), it = st && ITEMS[st.item];
    if (!it) return;
    if (it.id === SADDLE) return mount(s, !p.mounted);
    if (bagSlots(it.id)) return equipBag(s, m.inv);
    if (it.slot) return equip(s, m.inv);
    if (world.combat?.modsOf(p)?.stunned) return s.error(tx('Зашеметен си.'));
    if (it.food) {
      const lasts = it.food.duration * 1000 * perk(p.race, 'food'), same = p.foods.find((f) => f.item === it.id);
      if (same && same.until - now > it.food.duration * 500) return s.error(tx('Още си сит от това.'));
      if (!same && p.foods.length >= FOOD_SLOTS) return s.error(tx('Не можеш да хапнеш повече.'));
      if (same) same.until = now + lasts; else p.foods.push({ item: it.id, until: now + lasts });
      consume(p, m.inv); world.recalc(p); world.dirty(p, 'foods');
    } else if (it.potion) {
      const key = 'item:' + it.id, po = it.potion;
      if (p.cooldowns[key] > now) return s.error(tx('Още не можеш да пиеш това.'));
      p.cooldowns[key] = now + (po.cooldown || 0) * 1000;
      consume(p, m.inv); world.dirty(p, 'cooldowns');
      if (po.hp) { const n = Math.min(po.hp, p.maxHp - p.hp); p.hp += n; world.emit({ k: 'heal', src: p.id, tgt: p.id, amount: Math.round(n), ability: null }, p.x, p.z); }
      if (po.res) p.res = Math.min(p.maxRes, p.res + po.res);
      if (po.stamina) p.stamina = Math.min(p.maxStamina, p.stamina + po.stamina);
      if (po.aura) world.combat?.addAura(p, p, po.aura, it.id.startsWith('elixir_') ? { duration: AURAS[po.aura].duration * perk(p.race, 'food') } : undefined);
    } else s.error(tx('Това не се ползва така.'));
  });

  // --- занаяти
  G.stationNear = (p, fn) => (W.STATIONS || []).some((st) => st.fn === fn && within(p, st, STATION_RANGE));
  G.on('craft', { state: 'game' }, (s, m) => {
    const p = s.player, r = own(RECIPES, m.recipe), qty = m.qty ?? 1;
    if (!r || !G.itemOk(r.out.item)) return s.error(tx('Няма такава рецепта.'));
    if (!isInt(qty, 1, 50)) return;
    if ((r.level || 1) > p.level) return s.error(tx('Нужно е ниво {level}.', { level: r.level }));
    if (r.prof) {
      if (!p.profs[r.prof]) return s.error(tx('Трябва да учиш „{prof}“.', { prof: ['PROFESSIONS', r.prof] }));
      if (G.profLevel(p, r.prof) < (r.profLevel || 0)) return s.error(tx('Нужно е умение {level} по „{prof}“.', { level: r.profLevel, prof: ['PROFESSIONS', r.prof] }));
    }
    if (r.station && !G.stationNear(p, r.station)) return s.error(NEED_STATION[r.station] || tx('Трябва ти станция наблизо.'));
    const err = exchange(p.inventory, r.cost.map((c) => ({ item: c.item, qty: c.qty * qty })), [{ item: r.out.item, qty: r.out.qty * qty }]);
    if (err) return s.error(err === 'cost' ? tx('Не ти стигат материали.') : tx('Раницата е пълна.'));
    if (r.prof) G.gainProf(p, r.prof, (r.xp || 0) * qty); else world.gainXp(p, (r.xp || 0) * qty);
    G.invChanged(p);
    world.send(p, { t: 'loot', items: [{ item: r.out.item, qty: r.out.qty * qty }], gold: 0, xp: 0 });
  });

  // --- NPC услуги. npc = id на съществото или id от NPCS
  const npcFor = (s, ref, role) => {
    const e = typeof ref === 'string' ? world.entities.get(ref) || G.npcByDef.get(ref) : null;
    if (!e || e.kind !== 'npc') { s.error(tx('Няма такъв човек тук.')); return null; }
    if (!within(s.player, e, INTERACT_RANGE + 1.5)) { s.error(tx('Твърде далеч си.')); return null; }
    if (role && !role(e.def)) { s.error(tx('Този човек не може да ти помогне с това.')); return null; }
    return e;
  };
  G.on('vendor', { state: 'game' }, (s, m) => {
    const p = s.player, e = npcFor(s, m.npc, (d) => d.vendor?.length);
    if (!e) return;
    if (m.op === 'buy') {
      const v = e.def.vendor.find((x) => x.item === m.item), qty = m.qty ?? 1;
      if (!v || !G.itemOk(v.item) || !isInt(qty, 1, 100)) return s.error(tx('Не го продава.'));
      const cost = buyCost(p.race, v.price, qty);
      if (p.gold < cost) return s.error(tx('Нямаш достатъчно злато.'));
      if (exchange(p.inventory, [], [{ item: v.item, qty }])) return s.error(tx('Раницата е пълна.'));
      p.gold -= cost; world.dirty(p, 'gold'); G.invChanged(p);
    } else if (m.op === 'repair') {
      const cost = repairCost(p.gear, p.level);
      if (!cost) return s.error(tx('Снаряжението ти е здраво.'));
      if (p.gold < cost) return s.error(tx('Нямаш достатъчно злато.'));
      const worn = p.gear <= 0; p.gold -= cost; p.gear = 100; world.dirty(p, 'gold', 'gear'); if (worn) world.recalc(p);
      world.toast(p, tx('Снаряжението ти е като ново.'), 'info');
    } else if (m.op === 'sell') {
      const st = slotAt(p, m.inv), qty = m.qty ?? st?.qty;
      if (!st || !isInt(qty, 1, st.qty)) return;
      const price = sellPrice(ITEMS[st.item]);
      if (!(price > 0)) return s.error(tx('Търговецът не иска това.'));
      st.qty -= qty; if (!st.qty) p.inventory[m.inv] = null;
      p.gold += price * qty; world.dirty(p, 'gold'); G.invChanged(p);
    }
  });
  /** Снаряжението се износва от удари и от смърт. */
  world.wear = (p, n) => {
    if (p.gear <= 0 || !EQUIP_SLOTS.some((k) => p.equipment[k])) return;
    const was = p.gear; p.gear = Math.max(0, was - n * perk(p.race, 'wear'));
    if (Math.ceil(was) !== Math.ceil(p.gear)) world.dirty(p, 'gear');
    if (!p.gear) { world.recalc(p); world.toast(p, tx('Снаряжението ти се износи. Поправи го при търговец.'), 'error'); }
    else if (was > GEAR_LOW && p.gear <= GEAR_LOW) world.toast(p, tx('Снаряжението ти се износва. Поправи го при търговец.'), 'info');
  };
  /** Подарената първа конска поща: от началното селище, веднъж, след края на началната история. */
  const giftOf = (p, e) => { const to = e.def.city === startOf(p).id && giftRide(p, p.quests.done, p.visited); return to ? [{ to, cost: 0 }] : []; };
  G.travelList = (p, e) => p.visited.filter((c) => c !== e.def.city).map((to) => ({ to, cost: travelCost(POIS_[e.def.city], POIS_[to]) })).concat(giftOf(p, e));
  G.on('travel', { state: 'game' }, (s, m) => {
    const p = s.player, e = npcFor(s, m.npc, (d) => d.role === 'travel');
    if (!e) return;
    const o = G.travelList(p, e).find((x) => x.to === m.to);
    if (!o) return s.error(tx('Не познаваш пътя дотам. Първо го извърви сам.'));
    if (p.combatUntil > world.now) return s.error(tx('Не може по време на бой.'));
    if (p.gold < o.cost) return s.error(tx('Нямаш достатъчно злато.'));
    p.gold -= o.cost; world.dirty(p, 'gold');
    if (G.rideStart(p, e.def.city, m.to, true)) return;
    const c = POIS_[m.to], at = G.findSpot(c.x, c.z); // няма път: пренася го направо
    world.place(p, at.x, at.y, at.z); world.toast(p, tx('Пристигна в {poi}.', { poi: ['POIS', c.id] }), 'info');
  });
  G.on('learnProf', { state: 'game' }, (s, m) => {
    const p = s.player, pr = own(PROFESSIONS, m.prof), e = npcFor(s, m.npc, (d) => d.trains?.includes(m.prof));
    if (!e || !pr) return;
    if (p.profs[pr.id]) return s.error(tx('Вече го умееш.'));
    if (pr.kind === 'craft' && Object.keys(p.profs).filter((id) => PROFESSIONS[id].kind === 'craft').length >= MAIN_PROFS) return s.error(tx('Можеш да учиш най-много {n} занаята.', { n: MAIN_PROFS }));
    p.profs[pr.id] = { level: 1, xp: 0 }; world.dirty(p, 'profs'); world.toast(p, tx('Научи занаят: {prof}', { prof: ['PROFESSIONS', pr.id] }), 'level'); G.sendNpc(p, e);
  });
  G.on('forgetProf', { state: 'game' }, (s, m) => {
    const p = s.player, pr = own(PROFESSIONS, m.prof);
    if (!pr || pr.kind !== 'craft' || !Object.hasOwn(p.profs, pr.id)) return;
    delete p.profs[pr.id]; world.dirty(p, 'profs');
  });

  // --- таланти и лента
  const branchPoints = (p, b) => Object.keys(p.talents).reduce((n, id) => n + (TALENTS[id]?.branch === b ? p.talents[id] : 0), 0);
  G.talentPoints = (p) => talentPointsAt(p.level) - Object.values(p.talents).reduce((a, b) => a + b, 0);
  /** Една точка в таланта; връща защо не може, или null. */
  function learnTalent(p, id) {
    const t = own(TALENTS, id);
    if (!t || t.classId !== p.classId) return tx('Няма такъв талант.');
    if (G.talentPoints(p) < 1) return tx('Нямаш свободни точки.');
    if ((t.level || 1) > p.level) return tx('Нужно е ниво {level}.', { level: t.level });
    if ((p.talents[t.id] || 0) >= t.maxRank) return tx('Талантът е на най-високо ниво.');
    if (branchPoints(p, t.branch) < TALENT_GATE * t.tier) return tx('Нужни са {n} точки в този клон.', { n: TALENT_GATE * t.tier });
    p.talents = { ...p.talents, [t.id]: (p.talents[t.id] || 0) + 1 };   // нов обект: по него combat познава, че сметките му са стари
    return null;
  }
  // ids: потвърденият избор, по една точка на място; или всичко, или нищо
  G.on('talent', { state: 'game' }, (s, m) => {
    const p = s.player, ids = Array.isArray(m.ids) ? m.ids.slice(0, 60) : [m.id], before = p.talents;
    for (const id of ids) { const bad = learnTalent(p, id); if (bad) { p.talents = before; return s.error(bad); } }
    if (p.talents === before) return;
    G.syncAbilities(p); world.recalc(p); world.dirty(p, 'talents', 'talentPoints');
  });
  G.on('resetTalents', { state: 'game' }, (s) => {
    const p = s.player;
    if (p.combatUntil > world.now) return s.error(tx('Не може по време на бой.'));
    p.talents = {}; G.syncAbilities(p); world.recalc(p); world.dirty(p, 'talents', 'talentPoints');
  });
  G.on('setBar', { state: 'game', dead: true }, (s, m) => {
    const p = s.player;
    if (!Array.isArray(m.bar) || m.bar.length !== 10 && m.bar.length !== BAR_SIZE) return;
    p.bar = [...m.bar, ...p.bar.slice(m.bar.length)].map((v) => (typeof v !== 'string' ? null : v.startsWith('item:') ? (G.itemOk(v.slice(5)) ? v : null) : knowsAbility(p, v) ? v : null));
    world.dirty(p, 'bar');
  });

  // --- кон
  /** Прекъсва викането на коня. */
  G.mountStop = (p) => { if (!p.mountAt) return; p.mountAt = 0; world.dirty(p, 'cast'); world.emit({ k: 'castStop', src: p.id }, p.x, p.z); };
  G.dismount = (p) => { G.mountStop(p); G.ezdaOff(p); if (p.mounted) { p.mounted = false; if (p.anim === 'ride') p.anim = 'idle'; world.dirty(p, 'mounted'); } };
  function mount(s, on) {
    const p = s.player;
    if (!on) return G.dismount(p);
    if (p.mounted || p.mountAt) return;
    G.ezdaOff(p); if (p.dungeon) return s.error(tx('Конят не иска под земята.'));
    if (!countItem(p.inventory, SADDLE)) return s.error(tx('Трябва ти оседлан кон. Питай коняря.'));
    if (p.level < MOUNT_LEVEL) return s.error(tx('Нужно е ниво {level}.', { level: MOUNT_LEVEL }));
    if (p.combatUntil > world.now || p.cast) return s.error(tx('Не може по време на бой.'));
    if (p.anim === 'swim' || p.anim === 'dive') return s.error(tx('Конят не иска във водата.'));
    G.horoStop(p); const ms = p.mountMs = MOUNT_CAST_MS * perk(p.race, 'mountCast'); p.mountAt = world.now + ms; p.mountPos = { x: p.x, z: p.z };
    world.combat.setAttack(p, false); world.dirty(p, 'cast'); world.emit({ k: 'castStart', src: p.id, ability: 'mount', dur: ms, tgt: null }, p.x, p.z);
  }
  G.on('mount', { state: 'game' }, (s, m) => mount(s, m.on === true));
  // --- прибрано оръжие: само вид; боят, ударът и заклинанието го вадят сами
  const armed = (p) => p.attacking || p.cast || p.combatUntil > world.now;
  G.sheathe = (p, on) => { on = !!on; if (!!p.sheathed !== on) { p.sheathed = on; world.dirty(p, 'sheathed'); } };
  G.sheatheTick = (p) => { if (p.sheathed && armed(p)) G.sheathe(p, false); };
  G.on('sheathe', { state: 'game' }, (s, m) => { const p = s.player; if (m.on === true && (armed(p) || !p.equipment.weapon)) return; G.sheathe(p, m.on === true); });
  G.npcFor = npcFor;
  G.mountTick = (p) => {
    if (p.ride) return;
    if ((p.mounted || p.mountAt) && (p.dead || p.combatUntil > world.now || p.cast || !countItem(p.inventory, SADDLE))) return G.dismount(p);
    if (!p.mountAt) return;
    if (!within(p, p.mountPos, 1)) return G.mountStop(p);
    if (world.now >= p.mountAt) { p.mountAt = 0; world.dirty(p, 'cast'); p.mounted = true; p.attacking = false; world.dirty(p, 'mounted'); }
  };

  // --- плячка от мобове
  G.rollLoot = (table) => {
    const out = [], groups = new Map(); // pick: записите с еднаква група делят едно хвърляне, пада най-много един
    const hit = (l) => { if (!l.pick) return Math.random() < (l.chance ?? 1); const r = (groups.get(l.pick) ?? Math.random()) - (l.chance ?? 1); groups.set(l.pick, r < 1e-9 ? Infinity : r); return r < 1e-9; };
    for (const l of table || []) if (G.itemOk(l.item) && hit(l)) { const qty = randInt(l.min ?? 1, l.max ?? l.min ?? 1); if (qty > 0) out.push({ item: l.item, qty }); }
    return out;
  };
}
