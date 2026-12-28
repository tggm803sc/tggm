import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CHESTER_FLEET_SPECS as specs,buildChesterNpcVehicle as prior,syncChesterNpcLamps as oldLamps} from '../qa/original-chester-traffic-fleet.js';
import {CHESTER_FLEET_SPECS as nextSpecs,buildChesterNpcVehicle as next,syncChesterNpcLamps as newLamps} from '../src/world/game/chester-traffic-fleet.js';
const round=x=>Math.round(x*1e5)/1e5;
const signatures=g=>g.children.map(o=>[o.name,o.material.type,o.material.color.getHexString()]);
const shape=g=>{let tris=0,draws=0,lights=0;g.traverse(o=>{if(o.isLight)lights++;if(o.isMesh){draws++;tris+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));assert.ok(o.geometry.attributes.normal.array.every(Number.isFinite));}});let b=new THREE.Box3().setFromObject(g);return {tris,draws,lights,min:b.min.toArray().map(round),max:b.max.toArray().map(round)}};
const find=(g,c)=>g.children.find(o=>o.material.color.getHexString()===c);
const sameMesh=(a,b)=>{for(const k of Object.keys(a.geometry.attributes))assert.deepEqual(b.geometry.attributes[k].array,a.geometry.attributes[k].array);if(a.geometry.index)assert.deepEqual(b.geometry.index.array,a.geometry.index.array);};
function check(k,extra={}){
 const a=prior({kind:k,...extra}),b=next({kind:k,...extra}),x=shape(a),y=shape(b);
 assert.deepEqual(a.userData.chesterFleetDimensions,b.userData.chesterFleetDimensions);
 assert.deepEqual(signatures(a),signatures(b));assert.deepEqual(y.min,x.min);assert.deepEqual(y.max,x.max);
 for(let i=0;i<a.children.length;i++){
  const [q,r]=[a.children[i],b.children[i]];
  for(const key of ['roughness','metalness','envMapIntensity','toneMapped','transparent','opacity','side'])assert.equal(r.material[key],q.material[key],k+' material '+key);
  for(const key of ['castShadow','receiveShadow','visible'])assert.equal(r[key],q[key],k+' mesh '+key);
 }

 assert.equal(y.draws,x.draws);assert.equal(y.lights,0);assert.ok(y.tris<2200&&y.draws<=13);assert.ok(y.tris>x.tris);
 sameMesh(find(a,'171c1e'),find(b,'171c1e'));sameMesh(find(a,'879194'),find(b,'879194'));
 for(const key of Object.keys(a.userData.chesterFleetLenses))sameMesh(a.userData.chesterFleetLenses[key],b.userData.chesterFleetLenses[key]);
 for(const style of [{night:true,brake:true,signal:'right',blinkOn:true},{night:false,signal:'hazard',blinkOn:false}]){
  oldLamps(a,style);newLamps(b,style);
  assert.deepEqual(a.userData.chesterFleetLampState,b.userData.chesterFleetLampState);
  for(const key of Object.keys(a.userData.chesterFleetLenses))assert.equal(a.userData.chesterFleetLenses[key].material.color.getHex(),b.userData.chesterFleetLenses[key].material.color.getHex());
 }
 // Existing hubs and dark trim must remain as complete contiguous triangles in original vertex order.
 const d0=find(a,'44545f').geometry.attributes.position.array,d1=find(b,'44545f').geometry.attributes.position.array;
 let j=0;for(let i=0;i<d1.length&&j<d0.length;i+=9){let same=true;for(let n=0;n<9;n++)if(d1[i+n]!==d0[j+n])same=false;if(same)j+=9;}assert.equal(j,d0.length,'all prior trim/hub vertices retained');
 return {kind:k,before:x,after:y};
}
test('default five silhouettes preserve exact complete visual envelope, rubber/alloy/hubs, lenses and draw budgets',()=>{assert.deepEqual(specs,nextSpecs);console.log('FLEET_BODY',JSON.stringify(Object.keys(specs).map(k=>check(k))));});
test('dimension overrides and aliases keep exact collision envelope and geometry budgets',()=>{for(const k of ['saloon','estate','patrol','delivery','pickup'])check(k,{halfWidth:1.17,halfLength:2.85,height:2.4});});
test('sedan and cruiser rocker follows the actual side surface without floating or hiding',()=>{
 for(const kind of ['sedan','cruiser']){
  const g=next({kind}),{halfWidth:w,halfLength:l,height:h}=g.userData.chesterFleetDimensions;
  const body=g.getObjectByName('chester-fleet-coachwork'),trim=find(g,'44545f');
  const belt=kind==='sedan'?.675:.676, low=Math.max(.31/h,.226), rear=belt-.014,nose=belt-.124;
  const stations=[[-.892,.966,low+.014,rear],[-.56,.987,low,belt],[-.35,1,low,belt],[.35,.997,low,belt],[.67,.98,low+.012,belt-.046],[.862,.955,low+.025,nose+.012]];
  g.updateMatrixWorld(true);let min=1,max=0;
  for(const side of [-1,1])for(let j=0;j<stations.length-1;j++){
   const a=stations[j],b=stations[j+1];
   for(const t of [.15,.5,.85]){
    const at=(i)=>a[i]+t*(b[i]-a[i]),z=l*at(0),y=h*(at(2)+.167*(at(3)-at(2)));
    const rc=new THREE.Raycaster(new THREE.Vector3(side*(w+1),y,z),new THREE.Vector3(-side,0,0));
    const bodyX=rc.intersectObject(body)[0]?.point.x,trimX=rc.intersectObject(trim)[0]?.point.x;
    assert.ok(Number.isFinite(bodyX)&&Number.isFinite(trimX),kind+' both actual surfaces intersect');
    const gap=side*(trimX-bodyX);min=Math.min(min,gap);max=Math.max(max,gap);
    assert.ok(gap>.00005&&gap<.005,kind+' line must remain visible and surface-conforming: '+gap);
   }
  }console.log('ROCKER_GAP',kind,min,max);
 }
});
