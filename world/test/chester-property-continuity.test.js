import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { chesterVisibility } from '../src/world/game/chester-visibility.js';
import { CHESTER_HOUSE_SETBACK } from '../src/world/life/chester-property-layout.js';
import { CHESTER_BLOCK, TOWN_EXIT, STREETS } from '../src/world/life/neighborhood.js';

test('actual garage, house and complete apron surfaces match at the scene boundary',()=>{
  const opts={settings:{mobile:true,detail:'low',dynamicLights:0}};
  const town=buildNeighbourhood(opts);
  const home=buildFamilyHome(opts);
  for(const id of ['family-frontage-batched','stackhouse-residential-roof',
    'family-garage-exterior-cladding','family-garage-exterior-shingle',
    'family-garage-exterior-wood','chester-garage-driveway-mouth']){
    const a=home.root.getObjectByName(id), b=town.root.getObjectByName(id);
    assert.ok(a && b && a.visible && b.visible,id);
    home.root.updateMatrixWorld(true);
    town.root.updateMatrixWorld(true);
    const original=new Box3().setFromObject(a).translate({x:0,y:0,z:-CHESTER_HOUSE_SETBACK});
    const next=new Box3().setFromObject(b);
    for(const k of ['min','max'])assert.ok(original[k].distanceTo(next[k])<1e-5,id+' changed position at garage crossing');
  }
  const mouth=new Box3().setFromObject(town.root.getObjectByName('chester-garage-driveway-mouth'));
  assert.ok(mouth.max.z<=STREETS[0].from.z-STREETS[0].width/2+.006,'the concrete mouth must stop before the lane');
  const apron=new Box3().setFromObject(town.root.getObjectByName('family-garage-apron'));
  assert.ok(apron.max.z>mouth.min.z && apron.min.z<5.601-CHESTER_HOUSE_SETBACK,'driveway remains contiguous to the actual sill');
  assert.ok(home.root.getObjectByName('family-garage-apron'),'shared apron anchor survives static batching');
  const lane = new Box3().setFromObject(town.root.getObjectByName('chester-pavement-main'));
  const face = new Box3().setFromObject(town.root.getObjectByName('chester-stackhouse-exterior').children.find(node=>node.isMesh));
  assert.ok(lane.min.z-face.max.z>14 && lane.min.z-face.max.z<18,'house façade has a real yard setback');
  assert.ok(!town.root.getObjectByName('garage-perforated-pegboard'),'do not duplicate the whole interactive interior');
});

test('adaptive budget and weather cannot clip Chester behind the player',()=>{
  const old={near:19,far:51,clip:147.5};
  const reach=Math.hypot(TOWN_EXIT.to.x,CHESTER_BLOCK.south);
  const visible=chesterVisibility('scene-neighborhood',old);
  assert.ok(visible.clip>reach+30 && visible.far>reach+30);
  assert.ok(visible.near>reach*.60,'far-end view has recognisable roofs, not solid fog');
  assert.deepEqual(chesterVisibility('scene-corridor',old),old,'other places keep their own visibility budget');
  assert.deepEqual(chesterVisibility('scene-family-home',old),old,'indoor shot and near clip do not change');
});

test('concrete render and ground cover every metre from the bay through the apron and onto the street',()=>{
  const home=buildFamilyHome({settings:{mobile:true,detail:'low',dynamicLights:0}});
  const town=buildNeighbourhood({settings:{mobile:true,detail:'low',dynamicLights:0}});
  for(const [world,offset] of [[home,0],[town,-CHESTER_HOUSE_SETBACK]]){
    world.root.updateMatrixWorld(true);
    const apron=new Box3().setFromObject(world.root.getObjectByName('family-garage-apron'));
    const mouth=new Box3().setFromObject(world.root.getObjectByName('chester-garage-driveway-mouth'));
    assert.ok(apron.max.y>=.06&&mouth.max.y>=.06,'both slabs sit above the lawn');
    for(let z=0;z<24.49;z+=.05){
      const local=z+offset;
      assert.ok([apron,mouth].some(b=>b.min.x<12.2&&b.max.x>12.2&&b.min.z<=local&&b.max.z>=local),'paving gap at '+local);
      const supports=world.grounds.filter(g=>g.minX<=12.2&&g.maxX>=12.2&&g.minZ<=local&&g.maxZ>=local);
      if(z<5.6) assert.ok(supports.length && Math.max(...supports.map(g=>g.top))===0,'parking floor remains at its original grade');
      else assert.ok(supports.some(g=>g.top>=.06),'physics ground gap at '+local);
    }
  }
});
