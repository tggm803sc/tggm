/** Fictional district attention; no wallet, loot, police or real-world data. */
export const HEAT_DISTRICTS = Object.freeze({
  chester:'Chester', i77:'I-77', 'rock-hill':'Rock Hill', uptown:'Charlotte Uptown',
  '808-avenue':'808 Avenue', 'harbor-row':'Harbor Row', 'cypher-plaza':'Cypher Plaza',
  'motors-yard':'TGG Motors Yard', '721-east':'721 East', airport:'Salt Flats',
});
const valid = id=>Object.hasOwn(HEAT_DISTRICTS,id);
const clamp = n=>Number.isFinite(n)?Math.round(Math.max(0,Math.min(5,n))*100)/100:0;
const factors = Object.freeze({reckless:.55,collision:1.2,'public-fight':2});
export function heatDistrict(scene, point={}, lastSurface=null){
  if(scene==='scene-undertow')return valid(lastSurface)?lastSurface:'uptown';
  if(scene==='scene-neighborhood'||scene==='scene-family-home')return 'chester';
  if(scene==='scene-apartments')return '721-east';
  if(scene==='scene-airport'||scene==='scene-clt-tour')return 'airport';
  if(scene==='scene-corridor')return point.z>=345&&point.z<=610&&(point.x<-4||point.x>38)?'rock-hill':'i77';
  if(scene==='scene-studio'||scene==='scene-venue-studio-808')return '808-avenue';
  if(scene==='scene-venue-harborline'||scene==='scene-venue-the-current')return 'harbor-row';
  if(scene==='scene-district'){
    if(point.z>=105)return 'harbor-row';
    if(point.x<=-96&&point.z<=-78)return '808-avenue';
    if(point.x<=-60&&point.z>=-5&&point.z<=49)return 'cypher-plaza';
    if(point.x>=101&&point.z>=36)return 'motors-yard';
    return 'uptown';
  }
  return valid(lastSurface)?lastSurface:'uptown';
}
export function readDistrictHeat(raw){
  const result={};
  for(const district of Object.keys(HEAT_DISTRICTS)){
    const value=clamp(raw?.[district]);
    if(value)result[district]=value;
  }
  return result;
}
export const heatStars = level=>Math.ceil(clamp(level));
export function heatBlocked(kind, level){
  const stars=heatStars(level);
  return (kind==='studio'||kind==='cypher')?stars>=3:kind==='safehouse'?stars>=5:false;
}
export function heatSafehouseIngress(door,point,plotOffsetZ=0) {
  if(!point)return false;
  if(door==='unit-2b-entrance') return point.x<6;
  if(door==='chester-family-garage') return point.x>9;
  if(door==='chester-front') return point.z-plotOffsetZ>7.15;
  if(door==='chester-backyard') return point.z-plotOffsetZ<-7.15;
  return false;
}
export function stepDistrictHeat(raw,{district,incident,seconds=0,visible=false}={}){
  const heat=readDistrictHeat(raw);
  const dt=Number.isFinite(seconds)?Math.min(5,Math.max(0,seconds)):0;
  for(const id of Object.keys(heat)){
    const decay=id!==district?.41:visible?0:.29;
    const value=clamp(heat[id]-decay*dt);
    if(!value)delete heat[id];else heat[id]=value;
  }
  if(valid(district)&&Object.hasOwn(factors,incident))heat[district]=clamp((heat[district]||0)+factors[incident]);
  return heat;
}
// Segment-vs-box slab test. Only eye-height solids can obstruct witnesses.
function blocksSight(a,b,box){
  if((box.maxY??3)<1.4||(box.minY??0)>1.4)return false;
  let lo=.025,hi=.975;
  for(const [from,to,min,max] of [[a.x,b.x,box.minX,box.maxX],[a.z,b.z,box.minZ,box.maxZ]]){
    const d=to-from;
    if(!Number.isFinite(min)||!Number.isFinite(max))return false;
    if(Math.abs(d)<1e-8){if(from<min||from>max)return false;continue;}
    const t0=(min-from)/d,t1=(max-from)/d;
    lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));
    if(lo>hi)return false;
  }
  return true;
}
export function heatWitnessVisible(point,witnesses,colliders,range=24){
  return witnesses.some(actor=>Number.isFinite(actor?.x)&&Number.isFinite(actor?.z)&&
    Math.hypot(point.x-actor.x,point.z-actor.z)<range&&
    !colliders.some(box=>blocksSight(point,actor,box)));
}
