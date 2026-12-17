import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import { createHouseholdVisual, HOUSEHOLD_CAST } from '../src/world/game/household-cast.js';
import { householdSmoothGeometry, sculptHouseholdHead } from '../src/world/game/household-visual-finish.js';

globalThis.ProgressEvent ??= class {};

async function resource(outfit){
  const b=await readFile(new URL('../src/world/assets/characters/cast/'+outfit+'.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
  scene.updateMatrixWorld(true);
  const idle=new THREE.AnimationClip('Idle',1,[]);
  const talk=new THREE.AnimationClip('Interact',1,[]);
  return { scene, roleClip:role=>role==='talk'?talk:idle };
}

for(const [id,spec] of Object.entries(HOUSEHOLD_CAST)){
  test(id+' shading keeps original rig weights and bounds',async()=>{
    const r=await resource(spec.outfit);
    const visual=createHouseholdVisual(id,{fallback:new THREE.Group(),load:async()=>r});
    visual.root.position.set(3,0,2);
    try{
      assert.equal(await visual.ready,true);
      assert.equal(visual.status,'authored');
      const src=r.scene.getObjectByName('Head');
      const head=visual.root.getObjectByName('Head');
      assert.ok(src.isBone && head.isBone && src!==head);
      assert.deepEqual(visual.root.position.toArray(),[3,0,2]);
      let face=null;
      visual.root.traverse(o=>{
        if(o.isSkinnedMesh&&o.material.name==='Skin'&&/_Head$/.test(o.parent.name))face=o;
      });
      assert.ok(face);
      const original=r.scene.getObjectByName(face.name).geometry;
      assert.notEqual(face.geometry,original);
      assert.equal(face.geometry,sculptHouseholdHead(householdSmoothGeometry(original,'head-skin')));
      assert.equal(face.geometry.index.count,original.index.count*4);
      const originalCount=original.getAttribute('position').count;
      for(const field of ['position','uv','skinWeight','skinIndex']){
        const o=original.getAttribute(field), a=face.geometry.getAttribute(field);
        if(!o){assert.equal(a,undefined);continue;}
        assert.ok(a.count>o.count);
        for(let i=0;i<o.count;i++){
          assert.ok(Math.abs(a.getX(i)-o.getX(i))<1e-6);
          assert.ok(Math.abs(a.getY(i)-o.getY(i))<1e-6);
        }
      }
      const skinWeight=face.geometry.getAttribute('skinWeight');
      for(let i=originalCount;i<skinWeight.count;i++){
        assert.ok(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i)-1)<.002);
      }
      assert.ok(face.material.vertexColors);
      const normals=face.geometry.getAttribute('normal');
      const before=original.getAttribute('normal');
      let changed=0;
      for(let i=0;i<normals.count;i++){
        const x=normals.getX(i),y=normals.getY(i),z=normals.getZ(i);
        assert.ok(Math.abs(Math.hypot(x,y,z)-1)<.002);
        if(i<before.count&&Math.hypot(x-before.getX(i),y-before.getY(i),z-before.getZ(i))>.015)changed++;
      }
      assert.ok(changed>before.count*.08,`shape shading only changed on ${changed} vertices`);
      const aroundEyes = [];
      visual.root.traverse(o=>{
        if(o.isSkinnedMesh&&/_Head$/.test(o.parent.name)&&/^(Eye|Brown|Eyebrows|Hair_Brown)$/.test(o.material.name))aroundEyes.push(o);
      });
      assert.equal(aroundEyes.length,2,'use the separately-authored eyes and brows');
      for(const part of aroundEyes){
        const originalPart=r.scene.getObjectByName(part.name).geometry;
        assert.equal(part.geometry.index.count,originalPart.index.count*4);
        const weights=part.geometry.getAttribute('skinWeight');
        for(let i=0;i<weights.count;i++)assert.ok(Math.abs(
          weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i)-1
        )<.002);
      }
      let hands;
      visual.root.traverse(o=>{
        if(o.isSkinnedMesh&&o.material.name==='Skin'&&/_Body$/.test(o.parent.name))hands=o;
      });
      assert.ok(hands);
      const beforeHands=r.scene.getObjectByName(hands.name).geometry;
      const fp=hands.geometry.getAttribute('position'), op=beforeHands.getAttribute('position');
      assert.notEqual(fp,op);
      assert.equal(hands.geometry.index,beforeHands.index);
      assert.equal(hands.geometry.getAttribute('skinWeight'),beforeHands.getAttribute('skinWeight'));
      assert.equal(hands.geometry.getAttribute('skinIndex'),beforeHands.getAttribute('skinIndex'));
      let handChanges=0;
      for(let i=0;i<fp.count;i++){
        const delta=Math.hypot(fp.getX(i)-op.getX(i),fp.getY(i)-op.getY(i),fp.getZ(i)-op.getZ(i));
        assert.ok(delta<.01201);
        if(Math.abs(op.getX(i))<=.74)assert.ok(delta<1e-7,'no visible wrist seam or body movement');
        else if(delta>.001)handChanges++;
      }
      assert.ok(handChanges>=50,'necessary finger and palm geometry actually changes');
      const hair=head.getObjectByName('stackhouse-nia-coils');
      if(id==='nia-stackhouse'){
        assert.ok(hair?.isMesh && hair.parent===head);
        assert.ok(hair.geometry.index.count/3 < 2750,'replacement hair stays near the authored triangle budget');
        const alternate=visual.root.getObjectByProperty('name','Cube031_1');
        assert.equal(alternate.visible,false);
        assert.equal(r.scene.getObjectByName(alternate.name).visible,true);
      }else assert.equal(hair,undefined);
      assert.equal(visual.update(1/60,true),true);
      assert.equal(visual.update(1/60,false),true);
    }finally{visual.dispose();}
    assert.equal(visual.root.children.length,0);
  });
}
