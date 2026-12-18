import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createCourtHumanCast, COURT_CAST_LIMIT } from '../src/world/game/court-human-cast.js';

const flush=()=>new Promise(resolve=>setImmediate(resolve));
function rig() {
  const scene=new THREE.Group();
  const geometry=new THREE.BoxGeometry(1,1,1);
  const count=geometry.attributes.position.count;
  geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(new Uint16Array(count*4),4));
  const weights=new Float32Array(count*4);for(let i=0;i<count;i++)weights[i*4]=1;
  geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  const skin=new THREE.SkinnedMesh(geometry,new THREE.MeshStandardMaterial({name:'Cloth'}));
  const bone=new THREE.Bone();skin.add(bone);skin.bind(new THREE.Skeleton([bone]));
  scene.add(skin);return scene;
}
const pose=i=>({active:true,team:i<3?'home':'away',x:i,y:.08,z:1,yaw:0,stride:.6});

test('pickup clones five non-Jordan humans from two cached authored outfits, then hides and releases them',async()=>{
  const parent=new THREE.Group(), asset=rig(), requested=[];
  const cast=createCourtHumanCast(parent,{enabled:true,load:async id=>{requested.push(id);return{scene:asset};}});
  cast.begin();
  assert.equal(cast.show(0,{...pose(0),controlled:true}),false);
  for(let i=1;i<=5;i++)assert.equal(cast.show(i,pose(i)),false,'Keep visible fallback while loading');
  await flush();
  cast.begin();
  for(let i=1;i<=5;i++)assert.equal(cast.show(i,pose(i)),true);
  cast.end();
  assert.deepEqual(requested.sort(),['female-punk','male-hoodie']);
  assert.equal(cast.snapshot().filter(e=>e.visible).length,COURT_CAST_LIMIT);
  assert.ok(cast.snapshot().every(e=>e.status==='authored'&&e.triangles>0));
  cast.begin();cast.show(1,pose(1));cast.end();
  assert.equal(cast.snapshot().filter(e=>e.visible).length,1,'Actors no longer in a mode are hidden');
  cast.hide();
  assert.equal(cast.snapshot().filter(e=>e.visible).length,0);
  cast.dispose();
  assert.equal(parent.children.length,0);
  assert.equal(asset.children.length,1,'Shared rig remains available for other actors');
});

test('failed loads keep the fallback and a late load cannot mount after leaving a court',async()=>{
  const parent=new THREE.Group();
  const failed=createCourtHumanCast(parent,{enabled:true,load:async()=>{throw Error('asset unavailable');}});
  assert.equal(failed.show(1,pose(1)),false);await flush();
  assert.equal(failed.snapshot()[0].status,'fallback');
  assert.equal(failed.show(1,pose(1)),false);
  failed.dispose();
  let finish;
  const slow=createCourtHumanCast(parent,{enabled:true,load:()=>new Promise(resolve=>{finish=resolve;})});
  slow.show(1,pose(1));await flush();
  slow.dispose();finish({scene:rig()});await flush();
  assert.equal(parent.children.length,0);
});
