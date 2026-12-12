/** TGG Asset Factory: original, tileable architectural PBR surfaces.
 * No download, DOM, or extra pass. Each scene owns its maps so normal scene
 * disposal also frees the texture data from the renderer.
 */
import * as THREE from 'three';
import { pbrMaterial } from './pbr-materials.js';

const PALETTES = {
  'garage-slab': { preset: 'concrete-rough', base:[121,124,123], grout:[69,72,71], rough:0.91, tile:2.4 },
  'market-terrazzo': { preset: 'tile-matte', base:[200,191,168], grout:[145,140,127], rough:0.72, tile:0.66 },
  'restroom-tile': { preset: 'tile-matte', base:[168,178,167], grout:[101,110,105], rough:0.77, tile:0.53 },
};
const N = 64;
const wrap = n => (n + N) % N;
const clamp = n => Math.max(0, Math.min(255, Math.round(n)));
const noise = (x,z) => ((Math.imul(x + 7919, 0x9e3779b1) ^ Math.imul(z + 4603, 0x85ebca77)) >>> 17) / 32767;

export function architecturalSurface(key, { width = 1, depth = 1, low = false } = {}) {
  const spec = PALETTES[key];
  if (!spec) throw new Error('Unknown architectural surface: ' + key);
  const color = new Uint8Array(N*N*4);
  const normals = low ? null : new Uint8Array(N*N*4);
  const relief = new Float32Array(N*N);
  const joints = key === 'garage-slab' ? 1 : 2;
  for (let z=0;z<N;z++) for (let x=0;x<N;x++) {
    const rim = Math.min(x,z,N-x-1,N-z-1);
    const grain = noise(x,z);
    const cloud = Math.sin(x * Math.PI / 16) * Math.cos(z * Math.PI / 32);
    const fleck = key === 'market-terrazzo' && grain > 0.81 ? -37 : grain * 13 - 6;
    const tone = key === 'garage-slab' ? fleck + cloud * 10 : fleck + cloud * 4;
    const pixel=(z*N+x)*4;
    const rgb = rim < joints ? spec.grout : spec.base;
    rgb.forEach((c,i)=>{ color[pixel+i] = clamp(c + tone); });
    color[pixel+3] = 255;
    relief[z*N+x] = rim < joints ? -0.26 : grain * 0.046;
  }
  if (normals) for (let z=0;z<N;z++) for (let x=0;x<N;x++) {
    const nx = relief[z*N+wrap(x-1)] - relief[z*N+wrap(x+1)];
    const ny = relief[wrap(z-1)*N+x] - relief[wrap(z+1)*N+x];
    const len=Math.hypot(nx,ny,1);
    const pixel=(z*N+x)*4;
    normals.set([clamp((nx/len+1)*127.5),clamp((ny/len+1)*127.5),clamp((1/len+1)*127.5),255],pixel);
  }
  const texture = (pixels, srgb) => {
    const map = new THREE.DataTexture(pixels,N,N);
    if (srgb) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.repeat.set(width/spec.tile,depth/spec.tile);
    map.needsUpdate = true;
    return map;
  };
  const result = pbrMaterial(spec.preset, {
    color:'#ffffff', map:texture(color,true), roughness:spec.rough, metalness:0,
    ...(normals ? {normalMap:texture(normals,false),normalScale:new THREE.Vector2(0.56,0.56)} : {}),
  });
  result.name = 'TGG Asset Factory / ' + key;
  return result;
}
