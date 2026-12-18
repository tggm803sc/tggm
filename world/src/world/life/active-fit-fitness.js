import { ACTIVE_FIT_RACES, cancelActiveFitRace, checkpointActiveFitRace, registerActiveFitRace, settleActiveFitRace } from './active-fit-races.js';

export const ACTIVE_OUTFITS=Object.freeze([
  {id:'active-training',label:'TGG Active · Training kit',top:'tgg-active-training',sneakers:'tgg-active-trainers'},
  {id:'active-finish',label:'TGG Active · Finisher kit',top:'tgg-active-finisher',sneakers:'tgg-active-finisher-shoes'},
]);
const maxLevel=12;
const nonnegative=(n,hi)=>Number.isSafeInteger(n)?Math.max(0,Math.min(hi,n)):0;
export function readActiveFit(save){
  const raw=save?.world?.activeFitFitness;
  const workouts=nonnegative(raw?.workouts,10000);
  const finishers=ACTIVE_FIT_RACES.map(c=>c.id).filter(id=>save?.world?.activeFitRaces?.records?.[id]?.finishes>0);
  const level=Math.min(maxLevel,workouts+finishers.length*2);
  const outfits=ACTIVE_OUTFITS.map((row,i)=>({...row,locked:i===0?level<1:!finishers.length,equipped:raw?.equipped===row.id}));
  const equipped=outfits.find(row=>row.equipped&&!row.locked)?.id||null;
  return {workouts,lastDay:nonnegative(raw?.lastDay,Number.MAX_SAFE_INTEGER),level,finishers,equipped,
    outfits:[...outfits.map(o=>({...o,equipped:o.id===equipped})),{id:'none',label:'Regular wardrobe',locked:false,equipped:!equipped}],
    sprint:1+level*.008,stamina:1+level*.006,hustle:1+level*.007,vertical:1+level*.008,breath:1+level*.012};
}
export function withActiveFitOutfit(avatar,save){
  const kit=ACTIVE_OUTFITS.find(row=>row.id===readActiveFit(save).equipped);
  return kit?{...avatar,drip:{...avatar?.drip,top:kit.top,sneakers:kit.sneakers}}:avatar;
}
export function applyActiveFit(save,action,payload={},context={}){
  const reject=reason=>({ok:false,save,reason});
  if(!save?.world)return reject('Open a career to train.');
  if(action==='register')return registerActiveFitRace(save,payload.id,context);
  if(action==='checkpoint')return checkpointActiveFitRace(save,payload.race);
  if(action==='finish')return settleActiveFitRace(save,payload.race);
  if(action==='withdraw')return {ok:true,save:cancelActiveFitRace(save)};
  const f=readActiveFit(save);
  const update=(next,line)=>({ok:true,line,save:{...save,world:{...save.world,activeFitFitness:next}}});
  if(action==='equip'){
    const choice=f.outfits.find(x=>x.id===payload.id);
    if(!choice||choice.locked)return reject('Earn that outfit before equipping it.');
    return update({workouts:f.workouts,lastDay:f.lastDay,equipped:choice.id==='none'?null:choice.id},choice.label+' equipped.');
  }
  if(action==='workout'){
    if(!(Number.isFinite(payload.elapsed)&&payload.elapsed>=119.999&&payload.elapsed<=120)||
      !Array.isArray(payload.phaseHits)||payload.phaseHits.length!==4||payload.phaseHits.some(n=>!Number.isInteger(n)||n<4||n>110)){
      return reject('Land at least four beats in each interval to train.');
    }
    const day=nonnegative(context.day,Number.MAX_SAFE_INTEGER);
    if(day<=f.lastDay)return reject('Training for this city day is already saved. You can still practice.');
    return update({workouts:f.workouts+1,lastDay:day,equipped:f.equipped},'Workout saved · permanent Active Fit training earned.');
  }
  return reject('Unknown Active Fit action.');
}
