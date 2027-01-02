import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {measureHarborColliders,reviewHarborRoute,reviewHarborRoundTrip} from '../src/world/harbor/charleston-route-review.js';
import {HARBOR,harborSurface,footRouteClear} from '../src/world/harbor/charleston-layout.js';
import {buildCharlestonHarborReview,harborBoxGeometry,harborWaterHeight,harborLeafCardGeometry} from '../src/world/harbor/charleston-blockout.js';
test('review does not unlock/register any live destination',()=>assert.equal(HARBOR.status,'planned'));
test('road and parking are distinct from water',()=>{assert.equal(harborSurface(HARBOR.spawn.x,HARBOR.spawn.z),'road');assert.equal(harborSurface(-31,-16),'parking');assert.equal(harborSurface(0,48),'water')});
test('pier connects to promenade without moving Atlas coordinates',()=>{assert.equal(harborSurface(30,13),'pier');assert.equal(harborSurface(30,43),'pier');assert.match(HARBOR.atlasPolicy,/Preserve existing landmark IDs/);});
test('entire designated pedestrian route has a clear surface',()=>assert.equal(footRouteClear(),true));
test('water and obstructed routes fail closed',()=>{assert.equal(footRouteClear([{x:0,z:0},{x:0,z:40}]),false);assert.equal(footRouteClear([{x:-55,z:-5},{x:-25,z:-5}]),false);assert.equal(footRouteClear([{x:30,z:43},{x:30,z:57}]),false)});
test('scene original geometry within modest review budget',()=>{const {root,dispose}=buildCharlestonHarborReview();let meshes=0,instances=0,tris=0,mats=new Set();root.traverse(m=>{if(m.isMesh){meshes++;instances+=m.count||1;tris+=(m.geometry.index?.count||m.geometry.attributes.position.count)/3*(m.count||1);mats.add(m.material);assert.ok(m.geometry.attributes.position.count>0)}});assert.ok(instances>100);assert.ok(meshes<=45);assert.ok(tris<16000);assert.ok(mats.size<=15);assert.equal(root.userData.unlock,false);dispose();assert.equal(root.children.length,0);console.log('mesh/triangle/material review budget',meshes,instances,tris,mats.size)});
test('repeated construction is independent',()=>{const a=buildCharlestonHarborReview(),b=buildCharlestonHarborReview();assert.notEqual(a.root,b.root);assert.equal(a.root.children.length,b.root.children.length);a.dispose();assert.ok(b.root.children.length>0);b.dispose()});

test('meter-space tiling respects the dimensions of every box face',()=>{
 const g=harborBoxGeometry(8,2,4),uv=g.attributes.uv,n=g.attributes.normal;
 for(let i=0;i<6;i++){
  const k=i*4, us=[],vs=[];
  for(let j=k;j<k+4;j++){us.push(uv.getX(j));vs.push(uv.getY(j))}
  assert.equal(Math.max(...us)-Math.min(...us),Math.abs(n.getX(k))>.5?2:4);
  assert.equal(Math.max(...vs)-Math.min(...vs),Math.abs(n.getY(k))>.5?2:1);
 }
 g.dispose();
});
test('detail and plain profiles preserve all geometry and instance transforms',()=>{
 const a=buildCharlestonHarborReview(),b=buildCharlestonHarborReview({surfaceDetail:false});
 const signature=x=>x.root.children.map(m=>[m.name,m.count,m.geometry.index?.count||m.geometry.attributes.position.count,[...m.instanceMatrix.array]]);
 assert.deepEqual(signature(a),signature(b));
 const pbr=[...new Set(a.root.children.map(m=>m.material.userData.pbr).filter(Boolean))].sort();
 assert.deepEqual(pbr,['asphalt','brick','concrete','wood']);
 assert.ok(b.root.children.every(m=>!m.material.userData.pbr));
 a.dispose();b.dispose();
});

test('side and rear windows attach to building surfaces, and entries exclude overlapping lower windows',()=>{
 const {root,dispose}=buildCharlestonHarborReview(),matrix=new THREE.Matrix4(),pos=new THREE.Vector3();
 let side=0,rear=0,entry=0;
 for(const batch of root.children)for(let i=0;i<batch.count;i++){
  const name=batch.userData.semanticNames[i];
  batch.getMatrixAt(i,matrix);pos.setFromMatrixPosition(matrix);
  const buildings=HARBOR.blocked.slice(0,3);
  if(name==='side-window-frame'){
   side++;assert.ok(buildings.some(b=>Math.abs(Math.abs(pos.x-b.x)-b.width/2-.065)<.001&&Math.abs(pos.z-b.z)<b.depth/2));
  }
  if(name==='rear-window-frame'){
   rear++;assert.ok(buildings.some(b=>Math.abs(pos.z-(b.z-b.depth/2-.065))<.001&&Math.abs(pos.x-b.x)<b.width/2));
  }
  if(name==='front-window-frame'&&pos.y<3){
   const b=buildings.find(b=>Math.abs(pos.z-(b.z+b.depth/2+.065))<.001&&Math.abs(pos.x-b.x)<b.width/2);
   assert.ok(b);assert.ok(Math.abs(pos.x-b.x)>=2.15);
  }
  if(name==='entrance-handle')entry++;
 }
 assert.ok(side>=24);assert.ok(rear>=18);assert.equal(entry,3);assert.equal(footRouteClear(),true);
 dispose();
});

