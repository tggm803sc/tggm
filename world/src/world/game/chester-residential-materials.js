/** Repeatable original finish maps, usable in both WebGL and the Node scene tests. */
import * as THREE from 'three';

const N = 128;
const hash = (a,b) => {
  let v = Math.imul(a + 781, 374761393) ^ Math.imul(b + 263, 668265263);
  v = Math.imul(v ^ (v >>> 13), 1274126177);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967295;
};
const wave = (v, cycles) => Math.sin(v * Math.PI * 2 * cycles);
const fract = v => v - Math.floor(v);
const recipes = {
  concrete(x,y,u,v,n) {
    const j = Math.min(fract(u*2),1-fract(u*2));
    const seam = j < 0.009 || Math.min(v,1-v) < 0.009;
    const p = hash(x >> 2,y >> 2);
    const value = 209 + 16*(n-.5) + 20*(p-.5) + 8*wave(u+v,2) + 5*wave(u-v,5);
    return [value,value-4,value-9].map(a=> (seam ? a*.70 : a));
  },
  clapboard(x,y,u,v,n) {
    const course=fract(v*6);
    const lip=course<.07 ? -.31 : course<.13 ? .065 : -course*.09;
    const grain=.035*wave(v+wave(u,2)*.006,34)+.04*wave(u*.65+v,4);
    const value=221*(1+lip+grain+.07*(n-.5));
    return [value+4,value+2,value];
  },
  brick(x,y,u,v,n) {
    const row=Math.floor(v*6);
    const joint=fract(u*3+(row%2)*.5);
    const mortar=fract(v*6)<.10 || joint<.04 || joint>.96;
    if (mortar) {
      const tone=145+17*n;
      return [tone,tone*.93,tone*.82];
    }
    const shift=hash(Math.floor(u*3+(row%2)*.5),row);
    return [153,81,58].map(a=>a*(.76+.45*shift+.15*n));
  },
  limestone(x,y,u,v,n) {
    const course=Math.floor(v*4), seam=fract(u*2+(course%2)*.5);
    const grain=hash(x>>2,y>>2);
    if(fract(v*4)<.06||seam<.023||seam>.977)return [153,143,125];
    const tone=202+13*(n-.5)+18*(grain-.5)+7*wave(u+v,3);
    return [tone+7,tone+1,tone-12];
  },
  shingles(x,y,u,v,n) {
    const row=Math.floor(v*6);
    const off=fract(u*6+(row%2)*.5);
    const seam=off<.045 || fract(v*6)<.07;
    const chip=hash(Math.floor(u*6+(row%2)*.5),row);
    const value=(95+42*chip+30*(n-.5))*(seam?.61:1);
    return [value,value+2,value+4];
  },
  grass(x,y,u,v,n) {
    const mass=.5+.17*wave(u+v,2)+.10*wave(u-v,3)+.12*wave(u+v*2,5);
    const blades=hash(x,y >> 2)>.64 ? 11 : -7;
    const d=mass*22+blades+16*(n-.5);
    return [65+d,86+d,46+d*.66];
  },
  wornPaint(x,y,u,v,n) {
    const d=wave(u+wave(v,2)*.07,15)*4 + wave(u+v,5)*3 + 15*(n-.5);
    return [229+d,229+d,229+d];
  },
  aggregate(x,y,u,v,n) {
    const chips=hash(x >> 1,y >> 1);
    const d=22*(n-.5)+22*(chips-.5)+8*wave(u+v,3)+(n>.97?32:0);
    return [69+d,70+d,73+d];
  },
};

const maps = new Map();
export function chesterFinish(kind) {
  if (maps.has(kind)) return maps.get(kind);
  const sample = recipes[kind];
  if (!sample) throw new RangeError('Unknown Chester surface: ' + kind);
  const data=new Uint8Array(N*N*4);
  for(let y=0;y<N;y++) for(let x=0;x<N;x++){
    const pixel=sample(x,y,x/N,y/N,hash(x,y));
    data.set([...pixel.map(c=>Math.max(0,Math.min(255,Math.round(c)))),255],(y*N+x)*4);
  }
  const map = new THREE.DataTexture(data,N,N);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.name = 'chester-finish-' + kind;
  map.needsUpdate = true;
  maps.set(kind,map);
  return map;
}

// Project each actual face in metre coordinates. A box with a larger
// footprint gets more repeats rather than a larger, stretched aggregate.
export function projectChesterUV(geometry, width, height=width, axis=null) {
  const p=geometry.getAttribute('position'), n=geometry.getAttribute('normal');
  const uv=geometry.getAttribute('uv');
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const face=axis || (Math.abs(n.getY(i))>.65 ? 'y' : Math.abs(n.getZ(i))>.65 ? 'z' : 'x');
    uv.setXY(i,(face==='x'?z:x)/width,(face==='y'?z:y)/height);
  }
  uv.needsUpdate=true;
  return geometry;
}
