import test,{ after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { VEHICLE_TYPES } from '../src/world/game/vehicle-config.js';
import { updateVehicleLighting } from '../src/world/game/vehicle-lighting.js';
import { buildChesterNpcVehicle,buildRoadCargoTruck,syncChesterNpcLamps } from '../src/world/game/chester-traffic-fleet.js';
import { createTraffic } from '../src/world/game/traffic.js';
import { buildCorridor } from '../src/world/game/corridor-scene.js';

const dom=installDom();
after(()=>dom.restore());

const visible=o=>o.visible&&(!o.parent||visible(o.parent));
function budget(root){
  const result={draws:0,triangles:0,lights:0};
  root.traverse(node=>{
    if(node.isMesh){result.draws++;result.triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3;}
    if(node.isLight)result.lights++;
  });
  return result;
}
function brightness(part,band) {
  return part.geometry.attributes.color.getX(band.start);
}

test('all eleven drivable TGG types have actual unobstructed LED guides and independent paint/trim/wheels',()=>{
  const outlines = new Set();
  for(const id of Object.values(VEHICLE_TYPES)){
    const car=buildVehicle(id);
    car.updateMatrixWorld(true);
    const sig=car.userData.exteriorSignature;
    assert.equal(sig.mesh.parent,car.userData.motionRig.body,id+' follows suspension');
    assert.equal(sig.shell.material.isMeshStandardMaterial,true);
    assert.equal(sig.mesh.material.toneMapped,false);
    assert.ok(!sig.shell.castShadow&&!sig.mesh.castShadow);
    const finish=car.userData.rimMaterial;
    assert.ok(finish?.isMeshStandardMaterial,id+' exposes its real alloy material');
    assert.notEqual(finish,car.userData.chrome,id+' rim changes must not recolor handles/grille');
    assert.notEqual(finish,car.userData.paint,id+' rim changes must not recolor body');
    let count=0;
    car.traverse(o=>{if(o.isMesh&&o.material===finish)count++;});
    assert.ok(count>=4,id+' alloy is used by actual wheel meshes');
    const position=sig.mesh.geometry.attributes.position;
    assert.ok(position.count<250,id+' LED geometry budget');
    outlines.add(Array.from(position.array).slice(0,18).map(n=>n.toFixed(3)).join(','));
    for(const band of sig.bands){
      const p=new THREE.Vector3().fromBufferAttribute(position,band.start)
        .add(new THREE.Vector3().fromBufferAttribute(position,band.start+1))
        .add(new THREE.Vector3().fromBufferAttribute(position,band.start+2)).multiplyScalar(1/3);
      const point=sig.mesh.localToWorld(p), facing=Math.sign(point.z);
      const ray=new THREE.Raycaster(point.clone().add(new THREE.Vector3(0,0,facing*6)),new THREE.Vector3(0,0,-facing));
      const hit=ray.intersectObject(car).find(({object})=>visible(object)&&!object.material?.transparent);
      assert.equal(hit?.object.name,'vehicle-signature-led',id+' '+band.kind+' is not buried in paint/bumper');
    }
  }
  assert.ok(outlines.size>=8,'profiles differ in depth, arrangement and lens cuts');
});

test('desktop sweep lights only the chosen side then brakes and reverses independently; Mobile Low uses full blink',()=>{
  const car=buildVehicle('family-sedan');
  const sig=car.userData.exteriorSignature;
  const right=sig.bands.find(b=>b.kind==='signal'&&b.side===1&&b.index===2);
  const left=sig.bands.find(b=>b.kind==='signal'&&b.side===-1&&b.index===2);
  const tail=sig.bands.find(b=>b.kind==='tail');
  const head=sig.bands.find(b=>b.kind==='head');
  const originalTail=brightness(sig.mesh,tail), originalHead=brightness(sig.mesh,head);
  updateVehicleLighting(car,{dt:0,signal:1});
  assert.ok(car.userData.lights.headlight.intensity>0,'the sedan uses its already-authored beam on High');
  assert.deepEqual(sig.litSegments,{left:0,right:1});
  assert.equal(brightness(sig.mesh,right),brightness(sig.mesh,left),'outer LED waits for the sweep');
  updateVehicleLighting(car,{dt:.17,signal:1});
  assert.deepEqual(sig.litSegments,{left:0,right:3});
  assert.ok(brightness(sig.mesh,right)>brightness(sig.mesh,left));
  updateVehicleLighting(car,{dt:.34,signal:1});
  assert.deepEqual(sig.litSegments,{left:0,right:0});
  updateVehicleLighting(car,{dt:.21,hazard:true,detail:'low',dynamicLights:0,engineOn:false,brake:1,reverse:true});
  assert.deepEqual(sig.litSegments,{left:3,right:3});
  assert.ok(brightness(sig.mesh,tail)>originalTail);
  assert.ok(brightness(sig.mesh,head)<originalHead);
  assert.equal(sig.halos.filter(visible).length,0);
  assert.equal(car.userData.lights.headlight.intensity,0);
  assert.ok(car.userData.lights.reverseMaterial.color.r>2);
});

test('ambient vehicles use at most seven submissions and no extra lights on Mobile Low',()=>{
  for(const kind of ['sedan','pickup','suv','cruiser','van']){
    const low=buildChesterNpcVehicle({kind,detail:'low'}), high=buildChesterNpcVehicle({kind,detail:'high'});
    const budgetLow=budget(low), budgetHigh=budget(high);
    assert.ok(budgetLow.draws<=7 && budgetLow.triangles<1900,kind+JSON.stringify(budgetLow));
    assert.equal(budgetLow.lights,0);
    assert.equal(budgetHigh.lights,0);
    assert.ok(budgetLow.triangles<budgetHigh.triangles);
    const coach='chester-fleet-coachwork';
    assert.equal(Boolean(low.getObjectByName(coach).material.isMeshPhysicalMaterial),false);
    assert.ok(high.getObjectByName(coach).material.clearcoat>0);
    syncChesterNpcLamps(high,{signal:'left',blinkOn:true,sweep:.02});
    const left=high.userData.chesterFleetLenses.left;
    const bands=left.userData.sweepBands;
    assert.ok(brightness(left,bands.find(b=>b.step===0))>brightness(left,bands.find(b=>b.step===2)));
    syncChesterNpcLamps(high,{signal:'left',blinkOn:true,sweep:.8});
    assert.equal(brightness(left,bands.find(b=>b.step===0)),brightness(left,bands.find(b=>b.step===2)));
  }
  const truck=buildRoadCargoTruck({detail:'low'});
  const box=new THREE.Box3().setFromObject(truck);
  assert.ok(box.min.x>=-1.30 && box.max.x<=1.30);
  assert.ok(box.min.z>=-3.40 && box.max.z<=3.40);
  assert.ok(box.min.y>=-1e-7 && box.max.y<=2.8);
  assert.ok(budget(truck).draws<=7 && budget(truck).lights===0);
  syncChesterNpcLamps(truck,{reverse:true});
  assert.equal(truck.userData.fleetReverse.material.color.getHexString(),'edf5ff');
});

test('actual generic district and I-77 entry points now build varied shells and use active running lamps',()=>{
  const scene=new THREE.Scene();
  const city=createTraffic({scene,hour:22,detail:'low',lanes:[
    {id:'fixture',cars:4,speed:5,points:[{x:0,z:0},{x:0,z:60},{x:8,z:60},{x:8,z:0}]},
  ]});
  assert.equal(city.cars.length,4);
  assert.ok(new Set(city.cars.map(({mesh})=>mesh.userData.chesterFleetKind)).size>=3);
  assert.ok(city.cars.every(({mesh})=>mesh.userData.chesterFleetLampState.night));
  city.update(.05,{hour:12});
  assert.ok(city.cars.every(({mesh})=>!mesh.userData.chesterFleetLampState.night));
  city.dispose();
  const highway=buildCorridor({settings:{detail:'low',mobile:true}});
  assert.equal(highway.traffic.length,9);
  assert.equal(highway.traffic.filter(actor=>actor.mesh.name==='road-cargo-truck').length,2);
  assert.ok(highway.traffic.every(actor=>budget(actor.mesh).draws<=7));
  highway.update(.05,{hour:22});
  assert.ok(highway.traffic.every(actor=>actor.mesh.userData.chesterFleetLampState.night));
});
