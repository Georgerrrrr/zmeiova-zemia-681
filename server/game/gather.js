// Събиране, гробове и вързопи, олтари.
import { STAMINA, INTERACT_RANGE, POIS_ } from './refs.js';
import { PICK_MS } from '../../shared/constants.js';
import { heightAt, waterAt, RESOURCE_NODES, NODE_TYPES } from '../../shared/world.js';
import { ITEMS } from '../../shared/data/items.js';
import { MOBS } from '../../shared/data/mobs.js';
import { perk } from '../../shared/data/races.js';
import { own, isInt, within, r2 } from './util.js';
import { countItem, removeItem, addItem } from './inventory.js';
import { tx } from './text.js';

const GATHER_MS = 500, NODE_HEAL_MS = 60e3;
const BAG_MS = 15 * 60e3, FALL_MS = 30 * 60e3;

export function installGather(G) {
  const { world } = G;
  const down = G.down = world.nodesDown = new Map();     // node → кога се връща
  const damage = new Map();            // node → {hp, at}

  // --- събиране
  G.bestTool = (p, kind) => {
    let best = null;
    const see = (id) => { const t = own(ITEMS, id)?.tool; if (t?.kind === kind && (!best || t.tier > best.tier || (t.tier === best.tier && t.damage > best.damage))) best = t; };
    for (const s of p.inventory) if (s) see(s.item);
    see(p.equipment.weapon?.item); return best;
  };
  /** Брането с ръце трае: тръгнеш ли, удариш ли или те повалят, спира. */
  G.pickStop = (p) => { if (p.pick) { p.pick = null; world.dirty(p, 'cast'); } };
  G.pickTick = (p) => {
    const k = p.pick; if (!k) return;
    if (p.dead || p.cast || p.attacking || p.mounted || p.mountAt || down.has(k.node.id) || !within(p, k, 0.7)) return G.pickStop(p);
    if (world.now >= k.end) { G.pickStop(p); world.emit({ k: 'nodeHit', node: k.node.id, by: p.id, hp01: 0 }, k.node.x, k.node.z); take(p, k.node, NODE_TYPES[k.node.type]); }
  };
  G.on('gather', { state: 'game' }, (s, m) => {
    const p = s.player, now = world.now, node = isInt(m.node, 0, RESOURCE_NODES.length - 1) ? RESOURCE_NODES[m.node] : null, nt = node && NODE_TYPES[node.type];
    if (!nt || down.has(node.id)) return;
    if (now < (p.nextGather || 0) || p.dodgeUntil > now || p.pick?.node === node) return;
    if (!within(p, node, INTERACT_RANGE + (nt.radius || 0) + (node.type === 'fish_spot' ? 4 : 0)) || Math.abs(p.y - node.y) > 8) return s.error(tx('Твърде далеч е.'));
    if (world.combat?.modsOf(p)?.stunned) return;
    const tool = nt.tool ? G.bestTool(p, nt.tool) : null;
    if (nt.tool && !tool) return s.error(nt.tool === 'axe' ? tx('Трябва ти брадва.') : tx('Трябва ти кирка.'));
    if (nt.tool && tool.tier < nt.tier) return s.error(tx('Сечивото ти е твърде слабо за това.'));
    if (nt.prof && nt.profLevel > 1 && G.profLevel(p, nt.prof) < nt.profLevel) return s.error(tx('Нужно е умение {level} по „{prof}“.', { level: nt.profLevel, prof: ['PROFESSIONS', nt.prof] }));
    if (p.stamina < STAMINA.gather) return s.error(tx('Нямаш дъх.'));
    p.nextGather = now + GATHER_MS; p.stamina -= STAMINA.gather;
    G.dismount(p); G.pickStop(p);
    let hp = 0;
    if (nt.tool) {
      const d = damage.get(node.id), max = nt.hp || 1, cur = d && now - d.at < NODE_HEAL_MS ? d.hp : max;
      hp = cur - (tool.damage || 1) * (1 + (nt.prof ? Math.max(0, G.profLevel(p, nt.prof)) : 0) * 0.01);
      world.emit({ k: 'nodeHit', node: node.id, by: p.id, hp01: Math.max(0, r2(hp / max)) }, node.x, node.z);
      if (hp > 0) { damage.set(node.id, { hp, at: now }); if (nt.prof) G.gainProf(p, nt.prof, 1); return; }
    } else { world.combat.setAttack(p, false); p.pick = { node, x: p.x, z: p.z, start: now, end: now + PICK_MS }; world.dirty(p, 'cast'); return; }
    take(p, node, nt);
  });
  function take(p, node, nt) {
    const now = world.now;
    damage.delete(node.id); down.set(node.id, now + (nt.respawn || 120) * 1000);
    world.emitAll({ k: 'nodeDown', node: node.id });
    const items = G.rollLoot(nt.drops), xp = Math.ceil((nt.xp || 0) / 2);
    // опитна ръка: до +50% вероятност за още едно
    if (items.length && nt.prof && Math.random() < G.profLevel(p, nt.prof) * 0.005) items[0].qty++;
    if (items.length && nt.prof === 'herbalism' && Math.random() < perk(p.race, 'extraHerb', 0)) items[0].qty++;
    G.give(p, items); world.send(p, { t: 'loot', items, gold: 0, xp }); G.zmeyDid(p, 'gather');
    if (nt.prof) G.gainProf(p, nt.prof, nt.xp || 1);
    world.gainXp(p, xp);
  }
  G.nodeTick = () => {
    const now = world.now;
    for (const [id, at] of down) if (at <= now) {
      down.delete(id); world.emitAll({ k: 'nodeUp', node: id });
    }
    for (const [id, d] of damage) if (now - d.at > NODE_HEAL_MS) damage.delete(id);
  };

  // Строежът е премахнат. Тези празни врати остават за боя и мобовете, които питат за препятствия.
  world.structuresNear = () => [];
  world.damageStructure = () => {};

  // --- гробове и торби: предметите чакат собственика си
  const ownerSees = (owner) => { for (const p of world.players.values()) if (p.charId === owner) world.dirty(p, 'graves'); };
  G.gravesOf = (p) => { const l = []; for (const e of world.entities.values()) if (e.kind === 'grave' && e.owner === p.charId) l.push([Math.round(e.x), Math.round(e.z), 1]); const f = fallen.get(p.charId); if (f) l.push([Math.round(f.x), Math.round(f.z)]); return l; };
  const buryAt = ({ owner, name, items, x, y, z, until }) => world.add({ id: world.newId(), kind: 'grave', name: name.text, label: { k: name.k, v: name.v }, owner, items, x, y, z, yaw: 0, anim: 'idle', hp: 1, maxHp: 1, level: 1, auras: [], cast: null, target: null, dead: false, combatUntil: 0, until });
  G.spawnGrave = (g) => { const e = buryAt(g); ownerSees(g.owner); return e; };
  G.dropBag = (p, items, at, name, ms = BAG_MS) => G.spawnGrave({ owner: p.charId, name, items, x: at.x, y: Math.max(heightAt(at.x, at.z), waterAt(at.x, at.z) - 1), z: at.z, until: world.now + ms });
  // Къде е паднал героят: само знак на картите, нищо не остава там. Изчезва, щом живият стигне до него, или след време.
  const fallen = new Map();
  G.markFall = (p) => { const at = p.dungeon ? G.dungeonOut(p) : p; fallen.set(p.charId, { x: at.x, z: at.z, until: world.now + FALL_MS }); world.dirty(p, 'graves'); };
  G.fallForget = (id) => fallen.delete(id); G.fallsOut = () => [...fallen]; G.fallsIn = (l) => { for (const [id, f] of Array.isArray(l) ? l : []) if (G.chars.has(id) && Number.isFinite(f?.x) && Number.isFinite(f?.z) && f.until > world.now) fallen.set(id, { x: f.x, z: f.z, until: Math.min(f.until, world.now + FALL_MS) }); };
  G.fallTick = () => { for (const [id, f] of fallen) { const p = G.byChar.get(id), there = p && !p.dead && !p.dungeon && within(p, f, 8); if (there || f.until < world.now) { fallen.delete(id); ownerSees(id); } } };
  G.graveTick = () => { for (const e of world.entities.values()) if (e.kind === 'grave' && e.until < world.now) { world.remove(e.id); ownerSees(e.owner); } };
  G.openGrave = (s, e) => {
    const p = s.player;
    if (e.owner !== p.charId) return s.error(tx('Не е редно да се рови в чужда торба.'));
    const got = [], rest = [];
    for (const { item, qty } of e.items) {
      const left = addItem(p.inventory, item, qty);
      if (qty > left) got.push({ item, qty: qty - left });
      if (left) rest.push({ item, qty: left });
    }
    e.items = rest;
    if (!rest.length) { world.remove(e.id); ownerSees(e.owner); } else s.error(tx('Раницата е пълна. Останалото те чака тук.'));
    if (got.length) { world.send(p, { t: 'loot', items: got, gold: 0, xp: 0 }); G.invChanged(p); }
  };

  // --- олтари
  G.on('altar', { state: 'game' }, (s, m) => {
    const p = s.player, poi = own(POIS_, m.poi), def = poi?.boss && own(MOBS, poi.boss);
    if (!def) return s.error(tx('Олтарът мълчи.'));
    if (!within(p, poi, poi.radius)) return s.error(tx('Твърде далеч си от олтара.'));
    for (const e of world.entities.values()) if (e.kind === 'mob' && e.mob === def.id && !e.dead) return s.error(tx('{mob} вече е тук!', { mob: ['MOBS', def.id] }));
    const o = def.offering;
    if (o && countItem(p.inventory, o.item) < o.qty) return s.error(tx('Нужен е дар: {item} × {qty}.', { item: ['ITEMS', o.item], qty: o.qty }));
    const boss = world.ai?.summon(def.id, poi.x, poi.z, p);
    if (!boss) return s.error(tx('Олтарът мълчи.'));
    if (o) { removeItem(p.inventory, o.item, o.qty); G.invChanged(p); }
    world.emitAll({ k: 'boss', id: boss.id, mob: def.id, poi: poi.id });
    for (const q of world.players.values()) world.toast(q, tx('{name} призова {mob} при „{poi}“!', { name: p.name, mob: ['MOBS', def.id], poi: ['POIS', poi.id] }), 'boss');
  });
}
