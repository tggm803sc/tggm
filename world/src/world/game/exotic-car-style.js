/** Original Sonata GT cosmetics. No engine, collision or grip changes. */
import * as THREE from 'three';

import {normalizeExoticCarStyle} from '../exotic-style.js';
export {EXOTIC_STYLE_OPTIONS,normalizeExoticCarStyle} from '../exotic-style.js';

const neonColors=Object.freeze({'ice-blue':0x4aeaff,'hot-violet':0xe647ff,'molten-gold':0xffac43});
const camberRadians=Object.freeze({stock:0,sport:Math.PI/90,show:Math.PI/45});
const stockByCar=new WeakMap();
const clamp01=(v)=>Math.max(0,Math.min(1,v));
const smooth=(a,b,x)=>{const t=clamp01((x-a)/(b-a));return t*t*(3-2*t);};

function prepareWrap(car,paint){
  // Procedural coupe paint has no UVs. Sample stable vehicle-space positions
  // on the actual body and the hinged panels rather than painting the glass.
  // Local samples are cached once, so opening a door won't move its artwork.
  car.updateWorldMatrix(true,true);
  const inverse=new THREE.Matrix4().copy(car.matrixWorld).invert();
  const vertex=new THREE.Vector3();
  const parts=[];
  car.traverse(part=>{
    if(part.material!==paint || !part.geometry?.attributes?.position)return;
    const geometry=part.geometry;
    const position=geometry.attributes.position;
    const local=new THREE.Matrix4().multiplyMatrices(inverse,part.matrixWorld);
    const samples=new Float32Array(position.count*3);
    for(let i=0;i<position.count;i++){
      vertex.fromBufferAttribute(position,i).applyMatrix4(local);
      vertex.toArray(samples,i*3);
    }
    parts.push({geometry,samples,original:geometry.getAttribute('color'),colors:null});
  });
  return parts;
}

function wrapPalette(id){
  if(id==='midnight-stripe')return [new THREE.Color(0x171a36),new THREE.Color(0x8f65f9)];
  if(id==='chrome-pulse')return [new THREE.Color(0x293340),new THREE.Color(0x7fe7ee)];
  return [new THREE.Color(0x15466e),new THREE.Color(0x49d6c5)];
}

function setWrap(car,state,id){
  const paint=car.userData?.paint;
  if(!paint?.color)return;
  if(id===state.wrap)return;
  if(id==='stock'){
    if(state.wrap!==null){
      state.parts?.forEach(({geometry,original})=>original?geometry.setAttribute('color',original):geometry.deleteAttribute('color'));
      paint.color.copy(state.paintColor);
      paint.roughness=state.roughness;
      paint.metalness=state.metalness;
      paint.vertexColors=state.vertexColors;
      paint.needsUpdate=true;
    }
    state.wrap=id;
    return;
  }
  if(state.wrap===null||state.wrap==='stock'){
    state.paintColor=paint.color.clone();
    state.roughness=paint.roughness;
    state.metalness=paint.metalness;
    state.vertexColors=paint.vertexColors;
    state.parts??=prepareWrap(car,paint);
  }
  if(!state.parts.length)return;
  const [base,accent]=wrapPalette(id);
  const color=new THREE.Color();
  for(const part of state.parts){
    part.colors??=new THREE.BufferAttribute(new Float32Array(part.samples.length),3);
    const values=part.colors.array;
    for(let i=0;i<values.length;i+=3){
      const x=part.samples[i],y=part.samples[i+1],z=part.samples[i+2];
      const axis=Math.abs(x);
      const weight=id==='midnight-stripe'
        ? Math.max((1-smooth(.11,.63,axis))*.92,smooth(.64,.94,axis)*(1-smooth(.48,.67,y))*.85)
        : id==='chrome-pulse'
          ? smooth(-.72,.55,z+.92*y-.26*axis)*.94
          : (1-smooth(.50,.81,y+.13*z))*.92;
      color.copy(base).lerp(accent,weight).toArray(values,i);
    }
    part.geometry.setAttribute('color',part.colors);
    part.colors.needsUpdate=true;
  }
  paint.color.setScalar(1);
  paint.vertexColors=true;
  paint.roughness=id==='chrome-pulse'?.23:.38;
  paint.metalness=id==='chrome-pulse'?.67:.34;
  paint.needsUpdate=true;
  state.wrap=id;
}

function makeNeon(car){
  // Two tubes + one transparent ground decal; never add lamps/shadows.
  const size=32;
  const rgba=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    const radius=Math.hypot((x+.5)/size*2-1,(y+.5)/size*2-1);
    rgba[i]=rgba[i+1]=rgba[i+2]=255;
    rgba[i+3]=Math.round(255*clamp01(1-radius)**1.8);
  }
  const map=new THREE.DataTexture(rgba,size,size);
  map.needsUpdate=true;
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearFilter;
  const light=new THREE.MeshBasicMaterial({toneMapped:false});
  const tubes=new THREE.Group();
  tubes.name='sonata-underbody-tubes';
  const tube=new THREE.BoxGeometry(.055,.034,1.84);
  for(const x of [-.73,.73]){
    const strip=new THREE.Mesh(tube,light);
    strip.position.set(x,.225,0);
    tubes.add(strip);
  }
  const pool=new THREE.Mesh(new THREE.PlaneGeometry(3.5,3.75),new THREE.MeshBasicMaterial({
    map,transparent:true,opacity:.5,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,
  }));
  pool.name='sonata-underbody-glow';
  pool.rotation.x=-Math.PI/2;
  pool.position.y=.014;
  (car.userData?.motionRig?.body??car).add(tubes);
  car.add(pool);
  return {tubes,pool,light};
}

export function applyExoticCarStyle(car,raw){
  if(!car?.isObject3D)return false;
  const style=normalizeExoticCarStyle(raw);
  let state=stockByCar.get(car);
  if(!state){
    const wheels=(car.userData?.motionRig?.wheels||[]).flatMap(wheel=>{
      // Sport coupe wheels use 'mount' even on the nonsteering axle. Never
      // modify spin.x/steer.y, which remain the existing motion system's.
      const mount=wheel.mount||wheel.group||wheel.steer||wheel.spin;
      const side=Math.sign(wheel.side||mount?.position?.x||0);
      return mount&&side?[{mount,side,base:mount.rotation.z}]:[];
    });
    state={wrap:null,parts:null,wheels,neon:null};
    stockByCar.set(car,state);
  }
  setWrap(car,state,style.wrap);
  if(style.neon!=='off'&&!state.neon)state.neon=makeNeon(car);
  if(state.neon){
    const visible=style.neon!=='off';
    state.neon.tubes.visible=state.neon.pool.visible=visible;
    if(visible){
      state.neon.light.color.setHex(neonColors[style.neon]);
      state.neon.pool.material.color.setHex(neonColors[style.neon]);
    }
  }
  for(const {mount,side,base} of state.wheels)mount.rotation.z=base+camberRadians[style.camber]*side;
  car.userData.exoticStyle=style;
  return style;
}
