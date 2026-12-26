import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3,Vector3 } from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { applyVehicleShadowPolicy,syncVehicleContactSurface } from '../src/world/game/vehicle-lighting.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { buildSurfaceIndex,groundAt } from '../src/world/game/foot-physics.js';
import { TOWN_EXIT } from '../src/world/life/neighborhood.js';

const settings={mobile:true,quality:'low',detail:'low',dynamicLights:0};
const streets=()=>[buildNeighbourhood({settings}),buildCorridor({settings})];
const overlap=(a,b)=>a.maxX>b.minX&&a.minX<b.maxX&&a.maxZ>b.minZ&&a.minZ<b.maxZ;
const centre=box=>({x:(box.minX+box.maxX)/2,z:(box.minZ+box.maxZ)/2});
const between=(coord,range)=>coord>=range[0]&&coord<=range[1];

test('transparent shadow/brake planes cannot cast a solid black rectangle on a shadowed graphics profile',()=>{
  const dom=installDom();
  try{
    const car=buildVehicle('family-sedan');
    const {decal,spill}=car.userData.lighting;
    // Reproduce the old blanket switch publicly used during car spawn.
    car.traverse(node=>{if(node.isMesh)node.castShadow=true;});
    assert.equal(decal.castShadow,true);
    assert.equal(spill.castShadow,true);
    applyVehicleShadowPolicy(car,true);
    assert.equal(decal.castShadow,false);
    assert.equal(spill.castShadow,false);
    let bodyCaster=false;
    car.traverse(node=>{bodyCaster ||= node.isMesh&&node!==decal&&node!==spill&&node.castShadow;});
    assert.ok(bodyCaster,'opaque body parts still cast actual shadows on desktop');
    applyVehicleShadowPolicy(car,false);
    car.traverse(node=>{if(node.isMesh)assert.equal(node.castShadow,false);});
  }finally{dom.restore?.();}
});

test('the sedan contact patch follows the rendered road height rather than peeking onto a lower verge',()=>{
  const dom=installDom();
  try{
    const [town,corridor]=streets();
    const car=buildVehicle('family-sedan');
    const shadow=car.userData.lighting.decal;
    for(const [world,x,z] of [[town,TOWN_EXIT.from.x+1,TOWN_EXIT.from.z],[corridor,2.6,9]]){
      car.position.set(x,0,z);car.rotation.y=Math.PI/2;
      const top=groundAt(buildSurfaceIndex(world.grounds),x,z).top;
      assert.ok(between(top,[.05,.08]));
      syncVehicleContactSurface(car,top);
      car.updateMatrixWorld(true);
      const p=shadow.getWorldPosition(new Vector3());
      assert.ok(Math.abs(p.x-x)<1e-7&&Math.abs(p.z-z)<1e-7,'no offset from the car centre');
      assert.ok(p.y>top&&p.y<top+.016,'flush with asphalt, not buried or floating');
      const box=new Box3().setFromObject(shadow);
      assert.ok(box.max.z-box.min.z<2.15,'contact patch fits across the actual sedan body');
    }
  }finally{dom.restore?.();}
});

test('curb poles have aligned physical bases while through vehicles and an SC-9 handoff clear them',()=>{
  const [town,corridor]=streets();
  const regular=town.colliders.filter(box=>box.tag==='chester-streetlight-post');
  assert.equal(regular.length,24);
  assert.ok(regular.every(box=>box.maxZ<7.5||box.minZ>16.5),'bases entirely on their verges');
  // Two recessed posts leave the business frontage sidewalk clear.
  const recessed=new Map([[-34.8,19.1],[-27.5,19.15]]);
  for(const box of regular){
    const {x,z}=centre(box);
    if(recessed.has(x)){
      assert.ok(Math.abs(z-recessed.get(x))<1e-7,'frontage post stays in its setback');
      recessed.delete(x);
      continue;
    }
    assert.ok(Math.abs(Math.abs(z-12)-4.5-.8)<1e-7,'pole center set 0.80m beyond curb face');
  }
  assert.equal(recessed.size,0);
  const nearTown=town.colliders.filter(box=>box.tag==='sc9-streetlight-post');
  const nearCorridor=corridor.colliders.filter(box=>box.tag==='sc9-streetlight-post');
  assert.equal(nearTown.length,4);
  assert.equal(nearCorridor.length,4);
  assert.ok(nearCorridor.every(box=>box.maxX< -7.7||box.minX>7.7),'lamps beyond both SC-9 sidewalks');
  for(const [scene,bases] of [[town,[...regular,...nearTown]],[corridor,nearCorridor]]){
    for(const box of bases){
      const p=centre(box);
      const result=resolveVehicleFootprint({...p,heading:0,speed:3},scene.colliders,{radius:1.15,halfLength:1.3});
      assert.ok(Math.hypot(result.x-p.x,result.z-p.z)>.1,'posts cannot be ghosted by a player vehicle');
    }
  }
  const nearSide=nearCorridor.filter(box=>box.maxX<0);
  const approach={x:2.6,z:8,heading:0,speed:6};
  for(let z=8;z<83;z+=.55){
    const p=resolveVehicleFootprint({...approach,z},corridor.colliders,{radius:1.16,halfLength:1.45});
    assert.ok(Math.hypot(p.x-approach.x,p.z-z)<1e-5,'SC-9 travel lane must remain clear');
  }
  assert.ok(nearSide.length>=2);
  for(let i=0;i<2300;i++){
    town.localTraffic.update(.06);
    for(const body of town.localTraffic.obstacleBoxes()){
      assert.ok(regular.every(post=>!overlap(post,body)),'moving Chester fleet crosses no curb pole');
      assert.ok(nearTown.every(post=>!overlap(post,body)),'outbound frontage leaves the traffic envelope free');
    }
  }
});