test('water tile is periodic, deterministic, bounded and independently disposed',()=>{
 for(const [u,v] of [[0,0],[.12,.75],[.52,.3],[.88,.86]]){
  assert.ok(Math.abs(harborWaterHeight(u,v)-harborWaterHeight(u+1,v))<1e-12);
  assert.ok(Math.abs(harborWaterHeight(u,v)-harborWaterHeight(u,v+1))<1e-12);
 }
 const a=buildCharlestonHarborReview(),b=buildCharlestonHarborReview(),plain=buildCharlestonHarborReview({waterDetail:false});
 const get=x=>x.root.children.find(m=>m.userData.semanticNames.includes('tidal-harbor')).material;
 const wa=get(a),wb=get(b),wp=get(plain);
 assert.equal(wa.roughness,.64);assert.equal(wa.normalScale.x,.26);assert.equal(wp.roughness,.32);
 for(const k of ['map','normalMap']){
  assert.equal(wa[k].image.width,128);assert.equal(wa[k].image.height,128);
  assert.deepEqual(wa[k].image.data,wb[k].image.data);assert.notEqual(wa[k],wb[k]);assert.equal(wp[k],null);
 }
 let disposed=0;wa.map.addEventListener('dispose',()=>disposed++);wa.normalMap.addEventListener('dispose',()=>disposed++);
 a.dispose();assert.equal(disposed,2);assert.ok(b.root.children.length>0);b.dispose();plain.dispose();
});

test('landscape review uses shared instancing, varied canopy clusters and beds outside the pedestrian corridor',()=>{
 const a=buildCharlestonHarborReview(),b=buildCharlestonHarborReview({landscapeDetail:false}),matrix=new THREE.Matrix4(),pos=new THREE.Vector3();
 const names=x=>x.root.children.flatMap(m=>m.userData.semanticNames);
 assert.equal(names(a).filter(n=>n==='street-tree-canopy').length,35);
 assert.equal(names(b).filter(n=>n==='street-tree-canopy').length,5);
 assert.equal(names(a).filter(n=>n==='tree-branch').length,15);
 const bed=a.root.children.find(m=>m.userData.semanticNames.includes('tree-planting-bed'));
 assert.equal(bed.count,5);assert.ok(bed.instanceColor);
 for(let i=0;i<bed.count;i++){bed.getMatrixAt(i,matrix);pos.setFromMatrixPosition(matrix);assert.ok(pos.z+.55<=2)}
 assert.equal(footRouteClear(),true);
 assert.ok(a.root.children.length<=45);
 a.dispose();b.dispose();
});

test('optional photo foliage uses bounded original alpha cards; caller-owned maps are not disposed',()=>{
 const g=harborLeafCardGeometry();assert.equal(g.index.count/3,140);assert.equal(g.attributes.position.count,280);
 assert.ok([...g.attributes.uv.array].every(v=>v>=0&&v<=1));g.dispose();
 const assets={leafColor:new THREE.Texture(),leafAlpha:new THREE.Texture(),grassColor:new THREE.Texture()};
 let disposed=0;Object.values(assets).forEach(t=>t.addEventListener('dispose',()=>disposed++));
 const a=buildCharlestonHarborReview({photoAssets:assets});
 assert.equal(a.root.userData.photoLandscape,true);assert.ok(a.root.children.length<=45);
 let tris=0;const mats=new Set();
 for(const m of a.root.children){tris+=(m.geometry.index?.count||m.geometry.attributes.position.count)/3*m.count;mats.add(m.material)}
 assert.ok(tris<16000);assert.ok(mats.size<=15);
 const leaf=a.root.children.find(m=>m.userData.semanticNames.includes('street-tree-canopy'));
 assert.equal(leaf.material.alphaMap,assets.leafAlpha);assert.equal(leaf.material.alphaTest,.45);
 assert.equal(leaf.material.transparent,false);assert.equal(leaf.material.side,THREE.DoubleSide);
 a.dispose();assert.equal(disposed,0);
 const b=buildCharlestonHarborReview({photoAssets:{leafColor:assets.leafColor}});assert.equal(b.root.userData.photoLandscape,false);b.dispose();
 Object.values(assets).forEach(t=>t.dispose());
});

