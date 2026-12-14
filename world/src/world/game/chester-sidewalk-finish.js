import * as THREE from 'three';
import { pbrMaterial } from '../reality/pbr-materials.js';

// A tiny local albedo, shared by the single existing sidewalk batch. At
// roughly 26 mm/texel the joints soften naturally instead of aliasing.
export function sidewalkAlbedo() {
  const size = 64;
  const bytes = new Uint8Array(size*size*4);
  for (let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const seam = x === 0 ? 31 : (x === 1 || x === size-1 ? 12 : 0);
    const grain = ((x*1664525 ^ y*1013904223 ^ x*y*7477) >>> 3) % 11 - 5;
    const mottling = 5*Math.sin(x*Math.PI/32)*Math.cos(y*Math.PI/16);
    const base = 181+grain+mottling-seam;
    const i=(y*size+x)*4;
    bytes.set([Math.round(base+6),Math.round(base+2),Math.round(base-5),255],i);
  }
  return {size,bytes};
}
export function chesterSidewalkFinish(unitBox, axes) {
  const {size,bytes} = sidewalkAlbedo();
  const tile = new THREE.DataTexture(bytes,size,size);
  tile.colorSpace = THREE.SRGBColorSpace;
  tile.wrapS = THREE.RepeatWrapping;
  tile.magFilter = THREE.LinearFilter;
  tile.minFilter = THREE.LinearMipmapLinearFilter;
  tile.generateMipmaps = true;
  tile.needsUpdate = true;
  const geometry = unitBox.clone();
  geometry.setAttribute('sidewalkAxis',new THREE.InstancedBufferAttribute(Float32Array.from(axes),1));
  const material = pbrMaterial('concrete',{color:'#ffffff',map:tile,roughness:0.95,metalness:0.02});
  material.customProgramCacheKey = () => 'chester-sidewalk-meter-albedo-v1';
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float sidewalkAxis;\n' + shader.vertexShader.replace('#include <uv_vertex>', `
#include <uv_vertex>
#if defined(USE_MAP) && defined(USE_INSTANCING)
  if (normal.y > 0.5) {
    vec3 sidewalkP = (instanceMatrix * vec4(position, 1.0)).xyz;
    // Instance origin and scale preserve the joint spacing across split runs.
    vMapUv = vec2(mix(sidewalkP.x, sidewalkP.z, sidewalkAxis) / 1.65,
                  mix(position.z, position.x, sidewalkAxis) + 0.5);
  }
#endif
`);
  };
  return {geometry,material};
}
