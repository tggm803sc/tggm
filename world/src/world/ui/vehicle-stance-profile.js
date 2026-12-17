import { VEHICLE_CONFIGS } from '../game/vehicle-config.js';

export const STANCE_OFFSETS = Object.freeze([{id:'low', label:'Low –40 mm', mm:-40},{id:'stock', label:'Stock', mm:0},{id:'high', label:'High +40 mm', mm:40}].map(x=>Object.freeze(x)));

// Read authored dimensions only. The offset never reaches the driving rig.
export function stanceProfile(id, preset = 'stock') {
  const config = Object.hasOwn(VEHICLE_CONFIGS, id) ? VEHICLE_CONFIGS[id] : null;
  const d = config?.dimensions;
  if (!d) return null;
  const {length,width,height,wheelbase,wheelRadius}=d;
  if (![length,width,height,wheelbase,wheelRadius].every(n=>Number.isFinite(n)&&n>0)
      || wheelbase >= length || wheelRadius*2 >= height) return null;
  const mm = (m)=>Math.round(m*1000);
  const offset = (STANCE_OFFSETS.find(row=>row.id===preset) ?? STANCE_OFFSETS[1]).mm;
  return {id,length:mm(length),width:mm(width),height:mm(height),wheelbase:mm(wheelbase),tire:mm(wheelRadius*2),offset};
}

export function stanceDrawing(profile) {
  const floor=112;
  const scale=Math.min(280/profile.length, 90/profile.height);
  const bodyBase=floor-profile.tire*0.52*scale;
  const half=profile.length*scale/2;
  const lo=160-half, hi=160+half;
  const top=floor-profile.height*scale;
  const wheel=profile.tire*scale/2;
  return {floor,scale,leftAxle:160-profile.wheelbase*scale/2,rightAxle:160+profile.wheelbase*scale/2,
    wheel,axleY:floor-wheel,offsetY:-profile.offset*scale,
    shell:[[lo,bodyBase],[lo+half*.11,top+(bodyBase-top)*.64],[lo+half*.48,top+(bodyBase-top)*.52],
      [lo+half*.69,top],[hi-half*.59,top],[hi-half*.32,top+(bodyBase-top)*.55],
      [hi-half*.05,top+(bodyBase-top)*.73],[hi,bodyBase]]};
}
