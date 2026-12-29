/**
 * The yard is dressed, and the dressing does not block the verified routes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { HOME_SHED } from '../src/world/game/home-grounds.js';
import { moveCapsule } from '../src/world/game/foot-physics.js';

test('the backyard has a shed, a garden bed and a clear patio route', () => {
  const h = buildFamilyHome({ settings: { dynamicLights: 0 } });
  const tags = h.colliders.map((entry) => entry.tag);
  assert.ok(tags.includes('yard-shed'), 'the shed is solid');
  assert.ok(tags.includes('garden-bed'), 'the garden bed is solid');

  const toPatio = moveCapsule({ x: 0, y: 0.02, z: -8.2 }, 0.6, -1.4, h.colliders);
  assert.equal(toPatio.blocked, false, 'the back step leads onto the patio');
  assert.ok(toPatio.z < -9.4, `the walker reaches the patio (${toPatio.z})`);

  // The sister bedroom extends the rear hall. Keep the west-facing shed
  // reachable via the clear north yard, around the annex and tree.
  let player = { x: toPatio.x, y: 0.02, z: toPatio.z };
  for (const [x, z] of [[0, -11.7], [-7.6, -11.7], [-7.6, -8.63], [-7.12, -8.63]]) {
    const step = moveCapsule(player, x - player.x, z - player.z, h.colliders);
    assert.equal(step.blocked, false, `clear patio to shed door at ${x},${z}`);
    player = { ...player, x: step.x, z: step.z };
  }
  const ensuite = h.rooms.find(room => room.id === 'parents-ensuite');
  assert.ok(HOME_SHED.maxX < ensuite.minX, 'the shed and ensuite never overlap');

  const intoShed = moveCapsule({ x: (HOME_SHED.minX + HOME_SHED.maxX) / 2, y: 0.02, z: HOME_SHED.maxZ + 1.2 }, 0, -2.2, h.colliders);
  assert.equal(intoShed.blocked, true, 'the shed wall stops the player');

  const bed = h.colliders.find((entry) => entry.tag === 'garden-bed');
  assert.ok(bed.maxX < -8, 'the bed stays against the fence');
  assert.ok(bed.minZ < -8.3 && bed.maxZ < -8.2);
});

test('the yard dressing keeps the mobile mesh budget', () => {
  const { batching } = buildFamilyHome({ settings: { dynamicLights: 0 } });
  assert.ok(batching.after <= 185, `keep mobile static scene below 185 meshes (${batching.after})`);
  assert.ok(batching.merged > 0);
});

test('rear extension keeps a generous within-lot route and no overlapping lawn under sister floor', async () => {
  const { FAMILY_BACKYARD_REAR_Z, FAMILY_BACKYARD_FENCE_INNER_Z,
    FAMILY_BACKYARD_LAWN, FAMILY_SISTER_ROOM, CHESTER_HOUSE_SETBACK } =
      await import('../src/world/life/chester-property-layout.js');
  const { HOUSES, chesterResidentialLot } = await import('../src/world/life/neighborhood.js');
  const house = buildFamilyHome({settings:{mobile:true,detail:'low',dynamicLights:0},includeThresholdView:false});
  const backWall = FAMILY_SISTER_ROOM.minZ-.15;
  assert.ok(backWall-FAMILY_BACKYARD_FENCE_INNER_Z>=1.70, 'real rear access clearance before the capsule');
  const lot = chesterResidentialLot(HOUSES.find(h=>h.player)).lot;
  assert.ok(FAMILY_BACKYARD_REAR_Z-.075-CHESTER_HOUSE_SETBACK>=lot.minZ+1,'rear fence remains inside existing lot');
  for (const [minX,maxX,minZ,maxZ] of FAMILY_BACKYARD_LAWN)
    assert.ok(maxX<=FAMILY_SISTER_ROOM.minX || minX>=FAMILY_SISTER_ROOM.maxX ||
      maxZ<=FAMILY_SISTER_ROOM.minZ || minZ>=FAMILY_SISTER_ROOM.maxZ,'lawn must not overlap interior');
  for(const z of [-11.86,-12.13,-12.39]){
    let p={x:0,y:.02,z:-9.6};
    // Entire capsule can choose multiple lines, instead of one 7cm narrow track.
    for(const [x,toZ] of [[0,z],[-7.6,z],[-7.6,-8.63],[-7.12,-8.63]]){
      const next=moveCapsule(p,x-p.x,toZ-p.z,house.colliders);
      assert.ok(Math.hypot(next.x-x,next.z-toZ)<.05,`normal capsule route to shed approach ${x},${toZ} blocked at ${next.x},${next.z}`);
      p={...p,x:next.x,z:next.z};
    }
  }
  assert.ok(house.batching.after<=185);
  assert.deepEqual(house.grounds.filter(g=>g.tag==='backyard-lawn').map(g=>[g.minX,g.maxX,g.minZ,g.maxZ]),FAMILY_BACKYARD_LAWN);
});
