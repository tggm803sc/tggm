/**
 * Authored Chester opening materials. All maps are original, deterministic
 * pixels: no network requests, canvas dependency, or per-frame grain.
 */
import * as THREE from 'three';
import { pbrMaterial } from '../reality/pbr-materials.js';

const SIZE = 256;
const ROOM_FINISHES = Object.freeze({
  bedroom: 'carpet', 'sister-bedroom': 'carpet', 'parents-bedroom': 'carpet', kitchen: 'kitchen-tile',
  bathroom: 'slate-tile', utility: 'slate-tile',
});
const FINISHES = Object.freeze({
  oak: { meters: [3.6, 2.4], color: [167, 118, 81], roughness: 0.68, preset: 'oak-dark' },
  carpet: { meters: [1.5, 1.5], color: [112, 104, 92], roughness: 0.98, preset: 'carpet' },
  'kitchen-tile': { meters: [1.8, 1.8], color: [182, 169, 149], roughness: 0.71, preset: 'tile-matte' },
  'slate-tile': { meters: [1.8, 1.8], color: [105, 115, 112], roughness: 0.76, preset: 'tile-matte' },
});
const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
function hash(x, y) {
  let a = Math.imul(x + 3001, 374761393) + Math.imul(y + 901, 668265263);
  a = Math.imul(a ^ (a >>> 13), 1274126177);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967295;
}
function woodTone(x, y) {
  const plank = Math.floor(y / 16);
  const offset = (plank * 89) % SIZE;
  const at = (x + offset) % SIZE;
  if (y % 16 === 0 || at === 0 || at === 107) return -0.40;
  if (y % 16 === 1) return -0.15;
  const board = (hash(plank, at < 107 ? 2 : 0) - 0.5) * 0.25;
  const wobble = Math.sin(x * 0.02454 + plank) + 0.65 * Math.sin(x * 0.07363 + plank);
  const grain = Math.sin(y * 2.4 + wobble) * 0.058 + Math.sin(y * 1.29 + wobble * 0.8) * 0.038;
  return board + grain + (hash(x, y) - 0.5) * 0.05;
}
function carpetTone(x, y) {
  // Interleaved fibres plus broad mottling preserve a textile impression at
  // both standing-camera and close-up range.
  return (hash(x, y) - 0.5) * 0.23 + (hash(x >> 2, y >> 2) - 0.5) * 0.10
    + (Math.cos((x + y) * Math.PI / 2) * 0.04);
}
function tileTone(x, y, warm) {
  const gx = x % 64, gy = y % 64;
  if (gx < 2 || gy < 2) return warm ? -0.35 : -0.28;
  if (gx === 2 || gy === 2) return -0.10;
  if (gx === 63 || gy === 63) return 0.07;
  const patch = (hash(x >> 6, y >> 6) - 0.5) * 0.18;
  const strata = Math.sin(y * 0.14726 + 1.8 * Math.sin(x * 0.04909)) * 0.028;
  return patch + strata + (hash(x, y) - 0.5) * 0.06;
}

function floorTone(kind,x,y){
  return kind==='oak'?woodTone(x,y):kind==='carpet'?carpetTone(x,y):tileTone(x,y,kind==='kitchen-tile');
}
function dataMap(data,name,isColor=false) {
  const map=new THREE.DataTexture(data,SIZE,SIZE);
  map.name=name; if(isColor) map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;return map;
}
function floorMaterialMaps(kind,recipe) {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const tone = kind === 'oak' ? woodTone(x, y) : kind === 'carpet' ? carpetTone(x, y)
      : tileTone(x, y, kind === 'kitchen-tile');
    const i = (y * SIZE + x) * 4;
    for (let c = 0; c < 3; c++) data[i + c] = clamp(recipe.color[c] * (1 + tone));
    data[i + 3] = 255;
  }
  const normal=new Uint8Array(data.length),rough=new Uint8Array(data.length);
  const heights=new Float32Array(SIZE*SIZE);
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++)heights[y*SIZE+x]=floorTone(kind,x,y);
  const h=(x,y)=>heights[((y+SIZE)%SIZE)*SIZE+(x+SIZE)%SIZE];
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
    const i=4*(y*SIZE+x),gain=kind==='carpet'?.34:.48;
    const nx=(h(x-1,y)-h(x+1,y))*gain,ny=(h(x,y-1)-h(x,y+1))*gain;
    const len=Math.hypot(nx,ny,1);
    normal[i]=clamp(127.5*(1+nx/len));normal[i+1]=clamp(127.5*(1+ny/len));normal[i+2]=clamp(127.5*(1+1/len));normal[i+3]=255;
    const r=clamp(255*(recipe.roughness+.10*(-h(x,y))));
    rough[i]=rough[i+1]=rough[i+2]=r;rough[i+3]=255;
  }
  return {map:dataMap(data,'chester-floor-'+kind,true),normalMap:dataMap(normal,'chester-floor-normal-'+kind),roughnessMap:dataMap(rough,'chester-floor-roughness-'+kind)};

}

export function buildHomeFloorPalette() {
  // Scene-owned: disposing a scene must not invalidate the next Continue.
  const maps = new Map();
  return (room, geometry) => {
    const kind = ROOM_FINISHES[room.id] ?? 'oak';
    const recipe = FINISHES[kind];
    if (!maps.has(kind)) maps.set(kind, floorMaterialMaps(kind, recipe));
    const width = room.maxX - room.minX, depth = room.maxZ - room.minZ;
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (room.minX + uv.getX(i) * width) / recipe.meters[0],
        (-room.maxZ + uv.getY(i) * depth) / recipe.meters[1]);
    }
    // Materials cannot be shared: a separate room-local contact term is baked
    // after its collider list is complete.
    return pbrMaterial(recipe.preset, { name: 'chester-floor-' + kind, color: '#ffffff',
      ...maps.get(kind), roughness: 1, normalScale: new THREE.Vector2(.85,.85), metalness: 0 });
  };
}
