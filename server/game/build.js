// Събиране, строеж, структури, сандъци, олтари, гробове.
import { STAMINA, BUILD_RANGE, INTERACT_RANGE, CHEST_SIZE, INV_SIZE, POIS_ } from './refs.js';
import { heightAt, waterAt, inBounds, inSafeZone, RESOURCE_NODES, NODE_TYPES } from '../../shared/world.js';
import { ITEMS } from '../../shared/data/items.js';
import { PIECES } from '../../shared/data/pieces.js';
import { MOBS } from '../../shared/data/mobs.js';
import { PROFESSIONS } from '../../shared/data/professions.js';
import { own, isInt, isNum, within, wrapAngle, r2 } from './util.js';
import { countItem, removeItem, sanitizeInv, addItem } from './inventory.js';
import { tx } from './text.js';

const WARD_RANGE = 20, MAX_PER_CHAR = 800, MAX_TOTAL = 12000, GATHER_MS = 500, NODE_HEAL_MS = 60e3;
const FULL_REFUND_MS = 120e3, BAG_MS = 15 * 60e3, GRAVE_MS = 7 * 24 * 3600e3;

export function installBuild(G) {
  const { world, grids } = G;
  const down = G.down = new Map();     // node → кога се връща
  const damage = new Map();            // node → {hp, at}
  const viewers = new Map();           // сандък → Set(играчи)

  const netStruct = (st) => { const { id, piece, x, y, z, rot, hp, owner, ownerName } = st; const o = { id, piece, x, y, z, rot, hp, owner, ownerName }; if (st.open !== undefined) o.open = st.open; return o; };
  G.netStruct = netStruct;
  G.stopViewing = (p) => { for (const v of viewers.values()) v.delete(p); };
  const fnOf = (st) => PIECES[st.piece].fn;

  // --- събиране
  G.bestTool = (p, kind) => {
    let best = null;
    const see = (id) => { const t = own(ITEMS, id)?.tool; if (t?.kind === kind && (!best || t.tier > best.tier || (t.tier === best.tier && t.damage > best.damage))) best = t; };
    for (const s of p.inventory) if (s) see(s.item);
    see(p.equipment.weapon?.item); return best;
  };
  G.on('gather', { state: 'game' }, (s, m) => {
    const p = s.player, now = world.now, node = isInt(m.node, 0, RESOURCE_NODES.length - 1) ? RESOURCE_NODES[m.node] : null, nt = node && NODE_TYPES[node.type];
    if (!nt || down.has(node.id)) return;
    if (now < (p.nextGather || 0) || p.dodgeUntil > now) return;
    if (!within(p, node, INTERACT_RANGE + (nt.radius || 0) + (node.type === 'fish_spot' ? 4 : 0)) || Math.abs(p.y - node.y) > 8) return s.error(tx('Твърде далеч е.'));
    if (world.combat?.modsOf(p)?.stunned) return;
    const tool = nt.tool ? G.bestTool(p, nt.tool) : null;
    if (nt.tool && !tool) return s.error(nt.tool === 'axe' ? tx('Трябва ти брадва.') : tx('Трябва ти кирка.'));
    if (nt.tool && tool.tier < nt.tier) return s.error(tx('Сечивото ти е твърде слабо за това.'));
    if (nt.prof && nt.profLevel > 1 && G.profLevel(p, nt.prof) < nt.profLevel) return s.error(tx('Нужно е умение {level} по „{prof}“.', { level: nt.profLevel, prof: ['PROFESSIONS', nt.prof] }));
    if (p.stamina < STAMINA.gather) return s.error(tx('Нямаш дъх.'));
    p.nextGather = now + GATHER_MS; p.stamina -= STAMINA.gather;
    G.dismount(p);
    let hp = 0;
    if (nt.tool) {
      const d = damage.get(node.id), max = nt.hp || 1, cur = d && now - d.at < NODE_HEAL_MS ? d.hp : max;
      hp = cur - (tool.damage || 1) * (1 + (nt.prof ? Math.max(0, G.profLevel(p, nt.prof)) : 0) * 0.01);
      world.emit({ k: 'nodeHit', node: node.id, by: p.id, hp01: Math.max(0, r2(hp / max)) }, node.x, node.z);
      if (hp > 0) { damage.set(node.id, { hp, at: now }); if (nt.prof) G.gainProf(p, nt.prof, 1); return; }
    } else world.emit({ k: 'nodeHit', node: node.id, by: p.id, hp01: 0 }, node.x, node.z);
    damage.delete(node.id); down.set(node.id, now + (nt.respawn || 120) * 1000);
    world.emitAll({ k: 'nodeDown', node: node.id });
    const items = G.rollLoot(nt.drops), xp = Math.ceil((nt.xp || 0) / 2);
    // опитна ръка: до +50% вероятност за още едно
    if (items.length && nt.prof && Math.random() < G.profLevel(p, nt.prof) * 0.005) items[0].qty++;
    G.give(p, items); world.send(p, { t: 'loot', items, gold: 0, xp });
    if (nt.prof) G.gainProf(p, nt.prof, nt.xp || 1);
    world.gainXp(p, xp);
  });
  G.nodeTick = () => {
    const now = world.now;
    for (const [id, at] of down) if (at <= now) {
      const n = RESOURCE_NODES[id];
      if (n && grids.structs.query(n.x, n.z, 2.5).length) { down.set(id, now + 60e3); continue; } // не израства в нечий дом
      down.delete(id); world.emitAll({ k: 'nodeUp', node: id });
    }
    for (const [id, d] of damage) if (now - d.at > NODE_HEAL_MS) damage.delete(id);
  };

  // --- строеж
  const wardedBy = (p, x, z) => grids.structs.query(x, z, WARD_RANGE, (st) => fnOf(st) === 'ward' && !G.inPartyWith(p, st.owner)).length > 0;
  const mayUse = (p, st) => G.inPartyWith(p, st.owner);
  const hasHammer = (p) => p.inventory.some((s) => s && ITEMS[s.item].tool?.kind === 'hammer');
  const addStruct = G.addStruct = (st) => {
    world.structures.set(st.id, st); grids.structs.put(st);
    G.ownCount.set(st.owner, (G.ownCount.get(st.owner) || 0) + 1);
  };
  const removeStruct = (st) => {
    world.structures.delete(st.id); grids.structs.del(st); viewers.delete(st.id);
    G.ownCount.set(st.owner, (G.ownCount.get(st.owner) || 1) - 1);
    world.emitAll({ k: 'structDel', id: st.id });
  };
  G.loadStruct = (raw) => {
    const d = raw && own(PIECES, raw.piece);
    if (!d || !isNum(raw.x) || !isNum(raw.y) || !isNum(raw.z)) return;
    const st = { ...netStruct(raw), builtAt: 0 };
    if (d.fn === 'chest') st.items = sanitizeInv(raw.items, CHEST_SIZE);
    addStruct(st);
  };

  const pieceXp = (d) => 4 + 2 * (d.level || 1);
  G.on('build', { state: 'game' }, (s, m) => {
    const p = s.player, d = own(PIECES, m.piece), rot = m.rot ?? 0;
    if (!d) return s.error(tx('Няма такава част.'));
    if (![m.x, m.y, m.z, rot].every(isNum)) return;
    if (world.now < (p.nextBuild || 0)) return;
    if (!hasHammer(p)) return s.error(tx('Трябва ти чук.'));
    if ((d.level || 1) > p.level) return s.error(tx('Нужно е ниво {level}.', { level: d.level }));
    const x = r2(m.x), y = r2(m.y), z = r2(m.z);
    if (!within(p, { x, z }, BUILD_RANGE) || Math.abs(y - p.y) > BUILD_RANGE) return s.error(tx('Твърде далеч е.'));
    if (!inBounds(x, z) || inSafeZone(x, z) || Object.values(POIS_).some((o) => within(o, { x, z }, o.radius))) return s.error(tx('Тук не може да се строи.'));
    const ground = heightAt(x, z);
    if (y < ground - 1.7) return s.error(tx('Не може под земята.'));
    if (Math.max(y, ground) < waterAt(x, z) - 1) return s.error(tx('Не може под водата.'));
    if (wardedBy(p, x, z)) return s.error(tx('Тази земя е под чужда закрила.'));
    const near = grids.structs.query(x, z, 4);
    if (y > ground + 1.2 && !near.some((o) => Math.abs(o.y - y) <= 2.3)) return s.error(tx('Няма на какво да се опре.'));
    if (near.some((o) => o.piece === d.id && within(o, { x, z }, 0.3) && Math.abs(o.y - y) < 0.3 && Math.abs(wrapAngle(o.rot - rot)) < 0.2)) return s.error(tx('Тук вече има такава част.'));
    if ((G.ownCount.get(p.charId) || 0) >= MAX_PER_CHAR || world.structures.size >= MAX_TOTAL) return s.error(tx('Построил си твърде много.'));
    const tmp = p.inventory.map((q) => q && { ...q });
    if (!d.cost.every((c) => removeItem(tmp, c.item, c.qty))) return s.error(tx('Не ти стигат материали.'));
    p.inventory = tmp; p.nextBuild = world.now + 150;
    const st = { id: 's' + G.meta.nextStruct++, piece: d.id, x, y, z, rot: r2(wrapAngle(rot)), hp: d.hp, owner: p.charId, ownerName: p.name, builtAt: world.now };
    if (d.fn === 'door') st.open = false;
    if (d.fn === 'chest') st.items = new Array(CHEST_SIZE).fill(null);
    addStruct(st); world.emitAll({ k: 'structAdd', s: netStruct(st) });
    G.invChanged(p);
    const paid = Math.min(p.buildDebt, pieceXp(d)); p.buildDebt -= paid; // построеното с върнати материали не учи втори път
    G.gainProf(p, 'building', pieceXp(d) - paid); G.questEvent(p, 'build', d.id);
  });

  const reach = (s, id) => {
    const st = typeof id === 'string' ? world.structures.get(id) : null;
    if (!st) { s.error(tx('Няма такава постройка.')); return null; }
    if (!within(s.player, st, INTERACT_RANGE + 1.5) || Math.abs(st.y - s.player.y) > 6) { s.error(tx('Твърде далеч е.')); return null; }
    return st;
  };
  G.on('demolish', { state: 'game' }, (s, m) => {
    const p = s.player, st = typeof m.id === 'string' ? world.structures.get(m.id) : null;
    if (!st || !within(p, st, BUILD_RANGE)) return s.error(tx('Твърде далеч е.'));
    if (st.owner !== p.charId) return s.error(tx('Не е твое.'));
    if (!hasHammer(p)) return s.error(tx('Трябва ти чук.'));
    if (st.items?.some(Boolean)) return s.error(tx('Първо изпразни сандъка.'));
    const d = PIECES[st.piece], k = world.now - st.builtAt < FULL_REFUND_MS && st.hp >= d.hp ? 1 : 0.5;
    removeStruct(st); if (k === 1) p.buildDebt += pieceXp(d);
    G.give(p, d.cost.map((c) => ({ item: c.item, qty: Math.floor(c.qty * k) })).filter((c) => c.qty > 0));
  });
  const sendChest = (p, st) => world.send(p, { t: 'chestOpen', id: st.id, items: st.items });
  function useStruct(s, id) {
    const st = reach(s, id), p = s.player;
    if (!st) return;
    const d = PIECES[st.piece];
    if (d.fn === 'door') {
      if (!mayUse(p, st) && wardedBy(p, st.x, st.z)) return s.error(tx('Портата е под чужда закрила.'));
      st.open = !st.open; world.emitAll({ k: 'structOpen', id: st.id, open: st.open });
    } else if (d.fn === 'bed') {
      if (!mayUse(p, st)) return s.error(tx('Това легло е чуждо.'));
      p.bind = { x: st.x, y: st.y, z: st.z }; world.dirty(p, 'bind'); world.toast(p, tx('Тук ще се събуждаш след смърт.'), 'info');
    } else if (d.fn === 'chest') {
      if (!mayUse(p, st)) return s.error(tx('Сандъкът е заключен.'));
      let v = viewers.get(st.id); if (!v) viewers.set(st.id, v = new Set());
      v.add(p); sendChest(p, st);
    } else if (st.hp < d.hp && hasHammer(p)) {
      st.hp = d.hp; world.emitAll({ k: 'structHp', id: st.id, hp: st.hp }); world.toast(p, tx('Поправено.'), 'info');
    }
  }
  G.on('useStruct', { state: 'game' }, (s, m) => useStruct(s, m.id));
  G.on('chest', { state: 'game' }, (s, m) => {
    const st = reach(s, m.id), p = s.player;
    if (!st || !st.items) return;
    if (!mayUse(p, st)) return s.error(tx('Сандъкът е заключен.'));
    const put = m.op === 'put';
    if (!put && m.op !== 'take') return;
    const src = put ? p.inventory : st.items, dst = put ? st.items : p.inventory;
    if (!isInt(m.slot, 0, (put ? INV_SIZE : CHEST_SIZE) - 1) || !src[m.slot]) return;
    const it = src[m.slot], qty = m.qty ?? it.qty;
    if (!isInt(qty, 1, it.qty)) return;
    const moved = qty - addItem(dst, it.item, qty);
    if (!moved) return s.error(put ? tx('Сандъкът е пълен.') : tx('Раницата е пълна.'));
    it.qty -= moved; if (!it.qty) src[m.slot] = null;
    G.invChanged(p);
    const v = viewers.get(st.id) || new Set([p]); v.add(p); viewers.set(st.id, v);
    for (const q of v) if (world.players.has(q.id) && within(q, st, 8) && mayUse(q, st)) sendChest(q, st); else v.delete(q);
  });

  world.damageStructure = (id, n) => {
    const st = world.structures.get(id);
    if (!st || !(n > 0)) return;
    st.hp = Math.round(st.hp - n);
    if (st.hp > 0) return world.emitAll({ k: 'structHp', id, hp: st.hp });
    const items = st.items?.filter(Boolean);
    removeStruct(st);
    if (items?.length) G.spawnGrave({ owner: st.owner, name: tx('Разбит сандък'), items, x: st.x, y: st.y, z: st.z, until: world.now + GRAVE_MS });
  };
  world.structuresNear = (x, z, r) => grids.structs.query(x, z, r);
  G.bedAt = (b) => grids.structs.query(b.x, b.z, 0.5, (st) => fnOf(st) === 'bed' && Math.abs(st.y - b.y) < 1).length > 0;

  // --- гробове и торби: предметите чакат собственика си
  const ownerSees = (owner) => { for (const p of world.players.values()) if (p.charId === owner) world.dirty(p, 'graves'); };
  G.gravesOf = (p) => { const l = []; for (const e of world.entities.values()) if (e.kind === 'grave' && e.owner === p.charId) l.push([Math.round(e.x), Math.round(e.z)]); return l; };
  const buryAt = ({ owner, name, items, x, y, z, until }) => world.add({ id: world.newId(), kind: 'grave', name: name.text, label: { k: name.k, v: name.v }, owner, items, x, y, z, yaw: 0, anim: 'idle', hp: 1, maxHp: 1, level: 1, auras: [], cast: null, target: null, dead: false, combatUntil: 0, until });
  G.spawnGrave = (g) => { const e = buryAt(g); ownerSees(g.owner); return e; };
  G.dropBag = (p, items, at, name) => G.spawnGrave({ owner: p.charId, name, items, x: at.x, y: heightAt(at.x, at.z), z: at.z, until: world.now + BAG_MS });
  G.playerGrave = (p, items) => {
    const g = Math.max(heightAt(p.x, p.z), waterAt(p.x, p.z) - 1);
    G.spawnGrave({ owner: p.charId, name: tx('Гробът на {name}', { name: p.name }), items, x: p.x, y: g, z: p.z, until: world.now + GRAVE_MS });
  };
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
  G.useStructById = useStruct;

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
