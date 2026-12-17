import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { CHESTER_HOUSE_SETBACK as dz } from '../src/world/life/chester-property-layout.js';
import { chesterFinish } from '../src/world/game/chester-residential-materials.js';

const options={settings:{mobile:true,detail:'low',dynamicLights:0}};
const home=buildFamilyHome(options);
const street=buildNeighbourhood(options);
const top=object=>new Box3().setFromObject(object).max.y;

test('opening and neighborhood reuse the same authored 3D street composition and scale',()=>{
  home.root.updateMatrixWorld(true);street.root.updateMatrixWorld(true);
  for(const name of [
    'chester-residential-siding','chester-residential-shingles','chester-residential-brick',
    'chester-residential-panes','chester-lot-canopies','chester-utility-lines','chester-porch-planters-and-mulch',
  ]){
    const pre=home.root.getObjectByName(name);
    const post=street.root.getObjectByName(name);
    assert.ok(pre?.isMesh && post?.isMesh,name);
    const bounds=new Box3().setFromObject(pre).translate({x:0,y:0,z:-dz});
    const after=new Box3().setFromObject(post);
    for(const k of ['min','max'])assert.ok(bounds[k].distanceTo(after[k])<1e-5,name+' shifts on leaving');
  }
  const entry=home.root.getObjectByName('stackhouse-residential-roof');
  const town=street.root.getObjectByName('stackhouse-residential-roof');
  assert.ok(top(entry)>5.2 && top(town)>5.2,'the family home gets a true pitched roof in both scenes');
  assert.equal(home.doorExit.spawn.z,10.8-dz);
  assert.deepEqual(street.colliders.filter(c=>c.tag==='house').length,7);
});

test('exterior materials keep independent tileable color variation without network or canvases',()=>{
  for(const name of ['grass','concrete','clapboard','brick','shingles','aggregate']){
    const a=chesterFinish(name);
    assert.equal(a,chesterFinish(name),'material reused across both scenes');
    assert.equal(a.image.width,128);
    assert.ok(new Set(a.image.data.filter((_,index)=>index%4===0)).size>22,name);
  }
  assert.equal(street.root.getObjectByName('chester-continuous-ground').material.map.name,'chester-finish-grass');
});
