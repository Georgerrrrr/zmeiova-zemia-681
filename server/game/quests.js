// Куестове: предложения, напредък, предаване.
import { INTERACT_RANGE, POIS_, startOf, giftRide } from './refs.js';
import { QUESTS } from '../../shared/data/quests.js';
import { MOBS } from '../../shared/data/mobs.js';
import { ITEMS } from '../../shared/data/items.js';
import { NPCS } from '../../shared/data/npcs.js';
import { own, isInt, within } from './util.js';
import { countItem, exchange } from './inventory.js';
import { spotOf } from '../../shared/nachalo.js';
import { onSpine } from './zmeyche.js';
import { tx } from './text.js';
import { waterAt } from '../../shared/world.js';

const REED = 3.6; // м от повърхността до стъпалата, докъдето стига тръстиката

export const MAX_ACTIVE = 20;
const ESCORT_SHARE = 60;
const need = (o) => o.count || 1;
/** Предметите за избор на този клас или null. */
const picksOf = (p, q) => q.rewards?.choice?.[p.classId]?.filter((id) => own(ITEMS, id)) || null;

const LETTER = { kill: 'k', visit: 'v', talk: 't', escort: 'e', defend: 'd', dive: 'g', take: 'y', hatch: 'h', polet: 'p', zaedno: 'z', lyuspi: 'l', sartse: 's', kopie: 'c', toplo: 'w' }; // събирането се смята от раницата
const keyOf = (o) => (LETTER[o.kind] ? LETTER[o.kind] + ':' + (o.mob ?? o.poi ?? o.npc) : '-');
export const questKeys = (id) => QUESTS[id].objectives.map(keyOf);
/** Целите отпреди записът да ги помни сам (версия 1): по тях старият напредък намира мястото си. */
const V1 = 'q_gligani k:gligan|q_khan t:asparuh|q_wolves k:valk|q_madara v:altar_madara k:nava|q_bandits k:razboinik|q_dragul k:voivoda_dragul|q_fish v:srebarna -|q_dorostol t:boila_telets|q_kk_hunt k:karakondzhulche|q_kk_boss k:boss_karakondzhul|q_odesos t:kapitan_diza|q_salt v:pobiti_kamani -|q_vodnici k:vodnik|q_pirates k:pirat k:kapitan_kosta|q_chronicle t:letopisets_teofan|q_getae v:barrow_sveshtari k:getski_mrtvets|q_lamya k:boss_lamya|q_severi t:knyaz_slavun|q_swamp k:blatnik -|q_plain_wolves k:stepen_valk|q_tribes t:dyado_radoy t:strazhar_kardam|q_getae_king k:getski_tsar|q_avars k:avarin k:avarski_kapkan|q_giants v:belogradchik k:kamenen_velikan|q_pass k:mechka|q_talasum k:talasum|q_storm k:vihrushka|q_hala k:boss_hala|q_treaty t:letopisets_teofan t:bagatur_onglal|q_jackals k:chakal -|q_stratioti k:stratiot k:romeiski_strelets|q_barrows v:barrow_kazanlak k:trakiiska_syanka|q_yudi k:yuda|q_kentarh k:kentarh_leontii|q_strateg k:boss_strateg|q_spiders k:payak -|q_leshnik k:leshnik|q_nestinari v:beglik_tash k:cheren_nestinar|q_zmeitsa k:zmeitsa|q_orpheus v:perperikon k:orfeeva_syanka|q_werewolves k:valkolak|q_vampires k:vampir|q_vampir_boss k:boss_vampir|q_serdika t:kavhan_mavar|q_white_wolf k:snezhen_valk|q_ice_halas k:ledena_hala|q_veil v:rila_lakes -|q_giants_ice v:vihren k:ispolin|q_bride v:altar_musala k:zmeyche|q_zmey k:boss_zmey|q_681 t:kavhan_mavar t:asparuh';
const v1 = new Map(V1.split('|').map((l) => { const [id, ...k] = l.split(' '); return [id, k]; }));
/** Записани активни поръки → сегашните: махнатите изчезват, сменените цели започват отначало, останалите пазят напредъка. */
export function restoreQuests(raw) {
  const seen = new Set();
  return (Array.isArray(raw) ? raw : []).filter((q) => q && own(QUESTS, q.id) && !seen.has(q.id) && seen.add(q.id)).map((q) => {
    const keys = Array.isArray(q.keys) ? q.keys : v1.get(q.id) || [];
    return { id: q.id, progress: QUESTS[q.id].objectives.map((o) => { const i = keyOf(o) === '-' ? -1 : keys.indexOf(keyOf(o)), n = i < 0 ? 0 : q.progress?.[i]; return isInt(n, 0, 1e6) ? Math.min(n, need(o)) : 0; }), ready: false };
  });
}

