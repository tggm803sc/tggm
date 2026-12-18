import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {avatarBodyFit,courtBodyBenefits,resolveBodySculpt} from '../src/world/avatar/body-sculpt.js';
import {applyAvatarToSave,createPlayerProfile,defaultAvatarConfig,validateAvatarConfig} from '../src/world/avatar-config.js';
import {createCareerSave,loadSave,writeSave} from '../src/world/save.js';
import {buildStudioCharacter} from '../src/world/game/character-2026.js';
import {applyAuthoredBodySculpt,retargetAuthoredArmClip,sculptCasualMuscleDefinition} from '../src/world/game/avatar-body-fit.js';
import {createPlayerIdentityFigure,PLAYER_IDENTITY} from '../src/world/game/player-identity.js';
import {createStreetballGame,stepStreetballGame} from '../src/world/streetball.js';

async function glbData(asset){
  const glb=await readFile(new URL('../src/world/assets/characters/identity/'+asset+'.glb',import.meta.url));
  const length=glb.readUInt32LE(12),doc=JSON.parse(glb.subarray(20,20+length));
  function attr(id){
    const a=doc.accessors[id],b=doc.bufferViews[a.bufferView];
    const width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
    const [T,read]={5121:[Uint8Array,'readUInt8'],5123:[Uint16Array,'readUInt16LE'],
      5125:[Uint32Array,'readUInt32LE'],5126:[Float32Array,'readFloatLE']}[a.componentType];
    const data=new T(a.count*width),bytes=T.BYTES_PER_ELEMENT;
    const base=28+length+(b.byteOffset??0)+(a.byteOffset??0);
    for(let i=0;i<a.count;i++)for(let j=0;j<width;j++)
      data[i*width+j]=glb[read](base+i*(b.byteStride??width*bytes)+j*bytes);
    return new THREE.BufferAttribute(data,width,a.normalized??false);
  }
  const primitive=doc.meshes[0].primitives[0];
  const geo=new THREE.BufferGeometry().setIndex(attr(primitive.indices));
  for(const [key,name] of Object.entries({POSITION:'position',NORMAL:'normal',JOINTS_0:'skinIndex',WEIGHTS_0:'skinWeight',TEXCOORD_0:'uv'}))
    geo.setAttribute(name,attr(primitive.attributes[key]));
  const animation=doc.animations.find(clip=>clip.name==='walk');
  const tracks=animation.channels.filter(row=>row.target.path==='translation'&&
    /^(?:LeftForeArm|RightHand|Hips|RightFoot)$/.test(doc.nodes[row.target.node].name)).map(row=>{
    const sample=animation.samplers[row.sampler];
    return new THREE.VectorKeyframeTrack(doc.nodes[row.target.node].name+'.position',attr(sample.input).array,attr(sample.output).array);
  });
  return {geo,clip:new THREE.AnimationClip('authored walk',-1,tracks)};
}

const tipped={heightScale:1.15,buildScale:1.13,wingspanScale:1.1,muscleDefinition:1};

test('all four controls survive normal career Continue, validate cleanly, and preserve an existing wardrobe-only edit',()=>{
  const avatar=defaultAvatarConfig({name:'Jordan',...tipped});
  const old=defaultAvatarConfig({name:'Jordan'});
  delete old.wingspanScale; delete old.muscleDefinition;
  assert.equal(validateAvatarConfig(old).ok,true);
  assert.deepEqual(resolveBodySculpt(old),{heightScale:1,wingspanScale:1,muscleDefinition:.5,buildScale:1});
  assert.equal(validateAvatarConfig({...avatar,wingspanScale:5}).ok,false);
  assert.equal(validateAvatarConfig({...avatar,muscleDefinition:false}).ok,false);
  const profile=createPlayerProfile({avatar,backgroundId:'graft',careerId:'artist',now:21}).profile;
  let save=createCareerSave({profile,now:22}).save;
  const wardrobe={...profile.avatar,outfit:'street'};
  delete wardrobe.wingspanScale;delete wardrobe.muscleDefinition;
  save=applyAvatarToSave(save,wardrobe).save;
  const storage=new Map();
  const adapter={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)};
  assert.equal(writeSave(save,adapter).ok,true);
  assert.deepEqual(resolveBodySculpt(loadSave(save.slot,adapter).save.profile.avatar),tipped);
});

