import { furniturePathClear } from './furniture-seating.js';

const freeze=Object.freeze;
const point=(x,z,heading=0)=>freeze({x,z,heading});
// A kitchen can register its own real worktop, burner, table and cleanup
// approaches. These are Chester-local floor positions, not rendered props.
export const CHESTER_COOKING_STATIONS=freeze({
  fridge:point(7.42,2.02,Math.PI/2),
  counter:point(6.82,5.66),
  stove:point(7.17,5.66),
  sink:point(6.35,5.67),
  routes:freeze([
    point(7.68,2.80),point(7.76,3.30),point(7.76,4.20),point(7.74,5.44),point(7.59,5.67),
    point(7.20,3.28),point(6.70,3.27),point(5.30,3.27),point(4.74,3.52),point(4.72,4.46),
    point(4.75,5.61),point(5.35,5.66),point(5.91,5.67),
  ]),
});
export const COOKING_PHASES=freeze([
  'to-fridge','fridge-open','fridge-reach','fridge-close','to-counter','prep',
  'to-stove','cook','plate','to-table','sit','eat','to-sink','clean','done',
]);
const PHASE_TIMES=freeze({
  'fridge-open':.75,'fridge-reach':1.25,'fridge-close':.64,prep:2.65,cook:4.50,
  plate:1.28,eat:4.30,clean:1.55,
});
const CARRIED=freeze({
  'fridge-close':'ingredients','to-counter':'ingredients','to-stove':'pan',
  'to-table':'plate',sit:'plate','to-sink':'dirty-plate',
});
const LABELS=freeze({
  'to-fridge':'Walk to the refrigerator','fridge-open':'Open the refrigerator',
  'fridge-reach':'Gather ingredients','fridge-close':'Close the refrigerator',
  'to-counter':'Carry ingredients to the counter',prep:'Chop and prepare the ingredients',
  'to-stove':'Carry the skillet to the stove',cook:'Cook on the stove',plate:'Plate the hot meal',
  'to-table':'Carry the plate to the table',sit:'Set down the plate and pull in the chair',
  eat:'Eat the meal','to-sink':'Carry the dirty plate to the sink',clean:'Wash and clear the plate',
});
export const COOKING_RECIPES=freeze(['eggs','bacon','pancakes','steak','pasta']);
export const kitchenStatusLabel=phase=>LABELS[phase]||'Cook a meal';
/** Pull the chair back, then ease it in during the physical sit. */
export function cookingChairSlide(amount){
  const t=Math.max(0,Math.min(1,Number(amount)||0));
  return .18*Math.sin(Math.PI*t);
}


export function startKitchenSequence({recipe='eggs',fast=false}={}){
  return {phase:COOKING_PHASES[0],index:0,elapsed:0,total:0,fast:fast===true,
    recipe:COOKING_RECIPES.includes(recipe)?recipe:'eggs',history:[COOKING_PHASES[0]],reason:null};
}

export function cancelKitchenSequence(run,reason='Moved away'){
  if(!run||run.phase==='done'||run.phase==='cancelled')return run;
  return {...run,phase:'cancelled',reason,history:[...run.history,'cancelled']};
}
const needsSignal=phase=>phase.startsWith('to-')||phase==='sit';
const phaseDuration=run=>run?.fast ? .09 :(PHASE_TIMES[run?.phase]||0);

export function tickKitchenSequence(run,delta,{arrived=false,seated=false,eaten=false}={}){
  if(!run||run.phase==='done'||run.phase==='cancelled')return run;
  const dt=Math.max(0,Math.min(.25,Number(delta)||0));
  const next={...run,elapsed:run.elapsed+dt,total:run.total+dt};
  const pass=run.phase==='sit'?seated:needsSignal(run.phase)?arrived:
    run.phase==='eat'?(eaten||(run.fast&&next.elapsed>=phaseDuration(run))):next.elapsed>=phaseDuration(run);
  if(!pass)return next;
  const index=run.index+1, phase=COOKING_PHASES[index];
  return {...next,index,phase,elapsed:0,history:[...run.history,phase]};
}
export function kitchenSequenceView(run){
  if(!run)return null;
  const duration=phaseDuration(run);
  return {phase:run.phase,fast:run.fast,recipe:run.recipe,elapsed:run.elapsed,total:run.total,
    history:[...run.history],reason:run.reason,carrying:CARRIED[run.phase]||null,
    active:run.phase!=='done'&&run.phase!=='cancelled',complete:run.phase==='done',
    progress:!needsSignal(run.phase)&&duration?Math.min(1,run.elapsed/duration):run.phase==='done'?1:0};
}

export function fixtureWorldPoint(local,offsetZ=0){
  return {...local,z:local.z+offsetZ};
}

// Tiny authored visibility graph. Every edge is sampled at sub-capsule
// spacing against the same solids as player motion; animation never moves
// the capsule over a wall even when fixtures or installed furniture change.
export function planKitchenWalk(start,goal,waypoints,solids){
  if(![start?.x,start?.z,goal?.x,goal?.z].every(Number.isFinite))return null;
  const nodes=[start,...waypoints,goal];
  const end=nodes.length-1, costs=nodes.map(()=>Infinity), previous=nodes.map(()=>-1), closed=new Set();
  costs[0]=0;
  for(let step=0;step<nodes.length;step++){
    let here=-1;
    for(let i=0;i<nodes.length;i++)if(!closed.has(i)&&Number.isFinite(costs[i])&&(here<0||costs[i]<costs[here]))here=i;
    if(here<0)return null;
    if(here===end){
      const path=[];
      for(let i=end;i>0;i=previous[i])path.unshift(nodes[i]);
      return path;
    }
    closed.add(here);
    for(let j=1;j<nodes.length;j++){
      if(closed.has(j))continue;
      const a=nodes[here],b=nodes[j], next=costs[here]+Math.hypot(a.x-b.x,a.z-b.z);
      if(next>=costs[j]||!furniturePathClear(a,b,solids,{feetY:start.y||0}))continue;
      costs[j]=next;
      previous[j]=here;
    }
  }
  return null;
}
