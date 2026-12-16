import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { moveCapsule } from '../src/world/game/foot-physics.js';
import { mailbox2BStatus, collectKeys, signLease } from '../src/world/life/apartments.js';
import { createCareerSave } from '../src/world/save.js';

const fresh = () => createCareerSave({
  profile: { id: 'qa-mail', name: 'QA', cash: 2000, careerId: 'producer' },
  now: 1,
}).save;

test('2B mailbox reads the exact lease and real key flag without modifying the save', () => {
  const guest = fresh();
  const keyless = signLease(guest, { unitId: '2b', firstKey: true, at: 2 }).save;
  assert.equal(keyless.world.life.apartment.lease.unitId, '2b');
  assert.equal(keyless.world.life.apartment.keys, false);
  const tenant = collectKeys(keyless, 3).save;
  const otherUnit = collectKeys(signLease(guest, { unitId: '1a', at: 2 }).save, 3).save;
  const malformed = { world: { life: { apartment: { lease: { unitId: '2b' }, keys: 'true' } } } };
  for (const [save, message] of [
    [guest, 'Mailbox 2B · Reserved for the 2B leaseholder.'],
    [keyless, 'Mailbox 2B · Collect your keys at the leasing office.'],
    [tenant, 'Mailbox 2B · You have the mailbox key.'],
    [JSON.parse(JSON.stringify(tenant)), 'Mailbox 2B · You have the mailbox key.'],
    [otherUnit, 'Mailbox 2B · Reserved for the 2B leaseholder.'],
    [malformed, 'Mailbox 2B · Collect your keys at the leasing office.'],
  ]) {
    const before = JSON.stringify(save);
    assert.equal(mailbox2BStatus(save), message);
    assert.equal(mailbox2BStatus(save), message);
    assert.equal(JSON.stringify(save), before);
  }
});

test('the marked mailbox is reachable from the normal lobby spawn and ground-floor only', () => {
  const scene = buildApartments({ settings: { dynamicLights: 0 } });
  const marker = scene.root.getObjectByName('apartment-public-mailbox-2b-label');
  const anchor = scene.homeAnchors.find(({ id }) => id === 'mailbox-2b');
  assert.ok(marker);
  const { x, z } = scene.spawn;
  assert.ok(Math.hypot(x - anchor.x, z - anchor.z) > anchor.radius);
  assert.equal(anchor.maxY, 0.5);
  const reached = moveCapsule({ x, y: 0, z }, anchor.x - x, anchor.z - z, scene.colliders);
  assert.ok(!reached.blocked && Math.hypot(reached.x - anchor.x, reached.z - anchor.z) < 0.02);
});
