// Боен модул с истинските данни и свят. Логиката е в combat-core.js (получава данните си отвън, за да се тества).
import { ABILITIES, AURAS, CLASSES, ITEMS, MOBS, PIECES, TALENTS } from '../../shared/data/index.js';
import { heightAt, isWalkable, inSafeZone, colliderAt, boulderAt } from '../../shared/world.js';
import { armorReduction, mobDamageAt } from '../../shared/formulas.js';
import { buildCombat } from './combat-core.js';

export const createCombat = (world) => buildCombat(world, {
  ABILITIES, AURAS, CLASSES, ITEMS, MOBS, PIECES, TALENTS, heightAt, isWalkable, inSafeZone, colliderAt, boulderAt, armorReduction, mobDamageAt,
});
