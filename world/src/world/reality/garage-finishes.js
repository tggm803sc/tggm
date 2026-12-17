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

// Distance to a stationary fixture's footprint; short falloff only.
function fixtureContact(x,z,cx,cz,hx,hz,falloff,strength) {
  const dx=Math.max(0,Math.abs(x-cx)-hx);
  const dz=Math.max(0,Math.abs(z-cz)-hz);
  return strength*Math.exp(-(dx*dx+dz*dz)/(falloff*falloff));
}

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

export function garageConcrete({ minX, maxX, minZ, maxZ }) {
  return finish('Stackhouse / poured slab','concrete',128,128,(u,v,noise)=>{
    const x=minX+u*(maxX-minX);
    const z=maxZ-v*(maxZ-minZ);
    // Real control cuts, not tiles. Broad float marks, finely mottled
    // aggregate, and staggered darker tyre tracks under the parked car.
    const joint=Math.min(Math.abs(x-11.82),Math.abs(z-1.48));
    const edge=Math.min(x-minX,maxX-x,z-minZ,maxZ-z);
    const pore=noise*10+(noise<-0.42?-6:0);
    const float=Math.sin(z*2.1+x*3.4)*1.6+Math.sin(z*3.9-x*2.8)*1.1;
    const cured=3*Math.sin(z*1.25)+3*Math.cos(x*1.34-z*.45);
    const tread=(bell(x-11.37,z-2.28,.20,2.12)+bell(x-13.04,z-2.52,.18,2.45))*7;
    const stain=bell(x-12.35,z-.28,.38,.64)*(6+noise*6);
    const practical=bell(x-11.9,z-3.62,1.72,1.07)+bell(x-11.9,z-.18,1.82,1.12);
    // Bake contact on the existing opaque map. Keep the center aisle and
    // vehicle clear: the car moves, so it must not leave a fixed silhouette.
    const contact=Math.max(
      fixtureContact(x,z,11.375,-2.04,0.94,0.24,0.24,29),
      fixtureContact(x,z,13.705,-2.07,0.58,0.30,0.18,33),
      fixtureContact(x,z,14.245,1.52,0.20,0.93,0.22,24),
      fixtureContact(x,z,9.58,-2.01,0.24,0.29,0.19,21)
    );
    const tone=128+pore+float+cured-tread-stain+practical*10-contact
      -19*Math.exp(-((joint/.026)**2))-11*Math.exp(-edge/.19);
    return [tone+2,tone+1,tone-2+practical*2];
  },0.79);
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
    const wear=bell(u-.47,v-.53,.34,.39)*11;
    const marks=bell(u-.67,v-.71,.053,.11)*13+bell(u-.25,v-.4,.032,.1)*14;
    // A short rear-edge shade makes the front of the plywood read apart
    // from the back wall. Existing roughness and front wear stay intact.
    const lip=14*Math.exp(-(((v-.93)/.19)**2));
    const tone=147+grainLine+wear-marks-lip;
    return [tone+10,tone-3,tone-24];
  },0.86);
}
