/** Bounded Chester exterior practicals: at most four distant-cullable draws,
 * no lights, shadow passes, image downloads or changes to walkable grounds. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { nightFactor, wrapHour } from '../lighting.js';

const PRACTICALS = [
  { id:'saluda', color:'#ffaf64', strength:.46 },
  { id:'second-spin', color:'#ffc07a', strength:.40, pools:[
    // Local game-map Second Spin awning, vinyl display and entrance.
    [32.70,.128,18.08,2.65,2.50], [37.30,.128,17.98,2.55,2.30],
  ] },
  { id:'courthouse', color:'#ffb572', strength:.38, pools:[
    // Follow the existing oblique brick approach to the courthouse.
    [-199.25,.043,-170.9,2.35,2.6], [-201.30,.043,-173.5,2.30,2.5],
  ] },
  { id:'chester-park', color:'#ffd38c', strength:.31, pools:[
    // South curb lamp and the low park entry path. Keep the court clear.
    [49,.071,17.20,4.2,2.6], [54,.085,22.00,2.15,3.5],
  ] },
];

const smooth=(a,b,value)=>{const t=Math.max(0,Math.min(1,(value-a)/(b-a)));return t*t*(3-2*t);};

export function chesterNightPresentation(hour) {
  const h=wrapHour(hour);
  const dark=nightFactor(h);
  const dawn=smooth(4.75,5.40,h)*(1-smooth(6.95,7.65,h));
  return {
    hemisphereLift:.13*dark+.095*dawn,
    ambientLift:.068*dark+.035*dawn,
    glow:smooth(.10,1,dark),
  };
}

export function chesterLightingPreset(preset,hour) {
  const {hemisphereLift,ambientLift}=chesterNightPresentation(hour);
  if(!hemisphereLift&&!ambientLift)return preset;
  return {...preset,hemiIntensity:preset.hemiIntensity+hemisphereLift,
    ambientIntensity:preset.ambientIntensity+ambientLift};
}

function softPoolTexture(){
  const size=32, pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4, radius=Math.hypot((x+.5)/size*2-1,(y+.5)/size*2-1);
    pixels[i]=pixels[i+1]=pixels[i+2]=255;
    pixels[i+3]=Math.round(255*(1-smooth(.10,1,radius))**2);
  }
  const texture=new THREE.DataTexture(pixels,size,size,THREE.RGBAFormat);
  texture.minFilter=texture.magFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export function buildChesterNightLighting({saludaLamp=null,setGlass}={}) {
  const root=new THREE.Group();
  root.name='chester-warm-street-lighting';
  const texture=softPoolTexture();
  const saluda=saludaLamp ? [[saludaLamp.x,.084,saludaLamp.z,3.6,3.35]] : [];
  const layers=[];
  for(const {id,color,strength,pools=saluda} of PRACTICALS) {
    if(!pools.length)continue;
    const parts=pools.map(([x,y,z,a,b])=>new THREE.PlaneGeometry(2*a,2*b).rotateX(-Math.PI/2).translate(x,y,z));
    const geometry=mergeGeometries(parts);
    parts.forEach(part=>part.dispose());
    geometry.computeBoundingSphere();
    const material=new THREE.MeshBasicMaterial({color,map:texture,transparent:true,depthWrite:false,
      opacity:0,blending:THREE.AdditiveBlending,toneMapped:false});
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name='chester-light-pool-'+id;
    mesh.visible=false;
    mesh.raycast=()=>{}; // A light wash does not intercept photo/build picking.
    root.add(mesh);layers.push({mesh,strength});
  }
  let last=-1;
  function setHour(hour){
    const {glow}=chesterNightPresentation(hour);
    if(glow===last)return;
    last=glow;
    setGlass?.(glow);
    for(const {mesh,strength} of layers) {
      mesh.visible=glow>.004;
      mesh.material.opacity=strength*glow;
    }
  }
  return {root,setHour};
}
