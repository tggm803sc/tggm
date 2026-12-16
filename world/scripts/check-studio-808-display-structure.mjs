import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Geometry-only fixture, shared by both builds. Actual pixels are checked
// in the isolated browser. Existing signs and paper textures use this canvas.
globalThis.document = { createElement() {
  const canvas={width:1,height:1,style:{}};
  const gradient={addColorStop(){}};
  const ctx=new Proxy({}, {get(target,key) {
    if(key==='canvas')return canvas;
    if(key==='createRadialGradient'||key==='createLinearGradient')return ()=>gradient;
    if(key==='measureText')return ()=>({width:12});
    if(key==='getImageData')return ()=>({data:new Uint8ClampedArray(4),width:1,height:1});
    return key in target ? target[key] : ()=>{};
  }});
  canvas.getContext=()=>ctx;
  return canvas;
}};
async function load(dir, profile) {
  const base = pathToFileURL(resolve(dir)+'/');
  const [{buildInterior},{venueById}] = await Promise.all([
    import(new URL('src/world/game/interiors.js',base)), import(new URL('src/world/venues.js',base))
  ]);
  const scene=buildInterior(venueById('studio-808'),{settings:{id:profile,dynamicLights:profile==='mobile-low' ? 0 : 5}});
  const mesh=[],lights=[],faces=[];
  scene.root.traverse(n=>{
    if(n.isLight) lights.push([n.type,n.intensity,n.color.getHexString(),n.distance ?? null,n.position.toArray()]);
    if(!n.isMesh)return;
    const g=n.geometry;
    mesh.push([g.type,g.index?.count ?? g.getAttribute('position')?.count,n.position.toArray(),n.rotation.toArray()]);
    if(g.parameters?.width===1.5 && g.parameters?.height===.9 && g.parameters?.depth===.02 &&
      Math.abs(n.position.z+8.21)<.001 && n.position.y===2.5)faces.push(n);
  });
  return {state:Object.fromEntries(['spawn','freeRoamSpawn','bounds','console','colliders','grounds','npcs','doorExit','weatherExclusions'].map(k=>[k,scene[k]])),
    mesh,lights,faces};
}
for(const profile of ['pc-high','mobile-low']){
  const baseline=await load(process.argv[2],profile);
  const candidate=await load(process.argv[3],profile);
  assert.deepEqual(baseline.state,candidate.state);
  assert.deepEqual(baseline.mesh,candidate.mesh);
  assert.deepEqual(baseline.lights,candidate.lights);
  assert.equal(baseline.faces.length,3);
  assert.equal(candidate.faces.length,3);
  const [first,...rest]=candidate.faces;
  assert.ok(rest.every(x=>x.material===first.material));
  const map=first.material.map;
  assert.equal(map.image.data.byteLength,36864);
  assert.equal(map.generateMipmaps,false);
  for(let i=0;i<candidate.faces.length;i++){
    const uv=candidate.faces[i].geometry.attributes.uv;
    for(let k=0;k<uv.count;k++){
      assert.ok(uv.getX(k)>i/3 && uv.getX(k)<(i+1)/3);
    }
  }
  console.log('S808 STRUCTURE '+JSON.stringify({profile,meshes:candidate.mesh.length,lights:candidate.lights.length,
    collisionAndEntranceUnchanged:true,sharedTextureBytes:map.image.data.byteLength}));
}
