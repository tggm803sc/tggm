import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildHomeDetailPalette, mapHomeDetailUVs } from '../src/world/game/home-surface-detail.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';

test('four small original surface recipes are deterministic, shared only within their scene and fully opaque', () => {
  const materials = buildHomeDetailPalette(), another = buildHomeDetailPalette(), maps = new Set();
  for(const kind of ['plaster','walnut','upholstery','quartz']){
    const one=materials(kind,'plaster'), two=materials(kind,'plaster'), three=another(kind,'plaster');
    assert.notEqual(one,two);
    assert.equal(one.map,two.map); assert.equal(one.roughnessMap,two.roughnessMap);
    for(const [a,b] of [[one.map,three.map],[one.roughnessMap,three.roughnessMap]]){
      assert.notEqual(a,b); assert.deepEqual(a.image.data,b.image.data);
      assert.equal(a.image.width,128); assert.equal(a.image.height,128);
      assert.equal(a.wrapS,THREE.RepeatWrapping); assert.equal(a.wrapT,THREE.RepeatWrapping);
      assert.ok(a.generateMipmaps);
      const range=new Set();
      for(let i=0;i<a.image.data.length;i+=4){
        assert.equal(a.image.data[i+3],255); range.add(a.image.data[i]);
      }
      assert.ok(range.size>=5 && Math.max(...range)-Math.min(...range)>=10);
      maps.add(a);
    }
    assert.equal(one.map.colorSpace,THREE.SRGBColorSpace);
    assert.equal(one.roughnessMap.colorSpace,THREE.NoColorSpace);
  }
  assert.equal(maps.size,8);
  assert.equal([...maps].reduce((n,m)=>n+m.image.data.byteLength,0),524288);
});

test('projected room surfaces are meter-scaled, retain positions and normals and match adjacent wall sections', () => {
  const detail=buildHomeDetailPalette(), root=new THREE.Group();
  const mat=detail('plaster','plaster');
  const a=new THREE.Mesh(new THREE.BoxGeometry(2,2,.15),mat);
  const b=new THREE.Mesh(new THREE.BoxGeometry(2,2,.15),mat); b.position.x=2;
  root.add(a,b); const oldPosition=a.geometry.attributes.position.array.slice();
  const oldNormals=a.geometry.attributes.normal.array.slice();
  mapHomeDetailUVs(root);
  assert.deepEqual(a.geometry.attributes.position.array,oldPosition);
  assert.deepEqual(a.geometry.attributes.normal.array,oldNormals);
  const worldPoint=(mesh,i)=>new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,i).applyMatrix4(mesh.matrixWorld);
  const pairs=[]; for(let i=0;i<24;i++)for(let j=0;j<24;j++){
    const n1=a.geometry.attributes.normal.getZ(i), n2=b.geometry.attributes.normal.getZ(j);
    if(n1===1&&n2===1&&worldPoint(a,i).distanceTo(worldPoint(b,j))<1e-5) pairs.push([i,j]);
  }
  assert.ok(pairs.length>=2);
  for(const [i,j] of pairs){
    assert.equal(a.geometry.attributes.uv.getX(i),b.geometry.attributes.uv.getX(j));
    assert.equal(a.geometry.attributes.uv.getY(i),b.geometry.attributes.uv.getY(j));
  }
});

test('finished family home preserves the static mobile budget, original floor and named furnishings', ()=>{
  const home=buildFamilyHome({settings:{dynamicLights:0},includeThresholdView:false});
  const kinds=new Set();
  home.root.traverse(mesh=>{
    if(mesh.isMesh&&mesh.material.userData?.homeSurfaceKind)kinds.add(mesh.material.userData.homeSurfaceKind);
  });
  assert.deepEqual([...kinds].sort(),['plaster','quartz','upholstery','walnut']);
  assert.equal(home.batching.before,1111); // Measured native wing + gallery geometry; existing mobile caps retained.
  assert.equal(home.batching.geometryBytes,1117584);
  assert.ok(home.batching.after<=185,home.batching.after);
  assert.ok(home.root.getObjectByName('floor-sister-bedroom').material.map.name.includes('carpet'));
  for(const name of ['sofa-seat','family-hall-console','kitchen-countertop','family-living-ceiling-fan'])
    assert.ok(home.root.getObjectByName(name),name);
});

