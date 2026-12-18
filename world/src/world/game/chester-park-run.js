import {CHESTER_STATE_PARK_TRAIL,CHESTER_STATE_PARK_TRAIL_METERS,CHESTER_STATE_PARK_TARGETS} from './chester-state-park.js';

let cumulative=0;
const segments=CHESTER_STATE_PARK_TRAIL.slice(1).map((b,i)=>{
  const a=CHESTER_STATE_PARK_TRAIL[i],dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
  const seg={a,dx,dz,length,start:cumulative};cumulative+=length;return seg;
});
const LOOP=CHESTER_STATE_PARK_TRAIL_METERS;
const START=CHESTER_STATE_PARK_TRAIL[0];
const WRAP=delta=>delta>LOOP/2?delta-LOOP:delta<-LOOP/2?delta+LOOP:delta;
const valid=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z);

export function projectChesterParkRun(position){
  if(!valid(position))return null;
  let nearest;
  for(const {a,dx,dz,length,start} of segments){
    const t=Math.max(0,Math.min(1,((position.x-a.x)*dx+(position.z-a.z)*dz)/(length*length)));
    const gapSq=(position.x-a.x-dx*t)**2+(position.z-a.z-dz*t)**2;
    if(!nearest||gapSq<nearest.gapSq)nearest={meters:(start+t*length)%LOOP,gapSq};
  }
  return {meters:nearest.meters,deviation:Math.sqrt(nearest.gapSq)};
}

export function createChesterParkRun(target='fiveK',position){
  if(!Object.hasOwn(CHESTER_STATE_PARK_TARGETS,target))return null;
  if(!valid(position)||Math.hypot(position.x-START.x,position.z-START.z)>2.1)return null;
  // Figure is specific to the current park session: no career save or progression writes.
  return {target,targetMeters:CHESTER_STATE_PARK_TARGETS[target],elapsed:0,meters:0,laps:0,status:'running',last:{x:position.x,z:position.z,meters:projectChesterParkRun(position).meters}};
}

export function advanceChesterParkRun(run,position,delta){
  if(run?.status!=='running'||!Number.isFinite(delta)||delta<=0)return run;
  const next={...run,elapsed:run.elapsed+Math.min(delta,1)};
  if(!valid(position)||delta>.45){return {...next,last:null};}
  const projected=projectChesterParkRun(position);
  if(projected.deviation>2.4)return {...next,last:null};
  const current={x:position.x,z:position.z,meters:projected.meters};
  if(!run.last){
    // Resume only near the last credited checkpoint; shortcuts never bank distance.
    const gap=WRAP(current.meters-(run.anchor??run.meters)%LOOP);
    return {...next,last:Math.abs(gap)<=2.4?current:null};
  }
  const along=WRAP(current.meters-run.last.meters);
  const clamp=12*delta+.08;
  if(Math.hypot(current.x-run.last.x,current.z-run.last.z)>clamp||Math.abs(along)>clamp*1.48){
    return {...next,last:null,anchor:run.last.meters};
  }
  const meters=Math.min(run.targetMeters,Math.max(0,run.meters+along));
  return {...next,meters,laps:Math.floor(meters/LOOP),last:current,anchor:current.meters,status:meters>=run.targetMeters?'finished':'running'};
}
