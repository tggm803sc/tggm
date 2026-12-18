import test from 'node:test';
import assert from 'node:assert/strict';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { CHESTER_HOUSE_SETBACK } from '../src/world/life/chester-property-layout.js';
import { CHESTER_STATE_PARK_TRAIL, buildChesterStateParkTrail } from '../src/world/game/chester-state-park-trail.js';

const blocks=(boxes,x,z,r=.38)=>boxes.some(b=>x+r>b.minX&&x-r<b.maxX&&z+r>b.minZ&&z-r<b.maxZ&&
  (b.maxY??99)>.13&&(b.minY??0)<1.6);
test('lakeside visuals and blocked water are separate from the walkable trail',()=>{
  const park=buildChesterStateParkTrail();
  assert.equal(park.root.name,'chester-state-park-trail');
  assert.ok(park.root.children.some(item=>item.isMesh));
  assert.equal(park.trail.at(-1).id,'park-lookout');
  assert.ok(blocks(park.colliders,-164,69));
  for(const point of park.trail)assert.equal(blocks(park.colliders,point.x,point.z),false,point.id);
});

test('both connected Chester frames expose the same continuous path beside the lake',()=>{
  for(const streetFrame of [true,false]){
    const scene=buildConnectedChester({settings:{quality:'low',dynamicLights:0},streetFrame});
    const dz=streetFrame?0:CHESTER_HOUSE_SETBACK;
    assert.equal(scene.stateParkTrail.length,CHESTER_STATE_PARK_TRAIL.length);
    for(const [i,b] of scene.stateParkTrail.entries()){
      assert.equal(b.z,CHESTER_STATE_PARK_TRAIL[i].z+dz);
      if(!i)continue;
      const a=scene.stateParkTrail[i-1];
      for(let f=0;f<=1;f+=.05){
        const x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f;
        assert.equal(blocks(scene.colliders,x,z),false,`${b.id} at ${f}`);
        assert.ok(scene.grounds.some(rect=>x>=rect.minX&&x<=rect.maxX&&z>=rect.minZ&&z<=rect.maxZ),b.id);
      }
    }
    assert.ok(scene.map.zones.some(z=>z.label==='State Park · Lakeside Lookout'));
  }
});
