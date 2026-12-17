import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CHESTER_FLEET_SPECS, buildChesterNpcVehicle, syncChesterNpcLamps} from '../src/world/game/chester-traffic-fleet.js';

function measure(root){
 let triangles=0,draws=0,lights=0;
 root.traverse(o=>{
  if(o.isLight)lights++;
  if(!o.isMesh)return;
  draws++;
  assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
  triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
 });
 return {triangles,draws,lights};
}
const geom=mesh=>new THREE.Box3().setFromObject(mesh);
const palette=g=>Object.fromEntries(Object.entries(g.userData.chesterFleetLenses).map(([k,v])=>[k,v.material.color.getHexString()]));
const hAt=(body,x,z)=>{
 const hit=new THREE.Raycaster(new THREE.Vector3(x,4,z),new THREE.Vector3(0,-1,0)).intersectObject(body);
 return hit[0]?.point.y;
};

test('five original vehicle silhouettes fit their declared moving/parked collider envelope',()=>{
 const kinds=['sedan','pickup','suv','cruiser','van'];
 assert.deepEqual(Object.keys(CHESTER_FLEET_SPECS),kinds);
 const keys=new Set();
 const mainBodies=new Map();
 for(const kind of kinds){
  const car=buildChesterNpcVehicle({id:'probe-'+kind,kind});
  const {halfWidth:w,halfLength:l,height:h}=CHESTER_FLEET_SPECS[kind];
  assert.equal(car.name,'probe-'+kind);
  const bounds=geom(car);
  assert.ok(Math.abs(bounds.min.y)<1e-5,kind+' wheel ground '+bounds.min.y);
  assert.ok(bounds.max.y<=h+.006&&bounds.max.y>=.96*h,kind+' height '+bounds.max.y);
  assert.ok(Math.max(Math.abs(bounds.min.x),bounds.max.x)<=w+.006,kind+' width '+bounds.min.x+'/'+bounds.max.x);
  assert.ok(Math.max(Math.abs(bounds.min.z),bounds.max.z)<l+.025,kind+' length '+bounds.min.z+'/'+bounds.max.z);
  const state=measure(car);
  assert.ok(state.draws<=13&&state.triangles<2200&&state.lights===0,kind+' '+JSON.stringify(state));
  keys.add(state.triangles);
  const core=car.getObjectByName('chester-fleet-coachwork');
  assert.ok(core?.geometry.attributes.position.count>130);
  mainBodies.set(kind,[core,h,l]);
  const front=car.userData.chesterFleetLenses.headlights.geometry.attributes.position.array;
  const tails=car.userData.chesterFleetLenses.taillights.geometry.attributes.position.array;
  assert.ok(front[2] > l*.8 && tails[2] < -l*.8,'+Z is forward');
 }
 assert.equal(keys.size,kinds.length,'shapes are differently authored, not paint duplicates');
 const [pickup,ph,pl]=mainBodies.get('pickup');
 assert.ok(hAt(pickup,0,-.65*pl)< ph*.68,'the actual pickup bed is recessed and stays open on top');
 const [van,vh,vl]=mainBodies.get('van');
 assert.ok(hAt(van,0,-.65*vl)>vh*.9,'van has a closed high cargo roof behind cab');
 const [suv,sh,sl]=mainBodies.get('suv');
 const [sedan,dh,dl]=mainBodies.get('sedan');
 assert.ok(hAt(suv,0,-.65*sl)>sh*.85,'full-height SUV cabin extends toward tail');
 assert.ok(hAt(sedan,0,-.65*dl)<dh*.75,'3-box sedan has a separate low deck');
});

test('day/night, braking, left/right and hazards keep independent submitted lens channels',()=>{
 const car=buildChesterNpcVehicle({kind:'sedan'});
 const parked=buildChesterNpcVehicle({kind:'sedan'});
 const original=palette(car);
 assert.deepEqual(palette(parked),original);
 syncChesterNpcLamps(car,{night:true,signal:'left',blinkOn:true});
 const left=palette(car);
 assert.notEqual(left.headlights,original.headlights);
 assert.notEqual(left.taillights,original.taillights);
 assert.notEqual(left.left,original.left);
 assert.equal(left.right,original.right);
 assert.deepEqual(car.userData.chesterFleetLampState,{night:true,brake:false,left:true,right:false});
 syncChesterNpcLamps(car,{night:true,brake:true,signal:'right',blinkOn:true});
 const brake=palette(car);
 assert.notEqual(brake.taillights,left.taillights);
 assert.equal(brake.left,original.left);assert.notEqual(brake.right,original.right);
 syncChesterNpcLamps(car,{signal:'hazard',blinkOn:true});
 assert.equal(palette(car).left,brake.right);assert.equal(palette(car).right,brake.right);
 syncChesterNpcLamps(car,{signal:'hazard',blinkOn:false});
 assert.deepEqual(palette(car),original);
 assert.deepEqual(palette(parked),original,'switching a moving car never changes parked lamps');
 assert.equal(syncChesterNpcLamps(new THREE.Group(),{night:true}),false);
});

test('legacy class names and hand-picked vehicle dimensions remain safe to use',()=>{
 for(const [legacy,current] of [['saloon','sedan'],['estate','suv'],['patrol','cruiser'],['delivery','van']]){
  const car=buildChesterNpcVehicle({kind:legacy,color:'#9f6458',halfWidth:1.02,halfLength:2.46,height:1.74});
  assert.equal(car.userData.chesterFleetKind,current);
  assert.deepEqual(car.userData.chesterFleetDimensions,{halfWidth:1.02,halfLength:2.46,height:1.74});
  assert.equal(car.getObjectByName('chester-fleet-coachwork').material.color.getHexString(),'9f6458');
 }
});

test('forward and following cameras hit lamps first instead of paint hiding the lenses',()=>{
 for(const kind of Object.keys(CHESTER_FLEET_SPECS)){
  const car=buildChesterNpcVehicle({kind});
  car.updateMatrixWorld(true);
  const {headlights,taillights,left,right}=car.userData.chesterFleetLenses;
  const l=car.userData.chesterFleetDimensions.halfLength;
  for(const [mesh,end] of [[headlights,1],[taillights,-1],[left,1],[left,-1],[right,1],[right,-1]]){
   const p=mesh.geometry.attributes.position;
   const verts=new THREE.Box3();
   for(let i=0;i<p.count;i++){
    const v=new THREE.Vector3().fromBufferAttribute(p,i);
    if(v.z*end<l*.88||(mesh===headlights||mesh===taillights)&&v.x<0)continue;
    verts.expandByPoint(v);
   }
   const c=verts.getCenter(new THREE.Vector3());
   const ray=new THREE.Raycaster(new THREE.Vector3(c.x,c.y,end*5),new THREE.Vector3(0,0,-end));
   assert.equal(ray.intersectObject(car,true)[0]?.object.name,mesh.name,kind+' '+mesh.name+' '+end);
  }
 }
});
