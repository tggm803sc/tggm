import test from 'node:test';
import assert from 'node:assert/strict';

import {
  arrivalMemory,
  readRelationships,
  recordBookingMissed,
  recordBookingPlayed,
  relationshipFor,
  relationshipLine,
} from '../src/world/relationships.js';
import { createCareerSave } from '../src/world/save.js';

function base() {
  return createCareerSave({ profile: { id: 'relationship-test', name: 'Ade Goode' } }).save;
}

test('a new save knows nobody and the hosts start as new names', () => {
  const save = base();
  assert.deepEqual(readRelationships(save), {});
  assert.equal(relationshipFor(save, 'nia-bellamy').standing, 'New name');
  assert.equal(relationshipFor(save, 'nia-bellamy').shows, 0);
  assert.equal(relationshipLine(relationshipFor(save, 'nia-bellamy')), 'Nia Bellamy · first offer');
  assert.equal(arrivalMemory(relationshipFor(save, 'nia-bellamy')), null);
});

test('played nights build standing and a missed night costs some of it', () => {
  let save = base();
  save = recordBookingPlayed(save, { npcId: 'nia-bellamy', venueId: 'neon-room', night: 3, at: 1000 });
  assert.equal(relationshipFor(save, 'nia-bellamy').standing, 'Known');
  assert.match(relationshipLine(relationshipFor(save, 'nia-bellamy')), /Known · 1 night/);

  save = recordBookingPlayed(save, { npcId: 'nia-bellamy', venueId: 'neon-room', night: 4, at: 2000 });
  const trusted = relationshipFor(save, 'nia-bellamy');
  assert.equal(trusted.standing, 'Trusted');
  assert.equal(trusted.lastNight, 4);
  assert.match(arrivalMemory(trusted), /why it is yours again/i);

  save = recordBookingMissed(save, { npcId: 'nia-bellamy', venueId: 'neon-room', night: 5, at: 3000 });
  const dented = relationshipFor(save, 'nia-bellamy');
  assert.equal(dented.standing, 'Known');
  assert.equal(dented.misses, 1);
  assert.equal(dented.lastNight, 5);
  assert.equal(relationshipFor(save, 'rome-castellanos').standing, 'New name', 'one host does not stand in for another');
});

test('the relationship survives a save round trip', () => {
  let save = base();
  save = recordBookingPlayed(save, { npcId: 'rome-castellanos', venueId: 'the-vault', night: 7, at: 5000 });
  const restored = JSON.parse(JSON.stringify(save));
  const rel = relationshipFor(restored, 'rome-castellanos');
  assert.equal(rel.shows, 1);
  assert.equal(rel.lastVenueId, 'the-vault');
  assert.equal(rel.standing, 'Known');
});
