import assert from 'node:assert/strict';

export function verifyGarage(stage, before, after, starter) {
  const street = stage === 'street';
  for (const row of [before, after]) {
    assert.deepEqual(row.identity, starter);
    assert.ok(starter.id && starter.plate && starter.slot);
    assert.equal(row.owned, 1);
    assert.equal(row.live, starter.id);
    assert.equal(row.vehicle.id, starter.id);
    assert.equal(row.sceneId, street ? 'scene-neighborhood' : 'scene-family-home');
    assert.equal(row.mode, street ? 'vehicle' : 'foot');
    assert.equal(row.seatId, street ? 'driver' : null);
    assert.equal(row.pending, !street);
    for (const id of ['pack', 'gear']) assert.ok(row.done.includes(id), id);
    assert.equal(row.done.includes('load'), stage !== 'before-load');
    assert.equal(row.done.includes('leave'), street);
    assert.ok(Math.abs(row.speed) < 0.25);
  }
  assert.deepEqual(after.done, before.done);
  const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
  assert.ok(distance(before.vehicle,after.vehicle) <= 0.12, 'car moved');
  // enterVehicle synchronizes the driver to the car. The last on-foot
  // coordinates can still describe the driveway while the sedan moves.
  assert.ok(distance(street ? after.vehicle : before.player,after.player) <= 0.35,
    street ? 'driver detached from restored car' : 'player moved');
  const angle = before.vehicle.heading-after.vehicle.heading;
  assert.ok(Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle))) <= 0.1, 'car turned');
}
