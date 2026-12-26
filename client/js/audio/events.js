import { hasSfx } from './sfx.js';
// Игрови събития (EVENT от договора) → звуци.
/** Според вида: звънка руда, стъкло, иглолистно, сухо дърво. */
const HITS = { tree_pine: 'chop_soft', tree_spruce: 'chop_soft', tree_dead: 'chop_dry', copper_vein: 'mine_ore', iron_vein: 'mine_ore', silver_vein: 'mine_ore', obsidian_vein: 'mine_glass', branch: 'snap' };
const sum = (q) => (q.progress || []).reduce((a, b) => a + (+b || 0), 0);
const TREE = /^tree_/, STONE = /rock|flint|vein|salt/;
const SCHOOLS = ['physical', 'fire', 'frost', 'holy', 'nature', 'shadow', 'arcane'];
const MAT = { skeleton: 'hit_bone', golem: 'hit_stone', treant: 'hit_wood', crab: 'hit_bone' };

/** Височина на тика по школа: огънят пращи високо, сянката е ниска. */
const DOT = { fire: 1.15, frost: 1.35, nature: 1.05, holy: 1.4, arcane: 1.25, shadow: 0.75, physical: 0.85 };

export function createEvents({ play, getData, line = () => {} }) {
  // мигът на удара за всяко умение идва от книгата на анимациите: звукът на попадението чака ефекта
  let book = {}; import('../render/ability-book.js').then((m) => { book = m.BOOK || {}; }).catch(() => {});
  const blows = new Map(); let ownAt = -1e9;
  const relOf = (id) => { const b = book[id]; return b ? Math.max(0, Math.min(0.7, b.rel - (b.cast || 0))) : 0; };
  /** Колко да почака попадение от src, ако е от току-що пуснато умение без полет и набег. */
  const blow = (src) => { const b = blows.get(src); return b && performance.now() - b.t < 60 ? b.rel : 0; };
  const trips = new Map(); let tripWho = null;
  const casts = new Map(), shots = new Map(), structs = new Map(), heard = new Map(); let nodes = null, types = null;
  import('../../../shared/world.js').then((w) => { nodes = w.RESOURCE_NODES; types = w.NODE_TYPES; }).catch(() => {});
  const school = (s) => (SCHOOLS.includes(s) ? s : 'physical');
  const once = (k, sec) => { const n = performance.now(); if (n - (heard.get(k) ?? -1e9) < sec * 1000) return false; if (heard.size > 400) heard.clear(); heard.set(k, n); return true; };

  /** Пътникът от поръка „заведи го“: тръгва (greet), говори по пътя (idle), вика при нападение (low_hp), стига (bye). Вика се често. */
  function travel(state, L, busy = false) {
    const me = state?.me; if (!me || !state.ents) return; const n = performance.now() / 1000;
    if (tripWho !== me.id) { tripWho = me.id; trips.clear(); }
    for (const id of trips.keys()) if (!state.ents.has(id)) trips.delete(id);
    for (const e of state.ents.values()) {
      if (!e.escort || e.dead || Math.hypot(e.x - L.x, e.z - L.z) > 26) continue;
      let t = trips.get(e.id); if (!t) trips.set(e.id, (t = { at: n, idle: n + 22 + Math.random() * 14, met: false, cry: -99, hp: e.hp }));
      const say = (when) => line({ who: 'mob', def: e.mob, when, pos: { x: e.x, y: e.y, z: e.z } }, e.id), hurt = e.hp < t.hp; t.hp = e.hp;
      const q = me.quests?.active?.find((a) => a.id === e.escort), i = getData()?.QUESTS?.[e.escort]?.objectives.findIndex((o) => o.kind === 'escort') ?? -1, there = q && i >= 0 && q.progress?.[i] > 0;
      if (there) { t.end ??= n; if (!t.bye && (!busy || n - t.end > 3)) { t.bye = true; if (t.met || n - t.at > 3) say('bye'); } continue; }
      if (!t.met) { if (e.owner !== me.id) t.met = true; else if (n - t.at > (busy ? 14 : 1.8)) { t.met = true; say('greet'); } continue; } // след думите на този, който го е поверил
      if (hurt && n - t.cry > 28) { t.cry = n; t.idle = Math.max(t.idle, n + 20); say('low_hp'); continue; }
      if (n > t.idle && !busy && !me.combat && e.anim !== 'idle') { t.idle = n + 45 + Math.random() * 35; say('idle'); }
    }
  }

  /** Поръките се познават по промяната в дневника: приета, предадена, напредък. Първата снимка на героя мълчи. */
  let qWho = null, qOld = new Map();
  function quests(state) {
    const me = state?.me, act = me?.quests?.active; if (!act) return; const fresh = qWho !== me.id, seen = qOld; qWho = me.id;
    if (!fresh && act.length === seen.size && act.every((q) => { const o = seen.get(q.id); return o && o.n === sum(q) && o.ready === !!q.ready; })) return;
    qOld = new Map(act.map((q) => [q.id, { n: sum(q), ready: !!q.ready }])); if (fresh) return;
    let what = null; for (const q of act) { const o = seen.get(q.id); if (!o) what = 'quest_accept'; else if (!what && (sum(q) > o.n || (q.ready && !o.ready))) what = 'quest_progress'; }
    for (const [id, o] of seen) if (!qOld.has(id) && (o.ready || me.quests.done?.includes?.(id))) what = 'quest_complete';
    if (what) play(what, null, { ui: true });
  }

  function event(ev, state) {
    if (!ev) return;
    const D = getData() || {}, me = state?.me, mine = (id) => id != null && me?.id === id;
    const ent = (id) => (mine(id) ? me : state?.ents?.get?.(id));
    const pos = (id) => { if (mine(id)) return null; const e = state?.ents?.get?.(id); return e ? { x: e.x, y: e.y, z: e.z } : undefined; }; // undefined = непознат, мълчим
    const at = (name, id, o) => { const p = pos(id); if (p !== undefined) return play(name, p, o); };
    const shape = (e) => D.MOBS?.[e?.mob]?.model?.shape || (e?.kind === 'mob' ? 'humanoid' : null);
    const cry = (id, what, g, delay = 0) => { const e = ent(id); if (!e) return; const s = !mine(id) && shape(e); if (s) at(`${s}_${what}`, id, { gain: g, far: e.boss, delay }); else at(`${what === 'aggro' ? 'effort' : what}_${e.look?.sex === 'f' ? 'f' : 'm'}`, id, { gain: g, delay }); };
    const low = (q) => { if (mine(q.tgt) && me.maxHp && me.hp - (q.amount || 0) < me.maxHp * 0.25 && me.hp > 0 && once('low', 25)) line({ who: 'self', race: me.race, sex: me.look?.sex, when: 'low_hp' }, q.tgt); };
    const ab = D.ABILITIES?.[ev.ability], sc = school(ab?.school || ev.school);
    switch (ev.k) {
      case 'castStart': if (ev.ability === 'mount') { at('whistle_horse', ev.src); for (let i = 0; i < 7; i++) at('hoof', ev.src, { delay: 0.3 + i * 0.1, gain: 0.35 + i * 0.1 }); at('horse', ev.src, { delay: 0.75, gain: 0.8 }); break; } { casts.get(ev.src)?.stop(0.1); const own = ev.ability === 'home' ? 'cast_home' : hasSfx('charge_' + ev.ability) ? 'charge_' + ev.ability : null; const h = own ? at(own, ev.src, { rate: Math.max(0.6, Math.min(1.6, ((ab?.castTime || 2) * 1000) / (ev.dur || 2000))), ref: own === 'cast_home' ? 7 : 18 }) : at('cast_' + sc, ev.src, { rate: Math.max(0.6, Math.min(1.3, 1400 / (ev.dur || 1400))) }); if (casts.size > 60) casts.clear(); if (h) casts.set(ev.src, h); break; }
      case 'castStop': casts.get(ev.src)?.stop(ev.kicked ? 0.03 : 0.12); casts.delete(ev.src); if (ev.kicked) at('interrupt', ev.src, { delay: blow(ev.by), gain: mine(ev.by) || mine(ev.src) ? 1 : 0.5 }); break;
      case 'cast': {
        casts.get(ev.src)?.stop(ev.ability === 'home' ? 0.5 : 0.15); casts.delete(ev.src);
        if (blows.size > 60) blows.clear(); blows.set(ev.src, { t: performance.now(), rel: ev.travel || ev.dash ? 0 : relOf(ev.ability) });
        if (hasSfx('ab_' + ev.ability)) { ownAt = performance.now(); at('ab_' + ev.ability, ev.src, { gain: mine(ev.src) ? 1 : 0.7 }); break; }
        const has = (k) => ab?.effects?.some((e) => e.kind === k), a = ab?.anim, tgt = Number.isFinite(ev.x) ? { x: ev.x, y: ev.y ?? 0, z: ev.z } : null;
        const own = has('charge') ? 'charge' : has('blink') ? 'blink' : has('summon') ? 'summon' : a === 'shoot' && sc === 'physical' ? 'bow' : a === 'shout' ? 'shout' : a === 'spin' ? 'spin' : a === 'slam' ? 'swing_mace' : a === 'bite' ? 'swing_claw' : a === 'stab' && sc === 'physical' ? 'swing_dagger' : a === 'slash' && sc === 'physical' ? 'swing_sword' : has('heal') && !has('damage') ? 'rel_holy' : ab && !has('damage') && has('aura') && ab.target !== 'enemy' ? 'buff' : 'rel_' + sc;
        at(own, ev.src);
        if (a === 'slam') play('slam', tgt || pos(ev.src) || null, { delay: blow(ev.src) || 0.18 });
        if (ab?.vfx === 'strike') play(sc === 'nature' || sc === 'arcane' ? 'thunder_strike' : 'hit_' + sc, tgt, { delay: ev.travel ? ev.travel / 1000 : blow(ev.src) });
        else if (ev.travel > 250) at('arrow_fly', ev.src, { delay: 0.05 });
        if (sc === 'physical' && a !== 'shout' && ent(ev.src)?.kind !== 'mob' && Math.random() < 0.4) cry(ev.src, 'aggro', 0.8);
        break;
      }
      case 'swing': {
        const e = ent(ev.src), s = !mine(ev.src) && shape(e), claw = s && s !== 'humanoid' && s !== 'skeleton';
        const far = ev.travel > 40; if (shots.size > 80) shots.clear(); shots.set(ev.src, far ? ev.weapon : null);
        at(ev.weapon === 'bow' ? 'bow' : far && !claw ? 'staff_shot' : claw ? 'swing_claw' : 'swing_' + (['sword', 'axe', 'mace', 'dagger', 'staff'].includes(ev.weapon) ? ev.weapon : 'mace'), ev.src);
        if (far && ev.travel > 250 && ev.weapon === 'bow') at('arrow_fly', ev.src, { delay: 0.06, gain: 0.8 });
        if (s && once('a' + ev.src, 18)) { cry(ev.src, 'aggro', 1); if (!e.boss && Math.random() < 0.6) line({ who: 'mob', def: e.mob, when: 'aggro', pos: pos(ev.src) }, ev.src); } else if (!s && Math.random() < 0.16) cry(ev.src, 'aggro', 0.6);
        break;
      }
      case 'dmg': {
        if (ev.aura) { // периодична щета: само тих тик и само когато засяга играча (негова или по него)
          if (!mine(ev.src) && !mine(ev.tgt)) break; at('dot_tick', ev.tgt, { rate: DOT[ev.school] || 1, gain: mine(ev.tgt) ? 1 : 0.8 }); low(ev); break;
        }
        const delay = ev.ability != null ? blow(ev.src) : 0; if (['dodge', 'parry', 'block', 'absorb'].includes(ev.result)) { at(ev.result, ev.tgt, { delay }); break; }
        const e = ent(ev.tgt), mat = MAT[!mine(ev.tgt) && shape(e)], s2 = school(ev.school), shot = ev.ability == null && shots.get(ev.src);
        at(shot === 'bow' ? 'arrow_hit' : shot ? 'staff_hit' : s2 !== 'physical' ? 'hit_' + s2 : mat || (e?.equip?.offhand && Math.random() < 0.3 ? 'hit_metal' : 'hit_flesh'), ev.tgt, { delay, gain: (mine(ev.src) || mine(ev.tgt) ? 1 : 0.7) * (ev.ability && hasSfx('ab_' + ev.ability) ? 0.6 : 1) });
        low(ev);
        if (ev.crit) at('crit', ev.tgt, { delay, gain: mine(ev.src) || mine(ev.tgt) ? 1 : 0.5 });
        if ((ev.crit || Math.random() < 0.3) && once('h' + ev.tgt, 1.1)) cry(ev.tgt, 'hurt', 0.85, delay);
        break;
      }
      case 'heal': if (ev.aura) { if (mine(ev.tgt) || mine(ev.src)) at('hot_tick', ev.tgt); break; } if (performance.now() - ownAt < 60) break; if (once('e' + ev.tgt, ev.crit ? 0.3 : 0.9)) at('heal', ev.tgt, { gain: mine(ev.tgt) || mine(ev.src) ? 0.9 : 0.5 }); break;
      case 'aura': { const a = D.AURAS?.[ev.aura]; if (!ev.on || !a || (ev.stacks || 1) > 1 || !once('u' + ev.tgt + ev.aura, 3)) break; if (ev.aura === 'horo_blessing') { at('horo_blessing', ev.tgt, { gain: mine(ev.tgt) ? 1 : 0.35 }); break; } if (performance.now() - ownAt < 60) break; at(a.stun ? 'stun' : a.debuff ? 'debuff' : 'buff', ev.tgt, { gain: mine(ev.tgt) ? 0.8 : 0.45 }); break; }
      case 'death': { const e = ent(ev.id); cry(ev.id, 'death', 1); if (mine(ev.id)) play('death_self', null, { delay: 0.4 }); else if (e?.boss) { play('boss_win', null, { delay: 1.2 }); line({ who: 'mob', def: e.mob, when: 'death', pos: pos(ev.id) }, ev.id); } casts.get(ev.id)?.stop(0.1); casts.delete(ev.id); break; }
      case 'respawn': if (mine(ev.id) || ent(ev.id)?.kind === 'player') at('respawn', ev.id); break;
      case 'dodge': at('roll', ev.id); break;
      case 'telegraph': play('telegraph', { x: ev.x, y: ev.y, z: ev.z }, { rate: Math.max(0.6, Math.min(1.5, 900 / (ev.dur || 900))) }); break;
      case 'level': at('level', ev.id, { gain: mine(ev.id) ? 1 : 0.4 }); break;
      case 'emote': if (ev.emote === 'dance') at('whistle_dance', ev.id); else if (ev.emote === 'cheer') at('cheer', ev.id); break;
      case 'nodeHit': case 'nodeDown': {
        const n = nodes?.[ev.node]; if (!n) break; const T = types?.[n.type], p = { x: n.x, y: n.y, z: n.z }, down = ev.k === 'nodeDown';
        play(!down && HITS[n.type] ? HITS[n.type] : n.type === 'fish_spot' ? 'splash' : TREE.test(n.type) && T?.tool ? (down ? 'tree_fall' : 'chop') : STONE.test(n.type) && T?.tool ? (down ? 'rock_break' : 'mine') : 'pick', p, { gain: down && !T?.tool ? 0.6 : 1 }); break;
      }
      case 'structAdd': if (ev.s) { structs.set(ev.s.id, { x: ev.s.x, y: ev.s.y, z: ev.s.z, piece: ev.s.piece }); if (structs.size > 4000) structs.clear(); play('build', ev.s); } break;
      case 'structDel': { const s = state?.structs?.get?.(ev.id) || structs.get(ev.id); structs.delete(ev.id); if (s) play('destroy', s); break; }
      case 'structHp': { const s = state?.structs?.get?.(ev.id) || structs.get(ev.id); if (s) play(/stone|rock/.test(s.piece) ? 'hit_stone' : 'hit_wood', s); break; }
      case 'structOpen': { const s = state?.structs?.get?.(ev.id) || structs.get(ev.id); if (s) play(/chest/.test(s.piece) ? 'chest_open' : ev.open ? 'door_open' : 'door_close', s); break; }
      case 'boss': { play('boss_spawn', null); const s = D.MOBS?.[ev.mob]?.model?.shape; if (s) play(s + '_aggro', null, { delay: 1.6 }); break; }
    }
  }
  return { event, travel, quests };
}
