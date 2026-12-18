// Deterministic game timing; no sensor data, biological measurements or network.
const phase=(id,label,seconds,kinds)=>Object.freeze({id,label,seconds,kinds:Object.freeze(kinds)});
export const ACTIVE_FIT_PHASES=Object.freeze([
  phase('warm-up','Warm-up',24,['beat']),
  phase('cardio','Cardio sprints',36,['beat']),
  phase('shadowboxing','Shadowboxing',36,['jab','cross','dodge']),
  phase('cooldown','Cool-down stretching',24,['beat']),
]);
const PROGRAMS=Object.freeze({daily:ACTIVE_FIT_PHASES});
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const round=n=>Math.round(n*1e6)/1e6;
const buttons=Object.freeze(['beat','dodge','jab','cross']);
export function activeFitButtonKind(button){
  const i=typeof button==='string'?(button.length===1?'ABXY'.indexOf(button.toUpperCase()):-1):button;
  return Number.isInteger(i)&&i>=0&&i<buttons.length?buttons[i]:null;
}
export function createActiveFitWorkout({programId='daily',beatSeconds=.6}={}){
  const id=Object.hasOwn(PROGRAMS,programId)?programId:'daily';
  return {programId:id,beatSeconds:Number.isFinite(beatSeconds)?clamp(beatSeconds,.35,1.2):.6,
    elapsed:0,paused:false,hits:[],lastInput:null};
}
const phasesFor=state=>PROGRAMS[state.programId]??ACTIVE_FIT_PHASES;
const endAt=state=>phasesFor(state).reduce((total,p)=>total+p.seconds,0);
export function setActiveFitPaused(state,paused=true){
  return state.elapsed>=endAt(state)||state.paused===Boolean(paused)?state:{...state,paused:Boolean(paused)};
}
export function advanceActiveFitWorkout(state,deltaSeconds){
  if(state.paused||!Number.isFinite(deltaSeconds)||deltaSeconds<=0||state.elapsed>=endAt(state))return state;
  return {...state,elapsed:round(Math.min(endAt(state),state.elapsed+deltaSeconds))};
}
function timing(state){
  let start=0;
  const phases=phasesFor(state), complete=state.elapsed>=endAt(state);
  let index=phases.findIndex(p=>{
    if(state.elapsed<start+p.seconds)return true;
    start+=p.seconds;return false;
  });
  if(index<0){index=phases.length-1;start-=phases[index].seconds;}
  const phase=phases[index], local=round(state.elapsed-start);
  const slot=Math.max(0,Math.round(local/state.beatSeconds));
  const next=Math.floor(local/state.beatSeconds+1e-7)+1;
  const at=round(slot*state.beatSeconds);
  return {phase,index,slot,local,start,at,next,complete};
}
const kindFor=(phase,slot)=>phase.kinds[slot%phase.kinds.length];
const sources=new Set(['controller','keyboard','touch','motion']);
export function recordActiveFitInput(state,{kind='beat',source='controller'}={}){
  if(state.paused||!sources.has(source))return state;
  const t=timing(state);
  if(t.complete)return state;
  if(kind!=='beat'&&!t.phase.kinds.includes(kind))return state;
  if(kind!=='beat'&&kind!==kindFor(t.phase,t.slot))return state;
  const id=t.index+':'+t.slot;
  // Each pulse is claimable once even with held input, alternates or multiple devices.
  if(t.at>=t.phase.seconds||Math.abs(t.local-t.at)>state.beatSeconds*.27||state.hits.some(h=>h.id===id))return state;
  const hit={id,phaseIndex:t.index,at:round(t.start+t.at)};
  return {...state,hits:[...state.hits,hit],lastInput:{...hit,kind,source}};
}
export function activeFitWorkoutView(state){
  const t=timing(state);
  const width=Math.min(t.local+state.beatSeconds,6*state.beatSeconds);
  const recent=state.hits.filter(h=>h.phaseIndex===t.index&&h.at>=state.elapsed-width).length;
  const cadence=clamp(recent/Math.max(3,Math.round(width/state.beatSeconds)),0,1);
  const effortZone=t.complete||state.paused||cadence===0?'idle':
    t.phase.id==='cooldown'||cadence<.4?'easy':cadence<.75?'steady':'high';
  return {phase:t.phase,phaseIndex:t.index,secondsLeft:Math.max(0,round(t.phase.seconds-t.local)),
    elapsed:state.elapsed,beatsHit:state.hits.length,effortZone,complete:t.complete,paused:state.paused,
    nextBeatIn:t.complete?null:round(Math.min(t.phase.seconds,t.next*state.beatSeconds)-t.local),
    expectedKind:kindFor(t.phase,t.slot),illustrativeGameEnergy:Math.floor(state.hits.length/3)};
}
