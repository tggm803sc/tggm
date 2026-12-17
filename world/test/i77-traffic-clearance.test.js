import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';
import { corridorTrafficYield } from '../src/world/game/corridor-traffic-clearance.js';

const settings={mobile:true,detail:'low',dynamicLights:0};

for (const direction of [1,-1]) {
  test(`a following ${direction>0?'northbound':'southbound'} car cannot drive through the player on a slow frame`, () => {
    const corridor=buildCorridor({settings});
    const car=corridor.traffic.find(row=>row.direction===direction);
    const player={x:car.x,z:car.z+direction*7};
    for (let frame=0;frame<15;frame++) {
      corridor.update(0.08,{vehicle:player});
      const sameLane=Math.abs(car.x-player.x)<car.halfWidth+1.2;
      const gap=(player.z-car.z)*direction;
      if (sameLane) assert.ok(gap>=car.halfLength+2.4+0.65-1e-8,
        `bumper gap ${gap}, lane ${car.x}, direction ${direction}`);
      assert.equal(car.collider.minZ,car.z-car.halfLength);
      assert.equal(car.collider.maxZ,car.z+car.halfLength);
      assert.equal(car.collider.minX,car.x-car.halfWidth);
    }
  });
}

test('a fast southbound driver stops rather than borrowing a blocked passing lane', () => {
  const lanes=[21.4,25.4,29.4];
  const car={x:25.4,z:520,direction:-1,halfWidth:1.05,halfLength:2.25,baseSpeed:23};
  const player={x:25.4,z:515};
  const west={x:21.4,z:519,halfWidth:1.05}, east={x:29.4,z:524,halfWidth:1.3};
  assert.deepEqual(corridorTrafficYield(car,player,lanes,[car,west,east]),{speed:0,lane:null});
  assert.deepEqual(corridorTrafficYield(car,player,lanes,[car,east]),{speed:0,lane:21.4});
});

function stagedWrap(direction, z) {
  const corridor = buildCorridor({settings});
  const actor = corridor.traffic.find(row => row.direction === direction);
  actor.z = z;
  actor.mesh.position.z = z;
  actor.collider.minZ = z - actor.halfLength;
  actor.collider.maxZ = z + actor.halfLength;
  return { corridor, actor };
}

test('Chester northbound wrap waits while the Exit 78 return car occupies the landing, then resumes', () => {
  // #833 artifact 16996888984, actor 0 and Jordan at the reported return seam.
  const observed = { x:0.97, z:39.601327672729504, heading:3.16, speed:3.81 };
  const shape = { radius:0.921, halfLength:1.52 };
  const farZ = 918.5734000000059;
  const { corridor, actor } = stagedWrap(1, farZ);
  assert.equal(actor.x, 2.6);
  corridor.update(0.08, { vehicle: observed });
  assert.equal(actor.z, farZ, 'do not move its collision/mesh into the player');
  assert.equal(actor.speed, 0);
  for (let i=0; i<12; ++i) corridor.update(0.12, { vehicle: observed });
  assert.ok(actor.z >= farZ && actor.z <= 920, 'actor stays at the far end while occupied');
  assert.equal(actor.mesh.position.z, actor.z);
  assert.equal(actor.collider.minZ, actor.z - actor.halfLength);
  const clearance = resolveVehicleFootprint(observed, [actor.collider], shape);
  assert.deepEqual(clearance, { ...observed, impact:0 });
  const clear = { ...observed, z:32 };
  for (let i=0; i<12 && actor.z>900; ++i) corridor.update(0.08, { vehicle: clear });
  assert.equal(actor.z, 40, 'same actor returns on the original lane once the landing clears');
  assert.equal(actor.x, 2.6);
  assert.equal(actor.speed, actor.baseSpeed);
  assert.equal(actor.mesh.position.z, 40);
  assert.equal(actor.collider.minZ, 40 - actor.halfLength);
});

test('a free Chester landing wraps at its original speed without waiting, including a car in another lane', () => {
  for (const vehicle of [null, {x:6.6,z:40}, {x:2.6,z:33}]) {
    const {corridor, actor} = stagedWrap(1, 919.5);
    corridor.update(0.08,{vehicle});
    assert.equal(actor.z,40);
    assert.equal(actor.speed,actor.baseSpeed);
  }
});

test('southbound traffic still uses its original Charlotte wrap', () => {
  const {corridor, actor} = stagedWrap(-1, 30.5);
  corridor.update(0.08,{vehicle:{x:actor.x,z:910}});
  assert.equal(actor.z,910);
  assert.equal(actor.mesh.position.z,910);
  assert.equal(actor.collider.maxZ,910+actor.halfLength);
});

test('northbound outer lane recirculates onto I-77 beyond the Chester shared split', () => {
  const corridor = buildCorridor({settings});
  const actor = corridor.traffic.find(row => row.direction === 1 && row.x === 10.6);
  const returnCar = {x:8.52,z:78.84,heading:3.47,speed:0};
  actor.z = 919.5;
  corridor.update(0.08, {vehicle:returnCar});
  assert.equal(actor.z, 112);
  assert.equal(actor.x, 10.6);
  assert.equal(actor.speed, actor.baseSpeed);
  assert.equal(actor.mesh.position.z, actor.z);
  assert.equal(actor.collider.minZ, actor.z - actor.halfLength);
  for (let i=0; i<40; i++) corridor.update(0.08, {vehicle:returnCar});
  assert.ok(actor.z > 112, 'same actor continues north, without entering the split');
});

test('new outer-lane landing waits for an actual blocker and leaves inner-lane behavior unchanged', () => {
  const corridor = buildCorridor({settings});
  const actor = corridor.traffic.find(row => row.direction === 1 && row.x === 10.6);
  actor.z = 919.5;
  corridor.update(0.08, {vehicle:{x:10.6,z:112}});
  assert.equal(actor.z, 919.5);
  assert.equal(actor.speed, 0);
  for (let i=0; i<15 && actor.z>900; i++) corridor.update(0.08, {vehicle:{x:8.52,z:78.84}});
  assert.equal(actor.z, 112);
});
