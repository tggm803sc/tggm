import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { infillOverlapsRoad } from '../src/world/geo/chester-downtown-infill.js';
import { buildChesterHeritageVenues, CHESTER_DREAMLAND, CHESTER_WALLY_PARK } from '../src/world/game/chester-heritage-venues.js';

const settings={mobile:true,detail:'low'};
const inside=(x,z,b)=>x>b.minX&&x<b.maxX&&z>b.minZ&&z<b.maxZ;
const overlap=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;

test('heritage venues are clear of real Chester building colliders and mapped traffic lanes',()=>{
  const city=buildNeighbourhood({settings});
  const feature=buildChesterHeritageVenues({settings});
  const solids=city.colliders.filter(c=>!/^chester-(mural|wally|dreamland)-/.test(c.tag??''));
  const roads=city.map.roads.filter(r=>r.from&&r.to&&!r.via);
  assert.ok(feature.colliders.length>15);
  for(const c of feature.colliders){
    assert.ok(!solids.some(other=>overlap(c,other)),c.tag+' overlaps a building');
    assert.ok(!roads.some(road=>infillOverlapsRoad(c,road)),c.tag+' blocks a road');
  }
  assert.notEqual(feature.root.getObjectByName('chester-mural-cola').material,
    feature.root.getObjectByName('chester-mural-cotton').material);
  assert.ok(feature.root.getObjectByName('chester-wally-granite-fountain'));
  assert.ok(feature.colliders.some(c=>c.tag==='chester-wally-fountain-basin'&&inside(CHESTER_WALLY_PARK.x,CHESTER_WALLY_PARK.z,c)));
});

test('Dreamland has a walkable, roofless aisle from the public entrance to the stage',()=>{
  const v=buildChesterHeritageVenues({settings});
  const {x,z,stage}=CHESTER_DREAMLAND;
  assert.ok(v.grounds.some(g=>inside(stage.x,stage.z,g)&&g.tag==='chester-dreamland-stage'));
  for(let p=z;p>=stage.z;p-=.15)for(const offset of [-.84,0,.84]){
    assert.ok(!v.colliders.some(c=>inside(x+offset,p,c)),'closed aisle at '+p);
    assert.ok(v.grounds.some(g=>inside(x+offset,p,g)),'missing aisle floor at '+p);
  }
});
