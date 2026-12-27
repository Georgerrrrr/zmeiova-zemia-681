// Местата по героя в прозорците: подредбата е пълна, всяко място има рисувана икона.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EQUIP_SLOTS } from '../shared/constants.js';
import { DOLL, SLOT_ICON } from '../client/js/ui/places.js';
import { hasIcon } from '../client/js/ui/icons.js';

test('подредбата около героя съдържа всяко място точно веднъж', () => {
  assert.deepEqual([...DOLL.left, ...DOLL.right, ...DOLL.bottom].sort(), [...EQUIP_SLOTS].sort());
  assert.equal(DOLL.left.length, DOLL.right.length);
});
test('всяко място и всеки вид има икона', () => {
  for (const k of [...EQUIP_SLOTS, 'ring', 'trinket']) assert.ok(hasIcon(SLOT_ICON[k]), k);
});
