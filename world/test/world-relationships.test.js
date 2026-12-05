import test from 'node:test';
import assert from 'node:assert/strict';

import {
  arrivalMemory,
  hostGreeting,
  readRelationships,
  recordBookingMissed,
  recordBookingPlayed,
  relationshipFor,
  relationshipRecord,
} from '../src/world/relationships.js';
import { ensurePhone, sendMessage } from '../src/world/phone.js';
import { createCareerSave } from '../src/world/save.js';

function base() {
  return createCareerSave({ profile: { id: 'relationship-test', name: 'Ade Goode' } }).save;
}

test('a new save knows nobody and the hosts start as new names', () => {
  const save = base();
  assert.deepEqual(readRelationships(save), {});
  assert.equal(relationshipFor(save, 'nia-bellamy').standing, 'New name');
  assert.equal(relationshipFor(save, 'nia-bellamy').shows, 0);
  assert.equal(arrivalMemory(relationshipFor(save, 'nia-bellamy')), null);
});

test('played nights build standing and a missed night costs some of it', () => {
  let save = base();
  save = recordBookingPlayed(save, { npcId: 'nia-bellamy', venueId: 'neon-room', night: 3, at: 1000 });
  assert.equal(relationshipFor(save, 'nia-bellamy').standing, 'Known');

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

test('two reports of the same night count as one show', () => {
  let save = base();
  save = recordBookingPlayed(save, { npcId: 'rome-castellanos', venueId: 'the-vault', night: 3, at: 1000 });
  save = recordBookingPlayed(save, { npcId: 'rome-castellanos', venueId: 'the-vault', night: 3, at: 2000 });
  assert.equal(relationshipFor(save, 'rome-castellanos').shows, 1, 'the room worked and the job settled are one night');

  save = recordBookingPlayed(save, { npcId: 'rome-castellanos', venueId: 'the-vault', night: 4, at: 3000 });
  assert.equal(relationshipFor(save, 'rome-castellanos').shows, 2);
  assert.equal(relationshipFor(save, 'rome-castellanos').standing, 'Trusted');
});

test('an unanswered offer that expired is not reported as a pass', () => {
  const save = {
    ...base(),
    world: {
      ...base().world,
      bookings: {
        day: 2,
        offers: [
          {
            id: 'the-vault-1-0',
            npcId: 'rome-castellanos',
            venueId: 'the-vault',
            venueName: 'The Vault',
            title: 'Vault industry showcase',
            status: 'declined',
            day: 1,
            closedAt: 1000,
          },
          {
            id: 'the-vault-2-1',
            npcId: 'rome-castellanos',
            venueId: 'the-vault',
            venueName: 'The Vault',
            title: 'Vault late set',
            status: 'expired',
            day: 2,
            closedAt: 2000,
          },
        ],
        history: [],
      },
    },
  };
  const record = relationshipRecord(save, 'rome-castellanos');
  assert.equal(record.counts.passed, 1, 'only the offer the player turned down counts');
  assert.equal(record.events.filter((event) => event.kind === 'passed').length, 1);
  assert.equal(record.events.some((event) => event.title === 'Vault late set'), false);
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

test('a host standing carries a score, a level and the next unlock', () => {
  let save = base();
  const fresh = relationshipFor(save, 'maya-osei');
  assert.equal(fresh.score, 0);
  assert.equal(fresh.standing, 'New name');
  assert.equal(fresh.next.label, 'Known');
  assert.equal(fresh.next.remaining, 1);

  save = recordBookingPlayed(save, { npcId: 'maya-osei', venueId: 'studio-808', night: 2, at: 1000 });
  save = recordBookingPlayed(save, { npcId: 'maya-osei', venueId: 'studio-808', night: 3, at: 2000 });
  const trusted = relationshipFor(save, 'maya-osei');
  assert.equal(trusted.score, 2);
  assert.equal(trusted.standing, 'Trusted');
  assert.equal(trusted.next.label, 'Family');
  assert.equal(trusted.next.remaining, 2);
  assert.equal(trusted.percent, 0);

  save = recordBookingMissed(save, { npcId: 'maya-osei', venueId: 'studio-808', night: 4, at: 3000 });
  const dented = relationshipFor(save, 'maya-osei');
  assert.equal(dented.score, 1, 'a miss costs a night of trust');
  assert.equal(dented.standing, 'Known');
});

test('the contact record counts played work, misses and conversations already in the save', () => {
  let save = base();
  save = ensurePhone(save, 1000);
  save = sendMessage(save, 'nia-bellamy', 'Four tracks, no filler.', 2000).save;
  save = recordBookingPlayed(save, { npcId: 'nia-bellamy', venueId: 'neon-room', night: 2, at: 3000 });
  save = {
    ...save,
    world: {
      ...save.world,
      opportunities: {
        day: 3,
        offers: [],
        history: [
          {
            id: 'opp-2-neon-late-set',
            hostId: 'nia-bellamy',
            venueId: 'neon-room',
            venueName: 'Neon Room',
            title: 'Late set at the Neon Room',
            status: 'completed',
            pay: 260,
            night: 2,
            at: 3000,
          },
          {
            id: 'opp-3-neon-booth-close',
            hostId: 'nia-bellamy',
            venueId: 'neon-room',
            venueName: 'Neon Room',
            title: 'Close the booth',
            status: 'missed',
            night: 3,
            at: 4000,
          },
        ],
      },
      bookings: {
        day: 3,
        offers: [],
        history: [
          {
            id: 'neon-room-3-1',
            npcId: 'nia-bellamy',
            venueId: 'neon-room',
            venueName: 'Neon Room',
            title: 'Neon Room late set',
            status: 'completed',
            day: 3,
            closedAt: 5000,
            report: { changes: [{ label: 'Cash', value: '$340' }] },
          },
        ],
      },
    },
  };

  const record = relationshipRecord(save, 'nia-bellamy');
  assert.equal(record.counts.played, 2, 'opportunity and booking nights both count');
  assert.equal(record.counts.missed, 1);
  assert.equal(record.counts.conversations, 1);
  assert.equal(record.events[0].kind, 'played', 'newest event first');
  assert.ok(record.events.some((event) => event.kind === 'missed' && event.title === 'Close the booth'));
  assert.ok(record.events.some((event) => event.kind === 'talked'));
  assert.equal(record.greeting.hostId, 'nia-bellamy');
  assert.ok(record.greeting.line.length > 10);
});

test('the greeting follows the standing and says the hard thing after a missed night', () => {
  let save = base();
  const fresh = hostGreeting(save, { venueId: 'studio-808' });
  assert.equal(fresh.hostId, 'maya-osei', 'the host is found from the room');
  assert.equal(fresh.key, 'newName');
  assert.equal(fresh.recognised, false);

  save = recordBookingPlayed(save, { npcId: 'maya-osei', venueId: 'studio-808', night: 2, at: 1000 });
  assert.equal(hostGreeting(save, { hostId: 'maya-osei' }).key, 'known');

  save = recordBookingPlayed(save, { npcId: 'maya-osei', venueId: 'studio-808', night: 3, at: 2000 });
  assert.equal(hostGreeting(save, { hostId: 'maya-osei' }).standing, 'Trusted');
  assert.equal(hostGreeting(save, { hostId: 'maya-osei' }).key, 'trusted');

  save = recordBookingMissed(save, { npcId: 'maya-osei', venueId: 'studio-808', night: 4, at: 3000 });
  save = recordBookingMissed(save, { npcId: 'maya-osei', venueId: 'studio-808', night: 5, at: 4000 });
  save = recordBookingMissed(save, { npcId: 'maya-osei', venueId: 'studio-808', night: 6, at: 5000 });
  const cold = hostGreeting(save, { hostId: 'maya-osei' });
  assert.equal(cold.key, 'cold', 'more misses than shows is a cold room');
  assert.match(cold.line, /beat pack never landed/i);
  assert.equal(hostGreeting(save, { venueId: 'the-crown' }).hostId, 'ivy-sloane');
  assert.equal(hostGreeting(save, { venueId: 'not-a-venue' }), null);
});
