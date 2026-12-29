/** Session-only washer and dryer cycles for the Stackhouse utility room.
 * No apartment machine rental, money, inventory, reward, or career writes.
 * The two existing named drum windows are the only animated surfaces. */
import { DataTexture, SRGBColorSpace, LinearFilter } from 'three';

export const FAMILY_LAUNDRY_MACHINES = Object.freeze([
  Object.freeze({id:'washer',label:'washer',x:4.2,z:-2.05,seconds:14,speed:4.4}),
  Object.freeze({id:'dryer',label:'dryer',x:5.1,z:-2.05,seconds:12,speed:5.7}),
]);

/** Small original opaque drum texture: brushed perforated steel and three
 * unbranded cloth patches give the rotating glass a readable silhouette. */
function drumTexture(){
  const size=64,bytes=new Uint8Array(size*size*4);
  const clothes=[
    {x:-.27,y:-.21,rx:.43,ry:.30,rgb:[149,96,73]},
    {x:.26,y:-.23,rx:.36,ry:.39,rgb:[63,100,129]},
    {x:.02,y:.30,rx:.29,ry:.24,rgb:[193,181,153]},
  ];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/32-1,v=(y+.5)/32-1,r=Math.hypot(u,v);
    const i=(y*size+x)*4;
    let rgb;
    if(r>.91)rgb=[29,39,42];
    else if(r>.78)rgb=[101,120,124];
    else{
      const shade=42+Math.max(0,1-r)*26+(x+y)%3*3;
      const hole=(x%7===0&&y%7===0)?17:0;
      rgb=[shade-hole,shade+9-hole,shade+11-hole];
      for(const c of clothes){
        const irregular=Math.sin(u*20+v*12)*.07;
        if(((u-c.x)/c.rx)**2+((v-c.y)/c.ry)**2<1+irregular){
          const fold=10*Math.sin(u*18+v*13)+3*((x+y)%3-1);
          rgb=c.rgb.map(n=>Math.max(0,Math.min(255,n+fold)));
        }
      }
    }
    bytes.set([...rgb,255],i);
  }
  const texture=new DataTexture(bytes,size,size);
  texture.name='family-laundry-original-drum-cloth';
  texture.colorSpace=SRGBColorSpace;
  texture.magFilter=LinearFilter;texture.minFilter=LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export function createFamilyLaundry(drums){
  const entries=new Map();
  const map=drumTexture();
  for(const spec of FAMILY_LAUNDRY_MACHINES){
    const mesh=drums?.[spec.id];
    if(!mesh?.isMesh)throw new Error('Missing family laundry '+spec.id+' window');
    // Keep dark original material on the static appliance controls. Each
    // window gets its own finish so the running light is independent.
    mesh.material=mesh.material.clone();
    mesh.material.name='family-laundry-'+spec.id+'-drum';
    mesh.material.color.set('#ffffff');
    mesh.material.map=map;
    mesh.material.emissive.set('#b7e3e7');
    mesh.material.emissiveIntensity=0;
    mesh.material.needsUpdate=true;
    entries.set(spec.id,{spec,mesh,baseAngle:mesh.rotation.z,status:'idle',remaining:0,angle:0});
  }
  function paint(entry){
    entry.mesh.rotation.z=entry.baseAngle+entry.angle;
    entry.mesh.material.emissiveIntensity=entry.status==='running'?.11:entry.status==='done'?.04:0;
  }
  function resetEntry(entry){entry.status='idle';entry.remaining=0;entry.angle=0;paint(entry);}
  function read(entry){
    return {id:entry.spec.id,status:entry.status,remaining:entry.remaining,angle:entry.angle};
  }
  function interactionAt(x,z){
    if(!Number.isFinite(x)||!Number.isFinite(z))return null;
    let near=null,closest=.42;
    for(const entry of entries.values()){
      const distance=Math.hypot(x-entry.spec.x,z-entry.spec.z);
      if(distance<closest){near=entry;closest=distance;}
    }
    if(!near)return null;
    const {id,label}=near.spec;
    const prompt=near.status==='running'
      ?`Press E to stop ${label} · ${Math.ceil(near.remaining)}s`
      :near.status==='done'?`Cycle complete · Press E to restart ${label}`
      :`Press E to start ${label}`;
    return {id,prompt};
  }
  function toggle(id){
    const entry=entries.get(id);if(!entry)return false;
    if(entry.status==='running'){resetEntry(entry);return true;}
    entry.status='running';entry.remaining=entry.spec.seconds;entry.angle=0;paint(entry);return true;
  }
  function update(dt,{paused=false,reducedMotion=false}={}){
    if(paused)return;
    const delta=Math.max(0,Math.min(.25,Number(dt)||0));
    if(!delta)return;
    for(const entry of entries.values()){
      if(entry.status!=='running')continue;
      const tick=Math.min(delta,entry.remaining);
      entry.remaining=Math.max(0,entry.remaining-tick);
      if(!reducedMotion)entry.angle=(entry.angle+tick*entry.spec.speed)%(Math.PI*2);
      else entry.angle=0;
      if(entry.remaining<=1e-6){entry.remaining=0;entry.status='done';}
      paint(entry);
    }
  }
  return {interactionAt,toggle,update,reset(){for(const entry of entries.values())resetEntry(entry);},
    snapshot(){return [...entries.values()].map(read);}};
}
