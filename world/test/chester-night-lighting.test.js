import test from 'node:test';
import assert from 'node:assert/strict';
import { AdditiveBlending, Group, Raycaster, Vector3 } from 'three';
import { lightingAtHour } from '../src/world/lighting.js';
import { buildChesterNightLighting, chesterLightingPreset, chesterNightPresentation } from '../src/world/game/chester-night-lighting.js';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';

test('Chester dawn and night add bounded fill; daytime and the sky rig are untouched',()=>{
  for(const hour of [0,5,5.5,6.5,7.5,19,22]){
    const base=lightingAtHour(hour), lit=chesterLightingPreset(base,hour);
    assert.ok(lit.hemiIntensity>base.hemiIntensity && lit.hemiIntensity<base.hemiIntensity+.24);
    assert.ok(lit.ambientIntensity>base.ambientIntensity && lit.ambientIntensity<base.ambientIntensity+.11);
    for(const key of ['sky','fog','moon','moonIntensity','exposure','fogScale','mode'])assert.equal(lit[key],base[key]);
  }
  for(const hour of [9,12,15]){
    const base=lightingAtHour(hour);
    assert.equal(chesterLightingPreset(base,hour),base);
    assert.equal(chesterNightPresentation(hour).glow,0);
  }
  assert.ok(chesterNightPresentation(6.5).hemisphereLift>chesterNightPresentation(22).hemisphereLift);
  assert.deepEqual(chesterNightPresentation(24),chesterNightPresentation(0));
});

test('four practical groups share one tiny falloff, fade out at noon and never block picking',()=>{
  const samples=[];
  const lighting=buildChesterNightLighting({saludaLamp:{x:-161,z:-200},setGlass:n=>samples.push(n)});
  const scene=new Group().add(lighting.root);
  const meshes=lighting.root.children;
  assert.deepEqual(meshes.map(m=>m.name.replace('chester-light-pool-','')),
    ['saluda','second-spin','courthouse','chester-park']);
  let addedLights=0; scene.traverse(node=>{if(node.isLight)addedLights++;});
  assert.equal(addedLights,0);
  assert.ok(meshes.every(m=>m.material.blending===AdditiveBlending&&!m.material.depthWrite&&m.geometry.index.count<=12));
  assert.equal(new Set(meshes.map(m=>m.material.map)).size,1);
  const map=meshes[0].material.map;
  assert.equal(map.image.width*map.image.height,32*32);

  assert.ok(meshes.every(m=>!m.visible));
  lighting.setHour(22);
  assert.ok(meshes.every(m=>m.visible&&m.material.opacity>0&&m.material.opacity<=.46));
  lighting.setHour(22);
  assert.deepEqual(samples,[1]);
  lighting.setHour(6.5);
  assert.ok(meshes.every(m=>m.visible&&m.material.opacity>0&&m.material.opacity<.46));
  scene.updateMatrixWorld(true);
  const ray=new Raycaster(new Vector3(-161,4,-200),new Vector3(0,-1,0));
  assert.deepEqual(ray.intersectObject(lighting.root,true),[]);
  lighting.setHour(12);
  assert.ok(meshes.every(m=>!m.visible&&m.material.opacity===0));
});

test('the actual connected Chester builders expose just one shared local night control in both save frames',()=>{
  for(const streetFrame of [false,true]){
    const {root}=buildConnectedChester({settings:{mobile:true,detail:'low'},streetFrame});
    const named=root.getObjectByName('chester-warm-street-lighting');
    assert.equal(named.children.length,4);
    assert.ok(named.children.every(m=>!m.visible));
    root.userData.chesterNightLighting(6);
    assert.ok(named.children.every(m=>m.visible));
    const glass=root.getObjectByName('chester-downtown-lantern-glass').material;
    const backing=root.getObjectByName('chester-records-vinyl-backing').material;
    assert.ok(glass.emissiveIntensity>.4&&backing.emissiveIntensity>.1);
    root.userData.chesterNightLighting(12);
    assert.ok(named.children.every(m=>!m.visible));
    assert.equal(glass.emissiveIntensity,0);
    assert.equal(backing.emissiveIntensity,0);
  }
});