export function installQuests(G) {
  const { world } = G;
  const byTurnIn = new Map();
  const push = (m, k, v) => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };
  for (const q of Object.values(QUESTS)) { push(byTurnIn, q.turnIn || q.giver, q); }

  const activeOf = (p, id) => p.quests.active.find((q) => q.id === id);
  const available = (p, q) => !q.rod && (!q.spine || onSpine(p)) && (q.fresh !== false || (!p.zmeyche || p.zmeyche.proba?.dar) && (!onSpine(p) || p.quests.done.includes('q_n_ime'))) && (!q.start || q.start === p.start) && (!q.kin || q.kin === p.race) && q.level <= p.level && !p.quests.done.includes(q.id) && !activeOf(p, q.id) && (q.requires || []).every((r) => p.quests.done.includes(r) || QUESTS[r].spine && !onSpine(p)); // гръбнакът не спира героите отпреди него
  G.canTake = (p, npc) => Object.values(QUESTS).filter((q) => q.giver === npc && available(p, q)).map((q) => q.id);
  // В един град се предлагат най-много толкова поръки заедно с вече взетите от него: първо главната, после по ниво. Една винаги има.
  const OFFERS = 3, cityOf = (q) => NPCS[q.giver]?.city, byCity = new Map(); for (const q of Object.values(QUESTS)) push(byCity, cityOf(q), q);
  for (const l of byCity.values()) l.sort((a, b) => !!b.main - !!a.main || a.level - b.level);
  G.offersOf = (p, npc) => {
    const city = NPCS[npc]?.city, busy = p.quests.active.filter((a) => cityOf(QUESTS[a.id]) === city && !a.ready).length;
    return (byCity.get(city) || []).filter((q) => available(p, q)).slice(0, Math.max(1, OFFERS - busy)).filter((q) => q.giver === npc).map((q) => q.id);
  };
  G.turninsOf = (p, npc) => (byTurnIn.get(npc) || []).filter((q) => activeOf(p, q.id)?.ready).map((q) => q.id);
  G.questMark = (p, npc) => (G.turninsOf(p, npc).length ? '?' : G.offersOf(p, npc).length ? '!' : null);

  /** Преизчислява събирането (по раницата) и готовността. */
  G.refreshQuests = (p, quiet) => {
    let changed = false;
    for (const a of p.quests.active) {
      const q = QUESTS[a.id];
      q.objectives.forEach((o, i) => {
        if (o.kind !== 'collect') return;
        const n = Math.min(need(o), countItem(p.inventory, o.item));
        if (n !== a.progress[i]) { a.progress[i] = n; changed = true; }
      });
      const ready = q.objectives.every((o, i) => a.progress[i] >= need(o));
      if (ready !== a.ready) { a.ready = ready; changed = true; if (ready && !quiet) world.toast(p, tx('Готово: {quest}', { quest: ['QUESTS', q.id] }), 'quest'); }
    }
    if (changed) { p.questVer++; world.dirty(p, 'quests'); }
  };
  /** kind: kill|visit|talk; id: моб/място/npc */
  G.questEvent = (p, kind, id, n = 1) => {
    let changed = false;
    for (const a of p.quests.active) QUESTS[a.id].objectives.forEach((o, i) => {
      if (o.kind !== kind || (o.mob ?? o.poi ?? o.npc) !== id || a.progress[i] >= need(o)) return;
      a.progress[i] = Math.min(need(o), a.progress[i] + n); changed = true;
    });
    if (changed) { world.dirty(p, 'quests'); G.refreshQuests(p); }
  };

  // --- гмуркане: главата е под водата на самото място
  const diving = (p) => { for (const a of p.quests.active) { const q = QUESTS[a.id], i = q.objectives.findIndex((o) => o.kind === 'dive'); if (i >= 0 && a.progress[i] < 1) return q.objectives[i]; } return null; };
  /** Дишаш ли през тръстика: с поръката, с тръстика в раницата и не по-дълбоко от нея. */
  G.reedBreath = (p) => { const o = diving(p); return !!o && countItem(p.inventory, o.reed) > 0 && waterAt(p.x, p.z) - p.y < REED; };
  G.diveTick = (p) => { const o = diving(p); if (!o || p.dead || !G.isUnder(p)) return; const c = POIS_[o.poi]; if (Math.hypot(p.x - c.x - o.dx, p.z - c.z - o.dz) < o.r && countItem(p.inventory, o.reed) > 0) G.questEvent(p, 'dive', o.poi); };

  // --- съпровождане: пътникът е на мобовете, поръката е тук
  const escortOf = (q) => q.objectives.find((o) => o.kind === 'escort');
  const walking = (p, id) => { for (const e of world.entities.values()) if (e.escort === id && e.owner === p.id && !e.dead) return e; return null; };
  const startEscort = (p, q) => { const o = escortOf(q); if (o && !walking(p, q.id)) world.ai?.startEscort?.(p, q.id, o); };
  /** Вика го world.ai: пътникът стигна (и дружината наблизо получава напредъка) или загина/изостана. */
  G.escortDone = world.escortDone = (p, id, ok) => {
    const q = own(QUESTS, id), o = q && escortOf(q); if (!p || !o) return;
    if (!ok) { if (activeOf(p, id)) world.toast(p, tx('{npc} не стигна. Върни се и тръгнете отново.', { npc: ['MOBS', o.mob] }), 'error'); return; }
    for (const e of world.players.values()) {
      const a = (e === p || world.sameParty(p, e) && within(p, e, ESCORT_SHARE)) && activeOf(e, id); if (!a) continue;
      q.objectives.forEach((x, i) => { if (x.kind === 'escort') a.progress[i] = 1; }); world.dirty(e, 'quests'); G.refreshQuests(e);
    }
  };

  // --- отбрана: вълните са на мобовете (ai-defend), напредъкът е тук
  G.defendTick = (p) => {
    if (p.dead || p.ride || p.yz === 2 || p.dungeon) return;
    for (const a of p.quests.active) if (!a.ready) QUESTS[a.id].objectives.forEach((o, i) => { if (o.kind !== 'defend' || a.progress[i] >= need(o) || o.after && QUESTS[a.id].objectives.slice(0, i).some((x, j) => a.progress[j] < need(x))) return; const c = spotOf(o, POIS_); if (within(p, c, c.radius) && !(o.scena && p.loading && world.now < p.loading)) world.ai?.startDefend?.(a.id, o, i, a.progress[i]); });
  };
  const WON = { pateka: () => tx('Пътеката е чиста. Конниците вървят с теб към ребрата.'), ogan: () => tx('Огънят гори, яйцето е живо!') };
  world.defendDone = (who, D) => { for (const p of who) { const a = activeOf(p, D.id); if (!a) continue; a.progress[D.at] = Math.min(need(D.o), a.progress[D.at] + 1); world.dirty(p, 'quests'); G.refreshQuests(p); if (a.progress[D.at] >= need(D.o)) { world.toast(p, WON[D.o.say]?.() || (D.o.allies ? tx('Проходът удържа!') : tx('Валът удържа!')), 'boss'); if (D.o.scena) G.scene(p, D.o.scena, 7000); world.emit({ k: 'siege', on: false }, p.x, p.z); } else world.toast(p, tx('Отблъснахте ги. Поеми дъх, идат пак.'), 'quest'); } };
  world.defendNote = (who, what, D) => { for (const p of who) { if (what === 'start') world.toast(p, D.o.say === 'pateka' ? tx('Ромеи на пътеката! Двама конници на Аспарух идват да ти помогнат.') : D.o.say === 'val' ? tx('Ромеите идат! Турдан и двама конници застават до теб.') : D.o.allies && !D.o.say ? tx('Враговете идат!') : tx('Ромеите идат!'), 'boss'); else if (D.o.waves.length > 1) world.toast(p, tx('Вълна {n} от {all}', { n: D.wave + 1, all: D.o.waves.length }), 'boss'); } if (who.length) world.emit({ k: 'siege', on: true, n: D.wave + 1 }, D.c.x, D.c.z); };

  /** Къде живее всеки вид: групите се смятат веднъж, местата не се менят. За помощника на картата. */
  const mobAreas = new Map();
  function areaOf(id) {
    let a = mobAreas.get(id); if (a) return a;
    const by = new Map(); for (const s of world.ai?.slots || []) if (s.def.id === id) { const k = s.home || s.pack, g = by.get(k); if (g) g.push(s); else by.set(k, [s]); }
    a = []; for (const g of by.values()) if (g[0].home) { const x = g.reduce((n, s) => n + s.x, 0) / g.length, z = g.reduce((n, s) => n + s.z, 0) / g.length, d = g.map((s) => Math.hypot(s.x - x, s.z - z)).sort((p, q) => p - q); a.push([x, z, Math.min(110, d[Math.floor((d.length - 1) * 0.92)] + 12), g.length]); /* последното число: колко животни има там */ } // леговището е една област
    for (const g of by.values()) if (!g[0].home) { // глутници на под 55 м са една област
      const x = g.reduce((n, s) => n + s.x, 0) / g.length, z = g.reduce((n, s) => n + s.z, 0) / g.length, o = a.find((k) => Math.hypot(k[0] - x, k[1] - z) < 55);
      if (o) { const n = o[3] + 1, nx = o[0] + (x - o[0]) / n, nz = o[1] + (z - o[1]) / n; o[2] = Math.min(70, Math.max(o[2] + Math.hypot(nx - o[0], nz - o[1]), Math.hypot(nx - x, nz - z) + 18)); o[0] = nx; o[1] = nz; o[3] = n; } else a.push([x, z, 24, 1]);
    }
    a = a.length ? a.map((k) => k.map(Math.round)) : G.dungeonAreas(id); mobAreas.set(id, a); return a;
  }
  G.on('mobAreas', { state: 'game', dead: true }, (s, m) => {
    if (!Array.isArray(m.mobs)) return; const areas = {};
    for (const id of m.mobs.slice(0, 24)) if (typeof id === 'string' && own(MOBS, id)) areas[id] = areaOf(id);
    s.send({ t: 'mobAreas', areas });
  });

  /** Поръката е свършена: наградата и опитът. Вещите вече са в раницата. */
  G.finishQuest = (p, q, a, items) => {
    p.quests.active.splice(p.quests.active.indexOf(a), 1); p.quests.done.push(q.id); p.questVer++;
    const gold = q.rewards?.gold || 0, xp = q.rewards?.xp || 0;
    p.gold += gold; world.dirty(p, 'gold', 'quests'); G.invChanged(p);
    world.send(p, { t: 'loot', items, gold, xp }); world.toast(p, tx('Изпълнена: {quest}', { quest: ['QUESTS', q.id] }), 'quest'); G.landsCheck(p); world.gainXp(p, xp);
  };
  const nearNpc = (p, def) => { const e = G.npcByDef.get(def); return !!e && within(p, e, INTERACT_RANGE + 1.5); };
  G.on('quest', { state: 'game' }, (s, m) => {
    const p = s.player, q = own(QUESTS, m.id);
    if (!q) return s.error(tx('Няма такава задача.'));
    if (m.op === 'accept') {
      if (!available(p, q)) return s.error(tx('Тази задача не е за теб сега.'));
      if (!nearNpc(p, q.giver)) return s.error(tx('Твърде далеч си.'));
      if (p.quests.active.length >= MAX_ACTIVE) return s.error(tx('Дневникът ти е пълен.'));
      p.quests.active.push({ id: q.id, progress: q.objectives.map(() => 0), ready: false });
      q.objectives.forEach((o) => { if (o.kind === 'visit' && G.poiAt(p)?.id === o.poi) G.questEvent(p, 'visit', o.poi); });
      p.questVer++; world.dirty(p, 'quests'); world.toast(p, tx('Нова задача: {quest}', { quest: ['QUESTS', q.id] }), 'quest'); G.refreshQuests(p);
      startEscort(p, q); G.sendNpc(p, G.npcByDef.get(q.giver));
    } else if (m.op === 'escort') { // пак на път, след като първия път не е стигнал
      const a = activeOf(p, q.id), o = escortOf(q); if (!a || !o || a.progress[q.objectives.indexOf(o)]) return;
      if (!nearNpc(p, q.giver)) return s.error(tx('Твърде далеч си.'));
      if (walking(p, q.id)) return s.error(tx('{npc} вече върви с теб.', { npc: ['MOBS', o.mob] }));
      startEscort(p, q);
    } else if (m.op === 'complete') {
      if (q.auto) return; // завършва сама (zmeyche.js)
      const a = activeOf(p, q.id), turnIn = q.turnIn || q.giver;
      if (!a) return s.error(tx('Нямаш тази задача.'));
      if (!nearNpc(p, turnIn)) return s.error(tx('Върни се при {npc}.', { npc: ['NPCS', turnIn] }));
      G.refreshQuests(p, true);
      if (!a.ready) return s.error(tx('Задачата още не е изпълнена.'));
      const picks = picksOf(p, q); if (picks?.length && !isInt(m.pick, 0, picks.length - 1)) return s.error(tx('Първо избери наградата си.'));
      const items = [...(q.rewards?.items || []).filter((r) => G.itemOk(r.item)), ...(picks?.length ? [{ item: picks[m.pick], qty: 1 }] : [])];
      const err = exchange(p.inventory, q.objectives.filter((o) => o.kind === 'collect').map((o) => ({ item: o.item, qty: need(o) })), items);
      if (err) { s.error(err === 'space' ? tx('Нямаш място в раницата за наградата.') : tx('Липсват ти предмети.')); return G.sendNpc(p, G.npcByDef.get(turnIn)); } // прозорецът вече е скрил поръката: така се връща
      G.finishQuest(p, q, a, items); const ride = q.ride || q.id === startOf(p).end && giftRide(p, p.quests.done, p.visited); // след края на началната история конете водят до Плиска
      if (ride && !p.dead && NPCS[turnIn].city !== ride && G.rideStart(p, NPCS[turnIn].city, ride)) return; G.sendNpc(p, G.npcByDef.get(turnIn));
    } else if (m.op === 'abandon') {
      const a = activeOf(p, q.id);
      if (!a || q.auto && a.ready) return; /* свършена е и се затваря сама: полетът не почва отначало */ if (q.spine) { a.progress = q.objectives.map(() => 0); a.ready = false; p.questVer++; world.dirty(p, 'quests'); G.refreshQuests(p); return world.toast(p, tx('{quest} започва отначало.', { quest: ['QUESTS', q.id] }), 'quest'); } // без гръбнака историята няма накъде
      world.ai?.stopEscort?.(p, q.id);
      p.quests.active.splice(p.quests.active.indexOf(a), 1); p.questVer++; world.dirty(p, 'quests');
    }
  });
}
