import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CHESTER_FLEET_SPECS,buildChesterNpcVehicle} from '../src/world/game/chester-traffic-fleet.js';
import {CHESTER_FLEET_SPECS as priorSpecs,buildChesterNpcVehicle as prior} from '../qa/original-chester-traffic-fleet.js';
function measure(root){let triangles=0,draws=0,lights=0;let rubber=null;root.traverse(o=>{if(o.isLight)lights++;if(o.isMesh){draws++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;if(o.material.color?.getHexString()==='171c1e')rubber=o}});const bounds=new THREE.Box3().setFromObject(root);return {triangles,draws,lights,bounds,rubber};}
const equalVec=(a,b,t=.00001)=>a.distanceTo(b)<=t;
test('original five fleet dimensions, coachwork, lamp positions, material batches and contact preserved',()=>{
 assert.deepEqual(CHESTER_FLEET_SPECS,priorSpecs);const rows=[];
 for(const kind of Object.keys(CHESTER_FLEET_SPECS)){
  const a=prior({kind}),b=buildChesterNpcVehicle({kind}),x=measure(a),y=measure(b);
  assert.deepEqual(a.userData.chesterFleetDimensions,b.userData.chesterFleetDimensions);
  assert.equal(y.draws,x.draws);assert.ok(y.draws<=13&&y.triangles<2200);assert.equal(y.lights,0);
  assert.ok(Math.abs(y.bounds.min.y)<1e-5);assert.ok(y.bounds.min.x>=x.bounds.min.x-.00001&&y.bounds.max.x<=x.bounds.max.x+.00001);assert.ok(equalVec(y.bounds.min.clone().setX(0),x.bounds.min.clone().setX(0)));assert.ok(equalVec(y.bounds.max.clone().setX(0),x.bounds.max.clone().setX(0)));
  const coatA=a.getObjectByName('chester-fleet-coachwork'),coatB=b.getObjectByName('chester-fleet-coachwork');
  assert.deepEqual(coatB.geometry.attributes.position.array,coatA.geometry.attributes.position.array);
  assert.equal(coatB.material.color.getHex(),coatA.material.color.getHex());
  assert.equal(coatB.material.type,'MeshStandardMaterial');
  assert.equal(coatB.material.roughness,.33);assert.equal(coatB.material.metalness,.36);
  assert.ok(y.rubber&&x.rubber);assert.equal(y.rubber.material.type,x.rubber.material.type);
  assert.deepEqual(new THREE.Box3().setFromObject(y.rubber).min.toArray().map(v=>Math.round(v*10000)),new THREE.Box3().setFromObject(x.rubber).min.toArray().map(v=>Math.round(v*10000)));
  assert.deepEqual(new THREE.Box3().setFromObject(y.rubber).max.toArray().map(v=>Math.round(v*10000)),new THREE.Box3().setFromObject(x.rubber).max.toArray().map(v=>Math.round(v*10000)));
  const {halfWidth:w,halfLength:l}=CHESTER_FLEET_SPECS[kind];
  const rim=b.children.find(o=>o.material?.color?.getHexString()==='879194');assert.ok(rim);
  const [r,axle]={sedan:[.322,.655],pickup:[.36,.655],suv:[.351,.665],cruiser:[.330,.67],van:[.36,.617]}[kind];
  b.updateMatrixWorld(true);
  for(const side of [-1,1])for(const z of [-axle*l,axle*l]){
   const ray=(mesh,yy)=>new THREE.Raycaster(new THREE.Vector3(side*(w+1),yy,z),new THREE.Vector3(-side,0,0)).intersectObject(mesh)[0]?.point.x;
   const shoulder=ray(y.rubber,r+r*.88),alloy=ray(rim,r);
   assert.ok(Number.isFinite(shoulder)&&Number.isFinite(alloy),kind+' measured tyre and rim');
   assert.ok(side*(shoulder-alloy)>.002,kind+' alloy stays measurably recessed');
  }
  const rr=y.rubber.geometry.attributes.position;
  assert.ok(rr.count>x.rubber.geometry.attributes.position.count,'rounded shoulder adds bounded tessellation');
  for(const k of Object.keys(a.userData.chesterFleetLenses)){
   assert.deepEqual(b.userData.chesterFleetLenses[k].geometry.attributes.position.array,a.userData.chesterFleetLenses[k].geometry.attributes.position.array);
  }
  rows.push({kind,draws:y.draws,trianglesBefore:x.triangles,trianglesAfter:y.triangles,ground:y.bounds.min.y,lights:y.lights});
 }
 console.log('FLEET_VISUAL_PARITY',JSON.stringify(rows));
});
