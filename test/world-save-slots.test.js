import assert from 'node:assert/strict';
import test from 'node:test';

import { createCareerSave, nextSaveSlot, SLOT_LIMIT } from '../src/world/save.js';

const profile = { id: 'slot-test', name: 'Slot Test', careerId: 'artist', districtId: 'studio-row' };

test('new careers can be created in each of the three independent slots', () => {
  for (let index = 1; index <= SLOT_LIMIT; index += 1) {
    const created = createCareerSave({ profile: { ...profile, id: `slot-${index}` }, slot: `slot-${index}`, now: index });
    assert.equal(created.ok, true, created.message);
    assert.equal(created.save.slot, `slot-${index}`);
  }
});

test('invalid slot ids fail closed instead of overwriting slot one', () => {
  const created = createCareerSave({ profile, slot: 'slot-4' });
  assert.equal(created.ok, false);
  assert.match(created.message, /three available career slots/);
});

test('nextSaveSlot finds the first empty slot and returns null when full', () => {
  assert.equal(nextSaveSlot([]), 'slot-1');
  assert.equal(nextSaveSlot([{ slot: 'slot-1' }]), 'slot-2');
  assert.equal(nextSaveSlot([{ slot: 'slot-1' }, { slot: 'slot-2' }]), 'slot-3');
  assert.equal(nextSaveSlot([{ slot: 'slot-1' }, { slot: 'slot-2' }, { slot: 'slot-3' }]), null);
  assert.equal(nextSaveSlot([{ slot: 'slot-3' }]), 'slot-1');
});