test('bedroom textiles and timber reuse the same four map pairs without fabric on painted casework', ()=>{
  const home=buildFamilyHome({settings:{dynamicLights:0},includeThresholdView:false});
  const matOf=name=>{
    let mesh=home.root.getObjectByName(name);
    assert.ok(mesh,name);
    if(mesh.userData.mergedInto)mesh=home.root.getObjectByName(mesh.userData.mergedInto);
    assert.ok(mesh.isMesh,name);
    return mesh.material;
  };
  const woven=matOf('sofa-seat').map;
  for(const name of ['bed-mattress','bed-duvet','bed-headboard','bed-pillow']){
    assert.equal(matOf(name).map,woven,name);
  }
  const grain=matOf('coffee-table-top').map;
  for(const name of ['bed-platform','parents-bedroom-bed','sister-bedroom-bed','sister-bedroom-wardrobe','sister-bedroom-dresser']){
    assert.equal(matOf(name).map,grain,name);
  }
  // Named props after the real scene batch plus surviving material colors
  // verify the sister’s bedding, warm throw and painted casework separation.
  const shared=new Set(), inspected=new Map();
  home.root.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.material?.color)return;
    const key=mesh.material.color.getHexString();
    if(mesh.material.userData.homeSurfaceKind){
      shared.add(mesh.material.map);
      shared.add(mesh.material.roughnessMap);
    }
    if(['627b77','c49986','82918b','e4dfd2'].includes(key)){
      assert.ok(!inspected.has(key)||inspected.get(key)===mesh.material.userData.homeSurfaceKind,key);
      inspected.set(key,mesh.material.userData.homeSurfaceKind);
    }
  });
  assert.deepEqual([...inspected.entries()].sort(),[
    ['627b77','upholstery'],['82918b','plaster'],['c49986','upholstery'],['e4dfd2',undefined],
  ]);
  assert.equal(shared.size,8,'same maps as the living and kitchen surfaces');
  assert.equal(home.batching.after,185);
  assert.equal(home.batching.before,1111); // Measured native wing + gallery geometry; existing mobile caps retained.
  assert.equal(home.batching.geometryBytes,1117584);
});


test('bathroom fixtures share the original texture palette and remain within the established footprint', () => {
  const home=buildFamilyHome({settings:{dynamicLights:0},includeThresholdView:false});
  const screen=home.root.getObjectByName('family-shower-glass');
  assert.ok(screen?.isMesh && screen.material.transparent);
  assert.equal(screen.material.opacity,.78);
  assert.equal(screen.material.metalness,.05);
  const matOf=name=>{
    let mesh=home.root.getObjectByName(name);
    assert.ok(mesh,name);
    if(mesh.userData.mergedInto)mesh=home.root.getObjectByName(mesh.userData.mergedInto);
    return mesh.material;
  };
  assert.equal(matOf('vanity-cabinet').map,matOf('coffee-table-top').map);
  assert.equal(matOf('vanity-counter').map,matOf('kitchen-countertop').map);
  assert.deepEqual(home.colliders.find(c=>c.tag==='sink'),{minX:-6.05,maxX:-5.15,minZ:.85,maxZ:1.35,tag:'sink'});
  assert.deepEqual(home.colliders.find(c=>c.tag==='shower-privacy-screen'),{minX:-8.65,maxX:-7.15,minZ:2.03,maxZ:2.07,minY:.12,maxY:2.12,tag:'shower-privacy-screen'});
  assert.equal(home.grounds.find(c=>c.tag==='family-bath-shower-tray')?.top,.12);
  assert.ok(!home.colliders.some(c=>c.tag==='shower'),'tray is a walkable raised surface, not a sealed room obstacle');
  assert.equal(home.batching.after,185);
  assert.ok(home.batching.geometryBytes<=1125648);
});
