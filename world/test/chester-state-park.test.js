import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHESTER_STATE_PARK_SPAWN,
  CHESTER_STATE_PARK_TRAIL_METERS,
  CHESTER_STATE_PARK_TARGETS,
  buildChesterStatePark,
  sampleChesterParkTrail,
} from '../src/world/game/chester-state-park.js';
import { blockedByCapsule, buildSurfaceIndex, groundAt } from '../src/world/game/foot-physics.js';

test('simulated Chester State Park has a continuous, returnable, obstruction-free pine loop', () => {
  const {grounds,colliders,trail,trailLength}=buildChesterStatePark({settings:{quality:'high'}});
  const index=buildSurfaceIndex(grounds);
  assert.deepEqual(trail[0],trail.at(-1));
  assert.ok(trailLength>1000 && trailLength<1300);
  for(let m=0;m<trailLength;m+=.7){
    const {x,z}=sampleChesterParkTrail(m);
    assert.ok(groundAt(index,x,z),`missing ground at ${m} m: ${x},${z}`);
    assert.equal(blockedByCapsule(colliders,x,z,0),null,`blocked at ${m} m: ${x},${z}`);
  }
  const wrapped=sampleChesterParkTrail(25+CHESTER_STATE_PARK_TRAIL_METERS);
  assert.deepEqual(wrapped,sampleChesterParkTrail(25));
  assert.deepEqual(CHESTER_STATE_PARK_TARGETS,{fiveK:5000,marathon:42195});
});

test('the park dock is step-free from the spawn and the lake is not supported as ground', () => {
  const {grounds,colliders,root}=buildChesterStatePark();
  const index=buildSurfaceIndex(grounds);
  for(let z=CHESTER_STATE_PARK_SPAWN.z;z>=-49;z-=.25){
    const ground=groundAt(index,0,z);
    assert.ok(ground,`dock approach missing ground at ${z}`);
    assert.ok(ground.top<.2,`dock approach step at ${z}`);
    assert.equal(blockedByCapsule(colliders,0,z,ground.top),null);
  }
  assert.ok(blockedByCapsule(colliders,0,-51,.082),'dock end is fenced');
  assert.ok(blockedByCapsule(colliders,20,-24,0),'open shore is fenced');
  assert.equal(groundAt(index,30,-55),null,'lake is not walkable');
  assert.ok(root.getObjectByName('park-lake-water'));
  assert.ok(root.getObjectByName('park-shelter-roof'));
});

test('Mobile Low batches forest and dock dressing and keeps wayfinding', () => {
  const low=buildChesterStatePark({settings:{quality:'low'}});
  const high=buildChesterStatePark({settings:{quality:'high'}});
  assert.equal(low.stats.pines,96);
  assert.equal(high.stats.pines,205);
  assert.equal(low.stats.signs,high.stats.signs);
  assert.ok(low.root.getObjectByName('park-pine-trunks').isInstancedMesh);
  assert.equal(low.root.getObjectByName('park-pine-needles').count,192);
  assert.ok(low.root.getObjectByName('park-dock-plank-joints').isInstancedMesh);
  assert.ok(low.root.children.length < 115,'Mobile Low park stays under 115 scene objects');
});

test('budgeted 3D joggers progress on the path continuously without blocking the player', () => {
  const low=buildChesterStatePark({settings:{quality:'low'}});
  const high=buildChesterStatePark({settings:{quality:'high'}});
  const jogger=low.root.getObjectByName('park-jogger-1');
  const initial=jogger.position.clone();
  low.update(.1,{player:low.spawn});
  assert.ok(jogger.position.distanceTo(initial)>.17);
  assert.deepEqual([low.stats.joggers,high.stats.joggers],[1,2]);
  assert.equal(low.colliders.some(({tag})=>tag.includes('jogger')),false);
  low.update(0,{player:jogger.position});
  assert.equal(jogger.visible,false);
  low.update(0,{player:low.spawn});
  assert.equal(jogger.visible,true);
});
