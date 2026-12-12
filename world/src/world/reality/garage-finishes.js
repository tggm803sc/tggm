/** Original procedural finishes for the Stackhouse garage. One albedo per
 * surface, no download, shader patch, extra render pass or collision mesh. */
import * as THREE from 'three';
import { pbrMaterial } from './pbr-materials.js';

const channel = n => Math.max(0,Math.min(255,Math.round(n)));
function grain(x,y) {
  let h = Math.imul(x + 157,0x45d9f3b) ^ Math.imul(y + 109,0x119de1f3);
  h ^= h >>> 16;
  h = Math.imul(h,0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295 - 0.5;
}
const bell = (x,z,sx,sz) => Math.exp(-((x/sx)**2+(z/sz)**2));

function texture(name,w,h,pixel) {
  const data = new Uint8Array(w*h*4);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const idx=(y*w+x)*4;
    const [r,g,b]=pixel((x+0.5)/w,(y+0.5)/h,grain(x,y));
    data.set([channel(r),channel(g),channel(b),255],idx);
  }
  const map = new THREE.DataTexture(data,w,h);
  map.name = name;
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
function finish(name,preset,w,h,pixel,roughness) {
  const mat = pbrMaterial(preset,{ color:'#ffffff',map:texture(name,w,h,pixel),roughness,metalness:0 });
  mat.name = name;
  return mat;
}

export function garageConcrete({ minX, maxX, minZ, maxZ }, bay = null) {
  return finish('Stackhouse / poured slab','concrete',128,128,(u,v,noise)=>{
    const x=minX+u*(maxX-minX);
    const z=maxZ-v*(maxZ-minZ);
    // Shallow control cuts and abrasion are part of the slab, not overlays.
    const joint=Math.min(Math.abs(x-11.82),Math.abs(z-1.48));
    const edge=Math.min(x-minX,maxX-x,z-minZ,maxZ-z);
    const stone=noise*13+(noise<-0.40?-8:0);
    const float=Math.sin(z*2.1+x*3.4)*1.6+Math.sin(z*3.9-x*2.8)*1.1;
    const cured=3*Math.sin(z*1.25)+3*Math.cos(x*1.34-z*.45);
    const tread=(bell(x-11.43,z-2.28,.19,2.48)+bell(x-12.99,z-2.52,.17,2.50))*12;
    const drip=bell(x-12.29,z-.31,.31,.58)*11
      +bell(x-12.19,z-.72,.15,.25)*6+bell(x-12.43,z+.04,.09,.13)*5;
    // Broad baked pools under the existing fixtures; preserve their apparent
    // warmth even on Mobile Low where the lights themselves are meshes only.
    const practical=bell(x-11.9,z-3.62,1.72,1.11)+bell(x-11.9,z-.18,1.82,1.12);
    const doorway=bell(x-12.03,z-5.45,1.65,1.44);
    const tone=129+stone+float+cured-tread-drip+practical*12+doorway*7
      -19*Math.exp(-((joint/.026)**2))-11*Math.exp(-edge/.19);
    let mark=0;
    if (bay) {
      const distX=Math.min(Math.abs(x-bay.minX),Math.abs(x-bay.maxX));
      const distZ=Math.min(Math.abs(z-bay.minZ),Math.abs(z-bay.maxZ));
      const rail = z>=bay.minZ&&z<=bay.maxZ ? distX : Infinity;
      const cap = x>=bay.minX&&x<=bay.maxX ? distZ : Infinity;
      // Keep a pigmented core at least one floor texel wide. Only soften
      // its edge: a full-width feather washes out the lane on mobile mipmaps.
      const distance=Math.min(rail,cap);
      const core=Math.max(0,Math.min(1,(.058-distance)/.022));
      mark=core*(noise<-.43 ? .79 : .98);
      mark*=1-.18*bell(x-11.40,z-bay.maxZ,.32,.17)-.20*bell(x-13.03,z-bay.maxZ,.25,.19);
    }
    const paint = [224 + noise*12, 193 + noise*10, 138 + noise*8];
    return [tone+3,tone+1,tone-2+practical*2].map((c,i)=>c+(paint[i]-c)*mark);
  },0.81);
}

export function garagePlaster() {
  return finish('Stackhouse / painted workshop drywall','plaster-rough',128,64,(u,v,noise)=>{
    const lower=v<.135;
    const paperSeam=Math.min(Math.abs(u-.255),Math.abs(u-.748));
    const skirting=18*Math.exp(-(((v-.137)/.013)**2));
    const patch=8*bell(u-.52,v-.6,.35,.42);
    const lint=lower?5*Math.sin(u*49):1.5*Math.sin(u*38+v*7);
    const rough=lower?noise*13:noise*8;
    const tone=(lower?117:187)+rough+patch+lint-skirting
      -(lower?0:5*Math.exp(-((paperSeam/.006)**2)));
    return lower ? [tone-2,tone+1,tone+2] : [tone+3,tone+1,tone-3];
  },0.92);
}

export function garageWorkbenchTop() {
  return finish('Stackhouse / worn plywood bench','plywood',128,32,(u,v,noise)=>{
    const grainLine=Math.sin(v*103+Math.sin(u*12)*1.4)*2.8
      +Math.sin(v*66+u*9)*4+noise*6;
    const wear=bell(u-.47,v-.53,.34,.39)*14;
    const marks=bell(u-.67,v-.71,.053,.11)*16+bell(u-.25,v-.4,.032,.1)*14;
    const rings=Math.exp(-(((Math.hypot((u-.78)*2,(v-.48))-.072)/.018)**2))*8;
    const tone=148+grainLine+wear-marks-rings;
    return [tone+10,tone-3,tone-24];
  },0.86);
}
