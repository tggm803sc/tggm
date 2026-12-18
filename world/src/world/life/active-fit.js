/** Career-local Active Fit. No health estimates, biometric identity, cash, or cross-career data. */
export const ACTIVE_FIT_TARGET_METERS=100;
export const ACTIVE_FIT_SAVE_METERS=5;
export const ACTIVE_FIT_WORKOUT_CUES=12;
export const ACTIVE_FIT_SCENE='scene-district';
const whole=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const actions=['self-paced','camera-motion'];

export function readActiveFit(save){
  const raw=save?.world?.activeFit;
  const city=raw?.city;
  const walk=city?.id==='meridian-100m-v1'&&whole(city.meters,0,ACTIVE_FIT_TARGET_METERS)&&
    ['walking','done'].includes(city.stage)&&((city.stage==='done')===(city.meters===ACTIVE_FIT_TARGET_METERS))
    ?{id:city.id,meters:city.meters,stage:city.stage}:null;
  const recent=raw?.lastWorkout;
  return {city:walk,workouts:whole(raw?.workouts,0,9999)?raw.workouts:0,
    lastWorkout:actions.includes(recent?.mode)&&whole(recent.day,0,100000)?{mode:recent.mode,day:recent.day}:null};
}

export function activeFitGroundedMeters({sceneId,from,to,dt,gaitSpeed,grounded,moving,depenetrated,assisted,inMission}={}){
  if(sceneId!==ACTIVE_FIT_SCENE||!grounded||!moving||depenetrated||assisted||inMission||
      !Number.isFinite(gaitSpeed)||gaitSpeed<=0||!Number.isFinite(dt)||dt<=0||dt>.12) return 0;
  const meters=Math.hypot((to?.x??NaN)-(from?.x??NaN),(to?.z??NaN)-(from?.z??NaN));
  // Never credit more distance than the capsule advanced under its authorized
  // on-foot speed. Boundary clamps, vehicle exit and scene swaps aren't walks.
  return Number.isFinite(meters)&&meters<=Math.min(.84,gaitSpeed*dt+.014)?meters:0;
}

export function applyActiveFit(save,action,payload={},ctx={}){
  const bad=reason=>({ok:false,reason,save});
  if(!save?.profile||!save.world)return bad('Start or continue a career first.');
  const next=readActiveFit(save);
  if(action==='city-start'){
    if(ctx.sceneId!==ACTIVE_FIT_SCENE||ctx.onFoot!==true||ctx.free!==true)return bad('Start the City 100 m on foot in Meridian.');
    if(next.city)return bad(next.city.stage==='done'?'You finished the City 100 m in this career.':'City 100 m is already active.');
    next.city={id:'meridian-100m-v1',meters:0,stage:'walking'};
  }else if(action==='city-credit'){
    if(ctx.sceneId!==ACTIVE_FIT_SCENE||ctx.onFoot!==true||ctx.free!==true||next.city?.stage!=='walking'||
       !whole(payload.meters,1,ACTIVE_FIT_SAVE_METERS))return bad('Walk on foot in Meridian to advance the City 100 m.');
    next.city.meters=Math.min(ACTIVE_FIT_TARGET_METERS,next.city.meters+payload.meters);
    if(next.city.meters===ACTIVE_FIT_TARGET_METERS)next.city.stage='done';
  }else if(action==='workout-finish'){
    if(!actions.includes(payload.mode)||payload.cues!==ACTIVE_FIT_WORKOUT_CUES||!whole(ctx.day,0,100000))
      return bad('Finish the selected workout first.');
    next.workouts=Math.min(9999,next.workouts+1);
    next.lastWorkout={mode:payload.mode,day:ctx.day};
  }else return bad('Unknown Active Fit action.');
  return {ok:true,activeFit:next,save:{...save,world:{...save.world,activeFit:next}}};
}

/** A short activity signal; no faces, landmarks, motion-derived steps or form. */
export function motionFrameLuma(rgba){
  if(!rgba||rgba.length===0||rgba.length%4!==0)return null;
  const next=new Uint8Array(rgba.length/4);
  for(let i=0;i<next.length;i++)next[i]=(rgba[4*i]*3+rgba[4*i+1]*6+rgba[4*i+2])/10;
  return next;
}

export function meaningfulMotion(previous,current){
  if(!previous||!current||previous.length!==current.length||!current.length)return false;
  let moved=0;
  for(let i=0;i<current.length;i++)if(Math.abs(previous[i]-current[i])>=27)moved++;
  return moved/current.length>=.14;
}
