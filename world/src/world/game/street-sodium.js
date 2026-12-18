import * as THREE from 'three';

export const SODIUM_COLOR='#ffac52';
const smooth=(a,b,x)=>{const v=Math.max(0,Math.min(1,(x-a)/(b-a)));return v*v*(3-2*v);};
/** Warm-up at dusk and fade after sunrise, using the existing city clock. */
export function sodiumNightWeight(hour){
  const n=Number(hour);
  if(!Number.isFinite(n))return 0;
  const h=((n%24)+24)%24;
  return Math.max(smooth(17.8,19.6,h),1-smooth(5.5,7.2,h));
}
/**
 * Reuse the installed lenses. Their per-scene material isolates visual
 * state; Mobile never allocates additional live lights or meshes.
 */
export function mountSodiumLenses(root,names,{practicals=[] , light=false}={}){
  const lenses=new Set();
  const clones=new Map();
  root.traverse(o=>{
    if(!o.isMesh||!names.includes(o.name)||!o.material?.emissive)return;
    let m=clones.get(o.material);
    if(!m){m=o.material.clone(); m.emissive.set(SODIUM_COLOR);clones.set(o.material,m);}
    o.material=m;lenses.add(m);
  });
  const flood=light&&practicals.length?new THREE.PointLight(SODIUM_COLOR,0,12,2):null;
  if(flood){flood.name='tgg-sodium-local-practical';flood.castShadow=false;root.add(flood);}
  let prior=-1;
  function update(hour,focus=null){
    const weight=sodiumNightWeight(hour);
    if(Math.abs(prior-weight)>.005){
      for(const lens of lenses) lens.emissiveIntensity=.09+2.25*weight;
      prior=weight;
    }
    if(!flood)return;
    let best=null,best2=18*18;
    if(weight>.025&&focus)for(const p of practicals){
      const d=(p.x-focus.x)**2+(p.z-focus.z)**2;
      if(d<best2){best2=d;best=p;}
    }
    if(best)flood.position.set(best.x,best.y-.13,best.z);
    flood.intensity=best?14*weight*(1-smooth(13*13,18*18,best2)):0;
  }
  update(12);
  return {update,lenses:lenses.size};
}
