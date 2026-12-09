import test from 'node:test';
import assert from 'node:assert/strict';
import { returnToChester, readTravel } from '../src/world/life/travel.js';
import { readEntry } from '../src/world/entry.js';
import { signLease, collectKeys, readApartment } from '../src/world/life/apartments.js';

function newLifeSave() {
  return {
    profile: { cash: 1200, name: 'Player' },
    world: {
      day: 4,
      entry: {
        mode: 'new-life',
        stage: 'first-apartment',
        origin: { hometown: 'Chester', destination: 'Charlotte' },
        vehicleId: 'family-sedan',
        missionId: null,
        suspendedMission: null,
        movingDay: { done: ['leave'], startedAt: 1 },
        startedAt: 1,
      },
      garage: {
        vehicles: [{ id: 'family-sedan', name: 'Meridian Horizon', fuel: 78 }],
        activeVehicleId: 'family-sedan',
      },
    },
  };
}

test('the drive home puts the player back in Chester', () => {
  const result = returnToChester(newLifeSave());
  assert.equal(result.ok, true);
  assert.equal(readEntry(result.save).stage, 'chester');
  assert.equal(readTravel(result.save).visits.includes('chester'), true);
});

test('the drive home does not take the apartment away', () => {
  const leased = signLease(newLifeSave(), { unitId: '2b', firstKey: true, day: 4 });
  assert.equal(leased.ok, true);
  const keys = collectKeys(leased.save);
  assert.equal(keys.ok, true);
  const visit = returnToChester(keys.save);
  const apartment = readApartment(visit.save);
  assert.equal(readEntry(visit.save).stage, 'chester');
  assert.equal(apartment.lease.number, '2B');
  assert.equal(apartment.keys, true);
  assert.equal(visit.line.includes('2B'), true);
});
