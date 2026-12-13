import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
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
