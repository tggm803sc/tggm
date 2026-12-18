import * as THREE from 'three';
import { createCrowd } from './crowd-figures.js';

const route=(id,start,finish,height,speed,phase)=>Object.freeze({
  id,start:Object.freeze(start),finish:Object.freeze(finish),height,speed,phase,
});
// Local authored coordinates. The row's continuous brick sidewalk spans
// z=-161..-158.13. Both shoppers pass well inside the front edge of the
// bench colliders, with a separate route on the courthouse plaza connector.
export const CHESTER_DOWNTOWN_SHOPPER_ROUTES=Object.freeze([
  route('historic-shopper-west',{x:-96.72,z:-159.72},{x:-88.98,z:-159.72},.051,1.05,2.40),
  route('courthouse-visitor',{x:-201.08,z:-172.04},{x:-195.06,z:-173.31},.034,.96,1.75),
  route('historic-shopper-east',{x:-86.65,z:-159.72},{x:-77.82,z:-159.72},.051,.88,6.80),
]);

const TURN_SECONDS=.62;
const smooth=t=>t*t*(3-2*t);
export function sampleChesterDowntownShopper(path,time){
  const {start,finish,height,speed,phase}=path;
  const dx=finish.x-start.x,dz=finish.z-start.z,dist=Math.hypot(dx,dz);
  const walk=dist/speed, leg=walk+TURN_SECONDS;
  const now=((time+phase)%(2*leg)+2*leg)%(2*leg);
  const back=now>=leg,t=now%leg;
  const u=Math.min(1,t/walk),f=back?1-u:u;
  const angle=Math.atan2(dx,dz)+(back?Math.PI:0);
  const moving=t<walk;
  const pace=Math.min(1,Math.max(0,Math.min(t,walk-t)/.26));
  const gait=Math.sin(t*speed*10.2);
  return {x:start.x+dx*f,z:start.z+dz*f,lift:height+(moving?.025*pace*gait*gait:0),
    heading:angle+(moving?0:Math.PI*smooth((t-walk)/TURN_SECONDS)),
    scale:1-.012*pace*gait, moving};
}

export function buildChesterDowntownShoppers({settings={},routes=CHESTER_DOWNTOWN_SHOPPER_ROUTES}={}){
  const low=settings.mobile||settings.detail==='low'||settings.quality==='low';
  const budget=Math.min(routes.length,low?1:3);
  const root=new THREE.Group();root.name='chester-downtown-shoppers';
  const crowd=budget?createCrowd({count:budget,seed:68,coats:['#c69572','#557262','#746e9a']}):null;
  crowd?.addTo(root);
  const tick=1/(low?12:20), range=low?38:61;
  let time=0,pending=0,visible=[],updates=0;
  function update(delta,{player}={}){
    if(!Number.isFinite(delta)||delta<=0)return;
    time+=delta;
    pending+=delta;
    if(pending<tick||!crowd)return;
    pending%=tick;updates++;
    const origin=player?.position??player;
    visible=Number.isFinite(origin?.x)&&Number.isFinite(origin?.z)
      ?routes.map(path=>({id:path.id,...sampleChesterDowntownShopper(path,time)}))
        .map(p=>({p,d:Math.hypot(p.x-origin.x,p.z-origin.z)}))
        .filter(({d})=>d<=range).sort((a,b)=>a.d-b.d).slice(0,budget).map(({p})=>p)
      : [];
    crowd.setVisible(visible.length);
    visible.forEach((p,i)=>crowd.place(i,p));
    if(visible.length)crowd.flush();
  }
  return {root,update,snapshot:()=>({budget,time,updates,people:visible.map(p=>({...p}))})};
}
