import test from 'node:test';
import assert from 'node:assert/strict';
import { FACE_RIG_CONTROLS } from '../src/world/avatar-config.js';
import { normalizeDrip } from '../src/world/avatar/drip.js';
import { buildUniverseProfile, downloadUniverseProfile, validateUniverseProfile,
  UNIVERSE_PROFILE_FILENAME, UNIVERSE_PROFILE_FORMAT, UNIVERSE_PROFILE_VERSION } from '../src/world/universe-profile-export.js';

const marker='PRIVATE_USER_241';
const data=()=>({
  revision:641,token:marker,slot:marker,
  profile:{id:marker,name:marker,cash:4261,email:marker,avatar:{
    identityId:marker,photo:'data:image/png;base64,'+marker,faceLandmarks:[{x:31,y:27}],outfit:'studio',castOutfit:'male-hoodie',accessory:'chain',
    skin:'mahogany',hair:'locs',hairColor:'black',facialHair:'goatee',brow:marker,
    heightScale:1.12,wingspanScale:.91,muscleDefinition:7,buildScale:1.017,
    jawWidth:1.14,faceRig:{jawWidth:1.093,cheek:9,chinWidth:0,noseLength:NaN,hairline:.327,eyeSize:'https://example.invalid/'+marker,
      arbitraryCameraSecret:marker},drip:{top:'808-bomber',chain:'gold-rope',sneakers:'808-trainers',hat:'https://example.invalid/'+marker},
  }},
  world:{garage:{activeVehicleId:'family-sedan',vehicles:[
    {id:'family-sedan',name:marker,plate:marker,paint:'#6e2a2e',rim:'bronze',tuning:{ecu:'touring-ecu',secret:marker},fuel:88,condition:92},
    {id:'cargo-van',paint:'data:'+marker,rim:marker,tuning:{ecu:marker}},
    {id:'family-sedan',paint:'teal'},{id:'https://example.invalid/'+marker},
    {id:'__proto__'},null,
  ]},stock:[{id:'performance-sedan'}],career:marker},settings:marker,
});
test('strict versioned whitelist exports normalized rig, equipped wardrobe and actually owned models only',()=>{
  const save=data(),before=JSON.stringify(save),payload=buildUniverseProfile(save);
  assert.equal(payload.format,UNIVERSE_PROFILE_FORMAT);
  assert.equal(payload.version,UNIVERSE_PROFILE_VERSION);
  assert.deepEqual(Object.keys(payload.appearance.faceRig),Object.keys(FACE_RIG_CONTROLS));
  assert.deepEqual(Object.fromEntries(['jawWidth','cheek','chinWidth','noseLength','hairline','eyeSize'].map(k=>[k,payload.appearance.faceRig[k]])),
    {jawWidth:1.09,cheek:1.3,chinWidth:.8,noseLength:1,hairline:.33,eyeSize:1});
  assert.deepEqual(payload.appearance.styleIds,{face:null,brow:null,eyes:null,facialHair:'goatee',skinFinish:null,
    skin:'mahogany',hair:'locs',hairColor:'black',bodyType:null});
  assert.deepEqual(payload.appearance.body,{heightScale:1.12,wingspanScale:.91,muscleDefinition:1,buildScale:1.02});
  assert.deepEqual(payload.outfit,{presetId:'studio',modularId:'male-hoodie',accessoryId:'chain',
    equipped:{...normalizeDrip(),top:'808-bomber',chain:'gold-rope',sneakers:'808-trainers'}});
  assert.deepEqual(payload.garage,{activeModelId:'family-sedan',vehicles:[
    {modelId:'family-sedan',paintId:'oxblood',rimId:'bronze',tuneId:'touring-ecu'},
    {modelId:'cargo-van',paintId:null,rimId:null,tuneId:null},
  ]});
  const exported=JSON.stringify(payload);
  assert.ok(!exported.includes(marker));
  assert.ok(!/(https?:|data:|landmark|identityId|cash|condition|fuel|plate|slot|revision)/i.test(exported));
  assert.equal(before,JSON.stringify(save));
  assert.equal(validateUniverseProfile(JSON.parse(exported)),true);
});

test('legacy absent garage invents no ownership; unknown or inherited fields are not exported',()=>{
  const avatar=Object.create({outfit:'studio',faceRig:{jawWidth:1.12}});
  Object.assign(avatar,{castOutfit:marker,accessory:marker,drip:Object.create({top:'808-bomber'})});
  const payload=buildUniverseProfile({profile:{avatar}});
  assert.equal(payload.outfit.presetId,null);
  assert.equal(payload.outfit.modularId,null);
  assert.equal(payload.outfit.equipped.top,'original');
  assert.deepEqual(payload.garage,{activeModelId:null,vehicles:[]});
  assert.equal(payload.appearance.faceRig.jawWidth,1);
  assert.throws(()=>buildUniverseProfile(null),/saved avatar/);
});

test('import reference validator rejects unknown keys, unsupported version, duplicate IDs and out-of-range sliders',()=>{
  const payload=buildUniverseProfile(data());
  for(const tamper of [
    p=>p.version++,
    p=>p.appearance.faceRig.faceLandmarks=[],
    p=>p.appearance.styleIds.skin='raw-color-or-photo',
    p=>p.appearance.faceRig.jawWidth=1.202,
    p=>p.appearance.body.heightScale=1.501,
    p=>p.outfit.equipped.top='/Game/Arbitrary',
    p=>p.garage.activeModelId='performance-sedan',
    p=>p.garage.vehicles.push({...p.garage.vehicles[0]}),
    p=>p.garage.vehicles[0].assetPath='/Game/Arbitrary',
  ]) {
    const copy=structuredClone(payload);tamper(copy);
    assert.equal(validateUniverseProfile(copy),false);
  }
});

test('explicit click downloads a typed JSON Blob via a transient URL, with no network or persistence',async()=>{
  const events=[];let blob;
  const anchor={ click(){events.push('click');}, remove(){events.push('remove');} };
  const browser={
    Blob,URL:{createObjectURL(value){blob=value;return 'blob:test';},revokeObjectURL(value){events.push(value);}},
    document:{createElement(name){assert.equal(name,'a');return anchor;},body:{appendChild(value){assert.equal(value,anchor);events.push('append');}}},
    setTimeout(fn,ms){assert.ok(ms>=1000);events.push('defer');fn();},
    get fetch(){throw new Error('No network');},get localStorage(){throw new Error('No save writes');},
  };
  const payload=downloadUniverseProfile(data(),browser);
  assert.equal(anchor.download,UNIVERSE_PROFILE_FILENAME);
  assert.equal(anchor.href,'blob:test');
  assert.ok(blob.type.startsWith('application/json'));
  assert.deepEqual(JSON.parse(await blob.text()),payload);
  assert.deepEqual(events,['append','click','remove','defer','blob:test']);
  assert.throws(()=>downloadUniverseProfile(data(),{}),/cannot download/);
});