for(const asset of ['casual-man-rigged','casual-man-mobile']){
  test(asset+' actually changes anatomy geometry and arm keyframes without modifying art, skinning or lower-body tracks',async()=>{
    const {geo,clip}=await glbData(asset);
    const p=geo.getAttribute('position'),source=Float32Array.from(p.array);
    const shape=sculptCasualMuscleDefinition(geo,1);
    assert.notEqual(shape,geo,'not merely a color, outline or overall scale');
    assert.equal(sculptCasualMuscleDefinition(geo,.5),geo);
    for(const id of ['skinWeight','skinIndex','uv'])assert.deepEqual(shape.getAttribute(id).array,geo.getAttribute(id).array);
    assert.deepEqual(shape.index.array,geo.index.array);
    assert.deepEqual(geo.getAttribute('position').array,source);
    let moved=0;
    const q=shape.getAttribute('position');
    for(let i=0;i<p.count;i++){
      const diff=Math.hypot(p.getX(i)-q.getX(i),p.getY(i)-q.getY(i),p.getZ(i)-q.getZ(i));
      if(diff>.002)moved++;
      if(p.getY(i)<1.13||p.getY(i)>1.56)assert.equal(diff,0);
      assert.ok(diff<.043,'bounded contour');
    }
    assert.ok(moved>35,moved);
    const changed=retargetAuthoredArmClip(clip,1.1);
    assert.notEqual(changed,clip);
    assert.equal(retargetAuthoredArmClip(clip,1),clip);
    assert.equal(changed.duration,clip.duration);
    for(const old of clip.tracks){
      const next=changed.tracks.find(row=>row.name===old.name);
      assert.deepEqual(next.times,old.times);
      if(/^(?:LeftForeArm|RightHand)/.test(old.name)){
        const j=old.values.findIndex(v=>Math.abs(v)>.02);
        assert.ok(j>=0);
        assert.ok(Math.abs(next.values[j]/old.values[j]-1.1)<.00001);
      }else assert.deepEqual(next.values,old.values);
    }
  });
}

test('authored clone animates physically longer arms, resets the cabin reach and returns to a sculpted standing fit',()=>{
  const model=new THREE.Group();
  const hip=new THREE.Bone();hip.name='Hips';
  const arm=new THREE.Bone();arm.name='LeftForeArm';
  const hand=new THREE.Bone();hand.name='LeftHand';
  hip.add(arm);arm.add(hand);model.add(hip);
  const tracks=[new THREE.VectorKeyframeTrack('LeftForeArm.position',[0,1],[0,.26,0,0,.26,0]),
    new THREE.VectorKeyframeTrack('LeftHand.position',[0,1],[0,.25,0,0,.25,0])];
  const idle=new THREE.AnimationClip('native idle',1,tracks);
  const drive=new THREE.AnimationClip('native sit',1,tracks);
  const fig=createPlayerIdentityFigure({resource:{id:PLAYER_IDENTITY.id,scene:model,scale:1,
    roleClip:role=>({idle,sit:drive})[role]},avatar:defaultAvatarConfig(tipped)});
  const bone=()=>fig.model.getObjectByName('LeftHand').position.y;
  fig.mixer.update(.2);
  assert.ok(bone()>.273&&bone()<.276);
  assert.equal(fig.bodySculpt.wingRetarget,true);
  assert.equal(fig.lod.scale.y,1.15);
  assert.equal(applyAuthoredBodySculpt(fig,tipped,{seated:true}).wingspanScale,1);
  fig.setRole('sit',{fade:0});fig.mixer.update(.2);
  assert.equal(bone(),.25);
  assert.equal(fig.bodySculpt.wingRetarget,false);
  assert.deepEqual(fig.lod.scale.toArray(),[1.055,1.025,1.055]);
  assert.equal(avatarBodyFit(tipped).heightScale,1.15);
  applyAuthoredBodySculpt(fig,tipped);fig.setRole('idle',{fade:0});fig.mixer.update(.2);
  assert.ok(bone()>.273&&bone()<.276);
  assert.deepEqual(fig.lod.scale.toArray(),[1.13,1.15,1.13]);
  assert.equal(model.getObjectByName('LeftHand').position.y,0,'no shared rig mutation');
  fig.dispose();
});

test('procedural preview stretches actual arm pivots and adds definition without resetting height or build',()=>{
  const low=buildStudioCharacter(defaultAvatarConfig({wingspanScale:.9,muscleDefinition:0}));
  const high=buildStudioCharacter(defaultAvatarConfig({wingspanScale:1.1,muscleDefinition:1}));
  assert.ok(Math.abs(high.userData.rig.elbows[0].position.y) > Math.abs(low.userData.rig.elbows[0].position.y));
  const a=low.getObjectByName('studio-torso-shell').geometry.attributes.position.array;
  const b=high.getObjectByName('studio-torso-shell').geometry.attributes.position.array;
  assert.notDeepEqual(a,b);
  assert.equal(low.userData.rig.height,high.userData.rig.height);
});

test('fit has a bounded native free-pickup reach and recovery effect, not a paid-game advantage',()=>{
  const draft=courtBodyBenefits(tipped);
  assert.ok(draft.reach>0&&draft.reach<=.045);
  assert.ok(draft.recovery>0&&draft.recovery<=.025);
  assert.deepEqual(courtBodyBenefits(tipped,{paid:true}),{reach:0,recovery:0});
  const match=(body={})=>{
    const game=createStreetballGame({courtId:'chester',seed:1,bodyReach:body.reach,bodyRecovery:body.recovery});
    const home=game.actors.find(row=>row.id==='jordan'),away=game.actors.find(row=>row.id==='away-0');
    Object.assign(home,{x:0,z:0});Object.assign(away,{x:1.18,z:0});
    game.possession='away';game.ball.ownerId=away.id;game.stamina=.5;
    return stepStreetballGame(game,{steal:true},.017);
  };
  const neutral=match();
  const reached=match(draft);
  assert.equal(neutral.stats.steals,0);
  assert.equal(reached.stats.steals,1);
  assert.ok(reached.stamina>neutral.stamina);
});
