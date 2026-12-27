// Стари записи: постройките (версия 1) се превръщат в това, от което са направени, а героите получават траен номер.
import { own, isInt, newUid, HEX_UID } from './util.js';
import { cleanItems, merge } from './inventory.js';
import { stretch, CURVE, MAX_LEVEL } from '../../shared/scale.js';
import { xpForLevel } from '../../shared/formulas.js';

/** Герой отпреди четиридесетте нива: мястото му по кривата на силата остава същото, само числото расте (5 → 9, 20 → 40). Опитът пази дела си от нивото. Връща има ли промяна. */
export function stretchHero(c) {
  if (c.scale === MAX_LEVEL) return false;
  const old = isInt(c.level, 1, CURVE) ? c.level : null; c.scale = MAX_LEVEL; if (old === null) return true;
  c.level = stretch(old); c.xp = c.level >= MAX_LEVEL ? 0 : Math.floor(Math.min(0.99, Math.max(0, (Number(c.xp) || 0) / xpForLevel(old))) * xpForLevel(c.level));
  return true;
}
/** Версия на дървото с таланти. Запис с друга връща точките веднъж. */
export const TALENT_VER = 2;
export function freshTalents(chars) { let n = false; for (const c of chars) if (c.talentVer !== TALENT_VER) { c.talents = {}; c.talentVer = TALENT_VER; n = true; } return n; }
export const stretchHeroes = (chars) => { let n = false; for (const c of chars) n = stretchHero(c) || n; return n; };

/** От какво беше направена всяка част. Замразено: данните вече нямат строеж, а старите записи още чакат. */
const COST = Object.fromEntries('campfire wood:3 flint:2|workbench wood:10|forge stone:16 coal:6 hide:2|loom finewood:6 thread:6|cauldron copper_ingot:4 stone:4|wood_floor wood:2|wood_wall wood:3|wood_halfwall wood:2|wood_doorway wood:3|wood_door wood:5 resin:1|wood_window wood:3|wood_roof wood:4|wood_stairs wood:4|wood_pillar wood:2|stone_floor stone:4|stone_wall stone:6|stone_halfwall stone:3|stone_doorway stone:6|stone_window stone:5|stone_stairs stone:7|stone_pillar stone:4|tile_roof stone:3 wood:2|wood_fence wood:3|wood_gate wood:8 resin:2|palisade wood:6 flint:2|iron_gate finewood:8 iron_ingot:6|ward stone:12 resin:4 bone:4|chest wood:10 resin:2|bed wood:8 hide:3|torch wood:1 resin:1|table wood:6|banner wood:3 wool:5 thread:2'.split('|').map((l) => { const [id, ...c] = l.split(' '); return [id, c.map((x) => { const [item, q] = x.split(':'); return { item, qty: +q }; })]; }));

/** Суровите structs от записа → Map(собственик → [{item,qty}]): пълната цена на всяка част + съдържанието на сандъците. */
export function refundStructs(list) {
  const out = new Map();
  for (const st of Array.isArray(list) ? list : []) {
    if (!st || typeof st.owner !== 'string') continue;
    out.set(st.owner, merge([...(out.get(st.owner) || []), ...cleanItems(own(COST, st.piece)), ...cleanItems(st.items)]));
  }
  for (const [k, v] of out) if (!v.length) out.delete(k);
  return out;
}

/** Дава uid и rev на героите от стар запис; uidOf ги смята от тайната на света, за да излязат същите и от старо копие. → има ли промяна (тогава се записва веднага). */
export function stampHeroes(chars, uidOf) {
  const seen = new Set(); let changed = false;
  for (const c of chars) {
    if (!HEX_UID(c.uid) || seen.has(c.uid)) { const u = HEX_UID(c.uid) ? null : uidOf?.(c); c.uid = HEX_UID(u) && !seen.has(u) ? u : newUid(); c.rev = 1; c.made = true; changed = true; }
    if (!isInt(c.rev, 1, 1e9)) { c.rev = 1; changed = true; }
    seen.add(c.uid);
  }
  return changed;
}
