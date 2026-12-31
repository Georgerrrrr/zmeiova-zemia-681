// Админски панел за проба: само за домакина (местна връзка) и за играта сам. Сървърът решава кой е админ (meta.admin), никога клиентът.
import { randomName } from '../../shared/names.js';
import { slotsOf, EQUIP_SLOTS, MAX_LEVEL, PROF_MAX, POIS_, CITIES_ } from './refs.js';
import { CLASSES, ITEMS, MOBS, PROFESSIONS, QUESTS } from '../../shared/data/index.js';
import { DUNGEONS, DUNGEON_X } from '../../shared/dungeons.js';
import { DUNGEON_GATES } from '../../shared/world.js';
import { xpForLevel } from '../../shared/formulas.js';
import { own, isInt } from './util.js';
import { addItem, countItem } from './inventory.js';
import { installBots, BOTS_MAX } from './bots.js';
import { tx } from './text.js';

/** Полза от предмет: тежестите приравняват характеристиките към мощ. */
const WEIGHT = { power: 4, hp: 1, armor: 0.5, res: 0.3, stamina: 1, crit: 400 };
const worth = (it) => Object.entries(it.stats || {}).reduce((n, [k, v]) => n + v * (WEIGHT[k] || 0), 0) + (it.weapon?.damage ? 2 * (it.weapon.damage[0] + it.weapon.damage[1]) / (it.weapon.speed || 1) : 0) + (it.quality || 0) + (it.level || 0) / 100;
/** Най-силният предмет за всяко място, който класът може да носи на това ниво. */
export function bestGear(classId, level) {
  const out = {}, cls = CLASSES[classId];
  for (const it of Object.values(ITEMS)) {
    if (!it.slot || (it.level || 1) > level || it.classes && !it.classes.includes(classId) || it.weapon && it.slot === 'weapon' && !cls.weapons.includes(it.weapon.kind)) continue;
    const at = slotsOf(it.slot), i = at.findIndex((k) => !out[k] || worth(it) > worth(out[k])); if (i < 0) continue;
    if (at.length > i + 1) out[at[i + 1]] = out[at[i]]; // изместеният минава на второто място
    out[at[i]] = it;
  }
  return out;
}

