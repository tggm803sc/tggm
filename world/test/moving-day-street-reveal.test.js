import test from 'node:test';
import assert from 'node:assert/strict';
import { MOVING_DAY_STREET_REVEAL as Reveal, movingDayStreetRevealWeight as weight } from '../src/world/game/cinematic-sequences.js';
import { vehicleCameraPose, resolveVehicleCamera } from '../src/world/game/vehicle-camera.js';

test('the in-control opening frame holds briefly and eases to normal; reduced motion stays off',()=>{
  assert.equal(weight(0),1);
  assert.equal(weight(Reveal.hold),1);
  assert.ok(weight(1)>weight(2));
  assert.equal(weight(Reveal.duration),0);
  for(const x of [-1,NaN,Infinity,undefined]) assert.equal(weight(x),0);
  assert.equal(weight(0,true),0);
});

test('only chase receives modest framing; other views and zero-weight chase are unchanged',()=>{
  const van={x:12.2,z:11.85,heading:.32};
  const ordinary=vehicleCameraPose({van});
  const reveal=vehicleCameraPose({van,streetReveal:1});
  assert.equal(reveal.position.x,ordinary.position.x);
  assert.equal(reveal.position.z,ordinary.position.z);
  assert.ok(Math.abs(reveal.position.y - ordinary.position.y - Reveal.boomLift)<.00001);
  assert.ok(Math.abs(reveal.fov - ordinary.fov - Reveal.lensDegrees)<.00001);
  assert.deepEqual(vehicleCameraPose({van,streetReveal:0}),ordinary);
  assert.deepEqual(vehicleCameraPose({van,streetReveal:1,reducedMotion:true}),
    vehicleCameraPose({van,reducedMotion:true}));
  for(const mode of ['chase-close','hood','cockpit','rear']) {
    assert.deepEqual(vehicleCameraPose({van,mode,streetReveal:1}),vehicleCameraPose({van,mode}));
  }
});

test('live framing still uses the shared geometry-collision solver',()=>{
  const van={x:0,z:0,heading:0};
  const wall={minX:-4,maxX:4,minZ:-3,maxZ:-2,maxY:9};
  const camera=resolveVehicleCamera({van,streetReveal:1},[wall]);
  assert.ok(camera.collided);
  assert.ok(camera.position.z>wall.maxZ,'the lifted chase stays in front of the blocking wall');
});