test('optional CC0 pavers and existing stucco finish preserve geometry and surface contracts',()=>{
 const paverAssets={color:new THREE.Texture(),normal:new THREE.Texture(),rough:new THREE.Texture()};
 const photoAssets={leafColor:new THREE.Texture(),leafAlpha:new THREE.Texture(),grassColor:new THREE.Texture()};
 const a=buildCharlestonHarborReview({photoAssets,paverAssets,wallDetail:true}),b=buildCharlestonHarborReview({photoAssets});
 const signature=x=>x.root.children.map(m=>[m.userData.semanticNames,m.geometry.index?.count||m.geometry.attributes.position.count,[...m.instanceMatrix.array]]);
 assert.deepEqual(signature(a),signature(b));assert.equal(a.root.userData.paverDetail,true);
 const promenade=a.root.children.find(m=>m.userData.semanticNames.includes('pedestrian-promenade'));
 assert.equal(promenade.material.map,paverAssets.color);assert.equal(promenade.material.normalMap,paverAssets.normal);assert.equal(promenade.material.roughnessMap,paverAssets.rough);
 const stucco=a.root.children.find(m=>m.userData.semanticNames.includes('market-stucco'));assert.equal(stucco.material.userData.pbr,'concreteWall');
 assert.equal(footRouteClear(),true);
 assert.ok(a.root.children.length<=45);assert.ok(new Set(a.root.children.map(m=>m.material)).size<=15);
 let disposed=0;Object.values(paverAssets).forEach(t=>t.addEventListener('dispose',()=>disposed++));a.dispose();b.dispose();assert.equal(disposed,0);
 const no=buildCharlestonHarborReview({paverAssets:{color:paverAssets.color}});assert.equal(no.root.userData.paverDetail,false);no.dispose();
 [...Object.values(paverAssets),...Object.values(photoAssets)].forEach(t=>t.dispose());
});

test('actual scene obstacle bounds allow the full designated foot route and return',()=>{
 const a=buildCharlestonHarborReview(),b=buildCharlestonHarborReview({landscapeDetail:false});
 for(const x of [a,b]){
  const receipt=reviewHarborRoundTrip(x.root);assert.equal(receipt.passed,true);assert.equal(receipt.locked,true);
  assert.equal(receipt.outbound.segments,4);assert.equal(receipt.outbound.distance,receipt.back.distance);assert.ok(receipt.outbound.obstacleCount>200);
 }
 a.dispose();b.dispose();
});
test('prepared paths fail closed for actual rendered rails, buildings, bench and tree beds',()=>{
 const {root,dispose}=buildCharlestonHarborReview();
 for(const route of [
  [{x:0,z:12.7},{x:0,z:13.6}],
  [{x:-44,z:-13},{x:-44,z:2}],
  [{x:-34.3,z:7},{x:-34.3,z:10}],
  [{x:-55,z:.2},{x:-55,z:2.4}]
 ]){
  const r=reviewHarborRoute(root,route,{radius:.1});assert.equal(r.passed,false,JSON.stringify(r));assert.equal(r.reason,'rendered-obstacle');
 }
 dispose();
});
test('shoreline and pier end enforce body-radius clearance, not only center points',()=>{
 const {root,dispose}=buildCharlestonHarborReview();
 for(const route of [[{x:0,z:12},{x:0,z:13.7}],[{x:30,z:43},{x:30,z:51.8}],[{x:24.2,z:13.2},{x:24.2,z:14.2}]]){
  const r=reviewHarborRoute(root,route);assert.equal(r.reason,'water-clearance');
 }
 const r=reviewHarborRoute(root,[{x:-75.8,z:0},{x:-75.6,z:1}]);assert.equal(r.reason,'outside-clearance');
 dispose();
});
test('missing and unknown rendered parts, nonlocal transforms and malformed inputs cannot certify clearance',()=>{
 const a=buildCharlestonHarborReview();assert.equal(reviewHarborRoute(a.root,[]).reason,'invalid-route');
 a.root.position.x=1;assert.equal(reviewHarborRoundTrip(a.root).outbound.reason,'nonlocal-review-root');a.root.position.x=0;
 const batch=a.root.children.find(m=>m.userData.semanticNames.includes('shore-rail'));
 batch.userData.semanticNames[0]='unknown-obstacle';assert.equal(measureHarborColliders(a.root).reason,'unclassified-rendered-part');
 a.dispose();assert.equal(reviewHarborRoundTrip(a.root).outbound.reason,'missing-required-rendered-part');
});