export function installAdmin(G) {
  const { world } = G; installBots(G, bestGear);
  const refill = (p) => { p.hp = p.maxHp; p.res = p.maxRes; p.stamina = p.maxStamina; p.cooldowns = {}; world.dirty(p, 'hp', 'res', 'stamina', 'cooldowns'); };
  function setLevel(s, p, n) {
    if (p.level < n) { let need = -p.xp; for (let l = p.level; l < n; l++) need += xpForLevel(l); world.gainXp(p, need); } // наведнъж: един надпис вместо деветнайсет
    if (p.level > n) {
      const heavy = EQUIP_SLOTS.filter((k) => (ITEMS[p.equipment[k]?.item]?.level || 1) > n);
      const off = heavy.map((k) => ({ item: p.equipment[k].item, qty: 1 })); for (const k of heavy) p.equipment[k] = null;
      if (off.length) G.give(p, off); // непобралото се чака в торба на земята
      p.level = n; p.xp = 0; p.talents = {}; G.syncAbilities(p); p.questVer++; G.invChanged(p);
      world.dirty(p, 'level', 'xp', 'xpNext', 'talents', 'talentPoints', 'equipment');
    }
    world.recalc(p); refill(p);
  }
  function gear(p) {
    const best = bestGear(p.classId, p.level);
    for (const k of EQUIP_SLOTS) if (best[k] && p.equipment[k]?.item !== best[k].id) { if (p.equipment[k]) G.give(p, [{ item: p.equipment[k].item, qty: 1 }]); p.equipment[k] = { item: best[k].id }; }
    const top = (test) => Object.values(ITEMS).filter((i) => test(i) && (i.level || 1) <= p.level).sort((a, b) => worth(b) - worth(a) || (b.value || 0) - (a.value || 0))[0];
    for (const it of [top((i) => i.type === 'potion' && i.id.startsWith('potion_heal')), top((i) => i.type === 'potion' && i.id.startsWith('potion_res')), top((i) => i.type === 'food')]) if (it && countItem(p.inventory, it.id) < 10) G.give(p, [{ item: it.id, qty: 10 }]);
    world.recalc(p); world.dirty(p, 'equipment'); G.invChanged(p); refill(p);
  }
  function profs(p) { for (const id of Object.keys(PROFESSIONS)) p.profs[id] = { level: PROF_MAX, xp: 0 }; world.dirty(p, 'profs'); }
  function go(p, x, z) {
    if (p.fly) { p.fly = false; world.dirty(p, 'fly'); } // пренасянето винаги е на земята
    G.dismount(p); world.combat.cancelCast(p); world.combat.setAttack(p, false); p.combatUntil = 0;
    const at = G.findSpot(x, z); world.place(p, at.x, at.y, at.z);
  }
  function revive(p) {
    if (!p.dead) return refill(p);
    p.dead = false; p.cast = null; p.target = null; p.attacking = false; p.combatUntil = 0; p.anim = 'idle'; world.recalc(p); refill(p);
    world.emit({ k: 'respawn', id: p.id }, p.x, p.z); world.dirty(p, 'dead', 'auras', 'cast', 'target', 'combat');
  }
  const OPS = {
    max(s, p) { setLevel(s, p, MAX_LEVEL); profs(p); gear(p); if (!countItem(p.inventory, 'saddle_horse')) G.give(p, [{ item: 'saddle_horse', qty: 1 }]); p.gold = Math.max(p.gold, 10000); G.invChanged(p); world.dirty(p, 'gold'); },
    level(s, p, m) { if (isInt(m.level, 1, MAX_LEVEL)) setLevel(s, p, m.level); },
    gear: (s, p) => gear(p),
    profs: (s, p) => profs(p),
    gold(s, p) { p.gold += 1000; world.dirty(p, 'gold'); },
    heal: (s, p) => revive(p),
    god(s, p, m) { p.god = m.on === true; if (p.god) refill(p); world.dirty(p, 'god'); },
    /** Летене: само админ, само горе по земята. Движението му се приема в game.js без запаса за тичане. */
    fly(s, p, m) {
      const on = m.on === true; if (on === !!p.fly) return; if (on && (p.dungeon || p.x > DUNGEON_X)) return s.error(tx('Излез от подземието и тогава полети.'));
      if (on) { G.dismount(p); world.combat.cancelCast(p); world.combat.setAttack(p, false); p.fly = true; p.fallTop = null; }
      else { p.fly = false; go(p, p.x, p.z); }
      world.dirty(p, 'fly');
    },
    reveal(s, p) { p.visited = CITIES_.map((c) => c.id); p.discovered = new Set(Object.keys(POIS_)); world.dirty(p, 'visited', 'discovered'); },
    tp(s, p, m) { const o = own(POIS_, m.poi); if (o) go(p, o.x, o.z); },
    /** Подземие: до портала горе, вътре при входа (in:true) или пред бос (boss: 0..). */
    tpDungeon(s, p, m) {
      if (p.fly) { p.fly = false; world.dirty(p, 'fly'); }
      const d = own(DUNGEONS, m.id); if (!d) return;
      if (m.in !== true && !isInt(m.boss, 0, d.bosses.length - 1)) { const g = DUNGEON_GATES.find((q) => q.id === d.id); world.place(p, g.x + Math.sin(g.yaw) * 3, g.y, g.z + Math.cos(g.yaw) * 3); return; }
      const b = d.bosses[m.boss], r = b && d.rooms.filter((q) => q.kind === 'boss' && Math.abs(q.x - b.x) <= q.w / 2 && Math.abs(q.z - b.z) <= q.d / 2)[0];
      p.combatUntil = 0; if (!G.dungeonJoin(p, d.id, r && { x: b.x, z: r.z + r.d / 2 - 3 })) s.error(tx('Подземието е пълно с други дружини. Опитай пак след малко.'));
    },
    tpMob(s, p, m) { const l = world.ai?.slots?.filter((k) => k.def.id === m.mob); if (l?.length) go(p, l[0].x, l[0].z); },
    summon(s, p, m) {
      const o = own(POIS_, m.poi), def = o?.boss && own(MOBS, o.boss); if (!def) return;
      for (const e of world.entities.values()) if (e.kind === 'mob' && e.mob === def.id && !e.dead) return s.error(tx('{mob} вече е тук!', { mob: ['MOBS', def.id] }));
      if (Math.hypot(p.x - o.x, p.z - o.z) > o.radius) go(p, o.x, o.z);
      const boss = world.ai?.summon(def.id, o.x, o.z, p); if (boss) world.emitAll({ k: 'boss', id: boss.id, mob: def.id, poi: o.id });
    },
    bots(s, p, m) { if (!isInt(m.n, 0, BOTS_MAX)) return; const n = G.bots(p, m.n); world.toast(p, n ? tx('Идват пробни играчи: общо {n}. Отиват си сами след 15 минути.', { n }) : tx('Пробните играчи си тръгнаха.')); },
    /** Нарушител на правилата (docs/PRAVILA.md): спира и пуска чата на акаунта му; остава и след рестарт. */
    quiet(s, p, m) {
      const q = world.players.get(m.id), acc = q?.session?.account; if (!acc || q === p) return s.error(tx('Няма такъв герой в играта.'));
      if (acc.quiet) delete acc.quiet; else acc.quiet = true;
      world.toast(p, acc.quiet ? tx('Чатът на {name} е спрян.', { name: q.name }) : tx('Чатът на {name} е пуснат.', { name: q.name }), 'info'); world.toast(q, acc.quiet ? tx('Чатът ти е спрян заради нарушени правила. Можеш да пишеш само на дружината си.') : tx('Чатът ти е пуснат отново.'), 'info');
    },
    /** Спира акаунта: излиза веднага и не може да влезе. Връща се с op 'unban' и името на акаунта. */
    ban(s, p, m) {
      const q = world.players.get(m.id), t = q?.session, acc = t?.account; if (!acc || q === p) return s.error(tx('Няма такъв герой в играта.'));
      acc.banned = true; world.toast(p, tx('Акаунтът {name} е спрян.', { name: acc.user }), 'info'); t.error(tx('Този акаунт е спрян заради нарушени правила. Въпроси: zemya681@agentmail.to'), 'banned'); t.drop();
    },
    unban(s, p, m) {
      const acc = G.accounts.get(String(m.name ?? '').normalize('NFC').toLowerCase()); if (!acc?.banned) return s.error(tx('Няма такъв спрян акаунт.'));
      delete acc.banned; world.toast(p, tx('Акаунтът {name} е пуснат отново.', { name: acc.user }), 'info');
    },
    /** Обидно име: героят получава случайно. */
    rename(s, p, m) {
      const q = world.players.get(m.id); if (!q?.charId || q === p || G.names.get(q.name.toLowerCase()) !== q.charId) return s.error(tx('Няма такъв герой в играта.'));
      let n; for (let i = 0; i < 200; i++) { n = randomName(q.race, q.look?.sex, 'bg'); if (!G.names.has(n.toLowerCase())) break; n = null; } if (!n) return;
      const old = q.name, c = G.chars.get(q.charId); G.names.delete(old.toLowerCase()); G.names.set(n.toLowerCase(), q.charId);
      for (const o of new Set([q, c])) if (o) { o.name = n; delete o.trueName; if (o.zmeyche) o.zmeyche.name = null; } world.dirty(q, 'zmeyche');
      world.toast(p, tx('{old} вече се казва {name}.', { old, name: n }), 'info'); world.toast(q, tx('Името на героя ти беше сменено заради нарушени правила. Вече е {name}.', { name: n }), 'info');
    },
    /** Змейчето на самия домакин: само в собствения свят (zmeyche.js). */
    zmey: (s, p, m) => G.zmeyProba(s, p, m),
    kill(s, p) { const e = world.entities.get(p.target); if (e?.kind === 'mob' && !e.dead) world.combat.dealDamage(p, e, e.maxHp * 50, {}); },
    item(s, p, m) { if (!own(ITEMS, m.item)) return; if (addItem(p.inventory, m.item, isInt(m.qty, 1, 100) ? m.qty : 1)) s.error(tx('Раницата е пълна.')); G.invChanged(p); },
    quest(s, p, m) {
      const a = p.quests.active.find((k) => k.id === m.id); if (!a) return;
      QUESTS[a.id].objectives.forEach((o, i) => { const n = o.count || 1; if (o.kind === 'collect') { const miss = n - countItem(p.inventory, o.item); if (miss > 0) G.give(p, [{ item: o.item, qty: miss }]); } else a.progress[i] = n; });
      G.invChanged(p); G.refreshQuests(p); p.questVer++; world.dirty(p, 'quests');
    },
  };
  G.on('admin', { state: 'game', dead: true }, (s, m) => {
    if (!s.admin && !s.owner) return s.error(tx('Това е само за домакина на света.'));
    const fn = typeof m.op === 'string' && own(OPS, m.op); if (!fn) return;
    if (s.player.dead && m.op !== 'heal') revive(s.player);
    fn(s, s.player, m);
  });
}
