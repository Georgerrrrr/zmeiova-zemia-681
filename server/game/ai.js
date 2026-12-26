// Поведение на мобовете с истинските данни и свят. Логиката е в ai-core.js и ai-spawn.js.
import { ABILITIES, AURAS, CLASSES, MOBS, PIECES } from '../../shared/data/index.js';
import { heightAt, isWalkable, inSafeZone, regionAt, slopeAt, roadDist, boulderAt, POIS } from '../../shared/world.js';
import { mobDamageAt, mobHpAt } from '../../shared/formulas.js';
import { buildAI } from './ai-core.js';

export const createAI = (world, combat) => buildAI(world, combat, {
  ABILITIES, AURAS, CLASSES, MOBS, PIECES, POIS, heightAt, isWalkable, inSafeZone, regionAt, slopeAt, roadDist, boulderAt, mobDamageAt, mobHpAt,
});
