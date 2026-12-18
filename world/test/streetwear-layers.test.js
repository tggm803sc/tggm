import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { normalizeDrip,resolveDrip } from '../src/world/avatar/drip.js';
import { createPlayerProfile,defaultAvatarConfig,applyAvatarToSave } from '../src/world/avatar-config.js';
import { createCareerSave,writeSave,loadSave } from '../src/world/save.js';
import { buildStudioCharacter } from '../src/world/game/character-2026.js';
import { mountPlayerDrip } from '../src/world/game/player-drip-mesh.js';
import { applyStarterWardrobe } from '../src/world/game/player-wardrobe.js';
import { installDom } from './fixtures/headless-dom.js';

const kit={top:'uptown-varsity',bottom:'chester-cargo',sneakers:'808-ember',chain:'gold-cuban',
  watch:'808-digital',shades:'amber-shades',headphones:'808-monitors',hat:'chester-cap'};

test('the real career envelope reads every layer on Continue without charging or changing progression',()=>{
  const {profile}=createPlayerProfile({avatar:defaultAvatarConfig(),backgroundId:'graft',careerId:'producer',now:10});
  const original=createCareerSave({profile,now:20}).save;
  const saved=applyAvatarToSave(original,{...original.profile.avatar,drip:{...kit,addWallet:'fake',watch:'808-digital'}});
  assert.equal(saved.ok,true);
  const mem=new Map(),store={getItem:key=>mem.get(key),setItem:(key,value)=>mem.set(key,value)};
  assert.equal(writeSave(saved.save,store).ok,true);
  const existing=loadSave('slot-1',store);
  assert.equal(existing.ok,true);
  assert.deepEqual(existing.save.profile.avatar.drip,normalizeDrip(kit));
  assert.equal(existing.save.profile.cash,original.profile.cash);
  assert.deepEqual(existing.save.progress,original.progress);
  assert.equal(normalizeDrip({bottom:'url',watch:'prototype',headphones:'not-owned'}).watch,'none');
  assert.equal(original.profile.avatar.drip,undefined);
});

test('licensed watch, cargo pockets, Cuban, shades, headwear and headphones each follow their assigned bones',()=>{
  const group=new THREE.Group(),cm=new THREE.Group();
  cm.scale.setScalar(.01);group.add(cm);
  for(const [name,x,y,z] of [['Head',-1,165,-2],['Spine',0,114,0],['LeftHand',35,92,3],
      ['LeftUpLeg',10,88,-3],['RightUpLeg',-10,88,-3]]){
    const joint=new THREE.Bone();
    joint.name=name;joint.position.set(x,y,z);cm.add(joint);
  }
  const fitted=mountPlayerDrip(group,resolveDrip(kit));
  const part=(suffix)=>fitted.meshes.find(mesh=>mesh.name==='player-drip-'+suffix);
  for(const [suffix,bone] of [['watch-dial','LeftHand'],['cuban-links','Spine'],['shades-lenses','Head'],['headphones','Head'],
    ['hat','Head'],['cargo-LeftUpLeg','LeftUpLeg'],['cargo-RightUpLeg','RightUpLeg']]){
    assert.equal(part(suffix)?.parent.name,bone,suffix);
    assert.ok(part(suffix).geometry.getAttribute('position').count>3,suffix);
  }
  assert.ok(fitted.meshes.length<=15,'batched accessory draw limit');
  const watch=part('watch-dial');
  const before=watch.getWorldPosition(new THREE.Vector3());
  group.getObjectByName('LeftHand').position.x+=5;
  const after=watch.getWorldPosition(new THREE.Vector3());
  assert.ok(Math.abs(after.x-before.x-.05)<1e-6);
  fitted.dispose();
  assert.equal(fitted.meshes.length,0);
  assert.equal(watch.parent,null);
});

test('shorts material is constrained to the licensed figure and procedural calves use the real skin material',()=>{
  const src=new THREE.MeshStandardMaterial({map:new THREE.Texture()});
  const actor=new THREE.SkinnedMesh(new THREE.BufferGeometry(),src);
  const [wear]=applyStarterWardrobe(actor,{top:'#202123',bottom:'#353637'},{},
    resolveDrip({...kit,bottom:'uptown-shorts'}),'#9d6149');
  const shader={vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <map_fragment>',uniforms:{}};
  wear.onBeforeCompile(shader);
  assert.equal(wear.map,src.map);
  assert.equal(shader.uniforms.tggIsShorts.value,1);
  assert.equal(shader.uniforms.tggShortsSkin.value.getHexString(),'9d6149');
  assert.match(shader.fragmentShader,/float shortsBelowHem = pantsBand/);
  assert.equal(shader.uniforms.tggSneaker.value.getHexString(),'a83e28');
  const dom=installDom();
  try{
    const defaultPlayer=defaultAvatarConfig();
    const shorts=buildStudioCharacter({...defaultPlayer,drip:{...kit,bottom:'uptown-shorts'}},{detail:'mobile'});
    const cargo=buildStudioCharacter({...defaultPlayer,drip:kit},{detail:'mobile'});
    const leftShin=shorts.getObjectByName('garment-trouser-shin-left');
    const leftThigh=shorts.getObjectByName('garment-trouser-thigh-left');
    assert.notEqual(leftShin.material,leftThigh.material);
    assert.equal(shorts.getObjectByName('garment-shoe-sole-left').material.color.getHexString(),'f2e4be');
    assert.ok(cargo.getObjectByName('garment-cargo-pocket'));
    assert.equal(cargo.getObjectByName('garment-trouser-shin-left').material.color.getHexString(),'5b5844');
  }finally{dom.restore();}
});
