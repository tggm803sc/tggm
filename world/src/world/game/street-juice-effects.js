/** Presentation for deliberate street driving only; no physics, replay or
 * economy writes. Scene-owned rings are reused; parked marks live until
 * replaced by newer marks or the scene is left. */
import * as THREE from 'three';

export const STREET_JUICE_BUDGET=Object.freeze({
  standard:Object.freeze({marks:144,smoke:24,flames:4}),
  mobile:Object.freeze({marks:32,smoke:6,flames:2}),
});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const finite=(x,base=0)=>Number.isFinite(x)?x:base;
const intensity=x=>x===true?1:clamp(finite(x),0,1);
const roadTypes=new Set(['asphalt','concrete','cement','road','paving','pavement','street','paved','driveway','tarmac']);
const glslColor='\n#include <colorspace_fragment>\n';
const dyn=(a,size)=>new THREE.BufferAttribute(a,size).setUsage(THREE.DynamicDrawUsage);
function offset({x,z,heading},localX,localZ){
  const c=Math.cos(heading),s=Math.sin(heading);
  return {x:x+localX*c+localZ*s,z:z-localX*s+localZ*c};
}
function markBatch(limit){
  const xyz=new Float32Array(limit*12), alpha=new Float32Array(limit*4), indices=[];
  for(let i=0;i<limit;i++){const v=i*4;indices.push(v,v+2,v+1,v+1,v+2,v+3);}
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',dyn(xyz,3));
  geometry.setAttribute('alpha',dyn(alpha,1));
  geometry.setIndex(indices);
  geometry.setDrawRange(0,0);
  const material=new THREE.ShaderMaterial({
    vertexShader:`attribute float alpha; varying float density;
      void main(){density=alpha;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying float density;
      void main(){gl_FragColor=vec4(.022,.019,.018,density);${glslColor}}`,
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
    side:THREE.DoubleSide,forceSinglePass:true,
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='street-juice-rubber';mesh.renderOrder=1;mesh.frustumCulled=false;
  return {mesh,xyz,alpha,cursor:0,count:0,limit};
}
function smokeBatch(limit){
  const xyz=new Float32Array(limit*3),alpha=new Float32Array(limit),radius=new Float32Array(limit);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',dyn(xyz,3));
  geometry.setAttribute('alpha',dyn(alpha,1));
  geometry.setAttribute('radius',dyn(radius,1));
  const material=new THREE.ShaderMaterial({
    vertexShader:`attribute float alpha;attribute float radius;varying float density;
      void main(){density=alpha; vec4 eye=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*eye;gl_PointSize=clamp(460.*radius/max(1.,-eye.z),1.,55.);}`,
    fragmentShader:`varying float density;
      void main(){vec2 p=2.*gl_PointCoord-1.;float falloff=density*(1.-smoothstep(.12,1.,length(p)));
        if(falloff<.008) discard;gl_FragColor=vec4(.56,.56,.58,falloff);${glslColor}}`,
    transparent:true,depthWrite:false,
  });
  const mesh=new THREE.Points(geometry,material);
  mesh.name='street-juice-burnout-smoke';mesh.renderOrder=2;mesh.frustumCulled=false;
  return {mesh,xyz,alpha,radius,slots:new Array(limit).fill(null),cursor:0,count:0,limit};
}
function flameBatch(limit){
  const geometry=new THREE.ConeGeometry(.105,.54,7);
  geometry.rotateX(-Math.PI/2);
  const material=new THREE.MeshBasicMaterial({
    color:0xffffff,transparent:true,opacity:.46,depthWrite:false,
    toneMapped:false,blending:THREE.AdditiveBlending,
  });
  const mesh=new THREE.InstancedMesh(geometry,material,limit);
  mesh.name='street-juice-nitrous-flames';mesh.renderOrder=3;
  mesh.frustumCulled=false;mesh.count=0;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return {mesh,object:new THREE.Object3D(),colors:[new THREE.Color('#9269ff'),new THREE.Color('#48d1ff')]};
}
function writeMark(batch,a,b,vehicleWidth,strength){
  const dx=b.x-a.x,dz=b.z-a.z,distance=Math.hypot(dx,dz);
  if(distance<.22||distance>3.1)return false;
  const ix=batch.cursor++%batch.limit;
  const width=vehicleWidth<1?.084:.146;
  const sx=-dz/distance*width*.5,sz=dx/distance*width*.5;
  batch.xyz.set([
    a.x+sx,a.y,a.z+sz,a.x-sx,a.y,a.z-sz,
    b.x+sx,b.y,b.z+sz,b.x-sx,b.y,b.z-sz,
  ],ix*12);
  batch.alpha.fill(.52+.34*strength,ix*4,ix*4+4);
  batch.count=Math.min(batch.limit,batch.count+1);
  batch.mesh.geometry.setDrawRange(0,batch.count*6);
  return true;
}
function addPuff(batch,point,heading,side,strength,time){
  const ix=batch.cursor++%batch.slots.length;
  batch.slots[ix]={
    ...point,at:time,vx:-Math.sin(heading)*.38+Math.cos(heading)*.5*side,
    vz:-Math.cos(heading)*.38-Math.sin(heading)*.5*side,strength,
  };
  batch.count=Math.min(batch.limit,batch.count+1);
  batch.mesh.geometry.setDrawRange(0,batch.count);
}
function animateSmoke(batch,time){
  if(!batch)return;
  let visible=false, dirty=false;
  for(let i=0;i<batch.slots.length;i++){
    const puff=batch.slots[i];
    if(!puff)continue;
    const ratio=(time-puff.at)/.92;dirty=true;
    if(ratio>=1){batch.slots[i]=null;batch.alpha[i]=0;continue;}
    visible=true;
    batch.xyz.set([puff.x+puff.vx*ratio,puff.y+.10+.43*ratio,puff.z+puff.vz*ratio],i*3);
    batch.alpha[i]=(.16+.11*puff.strength)*(1-ratio)**1.4;
    batch.radius[i]=.18+.38*ratio;
  }
  if(dirty)for(const attr of Object.values(batch.mesh.geometry.attributes))attr.needsUpdate=true;
  batch.mesh.visible=visible;
}
function animateFlames(batch,state,width,vehicleLength,baseY,boost,time,low){
  const bike=width<1,sides=bike?[.26]:[-.33,.33];
  const flicker=.84+.15*Math.sin(time*66);
  let i=0;
  for(const side of sides){
    const rear=-vehicleLength*.5;
    const tip=offset(state,side*width,rear-.26);
    const stages=low?1:2;
    for(let stage=0;stage<stages;stage++){
      // Violet shell, with a smaller blue core on desktop. On Mobile Low,
      // the entire exhaust batch is one tiny, two-instance draw.
      const scale=(low||stage===0?1.14:.68)*boost*flicker;
      batch.object.position.set(tip.x,baseY+(bike?.34:.24),tip.z);
      batch.object.rotation.set(0,state.heading,0);
      batch.object.scale.set(.8*scale,.8*scale,1.32*scale);
      batch.object.updateMatrix();
      batch.mesh.setMatrixAt(i,batch.object.matrix);
      batch.mesh.setColorAt(i,low?batch.colors[1]:batch.colors[stage]);
      i++;
    }
  }
  batch.mesh.count=i;
  batch.mesh.visible=true;
  batch.mesh.instanceMatrix.needsUpdate=true;
  batch.mesh.instanceColor.needsUpdate=true;
}
function tireContacts(state,width,wheelbase,groundY,sampleSurface){
  return (width<1?[0]:[-1,1]).map(side=>{
    const p=offset(state,side*width*.385,-wheelbase*.50);
    const surface=sampleSurface?.(p.x,p.z);
    const fit=Number.isFinite(surface)?surface:surface?.y??surface?.top;
    const acceptable=!surface?.kind||roadTypes.has(surface.kind);
    return {...p,y:finite(fit,groundY)+.012,side,paved:!sampleSurface||(Number.isFinite(fit)&&acceptable)};
  });
}
export function createStreetJuiceEffects(scene){
  let marks,smoke,flames,lastWheels,lastPosition;
  let clock=0,nextSmoke=0,mode=null;
  const attach=pool=>{scene?.add(pool.mesh);return pool;};
  function reset(){
    for(const pool of [marks,smoke,flames]){
      if(!pool) continue;
      scene?.remove(pool.mesh);
      pool.mesh.geometry.dispose();
      pool.mesh.material.dispose();
      pool.mesh.dispose?.();
    }
    marks=smoke=flames=lastWheels=lastPosition=null;
    clock=nextSmoke=0;
    mode=null;
  }
  function update({delta=0,state,config,groundY=0,sampleSurface,surface='asphalt',throttle=0,
    drift=0,boost=0,burnout=false,active=false,enabled=false,mobileLow=false,reducedMotion=false}={}){
    if(!enabled){if(marks||smoke||flames||mode)reset();return;}
    const low=mobileLow===true;
    const currentMode=low?'mobile':'standard';
    if(mode&&mode!==currentMode)reset();
    mode=currentMode;
    const limit=STREET_JUICE_BUDGET[currentMode];
    clock+=clamp(finite(delta),0,.15);
    const behind=flames?.mesh;
    if(behind){behind.visible=false;behind.count=0;}
    if(!active||!state||!Number.isFinite(state.x)||!Number.isFinite(state.z)){
      lastWheels=lastPosition=null;
      animateSmoke(smoke,clock);return;
    }
    const car={x:state.x,z:state.z,heading:finite(state.heading)};
    const advanced=lastPosition?Math.hypot(car.x-lastPosition.x,car.z-lastPosition.z):0;
    lastPosition=car;
    const width=clamp(finite(config?.dimensions?.width,1.88),.61,3.1);
    const vehicleLength=clamp(finite(config?.dimensions?.length,4.55),1.9,8.8);
    const wheelbase=clamp(finite(config?.dimensions?.wheelbase,2.8),1.2,5.5);
    const slip=intensity(drift);
    const spin=intensity(burnout);
    const slide=slip>.27&&finite(state.speed)>4.8;
    const spinning=spin>.30&&intensity(throttle)>.32&&Math.abs(finite(state.speed))<10;
    const effects=slide||spinning;
    if(effects&&roadTypes.has(surface)&&advanced<5){
      const wheels=tireContacts(car,width,wheelbase,finite(groundY),sampleSurface);
      if(!lastWheels||lastWheels.length!==wheels.length)lastWheels=wheels;
      let dirty=false;
      if(advanced>0)for(let i=0;i<wheels.length;i++){
        const a=lastWheels[i],b=wheels[i];
        const distance=Math.hypot(a.x-b.x,a.z-b.z);
        if(!a.paved||!b.paved||Math.abs(a.y-b.y)>.15||distance>3.1){lastWheels[i]=b;continue;}
        if(distance<.22)continue;
        marks||=attach(markBatch(limit.marks));
        dirty=writeMark(marks,a,b,width,Math.max(slip,spin))||dirty;
        lastWheels[i]=b;
      }
      if(dirty)for(const attr of Object.values(marks.mesh.geometry.attributes))attr.needsUpdate=true;
      if(!reducedMotion&&clock>=nextSmoke){
        for(const wheel of wheels){
          if(!wheel.paved)continue;
          smoke||=attach(smokeBatch(limit.smoke));
          addPuff(smoke,wheel,car.heading,wheel.side,Math.max(slip,spin),clock);
          if(low)break;
        }
        nextSmoke=clock+(low?.23:.105);
      }
    }else lastWheels=null;
    animateSmoke(smoke,clock);
    const charged=intensity(boost);
    if(!reducedMotion&&charged>.01&&advanced<5){
      flames||=attach(flameBatch(limit.flames));
      animateFlames(flames,car,width,vehicleLength,finite(groundY),charged,clock,low);
    }
  }
  const snapshot=()=>({
    marks:marks?.count??0,smoke:smoke?.slots.filter(Boolean).length??0,flames:flames?.mesh.count??0,
  });
  return {update,reset,dispose:reset,snapshot};
}
