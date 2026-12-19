import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {finishAuthoredCastFigure,fitModularCastGeometry,modularCastSurface,starterVisualZones}
  from '../src/world/game/cast-visual-finish.js';
import {applyStarterWardrobe} from '../src/world/game/player-wardrobe.js';
import {defaultAvatarConfig} from '../src/world/avatar-config.js';
import {buildStudioCharacter} from '../src/world/game/character-2026.js';
import {buildAvatarHair} from '../src/world/game/avatar-grooming-mesh.js';

async function castAsset(id){
  const bin=await readFile(new URL('../src/world/assets/characters/cast/'+id+'.glb',import.meta.url));
  const jsonSize=bin.readUInt32LE(12), data=JSON.parse(bin.subarray(20,20+jsonSize));
  function load(index){
    const a=data.accessors[index],v=data.bufferViews[a.bufferView], n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
    const [Type,read]={
      5120:[Int8Array,'readInt8'],5121:[Uint8Array,'readUInt8'],5122:[Int16Array,'readInt16LE'],
      5123:[Uint16Array,'readUInt16LE'],5125:[Uint32Array,'readUInt32LE'],5126:[Float32Array,'readFloatLE'],
    }[a.componentType];
    const stride=v.byteStride??n*Type.BYTES_PER_ELEMENT;
    const bytes=28+jsonSize+(v.byteOffset??0)+(a.byteOffset??0);
    const array=new Type(a.count*n);
    for(let i=0;i<a.count;i++)for(let j=0;j<n;j++)array[i*n+j]=bin[read](bytes+i*stride+j*Type.BYTES_PER_ELEMENT);
    return new T.BufferAttribute(array,n,!!a.normalized);
  }
  const root=new T.Group(), originals=[];
  for(const n of data.nodes.filter(n=>n.mesh!=null)){
    const group=new T.Group();group.name=n.name;root.add(group);
    for(const p of data.meshes[n.mesh].primitives){
      const g=new T.BufferGeometry();g.setIndex(load(p.indices));
      for(const [key,attr] of Object.entries({POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv',JOINTS_0:'skinIndex',WEIGHTS_0:'skinWeight'})){
        if (p.attributes[key]!=null) g.setAttribute(attr,load(p.attributes[key]));
      }
      const m=new T.MeshStandardMaterial({color:'#894f3c',roughness:.95});m.name=data.materials[p.material].name;
      const mesh=new T.SkinnedMesh(g,m);group.add(mesh);
      originals.push({mesh,g,m,type:modularCastSurface('',n.name,m.name)});
    }
  }
  return {root,originals};
}

for(const id of ['male-suit','female-suit','male-hoodie','female-punk']){
  test(id+' uses the real runtime finishing path and exact original draw/rig topology',async()=>{
    const {root,originals}=await castAsset(id);
    const previousMaterials=originals.map(x=>x.m.roughness);
    assert.equal(finishAuthoredCastFigure(root,id),originals.length);
    const types=new Set();
    for(const {mesh,g,m,type} of originals){
      assert(type,mesh.parent.name+':'+m.name);
      assert.notEqual(mesh.material,m);
      assert.equal(mesh.material.color.getHexString(),m.color.getHexString());
      assert.equal(mesh.material.userData.tggCastVisual,type);
      assert.equal(mesh.geometry.index,g.index);
      assert.equal(mesh.geometry.getAttribute('position').count,g.getAttribute('position').count);
      for(const role of ['skinIndex','skinWeight','uv'])
        assert.equal(mesh.geometry.getAttribute(role),g.getAttribute(role));
      assert.equal(fitModularCastGeometry(g,type),mesh.geometry);
      types.add(type);
    }
    for(const role of ['head-skin','hair','eye','brow','cloth','shoe'])assert(types.has(role),role);
    assert.deepEqual(originals.map(x=>x.m.roughness),previousMaterials);
    const head=originals.find(x=>x.type==='head-skin');
    const old=head.g.getAttribute('position'),next=head.mesh.geometry.getAttribute('position');
    let changed=0,max=0;
    for(let i=0;i<old.count;i++){
      const diff=Math.abs(old.getX(i)-next.getX(i))+Math.abs(old.getY(i)-next.getY(i))+
        Math.abs(old.getZ(i)-next.getZ(i));
      if(diff>.0002)changed++;
      max=Math.max(max,diff);
    }
    assert(changed>10&&max<.024,id+':'+JSON.stringify({changed,max}));
  });
}

test('licensed active wardrobe polishes only the approved fit without changing atlas or other identities',()=>{
  for(const id of ['casual-man-cc0','unknown']){
    const source=new T.MeshStandardMaterial({map:new T.Texture()});
    const mesh=new T.SkinnedMesh(new T.BufferGeometry(),source);
    const root=new T.Group();root.add(mesh);
    const [polished]=applyStarterWardrobe(root,{top:'#675d4c',bottom:'#151f25',shoes:'#cccafe'},{},{},'#554034',id);
    const g={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',
      fragmentShader:'#include <common>\n#include <map_fragment>\n#include <roughnessmap_fragment>'};
    polished.onBeforeCompile(g);
    assert.equal(g.uniforms.tggStarterVisual.value,Number(id==='casual-man-cc0'));
    assert.equal(source.map,polished.map);
    assert.match(g.fragmentShader,/frontSeam/);
    assert.match(g.fragmentShader,/roughnessFactor=mix/);
    assert.match(g.fragmentShader,/tggVisualZones/);
  }
  assert(starterVisualZones({x:.049,y:1.611,z:.073}).cheeks>.25);
  assert(starterVisualZones({x:.04,y:1.65,z:.08}).socket>.7);
  assert.equal(starterVisualZones({x:.04,y:1.65,z:-.08}).face,0);
  assert.equal(starterVisualZones({x:.04,y:1.793,z:.08}).cheeks,0);
  assert.equal(starterVisualZones({x:.1,y:.038,z:.13}).shoe,1);
  assert.equal(starterVisualZones({x:.1,y:1.25,z:.13}).shoe,0);
});

test('layered locs and braids use a single bounded painted geometry, with no texture fetch',()=>{
  for(const style of ['high-top-locs','shoulder-twists','box-braids','cornrows']){
    const mesh=buildAvatarHair({style,low:true,color:'#2a201d',trim:'#b48a57'});
    const color=mesh.geometry.getAttribute('color');
    assert(mesh.isMesh);assert(!mesh.material.map);assert(mesh.material.vertexColors);
    assert(color.count===mesh.geometry.getAttribute('position').count);
    assert(new Set(color.array.map(v=>Math.round(v*100))).size>10);
    assert(color.count/3 < 1500);
  }
});

test('fitted procedural footwear retains shoe axes and fits selected wardrobe colours on both geometry tiers',()=>{
  for(const detail of ['hero','mobile']){
    const avatar=defaultAvatarConfig({drip:{sneakers:'uptown-hi'}});
    const rig=buildStudioCharacter(avatar,{detail});
    const toe=rig.getObjectByName('garment-shoe-toe-left');
    const heel=rig.getObjectByName('garment-shoe-heel-left');
    const sole=rig.getObjectByName('garment-shoe-sole-left');
    assert(toe&&heel&&sole);
    assert.equal(toe.parent,heel.parent);
    assert.equal(toe.material,heel.material);
    assert.notEqual(toe.material.color.getHexString(),sole.material.color.getHexString());
  }
});
