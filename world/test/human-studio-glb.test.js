import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStudioCharacter } from '../src/world/game/character-2026.js';
import { defaultAvatarConfig } from '../src/world/avatar-config.js';
import { exportHumanGLB, inspectHumanGLB, portableHumanLook, MAX_HUMAN_GLB_BYTES } from '../src/world/avatar/human-glb.js';

function mockGLB(change=()=>{}) {
  const doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],
    nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],
    accessors:[{bufferView:0,componentType:5126,type:'VEC3',count:3}],bufferViews:[{buffer:0,byteLength:36}],buffers:[{byteLength:36}]};
  change(doc);
  const json=new TextEncoder().encode(JSON.stringify(doc));
  const size=(json.length+3)&~3;
  const data=new ArrayBuffer(28+size+36), v=new DataView(data), bytes=new Uint8Array(data);
  for(const [at,value] of [[0,0x46546c67],[4,2],[8,data.byteLength],[12,size],[16,0x4e4f534a],
    [20+size,36],[24+size,0x004e4942]])v.setUint32(at,value,true);
  bytes.fill(32,20,20+size);bytes.set(json,20);
  return data;
}

test('portable appearance round-trips proportions and outfit without player identity or other career data',()=>{
  const look=portableHumanLook({...defaultAvatarConfig(),name:'Real user name',
    heightScale:1.14, buildScale:.93, cash:1000, faceRig:{jawWidth:1.1,browRidge:1.26,cheek:1.19,noseWidth:1.05,lipThickness:1.16},
    drip:{hair:'ponytail'}});
  const clean=inspectHumanGLB(mockGLB(d=>{
    d.asset.generator='TGG Human Studio';
    d.nodes[0].extras={tggHumanStudio:{version:1,look}};
  })).look;
  assert.deepEqual(clean,look);
  assert.equal(clean.faceRig.browRidge,1.26);
  assert.equal(clean.drip.hair,'ponytail');
  for(const key of ['name','cash','identityId','bodySource','careerId'])assert.equal(clean[key],undefined);
});

test('valid external mesh remains static preview data with no editable TGG look',()=>{
  const result=inspectHumanGLB(mockGLB());
  assert.equal(result.look,null);
  assert.equal(result.triangles,1);
});

test('rejects remote buffers/images, cyclic or unreferenced nodes, empty scene and huge decoded payloads',()=>{
  for(const change of [
    d=>{d.buffers[0].uri='https://example.com/private.bin';},
    d=>{d.images=[{uri:'data:image/png;base64,test'}];},
    d=>{d.extensionsUsed=['KHR_draco_mesh_compression'];},
    d=>{d.nodes[0].extensions={EXT_mesh_gpu_instancing:{attributes:{TRANSLATION:0}}};},
    d=>{d.nodes[0].children=[0];},
    d=>{d.nodes.push({});},
    d=>{d.scenes[0].nodes=[];},
    d=>{d.accessors[0].count=800000;},
    d=>{d.bufferViews[0].byteLength=200000;},
    d=>{d.images=[{bufferView:0,mimeType:'image/png'}];},
    d=>{d.nodes[0].scale=[101,1,1];},
    d=>{d.nodes[0].camera=0;},
  ])assert.throws(()=>inspectHumanGLB(mockGLB(change)));
  assert.throws(()=>inspectHumanGLB(new ArrayBuffer(MAX_HUMAN_GLB_BYTES+1)));
});

test('the opt-in sculpt has Physical skin, a wet eye finish and layered hairstyles with mobile fallback',()=>{
  const look={...defaultAvatarConfig(),drip:{hair:'ponytail'}};
  const desktop=buildStudioCharacter(look,{physicalSkin:true});
  const mobile=buildStudioCharacter(look,{physicalSkin:true,detail:'mobile'});
  assert.equal(desktop.getObjectByName('studio-skull').material.isMeshPhysicalMaterial,true);
  assert.equal(mobile.getObjectByName('studio-skull').material.isMeshPhysicalMaterial,undefined);
  const count=(root,name)=>root.getObjectByName(name).geometry.getAttribute('position').count;
  assert.ok(count(mobile,'avatar-groom-hair-ponytail')<count(desktop,'avatar-groom-hair-ponytail'));
  let wet=false;
  desktop.traverse(node=>{if(node.material?.ior===1.376&&node.material.clearcoat>=.8)wet=true;});
  assert.equal(wet,true);
});


test('the standard hair clumps export as portable triangles while imported GPU instancing remains disallowed',async()=>{
  const old=globalThis.FileReader;
  globalThis.FileReader=class {
    readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onloadend?.();});}
  };
  try {
    const source={...defaultAvatarConfig(),faceRig:{jawWidth:1.17}};
    const info=inspectHumanGLB(await exportHumanGLB(source));
    assert.equal(info.look.faceRig.jawWidth,1.17);
    assert.ok(info.triangles>10000&&info.triangles<90000);
    assert.ok(!info.doc.extensionsUsed.includes('EXT_mesh_gpu_instancing'));
  } finally {
    if(old)globalThis.FileReader=old;
    else delete globalThis.FileReader;
  }
});
